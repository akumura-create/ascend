// Progress: evolving warrior with streak aura, next-rank checklist, You vs. Shadow, charts, saved quotes.
import { h, icon, sheet, shortDate } from './dom.js';
import { RANKS, RANK_RULES, rankFromProgress, progressFacts, liftHistory, totalXp, levelFromXp, liftGain } from '../core/xp.js';
import { displayStreak } from '../core/quests.js';
import { MAIN_LIFTS, findExercise } from '../core/program.js';
import { techniqueName } from '../core/progression.js';
import { addDays, mondayOf } from '../core/dates.js';

let chartLift = 'squat';

const LABELS = { sessions: 'Sessions finished', bestStreak: 'Best streak (days)', squatGain: 'Squat gain (lb)', deadliftGain: 'Deadlift gain (lb)', benchGain: 'Bench gain (lb)' };

export function auraTier(streak, penaltyPending) {
  let t = streak >= 30 ? 3 : streak >= 7 ? 2 : streak >= 3 ? 1 : 0;
  if (penaltyPending) t = Math.max(0, t - 1);
  return t;
}

export function render(root, ctx) {
  const { state, today } = ctx;
  const facts = progressFacts(state);
  const rank = rankFromProgress(facts);
  const lv = levelFromXp(totalXp(state));
  const streak = displayStreak(state, today);
  const tier = auraTier(streak, !!(state.penalty && state.penalty.day === today && !state.penalty.done));

  root.append(h('div', { class: 'head' },
    h('div', {}, h('div', { class: 'eyebrow' }, `Level ${lv.level} · ${streak}-day streak`), h('div', { class: 'title' }, 'Progress')),
    h('button', { class: 'iconbtn', 'aria-label': 'Settings', onClick: () => ctx.go('settings') }, icon('gear'))));

  // Warrior
  const embers = tier ? h('div', { class: 'embers' }, Array.from({ length: tier * 6 }, (_, i) =>
    h('i', { style: { left: `${20 + ((i * 37) % 60)}%`, animationDelay: `${(i * 0.53) % 3.5}s`, animationDuration: `${3 + (i % 3) * 0.6}s` } }))) : null;
  root.append(h('div', { class: 'warrior' },
    tier ? h('div', { class: `aura t${tier}` }) : null,
    h('img', { src: `assets/warrior/rank-${rank.toLowerCase()}.jpg`, alt: `Rank ${rank} warrior` }),
    embers));
  const auraName = ['No aura yet — 3-day streak lights the embers', 'Embers', 'Red aura', 'Roaring flames'][tier];
  root.append(h('div', { style: { textAlign: 'center' } },
    h('div', { class: 'rankbig' + (rank === 'S' ? ' red' : '') }, `Rank ${rank}`),
    h('div', { class: 'sub', style: { marginTop: '4px' } }, auraName)));

  // Next rank
  const next = RANKS[RANKS.indexOf(rank) + 1];
  if (next) {
    root.append(h('div', { class: 'sechead' }, h('h3', {}, `Next: Rank ${next}`)));
    root.append(h('div', { class: 'group need' }, Object.entries(RANK_RULES[next]).map(([k, need]) => {
      const have = facts[k] || 0;
      const ok = have >= need;
      return h('div', { class: 'item' + (ok ? ' done' : '') }, h('div', { class: 'chk' + (ok ? ' on' : '') }), h('span', { class: 't' }, LABELS[k]), h('span', { class: 'v num' }, `${Math.min(have, need)} / ${need}`));
    })));
  } else {
    root.append(h('div', { class: 'card sub', style: { textAlign: 'center' } }, 'Final rank. Now defend it.'));
  }

  // You vs Shadow
  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'You vs. Shadow'), h('span', { class: 'sub' }, 'you, 4 weeks ago')));
  const cutoff = addDays(today, -28);
  const vs = h('div', { class: 'card vs' });
  let any = false;
  for (const id of MAIN_LIFTS) {
    const hist = liftHistory(state, id);
    if (!hist.length) continue;
    any = true;
    const now = hist.at(-1).top;
    const old = hist.filter((x) => x.key <= cutoff);
    const shadow = old.length ? Math.max(...old.map((x) => x.top)) : null;
    const win = shadow !== null && now > shadow;
    vs.append(
      h('span', {}, h('span', {}, findExercise(id).name), h('span', { class: 'meta red', style: { display: 'block', fontSize: '12px' } }, techniqueName(id, liftGain(state, id)))),
      h('span', { class: 'w num' }, `${now}`),
      h('span', { class: 'dim' }, 'vs'),
      h('span', { class: 'w num' + (win ? ' red' : ' dim') }, shadow === null ? '—' : `${shadow}`));
  }
  root.append(any ? vs : h('div', { class: 'card sub' }, 'Log your main lifts. In 4 weeks your Shadow appears here.'));

  // Body weight
  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Body weight'), h('button', { class: 'btn sm', onClick: () => weighIn(ctx) }, '+ Weigh in')));
  const wts = [...state.weights].sort((a, b) => (a.key < b.key ? -1 : 1)).slice(-60);
  root.append(h('div', { class: 'card' }, wts.length >= 2 ? weightChart(wts) : h('div', { class: 'sub' }, wts.length ? `${wts[0].lb} lb on ${shortDate(wts[0].key)}. Add another weigh-in to see the trend.` : 'Weigh in a few times a week. The line shows your 7-day average.')));

  // Lift chart
  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Strength')));
  root.append(h('div', { class: 'row wrap' }, MAIN_LIFTS.map((id) => h('button', { class: 'btn sm' + (id === chartLift ? ' primary' : ''), onClick: () => { chartLift = id; ctx.render(); } }, findExercise(id).name.split(',')[0]))));
  const weekly = weeklyTops(liftHistory(state, chartLift));
  root.append(h('div', { class: 'card' }, weekly.length >= 2 ? lineChart(weekly.map((x) => x.top), weekly.map((x) => x.top), weekly.map((x) => shortDate(x.key))) : h('div', { class: 'sub' }, 'Two weeks of this lift will draw your strength line.')));

  // Saved quotes
  if (state.favorites.length) {
    root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Saved quotes')));
    root.append(h('div', { class: 'group' }, state.favorites.map((q) => h('div', { class: 'item' }, h('span', { class: 'quote', style: { fontSize: '14px' } }, `“${q.text}”`, h('span', { class: 'by' }, `— ${q.by}`))))));
  }
}

