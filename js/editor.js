// The arranging mode, only in my own world: tap to select, drag what is selected, buttons for the rest.
// Every change saves by itself a moment later.
import * as THREE from 'three';
import { h, toast } from './dom.js';
import { openSheet, closeSheet, btn } from './ui.js';
import { onTap, wake } from './stage.js';
import { CATALOG, GROUPS, SWATCHES, buildFurniture } from './catalog.js';
import { defOf, canStandOn, isSurface } from './place-scene.js';
import { dims, num } from './room.js';
import { editItem } from './item-sheet.js';
import { editPlaceForm } from './place-form.js';
import * as store from './store.js';

let thumbs = null; // small pictures of the furniture, drawn once
function drawThumbs() {
  if (thumbs) return thumbs;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), cam = new THREE.PerspectiveCamera(28, 1, 0.01, 50), sc = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff0d8', 2.3);
  r.setSize(144, 144); sun.position.set(2, 4, 3); sc.add(new THREE.HemisphereLight('#fff6e6', '#7d6a58', 1.7), sun); thumbs = {};
  for (const type of Object.keys(CATALOG)) {
    const g = buildFurniture(type), ball = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
    sc.add(g); cam.position.copy(ball.center).add(new THREE.Vector3(0.6, 0.5, 1).normalize().multiplyScalar(ball.radius * 4.3)); cam.lookAt(ball.center);
    r.render(sc, cam); thumbs[type] = r.domElement.toDataURL(); sc.remove(g);
  }
  r.dispose(); r.forceContextLoss(); return thumbs;
}

