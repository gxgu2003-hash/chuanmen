// The plaza as a place: the square with the big tree, the two boards under it, the community center in the north, and what members put up.
// It gives people.js the same things a house does (room, walls, items), so one walks and sits here as at home. What it means: plaza.js.
import * as THREE from 'three';
import { B, C, S, group, mat, canvasTex, rng, shadows, bakeStatic } from './kit.js';
import { surroundings } from './surroundings.js';
import { drawPiece } from './room.js';
import { KINDS, buildKind } from './furniture.js';
import { T } from './i18n.js';
import { seatOf } from './seats.js';

export const REACH = 16;                                      // how far from the tree one can walk
export const CENTER = { x0: -4.6, x1: 4.6, z0: -14, z1: -7.4 }; // the community center; schema.sql (plaza_put) keeps it free, too
export const FIXED = { people: [-3.5, 3.4], give: [3.5, 3.4], trade: [7.2, -1.9], feast: [0, 4.6] }; // feast: a table for everybody, right before the tree
const TREE = 1.05, num = (v, d = 0) => (Number.isFinite(v) ? v : d);
export const PLACEABLE = Object.keys(KINDS).filter((k) => !['stairs', 'loft'].includes(k)); // furniture that can stand here

/* ---------- a board with writing on it ---------- */
const FONT = "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const cutTo = (g, s, w) => { s = String(s || '').replace(/\s+/g, ' ').trim(); if (g.measureText(s).width <= w) return s; let a = [...s]; while (a.length && g.measureText(a.join('') + '…').width > w) a.pop(); return a.join('') + '…'; };
function writing(title, lines, tint) {
  return canvasTex(660, 390, (g, w, H) => {
    g.fillStyle = '#fff8ea'; g.fillRect(0, 0, w, H); g.fillStyle = tint; g.fillRect(0, 0, w, 92);
    g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#2b2440'; g.font = `700 46px ${FONT}`; g.fillText(cutTo(g, title, w - 40), w / 2, 48);
    g.textAlign = 'left'; g.font = `30px ${FONT}`;
    lines.slice(0, 5).forEach((s, i) => { const y = 132 + i * 52; g.fillStyle = tint; g.beginPath(); g.arc(34, y, 7, 0, 7); g.fill(); g.fillStyle = '#4a4058'; g.fillText(cutTo(g, s, w - 84), 56, y + 2); });
  });
}
// → { write(title, lines) }; w: how wide
function board(parent, w, tint, low = 0.75) {
  const hi = w * 0.59, top = low + hi;
  for (const s of [-1, 1]) B(parent, 0.1, top + 0.22, 0.1, '#7a5436', s * (w / 2 + 0.02), 0, 0, 0.02);
  B(parent, w + 0.1, hi + 0.1, 0.06, '#94683f', 0, low - 0.05, 0, 0.02);
  const roof = B(parent, w + 0.5, 0.06, 0.42, '#a8541f', 0, top + 0.2, 0.02, 0.02); roof.rotation.x = 0.16;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, hi), new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: '#ffffff', emissiveIntensity: 0.3 })); face.position.set(0, low + hi / 2, 0.036); face.userData.noBake = true; parent.add(face);
  return { write(title, lines) { face.material.map?.dispose(); face.material.map = face.material.emissiveMap = writing(title, lines, tint); face.material.needsUpdate = true; } };
}

