// One-line explanations for the protocol console: "what just happened".

const NOTES = {
  'c2s request initialize': 'The client opens the session: its protocol version, name and capabilities (can it answer elicitation requests? roots? sampling?).',
  's2c response initialize': "The server answers with the version it will speak, its own capabilities (tools? resources? prompts? listChanged?) and optional instructions for the model.",
  'c2s notification notifications/initialized': 'The client confirms the handshake is done. Normal requests can start.',
  'c2s request tools/list': 'The client asks what tools exist. Claude reads each tool\'s name, description and input schema to decide when to use it.',
  's2c response tools/list': 'The tool catalogue. This text is all Claude knows about your tools: vague descriptions mean Claude will not call them, or call them wrongly.',
  'c2s request tools/call': 'Claude decided to use a tool and sends its name and arguments, shaped by the input schema.',
  's2c response tools/call': 'The tool result. `isError: true` tells the model the call failed without breaking the protocol.',
  'c2s request resources/list': 'The client asks what resources (read-only data) the server offers.',
  's2c response resources/list': 'The resources on offer, each with a URI, name and MIME type.',
  'c2s request resources/read': 'The user or client attaches a resource by URI.',
  's2c response resources/read': 'The resource contents, sent as text or base64 blobs.',
  'c2s request prompts/list': 'The client asks what prompt templates the server offers.',
  's2c response prompts/list': 'The prompt templates, with their arguments. Claude Code shows them as slash commands.',
  'c2s request prompts/get': 'The user picked a prompt and filled in its arguments.',
  's2c response prompts/get': 'The rendered messages the client will put into the conversation.',
  's2c notification notifications/tools/list_changed': 'The server says its tool list changed. A good client asks for tools/list again.',
  's2c notification notifications/resources/list_changed': 'The server says its resource list changed.',
  's2c notification notifications/prompts/list_changed': 'The server says its prompt list changed.',
  's2c notification notifications/progress': 'Progress for a long request, matched by the progressToken the client sent in `_meta`.',
  's2c notification notifications/message': 'A log message from the server.',
  's2c request elicitation/create': 'The server pauses the tool call to ask the user a question. The client shows a form and sends back accept, decline or cancel.',
  'c2s response elicitation/create': 'The user\'s answer to the server\'s question.',
  'c2s request ping': 'A liveness check.',
  's2c response ping': 'Pong.',
};

export function annotate(e) {
  const base = annotateBase(e);
  if (e.dir === 'c2s' && e.kind === 'request' && e.method === 'tools/call') {
    const token = e.body?.params?._meta?.progressToken;
    return token === undefined
      ? `${base} Progress token: none. This tools/call request has no \`params._meta.progressToken\`, so the client did not ask for progress and any notifications/progress your server sent would be ignored.`
      : `${base} Progress token: ${JSON.stringify(token)}, found in this tools/call request at \`params._meta.progressToken\` (in the JSON body, not an HTTP header). Send notifications/progress with this same token to report progress.`;
  }
  return base;
}

function annotateBase(e) {
  if (e.kind === 'http-error') {
    return e.status === 401
      ? '401 Unauthorized: the server wants a token. This is where OAuth starts (phase 4).'
      : e.body?.message ?? `The server answered HTTP ${e.status}.`;
  }
  const note = NOTES[`${e.dir} ${e.kind} ${e.method}`];
  if (note) return note;
  if (e.kind === 'response' && !e.ok) return `An error response to ${e.method ?? 'a request'}: the JSON-RPC \`error\` object has a code and a message.`;
  return e.kind === 'response' ? `The answer to ${e.method ?? 'an earlier request'}.` : `${e.kind} ${e.method ?? ''}`.trim();
}

/** Short label for the summary line. */
export function label(e) {
  if (e.kind === 'http-error') return `HTTP ${e.status}`;
  const tool = e.method === 'tools/call' && e.kind === 'request' ? ` ${e.body?.params?.name ?? ''}` : '';
  return `${e.method ?? 'response'}${tool}`;
}
