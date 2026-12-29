// Cantores app shell: opens straight to the active hymn with A-B bar looping, tempo ladder, MIDI/mic/offline status, JSON backup/import, and PWA update banner.
import { HYMNS, getHymn, getOrderedHymns } from './data/hymns.js';
import { LESSONS, LESSON_MINUTES, getLesson } from './data/lessons.js';
import { initAudio, noteOn, noteOff, playNote, stopAll } from './lib/audio.js';
import { initMidi, midiSupported } from './lib/midi.js';
import { startMic } from './lib/pitch.js';
import { renderStaff, renderStaffSystems } from './lib/staff.js';
import { renderKeyboard, attachKeyboard, keyboardWindow } from './lib/keyboard.js';
import { Trainer, TEMPO_LADDER, findWeakBarRange, requiredNotes } from './lib/trainer.js';
import { createProgress, dayKey } from './lib/progress.js';
import { getStatusPillState, createUpdateBannerController } from './lib/status.js';
import { noteToMidi } from './lib/notes.js';
import { PATH, PATH_IDS, PIECES, getPathStep, getStage0, variantFor } from './data/foundations.js';
import { renderDiagram } from './lib/foundationsDiagrams.js';
import {
  statusOf, isUnlocked, nextStep, trackComplete, canFinishEarly, startingScreen,
  markStep, pieceRunCompletes, createNoteCheck,
  createRunProgress, noteRunEvent, noteRunAdvance, runIsComplete, phraseStartsOf, recoverRunAtStart,
  stretchHintText, shiftPromptText,
} from './lib/foundations.js';

const $ = (s, r = document) => r.querySelector(s);
const VALID_HYMN_IDS = HYMNS.map((h) => h.id);
const progress = createProgress();

const state = {
  tab: 'practice',
  practice: null,
  input: { state: midiSupported() ? 'idle' : 'unsupported', devices: [] },
  mic: null,
  online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  swReady: false,
  pressed: new Map(),
  playing: null,
  lastActivity: 0,
  stepShownAt: Date.now(),
  setupNotice: null,
  confirmReset: false,
  foundationId: null,
  lessonCheck: null,
  shiftAck: null,
  confirmFinish: false,
};

const handLabel = (h) => ({ rh: 'Right hand', lh: 'Left hand', both: 'Both hands' }[h] || 'Right hand');

// ---------- Safe DOM helpers (zero innerHTML) ----------
function el(tag, attrs = null, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') node.className = String(v);
      else if (k === 'text') node.textContent = String(v);
      else if (k === 'dataset' && typeof v === 'object') {
        for (const [dk, dv] of Object.entries(v)) {
          if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
        }
      } else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden') {
        node[k] = Boolean(v);
      } else if (k === 'value') {
        node.value = String(v);
      } else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  for (const ch of children.flat()) {
    if (ch === null || ch === undefined || ch === false) continue;
    node.appendChild(typeof ch === 'string' || typeof ch === 'number' ? document.createTextNode(String(ch)) : ch);
  }
  return node;
}

function hideEdgeKeys(wrap) {
  const host = wrap.getBoundingClientRect();
  for (const key of wrap.querySelectorAll('.key.black')) {
    const b = key.getBoundingClientRect();
    const clipped = (b.left < host.left - 0.6 && b.right > host.left + 0.6)
      || (b.right > host.right + 0.6 && b.left < host.right - 0.6);
    key.style.visibility = clipped ? 'hidden' : '';
  }
}

function isPhoneLayout() {
  return window.matchMedia('(max-width: 520px), (max-height: 500px) and (orientation: landscape)').matches;
}

// Remember the keyboard position across redraws, including redraws caused by touches.
let keyboardView = null;

function saveKeyboardView(wrap) {
  if (wrap && keyboardView) {
    keyboardView.scroll = wrap.scrollLeft;
  }
}

function centerKeyboard(wrap, hand = 'rh', fitSpan = false, next = null, owner = null) {
  if (!wrap) return;
  const svg = wrap.querySelector('.keyboard');
  if (!svg) return;
  if (!isPhoneLayout()) {
    keyboardView = null;
    svg.style.width = '';
    wrap.scrollLeft = 0;
    for (const key of wrap.querySelectorAll('.key.black')) key.style.visibility = '';
    return;
  }
  const targets = [...wrap.querySelectorAll('.target-rh, .target-lh')];
  const preferred = targets.find((k) => k.classList.contains('target-rh')) || targets[0];
  const focus = next ?? (preferred ? Number(preferred.dataset.midi) : null);
  const w = keyboardWindow({ available: wrap.clientWidth, targets: targets.map((t) => Number(t.dataset.midi)), next: focus });
  svg.style.width = (100 * w.total / w.count) + '%';
  const signature = JSON.stringify([targets.map((t) => Number(t.dataset.midi)), focus, hand, wrap.clientWidth]);
  if (keyboardView && keyboardView.owner === owner && keyboardView.signature === signature) {
    wrap.scrollLeft = keyboardView.scroll;
  } else {
    wrap.scrollLeft = w.start * wrap.clientWidth / w.count;
  }
  keyboardView = { owner, signature, scroll: wrap.scrollLeft };
  hideEdgeKeys(wrap);
  if (!wrap.dataset.edgeListening) {
    wrap.dataset.edgeListening = '1';
    wrap.addEventListener('scroll', () => {
      if (isPhoneLayout()) hideEdgeKeys(wrap);
    }, { passive: true });
    wrap.addEventListener('scrollend', () => {
      if (!isPhoneLayout()) return;
      const kb = wrap.querySelector('.keyboard');
      if (!kb) return;
      const keyWidth = kb.getBoundingClientRect().width / 19;
      const snapped = Math.round(wrap.scrollLeft / keyWidth) * keyWidth;
      if (Math.abs(snapped - wrap.scrollLeft) > 0.6) wrap.scrollLeft = snapped;
      hideEdgeKeys(wrap);
    });
  }
}

