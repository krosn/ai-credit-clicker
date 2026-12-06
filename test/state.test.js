import { describe, it, expect } from 'vitest';
import { config } from '../src/config.js';
import {
  workerCost, gridSizeFor, seatFor, phaseInfo, createState, click, tick, hire,
  canHire, hireProgress, canStartNextPhase, startNextPhase, serialize, deserialize, burnRate,
  workerRate, clickValue, buyUpgrade, upgradeInfo, replacedShare, isReplaced,
  mcpBurn, featureUnlocked, purchase, purchaseList,
  setNames, hasNames, fillNames, budgetTitle, cleanName,
} from '../src/game/state.js';

const cfg = config;

describe('cost curve', () => {
  it('follows the listed steps, then multiplies', () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => workerCost(cfg, n))).toEqual([10, 20, 50, 100, 250, 500]);
    expect(workerCost(cfg, 10)).toBe(10000);
    expect(workerCost(cfg, 11)).toBe(25000);
    expect(workerCost(cfg, 12)).toBe(63000); // 62,500 rounded to 2 significant digits
  });

  it('can be retuned from config alone', () => {
    const custom = { ...cfg, workerCost: { steps: [5], thenMultiply: 3, roundTo: 3 } };
    expect([1, 2, 3].map((n) => workerCost(custom, n))).toEqual([5, 15, 45]);
  });
});

describe('office grid', () => {
  it('grows one step per side whenever the square is full', () => {
    const sizes = [0, 1, 2, 3, 4, 5, 9, 10, 16, 17, 25, 26, 64, 65].map((w) => gridSizeFor(cfg, w));
    expect(sizes).toEqual([1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 8, 9]);
  });

  it('gives every worker a unique seat that fits the grid', () => {
    const seen = new Set();
    for (let i = 0; i < 64; i++) {
      const { row, col } = seatFor(i);
      const size = gridSizeFor(cfg, i + 1);
      expect(row).toBeLessThan(size);
      expect(col).toBeLessThan(size);
      seen.add(`${row},${col}`);
    }
    expect(seen.size).toBe(64);
    expect(seatFor(0)).toEqual({ row: 0, col: 0 });
  });
});

describe('burning', () => {
  it('starts with no workers and the AI Program Budget', () => {
    const s = createState(cfg);
    expect(s.workers).toBe(0);
    expect(s.budget).toBe(cfg.phases[0].budget);
    expect(burnRate(cfg, s)).toBe(0);
    tick(cfg, s, 10);
    expect(s.totalSpend).toBe(0);
  });

  it('burns one credit per click and one per worker per second', () => {
    const s = createState(cfg);
    click(cfg, s);
    expect(s.totalSpend).toBe(1);
    expect(s.budget).toBe(cfg.phases[0].budget - 1);
    s.workers = 3;
    tick(cfg, s, 2);
    expect(s.totalSpend).toBe(7);
  });

  it('lets the budget go negative', () => {
    const s = createState(cfg);
    s.workers = 1;
    const budget = cfg.phases[0].budget;
    tick(cfg, s, budget + 500);
    expect(s.budget).toBe(-500);
    expect(s.totalSpend).toBe(budget + 500);
  });
});

describe('hiring', () => {
  it('needs enough usage, and spends it without charging the budget', () => {
    const s = createState(cfg);
    expect(canHire(cfg, s)).toBe(false);
    for (let i = 0; i < 5; i++) click(cfg, s);
    expect(hireProgress(cfg, s)).toBe(0.5);
    expect(hire(cfg, s).ok).toBe(false);
    for (let i = 0; i < 7; i++) click(cfg, s);
    expect(hire(cfg, s).ok).toBe(true);
    expect(s.workers).toBe(1);
    expect(s.usage).toBe(2);
    expect(s.budget).toBe(cfg.phases[0].budget - 12);
    expect(burnRate(cfg, s)).toBe(1);
  });

  it('can charge the budget instead', () => {
    const bcfg = { ...cfg, hireMode: 'budget' };
    const s = createState(bcfg);
    expect(hire(bcfg, s).ok).toBe(true);
    expect(s.budget).toBe(cfg.phases[0].budget - 10);
    expect(s.totalSpend).toBe(10);
  });
});

