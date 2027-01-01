// The way in. index.html loads this first. Strangers log in or sign up (login.js); a member whose house is not built yet
// builds it (setup.js); everybody else goes straight into the house (main.js).
// Logging in is needed once per device; after that the browser remembers it.
import { T, t, langButton } from './i18n.js';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { showLogin, showSignUp, finishJoin, showSetPassword, invitedWith } from './login.js';
import { mountAccount } from './account.js';
import { isOn } from './features.js';
// (Somebody without an account who has a link to a house sees it like any visitor: guest.js.)

const asked = new URLSearchParams(location.search).has('setup');
function atGate(...card) {
  document.getElementById('loading').classList.add('done');
  document.body.classList.add('at-gate');
  if (!card.length) return;
  const corner = h('div', { class: 'gate-acct' });
  const who = h('div', { class: 'acct' });
  corner.append(langButton(), who);
  document.body.append(h('div', { class: 'gate' }, h('div', { class: 'gate-card' }, ...card), corner));
  if (content.account().loggedIn) mountAccount(who);
}

const toLogin = () => h('a', { class: 'pn-btn pn-btn--main', href: invitedWith ? `index.html?join&code=${encodeURIComponent(invitedWith)}` : 'index.html?login' }, invitedWith ? '开个账号' : '登录');

// What a scene is now, so the setup begins with the same: indoors or not, and what lies around.
async function asItIs(house, id) {
  const room = await content.loadRoom(id).catch(() => null);
  return { outside: Object.values({ ...house?.sides, ...room?.sides }).some((s) => s !== 'wall'), around: room?.around || house?.around };
}

await content.ready;
import('./clicks.js').then((m) => m.startClicks());
const a = content.account();
if (content.isMember() || content.isGuest()) {
  const scenes = await content.peekScenes().catch(() => null); // null: not readable now, main.js tries again
  const shut = !!scenes?.hidden.includes('home') && !content.isOwner(), listed = (id) => scenes.list.some((s) => s.id === id && !s.off);
  if (scenes && content.sceneId() && !listed(content.sceneId())) { content.useScene(''); history.replaceState(null, '', content.sceneUrl()); } // a link to a scene that is gone, or private
  if (shut && !content.sceneId() && !content.placesOf(scenes).length && scenes.list.length) { content.useScene(scenes.list[0].id); history.replaceState(null, '', content.sceneUrl(scenes.list[0].id)); }
  const nothing = shut && !content.sceneId() && !content.placesOf(scenes).length;
  const house = await content.peekHouse().catch(() => undefined); // not readable now: main.js tries again
  const empty = house !== undefined && !(shut && !content.sceneId()) && content.isUnbuilt(house);
  const adding = asked && new URLSearchParams(location.search).get('s') === 'new', mayBuild = content.isCloud() && content.canBeOwner();
  if (mayBuild && asked && !empty && (adding || content.sceneId())) { // one more scene, or an added one made again
    const id = content.sceneId();
    if (!scenes || (adding && content.sceneCount(scenes) >= content.maxRooms())) location.replace(content.sceneUrl());
    else {
      atGate();
      const from = adding && content.placesOf(scenes).find((p) => p !== 'home' && p === new URLSearchParams(location.search).get('from')); // takes the place of the garden …
      const scene = adding ? { id: 's' + Date.now().toString(36), isNew: true, ...(from ? { from, name: t('scene.' + from) } : {}) } : { id, name: scenes.list.find((s) => s.id === id)?.name || '场景' };
      (await import('./setup.js')).showSetup({ first: false, scene, scenes, now: from ? { outside: from === 'garden' } : adding ? {} : house?.page ? { page: true } : await asItIs(house, id) });
    }
  } else if (mayBuild && (empty || asked)) {
    atGate();
    (await import('./setup.js')).showSetup({ first: empty, now: empty ? {} : await asItIs(house, '') });
  } else if (nothing) {
    atGate(h('h1', {}, content.canBeOwner() ? '访客现在什么也看不到' : T`${content.ownerName()}的家今天不开门`), h('p', { class: 'lg-msg' }, content.canBeOwner() ? '你把所有场景都设成了私密。' : '主人把场景都设成了私密，过几天再来吧。'),
      h('div', { class: 'gate-form' }, content.isGuest() ? toLogin() : h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => { if (content.canBeOwner()) content.setOwner(true); location.href = 'index.html'; } }, content.canBeOwner() ? '回到主人模式' : '回我的家')));
  } else if (empty) {
    atGate(h('h1', {}, T`${content.ownerName()}的家还在搭`), h('p', { class: 'lg-msg' }, 'TA 已经注册了，小屋还没搭好。过几天再来串门吧。'),
      h('div', { class: 'gate-form' }, content.isGuest() ? toLogin() : h('a', { class: 'pn-btn pn-btn--main', href: 'index.html' }, '回我的家'),
        content.isGuest() || !isOn('nohouse') ? null : h('button', { type: 'button', class: 'pn-btn', onclick: async () => (await import('./gift.js')).showGive({ name: content.ownerName(), unbuilt: true }) }, '送礼物')));
  } else if (house?.page) await (await import('./page-scene.js')).showPage({ house, scenes });
  else await import('./main.js');
  if (a.online && a.loggedIn && content.cameFromEmailLink()) showSetPassword();
} else if (!a.online) {
  atGate(h('h1', {}, '现在连不上'), h('p', { class: 'lg-msg' }, '可能是网络的问题。'),
    h('div', { class: 'gate-form' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => location.reload() }, '再试一次')));
} else {
  atGate();
  if (a.loggedIn) { await finishJoin(); if (content.cameFromEmailLink()) showSetPassword(); }
  else {
    if (invitedWith && !new URLSearchParams(location.search).has('login')) showSignUp(); else showLogin();
    if (/error_code=otp_expired/.test(location.hash)) toast('这个链接用过或者过期了。直接登录试试；进不去就再发一封', 6000);
  }
}
