// Node ESM validation suite: node tests/validate.mjs
import { HYMNS, getHymn, syllabify } from '../js/data/hymns.js';
import { LESSONS, getLesson } from '../js/data/lessons.js';
import { noteToMidi, midiToName, isBlackKey, diatonicIndex } from '../js/lib/notes.js';
import { parseMidiMessage } from '../js/lib/midi.js';
import { yin, freqToMidi, rms, createStabilizer } from '../js/lib/pitch.js';
import { Trainer, clampTempo, requiredNotes } from '../js/lib/trainer.js';
import { createProgress, memoryStorage, dayKey, KEY } from '../js/lib/progress.js';
import { renderStaff, noteY, ledgerLines } from '../js/lib/staff.js';
import { keyLayout, renderKeyboard, LOW, HIGH } from '../js/lib/keyboard.js';

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; console.error('FAIL ' + name + ': ' + e.message); }
}
function eq(a, b, msg = '') { if (a !== b) throw new Error(msg + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); }
function ok(c, msg = 'assertion failed') { if (!c) throw new Error(msg); }

// ---- notes
test('noteToMidi basics', () => { eq(noteToMidi('C4'), 60); eq(noteToMidi('A4'), 69); eq(noteToMidi('Bb4'), 70); eq(noteToMidi('C3'), 48); eq(noteToMidi('G5'), 79); });
test('midiToName round trip', () => { for (let m = 48; m <= 79; m++) eq(noteToMidi(midiToName(m).replace('#', '#')) === m || isBlackKey(m), true); });
test('black keys', () => { ok(isBlackKey(70)); ok(!isBlackKey(60)); });
test('bad note throws', () => { let t = false; try { noteToMidi('H4'); } catch { t = true; } ok(t); });

// ---- repertoire integrity
test('seven hymns with unique ids', () => { eq(HYMNS.length, 7); eq(new Set(HYMNS.map((h) => h.id)).size, 7); });
const expectedPhrases = { 'o-sanctissima': 4, 'salve-regina': 9, 'tantum-ergo': 6, 'alma-redemptoris': 5, 'veni-creator': 4, 'adoro-te': 4, 'silent-night': 6 };
for (const h of HYMNS) {
  test(h.id + ' metadata', () => {
    for (const k of ['title', 'subtitle', 'source', 'modeOrKey', 'meter']) ok(typeof h[k] === 'string' && h[k].length, 'missing ' + k);
    ok(h.defaultBpm >= 60 && h.defaultBpm <= 100, 'bpm');
    ok([1, 2, 3].includes(h.difficulty), 'difficulty');
    ok([0, -1].includes(h.keySignature), 'key signature');
    eq(h.phrases.length, expectedPhrases[h.id], 'phrase count');
  });
  test(h.id + ' steps valid', () => {
    for (const p of h.phrases) {
      ok(p.id && p.label && p.latin, 'phrase fields');
      ok(p.steps.length >= 5, 'phrase too short');
      ok(p.steps[p.steps.length - 1].barAfter, 'final barline');
      ok(p.steps[0].lh || h.id === 'none', 'phrase starts with LH note');
      for (const s of p.steps) {
        ok(s.beats > 0, 'beats');
        for (const part of [s.rh, s.lh]) {
          if (!part) continue;
          const m = noteToMidi(part.note);
          ok(m >= LOW && m <= HIGH, part.note + ' outside C3..G5');
          ok(Number.isInteger(part.finger) && part.finger >= 1 && part.finger <= 5, 'finger');
        }
        ok(s.rh, 'every step has a RH note');
        if (s.lh) ok(s.lh.beats > 0, 'lh sustain');
      }
    }
  });
  test(h.id + ' white key invariant', () => {
    const blacks = h.phrases.flatMap((p) => p.steps).flatMap((s) => [s.rh, s.lh]).filter(Boolean).filter((n) => isBlackKey(noteToMidi(n.note)));
    if (h.whiteKeysOnly) eq(blacks.length, 0, 'black keys found');
    else ok(blacks.length > 0);
  });
}
test('measured hymns fill their bars', () => {
  for (const [id, per] of [['o-sanctissima', 4], ['silent-night', 3]]) {
    for (const p of getHymn(id).phrases) {
      let acc = 0;
      for (const s of p.steps) { acc += s.beats; if (s.barAfter) { eq(acc, per, id + ' ' + p.id + ' bar length'); acc = 0; } }
    }
  }
});
test('measured LH sustain equals phrase length', () => {
  for (const id of ['o-sanctissima', 'silent-night']) for (const p of getHymn(id).phrases) {
    const rh = p.steps.reduce((a, s) => a + s.beats, 0);
    const lh = p.steps.reduce((a, s) => a + (s.lh ? s.lh.beats : 0), 0);
    eq(lh, rh, id + ' ' + p.id);
  }
});
test('O Sanctissima opening G4 A4', () => { const s = getHymn('o-sanctissima').phrases[0].steps; eq(s[0].rh.note, 'G4'); eq(s[1].rh.note, 'A4'); eq(s[0].beats, 2); eq(s[2].beats, 1.5); eq(s[3].beats, 0.5); });
test('Salve Regina opening C E G A G', () => eq(getHymn('salve-regina').phrases[0].steps.map((s) => s.rh.note).join(' '), 'C4 E4 G4 A4 G4'));
test('Adoro te contains Bb4 and one flat', () => { const h = getHymn('adoro-te'); eq(h.keySignature, -1); ok(h.phrases.some((p) => p.steps.some((s) => s.rh.note === 'Bb4'))); });
test('Silent Night is 24 bars', () => eq(getHymn('silent-night').phrases.flatMap((p) => p.steps).filter((s) => s.barAfter).length, 24));
test('O Sanctissima is 16 bars', () => eq(getHymn('o-sanctissima').phrases.flatMap((p) => p.steps).filter((s) => s.barAfter).length, 16));
test('syllabify Latin', () => eq(syllabify('Salve, Regina').join(' '), 'Sal- ve Re- gi- na'));
test('lyrics only when counts match', () => { for (const h of HYMNS) for (const p of h.phrases) { const n = p.steps.filter((s) => s.lyric).length; ok(n === 0 || n === p.steps.length); } });

