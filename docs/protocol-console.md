# Protocol console

**Phase:** 2 onward (most useful from phase 4)  ·  **Status:** phase 2 MVP implemented (JSON-RPC from the game's [MCP proxy](mcp-server.md), annotated); auth traffic comes in phase 4

## What it is

An in-game console that shows every authentication and MCP request the game sees, and nothing else. No static assets, no game UI polling, no analytics: only the traffic the player is here to learn about. Each entry shows the request, the response, and the decoded contents of any token involved, in the style of the [xaa.dev](https://xaa.dev) playground's step-by-step displays.

The goal is that a player can watch Claude Code (or their own client) discover the server, get a `401`, find the authorization server, register through CIMD, do PKCE, get a token and call a tool, and understand each step without opening browser dev tools or reading server logs.

## What it shows

Each entry is one HTTP exchange (or one MCP message on stdio), grouped into flows where possible (for example "Claude Code sign-in" or "step-up to `burn:gpu`").

- **Summary line:** time, source (game MCP server, Billing Authority, mock IdP, external vendor server), method and path or MCP method (`tools/call burn`), status, duration.
- **Request:** method, URL, relevant headers (`Authorization`, `WWW-Authenticate`, `Content-Type`, `MCP-Protocol-Version`), and the body, pretty-printed. Form-encoded bodies are shown as a key/value table.
- **Response:** status, relevant headers, body pretty-printed.
- **Tokens:** any JWT found in a header, body or parameter (access tokens, ID tokens, ID-JAGs, client assertions) is decoded into header and payload, with claims annotated (`aud`, `iss`, `scope`, `exp` as a relative time, `client_id`, `resource`). Opaque tokens are labelled as opaque.
- **Explanations:** a short "what just happened" line per step, linking the relevant spec section or game doc. This is where the teaching happens.

## Phase 2 MVP

The game's proxy records every JSON-RPC message in both directions: client to server (requests, notifications, responses to server requests) and server to client (responses, notifications such as `list_changed` and `progress`, requests such as `elicitation/create`). Each row shows direction, method, a one-line annotation ("what just happened", from `src/game/annotate.js`) and the pretty-printed JSON. The same stream feeds [Product Milestones](product-milestones.md). A **Show HTTP headers** toggle adds the request line, status and headers (credentials cut short) above each body. `tools/call` rows also say whether the call carried a `params._meta.progressToken`. Bodies of `tools/call` results are shown in full; nothing is filtered because only MCP traffic passes through the proxy.

## What counts as auth or MCP traffic

Captured:

- MCP traffic: Streamable HTTP requests to the MCP endpoint, and stdio messages in phase 2.
- Discovery: `/.well-known/oauth-protected-resource*`, `/.well-known/oauth-authorization-server`, `/.well-known/openid-configuration`, JWKS.
- Authorization server endpoints: authorize, token, introspection, revocation, and CIMD metadata fetches (the AS fetching a client's `client_id` URL).
- XAA (bonus phase): token exchange at the mock IdP, JWT bearer grant at each vendor AS.

Everything else is filtered out. A toggle to show filtered traffic can come later if it's useful for debugging.

## How it works (sketch)

- Each server the game runs (MCP server, Billing Authority, mock IdP, vendor servers) logs matching exchanges to a shared in-process event bus.
- The game UI subscribes over a WebSocket or Server-Sent Events and renders entries live.
- Requests made *by* Claude Code or the player's client are seen from the server side, so the console doesn't need a proxy in the client's path.
- Secrets are masked by default (client secrets, PKCE verifiers, refresh tokens), with a click to reveal, since this is a local learning tool.

## Open questions

- How to group exchanges into flows reliably (by `state`, client_id, or session).
- Whether to also show the browser redirect leg of the authorization code flow, which the servers only partly see.
- Whether the player's own client should be able to push its view of the flow into the console too.

## Related

- ADRs: [0001](design/adr/0001-auth-server-oidc-provider.md), [0002](design/adr/0002-cimd-only-client-registration.md)
- Tasks: [0001](design/tasks/0001-verify-cimd-with-claude-code.md) (a minimal console would help debug this spike)
