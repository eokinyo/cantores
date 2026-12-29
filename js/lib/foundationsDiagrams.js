// Original inline SVG diagrams for the seven first step lessons. Large labels, no overlap.
const INK = '#1F1B16';
const LINE = '#8C7B66';
const BURG = '#6B2737';
const SAGE = '#2E6F4E';
const GOLD = '#B5893A';
const CREAM = '#FFFDF9';
const SKIN = '#F3E6D4';

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
}
function svg(label, body, h = 210, top = 0) {
  return '<svg class="diagram" viewBox="0 ' + (-top) + ' 320 ' + (h + top) + '" role="img" aria-label="' + esc(label) + '" xmlns="http://www.w3.org/2000/svg">'
    + '<title>' + esc(label) + '</title><desc>' + esc(label) + '</desc>'
    + '<rect width="320" height="' + (h + top) + '"' + (top ? ' y="' + (-top) + '"' : '') + ' fill="' + CREAM + '"/>' + body + '</svg>';
}
function text(x, y, s, size = 16, anchor = 'middle', fill = INK) {
  return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="' + anchor + '" fill="' + fill + '" font-family="system-ui, sans-serif">' + s + '</text>';
}
function line(x1, y1, x2, y2, stroke = INK, w = 3) {
  return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + stroke + '" stroke-width="' + w + '" stroke-linecap="round"/>';
}


const FIGURE = '#5B4636';
const FURNITURE = '#CDBB9F';
const GREY = '#8D8D8D';

// A filled tapered limb or body along a smooth centre line.
function limb(points, widths, fill) {
  const n = points.length;
  const samples = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(n - 1, i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8, t2 = t * t, t3 = t2 * t;
      const c = (a, b, c1, d) => 0.5 * ((2 * b) + (-a + c1) * t + (2 * a - 5 * b + 4 * c1 - d) * t2 + (-a + 3 * b - 3 * c1 + d) * t3);
      samples.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), widths[i] + (widths[i + 1] - widths[i]) * t]);
    }
  }
  samples.push([points[n - 1][0], points[n - 1][1], widths[n - 1]]);
  const left = [], right = [];
  samples.forEach((p, i) => {
    const a = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    left.push([p[0] + nx * p[2] / 2, p[1] + ny * p[2] / 2]);
    right.push([p[0] - nx * p[2] / 2, p[1] - ny * p[2] / 2]);
  });
  // Build a filled ribbon with round caps; overlapping same-colour capsules merge visually.
  let s = '';
  const path = left.concat(right.reverse()).map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ') + 'Z';
  s += '<path d="' + path + '" fill="' + fill + '"/>';
  [samples[0], samples[samples.length - 1]].forEach((p) => {
    s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (p[2] / 2).toFixed(1) + '" fill="' + fill + '"/>';
  });
  return s;
}

function bench() {
  return svg('Side view of a seated player: the upper arm hangs down to the elbow at keyboard height, and the forearm runs level to the keys',
    '<rect x="18" y="202" width="284" height="4" rx="2" fill="' + FURNITURE + '"/>'
    + '<path d="M42 144 H112 V154 H42 Z M48 154 H58 V202 H48 Z M98 154 H108 V202 H98 Z" fill="' + FURNITURE + '"/>'
    + '<path d="M214 58 H292 V202 H282 V114 H214 Z" fill="' + FURNITURE + '"/>'
    + '<path d="M190 104 H292 V116 H190 Z" fill="#A98F70"/>'
    + '<circle cx="88" cy="36" r="17" fill="' + FIGURE + '"/>'
    + limb([[88, 62], [84, 98], [80, 136]], [30, 30, 34], FIGURE)
    + limb([[80, 138], [112, 140], [140, 142]], [28, 24, 20], FIGURE)
    + limb([[140, 142], [141, 170], [140, 192]], [20, 17, 13], FIGURE)
    + limb([[140, 195], [166, 195]], [12, 10], FIGURE)
    + limb([[88, 68], [91, 88], [99, 106]], [18, 16, 15], BURG)
    + limb([[99, 106], [142, 105], [184, 104]], [15, 12, 10], BURG)
    + limb([[184, 104], [196, 99], [204, 103]], [11, 9, 6], BURG)
    + '<path d="M174 137 H266" stroke="' + SAGE + '" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
    + '<path d="M259 131 L270 137 L259 143 M181 131 L170 137 L181 143" fill="none" stroke="' + SAGE + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'
    + text(76, 226, 'bench', 17)
    + text(250, 226, 'piano', 17)
    + text(158, 76, 'level forearm', 15, 'middle', BURG)
    + text(218, 160, 'a little back', 17, 'middle', SAGE)
    + text(218, 179, 'from the keys', 17, 'middle', SAGE), 234);
}

