// Spotify remote: controls whatever is playing in the Spotify app. Needs a Premium account.
// Sign-in details are kept apart from the app's data, so they never end up in a backup file.
import { h } from './dom.js';
import { header, section, input, field } from './forms.js';
import { authUrl, randomString, redirectUri, parseRedirect, validClientId } from '../core/spotify.js';

const KEY = 'ascend.spotify';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = (patch) => localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
export const connected = () => !!read().refresh;
const disconnect = () => localStorage.setItem(KEY, JSON.stringify({ clientId: read().clientId }));

async function token(body) {
  const res = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (data.error === 'invalid_grant') disconnect();
    throw new Error(data.error_description || 'Spotify sign-in failed. Connect again.');
  }
  write({ access: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000, ...(data.refresh_token ? { refresh: data.refresh_token } : {}) });
}

async function api(path, { method = 'GET', body } = {}) {
  const s = read();
  if (!s.access || Date.now() > s.expires) await token({ grant_type: 'refresh_token', refresh_token: s.refresh, client_id: s.clientId });
  const res = await fetch(`https://api.spotify.com/v1${path}`, { method, headers: { authorization: `Bearer ${read().access}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401) { write({ expires: 0 }); throw new Error('Spotify session expired. Try again.'); }
  if (res.status === 404) throw new Error('No active player. Open Spotify, press play once, then come back.');
  if (res.status === 403) throw new Error('Spotify refused that. Playback control needs Premium.');
  if (res.status === 429) throw new Error('Spotify is rate limiting. Give it a minute.');
  if (!res.ok) throw new Error(`Spotify answered ${res.status}.`);
  const text = await res.text();
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

async function startSignIn(clientId) {
  const verifier = randomString(64), state = randomString(16);
  write({ clientId, verifier, state });
  location.assign(await authUrl({ clientId, redirect: redirectUri(location), verifier, state }));
}

export async function finishSignIn(link) {
  const { code, state, error } = parseRedirect(link);
  const s = read();
  if (error) throw new Error(`Spotify said: ${error}`);
  if (!code || !s.verifier || state !== s.state) throw new Error('That link doesn’t match this sign-in. Tap Connect and try again.');
  await token({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(location), client_id: s.clientId, code_verifier: s.verifier });
  write({ verifier: null, state: null });
}

// Called on startup when Spotify has sent us back with ?code=…
export async function handleRedirect() {
  const q = new URLSearchParams(location.search);
  if (!q.get('state') || !(q.get('code') || q.get('error'))) return null;
  const link = location.href;
  history.replaceState(null, '', `${location.pathname}#music`);
  // iPhone can hand the redirect to Safari instead of the home-screen app, which never saw the sign-in start.
  if (!read().verifier) return { paste: link };
  try { await finishSignIn(link); return { ok: true }; } catch (e) { return { error: e.message }; }
}

const SVG = {
  play: '<path d="M8 5v14l11-7z"/>', pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',
  next: '<path d="M6 5v14l9-7zM16 5h3v14h-3z"/>', prev: '<path d="M18 5v14l-9-7zM5 5h3v14H5z"/>',
};
const glyph = (name) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.innerHTML = SVG[name];
  return s;
};

// A live player. Returns { el, stop }; polls only while on screen and the app is visible.
export function player({ large = false } = {}) {
  const art = h('img', { alt: '', class: 'art' });
  const title = h('b', {}, 'Spotify');
  const sub = h('small', {}, 'Checking…');
  let playing = false, dead = false, busy = false;
  const toggle = h('button', { class: 'go', 'aria-label': 'Play' }, glyph('play'));
  const setPlaying = (on) => { playing = on; toggle.replaceChildren(glyph(on ? 'pause' : 'play')); toggle.setAttribute('aria-label', on ? 'Pause' : 'Play'); };

  const refresh = async () => {
    if (dead || document.visibilityState !== 'visible') return;
    try {
      const now = await api('/me/player');
      if (dead) return;
      const item = now?.item;
      title.textContent = item?.name || 'Nothing playing';
      sub.textContent = item ? (item.artists?.map((a) => a.name).join(', ') || item.show?.name || '') : 'Press play in Spotify once, then control it here';
      const img = (item?.album?.images || item?.images || [])[large ? 0 : 1]?.url;
      if (img && art.src !== img) art.src = img;
      setPlaying(!!now?.is_playing);
    } catch (e) { if (!dead) sub.textContent = e.message; }
  };
  const act = async (path, method, optimistic) => {
    if (busy) return;
    busy = true;
    optimistic?.();
    try { await api(path, { method }); setTimeout(refresh, 500); } catch (e) { sub.textContent = e.message; setTimeout(refresh, 4000); } finally { busy = false; }
  };
  toggle.addEventListener('click', () => { const was = playing; act(`/me/player/${was ? 'pause' : 'play'}`, 'PUT', () => setPlaying(!was)); });
  const prev = h('button', { 'aria-label': 'Previous track', onClick: () => act('/me/player/previous', 'POST') }, glyph('prev'));
  const next = h('button', { 'aria-label': 'Next track', onClick: () => act('/me/player/next', 'POST') }, glyph('next'));

  const el = large
    ? h('div', { class: 'card nowplaying' }, art, h('div', { class: 't' }, h('b', { class: 'big' }, title), h('div', { class: 'sub' }, sub)), h('div', { class: 'player' }, prev, toggle, next))
    : h('div', { class: 'card player' }, art, h('span', { class: 't' }, title, sub), prev, toggle, next);
  refresh();
  const iv = setInterval(refresh, 5000);
  return { el, stop: () => { dead = true; clearInterval(iv); }, refresh };
}

function setupView(root, ctx) {
  const s = read();
  const redirect = redirectUri(location);
  const clientId = input(s.clientId, { placeholder: '32 letters and numbers', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
  const paste = input('', { placeholder: 'https://…?code=…', autocapitalize: 'off' });
  const err = h('div', { class: 'sub red' });
  const copy = h('button', { class: 'btn sm', onClick: () => navigator.clipboard?.writeText(redirect).then(() => { copy.textContent = 'Copied'; }) }, 'Copy address');

  root.append(h('div', { class: 'card stack' },
    h('b', {}, 'One-time setup (about 3 minutes, needs Spotify Premium)'),
    h('ol', { class: 'steps' },
      h('li', {}, h('a', { class: 'link', href: 'https://developer.spotify.com/dashboard', target: '_blank', rel: 'noopener' }, 'Open the Spotify developer dashboard'), ' and create an app. Any name works.'),
      h('li', {}, 'Under Redirect URIs, add exactly this address:', h('div', { class: 'pre mono' }, redirect), copy),
      h('li', {}, 'Tick Web API, save, then copy the Client ID and paste it below. You never need the client secret.')),
    field('Client ID', clientId),
    h('button', { class: 'btn primary block', onClick: () => {
      const id = clientId.value.trim();
      if (!validClientId(id)) { err.textContent = 'That doesn’t look like a Client ID: it’s 32 characters.'; return; }
      startSignIn(id).catch((e) => { err.textContent = e.message; });
    } }, 'Connect Spotify'), err),
  h('div', { class: 'card stack' },
    h('div', { class: 'sub' }, 'If sign-in lands in Safari instead of coming back here, copy that page’s address and paste it:'),
    paste,
    h('button', { class: 'btn block', onClick: () => finishSignIn(paste.value).then(() => ctx.render(), (e) => { err.textContent = e.message; }) }, 'Finish with the pasted link')));
}

export function render(root, ctx) {
  root.append(header('Spotify', 'Music'));
  if (!connected()) { setupView(root, ctx); return undefined; }

  const p = player({ large: true });
  const lists = h('div', { class: 'group' }, h('div', { class: 'item sub' }, 'Loading your playlists…'));
  const note = h('div', { class: 'sub red' });
  root.append(p.el, h('a', { class: 'btn block', href: 'https://open.spotify.com', target: '_blank', rel: 'noopener' }, 'Open Spotify'), note, section('Your playlists'), lists,
    h('button', { class: 'btn block', onClick: () => { disconnect(); ctx.render(); } }, 'Disconnect'));

  api('/me/playlists?limit=30').then((data) => {
    const items = (data?.items || []).filter(Boolean);
    lists.replaceChildren(...(items.length ? items.map((list) => h('button', { class: 'item tap', onClick: () => {
      note.textContent = '';
      api('/me/player/play', { method: 'PUT', body: { context_uri: list.uri } }).then(() => setTimeout(p.refresh, 600), (e) => { note.textContent = e.message; });
    } }, h('span', { class: 'grow' }, list.name), h('span', { class: 'v' }, 'Play'))) : [h('div', { class: 'item sub' }, 'No playlists yet.')]));
  }, (e) => lists.replaceChildren(h('div', { class: 'item sub' }, e.message)));
  return p.stop;
}
