// Builds one place in 3D from its data and keeps the two in step. No buttons here (place-view.js, editor.js).
import * as THREE from 'three';
import { B, shadows } from './kit.js';
import { CATALOG, buildFurniture } from './catalog.js';
import { buildRoom, dims, num, OUT, snapToWall } from './room.js';
import { buildModel } from './model/build.js';
import { photoUrl } from './store.js';
import { wake } from './stage.js';

export const defOf = (it) => (it.kind === 'furn' ? CATALOG[it.type] : null);
export const canStandOn = (it) => it.kind === 'thing' || !!defOf(it)?.top;   // may go on top of furniture
export const isSurface = (it) => !!defOf(it) && !defOf(it).top;

export function createPlaceScene(place, items) {
  const root = new THREE.Group(), nodes = new Map(); // id → { item, outer (moves, turns), body (scaled looks) }
  let room = null, alive = true;

  function rebuildRoom() {
    if (room) root.remove(room.root);
    room = buildRoom(place); root.add(room.root); wake();
  }

  function photoCard(it) { // a thing without a model: its photo in a small standing frame
    const g = new THREE.Group(); B(g, 0.8, 1, 0.05, '#fbf8f1', 0, 0, 0, 0.01);
    if (it.photos?.[0]) photoUrl(it.photos[0]).then((u) => u && alive && new THREE.TextureLoader().setCrossOrigin('anonymous').load(u, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      const a = t.image.width / t.image.height / (0.7 / 0.9);
      if (a > 1) { t.repeat.set(1 / a, 1); t.offset.set((1 - 1 / a) / 2, 0); } else { t.repeat.set(1, a); t.offset.set(0, (1 - a) / 2); }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(0, 0.5, 0.027); g.add(m); wake();
    })).catch(() => {});
    return g;
  }
  async function look(it) {
    if (it.kind === 'furn') return buildFurniture(it.type, it.color);
    const size = num(it.size, 0.03, 3, 0.25);
    let g;
    try { g = it.model ? await buildModel(it.model) : photoCard(it); } catch { g = photoCard(it); }
    g.scale.setScalar(size / Math.max(1, it.model ? num(it.model.aspect, 0.05, 20, 1) : 1)); // size = its longest side
    const holder = new THREE.Group(); holder.add(g); return holder;
  }
  async function refresh(it) { // looks changed (or new)
    let n = nodes.get(it.id);
    if (!n) { n = { item: it, outer: new THREE.Group(), body: new THREE.Group() }; n.outer.userData.item = it.id; n.outer.add(n.body); nodes.set(it.id, n); }
    n.item = it; apply(it);
    const g = await look(it);
    if (nodes.get(it.id) !== n) return;
    shadows(g); n.body.clear(); n.body.add(g); wake();
  }
  function apply(it) { // position changed
    wake();
    const n = nodes.get(it.id); if (!n) return;
    const def = defOf(it); if (def?.wall && !place.outdoor) snapToWall(it, place, def);
    const host = it.on && nodes.get(it.on), parent = host && host !== n && isSurface(host.item) ? host.outer : root;
    if (n.outer.parent !== parent) parent.add(n.outer);
    n.outer.position.set(num(it.x, -20, 20, 0), num(it.y, 0, 20, 0), num(it.z, -20, 20, 0)); n.outer.rotation.y = num(it.rot, -1e3, 1e3, 0);
    n.body.scale.setScalar(num(it.s, 0.3, 4, 1));
  }
  function remove(id) { const n = nodes.get(id); if (n) { n.outer.removeFromParent(); nodes.delete(id); } }
  const childrenOf = (id) => [...nodes.values()].filter((n) => n.item.on === id).map((n) => n.item);

  // Hide the walls between the camera and the room, and whatever hangs on them.
  function lookFrom(camera) {
    const { w, d } = dims(place);
    for (const wl of room.walls) { const o = OUT[wl.i], hide = camera.position.dot(o) > (wl.i % 2 ? w : d) / 2; wl.full.visible = !hide; wl.stub.visible = hide; }
    for (const n of nodes.values()) if (defOf(n.item)?.wall) n.outer.visible = place.outdoor || room.walls[n.item.wall | 0].full.visible;
  }
  // Which item was hit: the nearest ancestor that is one.
  const itemOf = (obj) => { for (; obj; obj = obj.parent) if (obj.userData.item) return nodes.get(obj.userData.item)?.item; return null; };

  // Keep everything inside after the room changed size. Returns the items that moved.
  function fitAll() {
    const { w, d } = dims(place), moved = [];
    for (const { item: it } of nodes.values()) {
      if (it.on) continue;
      const was = [it.x, it.y, it.z].join();
      it.x = num(it.x, -w / 2 + 0.05, w / 2 - 0.05, 0); it.z = num(it.z, -d / 2 + 0.05, d / 2 - 0.05, 0); apply(it);
      if ([it.x, it.y, it.z].join() !== was) moved.push(it);
    }
    return moved;
  }

  rebuildRoom();
  // furniture first so that things find what they stand on
  const ready = Promise.all([...items].sort((a, b) => isSurface(b) - isSurface(a)).map(refresh));
  return { root, place, nodes, ready, room: () => room, rebuildRoom, refresh, apply, remove, childrenOf, lookFrom, itemOf, fitAll, dispose: () => { alive = false; } };
}
export const spanOf = (place) => { const { w, d } = dims(place); return Math.max(3, Math.hypot(w, d)); };
