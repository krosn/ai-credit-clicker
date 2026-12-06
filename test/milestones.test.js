import { describe, it, expect } from 'vitest';
import { createTracker, describesWell, unlockedIds, ACTIVE_MILESTONES, PRODUCT_MILESTONES } from '../src/game/productMilestones.js';
import { config } from '../src/config.js';
import { maxBurnPerCall, burnWaitMs } from '../src/game/state.js';
import { annotate, label } from '../src/game/annotate.js';

const rpc = (dir, kind, method, body = {}, ok = true) => ({ type: 'rpc', dir, kind, method, body, ok });
const ids = (list) => list.map((m) => m.id);
/** A tracker where everything before `id` is already done, so `id` is unlocked. */
const at = (id) => createTracker(ACTIVE_MILESTONES.slice(0, ACTIVE_MILESTONES.findIndex((m) => m.id === id)).map((m) => m.id));

describe('describesWell', () => {
  const good = { name: 'burn_credits', description: 'Burns credits in the game; call it when the player asks you to spend some.', inputSchema: { properties: { amount: { description: 'How many' } } } };
  it('accepts a burn tool with a long description and described parameters', () => expect(describesWell([good])).toBe(true));
  it('rejects a short description', () => expect(describesWell([{ ...good, description: 'Burns.' }])).toBe(false));
  it('rejects a parameter without a description', () => expect(describesWell([{ ...good, inputSchema: { properties: { amount: {} } } }])).toBe(false));
  it('rejects a tool with no parameters (nothing for Claude to choose)', () => expect(describesWell([{ ...good, inputSchema: { properties: {} } }])).toBe(false));
  it('wants "burn" in the name', () => expect(describesWell([{ ...good, name: 'do_thing' }])).toBe(false));
});

