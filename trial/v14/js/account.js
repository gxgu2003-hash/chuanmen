// Which account is logged in, in the top right corner of every screen, and what can be done with it.
import { T, aiTranslate } from './i18n.js';
import * as content from './content.js';
import { h } from './dom.js';
import { showFeedback, showSubscribe } from './feedback.js';
import { isOn } from './features.js';
import { showSetPassword, modal, form, field } from './login.js';

export function mountAccount(host) {
  const { me, email } = content.account(), name = me?.name || email || '';
  let person = null, guide = null; // main.js: opens 我的小人, 能做什么
  const face = () => h('i', { class: 'ac-face', 'aria-hidden': 'true' }, [...name][0]?.toUpperCase() || '·');
  let menu = null;
  const close = () => { menu?.remove(); menu = null; btn.setAttribute('aria-expanded', 'false'); };
  const row = (text, fn, cls = '') => h('button', { type: 'button', role: 'menuitem', class: 'ac-row ' + cls, onclick: () => { close(); fn(); } }, text);
  const btn = h('button', { type: 'button', class: 'ac-btn', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': T`账号：${name}`, onclick: () => {
    if (menu) return close();
    const mine = content.canBeOwner(), setup = new URLSearchParams(location.search).has('setup');
    menu = h('div', { class: 'ac-menu', role: 'menu' },
      h('div', { class: 'ac-who' }, face(), h('div', {}, h('b', {}, me?.name || '还没取名字'), h('small', {}, email))),
      me && (!mine || setup) ? row('回我的家', () => { location.href = 'index.html'; }) : null,
      guide && !isOn('book') ? row('能做什么', guide) : null,
      person && mine ? row('我的小人', person) : null,
      me ? row('改名字', rename) : null,
      row('改密码', showSetPassword),
      me && (mine || !me.admin) && !document.body.classList.contains('at-gate') ? row(mine && content.sceneId() ? '重新搭这个场景' : '重新搭我的小屋', again) : null,
      aiTranslate.offered() ? h('button', { type: 'button', role: 'menuitemcheckbox', class: 'ac-row ac-switch' + (aiTranslate.on() ? ' on' : ''), 'aria-checked': String(aiTranslate.on()), onclick: () => { aiTranslate.set(!aiTranslate.on()); location.reload(); } },
        h('span', {}, 'AI 自动翻译'), h('small', {}, '朋友写的外文会发给 AI 翻译')) : null,
      mine ? row('最近删除', async () => (await import('./bin.js')).showBin()) : null,
      me ? row('提意见', showFeedback) : null,
      me ? row('订阅（即将开放）', showSubscribe) : null,
      row('退出登录', async () => { await content.signOut(); location.href = 'index.html'; }, 'ac-out'));
    if (me) { // filled in when it is known
      const left = h('div', { class: 'ac-left' });
      menu.querySelector('.ac-who').after(left);
      content.aiLeft().then((r) => { if (r) left.textContent = T`这个月的 AI 额度还剩 $${r.left.toFixed(2)}（共 $${r.cap}）`; }, () => {});
    }
    host.append(menu);
    btn.setAttribute('aria-expanded', 'true');
  } }, face(), h('span', { class: 'ac-name' }, name));
  host.replaceChildren(btn);
  document.addEventListener('pointerdown', (e) => { if (menu && !host.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu) { close(); btn.focus(); } });
  return { onPerson: (fn) => { person = fn; }, onGuide: (fn) => { guide = fn; if (isOn('book')) host.after(book(fn)); } };
}

// The guide is a little book that lies under my picture.
const book = (open) => h('button', { type: 'button', class: 'ac-book', 'aria-label': '指南', title: '指南', 'data-tap': '指南', onclick: open, html: `<svg viewBox="0 0 56 50" width="50" height="45" aria-hidden="true">
  <path fill="#a8541f" d="M4 27 27 40 53 23 53 28 27 46 4 33Z"/><path fill="#fff6e3" d="M6 27.5 27 39.5 51 24 51 27.5 27 43.5 6 31.5Z"/><path stroke="#dcc9a6" stroke-width=".8" fill="none" d="M7 29.3 27 41 50 25.8"/>
  <path class="cover" fill="#f19e4a" d="M4 27 30 10 53 23 27 40Z"/><path fill="#d47f30" d="M4 27 27 40 27 46 24.5 44.6 24.5 41 4 29.5Z"/>
  <path fill="none" stroke="#ffd9a3" stroke-width="1.2" d="M10 26.6 30.2 13.4 47 23 27 36.2Z"/><path fill="#fff6e3" d="M28.6 18.5 30.6 23 37 24.6 30.4 26.6 28.4 31 26.4 26.4 20 25 26.6 22.8Z"/>
  <path fill="#c0443a" d="M41 30.9 45 28.3 45 37 43 36 41 39.6Z"/></svg>` });

function rename() {
  const { me } = content.account(), name = field('名字', 'text', 'nickname', { maxlength: '24', value: me.name });
  modal(h('h3', {}, '改名字'), form([name], '保存', async () => { await content.rename(name.value.trim().slice(0, 24)); location.reload(); }));
  name.focus();
}
function again() {
  const mine = content.canBeOwner() && content.sceneId();
  const box = modal(h('h3', {}, mine ? '重新搭这个场景' : '重新搭我的小屋'),
    h('p', { class: 'lg-msg' }, '房间和家具会换成新搭的。你写的内容、照片和便签都留着。最后点「住进去」之前，现在的样子不会变；换了以后也能撤回。'),
    h('div', { class: 'gate-form' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => { box.remove(); location.href = mine ? content.sceneUrl(mine, '', 'setup') : 'index.html?setup'; } }, '开始')));
}
