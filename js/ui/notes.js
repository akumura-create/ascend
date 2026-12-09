// Notes: Markdown, checklists, folders, tags, links. The editor saves as you type.
import { h, uid, shortDate, sheet } from './dom.js';
import { formSheet, field, input, area, select, check, stack, header, tabs, empty, addRow } from './forms.js';
import { searchNotes, foldersIn, parseTags, blocks, inline, toggleCheck } from '../core/notes.js';

let query = '';
let folder = '';
let preview = false;

export function markdown(body, onToggle) {
  const run = (text) => inline(text).map(([k, t, href]) => (k === 'a' ? h('a', { class: 'link', href, target: '_blank', rel: 'noopener' }, t) : k === 'text' ? t : h(k, {}, t)));
  return h('div', { class: 'md' }, blocks(body).map((b) => {
    if (b.type === 'h') return h(`h${b.level + 1}`, {}, run(b.text));
    if (b.type === 'check') return h('button', { class: 'mdcheck' + (b.done ? ' done' : ''), type: 'button', onClick: () => onToggle?.(b.line) }, h('span', { class: 'chk' + (b.done ? ' on' : '') }), h('span', {}, run(b.text)));
    if (b.type === 'li') return h('div', { class: 'mdli' }, '• ', run(b.text));
    if (b.type === 'num') return h('div', { class: 'mdli' }, `${b.n}. `, run(b.text));
    if (b.type === 'quote') return h('blockquote', {}, run(b.text));
    if (b.type === 'gap') return h('div', { class: 'mdgap' });
    return h('p', {}, run(b.text));
  }));
}

export function newNote(ctx, patch = {}) {
  const id = uid();
  ctx.update((s) => { s.notes.push({ id, title: '', body: '', folder: folder || 'Personal', tags: [], pinned: false, created: ctx.today, updated: ctx.today, ...patch }); }, { render: false });
  return id;
}

// Capture a thought from anywhere without leaving the screen.
export function quickCapture(ctx) {
  const text = area('', { rows: 5, placeholder: 'What is on your mind?' });
  const dest = select(foldersIn(ctx.state), 'Ideas');
  formSheet('Quick note', stack(text, field('Folder', dest)), {
    onSave: () => {
      const body = text.value.trim();
      if (!body) return false;
      newNote(ctx, { title: body.split('\n')[0].slice(0, 60), body, folder: dest.value });
      ctx.render();
      return true;
    },
  });
  setTimeout(() => text.focus(), 60);
}

const linkOptions = (s) => [['', 'Not linked'],
  ...s.missions.map((m) => [`quest:${m.id}`, `Quest: ${m.title}`]),
  ...s.goals.map((g) => [`goal:${g.id}`, `Goal: ${g.title}`]),
  ...s.books.map((b) => [`book:${b.id}`, `Reading: ${b.title}`])];

function editor(root, ctx, note) {
  const title = input(note.title, { placeholder: 'Title', maxlength: 100 });
  title.classList.add('notetitle');
  const body = area(note.body, { rows: 14, placeholder: '# Heading\n- bullet\n- [ ] checklist item\n**bold**, *italic*, `code`' });
  const dir = input(note.folder, { list: 'folders', placeholder: 'Folder', maxlength: 30 });
  const tagBox = input((note.tags || []).join(' '), { placeholder: 'tags, separated by spaces', maxlength: 100 });
  const link = select(linkOptions(ctx.state), note.link || '');
  const pin = check('Pin to top', note.pinned);
  const status = h('span', { class: 'small' }, `Created ${shortDate(note.created || note.updated)} · edited ${shortDate(note.updated)}`);

  let timer = null, dirty = false;
  const flush = () => {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    ctx.update((s) => {
      const n = s.notes.find((x) => x.id === note.id);
      if (!n) return;
      Object.assign(n, { title: title.value.trim(), body: body.value, folder: dir.value.trim() || 'Personal', tags: parseTags(tagBox.value), link: link.value || null, pinned: pin.box.checked, updated: ctx.today });
    }, { render: false });
    status.textContent = 'Saved';
  };
  const touch = () => { dirty = true; status.textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(flush, 600); };
  for (const el of [title, body, dir, tagBox, link, pin.box]) el.addEventListener('input', touch);

  const view = h('div', { class: 'card' });
  const draw = () => {
    view.replaceChildren(markdown(body.value || '*Empty note*', (line) => { body.value = toggleCheck(body.value, line); touch(); draw(); }));
  };
  if (preview) draw();

  let armed = false;
  const del = h('button', { class: 'btn danger block', onClick: () => {
    if (!armed) { armed = true; del.textContent = 'Tap again to delete'; return; }
    dirty = false;
    ctx.update((s) => { s.notes = s.notes.filter((x) => x.id !== note.id); }, { render: false });
    ctx.go('notes');
  } }, 'Delete note');

  root.append(h('div', { class: 'head' }, h('button', { class: 'btn sm', onClick: () => { flush(); ctx.go('notes'); } }, '‹ Notes'), status),
    title,
    tabs([['edit', 'Write'], ['view', 'Preview']], preview ? 'view' : 'edit', (v) => { flush(); preview = v === 'view'; ctx.render(); }),
    preview ? view : body,
    h('div', { class: 'row' }, dir, tagBox), h('datalist', { id: 'folders' }, foldersIn(ctx.state).map((f) => h('option', { value: f }))),
    link, pin.el, del);

  const onHide = () => flush();
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', onHide);
  return () => {
    flush();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', onHide);
    // A note left completely blank is not worth keeping.
    const n = ctx.state.notes.find((x) => x.id === note.id);
    if (n && !n.title && !n.body.trim() && ctx.params.id !== note.id) ctx.update((s) => { s.notes = s.notes.filter((x) => x.id !== note.id); }, { render: false });
  };
}

export function render(root, ctx) {
  const open = ctx.params.id && ctx.state.notes.find((n) => n.id === ctx.params.id);
  if (open) return editor(root, ctx, open);

  const list = h('div', { class: 'stack' });
  const draw = () => {
    const notes = searchNotes(ctx.state.notes, query, folder);
    list.replaceChildren(...(notes.length ? notes.map((n) => h('button', { class: 'card note', onClick: () => ctx.go('notes', { id: n.id }) },
      h('b', {}, `${n.pinned ? '▪ ' : ''}${n.title || 'Untitled'}`),
      h('span', { class: 'sub clamp' }, n.body),
      h('span', { class: 'small' }, [shortDate(n.updated), n.folder, ...(n.tags || []).map((t) => '#' + t)].filter(Boolean).join(' · ')))) : [empty(query || folder ? 'No note matches that.' : 'Nothing written yet.')]));
  };
  const search = input(query, { type: 'search', placeholder: 'Search text or #tag' });
  search.addEventListener('input', () => { query = search.value; draw(); });
  root.append(header(`${ctx.state.notes.length} saved`, 'Notes'), search,
    tabs([['', 'All'], ...foldersIn(ctx.state).map((f) => [f, f])], folder, (v) => { folder = v; ctx.render(); }),
    addRow('New Note', () => ctx.go('notes', { id: newNote(ctx) })), list);
  draw();
  return undefined;
}

export { sheet };
