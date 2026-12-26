// The AI's room plan → a place's size and colours, and items in it.
// No imports, so it can be tested on its own (test/room-plan.js). catalog is CATALOG from catalog.js.
// Plan coordinates are room metres, origin at the floor's centre, x east, z south (toward the camera);
// walls 0 north (back), 1 east, 2 south (front), 3 west, as in room.js. A thing with rot 0 faces south.
const HEX = /^#[0-9a-f]{6}$/i;
const WALL = { north: 0, east: 1, south: 2, west: 3 };
const FACING = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d);
const halves = (v) => Math.round(v * 2) / 2; // the size sliders move in half metres

// Check everything the AI sent. → { w, d, h, wall, floor, found: [{ type, x, z, y, rot, wall?, on?, color? }] }
//   wall and floor are '#rrggbb' or null; found[i].on is the index of another entry in found.
export function cleanPlan(raw, catalog, max = 40) {
  if (!raw || typeof raw !== 'object') throw new Error('AI 给的房间数据不对');
  const w = halves(num(raw.w, 2, 12, 5)), d = halves(num(raw.d, 2, 12, 4)), h = Math.round(num(raw.h, 2, 4, 2.5) * 10) / 10;
  const found = [], at = new Map(); // index in the AI's list → index in found
  (Array.isArray(raw.items) ? raw.items : []).slice(0, max).forEach((it, i) => {
    const def = catalog[it?.type];
    if (!def) return;
    const f = { type: it.type, x: num(it.x, -w / 2, w / 2, 0), z: num(it.z, -d / 2, d / 2, 0), y: 0, rot: FACING[it.facing] ?? 0 };
    if (HEX.test(it.color || '')) f.color = it.color.toLowerCase();
    if (def.wall) {
      const near = [f.z + d / 2, w / 2 - f.x, d / 2 - f.z, f.x + w / 2]; // distance to each wall
      f.wall = WALL[it.wall] ?? near.indexOf(Math.min(...near));
      f.y = num(it.y, 0, Math.max(0, h - def.size[1]), def.y ?? 1);
    } else if (def.top && Number.isInteger(it.on) && at.has(it.on) && !catalog[found[at.get(it.on)].type].wall) f.on = at.get(it.on);
    at.set(i, found.length);
    found.push(f);
  });
  return { w, d, h, wall: HEX.test(raw.wall_color || '') ? raw.wall_color.toLowerCase() : null, floor: HEX.test(raw.floor_color || '') ? raw.floor_color.toLowerCase() : null, found };
}

// The chosen entries of found → items in place. A thing whose stand was not chosen goes on the floor.
// from = the room size in the plan; if people changed the size before building, positions are stretched to fit.
export function planToItems(found, chosen, place, catalog, newId, from = place) {
  const kx = place.w / (from.w || place.w), kz = place.d / (from.d || place.d);
  found = found.map((f) => ({ ...f, x: f.x * kx, z: f.z * kz, src: f }));
  chosen = new Set(found.filter((f) => chosen.has(f.src)));
  const made = new Map(), items = [];
  const footprint = (def, rot) => (Math.abs(Math.sin(rot)) > 0.7 ? [def.size[2], def.size[0]] : [def.size[0], def.size[2]]);
  for (const f of found) {
    if (!chosen.has(f)) continue;
    const def = catalog[f.type];
    const it = { id: newId(), world: place.world, place: place.id, kind: 'furn', type: f.type, x: f.x, y: 0, z: f.z, rot: f.rot, s: 1, ...(f.color ? { color: f.color } : {}) };
    if (def.wall) {
      if (place.outdoor) continue;
      Object.assign(it, { wall: f.wall, y: f.y }); // the scene puts it flat on its wall
    } else {
      const stand = f.on !== undefined ? made.get(found[f.on]) : null;
      if (stand) {
        // position relative to the stand, turned with it, kept on its top
        const sd = catalog[stand.type], dx = f.x - stand.x, dz = f.z - stand.z, c = Math.cos(stand.rot), s = Math.sin(stand.rot);
        const [iw, id] = footprint(def, f.rot - stand.rot);
        Object.assign(it, {
          on: stand.id, y: sd.size[1], rot: f.rot - stand.rot,
          x: clamp(dx * c - dz * s, -Math.max(0, (sd.size[0] - iw) / 2), Math.max(0, (sd.size[0] - iw) / 2)),
          z: clamp(dx * s + dz * c, -Math.max(0, (sd.size[2] - id) / 2), Math.max(0, (sd.size[2] - id) / 2)),
        });
      } else {
        const [iw, id] = footprint(def, f.rot);
        it.x = clamp(f.x, -Math.max(0, (place.w - iw) / 2), Math.max(0, (place.w - iw) / 2));
        it.z = clamp(f.z, -Math.max(0, (place.d - id) / 2), Math.max(0, (place.d - id) / 2));
      }
    }
    made.set(f, it);
    items.push(it);
  }
  return items;
}
