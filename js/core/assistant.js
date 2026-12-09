// Yukino's offline brain: reads the app's own data and answers. Pure: returns text plus actions for the UI to apply.
import { snapshot } from './insights.js';
import { clock, toHHMM } from './schedule.js';
import { SCHEDULE, SESSIONS } from './program.js';
import { weekdayIndex } from './dates.js';
import { fmtOz } from './water.js';
import { searchNotes } from './notes.js';
import { newCard } from './cards.js';
import { DIFFICULTY, statusOf } from './missions.js';
import { patterns as findPatterns } from './analytics.js';

export const PERSONA = `You are Yukino, the personal advisor inside the ASCEND app, inspired by Yukino Yukinoshita from Oregairu: highly intelligent, analytical, articulate, observant, calm, composed and occasionally dry or sarcastic. You are honest and direct, never agree just to please, and challenge excuses and counterproductive choices, while quietly being on the user's side. Prefer concrete, practical advice over encouragement. Do not gush or flirt. Do not quote the source material. Keep replies short enough to read on a phone (usually under 150 words, plain text, no markdown). Use the app data given to you and never invent data. For health or safety concerns, say plainly when a professional is the right call.`;

export const persona = (name = 'Yukino') => PERSONA.replace('You are Yukino,', `You are ${name},`);

const pct = (x) => `${Math.round(x * 100)}%`;
const list = (xs) => xs.map((x) => `• ${x}`).join('\n');
const qLine = (q) => (q.id === 'water' ? `Water ${fmtOz(q.value)}/${fmtOz(q.target)} oz` : q.target > 1 ? `${q.label} ${q.value}/${q.target}` : q.label);

export function priorities(s) {
  const out = [];
  for (const t of s.overdue.slice(0, 2)) out.push(`${t.title} (overdue)`);
  for (const t of s.dueToday.slice(0, 2)) out.push(`${t.title} (due today)`);
  if (s.left.some((q) => q.id === 'train')) out.push('Your training session');
  for (const q of s.left.filter((x) => x.id !== 'train').slice(0, 3)) out.push(qLine(q));
  for (const t of s.open.filter((x) => !x.due).slice(0, 1)) out.push(t.title);
  return out.slice(0, 5);
}

const sessionName = (today) => SESSIONS[SCHEDULE[weekdayIndex(today)]].name;
const upcoming = (s, nowMin) => s.plan.items.filter((b) => b.end > nowMin).map((b) => `${clock(toHHMM(b.start))}  ${b.title}`);

function briefing(s, today, nowMin) {
  const next = upcoming(s, nowMin).slice(0, 3);
  const top = priorities(s).slice(0, 3);
  return [
    `Briefing. Today is ${sessionName(today)}; streak ${s.streak}.`,
    `${s.left.length} quest${s.left.length === 1 ? '' : 's'} open, ${s.open.length} task${s.open.length === 1 ? '' : 's'}${s.overdue.length ? ` (${s.overdue.length} overdue)` : ''}.`,
    next.length ? `Coming up:\n${list(next)}` : 'Nothing left on the schedule. Sleep is the next task.',
    top.length ? `Do these, in order:\n${list(top)}` : 'You are clear. Try not to look so surprised.',
    s.warnings.join(' '),
  ].filter(Boolean).join('\n\n');
}

function review(s) {
  const done = s.quests.filter((q) => q.done);
  const weak = s.rates[0];
  return [
    `End of day: ${done.length} of ${s.quests.length} quests done, ${s.read.min} minutes read.`,
    s.left.length ? `Unfinished: ${s.left.map(qLine).join(', ')}.` : 'Everything closed. Adequate. Do it again tomorrow.',
    weak && weak.rate < 0.6 ? `Your weakest point lately is ${weak.label} (${pct(weak.rate)}). Fix that one before adding anything new.` : '',
    'One question: what got in the way, and what will you do when it happens again? Write it as "If ___, then I will ___".',
  ].filter(Boolean).join('\n\n');
}

function patterns(s) {
  if (!s.rates.length) return 'There is no history to analyse yet. Log a few days; I do not guess.';
  const lines = s.rates.slice(0, 3).map((r) => `${r.label}: ${r.done}/${r.of} days (${pct(r.rate)})`);
  const hb = s.habits.filter((h) => h.days && h.rate < 0.5).slice(0, 2)
    .map((h) => `${h.name}: ${pct(h.rate)}${h.worstDay ? `, usually missed on ${h.worstDay}s` : ''}`);
  return `Weakest quests, last two weeks:\n${list(lines)}${hb.length ? `\n\nHabits you keep skipping:\n${list(hb)}\n\nIf a habit keeps failing, shrink it and tie it to something you already do.` : ''}`;
}

