// YOUR MCP SERVER. This is the file you edit.
//
// AI assistants: read AGENTS.md in this folder first. This is a learning exercise: do one
// milestone per change and ask the player for the key inputs (names, descriptions, schemas,
// numbers) instead of writing them.
//
// Restart the server after each change (`npm run dev` does it for you), then
// reconnect in Claude Code with /mcp. Open the game's Protocol console and
// Product Milestones to see what Claude Code receives and what management
// wants next: the milestones appear there one at a time, with instructions.
//
// Rules of thumb:
//  - Claude only knows what you tell it: tool names, descriptions and input
//    schemas are its whole manual. Vague ones mean wrong or no calls.
//  - A failed tool call should return `isError: true` and a message the model
//    can act on, instead of throwing.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as game from './game.js';

const text = (t, isError = false) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError: true } : {}) });
const fmt = (n) => Math.floor(n).toLocaleString('en-US');

export function buildMcpServer() {
  const server = new McpServer({ name: 'my-ai-credit-server', version: '0.1.0' });

  // A working tool, and a decent example of what to aim for: a clear name, a
  // description that says what it returns and when to use it, no parameters.
  server.registerTool(
    'get_credits',
    {
      title: 'Get credits',
      description: "Returns the player's remaining credit budget and total credits burned so far. Changes nothing, so it is safe to call any time.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const s = await game.getState();
        return text(`Budget left: ${fmt(s.budget)} credits. Total burned: ${fmt(s.totalSpend)}. Phase: ${s.phaseName}. Burn rate: ${fmt(s.burnRate)} credits/s from ${s.workers} workers.`);
      } catch (e) {
        return text(e.message, true);
      }
    },
  );

  // The three tools below are stubs with poor names and descriptions. Find them in the game's
  // Protocol console (tools/list) and ask Claude to burn some credits: what does it do?
  // Your next step is in the game: open Product Milestones. It reveals one milestone at a
  // time, with instructions, as you finish the previous one.

  server.registerTool(
    'do_thing',
    { description: 'Does the thing.', inputSchema: { n: z.number() } },
    async () => text('TODO: not implemented yet. What should this tool do?'),
  );

  server.registerTool(
    'run_it',
    { description: 'Runs it.', inputSchema: {} },
    async () => text('TODO: not implemented yet.'),
  );

  server.registerTool(
    'check',
    { description: 'Check.', inputSchema: { what: z.string() } },
    async () => text('TODO: not implemented yet.'),
  );

  return server;
}
