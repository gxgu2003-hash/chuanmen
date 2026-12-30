// Which account is logged in, in the top right corner of every screen, and what can be done with it.
import { T, aiTranslate } from './i18n.js';
import * as content from './content.js';
import { h } from './dom.js';
import { showFeedback, showSubscribe } from './feedback.js';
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
      guide ? row('能做什么', guide) : null,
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
  return { onPerson: (fn) => { person = fn; }, onGuide: (fn) => { guide = fn; } };
}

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