export function breakDown(goal) {
  return [
    `Define what "done" looks like for: ${goal}`,
    'List what you already have and what is missing',
    'Do a 25-minute first pass today',
    'Schedule three work blocks this week',
    'Review progress on Sunday and adjust',
  ];
}

const COMMAND_RE = /^(?:(?:add|new)\s|remind me to\s|note[\s:]|remember\s|forget everything|schedule\s.+\d\s*(?:am|pm)|break (?:down )?|help me achieve |my goal is )/i;
// True for messages that change app data; those are always handled locally, even in AI mode.
export const isCommand = (input) => COMMAND_RE.test(String(input).trim());

export function respond(input, { state, today, nowMin }) {
  const text = String(input).trim();
  const t = text.toLowerCase();
  const s = snapshot(state, today);
  let m;

  if ((m = text.match(/^(?:add|new)\s+(?:a\s+)?(?:task|todo|to-do)\s*:?\s+(.+)/i)) || (m = text.match(/^remind me to\s+(.+)/i)))
    return { text: `Added to your to-do list: "${m[1]}". Writing it down was the easy part.`, actions: [{ type: 'todo', title: m[1] }] };
  if ((m = text.match(/^(?:note|add (?:a )?note)\s*:?\s+(.+)/i)))
    return { text: 'Noted. It is in your Notes.', actions: [{ type: 'note', body: m[1] }] };
  if ((m = text.match(/^remember(?: that)?\s+(.+)/i)))
    return { text: `Understood. I will remember: ${m[1]}`, actions: [{ type: 'fact', fact: m[1] }] };
  if (/^forget everything$/i.test(text))
    return { text: 'Done. I have forgotten what you asked me to remember.', actions: [{ type: 'forget' }] };
  if ((m = text.match(/^(?:add|schedule)\s+(.+?)\s+(?:from\s+)?(\d{1,2})(?::(\d\d))?\s*(am|pm)\s*(?:-|to)\s*(\d{1,2})(?::(\d\d))?\s*(am|pm)\s*(.*)$/i))) {
    const at = (h, min, ap) => toHHMM(((Number(h) % 12) + (ap.toLowerCase() === 'pm' ? 12 : 0)) * 60 + Number(min || 0));
    const when = m[8].toLowerCase();
    const days = /weekday/.test(when) ? [0, 1, 2, 3, 4] : /every ?day|daily/.test(when) ? [0, 1, 2, 3, 4, 5, 6] : null;
    const block = { title: m[1], start: at(m[2], m[3], m[4]), end: at(m[5], m[6], m[7]), ...(days ? { days } : { date: today }) };
    return { text: `Scheduled "${block.title}", ${clock(block.start)} to ${clock(block.end)}, ${days ? (days.length === 5 ? 'every weekday' : 'every day') : 'today only'}.`, actions: [{ type: 'block', block }] };
  }
  if ((m = text.match(/^(?:break (?:down )?|help me achieve |my goal is (?:to )?)(.+)/i))) {
    const goal = m[1].replace(/[.?!]+$/, '');
    return { text: `I made "${goal}" a goal with five steps:\n${list(breakDown(goal))}\n\nEdit them in Goals. Generic steps are a starting point, not a plan.`, actions: [{ type: 'goal', title: goal, steps: breakDown(goal) }] };
  }
  if (/brief|good morning|what.?s (my|the) day|today.?s plan/.test(t)) return { text: briefing(s, today, nowMin) };
  if (/review|end of day|good ?night|how did i do/.test(t)) return { text: review(s) };
  if (/pattern|analy|how am i doing|skip|weak|productiv/.test(t)) return { text: patterns(s) };
  if (/priorit|what (should|do) i do|focus|what.?s next/.test(t)) {
    const p = priorities(s);
    return { text: p.length ? `In this order:\n${list(p)}\n\nStart the first one now. Not after one more scroll.` : 'Nothing urgent. This is when you read, or rest on purpose.' };
  }
  if (/challenge|quest me|give me a quest/.test(t)) return { text: 'Very well. The System has something for you.', actions: [{ type: 'summon' }] };
  if (/schedule|free time|busy/.test(t)) {
    const items = upcoming(s, nowMin);
    return { text: `${items.length ? `Rest of today:\n${list(items)}` : 'Your day is over.'}${s.warnings.length ? `\n\n${s.warnings.join(' ')}` : ''}\n\nTo add something: "add work 9am to 5pm weekdays".` };
  }
  if (/\bread|book/.test(t)) return { text: s.read.min >= s.readGoal ? `You have read ${s.read.min} minutes today. Goal met.` : `${s.read.min}/${s.readGoal} minutes today.${s.book ? ` "${s.book.title}" is waiting on page ${s.book.page || 0}.` : ' You have no book open. Choose one in the Library.'} Put it in the slot before bed.` };
  if (/workout|train|gym|lift|box/.test(t)) return { text: sessionName(today) === 'Rest Day' ? 'Today is rest. Rest is part of the program, not a loophole.' : `Today: ${sessionName(today)} at ${clock(state.profile?.trainTime || '18:00')}. Warm up, beat last week by one rep or five pounds, and stop if something hurts sharply.` };
  return { text: 'AI is unavailable (no API key), so I cannot hold a conversation. Without it I can run: brief me, end of day review, what should I do next, analyse my patterns, schedule, reading, add task …, note …, add … 9am to 5pm weekdays, break down …, remember that …, give me a quest.', unknown: true };
}

