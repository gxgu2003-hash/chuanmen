// Photos of a room, or a description of one → the pieces of a house (starter.js: makeHouse). They go to our own server function
// (supabase/functions/read-room), which shows them to Claude; 串门 does not keep them.
// Before that the owner reads a description (readLook, readWish) and corrects it; it goes along with the photos.
// Two rounds: first the room and a list of what stands in it, then the shape of every piece, a few at a time.
// Whatever comes back is only numbers, names and colours, and is checked here before anything is drawn.
import { cleanMoves } from './motion.js';
import { cleanFx } from './fx.js';
import { T } from './i18n.js';
import { askRoom } from './content.js';
import { shrinkImage } from './admin/editor.js';
import { r3 } from './room.js';
import { standardOpenings, outdoor } from './starter.js';
import { isSide, WINDOW_STYLES, DOOR_STYLES } from './walls.js';
import { loftOf, toPiece, inRoom, onEdge, bestStairs, stairPlan, parts, tidy, areaOf, WAYS, LOW, HIGH } from './loft.js';
import { cleanInner, lengthOf, MAX_INNER } from './inner.js';
import { cleanAreas, MAX_AREAS } from './floor-areas.js';
import { isAround } from './surroundings.js';
import { cleanLand } from './lands.js';
import { lookOf } from './person.js';

export const MAX_PHOTOS = 8;
const SAY = {
  no_key: 'AI 生成还没开通', bad_key: 'AI 生成的设置有问题，告诉管理员一声', allowance: '你这个月的 AI 额度不够了，下个月 1 号恢复。先自己动手，不受影响', limit: '大家这个月的 AI 额度用完了，先自己搭，下个月再试', busy: '现在用的人太多，等一两分钟再试',
  offline: '连不上，检查一下网络再试', not_member: '要先登录', refusal: '这些照片处理不了，换几张只有房间的试试', bad_image: '有照片打不开或者太大，换一张试试', not_a_room: '没看出这是一个房间。换几张能看到墙、地板和家具的照片试试',
};
const SAY_WORDS = { refusal: '这段描述处理不了，换个说法试试', not_a_room: '没看出想要什么样的地方。说说这个房间是做什么用的、想要什么感觉', bad_text: '描述太长或者是空的，改一改再试' };
const problem = (e, words = false) => new Error((words && SAY_WORDS[e?.message]) || SAY[e?.message] || T('这次没生成好，再试一次'));
export const canRead = () => askRoom({ step: 'hello' }).then((r) => !!r?.ready, () => false);

const toImages = async (files, max, quality) => { const out = []; for (const f of files) out.push((await shrinkImage(f, max, quality)).split(',')[1]); return out; };
// What will be built, in words, for the owner to correct → { name, description }. what: 'room', 'item' or 'pet'. note: what the owner added.
// Asks a small model: almost free, so a wrong guess is found before the real work is paid for.
export const MAX_NOTE = 600;
export async function readLook({ files = [], text = '' }, what, place = '') {
  const note = text.trim().slice(0, what === 'land' ? 600 : MAX_NOTE), room = what === 'room', say = files.length ? SAY_THING : SAY_SAID;
  let images, l;
  try { images = await toImages(files.slice(0, room ? MAX_PHOTOS : MAX_THING_PHOTOS), room ? 1568 : 1280, 0.8); } catch { throw room ? problem({ message: 'bad_image' }) : new Error(T(SAY_THING.bad_image)); }
  try { l = (await askRoom({ step: 'look', what, place, ...(images.length ? { images } : {}), ...(note ? { text: note } : {}) })).look; } catch (e) { throw what === 'person' && e?.message === 'bad_request' ? notYet() : !room && say[e?.message] ? new Error(say[e.message]) : problem(e); }
  const description = typeof l?.description === 'string' ? l.description.trim().slice(0, room ? 1500 : 600) : '';
  if (!l?.found || !description) throw room ? problem({ message: 'not_a_room' }) : unclear(what, !files.length);
  return { name: String(l.name || '').trim().slice(0, 24), description };
}
const unclear = (what, words) => new Error(what === 'person' ? (words ? T('没看懂是什么样的人，说说头发、衣服和戴了什么') : T('没看清人。换一张正面的、能看到头发和衣服的照片')) : what === 'land' ? (words ? T('没看懂是什么地方，说说那里有什么：山、海、街道、什么树') : T('没看清是什么风景。拍远一点，把周围都拍进来')) : what === 'pet' ? (words ? T('没看懂是什么宠物，说说它是猫是狗、什么颜色') : T('没看清是哪只宠物。拍它的侧面或者正面，全身都在画面里'))
  : words ? T('没看懂要做什么，说说它是什么东西、长什么样') : T('没看清要做哪件东西。让它占满画面，再拍一张'));

