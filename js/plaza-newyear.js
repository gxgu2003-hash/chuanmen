// The plaza at New Year (features.js: newyear): an arch over the way in, strings of lights from the big tree, red lanterns, golden paper on the ground, fireworks
// behind the community center, and more light at night. Only to look at: nobody bumps into it, and nothing of it is in the floor plan.
import * as THREE from 'three';
import { B, C, group, canvasTex, rng, shadows, bakeStatic } from './kit.js';
import { buildFx } from './fx.js';
import { T, lang } from './i18n.js';

const FONT = "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif", COLORS = ['#ffd46b', '#ff6a5a', '#7fd4ff', '#ff9ad0', '#9ff0b0', '#fff0c8'];
export function dressPlaza(root, { REACH, CENTER }) {
  const all = group(root), still = group(all), arch = group(all), gate = group(arch), lamps = [], r = rng(23), big = [], glow = new THREE.MeshStandardMaterial({ color: '#ff4a38', emissive: '#ff3a20', emissiveIntensity: 0.6, roughness: 0.6 });
  const many = (geo, mat, list, paint, to = all) => { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.rotation.set(p[4] || 0, p[5] || 0, 0); o.scale.setScalar(p[3] || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (paint) m.setColorAt(i, new THREE.Color(paint(i))); }); m.frustumCulled = false; to.add(m); return m; };
  const red = (x, y, z, s = 1, to = still, put = lamps) => { put.push([x, y, z, s]); C(to, 0.1 * s, 0.1 * s, 0.05 * s, '#f2c55c', x, y + 0.17 * s, z, 10); C(to, 0.1 * s, 0.1 * s, 0.05 * s, '#f2c55c', x, y - 0.22 * s, z, 10); C(to, 0.03 * s, 0.045 * s, 0.2 * s, '#f2c55c', x, y - 0.42 * s, z, 6); };

  /* the arch where one comes in; gone while it would stand between me and my camera */
  const z = 15.1, top = []; for (const s of [-1, 1]) { C(gate, 0.11, 0.13, 3.5, '#b3273a', s * 1.95, 0, z, 12); C(gate, 0.19, 0.22, 0.22, '#f2c55c', s * 1.95, 0, z, 12); C(gate, 0.16, 0.13, 0.12, '#f2c55c', s * 1.95, 3.42, z, 12); red(s * 1.95, 2.7, z + 0.36, 1.1, gate, top); red(s * 1.95, 2.7, z - 0.36, 1.1, gate, top); }
  B(gate, 4.9, 0.12, 0.5, '#7a2a22', 0, 3.98, z); B(gate, 4.5, 0.1, 0.4, '#f2c55c', 0, 3.9, z); B(gate, 3.9, 0.66, 0.1, '#b3273a', 0, 3.24, z);
  const words = canvasTex(1024, 168, (g, w, k) => { g.fillStyle = '#b3273a'; g.fillRect(0, 0, w, k); g.strokeStyle = '#f2c55c'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, k - 20); g.fillStyle = '#ffe08a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 92px ${FONT}`; g.fillText(T('新年快乐'), w / 2, k / 2 + 4, w - 90); });
  for (const s of [-1, 1]) { const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.84, 0.63), new THREE.MeshStandardMaterial({ map: words, emissiveMap: words, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.9 })); sign.position.set(0, 3.57, z + s * 0.06); if (s < 0) sign.rotation.y = Math.PI; arch.add(sign); }

  /* poles around the square, strings of small lights from pole to pole and up into the tree */
  const poles = [28, 62, 118, 251, 298, 332].map((d) => { const a = (d * Math.PI) / 180; return new THREE.Vector3(Math.sin(a) * 7.75, 3.3, Math.cos(a) * 7.75); }), dots = [], line = [];
  for (const p of poles) { C(still, 0.05, 0.07, 3.35, '#7a2a22', p.x, 0, p.z, 8); red(p.x, 2.75, p.z, 1.25); }
  const string = (a, b, sag, n) => { let was = null; for (let i = 0; i <= n; i++) { const k = i / n, p = a.clone().lerp(b, k); p.y -= Math.sin(k * Math.PI) * sag; if (was) line.push(...was.toArray(), ...p.toArray()); was = p; if (i && i < n) dots.push([p.x, p.y - 0.05, p.z, 1]); } };
  const high = (a) => new THREE.Vector3(Math.sin(a) * 2.6, 5.1, Math.cos(a) * 2.6);
  for (const p of poles) string(p, high(Math.atan2(p.x, p.z)), 0.75, 18);
  for (const [a, b] of [[0, 1], [1, 2], [3, 4], [4, 5], [5, 0]]) string(poles[a], poles[b], 0.5, a === 5 || a === 1 || a === 3 ? 20 : 14);
  const front = CENTER.z1 + 0.35; string(new THREE.Vector3(CENTER.x0, 3.15, front), new THREE.Vector3(CENTER.x1, 3.15, front), 0.35, 26);
  const cord = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(line, 3)), new THREE.LineBasicMaterial({ color: '#5b4031' })); all.add(cord);
  const bulbs = new THREE.MeshBasicMaterial({ color: '#ffffff' }); many(new THREE.SphereGeometry(0.062, 8, 6), bulbs, dots, (i) => COLORS[i % COLORS.length]);
  for (const s of [-1, 1]) for (const zz of [8.6, 11.4, 14]) { if (s < 0 && zz === 14) continue; C(still, 0.035, 0.05, 2, '#7a2a22', s * 1.62, 0, zz, 7); B(still, 0.34, 0.04, 0.04, '#7a2a22', s * 1.5, 1.95, zz); red(s * 1.38, 1.68, zz, 0.9); }
  const ball = new THREE.SphereGeometry(0.2, 14, 10); ball.scale(1, 0.92, 1); many(ball, glow, lamps); many(ball, glow, top, null, arch);
  // four big ones in the middle of the front string, each with a sign on it, right where one comes in
  const d = new Date(), signs = lang === 'en' ? String(d.getFullYear() + (d.getMonth() > 5 ? 1 : 0)) : '新年快乐';
  [...signs].forEach((w, i) => { const x = (i - 1.5) * 0.72, y = 2.42 + Math.abs(i - 1.5) * 0.03, map = canvasTex(128, 128, (g) => { g.fillStyle = '#ffdf85'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#b3273a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 84px ${FONT}`; g.fillText(w, 64, 69); });
    red(x, y, 6.84, 1.45, still, big); C(still, 0.008, 0.008, 0.25, '#5b4031', x, y + 0.27, 6.84, 4); for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.5, roughness: 0.9 })); m.position.set(x, y, 6.84 + s * 0.3); if (s < 0) m.rotation.y = Math.PI; all.add(m); } }); many(ball, glow, big);

  /* golden paper on the ground */
  const bits = new THREE.PlaneGeometry(0.1, 0.05), paper = []; for (let i = 0; i < 260; i++) { const way = i % 4 === 0, a = r() * 6.28, d = 1.5 + r() * 5.9; paper.push(way ? [(r() - 0.5) * 2.3, 0.012, 7.5 + r() * 8.5, 1, -Math.PI / 2, 0] : [Math.sin(a) * d, 0.012 + r() * 0.004, Math.cos(a) * d, 0.7 + r() * 0.7, -Math.PI / 2, 0]); }
  many(bits, new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), paper, (i) => ['#f2c55c', '#d9304a', '#ffe9a8', '#f08a5c'][i % 4]);
  for (const g of [still, gate]) { shadows(g); bakeStatic(g); }

  const sky = []; for (const [x, zz, wait, colors] of [[-7.5, -19, 2.6, ['#ff5f8a', '#ffd46b', '#ffffff']], [7.5, -20, 3.4, ['#6fd8ff', '#b58cff', '#ffd46b']], [0.5, -23, 4.3, ['#7dffb0', '#ffd46b', '#ff7a5a']]]) { const f = buildFx([{ kind: 'firework', at: [0, 0, 0], colors, height: 8, size: 3, every: wait }]); f.position.set(x, 1.5, zz); all.add(f); sky.push(f); }
  all.traverse((o) => { o.raycast = () => {}; }); // a tap goes through all of it: what lies behind is what somebody means (a cord alone counts as hit a metre around)
  // light: what lightAt says for this hour
  return { step: (camera, me) => { arch.visible = !me || !(camera.position.z > z - 0.3 && me.z < z + 0.5); }, set({ night }, hemi, sun) { hemi.intensity += 1.15 * night; hemi.color.lerp(new THREE.Color('#ffdcb0'), 0.55 * night); hemi.groundColor.lerp(new THREE.Color('#a06a50'), 0.6 * night); sun.intensity += 0.9 * night; sun.color.lerp(new THREE.Color('#ffd9b0'), 0.5 * night); glow.emissiveIntensity = 0.45 + 0.95 * night; for (const f of sky) f.visible = night > 0.3; }, group: all };
}
