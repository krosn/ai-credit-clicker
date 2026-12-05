// A recording reverse proxy for the player's MCP server.
//
// Claude Code talks to the game (http://localhost:3939/mcp). The game forwards
// each request, unchanged, to the player's own server, and copies every
// JSON-RPC message it sees in either direction to `onMessage`. That copy feeds
// the protocol console and the Product Milestones (see docs/mcp-server.md).
//
// Streaming matters: a server may answer a POST with an event stream (progress
// notifications, elicitation requests) or hold a GET stream open for
// notifications, so responses are piped through as they arrive.

import http from 'node:http';

const HOP_BY_HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection', 'te', 'trailer']);

/** Parses a server-sent event stream incrementally; calls onEvent(dataString) per event. */
export function sseParser(onEvent) {
  let buf = '';
  return (chunk) => {
    buf += chunk.toString('utf8').replace(/\r\n/g, '\n');
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, '')).join('\n');
      if (data) onEvent(data);
    }
  };
}

export function createProxy({ upstream, onMessage, passAuth = false }) {
  let target = new URL(upstream);
  let seq = 0;
  // JSON-RPC ids are only unique per direction and session, so remember who asked what.
  const asked = { c2s: new Map(), s2c: new Map() }; // `${session}|${id}` -> { method, at }

  const emit = (e) => onMessage({ seq: ++seq, at: Date.now(), ...e });

  /** Record one JSON-RPC message. `dir` is who sent it: c2s (client to server) or s2c. */
  function record(dir, session, msg, status, http) {
    if (!msg || typeof msg !== 'object') return;
    const hasId = msg.id !== undefined && msg.id !== null;
    if (msg.method) {
      const kind = hasId ? 'request' : 'notification';
      if (hasId) asked[dir].set(`${session}|${msg.id}`, { method: msg.method, at: Date.now() });
      emit({ dir, kind, method: msg.method, rpcId: hasId ? msg.id : undefined, body: msg, http });
    } else if (hasId) {
      // A response travels the opposite way to the request it answers.
      const from = dir === 'c2s' ? 's2c' : 'c2s';
      const key = `${session}|${msg.id}`;
      const q = asked[from].get(key);
      asked[from].delete(key);
      emit({ dir, kind: 'response', method: q?.method, rpcId: msg.id, ok: !msg.error, ms: q ? Date.now() - q.at : undefined, status, body: msg, http });
    }
  }

  const recordAll = (dir, session, body, status, http) => {
    for (const m of Array.isArray(body) ? body : [body]) record(dir, session, m, status, http);
  };
  const tryJson = (s) => { try { return JSON.parse(s); } catch { return undefined; } };

  /** Forward `req` to the player's server and relay its answer. */
  async function handle(req, res) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const session = req.headers['mcp-session-id'] ?? ''; // as sent by the client; also keys the answers
    const isPost = req.method === 'POST';
    const parsed = isPost ? tryJson(body.toString('utf8')) : undefined;
    const isMcp = new URL(req.url, 'http://x').pathname === '/mcp';
    if (isMcp && parsed) recordAll('c2s', session, parsed, undefined, { line: `${req.method} ${req.url}`, headers: showHeaders(req.headers) });

    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) {
      if (HOP_BY_HOP.has(k) || k === 'host' || k === 'accept-encoding' || k === 'content-length') continue;
      headers[k] = v;
    }
    headers.host = target.host;
    if (body.length) headers['content-length'] = body.length;

    // Phase 2 has no authentication. If the player's server answers 401/403 anyway, passing
    // that through makes Claude Code start an OAuth sign-in that can't work (and fail with a
    // baffling "Dynamic Client Registration" error), so explain it instead. Phase 4 sets passAuth.
    const refuse = (message) => {
      emit({ dir: 's2c', kind: 'http-error', status: 502, body: { status: 502, message } });
      console.error(`[proxy] ${message}`);
      if (res.headersSent) return res.destroy();
      res.writeHead(502, { 'content-type': 'application/json' });
      const id = Array.isArray(parsed) ? null : parsed?.id ?? null;
      res.end(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32603, message } }));
    };

    const ureq = http.request({
      host: target.hostname, port: target.port || 80, method: req.method, path: req.url, headers,
    }, (ures) => {
      if (!passAuth && (ures.statusCode === 401 || ures.statusCode === 403)) {
        const bits = [];
        ures.on('data', (c) => { if (bits.join('').length < 300) bits.push(c.toString('utf8')); });
        ures.on('end', () => refuse(
          `Your MCP server at ${upstream} answered HTTP ${ures.statusCode} to ${req.method} ${req.url}${bits.length ? ` (${bits.join('').slice(0, 200)})` : ''}. ` +
          'The game does not use authentication in phase 2, so this is not a sign-in problem: check that port is really your server (curl -i http://localhost:3940/mcp) and that nothing else is listening there.'));
        return;
      }
      const out = {};
      for (const [k, v] of Object.entries(ures.headers)) if (!HOP_BY_HOP.has(k)) out[k] = v;
      res.writeHead(ures.statusCode ?? 502, out);
      const type = String(ures.headers['content-type'] ?? '');
      let sse = null;
      const parts = [];
      if (isMcp && type.includes('text/event-stream')) {
        sse = sseParser((data) => { const j = tryJson(data); if (j) recordAll('s2c', session, j, ures.statusCode, { line: `HTTP ${ures.statusCode}`, headers: showHeaders(ures.headers) }); });
      }
      ures.on('data', (c) => {
        res.write(c);
        if (sse) sse(c); else if (isMcp && type.includes('json')) parts.push(c);
      });
      ures.on('end', () => {
        res.end();
        if (parts.length) { const j = tryJson(Buffer.concat(parts).toString('utf8')); if (j) recordAll('s2c', session, j, ures.statusCode, { line: `HTTP ${ures.statusCode}`, headers: showHeaders(ures.headers) }); }
        if (isMcp && ures.statusCode >= 400 && !parts.length && !sse) {
          emit({ dir: 's2c', kind: 'http-error', status: ures.statusCode, body: { status: ures.statusCode, headers: pick(ures.headers, ['www-authenticate', 'content-type']) } });
        }
      });
      ures.on('error', () => res.destroy());
    });

    ureq.on('error', (err) => refuse(`The game could not reach your MCP server at ${upstream} (${err.code ?? err.message}). Is it running?`));
    res.on('close', () => ureq.destroy());
    ureq.end(body);
  }

  /** True if something answers HTTP at the upstream address. */
  function probe(timeoutMs = 1000) {
    return new Promise((resolve) => {
      const r = http.request({ host: target.hostname, port: target.port || 80, method: 'GET', path: '/', timeout: timeoutMs }, (x) => { x.resume(); resolve(true); });
      r.on('error', () => resolve(false));
      r.on('timeout', () => { r.destroy(); resolve(false); });
      r.end();
    });
  }

  // Re-point the proxy (tests start the player's server on a free port first).
  const setUpstream = (url) => { upstream = url; target = new URL(url); };

  return { handle, probe, setUpstream };
}

// Headers as shown in the console. Credentials are cut short: this is a learning tool, but
// a token pasted into a screenshot is still a token.
const SECRET = new Set(['authorization', 'cookie', 'set-cookie', 'proxy-authorization']);
const showHeaders = (h) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k, SECRET.has(k) ? String(v).replace(/^(\S+\s+)?(.{0,8}).*$/, (_, scheme = '', head) => `${scheme}${head}...(hidden)`) : v]));

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k]).map((k) => [k, o[k]]));
