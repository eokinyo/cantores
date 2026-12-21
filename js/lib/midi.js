// Web MIDI input: USB piano, hot plug, note on/off and sustain pedal.

/** Pure parser for a raw MIDI message. */
export function parseMidiMessage(data) {
  const [status = 0, d1 = 0, d2 = 0] = data;
  const type = status & 0xf0;
  if (type === 0x90 && d2 > 0) return { type: 'on', note: d1, velocity: d2 };
  if (type === 0x80 || (type === 0x90 && d2 === 0)) return { type: 'off', note: d1, velocity: 0 };
  if (type === 0xb0 && d1 === 64) return { type: 'sustain', value: d2 >= 64 };
  return null;
}

export function midiSupported() {
  return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
}

/**
 * Start listening. callbacks: onNoteOn(midi, velocity), onNoteOff(midi), onStatusChange(status)
 * status: { state: 'unsupported'|'denied'|'waiting'|'connected', devices: string[] }
 */
export async function initMidi({ onNoteOn = () => {}, onNoteOff = () => {}, onStatusChange = () => {} } = {}) {
  if (!midiSupported()) {
    onStatusChange({ state: 'unsupported', devices: [] });
    return null;
  }
  let access;
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
  } catch {
    onStatusChange({ state: 'denied', devices: [] });
    return null;
  }
  let sustain = false;
  const held = new Set();
  const handler = (e) => {
    const m = parseMidiMessage(e.data);
    if (!m) return;
    if (m.type === 'on') { held.delete(m.note); onNoteOn(m.note, m.velocity); }
    else if (m.type === 'off') { if (sustain) held.add(m.note); else onNoteOff(m.note); }
    else if (m.type === 'sustain') {
      sustain = m.value;
      if (!sustain) { held.forEach((n) => onNoteOff(n)); held.clear(); }
    }
  };
  const refresh = () => {
    const devices = [];
    access.inputs.forEach((input) => {
      input.onmidimessage = handler;
      if (input.state === 'connected') devices.push(input.name || 'MIDI device');
    });
    onStatusChange({ state: devices.length ? 'connected' : 'waiting', devices });
  };
  access.onstatechange = refresh;
  refresh();
  return access;
}
