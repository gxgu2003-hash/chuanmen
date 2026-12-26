// "A place": make a new one (from a template, empty, or from a photo of the real room) or change one.
// A room photo is read by the AI first (room-ai.js); if that is not set up or fails, by the rough browser guess (detect.js).
import { h, toast } from './dom.js';
import { openSheet, closeSheet, field, input, btn, slider, busy, sureBtn } from './ui.js';
import { PLACE_TYPES, CATALOG } from './catalog.js';
import { newPlace, starterItems } from './demo.js';
import { readRoom, layOut } from './detect.js';
import { askAI } from './room-ai.js';
import { planToItems } from './room-plan.js';
import * as store from './store.js';

const color = (value) => { const el = h('input', { type: 'color' }); el.value = value; return el; };

export function newPlaceForm({ world, order, done }) {
  let type = order ? 'empty' : 'home', guess = null, picked = new Set();
  const name = input('', { maxlength: 20 }), chips = h('div', { class: 'chips' }), rows = h('div'), photoBox = h('div');
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  let w, d, withStart;
  function paint() {
    const t = PLACE_TYPES[type];
    name.placeholder = type === 'empty' ? '比如：外婆家、琴房' : t.name;
    chips.replaceChildren(...Object.entries(PLACE_TYPES).map(([k, v]) => h('button', { type: 'button', class: 'chip' + (k === type ? ' on' : ''), onclick: () => { type = k; paint(); } }, v.name)));
    const ai = guess?.how === 'ai';
    w = slider(ai ? guess.w : t.w, 2, 12, 0.5, ' 米'); d = slider(ai ? guess.d : t.d, 2, 12, 0.5, ' 米');
    withStart = h('input', { type: 'checkbox' }); withStart.checked = true;
    rows.replaceChildren(field('多宽', w.el), field('多深', d.el), t.start.length && !guess ? h('label', { class: 'check' }, withStart, '先放几件家具，省得从空房间开始') : '');
  }
  function paintPhoto() {
    if (!guess) return photoBox.replaceChildren(btn('拍一张房间照片，照着搭', () => file.click(), 'wide'), h('small', { class: 'note' }, store.hasRoomAI ? '可以不拍。照片会发给 Anthropic 的 AI（Claude）看，用来估房间大小、颜色和家具位置；串门自己不存这张照片。站在门口往里拍，效果最好。' : '可以不拍。照片只在你的手机上看一眼，不会上传。站在门口往里拍，效果最好。'));
    photoBox.replaceChildren(h('div', { class: 'guess' },
      h('p', {}, guess.found.length ? '照片里认出了这些，点掉不对的：' : guess.failed ? '识别工具没下载成功，先用了照片里的墙和地板颜色。' : '没认出家具，先用了照片里的墙和地板颜色。'),
      h('div', { class: 'chips' }, guess.found.map((f) => h('button', { type: 'button', class: 'chip' + (picked.has(f) ? ' on' : ''), onclick: () => { picked.has(f) ? picked.delete(f) : picked.add(f); paintPhoto(); } }, CATALOG[f.type].name))),
      h('p', { class: 'dots' }, '墙', h('i', { style: { background: guess.wall || '#efe3cf' } }), '地板', h('i', { style: { background: guess.floor || '#c9a27a' } }), guess.how === 'ai' ? `AI 估的大小：${guess.w} × ${guess.d} 米，下面可以改` : ''),
      btn('换一张照片', () => file.click(), 'plain'), btn('不用照片', () => { guess = null; paint(); paintPhoto(); }, 'plain')));
  }
  file.addEventListener('change', async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    guess = null;
    if (store.hasRoomAI) {
      photoBox.replaceChildren(h('p', { class: 'wait' }, '正在让 AI 看这张照片，大约要半分钟……'));
      try { guess = await askAI(f); } catch (e) { console.warn('room AI', e); toast(e.message + '。先用手机上的粗略识别', 5000); }
    }
    if (!guess) {
      photoBox.replaceChildren(h('p', { class: 'wait' }, '正在看这张照片。第一次要下载识别工具，稍等一会儿……'));
      try { guess = await readRoom(f); } catch { guess = null; toast('打不开这张照片，换一张试试'); }
    }
    picked = new Set(guess?.found || []);
    paint(); paintPhoto();
  });
  const save = btn('建好它', () => busy(save, async () => {
    const t = PLACE_TYPES[type], ai = guess?.how === 'ai';
    const extra = { w: w.get(), d: d.get(), ...(name.value.trim() ? { name: name.value.trim() } : {}), ...(ai && !t.outdoor ? { h: guess.h } : {}),
      ...(guess?.floor ? { floor: guess.floor } : {}), ...(guess?.wall && !t.outdoor ? { wall: guess.wall } : {}) };
    const p = newPlace(type, world, order, extra);
    const items = ai ? planToItems(guess.found, picked, p, CATALOG, store.newId, guess) : guess ? layOut([...picked], p) : withStart.checked ? starterItems(type, world, p.id).map((i) => ({ ...i, x: (i.x * p.w) / t.w, z: (i.z * p.d) / t.d })) : [];
    await store.savePlace(p); await store.saveItems(items); closeSheet(); done(p);
  }), 'main wide');
  paint(); paintPhoto();
  openSheet('新地方', [field('是什么地方', chips), field('名字', name), photoBox, rows, file, save]);
}

export function editPlaceForm({ place, scene, only, changed, removed }) {
  const before = { ...place }, name = input(place.name, { maxlength: 20 }), wall = color(place.wall), floor = color(place.floor);
  let saved = false;
  const live = () => { Object.assign(place, { w: w.get(), d: d.get(), wall: wall.value, floor: floor.value, ...(h2 ? { h: h2.get() } : {}) }); scene.rebuildRoom(); };
  const w = slider(place.w, 2, 12, 0.5, ' 米', () => live()), d = slider(place.d, 2, 12, 0.5, ' 米', () => live()), h2 = place.outdoor ? null : slider(place.h, 2, 4, 0.1, ' 米', () => live());
  wall.addEventListener('input', live); floor.addEventListener('input', live);
  const save = btn('保存', () => busy(save, async () => {
    place.name = name.value.trim() || place.name; await store.savePlace(place); await store.saveItems(scene.fitAll()); saved = true; closeSheet(); changed();
  }), 'main wide');
  openSheet('这个地方', [field('名字', name), field('多宽', w.el), field('多深', d.el), h2 && field('多高', h2.el), h('div', { class: 'two' }, field(place.outdoor ? '栅栏颜色' : '墙的颜色', wall), field(place.outdoor ? '地面颜色' : '地板颜色', floor)), save,
    only ? null : sureBtn('拆掉这个地方', '里面的东西会一起没有，再点一次确定', async () => { await store.deletePlace(place); saved = true; closeSheet(); removed(); })],
  { closed: () => { if (!saved) { Object.assign(place, before); scene.rebuildRoom(); } } });
}
