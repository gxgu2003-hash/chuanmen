// A new member's first house and every further scene, for all ways of making one (setup.js): put together here, or by the AI
// from photos or words.
// Everything becomes a house in the format of own-room.js. Furniture that is not wanted is still in the house, only put away
// (room.js: off), so it can be taken out again in 编辑房间.
// Plan: x runs east, z runs south, metres. A piece's back is on its -z side, so r says which way its front looks.
import { r3 } from './room.js';

export const SIZES = { small: { w: 2.8, l: 3.4, h: 2.5 }, medium: { w: 3.6, l: 4.2, h: 2.6 }, large: { w: 4.8, l: 5.2, h: 2.8 } };
export const WALLS = ['#f1e8d6', '#ffffff', '#e8d3c0', '#cfdccb', '#c9d8e4', '#ead1d3', '#b98f6b', '#5f6b73'];
export const FLOORS = [['boards', '#b98457'], ['boards', '#d9b98c'], ['boards', '#7a5236'], ['tiles', '#e9e4da'], ['tiles', '#cf8f6a'], ['plain', '#cbbfae']]
  .map(([kind, color]) => (kind === 'plain' ? color : { kind, color }));

const IN = { north: 0, west: Math.PI / 2, east: -Math.PI / 2, south: Math.PI }; // how something on a wall is turned
const front = (r) => [Math.sin(r), Math.cos(r)];
const WALL_IDS = Object.keys(IN);
const LOW = ['east', 'north', 'west', 'south'], TALL = ['north', 'west', 'east', 'south']; // the south and east walls are nearest to the camera

// Placed in this order. size: [width, height, depth] · walls: where it may stand, best first · hang: height of its lower edge
// own: furniture.js · keep: pieces of the cottage (world.js), [id, on what, x, y, z, r] · more: comes along · gives: the object it opens
export const PIECES = [
  { id: 'bed', name: '床', on: true, size: [1.24, 0.9, 2.02], walls: ['north', 'west', 'east'], corner: true, own: { kind: 'bed', params: { w: 1.2, l: 1.95, h: 0.48, duvet: '#8fa3ad', throwColor: '#f4efe4' } } },
  { id: 'desk', name: '电脑桌', does: '作品', on: true, size: [1.2, 1.25, 1.15], walls: ['east', 'west', 'north'], own: { kind: 'desk', params: { w: 1.2, d: 0.6, h: 0.76 } }, depth: 0.6, keep: [['computer', 'desk', -0.16, 0.76, 0]] },
  { id: 'closet', name: '衣柜', size: [1.2, 1.95, 0.58], walls: TALL, own: { kind: 'closet' } },
  { id: 'bookcase', name: '书柜', does: '收藏', on: true, size: [0.8, 1.87, 0.3], walls: TALL, own: { kind: 'bookcase' }, hs: 'books' },
  { id: 'sofa', name: '沙发', size: [1.62, 0.8, 0.82], walls: LOW, own: { kind: 'sofa', style: 'cream' } },
  { id: 'tv', name: '电视', size: [1.4, 1.15, 0.38], walls: TALL, own: { kind: 'tv' } },
  { id: 'music', name: '唱片机', does: '音乐', on: true, size: [0.8, 1.2, 0.34], walls: TALL, keep: [['record-cabinet', null, 0, 0, 0], ['turntable', 'record-cabinet', -0.14, 0.84, 0], ['vinyl', 'record-cabinet', 0.24, 0.84, 0]] },
  { id: 'dresser', name: '斗柜', does: '收着的东西', size: [1.36, 0.82, 0.42], walls: TALL, keep: [['dresser', null, 0, 0, 0]] },
  { id: 'wardrobe', name: '衣架', does: '穿搭', size: [1.2, 1.6, 0.5], walls: LOW, keep: [['wardrobe', null, 0, 0, 0]] },
  { id: 'fridge', name: '冰箱', does: '美食', size: [0.62, 1.7, 0.64], walls: TALL, keep: [['fridge', null, 0, 0, 0]] },
  { id: 'stove', name: '灶台', size: [0.8, 1, 0.52], walls: LOW, keep: [['stove', null, 0, 0, 0]] },
  { id: 'bins', name: '收纳格', does: '小东西', size: [0.42, 1.6, 0.48], walls: TALL, keep: [['bins', null, 0, 0, 0]] },
  { id: 'cabinet', name: '柜子', size: [0.8, 0.8, 0.42], walls: LOW, own: { kind: 'cabinet' } },
  { id: 'bedside', name: '床头柜', size: [0.44, 0.5, 0.38], walls: TALL, by: 'bed', own: { kind: 'bedside' } },
  { id: 'guitar', name: '吉他', does: '弹唱', size: [0.42, 1.05, 0.36], walls: ['east', 'west', 'north', 'south'], keep: [['guitar', null, 0, 0, 0]] },
  { id: 'lamp', name: '落地灯', on: true, size: [0.36, 1.7, 0.36], walls: TALL, own: { kind: 'lamp' } },
  { id: 'plant', name: '绿植', on: true, size: [0.4, 1, 0.4], walls: TALL, own: { kind: 'plant', style: 'tall' } },
  { id: 'yarn', name: '毛线篮', does: '编织', size: [0.4, 0.4, 0.4], walls: LOW, keep: [['yarn', null, 0, 0, 0]] },
  { id: 'rug', name: '地毯', on: true, size: [1.2, 0.01, 1.68], free: true, flat: true, own: { kind: 'rug' } },
  { id: 'table', name: '小桌', size: [0.66, 0.55, 0.66], free: true, own: { kind: 'table' } },
  { id: 'notebook', name: '笔记本', does: '随笔', upon: 'desk', keep: [['notebook', 'desk', 0.4, 0.76, 0.12, 0.2]] },
  { id: 'printer', name: '3D 打印机', does: '打印', upon: 'dresser', keep: [['printer', 'dresser', -0.42, 0.8, 0]] },
  { id: 'calendar', name: '日历', does: '约时间', on: true, size: [0.4, 0.46, 0.02], walls: ['north', 'west', 'east'], hang: 1.3, keep: [['calendar', null, 0, 0, 0]] },
  { id: 'scroll', name: '时间卷轴', does: '时间轴', on: true, size: [0.46, 0.88, 0.04], walls: ['west', 'north', 'east'], hang: 1.2, keep: [['scroll', null, 0, 0, 0]] },
  { id: 'map', name: '旅行地图', does: '旅行', on: true, size: [0.76, 0.36, 0.03], walls: ['north', 'west', 'east'], hang: 1.75, keep: [['map', null, 0, 0, 0]] },
];
export const pieceById = (id) => PIECES.find((p) => p.id === id);
// Outdoors: at least one side is no wall.
export const outdoor = (sides) => Object.values(sides || {}).some((s) => s !== 'wall');
export const BALCONY = { north: 'wall', east: 'rail', south: 'rail', west: 'rail' }; // to begin with
export const defaultsOutside = () => new Set(['table', 'plant', 'sofa']);
export const defaults = (scene = false) => new Set(scene ? ['sofa', 'table', 'bookcase', 'lamp', 'plant', 'rug'] : PIECES.filter((p) => p.on).map((p) => p.id)); // scene: one more room, which needs no bed