// One thing, or one animal, from one to three photos, a description, or both → { name, cat, kind, model: { dim, mats, parts } } (room.js: added; pets.js).
export const MAX_THING_PHOTOS = 3;
const SAY_THING = { refusal: '这张照片处理不了，换一张试试', bad_image: '照片打不开或者太大，换一张试试' };
const SAY_SAID = { refusal: '这段描述处理不了，换个说法试试', bad_text: '描述太长或者是空的，改一改再试' };
export async function readThing({ files = [], text = '' }, what = 'item') {
  const said = text.trim().slice(0, 600), say = files.length ? SAY_THING : SAY_SAID;
  let t, images;
  try { images = await toImages(files.slice(0, MAX_THING_PHOTOS), 1280, 0.82); } catch { throw new Error(SAY_THING.bad_image); }
  if (what === 'land') { try { t = (await askRoom({ step: 'land', ...(images.length ? { images } : {}), ...(said ? { text: said } : {}) })).land; } catch (e) { throw say[e?.message] ? new Error(say[e.message]) : problem(e); } return landFrom(t, !files.length); }
  try { t = (await askRoom({ step: 'thing', what, ...(images.length ? { images } : {}), ...(said ? { text: said } : {}) })).thing; } catch (e) { throw say[e?.message] ? new Error(say[e.message]) : problem(e); }
  return thingOf(t, what, !files.length);
}
// The little person (person.js) → a look. now: how they look, if only something is to be changed (then the words say what).
const notYet = () => new Error(T('这里的 AI 还没学会做小人，等管理员更新一下。现在可以先用自己的 AI'));
export async function readPerson({ files = [], text = '', now = null }) {
  const said = text.trim().slice(0, 600), say = files.length ? SAY_THING : SAY_SAID;
  let images, a;
  try { images = await toImages(files.slice(0, MAX_THING_PHOTOS), 1280, 0.82); } catch { throw new Error(T(SAY_THING.bad_image)); }
  try { a = (await askRoom({ step: 'person', ...(images.length ? { images } : {}), ...(said ? { text: said } : {}), ...(now ? { now } : {}) })).person; } catch (e) { throw e?.message === 'bad_request' ? notYet() : say[e?.message] ? new Error(T(say[e.message])) : problem(e); }
  return personOf(a, !files.length);
}
export function personOf(a, words) { const l = lookOf(a); if (!l) throw unclear('person', words); return l; }
// What to change in a scene that is there already (adjust.js) → { understood, say, … }. scene: adjust.js, describe.
export async function readChanges({ files = [], text }, scene) {
  let images;
  try { images = await toImages(files.slice(0, MAX_THING_PHOTOS), 1280, 0.82); } catch { throw new Error(SAY_THING.bad_image); }
  try { return (await askRoom({ step: 'edit', text: text.trim().slice(0, 600), scene, ...(images.length ? { images } : {}) })).edit; } catch (e) { throw e?.message === 'refusal' || e?.message === 'bad_text' ? new Error(SAY_SAID[e.message]) : problem(e); }
}
// The shapes of one thing, checked. words: it was described, not photographed.
export function thingOf(t, what, words) {
  const pet = what === 'pet', shop = what === 'shop', big = pet ? 1.4 : shop ? 3.6 : 3, // shop: a small building for the plaza (plaza-shop.js), nothing of it moves
    dim = [t?.w, t?.h, t?.d].map((v) => r3(num(v, 0.2, 0.01, big))), mats = [];
  const { parts, moves } = pet ? { parts: t?.found && Array.isArray(t.parts) ? t.parts.slice(0, 32).flatMap((p) => cleanParts([p], dim, mats).map((x) => ({ ...x, of: ['head', 'tail'].includes(p.of) ? p.of : 'body' }))) : [] } : shop ? { parts: (t?.found && Array.isArray(t.parts) ? t.parts : []).slice(0, 60).flatMap((p) => cleanParts([p], dim, mats)) } : cleanMoving(t?.found ? t.parts : [], t?.moves, dim, mats, what === 'deco' ? 80 : 32), fx = pet || shop ? [] : cleanFx(t?.effects);
  if (!parts.length) throw unclear(what, words);
  return { name: String(t.name || (pet ? '' : '物品')).trim().slice(0, 24), cat: shop ? 'floor' : { floor: 'floor', table: 'top', wall: 'wall' }[t.place] || 'top', animal: ['cat', 'dog'].includes(t.animal) ? t.animal : 'other', model: { dim, mats, parts, ...(moves?.length ? { moves } : {}), ...(fx.length ? { fx } : {}) } };
}
// What lies around, checked → one for lands.js, without an id. A model that has no shape that fits is left out.
export function landFrom(t, words) {
  const pieces = (t?.found && Array.isArray(t.pieces) ? t.pieces : []).slice(0, 10).flatMap((p) => {
    const dim = [p?.w, p?.h, p?.d].map((v) => r3(num(v, 1, 0.05, 40))), mats = [], parts = cleanParts((Array.isArray(p?.parts) ? p.parts : []).slice(0, 14), dim, mats).map((x) => (x.g[0] === 'c' && x.g[1] < 0.5 ? { ...x, g: ['c', 0, 0.5, 1, 9] } : x));
    return parts.length ? [{ mats, parts, side: p.side, on: p.on, count: p.count, near: p.near, far: p.far, up: p.up, small: p.small, big: p.big, any: p.turned === 'any', w: Math.max(dim[0], dim[2]), h: dim[1] }] : [];
  });
  if (!pieces.length) throw unclear('land', words);
  const { id: _, ...land } = cleanLand({ id: 'own-new0', name: String(t.name || '').trim(), ground: t.ground, flats: t.flats, pieces });
  return land;
}
// The shapes and what of them moves (motion.js). A shape that does not fit is left out, so the numbers of the others change.
export function cleanMoving(list, moves, dim, mats, most = 32) {
  const parts = [], now = (Array.isArray(list) ? list : []).slice(0, most).map((p) => { const [x] = cleanParts([p], dim, mats); return x ? parts.push(x) - 1 : -1; });
  return { parts, moves: cleanMoves(moves, parts.length, (i) => now[i]) };
}

