// 让 AI 改一处: the owner says what is not right, in words, with photos if they like, and only that is changed (room-editor.js).
// The scene goes to our server function (step 'edit') as a short list: what stands where, how big, in which colours. Back comes a list
// of changes. Each one is checked here and written into the draft of the layout, so it is seen at once and 撤销 takes all of it back.
// New shapes or colours of a piece are kept in its entry as redo: { dim, mats, parts, moves } (room.js, motion.js), so what it opens and what was written stay.
import * as THREE from 'three';
import { cleanMoving } from './from-photos.js';
import { cleanMoves } from './motion.js';
import { KINDS } from './furniture.js';
import { isAround } from './surroundings.js';
import { isSide, WINDOW_STYLES, DOOR_STYLES } from './walls.js';
import { r3 } from './room.js';

const DEG = Math.PI / 180, r2 = (v) => Math.round(v * 100) / 100, fin = Number.isFinite, hex = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), list = (v, n) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, n) : []);

// The shapes a piece has now, or null when it is not made of ours (the ready-made furniture and the cottage's own pieces).
export function shapesOf(it, entry, house) {
  if (entry?.redo) return entry.redo;
  if (entry?.model) return entry.model;
  const own = !it.added && house?.items?.find?.((x) => x.id === it.id);
  if (!own || !Array.isArray(own.parts) || !own.parts.length) return null;
  const mats = [], at = new Map(), use = (i) => { if (!at.has(i)) at.set(i, mats.push({ ...house.mats?.[i] }) - 1); return at.get(i); };
  if (own.parts.some((p) => Array.isArray(p.m) || house.mats?.[p.m]?.t || !['b', 'c', 's'].includes(p.g?.[0]))) return null; // with pictures on it
  return { parts: own.parts.map((p) => ({ ...p, m: use(p.m) })), mats };
}
// Our shapes in the words of the AI (from-photos.js: cleanParts, the other way round).
const told = (m) => m.parts.map((p) => {
  const g = p.g, s = p.s || [1, 1, 1], size = g[0] === 'b' ? [g[1] * s[0], g[2] * s[1], g[3] * s[2]] : g[0] === 's' ? s.map((v) => v * g[1] * 2) : [s[0] * g[2] * 2, s[1] * g[3], s[2] * g[2] * 2];
  return [g[0] === 'b' ? 'box' : g[0] === 's' ? 'ball' : g[1] < g[2] ? 'cone' : 'cylinder', size.map(r3), p.at.map(r3), (p.r || [0, 0, 0]).map((v) => Math.round(v / DEG)), m.mats[p.m]?.c || '#cccccc'];
});

const toldMoves = (m, near) => (!m?.length ? {} : near ? { moves: m } : { moving: true });

