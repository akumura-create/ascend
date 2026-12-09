// Progression rules from the plan's "How to progress" box.
import { TECHNIQUES } from './program.js';

const topWeight = (sets) => Math.max(...sets.map((s) => s.weight || 0));

export function suggestNext(ex, lastSets) {
  const sets = (lastSets || []).filter((s) => s && Number.isFinite(s.reps));
  if (ex.kind === 'failure') {
    const best = sets.length ? Math.max(...sets.map((s) => s.reps)) : 0;
    return { weight: 0, reps: best, note: best ? `Beat ${best} reps` : 'As many as you can' };
  }
  if (!sets.length) {
    const weightless = ex.kind === 'bodyweight' || ex.kind === 'timed';
    return { weight: weightless ? 0 : null, reps: ex.repMin, note: 'First session — pick a weight you can do cleanly' };
  }
  const w = topWeight(sets);
  const atTop = sets.every((s) => s.reps >= ex.repMax);
  const unit = ex.kind === 'timed' ? 's' : ' reps';

  if (ex.kind === 'timed') {
    return atTop
      ? { weight: 0, reps: ex.repMax, note: 'Top of range — hold it longer or add load' }
      : { weight: 0, reps: Math.min(ex.repMax, Math.min(...sets.map((s) => s.reps)) + 5), note: `Aim for +5${unit}` };
  }
  if (ex.kind === 'bodyweight' && w === 0 && atTop) {
    return { weight: 0, reps: ex.repMax, note: 'Top of range — add 5 lb next time' };
  }
  if (atTop) {
    if (ex.repMin === ex.repMax) {
      const add = ex.upper ? 5 : 10;
      return { weight: w + add, reps: ex.repMax, note: `All reps clean — +${add} lb` };
    }
    return { weight: w + 5, reps: ex.repMin, note: 'Top of range — +5 lb, back to the bottom' };
  }
  const target = ex.repMin === ex.repMax ? ex.repMax : Math.min(ex.repMax, Math.min(...sets.map((s) => s.reps)) + 1);
  return { weight: w, reps: target, note: 'Same weight — beat last week by one rep' };
}

export function isRecord(current, last) {
  if (!current?.length || !last?.length) return false;
  const cw = topWeight(current), lw = topWeight(last);
  if (cw !== lw) return cw > lw;
  const reps = (sets, w) => sets.filter((s) => (s.weight || 0) === w).reduce((a, s) => a + s.reps, 0);
  return reps(current, cw) > reps(last, lw);
}

const round5 = (x) => Math.round(x / 5) * 5;

export function warmups(workWeight, bar = 45) {
  if (!workWeight || workWeight <= bar + 20) return [];
  const out = [];
  for (const [pct, reps] of [[0.4, 5], [0.6, 3], [0.8, 2]]) {
    const weight = Math.max(bar, round5(workWeight * pct));
    if (weight < workWeight && !out.some((s) => s.weight === weight)) out.push({ weight, reps });
  }
  return out;
}

export function platesPerSide(total, bar = 45, plates = [45, 35, 25, 10, 5, 2.5]) {
  let side = (total - bar) / 2;
  if (side < 0) return null;
  const out = [];
  for (const p of plates) {
    while (side >= p - 1e-9) { out.push(p); side -= p; }
  }
  return Math.abs(side) < 1e-9 ? out : null;
}

export function deloadSets(sets) {
  return Math.ceil(sets / 2);
}

const TIERS = [[100, (n) => `${n}: Final Form`], [50, (n) => `True ${n}`], [0, (n) => n]];

export function techniqueName(liftId, gainLb) {
  const base = TECHNIQUES[liftId];
  if (!base) return null;
  const [, f] = TIERS.find(([min]) => (gainLb || 0) >= min);
  return f(base);
}

export const PLATES = [45, 35, 25, 10, 5, 2.5];
export const BAR_LB = 45;
export const MAX_PER_SIDE = 10;

export const weightFromPlates = (side, bar = BAR_LB) => bar + 2 * side.reduce((a, x) => a + x, 0);

// Plates for a weight that no plate combination hits exactly (e.g. an old typed 52 lb): the closest load at or below it.
export function platesBelow(total, bar = BAR_LB, plates = PLATES) {
  let side = Math.max(0, (total - bar) / 2);
  const out = [];
  for (const p of plates) while (side >= p - 1e-9) { out.push(p); side -= p; }
  return out;
}
