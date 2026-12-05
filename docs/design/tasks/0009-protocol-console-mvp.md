# Task 0009: Protocol console MVP

- **Status:** Done for MCP traffic (phase 2 redesign, task 0011); auth traffic is still to do for phase 4
- **Phase:** 2 onward

## Why

Phase 2 already publishes every MCP request as a `traffic` event (method, tool, status, duration) on the bridge, and the game keeps them in `window.game.traffic`. Players can't see them yet except as ticker lines.

## Done when

- A console panel in the game lists the events live, per [protocol console](../../protocol-console.md).
- Entries show the request and response bodies, not only the summary (the server will need to capture them).
- Phase 4's auth traffic can plug into the same stream.