function posture() {
  return svg('Side view of a seated player at the piano, sitting tall with relaxed shoulders',
    '<rect x="18" y="202" width="284" height="4" rx="2" fill="' + FURNITURE + '"/>'
    + '<path d="M42 144 H112 V154 H42 Z M48 154 H58 V202 H48 Z M98 154 H108 V202 H98 Z" fill="' + FURNITURE + '"/>'
    + '<path d="M214 58 H292 V202 H282 V114 H214 Z" fill="' + FURNITURE + '"/>'
    + '<path d="M190 104 H292 V116 H190 Z" fill="#A98F70"/>'
    + '<circle cx="88" cy="36" r="17" fill="' + FIGURE + '"/>'
    + limb([[88, 62], [86, 98], [84, 136]], [30, 30, 34], FIGURE)
    + limb([[84, 138], [112, 140], [140, 142]], [28, 24, 20], FIGURE)
    + limb([[140, 142], [141, 170], [140, 192]], [20, 17, 13], FIGURE)
    + limb([[140, 195], [166, 195]], [12, 10], FIGURE)
    + limb([[90, 68], [94, 88], [100, 106]], [18, 16, 15], BURG)
    + limb([[100, 106], [142, 105], [184, 104]], [15, 12, 10], BURG)
    + limb([[184, 104], [196, 99], [204, 103]], [11, 9, 6], BURG)
    + '<circle cx="91" cy="70" r="7" fill="' + SAGE + '"/>'
    + text(88, 13, 'relaxed shoulders', 14, 'middle', SAGE)
    + text(76, 226, 'bench', 17)
    + text(250, 226, 'piano', 17), 234, 4);
}

function hand() {
  return svg('Side view of a curved hand: the forearm and back of the hand form an arch, the knuckles are highest, and the curved fingers rest on a key',
    '<path d="M18 156 H302 V176 H18 Z" fill="' + FURNITURE + '"/>'
    + '<path d="M218 156 H284 V176 H218 Z" fill="#A98F70"/>'
    + '<path d="M20 101 C62 101 99 99 124 89 C153 76 174 51 205 50 C230 49 247 61 255 81 C262 100 259 126 249 151 C246 160 234 159 235 149 C240 128 239 110 231 98 C222 84 208 81 192 87 C173 95 157 111 139 119 C108 133 65 140 20 141 C12 141 12 101 20 101 Z" fill="' + FIGURE + '"/>'
    + '<path d="M124 105 C146 103 164 113 181 127 C188 133 184 142 175 139 C155 133 136 128 118 126 Z" fill="' + FIGURE + '"/>'
    + text(207, 34, 'knuckles', 15)
    + text(60, 198, 'forearm', 15)
    + text(251, 198, 'key', 15), 210);
}

function fingers() {
  const hand = (cx, left) => {
    // Palm down. The thumb points toward the other hand.
    const dir = left ? 1 : -1;
    let s = '';
    s += '<ellipse cx="' + cx + '" cy="118" rx="46" ry="38" fill="' + FIGURE + '"/>';
    s += '<rect x="' + (cx - 28) + '" y="142" width="56" height="28" rx="12" fill="' + FIGURE + '"/>';
    const tips = left ? [5, 4, 3, 2] : [2, 3, 4, 5];
    const lengths = left ? [62, 78, 84, 74] : [74, 84, 78, 62];
    tips.forEach((n, i) => {
      const x = cx - 33 + i * 22;
      const top = 118 - lengths[i];
      s += '<rect x="' + (x - 8) + '" y="' + top + '" width="16" height="' + (120 - top) + '" rx="8" fill="' + FIGURE + '"/>';
      s += '<circle cx="' + x + '" cy="' + (top + 12) + '" r="9" fill="' + BURG + '"/>';
      s += text(x, top + 17, String(n), 12, 'middle', '#fff');
    });
    const tx = cx + dir * 52;
    s += '<ellipse cx="' + tx + '" cy="128" rx="22" ry="12" fill="' + FIGURE + '" transform="rotate(' + (left ? -28 : 28) + ' ' + tx + ' 128)"/>';
    const nx = cx + dir * 68;
    s += '<circle cx="' + nx + '" cy="118" r="9" fill="' + BURG + '"/>';
    s += text(nx, 123, '1', 12, 'middle', '#fff');
    return s;
  };
  return svg('Two hands seen from above, palms down, with fingers numbered 1 to 5 and the thumbs facing each other',
    hand(78, true)
    + hand(242, false)
    + text(78, 196, 'left hand', 15)
    + text(242, 196, 'right hand', 15)
    + text(160, 214, 'thumb is 1', 14, 'middle', BURG), 226);
}

