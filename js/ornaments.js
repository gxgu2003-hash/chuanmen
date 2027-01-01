// 装饰摆件: ready-made things that only have to be looked at. Shapes like those of everything the owner makes (own-room.js: painter), what moves (motion.js)
// and effects (fx.js). Built when they are first asked for. → [{ name, cat, model: { dim, mats, parts, moves, fx } }]
import { cleanMoves } from './motion.js';
import { cleanFx } from './fx.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
export function maker() {
  const mats = [], parts = [], at = new Map();
  const mat = (c, look = '') => { const k = c + look; if (!at.has(k)) at.set(k, mats.push({ c, ...{ glow: { e: c, i: 1.4, r: 0.5 }, metal: { r: 0.25, m: 0.75 }, shiny: { r: 0.25 }, glass: { r: 0.05, o: 0.28 } }[look] }) - 1); return at.get(k); };
  const put = (g, c, look, x, y, z, more = {}) => parts.push({ g: g.map((v) => (typeof v === 'number' ? r3(v) : v)), m: mat(c, look), at: [x, y, z].map(r3), ...more }) - 1;
  return { mats, parts,
    box: (w, h, d, c, x, y, z, look, r) => put(['b', w, h, d], c, look, x, y, z, r ? { r: r.map(r3) } : {}),
    rod: (top, low, h, c, x, y, z, look, r, n = 20) => put(['c', top, low, h, n], c, look, x, y, z, r ? { r: r.map(r3) } : {}),
    ball: (s, c, x, y, z, look) => put(['s', 0.5], c, look, x, y, z, { s: (Array.isArray(s) ? s : [s, s, s]).map(r3) }) };
}
const round = (n, r, fn) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return fn(Math.cos(a) * r, Math.sin(a) * r, a, i); });
const PAL = ['#ff6f91', '#ffc75f', '#7bdff2', '#b692f6', '#8ce99a'];

