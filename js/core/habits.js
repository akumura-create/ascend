import { addDays } from './dates.js';

// Custom daily habits: the user's own, fully editable. Check-ins live in days[key].habits (a list of ids).
export const MAX_HABITS = 12;

export const habitsDoneOn = (state, key) => {
  const live = new Set((state.habits || []).map((x) => x.id));
  return (state.days[key]?.habits || []).filter((id) => live.has(id));
};

export function habitCheckins(state) {
  return Object.keys(state.days).reduce((n, key) => n + habitsDoneOn(state, key).length, 0);
}

// Consecutive days checked, counting back from today (today still open doesn't break it).
export function habitStreak(state, id, today) {
  const has = (k) => !!state.days[k]?.habits?.includes(id);
  let k = has(today) ? today : addDays(today, -1), n = 0;
  while (has(k)) { n++; k = addDays(k, -1); }
  return n;
}

// A 2024 meta-analysis reported median times to habit formation of about 59-66 days.
export const HABIT_HORIZON = 66;

export const cleanName = (text) => String(text ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
