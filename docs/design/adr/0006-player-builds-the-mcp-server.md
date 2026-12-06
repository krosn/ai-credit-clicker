# ADR-0006: The player builds the phase 2 MCP server, and the game watches the protocol

- **Status:** Accepted (details marked "guess" in the docs may change after play-testing)
- **Date:** 2026-12-05
- **Phase:** 2
- **Supersedes:** the "built-in server" part of [ADR-0005](0005-unauthenticated-local-mcp-bridge.md)

## Context

Phase 2 shipped with a finished MCP server inside the game repo. Playing it taught one thing: how to register a server with Claude Code. The server was a black box, so the player learned nothing about tools, descriptions, schemas, resources, prompts, notifications or elicitation. The goal of the game is learning, so the player should write the server.

## Decision

1. **The player owns the MCP server.** A starter lives in `starter/mcp-server/` (copied into the player's own repo). It runs on port 3940 with a working `get_credits` tool and nothing else (placeholder stubs and TODOs were removed because they confused more than they helped; the milestones carry the instructions). A finished version lives in `reference/mcp-server/`; it is what the tests drive, and what a stuck player may read.
2. **The game keeps a small HTTP API** (`/api/state`, `/api/burn`) on `127.0.0.1:3939`. It is the game's "backend": the only way to burn credits from outside the browser. The player's server calls it from inside its tools. It enforces the rules (unlocked phase, a per-call cap), so a buggy server can't cheat.
3. **The game proxies `/mcp`.** Claude Code still connects to `http://localhost:3939/mcp`. The game forwards every request, byte for byte, to the player's server (`mcp.upstream`, default `http://127.0.0.1:3940`), and records each JSON-RPC message in both directions, including server-to-client messages (notifications, elicitation requests). While `mcp.auth` is off (phase 2) an upstream `401`/`403` is turned into a plain 502 error and `/.well-known/*` is not forwarded, because Claude Code would otherwise start an OAuth flow that cannot work. Phase 4 sets `mcp.auth` and the proxy then passes everything through. Headers such as `Authorization`, `WWW-Authenticate` and `Mcp-Session-Id` pass through unchanged, and so do `/.well-known/*` paths, which keeps phase 4 (OAuth on the player's server) possible without moving anything.
4. **Progress is validated by observing traffic.** The browser evaluates "Product Milestones" ([docs](../../product-milestones.md)) from the recorded messages, plus burns that arrive at the API. The game never inspects the player's code.
5. **The protocol console moves into phase 2** ([docs](../../protocol-console.md)), showing the recorded messages with annotations. Task 0009 becomes this MVP.

## Alternatives considered

- **Player's server talks to the browser directly (SSE/WebSocket):** no way for the game to see the MCP traffic, so validation would have to trust the server. Rejected.
- **Player points Claude at their server, and the server reports its own traffic to the game:** puts the burden of logging on the player and teaches nothing about MCP. Rejected.
- **A stdio server:** simplest to start, but phase 4 needs HTTP, and notifications and sessions are part of what we teach. Streamable HTTP throughout.
- **Validate by running the player's server in-process or reading its source:** brittle, and any language would need its own harness. Observing the wire works for any language.

## Consequences

- Two processes to run (game plus the player's server); `npm start` still starts the game side, and the starter has its own `npm start`.
- The proxy sits in the path of every request, so it must preserve streaming (SSE) responses. If it misbehaves, Claude Code breaks; the proxy is small and tested for this.
- Quality checks (for example "the tool description is longer than a few words") are heuristics. They are visible in the milestone text, so players know what's expected.
- With OAuth in phase 4 the proxy forwards `401`s and discovery documents untouched, and the console records them: the protected resource is the player's server, not the proxy. When the game needs the access token's claims, it only decodes what passes by.

## Links

- [Phase 2 guide](../../mcp-server.md), [Product Milestones](../../product-milestones.md), [Protocol console](../../protocol-console.md)
