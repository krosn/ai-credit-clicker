# Task 0001: Verify `oidc-provider` CIMD works with Claude Code

- **Status:** Done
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

## Outcome (2026-12-05)

**It works.** Claude Code 2.1.337 signed in to a local MCP server protected by `oidc-provider` 9.16.0 through CIMD, with DCR off, and its token was accepted by the MCP server. Spike code: [`spikes/cimd-claude-code`](../../../spikes/cimd-claude-code/).

What we checked, end to end in a cloud container with `claude mcp login --no-browser` and Playwright as the browser:

- Discovery: Claude Code got the `401`, read the protected resource metadata, then the AS metadata. It saw `client_id_metadata_document_supported: true` and `none`, and sent `client_id=https://claude.ai/oauth/claude-code-client-metadata` (no DCR attempt).
- Authorization request: PKCE S256, `resource=https://localhost:4100/mcp`, `scope=burn offline_access`, `prompt=consent`, redirect `http://localhost:<random port>/callback`.
- `oidc-provider` fetched and accepted Claude Code's metadata document, showed login and consent, and returned `code`, `state` and `iss` (RFC 9207).
- Token exchange succeeded. The access token is a JWT with `aud` = the MCP server URL, `scope=burn`, `client_id` = the CIMD URL. A refresh token was issued.
- `claude mcp get` showed Connected (initialize and tools/list with the bearer token). Forcing the stored token to expire made Claude Code refresh it silently.
- A `tools/call` of `burn` with Claude Code's stored token succeeded. We couldn't have the model call the tool itself, because Claude Code isn't signed in to a model inside the container.

Config that matters:

- `features.clientIdMetadataDocument: { enabled: true, ack: 'draft-03' }`, `registration: { enabled: false }`.
- `clientDefaults: { application_type: 'native' }`. Required: see [task 0002](0002-loopback-redirect-port-matching.md).
- `resourceIndicators` with `accessTokenFormat: 'jwt'` and `audience` = the MCP resource, so the MCP server can verify tokens locally against `/jwks`.
- The AS needs outbound HTTPS to `claude.ai`. Node's `fetch` ignores `HTTPS_PROXY` unless `NODE_USE_ENV_PROXY=1` is set.
- Claude Code needs `NODE_EXTRA_CA_CERTS` pointing at the local CA (ADR-0003 confirmed).

Still open: a live run on Kevin's machine where Claude Code calls the tool from a prompt (steps in the spike README). No ADR change needed.
