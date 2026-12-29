import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGE0_LESSONS, PIECES, BRIDGE_PIECE, PATH, PATH_IDS } from '../js/data/foundations.js';
import { HYMNS } from '../js/data/hymns.js';
import { LESSONS } from '../js/data/lessons.js';
import {
  emptyFoundations, isUnlocked, nextStep, markStep, startingScreen, trackComplete,
  canFinishEarly, pieceRunCompletes, createNoteCheck, statusOf,
} from '../js/lib/foundations.js';
import { renderDiagram, DIAGRAM_NAMES } from '../js/lib/foundationsDiagrams.js';
import { createProgress, memoryStorage } from '../js/lib/progress.js';
import { createOnsetDetector, createMicTracker, shortRms, createStabilizer, yin, freqToMidi, rms } from '../js/lib/pitch.js';
import { parseMidiMessage } from '../js/lib/midi.js';
import { noteToMidi } from '../js/lib/notes.js';
import { Trainer } from '../js/lib/trainer.js';

const WHITE = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
function letterIndex(note) {
  const m = /^([A-G])(\d)$/.exec(note);
  return WHITE.indexOf(m[1]) + Number(m[2]) * 7;
}
function fingerOk(note, finger, hand, position, stretch) {
  if (stretch) return finger === (hand === 'lh' ? 1 : 5);
  const offset = letterIndex(note) - letterIndex(position);
  const expect = hand === 'lh' ? 5 - offset : offset + 1;
  return finger === expect;
}

