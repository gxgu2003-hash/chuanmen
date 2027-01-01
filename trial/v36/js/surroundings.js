// What lies around a house or a scene: grass (as it always was), snowy mountains, a forest, the seaside, a city. world.js draws it,
// 编辑房间 → 房间 and setup.js choose it. Everything stands further out than the camera can go in its widest view, or is low.
import * as THREE from 'three';
import { B, C, S, mat, group, rng, bakeStatic } from './kit.js';
import { landOf } from './lands.js';

export const AROUND = [['grass', '草地'], ['snow', '雪山'], ['forest', '森林'], ['sea', '海边'], ['city', '城市']];
export const isAround = (id) => AROUND.some(([a]) => a === id) || !!landOf(id); // or one of my own (lands.js)
const GROUND = { grass: '#86a061', snow: '#cfd9e6', forest: '#7b8c4a', sea: '#ecd9ae', city: '#b9b7b2' };
const LEAF = ['#5c7a3e', '#6d8a45', '#486640', '#7d9450']; // moss and olive, as in a picture book
const Y = -0.3, MID = [4.5, 2.5]; // the ground, and the middle of it
let more = 0; // how much further out everything stands, where a garden or the cottage's other rooms need the space
const spot = (a, r) => [MID[0] + Math.cos(a) * (r + more), MID[1] + Math.sin(a) * (r + more)];

