// Practice engine: Wait Mode and Listen Mode, tempo, phrase loop, hand modes. Pure (no DOM, no audio).
import { noteToMidi } from './notes.js';

export const MIN_TEMPO = 0.4;
export const MAX_TEMPO = 1.0;
export const clampTempo = (t) => Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, Math.round(Number(t) * 100) / 100 || MIN_TEMPO));

export function requiredNotes(step, hand) {
  const out = [];
  if ((hand === 'rh' || hand === 'both') && step.rh) out.push(noteToMidi(step.rh.note));
  if ((hand === 'lh' || hand === 'both') && step.lh) out.push(noteToMidi(step.lh.note));
  return out;
}

export class Trainer {
  constructor(hymn, { mode = 'wait', hand = 'rh', tempo = 1, loop = false, phrases = null } = {}) {
    this.hymn = hymn;
    this.mode = mode;
    this.hand = hand;
    this.tempo = clampTempo(tempo);
    this.loop = loop;
    this.phraseList = phrases && phrases.length ? phrases : hymn.phrases.map((_, i) => i);
    this.pIdx = 0;
    this.step = 0;
    this.stats = { notes: 0, firstTry: 0, wrong: 0 };
    this.done = false;
    this._resetStep();
    this._skipEmpty();
  }
  get phraseIndex() { return this.phraseList[this.pIdx]; }
  get phrase() { return this.hymn.phrases[this.phraseIndex]; }
  get currentStep() { return this.phrase.steps[this.step]; }
  get required() { return this.done ? [] : requiredNotes(this.currentStep, this.hand); }
  get accuracy() { return this.stats.notes ? this.stats.firstTry / this.stats.notes : 0; }
  setTempo(t) { this.tempo = clampTempo(t); return this.tempo; }
  setHand(h) { this.hand = h; this.restartPhrase(); }
  setMode(m) { this.mode = m; this.restartPhrase(); }
  bpm() { return this.hymn.defaultBpm * this.tempo; }
  stepDurationMs(step = this.currentStep) { return (step.beats * 60000) / this.bpm(); }
  _resetStep() { this.matched = new Set(); this.missed = false; }
  _skipEmpty() {
    let guard = 0;
    while (!this.done && this.required.length === 0 && guard++ < 1000) this._advance(false);
  }
  restartPhrase() { this.step = 0; this.done = false; this._resetStep(); this._skipEmpty(); }
  gotoPhrase(delta) {
    this.pIdx = (this.pIdx + delta + this.phraseList.length) % this.phraseList.length;
    this.restartPhrase();
  }
  _advance(score = true) {
    if (score) { this.stats.notes++; if (!this.missed) this.stats.firstTry++; }
    this._resetStep();
    this.step++;
    if (this.step >= this.phrase.steps.length) {
      this.step = 0;
      if (this.loop) return 'phrase-loop';
      if (this.pIdx + 1 < this.phraseList.length) { this.pIdx++; return 'phrase-next'; }
      this.done = true;
      return 'finished';
    }
    return 'step';
  }
  /** Wait Mode input. Returns { result: 'correct'|'wrong'|'partial'|'ignored', event? } */
  press(midi) {
    if (this.done || this.mode !== 'wait') return { result: 'ignored' };
    const need = this.required;
    if (!need.includes(midi)) { this.missed = true; this.stats.wrong++; return { result: 'wrong' }; }
    this.matched.add(midi);
    if (need.every((n) => this.matched.has(n))) {
      const event = this._advance(true);
      this._skipEmpty();
      return { result: 'correct', event };
    }
    return { result: 'partial' };
  }
  /** Listen Mode schedule for the current phrase: [{ atMs, stepIndex, notes:[{midi, durMs}] }] */
  schedule() {
    const out = [];
    let at = 0;
    const msPerBeat = 60000 / this.bpm();
    this.phrase.steps.forEach((s, i) => {
      const notes = [];
      if ((this.hand !== 'lh') && s.rh) notes.push({ midi: noteToMidi(s.rh.note), durMs: s.beats * msPerBeat });
      if ((this.hand !== 'rh') && s.lh) notes.push({ midi: noteToMidi(s.lh.note), durMs: s.lh.beats * msPerBeat });
      out.push({ atMs: at, stepIndex: i, notes });
      at += s.beats * msPerBeat;
    });
    return out;
  }
}
