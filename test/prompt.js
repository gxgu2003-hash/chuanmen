// The text for somebody's own AI (js/own-ai.js) must know what 编辑房间 can do. This stops whenever a feature or a part of a layout is new:
// look at the prompt and at from-photos.js (roomOf), teach them what is new, then write it down here. bun test/prompt.js
import { readFileSync } from 'fs';
const read = (f) => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8'), prompt = read('own-ai.js'), take = read('from-photos.js') + read('starter.js'), editor = read('room-editor.js'), server = readFileSync(new URL('../supabase/functions/read-room/index.ts', import.meta.url), 'utf8'), bad = [];
// a feature → the words of the prompt that cover it; null: looked at, nothing for the AI in it
const FEATURES = { together: null, plaza: null, likes: null, craft: null, stall: null, person: ['hair_color', 'shoes', 'glasses'], fresh: null, makefor: null, tidy: null, use: null, demo: null, pets: null, feast: null, chatphoto: null, nohouse: null, deco: null, design: ['openings', 'inner_walls', 'floor_areas'], library: null, stars: null, words: null, find: null, book: null, swap: null, scenery: ['flats', 'pieces', 'near', 'turned', 'back'], map: null, loft: ['lofts', 'stairs', '"up"'] };
// a part of a layout that 编辑房间 writes → the same
const PARTS = { added: ['items'], items: ['items'], openings: ['openings'], inner: ['inner_walls'], floors: ['floor_areas'], look: ['wall_color', '"floor"'], size: ['"w"', '"l"', '"h"'], sides: ['sides'], around: ['around'], content: null, pets: null, lib: null, visible: null, garden: null, studio: null, office: null };
const LISTS = ['WINDOW_STYLES', 'DOOR_STYLES', 'SIDE_STYLES', 'AROUND', 'FLOORS', 'WAYS', 'KINDS.loft.styles'];
for (const [id] of [...read('features.js').matchAll(/^ {2}\['(\w+)', '/gm)].map((m) => [m[1]])) if (!(id in FEATURES)) bad.push(`feature "${id}" (features.js) is new: does the prompt need it?`);
for (const k of new Set([...editor.matchAll(/\b(?:draft|own\(\)|o)\.(\w+) = /g)].map((m) => m[1]))) if (!(k in PARTS)) bad.push(`layout.${k} (room-editor.js) is new: does the prompt need it?`);
for (const [k, words] of [...Object.entries(FEATURES), ...Object.entries(PARTS)]) for (const w of words || []) { if (!prompt.includes(w)) bad.push(`${k}: the prompt does not say ${w}`); if (!server.includes(w.replaceAll('"', ''))) bad.push(`${k}: our own AI (read-room) does not say ${w}`); }
for (const l of LISTS) if (!new RegExp(`ids\\(${l.replaceAll('.', '\\.')}`).test(prompt)) bad.push(`the prompt does not use the list ${l}`);
for (const f of ['lofts', 'inner_walls', 'floor_areas']) if (!take.includes('plan.' + f)) bad.push(`${f} is asked for, but not read`);
// the function cannot import the lists of the page: its own copies must have the same words
const idsOf = (file, name) => { const src = read(file), i = src.indexOf(name), end = src.indexOf(']];', i); return [...src.slice(i, end).matchAll(/\['(\w+)', '/g)].map((m) => m[1]); };
for (const [name, list] of [['WINDOWS', idsOf('walls.js', 'WINDOW_STYLES =')], ['DOORS', idsOf('walls.js', 'DOOR_STYLES =')], ['SIDES', idsOf('walls.js', 'SIDE_STYLES =')], ['AROUND', idsOf('surroundings.js', 'AROUND =')], ['GROUNDS', idsOf('floor-areas.js', 'FLOORS =')]]) {
  const own = JSON.parse(server.match(new RegExp(`\\b${name} = (\\[[^\\]]*\\])`))[1]); if (!list.length || [...own].sort().join() !== [...list].sort().join()) bad.push(`${name} in read-room: ${own} · on the page: ${list}`);
}
// effects (fx.js): only the prompt knows them; what our own AI makes gets its effects by hand in 编辑房间
for (const id of idsOf('fx.js', 'FX =')) if (!prompt.includes(`"${id}" (`) && !prompt.includes(`"${id}" (`.trim())) bad.push(`the prompt does not say the effect ${id}`);
console.log(bad.length ? bad.join('\n') : 'the prompt knows everything that can be built'); process.exit(bad.length ? 1 : 0);
