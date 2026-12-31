// The cottage. Units are metres. Floor is y = 0.
// Plan axes: x runs east (west wall at x = 0), z runs south (entry wall at z = 0).
// House size follows the structural model; furniture follows the Berkeley room plan.
import { surroundings } from './surroundings.js';
import * as THREE from 'three';
import { L } from './i18n.js';
import { B, C, S, group, mat, glass, canvasTex, boardTex, tileTex, rng, shadows, bakeStatic } from './kit.js';
import { addWall } from './walls.js';
import { KINDS, COL, plant, books, woodChair } from './furniture.js';
import { createRoom, partOf } from './room.js';
import { createAreas } from './floor-areas.js';
import { drawRails } from './floors.js';
import { ORIGINAL, eastOf, widest, lengthOf, ridgeX, housePlan, fixedPlan } from './house.js';
import { isOwnRoom, planOf, painter, at3 } from './own-room.js';
import { COTTAGE, cleanPets, buildPet } from './pets.js';

// The furniture below is placed in the house as built; when I change its size (house.js), room.js moves it along.
const ROOM_W = ORIGINAL.w, ROOM_L = lengthOf(ORIGINAL);
// With a house of its owner's own (own-room.js) the walls and pieces come from there; the cottage's pieces it does not keep are taken out again.

/* ---------------- furniture ---------------- */
function screenTex(kind) {
  return canvasTex(256, 160, (g, W, Hh) => {
    if (kind === 'laptop') {
      const gr = g.createLinearGradient(0, 0, W, Hh); gr.addColorStop(0, '#6b3fa0'); gr.addColorStop(1, '#e06ab0');
      g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
      for (let y = 10; y < Hh - 20; y += 18) for (let x = 8; x < 90; x += 18) { g.fillStyle = ['#ffd36b', '#8fd3ff', '#fff', '#ff9fb2'][(x + y) % 4]; g.fillRect(x, y, 10, 10); }
      g.fillStyle = '#2b1b3d'; g.fillRect(120, 40, 110, 70); g.fillStyle = '#ffcf5a'; g.fillRect(130, 50, 40, 6);
      g.fillStyle = '#1b1b24'; g.fillRect(0, Hh - 12, W, 12);
    } else {
      const gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#9fd2f2'); gr.addColorStop(1, '#5fa6d8');
      g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
      // a tiny version of this very room
      g.fillStyle = '#8b6448'; g.beginPath(); g.moveTo(80, 110); g.lineTo(128, 135); g.lineTo(186, 104); g.lineTo(138, 80); g.closePath(); g.fill();
      g.fillStyle = '#c98f5a'; g.beginPath(); g.moveTo(86, 108); g.lineTo(128, 129); g.lineTo(178, 104); g.lineTo(136, 84); g.closePath(); g.fill();
      g.fillStyle = '#f3f0e9'; g.fillRect(112, 88, 18, 12); g.fillStyle = '#5b8bd6'; g.fillRect(140, 96, 14, 10);
      g.fillStyle = '#f19e4a'; g.fillRect(100, 100, 8, 14);
      g.fillStyle = '#1b1b24'; g.fillRect(0, Hh - 10, W, 10);
    }
  });
}

function monitor(p, x, z, w = 0.56, h = 0.33, kind = 'monitor') {
  const g = group(p, x, 0, z);
  B(g, 0.18, 0.012, 0.14, COL.black, 0, 0, 0, 0.004);
  B(g, 0.035, 0.16, 0.03, COL.black, 0, 0, -0.02, 0.004);
  B(g, w, h, 0.025, COL.black, 0, 0.12, 0, 0.006);
  const tex = screenTex(kind);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.025, h - 0.025),
    new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.4 }));
  scr.position.set(0, 0.12 + h / 2, 0.0135);
  scr.userData.screen = true;
  g.add(scr);
  return g;
}

function laptop(p, x, z) {
  const g = group(p, x, 0, z);
  // aluminium riser
  B(g, 0.26, 0.012, 0.22, COL.metal, 0, 0.09, 0, 0.004).rotation.x = -0.25;
  B(g, 0.02, 0.1, 0.02, COL.metal, -0.1, 0, 0.08, 0.004); B(g, 0.02, 0.1, 0.02, COL.metal, 0.1, 0, 0.08, 0.004);
  B(g, 0.34, 0.015, 0.23, '#3a3d44', 0, 0.115, 0, 0.006).rotation.x = -0.25;
  const lid = monitor(g, 0, -0.12, 0.33, 0.21, 'laptop');
  lid.children.slice(0, 2).forEach((c) => (c.visible = false));
  lid.position.y = 0.02; lid.rotation.x = -0.12;
  return g;
}

function keyboard(p, x, z, color = COL.pink) {
  const g = group(p, x, 0, z);
  B(g, 0.32, 0.02, 0.12, color, 0, 0, 0, 0.008);
  const key = '#fbf7f2';
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) C(g, 0.009, 0.009, 0.01, key, -0.143 + c * 0.026, 0.02, -0.04 + r * 0.026, 8);
  return g;
}

function speaker(p, x, z) {
  const g = group(p, x, 0, z);
  B(g, 0.17, 0.09, 0.07, COL.yellow, 0, 0, 0, 0.03);
  B(g, 0.13, 0.06, 0.01, '#d9a520', 0, 0.015, 0.035, 0.004);
  B(g, 0.03, 0.012, 0.005, '#e8503a', 0, 0.065, 0.037, 0.002);
  return g;
}

function printer(p) {
  // Bed-slinger with a white frame and a cat-face toolhead (from the photo).
  const g = group(p, 0, 0, 0);
  B(g, 0.38, 0.07, 0.36, COL.white, 0, 0, 0, 0.02);
  B(g, 0.27, 0.01, 0.27, '#2c2e33', 0, 0.09, 0.02, 0.003);
  B(g, 0.25, 0.006, 0.25, '#d8dde3', 0, 0.1, 0.02, 0.002);
  B(g, 0.05, 0.42, 0.06, COL.metal, -0.19, 0.07, -0.12, 0.006);
  B(g, 0.34, 0.035, 0.04, COL.metal, -0.03, 0.37, -0.12, 0.006);
  const head = group(g, 0.05, 0.3, -0.08);
  B(head, 0.08, 0.1, 0.08, COL.white, 0, 0, 0, 0.015);
  B(head, 0.065, 0.06, 0.005, COL.black, 0, 0.025, 0.041, 0.006);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.02, 4), mat(COL.black));
    ear.position.set(sx * 0.022, 0.095, 0.041); head.add(ear);
    S(head, 0.006, '#f3f0e9', sx * 0.014, 0.06, 0.045, 0);
  }
  C(head, 0.006, 0.003, 0.02, '#c9a24a', 0, -0.02, 0, 6);
  // print in progress: a tiny house
  const job = group(g, 0.02, 0.1, 0.04);
  B(job, 0.07, 0.05, 0.06, COL.yellow, 0, 0, 0, 0.004);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.035, 4), mat('#e0894a'));
  roof.rotation.y = Math.PI / 4; roof.position.y = 0.068; job.add(roof);
  g.userData.head = head;
  head.userData.noBake = true;
  return g;
}

function spools(p, n = 6) {
  const g = group(p, 0, 0, 0);
  B(g, 0.42, 0.02, 0.2, COL.woodLight, 0, 0, 0, 0.004);
  const cols = ['#f3f0e9', '#f3f0e9', '#e3c04b', '#7b8c9b', '#f3f0e9', '#c4835a', '#3d3d40', '#9fc7a3'];
  // a row of spools on a rod, axis along the row, like the photo
  const rod = C(g, 0.008, 0.008, 0.46, COL.metal, 0, 0, 0, 6); rod.rotation.z = Math.PI / 2; rod.position.set(0, 0.11, 0);
  for (let i = 0; i < n; i++) {
    const s = group(g, -0.19 + i * 0.075, 0.11, 0, 0);
    for (const dx of [-0.027, 0.027]) { const fl = C(s, 0.09, 0.09, 0.006, '#c9a77a', 0, 0, 0, 16); fl.rotation.z = Math.PI / 2; fl.position.set(dx, 0, 0); }
    const f = C(s, 0.072, 0.072, 0.048, cols[i % cols.length], 0, 0, 0, 16); f.rotation.z = Math.PI / 2; f.position.set(0, 0, 0);
  }
  return g;
}

function turntable(p) {
  const g = group(p, 0, 0, 0);
  B(g, 0.42, 0.09, 0.33, '#c08a55', 0, 0, 0, 0.012);
  B(g, 0.4, 0.004, 0.31, '#d6a473', 0, 0.09, 0, 0.002);
  const platter = group(g, -0.05, 0.094, 0);
  C(platter, 0.135, 0.135, 0.012, '#26262a', 0, 0, 0, 24);
  C(platter, 0.045, 0.045, 0.002, '#d9534f', 0, 0.012, 0, 16);
  B(platter, 0.02, 0.003, 0.006, '#f3f0e9', 0.025, 0.013, 0, 0);
  C(g, 0.02, 0.02, 0.03, COL.metal, 0.15, 0.094, -0.1, 8);
  const arm = B(g, 0.012, 0.01, 0.2, COL.metal, 0.13, 0.12, -0.01, 0.003);
  arm.rotation.y = 0.35;
  for (const sx of [-1, 1]) C(g, 0.012, 0.012, 0.012, COL.black, sx * 0.17, 0.09, 0.13, 8);
  g.userData.platter = platter;
  platter.userData.noBake = true;
  return g;
}

