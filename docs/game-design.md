# Game design

**Phase:** all  ·  **Status:** planned

The core look, story and loop of the game. The MCP and auth phases (see the root README) plug into this loop as new ways to burn faster.

## Look

8-bit pixel art. The game opens on one office worker sitting at a computer in a cubicle. Each click makes them interact with the computer (type, hit enter, poke the mouse) and runs up a credit charge, with a little feedback pop showing what was spent.

## Story and incentive

You're not burning credits out of malice: you're told to.

1. **Management budget.** Management hands you an AI budget and wants it used. Spend it all to move on.
2. **Funding rounds.** Investors start throwing money at the company through startup funding rounds (Series A, B, C, and so on), expecting you to use all of it. Each round sets a bigger budget; once you've burned through it, the next round is available.
3. **AI founders.** Eventually AI founders congratulate you on trailblazing and invest in your company.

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
- Each worker **burns 1 credit per second** on their own, so spend grows linearly with headcount.
- Workers have no purchase price. Their only cost is what they burn, which drains the budget.
- The grid grows Fibonacci-style each time you fill it and buy one more worker: 1×1, 2×2, 3×3, 5×5, 8×8, and so on.
- Each time the grid grows, the camera **zooms out** to fit it.
- The player can also **scroll to zoom** in and out and **drag to pan** around the office.

## How this ties to the learning phases

Each budget the player burns through unlocks the next learning phase, kept simple for now:

| Game phase | Budget comes from | Unlocks |
| --- | --- | --- |
| 1 | Management's AI budget | Manual clicking and workers |
| 2 | Series A | MCP server via Claude Code |
| 3 | Series B | Custom MCP client |
| 4 | Series C | Authorized tools |
| 5 (bonus) | Series D, and the AI founders invest | External servers with XAA |

## Resolved decisions (2026-12-05)

- Workers burn 1 credit per second each, on their own.
- Workers don't cost budget to add; they only cost what they burn.
- The budget can go negative. It keeps running down until the player clicks to start the next phase, which resets it to a higher amount.
- Phases map to startup funding rounds: Series A, B, C, and so on.

## Open questions

1. **Clicks vs. workers.** Workers now burn 1/s on their own. We read this as replacing the earlier "workers multiply each click" idea, so a click burns a fixed amount. Is that right?
2. **What limits hiring?** If workers are free, what stops the player adding hundreds at once? A cooldown, a headcount cap per phase, or upgrades that raise the cap?
3. **Shock milestone triggers.** Are the shock scenes tied to phase changes, total-spend thresholds, or how far into debt you go?
4. **Grid details.** Does the 2×2 grid include your own cubicle (so 4 cubicles = you + 3 workers)?
5. **Visuals of automation.** How do MCP clients, Claude Code and external servers show up in the office? New kinds of workers, devices on desks, something else?

## Related

- Tasks: [0006 visual theme](design/tasks/0006-refine-visual-theme.md), [0007 humor and feel](design/tasks/0007-humor-and-feel.md)
- [Protocol console](protocol-console.md)
