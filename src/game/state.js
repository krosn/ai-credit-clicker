// Pure game logic: no DOM, no canvas. Everything here is easy to unit test.

const SAVE_VERSION = 1;

/** Price of hire number `n` (1-based, not counting starting workers). */
export function workerCost(cfg, n) {
  const { steps, thenMultiply, roundTo } = cfg.workerCost;
  if (n <= steps.length) return steps[n - 1];
  let price = steps[steps.length - 1];
  for (let i = steps.length; i < n; i++) price = roundSignificant(price * thenMultiply, roundTo);
  return price;
}

function roundSignificant(x, digits) {
  if (x === 0) return 0;
  const magnitude = Math.pow(10, Math.floor(Math.log10(Math.abs(x))) - digits + 1);
  return Math.round(x / magnitude) * magnitude;
}

/** Phase info for phase index `i` (0 = Pre-investment). */
export function phaseInfo(cfg, i) {
  if (i < cfg.phases.length) return cfg.phases[i];
  const last = cfg.phases[cfg.phases.length - 1];
  const extra = i - cfg.phases.length + 1;
  // Series letters continue after the last listed round.
  const lastLetter = last.name.match(/Series ([A-Z])$/)?.[1] ?? 'D';
  const letter = String.fromCharCode(lastLetter.charCodeAt(0) + extra);
  return {
    name: `Series ${letter}`,
    budget: last.budget * Math.pow(cfg.laterPhaseBudgetMultiplier, extra),
    unlocks: 'Even bigger budgets',
  };
}

/**
 * Side length of the office grid needed to seat `workers` people. It grows one
 * step per side whenever the square is full and you hire one more: 1x1, 2x2, 3x3, 4x4, ...
 */
export function gridSizeFor(cfg, workers) {
  return Math.max(1, Math.ceil(Math.sqrt(workers)));
}

/**
 * Cell (row, col) for worker `i`. Seats fill in square shells from the top-left
 * corner, so a worker never moves when the grid grows.
 */
export function seatFor(i) {
  const k = Math.floor(Math.sqrt(i)); // shell index: cells with max(row, col) === k
  const j = i - k * k; // position within the shell, 0..2k
  return j <= k ? { row: j, col: k } : { row: k, col: 2 * k - j };
}

export function createState(cfg) {
  return {
    version: SAVE_VERSION,
    playerName: '', // asked for once at the start; '' = not asked yet
    companyName: '',
    totalSpend: 0, // score: only goes up
    phase: 0,
    budget: phaseInfo(cfg, 0).budget, // remaining budget, can go negative
    usage: 0, // credits burned since the last hire, spent on hires in "usage" mode
    workers: cfg.startingWorkers,
    hires: 0,
    clicks: 0,
    mcpCalls: 0, // burns that arrived through the game API from the player's server
    productMilestones: [], // ids of completed Product Milestones
    upgrades: { training: 0, frontier: 0, autoApprove: 0, asdlc: 0 }, // purchases made of each
    milestonesSeen: [],
  };
}

/** Burn `amount` credits. Returns milestones newly reached. */
export function burn(cfg, s, amount) {
  s.totalSpend += amount;
  s.budget -= amount;
  s.usage += amount;
  return checkMilestones(cfg, s);
}

/** Credits one click burns: worker upgrades (training, frontier, ...) apply to clicks too. */
export function clickValue(cfg, s) {
  return cfg.creditsPerClick * (workerRate(cfg, s) / cfg.creditsPerWorkerPerSecond);
}

export function click(cfg, s) {
  s.clicks += 1;
  return burn(cfg, s, clickValue(cfg, s));
}

/** Whether a part of the game (a key of cfg.unlocks) has been unlocked by funding. */
export function featureUnlocked(cfg, s, feature) {
  return s.phase >= (cfg.unlocks[feature] ?? 0);
}

/** Whether the next level of upgrade `id` may be bought: its round is funded, or it is one of the early levels. */
export function upgradeLevelUnlocked(cfg, s, id) {
  return featureUnlocked(cfg, s, id) || s.upgrades[id] < (cfg.earlyUnlockLevels?.[id] ?? 0);
}

/** Whether an upgrade's panel shows at all (fully unlocked, or it has early levels). */
export function upgradeVisible(cfg, s, id) {
  return featureUnlocked(cfg, s, id) || (cfg.earlyUnlockLevels?.[id] ?? 0) > 0;
}

/** Whether the MCP server is funded (the player has reached the unlock phase). */
export function mcpUnlocked(cfg, s) {
  return featureUnlocked(cfg, s, 'mcp');
}

/** Largest amount one API burn may carry: the base limit, raised by finished milestones (`mcp.burnLimitRewards`). */
export function maxBurnPerCall(cfg, s) {
  const done = s.productMilestones ?? [];
  return Math.max(cfg.mcp.maxBurnPerCall, ...Object.entries(cfg.mcp.burnLimitRewards ?? {}).filter(([id]) => done.includes(id)).map(([, max]) => max));
}

