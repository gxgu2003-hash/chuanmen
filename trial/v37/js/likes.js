// 点赞: a heart on everything somebody put up: posts, ideas, notes, comments, things, photos on show, and what is in the plaza.
//   heart('post|<id>')                  → the heart with its number (schema.sql: likes, item_open)
//   heart('card|<id>', { plaza: true }) → the same in the plaza · small: without the names beside it
//   likedCount('post|<id>')             → only the number, for a tile that is a button itself
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { isOn } from './features.js';
import { askJoin } from './guest.js';

const known = new Map(), waiting = new Map(), none = { n: 0, me: false, who: [] }; // '<where>/<item>' → what was last heard, so that a list drawn again does not blink
let timer = 0;
export const canLike = () => isOn('likes') && content.isCloud();
const keyOf = (item, plaza) => (plaza ? 'plaza' : content.worldId()) + '/' + item;

// Everything drawn in the same moment is asked for together.
function ask(item, plaza, fn) {
  const k = keyOf(item, plaza); if (known.has(k)) fn(known.get(k));
  if (!waiting.has(k)) waiting.set(k, { item, plaza, fns: [] });
  waiting.get(k).fns.push(fn);
  timer ||= setTimeout(send, 30);
}
async function send() {
  const all = [...waiting.entries()]; waiting.clear(); timer = 0;
  for (const plaza of [false, true]) {
    const list = all.filter(([, w]) => w.plaza === plaza);
    for (let i = 0; i < list.length; i += 200) {
      const some = list.slice(i, i + 200);
      try { const got = await content.likesOf(some.map(([, w]) => w.item), plaza); for (const [k, w] of some) { const v = got[w.item] || none; known.set(k, v); w.fns.forEach((f) => f(v)); } }
      catch (e) { console.warn('likes', e); } // nothing is shown then
    }
  }
}
const names = (v) => (!v.n || !v.who?.length ? '' : v.n > 3 ? T`${v.who.slice(0, 2).join('、')} 等 ${v.n} 人赞了` : T`${v.who.join('、')} 赞了`);

export function heart(item, { plaza = false, small = false } = {}) {
  if (!canLike()) return null;
  let now = none, busy = false;
  const mark = h('i', { 'aria-hidden': 'true' }), count = h('span', {}), who = h('small', { class: 'lk-who' });
  const b = h('button', { type: 'button', class: 'lk', 'data-tap': '点赞', onclick: tap }, mark, count), root = h('span', { class: 'lk-row' + (small ? ' lk-small' : ''), hidden: true }, b, small ? null : who);
  const paint = (v) => {
    now = v; root.hidden = false; mark.textContent = v.me ? '♥' : '♡'; count.textContent = v.n || (small ? '' : T('赞'));
    b.classList.toggle('on', v.me); b.setAttribute('aria-pressed', String(v.me)); b.setAttribute('aria-label', v.n ? T`赞，${v.n} 个` : T('赞')); who.textContent = names(v); b.title = names(v);
  };
  async function tap(e) {
    e.stopPropagation(); if (content.isGuest()) return askJoin('登录以后就能点赞');
    if (busy) return; busy = true;
    const was = now, yes = !was.me; paint({ ...was, me: yes, n: Math.max(0, was.n + (yes ? 1 : -1)) });
    try { const v = await content.likeIt(item, yes, plaza); known.set(keyOf(item, plaza), v); paint(v); }
    catch (x) { console.warn(x); paint(was); toast(/too_many/.test(x.message) ? '点得太快了，歇一会儿再来' : '没点上，再试一次'); }
    busy = false;
  }
  ask(item, plaza, paint);
  return root;
}
export function likedCount(item) {
  if (!canLike()) return null;
  const e = h('span', { class: 'lk-count', hidden: true }); ask(item, false, (v) => { e.hidden = !v.n; e.textContent = '♥ ' + v.n; }); return e;
}
// What needs the new rules in the database (comments under photos and things) shows up once they are there.
export function withLikes(item, make) {
  if (!canLike()) return null;
  const at = h('div', {}); let done = false; ask(item, false, () => { if (!done) { done = true; at.append(make()); } }); return at;
}
