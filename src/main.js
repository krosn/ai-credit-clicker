import '@fontsource/press-start-2p';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/800.css';
import './style.css';
import './stages.css';
import { config } from './config.js';
import {
  createState, click, tick, hire, canHire, hireProgress, nextHireCost, burnRate,
  canStartNextPhase, clickValue, purchaseList, purchase, startNextPhase, workerRate, replacedShare, UPGRADE_IDS, upgradeInfo, canBuyUpgrade, buyUpgrade, mcpUnlocked, featureUnlocked, upgradeLevelUnlocked, upgradeVisible, phaseInfo, gridSizeFor, serialize, deserialize,
} from './game/state.js';
import { OfficeView } from './render/office.js';
import { portraitSprite } from './render/sprites.js';
import { connectBridge } from './bridge.js';
import { iconImg } from './render/icons.js';
import { fmt, compact, smoother } from './format.js';
import { mcpBurn, maxBurnPerCall, setNames, hasNames, fillNames, budgetTitle } from './game/state.js';
import { createToolStats } from './game/toolStats.js';
import { createTracker, ACTIVE_MILESTONES } from './game/productMilestones.js';
import { createAudio } from './audio.js';
import { renderMilestones, renderConsole } from './ui/panels.js';

const SAVE_KEY = 'ai-credit-clicker-save';
const $ = (id) => document.getElementById(id);

let state = deserialize(config, localStorage.getItem(SAVE_KEY) ?? '') ?? createState(config);
let tracker = createTracker(state.productMilestones);

const audio = createAudio();
// Browsers only allow sound after a gesture; the first press or key starts it.
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => audio.unlock(), { once: false, passive: true });
for (const ch of ['music', 'sfx']) {
  const mute = $(`${ch}-mute`);
  const vol = $(`${ch}-volume`);
  mute.checked = audio.muted(ch);
  vol.value = Math.round(audio.volume(ch) * 100);
  mute.addEventListener('change', () => audio.setMuted(ch, mute.checked));
  vol.addEventListener('input', () => {
    audio.setVolume(ch, vol.value / 100);
    if (audio.muted(ch)) { audio.setMuted(ch, false); mute.checked = false; }
  });
}
$('sfx-style').value = audio.style;
$('sfx-style').addEventListener('change', () => { audio.setStyle($('sfx-style').value); audio.preview(); });

const view = new OfficeView($('office'));

// ---- the click-to-burn monitor -----------------------------------------------

let hitTimer = 0;
$('burn').addEventListener('click', (e) => {
  audio.click();
  const value = clickValue(config, state);
  const reached = click(config, state);
  $('burn-prompt').textContent = `> ${config.deskPrompts[(state.clicks - 1) % config.deskPrompts.length]}`;
  queueMilestones(reached);
  const monitor = $('burn');
  monitor.classList.add('hit');
  clearTimeout(hitTimer);
  hitTimer = setTimeout(() => monitor.classList.remove('hit'), 150);
  const layer = $('burn-pops');
  const r = layer.getBoundingClientRect();
  const pop = document.createElement('span');
  pop.className = 'pop';
  pop.textContent = `-${compact(value)}`;
  // keyboard activation reports 0,0, so fall back to the middle
  const x = e.detail ? e.clientX - r.left : r.width / 2;
  const y = e.detail ? e.clientY - r.top : r.height / 2;
  pop.style.left = `${Math.max(4, Math.min(r.width - 40, x - 12))}px`;
  pop.style.top = `${Math.max(4, Math.min(r.height - 20, y - 8))}px`;
  layer.appendChild(pop);
  setTimeout(() => pop.remove(), 800);
});
view.setGridSize(gridSizeFor(config, state.workers), true);

// ---- popups ----------------------------------------------------------------

