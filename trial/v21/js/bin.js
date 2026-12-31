// 最近删除: whatever is deleted waits here for a week and comes back with one tap; after that it is gone for good (content.js: emptyBin).
// Opened from the account menu. Furniture, doors, windows and pets that were deleted wait in 编辑房间, below the list they were in.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';
import { T, say, t } from './i18n.js';

export const leftText = (at) => { const d = content.daysLeft(at); return d > 1 ? T`还剩 ${d} 天` : T('今天内会永久删除'); };
const plain = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const nameOf = (b) => plain(b.data.title) || plain(b.data.name) || plain(b.data.text) || plain(b.data.summary) || plain(b.data.body) || (b.kind === 'post' ? '没有标题的帖子' : '没有名字的东西');

export async function showBin() {
  const list = h('div', { class: 'bin' }, h('p', { class: 'lg-msg' }, '……')), box = modal(h('h3', {}, '最近删除'), h('p', { class: 'lg-msg' }, '删掉的东西在这里留 7 天，点「恢复」就回到原来的地方。到期自动永久删除。'), list,
    h('p', { class: 'gate-small' }, '删掉的家具、门窗和宠物，在「编辑房间」每一栏的最下面找回。'));
  const leave = (url) => { document.getElementById('loading')?.classList.remove('done'); location.href = url; };
  async function paint() {
    const [scenes, rows] = await Promise.all([content.loadScenes(), content.loadBin()]);
    const act = (text, fn, cls = '') => h('button', { type: 'button', class: 'pn-link ' + cls, onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { await fn(); } catch (err) { console.warn(err); b.disabled = false; toast(err.message === 'full' ? T`你的版本最多加 ${content.maxRooms()} 个房间，先删掉一个再恢复` : T('没存上，再试一次'), 5000); }
    } }, text);
    const row = (name, note, ...buttons) => h('div', { class: 'bin-row' }, h('div', {}, h('b', {}, name), h('small', {}, note)), h('div', { class: 'bin-do' }, buttons));
    const group = (title, l) => (l.length ? [h('h4', {}, title), ...l] : []);
    const places = content.deletedPlaces(scenes).map((p) => row(say(p.name || t('scene.' + p.id)), p.gone ? leftText(p.gone) : p.replaced ? T('被换下来的样子，一直留着') : T('以前收起来的，一直留着'),
      act('恢复', async () => { await content.restorePlace(p.id); leave(p.builtIn ? content.sceneUrl('', p.id) : content.sceneUrl(p.id)); }),
      p.gone ? null : act('删除', async () => { await content.deletePlace(p.id); await paint(); }, 'ad-del')));
    const of = (kind) => rows.filter((b) => b.kind === kind).map((b) => row(nameOf(b).slice(0, 40), leftText(b.at), act('恢复', async () => { await content.restoreBin(b); toast('恢复好了'); await paint(); again = true; })));
    const all = [...group('场景', places), ...group('帖子', of('post')), ...group('物品', of('thing')), ...group('想法', of('idea'))];
    list.replaceChildren(...(all.length ? all : [h('p', { class: 'lg-msg' }, '这里是空的。')]));
  }
  let again = false; // something came back: the page behind shows it after closing
  new MutationObserver((_, o) => { if (!box.isConnected) { o.disconnect(); if (again) location.reload(); } }).observe(document.body, { childList: true, subtree: true });
  try { await paint(); } catch (e) { console.warn(e); list.replaceChildren(h('p', { class: 'lg-msg' }, '没读出来，再试一次')); }
}
