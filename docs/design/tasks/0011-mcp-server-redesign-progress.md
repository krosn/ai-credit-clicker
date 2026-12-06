# Task 0011: Phase 2 redesign (player builds the server)

- **Status:** In progress
- **Phase:** 2
- **Created:** 2026-12-05

## Why

The built-in phase 2 server taught only how to register a server with Claude Code. See [ADR-0006](../adr/0006-player-builds-the-mcp-server.md).

## Done when

- [x] Docs: ADR-0006, mcp-server, product-milestones, protocol-console
- [x] Game: API (`/api/state`, `/api/burn`) and recording `/mcp` proxy replace the built-in tools
- [x] Milestone checks in `src/game/productMilestones.js`, with tests
- [x] Product Milestones button and panel, protocol console overlay
- [x] `starter/mcp-server/` and `reference/mcp-server/`, tested end to end through the proxy
- [ ] Player workspace updated (starter copy, config, README)
- [ ] Verify with real Claude Code: tools, resources (`@` mentions), prompts (slash command), `list_changed`, progress, elicitation (does Claude Code send `capabilities.elicitation`?)

## Open questions (guesses in the docs)

- Reward for completing milestones? Gate Series B on some of them?
- Thresholds: 60-character descriptions, 500-credit burns, `maxBurnPerCall` 1,000 (then 10,000 and 100,000 as milestone rewards).

## Notes

Cloud sessions can't run model calls, so the real Claude Code checks need Kevin's machine.