function mountSvg(container, svgString) {
  if (!container) return null;
  container.replaceChildren();
  const doc = new DOMParser().parseFromString(svgString, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') return null;
  const imported = document.importNode(root, true);
  container.appendChild(imported);
  return imported;
}

// ---------- Live Status Pill Strip ----------
function renderStatusStrip() {
  const host = $('#status-strip');
  if (!host) return;
  const micSupported = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const status = getStatusPillState({
    midi: state.input,
    micActive: Boolean(state.mic),
    micSupported,
    online: state.online,
    swReady: state.swReady,
  });
  host.replaceChildren(
    ...status.items.map((item) =>
      el('span', { class: 'status-pill ' + item.tone, dataset: { statusKey: item.key } }, item.label)
    )
  );
}

// ---------- Tabs ----------
function updateTabAria() {
  document.querySelectorAll('.tab').forEach((b) => {
    b.setAttribute('aria-current', b.dataset.tab === state.tab ? 'page' : 'false');
  });
}

function setTab(tab) {
  stopPlayback();
  state.tab = tab;
  state.confirmReset = false;
  if (tab === 'practice' && !state.practice) {
    openPractice(progress.activeHymn(VALID_HYMN_IDS));
    return;
  }
  updateTabAria();
  render();
}

// ---------- Practice ----------
function openPractice(hymnId, lesson = null) {
  initAudio();
  stopPlayback();
  const hymn = getHymn(hymnId) || getHymn(progress.activeHymn(VALID_HYMN_IDS)) || HYMNS[0];
  progress.setActiveHymn(hymn.id);
  const savedTempo = lesson ? lesson.tempo : progress.getHymnTempo(hymn.id);
  const savedLoop = lesson ? null : progress.getHymnLoop(hymn.id);
  const trainer = new Trainer(hymn, {
    mode: 'wait',
    hand: lesson ? lesson.hand : 'rh',
    tempo: savedTempo,
    phrases: lesson ? lesson.phrases : null,
    barLoop: savedLoop,
  });
  const startBar = savedLoop ? savedLoop.startBar : 1;
  const endBar = savedLoop ? Math.min(savedLoop.endBar, trainer.totalBars) : Math.min(2, trainer.totalBars);
  state.tab = 'practice';
  state.practice = {
    hymn,
    trainer,
    lesson,
    barA: startBar,
    barB: endBar,
    startedAt: Date.now(),
    message: lesson ? lesson.focus : 'Play the highlighted key. The music waits for you.',
  };
  state.lastActivity = Date.now();
  state.stepShownAt = Date.now();
  updateTabAria();
  render();
}

function applyBarLoopFromUI(enable) {
  const pr = state.practice;
  if (!pr) return;
  stopPlayback();
  const a = Math.min(pr.barA, pr.barB);
  const b = Math.max(pr.barA, pr.barB);
  pr.barA = a;
  pr.barB = b;
  if (enable) {
    pr.trainer.setBarLoop(a, b, true);
    progress.setHymnLoop(pr.hymn.id, { startBar: a, endBar: b, enabled: true });
    pr.message = a === b ? 'Looping bar ' + a + '.' : 'Looping bars ' + a + ' to ' + b + '.';
  } else {
    pr.trainer.clearBarLoop();
    progress.setHymnLoop(pr.hymn.id, null);
    pr.message = 'Bar loop off.';
  }
  state.stepShownAt = Date.now();
  render();
}

function loopWeakBars() {
  const pr = state.practice;
  if (!pr) return;
  stopPlayback();
  const weakStats = progress.getWeakBars(pr.hymn.id);
  const res = findWeakBarRange(pr.hymn, weakStats);
  pr.barA = res.startBar;
  pr.barB = res.endBar;
  pr.trainer.setBarLoop(res.startBar, res.endBar, true);
  progress.setHymnLoop(pr.hymn.id, { startBar: res.startBar, endBar: res.endBar, enabled: true });
  pr.message = res.hasWeakData
    ? 'Looping weak bars ' + res.startBar + '–' + res.endBar + ' (bar ' + res.weakestBar + ' needs focus).'
    : 'No weak bars recorded yet. Looping bars ' + res.startBar + '–' + res.endBar + ' to begin.';
  state.stepShownAt = Date.now();
  render();
}

function buildPracticeView() {
  const pr = state.practice;
  const { hymn, trainer, lesson, message } = pr;
  const p = progress.prefs;
  const ph = trainer.phrase;
  const ordered = getOrderedHymns();
  const activePct = Math.round(trainer.tempo * 100);
  const isAbLoop = Boolean(trainer.barLoop && trainer.loop);

  const hymnSelect = el(
    'select',
    {
      class: 'select',
      id: 'hymn-select',
      'aria-label': 'Active hymn',
      onChange: (e) => openPractice(e.target.value),
    },
    ordered.map((h) =>
      el('option', { value: h.id, selected: h.id === hymn.id }, h.title + (h.subtitle ? ' · ' + h.subtitle : ''))
    )
  );

  const modeSeg = el(
    'div',
    { class: 'seg', role: 'group', 'aria-label': 'Mode' },
    el('button', { type: 'button', class: 'seg-b', dataset: { mode: 'wait' }, 'aria-pressed': String(trainer.mode === 'wait') }, 'Wait'),
    el('button', { type: 'button', class: 'seg-b', dataset: { mode: 'listen' }, 'aria-pressed': String(trainer.mode === 'listen') }, 'Listen')
  );

  const sharedHands = Boolean(pr.foundationStep && hymn.kind === 'shared');
  const bridgeHands = Boolean(pr.foundationStep && pr.foundationStep.kind === 'bridge');
  const handSeg = sharedHands
    ? el('span', { class: 'chip shared-hands' }, 'Both hands share the melody')
    : bridgeHands
    ? el('span', { class: 'chip shared-hands' }, 'Right hand')
    : el(
      'div',
      { class: 'seg', role: 'group', 'aria-label': 'Hands' },
      el('button', { type: 'button', class: 'seg-b', dataset: { hand: 'rh' }, 'aria-pressed': String(trainer.hand === 'rh') }, 'Right', el('span', { class: 'hand-word' }, ' hand')),
      el('button', { type: 'button', class: 'seg-b', dataset: { hand: 'lh' }, 'aria-pressed': String(trainer.hand === 'lh') }, 'Left', el('span', { class: 'hand-word' }, ' hand')),
      el('button', { type: 'button', class: 'seg-b', dataset: { hand: 'both' }, 'aria-pressed': String(trainer.hand === 'both') }, 'Both', el('span', { class: 'hand-word' }, ' hands'))
    );

  const tempoLadder = el(
    'div',
    { class: 'bar-group', role: 'group', 'aria-label': 'Tempo ladder' },
    el('span', { class: 'bar-label' }, 'Tempo'),
    el(
      'div',
      { class: 'ladder' },
      TEMPO_LADDER.map((t) => {
        const pct = Math.round(t * 100);
        const pressed = Math.abs(trainer.tempo - t) < 0.01;
        return el(
          'button',
          {
            type: 'button',
            class: 'ladder-btn',
            dataset: { tempoStep: String(t) },
            'aria-pressed': String(pressed),
          },
          pct + '%'
        );
      })
    ),
    el('output', { id: 'tempo-out' }, activePct + '%')
  );

  const barOptions = (selectedBar) =>
    Array.from({ length: trainer.totalBars }, (_, idx) => {
      const n = idx + 1;
      return el('option', { value: String(n), selected: n === selectedBar }, 'Bar ' + n);
    });

  const barASelect = el(
    'select',
    {
      class: 'bar-select',
      id: 'bar-a',
      'aria-label': 'Loop start bar A',
      onChange: (e) => {
        pr.barA = Number(e.target.value);
        if (pr.barB < pr.barA) pr.barB = pr.barA;
        if (trainer.barLoop && trainer.loop) applyBarLoopFromUI(true);
        else render();
      },
    },
    barOptions(pr.barA)
  );

  const barBSelect = el(
    'select',
    {
      class: 'bar-select',
      id: 'bar-b',
      'aria-label': 'Loop end bar B',
      onChange: (e) => {
        pr.barB = Number(e.target.value);
        if (pr.barB < pr.barA) pr.barA = pr.barB;
        if (trainer.barLoop && trainer.loop) applyBarLoopFromUI(true);
        else render();
      },
    },
    barOptions(pr.barB)
  );

  const abLoopGroup = el(
    'div',
    { class: 'bar-group', role: 'group', 'aria-label': 'A-B bar loop' },
    el('span', { class: 'bar-label' }, 'A–B Loop'),
    barASelect,
    el('span', { class: 'sub' }, 'to'),
    barBSelect,
    el(
      'button',
      {
        type: 'button',
        class: 'btn small',
        dataset: { action: 'toggle-ab' },
        'aria-pressed': String(isAbLoop),
      },
      isAbLoop ? 'Loop On' : 'Loop Off'
    ),
    el('button', { type: 'button', class: 'btn small', dataset: { action: 'weak-bars' } }, 'Loop weak bars'),
    el('button', { type: 'button', class: 'btn small', dataset: { action: 'reset-ab' } }, 'Reset')
  );

  const navBtns = el(
    'div',
    { class: pr.foundationStep ? 'row tight' : 'row tight hymn-nav' },
    el('button', { type: 'button', class: 'btn small', dataset: { action: 'prev' }, 'aria-label': 'Previous phrase' }, '‹'),
    el('button', { type: 'button', class: 'btn small', dataset: { action: 'next' }, 'aria-label': 'Next phrase' }, '›'),
    el('button', { type: 'button', class: 'btn small', dataset: { action: 'names' }, 'aria-pressed': String(p.showNames) }, 'Names'),
    trainer.mode === 'listen'
      ? el('button', { type: 'button', class: 'btn small primary', dataset: { action: 'play' } }, state.playing ? 'Pause' : 'Play')
      : el('button', { type: 'button', class: 'btn small', dataset: { action: 'restart' } }, 'Restart')
  );

  let foundationNav = null;
  let foundationMoreNav = null;
  if (pr.foundationStep) {
    const children = Array.from(navBtns.childNodes);
    foundationNav = el('div', { class: 'row tight' });
    foundationMoreNav = el('div', { class: 'row tight' });
    children.forEach((ch) => {
      const a = ch.dataset.action;
      (a === 'restart' || a === 'play' ? foundationNav : foundationMoreNav).appendChild(ch);
    });
  }

  return el(
    'div',
    { class: 'practice' },
    el(
      'div',
      { class: 'transport' },
      el(
        'div',
        { class: 'ptitle' },
        el('span', { class: 'hymn-title' }, hymn.title + (hymn.adaptation ? ' · ' + hymn.adaptation : '')),
        el(
          'span',
          { class: 'sub', id: 'practice-sub' },
          (lesson ? 'Lesson ' + lesson.id + ' · ' : '') + ph.label + ' of ' + hymn.phrases.length
        )
      ),
      el(
        'div',
        { class: 'hymn-switcher' },
        el('span', { class: 'bar-chip', id: 'bar-chip' }, 'Bar ' + trainer.currentBarNumber + ' of ' + trainer.totalBars),
        pr.foundationStep ? null : hymnSelect
      )
    ),
    el('div', { class: 'controls' + (pr.foundationStep ? '' : ' controls-hymn') }, modeSeg, handSeg, pr.foundationStep ? foundationNav : navBtns),
    pr.foundationStep
      ? el('details', {
          class: 'practice-more',
          open: Boolean(pr.moreOpen),
          onToggle: (e) => { pr.moreOpen = e.currentTarget.open; },
          onClick: (e) => {
            if (e.target.closest('summary')) pr.moreOpen = !e.currentTarget.open;
          },
        },
          el('summary', { class: 'btn small' }, 'More'),
          el('div', { class: 'practice-bar' }, tempoLadder, abLoopGroup, foundationMoreNav))
      : el('div', { class: 'practice-bar' }, tempoLadder, abLoopGroup),
    bridgeHands ? el('p', { class: 'bridge-intro' }, 'Right hand melody. Start with your thumb on D4, the D just right of middle C, so neighbouring notes use neighbouring fingers.') : null,
    el('div', { class: 'staff-wrap', id: 'staff' }),
    el('p', { class: 'latin' }, el('em', { id: 'latin-text' }, ph.latin)),
    el('p', { class: 'message', id: 'msg' }, message),
    pr.foundationStep ? el(
      'div',
      { class: 'row' },
      currentShiftPrompt() ? el('button', { type: 'button', class: 'btn primary', dataset: { action: 'shift-ready' } }, 'Ready') : null,
      el('button', { type: 'button', class: 'btn small', dataset: { action: 'foundations-home' } }, 'Back to Foundations'),
      el('button', { type: 'button', class: 'btn small', dataset: { action: 'skip-step' } }, 'Skip this step'),
      pr.completedNow ? el('button', { type: 'button', class: 'btn primary', dataset: { action: 'next-step' } }, 'Next step') : null
    ) : null,
    el('div', { class: 'kb-wrap', id: 'kb' })
  );
}

function buildHymnsView() {
  const ordered = getOrderedHymns();
  const activeId = progress.activeHymn(VALID_HYMN_IDS);
  return el(
    'div',
    null,
    el('h1', { class: 'page-title' }, 'Hymns'),
    el(
      'div',
      { class: 'grid' },
      ordered.map((h) => {
        const acc = progress.bestAccuracy(h.id, 'rh');
        const isActive = h.id === activeId;
        const metaParts = [
          h.phrases.length + ' phrases',
          h.whiteKeysOnly ? 'white keys' : 'B♭',
        ];
        if (acc != null) metaParts.push('best ' + Math.round(acc * 100) + '%');
        if (isActive) metaParts.unshift('Active');

        return el(
          'button',
          {
            type: 'button',
            class: 'card hymn-card' + (isActive ? ' active-hymn' : ''),
            dataset: { hymn: h.id },
          },
          el('span', { class: 'eyebrow' }, h.modeOrKey + ' · ' + (h.meter === 'free' ? 'free chant' : h.meter)),
          el('span', { class: 'hymn-title' }, h.title),
          el('span', { class: 'sub' }, h.subtitle),
          el('span', { class: 'meta' }, metaParts.join(' · '))
        );
      })
    )
  );
}

function buildLessonsView() {
  return el(
    'div',
    null,
    el('h1', { class: 'page-title' }, 'Lessons'),
    el('button', { type: 'button', class: 'btn primary', dataset: { action: 'foundations-home' } }, 'Foundations'),
    el('p', { class: 'sub' }, 'The beginner path, from sitting at the piano to the hymns.'),
    el(
      'ol',
      { class: 'lesson-list' },
      LESSONS.map((l) => {
        const done = progress.isComplete(l.id);
        return el(
          'li',
          null,
          el(
            'button',
            { type: 'button', class: 'card lesson' + (done ? ' done' : ''), dataset: { lesson: String(l.id) } },
            el('span', { class: 'num' }, done ? '✓' : String(l.id)),
            el(
              'span',
              { class: 'body' },
              el('span', { class: 'lt' }, l.title),
              el('span', { class: 'sub' }, getHymn(l.hymnId).title + ' · ' + handLabel(l.hand) + ' · ' + LESSON_MINUTES + ' min')
            )
          )
        );
      })
    )
  );
}

function buildSetupView() {
  const p = progress.prefs;
  const tempoPct = Math.round(p.tempo * 100);

  const importInput = el('input', {
    type: 'file',
    id: 'import-json-input',
    class: 'sr-only',
    accept: 'application/json,.json',
    onChange: async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const res = progress.importJson(text, VALID_HYMN_IDS);
        if (res.ok) {
          state.setupNotice = {
            tone: 'ok',
            text: 'Backup restored (' + res.lessonsCount + ' lessons complete). Active hymn: ' + (getHymn(res.activeHymnId)?.title || res.activeHymnId) + '.',
          };
          state.practice = null;
        } else {
          state.setupNotice = { tone: 'err', text: res.error };
        }
      } catch {
        state.setupNotice = { tone: 'err', text: 'Could not read the selected file.' };
      }
      e.target.value = '';
      render();
    },
  });

  const makeToggle = (prefKey, label) =>
    el(
      'label',
      { class: 'toggle' },
      el('input', {
        type: 'checkbox',
        checked: Boolean(p[prefKey]),
        onChange: (e) => progress.setPref(prefKey, e.target.checked),
      }),
      el('span', null, label)
    );

  const noticeNode = state.setupNotice
    ? el('p', { class: 'inline-notice ' + state.setupNotice.tone, role: 'status' }, state.setupNotice.text)
    : null;

  const resetRow = state.confirmReset
    ? el(
        'div',
        { class: 'row reset-row' },
        el('span', { class: 'sub' }, 'Clear all practice data on this device?'),
        el('button', { type: 'button', class: 'btn danger', dataset: { action: 'confirm-reset' } }, 'Yes, reset'),
        el('button', { type: 'button', class: 'btn', dataset: { action: 'cancel-reset' } }, 'Cancel')
      )
    : el('div', { class: 'row reset-row' }, el('button', { type: 'button', class: 'btn danger', dataset: { action: 'reset' } }, 'Reset progress'));

  const tempoOutput = el('output', null, tempoPct + '%');

  return el(
    'div',
    null,
    el('h1', { class: 'page-title' }, 'Setup'),
    el(
      'section',
      { class: 'card' },
      el('h2', null, 'Your piano'),
      el('p', null, 'Connect the digital piano with a USB cable, then press Connect USB piano. Chrome and Edge on a computer or Android support Web MIDI.'),
      el(
        'div',
        { class: 'row' },
        el('button', { type: 'button', class: 'btn primary', dataset: { action: 'midi' }, disabled: !midiSupported() }, 'Connect USB piano'),
        el('button', { type: 'button', class: 'btn', dataset: { action: 'mic' } }, state.mic ? 'Stop microphone' : 'Use microphone')
      ),
      el('p', { class: 'hint' }, 'Microphone mode listens to one note at a time and works on phones and tablets. Nothing is recorded or sent anywhere.')
    ),
    el(
      'section',
      { class: 'card' },
      el('h2', null, 'Display & default tempo'),
      makeToggle('showNames', 'Show note names'),
      makeToggle('showFingers', 'Show finger numbers (1 to 5)'),
      el(
        'label',
        { class: 'range' },
        'Default tempo ',
        tempoOutput,
        el('input', {
          type: 'range',
          min: '40',
          max: '100',
          step: '5',
          value: String(tempoPct),
          onInput: (e) => {
            progress.setPref('tempo', Number(e.target.value) / 100);
            tempoOutput.textContent = e.target.value + '%';
          },
        })
      )
    ),
    el(
      'section',
      { class: 'card' },
      el('h2', null, 'Backup & progress'),
      el('p', null, 'Practice progress stays on this device. Export a JSON backup anytime or restore from an earlier file.'),
      el(
        'div',
        { class: 'row' },
        el('button', { type: 'button', class: 'btn primary', dataset: { action: 'export-json' } }, 'Export JSON'),
        el('button', { type: 'button', class: 'btn', dataset: { action: 'import-json' } }, 'Import JSON'),
        importInput
      ),
      noticeNode,
      el('p', { class: 'hint' }, 'Today’s practice: ' + Math.round(progress.minutesToday() * 10) / 10 + ' min · Lessons complete: ' + progress.data.completed.length + ' of ' + LESSONS.length + '.'),
      resetRow
    ),
    el(
      'section',
      { class: 'card' },
      el('h2', null, 'About'),
      el('p', null, 'Cantores teaches beginner piano through seven public domain Catholic hymns: Gregorian chants from the Liber Usualis (1961), the Sicilian Mariners’ Hymn (1794), and Gruber’s Stille Nacht (1818). Works offline once loaded.')
    )
  );
}