export function createEditor({ stage, scene, items, place, only, bar, onDone, onPlaceChanged, onPlaceRemoved }) {
  let sel = null, outline = null, drag = null;
  const node = () => sel && scene.nodes.get(sel.id);

  /* ---------- saving ---------- */
  const dirty = new Map(), state = h('small', { class: 'saved' }); let timer = 0, chain = Promise.resolve();
  function touch(it) { dirty.set(it.id, it); state.textContent = '正在保存'; clearTimeout(timer); timer = setTimeout(flush, 600); }
  function flush() {
    clearTimeout(timer); if (!dirty.size) return chain;
    const list = [...dirty.values()]; dirty.clear();
    return (chain = chain.then(() => store.saveItems(list)).then(() => { state.textContent = dirty.size ? '正在保存' : '已保存'; }).catch((e) => {
      list.forEach((i) => { if (!dirty.has(i.id) && items.includes(i)) dirty.set(i.id, i); }); state.textContent = '没存上';
      toast('没存上：' + e.message, 8000, { label: '再试', run: flush });
    }));
  }

  /* ---------- selecting ---------- */
  function select(it) {
    wake();
    if (outline) { stage.scene.remove(outline); outline.dispose(); outline = null; }
    sel = it;
    if (sel) { outline = new THREE.BoxHelper(node().body, '#f19e4a'); stage.scene.add(outline); }
    paint();
  }
  const itemHit = (e) => { for (const x of stage.hits(e, [scene.root])) { const it = scene.itemOf(x.object); if (it) return it; } return null; };
  const offTap = onTap(stage.el, (e) => { if (!drag?.moved) select(itemHit(e)); });

  /* ---------- dragging ---------- */
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), at = new THREE.Vector3();
  const floorAt = (e) => stage.aim(e).ray.intersectPlane(floor, at) && at.clone();
  const world = (it) => { const o = scene.nodes.get(it.id).outer; o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()); };
  const snap = (v) => Math.round(v * 20) / 20;
  function putOnFloor(it, p) { // from anywhere to the floor, keeping the way it faces
    if (it.on) { it.rot = num(it.rot, -1e3, 1e3, 0) + num(items.find((i) => i.id === it.on)?.rot, -1e3, 1e3, 0); it.on = null; }
    const { w, d } = dims(place); it.x = num(snap(p.x), -w / 2 + 0.05, w / 2 - 0.05, 0); it.z = num(snap(p.z), -d / 2 + 0.05, d / 2 - 0.05, 0); it.y = 0;
  }
  function putOnTop(it, hit, host) {
    const o = scene.nodes.get(host.id).outer, p = o.worldToLocal(hit.point.clone());
    if (it.on !== host.id) { const old = it.on ? num(items.find((i) => i.id === it.on)?.rot, -1e3, 1e3, 0) : 0; it.rot = num(it.rot, -1e3, 1e3, 0) + old - num(host.rot, -1e3, 1e3, 0); it.on = host.id; }
    Object.assign(it, { x: p.x, y: Math.max(0, p.y), z: p.z });
  }
  const nrm = new THREE.Vector3();
  function moveTo(e) {
    const it = sel, def = defOf(it);
    if (def?.wall && !place.outdoor) {
      const hit = stage.hits(e, scene.room().walls.filter((w) => w.full.visible).map((w) => w.mesh))[0]; if (!hit) return;
      it.wall = hit.object.userData.wallIndex; it.x = snap(hit.point.x); it.z = snap(hit.point.z); if (def.y !== 0) it.y = Math.max(0, snap(hit.point.y - drag.dy));
    } else if (canStandOn(it)) {
      const hosts = items.filter((i) => i !== it && isSurface(i)).map((i) => scene.nodes.get(i.id)?.body).filter(Boolean);
      const hit = stage.hits(e, hosts).find((x) => nrm.copy(x.face.normal).transformDirection(x.object.matrixWorld).y > 0.7);
      if (hit) putOnTop(it, hit, scene.itemOf(hit.object)); else { const p = floorAt(e); if (p) putOnFloor(it, p); }
    } else { const p = floorAt(e); if (p) putOnFloor(it, p.sub(drag.off)); }
    scene.apply(it);
  }
  function down(e) {
    drag = null;
    if (!sel || !e.isPrimary || itemHit(e) !== sel) return;
    const p = floorAt(e), me = world(sel), wallHit = stage.hits(e, [scene.root])[0];
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, off: p ? p.sub(me).setY(0) : new THREE.Vector3(), dy: wallHit ? wallHit.point.y - me.y : 0 };
    stage.controls.enabled = false; stage.el.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    drag.moved = true; moveTo(e);
  }
  function up() { if (!drag) return; if (drag.moved && sel) touch(sel); stage.controls.enabled = true; const d = drag; setTimeout(() => { if (drag === d) drag = null; }); }
  stage.el.addEventListener('pointerdown', down, true); stage.el.addEventListener('pointermove', move); stage.el.addEventListener('pointerup', up); stage.el.addEventListener('pointercancel', up);

  /* ---------- buttons for the selected item ---------- */
  function turn(q) { sel.rot = num(sel.rot, -1e3, 1e3, 0) + (q * Math.PI) / 4; scene.apply(sel); touch(sel); }
  function grow(k) {
    const was = num(sel.s, 0.3, 4, 1); sel.s = num(+(was * k).toFixed(3), 0.3, 4, 1); const r = sel.s / was;
    for (const c of scene.childrenOf(sel.id)) { c.x *= r; c.y *= r; c.z *= r; scene.apply(c); touch(c); }
    scene.apply(sel); touch(sel);
  }
  async function removeSel() {
    const it = sel, kids = scene.childrenOf(it.id), before = kids.map((k) => ({ ...k }));
    select(null);
    for (const k of kids) { putOnFloor(k, world(k)); scene.apply(k); }
    await flush();
    try { await store.saveItems(kids); await store.deleteItem(it); } catch (e) { kids.forEach((k, i) => { Object.assign(k, before[i]); scene.apply(k); }); return toast('没拿走：' + e.message, 4500); }
    items.splice(items.indexOf(it), 1); scene.remove(it.id);
    toast('拿走了', 6000, { label: '放回来', run: async () => {
      try { await store.saveItems([it]); items.push(it); await scene.refresh(it); kids.forEach((k, i) => { if (items.includes(k)) { Object.assign(k, before[i]); scene.apply(k); } }); await store.saveItems(kids.filter((k) => items.includes(k))); } catch (e) { toast('没放回来：' + e.message, 4500); }
    } });
  }

  /* ---------- adding ---------- */
  function freeSpot(iw, id) { // spiral out from the middle until nothing is in the way
    const { w, d } = dims(place), boxes = items.filter((i) => !i.on && !defOf(i)?.wall && i.type !== 'rug').map((i) => new THREE.Box3().setFromObject(scene.nodes.get(i.id).body));
    for (let n = 0; n < 220; n++) {
      const x = snap(Math.cos(n * 2.4) * 0.22 * Math.sqrt(n)), z = snap(Math.sin(n * 2.4) * 0.22 * Math.sqrt(n));
      if (Math.abs(x) + iw / 2 > w / 2 || Math.abs(z) + id / 2 > d / 2) continue;
      if (!boxes.some((b) => x + iw / 2 > b.min.x && x - iw / 2 < b.max.x && z + id / 2 > b.min.z && z - id / 2 < b.max.z)) return { x, z };
    }
    return { x: 0, z: 0 };
  }
  const base = (extra) => ({ id: store.newId(), world: place.world, place: place.id, y: 0, rot: 0, s: 1, ...extra });
  async function added(it) { items.push(it); await scene.refresh(it); select(it); }
  async function addFurniture(type) {
    const def = CATALOG[type], it = base({ kind: 'furn', type, ...freeSpot(def.size[0], def.size[2]) });
    if (def.wall) { const shown = scene.room().walls.find((w) => w.full.visible); it.wall = shown ? shown.i : 0; it.y = def.y; }
    closeSheet();
    try { await store.saveItems([it]); await added(it); } catch (e) { toast('没放进去：' + e.message, 4500); }
  }
  function furnitureSheet() {
    const pics = drawThumbs();
    openSheet('家具', GROUPS.map((g) => [h('h3', {}, g), h('div', { class: 'shop' }, Object.entries(CATALOG).filter(([, d]) => d.group === g && !(d.wall && place.outdoor)).map(([type, d]) =>
      h('button', { type: 'button', 'data-type': type, onclick: () => addFurniture(type) }, h('img', { src: pics[type], alt: '' }), d.name)))]).flat());
  }
  const photoThing = () => editItem(null, { base: () => base({ kind: 'thing', ...freeSpot(0.4, 0.4) }), done: added });
  function colors() {
    const it = sel, set = (c) => { it.color = c; scene.refresh(it); touch(it); }, own = h('input', { type: 'color' });
    own.value = it.color || defOf(it).color; own.addEventListener('change', () => set(own.value));
    openSheet('颜色', [h('div', { class: 'swatches' }, SWATCHES.map((c) => h('button', { type: 'button', 'aria-label': c, style: { background: c }, onclick: () => set(c) }))), h('label', { class: 'field' }, h('span', {}, '自己调'), own)]);
  }

  function paint() {
    const def = sel && defOf(sel), row = (...b) => h('div', { class: 'tools' }, b);
    bar.replaceChildren(...(sel ? [
      h('p', { class: 'bar-tip' }, h('b', {}, sel.name || def?.name || '一件东西'), '按住它拖动', state),
      row(def?.wall ? null : btn('左转', () => turn(1)), def?.wall ? null : btn('右转', () => turn(-1)), btn('小一点', () => grow(1 / 1.12)), btn('大一点', () => grow(1.12)), def ? btn('颜色', colors) : null,
        btn('故事', () => { const it = sel; editItem(it, { done: async () => { await scene.refresh(it); if (sel === it) select(it); } }); }), btn('拿走', removeSel, 'danger'), btn('选好了', () => select(null), 'main')),
    ] : [
      h('p', { class: 'bar-tip' }, '点一件东西选中它，空白处拖动转视角', state),
      row(btn('拍一件东西', photoThing, 'main'), btn('家具', furnitureSheet), btn('改这个地方', () => editPlaceForm({ place, scene, only, changed: onPlaceChanged, removed: onPlaceRemoved })), btn('布置好了', async () => { await flush(); onDone(); })),
    ]));
  }
  paint();
  return {
    tick: () => { if (outline) { outline.visible = node()?.outer.visible ?? false; outline.update(); } },
    dispose() {
      flush(); select(null); offTap(); stage.controls.enabled = true; bar.replaceChildren();
      stage.el.removeEventListener('pointerdown', down, true); stage.el.removeEventListener('pointermove', move); stage.el.removeEventListener('pointerup', up); stage.el.removeEventListener('pointercancel', up);
    },
  };
}
