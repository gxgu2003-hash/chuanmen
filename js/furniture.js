// Furniture that comes in several styles. world.js places it; room-editor.js swaps styles and adds more pieces.
// KINDS[kind] = { name, styles: [[id, name, build(parent, params)]], params, add }
//   The first style is the original look. Every style keeps the same footprint and working height
//   (bed top, desk top, seat), so whatever lies or sits on it still fits.
//   `add: true` = can be added to the room again and again.
import * as THREE from 'three';
import { loftOf, edgesOf, stepsOf, OUT } from './loft.js';
import { B, C, S, group, mat, rng } from './kit.js';

export const COL = {
  wall: '#8b6448', wallDark: '#6e4c36', beam: '#4a3326', floor: '#8a5a3b', wood: '#b9824f', woodLight: '#d2a676',
  white: '#f3f0e9', offwhite: '#e8e2d6', black: '#2b2a2d', metal: '#9aa1a8', pink: '#f2c4cf', yellow: '#f3c13a',
  grey: '#8f969c', denim: '#4f74ab', green: '#5f9c4a', leaf: '#6fae54', soil: '#5b4031', cream: '#efe6d2',
};
const FOUR = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

/* ---------------- small helpers also used by world.js ---------------- */
export function plant(p, x, y, z, size = 1, pot = '#c97a55') {
  const g = group(p, x, y, z);
  C(g, 0.05 * size, 0.04 * size, 0.08 * size, pot, 0, 0, 0, 8);
  const r = rng(Math.round(x * 100 + z * 10));
  for (let i = 0; i < 6; i++) {
    const l = S(g, 0.045 * size, r() > 0.5 ? COL.leaf : COL.green, (r() - 0.5) * 0.06 * size, 0.1 * size + r() * 0.06 * size, (r() - 0.5) * 0.06 * size, 0);
    l.scale.set(1, 0.6, 1);
  }
  return g;
}

export function books(p, x0, y, z, len, depth = 0.18, seed = 1, rot = 0) {
  const g = group(p, x0, y, z, rot);
  const r = rng(seed);
  const pal = ['#c44d3a', '#3d6e8f', '#e3b34b', '#6c8f5a', '#efe6d2', '#8a6bbf', '#2b2a2d', '#d98c6a', '#5b8bd6'];
  let u = 0;
  while (u < len - 0.03) {
    const t = 0.02 + r() * 0.025, h = 0.16 + r() * 0.09;
    B(g, t, h, depth * (0.8 + r() * 0.2), pal[Math.floor(r() * pal.length)], u + t / 2, 0, 0, 0.003);
    u += t + 0.002;
  }
  return g;
}

