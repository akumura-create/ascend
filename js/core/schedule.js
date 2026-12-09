// Today's schedule: the user's own events plus suggested ones fitted into the free time.
import { weekdayIndex } from './dates.js';
import { SCHEDULE, SESSIONS } from './program.js';
import { goalMinutes } from './reading.js';

export const EVENT_CATEGORIES = ['Work', 'Study', 'Exercise', 'Meal', 'Reading', 'Personal', 'Social', 'Break', 'Routine', 'Sleep'];

export const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
export const toHHMM = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const clock = (hhmm) => { const m = toMin(hhmm), h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };

export const SLEEP_MIN = 8.5 * 60;

// Wake and bed as minutes from this day's midnight; a bedtime after midnight counts past 24:00.
export function dayBounds(profile) {
  let bed = toMin(profile?.bedtime || '23:00');
  if (bed < 12 * 60) bed += 1440;
  const wake = profile?.wakeTime ? toMin(profile.wakeTime) : (bed + SLEEP_MIN) % 1440;
  return { wake, bed };
}

export function fixedBlocks(state, key) {
  const wd = weekdayIndex(key);
  const skip = new Set(state.days[key]?.skip || []);
  return (state.blocks || [])
    .filter((b) => (b.date ? b.date === key : b.days?.includes(wd)) && !skip.has(b.id))
    .map((b) => {
      const start = toMin(b.start);
      let end = toMin(b.end);
      if (end <= start) end += 1440;
      return { id: b.id, title: b.title, start, end, auto: false, recurring: !b.date, category: b.category || (/work/i.test(b.title) ? 'Work' : 'Personal'), desc: b.desc || '', remind: b.remind ?? null };
    });
}

function findSlot(taken, len, preferred, from, to) {
  const free = (s) => s >= from && s + len <= to && !taken.some((b) => s < b.end && s + len > b.start);
  const starts = [preferred, ...taken.map((b) => b.end), ...taken.map((b) => b.start - len), from].filter(free);
  if (!starts.length) return null;
  return starts.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))[0];
}

export function buildDay(state, key) {
  const { wake, bed } = dayBounds(state.profile);
  const wd = weekdayIndex(key);
  const skip = new Set(state.days[key]?.skip || []);
  const done = new Set(state.days[key]?.doneBlocks || []);
  const items = fixedBlocks(state, key);
  const sid = SCHEDULE[wd];
  const trainAt = toMin(state.profile?.trainTime || '18:00');
  const read = Math.max(15, goalMinutes(state));
  const openTasks = (state.todos || []).filter((t) => !t.done).length;
  // [id, category, title, length, preferred start], most important first.
  const wants = [
    ['morning', 'Routine', 'Morning routine: water, daylight', 30, wake],
    ['dinner', 'Meal', 'Dinner', 40, 19 * 60 + 30],
    sid !== 'rest' && ['train', 'Exercise', `Train: ${SESSIONS[sid].name}`, 75, trainAt],
    ['wind', 'Routine', 'Evening routine: screens away', 30, bed - 30],
    ['breakfast', 'Meal', 'Breakfast', 20, wake + 30],
    ['lunch', 'Meal', 'Lunch', 30, 12 * 60 + 30],
    ['focus', 'Study', openTasks ? 'Focus: your most important task' : 'Personal development', 60, wake + 90],
    ['read', 'Reading', `Read (${read} min)`, read, bed - 30 - read],
    ['walk', 'Break', 'Walk and stretch', 15, 15 * 60],
    ['plan', 'Routine', 'Review the day, plan tomorrow', 15, bed - 45 - read],
  ].filter(Boolean).map(([id, category, title, len, at]) => ({ id: `auto:${id}`, category, title, len, at }));
  const dropped = [];
  for (const w of wants) {
    if (skip.has(w.id)) continue;
    // Lunch inside a long work block is a break within it, not a lost item.
    const inWork = w.id === 'auto:lunch' && items.some((b) => b.category === 'Work' && b.start <= w.at && b.end >= w.at + w.len);
    const start = inWork ? w.at : findSlot(items, w.len, w.at, wake, bed);
    if (start == null) { dropped.push(w.title); continue; }
    items.push({ id: w.id, title: inWork ? 'Lunch (take it away from the desk)' : w.title, category: w.category, start, end: start + w.len, auto: true, desc: '', remind: null });
  }
  items.push({ id: 'auto:sleep', title: 'Sleep', category: 'Sleep', start: bed, end: wake + 1440, auto: true, desc: '', remind: null });
  for (const b of items) b.done = done.has(b.id);
  items.sort((a, b) => a.start - b.start || a.end - b.end);
  const busyMin = items.filter((b) => !b.auto).reduce((n, b) => n + (b.end - b.start), 0);
  return { items, wake, bed, dropped, busyHours: Math.round((busyMin / 60) * 10) / 10 };
}

// Where the day stands right now.
export function dayStatus(plan, now) {
  // A short item inside a longer one (lunch at work) counts as current.
  const live = plan.items.filter((b) => now >= b.start && now < b.end).sort((a, b) => (a.end - a.start) - (b.end - b.start));
  const current = live[0] || null;
  const next = plan.items.find((b) => b.start > now) || null;
  const items = plan.items.filter((b) => b.category !== 'Sleep');
  return {
    current, next,
    left: current ? current.end - now : null,
    completed: items.filter((b) => b.done).length,
    remaining: items.filter((b) => !b.done && b.end > now).length,
    pct: Math.round(Math.max(0, Math.min(1, (now - plan.wake) / (plan.bed - plan.wake))) * 100),
  };
}
