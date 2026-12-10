// The assistant: chat screen and Claude calls. With your own API key it can converse and act through
// the tools in core/assistant.js; without one it only runs commands and data reports, and says so.
import { h, uid } from './dom.js';
import { formSheet, field, stack, input, nowMin, assistantName } from './forms.js';
import { respond, contextText, isCommand, persona, PERSONA_RULES, TOOLS, runTool } from '../core/assistant.js';
import { summon } from './system.js';
import { GROQ_URL, GROQ_MODEL, isGroqKey, toGroq, fromGroq } from '../core/groq.js';

// Kept outside the app state so it never lands in an exported backup.
const KEY = 'ascend.apikey';
const MODEL = 'claude-opus-5-5';
const CHIPS = ['Brief me', 'What should I do next?', 'Analyse my patterns', 'End of day review', 'Give me a quest'];
const MAX_TURNS = 5;

let busy = false;
let draft = '';

export const hasKey = () => !!localStorage.getItem(KEY);

// An original silhouette: long dark hair and a red ribbon.
export function avatar(size = 40) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 64 64');
  s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('class', 'yavatar');
  s.innerHTML = '<circle cx="32" cy="32" r="32" fill="#1b1b1f"/><path d="M13 62C12 40 14 12 32 12s20 28 19 50z" fill="#08080a"/><ellipse cx="32" cy="31" rx="11" ry="13" fill="#f3ddd2"/><path d="M20 30c0-12 6-17 12-17s12 5 12 17c-6-2-10-7-11-11-2 5-7 9-13 11z" fill="#08080a"/><path d="M24 31q3-2 5 0M35 31q3-2 5 0" stroke="#3b4a8a" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M29 39q3 1 6 0" stroke="#a85a64" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M44 20l7-4-1 8-6-1z" fill="#22d3ee"/><path d="M18 62c2-10 8-14 14-14s12 4 14 14z" fill="#3a3a42"/>';
  return s;
}

const provider = () => (isGroqKey(localStorage.getItem(KEY)) ? 'Groq' : 'Claude');

async function api(body, groqModel) {
  const apiKey = localStorage.getItem(KEY);
  if (!apiKey) throw new Error('AI is unavailable: no API key is saved.');
  const groq = isGroqKey(apiKey);
  let res;
  try {
    res = await fetch(groq ? GROQ_URL : 'https://api.anthropic.com/v1/messages', groq ? {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(toGroq(body, groqModel || GROQ_MODEL)),
    } : {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model: MODEL, max_tokens: 4000, output_config: { effort: 'low' }, fallbacks: 'default', ...body }),
    });
  } catch { throw new Error(`No connection to ${provider()}.`); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 401 ? 'The API key was rejected.' : data.error?.message || `The API returned ${res.status}.`);
  return groq ? fromGroq(data) : data;
}

const textOf = (data) => (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();

// Run tool calls against real state. `done` collects receipts for things that actually happened.
function execute(ctx, calls, done) {
  return calls.map((c) => {
    try {
      let out = '';
      ctx.update((s) => { out = runTool(s, c.name, c.input || {}, { today: ctx.today, uid }); }, { render: false });
      if (c.name !== 'search_notes') done.push(out);
      return { type: 'tool_result', tool_use_id: c.id, content: out };
    } catch (e) {
      return { type: 'tool_result', tool_use_id: c.id, content: e.message, is_error: true };
    }
  });
}

async function converse(ctx, messages, done, { tools = TOOLS } = {}) {
  const system = `${persona(assistantName(ctx.state))}\n\n${PERSONA_RULES}\n\nCurrent app data:\n${contextText({ state: ctx.state, today: ctx.today, nowMin: nowMin() })}`;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const data = await api({ system, messages, ...(tools.length ? { tools } : {}) }, ctx.state.prefs?.groqModel);
    if (data.stop_reason === 'refusal') return 'I will not answer that one. Ask me something else.';
    const calls = (data.content || []).filter((b) => b.type === 'tool_use');
    if (data.stop_reason !== 'tool_use' || !calls.length) {
      const text = textOf(data);
      if (!text && !done.length) throw new Error('The reply came back empty.');
      return text;
    }
    messages = [...messages, { role: 'assistant', content: data.content }, { role: 'user', content: execute(ctx, calls, done) }];
  }
  return 'I stopped after too many steps.';
}

const receipts = (done) => (done.length ? `\n\n${done.map((d) => `✓ ${d}`).join('\n')}` : '');

export async function generateCards(ctx, title, text) {
  const done = [];
  await converse(ctx, [{ role: 'user', content: `Make up to 8 recall flashcards from my reading notes on "${title}" using add_flashcards with source "${title}". Only use facts in the notes.\n\n${text.slice(0, 6000)}` }], done, { tools: TOOLS.filter((t) => t.name === 'add_flashcards') });
  if (!done.length) throw new Error('No cards were created.');
  return done.join(' ');
}

export async function aiFeedback(ctx, entry) {
  const { did, well, better, learned, tomorrow } = entry;
  return converse(ctx, [{ role: 'user', content: `My reflection for today. Give concise, constructive feedback in under 100 words and one concrete adjustment for tomorrow.\n${JSON.stringify({ did, well, better, learned, tomorrow })}` }], [], { tools: [] });
}

