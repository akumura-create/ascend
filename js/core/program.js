// Reon's 4-day Upper/Lower split (from "Home Gym Routine.pdf"), as data.

const ex = (id, name, sets, repMin, repMax, kind, opts = {}) => ({
  id, name, sets, repMin, repMax, kind,
  upper: opts.upper ?? false, heavy: opts.heavy ?? false, mainLift: opts.main ?? false,
  perLeg: opts.perLeg ?? false,
});
const U = { upper: true };

export const SESSIONS = {
  upperA: {
    name: 'Upper A', focus: 'Strength', exercises: [
      ex('bench', 'Bench press', 4, 5, 5, 'barbell', { ...U, heavy: true, main: true }),
      ex('row', 'Barbell row', 4, 6, 8, 'barbell', { ...U, heavy: true, main: true }),
      ex('ohp', 'Overhead press, standing', 3, 6, 8, 'barbell', { ...U, heavy: true, main: true }),
      ex('pullups', 'Pull-ups', 3, 6, 10, 'bodyweight', U),
      ex('hammer', 'Hammer curl', 3, 10, 12, 'dumbbell', U),
      ex('shrug', 'Barbell shrug', 3, 10, 12, 'barbell', U),
      ex('lateral', 'Plate lateral raise', 3, 12, 15, 'plate', U),
      ex('pushdown', 'Rope triceps pushdown', 3, 10, 12, 'cable', U),
    ],
  },
  lowerA: {
    name: 'Lower A', focus: 'Squat focus', exercises: [
      ex('squat', 'Back squat', 4, 5, 5, 'barbell', { heavy: true, main: true }),
      ex('rdl', 'Romanian deadlift', 3, 8, 8, 'barbell'),
      ex('splitsquat', 'Split squat or reverse lunge', 3, 8, 10, 'barbell', { perLeg: true }),
      ex('calfbar', 'Calf raise, bar on back', 4, 12, 15, 'barbell'),
      ex('legraise', 'Hanging leg raise', 3, 10, 15, 'bodyweight'),
    ],
  },
  upperB: {
    name: 'Upper B', focus: 'Size', exercises: [
      ex('cgbench', 'Close-grip bench press', 3, 8, 10, 'barbell', { ...U, heavy: true }),
      ex('chinups', 'Chin-ups', 3, 8, 12, 'bodyweight', U),
      ex('pulldown', 'Lat pulldown', 3, 10, 12, 'cable', U),
      ex('cgpushups', 'Close-grip push-ups', 2, 0, 0, 'failure', U),
      ex('lateral', 'Plate lateral raise', 3, 12, 15, 'plate', U),
      ex('ropecurl', 'Rope curl', 3, 10, 12, 'cable', U),
      ex('facepull', 'Rope face pull', 3, 15, 15, 'cable', U),
    ],
  },
  lowerB: {
    name: 'Lower B', focus: 'Hinge focus', exercises: [
      ex('deadlift', 'Deadlift', 3, 5, 5, 'barbell', { heavy: true, main: true }),
      ex('frontsquat', 'Front squat or pause squat', 3, 6, 8, 'barbell'),
      ex('hipthrust', 'Barbell hip thrust', 3, 10, 12, 'barbell'),
      ex('calf', 'Calf raise', 4, 12, 15, 'barbell'),
      ex('plank', 'Plank', 3, 45, 60, 'timed'),
    ],
  },
  bag: { name: 'Bag Rounds', focus: '6–8 × 3 min', exercises: [] },
  bagWalk: { name: 'Bag Rounds + Walk', focus: 'Rounds, then incline walk', exercises: [] },
  cindy: { name: 'Cindy', focus: 'As many rounds as you can', exercises: [] },
  rest: { name: 'Rest Day', focus: 'Recover · optional walk', exercises: [] },
};

export const SCHEDULE = ['upperA', 'lowerA', 'bag', 'upperB', 'lowerB', 'bagWalk', 'rest'];

export const LIFT_SESSIONS = ['upperA', 'lowerA', 'upperB', 'lowerB'];

export const MAIN_LIFTS = ['bench', 'squat', 'deadlift', 'ohp', 'row'];

export const BAG = { rounds: 8, minRounds: 6, workSec: 180, restSec: 60, burstSec: 30 };

export const WALK = { minutes: 30, note: '10–12% incline · 3–3.5 mph' };

// The "Cindy" benchmark: rounds of these, back to back, until the clock stops.
export const CINDY = { minutes: [10, 15, 20], moves: [{ name: 'Pull-ups', reps: 5 }, { name: 'Push-ups', reps: 10 }, { name: 'Air squats', reps: 15 }] };

export const TECHNIQUES = {
  squat: 'Earthbreaker',
  deadlift: 'Mountain Pull',
  bench: 'Iron Palm Thrust',
  ohp: 'Heaven Lift',
  row: 'Undertow',
};

export const MOTTO = 'Beat last week by one rep or five pounds.';

export function findExercise(id) {
  for (const s of Object.values(SESSIONS)) {
    const e = s.exercises.find((x) => x.id === id);
    if (e) return e;
  }
  return null;
}