/* ---------------- beds ---------------- */
function bedding(p, { w, l, h, duvet, throwColor }) {
  B(p, w + 0.04, 0.08, l * 0.72, duvet, 0, h - 0.02, l * 0.13, 0.04);
  for (const sx of [-1, 1]) B(p, w * 0.42, 0.09, 0.26, '#fbfaf6', sx * w * 0.22, h, -l / 2 + 0.2, 0.04);
  B(p, w - 0.02, 0.06, 0.52, throwColor, 0, h + 0.035, l * 0.3, 0.03);
}
function bedBox(p, o) {
  B(p, o.w, 0.22, o.l, COL.wood, 0, 0, 0, 0.02);
  B(p, o.w - 0.04, o.h - 0.22, o.l - 0.06, '#f6f3ee', 0, 0.22, 0.01, 0.04);
  B(p, o.w, 0.4, 0.05, COL.wood, 0, 0, -o.l / 2 - 0.02, 0.01);
  bedding(p, o);
}
function bedSlats(p, o) {
  const c = '#8a5a3b';
  B(p, o.w, 0.08, o.l, c, 0, 0.2, 0, 0.01);
  for (const [sx, sz] of FOUR) B(p, 0.06, sz < 0 ? 0.86 : 0.34, 0.06, c, sx * (o.w / 2 - 0.03), 0, sz * (o.l / 2 - 0.03), 0.008);
  B(p, o.w, 0.05, 0.04, c, 0, 0.8, -o.l / 2 + 0.03, 0.008);
  const n = Math.round(o.w / 0.13);
  for (let i = 1; i < n; i++) B(p, 0.025, 0.54, 0.02, c, -o.w / 2 + (o.w * i) / n, 0.27, -o.l / 2 + 0.03, 0.004);
  B(p, o.w - 0.06, o.h - 0.28, o.l - 0.12, '#f6f3ee', 0, 0.28, 0.02, 0.04);
  bedding(p, o);
}
function bedMetal(p, o) {
  const c = '#34343a';
  for (const [sx, sz] of FOUR) C(p, 0.018, 0.018, sz < 0 ? 0.95 : 0.6, c, sx * (o.w / 2 - 0.02), 0, sz * (o.l / 2 - 0.02), 8);
  for (const [z, ys] of [[-o.l / 2 + 0.02, [0.62, 0.92]], [o.l / 2 - 0.02, [0.57]]]) for (const y of ys) B(p, o.w, 0.022, 0.022, c, 0, y, z, 0.006);
  for (let i = 1; i < 6; i++) B(p, 0.012, 0.6, 0.012, c, -o.w / 2 + (o.w * i) / 6, 0.32, -o.l / 2 + 0.02, 0);
  B(p, o.w - 0.04, 0.04, o.l - 0.04, c, 0, 0.24, 0, 0.006);
  B(p, o.w - 0.06, o.h - 0.28, o.l - 0.1, '#f6f3ee', 0, 0.28, 0, 0.04);
  bedding(p, o);
}

/* ---------------- desks ---------------- */
function deskPanel(p, { w, d, h, top, legs }) {
  B(p, w, 0.035, d, top, 0, h - 0.035, 0, 0.008);
  for (const sx of [-1, 1]) B(p, 0.04, h - 0.035, d - 0.04, legs, sx * (w / 2 - 0.03), 0, 0, 0.006);
  B(p, w - 0.08, 0.08, 0.02, legs, 0, h - 0.12, -d / 2 + 0.03, 0.004);
}
function deskSteel(p, { w, d, h, top }) {
  B(p, w, 0.035, d, top, 0, h - 0.035, 0, 0.008);
  for (const [sx, sz] of FOUR) B(p, 0.03, h - 0.035, 0.03, COL.black, sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03), 0.003);
  for (const sx of [-1, 1]) B(p, 0.03, 0.03, d - 0.06, COL.black, sx * (w / 2 - 0.03), 0, 0, 0.003);
  B(p, w - 0.06, 0.03, 0.03, COL.black, 0, h - 0.066, -d / 2 + 0.03, 0.003);
}
function deskDrawers(p, { w, d, h, top, legs }) {
  B(p, w, 0.035, d, top, 0, h - 0.035, 0, 0.008);
  const cw = Math.min(0.36, w * 0.45), cx = w / 2 - cw / 2 - 0.02;
  B(p, cw, h - 0.035, d - 0.05, legs, cx, 0, 0, 0.006);
  for (let i = 0; i < 3; i++) {
    B(p, cw - 0.03, 0.2, 0.012, top, cx, 0.05 + i * 0.22, d / 2 - 0.022, 0.004);
    B(p, 0.08, 0.015, 0.02, COL.metal, cx, 0.17 + i * 0.22, d / 2 - 0.012, 0.004);
  }
  for (const sz of [-1, 1]) B(p, 0.04, h - 0.035, 0.04, legs, -w / 2 + 0.04, 0, sz * (d / 2 - 0.04), 0.004);
}

