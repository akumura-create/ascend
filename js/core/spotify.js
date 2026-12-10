// Spotify sign-in for an app with no server (Authorization Code with PKCE).

export const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing playlist-read-private';

export const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const randomString = (n = 64) => base64url(crypto.getRandomValues(new Uint8Array(n))).slice(0, n);

export const challenge = async (verifier) => base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));

export const redirectUri = (loc) => `${loc.origin}${loc.pathname.replace(/index\.html$/, '')}`;

export async function authUrl({ clientId, redirect, verifier, state }) {
  const q = new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: redirect, scope: SCOPES,
    code_challenge_method: 'S256', code_challenge: await challenge(verifier), state,
  });
  return `https://accounts.spotify.com/authorize?${q}`;
}

// Accepts the whole address Spotify sent you back to, or just its query part.
export function parseRedirect(text) {
  const s = String(text || '').trim();
  const query = s.includes('?') ? s.slice(s.indexOf('?') + 1) : s;
  const q = new URLSearchParams(query.split('#')[0]);
  return { code: q.get('code'), state: q.get('state'), error: q.get('error') };
}

export const validClientId = (id) => /^[0-9a-f]{32}$/i.test(String(id || '').trim());
