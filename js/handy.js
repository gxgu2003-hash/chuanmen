// Ready-made things to carry in one's hands, and what is made at the New Year stalls (stalls.js). Shapes as in ornaments.js.
import { maker } from './ornaments.js';
import { cleanFx } from './fx.js';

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
