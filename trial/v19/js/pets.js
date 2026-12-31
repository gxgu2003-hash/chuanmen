// The animals of a house. Nobody has one until the owner adds it (编辑房间 → 宠物).
// layout.pets (room.js) = [{ id, kind, style, name, shy, scale }], or kind 'own' with model: { dim, mats, parts } made from a photo (from-photos.js);
// a part's `of` says what moves with it: body, head or tail. Missing = as built: the cottage has its two cats, every other house has none.
import * as THREE from 'three';
import { C, S, group, mat, shadows } from './kit.js';
import { painter } from './own-room.js';

export const MAX_PETS = 6;
const ball = (p, r, c, s, at) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat(c)); m.scale.set(...s); m.position.set(...at); p.add(m); return m; };
const cone = (p, r, h, c, at, rot = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), mat(c)); m.position.set(...at); m.rotation.set(...rot); p.add(m); return m; };
const tube = (p, r, c, pts) => p.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), 8, r, 5), mat(c)));
const legs = (p, c, x, z, h, r = 0.022) => { for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) C(p, r, r * 0.92, h, c, sx * x, 0, sz * z, 6); };

function cat(g, look) {
  const body = group(g), head = group(body, 0, 0.21, 0.19), tail = group(body, 0, 0.17, -0.18);
  ball(body, 0.12, look.base, [0.9, 0.85, 1.6], [0, 0.13, 0]);
  for (const sp of look.spots || []) ball(body, 0.1, sp.c, sp.s, sp.p);
  ball(head, 0.085, look.head || look.base, [1.05, 0.92, 0.95], [0, 0, 0]);
  if (look.mask) ball(head, 0.06, look.mask, [1, 0.7, 0.8], [0, -0.025, 0.045]);
  for (const sx of [-1, 1]) {
    cone(head, 0.03, 0.06, look.ear || look.head || look.base, [sx * 0.045, 0.075, -0.005], [0, 0, -sx * 0.25]);
    S(head, 0.011, look.eye || '#3d4a2a', sx * 0.03, 0.01, 0.075, 0);
  }
  S(head, 0.008, '#e89a9a', 0, -0.015, 0.085, 0);
  legs(body, look.paws || look.base, 0.055, 0.11, 0.1);
  tube(tail, 0.018, look.tail || look.base, [[0, 0, 0], [0, 0.06, -0.08], [0.04, 0.16, -0.12], [0.06, 0.22, -0.08]]);
  return { body, head, tail };
}
function dog(g, look) {
  const body = group(g), head = group(body, 0, 0.35, 0.24), tail = group(body, 0, 0.27, -0.22);
  ball(body, 0.13, look.base, [0.88, 0.85, 1.75], [0, 0.22, 0]);
  if (look.belly) ball(body, 0.12, look.belly, [0.8, 0.75, 1.3], [0, 0.195, 0.07]);
  if (look.back) ball(body, 0.12, look.back, [0.92, 0.6, 1.5], [0, 0.265, -0.03]);
  C(body, 0.06, 0.075, 0.12, look.base, 0, 0.25, 0.17, 8);
  ball(head, 0.095, look.head || look.base, [0.95, 0.92, 1], [0, 0, 0]);
  ball(head, 0.05, look.belly || look.base, [0.9, 0.75, 1.35], [0, -0.03, 0.09]);
  S(head, 0.015, '#2a2220', 0, -0.012, 0.155, 0);
  for (const sx of [-1, 1]) {
    if (look.pointed) cone(head, 0.034, 0.075, look.ear || look.base, [sx * 0.055, 0.095, -0.01], [0, 0, -sx * 0.2]);
    else { const e = ball(head, 0.045, look.ear || look.base, [0.4, 1.3, 0.85], [sx * 0.092, -0.01, -0.01]); e.rotation.z = sx * 0.18; }
    S(head, 0.013, '#2a2220', sx * 0.038, 0.022, 0.083, 0);
  }
  legs(body, look.paws || look.base, 0.065, 0.14, 0.18, 0.027);
  tube(tail, 0.022, look.tail || look.base, look.pointed ? [[0, 0, 0], [0, 0.1, -0.04], [0.03, 0.14, 0.03], [0.04, 0.09, 0.07]] : [[0, 0, 0], [0, 0.05, -0.08], [0, 0.13, -0.14]]);
  return { body, head, tail };
}
function rabbit(g, look) {
  const body = group(g), head = group(body, 0, 0.19, 0.12), tail = group(body, 0, 0.1, -0.15);
  ball(body, 0.11, look.base, [0.95, 0.95, 1.35], [0, 0.11, 0]);
  if (look.belly) ball(body, 0.09, look.belly, [0.85, 0.8, 0.9], [0, 0.09, 0.07]);
  ball(head, 0.072, look.base, [0.95, 0.95, 1.05], [0, 0, 0]);
  for (const sx of [-1, 1]) {
    const e = ball(head, 0.03, look.ear || look.base, [0.7, 2.6, 0.45], [sx * 0.032, 0.12, -0.02]); e.rotation.z = -sx * 0.16;
    ball(head, 0.02, '#eab7b0', [0.6, 2.8, 0.3], [sx * 0.033, 0.12, -0.008]).rotation.z = -sx * 0.16;
    S(head, 0.011, '#2f2622', sx * 0.045, 0.015, 0.055, 0);
  }
  S(head, 0.008, '#e89a9a', 0, -0.01, 0.075, 0);
  legs(body, look.paws || look.base, 0.055, 0.08, 0.05, 0.026);
  ball(tail, 0.038, look.tail || '#ffffff', [1, 1, 1], [0, 0, 0]);
  return { body, head, tail };
}

