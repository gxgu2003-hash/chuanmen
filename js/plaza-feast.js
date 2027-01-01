// 一起吃: a long table in the plaza. Everybody puts on it what they made, and everybody may eat from it; a dish never runs out and is cleared away after a day.
// A dish is a thing of the plaza whose piece says dish (plaza-place.js draws it on the table), so it counts among what one may put up.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { forPlaza } from './plaza-pick.js';
import { dishes } from './handy.js';
import { cleanGift, pictures } from './gift.js';

const DAY = 864e5, own = (s, tag = 'span') => { const e = document.createElement(tag); e.textContent = s; return e; };
export const isDish = (t) => t.place === 'square' && !!t.piece?.dish;
export const freshDish = (t) => isDish(t) && !t.gone && !t.old && Date.now() - Date.parse(t.at) < DAY;
// all(): what is in the plaza · slots: where a dish can stand on the table · hand: plaza-hand.js
export function createFeast({ me, cards, all, slots, hand, reload, name }) {
  const list = () => all().things.filter(freshDish), thingOf = (t) => cleanGift({ data: { ...t.piece, name: t.title || t.piece.name } })?.thing;
  const btn = (label, fn, main) => h('button', { type: 'button', class: 'pn-btn' + (main ? ' pn-btn--main' : ''), onclick: fn }, label);
  const serve = async (thing, then = () => {}) => {
    const at = slots.find(([x, z]) => !list().some((t) => Math.hypot(t.x - x, t.z - z) < 0.2)); if (!at) return toast('桌上放满了，先吃一点', 4000);
    const piece = forPlaza({ ...thing, kind: 'own', cat: 'top' }); if (!piece) return toast('这件东西太复杂了，换一件', 4000);
    try { await content.plaza('put', { t: { place: 'square', x: at[0], z: at[1], r: at[2], piece: { ...piece, dish: true }, title: String(thing.name).slice(0, 24) } }); }
    catch (e) { if (/full/.test(e.message)) return toast('你在广场放满了。拿走一样，就能放新的。', 4500); throw e; }
    await reload(); then(); cards.shut(); toast('上桌了，大家都能来吃', 3500);
  };
  function open() {
    const held = hand.holding(), pics = pictures(), ready = dishes().map((d) => ({ ...d, name: T(d.name) })); let grid;
    try { grid = h('div', { class: 'gf-things' }, ready.map((d) => h('button', { type: 'button', class: 'gf-thing', 'data-tap': '选一道菜', onclick: (e) => cards.doing(e.currentTarget, () => serve(d))() }, h('img', { src: pics.of(d.model), alt: '' }), own(d.name)))); } finally { pics.stop(); }
    cards.open('一起吃', h('p', { class: 'pz-note' }, '把你做的放上来，谁都能吃，吃不完。放一天会自己收走。'), h('div', { class: 'pz-do' }, held ? btn(T`把手上的「${held.name}」放上来`, (e) => cards.doing(e.currentTarget, () => serve(held, hand.empty))(), true) : null, btn('现做一道', () => { cards.shut(); hand.make(); }, !held)), h('p', { class: 'pz-label ph-gap' }, '或者放一道现成的'), grid);
  }
  function see(id) {
    const t = list().find((x) => x.id === id), thing = t && thingOf(t); if (!t) return open(); if (!thing) return;
    cards.open(own(thing.name, 'h3'), cards.by(t.by), h('div', { class: 'pz-do' }, btn('吃一口', () => { cards.shut(); hand.eat(thing); }, true), btn('拿一份', () => { cards.shut(); hand.take(thing); }), btn('我也放一道', open), t.by === me ? h('button', { type: 'button', class: 'pn-link', onclick: () => cards.gone(t, cards.shut) }, '收走') : null));
  }
  // What I put there more than a day ago: away with it, so that it does not count any longer
  async function clear() { for (const t of all().things.filter((x) => isDish(x) && x.by === me && !x.gone && Date.now() - Date.parse(x.at) > DAY)) try { await content.plaza('gone', { i: t.id, away: true }); } catch (e) { console.warn('dish', e); } }
  clear();
  return { open, see, list };
}
