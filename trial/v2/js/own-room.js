// A house of its owner's own instead of the cottage: put together in the setup (setup.js, starter.js), read from photos, or measured.
// One square room, or an L (a main room and a small entry with the front door), with exactly the pieces that stand in it.
// The numbers and the furniture are private: they are only in the database (site row `house`), never in this repository.
//
// house = {
//   size:   { w, l, h, a, d }      main room west to east and north to south, ceiling, entry width and depth (metres); no a, d: no entry
//   look:   { wall, floor }        a colour; floor: a colour, the number of a material, or { kind: 'boards' | 'tiles', color }
//   walls:  { <wall id>: [{ id, u0, u1, sill, head, kind, style, curtain }] }   north, east, south, step, door, west
//   sides:  { <wall id>: 'fence' | 'rail' | 'low' | 'none' }   outdoors: what stands there instead of a wall (walls.js) · around: surroundings.js
//   mats:   [{ c, r, m, o, t, rep, e, i, s }]   colour, roughness, metalness, opacity, picture (a key of tex), repeats, glow, strength, both sides
//   tex:    { <key>: 'data:image/…' }
//   items:  [{ id, name, cat, wall, on, at: [x, y, z], r, hs, parts: [{ g, at, r, s, m }] }]   hs: the object (objects.js) it opens
//           or kind, style, params instead of parts: furniture that comes in several styles (furniture.js)
//   keep:   { <piece of the cottage>: { at, r, cat, wall, on } }   pieces of the cottage that stand here too
//   absent: [object ids]           objects that have no place in this house
//   me:     { desk, bed, kitchen, guitar: { at, r, pose, on, gone } }   where the little me is
//   cats, hides: [{ p, sit, on }] · lamps: [{ on, at, color, power }] · slots: { <shelf>: { on, y, x0, step, z, max } } · front: { mat, plant, note }
// }
import * as THREE from 'three';
import { B, mat, shadows, bakeStatic, boardTex, tileTex } from './kit.js';
import { T } from './walls.js';
import { shiftIn, rect, mid } from './house.js';
import { around } from './floors.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const RANGE = { w: [2, 6], l: [2, 6], h: [2, 3.4], a: [0.6, 3], d: [0.3, 3] };
const BEHIND = 0.75; // how deep a closet behind the south wall may be
export const isOwnRoom = (house) => !!house?.size && ['w', 'l', 'h'].every((k) => Number.isFinite(house.size[k])) && Array.isArray(house.items);
export const planOf = (size) => (Number.isFinite(size.a) && Number.isFinite(size.d) ? ownPlan : boxPlan)(size);

