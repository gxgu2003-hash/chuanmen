// Small low-poly modelling kit shared by the room and the detail viewer.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MATS = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!MATS.has(key)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, flatShading: true, ...opts }), { roughness, metalness, flatShading } = m;
    if (Object.keys(opts).every((k) => ['roughness', 'metalness', 'flatShading'].includes(k))) m.userData.plain = [roughness, metalness, flatShading].join(); // differs from others only in its colour (bakeStatic)
    MATS.set(key, m);
  }
  return MATS.get(key);
}
export const glass = (color = '#cfe6f2', opacity = 0.28) =>
  mat(color, { transparent: true, opacity, roughness: 0.15, depthWrite: false });

const GEO = new Map();
function rbox(w, h, d, r) {
  r = Math.max(0, Math.min(r, Math.min(w, h, d) / 2 - 0.0005));
  const key = [w, h, d, r].map((v) => v.toFixed(4)).join(',');
  if (!GEO.has(key)) GEO.set(key, r > 0.0008 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d));
  return GEO.get(key);
}

// Box whose bottom sits at y. Returns the mesh.
export function B(parent, w, h, d, color, x = 0, y = 0, z = 0, r = 0.012) {
  const m = new THREE.Mesh(rbox(w, h, d, r), typeof color === 'string' ? mat(color) : color);
  m.position.set(x, y + h / 2, z);
  parent.add(m);
  return m;
}

// Cylinder whose bottom sits at y.
export function C(parent, rt, rb, h, color, x = 0, y = 0, z = 0, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof color === 'string' ? mat(color) : color);
  m.position.set(x, y + h / 2, z);
  parent.add(m);
  return m;
}

export function S(parent, r, color, x = 0, y = 0, z = 0, detail = 1) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), typeof color === 'string' ? mat(color) : color);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

export function group(parent, x = 0, y = 0, z = 0, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  if (parent) parent.add(g);
  return g;
}

export function canvasTex(w, h, paint, { repeat = null, nearest = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; }
  t.anisotropy = 4;
  return t;
}

// Deterministic random so the room looks the same on every visit.
export function rng(seed = 7) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Floors and walls: wooden boards, square tiles.
export const boardTex = (base, w = 128, boards = 6, rot = false) => canvasTex(w, w, (g, W, Hh) => {
  const r = rng(3);
  const bw = W / boards;
  for (let i = 0; i < boards; i++) {
    const c = new THREE.Color(base).offsetHSL(0, 0, (r() - 0.5) * 0.06);
    g.fillStyle = '#' + c.getHexString();
    if (rot) g.fillRect(0, i * bw, W, bw); else g.fillRect(i * bw, 0, bw, Hh);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    if (rot) g.fillRect(0, i * bw, W, 1.5); else g.fillRect(i * bw, 0, 1.5, Hh);
  }
}, { repeat: [1, 1] });

export const tileTex = (a, b) => canvasTex(64, 64, (g, W) => {
  g.fillStyle = a; g.fillRect(0, 0, W, W);
  g.fillStyle = b; g.fillRect(0, 0, W / 2, W / 2); g.fillRect(W / 2, W / 2, W / 2, W / 2);
  g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; g.strokeRect(0, 0, W, W);
}, { repeat: [1, 1] });

export function shadows(root) {
  root.traverse((o) => {
    if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; }
  });
}

// One material for all colours, the colour is written in the shape itself.
const PAINTED = new Map();
function painted(m) {
  const k = m.userData.plain; if (!PAINTED.has(k)) { const p = new THREE.MeshStandardMaterial({ roughness: m.roughness, metalness: m.metalness, flatShading: m.flatShading, vertexColors: true }); p.userData.painted = true; PAINTED.set(k, p); }
  return PAINTED.get(k);
}
// Performance: merge every static mesh under `root` into one mesh per material (far fewer draw calls); plain materials that differ only in their colour count as one.
// Skips anything that moves, changes, or can be clicked: meshes under a node whose userData has
// hotspot / play / cat / noBake / item, meshes with userData.screen or userData.window, and transparent ones.
export function bakeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();
  const victims = [];
  const skip = (o) => { for (let n = o; n && n !== root; n = n.parent) { const u = n.userData; if (u.hotspot || u.play || u.cat !== undefined || u.noBake || u.item) return true; } return false; };
  root.traverse((o) => {
    if (o === root || !o.isMesh || skip(o) || o.userData.screen || o.userData.window) return;
    let m = o.material;
    if (Array.isArray(m) || m.transparent || !o.visible) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(m.userData.painted ? ['color'] : [])].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (m.userData.plain && !o.userData.ownMat) { const { r, g: gr, b } = m.color, n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([r, gr, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); m = painted(m); }
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m).push(g);
    victims.push(o);
  });
  if (victims.length < 2) return { removed: 0, added: 0 }; // nothing worth merging
  for (const o of victims) o.parent.remove(o);
  for (const [m, list] of groups) {
    const merged = mergeGeometries(list, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, m);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.baked = true;
    root.add(mesh);
  }
  return { removed: victims.length, added: groups.size };
}