/* ---------------- seats ---------------- */
function chairRound(p) {
  C(p, 0.03, 0.22, 0.04, '#cfd2d6', 0, 0, 0, 5);
  C(p, 0.02, 0.02, 0.38, COL.metal, 0, 0.04, 0, 6);
  C(p, 0.22, 0.2, 0.08, COL.white, 0, 0.42, 0, 14);
  const back = B(p, 0.38, 0.3, 0.06, COL.white, 0, 0.5, 0.18, 0.03);
  back.rotation.x = 0.15;
}
export function woodChair(p) {
  B(p, 0.42, 0.04, 0.42, COL.wood, 0, 0.42, 0, 0.01);
  for (const [sx, sz] of FOUR) B(p, 0.035, 0.42, 0.035, COL.wood, sx * 0.18, 0, sz * 0.18, 0.004);
  B(p, 0.42, 0.42, 0.035, COL.wood, 0, 0.46, 0.19, 0.01);
  C(p, 0.18, 0.16, 0.07, '#c9b9a6', 0, 0.46, -0.02, 12);
  C(p, 0.13, 0.13, 0.02, '#e9dccb', 0, 0.5, -0.02, 12);
}
function chairOffice(p) {
  const c = '#33343a';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    B(p, 0.04, 0.03, 0.24, c, Math.sin(a) * 0.12, 0.04, Math.cos(a) * 0.12, 0.01).rotation.y = a;
    S(p, 0.024, c, Math.sin(a) * 0.23, 0.024, Math.cos(a) * 0.23, 0);
  }
  C(p, 0.022, 0.025, 0.36, COL.metal, 0, 0.06, 0, 8);
  B(p, 0.44, 0.08, 0.42, c, 0, 0.42, 0, 0.035);
  B(p, 0.4, 0.5, 0.06, c, 0, 0.52, 0.2, 0.04).rotation.x = 0.1;
  for (const sx of [-1, 1]) { B(p, 0.03, 0.17, 0.03, c, sx * 0.23, 0.48, 0.02, 0.008); B(p, 0.05, 0.025, 0.22, c, sx * 0.23, 0.65, 0.02, 0.01); }
}
function pouf(p) {
  C(p, 0.18, 0.18, 0.4, '#e9dfc9', 0, 0, 0, 12);
  C(p, 0.19, 0.19, 0.06, '#d9c6a8', 0, 0.4, 0, 12);
}

/* ---------------- bookcase: five boards, always at the same heights (things stand on them) ---------------- */
function shelfBooks(p) { for (let i = 0; i < 5; i++) books(p, -0.36, 0.08 + i * 0.36, 0.03, 0.72 - (i % 2) * 0.25, 0.2, 30 + i); }
function caseOf(side, board, back) {
  return (p) => {
    for (const sx of [-1, 1]) B(p, 0.03, 1.86, 0.28, side, sx * 0.38, 0, 0, 0.004);
    for (let i = 0; i < 5; i++) B(p, 0.74, 0.02, 0.27, board, 0, 0.06 + i * 0.36, 0, 0.003);
    B(p, 0.79, 0.03, 0.28, board, 0, 1.84, 0, 0.004);
    if (back) B(p, 0.74, 1.8, 0.015, back, 0, 0.04, -0.13, 0);
    shelfBooks(p);
  };
}
function caseLadder(p) {
  for (const [sx, sz] of FOUR) B(p, 0.022, 1.87, 0.022, COL.black, sx * 0.38, 0, sz * 0.125, 0.003);
  for (let i = 0; i < 5; i++) B(p, 0.76, 0.02, 0.26, COL.woodLight, 0, 0.06 + i * 0.36, 0, 0.003);
  for (const sz of [-1, 1]) B(p, 0.76, 0.02, 0.02, COL.black, 0, 1.85, sz * 0.125, 0.003);
  shelfBooks(p);
}