function foundationsState() { return progress.foundations(); }

function stepStatusLabel(id) {
  const st = statusOf(foundationsState(), id);
  if (st === 'done') return 'Done';
  if (st === 'skipped') return 'Skipped';
  if (isUnlocked(foundationsState(), id)) return 'Next';
  return 'Later';
}

function buildFoundationsPath() {
  const f = foundationsState();
  const next = nextStep(f);
  const sections = [];
  for (const step of PATH) {
    let sec = sections.find((x) => x.name === step.section);
    if (!sec) { sec = { name: step.section, steps: [] }; sections.push(sec); }
    sec.steps.push(step);
  }
  const goal = getOrderedHymns();
  return el(
    'div',
    { class: 'foundations' },
    el('h1', { class: 'page-title' }, 'Foundations'),
    el('p', { class: 'lead' }, 'Short steps for a first start at the piano. The hymns are the goal at the end.'),
    next
      ? el('button', { type: 'button', class: 'btn primary', dataset: { foundation: next.id } }, 'Continue')
      : null,
    canFinishEarly(f)
      ? (state.confirmFinish
        ? el('div', { class: 'row' },
            el('span', { class: 'sub' }, 'Go to the hymns now? Skipped steps stay open in this list.'),
            el('button', { type: 'button', class: 'btn primary', dataset: { action: 'finish-foundations' } }, 'Finish Foundations and go to hymns'),
            el('button', { type: 'button', class: 'btn', dataset: { action: 'cancel-finish' } }, 'Not now'))
        : el('button', { type: 'button', class: 'btn', dataset: { action: 'ask-finish' } }, 'Finish Foundations and go to hymns'))
      : null,
    sections.map((sec) => el(
      'section',
      { class: 'path-section' },
      el('h2', null, sec.name),
      sec.name === 'Starter pieces'
        ? el('div', null, PIECES.some((piece) => (piece.shared ? ['shared'] : ['rh', 'lh', 'both']).some((hand) => statusOf(f, piece.id + '_' + hand) === 'skipped'))
          ? el('p', { class: 'chip-legend' }, '– skipped') : null, el('ol', { class: 'path-list' }, PIECES.map((piece) => el('li', { class: 'card piece-row' },
            el('span', { class: 'lt' }, piece.title + (piece.adaptation ? ' · ' + piece.adaptation : '')),
            el('div', { class: 'chips' }, (piece.shared ? ['shared'] : ['rh', 'lh', 'both']).map((hand) => {
              const id = piece.id + '_' + hand;
              const st = statusOf(f, id);
              const chip = hand === 'shared' ? 'Both hands share the melody' : hand === 'rh' ? 'Right hand' : hand === 'lh' ? 'Left hand' : 'Both hands';
              return el('button', {
                type: 'button',
                class: 'chip' + (st === 'done' ? ' done' : '') + (next && next.id === id ? ' current' : ''),
                dataset: { foundation: id },
                'aria-label': piece.title + ', ' + chip + (st === 'skipped' ? ', skipped' : st === 'done' ? ', done' : ''),
              }, chip + (st === 'done' ? ' ✓' : st === 'skipped' ? ' –' : ''));
            }))
          ))))
        : el('ol', { class: 'path-list' }, sec.steps.map((step) => {
        const st = statusOf(f, step.id);
        const label = stepStatusLabel(step.id);
        return el('li', null, el(
          'button',
          {
            type: 'button',
            class: 'card path-step' + (st === 'done' ? ' done' : '') + (next && next.id === step.id ? ' current' : ''),
            dataset: { foundation: step.id },
          },
          el('span', { class: 'body' },
            el('span', { class: 'lt' }, step.title),
            el('span', { class: 'sub' }, label + (step.adaptation && !step.title.toLowerCase().includes(step.adaptation) ? ' · ' + step.adaptation : ''))
          )
        ));
      }))
    )),
    el(
      'section',
      { class: 'path-section goal' },
      el('h2', null, 'Your goal'),
      el('p', { class: 'sub' }, 'The hymns come after this path. You can open any of them now.'),
      el('div', { class: 'grid' }, goal.map((h) => el(
        'button',
        { type: 'button', class: 'card hymn-card', dataset: { hymn: h.id } },
        el('span', { class: 'hymn-title' }, h.title),
        el('span', { class: 'sub' }, h.subtitle || '')
      )))
    )
  );
}

