// 编辑房间 (owner only), for the scene that is on show (home, garden, studio, office): see every piece of furniture, window and door; move, turn, resize, restyle, put away, add.
// It edits a draft layout (format: room.js) and shows it live; nothing is stored until 保存.
//   tap a piece = select it · drag the selected piece = move it · drag anywhere else = look around
import { SIDE_STYLES } from './walls.js';
import { AROUND, isAround } from './surroundings.js';
import { myLands, MAX_LANDS } from './lands.js';
import { T } from './i18n.js';
import * as THREE from 'three';
import { h } from './dom.js';
import { KINDS, buildKind } from './furniture.js';
import { WINDOW_STYLES, DOOR_STYLES, addWall } from './walls.js';
import { r3, partOf, keepOwn, drawPiece } from './room.js';
import { FX, MAX_FX, fxOf } from './fx.js';
import { ornaments } from './ornaments.js';
import { seatOf } from './seats.js';
import { USES, isUse, guessUse } from './use.js';
import { isOn } from './features.js';
import { loftOf, inRoom, toPiece, withPiece, without, parts, touches, areaOf, boxOf as around, edgesOf, stairPlan, bestStairs, onEdge, readyShape, LOW, HIGH } from './loft.js';
import { PETS, MAX_PETS, buildPet } from './pets.js';
import { mat } from './kit.js';
import { modal } from './login.js';
import { pieceOf } from './polaroid.js';
import { ownAi, ownLast } from './own-ai.js';
import { OBJECTS } from './objects.js';
import { createPlanView } from './room-plan.js';
import { createHandles } from './handles.js';
import { tipBox } from './tips.js';
import { WEEK } from './content.js';
import { createLibraryView } from './library-view.js';
import { wallItem, openingItem, areaItem, wordsOf } from './library.js';
import { leftText } from './bin.js';
import { describe, carryOut, shapesOf } from './adjust.js';
import { FLOORS, MAX_AREAS, moveAreas, cleanAreas, groundOf } from './floor-areas.js';
import { deckOf, climbable } from './walk.js';
import { lengthOf, firstPlace, pullEnd, MAX_INNER, SHORTEST } from './inner.js';
import { T as THICK } from './walls.js';

