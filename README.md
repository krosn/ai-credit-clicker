# AI Credit Clicker

An idle/clicker browser game where your goal is to burn AI credits and rack up the biggest bill you can.

![Mid-game: a 4x4 office of workers burning credits, your click-to-burn desk in the corner, and the MCP server rack](docs/images/game-screenshot.png)

It's also a hands-on course in the Model Context Protocol (MCP). Each phase unlocks a new way to automate the burning, and each one teaches a new concept:

1. **Manual burn**: click to spend credits, buy upgrades.
2. **MCP server**: you write an MCP server so your AI client (e.g. Claude) can burn credits for you on request; the game watches the protocol and management suggests Product Milestones that each teach one MCP concept.
3. **Custom MCP client**: write your own client that calls the server faster (timers, batching, and more).
4. **Authorized tools**: unlock higher-power tools that require OAuth authorization before you can call them.
5. **Bonus: external servers**: connect additional MCP servers (with cross-app access / XAA) that keep burning credits once linked.

## Status

Phases 1 (manual burning, workers, funding rounds) and 2 (build your own MCP server, driven from Claude Code) are playable. Phases 3 and up are planned. To play phase 2, see Playing below and [docs/mcp-server.md](docs/mcp-server.md). Plans, decisions and open tasks live in [`docs/`](docs/).

## Playing

Needs Node 20+ and npm (no Docker). Claude Code is needed from phase 2 on.

**Phase 1** (click and hire):

```sh
npm install
npm start       # the game at http://localhost:5173, plus the game server on :3939
npm test        # game logic and server tests
```

**Phase 2** (build your MCP server). Start things in this order:

1. **Your MCP server first.** Copy `starter/phase2-server/` into your own player workspace and, in that copy, run `npm install && npm start`. It listens on <http://localhost:3940/mcp>. (Stuck? `npm run reference` here in the game repo runs a finished one.)
2. **Then the game:** `npm start` in this repo, and open <http://localhost:5173>.
3. **Then Claude Code:** `claude mcp add --transport http ai-credit-clicker http://localhost:3939/mcp` (the game's URL, not your server's), and run `/mcp` to check it's connected.
4. Burn through the Management budget and pitch Series A, then open **Product Milestones**.

The order is a habit more than a rule: the game and Claude Code reconnect once your server appears, and the game's sidebar says "Your server: Offline" until then. Details, the game API and troubleshooting: [docs/mcp-server.md](docs/mcp-server.md).

Tune the feel (prices, budgets, milestones) in `src/config.js`.

Clone this repo to run the game. Keep the clients and configs you build in a separate "player" workspace so the game itself stays clean.
