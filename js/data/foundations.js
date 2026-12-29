// Foundations track: seven Stage 0 lessons, seven public domain starter pieces, and a simplified O Sanctissima bridge.
// Kept separate from HYMNS and LESSONS so existing hymn and lesson ids stay unchanged.
import { parseTokens } from './hymns.js';
import { noteToMidi, midiToName } from '../lib/notes.js';

const WHITE = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

export const STAGE0_LESSONS = [
  {
    id: 'f01_bench', title: 'Bench height and distance', minutes: 5, diagram: 'bench',
    idea: 'Sit centred on the front half of the bench, forearms level with the keys and feet flat. Sit so your elbows are slightly in front of your body, a little back from the keys.',
    check: { type: 'self', items: ['My forearms are roughly level with the keys, and my feet are flat.', 'I sit centred, and my elbows are slightly in front of my body.'] },
  },
  {
    id: 'f02_posture', title: 'Posture and relaxed shoulders', minutes: 5, diagram: 'posture',
    idea: 'Sit tall and still, with your head over your hips. Lift your shoulders, then let them drop, and breathe normally.',
    check: { type: 'self', items: ['I sit tall, with my back straight and comfortable.', 'I raised and released my shoulders, and they feel relaxed.'] },
  },
  {
    id: 'f03_hand', title: 'Curved hand shape', minutes: 5, diagram: 'hand',
    idea: 'Curve your fingers as if you are holding a small ball. Keep the knuckles gently rounded, not flat.',
    check: { type: 'self', items: ['My right hand holds the curved ball shape above the keys.', 'My left hand holds the curved ball shape above the keys.'] },
  },
  {
    id: 'f04_fingers', title: 'Finger numbers', minutes: 5, diagram: 'fingers',
    idea: 'Each thumb is finger 1. The fingers count outward to 5, the little finger, on both hands.',
    check: { type: 'self', items: ['I lifted fingers 1 to 5, one at a time, on my right hand.', 'I lifted fingers 1 to 5, one at a time, on my left hand.'] },
  },
  {
    id: 'f05_keys', title: 'Middle C and the black keys', minutes: 5, diagram: 'keys',
    idea: 'Black keys come in groups of two and three. Every C is the white key just left of a group of two. Middle C is the C near the centre of the keyboard.',
    check: { type: 'notes', parts: [{ hand: 'rh', sequence: ['C4'] }], confirmFingers: false },
  },
  {
    id: 'f06_position', title: 'Five finger C position', minutes: 5, diagram: 'position',
    idea: 'In the C position, one finger rests on each white key from C to G. The right hand uses fingers 1 to 5. The left hand uses fingers 5 down to 1.',
    check: {
      type: 'notes',
      parts: [
        { hand: 'rh', sequence: ['C4', 'D4', 'E4', 'F4', 'G4'] },
        { hand: 'lh', sequence: ['C3', 'D3', 'E3', 'F3', 'G3'] },
      ],
      confirmFingers: true,
      confirmText: 'I used the fingers shown for each note.',
    },
  },
  {
    id: 'f07_thumb', title: 'Thumb and wrist habits', minutes: 5, diagram: 'thumb',
    idea: 'Play with the side of the thumb, near the front of the key. Keep the wrist level and loose, not dropped and not raised.',
    check: {
      type: 'notes',
      parts: [
        { hand: 'rh', sequence: ['C4', 'E4', 'G4', 'E4', 'C4'] },
        { hand: 'lh', sequence: ['C3', 'E3', 'G3', 'E3', 'C3'] },
      ],
      confirmFingers: true,
      confirmText: 'My thumbs and wrists stayed relaxed and level.',
    },
  },
];

