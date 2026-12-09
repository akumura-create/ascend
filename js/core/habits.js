// Custom daily habits: the user's own, fully editable. Check-ins live in days[key].habits (a list of ids).
export const MAX_HABITS = 12;

export const habitsDoneOn = (state, key) => {
  const live = new Set((state.habits || []).map((x) => x.id));
  return (state.days[key]?.habits || []).filter((id) => live.has(id));
};

export function habitCheckins(state) {
  return Object.keys(state.days).reduce((n, key) => n + habitsDoneOn(state, key).length, 0);
}

export const cleanName = (text) => String(text ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