function buildFoundationLesson(id) {
  const lesson = getStage0(id);
  const check = lesson.check;
  const lc = state.lessonCheck;
  const diagramHost = el('div', { class: 'diagram-wrap diagram-' + lesson.diagram, id: 'diagram' });
  const ticks = check.type === 'self'
    ? check.items
    : (check.confirmFingers ? [check.confirmText] : []);
  const tickNodes = ticks.map((label, i) => el(
    'label',
    { class: 'tick' },
    el('input', {
      type: 'checkbox',
      checked: Boolean(lc && lc.ticks[i]),
      onChange: (e) => { if (state.lessonCheck) { state.lessonCheck.ticks[i] = e.target.checked; render(); } },
    }),
    el('span', null, label)
  ));
  let noteStatus = null;
  if (check.type === 'notes' && lc) {
    const part = check.parts[lc.part];
    noteStatus = el('p', { class: 'message', id: 'check-msg' }, lc.message || (
      part ? 'Play ' + part.sequence.join(' ') + ' with the ' + (part.hand === 'lh' ? 'left' : 'right') + ' hand.' : 'Notes done.'
    ));
  }
  const notesDone = check.type !== 'notes' || (lc && lc.notesDone);
  const ticksDone = ticks.every((_, i) => lc && lc.ticks[i]);
  const canDone = notesDone && ticksDone;
  return el(
    'div',
    { class: 'foundation-lesson' },
    el('button', { type: 'button', class: 'btn small', dataset: { action: 'foundations-home' } }, 'Back to Foundations'),
    el('h1', { class: 'page-title' }, lesson.title),
    el('p', null, lesson.idea),
    el('p', { class: 'sub' }, 'About ' + lesson.minutes + ' minutes'),
    diagramHost,
    el('h2', null, 'Check yourself'),
    noteStatus,
    check.type === 'notes' ? el('p', { class: 'hint' }, 'Connect your piano or mic in Setup, or tap the keys below.') : null,
    check.type === 'notes' ? el('div', { class: 'row' },
      el('button', { type: 'button', class: 'btn small', dataset: { action: 'midi' } }, 'Connect USB piano'),
      el('button', { type: 'button', class: 'btn small', dataset: { action: 'mic' } }, state.mic ? 'Stop microphone' : 'Use microphone')
    ) : null,
    state.setupNotice && state.setupNotice.tone === 'err' ? el('p', { class: 'inline-notice err', role: 'status' }, state.setupNotice.text) : null,
    check.type === 'notes' ? el('div', { class: 'kb-wrap', id: 'kb' }) : null,
    tickNodes,
    el('div', { class: 'row' },
      el('button', { type: 'button', class: 'btn primary', dataset: { action: 'lesson-done' }, disabled: !canDone }, 'Mark done'),
      el('button', { type: 'button', class: 'btn', dataset: { action: 'skip-step' } }, 'Skip this step'),
      lc && lc.marked ? el('button', { type: 'button', class: 'btn primary', dataset: { action: 'next-step' } }, 'Next step') : null
    )
  );
}

