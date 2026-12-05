// What the player's server exposes, as seen on the wire: the latest tool list
// and how many calls to each tool succeeded. Fed with the same events as the
// Product Milestones tracker.

export function createToolStats() {
  let tools = []; // from the latest tools/list response
  const calls = new Map(); // rpc id -> tool name, for calls in flight
  const ok = {}; // tool name -> successful calls

  function observe(e) {
    if (e.type !== 'rpc') return;
    const { dir, kind, method, body } = e;
    if (dir === 'c2s' && kind === 'request' && method === 'tools/call') calls.set(body.id, body.params?.name);
    if (dir === 's2c' && kind === 'response') {
      if (method === 'tools/list' && e.ok) tools = (body.result?.tools ?? []).map((t) => ({ name: t.name, description: t.description ?? '' }));
      if (method === 'tools/call') {
        const name = calls.get(body.id);
        calls.delete(body.id);
        // A tool that answers with isError is a failed call, even though JSON-RPC succeeded.
        if (name && e.ok && !body.result?.isError) ok[name] = (ok[name] ?? 0) + 1;
      }
    }
  }

  return {
    observe,
    /** Rows for the window: every listed tool, plus any called tool that is no longer listed. */
    rows() {
      const rows = tools.map((t) => ({ ...t, ok: ok[t.name] ?? 0 }));
      for (const [name, n] of Object.entries(ok)) if (!tools.some((t) => t.name === name)) rows.push({ name, description: '(no longer listed)', ok: n });
      return rows;
    },
    get total() { return Object.values(ok).reduce((a, b) => a + b, 0); },
  };
}