/* ---------------- rugs, lamps, plants, tables, cabinets ---------------- */
function rugRound(p) {
  C(p, 0.6, 0.6, 0.01, '#e2c39a', 0, 0, 0, 24).scale.z = 1.4;
  C(p, 0.48, 0.48, 0.002, '#d6a978', 0, 0.01, 0, 24).scale.z = 1.4;
}
function rugSquare(p) {
  B(p, 1.2, 0.01, 1.68, '#c7705a', 0, 0, 0, 0.003);
  B(p, 1.06, 0.002, 1.54, '#efe0c6', 0, 0.01, 0, 0);
  B(p, 0.96, 0.002, 1.44, '#b8604c', 0, 0.012, 0, 0);
  for (let i = -1; i <= 1; i++) B(p, 0.26, 0.002, 0.26, '#efe0c6', 0, 0.014, i * 0.44, 0).rotation.y = Math.PI / 4;
}
function rugStripes(p) {
  const c = ['#e9dfc9', '#7f9aa8', '#e9dfc9', '#d9a441'];
  for (let i = 0; i < 12; i++) B(p, 1.2, 0.01, 0.14, c[i % 4], 0, 0, -0.77 + i * 0.14, 0);
}
function lampClassic(p) {
  C(p, 0.12, 0.13, 0.03, COL.black, 0, 0, 0, 10); C(p, 0.012, 0.012, 1.5, COL.black, 0, 0.03, 0, 6);
  C(p, 0.1, 0.17, 0.2, '#f3e3c2', 0, 1.48, 0, 10);
}
function lampPaper(p) {
  for (const y of [0.02, 0.42, 0.82, 1.22, 1.62]) B(p, 0.3, 0.014, 0.3, COL.wood, 0, y, 0, 0.002);
  for (const [sx, sz] of FOUR) B(p, 0.018, 1.64, 0.018, COL.wood, sx * 0.14, 0, sz * 0.14, 0.002);
  B(p, 0.265, 1.58, 0.265, '#f8ecd2', 0, 0.03, 0, 0.004);
}
function lampTripod(p) {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, leg = C(p, 0.012, 0.012, 1.44, COL.wood, Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12, 6);
    leg.rotation.set(-Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16);
  }
  C(p, 0.17, 0.2, 0.26, '#f6f1e6', 0, 1.42, 0, 14);
}
function plantBushy(p) { plant(p, 0, 0, 0, 2.6); }
function plantTall(p) {
  C(p, 0.13, 0.1, 0.22, '#efe6d2', 0, 0, 0, 12);
  C(p, 0.015, 0.02, 0.6, '#7a5640', 0, 0.2, 0, 6);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, l = S(p, 0.12, i % 2 ? COL.leaf : COL.green, Math.cos(a) * 0.14, 0.62 + (i % 5) * 0.12, Math.sin(a) * 0.14, 0);
    l.scale.set(1, 0.45, 0.7); l.rotation.y = a;
  }
}
function plantCactus(p) {
  C(p, 0.1, 0.08, 0.14, '#b9653f', 0, 0, 0, 10);
  C(p, 0.055, 0.06, 0.42, '#5f8f5a', 0, 0.13, 0, 9); S(p, 0.055, '#5f8f5a', 0, 0.55, 0, 1);
  for (const [sx, y] of [[-1, 0.3], [1, 0.38]]) { C(p, 0.03, 0.03, 0.09, '#6d9d66', sx * 0.09, y, 0, 8).rotation.z = Math.PI / 2; C(p, 0.03, 0.03, 0.12, '#6d9d66', sx * 0.12, y + 0.03, 0, 8); }
}
function tableRound(p) {
  C(p, 0.32, 0.32, 0.03, COL.woodLight, 0, 0.52, 0, 20); C(p, 0.025, 0.03, 0.5, COL.wood, 0, 0.02, 0, 8); C(p, 0.17, 0.18, 0.025, COL.wood, 0, 0, 0, 16);
}
function tableSquare(p) {
  B(p, 0.6, 0.035, 0.6, COL.wood, 0, 0.52, 0, 0.008);
  for (const [sx, sz] of FOUR) B(p, 0.04, 0.52, 0.04, COL.wood, sx * 0.26, 0, sz * 0.26, 0.005);
  B(p, 0.5, 0.02, 0.5, COL.wood, 0, 0.16, 0, 0.004);
}
function tableGlass(p) {
  B(p, 0.62, 0.02, 0.62, mat('#d9eaf0', { transparent: true, opacity: 0.55, roughness: 0.1 }), 0, 0.53, 0, 0.004);
  for (const [sx, sz] of FOUR) B(p, 0.022, 0.53, 0.022, COL.black, sx * 0.28, 0, sz * 0.28, 0.003);
  for (const s of [-1, 1]) { B(p, 0.56, 0.022, 0.022, COL.black, 0, 0.508, s * 0.28, 0.003); B(p, 0.022, 0.022, 0.56, COL.black, s * 0.28, 0.508, 0, 0.003); }
}
const cabinet = (body, front, handle, legs) => (p) => {
  const y0 = legs ? 0.12 : 0;
  if (legs) for (const [sx, sz] of FOUR) C(p, 0.014, 0.01, 0.12, legs, sx * 0.33, 0, sz * 0.14, 8);
  B(p, 0.8, 0.78 - y0, 0.4, body, 0, y0, 0, 0.012);
  for (const sx of [-1, 1]) { B(p, 0.37, 0.7 - y0, 0.012, front, sx * 0.193, y0 + 0.04, 0.2, 0.004); B(p, 0.015, 0.12, 0.02, handle, sx * 0.04, 0.42, 0.212, 0.004); }
};

