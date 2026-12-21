// localStorage progress: daily minutes, five minute streak, completed lessons, accuracy, preferences.
export const KEY = 'cantores_v1';
export const GOAL_MIN = 5;
const DEFAULT_PREFS = { showNames: true, showFingers: true, tempo: 0.7, input: 'midi' };

export function dayKey(d) {
  const x = new Date(d);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}
function prevDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
}

export function createProgress(storage = globalThis.localStorage, now = () => Date.now()) {
  let data;
  try { data = JSON.parse(storage.getItem(KEY)) || {}; } catch { data = {}; }
  data.days ||= {};
  data.completed ||= [];
  data.accuracy ||= {};
  data.bestStreak ||= 0;
  data.prefs = { ...DEFAULT_PREFS, ...(data.prefs || {}) };
  const save = () => { try { storage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ } };

  const api = {
    get data() { return data; },
    get prefs() { return data.prefs; },
    setPref(k, v) { data.prefs[k] = v; save(); },
    minutesToday() { return data.days[dayKey(now())] || 0; },
    addMinutes(min) {
      const k = dayKey(now());
      data.days[k] = Math.round(((data.days[k] || 0) + min) * 100) / 100;
      data.bestStreak = Math.max(data.bestStreak, api.streak());
      save();
    },
    /** Consecutive days meeting the goal, ending today (or yesterday if today is not done yet). */
    streak() {
      let k = dayKey(now());
      if (!((data.days[k] || 0) >= GOAL_MIN)) k = prevDay(k);
      let n = 0;
      while ((data.days[k] || 0) >= GOAL_MIN) { n++; k = prevDay(k); }
      return n;
    },
    bestStreak() { return Math.max(data.bestStreak, api.streak()); },
    completeLesson(id) { if (!data.completed.includes(id)) { data.completed.push(id); save(); } },
    isComplete(id) { return data.completed.includes(id); },
    recordAccuracy(hymnId, hand, acc) {
      data.accuracy[hymnId] ||= {};
      data.accuracy[hymnId][hand] = Math.max(data.accuracy[hymnId][hand] || 0, Math.round(acc * 100) / 100);
      save();
    },
    bestAccuracy(hymnId, hand) { return data.accuracy[hymnId]?.[hand] ?? null; },
    reset() { data = { days: {}, completed: [], accuracy: {}, bestStreak: 0, prefs: { ...DEFAULT_PREFS } }; save(); },
  };
  return api;
}

export function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
