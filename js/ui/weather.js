// Today's weather and what to wear, for the greeting and the dashboard. The location is only sent to the weather service.
import { h, sheet } from './dom.js';
import { input } from './forms.js';
import { forecastUrl, searchUrl, parseForecast, skyName, outfit, outfitLine } from '../core/weather.js';

const KEY = 'ascend.weather';
const FRESH = 30 * 60 * 1000, USABLE = 3 * 60 * 60 * 1000;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const same = (a, b) => a && b && a.lat === b.lat && a.lon === b.lon;

export function cached(state) {
  const place = state.prefs?.place, hit = read();
  return place && hit && same(hit.place, place) && Date.now() - hit.at < USABLE ? hit.data : null;
}

export async function refresh(state, force = false) {
  const place = state.prefs?.place;
  if (!place) return null;
  const hit = read();
  if (!force && hit && same(hit.place, place) && Date.now() - hit.at < FRESH) return hit.data;
  try {
    const res = await fetch(forecastUrl(place), { signal: AbortSignal.timeout?.(8000) });
    if (!res.ok) throw new Error('weather unavailable');
    const data = parseForecast(await res.json());
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), place, data }));
    return data;
  } catch { return cached(state); }
}

// Two decimals is about a kilometre: close enough for weather without storing where you live.
const round = (n) => Math.round(Number(n) * 100) / 100;

function locationSheet(ctx) {
  const note = h('div', { class: 'sub' });
  const results = h('div', { class: 'group' });
  const set = (place) => {
    close();
    ctx.update((s) => { s.prefs = { ...s.prefs, place }; });
  };
  const name = input('', { placeholder: 'City, e.g. Chicago', autocapitalize: 'words' });
  const search = async () => {
    if (!name.value.trim()) return;
    note.textContent = 'Searching…';
    try {
      const data = await (await fetch(searchUrl(name.value.trim()))).json();
      note.textContent = data.results?.length ? '' : 'No place by that name.';
      results.replaceChildren(...(data.results || []).map((r) => h('button', { class: 'item tap', type: 'button', onClick: () => set({ name: r.name, lat: round(r.latitude), lon: round(r.longitude) }) },
        h('span', {}, r.name), h('span', { class: 'v' }, [r.admin1, r.country_code].filter(Boolean).join(', ')))));
    } catch { note.textContent = 'Couldn’t reach the weather service. Check your connection.'; }
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  const close = sheet('Weather location', h('div', { class: 'stack' },
    h('button', { class: 'btn primary block', onClick: () => {
      if (!navigator.geolocation) { note.textContent = 'Location isn’t available here. Type a city instead.'; return; }
      note.textContent = 'Finding you…';
      navigator.geolocation.getCurrentPosition(
        (pos) => set({ name: 'Current location', lat: round(pos.coords.latitude), lon: round(pos.coords.longitude) }),
        () => { note.textContent = 'Location was refused or timed out. Type a city instead.'; },
        { timeout: 10000, maximumAge: 3600000 });
    } }, 'Use my current location'),
    h('div', { class: 'row' }, name, h('button', { class: 'btn', type: 'button', onClick: search }, 'Search')),
    note, results,
    h('div', { class: 'small' }, 'Your location is sent only to Open-Meteo to get the forecast.')));
}

export function weatherCard(ctx) {
  const place = ctx.state.prefs?.place;
  if (!place) {
    return h('div', { class: 'card stack' }, h('b', {}, 'Weather and what to wear'), h('div', { class: 'sub' }, 'Set your location once to see today’s forecast and an outfit for it.'),
      h('button', { class: 'btn block', onClick: () => locationSheet(ctx) }, 'Set location'));
  }
  const body = h('button', { class: 'card stack wx', onClick: () => locationSheet(ctx) });
  const show = (w) => {
    if (!w) { body.replaceChildren(h('b', {}, place.name), h('div', { class: 'sub' }, 'Getting the forecast…')); return; }
    const { wear, extra } = outfit(w);
    body.replaceChildren(
      h('div', { class: 'wxtop' }, h('b', { class: 'num' }, `${w.temp}°`),
        h('span', { class: 'grow' }, h('span', { class: 'block' }, skyName(w.code)), h('span', { class: 'sub' }, `${place.name} · feels ${w.feels}°`)),
        h('span', { class: 'sub right num' }, h('span', { class: 'block' }, `H ${w.high}°  L ${w.low}°`), h('span', { class: 'block' }, `Rain ${w.rain}%`))),
      h('div', { class: 'wxwear' }, h('span', { class: 'sub' }, 'If you’re heading out'), h('b', {}, wear), extra.length ? h('span', { class: 'sub' }, `Take ${extra.join(', ')}.`) : null));
  };
  show(cached(ctx.state));
  refresh(ctx.state).then((w) => { if (w) show(w); else if (!cached(ctx.state)) body.replaceChildren(h('b', {}, place.name), h('div', { class: 'sub' }, 'Couldn’t get the forecast. Check your connection.')); });
  return body;
}

// What the greeting shows.
export async function greetingWeather(state, wait = 1500) {
  const w = await Promise.race([refresh(state), new Promise((r) => setTimeout(() => r(cached(state)), wait))]);
  return w ? { head: `${w.temp}° ${skyName(w.code).toLowerCase()}, high ${w.high}°, low ${w.low}°${w.rain >= 20 ? `, rain ${w.rain}%` : ''}`, wear: outfitLine(w) } : null;
}
