import { describe, it, expect } from 'vitest';
import { createToolStats } from '../src/game/toolStats.js';

const rpc = (dir, kind, method, body, ok = true) => ({ type: 'rpc', dir, kind, method, body, ok });

describe('tool stats', () => {
  it('lists tools and counts only successful calls', () => {
    const s = createToolStats();
    s.observe(rpc('s2c', 'response', 'tools/list', { id: 1, result: { tools: [{ name: 'burn', description: 'Burns.' }, { name: 'get', description: 'Gets.' }] } }));
    for (const [id, result, ok] of [[2, { content: [] }, true], [3, { isError: true, content: [] }, true], [4, undefined, false], [5, { content: [] }, true]]) {
      s.observe(rpc('c2s', 'request', 'tools/call', { id, params: { name: 'burn' } }));
      s.observe(rpc('s2c', 'response', 'tools/call', { id, result }, ok));
    }
    expect(s.rows()).toEqual([{ name: 'burn', description: 'Burns.', ok: 2 }, { name: 'get', description: 'Gets.', ok: 0 }]);
    expect(s.total).toBe(2);
  });

  it('keeps counts for tools that disappear from the list', () => {
    const s = createToolStats();
    s.observe(rpc('c2s', 'request', 'tools/call', { id: 1, params: { name: 'old' } }));
    s.observe(rpc('s2c', 'response', 'tools/call', { id: 1, result: {} }));
    s.observe(rpc('s2c', 'response', 'tools/list', { id: 2, result: { tools: [] } }));
    expect(s.rows()).toEqual([{ name: 'old', description: '(no longer listed)', ok: 1 }]);
  });
});
