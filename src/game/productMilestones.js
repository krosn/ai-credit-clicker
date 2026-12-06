// Product Milestones: the quest list of "improvements" management suggests.
// Each one teaches one MCP concept and is ticked off when the game sees the
// player's server do it on the wire (docs/product-milestones.md).
//
// The tracker is pure: feed it events in order, it returns the milestones
// that were just completed. Events are either
//   { type: 'rpc', dir: 'c2s'|'s2c', kind: 'request'|'response'|'notification', method, body, ok }
//   { type: 'burn', amount }            a burn arrived through the game API
//   { type: 'objective' }               GET /api/objective was fetched
//   { type: 'purchase', id }            a purchase arrived through the game API

/** Checks that the tools in a `tools/list` result are described well enough. */
export function describesWell(tools, bar = 60) {
  return (tools ?? []).some((t) => {
    if (!/burn/i.test(t.name ?? '')) return false;
    if ((t.description ?? '').trim().length < bar) return false;
    const props = Object.values(t.inputSchema?.properties ?? {});
    return props.length > 0 && props.every((p) => (p.description ?? '').trim().length > 0);
  });
}

/** The funding rounds that milestones are grouped under (`phase` on each milestone). */
export const ROUNDS = {
  2: { name: 'Series A', theme: 'Your MCP server' },
  3: { name: 'Series B', theme: 'Your own MCP client' },
  4: { name: 'Series C', theme: 'Authorized tools' },
  5: { name: 'Series D', theme: 'External servers with XAA' },
};

export const DESCRIPTION_BAR = 60;

/**
 * phase: which phase adds the item. `hint` is the plain-language concept; `doc`
 * the section to read. Items from phases the player hasn't reached show as locked. `reward` (optional) is what finishing it gives the player.
 */
