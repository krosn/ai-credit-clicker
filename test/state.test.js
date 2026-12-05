import { describe, it, expect } from 'vitest';
import { config } from '../src/config.js';
import {
  workerCost, gridSizeFor, seatFor, phaseInfo, createState, click, tick, hire,
  canHire, hireProgress, canStartNextPhase, startNextPhase, serialize, deserialize, burnRate,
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
  it('grows Fibonacci-style when full', () => {
    expect(gridSizeFor(cfg, 1)).toBe(1);
    expect(gridSizeFor(cfg, 2)).toBe(2);
    expect(gridSizeFor(cfg, 4)).toBe(2);
    expect(gridSizeFor(cfg, 5)).toBe(3);
    expect(gridSizeFor(cfg, 10)).toBe(5);
    expect(gridSizeFor(cfg, 26)).toBe(8);
    expect(gridSizeFor(cfg, 65)).toBe(13);
    expect(gridSizeFor(cfg, 170)).toBe(21);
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
  it('starts with no workers and the management budget', () => {
    const s = createState(cfg);
    expect(s.workers).toBe(0);
    expect(s.budget).toBe(1000);
    expect(burnRate(cfg, s)).toBe(0);
    tick(cfg, s, 10);
    expect(s.totalSpend).toBe(0);
  });

  it('burns one credit per click and one per worker per second', () => {
    const s = createState(cfg);
    click(cfg, s);
    expect(s.totalSpend).toBe(1);
    expect(s.budget).toBe(999);
    s.workers = 3;
    tick(cfg, s, 2);
    expect(s.totalSpend).toBe(7);
  });

  it('lets the budget go negative', () => {
    const s = createState(cfg);
    s.workers = 1;
    tick(cfg, s, 1500);
    expect(s.budget).toBe(-500);
    expect(s.totalSpend).toBe(1500);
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
    expect(s.budget).toBe(1000 - 12);
    expect(burnRate(cfg, s)).toBe(1);
  });

  it('can charge the budget instead', () => {
    const bcfg = { ...cfg, hireMode: 'budget' };
    const s = createState(bcfg);
    expect(hire(bcfg, s).ok).toBe(true);
    expect(s.budget).toBe(990);
    expect(s.totalSpend).toBe(10);
  });
});

describe('phases and milestones', () => {
  it('opens the next phase only once the budget is used up', () => {
    const s = createState(cfg);
    expect(startNextPhase(cfg, s)).toBe(false);
    s.workers = 1;
    tick(cfg, s, 1200);
    expect(canStartNextPhase(cfg, s)).toBe(true);
    expect(startNextPhase(cfg, s)).toBe(true);
    expect(s.phase).toBe(1);
    expect(s.budget).toBe(25000);
    expect(s.totalSpend).toBe(1200);
  });

  it('names rounds past the configured list', () => {
    expect(phaseInfo(cfg, 1).name).toBe('Series A');
    expect(phaseInfo(cfg, 5).name).toBe('Series E');
    expect(phaseInfo(cfg, 5).budget).toBe(250_000_000);
  });

  it('fires each shock milestone once', () => {
    const s = createState(cfg);
    s.workers = 1;
    expect(tick(cfg, s, 999)).toEqual([]);
    const reached = click(cfg, s);
    expect(reached.map((m) => m.id)).toEqual(['manager']);
    expect(click(cfg, s)).toEqual([]);
    expect(tick(cfg, s, 300000).map((m) => m.id)).toEqual(['ceo', 'investors']);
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
