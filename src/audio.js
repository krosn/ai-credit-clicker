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
  let prefs = { music: { muted: false, volume: 0.5 }, sfx: { muted: false, volume: 0.5 }, style: 'fwoosh' };
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? '{}');
    // an older save had one shared muted/volume pair
    if ('muted' in saved || 'volume' in saved) {
      const old = { muted: !!saved.muted, volume: saved.volume ?? 0.5 };
      saved.music = { ...old }; saved.sfx = { ...old };
    }
    for (const ch of ['music', 'sfx']) prefs[ch] = { ...prefs[ch], ...saved[ch] };
    if (['fwoosh', 'hum', 'crackle'].includes(saved.style)) prefs.style = saved.style;
  } catch { /* use defaults */ }
  let ctx = null;
  let master = null; // music bus
  let sfxBus = null;
  let musicTimer = 0;
  let musicAllowed = false; // the game opens the music with a funding round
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
    if (musicTimer || !ctx || !musicAllowed) return;
    nextTime = ctx.currentTime + 0.05;
    schedule();
    musicTimer = setInterval(schedule, 100);
  }

  /** Whether the game has unlocked the music. Safe to call every frame. */
  function setMusicAllowed(on) {
    on = !!on;
    if (on === musicAllowed) return;
    musicAllowed = on;
    if (on) startMusic();
    else if (musicTimer) { clearInterval(musicTimer); musicTimer = 0; }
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

  let noise = null;
  function noiseBuffer() {
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noise;
  }

  /** Filtered noise burst whose band sweeps up then fades: a quick whoosh of flame. */
  function fwoosh(t) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.9;
    const base = 350 + Math.random() * 120;
    f.frequency.setValueAtTime(base, t);
    f.frequency.exponentialRampToValueAtTime(base * 4, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    src.connect(f).connect(g).connect(sfxBus);
    src.start(t);
    src.stop(t + 0.22);
  }

  /** Low electric hum with a little buzz, like a server rack straining. */
  function hum(t) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    lp.connect(g).connect(sfxBus);
    const base = 100 + Math.random() * 12;
    for (const [mult, type] of [[1, 'sawtooth'], [2.01, 'square']]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(base * mult, t);
      o.frequency.linearRampToValueAtTime(base * mult * 1.15, t + 0.25);
      o.connect(lp);
      o.start(t);
      o.stop(t + 0.27);
    }
  }

  /** Quick ember crackle: a few tiny noise ticks over a soft whoosh. */
  function crackle(t) {
    fwoosh(t);
    for (let i = 0; i < 3; i++) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer();
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2500;
      const g = ctx.createGain();
      const at = t + 0.02 + Math.random() * 0.14;
      g.gain.setValueAtTime(0.25, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.02);
      src.connect(hp).connect(g).connect(sfxBus);
      src.start(at);
      src.stop(at + 0.03);
    }
  }

  const STYLES = { fwoosh, hum, crackle };
  const styleNames = Object.keys(STYLES);

  /** Click sound in the chosen style; slightly randomized so rapid clicks don't drone. */
  function click() {
    if (!ctx || level('sfx') === 0) return;
    STYLES[prefs.style](ctx.currentTime);
  }

  /** The original bright pop, now the reward sound for buying an upgrade or hire. */
  function purchase() {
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

  /** Play the current style once, e.g. when the player picks it in Settings. */
  function preview() { unlock(); click(); }

  function apply() {
    if (!ctx) return;
    master.gain.setTargetAtTime(level('music') * 0.5, ctx.currentTime, 0.02);
    sfxBus.gain.setTargetAtTime(level('sfx'), ctx.currentTime, 0.02);
  }

  return {
    unlock,
    click,
    preview,
    setMusicAllowed,
    purchase,
    styleNames,
    get style() { return prefs.style; },
    setStyle(n) { if (styleNames.includes(n)) { prefs.style = n; save(); } },
    /** channel is 'music' or 'sfx' */
    muted: (ch) => prefs[ch].muted,
    volume: (ch) => prefs[ch].volume,
    setMuted(ch, m) { prefs[ch].muted = !!m; save(); apply(); },
    setVolume(ch, v) { prefs[ch].volume = Math.min(1, Math.max(0, +v || 0)); save(); apply(); },
  };
}