const modalQueue = [];
function queueModal(m) {
  modalQueue.push(m);
  if (modalQueue.length === 1) showModal(m);
}
function showModal(m) {
  $('modal-title').textContent = m.title;
  $('modal-sub').textContent = m.sub ?? '';
  $('modal-sub').classList.toggle('hidden', !m.sub);
  $('modal-text').textContent = m.text;
  const g = $('portrait').getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, 128, 128);
  g.drawImage(portraitSprite(m.who), 0, 0, 128, 128);
  $('modal').classList.remove('hidden');
  $('modal-ok').focus();
}
$('modal-ok').addEventListener('click', () => {
  modalQueue.shift();
  if (modalQueue.length) showModal(modalQueue[0]);
  else $('modal').classList.add('hidden');
});
function queueMilestones(list) {
  for (const m of list) {
    queueModal({ ...m, text: fillNames(config, state, m.text) });
    say(`${m.title} reacted to ${state.companyName}'s ${fmt(m.totalSpend)} credit bill.`);
  }
}

// ---- news ticker -------------------------------------------------------------

const tickerLines = [];
function say(line) {
  tickerLines.unshift(line);
  tickerLines.length = Math.min(tickerLines.length, 3);
  $('ticker').innerHTML = tickerLines.map((l, i) => `<div style="opacity:${1 - i * 0.3}">${escapeHtml(l)}</div>`).join('');
}
function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
function greet() {
  say(state.totalSpend > 0
    ? `Welcome back, ${state.playerName}. The meter kept its place.`
    : `Management: "${state.companyName} bought AI, ${state.playerName}. Please use it."`);
}

// ---- name prompt ---------------------------------------------------------------

function askNames() {
  $('modal-ok').disabled = true;
  $('names').classList.remove('hidden');
  $('player-name').value = '';
  $('company-name').value = '';
  $('player-name').focus();
}
$('names-form').addEventListener('submit', (e) => {
  e.preventDefault();
  setNames(config, state, $('player-name').value, $('company-name').value);
  localStorage.setItem(SAVE_KEY, serialize(state));
  $('names').classList.add('hidden');
  $('modal-ok').disabled = false;
  greet();
  bridge.pushState();
});
if (hasNames(state)) greet();
else askNames();


// ---- buttons -----------------------------------------------------------------

$('hire').addEventListener('click', () => {
  const cost = nextHireCost(config, state);
  const before = gridSizeFor(config, state.workers);
  const { ok, milestones } = hire(config, state);
  if (!ok) return;
  audio.purchase();
  queueMilestones(milestones);
  const after = gridSizeFor(config, state.workers);
  view.setGridSize(after);
  say(after > before
    ? `The office expands to ${after}×${after}. Facilities is concerned.`
    : `Hired worker #${state.workers} for ${fmt(cost)} credits of usage.`);
});

$('next-phase').addEventListener('click', () => {
  if (!startNextPhase(config, state)) return;
  const p = phaseInfo(config, state.phase);
  queueModal({
    who: 'investors',
    title: `${p.name} closed!`,
    text: `Investors hand ${state.companyName} a fresh budget of ${fmt(p.budget)} credits and expect ${state.playerName} to burn every one of them. Unlocks: ${p.unlocks}.`,
  });
  say(`${p.name}: ${fmt(p.budget)} credits to burn at ${state.companyName}.`);
  bridge.pushState(); // tell the MCP server right away, so it unlocks now
});

$('hire').classList.add('has-icon');
$('hire').prepend(iconImg('hire'));

// ---- upgrades ------------------------------------------------------------------

const upgradeButtons = {};
for (const id of UPGRADE_IDS) {
  const b = document.createElement('button');
  b.className = 'btn upgrade has-icon';
  b.innerHTML = '<span class="btn-title"></span><span class="btn-sub"></span><span class="btn-sub effect"></span><span class="progress"><span></span></span>';
  b.addEventListener('click', () => {
    if (!buyUpgrade(config, state, id)) return;
    audio.purchase();
    const u = config.upgrades[id];
    const { level, max } = upgradeInfo(config, state, id);
    say(id === 'asdlc' ? `${u.name}: now L${level + 1}. ${compact(workerRate(config, state))} credits/s per worker.` : `${u.name} ${level}/${max}. ${compact(workerRate(config, state))} credits/s per worker.`);
  });
  b.prepend(iconImg(id));
  $('upgrades').appendChild(b);
  upgradeButtons[id] = b;
}

