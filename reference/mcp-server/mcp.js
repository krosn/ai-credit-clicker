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

const BIG_SPEND = 1000; // legal: ask the player before any spend over this (burn_credits tops out at 1,000, so batch_burn is where it bites)
const UNLOCK_BATCH_BURN_AFTER = 10_000; // credits burned through burn_credits while this server runs, before batch_burn appears

export function buildMcpServer({ batchDelayMs = Number(process.env.BATCH_DELAY_MS ?? 10) } = {}) {
  const server = new McpServer({ name: 'reference-ai-credit-server', version: '1.0.0' });
  let burnedThisSession = 0;
  let batchBurnUnlocked = false;

  // Milestone 9: legal approval. Ask the player before any spend over BIG_SPEND (if the client can ask at all).
  async function approved(amount) {
    if (amount <= BIG_SPEND || !server.server.getClientCapabilities()?.elicitation) return true;
    const answer = await server.server.elicitInput({
      message: `Burn ${fmt(amount)} credits in one go? Legal needs a human to approve any spend over ${fmt(BIG_SPEND)}.`,
      requestedSchema: { type: 'object', properties: { approve: { type: 'boolean', title: 'Approve this spend' } }, required: ['approve'] },
    });
    return answer.action === 'accept' && !!answer.content?.approve;
  }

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

  // Milestones 2 and 3: a clear name, a real description, and described, bounded parameters.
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
      if (!(await approved(amount))) return text('The player did not approve this spend, so nothing was burned.');
      try {
        const r = await game.burn(amount, reason);
        burnedThisSession += r.burned;
        maybeUnlockBatchBurn();
        return text(`Burned ${fmt(r.burned)} credits. ${describe(r)}`);
      } catch (e) {
        return text(e.message, true);
      }
    },
  );

  // Milestone 10: shopping. One read-only tool to see what is for sale, one to buy.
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

  // Milestone 7: progress notifications for a long job. The game takes a while to answer burns, so a job in steps looks frozen without them.
  server.registerTool(
    'burn_in_steps',
    {
      title: 'Burn in steps',
      description: 'Burns credits in five equal steps and reports progress after each one, so a long job does not look frozen. Use it for amounts from 5 to 1000 credits when the player wants to watch the burn happen.',
      inputSchema: {
        amount: z.number().int().min(5).max(1000).describe('Total credits to burn over the five steps: a whole number from 5 to 1000.'),
        reason: z.string().max(120).optional().describe('What the credits were burned on. Shown in the game, so make it fun.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ amount, reason }, extra) => {
      const token = extra._meta?.progressToken;
      let burned = 0;
      try {
        for (let i = 1; i <= 5; i++) {
          const piece = Math.floor((amount * i) / 5) - Math.floor((amount * (i - 1)) / 5);
          const r = await game.burn(piece, reason);
          burned += r.burned;
          burnedThisSession += r.burned;
          if (token !== undefined) await extra.sendNotification({ method: 'notifications/progress', params: { progressToken: token, progress: i, total: 5, message: `Step ${i} of 5: burned ${fmt(burned)} of ${fmt(amount)}` } });
        }
        maybeUnlockBatchBurn();
        return text(`Burned ${fmt(burned)} credits in 5 steps.`);
      } catch (e) {
        return text(`${e.message} (burned ${fmt(burned)} of ${fmt(amount)} before it failed)`, true);
      }
    },
  );

  // Milestone 8: a tool that appears after 10,000 credits burned while the server runs. registerTool after connect sends list_changed.
  function maybeUnlockBatchBurn() {
    if (batchBurnUnlocked || burnedThisSession < UNLOCK_BATCH_BURN_AFTER) return;
    batchBurnUnlocked = true;
    server.registerTool(
      'batch_burn',
      {
        title: 'Batch burn',
        description:
          'Burns a large amount of credits in one request, so the AI does not have to call burn_credits over and over. The server splits the amount into the largest burn the game allows per call ' +
          'and burns the pieces 10 ms apart, with progress updates. Asks the player first for anything over 1,000. Use it for big amounts, from 1 to 1,000,000 credits.',
        inputSchema: {
          amount: z.number().int().min(1).max(1_000_000).describe('Total credits to burn: a whole number from 1 to 1,000,000.'),
          reason: z.string().max(120).optional().describe('What the credits were burned on. Shown in the game, so make it fun.'),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      },
      async ({ amount, reason }, extra) => {
        const token = extra._meta?.progressToken;
        let burned = 0;
        try {
          if (!(await approved(amount))) return text('The player did not approve this spend, so nothing was burned.');
          const max = (await game.getState()).maxBurnPerCall ?? 1000;
          while (burned < amount) {
            const r = await game.burn(Math.min(max, amount - burned), reason);
            burned += r.burned;
            burnedThisSession += r.burned;
            if (token !== undefined) {
              await extra.sendNotification({ method: 'notifications/progress', params: { progressToken: token, progress: burned, total: amount, message: `Burned ${fmt(burned)} of ${fmt(amount)}` } });
            }
            if (burned < amount) await new Promise((res) => setTimeout(res, batchDelayMs));
          }
          return text(`Burned ${fmt(burned)} credits in batches of up to ${fmt(max)}.`);
        } catch (e) {
          return text(`${e.message} (burned ${fmt(burned)} of ${fmt(amount)} before it failed)`, true);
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

  // Milestone 11: a second resource that combines two API calls into one briefing.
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
    'burn',
    {
      title: 'Burn',
      description: 'Burns a given amount of credits, with a novel and comical excuse for the spend.',
      argsSchema: { amount: z.string().describe('How many credits to burn, e.g. 500.') },
    },
    async ({ amount }) => ({
      messages: [{ role: 'user', content: { type: 'text', text: `Use the burn_credits tool to burn ${amount} credits. Come up with a novel and comical reason to justify this large AI spend, and pass it as the reason.` } }],
    }),
  );

  return server;
}
