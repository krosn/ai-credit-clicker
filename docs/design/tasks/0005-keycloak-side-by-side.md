# Task 0005: Try Keycloak side by side with `oidc-provider`

- **Status:** Todo (later, once the `oidc-provider` path works)
- **Phase:** 4
- **Created:** 2026-12-05

## Why

Swapping the authorization server shows players that the MCP server doesn't care who issued the token, and Keycloak has the most real-world transfer. It's also our fallback if `oidc-provider` blocks us (ADR-0001).

## Done when

- Keycloak runs from the zip distribution with a JDK (`bin/kc.sh start-dev`), no Docker.
- CIMD and resource indicators are enabled through its feature flags, and Claude Code plus the player's client can authorize against it.
- We've written up the comparison and decided whether it becomes an optional game mode (new ADR if so).

## Notes

- [Keycloak: Integrating with MCP](https://www.keycloak.org/securing-apps/mcp-authz-server)
- Related: [ADR-0001](../adr/0001-auth-server-oidc-provider.md)
