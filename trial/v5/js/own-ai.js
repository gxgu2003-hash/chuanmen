// 用自己的 AI: a text to give to any AI chat (with photos, if there are any), and what comes back, read and checked.
// It costs 串门 nothing. The answer has the same form as that of our own server function (supabase/functions/read-room), except that
// a whole room comes in one piece: every item brings its own shapes. from-photos.js checks both in the same way.
import { T, isEn } from './i18n.js';
import { h, toast } from './dom.js';
import { roomOf, thingOf } from './from-photos.js';

const TYPES = 'bed, desk, computer, chair, bookshelf, wardrobe, clothes_rack, drawers, storage_boxes, fridge, sofa, table, tv, record_player, speaker, instrument, printer_3d, notebook, knitting, calendar, map, picture, mirror, lamp, plant, rug, curtain, kitchen, bag, box, planter, tree, other';
const SHAPES = `Shapes ("parts"): each has its own thing's coordinates in metres: x to the right seen from its front, y up from its lower edge at 0, z toward its front; the middle of its footprint is x = 0, z = 0. So the back of a cupboard, the headboard of a bed and the backrest of a chair are at z = -d/2. Stay inside w, h and d.
- shape: "box", "cylinder", "cone" (a cylinder narrower at the top) or "ball". size: [x, y, z] before turning; a cylinder and a cone stand upright, y is their length. at: [x, y, z], the middle of the shape. turn: [x, y, z] in degrees, mostly [0, 0, 0].
- color: "#rrggbb" in daylight. finish: "matte", "shiny", "metal", "glass", or "glow" for lit lamps and screens.
- Shapes touch, nothing floats, and no two surfaces lie in exactly the same plane. No readable text, no people.`;
const name = () => (isEn ? 'in English, at most 3 words' : 'in Chinese, at most 8 characters');
const END = `Answer with the JSON only, in one code block, complete and valid: no comments, no "...", nothing left out. If you can make files, a .json file is just as good.`;
const said = (text, photos) => `${text.trim() ? `This is what I want:\n${text.trim()}\n\n` : ''}${photos ? `I am sending you photos of it together with this text. Follow the photos${text.trim() ? '; where my words differ from them, my words count' : ''}.\n\n` : ''}`;

// what: 'room', 'item' or 'pet' · text: what the owner wrote · photos: whether photos go along · place: 'indoor', 'outdoor' or ''
export function promptFor(what, { text = '', photos = false, place = '' } = {}) {
  if (what !== 'room') {
    const pet = what === 'pet';
    return `Build a small, toy-like 3D model of ${pet ? 'my pet' : 'one thing'} out of simple shapes, as JSON for a website. I should recognise it at a glance: outline, parts, colours${pet ? ' and where the patches are' : ' and pattern'} matter.

${said(text, photos)}The JSON:
{ "found": true, "name": "…", "animal": "${pet ? 'cat" | "dog" | "other' : 'other'}", "place": "${pet ? 'floor' : 'table" | "floor" | "wall'}", "w": 0.12, "h": 0.1, "d": 0.09,
  "parts": [ { "of": "body", "shape": "cylinder", "size": [0.08, 0.1, 0.08], "at": [0, 0.05, 0], "turn": [0, 0, 0], "color": "#3f7fc4", "finish": "matte" } ] }

- name: ${pet ? 'its name if I said it, otherwise empty' : name()}. w, h, d: its real size in metres: width seen from the front, height, depth from back to front${pet ? ' (from tail to nose), standing on all its feet' : ''}.
${pet ? `- parts: 10 to 28, in a calm standing pose. Its head is at +z, its tail at -z, its feet touch y = 0. of: "head" for everything that moves with the head (skull, snout, ears, eyes, nose), "tail" for the tail, "body" for the rest. Use balls stretched to size, so it looks soft; two dark eyes that can be seen from the front, and a nose; a patch is a ball a little larger than what lies under it.` : `- place: "table" for small things that stand on a table or shelf, "floor" for what stands on the floor, "wall" for what hangs on a wall (its back is at z = -d/2). parts: 4 to 24; of is always "body".`}

${SHAPES}

${END}
`;
  }
  return `Design a small, toy-like 3D model of a room (or of a balcony, terrace or garden) as JSON for a website. I will live in it and friends will visit: it should feel like the place I mean, with the right things in the right places and colours.

${said(text, photos)}${place === 'outdoor' ? 'It is an outdoor place.\n\n' : place === 'indoor' ? 'It is an indoor room.\n\n' : ''}The JSON:
{ "is_room": true, "place": "indoor" | "outdoor", "around": "grass" | "snow" | "forest" | "sea" | "city",
  "sides": { "north": "wall", "west": "wall", "east": "wall", "south": "wall" },
  "w": 3.6, "l": 4.2, "h": 2.6, "wall_color": "#f1e8d6", "floor": { "kind": "boards" | "tiles" | "plain", "color": "#b98457" },
  "openings": [ { "wall": "north", "kind": "window" | "door", "center": 1.8, "width": 1.2, "sill": 0.9, "height": 1.2, "style": "two" | "grid" | "arch" | "round" | "tall", "curtain": true } ],
  "items": [ { "name": "…", "type": "bed", "w": 1.5, "h": 0.9, "d": 2, "x": 0.8, "z": 1.05, "facing": "south", "wall": "none", "on": -1, "y": 0, "color": "#c9a27a",
    "parts": [ { "shape": "box", "size": [1.5, 0.3, 2], "at": [0, 0.15, 0], "turn": [0, 0, 0], "color": "#9a6b43", "finish": "matte" } ] } ] }

The room, in metres:
- A rectangle: x runs from 0 at the west wall to w at the east wall, z from 0 at the north wall to l at the south wall. w and l between 2 and 6, h between 2 and 3.4. It is seen from the south-east, from above: put the tall and important things along the north and west walls, keep south and east low or empty.
- place "outdoor" for a balcony, terrace or garden: no roof. sides: indoors all "wall"; outdoors each side is "wall", "fence" (wood), "rail" (bars), "low" (a low wall) or "none". around: what lies around the place.
- openings: only in a side that is a wall. center: distance along the wall, from the west end for north and south, from the north end for east and west. sill: height of the lower edge, 0 for doors. An indoor room has exactly one front door, best in the south or east wall, and at least one window.
- items: 8 to 18, big ones first. name: ${name()}. type: one of ${TYPES}.
  w, h, d: width seen from its own front, height, depth. x, z: the middle of its footprint. facing: where its front looks (north, east, south or west); things against a wall look away from it.
  wall: which wall it hangs on, otherwise "none". on: if it stands on another item, that item's place in the list counting from 0 (it must come earlier), otherwise -1. y: height of its lower edge above the floor.
- Check the footprints: nothing on the floor overlaps, except a rug under others and a chair a little under its table. Everything stays inside the room, 0.8 m stay free inside the door, nothing tall stands in front of a window. Use a small set of colours that belong together.

${SHAPES}
- 3 to 10 parts for every item, more for the ones that matter most. Build what makes it that very piece: legs and top of a table, drawer fronts, books on a shelf, pillow and blanket on a bed.

${END}
`;
}

