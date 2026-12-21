// Cantores app shell: Today / Hymns / Lessons / Setup and the practice view.
import { HYMNS, getHymn } from './data/hymns.js';
import { LESSONS, LESSON_MINUTES, getLesson } from './data/lessons.js';
import { initAudio, noteOn, noteOff, playNote, stopAll } from './lib/audio.js';
import { initMidi, midiSupported } from './lib/midi.js';
import { startMic } from './lib/pitch.js';
import { renderStaff } from './lib/staff.js';
import { renderKeyboard, attachKeyboard } from './lib/keyboard.js';
import { Trainer, requiredNotes } from './lib/trainer.js';
import { createProgress, GOAL_MIN } from './lib/progress.js';
import { noteToMidi } from './lib/notes.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const progress = createProgress();
const state = { tab: 'today', practice: null, input: { state: 'idle', devices: [] }, mic: null, pressed: new Map(), playing: null, lastActivity: 0 };

// ---------- Tabs ----------
function setTab(tab) {
  stopPlayback();
  state.practice = null;
  state.tab = tab;
  document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  render();
}

function nextLesson() { return LESSONS.find((l) => !progress.isComplete(l.id)) || LESSONS[LESSONS.length - 1]; }

function todayView() {
  const l = nextLesson();
  const h = getHymn(l.hymnId);
  const mins = progress.minutesToday();
  const pct = Math.min(100, Math.round((mins / GOAL_MIN) * 100));
  return '<section class="hero card"><p class="eyebrow">Today\u2019s five minutes \u00b7 Lesson ' + l.id + ' of ' + LESSONS.length + '</p>'
    + '<h1>' + esc(l.title) + '</h1><p class="lead">' + esc(l.focus) + '</p>'
    + '<p class="anchor"><span class="hymn-name">' + esc(h.title) + '</span> \u00b7 ' + handLabel(l.hand) + ' \u00b7 ' + Math.round(l.tempo * 100) + '% tempo</p>'
    + '<button class="btn primary" data-lesson="' + l.id + '">Begin lesson</button></section>'
    + '<section class="stats">'
    + '<div class="card stat"><div class="ring" style="--p:' + pct + '"><span>' + Math.floor(mins) + '<small>/' + GOAL_MIN + ' min</small></span></div><p>Practice today</p></div>'
    + '<div class="card stat"><p class="big">' + progress.streak() + '</p><p>Day streak <small>(best ' + progress.bestStreak() + ')</small></p></div>'
    + '<div class="card stat"><p class="big">' + progress.data.completed.length + '<small>/' + LESSONS.length + '</small></p><p>Lessons complete</p></div>'
    + '</section>'
    + '<section class="card tip"><h2>Before you play</h2><p>Sit tall, let the forearms float level with the keys, and curve the fingers as if holding a small ball. Thumb is 1, little finger is 5.</p></section>';
}

function hymnsView() {
  return '<h1 class="page-title">Hymns</h1><div class="grid">' + HYMNS.map((h) => {
    const acc = progress.bestAccuracy(h.id, 'rh');
    return '<button class="card hymn-card" data-hymn="' + h.id + '"><span class="eyebrow">' + esc(h.modeOrKey) + ' \u00b7 ' + (h.meter === 'free' ? 'free chant' : h.meter) + '</span>'
      + '<span class="hymn-title">' + esc(h.title) + '</span><span class="sub">' + esc(h.subtitle) + '</span>'
      + '<span class="meta">' + h.phrases.length + ' phrases \u00b7 ' + '\u2022'.repeat(h.difficulty) + '<span class="faint">' + '\u2022'.repeat(3 - h.difficulty) + '</span>'
      + (h.whiteKeysOnly ? ' \u00b7 white keys' : ' \u00b7 B\u266d') + (acc != null ? ' \u00b7 best ' + Math.round(acc * 100) + '%' : '') + '</span></button>';
  }).join('') + '</div>';
}

function lessonsView() {
  return '<h1 class="page-title">Lessons</h1><ol class="lesson-list">' + LESSONS.map((l) => {
    const done = progress.isComplete(l.id);
    return '<li><button class="card lesson ' + (done ? 'done' : '') + '" data-lesson="' + l.id + '"><span class="num">' + (done ? '\u2713' : l.id) + '</span>'
      + '<span class="body"><span class="lt">' + esc(l.title) + '</span><span class="sub">' + esc(getHymn(l.hymnId).title) + ' \u00b7 ' + handLabel(l.hand) + ' \u00b7 ' + LESSON_MINUTES + ' min</span></span></button></li>';
  }).join('') + '</ol>';
}

