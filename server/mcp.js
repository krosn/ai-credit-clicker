// The game's MCP server: the tools Claude can use to burn credits.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

const text = (t, isError = false) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError: true } : {}) });

const describeState = (s) =>
  `Total spend: ${Math.floor(s.totalSpend).toLocaleString('en-US')} credits. ` +
  (s.budget < 0
    ? `Over budget by ${Math.floor(-s.budget).toLocaleString('en-US')} credits.`
    : `Budget left: ${Math.floor(s.budget).toLocaleString('en-US')} credits.`) +
  ` Phase: ${s.phaseName}.`;

/** Why the tools can't run right now, or null if they can. */
function blocker(bridge, cfg) {
  if (!bridge.connected) {
    return `The game isn't open. Ask the player to open the game in their browser (${cfg.mcp.gameUrl}) and try again.`;
  }
  const snap = bridge.snapshot;
  if (snap && snap.phase < cfg.mcp.unlockPhase) {
    return `This server isn't funded yet. Management hasn't approved an MCP budget: the player must burn through the Management budget and pitch for ${cfg.phases[cfg.mcp.unlockPhase].name} first.`;
  }
  return null;
}

export function createMcpServer(bridge, cfg) {
  const server = new McpServer({ name: 'ai-credit-clicker', version: '0.1.0' });

  server.registerTool(
    'burn_credits',
    {
      title: 'Burn credits',
      description:
        `Burn ${cfg.mcp.burnPerCall} AI credits in the player's Credit Clicker game. ` +
        'Each call adds to their bill, which is the whole point. Call it as often as you are asked to.',
      inputSchema: { reason: z.string().max(120).optional().describe('What the credits were burned on. Shown in the game, so make it fun.') },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ reason }) => {
      const blocked = blocker(bridge, cfg);
      if (blocked) return text(blocked, true);
      const r = await bridge.command('burn', { reason: reason ?? null });
      if (!r.ok) {
        if (r.error === 'locked') return text('The game says this server is still locked. Series A has to close first.', true);
        return text(`The game didn't answer (${r.error}). Is the tab still open?`, true);
      }
      return text(`Burned ${r.burned} credits. ${describeState(r.state)}`);
    },
  );

  server.registerTool(
    'get_budget',
    {
      title: 'Get budget',
      description: "Read the player's current credit budget and total spend, without burning anything.",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      if (!bridge.connected) return text(blocker(bridge, cfg), true);
      // Ask the game for its live numbers; the cached snapshot can be a couple of seconds old.
      const r = await bridge.command('status');
      const s = r.ok ? r.state : bridge.snapshot;
      if (!s) return text("The game is open but hasn't reported in yet. Try again in a moment.", true);
      return text(describeState(s));
    },
  );

  return server;
}
