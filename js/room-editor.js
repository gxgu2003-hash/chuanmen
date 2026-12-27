// 编辑房间 (owner only), for the scene that is on show (home, garden, studio, office): see every piece of furniture, window and door; move, turn, resize, restyle, put away, add.
// It edits a draft layout (format: room.js) and shows it live; nothing is stored until 保存.
//   tap a piece = select it · drag the selected piece = move it · drag anywhere else = look around
import * as THREE from 'three';
import { h } from './dom.js';
import { KINDS, buildKind } from './furniture.js';
import { WINDOW_STYLES, DOOR_STYLES, addWall } from './walls.js';
import { r3, partOf } from './room.js';
import { mat } from './kit.js';
import { OBJECTS } from './objects.js';
import { createPlanView } from './room-plan.js';

const TABS = [['house', '房间'], ['floor', '家具'], ['top', '桌上的'], ['wall', '墙上的'], ['window', '窗户'], ['door', '门']];
const DEG = Math.PI / 180;
const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const newId = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// scenes: { <id>: { id, title, room, root (everything a finger can land on), noteAnchor } }
export function createRoomEditor({ scenes, scene, camera, controls, host, canvas, flyTo, preview, save, getNotes, moveNote, onOpen, onClose, toast }) {
  let area = scenes.home, room = area.room, plan = room.plan; // the scene being edited; set in start()
  let open = false, draft = {}, saved = '{}', undo = [], lastTag = '', lastAt = 0;
  let sel = null;            // { type: 'item' | 'opening', id }
  let tab = 'floor', adding = false, leaving = false, busy = false;
  let drag = null, rows = [], stuck = [];

  /* ---------------- the draft ---------------- */
  // The whole saved layout; this scene's part of it is read with here() and written with own().
  const here = () => partOf(draft, area.id);
  const own = () => (area.id === 'home' ? draft : (draft[area.id] = draft[area.id] || {}));
  function asBuilt() { // the draft with this scene as it was built; what can be opened stays
    const d = clone(draft);
    if (area.id === 'home') for (const k of ['size', 'items', 'added', 'openings']) delete d[k]; else delete d[area.id];
    return d;
  }
  const same = (a, b) => plan.same(a, b), bounds = () => plan.bounds(room.size);
  const itemOf = (id) => room.items.get(id);
  const openings = () => room.openings; // as they stand now: the draft is always on show, and each one fits its wall
  const openingOf = (id) => openings().find((o) => o.id === id);
  const isOriginal = (id) => room.defaultOpenings.some((o) => o.id === id);
  const dirty = () => JSON.stringify(draft) !== saved;

  // Every change goes through here. Quick repeats with the same tag (holding ＋) are one step for 撤销.
  function change(fn, tag = '') {
    const before = JSON.stringify(draft), now = performance.now();
    fn();
    if (JSON.stringify(draft) === before) return;
    if (!tag || tag !== lastTag || (now - lastAt > 900 && !flat.dragging)) undo.push(before);
    if (!tag.startsWith('size-')) measured = null;
    lastTag = tag; lastAt = now;
    show();
  }
  function show() { preview(draft); outline(); for (const f of rows) f(); paintHead(); }
  function entry(it) {
    if (it.added) return own().added.find((a) => a.id === it.id);
    const o = own(); o.items = o.items || {};
    return (o.items[it.id] = o.items[it.id] || {});
  }
  // The house itself. Everything is measured once, before the first change of a row of changes,
  // so making a room smaller and then bigger again puts the furniture back where it was.
  let measured = null; // { draft, move } or null
  function setSize(next, tag) {
    const size = plan.clean(next);
    if (same(size, room.size)) return;
    const from = measured || { draft: clone(draft), move: room.measure() };
    change(() => {
      const to = from.move(size);
      draft = clone(from.draft);
      const o = own();
      if (same(size, plan.original)) delete o.size; else o.size = size;
      for (const [id, p] of Object.entries(to.items)) moveTo(itemOf(id), p);
      if (o.openings || to.openings.some((o) => Math.abs(o.u - room.defaultOpenings.find((d) => d.id === o.id)?.u) > 0.001)) o.openings = to.openings;
    }, 'size-' + tag);
    measured = from;
  }
  // The 2D view: on while the 「房间」 tab is open.
  const flat = createPlanView({ host, resize(size, first) { if (first) lastTag = ''; setSize(size, 'drag'); }, onPick: () => paint() });
  function moveTo(it, p) { // only what really changes is written down
    const now = room.pose(it, here()), patch = {};
    for (const k in p) if (Math.abs(p[k] - now[k]) > 0.0015) patch[k] = p[k];
    if (Object.keys(patch).length) Object.assign(entry(it), patch);
  }
  // Where a piece belongs as built, seen from the house as it is now.
  function originalPlace(it) {
    if (it.parent || same(room.size, plan.original)) return;
    const size = room.size, now = clone(draft);
    preview(asBuilt()); const move = room.measure(); preview(now);
    moveTo(it, move(size).items[it.id]);
  }
  const patchItem = (it, patch, tag) => change(() => Object.assign(entry(it), patch), tag);
  function patchOpening(id, patch, tag) {
    const list = clone(openings()), i = list.findIndex((o) => o.id === id);
    const next = { ...list[i], ...patch };
    const ok = next.off ? next : room.fit(next, list);
    if (!ok) { toast('这面墙上放不下了，先挪开旁边的'); return false; }
    list[i] = ok;
    change(() => { own().openings = list; }, tag);
    return true;
  }
  // Can it be clicked open, or is it only for show? key: the piece's id, or '@' + object id for things elsewhere.
  function setContent(key, patch, tag) {
    change(() => { draft.content = { ...draft.content, [key]: { ...draft.content?.[key], ...patch } }; }, tag);
  }
  const isOpenable = (it) => !!room.objectOf(it);
  function doUndo() {
    if (!undo.length) return;
    draft = JSON.parse(undo.pop()); lastTag = ''; measured = null;
    show(); checkSel(); flat.refresh(); paint();
  }
  function checkSel() {
    if (sel?.type === 'item' && !draftHas(sel.id)) sel = null;
    if (sel?.type === 'opening' && !openingOf(sel.id)) sel = null;
    outline();
  }
  const draftHas = (id) => !!itemOf(id);

  /* ---------------- outline around the selected piece ---------------- */
  const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#f19e4a', depthTest: false, transparent: true }));
  box.renderOrder = 20; box.matrixAutoUpdate = false; box.visible = false; box.userData.ghost = true; box.raycast = () => {};
  scene.add(box);
  function selBox() { // → { matrix, box } in the coordinates of the piece
    if (sel?.type === 'item') {
      const it = itemOf(sel.id);
      return it && room.shown(it) ? { matrix: it.body.matrixWorld, box: room.boxOf(it) } : null;
    }
    const o = sel && openingOf(sel.id), w = o && !o.off && room.wallById(o.wall);
    return w ? { matrix: w.group.matrixWorld, box: new THREE.Box3(new THREE.Vector3(o.u - o.w / 2 - 0.04, o.sill - 0.04, -0.09), new THREE.Vector3(o.u + o.w / 2 + 0.04, o.sill + o.h + 0.04, 0.09)) } : null;
  }
  function outline() {
    const s = open && selBox();
    box.visible = !!s && !s.box.isEmpty();
    if (!box.visible) return;
    const c = s.box.getCenter(new THREE.Vector3()), d = s.box.getSize(new THREE.Vector3()).addScalar(0.01);
    box.matrix.copy(s.matrix).multiply(new THREE.Matrix4().compose(c, new THREE.Quaternion(), d));
    box.matrixWorldNeedsUpdate = true;
  }

  /* ---------------- touching the room ---------------- */
  const ray = new THREE.Raycaster();
  function aim(x, y) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
  }
  const seen = (o) => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
  function hitAt(x, y) { // → { type, id, point } of the piece under the finger
    aim(x, y);
    const hit = ray.intersectObjects(area.roots, true).find((i) => i.object.isMesh && seen(i.object));
    if (!hit) return null;
    for (let n = hit.object; n && n !== room.root; n = n.parent) {
      if (n.userData.item) return !itemOf(n.userData.item) ? null : { type: 'item', id: n.userData.item, point: hit.point };
      const w = room.walls.find((q) => q.id && q.group === n);
      if (w) {
        const p = w.group.worldToLocal(hit.point.clone());
        const o = openings().find((q) => q.wall === w.id && !q.off && Math.abs(p.x - q.u) < q.w / 2 + 0.07 && p.y > q.sill - 0.07 && p.y < q.sill + q.h + 0.07);
        return o ? { type: 'opening', id: o.id, point: hit.point } : null;
      }
    }
    return null;
  }
  function within(id, top) { for (let i = itemOf(id); i; i = i.parent) if (i.id === top) return true; return false; }
  function grabbed(x, y) { // is the finger on the selected piece?
    if (!sel) return null;
    const hit = hitAt(x, y);
    if (hit && hit.type === sel.type && (hit.id === sel.id || (sel.type === 'item' && within(hit.id, sel.id)))) return hit.point;
    const s = selBox(); // small things are hard to hit exactly: near them is good enough
    if (!s) return null;
    const size = s.box.getSize(new THREE.Vector3());
    if (Math.max(size.x, size.y, size.z) > 0.5) return null;
    const local = ray.ray.clone().applyMatrix4(new THREE.Matrix4().copy(s.matrix).invert());
    const p = local.intersectBox(s.box.clone().expandByScalar(0.05), new THREE.Vector3());
    return p && p.applyMatrix4(s.matrix);
  }

  // The wall under the finger: [wall, u, y]. Walls cut away for the view do not count, except the one the piece is on.
  function wallUnder(own) {
    let best = null, bd = Infinity;
    for (const w of room.outer()) {
      if (w !== own && !w.full.visible) continue;
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(w.n, room.root.localToWorld(new THREE.Vector3(w.a[0], 0, w.a[1])));
      const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
      if (!p) continue;
      const q = room.root.worldToLocal(p.clone()), u = room.onWall(w, q.x, q.z).u;
      if (w !== own && (u < 0 || u > w.len || p.y < 0 || p.y > w.top(clamp(u, 0, w.len)))) continue;
      const d = p.distanceTo(ray.ray.origin) + (w === own ? 0 : 0.05);
      const inside = u >= 0 && u <= w.len && p.y >= -0.3 && p.y <= bounds().h + 0.2;
      if (inside && d < bd) { bd = d; best = [w, u, p.y]; }
    }
    return best;
  }

  function down(e) {
    if (!open || busy) return;
    if (!e.isPrimary) { endDrag(); return; }
    const p = grabbed(e.clientX, e.clientY);
    if (!p) return;
    controls.enabled = false;
    drag = { id: e.pointerId, before: JSON.stringify(draft), point: p.clone(), next: null, moved: false, x: e.clientX, y: e.clientY };
    if (sel.type === 'item') {
      const it = itemOf(sel.id);
      drag.start = room.pose(it, here());
      if (it.cat === 'wall') { const w = room.wallOf(it), at = wallUnder(w); drag.wall = w; drag.du = at ? room.onWall(w, drag.start.x, drag.start.z).u - at[1] : 0; drag.dy = at ? drag.start.y - at[2] : 0; }
    } else {
      const o = openingOf(sel.id), w = room.wallById(o.wall), at = wallUnder(w);
      drag.start = { ...o }; drag.du = at ? o.u - at[1] : 0; drag.dy = at ? o.sill - at[2] : 0;
    }
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    drag.moved = true; drag.next = [e.clientX, e.clientY]; // applied once per frame, in step()
  }
  function endDrag() {
    if (!drag) return;
    step();
    if (drag.moved && JSON.stringify(draft) !== drag.before) { undo.push(drag.before); lastTag = ''; measured = null; paintHead(); }
    drag = null; controls.enabled = true;
  }
  function step() {
    if (open) { thumbs.step(); flat.step(); }
    if (!drag?.next) return;
    aim(...drag.next); drag.next = null;
    if (sel.type === 'opening') {
      const o = openingOf(sel.id), wall = room.wallById(o.wall);
      const at = wall.interior ? innerWall(wall) : wallUnder(wall);
      if (!at) return;
      const list = clone(openings()), i = list.findIndex((q) => q.id === o.id);
      const ok = room.fit({ ...o, wall: at[0].id, w: drag.start.w, h: drag.start.h, u: at[1] + drag.du, sill: o.kind === 'door' ? 0 : at[2] + drag.dy }, list);
      if (!ok) return;
      list[i] = ok; own().openings = list;
      return show();
    }
    const it = itemOf(sel.id);
    if (it.cat === 'wall') {
      const at = wallUnder(room.wallOf(it));
      if (!at) return;
      const [w, u, y] = at, p = room.wallPose(w, clamp(u + drag.du, 0.05, w.len - 0.05), it.inset);
      Object.assign(entry(it), { x: r3(p.x), z: r3(p.z), r: r3(p.r), y: r3(clamp(y + drag.dy, 0, bounds().h - 0.1)) });
      return show();
    }
    const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -drag.point.y), new THREE.Vector3());
    if (!at) return;
    const from = drag.point.clone(), ps = it.parent ? room.pose(it.parent, here()) : { sx: 1, sz: 1 };
    if (it.parent) { it.parent.group.worldToLocal(from); it.parent.group.worldToLocal(at); }
    let x = drag.start.x + (at.x - from.x) / ps.sx, z = drag.start.z + (at.z - from.z) / ps.sz;
    if (!it.parent) { const b = bounds(); x = clamp(x, b.x0, b.x1); z = clamp(z, b.z0, b.z1); }
    Object.assign(entry(it), { x: r3(x), z: r3(z) });
    show();
  }
  function innerWall(w) { // the bathroom wall is always cut low, so slide along its foot
    const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return p && [w, room.onWall(w, p.x, p.z).u, 0];
  }
  host.addEventListener('pointerdown', down, true); // before the camera controls get it
  addEventListener('pointermove', move);
  addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) endDrag(); });
  addEventListener('pointercancel', endDrag);

  function tap(e) { // main.js: a short press that was not a drag
    if (busy) return;
    const hit = hitAt(e.clientX, e.clientY);
    select(hit && { type: hit.type, id: hit.id });
  }

  /* ---------------- selecting ---------------- */
  function select(next, look = false) {
    sel = next; adding = false;
    if (sel?.type === 'item') tab = itemOf(sel.id).cat;
    if (sel?.type === 'opening') tab = openingOf(sel.id).kind;
    outline(); paint();
    if (sel && look) lookAt();
  }
  function lookAt() {
    const s = selBox();
    if (!s) return;
    const b = s.box.clone().applyMatrix4(s.matrix), c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()).length();
    let dir = camera.position.clone().sub(controls.target).normalize();
    const w = sel.type === 'opening' ? room.wallById(openingOf(sel.id).wall) : itemOf(sel.id).cat === 'wall' ? room.wallOf(itemOf(sel.id)) : null;
    if (w && !w.interior) dir = w.n.clone().negate().setY(0.62).normalize(); // from inside, or the wall would be cut away
    flyTo(c, c.clone().addScaledVector(dir, clamp(size * 2.4, 3, 7) * (camera.aspect < 1.1 ? 1.25 : 1)), 600);
  }

  /* ---------------- adding ---------------- */
  function addPiece(kind) {
    const id = newId(area.id === 'home' ? 'add' : area.id + '-add'), [x, y, z] = plan.put;
    change(() => { const o = own(); (o.added = o.added || []).push({ id, kind, style: KINDS[kind].styles[0][0], x, y, z, r: 0 }); });
    select({ type: 'item', id }, true);
    toast('放好了，拖到你要的地方');
  }
  function addOpening(kind) {
    const walls = room.outer().sort((a, b) => (b.full.visible - a.full.visible) || b.len - a.len);
    const base = kind === 'door' ? { w: 0.82, sill: 0, h: 1.95, style: 'wood' } : { w: 0.7, sill: 0.95, h: 0.9, style: 'two', curtain: false };
    const id = newId(kind === 'door' ? 'door' : 'win'), list = clone(openings());
    for (const w of walls) {
      const o = room.fit({ id, wall: w.id, kind, u: w.len / 2, ...base }, list);
      if (!o || o.w < base.w * 0.8) continue;
      change(() => { own().openings = [...list, o]; });
      return select({ type: 'opening', id }, true);
    }
    toast('墙上没有空位了，先收起一扇');
  }
  function remove() {
    const { type, id } = sel;
    sel = null;
    change(() => {
      if (type === 'opening') own().openings = clone(openings()).filter((o) => o.id !== id);
      else own().added = own().added.filter((a) => a.id !== id);
    });
    outline(); paint();
  }

  /* ---------------- small pictures ---------------- */
  const thumbs = (() => {
    const cache = new Map(), queue = [];
    let gl = null, sc, cam;
    function draw(make) {
      if (!gl) {
        gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        gl.setSize(160, 120, false);
        sc = new THREE.Scene(); cam = new THREE.PerspectiveCamera(28, 160 / 120, 0.01, 60);
        sc.add(new THREE.HemisphereLight('#fff6e8', '#8a7766', 2.4));
        const k = new THREE.DirectionalLight('#fff1dc', 2.2); k.position.set(2, 4, 3); sc.add(k);
      }
      const g = make();
      sc.add(g); g.updateMatrixWorld(true);
      const s = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
      cam.position.copy(s.center).add(new THREE.Vector3(0.75, 0.6, 1).normalize().multiplyScalar(Math.max(0.05, s.radius) / Math.sin(14 * DEG) * 0.95));
      cam.lookAt(s.center);
      gl.render(sc, cam);
      sc.remove(g);
      return gl.domElement.toDataURL();
    }
    return {
      img(key, make) {
        const el = h('img', { alt: '', class: 're-pic' });
        if (cache.has(key)) el.src = cache.get(key); else queue.push([key, make, el]);
        return el;
      },
      step() { // two a frame, so the room stays smooth
        for (let i = 0; i < 2 && queue.length; i++) {
          const [key, make, el] = queue.shift();
          if (!el.isConnected) continue;
          if (!cache.has(key)) cache.set(key, draw(make));
          el.src = cache.get(key);
        }
      },
      stop() { queue.length = 0; if (gl) { gl.dispose(); gl.forceContextLoss(); gl = null; } },
    };
  })();
  const picItem = (it) => thumbs.img(`i:${it.id}:${it.style}`, () => { const g = new THREE.Group(), b = it.body.clone(true); b.traverse((o) => { if (o.userData.thing) o.visible = false; }); g.add(b); return g; });
  const picKind = (kind, style, params, id = '') => thumbs.img(`k:${kind}:${style}:${id}`, () => { const g = new THREE.Group(); buildKind(g, kind, style, params); return g; });
  const picOpening = (o) => thumbs.img(`o:${o.kind}:${o.style}:${o.w}:${o.h}:${o.curtain}`, () => {
    const g = new THREE.Group(), list = [], len = o.w + 0.5, sill = o.kind === 'door' ? 0 : 0.25;
    addWall(g, list, { a: [0, 0], b: [len, 0], center: [len / 2, 1], material: mat('#8b6448'), top: () => sill + o.h + 0.22, openings: [{ kind: o.kind, u0: 0.25, u1: 0.25 + o.w, sill, head: sill + o.h, style: o.style, curtain: o.curtain }] });
    list[0].stub.visible = false;
    return g;
  });

  /* ---------------- the panel ---------------- */
  const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: 're-btn ' + cls, onclick }, label);
  const undoBtn = btn('撤销', doUndo), saveBtn = btn('保存', doSave, 'main');
  const head = h('div', { class: 're-head' }), body = h('div', { class: 're-body' });
  const root = h('section', { class: 're', 'aria-label': '编辑房间', hidden: true }, head, body);
  document.body.append(root);

  function paintHead() { undoBtn.disabled = !undo.length || busy; saveBtn.disabled = !dirty() || busy; saveBtn.textContent = busy ? '保存中…' : '保存'; }
  function paint() {
    paintHead();
    rows = [];
    const drawn = open && tab === 'house' && !sel && !adding;
    if (drawn) flat.show(room); else flat.hide();
    root.classList.toggle('drawn', drawn);
    head.replaceChildren(...(leaving
      ? [h('b', {}, '有改动还没保存'), h('span', { class: 're-gap' }), btn('继续编辑', () => { leaving = false; paint(); }), btn('不保存，退出', () => close(true), 'warn')]
      : [h('b', {}, area.title), h('span', { class: 're-gap' }), undoBtn, btn('退出', () => close()), saveBtn]));
    body.replaceChildren(...(adding ? addView() : sel ? detailView() : listView()));
    body.scrollTop = 0;
  }

  function card(pic, name, { off, onpick, ontoggle, opens = false, what = '放在房间里' }) {
    return h('div', { class: 're-card' + (off ? ' off' : '') },
      h('button', { type: 'button', class: 're-pick', onclick: onpick }, pic, h('span', {}, name)),
      opens ? h('i', { class: 're-opens' }, '能点') : null,
      ontoggle ? h('button', { type: 'button', class: 're-switch' + (off ? '' : ' on'), role: 'switch', 'aria-checked': String(!off), 'aria-label': `${name}：${what}`, onclick: ontoggle }) : null);
  }
  function openingName(o) {
    const same = openings().filter((q) => q.wall === o.wall && q.kind === o.kind).sort((a, b) => a.u - b.u);
    return plan.wallNames[o.wall] + (same.length > 1 ? ` ${same.findIndex((q) => q.id === o.id) + 1}` : '');
  }
  function listView() {
    const fits = (id) => (id === 'house' ? !plan.fixed : id === 'window' || id === 'door' ? !plan.fixed : id === 'floor' || [...room.items.values()].some((it) => it.cat === id));
    const tabs = h('div', { class: 're-tabs' }, TABS.filter(([id]) => fits(id)).map(([id, name]) => h('button', { type: 'button', class: id === tab ? 'on' : '', onclick: () => { tab = id; paint(); } }, name)));
    const keep = (fn) => { const y = body.scrollTop; fn(); paint(); body.scrollTop = y; };
    let cards;
    if (tab === 'house') return [tabs, ...houseView()];
    if (tab === 'window' || tab === 'door') {
      cards = openings().filter((o) => o.kind === tab).map((o) => card(picOpening(o), openingName(o), {
        off: o.off, onpick: () => { if (o.off && !patchOpening(o.id, { off: false })) return; select({ type: 'opening', id: o.id }, true); },
        ontoggle: () => keep(() => patchOpening(o.id, { off: !o.off })),
      }));
      cards.push(h('button', { type: 'button', class: 're-add', onclick: () => addOpening(tab) }, tab === 'door' ? '＋ 加一扇门' : '＋ 加一扇窗'));
    } else {
      cards = [...room.items.values()].filter((it) => it.cat === tab).map((it) => {
        const off = room.pose(it, here()).off;
        return card(picItem(it), it.name, {
          off, opens: isOpenable(it), onpick: () => { if (off) patchItem(it, { off: false }); select({ type: 'item', id: it.id }, true); },
          ontoggle: () => keep(() => patchItem(it, { off: !off })),
        });
      });
      if (tab === 'floor') cards.push(h('button', { type: 'button', class: 're-add', onclick: () => { adding = true; paint(); } }, '＋ 加一件家具'));
    }
    return [tabs, h('p', { class: 're-hint' }, '点一件来改，或者直接点房间里的东西。开关决定放不放，标着「能点」的可以打开。'), h('div', { class: 're-grid' }, cards),
      h('div', { class: 're-row' }, btn(`${area.name}全部恢复原样`, () => { change(() => { draft = asBuilt(); }); checkSel(); paint(); toast('已恢复原样，可以撤销'); }))];
  }
  function houseView() {
    const e = flat.edge(), mode = (m, label) => h('button', { type: 'button', class: flat.mode === m ? 'on' : '', 'aria-pressed': String(flat.mode === m), onclick: () => { flat.setMode(m); paint(); } }, label);
    const exact = e?.key && row(e.keyName || `${e.name} 长`, 'cm', 1, () => room.size[e.key] * 100, (v) => {
      const [a, b] = plan.limits(room.size, e.key), m = clamp(v / 100, a, b);
      if (Math.abs(m - v / 100) > 0.0005) toast(`现在最多能在 ${Math.round(a * 100)} 到 ${Math.round(b * 100)} 之间`);
      setSize({ ...room.size, [e.key]: m }, e.key); flat.refresh();
    });
    return [h('div', { class: 're-pair' }, mode('flat', '从上面看'), mode('side', '从侧面看 · 高度')),
      h('p', { class: 're-hint', style: { marginTop: '8px' } }, e ? '按住这条边拖，蓝色是会跟着变的尺寸。家具和门窗跟着墙走。' : '点一条边看它有多长，按住就能拖。量的是房间里面，墙到墙。'),
      exact ? h('div', { class: 're-nums' }, exact) : null,
      h('div', { class: 're-row' }, btn('尺寸恢复原样', () => { setSize(plan.original, 'reset'); lastTag = ''; flat.refresh(); paint(); }))].filter(Boolean);
  }
  function addView() {
    return [h('div', { class: 're-title' }, btn('‹ 返回', () => { adding = false; paint(); }), h('b', {}, '加一件家具')),
      h('div', { class: 're-grid' }, Object.entries(KINDS).filter(([, k]) => k.add).map(([id, k]) => card(picKind(id, k.styles[0][0]), k.name, { onpick: () => addPiece(id) })))];
  }

  // One number with − and ＋ (hold to repeat); type an exact value in the middle.
  function row(label, unit, stepBy, get, set) {
    const input = h('input', { type: 'number', inputmode: 'decimal', step: 'any', 'aria-label': label });
    const sync = () => { if (document.activeElement !== input) input.value = String(Math.round(get() * 10) / 10); };
    input.addEventListener('change', () => { const v = parseFloat(input.value); if (Number.isFinite(v)) set(v); input.blur(); sync(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
    const press = (d) => {
      let t = 0;
      const stop = () => { clearTimeout(t); t = 0; };
      const go = (wait) => { set(Math.round((get() + d) * 10) / 10); t = setTimeout(() => go(70), wait); };
      return h('button', {
        type: 'button', 'aria-label': `${label}${d > 0 ? '加' : '减'}`, onpointerdown: (e) => { e.preventDefault(); stop(); go(380); },
        onpointerup: stop, onpointerleave: stop, onpointercancel: stop, oncontextmenu: (e) => e.preventDefault(),
        onclick: (e) => { if (e.detail === 0) { go(1e9); stop(); } }, // keyboard
      }, d > 0 ? '＋' : '−');
    };
    rows.push(sync); sync();
    return h('div', { class: 're-num' }, h('span', {}, label), press(-stepBy), h('label', {}, input, h('i', {}, unit)), press(stepBy));
  }
  function stylePicker(list, now, pic, pick) {
    return h('div', { class: 're-styles' }, list.map(([id, name]) => h('button', { type: 'button', class: id === now ? 'on' : '', onclick: () => pick(id) }, pic(id), h('span', {}, name))));
  }
  const titleRow = (name) => h('div', { class: 're-title' }, btn('‹ 全部', () => select(null)), h('b', {}, name), btn('看着它', lookAt));

  function detailView() { return sel.type === 'item' ? itemView(itemOf(sel.id)) : openingView(openingOf(sel.id)); }

  // The front door opens my card, unless it is only for show.
  function doorContent(id) {
    const what = room.doorObject(id);
    if (!what) return null;
    const on = !room.isClosed(what);
    const opt = (open, label) => h('button', { type: 'button', class: open === on ? 'on' : '', 'aria-pressed': String(open === on), onclick: () => { if (open !== on) { setContent('@' + what, { open }); paint(); } } }, label);
    return h('div', { class: 're-content' }, h('b', {}, '点它的时候'), h('div', { class: 're-pair' }, opt(true, '能点开'), opt(false, '只是摆设')),
      h('p', { class: 're-hint' }, on ? `会打开「${OBJECTS[what].hint}」。` : '点了没反应。'));
  }

  // 能点开 / 只是摆设, and for furniture that was plain: what it is called when opened
  function contentView(it) {
    const on = isOpenable(it), mine = draft.content?.[it.id] || {};
    const pick = (open) => () => {
      if (open === on) return;
      const y = body.scrollTop;
      setContent(it.id, it.hs ? { open } : { open, name: mine.name || it.name });
      paint(); body.scrollTop = y;
    };
    const opt = (open, label) => h('button', { type: 'button', class: open === on ? 'on' : '', 'aria-pressed': String(open === on), onclick: pick(open) }, label);
    const field = (label, k, max, hint) => {
      const i = h('input', { type: 'text', maxlength: String(max), value: mine[k] || '', placeholder: hint, 'aria-label': label });
      i.addEventListener('input', () => setContent(it.id, { [k]: i.value.trim() || (k === 'name' ? it.name : '') }, it.id + k));
      return h('label', { class: 're-field' }, h('span', {}, label), i);
    };
    return h('div', { class: 're-content' }, h('b', {}, '点它的时候'),
      h('div', { class: 're-pair' }, opt(true, '能点开'), opt(false, '只是摆设')),
      h('p', { class: 're-hint' }, on
        ? (it.hs ? `会打开「${OBJECTS[it.hs].name}」。` : '保存以后点它，就能往里面发内容、放物品。')
        : (it.hs ? '点了没反应。里面的内容都留着，时间卷轴上还看得到，随时可以改回来。' : '点了没反应。')),
      on && !it.hs ? [field('叫什么', 'name', 20, it.name), field('一句介绍', 'hint', 40, '可以不写')] : null);
  }

  function itemView(it) {
    const P = () => room.pose(it, here()), size = room.boxOf(it).getSize(new THREE.Vector3());
    const cm = (axis, s) => [() => size[axis] * P()[s] * 100, (v) => patchItem(it, { [s]: clamp(v / 100 / Math.max(size[axis], 0.001), 0.1, 6) }, it.id + s)];
    const place = (k, a, b) => [() => P()[k] * 100, (v) => patchItem(it, { [k]: r3(clamp(v / 100, a, b)) }, it.id + k)];
    const nums = [];
    if (it.cat === 'wall') {
      nums.push(row('沿墙位置', 'cm', 1, () => room.onWall(room.wallOf(it), P().x, P().z).u * 100, (v) => {
        const w = room.wallOf(it), p = room.wallPose(w, clamp(v / 100, 0.05, w.len - 0.05), it.inset);
        patchItem(it, { x: r3(p.x), z: r3(p.z), r: r3(p.r) }, it.id + 'u');
      }));
    } else {
      const far = it.parent ? [-3, 3, -3, 3] : Object.values(bounds());
      nums.push(row('左右', 'cm', 1, ...place('x', far[0], far[1])), row('前后', 'cm', 1, ...place('z', far[2], far[3])));
      nums.push(row('转角', '°', 5, () => { const d = (P().r - it.base.r) / DEG; return ((d + 180) % 360 + 360) % 360 - 180; }, (v) => patchItem(it, { r: it.base.r + v * DEG }, it.id + 'r')));
    }
    const y0 = it.parent || it.cat === 'wall' ? 0 : plan.ground(it.base.x, it.base.z); // the garden lies lower than the house
    nums.push(row(it.parent ? '桌面高度' : '离地', 'cm', 1, () => (P().y - y0) * 100, (v) => patchItem(it, { y: r3(clamp(v / 100, 0, bounds().h) + y0) }, it.id + 'y')));
    nums.push(row('宽', 'cm', 1, ...cm('x', 'sx')), row('深', 'cm', 1, ...cm('z', 'sz')), row('高', 'cm', 1, ...cm('y', 'sy')));
    return [titleRow(it.name),
      it.kind ? stylePicker(KINDS[it.kind].styles, P().style, (s) => picKind(it.kind, s, it.params, it.id), (s) => { patchItem(it, { style: s }); paint(); }) : null,
      it.plays ? null : contentView(it),
      h('p', { class: 're-hint' }, it.cat === 'wall' ? '在房间里按住它拖，可以挪到别的墙上。' : '在房间里按住它拖，或者用下面的数字调准。'),
      h('div', { class: 're-nums' }, nums),
      h('div', { class: 're-row' },
        it.cat === 'wall' ? null : btn('转 90°', () => patchItem(it, { r: P().r + Math.PI / 2 })),
        it.added ? btn('删掉', remove, 'warn') : btn('收起来', () => { patchItem(it, { off: true }); select(null); }),
        it.added ? null : btn('这件恢复原样', () => { change(() => { if (here().items) delete here().items[it.id]; originalPlace(it); }); paint(); })),
    ].filter(Boolean);
  }

  function openingView(o0) {
    const id = o0.id, O = () => openingOf(id), win = o0.kind === 'window', inner = room.wallById(o0.wall).interior;
    const cm = (label, k) => row(label, 'cm', 1, () => O()[k] * 100, (v) => patchOpening(id, { [k]: v / 100 }, id + k));
    const setStyle = (s) => { // a floor-to-ceiling window starts at the floor; going back gives a normal height again
      const now = O(), p = { style: s };
      if (win && s === 'tall') Object.assign(p, { sill: 0.05, h: 1.85, curtain: false });
      else if (win && now.style === 'tall') Object.assign(p, { sill: 0.9, h: 0.95 });
      if (win && s === 'round') { const d = Math.min(now.w, p.h || now.h, 0.9); Object.assign(p, { w: d, h: d, sill: Math.max(p.sill ?? now.sill, 0.8), curtain: false }); }
      patchOpening(id, p); paint();
    };
    return [titleRow(`${win ? '窗户' : '门'} · ${openingName(o0)}`),
      inner ? null : stylePicker(win ? WINDOW_STYLES : DOOR_STYLES, o0.style, (s) => picOpening({ kind: o0.kind, style: s, w: win ? 0.9 : 0.85, h: win ? (s === 'round' ? 0.9 : s === 'tall' ? 1.6 : 0.95) : 1.95 }), setStyle),
      doorContent(id),
      h('p', { class: 're-hint' }, inner ? '这面墙为了看得见里面，一直只显示下半截，所以这里只有门洞。' : '在房间里按住它拖，可以沿着墙挪，也可以挪到别的墙上。'),
      h('div', { class: 're-nums' }, [cm('沿墙位置', 'u'), win ? cm('离地', 'sill') : null, cm('宽', 'w'), cm('高', 'h')].filter(Boolean)),
      h('div', { class: 're-row' },
        win ? btn(o0.curtain ? '拿掉窗帘' : '挂上窗帘', () => { patchOpening(id, { curtain: !O().curtain }); paint(); }) : null,
        isOriginal(id) ? btn('收起来', () => { patchOpening(id, { off: true }); select(null); }) : btn('删掉', remove, 'warn'),
        isOriginal(id) ? btn('恢复原样', () => { const d = room.defaultOpenings.find((o) => o.id === id); if (patchOpening(id, { off: false, curtain: false, ...d, u: plan.shiftU(d.wall, d.u, plan.original, room.size) })) paint(); }) : null),
    ].filter(Boolean);
  }

  /* ---------------- sticky notes go along with the furniture they are on ---------------- */
  function rememberNotes() {
    stuck = [];
    for (const n of getNotes()) {
      if (!n.pos || !n.normal ) continue;
      const p = new THREE.Vector3(...n.pos);
      let best = null, bv = Infinity;
      const p0 = room.root.worldToLocal(p.clone()), low = plan.ground(p0.x, p0.z);
      if (n.pos[1] > low + 0.02) for (const it of room.items.values()) {
        if (!room.shown(it)) continue;
        const b = room.boxOf(it).expandByScalar(0.02), local = it.body.worldToLocal(p.clone());
        const d = b.getSize(new THREE.Vector3()), v = d.x * d.y * d.z;
        if (b.containsPoint(local) && v < bv) { bv = v; best = { id: n.id, it, p, low, local, normal: new THREE.Vector3(...n.normal), turn: room.turn(it) }; }
      }
      stuck.push(best || { id: n.id, p, normal: new THREE.Vector3(...n.normal), low, where: area.noteAnchor(p, new THREE.Vector3(...n.normal)) }); // on a wall, the floor or outside
    }
  }
  async function carryNotes() {
    for (const s of stuck) {
      let pos, normal;
      if (s.where) ({ pos, normal } = s.where());
      else if (room.items.has(s.it.id) && room.shown(s.it)) {
        pos = s.it.body.localToWorld(s.local.clone());
        normal = s.normal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), room.turn(s.it) - s.turn);
      } else { pos = new THREE.Vector3(s.p.x, s.low + 0.012, s.p.z); normal = new THREE.Vector3(0, 1, 0); } // put away: the note drops to the floor
      if (pos.distanceTo(s.p) < 0.002 && normal.distanceTo(s.normal) < 0.01) continue;
      await moveNote(s.id, pos.toArray().map(r3), normal.toArray().map(r3));
    }
  }

  /* ---------------- open / save / close ---------------- */
  function start(layout, id = 'home') {
    if (open) return;
    area = scenes[id]; room = area.room; plan = room.plan;
    root.setAttribute('aria-label', area.title);
    draft = clone(layout || {}); saved = JSON.stringify(draft);
    undo = []; lastTag = ''; measured = null; sel = null; adding = leaving = busy = false; tab = 'floor'; flat.setMode('flat');
    rememberNotes();
    open = true; root.hidden = false; document.body.classList.add('editing');
    paint(); onOpen(area.id);
  }
  async function doSave() {
    if (busy) return;
    busy = true; paintHead();
    try { await save(clone(draft)); }
    catch (e) { console.warn(e); busy = false; paintHead(); toast('没保存成功，检查一下网络再点一次保存', 5000); return; }
    saved = JSON.stringify(draft);
    let notesOk = true;
    try { await carryNotes(); } catch (e) { console.warn(e); notesOk = false; }
    busy = false;
    close(true);
    toast(notesOk ? '保存好了，大家看到的就是现在的样子' : '房间保存好了，不过有便签没跟着家具移动', 4500);
  }
  function close(force = false) {
    if (!open || busy) return;
    if (!force && dirty()) { leaving = true; paint(); return; }
    endDrag();
    if (dirty()) { draft = JSON.parse(saved); preview(draft); }
    open = false; sel = null; outline(); thumbs.stop(); flat.hide(); root.classList.remove('drawn');
    root.hidden = true; document.body.classList.remove('editing');
    onClose(area.id);
  }
  addEventListener('beforeunload', (e) => { if (open && dirty()) e.preventDefault(); });
  addEventListener('keydown', (e) => {
    if (!open || /INPUT/.test(e.target.tagName)) return;
    if (e.key === 'Escape') { if (sel) select(null); else close(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); doUndo(); }
  });

  return { start, close, tap, step, resize: (s) => setSize({ ...room.size, ...s }, 'api'), isOpen: () => open, select, get draft() { return draft; }, get room() { return room; } };
}
