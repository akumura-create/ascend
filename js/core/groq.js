// Groq speaks the OpenAI chat format; these translate it to and from the shape the assistant loop uses.
export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_MODEL = 'openai/gpt-oss-120b';

export const isGroqKey = (key) => String(key || '').startsWith('gsk_');

export function toGroq({ system, messages, tools = [] }, model = GROQ_MODEL) {
  const out = [{ role: 'system', content: system }];
  for (const m of messages) {
    if (typeof m.content === 'string') { out.push({ role: m.role, content: m.content }); continue; }
    const results = m.content.filter((b) => b.type === 'tool_result');
    if (results.length) { for (const r of results) out.push({ role: 'tool', tool_call_id: r.tool_use_id, content: String(r.content) }); continue; }
    const text = m.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    const calls = m.content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input || {}) } }));
    out.push({ role: m.role, content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
  }
  return {
    model, messages: out, max_completion_tokens: 2000,
    ...(tools.length ? { tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } })) } : {}),
  };
}

export function fromGroq(data) {
  const msg = data.choices?.[0]?.message || {};
  const content = msg.content ? [{ type: 'text', text: msg.content }] : [];
  for (const c of msg.tool_calls || []) {
    let input = {};
    try { input = JSON.parse(c.function.arguments || '{}'); } catch { /* the tool will reject empty input */ }
    content.push({ type: 'tool_use', id: c.id, name: c.function.name, input });
  }
  return { stop_reason: msg.tool_calls?.length ? 'tool_use' : 'end_turn', content };
}
