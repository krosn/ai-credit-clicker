// The game's side of the bridge to the local MCP server (server/).
// Opens an event stream, applies commands ("burn") and reports state back.
// If the server isn't running (or restarts), it keeps retrying with backoff.

import { config } from './config.js';

const base = `http://localhost:${config.mcp.port}/bridge`;
const MIN_DELAY = 1000;
const MAX_DELAY = 10000;
const SILENCE_MS = 35000; // the server sends a heartbeat every 15s

/**
 * handlers.command(cmd) -> result object (sent back to the server)
 * handlers.snapshot() -> state summary
 * handlers.traffic(entry), handlers.status(connected), handlers.upstream(up)
 */
export function connectBridge(handlers) {
  const post = (path, body) =>
    fetch(`${base}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
  const pushState = () => post('state', handlers.snapshot());

  let es = null;
  let delay = MIN_DELAY;
  let retryTimer = null;
  let watchdog = null;
  let closed = false;

  function heard() {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => lost(), SILENCE_MS);
  }

  // Drop the connection and try again after a backoff.
  function lost() {
    if (closed) return;
    es?.close();
    es = null;
    clearTimeout(watchdog);
    handlers.status(false);
    clearTimeout(retryTimer);
    retryTimer = setTimeout(open, delay);
    delay = Math.min(delay * 2, MAX_DELAY);
  }

  function open() {
    if (closed) return;
    es = new EventSource(`${base}/events`);
    es.addEventListener('hello', (e) => { delay = MIN_DELAY; heard(); handlers.status(true); handlers.upstream?.(JSON.parse(e.data).upstreamUp); pushState(); });
    es.addEventListener('upstream', (e) => { heard(); handlers.upstream?.(JSON.parse(e.data).up); });
    es.addEventListener('ping', heard);
    // Browsers retry some errors themselves but give up on others, so always
    // take over: a fresh connection after our own backoff.
    es.addEventListener('error', lost);
    es.addEventListener('command', (e) => {
      heard();
      const cmd = JSON.parse(e.data);
      const result = handlers.command(cmd);
      post('result', { id: cmd.id, ...result });
    });
    es.addEventListener('traffic', (e) => { heard(); handlers.traffic(JSON.parse(e.data)); });
  }

  open();
  const timer = setInterval(() => { if (es?.readyState === EventSource.OPEN) pushState(); }, 2000);

  return { pushState, close() { closed = true; es?.close(); clearInterval(timer); clearTimeout(retryTimer); clearTimeout(watchdog); } };
}
