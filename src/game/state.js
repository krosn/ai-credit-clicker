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

/** Phase info for phase index `i` (0 = management budget). */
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

/** Side length of the office grid needed to seat `workers` people. */
export function gridSizeFor(cfg, workers) {
  const sizes = [...cfg.gridSizes];
  while (sizes[sizes.length - 1] ** 2 < workers) {
    const n = sizes.length;
    sizes.push(sizes[n - 1] + sizes[n - 2]);
  }
  return sizes.find((s) => s * s >= workers);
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
    totalSpend: 0, // score: only goes up
    phase: 0,
    budget: phaseInfo(cfg, 0).budget, // remaining budget, can go negative
    usage: 0, // credits burned since the last hire, spent on hires in "usage" mode
    workers: cfg.startingWorkers,
    hires: 0,
    clicks: 0,
    mcpCalls: 0, // burn_credits calls received from Claude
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

export function click(cfg, s) {
  s.clicks += 1;
  return burn(cfg, s, cfg.creditsPerClick);
}

/** Whether the MCP server is funded (the player has reached the unlock phase). */
export function mcpUnlocked(cfg, s) {
  return s.phase >= cfg.mcp.unlockPhase;
}

/** A burn_credits call from the MCP server. Returns { ok, burned, milestones }. */
export function mcpBurn(cfg, s) {
  if (!mcpUnlocked(cfg, s)) return { ok: false, burned: 0, milestones: [] };
  s.mcpCalls += 1;
  return { ok: true, burned: cfg.mcp.burnPerCall, milestones: burn(cfg, s, cfg.mcp.burnPerCall) };
}

/** Advance time by `dt` seconds. Returns milestones newly reached. */
export function tick(cfg, s, dt) {
  if (dt <= 0) return [];
  return burn(cfg, s, s.workers * cfg.creditsPerWorkerPerSecond * dt);
}

export function burnRate(cfg, s) {
  return s.workers * cfg.creditsPerWorkerPerSecond;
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

export function serialize(s) {
  return JSON.stringify(s);
}

/** Load a saved game, or return null if the save is missing or from another version. */
export function deserialize(cfg, json) {
  try {
    const data = JSON.parse(json);
    if (!data || data.version !== SAVE_VERSION) return null;
    return { ...createState(cfg), ...data };
  } catch {
    return null;
  }
}