/* ---------------- windows and doors ---------------- */
const opening = (id, wall, kind, u, w, sill, h, style, curtain) => ({ id, wall, kind, u: r3(u), w: r3(w), sill, h, style, ...(curtain ? { curtain } : {}) });
export function standardOpenings({ w, l }) { // u: along the wall from its west or north end
  return [
    opening('win-n', 'north', 'window', w * 0.68, Math.min(1.3, w * 0.36), 0.95, 1.15, 'grid', true),
    opening('win-w', 'west', 'window', l * 0.55, Math.min(1.2, l * 0.28), 0.95, 1.15, 'two'),
    opening('door-front', 'south', 'door', w - 0.75, 0.9, 0, 2.02, 'wood'),
  ];
}

/* ---------------- where everything goes ---------------- */
const boxAt = (x, z, r, w, d) => { const turned = Math.abs(Math.sin(r)) > 0.7, a = (turned ? d : w) / 2, b = (turned ? w : d) / 2; return [x - a, x + a, z - b, z + b]; };
const hits = (a, b) => a[0] < b[1] - 0.005 && b[0] < a[1] - 0.005 && a[2] < b[3] - 0.005 && b[2] < a[3] - 0.005;
const lengthOf = (wall, s) => (wall === 'north' || wall === 'south' ? s.w : s.l);
function onWall(wall, u, depth, s) {
  const d = depth / 2 + 0.01;
  return { north: [u, d], south: [u, s.l - d], west: [d, u], east: [s.w - d, u] }[wall];
}
// Finds a place for every wanted piece, one after another: against a wall, clear of the door, of windows and of each other.
// taken: footprints that are already there, [x0, x1, z0, z1, height, bottom]. Returns { places: { id: { x, y, z, r, wall } }, full: [ids that do not fit] }.
// covers: { piece id: item id } what the photos already show
export function arrange(size, wanted, openings, taken = [], covers = {}, sides = {}) {
  const s = size, used = taken.map((t) => [...t]), hung = [], places = {}, full = [];
  for (const o of openings) if (o.kind === 'door' && !o.off) { // room to walk in
    const [x, z] = onWall(o.wall, o.u, 0.8, s);
    used.push([...boxAt(x, z, IN[o.wall], o.w + 0.1, 0.8), 2.2, 0]);
  }
  const over = (wall, u, half, y0, y1) => openings.some((o) => o.wall === wall && !o.off && Math.abs(o.u - u) < o.w / 2 + half - 0.02 && y1 > (o.kind === 'door' ? 0 : o.sill) && y0 < (o.kind === 'door' ? 0 : o.sill) + o.h);
  const clear = (box, y0, y1) => !used.some((t) => hits(box, t) && y1 > (t[5] || 0) && y0 < t[4]);
  for (const p of PIECES) {
    if (!wanted.has(p.id) || p.upon || covers[p.id]) continue;
    const [w, h, d] = p.size;
    let best = null;
    if (p.free) { // in the middle of the free floor
      let score = Infinity;
      for (let x = w / 2 + 0.05; x <= s.w - w / 2 - 0.05; x += 0.1) for (let z = d / 2 + 0.05; z <= s.l - d / 2 - 0.05; z += 0.1) {
        const box = boxAt(x, z, 0, w, d), away = Math.hypot(x - s.w * 0.52, z - s.l * 0.58);
        const covered = used.reduce((n, t) => n + Math.max(0, Math.min(box[1], t[1]) - Math.max(box[0], t[0])) * Math.max(0, Math.min(box[3], t[3]) - Math.max(box[2], t[2])), 0);
        if (!p.flat && covered > 0.001) continue;
        if (away + covered * 3 < score) { score = away + covered * 3; best = { x, y: p.flat ? 0.002 : 0, z, r: 0 }; }
      }
      if (best && !p.flat) used.push([...boxAt(best.x, best.z, 0, w, d), h, 0]);
    } else {
      const y = p.hang || 0;
      const walls = (p.by && places[p.by] ? [places[p.by].wall] : p.walls).filter((w) => !p.hang || !sides[w] || sides[w] === 'wall'); // nothing hangs on a fence
      search: for (const wall of walls) {
        const len = lengthOf(wall, s), steps = [];
        for (let u = w / 2 + 0.03; u <= len - w / 2 - 0.03; u += 0.05) steps.push(u);
        if (!steps.length) continue;
        if (p.by && places[p.by]) { const at = places[p.by], c = wall === 'north' || wall === 'south' ? at.x : at.z; steps.sort((a, b) => Math.abs(a - c) - Math.abs(b - c)); }
        else if (p.hang) steps.sort((a, b) => Math.abs(a - len * 0.45) - Math.abs(b - len * 0.45));
        for (const u of steps) {
          if (over(wall, u, w / 2, y, y + h)) continue;
          const [x, z] = onWall(wall, u, d, s), box = boxAt(x, z, IN[wall], w, d);
          if (box[0] < 0 || box[1] > s.w || box[2] < 0 || box[3] > s.l) continue;
          if (p.hang ? hung.some((t) => t.wall === wall && Math.abs(t.u - u) < (t.w + w) / 2 + 0.08 && y < t.y1 + 0.05 && t.y0 < y + h + 0.05) || !clear(box, y, y + h) : !clear(box, 0, h)) continue;
          const [bx, bz] = onWall(wall, u, p.hang ? 0 : p.depth || d, s);
          best = { x: bx, y, z: bz, r: IN[wall], wall };
          if (p.hang) hung.push({ wall, u, w, y0: y, y1: y + h }); else used.push([...box, h, 0]);
          break search;
        }
      }
    }
    if (best) places[p.id] = { ...best, x: r3(best.x), z: r3(best.z), r: r3(best.r) }; else full.push(p.id);
  }
  for (const p of PIECES) if (wanted.has(p.id) && p.upon && !covers[p.id]) { if (places[p.upon] || covers[p.upon]) places[p.id] = {}; else full.push(p.id); }
  return { places, full };
}
// What belongs to a piece, as items of the room: { item id: { x, y, z, r } }
export function posesOf(p, at) {
  const out = {};
  if (p.own) out[p.id] = { x: at.x, y: at.y, z: at.z, r: at.r };
  if (p.id === 'desk') { const [fx, fz] = front(at.r); out.chair = { x: r3(at.x + fx * 0.56), y: 0, z: r3(at.z + fz * 0.56), r: at.r }; }
  for (const [id, on] of p.keep || []) if (!on) out[id] = { x: at.x, y: at.y, z: at.z, r: at.r };
  return out;
}
// One more floor on top of a room (floors.js): as big as it, in the same colours, empty except for its windows.
export function upstairs({ w, l, d = 0, h, k }, look) {
  const size = { w: Math.max(2, Math.min(6, w)), l: Math.max(2, Math.min(6, k ? l + d : l)), h: Math.max(2.2, Math.min(3, h)) }; // k: the cottage, whose floor is two rooms long
  const floor = look?.floor?.kind ? look.floor : typeof look?.floor === 'string' ? look.floor : { kind: 'boards', color: '#b98457' }; // a floor from photos has its picture elsewhere
  return makeHouse({ size, look: { wall: look?.wall || (k ? '#a87c58' : WALLS[0]), floor }, openings: standardOpenings(size).filter((o) => o.kind === 'window'), wanted: new Set() });
}
export const itemsOf = (p) => [...(p.own ? [p.id] : []), ...(p.id === 'desk' ? ['chair'] : []), ...(p.keep || []).map((k) => k[0])];

