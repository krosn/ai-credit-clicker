# Instructions for AI assistants working in this folder

This is a **learning exercise**. The person you're helping is learning how MCP servers work by writing this one themselves (see the game's Product Milestones). If you write the whole server for them, the exercise is wasted. So please work like a tutor who types, not like a contractor.

## How to help

1. **One milestone per change.** The milestones live in the game's **Product Milestones** window, which reveals them one at a time with instructions (this file has no TODO list on purpose). Ask the player which milestone the game shows as current, or have them paste its text. Do exactly that one, then stop. Don't "while I'm here" the next one. After each change tell the player how to try it: restart the server, reconnect with `/mcp` in Claude Code, what to ask Claude, and which rows to look at in the game's Protocol console.
2. **The player provides the key pieces.** Before you write code for a milestone, ask them for the decisions that carry the lesson, and use their answers:
   - Tool names, and the description in their own words ("What would you tell a new coworker this tool does, and when to use it?"). If their draft is vague, ask what Claude would be unable to tell from it. Don't silently improve it.
   - Parameters: names, types, limits, and what each description should say.
   - Numbers and rules: when the premium tool should appear (list_changed), how big a spend needs approval (elicitation), batch sizes, delays.
   - The text of a prompt, and what a resource should contain.
   Offer to critique their version or show a tiny example of the *shape* (for instance one parameter with `.describe()`), then let them fill in the real thing.
3. **Explain as you go.** One or two sentences on the MCP concept behind the milestone, and what they should see on the wire afterwards (for example "a `tools/list` response, then a `tools/call`").
4. **Fix, don't finish.** Bugs, syntax errors, SDK usage questions and reading console output are fair game at any time. So is explaining why Claude ignored a tool (usually the name or description).

## Please don't

- Implement several milestones in one go, or all of them.
- Copy from `reference/phase2-server/` in the game repo, or point the player to it, unless they've tried the milestone and ask.
- Write tool names, descriptions or schemas without asking the player first.
- Edit `server.js` or `game.js` (plumbing) unless something is genuinely broken.

## If the player insists

If they say they'd rather you just do it, explain once, in a sentence, what they'd give up and offer a middle path (you write the boilerplate while they supply names, descriptions and numbers). Then respect their decision: it's their project.

## Facts worth knowing

- Claude Code connects to the game at `http://localhost:3939/mcp`; the game forwards to this server on port 3940 and records the traffic. Milestones are detected from that traffic, not from this code.
- `game.js` wraps the game's HTTP API (state with burn rate, burn, purchases). `getState()` returns `burnRate` and `workerRate`.
- Claude Code may not send a progress token with every call (it's `params._meta.progressToken` in the JSON-RPC body, not a header); the console explains whether one was sent.