describe('phases and milestones', () => {
  it('opens the next phase only once the budget is used up', () => {
    const s = createState(cfg);
    expect(startNextPhase(cfg, s)).toBe(false);
    s.workers = 1;
    const first = cfg.phases[0].budget;
    tick(cfg, s, first + 200);
    expect(canStartNextPhase(cfg, s)).toBe(true);
    expect(startNextPhase(cfg, s)).toBe(true);
    expect(s.phase).toBe(1);
    expect(s.budget).toBe(cfg.phases[1].budget);
    expect(s.totalSpend).toBe(first + 200);
  });

  it('names rounds past the configured list', () => {
    expect(phaseInfo(cfg, 1).name).toBe('Series A');
    expect(phaseInfo(cfg, 5).name).toBe('Series E');
    expect(phaseInfo(cfg, 5).budget).toBe(cfg.phases[4].budget * cfg.laterPhaseBudgetMultiplier);
  });

  it('fires each shock milestone once', () => {
    const s = createState(cfg);
    s.workers = 1;
    const [manager, ceo, investors] = cfg.milestones;
    expect(tick(cfg, s, manager.totalSpend - 1)).toEqual([]);
    const reached = click(cfg, s);
    expect(reached.map((m) => m.id)).toEqual(['manager']);
    expect(click(cfg, s)).toEqual([]);
    expect(tick(cfg, s, investors.totalSpend).map((m) => m.id)).toEqual([ceo.id, investors.id]);
  });
});

describe('saving', () => {
  it('round-trips and rejects junk', () => {
    const s = createState(cfg);
    click(cfg, s);
    expect(deserialize(cfg, serialize(s))).toEqual(s);
    expect(deserialize(cfg, 'nope')).toBeNull();
    expect(deserialize(cfg, '{"version":999}')).toBeNull();
  });
});

describe('worker upgrades', () => {
  const fresh = () => createState(cfg);

  it('starts at 1/s per worker with ASDLC L1', () => {
    expect(workerRate(cfg, fresh())).toBe(1);
  });

  it('stacks training (+1), frontier (x2), auto-approve (x10) and ASDLC', () => {
    const s = fresh();
    s.upgrades.training = 5; // base 6
    s.upgrades.frontier = 10; // x1024
    s.upgrades.autoApprove = 1; // x10
    s.upgrades.asdlc = 4; // L5, x10000
    expect(workerRate(cfg, s)).toBe(6 * 1024 * 10 * 10000);
    s.workers = 3;
    expect(burnRate(cfg, s)).toBe(3 * 6 * 1024 * 10 * 10000);
  });

  it('applies the same upgrades to clicks', () => {
    const s = fresh();
    expect(clickValue(cfg, s)).toBe(1);
    s.upgrades.training = 1; // base 2
    s.upgrades.frontier = 3; // x8
    expect(clickValue(cfg, s)).toBe(16);
    click(cfg, s);
    expect(s.totalSpend).toBe(16);
  });

  it('tick burns at the upgraded rate', () => {
    const s = fresh();
    s.workers = 2;
    s.upgrades.frontier = 3;
    tick(cfg, s, 1);
    expect(s.totalSpend).toBe(16);
  });

  it('buys with usage, in order, up to the max', () => {
    const s = fresh();
    s.phase = 3; // everything unlocked
    expect(buyUpgrade(cfg, s, 'training')).toBe(false);
    s.usage = 1e12;
    for (let i = 0; i < 5; i++) expect(buyUpgrade(cfg, s, 'training')).toBe(true);
    expect(buyUpgrade(cfg, s, 'training')).toBe(false);
    expect(s.upgrades.training).toBe(5);
    expect(s.usage).toBe(1e12 - cfg.upgrades.training.costs.reduce((a, c) => a + c, 0));
    expect(upgradeInfo(cfg, s, 'training').cost).toBeNull();
    expect(buyUpgrade(cfg, s, 'autoApprove')).toBe(true);
    expect(buyUpgrade(cfg, s, 'autoApprove')).toBe(false);
    for (let i = 0; i < 4; i++) expect(buyUpgrade(cfg, s, 'asdlc')).toBe(true);
    expect(buyUpgrade(cfg, s, 'asdlc')).toBe(false);
  });

  it('replaces 0, 0, 10%, 20%, 33% of cubicles at L1 to L5, nested', () => {
    const s = fresh();
    const count = (n) => Array.from({ length: 1000 }, (_, i) => i).filter((i) => isReplaced(i, n)).length;
    const shares = [0, 1, 2, 3, 4].map((l) => { s.upgrades.asdlc = l; return replacedShare(cfg, s); });
    expect(shares).toEqual([0, 0, 0.1, 0.2, 0.33]);
    expect(count(0.1)).toBeGreaterThan(90);
    expect(count(0.1)).toBeLessThan(110);
    expect(count(0.33)).toBeGreaterThan(320);
    expect(count(0.33)).toBeLessThan(340);
    for (let i = 0; i < 200; i++) if (isReplaced(i, 0.1)) expect(isReplaced(i, 0.2)).toBe(true);
  });

  it('loads old saves without upgrades', () => {
    const old = JSON.stringify({ ...fresh(), upgrades: undefined, totalSpend: 5 });
    const s = deserialize(cfg, old);
    expect(s.totalSpend).toBe(5);
    expect(s.upgrades.asdlc).toBe(0);
  });
});

