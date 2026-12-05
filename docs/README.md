# Docs

How the game is set up and how its features work. Update these pages as we plan features, and again whenever implementation changes how something works, so the docs always describe the game as it is (or is about to be).

## Layout

| Path | What goes there |
| --- | --- |
| `docs/*.md` | Setup and feature docs: how to run the game, how each phase works, how the pieces (game, MCP server, auth server) fit together. One page per topic. |
| [`docs/design/adr/`](design/adr/) | Architecture Decision Records: one short file per decision or pivot, with the context and the trade-offs. |
| [`docs/design/tasks/`](design/tasks/) | Work we want to do later or still need to do: spikes, follow-ups, open questions. |

## Feature docs

- [Game design](game-design.md): look, story, score and budget, workers, hiring and the office grid. Phase 1 is implemented; tuning lives in `src/config.js`.
- [MCP server](mcp-server.md): phase 2. You build the server; the game proxies and watches it. Starter, game API, setup.
- [Product Milestones](product-milestones.md): the quest list of management "improvements" that teaches one MCP concept each.
- [Protocol console](protocol-console.md): in-game view of auth and MCP traffic, with decoded tokens.

## Conventions

- Write for a player who just cloned the repo. Explain the why, not only the how.
- When a feature doc changes because of a decision, link the ADR.
- When an ADR or a spike leaves work behind, add a task for it.
- Use lowercase, hyphenated file names (`auth-server.md`, not `AuthServer.md`).

## Feature doc template

```markdown
# <Feature or topic>

**Phase:** <1-5 or "all">  ·  **Status:** planned | in progress | implemented

## What it is
One or two paragraphs, from the player's point of view.

## How it works
The moving parts and how they talk to each other. Diagrams welcome.

## Setup
Steps a player runs, if any.

## Related
- ADRs: ...
- Tasks: ...
```
