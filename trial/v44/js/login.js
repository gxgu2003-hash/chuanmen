// Logging in, signing up, confirming the email, joining with an invite code, choosing a password.
import { T } from './i18n.js';
import { h, toast } from './dom.js';
import { signIn, signUp, join, forgotPassword, setPassword, resendMail, pendingJoin, account, hostHouse } from './content.js';
import { mountAccount } from './account.js';

const SAY = [
  [/bad code/, '邀请码不对，或者已经用完了'], [/invalid login/i, '邮箱或密码不对'], [/already registered/i, '这个邮箱注册过了，直接登录就行'],
  [/at least \d+ char|weak/i, '密码太短或太简单，至少 8 位'], [/different from the old/i, '新密码和旧的一样'], [/not the same/, '两次输入的密码不一样'],
  [/rate|seconds|limit/i, '试得太频繁了，过一会儿再来'], [/valid.*email|email.*invalid/i, '邮箱好像写错了'], [/fetch|network/i, '网络连不上，等一下再试'],
];
const say = (e) => (SAY.find(([re]) => re.test(e?.message || '')) || [, T('没成功：') + (e?.message || e)])[1];
const unconfirmed = (e) => /confirm email|not confirmed/i.test(e?.message || '');

/* ---------------- parts of a form ---------------- */
// An input that knows its own label; form() draws the two together.
export function field(label, type, autocomplete, more = {}) {
  const el = h('input', { class: 'pn-input', type, autocomplete, 'aria-label': label, ...(type === 'email' ? { inputmode: 'email', autocapitalize: 'none', spellcheck: 'false' } : {}), ...more });
  el.label = label;
  return el;
}
function labelled(el) {
  if (el.type !== 'password') return h('label', { class: 'fd' }, h('span', {}, el.label), el);
  const eye = h('button', { type: 'button', class: 'fd-eye', 'aria-label': T('显示密码'), onclick: () => { const on = el.type === 'password'; el.type = on ? 'text' : 'password'; eye.textContent = on ? T('隐藏') : T('显示'); eye.setAttribute('aria-label', on ? T('隐藏密码') : T('显示密码')); el.focus(); } }, T('显示'));
  return h('div', { class: 'fd' }, h('span', {}, el.label), h('div', { class: 'fd-pw' }, el, eye));
}
// A real <form>, so password managers offer to save and fill.
export function form(fields, label, run, under = null) {
  const go = h('button', { type: 'submit', class: 'pn-btn pn-btn--main' }, label), note = h('p', { class: 'lg-err', role: 'alert', hidden: true });
  const tell = (text) => { note.textContent = T(text); note.hidden = !text; };
  const el = h('form', { class: 'gate-form', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (go.disabled) return;
    const empty = fields.find((f) => !f.value.trim());
    if (empty) { empty.focus(); return tell(T('还没填') + empty.label); }
    tell(''); go.disabled = true; go.textContent = T('稍等……');
    try { await run(); } catch (err) { tell(say(err)); }
    go.disabled = false; go.textContent = T(label);
  } }, ...fields.map(labelled), note, go, under);
  el.tell = tell;
  return el;
}
function gate(title, ...kids) {
  document.querySelector('.gate')?.remove();
  const box = h('div', { class: 'gate' }, h('div', { class: 'gate-card' }, h('div', { class: 'gate-brand' }, h('i', { class: 'nb-roof', 'aria-hidden': 'true' }), '串门'), title ? h('h1', {}, title) : null, ...kids));
  if (account().loggedIn) { const corner = h('div', { class: 'acct gate-acct' }); mountAccount(corner); box.append(corner); }
  document.body.append(box);
}
const link = (text, fn) => h('button', { type: 'button', class: 'pn-link', onclick: fn }, text);
const msg = (...text) => h('p', { class: 'lg-msg' }, ...text);
// Back to the house they were looking at when they decided to log in (guest.js).
const wasAt = () => { const at = sessionStorage.getItem('cm-back'); sessionStorage.removeItem('cm-back'); return at?.startsWith(location.pathname.replace(/[^/]*$/, '')) && !at.startsWith('//') ? at : ''; };
// They came with the link of an event (plaza-event.js); the mail may have opened another tab, so this is kept for a day.
const toEvent = () => { let e = null; try { e = JSON.parse(localStorage.getItem('cm-event')); } catch { /* none */ } localStorage.removeItem('cm-event'); return Array.isArray(e) && Date.now() - e[1] < 864e5 ? 'plaza.html?e=' + encodeURIComponent(e[0]) : ''; };
const enter = () => { const event = toEvent(); location.href = wasAt() || event || location.pathname; };
// Just joined: first to the friend who invited them; their own house waits (main.js: nav-own).
const arrive = () => { localStorage.removeItem('cm-join'); const host = hostHouse(), event = toEvent(); if (host && !event) sessionStorage.setItem('cm-guest', '1'); location.href = wasAt() || event || location.pathname + (host ? `?w=${host}` : ''); };
const tabs = (on, email) => h('div', { class: 'gate-tabs', role: 'tablist' }, [['登录', showLogin], ['注册', showSignUp]].map(([t, fn]) =>
  h('button', { type: 'button', role: 'tab', 'aria-selected': String(t === on), class: t === on ? 'on' : '', onclick: () => { if (t !== on) fn(email.value); } }, t)));