test('lesson and piece data validate', () => {
  assert.equal(STAGE0_LESSONS.length, 7);
  assert.equal(PIECES.length, 7);
  assert.equal(new Set(PATH_IDS).size, PATH_IDS.length);
  for (const lesson of STAGE0_LESSONS) {
    assert.ok(lesson.id && lesson.title && lesson.idea);
    assert.equal(lesson.minutes, 5);
    assert.ok(DIAGRAM_NAMES.includes(lesson.diagram));
    assert.ok(renderDiagram(lesson.diagram).includes('<svg'));
    assert.ok(lesson.check.type === 'self' || lesson.check.type === 'notes');
  }
  for (const piece of PIECES) {
    assert.equal(piece.publicDomain, true);
    assert.match(piece.source, /^https:\/\/(en\.wikipedia\.org|imslp\.org|hymnary\.org)\//);
    for (const kind of Object.keys(piece.variants)) {
      const v = piece.variants[kind];
      assert.ok(v.phrases.length > 0);
      for (const ph of v.phrases) {
        assert.ok(ph.steps.length > 0);
        for (const s of ph.steps) assert.ok(s.beats > 0);
      }
    }
  }
  assert.equal(HYMNS.length, 7);
  assert.equal(LESSONS.length, 12);
});

test('pieces stay in position or flag a stretch, and the bridge flags shifts', () => {
  for (const piece of PIECES.filter((p) => !p.shared)) {
    for (const kind of Object.keys(piece.variants)) {
      const v = piece.variants[kind];
      for (const ph of v.phrases) {
        assert.equal((ph.shifts || []).length, 0);
        ph.steps.forEach((s) => {
          const note = kind === 'lh' ? s.lh.note : s.rh.note;
          const pos = kind === 'lh' ? 'C3' : 'C4';
          const offset = letterIndex(note) - letterIndex(pos);
          if (s.stretch) {
            assert.equal(note, kind === 'lh' ? 'A3' : 'A4');
          } else {
            assert.ok(offset >= 0 && offset <= 4, piece.id + ' ' + kind + ' ' + note);
          }
        });
      }
    }
  }
  const tw = PIECES.find((p) => p.id === 'twinkle');
  const stretched = tw.variants.rh.phrases.flatMap((ph) => ph.steps).filter((s) => s.stretch);
  assert.equal(stretched.length, 4);
  assert.ok(stretched.every((s) => s.rh.note === 'A4' && s.rh.finger === 5));
  const lhStretch = tw.variants.lh.phrases.flatMap((ph) => ph.steps).filter((s) => s.stretch);
  assert.ok(lhStretch.every((s) => s.lh.note === 'A3' && s.lh.finger === 1));

  let shifts = 0;
  for (const ph of BRIDGE_PIECE.phrases) {
    shifts += (ph.shifts || []).length;
    ph.steps.forEach((s, i) => {
      let pos = 'C4';
      for (const sh of ph.shifts || []) if (sh.step <= i) pos = sh.position;
      const offset = letterIndex(s.rh.note) - letterIndex(pos);
      assert.ok(offset >= 0 && offset <= 4, 'bridge ' + s.rh.note + ' in ' + pos);
      assert.ok(['C4', 'D4'].includes(pos));
    });
  }
  assert.ok(shifts > 0);
});

test('every note has a finger number that matches its position', () => {
  for (const piece of PIECES.filter((p) => !p.shared)) {
    for (const s of piece.variants.rh.phrases.flatMap((ph) => ph.steps)) {
      assert.ok(s.rh.finger >= 1 && s.rh.finger <= 5);
      assert.ok(fingerOk(s.rh.note, s.rh.finger, 'rh', 'C4', s.stretch), piece.id + ' rh ' + s.rh.note);
    }
    for (const s of piece.variants.lh.phrases.flatMap((ph) => ph.steps)) {
      assert.ok(s.lh.finger >= 1 && s.lh.finger <= 5);
      assert.ok(fingerOk(s.lh.note, s.lh.finger, 'lh', 'C3', s.stretch), piece.id + ' lh ' + s.lh.note);
    }
    for (const ph of piece.variants.both.phrases) {
      ph.steps.forEach((s, i) => {
        assert.ok(s.rh && s.rh.finger >= 1 && s.rh.finger <= 5);
        if (i === 0) assert.ok(s.lh && s.lh.finger >= 1 && s.lh.finger <= 5);
      });
    }
  }
  for (const ph of BRIDGE_PIECE.phrases) {
    ph.steps.forEach((s, i) => {
      let pos = 'C4';
      for (const sh of ph.shifts || []) if (sh.step <= i) pos = sh.position;
      assert.ok(fingerOk(s.rh.note, s.rh.finger, 'rh', pos, false), 'bridge finger ' + s.rh.note);
      assert.equal(s.lh, null);
    });
  }
});

test('progress gating, skip ahead and starting screen', () => {
  let f = emptyFoundations();
  assert.equal(startingScreen(f), 'foundations');
  assert.equal(startingScreen(undefined), 'foundations');
  assert.equal(isUnlocked(f, 'f01_bench'), true);
  assert.equal(isUnlocked(f, 'f02_posture'), false);
  assert.equal(nextStep(f).id, 'f01_bench');
  f = markStep(f, 'f01_bench', 'done');
  assert.equal(isUnlocked(f, 'f02_posture'), true);
  f = markStep(f, 'f02_posture', 'skipped');
  assert.equal(statusOf(f, 'f02_posture'), 'skipped');
  assert.equal(isUnlocked(f, 'f03_hand'), true);
  assert.equal(statusOf(f, 'f03_hand'), null);
  // Skip ahead opens a later step without marking earlier ones done.
  assert.equal(statusOf(f, 'bridge_o_sanctissima'), null);
  for (const id of PATH_IDS) f = markStep(f, id, statusOf(f, id) === 'done' ? 'done' : 'skipped');
  assert.equal(canFinishEarly(f), true);
  assert.equal(trackComplete(f), false);
  assert.equal(startingScreen(f), 'foundations');
  f = { steps: { ...f.steps }, finished: true };
  assert.equal(startingScreen(f), 'hymn');
  let all = emptyFoundations();
  for (const id of PATH_IDS) all = markStep(all, id, 'done');
  assert.equal(trackComplete(all), true);
  assert.equal(startingScreen(all), 'hymn');
});

test('a piece completes only after a full intended Wait Mode run', () => {
  assert.equal(pieceRunCompletes({ mode: 'wait', hand: 'rh', intendedHand: 'rh', finished: true, looped: false }), true);
  assert.equal(pieceRunCompletes({ mode: 'listen', hand: 'rh', intendedHand: 'rh', finished: true, looped: false }), false);
  assert.equal(pieceRunCompletes({ mode: 'wait', hand: 'lh', intendedHand: 'rh', finished: true, looped: false }), false);
  assert.equal(pieceRunCompletes({ mode: 'wait', hand: 'rh', intendedHand: 'rh', finished: true, looped: true }), false);
  assert.equal(pieceRunCompletes({ mode: 'wait', hand: 'rh', intendedHand: 'rh', finished: false, looped: false }), false);
});

test('MIDI checks: middle C is 60, and sequences stay in order', () => {
  assert.equal(noteToMidi('C4'), 60);
  const check = createNoteCheck(['C4']);
  assert.equal(check.press(48), 'wrong');
  assert.equal(check.press(72), 'wrong');
  assert.equal(check.press(60), 'done');
  const seq = createNoteCheck(['C4', 'D4', 'E4', 'F4', 'G4']);
  assert.equal(seq.press(62), 'wrong');
  assert.equal(seq.press(60), 'correct');
  assert.equal(seq.press(62), 'correct');
  assert.equal(seq.press(64), 'correct');
  assert.equal(seq.press(65), 'correct');
  assert.equal(seq.press(67), 'done');
  assert.deepEqual(parseMidiMessage([0x90, 60, 0]), { type: 'off', note: 60, velocity: 0 });
  assert.deepEqual(parseMidiMessage([0x80, 60, 0]), { type: 'off', note: 60, velocity: 0 });
  assert.deepEqual(parseMidiMessage([0x90, 60, 80]), { type: 'on', note: 60, velocity: 80 });
  const both = PIECES.find((p) => p.id === 'hot_cross_buns').variants.both;
  const t = new Trainer(both, { mode: 'wait', hand: 'both' });
  assert.equal(t.press(noteToMidi('E4')).result, 'partial');
  assert.equal(t.done, false);
  assert.equal(t.press(noteToMidi('C3')).result, 'correct');
});

test('microphone conversion maps middle C to MIDI 60', () => {
  const sr = 44100;
  const buf = new Float32Array(4096);
  for (let i = 0; i < buf.length; i++) buf[i] = 0.4 * Math.sin(2 * Math.PI * 261.6256 * i / sr);
  const y = yin(buf, sr);
  assert.ok(y);
  assert.equal(freqToMidi(y.freq).midi, 60);
});

function tone(freq, sr, n, amp) {
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) buf[i] = amp * Math.sin(2 * Math.PI * freq * i / sr);
  return buf;
}

