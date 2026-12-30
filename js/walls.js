// Walls with doors and windows cut into them. Each wall can be rebuilt with other openings (room-editor.js).
import * as THREE from 'three';
import { B, C, group, mat, glass, shadows, bakeStatic } from './kit.js';

export const T = 0.1;    // wall thickness
export const H = 2.04;   // wall plate height
const WHITE = '#f3f0e9', OFFWHITE = '#e8e2d6', METAL = '#9aa1a8', DARK = '#6e4c36', WOOD = '#9a6a44', CURTAIN = '#efe6d2';

// [id, name] of every look a window or a door can have; the first one is the original.
export const WINDOW_STYLES = [['two', '两扇窗'], ['grid', '格子窗'], ['round', '圆窗'], ['tall', '落地窗'], ['arch', '拱窗']];
export const DOOR_STYLES = [['glass', '玻璃门'], ['wood', '木门'], ['half', '半玻璃门'], ['arch', '拱门'], ['open', '空门洞']];

// What a side of an own room can be. Everything but a wall is for outdoors: low enough to look over, without windows.
export const SIDE_STYLES = [['wall', '墙'], ['fence', '木栅栏'], ['rail', '栏杆'], ['low', '矮墙'], ['none', '敞开']];
export const isSide = (s) => SIDE_STYLES.some(([id]) => id === s);

/* ---------------- outlines ---------------- */
const isDoor = (o) => o.kind === 'door' || o.sill <= 0.001;
const archRise = (o) => Math.min((o.u1 - o.u0) / 2, 0.4);

// The outline of an opening, grown by `e` on every side (doors do not grow downwards).
function outline(o, e = 0, P = THREE.Path) {
  const p = new P();
  const u0 = o.u0 - e, u1 = o.u1 + e, y1 = o.head + e, cx = (o.u0 + o.u1) / 2;
  const y0 = isDoor(o) ? 0 : o.sill - e;
  if (o.style === 'round' && !isDoor(o)) { p.absellipse(cx, (o.sill + o.head) / 2, (u1 - u0) / 2, (y1 - y0) / 2, 0, Math.PI * 2, false, 0); return p; }
  if (o.style === 'arch') {
    const r = archRise(o) + e;
    p.moveTo(u0, y0); p.lineTo(u1, y0); p.lineTo(u1, y1 - r);
    p.absellipse(cx, y1 - r, (u1 - u0) / 2, r, 0, Math.PI, false, 0);
    p.lineTo(u0, y0);
    return p;
  }
  p.moveTo(u0, y0); p.lineTo(u1, y0); p.lineTo(u1, y1); p.lineTo(u0, y1); p.lineTo(u0, y0);
  return p;
}
function extrude(shape, depth, material) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 20 });
  g.translate(0, 0, -depth / 2);
  return new THREE.Mesh(g, material);
}

function wallMesh(len, topAt, openings, material) {
  const doors = openings.filter(isDoor).sort((a, b) => a.u0 - b.u0);
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  for (const d of doors) {
    s.lineTo(d.u0, 0);
    if (d.style === 'arch') {
      const r = archRise(d), cx = (d.u0 + d.u1) / 2, rx = (d.u1 - d.u0) / 2;
      for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 - i / 14); s.lineTo(cx + Math.cos(a) * rx, d.head - r + Math.sin(a) * r); }
    } else { s.lineTo(d.u0, d.head); s.lineTo(d.u1, d.head); }
    s.lineTo(d.u1, 0);
  }
  s.lineTo(len, 0);
  const steps = 16;
  for (let i = steps; i >= 0; i--) { const u = (len * i) / steps; s.lineTo(u, topAt(u)); }
  s.lineTo(0, 0);
  for (const w of openings) if (!isDoor(w)) s.holes.push(outline(w));
  return extrude(s, T, material);
}

function stubMesh(len, h, openings, material) {
  const doors = openings.filter(isDoor).sort((a, b) => a.u0 - b.u0);
  const g = new THREE.Group();
  let u = 0;
  for (const d of [...doors, { u0: len, u1: len }]) {
    if (d.u0 - u > 0.01) B(g, d.u0 - u, h, T + 0.002, material, (u + d.u0) / 2, 0, 0, 0.004);
    u = d.u1;
  }
  return g;
}

