import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { config } from '../src/config.js';
import { createServer } from '../server/index.js';
import { createState, mcpBurn, mcpUnlocked, phaseInfo } from '../src/game/state.js';

// A stand-in for the browser: opens the event stream, applies commands to a real game state.
async function fakeGame(base, state) {
  const ctrl = new AbortController();
  const res = await fetch(`${base}/bridge/events`, { signal: ctrl.signal });
  const snap = () => ({ phase: state.phase, phaseName: phaseInfo(config, state.phase).name, budget: state.budget, totalSpend: state.totalSpend });
  const post = (path, body) => fetch(`${base}/bridge/${path}`, { method: 'POST', body: JSON.stringify(body) });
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
          if (ev === 'command' && data.type === 'status') {
            await post('result', { id: data.id, ok: true, state: snap() });
          } else if (ev === 'command') {
            const r = mcpBurn(config, state);
            await post('result', r.ok ? { id: data.id, ok: true, burned: r.burned, state: snap() } : { id: data.id, ok: false, error: 'locked' });
          }
        }
      }
    } catch { /* aborted */ }
  })();
  return { close: () => ctrl.abort() };
}

describe('MCP server', () => {
  let http, bridge, base, client, game;
  beforeEach(async () => {
    ({ server: http, bridge } = createServer());
    await new Promise((r) => http.listen(0, '127.0.0.1', r));
    base = `http://localhost:${http.address().port}`;
    client = new Client({ name: 'test', version: '0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
  });
  afterEach(async () => {
    game?.close(); game = null;
    await client.close();
    http.closeAllConnections();
    await new Promise((r) => http.close(r));
  });

  const call = (name, args = {}) => client.callTool({ name, arguments: args });
  const text = (r) => r.content[0].text;

  it('lists the tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['burn_credits', 'get_budget']);
  });

  it('says so when the game is not open', async () => {
    const r = await call('burn_credits');
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/isn't open/);
  });

  it('stays locked before Series A', async () => {
    const state = createState(config);
    game = await fakeGame(base, state);
    const r = await call('burn_credits');
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/isn't funded/);
    expect(state.totalSpend).toBe(0);
  });

  it('burns credits in the live game once unlocked', async () => {
    const state = createState(config);
    state.phase = 1; state.budget = phaseInfo(config, 1).budget;
    expect(mcpUnlocked(config, state)).toBe(true);
    game = await fakeGame(base, state);
    const r = await call('burn_credits', { reason: 'summarizing a haiku' });
    expect(r.isError).toBeFalsy();
    expect(text(r)).toContain(`Burned ${config.mcp.burnPerCall} credits`);
    expect(state.totalSpend).toBe(config.mcp.burnPerCall);
    expect(state.mcpCalls).toBe(1);
    expect(text(await call('get_budget'))).toMatch(/Series A/);
    // get_budget sees the latest state even if the cached snapshot is stale
    state.totalSpend += 1000;
    expect(text(await call('get_budget'))).toContain(Math.floor(state.totalSpend).toLocaleString('en-US'));
  });

  it('handles parallel calls and records traffic', async () => {
    const state = createState(config);
    state.phase = 1;
    game = await fakeGame(base, state);
    await Promise.all([call('burn_credits'), call('burn_credits'), call('burn_credits')]);
    expect(state.mcpCalls).toBe(3);
    expect(bridge.traffic.some((e) => e.tool === 'burn_credits')).toBe(true);
  });

  it('rejects foreign origins and hosts', async () => {
    const bad = await fetch(`${base}/bridge/state`, { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{}' });
    expect(bad.status).toBe(403);
    const bridgeNoGame = await fetch(`${base}/nope`);
    expect(bridgeNoGame.status).toBe(404);
  });
});

describe('isMain', () => {
  it('recognises the entry script by path, not by hand-built URL', async () => {
    const { isMain } = await import('../server/index.js');
    const { fileURLToPath, pathToFileURL } = await import('node:url');
    const file = fileURLToPath(new URL('../server/index.js', import.meta.url));
    expect(isMain(pathToFileURL(file).href, file)).toBe(true);
    expect(isMain(pathToFileURL(file).href, undefined)).toBe(false);
    expect(isMain(pathToFileURL(file).href, file + '.other')).toBe(false);
  });
});