// ed: what the editor lends us (room-editor.js: adjustKit)
export function describe(ed, text, focus) {
  const { room, plan, house } = ed, back = room.root.getWorldPosition(new THREE.Vector3()), items = [], stored = [];
  room.root.updateMatrixWorld(true);
  for (const it of room.items.values()) {
    if (it.kind === 'stairs' || it.plays) continue;
    if (ed.peek(it).away) continue; // 我的库
    if (!room.shown(it)) { if (!it.parent || room.shown(it.parent)) stored.push([it.id, it.name]); continue; }
    const box = placeOf(room, it, back), e = ed.peek(it), shapes = shapesOf(it, e, house), near = it.id === focus || (it.name.length > 1 && text.includes(it.name));
    const w = it.cat === 'wall' ? room.wallOf(it) : null;
    items.push({ id: it.id, name: it.name, size: ed.sizeOf(it).map(r2), ...(w ? { wall: w.id, x: r2(room.onWall(w, it.group.position.x, it.group.position.z).u) } : { x: r2(box.x), z: r2(box.z), turn: Math.round(room.turn(it) / DEG) }), y: r2(box.y),
      ...(it.parent ? { on: it.parent.id } : {}), ...(shapes ? { colors: [...new Set(shapes.mats.map((m) => m.c))] } : {}), ...(it.kind ? { style: room.pose(it, ed.here()).style, styles: KINDS[it.kind].styles.map((s) => [s[0], s[1]]) } : {}),
      ...(near && shapes ? { shapes: told(shapes) } : {}), ...toldMoves(shapes?.moves || e?.moves, near) });
  }
  const b = plan.bounds(room.size);
  return { ...(focus ? { about: focus } : {}), fixed: !!plan.fixed, area: [b.x0, b.x1, b.z0, b.z1].map(r2), ...(plan.fixed ? {} : { size: ed.canSize(), look: ed.look(), around: ed.around(), ...(plan.sides ? { sides: Object.fromEntries(ed.sideIds().map((s) => [s, ed.sideOf(s)])) } : {}) }),
    walls: room.walls.filter((w) => w.id && !w.interior).map((w) => ({ id: w.id, from: w.a.map(r2), length: r2(w.len), ...(w.added ? { inside: true } : {}) })),
    openings: room.openings.filter((o) => !o.off).map(({ id, kind, wall, u, w, sill, h, style, curtain }) => ({ id, kind, wall, center: r2(u), width: r2(w), sill: r2(sill), height: r2(h), style, curtain: !!curtain })), items, stored };
}
// The middle of a piece's footprint and its lower edge, inside the room.
function placeOf(room, it, back = room.root.getWorldPosition(new THREE.Vector3())) {
  it.group.updateWorldMatrix(true, true);
  const box = room.boxOf(it).applyMatrix4(it.body.matrixWorld), c = box.getCenter(new THREE.Vector3()).sub(back);
  return { x: c.x, y: box.min.y - back.y, z: c.z };
}

