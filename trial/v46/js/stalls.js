// 摆摊: a stall that goes with its owner (people.js). They push it along while they walk and sit down behind it where they stop. Ready-made ones, and how one is drawn.
import * as THREE from 'three';
import { C } from './kit.js';
import { thingOf } from './from-photos.js';
import { cleanGift } from './gift.js';
import { drawPiece } from './room.js';
import { dropFx } from './fx.js';

// What an AI is told besides the owner's words
export const STALL = 'A small market stall for one person, about 1.5 m wide, 2 m high and 0.8 m deep: a counter 0.65 m high with the goods and tools of the trade on it, and above it a little roof or awning on two thin posts. Between counter and roof it is open to the front and to the back, because somebody sits behind it and has to be seen. Nobody is in it, and nothing is written on it. It stands on the floor. What it offers: ';
const p = (shape, size, at, color, finish = 'matte', turn = [0, 0, 0]) => ({ of: 'body', shape, size, at, turn, color, finish });
const frame = (front, top, a, b) => [p('box', [1.4, 0.58, 0.5], [0, 0.29, 0], front), p('box', [1.5, 0.05, 0.6], [0, 0.605, 0], top), p('cylinder', [0.05, 1.3, 0.05], [-0.68, 1.2, 0.2], top), p('cylinder', [0.05, 1.3, 0.05], [0.68, 1.2, 0.2], top),
  ...Array.from({ length: 6 }, (_, i) => p('box', [0.26, 0.04, 0.74], [-0.65 + i * 0.26, 1.86, 0.12], i % 2 ? a : b, 'matte', [16, 0, 0]))];
