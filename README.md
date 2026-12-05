# AI Credit Clicker

An idle/clicker browser game where your goal is to burn AI credits and rack up the biggest bill you can.

It's also a hands-on course in the Model Context Protocol (MCP). Each phase unlocks a new way to automate the burning, and each one teaches a new concept:

1. **Manual burn**: click to spend credits, buy upgrades.
2. **MCP server**: the game exposes an MCP server, so your AI client (e.g. Claude) can burn credits for you on request.
3. **Custom MCP client**: write your own client that calls the server faster (timers, batching, and more).
4. **Authorized tools**: unlock higher-power tools that require OAuth authorization before you can call them.
5. **Bonus: external servers**: connect additional MCP servers (with cross-app access / XAA) that keep burning credits once linked.

## Status

Phase 1 (manual burning, workers, funding rounds) is playable. Phases 2 and up are planned. Plans, decisions and open tasks live in [`docs/`](docs/).

## Playing

Needs Node 20+ and npm (no Docker).

```sh
npm install
npm run dev     # open the printed localhost URL
npm test        # game logic tests
```

Tune the feel (prices, budgets, milestones) in `src/config.js`.

Clone this repo to run the game. Keep the clients and configs you build in a separate "player" workspace so the game itself stays clean.
