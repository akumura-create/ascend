// Yukino: chat screen. Answers from the app's data offline; optionally through the Claude API with your own key.
import { h, uid } from './dom.js';
import { formSheet, field, stack, nowMin } from './forms.js';
import { respond, contextText, isCommand, PERSONA } from '../core/assistant.js';
import { summon } from './system.js';

// Kept outside the app state so it never lands in an exported backup.
const KEY = 'ascend.apikey';
const MODEL = 'claude-opus-5-5';
const CHIPS = ['Brief me', 'What should I do next?', 'Analyse my patterns', 'End of day review', 'Give me a quest'];

let busy = false;
let draft = '';

// An original silhouette: long dark hair and a red ribbon.
export function avatar(size = 40) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 64 64');
  s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('class', 'yavatar');
  s.innerHTML = '<circle cx="32" cy="32" r="32" fill="#2a2550"/><path d="M13 62C12 40 14 12 32 12s20 28 19 50z" fill="#12101f"/><ellipse cx="32" cy="31" rx="11" ry="13" fill="#f3ddd2"/><path d="M20 30c0-12 6-17 12-17s12 5 12 17c-6-2-10-7-11-11-2 5-7 9-13 11z" fill="#12101f"/><path d="M24 31q3-2 5 0M35 31q3-2 5 0" stroke="#3b4a8a" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M29 39q3 1 6 0" stroke="#a85a64" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M44 20l7-4-1 8-6-1z" fill="#ff5d73"/><path d="M18 62c2-10 8-14 14-14s12 4 14 14z" fill="#4b5fae"/>';
  return s;
}

function apply(ctx, actions = []) {
  let wantsQuest = false;
  ctx.update((s) => {
    for (const a of actions) {
      if (a.type === 'todo') s.todos.push({ id: uid(), title: a.title, due: null, done: false, doneKey: null });
      if (a.type === 'note') s.notes.push({ id: uid(), title: a.body.slice(0, 40), body: a.body, pinned: false, updated: ctx.today });
      if (a.type === 'fact') s.chat.facts = [...s.chat.facts, a.fact].slice(-50);
      if (a.type === 'forget') s.chat.facts = [];
      if (a.type === 'block') s.blocks.push({ id: uid(), ...a.block });
      if (a.type === 'goal') s.goals.push({ id: uid(), title: a.title, why: '', due: null, steps: a.steps.map((text) => ({ id: uid(), text, done: false })) });
      if (a.type === 'summon') wantsQuest = true;
    }
  }, { render: false });
  if (wantsQuest) summon(ctx);
}

const push = (ctx, role, text) => ctx.update((s) => { s.chat.messages = [...s.chat.messages, { role, text, at: Date.now() }].slice(-200); }, { render: false });

async function askClaude(ctx, apiKey) {
  const history = ctx.state.chat.messages.slice(-20).map((m) => ({ role: m.role === 'me' ? 'user' : 'assistant', content: m.text }));
  while (history[0]?.role === 'assistant') history.shift();
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: 'low' },
      fallbacks: 'default',
      system: `${PERSONA}\n\nCurrent app data:\n${contextText({ state: ctx.state, today: ctx.today, nowMin: nowMin() })}`,
      messages: history,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 401 ? 'The API key was rejected.' : data.error?.message || `The API returned ${res.status}.`);
  if (data.stop_reason === 'refusal') return 'I will not answer that one. Ask me something else.';
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  if (!text) throw new Error('The reply came back empty.');
  return text;
}

async function send(ctx, text) {
  const msg = text.trim();
  if (!msg || busy) return;
  draft = '';
  push(ctx, 'me', msg);
  const apiKey = localStorage.getItem(KEY);
  if (apiKey && !isCommand(msg)) {
    busy = true; ctx.render();
    try {
      push(ctx, 'yukino', await askClaude(ctx, apiKey));
    } catch (e) {
      const local = respond(msg, { state: ctx.state, today: ctx.today, nowMin: nowMin() });
      apply(ctx, local.actions);
      push(ctx, 'yukino', `(AI mode failed: ${e.message} Answering offline.)\n\n${local.text}`);
    }
    busy = false;
  } else {
    const r = respond(msg, { state: ctx.state, today: ctx.today, nowMin: nowMin() });
    apply(ctx, r.actions);
    push(ctx, 'yukino', r.text);
  }
  if (location.hash === '#yukino') ctx.render();
}

function settingsSheet(ctx) {
  const has = !!localStorage.getItem(KEY);
  const key = h('input', { class: 'input', type: 'password', autocomplete: 'off', placeholder: has ? 'Key saved on this phone' : 'Paste your Anthropic API key' });
  const facts = ctx.state.chat.facts;
  formSheet('Yukino settings', stack(
    h('div', { class: 'sub' }, 'Optional AI mode lets her hold real conversations using Claude. You need your own API key from console.anthropic.com, and each message is billed to that account. The key stays on this phone and is sent only to Anthropic, along with your recent chat and app data (quests, schedule, tasks, notes).'),
    field('API key', key),
    has ? h('button', { class: 'btn danger block', type: 'button', onClick: (e) => { localStorage.removeItem(KEY); e.target.textContent = 'Key removed'; } }, 'Remove key') : null,
    h('div', { class: 'sub' }, facts.length ? `She remembers: ${facts.join('; ')}` : 'Say “remember that …” and she will.'),
    h('button', { class: 'btn block', type: 'button', onClick: (e) => { ctx.update((s) => { s.chat = { messages: [], facts: [] }; }); e.target.textContent = 'Cleared'; } }, 'Clear chat and memory')), {
    onSave: () => { if (key.value.trim()) localStorage.setItem(KEY, key.value.trim()); ctx.render(); },
  });
}

export function render(root, ctx) {
  const msgs = ctx.state.chat.messages;
  const online = !!localStorage.getItem(KEY);
  root.append(h('div', { class: 'head' },
    h('div', { class: 'row' }, avatar(52), h('div', {}, h('div', { class: 'title' }, 'Yukino'), h('div', { class: 'small' }, online ? 'AI mode · uses your key' : 'Offline mode · reads your app data'))),
    h('button', { class: 'btn sm', onClick: () => settingsSheet(ctx), 'aria-label': 'Yukino settings' }, '⚙')));

  const log = h('div', { class: 'chat' },
    h('div', { class: 'msg yk' }, 'I have your quests, schedule, tasks, habits and reading in front of me. Ask for something specific.'),
    msgs.map((m) => h('div', { class: 'msg ' + (m.role === 'me' ? 'me' : 'yk') }, m.text)),
    busy ? h('div', { class: 'msg yk dim' }, 'Thinking…') : null);
  root.append(log);

  root.append(h('div', { class: 'chips' }, CHIPS.map((c) => h('button', { class: 'btn sm', onClick: () => send(ctx, c) }, c))));
  const input = h('input', { class: 'input', placeholder: 'Message Yukino', value: draft, enterkeyhint: 'send' });
  input.addEventListener('input', () => { draft = input.value; });
  root.append(h('form', { class: 'composer', onSubmit: (e) => { e.preventDefault(); send(ctx, input.value); } }, input,
    h('button', { class: 'btn primary', type: 'submit', disabled: busy }, 'Send')));
  requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}
