# ADR-0004: Use Claude Code for the "MCP via Claude" phase

- **Status:** Proposed
- **Date:** 2026-12-05
- **Phase:** 2, 4

## Context

In phase 2 the player connects an AI client to the game's MCP server, which runs on `localhost`. claude.ai, Claude Desktop's remote connectors, mobile and Cowork connect to remote MCP servers from Anthropic's cloud, so they can't reach a server on the player's `localhost` without a tunnel such as ngrok. Claude Code connects from the player's own machine.

The spec also says stdio servers shouldn't use OAuth, which suggests a natural boundary: phase 2 can be stdio or unauthenticated local HTTP, and phase 4 moves the server to Streamable HTTP behind the AS.

## Decision

The game will document Claude Code as the supported client for the "MCP via Claude" phase. A tunnel for hosted Claude apps may be an optional extra.

## Consequences

- Players need Claude Code installed.
- In phase 4, Claude Code handles discovery, CIMD, PKCE, `resource` and `iss` automatically, which is a nice contrast with the player's hand-written client.
- The AS must match loopback redirect URIs on any port, since Claude Code registers `http://localhost/callback` but listens on a varying port (task 0002).
- Claude Code needs a real `401` (not `200`) to start sign-in, uses only the first entry of `authorization_servers`, needs `/token` to accept form-encoded bodies, and times out discovery and token calls after 10 seconds.

## Links

- Research: [AI Credit Clicker: auth stack recommendation](https://claude.ai/artifact/XBBNntPwuxcoCr9Ku8GLK7)
- Task [0002](../tasks/0002-loopback-redirect-port-matching.md)
