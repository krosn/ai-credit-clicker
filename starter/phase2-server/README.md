# Your MCP server (phase 2)

You write this server; the game watches it. Read [docs/mcp-server.md](../../docs/mcp-server.md) in the game repo for the big picture.

## Run it

Start this server **first**, then the game (`npm start` in the game repo), then connect Claude Code.

```
npm install
npm start        # or: npm run dev, which restarts on every save
```

It listens on <http://localhost:3940/mcp>. Claude Code does **not** connect here directly. It connects to the game (`claude mcp add --transport http ai-credit-clicker http://localhost:3939/mcp`), and the game forwards to this server so it can show you every message in the Protocol console and tick off Product Milestones.

Edit **`mcp.js`**. `server.js` is plumbing (HTTP and sessions) and `game.js` is a small client for the game's API; read them, but you shouldn't need to change them.

## Using an AI assistant

Fine, and it can be a great tutor. This folder has an `AGENTS.md` (and `CLAUDE.md`) that asks assistants to do one milestone at a time and to ask you for the key decisions (tool names, descriptions, schemas, numbers) instead of making them up. If your assistant races ahead and does everything, point it at that file.

## How to work

1. Start the game (`npm start` in the game repo), close the Management budget, pitch Series A.
2. Run your server, connect Claude Code, and run `/mcp` to check it's connected.
3. Open **Product Milestones** in the game. It shows one milestone at a time (the rest are greyed out until you finish the one before). Read its concept and "How to do it", then do it in `mcp.js`. Restart the server, run `/mcp` to reconnect, and try it in Claude Code.
4. Watch the **Protocol console** to see exactly what Claude Code sent and what your server answered.

## Trying each thing in Claude Code

| You built | How to use it |
| --- | --- |
| A tool | Ask in plain words: "burn 300 credits in Credit Clicker, with a funny reason". Claude decides from your descriptions. |
| A resource | Type `@` and pick it from the list, or ask Claude to read it. |
| A prompt | Type `/` and pick `mcp__ai-credit-clicker__burn_harder` (the name is `mcp__<server>__<prompt>`), then fill its arguments. |
| list_changed | Burn enough that your server registers a new tool; Claude Code refreshes by itself. |
| Progress | Ask for a long job; progress shows while the tool runs. |
| Shopping | Ask Claude to "spend your usage on upgrades" or "improve the burn rate". Can it find the ids without help? |
| Elicitation | Ask for a big burn; Claude Code asks you to approve. (If your Claude Code version doesn't support elicitation, the Protocol console shows whether it advertised the capability in `initialize`.) |

Stuck? `../../reference/phase2-server/mcp.js` in the game repo is a full answer. Run it with `npm run reference` from the game repo instead of this server, then compare.
