// The game's local server. One process, three jobs:
//   /mcp, /.well-known/*   a recording proxy to the player's own MCP server
//   /api/*                 the game's HTTP API (what the player's server calls)
//   /bridge/*              the connection to the game open in your browser
//
// No auth yet: it only listens on 127.0.0.1. Phase 4 puts an authorization
// server in front of the player's server (see docs/design/adr).

import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import { config } from '../src/config.js';
import { burnWaitMs } from '../src/game/state.js';
import { Bridge } from './bridge.js';
import { createProxy } from './proxy.js';

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const isLocalOrigin = (o) => { try { return LOCAL.test(new URL(o).host); } catch { return false; } };

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : undefined;
}

export function createServer({ cfg = config, bridge = new Bridge(), upstream = cfg.mcp.upstream, probeMs = 3000, logRequests = false } = {}) {
  const proxy = createProxy({ upstream, onMessage: (e) => bridge.logTraffic(e), passAuth: cfg.mcp.auth });
  const json = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  const server = http.createServer(async (req, res) => {
    if (logRequests) res.on('finish', () => console.log(`${req.method} ${req.url.split('?')[0]} -> ${res.statusCode}${req.headers.origin ? ` (origin ${req.headers.origin})` : ''} host=${req.headers.host}`));
    // Guard against DNS rebinding and random web pages: local hosts and origins only.
    // (400, not 403: Claude Code treats a 403 from an MCP server as "needs sign-in" and starts OAuth.)
    if (!LOCAL.test(req.headers.host ?? '')) return json(res, 400, { error: 'bad host', message: `The game only answers on localhost, but this request used the host "${req.headers.host}". Use http://localhost:${cfg.mcp.port}/mcp.` });
    const origin = req.headers.origin;
    if (origin) {
      if (!isLocalOrigin(origin)) return json(res, 403, { error: 'bad origin' });
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('access-control-allow-headers', 'content-type');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

    const path = new URL(req.url, 'http://localhost').pathname;
    try {
      if (path === '/mcp' || (cfg.mcp.auth && path.startsWith('/.well-known/'))) return await proxy.handle(req, res);
      if (path === '/api/state' && req.method === 'GET') return await apiState(res);
      if (path === '/api/burn' && req.method === 'POST') return await apiBurn(req, res);
      if (path === '/api/objective' && req.method === 'GET') return await apiObjective(res);
      if (path === '/api/milestones' && req.method === 'GET') return await apiMilestones(res);
      if (path === '/api/purchases' && req.method === 'GET') return await apiPurchases(res);
      if (path === '/api/purchase' && req.method === 'POST') return await apiPurchase(req, res);
      if (path === '/bridge/events' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        bridge.addClient(res);
        return;
      }
      if (path === '/bridge/state' && req.method === 'POST') {
        bridge.setSnapshot(await readJson(req));
        return json(res, 200, { ok: true });
      }
      if (path === '/bridge/result' && req.method === 'POST') {
        const { id, ...result } = await readJson(req);
        return json(res, bridge.resolve(id, result) ? 200 : 404, { ok: true });
      }
      json(res, 404, { error: 'not found' });
    } catch (err) {
      console.error(err);
      if (!res.headersSent) json(res, 500, { error: String(err.message ?? err) });
    }
  });

  // ---- the game API ----------------------------------------------------------

  const stateBody = (snap) => ({
    phase: snap.phase, phaseName: snap.phaseName, budget: snap.budget, totalSpend: snap.totalSpend,
    workers: snap.workers, unlocked: snap.phase >= cfg.unlocks.mcp, maxBurnPerCall: snap.maxBurnPerCall ?? cfg.mcp.maxBurnPerCall,
    burnRate: snap.burnRate, workerRate: snap.workerRate, usage: snap.usage,
  });
  const noGame = `The game isn't open. Open ${cfg.mcp.gameUrl} in a browser and keep the tab visible.`;

  async function apiState(res) {
    if (!bridge.connected) return json(res, 503, { error: 'no-game', message: noGame });
    const r = await bridge.command('status'); // live numbers, not the 2-second-old snapshot
    const snap = r.ok ? r.state : bridge.snapshot;
    if (!snap) return json(res, 504, { error: 'timeout', message: "The game is open but didn't answer." });
    json(res, 200, stateBody(snap));
  }

  async function apiBurn(req, res) {
    let body;
    try { body = await readJson(req); } catch { return json(res, 400, { error: 'bad-json', message: 'Send a JSON body like {"amount": 250}.' }); }
    const amount = body?.amount;
    if (!Number.isInteger(amount) || amount < 1) {
      return json(res, 400, { error: 'bad-amount', message: 'amount must be a whole number of at least 1 (see maxBurnPerCall in GET /api/state).' });
    }
    if (!bridge.connected) return json(res, 503, { error: 'no-game', message: noGame });
    // Ask the game for the live limit (milestones raise it), then make big jobs look frozen for a while.
    const status = await bridge.command('status');
    const max = status.ok ? status.state.maxBurnPerCall : cfg.mcp.maxBurnPerCall;
    if (amount > max) return json(res, 400, { error: 'bad-amount', message: `amount must be a whole number from 1 to ${max}.` });
    await new Promise((done) => setTimeout(done, burnWaitMs(cfg, amount)));
    const reason = typeof body.reason === 'string' ? body.reason.slice(0, 120) : null;
    const r = await bridge.command('burn', { amount, reason });
    if (r.ok) return json(res, 200, { burned: r.burned, ...stateBody(r.state) });
    if (r.error === 'locked') return json(res, 403, { error: 'locked', message: `The MCP server isn't funded yet. Burn through the AI Program Budget and pitch for ${cfg.phases[cfg.unlocks.mcp].name} first.` });
    if (r.error === 'bad-amount') return json(res, 400, { error: 'bad-amount', message: `amount must be a whole number from 1 to ${r.max ?? max}.` });
    json(res, 504, { error: r.error, message: "The game didn't answer. Is the tab still open?" });
  }

  // The mission statement. Static text, but the game tab is told it was fetched so the
  // "internalize company values" milestone can tell this read from the other resources.
  async function apiObjective(res) {
    if (bridge.connected) await bridge.command('objective').catch(() => {});
    const bullets = cfg.mcp.objective;
    json(res, 200, { objective: bullets, text: bullets.map((b) => `- ${b}`).join('\n') });
  }

  async function apiMilestones(res) {
    if (!bridge.connected) return json(res, 503, { error: 'no-game', message: noGame });
    const r = await bridge.command('milestones');
    if (!r.ok) return json(res, 504, { error: r.error, message: "The game didn't answer. Is the tab still open?" });
    json(res, 200, { unlocked: r.state.phase >= cfg.unlocks.mcp, milestones: r.milestones });
  }

  async function apiPurchases(res) {
    if (!bridge.connected) return json(res, 503, { error: 'no-game', message: noGame });
    const r = await bridge.command('purchases');
    if (!r.ok) return json(res, 504, { error: r.error, message: "The game didn't answer. Is the tab still open?" });
    json(res, 200, { ...r.purchases, unlocked: r.state.phase >= cfg.unlocks.mcp });
  }

  async function apiPurchase(req, res) {
    let body;
    try { body = await readJson(req); } catch { return json(res, 400, { error: 'bad-json', message: 'Send a JSON body like {"id": "training"}.' }); }
    if (typeof body?.id !== 'string') return json(res, 400, { error: 'bad-id', message: 'Send {"id": "<purchase id>"}; GET /api/purchases lists the ids.' });
    if (!bridge.connected) return json(res, 503, { error: 'no-game', message: noGame });
    const r = await bridge.command('purchase', { item: body.id });
    if (r.ok) return json(res, 200, { bought: r.item, usage: r.purchases.usage, ...stateBody(r.state) });
    const messages = {
      locked: "That isn't unlocked yet. Close the next funding round first; GET /api/purchases lists what you can buy now.",
      unknown: 'No purchase with that id; GET /api/purchases lists the ids.',
      maxed: 'That upgrade is already maxed out.',
      'cannot-afford': 'Not enough usage to afford that yet. Usage is credits burned since the last purchase; GET /api/purchases shows prices.',
    };
    const status = { locked: 403, unknown: 400, maxed: 409, 'cannot-afford': 409 }[r.error] ?? 504;
    json(res, status, { error: r.error, message: messages[r.error] ?? "The game didn't answer. Is the tab still open?" });
  }

  // Is the player's server up? The sidebar shows it.
  let probeTimer = null;
  if (probeMs) {
    const check = async () => bridge.setUpstream(await proxy.probe());
    check();
    probeTimer = setInterval(check, probeMs);
    probeTimer.unref();
  }
  server.on('close', () => clearInterval(probeTimer));

  return { server, bridge, proxy };
}

// Compare real paths: building a file:// URL by hand breaks on Windows (C:\ paths).
export const isMain = (metaUrl, argv1) => {
  try { return !!argv1 && realpathSync(argv1) === realpathSync(fileURLToPath(metaUrl)); } catch { return false; }
};

if (isMain(import.meta.url, process.argv[1])) {
  const { server } = createServer({ logRequests: !!process.env.LOG_REQUESTS });
  const { port } = config.mcp;
  server.listen(port, '127.0.0.1', () => {
    console.log(`Game server listening on http://localhost:${port} (MCP proxy: /mcp -> ${config.mcp.upstream}, game API: /api)`);
    console.log(`Add it to Claude Code: claude mcp add --transport http ai-credit-clicker http://localhost:${port}/mcp`);
  });
}
