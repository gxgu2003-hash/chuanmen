// 谁能看: the same three choices for a room (scenes.js) and for a piece in it (ui.js): everybody, friends, only me.
// Who the friends are is said right there, once for the whole house. What it means: content.js (levelOf), decided by supabase/schema.sql (is_friend).
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';

const LEVELS = [['all', '所有人'], ['friends', '仅朋友'], ['me', '🔒 只有我']];
// level(): the choice now · set(level): keeps it (a promise)
export function whoCan({ level, set, note = null }) {
  const row = h('div', { class: 'su-chips', role: 'group', 'aria-label': '谁能看' }), say = h('p', { class: 'gate-small wh-say' }), list = h('div', { class: 'wh-list', hidden: true }), box = h('div', { class: 'wh' }, row, say, list);
  let busy = false, friends = null, ready = null; // ready: the database knows friends
  const people = async () => (friends ||= await content.loadFriends());
  let last = Promise.resolve(); // one after the other, so the newest list is the one that stays
  const keep = (all) => { last = last.then(() => content.saveFriends(all)).catch((e) => { console.warn(e); friends = null; draw(); toast('没存上，再试一次', 4000); }); };
  function draw() {
    const now = level();
    row.replaceChildren(...LEVELS.map(([id, text]) => h('button', { type: 'button', class: 'su-chip' + (id === now ? ' on' : ''), 'aria-pressed': String(id === now), onclick: async () => {
      if (busy || id === level()) return; busy = true; box.classList.add('busy');
      try { await set(id); } catch (e) { console.warn(e); toast('没存上，再试一次', 4000); }
      busy = false; box.classList.remove('busy'); draw();
    } }, text)));
    if (now === 'friends' && !ready) { list.hidden = true; if (ready === false) say.textContent = T('先按「只有我」处理，等数据库更新好，朋友就能看到了。'); else content.knowsFriends().then((yes) => { ready = yes; draw(); }); return; }
    if (now !== 'friends') { list.hidden = true; say.replaceChildren(note?.(now) || ''); return; }
    people().then((all) => {
      if (level() !== 'friends') return;
      const on = all.filter((f) => f.on).length, every = on === all.length;
      say.textContent = !all.length ? T('还没有别人注册，现在只有你能看到。') : on ? T`点名字来选，打勾的 ${on} 位能看到。` : T('还没有选朋友，现在只有你能看到。');
      list.hidden = !all.length;
      const pick = (which, to) => { for (const f of which) f.on = to; draw(); keep(all); };
      list.replaceChildren(h('div', { class: 'wh-names' }, h('button', { type: 'button', class: 'su-chip wh-all', onclick: () => pick(all, !every) }, every ? '全不选' : '全选'),
        ...all.map((f) => h('button', { type: 'button', class: 'su-chip wh-one' + (f.on ? ' on' : ''), role: 'checkbox', 'aria-checked': String(f.on), onclick: () => pick([f], !f.on) }, (f.on ? '✓ ' : '') + f.name))),
      h('p', { class: 'gate-small' }, '这份朋友名单整个家共用。'));
    }, (e) => { console.warn('friends', e); say.textContent = ''; });
  }
  draw();
  return box;
}