const RAW_PIECES = [
  {
    id: 'hot_cross_buns', title: 'Hot Cross Buns', meter: '4/4',
    source: 'https://en.wikipedia.org/wiki/Hot_cross_buns',
    sourceNote: 'Traditional English tune',
    publicDomain: true, adaptation: null,
    phrases: [
      { label: 'Phrase 1', melody: 'E4(q,3) D4(q,2) C4(h,1) | E4(q,3) D4(q,2) C4(h,1)', bass: 'C3(5)' },
      { label: 'Phrase 2', melody: 'C4(q,1) C4(q,1) C4(q,1) C4(q,1) | D4(q,2) D4(q,2) D4(q,2) D4(q,2) | E4(q,3) D4(q,2) C4(h,1)', bass: 'C3(5)' },
    ],
  },
  {
    id: 'mary_lamb', title: 'Mary Had a Little Lamb', meter: '4/4',
    source: 'https://en.wikipedia.org/wiki/Mary_Had_a_Little_Lamb_%28song%29',
    sourceNote: 'Nineteenth century American song',
    publicDomain: true, adaptation: null,
    phrases: [
      { label: 'Phrase 1', melody: 'E4(q,3) D4(q,2) C4(q,1) D4(q,2) | E4(q,3) E4(q,3) E4(h,3) | D4(q,2) D4(q,2) D4(h,2) | E4(q,3) G4(q,5) G4(h,5)', bass: 'C3(5)' },
      { label: 'Phrase 2', melody: 'E4(q,3) D4(q,2) C4(q,1) D4(q,2) | E4(q,3) E4(q,3) E4(q,3) E4(q,3) | D4(q,2) D4(q,2) E4(q,3) D4(q,2) | C4(w,1)', bass: 'C3(5)' },
    ],
  },
  {
    id: 'au_clair', title: 'Au clair de la lune', meter: '4/4',
    source: 'https://en.wikipedia.org/wiki/Au_Clair_de_la_Lune',
    sourceNote: 'French folk song of the 18th century',
    publicDomain: true, adaptation: 'excerpt',
    phrases: [
      { label: 'Phrase 1', melody: 'C4(q,1) C4(q,1) C4(q,1) D4(q,2) | E4(h,3) D4(h,2) | C4(q,1) E4(q,3) D4(q,2) D4(q,2) | C4(w,1)', bass: 'C3(5)' },
      { label: 'Phrase 2', melody: 'C4(q,1) C4(q,1) C4(q,1) D4(q,2) | E4(h,3) D4(h,2) | C4(q,1) E4(q,3) D4(q,2) D4(q,2) | C4(w,1)', bass: 'C3(5)' },
    ],
  },
  {
    id: 'lightly_row', title: 'Lightly Row', meter: '4/4',
    source: 'https://en.wikipedia.org/wiki/H%C3%A4nschen_klein',
    sourceNote: 'Nineteenth century melody, also known as Hänschen klein',
    publicDomain: true, adaptation: null,
    phrases: [
      { label: 'Phrase 1', melody: 'G4(q,5) E4(q,3) E4(h,3) | F4(q,4) D4(q,2) D4(h,2) | C4(q,1) D4(q,2) E4(q,3) F4(q,4) | G4(q,5) G4(q,5) G4(h,5)', bass: 'C3(5)' },
      { label: 'Phrase 2', melody: 'G4(q,5) E4(q,3) E4(h,3) | F4(q,4) D4(q,2) D4(h,2) | C4(q,1) E4(q,3) G4(q,5) G4(q,5) | C4(w,1)', bass: 'C3(5)' },
    ],
  },
  {
    id: 'ode_to_joy', title: 'Ode to Joy', meter: '4/4',
    source: 'https://imslp.org/wiki/Symphony_No.9,_Op.125_(Beethoven,_Ludwig_van)',
    sourceNote: 'Beethoven, Symphony No. 9, 1824',
    publicDomain: true, adaptation: null,
    phrases: [
      { label: 'Phrase 1', melody: 'E4(q,3) E4(q,3) F4(q,4) G4(q,5) | G4(q,5) F4(q,4) E4(q,3) D4(q,2) | C4(q,1) C4(q,1) D4(q,2) E4(q,3) | E4(dq,3) D4(e,2) D4(h,2)', bass: 'C3(5)' },
      { label: 'Phrase 2', melody: 'E4(q,3) E4(q,3) F4(q,4) G4(q,5) | G4(q,5) F4(q,4) E4(q,3) D4(q,2) | C4(q,1) C4(q,1) D4(q,2) E4(q,3) | D4(dq,2) C4(e,1) C4(h,1)', bass: 'C3(5)' },
    ],
  },
  {
    id: 'twinkle', title: 'Twinkle, Twinkle, Little Star', meter: '4/4',
    source: 'https://en.wikipedia.org/wiki/Twinkle,_Twinkle,_Little_Star',
    sourceNote: 'French melody published in 1761',
    publicDomain: true, adaptation: null,
    phrases: [
      { label: 'Phrase 1', melody: 'C4(q,1) C4(q,1) G4(q,5) G4(q,5) | A4(q,5) A4(q,5) G4(h,5) | F4(q,4) F4(q,4) E4(q,3) E4(q,3) | D4(q,2) D4(q,2) C4(h,1)', bass: 'C3(5)', stretches: [{ step: 4, note: 'A4' }, { step: 5, note: 'A4' }] },
      { label: 'Phrase 2', melody: 'G4(q,5) G4(q,5) F4(q,4) F4(q,4) | E4(q,3) E4(q,3) D4(h,2) | G4(q,5) G4(q,5) F4(q,4) F4(q,4) | E4(q,3) E4(q,3) D4(h,2)', bass: 'G3(1)' },
      { label: 'Phrase 3', melody: 'C4(q,1) C4(q,1) G4(q,5) G4(q,5) | A4(q,5) A4(q,5) G4(h,5) | F4(q,4) F4(q,4) E4(q,3) E4(q,3) | D4(q,2) D4(q,2) C4(h,1)', bass: 'C3(5)', stretches: [{ step: 4, note: 'A4' }, { step: 5, note: 'A4' }] },
    ],
  },
  {
    id: 'amazing_grace', title: 'Amazing Grace', meter: '3/4',
    source: 'https://hymnary.org/tune/new_britain',
    sourceNote: 'New Britain tune, published 1829',
    publicDomain: true, adaptation: 'melody shared between hands', shared: true,
    phrases: [
      // True New Britain melody, all four lines, 3/4, with the opening pickup.
      // Notes below C4 are left hand in G position. C4 to G4 are right hand.
      { label: 'Line 1', melody: 'G3(q,5) | C4(h,1) E4(e,3) C4(e,1) | E4(h,3) D4(q,2) | C4(h,1) A3(q,4) | G3(h,5) G3(q,5)' },
      { label: 'Line 2', melody: 'C4(h,1) E4(e,3) C4(e,1) | E4(h,3) D4(q,2) | C4(q,1) G4(h,5)' },
      { label: 'Line 3', melody: 'E4(e,3) G4(e,5) G4(h,5) | E4(q,3) G4(e,5) E4(e,3) C4(q,1) | A3(e,4) C4(e,1) C4(q,1) D4(q,2) | C4(h,1) A3(q,4) | G3(h,5) G3(q,5)' },
      { label: 'Line 4', melody: 'C4(h,1) E4(e,3) C4(e,1) | E4(h,3) D4(q,2) | C4(dh,1)' },
    ],
  },
];

