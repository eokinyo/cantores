// Practice engine: Wait Mode and Listen Mode, tempo ladder, A-B bar loop, weak-bar selection, hand modes. Pure (no DOM, no audio).
import { noteToMidi } from './notes.js';

export const MIN_TEMPO = 0.4;
export const MAX_TEMPO = 1.0;
export const TEMPO_LADDER = [0.5, 0.65, 0.75, 1.0];
export const clampTempo = (t) => Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, Math.round(Number(t) * 100) / 100 || MIN_TEMPO));

export function requiredNotes(step, hand) {
  const out = [];
  if ((hand === 'rh' || hand === 'both') && step.rh) out.push(noteToMidi(step.rh.note));
  if ((hand === 'lh' || hand === 'both') && step.lh) out.push(noteToMidi(step.lh.note));
  return out;
}

/**
 * Flatten a hymn's phrases into 1-based bars based on step.barAfter markers.
 * Each entry: { barNumber, phraseIndex, phraseId, phraseLabel, startStep, endStep }
 */
export function buildHymnBars(hymn) {
  const bars = [];
  let barNumber = 1;
  hymn.phrases.forEach((phrase, phraseIndex) => {
    let startStep = 0;
    phrase.steps.forEach((step, stepIndex) => {
      if (step.barAfter || stepIndex === phrase.steps.length - 1) {
        bars.push({
          barNumber,
          phraseIndex,
          phraseId: phrase.id,
          phraseLabel: phrase.label,
          startStep,
          endStep: stepIndex,
        });
        barNumber++;
        startStep = stepIndex + 1;
      }
    });
  });
  return bars;
}

/**
 * Select the weakest bar (or contiguous weak bar cluster up to 3 bars) from barStats.
 * barStats: { [barNumber]: { misses?: number, hesitations?: number, hits?: number } }
 */
export function findWeakBarRange(hymn, barStats = {}) {
  const bars = buildHymnBars(hymn);
  if (!bars.length) return { startBar: 1, endBar: 1, hasWeakData: false, weakestBar: 1, score: 0 };

  const scoreOf = (num) => {
    const s = barStats?.[num] || barStats?.[String(num)];
    if (!s) return 0;
    return (Number(s.misses) || 0) * 2 + (Number(s.hesitations) || 0);
  };

  let weakestBar = 1;
  let maxScore = 0;
  for (const b of bars) {
    const sc = scoreOf(b.barNumber);
    if (sc > maxScore) {
      maxScore = sc;
      weakestBar = b.barNumber;
    }
  }

  if (maxScore <= 0) {
    return {
      startBar: 1,
      endBar: Math.min(2, bars.length),
      hasWeakData: false,
      weakestBar: 1,
      score: 0,
    };
  }

  let startBar = weakestBar;
  let endBar = weakestBar;
  if (weakestBar > 1 && scoreOf(weakestBar - 1) > 0) startBar = weakestBar - 1;
  if (weakestBar < bars.length && scoreOf(weakestBar + 1) > 0 && (endBar - startBar) < 2) endBar = weakestBar + 1;

  return { startBar, endBar, hasWeakData: true, weakestBar, score: maxScore };
}

export class Trainer {
  constructor(hymn, { mode = 'wait', hand = 'rh', tempo = 1, loop = false, phrases = null, barLoop = null } = {}) {
    this.hymn = hymn;
    this.mode = mode;
    this.hand = hand;
    this.tempo = clampTempo(tempo);
    this.loop = loop;
    this.phraseList = phrases && phrases.length ? phrases : hymn.phrases.map((_, i) => i);
    this.bars = buildHymnBars(hymn);
    this.barLoop = null;
    this.pIdx = 0;
    this.step = 0;
    this.stats = { notes: 0, firstTry: 0, wrong: 0 };
    this.done = false;
    this._resetStep();
    this._skipEmpty();
    if (barLoop && barLoop.startBar != null && barLoop.endBar != null) {
      this.setBarLoop(barLoop.startBar, barLoop.endBar, barLoop.enabled !== false);
    }
  }

  get phraseIndex() { return this.phraseList[this.pIdx]; }
  get phrase() { return this.hymn.phrases[this.phraseIndex]; }
  get currentStep() { return this.phrase.steps[this.step]; }
  get required() { return this.done ? [] : requiredNotes(this.currentStep, this.hand); }
  get accuracy() { return this.stats.notes ? this.stats.firstTry / this.stats.notes : 1; }
  get totalBars() { return this.bars.length; }
  get currentBarNumber() {
    const b = this.bars.find(
      (x) => x.phraseIndex === this.phraseIndex && this.step >= x.startStep && this.step <= x.endStep
    );
    return b ? b.barNumber : 1;
  }

  bpm() { return this.hymn.defaultBpm * this.tempo; }
  stepDurationMs(step = this.currentStep) { return (step.beats * 60000) / this.bpm(); }

  setTempo(t) { this.tempo = clampTempo(t); }
  setMode(m) { this.mode = m === 'listen' ? 'listen' : 'wait'; this._resetStep(); }
  setHand(h) {
    this.hand = ['rh', 'lh', 'both'].includes(h) ? h : 'rh';
    this._resetStep();
    this._skipEmpty();
  }

  _barInfo(barNumber) {
    const clamped = Math.min(this.bars.length, Math.max(1, Math.round(Number(barNumber) || 1)));
    return this.bars[clamped - 1];
  }

  jumpToBar(barNumber) {
    const bar = this._barInfo(barNumber);
    if (!bar) return;
    let idx = this.phraseList.indexOf(bar.phraseIndex);
    if (idx < 0) {
      this.phraseList = this.hymn.phrases.map((_, i) => i);
      idx = bar.phraseIndex;
    }
    this.pIdx = idx;
    this.step = bar.startStep;
    this.done = false;
    this._resetStep();
    this._skipEmpty();
  }

