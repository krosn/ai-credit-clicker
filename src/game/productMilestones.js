// Product Milestones: the quest list of "improvements" management suggests.
// Each one teaches one MCP concept and is ticked off when the game sees the
// player's server do it on the wire (docs/product-milestones.md).
//
// The tracker is pure: feed it events in order, it returns the milestones
// that were just completed. Events are either
//   { type: 'rpc', dir: 'c2s'|'s2c', kind: 'request'|'response'|'notification', method, body, ok }
//   { type: 'burn', amount }            a burn arrived through the game API

/** Checks that the tools in a `tools/list` result are described well enough. */
export function describesWell(tools, bar = 60) {
  return (tools ?? []).some((t) => {
    if (!/burn/i.test(t.name ?? '')) return false;
    if ((t.description ?? '').trim().length < bar) return false;
    const props = Object.values(t.inputSchema?.properties ?? {});
    return props.length > 0 && props.every((p) => (p.description ?? '').trim().length > 0);
  });
}

export const DESCRIPTION_BAR = 60;
export const BIG_BURN = 500;

/**
 * phase: which phase adds the item. `hint` is the plain-language concept; `doc`
 * the section to read. Items from phases the player hasn't reached show as locked.
 */
export const PRODUCT_MILESTONES = [
  { id: 'handshake', phase: 2, title: 'Is the server even alive?', ask: 'Connect something to our server. Anything.', concept: 'The handshake: `initialize`, protocol version and capabilities.', seen: 'An `initialize` request got a successful answer.', reaction: 'It answered! I assume that is good.' },
  { id: 'describe', phase: 2, title: "Customers can't tell what our tool is for", ask: 'The tool needs a name and explanation people (and AI) can understand.', concept: 'Claude picks tools from their names, descriptions and input schemas. Write them for the model.', seen: `\`tools/list\` has a tool with "burn" in its name, a description of ${DESCRIPTION_BAR}+ characters, and every parameter described.`, reaction: 'Oh! It says what it does now. Revolutionary.' },
  { id: 'first-burn', phase: 2, title: 'We need to see real usage', ask: 'Have the AI actually use the product. Revenue by Friday.', concept: '`tools/call`: Claude invokes your tool and your tool calls the game API.', seen: 'A burn reached the game while a `tools/call` was running.', reaction: 'The number went up. I love when the number goes up.' },
  { id: 'big-burn', phase: 2, title: 'Let the AI decide how much to spend', ask: 'One credit at a time is embarrassing. Let it choose the amount.', concept: 'Input schemas: parameters (with types, limits and descriptions) let Claude pass arguments.', seen: `A single burn of ${BIG_BURN}+ credits from a \`tools/call\` with arguments.`, reaction: 'It picked its own number? Delegating to a model. Bold.' },
  { id: 'resource', phase: 2, title: 'Finance wants a live budget feed', ask: 'Put the budget somewhere the AI can read it without spending anything.', concept: 'Resources: read-only data the user or client can attach (`resources/list`, `resources/read`).', seen: '`resources/read` succeeded.', reaction: 'A dashboard! Nobody will look at it, but I feel better.' },
  { id: 'prompt', phase: 2, title: "Sales wants a one-click 'spend more' button", ask: 'Package our best burning instructions so anyone can run them.', concept: 'Prompts: reusable, parameterised message templates users pick (`prompts/list`, `prompts/get`).', seen: '`prompts/get` succeeded.', reaction: 'A template for spending. We have reached the future.' },
  { id: 'list-changed', phase: 2, title: 'Premium features only for big spenders', ask: 'Unlock extra tools once a customer has spent enough.', concept: '`notifications/tools/list_changed`: the server tells the client its tool list changed.', seen: 'The server sent `list_changed` and the client then fetched `tools/list`.', reaction: 'Tiered pricing. Now we are a real company.' },
  { id: 'progress', phase: 2, title: 'Long jobs look frozen', ask: 'Customers think big jobs crashed. Show them something moving.', concept: 'Progress notifications: the client puts a `progressToken` in the `tools/call` request (`params._meta.progressToken`); your server sends `notifications/progress` with that token.', seen: 'The server sent `notifications/progress` during a `tools/call`.', reaction: 'A progress bar. People will sit through anything with a progress bar.' },
  { id: 'auto-purchase', phase: 2, title: 'Growth on autopilot', ask: 'Nobody has time to spend the usage on upgrades. Have the AI do the shopping.', concept: 'Tools that act on the world: list what is for sale (a read-only tool), then a tool that buys it.', seen: 'A hire or upgrade was bought through the game API during a `tools/call`.', reaction: 'It bought its own upgrades. I have never seen a budget so alive.' },
  { id: 'elicitation', phase: 2, title: 'Legal wants a human to approve big spends', ask: 'Before anything huge, ask the person if they are sure.', concept: 'Elicitation: the server asks the user a question mid-call (`elicitation/create`).', seen: 'The server sent `elicitation/create` and the client answered `accept`.', reaction: 'Legal is thrilled. Legal is always thrilled by a checkbox.' },

  // Teasers for the phases that aren't built yet. No checks: they only show as locked.
  { id: 'client-timer', phase: 3, title: 'Stop typing prompts', ask: 'Call the server from your own client, on a timer.', concept: 'Writing an MCP client.', reaction: '' },
  { id: 'login', phase: 4, title: 'Some tools need a login', ask: 'Premium burn tools should know who is calling.', concept: 'OAuth for MCP servers.', reaction: '' },
  { id: 'vendor', phase: 5, title: 'Connect a vendor', ask: 'Add a partner server that burns credits for us.', concept: 'External servers and XAA.', reaction: '' },
];

/** Milestones that have checks (phase 2 for now). */
export const ACTIVE_MILESTONES = PRODUCT_MILESTONES.filter((m) => m.phase === 2);

/**
 * A tracker holds the little memory the checks need (open calls, whether a
 * `list_changed` is waiting for a refresh). `done` is the list of finished ids.
 */
export function createTracker(done = []) {
  const finished = new Set(done);
  const openCalls = new Map(); // rpc id -> { args, progress }
  let listChangedPending = false;
  let elicitPending = false;

  const complete = (id, out) => {
    if (finished.has(id)) return;
    finished.add(id);
    out.push(PRODUCT_MILESTONES.find((m) => m.id === id));
  };

  function observe(e) {
    const out = [];
    if (e.type === 'burn') {
      const calls = [...openCalls.values()];
      if (calls.length) {
        complete('first-burn', out);
        if (e.amount >= BIG_BURN && calls.some((c) => c.args && Object.keys(c.args).length > 0)) complete('big-burn', out);
      }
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
      if (method === 'resources/read' && e.ok && body.result?.contents?.length) complete('resource', out);
      if (method === 'prompts/get' && e.ok && body.result?.messages?.length) complete('prompt', out);
    }
    if (dir === 's2c' && kind === 'notification') {
      if (method === 'notifications/tools/list_changed') listChangedPending = true;
      if (method === 'notifications/progress' && openCalls.size > 0) complete('progress', out);
    }
    if (dir === 's2c' && kind === 'request' && method === 'elicitation/create') elicitPending = true;
    return out;
  }

  return { observe, get done() { return [...finished]; }, isDone: (id) => finished.has(id) };
}