const row = (n, from, to, fn) => Array.from({ length: n }, (_, i) => fn(from + ((to - from) * i) / (n - 1), i)).flat();
const READY = [ // [name, what the hands do, shapes, effects]
  ['塔罗摊', 'cards', [...frame('#4b3a78', '#2f2550', '#5b4690', '#d9b85c'), p('cylinder', [0.16, 0.05, 0.16], [0, 0.655, 0.02], '#d9b85c', 'metal'), p('ball', [0.22, 0.22, 0.22], [0, 0.78, 0.02], '#c9b4ff', 'glow'),
    ...row(3, 0.28, 0.58, (x, i) => [p('box', [0.1, 0.012, 0.16], [x, 0.637, 0.1], ['#d9485f', '#3f7fc4', '#5e8a3e'][i], 'matte', [0, (i - 1) * 12, 0])]), ...row(2, -0.55, -0.4, (x, i) => [p('cylinder', [0.05, 0.12 + i * 0.05, 0.05], [x, 0.69 + i * 0.025, 0.05], '#fbf3e2'), p('ball', [0.035, 0.06, 0.035], [x, 0.78 + i * 0.05, 0.05], '#ffc75f', 'glow')]),
    ...row(5, -0.5, 0.5, (x, i) => [p('ball', [0.07, 0.07, 0.03], [x, 0.38 + (i % 2) * 0.1, 0.25], '#f2c55c', 'metal')])], [{ kind: 'sparkle', at: [0, 0.65, 0], colors: ['#d9b8ff', '#ffe9a8', '#ffffff'], height: 0.8, size: 0.6 }]],
  ['鸡尾酒摊', 'shake', [...frame('#5b3a2a', '#3a2418', '#1f5b57', '#f0c65a'), ...row(6, -0.6, 0.02, (x, i) => [p('cylinder', [0.07, 0.2, 0.07], [x, 0.73, -0.12], ['#d9485f', '#5e8a3e', '#3f7fc4', '#f0a33c', '#8d78c9', '#e9e4da'][i], 'shiny'), p('cylinder', [0.03, 0.09, 0.03], [x, 0.87, -0.12], '#e9e4da', 'shiny')]),
    ...row(3, 0.2, 0.6, (x, i) => [p('cylinder', [0.012, 0.1, 0.012], [x, 0.68, 0.1], '#ffffff', 'shiny'), p('cone', [0.13, 0.09, 0.13], [x, 0.77, 0.1], ['#ff8fa8', '#ffc75f', '#8ce0c8'][i], 'shiny', [180, 0, 0]), p('ball', [0.035, 0.035, 0.035], [x + 0.04, 0.83, 0.1], '#d9485f')]),
    ...row(7, -0.63, 0.63, (x, i) => [p('ball', [0.06, 0.07, 0.06], [x, 1.68 - (i % 2) * 0.03, 0.44], ['#ffd46b', '#ff9a7a', '#9fe0ff'][i % 3], 'glow')])], []],
  ['章鱼小丸子摊', 'fry', [...frame('#c8344a', '#7a4a32', '#c8344a', '#fbf3e2'), p('box', [0.66, 0.05, 0.36], [-0.28, 0.655, 0], '#33302f'), ...row(5, -0.52, -0.04, (x) => [-0.1, 0, 0.1].map((z) => p('ball', [0.095, 0.095, 0.095], [x, 0.7, z], '#d98f45', 'shiny'))),
    p('box', [0.34, 0.03, 0.16], [0.4, 0.645, 0.08], '#e6c692'), ...row(3, 0.3, 0.5, (x) => [p('ball', [0.095, 0.095, 0.095], [x, 0.7, 0.08], '#c97a36'), p('box', [0.05, 0.015, 0.05], [x, 0.75, 0.08], '#5e8a3e')]), ...[-0.68, 0.68].flatMap((x) => [p('ball', [0.2, 0.25, 0.2], [x, 1.55, 0.38], '#ff6a4a', 'glow'), p('cylinder', [0.1, 0.03, 0.1], [x, 1.685, 0.38], '#33302f')]),
    p('ball', [0.26, 0.24, 0.06], [0, 0.34, 0.26], '#f5a08c'), ...[-0.045, 0.045].map((x) => p('ball', [0.03, 0.04, 0.02], [x, 0.37, 0.295], '#2a2020')), ...row(4, -0.1, 0.1, (x) => [p('ball', [0.06, 0.09, 0.05], [x, 0.22, 0.26], '#f5a08c')])], [{ kind: 'rise', at: [-0.28, 0.72, 0], colors: ['#fff6e6', '#ffe0b8'], height: 0.6, size: 0.2 }]],
  ['奶茶摊', 'pour', [...frame('#f6d9dc', '#b9824f', '#f2a8b4', '#fff8ea'), ...row(4, -0.56, 0.0, (x, i) => [p('cone', [0.12, 0.17, 0.12], [x, 0.715, 0.1], ['#d9a273', '#f2a8b4', '#a8c98a', '#c9a8dc'][i], 'shiny', [180, 0, 0]), p('cylinder', [0.13, 0.015, 0.13], [x, 0.805, 0.1], '#ffffff'), p('cylinder', [0.018, 0.16, 0.018], [x + 0.02, 0.86, 0.1], ['#d9485f', '#ffffff', '#5e8a3e', '#8d78c9'][i])]),
    p('cylinder', [0.22, 0.3, 0.22], [0.34, 0.78, -0.05], '#e9e4da', 'metal'), p('box', [0.04, 0.04, 0.08], [0.34, 0.7, 0.08], '#7a5436'), p('cylinder', [0.14, 0.1, 0.14], [0.58, 0.68, 0.08], '#fbf3e2'), p('ball', [0.12, 0.05, 0.12], [0.58, 0.735, 0.08], '#3a2418', 'shiny'), p('ball', [0.3, 0.3, 0.05], [0, 0.33, 0.25], '#fff8ea'), ...[-0.05, 0.05].map((x) => p('ball', [0.03, 0.035, 0.02], [x, 0.35, 0.28], '#5b4031'))], []],
];
// Stalls that stand on the street at New Year: whoever likes looks after one for a while (plaza-stall.js). id → what one can do there
const red = () => [...frame('#b3273a', '#7a2a22', '#c8344a', '#f2c55c'), ...[-0.68, 0.68].flatMap((x) => [p('ball', [0.19, 0.17, 0.19], [x, 1.55, 0.38], '#ff5a3c', 'glow'), p('cylinder', [0.09, 0.025, 0.09], [x, 1.645, 0.38], '#f2c55c', 'metal'), p('cylinder', [0.03, 0.09, 0.03], [x, 1.42, 0.38], '#f2c55c')]), p('box', [0.3, 0.3, 0.02], [0, 0.31, 0.255], '#f2c55c', 'metal', [0, 0, 45])];
export const NEWYEAR = {
  wish: { name: '许一个新年愿望', text: '写下新的一年想要的，挂到大树上。', act: 'fold', at: [-2.9, 9.6, Math.PI / 2], more: () => [...row(4, -0.5, 0.5, (x, i) => [p('box', [0.15, 0.17, 0.02], [x, 0.73, 0.06], '#e0b57a', 'matte', [-14, 0, 0]), p('box', [0.02, 0.05, 0.022], [x, 0.84, 0.035], ['#d9485f', '#3f7fc4', '#5e8a3e', '#d9485f'][i])]), ...row(7, -0.54, 0.54, (x, i) => [p('box', [0.08, 0.11, 0.01], [x, 1.62 - (i % 2) * 0.04, 0.42], i % 2 ? '#fbf3e2' : '#ffc9b8')])] },
  crane: { name: '折千纸鹤', text: '挑一张纸，折一只千纸鹤，送给新年里想念的人。', act: 'fold', at: [2.9, 9.6, -Math.PI / 2], more: () => [...row(6, -0.56, 0.56, (x, i) => { const c = ['#d9485f', '#f0a33c', '#f2c55c', '#7a9a6a', '#6fa8dc', '#b692f6'][i]; return [p('box', [0.14, 0.006 + i * 0.002, 0.14], [x, 0.635, 0.14], c, 'matte', [0, i * 9, 0]), p('cylinder', [0.005, 0.18, 0.005], [x, 1.63, 0.42], '#ffffff'), p('box', [0.15, 0.008, 0.05], [x, 1.53 - (i % 2) * 0.07, 0.42], c, 'matte', [0, 30, 0]), p('cone', [0.05, 0.08, 0.05], [x, 1.53 - (i % 2) * 0.07, 0.42], c, 'matte', [90, 0, 0])]; })] },
  lantern: { name: '折新年灯笼', text: '挑一个颜色，做一个会发光的灯笼，提着它逛。', act: 'fold', at: [-2.9, 13, Math.PI / 2], more: () => [...row(4, -0.48, 0.48, (x, i) => { const c = ['#ff5a3c', '#f0a33c', '#ff8fa8', '#ffd46b'][i]; return [p('ball', [0.2, 0.18, 0.2], [x, 0.74, 0.06], c, 'glow'), p('cylinder', [0.1, 0.02, 0.1], [x, 0.835, 0.06], '#f2c55c', 'metal'), p('cylinder', [0.1, 0.02, 0.1], [x, 0.645, 0.06], '#f2c55c', 'metal')]; })] },
};
const built = new Map(), newYear = (id) => { if (!built.has(id)) { const n = NEWYEAR[id]; built.set(id, thingOf({ found: true, name: n.name, place: 'floor', w: 1.56, h: 2, d: 0.9, parts: [...red(), ...n.more()], effects: [{ kind: 'sparkle', at: [0, 0.6, 0.1], colors: ['#ffe28a', '#ffffff', '#ffb3a0'], height: 1, size: 0.75 }] }, 'deco', true).model); } return built.get(id); };
export const newYearStall = (id) => ({ ny: id, name: NEWYEAR[id].name, text: NEWYEAR[id].text, act: NEWYEAR[id].act, model: newYear(id) });
let list = null;
export const readyStalls = () => (list ||= READY.map(([name, act, parts, effects]) => ({ name, act, model: thingOf({ found: true, name, place: 'floor', w: 1.56, h: 2, d: 0.9, parts, effects }, 'deco', true).model })));