// The first complete { … } in whatever was pasted: with or without a code block, with or without words around it.
export function findJson(text) {
  const s = String(text).replace(/^\uFEFF/, '');
  for (let i = s.indexOf('{'), tries = 0; i >= 0 && tries < 20; i = s.indexOf('{', i + 1), tries++) {
    let depth = 0, str = false;
    for (let k = i; k < s.length; k++) {
      const c = s[k];
      if (str) { if (c === '\\') k++; else if (c === '"') str = false; } else if (c === '"') str = true;
      else if (c === '{') depth++;
      else if (c === '}' && !--depth) { try { return JSON.parse(s.slice(i, k + 1).replace(/,(\s*[}\]])/g, '$1')); } catch { if (k - i > 200) throw new Error(T('格式坏了，读不出来。让 AI 重新给一份完整的 JSON')); break; } } // a comma too many is common
    }
    if (depth) throw new Error(T('内容不完整，后面断了。让 AI 接着写完，或者重新生成一次')); // it ran out before the end
  }
  throw new Error(T('没找到能用的内容。把 AI 的整段回答复制过来，或者上传它给的 .json 文件'));
}
const MAX = 2_000_000;
export function readAnswer(text, what) {
  if (text.length > MAX) throw new Error(T('内容太大了'));
  let d = findJson(text);
  if (what === 'room') { d = d.items ? d : d.plan || d.room || d; return roomOf({ is_room: true, ...d }); }
  d = d.parts ? d : d.thing || d.model || d;
  return thingOf({ found: true, ...d }, what, true);
}

// The two steps on a screen: copy the text for the AI; bring back its answer. ask() → what promptFor needs · done(result)
export function ownAi(what, ask, done) {
  const photos = ask().photos, err = h('p', { class: 'lg-err', role: 'alert', hidden: true });
  const box = h('textarea', { class: 'pn-input su-text', rows: 4, 'aria-label': 'AI 的回答', placeholder: '把 AI 的回答整段粘贴到这里', spellcheck: 'false' });
  const use = (text) => { err.hidden = true; if (!text.trim()) return box.focus(); try { done(readAnswer(text, what)); } catch (e) { console.warn(e); err.textContent = T(e.message); err.hidden = false; } };
  const file = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (!f) return; if (f.size > MAX) { err.textContent = T('内容太大了'); err.hidden = false; return; } use(await f.text()); } });
  const copy = async (b) => {
    const text = promptFor(what, ask());
    try { await navigator.clipboard.writeText(text); toast('提示词复制好了，去发给你的 AI', 4000); b.textContent = T('再复制一次'); }
    catch { shown.value = text; shown.hidden = false; shown.select(); toast('自动复制没成功，长按下面的文字复制', 4000); }
  };
  const shown = h('textarea', { class: 'pn-input su-text', rows: 5, readonly: true, hidden: true, 'aria-label': '提示词' });
  return h('div', { class: 'oa' },
    h('div', { class: 'oa-step' }, h('b', {}, '1'), h('div', {}, h('h3', {}, '把提示词发给你的 AI'), h('p', { class: 'su-hint' }, photos ? 'ChatGPT、Claude、Gemini、豆包都行。照片也一起发给它，一张都别漏。' : 'ChatGPT、Claude、Gemini、豆包都行。你写的描述已经在提示词里了。'),
      h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: (e) => copy(e.currentTarget) }, '复制提示词'), shown)),
    h('div', { class: 'oa-step' }, h('b', {}, '2'), h('div', {}, h('h3', {}, '把它的回答带回来'), box, err,
      h('div', { class: 'oa-row' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => use(box.value) }, '看看搭出来的样子'), h('button', { type: 'button', class: 'pn-btn', onclick: () => file.click() }, '上传文件'), file))),
    h('p', { class: 'gate-small' }, '这样不花串门的 AI 额度。搭得不满意，让你的 AI 改了再贴一次。'));
}