/* ---------------- the plan (house.js: plans) ---------------- */
export function ownPlan(original) {
  const limits = (s, key) => {
    let [a, b] = RANGE[key];
    if (key === 'w') a = Math.max(a, s.a + 0.6);
    if (key === 'a') b = Math.min(b, s.w - 0.6);
    return [r3(a), r3(b)];
  };
  const clean = (size) => {
    const s = {};
    for (const k in RANGE) s[k] = r3(Math.max(RANGE[k][0], Math.min(RANGE[k][1], Number.isFinite(size?.[k]) ? size[k] : original[k])));
    s.a = Math.min(s.a, limits(s, 'a')[1]);
    return s;
  };
  original = clean(original);
  const rooms = (s) => ({ main: [0, s.w, 0, s.l], entry: [0, s.a, s.l, s.l + s.d], closet: [s.a, s.w, s.l, s.l + BEHIND] });
  const roomAt = (x, z, s) => (z < s.l ? 'main' : x < s.a ? 'entry' : 'closet');
  const up = { axis: 'y', keys: { h: -1 } };
  return {
    original, clean, limits, same: (a, b) => Object.keys(RANGE).every((k) => Math.abs(a[k] - b[k]) < 0.0005),
    extent: (s) => [s.w, s.l + s.d],
    specs(s) {
      const e = T / 2, L = s.l + s.d, top = () => s.h, center = [s.w / 2, s.l / 2], entry = [s.a / 2, s.l + s.d / 2];
      return {
        north: { a: [-e, -e], b: [s.w + e, -e], center, top }, east: { a: [s.w + e, -e], b: [s.w + e, s.l + e], center, top },
        south: { a: [s.a + e, s.l + e], b: [s.w + e, s.l + e], center, top }, step: { a: [s.a + e, s.l + e], b: [s.a + e, L + e], center: entry, top },
        door: { a: [-e, L + e], b: [s.a + e, L + e], center: entry, top }, west: { a: [-e, -e], b: [-e, L + e], center, top },
      };
    },
    shiftU: (wall, u, from, to) => (wall === 'west' && u > from.l + T / 2 ? u + to.l - from.l : u),
    shiftBox(box, from, to) { const name = roomAt((box[0] + box[1]) / 2, (box[2] + box[3]) / 2, from); return shiftIn(box, rooms(from)[name], rooms(to)[name]); },
    bounds: (s) => ({ x0: 0, x1: s.w, z0: 0, z1: s.l + Math.max(s.d, BEHIND), h: s.h }), ground: () => 0, put: [r3(original.w / 2), 0, r3(original.l * 0.6)],
    wallNames: { north: '北墙', east: '东墙', south: '南墙', step: '门厅东墙', door: '大门那面墙', west: '西墙' },
    flat(s) {
      const L = s.l + s.d, west = { axis: 'x', keys: { w: -1, a: -1 }, anchor: true };
      return {
        box: [0, s.w, 0, L],
        rooms: [{ name: '房间', shape: rect(0, s.w, 0, s.l), at: mid(0, s.w, 0, s.l) }, { name: '门厅', shape: rect(0, s.a, s.l, L), at: mid(0, s.a, s.l, L) }],
        edges: [
          { id: 'north', name: '北墙', a: [0, 0], b: [s.w, 0], key: 'w', out: [0, -1], move: { axis: 'z', keys: { l: -1 }, anchor: true } },
          { id: 'west1', name: '房间西墙', a: [0, 0], b: [0, s.l], key: 'l', out: [-1, 0], move: west },
          { id: 'west2', name: '门厅西墙', a: [0, s.l], b: [0, L], key: 'd', out: [-1, 0], move: west },
          { id: 'east', name: '东墙', a: [s.w, 0], b: [s.w, s.l], key: 'l', out: [1, 0], move: { axis: 'x', keys: { w: 1 } } },
          { id: 'open', name: '房间和门厅之间', open: true, a: [0, s.l], b: [s.a, s.l], key: 'a', out: [0, -1], move: { axis: 'z', keys: { l: 1, d: -1 } } },
          { id: 'south', name: '南墙', a: [s.a, s.l], b: [s.w, s.l], out: [0, 1], move: { axis: 'z', keys: { l: 1, d: -1 } } },
          { id: 'step', name: '门厅东墙', a: [s.a, s.l], b: [s.a, L], key: 'd', out: [1, 0], move: { axis: 'x', keys: { a: 1 } } },
          { id: 'door', name: '大门那面墙', a: [0, L], b: [s.a, L], key: 'a', out: [0, 1], move: { axis: 'z', keys: { d: 1 } } },
        ],
        dims: { w: [[0, s.l * 0.45], [s.w, s.l * 0.45]], l: [[s.w * 0.45, 0], [s.w * 0.45, s.l]], a: [[0, s.l + s.d / 2], [s.a, s.l + s.d / 2]], d: [[s.a / 2, s.l], [s.a / 2, L]] },
      };
    },
    side: (s) => ({
      box: [0, s.w, -s.h, 0], rooms: [{ name: '房间', shape: rect(0, s.w, -s.h, 0), at: [s.w / 2, -s.h / 2] }],
      edges: [
        { id: 'left', name: '西墙', a: [0, 0], b: [0, -s.h], key: 'h', keyName: '墙高', out: [-1, 0], move: up },
        { id: 'right', name: '东墙', a: [s.w, 0], b: [s.w, -s.h], key: 'h', keyName: '墙高', out: [1, 0], move: up },
        { id: 'top', name: '墙顶', a: [0, -s.h], b: [s.w, -s.h], quiet: true, key: 'h', keyName: '墙高', out: [0, -1], move: up },
      ],
      dims: { h: [[s.w / 2, 0], [s.w / 2, -s.h]] },
    }),
  };
}

