// The plumbing: an HTTP server that speaks MCP's "Streamable HTTP" transport,
// with one MCP session per connected client. You shouldn't need to edit this
// file; your work is in mcp.js.
//
// Why sessions? Server-to-client messages (list_changed, progress, elicitation)
// need a client that stays connected, and each session gets its own McpServer.

import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : undefined;
}

/** Start the server. `buildMcpServer()` returns a fresh McpServer for each session. */
export function startServer(buildMcpServer, { port = Number(process.env.PORT ?? 3940) } = {}) {
  const sessions = new Map(); // session id -> transport

  const http_ = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path !== '/mcp') { res.writeHead(404); return res.end('Not found'); }
    try {
      const sid = req.headers['mcp-session-id'];
      if (req.method === 'POST') {
        const body = await readJson(req);
        let transport = sid ? sessions.get(sid) : undefined;
        if (!transport && !sid && isInitializeRequest(body)) {
          transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: randomUUID,
            onsessioninitialized: (id) => sessions.set(id, transport),
          });
          transport.onclose = () => { if (transport.sessionId) sessions.delete(transport.sessionId); };
          await buildMcpServer().connect(transport);
        }
        // The spec says: a session id the server doesn't know (e.g. after a restart) is a 404, which
        // tells the client to start over with `initialize`; a request with no session id at all is a 400.
        if (!transport && sid) return rpcError(res, 404, 'Session not found. Send `initialize` to start a new session.');
        if (!transport) return rpcError(res, 400, 'No valid session. Send `initialize` first, or reconnect (/mcp in Claude Code).');
        return await transport.handleRequest(req, res, body);
      }
      // GET opens the stream the server uses for notifications; DELETE ends the session.
      const transport = sid ? sessions.get(sid) : undefined;
      if (!transport) return sid ? rpcError(res, 404, 'Session not found.') : rpcError(res, 400, 'No valid session.');
      return await transport.handleRequest(req, res);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) rpcError(res, 500, String(err.message ?? err));
    }
  });

  http_.listen(port, '127.0.0.1', () => console.log(`My MCP server: http://localhost:${port}/mcp (the game forwards to it)`));
  return http_;
}

function rpcError(res, status, message) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

// `npm start` runs this file; `import`ing it (the reference server does) doesn't.
const isMain = (() => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) {
  const { buildMcpServer } = await import('./mcp.js');
  startServer(buildMcpServer);
}
