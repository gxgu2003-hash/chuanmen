// Ready-made things to carry in one's hands, and what is made at the New Year stalls (stalls.js). Shapes as in ornaments.js.
import { maker } from './ornaments.js';
import { cleanFx } from './fx.js';
import { T } from './i18n.js';

const make = (name, dim, build, fx = []) => { const b = maker(); build(b); return { name, cat: 'top', model: { dim, mats: b.mats, parts: b.parts, ...(fx.length ? { fx: cleanFx(fx) } : {}) } }; };
export const PAPERS = ['#d9485f', '#f0a33c', '#f2c55c', '#7a9a6a', '#6fa8dc', '#b692f6', '#fbf3e2'];
const darker = (c) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.82).toString(16).padStart(2, '0')).join('');

export const crane = (c = PAPERS[0]) => make('千纸鹤', [0.34, 0.2, 0.3], (b) => { const d = darker(c);
  b.rod(0, 0.05, 0.07, c, 0, 0.085, 0, '', [0, Math.PI / 4, 0], 4); b.rod(0.05, 0, 0.06, d, 0, 0.02 + 0.0, 0, '', [0, Math.PI / 4, 0], 4);
  b.rod(0.002, 0.018, 0.15, c, 0, 0.11, 0.085, '', [0.75, 0, 0], 4); b.rod(0.001, 0.011, 0.05, d, 0, 0.155, 0.152, '', [2.1, 0, 0], 4); b.rod(0.001, 0.02, 0.16, d, 0, 0.11, -0.085, '', [-0.85, 0, 0], 4);
  for (const s of [-1, 1]) for (const [w, x, y, r] of [[0.11, 0.055, 0.088, 0.35], [0.08, 0.135, 0.13, 0.62]]) b.box(w, 0.005, w > 0.1 ? 0.085 : 0.05, s > 0 ? c : d, s * x, y, 0, '', [0, 0, s * r]);
});
export const lantern = (c = PAPERS[0]) => make('灯笼', [0.24, 0.42, 0.24], (b) => {
  b.ball([0.24, 0.2, 0.24], c, 0, 0.19, 0, 'glow'); for (const a of [0, 0.79, 1.57, 2.36]) b.box(0.006, 0.17, 0.243, darker(c), 0, 0.19, 0, '', [0, a, 0]);
  for (const y of [0.09, 0.29]) b.rod(0.062, 0.062, 0.02, '#f2c55c', 0, y, 0, 'metal'); b.rod(0.004, 0.004, 0.08, '#7a5436', 0, 0.335, 0); b.rod(0.009, 0.009, 0.24, '#7a5436', 0, 0.376, -0.06, '', [1.4, 0, 0]);
  b.ball(0.022, '#f2c55c', 0, 0.072, 0); b.rod(0.014, 0.02, 0.06, '#d9485f', 0, 0.032, 0);
}, [{ kind: 'sparkle', at: [0, 0.08, 0], colors: ['#ffe28a', '#ffd0a0'], height: 0.24, size: 0.16 }]);
export const wishCard = () => make('许愿牌', [0.16, 0.22, 0.03], (b) => { b.box(0.15, 0.14, 0.014, '#e0b57a', 0, 0.08, 0); b.box(0.11, 0.014, 0.014, '#e0b57a', 0, 0.157, 0); b.box(0.02, 0.05, 0.006, '#d9485f', 0, 0.185, 0); for (const y of [0.1, 0.075, 0.05]) b.box(0.09, 0.008, 0.004, '#7a5436', 0, y, 0.008); b.ball([0.03, 0.03, 0.008], '#d9485f', 0.05, 0.03, 0.008); }, [{ kind: 'sparkle', at: [0, 0, 0], colors: ['#ffe28a', '#ffffff'], height: 0.24, size: 0.13 }]);
const HANDY = () => [lantern(), crane(),
  make('仙女棒', [0.04, 0.36, 0.04], (b) => { b.rod(0.005, 0.005, 0.2, '#8a8a96', 0, 0.1, 0); b.rod(0.009, 0.009, 0.13, '#b9b4ac', 0, 0.26, 0); b.ball(0.03, '#fff0b0', 0, 0.33, 0, 'glow'); }, [{ kind: 'sparkle', at: [0, 0.23, 0], colors: ['#ffe28a', '#ffffff', '#ffb35c'], height: 0.22, size: 0.14 }, { kind: 'fountain', at: [0, 0.32, 0], colors: ['#ffe28a', '#ffffff'], height: 0.07, size: 0.1 }]),
  make('气球', [0.2, 0.42, 0.2], (b) => { b.rod(0.003, 0.003, 0.2, '#ffffff', 0, 0.1, 0); b.ball([0.19, 0.22, 0.19], '#ff6f91', 0, 0.31, 0, 'shiny'); b.rod(0, 0.018, 0.02, '#d9485f', 0, 0.2, 0); }),
  make('糖葫芦', [0.07, 0.36, 0.07], (b) => { b.rod(0.005, 0.005, 0.36, '#e0b57a', 0, 0.18, 0); for (let i = 0; i < 5; i++) b.ball(0.06, '#d9304a', 0, 0.13 + i * 0.051, 0, 'shiny'); }),
  make('热红酒', [0.14, 0.15, 0.1], (b) => { b.rod(0.045, 0.04, 0.1, '#d9485f', 0, 0.05, 0, 'glass'); b.rod(0.039, 0.035, 0.08, '#8a1f38', 0, 0.045, 0, 'shiny'); b.box(0.012, 0.06, 0.02, '#e9e4da', 0.06, 0.05, 0); b.rod(0.03, 0.03, 0.008, '#f0a33c', 0.02, 0.09, 0, '', [0, 0, 0.9]); }, [{ kind: 'rise', at: [0, 0.1, 0], colors: ['#fff6e6', '#ffe0d0'], height: 0.16, size: 0.05 }])];
