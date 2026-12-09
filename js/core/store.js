// All app data is one JSON object in localStorage.

export const STORAGE_KEY = 'ascend.v1';

export function defaultState() {
  return {
    version: 1,
    profile: null,
    days: {},
    workouts: [],
    todos: [],
    habits: [],
    weights: [],
    favorites: [],
    penalty: null,
    penaltyLog: [],
    streak: 0,
    bestStreak: 0,
    lastRollover: null,
    rankSeen: 'E',
    shadowsDefeated: [],
    lastBackup: null,
  };
}

const store = () => globalThis.localStorage;

export function load(storage = store()) {
  const raw = storage?.getItem(STORAGE_KEY);
  if (!raw) return defaultState();
  try {
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    storage.setItem(STORAGE_KEY + '.corrupt', raw);
    return defaultState();
  }
}

export function save(state, storage = store()) {
  storage?.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function exportBackup(state) {
  return JSON.stringify({ app: 'ascend', exportedAt: new Date().toISOString(), state }, null, 2);
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function importBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('That file is not a valid backup.'); }
  if (!data || data.app !== 'ascend' || !data.state) throw new Error('That file is not an ASCEND backup.');
  const s = data.state;
  const ok = s.version === 1 && isObj(s.days) && Object.values(s.days).every(isObj)
    && ['workouts', 'todos'].every((k) => Array.isArray(s[k]) && s[k].every(isObj))
    && ['weights', 'favorites', 'penaltyLog', 'habits'].every((k) => s[k] === undefined || (Array.isArray(s[k]) && s[k].every(isObj)))
    && (s.shadowsDefeated === undefined || (Array.isArray(s.shadowsDefeated) && s.shadowsDefeated.every((x) => typeof x === 'string')))
    && [s.profile, s.penalty].every((v) => v == null || isObj(v))
    && ['streak', 'bestStreak'].every((k) => s[k] === undefined || Number.isFinite(s[k]));
  if (!ok) throw new Error('That backup looks damaged, so nothing was changed.');
  return { ...defaultState(), ...s };
}
