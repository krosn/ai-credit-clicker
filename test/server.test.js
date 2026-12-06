import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ElicitRequestSchema, ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';
import { createServer } from '../server/index.js';
import { createState } from '../src/game/state.js';
import { config } from '../src/config.js';
import { fakeGame, listen, closeServer, waitFor } from './helpers.js';

const noWait = { ...config, mcp: { ...config.mcp, burnWait: { ...config.mcp.burnWait, scale: 0 } } }; // no artificial delay in tests
let startServer, buildReference, buildStarter;
beforeAll(async () => {
  ({ startServer } = await import('../starter/mcp-server/server.js'));
  ({ buildMcpServer: buildReference } = await import('../reference/mcp-server/mcp.js'));
  ({ buildMcpServer: buildStarter } = await import('../starter/mcp-server/mcp.js'));
});

/** The game server plus (optionally) a player's MCP server, on free ports. */
async function rig(build) {
  const { server: gameHttp, proxy } = createServer({ cfg: noWait, upstream: 'http://127.0.0.1:1', probeMs: 0 });
  const port = await listen(gameHttp);
  const base = `http://localhost:${port}`;
  process.env.GAME_URL = base;
  let mine = null;
  if (build) {
    mine = startServer(build, { port: 0 });
    await new Promise((r) => mine.once('listening', r));
    proxy.setUpstream(`http://127.0.0.1:${mine.address().port}`);
  }
  return { base, close: async () => { await closeServer(gameHttp); if (mine) await closeServer(mine); } };
}

describe('game API', () => {
  let r, game, state;
  beforeEach(async () => { r = await rig(); state = createState(config); });
  afterEach(async () => { game?.close(); game = null; await r.close(); });
  const burn = (body) => fetch(`${r.base}/api/burn`, { method: 'POST', body: JSON.stringify(body) });

  it('says the game is not open when no tab is connected', async () => {
    const res = await burn({ amount: 10 });
    expect(res.status).toBe(503);
    expect((await res.json()).message).toContain('open');
    expect((await fetch(`${r.base}/api/state`)).status).toBe(503);
  });

  it('refuses while the server is not funded', async () => {
    game = await fakeGame(r.base, state);
    const res = await burn({ amount: 10 });
    expect(res.status).toBe(403);
    expect((await res.json()).message).toContain('Series A');
    expect(state.totalSpend).toBe(0);
  });

  it('burns once funded, and validates the amount', async () => {
    state.phase = 1;
    game = await fakeGame(r.base, state);
    const res = await burn({ amount: 250, reason: 'testing' });
    expect(res.status).toBe(200);
    expect((await res.json()).burned).toBe(250);
    expect(state.totalSpend).toBe(250);
    for (const amount of [0, -5, 1.5, '10', config.mcp.maxBurnPerCall + 1, undefined]) {
      expect((await burn({ amount })).status).toBe(400);
    }
    expect(state.totalSpend).toBe(250);
    const s = await (await fetch(`${r.base}/api/state`)).json();
    expect(s).toMatchObject({ unlocked: true, maxBurnPerCall: config.mcp.maxBurnPerCall, totalSpend: 250, burnRate: 0, usage: 250 });
  });
});

describe('game API purchases', () => {
  let r, game, state;
  beforeEach(async () => { r = await rig(); state = createState(config); state.phase = 1; state.workers = 2; state.usage = 60; game = await fakeGame(r.base, state); });
  afterEach(async () => { game.close(); await r.close(); });
  const buy = (id) => fetch(`${r.base}/api/purchase`, { method: 'POST', body: JSON.stringify({ id }) });

  it('lists prices and burn rate, and buys with usage', async () => {
    const list = await (await fetch(`${r.base}/api/purchases`)).json();
    expect(list.usage).toBe(60);
    expect(list.items.map((i) => i.id)).toEqual(['hire', 'training']); // Series A: later upgrades are still locked
    expect(list.items.find((i) => i.id === 'training')).toMatchObject({ cost: 50, affordable: true });
    state.phase = 3;
    const later = await (await fetch(`${r.base}/api/purchases`)).json();
    expect(later.items.map((i) => i.id)).toEqual(['hire', 'training', 'frontier', 'autoApprove', 'asdlc']);
    expect(later.items.find((i) => i.id === 'frontier').affordable).toBe(false);
    state.phase = 1;
    const res = await buy('training');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.bought.id).toBe('training');
    expect(body).toMatchObject({ usage: 10, workerRate: 2, burnRate: 4 }); // +1/s per worker, 2 workers
  });

  it('explains why a purchase failed', async () => {
    expect((await buy('frontier')).status).toBe(403); // locked until Series B
    state.phase = 2;
    expect((await buy('frontier')).status).toBe(409);
    state.phase = 1;
    expect((await buy('nonsense')).status).toBe(400);
    state.phase = 0;
    expect((await buy('training')).status).toBe(403);
  });
});