// One stretch of a fence, a railing or a low wall, from u0 to u1. gate: the same, as something one walks through.
function barrier(p, style, u0, u1, material, gate = false) {
  const len = u1 - u0, at = (u0 + u1) / 2;
  if (len < 0.03) return;
  if (style === 'low' && !gate) { B(p, len, 0.6, T + 0.02, material, at, 0, 0, 0.004); B(p, len, 0.05, T + 0.08, OFFWHITE, at, 0.6, 0, 0.008); return; }
  const wood = style !== 'rail', main = wood ? '#b98a5e' : '#565c63', dark = wood ? '#a3764d' : '#4a5057', n = Math.max(1, Math.round(len / 1.2)), t = wood ? 0.07 : 0.035;
  for (let i = 0; i <= n; i++) B(p, t, gate ? 0.9 : 1.02, t, dark, u0 + t / 2 + ((len - t) * i) / n, 0, 0, 0);
  if (wood) {
    for (const y of [0.22, 0.7]) B(p, len, 0.06, 0.03, dark, at, y, 0.03, 0);
    const k = Math.max(1, Math.floor(len / 0.14));
    for (let i = 0; i < k; i++) B(p, 0.09, gate ? 0.82 : 0.92, 0.022, main, u0 + (len * (i + 0.5)) / k, 0.05, 0, 0);
  } else {
    B(p, len, 0.045, 0.06, main, at, gate ? 0.86 : 0.98, 0, 0); B(p, len, 0.03, 0.03, main, at, 0.09, 0, 0);
    const k = Math.max(1, Math.floor(len / 0.115));
    for (let i = 1; i < k; i++) B(p, 0.016, gate ? 0.78 : 0.9, 0.016, main, u0 + (len * i) / k, 0.1, 0, 0);
  }
}

/* ---------------- what sits in an opening ---------------- */
function frameOf(p, o, color) {
  const w = o.u1 - o.u0, h = o.head - o.sill, cx = (o.u0 + o.u1) / 2;
  if (o.style === 'round' || o.style === 'arch') {
    const s = outline(o, 0.045, THREE.Shape);
    s.holes.push(outline(o, isDoor(o) ? 0 : -0.005));
    p.add(extrude(s, T + 0.03, mat(color)));
    return;
  }
  B(p, w + 0.06, 0.04, T + 0.03, color, cx, o.head, 0, 0.006);
  if (o.sill > 0) B(p, w + 0.06, 0.04, T + 0.06, color, cx, o.sill - 0.04, 0, 0.006);
  B(p, 0.04, h, T + 0.03, color, o.u0 - 0.02, o.sill, 0, 0.006);
  B(p, 0.04, h, T + 0.03, color, o.u1 + 0.02, o.sill, 0, 0.006);
}

const pane = (m) => { m.userData.window = true; return m; };

function windowIn(p, o, color) {
  const w = o.u1 - o.u0, h = o.head - o.sill, cx = (o.u0 + o.u1) / 2, cy = o.sill + h / 2;
  if (o.style === 'round' || o.style === 'arch') {
    p.add(pane(extrude(outline(o, 0, THREE.Shape), 0.012, glass())));
    B(p, 0.022, h, 0.03, color, cx, o.sill, 0, 0.004);
    B(p, w, 0.022, 0.03, color, cx, cy - 0.011, 0, 0.004);
    return;
  }
  pane(B(p, w, h, 0.012, glass(), cx, o.sill, 0, 0));
  if (o.style === 'grid') {
    const nx = Math.max(2, Math.round(w / 0.28)), ny = Math.max(2, Math.round(h / 0.32));
    for (let i = 1; i < nx; i++) B(p, 0.018, h, 0.03, color, o.u0 + (w * i) / nx, o.sill, 0, 0.003);
    for (let i = 1; i < ny; i++) B(p, w, 0.018, 0.03, color, cx, o.sill + (h * i) / ny - 0.009, 0, 0.003);
  } else if (o.style === 'tall') {
    const n = Math.max(2, Math.round(w / 0.6));
    for (let i = 1; i < n; i++) B(p, 0.04, h, 0.04, color, o.u0 + (w * i) / n, o.sill, 0, 0.004);
    B(p, w, 0.06, 0.04, color, cx, o.sill, 0, 0.004);
  } else B(p, 0.025, h, 0.03, color, cx, o.sill, 0, 0.004);
}

