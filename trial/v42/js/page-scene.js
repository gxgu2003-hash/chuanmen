// A scene that is somebody's own page (page-import.js): it fills the screen in its closed frame, with the row of scenes, the people who are
// here and their talk around it. gate.js starts this instead of main.js.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T, applyDom, isEn, setLang, t } from './i18n.js';
import { modal } from './login.js';
import { mountAccount } from './account.js';
import { mountGuest } from './guest.js';
import { showNeighbours, plazaNews } from './neighbours.js';
import { createSceneBar } from './scenes.js';
import { createHere } from './here.js';
import { goLive } from './live.js';
import { mountFrame } from './page-frame.js';
import { isOn } from './features.js';

const $ = (s) => document.querySelector(s);
const leave = (url) => { $('#loading').classList.remove('done'); location.href = url; };
// A link to another website: said where it leads, opened beside this page.
export function askOut(url) {
  if (document.querySelector('.pg-out')) return; // one at a time, whatever the page tries
  const box = modal(h('h3', {}, '去别的网站'), h('p', { class: 'lg-msg' }, T`这个链接会打开 ${new URL(url).host}，那里不是串门。`)); box.classList.add('pg-out');
  box.querySelector('.lg-card').append(h('div', { class: 'gate-form' }, h('a', { class: 'pn-btn pn-btn--main', href: url, target: '_blank', rel: 'noopener noreferrer', onclick: () => box.remove() }, '打开')));
}

export async function showPage({ house, scenes }) {
  const id = content.sceneId(), mine = content.canBeOwner(), name = scenes?.list.find((s) => s.id === id)?.name || house.page.title;
  document.body.classList.add('at-page'); document.body.classList.toggle('owner', content.isOwner());
  applyDom();
  $('#whose').textContent = t('whose', content.ownerName(), mine);
  $('#lang').addEventListener('click', () => setLang(isEn ? 'zh' : 'en'));
  if (content.isGuest()) mountGuest($('#account'), $('#nav-own')); else mountAccount($('#account'));
  $('#nav-visit').hidden = content.isGuest(); $('#nav-visit').addEventListener('click', showNeighbours); plazaNews($('#nav-visit i')); content.iAmHere();
  if (content.needsHouse() && !mine) { $('#nav-own').hidden = false; $('#nav-own').addEventListener('click', () => leave('index.html')); }
  createSceneBar($('#scenes'), { scenes: scenes || { list: [], hidden: [], goneAt: {} }, ok: !!scenes, go: () => {} }).paint(id, content.isOwner());
  if (!mine) $('#scene').append(h('p', { class: 'pg-note' }, T`这是${content.ownerName()}自己做的页面，别在里面输入密码`));

  const done = () => $('#loading').classList.add('done');
  const frame = mountFrame($('#scene'), { ...house.page, title: T(name || '') }, { ready: () => { done(); frame.frame.focus(); }, home: () => leave(content.sceneUrl()), out: askOut, bad: (m) => console.warn('page:', m) });
  frame.first.catch((e) => { console.warn(e); done(); toast('没打开，刷新再试一次', 6000); });
  setTimeout(done, 9000); // a page that never finishes loading is still shown

  const cap = content.guestsIn(scenes || {}, id), shut = !!scenes?.hidden.includes(id);
  let line = null;
  const here = createHere({ cap, shut, inPage: true, say: (text, photo) => line.say(text, photo) });
  line = goLive({ place: id, shut, cap, look: await content.myLook().catch(() => null), on: { known: new Map(),
    people(list) {
      const now = new Map(list.map((p) => [p.key, p]));
      const t = list.find((p) => p.me).t; for (const p of list) if (!p.me && p.t > t && !this.known.has(p.key)) here.news(p); // came after me
      for (const [k, p] of this.known) if (!now.has(k)) here.gone(p.name);
      this.known = now; here.people(list, list.find((p) => p.me));
    }, said: here.said, moved() {}, wave() {} } });
  if (mine && content.isOwner() && isOn('nohouse')) { const box = h('div', { class: 'gf-page', hidden: true }); document.body.append(box); import('./presents.js').then((m) => m.giftCorner(box, { lib: false })).catch((e) => console.warn(e)); }
  if (sessionStorage.getItem('cm-new')) { sessionStorage.removeItem('cm-new'); toast('放进来了。点下面场景名字旁的 ⋯ 可以改名字、换版本、设私密', 7000); }
  window.__pg = { frame, line };
}
