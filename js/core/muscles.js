// Which muscles each exercise works, and the training numbers shown on the Train tab.
import { SESSIONS, findExercise } from './program.js';
import { deloadSets } from './progression.js';

const m = (primary, secondary = []) => ({ primary: primary.split(' '), secondary: secondary.length ? secondary.split(' ') : [] });

export const EXERCISE_MUSCLES = {
  bench: m('chest', 'front-deltoids triceps'),
  row: m('upper-back', 'biceps back-deltoids trapezius'),
  ohp: m('front-deltoids', 'triceps trapezius abs'),
  pullups: m('upper-back', 'biceps forearm'),
  hammer: m('biceps', 'forearm'),
  shrug: m('trapezius', 'forearm'),
  lateral: m('front-deltoids back-deltoids', 'trapezius'),
  pushdown: m('triceps'),
  squat: m('quadriceps gluteal', 'hamstring lower-back abs'),
  rdl: m('hamstring gluteal', 'lower-back forearm'),
  splitsquat: m('quadriceps gluteal', 'hamstring abductors'),
  calfbar: m('calves', 'left-soleus right-soleus'),
  legraise: m('abs', 'obliques'),
  cgbench: m('triceps', 'chest front-deltoids'),
  chinups: m('upper-back biceps', 'forearm'),
  pulldown: m('upper-back', 'biceps'),
  cgpushups: m('triceps chest', 'front-deltoids'),
  ropecurl: m('biceps', 'forearm'),
  facepull: m('back-deltoids', 'trapezius upper-back'),
  deadlift: m('hamstring gluteal lower-back', 'trapezius quadriceps forearm'),
  frontsquat: m('quadriceps', 'gluteal abs'),
  hipthrust: m('gluteal', 'hamstring'),
  calf: m('calves', 'left-soleus right-soleus'),
  plank: m('abs', 'obliques lower-back'),
};

export const MUSCLE_NAMES = {
  chest: 'Chest', 'upper-back': 'Back', 'lower-back': 'Lower back', 'front-deltoids': 'Shoulders', 'back-deltoids': 'Rear delts',
  trapezius: 'Traps', biceps: 'Biceps', triceps: 'Triceps', forearm: 'Forearms', abs: 'Abs', obliques: 'Obliques',
  quadriceps: 'Quads', hamstring: 'Hamstrings', gluteal: 'Glutes', calves: 'Calves', abductors: 'Hips',
};

// Sets per muscle: a main mover counts one set, a helper half.
export function muscleSets(entries) {
  const out = {};
  for (const { exId, sets } of entries) {
    const hit = EXERCISE_MUSCLES[exId];
    if (!hit) continue;
    for (const name of hit.primary) out[name] = (out[name] || 0) + sets;
    for (const name of hit.secondary) out[name] = (out[name] || 0) + sets / 2;
  }
  return out;
}

export const sessionEntries = (sessionId, deload = false) => (SESSIONS[sessionId]?.exercises || [])
  .map((e) => ({ exId: e.id, sets: deload ? deloadSets(e.sets) : e.sets }));

// Shade 0-3 relative to the hardest-worked muscle.
export function shade(sets, max) {
  if (!sets || !max) return 0;
  const f = sets / max;
  return f >= 0.67 ? 3 : f >= 0.34 ? 2 : 1;
}

export const topMuscles = (map, n = 4) => Object.entries(map).filter(([k]) => MUSCLE_NAMES[k]).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => MUSCLE_NAMES[k]);

// Lifting a set takes about 40 s plus the rest after it; add warm-up time.
export function estimateMinutes(sessionId, deload = false) {
  const entries = sessionEntries(sessionId, deload);
  if (!entries.length) return 0;
  const seconds = entries.reduce((a, { exId, sets }) => a + sets * (40 + (findExercise(exId)?.heavy ? 150 : 75)), 8 * 60);
  return Math.round(seconds / 300) * 5;
}

// Estimated one-rep max (Epley); a single is itself.
export const e1rm = (weight, reps) => (!weight || !reps ? 0 : reps === 1 ? weight : Math.round(weight * (1 + Math.min(reps, 12) / 30)));

export const volume = (sets) => (sets || []).reduce((a, s) => a + (s.weight || 0) * (s.reps || 0), 0);

export const bestE1rm = (sets) => Math.max(0, ...(sets || []).map((s) => e1rm(s.weight, s.reps)));

export function weekTotals(workouts) {
  const sets = workouts.flatMap((w) => w.sets || []);
  const per = {};
  for (const s of sets) per[s.exId] = (per[s.exId] || 0) + 1;
  return {
    sessions: new Set(workouts.map((w) => w.key)).size,
    sets: sets.length,
    volume: volume(sets),
    muscles: muscleSets(Object.entries(per).map(([exId, n]) => ({ exId, sets: n }))),
  };
}
