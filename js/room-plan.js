// The 2D view of 编辑房间: the room drawn from above (or from the side, for heights). Tap an edge to see how long it is,
// drag it to move that wall. What can be dragged and what changes with it comes from the plan (house.js: flat, side).
import { T as say } from './i18n.js';
import * as THREE from 'three';
import { T } from './walls.js';

const NEAR = 24; // how close (px) a finger must come to an edge
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const cm = (m) => `${Math.round(m * 100)} cm`;

// areas (mode 'floor'): { list(), draw(rect) → id, move(id, rect, first) }: the floors in parts of the room (floor-areas.js); drag to lay one, tap one to pick it.
// lofts (mode 'loft'): { list() → [{ id, shape: [[x0, x1, z0, z1]], edges, plan, foot }], tool() → 'draw' | 'erase' | 'move', draw(rect) → id, erase(rect), move(id, dx, dz, first), stairs(id, x, z, first) }: loft.js
// hard (mode 'hard'): everything that is built, on one drawing: { sel() → what is picked ({ type: 'opening' | 'wall' | 'item' | 'spot' | 'edge' … }), pick(what), opening(id, wall, u, first), inner(id, how: 'move' | 'a' | 'b', point, from, first), stairs(id, x, z, first) }.
// Tap a thing to change it, hold it to move it; tapped where nothing is, that place is told ({ type: 'spot', x, z } or an edge with wall and u), so that something can be added there.
// resize(size, first) shows another size (first: a new drag starts); onPick(edge or null) after a tap or a drag.
export function createPlanView({ host, resize, onPick, areas = null, lofts = null, hard = null }) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('re-plan'); svg.toggleAttribute('hidden', true);
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', say('房间平面图'));
  host.append(svg);
  let room = null, mode = 'flat', picked = null, view = null, drag = null, glide = null;

  let laid = null, held = null; // the area that is picked; what the finger does with one: { how, id, from, start, k, next }
  const drawing = () => room.plan[mode === 'side' ? 'side' : 'flat'](room.size);
  const lengthOf = (e) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
  const edge = () => drawing().edges.find((e) => e.id === picked) || null;
  const X = (x) => view.x + x * view.k, Y = (y) => view.y + y * view.k;

  function fitted() { // the whole drawing in the middle, with room for the numbers around it
    const [x0, x1, y0, y1] = drawing().box, W = host.clientWidth, H = host.clientHeight, pad = Math.min(64, W * 0.14);
    const k = Math.max(10, Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (y1 - y0)));
    return { k, x: W / 2 - ((x0 + x1) / 2) * k, y: H / 2 - ((y0 + y1) / 2) * k };
  }

  /* ---------------- drawing ---------------- */
  const line = (a, b, cls, w) => `<line class="${cls}" x1="${X(a[0]).toFixed(1)}" y1="${Y(a[1]).toFixed(1)}" x2="${X(b[0]).toFixed(1)}" y2="${Y(b[1]).toFixed(1)}"${w ? ` stroke-width="${w.toFixed(1)}"` : ''}/>`;
  const text = (x, y, s, cls) => `<text class="${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}">${esc(say(s))}</text>`;
  function pill(x, y, s, cls) {
    const w = s.length * 8.4 + 18;
    x = Math.max(w / 2 + 4, Math.min(host.clientWidth - w / 2 - 4, x)); y = Math.max(18, Math.min(host.clientHeight - 18, y));
    return `<rect class="${cls}" x="${(x - w / 2).toFixed(1)}" y="${(y - 14).toFixed(1)}" width="${w.toFixed(1)}" height="28" rx="14"/>` + text(x, y, s, cls + '-t');
  }
  function furniture() {
    const v = new THREE.Vector3(), out = [];
    for (const it of room.items.values()) {
      if (it.cat !== 'floor' || !room.shown(it) || (mode === 'hard' && it.kind === 'stairs') || (['hard', 'loft'].includes(mode) && it.kind === 'loft')) continue;
      const b = room.boxOf(it);
      if (b.isEmpty()) continue;
      const pts = [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]].map(([x, z]) => {
        v.set(x, 0, z).applyMatrix4(it.body.matrixWorld); room.root.worldToLocal(v); return [X(v.x), Y(v.z)];
      });
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      const flat = b.max.y - b.min.y < 0.03;
      const s = `<polygon class="${flat ? 'pl-rug' : 'pl-item'}" points="${pts.map((p) => p.map((n) => n.toFixed(1)).join()).join(' ')}"/>`
        + (w > [...say(it.name)].reduce((n, c) => n + (c > '\u2fff' ? 10 : 6), 4) && h > 14 && !flat ? text((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, it.name, 'pl-name') : '');
      if (flat) out.unshift(s); else out.push(s);
    }
    return out.join('');
  }
  function wallLines() {
    const out = [];
    for (const w of room.walls) {
      if (!w.group.visible) continue;
      const at = (u) => [w.a[0] + w.dir[0] * u, w.a[1] + w.dir[1] * u];
      out.push(line(at(0), at(w.len), 'pl-wall', T * view.k));
      if (!w.id) continue;
      for (const o of room.openings) if (o.wall === w.id && !o.off) out.push(line(at(o.u - o.w / 2), at(o.u + o.w / 2), o.kind === 'door' ? 'pl-door' : 'pl-window', T * view.k * (o.kind === 'door' ? 1.1 : 0.6)));
    }
    return out.join('');
  }
  function draw() {
    if (!room) return;
    const d = drawing(), sel = d.edges.find((e) => e.id === picked), out = [];
    for (const r of d.rooms) out.push(`<polygon class="pl-floor" points="${r.shape.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}"/>`);
    if (mode === 'floor') return void (svg.innerHTML = [...out, floorAreas(), `<g opacity=".45">${furniture()}</g>`, wallLines(), held?.how === 'new' && held.rect ? box(held.rect, 'pl-new') : '', pickedArea()].join(''));
    if (mode === 'loft') return void (svg.innerHTML = [...out, `<g opacity=".5">${furniture()}</g>`, wallLines(), lofts.list().map(loftShape).join(''), held?.how === 'new' && held.rect ? box(held.rect, held.tool === 'erase' ? 'pl-erase' : 'pl-new') + sizeOf(held.rect) : ''].join(''));
    if (mode === 'hard') out.push(areas ? `<g opacity=".4">${floorAreas()}</g>` : '', `<g opacity=".45">${furniture()}</g>`, stairPieces(), wallLines(), doorArcs(), lofts ? lofts.list().map(loftShape).join('') : '');
    if (mode === 'flat') out.push(furniture(), wallLines());
    for (const e of d.edges) if (mode === 'side' || e.open) out.push(line(e.a, e.b, e.open ? 'pl-open' : 'pl-wall', e.open ? 0 : 7));
    if (!sel) {
      if (mode !== 'hard' || (d.rooms.length > 1 && !hard.sel())) for (const r of d.rooms) out.push(pill(X(r.at[0]), Y(r.at[1]), r.name, 'pl-room'));
      if (mode !== 'hard' || !hard.sel()) for (const e of d.edges) out.push(`<circle class="pl-grip" cx="${((X(e.a[0]) + X(e.b[0])) / 2).toFixed(1)}" cy="${((Y(e.a[1]) + Y(e.b[1])) / 2).toFixed(1)}" r="6"/>`);
    } else {
      // what changes when it is dragged
      for (const k of Object.keys(sel.move.keys)) {
        const m = d.dims[k];
        if (!m) continue;
        const p = [X(m[0][0]), Y(m[0][1])], q = [X(m[1][0]), Y(m[1][1])], flat = Math.abs(p[1] - q[1]) < 1;
        out.push(line(m[0], m[1], 'pl-dim'));
        for (const c of [p, q]) out.push(flat ? `<line class="pl-dim" x1="${c[0]}" y1="${c[1] - 6}" x2="${c[0]}" y2="${c[1] + 6}"/>` : `<line class="pl-dim" x1="${c[0] - 6}" y1="${c[1]}" x2="${c[0] + 6}" y2="${c[1]}"/>`);
        out.push(pill((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, cm(room.size[k]), 'pl-num'));
      }
      out.push(line(sel.a, sel.b, 'pl-picked'));
      const mx = (X(sel.a[0]) + X(sel.b[0])) / 2, my = (Y(sel.a[1]) + Y(sel.b[1])) / 2;
      if (!sel.quiet) out.push(pill(mx + (sel.out[0] || 0) * 48, my + (sel.out[1] || 0) * 26, cm(lengthOf(sel)), 'pl-len'));
    }
    if (mode === 'hard') out.push(chosen());
    svg.innerHTML = out.join('');
  }

  /* ---------------- everything that is built (mode 'hard') ---------------- */
  const along = (w, u) => [w.a[0] + w.dir[0] * u, w.a[1] + w.dir[1] * u], walls = () => room.walls.filter((w) => w.id && w.group.visible);
  const footOf = (it) => { const b = room.boxOf(it), v = new THREE.Vector3(), p = [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]].map(([x, z]) => { v.set(x, 0, z).applyMatrix4(it.body.matrixWorld); room.root.worldToLocal(v); return [v.x, v.z]; }), xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; };
  const stairs = () => [...room.items.values()].filter((i) => i.kind === 'stairs' && room.shown(i)).map((it) => ({ id: it.id, foot: footOf(it), r: room.turn(it) }));
  function stairPieces() {
    return stairs().map((s) => {
      const on = hard.sel()?.id === s.id, [x0, x1, z0, z1] = s.foot, long = z1 - z0 > x1 - x0, n = 7, steps = [];
      for (let i = 1; i < n; i++) steps.push(long ? line([x0, z0 + ((z1 - z0) * i) / n], [x1, z0 + ((z1 - z0) * i) / n], 'pl-step') : line([x0 + ((x1 - x0) * i) / n, z0], [x0 + ((x1 - x0) * i) / n, z1], 'pl-step'));
      return `<g class="pl-stairs${on ? ' on' : ''}">${box(rectOn(s.foot), 'pl-stairs-box')}${steps.join('')}${upward(s)}</g>`;
    }).join('');
  }
  function upward({ foot: [x0, x1, z0, z1], r }) { // which way it goes up
    const d = [-Math.sin(r), -Math.cos(r)], half = Math.abs(d[0]) * (x1 - x0) / 2 + Math.abs(d[1]) * (z1 - z0) / 2 - 0.2, c = [(x0 + x1) / 2, (z0 + z1) / 2], at = (k, v = 0) => [c[0] + d[0] * k - d[1] * v, c[1] + d[1] * k + d[0] * v];
    return line(at(-half), at(half), 'pl-arrow') + line(at(half - 0.13, -0.1), at(half), 'pl-arrow') + line(at(half - 0.13, 0.1), at(half), 'pl-arrow');
  }
  function doorArcs() { // the way a door swings, as on every floor plan
    const out = [];
    for (const w of walls()) for (const o of room.openings) if (o.wall === w.id && !o.off && o.kind === 'door' && o.style !== 'open') {
      const n = w.n ? [w.n.x, w.n.z] : [-w.dir[1], w.dir[0]], h = along(w, o.u - o.w / 2), j = along(w, o.u + o.w / 2), l = [h[0] - n[0] * o.w, h[1] - n[1] * o.w], turn = (l[0] - h[0]) * (j[1] - h[1]) - (l[1] - h[1]) * (j[0] - h[0]) > 0 ? 1 : 0;
      out.push(`<path class="pl-swing" d="M${X(h[0]).toFixed(1)} ${Y(h[1]).toFixed(1)} L${X(l[0]).toFixed(1)} ${Y(l[1]).toFixed(1)} A${(o.w * view.k).toFixed(1)} ${(o.w * view.k).toFixed(1)} 0 0 ${turn} ${X(j[0]).toFixed(1)} ${Y(j[1]).toFixed(1)}"/>`);
    }
    return out.join('');
  }
  const plus = (x, z) => `<g class="pl-plus"><circle cx="${X(x).toFixed(1)}" cy="${Y(z).toFixed(1)}" r="15"/><path d="M${(X(x) - 6).toFixed(1)} ${Y(z).toFixed(1)} h12 M${X(x).toFixed(1)} ${(Y(z) - 6).toFixed(1)} v12"/></g>`;
  function chosen() {
    const s = hard.sel(); if (!s) return '';
    if (s.type === 'spot') return plus(s.x, s.z);
    if (s.type === 'edge') { const w = room.wallById(s.wall); return w && w.group.visible ? plus(...along(w, s.u)) : ''; }
    if (s.type === 'opening') { const o = room.openings.find((q) => q.id === s.id), w = o && room.wallById(o.wall); if (!w) return ''; const p = along(w, o.u - o.w / 2), q = along(w, o.u + o.w / 2), m = along(w, o.u); return line(p, q, 'pl-picked') + pill(X(m[0]) + (w.n?.x || 0) * 46, Y(m[1]) + (w.n?.z || 0) * 26, cm(o.w), 'pl-len'); }
    if (s.type === 'wall') { const w = room.wallById(s.id); if (!w) return ''; const p = along(w, 0), q = along(w, w.len), m = along(w, w.len / 2); return line(p, q, 'pl-picked') + pill(X(m[0]) + 34 * Math.abs(w.dir[1]), Y(m[1]) + 22 * Math.abs(w.dir[0]), cm(w.len), 'pl-len') + [p, q].map((c) => `<circle class="pl-grip" cx="${X(c[0]).toFixed(1)}" cy="${Y(c[1]).toFixed(1)}" r="9"/>`).join(''); }
    return '';
  }
  // What the finger is on, the smallest things first.
  function thingAt(p) {
    const m = metres(p), s = hard.sel(), px = (q) => Math.hypot(X(q[0]) - p[0], Y(q[1]) - p[1]);
    if (s?.type === 'wall') { const w = room.wallById(s.id); if (w) for (const [how, u] of [['a', 0], ['b', w.len]]) if (px(along(w, u)) < 20) return { type: 'wall', id: s.id, how }; }
    const on = (w) => { const dx = m[0] - w.a[0], dz = m[1] - w.a[1], u = dx * w.dir[0] + dz * w.dir[1]; return { w, u, off: Math.abs(dx * -w.dir[1] + dz * w.dir[0]) * view.k + Math.max(0, -u, u - w.len) * view.k }; };
    const at = walls().map(on).sort((a, b) => a.off - b.off), over = [];
    for (const { w, u, off } of at) if (off < 20) for (const o of room.openings) if (o.wall === w.id && !o.off && Math.abs(u - o.u) < o.w / 2 + 6 / view.k) over.push({ type: 'opening', id: o.id, off, du: o.u - u });
    if (over.length) return over.sort((a, b) => (b.id === s?.id) - (a.id === s?.id) || a.off - b.off)[0];
    const st = stairs().find((q) => near(q.foot, m, 4 / view.k)); if (st) return { type: 'item', id: st.id, foot: st.foot };
    const inner = at.find((q) => q.w.added); if (inner && inner.off < 16) return { type: 'wall', id: inner.w.id, how: 'move' };
    for (const l of lofts?.list() || []) if (near(l.plan.box, m, 6 / view.k)) return { type: 'loft', id: l.id, how: 'stairs' };
    const e = edgeAt(p); if (e) { const o = at.find((q) => !q.w.added && !q.w.interior && q.off < NEAR + 4); return { type: 'edge', e, id: e.id, wall: o?.w.id || null, u: o ? Math.max(0, Math.min(o.w.len, o.u)) : 0 }; }
    for (const l of lofts?.list() || []) if (l.shape.some((r) => near(r, m, 0))) return { type: 'loft', id: l.id, how: 'carry' };
    const a = areas && [...areas.list()].reverse().find((q) => isIn(q, m)); if (a) return { type: 'area', id: a.id, x: m[0], z: m[1] };
    return drawing().rooms.some((r) => within(r.shape, m)) ? { type: 'spot', x: m[0], z: m[1] } : null;
  }
  const within = (shape, [x, z]) => { let c = false; for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) { const [a, b] = shape[i], [d, e] = shape[j]; if ((b > z) !== (e > z) && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; };
  function holdHard(p, id) {
    const t = thingAt(p); picked = null;
    svg.setPointerCapture(id);
    if (t?.type === 'edge') { picked = t.id; drag = { p, move: t.e.move, size: { ...room.size }, view: { ...view }, moved: false, next: null, what: t }; return; } // drawn as picked once it is let go or moved
    held = { p, m: metres(p), t, moved: false, next: null };
  }
  function stepHard() {
    if (!held?.next) return;
    const { t, m } = held, q = metres(held.next), first = !held.moved; held.moved = true; held.next = null; if (!t) return;
    if (t.type === 'opening') {
      const o = room.openings.find((x) => x.id === t.id), now = room.wallById(o.wall), far = (w) => { const dx = q[0] - w.a[0], dz = q[1] - w.a[1], u = dx * w.dir[0] + dz * w.dir[1]; return Math.abs(dx * -w.dir[1] + dz * w.dir[0]) + Math.max(0, -u, u - w.len); };
      const can = walls().filter((w) => w === now || (o.kind === 'door' ? w.style !== 'none' && !w.interior : (w.style || 'wall') === 'wall' && !w.interior && !w.half)), best = can.sort((a, b) => far(a) - far(b))[0], to = far(now) < far(best) + 0.35 ? now : best;
      hard.opening(t.id, to.id, (q[0] - to.a[0]) * to.dir[0] + (q[1] - to.a[1]) * to.dir[1] + (to === now ? t.du : 0), first); if (to !== now) t.du = 0;
    } else if (t.type === 'wall') hard.inner(t.id, t.how, q, m, first);
    else if (t.type === 'item') hard.stairs(t.id, q[0] - m[0], q[1] - m[1], first);
    else if (t.type === 'loft') { laid = t.id; if (t.how === 'stairs') lofts.stairs(t.id, q[0], q[1], first); else lofts.move(t.id, q[0] - m[0], q[1] - m[1], first); }
    draw();
  }
  function dropHard() {
    stepHard(); const h = held; held = null; if (!h) return;
    const { t } = h; if (h.moved && (!t || ['area', 'spot'].includes(t.type))) return draw();
    hard.pick(t && { type: t.type, id: t.id, x: t.x, z: t.z }); draw();
  }

  /* ---------------- floors in parts of the room ---------------- */
  const box = (a, cls, fill = '') => `<rect class="${cls}" x="${X(a.x0).toFixed(1)}" y="${Y(a.z0).toFixed(1)}" width="${((a.x1 - a.x0) * view.k).toFixed(1)}" height="${((a.z1 - a.z0) * view.k).toFixed(1)}"${fill ? ` fill="${fill}"` : ''}/>`;
  const floorAreas = () => areas.whole ? `${areas.whole() ? drawing().rooms.map((r) => `<polygon fill="${areas.whole()}" points="${r.shape.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}"/>`).join('') : ''}${areas.list().map((a) => box(a, 'pl-area', a.color)).join('')}` : '';
  const area = () => areas?.list().find((a) => a.id === laid) || null;
  function pickedArea() {
    const a = area(); if (!a) return '';
    return box(a, 'pl-area-on') + pill(X((a.x0 + a.x1) / 2), Y((a.z0 + a.z1) / 2), `${Math.round((a.x1 - a.x0) * 100)} × ${Math.round((a.z1 - a.z0) * 100)} cm`, 'pl-len')
      + [[a.x0, a.z0], [a.x1, a.z0], [a.x1, a.z1], [a.x0, a.z1]].map(([x, z]) => `<circle class="pl-grip" cx="${X(x).toFixed(1)}" cy="${Y(z).toFixed(1)}" r="8"/>`).join('');
  }
  /* ---------------- lofts ---------------- */
  const rectOn = ([x0, x1, z0, z1]) => ({ x0, x1, z0, z1 }), sizeOf = (a) => pill(X((a.x0 + a.x1) / 2), Y((a.z0 + a.z1) / 2), `${Math.round((a.x1 - a.x0) * 100)} × ${Math.round((a.z1 - a.z0) * 100)} cm`, 'pl-len');
  const loft = () => lofts?.list().find((a) => a.id === laid) || null;
  function loftShape(a) {
    const on = a.id === laid, { plan } = a, [p, q] = plan.arrow, n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d = [(q[0] - p[0]) / n, (q[1] - p[1]) / n], tip = [q[0] - d[0] * 0.12, q[1] - d[1] * 0.12];
    return a.shape.map((r) => box(rectOn(r), 'pl-loft' + (on ? ' on' : ''))).join('') + a.edges.map(([u, v]) => line(u, v, 'pl-loft-edge' + (on ? ' on' : ''))).join('')
      + `<g class="pl-stairs${on ? ' on' : ''}">${box(rectOn(plan.box), 'pl-stairs-box')}${plan.steps.map(([u, v]) => line(u, v, 'pl-step')).join('')}${line(p, tip, 'pl-arrow')}<path class="pl-arrow" d="M${[[-0.12, -0.09], [0, 0], [-0.12, 0.09]].map(([u, v]) => `${X(tip[0] + d[0] * u - d[1] * v).toFixed(1)} ${Y(tip[1] + d[1] * u + d[0] * v).toFixed(1)}`).join(' L')}"/></g>`;
  }
  const near = (a, [x, z], m) => x > a[0] - m && x < a[1] + m && z > a[2] - m && z < a[3] + m;
  function holdLoft(p, id) {
    const m = metres(p), all = [...lofts.list()].sort((a, b) => (b.id === laid) - (a.id === laid)), up = all.find((a) => near(a.plan.box, m, 8 / view.k)), on = all.find((a) => a.shape.some((r) => near(r, m, 0))), tool = lofts.tool();
    held = { p, m, moved: false, next: null, tool, ...(up ? { how: 'stairs', id: up.id } : tool === 'move' && on ? { how: 'carry', id: on.id, last: m } : { how: 'new' }) };
    svg.setPointerCapture(id);
  }
  function stepLoft() {
    if (!held?.next) return;
    const q = metres(held.next), first = !held.moved; held.moved = true; held.next = null;
    if (held.how === 'new') { if (held.tool !== 'move') held.rect = rectOf(held.m, q); }
    else { laid = held.id; if (held.how === 'stairs') lofts.stairs(held.id, q[0], q[1], first); else lofts.move(held.id, q[0] - held.m[0], q[1] - held.m[1], first); }
    draw();
  }
  function dropLoft() {
    stepLoft(); const h = held; held = null; if (!h) return;
    if (h.how === 'new' && h.rect) { const r = h.rect; if (r.x1 - r.x0 >= 0.1 && r.z1 - r.z0 >= 0.1) { const to = lofts[h.tool]([r.x0, r.x1, r.z0, r.z1], laid); if (to !== undefined) laid = to; } }
    else if (!h.moved) laid = h.id || lofts.list().find((a) => a.shape.some((r) => near(r, h.m, 0)))?.id || null;
    draw(); onPick(null);
  }
  const metres = ([px, py]) => [(px - view.x) / view.k, (py - view.y) / view.k];
  function snap(v, k, skip) { // to a wall or the edge of another area when near, else to 5 cm
    const near = Math.max(0.12, 10 / view.k), lines = [];
    for (const r of drawing().rooms) for (const p of r.shape) lines.push(p[k]);
    for (const w of room.walls) if (w.added && Math.abs(w.dir[k]) < 0.01) lines.push(w.a[k]);
    if (mode === 'loft') for (const a of lofts.list()) for (const r of a.shape) lines.push(...(k ? [r[2], r[3]] : [r[0], r[1]]));
    else for (const a of areas.list()) if (a.id !== skip) lines.push(...(k ? [a.z0, a.z1] : [a.x0, a.x1]));
    const [best] = lines.sort((a, b) => Math.abs(a - v) - Math.abs(b - v)), b = drawing().box, [lo, hi] = k ? [b[2], b[3]] : [b[0], b[1]];
    return Math.max(lo, Math.min(hi, Math.abs(best - v) < near ? best : Math.round(v * 20) / 20));
  }
  const rectOf = (p, q, skip) => { const x = [snap(p[0], 0, skip), snap(q[0], 0, skip)].sort((a, b) => a - b), z = [snap(p[1], 1, skip), snap(q[1], 1, skip)].sort((a, b) => a - b); return { x0: x[0], x1: x[1], z0: z[0], z1: z[1] }; };
  const isIn = (a, [x, z]) => x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1;
  function holdArea(p, id) {
    const m = metres(p), a = area(), corner = a && [[a.x0, a.z0, a.x1, a.z1], [a.x1, a.z0, a.x0, a.z1], [a.x1, a.z1, a.x0, a.z0], [a.x0, a.z1, a.x1, a.z0]].find(([x, z]) => Math.hypot(X(x) - p[0], Y(z) - p[1]) < 20);
    held = { p, m, moved: false, next: null, ...(corner ? { how: 'corner', fixed: [corner[2], corner[3]], id: a.id } : a && isIn(a, m) ? { how: 'move', id: a.id, start: { ...a } } : { how: 'new' }) };
    svg.setPointerCapture(id);
  }
  function stepArea() {
    if (!held?.next) return;
    const q = metres(held.next), first = !held.moved; held.moved = true; held.next = null;
    if (held.how === 'new') held.rect = rectOf(held.m, q);
    else if (held.how === 'corner') { const r = rectOf(held.fixed, q, held.id); if (r.x1 - r.x0 >= 0.2 && r.z1 - r.z0 >= 0.2) areas.move(held.id, r, first); }
    else {
      const s = held.start, w = s.x1 - s.x0, l = s.z1 - s.z0, b = drawing().box, put = (v, k, len, lo, hi) => { const a = snap(v, k, held.id), z = snap(v + len, k, held.id) - len; return Math.max(lo, Math.min(hi - len, Math.abs(a - v) <= Math.abs(z - v) ? a : z)); };
      const x0 = put(s.x0 + q[0] - held.m[0], 0, w, b[0], b[1]), z0 = put(s.z0 + q[1] - held.m[1], 1, l, b[2], b[3]); areas.move(held.id, { x0, x1: x0 + w, z0, z1: z0 + l }, first);
    }
    draw();
  }
  function dropArea() {
    stepArea(); const h = held; held = null; if (!h) return;
    if (h.how === 'new' && h.moved && h.rect.x1 - h.rect.x0 >= 0.2 && h.rect.z1 - h.rect.z0 >= 0.2) laid = areas.draw(h.rect);
    else if (!h.moved) laid = [...areas.list()].reverse().find((a) => isIn(a, h.m))?.id || null;
    draw(); onPick(null);
  }

  /* ---------------- touching ---------------- */
  const spot = (e) => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function edgeAt([px, py]) {
    let best = null, bd = NEAR;
    for (const e of drawing().edges) {
      const ax = X(e.a[0]), ay = Y(e.a[1]), bx = X(e.b[0]) - ax, by = Y(e.b[1]) - ay, L = bx * bx + by * by || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * bx + (py - ay) * by) / L));
      const dist = Math.hypot(px - ax - bx * t, py - ay - by * t) - (e.id === picked ? 6 : 0); // the picked one wins a near tie
      if (dist < bd) { bd = dist; best = e; }
    }
    return best;
  }
  svg.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || !room) return;
    e.preventDefault(); glide = null;
    if (mode === 'floor') return holdArea(spot(e), e.pointerId);
    if (mode === 'loft') return holdLoft(spot(e), e.pointerId);
    if (mode === 'hard') return holdHard(spot(e), e.pointerId);
    const p = spot(e), hit = edgeAt(p);
    picked = hit?.id || null;
    if (hit) { svg.setPointerCapture(e.pointerId); drag = { p, move: hit.move, size: { ...room.size }, view: { ...view }, moved: false, next: null }; }
    draw();
    if (!hit) onPick(null);
  });
  svg.addEventListener('pointermove', (e) => {
    if (held || mode === 'floor' || mode === 'loft') { if (mode !== 'hard') svg.style.cursor = 'crosshair'; const p = spot(e); if (held && (held.moved || Math.hypot(p[0] - held.p[0], p[1] - held.p[1]) > 6)) held.next = p; return; }
    if (!drag) { svg.style.cursor = !room ? '' : mode === 'hard' ? { spot: 'copy', edge: 'move' }[thingAt(spot(e))?.type || ''] || (thingAt(spot(e)) ? 'grab' : '') : edgeAt(spot(e)) ? 'move' : ''; return; }
    const p = spot(e), i = drag.move.axis === 'x' ? 0 : 1, by = p[i] - drag.p[i];
    if (!drag.moved && Math.abs(by) < 4) return;
    drag.next = by / drag.view.k;
  });
  function end() {
    if (held) return mode === 'hard' ? dropHard() : mode === 'loft' ? dropLoft() : dropArea();
    if (!drag) return;
    step();
    const moved = drag.moved, what = drag.what;
    drag = null;
    if (moved) glide = { from: { ...view }, to: fitted(), t0: performance.now() };
    if (what) { hard.pick({ type: 'edge', id: what.id, wall: what.wall, u: what.u }); return draw(); }
    onPick(edge());
  }
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);

  // The size after moving an edge by d metres: as far as every number allows.
  function moved(d) {
    const { plan } = room, sizeAt = (v) => { const s = { ...drag.size }; for (const [k, sign] of Object.entries(drag.move.keys)) s[k] = Math.round((s[k] + sign * v) * 100) / 100; return s; };
    const fits = (v) => { const s = sizeAt(v); return plan.same(plan.clean(s), s); };
    let v = Math.round(d * 100) / 100;
    if (!fits(v)) { let a = 0, b = v; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (fits(m)) a = m; else b = m; } v = a; }
    return v ? sizeAt(v) : { ...drag.size };
  }
  function step(now = performance.now()) { // once a frame
    if (!room) return;
    if (held) mode === 'hard' ? stepHard() : mode === 'loft' ? stepLoft() : stepArea();
    if (drag && drag.next != null) {
      const first = !drag.moved, size = moved(drag.next);
      drag.moved = true; drag.next = null;
      resize(size, first);
      // a wall at the origin stays there and the rest of the house moves: on paper the wall is what follows the finger
      if (drag.move.anchor) { const k = Object.keys(drag.move.keys)[0], by = (drag.size[k] - room.size[k]) * drag.view.k; if (drag.move.axis === 'x') view.x = drag.view.x + by; else view.y = drag.view.y + by; }
      draw();
    }
    if (glide) {
      const t = Math.min(1, (now - glide.t0) / 260), q = t * (2 - t);
      for (const k in view) view[k] = glide.from[k] + (glide.to[k] - glide.from[k]) * q;
      if (t >= 1) glide = null;
      draw();
    }
  }
  new ResizeObserver(() => { if (room && !drag) { view = fitted(); draw(); } }).observe(host);

  return {
    show(r) { if (r === room) return draw(); room = r; if (mode !== 'hard') picked = null; if (mode !== 'loft') laid = null; drag = glide = held = null; view = fitted(); svg.toggleAttribute('hidden', false); draw(); },
    hide() { if (!room) return; room = null; drag = glide = held = null; svg.toggleAttribute('hidden', true); },
    setMode(m) { mode = m; picked = laid = null; svg.style.cursor = ''; if (room) { view = fitted(); draw(); } },
    refresh() { if (room && !drag) { view = fitted(); draw(); } },
    step, edge: () => (room ? edge() : null), get mode() { return mode; }, get dragging() { return !!drag || !!held; }, area: () => (room && mode === 'floor' ? area() : null), loft: () => (room && mode === 'loft' ? loft() : null), pickArea(id) { laid = id; draw(); }, pickLoft(id) { laid = id; draw(); }, pickEdge(id) { picked = id; draw(); },
  };
}