test('microphone onset detects repeated C notes from synthetic signals', () => {
  const sr = 44100;
  const frame = 2048;
  const hopMs = 20;
  const onset = createOnsetDetector();
  const stable = createStabilizer(70);
  const events = [];
  let held = null;
  // Three strikes of C4: each attack, a short decay that stays above silence, then the next attack.
  const amps = [];
  const pushEnv = (seq) => { for (const a of seq) amps.push(a); };
  const attack = (n) => Array.from({ length: n }, (_, i) => 0.35 * Math.min(1, (i + 1) / 3));
  const decay = (n, from, to) => Array.from({ length: n }, (_, i) => from + (to - from) * (i / Math.max(1, n - 1)));
  pushEnv(attack(4));
  pushEnv(decay(12, 0.32, 0.22));
  pushEnv(decay(6, 0.20, 0.08));
  pushEnv(attack(4));
  pushEnv(decay(12, 0.32, 0.22));
  pushEnv(decay(6, 0.20, 0.08));
  pushEnv(attack(4));
  pushEnv(decay(10, 0.32, 0.24));

  amps.forEach((amp, k) => {
    const now = k * hopMs;
    const buf = tone(261.6256, sr, frame, amp);
    const level = rms(buf);
    const y = yin(buf, sr);
    const midi = y ? freqToMidi(y.freq).midi : null;
    const out = stable(midi, now);
    if (midi == null) {
      held = null;
      onset.reset();
    } else if (out != null) {
      held = out;
      onset.mark(now, level);
      events.push(out);
    } else if (held != null && midi === held && onset.push(level, now)) {
      events.push(held);
    }
  });
  assert.deepEqual(events, [60, 60, 60]);
});

test('foundations progress persists, exports, imports old backups and resets', () => {
  const storage = memoryStorage();
  const p = createProgress(storage);
  assert.deepEqual(p.foundations(), { steps: {}, finished: false });
  p.setFoundations(markStep(p.foundations(), 'f01_bench', 'done'));
  const again = createProgress(storage);
  assert.equal(statusOf(again.foundations(), 'f01_bench'), 'done');
  const backup = again.exportJson();
  assert.equal(backup.data.foundations.steps.f01_bench, 'done');
  const other = createProgress(memoryStorage());
  const old = { app: 'cantores', data: { completed: [1], days: {} } };
  assert.equal(other.importJson(old).ok, true);
  assert.deepEqual(other.foundations(), { steps: {}, finished: false });
  assert.equal(other.isComplete(1), true);
  const restored = createProgress(memoryStorage());
  assert.equal(restored.importJson(backup).ok, true);
  assert.equal(statusOf(restored.foundations(), 'f01_bench'), 'done');
  restored.reset();
  assert.deepEqual(restored.foundations(), { steps: {}, finished: false });
});

import { readFileSync } from 'node:fs';
import {
  createRunProgress, noteRunEvent, noteRunAdvance, runIsComplete, phraseStartsOf,
  stretchHintText, shiftPromptText, recoverRunAtStart,
} from '../js/lib/foundations.js';
import { getHymn } from '../js/data/hymns.js';

test('a partial run does not complete a piece', () => {
  const piece = PIECES.find((p) => p.id === 'hot_cross_buns').variants.rh;
  const span = phraseStartsOf(piece);
  const run = createRunProgress(span.total);
  // Only the last phrase is played.
  const last = piece.phrases.length - 1;
  piece.phrases[last].steps.forEach((_, step) => {
    noteRunAdvance(run, { mode: 'wait', phraseIndex: last, stepIndex: step, phraseStarts: span.starts });
  });
  assert.equal(runIsComplete(run), false);

  const jumped = createRunProgress(span.total);
  noteRunEvent(jumped, 'jump');
  for (let i = 0; i < span.total; i++) noteRunAdvance(jumped, { mode: 'wait', phraseIndex: 0, stepIndex: i, phraseStarts: span.starts });
  assert.equal(runIsComplete(jumped), false);

  const listened = createRunProgress(span.total);
  noteRunEvent(listened, 'listen');
  assert.equal(runIsComplete(listened), false);

  const full = createRunProgress(span.total);
  piece.phrases.forEach((ph, pi) => ph.steps.forEach((_, step) => {
    noteRunAdvance(full, { mode: 'wait', phraseIndex: pi, stepIndex: step, phraseStarts: span.starts });
  }));
  assert.equal(runIsComplete(full), true);
});

test('Twinkle stretch hint names the left hand thumb', () => {
  assert.match(stretchHintText('lh'), /finger 1/);
  assert.doesNotMatch(stretchHintText('lh'), /finger 5/);
  assert.match(stretchHintText('rh'), /finger 5/);
});

test('bridge keeps in range notes and adapts only B4 and C5', () => {
  const original = getHymn('o-sanctissima');
  const map = { B4: 'A4', C5: 'A4' };
  original.phrases.forEach((ph, i) => {
    const got = BRIDGE_PIECE.phrases[i].steps.map((s) => s.rh.note);
    assert.equal(got.length, ph.steps.length);
    ph.steps.forEach((s, k) => {
      if (s.rh.note === 'B4' || s.rh.note === 'C5') {
        assert.ok(['G4', 'A4'].includes(got[k]), 'adapted ' + s.rh.note);
      } else {
        assert.equal(got[k], s.rh.note, 'kept ' + s.rh.note);
      }
    });
  });
  assert.equal(shiftPromptText('D4'), 'Put your thumb on D4, then press Ready.');
});

