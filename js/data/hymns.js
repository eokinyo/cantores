// Seven public domain hymns, verified in Stage 1 (see README for sources).
// Notes are written compactly and expanded by buildHymn() into the step schema:
// { beats, rh: {note, finger} | null, lh: {note, finger, beats} | null, lyric, barAfter }
const DUR = { q: 1, h: 2, e: 0.5, dq: 1.5, dh: 3, w: 4 };
const TOKEN = /^([A-G]b?\d)\.?\((?:(q|h|e|dq|dh|w),)?([1-5])\)$/;

export function parseTokens(str) {
  const out = [];
  for (const bar of str.split('|')) {
    const toks = bar.trim().split(/\s+/).filter(Boolean);
    toks.forEach((t, i) => {
      const m = TOKEN.exec(t);
      if (!m) throw new Error('Bad token ' + t);
      out.push({ note: m[1], beats: m[2] ? DUR[m[2]] : 1, finger: Number(m[3]), barAfter: i === toks.length - 1 });
    });
  }
  return out;
}

const VOWELS = 'aeiouyäöüáéíóúAEIOUYÄÖÜ';
/** Rough syllable splitter (Latin/German). Used only when the count matches the notes exactly. */
export function syllabify(text) {
  const words = text.replace(/[!?,.;:]/g, ' ').split(/\s+/).filter(Boolean);
  const sylls = [];
  for (const w of words) {
    const s = w.replace(/qu/gi, (q) => q[0] + '\u0001');
    const groups = [];
    let cur = '';
    for (let i = 0; i < s.length; i++) {
      cur += s[i];
      const isV = VOWELS.includes(s[i]);
      const next = s[i + 1] || '';
      const diph = isV && /^(ae|oe|au|ei|ie|eu)$/i.test(s[i] + next);
      if (isV && !diph) {
        // look ahead: consonant cluster before next vowel
        let j = i + 1;
        while (j < s.length && !VOWELS.includes(s[j])) j++;
        if (j >= s.length) { cur += s.slice(i + 1); i = s.length; groups.push(cur); cur = ''; break; }
        const cluster = s.slice(i + 1, j);
        const keep = cluster.length > 1 ? cluster.slice(0, cluster.length - 1) : '';
        cur += keep; i += keep.length;
        groups.push(cur); cur = '';
      }
    }
    if (cur) { if (groups.length) groups[groups.length - 1] += cur; else groups.push(cur); }
    groups.forEach((g, k) => sylls.push(g.replace(/\u0001/g, 'u') + (k < groups.length - 1 ? '-' : '')));
  }
  return sylls;
}

function buildPhrase(def, idx, measured) {
  const rh = parseTokens(def.rh);
  const steps = rh.map((t) => ({ beats: t.beats, rh: { note: t.note, finger: t.finger }, lh: null, lyric: '', barAfter: t.barAfter }));
  const starts = [];
  let acc = 0;
  for (const s of steps) { starts.push(acc); acc += s.beats; }
  const lhToks = def.lh.split(/\u2192|\|/).flatMap((x) => x.trim().split(/\s+/)).filter(Boolean)
    .map((t) => { const m = TOKEN.exec(t); if (!m) throw new Error('Bad LH ' + t); return { note: m[1], beats: m[2] ? DUR[m[2]] : null, finger: Number(m[3]) }; });
  const placed = [];
  if (measured) {
    let lhStart = 0;
    for (const t of lhToks) {
      let k = starts.findIndex((s) => s >= lhStart - 1e-9);
      if (k < 0) k = steps.length - 1;
      placed.push({ k, t });
      lhStart += t.beats;
    }
  } else {
    lhToks.forEach((t, n) => placed.push({ k: Math.floor((n * steps.length) / lhToks.length), t }));
  }
  placed.forEach(({ k, t }, n) => {
    const endK = n + 1 < placed.length ? placed[n + 1].k : steps.length;
    const sustain = starts[endK - 1] + steps[endK - 1].beats - starts[k];
    steps[k].lh = { note: t.note, finger: t.finger, beats: sustain };
  });
  const sy = syllabify(def.latin.split(' / ')[0]);
  if (sy.length === steps.length) steps.forEach((s, i) => (s.lyric = sy[i]));
  steps[steps.length - 1].barAfter = true;
  return { id: 'p' + (idx + 1), label: def.label || 'Phrase ' + (idx + 1), latin: def.latin, translation: def.translation || '', steps };
}