export const PETS = {
  cat: { name: '猫', build: cat, styles: [
    ['orange', '橘猫', { base: '#e09a52', ear: '#cf8540', tail: '#cf8540', paws: '#f8efe0', mask: '#f8efe0', eye: '#5f7a35', spots: [{ c: '#c97b35', s: [0.8, 0.45, 0.35], p: [0, 0.2, 0.05] }, { c: '#c97b35', s: [0.8, 0.45, 0.35], p: [0, 0.2, -0.07] }] }],
    ['calico', '三花猫', { base: '#f6f2ea', mask: '#f6f2ea', ear: '#8a6a4a', eye: '#7a9a4a', tail: '#7a5a40', spots: [{ c: '#7a5a40', s: [0.85, 0.5, 1.0], p: [0.02, 0.2, -0.05] }, { c: '#d98c4a', s: [0.5, 0.4, 0.6], p: [-0.06, 0.19, 0.08] }] }],
    ['tortie', '玳瑁猫', { base: '#2e2622', eye: '#c9b04a', tail: '#3a2a22', spots: [{ c: '#7a4a2a', s: [0.5, 0.45, 0.7], p: [0.05, 0.2, 0.02] }, { c: '#4a3426', s: [0.6, 0.4, 0.5], p: [-0.04, 0.19, -0.1] }] }],
    ['black', '黑猫', { base: '#2b2a2d', eye: '#d8b83f' }], ['white', '白猫', { base: '#f7f4ee', ear: '#f0dcd4', eye: '#5b93b8' }],
    ['grey', '灰猫', { base: '#8d939b', eye: '#d29a35', mask: '#a5abb2' }]] },
  dog: { name: '狗', build: dog, styles: [
    ['golden', '金毛', { base: '#dcae6c', belly: '#ecd0a0', ear: '#c79552', tail: '#ecd0a0' }], ['shiba', '柴犬', { base: '#d58d4a', belly: '#faf1e2', pointed: true, tail: '#e5b27c', paws: '#faf1e2' }],
    ['border', '黑白狗', { base: '#2d2b2e', belly: '#f6f3ec', paws: '#f6f3ec' }], ['white', '白狗', { base: '#f5f0e6', belly: '#fffaf0', ear: '#e6dccb' }],
    ['brown', '棕色小狗', { base: '#8a5a3c', belly: '#a9785a', ear: '#6f452c' }]] },
  rabbit: { name: '兔子', build: rabbit, styles: [
    ['white', '白兔', { base: '#f7f4ee' }], ['brown', '棕兔', { base: '#a87c58', belly: '#e9d7c0' }], ['grey', '灰兔', { base: '#9a9aa0', belly: '#e6e4e0' }]] },
};
export const COTTAGE = [{ id: 'cat-1', kind: 'cat', style: 'calico' }, { id: 'cat-2', kind: 'cat', style: 'tortie', shy: true }];

// What a layout says about pets, checked: somebody else wrote it.
export function cleanPets(list) {
  return (Array.isArray(list) ? list : []).filter((p) => p && !p.gone).slice(0, MAX_PETS).filter((p) => p.id && (Object.hasOwn(PETS, p.kind) || (p.kind === 'own' && Array.isArray(p.model?.parts))))
    .map((p) => ({ ...p, name: String(p.name || '').slice(0, 24), scale: Number.isFinite(p.scale) ? Math.max(0.5, Math.min(2, p.scale)) : 1 }));
}
export function buildPet(p) {
  const g = new THREE.Group(), inner = group(g);
  let u;
  if (p.kind === 'own') {
    const paint = painter({ mats: p.model.mats }), list = p.model.parts, some = (of) => list.filter((x) => (['head', 'tail'].includes(x.of) ? x.of : 'body') === of);
    const middle = (of) => { const l = some(of).map((x) => x.at), n = l.length || 1; return [0, 1, 2].map((i) => l.reduce((a, v) => a + (Number(v?.[i]) || 0), 0) / n); };
    const body = group(inner), h = middle('head'), t = middle('tail'), head = group(body, 0, h[1], h[2]);
    // the tail swings from where it leaves the body
    const from = Math.max(t[2], ...some('tail').map((x) => (Number(x.at?.[2]) || 0) + (Number(x.g[0] === 'b' ? x.g[3] : x.s?.[2]) || 0) / 2)), tail = group(body, 0, t[1], some('tail').length ? from : 0);
    paint.parts(body, some('body'));
    for (const [to, of] of [[head, 'head'], [tail, 'tail']]) paint.parts(to, some(of).map((x) => ({ ...x, at: [x.at[0] - to.position.x, x.at[1] - to.position.y, x.at[2] - to.position.z] })));
    u = { body, head, tail };
  } else {
    const k = PETS[p.kind];
    u = k.build(inner, (k.styles.find((s) => s[0] === p.style) || k.styles[0])[2]);
    inner.scale.setScalar(1.15);
  }
  g.scale.setScalar(p.scale || 1);
  g.userData = { ...u, headZ: u.head.position.z, noBake: true, pet: p };
  shadows(g);
  return g;
}
