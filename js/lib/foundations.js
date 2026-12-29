// Foundations path rules: order, unlocking, skipping, completion and the starting screen. Pure.
import { PATH, PATH_IDS } from '../data/foundations.js';
import { noteToMidi } from './notes.js';

export function emptyFoundations() {
  return { steps: {}, finished: false };
}

export function statusOf(foundations, id) {
  const s = foundations && foundations.steps ? foundations.steps[id] : null;
  return s === 'done' || s === 'skipped' ? s : null;
}

export function isSettled(foundations, id) {
  return statusOf(foundations, id) !== null;
}

/** A step is unlocked when every earlier step is done or skipped. The first step is always unlocked. */
export function isUnlocked(foundations, id) {
  const idx = PATH_IDS.indexOf(id);
  if (idx < 0) return false;
  return PATH_IDS.slice(0, idx).every((prev) => isSettled(foundations, prev));
}

export function nextStep(foundations) {
  return PATH.find((s) => !isSettled(foundations, s.id)) || null;
}

export function allDone(foundations) {
  return PATH_IDS.every((id) => statusOf(foundations, id) === 'done');
}

export function allSettled(foundations) {
  return PATH_IDS.every((id) => isSettled(foundations, id));
}

export function trackComplete(foundations) {
  return Boolean(foundations && foundations.finished) || allDone(foundations);
}

/** Offer the finish choice when every step is done or skipped, but some were only skipped. */
export function canFinishEarly(foundations) {
  return allSettled(foundations) && !allDone(foundations) && !(foundations && foundations.finished);
}

export function startingScreen(foundations) {
  return trackComplete(foundations) ? 'hymn' : 'foundations';
}

export function markStep(foundations, id, status) {
  if (!PATH_IDS.includes(id) || (status !== 'done' && status !== 'skipped')) return foundations;
  const next = { steps: { ...(foundations.steps || {}) }, finished: Boolean(foundations.finished) };
  if (next.steps[id] === 'done' && status === 'skipped') return next;
  next.steps[id] = status;
  if (allDone(next)) next.finished = true;
  return next;
}

/** A piece counts only after a full Wait Mode run with the intended hand, and not from a loop. */
export function pieceRunCompletes({ mode, hand, intendedHand, finished, looped }) {
  return mode === 'wait' && hand === intendedHand && finished === true && !looped;
}

export function createNoteCheck(sequence) {
  const want = sequence.map((n) => (typeof n === 'number' ? n : noteToMidi(n)));
  let i = 0;
  return {
    get index() { return i; },
    get done() { return i >= want.length; },
    get expected() { return i < want.length ? want[i] : null; },
    press(midi) {
      if (i >= want.length) return 'ignored';
      if (midi !== want[i]) return 'wrong';
      i += 1;
      return i >= want.length ? 'done' : 'correct';
    },
  };
}

export function sanitizeFoundations(raw, validIds = PATH_IDS) {
  const out = emptyFoundations();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  if (raw.steps && typeof raw.steps === 'object' && !Array.isArray(raw.steps)) {
    for (const [id, status] of Object.entries(raw.steps)) {
      if (validIds.includes(id) && (status === 'done' || status === 'skipped')) out.steps[id] = status;
    }
  }
  out.finished = Boolean(raw.finished);
  return out;
}
