// The mood of the whole site: a storybook dusk. Sky and light over the day, haze, fireflies and the moon. main.js uses it.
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
  const moon = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), new THREE.MeshBasicMaterial({ color: '#ffe9c4', fog: false, transparent: true }));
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