export const PRODUCT_MILESTONES = [
  { id: 'handshake', phase: 2, did: 'Connected to your MCP server', how: ['Run your server (`npm start` in `mcp-server`), then connect Claude Code to the game: `claude mcp add --transport http ai-credit-clicker http://localhost:3939/mcp`, and run `/mcp`.', 'Open the server window\'s Protocol console: you should see `initialize`, its answer, then `notifications/initialized`.'], title: 'Is the server even alive?', ask: 'Connect something to our server. Anything.', concept: 'The handshake: `initialize`, protocol version and capabilities.', seen: 'An `initialize` request got a successful answer.', reaction: 'It answered! I assume that is good.' },
  { id: 'describe', phase: 2, did: 'Described a tool so Claude can use it', how: ['In `mcp.js` the starter only has `get_credits`. Find it in the console (`tools/list`) and ask Claude to "burn some credits": it has no tool that can.', 'Add a burn tool: a name that says what it does, a description of 60+ characters (what it does and when to use it) and a `.describe()` on every parameter. Use your own words.'], title: "Customers can't tell what our tool is for", ask: 'The tool needs a name and explanation people (and AI) can understand.', concept: 'Claude picks tools from their names, descriptions and input schemas. Write them for the model.', seen: `\`tools/list\` has a tool with "burn" in its name, a description of ${DESCRIPTION_BAR}+ characters, and every parameter described.`, reaction: 'Oh! It says what it does now. Revolutionary.' },
  { id: 'first-burn', phase: 2, did: 'Burned credits through a tool call', how: ['Make that tool call `game.burn(amount, reason)` (see `game.js`) and return the result as text. If the game refuses, return its message with `isError: true` so Claude can read it.', 'Restart your server, reconnect with `/mcp`, and ask Claude to burn credits.'], title: 'We need to see real usage', ask: 'Have the AI actually use the product. Revenue by Friday.', concept: '`tools/call`: Claude invokes your tool and your tool calls the game API.', seen: 'A burn reached the game while a `tools/call` was running.', reaction: 'The number went up. I love when the number goes up.' },
  { id: 'mission-resource', phase: 2, did: 'Taught the AI our company values', how: ['The game API has `game.getObjective()`: the mission statement as a short bulleted list. Register a resource for it, e.g. uri `game://mission`, whose handler returns that text.', 'Then type `@` in Claude Code, attach it, and ask "what are we here to do?" It must come from the game, not from text you typed into your server.'], title: 'Our AI products must internalize company values', ask: 'Give the AI the mission statement so it knows what we stand for: burn more, and spend it all.', concept: 'Resources can carry standing context (rules, values, instructions) so the model starts every conversation already knowing the point.', seen: 'A `resources/read` succeeded while your server was fetching `GET /api/objective` from the game. It does not count as your game-state or briefing resource.', reaction: 'Our values are now in the AI. The AI says they are "interesting" and has burned another 500.' },
  { id: 'resource', phase: 2, did: 'Exposed the game state as a resource', how: ['Register a read-only resource with `server.registerResource(name, uri, { mimeType }, handler)`, e.g. uri `game://state`. The handler returns `{ contents: [{ uri: uri.href, text }] }`; use `game.getState()` for the text: budget, total burned, workers and burn rate.', 'In Claude Code type `@` and pick it, or ask Claude to read it.'], title: 'Finance wants a live game-state feed', ask: 'Put the game state (budget, burn rate, workers) somewhere the AI can read it without spending anything.', concept: 'Resources: read-only data the user or client can attach (`resources/list`, `resources/read`).', seen: '`resources/read` succeeded.', reaction: 'A dashboard! Nobody will look at it, but I feel better.' },
  { id: 'prompt', phase: 2, did: 'Offered a reusable prompt', how: ['Register a prompt with `server.registerPrompt(name, { description, argsSchema }, handler)`; the handler returns `{ messages: [{ role: \'user\', content: { type: \'text\', text } }] }`. Try a `burn` prompt that takes an `amount` argument.', 'In Claude Code it appears as the slash command `/mcp__<server>__<prompt>`.'], title: "Sales wants a one-click 'spend more' button", ask: 'Add a quick `/burn` command that takes an amount and burns it, with a creative excuse for the bill.', concept: 'Prompts: reusable, parameterised message templates users pick (`prompts/list`, `prompts/get`).', seen: '`prompts/get` succeeded.', reaction: 'A template for spending. We have reached the future.' },
  { id: 'list-changed', phase: 2, did: 'Announced a new tool mid-session', how: ['Track how many credits your burn tool has burned while your server is running (in memory is fine). Once it passes 10,000, call `server.registerTool(...)` to add a `batch_burn` tool. The SDK sends `notifications/tools/list_changed` when a client is connected, and Claude Code then asks for `tools/list` again.', '`batch_burn` saves your local AI credits: it takes one big `amount`, splits it into the largest burn the game allows per call (`maxBurnPerCall` from `game.getState()`: 1,000 to start, 10,000 once this milestone is done) and calls the burn API every 10 ms until the whole amount is burned.', 'Describe it well so Claude knows when to prefer it over the burn tool.'], title: 'Premium features only for big spenders', ask: "Our competitors added this new feature for announcing that new tools have been added. I don't understand it, but I want it implemented yesterday!", concept: 'The agent is informed of new tools: your server sends `notifications/tools/list_changed` and the client asks for `tools/list` again, so you should see the new tool without having to call Reconnect.', seen: 'The server sent `list_changed` and the client then fetched `tools/list`.', reward: 'Max burn per call rises from 1,000 to 10,000 credits.', reaction: 'Tiered pricing. Now we are a real company.' },
  { id: 'elicitation', phase: 2, did: 'Asked the player to approve a big spend', how: ['Before any spend over 1,000 credits (in both `burn_credits` and `batch_burn`), ask the player: `await server.server.elicitInput({ message, requestedSchema: { type: \'object\', properties: { approve: { type: \'boolean\' } } } })`. Only continue if `result.action === \'accept\' && result.content?.approve`.', 'Check `server.server.getClientCapabilities()?.elicitation` first: not every client supports it.'], title: 'Legal wants a human to approve big spends', ask: 'Legal requires a person to approve any spend over 1,000 credits. Ask before you burn it.', concept: 'Elicitation: the server asks the user a question mid-call (`elicitation/create`).', seen: 'The server sent `elicitation/create` and the client answered `accept`.', reward: 'Max burn per call rises from 10,000 to 100,000 credits.', reaction: 'Legal is thrilled. Legal is always thrilled by a checkbox.' },
  { id: 'progress', phase: 2, did: 'Reported progress on a long job', how: ['Make `batch_burn` report progress. The client asks for it by putting `params._meta.progressToken` in the `tools/call` request (open the row in the console to see it).', 'In your handler\'s second argument (`extra`), read `extra._meta?.progressToken`; if present, call `extra.sendNotification({ method: \'notifications/progress\', params: { progressToken, progress, total, message } })` after each batch. The game takes a while to answer big burns (about 5 seconds at 100,000 credits), which is when you need it.'], title: 'Long jobs look frozen', ask: 'Our customers are impatient. If nothing moves for a few seconds they assume it crashed, so give them a progress bar to keep them happy. Do it on batch_burn.', concept: 'Progress notifications: the client puts a `progressToken` in the `tools/call` request (`params._meta.progressToken`); your server sends `notifications/progress` with that token.', seen: 'The server sent `notifications/progress` during a `tools/call`.', reaction: 'A progress bar. People will sit through anything with a progress bar.' },
  { id: 'auto-purchase', phase: 2, did: 'Let the AI buy upgrades', how: ['The game sells a hire and four upgrades for usage (credits burned since the last purchase). Wrap `game.getPurchases()` in a read-only tool that lists them and `game.purchase(id)` in a tool that buys one.', 'Which tools, what to call them and how to describe them is up to you. Ask Claude to "improve the burn rate" and see whether it can shop without being told the ids.'], title: 'Growth on autopilot', ask: 'Nobody has time to spend the usage on upgrades. Have the AI do the shopping.', concept: 'Tools that act on the world: list what is for sale (a read-only tool), then a tool that buys it.', seen: 'A hire or upgrade was bought through the game API during a `tools/call`.', reaction: 'It bought its own upgrades. I have never seen a budget so alive.' },
  { id: 'catalog-resource', phase: 2, did: 'Exposed milestones and upgrades as a resource', how: ['The game API has `game.getMilestones()` (the Product Milestones and whether each is done) next to `game.getPurchases()` (what you can buy). Register a second, different resource, e.g. uri `game://catalog`, that puts both in one text document.', 'Pick the layout yourself: a short section for milestones and one for purchases with price and effect. Then type `@` in Claude Code, attach it, and ask "what should we do next?"'], title: 'Management wants one briefing for the AI', ask: 'Give the AI one document that lists our product milestones and the upgrades we can afford, so it can plan its own next move.', concept: 'Resources can carry any read-only context you choose to curate. Combine several API calls into one document the model can plan from.', seen: 'A `resources/read` for a second resource (a different `uri` than the first one you exposed) succeeded.', reaction: 'A briefing document. Nobody is reading it, but the AI is, and the AI never complains.' },

  // Teasers for the phases that aren't built yet. No checks: they only show as locked.
  { id: 'client-timer', phase: 3, title: 'Stop typing prompts', ask: 'Call the server from your own client, on a timer.', concept: 'Writing an MCP client.', reaction: '' },
  { id: 'login', phase: 4, title: 'Some tools need a login', ask: 'Premium burn tools should know who is calling.', concept: 'OAuth for MCP servers.', reaction: '' },
  { id: 'vendor', phase: 5, title: 'Connect a vendor', ask: 'Add a partner server that burns credits for us.', concept: 'External servers and XAA.', reaction: '' },
];