function vinylCrate(p) {
  const g = group(p, 0, 0, 0);
  B(g, 0.34, 0.2, 0.2, '#a5734a', 0, 0, 0, 0.01);
  const cols = ['#e5b33b', '#d9534f', '#3d6e8f', '#2b2a2d', '#f2c4cf', '#6c8f5a'];
  cols.forEach((c, i) => B(g, 0.008, 0.3, 0.3, c, -0.13 + i * 0.05, 0.03, 0, 0.002).rotation.z = 0.1);
  return g;
}

function guitar(p) {
  const g = group(p, 0, 0, 0);
  const s = new THREE.Shape();
  s.moveTo(0, -0.24);
  s.bezierCurveTo(0.2, -0.24, 0.2, 0.0, 0.11, 0.04);
  s.bezierCurveTo(0.16, 0.1, 0.16, 0.24, 0, 0.24);
  s.bezierCurveTo(-0.16, 0.24, -0.16, 0.1, -0.11, 0.04);
  s.bezierCurveTo(-0.2, 0.0, -0.2, -0.24, 0, -0.24);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 10 }), mat('#d9a066'));
  body.position.set(0, 0.32, -0.045); g.add(body);
  const hole = C(g, 0.045, 0.045, 0.005, '#3a2418', 0, 0, 0, 16); hole.rotation.x = Math.PI / 2; hole.position.set(0, 0.36, 0.055);
  B(g, 0.11, 0.02, 0.012, '#3a2418', 0, 0.18, 0.05, 0.003);
  B(g, 0.05, 0.46, 0.03, '#7a3a1c', 0, 0.54, 0.02, 0.008);
  B(g, 0.07, 0.13, 0.025, '#3a2418', 0, 1.0, 0.02, 0.01);
  for (let i = 0; i < 6; i++) B(g, 0.002, 0.68, 0.002, '#e8e8e8', -0.015 + i * 0.006, 0.19, 0.056, 0);
  // stand
  const st = group(p, 0, 0, 0);
  B(st, 0.24, 0.03, 0.03, COL.black, 0, 0.02, 0.08, 0.006);
  B(st, 0.03, 0.62, 0.03, COL.black, 0, 0, -0.08, 0.006).rotation.x = -0.12;
  g.rotation.x = -0.14;
  return g;
}

function rack(p, w) {
  const g = group(p, 0, 0, 0);
  const pole = COL.black;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.025, 1.83, 0.025, pole, sx * (w / 2 - 0.02), 0, sz * 0.18, 0.004);
  B(g, w, 0.025, 0.4, pole, 0, 1.6, 0, 0.004);
  B(g, w, 0.02, 0.4, '#3a3a3e', 0, 0.1, 0, 0.004);
  C(g, 0.012, 0.012, w - 0.04, COL.metal, 0, 0, 0, 8).rotation.z = Math.PI / 2;
  g.children.at(-1).position.set(0, 1.5, 0);
  const cols = ['#e5b33b', '#4f74ab', '#efe6d2', '#b9a3d6', '#f2c4cf', '#2b2a2d', '#8f969c', '#c46b8f', '#6c8f5a', '#f3f0e9', '#d98c6a', '#3d6e8f'];
  const r = rng(11);
  const n = Math.floor((w - 0.12) / 0.085);
  for (let i = 0; i < n; i++) {
    const h = 0.55 + r() * 0.4;
    const gx = -w / 2 + 0.08 + i * 0.085;
    B(g, 0.004, 0.06, 0.3, COL.metal, gx, 1.43, 0, 0);
    const c = B(g, 0.06, h, 0.36, cols[i % cols.length], gx, 1.45 - h, 0, 0.02);
    c.rotation.z = (r() - 0.5) * 0.06;
  }
  // folded stuff + a box on top
  B(g, 0.4, 0.12, 0.3, '#e9dfc9', -w / 4, 1.625, 0, 0.03);
  B(g, 0.3, 0.1, 0.28, '#b9a3d6', w / 4, 1.625, 0, 0.03);
  // shoes under
  for (let i = 0; i < 4; i++) B(g, 0.1, 0.08, 0.24, ['#2b2a2d', '#8a5a3b', '#efe6d2', '#c44d3a'][i], -w / 2 + 0.2 + i * 0.25, 0.12, 0.02, 0.03);
  return g;
}

function fridge(p, magnets) {
  const g = group(p, 0, 0, 0);
  B(g, 0.57, 1.68, 0.55, '#f4f4f1', 0, 0, 0, 0.04);
  B(g, 0.55, 0.01, 0.01, '#d8d8d4', 0, 1.12, 0.277, 0);
  B(g, 0.02, 0.3, 0.03, COL.metal, -0.23, 1.2, 0.29, 0.006);
  B(g, 0.02, 0.3, 0.03, COL.metal, -0.23, 0.75, 0.29, 0.006);
  const cols = ['#f19e4a', '#5b8bd6', '#d9534f', '#6c8f5a', '#e5b33b', '#c46b8f', '#8a6bbf', '#4fa3a5'];
  for (let i = 0; i < Math.max(3, magnets); i++) {
    const x = -0.14 + (i % 3) * 0.13, y = 1.48 - Math.floor(i / 3) * 0.14;
    B(g, 0.07, 0.07, 0.012, cols[i % cols.length], x, y, 0.28, 0.01);
  }
  // little horse calendar on the side
  B(g, 0.005, 0.3, 0.22, '#f5ecd7', 0.29, 0.9, 0, 0.002);
  // jars on top
  C(g, 0.05, 0.05, 0.12, glass('#f3d9a5', 0.7), -0.12, 1.68, 0, 10);
  C(g, 0.04, 0.04, 0.1, glass('#cfe6c2', 0.7), 0.05, 1.68, -0.05, 10);
  return g;
}

function counter(p, w, d, top = '#e8e2d6', body = '#f3f0e9') {
  const g = group(p, 0, 0, 0);
  B(g, w, 0.86, d, body, 0, 0, 0, 0.01);
  B(g, w + 0.02, 0.04, d + 0.02, top, 0, 0.86, 0, 0.006);
  const n = Math.max(1, Math.round(w / 0.4));
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + (w / n) * (i + 0.5);
    B(g, w / n - 0.02, 0.76, 0.01, '#ebe6dc', cx, 0.05, d / 2 + 0.004, 0.004);
    B(g, 0.08, 0.015, 0.02, COL.metal, cx, 0.7, d / 2 + 0.015, 0.004);
  }
  return g;
}

function bowlOfNoodles(p, x, y, z) {
  const g = group(p, x, y, z);
  C(g, 0.12, 0.08, 0.08, '#e7b7ae', 0, 0, 0, 14);
  C(g, 0.11, 0.11, 0.005, '#e2b04e', 0, 0.075, 0, 14);
  for (let i = 0; i < 6; i++) S(g, 0.012, COL.leaf, -0.05 + i * 0.02, 0.085, (i % 2) * 0.02, 0);
  const ch = B(g, 0.006, 0.006, 0.26, '#c9a06a', 0.04, 0.1, 0, 0); ch.rotation.x = 0.4;
  return g;
}

function gardenBed(p, w, d, kind, seed) {
  const g = group(p, 0, 0, 0);
  B(g, w, 0.28, d, '#a5734a', 0, 0, 0, 0.01);
  B(g, w - 0.06, 0.02, d - 0.06, COL.soil, 0, 0.27, 0, 0.004);
  const r = rng(seed);
  const n = Math.floor(w / 0.22);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.12 + i * 0.22;
    for (const z of [-d / 4, d / 4]) {
      if (kind === 'lettuce') { const l = S(g, 0.07 + r() * 0.02, r() > 0.5 ? '#8cc56a' : '#6fae54', x, 0.33, z, 0); l.scale.y = 0.6; }
      if (kind === 'tomato') {
        B(g, 0.01, 0.5, 0.01, '#a5734a', x, 0.28, z, 0);
        S(g, 0.06, '#5f9c4a', x, 0.55, z, 0);
        for (let k = 0; k < 3; k++) S(g, 0.025, '#d9443a', x + (r() - 0.5) * 0.08, 0.42 + r() * 0.16, z + (r() - 0.5) * 0.08, 0);
      }
      if (kind === 'carrot') { for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.12, 4), mat('#6fae54')); c.position.set(x + (k - 1) * 0.02, 0.35, z); c.rotation.z = (k - 1) * 0.3; g.add(c); } S(g, 0.018, '#e8843a', x, 0.29, z, 0); }
    }
  }
  return g;
}

function tree(p, x, z, s = 1, seed = 1) {
  const g = group(p, x, -0.3, z);
  C(g, 0.06 * s, 0.09 * s, 0.7 * s, '#7a5640', 0, 0, 0, 6);
  const r = rng(seed);
  for (let i = 0; i < 3; i++) S(g, (0.4 + r() * 0.15) * s, i % 2 ? '#7d9450' : '#637f42', (r() - 0.5) * 0.3 * s, (0.9 + i * 0.25) * s, (r() - 0.5) * 0.3 * s, 0);
  return g;
}