/* ---------------- sofas, closets, bedside tables, televisions ---------------- */
const sofa = (seat, cushion, legs) => (p) => {
  for (const [sx, sz] of FOUR) B(p, 0.05, 0.1, 0.05, legs, sx * 0.72, 0, sz * 0.32, 0.006);
  B(p, 1.6, 0.26, 0.8, seat, 0, 0.1, 0, 0.05);
  B(p, 1.6, 0.46, 0.2, seat, 0, 0.32, -0.3, 0.07);
  for (const sx of [-1, 1]) { B(p, 0.17, 0.46, 0.8, seat, sx * 0.72, 0.1, 0, 0.06); B(p, 0.61, 0.13, 0.56, cushion, sx * 0.315, 0.33, 0.1, 0.05); }
};
const closet = (body, front, handle) => (p) => {
  B(p, 1.2, 1.95, 0.56, body, 0, 0, 0, 0.012);
  for (const sx of [-1, 1]) { B(p, 0.57, 1.83, 0.014, front, sx * 0.293, 0.07, 0.281, 0.004); B(p, 0.018, 0.3, 0.025, handle, sx * 0.05, 0.86, 0.294, 0.004); }
};
const bedside = (body, front, legs) => (p) => {
  if (legs) for (const [sx, sz] of FOUR) C(p, 0.014, 0.01, 0.14, legs, sx * 0.17, 0, sz * 0.14, 8);
  const y = legs ? 0.14 : 0;
  B(p, 0.42, 0.48 - y, 0.36, body, 0, y, 0, 0.012);
  B(p, 0.37, 0.16, 0.012, front, 0, 0.29, 0.182, 0.004); C(p, 0.012, 0.012, 0.02, COL.metal, 0, 0.36, 0.195, 8);
};
const television = (body, front) => (p) => {
  B(p, 1.4, 0.4, 0.36, body, 0, 0, 0, 0.012);
  for (let i = -1; i <= 1; i++) B(p, 0.44, 0.28, 0.012, front, i * 0.46, 0.06, 0.181, 0.004);
  B(p, 0.3, 0.02, 0.18, COL.black, 0, 0.4, 0, 0.004); B(p, 0.05, 0.08, 0.04, COL.black, 0, 0.42, -0.02, 0.004);
  B(p, 1.1, 0.63, 0.035, COL.black, 0, 0.49, -0.02, 0.008); B(p, 1.06, 0.59, 0.004, '#23303f', 0, 0.51, 0, 0);
};

