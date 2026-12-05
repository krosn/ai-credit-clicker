// Chiptune music and click sounds, all synthesized with the Web Audio API
// (no audio files, nothing copyrighted). Audio starts after the first user
// gesture, as browsers require. Mute and volume persist in localStorage.

const KEY = 'ai-credit-clicker-audio';
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// An original 8-bar loop in A minor: [bass note, arpeggio notes] per bar.
const BARS = [
  [45, [69, 72, 76, 72]], // Am
  [41, [65, 69, 72, 69]], // F
  [48, [67, 72, 76, 72]], // C
  [43, [67, 71, 74, 71]], // G
  [45, [69, 72, 76, 81]], // Am
  [41, [65, 69, 72, 77]], // F
  [40, [64, 68, 71, 76]], // E
  [40, [64, 68, 71, 68]], // E
];
const STEP = 0.14; // seconds per sixteenth-ish step

export function createAudio(storage = globalThis.localStorage) {
  let prefs = { music: { muted: false, volume: 0.5 }, sfx: { muted: false, volume: 0.5 } };
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? '{}');
    // an older save had one shared muted/volume pair
    if ('muted' in saved || 'volume' in saved) {
      const old = { muted: !!saved.muted, volume: saved.volume ?? 0.5 };
      saved.music = { ...old }; saved.sfx = { ...old };
    }
    for (const ch of ['music', 'sfx']) prefs[ch] = { ...prefs[ch], ...saved[ch] };
  } catch { /* use defaults */ }
  let ctx = null;
  let master = null; // music bus
  let sfxBus = null;
  let musicTimer = 0;
  let nextTime = 0;
  let step = 0;

  const save = () => { try { storage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ignore */ } };
  const level = (ch) => (prefs[ch].muted ? 0 : prefs[ch].volume);

  function tone(freq, start, dur, type, gain, dest = master) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(dest);
    o.start(start);
    o.stop(start + dur + 0.02);
  }

  function schedule() {
    while (nextTime < ctx.currentTime + 0.4) {
      const bar = BARS[Math.floor(step / 8) % BARS.length];
      const i = step % 8;
      if (i % 4 === 0) tone(midi(bar[0]), nextTime, STEP * 3.5, 'triangle', 0.5);
      tone(midi(bar[1][i % 4]), nextTime, STEP * 0.9, 'square', 0.07);
      nextTime += STEP;
      step++;
    }
  }

  function startMusic() {
    if (musicTimer || !ctx) return;
    nextTime = ctx.currentTime + 0.05;
    schedule();
    musicTimer = setInterval(schedule, 100);
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  function unlock() {
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = level('music') * 0.5;
      master.connect(ctx.destination);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = level('sfx');
      sfxBus.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    startMusic();
  }

  /** Short blip. Pitch wobbles a little so rapid clicking isn't monotone. */
  function click() {
    if (!ctx || level('sfx') === 0) return;
    const t = ctx.currentTime;
    const f = 520 + Math.random() * 120;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 2, t + 0.06);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(sfxBus);
    o.start(t);
    o.stop(t + 0.1);
  }

  function apply() {
    if (!ctx) return;
    master.gain.setTargetAtTime(level('music') * 0.5, ctx.currentTime, 0.02);
    sfxBus.gain.setTargetAtTime(level('sfx'), ctx.currentTime, 0.02);
  }

  return {
    unlock,
    click,
    /** channel is 'music' or 'sfx' */
    muted: (ch) => prefs[ch].muted,
    volume: (ch) => prefs[ch].volume,
    setMuted(ch, m) { prefs[ch].muted = !!m; save(); apply(); },
    setVolume(ch, v) { prefs[ch].volume = Math.min(1, Math.max(0, +v || 0)); save(); apply(); },
  };
}
