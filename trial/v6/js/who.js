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
  function draw() {
    const now = level();
    row.replaceChildren(h('span', {}, '谁能看'), ...LEVELS.map(([id, text]) => h('button', { type: 'button', class: 'su-chip' + (id === now ? ' on' : ''), 'aria-pressed': String(id === now), onclick: async () => {
      if (busy || id === level()) return; busy = true; box.classList.add('busy');
      try { await set(id); } catch (e) { console.warn(e); toast('没存上，再试一次', 4000); }
      busy = false; box.classList.remove('busy'); draw();
    } }, text)));
    if (now === 'friends' && !ready) { list.hidden = true; if (ready === false) say.textContent = T('先按「只有我」处理，等数据库更新好，朋友就能看到了。'); else content.knowsFriends().then((yes) => { ready = yes; draw(); }); return; }
    if (now !== 'friends') { list.hidden = true; say.replaceChildren(note?.(now) || ''); return; }
    people().then((all) => {
      if (level() !== 'friends') return;
      const on = all.filter((f) => f.on);
      say.replaceChildren(on.length ? T`朋友：${on.slice(0, 4).map((f) => f.name).join(T('、')) + (on.length > 4 ? T` 等 ${on.length} 人` : '')}` : T('还没有选朋友，现在只有你能看到。'), ' ', h('button', { type: 'button', class: 'pn-link', onclick: () => { list.hidden = !list.hidden; draw(); } }, list.hidden ? '选朋友' : '收起'));
      list.replaceChildren(h('p', { class: 'gate-small' }, '你邀请来的人，和邀请你的人，本来就算朋友。对整个家都一样。'), ...all.map((f) => h('label', {}, h('input', { type: 'checkbox', checked: f.on, onchange: async (e) => {
        f.on = e.target.checked; try { await content.saveFriends(all); draw(); } catch (err) { console.warn(err); f.on = !f.on; draw(); toast('没存上，再试一次', 4000); }
      } }), h('span', {}, f.name))));
    }, (e) => { console.warn('friends', e); say.textContent = ''; });
  }
  draw();
  return box;
}
