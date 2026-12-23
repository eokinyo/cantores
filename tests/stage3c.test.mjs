import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { HYMNS, PRIORITY_HYMN_IDS, getOrderedHymns, getHymn } from '../js/data/hymns.js';
import { Trainer, TEMPO_LADDER, buildHymnBars, findWeakBarRange } from '../js/lib/trainer.js';
import { createProgress, memoryStorage, ACTIVE_HYMN_KEY, DEFAULT_ACTIVE_HYMN } from '../js/lib/progress.js';
import { getStatusPillState, createUpdateBannerController } from '../js/lib/status.js';
import { noteToMidi } from '../js/lib/notes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('priority ordering puts O Sanctissima, Alma Redemptoris Mater, and Veni Creator Spiritus first', () => {
  assert.deepEqual(PRIORITY_HYMN_IDS, ['o-sanctissima', 'alma-redemptoris', 'veni-creator']);
  const ordered = getOrderedHymns();
  assert.deepEqual(ordered.slice(0, 3).map((h) => h.id), ['o-sanctissima', 'alma-redemptoris', 'veni-creator']);
  assert.equal(ordered.length, 7);
  assert.equal(HYMNS[0].id, 'o-sanctissima');
  assert.equal(HYMNS[1].id, 'alma-redemptoris');
  assert.equal(HYMNS[2].id, 'veni-creator');
});

test('active hymn persists in localStorage and falls back safely to O Sanctissima', () => {
  const storage = memoryStorage();
  const validIds = HYMNS.map((h) => h.id);
  const p1 = createProgress(storage, () => Date.UTC(2026, 11, 23, 12, 0, 0));
  assert.equal(p1.activeHymn(validIds), DEFAULT_ACTIVE_HYMN);

  p1.setActiveHymn('alma-redemptoris');
  assert.equal(storage.getItem(ACTIVE_HYMN_KEY), 'alma-redemptoris');

  const p2 = createProgress(storage, () => Date.UTC(2026, 11, 23, 12, 5, 0));
  assert.equal(p2.activeHymn(validIds), 'alma-redemptoris');

  storage.setItem(ACTIVE_HYMN_KEY, 'unknown-hymn');
  assert.equal(p2.activeHymn(validIds), DEFAULT_ACTIVE_HYMN);
});

test('50% -> 65% -> 75% -> 100% tempo ladder persists per hymn and scales BPM', () => {
  assert.deepEqual(TEMPO_LADDER, [0.5, 0.65, 0.75, 1.0]);
  const storage = memoryStorage();
  const p = createProgress(storage);
  p.setHymnTempo('o-sanctissima', 0.65);
  assert.equal(p.getHymnTempo('o-sanctissima'), 0.65);

  const sanct = getHymn('o-sanctissima');
  const trainer = new Trainer(sanct, { tempo: p.getHymnTempo('o-sanctissima') });
  assert.equal(trainer.tempo, 0.65);
  assert.equal(Math.round(trainer.bpm() * 10) / 10, Math.round(sanct.defaultBpm * 0.65 * 10) / 10);

  for (const step of TEMPO_LADDER) {
    trainer.setTempo(step);
    assert.equal(trainer.tempo, step);
  }
});

test('A-B bar loop boundaries, cross-phrase looping, and wait-for-note USB MIDI wrap-around', () => {
  const sanct = getHymn('o-sanctissima');
  const bars = buildHymnBars(sanct);
  assert.equal(bars.length, 16);

  const trainer = new Trainer(sanct, { mode: 'wait', hand: 'rh', tempo: 0.5 });
  trainer.setBarLoop(5, 4, true);
  assert.deepEqual(trainer.barLoop, { startBar: 4, endBar: 5 });
  assert.equal(trainer.currentBarNumber, 4);

  const bar4 = bars[3];
  const bar5 = bars[4];
  const expectedSteps = [
    ...sanct.phrases[bar4.phraseIndex].steps.slice(bar4.startStep, bar4.endStep + 1),
    ...sanct.phrases[bar5.phraseIndex].steps.slice(bar5.startStep, bar5.endStep + 1),
  ];

  const wrongRes = trainer.press(48);
  assert.equal(wrongRes.result, 'wrong');
  assert.equal(trainer.currentBarNumber, 4);

  let lastRes = null;
  for (const s of expectedSteps) {
    lastRes = trainer.press(noteToMidi(s.rh.note));
    assert.equal(lastRes.result, 'correct');
  }
  assert.equal(lastRes.event, 'ab-loop');
  assert.equal(trainer.currentBarNumber, 4);
  assert.equal(trainer.phraseIndex, bar4.phraseIndex);
  assert.equal(trainer.step, bar4.startStep);

  const range = trainer.scheduleRange();
  assert.equal(range.items.length, expectedSteps.length);
  assert.equal(range.items[0].barNumber, 4);
  assert.equal(range.items[range.items.length - 1].barNumber, 5);
});

test('weak-bar detection selects bar cluster with most misses/hesitations', () => {
  const sanct = getHymn('o-sanctissima');
  const empty = findWeakBarRange(sanct, {});
  assert.equal(empty.hasWeakData, false);
  assert.equal(empty.startBar, 1);
  assert.equal(empty.endBar, 2);

  const storage = memoryStorage();
  const p = createProgress(storage);
  p.recordBarResult('o-sanctissima', 6, { wrong: true });
  p.recordBarResult('o-sanctissima', 7, { wrong: true });
  p.recordBarResult('o-sanctissima', 7, { wrong: true });
  p.recordBarResult('o-sanctissima', 7, { wrong: false, hesitated: true });

  const weak = findWeakBarRange(sanct, p.getWeakBars('o-sanctissima'));
  assert.equal(weak.hasWeakData, true);
  assert.equal(weak.weakestBar, 7);
  assert.equal(weak.startBar, 6);
  assert.equal(weak.endBar, 7);
});

