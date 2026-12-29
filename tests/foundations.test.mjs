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
import { createOnsetDetector, createStabilizer, yin, freqToMidi, rms } from '../js/lib/pitch.js';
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
    for (const kind of ['rh', 'lh', 'both']) {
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
  for (const piece of PIECES) {
    for (const kind of ['rh', 'lh', 'both']) {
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
  for (const piece of PIECES) {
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