/** Milestones that have checks (phase 2 for now). */
export const ACTIVE_MILESTONES = PRODUCT_MILESTONES.filter((m) => m.phase === 2);

/** Ids that are open to work on, given the finished ids: unfinished ones up to the one after the furthest finished. */
export function unlockedIds(done) {
  const order = ACTIVE_MILESTONES.map((m) => m.id);
  const last = Math.max(-1, ...done.map((d) => order.indexOf(d)));
  return order.filter((id, i) => i <= last + 1 && !done.includes(id));
}

/**
 * A tracker holds the little memory the checks need (open calls, whether a
 * `list_changed` is waiting for a refresh). `done` is the list of finished ids.
 */
export function createTracker(done = []) {
  // Ignore ids of milestones that no longer exist (e.g. the removed 'big-burn' in older saves).
  const finished = new Set(done.filter((id) => PRODUCT_MILESTONES.some((m) => m.id === id)));
  const readUris = new Set(); // uris of resources read successfully
  const pendingReads = new Map(); // rpc id -> uri
  const missionReads = new Set(); // rpc ids of reads during which the server fetched /api/objective
  const openCalls = new Map(); // rpc id -> { args, progress }
  let listChangedPending = false;
  let elicitPending = false;

  // A milestone can only be completed once unlocked: every one up to the one after the furthest finished one.
  // So if milestones are reordered and an older one is still open, it stays open and the next ones keep unlocking.
  const order = ACTIVE_MILESTONES.map((m) => m.id);
  const isUnlocked = (id) => {
    const at = order.indexOf(id);
    return at >= 0 && at <= Math.max(-1, ...[...finished].map((f) => order.indexOf(f))) + 1;
  };

  const complete = (id, out) => {
    if (finished.has(id) || !isUnlocked(id)) return;
    finished.add(id);
    out.push(PRODUCT_MILESTONES.find((m) => m.id === id));
  };

  function observe(e) {
    const out = [];
    if (e.type === 'burn') {
      const calls = [...openCalls.values()];
      if (calls.length) {
        complete('first-burn', out);
      }
      return out;
    }
    if (e.type === 'objective') {
      // Attribute it to the newest read still open, so the mission read can't count as another resource.
      const ids = [...pendingReads.keys()];
      if (ids.length) missionReads.add(ids[ids.length - 1]);
      return out;
    }
    if (e.type === 'purchase') {
      if (openCalls.size > 0) complete('auto-purchase', out);
      return out;
    }
    if (e.type !== 'rpc') return out;
    const { dir, kind, method, body } = e;

    if (dir === 'c2s' && kind === 'request' && method === 'tools/call') {
      openCalls.set(body.id, { args: body.params?.arguments, progress: false });
    }
    if (dir === 'c2s' && kind === 'request' && method === 'resources/read') pendingReads.set(body.id, body.params?.uri);
    if (dir === 'c2s' && kind === 'response' && method === 'elicitation/create' && elicitPending && body?.result?.action === 'accept') {
      complete('elicitation', out);
    }
    if (dir === 's2c' && kind === 'response') {
      if (method === 'tools/call') openCalls.delete(body.id);
      if (method === 'initialize' && e.ok) complete('handshake', out);
      if (method === 'tools/list' && e.ok) {
        if (describesWell(body.result?.tools, DESCRIPTION_BAR)) complete('describe', out);
        if (listChangedPending) { listChangedPending = false; complete('list-changed', out); }
      }
      if (method === 'resources/read') {
        const uri = pendingReads.get(body.id) ?? body.result?.contents?.[0]?.uri;
        pendingReads.delete(body.id);
        const mission = missionReads.delete(body.id);
        if (mission) {
          if (e.ok && body.result?.contents?.length) complete('mission-resource', out);
        } else if (e.ok && body.result?.contents?.length) {
          readUris.add(uri);
          complete('resource', out);
          if (readUris.size >= 2) complete('catalog-resource', out);
        }
      }
      if (method === 'prompts/get' && e.ok && body.result?.messages?.length) complete('prompt', out);
    }
    if (dir === 's2c' && kind === 'notification') {
      if (method === 'notifications/tools/list_changed') listChangedPending = true;
      if (method === 'notifications/progress' && openCalls.size > 0) complete('progress', out);
    }
    if (dir === 's2c' && kind === 'request' && method === 'elicitation/create') elicitPending = true;
    return out;
  }

  return { observe, get done() { return [...finished]; }, isDone: (id) => finished.has(id), isUnlocked: (id) => !finished.has(id) && isUnlocked(id) };
}