test('Amazing Grace uses the true melody shared between the hands', () => {
  const ag = PIECES.find((p) => p.id === 'amazing_grace');
  assert.deepEqual(Object.keys(ag.variants), ['shared']);
  assert.equal(ag.adaptation, 'melody shared between hands');
  const stepsOffered = PATH.filter((s) => s.pieceId === 'amazing_grace');
  assert.equal(stepsOffered.length, 1);
  assert.match(stepsOffered[0].title, /both hands share the melody/);
  assert.equal(stepsOffered[0].adaptation, 'melody shared between hands');
  assert.doesNotMatch(stepsOffered[0].title + ' ' + stepsOffered[0].adaptation, /simplified/);

  const variant = ag.variants.shared;
  assert.equal(variant.meter, '3/4');
  const steps = variant.phrases.flatMap((ph) => ph.steps);
  const notes = steps.map((s) => (s.lh ? s.lh.note : s.rh.note));
  assert.deepEqual(notes, [
    'G3', 'C4', 'E4', 'C4', 'E4', 'D4', 'C4', 'A3', 'G3',
    'G3', 'C4', 'E4', 'C4', 'E4', 'D4', 'C4', 'G4',
    'E4', 'G4', 'G4', 'E4', 'G4', 'E4', 'C4', 'A3', 'C4', 'C4', 'D4', 'C4', 'A3', 'G3',
    'G3', 'C4', 'E4', 'C4', 'E4', 'D4', 'C4',
  ]);
  assert.equal(steps[0].beats, 1);
  assert.equal(steps.at(-1).beats, 3);

  const bars = [];
  let sum = 0;
  const phrases = variant.phrases;
  assert.equal(phrases.length, 4);
  assert.deepEqual(phrases.map((ph) => ph.label), ['Line 1', 'Line 2', 'Line 3', 'Line 4']);
  phrases.forEach((ph) => {
    ph.steps.forEach((s, i) => {
      sum += s.beats;
      if (s.barAfter || i === ph.steps.length - 1) {
        bars.push(sum);
        sum = 0;
      }
    });
  });
  assert.equal(bars[0], 1);
  assert.ok(bars.slice(1).every((b) => b === 3), bars.join(','));

  const lhFinger = { G3: 5, A3: 4, B3: 3 };
  const rhFinger = { C4: 1, D4: 2, E4: 3, F4: 4, G4: 5 };
  for (const s of steps) {
    if (s.lh) {
      assert.equal(s.rh, null);
      assert.ok(['G3', 'A3', 'B3'].includes(s.lh.note));
      assert.equal(s.lh.finger, lhFinger[s.lh.note]);
    } else {
      assert.ok(s.rh);
      assert.equal(s.rh.finger, rhFinger[s.rh.note]);
    }
  }
});

test('home groups starter pieces and uses First steps', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /piece-row/);
  assert.match(app, /Starter pieces/);
  assert.equal(PATH.find((s) => s.kind === 'lesson').section, 'First steps');
  assert.equal(PATH.some((s) => s.section === 'Stage 0'), false);
});

test('diagrams include title and desc, and lesson screens scroll to the top', () => {
  for (const name of DIAGRAM_NAMES) {
    const svg = renderDiagram(name);
    assert.match(svg, /<title>/);
    assert.match(svg, /<desc>/);
  }
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /scrollTo\(0, 0\)/);
  assert.match(app, /Connect your piano or mic/);
  assert.match(app, /Next step/);
});

function feed(samples, hopMs = 20) {
  const onset = createOnsetDetector();
  const stable = createStabilizer(70);
  const events = [];
  let held = null;
  samples.forEach((sample, k) => {
    const now = k * hopMs;
    const midi = sample.midi;
    const level = sample.level;
    const out = stable(midi, now);
    if (midi == null) {
      held = null;
      onset.reset();
    } else if (out != null && held == null) {
      held = out;
      onset.mark(now, level);
      events.push(out);
    } else if (held != null && midi === held && onset.push(level, now)) {
      events.push(held);
    }
  });
  return events;
}

test('a beating sustained tone gives one detection, and repeated notes still give three', () => {
  const beating = [];
  for (let k = 0; k < 120; k++) {
    const beat = 0.22 + 0.08 * Math.sin(k / 3);
    beating.push({ midi: 60, level: beat });
  }
  assert.deepEqual(feed(beating), [60]);

  const repeated = [];
  const attack = (n) => Array.from({ length: n }, (_, i) => 0.34 * Math.min(1, (i + 1) / 2));
  const decay = (n, from, to) => Array.from({ length: n }, (_, i) => from + (to - from) * (i / Math.max(1, n - 1)));
  const add = (arr) => arr.forEach((level) => repeated.push({ midi: 60, level }));
  for (let n = 0; n < 3; n++) {
    add(attack(3));
    add(decay(10, 0.32, 0.22));
    add(decay(5, 0.18, 0.06));
  }
  assert.deepEqual(feed(repeated), [60, 60, 60]);
});


