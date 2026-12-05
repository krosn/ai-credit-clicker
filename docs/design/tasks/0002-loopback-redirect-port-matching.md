# Task 0002: Match loopback redirect URIs on any port

- **Status:** Done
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

## Outcome (2026-12-05)

- `oidc-provider` 9.16.0 ignores the port on loopback redirect URIs (RFC 8252), but **only for clients with `application_type: native`**. Claude Code's metadata document doesn't set `application_type`, so by default it's treated as `web` and matched exactly. With that default, sign-in failed with `invalid_redirect_uri ... did not match any of the client's registered redirect_uris`.
- Fix: `clientDefaults: { application_type: 'native' }` in the AS config. With it, sign-in worked on ports 62835, 59927 and 52523.
- Claude Code picks a random port on first login and saves it with the token (it reused 62835 until logout), so a strict AS can look fine at first and break after a logout.
- Status of issue #37747 not checked: GitHub access to `anthropics/claude-code` is blocked from the cloud environment. It doesn't matter for us, since our AS doesn't match the port.