const remember = (code, name) => { try { localStorage.setItem('cm-join', JSON.stringify([code, name])); } catch { /* only a convenience */ } };
const remembered = () => { try { const [code, name] = JSON.parse(localStorage.getItem('cm-join')); return { code, name }; } catch { return null; } };
export const invitedWith = new URLSearchParams(location.search).get('code')?.trim().slice(0, 24) || ''; // from an invite link

/* ---------------- screens ---------------- */
export function showLogin(filled = '') {
  const email = field('邮箱', 'email', 'username', { value: filled }), pw = field('密码', 'password', 'current-password');
  gate('', msg('朋友们的 3D 小屋，互相串门。'), tabs('登录', email),
    form([email, pw], '登录', async () => {
      try { await signIn(email.value.trim(), pw.value); } catch (e) { if (unconfirmed(e)) return showCheckMail(email.value.trim(), pw.value); throw e; }
      enter();
    }, h('div', { class: 'gate-links' }, link('忘了密码？', () => showForgot(email.value)))));
  (filled ? pw : email).focus();
}
export function showSignUp(filled = '') {
  const name = field('怎么称呼你', 'text', 'nickname', { maxlength: '24', placeholder: '朋友们会看到' }), email = field('邮箱', 'email', 'username', { value: filled });
  const pw = field('密码', 'password', 'new-password', { placeholder: '至少 8 位' });
  const code = field('邀请码', 'text', 'off', { autocapitalize: 'characters', value: invitedWith, placeholder: '问邀请你的朋友要' });
  gate('', msg(invitedWith ? '朋友邀请你来串门。注册好就能进去，也会有一间你自己的小屋。' : '注册后，搭一间你自己的小屋。'), tabs('注册', email),
    form(invitedWith ? [name, email, pw] : [name, email, pw, code], '注册', async () => {
      if (pw.value.length < 8) throw new Error('at least 8 characters');
      const who = { name: name.value.trim(), code: code.value.trim() };
      remember(who.code, who.name);
      try { await signUp(email.value.trim(), pw.value, who); } catch (e) { if (unconfirmed(e)) return showCheckMail(email.value.trim(), pw.value); throw e; }
      await finishJoin();
    }, h('p', { class: 'gate-small' }, '为了改进，我们会记下你哪天来过、去过谁家、用了多少 AI、点了界面上哪些按钮。不记录你看了什么、写了什么。')));
  name.focus();
}
// The account exists; the address still has to be confirmed. Coming back to this page after tapping the link is enough.
function showCheckMail(email, password) {
  let busy = false;
  const again = h('button', { type: 'button', class: 'pn-btn', onclick: async () => {
    again.disabled = true;
    try { await resendMail(email); toast('又发了一封'); count(60); } catch (e) { toast(say(e), 4000); again.disabled = false; }
  } }, '重新发送');
  function count(s) { again.disabled = s > 0; again.textContent = s > 0 ? T`重新发送（${s} 秒）` : T('重新发送'); if (s > 0 && again.isConnected !== false) setTimeout(count, 1000, s - 1); }
  async function tryIn(quiet) {
    if (busy) return;
    busy = true;
    try { await signIn(email, password); stop(); await finishJoin(); } catch (e) { if (!quiet) toast(unconfirmed(e) ? '还没确认。先点一下邮件里的链接' : say(e), 4000); }
    setTimeout(() => { busy = false; }, quiet ? 4000 : 0);
  }
  const back = () => { if (!document.hidden) tryIn(true); }, stop = () => document.removeEventListener('visibilitychange', back);
  document.addEventListener('visibilitychange', back);
  gate('去邮箱确认一下', msg('我们给 ', h('b', {}, email), ' 发了一封邮件。点开里面的链接，再回到这里就能进去。'),
    h('div', { class: 'gate-form' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => tryIn(false) }, '我点过链接了'), again),
    h('p', { class: 'gate-small' }, '几分钟没收到，看看垃圾邮件。'),
    h('div', { class: 'gate-links' }, link('邮箱写错了，重新注册', () => { stop(); showSignUp(email); }), link('去登录', () => { stop(); showLogin(email); })));
  count(60);
}
// Logged in, but no invite code used yet: use the one given when signing up, or ask for it.
export async function finishJoin() {
  const p = remembered() || pendingJoin();
  if (!p?.code || !p.name) return showJoin(p);
  try { await join(p.code, p.name); arrive(); } catch (e) { showJoin(p, say(e)); }
}
function showJoin(p, problem = '') {
  const name = field('怎么称呼你', 'text', 'nickname', { maxlength: '24', value: p?.name || '', placeholder: '朋友们会看到' });
  const code = field('邀请码', 'text', 'off', { value: invitedWith || p?.code || '', autocapitalize: 'characters', placeholder: '问邀请你的朋友要' });
  const f = form([name, code], '进去', async () => { await join(code.value.trim(), name.value.trim()); arrive(); });
  gate('还差一个邀请码', msg('账号已经建好了。填上邀请码就能进去。'), f);
  if (problem) f.tell(problem);
  (name.value ? code : name).focus();
}
function showForgot(filled) {
  const email = field('邮箱', 'email', 'username', { value: filled }), back = () => h('div', { class: 'gate-links' }, link('回到登录', () => showLogin(email.value)));
  gate('忘了密码', msg('填注册用的邮箱，我们发一个链接给你设新密码。'),
    form([email], '发送链接', async () => {
      await forgotPassword(email.value.trim());
      gate('邮件发出去了', msg('如果 ', h('b', {}, email.value.trim()), ' 注册过，几分钟内会收到邮件。没看到就翻翻垃圾邮件。'), back());
    }), back());
  email.focus();
}

export function modal(...kids) {
  const box = h('div', { class: 'lg', onclick: (e) => { if (e.target === box) box.remove(); } },
    h('div', { class: 'lg-card', role: 'dialog', 'aria-modal': 'true' }, h('button', { type: 'button', class: 'lg-x', onclick: () => box.remove(), 'aria-label': '关闭' }, '×'), ...kids));
  document.body.append(box);
  return box;
}
export function showSetPassword() {
  const a = field('新密码', 'password', 'new-password', { placeholder: '至少 8 位' }), b = field('再输一遍', 'password', 'new-password');
  const box = modal(h('h3', {}, '设置新密码'), form([a, b], '保存', async () => {
    if (a.value.length < 8) throw new Error('at least 8 characters');
    if (a.value !== b.value) throw new Error('not the same');
    await setPassword(a.value); toast('密码设好了'); box.remove();
  }));
  a.focus();
}