function inputLabel() {
  const s = state.input;
  if (state.mic) return 'Microphone listening';
  if (s.state === 'connected') return 'Piano: ' + s.devices.join(', ');
  if (s.state === 'waiting') return 'MIDI ready, plug in the piano';
  if (s.state === 'unsupported') return 'No Web MIDI here, use the microphone';
  if (s.state === 'denied') return 'MIDI permission declined';
  return 'Touch keys (no piano connected)';
}

function setupView() {
  const p = progress.prefs;
  const tog = (k, label) => '<label class="toggle"><input type="checkbox" data-pref="' + k + '"' + (p[k] ? ' checked' : '') + '><span>' + label + '</span></label>';
  return '<h1 class="page-title">Setup</h1>'
    + '<section class="card"><h2>Your piano</h2><p class="status-line"><span class="pill ' + state.input.state + '">' + esc(inputLabel()) + '</span></p>'
    + '<p>Connect the digital piano with a USB cable, then press the button. Chrome and Edge on a computer or Android support Web MIDI.</p>'
    + '<div class="row"><button class="btn primary" data-action="midi"' + (midiSupported() ? '' : ' disabled') + '>Connect USB piano</button>'
    + '<button class="btn" data-action="mic">' + (state.mic ? 'Stop microphone' : 'Use microphone') + '</button></div>'
    + '<p class="hint">Microphone mode listens to one note at a time and works on phones and tablets. Nothing is recorded or sent anywhere.</p></section>'
    + '<section class="card"><h2>Display</h2>' + tog('showNames', 'Show note names') + tog('showFingers', 'Show finger numbers (1 to 5)')
    + '<label class="range">Default tempo <output>' + Math.round(p.tempo * 100) + '%</output><input type="range" min="40" max="100" step="5" value="' + Math.round(p.tempo * 100) + '" data-pref-tempo></label></section>'
    + '<section class="card"><h2>Progress</h2><p>Everything is stored only on this device.</p><button class="btn danger" data-action="reset">Reset progress</button></section>'
    + '<section class="card"><h2>About</h2><p>Cantores teaches beginner piano through seven public domain Catholic hymns: Gregorian chants from the Liber Usualis (1961), the Sicilian Mariners\u2019 Hymn (1794) and Gruber\u2019s Stille Nacht (1818). It works offline once loaded.</p></section>';
}

const handLabel = (h) => ({ rh: 'Right hand', lh: 'Left hand', both: 'Hands together' }[h]);

// ---------- Practice ----------
function openPractice(hymnId, lesson = null) {
  initAudio();
  const hymn = getHymn(hymnId);
  const trainer = new Trainer(hymn, {
    mode: 'wait', hand: lesson ? lesson.hand : 'rh', tempo: lesson ? lesson.tempo : progress.prefs.tempo, phrases: lesson ? lesson.phrases : null,
  });
  state.practice = { hymn, trainer, lesson, startedAt: Date.now(), message: lesson ? lesson.focus : 'Play the highlighted key. The music waits for you.' };
  state.lastActivity = Date.now();
  render();
}

function practiceView() {
  const { hymn, trainer, lesson, message } = state.practice;
  const p = progress.prefs;
  const ph = trainer.phrase;
  const seg = (name, val, label) => '<button class="seg-b" data-' + name + '="' + val + '" aria-pressed="' + ((name === 'mode' ? trainer.mode : trainer.hand) === val) + '">' + label + '</button>';
  return '<div class="practice">'
    + '<header class="transport"><button class="btn ghost" data-action="back" aria-label="Back">\u2190</button>'
    + '<div class="ptitle"><span class="hymn-title">' + esc(hymn.title) + '</span><span class="sub">' + (lesson ? 'Lesson ' + lesson.id + ' \u00b7 ' : '') + esc(ph.label) + ' of ' + hymn.phrases.length + '</span></div>'
    + '<span class="pill ' + (state.mic ? 'connected' : state.input.state) + '" title="Input">' + (state.mic ? 'Mic' : state.input.state === 'connected' ? 'MIDI' : 'Touch') + '</span></header>'
    + '<div class="controls">'
    + '<div class="seg" role="group" aria-label="Mode">' + seg('mode', 'wait', 'Wait') + seg('mode', 'listen', 'Listen') + '</div>'
    + '<div class="seg" role="group" aria-label="Hands">' + seg('hand', 'rh', 'RH') + seg('hand', 'lh', 'LH') + seg('hand', 'both', 'Both') + '</div>'
    + '<label class="tempo">Tempo <output>' + Math.round(trainer.tempo * 100) + '%</output><input type="range" min="40" max="100" step="5" value="' + Math.round(trainer.tempo * 100) + '" data-tempo></label>'
    + '<div class="row tight"><button class="btn small" data-action="prev" aria-label="Previous phrase">\u2039</button>'
    + '<button class="btn small" data-action="loop" aria-pressed="' + trainer.loop + '">Loop</button>'
    + '<button class="btn small" data-action="next" aria-label="Next phrase">\u203a</button>'
    + '<button class="btn small" data-action="names" aria-pressed="' + p.showNames + '">Names</button>'
    + (trainer.mode === 'listen' ? '<button class="btn small primary" data-action="play">' + (state.playing ? 'Pause' : 'Play') + '</button>' : '<button class="btn small" data-action="restart">Restart</button>')
    + '</div></div>'
    + '<div class="staff-wrap" id="staff">' + renderStaff({ hymn, phrase: ph, current: trainer.done ? ph.steps.length : trainer.step, hand: trainer.hand, showNames: p.showNames, showFingers: p.showFingers, loop: trainer.loop }).svg + '</div>'
    + '<p class="latin"><em>' + esc(ph.latin) + '</em></p>'
    + '<p class="message" id="msg">' + esc(message) + '</p>'
    + '<div class="kb-wrap" id="kb"></div></div>';
}

