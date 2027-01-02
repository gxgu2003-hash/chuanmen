// 搭一间是什么样: a small picture that plays by itself, without sound, for somebody who has no house yet (setup.js, and the card in a friend's house below).
// Two rooms in turn, one from a photo, one from a sentence. The pictures in assets/demo were taken in our own 3D; the words are laid over them, so they can be translated.
import { h } from './dom.js';
import { T } from './i18n.js';

const SRC = new URL('../assets/demo/', import.meta.url), pic = (n) => new URL(n + '.webp', SRC).href;
const WISH = '海边的小书房，一整面墙的书';
const PARTS = [{ room: 'bedroom', say: '拍一张你的房间' }, { room: 'study', say: '或者说一句话', wish: WISH }];

// → an element; it stops for good once it is taken off the page
export function demo() {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frames = h('div', { class: 'dm-room' }), photo = h('img', { class: 'dm-photo', src: pic('photo'), alt: '' }), wish = h('p', { class: 'dm-wish' }), line = h('p', { class: 'dm-say' });
  const box = h('div', { class: 'dm', role: 'img', 'aria-label': '演示：传一张照片，或者写一句话，AI 就搭出一间小屋' }, frames, photo, wish, line);
  const imgs = Object.fromEntries(PARTS.map(({ room }) => [room, [...Array(8)].map((_, i) => h('img', { src: pic(room + i), alt: '' }))]));
  frames.append(...Object.values(imgs).flat());
  const show = (room, n) => { for (const [k, l] of Object.entries(imgs)) l.forEach((x, i) => x.classList.toggle('on', k === room && i <= n)); }; // one over the other, so nothing shines through
  const say = (text) => { line.textContent = T(text); };
  if (still) { show('bedroom', 7); box.classList.add('dm-build', 'dm-has-photo'); say('传一张照片，AI 搭成小屋'); return box; }
  let seen = false; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const pause = async (ms) => { await wait(ms); while (document.hidden && box.isConnected) await wait(500); if (box.isConnected) seen = true; else if (seen) throw new Error('gone'); };
  (async () => {
    await Promise.all([photo, ...imgs.bedroom].map((x) => x.decode?.().catch(() => {})));
    for (let k = 0; ; k = (k + 1) % PARTS.length) {
      const p = PARTS[k], text = p.wish && T(p.wish);
      box.className = 'dm dm-ask ' + (p.wish ? 'dm-has-wish' : 'dm-has-photo'); show('', -1); wish.textContent = ''; say(p.say);
      if (text) { const step = Math.max(1, Math.round(text.length / 13)); for (let i = 0; i < text.length; i += step) { wish.textContent = text.slice(0, i + step); await pause(95); } await pause(900); } else await pause(2100);
      box.classList.replace('dm-ask', 'dm-build'); say('AI 照着搭');
      for (let i = 0; i < 5; i++) { show(p.room, i); await pause(i ? 620 : 800); }
      say('搭好了，住进去'); for (let i = 5; i < 8; i++) { show(p.room, i); await pause(560); }
      await pause(2200);
    }
  })().catch(() => {});
  return box;
}

// In a friend's house, for somebody who has none yet: a card that stays until it is answered. go(): to their own.
export function inviteToBuild(go) {
  const card = h('div', { class: 'dm-card', role: 'dialog', 'aria-label': '你也来一间？' }, demo(), h('h3', {}, '你也来一间？'), h('p', {}, '传张照片，或者说一句话，AI 一两分钟就搭好。'),
    h('div', { class: 'dm-do' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: go }, '搭我的小屋'), h('button', { type: 'button', class: 'pn-btn', onclick: () => card.remove() }, '再逛逛')));
  document.body.append(card); return card;
}
