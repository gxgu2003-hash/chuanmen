// The furniture people can put in a place. Every piece stands on y = 0, centred, and its front faces +z.
// { name, group, size: [w, h, d], color, build(g, color), top?, wall?, y? }
//   top   small enough to stand on other furniture
//   wall  hangs on a wall; y = height of its bottom edge when first placed
import * as THREE from 'three';
import { B, C, S, group } from './kit.js';

const WOOD = '#b98a5e', DARK = '#8b6b4a', WHITE = '#f6f1e7', GREY = '#8d8a86', INK = '#3b3836', LEAF = '#7fa35b';
const legs = (g, w, d, h, c, t = 0.045) => { for (const x of [-1, 1]) for (const z of [-1, 1]) B(g, t, h, t, c, x * (w / 2 - t), 0, z * (d / 2 - t)); };
const leaves = (g, y, r, c, n = 7) => { for (let i = 0; i < n; i++) { const a = i * 2.4, q = r * (0.35 + (i % 3) * 0.25); S(g, r * 0.55, c, Math.cos(a) * q, y + (i % 4) * r * 0.35, Math.sin(a) * q, 0); } };
const tilt = (m, x = 0, y = 0, z = 0) => { m.rotation.set(x, y, z); return m; };

export const GROUPS = ['卧室', '桌椅', '收纳', '厨房', '工作和爱好', '小东西', '墙上', '院子'];
export const CATALOG = {
  bed: { name: '床', group: '卧室', size: [1.5, 0.95, 2.05], color: '#9db4c0', build(g, c) {
    B(g, 1.5, 0.28, 2.0, WOOD, 0, 0.06, 0); B(g, 1.5, 0.95, 0.07, DARK, 0, 0, -1.0);
    B(g, 1.42, 0.2, 1.92, WHITE, 0, 0.32, 0.02, 0.06); B(g, 1.48, 0.12, 1.3, c, 0, 0.44, 0.34, 0.05);
    for (const x of [-0.36, 0.36]) B(g, 0.58, 0.13, 0.36, WHITE, x, 0.5, -0.72, 0.06); } },
  sofa: { name: '沙发', group: '卧室', size: [1.8, 0.8, 0.85], color: '#d08c60', build(g, c) {
    B(g, 1.8, 0.3, 0.85, c, 0, 0.1, 0, 0.05); B(g, 1.8, 0.45, 0.22, c, 0, 0.35, -0.31, 0.07);
    for (const x of [-0.8, 0.8]) B(g, 0.2, 0.5, 0.85, c, x, 0.1, 0, 0.06);
    for (const x of [-0.35, 0.35]) B(g, 0.66, 0.14, 0.58, c, x, 0.38, 0.08, 0.05); legs(g, 1.7, 0.75, 0.1, DARK); } },
  rug: { name: '地毯', group: '卧室', size: [1.8, 0.02, 1.2], color: '#c97b63', build(g, c) {
    B(g, 1.8, 0.012, 1.2, c, 0, 0.002, 0, 0.004); B(g, 1.6, 0.014, 1.0, WHITE, 0, 0.003, 0, 0.004); B(g, 1.5, 0.016, 0.9, c, 0, 0.004, 0, 0.004); } },
  floorlamp: { name: '落地灯', group: '卧室', size: [0.4, 1.5, 0.4], color: '#f2d9a0', build(g, c) {
    C(g, 0.14, 0.16, 0.03, INK); C(g, 0.015, 0.015, 1.2, INK, 0, 0.03); C(g, 0.13, 0.2, 0.28, glow(c), 0, 1.2, 0, 14); } },
  desk: { name: '书桌', group: '桌椅', size: [1.3, 0.74, 0.65], color: WOOD, build(g, c) {
    B(g, 1.3, 0.04, 0.65, c, 0, 0.7, 0); legs(g, 1.26, 0.6, 0.7, c); B(g, 0.36, 0.3, 0.55, c, 0.42, 0.4, 0); B(g, 0.1, 0.02, 0.02, INK, 0.42, 0.55, 0.285); } },
  table: { name: '圆桌', group: '桌椅', size: [1.0, 0.74, 1.0], color: WOOD, build(g, c) {
    C(g, 0.5, 0.5, 0.04, c, 0, 0.7, 0, 24); C(g, 0.05, 0.07, 0.7, c); C(g, 0.26, 0.3, 0.04, c); } },
  longtable: { name: '长桌', group: '桌椅', size: [1.8, 0.75, 0.85], color: WOOD, build(g, c) { B(g, 1.8, 0.05, 0.85, c, 0, 0.7, 0); legs(g, 1.74, 0.8, 0.7, c, 0.07); } },
  coffeetable: { name: '茶几', group: '桌椅', size: [0.95, 0.38, 0.5], color: WOOD, build(g, c) { B(g, 0.95, 0.04, 0.5, c, 0, 0.34, 0); B(g, 0.85, 0.02, 0.42, c, 0, 0.13, 0); legs(g, 0.92, 0.47, 0.34, c); } },
  chair: { name: '椅子', group: '桌椅', size: [0.44, 0.85, 0.46], color: '#c9a27a', build(g, c) {
    B(g, 0.44, 0.05, 0.44, c, 0, 0.42, 0); legs(g, 0.42, 0.42, 0.42, c, 0.04); B(g, 0.44, 0.22, 0.03, c, 0, 0.63, -0.2); for (const x of [-0.19, 0.19]) B(g, 0.035, 0.38, 0.03, c, x, 0.47, -0.2); } },
  officechair: { name: '转椅', group: '桌椅', size: [0.6, 1.0, 0.6], color: '#5d6d7e', build(g, c) {
    for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; B(g, 0.05, 0.04, 0.28, INK, Math.sin(a) * 0.14, 0.03, Math.cos(a) * 0.14).rotation.y = a; }
    C(g, 0.03, 0.03, 0.36, INK, 0, 0.06); B(g, 0.5, 0.09, 0.48, c, 0, 0.42, 0, 0.04); B(g, 0.46, 0.48, 0.07, c, 0, 0.54, -0.22, 0.03); } },
  bookshelf: { name: '书柜', group: '收纳', size: [0.9, 1.8, 0.32], color: WOOD, build(g, c) {
    for (const x of [-0.435, 0.435]) B(g, 0.03, 1.8, 0.32, c, x, 0, 0); B(g, 0.86, 1.8, 0.02, DARK, 0, 0, -0.15);
    for (let i = 0; i < 6; i++) B(g, 0.86, 0.025, 0.31, c, 0, 0.03 + i * 0.349, 0);
    const P = ['#c8553d', '#5f7f8c', '#e0b457', '#7fa35b', '#efe6d5', '#8b5e6b'];
    for (let s = 1; s < 5; s += 1) for (let i = 0; i < 6 - s; i++) B(g, 0.035, 0.2 + ((i * 7 + s) % 4) * 0.018, 0.17, P[(i + s * 2) % 6], -0.39 + i * 0.042, 0.055 + s * 0.349, -0.04, 0.003); } },
  dresser: { name: '斗柜', group: '收纳', size: [0.9, 0.85, 0.45], color: '#e6d5b8', build(g, c) {
    B(g, 0.9, 0.8, 0.45, c, 0, 0.05, 0); for (let i = 0; i < 3; i++) { B(g, 0.82, 0.22, 0.02, WHITE, 0, 0.09 + i * 0.25, 0.225); for (const x of [-0.2, 0.2]) S(g, 0.018, DARK, x, 0.2 + i * 0.25, 0.245); } } },
  wardrobe: { name: '衣柜', group: '收纳', size: [1.1, 1.95, 0.58], color: '#d9c2a3', build(g, c) {
    B(g, 1.1, 1.9, 0.56, c, 0, 0.05, 0); for (const x of [-0.27, 0.27]) { B(g, 0.51, 1.76, 0.02, WHITE, x, 0.12, 0.28); B(g, 0.02, 0.2, 0.02, DARK, x > 0 ? 0.05 : -0.05, 0.95, 0.3); } } },
  cubby: { name: '格子柜', group: '收纳', size: [1.2, 0.8, 0.36], color: WHITE, build(g, c) {
    for (const y of [0, 0.385, 0.77]) B(g, 1.2, 0.03, 0.36, c, 0, y, 0); for (const x of [-0.585, -0.195, 0.195, 0.585]) B(g, 0.03, 0.8, 0.36, c, x, 0, 0); B(g, 1.18, 0.78, 0.015, '#e2d8c6', 0, 0.01, -0.17); } },
  fridge: { name: '冰箱', group: '厨房', size: [0.65, 1.7, 0.65], color: '#dfe6e2', build(g, c) {
    B(g, 0.65, 1.7, 0.6, c, 0, 0, -0.02, 0.03); B(g, 0.62, 1.05, 0.03, c, 0, 0.04, 0.29); B(g, 0.62, 0.55, 0.03, c, 0, 1.12, 0.29); for (const [y, l] of [[0.65, 0.35], [1.17, 0.25]]) B(g, 0.025, l, 0.03, GREY, -0.25, y, 0.32); } },
  counter: { name: '料理台', group: '厨房', size: [1.2, 0.9, 0.6], color: '#a9b89a', build(g, c) {
    B(g, 1.2, 0.86, 0.56, c, 0, 0, 0); B(g, 1.24, 0.04, 0.62, WHITE, 0, 0.86, 0); for (const x of [-0.4, 0, 0.4]) { B(g, 0.37, 0.7, 0.02, WHITE, x, 0.08, 0.28); B(g, 0.1, 0.015, 0.02, GREY, x, 0.7, 0.3); } } },
  stove: { name: '灶台', group: '厨房', size: [0.6, 0.92, 0.6], color: '#e9e4da', build(g, c) {
    B(g, 0.6, 0.88, 0.6, c, 0, 0, 0); B(g, 0.6, 0.02, 0.6, INK, 0, 0.88, 0); for (const x of [-0.14, 0.14]) for (const z of [-0.14, 0.14]) C(g, 0.08, 0.08, 0.015, GREY, x, 0.9, z, 14); B(g, 0.46, 0.36, 0.02, INK, 0, 0.2, 0.3); } },
  sink: { name: '水槽', group: '厨房', size: [0.7, 1.1, 0.6], color: '#a9b89a', build(g, c) {
    B(g, 0.7, 0.84, 0.56, c, 0, 0, 0); B(g, 0.74, 0.05, 0.62, WHITE, 0, 0.84, 0); B(g, 0.48, 0.02, 0.36, '#b9c4c4', 0, 0.885, 0.04); C(g, 0.015, 0.015, 0.22, GREY, 0, 0.89, -0.2); B(g, 0.03, 0.03, 0.16, GREY, 0, 1.09, -0.13); } },
  tv: { name: '电视', group: '工作和爱好', size: [1.05, 0.68, 0.22], color: INK, top: true, build(g, c) { B(g, 0.45, 0.02, 0.22, c); B(g, 0.06, 0.1, 0.04, c); B(g, 1.05, 0.6, 0.04, c, 0, 0.08, 0); B(g, 1.0, 0.55, 0.01, '#6f8fa0', 0, 0.105, 0.022); } },
  computer: { name: '电脑', group: '工作和爱好', size: [0.6, 0.45, 0.42], color: WHITE, top: true, build(g, c) {
    B(g, 0.2, 0.015, 0.16, GREY, 0, 0, -0.1); B(g, 0.04, 0.14, 0.03, GREY, 0, 0, -0.12); B(g, 0.58, 0.35, 0.03, INK, 0, 0.1, -0.1); B(g, 0.54, 0.31, 0.01, '#8fb8c9', 0, 0.12, -0.083); B(g, 0.42, 0.02, 0.14, c, 0, 0, 0.12); } },
  laptop: { name: '笔记本电脑', group: '工作和爱好', size: [0.34, 0.24, 0.3], color: '#c9cbcc', top: true, build(g, c) { B(g, 0.34, 0.015, 0.23, c, 0, 0, 0.03, 0.004); B(g, 0.29, 0.005, 0.1, INK, 0, 0.014, 0.0, 0.002); const s = group(g, 0, 0.015, -0.085); s.rotation.x = -0.25; B(s, 0.34, 0.22, 0.012, c, 0, 0, 0, 0.004); B(s, 0.31, 0.19, 0.004, '#8fb8c9', 0, 0.015, 0.008, 0.002); } },
  printer3d: { name: '3D 打印机', group: '工作和爱好', size: [0.4, 0.45, 0.4], color: WHITE, top: true, build(g, c) {
    B(g, 0.4, 0.07, 0.4, c); for (const x of [-0.18, 0.18]) B(g, 0.03, 0.38, 0.03, GREY, x, 0.07, -0.05); B(g, 0.4, 0.03, 0.04, GREY, 0, 0.42, -0.05); B(g, 0.34, 0.02, 0.03, GREY, 0, 0.25, -0.05); B(g, 0.07, 0.09, 0.07, '#f19e4a', 0.04, 0.2, -0.01); B(g, 0.26, 0.012, 0.26, INK, 0, 0.09, 0); C(g, 0.04, 0.05, 0.07, '#f19e4a', 0.04, 0.1, 0, 8); } },
  sewing: { name: '缝纫机', group: '工作和爱好', size: [0.42, 0.32, 0.2], color: '#e8b4a0', top: true, build(g, c) { B(g, 0.42, 0.06, 0.18, c); B(g, 0.1, 0.22, 0.13, c, 0.14, 0.06, 0); B(g, 0.38, 0.09, 0.12, c, 0, 0.22, 0, 0.03); B(g, 0.02, 0.14, 0.02, GREY, -0.15, 0.08, 0); tilt(C(g, 0.045, 0.045, 0.02, GREY, 0.2, 0.2, 0, 12), 0, 0, Math.PI / 2); } },
  easel: { name: '画架', group: '工作和爱好', size: [0.7, 1.5, 0.6], color: WOOD, build(g, c) {
    for (const x of [-0.24, 0.24]) tilt(B(g, 0.035, 1.45, 0.035, c, x, 0, 0.08), -0.12, 0, x > 0 ? 0.1 : -0.1); tilt(B(g, 0.035, 1.4, 0.035, c, 0, 0, -0.18), 0.16); B(g, 0.6, 0.03, 0.07, c, 0, 0.6, 0.12); tilt(B(g, 0.56, 0.7, 0.025, WHITE, 0, 0.63, 0.1), -0.12); tilt(S(g, 0.12, '#f19e4a', 0.05, 1.05, 0.115, 1), -0.12).scale.z = 0.1; } },
  guitar: { name: '吉他', group: '工作和爱好', size: [0.4, 1.05, 0.25], color: '#c9803f', build(g, c) {
    const t = group(g); t.rotation.x = -0.14; tilt(C(t, 0.19, 0.19, 0.09, c, 0, 0.17, 0.03, 16), Math.PI / 2); tilt(C(t, 0.14, 0.14, 0.09, c, 0, 0.42, 0.03, 16), Math.PI / 2); tilt(C(t, 0.05, 0.05, 0.005, INK, 0, 0.33, 0.08, 14), Math.PI / 2);
    B(t, 0.05, 0.5, 0.025, DARK, 0, 0.48, 0.07); B(t, 0.08, 0.13, 0.025, INK, 0, 0.96, 0.07); tilt(B(g, 0.03, 0.6, 0.03, INK, 0, 0, -0.1), 0.15); } },
  piano: { name: '电子琴', group: '工作和爱好', size: [1.3, 0.85, 0.35], color: INK, build(g, c) { B(g, 1.3, 0.1, 0.34, c, 0, 0.7, 0); B(g, 1.2, 0.02, 0.15, WHITE, 0, 0.795, 0.08, 0.004); for (let i = 0; i < 20; i++) if (![2, 6].includes(i % 7)) B(g, 0.028, 0.02, 0.09, INK, -0.55 + i * 0.058, 0.81, 0.05, 0.003); for (const x of [-0.5, 0.5]) { B(g, 0.05, 0.7, 0.05, c, x); B(g, 0.06, 0.04, 0.34, c, x); } } },
  desklamp: { name: '台灯', group: '小东西', size: [0.24, 0.42, 0.24], color: '#f2d9a0', top: true, build(g, c) { C(g, 0.08, 0.09, 0.02, DARK); C(g, 0.012, 0.012, 0.24, DARK, 0, 0.02); C(g, 0.07, 0.12, 0.16, glow(c), 0, 0.25, 0, 14); } },
  plant: { name: '盆栽', group: '小东西', size: [0.45, 0.8, 0.45], color: '#c97b63', top: true, build(g, c) { C(g, 0.15, 0.11, 0.24, c, 0, 0, 0, 12); C(g, 0.13, 0.13, 0.01, DARK, 0, 0.235); C(g, 0.012, 0.018, 0.3, DARK, 0, 0.24); leaves(g, 0.5, 0.2, LEAF); } },
  succulent: { name: '小多肉', group: '小东西', size: [0.14, 0.15, 0.14], color: WHITE, top: true, build(g, c) { C(g, 0.06, 0.045, 0.08, c, 0, 0, 0, 10); leaves(g, 0.1, 0.05, '#8fb59a', 6); } },
  books: { name: '一摞书', group: '小东西', size: [0.24, 0.16, 0.18], color: '#5f7f8c', top: true, build(g, c) { [c, '#e0b457', WHITE, '#c8553d'].forEach((k, i) => { B(g, 0.22 - i * 0.012, 0.035, 0.16, k, 0, i * 0.037, 0, 0.004).rotation.y = (i % 2 ? 0.12 : -0.06) * i; }); } },
  box: { name: '纸箱', group: '小东西', size: [0.4, 0.3, 0.32], color: '#c9a27a', top: true, build(g, c) { B(g, 0.4, 0.3, 0.32, c); B(g, 0.06, 0.004, 0.32, '#e6d5b8', 0, 0.299, 0, 0); } },
  cat: { name: '猫', group: '小东西', size: [0.2, 0.36, 0.42], color: '#e0a567', top: true, build(g, c) {
    B(g, 0.17, 0.2, 0.24, c, 0, 0, -0.02, 0.07); B(g, 0.17, 0.15, 0.15, c, 0, 0.17, 0.08, 0.05); for (const x of [-0.05, 0.05]) { C(g, 0.001, 0.03, 0.06, c, x, 0.31, 0.08, 4); S(g, 0.012, INK, x * 0.8, 0.255, 0.155); B(g, 0.045, 0.05, 0.1, WHITE, x, 0, 0.12, 0.02); } S(g, 0.01, '#d98880', 0, 0.23, 0.16); tilt(C(g, 0.018, 0.022, 0.24, c, 0.1, 0.01, -0.12, 6), -1.2, 0, 0.3); } },
  dog: { name: '狗', group: '小东西', size: [0.24, 0.5, 0.6], color: '#c9a27a', build(g, c) {
    B(g, 0.2, 0.2, 0.42, c, 0, 0.17, 0, 0.07); for (const x of [-0.06, 0.06]) for (const z of [-0.14, 0.14]) B(g, 0.055, 0.2, 0.055, c, x, 0, z, 0.02); B(g, 0.17, 0.17, 0.17, c, 0, 0.32, 0.23, 0.05); B(g, 0.09, 0.07, 0.1, WHITE, 0, 0.33, 0.34, 0.03); S(g, 0.018, INK, 0, 0.39, 0.39); for (const x of [-0.09, 0.09]) { B(g, 0.03, 0.12, 0.08, DARK, x, 0.36, 0.21, 0.012); S(g, 0.014, INK, x * 0.5, 0.43, 0.315); } tilt(C(g, 0.015, 0.025, 0.2, c, 0, 0.33, -0.22, 6), -0.6); } },
  window: { name: '窗户', group: '墙上', size: [1.1, 1.0, 0.08], color: WHITE, wall: true, y: 0.95, build(g, c) { B(g, 1.0, 0.9, 0.02, glow('#cfe6f2', 0.5), 0, 0.05, 0.01); for (const y of [0, 0.475, 0.94]) B(g, 1.1, 0.06, 0.06, c, 0, y, 0.03); for (const x of [-0.52, 0, 0.52]) B(g, 0.06, 1.0, 0.06, c, x, 0, 0.03); } },
  door: { name: '门', group: '墙上', size: [0.9, 2.05, 0.08], color: DARK, wall: true, y: 0, build(g, c) { B(g, 0.96, 2.08, 0.05, WHITE, 0, 0, 0.02); B(g, 0.84, 2.0, 0.05, c, 0, 0, 0.04); for (const y of [0.2, 1.1]) B(g, 0.6, 0.7, 0.02, WOOD, 0, y, 0.065); S(g, 0.035, '#e0b457', 0.33, 1.0, 0.09); } },
  frame: { name: '挂画', group: '墙上', size: [0.6, 0.45, 0.04], color: '#f19e4a', wall: true, y: 1.25, build(g, c) { B(g, 0.6, 0.45, 0.03, DARK, 0, 0, 0.015); B(g, 0.52, 0.37, 0.01, WHITE, 0, 0.04, 0.032, 0); const s = S(g, 0.09, c, 0.08, 0.25, 0.04); s.scale.z = 0.1; B(g, 0.52, 0.12, 0.006, LEAF, 0, 0.04, 0.038, 0); } },
  pegboard: { name: '洞洞板', group: '墙上', size: [1.0, 0.7, 0.06], color: WHITE, wall: true, y: 1.05, build(g, c) { B(g, 1.0, 0.7, 0.025, c, 0, 0, 0.012); for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) B(g, 0.015, 0.015, 0.004, GREY, -0.42 + i * 0.12, 0.1 + j * 0.12, 0.026, 0); B(g, 0.5, 0.02, 0.1, WOOD, -0.15, 0.25, 0.07); } },
  wallshelf: { name: '壁架', group: '墙上', size: [0.9, 0.1, 0.24], color: WOOD, wall: true, y: 1.3, build(g, c) { B(g, 0.9, 0.03, 0.22, c, 0, 0.07, 0.11); for (const x of [-0.34, 0.34]) B(g, 0.03, 0.08, 0.16, INK, x, 0, 0.09); } },
  clock: { name: '挂钟', group: '墙上', size: [0.32, 0.32, 0.05], color: '#c8553d', wall: true, y: 1.55, build(g, c) { tilt(C(g, 0.16, 0.16, 0.03, c, 0, 0.145, 0.015, 24), Math.PI / 2); tilt(C(g, 0.135, 0.135, 0.01, WHITE, 0, 0.155, 0.034, 24), Math.PI / 2); B(g, 0.012, 0.1, 0.006, INK, 0, 0.16, 0.042, 0); B(g, 0.07, 0.012, 0.006, INK, 0.035, 0.155, 0.042, 0); } },
  bed_veg: { name: '菜地', group: '院子', size: [1.6, 0.4, 0.9], color: LEAF, build(g, c) { B(g, 1.6, 0.18, 0.9, WOOD); B(g, 1.5, 0.03, 0.8, '#6b4f3a', 0, 0.17, 0); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) leaves(g, 0.23, 0.08, (i + j) % 4 ? c : '#a3bf6c', 4), g.children.slice(-4).forEach((m) => { m.position.x += -0.6 + i * 0.3; m.position.z += -0.26 + j * 0.26; }); } },
  tree: { name: '树', group: '院子', size: [1.5, 2.7, 1.5], color: LEAF, build(g, c) { C(g, 0.08, 0.14, 1.2, DARK, 0, 0, 0, 8); S(g, 0.62, c, 0, 1.75, 0); S(g, 0.45, c, 0.38, 1.5, 0.15); S(g, 0.42, c, -0.38, 1.55, -0.1); S(g, 0.4, c, 0.05, 2.25, 0); } },
  flowers: { name: '花丛', group: '院子', size: [0.7, 0.4, 0.5], color: '#e58f8f', build(g, c) { leaves(g, 0.1, 0.24, LEAF, 8); for (let i = 0; i < 7; i++) S(g, 0.045, i % 3 ? c : '#f2d479', Math.cos(i * 2.4) * 0.2, 0.3 + (i % 3) * 0.035, Math.sin(i * 2.4) * 0.16, 0); } },
  bench: { name: '长椅', group: '院子', size: [1.3, 0.8, 0.5], color: WOOD, build(g, c) { for (const z of [-0.12, 0.02, 0.16]) B(g, 1.3, 0.03, 0.12, c, 0, 0.42, z); for (const y of [0.55, 0.7]) B(g, 1.3, 0.1, 0.03, c, 0, y, -0.22); for (const x of [-0.55, 0.55]) { B(g, 0.05, 0.42, 0.4, INK, x); B(g, 0.05, 0.4, 0.04, INK, x, 0.42, -0.2); } } },
  mailbox: { name: '信箱', group: '院子', size: [0.25, 1.1, 0.4], color: '#c8553d', build(g, c) { B(g, 0.07, 0.8, 0.07, DARK); B(g, 0.22, 0.22, 0.38, c, 0, 0.8, 0, 0.06); B(g, 0.02, 0.12, 0.05, '#f2d479', 0.12, 0.92, 0); } },
};
function glow(color, k = 0.45) { return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.8, flatShading: true }); }

