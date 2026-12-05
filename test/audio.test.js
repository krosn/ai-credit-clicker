import { describe, it, expect } from 'vitest';
import { createAudio } from '../src/audio.js';

const mem = (init = {}) => ({ d: { ...init }, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } });

describe('audio prefs', () => {
  it('defaults to on at half volume per channel and persists changes', () => {
    const s = mem();
    const a = createAudio(s);
    expect(a.muted('music')).toBe(false);
    expect(a.volume('sfx')).toBe(0.5);
    a.setMuted('music', true);
    a.setVolume('sfx', 2);
    const b = createAudio(s);
    expect(b.muted('music')).toBe(true);
    expect(b.muted('sfx')).toBe(false);
    expect(b.volume('sfx')).toBe(1);
    expect(b.volume('music')).toBe(0.5);
  });
  it('migrates the old single setting to both channels', () => {
    const a = createAudio(mem({ 'ai-credit-clicker-audio': '{"muted":true,"volume":0.2}' }));
    expect(a.muted('music')).toBe(true);
    expect(a.volume('sfx')).toBe(0.2);
  });
  it('remembers the click sound style and ignores unknown ones', () => {
    const s = mem();
    const a = createAudio(s);
    expect(a.style).toBe('fwoosh');
    a.setStyle('hum');
    a.setStyle('bubble');
    expect(createAudio(s).style).toBe('hum');
  });
  it('music control is a safe no-op before unlock', () => {
    const a = createAudio(mem());
    expect(() => { a.setMusicAllowed(true); a.setMusicAllowed(false); }).not.toThrow();
  });
  it('click before unlock is a safe no-op', () => {
    expect(() => createAudio(mem()).click()).not.toThrow();
  });
});
