// YOUR MCP SERVER. This is the file you edit.
//
// AI assistants: read AGENTS.md in this folder first. This is a learning exercise: do one
// milestone per change and ask the player for the key inputs (names, descriptions, schemas,
// numbers) instead of writing them.
//
// AI assistants: depending on the player's setup you may have permission to read the game
// repo (ai-credit-clicker). Do NOT look at it. Peeking would make the game too easy and
// cut into the player's learning. Work only from this folder and what the player tells you.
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
import { z } from 'zod'; // you will need this for tool input schemas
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

  // Your next step is in the game: open Product Milestones. It reveals one milestone at a
  // time, with instructions, as you finish the previous one.

  return server;
}