/* ---------------- stairs: 2.5 m high, stretched by room.js to the floor above (floors.js); one steps off at the back (-z) ---------------- */
const stairs = (tread, side, rail) => (p) => {
  const n = 11, w = 0.72, l = 1.76, rise = 2.5 / n, d = l / n;
  for (let i = 0; i < n; i++) B(p, w - 0.08, 0.04, d + 0.05, tread, 0, rise * (i + 1) - 0.04, l / 2 - d * (i + 0.5), 0.004);
  const len = Math.hypot(2.5, l), tilt = Math.atan2(2.5, l);
  for (const sx of [-1, 1]) {
    const s = B(p, 0.05, 0.16, len, side, sx * (w / 2 - 0.025), 1.12, 0, 0); s.rotation.x = tilt;
    const r = B(p, 0.035, 0.035, len * 0.96, rail, sx * (w / 2 - 0.025), 1.98, 0, 0); r.rotation.x = tilt;
    for (let i = 1; i < n; i += 3) B(p, 0.025, 0.8, 0.025, rail, sx * (w / 2 - 0.025), rise * i, l / 2 - d * (i + 0.2), 0);
  }
};
function spiral(p) {
  C(p, 0.045, 0.045, 2.5, COL.black, 0, 0, 0, 10);
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * 0.5 - ((n - 1 - i) / n) * Math.PI * 1.75, g = group(p, 0, (2.5 / n) * (i + 1) - 0.04, 0, a);
    B(g, 0.58, 0.04, 0.27, COL.woodLight, 0.31, 0, 0, 0.004); C(g, 0.012, 0.012, 0.8, COL.black, 0.58, 0.04, 0, 5);
    const r = B(g, 0.03, 0.03, 0.3, COL.black, 0.58, 0.83, 0, 0); r.rotation.x = 0.62;
  }
}

