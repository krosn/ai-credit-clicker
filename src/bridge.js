// The game's side of the bridge to the local MCP server (server/).
// Opens an event stream, applies commands ("burn") and reports state back.
// If the server isn't running, it quietly keeps retrying.

import { config } from './config.js';

const base = `http://localhost:${config.mcp.port}/bridge`;

/**
 * handlers.command(cmd) -> result object (sent back to the server)
 * handlers.snapshot() -> state summary
 * handlers.traffic(entry), handlers.status(connected)
 */
export function connectBridge(handlers) {
  const post = (path, body) =>
    fetch(`${base}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
  const pushState = () => post('state', handlers.snapshot());

  const es = new EventSource(`${base}/events`); // reconnects by itself
  es.addEventListener('hello', () => { handlers.status(true); pushState(); });
  es.addEventListener('error', () => handlers.status(false));
  es.addEventListener('command', (e) => {
    const cmd = JSON.parse(e.data);
    const result = handlers.command(cmd);
    post('result', { id: cmd.id, ...result });
  });
  es.addEventListener('traffic', (e) => handlers.traffic(JSON.parse(e.data)));
  const timer = setInterval(() => { if (es.readyState === EventSource.OPEN) pushState(); }, 2000);

  return { pushState, close() { es.close(); clearInterval(timer); } };
}
