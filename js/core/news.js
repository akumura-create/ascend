// Turns Wikipedia's daily "Current events" wikitext, and its "In the news" feed, into plain stories.

const strip = (s) => s
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<ref[\s\S]*?(\/>|<\/ref>)/gi, '')
  .replace(/\{\{[^{}]*\}\}/g, '')
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
  .replace(/'{2,}/g, '')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—')
  .replace(/\s+/g, ' ')
  .trim();

const SOURCE = /\[(https?:\/\/[^\s\]]+)(?:\s+([^\]]*))?\]/g;

// A story is a bullet line that cites a source; the bullets above it are only topic headings.
export function parseCurrentEvents(wikitext, day = '') {
  const out = [];
  let category = '';
  for (const line of String(wikitext || '').replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const head = line.match(/^\s*(?:'''(.+?)'''|;\s*(.+?))\s*$/);
    if (head) { category = strip(head[1] || head[2]); continue; }
    const bullet = line.match(/^\s*\*+\s*(.+)$/);
    if (!bullet) continue;
    const sources = [...bullet[1].matchAll(SOURCE)];
    if (!sources.length) continue;
    const text = strip(bullet[1].replace(SOURCE, ''));
    if (text.length < 25) continue;
    const source = strip(sources[0][2] || '').replace(/^\(|\)$/g, '');
    out.push({ day, category: category || 'World', text, source, url: sources[0][1] });
  }
  return out;
}

// "In the news" entries from the featured feed: curated headlines, so these lead the brief.
export function parseTopStories(news) {
  return (news || []).map((n) => {
    const html = String(n.story || '');
    const bold = html.match(/<b\b[^>]*>\s*<a\b[^>]*href="\.\/([^"#]+)"/i) || html.match(/href="\.\/([^"#]+)"/i);
    const text = strip(html).replace(/\s*\([^()]*pictured[^()]*\)/gi, '');
    return { text, url: bold ? `https://en.wikipedia.org/wiki/${bold[1]}` : 'https://en.wikipedia.org/wiki/Portal:Current_events' };
  }).filter((s) => s.text);
}

export function groupByCategory(items) {
  const map = new Map();
  for (const it of items) {
    if (!map.has(it.category)) map.set(it.category, []);
    map.get(it.category).push(it);
  }
  return [...map];
}