function openFoundationsHome() {
  stopPlayback();
  state.tab = 'foundations';
  state.practice = null;
  state.foundationId = null;
  state.lessonCheck = null;
  updateTabAria();
  render();
}

function openFoundationStep(id) {
  const step = getPathStep(id);
  if (!step) return openFoundationsHome();
  if (step.kind === 'lesson') {
    state.tab = 'foundations';
    state.practice = null;
    state.foundationId = id;
    state.lessonCheck = { part: 0, ticks: [], notesDone: step.lesson.check.type !== 'notes', message: '', checkers: [] };
    if (step.lesson.check.type === 'notes') {
      state.lessonCheck.checkers = step.lesson.check.parts.map((part) => createNoteCheck(part.sequence));
    }
    updateTabAria();
    render();
    window.scrollTo(0, 0);
    return;
  }
  openFoundationPiece(step);
}

function openFoundationPiece(step) {
  initAudio();
  stopPlayback();
  const hymn = variantFor(step);
  const trainer = new Trainer(hymn, { mode: 'wait', hand: step.hand, tempo: 0.7 });
  const span = phraseStartsOf(hymn);
  state.tab = 'practice';
  state.foundationId = step.id;
  state.shiftAck = null;
  state.practice = {
    hymn,
    trainer,
    lesson: null,
    foundationStep: step,
    run: createRunProgress(span.total),
    phraseStarts: span.starts,
    completedNow: false,
    barA: 1,
    barB: Math.min(2, trainer.totalBars),
    startedAt: Date.now(),
    message: step.kind === 'bridge'
      ? 'Play the highlighted key. The music waits for you.'
      : 'Play the highlighted key. The music waits for you.',
  };
  state.lastActivity = Date.now();
  state.stepShownAt = Date.now();
  updateTabAria();
  render();
  window.scrollTo(0, 0);
}

function currentShiftPrompt() {
  const pr = state.practice;
  if (!pr || !pr.foundationStep || pr.foundationStep.kind !== 'bridge' || pr.trainer.done) return null;
  const ph = pr.trainer.phrase;
  const shifts = ph.shifts || [];
  const hit = shifts.find((sh) => sh.step === pr.trainer.step);
  if (!hit || pr.trainer.step === 0) return null;
  const key = pr.trainer.phraseIndex + ':' + pr.trainer.step;
  if (state.shiftAck === key) return null;
  return { key, text: shiftPromptText(hit.position) };
}

