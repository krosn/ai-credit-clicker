# Spike: oidc-provider CIMD with Claude Code

Throwaway code for [task 0001](../../docs/design/tasks/0001-verify-cimd-with-claude-code.md) and [task 0002](../../docs/design/tasks/0002-loopback-redirect-port-matching.md). It proves Claude Code can sign in to a local MCP server protected by `oidc-provider` using its Client ID Metadata Document (CIMD), with DCR turned off. Not game code.

- `src/as.js`: authorization server on `https://localhost:4000`. `oidc-provider` 9.16.0, CIMD on (`ack: 'draft-03'`), DCR off, resource indicators issuing JWT access tokens for `https://localhost:4100/mcp`, dev login and consent screens.
- `src/mcp.js`: Streamable HTTP MCP server on `https://localhost:4100/mcp` with one `burn` tool. Returns `401` with `WWW-Authenticate: Bearer resource_metadata=...`, serves RFC 9728 metadata, and checks the JWT's issuer, audience and `burn` scope.
- `src/drive-login.mjs`: runs `claude mcp login --no-browser` and completes the browser part with Playwright. Only needed where there's no browser (it's how the cloud check ran).

## Run it

Needs Node 22+, OpenSSL and Claude Code.

```sh
npm install
npm run certs                                  # throwaway CA + localhost cert in ./certs
export NODE_EXTRA_CA_CERTS="$PWD/certs/ca.crt" # every terminal below, Claude Code too
npm run as                                     # terminal 1
npm run mcp                                    # terminal 2
claude mcp add --transport http burner https://localhost:4100/mcp
claude mcp login burner                        # browser opens: any username/password, then Continue
claude                                         # then ask: "burn 42 credits with the burner server"
```

Behind a corporate proxy, start the AS with `NODE_USE_ENV_PROXY=1` so it can fetch Claude Code's metadata document from `claude.ai`. Remove the server afterwards with `claude mcp remove burner`.
