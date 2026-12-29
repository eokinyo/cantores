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
function svg(label, body, h = 210) {
  return '<svg class="diagram" viewBox="0 0 320 ' + h + '" role="img" aria-label="' + esc(label) + '" xmlns="http://www.w3.org/2000/svg">'
    + '<title>' + esc(label) + '</title><desc>' + esc(label) + '</desc>'
    + '<rect width="320" height="' + h + '" fill="' + CREAM + '"/>' + body + '</svg>';
}
function text(x, y, s, size = 16, anchor = 'middle', fill = INK) {
  return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="' + anchor + '" fill="' + fill + '" font-family="system-ui, sans-serif">' + s + '</text>';
}
function line(x1, y1, x2, y2, stroke = INK, w = 3) {
  return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + stroke + '" stroke-width="' + w + '" stroke-linecap="round"/>';
}

function bench() {
  return svg('Side view of sitting at the piano, with the upper arm, elbow and a level forearm',
    line(16, 196, 304, 196, LINE, 2)
    + '<rect x="196" y="112" width="104" height="14" rx="2" fill="#fff" stroke="' + INK + '"/>'
    + '<rect x="196" y="126" width="104" height="10" fill="#E7D3B0" stroke="' + INK + '"/>'
    + '<rect x="214" y="136" width="12" height="60" fill="#E7D3B0" stroke="' + INK + '"/>'
    + '<rect x="276" y="136" width="12" height="60" fill="#E7D3B0" stroke="' + INK + '"/>'
    + text(250, 104, 'keys', 15)
    + '<rect x="46" y="132" width="70" height="12" rx="3" fill="#EFE4D2" stroke="' + INK + '"/>'
    + '<rect x="52" y="144" width="10" height="52" fill="#EFE4D2" stroke="' + INK + '"/>'
    + '<rect x="100" y="144" width="10" height="52" fill="#EFE4D2" stroke="' + INK + '"/>'
    + '<circle cx="86" cy="40" r="16" fill="' + SKIN + '" stroke="' + INK + '" stroke-width="2"/>'
    + line(86, 56, 84, 130, INK, 4)
    + line(84, 72, 78, 112, INK, 5)
    + '<circle cx="78" cy="112" r="5" fill="' + BURG + '"/>'
    + line(78, 112, 196, 112, BURG, 5)
    + '<path d="M188 104 q14 -2 18 8" fill="none" stroke="' + BURG + '" stroke-width="4" stroke-linecap="round"/>'
    + line(84, 130, 70, 168, INK, 4)
    + line(70, 168, 104, 194, INK, 4)
    + line(36, 112, 196, 112, SAGE, 1.5)
    + text(128, 100, 'forearm level', 14, 'middle', SAGE)
    + text(58, 118, 'elbow', 13, 'end', BURG)
    + text(78, 214, 'bench', 15)
    + text(250, 214, 'piano', 15), 228);
}

function posture() {
  return svg('Front view of sitting upright with relaxed shoulders',
    '<circle cx="160" cy="40" r="18" fill="' + SKIN + '" stroke="' + INK + '" stroke-width="2"/>'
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
  return svg('Side view of a curved hand, with rounded fingers and fingertips resting on a key',
    '<rect x="36" y="150" width="248" height="16" rx="2" fill="#fff" stroke="' + INK + '"/>'
    + '<rect x="150" y="150" width="70" height="16" fill="#F4D6DC" stroke="' + INK + '"/>'
    + text(250, 186, 'key', 15)
    + '<path d="M48 118 C70 108, 92 104, 112 112 C124 92, 150 78, 176 86 C196 92, 206 108, 200 124 C214 112, 232 118, 228 136 C224 148, 206 152, 188 150" fill="' + SKIN + '" stroke="' + INK + '" stroke-width="2.5"/>'
    + '<path d="M150 96 C168 86, 188 92, 196 108 C202 122, 194 140, 176 146" fill="none" stroke="' + BURG + '" stroke-width="3"/>'
    + '<path d="M112 112 C108 128, 118 146, 138 150" fill="none" stroke="' + INK + '" stroke-width="3"/>'
    + text(168, 72, 'curved fingers', 15, 'middle', BURG)
    + text(96, 186, 'wrist', 15)
    + text(186, 142, '', 12), 204);
}

function fingers() {
  const nums = (x, order) => order.map((n, i) => {
    const fx = x + i * 28;
    return '<rect x="' + fx + '" y="70" width="22" height="78" rx="10" fill="' + SKIN + '" stroke="' + INK + '"/>'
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
  [0, 1, 3, 4, 5].forEach((i) => {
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
  const arm = (x, wristY, handY, label, color) =>
    '<path d="M' + x + ' 36 C' + (x + 8) + ' 70, ' + (x + 4) + ' ' + (wristY - 16) + ', ' + (x + 10) + ' ' + wristY + '" fill="none" stroke="' + INK + '" stroke-width="10" stroke-linecap="round"/>'
    + '<path d="M' + (x + 10) + ' ' + wristY + ' C' + (x + 28) + ' ' + (wristY - 4) + ', ' + (x + 46) + ' ' + handY + ', ' + (x + 62) + ' ' + (handY + 6) + '" fill="none" stroke="' + color + '" stroke-width="8" stroke-linecap="round"/>'
    + '<path d="M' + (x + 18) + ' ' + (wristY + 2) + ' C' + (x + 16) + ' ' + (wristY + 16) + ', ' + (x + 28) + ' ' + (wristY + 22) + ', ' + (x + 36) + ' ' + (wristY + 14) + '" fill="none" stroke="' + BURG + '" stroke-width="5" stroke-linecap="round"/>'
    + '<rect x="' + (x + 48) + '" y="' + (handY + 10) + '" width="36" height="10" fill="#fff" stroke="' + INK + '"/>'
    + text(x + 28, 214, label, 14, 'middle', color);
  return svg('Side view of the arm, hand and wrist: level wrist, dropped wrist and raised wrist, with the side of the thumb on the key',
    arm(18, 118, 112, 'level', SAGE)
    + arm(118, 128, 146, 'dropped', LINE)
    + arm(218, 132, 108, 'raised', LINE)
    + text(160, 24, 'side of thumb', 15, 'middle', BURG), 228);
}

const DIAGRAMS = { bench, posture, hand, fingers, keys, position, thumb };

export function renderDiagram(name) {
  const fn = DIAGRAMS[name];
  return fn ? fn() : '';
}

export const DIAGRAM_NAMES = Object.keys(DIAGRAMS);