test('Foundations practice keeps extra controls inside a collapsed More toggle', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const start = app.indexOf("el('details', {");
  assert.ok(start >= 0);
  const end = app.indexOf(": el('div', { class: 'practice-bar' }", start);
  const more = app.slice(start, end);
  assert.match(more, /open: Boolean\(pr\.moreOpen\)/);
  assert.match(more, /'More'/);
  assert.match(more, /tempoLadder, abLoopGroup/);
  assert.doesNotMatch(app, /moreOpen: true/);
  assert.match(app, /a === 'restart' \|\| a === 'play'/);
});

test('the bridge home row shows simplified only once', () => {
  const bridge = PATH.find((s) => s.kind === 'bridge');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const row = [bridge.title, ...(bridge.title.toLowerCase().includes(bridge.adaptation) ? [] : [bridge.adaptation])].join(' ');
  assert.equal(row.toLowerCase().match(/simplified/g).length, 1);
  assert.ok(app.includes("!step.title.toLowerCase().includes(step.adaptation)"));
});

test('redrawn diagrams retain accessible titles and descriptions and distinguish wrist positions', () => {
  for (const name of ['hand', 'thumb', 'bench']) {
    const diagram = renderDiagram(name);
    assert.match(diagram, /<title>[^<]+<\/title>/);
    assert.match(diagram, /<desc>[^<]+<\/desc>/);
  }
  const wrist = renderDiagram('thumb');
  assert.equal((wrist.match(/stroke-dasharray/g) || []).length, 3);
  for (const label of ['level', 'dropped', 'raised']) assert.ok(wrist.includes('>' + label + '<'));
  assert.ok(wrist.includes('#2E6F4E'));
  assert.ok(wrist.includes('#8D8D8D'));
});


function renderSignal(events, totalMs, sr = 44100) {
  const n = Math.ceil(totalMs / 1000 * sr);
  const out = new Float32Array(n);
  for (const e of events) {
    const start = Math.round(e.at / 1000 * sr);
    const len = Math.round(e.dur / 1000 * sr);
    for (let i = 0; i < len && start + i < n; i++) {
      const t = i / sr;
      const env = Math.min(1, i / (0.004 * sr)) * Math.exp(-t / e.decay);
      let wave = Math.sin(2 * Math.PI * e.freq * t);
      if (e.beat) wave = 0.5 * wave + 0.5 * Math.sin(2 * Math.PI * (e.freq + e.beat) * t);
      out[start + i] += e.amp * env * wave;
    }
  }
  return out;
}

function micEvents(signal, sr = 44100) {
  const hop = 512;
  const track = createMicTracker();
  const buf = new Float32Array(4096);
  const events = [];
  for (let end = hop; end <= signal.length; end += hop) {
    const from = end - buf.length;
    for (let i = 0; i < buf.length; i++) buf[i] = from + i >= 0 ? signal[from + i] : 0;
    const level = shortRms(buf);
    let midi = null;
    if (rms(buf) > 0.012) {
      const y = yin(buf, sr);
      if (y) midi = freqToMidi(y.freq).midi;
    }
    const note = track(midi, level, end / sr * 1000);
    if (note != null) events.push(note);
  }
  return events;
}

function strikes(freq, count, interval, dur, decay = 0.35) {
  return Array.from({ length: count }, (_, i) => ({ at: i * interval, dur, decay, freq, amp: 0.35 }));
}

test('repeated C4 every 400 ms gives eight microphone detections', () => {
  const events = micEvents(renderSignal(strikes(261.6256, 8, 400, 320), 3400));
  assert.deepEqual(events, Array(8).fill(60));
});

test('repeated C3 gives the correct microphone count', () => {
  const events = micEvents(renderSignal(strikes(130.8128, 8, 400, 320), 3400));
  assert.deepEqual(events, Array(8).fill(48));
});

test('staccato notes with 200 ms gaps give the correct microphone count', () => {
  // 120 ms notes plus 200 ms gaps, so each onset is 320 ms apart.
  const events = micEvents(renderSignal(strikes(261.6256, 6, 320, 120, 0.2), 2200));
  assert.deepEqual(events, Array(6).fill(60));
});

test('a beating sustained tone still gives one microphone detection', () => {
  const events = micEvents(renderSignal([{ at: 0, dur: 3500, decay: 5, freq: 261.6256, amp: 0.35, beat: 1.2 }], 3600));
  assert.deepEqual(events, [60]);
});

test('returning to the start in Wait Mode starts a fresh valid run', () => {
  const piece = PIECES.find((p) => p.id === 'hot_cross_buns').variants.rh;
  const span = phraseStartsOf(piece);
  const broken = () => {
    const run = createRunProgress(span.total);
    noteRunEvent(run, 'restart');
    return run;
  };
  const restarted = recoverRunAtStart(broken(), { mode: 'wait', phraseIndex: 0, stepIndex: 0 });
  assert.equal(restarted.broken, false);
  assert.equal(restarted.expected, 0);

  const back = createRunProgress(span.total);
  noteRunEvent(back, 'jump');
  recoverRunAtStart(back, { mode: 'wait', phraseIndex: 0, stepIndex: 0 });
  piece.phrases.forEach((ph, pi) => ph.steps.forEach((_, step) => {
    noteRunAdvance(back, { mode: 'wait', phraseIndex: pi, stepIndex: step, phraseStarts: span.starts });
  }));
  assert.equal(runIsComplete(back), true);

  const listened = createRunProgress(span.total);
  noteRunEvent(listened, 'listen');
  recoverRunAtStart(listened, { mode: 'wait', phraseIndex: 0, stepIndex: 0 });
  assert.equal(listened.broken, false);
  assert.equal(listened.listened, false);

  const later = recoverRunAtStart(broken(), { mode: 'wait', phraseIndex: 1, stepIndex: 0 });
  assert.equal(later.broken, true);
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /refreshFoundationRun\(\)/);
});