/* ---------------- the house ---------------- */
// items: pieces read from photos (from-photos.js), with their mats, the footprints they take and what they cover; away: which of them are put away.
// wanted: the pieces above that are out. Returns { house, room (what is put away), full (what did not fit) }.
export function makeHouse({ size, look, openings: planned, sides = {}, around, items = [], mats = [], covers = {}, away = new Set(), wanted, taken = [], extra = null }) {
  const real = (w) => !sides[w] || sides[w] === 'wall', openings = planned.filter((o) => real(o.wall) || (o.kind === 'door' && sides[o.wall] !== 'none')); // no windows in a fence
  const { places, full } = arrange(size, wanted, openings, taken.filter((t) => !away.has(t[6])), covers, sides), mid = { x: r3(size.w / 2), y: 0, z: r3(size.l / 2), r: 0 };
  const own = [...items], keep = {}, off = Object.fromEntries([...away].map((id) => [id, { off: true }])), shown = (i) => i && !off[i.id];
  for (const p of PIECES) {
    if (covers[p.id] || (items.length && !p.does)) continue; // the photos already show one; and a room of one's own needs no more plain furniture
    const at = places[p.id], poses = posesOf(p, at && 'x' in at ? at : { ...mid, y: p.hang || 0 });
    const add = (id, more) => { const q = poses[id]; own.push({ id, at: [q.x, q.y, q.z], r: q.r, ...more }); };
    if (p.own) add(p.id, { name: p.name, ...p.own, ...(p.hs ? { hs: p.hs } : {}) });
    if (p.id === 'desk') add('chair', { name: '椅子', kind: 'chair', style: 'wood' });
    for (const [id, on, x, y, z, r = 0] of p.keep || []) {
      const under = covers[on] || on, top = items.find((i) => i.id === under)?.top;
      keep[id] = on ? { on: under, at: [x, top ?? y, z], r, cat: 'top' } : { at: [poses[id].x, poses[id].y, poses[id].z], r: poses[id].r, ...(p.hang ? { cat: 'wall', wall: at?.wall || 'north' } : {}) };
    }
    if (!at) for (const id of itemsOf(p)) if (p.upon || !(p.keep || []).some((k) => k[0] === id && k[1])) off[id] = { off: true }; // what stands on it goes with it
  }
  const walls = Object.fromEntries(WALL_IDS.map((w) => [w, openings.filter((o) => o.wall === w && !o.off).map((o) => ({ id: o.id, kind: o.kind, u0: r3(o.u + 0.05 - o.w / 2), u1: r3(o.u + 0.05 + o.w / 2), sill: o.sill, head: r3(o.sill + o.h), style: o.style, ...(o.curtain ? { curtain: true } : {}) }))]));
  const at = (id) => own.find((i) => i.id === id && !off[id]) || (keep[id] && !off[id] && !keep[id].on ? { ...keep[id], id } : null);
  const by = (role) => items.find((i) => i.role === role && shown(i)) || at(role);
  const upOf = (it) => (it?.at[1] > 0.5 && !it.on ? it.at[1] : 0); // it stands on a loft
  const ahead = (it, k) => { const [fx, fz] = front(it.r || 0); return [r3(it.at[0] + fx * k), upOf(it), r3(it.at[2] + fz * k)]; };
  const bed = by('bed'), desk = by('desk'), chair = by('chair'), fridge = by('fridge'), lamp = by('lamp');
  const mid3 = [mid.x, 0, r3(size.l * 0.62)], top = (bed?.top ?? 0.5) + upOf(bed), me = {};
  if (desk || chair) {
    const spot = chair || desk, a = chair ? [chair.at[0], upOf(chair), chair.at[2]] : ahead(desk, 0.7);
    const r = desk && chair ? Math.atan2(desk.at[0] - chair.at[0], desk.at[2] - chair.at[2]) : (spot.r || 0) + Math.PI;
    me.desk = { at: a, r: r3(r), on: spot.id, pose: chair ? 'sit' : 'stand', gone: { pose: 'stand', at: mid3 } };
  } else me.desk = { at: mid3, r: 0.6, pose: 'stand' };
  me.bed = bed ? { at: [ahead(bed, 0.35)[0], r3(top + 0.02), ahead(bed, 0.35)[2]], r: bed.r || 0, on: bed.id, pose: 'sleep', gone: { pose: 'sleep', at: [mid3[0], 0.03, mid3[2]] } } : { at: [mid3[0], 0.03, mid3[2]], r: 0, pose: 'sleep' };
  me.kitchen = fridge ? { at: ahead(fridge, 0.75), r: r3((fridge.r || 0) + Math.PI), on: fridge.id, pose: 'stand', gone: { pose: 'stand', at: mid3 } } : { at: mid3, r: -2.4, pose: 'stand' };
  me.guitar = { at: mid3, r: 0.785, pose: 'guitar' };
  const door = openings.find((o) => o.id === 'door-front' && !o.off), out = door && outside(door, size);
  return {
    house: {
      v: 2, size, look, ...(outdoor(sides) ? { sides } : {}), ...(around && around !== 'grass' ? { around } : {}), walls, items: own.map(({ role, top: _, ...i }) => i), keep,
      mats, tex: {}, me,
      cats: [{ p: mid3, sit: true }, ...(bed ? [{ p: [bed.at[0], r3(top + 0.04), bed.at[2]], sit: true, on: bed.id }] : []), { p: [r3(size.w * 0.38), 0, r3(size.l * 0.75)] }, { p: [r3(size.w * 0.6), 0, r3(size.l * 0.45)], sit: true }],
      hides: [{ p: [0.35, 0, r3(size.l - 0.35)], sit: true }, { p: [r3(size.w - 0.35), 0, r3(size.l * 0.5)], sit: true }, { p: [r3(size.w * 0.5), 0, r3(size.l - 0.4)], sit: true }],
      lamps: [{ at: [mid.x, r3(size.h - 0.3), mid.z], color: '#ffe7c7', power: 1.5 }, ...(lamp ? [{ on: lamp.id, at: [lamp.at[0], 1.5, lamp.at[2]], color: '#ffd49a', power: 1.3 }] : [])],
      slots: own.some((i) => i.id === 'bookcase') ? Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`books/${n}`, { on: 'bookcase', y: r3(0.08 + (5 - n) * 0.36), x0: 0.34, step: -0.125, z: 0.15, max: 6 }])) : {},
      front: out || { mat: [mid.x, -0.02, r3(size.l + 0.35)], plant: [0.4, -0.02, r3(size.l + 0.4)], note: [mid.x + 0.8, -0.02, r3(size.l + 0.5), Math.PI] },
    },
    room: { ...(Object.keys(off).length ? { items: off } : {}), ...Object.fromEntries(Object.entries(extra || {}).filter(([, v]) => v?.length)) }, full, // extra: lofts, inner walls, other floors (from-photos.js)
  };
}
// The doormat, a plant and the notepad before the front door, whichever wall it is in. The garden's deck is behind the south wall.
function outside(door, s) {
  const r = IN[door.wall] + Math.PI, [ox, oz] = front(r), [x, z] = onWall(door.wall, door.u, 0, s), side = door.wall === 'north' || door.wall === 'south' ? [1, 0] : [0, 1];
  const y = door.wall === 'south' ? -0.02 : -0.28, len = lengthOf(door.wall, s), dir = door.u > len / 2 ? -1 : 1;
  const p = (away, along) => [r3(x + ox * away + side[0] * along * dir), y, r3(z + oz * away + side[1] * along * dir)];
  return { mat: p(0.42, 0), plant: p(0.4, -0.7), note: [...p(0.5, 0.95), r3(IN[door.wall])] };
}