function currentTargets() {
  const t = state.practice.trainer;
  const m = new Map();
  if (t.done) return m;
  const s = t.currentStep;
  if (t.hand !== 'rh' && s.lh) m.set(noteToMidi(s.lh.note), { hand: 'lh', finger: s.lh.finger });
  if (t.hand !== 'lh' && s.rh) m.set(noteToMidi(s.rh.note), { hand: 'rh', finger: s.rh.finger });
  return m;
}

function refreshPractice() {
  if (!state.practice) return;
  const { hymn, trainer } = state.practice;
  const p = progress.prefs;
  const ph = trainer.phrase;
  const cur = trainer.done ? ph.steps.length : trainer.step;
  const r = renderStaff({ hymn, phrase: ph, current: cur, hand: trainer.hand, showNames: p.showNames, showFingers: p.showFingers, loop: trainer.loop });
  const st = $('#staff');
  st.innerHTML = r.svg;
  const svg = st.firstChild;
  const xi = r.xs[Math.min(cur, r.xs.length - 1)];
  const scale = svg.getBoundingClientRect().width / r.width;
  st.scrollLeft = Math.max(0, xi * scale - st.clientWidth / 2);
  $('#kb').innerHTML = renderKeyboard({ targets: currentTargets(), pressed: state.pressed, showNames: p.showNames, showFingers: p.showFingers });
  $('#msg').textContent = state.practice.message;
  const sub = $('.ptitle .sub');
  if (sub) sub.textContent = (state.practice.lesson ? 'Lesson ' + state.practice.lesson.id + ' \u00b7 ' : '') + ph.label + ' of ' + hymn.phrases.length;
  const lat = $('.latin em');
  if (lat) lat.textContent = ph.latin;
}

function flash(midi, kind) {
  state.pressed.set(midi, kind);
  setTimeout(() => { if (state.pressed.get(midi) === kind) { state.pressed.delete(midi); refreshPractice(); } }, 350);
}

function handleNoteOn(midi, velocity = 90, fromTouch = false) {
  state.lastActivity = Date.now();
  if (fromTouch || state.input.state !== 'connected') noteOn(midi, velocity); // the piano plays itself
  if (!state.practice) return;
  const pr = state.practice;
  const t = pr.trainer;
  if (t.mode !== 'wait') { flash(midi, 'on'); refreshPractice(); return; }
  const prevPhrase = t.phraseIndex;
  const res = t.press(midi);
  if (res.result === 'wrong') { flash(midi, 'bad'); pr.message = 'Not quite. Find the highlighted key and try again.'; }
  else if (res.result !== 'ignored') {
    flash(midi, 'ok');
    if (res.event === 'finished') finishRun();
    else if (res.event === 'phrase-loop') pr.message = 'Phrase complete. Again, a little more smoothly.';
    else if (t.phraseIndex !== prevPhrase) pr.message = 'Lovely. On to ' + t.phrase.label.toLowerCase() + '.';
    else pr.message = res.result === 'partial' ? 'Good, now the other hand.' : 'Yes.';
  }
  refreshPractice();
}
function handleNoteOff(midi, fromTouch = false) { if (fromTouch || state.input.state !== 'connected') noteOff(midi); }

function finishRun() {
  const pr = state.practice;
  const t = pr.trainer;
  const acc = t.accuracy;
  progress.recordAccuracy(pr.hymn.id, t.hand, acc);
  if (pr.lesson) {
    progress.completeLesson(pr.lesson.id);
    pr.message = 'Lesson ' + pr.lesson.id + ' complete with ' + Math.round(acc * 100) + '% first try notes. ' + (t.hand !== 'both' && pr.lesson.id >= 7 ? 'Next, try Both hands.' : 'Deo gratias!');
  } else pr.message = 'Hymn complete: ' + Math.round(acc * 100) + '% first try notes.';
}