function upgradeText(id, level) {
  const u = config.upgrades[id];
  if (id === 'training') return `+${u.addPerLevel}/s per worker per level`;
  if (id === 'frontier') return `x${u.multiplyPerLevel} per level`;
  if (id === 'autoApprove') return `x${u.multiply} to every worker`;
  const next = u.multipliers[level + 1];
  const share = u.replacedShare[level + 1];
  return `x${compact(next)}${share ? `, AI replaces ${Math.round(share * 100)}% of staff` : ''}`;
}

function renderUpgrades() {
  for (const id of UPGRADE_IDS) {
    const b = upgradeButtons[id];
    b.hidden = !upgradeVisible(config, state, id);
    if (b.hidden) continue;
    const { level, max, cost } = upgradeInfo(config, state, id);
    const u = config.upgrades[id];
    const maxed = cost === null;
    b.disabled = !canBuyUpgrade(config, state, id);
    b.querySelector('.btn-title').textContent = id === 'asdlc' ? `${u.name} L${level + 1}/${max + 1}` : max === 1 ? u.name : `${u.name} ${level}/${max}`;
    b.querySelector('.btn-sub').textContent = maxed ? (max === 1 ? 'Enabled' : 'Maxed out') : upgradeLevelUnlocked(config, state, id) ? `${compact(cost)} usage` : `Opens at ${config.phases[config.unlocks[id]].name}`;
    b.querySelector('.effect').textContent = maxed ? '' : upgradeText(id, level);
    b.querySelector('.progress span').style.width = `${maxed ? 100 : Math.min(1, state.usage / cost) * 100}%`;
  }
}

// ---- settings menu -------------------------------------------------------------

