// Things that move: a merry-go-round turns, a pendulum swings. The owner says it in words, the AI decides what moves and how
// (adjust.js, from-photos.js), and here it is only carried out. moves (at most 8) = [{ parts, how, axis, at, speed, by, phase, tap }]
//   parts: numbers of the shapes of the piece that move, [] for all of it. A shape in several moves does all of them, the first one outermost.
//   how: 'spin' turns round and round · 'swing' to and fro, by degrees · 'slide' there and back, by metres · 'grow' larger and back, by a share · 'blink' on and off
//   axis: 'x' | 'y' | 'z' · at: the point it turns around, in the piece's own metres · speed: rounds a minute · phase: 0 to 1 · tap: only after a tap, until the next
import * as THREE from 'three';
import { bakeStatic } from './kit.js';
import { stepFx } from './fx.js';

const HOW = ['spin', 'swing', 'slide', 'grow', 'blink'], num = (v, d, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d), r3 = (v) => Math.round(v * 1000) / 1000;
const MOST = { swing: 170, slide: 2, grow: 1 };
// count: how many shapes there are · at: from their old numbers to the ones they have now
export function cleanMoves(list, count = 0, at = (i) => i) {
  return (Array.isArray(list) ? list : []).slice(0, 8).flatMap((m) => {
    if (!m || !HOW.includes(m.how)) return [];
    const asked = Array.isArray(m.parts) ? m.parts : [], parts = [...new Set(asked.map(at).filter((i) => Number.isInteger(i) && i >= 0 && i < count))];
    if (asked.length && !parts.length) return [];
    const most = MOST[m.how] || 0, by = num(m.by, 0, -most, most); if (most && !by) return [];
    return [{ parts, how: m.how, axis: ['x', 'y', 'z'].includes(m.axis) ? m.axis : 'y', at: [0, 1, 2].map((i) => r3(num(m.at?.[i], 0, -5, 5))), speed: r3(num(m.speed, 6, -90, 90)) || 6, ...(most ? { by: r3(by) } : {}), ...(num(m.phase, 0, 0, 1) ? { phase: r3(num(m.phase, 0, 0, 1)) } : {}), ...(m.tap ? { tap: true } : {}) }];
  });
}
const AXIS = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }, A = new THREE.Matrix4(), B = new THREE.Matrix4();
function pose(node, m, clock) { // one move at one moment, around its point
  const turn = (clock * m.speed) / 60 + (m.phase || 0), wave = Math.sin(turn * Math.PI * 2), there = (1 - Math.cos(turn * Math.PI * 2)) / 2, axis = AXIS[m.axis];
  if (m.how === 'blink') { node.visible = turn - Math.floor(turn) < 0.5; return; }
  if (m.how === 'spin') A.makeRotationAxis(axis, turn * Math.PI * 2); else if (m.how === 'swing') A.makeRotationAxis(axis, (m.by * Math.PI / 180) * wave);
  else if (m.how === 'slide') A.makeTranslation(...axis.clone().multiplyScalar(m.by * there).toArray()); else { const k = Math.max(0.05, 1 + m.by * there); A.makeScale(k, k, k); }
  const [x, y, z] = m.at; node.matrix.makeTranslation(x, y, z).multiply(A).multiply(B.makeTranslation(-x, -y, -z)); node.matrixWorldNeedsUpdate = true;
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const live = new Set();
export function stepMoving(dt) { stepFx(dt); for (const m of live) m.step(dt); }
// holder: the group with everything in it, in the order of the shapes. Afterwards what moves hangs below groups of its own.
export function setMoving(holder, moves) {
  const all = [...holder.children], nodes = new Map(), run = [];
  all.forEach((o, i) => {
    let up = holder, name = '';
    moves.forEach((m, k) => {
      if (m.parts.length && !m.parts.includes(i)) return;
      name += k + ',';
      if (!nodes.has(name)) { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.userData.noBake = true; up.add(g); nodes.set(name, g); run.push({ node: g, m }); }
      up = nodes.get(name);
    });
    if (up !== holder) up.add(o);
  });
  holder.updateMatrixWorld(true);
  let clock = 0, tapped = 0, on = false;
  const show = (a, b) => { for (const r of run) pose(r.node, r.m, r.m.tap ? b : a); };
  const inScene = () => { let n = holder; while (n.parent) { if (!n.visible) return false; n = n.parent; } return n.isScene; };
  show(0, 0);
  const self = {
    tap: moves.some((m) => m.tap), toggle() { on = !on; },
    step(dt) { if (!inScene()) return; if (!calm) clock += dt; if (on) tapped += dt; show(clock, tapped); },
    bake() { for (const r of run) bakeStatic(r.node); },
    rest(fn) { // measured as it stands when nothing moves
      show(0, 0); for (const r of run) r.node.visible = true; holder.updateMatrixWorld(true);
      try { return fn(); } finally { show(clock, tapped); holder.updateMatrixWorld(true); }
    },
    end() { live.delete(self); }, // the shapes go with their holder
    undo() { live.delete(self); for (const o of all) holder.add(o); for (const r of run) r.node.removeFromParent(); },
  };
  live.add(self);
  return self;
}