const TABS = [['house', '房间'], ['inner', '墙和楼层'], ['place', '环境'], ['floor', '家具'], ['top', '桌上的'], ['wall', '墙上的'], ['deco', '摆件'], ['window', '窗户'], ['door', '门'], ['pet', '宠物']];
const PALETTES = [['彩色', ['#ff5f8a', '#ffd46b', '#6fd8ff', '#b58cff', '#7dffb0']], ['金色', ['#ffd46b', '#fff3c4', '#ffab4a']], ['粉色', ['#ff7aa8', '#ffc4dc', '#ffffff']], ['蓝色', ['#6fd8ff', '#9db8ff', '#ffffff']], ['绿色', ['#7dffb0', '#d8ff8a', '#ffffff']], ['白色', ['#ffffff', '#eaf6ff']]]; // colours of an effect (fx.js)
const MAX_OWN = 40; // things made from photos, in one scene
const DEG = Math.PI / 180;
const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const newId = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// scenes: { <id>: { id, title, room, root (everything a finger can land on), noteAnchor } }
export function createRoomEditor({ scenes, scene, camera, controls, host, canvas, flyTo, preview, save, getNotes, moveNote, onOpen, onClose, toast, photo = null, lands = null, album = null, remake = null, map = null, joins = null, drawLofts = false, design = false, library = null, floors = null, showPets = () => {}, usualPets = () => [] }) {
  let area = scenes.home, room = area.room, plan = room.plan; // the scene being edited; set in start()
  let open = false, draft = {}, saved = '{}', undo = [], lastTag = '', lastAt = 0;
  let sel = null;            // { type: 'item' | 'opening' | 'wall', id }
  let part = 'soft', solid = false; // design: 硬装 or 软装; 'around': 场景, what lies around and where the rooms stand; 'lib': 我的库 (library-view.js); solid: 硬装 in the room itself, not on the plan
  let tab = 'floor', adding = false, leaving = false, busy = false;
  let petId = '', making = null; // the pet that is open; what is being made from photos or words
  let order = null; // something to be made by AI: { what: 'item' | 'pet', photos: [{ file, url }], note, plan: null | { name, description } }
  let drag = null, rows = [], stuck = [];

  /* ---------------- the draft ---------------- */
  // The whole saved layout; this scene's part of it is read with here() and written with own().
  const here = () => partOf(draft, area.id);
  const own = () => (area.id === 'home' ? draft : (draft[area.id] = draft[area.id] || {}));
  function asBuilt() { // the draft with this scene as it was built; what can be opened stays
    const d = clone(draft), added = here().added || [], left = new Set(added.filter((a) => a.kind !== 'own').map((a) => a.id));
    const mine = keepOwn(added, plan.put, (on) => !left.has(on)); // what was made from photos is not thrown away
    if (area.id === 'home') for (const k of ['size', 'items', 'added', 'openings', 'sides', 'around', 'inner', 'look', 'floors']) delete d[k]; else delete d[area.id];
    const back = [...mine, ...added.filter((a) => a.kind !== 'own').map((a) => ({ ...a, off: true, gone: a.gone || Date.now() }))]; // what was added by hand waits in 最近删除
    const away = Object.entries(here().items || {}).filter(([, e]) => e.away); // it is in the library or in another room now
    if (back.length) { if (area.id === 'home') d.added = back; else d[area.id] = { added: back }; }
    if (away.length) (area.id === 'home' ? d : (d[area.id] ||= {})).items = Object.fromEntries(away);
    return d;
  }
  const same = (a, b) => plan.same(a, b), bounds = () => plan.bounds(room.size);
  const itemOf = (id) => room.items.get(id);
  const openings = () => room.openings; // as they stand now: the draft is always on show, and each one fits its wall
  const openingOf = (id) => openings().find((o) => o.id === id);
  const isOriginal = (id) => room.defaultOpenings.some((o) => o.id === id);
  const innerWalls = () => (here().inner || []).filter((i) => !i.gone), innerGone = () => (here().inner || []).filter((i) => i.gone), innerOf = (id) => innerWalls().find((i) => i.id === id); // walls inside the room (inner.js)
  const patchInner = (id, patch, tag) => change(() => { own().inner = clone(here().inner || []).map((i) => (i.id === id ? { ...i, ...patch } : i)); }, tag);
  const wallName = (id) => plan.wallNames[id] || T`隔墙 ${innerWalls().findIndex((i) => i.id === id) + 1}`;
  const dirty = () => JSON.stringify(draft) !== saved;

  // Every change goes through here. Quick repeats with the same tag (holding ＋) are one step for 撤销.
  function change(fn, tag = '') {
    const before = JSON.stringify(draft), now = performance.now();
    fn();
    if (JSON.stringify(draft) === before) return;
    if (!tag || tag !== lastTag || (now - lastAt > 900 && !flat.dragging)) undo.push(before);
    if (!tag.startsWith('size-')) measured = null;
    lastTag = tag; lastAt = now;
    show();
  }
  function show() { preview(draft); outline(); for (const f of rows) f(); paintHead(); }
  function entry(it) {
    if (it.added) return own().added.find((a) => a.id === it.id);
    const o = own(); o.items = o.items || {};
    return (o.items[it.id] = o.items[it.id] || {});
  }
  // The house itself. Everything is measured once, before the first change of a row of changes,
  // so making a room smaller and then bigger again puts the furniture back where it was.
  let measured = null; // { draft, move } or null
  function setSize(next, tag) {
    const size = plan.clean(next);
    if (same(size, room.size)) return;
    const from = measured || { draft: clone(draft), move: room.measure(), size: { ...room.size } }, before = from.size;
    change(() => {
      const to = from.move(size);
      draft = clone(from.draft);
      const o = own();
      if (same(size, plan.original)) delete o.size; else o.size = size;
      for (const [id, p] of Object.entries(to.items)) moveTo(itemOf(id), p);
      if (o.inner) o.inner = o.inner.map((i) => ({ ...i, ...to.inner.find((n) => n.id === i.id) }));
      if (o.floors) o.floors = moveAreas(o.floors, (x, z) => plan.shiftBox([x, x, z, z], before, size));
      if (o.openings || to.openings.some((o) => Math.abs(o.u - room.defaultOpenings.find((d) => d.id === o.id)?.u) > 0.001)) o.openings = to.openings;
    }, 'size-' + tag);
    measured = from;
  }
  // The 2D view: on while the 「房间」 tab is open.
  const isHard = (s = sel) => !!s && (s.type === 'opening' || s.type === 'wall' || s.type === 'spot' || s.type === 'edge' || (s.type === 'item' && builtIn(itemOf(s.id))));
  const builtIn = (it) => !!it && !plan.fixed && ['stairs', 'loft'].includes(it.kind), planned = () => design && !plan.fixed;
  const flat = createPlanView({ host, resize(size, first) { if (first) lastTag = ''; setSize(size, 'drag'); }, onPick: () => paint(),
    hard: { sel: () => sel, pick(what) {
      if (what?.type === 'loft') { flat.setMode('loft'); flat.pickLoft(what.id); loftTool = 'move'; sel = null; } else if (what?.type === 'area') { flat.setMode('floor'); flat.pickArea(what.id); sel = null; } else sel = what;
      adding = false; outline(); paint();
    },
    opening(id, wall, u, first) { const list = clone(openings()), i = list.findIndex((o) => o.id === id), ok = room.fit({ ...list[i], wall, u }, list); if (!ok) return; if (first) lastTag = ''; sel = { type: 'opening', id }; list[i] = ok; change(() => { own().openings = list; }, 'plan-' + id); },
    inner(id, how, p, from, first) {
      if (first) { lastTag = ''; carried = clone(innerOf(id)); sel = { type: 'wall', id }; } const i = carried, b = bounds(); let next;
      if (how === 'move') { const d = (k, lo, hi) => clamp(p[k] - from[k], lo - Math.min(i.a[k], i.b[k]), hi - Math.max(i.a[k], i.b[k])), x = d(0, b.x0, b.x1), z = d(1, b.z0, b.z1); next = { a: [r3(i.a[0] + x), r3(i.a[1] + z)], b: [r3(i.b[0] + x), r3(i.b[1] + z)] }; }
      else next = { a: i.a, b: i.b, [how]: inside(pullEnd(inside(p), how === 'a' ? i.b : i.a, room.walls, id, THICK)) };
      if (lengthOf(next) >= SHORTEST) changeInner(id, next, 'plan-' + id);
    },
    stairs(id, dx, dz, first) { const it = itemOf(id); if (first) { lastTag = ''; carried = room.pose(it, here()); sel = { type: 'item', id }; } const b = bounds(); patchItem(it, { x: r3(clamp(carried.x + dx, b.x0, b.x1)), z: r3(clamp(carried.z + dz, b.z0, b.z1)) }, 'plan-' + id); } },
    areas: { list: () => areasNow().filter((a) => !a.all), whole: () => wholeFloor()?.color || '', draw: layArea, move: (id, rect, first) => { if (first) lastTag = ''; patchArea(id, rect, 'area-' + id); } },
    lofts: { list: () => loftsNow().map(({ it, at }) => ({ id: it.id, shape: at.shape, plan: stairPlan(at), edges: edgesOf(at.shape).map((e) => (e.dir % 2 ? [[e.at, e.u0], [e.at, e.u1]] : [[e.u0, e.at], [e.u1, e.at]])) })), tool: () => loftTool, draw: drawLoft, erase: eraseLoft,
      move(id, dx, dz, first) { const it = itemOf(id); if (first) { lastTag = ''; carried = { at: loftAt(it), on: riders(it) }; } const [a, b, c, d] = around(carried.at.shape), w = walls4(); dx = nearWall(a + dx, b + dx, w[0], w[1]) - a; dz = nearWall(c + dz, d + dz, w[2], w[3]) - c;
        putLoft(it, { ...carried.at, shape: carried.at.shape.map((q) => [q[0] + dx, q[1] + dx, q[2] + dz, q[3] + dz]), stairs: { ...carried.at.stairs, x: carried.at.stairs.x + dx, z: carried.at.stairs.z + dz } }, 'loft-move', carried.on && { ...carried.on, dx, dz }); },
      stairs(id, x, z, first) { if (first) lastTag = ''; const it = itemOf(id), at = loftAt(it); putLoft(it, { ...at, stairs: onEdge(at.shape, { ...at.stairs, x, z, dir: null }) }, 'loft-stairs'); } } });
  /* ---- a loft in one's own shape (loft.js): drawn on the plan, piece by piece ---- */
  let loftTool = 'draw', carried = null;
  const loftAt = (it) => inRoom(loftOf(entry0(it)), room.pose(it, here())), loftsNow = () => [...room.items.values()].filter((i) => i.kind === 'loft' && room.shown(i)).map((it) => ({ it, at: loftAt(it) }));
  const walls4 = () => { const shape = plan.flat?.(room.size).rooms[0].shape, b = bounds(); return shape ? [Math.min(...shape.map((p) => p[0])), Math.max(...shape.map((p) => p[0])), Math.min(...shape.map((p) => p[1])), Math.max(...shape.map((p) => p[1]))] : [b.x0, b.x1, b.z0, b.z1]; };
  const nearWall = (a, b, lo, hi) => (Math.abs(a - lo) < 0.12 || b - a > hi - lo ? lo : Math.abs(b - hi) < 0.12 ? hi - (b - a) : clamp(Math.round(a * 20) / 20, lo, hi - (b - a)));
  const inTheWay = (h, but = null) => taken().filter((t) => t.it !== but && t.it.kind !== 'loft' && t.y0 < h - 0.2).map((t) => [t.x0, t.x1, t.z0, t.z1]), atDoors = () => room.openings.filter((o) => !o.off && o.kind === 'door').map((o) => { const w = room.wallById(o.wall), x = w.a[0] + w.dir[0] * o.u, z = w.a[1] + w.dir[1] * o.u; return [x - 0.5, x + 0.5, z - 0.5, z + 0.5]; });
  const stairsFor = (shape, h, it, way = null) => bestStairs(shape, h, walls4(), inTheWay(h, it), atDoors(), way), loftHigh = () => r3(clamp(bounds().h * 0.72, 1.5, 1.9));
  // at: how it is from now on, seen from the room. What stands on it stays on it, or comes down where there is no loft any more.
  function putLoft(it, at, tag = '', on = riders(it)) {
    change(() => {
      const e = entry(it), was = loftAt(it).h; for (const k of ['w', 'd', 'way', 'side']) delete e[k]; Object.assign(e, toPiece(at));
      for (const { it: i, p } of on?.list || []) { const x = p.x + (on.dx || 0), z = p.z + (on.dz || 0), up = at.shape.some((q) => x > q[0] && x < q[1] && z > q[2] && z < q[3]); Object.assign(entry(i), { x: r3(x), z: r3(z), y: up ? r3(on.dx === undefined ? p.y + at.h - was : p.y) : r3(plan.ground(x, z)) }); }
    }, tag);
  }
  function newLoft(shape, stairs = null, style = 'wood') {
    const id = newId(area.id === 'home' ? 'add' : area.id + '-add'), h = loftHigh();
    change(() => { const o = own(); (o.added = o.added || []).push({ id, kind: 'loft', style, ...toPiece({ h, shape, stairs: stairs || stairsFor(shape, h, null) }) }); });
    return id;
  }
  const again = (at, shape, it) => { const s = onEdge(shape, at.stairs); return Math.hypot(s.x - at.stairs.x, s.z - at.stairs.z) < 0.35 && s.dir === at.stairs.dir ? s : stairsFor(shape, at.h, it); }; // the stairs stay when their edge is still there
  function drawLoft(r, id) { // next to a loft: one more piece of it. On its own: another one
    const near = loftsNow().filter(({ at }) => at.shape.some((q) => touches(q, r))).sort((a, b) => (b.it.id === id) - (a.it.id === id))[0];
    if (near) { const shape = withPiece(near.at.shape, r); putLoft(near.it, { ...near.at, shape, stairs: again(near.at, shape, near.it) }); return near.it.id; }
    if (r[1] - r[0] < 0.7 || r[3] - r[2] < 0.7 || areaOf([r]) < 0.9) { toast('再画大一点，人才站得上去'); return undefined; }
    return newLoft([r]);
  }
  function eraseLoft(r) {
    for (const { it, at } of loftsNow()) {
      const shape = without(at.shape, r); if (Math.abs(areaOf(shape) - areaOf(at.shape)) < 0.001) continue;
      const [first, ...rest] = parts(shape).filter((p) => areaOf(p) >= 0.9); // what is cut off is a loft of its own
      if (!first) { remove({ type: 'item', id: it.id }); toast('阁楼拿走了，在「家具」下面的最近删除里能找回来', 4000); continue; }
      putLoft(it, { ...at, shape: first, stairs: again(at, first, it) }); for (const p of rest) newLoft(p, null, room.pose(it, here()).style);
    }
  }
  const stairChips = (it, at) => chips([['out', '直着下'], ['left', '往左拐'], ['right', '往右拐'], ['ladder', '梯子']], at.stairs.way, (way) => { const here = { ...at, stairs: onEdge(at.shape, { ...at.stairs, way }) }; putLoft(it, shutOff(here, it) ? { ...at, stairs: stairsFor(at.shape, at.h, it, way) } : here); flat.refresh(); paint(); });
  // Nobody gets up there: the stairs, or the place before them, are in a wall or in the furniture.
  const shutOff = (at, it) => { const { box, foot } = stairPlan(at), [x0, x1, z0, z1] = walls4(), cut = (a, b) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[2], b[2])); return [box, foot].some((q) => q[0] < x0 - 0.1 || q[1] > x1 + 0.1 || q[2] < z0 - 0.1 || q[3] > z1 + 0.1 || inTheWay(at.h, it).some((t) => cut(q, t) > 0.06)); };
  const shutHint = (it) => (shutOff(loftAt(it), it) ? h('p', { class: 're-hint re-warn' }, '楼梯被墙或者家具挡住了，小人上不去。把楼梯挪一挪，或者换一种。') : null);
  const loftHeight = (it) => row('离地多高', 'cm', 5, () => loftOf(entry0(it)).h * 100, (v) => putLoft(it, { ...loftAt(it), h: r3(clamp(v / 100, LOW, HIGH)) }, it.id + 'h'));
  const loftStyles = (it) => stylePicker(KINDS.loft.styles, room.pose(it, here()).style, (s) => picKind('loft', s, null, 'loft'), (s) => { patchItem(it, { style: s }); paint(); });
  const readyLofts = (it) => h('div', { class: 're-chips' }, [['one', '一字形'], ['corner', 'L 形'], ['ring', '回形']].map(([k, name]) => h('button', { type: 'button', onclick: () => { const shape = readyShape(k, walls4()); if (it) { const at = loftAt(it); putLoft(it, { ...at, shape, stairs: stairsFor(shape, at.h, it) }); } else flat.pickLoft(newLoft(shape)); flat.refresh(); paint(); } }, name)));
  function loftView() {
    const now = loftsNow(), it = (now.find((l) => l.it.id === flat.loft()?.id) || (now.length === 1 ? now[0] : null))?.it; if (it && !flat.loft()) flat.pickLoft(it.id);
    if (!now.length) return [h('p', { class: 're-hint', style: { marginTop: '8px' } }, '用手指在图上拖出一块，那里就搭起一层阁楼，楼梯会自己找地方。再拖一块挨着它，就拼成你要的形状。'), h('p', { class: 're-hint' }, '也可以从现成的形状开始：'), readyLofts(null)];
    const tool = chips([['draw', '画'], ['erase', '擦掉'], ['move', '整个挪']], loftTool, (t) => { loftTool = t; paint(); }), hint = { draw: '拖出一块，挨着就拼上去，离得远就是另外一个阁楼。', erase: '拖过的地方就擦掉。', move: '按住阁楼拖，上面的家具跟着走。' }[loftTool];
    return [h('div', { style: { height: '10px' } }), tool, h('p', { class: 're-hint' }, hint), ...(it ? [
      h('div', { class: 're-title' }, h('b', {}, '楼梯'), h('span', { class: 're-hint' }, '在图上按住楼梯，沿着边拖')), stairChips(it, loftAt(it)), shutHint(it),
      h('div', { class: 're-nums', style: { marginTop: '10px' } }, loftHeight(it)), loftStyles(it),
      h('div', { class: 're-row' }, btn('看立体的样子', () => select({ type: 'item', id: it.id }, true)), storeBtn(() => { flat.pickLoft(null); lib.put([it]); }), btn('删除', () => { remove({ type: 'item', id: it.id }); flat.pickLoft(null); paint(); }, 'warn'))] : [h('p', { class: 're-hint' }, '点一个阁楼来改它。')])].filter(Boolean);
  }
  /* ---- floors in parts of the room (floor-areas.js) ---- */
  let lastFloor = { kind: 'tiles', color: '#f1ede4' };
  const areasNow = () => cleanAreas(here().floors, bounds());
  const wholeFloor = () => { const all = areasNow().find((a) => a.all), f = all || draft.look?.floor || (area.id === 'home' ? photo?.house()?.look?.floor : null); return f?.kind ? { kind: f.kind, color: f.color.toLowerCase() } : typeof f === 'string' ? { kind: '', color: f } : null; };
  const patchArea = (id, patch, tag) => change(() => { own().floors = areasNow().map((a) => (a.id === id ? { ...a, ...patch } : a)); }, tag);
  function layArea(rect, like = null, more = () => {}) {
    if (areasNow().filter((a) => !a.all).length >= MAX_AREAS) { toast(T`最多铺 ${MAX_AREAS} 块`, 4000); return null; }
    const id = newId('fl'), now = wholeFloor(), look = now && now.kind === lastFloor.kind && now.color === lastFloor.color ? { kind: 'carpet', color: '#8f9f8a' } : lastFloor;
    change(() => { own().floors = [...areasNow(), { id, ...rect, ...(like || look) }]; more(); });
    return id;
  }
  function setFloor(look) { // the area that is picked, or else the whole room
    const a = flat.area(); lastFloor = look;
    if (a) patchArea(a.id, look);
    else change(() => {
      if (area.id === 'home' && photo?.house()?.look) { draft.look = { ...draft.look, floor: look }; if (here().floors) own().floors = areasNow().filter((x) => !x.all); }
      else own().floors = [{ id: 'fl-all', all: true, ...look }, ...areasNow().filter((x) => !x.all)];
    });
    flat.refresh(); paint();
  }
  function floorsView() {
    const a = flat.area(), now = a || wholeFloor();
    return [h('p', { class: 're-hint', style: { marginTop: '8px' } }, a ? '拖它能挪，拖四个角能改大小。点一种地板就换上。' : '点一种地板，整间都换。只想铺一块，就用手指在图上拖出一个框。'),
      h('div', { class: 're-title' }, h('b', {}, a ? '选中的这一块' : '整个房间'), a ? storeBtn(() => { flat.pickArea(null); lib.putHard(areaItem(newId('lib'), a, FLOORS.find((f) => f[0] === a.kind)?.[1] || '地板'), () => { own().floors = areasNow().filter((x) => x.id !== a.id); }); }) : null, a ? btn('拿掉这块', () => { change(() => { own().floors = areasNow().filter((x) => x.id !== a.id); }); flat.pickArea(null); paint(); }, 'warn') : null),
      ...FLOORS.map(([kind, name, colors]) => h('div', { class: 're-floor' }, h('span', {}, name), h('div', {}, colors.map((c) => h('button', { type: 'button', class: now?.kind === kind && now.color === c ? 'on' : '', style: { backgroundColor: c }, 'data-kind': kind, 'aria-label': name, 'aria-pressed': String(now?.kind === kind && now.color === c), onclick: () => setFloor({ kind, color: c }) })),
        h('label', { class: 're-any', title: '自己挑颜色' }, h('input', { type: 'color', value: now?.kind === kind ? now.color : colors[0], 'aria-label': '自己挑颜色', onchange: (e) => setFloor({ kind, color: e.target.value.toLowerCase() }) })))))];
  }
  function moveTo(it, p) { // only what really changes is written down
    const now = room.pose(it, here()), patch = {};
    for (const k in p) if (Math.abs(p[k] - now[k]) > 0.0015) patch[k] = p[k];
    if (Object.keys(patch).length) Object.assign(entry(it), patch);
  }
  // Where a piece belongs as built, seen from the house as it is now.
  function originalPlace(it) {
    if (it.parent || same(room.size, plan.original)) return;
    const size = room.size, now = clone(draft);
    preview(asBuilt()); const move = room.measure(); preview(now);
    moveTo(it, move(size).items[it.id]);
  }
  /* ---- deleting: a piece, a door or window, a pet. It stays in the layout, marked, for a week (content.js: WEEK), and waits below its list. ---- */
  const waits = (x) => !x.gone || x.gone + WEEK > Date.now();
  function tidy(d) { // before saving: what has waited long enough goes for good
    for (const o of [d, d.garden, d.studio, d.office]) if (o) { if (o.added) o.added = o.added.filter(waits); if (o.inner) o.inner = o.inner.filter(waits); if (o.openings) o.openings = o.openings.filter((x) => waits(x) || room.defaultOpenings.some((q) => q.id === x.id)); }
    if (d.pets) d.pets = d.pets.filter(waits);
    return d;
  }
  const putBack = (it) => change(() => { for (let p = it; p; p = p.parent) if (p === it || room.pose(p, here()).off) { const e = entry(p); e.off = false; delete e.gone; } });
  const lately = (list) => [[list.filter((c) => c.dataset.gone), '最近删除', '点一下就恢复。到期自动永久删除。'], [list.filter((c) => !c.dataset.gone), '没放出来的', '点一下就放进来。']]
    .flatMap(([l, title, hint]) => (l.length ? [h('h4', { class: 're-h' }, title), h('p', { class: 're-hint' }, hint), h('div', { class: 're-grid re-bin' }, l)] : []));
  const backCard = (pic, name, x, fn) => h('div', { class: 're-card', 'data-gone': x.gone ? '1' : null }, h('button', { type: 'button', class: 're-pick', 'data-tap': '恢复一件东西', onclick: fn }, pic, h('span', {}, name), x.gone ? h('small', {}, leftText(x.gone)) : null));
  const ownHouse = () => (area.id === 'home' ? photo?.house() : null);
  const halt = (it) => { const m = shapesOf(it, entry0(it), ownHouse()); patchItem(it, { moves: undefined, ...(m?.moves ? { redo: { ...m, moves: undefined } } : {}) }); }; // what moves stands still again (motion.js)
  const patchItem = (it, patch, tag) => change(() => { const on = ['x', 'y', 'z', 'r', 'h'].some((k) => k in patch) && riders(it); Object.assign(entry(it), patch); if (on) carryRiders(it, on); }, tag);
  // What stands on a loft goes with it: riders(it) before a change, carryRiders after it.
  const lofty = (it) => { const p = room.pose(it, here()); return { x: p.x, y: p.y, z: p.z, r: p.r, h: it.kind === 'loft' ? loftOf(entry0(it)).h : 0 }; };
  function riders(it) {
    if (it.parent || !climbable(it) || it.kind === 'stairs') return null;
    const deck = deckOf(it), at = lofty(it), b = room.boxOf(it).expandByScalar(0.05), root = room.root.getWorldPosition(new THREE.Vector3()).y; if (deck === null) return null;
    const list = [...room.items.values()].filter((i) => i !== it && i.cat === 'floor' && !i.parent && room.shown(i) && Math.abs(i.group.position.y + root - deck) < 0.12)
      .filter((i) => { const p = it.body.worldToLocal(i.group.getWorldPosition(new THREE.Vector3())); return p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z; }).map((i) => ({ it: i, p: room.pose(i, here()) }));
    return list.length ? { at, list } : null;
  }
  function carryRiders(it, { at, list }) {
    const to = lofty(it), turn = to.r - at.r, s = Math.sin(turn), c = Math.cos(turn);
    for (const { it: i, p } of list) { const dx = p.x - at.x, dz = p.z - at.z; Object.assign(entry(i), { x: r3(to.x + dx * c + dz * s), z: r3(to.z - dx * s + dz * c), y: r3(p.y + to.y - at.y + to.h - at.h), r: r3(p.r + turn) }); }
  }
  function patchOpening(id, patch, tag) {
    const list = clone(openings()), i = list.findIndex((o) => o.id === id);
    const next = { ...list[i], ...patch };
    const ok = next.off ? next : room.fit(next, list);
    if (!ok) { toast('这面墙上放不下了，先挪开旁边的'); return false; }
    list[i] = ok;
    change(() => { own().openings = list; }, tag);
    return true;
  }
  // Can it be clicked open, or is it only for show? key: the piece's id, or '@' + object id for things elsewhere.
  function setContent(key, patch, tag) {
    change(() => { draft.content = { ...draft.content, [key]: { ...draft.content?.[key], ...patch } }; }, tag);
  }
  const isOpenable = (it) => !!room.objectOf(it);
  function doUndo() {
    if (!undo.length) return;
    draft = JSON.parse(undo.pop()); lastTag = ''; measured = null;
    show(); checkSel(); flat.refresh(); paint();
  }
  function checkSel() {
    if (sel?.type === 'item' && !draftHas(sel.id)) sel = null;
    if (sel?.type === 'opening' && !openingOf(sel.id)) sel = null;
    if (sel?.type === 'wall' && !innerOf(sel.id)) sel = null;
    if (sel?.type === 'edge' && sel.wall && !room.wallById(sel.wall)) sel = null;
    outline();
  }
  const draftHas = (id) => !!itemOf(id);

  /* ---------------- outline around the selected piece ---------------- */
  const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#f19e4a', depthTest: false, transparent: true }));
  box.renderOrder = 20; box.matrixAutoUpdate = false; box.visible = false; box.userData.ghost = true; box.raycast = () => {};
  scene.add(box);
  function selBox() { // → { matrix, box } in the coordinates of the piece
    if (sel?.type === 'item') {
      const it = itemOf(sel.id);
      return it && room.shown(it) ? { matrix: it.body.matrixWorld, box: room.boxOf(it) } : null;
    }
    if (sel?.type === 'wall') { const w = room.wallById(sel.id); return w ? { matrix: w.group.matrixWorld, box: new THREE.Box3(new THREE.Vector3(0, 0, -0.07), new THREE.Vector3(w.len, w.top(w.len / 2), 0.07)) } : null; }
    const o = sel?.type === 'opening' && openingOf(sel.id), w = o && !o.off && room.wallById(o.wall);
    return w ? { matrix: w.group.matrixWorld, box: new THREE.Box3(new THREE.Vector3(o.u - o.w / 2 - 0.04, o.sill - 0.04, -0.09), new THREE.Vector3(o.u + o.w / 2 + 0.04, o.sill + o.h + 0.04, 0.09)) } : null;
  }
  function outline() {
    const s = open && selBox(), on = !s ? null : sel.type === 'wall' ? sel.id : sel.type === 'opening' ? openingOf(sel.id).wall : itemOf(sel.id).cat === 'wall' ? room.wallOf(itemOf(sel.id))?.id : null;
    for (const w of room.walls) if (w.added) w.keep = w.id === on; // what one works on is not cut away
    grips(s);
    box.visible = !!s && !s.box.isEmpty();
    if (!box.visible) return;
    const c = s.box.getCenter(new THREE.Vector3()), d = s.box.getSize(new THREE.Vector3()).addScalar(0.01);
    box.matrix.copy(s.matrix).multiply(new THREE.Matrix4().compose(c, new THREE.Quaternion(), d));
    box.matrixWorldNeedsUpdate = true;
  }

  /* ---------------- turning freely, pulling the ends of a wall ---------------- */
  const handles = createHandles(scene, camera, canvas);
  // The plane a piece turns in: on the floor around the upright, on a wall flat against it. at(angle) is a point on the ring.
  function wheel(it, s) {
    const m = new THREE.Box3().copy(s.box).applyMatrix4(s.matrix), c = m.getCenter(new THREE.Vector3()), d = m.getSize(new THREE.Vector3()), r = room.turn(it), hung = it.cat === 'wall';
    const axis = hung ? new THREE.Vector3(Math.sin(r), 0, Math.cos(r)) : new THREE.Vector3(0, 1, 0);
    const e1 = hung ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1), e2 = hung ? new THREE.Vector3(-Math.cos(r), 0, Math.sin(r)) : new THREE.Vector3(1, 0, 0);
    const size = room.boxOf(it).getSize(new THREE.Vector3()).multiply(it.body.scale), radius = clamp((hung ? Math.hypot(size.x, size.y) : Math.hypot(size.x, size.z)) / 2 + 0.14, 0.28, 1.7);
    if (hung) c.addScaledVector(axis, d.length() * 0.05 + 0.03); else c.y = m.min.y + 0.03;
    const now = hung ? room.pose(it, here()).rz : r;
    return { center: c, radius, axis, angle: (p) => Math.atan2(p.clone().sub(c).dot(e2), p.clone().sub(c).dot(e1)), at: c.clone().addScaledVector(e1, Math.cos(now) * radius).addScaledVector(e2, Math.sin(now) * radius) };
  }
  function grips(s) {
    if (!s || sel.type === 'opening') return handles.show();
    if (sel.type === 'item') return handles.show({ turn: wheel(itemOf(sel.id), s) });
    const w = room.wallById(sel.id), y = w.half ? 1 : 1.15, p = (u) => room.root.localToWorld(new THREE.Vector3(w.a[0] + w.dir[0] * u, y, w.a[1] + w.dir[1] * u));
    handles.show({ ends: { a: p(0), b: p(w.len) } });
  }
  const onPlane = (axis, point) => ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(axis, point), new THREE.Vector3());
  function startHandle(key) {
    if (key === 'turn') {
      const it = itemOf(sel.id), w = wheel(it, selBox()), p = onPlane(w.axis, w.center);
      if (p) Object.assign(drag, { kind: 'turn', wheel: w, from: w.angle(p), start: room.pose(it, here()), riders: riders(it) });
    } else {
      const at = handles.list.find((k) => k.key === key).at, p = onPlane(new THREE.Vector3(0, 1, 0), at);
      if (p) Object.assign(drag, { kind: 'end', end: key, y: at.y, off: at.clone().sub(p), start: clone(innerOf(sel.id)) });
    }
  }
  const inside = ([x, z]) => { const b = bounds(); return [r3(clamp(x, b.x0, b.x1)), r3(clamp(z, b.z0, b.z1))]; };
  function pull() { // one frame of holding a handle
    if (drag.kind === 'turn') {
      const p = onPlane(drag.wheel.axis, drag.wheel.center);
      if (!p) return;
      const it = itemOf(sel.id), k = it.cat === 'wall' ? 'rz' : 'r', zero = k === 'r' ? it.base.r : 0, q = Math.PI / 2;
      let r = drag.start[k] + drag.wheel.angle(p) - drag.from;
      const straight = Math.round((r - zero) / q) * q + zero; // it likes to stand straight, but does not have to
      if (Math.abs(r - straight) < 2.5 * DEG) r = straight;
      entry(it)[k] = Math.round(r * 1e4) / 1e4; if (drag.riders) carryRiders(it, drag.riders);
      return show();
    }
    const i = drag.start, at = onPlane(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, drag.y ?? drag.point.y, 0));
    if (!at) return;
    let next;
    if (drag.kind === 'end') {
      const p = room.root.worldToLocal(at.add(drag.off)), fixed = drag.end === 'a' ? i.b : i.a;
      next = { ...i, [drag.end]: inside(pullEnd(inside([p.x, p.z]), fixed, room.walls, i.id, THICK)) };
    } else {
      const b = bounds(), xs = [i.a[0], i.b[0]], zs = [i.a[1], i.b[1]];
      const dx = clamp(at.x - drag.point.x, b.x0 - Math.min(...xs), b.x1 - Math.max(...xs)), dz = clamp(at.z - drag.point.z, b.z0 - Math.min(...zs), b.z1 - Math.max(...zs));
      next = { ...i, a: [r3(i.a[0] + dx), r3(i.a[1] + dz)], b: [r3(i.b[0] + dx), r3(i.b[1] + dz)] };
    }
    if (lengthOf(next) < SHORTEST) return;
    const was = hung(i.id);
    own().inner = clone(here().inner || []).map((w) => (w.id === i.id ? next : w));
    carry(was, i.id, next); show();
  }
  // What hangs on an inner wall goes with it: measured before, put back after.
  const hung = (id) => [...room.items.values()].filter((it) => it.cat === 'wall' && !it.parent && room.shown(it)).map((it) => ({ it, w: room.wallOf(it) })).filter((x) => x.w?.id === id)
    .map(({ it, w }) => ({ it, back: w !== room.wallById(id), y: room.pose(it, here()).y, ...room.onWall(w, it.group.position.x, it.group.position.z) }));
  function carry(list, id, i) {
    if (!list.length) return;
    preview(draft); // the wall stands in its new place
    const w = room.wallById(id);
    for (const s of list) { const p = room.wallPose(s.back ? w.back : w, clamp(s.u, 0.05, w.len - 0.05), s.inset); Object.assign(entry(s.it), { x: r3(p.x), z: r3(p.z), r: r3(p.r) }); }
  }
  function changeInner(id, patch, tag) { // from the numbers and buttons
    const next = { ...innerOf(id), ...patch }; next.a = inside(next.a); next.b = inside(next.b);
    if (lengthOf(next) < SHORTEST) return;
    change(() => { const was = hung(id); own().inner = clone(here().inner || []).map((w) => (w.id === id ? next : w)); carry(was, id, next); }, tag);
  }

  /* ---------------- touching the room ---------------- */
  const ray = new THREE.Raycaster();
  function aim(x, y) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
  }
  const seen = (o) => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
  function hitAt(x, y) { // → { type, id, point } of the piece under the finger
    aim(x, y);
    const hit = ray.intersectObjects(area.roots, true).find((i) => i.object.isMesh && seen(i.object));
    if (!hit) return null;
    for (let n = hit.object; n && n !== room.root; n = n.parent) {
      if (n.userData.pet) return { type: 'pet', id: n.userData.pet.id, point: hit.point };
      if (n.userData.item) return !itemOf(n.userData.item) ? null : { type: 'item', id: n.userData.item, point: hit.point };
      const w = room.walls.find((q) => q.id && q.group === n);
      if (w) {
        const p = w.group.worldToLocal(hit.point.clone());
        const o = openings().find((q) => q.wall === w.id && !q.off && Math.abs(p.x - q.u) < q.w / 2 + 0.07 && p.y > q.sill - 0.07 && p.y < q.sill + q.h + 0.07);
        return o ? { type: 'opening', id: o.id, point: hit.point } : w.added ? { type: 'wall', id: w.id, point: hit.point } : null;
      }
    }
    return null;
  }
  function within(id, top) { for (let i = itemOf(id); i; i = i.parent) if (i.id === top) return true; return false; }
  function grabbed(x, y) { // is the finger on the selected piece?
    if (!sel) return null;
    const hit = hitAt(x, y);
    if (hit && sel.type === 'wall' && hit.type === 'opening' && openingOf(hit.id).wall === sel.id) return hit.point;
    if (hit && hit.type === sel.type && (hit.id === sel.id || (sel.type === 'item' && within(hit.id, sel.id)))) return hit.point;
    const s = selBox(); // small things are hard to hit exactly: near them is good enough
    if (!s) return null;
    const size = s.box.getSize(new THREE.Vector3());
    if (Math.max(size.x, size.y, size.z) > 0.5) return null;
    const local = ray.ray.clone().applyMatrix4(new THREE.Matrix4().copy(s.matrix).invert());
    const p = local.intersectBox(s.box.clone().expandByScalar(0.05), new THREE.Vector3());
    return p && p.applyMatrix4(s.matrix);
  }

  // The wall under the finger: [wall, u, y]. Walls cut away for the view do not count, except the one the piece is on.
  function wallUnder(own) {
    let best = null, bd = Infinity;
    for (const w of room.outer()) {
      if (w !== own && !w.full.visible) continue;
      if (w.added && w !== own && ray.ray.direction.dot(w.n) <= 0) continue; // the side of an inner wall one looks at
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(w.n, room.root.localToWorld(new THREE.Vector3(w.a[0], 0, w.a[1])));
      const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
      if (!p) continue;
      const q = room.root.worldToLocal(p.clone()), u = room.onWall(w, q.x, q.z).u;
      if (w !== own && (u < 0 || u > w.len || p.y < 0 || p.y > w.top(clamp(u, 0, w.len)))) continue;
      const d = p.distanceTo(ray.ray.origin) + (w === own ? 0 : 0.05);
      const inside = u >= 0 && u <= w.len && p.y >= -0.3 && p.y <= bounds().h + 0.2;
      if (inside && d < bd) { bd = d; best = [w, u, p.y]; }
    }
    return best;
  }

  function down(e) {
    if (!open || busy) return;
    if (!e.isPrimary) { endDrag(); return; }
    const knob = sel && handles.at(e.clientX, e.clientY), p = knob ? new THREE.Vector3() : grabbed(e.clientX, e.clientY);
    if (!p) return;
    controls.enabled = false;
    drag = { id: e.pointerId, before: JSON.stringify(draft), point: p.clone(), next: null, moved: false, x: e.clientX, y: e.clientY };
    aim(e.clientX, e.clientY);
    if (knob) { startHandle(knob); if (!drag.kind) { drag = null; controls.enabled = true; } }
    else if (sel.type === 'wall') Object.assign(drag, { kind: 'move', start: clone(innerOf(sel.id)) });
    else if (sel.type === 'item') {
      const it = itemOf(sel.id);
      drag.start = room.pose(it, here()); drag.riders = riders(it);
      if (it.cat === 'wall') { const w = room.wallOf(it), at = wallUnder(w); drag.wall = w; drag.du = at ? room.onWall(w, drag.start.x, drag.start.z).u - at[1] : 0; drag.dy = at ? drag.start.y - at[2] : 0; }
    } else {
      const o = openingOf(sel.id), w = room.wallById(o.wall), at = wallUnder(w);
      drag.start = { ...o }; drag.du = at ? o.u - at[1] : 0; drag.dy = at ? o.sill - at[2] : 0;
    }
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    drag.moved = true; drag.next = [e.clientX, e.clientY]; // applied once per frame, in step()
  }
  function endDrag() {
    if (!drag) return;
    step();
    if (drag.moved && JSON.stringify(draft) !== drag.before) { undo.push(drag.before); lastTag = ''; measured = null; paintHead(); }
    drag = null; controls.enabled = true;
  }
  function step() {
    if (open) { thumbs.step(); flat.step(); }
    if (!drag?.next) return;
    aim(...drag.next); drag.next = null;
    if (drag.kind) return pull();
    if (sel.type === 'opening') {
      const o = openingOf(sel.id), wall = room.wallById(o.wall);
      const at = wall.interior ? innerWall(wall) : wallUnder(wall);
      if (!at) return;
      const list = clone(openings()), i = list.findIndex((q) => q.id === o.id);
      const ok = room.fit({ ...o, wall: at[0].id, w: drag.start.w, h: drag.start.h, u: at[1] + drag.du, sill: o.kind === 'door' ? 0 : at[2] + drag.dy }, list);
      if (!ok) return;
      list[i] = ok; own().openings = list;
      return show();
    }
    const it = itemOf(sel.id);
    if (it.own && it.cat === 'top') { // a cup goes wherever the finger points: a table, a shelf, the floor
      const at = surface(it);
      if (at) { putOn(it, at); show(); }
      return;
    }
    if (it.cat === 'wall') {
      const at = wallUnder(room.wallOf(it));
      if (!at) return;
      const [w, u, y] = at, p = room.wallPose(w, clamp(u + drag.du, 0.05, w.len - 0.05), it.inset);
      Object.assign(entry(it), { x: r3(p.x), z: r3(p.z), r: r3(p.r), y: r3(clamp(y + drag.dy, 0, bounds().h - 0.1)) });
      return show();
    }
    let y = drag.start.y;
    if (!it.parent && !climbable(it)) { // up onto a loft, and down again: wherever the finger points
      const s = surface(it), top = s?.on ? deckTop(s.on) : null, low = room.root.getWorldPosition(new THREE.Vector3()).y, up = top !== null && Math.abs(s.point.y - top) < 0.12;
      if (up) y = r3(top - low); else if (drag.start.y > 0.9 && (!s || !s.on || deckTop(s.on) === null)) y = r3(plan.ground(drag.start.x, drag.start.z));
    }
    const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(drag.point.y + y - drag.start.y)), new THREE.Vector3());
    if (!at) return;
    const from = drag.point.clone(), ps = it.parent ? room.pose(it.parent, here()) : { sx: 1, sz: 1 };
    if (it.parent) { it.parent.group.worldToLocal(from); it.parent.group.worldToLocal(at); }
    let x = drag.start.x + (at.x - from.x) / ps.sx, z = drag.start.z + (at.z - from.z) / ps.sz;
    if (!it.parent) { const b = bounds(); x = clamp(x, b.x0, b.x1); z = clamp(z, b.z0, b.z1); }
    Object.assign(entry(it), { x: r3(x), z: r3(z), ...(y === drag.start.y && !drag.high ? {} : { y }) }); drag.high ||= y !== drag.start.y; if (drag.riders) carryRiders(it, drag.riders);
    show();
  }
  const deckTop = (on) => { let p = on; while (p.parent) p = p.parent; drag.decks ||= new Map(); if (!drag.decks.has(p)) drag.decks.set(p, deckOf(p)); return drag.decks.get(p); };
  // The upper side of something under the ray: { on: the piece or null, point }.
  const facesUp = (i) => !!i.face && i.face.normal.clone().transformDirection(i.object.matrixWorld).y > 0.6;
  function surface(it, from = ray) {
    let front = null;
    for (const i of from.intersectObjects([room.root], true)) {
      if (!i.object.isMesh || !seen(i.object)) continue;
      const on = room.pieceOf(i.object);
      if (on && within(on.id, it.id)) continue;
      for (let n = i.object, pet = false; n && !pet; n = n.parent) if (n.userData.pet) pet = true;
      if (!facesUp(i)) { if (on && !front) front = on; continue; }
      if (front && (!on || !within(on.id, front.id) && !within(front.id, on.id))) return null; // pointing at the side of something
      if (on) { // a rug is only the floor
        const flat = !on.parent && on.cat === 'floor' && i.point.y - room.root.getWorldPosition(new THREE.Vector3()).y - plan.ground(0, 0) < 0.03;
        return { on: flat ? null : on, point: i.point };
      }
      const p = room.root.worldToLocal(i.point.clone()), b = bounds();
      return p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 ? { on: null, point: i.point } : null;
    }
    return null;
  }
  function putOn(it, { on, point }) {
    const e = entry(it), was = room.turn(it), p = (on ? on.group : room.root).worldToLocal(point.clone()), s = on ? room.pose(on, here()) : { sx: 1, sy: 1, sz: 1 };
    Object.assign(e, { x: r3(p.x / s.sx), y: r3(p.y / s.sy + 0.001), z: r3(p.z / s.sz), r: r3(was - (on ? room.turn(on) : 0)) });
    if (on) e.on = on.id; else delete e.on;
  }
  // A good first place for something small: a free corner of a desk or a table, else the middle of the floor.
  function tableTop() {
    const down = new THREE.Raycaster(), box = new THREE.Box3();
    const tables = [...room.items.values()].filter((i) => i.cat === 'floor' && room.shown(i) && !/床|椅|沙发|凳|bed|chair|sofa|stool|couch/i.test(i.name) && !['bed', 'chair', 'sofa', 'rug', 'lamp', 'plant'].includes(i.kind));
    let best = null;
    for (const t of tables) {
      box.setFromObject(t.body);
      const c = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3());
      if (d.x * d.z < 0.08) continue;
      for (const [a, b] of [[0.3, 0.2], [-0.3, 0.2], [0.3, -0.2], [-0.3, -0.2], [0, 0.25], [0, 0]]) {
        down.set(new THREE.Vector3(c.x + d.x * a, box.max.y + 2, c.z + d.z * b), new THREE.Vector3(0, -1, 0));
        const hit = down.intersectObjects([room.root], true).find((i) => i.object.isMesh && seen(i.object));
        if (!hit || room.pieceOf(hit.object) !== t || !facesUp(hit)) continue;
        const h = hit.point.y, score = (/桌|desk|table/i.test(t.name + (t.kind || '') + t.id) ? 10 : 0) + (h > 0.35 && h < 1.1 ? 5 : 0) - Math.abs(h - 0.75);
        if (h > 0.25 && h < 1.4 && (!best || score > best.score)) best = { score, on: t, point: hit.point };
      }
    }
    return best;
  }
  function innerWall(w) { // the bathroom wall is always cut low, so slide along its foot
    const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return p && [w, room.onWall(w, p.x, p.z).u, 0];
  }
  host.addEventListener('pointerdown', down, true); // before the camera controls get it
  addEventListener('pointermove', move);
  addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) endDrag(); });
  addEventListener('pointercancel', endDrag);

  function tap(e) { // main.js: a short press that was not a drag
    if (busy) return;
    const hit = hitAt(e.clientX, e.clientY);
    if (hit?.type === 'pet') { select(null); part = 'soft'; tab = 'pet'; petId = hit.id; return paint(); }
    select(hit && { type: hit.type, id: hit.id });
  }

  /* ---------------- selecting ---------------- */
  function select(next, look = false) {
    sel = next; adding = false; petId = ''; dropOrder();
    if ((part === 'lib' || part === 'around') && sel) part = 'soft';
    if (planned() && sel) { if (isHard()) { if (part !== 'hard' || look) solid = true; part = 'hard'; } else part = 'soft'; }
    if (sel?.type === 'item') tab = isDeco(itemOf(sel.id)) ? 'deco' : itemOf(sel.id).cat;
    if (sel?.type === 'opening') tab = openingOf(sel.id).kind;
    if (sel?.type === 'wall') tab = 'inner';
    outline(); paint();
    if (sel && look) lookAt();
  }
  function lookAt() {
    const s = selBox();
    if (!s) return;
    const b = s.box.clone().applyMatrix4(s.matrix), c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()).length();
    let dir = camera.position.clone().sub(controls.target).normalize();
    const w = sel.type === 'opening' ? room.wallById(openingOf(sel.id).wall) : sel.type === 'wall' ? null : itemOf(sel.id).cat === 'wall' ? room.wallOf(itemOf(sel.id)) : null;
    if (w && !w.interior) dir = w.n.clone().negate().setY(0.62).normalize(); // from inside, or the wall would be cut away
    flyTo(c, c.clone().addScaledVector(dir, clamp(size * 2.4, 3, 7) * (camera.aspect < 1.1 ? 1.25 : 1)), 600);
  }

  /* ---------------- adding ---------------- */
  function addPiece(kind) {
    if (kind === 'loft') { // one draws it: on the plan where there is one
      const id = newLoft(readyShape('one', walls4())); if (area.id === 'home' && !plan.fixed) return drawOn(id);
      select({ type: 'item', id }, true); return toast('阁楼搭好了，楼梯是通的。家具能直接拖上去，保存以后小人也走得上去', 6000);
    }
    const id = newId(area.id === 'home' ? 'add' : area.id + '-add'), [x, y, z] = plan.put;
    change(() => { const o = own(); (o.added = o.added || []).push({ id, kind, style: KINDS[kind].styles[0][0], x, y, z, r: 0 }); });
    select({ type: 'item', id }, true);
    toast('放好了，拖到你要的地方');
  }
  function drawOn(id) { sel = null; adding = false; tab = 'house'; part = 'hard'; solid = false; flat.setMode('loft'); flat.pickLoft(id); outline(); paint(); }
  const taken = () => { // what stands in the room: { x0, x1, z0, z1, top }
    room.root.updateMatrixWorld(true); const at = room.root.getWorldPosition(new THREE.Vector3());
    return [...room.items.values()].filter((i) => i.cat === 'floor' && !i.parent && room.shown(i)).map((i) => ({ it: i, b: room.boxOf(i).applyMatrix4(i.body.matrixWorld).translate(at.clone().negate()) })).filter(({ b }) => b.max.y - b.min.y > 0.05).map(({ it, b }) => ({ it, x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, y0: b.min.y, top: b.max.y }));
  };
  const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
  /* ---- the same once more ---- */
  function duplicate(it) {
    const e = clone(entry0(it)), p = room.pose(it, here()), id = newId(area.id === 'home' ? 'add' : area.id + '-add');
    if ((it.own || !it.kind) && (here().added || []).filter((a) => ['own', 'copy'].includes(a.kind) && !a.photo && !a.gone).length >= MAX_OWN) return toast(T`一个场景最多放 ${MAX_OWN} 件 AI 做的东西`, 4000);
    for (const k of ['off', 'gone', 'gift']) delete e[k];
    const same = Object.fromEntries(['sx', 'sy', 'sz', 'rx', 'rz', 'redo', 'moves', 'fx', 'deco', 'use'].filter((k) => e[k] !== undefined).map((k) => [k, e[k]]));
    const next = it.added ? e : it.kind && it.cat === 'floor' && !it.parent ? { kind: it.kind, style: p.style, ...(it.params ? { params: it.params } : {}), ...same } : { kind: 'copy', of: it.id, name: it.name, cat: it.cat, ...(it.cat === 'wall' ? { inset: it.inset } : {}), ...(it.parent && it.cat === 'top' ? { on: it.parent.id } : {}), ...same };
    Object.assign(next, { id, x: p.x, y: p.y, z: p.z, r: p.r });
    const size = room.boxOf(it).getSize(new THREE.Vector3()).multiply(it.body.scale), wide = size.x + 0.06, deep = size.z + 0.06, c = Math.cos(p.r), s = Math.sin(p.r);
    if (it.cat === 'wall') { const w = room.wallOf(it), u = room.onWall(w, p.x, p.z).u, to = u + wide + size.x / 2 < w.len ? u + wide : u - wide > size.x / 2 ? u - wide : clamp(u + 0.2, 0.05, w.len - 0.05), q = room.wallPose(w, to, it.inset); Object.assign(next, { x: r3(q.x), z: r3(q.z) }); }
    else {
      const b = it.parent ? null : bounds(), things = taken(), k = it.parent ? room.pose(it.parent, here()) : { sx: 1, sz: 1 }, pb = it.parent && room.boxOf(it.parent);
      const spots = [[wide, 0], [-wide, 0], [0, deep], [0, -deep], [0.25, 0.25]].map(([u, v], n) => { const x = p.x + (u * c + v * s) / k.sx, z = p.z + (v * c - u * s) / k.sz, f = { x0: x - size.x / 2, x1: x + size.x / 2, z0: z - size.z / 2, z1: z + size.z / 2 };
        const out = b ? Math.max(0, b.x0 - f.x0) + Math.max(0, f.x1 - b.x1) + Math.max(0, b.z0 - f.z0) + Math.max(0, f.z1 - b.z1) : Math.max(0, pb.min.x - x) + Math.max(0, x - pb.max.x) + Math.max(0, pb.min.z - z) + Math.max(0, z - pb.max.z);
        return { x, z, score: out * 10 + (b ? things.reduce((m, t) => m + (t.top > p.y + 0.05 && p.y < 0.9 ? overlap(f, t) : 0), 0) * 3 : 0) + n * 0.01 }; }).sort((m, n) => m.score - n.score);
      Object.assign(next, { x: r3(spots[0].x), z: r3(spots[0].z) });
    }
    change(() => { const o = own(); (o.added = o.added || []).push(next); });
    select({ type: 'item', id }, true); toast('复制好了，拖到你要的地方');
  }
  /* ---------------- made from photos ---------------- */
  // The grey + of every list. what: 'item' or 'pet'.
  function photoCard(what, label, deco = false) {
    const file = photoInput((files) => startOrder(what, files, deco));
    return [h('button', { type: 'button', class: 're-add', onclick: () => file.click() }, h('b', {}, '📷'), label), file];
  }
  const wordsCard = (what, deco = false) => h('button', { type: 'button', class: 're-add', onclick: () => { startOrder(what, [], deco); body.querySelector('textarea')?.focus(); } }, h('b', {}, '✎'), '用文字描述');
  function photoInput(fn) {
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { const files = [...file.files]; file.value = ''; if (files.length) fn(files); } });
    return file;
  }
  /* ---- 让 AI 改一处 (adjust.js): say what is not right, only that is changed ---- */
  const adjustKit = () => ({
    room, plan, house: area.id === 'home' ? photo.house() : null, paints: area.id === 'home' && !!photo.house()?.look, here, sideIds, sideOf, setSides, setSize: (s) => setSize(s, 'ai'), patchOpening,
    canSize: () => Object.fromEntries(['w', 'l', 'h'].filter((k) => k in room.size).map((k) => [k, { now: r3(room.size[k]), min: plan.limits(room.size, k)[0], max: plan.limits(room.size, k)[1] }])),
    look: () => (area.id === 'home' && photo.house()?.look ? { wall: photo.house().look.wall, floor: photo.house().look.floor } : null), around: () => draft.around || plan.around || 'grass',
    peek: entry0,
    sizeOf: (it) => { const d = room.boxOf(it).getSize(new THREE.Vector3()), p = room.pose(it, here()); return [d.x * p.sx, d.y * p.sy, d.z * p.sz]; },
    change: (fn) => change(() => fn(draft)), patch: patchItem, edit: (it, fn) => change(() => fn(entry(it))), remove: (id) => remove({ type: 'item', id }),
    bringBack: (id) => putBack(itemOf(id)),
    newOpening: (o) => { const f = room.fit({ id: newId(o.kind === 'door' ? 'door' : 'win'), ...o }, openings()); if (!f) return false; change(() => { own().openings = [...clone(openings()), f]; }); return true; },
    add: (o) => { if ((here().added || []).filter((a) => a.kind === 'own' && !a.photo && !a.gone).length >= MAX_OWN) return null; const id = newId(area.id === 'home' ? 'add' : area.id + '-add'), [x, y, z] = plan.put; change(() => { const l = own(); (l.added = l.added || []).push({ id, kind: 'own', ...o, x, y, z, r: 0 }); }); return id; },
  });
  const canFix = (it) => !!photo && !it.plays && !it.photo && it.kind !== 'stairs' && it.kind !== 'loft';
  function startAdjust(focus = '') { dropOrder(); sel = null; order = { what: 'edit', photos: [], note: '', plan: null, focus }; adding = true; outline(); paint(); body.querySelector('textarea')?.focus(); }
  function adjustView() {
    const d = order, it = d.focus && itemOf(d.focus);
    const end = () => { dropOrder(); adding = false; paint(); };
    if (d.done) return [h('div', { class: 're-title' }, h('b', {}, '改好了，看看对不对')), h('p', { class: 're-said' }, d.done.say),
      h('div', { class: 're-row' }, btn('就这样', end, 'main'), btn('再改一处', () => startAdjust(d.focus)), btn('撤销这次', () => { if (JSON.stringify(draft) === d.done.after) doUndo(); dropOrder(); order = { ...d, photos: [], done: null }; paint(); })), h('p', { class: 're-hint' }, '满意的话记得点右上角的「保存」。')];
    const text = h('textarea', { rows: '4', maxlength: '600', 'aria-label': '哪里要改', oninput: () => { d.note = text.value; }, placeholder: it ? '比如：换成深绿色，靠背高一点；也可以让它动起来：灯罩慢慢转' : '比如：沙发换成深绿色，往窗边挪一点；墙刷成米白；书桌上加一盏台灯；让旋转木马转起来' });
    text.value = d.note;
    const more = photoInput(addPhotos);
    return [h('div', { class: 're-title' }, btn('‹ 返回', end), h('b', {}, it ? T`改「${T(it.name)}」` : '哪里要改')), d.ask ? h('p', { class: 're-said' }, d.ask) : null,
      h('div', { class: 're-words' }, text),
      h('div', { class: 're-pics' }, d.photos.map((p, i) => h('div', { style: { backgroundImage: `url("${p.url}")` } }, h('button', { type: 'button', 'aria-label': T`去掉第 ${i + 1} 张`, onclick: () => { URL.revokeObjectURL(p.url); d.photos.splice(i, 1); paint(); } }, '×'))),
        d.photos.length >= photo.max ? null : h('button', { type: 'button', class: 're-more', onclick: () => more.click() }, d.photos.length ? '再加几张' : '加照片'), more),
      h('p', { class: 're-hint' }, '只改你说的地方，别的都不动。照片可以不加，想照着什么样子改就放一张。改完先给你看，不满意一点就撤销。'),
      h('div', { class: 're-row' }, btn('开始改', () => { if (d.note.trim()) adjust(); else text.focus(); }, 'main')), ...ownLast('用自己的 AI 改', () => ownWay(d, text.placeholder))].filter(Boolean);
  }
  async function adjust() {
    if (making || !order) return;
    const d = order, job = making = { what: 'edit', step: 'make', url: d.photos[0]?.url || '' };
    paint();
    let got = null;
    try {
      if (!(await photo.ready())) throw new Error(T('AI 生成还没开通，或者网络不通'));
      if (making === job) got = await photo.adjust({ files: d.photos.map((p) => p.file), text: d.note }, describe(adjustKit(), d.note, d.focus));
    } catch (e) { console.warn(e); if (making === job) toast(e.message, 6000); }
    if (making !== job) return;
    making = null;
    if (!got) return paint();
    changed(d, got);
  }
  function changed(d, got) { // what our AI, or the owner's own, wants to change
    const say = String(got.say || '').trim().slice(0, 400);
    if (!got.understood) { d.ask = say || T('没看懂要改哪里，说得再具体一点'); return paint(); }
    const steps = undo.length, before = JSON.stringify(draft);
    let n = 0;
    try { n = carryOut(adjustKit(), got); } catch (e) { console.warn('adjust', e); draft = JSON.parse(before); undo.length = steps; show(); toast('这次没改成，换个说法再试一次', 5000); return paint(); }
    undo.length = steps; lastTag = ''; measured = null; sel = null;
    if (JSON.stringify(draft) === before) n = 0; else undo.push(before); // all of it is one step of 撤销
    if (!n) { d.ask = say || T('没看懂要改哪里，说得再具体一点'); return paint(); }
    d.ask = ''; d.done = { say: say || T('改好了'), after: JSON.stringify(draft) };
    outline(); paint();
  }
  function dropOrder() { order?.photos.forEach((p) => URL.revokeObjectURL(p.url)); order = null; }
  function startOrder(what, files, deco = false) {
    if (what === 'item' && (here().added || []).filter((a) => a.kind === 'own' && !a.photo && !a.gone).length >= MAX_OWN) return toast(T`一个场景最多放 ${MAX_OWN} 件 AI 做的东西`, 4000);
    dropOrder(); order = { what, photos: [], note: '', plan: null, ...(deco ? { deco } : {}) }; if (what === 'land') adding = true;
    addPhotos(files);
  }
  function addPhotos(files) {
    const room = photo.max - order.photos.length;
    if (files.length > room) toast(T`最多 ${photo.max} 张`);
    order.photos.push(...files.slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file) })));
    order.plan = null; paint();
  }
  // Two steps: photos and words in any mix, then the description of what will be made, to be corrected before it is made.
  function orderView() {
    const d = order, pet = d.what === 'pet', land = d.what === 'land', check = !!d.plan;
    const text = h('textarea', { rows: check ? '6' : '4', maxlength: '600', 'aria-label': land ? '描述周围的风景' : pet ? '描述你的宠物' : '描述这件东西', oninput: () => { d.made = null; if (check) d.plan.description = text.value; else d.note = text.value; },
      placeholder: d.photos.length ? '想补充什么？可以不写。比如颜色、材料、多大，或者哪里要改' : land ? '比如：秋天的山谷，满山红叶，北边有一座小木屋冒着烟，一条小溪绕着房子流' : pet ? '比如：一只橘色的胖猫，肚子和爪子是白的，尾巴很粗' : d.deco ? DECO_HINT : '比如：一张圆形的小木桌，三条腿，浅木色，桌面直径 60 厘米。会动的也行，比如会转的旋转木马' });
    text.value = check ? d.plan.description : d.note;
    const mine = check ? null : ownLast('用自己的 AI 做', () => ownWay(d, text.placeholder));
    const more = photoInput(addPhotos);
    const pics = h('div', { class: 're-pics' }, d.photos.map((p, i) => h('div', { style: { backgroundImage: `url("${p.url}")` } }, check ? null : h('button', { type: 'button', 'aria-label': T`去掉第 ${i + 1} 张`, onclick: () => { URL.revokeObjectURL(p.url); d.photos.splice(i, 1); paint(); } }, '×'))),
      check || d.photos.length >= photo.max ? null : h('button', { type: 'button', class: 're-more', onclick: () => more.click() }, d.photos.length ? '再加几张' : '加照片'), more);
    return [h('div', { class: 're-title' }, btn('‹ 返回', () => { if (check) d.plan = null; else { dropOrder(); if (land) adding = false; } paint(); }), h('b', {}, check ? '我打算这样做' : land ? '描述周围的风景' : pet ? '描述你的宠物' : '描述这件东西')),
      check && !d.photos.length ? null : pics, h('div', { class: 're-words' }, text),
      h('p', { class: 're-hint' }, check ? '哪里不对，直接在上面改。改描述几乎不花 AI 额度，点了开始才用。' : '照片和文字可以一起用。AI 会先写一段描述给你看，你点头了才开始做。'),
      h('div', { class: 're-row' }, check ? btn('就这样，开始做', () => { if (d.plan.description.trim()) work('make'); else text.focus(); }, 'main') : btn('下一步', () => { if (d.photos.length || d.note.trim()) work('look'); else text.focus(); }, 'main')),
      ...(mine || []), mine ? null : h('button', { type: 'button', class: 'pn-link', onclick: () => ownWay(d) }, '用自己的 AI 做，不花这里的额度 ›')].filter(Boolean);
  }
  function ownWay(d, hint) { // a text for the owner's own AI, and its answer back (own-ai.js); hint: nothing is agreed on yet, so what to make can be written here
    const say = hint ? h('textarea', { class: 'pn-input su-text', rows: 3, maxlength: 600, 'aria-label': '你想要的样子', placeholder: hint, oninput: () => { d.note = say.value; const t = body.querySelector('.re-words textarea'); if (t) t.value = say.value; } }) : null;
    if (say) say.value = d.note;
    const box = modal(h('h3', {}, '用自己的 AI'), say, ownAi(d.deco ? 'deco' : d.what, () => ({ text: d.plan?.description || d.note, photos: d.photos.length > 0, ...(d.what === 'edit' ? { scene: describe(adjustKit(), d.note, d.focus) } : {}) }), (got) => { box.remove(); if (order === d) (d.what === 'edit' ? changed : finish)(d, got); }));
  }
  function finish(d, got) {
    const name = got.name || d.plan?.name || '';
    if (d.what === 'land') return keepLand(d, { ...got, name });
    dropOrder();
    if (d.what === 'pet') return addPet({ kind: 'own', animal: got.animal, name, model: got.model });
    addOwn({ ...got, name, deco: d.deco });
  }
  async function keepLand(d, land) { // it cost something: kept at once, even if the room is not saved afterwards
    const id = 'own-' + Math.random().toString(36).slice(2, 8).padEnd(6, '0');
    try { await lands.add({ ...land, id }); } catch (e) { console.warn(e); d.made = land; if (open) paint(); return toast('没存上。它还在，再点一次「就这样，开始做」就行，不会再花额度', 6000); }
    if (order === d) dropOrder();
    if (!open) return;
    adding = false; sel = null; change(() => { draft.around = id; }); outline(); paint(); toast('搭好了，转一圈看看。满意就点「保存」', 5000);
  }
  async function work(step) { // 'look': write the description; 'make': build it
    if (making || !order) return;
    if (step === 'make' && order.made) return finish(order, order.made);
    const d = order, files = d.photos.map((p) => p.file), job = making = { what: d.what, step, url: d.photos[0]?.url || '' };
    paint();
    let got = null;
    try {
      if (!(await photo.ready())) throw new Error(T('AI 生成还没开通，或者网络不通'));
      if (making === job) got = step === 'look' ? await photo.look({ files, text: d.note }, d.what) : await photo.make({ files, text: d.plan.description }, d.what);
    } catch (e) { console.warn(e); if (making === job) toast(e.message, 6000); }
    if (making !== job) return; // cancelled, or the editor was closed
    making = null;
    if (!got) return paint();
    if (step === 'look') { d.plan = got; return paint(); }
    finish(d, got);
  }
  function wallSpot(it) { // a free place on a wall one can see, clear of windows, doors and what hangs there
    const d = room.boxOf(it).getSize(new THREE.Vector3()), y = Math.min(1.35, bounds().h - 0.5), want = Math.max(d.x, d.z) / 2 + 0.12;
    const things = [...room.items.values()].filter((i) => i !== it && room.shown(i) && i.cat !== 'top').map((i) => new THREE.Box3().setFromObject(i.body));
    let best = null;
    for (const w of room.outer()) {
      if ((w.style || 'wall') !== 'wall') continue;
      const holes = room.openings.filter((o) => o.wall === w.id && !o.off);
      for (let u = 0.3; u < w.len - 0.3; u += 0.15) {
        const p = room.wallPose(w, u, it.inset || d.z / 2 + 0.004), at = room.root.localToWorld(new THREE.Vector3(p.x, y, p.z));
        const gap = Math.min(...holes.map((o) => Math.abs(o.u - u) - o.w / 2), ...things.map((b) => b.distanceToPoint(at)), 1);
        const score = (w.full.visible ? 10 : 0) + Math.min(gap, want) * 20 - Math.abs(u - w.len / 2) * 0.1;
        if (!best || score > best.score) best = { score, p };
      }
    }
    return best && { x: r3(best.p.x), y: r3(y), z: r3(best.p.z), r: r3(best.p.r) };
  }
  // more: { photo } from the album, { gift } what somebody gave
  /* ---- 我的库 (library-view.js) ---- */
  const usual = () => ({ paint, btn, chips, card, newId, draft: () => draft, area: () => area, room: () => room, roomOf: (id) => scenes[id].room, house: () => photo?.house() || null, body: () => body,
    canBuild: () => !plan.fixed && area.id === 'home', full: () => (here().added || []).length >= 160,
    leave(fn, stay = false) { if (!stay) sel = null; rows = []; change(fn); outline(); if (!stay) paint(); },
    unload(it) { const on = riders(it)?.list || []; return () => { for (const { it: i, p } of on) if (!i.added || here().added?.some((a) => a.id === i.id)) entry(i).y = r3(plan.ground(p.x, p.z)); }; }, // it stood on the loft
    pic: (x, make) => thumbs.img(`lib:${x.id}:${x.cat}`, () => (x.cat === 'pet' ? buildPet({ ...x.piece, scale: 1 }) : ['door', 'window'].includes(x.cat) ? openingGroup(x.piece) : x.cat === 'inner' ? wallGroup(x.piece.len, x.piece.half) : x.cat === 'area' ? floorGroup(x.piece) : make())),
    picOf: (it, place) => thumbs.img(`at:${place}:${it.id}:${it.style}`, () => pieceGroup(it)),
    place(id, piece, cat, at, used) {
      if (cat === 'wall' && plan.fixed) cat = 'top';
      const [x, y, z] = plan.put;
      change(() => { const o = own(); (o.added = o.added || []).push({ ...piece, id, cat, x, y, z, r: 0, ...(at ? { x: at.x, y: at.y, z: at.z, r: at.r } : {}) }); used(); });
      if (!at) setPlace(itemOf(id), cat, true);
      select({ type: 'item', id }, true); toast(at ? '放回原来的地方了' : '放好了，拖到你要的地方');
    },
    pet(p, used) { if (pets().length >= MAX_PETS) return toast(T`最多养 ${MAX_PETS} 只`, 4000); change(() => { draft.pets = [...clone(everyPet()), { ...p, id: newId('pet'), gone: undefined }]; used(); }); tab = 'pet'; part = 'soft'; paint(); toast('来了！保存以后它会在家里到处走', 4000); },
    build(cat, p, used) {
      if (cat === 'inner') return addInner(null, p, used);
      if (cat === 'door' || cat === 'window') return addOpening(cat, null, false, null, p, used);
      const [x0, x1, z0, z1] = walls4();
      if (cat === 'area') { const w = Math.min(p.w, x1 - x0), l = Math.min(p.l, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, id = layArea({ x0: r3(cx - w / 2), x1: r3(cx + w / 2), z0: r3(cz - l / 2), z1: r3(cz + l / 2) }, { kind: p.kind, color: p.color }, used); if (!id) return; sel = null; part = 'hard'; solid = false; flat.setMode('floor'); flat.pickArea(id); outline(); return paint(); }
      const id = newId('add'), s = loftOf(p).shape, a = around(s), w = a[1] - a[0], l = a[3] - a[2]; if (w > x1 - x0 + 0.02 || l > z1 - z0 + 0.02) return toast('这间房放不下这个阁楼', 4000);
      change(() => { const o = own(); (o.added = o.added || []).push({ ...p, id, x: r3((x0 + x1) / 2 - (a[0] + a[1]) / 2), y: 0, z: r3((z0 + z1) / 2 - (a[2] + a[3]) / 2), r: 0 }); used(); });
      drawOn(id);
    } });
  let lib = null; // made last, when all it borrows is there
  const storeBtn = (fn) => (lib ? btn('收进库', fn) : null);
  function addOwn({ name, cat, model, photo: shot, gift, deco }) {
    const id = newId(area.id === 'home' ? 'add' : area.id + '-add'), [x, y, z] = plan.put;
    if (cat === 'wall' && plan.fixed) cat = 'top';
    change(() => { const o = own(); (o.added = o.added || []).push({ id, kind: 'own', name, cat, model, ...(shot ? { photo: shot } : {}), ...(gift ? { gift } : {}), ...(deco ? { deco: true } : {}), x, y, z, r: 0 }); const words = shot ? null : wordsOf(name, gift); if (words) draft.content = { ...draft.content, [id]: words }; });
    setPlace(itemOf(id), cat, true);
    select({ type: 'item', id }, true);
    toast(shot || gift ? '摆好了，按住它可以拖到别处，记得点保存' : '做好了，按住它拖到你要的地方', 4000);
  }
  function setPlace(it, cat, first = false) { // on the floor, on something, or on a wall
    const [x, y, z] = plan.put, table = cat === 'top' && tableTop(), wall = cat === 'wall' && wallSpot(it);
    const go = () => {
      const e = entry(it); e.cat = cat; delete e.on;
      if (table) putOn(it, table); else Object.assign(e, wall || { x, y, z, r: 0 });
    };
    if (first) { go(); show(); } else { change(go); select({ type: 'item', id: it.id }, true); }
  }

  /* ---------------- pets ---------------- */
  const everyPet = () => draft.pets || usualPets(), pets = () => everyPet().filter((p) => !p.gone);
  const isDeco = (it) => isOn('deco') && !!entry0(it).deco;
  const entry0 = (it) => (it.added ? here().added?.find((a) => a.id === it.id) : here().items?.[it.id]) || {};
  const petOf = (id) => pets().find((p) => p.id === id);
  const patchPet = (id, patch, tag) => change(() => { draft.pets = clone(everyPet()).map((p) => (p.id === id ? { ...p, ...patch } : p)); }, tag);
  function addPet(p) {
    const id = newId('pet');
    change(() => { draft.pets = [...clone(everyPet()), { id, ...p }]; });
    tab = 'pet'; adding = false; petId = id; paint();
    toast('来了！保存以后它会在家里到处走', 4000);
  }
  function petName(p) { return p.name || (p.kind === 'own' ? '我的宠物' : PETS[p.kind].styles.find((s) => s[0] === p.style)?.[1] || PETS[p.kind].name); }
  const picPet = (p) => thumbs.img(`p:${p.kind}:${p.style || p.id}`, () => buildPet({ ...p, scale: 1 }));
  function petList() {
    const cards = pets().map((p) => card(picPet(p), petName(p), { onpick: () => { petId = p.id; paint(); } }));
    if (pets().length < MAX_PETS) cards.unshift(h('button', { type: 'button', class: 're-add', 'aria-label': '加一只宠物', onclick: () => { adding = true; paint(); } }, h('b', {}, '＋'), '加一只'));
    return [h('p', { class: 're-hint' }, pets().length ? '点一只来改名字和样子。' : '还没有宠物。点 ＋ 选一只，或者拍照照着做。'), h('div', { class: 're-grid' }, cards),
      ...lately(everyPet().filter((p) => p.gone && waits(p)).map((p) => backCard(picPet(p), petName(p), p, () => { if (pets().length >= MAX_PETS) return toast(T`最多养 ${MAX_PETS} 只`, 4000); patchPet(p.id, { gone: undefined }); paint(); })))];
  }
  function petAddView() {
    return [h('div', { class: 're-title' }, btn('‹ 返回', () => { adding = false; paint(); }), h('b', {}, '加一只宠物')),
      photo ? h('p', { class: 're-hint' }, '拍照：全身都在画面里，侧面最好认。最多 3 张，不同角度更像。') : null,
      h('div', { class: 're-grid' }, photo ? [...photoCard('pet', '拍照，做成我家的'), wordsCard('pet')] : null, Object.entries(PETS).flatMap(([kind, k]) => k.styles.map(([style, name]) => card(picPet({ kind, style }), name, { onpick: () => addPet({ kind, style, name: '' }) }))))].filter(Boolean);
  }
  function petView(p) {
    const P = () => petOf(p.id) || p, name = h('input', { type: 'text', maxlength: '24', value: p.name || '', placeholder: petName({ ...p, name: '' }), 'aria-label': '名字' });
    name.addEventListener('input', () => patchPet(p.id, { name: name.value.trim() }, p.id + 'name'));
    const shy = (v, label) => h('button', { type: 'button', class: !!P().shy === v ? 'on' : '', 'aria-pressed': String(!!P().shy === v), onclick: () => { patchPet(p.id, { shy: v }); paint(); } }, label);
    return [h('div', { class: 're-title' }, btn('‹ 全部', () => { petId = ''; paint(); }), h('b', {}, petName(p))),
      p.kind === 'own' ? null : stylePicker(PETS[p.kind].styles, p.style, (s) => picPet({ kind: p.kind, style: s }), (s) => { patchPet(p.id, { style: s }); paint(); }),
      h('div', { class: 're-content' }, h('label', { class: 're-field', style: { marginTop: '0' } }, h('span', {}, '名字'), name),
        h('div', { class: 're-pair', style: { marginTop: '10px' } }, shy(false, '亲人'), shy(true, '怕生')), h('p', { class: 're-hint' }, p.shy ? '客人摸它会吓跑，多来几次才熟。对你一直很好。' : '谁来都给摸。')),
      h('div', { class: 're-nums' }, row('大小', '%', 5, () => (P().scale || 1) * 100, (v) => patchPet(p.id, { scale: clamp(v / 100, 0.5, 2) }, p.id + 'scale'))),
      h('div', { class: 're-row' }, btn('删除', () => { patchPet(p.id, { gone: Date.now() }); petId = ''; paint(); }, 'warn'), storeBtn(() => { const { id, gone, ...piece } = clone(petOf(p.id) || p); petId = ''; lib.putHard({ id: newId('lib'), name: petName(p), cat: 'pet', piece }, () => { draft.pets = clone(everyPet()).filter((q) => q.id !== id); }); }))].filter(Boolean);
  }
  function makingView() {
    return [h('div', { class: 're-making', role: 'status' }, making.url ? h('img', { src: making.url, alt: '' }) : null, h('b', {}, making.step === 'look' ? '正在写一段描述给你核对…' : making.what === 'edit' ? '正在照你说的改…' : making.what === 'land' ? '正在搭周围的风景…' : making.what === 'pet' ? '正在捏它…' : '正在做这件东西…'), h('i', {}),
      h('p', { class: 're-hint' }, making.step === 'look' ? '一般十几秒。' : making.what === 'land' ? '大概要一两分钟，先别关掉。' : '大概要半分钟到一分钟，先别关掉。'), making.tips ||= tipBox('making'), btn('取消', () => { making = null; paint(); }))];
  }

  function addOpening(kind, on = null, look = true, at = null, like = null, more = () => {}) { // at: how far along the wall `on` · like: one out of the library
    const walls = room.outer().filter((w) => !on || w.id === on).filter((w) => (w.style || 'wall') === 'wall' || (kind === 'door' && w.style !== 'none')).sort((a, b) => (b.full.visible - a.full.visible) || b.len - a.len);
    const base = like || (kind === 'door' ? { w: 0.82, sill: 0, h: 1.95, style: on && innerOf(on) ? 'open' : 'wood' } : { w: 0.7, sill: 0.95, h: 0.9, style: 'two', curtain: false });
    const id = newId(kind === 'door' ? 'door' : 'win'), list = clone(openings());
    for (const w of walls) {
      const o = room.fit({ id, wall: w.id, kind, u: at ?? w.len / 2, ...base }, list);
      if (!o || o.w < base.w * 0.8) continue;
      change(() => { own().openings = [...list, o]; more(); });
      return select({ type: 'opening', id }, look);
    }
    toast(on ? '这面墙放不下了，先把它拉长一点' : '墙上没有空位了，先收起一扇');
  }
  function addInner(mid = null, like = null, more = () => {}) { // mid: [x, z] its middle · like: one out of the library
    if (innerWalls().length >= MAX_INNER) return toast(T`最多加 ${MAX_INNER} 面墙`);
    const id = newId('in'), shape = plan.flat(room.size).rooms[0].shape, xs = shape.map((p) => p[0]), zs = shape.map((p) => p[1]);
    room.root.updateMatrixWorld(true);
    const at = room.root.getWorldPosition(new THREE.Vector3()), taken = [...room.items.values()].filter((i) => i.cat === 'floor' && !i.parent && room.shown(i)).map((i) => room.boxOf(i).applyMatrix4(i.body.matrixWorld)).filter((b) => b.max.y - b.min.y > 0.05).map((b) => [b.min.x - at.x, b.max.x - at.x, b.min.z - at.z, b.max.z - at.z]);
    let { a, b } = mid ? { a: inside([mid[0] - 0.7, mid[1]]), b: inside([mid[0] + 0.7, mid[1]]) } : firstPlace([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], taken);
    if (like) { const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], room1 = Math.abs(d[0]) > 0.5 ? box[1] - box[0] : box[3] - box[2], half = Math.min(like.len, room1) / 2;
      for (const k of [0, 1]) if (Math.abs(d[k]) > 0.5) c[k] = clamp(c[k], box[k * 2] + half, box[k * 2 + 1] - half); a = [r3(c[0] - d[0] * half), r3(c[1] - d[1] * half)]; b = [r3(c[0] + d[0] * half), r3(c[1] + d[1] * half)]; }
    change(() => { const o = own(), holes = (like?.openings || []).map((q) => ({ ...q, id: newId(q.kind === 'door' ? 'door' : 'win'), wall: id })); o.inner = [...clone(here().inner || []), { id, a, b, ...(like?.half ? { half: true } : {}) }]; if (holes.length) o.openings = [...clone(openings()), ...holes]; more(); });
    select({ type: 'wall', id }, !planned());
    toast('墙加好了。拖墙能挪，拖两头的圆点能改长短和方向', 5000);
  }
  function dropInner(id, keep = false) { // its doors go with it; what hung there is put away · keep: into the library
    const off = hung(id), item = keep && wallItem(newId('lib'), innerOf(id), clone(openings().filter((x) => x.wall === id)));
    sel = null;
    const go = () => { const o = own(); o.inner = clone(here().inner || []).filter((i) => !(keep && i.id === id)).map((i) => (i.id === id ? { ...i, gone: Date.now(), had: clone(openings().filter((x) => x.wall === id)), hung: off.map(({ it }) => it.id) } : i)); if (o.openings) o.openings = o.openings.filter((x) => x.wall !== id); for (const { it } of off) entry(it).off = true; };
    if (keep) lib.putHard(item, go); else change(go);
    outline(); paint();
    if (off.length) toast(T`那面墙上挂的 ${off.length} 件先取下来了，在「墙上的」最下面能放回去`, 4500);
  }
  function backInner({ gone, had = [], hung: hangs = [], ...i }) { // with its doors and windows and what hung on it
    if (innerWalls().length >= MAX_INNER) return toast(T`最多加 ${MAX_INNER} 面墙`);
    change(() => {
      const o = own(); o.inner = [...clone(here().inner).filter((w) => w.id !== i.id), i];
      if (had.length) o.openings = [...clone(openings()), ...had];
      for (const id of hangs) { const it = itemOf(id), e = it && entry(it); if (e?.off && !e.gone) delete e.off; }
    });
    select({ type: 'wall', id: i.id }, !planned());
  }
  /* ---- floors (floors.js) ---- */
  function putStairs(at0 = null) { // against a wall, where it covers the least; it may be moved afterwards
    const b = plan.flat(room.size).rooms[0].shape, xs = b.map((p) => p[0]), zs = b.map((p) => p[1]), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], W = 0.74, L = 1.78;
    room.root.updateMatrixWorld(true);
    const at = room.root.getWorldPosition(new THREE.Vector3()), taken = [...room.items.values()].filter((i) => !i.parent && room.shown(i)).map((i) => room.boxOf(i).applyMatrix4(i.body.matrixWorld).translate(at.clone().negate())).filter((q) => q.max.y - q.min.y > 0.05);
    let best = null;
    for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const [hw, hl] = Math.abs(Math.sin(r)) > 0.5 ? [L / 2, W / 2] : [W / 2, L / 2];
      for (let x = x0 + hw; x <= x1 - hw + 0.001; x += 0.1) for (let z = z0 + hl; z <= z1 - hl + 0.001; z += 0.1) {
        const wall = Math.min(x - hw - x0, x1 - x - hw, z - hl - z0, z1 - z - hl), front = [x + Math.sin(r) * (L / 2 + 0.3), z + Math.cos(r) * (L / 2 + 0.3)], top = [x - Math.sin(r) * (L / 2 + 0.35), z - Math.cos(r) * (L / 2 + 0.35)];
        const hit = taken.reduce((n, q) => n + Math.max(0, Math.min(x + hw, q.max.x) - Math.max(x - hw, q.min.x)) * Math.max(0, Math.min(z + hl, q.max.z) - Math.max(z - hl, q.min.z)), 0);
        const shut = [front, top].reduce((n, [px, pz]) => n + (px < x0 || px > x1 || pz < z0 || pz > z1 ? 1 : 0), 0); // one must be able to get on and off
        const windows = room.openings.some((o) => { if (o.off || o.kind !== 'door') return false; const w = room.wallById(o.wall), px = w.a[0] + w.dir[0] * o.u, pz = w.a[1] + w.dir[1] * o.u; return Math.abs(px - x) < hw + 0.5 && Math.abs(pz - z) < hl + 0.5; });
        const score = hit * 6 + shut * 3 + wall * 1.5 + (windows ? 2 : 0);
        if (!best || score < best.score) best = { score, x: r3(x), z: r3(z), r: r3(r) };
      }
    }
    const id = newId('add');
    (own().added = own().added || []).push({ id, kind: 'stairs', style: 'wood', x: best?.x ?? plan.put[0], y: 0, z: best?.z ?? plan.put[2], r: best?.r ?? 0, ...(at0 ? { x: r3(at0[0]), z: r3(at0[1]) } : {}) });
    return id;
  }
  const stairsHere = () => [...room.items.values()].find((i) => i.kind === 'stairs' && room.shown(i));
  async function addFloor() {
    if (busy) return;
    const why = floors.full();
    if (why) return toast(why, 4000);
    if (!stairsHere()) change(putStairs);
    busy = true; paintHead();
    let id = null;
    try { await save(tidy(clone(draft))); saved = JSON.stringify(draft); await carryNotes(); id = await floors.add(); } catch (e) { console.warn(e); toast('没存上，再试一次', 4000); }
    busy = false;
    if (!id) return paint();
    sessionStorage.setItem('cm-new', 'floor'); close(true); floors.go(id);
  }
  function floorView() {
    if (!floors || area.id !== 'home') return null;
    const up = floors.above(), down = floors.below()[0], go = (id) => { if (dirty()) return toast('先保存或者退出现在的改动', 4000); close(true); floors.go(id); };
    return [h('h4', { class: 're-h' }, '楼层'),
      isOut() && !up ? h('p', { class: 're-hint' }, '户外的场景上面不能加楼层。') : null,
      up ? h('div', { class: 're-title' }, h('b', {}, floors.name(up.id)), btn('去楼上', () => go(up.id))) : null,
      up && !stairsHere() ? h('button', { type: 'button', class: 're-add re-wide', onclick: () => { let id; change(() => { id = putStairs(); }); select({ type: 'item', id }, !planned()); } }, h('b', {}, '＋'), '放一座楼梯') : null,
      !up && !isOut() ? h('button', { type: 'button', class: 're-add re-wide', onclick: addFloor }, h('b', {}, '＋'), '往上加一层') : null,
      down ? h('div', { class: 're-title' }, h('b', {}, floors.name(down)), btn('去楼下', () => go(down))) : null,
      h('p', { class: 're-hint' }, up ? '点房间里的楼梯就能上楼。不想要这一层，去楼上，点下面那排里它的名字，选「删除这个场景」。' : isOut() ? null : '会自动放一座楼梯，楼上是一间一样大的空房间，随你布置。现在的改动会一起保存。')];
  }
  function innerList() {
    const cards = innerWalls().map((i) => card(picWall(i), wallName(i.id), { onpick: () => select({ type: 'wall', id: i.id }, true) }));
    cards.unshift(h('button', { type: 'button', class: 're-add', onclick: addInner }, h('b', {}, '＋'), '加一面墙'));
    return [h('h4', { class: 're-h' }, '房间里的墙'), h('p', { class: 're-hint' }, '在屋子中间隔出小房间。挡住视线的时候，墙会自己变矮。'), h('div', { class: 're-grid' }, cards), lately(innerGone().filter(waits).map((i) => backCard(picWall(i), '隔墙', i, () => backInner(i)))), floorView()].flat(3).filter(Boolean);
  }
  function wallView(i0) {
    const id = i0.id, I = () => innerOf(id) || i0, mid = () => [(I().a[0] + I().b[0]) / 2, (I().a[1] + I().b[1]) / 2], angle = () => Math.atan2(I().b[1] - I().a[1], I().b[0] - I().a[0]);
    const from = (c, r, len) => ({ a: [c[0] - Math.cos(r) * len / 2, c[1] - Math.sin(r) * len / 2], b: [c[0] + Math.cos(r) * len / 2, c[1] + Math.sin(r) * len / 2] });
    const slide = (k) => (v) => { const b = bounds(), by = v / 100 - mid()[k], p = [I().a[k], I().b[k]], [lo, hi] = k ? [b.z0, b.z1] : [b.x0, b.x1], d = clamp(by, lo - Math.min(...p), hi - Math.max(...p)), to = (q) => q.map((n, j) => (j === k ? r3(n + d) : n)); changeInner(id, { a: to(I().a), b: to(I().b) }, id + 'at' + k); };
    const tall = (half, label) => h('button', { type: 'button', class: !!I().half === half ? 'on' : '', 'aria-pressed': String(!!I().half === half), onclick: () => { if (!!I().half !== half) { patchInner(id, { half }); paint(); } } }, label);
    return [titleRow(wallName(id)), h('div', { class: 're-pair' }, tall(false, '整面墙'), tall(true, '矮墙')),
      h('p', { class: 're-hint', style: { marginTop: '8px' } }, '按住墙拖能挪位置，按住两头的圆点能改长短和方向。'),
      h('div', { class: 're-nums' }, row('长', 'cm', 5, () => lengthOf(I()) * 100, (v) => { const r = angle(), len = clamp(v / 100, SHORTEST, 9); changeInner(id, { b: [I().a[0] + Math.cos(r) * len, I().a[1] + Math.sin(r) * len] }, id + 'len'); }),
        row('左右', 'cm', 1, () => mid()[0] * 100, slide(0)), row('前后', 'cm', 1, () => mid()[1] * 100, slide(1)),
        row('转角', '°', 5, () => (Math.round((angle() / DEG) * 10) / 10 + 360) % 180, (v) => changeInner(id, from(mid(), v * DEG, lengthOf(I())), id + 'r'))),
      h('div', { class: 're-row' }, i0.half ? null : btn('＋ 门', () => addOpening('door', id)), i0.half ? null : btn('＋ 窗', () => addOpening('window', id)), btn('转 90°', () => changeInner(id, from(mid(), angle() + Math.PI / 2, lengthOf(I())))), storeBtn(() => dropInner(id, true)), btn('删除', () => dropInner(id), 'warn'))];
  }
  function remove(what = sel) {
    if (what.type === 'opening') { sel = null; patchOpening(what.id, { off: true, gone: Date.now() }); outline(); return paint(); }
    if (what.type === 'item' && itemOf(what.id).kind === 'stairs' && floors?.above()) toast('楼梯拿走了。楼上还在，从下面那排场景能过去', 4500);
    const it = itemOf(what.id), on = riders(it), left = [...room.items.values()].filter((i) => i.parent === it && i.own); // what belongs to it goes and comes with it
    for (const i of left) i.group.getWorldPosition(i.drop = new THREE.Vector3());
    sel = null;
    change(() => {
      Object.assign(entry(it), { off: true, gone: Date.now() });
      for (const { it: i, p } of on?.list || []) entry(i).y = r3(plan.ground(p.x, p.z)); // the loft is gone: down to the floor
      for (const i of left) { const p = room.root.worldToLocal(i.drop), e = entry(i); Object.assign(e, { x: r3(p.x), y: r3(plan.ground(p.x, p.z)), z: r3(p.z), r: r3(room.turn(i)) }); delete e.on; } // what stood on it stands on the floor now
    });
    outline(); paint();
  }

  /* ---------------- small pictures ---------------- */
  const thumbs = (() => {
    const cache = new Map(), queue = [];
    let gl = null, sc, cam;
    function draw(make) {
      if (!gl) {
        gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        gl.setSize(160, 120, false);
        sc = new THREE.Scene(); cam = new THREE.PerspectiveCamera(28, 160 / 120, 0.01, 60);
        sc.add(new THREE.HemisphereLight('#fff6e8', '#8a7766', 2.4));
        const k = new THREE.DirectionalLight('#fff1dc', 2.2); k.position.set(2, 4, 3); sc.add(k);
      }
      const g = make();
      sc.add(g); g.updateMatrixWorld(true);
      const s = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
      cam.position.copy(s.center).add(new THREE.Vector3(0.75, 0.6, 1).normalize().multiplyScalar(Math.max(0.05, s.radius) / Math.sin(14 * DEG) * 0.95));
      cam.lookAt(s.center);
      gl.render(sc, cam);
      sc.remove(g);
      return gl.domElement.toDataURL();
    }
    return {
      img(key, make) {
        const el = h('img', { alt: '', class: 're-pic' });
        if (cache.has(key)) el.src = cache.get(key); else queue.push([key, make, el]);
        return el;
      },
      step() { // two a frame, so the room stays smooth
        for (let i = 0; i < 2 && queue.length; i++) {
          const [key, make, el] = queue.shift();
          if (!el.isConnected) continue;
          if (!cache.has(key)) cache.set(key, draw(make));
          el.src = cache.get(key);
        }
      },
      forget: () => cache.clear(),
      stop() { queue.length = 0; if (gl) { gl.dispose(); gl.forceContextLoss(); gl = null; } },
    };
  })();
  const hashOf = (s = '') => { let n = 0; for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) | 0; return n; };
  const pieceGroup = (it) => { const g = new THREE.Group(), b = it.body.clone(true); b.traverse((o) => { if (o.userData.thing) o.visible = false; }); g.add(b); return g; };
  const picItem = (it) => thumbs.img(`i:${it.id}:${it.style}:${hashOf(it.redone)}`, () => pieceGroup(it));
  const picKind = (kind, style, params, id = '') => thumbs.img(`k:${kind}:${style}:${id}`, () => { const g = new THREE.Group(); buildKind(g, kind, style, params); return g; });
  const picWall = (i) => thumbs.img(`w:${!!i.half}:${Math.round(lengthOf(i) * 4)}`, () => wallGroup(lengthOf(i), i.half));
  function floorGroup({ kind, color, w, l }) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, l), groundOf(kind, color)[0]); g.add(m); return g; }
  function wallGroup(len, half) {
    const g = new THREE.Group(), list = [];
    addWall(g, list, { a: [0, 0], b: [len, 0], center: [len / 2, 1], material: room.walls.find((w) => w.id)?.material || mat('#8b6448'), top: () => (half ? 1 : 2.2), openings: [] });
    list[0].stub.visible = false;
    return g;
  }
  const picOpening = (o) => thumbs.img(`o:${o.kind}:${o.style}:${o.w}:${o.h}:${o.curtain}`, () => openingGroup(o));
  function openingGroup(o) {
    const g = new THREE.Group(), list = [], len = o.w + 0.5, sill = o.kind === 'door' ? 0 : 0.25;
    addWall(g, list, { a: [0, 0], b: [len, 0], center: [len / 2, 1], material: mat('#8b6448'), top: () => sill + o.h + 0.22, openings: [{ kind: o.kind, u0: 0.25, u1: 0.25 + o.w, sill, head: sill + o.h, style: o.style, curtain: o.curtain }] });
    list[0].stub.visible = false;
    return g;
  }

  /* ---------------- the panel ---------------- */
  const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: 're-btn ' + cls, onclick }, label);
  const undoBtn = btn('撤销', doUndo), saveBtn = btn('保存', doSave, 'main');
  const head = h('div', { class: 're-head' }), body = h('div', { class: 're-body' });
  const root = h('section', { class: 're', 'aria-label': '编辑房间', hidden: true }, head, body);
  document.body.append(root);

  function paintHead() { undoBtn.disabled = !undo.length || busy || !!making; saveBtn.disabled = !dirty() || busy || !!making; saveBtn.textContent = busy ? T('保存中…') : T('保存'); }
  function paint() {
    paintHead();
    rows = [];
    if (part === 'around' && !planned()) part = 'soft';
    if (planned() && open) { if (part !== 'hard') flat.setMode('flat'); else if (flat.mode === 'flat') flat.setMode('hard'); }
    const drawn = open && !adding && !making && (planned() ? part === 'hard' && !solid : tab === 'house' && !sel && part !== 'lib');
    if (flat.mode === 'hard' && sel?.type !== 'edge') flat.pickEdge(null);
    if (drawn) flat.show(room); else flat.hide();
    root.classList.toggle('drawn', drawn);
    head.replaceChildren(...(leaving
      ? [h('b', {}, '有改动还没保存'), h('span', { class: 're-gap' }), btn('继续编辑', () => { leaving = false; paint(); }), btn('不保存，退出', () => close(true), 'warn')]
      : [h('b', {}, area.title), h('span', { class: 're-gap' }), undoBtn, btn('退出', () => close()), saveBtn]));
    if (open) showPets(tab === 'pet' && part === 'soft');
    const pet = tab === 'pet' && part === 'soft' && petOf(petId);
    body.replaceChildren(...(making ? makingView() : adding ? (order?.what === 'edit' ? adjustView() : order ? orderView() : tab === 'pet' ? petAddView() : addView()) : part === 'lib' && lib && !sel ? [parts2(), ...lib.view()] : part === 'around' && !sel ? [parts2(), ...outsideView()] : part === 'hard' && planned() ? hardView() : sel ? detailView() : pet ? petView(pet) : listView()));
    body.scrollTop = 0;
  }

  function card(pic, name, { onpick, ondelete, opens = false }) {
    return h('div', { class: 're-card' },
      h('button', { type: 'button', class: 're-pick', 'data-tap': '选一件东西或款式', onclick: onpick }, pic, h('span', {}, name)),
      opens ? h('i', { class: 're-opens' }, '能点') : null,
      ondelete ? h('button', { type: 'button', class: 're-del', 'data-tap': '删除一件东西', 'aria-label': T`删除${name}`, onclick: ondelete }, '×') : null);
  }
  function openingName(o) {
    const same = openings().filter((q) => q.wall === o.wall && q.kind === o.kind).sort((a, b) => a.u - b.u);
    return wallName(o.wall) + (same.length > 1 ? ` ${same.findIndex((q) => q.id === o.id) + 1}` : '');
  }
  /* ---- indoors or outdoors, what stands on each side, what lies around ---- */
  const sideOf = (id) => draft.sides?.[id] || plan.sides?.[id] || 'wall', sideIds = () => Object.keys(plan.wallNames), isOut = () => !!plan.sides && sideIds().some((id) => sideOf(id) !== 'wall');
  const walled = () => innerWalls().length > 0 || !plan.sides || sideIds().some((id) => sideOf(id) === 'wall');
  function setSides(next) { // what hung on a wall that goes is put away, not thrown away
    const gone = sideIds().filter((id) => next[id] !== 'wall' && sideOf(id) === 'wall'), hung = [...room.items.values()].filter((it) => it.cat === 'wall' && room.shown(it) && gone.includes(room.wallOf(it)?.id));
    change(() => { draft.sides = next; for (const it of hung) entry(it).off = true; });
    paint();
    if (hung.length) toast(T`那面墙上挂的 ${hung.length} 件先取下来了，在「墙上的」最下面能放回去`, 4500);
  }
  const chips = (list, now, pick) => h('div', { class: 're-chips' }, list.map(([id, name]) => h('button', { type: 'button', class: id === now ? 'on' : '', 'aria-pressed': String(id === now), onclick: () => { if (id !== now) pick(id); } }, name)));
  const inOut = () => { const all = (s) => Object.fromEntries(sideIds().map((id) => [id, s(id)])); return [h('h4', { class: 're-h' }, '室内还是户外'), chips([['in', '室内'], ['out', '户外']], isOut() ? 'out' : 'in', (v) => setSides(all((id) => (v === 'in' || id === 'north' ? 'wall' : 'rail')))), isOut() ? h('p', { class: 're-hint', style: { marginTop: '8px' } }, '点平面图上的一条边，能换成墙、栏杆或者空着。') : null]; };
  function outsideView() {
    const all = (s) => Object.fromEntries(sideIds().map((id) => [id, s(id)]));
    const said = draft.around || plan.around || 'grass', around = isAround(said) ? said : 'grass', mine = lands ? myLands() : [], own = mine.find(([id]) => id === around);
    const choose = (id) => { change(() => { draft.around = id; }); paint(); }, row = chips([...AROUND, ...mine], around, choose), gone = lands ? lands.gone().filter(waits) : [];
    const keep = async (what, then) => { if (busy) return; busy = true; paintHead(); try { await what(); then(); } catch (e) { console.warn(e); toast('没存上，再试一次', 4000); } busy = false; if (open) paint(); };
    if (lands && photo) row.append(h('button', { type: 'button', class: 're-plus', 'aria-label': '搭一个自己的周围', title: '搭一个自己的周围', onclick: () => (lands.full() ? toast(T`最多留 ${MAX_LANDS} 个自己的周围，先删掉一个`, 4000) : startOrder('land', [])) }, '＋'));
    return [
      plan.sides && !planned() ? [h('h4', { class: 're-h' }, '室内还是户外'), chips([['in', '室内'], ['out', '户外']], isOut() ? 'out' : 'in', (v) => setSides(all((id) => (v === 'in' || id === 'north' ? 'wall' : 'rail')))),
        isOut() ? sideIds().map((id) => h('div', { class: 're-side' }, h('span', {}, plan.wallNames[id]), chips(SIDE_STYLES, sideOf(id), (s) => setSides({ ...all(sideOf), [id]: s })))) : null] : null,
      h('h4', { class: 're-h' }, '周围是什么'), row, own ? h('button', { type: 'button', class: 'pn-link', onclick: () => keep(() => lands.remove(around), () => { change(() => { draft.around = 'grass'; }); toast('删掉了，下面能恢复', 4000); }) }, T`删除「${own[1]}」`) : null,
      gone.length ? [h('h4', { class: 're-h' }, '最近删除'), h('div', { class: 're-chips' }, gone.map((l) => h('button', { type: 'button', onclick: () => (lands.full() ? toast(T`最多留 ${MAX_LANDS} 个自己的周围，先删掉一个`, 4000) : keep(() => lands.back(l.id), () => choose(l.id))) }, l.name, h('small', {}, ' ' + leftText(l.gone)))))] : null, mapView(), joinView()].flat(4).filter(Boolean);
  }
  /* ---- the scene next door (joined.js); saved at once, it belongs to both scenes ---- */
  const SIDE = { north: '北边', west: '西边', east: '东边', south: '南边' };
  function joinView() {
    const others = joins && area.id === 'home' ? joins.all() : [];
    if (!others.length) return null;
    const now = joins.now(), set = async (id, next) => {
      if (busy) return;
      busy = true; paintHead();
      try { await joins.set(id, next); } catch (e) { console.warn(e); toast('没存上，再试一次', 4000); }
      busy = false; if (open) paint();
    };
    const free = (l) => joins.free().filter((s) => !now.some((x) => x !== l && x.here === s));
    const start = (id) => { const s = free(null); if (!s.length) return toast('四边都接满了，先断开一个', 4000); const here = s.includes('south') ? 'south' : s[0]; set(id, { here, there: '', shift: 0 }); };
    return [h('h4', { class: 're-h' }, '和别的场景连起来'), h('p', { class: 're-hint' }, '连起来以后，两边都能看到对方，中间开一道门，点一下就走过去。改了马上生效。'),
      others.map(({ id, name }) => {
        const l = now.find((x) => x.id === id), move = (d) => set(id, { ...l, shift: r3(clamp((l.along || 0) + d, -6, 6)) });
        return h('div', { class: 're-join' }, h('div', { class: 're-title' }, h('b', {}, name), btn(l ? '断开' : '连起来', () => (l ? set(id, null) : start(id)))),
          l ? [h('div', { class: 're-side' }, h('span', {}, '接在'), chips(free(l).map((s) => [s, SIDE[s]]), l.here, (here) => set(id, { ...l, here, shift: 0 }))),
            h('div', { class: 're-side' }, h('span', {}, '对方的'), chips(Object.entries(SIDE), l.there, (there) => set(id, { ...l, there, shift: 0 }))),
            h('div', { class: 're-side' }, h('span', {}, '挪一挪'), h('div', { class: 're-chips' }, (['north', 'south'].includes(l.here) ? [[-0.3, '往西'], [0.3, '往东']] : [[-0.3, '往北'], [0.3, '往南']]).map(([d, n]) => h('button', { type: 'button', onclick: () => move(d) }, n))))] : null);
      })];
  }
  // the rooms of the house from above (scene-map.js); saved at once, it is about all of them
  function mapView() {
    const plan = area.id === 'home' ? map?.() : null;
    return plan && [h('h4', { class: 're-h' }, '和别的房间放在一起'), plan];
  }
  const remakeBar = () => {
    const bar = remake?.(area.id) || null;
    if (bar && photo) bar.prepend(h('button', { type: 'button', onclick: () => startAdjust() }, '让 AI 改一处'));
    return bar;
  };
  function listView() {
    const fits = (id) => (id === 'deco' ? isOn('deco') : id === 'pet' ? area.id === 'home' : photo && (id === 'top' || (id === 'wall' && !plan.fixed)) ? true : id === 'house' || id === 'inner' ? !plan.fixed : id === 'place' ? !plan.fixed || area.id === 'garden' : id === 'window' ? !plan.fixed && walled() : id === 'door' ? !plan.fixed : id === 'floor' || [...room.items.values()].some((it) => it.cat === id));
    const shown = TABS.filter(([id]) => fits(id) && !(planned() && ['house', 'inner', 'window', 'door', 'place'].includes(id)));
    if (!shown.some(([id]) => id === tab)) tab = shown[0][0];
    const tabs = h('div', {}, planned() || lib ? parts2() : null, remakeBar(), h('div', { class: 're-tabs' }, shown.map(([id, name]) => h('button', { type: 'button', class: id === tab ? 'on' : '', onclick: () => { tab = id; petId = ''; paint(); } }, name))));
    const keep = (fn) => { const y = body.scrollTop; fn(); paint(); body.scrollTop = y; };
    let cards, gone = [];
    if (tab === 'house') return [tabs, ...houseView()];
    if (tab === 'place') return [tabs, ...outsideView()];
    if (tab === 'inner') return [tabs, ...innerList()];
    if (tab === 'pet') return [tabs, ...petList()];
    if (tab === 'window' || tab === 'door') {
      const some = openings().filter((o) => o.kind === tab && (sideOf(o.wall) === 'wall' || (tab === 'door' && sideOf(o.wall) !== 'none')));
      gone = some.filter((o) => o.off && !o.away && waits(o)).map((o) => backCard(picOpening(o), openingName(o), o, () => { if (patchOpening(o.id, { off: false, gone: undefined })) select({ type: 'opening', id: o.id }, true); }));
      cards = some.filter((o) => !o.off).map((o) => card(picOpening(o), openingName(o), {
        onpick: () => select({ type: 'opening', id: o.id }, true), ondelete: () => keep(() => remove({ type: 'opening', id: o.id })),
      }));
      cards.unshift(h('button', { type: 'button', class: 're-add', onclick: () => addOpening(tab) }, h('b', {}, '＋'), tab === 'door' ? '加一扇门' : '加一扇窗'));
    } else {
      const some = [...room.items.values()].filter((it) => (tab === 'deco' ? isDeco(it) : it.cat === tab && !isDeco(it)) && !builtInHere(it) && !entry0(it).away), mark = (it) => (it.added ? here().added?.find((a) => a.id === it.id) : here().items?.[it.id]) || {}, isOff = (it) => room.pose(it, here()).off;
      gone = some.filter((it) => isOff(it) && waits(mark(it))).map((it) => backCard(picItem(it), it.name, mark(it), () => { putBack(it); select({ type: 'item', id: it.id }, true); }));
      cards = some.filter((it) => !isOff(it)).map((it) => card(picItem(it), it.name, { opens: isOpenable(it), onpick: () => select({ type: 'item', id: it.id }, true), ondelete: () => keep(() => remove({ type: 'item', id: it.id })) }));
      if (tab === 'floor' || tab === 'deco' || photo) cards.unshift(h('button', { type: 'button', class: 're-add', onclick: () => { adding = true; paint(); } }, h('b', {}, '＋'), '加一件'));
    }
    return [tabs, h('p', { class: 're-hint' }, '点一件来改，或者直接点房间里的东西。点 × 删除，标着「能点」的可以打开。'), h('div', { class: 're-grid' }, cards), ...lately(gone),
      h('div', { class: 're-row' }, btn(T`${area.name}全部恢复原样`, () => { change(() => { draft = asBuilt(); }); checkSel(); paint(); toast('已恢复原样，可以撤销'); }))];
  }
  const builtInHere = (it) => planned() && builtIn(it);
  /* ---- 硬装 and 软装 (design). 硬装 is one floor plan: size, walls, doors, windows, floors, lofts and stairs are all changed on it. ---- */
  const parts2 = () => { const b = (id, name) => h('button', { type: 'button', class: part === id ? 'on' : '', 'aria-pressed': String(part === id), 'data-tap': { hard: '硬装', around: '场景' }[id] || '软装', onclick: () => { if (part === id) return; part = id; solid = false; sel = null; petId = ''; lib?.open(); flat.setMode(id === 'hard' ? 'hard' : 'flat'); outline(); paint(); } }, name); const l = lib && b('lib', '我的库'); return h('div', { class: 're-pair re-parts' + (planned() ? { 3: ' re-three', 4: ' re-four' }[3 + !!l] || '' : '') }, planned() ? [b('around', '场景'), b('hard', '硬装')] : null, b('soft', planned() ? '软装' : '这间'), l); };
  const plusCard = (label, fn, sign = '＋') => h('button', { type: 'button', class: 're-add', onclick: fn }, h('b', {}, sign), label);
  const toPlan = (m = 'hard') => { sel = null; solid = false; flat.setMode(m); outline(); paint(); };
  function buildAt(kind, spot) { // spot: where one tapped; without one it finds a place itself
    solid = false;
    if (kind === 'door' || kind === 'window') {
      if (!spot?.wall) return addOpening(kind, null, false);
      return addOpening(kind, spot.wall, false, spot.u);
    }
    if (kind === 'wall') return addInner(spot && [spot.x, spot.z]);
    if (kind === 'stairs') { let id; change(() => { id = putStairs(spot && [spot.x, spot.z]); }); return select({ type: 'item', id }); }
    toPlan(kind);
    if (kind === 'loft') { loftTool = 'draw'; paint(); }
  }
  const lowestEdge = (s) => plan.flat(room.size).edges.find((e) => e.id === s.id);
  function hardView() {
    const bar = parts2(), back = btn('‹ 平面图', () => toPlan());
    if (sel?.type === 'spot') return [bar, h('div', { class: 're-title', style: { marginTop: '10px' } }, back, h('b', {}, '在这里加')), h('div', { class: 're-grid' }, plusCard('墙', () => buildAt('wall', sel)), stairsHere() && area.id === 'home' ? null : plusCard('楼梯', () => buildAt('stairs', sel)), area.id === 'home' ? plusCard('一块地板', () => buildAt('floor')) : null, area.id === 'home' && drawLofts ? plusCard('阁楼', () => buildAt('loft')) : null)];
    if (sel?.type === 'edge') {
      const e = lowestEdge(sel), wall = sel.wall && room.wallById(sel.wall), kind = wall?.style || 'wall', all = (s) => Object.fromEntries(sideIds().map((id) => [id, s(id)]));
      const long = e?.key && row(e.keyName || T`${e.name} 长`, 'cm', 1, () => room.size[e.key] * 100, (v) => { const [a, b] = plan.limits(room.size, e.key), m = clamp(v / 100, a, b); if (Math.abs(m - v / 100) > 0.0005) toast(T`现在最多能在 ${Math.round(a * 100)} 到 ${Math.round(b * 100)} 之间`); setSize({ ...room.size, [e.key]: m }, e.key); flat.refresh(); });
      return [bar, h('div', { class: 're-title', style: { marginTop: '10px' } }, back, h('b', {}, (wall && plan.wallNames[wall.id]) || e?.name || '')),
        h('p', { class: 're-hint' }, '按住这面墙拖，房间就变大变小，家具和门窗跟着走。'), long ? h('div', { class: 're-nums' }, long) : null,
        wall && kind !== 'none' ? h('div', { class: 're-grid', style: { marginTop: '10px' } }, kind === 'wall' ? plusCard('窗户', () => buildAt('window', sel)) : null, plusCard('门', () => buildAt('door', sel))) : null,
        area.id === 'home' && plan.sides && wall && sideIds().includes(wall.id) ? h('div', { class: 're-side' }, h('span', {}, '这一边'), chips(SIDE_STYLES, sideOf(wall.id), (s) => setSides({ ...all(sideOf), [wall.id]: s }))) : null].flat().filter(Boolean);
    }
    if (sel) return [bar, h('div', { style: { height: '10px' } }), ...detailView()];
    if (flat.mode === 'floor') return [bar, h('div', { class: 're-title', style: { marginTop: '10px' } }, back, h('b', {}, '地板')), ...floorsView()];
    if (flat.mode === 'loft') return [bar, h('div', { class: 're-title', style: { marginTop: '10px' } }, back, h('b', {}, '阁楼')), ...loftView()];
    const see = (m, label) => h('button', { type: 'button', class: !solid && flat.mode === m ? 'on' : '', 'aria-pressed': String(!solid && flat.mode === m), onclick: () => toPlan(m) }, label);
    const views = h('div', { class: 're-chips', style: { marginTop: '10px' } }, see('hard', '平面图'), see('side', '高度'), h('button', { type: 'button', class: solid ? 'on' : '', 'aria-pressed': String(solid), onclick: () => { solid = true; flat.setMode('hard'); paint(); } }, '立体'));
    if (flat.mode === 'side') { const e = flat.edge(); return [bar, views, ...houseView().slice(1), e ? null : h('p', { class: 're-hint' }, '这是从侧面看，拖上面的线改房顶多高。')].filter(Boolean); }
    const gone = [...innerGone().filter(waits).map((i) => backCard(picWall(i), '隔墙', i, () => backInner(i))), ...openings().filter((o) => o.off && !o.away && waits(o)).map((o) => backCard(picOpening(o), openingName(o), o, () => { if (patchOpening(o.id, { off: false, gone: undefined })) select({ type: 'opening', id: o.id }); })),
      ...[...room.items.values()].filter((it) => builtIn(it) && room.pose(it, here()).off).map((it) => [it, here().added?.find((a) => a.id === it.id) || {}]).filter(([, m]) => waits(m)).map(([it, m]) => backCard(picItem(it), it.name, m, () => { putBack(it); it.kind === 'loft' && !plan.fixed && area.id === 'home' ? drawOn(it.id) : select({ type: 'item', id: it.id }); }))];
    return [bar, views, h('p', { class: 're-hint', style: { marginTop: '8px' } }, solid ? '点房间里的墙、门、窗就能改，按住能拖。' : '点墙、门、窗、楼梯就能改，按住就能拖。点空的地方，能在那里加东西。'),
      h('div', { class: 're-grid' }, plusCard('墙', () => buildAt('wall')), plusCard('门', () => buildAt('door')), walled() ? plusCard('窗户', () => buildAt('window')) : null, area.id === 'home' ? plusCard('地板', () => buildAt('floor'), '▦') : null, area.id === 'home' && (drawLofts || loftsNow().length) ? plusCard('阁楼', () => buildAt('loft')) : null, stairsHere() && area.id === 'home' ? null : plusCard('楼梯', () => buildAt('stairs'))),
      ...(floorView() || []), plan.sides && area.id === 'home' ? inOut() : null, ...lately(gone),
      h('div', { class: 're-row' }, btn('尺寸恢复原样', () => { setSize(plan.original, 'reset'); lastTag = ''; flat.refresh(); paint(); }))].flat(3).filter(Boolean);
  }
  function houseView() {
    const e = flat.edge(), mode = (m, label) => h('button', { type: 'button', class: flat.mode === m ? 'on' : '', 'aria-pressed': String(flat.mode === m), onclick: () => { flat.setMode(m); paint(); } }, label);
    const exact = e?.key && row(e.keyName || T`${e.name} 长`, 'cm', 1, () => room.size[e.key] * 100, (v) => {
      const [a, b] = plan.limits(room.size, e.key), m = clamp(v / 100, a, b);
      if (Math.abs(m - v / 100) > 0.0005) toast(T`现在最多能在 ${Math.round(a * 100)} 到 ${Math.round(b * 100)} 之间`);
      setSize({ ...room.size, [e.key]: m }, e.key); flat.refresh();
    });
    const lofts = area.id === 'home' && (drawLofts || loftsNow().length); // one that is there can be changed
    const modes = h('div', { class: 're-pair' + (area.id === 'home' ? (lofts ? ' re-four' : ' re-three') : '') }, mode('flat', '大小'), area.id === 'home' ? mode('floor', '地板') : null, lofts ? mode('loft', '阁楼') : null, mode('side', '高度'));
    if (flat.mode === 'floor') return [modes, ...floorsView()];
    if (flat.mode === 'loft') return [modes, ...loftView()];
    return [modes,
      h('p', { class: 're-hint', style: { marginTop: '8px' } }, e ? '按住这条边拖，蓝色是会跟着变的尺寸。家具和门窗跟着墙走。' : '点一条边看它有多长，按住就能拖。量的是房间里面，墙到墙。'),
      exact ? h('div', { class: 're-nums' }, exact) : null,
      h('div', { class: 're-row' }, btn('尺寸恢复原样', () => { setSize(plan.original, 'reset'); lastTag = ''; flat.refresh(); paint(); }))].filter(Boolean);
  }
  // 装饰摆件 (ornaments.js): something only to look at, ready-made or by an AI
  function decoView() {
    const room4 = () => (here().added || []).filter((a) => a.kind === 'own' && !a.photo && !a.gone).length < MAX_OWN;
    const ready = ornaments().map((o) => card(thumbs.img('deco:' + o.name, () => drawPiece({ kind: 'own', model: o.model })), T(o.name), { onpick: () => (room4() ? addOwn({ ...clone(o), name: T(o.name), deco: true }) : toast(T`一个场景最多放 ${MAX_OWN} 件 AI 做的东西`, 4000)) }));
    return [h('div', { class: 're-title' }, btn('‹ 返回', () => { adding = false; paint(); }), h('b', {}, '加一件摆件')),
      photo ? [h('div', { class: 're-grid' }, photoCard('item', '拍照，照着做', true), wordsCard('item', true)), h('p', { class: 're-hint' }, '串门的 AI 只做形状。做好以后点几下，就能给它加上烟花、闪光这些特效。'), ...ownLast('用自己的 AI 做', () => { startOrder('item', [], true); if (order) ownWay(order, DECO_HINT); })] : null,
      h('h4', { class: 're-h' }, '现成的'), h('div', { class: 're-grid' }, ready)].flat().filter(Boolean);
  }
  const DECO_HINT = '比如：一座会喷水的小城堡，塔尖是金色的，周围飘着亮晶晶的星星，顶上放烟花';
  // What flies and shines around a piece (fx.js). One tap adds or takes away; the last one chosen can be set below.
  let fxAt = '';
  function fxView(it) {
    const now = fxOf(entry0(it)), set = (list, tag) => patchItem(it, { fx: list }, tag), cur = now.find((f) => f.kind === fxAt) || now[0];
    const add = (kind) => {
      if (now.length >= MAX_FX) return toast(T`一件东西最多 ${MAX_FX} 种特效`, 4000);
      const b = room.boxOf(it), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), half = Math.hypot(s.x, s.z) / 2, k = FX.find((f) => f[0] === kind), low = ['sparkle', 'fall', 'float', 'rise'].includes(kind);
      const size = { firework: k[3], fountain: Math.max(0.15, half * 0.8), rise: half * 0.8 }[kind] ?? half + 0.08, height = { firework: k[2], fountain: Math.max(0.3, s.y * 0.8), orbit: Math.max(0.03, s.y * 0.1) }[kind] ?? s.y + (kind === 'sparkle' ? 0.1 : 0.4);
      fxAt = kind; set([...now, { kind, at: [c.x, low ? b.min.y : kind === 'orbit' ? c.y : b.max.y - s.y * 0.05, c.z], colors: cur?.colors || PALETTES[0][1], height, size }]);
    };
    const tap = (kind) => { const has = now.find((f) => f.kind === kind), y = body.scrollTop; if (!has) add(kind); else if (has !== cur) fxAt = kind; else set(now.filter((f) => f !== has)); paint(); body.scrollTop = y; };
    const change1 = (p, tag) => set(now.map((f) => (f === cur ? { ...f, ...p } : f)), tag), live = () => fxOf(entry0(it)).find((f) => f.kind === cur.kind) || cur;
    const one = (k, label, unit, step, times = 100) => row(label, unit, step, () => live()[k] * times, (v) => { const list = fxOf(entry0(it)); patchItem(it, { fx: list.map((f) => (f.kind === cur.kind ? { ...f, [k]: v / times } : f)) }, it.id + cur.kind + k); });
    return h('div', { class: 're-content' }, h('b', {}, '特效'), h('div', { class: 're-chips', style: { marginTop: '8px' } }, FX.map(([id, name]) => { const has = now.some((f) => f.kind === id); return h('button', { type: 'button', class: has ? 'on' : '', 'aria-pressed': String(has), onclick: () => tap(id) }, name + (has && cur?.kind === id ? ' ×' : '')); })),
      cur ? [h('div', { class: 're-chips re-fx' }, PALETTES.map(([name, colors]) => h('button', { type: 'button', class: colors.join() === cur.colors.join() ? 'on' : '', 'aria-label': name, title: T(name), onclick: () => { change1({ colors }); const y = body.scrollTop; paint(); body.scrollTop = y; } }, h('i', { style: { background: `linear-gradient(90deg, ${colors.join(', ')})` } })))),
        h('div', { class: 're-nums' }, one('height', '高度', 'cm', 10), one('size', '范围', 'cm', 5), cur.kind === 'firework' ? one('every', '隔多久', '秒', 0.5, 1) : null)] : h('p', { class: 're-hint' }, '点一种就加上，可以加几种。'));
  }
  function addView() {
    if (tab === 'deco') return decoView();
    return [h('div', { class: 're-title' }, btn('‹ 返回', () => { adding = false; paint(); }), h('b', {}, '加一件')),
      photo ? h('p', { class: 're-hint' }, '拍照：让它占满画面，最多 3 张。照片和文字可以一起用，也可以只写文字。') : '',
      h('div', { class: 're-grid' }, photo ? [...photoCard('item', '拍照，照着做'), wordsCard('item')] : null, album ? h('button', { type: 'button', class: 're-add', onclick: () => album((p) => addOwn(pieceOf(p))) }, h('b', { 'aria-hidden': 'true' }, '🖼'), '摆一张拍立得') : null, Object.entries(KINDS).filter(([id, k]) => k.add && tab === 'floor' && (id !== 'loft' || (drawLofts && !planned()))).map(([id, k]) => card(picKind(id, k.styles[0][0]), k.name, { onpick: () => addPiece(id) })))];
  }

  // One number with − and ＋ (hold to repeat); type an exact value in the middle.
  function row(label, unit, stepBy, get, set) {
    const input = h('input', { type: 'number', inputmode: 'decimal', step: 'any', 'aria-label': label });
    const sync = () => { if (document.activeElement !== input) input.value = String(Math.round(get() * 10) / 10); };
    input.addEventListener('change', () => { const v = parseFloat(input.value); if (Number.isFinite(v)) set(v); input.blur(); sync(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
    const press = (d) => {
      let t = 0;
      // Listened to on the window: a step may draw the panel anew, and a button that is gone hears nothing any more (it turned for ever).
      const ends = ['pointerup', 'pointercancel', 'blur'], stop = () => { clearTimeout(t); t = 0; for (const n of ends) removeEventListener(n, stop); };
      const go = (wait) => { if (!open) return stop(); set(Math.round((get() + d) * 10) / 10); t = setTimeout(() => go(70), wait); };
      return h('button', {
        type: 'button', 'aria-label': `${T(label)} ${d > 0 ? T('加') : T('减')}`, onpointerdown: (e) => { e.preventDefault(); stop(); for (const n of ends) addEventListener(n, stop); go(380); },
        onpointerleave: (e) => { if (e.currentTarget.isConnected) stop(); }, oncontextmenu: (e) => e.preventDefault(),
        onclick: (e) => { if (e.detail === 0) { go(1e9); stop(); } }, // keyboard
      }, d > 0 ? '＋' : '−');
    };
    rows.push(sync); sync();
    return h('div', { class: 're-num' }, h('span', {}, label), press(-stepBy), h('label', {}, input, h('i', {}, unit)), press(stepBy));
  }
  function stylePicker(list, now, pic, pick) {
    return h('div', { class: 're-styles' }, list.map(([id, name]) => h('button', { type: 'button', class: id === now ? 'on' : '', onclick: () => pick(id) }, pic(id), h('span', {}, name))));
  }
  const titleRow = (name) => h('div', { class: 're-title' }, btn(isHard() && planned() ? '‹ 平面图' : '‹ 全部', () => { solid = false; select(null); }), h('b', {}, name), btn('看着它', () => { if (planned() && isHard()) { solid = true; paint(); } lookAt(); }));

  function detailView() { return sel.type === 'wall' ? wallView(innerOf(sel.id)) : sel.type === 'item' ? itemView(itemOf(sel.id)) : openingView(openingOf(sel.id)); }

  // The front door opens my card, unless it is only for show.
  function doorContent(id) {
    const what = room.doorObject(id);
    if (!what) return null;
    const on = !room.isClosed(what);
    const opt = (open, label) => h('button', { type: 'button', class: open === on ? 'on' : '', 'aria-pressed': String(open === on), onclick: () => { if (open !== on) { setContent('@' + what, { open }); paint(); } } }, label);
    return h('div', { class: 're-content' }, h('b', {}, '点它的时候'), h('div', { class: 're-pair' }, opt(true, '能点开'), opt(false, '只是摆设')),
      h('p', { class: 're-hint' }, on ? T`会打开「${OBJECTS[what].hint}」。` : '点了没反应。'));
  }

  // 能点开 / 只是摆设, and for furniture that was plain: what it is called when opened
  function contentView(it) {
    const on = isOpenable(it), mine = draft.content?.[it.id] || {};
    const pick = (open) => () => {
      if (open === on) return;
      const y = body.scrollTop;
      setContent(it.id, it.hs ? { open } : { open, name: (!it.own && mine.name) || it.name });
      paint(); body.scrollTop = y;
    };
    const opt = (open, label) => h('button', { type: 'button', class: open === on ? 'on' : '', 'aria-pressed': String(open === on), onclick: pick(open) }, label);
    const field = (label, k, max, hint) => {
      const i = h('input', { type: 'text', maxlength: String(max), value: mine[k] || '', placeholder: hint, 'aria-label': label });
      i.addEventListener('input', () => setContent(it.id, { [k]: i.value.trim() || (k === 'name' ? it.name : '') }, it.id + k));
      return h('label', { class: 're-field' }, h('span', {}, label), i);
    };
    return h('div', { class: 're-content' }, h('b', {}, '点它的时候'),
      h('div', { class: 're-pair' }, opt(true, '能点开'), opt(false, '只是摆设')),
      h('p', { class: 're-hint' }, on
        ? (it.hs ? T`会打开「${OBJECTS[it.hs].name}」。` : '保存以后点它，就能在里面发帖子。')
        : (it.hs ? '点了没反应。里面的内容都留着，时间卷轴上还看得到，随时可以改回来。' : '点了没反应。')),
      on && !it.hs ? [it.own ? null : field('叫什么', 'name', 20, it.name), field('一句介绍', 'hint', 200, '可以不写')] : null);
  }

  // 小人怎么用它: sitting and lying down are found by themselves (seats.js), 使用 is switched on here, and what one does then is chosen (use.js)
  function useView(it) {
    const now = isUse(entry0(it).use) ? entry0(it).use : '', seat = seatOf(it), set = (use) => { const y = body.scrollTop; patchItem(it, { use }); paint(); body.scrollTop = y; };
    const opt = (on, label) => h('button', { type: 'button', class: on === !!now ? 'on' : '', 'aria-pressed': String(on === !!now), onclick: () => { if (on !== !!now) set(on ? guessUse(it.name, it.kind) : undefined); } }, label);
    return h('div', { class: 're-content' }, h('b', {}, '小人怎么用它'), seat ? h('p', { class: 're-hint' }, seat.lie ? '能坐下，也能躺下。这是自动的，不用设。' : '能坐下。这是自动的，不用设。') : null,
      h('div', { class: 're-pair' }, opt(true, '能使用'), opt(false, '不能使用')),
      now ? [h('p', { class: 're-hint' }, '保存以后点它，选「使用」，小人就走过去：'), chips(USES, now, set)] : h('p', { class: 're-hint' }, '打开以后，点它会多一个「使用」，小人会走过去用。'));
  }

  function itemView(it) {
    const P = () => room.pose(it, here()), size = room.boxOf(it).getSize(new THREE.Vector3());
    const cm = (axis, s) => [() => size[axis] * P()[s] * 100, (v) => patchItem(it, { [s]: clamp(v / 100 / Math.max(size[axis], 0.001), 0.1, 6) }, it.id + s)];
    const place = (k, a, b) => [() => P()[k] * 100, (v) => patchItem(it, { [k]: r3(clamp(v / 100, a, b)) }, it.id + k)];
    const nums = [];
    if (it.cat === 'wall') {
      nums.push(row('沿墙位置', 'cm', 1, () => room.onWall(room.wallOf(it), P().x, P().z).u * 100, (v) => {
        const w = room.wallOf(it), p = room.wallPose(w, clamp(v / 100, 0.05, w.len - 0.05), it.inset);
        patchItem(it, { x: r3(p.x), z: r3(p.z), r: r3(p.r) }, it.id + 'u');
      }));
    } else {
      const far = it.parent ? [-3, 3, -3, 3] : Object.values(bounds());
      nums.push(row('左右', 'cm', 1, ...place('x', far[0], far[1])), row('前后', 'cm', 1, ...place('z', far[2], far[3])));
      nums.push(row('转角', '°', 5, () => { const d = (P().r - it.base.r) / DEG; return ((d + 180) % 360 + 360) % 360 - 180; }, (v) => patchItem(it, { r: it.base.r + v * DEG }, it.id + 'r')));
    }
    const y0 = it.parent || it.cat === 'wall' ? 0 : plan.ground(it.base.x, it.base.z); // the garden lies lower than the house
    nums.push(row(it.parent ? '桌面高度' : '离地', 'cm', 1, () => (P().y - y0) * 100, (v) => patchItem(it, { y: r3(clamp(v / 100, 0, bounds().h) + y0) }, it.id + 'y')));
    const leaning = (k) => [() => { const d = P()[k] / DEG; return ((d + 180) % 360 + 360) % 360 - 180; }, (v) => { const was = P().rx || P().rz; patchItem(it, { [k]: Math.round(v * DEG * 1e4) / 1e4 }, it.id + k); if (!was !== !(P().rx || P().rz)) paint(); }];
    if (it.kind !== 'stairs' && it.kind !== 'loft' && ![...room.items.values()].some((i) => i.parent === it && room.shown(i))) { // what stands on it would stay in the air
      if (it.cat === 'wall') nums.push(row('转角', '°', 5, ...leaning('rz')));
      else nums.push(row('前后倒', '°', 5, ...leaning('rx')), row('左右歪', '°', 5, ...leaning('rz')));
    }
    if (it.kind === 'loft') nums.splice(0, nums.length, loftHeight(it));
    else nums.push(row('宽', 'cm', 1, ...cm('x', 'sx')), row('深', 'cm', 1, ...cm('z', 'sz')), it.kind === 'stairs' ? null : row('高', 'cm', 1, ...cm('y', 'sy')));
    const up = it.kind === 'loft' ? loftAt(it) : null;
    const called = it.own ? h('input', { type: 'text', maxlength: '24', value: T(it.name), 'aria-label': '名字' }) : null;
    called?.addEventListener('input', () => { const v = called.value.trim() || '物品'; change(() => { entry(it).name = v; if (draft.content?.[it.id]) draft.content[it.id].name = v; }, it.id + 'called'); });
    const stands = (cat, label) => h('button', { type: 'button', class: it.cat === cat ? 'on' : '', 'aria-pressed': String(it.cat === cat), onclick: () => { if (it.cat !== cat) setPlace(it, cat); } }, label);
    return [titleRow(it.name),
      it.own ? h('div', { class: 're-content' }, h('label', { class: 're-field', style: { marginTop: '0' } }, h('span', {}, '名字'), called),
        h('div', { class: 're-pair re-three', style: { marginTop: '10px' } }, stands('floor', '放地上'), stands('top', '放桌上、柜上'), plan.fixed ? null : stands('wall', '挂墙上'))) : null,
      it.kind ? stylePicker(KINDS[it.kind].styles, P().style, (s) => picKind(it.kind, s, it.params, it.id), (s) => { patchItem(it, { style: s, redo: undefined }); paint(); }) : null,
      up ? h('div', { class: 're-content' }, area.id === 'home' && !plan.fixed ? btn('改形状和楼梯的位置', () => drawOn(it.id), 'main') : readyLofts(it), h('div', { style: { height: '10px' } }), stairChips(it, up), shutHint(it), h('p', { class: 're-hint' }, '把家具拖到阁楼上面，它就会站上去。阁楼挪了，上面的东西跟着走。')) : null,
      isOn('deco') && it.own && !it.photo ? fxView(it) : null,
      it.plays || it.photo || it.kind === 'stairs' || up ? null : contentView(it),
      !isOn('use') || it.kind === 'stairs' || up ? null : useView(it),
      h('p', { class: 're-hint' }, builtInHere(it) && !solid ? '在图上按住它拖，箭头是上楼的方向。' : it.cat === 'wall' ? '在房间里按住它拖，可以挪到别的墙上。拖橙色的圆点，随便转多少度。' : it.own && it.cat === 'top' ? '按住它拖，手指指到哪张桌子、哪层柜子，就放到哪里。拖橙色的圆点，随便转多少度。' : '在房间里按住它拖。拖橙色的圆点，随便转多少度。也能用下面的数字调准。'),
      h('div', { class: 're-nums' }, nums.filter(Boolean)),
      h('div', { class: 're-row' },
        it.cat === 'wall' ? null : btn('转 90°', () => patchItem(it, { r: P().r + Math.PI / 2 })),
        P().rx || P().rz ? btn('扶正', () => { patchItem(it, { rx: 0, rz: 0 }); paint(); }) : null,
        it.plays || it.kind === 'stairs' ? null : btn('复制', () => duplicate(it)),
        canFix(it) ? btn('让 AI 改这件', () => startAdjust(it.id)) : null,
        entry0(it).moves?.length || shapesOf(it, entry0(it), ownHouse())?.moves ? btn('别动了', () => { halt(it); paint(); }) : null,
        entry0(it).redo && it.added ? btn('样子改回去', () => { patchItem(it, { redo: undefined }); paint(); }) : null,
        lib?.canStore(it) ? storeBtn(() => lib.put([it])) : null,
        btn('删除', () => remove(), 'warn'),
        it.added ? null : btn('这件恢复原样', () => { change(() => { if (here().items) delete here().items[it.id]; originalPlace(it); }); paint(); })),
    ].filter(Boolean);
  }

  function openingView(o0) {
    const id = o0.id, O = () => openingOf(id), win = o0.kind === 'window', inner = room.wallById(o0.wall).interior;
    const cm = (label, k) => row(label, 'cm', 1, () => O()[k] * 100, (v) => patchOpening(id, { [k]: v / 100 }, id + k));
    const setStyle = (s) => { // a floor-to-ceiling window starts at the floor; going back gives a normal height again
      const now = O(), p = { style: s };
      if (win && s === 'tall') Object.assign(p, { sill: 0.05, h: 1.85, curtain: false });
      else if (win && now.style === 'tall') Object.assign(p, { sill: 0.9, h: 0.95 });
      if (win && s === 'round') { const d = Math.min(now.w, p.h || now.h, 0.9); Object.assign(p, { w: d, h: d, sill: Math.max(p.sill ?? now.sill, 0.8), curtain: false }); }
      patchOpening(id, p); paint();
    };
    return [titleRow(`${win ? T('窗户') : T('门')} · ${T(openingName(o0))}`),
      inner ? null : stylePicker(win ? WINDOW_STYLES : DOOR_STYLES, o0.style, (s) => picOpening({ kind: o0.kind, style: s, w: win ? 0.9 : 0.85, h: win ? (s === 'round' ? 0.9 : s === 'tall' ? 1.6 : 0.95) : 1.95 }), setStyle),
      doorContent(id),
      h('p', { class: 're-hint' }, inner ? '这面墙为了看得见里面，一直只显示下半截，所以这里只有门洞。' : planned() && !solid ? '在图上按住它拖，可以沿着墙挪，也可以挪到别的墙上。' : '在房间里按住它拖，可以沿着墙挪，也可以挪到别的墙上。'),
      h('div', { class: 're-nums' }, [cm('沿墙位置', 'u'), win ? cm('离地', 'sill') : null, cm('宽', 'w'), cm('高', 'h')].filter(Boolean)),
      h('div', { class: 're-row' },
        win ? btn(o0.curtain ? '拿掉窗帘' : '挂上窗帘', () => { patchOpening(id, { curtain: !O().curtain }); paint(); }) : null,
        storeBtn(() => { const o = clone(O()), name = (win ? WINDOW_STYLES : DOOR_STYLES).find((s) => s[0] === o.style)?.[1] || (win ? '窗户' : '门'); lib.putHard(openingItem(newId('lib'), o, name), () => { own().openings = isOriginal(id) ? clone(openings()).map((q) => (q.id === id ? { ...q, off: true, away: true } : q)) : clone(openings()).filter((q) => q.id !== id); }); }),
        btn('删除', () => remove(), 'warn'),
        isOriginal(id) ? btn('恢复原样', () => { const d = room.defaultOpenings.find((o) => o.id === id); if (patchOpening(id, { off: false, curtain: false, ...d, u: plan.shiftU(d.wall, d.u, plan.original, room.size) })) paint(); }) : null),
    ].filter(Boolean);
  }

  /* ---------------- sticky notes go along with the furniture they are on ---------------- */
  function rememberNotes() {
    stuck = [];
    for (const n of getNotes()) {
      if (!n.pos || !n.normal ) continue;
      const p = new THREE.Vector3(...n.pos);
      let best = null, bv = Infinity;
      const p0 = room.root.worldToLocal(p.clone()), low = plan.ground(p0.x, p0.z);
      if (n.pos[1] > low + 0.02) for (const it of room.items.values()) {
        if (!room.shown(it)) continue;
        const b = room.boxOf(it).expandByScalar(0.02), local = it.body.worldToLocal(p.clone());
        const d = b.getSize(new THREE.Vector3()), v = d.x * d.y * d.z;
        if (b.containsPoint(local) && v < bv) { bv = v; best = { id: n.id, it, p, low, local, normal: new THREE.Vector3(...n.normal), turn: room.turn(it) }; }
      }
      stuck.push(best || { id: n.id, p, normal: new THREE.Vector3(...n.normal), low, where: area.noteAnchor(p, new THREE.Vector3(...n.normal)) }); // on a wall, the floor or outside
    }
  }
  async function carryNotes() {
    for (const s of stuck) {
      let pos, normal;
      if (s.where) ({ pos, normal } = s.where());
      else if (room.items.has(s.it.id) && room.shown(s.it)) {
        pos = s.it.body.localToWorld(s.local.clone());
        normal = s.normal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), room.turn(s.it) - s.turn);
      } else { pos = new THREE.Vector3(s.p.x, s.low + 0.012, s.p.z); normal = new THREE.Vector3(0, 1, 0); } // put away: the note drops to the floor
      if (pos.distanceTo(s.p) < 0.002 && normal.distanceTo(s.normal) < 0.01) continue;
      await moveNote(s.id, pos.toArray().map(r3), normal.toArray().map(r3));
    }
  }

  /* ---------------- open / save / close ---------------- */
  function start(layout, id = 'home') {
    if (open) return;
    area = scenes[id]; room = area.room; plan = room.plan;
    root.setAttribute('aria-label', T(area.title));
    lib?.reset(); draft = clone(layout || {}); saved = JSON.stringify(draft);
    undo = []; lastTag = ''; measured = null; sel = null; adding = leaving = busy = false; petId = ''; making = null; dropOrder(); tab = 'floor'; part = 'soft'; solid = false; flat.setMode('flat');
    rememberNotes();
    open = true; root.hidden = false; document.body.classList.add('editing');
    paint(); onOpen(area.id);
  }
  async function doSave() {
    if (busy) return;
    busy = true; paintHead();
    try { await save(tidy(clone(draft))); }
    catch (e) { console.warn(e); busy = false; paintHead(); toast('没保存成功，检查一下网络再点一次保存', 5000); return; }
    saved = JSON.stringify(draft);
    let notesOk = true;
    try { await carryNotes(); } catch (e) { console.warn(e); notesOk = false; }
    busy = false;
    close(true);
    toast(notesOk ? '保存好了，大家看到的就是现在的样子' : '房间保存好了，不过有便签没跟着家具移动', 4500);
  }
  function close(force = false) {
    if (!open || busy) return;
    if (!force && dirty()) { leaving = true; paint(); return; }
    endDrag();
    if (dirty()) { draft = JSON.parse(saved); preview(draft); }
    open = false; sel = null; making = null; dropOrder(); outline(); thumbs.stop(); flat.hide(); root.classList.remove('drawn');
    root.hidden = true; document.body.classList.remove('editing');
    onClose(area.id);
  }
  addEventListener('beforeunload', (e) => { if (open && dirty()) e.preventDefault(); });
  addEventListener('keydown', (e) => {
    if (!open || /INPUT/.test(e.target.tagName)) return;
    if (e.key === 'Escape') { if (sel) select(null); else close(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); doUndo(); }
  });

  if (library) lib = createLibraryView(library, usual());
  // another room is on show (main.js: enter)
  const moved = () => { thumbs.forget(); sel = null; area = scenes.home; room = area.room; plan = room.plan; outline(); };
  return { start, close, dirty, tap, step, moved, resize: (s) => setSize({ ...room.size, ...s }, 'api'), isOpen: () => open, select, addOwn, get draft() { return draft; }, get room() { return room; } };
}
