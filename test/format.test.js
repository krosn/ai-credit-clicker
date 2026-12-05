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