function weeklyTops(hist) {
  const byWeek = new Map();
  for (const x of hist) {
    const wk = mondayOf(x.key);
    byWeek.set(wk, Math.max(byWeek.get(wk) || 0, x.top));
  }
  return [...byWeek.entries()].map(([key, top]) => ({ key, top }));
}

function weightChart(wts) {
  const vals = wts.map((x) => x.lb);
  const avg = wts.map((x) => {
    const win = wts.filter((y) => y.key <= x.key && y.key > addDays(x.key, -7)).map((y) => y.lb);
    return win.reduce((a, b) => a + b, 0) / win.length;
  });
  const last = avg.at(-1);
  return h('div', {},
    h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '6px' } },
      h('b', { class: 'num', style: { fontSize: '22px' } }, `${last.toFixed(1)} lb`), h('span', { class: 'sub' }, '7-day average')),
    lineChart(vals, avg, [shortDate(wts[0].key), shortDate(wts.at(-1).key)]));
}

function lineChart(dots, line, labels) {
  const W = 320, H = 130, P = 10;
  const all = [...dots, ...line];
  let lo = Math.min(...all), hi = Math.max(...all);
  if (hi - lo < 1) { hi += 1; lo -= 1; }
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, dots.length - 1);
  const y = (v) => H - P - ((v - lo) / (hi - lo)) * (H - 2 * P);
  const pts = line.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'chart');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.innerHTML = `<line x1="${P}" x2="${W - P}" y1="${H - P}" y2="${H - P}" stroke="#38383a" stroke-width="1"/>
    ${dots.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="2.5" fill="#48484a"/>`).join('')}
    <polyline points="${pts}" fill="none" stroke="#ff453a" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  return h('div', {}, svg, h('div', { class: 'row small', style: { justifyContent: 'space-between' } }, h('span', {}, labels[0]), h('span', {}, `${lo.toFixed(0)}–${hi.toFixed(0)} lb`), h('span', {}, labels.at(-1))));
}

function weighIn(ctx) {
  const last = [...ctx.state.weights].sort((a, b) => (a.key < b.key ? -1 : 1)).at(-1);
  const input = h('input', { class: 'input num', type: 'number', inputmode: 'decimal', step: '0.1', value: last?.lb ?? ctx.state.profile?.weightLb ?? '' });
  const close = sheet(`Weigh-in · ${shortDate(ctx.today)}`, h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, input,
    h('button', { class: 'btn primary block', onClick: () => {
      const lb = Number(input.value);
      if (!(lb > 50 && lb < 600)) { input.focus(); return; }
      close();
      ctx.update((s) => { s.weights = s.weights.filter((x) => x.key !== ctx.today); s.weights.push({ key: ctx.today, lb }); });
    } }, 'Save')));
  setTimeout(() => input.select(), 50);
}
