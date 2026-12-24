// The shared square: one little house per person around a tree. Tap a house to visit.
import * as THREE from 'three';
import { B, C, S, group, canvasTex, shadows } from './kit.js';
import { h } from './dom.js';
import { onTap } from './stage.js';
import { closeSheet } from './ui.js';
import * as store from './store.js';

export const ROOFS = ['#c8553d', '#f19e4a', '#5f7f8c', '#7fa35b', '#8b5e6b', '#e0b457'];
const roofOf = (w, i) => (/^#[0-9a-f]{6}$/i.test(w.roof || '') ? w.roof : ROOFS[i % ROOFS.length]);

function sign(text) {
  const t = canvasTex(512, 128, (g) => {
    g.font = '700 54px "Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif'; const s = text.length > 8 ? text.slice(0, 8) + '…' : text, w = Math.min(500, g.measureText(s).width + 56);
    g.fillStyle = '#fffdf8'; g.beginPath(); g.roundRect(256 - w / 2, 14, w, 96, 22); g.fill(); g.fillStyle = '#2a2828'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 256, 64);
  });
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, toneMapped: false })); m.scale.set(2.4, 0.6, 1); m.renderOrder = 5; return m;
}
function house(w, i, mine) {
  const g = new THREE.Group(), roof = roofOf(w, i);
  B(g, 1.3, 0.95, 1.1, '#f6ecd9'); const r = C(g, 0.02, 1.12, 0.75, roof, 0, 0.95, 0, 4); r.rotation.y = Math.PI / 4; r.scale.z = 0.92;
  B(g, 0.3, 0.55, 0.04, '#8b6b4a', -0.25, 0, 0.55); B(g, 0.34, 0.32, 0.04, '#bcd9e6', 0.3, 0.35, 0.55); B(g, 0.18, 0.45, 0.18, '#d9c2a3', 0.38, 1.15, -0.15);
  if (mine) { B(g, 0.04, 0.7, 0.04, '#8b6b4a', -0.62, 0, 0.75); B(g, 0.3, 0.2, 0.02, '#f19e4a', -0.46, 0.5, 0.75); }
  g.traverse((o) => { o.userData.world = w.id; }); return g;
}

export async function plazaView({ stage, el, go }, { alive }) {
  const worlds = await store.worlds(), me = store.me();
  if (!alive()) return null;
  const root = new THREE.Group(), n = worlds.length, R = Math.max(2.6, (n * 2.1) / (2 * Math.PI));
  C(root, R + 1.7, R + 1.8, 0.2, '#b5c98f', 0, -0.2, 0, 40); C(root, R - 0.75, R - 0.75, 0.02, '#e3d3b4', 0, 0, 0, 36);
  C(root, 0.09, 0.16, 1.1, '#8b6b4a', 0, 0, 0, 8); S(root, 0.6, '#7fa35b', 0, 1.6, 0); S(root, 0.42, '#8fb06a', 0.36, 1.35, 0.15); S(root, 0.4, '#7fa35b', -0.35, 1.4, -0.1);
  worlds.forEach((w, i) => {
    const a = (i / n) * Math.PI * 2 + 0.5, g = group(root, Math.sin(a) * R, 0, Math.cos(a) * R, a + Math.PI); // doors face the tree
    g.add(house(w, i, w.owner === me.id)); const s = sign(w.name || w.ownerName); s.position.y = 2.15; s.userData.world = w.id; g.add(s);
  });
  shadows(root); stage.show(root, { span: (R + 1.7) * 2, height: 0.5, angle: [0.35, 0.9, 1] });
  const offTap = onTap(stage.el, (e) => { const id = stage.hits(e, [root]).find((x) => x.object.userData.world)?.object.userData.world; if (id) go('w/' + id); });
  el.replaceChildren(h('div', { class: 'who' }, h('h1', {}, '广场'), h('p', {}, '点一座房子，去串门')),
    h('div', { class: 'bottom' }, h('nav', { class: 'tabs', 'aria-label': '大家的家' }, worlds.map((w, i) => h('button', { type: 'button', onclick: () => go('w/' + w.id) }, h('i', { style: { background: roofOf(w, i) } }), w.owner === me.id ? '我的家' : w.name || w.ownerName)))));
  return { dispose() { offTap(); closeSheet(); } };
}
