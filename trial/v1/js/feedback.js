// 提意见: what a member would like to be better, sent to the admin (js/admin/feedback.js), and what became of it.
// And 订阅（即将开放）: nothing can be bought yet; a tap says that somebody would. Rules: supabase/schema.sql.
import { T } from './i18n.js';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';

export const KINDS = [['idea', '想要的功能'], ['bug', '哪里不对'], ['praise', '喜欢的地方'], ['other', '其他']];
export const STATES = { new: '收到了', planned: '准备做', done: '做好了', no: '先不做' };
const place = () => `${location.pathname.split('/').pop() || 'index.html'}${location.search.replace(/([?&])(code|w)=[^&]*/g, '$1').slice(0, 80)} · ${innerWidth}×${innerHeight} · ${matchMedia('(hover: none)').matches ? 'touch' : 'mouse'}`;

export function showFeedback() {
  let kind = 'idea';
  const chips = h('div', { class: 'su-chips' }), text = h('textarea', { class: 'pn-input su-text', rows: 4, maxlength: 1000, 'aria-label': '你的意见', placeholder: '想到什么写什么，一句话也行' }), past = h('div', { class: 'fb-past' });
  const paint = () => chips.replaceChildren(...KINDS.map(([id, name]) => h('button', { type: 'button', class: 'su-chip' + (id === kind ? ' on' : ''), 'aria-pressed': String(id === kind), onclick: () => { kind = id; paint(); } }, name)));
  const send = h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async () => {
    if (!text.value.trim()) return text.focus();
    send.disabled = true;
    try { await content.sendFeedback({ kind, text: text.value.trim(), page: place() }); text.value = ''; toast('收到了，谢谢你。有回音会出现在「消息」里', 4000); await mine(); } catch (e) { console.warn(e); toast('没发出去，检查一下网络再试', 4000); }
    send.disabled = false;
  } }, '发给串门');
  async function mine() {
    const list = (await content.loadFeedback(true)).slice(0, 20);
    past.replaceChildren(...(list.length ? [h('h4', {}, '你提过的'), ...list.map((f) => h('div', { class: 'fb-row' }, h('p', {}, f.text), f.answer ? h('p', { class: 'fb-answer' }, f.answer) : null, h('small', {}, STATES[f.status])))] : []));
  }
  paint();
  modal(h('h3', {}, '提意见'), chips, text, send, h('p', { class: 'gate-small' }, '会一起发出你在哪个页面、屏幕多大，方便查问题。只有管理员看得到。'), past).classList.add('ib');
  mine().catch((e) => console.warn(e)); text.focus();
}

export function showSubscribe() {
  const go = h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async () => {
    go.disabled = true;
    try { await content.want('subscribe'); go.textContent = T('记下了，开了告诉你'); } catch (e) { console.warn(e); go.disabled = false; toast('没记上，检查一下网络再试', 4000); }
  } }, '开了告诉我');
  modal(h('h3', {}, '订阅，即将开放'), h('p', { class: 'lg-msg' }, '现在的功能都可以照常用。订阅打算多给这些：'),
    h('ul', { class: 'su-tips' }, h('li', {}, '搭更多的小屋和场景'), h('li', {}, '更多 AI 额度'), h('li', {}, '把职业放在小屋上，让别人找你接单')),
    h('p', { class: 'lg-msg' }, '价格还没定，现在点了不会收钱。'), go);
}