// What somebody says their stall is: only what can be drawn and read
const words = (s) => ({ name: String(s.name || '').replace(/\s+/g, ' ').trim().slice(0, 20), text: String(s.text || '').trim().slice(0, 200) });
export function cleanStall(s) {
  if (Object.hasOwn(NEWYEAR, s?.ny)) return { ny: s.ny, ...words(s), model: newYear(s.ny) };
  const t = cleanGift({ data: { name: s?.name, cat: 'floor', model: s?.model } })?.thing; if (!t) return null;
  return { ...words(s), model: t.model };
}
// → { group, top }: the stall in front of whoever sits at 0, 0 and looks to +z, and what they sit on
export function buildStall(stall) {
  const g = new THREE.Group(), inner = drawPiece({ kind: 'own', model: stall.model }), fx = inner.children.find((c) => c.userData.fx); if (fx) inner.remove(fx);
  const box = new THREE.Box3().setFromObject(inner); if (fx) inner.add(fx); if (box.isEmpty()) return null;
  const s = box.getSize(new THREE.Vector3()), m = box.getCenter(new THREE.Vector3()), k = Math.min(1.8 / s.x, 2.3 / s.y, 1.3 / s.z, Math.max(1, 1.2 / s.x)), hold = new THREE.Group();
  hold.add(inner); inner.position.set(-m.x, -box.min.y, -box.min.z); hold.scale.setScalar(k); hold.position.z = 0.26; g.add(hold);
  C(g, 0.17, 0.14, 0.38, '#7a5436', 0, 0, -0.02, 14); C(g, 0.18, 0.18, 0.04, '#c8553d', 0, 0.37, -0.02, 14); g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return { group: g, top: s.y * k + 0.12, front: 0.26 + s.z * k / 2 };
}
export function dropStall(x) { if (!x) return; const lights = []; x.group.traverse((o) => { if (o.userData.fx) lights.push(o); }); lights.forEach(dropFx); x.group.removeFromParent(); }