function doorIn(p, o) {
  const w = o.u1 - o.u0, h = o.head, cx = (o.u0 + o.u1) / 2;
  if (o.style === 'open') return;
  const knob = () => { C(p, 0.015, 0.015, 0.1, METAL, o.u1 - 0.1, 1.0, 0.04, 6).rotation.x = Math.PI / 2; };
  if (o.style === 'arch') {
    p.add(extrude(outline(o, 0, THREE.Shape), 0.04, mat(WOOD)));
    for (let i = 1; i < 5; i++) B(p, 0.008, h - archRise(o), 0.046, '#6b4a33', o.u0 + (w * i) / 5, 0, 0, 0);
    for (const y of [0.35, 1.25]) B(p, w - 0.06, 0.04, 0.05, '#4a3326', cx, y, 0, 0.004);
    return knob();
  }
  if (o.style === 'wood' || o.style === 'half') {
    const solid = o.style === 'half' ? h * 0.5 : h;
    B(p, w, solid, 0.04, WOOD, cx, 0, 0, 0.004);
    const rows = o.style === 'half' ? 1 : 2;
    for (let r = 0; r < rows; r++) for (const sx of [-1, 1]) B(p, w / 2 - 0.12, solid / rows - 0.18, 0.052, '#85583a', cx + sx * (w / 4 - 0.01), 0.1 + (r * solid) / rows, 0, 0.006);
    if (o.style === 'half') {
      B(p, w, 0.07, 0.04, WOOD, cx, h - 0.07, 0, 0.004);
      for (const x of [o.u0 + 0.035, o.u1 - 0.035]) B(p, 0.07, h - solid, 0.04, WOOD, x, solid, 0, 0.004);
      pane(B(p, w - 0.12, h - solid - 0.07, 0.012, glass(), cx, solid, 0, 0));
      B(p, 0.02, h - solid - 0.07, 0.03, WOOD, cx, solid, 0, 0.003);
    }
    return knob();
  }
  B(p, w, 0.08, 0.04, WHITE, cx, 0, 0, 0.004);
  B(p, w, 0.06, 0.04, WHITE, cx, h - 0.06, 0, 0.004);
  B(p, 0.06, h, 0.04, WHITE, o.u0 + 0.03, 0, 0, 0.004);
  B(p, 0.06, h, 0.04, WHITE, o.u1 - 0.03, 0, 0, 0.004);
  pane(B(p, w - 0.1, h - 0.14, 0.012, glass(), cx, 0.08, 0, 0));
  knob();
}

function curtains(p, o, side) {
  const z = side * (T / 2 + 0.06);
  for (const u of [o.u0 + 0.06, o.u1 - 0.06]) for (let k = 0; k < 3; k++) B(p, 0.06, o.head - o.sill, 0.06, CURTAIN, u + (k - 1) * 0.045, o.sill, z, 0.03);
  B(p, o.u1 - o.u0 + 0.2, 0.03, 0.03, METAL, (o.u0 + o.u1) / 2, o.head + 0.03, z, 0.006);
}

/* ---------------- a wall ---------------- */
// A wall from a [x, z] to b [x, z]. top(u) gives its height along the way.
// openings: [{ id, u0, u1, sill, head, kind: 'window' | 'door', style, curtain, glass, hot }], u measured from the start.
// `hot` is a group (a clickable thing) that holds the door leaf, so it stays the same when the wall is rebuilt.
// Walls between the camera and the room are cut low.
export function cutWalls(walls, camera) {
  for (const w of walls) {
    if (w.added) { // a wall of the owner's own in the middle of the room: low while it stands between the camera and most of the room
      const x = camera.position.x - w.heart[0], z = camera.position.z - w.heart[1], d = Math.hypot(x, z) || 1;
      const low = !w.keep && !w.half && Math.abs(x * w.n.x + z * w.n.z) / d > 0.35 && ((w.mid.x - w.heart[0]) * x + (w.mid.z - w.heart[1]) * z) / d > 0.15;
      w.full.visible = !low; w.stub.visible = low; continue;
    }
    if (w.style && w.style !== 'wall') { w.full.visible = true; w.stub.visible = false; continue; } // one looks over it
    const cut = w.interior || camera.position.clone().sub(w.mid).dot(w.n) > 0;
    w.full.visible = !cut; w.stub.visible = cut;
  }
}

