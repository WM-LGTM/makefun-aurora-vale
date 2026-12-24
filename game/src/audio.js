// Synthesised sound for Aurora Vale: a slow pentatonic pluck over warm pads,
// plus small effects for pickups, swings, gates and quest banners.
// No audio files — everything is WebAudio oscillators and filtered noise.

let ctx = null;
let master = null;
let muted = false;
let nextNoteAt = 0;
let step = 0;

const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
const MELODY = [4, -1, 5, 4, 2, -1, 3, 4, 1, -1, 2, 3, 4, -1, -1, 2,
                4, -1, 5, 7, 5, 4, 3, -1, 2, 3, 1, -1, 0, -1, -1, -1];
const CHORDS = [[130.81, 196.0, 261.63], [110.0, 164.81, 220.0],
                [87.31, 130.81, 174.61], [98.0, 146.83, 196.0]];

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);
  nextNoteAt = ctx.currentTime + 0.1;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freq, at, dur, type, gain, slideTo) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g); g.connect(master);
  osc.start(at); osc.stop(at + dur + 0.05);
}

function noise(at, dur, gain, filterFreq) {
  if (!ctx) return;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = filterFreq; filter.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(at);
}

// Called every frame; schedules the gentle music loop a little ahead.
export function updateMusic(night) {
  if (!ctx || muted) return;
  while (nextNoteAt < ctx.currentTime + 0.35) {
    const at = Math.max(nextNoteAt, ctx.currentTime);
    const note = MELODY[step % MELODY.length];
    if (note >= 0) tone(SCALE[note] * (night ? 0.5 : 1), at, 1.1, 'triangle', 0.055);
    if (step % 16 === 0) {
      const chord = CHORDS[(step / 16 | 0) % CHORDS.length];
      for (const f of chord) tone(f, at, 7.5, 'sine', 0.028);
    }
    if (step % 8 === 4) tone(SCALE[2] / 2, at, 2.2, 'sine', 0.03);
    step++;
    nextNoteAt += 0.46;
  }
}

export const sfx = {
  coin() { if (ctx) { const t = ctx.currentTime; tone(1318, t, 0.16, 'square', 0.03); tone(1760, t + 0.06, 0.22, 'square', 0.03); } },
  shard() { if (ctx) { const t = ctx.currentTime; [880, 1108, 1318, 1760].forEach((f, i) => tone(f, t + i * 0.09, 0.5, 'sine', 0.06)); } },
  swing() { if (ctx) noise(ctx.currentTime, 0.16, 0.12, 1800); },
  hit() { if (ctx) { const t = ctx.currentTime; noise(t, 0.12, 0.16, 500); tone(180, t, 0.18, 'sawtooth', 0.05, 70); } },
  hurt() { if (ctx) tone(320, ctx.currentTime, 0.25, 'sawtooth', 0.06, 140); },
  talk() { if (ctx) tone(660, ctx.currentTime, 0.09, 'triangle', 0.04); },
  chest() { if (ctx) { const t = ctx.currentTime; [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.08, 0.4, 'triangle', 0.06)); } },
  gate() { if (ctx) { const t = ctx.currentTime; tone(784, t, 0.5, 'sine', 0.07); tone(1175, t + 0.1, 0.6, 'sine', 0.06); noise(t, 0.4, 0.05, 2400); } },
  beacon() { if (ctx) { const t = ctx.currentTime; [392, 523, 659, 784].forEach((f, i) => tone(f, t + i * 0.14, 1.2, 'sine', 0.06)); } },
  quest() { if (ctx) { const t = ctx.currentTime; [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.12, 0.7, 'triangle', 0.07)); } },
  fanfare() { if (ctx) { const t = ctx.currentTime; [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, t + i * 0.16, 0.9, 'triangle', 0.08)); } },
  splash() { if (ctx) noise(ctx.currentTime, 0.2, 0.05, 900); },
};
