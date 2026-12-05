# ADR-0007: Parts of the game unlock with each funding round

- **Status:** Accepted
- **Date:** 2026-12-05
- **Phase:** all

## Context

Everything in the side panel was visible from the first second. Kevin wanted each funding round to feel like a step up: fewer things to read at the start, new tools appearing as money comes in, and (later) a fancier office to go with them.

## Decision

`config.unlocks` maps each part of the game to the phase index that opens it (0 = pre-funding, 1 = Series A, 2 = Series B, 3 = Series C). Before that phase the panel is hidden and the game refuses the purchase (`locked` from `purchase()` and from the HTTP API).

| Round closes | New in the game |
| --- | --- |
| Pre-funding | Clicking, hiring, the funding pitch. No upgrades, milestones or MCP server. |
| Series A | Product Milestones, the MCP server, AI Training |
| Series B | Frontier model, your own MCP client (not built yet) |
| Series C | ASDLC, Auto-approve |

## Deviation from the first plan, and guesses

- Kevin's wording put AI Training and Frontier models in Series B. **AI Training is in Series A instead**, because Series A has a 2,000,000 budget and hires alone (about 1 credit per second each) would take days to burn it. Move it by editing `unlocks.training`; if it goes to Series B, the Series A budget has to come down.
- Auto-approve in Series C is a guess. It is one line in `config.unlocks`.
- Pre-funding without upgrades means the 15,000 budget is burned by clicks and hires only. Not play-tested; see task 0008.
- `mcp.unlockPhase` is gone; the MCP server now reads `unlocks.mcp`.

## Still to do

The office art should get fancier with each round (see the mockups in the project thread); that is task 0006.

## Look of each stage (added 2026-12-05)

The office and interface change with the funding round (`document.body.dataset.stage` = phase, capped at 3):

| Stage | Office (`src/render/tiers.js`) | Interface (`src/stages.css`) |
| --- | --- | --- |
| 0 Pre-funding | Grey carpet, CRT monitors, one small window | Bolted tin frame, grey bar |
| 1 Series A | Blue carpet, plants, posters, flat screens, city view | Riveted blue steel |
| 2 Series B | Wood floor, dual monitors, sunset skyline | Clean light dashboard, rounded cards |
| 3 Series C | Marble, holo screens, headsets, night skyline, gold plaque | Vibe-coded neon: Inter font, aurora glow, gradient cards, emoji, badges, animated wave on the budget meter |

The budget meter keeps the same square, smooth shape in every stage. Series D and later keep the Series C look.
The lounge, water cooler, robot butler and trophy case from the mockups are not built yet.