test('1-tap JSON backup export/import round-trip and malformed JSON rejection', () => {
  const s1 = memoryStorage();
  const now = () => Date.UTC(2026, 11, 23, 15, 0, 0);
  const p1 = createProgress(s1, now);
  p1.setActiveHymn('veni-creator');
  p1.completeLesson(1);
  p1.completeLesson(2);
  p1.addMinutes(6);
  p1.recordBarResult('veni-creator', 2, { wrong: true });
  p1.setHymnTempo('veni-creator', 0.5);
  p1.setHymnLoop('veni-creator', { startBar: 2, endBar: 3, enabled: true });

  const exported = p1.exportJson();
  assert.equal(exported.app, 'cantores');
  assert.equal(exported.activeHymnId, 'veni-creator');

  const s2 = memoryStorage();
  const p2 = createProgress(s2, now);
  const okRes = p2.importJson(JSON.stringify(exported), HYMNS.map((h) => h.id));
  assert.equal(okRes.ok, true);
  assert.equal(p2.activeHymn(HYMNS.map((h) => h.id)), 'veni-creator');
  assert.equal(p2.isComplete(1), true);
  assert.equal(p2.isComplete(2), true);
  assert.equal(p2.getHymnTempo('veni-creator'), 0.5);
  assert.deepEqual(p2.getHymnLoop('veni-creator'), { startBar: 2, endBar: 3, enabled: true });
  assert.equal(p2.getWeakBars('veni-creator')['2'].misses, 1);
  assert.equal(p2.minutesToday(), 6);

  assert.equal(p2.importJson('{bad json').ok, false);
  assert.equal(p2.importJson(JSON.stringify({ app: 'other', data: {} })).ok, false);
  assert.equal(p2.importJson(JSON.stringify({ app: 'cantores', data: { completed: 'not-array' } })).ok, false);
});

test('live MIDI / Mic / Offline status pill state rendering', () => {
  const connected = getStatusPillState({
    midi: { state: 'connected', devices: ['Yamaha P-125'] },
    micActive: false,
    micSupported: true,
    online: true,
    swReady: true,
  });
  assert.equal(connected.midi.label, 'MIDI: Yamaha P-125');
  assert.equal(connected.midi.tone, 'ok');
  assert.equal(connected.mic.label, 'Mic: Ready');
  assert.equal(connected.offline.label, 'Offline ready');
  assert.equal(connected.offline.tone, 'ok');

  const offlineMic = getStatusPillState({
    midi: { state: 'unsupported', devices: [] },
    micActive: true,
    micSupported: true,
    online: false,
    swReady: true,
  });
  assert.equal(offlineMic.midi.label, 'MIDI: Unsupported');
  assert.equal(offlineMic.midi.tone, 'warn');
  assert.equal(offlineMic.mic.label, 'Mic: Active');
  assert.equal(offlineMic.mic.tone, 'ok');
  assert.equal(offlineMic.offline.label, 'Offline');
  assert.equal(offlineMic.offline.tone, 'warn');
});

test('PWA update banner posts SKIP_WAITING, reloads once on controllerchange, and supports dismiss', () => {
  const posted = [];
  let shown = 0;
  let hidden = 0;
  let reloads = 0;

  const ctrl = createUpdateBannerController({
    onShow: () => { shown++; },
    onHide: () => { hidden++; },
    reload: () => { reloads++; },
    hasController: () => true,
  });

  const fakeWaiting = { postMessage: (msg) => posted.push(msg) };
  ctrl.attachRegistration({ waiting: fakeWaiting });
  assert.equal(ctrl.visible, true);
  assert.equal(shown, 1);

  assert.equal(ctrl.applyUpdate(), true);
  assert.deepEqual(posted, [{ type: 'SKIP_WAITING' }]);

  assert.equal(ctrl.handleControllerChange(), true);
  assert.equal(ctrl.handleControllerChange(), false);
  assert.equal(reloads, 1);
  assert.equal(hidden, 1);

  const ctrl2 = createUpdateBannerController({ onShow: () => {}, onHide: () => {}, reload: () => {} });
  ctrl2.attachRegistration({ waiting: fakeWaiting });
  assert.equal(ctrl2.visible, true);
  ctrl2.dismiss();
  assert.equal(ctrl2.visible, false);
  assert.equal(ctrl2.dismissed, true);
});

test('SW cache version bumped to v1.1.0, handles SKIP_WAITING, and caches status.js', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.equal(sw.includes("const VERSION = 'cantores-v1.1.0';"), true);
  assert.equal(sw.includes('SKIP_WAITING'), true);
  assert.equal(sw.includes('./js/lib/status.js'), true);
  assert.equal(sw.includes('addAll(ASSETS)).then(() => self.skipWaiting())'), false);
});

test('hard rules: zero footers, zero gamification in UI, hyphens: none, zero innerHTML/alert/confirm in app.js', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'css/app.css'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');

  assert.doesNotMatch(html, /<footer\b/i);
  assert.doesNotMatch(html, /\sstyle=/i);
  assert.match(css, /hyphens:\s*none;/);
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);

  assert.doesNotMatch(app, /\.innerHTML\b/);
  assert.doesNotMatch(app, /\balert\s*\(/);
  assert.doesNotMatch(app, /\bconfirm\s*\(/);
  assert.doesNotMatch(app, /Day streak|\bXP\b|\bpoints\b|\bbadges?\b|\bmascot\b/i);
});
