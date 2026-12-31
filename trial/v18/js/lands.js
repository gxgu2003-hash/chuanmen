// 自己的周围: surroundings made by AI (编辑房间 → 周围 → ＋). They are kept in the list of scenes (content.js: lands), so every room of the house can use them;
// a room or a scene only says which one (around: 'own-…'). surroundings.js draws them. No three.js in here: content.js is also used by pages without it.
//   { id, name, ground: '#rrggbb', flats: [{ kind: 'sea' | 'lake' | 'ring', color, shiny, side, near, far }], pieces: [{ mats, parts, side, on: 'land' | 'flat' | 'air', count, near, far, up, small, big, any, w, h }], off, gone }
export const MAX_LANDS = 8;
export const isLandId = (id) => typeof id === 'string' && /^own-[a-z0-9]{4,8}$/.test(id);
export const SIDES = ['all', 'back', 'north', 'west', 'east', 'south'];
const num = (v, d, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d), pick = (v, list) => (list.includes(v) ? v : list[0]);
const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : d), some = (l, n) => (Array.isArray(l) ? l.slice(0, n) : []);
const reach = (o, far) => { const near = num(o.near, 12, 6, 75); return { near, far: Math.max(near, num(o.far, far, 6, 80)) }; };

// Checked whenever it is read: somebody else may have written it. null: nothing to draw in it.
export function cleanLand(l) {
  if (!isLandId(l?.id)) return null;
  const flats = some(l.flats, 3).map((f) => ({ kind: pick(f?.kind, ['sea', 'lake', 'ring']), color: hex(f?.color, '#5fb3c9'), ...(f?.shiny ? { shiny: true } : {}), side: pick(f?.side, SIDES), ...reach(f || {}, 78) }));
  const pieces = some(l.pieces, 10).filter((p) => Array.isArray(p?.parts) && p.parts.length && Array.isArray(p.mats)).map((p) => {
    const small = num(p.small, 1, 0.3, 3);
    return { mats: p.mats.slice(0, 20), parts: p.parts.slice(0, 14), side: pick(p.side, SIDES), on: pick(p.on, ['land', 'flat', 'air']), count: Math.round(num(p.count, 1, 1, 80)), ...reach(p, 40), up: num(p.up, 0, 0, 40), small, big: Math.max(small, num(p.big, 1, 0.3, 3)), ...(p.any ? { any: true } : {}), w: num(p.w, 1, 0.05, 40), h: num(p.h, 1, 0.05, 40) };
  });
  return { id: l.id, name: String(l.name || '自己的周围').slice(0, 24), ground: hex(l.ground, '#86a061'), flats, pieces, ...(l.off ? { off: true, ...(Number.isFinite(l.gone) ? { gone: l.gone } : {}) } : {}) };
}
export const cleanLands = (l) => some(l, 40).map(cleanLand).filter(Boolean);

// Those of the house on show, as it was read last (content.js).
let known = new Map();
export const knowLands = (list) => { known = new Map((list || []).filter((l) => !l.off).map((l) => [l.id, l])); };
export const landOf = (id) => known.get(id) || null;
export const myLands = () => [...known.values()].map((l) => [l.id, l.name]);
