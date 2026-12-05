// The bridge between the MCP server and the game running in the browser.
//
// The browser owns the game state (it's the one running the clock and the
// saves). The server never guesses at it. Instead the browser keeps an
// event stream open to the bridge, and the server sends it commands
// ("burn some credits") and waits for the browser to report what happened.
//
//   Claude Code --MCP--> server --SSE command--> browser
//                          ^                        |
//                          +------ POST /bridge/result

import { randomUUID } from 'node:crypto';

export class Bridge {
  constructor({ timeoutMs = 5000, heartbeatMs = 15000 } = {}) {
    this.heartbeatMs = heartbeatMs;
    this.timeoutMs = timeoutMs;
    this.clients = new Set(); // open SSE responses, newest last
    this.pending = new Map(); // command id -> { resolve, timer }
    this.snapshot = null; // last state summary the browser told us about
    this.traffic = []; // recent MCP messages, for the protocol console
    this.upstreamUp = false; // whether the player's MCP server answers
  }

  /** True when a game tab is connected. */
  get connected() {
    return this.clients.size > 0;
  }

  /** Register an SSE response as the game connection. */
  addClient(res) {
    this.clients.add(res);
    // A heartbeat lets the game notice a dead connection and reconnect.
    const beat = setInterval(() => this.send(res, 'ping', {}), this.heartbeatMs);
    res.on('close', () => { clearInterval(beat); this.clients.delete(res); });
    this.send(res, 'hello', { at: Date.now(), upstreamUp: this.upstreamUp });
    for (const t of this.traffic.slice(-100)) this.send(res, 'traffic', t); // catch a fresh tab up
  }

  send(res, event, data) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  broadcast(event, data) {
    for (const res of this.clients) this.send(res, event, data);
  }

  setUpstream(up) {
    if (up === this.upstreamUp) return;
    this.upstreamUp = up;
    this.broadcast('upstream', { up });
  }

  /** The browser reports its latest state (phase, budget, ...). */
  setSnapshot(snapshot) {
    this.snapshot = { ...snapshot, receivedAt: Date.now() };
  }

  /**
   * Send a command to the newest game tab and wait for its result.
   * Resolves with the browser's result, or { ok: false, error } on failure.
   */
  command(type, args = {}) {
    const res = [...this.clients].pop();
    if (!res) return Promise.resolve({ ok: false, error: 'no-game' });
    const id = randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ ok: false, error: 'timeout' });
      }, this.timeoutMs);
      this.pending.set(id, { resolve, timer });
      this.send(res, 'command', { id, type, ...args });
    });
  }

  /** The browser answers a command. Returns false for unknown ids. */
  resolve(id, result) {
    const p = this.pending.get(id);
    if (!p) return false;
    clearTimeout(p.timer);
    this.pending.delete(id);
    if (result?.state) this.setSnapshot(result.state); // keep the cache fresh too
    p.resolve(result);
    return true;
  }

  /**
   * Record one JSON-RPC message seen by the proxy. The game gets these as
   * `traffic` events for the protocol console and Product Milestones.
   */
  logTraffic(entry) {
    this.traffic.push(entry);
    if (this.traffic.length > 200) this.traffic.shift();
    this.broadcast('traffic', entry);
  }
}
