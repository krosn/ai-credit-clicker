# Architecture Decision Records (ADRs)

An ADR records one decision: what we chose, why, and what it costs us. When we change our mind, we don't edit the old decision away. We write a new ADR and mark the old one `Superseded by ADR-NNNN`, so the history of pivots stays readable.

## How to add one

1. Copy [`0000-template.md`](0000-template.md) to `NNNN-short-title.md`, using the next free number.
2. Fill it in. Keep it short; link out to research instead of pasting it.
3. Add it to the index below.

## Status values

- **Proposed**: written down, not agreed yet.
- **Accepted**: we're going with it.
- **Superseded by ADR-NNNN**: replaced by a later decision.
- **Deprecated**: no longer relevant, nothing replaced it.

## Index

| ADR | Title | Status |
| --- | --- | --- |
| [0001](0001-auth-server-oidc-provider.md) | Use Node `oidc-provider` as the authorization server | Accepted |
| [0002](0002-cimd-only-client-registration.md) | Client registration through CIMD only, no DCR | Accepted |
| [0003](0003-localhost-https-local-ca.md) | Serve localhost over HTTPS with a locally trusted CA | Accepted |
| [0004](0004-claude-code-for-claude-phase.md) | Use Claude Code for the "MCP via Claude" phase | Proposed |
| [0005](0005-phase2-unauthenticated-local-mcp-bridge.md) | Unauthenticated local MCP server with a browser bridge in phase 2 | Accepted |
| [0006](0006-player-builds-the-phase2-server.md) | The player builds the phase 2 MCP server, and the game watches the protocol | Accepted |
