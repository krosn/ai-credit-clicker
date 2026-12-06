// The Product Milestones list and the protocol console. Both are plain DOM
// overlays that redraw from data: easy to read, nothing clever.

import { PRODUCT_MILESTONES, ROUNDS, unlockedIds } from '../game/productMilestones.js';
import { annotate, label } from '../game/annotate.js';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

// Finished milestones the player has re-opened. Kept here because the list redraws often.
const reopened = new Set();

/**
 * Redraws the milestone list, grouped by funding round. Within a round the milestones
 * open one at a time: only the first unfinished one shows its instructions, the rest
 * are greyed out. `done` is a list of ids; `unlocked` says whether Series A has closed.
 */
export function renderMilestones(list, done, unlocked) {
  list.replaceChildren();
  for (const [phase, round] of Object.entries(ROUNDS)) {
    const items = PRODUCT_MILESTONES.filter((m) => m.phase === Number(phase));
    const active = Number(phase) === 2; // later rounds aren't built yet
    const finished = items.filter((m) => done.includes(m.id)).length;
    const head = el('li', 'ms-round');
    head.appendChild(el('span', 'ms-round-name', `${round.name}: ${round.theme}`));
    head.appendChild(el('span', 'ms-round-count', active && unlocked ? `${finished} of ${items.length}` : active ? 'Opens when the round closes' : 'Coming soon'));
    list.appendChild(head);
    const open = active && unlocked ? unlockedIds(done) : []; // normally one; more if an older one was skipped
    for (const m of items) {
      const isDone = done.includes(m.id);
      const isCurrent = open.includes(m.id);
      const li = el('li', `ms-item${isDone ? ' done' : ''}${isCurrent ? ' current' : ''}${!isDone && !isCurrent ? ' locked' : ''}`);
      li.appendChild(el('span', 'ms-box', isDone ? 'x' : ''));
      const body = el('div');
      body.appendChild(el('div', 'ms-title', m.title));
      const expanded = isCurrent || (isDone && reopened.has(m.id));
      if (expanded) {
        body.appendChild(el('div', 'ms-ask', `Management: "${m.ask}"`));
        const c = el('div', 'ms-concept');
        c.append(el('b', null, 'Concept: '), m.concept);
        body.appendChild(c);
        if (m.how?.length) {
          body.appendChild(el('div', 'ms-how-title', 'How to do it'));
          const ul = el('ul', 'ms-how');
          for (const line of m.how) ul.appendChild(el('li', null, line));
          body.appendChild(ul);
        }
        body.appendChild(el('div', 'ms-seen', `Done when: ${m.seen}`));
        if (m.reward) body.appendChild(el('div', 'ms-reward', `Reward: ${m.reward}`));
      } else if (isDone) {
        body.appendChild(el('div', 'ms-concept', m.concept));
        if (m.reward) body.appendChild(el('div', 'ms-reward', `Reward: ${m.reward}`));
      } else if (active && unlocked) {
        body.appendChild(el('div', 'ms-concept', 'Locked: finish the milestone above first.'));
        if (m.reward) body.appendChild(el('div', 'ms-reward', `Reward: ${m.reward}`));
      } else {
        body.appendChild(el('div', 'ms-concept', active ? `Opens when ${round.name} closes.` : `Coming with ${round.name}.`));
      }
      if (isDone) {
        li.classList.add('clickable');
        li.tabIndex = 0;
        li.setAttribute('role', 'button');
        li.setAttribute('aria-expanded', String(expanded));
        li.title = expanded ? 'Click to collapse' : 'Click to read the instructions again';
        const toggle = () => {
          if (reopened.has(m.id)) reopened.delete(m.id); else reopened.add(m.id);
          renderMilestones(list, done, unlocked);
        };
        li.addEventListener('click', toggle);
        li.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(); } });
      }
      li.appendChild(body);
      list.appendChild(li);
    }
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
