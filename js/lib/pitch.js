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


export const ONSET_MIN_GAP_MS = 160;
export const ONSET_DIP_RATIO = 0.62;
export const ONSET_RISE_RATIO = 1.45;

/**
 * Re-attack detector for repeated notes. A new onset is an amplitude rise after a dip,
 * while the pitch stays the same. Pure, clock injected.
 */
export function createOnsetDetector({ minGapMs = ONSET_MIN_GAP_MS, dipRatio = ONSET_DIP_RATIO, riseRatio = ONSET_RISE_RATIO } = {}) {
  let peak = 0;
  let valley = Infinity;
  let dipped = false;
  let lastOnset = -Infinity;
  return {
    mark(now, level = 0) {
      peak = level;
      valley = level;
      dipped = false;
      lastOnset = now;
    },
    reset() {
      peak = 0;
      valley = Infinity;
      dipped = false;
    },
    push(level, now) {
      if (!(level > 0)) {
        dipped = true;
        valley = 0;
        return false;
      }
      if (!dipped) {
        if (peak > 0 && level <= peak * dipRatio) {
          dipped = true;
          valley = level;
        } else {
          peak = Math.max(peak, level);
        }
        return false;
      }
      valley = Math.min(valley, level);
      if (valley > 0 && level >= valley * riseRatio && now - lastOnset >= minGapMs) {
        dipped = false;
        peak = level;
        lastOnset = now;
        return true;
      }
      return false;
    },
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
  const stable = createStabilizer(70);
  const onset = createOnsetDetector();
  let heldMidi = null;
  let raf = 0, running = true;
  const tick = () => {
    if (!running) return;
    an.getFloatTimeDomainData(buf);
    const level = rms(buf);
    onLevel(level);
    let midi = null, cents = 0;
    if (level > gate) {
      const r = yin(buf, ctx.sampleRate);
      if (r) ({ midi, cents } = freqToMidi(r.freq));
    }
    const now = performance.now();
    const out = stable(midi, now);
    if (midi == null) {
      heldMidi = null;
      onset.reset();
    } else if (out != null) {
      heldMidi = out;
      onset.mark(now, level);
      onNoteDetected(out, cents);
    } else if (heldMidi != null && midi === heldMidi && onset.push(level, now)) {
      onNoteDetected(heldMidi, cents);
    }
    raf = requestAnimationFrame(tick);
  };
  tick();
  return () => { running = false; cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); ctx.close(); };
}
