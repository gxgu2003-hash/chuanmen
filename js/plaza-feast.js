// Tables of the plaza, the one everybody shares and those that members bring along: things stand on them as at home, and what was made can be eaten.
// A thing on a table knows which one (piece.on, plaza-place.js) and goes along with it. Eating takes nothing away: there is always some left.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { forPlaza } from './plaza-pick.js';
import { dishes, TOYS } from './handy.js';
import { cleanGift, pictures } from './gift.js';

const own = (s, tag = 'span') => { const e = document.createElement(tag); e.textContent = s; return e; };
export const onTable = (t) => t.place === 'square' && !t.kind && !!(t.piece?.on || t.piece?.dish); // dish: from the first evening, for the shared table
// place: plaza-place.js · all(): what is in the plaza · hand: plaza-hand.js · where(): where I am
export function createFeast({ me, cards, all, place, hand, reload, where }) {
  const list = () => all().things.filter((t) => onTable(t) && !t.gone && !t.old), thingOf = (t) => cleanGift({ data: { ...t.piece, name: t.title || t.piece.name } })?.thing;
  const btn = (label, fn, main) => h('button', { type: 'button', class: 'pn-btn' + (main ? ' pn-btn--main' : ''), onclick: fn }, label), fullTable = () => toast('这张桌子放满了，换一张，或者先收走一样', 4000);
  const nearest = () => { const p = where(), far = (it) => Math.hypot(it.group.position.x - (p?.x ?? 0), it.group.position.z - (p?.z ?? 7)); return [...place.items.values()].filter((it) => place.holds(it) && (it.id === 'feast' || place.spotOn(it.id, 0.2))).sort((a, b) => far(a) - far(b))[0]?.id || 'feast'; };
  // Put a thing on a table. t: one of mine that is in the plaza already
  async function serve(thing, table = 'feast', { then = () => {}, t = null } = {}) {
    const piece = forPlaza({ ...thing, kind: thing.kind || 'own', cat: thing.cat || 'top' }); if (!piece) return toast('这件东西太复杂了，换一件', 4000);
    const size = place.sizeOf(place.shape(piece).g), wide = Math.max(size.x, size.z, 0.02), k = Math.min(1, 0.5 / wide, 0.6 / Math.max(size.y, 0.02)); if (k < 1) for (const a of ['sx', 'sy', 'sz']) piece[a] = Math.round((piece[a] || 1) * k * 1000) / 1000; // a big thing becomes small enough for the table
    const at = place.spotOn(table, (wide * k) / 2); if (!at) return fullTable();
    const r = Math.round((Math.random() - 0.5) * 60) / 100, turn = place.items.get(table).group.rotation.y + r;
    try { await content.plaza('put', { t: { ...(t ? { id: t.id } : {}), place: 'square', x: at[0], z: at[1], r: Math.atan2(Math.sin(turn), Math.cos(turn)), piece: { ...piece, on: { id: table, x: at[2], z: at[3], r } }, title: t ? t.title : String(thing.name || '').slice(0, 24), text: t?.text || '', link: t?.link || '' } }); }
    catch (e) { if (/full/.test(e.message)) return toast('你在广场放满了。拿走一样，就能放新的。', 4500); throw e; }
    await reload(); then(); cards.shut(); toast('放到桌上了，大家都能来吃', 3500);
  }
  const held = (table) => serve(hand.holding(), table, { then: hand.empty }), serveHeld = cards.doing({ disabled: false }, async () => { if (hand.holding()) await held(nearest()); });
  let lib = null; // what I made and keep in my library
  function open(table = 'feast') {
    const it = hand.holding(), pics = pictures(), ready = dishes().map((d) => ({ ...d, name: T(d.name) })), mine = h('div', {});
    const grid = (p, things) => h('div', { class: 'gf-things' }, things.map((d) => h('button', { type: 'button', class: 'gf-thing', 'data-tap': '选一样放到桌上', onclick: (e) => cards.doing(e.currentTarget, () => serve(d, table))() }, h('img', { src: p.of(d.model), alt: '' }), own(d.name))));
    cards.open('放到桌上', h('p', { class: 'pz-note' }, '你做的、库里的都能放。谁都能来吃，吃不完。'), h('div', { class: 'pz-do' }, it ? btn(T`把手上的「${it.name}」放上来`, (e) => cards.doing(e.currentTarget, () => held(table))(), true) : null, btn('现做一样', () => { cards.shut(); hand.make(); }, !it)), mine, h('p', { class: 'pz-label ph-gap' }, '现成的'), grid(pics, ready)); pics.stop();
    lib ||= content.plazaThings().then((d) => d.library.filter((x) => !x.gone && x.cat === 'top' && Array.isArray(x.piece?.model?.parts)).reverse().slice(0, 30).map((x) => ({ name: x.name, model: x.piece.model })));
    lib.then((mineAll) => { if (!mine.isConnected || !mineAll.length) return; const p = pictures(); try { mine.append(h('p', { class: 'pz-label ph-gap' }, '我的库里的'), grid(p, mineAll)); } finally { p.stop(); } }).catch((e) => console.warn('library', e)).finally(() => { lib = null; });
  }
  // What the card of a thing offers besides the usual (plaza-cards.js: thing)
  function offers(t) {
    const it = place.items.get(t.id), out = [], thing = onTable(t) && t.piece?.kind === 'own' && !TOYS.has(t.piece.name) ? thingOf(t) : null;
    if (thing) out.push(btn('吃一口', () => { cards.shut(); hand.eat(thing); }, true), btn('拿一份', () => { cards.shut(); hand.take(thing); }));
    if (it && !t.kind && place.holds(it) && place.spotOn(it.id, 0.05)) out.push(btn('放东西上去', () => open(t.id), true));
    return out;
  }
  // From the first evening: dishes without a table stand on the shared one
  function settle(things) { for (const t of things) if (t.piece?.dish && !t.piece.on) { const i = things.filter((x) => x.piece?.dish && !x.piece.on).indexOf(t) % 14; t.piece = { ...t.piece, on: { id: 'feast', x: (Math.floor(i / 2) - 3) * 0.44, z: i % 2 ? 0.27 : -0.27, r: 0 }, was: true }; } }
  return { open, list, offers, settle, serveHeld };
}