export function addWall(parent, walls, spec) {
  const { id, cut = 0.22, interior = false, frame, doorFrame, at = [0, 0] } = spec; // at: where the room itself stands
  let len, top, side;
  const g = group(parent);
  g.userData.noBake = true;
  const wallMat = interior ? mat(DARK) : spec.material;
  const w = { id, group: g, mid: new THREE.Vector3(), n: new THREE.Vector3(), interior, added: !!spec.added, material: wallMat, heart: [0, 0], style: isSide(spec.style) ? spec.style : 'wall', openings: [], full: null, stub: null };
  // Where the wall stands: from a [x, z] to b, the room on the side of `center`.
  function place({ a, b, top: t = () => H, center }) {
    const dx = b[0] - a[0], dz = b[1] - a[1], real = Math.hypot(dx, dz);
    len = Math.max(real, 0.01); top = t;
    g.position.set(a[0], 0, a[1]); g.rotation.y = -Math.atan2(dz, dx);
    g.visible = real > 0.02; // two walls in one line: nothing between them
    w.mid.set((a[0] + b[0]) / 2, 1, (a[1] + b[1]) / 2);
    w.n.set(-dz, 0, dx).normalize(); // local +z of the wall
    side = -1;                       // which local z side is the room
    if (w.n.dot(w.mid.clone().sub(new THREE.Vector3(center[0], 1, center[1]))) < 0) { w.n.negate(); side = 1; }
    w.mid.x += at[0]; w.mid.z += at[1]; w.heart = [center[0] + at[0], center[1] + at[1]];
    Object.assign(w, { a, dir: real ? [dx / real, dz / real] : [1, 0], len, top, side });
  }
  place(spec);
  function build(openings) {
    w.openings = openings;
    if (w.style !== 'wall') {
      w.full = group(g); w.stub = group(g);
      if (w.style === 'none') return;
      const doors = openings.filter(isDoor).sort((a, b) => a.u0 - b.u0);
      let u = 0;
      for (const d of [...doors, { u0: len, u1: len }]) { barrier(w.full, w.style, u, d.u0, wallMat); u = d.u1; }
      for (const d of doors) if (d.style !== 'open' && d.glass !== false) { const leaf = d.hot || group(); w.full.add(leaf); barrier(leaf, w.style, d.u0, d.u1, wallMat, true); }
      return;
    }
    w.full = wallMesh(len, top, openings, wallMat);
    w.stub = stubMesh(len, cut, openings, wallMat);
    g.add(w.full, w.stub);
    for (const o of openings) {
      frameOf(group(w.full), o, (o.kind === 'door' && doorFrame) || frame || (o.kind === 'door' ? WHITE : OFFWHITE));
      if (o.kind === 'door') {
        if (o.glass === false) continue;
        const leaf = o.hot || group();
        w.full.add(leaf);
        doorIn(leaf, o);
      } else {
        windowIn(w.full, o, frame || OFFWHITE);
        if (o.curtain) curtains(w.full, o, side);
      }
    }
  }
  // Rebuild with other openings (the first build is finished by main.js together with the rest of the house).
  w.setOpenings = (openings) => {
    for (const o of w.openings) if (o.hot) { o.hot.clear(); o.hot.removeFromParent(); }
    for (const part of [w.full, w.stub]) { part.traverse((o) => { if (o.userData.baked) o.geometry.dispose(); }); g.remove(part); }
    build(openings);
    shadows(g);
    bakeStatic(w.full); bakeStatic(w.stub);
    for (const o of openings) if (o.hot) { bakeStatic(o.hot); o.hot.traverse((m) => { if (m.isMesh) m.userData.hs = o.hot.userData.hotspot; }); }
  };
  // Stand somewhere else or be longer, shorter, higher. The wall is built again by the next setOpenings.
  w.reshape = (next) => { place(next); w.stale = true; };
  w.remove = () => { g.traverse((o) => { if (o.isMesh && (o.userData.baked || o.geometry.type === 'ExtrudeGeometry')) o.geometry.dispose(); }); g.removeFromParent(); };
  build(spec.openings || []);
  walls.push(w);
  return g;
}
