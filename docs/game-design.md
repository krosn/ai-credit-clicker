# Game design

**Phase:** all  ·  **Status:** phase 1 implemented, worker upgrades added

The core look, story and loop of the game. The MCP and auth phases (see the root README) plug into this loop as new ways to burn faster.

## Look

8-bit pixel art. The game opens on your desk: a monitor to click, and an empty office waiting for hires. Each click on your desk monitor flashes the screen to flames and runs up a credit charge, with a little pop showing what was spent. Hired workers type at their own cubicles and their screens flare when they burn.

## Story and incentive

You're not burning credits out of malice: you're told to.

1. **Pre-investment (the AI Program Budget).** Management hands you an AI budget and wants it used. Spend it all to move on.
2. **Funding rounds.** Investors start throwing money at the company through startup funding rounds (Series A, B, C, and so on), expecting you to use all of it. Each round sets a bigger budget; once you've burned through it, the next round is available.
3. **AI founders.** Eventually AI founders congratulate you on trailblazing and invest in your company.

## Player and company names

On first launch (and after a reset, or when loading an old save without names) the game asks for the player's name and a company name; blank entries become "Boss" and "Your Company" (`config.defaultNames`). Both are saved in the game state, stored only in the browser's localStorage, and also appear in the MCP game-state snapshot (`playerName`, `companyName`). The label above the meter reads "<Company>'s AI Program Budget · <round>", where the first round is "Pre-investment". Names show up in the shock milestone texts (`{player}` and `{company}` in `config.milestones`), the round-closed pop-up, product milestone pop-ups and some ticker lines.

## Shock milestones

Meaningful debt milestones are marked by a reaction scene, escalating in order:

1. Your **manager** is shocked at the bill.
2. The **CEO** is shocked at the bill.
3. The **investors** are shocked at the bill.
4. **AI founders** congratulate you on trailblazing and invest in your company.

## Numbers on screen

- **Total spend:** your running score. It only goes up.
- **Budget meter:** a separate meter showing the budget you've been given and must burn through. Consuming the whole budget unlocks the next phase.
- **Going into debt:** burning doesn't stop at zero. The budget keeps running down into the negative until the player clicks to start the next phase. Starting the next phase resets the budget to a new, higher amount.

## Workers and the grid

- Besides clicking, you can add more workers. Each one takes a cubicle in a grid.
- Each worker **burns 1 credit per second** on their own (before upgrades, see below), so spend grows linearly with headcount.
- Hiring is gated by usage (see "Hiring" below). Workers drain the budget only through what they burn.
- The grid grows one step per side each time you fill it and hire one more worker: 1×1, 2×2, 3×3, 4×4, 5×5, and so on (it holds 1, 4, 9, 16, 25 workers). It was Fibonacci-sized (1, 2, 3, 5, 8) at first, but the jumps left the office feeling empty.
- Each time the grid grows, the camera **zooms out** to fit it.
- The player can also **scroll to zoom** in and out and **drag to pan** around the office.

## Worker upgrades

Four upgrades raise what every worker burns per second. They sit in the **Upgrades** section of the side panel. Per-worker rate = (1 + AI Training bonus) × Frontier × Auto-approve × ASDLC.

| Upgrade | Purchases | Effect |
| --- | --- | --- |
| AI Training | 5 | +1 credit/s per worker per level |
| Adopt Frontier model | 10 | ×2 per level |
| Enable Auto-approve | 1 | ×10 |
| ASDLC level | 4 (L1 to L5) | ×10, ×100, ×1,000, ×10,000 at L2 to L5 |

All of it, including prices, lives under `upgrades` in [`src/config.js`](../src/config.js).

**ASDLC and replaced humans.** At L3, L4 and L5, 10%, 20% and 33% of the cubicles lose their human: the chair is empty and the light is dimmed, but the computer keeps burning. These are the humans replaced by AI. Which cubicles are replaced is spread by the golden ratio, so a seat replaced at 10% stays replaced at 20% and 33%. It's purely visual: the burn rate doesn't change.

*Guesses, flagged for Kevin:*

- ASDLC lists L1 to L5 but only four multipliers. We read L1 as the starting level at ×1, and L2 to L5 as ×10, ×100, ×1,000, ×10,000. So there are 4 purchases.
- "Starting at L3, 10%, 20%, 33%" is read as L3 = 10%, L4 = 20%, L5 = 33% of cubicles.
- **Prices were not given.** They're placeholders (`costs` in config), paid in **usage**, the same pool hires spend, so upgrades compete with hiring. Placeholder prices run from 50 usage (first AI Training) up to 1 billion (ASDLC L5). Raised after Kevin's first play session: Frontier 1K to 250M, Auto-approve 5M, ASDLC 25K, 1M, 30M, 1B.
- Upgrades multiply workers only. Clicks and MCP burns are unaffected.
- Big numbers show in short form (1.23M) in the rate, pops and prices.
- Counters (total spend, budget, costs) show up to four groups of digits in full (999,999,999,999). Beyond that they take a suffix and keep four groups (1,234,567,890,123 is "1,234,567,890K"). The total and budget ease toward their real value each frame, so every digit keeps moving even when burns come in round amounts.

Each shop item (hire and the four upgrades) has an 8×8 pixel icon on its left, drawn from text grids in `src/render/icons.js`; edit the grids to change them.

## Settings menu

"Reset game" moved out of the side panel into a **Settings** menu (a gear icon in the top-right, next to the budget bar). It still takes two clicks to confirm. Escape or clicking outside closes the menu.