// ---- lessons
test('twelve lessons numbered 1..12', () => { eq(LESSONS.length, 12); LESSONS.forEach((l, i) => eq(l.id, i + 1)); });
test('lessons reference valid hymns and phrases', () => {
  for (const l of LESSONS) {
    const h = getHymn(l.hymnId);
    ok(h, 'hymn ' + l.hymnId);
    ok(l.phrases.length && l.phrases.every((i) => i >= 0 && i < h.phrases.length), 'phrases ' + l.id);
    ok(['rh', 'lh', 'both'].includes(l.hand));
    ok(l.tempo >= 0.4 && l.tempo <= 1);
    ok(l.title && l.focus);
  }
});
test('every hymn is used by a lesson', () => { for (const h of HYMNS) ok(LESSONS.some((l) => l.hymnId === h.id), h.id); });
test('lesson 11 introduces Adoro te, lesson 12 Silent Night', () => { eq(getLesson(11).hymnId, 'adoro-te'); eq(getLesson(12).hymnId, 'silent-night'); });

// ---- MIDI
test('midi note on', () => { const m = parseMidiMessage([0x90, 60, 100]); eq(m.type, 'on'); eq(m.note, 60); eq(m.velocity, 100); });
test('midi note on channel 5', () => eq(parseMidiMessage([0x94, 62, 30]).type, 'on'));
test('midi velocity 0 is off', () => eq(parseMidiMessage([0x90, 60, 0]).type, 'off'));
test('midi note off', () => eq(parseMidiMessage([0x80, 60, 64]).type, 'off'));
test('midi sustain pedal', () => { eq(parseMidiMessage([0xb0, 64, 127]).value, true); eq(parseMidiMessage([0xb0, 64, 0]).value, false); });
test('midi ignores clock and other CCs', () => { eq(parseMidiMessage([0xf8]), null); eq(parseMidiMessage([0xb0, 7, 100]), null); });