function stretchHint() {
  const pr = state.practice;
  if (!pr || pr.trainer.done) return null;
  const st = pr.trainer.currentStep;
  if (st && st.stretch) return stretchHintText(pr.trainer.hand);
  return null;
}

// ---------- Practice rendering & interaction ----------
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
  if (!state.practice || state.tab !== 'practice') return;
  const { hymn, trainer } = state.practice;
  const p = progress.prefs;
  const ph = trainer.phrase;
  const cur = trainer.done ? ph.steps.length : trainer.step;
  const st = $('#staff');
  const staffOpts = { hymn, phrase: ph, current: cur, hand: trainer.hand, showNames: p.showNames, showFingers: p.showFingers, loop: trainer.loop };
  if (st && window.matchMedia('(max-width: 520px)').matches) {
    const style = getComputedStyle(st);
    const available = st.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const systems = renderStaffSystems(staffOpts, available).svg;
    const doc = new DOMParser().parseFromString('<div xmlns="http://www.w3.org/1999/xhtml">' + systems + '</div>', 'text/html');
    st.replaceChildren(...[...doc.querySelectorAll('svg')].map((node) => document.importNode(node, true)));
    st.classList.add('staff-systems');
    st.scrollLeft = 0;
  } else {
    const r = renderStaff(staffOpts);
    if (st) st.classList.remove('staff-systems');
    const svg = mountSvg(st, r.svg);
    if (svg && st) {
      const xi = r.xs[Math.min(cur, r.xs.length - 1)];
      const rectW = svg.getBoundingClientRect().width;
      if (rectW > 0 && r.width > 0) {
        const scale = rectW / r.width;
        st.scrollLeft = Math.max(0, xi * scale - st.clientWidth / 2);
      }
    }
  }
  const kb = $('#kb');
  if (kb && kb.querySelector('.keyboard')) saveKeyboardView(kb);
  mountSvg(kb, renderKeyboard({ targets: currentTargets(), pressed: state.pressed, showNames: p.showNames, showFingers: p.showFingers }));
  centerKeyboard(kb, trainer.hand, Boolean(state.practice.foundationStep), trainer.required.find((n) => !trainer.matched.has(n)) ?? null, state.practice);
  const msgEl = $('#msg');
  if (msgEl) {
    const shift = currentShiftPrompt();
    const stretch = stretchHint();
    msgEl.textContent = shift ? shift.text : (stretch ? stretch + ' ' + state.practice.message : state.practice.message);
  }
  const sub = $('#practice-sub');
  if (sub) sub.textContent = (state.practice.lesson ? 'Lesson ' + state.practice.lesson.id + ' · ' : '') + ph.label + ' of ' + hymn.phrases.length;
  const lat = $('#latin-text');
  if (lat) lat.textContent = ph.latin;
  const chip = $('#bar-chip');
  if (chip) chip.textContent = 'Bar ' + trainer.currentBarNumber + ' of ' + trainer.totalBars;
}

function flash(midi, kind) {
  state.pressed.set(midi, kind);
  setTimeout(() => {
    if (state.pressed.get(midi) === kind) {
      state.pressed.delete(midi);
      refreshPractice();
    }
  }, 350);
}

function handleLessonNote(midi) {
  const lesson = getStage0(state.foundationId);
  const lc = state.lessonCheck;
  if (!lesson || !lc || lesson.check.type !== 'notes' || lc.notesDone) return;
  const checker = lc.checkers[lc.part];
  const res = checker.press(midi);
  if (res === 'wrong') {
    flash(midi, 'bad');
    if (lesson.id === 'f05_keys' && (midi === 48 || midi === 72)) lc.message = 'That is a C, but not the middle one. Try the C near the centre.';
    else lc.message = 'Not quite. Try the highlighted key.';
  } else if (res === 'correct' || res === 'done') {
    flash(midi, 'ok');
    if (res === 'done') {
      if (lc.part + 1 < lesson.check.parts.length) {
        lc.part += 1;
        lc.message = 'Good. Now the left hand.';
      } else {
        lc.notesDone = true;
        lc.message = lesson.check.confirmFingers ? 'Notes done. Tick the box below when you are ready.' : 'Middle C. You can mark this lesson done.';
      }
    } else {
      lc.message = 'Yes.';
    }
  }
  render();
}

function handleNoteOn(midi, velocity = 90, fromTouch = false) {
  const now = Date.now();
  state.lastActivity = now;
  if (fromTouch || state.input.state !== 'connected') noteOn(midi, velocity);
  if (state.tab === 'foundations' && state.foundationId) {
    handleLessonNote(midi);
    return;
  }
  if (!state.practice || state.tab !== 'practice') return;
  const shift = currentShiftPrompt();
  if (shift) {
    state.practice.message = shift.text;
    refreshPractice();
    return;
  }
  const pr = state.practice;
  const t = pr.trainer;
  if (t.mode !== 'wait') {
    flash(midi, 'on');
    refreshPractice();
    return;
  }
  const prevPhrase = t.phraseIndex;
  const hesitated = now - state.stepShownAt > 4000;
  const beforePhrase = t.phraseIndex;
  const beforeStep = t.step;
  const res = t.press(midi);
  if (pr.foundationStep && pr.run && (res.result === 'correct' || res.result === 'partial')) {
    if (res.result === 'correct') noteRunAdvance(pr.run, { mode: t.mode, phraseIndex: beforePhrase, stepIndex: beforeStep, phraseStarts: pr.phraseStarts });
  }
  if (res.result === 'wrong') {
    progress.recordBarResult(pr.hymn.id, res.barNumber, { wrong: true });
    flash(midi, 'bad');
    pr.message = 'Not quite. Find the highlighted key and try again.';
  } else if (res.result !== 'ignored') {
    progress.recordBarResult(pr.hymn.id, res.barNumber, { wrong: false, hesitated });
    flash(midi, 'ok');
    state.stepShownAt = now;
    if (res.event === 'finished') {
      finishRun();
      if (pr.completedNow) { render(); return; }
    }
    else if (res.event === 'ab-loop') pr.message = 'Looping back to bar ' + t.barLoop.startBar + '.';
    else if (res.event === 'phrase-loop') pr.message = 'Phrase complete. Again, a little more smoothly.';
    else if (t.phraseIndex !== prevPhrase) pr.message = 'Lovely. On to ' + t.phrase.label.toLowerCase() + '.';
    else pr.message = res.result === 'partial' ? 'Good, now the other hand.' : 'Yes.';
  }
  if (currentShiftPrompt()) render();
  else refreshPractice();
}

function handleNoteOff(midi, fromTouch = false) {
  if (fromTouch || state.input.state !== 'connected') noteOff(midi);
}