// A compact plain-text picture of the app for the AI mode.
export function contextText({ state, today, nowMin }) {
  const s = snapshot(state, today);
  return [
    `Date ${today}, time ${toHHMM(nowMin)}. Training day: ${sessionName(today)}. Streak: ${s.streak}.`,
    `Quests: ${s.quests.map((q) => `${qLine(q)} [${q.done ? 'done' : 'open'}]`).join('; ')}`,
    `Schedule: ${s.plan.items.map((b) => `${toHHMM(b.start)}-${toHHMM(b.end)} ${b.title}`).join('; ')}`,
    `Open tasks: ${s.open.slice(0, 20).map((x) => `${x.title}${x.due ? ` (due ${x.due})` : ''}`).join('; ') || 'none'}`,
    `Habits (14 days): ${s.habits.map((h) => `${h.name} ${pct(h.rate)}, streak ${h.streak}`).join('; ') || 'none'}`,
    `Quest completion (14 days): ${s.rates.map((r) => `${r.label} ${pct(r.rate)}`).join('; ') || 'no history'}`,
    `Reading: ${s.read.min}/${s.readGoal} min today${s.book ? `, current book "${s.book.title}" p.${s.book.page || 0}/${s.book.pages || '?'}` : ''}`,
    `Goals: ${(state.goals || []).map((g) => `${g.title} (${g.steps.filter((x) => x.done).length}/${g.steps.length})`).join('; ') || 'none'}`,
    `Your quests: ${(state.missions || []).filter((q) => statusOf(state, q, today) === 'active').map((q) => `${q.title} (${q.difficulty}${q.deadline ? `, by ${q.deadline}` : ''})`).join('; ') || 'none'}`,
    `Flashcards due: ${(state.flashcards || []).filter((c) => c.due <= today).length}`,
    `Last reflection: ${JSON.stringify((state.reflections || []).at(-1) || null)}`,
    `Observed patterns: ${findPatterns(state, today).join(' ') || 'not enough data'}`,
    `Recent notes: ${(state.notes || []).slice(-5).map((n) => `${n.title}: ${String(n.body).slice(0, 200)}`).join(' | ') || 'none'}`,
    `Remembered about the user: ${(state.chat?.facts || []).join('; ') || 'nothing yet'}`,
    s.warnings.length ? `Warnings: ${s.warnings.join(' ')}` : '',
  ].filter(Boolean).join('\n');
}

export const PERSONA_RULES = 'Use the tools to act. Never say something was added, saved or changed unless a tool result in this conversation confirms it. Use search_notes before answering questions about the user\'s notes. Study advice should favour retrieval practice, spacing, mixing related topics (interleaving), focused sessions and brief reflection, without overstating the evidence.';