test('Next step on a lesson follows the Foundations path', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /const id = state\.foundationId \|\| \(state\.practice && state\.practice\.foundationStep && state\.practice\.foundationStep\.id\)/);
  const ids = PATH.map((s) => s.id);
  assert.equal(ids[ids.indexOf('f01_bench') + 1], 'f02_posture');
});

test('skipped hand chips can wrap and use a short skipped mark', () => {
  const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(css, /\.chips \{[^}]*flex-wrap: wrap/);
  assert.match(app, /st === 'skipped' \? ' –' : ''/);
  assert.doesNotMatch(app, /· skipped/);
});


test('the in-piece hand selector opens the matching Foundations hand step', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /const id = step\.pieceId \+ '_' \+ b\.dataset\.hand/);
  assert.match(app, /openFoundationStep\(id\)/);
  const rh = PATH.find((s) => s.id === 'hot_cross_buns_rh');
  const lh = PATH.find((s) => s.id === 'hot_cross_buns_lh');
  const both = PATH.find((s) => s.id === 'hot_cross_buns_both');
  assert.equal(rh.pieceId + '_lh', lh.id);
  assert.equal(lh.pieceId + '_both', both.id);
});

test('hand controls say Right hand, Left hand and Both hands', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /'Right hand'/);
  assert.match(app, /'Left hand'/);
  assert.match(app, /'Both hands'/);
  assert.doesNotMatch(app, />RH</);
  assert.doesNotMatch(app, /'RH'/);
  assert.doesNotMatch(app, /'LH'/);
});

test('wrapping forward to phrase 1 starts a fresh valid run', () => {
  const piece = PIECES.find((p) => p.id === 'hot_cross_buns').variants.rh;
  const span = phraseStartsOf(piece);
  const run = createRunProgress(span.total);
  noteRunEvent(run, 'jump');
  recoverRunAtStart(run, { mode: 'wait', phraseIndex: 0, stepIndex: 0 });
  assert.equal(run.broken, false);
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const next = app.slice(app.indexOf("case 'next':"), app.indexOf("case 'toggle-ab':"));
  assert.match(next, /refreshFoundationRun\(\)/);
});

test('bridge fingering never uses one finger for two neighbouring pitches in a row', () => {
  const steps = BRIDGE_PIECE.phrases.flatMap((ph) => ph.steps);
  for (let i = 1; i < steps.length; i++) {
    const a = steps[i - 1].rh;
    const b = steps[i].rh;
    if (a.finger === b.finger && a.note !== b.note && Math.abs(letterIndex(a.note) - letterIndex(b.note)) === 1) {
      assert.fail(a.note + ' then ' + b.note + ' with finger ' + a.finger);
    }
  }
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /Start with your thumb on D4, the D just right of middle C/);
});

test('lesson diagrams name middle C as C4 and show hand silhouettes', () => {
  const keys = renderDiagram('keys');
  assert.match(keys, /C4 is middle C/);
  assert.match(keys, /group of 2/);
  assert.match(keys, /group of 3/);
  const posture = renderDiagram('posture');
  assert.match(posture, /relaxed shoulders/);
  assert.match(posture, /piano/);
  const fingers = renderDiagram('fingers');
  assert.match(fingers, /palms down/);
  const bench = renderDiagram('bench');
  assert.match(bench, /a little back<\/text>.*from the keys/);
});

import { renderStaff } from '../js/lib/staff.js';

test('note letters never overlap the lyrics on any piece', () => {
  const pieces = [...new Set([
    ...HYMNS,
    ...PIECES.flatMap((piece) => Object.values(piece.variants)),
    BRIDGE_PIECE,
    ...PATH.filter((step) => step.kind !== 'lesson').map(variantFor),
  ])];
  let lyricStaffs = 0;
  for (const hymn of pieces) {
    for (const phrase of hymn.phrases) {
      const svg = renderStaff({ hymn, phrase, showNames: true, showFingers: true }).svg;
      const lyrics = [...svg.matchAll(/<text class="lyric" x="([\d.]+)" y="([\d.]+)">([^<]*)<\/text>/g)];
      if (!lyrics.length) continue;
      lyricStaffs++;
      const names = [...svg.matchAll(/<text class="name[^"]*" x="([\d.]+)" y="([\d.]+)">/g)];
      for (const ly of lyrics) {
        for (const nm of names) {
          const sameColumn = Math.abs(Number(nm[1]) - Number(ly[1])) < 14;
          const closeRows = Math.abs(Number(nm[2]) - Number(ly[2])) < 13;
          assert.ok(!(sameColumn && closeRows), hymn.id + ' letter at y=' + nm[2] + ' overlaps lyric "' + ly[3] + '" at y=' + ly[2]);
        }
      }
    }
  }
  assert.ok(lyricStaffs >= 4);
});

test('bridge does not repeat the thumb on D4 prompt at the start of later phrases', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /if \(!hit \|\| pr\.trainer\.step === 0\) return null;/);
  for (const ph of BRIDGE_PIECE.phrases.slice(1)) assert.equal(ph.shifts[0].step, 0);
});

