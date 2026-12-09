// Flashcards with spaced repetition: intervals grow when you recall, reset when you don't.
import { addDays } from './dates.js';

export const GRADES = ['Again', 'Hard', 'Good', 'Easy'];

export function newCard(front, back, today, id, source = '') {
  return { id, front: front.trim(), back: back.trim(), source, due: today, interval: 0, ease: 2.5, reps: 0, lapses: 0 };
}

export function review(card, grade, today) {
  let { interval, ease, reps, lapses } = card;
  if (grade === 0) { reps = 0; interval = 0; lapses += 1; ease = Math.max(1.3, ease - 0.2); } else {
    reps += 1;
    ease = Math.max(1.3, ease + [0, -0.15, 0, 0.15][grade]);
    if (reps === 1) interval = grade === 3 ? 3 : 1;
    else if (reps === 2) interval = grade === 1 ? 3 : grade === 3 ? 8 : 6;
    else interval = Math.max(interval + 1, Math.round(interval * (grade === 1 ? 1.2 : grade === 3 ? ease * 1.3 : ease)));
  }
  return { ...card, interval, ease, reps, lapses, due: addDays(today, interval) };
}

export const dueCards = (cards, today) => (cards || []).filter((c) => c.due <= today);

// "Question :: Answer" lines in a note or annotation.
export function cardsFromText(text) {
  return String(text).split('\n').map((l) => l.replace(/^\s*[-*]\s+/, '').split('::')).filter((p) => p.length === 2 && p[0].trim() && p[1].trim()).map(([f, b]) => [f.trim(), b.trim()]);
}