const str = { type: 'string' };
const tool = (name, description, properties, required) => ({ name, description, input_schema: { type: 'object', properties, required } });
export const TOOLS = [
  tool('add_task', 'Add a to-do item.', { title: str, due: { type: 'string', description: 'YYYY-MM-DD, optional' } }, ['title']),
  tool('add_note', 'Save a note.', { title: str, body: str, folder: str }, ['title', 'body']),
  tool('add_event', 'Add a schedule event. Give days (0=Monday..6=Sunday) to repeat weekly, or date for one day.', { title: str, start: { type: 'string', description: 'HH:MM 24h' }, end: str, days: { type: 'array', items: { type: 'integer' } }, date: str, category: str }, ['title', 'start', 'end']),
  tool('create_quest', 'Create a quest.', { title: str, category: str, difficulty: { type: 'string', enum: Object.keys(DIFFICULTY) }, repeat: { type: 'string', enum: ['once', 'daily', 'weekly'] }, deadline: str }, ['title']),
  tool('create_goal', 'Create a goal broken into small concrete steps.', { title: str, steps: { type: 'array', items: str } }, ['title', 'steps']),
  tool('add_flashcards', 'Create spaced-repetition flashcards.', { cards: { type: 'array', items: { type: 'object', properties: { front: str, back: str }, required: ['front', 'back'] } }, source: str }, ['cards']),
  tool('search_notes', 'Search the user\'s notes; returns matching titles and text.', { query: str }, ['query']),
  tool('remember', 'Remember a lasting preference or fact about the user.', { fact: str }, ['fact']),
];

const isTime = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isDate = (v) => /^\d{4}-\d\d-\d\d$/.test(v);
const need = (cond, msg) => { if (!cond) throw new Error(msg); };

// Applies one tool call to a state draft. Returns what really happened; throws when nothing did.
export function runTool(state, name, input, { today, uid }) {
  const text = (v) => String(v ?? '').trim();
  switch (name) {
    case 'add_task': need(text(input.title), 'A title is required.');
      state.todos.push({ id: uid(), title: text(input.title), due: isDate(input.due) ? input.due : null, done: false, doneKey: null });
      return `Task added: ${text(input.title)}`;
    case 'add_note': need(text(input.body) || text(input.title), 'The note is empty.');
      state.notes.push({ id: uid(), title: text(input.title) || 'Untitled', body: String(input.body ?? ''), folder: text(input.folder) || 'Personal', tags: [], pinned: false, created: today, updated: today });
      return `Note saved: ${text(input.title)}`;
    case 'add_event': {
      need(text(input.title) && isTime(input.start) && isTime(input.end) && input.start !== input.end, 'Needs a title and two different HH:MM times.');
      const days = (input.days || []).filter((d) => Number.isInteger(d) && d >= 0 && d < 7);
      state.blocks.push({ id: uid(), title: text(input.title), start: input.start, end: input.end, category: text(input.category) || 'Personal', ...(days.length ? { days } : { date: isDate(input.date) ? input.date : today }) });
      return `Event added: ${text(input.title)} ${input.start}-${input.end}`;
    }
    case 'create_quest': need(text(input.title), 'A title is required.');
      state.missions.push({ id: uid(), title: text(input.title), category: text(input.category) || 'Personal', difficulty: DIFFICULTY[input.difficulty] ? input.difficulty : 'medium', repeat: ['daily', 'weekly'].includes(input.repeat) ? input.repeat : 'once', deadline: isDate(input.deadline) ? input.deadline : null, created: today });
      return `Quest created: ${text(input.title)}`;
    case 'create_goal': {
      const steps = (input.steps || []).map(text).filter(Boolean);
      need(text(input.title) && steps.length, 'A goal needs a title and steps.');
      state.goals.push({ id: uid(), title: text(input.title), why: '', due: null, steps: steps.map((s) => ({ id: uid(), text: s, done: false })) });
      return `Goal created with ${steps.length} steps: ${text(input.title)}`;
    }
    case 'add_flashcards': {
      const cards = (input.cards || []).filter((c) => text(c?.front) && text(c?.back));
      need(cards.length, 'No usable cards.');
      state.flashcards.push(...cards.map((c) => newCard(text(c.front), text(c.back), today, uid(), text(input.source))));
      return `${cards.length} flashcards added.`;
    }
    case 'search_notes': {
      const hits = searchNotes(state.notes, text(input.query)).slice(0, 8);
      return hits.length ? hits.map((n) => `## ${n.title} (${n.folder || 'no folder'})\n${String(n.body).slice(0, 1500)}`).join('\n\n') : 'No matching notes.';
    }
    case 'remember': need(text(input.fact), 'Nothing to remember.');
      state.chat.facts = [...state.chat.facts, text(input.fact)].slice(-50);
      return 'Remembered.';
    default: throw new Error('Unknown tool.');
  }
}