const num = (v, d, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : d);
const IN = { north: 0, west: Math.PI / 2, east: -Math.PI / 2, south: Math.PI };           // on a wall, looking into the room
const LOOKS = { south: 0, east: Math.PI / 2, west: -Math.PI / 2, north: Math.PI };        // where the front looks
// What a kind of thing opens (objects.js), and which piece of starter.js it stands for.
const MEANS = {
  bed: [null, 'bed'], desk: [null, 'desk'], computer: ['computer', null], chair: [null, null], bookshelf: ['books', 'bookcase'], wardrobe: ['wardrobe', 'wardrobe'], clothes_rack: ['wardrobe', 'wardrobe'],
  drawers: ['dresser', 'dresser'], storage_boxes: ['bins', 'bins'], fridge: ['kitchen', 'fridge'], record_player: ['music', 'music'], speaker: ['music', 'music'], instrument: ['guitar', 'guitar'],
  printer_3d: ['printer', 'printer'], notebook: ['notebook', 'notebook'], knitting: ['yarn', 'yarn'], calendar: ['calendar', 'calendar'], map: ['map', 'map'], lamp: [null, 'lamp'],
};

// A wish in a few words → { understood, name, questions: [{ ask, options }], description }. Either up to three questions, or the
// description. answers: null the first time; then a list of { ask, answer }, and no more questions come.
export const MAX_WISH = 600;
export async function readWish(text, answers = null, place = '') {
  let b;
  try { b = (await askRoom({ step: 'brief', place, text: text.slice(0, MAX_WISH), ...(answers ? { answers } : {}) })).brief; } catch (e) { throw problem(e, true); }
  const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  if (!b?.is_room) throw problem({ message: 'not_a_room' }, true);
  const questions = answers ? [] : (Array.isArray(b.questions) ? b.questions : []).slice(0, 3)
    .map((q) => ({ ask: str(q?.ask, 80), options: (Array.isArray(q?.options) ? q.options : []).map((o) => str(o, 40)).filter(Boolean).slice(0, 4) })).filter((q) => q.ask);
  const out = { understood: str(b.understood, 200), name: str(b.name, 24), questions, description: str(b.description, 1500) };
  if (!questions.length && !out.description) throw problem({ message: 'api' });
  return out;
}