describe('proxy', () => {
  it('tells Claude Code when the player server is down', async () => {
    const r = await rig();
    const res = await fetch(`${r.base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'initialize', params: {} }) });
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.id).toBe(7);
    expect(body.error.message).toContain('Is it running?');
    await r.close();
  });

  it('rejects non-local hosts', async () => {
    const r = await rig();
    const res = await fetch(`${r.base}/api/state`, { headers: { host: 'evil.example' } }).catch(() => null);
    // fetch forbids overriding Host in some runtimes; the guard is also covered by origin
    const res2 = await fetch(`${r.base}/mcp`, { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{}' });
    expect(res2.status).toBe(403);
    void res;
    await r.close();
  });
});

describe('proxy and authentication', () => {
  // A stand-in "player server" that answers every request with one status.
  async function fakeUpstream(status, headers = {}) {
    const seen = [];
    const http = (await import('node:http')).createServer((q, r) => { q.resume(); seen.push(`${q.method} ${q.url}`); r.writeHead(status, { 'content-type': 'application/json', ...headers }); r.end(JSON.stringify({ error: 'nope' })); });
    const port = await listen(http);
    return { url: `http://127.0.0.1:${port}`, seen, close: () => closeServer(http) };
  }
  const init = (base) => fetch(`${base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) });

  for (const status of [401, 403]) {
    it(`explains an upstream ${status} instead of starting a sign-in (phase 2 has no auth)`, async () => {
      const up = await fakeUpstream(status, { 'www-authenticate': 'Bearer' });
      const { server, proxy } = createServer({ upstream: up.url, probeMs: 0 });
      const base = `http://localhost:${await listen(server)}`;
      const res = await init(base);
      expect(res.status).toBe(502);
      expect(res.headers.get('www-authenticate')).toBeNull();
      const body = await res.json();
      expect(body.error.message).toContain(`HTTP ${status}`);
      expect(body.error.message).toContain('not a sign-in problem');
      // and discovery paths are not forwarded, so Claude Code has nothing to start OAuth from
      const wk = await fetch(`${base}/.well-known/oauth-protected-resource`);
      expect(wk.status).toBe(404);
      expect(up.seen.filter((l) => l.includes('well-known'))).toEqual([]);
      void proxy;
      await closeServer(server); await up.close();
    });
  }

  it('records HTTP headers for the console, with credentials cut short', async () => {
    const up = await fakeUpstream(200);
    const { server } = createServer({ upstream: up.url, probeMs: 0 });
    const base = `http://localhost:${await listen(server)}`;
    const game = await fakeGame(base, createState(config));
    await fetch(`${base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', authorization: 'Bearer abcdefghijklmnopqrstuvwxyz', 'x-demo': 'hello' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'x', _meta: { progressToken: 't1' } } }) });
    await waitFor(() => game.traffic.length > 0);
    const e = game.traffic[0];
    expect(e.http.line).toBe('POST /mcp');
    expect(e.http.headers['x-demo']).toBe('hello');
    expect(e.http.headers.authorization).toBe('Bearer abcdefgh...(hidden)');
    expect(JSON.stringify(e)).not.toContain('ijklmnop');
    expect(e.body.params._meta.progressToken).toBe('t1');
    game.close(); await closeServer(server); await up.close();
  });

  it('passes 401 and discovery through once auth is on (phase 4)', async () => {
    const up = await fakeUpstream(401, { 'www-authenticate': 'Bearer resource_metadata="x"' });
    const { server } = createServer({ cfg: { ...config, mcp: { ...config.mcp, auth: true } }, upstream: up.url, probeMs: 0 });
    const base = `http://localhost:${await listen(server)}`;
    const res = await init(base);
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toContain('resource_metadata');
    expect((await fetch(`${base}/.well-known/oauth-protected-resource`)).status).toBe(401);
    await closeServer(server); await up.close();
  });
});

describe('session handling in the starter server', () => {
  it('answers 404 for an unknown session (client should re-initialize) and 400 for none', async () => {
    const r = await rig(() => buildStarter());
    const post = (headers, body) => fetch(`${r.base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) });
    const ping = { jsonrpc: '2.0', id: 1, method: 'ping' };
    const stale = await post({ 'mcp-session-id': 'gone' }, ping);
    expect(stale.status).toBe(404);
    expect((await stale.json()).error.message).toContain('initialize');
    expect((await post({}, ping)).status).toBe(400);
    expect((await fetch(`${r.base}/mcp`, { headers: { 'mcp-session-id': 'gone', accept: 'text/event-stream' } })).status).toBe(404);
    await r.close();
  });
});

describe('the starter server', () => {
  let r, game, state, client;
  beforeEach(async () => {
    r = await rig(() => buildStarter());
    state = createState(config); state.phase = 1;
    game = await fakeGame(r.base, state);
    client = new Client({ name: 'test-claude', version: '0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${r.base}/mcp`)));
  });
  afterEach(async () => { await client.close().catch(() => {}); game.close(); await r.close(); });

  it('connects and reads credits, but does not satisfy the quality milestones yet', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['get_credits']);
    const res = await client.callTool({ name: 'get_credits', arguments: {} });
    expect(res.content[0].text).toContain('Budget left');
    await waitFor(() => game.completed.includes('handshake'));
    expect(game.completed).toEqual(['handshake']); // no describe, no burn
    expect(state.totalSpend).toBe(0);
  });
});

