// Sounds are synthesised with WebAudio, so there are no audio files to load.
let ctx = null;

// iOS otherwise gives a web app the audio session to itself, which pauses Spotify the moment a sound plays.
// "ambient" lays our bells over whatever is already playing (and, like before, follows the ringer switch).
export function shareAudio(nav = globalThis.navigator) {
  try { if (nav?.audioSession) nav.audioSession.type = 'ambient'; } catch { /* older iOS: nothing to set */ }
}

export function unlock() {
  shareAudio();
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== 'running') ctx.resume().catch(() => {}); // iOS also uses 'interrupted' after calls and locks
  } catch { /* no audio available */ }
}

function tone({ freq, dur = 0.4, type = 'sine', gain = 0.25, at = 0, decay = true, sweep = null }) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (sweep) o.frequency.exponentialRampToValueAtTime(sweep, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (decay ? dur : dur * 0.9));
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.05);
}

// Boxing-style bell: two bright partials, struck twice.
export function bell() {
  for (const at of [0, 0.28]) {
    tone({ freq: 1320, dur: 1.1, type: 'triangle', gain: 0.32, at });
    tone({ freq: 2650, dur: 0.6, type: 'sine', gain: 0.12, at });
  }
}

export function chime() {
  tone({ freq: 880, dur: 0.35, gain: 0.22 });
  tone({ freq: 1318, dur: 0.6, gain: 0.18, at: 0.12 });
}

export function tick() {
  tone({ freq: 1600, dur: 0.06, type: 'square', gain: 0.05 });
}

export function impact() {
  tone({ freq: 160, dur: 0.5, type: 'sawtooth', gain: 0.3, sweep: 40 });
  tone({ freq: 900, dur: 0.25, type: 'square', gain: 0.08, sweep: 200 });
}

export function rise() {
  tone({ freq: 220, dur: 1.6, type: 'sawtooth', gain: 0.12, sweep: 880 });
}
