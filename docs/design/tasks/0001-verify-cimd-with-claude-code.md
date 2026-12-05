# Task 0001: Verify `oidc-provider` CIMD works with Claude Code

- **Status:** Todo
- **Phase:** 4
- **Created:** 2026-12-05

## Why

We chose CIMD only, with no DCR fallback (ADR-0002), and CIMD in `oidc-provider` is experimental (draft 03). If it doesn't accept Claude Code's metadata document, the Claude phase can't authorize. Do this before building anything else on the AS.

## Done when

- A minimal `oidc-provider` AS advertises `client_id_metadata_document_supported: true` and `none` in `token_endpoint_auth_methods_supported`.
- A minimal Streamable HTTP MCP server returns `401` with `WWW-Authenticate: Bearer resource_metadata=...` and serves protected resource metadata (RFC 9728).
- Claude Code signs in through CIMD (client_id `https://claude.ai/oauth/claude-code-client-metadata`) and calls a tool.
- Outcome written below; if it fails, open an ADR for the fallback (fix, patch, or re-enable DCR).

## Notes

- Related: [ADR-0001](../adr/0001-auth-server-oidc-provider.md), [ADR-0002](../adr/0002-cimd-only-client-registration.md), task [0002](0002-loopback-redirect-port-matching.md) (likely hit at the same time).