let resetArmed = false;
let resetTimer = 0;
function disarmReset() {
  resetArmed = false;
  clearTimeout(resetTimer);
  $('reset').textContent = 'Reset game';
  $('reset').classList.remove('danger');
}
function closeSettings() {
  $('settings').classList.add('hidden');
  disarmReset();
}
$('open-settings').addEventListener('click', () => $('settings').classList.remove('hidden'));
$('settings-close').addEventListener('click', closeSettings);
$('settings').addEventListener('click', (e) => { if (e.target === $('settings')) closeSettings(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSettings(); });
$('reset').addEventListener('click', () => {
  if (!resetArmed) {
    resetArmed = true;
    $('reset').textContent = 'Click again to erase your progress';
    $('reset').classList.add('danger');
    resetTimer = setTimeout(disarmReset, 3000);
    return;
  }
  localStorage.removeItem(SAVE_KEY);
  state = createState(config);
  tracker = createTracker();
  traffic.length = 0;
  toolStats = createToolStats();
  view.gridSize = 0;
  view.setGridSize(1, true);
  disarmReset();
  closeSettings();
  say('Fresh start. The budget is untouched.');
  askNames();
});

// ---- MCP bridge ----------------------------------------------------------------
// The local game server (server/) proxies Claude Code to the player's own MCP
// server and sends commands here when that server calls the game API. The game
// stays in charge of its own state. See docs/mcp-server.md.

let bridgeUp = false;
let upstreamUp = false;
let toolStats = createToolStats();
const traffic = []; // every MCP message the proxy saw, for the console and the milestones
const seen = new Set(); // a reconnecting tab gets the recent messages again; skip repeats
const snapshot = () => ({
  phase: state.phase,
  phaseName: phaseInfo(config, state.phase).name,
  playerName: state.playerName,
  companyName: state.companyName,
  budget: state.budget,
  totalSpend: state.totalSpend,
  workers: state.workers,
  mcpCalls: state.mcpCalls,
  burnRate: burnRate(config, state), // credits per second, all workers together
  workerRate: workerRate(config, state), // credits per second per worker
  usage: state.usage, // spendable on hires and upgrades
  maxBurnPerCall: maxBurnPerCall(config, state), // raised by some Product Milestones
});

/** Feed an event to the milestone tracker and celebrate anything it completes. */
function observe(event) {
  const finished = tracker.observe(event);
  if (!finished.length) return;
  state.productMilestones = tracker.done;
  for (const m of finished) {
    queueModal({ who: 'manager', title: 'Product milestone reached', sub: m.title, text: `${m.did}\n\n"${m.reaction}"\n\nNice work, ${state.playerName}.` });
    say(`Product milestone: ${m.title}`);
  }
  $('open-milestones').classList.add('fresh');
  renderMilestonesIfOpen();
}

const bridge = connectBridge({
  snapshot,
  status(up) { bridgeUp = up; },
  upstream(up) { upstreamUp = !!up; },
  traffic(e) {
    const key = `${e.at}-${e.seq}`;
    if (seen.has(key)) return;
    seen.add(key);
    traffic.push(e);
    if (traffic.length > 400) traffic.shift();
    toolStats.observe({ type: 'rpc', ...e });
    observe({ type: 'rpc', ...e });
    if (e.method === 'tools/call' && e.kind === 'request') say(`MCP: Claude called ${e.body?.params?.name}.`);
    renderConsoleIfOpen();
  },
  command(cmd) {
    if (cmd.type === 'status') return { ok: true, state: snapshot() };
    if (cmd.type === 'milestones') {
            const list = ACTIVE_MILESTONES.map((m) => ({ id: m.id, title: m.title, ask: m.ask, done: tracker.isDone(m.id), current: tracker.isUnlocked(m.id), ...(m.reward ? { reward: m.reward } : {}) }));
      return { ok: true, milestones: list, state: snapshot() };
    }
    if (cmd.type === 'objective') { observe({ type: 'objective' }); return { ok: true, state: snapshot() }; }
    if (cmd.type === 'purchases') return { ok: true, purchases: purchaseList(config, state), state: snapshot() };
    if (cmd.type === 'purchase') {
      if (!mcpUnlocked(config, state)) return { ok: false, error: 'locked' };
      const r = purchase(config, state, cmd.item);
      if (!r.ok) return { ok: false, error: r.error, purchases: purchaseList(config, state) };
      audio.purchase();
      queueMilestones(r.milestones);
      if (cmd.item === 'hire') view.setGridSize(gridSizeFor(config, state.workers));
      const item = purchaseList(config, state).items.find((i) => i.id === cmd.item);
      say(cmd.item === 'hire' ? `Your server hired worker #${state.workers}.` : `Your server bought ${config.upgrades[cmd.item].name}.`);
      observe({ type: 'purchase', id: cmd.item });
      return { ok: true, item, purchases: purchaseList(config, state), state: snapshot() };
    }
    if (cmd.type !== 'burn') return { ok: false, error: 'unknown-command' };
    const r = mcpBurn(config, state, cmd.amount);
    if (!r.ok) return { ok: false, error: r.error, max: r.max };
    view.mcpBurned(r.burned, now());
    queueMilestones(r.milestones);
    if (cmd.reason) say(`Your server burned ${fmt(r.burned)} credits for ${state.companyName} on: ${cmd.reason}`);
    observe({ type: 'burn', amount: r.burned });
    return { ok: true, burned: r.burned, state: snapshot() };
  },
});

// ---- Product Milestones and the protocol console -------------------------------------

const open = (id) => $(id).classList.remove('hidden');
const shut = (id) => $(id).classList.add('hidden');
const isOpen = (id) => !$(id).classList.contains('hidden');
function renderMilestonesIfOpen() { if (isOpen('milestones')) renderMilestones($('milestones-list'), tracker.done, mcpUnlocked(config, state)); }
let consoleDirty = false;
function renderConsoleIfOpen() { consoleDirty = isOpen('console'); }
$('open-milestones').addEventListener('click', () => {
  $('open-milestones').classList.remove('fresh');
  $('milestones-intro').textContent = 'Management has suggestions for the product. Each is a lesson in disguise: do it with your own MCP server and the game will notice.';
  renderMilestones($('milestones-list'), tracker.done, mcpUnlocked(config, state));
  open('milestones');
});
$('milestones-close').addEventListener('click', () => shut('milestones'));
$('milestones-help').addEventListener('click', () => {
  const tips = $('milestones-tips');
  tips.hidden = !tips.hidden;
  $('milestones-help').setAttribute('aria-expanded', String(!tips.hidden));
});
function renderTools() {
  const rows = toolStats.rows();
  const box = $('srv-tools');
  box.replaceChildren();
  if (!rows.length) {
    const d = document.createElement('div');
    d.className = 'empty';
    d.textContent = 'No tools seen yet. They appear once Claude Code connects and asks for tools/list.';
    box.appendChild(d);
    return;
  }
  for (const r of rows) {
    const row = document.createElement('div');
    row.className = 'tool';
    const head = document.createElement('div');
    head.className = 'tool-head';
    const name = document.createElement('b');
    name.textContent = r.name;
    const n = document.createElement('span');
    n.textContent = `${r.ok} ok`;
    head.append(name, n);
    const desc = document.createElement('div');
    desc.className = 'tool-desc';
    desc.textContent = r.description || '(no description)';
    row.append(head, desc);
    box.appendChild(row);
  }
}
const showHeaders = () => $('show-headers').checked;
$('show-headers').checked = localStorage.getItem('show-headers') === '1';
$('show-headers').addEventListener('change', () => { localStorage.setItem('show-headers', showHeaders() ? '1' : '0'); renderConsole($('console-list'), traffic, 150, showHeaders()); });
const mcpUrl = `http://localhost:${config.mcp.port}/mcp`;
const addCommand = `claude mcp add --transport http ai-credit-clicker ${mcpUrl}`;
function openServerWindow() {
  $('srv-cmd').textContent = addCommand;
  $('srv-url').textContent = mcpUrl;
  $('srv-status').textContent = !mcpUnlocked(config, state)
    ? `Not funded yet: close ${phaseInfo(config, config.unlocks.mcp).name} first. You can still add it now.`
    : !bridgeUp ? 'The game server is not running (npm start).'
    : upstreamUp ? 'Your server is answering. Run /mcp in Claude Code to check the connection.'
    : `Your MCP server isn't answering at ${config.mcp.upstream}. Start it (docs/mcp-server.md).`;
  renderTools();
  renderConsole($('console-list'), traffic, 150, showHeaders());
  open('console');
}
$('open-console').addEventListener('click', openServerWindow);
view.onRackClick = openServerWindow;
for (const [btn, el] of [['copy-cmd', 'srv-cmd'], ['copy-url', 'srv-url']]) {
  $(btn).addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($(el).textContent); $(btn).textContent = 'Copied'; }
    catch { window.getSelection().selectAllChildren($(el)); $(btn).textContent = 'Press Ctrl+C'; }
    setTimeout(() => { $(btn).textContent = 'Copy'; }, 1500);
  });
}
$('console-close').addEventListener('click', () => shut('console'));
for (const id of ['milestones', 'console']) $(id).addEventListener('click', (e) => { if (e.target === $(id)) shut(id); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { shut('milestones'); shut('console'); } });
setInterval(() => { if (consoleDirty) { consoleDirty = false; renderTools(); renderConsole($('console-list'), traffic, 150, showHeaders()); } }, 400);