/**
 * How long POST /api/burn waits before burning `amount`, in milliseconds. Log-scaled so it
 * grows slowly: about 1 s at 1,000 credits, 2 s at 10,000, 5 s at 100,000, 10 s at a million and above.
 */
export function burnWaitMs(cfg, amount) {
  const { scale, points } = cfg.mcp.burnWait;
  if (!scale || amount <= 0) return 0;
  const [firstAmount, firstSec] = points[0];
  let sec;
  if (amount <= firstAmount) sec = (firstSec * amount) / firstAmount;
  else {
    sec = points[points.length - 1][1];
    for (let i = 1; i < points.length; i++) {
      const [a0, s0] = points[i - 1];
      const [a1, s1] = points[i];
      if (amount <= a1) { sec = s0 + ((s1 - s0) * Math.log(amount / a0)) / Math.log(a1 / a0); break; }
    }
  }
  return Math.round(sec * 1000 * scale);
}

/**
 * A burn requested through the game API (from the player's MCP server).
 * Returns { ok, error?, burned, milestones }. The game is the authority:
 * it refuses while locked and caps what one call can burn.
 */
export function mcpBurn(cfg, s, amount) {
  if (!mcpUnlocked(cfg, s)) return { ok: false, error: 'locked', burned: 0, milestones: [] };
  if (!Number.isInteger(amount) || amount < 1 || amount > maxBurnPerCall(cfg, s)) {
    return { ok: false, error: 'bad-amount', max: maxBurnPerCall(cfg, s), burned: 0, milestones: [] };
  }
  // Unlike clicks and workers, API burns ignore the upgrade multiplier: you burn exactly what you asked for.
  const burned = amount;
  s.mcpCalls += 1;
  return { ok: true, burned, milestones: burn(cfg, s, burned) };
}

/** Advance time by `dt` seconds. Returns milestones newly reached. */
export function tick(cfg, s, dt) {
  if (dt <= 0) return [];
  return burn(cfg, s, burnRate(cfg, s) * dt);
}

/** Credits per second burned by one worker, after upgrades. */
export function workerRate(cfg, s) {
  const u = cfg.upgrades;
  const lv = s.upgrades;
  const base = cfg.creditsPerWorkerPerSecond + lv.training * u.training.addPerLevel;
  const frontier = Math.pow(u.frontier.multiplyPerLevel, lv.frontier);
  const approve = lv.autoApprove > 0 ? u.autoApprove.multiply : 1;
  return base * frontier * approve * u.asdlc.multipliers[lv.asdlc];
}

export function burnRate(cfg, s) {
  return s.workers * workerRate(cfg, s);
}

/** Share of cubicles (0..1) whose human has been replaced by AI. */
export function replacedShare(cfg, s) {
  return cfg.upgrades.asdlc.replacedShare[s.upgrades.asdlc] ?? 0;
}

/**
 * Whether worker `i`'s human is replaced at this `share`. Spread by the golden
 * ratio so replaced seats are scattered, and a seat replaced at 10% stays
 * replaced at 20% and 33%.
 */
export function isReplaced(i, share) {
  return share > 0 && (i * 0.618034) % 1 < share;
}

/** Upgrade ids in display order. */
export const UPGRADE_IDS = ['training', 'frontier', 'autoApprove', 'asdlc'];

/** Where an upgrade stands: level bought, max, next cost (null when maxed). */
export function upgradeInfo(cfg, s, id) {
  const costs = cfg.upgrades[id].costs;
  const level = s.upgrades[id];
  return { level, max: costs.length, cost: level < costs.length ? costs[level] : null };
}

export function canBuyUpgrade(cfg, s, id) {
  if (!upgradeLevelUnlocked(cfg, s, id)) return false;
  const { cost } = upgradeInfo(cfg, s, id);
  return cost !== null && s.usage >= cost;
}

/** Buy the next level of an upgrade, paid from usage. Returns true if bought. */
export function buyUpgrade(cfg, s, id) {
  if (!canBuyUpgrade(cfg, s, id)) return false;
  s.usage -= upgradeInfo(cfg, s, id).cost;
  s.upgrades[id] += 1;
  return true;
}

export function nextHireCost(cfg, s) {
  return workerCost(cfg, s.hires + 1);
}

export function canHire(cfg, s) {
  const cost = nextHireCost(cfg, s);
  return cfg.hireMode === 'budget' ? s.budget >= cost : s.usage >= cost;
}

/** Progress toward the next hire, 0..1. */
export function hireProgress(cfg, s) {
  const cost = nextHireCost(cfg, s);
  const have = cfg.hireMode === 'budget' ? s.budget : s.usage;
  return Math.max(0, Math.min(1, have / cost));
}

/** Hire one worker if allowed. Returns { ok, milestones }. */
export function hire(cfg, s) {
  if (!canHire(cfg, s)) return { ok: false, milestones: [] };
  const cost = nextHireCost(cfg, s);
  let milestones = [];
  if (cfg.hireMode === 'budget') {
    milestones = burn(cfg, s, cost);
    s.usage = 0;
  } else {
    s.usage -= cost;
  }
  s.workers += 1;
  s.hires += 1;
  return { ok: true, milestones };
}

