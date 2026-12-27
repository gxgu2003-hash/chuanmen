// The way in. index.html loads this first. Strangers log in or sign up (login.js); a member whose house is not built yet
// builds it (setup.js); everybody else goes straight into the house (main.js).
// Logging in is needed once per device; after that the browser remembers it.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { showLogin, showSignUp, finishJoin, showSetPassword, invitedWith } from './login.js';
import { mountAccount } from './account.js';

const asked = new URLSearchParams(location.search).has('setup');
function atGate(...card) {
  document.getElementById('loading').classList.add('done');
  document.body.classList.add('at-gate');
  if (!card.length) return;
  const corner = h('div', { class: 'acct gate-acct' });
  document.body.append(h('div', { class: 'gate' }, h('div', { class: 'gate-card' }, ...card), corner));
  if (content.account().loggedIn) mountAccount(corner);
}

await content.ready;
const a = content.account();
if (content.isMember()) {
  const house = await content.peekHouse().catch(() => undefined); // not readable now: main.js tries again
  const empty = house !== undefined && content.isUnbuilt(house);
  if (content.isCloud() && content.canBeOwner() && !a.me.admin && (empty || asked)) {
    atGate();
    (await import('./setup.js')).showSetup({ first: empty });
  } else if (empty) {
    atGate(h('h1', {}, `${content.ownerName()}的家还在搭`), h('p', { class: 'lg-msg' }, '过几天再来串门吧。'),
      h('div', { class: 'gate-form' }, h('a', { class: 'pn-btn pn-btn--main', href: 'index.html' }, '回我的家')));
  } else await import('./main.js');
  if (a.online && a.loggedIn && content.cameFromEmailLink()) showSetPassword();
} else if (!a.online) {
  atGate(h('h1', {}, '现在连不上'), h('p', { class: 'lg-msg' }, '可能是网络的问题。'),
    h('div', { class: 'gate-form' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => location.reload() }, '再试一次')));
} else {
  atGate();
  if (a.loggedIn) { await finishJoin(); if (content.cameFromEmailLink()) showSetPassword(); }
  else {
    if (invitedWith) showSignUp(); else showLogin();
    if (/error_code=otp_expired/.test(location.hash)) toast('这个链接用过或者过期了。直接登录试试；进不去就再发一封', 6000);
  }
}
