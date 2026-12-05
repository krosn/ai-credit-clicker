// YOUR MCP SERVER. This is the file you edit.
//
// AI assistants: read AGENTS.md in this folder first. This is a learning exercise: do one
// milestone per change and ask the player for the key inputs (names, descriptions, schemas,
// numbers) instead of writing them.
//
// Restart the server after each change (`npm run dev` does it for you), then
// reconnect in Claude Code with /mcp. Open the game's Protocol console and
// Product Milestones to see what Claude Code receives and what management
// wants next. The milestones are listed in order below.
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

  // ---- MILESTONE 1: is the server alive? ---------------------------------------
  // Already done once Claude Code connects.

  // ---- MILESTONES 2, 3, 4: tools Claude can understand and use ---------------------
  // The three tools below are stubs with bad names, bad descriptions and no
  // parameter descriptions. Look at them in `tools/list` in the console, then
  // ask Claude to "burn some credits" and watch what it does.
  //
  // TODO(2): make ONE of them a tool whose name says "burn" and whose
  //          description is 60+ characters, with every parameter described.
  // TODO(3): make it call game.burn(amount, reason) and return the result.
  // TODO(4): let Claude choose `amount` (a whole number, 1 to 1000). Describe it
  //          with .describe(), and set .int().min(1).max(1000) so the schema
  //          tells Claude the limits.
  // Delete or rename the stubs you don't need; fewer, clearer tools beat many.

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

  // ---- MILESTONE 5: a resource ----------------------------------------------------
  // TODO(5): server.registerResource(...) a read-only "budget" resource, e.g.
  //          uri `game://budget`, mimeType `text/plain`, whose read handler
  //          returns { contents: [{ uri: uri.href, text: '...' }] } using
  //          game.getState(). In Claude Code, type @ and pick it.

  // ---- MILESTONE 6: a prompt ------------------------------------------------------
  // TODO(6): server.registerPrompt('burn_harder', { description, argsSchema: { ... } },
  //          args => ({ messages: [{ role: 'user', content: { type: 'text', text: '...' } }] })).
  //          In Claude Code it shows up as the slash command /mcp__<server>__burn_harder.

  // ---- MILESTONE 7: tools that appear later (list_changed) ------------------------
  // TODO(7): start with fewer tools. After the player has burned enough through
  //          your server, call server.registerTool(...) again. The SDK sends
  //          `notifications/tools/list_changed` for you when a client is
  //          connected; Claude Code then fetches tools/list again.

  // ---- MILESTONE 8: progress notifications ----------------------------------------
  // TODO(8): add a tool that burns in several batches with a short delay between.
  //          The client asks for progress by putting a token in the tools/call
  //          request (params._meta.progressToken, see it in the console). In your handler's second
  //          argument (`extra`), read `extra._meta?.progressToken`; if present, call
  //          `extra.sendNotification({ method: 'notifications/progress',
  //          params: { progressToken, progress, total, message } })` after each batch.

  // ---- MILESTONE 9: buy things (the game API's purchases) -----------------------------
  // TODO(9): the game sells hires and upgrades for "usage" (credits burned since the last
  //          purchase). Add a read-only tool that lists what is for sale (game.getPurchases())
  //          and a tool that buys one (game.purchase(id)). Which tools, what to call them and
  //          how to describe them is up to you, and see if Claude can shop without being told ids.

  // ---- MILESTONE 10: ask the player first (elicitation) -------------------------------
  // TODO(10): before a big burn, call `await server.server.elicitInput({ message,
  //          requestedSchema: { type: 'object', properties: { approve: { type: 'boolean' } } } })`.
  //          Only continue if result.action === 'accept' && result.content?.approve.
  //          Check server.server.getClientCapabilities()?.elicitation first: not
  //          every client supports it.

  return server;
}
