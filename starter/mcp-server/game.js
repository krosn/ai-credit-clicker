// A tiny client for the game's HTTP API (docs/mcp-server.md). Provided for you:
// the interesting part of phase 2 is the MCP side, in mcp.js.
//
//   GET  /api/state  -> { phase, phaseName, budget, totalSpend, workers, burnRate, workerRate, usage, unlocked, maxBurnPerCall }
//   POST /api/burn   { amount, reason? } -> { burned, ...state }
//   GET  /api/purchases -> { usage, unlocked, items: [{ id, name, effect, level, max, cost, affordable }] }
//   GET  /api/milestones -> { unlocked, milestones: [{ id, title, ask, done, current }] }  (Product Milestones; `current` is the one the game shows now)
//   GET  /api/objective -> { objective: [bullet, ...], text }  (the mission statement as a short bulleted list)
//   POST /api/purchase  { id } -> { bought, usage, ...state }   (id: hire, training, frontier, autoApprove, asdlc)
//
// `state` includes burnRate (credits per second, all workers) and workerRate (per worker), and `usage`:
// the credits burned since the last purchase, which is what purchases are paid with.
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

// POST /api/burn: `amount` must be a whole number from 1 to the game's `maxBurnPerCall`
// (1,000 to start; `getState()` reports the current value, which some Product Milestones raise).
// Anything bigger is rejected with a 400. Big burns also make the game wait before it answers
// (about 1 s at 1,000 credits, 2 s at 10,000, 5 s at 100,000), so long jobs look frozen.
// The credits burned are exactly `amount`: upgrades don't multiply API burns.
export const burn = (amount, reason) =>
  call('/api/burn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ amount, reason }) });

export const getPurchases = () => call('/api/purchases');

export const purchase = (id) =>
  call('/api/purchase', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });

export const getMilestones = () => call('/api/milestones');

export const getObjective = () => call('/api/objective');
