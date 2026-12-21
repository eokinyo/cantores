// Polyphonic Web Audio piano synth: additive partials, hammered attack, decaying low pass, light room.
import { midiToFreq } from './notes.js';

let ctx = null;
let master = null;
const voices = new Map();
const PARTIALS = [1, 0.5, 0.28, 0.16, 0.09]; // fundamental + 2nd to 5th overtones
const INHARM = 0.0004;

function makeRoom(c) {
  const len = Math.floor(c.sampleRate * 1.2);
  const ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  const conv = c.createConvolver();
  conv.buffer = ir;
  return conv;
}

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.55;
  const dry = ctx.createGain(); dry.gain.value = 0.85;
  const wet = ctx.createGain(); wet.gain.value = 0.18;
  const room = makeRoom(ctx);
  master.connect(dry).connect(ctx.destination);
  master.connect(room).connect(wet).connect(ctx.destination);
  return ctx;
}

export function noteOn(midi, velocity = 90) {
  if (!initAudio()) return;
  noteOff(midi, 0.03);
  const t = ctx.currentTime;
  const v = Math.max(0.05, Math.min(1, velocity / 127));
  const f0 = midiToFreq(midi);
  const out = ctx.createGain();
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(Math.min(12000, f0 * (4 + 10 * v)), t);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(f0 * 1.5, 300), t + 1.6);
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.32 * v, t + 0.005); // 5 ms hammer
  out.gain.exponentialRampToValueAtTime(0.12 * v, t + 0.35);
  out.gain.exponentialRampToValueAtTime(0.0008, t + 4.5);
  const oscs = PARTIALS.map((amp, i) => {
    const n = i + 1;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f0 * n * Math.sqrt(1 + INHARM * n * n);
    const g = ctx.createGain();
    g.gain.value = amp;
    o.connect(g).connect(lpf);
    o.start(t);
    o.stop(t + 5);
    return o;
  });
  lpf.connect(out).connect(master);
  voices.set(midi, { out, oscs });
}

export function noteOff(midi, release = 0.25) {
  const v = voices.get(midi);
  if (!v || !ctx) return;
  voices.delete(midi);
  const t = ctx.currentTime;
  v.out.gain.cancelScheduledValues(t);
  v.out.gain.setValueAtTime(Math.max(v.out.gain.value, 0.0001), t);
  v.out.gain.exponentialRampToValueAtTime(0.0001, t + release);
  v.oscs.forEach((o) => { try { o.stop(t + release + 0.05); } catch { /* already stopped */ } });
}

export function playNote(midi, durationSec = 0.5, velocity = 80) {
  noteOn(midi, velocity);
  setTimeout(() => noteOff(midi), Math.max(50, durationSec * 1000));
}

export function stopAll() { [...voices.keys()].forEach((m) => noteOff(m, 0.08)); }
