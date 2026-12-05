import { describe, it, expect } from 'vitest';
import { createAudio } from '../src/audio.js';

const mem = (init = {}) => ({ d: { ...init }, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } });

describe('audio prefs', () => {
  it('defaults to on at half volume and persists changes', () => {
    const s = mem();
    const a = createAudio(s);
    expect(a.muted).toBe(false);
    expect(a.volume).toBe(0.5);
    a.setMuted(true);
    a.setVolume(2);
    const b = createAudio(s);
    expect(b.muted).toBe(true);
    expect(b.volume).toBe(1);
  });
  it('click before unlock is a safe no-op', () => {
    expect(() => createAudio(mem()).click()).not.toThrow();
  });
});
