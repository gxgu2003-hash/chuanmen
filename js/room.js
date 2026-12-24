// The shell of a place: floor, four walls (or a fence outside), and where hanging things go.
import * as THREE from 'three';
import { B, group, mat, shadows } from './kit.js';

export const num = (v, a, b, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d);
const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : d);
export const dims = (p) => ({ w: num(p.w, 2, 14, 5), d: num(p.d, 2, 14, 4), h: num(p.h, 1, 5, 2.5) });

// wall i: 0 north (back), 1 east, 2 south (front), 3 west
export const OUT = [new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)];
export const WALL_ROT = [0, -Math.PI / 2, Math.PI, Math.PI / 2];

export function buildRoom(place) {
  const { w, d, h } = dims(place), root = new THREE.Group(), T = 0.1;
  const floorC = hex(place.floor, '#c9a27a'), wallC = hex(place.wall, '#efe3cf');
  const floor = B(root, w + 2 * T, 0.12, d + 2 * T, floorC, 0, -0.12, 0, 0);
  const walls = [];
  if (place.outdoor) {
    const n = Math.round(w / 0.5), m = Math.round(d / 0.5);
    for (let i = 0; i <= n; i++) B(root, 0.07, 0.5, 0.04, wallC, -w / 2 + (i * w) / n, 0, -d / 2);
    for (let i = 1; i <= m; i++) for (const x of [-1, 1]) B(root, 0.04, 0.5, 0.07, wallC, (x * w) / 2, 0, -d / 2 + (i * d) / m);
    B(root, w, 0.05, 0.02, wallC, 0, 0.32, -d / 2); for (const x of [-1, 1]) B(root, 0.02, 0.05, d, wallC, (x * w) / 2, 0.32, 0);
  } else {
    const dark = new THREE.Color(floorC).multiplyScalar(0.9), line = mat('#' + dark.getHexString());
    for (let x = -w / 2 + 0.5; x < w / 2 - 0.1; x += 0.5) B(root, 0.012, 0.004, d, line, x, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const side = i % 2, len = side ? d : w + 2 * T;
      const g = group(root, OUT[i].x * (w / 2 + T / 2), 0, OUT[i].z * (d / 2 + T / 2), WALL_ROT[i]);
      const full = B(g, len, h, T, wallC, 0, 0, 0, 0); B(g, len, 0.08, 0.02, '#f6f1e7', 0, 0, T / 2, 0);
      const stub = B(root, side ? T : len, 0.1, side ? len : T, wallC, g.position.x, 0, g.position.z, 0);
      full.userData.wallIndex = i;
      walls.push({ i, full: g, stub, mesh: full });
    }
  }
  shadows(root);
  return { root, floor, walls };
}

// Put a hanging thing back on its wall (after dragging it, or after the room changed size).
export function snapToWall(item, place, def) {
  const { w, d, h } = dims(place), i = item.wall | 0, [iw, ih] = def.size.map((v) => v * num(item.s, 0.3, 4, 1));
  const half = Math.max(0, (i % 2 ? d : w) / 2 - iw / 2), clamp = (v) => Math.min(half, Math.max(-half, v || 0));
  if (i % 2) { item.x = (OUT[i].x * w) / 2; item.z = clamp(item.z); } else { item.z = (OUT[i].z * d) / 2; item.x = clamp(item.x); }
  item.y = def.y === 0 ? 0 : Math.min(Math.max(0, h - ih), Math.max(0, item.y ?? def.y));
  item.rot = WALL_ROT[i];
}