// Listen mode playback
function stopPlayback() {
  if (state.playing) { state.playing.timers.forEach(clearTimeout); state.playing = null; stopAll(); }
}
function playPhrase() {
  const t = state.practice.trainer;
  initAudio();
  const sched = t.schedule();
  const timers = [];
  sched.forEach((ev) => timers.push(setTimeout(() => {
    t.step = ev.stepIndex;
    ev.notes.forEach((n) => playNote(n.midi, n.durMs / 1000, 80));
    refreshPractice();
  }, ev.atMs)));
  const end = sched.length ? sched[sched.length - 1].atMs + t.stepDurationMs(t.phrase.steps[sched.length - 1]) : 0;
  timers.push(setTimeout(() => {
    state.lastActivity = Date.now();
    if (t.loop) return playPhrase();
    if (t.pIdx + 1 < t.phraseList.length) { t.pIdx++; t.step = 0; return playPhrase(); }
    t.step = 0; state.playing = null; render();
  }, end));
  state.playing = { timers };
}

// ---------- Render & events ----------
function render() {
  const main = $('#main');
  document.body.classList.toggle('in-practice', !!state.practice);
  if (state.practice) { main.innerHTML = practiceView(); refreshPractice(); return; }
  main.innerHTML = { today: todayView, hymns: hymnsView, lessons: lessonsView, setup: setupView }[state.tab]();
}

async function connectMidi() {
  await initMidi({
    onNoteOn: (m, v) => handleNoteOn(m, v),
    onNoteOff: (m) => handleNoteOff(m),
    onStatusChange: (s) => { state.input = s; progress.setPref('input', 'midi'); if (!state.practice) render(); },
  });
}
async function toggleMic() {
  if (state.mic) { state.mic(); state.mic = null; render(); return; }
  try {
    state.mic = await startMic({ onNoteDetected: (m) => handleNoteOn(m, 0) });
    progress.setPref('input', 'mic');
  } catch { alert('Microphone permission is needed for microphone mode.'); }
  render();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button, [data-tab]');
  if (!b) return;
  if (b.dataset.tab) return setTab(b.dataset.tab);
  if (b.dataset.hymn) return openPractice(b.dataset.hymn);
  if (b.dataset.lesson) { const l = getLesson(b.dataset.lesson); return openPractice(l.hymnId, l); }
  const pr = state.practice;
  if (b.dataset.mode && pr) { stopPlayback(); pr.trainer.setMode(b.dataset.mode); pr.message = b.dataset.mode === 'listen' ? 'Press Play to hear the phrase at your tempo.' : 'Play the highlighted key. The music waits for you.'; return render(); }
  if (b.dataset.hand && pr) { stopPlayback(); pr.trainer.setHand(b.dataset.hand); return render(); }
  switch (b.dataset.action) {
    case 'back': return setTab(state.tab);
    case 'prev': stopPlayback(); pr.trainer.gotoPhrase(-1); return render();
    case 'next': stopPlayback(); pr.trainer.gotoPhrase(1); return render();
    case 'loop': pr.trainer.loop = !pr.trainer.loop; return render();
    case 'restart': pr.trainer.restartPhrase(); return render();
    case 'names': progress.setPref('showNames', !progress.prefs.showNames); return render();
    case 'play': if (state.playing) stopPlayback(); else playPhrase(); return render();
    case 'midi': return connectMidi();
    case 'mic': return toggleMic();
    case 'reset': if (confirm('Reset all progress on this device?')) { progress.reset(); render(); } return;
  }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.pref) { progress.setPref(el.dataset.pref, el.checked); return; }
  if ('prefTempo' in el.dataset) { progress.setPref('tempo', Number(el.value) / 100); el.previousElementSibling.textContent = el.value + '%'; return; }
  if ('tempo' in el.dataset && state.practice) { state.practice.trainer.setTempo(Number(el.value) / 100); el.previousElementSibling.textContent = el.value + '%'; }
});
document.addEventListener('keydown', (e) => {
  if (!state.practice || e.target.matches('input')) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); if (state.practice.trainer.mode === 'listen') { if (state.playing) stopPlayback(); else playPhrase(); render(); } }
  else if (k === 'r') { state.practice.trainer.loop = !state.practice.trainer.loop; render(); }
  else if (k === 'arrowleft' || k === 'arrowright') { stopPlayback(); state.practice.trainer.gotoPhrase(k === 'arrowleft' ? -1 : 1); render(); }
});

attachKeyboard(document.getElementById('main'), {
  onDown: (m) => handleNoteOn(m, 90, true),
  onUp: (m) => handleNoteOff(m, true),
});

// Count practice minutes while the practice view is open and in use.
setInterval(() => {
  if (state.practice && !document.hidden && Date.now() - state.lastActivity < 45000) progress.addMinutes(0.25);
}, 15000);

if (!midiSupported()) state.input = { state: 'unsupported', devices: [] };
render();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
export { requiredNotes };
