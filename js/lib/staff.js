// Responsive SVG grand staff for one phrase (pure: returns an SVG string).
import { diatonicIndex, letterOf } from './notes.js';

const H = 5; // half a line space
const TREBLE_BOTTOM = { d: 30, y: 80 }; // E4
const BASS_BOTTOM = { d: 18, y: 170 }; // G2
export const STAFF_HEIGHT = 238;
const LEFT = 78;

export function noteY(note, clef) {
  const b = clef === 'bass' ? BASS_BOTTOM : TREBLE_BOTTOM;
  return b.y - (diatonicIndex(note) - b.d) * H;
}
/** Ledger line y values for a note outside the five lines. */
export function ledgerLines(note, clef) {
  const b = clef === 'bass' ? BASS_BOTTOM : TREBLE_BOTTOM;
  const d = diatonicIndex(note) - b.d;
  const ys = [];
  for (let k = -2; k >= d; k -= 2) ys.push(b.y - k * H);
  for (let k = 10; k <= d; k += 2) ys.push(b.y - k * H);
  return ys;
}
export function stepWidth(beats) { return 34 + 10 * Math.min(beats, 3); }
export function layoutX(steps) {
  const xs = [];
  let x = LEFT + 14;
  for (const s of steps) { xs.push(x); x += stepWidth(s.beats) + (s.barAfter ? 8 : 0); }
  return { xs, width: x + 6 };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const TREBLE_CLEF = 'M21 101c-7 3-11-5-4-8c5-2 8 4 4 7M20 100L24 23c2-9 11-6 8 5c-2 10-20 21-20 37c0 13 16 17 22 6c4-8-2-16-10-14c-6 2-6 10-1 12';
const BASS_CLEF = 'M15 140c0-11 17-13 19 0c2 14-10 26-20 31';

function head(x, y, beats, cls) {
  const filled = beats < 2;
  let s = '<ellipse class="head ' + (filled ? '' : 'hollow ') + cls + '" cx="' + x + '" cy="' + y + '" rx="6.4" ry="4.6" transform="rotate(-20 ' + x + ' ' + y + ')"' + (filled ? '' : ' stroke-width="1.8"') + '/>';
  if (beats === 1.5 || beats === 3) s += '<circle class="' + cls + '" cx="' + (x + 10) + '" cy="' + (y - 2) + '" r="1.8"/>';
  return s;
}
function stem(x, y, up, beats, cls) {
  if (beats >= 4) return '';
  const sx = up ? x + 5.8 : x - 5.8;
  const ey = up ? y - 32 : y + 32;
  let s = '<line class="stem ' + cls + '" x1="' + sx + '" y1="' + y + '" x2="' + sx + '" y2="' + ey + '"/>';
  if (beats === 0.5) s += '<path class="' + cls + '" d="M' + sx + ' ' + ey + (up ? 'q2 8 9 13q-4-6-9-7' : 'q2 -8 9 -13q-4 6-9 7') + '" />';
  return s;
}

/**
 * opts: { hymn, phrase, current, hand, showNames, showFingers, loop }
 */
export function renderStaff({ hymn, phrase, current = 0, hand = 'rh', showNames = true, showFingers = true, loop = false }, { continuation = false, expanded = false } = {}) {
  const steps = phrase.steps;
  const { xs, width } = layoutX(steps);
  const hasLyrics = steps.some((s) => s.lyric);
  const gap = hasLyrics && expanded ? 20 : 0;
  const rhNameY = hasLyrics ? (expanded ? 111 : 106) : 118;
  const bass = (s) => gap ? '<g transform="translate(0 ' + gap + ')">' + s + '</g>' : s;
  const out = [];
  out.push('<svg class="staff' + (hasLyrics ? ' has-lyrics' : '') + '" viewBox="0 0 ' + width + ' ' + (STAFF_HEIGHT + gap) + '" data-min-width="' + Math.round(width * 0.72) + '" role="img" aria-label="' + esc(hymn.title + ', ' + phrase.latin) + '" xmlns="http://www.w3.org/2000/svg">');
  for (const by of [40, 130 + gap]) for (let i = 0; i < 5; i++) out.push('<line class="line" x1="8" x2="' + (width - 4) + '" y1="' + (by + i * 10) + '" y2="' + (by + i * 10) + '"/>');
  out.push('<line class="bar" x1="8" x2="8" y1="40" y2="' + (170 + gap) + '"/><line class="bar" x1="' + (width - 4) + '" x2="' + (width - 4) + '" y1="40" y2="' + (170 + gap) + '"/>');
  out.push('<path class="clef" d="' + TREBLE_CLEF + '"/>' + bass('<path class="clef" d="' + BASS_CLEF + '"/><circle class="clef-dot" cx="15" cy="140" r="3.4"/><circle class="clef-dot" cx="39" cy="135" r="2"/><circle class="clef-dot" cx="39" cy="145" r="2"/>'));
  if (hymn.keySignature === -1) {
    out.push('<text class="acc" x="46" y="' + (noteY('B4', 'treble') + 5) + '">\u266d</text><text class="acc" x="46" y="' + (noteY('B2', 'bass') + 5 + gap) + '">\u266d</text>');
  }
  if (!continuation && hymn.meter && hymn.meter !== 'free') {
    const [a, b] = hymn.meter.split('/');
    for (const top of [40, 130 + gap]) out.push('<text class="time" x="62" y="' + (top + 19) + '">' + a + '</text><text class="time" x="62" y="' + (top + 39) + '">' + b + '</text>');
  }
  if (loop) {
    out.push('<path class="loop" d="M' + (xs[0] - 12) + ' 18v-8H' + (xs[xs.length - 1] + 12) + 'v8"/><text class="loop-label" x="' + (xs[0] - 8) + ' " y="8">loop</text>');
  }
  steps.forEach((s, i) => {
    const x = xs[i];
    const state = i < current ? 'done' : i === current ? 'active' : 'todo';
    out.push('<g class="step ' + state + '" data-step="' + i + '">');
    if (i === current) out.push('<rect class="cursor" x="' + (x - 15) + '" y="30" width="30" height="' + (150 + gap) + '" rx="6"/>');
    if (s.rh) {
      const y = noteY(s.rh.note, 'treble');
      const dim = hand === 'lh' ? ' dim' : '';
      ledgerLines(s.rh.note, 'treble').forEach((ly) => out.push('<line class="ledger" x1="' + (x - 10) + '" x2="' + (x + 10) + '" y1="' + ly + '" y2="' + ly + '"/>'));
      if (s.rh.note.includes('b') && hymn.keySignature !== -1) out.push('<text class="acc" x="' + (x - 18) + '" y="' + (y + 5) + '">\u266d</text>');
      out.push(head(x, y, s.beats, 'rh' + dim) + stem(x, y, diatonicIndex(s.rh.note) < 34, s.beats, 'rh' + dim));
      if (showFingers) out.push('<text class="finger rh' + dim + '" x="' + x + '" y="24">' + s.rh.finger + '</text>');
      if (showNames) out.push('<text class="name' + dim + '" x="' + x + '" y="' + rhNameY + '">' + letterOf(s.rh.note) + '</text>');
    }
    if (s.lyric) out.push('<text class="lyric" x="' + x + '" y="' + (121 + (gap ? 12 : 0)) + '">' + esc(s.lyric) + '</text>');
    if (s.lh) {
      const lhStart = out.length;
      const y = noteY(s.lh.note, 'bass');
      const dim = hand === 'rh' ? ' dim' : '';
      ledgerLines(s.lh.note, 'bass').forEach((ly) => out.push('<line class="ledger" x1="' + (x - 10) + '" x2="' + (x + 10) + '" y1="' + ly + '" y2="' + ly + '"/>'));
      out.push(head(x, y, s.lh.beats, 'lh' + dim) + stem(x, y, diatonicIndex(s.lh.note) < 22, s.lh.beats, 'lh' + dim));
      if (showFingers) out.push('<text class="finger lh' + dim + '" x="' + x + '" y="197">' + s.lh.finger + '</text>');
      if (showNames) out.push('<text class="name' + dim + '" x="' + x + '" y="226">' + letterOf(s.lh.note) + '</text>');
      if (gap) {
        const lh = out.splice(lhStart);
        out.push(bass(lh.join('')));
      }
    }
    out.push('</g>');
    if (s.barAfter && i < steps.length - 1) {
      const bx = x + stepWidth(s.beats) / 2 + 4;
      out.push(hymn.meter === 'free'
        ? '<line class="bar divisio" x1="' + bx + '" x2="' + bx + '" y1="40" y2="80"/><line class="bar divisio" x1="' + bx + '" x2="' + bx + '" y1="' + (130 + gap) + '" y2="' + (170 + gap) + '"/>'
        : '<line class="bar" x1="' + bx + '" x2="' + bx + '" y1="40" y2="' + (170 + gap) + '"/>');
    }
  });
  out.push('</svg>');
  return { svg: out.join(''), xs, width };
}

/** Split a phrase into complete systems that fit a narrow screen. */
export function renderStaffSystems(opts, available) {
  const steps = opts.phrase.steps;
  const limit = Math.max(280, available / 0.85);
  let count = 0;
  for (let start = 0; start < steps.length;) {
    let end = start + 1;
    while (end < steps.length && layoutX(steps.slice(start, end + 1)).width <= limit) end++;
    count++;
    start = end;
  }
  // Find balanced systems, preferring breaks at bar lines.
  const n = steps.length;
  const dp = Array.from({ length: count + 1 }, () => Array(n + 1).fill(Infinity));
  const prev = Array.from({ length: count + 1 }, () => Array(n + 1).fill(0));
  dp[0][0] = 0;
  for (let k = 1; k <= count; k++) {
    for (let b = 1; b <= n; b++) {
      for (let a = b - 1; a >= 0; a--) {
        const width = layoutX(steps.slice(a, b)).width;
        if (width > limit && b - a > 1) break;
        const penalty = b < n && !steps[b - 1].barAfter ? 4000 : 0;
        const cost = dp[k - 1][a] + (limit - width) ** 2 + penalty;
        if (cost < dp[k][b]) { dp[k][b] = cost; prev[k][b] = a; }
      }
    }
  }
  const systems = [];
  for (let k = count, b = n; k > 0; k--) {
    const a = prev[k][b];
    systems.unshift([a, b]);
    b = a;
  }
  const current = opts.current ?? 0;
  const common = Math.max(...systems.map(([a, b]) => layoutX(steps.slice(a, b)).width));
  const svg = systems.map(([a, b], index) => {
    const r = renderStaff({ ...opts, phrase: { ...opts.phrase, steps: steps.slice(a, b) }, current: current < a ? -1 : current - a }, { continuation: index > 0, expanded: true });
    const full = common;
    let system = r.svg.replace(/data-step="(\d+)"/g, (_, i) => 'data-step="' + (Number(i) + a) + '"')
      .replace('viewBox="0 0 ' + r.width + ' ', 'data-system="' + index + '" viewBox="0 0 ' + full + ' ');
    if (full > r.width) {
      system = system.replaceAll('<line class="line" x1="8" x2="' + (r.width - 4) + '"', '<line class="line" x1="8" x2="' + (full - 4) + '"')
        .replace('<line class="bar" x1="' + (r.width - 4) + '" x2="' + (r.width - 4) + '"', '<line class="bar" x1="' + (full - 4) + '" x2="' + (full - 4) + '"');
    }
    return system;
  });
  return { svg: svg.join(''), systems };
}
