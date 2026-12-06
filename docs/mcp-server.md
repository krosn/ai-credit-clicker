# Phase 2: build your MCP server

**Phase:** 2  ·  **Status:** implemented (redesign, [ADR-0006](design/adr/0006-player-builds-the-mcp-server.md))

## What it is

Closing **Series A** funds an MCP server, and **you write it**. The game gives you a starter with one working tool (`get_credits`) and nothing else. Claude Code connects to the game at `http://localhost:3939/mcp`; the game forwards that traffic to your server and shows every message in the [protocol console](protocol-console.md). Management's wishes appear as [Product Milestones](product-milestones.md); each one teaches an MCP concept.

You learn that:

- an MCP server is a program that answers JSON-RPC (`initialize`, `tools/list`, `tools/call`, ...);
- Claude chooses tools from their **names, descriptions and input schemas**, so writing them well is the job;
- servers can also offer **resources**, **prompts**, **list_changed** and **progress** notifications, and ask the user for a decision with **elicitation**.

## How it fits together

```
Claude Code ──MCP──▶ game :3939/mcp ──forwards──▶ your server :3940/mcp
                      │ records every JSON-RPC message          │
                      ▼                                          │ calls the game's API
               protocol console, Product Milestones              ▼
                                                   game :3939/api/burn, /api/state
```

- **Your server** (`starter/mcp-server/`, copy it into your own repo) speaks MCP over Streamable HTTP on port 3940. Its tools call the game's HTTP API to read the budget and burn credits. The game is the authority: it refuses burns while locked and caps one burn at `maxBurnPerCall` credits (1,000 at first; the "Premium features" and "Legal" Product Milestones raise it to 10,000 and 100,000, see [product-milestones.md](product-milestones.md)) and waits before big burns so long jobs look frozen. The credits burned are exactly your `amount`: upgrades boost clicks and workers, not API burns.
- **The game's proxy** forwards everything under `/mcp` (and `/.well-known/*`) to `mcp.upstream`, unchanged, and keeps a copy of each message for the console. If your server is down, Claude Code gets a clear error and the game shows "Your server: offline".
- The browser stays the owner of game state. The game API relays burns to the open tab over the existing event stream; if no tab is open it answers `503`.
- Only `127.0.0.1` is bound, and non-local `Host`/`Origin` get a `403` (DNS rebinding guard). There is no auth yet; phase 4 adds it to *your* server.

### Game API (for your server)

| Request | Response |
| --- | --- |
| `GET /api/state` | `{ phase, phaseName, budget, totalSpend, workers, burnRate, workerRate, usage, unlocked, maxBurnPerCall }`. `burnRate` is credits per second from all workers, `workerRate` per worker, `usage` what purchases are paid with |
| `POST /api/burn` `{ "amount": 250, "reason": "optional text" }` | `{ burned, ...state }`, or an error: `400` bad amount (1 to the current `maxBurnPerCall`, integer), `403` still locked, `503` no game tab open, `504` the tab didn't answer |
| `GET /api/purchases` | `{ usage, unlocked, items: [{ id, name, effect, level, max, cost, affordable }] }`: a hire and the four upgrades, with prices |
| `GET /api/milestones` | `{ unlocked, milestones: [{ id, title, ask, done, current }] }`: the Product Milestones and which are done; `current` is the one the game is showing. No spoilers: the "how to do it" text stays in the game |
| `GET /api/objective` | `{ objective: [..], text }`: the mission statement as a short bulleted list (what the game is for: burning the budget is the goal, state changes between calls). Fetching it during a `resources/read` completes the mission milestone |
| `POST /api/purchase` `{ "id": "training" }` | `{ bought, usage, ...state }`, or `409` (cannot afford, or maxed), `400` unknown id, `403` still locked, `503` no game tab. Ids: `hire`, `training`, `frontier`, `autoApprove`, `asdlc` |

## Setup