function applyLocal(ctx, actions = []) {
  let wantsQuest = false;
  ctx.update((s) => {
    const opts = { today: ctx.today, uid };
    for (const a of actions) {
      if (a.type === 'todo') runTool(s, 'add_task', { title: a.title }, opts);
      if (a.type === 'note') runTool(s, 'add_note', { title: a.body.slice(0, 40), body: a.body }, opts);
      if (a.type === 'fact') runTool(s, 'remember', { fact: a.fact }, opts);
      if (a.type === 'forget') s.chat.facts = [];
      if (a.type === 'block') s.blocks.push({ id: uid(), ...a.block });
      if (a.type === 'goal') runTool(s, 'create_goal', a, opts);
      if (a.type === 'summon') wantsQuest = true;
    }
  }, { render: false });
  if (wantsQuest) summon(ctx);
}

const push = (ctx, role, text) => ctx.update((s) => { s.chat.messages = [...s.chat.messages, { role, text, at: Date.now() }].slice(-200); }, { render: false });

function local(ctx, msg) {
  const r = respond(msg, { state: ctx.state, today: ctx.today, nowMin: nowMin() });
  applyLocal(ctx, r.actions);
  return r;
}

export async function send(ctx, text) {
  const msg = text.trim();
  if (!msg || busy) return;
  draft = '';
  push(ctx, 'me', msg);
  if (hasKey() && !isCommand(msg)) {
    busy = true; ctx.render();
    const done = [];
    try {
      const history = ctx.state.chat.messages.slice(-20).map((m) => ({ role: m.role === 'me' ? 'user' : 'assistant', content: m.text }));
      while (history[0]?.role === 'assistant') history.shift();
      const reply = await converse(ctx, history, done);
      push(ctx, 'yukino', (reply + receipts(done)).trim());
    } catch (e) {
      // Never redo work: if a tool already ran, just report it.
      if (done.length) push(ctx, 'yukino', `AI stopped: ${e.message}${receipts(done)}`);
      else {
        const r = local(ctx, msg);
        push(ctx, 'yukino', r.unknown ? `AI is unavailable right now: ${e.message}` : `AI is unavailable right now: ${e.message} Here is the plain data report.\n\n${r.text}`);
      }
    }
    busy = false;
  } else {
    push(ctx, 'yukino', local(ctx, msg).text);
  }
  if (location.hash === '#yukino') ctx.render();
}

export function settingsSheet(ctx) {
  const has = hasKey();
  const name = input(assistantName(ctx.state), { maxlength: 20, placeholder: 'Yukino' });
  const key = input('', { type: 'password', autocomplete: 'off', placeholder: has ? `${provider()} key saved on this phone` : 'Paste a Groq or Anthropic API key' });
  const model = input(ctx.state.prefs?.groqModel || '', { placeholder: GROQ_MODEL, maxlength: 60, autocapitalize: 'off', autocorrect: 'off' });
  const facts = ctx.state.chat.facts;
  formSheet('Assistant settings', stack(
    field('Name', name),
    h('div', { class: 'sub' }, 'AI mode lets your assistant hold real conversations and act for you. Use your own key from Groq (console.groq.com, starts with gsk_) or Anthropic (console.anthropic.com); usage counts against that account. The key stays on this phone and is sent only to its own provider, along with your recent chat and app data (quests, schedule, tasks, notes, reflections).'),
    field('API key', key),
    field('Groq model (leave empty for the default)', model),
    has ? h('button', { class: 'btn danger block', type: 'button', onClick: (e) => { localStorage.removeItem(KEY); e.target.textContent = 'Key removed'; } }, 'Remove key') : null,
    h('div', { class: 'sub' }, facts.length ? `Remembered: ${facts.join('; ')}` : 'Say “remember that …” to teach a preference.'),
    h('button', { class: 'btn block', type: 'button', onClick: (e) => { ctx.update((s) => { s.chat = { messages: [], facts: [] }; }); e.target.textContent = 'Cleared'; } }, 'Clear chat and memory')), {
    onSave: () => {
      if (key.value.trim()) localStorage.setItem(KEY, key.value.trim());
      ctx.update((s) => { s.prefs = { ...s.prefs, assistantName: name.value.trim() || 'Yukino', groqModel: model.value.trim() }; });
    },
  });
}

export function render(root, ctx) {
  const msgs = ctx.state.chat.messages;
  const online = hasKey();
  const name = assistantName(ctx.state);
  root.append(h('div', { class: 'head' },
    h('div', { class: 'row' }, avatar(52), h('div', {}, h('div', { class: 'title' }, name), h('div', { class: 'small' }, online ? `AI mode · ${provider()}` : 'AI unavailable · commands and data reports only'))),
    h('button', { class: 'btn sm', onClick: () => settingsSheet(ctx) }, 'Settings')));

  const log = h('div', { class: 'chat' },
    h('div', { class: 'msg yk' }, online ? 'I have your quests, schedule, notes, habits and reading in front of me. Ask.' : 'No AI is connected, so conversation is not available. I can still report on your data and run commands. Add an API key in Settings above to talk.'),
    msgs.map((m) => h('div', { class: 'msg ' + (m.role === 'me' ? 'me' : 'yk') }, m.text)),
    busy ? h('div', { class: 'msg yk dim' }, 'Thinking…') : null);
  root.append(log);

  root.append(h('div', { class: 'chips' }, CHIPS.map((c) => h('button', { class: 'btn sm', onClick: () => send(ctx, c) }, c))));
  const box = input(draft, { placeholder: `Message ${name}`, enterkeyhint: 'send' });
  box.addEventListener('input', () => { draft = box.value; });
  root.append(h('form', { class: 'composer', onSubmit: (e) => { e.preventDefault(); send(ctx, box.value); } }, box,
    h('button', { class: 'btn primary', type: 'submit', disabled: busy }, 'Send')));
  requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}