function finishRun() {
  const pr = state.practice;
  const t = pr.trainer;
  const acc = t.accuracy;
  if (pr.foundationStep) {
    const looped = Boolean(t.loop);
    const full = runIsComplete(pr.run);
    if (full && pieceRunCompletes({ mode: t.mode, hand: t.hand, intendedHand: pr.foundationStep.hand, finished: true, looped })) {
      progress.setFoundations(markStep(progress.foundations(), pr.foundationStep.id, 'done'));
      pr.completedNow = true;
      pr.message = 'Step complete.';
    } else {
      pr.message = 'Play this step in Wait Mode with the hand shown, from start to end.';
    }
    return;
  }
  progress.recordAccuracy(pr.hymn.id, t.hand, acc);
  if (pr.lesson) {
    progress.completeLesson(pr.lesson.id);
    pr.message = 'Lesson ' + pr.lesson.id + ' complete with ' + Math.round(acc * 100) + '% first try notes. ' + (t.hand !== 'both' && pr.lesson.id >= 7 ? 'Next, try Both hands.' : 'Deo gratias!');
  } else {
    pr.message = 'Hymn complete: ' + Math.round(acc * 100) + '% first try notes.';
  }
}

// ---------- Listen Mode playback ----------
function stopPlayback() {
  if (state.playing) {
    state.playing.timers.forEach(clearTimeout);
    state.playing = null;
    stopAll();
  }
}

function playRange() {
  const t = state.practice.trainer;
  initAudio();
  const { items, totalMs } = t.scheduleRange();
  const timers = [];
  items.forEach((ev) => {
    timers.push(setTimeout(() => {
      const pIdx = t.phraseList.indexOf(ev.phraseIndex);
      if (pIdx >= 0) t.pIdx = pIdx;
      t.step = ev.stepIndex;
      ev.notes.forEach((n) => playNote(n.midi, n.durMs / 1000, 80));
      refreshPractice();
    }, ev.atMs));
  });
  timers.push(setTimeout(() => {
    state.lastActivity = Date.now();
    if (t.loop) return playRange();
    if (t.pIdx + 1 < t.phraseList.length) {
      t.pIdx++;
      t.step = 0;
      return playRange();
    }
    t.step = 0;
    state.playing = null;
    render();
  }, totalMs));
  state.playing = { timers };
}

// ---------- JSON Backup Download ----------
function downloadBackup() {
  const payload = progress.exportJson();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: 'cantores-backup-' + dayKey(Date.now()) + '.json' });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  state.setupNotice = { tone: 'ok', text: 'Backup downloaded as cantores-backup-' + dayKey(Date.now()) + '.json.' };
  render();
}

// ---------- Render ----------
function render() {
  const main = $('#main');
  if (!main) return;
  const inPractice = state.tab === 'practice' && Boolean(state.practice);
  document.body.classList.toggle('in-practice', inPractice);
  renderStatusStrip();
  if (inPractice) {
    saveKeyboardView(main.querySelector('#kb'));
    main.replaceChildren(buildPracticeView());
    refreshPractice();
    return;
  }
  if (state.tab === 'foundations') {
    if (state.foundationId && getStage0(state.foundationId)) {
      saveKeyboardView(main.querySelector('#kb'));
      const view = buildFoundationLesson(state.foundationId);
      main.replaceChildren(view);
      mountSvg(view.querySelector('#diagram'), renderDiagram(getStage0(state.foundationId).diagram));
      if (view.querySelector('#kb')) {
        mountSvg(view.querySelector('#kb'), renderKeyboard({ targets: lessonTargets(), pressed: state.pressed, showNames: true, showFingers: true }));
        centerKeyboard(view.querySelector('#kb'), 'rh', false, null, state.lessonCheck);
      }
      return;
    }
    main.replaceChildren(buildFoundationsPath());
    return;
  }
  const view = {
    hymns: buildHymnsView,
    lessons: buildLessonsView,
    setup: buildSetupView,
  }[state.tab] || buildHymnsView;
  main.replaceChildren(view());
}

function lessonTargets() {
  const lesson = getStage0(state.foundationId);
  const lc = state.lessonCheck;
  const m = new Map();
  if (!lesson || !lc || lesson.check.type !== 'notes' || lc.notesDone) return m;
  const part = lesson.check.parts[lc.part];
  const checker = lc.checkers[lc.part];
  if (!part || !checker || checker.expected == null) return m;
  m.set(checker.expected, { hand: part.hand, finger: fingerHint(checker.expected) });
  return m;
}

function fingerHint(midi) {
  const names = { 48: 5, 50: 4, 52: 3, 53: 2, 55: 1, 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 };
  return names[midi] || 1;
}

// ---------- MIDI & Mic ----------
async function connectMidi() {
  await initMidi({
    onNoteOn: (m, v) => handleNoteOn(m, v),
    onNoteOff: (m) => handleNoteOff(m),
    onStatusChange: (s) => {
      state.input = s;
      progress.setPref('input', 'midi');
      renderStatusStrip();
      if (state.tab === 'setup' || state.foundationId) render();
    },
  });
}

async function toggleMic() {
  if (state.mic) {
    state.mic();
    state.mic = null;
    renderStatusStrip();
    if (state.tab === 'setup' || state.foundationId) render();
    return;
  }
  try {
    state.mic = await startMic({ onNoteDetected: (m) => handleNoteOn(m, 0) });
    progress.setPref('input', 'mic');
    state.setupNotice = null;
  } catch {
    state.setupNotice = { tone: 'err', text: 'Microphone permission is needed for microphone mode.' };
  }
  renderStatusStrip();
  if (state.tab === 'setup' || state.foundationId) render();
}

function refreshFoundationRun() {
  const pr = state.practice;
  if (!pr || !pr.foundationStep || !pr.run) return;
  recoverRunAtStart(pr.run, {
    mode: pr.trainer.mode,
    phraseIndex: pr.trainer.phraseIndex,
    stepIndex: pr.trainer.step,
  });
}

