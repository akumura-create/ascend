// Reading: a shelf of books plus minutes and pages per day (days[key].read = { min, pages }).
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
