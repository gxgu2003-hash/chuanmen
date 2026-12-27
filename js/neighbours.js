// 串门: everybody's house, one tap away; and, for the admin, the invite code.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';

export function showNeighbours() {
  const { me } = content.account(), list = content.houses().sort((a, b) => b.mine - a.mine);
  const line = (w) => h(w.here ? 'div' : 'a', { class: 'nb-house' + (w.here ? ' here' : ''), href: w.here ? null : content.pageUrl('index.html', w.id) },
    h('i', { class: 'nb-roof', 'aria-hidden': 'true' }), h('b', {}, w.mine ? '我的家' : `${w.name}的家`), h('span', {}, w.here ? '你在这里' : w.mine ? '回家' : '去串门'));
  const inviteBox = h('div', { class: 'nb-invite' });
  const box = modal(h('h3', {}, '串门'), h('div', { class: 'nb-list' }, list.map(line)),
    list.length < 2 ? h('p', { class: 'lg-msg' }, '还没有邻居。把邀请链接发给朋友，他们注册后会出现在这里。') : null, inviteBox);
  if (me.admin) paintInvite(inviteBox);
}
async function paintInvite(box, load = content.invite) {
  try {
    const i = await load();
    box.replaceChildren(h('span', {}, '邀请码'), h('code', {}, i?.code || '没有了'), h('small', {}, i ? `还能用 ${i.uses_left} 次` : ''),
      i ? h('button', { type: 'button', class: 'pn-btn', onclick: async () => {
        const text = `来我们的小屋串门，点开就能注册：${new URL('index.html', location.href).href.split('?')[0]}?code=${encodeURIComponent(i.code)}`;
        try { await navigator.clipboard.writeText(text); toast('复制好了，发给朋友吧'); } catch { prompt('复制这段发给朋友', text); }
      } }, '复制邀请链接') : null,
      h('button', { type: 'button', class: 'pn-link', onclick: () => { if (confirm('换一个新的邀请码？旧的会马上失效，已经注册的朋友不受影响。')) paintInvite(box, content.newInvite); } }, '换一个'));
  } catch (e) { console.warn(e); box.replaceChildren(h('small', {}, '邀请码没读出来，关掉再打开试试')); }
}