/* ---------------- a loft: a floor of its own inside the room, in the shape somebody drew, with its stairs (loft.js). Drawn anew for every shape, never stretched (room.js) ---------------- */
// o: loft.js (loftOf) · o.bare: edges that lie at a wall and need no railing, as `dir:at`
const loft = (deck, frame, rail, clear = false) => (p, o) => {
  const { h, shape, stairs } = loftOf(o), bare = o?.bare || [], T = 0.09, i = 0.03, edges = edgesOf(shape), { steep, n, rise, run, wide } = stepsOf(h, stairs.way), posts = new Set();
  for (const [x0, x1, z0, z1] of shape) B(p, x1 - x0, T, z1 - z0, deck, (x0 + x1) / 2, h - T, (z0 + z1) / 2, 0);
  const fence = (x0, z0, x1, z1) => { // one stretch of railing
    const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.08) return; const g = group(p, (x0 + x1) / 2, h, (z0 + z1) / 2, Math.abs(x1 - x0) > 0.01 ? 0 : Math.PI / 2), n = Math.max(1, Math.round(len / (clear ? 0.9 : 0.13)));
    B(g, len, 0.045, 0.055, rail, 0, 0.82, 0, 0); for (let i = 0; i <= n; i++) B(g, clear || !(i % n) ? 0.035 : 0.018, 0.82, clear || !(i % n) ? 0.035 : 0.018, rail, -len / 2 + (len * i) / n, 0, 0, 0);
    if (clear) B(g, len - 0.04, 0.68, 0.014, mat('#d9eaf0', { transparent: true, opacity: 0.4, roughness: 0.1 }), 0, 0.08, 0, 0);
  };
  for (const e of edges) { // beams and posts below, a railing above
    const [ox, oz] = OUT[e.dir], along = e.dir % 2, len = e.u1 - e.u0, P = (u, d) => (along ? [e.at + ox * d, u] : [u, e.at + oz * d]), mid = P((e.u0 + e.u1) / 2, -0.05);
    B(p, along ? 0.07 : len, 0.13, along ? len : 0.07, frame, mid[0], h - T - 0.13, mid[1], 0);
    const k = Math.max(1, Math.ceil(len / 2.6)); for (let q = 0; q <= k; q++) { const [x, z] = P(e.u0 + 0.05 + ((len - 0.1) * q) / k, -0.05), key = Math.round(x * 6) + ':' + Math.round(z * 6); if (!posts.has(key)) { posts.add(key); B(p, 0.08, h - T, 0.08, frame, x, 0, z, 0.004); } }
    if (bare.includes(e.dir + ':' + e.at)) continue;
    const open = stairs.dir === e.dir && Math.abs((along ? stairs.x : stairs.z) - e.at) < 0.01 ? (along ? stairs.z : stairs.x) : null, rails = open === null || open < e.u0 || open > e.u1 ? [[e.u0, e.u1]] : [[e.u0, open - wide / 2 - 0.02], [open + wide / 2 + 0.02, e.u1]];
    for (const [u0, u1] of rails) if (u1 - u0 > 0.1) fence(...P(u0 + i, -i), ...P(u1 - i, -i));
  }
  // the way up: it leaves the edge at right angles, or along it after a small landing
  const out = group(p, stairs.x, 0, stairs.z, stairs.dir * Math.PI / 2), turn = stairs.way === 'right' ? 1 : stairs.way === 'left' ? -1 : 0, m = turn ? n - 1 : n, top = h - rise * (n - m), len = run * (m - 1);
  if (turn) {
    B(out, wide, 0.06, wide, deck, 0, top - 0.06, wide / 2, 0.003); for (const x of [-1, 1]) B(out, 0.06, top - 0.06, 0.06, frame, x * (wide / 2 - 0.04), 0, wide - 0.04, 0);
    const bar = (x0, z0, x1, z1) => { const g = group(out, (x0 + x1) / 2, top, (z0 + z1) / 2, Math.abs(x1 - x0) > 0.01 ? 0 : Math.PI / 2), l = Math.hypot(x1 - x0, z1 - z0); B(g, l, 0.03, 0.03, rail, 0, 0.8, 0, 0); for (let i = 0; i < 5; i++) B(g, 0.022, 0.8, 0.022, rail, -l / 2 + (l * i) / 4, 0, 0, 0); };
    bar(-wide / 2, wide - 0.02, wide / 2, wide - 0.02); bar(-turn * (wide / 2 - 0.02), 0.02, -turn * (wide / 2 - 0.02), wide - 0.02);
  }
  const s = turn ? group(out, turn * wide / 2, 0, wide / 2, turn * Math.PI / 2) : out;
  for (let k = 1; k < m; k++) B(s, wide - 0.06, 0.035, run + (steep ? 0.07 : 0.04), deck, 0, rise * k - 0.035, len - run * (k - 0.5) + 0.01, 0.003);
  const L = Math.hypot(len, top - rise), tilt = Math.atan2(top - rise, len), sides = turn ? [turn] : [-1, 1]; // along the edge a rail only on the free side
  for (const x of [-1, 1]) B(s, 0.045, steep ? 0.09 : 0.15, L + 0.1, frame, x * (wide / 2 - 0.02), (top - rise) / 2 + rise * 0.35 - 0.05, len / 2, 0).rotation.x = tilt;
  for (const x of sides) { const q = turn ? -x : x; B(s, 0.03, 0.03, L, rail, q * (wide / 2 - 0.02), (top - rise) / 2 + rise + (steep ? 0.4 : 0.74), len / 2, 0).rotation.x = tilt; if (!steep) for (let k = 1; k < m; k += 3) B(s, 0.022, 0.74, 0.022, rail, q * (wide / 2 - 0.02), rise * k, len - run * (k - 0.5), 0); }
};