describe('tracker', () => {
  it('has phase 2 checks for every active item and teasers for the rest', () => {
    expect(ACTIVE_MILESTONES).toHaveLength(11);
    expect(PRODUCT_MILESTONES.filter((m) => m.phase > 2).length).toBeGreaterThan(0);
  });

  it('completes the handshake on a successful initialize only', () => {
    const t = createTracker();
    expect(t.observe(rpc('s2c', 'response', 'initialize', { error: {} }, false))).toEqual([]);
    expect(ids(t.observe(rpc('s2c', 'response', 'initialize', { result: {} })))).toEqual(['handshake']);
    expect(t.observe(rpc('s2c', 'response', 'initialize', { result: {} }))).toEqual([]); // once
  });

  it('counts a burn only while a tools/call is open', () => {
    const t = at('first-burn');
    expect(t.observe({ type: 'burn', amount: 600 })).toEqual([]); // e.g. someone ran curl
    t.observe(rpc('c2s', 'request', 'tools/call', { id: 1, params: { name: 'x', arguments: { amount: 600 } } }));
    expect(ids(t.observe({ type: 'burn', amount: 600 })).sort()).toEqual(['first-burn']);
  });

  it('ignores ids of removed milestones from older saves', () => {
    const t = createTracker(['handshake', 'big-burn']);
    expect(t.done).toEqual(['handshake']);
  });

  it('counts a purchase only while a tools/call is open', () => {
    const t = at('auto-purchase');
    expect(t.observe({ type: 'purchase', id: 'training' })).toEqual([]);
    t.observe(rpc('c2s', 'request', 'tools/call', { id: 1, params: { name: 'buy' } }));
    expect(ids(t.observe({ type: 'purchase', id: 'training' }))).toEqual(['auto-purchase']);
  });

  it('wants list_changed followed by a refresh of the tool list', () => {
    const t = at('list-changed');
    expect(t.observe(rpc('s2c', 'response', 'tools/list', { result: { tools: [] } }))).toEqual([]);
    t.observe(rpc('s2c', 'notification', 'notifications/tools/list_changed'));
    expect(ids(t.observe(rpc('s2c', 'response', 'tools/list', { result: { tools: [] } })))).toEqual(['list-changed']);
  });

  it('wants progress during a call', () => {
    const t = at('progress');
    expect(t.observe(rpc('s2c', 'notification', 'notifications/progress'))).toEqual([]);
    t.observe(rpc('c2s', 'request', 'tools/call', { id: 4, params: {} }));
    expect(ids(t.observe(rpc('s2c', 'notification', 'notifications/progress')))).toEqual(['progress']);
  });

  it('wants an accepted elicitation', () => {
    const t = at('elicitation');
    expect(t.observe(rpc('c2s', 'response', 'elicitation/create', { result: { action: 'accept' } }))).toEqual([]); // nobody asked
    t.observe(rpc('s2c', 'request', 'elicitation/create', { id: 'e' }));
    expect(t.observe(rpc('c2s', 'response', 'elicitation/create', { result: { action: 'decline' } }))).toEqual([]);
    expect(ids(t.observe(rpc('c2s', 'response', 'elicitation/create', { result: { action: 'accept' } })))).toEqual(['elicitation']);
  });

  it('does not count the mission read as the state or catalog resource', () => {
    const t = at('mission-resource');
    t.observe(rpc('c2s', 'request', 'resources/read', { id: 1, params: { uri: 'game://mission' } }));
    expect(t.observe({ type: 'objective' })).toEqual([]);
    expect(ids(t.observe(rpc('s2c', 'response', 'resources/read', { id: 1, result: { contents: [{ uri: 'game://mission', text: 'x' }] } })))).toEqual(['mission-resource']);
    // a plain read afterwards is still the first "resource", and only the second distinct uri is the catalog
    t.observe(rpc('c2s', 'request', 'resources/read', { id: 2, params: { uri: 'game://state' } }));
    expect(ids(t.observe(rpc('s2c', 'response', 'resources/read', { id: 2, result: { contents: [{ uri: 'game://state', text: 'x' }] } })))).toEqual(['resource']);
  });

  it('wants a second, different resource for the catalog milestone', () => {
    const t = createTracker(ACTIVE_MILESTONES.map((m) => m.id).filter((id) => id !== 'resource' && id !== 'catalog-resource'));
    const read = (id, uri) => [t.observe(rpc('c2s', 'request', 'resources/read', { id, params: { uri } })), t.observe(rpc('s2c', 'response', 'resources/read', { id, result: { contents: [{ uri, text: 'x' }] } }))].flat();
    expect(ids(read(1, 'game://state'))).toEqual(['resource']);
    expect(read(2, 'game://state')).toEqual([]);
    expect(ids(read(3, 'game://catalog'))).toEqual(['catalog-resource']);
  });

  it('keeps milestones locked until the one before them is done, and can be reordered', () => {
    const t = createTracker();
    expect(t.observe(rpc('s2c', 'response', 'prompts/get', { result: { messages: [{}] } }))).toEqual([]); // prompt is far ahead
    expect(t.isUnlocked('handshake')).toBe(true);
    expect(t.isUnlocked('describe')).toBe(false);
    // An older milestone left open (e.g. after reordering) doesn't hold the next ones back.
    const skipped = createTracker(['handshake', 'first-burn']);
    expect(skipped.isUnlocked('describe')).toBe(true); // still open
    expect(skipped.isUnlocked('mission-resource')).toBe(true); // next after the latest done
    expect(skipped.isUnlocked('resource')).toBe(false);
    expect(unlockedIds(['handshake', 'first-burn'])).toEqual(['describe', 'mission-resource']);
    expect(ids(skipped.observe(rpc('s2c', 'response', 'tools/list', { result: { tools: [{ name: 'burn', description: 'x'.repeat(70), inputSchema: { properties: { a: { description: 'a' } } } }] } })))).toEqual(['describe']);
  });

  it('states rewards in the description, and the config grants them', () => {
    for (const [id, max] of Object.entries(config.mcp.burnLimitRewards)) {
      const m = PRODUCT_MILESTONES.find((x) => x.id === id);
      expect(m.reward, id).toContain(max.toLocaleString('en-US'));
      expect(maxBurnPerCall(config, { productMilestones: [id] })).toBe(max);
    }
    expect(maxBurnPerCall(config, { productMilestones: [] })).toBe(1000);
  });

  it('puts progress before batch_burn, and approval right after it', () => {
    const order = ACTIVE_MILESTONES.map((m) => m.id);
    expect(order.indexOf('progress')).toBe(order.indexOf('list-changed') - 1);
    expect(order.indexOf('elicitation')).toBe(order.indexOf('list-changed') + 1);
  });

  it('waits longer for bigger burns: about 1 s at 1k, 2 s at 10k, 5 s at 100k, capped at 10 s', () => {
    expect(burnWaitMs(config, 1000)).toBe(1000);
    expect(burnWaitMs(config, 10_000)).toBe(2000);
    expect(burnWaitMs(config, 100_000)).toBe(5000);
    expect(burnWaitMs(config, 5_000_000)).toBe(10_000);
    expect(burnWaitMs(config, 500)).toBe(500);
    expect(burnWaitMs(config, 30_000)).toBeGreaterThan(2000);
    expect(burnWaitMs(config, 30_000)).toBeLessThan(5000);
  });

  it('resumes from saved progress', () => {
    const t = createTracker(['handshake']);
    expect(t.observe(rpc('s2c', 'response', 'initialize', { result: {} }))).toEqual([]);
    expect(t.done).toEqual(['handshake']);
  });
});

describe('milestone pop-ups', () => {
  it('every active milestone has a short statement of what was done and a reaction', () => {
    for (const m of ACTIVE_MILESTONES) {
      expect(m.did, m.id).toBeTruthy();
      expect(m.did.length, m.id).toBeLessThan(50);
      expect(m.reaction, m.id).toBeTruthy();
    }
  });
});

describe('annotations', () => {
  it('explain whether a tools/call carried a progress token', () => {
    const call = (params) => ({ dir: 'c2s', kind: 'request', method: 'tools/call', body: { params } });
    expect(annotate(call({ name: 'x' }))).toContain('Progress token: none');
    expect(annotate(call({ name: 'x', _meta: { progressToken: 7 } }))).toContain('Progress token: 7');
  });

  it('explain known messages and fall back for unknown ones', () => {
    expect(annotate({ dir: 's2c', kind: 'response', method: 'tools/list', ok: true })).toContain('description');
    expect(annotate({ dir: 'c2s', kind: 'request', method: 'x/y' })).toBe('request x/y');
    expect(annotate({ kind: 'http-error', status: 401 })).toContain('OAuth');
    expect(label({ kind: 'request', method: 'tools/call', body: { params: { name: 'burn_credits' } } })).toBe('tools/call burn_credits');
  });
});