const MAKE = [
  ['大烟花', 'floor', [0.5, 0.42, 0.5], (b) => {
    b.box(0.46, 0.06, 0.46, '#5b3a2a', 0, 0.03, 0); b.box(0.42, 0.24, 0.42, '#c8344a', 0, 0.18, 0); b.box(0.425, 0.03, 0.425, '#ffd46b', 0, 0.28, 0, 'metal'); b.box(0.425, 0.03, 0.425, '#ffd46b', 0, 0.09, 0, 'metal');
    for (const x of [-0.13, 0, 0.13]) for (const z of [-0.13, 0, 0.13]) b.rod(0.05, 0.05, 0.16, x === z ? '#ffd46b' : '#f6ead2', x, 0.34, z);
    b.ball([0.14, 0.14, 0.02], '#ffd46b', 0, 0.18, 0.212, 'metal');
  }, [], [{ kind: 'firework', at: [0, 0.4, 0], colors: ['#ff5f8a', '#ffd46b', '#6fd8ff', '#b58cff', '#7dffb0'], height: 3.4, size: 1.4, every: 1.5 }]],
  ['小喷泉', 'floor', [1, 0.9, 1], (b) => {
    b.rod(0.5, 0.46, 0.2, '#d9d0c0', 0, 0.1, 0); b.rod(0.44, 0.44, 0.02, '#6fb7cc', 0, 0.2, 0, 'shiny'); b.rod(0.06, 0.1, 0.4, '#d9d0c0', 0, 0.38, 0); b.rod(0.24, 0.1, 0.1, '#e6decf', 0, 0.6, 0); b.rod(0.2, 0.2, 0.02, '#8fcfe0', 0, 0.65, 0, 'shiny'); b.ball(0.1, '#e6decf', 0, 0.71, 0);
  }, [], [{ kind: 'fountain', at: [0, 0.74, 0], colors: ['#d6f4ff', '#9fdcf2', '#ffffff'], height: 0.7, size: 0.36 }]],
  ['水晶球', 'top', [0.24, 0.3, 0.24], (b) => {
    b.rod(0.1, 0.12, 0.07, '#7a4a32', 0, 0.035, 0); b.rod(0.102, 0.102, 0.012, '#e3b857', 0, 0.072, 0, 'metal'); b.ball([0.19, 0.05, 0.19], '#ffffff', 0, 0.09, 0);
    b.box(0.05, 0.045, 0.045, '#d9744a', -0.03, 0.125, 0); b.box(0.042, 0.006, 0.055, '#ffffff', -0.046, 0.158, 0, '', [0, 0, 0.7]); b.box(0.042, 0.006, 0.055, '#ffffff', -0.014, 0.158, 0, '', [0, 0, -0.7]); b.box(0.014, 0.014, 0.002, '#ffdf8a', -0.03, 0.127, 0.024, 'glow');
    b.rod(0, 0.028, 0.05, '#4f8a5b', 0.045, 0.13, 0.01); b.rod(0, 0.021, 0.04, '#5f9c69', 0.045, 0.16, 0.01); b.ball(0.22, '#dff2ff', 0, 0.18, 0, 'glass');
  }, [], [{ kind: 'fall', at: [0, 0.1, 0], colors: ['#ffffff', '#eaf6ff'], height: 0.14, size: 0.066 }]],
  ['旋转木马', 'floor', [1.3, 1.5, 1.3], (b) => {
    b.rod(0.64, 0.66, 0.1, '#f3dfc0', 0, 0.05, 0); b.rod(0.6, 0.6, 0.03, '#e58fa5', 0, 0.115, 0); b.rod(0.07, 0.07, 1, '#e3b857', 0, 0.63, 0, 'metal');
    b.rod(0.06, 0.66, 0.3, '#e58fa5', 0, 1.28, 0); b.rod(0.66, 0.66, 0.07, '#fff6e6', 0, 1.1, 0); b.ball(0.11, '#ffd46b', 0, 1.46, 0, 'glow');
    round(10, 0.655, (x, z, a, i) => b.ball(0.05, PAL[i % 5], x, 1.1, z, 'glow'));
    round(4, 0.42, (x, z, a, i) => { const c = ['#ffffff', '#c9a27a', '#8d78c9', '#7bbfcf'][i], t = [0, -a, 0], f = [-Math.sin(a), Math.cos(a)], on = (d, o = 0) => [x + f[0] * d + Math.cos(a) * o, z + f[1] * d + Math.sin(a) * o], p = (d, y, o) => { const [u, v] = on(d, o); return [u, y, v]; };
      b.rod(0.012, 0.012, 0.95, '#e3b857', x, 0.6, z, 'metal'); b.box(0.1, 0.12, 0.27, c, ...p(0, 0.5), '', t); b.box(0.07, 0.18, 0.08, c, ...p(0.14, 0.62), '', t); b.box(0.065, 0.07, 0.15, c, ...p(0.2, 0.7), '', t); b.box(0.104, 0.03, 0.11, '#d9485f', ...p(-0.01, 0.565), '', t);
      for (const d of [-0.1, 0.1]) b.box(0.08, 0.17, 0.035, c, ...p(d, 0.37), '', t); b.box(0.03, 0.16, 0.04, '#5b3a2a', ...p(-0.15, 0.5), '', t); });
  }, [{ parts: [], how: 'spin', axis: 'y', at: [0, 0, 0], speed: 4 }], [{ kind: 'sparkle', at: [0, 0.9, 0], colors: ['#ffe9a8', '#ffffff', '#ffb3c8'], height: 0.7, size: 0.75 }]],
  ['悬浮水晶', 'floor', [0.6, 1.2, 0.6], (b) => {
    b.rod(0.26, 0.3, 0.1, '#55506b', 0, 0.05, 0, '', null, 8); b.rod(0.2, 0.24, 0.06, '#8d78c9', 0, 0.13, 0, 'metal', null, 8); b.rod(0.15, 0.15, 0.012, '#9ff2ff', 0, 0.165, 0, 'glow');
    b.rod(0, 0.15, 0.3, '#8fe3ff', 0, 0.9, 0, 'shiny', null, 6); b.rod(0.15, 0, 0.42, '#b692f6', 0, 0.54, 0, 'shiny', null, 6); b.ball([0.13, 0.3, 0.13], '#e8fbff', 0, 0.72, 0, 'glow');
  }, [{ parts: [3, 4, 5], how: 'slide', axis: 'y', at: [0, 0, 0], speed: 9, by: 0.08 }, { parts: [3, 4, 5], how: 'spin', axis: 'y', at: [0, 0, 0], speed: 7 }], [{ kind: 'orbit', at: [0, 0.74, 0], colors: ['#8fe3ff', '#d9b8ff', '#ffffff'], height: 0.07, size: 0.32 }, { kind: 'rise', at: [0, 0.17, 0], colors: ['#b8f3ff', '#d9b8ff'], height: 0.9, size: 0.2 }]],
  ['迪斯科球', 'floor', [0.6, 1.5, 0.6], (b) => {
    b.rod(0.26, 0.28, 0.04, '#3a3a44', 0, 0.02, 0, 'metal'); b.rod(0.018, 0.018, 1, '#8a8a96', 0, 0.52, 0, 'metal'); b.ball(0.48, '#9aa0b4', 0, 1.24, 0, 'metal');
    for (const [y, n, s] of [[0, 16, 0.062], [0.1, 14, 0.06], [-0.1, 14, 0.06], [0.175, 9, 0.055], [-0.175, 9, 0.055]]) round(n, Math.sqrt(0.0595 - y * y), (x, z, a, i) => b.box(0.012, s, s, ['#f4f7ff', '#cfd8ff', '#ffd6ea', '#c8fff1'][i % 4], x, 1.24 + y, z, i % 3 ? 'shiny' : 'glow', [0, -a, 0]));
  }, [{ parts: Array.from({ length: 63 }, (_, i) => i + 2), how: 'spin', axis: 'y', at: [0, 0, 0], speed: 5 }], [{ kind: 'sparkle', at: [0, 0.6, 0], colors: [...PAL, '#ffffff'], height: 1.2, size: 0.9 }]],
  ['萤火虫罐', 'top', [0.18, 0.26, 0.18], (b) => {
    b.rod(0.085, 0.085, 0.19, '#dff2ff', 0, 0.1, 0, 'glass'); b.rod(0.07, 0.07, 0.035, '#a87948', 0, 0.213, 0); b.ball([0.15, 0.03, 0.15], '#6f9a4f', 0, 0.018, 0); b.rod(0, 0.008, 0.08, '#7fb35a', 0.02, 0.06, 0.01, '', [0.15, 0, -0.2]); b.rod(0, 0.008, 0.07, '#8fc46a', -0.025, 0.055, -0.01, '', [-0.1, 0, 0.25]); b.ball([0.035, 0.02, 0.035], '#d9485f', -0.03, 0.05, 0.03);
  }, [], [{ kind: 'float', at: [0, 0.04, 0], colors: ['#ffe98a', '#d8ff8a'], height: 0.14, size: 0.06 }]],
  ['星光树', 'floor', [0.9, 1.5, 0.9], (b) => {
    b.rod(0.05, 0.07, 0.3, '#6b4a38', 0, 0.15, 0); for (const [r, y] of [[0.42, 0.45], [0.33, 0.75], [0.23, 1.02]]) b.rod(0.03, r, 0.4, '#3f7a5a', 0, y, 0);
    for (const [r, y, n] of [[0.37, 0.33, 8], [0.28, 0.64, 7], [0.19, 0.92, 5]]) round(n, r, (x, z, a, i) => b.ball(0.05, PAL[(i + n) % 5], x, y, z, 'glow'));
    b.ball(0.12, '#ffd46b', 0, 1.27, 0, 'glow');
  }, [], [{ kind: 'sparkle', at: [0, 0.25, 0], colors: ['#fff3b8', '#ffffff', '#ffd0e0'], height: 1.05, size: 0.42 }, { kind: 'orbit', at: [0, 0.95, 0], colors: ['#ffe28a', '#fff8dc'], height: 0.16, size: 0.42 }]],
];
let list = null;
export const ORNAMENT_NAMES = MAKE.map(([name]) => name);
export const ornaments = () => (list ||= MAKE.map(([name, cat, dim, build, moves, fx]) => { const b = maker(); build(b); return { name, cat, model: { dim, mats: b.mats, parts: b.parts, ...(moves.length ? { moves: cleanMoves(moves, b.parts.length) } : {}), fx: cleanFx(fx) } }; }));
