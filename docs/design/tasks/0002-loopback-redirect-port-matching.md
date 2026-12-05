# Task 0002: Match loopback redirect URIs on any port

- **Status:** Todo
- **Phase:** 4
- **Created:** 2026-12-05

## Why

Claude Code's metadata registers `http://localhost/callback` and `http://127.0.0.1/callback` but listens on a varying port. Claude Code issue #37747 reported CIMD logins breaking (from Claude Code 2.1.80) where servers matched the port strictly. We don't know if that's fixed, so our AS should match loopback redirects regardless of port, as OAuth for native apps (RFC 8252) allows.

## Done when

- We know whether `oidc-provider` already ignores the port for loopback redirect URIs, or we've configured or patched it to.
- Claude Code login works on whatever port it picks.
- Current status of issue #37747 noted below.

## Notes

- [Claude Code issue #37747](https://github.com/anthropics/claude-code/issues/37747)
- Related: [ADR-0004](../adr/0004-claude-code-for-claude-phase.md), task [0001](0001-verify-cimd-with-claude-code.md)
