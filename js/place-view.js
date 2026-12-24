// Being in somebody's world: one place at a time in 3D, tabs for the other places, notes, and (mine) arranging.
import { h, toast } from './dom.js';
import { openSheet, closeSheet, area, btn, busy } from './ui.js';
import { onTap } from './stage.js';
import { createPlaceScene, spanOf } from './place-scene.js';
import { createEditor } from './editor.js';
import { showItem, editItem, hasStory, nameOf } from './item-sheet.js';
import { newPlaceForm } from './place-form.js';
import * as store from './store.js';

export async function placeView({ stage, el, go }, worldId, placeId, { alive }) {
  const data = await store.loadWorld(worldId);
  if (!alive()) return null;
  if (!data) { toast('没找到这个家'); go(''); return null; }
  const { world, items } = data, mine = world.owner === store.me().id;
  const places = data.places.sort((a, b) => (a.order || 0) - (b.order || 0)), place = places.find((p) => p.id === placeId) || places[0];
  const reload = (id) => go(`w/${worldId}/${id || ''}`, true);
  const add = () => newPlaceForm({ world: worldId, order: places.length ? Math.max(...places.map((p) => p.order || 0)) + 1 : 0, done: (p) => go(`w/${worldId}/${p.id}/edit`) });
  const head = h('div', { class: 'who' }, h('h1', {}, world.name || world.ownerName), h('p', {}, mine ? world.intro || '这是你的家' : world.intro || world.ownerName + ' 的世界'));
  const bar = h('div', { class: 'bar' }), bottom = h('div', { class: 'bottom' }, bar);
  const notesBtn = btn('留言', () => notesSheet(world, mine));

  if (!place) {
    stage.show(new (await import('three')).Group(), { span: 5 });
    el.replaceChildren(head, h('div', { class: 'empty' }, h('p', {}, mine ? '这里还是一片空地。' : '主人还没开始搭，先留个言吧。'), mine ? btn('建第一个地方', add, 'main') : notesBtn));
    return { dispose() { closeSheet(); } };
  }

  const here = items.filter((i) => i.place === place.id), scene = createPlaceScene(place, here);
  let editor = null;
  stage.show(scene.root, { span: spanOf(place), onTick: () => { scene.lookFrom(stage.camera); editor?.tick(); } });

  const open = (it) => showItem(it, { mine, onTop: scene.childrenOf(it.id), open, edit: () => editItem(it, { done: () => { scene.refresh(it); open(it); } }) });
  const offTap = onTap(stage.el, (e) => {
    if (editor) return;
    for (const x of stage.hits(e, [scene.root])) { const it = scene.itemOf(x.object); if (!it) continue; if (hasStory(it) || mine || scene.childrenOf(it.id).length) open(it); else toast(nameOf(it)); return; }
    closeSheet();
  });
  const tabs = h('nav', { class: 'tabs', 'aria-label': '地方' });
  function paint() {
    tabs.replaceChildren(...places.map((p) => h('button', { type: 'button', class: p === place ? 'on' : '', onclick: () => p !== place && go(`w/${worldId}/${p.id}`) }, p.name)), ...(mine ? [h('button', { type: 'button', class: 'add', onclick: add }, '+ 新地方')] : []));
    el.replaceChildren(head, h('div', { class: 'side' }, notesBtn, mine && !editor ? btn('布置', startEdit, 'main') : null), bottom);
    if (editor) tabs.remove(); else bottom.append(tabs);
    document.body.classList.toggle('editing', !!editor);
  }
  function startEdit() {
    closeSheet();
    editor = createEditor({ stage, scene, items: here, place, only: false, bar, onDone: stop, onPlaceChanged: () => { stage.frame(spanOf(place)); paint(); }, onPlaceRemoved: () => reload() });
    paint();
  }
  function stop() { editor?.dispose(); editor = null; closeSheet(); paint(); }
  paint();
  await scene.ready;
  if (alive() && location.hash.endsWith('/edit')) {
    history.replaceState(null, '', location.pathname + location.search + `#w/${worldId}/${place.id}`); // a refresh should not reopen arranging
    if (mine) startEdit();
  }
  return { dispose() { offTap(); editor?.dispose(); editor = null; scene.dispose(); closeSheet(); document.body.classList.remove('editing'); } };
}

export async function notesSheet(world, mine) {
  const text = area('', { rows: 3, maxlength: 500, placeholder: '来过，留句话' }), list = h('div', { class: 'notes' }, '……');
  const load = async () => {
    const all = await store.notes(world.id);
    list.replaceChildren(...(all.length ? all.map((n) => h('article', {}, h('p', {}, n.text), h('small', {}, `${n.authorName} · ${new Date(n.at).toLocaleDateString('zh-CN')}`, mine || n.author === store.me().id ? h('button', { type: 'button', onclick: async (e) => busy(e.currentTarget, async () => { await store.deleteNote(n); await load(); }) }, '删掉') : null))) : [h('p', { class: 'note' }, '还没有人留言。')]));
  };
  const send = btn('留下', () => busy(send, async () => { if (!text.value.trim()) return; await store.addNote(world.id, text.value.trim()); text.value = ''; await load(); }), 'main');
  openSheet('留言', [text, send, list]);
  load().catch((e) => { list.textContent = e.message; });
}
