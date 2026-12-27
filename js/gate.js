// The way in. index.html loads this first: members go straight into the house (main.js); everybody else logs in here.
// Logging in is needed once per device; after that the browser remembers it.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { showLogin, showJoin, showSetPassword } from './login.js';

await content.ready;
const a = content.account();
if (content.isMember()) {
  await import('./main.js');
  if (a.online && a.loggedIn && content.cameFromEmailLink()) showSetPassword();
} else {
  document.getElementById('loading').classList.add('done');
  document.body.classList.add('at-gate');
  if (!a.online) {
    document.body.append(h('div', { class: 'gate' }, h('div', { class: 'gate-card' }, h('h1', {}, '串门'), h('p', { class: 'lg-msg' }, '现在连不上，可能是网络的问题。'),
      h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => location.reload() }, '再试一次'))));
  } else if (a.loggedIn) { showJoin(); if (content.cameFromEmailLink()) showSetPassword(); }
  else {
    showLogin();
    if (/error_code=otp_expired/.test(location.hash)) toast('这个邮件链接过期了，再发一封吧', 5000);
  }
}
