import { sanitizeFoundations, emptyFoundations } from './foundations.js';
// localStorage progress: daily minutes, completed lessons, accuracy, active hymn, weak bars, per-hymn settings, JSON backup/import.
export const KEY = 'cantores_v1';
export const ACTIVE_HYMN_KEY = 'cantores_active_hymn_v1';
export const DEFAULT_ACTIVE_HYMN = 'o-sanctissima';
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
function clampTempoValue(t) {
  const n = Number(t);
  if (!Number.isFinite(n)) return DEFAULT_PREFS.tempo;
  return Math.min(1, Math.max(0.4, Math.round(n * 100) / 100));
}
function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

export function createProgress(storage = globalThis.localStorage, now = () => Date.now()) {
  let data;
  try { data = JSON.parse(storage.getItem(KEY)) || {}; } catch { data = {}; }
  const normalize = (raw) => {
    const out = isPlainObject(raw) ? { ...raw } : {};
    out.days = isPlainObject(out.days) ? { ...out.days } : {};
    out.completed = Array.isArray(out.completed) ? [...new Set(out.completed.filter((x) => Number.isInteger(x) && x > 0))] : [];
    out.accuracy = isPlainObject(out.accuracy) ? { ...out.accuracy } : {};
    out.bestStreak = Number.isFinite(Number(out.bestStreak)) ? Math.max(0, Number(out.bestStreak)) : 0;
    out.prefs = { ...DEFAULT_PREFS, ...(isPlainObject(out.prefs) ? out.prefs : {}) };
    out.prefs.showNames = Boolean(out.prefs.showNames);
    out.prefs.showFingers = Boolean(out.prefs.showFingers);
    out.prefs.tempo = clampTempoValue(out.prefs.tempo);
    out.prefs.input = out.prefs.input === 'mic' ? 'mic' : 'midi';
    out.weakBars = isPlainObject(out.weakBars) ? { ...out.weakBars } : {};
    out.hymnSettings = isPlainObject(out.hymnSettings) ? { ...out.hymnSettings } : {};
    const storedActive = (() => {
      try { return storage.getItem(ACTIVE_HYMN_KEY); } catch { return null; }
    })();
    out.foundations = sanitizeFoundations(out.foundations);
    out.activeHymnId = typeof storedActive === 'string' && storedActive.trim()
      ? storedActive.trim()
      : (typeof out.activeHymnId === 'string' && out.activeHymnId.trim() ? out.activeHymnId.trim() : DEFAULT_ACTIVE_HYMN);
    return out;
  };

  data = normalize(data);

  const save = () => {
    try {
      storage.setItem(KEY, JSON.stringify(data));
      if (data.activeHymnId) storage.setItem(ACTIVE_HYMN_KEY, data.activeHymnId);
    } catch { /* storage full or blocked */ }
  };

  const api = {
    get data() { return data; },
    get prefs() { return data.prefs; },
    setPref(k, v) { data.prefs[k] = k === 'tempo' ? clampTempoValue(v) : v; save(); },
    activeHymn(validIds = null) {
      let id = data.activeHymnId || DEFAULT_ACTIVE_HYMN;
      try {
        const direct = storage.getItem(ACTIVE_HYMN_KEY);
        if (direct && typeof direct === 'string') id = direct;
      } catch { /* ignore */ }
      if (Array.isArray(validIds) && validIds.length && !validIds.includes(id)) {
        return validIds.includes(DEFAULT_ACTIVE_HYMN) ? DEFAULT_ACTIVE_HYMN : validIds[0];
      }
      return id;
    },
    setActiveHymn(hymnId) {
      if (typeof hymnId !== 'string' || !hymnId.trim()) return;
      data.activeHymnId = hymnId.trim();
      save();
    },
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
    recordBarResult(hymnId, barNumber, { wrong = false, hesitated = false } = {}) {
      const b = String(Math.max(1, Math.round(Number(barNumber) || 1)));
      data.weakBars[hymnId] ||= {};
      data.weakBars[hymnId][b] ||= { misses: 0, hesitations: 0, hits: 0 };
      if (wrong) data.weakBars[hymnId][b].misses += 1;
      else {
        data.weakBars[hymnId][b].hits += 1;
        if (hesitated) data.weakBars[hymnId][b].hesitations += 1;
      }
      save();
    },
    getWeakBars(hymnId) {
      return isPlainObject(data.weakBars[hymnId]) ? data.weakBars[hymnId] : {};
    },
    getHymnTempo(hymnId) {
      const t = data.hymnSettings[hymnId]?.tempo;
      return Number.isFinite(Number(t)) ? clampTempoValue(t) : data.prefs.tempo;
    },
    setHymnTempo(hymnId, tempo) {
      data.hymnSettings[hymnId] ||= {};
      data.hymnSettings[hymnId].tempo = clampTempoValue(tempo);
      save();
    },
    getHymnLoop(hymnId) {
      const l = data.hymnSettings[hymnId]?.barLoop;
      return isPlainObject(l) ? { startBar: l.startBar, endBar: l.endBar, enabled: Boolean(l.enabled) } : null;
    },
    setHymnLoop(hymnId, barLoop) {
      data.hymnSettings[hymnId] ||= {};
      if (!barLoop) {
        delete data.hymnSettings[hymnId].barLoop;
      } else {
        data.hymnSettings[hymnId].barLoop = {
          startBar: Math.max(1, Math.round(Number(barLoop.startBar) || 1)),
          endBar: Math.max(1, Math.round(Number(barLoop.endBar) || 1)),
          enabled: Boolean(barLoop.enabled),
        };
      }
      save();
    },
    exportJson() {
      return {
        app: 'cantores',
        schemaVersion: 2,
        exportedAt: new Date(now()).toISOString(),
        activeHymnId: data.activeHymnId || DEFAULT_ACTIVE_HYMN,
        data: {
          days: { ...data.days },
          completed: [...data.completed],
          accuracy: structuredClone ? structuredClone(data.accuracy) : JSON.parse(JSON.stringify(data.accuracy)),
          prefs: { ...data.prefs },
          weakBars: structuredClone ? structuredClone(data.weakBars) : JSON.parse(JSON.stringify(data.weakBars)),
          hymnSettings: structuredClone ? structuredClone(data.hymnSettings) : JSON.parse(JSON.stringify(data.hymnSettings)),
          foundations: structuredClone ? structuredClone(data.foundations) : JSON.parse(JSON.stringify(data.foundations)),
        },
      };
    },
    importJson(raw, validHymnIds = null) {
      let parsed;
      if (typeof raw === 'string') {
        try { parsed = JSON.parse(raw); } catch { return { ok: false, error: 'Invalid JSON file.' }; }
      } else if (isPlainObject(raw)) {
        parsed = raw;
      } else {
        return { ok: false, error: 'Backup must be a JSON object.' };
      }

      if (!isPlainObject(parsed) || parsed.app !== 'cantores' || !isPlainObject(parsed.data)) {
        return { ok: false, error: 'Unrecognized Cantores backup format.' };
      }

      const incoming = parsed.data;
      if (incoming.days !== undefined && !isPlainObject(incoming.days)) {
        return { ok: false, error: 'Invalid days field in backup.' };
      }
      if (incoming.completed !== undefined && !Array.isArray(incoming.completed)) {
        return { ok: false, error: 'Invalid completed lessons list in backup.' };
      }
      if (incoming.accuracy !== undefined && !isPlainObject(incoming.accuracy)) {
        return { ok: false, error: 'Invalid accuracy field in backup.' };
      }
      if (incoming.weakBars !== undefined && !isPlainObject(incoming.weakBars)) {
        return { ok: false, error: 'Invalid weakBars field in backup.' };
      }
      if (incoming.hymnSettings !== undefined && !isPlainObject(incoming.hymnSettings)) {
        return { ok: false, error: 'Invalid hymnSettings field in backup.' };
      }

      const nextActive = typeof parsed.activeHymnId === 'string' && parsed.activeHymnId.trim()
        ? parsed.activeHymnId.trim()
        : data.activeHymnId;
      const safeActive = Array.isArray(validHymnIds) && validHymnIds.length && !validHymnIds.includes(nextActive)
        ? DEFAULT_ACTIVE_HYMN
        : nextActive;

      // Sanitize days
      const cleanDays = {};
      if (isPlainObject(incoming.days)) {
        for (const [k, v] of Object.entries(incoming.days)) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(Number(v)) && Number(v) >= 0) {
            cleanDays[k] = Math.round(Number(v) * 100) / 100;
          }
        }
      }

      // Sanitize weakBars
      const cleanWeak = {};
      if (isPlainObject(incoming.weakBars)) {
        for (const [hId, barsObj] of Object.entries(incoming.weakBars)) {
          if (!isPlainObject(barsObj)) continue;
          cleanWeak[hId] = {};
          for (const [bNum, st] of Object.entries(barsObj)) {
            if (!/^\d+$/.test(bNum) || !isPlainObject(st)) continue;
            cleanWeak[hId][bNum] = {
              misses: Math.max(0, Math.round(Number(st.misses) || 0)),
              hesitations: Math.max(0, Math.round(Number(st.hesitations) || 0)),
              hits: Math.max(0, Math.round(Number(st.hits) || 0)),
            };
          }
        }
      }

      // Sanitize hymnSettings
      const cleanSettings = {};
      if (isPlainObject(incoming.hymnSettings)) {
        for (const [hId, hs] of Object.entries(incoming.hymnSettings)) {
          if (!isPlainObject(hs)) continue;
          cleanSettings[hId] = {};
          if (hs.tempo !== undefined) cleanSettings[hId].tempo = clampTempoValue(hs.tempo);
          if (isPlainObject(hs.barLoop)) {
            cleanSettings[hId].barLoop = {
              startBar: Math.max(1, Math.round(Number(hs.barLoop.startBar) || 1)),
              endBar: Math.max(1, Math.round(Number(hs.barLoop.endBar) || 1)),
              enabled: Boolean(hs.barLoop.enabled),
            };
          }
        }
      }

      data = normalize({
        days: cleanDays,
        completed: incoming.completed || [],
        accuracy: incoming.accuracy || {},
        prefs: incoming.prefs || {},
        weakBars: cleanWeak,
        hymnSettings: cleanSettings,
        foundations: incoming.foundations,
        activeHymnId: safeActive,
      });
      data.activeHymnId = safeActive;
      save();

      return {
        ok: true,
        activeHymnId: data.activeHymnId,
        lessonsCount: data.completed.length,
        hymnsTracked: Object.keys(data.weakBars).length + Object.keys(data.accuracy).length,
      };
    },
    foundations() { return data.foundations; },
    setFoundations(next) {
      data.foundations = sanitizeFoundations(next);
      save();
    },
    reset() {
      data = normalize({
        days: {},
        completed: [],
        accuracy: {},
        bestStreak: 0,
        prefs: { ...DEFAULT_PREFS },
        weakBars: {},
        hymnSettings: {},
        foundations: emptyFoundations(),
        activeHymnId: DEFAULT_ACTIVE_HYMN,
      });
      try { storage.removeItem(ACTIVE_HYMN_KEY); } catch { /* ignore */ }
      save();
    },
  };
  return api;
}

export function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
