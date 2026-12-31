import { isEn, say } from './i18n.js';

// Every clickable thing in the world. `object` on a post must be one of these ids.
// `kind`: "posts" = shows the posts filed under it; "things" = a container you open layer by layer
// (its `parts` are the shelves / drawers, each holding things I add myself, see things.js); other kinds have their own panel.
// `look` says how the parts are drawn: shelf | drawer | box.
const nth = ['一', '二', '三', '四', '五', '六', '七', '八'];
const ord = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const shelves = (n) => Array.from({ length: n }, (_, i) => [String(i + 1), `第${nth[i]}层`, `${ord[i]} shelf`]);
const boxes = (n) => Array.from({ length: n }, (_, i) => [String(i + 1), `第${nth[i]}格`, `${ord[i]} box`]);
const DRAWERS = [['1', '左上抽屉', 'Top left drawer'], ['2', '右上抽屉', 'Top right drawer'], ['3', '左中抽屉', 'Middle left drawer'],
  ['4', '右中抽屉', 'Middle right drawer'], ['5', '左下抽屉', 'Bottom left drawer'], ['6', '右下抽屉', 'Bottom right drawer']];

export const OBJECTS = {
  computer: { name: '我的电脑', hint: '个人项目和作品集', color: '#5b8bd6', kind: 'posts', scene: 'home' },
  printer:  { name: '3D 打印机', hint: '3D 打印作品和过程', color: '#e0894a', kind: 'posts', scene: 'home' },
  books:    { name: '书柜', hint: '一层一层打开看看', color: '#8a6bbf', kind: 'things', scene: 'home', look: 'shelf', parts: shelves(5) },
  dresser:  { name: '斗柜', hint: '抽屉里收着的东西', color: '#b98a5e', kind: 'things', scene: 'home', look: 'drawer', parts: DRAWERS },
  bins:     { name: '收纳格', hint: '一格一格的小东西', color: '#9aa0a6', kind: 'things', scene: 'home', look: 'box', parts: boxes(5) },
  notebook: { name: '笔记本', hint: '手绘和随笔', color: '#d4a03a', kind: 'posts', scene: 'home' },
  yarn:     { name: '毛线篮', hint: '编织作品', color: '#e5b33b', kind: 'posts', scene: 'home' },
  wardrobe: { name: '衣架', hint: '我的穿搭', color: '#c46b8f', kind: 'posts', scene: 'home' },
  music:    { name: '唱片机', hint: '我喜欢的音乐', color: '#3f3f46', kind: 'music', scene: 'home' },
  guitar:   { name: '吉他', hint: '我的弹唱', color: '#b5562c', kind: 'posts', scene: 'home' },
  kitchen:  { name: '冰箱', hint: '做饭和吃到的好东西', color: '#4fa3a5', kind: 'posts', scene: 'home' },
  garden:   { name: '菜园', hint: '种菜日志', color: '#5f9c4a', kind: 'posts', scene: 'home' },
  timeline: { name: '时间卷轴', hint: '我的人生，按时间段铺开', color: '#9c6b3f', kind: 'timeline', scene: 'home', wide: true },
  map:      { name: '旅行地图', hint: '路上的日子', color: '#2f8f83', kind: 'posts', scene: 'home' },
  calendar: { name: '墙上的日历', hint: '……咦，可以约我？', color: '#d9534f', kind: 'calendar', scene: 'home' },
  door:     { name: '门口', hint: '我的名片', color: '#2a2828', kind: 'card', scene: 'home' },
  notepad:  { name: '便签本', hint: '给我留一张便签吧', color: '#f2c94c', kind: 'note', scene: 'home' },
  // Studio (the rented workshop)
  sewing:   { name: '缝纫机', hint: '缝纫作品', color: '#7d8f5a', kind: 'posts', scene: 'studio' },
  gallery:  { name: '工作室挂画', hint: '手工和美术作品', color: '#a0522d', kind: 'posts', scene: 'studio' },
  model:    { name: '木构模型', hint: '古建筑和结构模型', color: '#b07a4a', kind: 'posts', scene: 'studio' },
  seal:     { name: '印章', hint: '我刻的章', color: '#c0392b', kind: 'posts', scene: 'studio' },
  jewelry:  { name: '首饰架', hint: '手工项链和首饰', color: '#b48ac9', kind: 'posts', scene: 'studio' },
  collection: { name: '收藏板', hint: '奖牌、周边、旅行带回来的小东西', color: '#3d7ea6', kind: 'collection', scene: 'studio' },
  // Office desk (placeholder scene)
  office:   { name: '工位', hint: '上班时做的东西', color: '#476a8a', kind: 'posts', scene: 'office' },
};