// One square room; the front door is usually in the south wall.
function boxPlan(original) {
  const KEYS = ['w', 'l', 'h'], limits = (s, key) => RANGE[key];
  const clean = (size) => Object.fromEntries(KEYS.map((k) => [k, r3(Math.max(RANGE[k][0], Math.min(RANGE[k][1], Number.isFinite(size?.[k]) ? size[k] : original[k])))]));
  original = clean(original);
  const up = { axis: 'y', keys: { h: -1 } };
  return {
    original, clean, limits, same: (a, b) => KEYS.every((k) => Math.abs(a[k] - b[k]) < 0.0005),
    extent: (s) => [s.w, s.l],
    specs(s) {
      const e = T / 2, W = s.w + e, L = s.l + e, center = [s.w / 2, s.l / 2], top = () => s.h;
      return { north: { a: [-e, -e], b: [W, -e], center, top }, east: { a: [W, -e], b: [W, L], center, top }, south: { a: [-e, L], b: [W, L], center, top }, west: { a: [-e, -e], b: [-e, L], center, top } };
    },
    shiftU: (wall, u) => u,
    shiftBox: (box, from, to) => shiftIn(box, [0, from.w, 0, from.l], [0, to.w, 0, to.l]),
    bounds: (s) => ({ x0: 0, x1: s.w, z0: 0, z1: s.l, h: s.h }), ground: () => 0, put: [r3(original.w / 2), 0, r3(original.l * 0.6)],
    wallNames: { north: '北墙', east: '东墙', south: '南墙', west: '西墙' },
    flat: (s) => ({
      box: [0, s.w, 0, s.l], rooms: [{ name: '房间', shape: rect(0, s.w, 0, s.l), at: mid(0, s.w, 0, s.l) }],
      edges: [
        { id: 'north', name: '北墙', a: [0, 0], b: [s.w, 0], key: 'w', out: [0, -1], move: { axis: 'z', keys: { l: -1 }, anchor: true } },
        { id: 'west', name: '西墙', a: [0, 0], b: [0, s.l], key: 'l', out: [-1, 0], move: { axis: 'x', keys: { w: -1 }, anchor: true } },
        { id: 'south', name: '南墙', a: [0, s.l], b: [s.w, s.l], key: 'w', out: [0, 1], move: { axis: 'z', keys: { l: 1 } } },
        { id: 'east', name: '东墙', a: [s.w, 0], b: [s.w, s.l], key: 'l', out: [1, 0], move: { axis: 'x', keys: { w: 1 } } },
      ],
      dims: { w: [[0, s.l * 0.45], [s.w, s.l * 0.45]], l: [[s.w * 0.45, 0], [s.w * 0.45, s.l]] },
    }),
    side: (s) => ({
      box: [0, s.w, -s.h, 0], rooms: [{ name: '房间', shape: rect(0, s.w, -s.h, 0), at: [s.w / 2, -s.h / 2] }],
      edges: [
        { id: 'left', name: '西墙', a: [0, 0], b: [0, -s.h], key: 'h', keyName: '墙高', out: [-1, 0], move: up },
        { id: 'right', name: '东墙', a: [s.w, 0], b: [s.w, -s.h], key: 'h', keyName: '墙高', out: [1, 0], move: up },
        { id: 'top', name: '墙顶', a: [0, -s.h], b: [s.w, -s.h], quiet: true, key: 'h', keyName: '墙高', out: [0, -1], move: up },
      ],
      dims: { h: [[s.w / 2, 0], [s.w / 2, -s.h]] },
    }),
  };
}

