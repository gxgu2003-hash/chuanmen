// The room as a list of pieces I can change: every piece of furniture, plus the windows and doors in the walls.
// world.js registers the pieces in their original places; a saved layout (content.loadRoom) is applied on top.
//
// Layout = {
//   items:    { <id>: { x, y, z, r, sx, sy, sz, style, off } }   only what differs from the original (metres, radians, scale)
//   added:    [{ id, kind, style, x, y, z, r, sx, sy, sz, off }]  extra pieces from furniture.js
//   content:  { <item id>: { open, name, hint }, '@<object id>': { open } }  can it be opened, or is it only for show?
//             (missing = as built; name and hint: a plain piece I turned into a place for posts; '@…' = things that are not pieces here)
//   openings: [{ id, wall, kind, u, w, sill, h, style, curtain, off }]  all windows and doors, or missing = the original ones
// }
// A piece can stand on another one (the computer on the desk): it moves along, but is not stretched with it.
import * as THREE from 'three';
import { group, shadows, bakeStatic } from './kit.js';
import { KINDS, buildKind } from './furniture.js';
import { T } from './walls.js';
import { itemObjectId } from './objects.js';

const num = (v, d, a = -50, b = 50) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
const MARGIN = 0.1, GAP = 0.06; // openings keep away from the wall's ends and from each other

export function createRoom(root, walls) {
  const items = new Map();
  const outer = () => walls.filter((w) => w.id && !w.interior);
  const wallById = (id) => walls.find((w) => w.id === id);
  const doorHot = new Map(); // opening id → the clickable group of that door
  let defaults = [];         // the original windows and doors
  let openings = [];         // the current ones
  let content = {};          // layout.content

  /* ---------------- registering ---------------- */
  // cat: 'floor' | 'wall' | 'top' (stands on another piece). wall: id of the wall a 'wall' piece hangs on.
  function add(id, name, g, { cat = 'floor', kind = null, style = null, params = null, wall = null, added = false } = {}) {
    const it = { id, name, cat, kind, params, group: g, wall, added, inset: 0, style: null, skin: null, body: null, base: null };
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
    const c = content[it.id];
    if (it.hs) return c?.open === false ? null : it.hs;
    return c?.open ? itemObjectId(it.id) : null;
  }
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
      if (!w.id) continue;
      const now = openings.filter((o) => o.wall === w.id && !o.off), next = list.filter((o) => o.wall === w.id && !o.off);
      if (key(now) === key(next)) continue;
      w.setOpenings(next.map((o) => ({
        id: o.id, kind: o.kind, u0: o.u - o.w / 2, u1: o.u + o.w / 2, sill: o.kind === 'door' ? 0 : o.sill, head: (o.kind === 'door' ? 0 : o.sill) + o.h,
        style: o.style, curtain: o.curtain, glass: !(w.interior && o.kind === 'door'), hot: doorHot.get(o.id),
      })));
    }
    openings = list;
  }
  function cleanOpenings(list) {
    if (!Array.isArray(list)) return defaults;
    const out = [], seen = new Set();
    for (const o of list) {
      if (!o || !o.id || seen.has(o.id) || !wallById(o.wall) || !['window', 'door'].includes(o.kind)) continue;
      const c = { ...o, u: num(o.u, 1), w: num(o.w, 0.8, 0.25, 6), sill: num(o.sill, 1, 0, 2.5), h: num(o.h, 0.9, 0.25, 2.5) };
      const f = c.off ? c : fit(c, out);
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
    buildKind(it.skin, it.kind, style, it.params);
    shadows(it.skin); bakeStatic(it.skin);
    const hs = hotspotOf(it.skin);
    if (hs) it.skin.traverse((o) => { if (o.isMesh) o.userData.hs = hs; });
  }
  const scaleOf = (o) => [num(o?.sx, 1, 0.1, 6), num(o?.sy, 1, 0.1, 6), num(o?.sz, 1, 0.1, 6)];

  // Pose of a piece = its original place + what the layout says.
  function pose(it, layout) {
    const o = (it.added ? layout.added?.find((a) => a.id === it.id) : layout.items?.[it.id]) || {};
    const b = it.base, [sx, sy, sz] = scaleOf(o);
    return { x: num(o.x, b.x), y: num(o.y, b.y), z: num(o.z, b.z), r: num(o.r, b.r), sx, sy, sz, off: !!o.off, style: o.style || it.baseStyle || null };
  }

  function apply(layout) {
    layout = layout || {};
    content = layout.content && typeof layout.content === 'object' ? layout.content : {};
    const extra = new Map((Array.isArray(layout.added) ? layout.added : []).filter((a) => a && a.id && KINDS[a.kind]).map((a) => [a.id, a]));
    for (const it of [...items.values()]) if (it.added && !extra.has(it.id)) { it.group.removeFromParent(); items.delete(it.id); }
    for (const a of extra.values()) {
      if (items.has(a.id)) continue;
      add(a.id, KINDS[a.kind].name, group(root), { kind: a.kind, style: a.style, added: true });
      const it = items.get(a.id);
      wrap(it); it.base = { x: 1.45, y: 0, z: 2.2, r: 0 };
      shadows(it.group); bakeStatic(it.skin);
    }
    for (const it of items.values()) {
      const p = pose(it, layout), ps = it.parent ? pose(it.parent, layout) : { sx: 1, sy: 1, sz: 1 };
      setStyle(it, p.style);
      it.group.position.set(p.x * ps.sx, p.y * ps.sy, p.z * ps.sz);
      it.group.rotation.y = p.r;
      it.group.visible = !p.off;
      it.body.scale.set(p.sx, p.sy, p.sz);
    }
    setOpenings(cleanOpenings(layout.openings));
    root.updateMatrixWorld(true);
  }

  // The box around a piece in its own coordinates, before stretching.
  function boxOf(it) {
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
  const turn = (it) => { let r = 0; for (let i = it; i; i = i.parent) r += i.group.rotation.y; return r; };

  return { items, walls, outer, wallById, add, finish, bake, apply, pose, boxOf, shown, anchor, objectOf, isClosed, pieceOf, fit, onWall, wallPose, wallOf, turn,
    get openings() { return openings; }, get defaultOpenings() { return defaults; } };
}
export const r3 = (v) => Math.round(v * 1000) / 1000;