function buildHymn(h) {
  const measured = !!h.meter && h.meter !== 'free';
  return { ...h, phrases: h.phrases.map((p, i) => buildPhrase(p, i, measured)) };
}

const RAW = [
  {
    id: 'o-sanctissima', title: 'O Sanctissima', subtitle: 'O piissima', source: "Sicilian Mariners' Hymn (1794); Elias Howe, Musician's Companion (1842), MIT ABC archive",
    modeOrKey: 'C major', meter: '4/4', defaultBpm: 84, difficulty: 1, keySignature: 0, whiteKeysOnly: true,
    phrases: [
      { latin: 'O sanctissima, o piissima', rh: 'G4(h,3) A4(h,4) | G4.(dq,3) F4(e,2) E4(q,1) F4(q,2) | G4(h,3) A4(h,4) | G4.(dq,3) F4(e,2) E4(q,1) F4(q,2)', lh: 'C3(w,5) | C3(w,5) | C3(w,5) | C3(w,5)' },
      { latin: 'Dulcis Virgo Maria!', rh: 'G4(h,2) G4(h,2) | A4(h,3) B4(q,4) C5(q,5) | B4(h,4) A4(h,3) | G4(w,2)', lh: 'C3(w,5) | F3(h,2) D3(h,4) | G3(w,1) | G3(w,1)' },
      { latin: 'Mater amata, intemerata', rh: 'D4.(dq,2) E4(e,3) D4(q,2) E4(q,3) | F4(h,4) F4(h,4) | E4.(dq,3) F4(e,4) E4(q,3) F4(q,4) | G4(h,5) G4(h,5)', lh: 'G3(w,1) | G3(w,1) | C3(w,5) | C3(w,5)' },
      { latin: 'Ora, ora pro nobis!', rh: 'C5(q,5) B4(q,4) A4(q,3) G4(q,2) | A4(q,4) G4(q,3) F4(q,2) E4(q,1) | F4(h,3) D4(h,2) | C4(w,1)', lh: 'C3(w,5) | F3(h,2) C3(h,5) | G3(w,1) | C3(w,5)' },
    ],
  },
  {
    id: 'salve-regina', title: 'Salve Regina', subtitle: 'Simple tone', source: 'Liber Usualis (1961) p. 279; GregoBase #2435',
    modeOrKey: 'Mode V (on C)', meter: 'free', defaultBpm: 78, difficulty: 2, keySignature: 0, whiteKeysOnly: true,
    phrases: [
      { latin: 'Salve, Regina', rh: 'C4(1) E4(2) G4(3) A4(4) G4(h,3)', lh: 'C3(5)' },
      { latin: 'mater misericordiae', rh: 'A4(3) C5(5) B4(4) A4(3) G4(2) A4(3) G4(2) G4(h,2)', lh: 'G3(1)' },
      { latin: 'Vita, dulcedo, et spes nostra, salve', rh: 'C5(5) G4(2) A4(3) F4(1) F4(1) D4(h,2) | E4(3) F4(4) G4(5) E4(3) E4(3) D4(2) C4(h,1)', lh: 'F3(2) → D3(4) → G3(1) → C3(5)' },
      { latin: 'Ad te clamamus, exsules, filii Hevae', rh: 'G4(2) A4(3) B4(4) C5(5) G4(h,2) | A4(3) B4(4) C5(5) B4(4) A4(3) G4(2) A4(3) G4(h,2)', lh: 'C3(5) → G3(1)' },
      { latin: 'Ad te suspiramus, gementes et flentes in hac lacrimarum valle', rh: 'C5(5) G4(2) A4(3) F4(2) D4(1) E4(h,2) | E4(2) G4(3) A4(4) C5(5) A4(4) G4(h,3) | A4(4) G4(3) F4(2) E4(1) D4(2) E4(3) D4(2) C4(h,1)', lh: 'F3(2) → C3(5) → G3(1) → C3(5)' },
      { latin: 'Eia ergo, Advocata nostra', rh: 'G4(2) A4(3) B4(4) C5(5) G4(2) A4(3) C5(5) B4(4) A4(3) G4(h,2)', lh: 'C3(5) → G3(1)' },
      { latin: 'illos tuos misericordes oculos ad nos converte', rh: 'C5(5) G4(2) A4(3) F4(2) D4(1) E4(2) F4(3) G4(4) F4(3) A4(5) G4(4) G4(4) F4(3) E4(2) D4(1) E4(2) D4(1) C4(h,1)', lh: 'F3(2) → C3(5) → G3(1) → C3(5)' },
      { latin: 'Et Jesum, benedictum fructum ventris tui, nobis post hoc exsilium ostende', rh: 'G4(2) A4(3) B4(4) C5(5) C5(5) B4(4) G4(2) A4(3) G4(2) G4(2) A4(3) C5(5) B4(4) A4(3) G4(h,2) | C4(1) G4(3) A4(4) C5(5) B4(4) A4(3) G4(2) E4(1) F4(2) E4(1) D4(2) C4(h,1)', lh: 'C3(5) → G3(1) → C3(5)' },
      { latin: 'O clemens, O pia, O dulcis Virgo Maria', rh: 'E4(2) F4(3) G4(4) E4(2) E4(2) C4(h,1) | G4(2) A4(3) B4(4) C5(5) B4(4) A4(3) G4(h,2) | C5(5) C5(5) C5(5) G4(2) A4(3) F4(2) F4(2) D4(1) E4(2) F4(3) G4(h,4) | C4(1) F4(4) E4(3) D4(2) C4(1) C4(h,1)', lh: 'C3(5) → G3(1) → F3(2) → C3(5)' },
    ],
  },
  {
    id: 'tantum-ergo', title: 'Tantum Ergo', subtitle: 'Pange Lingua, Mode III', source: 'Liber Usualis (1961) p. 957; GregoBase #1310',
    modeOrKey: 'Mode III (Phrygian on E)', meter: 'free', defaultBpm: 76, difficulty: 2, keySignature: 0, whiteKeysOnly: true,
    phrases: [
      { latin: 'Pange lingua gloriosi / Tantum ergo Sacramentum', rh: 'E4(2) E4(2) F4(3) E4(2) D4(1) G4(3) G4(3) A4(4) C5(5) C5(h,5)', lh: 'E3(3) → C3(5)' },
      { latin: 'Corporis mysterium / Veneremur cernui', rh: 'C5(4) D5(5) C5(4) C5(4) B4(3) A4(2) C5(4) B4(3) A4(2) G4(h,1)', lh: 'A3(1) → G3(2)' },
      { latin: 'Sanguinisque pretiosi / Et antiquum documentum', rh: 'G4(1) A4(2) C5(4) B4(3) A4(2) G4(1) A4(2) G4(h,1)', lh: 'C3(5) → G3(1)' },
      { latin: 'Quem in mundi pretium / Novo cedat ritui', rh: 'A4(3) B4(4) G4(2) G4(2) E4(1) A4(3) A4(3) D4(h,1)', lh: 'A3(1) → D3(4)' },
      { latin: 'Fructus ventris generosi / Praestet fides supplementum', rh: 'E4(1) G4(2) G4(2) E4(1) G4(2) A4(3) A4(3) G4(h,2)', lh: 'C3(5) → G3(1)' },
      { latin: 'Rex effudit gentium / Sensuum defectui', rh: 'A4(4) B4(5) G4(3) A4(4) G4(3) F4(2) E4(1) D4(2) E4(h,3)', lh: 'F3(2) → E3(3)' },
    ],
  },
  {
    id: 'alma-redemptoris', title: 'Alma Redemptoris Mater', subtitle: 'Simple tone', source: 'Liber Usualis (1961) p. 277; GregoBase #1851',
    modeOrKey: 'Mode V (on C)', meter: 'free', defaultBpm: 76, difficulty: 2, keySignature: 0, whiteKeysOnly: true,
    phrases: [
      { latin: 'Alma Redemptoris Mater', rh: 'C4(1) E4(2) F4(3) G4(4) A4(5) G4(h,4) | G4(2) G4(2) A4(3) B4(4) C5(5) G4(h,2)', lh: 'C3(5) → G3(1)' },
      { latin: 'quae pervia caeli porta manes, Et stella maris', rh: 'E4(2) E4(2) E4(2) F4(3) E4(2) D4(1) E4(2) F4(3) A4(5) G4(h,4) | A4(3) C5(5) B4(4) A4(3) G4(h,2)', lh: 'C3(5) → G3(1)' },
      { latin: 'succurre cadenti, surgere qui curat populo', rh: 'E4(2) F4(3) E4(2) D4(1) E4(2) G4(h,4) | E4(1) F4(2) G4(3) A4(4) C5(5) B4(4) D5(5) C5(4) C5(h,4)', lh: 'C3(5) → F3(2) → C3(5)' },
      { latin: 'Tu quae genuisti, natura mirante, tuum sanctum Genitorem', rh: 'C5(4) B4(3) C5(4) C5(4) D5(5) G4(h,1) | C5(5) B4(4) A4(3) G4(2) F4(1) E4(h,2) | E4(1) E4(1) A4(4) G4(3) F4(2) E4(1) D4(2) E4(3) F4(4) E4(h,3)', lh: 'C3(5) → G3(1) → A3(1) → E3(3)' },
      { latin: 'Virgo prius ac posterius, Gabrielis ab ore sumens illud Ave, peccatorum miserere', rh: 'C5(5) B4(4) A4(3) G4(2) A4(3) G4(2) E4(1) F4(2) G4(h,3) | A4(3) A4(3) C5(5) A4(3) G4(2) F4(1) E4(h,2) | F4(2) E4(1) G4(3) G4(3) A4(4) G4(h,3) | C5(5) B4(4) C5(5) A4(3) G4(2) A4(3) F4(2) E4(1) D4(2) C4(h,1)', lh: 'C3(5) → F3(2) → G3(1) → C3(5)' },
    ],
  },
  {
    id: 'veni-creator', title: 'Veni Creator Spiritus', subtitle: 'Mode VIII', source: 'Liber Usualis (1961) p. 885; GregoBase #2923',
    modeOrKey: 'Mode VIII (Hypomixolydian on G)', meter: 'free', defaultBpm: 76, difficulty: 2, keySignature: 0, whiteKeysOnly: true,
    phrases: [
      { latin: 'Veni Creator Spiritus', rh: 'G4(2) A4(3) G4(2) F4(1) G4(2) A4(3) G4(2) C5(4) D5(5) C5(h,4)', lh: 'G3(1) → C3(5)' },
      { latin: 'Mentes tuorum visita', rh: 'C5(3) G4(1) A4(2) C5(3) D5(4) C5(3) D5(4) E5(5) D5(h,4)', lh: 'C3(5) → G3(1)' },
      { latin: 'Imple superna gratia', rh: 'C5(3) D5(4) E5(5) C5(3) B4(2) A4(1) G4(2) C5(4) D5(5) G4(1) A4(2) C5(h,4)', lh: 'C3(5) → G3(1) → C3(5)' },
      { latin: 'Quae tu creasti pectora', rh: 'B4(4) C5(5) A4(3) G4(2) F4(1) A4(3) A4(3) B4(4) A4(3) G4(2) F4(1) G4(h,2)', lh: 'G3(1) → F3(2) → G3(1)' },
    ],
  },
  {
    id: 'adoro-te', title: 'Adoro Te Devote', subtitle: 'Mode V, first black key', source: 'Liber Usualis (1961) p. 1855; GregoBase #3020',
    modeOrKey: 'Mode V (in F)', meter: 'free', defaultBpm: 76, difficulty: 3, keySignature: -1, whiteKeysOnly: false,
    phrases: [
      { latin: 'Adoro te devote, latens Deitas', rh: 'F4(1) A4(2) C5(3) C5(3) C5(3) C5(3) D5(4) C5(h,3) | Bb4(3) A4(2) G4(1) F4(2) F4(h,2)', lh: 'F3(2) → C3(5) → F3(2)' },
      { latin: 'Quae sub his figuris vere latitas', rh: 'F4(1) A4(2) C5(3) C5(3) C5(3) C5(3) D5(4) C5(h,3) | Bb4(3) A4(2) G4(1) F4(2) F4(h,2)', lh: 'F3(2) → C3(5) → F3(2)' },
      { latin: 'Tibi se cor meum totum subjicit', rh: 'C5(2) C5(2) D5(3) E5(4) F5(5) F5(5) E5(4) C5(h,2) | D5(4) C5(3) Bb4(2) A4(1) G4(h,2)', lh: 'F3(2) → C3(5)' },
      { latin: 'Quia te contemplans totum deficit', rh: 'A4(3) C5(5) Bb4(4) A4(3) G4(2) F4(1) G4(h,2) | A4(3) F4(1) G4(2) F4(1) F4(h,1)', lh: 'F3(2) → C3(5) → F3(2)' },
    ],
  },
  {
    id: 'silent-night', title: 'Silent Night', subtitle: 'Stille Nacht', source: 'Franz Xaver Gruber (1818)',
    modeOrKey: 'C major', meter: '3/4', defaultBpm: 80, difficulty: 2, keySignature: 0, whiteKeysOnly: true,
    phrases: [
      { latin: 'Stille Nacht, heilige Nacht', rh: 'G4.(dq,3) A4(e,4) G4(q,3) | E4(dh,1) | G4.(dq,3) A4(e,4) G4(q,3) | E4(dh,1)', lh: 'C3(dh,5) | C3(dh,5) | C3(dh,5) | C3(dh,5)' },
      { latin: 'Alles schläft, einsam wacht', rh: 'D5(h,5) D5(q,5) | B4(dh,3) | C5(h,4) C5(q,4) | G4(dh,1)', lh: 'G3(dh,1) | G3(dh,1) | C3(dh,5) | C3(dh,5)' },
      { latin: 'Nur das traute, hochheilige Paar', rh: 'A4(h,3) A4(q,3) | C5.(dq,5) B4(e,4) A4(q,3) | G4.(dq,3) A4(e,4) G4(q,3) | E4(dh,1)', lh: 'F3(dh,2) | F3(dh,2) | C3(dh,5) | C3(dh,5)' },
      { latin: 'Holder Knabe im lockigen Haar', rh: 'A4(h,3) A4(q,3) | C5.(dq,5) B4(e,4) A4(q,3) | G4.(dq,3) A4(e,4) G4(q,3) | E4(dh,1)', lh: 'F3(dh,2) | F3(dh,2) | C3(dh,5) | C3(dh,5)' },
      { latin: 'Schlaf in himmlischer Ruh', rh: 'D5(h,3) D5(q,3) | F5.(dq,5) D5(e,3) B4(q,2) | C5(dh,3) | E5(dh,5)', lh: 'G3(dh,1) | G3(dh,1) | C3(dh,5) | C3(dh,5)' },
      { latin: 'Schlaf in himmlischer Ruh', rh: 'C5(q,5) G4(q,3) E4(q,1) | G4.(dq,4) F4(e,3) D4(q,2) | C4(dh,1) | C4(dh,1)', lh: 'C3(dh,5) | G3(dh,1) | C3(dh,5) | C3(dh,5)' },
    ],
  },
];

export const PRIORITY_HYMN_IDS = ['o-sanctissima', 'alma-redemptoris', 'veni-creator'];

export function getOrderedHymns(list = HYMNS) {
  const rank = (id) => {
    const idx = PRIORITY_HYMN_IDS.indexOf(id);
    return idx === -1 ? PRIORITY_HYMN_IDS.length : idx;
  };
  return [...list].sort((a, b) => rank(a.id) - rank(b.id));
}

export const HYMNS = getOrderedHymns(RAW.map(buildHymn));
export function getHymn(id) { return HYMNS.find((h) => h.id === id); }