/* ---------------- drawing ---------------- */
const num = (v, d = 0, a = -20, b = 20) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
const color = (c, d = '#cccccc') => (/^#[0-9a-f]{6}$/i.test(c) ? c : d);
export const at3 = (p) => [0, 1, 2].map((i) => num(p?.[i]));

// The materials and shapes of one house; every size, colour and picture is checked, because somebody else wrote them.
export function painter(house) {
  const pictures = new Map(), mats = new Map(), loader = new THREE.TextureLoader();
  function picture(key, rep) {
    const url = house.tex?.[key], id = key + (rep || '');
    if (typeof url !== 'string' || !/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(url)) return null;
    if (!pictures.has(id)) {
      const t = loader.load(url);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(num(rep[0], 1), num(rep[1], 1)); }
      pictures.set(id, t);
    }
    return pictures.get(id);
  }
  function material(i) {
    if (mats.has(i)) return mats.get(i);
    const d = house.mats?.[i] || {}, map = d.t ? picture(d.t, d.rep) : null, o = num(d.o, 1, 0, 1);
    const m = new THREE.MeshStandardMaterial({ color: color(d.c), map, roughness: num(d.r, 0.85, 0, 1), metalness: num(d.m, 0, 0, 1),
      transparent: o < 1, opacity: o, depthWrite: o === 1, side: d.s ? THREE.DoubleSide : THREE.FrontSide });
    if (d.e) { m.emissive.set(color(d.e, '#000000')); m.emissiveMap = map; m.emissiveIntensity = num(d.i, 1, 0, 2) * 0.65; }
    mats.set(i, m);
    return m;
  }
  const size = (v) => num(v, 0.1, 0.0005, 10);
  function shape(g) {
    if (g[0] === 'b') return new THREE.BoxGeometry(size(g[1]), size(g[2]), size(g[3]));
    if (g[0] === 'c') return new THREE.CylinderGeometry(num(g[1], 0.1, 0, 10), num(g[2], 0.1, 0, 10), size(g[3]), num(g[4], 16, 3, 32) | 0, 1, !!g[5]);
    if (g[0] === 's') return new THREE.SphereGeometry(size(g[1]), 18, 12);
    return new THREE.PlaneGeometry(size(g[1]), size(g[2]));
  }
  function parts(parent, list) {
    for (const p of (Array.isArray(list) ? list : []).slice(0, 200)) {
      if (!Array.isArray(p?.g)) continue;
      const m = new THREE.Mesh(shape(p.g), Array.isArray(p.m) ? p.m.slice(0, 6).map(material) : material(p.m));
      m.position.set(...at3(p.at));
      if (p.r) m.rotation.set(...at3(p.r));
      if (p.s) m.scale.set(...[0, 1, 2].map((i) => num(p.s[i], 1, 0.001, 20)));
      parent.add(m);
    }
  }
  const wall = new THREE.MeshStandardMaterial({ color: color(house.look?.wall, '#e9dcc0'), roughness: 0.95 });
  function setLook(look) { house.look = { ...house.look, ...look }; wall.color.set(color(house.look.wall, '#e9dcc0')); }
  const grounds = new Map();
  function ground(f) { // boards or tiles in any colour; [material, metres of floor one picture covers]
    const c = color(f.color, '#b98a5e'), id = f.kind + c;
    if (!grounds.has(id)) {
      const tiles = f.kind === 'tiles', map = tiles ? tileTex(c, '#' + new THREE.Color(c).offsetHSL(0, 0, -0.05).getHexString()) : boardTex(c, 128, 8, false);
      grounds.set(id, [new THREE.MeshStandardMaterial({ map, roughness: tiles ? 0.65 : 0.85 }), tiles ? 0.6 : 1.1]);
    }
    return grounds.get(id);
  }
  // foundation and floor, drawn again for every size
  function shell(g, s, holes = []) { // holes: where stairs come up (floors.js)
    g.traverse((o) => { if (o.userData.baked || o.userData.floor) o.geometry.dispose(); });
    g.clear();
    for (const [x0, x1, z0, z1] of around([-0.1, s.w + 0.1, -0.1, s.l + 0.1], holes)) B(g, x1 - x0, 0.3, z1 - z0, '#8b7d68', (x0 + x1) / 2, -0.3, (z0 + z1) / 2, holes.length ? 0 : 0.01);
    if (s.a) B(g, s.a + 0.2, 0.3, s.d + 0.1, '#8b7d68', s.a / 2, -0.3, s.l + s.d / 2 + 0.05, 0.01);
    const f = house.look?.floor, [floor, unit] = Number.isInteger(f) ? [material(f)] : f?.kind ? ground(f) : [mat(color(f, '#d8c7a4'))];
    for (const [X0, X1, Z0, Z1] of [[0, s.w, 0, s.l], ...(s.a ? [[0, s.a, s.l, s.l + s.d]] : [])]) for (const [x0, x1, z0, z1] of around([X0, X1, Z0, Z1], holes)) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), floor);
      if (unit) { const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 - X0 + uv.getX(i) * (x1 - x0)) / unit, (Z1 - z1 + uv.getY(i) * (z1 - z0)) / unit); }
      m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.001, (z0 + z1) / 2); m.userData.floor = true; g.add(m);
    }
    shadows(g); bakeStatic(g);
  }
  return { parts, wall, shell, setLook };
}
