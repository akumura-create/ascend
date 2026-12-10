// The coach: technique cues, and advice on doing more or less, worked out from the training log.
import { SESSIONS, SCHEDULE, MAIN_LIFTS, findExercise } from './program.js';
import { addDays, weekdayIndex, daysBetween } from './dates.js';
import { bestE1rm } from './muscles.js';

export const CUES = {
  bench: ['Shoulder blades pinned back and down', 'Feet planted, drive through your heels', 'Bar to lower chest, elbows about 45° from your sides'],
  row: ['Hinge to roughly 45° and hold it', 'Pull to your lower ribs, elbows back', 'No bouncing the weight off your hips'],
  ohp: ['Squeeze glutes and abs so your back does not arch', 'Move your head back, press straight up, then push it through', 'Forearms vertical at the bottom'],
  pullups: ['Start from a dead hang, shoulders down', 'Drive elbows toward your ribs', 'Chin over the bar, lower under control'],
  hammer: ['Palms face each other the whole way', 'Elbows stay at your sides', 'Lower for two seconds'],
  shrug: ['Straight up, no rolling', 'Pause one second at the top', 'Let the bar stretch you at the bottom'],
  lateral: ['Lead with your elbows', 'Stop at shoulder height', 'Go lighter than you think and control it'],
  pushdown: ['Elbows pinned to your sides', 'Spread the rope at the bottom', 'Only your forearms move'],
  squat: ['Big breath and brace before each rep', 'Knees track over your toes', 'Whole foot flat, drive up through mid-foot'],
  rdl: ['Push your hips back, knees soft', 'Bar stays touching your legs', 'Stop when your back wants to round'],
  splitsquat: ['Drop the back knee straight down', 'Front foot flat, push through it', 'Finish the weaker leg first and match it'],
  calfbar: ['Full stretch at the bottom', 'Pause at the top', 'No bouncing'],
  legraise: ['Tilt your pelvis up, don’t just swing your legs', 'Lower slowly', 'Stop the swing between reps'],
  cgbench: ['Hands about shoulder width', 'Elbows tucked close', 'Touch lower on the chest than a normal bench'],
  chinups: ['Palms toward you, full hang at the bottom', 'Chest to the bar, not chin forward', 'Add weight once 12 reps is easy'],
  pulldown: ['Sit tall, small lean back', 'Pull to the top of your chest', 'Control the way up'],
  cgpushups: ['Body in one straight line', 'Hands under your chest, elbows back', 'Stop a rep before your form breaks'],
  ropecurl: ['Elbows still', 'Squeeze at the top', 'Full straighten at the bottom'],
  facepull: ['Pull toward your forehead, elbows high', 'Thumbs point behind you at the end', 'Light weight, clean reps'],
  deadlift: ['Bar over mid-foot, shins to the bar', 'Pull the slack out before you lift', 'Push the floor away, hips and chest rise together'],
  frontsquat: ['Elbows high so the bar sits on your shoulders', 'Stay upright', 'Pause one second at the bottom'],
  hipthrust: ['Chin tucked, ribs down', 'Drive through your heels', 'Hold the top for a second'],
  calf: ['Full range, slow', 'Pause at the top', 'Let your heels drop below the step'],
  plank: ['Ribs down, glutes tight', 'Push the floor away with your forearms', 'Breathe; end the set when your hips sag'],
};

export const BAG_CUES = ['Hands back to your face after every punch', 'Turn the hip and rear foot into power shots', 'Breathe out sharply as you punch', 'Move your feet, don’t stand square to the bag', 'Wrap your hands before the first round'];
export const CINDY_CUES = ['Pick a pace you could hold for the whole clock', 'Break push-ups early, before you fail', 'Squat below parallel and stand all the way up'];

const keysOf = (state) => new Set(state.workouts.filter((w) => w.finished).map((w) => w.key));

// Training days in a row, ending yesterday.
export function daysInARow(state, today) {
  const keys = keysOf(state);
  let n = 0;
  while (keys.has(addDays(today, -1 - n))) n++;
  return n;
}

// A main lift whose estimated max has not gone up over its last three sessions.
export function stalledLift(state) {
  const done = state.workouts.filter((w) => w.finished).sort((a, b) => (a.key < b.key ? -1 : 1));
  for (const id of MAIN_LIFTS) {
    const bests = done.map((w) => bestE1rm((w.sets || []).filter((s) => s.exId === id))).filter(Boolean);
    if (bests.length >= 4 && Math.max(...bests.slice(-3)) <= Math.max(...bests.slice(0, -3))) return findExercise(id).name;
  }
  return null;
}

// feel: 'fresh' | 'ok' | 'rough' | undefined. Actions: 'light' (fewer sets), 'cindy' (add a finisher).
export function advise(state, today) {
  const sid = SCHEDULE[weekdayIndex(today)];
  const feel = state.days[today]?.feel;
  const keys = [...keysOf(state)].filter((k) => k < today).sort();
  const lift = !['rest', 'bag', 'bagWalk'].includes(sid);
  const run = daysInARow(state, today);
  const gap = keys.length ? daysBetween(keys.at(-1), today) : 0;
  const week = keys.filter((k) => k >= addDays(today, -7)).length;
  const stalled = stalledLift(state);

  if (feel === 'rough') {
    return sid === 'rest'
      ? { title: 'Rest properly today', text: 'It’s a rest day. Walk, stretch, eat well and get to bed early.', actions: [] }
      : { title: 'Do less today', text: lift ? 'Run the lighter version: fewer sets, same weights or a bit under. Showing up still counts.' : 'Cut the rounds to six and stay technical. No all-out bursts.', actions: lift ? ['light'] : [] };
  }
  if (run >= 5 && sid !== 'rest') return { title: 'You’ve earned an easier one', text: `${run} days in a row. Trim the volume today so next week stays strong.`, actions: lift ? ['light'] : [] };
  if (gap >= 4) return { title: 'Ease back in', text: `${gap} days since your last session. Start about 10% lighter and leave two reps in the tank.`, actions: lift ? ['light'] : [] };
  if (sid === 'rest') return { title: 'Recovery day', text: week >= 5 ? 'Big week. A walk and sleep are the work today.' : 'You’re short on sessions this week. A 10 minute Cindy is a good way to top it up.', actions: week >= 5 ? [] : ['cindy'] };
  if (feel === 'fresh') return { title: 'Good day to push', text: `Go after one extra rep on your first lift${lift ? '' : ' of the day'}, then add a short Cindy if you have gas left.`, actions: ['cindy'] };
  if (stalled && lift) return { title: `${stalled} has stalled`, text: 'Drop the weight 10% next time you do it, get clean reps, and build back up over two or three weeks.', actions: [] };
  if (keys.length >= 3 && week < 3) return { title: 'Add a little this week', text: `${week} session${week === 1 ? '' : 's'} in the last 7 days. A 10 minute Cindy after today’s work will close the gap.`, actions: ['cindy'] };
  if (!keys.length) return { title: 'First session', text: 'Pick weights you could do for two more reps. The log builds from here, and so does my advice.', actions: [] };
  return { title: 'On track', text: `${SESSIONS[sid].name} today. Beat last time by one rep or five pounds.`, actions: [] };
}
