// Yukino's offline brain: reads the app's own data and answers. Pure: returns text plus actions for the UI to apply.
import { snapshot } from './insights.js';
import { clock, toHHMM } from './schedule.js';
import { SCHEDULE, SESSIONS } from './program.js';
import { weekdayIndex } from './dates.js';
import { fmtOz } from './water.js';
import { HABIT_HORIZON } from './habits.js';

export const PERSONA = `You are Yukino, the personal advisor inside the ASCEND app, inspired by Yukino Yukinoshita from Oregairu: highly intelligent, analytical, articulate, observant, calm, composed and occasionally dry or sarcastic. You are honest and direct, never agree just to please, and challenge excuses and counterproductive choices, while quietly being on the user's side. Prefer concrete, practical advice over encouragement. Do not gush or flirt. Do not quote the source material. Keep replies short enough to read on a phone (usually under 150 words, plain text, no markdown). Use the app data given to you and never invent data. For health or safety concerns, say plainly when a professional is the right call.`;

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

const WHY = {
  habit: `Habits take longer than people pretend: a 2024 meta-analysis (Singh et al.) found medians of about 59-66 days, with wide variation. So aim for ${HABIT_HORIZON} days, not 7.`,
  track: 'Monitoring progress improves goal attainment, more so when you physically record it (Harkin et al., 2016, 138 experiments). That is why you log things here instead of "just knowing".',
  ifthen: 'If-then plans ("If it is 7am, then I lace my shoes") move the decision earlier. A meta-analysis in smoking cessation (McWilliams et al., 2019) found they helped.',
  sleep: 'Sleep extension had the clearest performance benefit in a review of athlete sleep studies (Bonnar et al., 2018). Training harder on less sleep is a poor trade.',
  break: 'Breaking up sitting is worth doing; the evidence that it sharpens thinking is limited and mixed (Chueh et al., 2022). I will not oversell it.',
};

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
  if (/\b(why|research|science|evidence)\b|how long.*habit/.test(t)) {
    const k = /sleep/.test(t) ? 'sleep' : /if.?then|plan/.test(t) ? 'ifthen' : /track|log|monitor/.test(t) ? 'track' : /break|sit/.test(t) ? 'break' : 'habit';
    return { text: `${WHY[k]}\n\nSources are on the Research page.` };
  }
  if (/tired|lazy|don.?t (want|feel)|can.?t|too busy|tomorrow|motivat|excuse|skip (the|my|today)/.test(t))
    return { text: `${/tired|sleep/.test(t) ? 'If you are actually exhausted or ill, rest and go to bed on time. If you are merely reluctant, ' : 'Wanting to is not a requirement. '}do ten minutes of it. If you still want to stop then, you may.${s.left.length ? ` Start with: ${qLine(s.left[0])}.` : ''}` };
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
  if (/^(hi|hey|hello|yo)\b/.test(t)) return { text: `Hello. You have ${s.left.length} quests open. Shall we skip the small talk?` };
  if (/thank/.test(t)) return { text: 'You are welcome. Gratitude is nice; follow-through is nicer.' };
  return { text: 'I can brief you, review your day, rank your priorities, find your weak patterns, plan a goal ("break down learning Spanish"), add tasks, notes and schedule blocks, or explain the research. Offline I am limited to those; connect an API key (the gear above) for open conversation.', unknown: true };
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
    `Recent notes: ${(state.notes || []).slice(-5).map((n) => `${n.title}: ${String(n.body).slice(0, 200)}`).join(' | ') || 'none'}`,
    `Remembered about the user: ${(state.chat?.facts || []).join('; ') || 'nothing yet'}`,
    s.warnings.length ? `Warnings: ${s.warnings.join(' ')}` : '',
  ].filter(Boolean).join('\n');
}