function pine(p, x, z, s, snow = false) {
  const g = group(p, x, Y, z);
  C(g, 0.07 * s, 0.1 * s, 0.4 * s, '#6b4a38', 0, 0, 0, 5);
  for (let i = 0; i < 3; i++) {
    C(g, 0.02, (0.62 - i * 0.15) * s, 0.75 * s, snow ? (i % 2 ? '#4f7d58' : '#446f4f') : LEAF[(Math.abs(Math.round(x * 3 + z)) + (i % 2)) % 4], 0, (0.35 + i * 0.45) * s, 0, 7);
    if (snow) C(g, 0.02, (0.36 - i * 0.09) * s, 0.42 * s, '#f6f9fb', 0, (0.7 + i * 0.45) * s, 0, 7);
  }
}
function round(p, x, z, s, r) {
  const g = group(p, x, Y, z);
  C(g, 0.08 * s, 0.12 * s, 0.9 * s, '#6f4e3b', 0, 0, 0, 6);
  for (let i = 0; i < 3; i++) S(g, (0.5 + r() * 0.2) * s, ['#6d8a45', '#5c7a3e', '#8a9c55'][i], (r() - 0.5) * 0.5 * s, (1.1 + i * 0.32) * s, (r() - 0.5) * 0.5 * s, 0);
}
const DRAW = {
  grass(p, r) { // a clearing in the wood: trees all around, few on the side one looks from, and tufts of grass
    for (let i = 0; i < 74; i++) {
      const k = i / 74, a = i * 2.399, d = 11.5 + k * 27 + r(), front = Math.cos(a - Math.PI * 0.27) > 0.55, [x, z] = spot(a, d), s = 1.25 + r() * 1.2 + k * 1.2;
      if (front && d < 27) continue;
      if (r() < 0.6) pine(p, x, z, s); else round(p, x, z, s, r);
    }
    for (let i = 0; i < 150; i++) { const [x, z] = spot(r() * 6.28, 6.5 + r() * 13), h = 0.2 + r() * 0.26; C(p, 0, 0.045 + r() * 0.05, h, LEAF[i % 4], x, Y, z, 4); }
    for (let i = 0; i < 26; i++) { const [x, z] = spot(r() * 6.28, 7 + r() * 9); S(p, 0.06 + r() * 0.04, ['#e9a0a8', '#f2c55c', '#c9a4e0'][i % 3], x, Y + 0.2, z, 0); C(p, 0.012, 0.012, 0.2, '#6d8a45', x, Y, z, 4); }
  },
  snow(p, r) {
    const peaks = group(p);
    for (let i = 0; i < 17; i++) { // two ranges of mountains
      const a = (i / 17) * Math.PI * 2 + r() * 0.2, near = i % 2, [x, z] = spot(a, near ? 40 : 54), h = (near ? 9 : 17) + r() * 8, w = h * (0.85 + r() * 0.25);
      const m = C(peaks, 0, w, h, near ? '#8d9aab' : '#a3afbf', x, Y - 1, z, 6); m.rotation.y = r() * 3;
      const cap = C(peaks, 0, w * 0.52, h * 0.52, '#fbfdff', x, Y - 1 + h * 0.485, z, 6); cap.rotation.y = m.rotation.y;
    }
    for (let i = 0; i < 26; i++) { const [x, z] = spot(r() * 6.28, 10.5 + r() * 14); pine(p, x, z, 1.1 + r() * 1.1, true); }
    for (let i = 0; i < 14; i++) { const [x, z] = spot(r() * 6.28, 9 + r() * 14); S(p, 0.5 + r() * 0.7, '#f7fafc', x, Y - 0.12, z, 1).scale.y = 0.45; }
  },
  forest(p, r) {
    for (let i = 0; i < 95; i++) {
      const k = i / 95, [x, z] = spot(i * 2.399, 10.5 + k * 19 + r()), s = 1.3 + r() * 1.3 + k;
      if (r() < 0.55) pine(p, x, z, s); else round(p, x, z, s, r);
    }
    for (let i = 0; i < 26; i++) { const [x, z] = spot(r() * 6.28, 8.5 + r() * 9); S(p, 0.25 + r() * 0.3, i % 3 ? '#6d8a45' : '#5c7a3e', x, Y + 0.1, z, 0).scale.y = 0.7; }
  },
  sea(p, r) { // the sea is in the north and the west, where one looks
    const water = new THREE.Mesh(new THREE.RingGeometry(12 + more, 78 + more, 40, 1, Math.PI * 0.32, Math.PI * 1.02), mat('#5fb3c9', { roughness: 0.35 }));
    water.rotation.x = -Math.PI / 2; water.position.set(MID[0], Y + 0.02, MID[1]); water.userData.noBake = true; p.add(water);
    for (const [i, c] of [[0, '#f8f4e6'], [1, '#8fd0dc']]) {
      const foam = new THREE.Mesh(new THREE.RingGeometry(more + 11.7 + i * 0.6, more + 12.1 + i * 1.6, 40, 1, Math.PI * 0.32, Math.PI * 1.02), mat(c, { roughness: 0.6 }));
      foam.rotation.x = -Math.PI / 2; foam.position.set(MID[0], Y + 0.045 - i * 0.012, MID[1]); foam.userData.noBake = true; p.add(foam);
    }
    for (const [a, d] of [[-0.35, 9.5], [0.25, 11], [1.15, 10], [1.75, 12], [2.6, 9.6], [0.75, 14], [-0.75, 13]]) { // palms on the beach
      const [x, z] = spot(a, d), g = group(p, x, Y, z), h = 2.2 + r() * 1.1;
      for (let i = 0; i < 5; i++) C(g, 0.07, 0.09, h / 5 + 0.02, i % 2 ? '#a57d55' : '#95704c', 0.03 * i * i, (h / 5) * i, 0, 6);
      for (let i = 0; i < 7; i++) { const l = group(g, 0.48, h, 0, (i / 7) * 6.28 + r() * 0.3), leaf = B(l, 1.1, 0.03, 0.26, i % 2 ? '#5f9e55' : '#4f8c49', 0.5, 0, 0, 0); leaf.rotation.z = -0.38; }
    }
    for (const [a, c] of [[0.1, '#e07a5f'], [1.45, '#5fa8d3'], [2.25, '#f2c14e']]) { // parasols
      const [x, z] = spot(a, 8.4), g = group(p, x, Y, z);
      C(g, 0.025, 0.025, 1.7, '#f3f0e9', 0, 0, 0, 6); C(g, 0.03, 0.95, 0.38, c, 0, 1.5, 0, 9);
      B(g, 0.6, 0.03, 1.5, '#fbf6ea', 0.8, 0.01, 0.1, 0); B(g, 0.6, 0.032, 0.25, c, 0.8, 0.012, -0.3, 0);
    }
    for (let i = 0; i < 12; i++) { const [x, z] = spot(r() * 2.6 - 0.6, 8 + r() * 6); S(p, 0.12 + r() * 0.22, '#b7ab98', x, Y + 0.02, z, 0); }
    const boat = group(p, ...(([x, z]) => [x, Y, z])(spot(-1.9, 30)), 0.6); // a sail far out
    B(boat, 3, 0.5, 1, '#f3f0e9', 0, 0, 0, 0.1); B(boat, 0.08, 3.4, 0.08, '#8a6a4c', 0.1, 0.4, 0, 0); B(boat, 1.3, 2.4, 0.04, '#fdfbf4', 0.85, 1, 0, 0);
  },
  city(p, r) {
    const COL = ['#c9bfb2', '#a9b4bf', '#d8cbb6', '#93a1ad', '#bfa894', '#e2dcd0'], win = '#5e7286', lit = '#f6dfa4';
    for (let i = 0; i < 46; i++) {
      const ring = i < 16 ? 0 : 1, n = ring ? 30 : 16, a = ((ring ? i - 16 : i) / n) * Math.PI * 2 + r() * 0.1, [x, z] = spot(a, ring ? 44 + r() * 6 : 28 + r() * 4);
      const h = (ring ? 10 : 4.5) + r() * (ring ? 15 : 5.5), w = 3.4 + r() * 2.4, g = group(p, x, Y, z, -a + Math.PI / 2), c = COL[(r() * COL.length) | 0];
      B(g, w, h, w, c, 0, 0, 0, 0); B(g, w * 0.5, 0.7, w * 0.4, '#8f8a82', 0, h, 0, 0);
      const floors = Math.floor(h / 1.5);
      for (let f = 0; f < floors; f++) for (let k = 0; k < 3; k++) B(g, w * 0.2, 0.75, 0.06, r() < 0.12 ? lit : win, (k - 1) * w * 0.3, 0.55 + f * 1.5, -w / 2 - 0.01, 0);
    }
    const road = new THREE.Mesh(new THREE.RingGeometry(14.5 + more, 18.5 + more, 64), mat('#6d6e72')); road.rotation.x = -Math.PI / 2; road.position.set(MID[0], Y + 0.015, MID[1]); road.userData.noBake = true; p.add(road);
    for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.283, [x, z] = spot(a, 16.5), m = B(p, 0.16, 0.012, 1.1, '#f0ead8', x, Y + 0.018, z, 0); m.rotation.y = -a; }
    for (let i = 0; i < 12; i++) { const [x, z] = spot((i / 12) * 6.283 + 0.2, 12.8); round(p, x, z, 1.1 + r() * 0.4, r); }
    for (let i = 0; i < 9; i++) { // cars
      const a = (i / 9) * 6.283 + r() * 0.4, [x, z] = spot(a, i % 2 ? 15.5 : 17.5), g = group(p, x, Y + 0.05, z, -a), c = ['#d1604a', '#f1c550', '#f3f0e9', '#4f7ea8'][i % 4];
      B(g, 0.85, 0.42, 1.9, c, 0, 0.15, 0, 0.08); B(g, 0.75, 0.36, 1, '#3c4650', 0, 0.55, -0.05, 0.08);
      for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) C(g, 0.18, 0.18, 0.12, '#2b2c30', u * 0.4, 0, v * 0.6, 10).rotation.z = Math.PI / 2;
    }
  },
};

