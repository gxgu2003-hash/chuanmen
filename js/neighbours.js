// 串门: everybody's house, one tap away; and, for the admin, the invite code.
import { T } from './i18n.js';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';

export function showNeighbours() {
  const { me } = content.account(), list = content.houses().sort((a, b) => b.mine - a.mine);
  const line = (w) => h(w.here ? 'div' : 'a', { class: 'nb-house' + (w.here ? ' here' : ''), href: w.here ? null : content.pageUrl('index.html', w.id) },
    h('i', { class: 'nb-roof', 'aria-hidden': 'true' }), h('b', {}, w.mine ? '我的家' : T`${w.name}的家`), h('span', {}, w.here ? '你在这里' : w.mine ? '回家' : '去串门'));
  const inviteBox = h('div', { class: 'nb-invite' });
  const rows = h('div', { class: 'nb-list' }, list.map(line));
  // Somebody who signed up but has no house yet is listed too, and says so; there is nothing to visit.
  content.builtWorlds().then((built) => list.forEach((w, i) => {
    if (built.has(w.id) || w.mine) return;
    rows.children[i].replaceWith(h('div', { class: 'nb-house nb-empty' }, h('i', { class: 'nb-roof', 'aria-hidden': 'true' }), h('b', {}, w.name), h('span', {}, '已注册，还没搭家')));
  })).catch((e) => console.warn(e));
  const box = modal(h('h3', {}, '串门'), rows,
    list.length < 2 ? h('p', { class: 'lg-msg' }, '还没有邻居。把邀请链接发给朋友，他们注册后会出现在这里。') : null, inviteBox);
  content.invite().then((i) => { if (i || me.admin) paintInvite(inviteBox, async () => i); }).catch((e) => console.warn(e));
}
// One link is all a friend needs: it opens the sign-up with the code already in it, and they land in this house.
const inviteText = (code) => T`来我的小屋串门，点开就能逛，喜欢的话可以开个账号：${new URL('.', location.href).href}?code=${encodeURIComponent(code)}`;
export async function copyInvite() {
  try {
    const i = await content.invite();
    if (!i || !i.uses_left) return void toast('邀请名额用完了。打开「⌂ 串门」，在最下面换一个新的', 5000);
    await copy(inviteText(i.code));
  } catch (e) { console.warn(e); toast('邀请链接没读出来，再试一次', 4000); }
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('邀请链接复制好了，直接发给朋友', 4000); } catch { prompt(T('复制这段发给朋友'), text); } }
async function paintInvite(box, load = content.invite) {
  try {
    const i = await load();
    box.replaceChildren(...[i?.uses_left ? h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => copy(inviteText(i.code)) }, '复制邀请链接') : null,
      h('small', {}, !i ? '还没有邀请链接' : i.uses_left ? T`只发这一个链接就够了。还能邀请 ${i.uses_left} 位` : '邀请名额用完了'),
      !content.isAdmin() ? null : h('button', { type: 'button', class: 'pn-link', onclick: () => { if (confirm(T('换一个新的邀请链接？旧的会马上失效，已经注册的朋友不受影响。'))) paintInvite(box, content.newInvite); } }, '换一个')].filter(Boolean));
  } catch (e) { console.warn(e); box.replaceChildren(h('small', {}, '邀请链接没读出来，关掉再打开试试')); }
}
