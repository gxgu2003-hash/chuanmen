// People without an account. Somebody with a link to a house may look around in what is open there (cloud.js: visit); writing
// anything needs an account, and an account needs an invite link. Also here: the links that members send around.
import { T } from './i18n.js';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal, invitedWith } from './login.js';

const go = (how) => { // to the login page, and afterwards back to where they were
  const back = new URL(location.href), u = new URL(location.href);
  back.searchParams.set('w', content.worldId()); back.searchParams.delete('code');
  sessionStorage.setItem('cm-back', back.pathname + back.search + back.hash);
  u.searchParams.set(how, ''); u.hash = '';
  location.href = u.pathname + u.search.replace(/=(?=&|$)/g, '');
};
const buttons = (later) => h('div', { class: 'gate-form' },
  invitedWith ? h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => go('join') }, '开个账号') : null,
  h('button', { type: 'button', class: 'pn-btn' + (invitedWith ? '' : ' pn-btn--main'), onclick: () => go('login') }, '登录'),
  h('button', { type: 'button', class: 'pn-link', onclick: later }, '先逛逛'));
export function askJoin(title = '登录以后就可以') {
  const box = modal(h('h3', {}, title), h('p', { class: 'lg-msg' }, invitedWith ? '逛不用账号。想评论、留便签，或者搭一间自己的小屋，就开一个。' : '逛不用账号。想评论、留便签，要先登录。还没有账号的话，请朋友发一个邀请链接给你。'), buttons(() => box.remove()));
}
export function mountGuest(corner, own) {
  corner.replaceChildren(h('button', { type: 'button', class: 'ac-btn ac-login', onclick: () => go('login') }, '登录'));
  if (invitedWith) { own.hidden = false; own.addEventListener('click', () => go('join')); }
}
export function welcomeGuest() {
  if (!invitedWith || sessionStorage.getItem('cm-welcomed')) return;
  sessionStorage.setItem('cm-welcomed', '1');
  const box = modal(h('h3', {}, T`${content.ownerName()}邀请你来做客`), h('p', { class: 'lg-msg' }, '随便逛，点房间里的东西就能看里面的内容。喜欢的话，也可以开个账号，搭一间自己的小屋。'), buttons(() => box.remove()));
}

/* ---------------- links to send around ---------------- */
async function send(url, title, done) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { return await navigator.share({ title, url }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast(done, 4500); } catch { prompt(T('复制这个链接'), url); }
}
export function sharePost(post, title) {
  if (content.closedPlace(post)) return toast('这条在私密的场景里，别人打不开。先在下面那一排把场景设成公开', 6000);
  return send(content.shareUrl(post), title || T`${content.ownerName()}的家`, '链接复制好了。谁点开都会直接看到这条，关掉还能在你家逛');
}
// The link to a scene brings my own invitation along while I have places left, so whoever opens it can also sign up. Asked for beforehand: a
// browser only copies or shares right after the tap.
let mine = null;
export const readyShare = () => content.invite().then((i) => { mine = i; }).catch((e) => console.warn('invite', e));
// place: the scene on show. The link opens right there.
export function shareScene(place, name) {
  if (!content.isOpen(place)) return toast(T`「${name}」是私密的，别人打不开。先把它设成公开，或者换到公开的场景再分享`, 6000);
  const url = new URL(content.shareUrl(null, place)), left = mine?.uses_left;
  if (left) url.searchParams.set('code', mine.code);
  const done = send(url.href, T`${content.ownerName()}的家`, left ? T`「${name}」的链接复制好了。不用账号就能逛，也能用它注册，还能注册 ${left} 位` : mine ? T`「${name}」的链接复制好了。能进来逛，邀请名额用完了，所以不能用它注册` : T`「${name}」的链接复制好了。没有账号的人也能进来逛`);
  readyShare(); // somebody may have signed up meanwhile
  return done;
}
