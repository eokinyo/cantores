// Microphone pitch detection (YIN) with an RMS gate and a stability debounce.
export const MIN_HZ = 130.8; // C3
export const MAX_HZ = 784.0; // G5
export const YIN_THRESHOLD = 0.15;

export function rms(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

/** YIN pitch estimate. Returns { freq, confidence } or null. */
export function yin(buf, sampleRate, threshold = YIN_THRESHOLD) {
  const maxTau = Math.min(Math.floor(sampleRate / MIN_HZ) + 2, Math.floor(buf.length / 2));
  const minTau = Math.max(2, Math.floor(sampleRate / MAX_HZ) - 2);
  const W = buf.length - maxTau;
  const d = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; s += x * x; }
    d[tau] = s;
  }
  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= maxTau; tau++) { run += d[tau]; cmnd[tau] = run ? (d[tau] * tau) / run : 1; }
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (cmnd[t] < threshold) {
      while (t + 1 <= maxTau && cmnd[t + 1] < cmnd[t]) t++;
      tau = t; break;
    }
  }
  if (tau < 0) return null;
  // parabolic interpolation
  const a = cmnd[tau - 1] ?? cmnd[tau], b = cmnd[tau], c = cmnd[tau + 1] ?? cmnd[tau];
  const den = a + c - 2 * b;
  const better = den ? tau + (a - c) / (2 * den) : tau;
  const freq = sampleRate / better;
  if (freq < MIN_HZ * 0.97 || freq > MAX_HZ * 1.03) return null;
  return { freq, confidence: 1 - b };
}

export function freqToMidi(freq) {
  const exact = 69 + 12 * Math.log2(freq / 440);
  const midi = Math.round(exact);
  return { midi, cents: Math.round((exact - midi) * 100) };
}

/** Emits a note only after it has been stable for holdMs. Pure, clock injected. */
export function createStabilizer(holdMs = 70) {
  let cand = null, since = 0, emitted = null;
  return (midi, now) => {
    if (midi == null) { cand = null; emitted = null; return null; }
    if (midi !== cand) { cand = midi; since = now; return null; }
    if (now - since >= holdMs && emitted !== midi) { emitted = midi; return midi; }
    return null;
  };
}


export const ONSET_MIN_GAP_MS = 140;
export const ONSET_RISE_DB = 6;
export const ONSET_RISE_RATIO = Math.pow(10, ONSET_RISE_DB / 20);
export const ONSET_WINDOW_MS = 46;
export const ENVELOPE_SAMPLES = 2048;

/** RMS of the newest samples only, so an attack is not averaged away by the long analyser window. */
export function shortRms(buf, window = ENVELOPE_SAMPLES) {
  const start = Math.max(0, buf.length - window);
  let sum = 0;
  for (let i = start; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / (buf.length - start));
}

/**
 * Re-attack detector on a short envelope. An onset is a rise of at least 6 dB
 * within about 50 ms after a dip, and not sooner than the refractory gap.
 */
export function createOnsetDetector({ minGapMs = ONSET_MIN_GAP_MS, riseRatio = ONSET_RISE_RATIO, windowMs = ONSET_WINDOW_MS } = {}) {
  const hist = [];
  let lastOnset = -Infinity;
  let peak = 0;
  return {
    mark(now, level = 0) { lastOnset = now; peak = level; },
    reset() { hist.length = 0; peak = 0; },
    push(level, now) {
      hist.push({ level, now });
      while (hist.length && now - hist[0].now > windowMs + 40) hist.shift();
      if (level > peak) peak = level;
      if (now - lastOnset < minGapMs) return false;
      let min = level;
      let minAt = now;
      for (const h of hist) {
        if (h.now < now && now - h.now <= windowMs && h.level <= min) {
          min = h.level;
          minAt = h.now;
        }
      }
      if (minAt === now) return false;
      const rose = min <= 1e-4 ? level >= 0.01 : level >= min * riseRatio;
      // A beating null climbs slowly and stays well below the note's peak.
      const strong = peak <= 0 || level >= peak * 0.55;
      if (rose && strong) {
        lastOnset = now;
        peak = level;
        return true;
      }
      return false;
    },
  };
}

/** Turns microphone frames into note events, including repeated notes of the same pitch. */
export function createMicTracker({ gate = 0.012 } = {}) {
  const stable = createStabilizer(70);
  const onset = createOnsetDetector();
  let held = null;
  let pendingAt = null;
  return (midi, level, now) => {
    const pitched = level > gate ? midi : null;
    const out = stable(pitched, now);
    if (onset.push(level, now)) pendingAt = now;
    if (pendingAt != null && now - pendingAt > 180) pendingAt = null;
    if (out != null && out !== held) {
      held = out;
      pendingAt = null;
      onset.mark(now, level);
      return out;
    }
    if (held != null && pendingAt != null && pitched === held) {
      pendingAt = null;
      onset.mark(now, level);
      return held;
    }
    return null;
  };
}

/** Start the microphone. Returns a stop() function. */
export async function startMic({ onNoteDetected, onLevel = () => {}, gate = 0.012 } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  const ctx = new AC();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 4096;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  const track = createMicTracker({ gate });
  let raf = 0, running = true;
  const tick = () => {
    if (!running) return;
    an.getFloatTimeDomainData(buf);
    const level = shortRms(buf);
    onLevel(level);
    let midi = null, cents = 0;
    if (rms(buf) > gate) {
      const r = yin(buf, ctx.sampleRate);
      if (r) ({ midi, cents } = freqToMidi(r.freq));
    }
    const note = track(midi, level, performance.now());
    if (note != null) onNoteDetected(note, cents);
    raf = requestAnimationFrame(tick);
  };
  tick();
  return () => { running = false; cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); ctx.close(); };
}