// ---------- Events ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest('button, [data-tab]');
  if (!b) return;
  if (b.dataset.tab) return setTab(b.dataset.tab);
  if (b.dataset.foundation) return openFoundationStep(b.dataset.foundation);
  if (b.dataset.hymn) return openPractice(b.dataset.hymn);
  if (b.dataset.lesson) {
    const l = getLesson(b.dataset.lesson);
    return openPractice(l.hymnId, l);
  }
  const pr = state.practice;
  if (b.dataset.mode && pr) {
    stopPlayback();
    if (pr.foundationStep && b.dataset.mode === 'listen') noteRunEvent(pr.run, 'listen');
    pr.trainer.setMode(b.dataset.mode);
    if (pr.foundationStep && b.dataset.mode === 'wait') refreshFoundationRun();
    pr.message = b.dataset.mode === 'listen'
      ? 'Press Play to hear the music at your tempo.'
      : 'Play the highlighted key. The music waits for you.';
    return render();
  }
  if (b.dataset.hand && pr) {
    if (pr.foundationStep) {
      const step = pr.foundationStep;
      if (step.kind !== 'piece' || !step.pieceId || step.id.endsWith('_shared')) return;
      const id = step.pieceId + '_' + b.dataset.hand;
      if (id !== step.id && getPathStep(id)) return openFoundationStep(id);
      return;
    }
    stopPlayback();
    pr.trainer.setHand(b.dataset.hand);
    return render();
  }
  if (b.dataset.tempoStep && pr) {
    const t = Number(b.dataset.tempoStep);
    pr.trainer.setTempo(t);
    progress.setHymnTempo(pr.hymn.id, t);
    return render();
  }
  switch (b.dataset.action) {
    case 'prev':
      if (!pr) return;
      stopPlayback();
      if (pr.foundationStep) noteRunEvent(pr.run, 'jump');
      pr.trainer.gotoPhrase(-1);
      if (pr.foundationStep) refreshFoundationRun();
      return render();
    case 'next':
      if (!pr) return;
      stopPlayback();
      if (pr.foundationStep) noteRunEvent(pr.run, 'jump');
      pr.trainer.gotoPhrase(1);
      if (pr.foundationStep) refreshFoundationRun();
      return render();
    case 'toggle-ab':
      if (!pr) return;
      if (pr.foundationStep) noteRunEvent(pr.run, 'loop');
      return applyBarLoopFromUI(!(pr.trainer.barLoop && pr.trainer.loop));
    case 'weak-bars':
      return loopWeakBars();
    case 'reset-ab':
      if (!pr) return;
      pr.barA = 1;
      pr.barB = Math.min(2, pr.trainer.totalBars);
      return applyBarLoopFromUI(false);
    case 'restart':
      if (!pr) return;
      if (pr.foundationStep) noteRunEvent(pr.run, 'restart');
      pr.trainer.restartPhrase();
      if (pr.foundationStep) refreshFoundationRun();
      state.stepShownAt = Date.now();
      return render();
    case 'names':
      progress.setPref('showNames', !progress.prefs.showNames);
      return render();
    case 'play':
      if (!pr) return;
      if (state.playing) stopPlayback();
      else playRange();
      return render();
    case 'next-step': {
      const id = state.foundationId || (state.practice && state.practice.foundationStep && state.practice.foundationStep.id);
      const idx = PATH_IDS.indexOf(id);
      const nxt = idx >= 0 ? PATH_IDS[idx + 1] : null;
      if (nxt) return openFoundationStep(nxt);
      return openFoundationsHome();
    }
    case 'foundations-home':
      return openFoundationsHome();
    case 'skip-step': {
      const id = state.foundationId || (state.practice && state.practice.foundationStep && state.practice.foundationStep.id);
      if (id) progress.setFoundations(markStep(progress.foundations(), id, 'skipped'));
      return openFoundationsHome();
    }
    case 'lesson-done': {
      const id = state.foundationId;
      if (id) progress.setFoundations(markStep(progress.foundations(), id, 'done'));
      if (state.lessonCheck) state.lessonCheck.marked = true;
      return render();
    }
    case 'ask-finish':
      state.confirmFinish = true;
      return render();
    case 'cancel-finish':
      state.confirmFinish = false;
      return render();
    case 'finish-foundations': {
      const f = progress.foundations();
      progress.setFoundations({ steps: { ...f.steps }, finished: true });
      state.confirmFinish = false;
      return openPractice(progress.activeHymn(VALID_HYMN_IDS));
    }
    case 'shift-ready':
      if (state.practice) {
        state.shiftAck = state.practice.trainer.phraseIndex + ':' + state.practice.trainer.step;
        state.practice.message = 'Play the highlighted key. The music waits for you.';
      }
      return render();
    case 'midi':
      return connectMidi();
    case 'mic':
      return toggleMic();
    case 'export-json':
      return downloadBackup();
    case 'import-json': {
      const inp = $('#import-json-input');
      if (inp) inp.click();
      return;
    }
    case 'reset':
      state.confirmReset = true;
      return render();
    case 'cancel-reset':
      state.confirmReset = false;
      return render();
    case 'confirm-reset':
      progress.reset();
      state.confirmReset = false;
      state.practice = null;
      state.setupNotice = { tone: 'ok', text: 'Progress reset on this device.' };
      return render();
  }
});

document.addEventListener('keydown', (e) => {
  if (!state.practice || state.tab !== 'practice' || e.target.matches('input, select')) return;
  const k = e.key.toLowerCase();
  if (k === ' ') {
    e.preventDefault();
    if (state.practice.trainer.mode === 'listen') {
      if (state.playing) stopPlayback();
      else playRange();
      render();
    }
  } else if (k === 'r') {
    applyBarLoopFromUI(!(state.practice.trainer.barLoop && state.practice.trainer.loop));
  } else if (k === 'arrowleft' || k === 'arrowright') {
    stopPlayback();
    state.practice.trainer.gotoPhrase(k === 'arrowleft' ? -1 : 1);
    render();
  }
});

attachKeyboard(document.getElementById('main'), {
  onDown: (m) => handleNoteOn(m, 90, true),
  onUp: (m) => handleNoteOff(m, true),
});

let lastLayoutSize = window.innerWidth + ':' + window.innerHeight;
window.addEventListener('resize', () => {
  const size = window.innerWidth + ':' + window.innerHeight;
  if (size === lastLayoutSize) return;
  lastLayoutSize = size;
  if (state.tab === 'practice' && state.practice) refreshPractice();
  else if (state.foundationId && document.querySelector('.foundation-lesson #kb')) {
    const kb = document.querySelector('.foundation-lesson #kb');
    saveKeyboardView(kb);
    centerKeyboard(kb, 'rh', false, null, state.lessonCheck);
  }
});
window.addEventListener('online', () => { state.online = true; renderStatusStrip(); });
window.addEventListener('offline', () => { state.online = false; renderStatusStrip(); });

// Count practice minutes while the practice view is open and in use.
setInterval(() => {
  if (state.practice && state.tab === 'practice' && !document.hidden && Date.now() - state.lastActivity < 45000) {
    progress.addMinutes(0.25);
  }
}, 15000);

// ---------- Calm 1-tap PWA update banner ----------
const updateBanner = $('#update-banner');
const updateRefreshBtn = $('#update-refresh');
const updateDismissBtn = $('#update-dismiss');

const updateCtrl = createUpdateBannerController({
  onShow: () => { if (updateBanner) updateBanner.hidden = false; },
  onHide: () => { if (updateBanner) updateBanner.hidden = true; },
  reload: () => window.location.reload(),
  hasController: () => Boolean(navigator.serviceWorker && navigator.serviceWorker.controller),
});

if (updateRefreshBtn) updateRefreshBtn.addEventListener('click', () => updateCtrl.applyUpdate());
if (updateDismissBtn) updateDismissBtn.addEventListener('click', () => updateCtrl.dismiss());

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.addEventListener('controllerchange', () => updateCtrl.handleControllerChange());
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    state.swReady = true;
    renderStatusStrip();
    updateCtrl.attachRegistration(reg);
  }).catch(() => {});
}

// ---------- Boot: Foundations until the track is complete ----------
if (startingScreen(progress.foundations()) === 'foundations') openFoundationsHome();
else openPractice(progress.activeHymn(VALID_HYMN_IDS));

export { requiredNotes };