export function buildPlaza(scene) {
  const root = new THREE.Group(); scene.add(root);
  const still = group(root), r = rng(11);

  /* ---------- the ground ---------- */
  const ground = new THREE.Mesh(new THREE.CircleGeometry(88, 64)); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.3; ground.receiveShadow = true; root.add(ground);
  const around = surroundings(root, ground, [], 9); around.place({ x: 0, z: 0, r: -0.23 * Math.PI }); around('grass');
  C(still, REACH + 1, REACH + 1.5, 0.28, '#8fa766', 0, -0.3, 0, 72);
  const pave = '#e4d2b2', edge = '#cbb48c';
  C(still, 7.9, 7.9, 0.022, edge, 0, -0.022, 0, 64); C(still, 7.6, 7.6, 0.026, pave, 0, -0.022, 0, 64);
  for (const [w, l, x, z] of [[2.6, REACH - 7, 0, 7.4 + (REACH - 7) / 2], [REACH - 7, 2, -(7.4 + (REACH - 7) / 2), 0], [REACH - 7, 2, 7.4 + (REACH - 7) / 2, 0]]) { B(still, w + (w < 3 ? 0.4 : 0), 0.018, l + (l < 3 ? 0.4 : 0), edge, x, -0.022, z, 0); B(still, w, 0.024, l, pave, x, -0.022, z, 0); }
  for (let i = 0; i < 130; i++) { const a = r() * 6.28, d = 2.2 + r() * 5.2; const s = B(still, 0.35 + r() * 0.4, 0.012, 0.25 + r() * 0.3, ['#d9c5a1', '#ecdcc0', '#d3bf9c'][i % 3], Math.cos(a) * d, -0.007, Math.sin(a) * d, 0.004); s.rotation.y = r() * 3; }
  for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = 9 + r() * 7, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 5.4 && z < -6 || Math.abs(x) < 2 || Math.abs(z) < 1.8) continue; C(still, 0.01, 0.014, 0.16, '#6d8a45', x, -0.02, z, 4); S(still, 0.05, ['#e9a0a8', '#f2c55c', '#fdf6e8'][i % 3], x, 0.16, z, 0); }

  /* ---------- things: what people.js, walk.js and seats.js need to know of them ---------- */
  const items = new Map(), bulbs = [], walls = [];
  const boxOf = (it) => {
    if (it.box) return it.box;
    it.group.updateWorldMatrix(true, true); const inv = it.body.matrixWorld.clone().invert(), box = new THREE.Box3(), b = new THREE.Box3();
    it.body.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.position) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(b.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); });
    return (it.box = box);
  };
  const room = { size: null, items, outer: () => [], shown: (it) => it.group.visible, boxOf, turn: (it) => it.group.rotation.y, plan: { put: [0, 0, 7], wide: 2.4, bounds: () => ({ x0: -REACH, x1: REACH, z0: -REACH, z1: REACH }) } };
  function item(id, name, x, z, rot, build, more = {}) {
    const g = group(root, x, 0, z, rot), body = group(g); build(body); shadows(body); bakeStatic(body); body.traverse((o) => { if (o.userData.noBake) o.receiveShadow = false; }); // writing stays readable
    const it = { id, name, cat: 'floor', kind: null, style: null, group: g, body, room, parent: null, ...more }; g.userData.item = id; items.set(id, it); return it;
  }
  const lantern = (p, x, y, z, s = 1) => { const m = new THREE.MeshStandardMaterial({ color: '#ffe3ad', emissive: '#ffbe62', emissiveIntensity: 0, roughness: 0.6 }); bulbs.push(m); const b = new THREE.Mesh(new THREE.SphereGeometry(0.13 * s, 12, 9), m); b.scale.y = 1.2; b.position.set(x, y, z); b.userData.noBake = true; p.add(b); return b; };

  /* ---------- the tree ---------- */
  item('tree', '大树', 0, 0, 0, (p) => {
    C(p, TREE, TREE + 0.1, 0.3, '#a98d6a', 0, 0, 0, 24); C(p, TREE - 0.14, TREE - 0.14, 0.04, '#6b5138', 0, 0.28, 0, 24);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + 0.3, k = B(p, 0.22, 0.42, 0.5, '#6f4e3b', Math.sin(a) * 0.5, 0.28, Math.cos(a) * 0.5, 0.08); k.rotation.y = a; k.rotation.x = 0.35; }
    C(p, 0.42, 0.6, 1.5, '#7a5640', 0, 0.3, 0, 10); C(p, 0.36, 0.43, 1.6, '#74513c', 0.05, 1.75, 0, 10);
  }, { hot: 'tree' });
  const crown = group(root), hang = group(root); { // stands on nothing the floor plan knows, so one can walk below it
    const leaf = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, transparent: true, opacity: 1 }), LEAVES = ['#6d8a45', '#5c7a3e', '#8a9c55', '#7d9450'].map(leaf), wood = leaf('#74513c');
    for (let i = 0; i < 5; i++) { const a = i * 1.257, b = C(crown, 0.1, 0.2, 2.1, wood, Math.sin(a) * 0.72, 2.9, Math.cos(a) * 0.72, 7); b.rotation.set(Math.cos(a) * 0.75, 0, -Math.sin(a) * 0.75); }
    const parts = [[0, 6.3, 0, 1.75]]; for (let i = 0; i < 7; i++) { const a = i * 0.898; parts.push([Math.sin(a) * 2.1, 4.9 + (i % 2) * 0.55, Math.cos(a) * 2.1, 1.35 + (i % 3) * 0.16]); }
    parts.forEach(([x, y, z, s], i) => { S(crown, s, LEAVES[i % 4], x, y, z, 1).rotation.set(i, i * 2, 0); });
    crown.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    crown.userData.card = 'new'; for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3, d = 2.2 + (i % 2) * 0.55, y = 2.75 + (i % 3) * 0.24; C(hang, 0.008, 0.008, 4.4 - y, '#5b4031', Math.sin(a) * d, y, Math.cos(a) * d, 4); lantern(hang, Math.sin(a) * d, y, Math.cos(a) * d); }
  }
  /* what people hung on it: every card is there, on its own string; the more there are, the fuller the tree. One blank card is for the next. */
  const cards = group(root), CARD = [0.36, 0.44], SHARP = 40, hung = new Map(), slots = []; let strings = null, tried = 0, fresh = null; // hung: id → { g, m }
  const face = new THREE.BufferGeometry(); { // one card, the same on both sides, hanging from its upper edge
    const [w, l] = [CARD[0] / 2, CARD[1]], q = (s, z) => [[-w * s, -l, z], [w * s, -l, z], [w * s, 0, z], [-w * s, 0, z]].flat();
    face.setAttribute('position', new THREE.Float32BufferAttribute([...q(1, 0.004), ...q(-1, -0.004)], 3)); face.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1].flatMap((k) => Array(4).fill([0, 0, k ? -1 : 1]).flat()), 3));
    face.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2)); face.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  }
  const cardFace = (t, k) => { // k: 1 or, for the many older ones, half the size
    const map = canvasTex(288 * k, 352 * k, (g) => { g.scale(k, k); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 288, 352); }), g = map.image.getContext('2d'), photo = /^data:image\/jpeg;base64,/.test(t.piece?.photo || '') ? t.piece.photo : ''; g.setTransform(k, 0, 0, k, 0, 0);
    if (t.blank) { g.strokeStyle = '#b3a99c'; g.lineWidth = 5; g.setLineDash([16, 12]); g.strokeRect(14, 14, 260, 324); g.setLineDash([]); g.fillStyle = '#a0968a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 150px ${FONT}`; g.fillText('+', 144, 140); g.font = `600 38px ${FONT}`; g.fillText(cutTo(g, T('挂一张'), 250), 144, 270); return map; }
    const write = (top, size, most) => { g.fillStyle = '#4a4058'; g.font = `${size}px ${FONT}`; g.textBaseline = 'top'; let s = [...String(t.text || '').replace(/\s+/g, ' ')], y = top; for (let n = 0; n < most && s.length; n++) { let k = 1; while (k <= s.length && g.measureText(s.slice(0, k).join('')).width < 246) k++; k = Math.max(1, k - 1); g.fillText(s.slice(0, k).join('') + (n === most - 1 && k < s.length ? '…' : ''), 20, y); s = s.slice(k); y += size * 1.35; } };
    if (photo) { const img = new Image(); img.onload = () => { g.drawImage(img, 18, 18, 252, 252); write(286, 30, 1); map.needsUpdate = true; }; img.src = photo; } else { g.fillStyle = ['#f2c98a', '#bcd39a', '#cdbfe6', '#f0b7a0'][String(t.id).charCodeAt(0) % 4]; g.fillRect(0, 0, 288, 22); write(48, 36, 6); }
    return map;
  };
  const BLANK = { x: 0.12, y: 2.16, z: 2.5 };
  // Where the n-th card hangs: the first ten where one comes in, then all around; the first ones low, the later ones also higher up between them; never two in one spot.
  function slot(n) {
    while (slots.length <= n) {
      const k = ++tried, turn = (k * 0.8191725) % 1, a = slots.length < 10 ? (turn - 0.5) * 2 : turn * 6.2832, d = 1.35 + Math.sqrt((k * 0.6710436) % 1) * 1.65, y = 2.2 + ((k * 0.5497005) % 1) * (0.45 + Math.min(1, slots.length / 70) * 1.35), p = { x: Math.sin(a) * d, y, z: Math.cos(a) * d, a };
      const room = tried > 6000 ? 0 : 0.44; if ([BLANK, ...slots].every((q) => Math.hypot(q.x - p.x, q.z - p.z) >= room || Math.abs(q.y - y) >= room + 0.06)) slots.push(p);
    }
    return slots[n];
  }
  function setTree(list) {
    const all = [{ id: 'new', blank: true }, ...list], left = new Set(hung.keys()), ends = [];
    all.forEach((t, i) => {
      left.delete(t.id); let c = hung.get(t.id);
      if (!c) {
        const map = cardFace(t, i && i <= list.length - SHARP ? 0.5 : 1), m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, roughness: 0.9, emissive: '#ffffff', emissiveIntensity: 0.22 }), g = group(cards); g.userData.card = t.id; g.add(new THREE.Mesh(face, m)); hung.set(t.id, c = { g, m });
      }
      const p = i ? slot(i - 1) : BLANK; c.g.position.set(p.x, p.y, p.z); c.g.rotation.y = p.a || 0; ends.push(p.x, p.y, p.z, p.x, 4.4, p.z);
    });
    for (const id of left) { const c = hung.get(id); c.g.removeFromParent(); c.m.map.dispose(); c.m.dispose(); hung.delete(id); }
    if (strings) { strings.removeFromParent(); strings.geometry.dispose(); } else strings = new THREE.LineSegments(undefined, new THREE.LineBasicMaterial({ color: '#5b4031' }));
    strings.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ends, 3)); strings.raycast = () => {}; root.add(strings);
  }
  const showCard = (id) => { fresh = { id, t: 0 }; }; // the one just hung up moves for a moment, so that one finds it
  const bench = (p) => { for (const x of [-0.6, 0.6]) B(p, 0.1, 0.4, 0.4, '#5b4031', x, 0, 0, 0.02); for (const z of [-0.14, 0.02, 0.18]) B(p, 1.5, 0.05, 0.13, '#b9824f', 0, 0.4, z, 0.015); for (const y of [0.6, 0.76]) B(p, 1.5, 0.11, 0.05, '#b9824f', 0, y, -0.24, 0.015); for (const x of [-0.6, 0.6]) B(p, 0.07, 0.5, 0.06, '#5b4031', x, 0.4, -0.21, 0.02); };
  for (const [i, a] of [Math.PI * 0.5, -Math.PI * 0.5, Math.PI * 0.78, -Math.PI * 0.78].entries()) item('bench' + i, '长椅', Math.sin(a) * 3.3, Math.cos(a) * 3.3, a, bench);
  for (const [i, [x, z]] of [[-6.6, 5.2], [6.6, 5.2], [-6.8, -4.6], [6.8, -4.6], [-1.9, 12.6], [1.9, 12.6]].entries()) item('light' + i, '路灯', x, z, 0, (p) => { C(p, 0.05, 0.08, 2.5, '#4a4058', 0, 0, 0, 8); C(p, 0.16, 0.16, 0.06, '#4a4058', 0, 2.5, 0, 8); lantern(p, 0, 2.72, 0, 1.25); });

  const boards = {};
  item('people', '社区成员板', ...FIXED.people, 0.3, (p) => { boards.people = board(p, 2.3, '#f2c98a'); }, { hot: 'people' });
  item('give', 'Give & Gain 板', ...FIXED.give, -0.3, (p) => { boards.give = board(p, 2.3, '#bcd39a'); }, { hot: 'give' });
  item('trade', '以物换物', ...FIXED.trade, -0.62, (p) => { // a stand with an awning
    B(p, 2.3, 0.75, 0.6, '#b9824f', 0, 0, 0.35, 0.03); B(p, 2.42, 0.06, 0.72, '#d9b183', 0, 0.75, 0.35, 0.02); for (const x of [-1.15, 1.15]) for (const z of [0, 0.75]) B(p, 0.07, 2.35, 0.07, '#7a5436', x, 0, z, 0.01);
    for (let i = 0; i < 7; i++) { const s = B(p, 0.36, 0.04, 1.15, i % 2 ? '#fbf3e2' : '#c8553d', -1.08 + i * 0.36, 2.35, 0.42, 0.01); s.rotation.x = 0.24; }
    boards.trade = board(p, 2, '#c9b28a', 1); B(p, 0.26, 0.2, 0.26, '#7a9a6a', -0.75, 0.81, 0.35, 0.02); C(p, 0.09, 0.12, 0.26, '#c8553d', -0.35, 0.81, 0.4, 12); B(p, 0.34, 0.26, 0.24, '#8d78c9', 0.7, 0.81, 0.32, 0.02); S(p, 0.12, '#e9b04a', 0.25, 0.93, 0.4, 1);
  }, { hot: 'trade' });

  /* ---------- the community center ---------- */
  const K = CENTER, cx = 0, w = K.x1 - K.x0, d = K.z1 - K.z0, cz = (K.z0 + K.z1) / 2, H = 2.7, WALL = '#f3e3c6', DOOR = [w / 2 - 1.1, w / 2 + 1.1];
  B(still, w, 0.03, d, '#c99f6c', cx, -0.024, cz, 0); for (let i = 0; i < 11; i++) B(still, w, 0.004, 0.02, '#a97f50', cx, 0.005, K.z0 + 0.6 * (i + 0.5), 0);
  B(still, w + 0.24, H, 0.14, WALL, cx, 0, K.z0, 0.02); for (const x of [K.x0, K.x1]) { B(still, 0.14, 0.95, d, WALL, x, 0, cz, 0.02); B(still, 0.14, 0.4, d, WALL, x, H - 0.4, cz, 0.02); for (const z of [K.z0 + 0.4, cz - 1.05, cz + 1.05, K.z1 - 0.2]) B(still, 0.13, H, 0.3, WALL, x, 0, z, 0.02); }
  for (const s of [-1, 1]) { const len = w / 2 - 1.1; B(still, len, 0.7, 0.14, WALL, s * (1.1 + len / 2), 0, K.z1, 0.02); B(still, len, 0.06, 0.2, '#a8541f', s * (1.1 + len / 2), 0.7, K.z1, 0.02); for (const x of [1.1, K.x1]) B(still, 0.16, H, 0.16, '#a8541f', s * x, 0, K.z1, 0.02); }
  const front = group(root); B(front, w + 0.2, 0.2, 0.18, '#a8541f', cx, H, K.z1, 0.02); // taken off with the roof
  const wall = (a, dir, len, n, openings = []) => walls.push({ a, dir, len, n: { x: n[0], z: n[1] }, openings, group: { visible: true }, style: 'wall', interior: true });
  wall([K.x0, K.z0], [1, 0], w, [0, 1]); wall([K.x0, K.z0], [0, 1], d, [1, 0]); wall([K.x1, K.z0], [0, 1], d, [-1, 0]); wall([K.x0, K.z1], [1, 0], w, [0, -1], [{ kind: 'door', u0: DOOR[0], u1: DOOR[1] }]);
  const roof = group(root); { // taken off while one is inside
    const rise = 1.5, half = d / 2 + 0.45, slope = Math.hypot(rise, half), turn = Math.atan2(rise, half);
    for (const s of [-1, 1]) { const p = B(roof, w + 0.9, 0.12, slope, '#b5603a', cx, 0, 0, 0.03); p.position.set(cx, H + 0.2 + rise / 2, cz + (s * half) / 2); p.rotation.x = s * turn; }
    for (const x of [K.x0, K.x1]) { const shape = new THREE.Shape([[-half + 0.45, 0], [half - 0.45, 0], [0, rise - 0.15]].map(([a, b]) => new THREE.Vector2(a, b))), m = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(WALL, { side: THREE.DoubleSide })); m.rotation.y = Math.PI / 2; m.position.set(x, H + 0.1, cz); roof.add(m); }
    shadows(roof); bakeStatic(roof);
  }
  { // the sign over the door
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.56), new THREE.MeshStandardMaterial({ roughness: 0.9, map: canvasTex(520, 112, (g, W, h) => { g.fillStyle = '#fff3d9'; g.fillRect(0, 0, W, h); g.fillStyle = '#a8541f'; g.font = `700 ${T('社区中心') === '社区中心' ? 64 : 48}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(T('社区中心'), W / 2, h / 2 + 4); }) }));
    face.position.set(0, H + 0.42, K.z1 + 0.13); B(front, 2.74, 0.7, 0.06, '#7a5436', 0, H + 0.07, K.z1 + 0.08, 0.02); face.userData.noBake = true; front.add(face); shadows(front); face.receiveShadow = false;
  }
  item('center', '社区公告', 0, K.z0 + 0.14, 0, (p) => { boards.center = board(p, 2.9, '#f0b7a0', 0.7); }, { hot: 'center' });
  const kind = (id, k, style, x, z, rot) => item(id, KINDS[k].name, x, z, rot, (p) => buildKind(p, k, style), { kind: k, style });
  kind('c-sofa', 'sofa', 'green', -3.6, cz - 0.4, Math.PI / 2); kind('c-rug', 'rug', 'round', -2.3, cz - 0.4, 0); kind('c-plant', 'plant', 'tall', -4, K.z0 + 0.6, 0); kind('c-plant2', 'plant', 'bushy', 4.1, K.z1 - 0.5, 0); kind('c-lamp', 'lamp', 'paper', -4, cz + 1.2, 0);
  item('c-table', '长桌', 2.7, cz - 0.1, 0, (p) => { B(p, 1, 0.06, 2.6, '#b9824f', 0, 0.68, 0, 0.02); for (const a of [-0.4, 0.4]) for (const b of [-1.15, 1.15]) B(p, 0.08, 0.68, 0.08, '#7a5436', a, 0, b, 0.01); });
  for (const [i, [x, z]] of [[1.75, -0.8], [1.75, 0.6], [3.65, -0.8], [3.65, 0.6]].entries()) kind('c-stool' + i, 'chair', 'round', x, cz + z, x < 2.7 ? Math.PI / 2 : -Math.PI / 2);
  shadows(still); bakeStatic(still);

  /* ---------- what members put up ---------- */
  const mine = new Map(); // id → { it, as }
  // A piece as it came from the database. Somebody else made it: only what can be drawn is, and never bigger than 3.6 m.
  // shop: a small building (plaza-shop.js) with the name of the shop, title, on a board on its roof
  function shape(piece, title = '') {
    const g = new THREE.Group(), p = piece && typeof piece === 'object' ? piece : {}; let face = null;
    if (p.kind === 'board') face = board(g, 1.5, '#cdbfe6', 0.7);
    else if (p.kind === 'own' && Array.isArray(p.model?.parts)) try { g.add(drawPiece({ kind: 'own', model: { mats: p.model.mats, parts: p.model.parts, fx: p.model.fx }, sx: p.sx, sy: p.sy, sz: p.sz })); } catch (e) { console.warn('piece', e); }
    else if (PLACEABLE.includes(p.kind)) g.add(drawPiece({ kind: p.kind, style: String(p.style || ''), params: p.params && typeof p.params === 'object' ? p.params : null, fx: p.fx, sx: p.sx, sy: p.sy, sz: p.sz }));
    let box = new THREE.Box3().setFromObject(g); if (box.isEmpty()) { B(g, 0.5, 0.45, 0.5, '#b9824f', 0, 0, 0, 0.03); box = new THREE.Box3().setFromObject(g); }
    if (!face) {
      const size = box.getSize(new THREE.Vector3()), hung = p.cat === 'wall' && p.kind === 'own', wide = Math.max(size.x, size.z), s = p.shop ? Math.min(Math.max(2.4, Math.min(3.6, wide)) / wide, 4 / size.y) : Math.min(1, 3.6 / Math.max(wide, size.y)), up = hung ? 0.7 : 0, m = box.getCenter(new THREE.Vector3());
      const inner = new THREE.Group(); inner.add(...g.children); inner.scale.setScalar(s); inner.position.set(-m.x * s, up - box.min.y * s, -m.z * s); g.add(inner);
      if (p.shop && title) {
        const y = up + size.y * s, w = Math.min(2.2, 0.5 + [...title].length * 0.24), sign = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, 0.4), new THREE.MeshStandardMaterial({ roughness: 0.9, emissive: '#ffffff', emissiveIntensity: 0.25 }));
        sign.material.map = sign.material.emissiveMap = canvasTex(Math.round((w - 0.08) * 240), 96, (c, W, l) => { c.fillStyle = '#fff3d9'; c.fillRect(0, 0, W, l); c.fillStyle = '#6b3a1c'; c.textAlign = 'center'; c.textBaseline = 'middle'; let k = 54; do c.font = `700 ${k}px ${FONT}`; while (c.measureText(title).width > W - 20 && (k -= 4) > 26); c.fillText(cutTo(c, title, W - 16), W / 2, l / 2 + 3); });
        for (const a of [-1, 1]) B(g, 0.06, 0.62, 0.06, '#7a5436', a * w * 0.36, y - 0.5, 0, 0.01); B(g, w, 0.48, 0.07, '#7a5436', 0, y + 0.06, 0, 0.02); sign.position.set(0, y + 0.3, 0.04); sign.userData.noBake = true; g.add(sign);
      }
      if (hung) for (const a of [-1, 1]) { const leg = B(g, 0.05, up + size.y * s * 0.7, 0.05, '#7a5436', a * Math.max(0.12, size.x * s * 0.3), 0, -size.z * s * 0.5 - 0.1, 0.01); leg.rotation.x = 0.1; } // a picture stands on an easel
    }
    return { g, face };
  }
  const drop = (it) => { it.group.removeFromParent(); items.delete(it.id); it.body.traverse((o) => { if (o.userData.baked) o.geometry.dispose(); }); };
  const wordsOn = (t) => (t.lines?.length ? t.lines.slice(-5).map((l) => l.text) : String(t.text || '').split(/\n+/).filter(Boolean));
  function setThings(list) {
    const left = new Set(mine.keys());
    for (const t of list) {
      left.delete(t.id); const as = JSON.stringify([t.x, t.z, t.r, t.piece, t.title, t.text]), was = mine.get(t.id); if (was?.as === as && !was.it.face) continue;
      if (was && was.as === as) { was.it.face.write(t.title || T('留言板'), wordsOn(t)); continue; }
      if (was) drop(was.it);
      const { g, face } = shape(t.piece, String(t.title || '')), it = item(t.id, [t.title, t.piece?.name].filter(Boolean).join(' ') || '物品', num(t.x), num(t.z), num(t.r), (p) => p.add(g), { kind: PLACEABLE.includes(t.piece?.kind) ? t.piece.kind : null, style: String(t.piece?.style || ''), thing: t.id, face, shop: t.kind === 'shop' });
      face?.write(t.title || T('留言板'), wordsOn(t)); mine.set(t.id, { it, as });
    }
    for (const id of left) { drop(mine.get(id).it); mine.delete(id); }
  }
  /* ---------- tables: small things stand on them, as at home ---------- */
  // A table for everybody with two benches. Otherwise it is one like those the members bring along.
  function addFeast() {
    const [x, z] = FIXED.feast, TOP = 0.74;
    item('feast', '长桌', x, z, 0, (p) => {
      B(p, 3.3, 0.06, 1.05, '#b9824f', 0, TOP - 0.06, 0, 0.03); for (const a of [-1.4, 1.4]) { B(p, 0.1, TOP - 0.06, 0.1, '#7a5436', a, 0, -0.38, 0.01); B(p, 0.1, TOP - 0.06, 0.1, '#7a5436', a, 0, 0.38, 0.01); B(p, 0.08, 0.08, 0.76, '#7a5436', a, 0.2, 0, 0.01); } B(p, 2.8, 0.07, 0.07, '#7a5436', 0, 0.21, 0, 0.01);
      B(p, 3.34, 0.008, 0.4, '#c8553d', 0, TOP - 0.004, 0, 0.002); for (const a of [-1.67, 1.67]) B(p, 0.008, 0.2, 0.4, '#c8553d', a, TOP - 0.2, 0, 0.002);
    }, { hot: 'feast' });
    for (const s of [-1, 1]) item('feast-b' + s, '长凳', x, z + s * 0.86, 0, (p) => { B(p, 2.9, 0.06, 0.34, '#a9744a', 0, 0.4, 0, 0.02); for (const a of [-1.15, 1.15]) B(p, 0.08, 0.4, 0.3, '#7a5436', a, 0, 0, 0.01); });
  }
  const LOW = 0.3, HIGH = 1.3, onTop = new Map(), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), n3 = new THREE.Vector3(); // onTop: id → { g, as, host }
  const holds = (it) => !!it && (it.id === 'feast' || (!!it.thing && !it.face && !it.shop && !seatOf(it)));
  const flat = (hit) => hit.face && n3.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).y > 0.9 && hit.point.y > LOW && hit.point.y < HIGH;
  // How high its top is at this spot of the plaza, or null
  function topAt(it, x, z) { it.group.updateWorldMatrix(true, true); ray.set(new THREE.Vector3(x, HIGH + 0.02, z), down); const hit = ray.intersectObject(it.body, true)[0]; return hit && flat(hit) ? hit.point.y : null; }
  const seen = (it, x, z) => { const p = it.group.position, c = Math.cos(it.group.rotation.y), s = Math.sin(it.group.rotation.y), dx = x - p.x, dz = z - p.z; return [dx * c - dz * s, dx * s + dz * c]; }, outside = (it, a, b) => { const p = it.group.position, c = Math.cos(it.group.rotation.y), s = Math.sin(it.group.rotation.y); return [p.x + a * c + b * s, p.z - a * s + b * c]; };
  // The table at this spot: { id, x, z: the spot as the table sees it, y }, or null · but: the thing that moves
  function tableAt(x, z, but = null) {
    for (const it of items.values()) { if (it.id === but || !holds(it) || Math.hypot(it.group.position.x - x, it.group.position.z - z) > 2.8) continue; const y = topAt(it, x, z); if (y != null) { const [a, b] = seen(it, x, z); return { id: it.id, x: a, z: b, y }; } }
    return null;
  }
  // Where a tap meets the top of a table
  function tableHit(r, but = null) { const hit = r.intersectObjects([...items.values()].filter((it) => it.id !== but && it.group.visible && holds(it)).map((it) => it.body), true)[0]; return hit && flat(hit) ? hit.point : null; }
  const roomOn = (x, z, half, but = null) => ![...onTop].some(([id, o]) => id !== but && Math.hypot(o.g.position.x - x, o.g.position.z - z) < (o.half + half) * 0.8);
  // A free spot on that table for something this wide: [x, z, as the table sees it: a, b], or null
  function spotOn(id, half) {
    const it = items.get(id); if (!holds(it)) return null; const b = boxOf(it), w = (b.max.x - b.min.x) / 2, d = (b.max.z - b.min.z) / 2, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, all = [];
    for (let i = -8; i <= 8; i++) for (let j = -5; j <= 5; j++) if (Math.abs(i * 0.22) <= w - 0.1 && Math.abs(j * 0.24) <= d - 0.1) all.push([cx + i * 0.22, cz + j * 0.24]);
    all.sort((p, q) => Math.hypot(p[0] - cx, (p[1] - cz) * 1.2) - Math.hypot(q[0] - cx, (q[1] - cz) * 1.2));
    for (const [p, q] of all) { const [x, z] = outside(it, p, q); if (roomOn(x, z, half) && topAt(it, x, z) != null) return [x, z, p, q]; }
    return null;
  }
  // list: things whose piece says on: { id of the table, x, z, r as the table sees them }. They go along with it; without it they stand on the ground.
  function setOnTop(list) {
    const left = new Set(onTop.keys());
    for (const t of list) {
      left.delete(t.id); const on = t.piece.on, host = items.get(String(on?.id)) || null, ok = holds(host) ? host : null, as = JSON.stringify([t.x, t.z, t.r, t.piece]), was = onTop.get(t.id); if (was?.as === as && was.host === ok) continue; if (was) lift(t.id);
      const { g } = shape(t.piece), size = sizeOf(g), o = group(root), half = Math.max(size.x, size.z) / 2; o.add(g); o.userData.top = t.id; shadows(o);
      if (ok) { const [x, z] = outside(ok, num(on.x), num(on.z)); o.position.set(x, topAt(ok, x, z) ?? 0, z); o.rotation.y = ok.group.rotation.y + num(on.r); } else { o.position.set(num(t.x), 0, num(t.z)); o.rotation.y = num(t.r); }
      onTop.set(t.id, { g: o, as, host: ok, half });
    }
    for (const id of left) lift(id);
  }
  function lift(id) { const o = onTop.get(id); if (!o) return; o.g.removeFromParent(); o.g.traverse((x) => x.geometry?.dispose()); onTop.delete(id); }
  const sizeOf = (g) => { const lights = []; g.traverse((o) => { if (o.userData.fx) lights.push([o, o.parent]); }); for (const [o] of lights) o.removeFromParent(); const size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()); for (const [o, p] of lights) p.add(o); return size; }; // the lights do not count
  // The stalls of the street (stalls.js: NEWYEAR); hidden while somebody looks after one
  function addStall(id, g, [x, z, r]) { return item('ny-' + id, id, x, z, r, (p) => p.add(g), { ny: id }); }
  // Can something with this half width stand there? but: the thing that is being moved
  function free(x, z, half, but = null, shop = false) {
    if (shop && (Math.hypot(x, z) < 7.9 + half || Math.abs(z) < 1 + half || (z > 0 && Math.abs(x) < 4.5 + half))) return false; // shops stand around the square, on the grass, and leave the ways and the view from the entrance open
    if (Math.hypot(x, z) + half > REACH - 0.2 || Math.hypot(x, z) < TREE + 0.5 + half) return false;
    if (Math.abs(x) < 1.3 + half * 0.5 && z > 5.5) return false; // the way in
    if (Math.abs(x) < 5.4 + half && z < -6.6 + half) return false;
    const spots = [...items.values()].filter((it) => it.id !== but && it.id !== 'tree' && !it.id.startsWith('c-'));
    return !spots.some((it) => { const b = boxOf(it), g = it.group.position, o = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2; return Math.hypot(g.x - x, g.z - z) < (it.hot ? o + 0.7 : o * 0.85) + half * 0.85; });
  }

  /* ---------- so that one always sees oneself ---------- */
  let thin = 1;
  function step(dt, camera, me) {
    const inside = !!me && me.x > K.x0 - 0.3 && me.x < K.x1 + 0.3 && me.z > K.z0 && me.z < K.z1 + 0.5; roof.visible = front.visible = !inside;
    for (const c of hung.values()) c.g.visible = camera.position.distanceToSquared(c.g.position) > 1.4; // none right before one's eyes
    if (fresh) { const c = hung.get(fresh.id); fresh.t += dt; const on = c && fresh.t < 5; if (c) { c.g.scale.setScalar(on ? 1.25 + Math.sin(fresh.t * 7) * 0.25 : 1); } if (!on) fresh = null; }
    if (!me) return;
    const a = camera.position, b = me.clone().setY(1), dir = b.clone().sub(a), len = dir.length(); dir.normalize();
    const to = new THREE.Vector3(0, 5.3, 0).sub(a), u = Math.max(0, Math.min(len, to.dot(dir))), near = a.clone().addScaledVector(dir, u).distanceTo(new THREE.Vector3(0, 5.3, 0)) < 4;
    const want = near ? 0.13 : 1; if (Math.abs(want - thin) < 0.01) return; thin += (want - thin) * Math.min(1, dt * 6); hang.visible = thin > 0.6;
    crown.traverse((o) => { if (o.isMesh) { o.material.opacity = thin; o.material.depthWrite = thin > 0.6; } });
  }
  // For a picture: the crown is there, whatever stands before it
  const whole = (on) => { crown.traverse((o) => { if (o.isMesh) { o.material.opacity = on ? 1 : thin; o.material.depthWrite = on || thin > 0.6; } }); hang.visible = on || thin > 0.6; if (on) roof.visible = front.visible = true; };
  return { whole, root, world: { room, walls, blocked: (p) => Math.hypot(p[0], p[1]) > REACH }, items, boards, bulbs, setThings, addFeast, setOnTop, tableAt, tableHit, roomOn, spotOn, sizeOf, holds, groupOf: (id) => items.get(id)?.group || onTop.get(id)?.g || null, addStall, setTree, showCard, hung, shape, free, step, boxOf };
}