// ---- loop --------------------------------------------------------------------

const now = () => performance.now() / 1000;
let last = now();
let lastSave = last;

function frame() {
  const t = now();
  const dt = Math.min(t - last, 1); // don't jump ahead after a background tab
  queueMilestones(tick(config, state, dt));
  view.workerPops(state.workers, t, last, compact(workerRate(config, state)));
  view.draw(state.workers, t, dt, replacedShare(config, state));
  last = t;
  if (t - lastSave > config.autosaveSeconds) {
    localStorage.setItem(SAVE_KEY, serialize(state));
    lastSave = t;
  }
  renderHud(dt);
  requestAnimationFrame(frame);
}

const smoothTotal = smoother();
const smoothBudget = smoother();

function renderHud(dt) {
  const s = state;
  const phase = phaseInfo(config, s.phase);
  audio.setMusicAllowed(featureUnlocked(config, s, 'music'));
  const shownTotal = smoothTotal(s.totalSpend, dt);
  const shownBudget = smoothBudget(s.budget, dt);
  $('total').textContent = `$${fmt(shownTotal)}`;
  $('click-value').textContent = `Each click burns ${compact(clickValue(config, s))} credit${clickValue(config, s) === 1 ? '' : 's'}.`;
  $('rate').textContent = compact(burnRate(config, s));
  $('worker-rate').textContent = `${compact(workerRate(config, s))}/s`;
  $('budget-title').textContent = budgetTitle(config, s);
  $('phase-name').textContent = phase.name;
  const stage = Math.min(s.phase, 3); // how fancy the office and panels look
  if (document.body.dataset.stage !== String(stage)) document.body.dataset.stage = stage;
  view.tier = stage;

  const meter = $('meter');
  const left = Math.max(0, s.budget) / phase.budget;
  $('meter-fill').style.width = `${(s.budget < 0 ? 1 : left) * 100}%`;
  meter.classList.toggle('over', s.budget < 0);
  meter.classList.toggle('low', s.budget >= 0 && left < 0.25);
  $('meter-text').textContent = shownBudget < 0
    ? `OVER BUDGET BY ${fmt(-shownBudget)}`
    : `${fmt(shownBudget)} / ${fmt(phase.budget)} left`;
  $('budget-note').textContent = s.budget < 0
    ? 'Still burning. Pitch the next round whenever you like.'
    : s.phase === 0 ? 'Management wants it all used.' : 'Investors want it all used.';

  $('workers').textContent = fmt(s.workers);
  document.querySelector('.hint').textContent = s.workers === 0
    ? 'An empty office. Burn some credits, then hire your first worker.'
    : 'Drag to pan · scroll to zoom';
  const size = gridSizeFor(config, s.workers);
  $('grid').textContent = `${size}×${size}`;
  const cost = nextHireCost(config, s);
  const ready = canHire(config, s);
  $('hire').disabled = !ready;
  const have = config.hireMode === 'budget' ? s.budget : s.usage;
  $('hire-sub').textContent = ready
    ? `Ready! Costs ${fmt(cost)} credits of usage`
    : config.hireMode === 'budget'
      ? `Needs ${fmt(cost)} budget left`
      : `Burn ${fmt(Math.ceil(cost - have))} more credits (${fmt(cost)})`;
  $('hire-progress').style.width = `${hireProgress(config, s) * 100}%`;

  // Parts of the game appear as funding rounds close.
  const anyUpgrade = UPGRADE_IDS.some((id) => upgradeVisible(config, s, id));
  $('sec-upgrades').hidden = !anyUpgrade;
  $('open-milestones').hidden = !featureUnlocked(config, s, 'milestones');
  $('sec-mcp').hidden = !featureUnlocked(config, s, 'mcp');
  if (anyUpgrade) renderUpgrades();

  const unlocked = mcpUnlocked(config, s);
  view.rackOnline = unlocked ? bridgeUp : null;
  $('mcp-status').textContent = !unlocked ? 'Locked' : bridgeUp ? 'Online' : 'Offline';
  $('mcp-upstream').textContent = !unlocked ? '-' : upstreamUp ? 'Online' : 'Offline';
  $('mcp-calls').textContent = fmt(s.mcpCalls);
  $('console-count').textContent = `${fmt(traffic.length)} messages`;
  $('milestones-count').textContent = `${tracker.done.filter((id) => ACTIVE_MILESTONES.some((m) => m.id === id)).length} of ${ACTIVE_MILESTONES.length} done`;
  $('mcp-help').textContent = !unlocked
    ? `Closing ${phaseInfo(config, config.unlocks.mcp).name} funds the MCP server. You write it.`
    : !bridgeUp
      ? 'The game server is not running. Run "npm start" in the game repo.'
      : !upstreamUp
        ? `Your MCP server isn't answering at ${config.mcp.upstream}. Start it (docs/mcp-server.md).`
        : 'Ask Claude Code to use your tools. Product Milestones lists what management wants.';

  $('unlocked').textContent = phase.unlocks;
  const next = phaseInfo(config, s.phase + 1);
  $('next-title').textContent = `Pitch for ${next.name}`;
  $('next-phase').disabled = !canStartNextPhase(config, s);
  $('next-sub').textContent = canStartNextPhase(config, s)
    ? `Budget used! Raise ${fmt(next.budget)} credits`
    : `Use up the budget first (${fmt(s.budget)} left)`;
}

window.addEventListener('beforeunload', () => localStorage.setItem(SAVE_KEY, serialize(state)));

// Handy for poking at the game from the browser console.
window.game = { config, bridge, view, get state() { return state; } };

requestAnimationFrame(frame);