// ---- pitch
function sine(freq, sr = 44100, n = 4096, amp = 0.5, harmonics = false) {
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    b[i] = amp * Math.sin(2 * Math.PI * freq * t) + (harmonics ? 0.3 * amp * Math.sin(4 * Math.PI * freq * t) + 0.15 * amp * Math.sin(6 * Math.PI * freq * t) : 0);
  }
  return b;
}
for (const [name, f, midi] of [['C3', 130.81, 48], ['C4', 261.63, 60], ['A4', 440, 69], ['Bb4', 466.16, 70], ['G5', 783.99, 79]]) {
  test('yin detects ' + name, () => { const r = yin(sine(f, 44100, 4096, 0.5, true), 44100); ok(r, 'no pitch'); eq(freqToMidi(r.freq).midi, midi); });
}
test('yin rejects noise', () => { const b = new Float32Array(4096).map(() => Math.random() * 2 - 1); eq(yin(b, 44100), null); });
test('freqToMidi cents', () => { const r = freqToMidi(445); eq(r.midi, 69); ok(r.cents > 15 && r.cents < 25); });
test('rms', () => ok(Math.abs(rms(sine(440, 44100, 44100, 1)) - Math.SQRT1_2) < 0.01));
test('stabilizer 70 ms debounce', () => {
  const s = createStabilizer(70);
  eq(s(60, 0), null); eq(s(60, 40), null); eq(s(60, 75), 60); eq(s(60, 120), null, 'no repeat');
  eq(s(62, 130), null); eq(s(64, 150), null); eq(s(64, 230), 64);
  eq(s(null, 240), null); eq(s(64, 250), null); eq(s(64, 330), 64, 're-emit after release');
});

// ---- trainer
const sanct = getHymn('o-sanctissima');
test('tempo clamps 40..100%', () => { eq(clampTempo(0.1), 0.4); eq(clampTempo(1.5), 1); eq(clampTempo(0.65), 0.65); });
test('step duration scales with tempo', () => {
  const t = new Trainer(sanct, { tempo: 1 });
  const full = t.stepDurationMs();
  t.setTempo(0.5);
  eq(Math.round(t.stepDurationMs()), Math.round(full * 2));
  eq(Math.round(full), Math.round((2 * 60000) / 84));
});
test('wait mode advances only on the right note', () => {
  const t = new Trainer(sanct, { hand: 'rh' });
  eq(t.press(60).result, 'wrong'); eq(t.step, 0);
  eq(t.press(67).result, 'correct'); eq(t.step, 1);
  eq(t.press(69).result, 'correct'); eq(t.step, 2);
  eq(t.stats.notes, 2); eq(t.stats.firstTry, 1); eq(t.stats.wrong, 1);
});
test('both hands needs both notes', () => {
  const t = new Trainer(sanct, { hand: 'both' });
  eq(t.required.sort().join(), [48, 67].join());
  eq(t.press(48).result, 'partial');
  eq(t.press(67).result, 'correct'); eq(t.step, 1);
});
test('left hand mode skips steps without LH', () => {
  const t = new Trainer(sanct, { hand: 'lh' });
  eq(t.press(48).result, 'correct');
  ok(t.currentStep.lh, 'landed on a LH step'); eq(t.step, 2);
});
test('phrase loop repeats the phrase', () => {
  const t = new Trainer(getHymn('salve-regina'), { loop: true });
  for (const m of [60, 64, 67, 69]) t.press(m);
  eq(t.press(67).event, 'phrase-loop'); eq(t.phraseIndex, 0); eq(t.step, 0);
});
test('play through moves to the next phrase and finishes', () => {
  const h = getHymn('salve-regina');
  const t = new Trainer(h, { phrases: [0, 1] });
  for (const s of h.phrases[0].steps) t.press(noteToMidi(s.rh.note));
  eq(t.phraseIndex, 1);
  let last;
  for (const s of h.phrases[1].steps) last = t.press(noteToMidi(s.rh.note));
  eq(last.event, 'finished'); ok(t.done); eq(t.accuracy, 1);
  eq(t.press(60).result, 'ignored');
});
test('gotoPhrase wraps', () => { const t = new Trainer(sanct); t.gotoPhrase(-1); eq(t.phraseIndex, 3); t.gotoPhrase(1); eq(t.phraseIndex, 0); });
test('listen mode ignores presses and schedules all steps', () => {
  const t = new Trainer(sanct, { mode: 'listen', tempo: 0.5, hand: 'both' });
  eq(t.press(67).result, 'ignored');
  const sch = t.schedule();
  eq(sch.length, 12); eq(sch[0].notes.length, 2);
  const msPerBeat = 60000 / 42;
  ok(Math.abs(sch[1].atMs - 2 * msPerBeat) < 1);
});
test('requiredNotes by hand', () => { const s = sanct.phrases[0].steps[0]; eq(requiredNotes(s, 'rh').join(), '67'); eq(requiredNotes(s, 'lh').join(), '48'); });

