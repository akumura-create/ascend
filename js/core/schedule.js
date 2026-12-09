// Today's schedule: the user's fixed blocks plus suggested ones fitted into the free time.
import { weekdayIndex } from './dates.js';
import { SCHEDULE, SESSIONS } from './program.js';
import { goalMinutes } from './reading.js';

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
      return { id: b.id, title: b.title, start, end, auto: false, recurring: !b.date };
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
  const items = fixedBlocks(state, key);
  const sid = SCHEDULE[wd];
  const trainAt = toMin(state.profile?.trainTime || '18:00');
  const read = Math.max(15, goalMinutes(state));
  const wants = [
    { id: 'auto:morning', title: 'Wake, water, daylight', len: 30, at: wake },
    sid !== 'rest' && { id: 'auto:train', title: `Train: ${SESSIONS[sid].name}`, len: 75, at: trainAt },
    { id: 'auto:wind', title: 'Wind down, screens away', len: 30, at: bed - 30 },
    { id: 'auto:focus', title: 'Deep work: your most important task', len: 90, at: wake + 90 },
    { id: 'auto:read', title: `Read (${read} min)`, len: read, at: bed - 30 - read },
    { id: 'auto:walk', title: 'Walk and stretch', len: 20, at: 13 * 60 },
    { id: 'auto:plan', title: 'Evening review, plan tomorrow', len: 15, at: bed - 45 - read },
  ].filter(Boolean);
  const dropped = [];
  for (const w of wants) {
    if (skip.has(w.id)) continue;
    const start = findSlot(items, w.len, w.at, wake, bed);
    if (start == null) { dropped.push(w.title); continue; }
    items.push({ id: w.id, title: w.title, start, end: start + w.len, auto: true });
  }
  items.sort((a, b) => a.start - b.start || a.end - b.end);
  const busyMin = items.filter((b) => !b.auto).reduce((n, b) => n + (b.end - b.start), 0);
  return { items, wake, bed, dropped, busyHours: Math.round((busyMin / 60) * 10) / 10 };
}
