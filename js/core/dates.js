// Date helpers. Days are local "YYYY-MM-DD" keys; weeks start on Monday.

const pad = (n) => String(n).padStart(2, '0');

export function dayKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

export function daysBetween(a, b) {
  return Math.round((parseKey(b) - parseKey(a)) / 86400000);
}

export function weekdayIndex(key) {
  return (parseKey(key).getDay() + 6) % 7;
}

export function mondayOf(key) {
  return addDays(key, -weekdayIndex(key));
}

export function programWeek(startKey, key) {
  return Math.floor(daysBetween(mondayOf(startKey), mondayOf(key)) / 7) + 1;
}

export function isDeloadWeek(week) {
  return week > 0 && week % 7 === 0;
}

const ARC_TITLES = ['Foundation of Iron', 'The Wall', 'Awakening', 'Forged in Silence', 'The Long Night', 'Ascension'];

export function arcFor(week) {
  const n = Math.floor((Math.max(1, week) - 1) / 6) + 1;
  return { n, title: ARC_TITLES[(n - 1) % ARC_TITLES.length] };
}

export function episodeNumber(sessionsDoneBefore) {
  return sessionsDoneBefore + 1;
}