/* ---------------- catalogue ---------------- */
export const KINDS = {
  bed: { name: '床', styles: [['box', '木箱床', bedBox], ['slats', '木栏床', bedSlats], ['metal', '铁架床', bedMetal]], params: { w: 1, l: 1.9, h: 0.48, duvet: '#d8c3b0', throwColor: '#f4efe4' }, add: true },
  desk: { name: '书桌', styles: [['panel', '实木书桌', deskPanel], ['steel', '铁脚书桌', deskSteel], ['drawers', '带抽屉的书桌', deskDrawers]], params: { w: 1.1, d: 0.56, h: 0.76, top: COL.wood, legs: '#a5734a' }, add: true },
  chair: { name: '椅子', styles: [['round', '圆椅', chairRound], ['wood', '木椅', woodChair], ['office', '办公椅', chairOffice], ['pouf', '圆凳', pouf]], add: true },
  bookcase: { name: '书柜', styles: [['white', '白书柜', caseOf(COL.white, '#e7e3da', '#ebe6dc')], ['wood', '木书柜', caseOf('#9a6a44', '#b9824f', '#85583a')], ['ladder', '铁架书柜', caseLadder]], add: true },
  rug: { name: '地毯', styles: [['round', '椭圆地毯', rugRound], ['square', '花纹地毯', rugSquare], ['stripes', '条纹地毯', rugStripes]], add: true },
  lamp: { name: '落地灯', styles: [['classic', '细杆灯', lampClassic], ['paper', '纸灯笼', lampPaper], ['tripod', '三脚灯', lampTripod]], add: true },
  plant: { name: '植物', styles: [['bushy', '小盆栽', plantBushy], ['tall', '高绿植', plantTall], ['cactus', '仙人掌', plantCactus]], add: true },
  table: { name: '小桌', styles: [['round', '小圆桌', tableRound], ['square', '小方桌', tableSquare], ['glass', '玻璃桌', tableGlass]], add: true },
  cabinet: { name: '柜子', styles: [['wood', '木柜', cabinet(COL.woodLight, '#dcb68a', '#5b4031')], ['white', '白柜', cabinet(COL.white, '#ebe6dc', COL.metal)], ['green', '绿柜', cabinet('#6f8a72', '#7f9a82', '#d6b25a', '#c9a24a')]], add: true },
  sofa: { name: '沙发', styles: [['cream', '米色沙发', sofa('#e6dcc8', '#f1e9da', COL.wood)], ['green', '绿沙发', sofa('#6f8a72', '#84a086', '#5b4031')], ['brown', '棕沙发', sofa('#8a5a3b', '#a06f4c', COL.black)]], add: true },
  closet: { name: '大衣柜', styles: [['white', '白衣柜', closet(COL.white, '#ebe6dc', COL.metal)], ['wood', '木衣柜', closet(COL.woodLight, '#dcb68a', '#5b4031')], ['dark', '深色衣柜', closet('#6e4c36', '#7f5940', '#d6b25a')]], add: true },
  bedside: { name: '床头柜', styles: [['wood', '木床头柜', bedside(COL.woodLight, '#dcb68a')], ['white', '白床头柜', bedside(COL.white, '#ebe6dc')], ['legs', '细脚床头柜', bedside(COL.wood, '#c99a6c', COL.black)]], add: true },
  stairs: { name: '楼梯', styles: [['wood', '木楼梯', stairs(COL.woodLight, COL.wood, '#5b4031')], ['white', '白楼梯', stairs(COL.wood, COL.white, COL.white)], ['spiral', '旋转楼梯', spiral]] },
  loft: { name: '阁楼', styles: [['wood', '木阁楼', loft(COL.woodLight, COL.wood, '#5b4031')], ['white', '白阁楼', loft(COL.woodLight, COL.white, COL.white)], ['glass', '玻璃栏杆', loft('#b9824f', COL.black, COL.black, true)]], add: true },
  tv: { name: '电视', styles: [['wood', '木柜电视', television(COL.woodLight, '#dcb68a')], ['white', '白柜电视', television(COL.white, '#ebe6dc')], ['dark', '黑柜电视', television('#3a3a3e', '#4a4a50')]], add: true },
};

export function buildKind(parent, kind, style, params) {
  const k = KINDS[kind];
  (k.styles.find((s) => s[0] === style) || k.styles[0])[2](parent, { ...k.params, ...params });
}
