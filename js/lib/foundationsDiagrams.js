// Original inline SVG diagrams for the seven Stage 0 lessons. Large labels, no overlap.
const INK = '#1F1B16';
const LINE = '#8C7B66';
const BURG = '#6B2737';
const SAGE = '#2E6F4E';
const GOLD = '#B5893A';
const CREAM = '#FFFDF9';

function svg(label, body, h = 210) {
  return '<svg class="diagram" viewBox="0 0 320 ' + h + '" role="img" aria-label="' + label + '" xmlns="http://www.w3.org/2000/svg">'
    + '<rect width="320" height="' + h + '" fill="' + CREAM + '"/>' + body + '</svg>';
}
function text(x, y, s, size = 16, anchor = 'middle', fill = INK) {
  return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="' + anchor + '" fill="' + fill + '" font-family="system-ui, sans-serif">' + s + '</text>';
}
function line(x1, y1, x2, y2, stroke = INK, w = 3) {
  return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + stroke + '" stroke-width="' + w + '" stroke-linecap="round"/>';
}

function bench() {
  return svg('Side view of sitting at the piano: feet flat, forearms level with the keys',
    line(18, 188, 302, 188, LINE, 2)
    + '<rect x="168" y="108" width="120" height="16" rx="2" fill="#E7D3B0" stroke="' + INK + '"/>'
    + '<rect x="188" y="124" width="14" height="64" fill="#E7D3B0" stroke="' + INK + '"/>'
    + '<rect x="250" y="124" width="14" height="64" fill="#E7D3B0" stroke="' + INK + '"/>'
    + text(228, 100, 'keys', 15)
    + '<rect x="48" y="128" width="78" height="12" rx="3" fill="#EFE4D2" stroke="' + INK + '"/>'
    + '<rect x="52" y="140" width="10" height="48" fill="#EFE4D2" stroke="' + INK + '"/>'
    + '<rect x="108" y="140" width="10" height="48" fill="#EFE4D2" stroke="' + INK + '"/>'
    + '<circle cx="92" cy="42" r="16" fill="#F3E6D4" stroke="' + INK + '" stroke-width="2"/>'
    + line(92, 58, 88, 124)
    + line(88, 78, 150, 112, BURG, 4)
    + line(86, 124, 78, 168)
    + line(78, 168, 108, 186)
    + line(40, 112, 168, 112, SAGE, 2)
    + text(70, 104, 'level', 15, 'middle', SAGE)
    + text(86, 206, 'bench', 15)
    + text(230, 206, 'piano', 15), 220);
}

function posture() {
  return svg('Front view of sitting upright with relaxed shoulders',
    '<circle cx="160" cy="40" r="18" fill="#F3E6D4" stroke="' + INK + '" stroke-width="2"/>'
    + line(160, 58, 160, 132, INK, 3)
    + '<path d="M118 78 Q160 68 202 78" fill="none" stroke="' + SAGE + '" stroke-width="4" stroke-linecap="round"/>'
    + line(124, 80, 112, 128, INK, 3)
    + line(196, 80, 208, 128, INK, 3)
    + line(160, 132, 132, 188)
    + line(160, 132, 188, 188)
    + text(160, 206, 'shoulders relaxed', 16, 'middle', SAGE)
    + text(248, 48, 'tall', 16, 'middle', BURG), 220);
}

function hand() {
  return svg('Side view of a curved hand holding a small ball',
    '<circle cx="168" cy="108" r="42" fill="#F6E7C8" stroke="' + GOLD + '" stroke-width="2"/>'
    + text(168, 114, 'ball', 16, 'middle', GOLD)
    + '<path d="M78 150 C90 92, 130 62, 176 70 C214 76, 236 104, 228 132" fill="none" stroke="' + INK + '" stroke-width="8" stroke-linecap="round"/>'
    + '<path d="M214 86 C236 92, 246 112, 236 132" fill="none" stroke="' + BURG + '" stroke-width="7" stroke-linecap="round"/>'
    + text(160, 196, 'curved fingers', 16), 210);
}

function fingers() {
  const nums = (x, order) => order.map((n, i) => {
    const fx = x + i * 28;
    return '<rect x="' + fx + '" y="70" width="22" height="78" rx="10" fill="#F3E6D4" stroke="' + INK + '"/>'
      + '<circle cx="' + (fx + 11) + '" cy="58" r="12" fill="' + BURG + '"/>'
      + text(fx + 11, 63, String(n), 15, 'middle', '#fff');
  }).join('');
  return svg('Both hands with fingers numbered 1 to 5',
    nums(18, [5, 4, 3, 2, 1])
    + nums(168, [1, 2, 3, 4, 5])
    + text(80, 178, 'left hand', 16)
    + text(236, 178, 'right hand', 16)
    + text(160, 202, 'thumb is 1', 15, 'middle', BURG), 214);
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
  const blacks = [0, 1, 3, 4, 5];
  blacks.forEach((i) => {
    const x = left + (i + 1) * ww - 10;
    s += '<rect x="' + x + '" y="48" width="18" height="64" fill="' + INK + '"/>';
  });
  s += text(left + ww + 8, 36, '2', 16, 'middle', BURG);
  s += text(left + 4.5 * ww, 36, '3', 16, 'middle', BURG);
  s += text(left + ww / 2, 176, 'middle C', 16, 'middle', BURG);
  s += text(200, 196, 'C is left of 2 black keys', 15);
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
  return svg('Thumb on the side, and a level wrist beside a dropped and a raised wrist',
    '<rect x="28" y="118" width="120" height="18" fill="#fff" stroke="' + INK + '"/>'
    + '<path d="M70 70 C78 96, 86 112, 104 118" fill="none" stroke="' + BURG + '" stroke-width="8" stroke-linecap="round"/>'
    + text(88, 58, 'side of thumb', 15, 'middle', BURG)
    + line(188, 78, 292, 78, SAGE, 4)
    + text(240, 66, 'level', 15, 'middle', SAGE)
    + line(188, 118, 292, 140, LINE, 4)
    + text(240, 112, 'dropped', 15)
    + line(188, 176, 292, 154, LINE, 4)
    + text(240, 198, 'raised', 15)
    + text(88, 176, 'keys', 15), 214);
}

const DIAGRAMS = { bench, posture, hand, fingers, keys, position, thumb };

export function renderDiagram(name) {
  const fn = DIAGRAMS[name];
  return fn ? fn() : '';
}

export const DIAGRAM_NAMES = Object.keys(DIAGRAMS);
