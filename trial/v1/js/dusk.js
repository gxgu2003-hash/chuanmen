// The mood of the whole site: a storybook dusk. Sky and light over the day, haze, fireflies and the moon, and the way in: the house
// stands there closed, its mossy roof lifts off, and one looks inside. main.js uses it.
import * as THREE from 'three';
import { mat, rng } from './kit.js';

// hour: top of the sky, horizon (also the haze), light from above, light from the ground and how strong, sun or moon and how strong, how much night
const DAY = [
  [0, '#1b1838', '#3d3158', '#9a8fd6', '#39384a', 1.15, '#aaa2ff', 0.8, 1], [5, '#1f1b3e', '#4a3862', '#9a8fd6', '#39384a', 1.15, '#aaa2ff', 0.8, 1],
  [6.6, '#7d6596', '#eba38a', '#dcb2c8', '#57583a', 1.6, '#ffb184', 2.2, 0.4], [8.8, '#a9c6d8', '#f4dcbf', '#fff0dc', '#7e7c50', 1.75, '#ffe2b4', 2.6, 0],
  [14, '#a4c5d8', '#f6e0c2', '#fff0dc', '#7e7c50', 1.8, '#ffe0ae', 2.7, 0], [16.4, '#b79ab4', '#f5c096', '#ffe0c6', '#6c6a42', 1.75, '#ffc88e', 3, 0.05],
  [18.2, '#4c3f70', '#d08876', '#cfa8c9', '#4f5c36', 1.95, '#ffae78', 3.1, 0.5], [19.8, '#2f2a52', '#875873', '#b394c4', '#454d3a', 1.55, '#ee9d8c', 1.9, 0.85],
  [21.2, '#1b1838', '#3d3158', '#9a8fd6', '#39384a', 1.15, '#aaa2ff', 0.8, 1], [24, '#1b1838', '#3d3158', '#9a8fd6', '#39384a', 1.15, '#aaa2ff', 0.8, 1],
];
const mix = (a, b, k) => (typeof a === 'string' ? new THREE.Color(a).lerp(new THREE.Color(b), k) : a + (b - a) * k);
export function lightAt(h) {
  const i = Math.max(0, DAY.findIndex((d, j) => h >= d[0] && h <= (DAY[j + 1]?.[0] ?? 24))), a = DAY[i], b = DAY[i + 1] || a, k = b === a ? 0 : (h - a[0]) / (b[0] - a[0]);
  const [top, low, above, below, soft, sun, strong, night] = a.slice(1).map((v, j) => mix(v, b[j + 1], k));
  return { top, low, above, below, soft, sun, strong, night };
}

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createDusk(scene, middle) {
  scene.fog = new THREE.Fog('#f4dcbf', 20, 66);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), new THREE.MeshBasicMaterial({ color: '#ffe9c4', fog: false, transparent: true })); // seen on the way in
  moon.visible = false; scene.add(moon);
  const N = 56, r = rng(9), at = new Float32Array(N * 3), fly = [...Array(N)].map(() => { const a = r() * 6.28, d = 3.5 + r() * 8.5; return [Math.cos(a) * d, 0.2 + r() * 2.4, Math.sin(a) * d, r() * 6]; });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  { const g = dot.getContext('2d'), c = g.createRadialGradient(16, 16, 1, 16, 16, 15); c.addColorStop(0, '#fffbe0'); c.addColorStop(0.35, 'rgba(255,226,130,.85)'); c.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = c; g.fillRect(0, 0, 32, 32); }
  const flies = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), size: 0.2, transparent: true, depthWrite: false, fog: false }));
  flies.frustumCulled = false; flies.visible = false; flies.raycast = () => {}; scene.add(flies);
  let night = 0;
  return {
    set(l, wide) { // wide: mountains, a city … stand far away and should still be seen
      night = l.night; scene.fog.color.copy(l.low); scene.fog.near = wide ? 34 : 20; scene.fog.far = wide ? 150 : 66;
      moon.material.opacity = Math.max(0, Math.min(1, (night - 0.35) * 3)); flies.visible = night > 0.3; flies.material.opacity = Math.min(1, (night - 0.25) * 1.6);
    },
    hide(on) { flies.visible = !on && night > 0.3; },
    step(t, camera) {
      if (night > 0.35) { const d = middle().sub(camera.position).setY(0).normalize(), side = new THREE.Vector3(-d.z, 0, d.x); moon.position.copy(camera.position).addScaledVector(d, 70).addScaledVector(side, 17).setY(24); moon.lookAt(camera.position); }
      moon.visible = night > 0.35;
      if (!flies.visible) return;
      const c = middle(), s = calm ? 0 : t;
      fly.forEach(([x, y, z, q], i) => { at[i * 3] = c.x + x + Math.sin(s * 0.4 + q) * 0.8; at[i * 3 + 1] = y + Math.sin(s * 0.7 + q * 2) * 0.35; at[i * 3 + 2] = c.z + z + Math.cos(s * 0.35 + q) * 0.8; });
      geo.attributes.position.needsUpdate = true;
    },
  };
}