function keys() {
  const whites = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'];
  const ww = 34;
  const left = 24;
  let s = '';
  whites.forEach((n, i) => {
    const x = left + i * ww;
    const mid = i === 0;
    s += '<rect x="' + x + '" y="48" width="' + (ww - 2) + '" height="110" fill="' + (mid ? '#F4D6DC' : '#fff') + '" stroke="' + INK + '"/>';
    s += text(x + ww / 2 - 1, 146, n, 15);
  });
  [0, 1, 3, 4, 5].forEach((i) => {
    const x = left + (i + 1) * ww - 10;
    s += '<rect x="' + x + '" y="48" width="18" height="64" fill="' + INK + '"/>';
  });
  s += text(left + ww + 8, 36, 'group of 2', 15, 'middle', BURG);
  s += text(left + 4.5 * ww, 36, 'group of 3', 15, 'middle', BURG);
  s += text(left, 181, 'C4 is middle C', 16, 'start', BURG);
  s += text(200, 201, 'C is left of 2 black keys', 15);
  return svg('Keyboard showing groups of two and three black keys, and middle C', s, 210);
}

function position() {
  const draw = (x0, names, fingersN, caption) => {
    let s = '';
    names.forEach((n, i) => {
      const x = x0 + i * 28;
      s += '<rect x="' + x + '" y="42" width="26" height="86" fill="#fff" stroke="' + INK + '"/>';
      s += text(x + 13, 78, n, 14);
      s += '<circle cx="' + (x + 13) + '" cy="108" r="11" fill="' + BURG + '"/>';
      s += text(x + 13, 113, String(fingersN[i]), 14, 'middle', '#fff');
    });
    s += text(x0 + 70, 156, caption, 15);
    return s;
  };
  return svg('Five finger C position for the left hand and the right hand',
    draw(12, ['C', 'D', 'E', 'F', 'G'], [5, 4, 3, 2, 1], 'left hand')
    + draw(172, ['C', 'D', 'E', 'F', 'G'], [1, 2, 3, 4, 5], 'right hand'), 172);
}

function thumb() {
  const panel = (y, offset, label, color) => {
    const base = y + 57;
    return '<rect x="8" y="' + (y + 4) + '" width="304" height="100" rx="10" fill="' + (color === GREY ? '#F3F1EE' : '#EAF2EC') + '"/>'
      + text(20, y + 24, label, 15, 'start', color === GREY ? '#55504B' : SAGE)
      + '<path d="M218 ' + (base + 17) + ' H294 V' + (base + 26) + ' H218 Z" fill="' + FURNITURE + '"/>'
      + limb([
        [38, base], [100, base], [151, base + offset], [202, base - 10 + offset * .55], [237, base - 5 + offset * .15], [254, base + 12]
      ], [27, 22, 16, 25, 17, 9], color)
      + '<circle cx="151" cy="' + (base + offset) + '" r="3.2" fill="' + CREAM + '"/>'
      + '<line x1="20" y1="' + base + '" x2="300" y2="' + base + '" stroke="#4F4740" stroke-width="1.5" stroke-dasharray="5 4"/>';
  };
  return svg('Three side views of the forearm, wrist and hand: a level wrist, a dropped wrist below the level guide, and a raised wrist above it',
    panel(0, 0, 'level', SAGE)
    + panel(108, 20, 'dropped', GREY)
    + panel(216, -19, 'raised', GREY), 324);
}

const DIAGRAMS = { bench, posture, hand, fingers, keys, position, thumb };

export function renderDiagram(name) {
  const fn = DIAGRAMS[name];
  return fn ? fn() : '';
}

export const DIAGRAM_NAMES = Object.keys(DIAGRAMS);
