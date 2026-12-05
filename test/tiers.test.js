import { describe, it, expect } from 'vitest';
import { clampTier, outsideColor, TIER_COUNT } from '../src/render/tiers.js';

describe('office tiers', () => {
  it('clamps the funding phase to the four looks', () => {
    expect(TIER_COUNT).toBe(4);
    expect([-1, 0, 2, 3, 4, 9].map(clampTier)).toEqual([0, 0, 2, 3, 3, 3]);
  });
  it('has a floor colour for every tier', () => {
    for (let t = 0; t < TIER_COUNT; t++) expect(outsideColor(t)).toMatch(/^#[0-9a-f]{6}$/);
  });
});
