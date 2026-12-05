import { describe, it, expect } from 'vitest';
import { compact } from '../src/format.js';

describe('compact', () => {
  it('keeps small numbers whole', () => {
    expect(compact(9999)).toBe('9,999');
  });
  it('does not strip trailing zeros from whole parts', () => {
    expect(compact(100_000)).toBe('100K');
    expect(compact(320_000)).toBe('320K');
    expect(compact(250_000_000)).toBe('250M');
  });
  it('trims zeros after the decimal point only', () => {
    expect(compact(10_000)).toBe('10K');
    expect(compact(1_500_000)).toBe('1.5M');
    expect(compact(1_000_000)).toBe('1M');
    expect(compact(32_768)).toBe('32.8K');
  });
  it('switches to exponent form past the largest unit', () => {
    expect(compact(3e21)).toBe('3.00e21');
  });
});

import { fmt, smoother } from '../src/format.js';

describe('fmt', () => {
  it('shows up to four groups in full', () => {
    expect(fmt(999_999)).toBe('999,999');
    expect(fmt(2_500_000_000)).toBe('2,500,000,000');
    expect(fmt(999_999_999_999)).toBe('999,999,999,999');
    expect(fmt(12_345.9)).toBe('12,345');
  });
  it('abbreviates beyond four groups, keeping four', () => {
    expect(fmt(1_234_567_890_123)).toBe('1,234,567,890K');
    expect(fmt(1e15)).toBe('1,000,000,000M');
    expect(fmt(7.5e18)).toBe('7,500,000,000B');
  });
  it('keeps the sign', () => {
    expect(fmt(-1_234_567_890_123)).toBe('-1,234,567,890K');
  });
});

describe('smoother', () => {
  it('starts at the target, then eases toward it and lands exactly', () => {
    const s = smoother(10);
    expect(s(100, 0.016)).toBe(100);
    const mid = s(200, 0.016);
    expect(mid).toBeGreaterThan(100);
    expect(mid).toBeLessThan(200);
    let v = mid;
    for (let i = 0; i < 200; i++) v = s(200, 0.016);
    expect(v).toBe(200);
  });
});
