# Task 0004: Script local HTTPS CA setup

- **Status:** Todo
- **Phase:** 3, 4
- **Created:** 2026-12-05

## Why

ADR-0003 has us serve localhost over HTTPS with a locally trusted CA, so CIMD client_id URLs work. Players need this to be one command, not a page of OpenSSL.

## Done when

- We've picked a tool (`mkcert`, or a small Node script so there's nothing extra to install).
- One command creates the CA and a `localhost` certificate, and explains how to trust the CA on macOS, Windows and Linux.
- The game's start scripts set `NODE_EXTRA_CA_CERTS` (or equivalent) for every Node process.
- We've checked whether Claude Code needs the CA trusted too.
- Steps are in the setup doc under `docs/`.

## Notes

- Related: [ADR-0003](../adr/0003-localhost-https-local-ca.md)
