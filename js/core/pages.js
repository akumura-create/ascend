// How much of a book to read today. `book.page` is the number of pages finished.
import { daysBetween } from './dates.js';

export const DEFAULT_PER_DAY = 10;

// Where the book stood when today's reading began, so the day's target doesn't move as you read.
export const startOfDay = (book, today) => (book.dayStart?.key === today ? book.dayStart.page : book.page || 0);

export function perDay(book, today) {
  const plan = book.plan || {};
  if (plan.by) {
    const days = Math.max(1, daysBetween(today, plan.by) + 1);
    return Math.max(1, Math.ceil((book.pages - startOfDay(book, today)) / days));
  }
  return Math.max(1, plan.perDay || DEFAULT_PER_DAY);
}

export function todayPlan(book, today) {
  const from = Math.min(startOfDay(book, today), book.pages);
  const to = Math.min(book.pages, from + perDay(book, today));
  const page = book.page || 0;
  const count = to - from;
  const read = Math.max(0, Math.min(count, page - from));
  return { from, to, count, read, left: count - read, done: read >= count };
}

export function daysToFinish(book, today) {
  const left = book.pages - (book.page || 0);
  return left <= 0 ? 0 : Math.ceil(left / perDay(book, today));
}