describe('game API burns', () => {
  it('ignore the upgrade multiplier (clicks and workers keep it)', () => {
    const s = createState(cfg);
    s.phase = cfg.unlocks.mcp;
    s.upgrades.training = 1; // base 2
    s.upgrades.frontier = 3; // x8
    expect(mcpBurn(cfg, s, 100)).toMatchObject({ ok: true, burned: 100 });
    expect(s.totalSpend).toBe(100);
  });

  it('refuse while locked and burn once Series A is reached', () => {
    const s = createState(cfg);
    expect(mcpBurn(cfg, s, 100)).toMatchObject({ ok: false, error: 'locked' });
    expect(s.totalSpend).toBe(0);
    s.phase = cfg.unlocks.mcp;
    const r = mcpBurn(cfg, s, 100);
    expect(r).toMatchObject({ ok: true, burned: 100 });
    expect(s.totalSpend).toBe(100);
    expect(s.mcpCalls).toBe(1);
  });

  it('cap and validate the amount', () => {
    const s = createState(cfg);
    s.phase = cfg.unlocks.mcp;
    for (const a of [0, -1, 2.5, NaN, cfg.mcp.maxBurnPerCall + 1]) expect(mcpBurn(cfg, s, a).error).toBe('bad-amount');
    expect(mcpBurn(cfg, s, cfg.mcp.maxBurnPerCall).ok).toBe(true);
  });

  it('keep saved Product Milestones across a save and load', () => {
    const s = createState(cfg);
    s.productMilestones = ['handshake'];
    expect(deserialize(cfg, serialize(s)).productMilestones).toEqual(['handshake']);
  });
});

describe('funding round unlocks', () => {
  it('opens each part of the game at its configured round', () => {
    const s = createState(cfg);
    expect(['milestones', 'mcp', 'training', 'frontier', 'autoApprove', 'asdlc'].filter((f) => featureUnlocked(cfg, s, f))).toEqual([]);
    s.phase = 1;
    expect(['milestones', 'mcp', 'training'].every((f) => featureUnlocked(cfg, s, f))).toBe(true);
    expect(featureUnlocked(cfg, s, 'frontier')).toBe(false);
    s.phase = 3;
    expect(featureUnlocked(cfg, s, 'asdlc')).toBe(true);
  });

  it('refuses purchases of locked upgrades', () => {
    const s = createState(cfg);
    s.usage = 1e12;
    expect(buyUpgrade(cfg, s, 'frontier')).toBe(false);
    expect(purchase(cfg, s, 'frontier').error).toBe('locked');
    expect(purchaseList(cfg, s).items.map((i) => i.id)).toEqual(['hire', 'training']);
  });

  it('opens only the first two AI Training levels before Series A', () => {
    const s = createState(cfg);
    s.usage = 1e12;
    expect(buyUpgrade(cfg, s, 'training')).toBe(true);
    expect(buyUpgrade(cfg, s, 'training')).toBe(true);
    expect(buyUpgrade(cfg, s, 'training')).toBe(false);
    expect(purchase(cfg, s, 'training').error).toBe('locked');
    s.phase = 1;
    expect(buyUpgrade(cfg, s, 'training')).toBe(true);
    expect(s.upgrades.training).toBe(3);
  });
});

describe('player and company names', () => {
  it('start empty, so the game asks', () => {
    const s = createState(cfg);
    expect(hasNames(s)).toBe(false);
    expect(s.playerName).toBe('');
  });

  it('are cleaned, capped, and default when blank', () => {
    const s = createState(cfg);
    setNames(cfg, s, '  Kevin   K ', 'x'.repeat(60));
    expect(s.playerName).toBe('Kevin K');
    expect(s.companyName).toHaveLength(cfg.maxNameLength);
    setNames(cfg, s, '', '   ');
    expect(s.playerName).toBe(cfg.defaultNames.player);
    expect(s.companyName).toBe(cfg.defaultNames.company);
    expect(hasNames(s)).toBe(true);
    expect(cleanName(cfg, null)).toBe('');
  });

  it('survive a save and load, and old saves load without them', () => {
    const s = createState(cfg);
    setNames(cfg, s, 'Kevin', 'Acme');
    const back = deserialize(cfg, serialize(s));
    expect([back.playerName, back.companyName]).toEqual(['Kevin', 'Acme']);
    const { playerName, companyName, ...old } = s;
    expect(hasNames(deserialize(cfg, JSON.stringify(old)))).toBe(false);
  });

  it('fill texts and title the budget', () => {
    const s = createState(cfg);
    setNames(cfg, s, 'Kevin', 'Acme');
    expect(fillNames(cfg, s, '{player} at {company}, {player}!')).toBe('Kevin at Acme, Kevin!');
    expect(budgetTitle(cfg, s)).toBe("Acme's AI Program Budget");
    expect(phaseInfo(cfg, 0).name).toBe('Pre-investment');
  });

  it('are used by the shock milestones', () => {
    const texts = cfg.milestones.map((m) => m.text).join(' ');
    expect(texts).toContain('{player}');
    expect(texts).toContain('{company}');
  });
});