## Hiring

*Guess, flagged for Kevin:* Kevin said workers become purchasable "after you show you've used part of your budget" and priced 10, 20, 50, 100, 250, 500. We read that as: the price is in **usage**, meaning credits burned since your last hire. Hiring spends that usage but doesn't charge the budget (the budget still only drains by burning). So the first hire needs 10 credits of burn, the second another 20, and so on. Set `hireMode: 'budget'` in `src/config.js` to try the other reading, where a hire charges the budget directly.

All the numbers live in [`src/config.js`](../src/config.js): the price steps (`workerCost.steps`), what happens after the list ends (`thenMultiply`, `roundTo`), click and worker burn amounts, the budget for each round, and the shock milestone thresholds.

Other choices made for the first version (also easy to change):

- You start with 0 workers. You burn by clicking a monitor-style "click to burn" button on your desk (the office itself isn't clickable, so pan and zoom never burn by accident). The grid only holds hired workers, so a 2×2 grid is 4 workers.
- Clicks burn 1 credit at the start, and headcount doesn't multiply them. Worker burn-rate upgrades (training, frontier, auto-approve, ASDLC) scale clicks by the same factor: a click is worth `creditsPerClick` times the per-worker rate over its base. Your monitor's prompt cycles through the `deskPrompts` list in `src/config.js` on each click.
- Shock scenes trigger at total-spend thresholds (500 / 2 million / 500 million / 10 trillion), set to land near the end of each round, not at phase changes.
- Workers are seated in square shells from the top-left, so nobody moves when the grid grows.
- The game saves to `localStorage` every few seconds. Phase 2 (the MCP server) is implemented, see [MCP server](mcp-server.md). Phases 3 and up are shown as "coming soon" unlock text only.

## Pacing

Kevin found the game ran away once the first few multipliers were bought, so on 2026-12-05 budgets and upgrade prices were raised. The budgets are now 500 (management, cut from 15,000 on 2026-12-05 once upgrades were locked before Series A), 2 million (Series A), 500 million (Series B), 10 trillion (Series C), 10 quadrillion (Series D), then 1,000 times more each round. Upgrade prices went up by roughly cost × (cost / 50)^0.25 (so the first ones barely changed and the late ones are several times dearer).

To pick the numbers, a simple script played the game like a fairly keen player: 4 clicks a second, always buying the hire or upgrade with the best extra burn per usage spent. Without ever using MCP it took about 5 minutes to burn the old 15,000 management budget, about 25 minutes for Series A, about 17 for Series B and about 10 for Series C. Real players will be slower or faster, so treat these as a starting point.

**MCP burns scale with upgrades, like clicks.** A call to the game's burn API burns `amount × (per-worker rate ÷ base rate)`, so training, frontier, auto-approve and ASDLC all boost it. The cap (`mcp.maxBurnPerCall`) applies to the requested amount before the multiplier. Series A's budget is large enough that clicking and workers alone take a long time, while a few hundred MCP calls at the cap finish it. Without that scaling, a flat 1,000 per call would be negligible next to multiplied worker rates.

## How this ties to the learning phases

Each budget the player burns through unlocks the next learning phase, kept simple for now:

| Game phase | Budget comes from | Unlocks |
| --- | --- | --- |
| 1 | Pre-investment: the AI Program Budget (management)| Manual clicking, workers, first 2 AI Training levels |
| 2 | Series A | Product Milestones, the MCP server, AI Training |
| 3 | Series B | Frontier models, custom MCP client |
| 4 | Series C | ASDLC, Auto-approve, then authorized tools |
| 5 (bonus) | Series D, and the AI founders invest | External servers with XAA |

Panels stay hidden until their round closes (except the first 2 AI Training levels, open from the start via `earlyUnlockLevels`); see [ADR-0007](design/adr/0007-unlocks-by-funding-round.md) and `unlocks` in `src/config.js`.

## Resolved decisions (2026-12-05)

- Workers burn 1 credit per second each, on their own.
- Workers don't cost budget to add; they only cost what they burn.
- The budget can go negative. It keeps running down until the player clicks to start the next phase, which resets it to a higher amount.
- Phases map to startup funding rounds: Series A, B, C, and so on.

## Open questions

1. **Hiring cost reading.** Is "usage since the last hire" right, or should hires charge the budget? (See Hiring.)
2. **Shock milestone triggers.** Spend thresholds for now. Tie them to phase changes or debt depth instead?
3. **Visuals of automation.** How do MCP clients, Claude Code and external servers show up in the office? New kinds of workers, devices on desks, something else?
4. **Pacing.** See "Pacing" below. Tune in `src/config.js` after a play session.

## Related

- Tasks: [0006 visual theme](design/tasks/0006-refine-visual-theme.md), [0007 humor and feel](design/tasks/0007-humor-and-feel.md)
- [Protocol console](protocol-console.md)

## Sound

`src/audio.js` synthesizes everything with the Web Audio API, so there are no audio files and nothing copyrighted: an original 8-bar chiptune loop (square-wave arpeggio over a triangle bass) and a short burning sound on each click of the monitor (a fwoosh of filtered noise by default, or an electric hum or ember crackle, chosen in Settings). The original bright pop plays when you buy a hire or upgrade. The music is silent until Series A is funded (`config.unlocks.music`); sound effects play from the start. Browsers block audio until a gesture, so it starts on the first click or key press. Settings has a separate Mute checkbox and Volume slider for the music and for all sound effects; all four persist in localStorage (`ai-credit-clicker-audio`).
