// Day-grid rules: where blocks sit side by side, and what dragging one changes in the saved data.
import { toHHMM } from './schedule.js';

export const SNAP = 15;
export const LAST_START = 1440 - SNAP;

export const snap = (min) => Math.max(0, Math.min(LAST_START, Math.round(min / SNAP) * SNAP));

// Overlapping blocks share the width. `minDur` is the shortest block as drawn, so tiny ones don't pile up.
export function layout(items, minDur = 0) {
  const end = (b) => Math.max(b.end, b.start + minDur);
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let group = [], lanes = [], groupEnd = -1;
  const flush = () => { for (const g of group) out.push({ ...g, cols: lanes.length }); group = []; lanes = []; };
  for (const b of sorted) {
    if (b.start >= groupEnd) flush();
    let col = lanes.findIndex((free) => free <= b.start);
    if (col === -1) col = lanes.length;
    lanes[col] = end(b);
    groupEnd = Math.max(groupEnd, end(b));
    group.push({ item: b, col });
  }
  flush();
  return out;
}

const dayOf = (state, key) => ({ ...(state.days[key] || {}) });

function hideOn(state, key, id) {
  const d = dayOf(state, key);
  d.skip = [...new Set([...(d.skip || []), id])];
  state.days[key] = d;
}

function carryDone(state, fromKey, fromId, toKey, toId) {
  const from = dayOf(state, fromKey);
  if (!from.doneBlocks?.includes(fromId)) return;
  from.doneBlocks = from.doneBlocks.filter((x) => x !== fromId);
  state.days[fromKey] = from;
  const to = dayOf(state, toKey);
  to.doneBlocks = [...new Set([...(to.doneBlocks || []), toId])];
  state.days[toKey] = to;
}

// Move one block of day `key` to `start` (minutes) on `toKey`. Only that day changes:
// a weekly or suggested block is hidden for the day and replaced by a one-off copy.
export function moveBlock(state, key, item, start, toKey = key, newId) {
  const at = snap(start);
  const len = item.end - item.start;
  const times = { start: toHHMM(at), end: toHHMM(at + len) };
  const own = state.blocks.find((b) => b.id === item.id);
  if (own?.date) {
    Object.assign(own, times, { date: toKey });
    if (toKey !== key) carryDone(state, key, own.id, toKey, own.id);
    return own.id;
  }
  hideOn(state, key, item.id);
  const copy = { ...(own || {}), id: newId, title: item.title, category: item.category, desc: item.desc || '', remind: own?.remind ?? null, ...times, date: toKey };
  delete copy.days;
  state.blocks.push(copy);
  carryDone(state, key, item.id, toKey, newId);
  return newId;
}

// Put a to-do on the calendar (or move it if it's already on that day).
export function placeTask(state, key, todo, start, newId, minutes = 30) {
  const at = snap(start);
  const have = state.blocks.find((b) => b.taskId === todo.id && b.date === key);
  if (have) {
    const len = (Number(have.end.slice(0, 2)) * 60 + Number(have.end.slice(3)) - Number(have.start.slice(0, 2)) * 60 - Number(have.start.slice(3)) + 1440) % 1440 || minutes;
    Object.assign(have, { start: toHHMM(at), end: toHHMM(at + len) });
    return have.id;
  }
  state.blocks.push({ id: newId, title: todo.title, start: toHHMM(at), end: toHHMM(at + minutes), date: key, category: 'Personal', taskId: todo.id, remind: null });
  return newId;
}

// Open to-dos that aren't already on this day's calendar.
export const unplacedTasks = (state, key) => (state.todos || []).filter((t) => !t.done && !state.blocks.some((b) => b.taskId === t.id && b.date === key));