// text: the description the owner agreed to
export async function readRoom(files, text, onStep = () => {}, place = '') {
  let images;
  try { images = await toImages(files.slice(0, MAX_PHOTOS), 1568, 0.8); } catch { throw problem({ message: 'bad_image' }); }
  return makeRoom({ images, text: text.trim().slice(0, 1900) || undefined, place }, onStep);
}
// A whole room in one piece, as somebody's own AI writes it (own-ai.js): the plan, with the shapes inside every item.
export function roomOf(plan) {
  if (!plan?.is_room || !Array.isArray(plan.items) || !plan.items.length) throw problem({ message: 'not_a_room' }, true);
  const room = layOut({ ...plan, items: plan.items.filter((i) => i && typeof i === 'object') }, true), given = plan.items.filter((i) => i && typeof i === 'object');
  room.items.forEach((it, i) => { const parts = cleanParts(given[i].parts, it.dim, room.mats); if (parts.length) it.parts = parts; });
  return { ...room, simple: 0 };
}
export const roomFromWords = (text, onStep = () => {}, place = '') => makeRoom({ text: text.slice(0, 1900), place }, onStep);

async function makeRoom({ images, text, place }, onStep) {
  onStep('look', 0);
  let plan;
  try { plan = (await askRoom({ step: 'room', place, images, text })).plan; } catch (e) { throw problem(e, !images); }
  if (!plan?.is_room || !Array.isArray(plan.items)) throw problem({ message: 'not_a_room' }, !images);
  const room = layOut(place ? { ...plan, place } : plan, true); // what the owner said counts
  onStep('build', 0, room);
  // the shapes: a few pieces per question, with only the photos they are in
  const todo = room.items.map((it, i) => ({ i, it })), groups = [];
  for (let i = 0; i < todo.length; i += 5) groups.push(todo.slice(i, i + 5));
  let done = 0, failed = 0;
  const ask = async (g) => {
    const seen = images ? [...new Set(g.flatMap(({ it }) => it.photos))].filter((n) => images[n]).slice(0, 3) : [], pics = images && (seen.length ? seen : [0]).map((n) => images[n]);
    const list = g.map(({ it }) => ({ name: it.name, type: it.type, w: it.dim[0], h: it.dim[1], d: it.dim[2], color: it.color }));
    try {
      const { pieces } = await askRoom({ step: 'pieces', images: pics, text, items: list });
      for (const p of pieces || []) { const it = g[p.index]?.it, parts = it && cleanParts(p.parts, it.dim, room.mats); if (parts?.length) it.parts = parts; }
    } catch (e) { console.warn('pieces', e); failed += g.length; } // they keep their simple shape
    onStep('build', (done += g.length) / todo.length);
  };
  const line = [...groups];
  await Promise.all([0, 1, 2].map(async () => { while (line.length) await ask(line.shift()); }));
  return { ...room, simple: failed };
}

