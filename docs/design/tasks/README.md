# Tasks

Work we want to do in the future or still need to do: spikes, follow-ups from decisions, open questions, and features we haven't started. One file per task, so each can carry its own notes as it moves along.

## How to add one

1. Copy [`TEMPLATE.md`](TEMPLATE.md) to `NNNN-short-title.md`, using the next free number.
2. Fill in why it matters and what "done" looks like.
3. Add it to the index below.

When a task is finished, set its status to `Done`, add a line on the outcome (and link any ADR it produced), and update the index. Don't delete finished tasks; they're part of the story.

## Status values

- **Todo**: not started.
- **In progress**: someone's on it.
- **Blocked**: waiting on something; say what in the file.
- **Done**: finished; outcome noted in the file.
- **Dropped**: decided not to do it; reason noted in the file.

## Index

| Task | Title | Phase | Status |
| --- | --- | --- | --- |
| [0001](0001-verify-cimd-with-claude-code.md) | Verify `oidc-provider` CIMD works with Claude Code | 4 | Todo |
| [0002](0002-loopback-redirect-port-matching.md) | Match loopback redirect URIs on any port | 4 | Todo |
| [0003](0003-spike-xaa-grants.md) | Spike XAA grants in `oidc-provider` | 5 | Todo |
| [0004](0004-local-https-ca-setup.md) | Script local HTTPS CA setup | 3, 4 | Todo |
| [0005](0005-keycloak-side-by-side.md) | Try Keycloak side by side with `oidc-provider` | 4 | Todo (later) |
| [0006](0006-refine-visual-theme.md) | Refine the visual theme | all | Todo (later) |
| [0007](0007-humor-and-feel.md) | Define the game's humor and feel | all | Todo (later) |
| [0008](0008-tune-manual-burning-pacing.md) | Tune phase 1 pacing and confirm the hiring reading | 1 | Todo |
| [0009](0009-protocol-console-mvp.md) | Protocol console MVP | 2+ | Done for MCP traffic; auth traffic todo |
| [0010](0010-tune-upgrade-pricing.md) | Tune worker upgrade prices and confirm the ASDLC reading | 1 | Todo |
| [0011](0011-mcp-server-redesign-progress.md) | Phase 2 redesign: player builds the server | 2 | In progress |