// Right hand melody of the existing O Sanctissima, with B4 and C5 brought into C4 to A4.
const BRIDGE = {
  id: 'bridge_o_sanctissima', title: 'O Sanctissima', meter: '4/4',
  source: 'README.md',
  sourceNote: "Sicilian Mariners' Hymn, traditional",
  publicDomain: true, adaptation: 'simplified',
  phrases: [
    { label: 'Phrase 1', melody: 'G4(h,4) A4(h,5) | G4.(dq,4) F4(e,3) E4(q,2) F4(q,3) | G4(h,4) A4(h,5) | G4.(dq,4) F4(e,3) E4(q,2) F4(q,3)', shifts: [{ step: 0, position: 'D4' }] },
    { label: 'Phrase 2', melody: 'G4(h,3) G4(h,3) | A4(h,5) A4(q,5) A4(q,5) | A4(h,5) A4(h,5) | G4(w,4)', shifts: [{ step: 0, position: 'D4' }] },
    { label: 'Phrase 3', melody: 'D4.(dq,2) E4(e,3) D4(q,2) E4(q,3) | F4(h,4) F4(h,4) | E4.(dq,3) F4(e,4) E4(q,3) F4(q,4) | G4(h,5) G4(h,5)', shifts: [{ step: 0, position: 'D4' }] },
    { label: 'Phrase 4', melody: 'A4(q,5) G4(q,4) A4(q,5) G4(q,4) | A4(q,5) G4(q,4) F4(q,3) E4(q,2) | F4(h,3) D4(h,1) | C4(w,1)', shifts: [{ step: 0, position: 'D4' }, { step: 8, position: 'C4' }] },
  ],
};

