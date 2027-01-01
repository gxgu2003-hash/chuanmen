// What a little person has in their hands, and what the hands do while something is being made (people.js, plaza-hand.js).
import * as THREE from 'three';
import { B, C, S, group } from './kit.js';
import { drawPiece } from './room.js';
import { buildFx, dropFx } from './fx.js';
import { cleanGift } from './gift.js';

export const ACTS = [['knead', '捏一捏'], ['shake', '摇酒壶'], ['pour', '泡茶倒茶'], ['fry', '颠锅'], ['cards', '翻牌']]; // [id, name]
export const isAct = (id) => id === 'fold' || ACTS.some(([a]) => a === id); // fold: paper, at the New Year stalls
// What I am holding, kept in this browser, so it comes along to the next place: { thing, kept } or null. kept: it is only a copy of something I have
export const handKey = (me) => 'xw-hand:' + me;
export function inHand(me) { try { const was = JSON.parse(localStorage.getItem(handKey(me))), t = was && cleanGift({ data: was.thing || was })?.thing; return t ? { thing: t, kept: !!was.lib, loose: !!(was.loose || was.kept), ...(was.id ? { id: String(was.id) } : {}) } : null; } catch { return null; } }
const sway = (t, k, by) => Math.sin(t * k) * by;
// → { group, step(t, armL, armR) }; the group hangs on the upper body, whose front is +z
export function buildAct(id) {
  const g = new THREE.Group(), fx = buildFx([{ kind: id === 'fry' || id === 'pour' ? 'rise' : 'sparkle', at: [0, 0.16, 0.3], colors: id === 'fry' ? ['#ffb35c', '#fff3dc'] : ['#ffe28a', '#ffffff', '#ffb3c8'], height: 0.45, size: 0.18 }]);
  if (fx) g.add(fx);
  const arms = (l, r, a, b) => { l.rotation.set(a, 0, 0.28); r.rotation.set(b, 0, -0.28); };
  if (id === 'shake') {
    const s = group(g, 0, 0.26, 0.28); C(s, 0.045, 0.06, 0.13, '#c9ced6', 0, 0, 0, 14); C(s, 0.025, 0.045, 0.05, '#e4e8ee', 0, 0.13, 0, 14); C(s, 0.022, 0.022, 0.03, '#c9ced6', 0, 0.18, 0, 10);
    return { group: g, step(t, l, r) { const k = sway(t, 17, 1); s.position.y = 0.24 + k * 0.05; s.rotation.set(0.35 + k * 0.25, 0, 0.5); arms(l, r, -1.6 + k * 0.16, -1.6 + k * 0.16); } };
  }
  if (id === 'pour') {
    C(g, 0.045, 0.035, 0.1, '#f6ead2', -0.07, 0.03, 0.29, 14); C(g, 0.042, 0.036, 0.012, '#b9824f', -0.07, 0.118, 0.29, 14);
    const pot = group(g, 0.1, 0.24, 0.29); C(pot, 0.05, 0.065, 0.1, '#7a9a6a', 0, -0.05, 0, 14); B(pot, 0.07, 0.02, 0.025, '#7a9a6a', -0.075, 0.02, 0, 0.008); S(pot, 0.016, '#5b4031', 0, 0.065, 0);
    const tea = C(g, 0.006, 0.006, 0.1, '#b9824f', -0.05, 0.12, 0.29, 6);
    return { group: g, step(t, l, r) { const k = 0.5 + sway(t, 2.2, 0.5); pot.rotation.z = k * 0.75; pot.position.y = 0.22 + k * 0.05; tea.visible = k > 0.55; arms(l, r, -1.05, -1.35 - k * 0.2); } };
  }
  if (id === 'fry') {
    const pan = group(g, 0, 0.12, 0.34); C(pan, 0.12, 0.09, 0.035, '#33302f', 0, 0, 0, 18); B(pan, 0.025, 0.02, 0.16, '#5b4031', 0, 0.012, -0.18, 0.006);
    const bits = ['#e58f4a', '#7a9a6a', '#d9485f', '#ffd46b', '#f6ead2'].map((c, i) => B(pan, 0.035, 0.03, 0.035, c, Math.cos(i * 1.26) * 0.05, 0.04, Math.sin(i * 1.26) * 0.05, 0.008));
    return { group: g, step(t, l, r) { const k = sway(t, 7, 1); pan.rotation.x = -0.1 - Math.max(0, k) * 0.35; bits.forEach((b, i) => { const q = Math.max(0, Math.sin(t * 7 - 0.5 - i * 0.12)); b.position.y = 0.04 + q * 0.16; b.rotation.x = q * 3; }); arms(l, r, -1.1 - k * 0.12, -1.1 - k * 0.12); } };
  }
  if (id === 'cards') {
    const all = ['#4b3a78', '#d9485f', '#3f7fc4', '#5e8a3e', '#d9b85c'].map((c) => { const k = group(g, 0, 0, 0); B(k, 0.085, 0.13, 0.006, '#fbf3e2', 0, 0, 0, 0.002); B(k, 0.065, 0.11, 0.008, c, 0, 0.01, 0, 0.002); return k; });
    return { group: g, step(t, l, r) { all.forEach((k, i) => { const a = t * 1.1 + (i / 5) * Math.PI * 2; k.position.set(Math.sin(a) * 0.17, 0.16 + Math.sin(t * 2 + i) * 0.03, 0.36 + Math.cos(a) * 0.1); k.rotation.y = a; }); arms(l, r, -1.1 + sway(t, 1.6, 0.14), -1.1 - sway(t, 1.6, 0.14)); } };
  }
  if (id === 'fold') {
    const sheet = group(g, 0, 0.15, 0.3), halves = [-1, 1].map((s) => { const k = group(sheet, 0, 0, 0); B(k, 0.1, 0.006, 0.17, s > 0 ? '#d9485f' : '#f2a8b4', s * 0.05, 0, 0, 0.002); return k; });
    return { group: g, step(t, l, r) { const k = 0.5 + sway(t, 3.2, 0.5); halves[0].rotation.z = -k * 1.35; halves[1].rotation.z = k * 1.35; sheet.rotation.y = Math.floor(t * 0.51) * 1.57; arms(l, r, -1.1 - k * 0.15, -1.1 - k * 0.15); } };
  }
  const dough = S(g, 0.08, '#f0d9b0', 0, 0.13, 0.29, 2);
  return { group: g, step(t, l, r) { const k = sway(t, 6, 1); dough.scale.set(1 + k * 0.22, 1 - k * 0.2, 1 - k * 0.1); dough.rotation.y = t * 1.4; arms(l, r, -1.12 + k * 0.16, -1.12 - k * 0.16); } };
}
// A thing (gift.js: cleanGift → thing) as it lies in two hands
export function buildHeld(thing) {
  const g = new THREE.Group(), inner = drawPiece({ kind: 'own', model: thing.model }), shapes = new THREE.Group(); // the lights do not count for its size
  const fx = inner.children.find((c) => c.userData.fx); if (fx) inner.remove(fx);
  const box = new THREE.Box3().setFromObject(inner); if (fx) inner.add(fx); if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3()), m = box.getCenter(new THREE.Vector3()), big = Math.max(size.x, size.y, size.z), k = Math.min(0.36, Math.max(0.17, big)) / big;
  shapes.add(inner); inner.position.set(-m.x, -box.min.y, -m.z); shapes.scale.setScalar(k); g.add(shapes); g.position.set(0, 0.1, 0.27 + size.z * k * 0.12);
  return { group: g, step(t, l, r) { l.rotation.set(-1.08, 0, 0.2); r.rotation.set(-1.08, 0, -0.2); } };
}
// Eating it, bite by bite
export function buildEat(thing) {
  const held = buildHeld(thing); if (!held) return null; const g = held.group, [, y0, z0] = g.position.toArray(), s = g.children[0].scale.x; let from = null;
  const crumbs = buildFx([{ kind: 'sparkle', at: [0, 0.1, 0], colors: ['#ffe9c0', '#ffd0a0'], height: 0.14, size: 0.1 }]); if (crumbs) g.add(crumbs);
  return { group: g, step(t, l, r) { from ??= t; const d = t - from, k = Math.max(0, Math.sin(d * 4.2 - 0.8)), left = Math.max(0.05, 1 - Math.floor(Math.max(0, d * 4.2 - 2.4) / 6.283 + 0.5) * 0.28); g.position.set(0, y0 + k * 0.2, z0 - k * 0.06); g.children[0].scale.setScalar(s * left); l.rotation.set(-1.08 - k * 0.75, 0, 0.2); r.rotation.set(-1.08 - k * 0.75, 0, -0.2); } };
}
export function dropHands(x) { if (!x) return; const lights = []; x.group.traverse((o) => { if (o.userData.fx) lights.push(o); }); lights.forEach(dropFx); x.group.removeFromParent(); }
