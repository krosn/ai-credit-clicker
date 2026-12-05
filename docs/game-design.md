# Game design

**Phase:** all  ·  **Status:** planned

The core look, story and loop of the game. The MCP and auth phases (see the root README) plug into this loop as new ways to burn faster.

## Look

8-bit pixel art. The game opens on one office worker sitting at a computer in a cubicle. Each click makes them interact with the computer (type, hit enter, poke the mouse) and runs up a credit charge, with a little feedback pop showing what was spent.

## Story and incentive

You're not burning credits out of malice: you're told to.

1. **Management budget.** Management hands you an AI budget and wants it used. Spend it all to move on.
2. **Funding rounds.** Investors start throwing money at the company through funding rounds, expecting you to use all of it. Each round refills the budget; once you're broke again, the next phase triggers.
3. **AI founders.** Eventually AI founders congratulate you on trailblazing and invest in your company.

## Shock milestones

Meaningful debt milestones are marked by a reaction scene, escalating in order:

1. Your **manager** is shocked at the bill.
2. The **CEO** is shocked at the bill.
3. The **investors** are shocked at the bill.
4. **AI founders** congratulate you on trailblazing and invest in your company.

## Numbers on screen

- **Total spend:** your running score. It only goes up.
- **Budget meter:** a separate meter showing the budget you've been given and must burn through. When a new phase unlocks, a new budget (from management, then a funding round) fills it. Consuming the whole budget unlocks the next phase.

## Workers and the grid

- Besides clicking, you can buy more workers. Each one takes a cubicle in a grid.
- Workers **linearly multiply** the credits spent per click.
- The grid grows Fibonacci-style each time you fill it and buy one more worker: 1×1, 2×2, 3×3, 5×5, 8×8, and so on.
- Each time the grid grows, the camera **zooms out** to fit it.
- The player can also **scroll to zoom** in and out and **drag to pan** around the office.

## How this ties to the learning phases

Our best reading, to confirm (see open questions): each budget the player burns through unlocks the next learning phase. Manual clicking and workers cover phase 1, then each funding round introduces the next automation method (MCP server via Claude Code, custom client, authorized tools, external servers).

## Open questions

These aren't decided yet; we didn't want to guess silently.

1. **Workers and multipliers.** Does each worker add one more "click's worth" per click (so 10 workers = 11× per click, counting you), or multiply some other way? Do workers ever burn on their own, Cookie Clicker style, or only when you click? (MCP automation in later phases may be what takes over that idle role.)
2. **What do you pay with?** Do workers and upgrades cost budget (so buying them burns budget too), or does spend unlock them, or both?
3. **Overspending.** Can total spend for a phase exceed its budget (going into debt), or does the meter cap at zero and trigger the next phase? The shock milestones talk about debt, which suggests the bill can go past the budget.
4. **Milestone triggers.** Are the shock scenes tied to phase changes, to total-spend thresholds, or to how far over budget you are?
5. **Phase mapping.** How do the narrative stages (management budget, funding rounds, AI founders) line up with the five learning phases? One funding round per phase? Do the AI founders arrive with the bonus XAA phase?
6. **Grid growth details.** Does the 2×2 grid include your original cubicle (so 4 cubicles = you + 3 workers)? What sits in a cubicle beyond a worker, for example a Claude Code "worker" once MCP unlocks?
7. **Visuals of automation.** How do MCP clients, Claude Code and external servers show up in the office? New kinds of workers, devices on desks, something else?

## Related

- Tasks: [0006 visual theme](design/tasks/0006-refine-visual-theme.md), [0007 humor and feel](design/tasks/0007-humor-and-feel.md)
- [Protocol console](protocol-console.md)