// Objects a post can be filed under (shown in the publishing page).
export const POSTABLE = Object.entries(OBJECTS).filter(([, o]) => ['posts', 'music', 'collection', 'things'].includes(o.kind)).map(([id, o]) => ({ id, ...o }));

// Pieces of furniture I made clickable in 编辑房间 (room.js: layout.content) are objects too, holding posts and things.
// Call whenever the saved room is read; pages that never read it do not know these.
export const itemObjectId = (itemId) => 'item-' + itemId;
// There is one of each in a house, however many pieces open it. A piece out of the library may be `like` one of these, or like any other object above.
export const SINGLE = ['calendar', 'timeline', 'notepad', 'door'];
// The other scenes of this house: list = [{ id, name, room }], '' is the house itself; at: the one on show. Their furniture is not here,
// but what is filed there can be read and filed from here, under the names content.js gives it: '<scene>:books', or '~books' for the
// house's. places: what the house itself has. Call before registerHouse.
let elsewhere = [];
// Another room of the scene comes on show without a new page (main.js: enter): the list begins again from here.
const FIRST = { ...OBJECTS }, FIRST_POSTABLE = [...POSTABLE];
export function resetObjects() { for (const id of Object.keys(OBJECTS)) delete OBJECTS[id]; Object.assign(OBJECTS, FIRST); POSTABLE.splice(0, POSTABLE.length, ...FIRST_POSTABLE); elsewhere = []; }
const prefix = (id) => (id ? id + ':' : '~');
export function registerScenes(at, list, places) {
  elsewhere = list.filter((s) => s.id !== at);
  for (const s of list) if (s.id) SCENES[s.id] = { name: s.name, built: true };
  const usual = POSTABLE.filter((o) => !o.piece);
  for (const s of elsewhere) {
    if (s.lib) continue; // 我的库 (library.js): only the pieces that are in it
    if (!s.id) SCENES['~home'] = { name: s.name, built: true };
    for (const o of usual) {
      if (s.id ? o.scene !== 'home' || o.id === 'garden' : !places.includes(o.id === 'garden' ? 'garden' : o.scene)) continue;
      const copy = { ...OBJECTS[o.id], ...FIRST[o.id], name: `${s.name} · ${(FIRST[o.id] || o).name}`, scene: s.id || '~home' };
      OBJECTS[prefix(s.id) + o.id] = copy; POSTABLE.push({ id: prefix(s.id) + o.id, ...copy });
    }
  }
}
// My own name and description for one of the objects above, written right in its panel (main.js: words): layout.content['@computer'] = { title, hint }.
const worded = []; // how they were, to begin again from
function word(id, name, hint) {
  const o = OBJECTS[id], i = POSTABLE.findIndex((p) => p.id === id), p = POSTABLE[i]; if (!o || o.piece || !(name || hint)) return;
  const more = { ...(name ? { name, named: true } : {}), ...(hint ? { hint, told: true } : {}) }, mine = OBJECTS[id] = { ...o, ...more }, listed = p && (POSTABLE[i] = { ...p, ...more });
  worded.push(() => { if (OBJECTS[id] === mine) OBJECTS[id] = o; const at = POSTABLE.indexOf(listed); if (p && at >= 0) POSTABLE[at] = p; });
}
export function registerRoom(layout) {
  while (worded.length) worded.pop()();
  for (const id of Object.keys(OBJECTS)) if (OBJECTS[id].piece) delete OBJECTS[id];
  for (let i = POSTABLE.length - 1; i >= 0; i--) if (POSTABLE[i].piece) POSTABLE.splice(i, 1);
  for (const s of [{ here: true, room: layout }, ...elsewhere]) for (const [key, c] of Object.entries(s.room?.content || {})) {
    if (key[0] === '@') { word((s.here ? '' : prefix(s.id)) + key.slice(1), c?.title && (s.here ? '' : s.name + ' · ') + String(c.title), String(c?.hint || '')); continue; }
    if (!c?.name || SINGLE.includes(c.like)) continue; // kept after it is closed again, so its posts still know where they belong
    const o = { color: '#a07a56', kind: 'posts', ...(FIRST[c.like] || {}), name: String(c.name), hint: String(c.hint || ''), scene: !s.here ? s.id || '~home' : ['garden', 'studio', 'office'].find((g) => key.startsWith(g + '-')) || 'home', piece: true };
    const id = (s.here ? '' : prefix(s.id)) + itemObjectId(key);
    OBJECTS[id] = o;
    POSTABLE.push({ id, ...o });
  }
}

