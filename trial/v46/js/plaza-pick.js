// 放东西 on the plaza: everything one can put there, by where it comes from. Whatever is chosen, a copy of it goes up; the first one stays where it is.
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import * as content from './content.js';
import { isOn } from './features.js';
import { KINDS } from './furniture.js';
import { PLACEABLE } from './plaza-place.js';
import { ornaments } from './ornaments.js';
import { handy } from './handy.js';
import { pictures } from './gift.js';

const FORM = ['sx', 'sy', 'sz'], STEP = 24;
// A piece of a room, of a house or of the library → as the plaza keeps it (plaza-place.js: shape), or null if it cannot stand there
export function forPlaza(e) {
  if (!e || e.photo) return null;
  const name = String(e.name || '物品'), form = Object.fromEntries(FORM.filter((k) => Number.isFinite(e[k]) && e[k] !== 1).map((k) => [k, e[k]])), m = e.redo?.parts ? e.redo : e.model;
  let out = null;
  if (Array.isArray(m?.parts) && m.parts.length) { const fx = Array.isArray(e.fx) ? e.fx : m.fx || e.model?.fx; out = { kind: 'own', name, cat: e.cat, model: { mats: (m.mats || []).map(({ t, rep, ...x }) => x), parts: m.parts, ...(fx?.length ? { fx } : {}) }, ...form }; }
  else if (PLACEABLE.includes(e.kind)) out = { kind: e.kind, style: e.style || KINDS[e.kind].styles[0][0], name, ...(e.params ? { params: e.params } : {}), ...(e.fx?.length ? { fx: e.fx } : {}), ...form };
  return out && new TextEncoder().encode(JSON.stringify(out)).length < 100000 ? out : null;
}
const once = (list) => { const met = new Set(); return list.filter((p) => { const k = p && JSON.stringify(p); return k && !met.has(k) && met.add(k); }); };
// rows: what content.js (plazaThings) read → what stands in my rooms
export function atHome({ rooms, houses }) {
  const out = [];
  for (const { id, data } of rooms) if (/^room(:[a-z0-9]{4,16})?$/.test(id)) {
    for (const part of [data, data?.garden, data?.studio, data?.office]) for (const a of part?.added || []) if (a && !a.gone && !a.away) out.push(forPlaza(a));
    const house = houses.find((x) => x.id === id.replace('room', 'house'))?.data;
    for (const i of house?.items || []) {
      const e = data?.items?.[i.id] || {}; if (e.off || e.gone || e.away) continue;
      const mats = [], met = new Map(), use = (n) => { if (!met.has(n)) met.set(n, mats.push({ ...house.mats?.[n] }) - 1); return met.get(n); };
      const model = Array.isArray(i.parts) && i.parts.length ? { mats, parts: i.parts.slice(0, 200).map((p) => ({ ...p, m: Array.isArray(p.m) ? p.m.map(use) : use(p.m) })) } : null;
      out.push(forPlaza({ kind: i.kind, style: e.style || i.style, params: i.params, name: e.name || i.name, cat: i.cat, model, redo: e.redo, fx: e.fx, sx: e.sx, sy: e.sy, sz: e.sz }));
    }
  }
  return once(out);
}
// → the chooser · shape(piece) → { g } · pick(piece, it is from my library)
// hands: to carry instead of putting it up, so only what has shapes of its own
export function createPicker({ shape, pick, own, hands = false }) {
  const pics = pictures(), made = new Map(), tabs = h('div', { class: 'pz-tabs', role: 'group' }), body = h('div', {}), box = h('div', { class: 'pz-form' }, h('p', { class: 'pz-note' }, hands ? '拿在手上的是复制的一份，原来的那件还在原处。' : '选中的会复制一份摆到广场，原来的那件还在原处。'), tabs, body);
  const draw = (p) => { const k = JSON.stringify(p); if (!made.has(k)) try { made.set(k, pics.draw(shape(p).g)); } catch (e) { console.warn(e); made.set(k, ''); } return made.get(k); };
  const cardOf = (p) => h('button', { type: 'button', class: 'gf-thing', 'data-tap': '选一样放到广场', onclick: () => pick(p, tab === 'lib') }, h('img', { src: draw(p), alt: '' }), own(p.kind === 'board' ? T('留言板') : p.name));
  let mine = null, tab = hands ? 'hand' : 'deco', asked = null;
  const load = () => (asked ||= content.plazaThings().then((d) => { mine = { home: atHome(d), lib: once(d.library.filter((x) => !x.gone && !['inner', 'door', 'window', 'area', 'loft', 'pet'].includes(x.cat)).map((x) => forPlaza({ ...x.piece, cat: x.cat, name: x.name }))) }; }, (e) => { console.warn('plaza things', e); asked = null; toast('没读出来，再试一次', 4000); throw e; }));
  const TABS = [...(hands ? [['hand', '现成的']] : []), ['deco', '摆件'], ['home', '家里的'], ...(isOn('library') ? [['lib', '我的库']] : []), ...(hands ? [] : [['kinds', '现成的家具']])];
  const ready = { hand: () => handy().map((o) => forPlaza({ ...o, name: T(o.name) })), deco: () => [{ kind: 'board' }, ...(isOn('deco') ? ornaments().map((o) => forPlaza({ ...o, name: T(o.name) })) : [])], kinds: () => PLACEABLE.flatMap((k) => KINDS[k].styles.map(([style, name]) => ({ kind: k, style, name: T(name) }))) };
  const EMPTY = { home: '家里还没有能摆出来的东西。先在家里点「编辑房间」加一件，这里就能选到它。', lib: '库里还没有东西。在家里点「编辑房间」，选一件东西收进库，这里就能选到它。' };
  function fill(list) {
    const grid = h('div', { class: 'gf-things' }), more = h('button', { type: 'button', class: 'pn-btn', onclick: () => next() }, '再看更多'); let n = 0;
    const next = () => { grid.append(...list.slice(n, n + STEP).map(cardOf)); n += STEP; more.hidden = n >= list.length; }; next(); body.replaceChildren(grid, more);
  }
  async function paint() {
    const now = tab; tabs.replaceChildren(...TABS.map(([id, name]) => h('button', { type: 'button', class: id === tab ? 'on' : '', 'aria-pressed': String(id === tab), onclick: () => { tab = id; paint(); } }, name)));
    if (!ready[now] && !mine) { body.replaceChildren(h('p', { class: 'pz-note' }, '正在打开…')); try { await load(); } catch { if (tab === now) body.replaceChildren(h('button', { type: 'button', class: 'pn-btn', onclick: paint }, '再试一次')); return; } if (tab !== now) return; }
    const list = (ready[now]?.() || mine[now]).filter((p) => p && (!hands || p.kind === 'own')); if (list.length) fill(list); else body.replaceChildren(h('p', { class: 'pz-note' }, EMPTY[now]));
  }
  paint(); return { box, stop: () => pics.stop() };
}
