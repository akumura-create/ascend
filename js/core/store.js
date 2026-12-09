// All app data is one JSON object in localStorage.

export const STORAGE_KEY = 'ascend.v1';

const workBlock = () => ({ id: 'work-default', title: 'Work', start: '09:00', end: '17:00', days: [0, 1, 2, 3, 4] });

export function defaultState() {
  return {
    version: 1,
    profile: null,
    days: {},
    workouts: [],
    todos: [],
    habits: [],
    questEdits: {},
    customQuests: [],
    blocks: [workBlock()],
    workSeeded: true,
    notes: [],
    goals: [],
    books: [],
    readingGoalMin: 20,
    readingTimer: null,
    system: { enabled: true, perDay: 2, log: [], lastAt: 0 },
    missions: [],
    questLog: [],
    flashcards: [],
    readSessions: [],
    reflections: [],
    focusSessions: [],
    prefs: {},
    chat: { messages: [], facts: [] },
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

// Saved data from before the default work hours gets them once; deleting them afterwards sticks.
export function upgrade(saved) {
  const s = { ...defaultState(), ...saved };
  if (!saved.workSeeded) {
    const own = saved.blocks || [];
    s.blocks = own.some((b) => /^work$/i.test(b.title)) ? own : [...own, workBlock()];
  }
  return s;
}

export function load(storage = store()) {
  const raw = storage?.getItem(STORAGE_KEY);
  if (!raw) return defaultState();
  try {
    return upgrade(JSON.parse(raw));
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
    && ['weights', 'favorites', 'penaltyLog', 'habits', 'customQuests', 'blocks', 'notes', 'books', 'missions', 'questLog', 'flashcards', 'readSessions', 'reflections', 'focusSessions'].every((k) => s[k] === undefined || (Array.isArray(s[k]) && s[k].every(isObj)))
    && (s.shadowsDefeated === undefined || (Array.isArray(s.shadowsDefeated) && s.shadowsDefeated.every((x) => typeof x === 'string')))
    && (s.goals === undefined || (Array.isArray(s.goals) && s.goals.every((g) => isObj(g) && Array.isArray(g.steps) && g.steps.every(isObj))))
    && (s.system === undefined || (isObj(s.system) && Array.isArray(s.system.log)))
    && (s.chat === undefined || (isObj(s.chat) && Array.isArray(s.chat.messages) && Array.isArray(s.chat.facts)))
    && [s.profile, s.penalty, s.questEdits, s.prefs].every((v) => v == null || isObj(v))
    && ['streak', 'bestStreak'].every((k) => s[k] === undefined || Number.isFinite(s[k]));
  if (!ok) throw new Error('That backup looks damaged, so nothing was changed.');
  return upgrade(s);
}