// Objects that have no place in this house (own-room.js: house.absent) are not offered anywhere.
export function registerHouse(house) {
  const absent = (Array.isArray(house?.absent) ? house.absent : []).filter((id) => OBJECTS[id]?.scene === 'home');
  const closed = Array.isArray(house?.scenes) ? Object.keys(OBJECTS).filter((id) => ['home', 'studio', 'office'].includes(OBJECTS[id].scene) && !OBJECTS[id].piece && !house.scenes.includes(id === 'garden' ? id : OBJECTS[id].scene)) : [];
  for (const id of [...absent, ...closed]) {
    delete OBJECTS[id];
    const i = POSTABLE.findIndex((o) => o.id === id);
    if (i >= 0) POSTABLE.splice(i, 1);
  }
}

export const SCENES = {
  home:   { name: '家', built: true },
  garden: { name: '菜园', built: true },
  studio: { name: '工作室', built: true },
  office: { name: '公司工位', built: true },
};

// English names for visitors reading in English.
const EN = {
  computer: ['My computer', 'Personal projects & portfolio'], printer: ['3D printer', '3D prints and how I made them'],
  books: ['Bookcase', 'Open it shelf by shelf'], dresser: ['Dresser', "What's in the drawers"], bins: ['Storage boxes', 'Little things, box by box'], notebook: ['Notebook', 'Sketches and notes'], yarn: ['Yarn basket', 'Knitting'],
  wardrobe: ['Clothes rack', 'Outfits'], music: ['Record player', 'Music I love'], guitar: ['Guitar', 'Me singing and playing'],
  kitchen: ['Fridge', 'Cooking and good food'], garden: ['Vegetable garden', 'Garden diary'],
  timeline: ['Scroll', 'My life, laid out in time'], map: ['Travel map', 'Days on the road'], calendar: ['Wall calendar', '…wait, can I book a chat?'],
  door: ['Front door', 'My card'], notepad: ['Notepad', 'Leave me a sticky note'], sewing: ['Sewing machine', 'Sewing projects'],
  gallery: ['Paintings', 'Crafts and artwork'], model: ['Wood model', 'Traditional architecture & structural models'],
  seal: ['Seals', 'Seals I carved'], jewelry: ['Jewelry stand', 'Handmade necklaces'], collection: ['Display board', 'Medals, merch, souvenirs'],
  office: ['Work desk', 'Things I made at work'],
};
export const objName = (id) => (isEn && EN[id] && !OBJECTS[id]?.named ? EN[id][0] : say(OBJECTS[id]?.name) || id);
export const objHint = (id) => (isEn && EN[id] && !OBJECTS[id]?.told ? EN[id][1] : say(OBJECTS[id]?.hint) || '');

// The shelves / drawers of a container object: [{ id: 'books/2', key: '2', name }]
export const partsOf = (objectId) => (OBJECTS[objectId]?.parts || []).map(([key, zh, en]) => ({ id: `${objectId}/${key}`, key, name: isEn ? en : zh }));
