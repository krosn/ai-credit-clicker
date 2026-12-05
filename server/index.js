// Local server for the MCP phase. One process, two jobs:
//   POST /mcp        the MCP endpoint (Streamable HTTP) that Claude Code talks to
//   /bridge/*        the connection to the game open in your browser
//
// No auth yet: it only listens on 127.0.0.1. Phase 4 puts an authorization
// server in front of /mcp (see docs/design/adr).

import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { config } from '../src/config.js';
import { Bridge } from './bridge.js';
import { createMcpServer } from './mcp.js';

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const isLocalOrigin = (o) => { try { return LOCAL.test(new URL(o).host); } catch { return false; } };

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : undefined;
}

export function createServer({ cfg = config, bridge = new Bridge() } = {}) {
  const json = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  const server = http.createServer(async (req, res) => {
    // Guard against DNS rebinding and random web pages: local hosts and origins only.
    if (!LOCAL.test(req.headers.host ?? '')) return json(res, 403, { error: 'bad host' });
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
      if (path === '/mcp') return await handleMcp(req, res);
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

  // Stateless MCP: a fresh server and transport per request. Simple, and fine
  // here because all the state lives in the game.
  async function handleMcp(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST');
      return json(res, 405, { jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null });
    }
    const body = await readJson(req);
    const started = Date.now();
    const msgs = Array.isArray(body) ? body : [body];
    res.on('finish', () => {
      for (const m of msgs) {
        if (!m?.method) continue;
        bridge.logTraffic({
          method: m.method,
          tool: m.method === 'tools/call' ? m.params?.name : undefined,
          status: res.statusCode,
          ms: Date.now() - started,
        });
      }
    });
    const mcp = createMcpServer(bridge, cfg);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); mcp.close(); });
    await mcp.connect(transport);
    await transport.handleRequest(req, res, body);
  }

  return { server, bridge };
}

// Compare real paths: building a file:// URL by hand breaks on Windows (C:\ paths).
export const isMain = (metaUrl, argv1) => {
  try { return !!argv1 && realpathSync(argv1) === realpathSync(fileURLToPath(metaUrl)); } catch { return false; }
};

if (isMain(import.meta.url, process.argv[1])) {
  const { server } = createServer();
  const { port } = config.mcp;
  server.listen(port, '127.0.0.1', () => {
    console.log(`MCP server listening on http://localhost:${port}/mcp`);
    console.log(`Add it to Claude Code: claude mcp add --transport http ai-credit-clicker http://localhost:${port}/mcp`);
  });
}
