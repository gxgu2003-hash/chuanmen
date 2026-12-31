// The rooms of one scene from above, as a small map: every room is a block that can be put anywhere, and stays there. Pushed against another one they
// share a wall with a way through. Shown where a room has its settings (scenes.js) and in 编辑房间 → 环境. The sums: together.js.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T, t } from './i18n.js';
import { besides } from './joined.js';
import { housePlan } from './house.js';
import { isOwnRoom, planOf } from './own-room.js';
import { stand, settle, linksAt, placeOf, floorOf, boxesOf, SIDES, turned } from './together.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };

// scenes: the list · here: the room on show · load(id): a room · parts, home(): what stands at the house, and its layout · size(): how big the room on show is now
// save(scenes): keeps it and shows it. → an element, or null when the scene has only this room
export function createSceneMap({ scenes, here, load, parts = [], home = () => null, size = null, save }) {
  const set = content.setOf(scenes, here), ids = set.rooms; if (ids.length < 2) return null;
  const svg = s('svg', { class: 'sm', role: 'img', 'aria-label': T('房间平面图') }), box = h('div', { class: 'sm-box' }, h('p', { class: 'gate-small' }, '拖动房间，放在哪儿就一直在哪儿。挨着别的房间会开一扇门，也可以远远地放着。'), svg);
  const name = (id) => T(scenes.list.find((x) => x.id === id)?.name || t('scene.' + id));
  let places = new Map(), spot = new Map(), view = { k: 30, x: 0, z: 0, w: 340, h: 200 }, drag = null, picked = here, busy = false;
  async function read() {
    const got = await Promise.all(ids.map(async (id) => [id, await (id === here ? content.loadPlace(id) : load(id)).catch(() => null)]));
    for (const [id, p] of got) {
      if (!p) continue;
      const own = isOwnRoom(p.house), plan = own ? planOf(p.house.size) : housePlan, now = (id === here && size?.()) || p.room?.size;
      places.set(id, placeOf(id, plan, plan.clean(now || plan.original), { ...p.house?.sides, ...p.room?.sides }, id === 'home' ? besides(parts, now, id === here ? home() : p.room).map((b) => [...b.slice(0, 4), t('scene.' + b[4])]) : []));
    }
    if (places.size < 2) return box.remove();
    spot = stand(places, content.setLinks(scenes, set), scenes.spots); fit(); draw();
  }
  function fit() {
    const all = [...places.keys()].flatMap((id) => boxesOf(places.get(id), spot.get(id))), m = 2.6, x0 = Math.min(...all.map((b) => b[0])) - m, x1 = Math.max(...all.map((b) => b[1])) + m, z0 = Math.min(...all.map((b) => b[2])) - m, z1 = Math.max(...all.map((b) => b[3])) + m;
    const k = Math.min(340 / (x1 - x0), 260 / (z1 - z0), 34); view = { k, w: 340, h: Math.max(150, (z1 - z0) * k), x: x0 - (340 / k - (x1 - x0)) / 2, z: z0 }; svg.setAttribute('viewBox', `0 0 340 ${view.h}`);
  }
  const X = (x) => (x - view.x) * view.k, Z = (z) => (z - view.z) * view.k;
  const rect = ([x0, x1, z0, z1], cls) => s('rect', { class: cls, x: X(x0), y: Z(z0), width: (x1 - x0) * view.k, height: (z1 - z0) * view.k, rx: 4 });
  const words = ([x0, x1, z0, z1], text, cls) => { const e = s('text', { class: cls, x: (X(x0) + X(x1)) / 2, y: (Z(z0) + Z(z1)) / 2 + 4 }), room = Math.max(2, Math.floor((x1 - x0) * view.k / (/[^\x00-\xff]/.test(text) ? 12.5 : 7))); e.textContent = text.length > room ? text.slice(0, room - 1) + '…' : text; return e; };
  function draw() {
    const order = [...places.keys()].sort((a, b) => (a === drag?.id) - (b === drag?.id)), out = [], to = drag?.moved ? settle(places, spot, drag.id, drag.t)?.get(drag.id) : null;
    for (const id of order) {
      const p = places.get(id), at = id === drag?.id && drag.moved ? drag.t : spot.get(id), f = floorOf(p, at), g = s('g', { class: 'sm-room' + (id === here ? ' here' : '') + (id === picked ? ' on' : '') + (id === drag?.id && drag.moved ? ' held' : ''), 'data-id': id });
      boxesOf(p, at).slice(1).forEach((b, i) => g.append(rect(b, 'sm-fixed'), words(b, T(p.extra[i][4]), 'sm-small')));
      g.append(rect(f, 'sm-floor'));
      for (const w of SIDES) { const q = p.walls[w]; if (!q || !q.solid) continue; const c = turned(q.mid, at.r), d = turned(q.dir, at.r), n = q.len / 2; g.append(s('line', { class: 'sm-wall', x1: X(at.x + c[0] - d[0] * n), y1: Z(at.z + c[1] - d[1] * n), x2: X(at.x + c[0] + d[0] * n), y2: Z(at.z + c[1] + d[1] * n) })); }
      g.append(words(f, name(id), 'sm-name')); out.push(g);
    }
    if (to && (to.x !== drag.t.x || to.z !== drag.t.z)) out.splice(-1, 0, rect(floorOf(places.get(drag.id), to), 'sm-to'));
    if (picked && !drag && places.has(picked) && !places.get(picked).extra.length) { const f = floorOf(places.get(picked), spot.get(picked)), g = s('g', { class: 'sm-turn', role: 'button', 'aria-label': T('转 90°') }, s('circle', { cx: X(f[1]) - 2, cy: Z(f[2]) + 2, r: 13 }), s('text', { x: X(f[1]) - 2, y: Z(f[2]) + 7 })); g.lastChild.textContent = '↻'; out.push(g); }
    svg.replaceChildren(...out);
  }
  async function keep(id, t) {
    const now = settle(places, spot, id, t); if (!now) { toast('这里放不下，换个地方'); return draw(); }
    const was = spot; spot = now; fit(); draw();
    const next = linksAt(places, spot);
    busy = true; box.classList.add('busy');
    try { await save(content.withPlan(scenes, set, next, Object.fromEntries(spot))); } catch (e) { console.warn(e); spot = was; fit(); draw(); toast('没存上，再试一次', 4000); }
    busy = false; box.classList.remove('busy');
  }
  const where = (e) => { const r = svg.getBoundingClientRect(), n = 340 / r.width; return [(e.clientX - r.left) * n / view.k, (e.clientY - r.top) * n / view.k]; };
  svg.addEventListener('pointerdown', (e) => {
    if (busy || drag) return;
    if (e.target.closest('.sm-turn')) { // around its middle
      e.preventDefault(); const p = places.get(picked), t = spot.get(picked), r = t.r + Math.PI / 2, a = turned([p.w / 2, p.l / 2], t.r), b = turned([p.w / 2, p.l / 2], r);
      return void keep(picked, { x: t.x + a[0] - b[0], z: t.z + a[1] - b[1], r: Math.round(r / (Math.PI / 2)) % 4 * Math.PI / 2 });
    }
    const id = e.target.closest('.sm-room')?.dataset.id; if (!id) return;
    e.preventDefault(); svg.setPointerCapture(e.pointerId); picked = id; drag = { id, p: where(e), from: spot.get(id), t: spot.get(id), moved: false }; draw();
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag) return; const p = where(e), dx = p[0] - drag.p[0], dz = p[1] - drag.p[1]; if (!drag.moved && Math.hypot(dx, dz) * view.k < 6) return;
    drag.moved = true; const x = Math.max(0, Math.min(340 / view.k, p[0])) - drag.p[0], z = Math.max(0, Math.min(view.h / view.k, p[1])) - drag.p[1]; drag.t = { ...drag.from, x: drag.from.x + x, z: drag.from.z + z }; draw();
  });
  svg.addEventListener('pointerup', () => { const d = drag; drag = null; if (!d) return; if (d.moved) keep(d.id, d.t); else draw(); });
  svg.addEventListener('pointercancel', () => { drag = null; draw(); });
  read().catch((e) => { console.warn('scene map', e); box.remove(); });
  return box;
}