/** Ids the game API accepts for purchases: a hire, and the four upgrades. */
export const PURCHASE_IDS = ['hire', ...UPGRADE_IDS];

const num = (n) => Math.floor(n).toLocaleString('en-US');

function upgradeEffect(cfg, s, id) {
  const u = cfg.upgrades[id];
  if (id === 'training') return `+${u.addPerLevel} credit/s per worker`;
  if (id === 'frontier') return `x${u.multiplyPerLevel} burn rate`;
  if (id === 'autoApprove') return `x${u.multiply} burn rate`;
  const level = s.upgrades[id];
  const share = u.replacedShare[level + 1];
  return `x${num(u.multipliers[level + 1])} burn rate${share ? `, AI replaces ${Math.round(share * 100)}% of staff` : ''}`;
}

/**
 * Everything the player could buy right now, with prices. This is what the game
 * API's GET /api/purchases returns. Purchases are paid from `usage`: credits
 * burned since the last purchase.
 */
export function purchaseList(cfg, s) {
  const hireCost = nextHireCost(cfg, s);
  const items = [{
    id: 'hire', name: 'Hire a worker', effect: `+1 worker, burns ${workerRate(cfg, s)} credit/s`, level: s.hires, max: null,
    cost: hireCost, affordable: canHire(cfg, s),
  }];
  for (const id of UPGRADE_IDS) {
    if (!upgradeVisible(cfg, s, id)) continue;
    const { level, max, cost } = upgradeInfo(cfg, s, id);
    items.push({
      id, name: cfg.upgrades[id].name, effect: cost === null ? 'Maxed out' : upgradeEffect(cfg, s, id),
      level, max, cost, affordable: canBuyUpgrade(cfg, s, id),
    });
  }
  return { usage: s.usage, items };
}

/** Buy one thing by id. Returns { ok, error?, milestones } (error: unknown, locked, maxed, cannot-afford). */
export function purchase(cfg, s, id) {
  if (!PURCHASE_IDS.includes(id)) return { ok: false, error: 'unknown', milestones: [] };
  if (id === 'hire') {
    const r = hire(cfg, s);
    return r.ok ? { ...r, milestones: r.milestones } : { ok: false, error: 'cannot-afford', milestones: [] };
  }
  if (upgradeInfo(cfg, s, id).cost === null) return { ok: false, error: 'maxed', milestones: [] };
  if (!upgradeLevelUnlocked(cfg, s, id)) return { ok: false, error: 'locked', milestones: [] };
  return buyUpgrade(cfg, s, id) ? { ok: true, milestones: [] } : { ok: false, error: 'cannot-afford', milestones: [] };
}

/** The next phase opens once the current budget is used up. */
export function canStartNextPhase(cfg, s) {
  return s.budget <= 0;
}

export function startNextPhase(cfg, s) {
  if (!canStartNextPhase(cfg, s)) return false;
  s.phase += 1;
  s.budget = phaseInfo(cfg, s.phase).budget;
  return true;
}

export function checkMilestones(cfg, s) {
  const reached = [];
  for (const m of cfg.milestones) {
    if (s.totalSpend >= m.totalSpend && !s.milestonesSeen.includes(m.id)) {
      s.milestonesSeen.push(m.id);
      reached.push(m);
    }
  }
  return reached;
}

/** Clean a typed name: trim, collapse spaces, cap the length. */
export function cleanName(cfg, raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, cfg.maxNameLength);
}

/** Set both names. Blank entries fall back to the defaults. */
export function setNames(cfg, s, player, company) {
  s.playerName = cleanName(cfg, player) || cfg.defaultNames.player;
  s.companyName = cleanName(cfg, company) || cfg.defaultNames.company;
}

/** The player has been asked for their names. */
export function hasNames(s) {
  return Boolean(s.playerName && s.companyName);
}

/** Replace {player} and {company} in a text. */
export function fillNames(cfg, s, text) {
  return String(text)
    .replaceAll('{player}', s.playerName || cfg.defaultNames.player)
    .replaceAll('{company}', s.companyName || cfg.defaultNames.company);
}

/** "Acme's AI Program Budget" (the label above the meter). */
export function budgetTitle(cfg, s) {
  return `${s.companyName || cfg.defaultNames.company}'s AI Program Budget`;
}

export function serialize(s) {
  return JSON.stringify(s);
}

/** Load a saved game, or return null if the save is missing or from another version. */
export function deserialize(cfg, json) {
  try {
    const data = JSON.parse(json);
    if (!data || data.version !== SAVE_VERSION) return null;
    const fresh = createState(cfg);
    return { ...fresh, ...data, upgrades: { ...fresh.upgrades, ...data.upgrades } };
  } catch {
    return null;
  }
}
