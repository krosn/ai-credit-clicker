# MCP server (phase 2)

**Phase:** 2  ·  **Status:** implemented

## What it is

Closing **Series A** funds the game's MCP server. It exposes tools that let an AI client, here Claude Code, burn credits in the game you have open in your browser. You ask Claude to burn credits, Claude calls the tool over MCP, and your bill goes up on screen.

| Tool | What it does |
| --- | --- |
| `burn_credits` | Burns `mcp.burnPerCall` credits (250 by default). Takes an optional `reason`, which shows up in the game's news ticker. |
|  `get_budget` | Reads total spend, remaining budget and the current phase. Burns nothing. |

Before Series A closes, `burn_credits` answers with an error explaining the server isn't funded yet. If the game isn't open, it tells Claude to ask you to open it. Error results (`isError`) are how an MCP tool tells the model something went wrong without breaking the protocol.

## How it works

```
Claude Code ──MCP (Streamable HTTP, POST /mcp)──▶ server ──SSE "command"──▶ browser (the game)
                                                    ▲                             │
                                                    └──── POST /bridge/result ────┘
```

- The server is `server/index.js`, a plain Node HTTP server on `127.0.0.1:3939`. No Docker.
- **The game owns its state.** The browser runs the clock and the saves, so the server never keeps a second copy. The browser opens an event stream (`GET /bridge/events`); when Claude calls `burn_credits`, the server sends a `burn` command down that stream, the game applies it (`mcpBurn` in `src/game/state.js`) and posts the result back, and only then does the tool call return. If the game doesn't answer in 5 seconds, the tool reports a timeout.
- The browser also posts a state snapshot (`POST /bridge/state`) every 2 seconds and right after you pitch a new round. The server uses it to gate the tools before sending anything to the game. The game checks the phase again on its own, since it is the authority.
- The MCP endpoint is **stateless**: each request gets a fresh `McpServer` and transport. That's all this phase needs, because the state is in the game.
- Only `127.0.0.1` is bound, and requests with a non-local `Host` or `Origin` get a `403`, which is the MCP spec's guard against DNS rebinding.
- There is **no authentication** yet. That's deliberate: phase 2 teaches the shape of MCP (tools, calls, results). Phase 4 puts an authorization server in front of `/mcp`; the server is split into `bridge.js` (talking to the game), `mcp.js` (the tools) and `index.js` (HTTP) so that auth can be added in one place. See [ADR-0005](design/adr/0005-phase2-unauthenticated-local-mcp-bridge.md).

## Setup

1. `npm install`, then `npm start`. This runs the game at <http://localhost:5173> and the MCP server at <http://localhost:3939/mcp>. (`npm run dev` and `npm run server` run each half alone.)
2. Add the server to Claude Code:

   ```
   claude mcp add --transport http ai-credit-clicker http://localhost:3939/mcp
   ```

   Or commit a `.mcp.json` next to your work, like the one in the [player workspace](https://github.com/krosn/ai-credit-clicker-krosn/tree/main/configs/phase2-mcp-server).
3. In Claude Code, run `/mcp` to check it shows as connected.
4. Play the game until you've burned the Management budget, then pitch for Series A. The sidebar's **MCP server** panel switches from *Locked* to *Server online*.
5. Ask Claude: "Burn 10 rounds of credits in AI Credit Clicker, with a funny reason each time." Watch the meter.

Only Claude Code works for this phase: claude.ai and other hosted Claude apps call MCP servers from Anthropic's cloud, which can't reach your `localhost` ([ADR-0004](design/adr/0004-claude-code-for-claude-phase.md)).

## In the game

Once the server is funded, an 8-bit server rack floats in the upper right corner of the office view. Its LEDs are green while the server is online, and each burn that arrives from Claude sets it on fire for a few seconds (and pops the credits above the first desk). The rack is drawn by `src/render/rack.js`.

## Tuning

`mcp` in [`src/config.js`](../src/config.js): `port`, `gameUrl` (shown in error messages), `burnPerCall`, and `unlockPhase`. If you change `port`, add the server to Claude Code again with the new URL.

## Protocol console hook

Every MCP request the server handles is published as a `traffic` event on the same stream, with the method, tool name, status and duration. The game keeps them in `window.game.traffic` and shows tool calls in the ticker. Rendering them in the full [protocol console](protocol-console.md) is left for later (task [0009](design/tasks/0009-protocol-console-mvp.md)).

## Troubleshooting

- **Claude says the game isn't open:** open <http://localhost:5173> and keep the tab visible; some browsers throttle hidden tabs.
- **"Server offline" in the sidebar:** `npm run server` isn't running, or something else is using port 3939.
- **Restarted the server?** The game tab reconnects by itself (retrying every 1 to 10 seconds, and noticing a silent connection through the server's 15-second heartbeat), so you don't need to refresh.
- **Several tabs:** commands go to the most recently connected tab.

## Related

- ADRs: [0004](design/adr/0004-claude-code-for-claude-phase.md), [0005](design/adr/0005-phase2-unauthenticated-local-mcp-bridge.md)
- Tasks: [0009](design/tasks/0009-protocol-console-mvp.md)