import { requiredNotes } from '../js/lib/trainer.js';
import { keyLayout, keyboardWindow } from '../js/lib/keyboard.js';
import { variantFor } from '../js/data/foundations.js';
import { renderStaffSystems } from '../js/lib/staff.js';

function keyboardCases(visit) {
  const pieces = [
    ...HYMNS,
    ...PATH.filter((step) => step.kind !== 'lesson').map(variantFor),
  ];
  for (const viewport of [360, 399, 400]) {
    const available = viewport - 24;
    for (const hymn of pieces) for (const hand of ['rh', 'lh', 'both']) {
      hymn.phrases.forEach((phrase, pi) => phrase.steps.forEach((step, si) => {
        const notes = requiredNotes(step, hand);
        const targets = [...new Set(notes)];
        for (const next of targets) {
          const window = keyboardWindow({ available, targets, next });
          visit({ window, available, targets, next, label: viewport + ' px, ' + hymn.id + ', ' + hand + ', phrase ' + (pi + 1) + ', step ' + (si + 1) });
        }
      }));
    }
    for (const lesson of STAGE0_LESSONS) for (const part of lesson.check?.parts || []) for (const note of part.sequence || []) {
      const midi = noteToMidi(note);
      visit({ window: keyboardWindow({ available, targets: [midi], next: midi }), available, targets: [midi], next: midi, label: viewport + ' px, ' + lesson.id });
    }
  }
}

