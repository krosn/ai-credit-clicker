// Test stand-ins: a fake browser (the game tab) and a way to start MCP servers on free ports.
import { config } from '../src/config.js';
import { mcpBurn, maxBurnPerCall, mcpUnlocked, phaseInfo, purchaseList, purchase, burnRate, workerRate } from '../src/game/state.js';
import { createTracker, ACTIVE_MILESTONES } from '../src/game/productMilestones.js';

/** Plays the part of the browser: holds game state, answers bridge commands, feeds the tracker like main.js does. */
export async function fakeGame(base, state, { onBurn, done } = {}) {
  const ctrl = new AbortController();
  const res = await fetch(`${base}/bridge/events`, { signal: ctrl.signal });
  const tracker = createTracker(done);
  if (done) state.productMilestones = tracker.done;
  const traffic = [];
  const completed = [];
  const snap = () => ({ phase: state.phase, phaseName: phaseInfo(config, state.phase).name, budget: state.budget, totalSpend: state.totalSpend, workers: state.workers, burnRate: burnRate(config, state), workerRate: workerRate(config, state), usage: state.usage, maxBurnPerCall: maxBurnPerCall(config, state) });
  const post = (path, body) => fetch(`${base}/bridge/${path}`, { method: 'POST', body: JSON.stringify(body) });
  const feed = (e) => { for (const m of tracker.observe(e)) completed.push(m.id); state.productMilestones = tracker.done; };
  await post('state', snap());
  (async () => {
    const dec = new TextDecoder();
    let buf = '';
    try {
      for await (const chunk of res.body) {
        buf += dec.decode(chunk);
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /event: (.*)/.exec(block)?.[1];
          const data = JSON.parse(/data: (.*)/.exec(block)[1]);
          if (ev === 'traffic') { traffic.push(data); feed({ type: 'rpc', ...data, ok: data.ok }); }
          if (ev !== 'command') continue;
          if (data.type === 'status') { await post('result', { id: data.id, ok: true, state: snap() }); continue; }
          if (data.type === 'milestones') { await post('result', { id: data.id, ok: true, milestones: ACTIVE_MILESTONES.map((m) => ({ id: m.id, title: m.title, ask: m.ask, done: tracker.isDone(m.id), current: tracker.isUnlocked(m.id) })), state: snap() }); continue; }
          if (data.type === 'objective') { feed({ type: 'objective' }); await post('result', { id: data.id, ok: true, state: snap() }); continue; }
          if (data.type === 'purchases') { await post('result', { id: data.id, ok: true, purchases: purchaseList(config, state), state: snap() }); continue; }
          if (data.type === 'purchase') {
            const p = mcpUnlocked(config, state) ? purchase(config, state, data.item) : { ok: false, error: 'locked' };
            if (p.ok) feed({ type: 'purchase', id: data.item });
            await post('result', p.ok ? { id: data.id, ok: true, item: purchaseList(config, state).items.find((i) => i.id === data.item), purchases: purchaseList(config, state), state: snap() } : { id: data.id, ok: false, error: p.error });
            continue;
          }
          const r = mcpBurn(config, state, data.amount);
          if (r.ok) { onBurn?.(data); feed({ type: 'burn', amount: r.burned }); }
          await post('result', r.ok ? { id: data.id, ok: true, burned: r.burned, state: snap() } : { id: data.id, ok: false, error: r.error, max: r.max });
        }
      }
    } catch (e) { if (e.name !== "AbortError") console.error("fakeGame:", e); }
  })();
  return { traffic, completed, tracker, close: () => ctrl.abort() };
}

export const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
export const closeServer = (server) => new Promise((resolve) => { server.closeAllConnections?.(); server.close(() => resolve()); });
export const waitFor = async (fn, ms = 3000) => {
  const t = Date.now();
  while (Date.now() - t < ms) { if (fn()) return; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error('timed out waiting');
};
