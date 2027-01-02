// The room as a list of pieces I can change: every piece of furniture, plus the windows and doors in the walls.
// world.js registers the pieces in their original places; a saved layout (content.loadRoom) is applied on top.
//
// Layout = {
//   size:     { w, l, k, b, d, h, p }   the house itself (house.js), missing = as built
//   look:     { wall, floor }   other colours than the house was made with (own-room.js); only for rooms of one's own
//   items:    { <id>: { x, y, z, r, rx, rz, sx, sy, sz, style, off, gone, away, redo, use } }   only what differs from the original (metres, radians, scale)
//             r: turned on the spot; rx, rz: leaning forwards and sideways, around its own middle
//             use: what the little person does with it when somebody taps 使用 (use.js)
//   inner:    [{ id, a: [x, z], b: [x, z], half }]   walls of the owner's own inside the room (inner.js); half: one looks over it
//   added:    [{ id, kind, style, x, y, z, r, sx, sy, sz, off }]  extra pieces from furniture.js, or kind 'own' with
//             { name, cat, on, model: { dim, mats, parts } }: made from a photo (from-photos.js); on: the piece it stands on
//             kind 'copy' with { of, name, cat, on }: looks like the piece `of` that came with the room; src: of the place `src` of the cottage (library.js) · kind 'loft' with { h, shape, stairs } (loft.js)
//   floors:   [{ id, x0, x1, z0, z1, kind, color }]   other floors in parts of the room (floor-areas.js)
//   pets:     [{ id, kind, … }]   the animals (pets.js); only in the house itself, not in the garden, studio or office
//   content:  { <item id>: { open, name, hint }, '@<object id>': { open, title, hint } }  can it be opened, or is it only for show?
//             (missing = as built; name and hint: a plain piece I turned into a place for posts; '@…' = things that are not pieces here)
//   openings: [{ id, wall, kind, u, w, sill, h, style, curtain, off }]  all windows and doors, or missing = the original ones
// }
// The garden, the studio and the office are lists of pieces too: their size, items, added and openings are kept under
// layout.garden, layout.studio, layout.office (partOf); content is one list for all of them, because no two pieces share an id.
// A piece can stand on another one (the computer on the desk): it moves along, but is not stretched with it.
import * as THREE from 'three';
import { loftOf, edgesOf, inRoom } from './loft.js';
import { FRAME } from './polaroid.js';
import { group, shadows, bakeStatic } from './kit.js';
import { cleanMoves, setMoving } from './motion.js';
import { fxOf, buildFx, dropFx } from './fx.js';
import { KINDS, buildKind } from './furniture.js';
import { isSide, T, addWall } from './walls.js';
import { cleanInner, moveInner, crosses } from './inner.js';
import { isUse } from './use.js';
import { STEPS, riseOf } from './floors.js';
import { itemObjectId, SINGLE } from './objects.js';
import { housePlan } from './house.js';
import { painter } from './own-room.js';

const num = (v, d, a = -50, b = 50) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
const MARGIN = 0.1, GAP = 0.06; // openings keep away from the wall's ends and from each other

export const partOf = (layout, scene) => (scene === 'home' ? layout || {} : { ...layout?.[scene], content: layout?.content });

