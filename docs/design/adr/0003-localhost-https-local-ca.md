# ADR-0003: Serve localhost over HTTPS with a locally trusted CA

- **Status:** Accepted
- **Date:** 2026-12-05
- **Phase:** 3, 4, 5

## Context

CIMD requires the `client_id` to be an HTTPS URL (ADR-0002). The player's own MCP client needs to host its metadata document somewhere the local authorization server can fetch it, and everything runs on the player's machine. Self-signed certificates would be rejected by Node and browsers unless trusted.

## Decision

We will serve the local services (at least the client metadata document, and likely the AS and MCP server) over `https://localhost` using certificates issued by a local certificate authority that the player trusts on their machine. Node processes will trust that CA through `NODE_EXTRA_CA_CERTS` (or an equivalent setting).

## Consequences

- Players get a realistic HTTPS setup and learn why OAuth insists on it.
- Setup gains a step: create and trust a local CA. We should script it and document it in the setup guide, for macOS, Windows and Linux.
- Every Node process that calls a local HTTPS endpoint (AS, MCP server, player client) must be started with the CA trusted, or calls fail with certificate errors. Claude Code may need the same if it calls local HTTPS endpoints.
- The tool for creating the CA (for example `mkcert`, or a small Node script so no extra install is needed) is still open; see task 0004.

## Links

- Related: [ADR-0002](0002-cimd-only-client-registration.md), task [0004](../tasks/0004-local-https-ca-setup.md)