  setBarLoop(startBar, endBar, enable = true) {
    if (!this.bars.length) return null;
    const rawA = Math.min(this.bars.length, Math.max(1, Math.round(Number(startBar) || 1)));
    const rawB = Math.min(this.bars.length, Math.max(1, Math.round(Number(endBar) || rawA)));
    const a = Math.min(rawA, rawB);
    const b = Math.max(rawA, rawB);
    this.barLoop = { startBar: a, endBar: b };
    this.loop = Boolean(enable);
    // Ensure phraseList covers the loop range
    const startInfo = this._barInfo(a);
    const endInfo = this._barInfo(b);
    if (this.phraseList.indexOf(startInfo.phraseIndex) < 0 || this.phraseList.indexOf(endInfo.phraseIndex) < 0) {
      this.phraseList = this.hymn.phrases.map((_, i) => i);
    }
    const curBar = this.currentBarNumber;
    if (this.done || curBar < a || curBar > b) {
      this.jumpToBar(a);
    }
    return { ...this.barLoop, enabled: this.loop };
  }

  clearBarLoop() {
    this.barLoop = null;
    this.loop = false;
  }

  _resetStep() { this.matched = new Set(); this.missed = false; }
  _skipEmpty() {
    let guard = 0;
    while (!this.done && this.required.length === 0 && guard++ < 1000) this._advance(false);
  }
  restartPhrase() {
    if (this.barLoop && this.loop) {
      this.jumpToBar(this.barLoop.startBar);
      return;
    }
    this.step = 0;
    this.done = false;
    this._resetStep();
    this._skipEmpty();
  }
  gotoPhrase(delta) {
    this.pIdx = (this.pIdx + delta + this.phraseList.length) % this.phraseList.length;
    this.step = 0;
    this.done = false;
    this._resetStep();
    this._skipEmpty();
  }

  _advance(score = true) {
    if (score) { this.stats.notes++; if (!this.missed) this.stats.firstTry++; }
    this._resetStep();

    if (this.barLoop && this.loop) {
      const startInfo = this._barInfo(this.barLoop.startBar);
      const endInfo = this._barInfo(this.barLoop.endBar);
      const atLoopEnd = this.phraseIndex === endInfo.phraseIndex && this.step >= endInfo.endStep;
      if (atLoopEnd) {
        this.pIdx = this.phraseList.indexOf(startInfo.phraseIndex);
        this.step = startInfo.startStep;
        return 'ab-loop';
      }
      this.step++;
      if (this.step >= this.phrase.steps.length) {
        this.step = 0;
        if (this.pIdx + 1 < this.phraseList.length) {
          this.pIdx++;
          return 'phrase-next';
        }
        this.pIdx = this.phraseList.indexOf(startInfo.phraseIndex);
        this.step = startInfo.startStep;
        return 'ab-loop';
      }
      return 'step';
    }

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

  /** Wait Mode input. Returns { result: 'correct'|'wrong'|'partial'|'ignored', event?, barNumber } */
  press(midi) {
    const barNumber = this.currentBarNumber;
    if (this.done || this.mode !== 'wait') return { result: 'ignored', barNumber };
    const need = this.required;
    if (!need.includes(midi)) { this.missed = true; this.stats.wrong++; return { result: 'wrong', barNumber }; }
    this.matched.add(midi);
    if (need.every((n) => this.matched.has(n))) {
      const event = this._advance(true);
      this._skipEmpty();
      return { result: 'correct', event, barNumber };
    }
    return { result: 'partial', barNumber };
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

  /**
   * Listen Mode schedule respecting active A-B bar loop (can span multiple phrases).
   * Returns { items: [{ atMs, phraseIndex, stepIndex, barNumber, notes, durMs }], totalMs }
   */
  scheduleRange() {
    const msPerBeat = 60000 / this.bpm();
    const items = [];
    let at = 0;

    if (this.barLoop && this.loop) {
      for (let b = this.barLoop.startBar; b <= this.barLoop.endBar; b++) {
        const bar = this._barInfo(b);
        const ph = this.hymn.phrases[bar.phraseIndex];
        for (let i = bar.startStep; i <= bar.endStep; i++) {
          const s = ph.steps[i];
          const notes = [];
          if ((this.hand !== 'lh') && s.rh) notes.push({ midi: noteToMidi(s.rh.note), durMs: s.beats * msPerBeat });
          if ((this.hand !== 'rh') && s.lh) notes.push({ midi: noteToMidi(s.lh.note), durMs: s.lh.beats * msPerBeat });
          const durMs = s.beats * msPerBeat;
          items.push({ atMs: at, phraseIndex: bar.phraseIndex, stepIndex: i, barNumber: b, notes, durMs });
          at += durMs;
        }
      }
      return { items, totalMs: at };
    }

    this.phrase.steps.forEach((s, i) => {
      const notes = [];
      if ((this.hand !== 'lh') && s.rh) notes.push({ midi: noteToMidi(s.rh.note), durMs: s.beats * msPerBeat });
      if ((this.hand !== 'rh') && s.lh) notes.push({ midi: noteToMidi(s.lh.note), durMs: s.lh.beats * msPerBeat });
      const durMs = s.beats * msPerBeat;
      const bar = this.bars.find((x) => x.phraseIndex === this.phraseIndex && i >= x.startStep && i <= x.endStep);
      items.push({ atMs: at, phraseIndex: this.phraseIndex, stepIndex: i, barNumber: bar ? bar.barNumber : 1, notes, durMs });
      at += durMs;
    });
    return { items, totalMs: at };
  }
}