describe('the reference server through the proxy', () => {
  let r, game, state, client;
  beforeEach(async () => {
    r = await rig(() => buildReference({ batchDelayMs: 1 }));
    state = createState(config); state.phase = 1; state.budget = 2_000_000; state.workers = 3;
    game = await fakeGame(r.base, state);
  });
  afterEach(async () => { await client?.close().catch(() => {}); game.close(); await r.close(); });

  async function connect({ elicit = { action: 'accept', content: { approve: true } } } = {}) {
    client = new Client({ name: 'test-claude', version: '0' }, { capabilities: elicit ? { elicitation: {} } : {} });
    if (elicit) client.setRequestHandler(ElicitRequestSchema, async () => elicit);
    client.setNotificationHandler(ToolListChangedNotificationSchema, async () => { await client.listTools(); });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${r.base}/mcp`)));
  }

  it('completes every phase 2 milestone, and the console sees the messages', async () => {
    await connect();
    await client.listTools();
    await client.callTool({ name: 'burn_credits', arguments: { amount: 100, reason: 'warm up' } });
    expect((await client.listTools()).tools.map((t) => t.name)).not.toContain('batch_burn');
    await client.callTool({ name: 'burn_credits', arguments: { amount: 900, reason: 'big one' } }); // under the 1,000 limit: no approval needed
    const mission = await client.readResource({ uri: 'game://mission' });
    expect(mission.contents[0].text).toContain('- Burning more credits is good');
    await waitFor(() => game.completed.includes('mission-resource'));
    expect(game.completed).not.toContain('resource');
    await client.readResource({ uri: 'game://state' });
    await client.getPrompt({ name: 'burn', arguments: { amount: '500' } });
    // A long job reports progress (milestone 7), before batch_burn exists.
    const steps = [];
    await client.callTool({ name: 'burn_in_steps', arguments: { amount: 500 } }, undefined, { onprogress: (p) => steps.push(p.progress) });
    expect(steps).toEqual([1, 2, 3, 4, 5]);
    await waitFor(() => game.completed.includes('progress'));
    // Still under 10,000 burned: no batch tool yet.
    expect((await client.listTools()).tools.map((t) => t.name)).not.toContain('batch_burn');
    for (let i = 0; i < 9; i++) await client.callTool({ name: 'burn_credits', arguments: { amount: 1000 } });
    // 10,000+ burned while the server runs: batch_burn appears and the client was told
    await waitFor(() => game.completed.includes('list-changed'));
    const names = (await client.listTools()).tools.map((t) => t.name);
    expect(names).toContain('batch_burn');
    // finishing list-changed raised the limit to 10,000; the approval milestone is next
    const max = async () => (await (await fetch(`${r.base}/api/state`)).json()).maxBurnPerCall;
    expect(await max()).toBe(10_000);
    const progress = [];
    const before = state.totalSpend;
    const batch = await client.callTool({ name: 'batch_burn', arguments: { amount: 2500 } }, undefined, { onprogress: (p) => progress.push(p.progress) });
    expect(batch.content[0].text).toContain('2,500');
    expect(progress).toEqual([2500]); // one piece: the game's max burn per call is now 10,000
    expect(game.completed).toContain('elicitation'); // over 1,000, so the player was asked
    expect(await max()).toBe(100_000);
    expect(state.totalSpend - before).toBe(2500);
    // shopping: the model reads the burn rate and prices, then buys an upgrade
    const credits = await client.callTool({ name: 'get_credits', arguments: {} });
    expect(credits.content[0].text).toContain('Burn rate: 3 credits/s'); // 3 workers x 1/s
    const shop = await client.callTool({ name: 'list_purchases', arguments: {} });
    expect(shop.content[0].text).toContain('training');
    expect(game.completed).not.toContain('catalog-resource');
    const catalog = await client.readResource({ uri: 'game://catalog' });
    expect(catalog.contents[0].text).toContain('Product milestones:');
    expect(catalog.contents[0].text).toContain('training');
    expect(catalog.contents[0].text).toContain('(current)');
    const bought = await client.callTool({ name: 'buy_upgrade', arguments: { id: 'training' } });
    expect(bought.content[0].text).toContain('Bought AI Training');
    expect(state.upgrades.training).toBe(1);
    state.usage = 0;
    const broke = await client.callTool({ name: 'buy_upgrade', arguments: { id: 'training' } });
    expect(broke.isError).toBe(true);
    expect(broke.content[0].text).toContain('afford');
    await client.readResource({ uri: 'game://catalog' }); // the catalog milestone unlocks once purchases are done
    await waitFor(() => game.completed.length === 11);
    expect(new Set(game.completed)).toEqual(new Set(['handshake', 'describe', 'first-burn', 'mission-resource', 'resource', 'catalog-resource', 'prompt', 'list-changed', 'progress', 'auto-purchase', 'elicitation']));
    expect(state.totalSpend).toBe(10_500 + 2500);

    // The proxy recorded both directions, with responses matched to their methods.
    const seen = game.traffic.map((t) => `${t.dir} ${t.kind} ${t.method}`);
    for (const want of ['c2s request initialize', 's2c response initialize', 'c2s request tools/list', 's2c response tools/list', 'c2s request tools/call',
      's2c response tools/call', 's2c request elicitation/create', 'c2s response elicitation/create', 's2c notification notifications/tools/list_changed', 's2c notification notifications/progress']) {
      expect(seen).toContain(want);
    }
  });

  it('does not burn when the player declines the elicitation', async () => {
    game.close(); // start again with everything before the approval milestone already done
    game = await fakeGame(r.base, state, { done: ['handshake', 'describe', 'first-burn', 'mission-resource', 'resource', 'prompt', 'progress'] });
    await connect({ elicit: { action: 'decline' } });
    await client.listTools();
    for (let i = 0; i < 10; i++) await client.callTool({ name: 'burn_credits', arguments: { amount: 1000 } });
    await waitFor(() => game.completed.includes('list-changed'));
    const res = await client.callTool({ name: 'batch_burn', arguments: { amount: 2000 } });
    expect(res.content[0].text).toContain('did not approve');
    expect(state.totalSpend).toBe(10_000);
    expect(game.completed).not.toContain('elicitation');
  });

  it('turns game errors into messages Claude can read', async () => {
    state.phase = 0; // not funded
    await connect({ elicit: null });
    const res = await client.callTool({ name: 'burn_credits', arguments: { amount: 5 } });
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain('Series A');
    expect(game.completed).not.toContain('first-burn');
  });
});
