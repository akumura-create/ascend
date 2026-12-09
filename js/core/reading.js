// Reading: books and articles, sessions, and minutes and pages per day (days[key].read = { min, pages }).
import { addDays } from './dates.js';

export const STATUSES = [['reading', 'Currently Reading'], ['queued', 'Want to Read'], ['paused', 'Paused'], ['done', 'Completed']];

export const goalMinutes = (state) => state.readingGoalMin || 20;

export const readOn = (state, key) => ({ min: 0, pages: 0, ...(state.days[key]?.read || {}) });

export function readingGoalDays(state) {
  const goal = goalMinutes(state);
  return Object.values(state.days).filter((d) => (d.read?.min || 0) >= goal).length;
}

export function bookProgress(book) {
  return book.pages > 0 ? Math.max(0, Math.min(1, (book.page || 0) / book.pages)) : 0;
}

// Move a book to a new page; returns the pages newly read (never negative) and the updated book.
export function turnTo(book, page) {
  const to = Math.max(0, Math.min(book.pages || Infinity, Math.floor(page) || 0));
  const status = book.pages > 0 && to >= book.pages ? 'done' : 'reading';
  return { read: Math.max(0, to - (book.page || 0)), book: { ...book, page: to, status } };
}

export function addRead(state, key, min, pages) {
  const r = readOn(state, key);
  state.days[key] = { ...(state.days[key] || {}), read: { min: Math.max(0, r.min + min), pages: r.pages + pages } };
}

export function readingStats(state, today) {
  const span = (n) => Array.from({ length: n }, (_, i) => readOn(state, addDays(today, -i)));
  const total = (list, k) => list.reduce((a, x) => a + x[k], 0);
  let k = readOn(state, today).min > 0 ? today : addDays(today, -1), streak = 0;
  while (readOn(state, k).min > 0) { streak++; k = addDays(k, -1); }
  const sessions = state.readSessions || [];
  const week = span(7), month = span(30);
  return {
    completed: (state.books || []).filter((b) => b.status === 'done').length,
    pages: Object.keys(state.days).reduce((a, key) => a + readOn(state, key).pages, 0),
    streak,
    avgSession: sessions.length ? Math.round(sessions.reduce((a, s) => a + s.min, 0) / sessions.length) : 0,
    weekMin: total(week, 'min'), weekPages: total(week, 'pages'),
    monthMin: total(month, 'min'), monthPages: total(month, 'pages'),
  };
}
