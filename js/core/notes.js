// Notes: search and a small, safe Markdown block parser (the UI builds DOM nodes, never raw HTML).
export const FOLDERS = ['Personal', 'Ideas', 'Research', 'Work', 'Fitness', 'Journal', 'Projects'];

export const foldersIn = (state) => [...new Set([...FOLDERS, ...(state.notes || []).map((n) => n.folder).filter(Boolean)])];

export const parseTags = (text) => [...new Set(String(text).split(/[,\s]+/).map((t) => t.replace(/^#/, '').toLowerCase()).filter(Boolean))];

export function searchNotes(notes, query = '', folder = '') {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return (notes || [])
    .filter((n) => !folder || n.folder === folder)
    .filter((n) => {
      const hay = `${n.title}\n${n.body}\n${(n.tags || []).map((t) => '#' + t).join(' ')}\n${n.folder || ''}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || String(b.updated).localeCompare(String(a.updated)));
}

export function blocks(body) {
  return String(body).split('\n').map((raw, line) => {
    let m;
    if ((m = raw.match(/^\s*[-*]\s+\[( |x|X)\]\s*(.*)$/))) return { type: 'check', done: m[1] !== ' ', text: m[2], line };
    if ((m = raw.match(/^(#{1,3})\s+(.*)$/))) return { type: 'h', level: m[1].length, text: m[2], line };
    if ((m = raw.match(/^\s*[-*]\s+(.*)$/))) return { type: 'li', text: m[1], line };
    if ((m = raw.match(/^\s*(\d+)\.\s+(.*)$/))) return { type: 'num', n: m[1], text: m[2], line };
    if ((m = raw.match(/^>\s?(.*)$/))) return { type: 'quote', text: m[1], line };
    return { type: raw.trim() ? 'p' : 'gap', text: raw, line };
  });
}

// Inline **bold**, *italic*, `code` and http(s) links, as [kind, text, href] runs.
export function inline(text) {
  const out = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`|(https?:\/\/[^\s)]+)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(['text', text.slice(last, m.index)]);
    out.push(m[1] ? ['b', m[1]] : m[2] ? ['i', m[2]] : m[3] ? ['code', m[3]] : ['a', m[4], m[4]]);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(['text', text.slice(last)]);
  return out;
}

export function toggleCheck(body, line) {
  const rows = String(body).split('\n');
  rows[line] = rows[line].replace(/\[( |x|X)\]/, (_, c) => (c === ' ' ? '[x]' : '[ ]'));
  return rows.join('\n');
}