export const SWATCHES = ['#b98a5e', '#8b6b4a', '#e6d5b8', '#f6f1e7', '#3b3836', '#c8553d', '#f19e4a', '#e0b457', '#7fa35b', '#a9b89a', '#9db4c0', '#5f7f8c', '#e8b4a0', '#8b5e6b'];

export function buildFurniture(type, color) {
  const def = CATALOG[type], g = new THREE.Group();
  if (def) def.build(g, /^#[0-9a-f]{6}$/i.test(color || '') ? color : def.color);
  return g;
}

// Kinds of places, each with a size, colours and a few pieces to start from: [type, x, z, quarter turns, wall?]
export const PLACE_TYPES = {
  home: { name: '家', w: 5, d: 4, h: 2.5, wall: '#efe3cf', floor: '#c9a27a', start: [['bed', -1.6, -0.9, 0], ['desk', 1.6, -1.6, 0], ['chair', 1.5, -0.95, 2], ['bookshelf', 0.3, -1.8, 0], ['rug', 0.6, 0.6, 0], ['window', 1.5, 0, 0, 0], ['door', 0, 1.1, 0, 3]] },
  garden: { name: '菜园', w: 7, d: 6, h: 1, wall: '#d9c2a3', floor: '#a9bf83', outdoor: true, start: [['bed_veg', -1.7, -1.4, 0], ['bed_veg', 0.3, -1.4, 0], ['tree', 2.5, -2, 0], ['bench', -1.6, 1.3, 0], ['mailbox', 2.8, 2.2, 0]] },
  studio: { name: '工作室', w: 5.5, d: 4.5, h: 2.7, wall: '#f1ece2', floor: '#b8a68f', start: [['longtable', 0, 0, 0], ['easel', -2, -1.3, 1], ['cubby', 1.7, -2, 0], ['pegboard', 0, 0, 0, 0], ['window', 0, -0.5, 0, 1]] },
  office: { name: '公司', w: 5, d: 4, h: 2.7, wall: '#e4e8e6', floor: '#a7aaa8', start: [['desk', 0, -1, 0], ['officechair', 0, -0.35, 2], ['plant', -2.1, -1.6, 0], ['window', 0, 0, 0, 0]] },
  shop: { name: '小店', w: 5.5, d: 4, h: 2.8, wall: '#f3dcc8', floor: '#d8c4a6', start: [['counter', 1.3, 0.6, 0], ['cubby', -1.6, -1.75, 0], ['table', -1.3, 0.7, 0], ['door', 0, 0.6, 0, 3]] },
  empty: { name: '自己来', w: 4, d: 4, h: 2.5, wall: '#efe8da', floor: '#c9b08c', start: [] },
};
