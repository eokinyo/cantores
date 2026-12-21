// Responsive C3 to G5 piano keyboard (SVG string + pointer wiring).
import { isBlackKey, midiToName } from './notes.js';

export const LOW = 48; // C3
export const HIGH = 79; // G5
const WW = 30, WH = 150, BW = 18, BH = 94;

export function keyLayout(low = LOW, high = HIGH) {
  const keys = [];
  let wi = 0;
  for (let m = low; m <= high; m++) {
    if (isBlackKey(m)) keys.push({ midi: m, black: true, x: wi * WW - BW / 2, w: BW, h: BH });
    else { keys.push({ midi: m, black: false, x: wi * WW, w: WW, h: WH }); wi++; }
  }
  return { keys, width: wi * WW, height: WH };
}

/** targets: Map midi -> { hand: 'rh'|'lh', finger } ; pressed: Map midi -> 'ok'|'bad'|'on' */
export function renderKeyboard({ targets = new Map(), pressed = new Map(), showNames = true, showFingers = true } = {}) {
  const { keys, width, height } = keyLayout();
  const draw = (k) => {
    const t = targets.get(k.midi);
    const p = pressed.get(k.midi);
    const cls = ['key', k.black ? 'black' : 'white', t ? 'target-' + t.hand : '', p ? 'pressed-' + p : ''].join(' ').trim();
    let s = '<g class="' + cls + '" data-midi="' + k.midi + '"><rect x="' + (k.x + 0.5) + '" y="0.5" width="' + (k.w - 1) + '" height="' + (k.h - 1) + '" rx="' + (k.black ? 2.5 : 4) + '"/>';
    const cx = k.x + k.w / 2;
    if (showNames && !k.black) s += '<text class="kname" x="' + cx + '" y="' + (WH - 10) + '">' + midiToName(k.midi).replace(/\d/, '') + (k.midi === 60 ? '4' : '') + '</text>';
    if (t && showFingers) s += '<circle class="badge" cx="' + cx + '" cy="' + (k.black ? BH - 14 : WH - 34) + '" r="9"/><text class="badge-t" x="' + cx + '" y="' + (k.black ? BH - 10 : WH - 30) + '">' + t.finger + '</text>';
    return s + '</g>';
  };
  return '<svg class="keyboard" viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Piano keyboard C3 to G5" xmlns="http://www.w3.org/2000/svg">'
    + keys.filter((k) => !k.black).map(draw).join('') + keys.filter((k) => k.black).map(draw).join('') + '</svg>';
}

/** Wire touch and mouse play onto a container holding the keyboard SVG. */
export function attachKeyboard(el, { onDown, onUp }) {
  const active = new Map();
  const midiAt = (e) => {
    const t = document.elementFromPoint(e.clientX, e.clientY);
    const g = t && t.closest('[data-midi]');
    return g ? Number(g.dataset.midi) : null;
  };
  el.addEventListener('pointerdown', (e) => {
    const m = midiAt(e);
    if (m == null) return;
    e.preventDefault();
    active.set(e.pointerId, m);
    onDown(m);
  });
  const end = (e) => { const m = active.get(e.pointerId); if (m != null) { active.delete(e.pointerId); onUp(m); } };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', end);
}
