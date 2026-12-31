// Several floors in one room: areas with a floor of their own, laid over the one the room came with (编辑房间 → 房间 → 地板).
// layout.floors = [{ id, x0, x1, z0, z1, kind, color }], measured inside the room; the later one lies on top. all: true: the whole room.
// Rooms without such a list look as they always did.
import * as THREE from 'three';
import { boardTex, tileTex, canvasTex, group } from './kit.js';
import { around } from './floors.js';

export const MAX_AREAS = 12, SMALLEST = 0.2;
export const FLOORS = [
  ['boards', '木地板', ['#b98a5e', '#d9b98c', '#8a5f41', '#5b4334', '#cfc6b6']], ['herring', '人字拼', ['#c69a6b', '#9a6f4b', '#6b4d3a']],
  ['tiles', '瓷砖', ['#f1ede4', '#c8d3cf', '#cf8f6a', '#4d5259']], ['carpet', '地毯', ['#d8cbb4', '#8f9f8a', '#7f93ab', '#c98f86']], ['plain', '水磨石', ['#e4dfd5', '#b9b7b2', '#8a8f91']]];
const KINDS = FLOORS.map((f) => f[0]), r3 = (v) => Math.round(v * 1000) / 1000, hex = (c) => /^#[0-9a-f]{6}$/i.test(c);

export function cleanAreas(list, b) { // whatever was saved, only what can be drawn
  return (Array.isArray(list) ? list : []).filter((a) => a && hex(a.color) && KINDS.includes(a.kind)).slice(0, MAX_AREAS + 1).map((a) => {
    const n = (k, d) => (a.all || !Number.isFinite(a[k]) ? d : a[k]), look = { id: String(a.id), kind: a.kind, color: a.color.toLowerCase() };
    if (a.all) return { ...look, all: true, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 };
    return { ...look, x0: r3(Math.max(b.x0, n('x0', 0))), x1: r3(Math.min(b.x1, n('x1', 0))), z0: r3(Math.max(b.z0, n('z0', 0))), z1: r3(Math.min(b.z1, n('z1', 0))) };
  }).filter((a) => a.x1 - a.x0 > 0.05 && a.z1 - a.z0 > 0.05);
}
// The room gets another size: every edge goes with the wall it lies at. shift(x, z) → [dx, dz]
export const moveAreas = (list, shift) => (list || []).map((a) => { if (a.all) return a; const [p, q] = [shift(a.x0, a.z0), shift(a.x1, a.z1)]; return { ...a, x0: r3(a.x0 + p[0]), z0: r3(a.z0 + p[1]), x1: r3(a.x1 + q[0]), z1: r3(a.z1 + q[1]) }; });

const mats = new Map(), tone = (c, l) => '#' + new THREE.Color(c).offsetHSL(0, 0, l).getHexString();
const speckled = (c, dots, size) => canvasTex(128, 128, (g, W) => {
  g.fillStyle = c; g.fillRect(0, 0, W, W); let s = 11; const r = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  for (let i = 0; i < dots; i++) { g.fillStyle = tone(c, (r() - 0.5) * 0.16); g.fillRect(r() * W, r() * W, size * (0.5 + r()), size * (0.5 + r())); }
}, { repeat: [1, 1] });
const herring = (c) => canvasTex(128, 128, (g, W) => {
  const n = 4, u = W / n / 2, L = u * 4; g.fillStyle = c; g.fillRect(0, 0, W, W); g.lineWidth = 1.5; g.strokeStyle = 'rgba(0,0,0,.22)';
  for (let j = -6; j < 14; j++) for (let i = -3; i < 5; i++) { // boards twice as long as two are wide, turned in steps
    const x = i * L + j * u, y = j * u; let k = ((i * 3 + j * 5) % 7 + 7) % 7;
    g.fillStyle = tone(c, (k - 3) * 0.012); g.fillRect(x, y, u * 2, u); g.strokeRect(x, y, u * 2, u);
    k = (k + 3) % 7; g.fillStyle = tone(c, (k - 3) * 0.012 - 0.03); g.fillRect(x + u * 2, y, u, u * 2); g.strokeRect(x + u * 2, y, u, u * 2);
  }
}, { repeat: [1, 1] });
// [material, metres one picture covers]
export function groundOf(kind, color) {
  const id = kind + color;
  if (!mats.has(id)) {
    const map = kind === 'tiles' ? tileTex(color, tone(color, -0.05)) : kind === 'carpet' ? speckled(color, 900, 2.5) : kind === 'plain' ? speckled(color, 150, 7) : kind === 'herring' ? herring(color) : boardTex(color, 128, 8, false);
    mats.set(id, [new THREE.MeshStandardMaterial({ map, roughness: { tiles: 0.65, carpet: 1, plain: 0.6 }[kind] ?? 0.85 }), { tiles: 0.6, carpet: 0.8, plain: 1.2, herring: 0.9 }[kind] ?? 1.1]);
  }
  return mats.get(id);
}

// Draws them in a room. draw(list, size, holes): holes, where stairs come up from below.
export function createAreas(root, plan) {
  const g = group(root); g.userData.noBake = true;
  let drawn = '';
  return function draw(list, size, holes = []) {
    const all = plan.fixed ? [] : cleanAreas(list, plan.bounds(size)), key = JSON.stringify([all, size, holes]);
    if (key === drawn) return; drawn = key;
    for (const m of g.children) m.geometry.dispose(); g.clear();
    const rooms = all.length ? plan.flat(size).rooms.map(({ shape }) => { const x = shape.map((p) => p[0]), z = shape.map((p) => p[1]); return [Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)]; }) : [];
    all.forEach((a, i) => {
      const [mat, unit] = groundOf(a.kind, a.color), over = [...all.slice(i + 1), ...holes];
      for (const [X0, X1, Z0, Z1] of rooms) {
        const r = [Math.max(a.x0, X0), Math.min(a.x1, X1), Math.max(a.z0, Z0), Math.min(a.z1, Z1)]; if (r[1] - r[0] < 0.005 || r[3] - r[2] < 0.005) continue;
        for (const [x0, x1, z0, z1] of around(r, over)) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat), uv = m.geometry.attributes.uv;
          for (let k = 0; k < uv.count; k++) uv.setXY(k, (x0 + uv.getX(k) * (x1 - x0)) / unit, -(z1 - uv.getY(k) * (z1 - z0)) / unit);
          m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.005, (z0 + z1) / 2); m.receiveShadow = true; g.add(m);
        }
      }
    });
  };
}
