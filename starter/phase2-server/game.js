// A tiny client for the game's HTTP API (docs/mcp-server.md). Provided for you:
// the interesting part of phase 2 is the MCP side, in mcp.js.
//
//   GET  /api/state  -> { phase, phaseName, budget, totalSpend, workers, unlocked, maxBurnPerCall }
//   POST /api/burn   { amount, reason? } -> { burned, ...state }
//
// Both throw an Error whose message explains what went wrong (game closed,
// server not funded yet, bad amount, ...). Return that message from your tool
// with `isError: true` so the model can read it and tell the player.

const baseUrl = () => process.env.GAME_URL ?? 'http://localhost:3939';

async function call(path, init) {
  let res;
  try {
    res = await fetch(`${baseUrl()}${path}`, init);
  } catch {
    throw new Error(`Can't reach the game at ${baseUrl()}. Is \`npm start\` running in the game repo?`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message ?? `The game answered HTTP ${res.status}.`);
  return body;
}

export const getState = () => call('/api/state');

export const burn = (amount, reason) =>
  call('/api/burn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ amount, reason }) });
