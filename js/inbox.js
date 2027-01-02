// 消息: everything others left in my house, and every answer to what I left anywhere, in one list. A tap leads to that house with
// the thing already open and the words in sight. In the top bar of every house (main.js); data: supabase/schema.sql, inbox().
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T, say } from './i18n.js';
import { modal } from './login.js';
import { STATES } from './feedback.js';
import { isOn } from './features.js';

let state = { list: [], seen: '' };
const isNew = (m) => m.at > state.seen;
export const when = (iso) => { const d = new Date(iso), s = (Date.now() - d) / 1000; return s < 3600 ? T`${Math.max(1, Math.round(s / 60))} 分钟前` : s < 86400 ? T`${Math.round(s / 3600)} 小时前` : d.toLocaleDateString('sv').replace(/-/g, '.'); };
const slot = (s) => T`${+s.slice(5, 7)} 月 ${+s.slice(8, 10)} 日 ${+s.slice(11)}:00`;
function headline(m) {
  const { who, house } = m, about = String(say(m.about || '')).slice(0, 24) || (/^photo\|/.test(m.item || '') || m.kind === 'photo' ? T('照片') : '…');
  if (m.kind === 'like') return m.n > m.who.length ? T`${m.who.slice(0, 2).join('、')} 等 ${m.n} 人赞了「${about}」` : T`${m.who.join('、')} 赞了「${about}」`;
  if (m.kind === 'line') return m.here ? T`${who}在广场评论了「${about}」` : T`${who}在广场的「${about}」下面也说了话`;
  if (m.kind === 'booking') return m.here ? T`${who}想约你 ${slot(m.slot)}` : m.status === 'accepted' ? T`${house}接受了你的预约：${slot(m.slot)}` : T`${house}这次约不了：${slot(m.slot)}`;
  if (m.kind === 'wave') return T`${who}跟你打了招呼 👋`;
  if (m.kind === 'feedback') return m.here ? T`${who}提了意见` : T`你提的意见「${about}」：${STATES[m.status]}`;
  if (m.kind === 'wall') return T`${who}贴了一张便签`;
  if (m.here) return ['post', 'photo', 'thing'].includes(m.kind) ? T`${who}评论了「${about}」` : m.kind === 'idea' ? T`${who}回复了你的想法「${about}」` : T`${who}接着聊便签「${about}」`;
  return m.kind === 'note' ? T`${who}回复了你的便签「${about}」` : T`${who}在「${about}」下面回复了你`;
}
const words = (m) => (m.gone ? T('这条内容已经删掉了。') : '') + (m.kind === 'wall' && !m.found ? T('藏在你的房间里，点开就带你看') : m.text ? say(m.text) : '');

// btn: the button in the top bar · arrive(url): go there without loading the page again, if it is about the scene on show
export function mountInbox(btn, arrive) {
  const badge = btn.querySelector('i');
  async function refresh() {
    try { state = await content.inbox(); if (!isOn('likes')) state.list = state.list.filter((m) => !['like', 'line'].includes(m.kind)); else if (!isOn('plaza')) state.list = state.list.filter((m) => !m.card && !/^offer\|/.test(m.item || '')); } catch (e) { return console.warn('inbox', e); }
    const n = state.list.filter(isNew).length;
    badge.textContent = n > 99 ? '99+' : n; badge.hidden = !n;
  }
  btn.hidden = false;
  btn.addEventListener('click', async () => {
    btn.disabled = true; await refresh(); btn.disabled = false;
    const flat = (m) => m.gone || m.kind === 'wave' || (m.kind === 'feedback' && !m.here); // nothing to open
    const go = (m) => { box.remove(); if (m.kind === 'feedback') return void (location.href = 'admin.html#feedback'); const to = content.messageUrl(m); if (!arrive(to)) location.href = to; };
    const row = (m) => h(flat(m) ? 'div' : 'button', { type: flat(m) ? null : 'button', class: 'ib-row' + (isNew(m) ? ' new' : ''), onclick: flat(m) ? null : () => go(m) },
      h('b', {}, headline(m)), h('span', { class: 'ib-text' }, words(m)),
      h('small', {}, when(m.at), isNew(m) ? h('em', {}, '新') : null, m.here && !m.answered && !['wall', 'like', 'line'].includes(m.kind) ? h('em', { class: 'wait' }, '还没回') : null, m.here || !m.house ? null : h('span', {}, T`在${m.house}的家`)));
    let only = '';
    const lists = h('div', { class: 'ib-list' }), tabs = h('div', { class: 'gate-tabs' });
    const paint = () => {
      tabs.replaceChildren(...[['', '全部'], ['here', '留给我的'], ['away', '回复我的']].map(([id, name]) => h('button', { type: 'button', class: id === only ? 'on' : '', 'aria-pressed': String(id === only), onclick: () => { only = id; paint(); } }, name)));
      const l = state.list.filter((m) => !only || (only === 'here') === m.here);
      lists.replaceChildren(...(l.length ? l.map(row) : [h('p', { class: 'lg-msg' }, '还没有消息。有人在你家留了话、打了招呼，或者回复了你，都会出现在这里。')]));
    };
    const box = modal(h('h3', {}, '消息'), tabs, lists);
    box.classList.add('ib'); paint();
    if (state.list.length && isNew(state.list[0])) { content.inboxSeen(state.list[0].at).catch((e) => { console.warn(e); toast('没保存上，请检查网络或重新登录'); }); badge.hidden = true; }
  });
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 120e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}
