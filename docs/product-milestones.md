# Product Milestones

**Phase:** 2 onward  ·  **Status:** phase 2 list implemented; real Claude Code verification pending ([task 0011](design/tasks/0011-mcp-server-redesign-progress.md))

## What it is

A floating **Product Milestones** button sits in the lower-left of the office view. It opens a list of "improvements" that management suggests for your AI product. It is the game's quest list, and every item is secretly a lesson: each one maps to one MCP concept, and each is ticked off when the game sees you actually do it.

Management's wording is vague and corporate on purpose ("Customers can't figure out what our tool is for"). Each item also has a plain "Concept" line and a link to the doc section explaining it, so you can play it as a puzzle or follow the hints. Completed items pop a short reaction from your manager.

The list is **grouped by funding round** (Series A: your MCP server, Series B: your own client, and so on), and within a round it opens **one milestone at a time**. Only the first unfinished milestone shows its management request, concept, "How to do it" steps and what the game looks for; the ones after it are greyed out with just their titles, and finished ones are ticked. Later rounds show as greyed sections ("Coming soon"). Finishing one reveals the next. The starter server has no TODO list for the same reason: the instructions arrive in the game as you go. (The game still records a milestone if your server happens to do it early, so nothing is lost by running ahead.)

## How the game knows (no code inspection)

The game never reads your server's code. Every JSON-RPC message between Claude Code and your server passes through the game's proxy ([ADR-0006](design/adr/0006-player-builds-the-mcp-server.md)), and every burn arrives through the game's API. The browser evaluates each recorded message against the milestone checks in `src/game/productMilestones.js`. Checks look at what happened on the wire, for example "a `tools/list` response contained a tool whose name mentions `burn`, with a description of at least 60 characters and a described parameter". Where a check is a quality heuristic, the milestone text states the bar.

Progress is saved in the game's save file (`productMilestones`).

## Phase 2 list

| # | Management says | Concept | Seen when |
| --- | --- | --- | --- |
| 1 | "Is the server even alive? Connect something." | Handshake: `initialize` and capabilities | An `initialize` request got a successful response |
| 2 | "Customers can't tell what our tool is for." | Tool names, descriptions and input schemas drive the model's choices | A `tools/list` response has a tool with `burn` in its name, a description of 60+ characters, and every parameter described |
| 3 | "We need to see real usage." | `tools/call` | A burn arrived at the game API during a `tools/call` |
| 4 | "Our AI products must internalize company values." | Resources as standing context | `resources/read` succeeded while the server fetched `GET /api/objective`; that read does not count toward the next two resource milestones |
| 5 | "Finance wants a live game-state feed." | Resources | `resources/read` succeeded |
| 6 | "Sales wants a one-click 'spend more' script." | Prompts | `prompts/get` succeeded |
| 7 | "Our competitors added this new feature for announcing that new tools have been added..." (title: "Premium features only for big spenders") | `notifications/tools/list_changed`: the agent is told about new tools and sees them without Reconnect | The server sent `list_changed`, and the client fetched `tools/list` afterwards. Prescribed: register a `batch_burn` tool once the burn tool has burned 10,000 credits while the server runs. `batch_burn` buckets one big amount into the game's max burn per call (`maxBurnPerCall`, from `GET /api/state`) and burns every 10 ms. **Reward: max burn per call rises from 1,000 to 10,000** |
| 8 | "Legal requires a person to approve any spend over 1,000 credits. Ask before you burn it." (title: "Legal wants a human to approve big spends") | Elicitation | The server sent `elicitation/create` and the client answered `accept`. **Reward: max burn per call rises from 10,000 to 100,000** |
| 9 | "Our customers are impatient. If nothing moves for a few seconds they assume it crashed, so give them a progress bar." (title: "Long jobs look frozen") | Progress notifications | A `notifications/progress` message was sent during a `tools/call`; prescribed on `batch_burn`. The game takes a while to answer big burns (see "Waiting on big burns"), so a long job really does look frozen |
| 10 | "Growth on autopilot: have the AI do the shopping." | Tools that act on the world: list what is for sale, then buy it | A hire or upgrade was bought through the game API during a `tools/call` |
| 11 | "Management wants one briefing for the AI." | Resources that curate context | `resources/read` succeeded for a second resource (a different `uri` than the first). The player's server can use `GET /api/milestones` and `GET /api/purchases` for the content |

### Rewards

A milestone with a reward says so in its description in the panel ("Reward: ..."). Today the only rewards raise the largest burn one `POST /api/burn` call may carry (`mcp.maxBurnPerCall` is the starting limit, 1,000; `mcp.burnLimitRewards` in `src/config.js` maps milestone ids to the new limit). `GET /api/state` reports the current limit as `maxBurnPerCall`, so servers should read it instead of hard-coding it.

### Waiting on big burns

`POST /api/burn` waits before it burns, so big jobs look frozen. The wait is roughly logarithmic in the amount (`burnWaitMs` in `src/game/state.js`, points in `mcp.burnWait`): about 1 s at 1,000 credits, 2 s at 10,000, 5 s at 100,000 and 10 s at a million or more; below 1,000 it shrinks in proportion. It is a feel, not exact.

### Order and unlocking

Milestones open in list order, but the list is expected to be reshuffled during development. A milestone is unlocked when it comes before, or right after, the furthest finished one. So an older milestone that is still open stays open, new ones keep unlocking as the latest finishes, and a locked milestone can't be completed (events for it are ignored; do it again once it unlocks).

Locked teasers (not checks yet): Series B "Stop typing prompts: call the server from your own client on a timer" (phase 3), Series C "Some tools need a login" (phase 4), Series D "Connect a vendor's server" (phase 5).

### Troubleshooting (? button)

The Product Milestones panel has a **?** button next to Close with three tips: start the MCP server you developed; restart it after code changes; to see a new tool or resource, announce it through `registerTool()` or find the game's server with `/mcp` and choose Reconnect.

### Guesses to revisit

- Which rewards milestones should give. Currently only the max burn per call (items 8 and 9); the rest give the manager's reaction only.
- Whether Series B should require some of items 1 to 3. Currently: nothing gates progress, so a player can skip the lessons.
- The numeric bars (60 characters, approval over 1,000, burn limits 10k and 100k, the wait times) are guesses.
- Claude Code must advertise the `elicitation` capability for item 9. Task 0011 tracks verifying this against the installed Claude Code version.

## Related

- ADRs: [0006](design/adr/0006-player-builds-the-mcp-server.md)
- Docs: [MCP server (phase 2)](mcp-server.md), [Protocol console](protocol-console.md)
