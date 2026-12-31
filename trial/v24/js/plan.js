// 免费版 and Pro 版: what each holds, and asking for Pro. Nothing is paid for yet: the admin says yes (js/admin/numbers.js, feedback.js).
// The numbers here must be those of supabase/schema.sql (rooms_fit, ai_cap_of), which enforces them.
import { T } from './i18n.js';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';

export const PLANS = { free: { name: '免费版', rooms: 6, scenes: 1, ai: 1, price: '0' }, pro: { name: 'Pro 版', rooms: 20, scenes: 0, ai: 5, price: '7.99' } }; // scenes 0: as many as one likes; ai and price: dollars a month
export const planLabel = () => { const p = content.plan(); return p ? (p.pro ? PLANS.pro.name : p.asked ? '免费版，Pro 申请中' : PLANS.free.name) : ''; };

// why: what one ran into, said on top
export function showPlan(why = '') {
  const p = content.plan(); if (!p) return void toast(why || '暂时读不到你的版本，刷新一下再试', 5000);
  const card = (k, mine) => { const x = PLANS[k]; return h('div', { class: 'pl-card' + (mine ? ' on' : '') }, h('h4', {}, x.name, mine ? h('small', {}, '你现在用的') : null),
    h('p', { class: 'pl-price' }, T`$${x.price} / 月`), h('p', {}, T`${x.rooms} 个房间`), h('p', {}, x.scenes ? T`${x.scenes} 个场景` : '场景不限'), h('p', {}, T`每月 $${x.ai} AI 额度`)); };
  const box = modal(h('h3', {}, '免费版和 Pro 版'), why ? h('p', { class: 'lg-msg' }, why) : null, h('div', { class: 'pl-cards' }, card('free', !p.pro), card('pro', p.pro)), h('p', { class: 'gate-small' }, '房间数不算最早的「家」。已经搭好的都不会动。'));
  const end = h('div', { class: 'pl-ask' }); box.querySelector('.lg-card').append(end);
  const said = () => end.replaceChildren(h('p', { class: 'lg-msg', role: 'status' }, '申请发出去了。同意以后，你会在「消息」里收到回音。'));
  if (p.pro) return;
  if (p.asked) return said();
  const words = h('textarea', { class: 'pn-input su-text', rows: 2, maxlength: 300, 'aria-label': '想拿来做什么', placeholder: '想拿来做什么？可以不写' });
  const go = h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async () => {
    go.disabled = true;
    try { await content.askPro(words.value.trim()); if (content.plan().pro) { toast('你已经是 Pro 版了'); box.remove(); } else said(); } catch (e) { console.warn(e); go.disabled = false; toast('没发出去，检查一下网络再试', 4000); }
  } }, '申请 Pro 版');
  end.append(words, go, h('p', { class: 'gate-small' }, '付款还没开通。现在申请不用付钱，管理员同意就能用。'));
}