// root: the group the place is built in; walls and pieces are measured inside it. plan: house.js.
// onSize(size) is called when the place itself changes (world.js, studio.js stand the walls and floors where they belong).
export function createRoom(root, walls, plan = housePlan, onSize = () => {}) {
  const items = new Map();
  const outer = () => walls.filter((w) => w.id && !w.interior && w.group.visible).flatMap((w) => (w.added ? [w, w.back] : [w])); // where things hang: an inner wall has two sides
  let size = { ...plan.original };
  const wallById = (id) => walls.find((w) => w.id === id);
  const doorHot = new Map(); // opening id → the clickable group of that door
  let defaults = [];         // the original windows and doors
  let openings = [];         // the current ones
  let content = {};          // layout.content

  /* ---------------- registering ---------------- */
  // cat: 'floor' | 'wall' | 'top' (stands on another piece). wall: id of the wall a 'wall' piece hangs on.
  function add(id, name, g, { cat = 'floor', kind = null, style = null, params = null, wall = null, added = false } = {}) {
    const it = { id, name, cat, kind, params, group: g, wall, added, room, inset: 0, style: null, skin: null, body: null, base: null };
    g.userData.item = id;
    if (kind) {
      it.skin = group(g); it.skin.userData.noBake = true;
      it.style = it.baseStyle = style || KINDS[kind].styles[0][0];
      buildKind(it.skin, kind, it.style, params);
    }
    items.set(id, it);
    return g;
  }

  function ownHotspot(g) { // the object this piece opens as built, not counting pieces standing on it
    if (g.userData.hotspot) return g.userData.hotspot;
    for (const c of g.children) { const id = c.userData.item ? null : ownHotspot(c); if (id) return id; }
    return null;
  }
  function wrap(it) {
    it.hs = ownHotspot(it.group);
    const g = it.group;
    it.body = new THREE.Group(); it.body.userData.noBake = true;
    for (const c of [...g.children]) if (!c.userData.item) it.body.add(c);
    g.add(it.body);
    it.base = { x: g.position.x, y: g.position.y, z: g.position.z, r: g.rotation.y };
    let p = g.parent; while (p && !p.userData.item) p = p.parent;
    it.parent = p ? items.get(p.userData.item) : null;
  }

  // Call once, when the whole house stands.
  function finish() {
    for (const it of items.values()) wrap(it);
    root.updateMatrixWorld(true);
    for (const it of items.values()) if (it.wall) it.inset = onWall(wallById(it.wall), it.base.x, it.base.z).inset;
    defaults = walls.filter((w) => w.id).flatMap((w) => w.openings.map((o) => {
      if (o.hot) doorHot.set(o.id, o.hot);
      return { id: o.id, wall: w.id, kind: o.kind, u: r3((o.u0 + o.u1) / 2), w: r3(o.u1 - o.u0), sill: o.sill, h: r3(o.head - o.sill), style: o.style || (o.kind === 'door' ? 'glass' : 'two'), curtain: !!o.curtain };
    }));
    openings = defaults;
  }
  function bake() { for (const it of items.values()) { if (it.skin) bakeStatic(it.skin); bakeStatic(it.body); } }

  /* ---------------- what opens ---------------- */
  // The object (objects.js) a piece opens when clicked; null = only for show.
  function objectOf(it) {
    const c = content[it.id] ?? (it.hs ? content['@' + it.hs] : null); // '@…': switched before it was a piece
    if (it.hs) return c?.open === false ? null : it.hs;
    return !c?.open ? null : SINGLE.includes(c.like) ? c.like : itemObjectId(it.id);
  }
  const doorObject = (openingId) => doorHot.get(openingId)?.userData.hotspot || null; // what a door opens (the front door: my card)
  const isClosed = (objectId) => content['@' + objectId]?.open === false; // for clickable things that are not pieces
  function pieceOf(o) { for (let n = o; n && n !== root; n = n.parent) if (n.userData.item) return items.get(n.userData.item) || null; return null; }

  /* ---------------- walls ---------------- */
  const inward = (w) => [-w.n.x, -w.n.z];
  function onWall(w, x, z) { // where a point is, seen from a wall: along it, and away from its inner face
    const dx = x - w.a[0], dz = z - w.a[1], i = inward(w);
    return { u: dx * w.dir[0] + dz * w.dir[1], inset: dx * i[0] + dz * i[1] - T / 2 };
  }
  function wallPose(w, u, inset) {
    const i = inward(w), d = T / 2 + inset;
    return { x: w.a[0] + w.dir[0] * u + i[0] * d, z: w.a[1] + w.dir[1] * u + i[1] * d, r: Math.atan2(i[0], i[1]) };
  }
  function wallOf(it) { // the wall a hanging piece is on right now
    let best = null, bd = Infinity;
    for (const w of outer()) {
      const p = onWall(w, it.group.position.x, it.group.position.z), i = inward(w);
      const facing = Math.cos(it.group.rotation.y - Math.atan2(i[0], i[1]));
      const d = Math.abs(p.inset - it.inset) + (1 - facing) + Math.max(0, -p.u, p.u - w.len);
      if (d < bd) { bd = d; best = w; }
    }
    return best;
  }

  // Make an opening fit its wall: inside the ends, below the roof, clear of its neighbours. null = no room for it.
  function fit(o, list) {
    const w = wallById(o.wall);
    if (!w) return null;
    const minW = o.kind === 'door' ? 0.5 : 0.25;
    const others = list.filter((x) => x.id !== o.id && x.wall === o.wall && !x.off).sort((a, b) => a.u - b.u);
    const free = [];
    let from = MARGIN;
    for (const x of others) { free.push([from, x.u - x.w / 2 - GAP]); from = Math.max(from, x.u + x.w / 2 + GAP); }
    free.push([from, w.len - MARGIN]);
    let best = null, bd = Infinity;
    for (const [a, b] of free) {
      if (b - a < minW) continue;
      const width = Math.min(Math.max(minW, o.w), b - a);
      const u = Math.max(a + width / 2, Math.min(b - width / 2, o.u));
      const d = Math.abs(u - o.u) + (o.w - width) * 2;
      if (d < bd) { bd = d; best = { u, w: width }; }
    }
    if (!best) return null;
    const top = Math.min(w.top(best.u - best.w / 2), w.top(best.u + best.w / 2)) - 0.06;
    const h = Math.max(0.25, Math.min(o.h, top - (o.kind === 'door' ? 0 : 0.05)));
    const sill = o.kind === 'door' ? 0 : Math.max(0.05, Math.min(o.sill, top - h));
    return { ...o, u: r3(best.u), w: r3(best.w), h: r3(h), sill: r3(sill) };
  }

  const key = (list) => JSON.stringify(list);
  function setOpenings(list) {
    for (const w of walls) {
      if (!w.id) { if (w.stale) { w.stale = false; w.setOpenings(w.openings); } continue; }
      const now = openings.filter((o) => o.wall === w.id && !o.off), next = list.filter((o) => o.wall === w.id && !o.off);
      if (!w.stale && key(now) === key(next)) continue;
      w.stale = false;
      w.setOpenings(next.map((o) => ({
        id: o.id, kind: o.kind, u0: o.u - o.w / 2, u1: o.u + o.w / 2, sill: o.kind === 'door' ? 0 : o.sill, head: (o.kind === 'door' ? 0 : o.sill) + o.h,
        style: o.style, curtain: o.curtain, glass: !(w.interior && o.kind === 'door'), hot: doorHot.get(o.id),
      })));
    }
    openings = list;
  }
  function cleanOpenings(list) {
    if (!Array.isArray(list)) { if (plan.same(size, plan.original)) return defaults; list = defaults; }
    const out = [], seen = new Set();
    for (const o of list) {
      if (!o || !o.id || seen.has(o.id) || !wallById(o.wall) || !['window', 'door'].includes(o.kind)) continue;
      const c = { ...o, u: num(o.u, 1), w: num(o.w, 0.8, 0.25, 6), sill: num(o.sill, 1, 0, 2.5), h: num(o.h, 0.9, 0.25, 2.5) };
      const f = c.off ? c : wallById(c.wall).group.visible ? fit(c, out) : null;
      seen.add(o.id);
      out.push(f || { ...c, off: true });
    }
    return out;
  }

  /* ---------------- furniture ---------------- */
  function hotspotOf(o) { for (let n = o; n && n !== root; n = n.parent) if (n.userData.hotspot) return n.userData.hotspot; return null; }
  function setStyle(it, style) {
    if (!it.kind || it.style === style || !KINDS[it.kind].styles.some((s) => s[0] === style)) return;
    it.skin.traverse((o) => { if (o.userData.baked) o.geometry.dispose(); });
    it.skin.clear();
    it.style = style;
    paintSkin(it);
  }
  function paintSkin(it) {
    buildKind(it.skin, it.kind, it.style, it.params);
    shadows(it.skin); bakeStatic(it.skin);
    const hs = hotspotOf(it.skin);
    if (hs) it.skin.traverse((o) => { if (o.isMesh) o.userData.hs = hs; });
  }
  // The edges of a loft that lie at a wall of the room.
  function atWalls(l, a) {
    const t = (a.r || 0) / (Math.PI / 2); if (Math.abs(t - Math.round(t)) > 0.02) return [];
    const at = { x: num(a.x, 0), z: num(a.z, 0), r: a.r }, b = plan.bounds(size), xs = [b.x0, b.x1], zs = [b.z0, b.z1]; for (const { shape } of plan.flat ? plan.flat(size).rooms : []) for (const p of shape) { xs.push(p[0]); zs.push(p[1]); }
    return edgesOf(l.shape).filter((e) => { const p = inRoom({ ...l, stairs: { ...(e.dir % 2 ? { x: e.at, z: e.u0 } : { x: e.u0, z: e.at }), dir: e.dir } }, at).stairs; return (p.dir % 2 ? xs : zs).some((v) => Math.abs((p.dir % 2 ? p.x : p.z) - v) < 0.12); }).map((e) => e.dir + ':' + e.at);
  }
  // A loft is built in its real size; a ready-made piece may have numbers and colours of its own (a copy of one that came with the house).
  function setParams(it, a) {
    if (!it.added || !it.kind) return;
    const next = it.kind === 'loft' ? { ...loftOf(a), bare: atWalls(loftOf(a), a) } : a.params && typeof a.params === 'object' ? cleanParams(it.kind, a.params) : null, key = JSON.stringify(next);
    if (key === (it.paramKey ?? 'null')) return;
    it.paramKey = key; it.params = next;
    it.skin.traverse((o) => { if (o.userData.baked) o.geometry.dispose(); }); it.skin.clear(); paintSkin(it);
  }
  const scaleOf = (o) => [num(o?.sx, 1, 0.1, 6), num(o?.sy, 1, 0.1, 6), num(o?.sz, 1, 0.1, 6)];

  // Pose of a piece = its original place + what the layout says.
  function pose(it, layout) {
    const o = (it.added ? layout.added?.find((a) => a.id === it.id) : layout.items?.[it.id]) || {};
    const b = it.base, [sx, sy, sz] = scaleOf(o);
    return { x: num(o.x, b.x), y: num(o.y, b.y), z: num(o.z, b.z), r: num(o.r, b.r), rx: num(o.rx, 0, -7, 7), rz: num(o.rz, 0, -7, 7), sx, sy: it.kind === 'stairs' ? riseOf(plan, size) / STEPS : sy, sz, ...(it.kind === 'loft' ? { sx: 1, sy: 1, sz: 1, rx: 0, rz: 0 } : {}), off: !!o.off, style: o.style || it.baseStyle || null };
  }

  /* ---------------- walls inside the room ---------------- */
  function setInner(list) {
    const b = plan.bounds(size), want = plan.fixed ? [] : cleanInner(list, b), like = walls.find((w) => w.id && !w.interior && !w.added);
    for (const w of [...walls]) if (w.added && !want.some((i) => i.id === w.id)) { w.remove(); walls.splice(walls.indexOf(w), 1); }
    const main = plan.flat ? plan.flat(size).rooms[0].at : [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
    for (const i of want) {
      const k = JSON.stringify([i, size]), dx = i.b[0] - i.a[0], len = Math.hypot(dx, i.b[1] - i.a[1]);
      let w = wallById(i.id);
      if (w?.key === k) continue;
      const spec = { a: i.a, b: i.b, center: main, top: i.half ? () => 1 : (u) => (plan.roof ? plan.roof(size, i.a[0] + (dx * u) / len) : b.h) };
      if (w) w.reshape(spec);
      else {
        addWall(root, walls, { id: i.id, added: true, cut: 0.5, material: like.material, at: [root.position.x, root.position.z], ...spec });
        w = walls.at(-1);
        const front = w; w.back = Object.create(front, { n: { get: () => front.n.clone().negate() } });
      }
      Object.assign(w, { key: k, half: i.half, stale: true });
    }
  }
  // Leaning: around the middle of the piece, and what stands on the floor stays on the floor.
  function glitter(it, said) { // its effects (fx.js) hang beside its shapes and are stretched and tilted with them
    const fx = said ? fxOf(said) : [], key = fx.length ? JSON.stringify(fx) : '';
    if ((it.fxKey || '') !== key) { dropFx(it.fx); it.fx = buildFx(fx); if (it.fx) it.group.add(it.fx); it.fxKey = key; }
    if (it.fx) { it.fx.position.copy(it.body.position); it.fx.quaternion.copy(it.body.quaternion); it.fx.scale.copy(it.body.scale); }
  }
  function lean(it, { rx, rz, sx, sy, sz }) {
    const g = it.body;
    if (!rx && !rz) { if (it.leans) { g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); it.leans = false; } return; }
    it.group.updateMatrixWorld(true);
    const box = boxOf(it), c = box.getCenter(new THREE.Vector3()).multiply(new THREE.Vector3(sx, sy, sz)), half = box.getSize(new THREE.Vector3()).multiply(new THREE.Vector3(sx, sy, sz)).multiplyScalar(0.5);
    it.leans = true;
    g.rotation.set(rx, 0, rz);
    const m = new THREE.Matrix4().makeRotationFromEuler(g.rotation), e = m.elements;
    g.position.copy(c).sub(c.clone().applyMatrix4(m));
    if (it.cat !== 'wall') g.position.y += Math.abs(e[1]) * half.x + Math.abs(e[5]) * half.y + Math.abs(e[9]) * half.z - half.y;
  }

  const placed = (a) => !!KINDS[a.kind] && !!a.cat; // ready-made, but out of the library: it has a name and may stand anywhere
  const model0 = (a) => { const it = a.src ? source(a.src)?.items.get(a.of) : items.get(a.of); return it && !it.added ? it : null; }; // what a copy is a copy of
  let applied = null;
  function apply(layout) {
    layout = layout || {};
    const now = JSON.stringify([layout.size, layout.items, layout.added, layout.openings, layout.content, layout.sides, layout.inner]);
    if (now === applied) return; // while one scene is edited the others stay as they are
    applied = now;
    const s = plan.clean(layout.size);
    if (!plan.same(s, size)) { size = s; onSize(size); }
    content = layout.content && typeof layout.content === 'object' ? layout.content : {};
    const extra = new Map((Array.isArray(layout.added) ? layout.added : []).filter((a) => a && a.id && (KINDS[a.kind] || isOwn(a) || (a.kind === 'copy' && model0(a)))).map((a) => [a.id, a]));
    for (const it of [...items.values()]) if (it.added && !extra.has(it.id)) {
      for (const o of items.values()) if (o.parent === it) { o.parent = null; root.add(o.group); }
      for (const m of motionsOf(it)) m.end();
      it.group.removeFromParent(); items.delete(it.id);
    }
    for (const a of extra.values()) {
      if (items.has(a.id)) continue;
      if (a.kind === 'copy') { add(a.id, '', group(root), { added: true }); copyOf(model0(a), items.get(a.id).group); }
      else if (isOwn(a)) { add(a.id, '', group(root), { added: true }); painter(a.model).parts(items.get(a.id).group, a.model.parts); }
      else add(a.id, KINDS[a.kind].name, group(root), { kind: a.kind, style: a.style, added: true });
      const it = items.get(a.id);
      wrap(it); it.base = { x: plan.put[0], y: plan.put[1], z: plan.put[2], r: 0 };
      shadows(it.group); if (isOwn(a)) it.asBuilt = moving(it.body, a.model); bakeStatic(it.skin || it.body);
      it.own = isOwn(a) || a.kind === 'copy' || placed(a); it.copy = a.kind === 'copy';
      if (it.own && /^(https?:|blob:|data:image\/)/.test(a.photo?.src || '')) { // a photo (polaroid.js): the picture on the white card
        const map = pictures.load(a.photo.src); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
        const face = new THREE.Mesh(new THREE.PlaneGeometry(FRAME.pic, FRAME.pic), new THREE.MeshStandardMaterial({ map, roughness: 0.6, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.22 }));
        face.position.set(0, FRAME.h - FRAME.pic / 2 - (FRAME.w - FRAME.pic) / 2, FRAME.d / 2 + 0.0015); it.body.add(face);
      }
    }
    for (const a of extra.values()) if (isOwn(a) || a.kind === 'copy' || placed(a)) { // what it is called, where it may stand, and on what
      const it = items.get(a.id), on = a.cat === 'top' ? items.get(a.on) : null;
      it.name = String(a.name || '物品').slice(0, 24); it.photo = a.photo?.src ? a.photo : null; it.gift = a.gift || null;
      it.cat = ['floor', 'top', 'wall'].includes(a.cat) ? a.cat : 'floor';
      it.inset = Number.isFinite(a.inset) ? num(a.inset, 0, 0, 3) : a.kind === 'copy' ? num(model0(a).inset, 0, 0, 3) : num((a.redo || a.model)?.dim?.[2], 0.1, 0.005, 3) * num(a.sz, 1, 0.1, 6) / 2 + 0.004;
      let ok = !!on; for (let n = on; n; n = n.parent) if (n === it) ok = false;
      const to = ok ? on : null;
      if (it.parent !== to) { it.parent = to; (to ? to.group : root).add(it.group); }
    }
    for (const it of items.values()) {
      const said = it.added ? extra.get(it.id) : layout.items?.[it.id], all = Array.isArray(said?.moves) && said.moves.length ? JSON.stringify([said.moves, said.redo]) : '';
      if ((it.allKey || '') !== all) { it.all?.undo(); it.all = null; }
      reshape(it, said?.redo);
      const p = pose(it, layout), ps = it.parent ? pose(it.parent, layout) : { sx: 1, sy: 1, sz: 1 };
      setStyle(it, p.style); if (it.added) setParams(it, said || {});
      if ((it.allKey || '') !== all) { const m = cleanMoves(said?.moves); it.all = all && m.length ? setMoving(it.body, m) : null; it.allKey = all; }
      it.use = isUse(said?.use) ? said.use : ''; // use.js
      it.group.position.set(p.x * ps.sx, p.y * ps.sy, p.z * ps.sz);
      it.group.rotation.y = p.r;
      it.group.visible = !p.off;
      it.body.scale.set(p.sx, p.sy, p.sz);
      lean(it, p); glitter(it, said);
    }
    setInner(layout.inner);
    if (plan.sides) for (const w of walls) { // a wall, a fence, a railing … (own rooms only)
      const side = layout.sides?.[w.id] || plan.sides[w.id] || 'wall';
      if (w.id && !w.interior && !w.added && isSide(side) && w.style !== side) { w.style = side; w.stale = true; }
    }
    setOpenings(cleanOpenings(layout.openings));
    root.updateMatrixWorld(true);
  }

  /* ---------------- another size ---------------- */
  // Remember where everything stands now; the returned function says what a layout must change for another size:
  // { items: { id: { x, y, z } }, openings, inner }. Measured from here every time, so going back gives the old places back.
  function measure() {
    const from = size, here = root.getWorldPosition(new THREE.Vector3()).negate(), seen = [], raw = openings.map((o) => ({ ...o })), inner = walls.filter((w) => w.added).map((w) => ({ id: w.id, a: [...w.a], b: [w.a[0] + w.dir[0] * w.len, w.a[1] + w.dir[1] * w.len] }));
    for (const it of items.values()) {
      if (it.parent) continue; // moves along with what it stands on
      const box = boxOf(it).applyMatrix4(it.body.matrixWorld).translate(here), p = it.group.position;
      const s = { id: it.id, x: p.x, y: p.y, z: p.z, box };
      if (it.cat === 'wall' && !wallOf(it).added) {
        const w = wallOf(it), at = onWall(w, p.x, p.z), ends = [box.min, box.max].map((c) => onWall(w, c.x, c.z).u);
        Object.assign(s, { wall: w.id, u: at.u, inset: at.inset, u0: Math.min(...ends), u1: Math.max(...ends), len: w.len, top: w.top(Math.max(0, Math.min(w.len, at.u))) });
      }
      seen.push(s);
    }
    return (next) => {
      const to = plan.clean(next), specs = plan.specs(to), out = {};
      for (const s of seen) {
        if (s.box.isEmpty()) continue;
        if (!s.wall) {
          const [dx, dz] = plan.shiftBox([s.box.min.x, s.box.max.x, s.box.min.z, s.box.max.z], from, to);
          out[s.id] = { x: r3(s.x + dx), z: r3(s.z + dz) };
          continue;
        }
        const g = specs[s.wall], len = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]), half = [s.u - s.u0, s.u1 - s.u];
        let u = plan.shiftU(s.wall, s.u, from, to);
        if (s.len - s.u1 < 0.35 && s.len - s.u1 < s.u0) u = s.u + len - s.len; // hangs near the far corner: stays near it
        u = Math.max(Math.min(half[0], s.u), Math.min(len - Math.min(half[1], s.len - s.u), u));
        const top = g.top(Math.max(0, Math.min(len, u))), over = s.box.max.y - s.top; // over > 0: it reached above the wall's edge already
        const y = Math.max(0, over > 0 ? s.y + top - s.top : Math.min(s.y, top - (s.box.max.y - s.y)));
        const dir = [(g.b[0] - g.a[0]) / (len || 1), (g.b[1] - g.a[1]) / (len || 1)], w = wallById(s.wall);
        const now = wallPose(w, s.u, s.inset), i = [now.x - (w.a[0] + w.dir[0] * s.u), now.z - (w.a[1] + w.dir[1] * s.u)];
        s.off = s.off || i; // from the middle of the wall to the piece: the same for every size
        out[s.id] = { x: r3(g.a[0] + dir[0] * u + s.off[0]), y: r3(y), z: r3(g.a[1] + dir[1] * u + s.off[1]) };
      }
      return { items: out, inner: inner.map((i) => moveInner(i, (x, z) => plan.shiftBox([x, x, z, z], from, to))), openings: raw.map((o) => ({ ...o, u: r3(plan.shiftU(o.wall, o.u, from, to)) })) };
    };
  }

  // redo: the piece in other shapes or colours (adjust.js). What it was made of is kept aside, so taking redo away brings it back.
  function moving(holder, model) { const m = cleanMoves(model.moves, model.parts.length), run = m.length ? setMoving(holder, m) : null; run?.bake(); return run; } // motion.js
  const motionsOf = (it) => [it.all, it.redone ? it.anew : it.asBuilt].filter(Boolean);
  function reshape(it, redo) {
    const key = redo && Array.isArray(redo.parts) && redo.parts.length ? JSON.stringify(redo) : '';
    if ((it.redone || '') === key) return;
    if (!it.first) { it.first = it.body.children.filter((c) => !c.userData.thing); if (it.hs && !it.group.userData.hotspot) it.group.userData.hotspot = it.hs; }
    it.newer?.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); it.newer?.removeFromParent(); it.newer = null; it.anew?.end(); it.anew = null;
    for (const c of it.first) if (key) c.removeFromParent(); else it.body.add(c);
    if (key) { it.newer = group(it.body); painter({ mats: redo.mats }).parts(it.newer, redo.parts); shadows(it.newer); it.anew = moving(it.newer, redo); bakeStatic(it.newer); }
    it.redone = key;
  }

  // The box around a piece in its own coordinates, before stretching.
  function boxOf(it) { return motionsOf(it).reduce((then, m) => () => m.rest(then), () => boxNow(it))(); }
  function boxNow(it) {
    const inv = new THREE.Matrix4().copy(it.body.matrixWorld).invert(), box = new THREE.Box3(), m = new THREE.Matrix4();
    it.body.traverse((o) => {
      if (!o.isMesh || o.userData.thing) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)));
    });
    return box;
  }

  const shown = (it) => { for (let i = it; i; i = i.parent) if (!i.group.visible) return false; return true; };
  // Tie a place in the world to a piece: the returned function says where that place is now (null = the piece is put away).
  // Call after finish(), before a layout is applied.
  function anchor(id, x, y, z) {
    const it = items.get(id), local = it.body.worldToLocal(new THREE.Vector3(x, y, z)), q0 = turn(it);
    return () => (shown(it) ? { pos: it.body.localToWorld(local.clone()), turn: turn(it) - q0 } : null);
  }
  // The little me sits or stands by a piece: the returned function moves her spot along. gone: where and how without the piece.
  function seat(spot, id, gone) {
    const home = { pos: spot.pos.clone(), rotY: spot.rotY, pose: spot.pose }, where = anchor(id, home.pos.x, home.pos.y, home.pos.z);
    return () => {
      const w = where();
      if (w) { spot.pos.copy(w.pos); spot.rotY = home.rotY + w.turn; spot.pose = home.pose; } else { spot.pos.copy(gone.pos || home.pos); spot.rotY = home.rotY; spot.pose = gone.pose; }
    };
  }
  // A sticky note on a wall or on the floor: the returned function says where it is after the place changed size (null = on neither).
  function noteAnchor(p, n) {
    const from = size, q0 = root.worldToLocal(p.clone()), out3 = (x, y, z) => root.localToWorld(new THREE.Vector3(x, y, z));
    for (const w of walls) {
      if (!w.id || !w.group.visible) continue;
      const { u, inset } = onWall(w, q0.x, q0.z);
      if (u < -0.1 || u > w.len + 0.1 || p.y < 0 || Math.min(Math.abs(inset), Math.abs(inset + 0.1)) > 0.05 || Math.abs(n.dot(w.n)) < 0.7) continue;
      const side = n.dot(w.n) > 0 ? 1 : -1;
      return () => {
        const to = Math.max(0.1, Math.min(w.len - 0.1, plan.shiftU(w.id, u, from, size))), q = wallPose(w, to, inset);
        return { pos: out3(q.x, Math.min(p.y, w.top(to) - 0.12), q.z), normal: w.n.clone().multiplyScalar(side) };
      };
    }
    const b = plan.bounds(from);
    if (q0.x <= b.x0 || q0.x >= b.x1 || q0.z <= b.z0 || q0.z >= b.z1) return null;
    return () => { const [dx, dz] = plan.shiftBox([q0.x, q0.x, q0.z, q0.z], from, size); return { pos: out3(q0.x + dx, q0.y, q0.z + dz), normal: n.clone() }; };
  }
  const turn = (it) => { let r = 0; for (let i = it; i; i = i.parent) r += i.group.rotation.y; return r; };

  // Would somebody walking from a to b ([x, z]) go through a wall inside the room? Not where it has a door.
  const blocked = (a, b) => walls.some((w) => w.added && crosses(w, a, b, openings));

  const room = { root, plan, blocked, items, walls, outer, wallById, add, finish, bake, apply, pose, boxOf, shown, canTap: (it) => motionsOf(it).some((m) => m.tap), tapIt(it) { for (const m of motionsOf(it)) m.toggle(); }, anchor, objectOf, isClosed, doorObject, pieceOf, fit, onWall, wallPose, wallOf, turn, measure, seat, noteAnchor, get size() { return size; },
    get openings() { return openings; }, get defaultOpenings() { return defaults; } };
  return room;
}
// The things made from photos, for a room that is built anew: what they stood on is gone, so they wait in the middle, the hanging ones on the north wall.
export function keepOwn(added, [x, y, z], stands = () => false) {
  return (Array.isArray(added) ? added : []).filter(isOwn).map((a, i) => {
    if (a.on ? stands(a.on) : stands('')) return a;
    const { on, ...o } = a, side = ((i % 5) - 2) * 0.3;
    return o.cat === 'wall' ? { ...o, x: r3(x + side), y: num(o.y, 1.3), z: r3(num(o.model.dim?.[2], 0.05) / 2 + 0.004), r: 0 } : { ...o, x: r3(x + side), y, z: r3(z + Math.floor(i / 5) * 0.3), r: 0 };
  });
}
// The cottage's pieces are drawn by code. source(place) → its room, built somewhere out of sight, so a copy can stand in any other room (main.js).
let source = () => null;
export const setSources = (fn) => { source = fn; };
// What a piece of the library looks like, for its small picture.
export function drawPiece(p) {
  const g = new THREE.Group();
  if (Array.isArray(p.redo?.parts)) painter({ mats: p.redo.mats }).parts(g, p.redo.parts);
  else if (isOwn(p)) painter(p.model).parts(g, p.model.parts);
  else if (p.kind === 'copy') { const it = source(p.src)?.items.get(p.of); if (it) copyOf(it, g); }
  else if (KINDS[p.kind]) buildKind(g, p.kind, p.style || KINDS[p.kind].styles[0][0], p.kind === 'loft' ? loftOf(p) : p.params ? cleanParams(p.kind, p.params) : undefined);
  const fx = buildFx(fxOf(p)); if (fx) g.add(fx);
  g.scale.set(num(p.sx, 1, 0.1, 6), num(p.sy, 1, 0.1, 6), num(p.sz, 1, 0.1, 6));
  return g;
}
const pictures = new THREE.TextureLoader(); pictures.setCrossOrigin('anonymous');
const isOwn = (a) => a.kind === 'own' && Array.isArray(a.model?.parts);
const cleanParams = (kind, p) => Object.fromEntries(Object.entries(KINDS[kind].params || {}).map(([k, d]) => [k, typeof d === 'number' ? num(p[k], d, d * 0.4, d * 2.5) : /^#[0-9a-f]{6}$/i.test(p[k]) ? p[k] : d]));
// The shapes of a piece once more, only the shapes: what it opens and what lies in it stay with the first one.
function copyOf(from, to) {
  for (const c of from.first || from.body.children) {
    if (c.userData.thing) continue;
    const n = c.clone(true), gone = []; n.traverse((o) => { o.visible = true; o.userData = { ...(o.userData.noBake ? { noBake: true } : {}) }; if (o.isSprite || o.isLight) gone.push(o); });
    for (const o of gone) o.removeFromParent(); to.add(n);
  }
}
export const r3 = (v) => Math.round(v * 1000) / 1000;