/* ---------------- build ---------------- */
export function buildWorld(scene, { posts = [], house = null, yard: hasYard = true, closed = false, near = false } = {}) { // closed: the house itself is private, only the outside is drawn · near: seen from the scene next to it (joined.js)
  const own = isOwnRoom(house) ? { ...house, paint: painter(house) } : null, plan = own ? Object.assign(planOf(house.size), { sides: house.sides || {}, around: house.around }) : housePlan;
  const root = group(scene), green = group(root), wild = group(green), wildSide = [];
  wild.userData.noBake = true;
  let holes = [], low = 0; // upstairs (floors.js): where the stairs come up, how far down the ground is
  const rails = group(root); rails.userData.noBake = rails.userData.down = true;
  let front = []; // what stands before the front door of a house of its owner's own
  const walls = [];
  const hotspots = [];
  const anim = [];
  const lamps = [];
  const windows = [];
  const room = createRoom(root, walls, plan, (size) => resize(size)); // every piece below can be moved, resized, restyled or put away (room.js)
  const item = room.add;
  const hot = (id, g) => { g.userData.hotspot = id; hotspots.push({ id, group: g }); return g; };
  const count = (obj) => posts.filter((p) => p.object === obj).length;

  /* ground, foundation, floors */
  const ground = new THREE.Mesh(new THREE.CircleGeometry(15, 48), mat('#86a061'));
  ground.rotation.x = -Math.PI / 2; ground.position.set(4.5, -0.3, 2.5); ground.receiveShadow = true; ground.userData.noBake = true; green.add(ground);
  // Foundation, floors, posts and ridge beam: drawn again for every size.
  const shell = group(root), beam = group(root);
  shell.userData.noBake = beam.userData.noBake = true; // the beam is hidden while editing the room: it hangs in front of the windows
  const floorMat = (map, roughness) => new THREE.MeshStandardMaterial({ map, roughness });
  const floors = { bed: floorMat(boardTex(COL.floor, 128, 8, false), 0.85), kitchen: floorMat(tileTex('#cf8f6a', '#c27f5c'), 0.7), bath: floorMat(tileTex('#e9e4da', '#dcd5c8'), 0.6) };
  function buildShell(s) {
    if (own) return own.paint.shell(shell, s, holes);
    const E = eastOf(s), L = lengthOf(s), rx = ridgeX(s);
    for (const g of [shell, beam]) { g.traverse((o) => { if (o.userData.baked || o.userData.floor) o.geometry.dispose(); }); g.clear(); }
    B(shell, s.w + 0.2, 0.3, s.l + 0.21, '#5a4636', s.w / 2, -0.3, s.l / 2, 0.01);
    B(shell, E + 0.2, 0.3, s.d + 0.2, '#5a4636', E / 2, -0.3, s.l + s.d / 2, 0.01);
    const floor = (m, x0, x1, z0, z1, ru, rv) => {
      m.map.repeat.set(ru, rv);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m);
      f.rotation.x = -Math.PI / 2; f.position.set((x0 + x1) / 2, 0.001, (z0 + z1) / 2); f.userData.floor = true; shell.add(f);
    };
    floor(floors.bed, 0, s.w, 0, s.l, s.w / 1.1, 1);
    floor(floors.kitchen, 0, s.k, s.l, L, s.k / 0.3, s.d / 0.3);
    floor(floors.bath, s.k, E, s.l, L, s.b / 0.29, s.d / 0.342);
    B(beam, 0.065, 0.26, L + 0.2, COL.beam, rx, s.p - 0.3, L / 2, 0.01);
    for (const z of [-0.05, s.l, L + 0.05]) B(shell, 0.1, s.p - 0.3, 0.1, COL.beam, rx, 0, z, 0.01);
    shadows(shell); shadows(beam); bakeStatic(shell);
  }
  buildShell(plan.original);
  const areas = createAreas(root, plan); let laid = []; // other floors in parts of the room

  /* walls */
  const wallTex = boardTex(COL.wall, 128, 6, false); wallTex.repeat.set(1 / 0.9, 1 / 2.6);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
  const at0 = plan.specs(plan.original);
  let partWall = null;
  const op = (id, u0, u1, sill, head, kind = 'window', extra = {}) => ({ id, u0, u1, sill, head, kind, ...extra });
  if (own) {
    for (const id of Object.keys(at0)) {
      addWall(root, walls, { id, ...at0[id], style: own.sides?.[id], material: own.paint.wall, openings: (own.walls?.[id] || []).map((o) => ({ ...o, ...(o.id === 'door-front' ? { hot: hot('door', group()) } : {}) })) });
    }
  } else {
  addWall(root, walls, { id: 'north', ...at0.north, material: wallMat,
    openings: [op('door-front', 0.84, 1.78, 0, 1.98, 'door', { hot: hot('door', group()) })] });
  addWall(root, walls, { id: 'west', ...at0.west, material: wallMat,
    openings: [op('win-w1', 0.84, 1.45, 0.78, 1.92, 'window', { curtain: true }), op('win-w2', 1.52, 3.48, 0.66, 1.92, 'window', { curtain: true }), op('win-w3', 4.47, 5.73, 1.0, 1.85)] });
  addWall(root, walls, { id: 'south', ...at0.south, material: wallMat,
    openings: [op('door-back', 0.77, 1.59, 0, 1.98, 'door')] });
  addWall(root, walls, { id: 'east', ...at0.east, material: wallMat,
    openings: [op('win-e1', 0.25, 1.98, 1.5, 1.92), op('win-e2', 2.59, 3.15, 1.5, 1.92)] });
  addWall(root, walls, { id: 'step', ...at0.step, material: wallMat });
  addWall(root, walls, { id: 'bath', ...at0.bath, material: wallMat,
    openings: [op('win-bath', 0.8, 1.35, 1.25, 1.85)] });
  // bathroom walls: always cut low so they never block the view
  addWall(root, walls, { id: 'inner', ...at0.inner, interior: true, cut: 1.0,
    openings: [op('door-bath', 0.56, 1.32, 0, 1.95, 'door', { glass: false })] });
  addWall(root, walls, { ...at0.part, interior: true, cut: 1.0 });
  partWall = walls.at(-1);
  }

  /* north wall: wood cabinet + turntable, whiteboard, AC */
  const ws = item('record-cabinet', '唱片柜', group(root, 0.395, 0, 0.17));
  B(ws, 0.79, 0.84, 0.32, COL.woodLight, 0, 0, 0, 0.012);
  for (let i = 0; i < 2; i++) { B(ws, 0.36, 0.3, 0.01, glass('#f5ead8', 0.55), -0.19 + i * 0.38, 0.45, 0.161, 0); B(ws, 0.06, 0.015, 0.02, COL.metal, -0.19 + i * 0.38, 0.74, 0.165, 0.003); }
  B(ws, 0.75, 0.35, 0.01, COL.wood, 0, 0.05, 0.161, 0.004);
  const tt = turntable(item('turntable', '唱片机', group(ws, -0.14, 0.84, 0), { cat: 'top' })); hot('music', tt.parent).userData.primary = true;
  anim.push((t) => (tt.userData.platter.rotation.y = -t * 3.5));
  const vc = vinylCrate(item('vinyl', '黑胶箱', group(ws, 0.24, 0.84, 0, 0), { cat: 'top' })); hot('music', vc.parent);
  const wbd = item('whiteboard', '白板', group(root, 0.42, 1.33, 0.004), { cat: 'wall', wall: 'north' });
  B(wbd, 0.56, 0.4, 0.02, '#f7f7f4', 0, 0.02, 0.008, 0.01);
  B(wbd, 0.6, 0.44, 0.015, COL.woodLight, 0, 0, 0, 0.01);
  const ac = item('ac', '空调', group(root, 2.49, 1.68, 0.13), { cat: 'wall', wall: 'north' });
  B(ac, 0.8, 0.27, 0.22, '#f6f6f3', 0, 0, 0, 0.05);
  B(ac, 0.7, 0.02, 0.01, '#d6d6d2', 0, 0.05, 0.11, 0);
  const shelf = hot('books', item('wall-shelf', '墙上书架', group(root, 2.97, 1.225, 0.1), { cat: 'wall', wall: 'north' }));
  books(shelf, -0.42, 0.025, 0, 0.8, 0.16, 5);
  B(shelf, 0.85, 0.025, 0.2, COL.woodLight, 0, 0, 0, 0.004);

  /* desk 1 + computer, facing the west wall */
  const d1 = item('desk-west', '电脑桌', group(root, 0.32, 0, 0.66, Math.PI / 2), { kind: 'desk', params: { w: 0.66, d: 0.6, h: 0.76, top: COL.wood, legs: COL.wood } });
  const comp = hot('computer', item('computer', '电脑', group(d1, 0, 0.76, 0), { cat: 'top' }));
  // two wood drawers + riser like the photo
  B(comp, 0.2, 0.12, 0.2, COL.woodLight, 0.2, 0, -0.18, 0.01);
  B(comp, 0.2, 0.12, 0.2, COL.woodLight, -0.2, 0, -0.18, 0.01);
  laptop(comp, 0.17, -0.12).position.y = 0.12;
  const mon = monitor(comp, -0.12, -0.17, 0.5, 0.3); mon.position.y = 0.03;
  B(comp, 0.26, 0.05, 0.16, glass('#ffffff', 0.45), -0.12, 0, -0.18, 0.006);
  keyboard(comp, -0.04, 0.12);
  B(comp, 0.05, 0.025, 0.08, COL.pink, 0.2, 0, 0.13, 0.02);
  const sp = speaker(item('speaker', '黄色音箱', group(d1, -0.26, 0.76, 0.02), { cat: 'top' }), 0, 0);
  hot('music', sp.parent);
  plant(item('desk-plant', '桌上小盆栽', group(d1, 0.28, 0.76, 0.1), { cat: 'top' }), 0, 0, 0, 0.8);
  // pegboard on the west wall
  const pgb = item('pegboard', '洞洞板', group(root, 0.002, 1.05, 0.56, Math.PI / 2), { cat: 'wall', wall: 'west' });
  const pgi = group(pgb, 0, 0, 0, -Math.PI / 2); // drawn facing east
  const peg = canvasTex(128, 128, (g, W) => { g.fillStyle = '#d7b88d'; g.fillRect(0, 0, W, W); g.fillStyle = '#6b5236'; for (let y = 6; y < W; y += 12) for (let x = 6; x < W; x += 12) g.fillRect(x, y, 3, 3); });
  const pb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.7, 0.46), [mat('#d7b88d'), new THREE.MeshStandardMaterial({ map: peg, roughness: 0.9 }), mat('#d7b88d'), mat('#d7b88d'), mat('#d7b88d'), mat('#d7b88d')]);
  pb.material[0] = new THREE.MeshStandardMaterial({ map: peg, roughness: 0.9 });
  pb.position.set(0.01, 0.35, 0); pgi.add(pb);
  for (let i = 0; i < 5; i++) C(pgi, 0.02, 0.018, 0.09, ['#f19e4a', '#5b8bd6', '#f3f0e9', '#6c8f5a', '#e5b33b'][i], 0.058, 0.1 + (i % 2) * 0.2, -0.16 + i * 0.07, 8);
  B(pgi, 0.06, 0.12, 0.12, '#f3f0e9', 0.048, 0.5, 0.16, 0.03);
  item('desk-chair', '电脑椅', group(root, 0.92, 0, 0.64, -Math.PI / 2), { kind: 'chair', style: 'round' });

  /* dresser with the 3D printer and spools */
  const dr = item('dresser', '斗柜', group(root, 0.675, 0, 1.2, Math.PI));
  const drw = hot('dresser', group(dr)); // the body and its six drawers (the printer on top is its own thing)
  B(drw, 1.35, 0.8, 0.4, '#b98a5e', 0, 0, 0, 0.012);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
    B(drw, 0.64, 0.23, 0.01, '#c99a6c', -0.33 + c * 0.66, 0.06 + r * 0.25, 0.201, 0.004);
    B(drw, 0.1, 0.02, 0.02, '#5b4031', -0.33 + c * 0.66, 0.2 + r * 0.25, 0.21, 0.004);
  }
  const pr = hot('printer', item('printer', '3D 打印机', group(dr, -0.42, 0.8, 0.0), { cat: 'top' }));
  const prn = printer(pr);
  anim.push((t) => { prn.userData.head.position.x = 0.02 + Math.sin(t * 2.2) * 0.07; });
  spools(group(pr, 0.48, 0, 0.05));

  /* grey bed */
  item('bed-grey', '灰色的床', group(root, 0.5, 0, 2.36), { kind: 'bed', params: { w: 0.98, l: 1.9, h: 0.46, duvet: COL.grey, throwColor: '#f4efe4' } });

  /* yarn basket */
  const yb = hot('yarn', item('yarn', '毛线篮', group(root, 1.22, 0, 2.95)));
  C(yb, 0.19, 0.15, 0.2, '#c9a06a', 0, 0, 0, 12);
  C(yb, 0.17, 0.17, 0.01, '#8a6a43', 0, 0.2, 0, 12);
  [['#e5b33b', -0.06, 0.03], ['#f2c4cf', 0.07, -0.02], ['#efe6d2', 0, 0.08], ['#6c8f5a', 0.02, -0.08]].forEach(([c, x, z]) => S(yb, 0.075, c, x, 0.24, z, 1));
  const needle = B(yb, 0.008, 0.008, 0.36, '#d9c9a8', 0.03, 0.3, 0, 0); needle.rotation.x = 0.5; needle.rotation.z = 0.3;

  /* rug */
  item('rug', '地毯', group(root, 1.45, 0.002, 2.2), { kind: 'rug' });

  /* tea table: teapot, cups, plants; the timeline scroll on the wall */
  const tb = item('tea-table', '茶桌', group(root, 0.51, 0, 3.92));
  B(tb, 1.0, 0.04, 0.84, '#9a6a44', 0, 0.7, 0, 0.01);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B(tb, 0.04, 0.7, 0.04, '#9a6a44', sx * 0.45, 0, sz * 0.37, 0.006);
  B(tb, 0.36, 0.02, 0.24, '#6b4a33', 0.15, 0.74, 0.12, 0.004);
  const pot = S(tb, 0.055, '#8a4a32', 0.1, 0.81, 0.1, 1); pot.scale.y = 0.8;
  C(tb, 0.02, 0.02, 0.015, '#8a4a32', 0.1, 0.85, 0.1, 6);
  for (let i = 0; i < 3; i++) C(tb, 0.022, 0.018, 0.035, '#f3f0e9', 0.22 + i * 0.05, 0.76, 0.2, 8);
  plant(tb, -0.36, 0.74, -0.28, 1.2); plant(tb, -0.2, 0.74, -0.32, 0.8, '#efe6d2');
  // lamp with fringed shade
  const tl = item('tea-lamp', '茶桌台灯', group(tb, 0.38, 0.74, -0.28), { cat: 'top' });
  C(tl, 0.05, 0.06, 0.03, '#c9a06a', 0, 0, 0, 8); C(tl, 0.01, 0.01, 0.28, '#c9a06a', 0, 0.03, 0, 6);
  C(tl, 0.07, 0.12, 0.12, '#f3e3c2', 0, 0.28, 0, 10);
  lamps.push({ on: 'tea-lamp', pos: new THREE.Vector3(0.89, 1.0, 3.64), color: '#ffcf8a', power: 1.2 });
  // scroll
  const scw = hot('timeline', item('scroll', '时间卷轴', group(root, 0.02, 1.05, 3.92, Math.PI / 2), { cat: 'wall', wall: 'west' }));
  const sc = group(scw, 0, 0, 0, -Math.PI / 2); // drawn facing east
  const scrollTex = canvasTex(64, 160, (g, W, Hh) => {
    g.fillStyle = '#f3e7cc'; g.fillRect(0, 0, W, Hh);
    g.strokeStyle = '#9c6b3f'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, 14); g.lineTo(W / 2, Hh - 14); g.stroke();
    const cs = ['#5b8bd6', '#e0894a', '#c46b8f', '#5f9c4a', '#8a6bbf', '#d9534f'];
    for (let i = 0; i < 6; i++) { g.fillStyle = cs[i]; g.beginPath(); g.arc(W / 2, 24 + i * 22, 5, 0, 7); g.fill(); g.fillStyle = '#9c6b3f'; g.fillRect(W / 2 + 9, 21 + i * 22, 14 + (i * 7) % 12, 3); }
  });
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.8), new THREE.MeshStandardMaterial({ map: scrollTex, roughness: 0.9 }));
  paper.rotation.y = Math.PI / 2; paper.position.set(0.012, 0.42, 0); sc.add(paper);
  for (const y of [0.0, 0.84]) { const rod = C(sc, 0.018, 0.018, 0.44, '#5b4031', 0.02, 0, 0, 8); rod.rotation.x = Math.PI / 2; rod.position.y = y; }

  /* cat chair */
  item('cat-chair', '猫的椅子', group(root, 1.27, 0, 3.94, Math.PI), { kind: 'chair', style: 'wood' });

  /* wire shelf by the door */
  const wsh = item('wire-shelf', '门边铁架', group(root, 2.17, 0, 0.25));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(wsh, 0.01, 0.01, 1.02, '#f3f0e9', sx * 0.27, 0, sz * 0.23, 6);
  for (const y of [0.15, 0.5, 0.85, 1.0]) B(wsh, 0.56, 0.015, 0.48, '#f3f0e9', 0, y, 0, 0.004);
  for (let i = 0; i < 3; i++) B(wsh, 0.12, 0.1, 0.28, ['#2b2a2d', '#8a5a3b', '#efe6d2'][i], -0.17 + i * 0.17, 0.165, 0, 0.04);
  plant(wsh, 0.15, 1.015, 0, 1.1);
  C(wsh, 0.05, 0.06, 0.12, glass('#f5d58a', 0.6), -0.12, 1.015, 0, 10);

  /* white bed */
  item('bed-white', '白色的床', group(root, 2.98, 0, 0.98), { kind: 'bed', params: { w: 1.0, l: 1.9, h: 0.5, duvet: '#f4f2ee', throwColor: '#9aa0a6' } });

  /* bookcase (divider) */
  const bc = hot('books', item('bookcase', '书柜', group(root, 2.32, 0, 1.54, Math.PI / 2), { kind: 'bookcase' }));
  bc.userData.primary = true;
  // where things I put on a shelf stand (things-3d.js): shelf 1 is the top one; coordinates are inside the bookcase
  const slots = {};
  for (let i = 0; i < 5; i++) slots[`books/${5 - i}`] = { group: bc, y: 0.08 + i * 0.36, x0: 0.34, step: -0.125, z: 0.15, max: 6 };

  /* bins tower, floor lamp */
  const bins = hot('bins', item('bins', '收纳格', group(root, 2.16, 0, 2.19)));
  for (let i = 0; i < 5; i++) { B(bins, 0.4, 0.3, 0.46, '#f3f0e9', 0, i * 0.32, 0, 0.02); B(bins, 0.2, 0.04, 0.01, '#d6d0c4', 0, i * 0.32 + 0.2, 0.235, 0.004); }
  item('floor-lamp', '落地灯', group(root, 1.78, 0, 2.6), { kind: 'lamp' });
  lamps.push({ on: 'floor-lamp', pos: new THREE.Vector3(1.78, 1.5, 2.6), color: '#ffd49a', power: 1.6 });

  /* desk 2: monitor, notebook, lamp; calendar on the east wall */
  const d2 = item('desk-east', '深色书桌', group(root, 2.92, 0, 2.22), { kind: 'desk', params: { w: 1.1, d: 0.56, h: 0.76, top: '#7a5236', legs: '#5b3d29' } });
  const m2 = item('monitor', '显示器', group(d2, -0.05, 0.76, -0.16), { cat: 'top' });
  B(m2, 0.5, 0.08, 0.2, COL.black, 0, 0, 0, 0.01);
  monitor(m2, 0, 0, 0.6, 0.34).position.y = 0.08;
  const nb = hot('notebook', item('notebook', '笔记本', group(d2, -0.28, 0.76, 0.1, 0.25), { cat: 'top' }));
  const nbTex = canvasTex(128, 96, (g, W, Hh) => {
    g.fillStyle = '#fbf8ef'; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#c9d6e8'; for (let y = 12; y < Hh; y += 10) { g.beginPath(); g.moveTo(4, y); g.lineTo(W - 4, y); g.stroke(); }
    g.strokeStyle = '#d9b0a0'; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, Hh); g.stroke();
    g.strokeStyle = '#3d6e8f'; g.lineWidth = 2; g.beginPath(); g.arc(30, 46, 16, 0, 6); g.stroke(); g.beginPath(); g.moveTo(20, 70); g.quadraticCurveTo(40, 58, 52, 74); g.stroke();
    g.fillStyle = '#5b4031'; for (let y = 20; y < 80; y += 10) g.fillRect(72, y, 30 + (y % 3) * 8, 2);
  });
  B(nb, 0.3, 0.012, 0.22, '#8a6bbf', 0, 0, 0, 0.004);
  const page = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.21), new THREE.MeshStandardMaterial({ map: nbTex, roughness: 0.9 }));
  page.rotation.x = -Math.PI / 2; page.position.y = 0.0135; nb.add(page);
  const pen = B(nb, 0.008, 0.008, 0.14, '#d9534f', 0.1, 0.014, 0.02, 0); pen.rotation.y = 0.6;
  const dl = item('desk-lamp', '书桌台灯', group(d2, 0.4, 0.76, -0.12), { cat: 'top' });
  C(dl, 0.06, 0.07, 0.02, '#c9a24a', 0, 0, 0, 10); C(dl, 0.008, 0.008, 0.3, '#c9a24a', 0, 0.02, 0, 6); C(dl, 0.05, 0.1, 0.09, '#c9a24a', 0, 0.3, 0, 10);
  lamps.push({ on: 'desk-lamp', pos: new THREE.Vector3(3.32, 1.05, 2.1), color: '#ffcf8a', power: 1.0 });
  const dk = item('desk-bits', '水杯和小球', group(d2, 0.22, 0.76, 0.1), { cat: 'top' });
  C(dk, 0.035, 0.035, 0.16, '#5f9c4a', 0, 0, 0, 10);
  S(dk, 0.045, COL.yellow, 0.08, 0.045, 0.04, 1);
  item('stool', '圆凳', group(root, 2.82, 0, 2.8), { kind: 'chair', style: 'pouf' });
  const cal = hot('calendar', item('calendar', '墙上的日历', group(root, ROOM_W - 0.015, 0.98, 2.24, -Math.PI / 2), { cat: 'wall', wall: 'east' }));
  const now = new Date();
  const calTex = canvasTex(160, 180, (g, W, Hh) => {
    g.fillStyle = '#fffdf8'; g.fillRect(0, 0, W, Hh);
    g.fillStyle = '#d9534f'; g.fillRect(0, 0, W, 38);
    g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText(L(`${now.getMonth() + 1} 月`, now.toLocaleString('en', { month: 'long' })), W / 2, 27);
    const first = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    g.font = '12px sans-serif';
    for (let d = 1; d <= days; d++) {
      const i = d + first - 1, cx = 14 + (i % 7) * 22, cy = 58 + Math.floor(i / 7) * 22;
      if ((d * 7) % 5 === 1) { g.fillStyle = '#ffe1a8'; g.fillRect(cx - 9, cy - 12, 19, 17); }
      if (d === now.getDate()) { g.strokeStyle = '#d9534f'; g.lineWidth = 2; g.strokeRect(cx - 9, cy - 12, 19, 17); }
      g.fillStyle = '#3a3330'; g.fillText(d, cx, cy);
    }
  });
  B(cal, 0.36, 0.42, 0.012, '#fffdf8', 0, 0, 0, 0.004);
  const calFace = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.4), new THREE.MeshStandardMaterial({ map: calTex, roughness: 0.9 }));
  calFace.position.set(0, 0.21, 0.007); cal.add(calFace);
  C(cal, 0.008, 0.008, 0.02, COL.metal, 0, 0.43, 0.005, 6);

  /* guitar leaning on the east wall */
  const gt = hot('guitar', item('guitar', '吉他', group(root, 3.3, 0, 2.95, -Math.PI / 2)));
  const gtr = guitar(gt);
  gtr.userData.noBake = true;

  /* wardrobe rack */
  const rk = hot('wardrobe', item('wardrobe', '衣架', group(root, 2.88, 0, 3.36)));
  rack(rk, 1.18);

  /* kitchen */
  const fr = hot('kitchen', item('fridge', '冰箱', group(root, 1.43, 0, 4.72, -Math.PI / 2)));
  fridge(fr, count('kitchen'));
  const ce = item('sink', '水槽和吊柜', group(root, 1.47, 0, 5.54, -Math.PI / 2));
  counter(ce, 1.12, 0.5);
  B(ce, 0.42, 0.02, 0.36, '#c9ced3', 0.2, 0.9, 0, 0.01);
  C(ce, 0.012, 0.012, 0.22, COL.metal, 0.2, 0.9, -0.18, 6);
  B(ce, 1.12, 0.6, 0.32, COL.white, 0, 1.4, -0.09, 0.01);
  C(ce, 0.1, 0.11, 0.2, COL.black, -0.3, 0.9, 0.02, 12);
  plant(ce, -0.45, 0.9, -0.08, 0.9);
  const cw = item('stove', '灶台', group(root, 0.27, 0, 6.06, Math.PI / 2));
  counter(cw, 0.78, 0.5);
  B(cw, 0.32, 0.03, 0.34, '#1f1f22', 0.05, 0.9, 0, 0.01);
  const pan = C(cw, 0.12, 0.1, 0.05, '#3a3a3e', 0.05, 0.93, 0, 14);
  bowlOfNoodles(cw, -0.24, 0.9, -0.05);
  const mw = item('microwave', '微波炉架', group(root, 0.23, 0, 4.62, Math.PI / 2));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(mw, 0.01, 0.01, 1.22, COL.black, sx * 0.19, 0, sz * 0.2, 6);
  for (const y of [0.1, 0.55, 1.0]) B(mw, 0.4, 0.015, 0.42, '#3a3a3e', 0, y, 0, 0.004);
  B(mw, 0.36, 0.22, 0.3, '#f3f0e9', 0, 1.015, 0, 0.02); B(mw, 0.24, 0.16, 0.005, '#2b2a2d', -0.04, 1.045, 0.15, 0.004);
  B(mw, 0.22, 0.26, 0.24, '#2b2a2d', 0, 0.565, 0, 0.05);
  const cb = item('cat-bowls', '猫碗', group(root, 0.27, 0, 5.1));
  for (const sx of [-1, 1]) C(cb, 0.06, 0.05, 0.03, '#f3f0e9', sx * 0.07, 0, 0, 10);

  /* bathroom */
  const toilet = item('toilet', '马桶', group(root, 3.75, 0, 4.85, -Math.PI / 2));
  C(toilet, 0.17, 0.13, 0.4, '#fbfbf8', 0, 0, 0.05, 12); B(toilet, 0.38, 0.32, 0.17, '#fbfbf8', 0, 0.38, -0.22, 0.04);
  const sh = item('shower', '淋浴间', group(root, 3.62, 0, 6.0));
  B(sh, 0.82, 0.08, 0.86, '#f3f3f0', 0, 0, 0, 0.02);
  B(sh, 0.02, 1.9, 0.86, glass('#e6f3f7', 0.25), -0.4, 0.08, 0, 0);
  const vn = item('vanity', '洗手台', group(root, 2.6, 0, 6.2, Math.PI));
  B(vn, 0.72, 0.8, 0.44, '#e9e4da', 0, 0, 0, 0.02); C(vn, 0.17, 0.15, 0.06, '#fbfbf8', 0, 0.8, 0, 14);
  B(vn, 0.5, 0.6, 0.02, glass('#dfeef5', 0.6), 0, 1.15, 0.21, 0.01);

  /* front: step, doormat, and the visitors' notepad on a stand right by the door */
  const step = B(root, 1.2, 0.16, 0.5, '#9a8a78', 1.31, -0.3, -0.35, 0.02);
  const doormat = B(root, 0.8, 0.012, 0.42, '#b5562c', 1.31, -0.14, -0.35, 0.004);
  const frontPlant = plant(root, 0.45, -0.3, -0.4, 2.4, '#b9653f');
  const note = hot('notepad', group(root, 2.2, -0.3, -0.45));
  B(note, 0.06, 1.05, 0.06, COL.wood, 0, 0, 0, 0.01);
  B(note, 0.4, 0.03, 0.3, COL.woodLight, 0, 1.05, 0, 0.01).rotation.x = 0.35;
  const pad = group(note, 0, 1.1, 0.0); pad.rotation.x = 0.35;
  ['#FFE58A', '#FFB8B0', '#B8E3C9'].forEach((c, i) => { const s = B(pad, 0.11, 0.03 - i * 0.008, 0.11, c, -0.11 + i * 0.11, 0, 0, 0.004); s.rotation.y = (i - 1) * 0.2; });
  const penN = B(pad, 0.01, 0.01, 0.15, '#3d6e8f', 0.12, 0.03, 0.05, 0); penN.rotation.y = 0.8;
  // little sign: "留一张便签吧"
  const signTex = canvasTex(128, 48, (g, w, hh) => { g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, w, hh); g.fillStyle = '#5b4031'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText(L('留张便签吧 ✎', 'Leave a note ✎'), w / 2, 31); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.135), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.9 }));
  sign.position.set(0, 0.8, 0.035); sign.rotation.y = Math.PI; note.add(sign);
  B(note, 0.38, 0.15, 0.02, COL.wood, 0, 0.725, 0.02, 0.004);
  for (const [x, z, s, k] of [[-0.6, -3.4, 1.3, 11], [1.2, -4.2, 1.6, 12], [3.2, -3.6, 1.4, 13], [4.8, -2.6, 1.2, 14], [-2.2, -2.2, 1.1, 15], [2.2, -5.6, 1.8, 16]]) tree(wild, x, z, s, k);

  /* back: the redwood deck (photo) and a bigger vegetable garden right after it */
  const DECK = '#b4553a', DECK2 = '#a24a31';
  const yard = group(root), side = group(root); // yard: moves with the back wall; side: moves with the east wall
  yard.userData.noBake = side.userData.noBake = true;
  const deck = group(yard);
  // the garden's own pieces; measured inside the yard, so they step back together with it
  const DECK_Y = -0.02, onDeck = (x, z) => x > -0.15 && x < 4.3 && z < ROOM_L + 2.3;
  const garden = createRoom(yard, [], fixedPlan({ x0: -3, x1: 6.5, z0: ROOM_L + 0.2, z1: 14.5, h: 3 },
    { ground: (x, z) => (onDeck(x, z) ? DECK_Y : -0.3), put: [1.9, DECK_Y, ROOM_L + 1.2] }));
  const out = garden.add;
  const dz0 = ROOM_L + 0.12, dz1 = ROOM_L + 2.3, dx0 = -0.15, dx1 = 4.3;
  for (let x = dx0, i = 0; x < dx1 - 0.01; x += 0.14, i++) B(deck, 0.13, 0.04, dz1 - dz0, i % 2 ? DECK : DECK2, x + 0.065, -0.06, (dz0 + dz1) / 2, 0.006);
  B(deck, dx1 - dx0, 0.24, dz1 - dz0, '#6e3a28', (dx0 + dx1) / 2, -0.3, (dz0 + dz1) / 2, 0.01);
  const rail = (x0, z0, x1, z1, gap) => {
    const len = Math.hypot(x1 - x0, z1 - z0), rg = group(deck, x0, -0.02, z0, -Math.atan2(z1 - z0, x1 - x0));
    for (let u = 0; u <= len + 0.001; u += len / Math.max(1, Math.round(len / 0.9))) B(rg, 0.08, 0.95, 0.08, DECK2, u, 0, 0, 0.008);
    for (const y of [0.25, 0.45, 0.65, 0.85]) {
      if (gap) { B(rg, gap[0], 0.07, 0.04, DECK, gap[0] / 2, y, 0, 0.006); B(rg, len - gap[1], 0.07, 0.04, DECK, (gap[1] + len) / 2, y, 0, 0.006); }
      else B(rg, len, 0.07, 0.04, DECK, len / 2, y, 0, 0.006);
    }
  };
  rail(dx0, dz0, dx0, dz1);
  rail(dx1, dz0, dx1, dz1);
  rail(dx0, dz1, dx1, dz1, [1.6, 2.4]);
  B(deck, 0.8, 0.12, 0.34, DECK2, 2.15, -0.3, dz1 + 0.17, 0.01);
  plant(out('garden-plant-1', '露台盆栽 1', group(deck, 0.2, DECK_Y, dz1 - 0.3)), 0, 0, 0, 2.4, '#c97a55');
  plant(out('garden-plant-2', '露台盆栽 2', group(deck, 4.0, DECK_Y, dz0 + 0.3)), 0, 0, 0, 2.8, '#b9653f');
  const dc1 = out('garden-chair-1', '露台椅子 1', group(deck, 2.9, DECK_Y, ROOM_L + 1.1, -2.4)); woodChair(dc1);
  const dc2 = out('garden-chair-2', '露台椅子 2', group(deck, 3.75, DECK_Y, ROOM_L + 1.4, 2.2)); woodChair(dc2);
  const dt = out('garden-table', '露台圆桌', group(deck, 3.35, DECK_Y, ROOM_L + 1.0));
  C(dt, 0.28, 0.28, 0.03, DECK2, 0, 0.5, 0, 12); C(dt, 0.03, 0.05, 0.5, DECK2, 0, 0, 0, 6);
  C(dt, 0.04, 0.035, 0.08, '#f3f0e9', 0.08, 0.53, 0.05, 8);
  // string lights along the deck rail
  const bulbs = [];
  for (let i = 0; i <= 14; i++) {
    const x = dx0 + (i / 14) * (dx1 - dx0);
    const b = S(yard, 0.025, new THREE.MeshStandardMaterial({ color: '#ffe3a3', emissive: '#ffcf6b', emissiveIntensity: 0, flatShading: true }), x, 0.95 - Math.sin((i / 14) * Math.PI * 3) * 0.06 + 0.12, dz1, 0);
    b.userData.noBake = true;
    bulbs.push(b);
  }

  const plot = hot('garden', group(yard)); // all the beds together; each bed is a piece of its own
  plot.userData.holder = true;
  const gz = dz1 + 0.75;
  const plants = [];
  const beds = [[0.15, gz, 'lettuce'], [1.95, gz, 'tomato'], [3.75, gz, 'carrot'], [0.15, gz + 1.3, 'tomato'], [1.95, gz + 1.3, 'carrot'], [3.75, gz + 1.3, 'lettuce']];
  beds.forEach(([x, z, k], i) => {
    const bed = gardenBed(hot('garden', out('garden-bed-' + (i + 1), `菜畦 ${i + 1}`, group(plot, x, -0.3, z))), 1.5, 0.62, k, 3 + i);
    // all the plants of one bed become one mesh that grows as a whole
    const kids = bed.children.slice(2);
    const pg = group(bed, 0, 0.27, 0);
    pg.userData.noBake = true;
    for (const m of kids) { m.position.y -= 0.27; pg.add(m); }
    bakeStatic(pg);
    plants.push(pg);
  });
  // fence around the garden
  const fz0 = gz - 0.45, fz1 = gz + 1.85, fx0 = -0.85, fx1 = 4.75;
  const fence = (x0, z0, x1, z1, gap) => {
    const len = Math.hypot(x1 - x0, z1 - z0), fg = group(yard, x0, -0.3, z0, -Math.atan2(z1 - z0, x1 - x0));
    for (let u = 0; u <= len; u += 0.22) { if (gap && u > gap[0] && u < gap[1]) continue; B(fg, 0.06, 0.5, 0.03, '#efe6d2', u, 0, 0, 0.01); }
    B(fg, gap ? gap[0] : len, 0.04, 0.02, '#e2d6bf', (gap ? gap[0] : len) / 2, 0.3, 0.02, 0.004);
    if (gap) B(fg, len - gap[1], 0.04, 0.02, '#e2d6bf', (gap[1] + len) / 2, 0.3, 0.02, 0.004);
  };
  fence(fx0, fz0, fx0, fz1); fence(fx1, fz0, fx1, fz1); fence(fx0, fz1, fx1, fz1);
  fence(fx0, fz0, fx1, fz0, [2.75, 3.55]);
  // a lemon tree in the corner
  const lemon = out('garden-lemon', '柠檬树', tree(yard, 5.6, fz1 - 0.2, 1.0, 21));
  for (let i = 0; i < 7; i++) S(lemon, 0.05, '#f3d34a', Math.cos(i * 1.7) * 0.35, 1.0 + (i % 3) * 0.22, Math.sin(i * 1.7) * 0.35, 0);
  // the watering can: visitors can water the garden (see js/play.js)
  const can = out('garden-can', '浇水壶', group(yard, 1.1, -0.3, fz0 - 0.2));
  can.userData.play = 'water';
  C(can, 0.1, 0.11, 0.22, '#4fa3a5', 0, 0, 0, 10);
  const spout = C(can, 0.015, 0.022, 0.24, '#4fa3a5', 0.14, 0.1, 0, 6); spout.rotation.z = -0.9;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 5, 10, Math.PI), mat('#3f8f91')); handle.position.y = 0.22; can.add(handle);
  for (let i = 0; i < 4; i++) { const st = C(yard, 0.16, 0.17, 0.04, '#c8bfb2', 2.15 + (i % 2) * 0.12, -0.3, dz1 + 0.55 + i * 0.0, 8); st.scale.z = 0.8; }
  tree(wild, -1.6, 1.2, 1.3, 1); wildSide.push(group(side)); tree(wildSide[0], 5.3, 1.8, 1.1, 2); 
  [[-1.9, 7.4, 1.0, 3], [-1.8, 11.5, 1.3, 4], [3.0, 13.6, 1.5, 5]].forEach(([x, z, s, k], i) => out('garden-tree-' + (i + 1), `树 ${i + 1}`, tree(yard, x, z, s, k)));
  for (const [p, x, z, s] of [[wild, -0.9, 3.4, 0.35], [wildSide[0], 4.6, 3.6, 0.3], [wildSide[0], 4.9, -0.6, 0.3], [yard, -1.2, 9.6, 0.3]]) S(p, s, '#7fae6a', x, -0.3 + s * 0.6, z, 0).scale.y = 0.7;

  // garden growth: 0 → 1 makes the plants fuller (driven by visitors watering)
  function setGrowth(k) {
    for (const m of plants) m.scale.setScalar(0.75 + 0.5 * k);
  }
  setGrowth(0);

  /* travel map above the front door, and a little globe on desk 2 */
  const mapG = hot('map', item('map', '旅行地图', group(root, 1.32, 2.05, 0.012), { cat: 'wall', wall: 'north' }));
  mapG.userData.primary = true;
  const mapTex = canvasTex(192, 84, (g, w, hh) => {
    g.fillStyle = '#cfe6ee'; g.fillRect(0, 0, w, hh);
    g.fillStyle = '#a9c98f';
    for (const [x, y, rx, ry] of [[40, 30, 26, 16], [58, 58, 10, 16], [100, 28, 16, 12], [104, 54, 12, 16], [140, 32, 28, 14], [160, 64, 12, 8]]) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); }
    g.strokeStyle = '#d9534f'; g.lineWidth = 2; g.setLineDash([4, 3]);
    g.beginPath(); g.moveTo(22, 36); g.quadraticCurveTo(40, 14, 60, 30); g.quadraticCurveTo(70, 42, 52, 46); g.stroke();
    g.setLineDash([]);
    for (const [x, y] of [[22, 36], [60, 30], [52, 46], [140, 30]]) { g.fillStyle = '#d9534f'; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); }
  });
  B(mapG, 0.72, 0.32, 0.02, COL.wood, 0, 0, 0, 0.006);
  const mapFace = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.27), new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.9 }));
  mapFace.position.set(0, 0.16, 0.012); mapG.add(mapFace);
  const globe = hot('map', item('globe', '地球仪', group(d2, 0.47, 0.76, 0.16), { cat: 'top' }));
  C(globe, 0.04, 0.05, 0.015, '#c9a24a', 0, 0, 0, 8); C(globe, 0.006, 0.006, 0.05, '#c9a24a', 0, 0.015, 0, 5);
  S(globe, 0.06, '#5fa3c9', 0, 0.12, 0, 1); S(globe, 0.035, '#8cc56a', 0.03, 0.14, 0.03, 0).scale.set(1, 0.6, 0.8);

  if (own) furnish();
  if (!hasYard) { yard.visible = false; for (const [x, z, s, k] of [[-3.4, 7.2, 1.2, 3], [8.2, 3.2, 1.4, 5], [-2.2, 10.6, 1.5, 4]]) tree(wild, x, z, s, k); } // no garden (yet): grass and a few trees
  room.finish(); garden.finish();
  for (const g of [wild, ...wildSide]) { bakeStatic(g); g.userData.noBake = true; } // they can be hidden (surroundings.js)
  bakeStatic(yard); bakeStatic(side);
  if (!own) for (const k in slots) slots[k].group = room.items.get('bookcase').body; // stretched and moved with the bookcase

  /* windows list (for the night glow) */
  root.traverse((o) => { if (o.userData.window) windows.push(o); });

  shadows(root);
  for (const w of walls) { w.full.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); }

  /* spots for the little me: where she stands, which way she faces, her pose */
  const spots = {
    desk:    { pos: new THREE.Vector3(0.92, 0, 0.64), rotY: -Math.PI / 2, pose: 'sit' },
    bed:     { pos: new THREE.Vector3(0.5, 0.5, 2.75), rotY: 0, pose: 'sleep' },
    kitchen: { pos: new THREE.Vector3(0.9, 0, 5.85), rotY: -Math.PI / 2, pose: 'stand' },
    guitar:  { pos: new THREE.Vector3(2.82, 0, 2.8), rotY: Math.PI / 4, pose: 'guitar', hide: gtr },
    garden:  { pos: new THREE.Vector3(2.7, -0.3, gz + 0.65), rotY: Math.PI / 4, pose: 'stand' },
  };

  // A house of its owner's own: their pieces in, the cottage's pieces out, except the ones it keeps (each at its new place).
  function furnish() {
    // a piece of theirs may have the name of one of the cottage's (bookcase, rug): the cottage's steps aside under another name
    for (const { id } of own.items) if (room.items.has(id) && !own.keep?.[id]) { room.items.set(`cottage:${id}`, room.items.get(id)); room.items.delete(id); }
    const old = [...room.items.keys()], place = (g, p) => {
      (p.on && room.items.get(p.on)?.group || root).add(g);
      g.position.set(...at3(p.at)); g.rotation.set(0, Number(p.r) || 0, 0);
    };
    for (const it of own.items) {
      if (!it?.id || room.items.has(it.id)) continue;
      const g = item(String(it.id), String(it.name || '家具'), group(root), { cat: ['floor', 'wall', 'top'].includes(it.cat) ? it.cat : 'floor', wall: at0[it.wall] ? it.wall : null,
        ...(KINDS[it.kind] ? { kind: it.kind, style: it.style, params: it.params } : {}) });
      place(g, it);
      own.paint.parts(g, it.parts);
      if (it.hs) { g.userData.hotspot = it.hs; hotspots.unshift({ id: it.hs, group: g }); } // first, so what stands on it keeps its own
    }
    const kept = old.filter((id) => own.keep?.[id]);
    for (const id of kept) { // out of whatever it stood on, before that is taken away
      const it = room.items.get(id), p = own.keep[id];
      place(it.group, p);
      Object.assign(it, { cat: p.cat || (p.on ? 'top' : it.cat), wall: at0[p.wall] ? p.wall : null });
    }
    for (const id of old) if (!kept.includes(id)) { room.items.get(id).group.removeFromParent(); room.items.delete(id); }
    const here = (g) => { for (let n = g; n; n = n.parent) if (n === root) return true; return false; };
    hotspots.splice(0, hotspots.length, ...hotspots.filter((h) => here(h.group)));
    lamps.splice(0, lamps.length, ...(own.lamps || []).map((l) => ({ on: room.items.has(l.on) ? l.on : null, pos: new THREE.Vector3(...at3(l.at)), color: l.color, power: Number(l.power) || 1 })));
    step.visible = false; step.removeFromParent();
    front = [doormat, frontPlant, note];
    for (const g of front) { g.userData.noBake = true; bakeStatic(g); } // they move with the wall
    setFront(own.front);
  }
  function ground0(p) { const v = at3(p); if (!hasYard && Math.abs(v[1] + 0.02) < 0.01) v[1] = -0.28; return v; } // no deck to stand on
  function setFront(f = {}) {
    doormat.position.set(...ground0(f.mat)); frontPlant.position.set(...ground0(f.plant));
    note.position.set(...ground0(f.note)); note.rotation.y = Number(f.note?.[3]) || 0;
  }

  // pets.js; the list changes with the layout
  const cats = [], petsHome = group(root); petsHome.userData.noBake = true;
  let petsKey = '[]';
  function setPets(list) {
    const now = cleanPets(list ?? (own ? [] : COTTAGE)), key = JSON.stringify(now);
    if (key === petsKey) return;
    petsKey = key;
    petsHome.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); petsHome.clear();
    cats.splice(0, cats.length, ...now.map(buildPet));
    for (const c of cats) petsHome.add(c);
  }
  const catPlaces = own ? (own.cats || []).map((c) => ({ p: at3(c.p), sit: !!c.sit, on: room.items.has(c.on) ? c.on : null })) : [
    { p: [1.27, 0.5, 3.92], sit: true, on: 'cat-chair' }, { p: [0.3, 0, 0.75], sit: true }, { p: [0.6, 0.48, 2.9], sit: true, on: 'bed-grey' },
    { p: [1.45, 0, 2.2], sit: true }, { p: [1.4, 0, 1.0] }, { p: [1.0, 0, 5.2] }, { p: [3.0, 0.53, 1.5], sit: true, on: 'bed-white' }, { p: [1.6, 0, 3.4] },
  ];
  const catSpots = [];

  /* the little me, the cats and the lamp light follow the furniture they belong to */
  const follow = [];
  const at = (id, v, fn) => { const where = room.anchor(id, v.x, v.y, v.z); follow.push(() => fn(where())); };
  const me = (name, id, gone) => follow.push(room.seat(spots[name], id, gone));
  if (own) {
    for (const [name, m] of Object.entries(own.me || {})) {
      if (!spots[name] || name === 'garden') continue;
      const v = new THREE.Vector3(...at3(m.at));
      Object.assign(spots[name], { pos: v, rotY: Number(m.r) || 0, pose: m.pose || 'stand' });
      if (room.items.has(m.on)) me(name, m.on, { pose: m.gone?.pose || 'stand', pos: m.gone?.at && new THREE.Vector3(...at3(m.gone.at)) });
    }
    for (const k in slots) delete slots[k];
    for (const [k, s] of Object.entries(own.slots || {})) if (room.items.has(s.on)) slots[k] = { ...s, group: room.items.get(s.on).body };
  } else {
  me('desk', 'desk-chair', { pose: 'stand' });
  me('bed', 'bed-grey', { pose: 'sleep', pos: new THREE.Vector3(1.45, 0.03, 2.6) }); // no bed: she sleeps on the floor
  me('kitchen', 'stove', { pose: 'stand' });
  me('guitar', 'stool', { pose: 'stand' });
  }
  for (const l of lamps) if (l.on) at(l.on, l.pos.clone(), (w) => { l.off = !w; if (w) l.pos.copy(w.pos); });
  /* another size: the shell is built again, the yard and the trees step aside, and views and spots follow */
  const gardenCenter = new THREE.Vector3(2.0, -0.3, gz + 0.6), gardenSpot = spots.garden.pos.z, gardenZ = gardenCenter.z;
  let away = 0; // how far the back wall is from where it was built
  function resize(s) {
    buildShell(s);
    const to = plan.specs(s);
    for (const w of walls) if (!w.added) w.reshape(w === partWall ? to.part : to[w.id]);
    moveYard(s);
  }
  function moveYard(s) {
    const [w, l] = plan.extent(s);
    for (const g of front) { g.userData.z0 ??= g.position.z; if (g.userData.z0 > plan.extent(plan.original)[1]) g.position.z = g.userData.z0 + l - plan.extent(plan.original)[1]; } // in front of a door in the back wall
    away = l - ROOM_L;
    yard.position.z = away;
    side.position.x = Math.max(0, w - widest(ORIGINAL));
    gardenCenter.z = gardenZ + away; spots.garden.pos.z = gardenSpot + away;
  }
  if (own) moveYard(plan.original);
  const inHouse = (x, z, y = 0) => { const [dx, dz] = plan.shiftBox([x, x, z, z], plan.original, room.size); return new THREE.Vector3(x + dx, y, z + dz); };
  // A sticky note on a wall, on the floor or in the yard: the returned function says where it is after the house changed size.
  function noteAnchor(p, n) {
    const back = away, L = plan.extent(room.size)[1];
    return room.noteAnchor(p, n) || (() => ({ pos: new THREE.Vector3(p.x, p.y, p.z + (p.z > L && p.x > -3 && p.x < 6.5 ? away - back : 0)), normal: n.clone() }));
  }

  const catWhere = catPlaces.map((c) => (c.on ? room.anchor(c.on, ...c.p) : null));
  shadows(wild); bakeStatic(wild);
  const usualWild = [wild, ...wildSide], wilds = [...usualWild], space = own ? (hasYard ? 5 : 0) : 8, setAround = near ? () => {} : surroundings(root, ground, wilds, space);
  if (near) for (const g of [green, side, petsHome, doormat, frontPlant, note]) g.visible = false;
  // Other trees on the grass, and more space, when another scene stands next to this one.
  function setWild(other) {
    const shown = wilds[0].visible;
    for (const g of usualWild) g.visible = !other && shown;
    wilds.splice(0, wilds.length, ...(other ? [other] : usualWild));
    if (other) other.visible = shown;
    ground.scale.setScalar(other ? 1.5 : 1);
    setAround.room?.(other && inScene ? Math.max(space, Math.round(inScene.half - 3)) : space);
  }
  // Several rooms in one scene (joined.js): the land lies around all of them, and is the same from each. s: { x, z, r, half, kind } or null
  let inScene = null, kindWas = null;
  function setScene(s) { inScene = s; if (s && kindWas === null) kindWas = kindSaid; setAround.place?.(s); setAround(kindNow()); }
  const kindNow = () => (inScene?.kind && kindSaid === kindWas ? inScene.kind : kindSaid); let kindSaid = own?.around;
  let colours = own && JSON.stringify({ ...own.look });
  function setLayout(layout) {
    kindSaid = layout?.around || own?.around; if (!layout) kindWas = null; setAround(kindNow());
    const look = own && JSON.stringify({ ...own.look, ...layout?.look }); // the owner's other colours (adjust.js)
    if (own && look !== colours) { colours = look; setLook(JSON.parse(look)); }
    room.apply(layout); areas(laid = layout?.floors, room.size, holes);
    garden.apply(partOf(layout, 'garden'));
    for (const f of follow) f();
    setPets(layout?.pets);
    catSpots.length = 0;
    catPlaces.forEach((c, i) => {
      const w = catWhere[i] ? catWhere[i]() : { pos: inHouse(c.p[0], c.p[2], c.p[1]) };
      if (w) catSpots.push({ p: w.pos.toArray(), sit: c.sit, on: c.on });
    });
    if (!catSpots.length) catSpots.push({ p: inHouse(plan.put[0], plan.put[2]).toArray(), sit: true });
    if (holes.length) dryFeet();
  }
  setLayout(null);
  if (closed) {
    const away = group(root); away.visible = false; away.userData.noBake = true;
    for (const c of [...root.children]) if (![away, green, yard, side].includes(c) && !c.userData.around) away.add(c);
    lamps.length = 0;
  }

  function sink(d) { low = d; green.position.y = -d; setAround.low?.(d); for (const g of [doormat, frontPlant, note, ...front]) g.visible = false; }
  const inHole = (p) => holes.find((h) => p.x > h.x0 - 0.15 && p.x < h.x1 + 0.15 && p.z > h.z0 - 0.15 && p.z < h.z1 + 0.15);
  function dryFeet() { // nobody stands where the stairs come up: beside them, towards the middle of the room
    const [w, l] = plan.extent(room.size), move = (p) => { const h = inHole(p); if (h) { if (h.x1 - h.x0 < h.z1 - h.z0) p.x = (h.x0 + h.x1) / 2 < w / 2 ? h.x1 + 0.35 : h.x0 - 0.35; else p.z = (h.z0 + h.z1) / 2 < l / 2 ? h.z1 + 0.35 : h.z0 - 0.35; } return p; };
    for (const [k, s] of Object.entries(spots)) if (k !== 'garden') move(s.pos);
    for (const c of catSpots) c.p = move(new THREE.Vector3(...c.p)).toArray();
  }
  function setHoles(list) { holes = list; buildShell(room.size); areas(laid, room.size, holes); drawRails(rails, holes, room.size); dryFeet(); }
  const blocked = (a, b) => room.blocked(a, b) || holes.some((h) => { for (let k = 0; k <= 12; k++) if (inHole({ x: a[0] + ((b[0] - a[0]) * k) / 12, z: a[1] + ((b[1] - a[1]) * k) / 12 }) === h) return true; return false; });
  const setLook = (look) => { own.paint.setLook(look); buildShell(room.size); }; // colours, tried out in the setup

  return { own: !!own, setLook, setFront, hides: own?.hides?.length ? own.hides : null, root, room, garden, beam, setLayout, walls, hotspots, anim, lamps, windows, spots, slots, cats, catSpots, guitarMesh: gtr, setGrowth, bulbs, gardenCenter, noteAnchor, setWild, setScene, saidAround: () => kindSaid, around: () => setAround.kind?.() || 'grass', tree, blocked, sink, setHoles, get low() { return low; } };
}
