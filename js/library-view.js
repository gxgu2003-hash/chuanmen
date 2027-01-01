// 我的库 in 编辑房间: what lies in it, what stands in the other rooms, and how a piece goes in or comes out (the rules: library.js).
// Nothing is moved before 保存: until then the steps wait in the draft (draft.lib.ops), so 撤销 takes them back like everything else.
// Names and categories belong to the library alone and are kept at once.
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { WEEK } from './content.js';
import { leftText } from './bin.js';
import { drawPiece } from './room.js';
import { SOFT, HARD, MAX_CATS, isHard, groupOf, storing, withRiders, allOf, takeOut, objectIn, libObject, canStore } from './library.js';

const own = (s) => { const e = document.createElement('span'); e.textContent = s; return e; };
// store: { load(), change(fn), written(), places(): [{ id, name }], room(id) → { place, area, room, layout, house }, here(): the place on show }
// ed: what the editor lends (room-editor.js: libraryKit)
export function createLibraryView(store, ed) {
  let lib = null, written = {}, asked = null, side = 'soft', group = 'all', opened = '', other = '', naming = false, rooms = new Map();
  const { btn, chips, card, newId } = ed;
  const ops = () => ed.draft().lib?.ops || [], push = (list) => { const d = ed.draft(); d.lib = { ops: [...ops(), ...list] }; };
  const read = () => (asked ||= Promise.all([store.load(), store.written()]).then(([l, w]) => { lib = l; written = w; ed.paint(); }, (e) => { console.warn('library', e); asked = null; toast('没读出来，再试一次', 4000); }));
  const keep = async (fn) => { try { lib = await store.change(fn); } catch (e) { console.warn(e); toast('没存上，再试一次', 4000); } ed.paint(); };
  // as it will be once this room is saved
  const items = () => { const out = new Set(ops().filter((o) => o.out).map((o) => o.out)); return [...(lib?.items || []), ...ops().filter((o) => o.in).map((o) => ({ ...o.in, fresh: true, count: o.was ? written[o.was] : 0 }))].filter((x) => !out.has(x.id)); };
  const countOf = (x) => (x.fresh ? x.count : written[libObject(x.id)]) || 0;
  const atHere = () => { const a = ed.area(); return { place: a.id === 'home' ? store.here() : a.id, area: a.id, room: ed.room(), layout: ed.draft(), house: a.id === 'home' ? ed.house() : null }; };
  const FIXED = ['home', 'garden', 'studio', 'office'], sameRow = (id) => FIXED.includes(id) && FIXED.includes(store.here());
  const nameOf = (x) => T(x.name), names = () => [...SOFT, ...HARD].reduce((o, [k, n]) => ({ ...o, [k]: lib?.names[k] || n }), {});

  /* ---- into it ---- */
  function put(list, quiet = false) { // pieces of the room on show
    const at = atHere(), all = list.flatMap((it) => withRiders(at, it)).filter((i, n, l) => canStore(i) && l.indexOf(i) === n), done = storing(at, all, { newId }); if (!done.length) return 0;
    ed.leave(() => { const drop = list.map((it) => ed.unload(it)); push(done.map(({ took, ...o }) => o)); for (const o of done) takeOut(ed.draft(), ed.area().id, o.took); for (const f of drop) f(); });
    if (!quiet) toast(done.length > 1 ? T`${done.length} 件一起收进库了，记得点保存` : '收进库了，记得点保存', 4000);
    return done.length;
  }
  const putAll = () => { const n = put(allOf(atHere(), (o) => !!written[o]), true); toast(n ? T`这间的 ${n} 件都收进库了。不想要这样就点撤销` : '这间没有能收的东西', 5000); };
  const putHard = (item, gone) => { ed.leave(() => { push([{ in: item, was: null }]); gone(); }); toast('收进库了，记得点保存', 4000); };

  /* ---- out of it ---- */
  function take(x) {
    const p = JSON.parse(JSON.stringify(x.piece)), used = (to = null) => push([{ out: x.id, to }]);
    if (isHard(x)) return void ed.build(x.cat, p, () => used());
    if (x.cat === 'pet') return void ed.pet(p, () => used());
    if (ed.full()) return void toast('这间放得太满了，先收几件进库', 4000);
    const at = atHere(), id = newId(at.area === 'home' ? 'add' : at.area + '-add');
    ed.place(id, p, x.cat, x.from?.place === at.place ? x.from : null, () => {
      used(objectIn(at.place, 'item-' + id));
      if (x.opens) { const d = ed.draft(); d.content = { ...d.content, [id]: x.opens }; }
    });
  }
  /* ---- the other rooms ---- */
  const waiting = (at, it) => ops().some((o) => o.mark?.place === at.place && o.mark.id === it.id);
  function roomNow(id) {
    if (sameRow(id)) return { place: id, area: id, room: ed.roomOf(id), layout: ed.draft(), house: id === 'home' ? ed.house() : null };
    if (!rooms.has(id)) { rooms.set(id, null); store.room(id).then((at) => { rooms.set(id, at); ed.paint(); }, (e) => { console.warn('room', id, e); rooms.delete(id); toast('没读出来，再试一次', 4000); }); }
    return rooms.get(id);
  }
  function fetch(at, it) { // out of that room, through the library, into this one
    const row = sameRow(at.place), all = withRiders(at, it).filter((i) => canStore(i) && !waiting(at, i)), done = storing(at, all, { newId, mark: !row }), first = done.find((o) => o.took === it.id); if (!first) return;
    ed.leave(() => { push(done.map(({ took, ...o }) => o)); if (row) for (const o of done) takeOut(ed.draft(), at.area, o.took); }, true);
    take(first.in); if (done.length > 1) toast(T`搬过来了。上面的 ${done.length - 1} 件在库里，一件一件拿出来摆`, 6000);
  }

  /* ---- what one sees ---- */
  const pic = (x) => ed.pic(x, () => drawPiece(x.piece));
  const cardOf = (x) => { const n = countOf(x), c = card(pic(x), nameOf(x), { onpick: () => take(x) }); if (n) c.append(h('i', { class: 're-opens' }, T`${n} 篇`)); if (!x.fresh) c.append(h('button', { type: 'button', class: 're-del', 'data-tap': '改库里的一件', 'aria-label': T`改「${nameOf(x)}」`, onclick: () => { opened = x.id; ed.paint(); } }, '⋯')); return c; };
  const text = (value, label, max, fn) => { const i = h('input', { type: 'text', maxlength: String(max), value, 'aria-label': label }); i.addEventListener('change', () => { const v = i.value.trim(); if (v && v !== value) fn(v); else i.value = value; }); return h('label', { class: 're-field' }, h('span', {}, label), i); };
  const edit = (id, more) => keep((l) => { const x = l.items.find((y) => y.id === id); if (x) Object.assign(x, more); });
  function one(x) {
    const all = [...(isHard(x) ? [] : SOFT.map(([k]) => [k, names()[k]])), ...(isHard(x) ? [[x.cat, names()[x.cat]]] : []), ...lib.cats.map((c) => [c.id, c.name])], n = countOf(x), back = () => { opened = ''; ed.paint(); };
    return [h('div', { class: 're-title' }, btn('‹ 我的库', back), h('b', {}, nameOf(x))), h('div', { class: 're-lib-one' }, pic(x)), x.opens?.hint ? h('p', { class: 're-hint' }, own(x.opens.hint)) : null,
      n ? h('p', { class: 're-hint' }, T`里面写了 ${n} 篇，跟着它走。在库里的时候只有你能看到。`) : null,
      h('div', { class: 're-content' }, text(nameOf(x), '名字', 24, (v) => edit(x.id, { name: v, piece: { ...x.piece, ...(x.piece.name ? { name: v } : {}) }, ...(x.opens ? { opens: { ...x.opens, name: v } } : {}) }))),
      h('h4', { class: 're-h' }, '放在哪一类'), chips(all, groupOf(lib, x), (id) => edit(x.id, { group: lib.cats.some((c) => c.id === id) ? id : undefined, ...(SOFT.some(([k]) => k === id) && !['pet', id].includes(x.cat) && id !== 'pet' ? { cat: id } : {}) })),
      h('div', { class: 're-row' }, btn('放进这间', () => { opened = ''; take(x); }, 'main'), btn('复制一件', () => { keep((l) => { const y = l.items.find((z) => z.id === x.id); if (y) { const { opens, level, from, ...rest } = JSON.parse(JSON.stringify(y)); l.items.push({ ...rest, id: newId('lib'), ...(opens ? { opens: { open: opens.open, name: opens.name, hint: opens.hint || '', ...(opens.like ? { like: opens.like } : {}) } } : {}) }); } }); back(); toast('复制好了，里面是空的新的一件', 4000); }),
        btn('删除', () => { edit(x.id, { gone: Date.now() }); back(); toast(n ? '删掉了。里面写过东西，会一直留在「最近删除」里' : '删掉了，7 天内能在下面恢复', 5000); }, 'warn'))].filter(Boolean);
  }
  function categories() {
    const own = lib.cats, list = [['all', '全部'], ...(side === 'soft' ? SOFT : HARD).map(([k]) => [k, names()[k]]), ...own.map((c) => [c.id, c.name])], add = async () => {
      if (own.length >= MAX_CATS) return toast(T`最多 ${MAX_CATS} 类`);
      const id = newId('cat'); await keep((l) => { l.cats.push({ id, name: T('新分类') }); }); group = id; naming = true; ed.paint();
    };
    if (!list.some(([id]) => id === group)) group = 'all';
    const row = chips(list, group, (id) => { group = id; naming = false; ed.paint(); }), mine = own.find((c) => c.id === group);
    row.append(h('button', { type: 'button', class: 're-plus', 'aria-label': '新建一类', title: '新建一类', onclick: add }, '＋'));
    const name = group === 'all' ? null : naming ? h('div', { class: 're-content' }, text(mine?.name || names()[group], '这一类叫什么', 12, (v) => { naming = false; keep((l) => { const c = l.cats.find((y) => y.id === group); if (c) c.name = v; else l.names[group] = v; }); }),
      mine ? btn('删除这一类', () => { const id = group; group = 'all'; naming = false; keep((l) => { l.cats = l.cats.filter((c) => c.id !== id); }); toast('这一类没有了，里面的东西都还在', 4000); }, 'warn') : null) : h('button', { type: 'button', class: 'pn-link', onclick: () => { naming = true; ed.paint(); ed.body().querySelector('.re-content input')?.select(); } }, '✎ 改这一类的名字');
    return [row, name];
  }
  function view() {
    if (!lib) { read(); return [h('p', { class: 're-hint' }, '正在打开你的库……')]; }
    const all = items(), chosen = all.find((x) => x.id === opened && !x.fresh); if (chosen) return one(chosen);
    const hard = ed.canBuild(); if (!hard) side = 'soft';
    const pair = (id, label) => h('button', { type: 'button', class: side === id ? 'on' : '', 'aria-pressed': String(side === id), onclick: () => { side = id; group = 'all'; naming = false; ed.paint(); } }, label);
    const mine = all.filter((x) => isHard(x) === (side === 'hard')), shown = mine.filter((x) => !x.gone && (group === 'all' || groupOf(lib, x) === group)), gone = mine.filter((x) => x.gone && (x.gone + WEEK > Date.now() || countOf(x)));
    const others = side === 'soft' ? store.places().filter((p) => p.id !== atHere().place) : [], at = other && others.some((p) => p.id === other) ? roomNow(other) : null;
    const there = at ? allOf(at, (o) => !!written[o]).filter((it) => !waiting(at, it) && (group === 'all' || !SOFT.some(([k]) => k === group) || it.cat === group)) : [];
    return [hard ? h('div', { class: 're-pair' }, pair('soft', '家具和摆设'), pair('hard', '墙、门窗和地板')) : null, h('div', { style: { height: '10px' } }), ...categories(),
      shown.length ? h('p', { class: 're-hint' }, '点一件，就放进这间。') : h('p', { class: 're-hint' }, group !== 'all' ? '这一类还是空的。' : side === 'hard' ? '还是空的。在硬装里点一面墙、一扇门窗、一块地板或者阁楼，选「收进库」。' : '还是空的。在房间里点一件东西，选「收进库」，它就到这里来，换哪间摆都行。'),
      h('div', { class: 're-grid' }, shown.map(cardOf)),
      side === 'soft' ? h('div', { class: 're-row' }, btn('把这间的都收进库', putAll)) : null,
      others.length ? [h('h4', { class: 're-h' }, '在别的房间里的'), h('p', { class: 're-hint' }, '点一件，就从那间搬到这间。'), chips(others.map((p) => [p.id, p.name]), other, (id) => { other = id; ed.paint(); }),
        other && !at ? h('p', { class: 're-hint' }, '正在看那间有什么……') : at && !there.length ? h('p', { class: 're-hint' }, '那间没有能搬的东西。') : h('div', { class: 're-grid', style: { marginTop: '10px' } }, there.map((it) => card(ed.picOf(it, at.place), T(it.name), { onpick: () => fetch(at, it) })))] : null,
      gone.length ? [h('h4', { class: 're-h' }, '最近删除'), h('p', { class: 're-hint' }, '点一下就回到库里。'), h('div', { class: 're-grid re-bin' }, gone.map((x) => h('div', { class: 're-card', 'data-gone': '1' }, h('button', { type: 'button', class: 're-pick', onclick: () => edit(x.id, { gone: undefined }) }, pic(x), h('span', {}, nameOf(x)), h('small', {}, countOf(x) ? T`里面有 ${countOf(x)} 篇，一直留着` : leftText(x.gone))))))] : null].flat(3).filter(Boolean);
  }
  return { view, put, putHard, canStore, open: () => { opened = ''; naming = false; }, reset() { lib = null; asked = null; rooms = new Map(); opened = other = ''; group = 'all'; side = 'soft'; naming = false; } };
}
