// "System" quests: random small challenges that pop up like a game alert.
export const SYSTEM_QUESTS = [
  ['body', 'Do 30 push-ups, any number of sets'], ['body', 'Walk for 10 minutes without your phone'],
  ['body', 'Hold a plank for 60 seconds'], ['body', 'Do 50 bodyweight squats'], ['body', 'Stretch hips and shoulders for 5 minutes'],
  ['body', 'Shadowbox one 3-minute round'], ['health', 'Drink 16 oz of water right now'], ['health', 'Make your next meal protein-first'],
  ['health', 'Step outside for 10 minutes of daylight'], ['health', 'No more caffeine today'],
  ['mind', 'Read 10 pages of a real book'], ['mind', 'Write 5 lines about what you learned today'], ['mind', 'Sit still and breathe for 5 minutes'],
  ['mind', 'Learn one new thing and explain it back from memory'], ['focus', 'One 25-minute block: one task, phone in another room'],
  ['focus', 'Finish the oldest task on your to-do list'], ['focus', 'Clear your desk or one drawer'], ['focus', "Write tomorrow's top three tasks"],
  ['focus', 'Reply to one message you have been avoiding'], ['social', 'Send someone a genuine thank-you'],
  ['social', 'Call or text a family member'], ['social', 'Ask one person a real question and listen'],
  ['discipline', 'No social media for the next hour'], ['discipline', 'Make your bed and reset your room'],
  ['discipline', "Set out tomorrow's clothes and gym gear"], ['discipline', 'Start the thing you are putting off, for just 2 minutes'],
].map(([cat, text]) => ({ cat, text }));

export const todaysAlerts = (state, key) => (state.system?.log || []).filter((x) => x.key === key);
export const activeAlert = (state, key) => todaysAlerts(state, key).find((x) => x.status === 'active') || null;

// Pick a quest not seen recently, leaning toward the categories in `weak`.
export function pickQuest(state, weak = [], rand = Math.random) {
  const recent = new Set((state.system?.log || []).slice(-10).map((x) => x.text));
  const pool = SYSTEM_QUESTS.filter((q) => !recent.has(q.text));
  const weighted = pool.flatMap((q) => (weak.includes(q.cat) ? [q, q, q] : [q]));
  return weighted[Math.floor(rand() * weighted.length)];
}

export const GAP_MS = 3 * 60 * 60 * 1000;

export function shouldAlert(state, key, now) {
  const sys = state.system;
  if (!sys?.enabled || !state.profile) return false;
  const hour = new Date(now).getHours();
  if (hour < 9 || hour >= 21) return false;
  if (activeAlert(state, key)) return false;
  return todaysAlerts(state, key).length < (sys.perDay || 2) && now - (sys.lastAt || 0) >= GAP_MS;
}
