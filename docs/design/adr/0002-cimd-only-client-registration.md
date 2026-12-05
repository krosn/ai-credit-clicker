# ADR-0002: Client registration through CIMD only, no DCR

- **Status:** Accepted
- **Date:** 2026-12-05
- **Phase:** 4, 5

## Context

The MCP authorization spec (2026-07-28) lists client registration options in order of preference: Client ID Metadata Documents (CIMD, a SHOULD), pre-registration, then Dynamic Client Registration (DCR), which is now deprecated and kept only for backwards compatibility.

With CIMD, the `client_id` is an HTTPS URL that points to a JSON metadata document, and the AS fetches it. Claude Code supports CIMD (its client_id is `https://claude.ai/oauth/claude-code-client-metadata`) when the AS advertises `client_id_metadata_document_supported: true` and `none` in `token_endpoint_auth_methods_supported`; otherwise it falls back to DCR.

The research suggested keeping DCR enabled as a lesson in why it was deprecated. We chose to teach only the current path.

## Decision

The authorization server will support CIMD only. DCR will be turned off.

## Consequences

- Players learn the registration method the spec now recommends, with less surface area.
- The player's own MCP client (phase 3 onward) needs an HTTPS URL for its metadata document that the local AS can fetch. We'll serve it over localhost HTTPS (see ADR-0003).
- The AS needs outbound internet access to fetch Claude Code's metadata document.
- There's no DCR fallback for Claude Code. If `oidc-provider`'s experimental CIMD doesn't work with Claude Code, the Claude phase can't authorize until we fix it, so we verify this first (task 0001). Re-enabling DCR is the escape hatch if needed; that would be a new ADR.

## Links

- [MCP authorization spec 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- [Claude connectors: authentication](https://claude.com/docs/connectors/building/authentication)
- Related: [ADR-0001](0001-auth-server-oidc-provider.md), [ADR-0003](0003-localhost-https-local-ca.md), task [0001](../tasks/0001-verify-cimd-with-claude-code.md)