// Writes the changes into the draft → how many there were. Called inside one step of 撤销.
export function carryOut(ed, plan0) {
  const { room, house } = ed, item = (id) => room.items.get(id), b = () => ed.plan.bounds(room.size);
  let done = 0;
  const did = (ok = true) => { if (ok !== false) done++; };
  const R = plan0?.room || {};
  if (!ed.plan.fixed) {
    const want = { ...room.size }; let grows = false;
    for (const [k, v] of [['w', R.w], ['l', R.l], ['h', R.h]]) if (k in want && fin(v) && v > 0 && Math.abs(v - want[k]) > 0.02) { want[k] = v; grows = true; }
    if (grows) { ed.setSize(want); did(); }
    if (ed.paints) {
      const look = {}, wall = hex(R.wall_color), color = hex(R.floor_color);
      if (wall) look.wall = wall;
      if (color) look.floor = ['boards', 'tiles'].includes(R.floor_kind) ? { kind: R.floor_kind, color } : color;
      if (Object.keys(look).length) { ed.change((d) => { d.look = { ...d.look, ...look }; }); did(); }
    }
    if (isAround(R.around) && R.around !== ed.around()) { ed.change((d) => { d.around = R.around; }); did(); }
    const sides = Object.fromEntries(Object.entries(R.sides || {}).filter(([k, v]) => ed.plan.sides && ed.sideIds().includes(k) && isSide(v) && v !== ed.sideOf(k)));
    if (Object.keys(sides).length) { ed.setSides({ ...Object.fromEntries(ed.sideIds().map((s) => [s, ed.sideOf(s)])), ...sides }); did(); }
    for (const o of list(plan0.openings, 12)) {
      const now = room.openings.find((x) => x.id === o.id), wall = room.wallById(o.wall) && !room.wallById(o.wall).interior ? o.wall : null;
      if (o.remove) { if (now) did(ed.patchOpening(now.id, { off: true, gone: Date.now() })); continue; }
      const kind = now?.kind || (o.kind === 'door' ? 'door' : 'window'), styles = (kind === 'door' ? DOOR_STYLES : WINDOW_STYLES).map((s) => s[0]);
      const next = { ...(wall ? { wall } : {}), ...(fin(o.center) ? { u: o.center } : {}), ...(o.width > 0 ? { w: clamp(o.width, 0.25, 6) } : {}), ...(o.height > 0 ? { h: clamp(o.height, 0.25, 2.5) } : {}), ...(kind === 'window' && o.sill > 0 ? { sill: clamp(o.sill, 0.05, 2.5) } : {}), ...(styles.includes(o.style) ? { style: o.style } : {}), curtain: kind === 'window' && !!o.curtain };
      if (now) did(ed.patchOpening(now.id, next)); else if (wall) did(ed.newOpening({ kind, u: 1, w: kind === 'door' ? 0.85 : 1.1, sill: kind === 'door' ? 0 : 0.9, h: kind === 'door' ? 2 : 1.2, style: styles[0], ...next }));
    }
  }
  for (const id of (Array.isArray(plan0.remove) ? plan0.remove : []).slice(0, 40)) if (item(id) && room.shown(item(id)) && !item(id).plays) { ed.remove(id); did(); }
  for (const id of (Array.isArray(plan0.bring_back) ? plan0.bring_back : []).slice(0, 40)) if (item(id) && !room.shown(item(id)) && !ed.peek(item(id)).away) { ed.bringBack(id); did(); }
  for (const s of list(plan0.styles, 40)) { const it = item(s.id); if (it?.kind && it.kind !== 'stairs' && KINDS[it.kind].styles.some((x) => x[0] === s.style)) { ed.patch(it, { style: s.style, redo: undefined }); did(); } }
  for (const c of list(plan0.recolor, 40)) {
    const it = item(c.id), m = it && shapesOf(it, ed.peek(it), house), to = new Map(list(c.colors, 24).filter((x) => hex(x.from) && hex(x.to)).map((x) => [hex(x.from), hex(x.to)]));
    if (!m || !m.mats.some((x) => to.has(hex(x.c)))) continue;
    ed.patch(it, { redo: { ...m, mats: m.mats.map((x) => ({ ...x, c: to.get(hex(x.c)) || x.c, ...(x.e ? { e: to.get(hex(x.e)) || x.e } : {}) })) } }); did();
  }
  const fresh = [], made = new Set(); // things in a new shape: how they move came with it
  for (const [k, p] of list(plan0.build, 8).entries()) {
    const dim = [p.w, p.h, p.d].map((v, i) => r3(clamp(fin(v) ? v : 0.3, 0.01, i === 1 ? 3.4 : 5))), mats = [], old = item(p.replaces);
    const { parts, moves } = cleanMoving(p.parts, list(plan0.moves, 24).filter((m) => m.id === `new${k}` || (old && m.id === old.id)), dim, mats);
    if (!parts.length || old?.kind === 'stairs' || old?.plays) continue;
    const model = { dim, mats, parts, ...(moves.length ? { moves } : {}) };
    if (old) { made.add(old.id); ed.patch(old, { redo: model, moves: undefined, sx: 1, sy: 1, sz: 1 }); did(); continue; }
    const cat = { table: 'top', wall: 'wall' }[p.place] || 'floor';
    const id = ed.add({ name: String(p.name || '').trim().slice(0, 24) || '物品', cat: cat === 'wall' && ed.plan.fixed ? 'top' : cat, model });
    if (id) { fresh.push([id, p]); did(); }
  }
  for (const id of new Set(list(plan0.moves, 24).map((m) => m.id))) { // what moves from now on, and how; 'still' alone: it stops
    const it = item(id); if (!it || made.has(id) || it.kind === 'stairs' || it.plays || it.photo) continue;
    const said = list(plan0.moves, 24).filter((m) => m.id === id), m = shapesOf(it, ed.peek(it), house);
    if (m) {
      const { moves: was, ...still } = m, moves = cleanMoves(said, m.parts.length);
      if (moves.length || was || ed.peek(it)?.moves) { ed.patch(it, { redo: moves.length ? { ...still, moves } : still, moves: undefined }); did(); }
      continue;
    }
    // ready-made: all of it moves. The AI measures from the middle of its footprint, we from its own starting point
    const b = room.boxOf(it), c = b.getCenter(new THREE.Vector3()), P = room.pose(it, ed.here()), k = { x: P.sx, y: P.sy, z: P.sz }, moves = cleanMoves(said.map((x) => ({ ...x, parts: [], at: [c.x + (x.at?.[0] || 0) / k.x, b.min.y + (x.at?.[1] || 0) / k.y, c.z + (x.at?.[2] || 0) / k.z], ...(x.how === 'slide' ? { by: x.by / (k[x.axis] || 1) } : {}) })));
    if (moves.length || ed.peek(it)?.moves) { ed.patch(it, { moves: moves.length ? moves : undefined }); did(); }
  }
  for (const s of list(plan0.resize, 40)) {
    const it = item(s.id); if (!it || it.kind === 'stairs') continue;
    const now = ed.sizeOf(it), P = room.pose(it, ed.here()), want = [s.w, s.h, s.d];
    if (!want.some((v, i) => v > 0 && Math.abs(v - now[i]) > 0.005)) continue;
    ed.patch(it, Object.fromEntries(['sx', 'sy', 'sz'].map((k, i) => [k, r3(clamp(want[i] > 0 && now[i] > 0.001 ? (P[k] * want[i]) / now[i] : P[k], 0.1, 6))]))); did();
  }
  for (const p of list(plan0.place, 40)) { const it = item(p.id); if (it && it.kind !== 'stairs' && room.shown(it)) { put(it, p); did(); } }
  for (const [id, p] of fresh) put(item(id), p, true);
  return done;

  function put(it, p, first = false) {
    const inside = b(), y = fin(p.y) ? clamp(p.y, 0, inside.h || 3.4) : null;
    if (it.cat === 'wall') {
      const w = room.wallById(p.wall) || room.wallOf(it) || room.walls.find((x) => x.id && !x.interior), at = room.wallPose(w, clamp(fin(p.x) ? p.x : w.len / 2, 0.05, w.len - 0.05), it.inset);
      return ed.patch(it, { x: r3(at.x), z: r3(at.z), r: r3(at.r), y: r3(y ?? 1.3) });
    }
    const on = item(p.on), under = on && on !== it && room.shown(on) && on.cat !== 'wall' && it.cat === 'top' ? on : null;
    if (it.own && it.cat === 'top') ed.edit(it, (e) => { if (under) e.on = under.id; else delete e.on; });
    if (fin(p.turn)) ed.patch(it, { r: r3(p.turn * DEG - (it.parent ? room.turn(it.parent) : 0)) });
    if (first) ed.patch(it, { x: 0, y: 0, z: 0 });
    // moved by as much as its middle has to move, whatever its own starting point is
    const now = placeOf(room, it), x = clamp(fin(p.x) ? p.x : now.x, inside.x0, inside.x1), z = clamp(fin(p.z) ? p.z : now.z, inside.z0, inside.z1);
    let lift = y === null ? 0 : y - now.y;
    if (it.parent) { const t = placeOf(room, it.parent), top = t.y + ed.sizeOf(it.parent)[1]; if (y === null || y < 0.05 || y > top + 0.02) lift = first || y !== null ? top - now.y : 0; } else if (it.cat === 'top' && !under) lift = -now.y;
    const world = it.group.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(x - now.x, lift, z - now.z)), local = (it.parent ? it.parent.group : room.root).worldToLocal(world), s = it.parent ? room.pose(it.parent, ed.here()) : { sx: 1, sy: 1, sz: 1 };
    ed.patch(it, { x: r3(local.x / s.sx), y: r3(local.y / s.sy), z: r3(local.z / s.sz) });
  }
}
