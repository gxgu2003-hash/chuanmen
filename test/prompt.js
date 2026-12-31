// The text for somebody's own AI (js/own-ai.js) must know what 编辑房间 can do. This stops whenever a feature or a part of a layout is new:
// look at the prompt and at from-photos.js (roomOf), teach them what is new, then write it down here. bun test/prompt.js
import { readFileSync } from 'fs';
const read = (f) => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8'), prompt = read('own-ai.js'), take = read('from-photos.js') + read('starter.js'), editor = read('room-editor.js'), bad = [];
// a feature → the words of the prompt that cover it; null: looked at, nothing for the AI in it
const FEATURES = { together: null, design: ['openings', 'inner_walls', 'floor_areas'], library: null, stars: null, map: null, loft: ['lofts', 'stairs', '"up"'] };
// a part of a layout that 编辑房间 writes → the same
const PARTS = { added: ['items'], items: ['items'], openings: ['openings'], inner: ['inner_walls'], floors: ['floor_areas'], look: ['wall_color', '"floor"'], size: ['"w"', '"l"', '"h"'], sides: ['sides'], around: ['around'], content: null, pets: null, lib: null, visible: null, garden: null, studio: null, office: null };
const LISTS = ['WINDOW_STYLES', 'DOOR_STYLES', 'SIDE_STYLES', 'AROUND', 'FLOORS', 'WAYS', 'KINDS.loft.styles'];
for (const [id] of [...read('features.js').matchAll(/^ {2}\['(\w+)', '/gm)].map((m) => [m[1]])) if (!(id in FEATURES)) bad.push(`feature "${id}" (features.js) is new: does the prompt need it?`);
for (const k of new Set([...editor.matchAll(/\b(?:draft|own\(\)|o)\.(\w+) = /g)].map((m) => m[1]))) if (!(k in PARTS)) bad.push(`layout.${k} (room-editor.js) is new: does the prompt need it?`);
for (const [k, words] of [...Object.entries(FEATURES), ...Object.entries(PARTS)]) for (const w of words || []) if (!prompt.includes(w)) bad.push(`${k}: the prompt does not say ${w}`);
for (const l of LISTS) if (!new RegExp(`ids\\(${l.replaceAll('.', '\\.')}`).test(prompt)) bad.push(`the prompt does not use the list ${l}`);
for (const f of ['lofts', 'inner_walls', 'floor_areas']) if (!take.includes('plan.' + f)) bad.push(`${f} is asked for, but not read`);
console.log(bad.length ? bad.join('\n') : 'the prompt knows everything that can be built'); process.exit(bad.length ? 1 : 0);
