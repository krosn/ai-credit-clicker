// The Product Milestones list and the protocol console. Both are plain DOM
// overlays that redraw from data: easy to read, nothing clever.

import { PRODUCT_MILESTONES } from '../game/productMilestones.js';
import { annotate, label } from '../game/annotate.js';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const PHASE_NAMES = { 2: 'Series A', 3: 'Series B', 4: 'Series C', 5: 'Series D' };

/** Redraws the milestone list. `done` is a list of ids; `unlocked` says whether phase 2 items are open. */
export function renderMilestones(list, done, unlocked) {
  list.replaceChildren();
  for (const m of PRODUCT_MILESTONES) {
    const isDone = done.includes(m.id);
    const locked = m.phase > 2 || (!unlocked && !isDone);
    const li = el('li', `ms-item${isDone ? ' done' : ''}${locked ? ' locked' : ''}`);
    li.appendChild(el('span', 'ms-box', isDone ? 'x' : ''));
    const body = el('div');
    body.appendChild(el('div', 'ms-title', locked ? `${m.title}` : m.title));
    body.appendChild(el('div', 'ms-ask', `Management: "${m.ask}"`));
    if (m.phase > 2) body.appendChild(el('div', 'ms-concept', `Coming with ${PHASE_NAMES[m.phase] ?? `phase ${m.phase}`}.`));
    else if (!unlocked && !isDone) body.appendChild(el('div', 'ms-concept', `Opens when ${PHASE_NAMES[2]} closes.`));
    else {
      const c = el('div', 'ms-concept');
      const b = el('b', null, 'Concept: ');
      c.append(b, m.concept);
      body.appendChild(c);
      body.appendChild(el('div', 'ms-seen', `Done when: ${m.seen}`));
    }
    li.appendChild(body);
    list.appendChild(li);
  }
}

const time = (at) => new Date(at).toLocaleTimeString([], { hour12: false });
const ARROW = { c2s: 'Claude Code -> your server', s2c: 'your server -> Claude Code' };

/** Draws the console rows. Keeps the newest `max`. */
export function renderConsole(box, entries, max = 150, showHeaders = false) {
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  const wasOpen = new Set([...box.querySelectorAll('details[open]')].map((d) => d.dataset.key)); // keep expanded rows open
  box.replaceChildren();
  if (!entries.length) {
    box.appendChild(el('div', 'empty', 'No messages yet. Connect Claude Code to the game (see docs/mcp-server.md) and they will appear here.'));
    return;
  }
  for (const e of entries.slice(-max)) {
    const d = el('details', `msg ${e.dir}${e.kind === 'http-error' ? ' err' : ''}`);
    d.dataset.key = `${e.at}-${e.seq}`;
    const s = el('summary');
    s.append(el('span', 'time', time(e.at)), el('span', 'dir', e.dir === 'c2s' ? '>>' : '<<'), el('span', 'what', `${e.kind === 'response' ? 'response to ' : ''}${label(e)}`));
    if (e.kind === 'response') s.append(el('span', 'time', `${e.ok ? 'ok' : 'error'}${e.ms !== undefined ? ` ${e.ms} ms` : ''}`));
    d.appendChild(s);
    d.appendChild(el('div', 'note', `${ARROW[e.dir] ?? ''}. ${annotate(e)}`));
    // JSON is built lazily: only when the row is opened.
    d.addEventListener('toggle', () => {
      if (d.open && !d.querySelector('pre')) {
        if (showHeaders && e.http) {
          d.appendChild(el('div', 'http-label', 'HTTP'));
          d.appendChild(el('pre', 'http', [e.http.line, ...Object.entries(e.http.headers ?? {}).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)].join('\n')));
          d.appendChild(el('div', 'http-label', 'JSON-RPC body'));
        }
        d.appendChild(el('pre', null, JSON.stringify(e.body, null, 2)));
      }
    });
    box.appendChild(d);
    if (wasOpen.has(d.dataset.key)) d.open = true;
  }
  if (nearBottom) box.scrollTop = box.scrollHeight;
}
