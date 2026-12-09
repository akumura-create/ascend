// Water: a glass that fills as you drink, quick-add buttons and your own ounces.
import { h, sheet } from './dom.js';
import { QUICK_OZ, fmtOz, ozToMl, parseOz, fillFraction } from '../core/water.js';
import { questsFor } from '../core/quests.js';

const NS = 'http://www.w3.org/2000/svg';
const GLASS = 'M18 8 H102 L93 148 Q92 156 84 156 H36 Q28 156 27 148 Z';
let uidN = 0;

// A tumbler that fills. `set(fraction)` animates the level; `size` is the pixel width.
export function glass(fraction, size = 140) {
  const n = ++uidN;
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', '0 0 120 164');
  el.setAttribute('width', size);
  el.setAttribute('height', Math.round((size * 164) / 120));
  el.setAttribute('class', 'glass');
  el.innerHTML = `
    <defs>
      <clipPath id="gc${n}"><path d="${GLASS}"/></clipPath>
      <linearGradient id="gw${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#6366f1"/></linearGradient>
    </defs>
    <path d="${GLASS}" fill="rgba(255,255,255,.05)"/>
    <g clip-path="url(#gc${n})">
      <g class="wlevel"><path class="wave" fill="url(#gw${n})" d="M-120 0 q15 -7 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V180 H-120 Z"/></g>
      <path d="M30 18 L36 140" stroke="rgba(255,255,255,.28)" stroke-width="4" stroke-linecap="round" fill="none"/>
    </g>
    <path d="${GLASS}" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="2.5" stroke-linejoin="round"/>`;
  const level = el.querySelector('.wlevel');
  const set = (f) => { level.style.transform = `translateY(${f <= 0 ? 170 : 152 - f * 136}px)`; };
  set(fraction);
  return Object.assign(el, { set });
}

export function waterRow(q) {
  return h('span', { class: 'v row waterv' }, glass(fillFraction(q.value, q.target), 20), h('span', { class: 'num' }, `${fmtOz(q.value)} / ${fmtOz(q.target)} oz`));
}

export function openWater(ctx, updateDay) {
  const q = () => questsFor(ctx.today, ctx.state).find((x) => x.id === 'water');
  const big = glass(fillFraction(q().value, q().target), 150);
  const readout = h('div', { class: 'wread' });
  const undo = h('button', { class: 'btn', style: { flex: 1 }, type: 'button' }, 'Undo last');
  const sync = () => {
    const { value, target } = q();
    big.set(fillFraction(value, target));
    readout.replaceChildren(...[h('b', { class: 'num' }, fmtOz(value)), h('span', { class: 'sub' }, ` of ${fmtOz(target)} oz`),
      value >= target - 0.5 ? h('div', { class: 'wdone' }, 'Goal reached') : null].filter(Boolean));
    undo.disabled = !(ctx.state.days[ctx.today]?.waterLog?.length);
  };
  const add = (ml) => { updateDay((d) => { d.waterMl = (d.waterMl || 0) + ml; d.waterLog = [...(d.waterLog || []), ml]; }); sync(); };

  const custom = h('input', { class: 'input num', type: 'text', inputmode: 'decimal', placeholder: 'Your own ounces', enterkeyhint: 'done' });
  const addCustom = () => {
    const oz = parseOz(custom.value);
    if (oz == null) { custom.focus(); return; }
    custom.value = '';
    add(ozToMl(oz));
  };
  custom.addEventListener('keydown', (e) => { if (e.key === 'Enter') addCustom(); });

  const total = h('input', { class: 'input num', type: 'text', inputmode: 'decimal', placeholder: 'Total oz today' });
  const totalRow = h('div', { class: 'row hidden' }, total, h('button', { class: 'btn primary', type: 'button', onClick: () => {
    const raw = total.value.trim();
    const oz = raw === '0' ? 0 : parseOz(raw);
    if (oz == null) { total.focus(); return; }
    updateDay((d) => { d.waterMl = ozToMl(oz); d.waterLog = []; });
    total.value = ''; totalRow.classList.add('hidden'); sync();
  } }, 'Set'));
  undo.addEventListener('click', () => {
    const log = ctx.state.days[ctx.today]?.waterLog || [];
    if (!log.length) return;
    const last = log[log.length - 1];
    updateDay((d) => { d.waterMl = Math.max(0, (d.waterMl || 0) - last); d.waterLog = log.slice(0, -1); });
    sync();
  });

  const body = h('div', { class: 'watersheet' },
    h('div', { class: 'gwrap' }, big), readout,
    h('div', { class: 'quick' }, QUICK_OZ.map((oz) => h('button', { class: 'btn', type: 'button', onClick: () => add(ozToMl(oz)) }, h('b', {}, `+${oz}`), h('span', { class: 'small' }, 'oz')))),
    h('div', { class: 'row' }, custom, h('button', { class: 'btn primary', type: 'button', onClick: addCustom }, 'Add')),
    h('div', { class: 'row' }, undo, h('button', { class: 'btn', style: { flex: 1 }, type: 'button', onClick: () => { totalRow.classList.toggle('hidden'); if (!totalRow.classList.contains('hidden')) total.focus(); } }, 'Set total')),
    totalRow);
  sync();
  return sheet('Water', body);
}