let list = null;
export const handy = () => (list ||= HANDY());

// Food for the long table (plaza-feast.js)
const DISHES = () => {
  const plate = (b, c = '#fbf8f1', r = 0.17) => { b.rod(r, r * 0.7, 0.025, c, 0, 0.0125, 0); b.rod(r * 0.72, r * 0.72, 0.004, '#eee6d8', 0, 0.026, 0); }, ring = (n, r, f) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; f(Math.cos(a) * r, Math.sin(a) * r, a, i); } };
  const steam = (y) => [{ kind: 'rise', at: [0, y, 0], colors: ['#fff6e6', '#ffffff'], height: 0.3, size: 0.09 }];
  return [
    make('饺子', [0.34, 0.1, 0.34], (b) => { plate(b); const one = (x, z, a, y = 0.045) => { b.ball([0.085, 0.05, 0.05], '#f8eed8', x, y, z); b.box(0.07, 0.014, 0.012, '#eadcbe', x, y + 0.024, z, '', [0, -a, 0]); }; ring(8, 0.095, (x, z, a) => one(x, z, a)); ring(3, 0.035, (x, z, a) => one(x, z, a, 0.07)); }, steam(0.09)),
    make('火锅', [0.36, 0.2, 0.3], (b) => { b.rod(0.15, 0.12, 0.09, '#c9a14a', 0, 0.065, 0, 'metal'); b.rod(0.14, 0.14, 0.006, '#c8402c', 0, 0.11, 0, 'shiny'); b.rod(0.035, 0.05, 0.14, '#c9a14a', 0, 0.14, 0, 'metal'); b.rod(0.06, 0.08, 0.03, '#7a5436', 0, 0.015, 0); ring(9, 0.095, (x, z, a, i) => b.ball([0.04, 0.025, 0.04], ['#f8eed8', '#6d9a45', '#f0a33c'][i % 3], x, 0.116, z)); for (const s of [-1, 1]) b.box(0.03, 0.015, 0.06, '#7a5436', s * 0.165, 0.09, 0); }, steam(0.15)),
    make('草莓蛋糕', [0.3, 0.2, 0.3], (b) => { plate(b); b.rod(0.115, 0.115, 0.1, '#fff4ea', 0, 0.077, 0); b.rod(0.117, 0.117, 0.018, '#f2a8b4', 0, 0.075, 0); ring(8, 0.085, (x, z) => b.ball([0.032, 0.036, 0.032], '#d9304a', x, 0.142, z, 'shiny')); b.rod(0.006, 0.006, 0.06, '#7bdff2', 0, 0.157, 0); b.ball([0.014, 0.022, 0.014], '#ffc75f', 0, 0.197, 0, 'glow'); }, [{ kind: 'sparkle', at: [0, 0.14, 0], colors: ['#ffe28a', '#ffffff'], height: 0.14, size: 0.1 }]),
    make('橘子', [0.3, 0.17, 0.3], (b) => { b.rod(0.14, 0.09, 0.06, '#b9824f', 0, 0.03, 0); ring(6, 0.075, (x, z) => b.ball([0.075, 0.066, 0.075], '#f08a2c', x, 0.085, z)); b.ball([0.075, 0.066, 0.075], '#f59a3a', 0, 0.13, 0); b.box(0.03, 0.004, 0.016, '#5e8a3e', 0.012, 0.166, 0); }),
    make('烤串', [0.34, 0.07, 0.3], (b) => { b.box(0.34, 0.018, 0.22, '#7a5436', 0, 0.009, 0); for (let i = 0; i < 4; i++) { const x = -0.11 + i * 0.073; b.rod(0.004, 0.004, 0.28, '#e0b57a', x, 0.032, 0.02, '', [1.5708, 0, 0], 6); for (let k = 0; k < 4; k++) b.box(0.036, 0.026, 0.034, ['#a5552c', '#c8703a', '#8f4524', '#6d9a45'][(k + i) % 4], x, 0.034, -0.085 + k * 0.045); } }, steam(0.05)),
    make('珍珠奶茶', [0.1, 0.22, 0.1], (b) => { b.rod(0.045, 0.034, 0.13, '#d9a273', 0, 0.065, 0, 'shiny'); ring(7, 0.026, (x, z) => b.ball(0.014, '#33201a', x, 0.012, z)); b.rod(0.047, 0.047, 0.01, '#ffffff', 0, 0.135, 0); b.rod(0.007, 0.007, 0.12, '#ff6f91', 0.01, 0.17, 0, '', [0, 0, -0.12], 8); })];
};
export const TOYS = new Set(['灯笼', '千纸鹤', '许愿牌', '仙女棒', '气球'].flatMap((n) => [n, T(n)])); // nobody eats these
let food = null;
export const dishes = () => (food ||= DISHES());
