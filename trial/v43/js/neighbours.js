// 串门: everybody's house, one tap away; and, for the admin, the invite code.
import { T, say } from './i18n.js';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';
import { isOn } from './features.js';
import { when } from './inbox.js';

// The square of all members (plaza.js) is the first place one can go to. The number on 串门: who wrote to me there, and swaps that wait for me.
const plazaOn = () => isOn('plaza') && content.isCloud() && !!content.account().me;
const waits = (m) => (m?.unread || 0) + (m?.trade || 0);
export async function plazaNews(badge) {
  if (!plazaOn()) return; let m; try { m = await content.plaza('me'); } catch (e) { return console.warn('plaza', e); }
  badge.textContent = waits(m); badge.hidden = !waits(m);
  for (const e of m.soon || []) { // an event I am coming to, said once
    const key = `cm-soon-${e.id}-${e.starts}`; if (localStorage.getItem(key)) continue; for (const k of Object.keys(localStorage)) if (k.startsWith('cm-soon-')) localStorage.removeItem(k); localStorage.setItem(key, '1');
    const min = Math.round((new Date(e.starts) - Date.now()) / 6e4), left = min <= 0 ? T('已经开始了') : min < 90 ? T`还有 ${min} 分钟开始` : T`还有 ${Math.round(min / 60)} 小时开始`; setTimeout(() => toast(T`广场上的「${e.title}」${left}`, 9000), 3000); break;
  }
}
function plazaRow() {
  const n = h('i', { class: 'nb-n', hidden: true }, '0'), what = h('small', {}, '所有成员都在这里走动，聊天，换东西');
  content.plaza('me').then((m) => { n.textContent = waits(m); n.hidden = !waits(m); if (m.soon?.length) { what.textContent = T`快开始了：${m.soon[0].title}`; } }).catch((e) => console.warn('plaza', e));
  return h('a', { class: 'nb-house nb-plaza', href: 'plaza.html', 'data-tap': '去广场' }, h('i', { class: 'nb-tree', 'aria-hidden': 'true' }), h('div', {}, h('b', {}, '广场'), what), n, h('span', {}, '去逛逛'));
}

// What is new in a house: two lines under its name, each leads right there.
const newsText = (n) => { const about = String(say(n.about || '')).trim().slice(0, 20); return n.kind === 'room' ? T('改了房间') : n.kind === 'post' ? (about ? T`新帖子「${about}」` : T('发了新照片')) : about ? T`新东西「${about}」` : T('多了件新东西'); };
function newsLines(w, list) {
  const line = (n) => h('a', { class: 'nb-new' + (n.fresh ? ' fresh' : ''), href: content.newsUrl(w.id, n) }, h('b', {}, newsText(n)), h('small', {}, when(new Date(n.at).toISOString())));
  return h('div', { class: 'nb-news' }, list.slice(0, 2).map(line), list.length > 2 ? h('small', { class: 'nb-more' }, T`还有 ${list.length - 2} 处更新`) : null);
}

export async function showNeighbours() {
  if (document.querySelector('.nb-list')) return; // tapped twice while the news came
  const { me } = content.account(), news = isOn('fresh') ? content.neighbourNews().catch((e) => { console.warn('news', e); return new Map(); }) : Promise.resolve(new Map());
  const first = await Promise.race([news, new Promise((r) => setTimeout(r, 800))]); // usually there before the list is
  if (document.querySelector('.nb-list')) return;
  const inOrder = (all) => { const rank = (w) => { const n = all?.get(w.id)?.[0]; return w.mine ? Infinity : !n ? 0 : n.at + (n.fresh ? 1e13 : 0); }; return content.houses().map((w) => [w, rank(w)]).sort((a, b) => (a[1] === b[1] ? 0 : b[1] - a[1])).map(([w]) => w); };
  const list = inOrder(first);
  const line = (w) => h(w.here ? 'div' : 'a', { class: 'nb-house' + (w.here ? ' here' : ''), href: w.here ? null : content.pageUrl('index.html', w.id) },
    h('i', { class: 'nb-roof', 'aria-hidden': 'true' }), h('b', {}, w.mine ? '我的家' : T`${w.name}的家`), h('span', {}, w.here ? '你在这里' : w.mine ? '回家' : '去串门'));
  const inviteBox = h('div', { class: 'nb-invite' });
  const items = new Map(list.map((w) => [w.id, h('div', { class: 'nb-item' }, line(w))])), rows = h('div', { class: 'nb-list' }, [...items.values()]), plaza = plazaOn() ? plazaRow() : null;
  let touched = false; for (const e of ['pointerdown', 'wheel', 'focusin']) rows.addEventListener(e, () => { touched = true; }, { passive: true });
  news.then((all) => {
    for (const w of list) {
      const l = all.get(w.id), at = items.get(w.id); if (!l || w.mine) continue;
      at.append(newsLines(w, l)); if (l[0].fresh) at.querySelector('.nb-house b').append(h('em', { class: 'nb-dot' }, '有更新'));
    }
    if (!first && !touched) rows.append(...inOrder(all).map((w) => items.get(w.id))); // it came late; nothing moves under a finger
  });
  // Somebody who signed up but has no house yet is listed too, and says so; there is nothing to visit.
  content.builtWorlds().then((built) => list.forEach((w) => {
    if (built.has(w.id) || w.mine) return;
    items.get(w.id).replaceChildren(h('div', { class: 'nb-house nb-empty' }, h('i', { class: 'nb-roof', 'aria-hidden': 'true' }), h('b', {}, w.name), isOn('nohouse') ? h('span', {}, '还没搭家') : h('span', {}, '已注册，还没搭家'),
      isOn('nohouse') ? h('button', { type: 'button', class: 'pn-btn nb-give', onclick: async () => { box.remove(); (await import('./gift.js')).showGive({ name: w.name, world: w.id, unbuilt: true }); } }, '送礼物') : null));
  })).catch((e) => console.warn(e));
  const box = modal(h('h3', {}, '串门'), plaza, rows,
    list.length < 2 ? h('p', { class: 'lg-msg' }, '还没有邻居。把邀请链接发给朋友，他们注册后会出现在这里。') : null, inviteBox);
  content.invite().then((i) => { if (i || me.admin) paintInvite(inviteBox, async () => i); }).catch((e) => console.warn(e));
}
// One link is all a friend needs: it opens the sign-up with the code already in it, and they land in this house.
const inviteText = (code) => T`来我的小屋串门，点开就能逛，喜欢的话可以开个账号：${new URL('.', location.href).href}?code=${encodeURIComponent(code)}`;
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('邀请链接复制好了，直接发给朋友', 4000); } catch { prompt(T('复制这段发给朋友'), text); } }
async function paintInvite(box, load = content.invite) {
  try {
    const i = await load();
    box.replaceChildren(...[i?.uses_left ? h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => copy(inviteText(i.code)) }, '复制邀请链接') : null,
      h('small', {}, !i ? '还没有邀请链接' : i.uses_left ? T`只发这一个链接就够了。还能邀请 ${i.uses_left} 位` : '邀请名额用完了'),
      !content.isAdmin() ? null : h('button', { type: 'button', class: 'pn-link', onclick: () => { if (confirm(T('换一个新的邀请链接？旧的会马上失效，已经注册的朋友不受影响。'))) paintInvite(box, content.newInvite); } }, '换一个')].filter(Boolean));
  } catch (e) { console.warn(e); box.replaceChildren(h('small', {}, '邀请链接没读出来，关掉再打开试试')); }
}
