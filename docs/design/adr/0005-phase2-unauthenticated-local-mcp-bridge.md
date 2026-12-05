# ADR-0005: Unauthenticated local MCP server with a browser bridge in phase 2

- **Status:** Partly superseded by [ADR-0006](0006-player-builds-the-phase2-server.md) (the built-in server is replaced by a player-built one; the unauthenticated local bridge and browser-authoritative state stand)
- **Date:** 2026-12-05
- **Phase:** 2, 4

## Context

Phase 2 introduces MCP: a server with tools, called by Claude Code. Its tools must change the game that is running in the player's browser. The game state (clock, saves, milestones) already lives in the browser. Phase 4 adds an authorization server, so the server will later need auth, but teaching OAuth alongside the first MCP server would bury the MCP basics.

## Decision

- **Transport:** Streamable HTTP on `127.0.0.1`, stateless, at `/mcp`. Claude Code is the client (ADR-0004).
- **No auth** in phase 2. Safety comes from binding to loopback and rejecting non-local `Host` and `Origin` headers.
- **State sharing:** the browser stays authoritative. It holds an SSE connection to the server; the server forwards tool calls as commands and waits for the browser's result. The browser also pushes periodic state snapshots so the server can gate and answer read-only tools.
- **Structure:** `bridge.js` (game link), `mcp.js` (tools) and `index.js` (HTTP) are separate so auth middleware can wrap `/mcp` in phase 4 without touching the tools.
- **Traffic:** MCP exchanges are published as `traffic` events on the bridge, as a hook for the protocol console.

## Alternatives considered

- **Server owns the state, browser renders it:** simpler for tools, but it moves the game loop and saves out of the browser and makes the game unplayable without the server, which breaks phase 1.
- **stdio server:** simplest to add to Claude Code, and the spec says stdio shouldn't use OAuth, but phase 4 needs HTTP anyway and a stdio process spawned by Claude couldn't share state with the game without a bridge like this one. Streamable HTTP means the player runs one thing and phase 4 only adds auth.
- **Stateful MCP sessions:** nothing in this phase needs them.

## Consequences

- The game must be open for tools to work; the server says so when it isn't.
- With several tabs open, the newest one receives commands.
- Any local process can call `/mcp` until phase 4. That's acceptable for a local toy, and the lesson for phase 4.

## Links

- [MCP server doc](../../mcp-server.md)
