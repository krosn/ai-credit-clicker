# ADR-0001: Use Node `oidc-provider` as the authorization server

- **Status:** Accepted
- **Date:** 2026-12-05
- **Phase:** 4 (authorized tools), 5 (bonus XAA)

## Context

Phase 4 puts premium tools behind OAuth, so the game needs an authorization server (AS) that implements what the MCP spec (2026-07-28) expects: OAuth 2.1 with PKCE, RFC 8414 / OIDC discovery, Resource Indicators (RFC 8707), the `iss` response parameter (RFC 9207), and Client ID Metadata Documents (CIMD) for client registration. Phase 5 adds Cross App Access (XAA), which needs token exchange for ID-JAGs and the JWT bearer grant.

The repo is meant to be clone-and-play, and we don't want to require Docker.

Options considered:

- **panva `oidc-provider`** embedded in a small Node service (the "Billing Authority"). Certified OpenID implementation; supports PKCE, RFC 8707, RFC 9207, discovery, and experimental CIMD. One `npm install`, no Docker.
- **Keycloak.** Strong real-world transfer and an admin console. Runs without Docker from the zip distribution with a JDK (`bin/kc.sh start-dev`). CIMD and resource indicators are behind experimental feature flags, and much of the work is clicking config rather than learning the protocol.
- **Duende IdentityServer.** Rejected: commercial license, and its docs point to DCR or pre-registration rather than CIMD.
- **Hand-rolled AS.** High learning value for "how an AS works", but high risk of subtle bugs (PKCE, redirect matching, audience checks) that players would learn as if they were correct.

None of these supports XAA / ID-JAG out of the box, so the XAA grants are code we write whichever we pick.

## Decision

We will run the authorization server as a Node service embedding `oidc-provider`, started alongside the game with no Docker.

Keycloak (from the zip, no Docker) stays on the table as a later pivot, or as a side-by-side comparison once the `oidc-provider` path works, to show that the MCP server doesn't care which AS issued the token.

## Consequences

- Clone-and-play stays at `npm install` plus Node; no JVM or Docker.
- The AS config is small enough to read and to log every request into an in-game flow inspector.
- CIMD in `oidc-provider` is experimental, so we need to confirm early that it works with Claude Code (see task 0001).
- XAA grants (token exchange for ID-JAG, JWT bearer) must be added as custom grants; this needs a spike (task 0003).
- If `oidc-provider` turns out to block us, Keycloak is the fallback.

## Links

- Research: [AI Credit Clicker: auth stack recommendation](https://claude.ai/artifact/XBBNntPwuxcoCr9Ku8GLK7)
- [panva/node-oidc-provider](https://github.com/panva/node-oidc-provider)
- [Keycloak: Integrating with MCP](https://www.keycloak.org/securing-apps/mcp-authz-server)
- Tasks: [0001](../tasks/0001-verify-cimd-with-claude-code.md), [0003](../tasks/0003-spike-xaa-grants.md), [0005](../tasks/0005-keycloak-side-by-side.md)