/* ---------------- the room and where things stand ---------------- */
// more: also inner walls, lofts and other floors → extra, the part of a layout that room.js draws
export function layOut(plan, more = false) {
  const size = { w: r3(num(plan.w, 3.6, 2, 6)), l: r3(num(plan.l, 4.2, 2, 6)), h: r3(num(plan.h, 2.6, 2, 3.4)) };
  const mats = [], wallLen = (w) => (w === 'north' || w === 'south' ? size.w : size.l);
  const f = plan.floor || {}, color = hex(f.color, '#b98457');
  const look = { wall: hex(plan.wall_color, '#f1e8d6'), floor: ['boards', 'tiles'].includes(f.kind) ? { kind: f.kind, color } : color };
  const sides = plan.place === 'outdoor' ? Object.fromEntries(Object.keys(IN).map((w) => [w, isSide(plan.sides?.[w]) ? plan.sides[w] : 'rail'])) : {}, around = isAround(plan.around) ? plan.around : 'grass';
  let doors = 0, wins = 0;
  const openings = (Array.isArray(plan.openings) ? plan.openings : []).slice(0, 10).filter((o) => IN[o?.wall] !== undefined).map((o) => {
    const door = o.kind === 'door', len = wallLen(o.wall), w = num(o.width, door ? 0.85 : 1.1, 0.3, len - 0.3), h = num(o.height, door ? 2 : 1.2, 0.3, size.h - 0.1);
    return { id: door ? (doors++ ? `door-${doors}` : 'door-front') : `win-${++wins}`, wall: o.wall, kind: door ? 'door' : 'window', u: r3(num(o.center, len / 2, w / 2 + 0.1, len - w / 2 - 0.1)), w: r3(w),
      sill: door ? 0 : r3(num(o.sill, 0.9, 0.05, size.h - h - 0.05)), h: r3(h), style: door ? (DOOR_STYLES.some(([s]) => s === o.style) ? o.style : 'wood') : ['two', 'grid', 'arch', 'round', 'tall'].includes(o.style) ? o.style : 'two', ...(o.curtain && !door ? { curtain: true } : {}) };
  });
  if (!doors && !outdoor(sides)) openings.push(standardOpenings(size).find((o) => o.kind === 'door')); // a house needs a front door
  const items = [], covers = {}, taken = [], opened = new Set(), extra = more ? insideOf(plan, size) : null, isUp = (x, z) => extra?.added.find((l) => inRoom(loftOf(l), l).shape.some((q) => x > q[0] && x < q[1] && z > q[2] && z < q[3]));
  const raw = (Array.isArray(plan.items) ? plan.items : []).slice(0, 30);
  raw.forEach((p, i) => {
    const hung = IN[p?.wall] !== undefined, on = Number.isInteger(p?.on) && p.on >= 0 && p.on < i ? items[p.on] : null;
    const w = r3(num(p?.w, 0.4, 0.02, 5)), d = r3(num(p?.d, 0.4, 0.01, 4)), h = r3(num(p?.h, 0.5, 0.01, size.h)), type = String(p?.type || 'other');
    const it = { id: `ph-${i + 1}`, name: String(p?.name || '东西').slice(0, 24), type, dim: [w, h, d], color: hex(p?.color, '#b9b2a6'), photos: (Array.isArray(p?.photos) ? p.photos : []).filter(Number.isInteger).map((n) => n - 1).slice(0, 2) };
    let r = hung ? IN[p.wall] : LOOKS[p?.facing] ?? 0, x = num(p?.x, size.w / 2, 0, size.w), z = num(p?.z, size.l / 2, 0, size.l), y = 0;
    const side = Math.abs(Math.sin(r)) > 0.7, a = Math.min((side ? d : w) / 2, size.w / 2), b = Math.min((side ? w : d) / 2, size.l / 2);
    x = num(x, 0, a, size.w - a); z = num(z, 0, b, size.l - b);
    if (hung) {
      y = r3(num(p.y, 1.2, 0, Math.max(0, size.h - h)));
      if (p.wall === 'north') z = d / 2 + 0.004; if (p.wall === 'south') z = size.l - d / 2 - 0.004; if (p.wall === 'west') x = d / 2 + 0.004; if (p.wall === 'east') x = size.w - d / 2 - 0.004;
      Object.assign(it, { cat: 'wall', wall: p.wall });
    } else if (!on) { // its back is almost at a wall: against it
      const gap = { 0: z - b, 1: size.w - a - x, 2: size.l - b - z, 3: x - a }, back = [0, 3, 2, 1][Math.round(((r + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 2)) % 4];
      if (gap[back] < 0.3) { if (back === 0) z = b + 0.005; if (back === 1) x = size.w - a - 0.005; if (back === 2) z = size.l - b - 0.005; if (back === 3) x = a + 0.005; }
    }
    if (on && !hung) { // measured on the thing it stands on
      const dx = x - on.world[0], dz = z - on.world[2], c = Math.cos(on.world[3]), s = Math.sin(on.world[3]), lx = dx * c - dz * s, lz = dx * s + dz * c;
      it.world = [x, 0, z, r];
      Object.assign(it, { cat: 'top', on: on.id, at: [r3(num(lx, 0, -on.dim[0] / 2, on.dim[0] / 2)), r3(num(p.y, on.dim[1], 0, on.world[1] + on.dim[1]) - on.world[1]), r3(num(lz, 0, -on.dim[2] / 2, on.dim[2] / 2))], r: r3(r - on.world[3]) });
      if (it.at[1] < 0.05) it.at[1] = on.dim[1];
      it.world[1] = on.world[1] + it.at[1];
    } else {
      it.world = [x, y, z, r];
      Object.assign(it, { cat: it.cat || 'floor', at: [r3(x), type === 'rug' ? 0.003 : y, r3(z)], r: r3(r) });
      const loft = p.up === true && it.cat === 'floor' ? isUp(x, z) : null;
      if (loft) { y = loft.h; it.at[1] = r3(it.at[1] + y); it.world[1] = y; }
      if (type !== 'rug') taken.push([x - a, x + a, z - b, z + b, y + h, y, it.id]);
    }
    const [opens, stands] = MEANS[type] || [];
    if (opens && !opened.has(opens)) { opened.add(opens); it.hs = opens; }
    if (stands && !covers[stands]) covers[stands] = it.id;
    it.role = { wardrobe: null, chair: 'chair', bed: 'bed', desk: 'desk', fridge: 'fridge', lamp: 'lamp' }[type] || undefined;
    if (type === 'bed') it.top = r3(Math.min(0.55, h));
    if (type === 'desk') it.top = r3(Math.min(0.78, h));
    it.parts = simpleParts(type, w, h, d, matOf(mats, it.color, 'matte'), mats);
    items.push(it);
  });
  const desk = items.find((i) => i.type === 'desk'); // no computer in sight: the desk itself opens
  if (desk && !opened.has('computer')) desk.hs = 'computer';
  if (extra) {
    if (extra.openings.length) extra.openings = [...openings, ...extra.openings]; else delete extra.openings; // a layout names all of them, or none
    for (const l of extra.added) { // the stairs where they were asked for, if there is room; otherwise where they cover the least
      const at = inRoom(loftOf(l), l), room = [0, size.w, 0, size.l], things = taken.filter((t) => t[5] < 0.1).map((t) => t.slice(0, 4)), s = l.asked, box = s && stairPlan({ h: at.h, stairs: onEdge(at.shape, s) }), hits = (b) => b[0] < -0.02 || b[1] > size.w + 0.02 || b[2] < -0.02 || b[3] > size.l + 0.02 || things.some((t) => Math.min(b[1], t[1]) - Math.max(b[0], t[0]) > 0.05 && Math.min(b[3], t[3]) - Math.max(b[2], t[2]) > 0.05);
      const doors = openings.filter((o) => o.kind === 'door').map((o) => { const u = o.u, k = o.w / 2; return { north: [u - k, u + k, 0, 0.8], south: [u - k, u + k, size.l - 0.8, size.l], west: [0, 0.8, u - k, u + k], east: [size.w - 0.8, size.w, u - k, u + k] }[o.wall]; });
      const stairs = box && !hits(box.box) ? onEdge(at.shape, s) : bestStairs(at.shape, at.h, room, things, doors, s?.way === 'ladder' ? 'ladder' : null);
      delete l.asked; Object.assign(l, toPiece({ ...at, stairs })); taken.push([...stairPlan({ h: at.h, stairs }).box, at.h, 0, l.id]);
    }
  }
  return { size, look, sides, around, openings, items, mats, covers, taken, ...(extra ? { extra } : {}) };
}
function insideOf(plan, size) { // → { added, inner, openings, floors }
  const list = (v, n) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object').slice(0, n), b = { x0: 0, x1: size.w, z0: 0, z1: size.l };
  const rect = (a, least) => { const [x0, x1] = [num(a.x0, 0, 0, size.w), num(a.x1, 0, 0, size.w)].sort((p, q) => p - q), [z0, z1] = [num(a.z0, 0, 0, size.l), num(a.z1, 0, 0, size.l)].sort((p, q) => p - q); return x1 - x0 >= least && z1 - z0 >= least ? [r3(x0), r3(x1), r3(z0), r3(z1)] : null; };
  const added = plan.place === 'outdoor' ? [] : list(plan.lofts, 3).flatMap((l, i) => {
    const shape = list(l.areas, 8).map((a) => rect(a, 0.3)).filter(Boolean); if (!shape.length || areaOf(shape) < 0.5 || size.h < LOW + 0.6) return [];
    const h = r3(Math.min(num(l.height, 1.9, LOW, HIGH), size.h - 0.6)), way = WAYS.includes(l.stairs?.way) ? l.stairs.way : 'out', main = parts(tidy(shape))[0];
    const asked = Number.isFinite(l.stairs?.x) && Number.isFinite(l.stairs?.z) ? { x: l.stairs.x, z: l.stairs.z, dir: null, way } : l.stairs ? { x: 0, z: 0, dir: null, way } : null;
    return [{ id: `add-loft${i + 1}`, kind: 'loft', style: ['wood', 'white', 'glass'].includes(l.style) ? l.style : 'wood', ...toPiece({ h, shape: main, stairs: onEdge(main, asked || { x: size.w / 2, z: size.l, dir: null, way }) }), asked }];
  });
  const openings = [], inner = [];
  list(plan.inner_walls, MAX_INNER).forEach((w, i) => {
    const [i0] = cleanInner([{ id: `in-${i + 1}`, a: w.from, b: w.to, half: w.half === true }], b); if (!i0) return;
    inner.push(i0); const len = lengthOf(i0), high = i0.half ? 0 : size.h;
    if (high) list(w.openings, 4).forEach((o, k) => {
      const door = o.kind === 'door', wide = num(o.width, door ? 0.8 : 1, 0.3, len - 0.2), tall = num(o.height, door ? 2 : 1, 0.3, high - 0.1); if (len < 0.6) return;
      openings.push({ id: `${door ? 'door' : 'win'}-in${i + 1}${k + 1}`, wall: i0.id, kind: door ? 'door' : 'window', u: r3(num(o.center, len / 2, wide / 2 + 0.05, len - wide / 2 - 0.05)), w: r3(wide), h: r3(tall), sill: door ? 0 : r3(num(o.sill, 0.9, 0.05, high - tall - 0.05)),
        style: (door ? DOOR_STYLES : WINDOW_STYLES).some(([s]) => s === o.style) ? o.style : door ? 'open' : 'two', curtain: false });
    });
  });
  const floors = cleanAreas(list(plan.floor_areas, MAX_AREAS).map((a, i) => { const q = rect(a, 0.2); return q && { id: `fl-${i + 1}`, x0: q[0], x1: q[1], z0: q[2], z1: q[3], kind: a.kind, color: hex(a.color, '#d8cbb4') }; }), b);
  return { added, inner, openings, floors };
}

/* ---------------- shapes ---------------- */
const FINISH = { matte: { r: 0.88 }, shiny: { r: 0.3 }, metal: { r: 0.35, m: 0.7 }, glass: { r: 0.12, o: 0.35 }, glow: { r: 0.6 } };
function matOf(mats, c, finish = 'matte') {
  const m = { c, ...(FINISH[finish] || FINISH.matte), ...(finish === 'glow' ? { e: c, i: 0.8 } : {}) }, key = JSON.stringify(m);
  let i = mats.findIndex((x) => JSON.stringify(x) === key);
  if (i < 0) i = mats.push(m) - 1;
  return i;
}
// Parts as the AI gives them: { shape, size: [x, y, z], at: centre, turn: degrees, color, finish }, from the middle of the footprint.
export function cleanParts(list, [w, h, d], mats) {
  const out = [];
  for (const p of (Array.isArray(list) ? list : []).slice(0, 24)) {
    if (![p?.size, p?.at].every((v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite))) continue;
    const s = p.size.map((v, i) => num(v, 0.05, 0.002, [w, h, d][i] * 1.25 + 0.05)), at = p.at;
    if (Math.abs(at[0]) > w * 0.7 + 0.1 || at[1] < -0.02 || at[1] > h * 1.2 + 0.1 || Math.abs(at[2]) > d * 0.7 + 0.1) continue; // not part of this piece
    const m = matOf(mats, hex(p.color, '#b9b2a6'), p.finish), pos = at.map(r3), more = {};
    const t = Array.isArray(p.turn) ? p.turn.slice(0, 3).map((v) => num(v, 0, -360, 360)) : [];
    if (t.length === 3 && t.some(Boolean)) more.r = t.map((v) => r3((v * Math.PI) / 180));
    if (p.shape === 'ball') out.push({ g: ['s', 0.5], s: s.map(r3), at: pos, m, ...more });
    else if (p.shape === 'cylinder' || p.shape === 'cone') out.push({ g: ['c', p.shape === 'cone' ? 0.3 : 0.5, 0.5, 1, 20], s: s.map(r3), at: pos, m, ...more });
    else out.push({ g: ['b', ...s.map(r3)], at: pos, m, ...more });
  }
  return out;
}
// A plain stand-in for a kind of thing, used until its real shape arrives.
export function simpleParts(type, w, h, d, m, mats) {
  const box = (sx, sy, sz, x, y, z, mm = m) => ({ g: ['b', r3(sx), r3(sy), r3(sz)], at: [r3(x), r3(y), r3(z)], m: mm });
  const legs = (y, t = 0.04) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(t, y, t, a * (w / 2 - t), y / 2, b * (d / 2 - t)));
  const light = () => matOf(mats, '#f4f0e6'), dark = () => matOf(mats, '#2e2f34', 'shiny');
  if (type === 'bed') { const y = Math.min(0.5, h); return [box(w, y * 0.6, d, 0, y * 0.3, 0), box(w * 0.96, y * 0.4, d * 0.97, 0, y * 0.8, 0, light()), box(w, h, 0.05, 0, h / 2, -d / 2 + 0.025), box(w * 0.98, 0.08, d * 0.66, 0, y + 0.02, d * 0.15), box(w * 0.7, 0.1, 0.3, 0, y + 0.05, -d / 2 + 0.25, light())]; }
  if (['desk', 'table'].includes(type)) { const y = type === 'desk' ? Math.min(0.78, h) : h; return [box(w, 0.04, d, 0, y - 0.02, 0), ...legs(y - 0.04)]; }
  if (type === 'chair') { const y = Math.min(0.46, h * 0.55); return [box(w, 0.06, d, 0, y, 0), ...legs(y - 0.03), box(w, Math.max(0.1, h - y), 0.05, 0, (h + y) / 2, -d / 2 + 0.025)]; }
  if (type === 'sofa') return [box(w, h * 0.5, d, 0, h * 0.25, 0), box(w, h, d * 0.25, 0, h / 2, -d * 0.375), box(0.16, h * 0.7, d, -w / 2 + 0.08, h * 0.35, 0), box(0.16, h * 0.7, d, w / 2 - 0.08, h * 0.35, 0)];
  if (type === 'bookshelf') { const n = Math.max(1, Math.round(h / 0.36)); return [box(0.03, h, d, -w / 2 + 0.015, h / 2, 0), box(0.03, h, d, w / 2 - 0.015, h / 2, 0), box(w, h, 0.015, 0, h / 2, -d / 2 + 0.008), ...Array.from({ length: n + 1 }, (_, i) => box(w - 0.06, 0.025, d, 0, 0.0125 + ((h - 0.025) * i) / n, 0))]; }
  if (type === 'lamp') return [{ g: ['c', 0.5, 0.5, 1, 20], s: [r3(w * 0.7), 0.03, r3(d * 0.7)], at: [0, 0.015, 0], m }, { g: ['c', 0.5, 0.5, 1, 8], s: [0.025, r3(h * 0.8), 0.025], at: [0, r3(h * 0.4), 0], m }, { g: ['c', 0.35, 0.5, 1, 20], s: [w, r3(h * 0.22), d], at: [0, r3(h * 0.89), 0], m: matOf(mats, '#f6e7c4', 'glow') }];
  if (type === 'planter') return [box(w, h * 0.45, d, 0, h * 0.225, 0), box(w * 0.92, 0.02, d * 0.86, 0, h * 0.46, 0, matOf(mats, '#5b4334')), ...Array.from({ length: Math.max(2, Math.round(w / 0.28)) }, (_, i, n = Math.max(2, Math.round(w / 0.28))) => ({ g: ['s', 0.5], s: [r3(Math.min(0.34, w / n)), r3(h * 0.5), r3(Math.min(0.34, d * 0.8))], at: [r3(((i + 0.5) / n - 0.5) * w * 0.9), r3(h * 0.7), 0], m: matOf(mats, i % 2 ? '#5f9c4a' : '#7dab63') }))];
  if (type === 'tree') return [{ g: ['c', 0.4, 0.5, 1, 8], s: [r3(w * 0.16), r3(h * 0.5), r3(d * 0.16)], at: [0, r3(h * 0.25), 0], m: matOf(mats, '#7a5640') }, { g: ['s', 0.5], s: [w, r3(h * 0.62), d], at: [0, r3(h * 0.68), 0], m: matOf(mats, '#6a9e5a') }];
  if (type === 'plant') return [{ g: ['c', 0.5, 0.38, 1, 16], s: [r3(w * 0.5), r3(h * 0.3), r3(d * 0.5)], at: [0, r3(h * 0.15), 0], m: matOf(mats, '#b9704f') }, { g: ['s', 0.5], s: [w, r3(h * 0.7), d], at: [0, r3(h * 0.65), 0], m: matOf(mats, '#5f9c4a') }];
  if (['computer', 'tv'].includes(type)) return [box(w, h * 0.8, Math.min(d, 0.04), 0, h * 0.6, 0, dark()), box(w * 0.3, 0.02, d, 0, 0.01, 0, dark()), box(0.04, h * 0.25, 0.03, 0, h * 0.12, 0, dark())];
  return [box(w, h, d, 0, h / 2, 0)];
}