test('every hymn and Foundations step shows the next target fully in every hand mode at 360, 399 and 400 px', () => {
  const by = new Map(keyLayout().keys.map((k) => [k.midi, k]));
  let checked = 0;
  keyboardCases(({ window: w, available, targets, next, label }) => {
    const left = w.start * 30;
    const right = (w.start + w.count) * 30;
    const inside = (k) => k.x >= left && k.x + k.w <= right;
    const keys = targets.map((m) => by.get(m));
    assert.ok(inside(by.get(next)), label + ': next target is not fully visible');
    assert.ok(available / w.count >= 36, label + ': keys are too narrow');
    assert.ok(w.count >= 9 && w.count <= 10, label + ': unexpected number of keys');
    if (keys.length > 1) {
      const span = Math.max(...keys.map((k) => k.x + k.w)) - Math.min(...keys.map((k) => k.x));
      // White targets that fit must both be shown.
      if (keys.every((k) => !k.black) && span <= w.count * 30) {
        assert.ok(keys.every(inside), label + ': fitting targets should both be visible');
        const mid = (Math.min(...keys.map((k) => k.x)) + Math.max(...keys.map((k) => k.x + k.w))) / 2;
        const off = Math.abs(mid - (left + right) / 2);
        assert.ok(off <= 15 || (w.start === 0 && mid < (left + right) / 2) || (w.start === w.total - w.count && mid > (left + right) / 2), label + ': targets are not centred');
      }
    }
    checked++;
  });
  assert.ok(checked > 1000);
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
  assert.match(app, /keyboardWindow\(\{ available: wrap\.clientWidth/);
  assert.doesNotMatch(app + css, /kb-span/);
});

test('phone keyboard windows contain only whole keys, with no white or black key clipped at either edge', async () => {
  const { renderKeyboard } = await import('../js/lib/keyboard.js');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const dom = app.slice(app.indexOf('function hideEdgeKeys'), app.indexOf('function mountSvg'));
  const layout = keyLayout();

  function render(targets, viewport, next = targets[0] ?? null) {
    const width = viewport - 24;
    let scroll = 0;
    const kb = { style: {}, getBoundingClientRect: () => ({ width: width * parseFloat(kb.style.width || '100') / 100 }) };
    const scale = () => kb.getBoundingClientRect().width / layout.width;
    const nodes = layout.keys.map((k) => {
      const target = targets.includes(k.midi);
      const classes = ['key', k.black ? 'black' : 'white', ...(target ? ['target-rh'] : [])];
      return {
        style: {}, dataset: { midi: String(k.midi) },
        classList: { contains: (c) => classes.includes(c) },
        getBoundingClientRect() {
          const left = (k.x + 0.5) * scale() - scroll;
          return { left, right: left + (k.w - 1) * scale() };
        },
      };
    });
    const wrap = {
      clientWidth: width, dataset: {},
      get scrollLeft() { return scroll; },
      set scrollLeft(v) { scroll = v; },
      getBoundingClientRect: () => ({ left: 0, right: width, width }),
      addEventListener() {},
      querySelector: (sel) => sel === '.keyboard' ? kb : null,
      querySelectorAll: (sel) => nodes.filter((n) => sel.split(',').some((part) => part.trim().slice(1).split('.').every((c) => n.classList.contains(c)))),
    };
    assert.match(renderKeyboard({ targets: new Map(targets.map((m) => [m, { hand: 'rh', finger: 1 }])) }), /class="keyboard"/);
    const center = new Function('window', 'keyboardWindow', dom + '; return centerKeyboard;')({ matchMedia: () => ({ matches: true }) }, keyboardWindow);
    center(wrap, 'both', false, next);
    for (const n of nodes) {
      const b = n.getBoundingClientRect();
      if (n.style.visibility === 'hidden') continue;
      const clipped = (b.left < -0.6 && b.right > 0.6) || (b.right > width + 0.6 && b.left < width - 0.6);
      assert.equal(clipped, false, viewport + ' px: key ' + n.dataset.midi + ' is clipped');
    }
    return nodes.filter((n) => {
      const b = n.getBoundingClientRect();
      return n.style.visibility !== 'hidden' && b.left >= -0.6 && b.right <= width + 0.6;
    }).map((n) => Number(n.dataset.midi));
  }

  for (const viewport of [360, 399, 400]) {
    render([], viewport);
    for (const k of layout.keys) {
      assert.ok(render([k.midi], viewport).includes(k.midi));
    }
    const wide = render([48, 77], viewport, 77);
    assert.ok(wide.includes(77));
    assert.ok(render([48, 77], viewport, 48).includes(48));
  }
});

test('phone sheet music wraps every phrase into systems without losing notes', () => {
  const pieces = [...HYMNS, ...PATH.filter((step) => step.kind !== 'lesson').map(variantFor)];
  for (const available of [326, 365, 366]) {
    for (const hymn of pieces) for (const phrase of hymn.phrases) {
      const r = renderStaffSystems({ hymn, phrase, current: 2, hand: 'both' }, available);
      assert.equal(r.systems[0][0], 0);
      assert.equal(r.systems.at(-1)[1], phrase.steps.length);
      r.systems.forEach(([a, b], i) => {
        assert.ok(b > a);
        if (i) assert.equal(a, r.systems[i - 1][1]);
      });
      const indices = [...r.svg.matchAll(/data-step="(\d+)"/g)].map((m) => Number(m[1]));
      assert.deepEqual(indices, phrase.steps.map((_, i) => i));
      assert.equal((r.svg.match(/class="step active"/g) || []).length, phrase.steps.length > 2 ? 1 : 0);
    }
  }
});

test('manual keyboard scrolling survives redraws until the target changes', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const dom = app.slice(app.indexOf('function hideEdgeKeys'), app.indexOf('function mountSvg'));
  const api = new Function('window', 'keyboardWindow', dom + '; return { centerKeyboard, saveKeyboardView };')({ matchMedia: () => ({ matches: true }) }, keyboardWindow);
  const owner = {};
  function wrapper(width = 336) {
    const midi = [60];
    const svg = { style: {} };
    const nodes = midi.map((m) => ({
      dataset: { midi: String(m) },
      classList: { contains: (c) => c === 'target-rh' },
      getBoundingClientRect: () => ({ left: 0, right: 10 }),
    }));
    return {
      clientWidth: width, scrollLeft: 0, dataset: {},
      setTarget(m) { nodes[0].dataset.midi = String(m); },
      getBoundingClientRect: () => ({ left: 0, right: width }),
      addEventListener() {},
      querySelector: (sel) => sel === '.keyboard' ? svg : null,
      querySelectorAll: (sel) => sel === '.key.black' ? [] : nodes,
    };
  }
  let wrap = wrapper();
  api.centerKeyboard(wrap, 'rh', false, 60, owner);
  const initial = wrap.scrollLeft;
  wrap.scrollLeft = 0;
  api.saveKeyboardView(wrap);
  wrap = wrapper(); // a full redraw creates a new wrapper
  api.centerKeyboard(wrap, 'rh', false, 60, owner);
  assert.equal(wrap.scrollLeft, 0);

  api.saveKeyboardView(wrap);
  wrap.setTarget(74);
  api.centerKeyboard(wrap, 'rh', false, 74, owner);
  assert.notEqual(wrap.scrollLeft, 0);
  assert.ok(initial > 0);

  wrap.scrollLeft = 20;
  api.saveKeyboardView(wrap);
  api.centerKeyboard(wrap, 'rh', false, 74, {}); // opening another piece recentres
  assert.notEqual(wrap.scrollLeft, 20);
});

test('phone lyric staffs have letters of at least 12 px and keep them separate from lyrics', () => {
  const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
  const font = Number(css.match(/\.staff-systems \.staff\.has-lyrics \.name \{ font-size: ([\d.]+)px; \}/)[1]);
  let checked = 0;
  for (const available of [326, 365, 366]) {
    for (const hymn of HYMNS) for (const phrase of hymn.phrases) {
      const { svg } = renderStaffSystems({ hymn, phrase, showNames: true }, available);
      for (const system of svg.split('</svg>').filter((s) => s.includes('has-lyrics'))) {
        const width = Number(system.match(/viewBox="0 0 ([\d.]+)/)[1]);
        assert.ok(font * available / width >= 12, hymn.id + ': letter size');
        const lyrics = [...system.matchAll(/<text class="lyric" x="([\d.]+)" y="([\d.]+)">/g)];
        const names = [...system.matchAll(/<text class="name[^"]*" x="([\d.]+)" y="([\d.]+)">/g)];
        for (const ly of lyrics) for (const nm of names) {
          if (Math.abs(Number(ly[1]) - Number(nm[1])) < 14) {
            assert.ok(Math.abs(Number(ly[2]) - Number(nm[2])) >= 20, hymn.id + ': letter near lyric');
          }
        }
        checked++;
      }
    }
  }
  assert.ok(checked > 0);
});
