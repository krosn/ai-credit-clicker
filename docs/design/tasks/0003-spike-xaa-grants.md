# Task 0003: Spike XAA grants in `oidc-provider`

- **Status:** Todo
- **Phase:** 5 (bonus)
- **Created:** 2026-12-05

## Why

The bonus phase uses Cross App Access (XAA). No local AS option supports ID-JAG out of the box, so we have to add it. The research guessed this is straightforward through `oidc-provider`'s custom grant API (`registerGrantType`), but that's unverified.

## Done when

- A second `oidc-provider` instance acting as a mock "Enterprise IdP" issues ID-JAGs via Token Exchange (RFC 8693, `requested_token_type=urn:ietf:params:oauth:token-type:id-jag`).
- The game's AS accepts an ID-JAG via the JWT Bearer grant (RFC 7523), validating it against the IdP's JWKS, and issues an access token.
- A client (possibly the MCP TypeScript SDK v2 `CrossAppAccessProvider`) runs the flow end to end.
- Versions of prerelease pieces (MCP SDK v2, ID-JAG draft) are pinned.

## Notes

- The ID-JAG grant is still an IETF draft and the SDK v2 is prerelease; expect churn.
- [MCP Enterprise-Managed Authorization extension](https://modelcontextprotocol.io/extensions/auth/enterprise-managed-authorization)
- [Okta: TypeScript MCP client with XAA](https://developer.okta.com/blog/2026/10/09/typescript-mcp-sdk-cross-app-access)
- [Okta: xaa.dev playground](https://developer.okta.com/blog/2026/01/20/xaa-dev-playground) (optional side quest for players)
- Related: [ADR-0001](../adr/0001-auth-server-oidc-provider.md)