function letterIndex(note) {
  const m = /^([A-G])(\d)$/.exec(note);
  if (!m) throw new Error('Bad note ' + note);
  return WHITE.indexOf(m[1]) + Number(m[2]) * 7;
}

function shiftOctave(note, delta) {
  const m = /^([A-G])(\d)$/.exec(note);
  return m[1] + (Number(m[2]) + delta);
}

function mirrorFinger(finger) { return 6 - finger; }

function positionAt(events, step, fallback) {
  let pos = fallback;
  for (const ev of events) if (ev.step <= step) pos = ev.position;
  return pos;
}

function expectedFinger(note, position, hand, stretch) {
  if (stretch) return hand === 'lh' ? 1 : 5;
  const offset = letterIndex(note) - letterIndex(position);
  return hand === 'lh' ? 5 - offset : offset + 1;
}

function bassToken(bass) {
  const m = /^([A-G]\d)\(([1-5])\)$/.exec(bass);
  if (!m) throw new Error('Bad bass ' + bass);
  return { note: m[1], finger: Number(m[2]) };
}


const LH_G = { G3: 5, A3: 4, B3: 3, C4: 2 };
const RH_C = { C4: 1, D4: 2, E4: 3, F4: 4, G4: 5 };

function expandShared(def) {
  const phrases = def.phrases.map((ph, pi) => {
    const mel = parseTokens(ph.melody);
    const steps = mel.map((t) => {
      const left = t.note === 'G3' || t.note === 'A3' || t.note === 'B3';
      const rh = left ? null : { note: t.note, finger: RH_C[t.note] };
      const lh = left ? { note: t.note, finger: LH_G[t.note], beats: t.beats } : null;
      if (!left && rh.finger == null) throw new Error('No right hand finger for ' + t.note);
      if (left && lh.finger == null) throw new Error('No left hand finger for ' + t.note);
      return {
        beats: t.beats,
        rh,
        lh,
        lyric: '',
        barAfter: t.barAfter,
        stretch: false,
        rhPosition: 'C4',
        lhPosition: 'G3',
      };
    });
    return { id: 'p' + (pi + 1), label: ph.label, latin: '', translation: '', steps, shifts: [], stretches: [] };
  });
  return {
    id: def.id,
    pieceId: def.id,
    title: def.title,
    subtitle: 'Melody shared between hands',
    source: def.source,
    sourceNote: def.sourceNote,
    publicDomain: def.publicDomain,
    adaptation: def.adaptation,
    meter: def.meter,
    keySignature: 0,
    defaultBpm: 72,
    kind: 'shared',
    phrases,
  };
}

