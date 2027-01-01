// Comments under a post: everybody who can read the post reads them at once. Whoever wrote one can delete it, and so can the owner of the house.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T, L, bilingual } from './i18n.js';
import { askJoin } from './guest.js';
import { heart } from './likes.js';

const said = (words) => { const p = h('p', {}); p.textContent = words; return [p, bilingual(p, { small: true })]; };
const when = (iso) => (iso ? new Date(iso).toLocaleDateString('sv').replace(/-/g, '.') : '');

// The same under a sticky note (on: 'note'), between whoever stuck it there and the owner. Coming from a message (inbox.js), that very comment is shown.
let wanted = '', shown = 0;
export const lookFor = (id) => { wanted = id || ''; shown = 0; };
export function hitReply(list, attr) { // also for idea-talk.js
  const hit = wanted && [...list.querySelectorAll(`[data-${attr}]`)].find((e) => e.dataset[attr] === wanted);
  if (!hit) return;
  hit.classList.add('hit'); // the list may be drawn again right away, when it is marked as read
  if (shown) return;
  shown = setTimeout(() => (list.querySelector('.hit') || list).scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
  const id = wanted;
  setTimeout(() => { if (wanted === id) wanted = ''; }, 4000);
}
export function comments(id, on = 'post') {
  const list = h('div', { class: 'tk-list' }), title = h('h3', { class: 'cm-title' });
  const root = h('section', { class: 'tk cm' }, title, list);
  const owner = () => content.isOwner(), fresh = new Set();
  let answering = null, run = 0;

  function box(parent = null, done) {
    if (content.isGuest()) return h('button', { type: 'button', class: 'cm-ask', onclick: () => askJoin('登录以后就能评论') }, '写评论……');
    const text = h('textarea', { class: 'tk-text', rows: '2', maxlength: String(content.NOTE_MAX), 'aria-label': L('写评论', 'Write a comment'), placeholder: parent ? L('回复……', 'Reply…') : L('写评论……', 'Write a comment…') });
    const send = h('button', { type: 'button', class: 'tk-send' }, L('发送', 'Send'));
    send.addEventListener('click', async () => {
      if (!text.value.trim()) return text.focus();
      send.disabled = true;
      try { await content.submitComment({ id, on, parent, text: text.value }); text.value = ''; if (done) done(); await paint(); }
      catch (e) { console.warn(e); toast(L('没发出去，再点一次试试', 'Not sent. Please try again')); }
      send.disabled = false;
    });
    return h('div', { class: 'tk-box' }, text, h('div', { class: 'tk-row' }, h('span', { class: 'tk-gap' }), send));
  }
  function one(c, top) {
    const del = h('button', { type: 'button', class: 'tk-act del', onclick: async () => {
      if (!confirm(T('删除这条评论？'))) return;
      try { await content.deleteComment(c); } catch (e) { console.warn(e); toast(L('没成功，再试一次', 'That did not work, please try again')); }
      paint();
    } }, '删除');
    return h('div', { class: 'tk-one' + (c.byOwner ? ' me' : '') + (top !== c.id ? ' sub' : ''), 'data-comment': c.id },
      h('div', { class: 'tk-who' }, h('b', {}, c.byOwner ? content.ownerName() || L('主人', 'The owner') : c.author || L('一位访客', 'A visitor')), h('span', {}, when(c.createdAt)), owner() && fresh.has(c.id) ? h('em', {}, '新') : null),
      ...said(c.text),
      h('div', { class: 'tk-acts' }, heart('note|' + c.id, { small: true }),
        content.isGuest() ? null : h('button', { type: 'button', class: 'tk-act', onclick: () => { answering = answering === c.id ? null : c.id; paint(true); } }, L('回复', 'Reply')),
        owner() || c.mine ? del : null),
      answering === c.id ? box(top, () => { answering = null; }) : null);
  }
  async function paint(force = false) {
    const me = ++run, all = await content.loadComments(id, on);
    if (me !== run) return;
    if (owner()) for (const c of all) if (!c.read && !c.byOwner) fresh.add(c.id);
    if (!force && answering && list.querySelector('.tk-box textarea')?.value.trim()) return; // do not wipe what is being written
    title.textContent = on === 'note' ? T('回复') : all.length ? T`评论 ${all.length}` : T('评论');
    const ids = new Set(all.map((c) => c.id));
    list.replaceChildren(...all.filter((c) => !c.parent || !ids.has(c.parent)).map((c) => h('div', { class: 'tk-thread' }, one(c, c.id), all.filter((s) => s.parent === c.id).map((s) => one(s, c.id)))));
    if (answering) list.querySelector('.tk-box textarea')?.focus();
    hitReply(list, 'comment');
    if (owner() && root.isConnected) for (const c of all) if (!c.read && !c.byOwner) content.markNoteRead(c.id).catch(() => {});
  }
  root.append(box(), h('p', { class: 'tk-hint' }, on === 'note' ? '能看到这张便签的人，都能看到回复。' : '能看到这条内容的人，都能看到评论。'));
  const off = content.onNotesChange(() => { if (root.isConnected) paint(); else if (root.dataset.shown) off(); });
  requestAnimationFrame(() => { root.dataset.shown = '1'; paint(); });
  return root;
}
