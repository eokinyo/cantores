// Note helpers shared by all modules (pure, no DOM).
export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

/** "Bb4" -> 70, "C4" -> 60 */
export function noteToMidi(name) {
  const m = /^([A-G])(b|#)?(-?\d)$/.exec(name);
  if (!m) throw new Error('Bad note name: ' + name);
  return PC[m[1]] + (m[2] === 'b' ? -1 : m[2] === '#' ? 1 : 0) + (Number(m[3]) + 1) * 12;
}
export function midiToName(midi) {
  return NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}
export function midiToFreq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
export function isBlackKey(midi) { return [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12); }
/** Diatonic position (C0 = 0) used for staff placement. Accidentals share their letter's line. */
export function diatonicIndex(name) {
  const m = /^([A-G])(b|#)?(-?\d)$/.exec(name);
  return LETTERS.indexOf(m[1]) + Number(m[3]) * 7;
}
export function letterOf(name) { return name.replace(/\d+$/, '').replace('b', '\u266d'); }
