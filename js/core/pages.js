// How much of a book to read today. `book.page` is the number of pages finished.
import { daysBetween } from './dates.js';

export const DEFAULT_PER_DAY = 10;

// Where the book stood when today's reading began, so the day's target doesn't move as you read.
export const startOfDay = (book, today) => (book.dayStart?.key === today ? book.dayStart.page : book.page || 0);

// Pages already read today before the bookmark was last moved.
const carriedOf = (book, today) => (book.dayStart?.key === today ? book.dayStart.carried || 0 : 0);

export function perDay(book, today) {
  const plan = book.plan || {};
  if (plan.by) {
    const days = Math.max(1, daysBetween(today, plan.by) + 1);
    return Math.max(1, Math.ceil((book.pages - startOfDay(book, today) + carriedOf(book, today)) / days));
  }
  return Math.max(1, plan.perDay || DEFAULT_PER_DAY);
}

export function todayPlan(book, today) {
  const from = Math.min(startOfDay(book, today), book.pages);
  const carried = carriedOf(book, today);
  const count = Math.max(0, Math.min(perDay(book, today), carried + book.pages - from));
  const read = Math.max(0, Math.min(count, carried + Math.max(0, (book.page || 0) - from)));
  const to = Math.min(book.pages, from + Math.max(0, count - carried));
  return { from, to, count, read, left: count - read, done: read >= count };
}

// Move the bookmark to a page (0-based). Skipped pages don't count as read; today's count is kept.
export function jumpTo(book, index, today) {
  const target = Math.max(0, Math.min(book.pages - 1, Math.floor(index) || 0));
  return { ...book, page: target, status: 'reading', dayStart: { key: today, page: target, carried: todayPlan(book, today).read } };
}

export function daysToFinish(book, today) {
  const left = book.pages - (book.page || 0);
  return left <= 0 ? 0 : Math.ceil(left / perDay(book, today));
}