function expandPiece(def, kind) {
  const phrases = def.phrases.map((ph, pi) => {
    const mel = parseTokens(ph.melody);
    const shifts = (ph.shifts || []).map((s) => ({ ...s }));
    const stretches = ph.stretches || [];
    const bass = ph.bass ? bassToken(ph.bass) : null;
    const steps = mel.map((t, i) => {
      const stretch = stretches.some((s) => s.step === i);
      const rhPos = positionAt(shifts, i, 'C4');
      let rh = null;
      let lh = null;
      if (kind === 'lh') {
        const note = shiftOctave(t.note, -1);
        lh = { note, finger: expectedFinger(note, 'C3', 'lh', stretch), beats: t.beats };
      } else {
        rh = { note: t.note, finger: expectedFinger(t.note, rhPos, 'rh', stretch) };
        if (kind === 'both' && i === 0 && bass) {
          lh = { note: bass.note, finger: bass.finger, beats: mel.reduce((n, x) => n + x.beats, 0) };
        }
      }
      return {
        beats: t.beats,
        rh,
        lh,
        lyric: '',
        barAfter: t.barAfter,
        stretch,
        rhPosition: rhPos,
        lhPosition: kind === 'lh' ? 'C3' : null,
      };
    });
    return { id: 'p' + (pi + 1), label: ph.label, latin: '', translation: '', steps, shifts, stretches };
  });
  return {
    id: def.id + (kind === 'melody' ? '' : '_' + kind),
    pieceId: def.id,
    title: def.title,
    subtitle: def.adaptation === 'excerpt' ? 'Excerpt' : def.adaptation === 'simplified' ? 'Simplified' : '',
    source: def.source,
    sourceNote: def.sourceNote,
    publicDomain: def.publicDomain,
    adaptation: def.adaptation,
    meter: def.meter,
    keySignature: 0,
    defaultBpm: 84,
    kind,
    phrases,
  };
}

export const PIECES = RAW_PIECES.map((p) => ({
  ...p,
  positions: p.shared ? { lh: 'G3', rh: 'C4' } : { rh: 'C4', lh: 'C3' },
  variants: p.shared ? { shared: expandShared(p) } : {
    rh: expandPiece(p, 'rh'),
    lh: expandPiece(p, 'lh'),
    both: expandPiece(p, 'both'),
  },
}));

export const BRIDGE_PIECE = expandPiece(BRIDGE, 'rh');
BRIDGE_PIECE.kind = 'bridge';
BRIDGE_PIECE.id = BRIDGE.id;

const HANDS = [
  { kind: 'rh', label: 'right hand' },
  { kind: 'lh', label: 'left hand' },
  { kind: 'both', label: 'hands together' },
];

export const PATH = [
  ...STAGE0_LESSONS.map((l) => ({ id: l.id, kind: 'lesson', section: 'First steps', title: l.title, lesson: l })),
  ...PIECES.flatMap((p) => (p.shared
    ? [{
      id: p.id + '_shared',
      kind: 'piece',
      section: 'Starter pieces',
      title: p.title + ', both hands share the melody',
      pieceId: p.id,
      hand: 'both',
      adaptation: p.adaptation,
    }]
    : HANDS.map((h) => ({
      id: p.id + '_' + h.kind,
      kind: 'piece',
      section: 'Starter pieces',
      title: p.title + ', ' + h.label,
      pieceId: p.id,
      hand: h.kind,
      adaptation: p.adaptation,
    })))),
  { id: BRIDGE.id, kind: 'bridge', section: 'Bridge', title: 'O Sanctissima, melody only, simplified', hand: 'rh', adaptation: 'simplified' },
];

export const PATH_IDS = PATH.map((s) => s.id);

export function getPathStep(id) { return PATH.find((s) => s.id === id) || null; }

export function getStage0(id) { return STAGE0_LESSONS.find((l) => l.id === id) || null; }

export function variantFor(step) {
  if (step.kind === 'bridge') return BRIDGE_PIECE;
  const piece = PIECES.find((p) => p.id === step.pieceId);
  if (!piece) return null;
  return piece.variants.shared || piece.variants[step.hand] || null;
}

export function fingerFor(note, position, hand, stretch = false) {
  return expectedFinger(note, position, hand, stretch);
}

export { noteToMidi, midiToName, expectedFinger, letterIndex };
