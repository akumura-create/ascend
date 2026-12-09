// Timers are stored as timestamps so they stay correct after the screen locks.

export function restTimer(seconds, now) {
  return { endsAt: now + seconds * 1000, seconds };
}

export function remainingMs(t, now) {
  return Math.max(0, t.endsAt - now);
}

export function restSecondsFor(ex) {
  return ex?.heavy ? 150 : 75;
}

export function bagPlan({ rounds, workSec, restSec, burstSec }) {
  const plan = [];
  let t = 0;
  for (let r = 1; r <= rounds; r++) {
    plan.push({ kind: 'work', round: r, startMs: t, endMs: t + workSec * 1000, burstMs: burstSec * 1000 });
    t += workSec * 1000;
    if (r < rounds) {
      plan.push({ kind: 'rest', round: r, startMs: t, endMs: t + restSec * 1000, burstMs: 0 });
      t += restSec * 1000;
    }
  }
  return plan;
}

export function phaseAt(plan, elapsedMs) {
  const index = plan.findIndex((p) => elapsedMs < p.endMs);
  if (index === -1) {
    const last = plan.at(-1);
    return { done: true, index: plan.length, kind: 'done', round: last.round, remainingMs: 0, burstInMs: null };
  }
  const p = plan[index];
  const remainingMs = p.endMs - elapsedMs;
  const burstInMs = p.kind === 'work' ? Math.max(0, remainingMs - p.burstMs) : null;
  return { done: false, index, kind: p.kind, round: p.round, remainingMs, burstInMs };
}

export function elapsed(session, now) {
  const end = session.pausedAt ?? now;
  return end - session.startedAt - (session.pausedTotal || 0);
}

export function fmt(ms) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