// ---- progress
function clock(start) { let t = start; return { now: () => t, set: (d) => (t = d) }; }
test('progress starts empty with defaults', () => { const p = createProgress(memoryStorage(), () => Date.now()); eq(p.streak(), 0); eq(p.prefs.showNames, true); eq(p.prefs.tempo, 0.7); });
test('streak counts days meeting five minutes', () => {
  const st = memoryStorage();
  const c = clock(new Date(2026, 11, 18, 10).getTime());
  const p = createProgress(st, c.now);
  p.addMinutes(5); eq(p.streak(), 1);
  c.set(new Date(2026, 11, 19, 9).getTime()); eq(p.streak(), 1, 'yesterday still counts'); p.addMinutes(3); eq(p.streak(), 1); p.addMinutes(2); eq(p.streak(), 2);
  c.set(new Date(2026, 11, 21, 9).getTime()); eq(p.streak(), 0, 'missed a day'); eq(p.bestStreak(), 2);
});
test('streak crosses month boundary', () => {
  const c = clock(new Date(2026, 10, 30, 20).getTime());
  const p = createProgress(memoryStorage(), c.now);
  p.addMinutes(6); c.set(new Date(2026, 11, 1, 8).getTime()); p.addMinutes(5); eq(p.streak(), 2);
});
test('progress persists to localStorage key', () => {
  const st = memoryStorage();
  const p = createProgress(st, () => new Date(2026, 11, 21).getTime());
  p.completeLesson(3); p.completeLesson(3); p.recordAccuracy('o-sanctissima', 'rh', 0.8); p.recordAccuracy('o-sanctissima', 'rh', 0.6); p.setPref('showNames', false);
  const q = createProgress(st, () => 0);
  ok(q.isComplete(3)); eq(q.data.completed.length, 1); eq(q.bestAccuracy('o-sanctissima', 'rh'), 0.8); eq(q.prefs.showNames, false);
  ok(st.getItem(KEY).includes('"completed"'));
});
test('progress survives corrupt storage', () => { const st = memoryStorage(); st.setItem(KEY, '{bad'); eq(createProgress(st).data.completed.length, 0); });
test('dayKey local date', () => eq(dayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05'));
test('reset clears', () => { const p = createProgress(memoryStorage(), () => 0); p.completeLesson(1); p.reset(); eq(p.data.completed.length, 0); });

// ---- staff
test('staff positions', () => { eq(noteY('E4', 'treble'), 80); eq(noteY('F5', 'treble'), 40); eq(noteY('G2', 'bass'), 170); eq(noteY('A3', 'bass'), 130); });
test('ledger lines', () => { eq(ledgerLines('C4', 'treble').join(), '90'); eq(ledgerLines('G4', 'treble').length, 0); eq(ledgerLines('C4', 'bass').join(), '120'); });
test('diatonic index', () => { eq(diatonicIndex('C4'), 28); eq(diatonicIndex('Bb4'), diatonicIndex('B4')); });
test('renderStaff output', () => {
  const ph = sanct.phrases[0];
  const r = renderStaff({ hymn: sanct, phrase: ph, current: 2, showNames: true, showFingers: true, loop: true });
  ok(r.svg.startsWith('<svg')); eq((r.svg.match(/class="step /g) || []).length, ph.steps.length);
  ok(r.svg.includes('class="step active"')); eq((r.svg.match(/class="step done"/g) || []).length, 2);
  ok(r.svg.includes('class="loop"')); ok(r.svg.includes('>4</text>'), 'time signature');
  ok(r.svg.includes('class="finger rh'));
  const off = renderStaff({ hymn: sanct, phrase: ph, showNames: false, showFingers: false });
  ok(!off.svg.includes('class="name') && !off.svg.includes('class="finger'));
});
test('renderStaff draws flat key signature', () => { const h = getHymn('adoro-te'); ok(renderStaff({ hymn: h, phrase: h.phrases[0] }).svg.includes('\u266d')); });

// ---- keyboard
test('keyboard spans C3..G5 with 19 white keys', () => { const k = keyLayout(); eq(k.keys.length, 32); eq(k.keys.filter((x) => !x.black).length, 19); });
test('keyboard marks targets and fingers', () => {
  const svg = renderKeyboard({ targets: new Map([[67, { hand: 'rh', finger: 3 }], [48, { hand: 'lh', finger: 5 }]]), pressed: new Map([[60, 'bad']]) });
  ok(svg.includes('target-rh')); ok(svg.includes('target-lh')); ok(svg.includes('pressed-bad')); ok(svg.includes('>3</text>'));
});

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
