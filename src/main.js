import '@fontsource/press-start-2p';
import './style.css';
import { config } from './config.js';
import {
  createState, click, tick, hire, canHire, hireProgress, nextHireCost, burnRate,
  canStartNextPhase, clickValue, startNextPhase, workerRate, replacedShare, UPGRADE_IDS, upgradeInfo, canBuyUpgrade, buyUpgrade, mcpBurn, mcpUnlocked, phaseInfo, gridSizeFor, serialize, deserialize,
} from './game/state.js';
import { OfficeView } from './render/office.js';
import { portraitSprite } from './render/sprites.js';
import { connectBridge } from './bridge.js';
import { fmt, compact } from './format.js';

const SAVE_KEY = 'ai-credit-clicker-save';
const $ = (id) => document.getElementById(id);

let state = deserialize(config, localStorage.getItem(SAVE_KEY) ?? '') ?? createState(config);

const view = new OfficeView($('office'));

// ---- the click-to-burn monitor -----------------------------------------------

let hitTimer = 0;
$('burn').addEventListener('click', (e) => {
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
    queueModal(m);
    say(`${m.title} reacted to your ${fmt(m.totalSpend)} credit bill.`);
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
say(state.totalSpend > 0 ? 'Welcome back. The meter kept its place.' : 'Management: "We bought AI. Please use it."');

// ---- buttons -----------------------------------------------------------------

$('hire').addEventListener('click', () => {
  const cost = nextHireCost(config, state);
  const before = gridSizeFor(config, state.workers);
  const { ok, milestones } = hire(config, state);
  if (!ok) return;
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
    text: `Investors hand you a fresh budget of ${fmt(p.budget)} credits and expect every one of them burned. Unlocks: ${p.unlocks}.`,
  });
  say(`${p.name}: ${fmt(p.budget)} credits to burn.`);
  bridge.pushState(); // tell the MCP server right away, so it unlocks now
});

// ---- upgrades ------------------------------------------------------------------

const upgradeButtons = {};
for (const id of UPGRADE_IDS) {
  const b = document.createElement('button');
  b.className = 'btn upgrade';
  b.innerHTML = '<span class="btn-title"></span><span class="btn-sub"></span><span class="btn-sub effect"></span><span class="progress"><span></span></span>';
  b.addEventListener('click', () => {
    if (!buyUpgrade(config, state, id)) return;
    const u = config.upgrades[id];
    const { level, max } = upgradeInfo(config, state, id);
    say(id === 'asdlc' ? `${u.name}: now L${level + 1}. ${compact(workerRate(config, state))} credits/s per worker.` : `${u.name} ${level}/${max}. ${compact(workerRate(config, state))} credits/s per worker.`);
  });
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
    const { level, max, cost } = upgradeInfo(config, state, id);
    const u = config.upgrades[id];
    const maxed = cost === null;
    b.disabled = !canBuyUpgrade(config, state, id);
    b.querySelector('.btn-title').textContent = id === 'asdlc' ? `${u.name} L${level + 1}/${max + 1}` : max === 1 ? u.name : `${u.name} ${level}/${max}`;
    b.querySelector('.btn-sub').textContent = maxed ? (max === 1 ? 'Enabled' : 'Maxed out') : `${compact(cost)} usage`;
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
  view.gridSize = 0;
  view.setGridSize(1, true);
  disarmReset();
  closeSettings();
  say('Fresh start. The budget is untouched.');
});

// ---- MCP bridge ----------------------------------------------------------------
// The local MCP server (server/) sends commands here; the game stays in charge
// of its own state. See docs/mcp-server.md.

let bridgeUp = false;
const snapshot = () => ({
  phase: state.phase,
  phaseName: phaseInfo(config, state.phase).name,
  budget: state.budget,
  totalSpend: state.totalSpend,
  workers: state.workers,
  mcpCalls: state.mcpCalls,
});

const bridge = connectBridge({
  snapshot,
  status(up) { bridgeUp = up; },
  traffic(e) {
    // Hook for the protocol console (docs/protocol-console.md): every MCP
    // exchange the server sees lands here. For now, keep a log and show tool calls.
    (window.game.traffic ??= []).push(e);
    if (e.tool) say(`MCP: Claude called ${e.tool}.`);
  },
  command(cmd) {
    if (cmd.type === 'status') return { ok: true, state: snapshot() };
    if (cmd.type !== 'burn') return { ok: false, error: 'unknown-command' };
    const r = mcpBurn(config, state);
    if (!r.ok) return { ok: false, error: 'locked' };
    view.mcpBurned(r.burned, now());
    queueMilestones(r.milestones);
    if (cmd.reason) say(`Claude burned ${fmt(r.burned)} credits on: ${cmd.reason}`);
    return { ok: true, burned: r.burned, state: snapshot() };
  },
});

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
  renderHud();
  requestAnimationFrame(frame);
}

function renderHud() {
  const s = state;
  const phase = phaseInfo(config, s.phase);
  $('total').textContent = fmt(s.totalSpend);
  $('click-value').textContent = `Each click burns ${compact(clickValue(config, s))} credit${clickValue(config, s) === 1 ? '' : 's'}.`;
  $('rate').textContent = compact(burnRate(config, s));
  $('worker-rate').textContent = `${compact(workerRate(config, s))}/s`;
  $('phase-name').textContent = phase.name;

  const meter = $('meter');
  const left = Math.max(0, s.budget) / phase.budget;
  $('meter-fill').style.width = `${(s.budget < 0 ? 1 : left) * 100}%`;
  meter.classList.toggle('over', s.budget < 0);
  meter.classList.toggle('low', s.budget >= 0 && left < 0.25);
  $('meter-text').textContent = s.budget < 0
    ? `OVER BUDGET BY ${fmt(-s.budget)}`
    : `${fmt(s.budget)} / ${fmt(phase.budget)} left`;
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

  renderUpgrades();

  const unlocked = mcpUnlocked(config, s);
  view.rackOnline = unlocked ? bridgeUp : null;
  $('mcp-status').textContent = !unlocked ? 'Locked' : bridgeUp ? 'Server online' : 'Server offline';
  $('mcp-calls').textContent = fmt(s.mcpCalls);
  $('mcp-help').textContent = !unlocked
    ? `Closing ${phaseInfo(config, config.mcp.unlockPhase).name} funds the MCP server.`
    : bridgeUp
      ? 'Ask Claude Code to burn credits. See docs/mcp-server.md if it can\'t find the server.'
      : 'Run "npm run server" and add it to Claude Code (docs/mcp-server.md).';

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
window.game = { config, bridge, get state() { return state; } };

requestAnimationFrame(frame);
