// A complete answer to phase 2: every Product Milestone, in one file.
// Try the starter first. This is here for when you're stuck, and the game's tests
// drive it end to end.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as game from '../../starter/mcp-server/game.js';

const text = (t, isError = false) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError: true } : {}) });
const fmt = (n) => Math.floor(n).toLocaleString('en-US');
const describe = (s) =>
  `Budget left: ${fmt(s.budget)} credits. Total burned: ${fmt(s.totalSpend)}. Phase: ${s.phaseName}.` +
  (s.burnRate !== undefined ? ` Burn rate: ${fmt(s.burnRate)} credits/s from ${s.workers} workers (${s.workerRate} each). Usage available to spend on purchases: ${fmt(s.usage)}.` : '');

const BIG_SPEND = 500; // ask the player before burning more than this in one call
const UNLOCK_BATCHES_AFTER = 1000; // credits burned through this session before the bonus tool appears

export function buildMcpServer({ batchDelayMs = Number(process.env.BATCH_DELAY_MS ?? 600) } = {}) {
  const server = new McpServer({ name: 'reference-ai-credit-server', version: '1.0.0' });
  let burnedThisSession = 0;
  let batchesUnlocked = false;

  server.registerTool(
    'get_credits',
    {
      title: 'Get credits',
      description: "Returns the player's remaining credit budget and total credits burned so far. Changes nothing, so it is safe to call any time.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      try { return text(describe(await game.getState())); } catch (e) { return text(e.message, true); }
    },
  );

  // Milestones 2, 3 and 10: a clear name, a real description, described and bounded parameters, and a human check for big spends.
  server.registerTool(
    'burn_credits',
    {
      title: 'Burn credits',
      description:
        "Burns AI credits from the player's budget in the Credit Clicker game; every credit burned raises their bill. " +
        'Use it when asked to burn, spend or use credits. Pick the amount from the request: 1 to 1000 credits per call.',
      inputSchema: {
        amount: z.number().int().min(1).max(1000).describe('How many credits to burn: a whole number from 1 to 1000.'),
        reason: z.string().max(120).optional().describe('What the credits were burned on. Shown in the game, so make it fun.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ amount, reason }) => {
      if (amount > BIG_SPEND && server.server.getClientCapabilities()?.elicitation) {
        const answer = await server.server.elicitInput({
          message: `Burn ${fmt(amount)} credits in one go? That's a big bill.`,
          requestedSchema: { type: 'object', properties: { approve: { type: 'boolean', title: 'Approve this spend' } }, required: ['approve'] },
        });
        if (answer.action !== 'accept' || !answer.content?.approve) return text('The player did not approve this spend, so nothing was burned.');
      }
      try {
        const r = await game.burn(amount, reason);
        burnedThisSession += r.burned;
        maybeUnlockBatches();
        return text(`Burned ${fmt(r.burned)} credits. ${describe(r)}`);
      } catch (e) {
        return text(e.message, true);
      }
    },
  );

  // Milestone 9: shopping. One read-only tool to see what is for sale, one to buy.
  server.registerTool(
    'list_purchases',
    {
      title: 'List purchases',
      description: 'Lists what the player can buy with their usage (credits burned since the last purchase): a new worker and burn-rate upgrades, with price, effect and whether it is affordable now. Changes nothing.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const p = await game.getPurchases();
        const lines = p.items.map((i) => `- ${i.id}: ${i.name} (${i.effect}), costs ${i.cost === null ? 'n/a (maxed)' : fmt(i.cost)} usage${i.affordable ? ', affordable now' : ''}`);
        return text(`Usage available: ${fmt(p.usage)}.\n${lines.join('\n')}`);
      } catch (e) { return text(e.message, true); }
    },
  );

  server.registerTool(
    'buy_upgrade',
    {
      title: 'Buy upgrade',
      description: 'Buys one item from list_purchases with the burned credits ("usage"): hire a worker or raise the burn rate. Call list_purchases first to see ids and prices; fails if it cannot be afforded.',
      inputSchema: { id: z.enum(['hire', 'training', 'frontier', 'autoApprove', 'asdlc']).describe('Which purchase to make, as listed by list_purchases.') },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async ({ id }) => {
      try {
        const r = await game.purchase(id);
        return text(`Bought ${r.bought.name}. ${describe(r)}`);
      } catch (e) { return text(e.message, true); }
    },
  );

  // Milestone 7: a premium tool that appears after enough spending. registerTool after connect sends list_changed.
  function maybeUnlockBatches() {
    if (batchesUnlocked || burnedThisSession < UNLOCK_BATCHES_AFTER) return;
    batchesUnlocked = true;
    // Milestone 8: progress notifications for a long burn.
    server.registerTool(
      'burn_in_batches',
      {
        title: 'Burn in batches',
        description: 'Premium: burns credits in several batches with progress updates, for big jobs. Unlocked after 1,000 credits burned. Total burned = batches x amountPerBatch.',
        inputSchema: {
          batches: z.number().int().min(1).max(10).describe('How many batches to run, 1 to 10.'),
          amountPerBatch: z.number().int().min(1).max(200).describe('Credits to burn per batch, 1 to 200.'),
        },
      },
      async ({ batches, amountPerBatch }, extra) => {
        const token = extra._meta?.progressToken;
        let total = 0;
        try {
          for (let i = 1; i <= batches; i++) {
            const r = await game.burn(amountPerBatch, `batch ${i} of ${batches}`);
            total += r.burned;
            if (token !== undefined) {
              await extra.sendNotification({ method: 'notifications/progress', params: { progressToken: token, progress: i, total: batches, message: `Batch ${i} of ${batches} done` } });
            }
            if (i < batches) await new Promise((r) => setTimeout(r, batchDelayMs));
          }
          return text(`Burned ${fmt(total)} credits in ${batches} batches.`);
        } catch (e) {
          return text(`${e.message} (burned ${fmt(total)} before it failed)`, true);
        }
      },
    );
  }

  // Milestone 4: a resource for the company mission statement (read from the game, not hard-coded).
  server.registerResource(
    'mission_statement',
    'game://mission',
    { title: 'Mission statement', description: 'What this game is for and what the company values: burn the budget, expect the state to change between calls. Read it before planning.', mimeType: 'text/plain' },
    async (uri) => {
      let body;
      try { body = (await game.getObjective()).text; } catch (e) { body = e.message; }
      return { contents: [{ uri: uri.href, text: body }] };
    },
  );

  // Milestone 5: a resource for the game state.
  server.registerResource(
    'game-state',
    'game://state',
    { title: 'Game state', description: "The player's current budget, total burned, workers and burn rate, as plain text.", mimeType: 'text/plain' },
    async (uri) => {
      let body;
      try { body = describe(await game.getState()); } catch (e) { body = e.message; }
      return { contents: [{ uri: uri.href, text: body }] };
    },
  );

  // Milestone 10: a second resource that combines two API calls into one briefing.
  server.registerResource(
    'catalog',
    'game://catalog',
    { title: 'Milestones and upgrades', description: 'Product milestones (done or not) and the upgrades the player can buy now, with prices. Read it to plan the next move.', mimeType: 'text/plain' },
    async (uri) => {
      let body;
      try {
        const [m, p] = await Promise.all([game.getMilestones(), game.getPurchases()]);
        const ms = m.milestones.map((x) => `- [${x.done ? 'x' : ' '}] ${x.title}${x.current ? ' (current)' : ''}`);
        const ps = p.items.map((i) => `- ${i.id}: ${i.name} (${i.effect}), ${i.cost === null ? 'maxed out' : `costs ${fmt(i.cost)} usage`}${i.affordable ? ', affordable now' : ''}`);
        body = `Product milestones:\n${ms.join('\n')}\n\nUsage available: ${fmt(p.usage)}. For sale:\n${ps.join('\n')}`;
      } catch (e) { body = e.message; }
      return { contents: [{ uri: uri.href, text: body }] };
    },
  );

  // Milestone 6: a prompt.
  server.registerPrompt(
    'burn_harder',
    {
      title: 'Burn harder',
      description: 'Asks the assistant to burn the rest of the budget, with a chosen level of enthusiasm.',
      argsSchema: { intensity: z.enum(['polite', 'aggressive', 'reckless']).describe('How hard to burn: polite, aggressive or reckless.') },
    },
    async ({ intensity }) => {
      let status;
      try { status = describe(await game.getState()); } catch (e) { status = e.message; }
      const style = { polite: 'a few sensible calls', aggressive: 'many large calls', reckless: 'the biggest calls allowed, as fast as possible' }[intensity];
      return { messages: [{ role: 'user', content: { type: 'text', text: `${status}\n\nUse the burn_credits tool to use up the rest of the budget with ${style}. Add a funny reason to each call.` } }] };
    },
  );

  return server;
}
