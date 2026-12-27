// Logging in, signing up, joining with an invite code, choosing a password.
import { h, toast } from './dom.js';
import { signIn, signUp, join, forgotPassword, setPassword, signOut } from './content.js';

const SAY = [
  [/bad code/, '邀请码不对，或者已经用完了'], [/invalid login/i, '邮箱或密码不对'], [/already registered/i, '这个邮箱注册过了，直接登录就行'],
  [/confirm email|not confirmed/i, '账号建好了，还差一步：去邮箱里点一下确认链接，再回来登录'], [/at least \d+ char|weak/i, '密码太短或太简单，换一个长一点的'],
  [/different from the old/i, '新密码和旧的一样'], [/rate|seconds|limit/i, '试得太频繁了，过一会儿再来'], [/valid.*email|email.*invalid/i, '邮箱好像写错了'],
  [/fetch|network/i, '网络连不上，等一下再试'],
];
const say = (e) => (SAY.find(([re]) => re.test(e?.message || '')) || [, '没成功：' + (e?.message || e)])[1];
const input = (type, autocomplete, placeholder, more) => h('input', { class: 'pn-input', type, autocomplete, placeholder, 'aria-label': placeholder, ...more });

// A real <form>, so password managers offer to save and fill.
function form(fields, label, run) {
  const go = h('button', { type: 'submit', class: 'pn-btn pn-btn--main' }, label), note = h('p', { class: 'lg-err', role: 'alert', hidden: true });
  const el = h('form', { class: 'gate-form', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const empty = fields.find((f) => !f.value.trim());
    if (empty) { empty.focus(); note.textContent = '还没填：' + empty.placeholder; note.hidden = false; return; }
    note.hidden = true; go.disabled = true;
    try { await run(); } catch (err) { note.textContent = say(err); note.hidden = false; }
    go.disabled = false;
  } }, ...fields, note, go);
  return el;
}
function gate(...kids) {
  document.querySelector('.gate')?.remove();
  document.body.append(h('div', { class: 'gate' }, h('div', { class: 'gate-card' }, h('h1', {}, '串门'), ...kids)));
}
const link = (text, fn) => h('button', { type: 'button', class: 'pn-link', onclick: fn }, text);
const enter = () => location.reload();

export function showLogin(filled = '') {
  const email = input('email', 'username', '邮箱', { value: filled }), pw = input('password', 'current-password', '密码');
  gate(h('p', { class: 'lg-msg' }, '朋友们的小屋，登录后才能进。登录一次，这台设备就会记住你。'),
    form([email, pw], '登录', async () => { await signIn(email.value.trim(), pw.value); enter(); }),
    h('div', { class: 'gate-links' }, link('有邀请码，注册一个', () => showSignUp(email.value)), link('忘了密码', () => showForgot(email.value))));
  (filled ? pw : email).focus();
}
export function showSignUp(filled = '') {
  const name = input('text', 'nickname', '你的名字', { maxlength: '24' }), email = input('email', 'username', '邮箱', { value: filled });
  const pw = input('password', 'new-password', '密码（至少 8 位）'), code = input('text', 'off', '邀请码', { autocapitalize: 'characters' });
  gate(h('p', { class: 'lg-msg' }, '注册后，你会有一间自己的小屋。'),
    form([name, email, pw, code], '注册', async () => {
      if (pw.value.length < 8) throw new Error('at least 8 characters');
      try { localStorage.setItem('cm-join', JSON.stringify([code.value.trim(), name.value.trim()])); } catch { /* only a convenience */ }
      await signUp(email.value.trim(), pw.value);
      try { await join(code.value.trim(), name.value.trim()); localStorage.removeItem('cm-join'); enter(); }
      catch (e) { showJoin(); toast(say(e), 5000); } // the account exists now; only the code is missing
    }),
    h('div', { class: 'gate-links' }, link('已经有账号，去登录', () => showLogin(email.value))));
  name.focus();
}
// Logged in, but no invite code used yet.
export function showJoin() {
  let last = ['', '']; try { last = JSON.parse(localStorage.getItem('cm-join')) || last; } catch { /* nothing kept */ }
  const name = input('text', 'nickname', '你的名字', { maxlength: '24', value: last[1] }), code = input('text', 'off', '邀请码', { value: last[0], autocapitalize: 'characters' });
  gate(h('p', { class: 'lg-msg' }, '还差一个邀请码，问邀请你的朋友要。'),
    form([name, code], '进去', async () => { await join(code.value.trim(), name.value.trim()); localStorage.removeItem('cm-join'); enter(); }),
    h('div', { class: 'gate-links' }, link('换个账号', () => signOut())));
}
function showForgot(filled) {
  const email = input('email', 'username', '邮箱', { value: filled });
  gate(h('p', { class: 'lg-msg' }, '我们发一封邮件给你，点开里面的链接就能设新密码。'),
    form([email], '发邮件', async () => {
      await forgotPassword(email.value.trim());
      gate(h('p', { class: 'lg-msg' }, '发出去了。如果这个邮箱注册过，几分钟内会收到邮件；没看到就翻翻垃圾邮件。'), h('div', { class: 'gate-links' }, link('回到登录', () => showLogin(email.value))));
    }),
    h('div', { class: 'gate-links' }, link('回到登录', () => showLogin(email.value))));
}

export function modal(...kids) {
  const box = h('div', { class: 'lg', onclick: (e) => { if (e.target === box) box.remove(); } },
    h('div', { class: 'lg-card', role: 'dialog', 'aria-modal': 'true' }, h('button', { type: 'button', class: 'lg-x', onclick: () => box.remove(), 'aria-label': '关闭' }, '×'), ...kids));
  document.body.append(box);
  return box;
}
export function showSetPassword() {
  const a = input('password', 'new-password', '新密码（至少 8 位）'), b = input('password', 'new-password', '再输一遍');
  const box = modal(h('h3', {}, '设置新密码'), form([a, b], '保存', async () => {
    if (a.value.length < 8) throw new Error('at least 8 characters');
    if (a.value !== b.value) { toast('两次不一样'); return; }
    await setPassword(a.value); toast('密码设好了'); box.remove();
  }));
  a.focus();
}