Start things in this order (it isn't strict, but it avoids confusing errors):

1. **Your server first.** Copy `starter/mcp-server/` into your own repo (the [player workspace](https://github.com/krosn/ai-credit-clicker-krosn) has one), then `npm install && npm start` there. It listens on <http://localhost:3940/mcp>.
2. **Then the game.** In the game repo: `npm install`, `npm start`. The game is at <http://localhost:5173>, the proxy and API at <http://localhost:3939>.
3. **Then Claude Code**, connected to the *game's* URL, not yours:

   ```
   claude mcp add --transport http ai-credit-clicker http://localhost:3939/mcp
   ```

   Run `/mcp` to check it shows as connected.
4. In the game, burn the AI Program Budget and pitch for Series A. The sidebar shows your server's status and the milestone count.
5. Open **Product Milestones**, ask Claude to use the tools, watch the console, and edit your server. Restart it after each change, then run `/mcp` in Claude Code to reconnect.

If you start the game before your server, nothing breaks: Claude Code gets a plain "could not reach your MCP server" error until your server is up, then connects (checked with Claude Code 2.1.337). The sidebar shows "Your server: Offline" in the meantime.

The starter's README walks through each milestone. If you get stuck, `reference/mcp-server/` is a complete answer.

Only Claude Code works for this phase: claude.ai and other hosted Claude apps call MCP servers from Anthropic's cloud, which can't reach your `localhost` ([ADR-0004](design/adr/0004-claude-code-for-claude-phase.md)).

## In the game

- The 8-bit server rack floats in the upper right once the server is funded. It catches fire on each burn that arrives from your server ([`src/render/rack.js`](../src/render/rack.js)).
- **Click the rack** (or the **MCP server & console** button on the sidebar) to open the MCP server window: the server URL, a copyable `claude mcp add` command, your server's status, the tools it lists (with descriptions and a count of successful calls each, a failed or `isError` call doesn't count) and the [protocol console](protocol-console.md).
- **Product Milestones** (lower-left) opens the quest list.

## Reading the protocol console

Each row is one JSON-RPC message. Switch on **Show HTTP headers** in the window to see the request line, status and headers around it (`Authorization` and cookies are cut short). The headers are plain HTTP: MCP's own fields live in the JSON body.

**Where does the progress token come from?** Not a header. If the client wants progress for a request, it puts `_meta: { progressToken: ... }` inside the request's `params`, in the JSON body (open a `tools/call` row: the request body has `params._meta.progressToken`). Your server then sends `notifications/progress` with that same token. If a call has no `progressToken`, the client didn't ask for progress, and a server that sends progress anyway is ignored. The console says which case a call was. Whether Claude Code sends one for tool calls is something to check in your own console; some clients only do when they show a progress UI.

## Tuning

`mcp` in [`src/config.js`](../src/config.js): `port`, `upstream`, `gameUrl`, `maxBurnPerCall`, `burnLimitRewards`, `burnWait`, `auth` (off in phase 2). If you change `port`, add the server to Claude Code again with the new URL.

## Troubleshooting

- **Claude can't connect:** is your server running? The sidebar says "Your server: offline" when the proxy can't reach `mcp.upstream`.
- **Claude Code says "Dynamic Client Registration rejected" or "Needs authentication":** it saw a `401` or `403` and started OAuth, which phase 2 doesn't use. The game now turns an upstream `401`/`403` into a plain error naming the status and the response body, and answers `/.well-known/*` with `404`. If you still see it, run the game with `LOG_REQUESTS=1 npm run server` to see every request and its status, and check what is really answering on port 3940: `curl -i -X POST http://localhost:3940/mcp`. (Phase 4 sets `mcp.auth: true` so the proxy passes sign-in traffic through.)
- **Tool calls say the game isn't open:** open <http://localhost:5173> and keep the tab visible; browsers throttle hidden tabs.
- **Claude doesn't see your new tool:** restart your server and reconnect with `/mcp`. Sessions don't survive a restart.
- **The game tab reconnects by itself** if the game server restarts (retry with backoff, 15-second heartbeat). With several tabs, the newest one receives commands.

## Related

- ADRs: [0004](design/adr/0004-claude-code-for-claude-phase.md), [0005](design/adr/0005-unauthenticated-local-mcp-bridge.md), [0006](design/adr/0006-player-builds-the-mcp-server.md)
- Docs: [Product Milestones](product-milestones.md), [Protocol console](protocol-console.md)
- Tasks: [0009](design/tasks/0009-protocol-console-mvp.md), [0011](design/tasks/0011-mcp-server-redesign-progress.md)