// One of my own. The AI said what there is, how many, how far away and on which side; where each stands is found here, so that nothing stands in the
// house, in the water or in the way of the camera (it looks from the south-east).
const TOWARDS = { all: [0, Math.PI], back: [-Math.PI * 0.75, 1.25], north: [-Math.PI / 2, 0.75], west: [Math.PI, 0.75], east: [0, 0.75], south: [Math.PI / 2, 0.75] };
const MOST = 2200; // shapes in one land, all copies counted
function own(p, r, land) {
  const flat = (geo, color, shiny, y) => { const m = new THREE.Mesh(geo, mat(color, shiny ? { roughness: 0.35 } : {})); m.rotation.x = -Math.PI / 2; m.position.set(MID[0], y, MID[1]); m.userData.noBake = true; p.add(m); return m; };
  const wets = land.flats.map((f, i) => {
    const y = Y + 0.02 + i * 0.012, near = Math.max(8, f.near) + more, far = Math.max(near + 0.8, f.far + more);
    if (f.kind === 'sea') { flat(new THREE.RingGeometry(near, 86 + more, 48, 1, Math.PI * 0.32, Math.PI * 1.02), f.color, f.shiny, y); return (a, d) => d > near && Math.cos(a + Math.PI * 0.83) > -0.03; }
    if (f.kind === 'ring') { flat(new THREE.RingGeometry(near, far, 72), f.color, f.shiny, y); return (a, d) => d > near && d < far; }
    const [at, wide] = TOWARDS[f.side], a0 = at + (r() - 0.5) * Math.min(wide, 1), rad = Math.min(24, (far - near) / 2), d0 = near + rad, c = [Math.cos(a0) * d0, Math.sin(a0) * d0];
    const m = flat(new THREE.CircleGeometry(rad, 40), f.color, f.shiny, y); m.position.x += c[0]; m.position.z += c[1];
    return (a, d) => Math.hypot(Math.cos(a) * d - c[0], Math.sin(a) * d - c[1]) < rad;
  });
  const wet = (a, d, room = 0) => wets.some((w) => w(a, d) || (room && (w(a, d - room) || w(a, d + room)))), share = Math.min(1, MOST / Math.max(1, land.pieces.reduce((n, q) => n + q.count * q.parts.length, 0))), stood = [];
  const size = (v) => (Number.isFinite(v) ? Math.max(0.002, Math.min(50, v)) : 0.1), of = (v, d = 0) => (Number.isFinite(v) ? Math.max(-50, Math.min(50, v)) : d);
  for (const q of land.pieces) {
    const look = q.mats.map((m) => { const e = /^#[0-9a-f]{6}$/i.test(m?.e), o = Number.isFinite(m?.o) ? Math.max(0.1, Math.min(1, m.o)) : 1; return mat(/^#[0-9a-f]{6}$/i.test(m?.c) ? m.c : '#b9b2a6', { roughness: Math.max(0, Math.min(1, Number(m?.r) || 0.88)), metalness: Math.max(0, Math.min(1, Number(m?.m) || 0)), ...(e ? { emissive: m.e, emissiveIntensity: 0.5 } : {}), ...(o < 1 ? { transparent: true, opacity: o, depthWrite: false } : {}) }); });
    const shapes = q.parts.filter((x) => Array.isArray(x?.g) && Array.isArray(x.at)).map((x) => {
      const g = x.g, geo = g[0] === 'b' ? new THREE.BoxGeometry(size(g[1]), size(g[2]), size(g[3])) : g[0] === 's' ? new THREE.IcosahedronGeometry(0.5, 1) : new THREE.CylinderGeometry(Math.min(0.5, Math.max(0, of(g[1]))), 0.5, 1, 9);
      return { geo, m: look[x.m] || look[0] || mat('#b9b2a6'), at: x.at.map((v) => of(v)), r: Array.isArray(x.r) ? x.r.map((v) => of(v)) : null, s: Array.isArray(x.s) ? x.s.map(size) : null };
    });
    const [mid, wide] = TOWARDS[q.side], times = q.count === 1 ? 1 : Math.max(1, Math.round(q.count * share));
    for (let i = 0; i < times; i++) {
      const s = q.small + (q.big - q.small) * r(), half = (q.w * s) / 2, tall = q.on !== 'air' && q.h * s > 1.2, least = (tall ? 10 : 7) + half, near = Math.max(least, q.near), far = Math.max(near, Math.min(80, q.far));
      for (let t = 0; t < 24; t++) {
        const k = (i + r()) / times, a = mid + (q.side === 'all' ? i * 2.399 + r() * 0.5 + t * 1.1 : (r() * 2 - 1) * wide), d = near + (far - near) * (t ? r() : k), front = Math.cos(a - Math.PI * 0.27) > 0.55;
        if (front && (tall || q.on === 'air') && d < 32) continue;                                    // one looks from there
        if (q.on === 'flat' ? !wet(a, d + more) : q.on === 'land' && wet(a, d + more, half * 0.8)) continue;
        const [x, z] = spot(a, d); if (q.on !== 'air' && stood.some((b) => Math.hypot(b[0] - x, b[1] - z) < (b[2] + half) * 0.62)) continue;
        if (q.on !== 'air') stood.push([x, z, half]);
        const g = group(p, x, Y + (q.on === 'air' ? Math.max(5, q.up) * (0.85 + r() * 0.3) : q.on === 'flat' ? 0.04 : 0), z, q.any ? r() * 6.283 : Math.atan2(-Math.cos(a), -Math.sin(a))); g.scale.setScalar(s);
        for (const x of shapes) { const m = new THREE.Mesh(x.geo, x.m); m.position.set(...x.at); if (x.r) m.rotation.set(...x.r); if (x.s) m.scale.set(...x.s); g.add(m); }
        break;
      }
    }
  }
}

// wild: the few trees that stand on the grass. Returns set(kind); drawn when it is first asked for.
export function surroundings(root, ground, wild, out = 0) {
  let now = '', drawn = null, place = null, low = 0; // low: how far down the ground is, seen from upstairs
  ground.geometry = new THREE.CircleGeometry(88, 64);
  const seat = () => { // the land lies around the middle of the house, or of a scene of several rooms, turned as the scene is
    const c = place || { x: MID[0], z: MID[1], r: 0 }, s = Math.sin(c.r), k = Math.cos(c.r); ground.position.x = c.x; ground.position.z = c.z;
    if (drawn) { drawn.rotation.y = c.r; drawn.position.set(c.x - (MID[0] * k + MID[1] * s), -low, c.z - (MID[1] * k - MID[0] * s)); }
  };
  function set(kind) {
    kind = isAround(kind) ? kind : 'grass';
    if (kind === now) return;
    now = kind;
    if (drawn) { drawn.traverse((o) => { if (o.userData.baked) o.geometry.dispose(); }); drawn.removeFromParent(); drawn = null; }
    for (const g of wild) g.visible = kind === 'grass';
    const mine = landOf(kind); ground.material = mat(mine?.ground || GROUND[kind]);
    drawn = group(root); drawn.userData.noBake = drawn.userData.around = true;
    more = out; if (mine) own(drawn, rng(5), mine); else DRAW[kind](drawn, rng(5)); bakeStatic(drawn); seat();
    drawn.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = false; } }); // far from the light of the room
  }
  set.room = (more) => { if (more === out) return; out = more; const was = now; if (was) { now = ''; set(was); } }; // more or less space in the middle
  set.kind = () => now;
  set.low = (d) => { low = d; seat(); };
  set.place = (p) => { place = p; seat(); };
  return set;
}