/* ---------------- the way in ---------------- */
// A hand-made roof over a room of w × l: a soft mound with moss and a few flowers, and a crooked chimney.
function roofOver(w, l, low, high) {
  const g = new THREE.Group(), moss = mat('#6f8a3e', { side: THREE.DoubleSide }), r = rng(4), N = 34;
  const rise = Math.min(2.1, 0.75 + Math.min(w, l) * 0.24), rows = [[1.0, low - high - 0.12], [1.05, 0.02], [0.95, 0.3], [0.76, rise * 0.52], [0.52, rise * 0.8], [0.25, rise * 0.96], [0, rise]];
  const edge = (a) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), n = 5; return Math.pow(c ** n + s ** n, -1 / n); }; // a square with soft corners
  const at = (k, y, a) => { const e = edge(a), bend = 0.07 * Math.sin(3 * a + 0.5) * Math.min(1, k * 1.5); return [Math.cos(a) * e * k * (w / 2 + 0.45), y + bend, Math.sin(a) * e * k * (l / 2 + 0.45)]; };
  const v = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < N; j++) {
    const a0 = (j / N) * Math.PI * 2, a1 = ((j + 1) / N) * Math.PI * 2, A = at(...rows[i], a0), B = at(...rows[i], a1), C = at(...rows[i + 1], a1), D = at(...rows[i + 1], a0);
    v.push(...A, ...C, ...B, ...A, ...D, ...C);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, moss));
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, k = 0.15 + r() * 0.75, row = rows.findIndex((x, n) => n && x[0] <= k), [k1, y1] = rows[row], [k0, y0] = rows[row - 1], y = y0 + ((k0 - k) / (k0 - k1 || 1)) * (y1 - y0), p = at(k, y, a);
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1 + r() * 0.15, 0), mat(i % 5 ? '#7f9a48' : ['#e9a0a8', '#f2c55c'][i % 2])); m.position.set(...p); g.add(m);
  }
  let y = rise * 0.55; const cx = w * 0.24, cz = -l * 0.16;
  for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.4, 8), mat('#e0bd8c')); c.position.set(cx + i * 0.045, y, cz + (i % 2) * 0.03); c.rotation.z = -0.08 - i * 0.03; g.add(c); y += 0.36; }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.12, 8), mat('#9a8d86')); cap.position.set(cx + 0.25, y - 0.08, cz); g.add(cap);
  g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  g.position.y = high;
  return g;
}

const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
// box: { x, z, w, l, low, high } of the house, or null where there is nothing to put a roof on. pose: where one looks from afterwards.
export function createArrival({ scene, camera, controls, walls, box, pose, key }) {
  let t0 = 0, roof = null;
  const from = pose.target.clone().setY((box?.high || 2) * 0.55), away = pose.pos.clone().sub(pose.target), flat = away.clone().setY(0), start = from.clone().add(flat.normalize().multiplyScalar(away.length() * 1.12)).setY(3.1);
  const HOLD = 1300, MOVE = 2100;
  const end = () => { t0 = 0; roof?.removeFromParent(); roof?.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); roof = null; controls.enabled = true; removeEventListener('pointerdown', skip, true); };
  const skip = () => { camera.position.copy(pose.pos); controls.target.copy(pose.target); end(); };
  const seen = 'cm-in:' + key;
  return {
    begin() {
      if (calm || sessionStorage.getItem(seen)) return false;
      sessionStorage.setItem(seen, '1');
      if (box) { roof = roofOver(box.w, box.l, box.low, box.high); roof.position.x = box.x; roof.position.z = box.z; scene.add(roof); }
      t0 = performance.now(); controls.enabled = false; addEventListener('pointerdown', skip, true); // a tap: straight in
      camera.position.copy(start); controls.target.copy(from); camera.lookAt(from);
      return true;
    },
    get on() { return !!t0; },
    stop: () => { if (t0) skip(); },
    step(now) {
      if (!t0) return;
      const k = Math.min(1, Math.max(0, (now - t0 - HOLD) / MOVE)), e = ease(k);
      camera.position.lerpVectors(start, pose.pos, e); controls.target.lerpVectors(from, pose.target, e); camera.lookAt(controls.target);
      if (roof) { const up = Math.min(1, k / 0.62); roof.position.y = box.high + ease(up) * 6.5; roof.rotation.z = up * 0.22; roof.scale.setScalar(Math.max(0.01, 1 - Math.max(0, up - 0.6) * 2.4)); if (up >= 1) roof.visible = false; }
      if (box && k < 0.3) for (const w of walls()) { w.full.visible = true; w.stub.visible = false; }
      if (k >= 1) end();
    },
  };
}
