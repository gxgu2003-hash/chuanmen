// Talking about one of my ideas: replies under it, my answers, and answers to those.
//   ideaTalk(idea)            → an element with the conversation and a place to write (room, ideas.html, admin)
//   createTalkCard({onClose}) → the card that opens in the room when a thought bubble is tapped
// A visitor's reply is private (they and I see it) until I make it public; answering it makes it public.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T, L, field, bilingual } from './i18n.js';
import { askJoin } from './guest.js';
import { hitReply } from './comments.js';
import { heart } from './likes.js';

const NAME = 'xw-talk-name'; // the name they signed with last time, on their own device
const said = (words) => { const p = h('p', {}); p.textContent = words; return [p, bilingual(p, { small: true })]; };
const when = (iso) => (iso ? new Date(iso).toLocaleDateString('sv').replace(/-/g, '.') : ''); // 2026.12.26, in the reader's time zone

export function ideaTalk(idea) {
  const list = h('div', { class: 'tk-list' });
  const root = h('div', { class: 'tk' }, heart('idea|' + idea.id), list);
  const owner = () => content.isOwner();
  let answering = null; // id of the reply whose answer box is open
  let run = 0;
  const fresh = new Set(); // unread when this was opened: stays marked 新 while I look at it

  // The writing box. parent = the conversation it goes into (null = a new one); to = the reply it answers.
  function box(parent, done, to = parent) {
    const text = h('textarea', { class: 'tk-text', rows: parent ? '2' : '3', maxlength: String(content.NOTE_MAX), 'aria-label': L('写回复', 'Write a reply'),
      placeholder: owner() ? '回复，发出后所有人都看得到' : parent ? L('接着说……', 'Go on…') : L('你怎么想？', 'What do you think?') });
    const name = owner() || content.isCloud() ? null : h('input', { class: 'tk-name', maxlength: '40', placeholder: L('你的名字（可以不写）', 'Your name (optional)'), value: localStorage.getItem(NAME) || '' });
    const send = h('button', { type: 'button', class: 'tk-send' }, L('发送', 'Send'));
    send.addEventListener('click', async () => {
      const t = text.value.trim();
      if (!t) { text.focus(); return; }
      send.disabled = true;
      try {
        if (name) localStorage.setItem(NAME, name.value.trim());
        await content.submitReply({ ideaId: idea.id, parent, to, text: t, author: name ? name.value : '' });
        text.value = '';
        toast(owner() ? '回复好了，大家都能看到' : L('收到啦！主人看到以后会回你', 'Got it! You will get an answer here'));
        if (done) done();
        await paint();
      } catch (e) { console.warn(e); toast(L('没发出去，再点一次试试', 'Not sent. Please try again')); }
      send.disabled = false;
    });
    return h('div', { class: 'tk-box' }, text, h('div', { class: 'tk-row' }, name || h('span', { class: 'tk-gap' }), send));
  }

  const act = (label, fn, cls = '') => h('button', { type: 'button', class: 'tk-act ' + cls, onclick: async (e) => {
    e.currentTarget.disabled = true;
    try { await fn(); } catch (err) { console.warn(err); toast(L('没成功，再试一次', 'That did not work, please try again')); }
    await paint();
  } }, label);

  function one(r, rootId, all) {
    const mineState = !owner() && r.mine && !r.published;
    return h('div', { class: 'tk-one' + (r.byOwner ? ' me' : '') + (rootId !== r.id ? ' sub' : ''), 'data-reply': r.id },
      h('div', { class: 'tk-who' }, h('b', {}, r.byOwner ? (content.ownerName() || L('主人', 'The owner')) : r.author || L('一位访客', 'A visitor')), h('span', {}, when(r.createdAt)),
        owner() && fresh.has(r.id) ? h('em', {}, '新') : null,
        owner() && !r.byOwner && !content.isAnswered(r, all) ? h('em', { class: 'tk-wait' }, '还没回') : null),
      ...said(r.text),
      mineState ? h('small', {}, L('现在只有你和主人看得到', 'Only you and the owner can see this for now')) : null,
      h('div', { class: 'tk-acts' }, heart('note|' + r.id, { small: true }),
        owner() || r.published ? act(L('回复', 'Reply'), async () => { answering = answering === r.id ? null : r.id; }) : null,
        owner() && !r.byOwner ? act(r.published ? '改为不公开' : '公开', () => content.publishReply(r, !r.published)) : null,
        owner() ? act('删除', async () => { if (confirm(T('删除这条回复？'))) await content.deleteReply(r); }, 'del') : null),
      answering === r.id ? box(rootId, () => { answering = null; }, r.id) : null);
  }

  async function paint() {
    const me = ++run;
    const all = await content.loadReplies(idea.id);
    if (me !== run) return;
    if (owner()) for (const r of all) if (!r.read && !r.byOwner) fresh.add(r.id);
    const open = list.querySelector('.tk-box textarea');
    if (open?.value.trim() && answering && all.some((r) => r.id === answering) && list.querySelector(`[data-reply="${answering}"] .tk-box`)) return; // do not wipe what is being written
    const ids = new Set(all.map((r) => r.id));
    const tops = all.filter((r) => !r.parent || !ids.has(r.parent));
    list.replaceChildren(...tops.map((r) => h('div', { class: 'tk-thread' }, one(r, r.id, all), all.filter((s) => s.parent === r.id).map((s) => one(s, r.id, all)))));
    if (answering) list.querySelector('.tk-box textarea')?.focus();
    hitReply(list, 'reply');
    if (!owner()) { content.seeAnswers(all); paintDoor(); }
    if (owner() && root.isConnected) for (const r of all) if (!r.read && !r.byOwner) content.markReplyRead(r.id).catch(() => {});
  }

  // Once I have answered them, a quiet word about the door at the end of it.
  const doorLine = h('p', { class: 'tk-hint tk-door', hidden: true });
  async function paintDoor() {
    const d = await content.innerDoor();
    doorLine.hidden = !d.count || d.open;
    doorLine.textContent = L(`✦ 主人已经回了你 ${d.count} 条。聊满 ${d.needs} 条，会有一扇门为你打开。`, `✦ ${d.count} of your replies have been answered. At ${d.needs}, a door will open for you.`);
  }

  if (!owner()) root.append(content.isGuest() ? h('button', { type: 'button', class: 'cm-ask', onclick: () => askJoin('登录以后就能回复') }, '你怎么想？') : box(null), h('p', { class: 'tk-hint' }, L('主人会先看到你的回复。回答之后，这段对话大家都能看到。', 'The owner sees your reply first. Once it is answered, everyone can read the conversation.')), doorLine);
  const off = content.onNotesChange(() => { if (root.isConnected) paint(); else if (root.dataset.shown) off(); });
  requestAnimationFrame(() => { root.dataset.shown = '1'; paint(); });
  return root;
}

export function createTalkCard({ onClose } = {}) {
  let el = null;
  function close() {
    if (!el) return;
    el.remove(); el = null;
    onClose && onClose();
  }
  function open(idea) {
    if (el) close();
    const f = field(idea, 'text'), text = h('p', { class: 'tk-idea' });
    text.textContent = f.text;
    el = h('div', { class: 'tk-back', onclick: (e) => { if (e.target === el) close(); } },
      h('section', { class: 'tk-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': L('聊聊这个想法', 'Talk about this thought') },
        h('button', { type: 'button', class: 'tk-x', 'aria-label': L('关闭', 'Close'), onclick: close }, '×'),
        text, bilingual(text, { small: true }), h('div', { class: 'tk-date' }, content.fmtDate(idea.date)), ideaTalk(idea)));
    document.body.append(el);
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && el) close(); });
  return { open, close, isOpen: () => !!el };
}
