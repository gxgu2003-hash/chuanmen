// kind = "timeline": my life laid out left → right. Each post is a bar from `date` to `dateEnd`
// (one-day things are short pills). Overlapping things stack into lanes.
// It has no data of its own: anything with a date, filed anywhere, shows up here.
// Earlier stories a visitor has not unlocked yet (unlock.js, ctx.lockedPosts) are shown as "?" pins: you can see
// there is more, not what it is. I see everything; stories folded for visitors carry a 🔒.
import { h } from '../dom.js';
import { isEarly } from '../unlock.js';
import { L, say } from '../i18n.js';
import { objName } from '../objects.js';
import { labelOf } from '../post-model.js';

const DAY = 86400000, MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ZOOMS = [[L('年', 'Year'), 0.9], [L('季', 'Season'), 2.4], [L('月', 'Month'), 7]]; // pixels per day
const LANE_H = 44, AXIS_H = 46, LABEL_W = 150;

const toDay = (iso) => Math.floor(Date.parse(iso + 'T00:00:00Z') / DAY);
const isoOf = (d) => new Date(d * DAY).toISOString().slice(0, 10);

export function render(el, ctx) {
  const owner = !!(ctx.isOwner && ctx.isOwner());
  const item = (p, locked) => ({ p, locked, early: owner && isEarly(p, ctx.site), start: toDay(p.date), end: p.dateEnd && !locked ? toDay(p.dateEnd) + 1 : null });
  const items = [
    ...(ctx.posts || []).filter((p) => p.date).map((p) => item(p, false)),
    ...(ctx.lockedPosts || []).filter((p) => p.date).map((p) => item(p, true)),
  ];
  const hint = h('p', { class: 'tl-locked-hint', hidden: true },
    L('这是我更早的故事，还没讲给你听。多来几次，或者留一张便签跟我讲讲你的故事，它就可能打开。',
      "An older story I haven't told you yet. Come back a few times, or leave me a note with a story of your own, and it may open."));

  const head = h('div', { class: 'tl-head' });
  const legend = h('div', { class: 'pn-chips tl-legend' });
  const viewport = h('div', { class: 'tl-viewport' });
  const wrap = h('div', { class: 'tl' }, head, legend, hint, viewport);
  el.append(wrap);

  if (!items.length) {
    viewport.append(h('div', { class: 'empty' }, h('p', {}, L('卷轴上还没有东西。', 'Nothing on the scroll yet.'))));
    return;
  }

  let zoom = 1;
  const off = new Set();
  const objIds = [...new Set(items.filter((i) => !i.locked).map((i) => i.p.object))];
  const today = toDay(new Date().toISOString().slice(0, 10));

  head.append(...[
    h('div', { class: 'tl-zoom' }, ZOOMS.map(([label], i) => h('button', { type: 'button', class: 'pn-chip' + (i === zoom ? ' on' : ''), onclick: (e) => { zoom = i; head.querySelectorAll('.tl-zoom .pn-chip').forEach((b, k) => b.classList.toggle('on', k === i)); paint(true); } }, label))),
    h('button', { type: 'button', class: 'pn-link', onclick: () => scrollToDay(today, true) }, L('回到今天', 'Today')),
    owner && ctx.newPost ? h('button', { type: 'button', class: 'pn-btn pn-btn--main tl-add', onclick: () => ctx.newPost({ object: 'map', withEnd: true }) }, '＋ 加一段经历') : null,
  ].filter(Boolean));

  function paintLegend() {
    legend.replaceChildren(...objIds.map((id) => {
      const o = ctx.objects[id] || { name: id, color: '#999' };
      return h('button', {
        type: 'button', class: 'pn-chip tl-key' + (off.has(id) ? '' : ' on'), style: { '--obj': o.color },
        onclick: () => { off.has(id) ? off.delete(id) : off.add(id); paintLegend(); paint(false); },
      }, h('i', { class: 'tl-dot' }), objName(id));
    }));
  }

  let ppd = ZOOMS[zoom][1], t0 = 0;
  const x = (d) => (d - t0) * ppd;

  function scrollToDay(d, smooth) {
    viewport.scrollTo({ left: Math.max(0, x(d) - viewport.clientWidth * 0.7), behavior: smooth ? 'smooth' : 'auto' });
  }

  function paint(keepCenter) {
    const centerDay = keepCenter && viewport.clientWidth ? t0 + (viewport.scrollLeft + viewport.clientWidth / 2) / ppd : null;
    ppd = ZOOMS[zoom][1];
    const shown = items.filter((i) => i.locked || !off.has(i.p.object)).sort((a, b) => a.start - b.start);
    const minDay = Math.min(...items.map((i) => i.start), today) - 45;
    const maxDay = Math.max(...items.map((i) => i.end || i.start), today) + 90;
    t0 = minDay;
    const width = (maxDay - minDay) * ppd;

    // lanes: greedy, each item needs room for its label even if it is short
    const lanes = [];
    for (const it of shown) {
      const s = x(it.start);
      const e = Math.max(it.end ? x(it.end) : s, s + LABEL_W);
      let lane = lanes.findIndex((endX) => endX + 8 <= s);
      if (lane < 0) { lane = lanes.length; lanes.push(0); }
      lanes[lane] = e;
      it.lane = lane;
    }
    const height = AXIS_H + Math.max(1, lanes.length) * LANE_H + 16;

    const track = h('div', { class: 'tl-track', style: { width: width + 'px', height: height + 'px' } });

    // axis: years + months
    const start = new Date(minDay * DAY), end = new Date(maxDay * DAY);
    for (let y = start.getUTCFullYear(); y <= end.getUTCFullYear(); y++) {
      for (let m = 0; m < 12; m++) {
        const d = Math.floor(Date.UTC(y, m, 1) / DAY);
        if (d < minDay || d > maxDay) continue;
        const left = x(d);
        if (m === 0) track.append(h('div', { class: 'tl-year', style: { left: left + 'px' } }, String(y)));
        track.append(h('div', { class: 'tl-tick' + (m === 0 ? ' tl-tick--year' : ''), style: { left: left + 'px', height: height + 'px' } }));
        if (ppd >= 2 || m % 3 === 0) track.append(h('div', { class: 'tl-month', style: { left: left + 4 + 'px' } }, L(`${m + 1}月`, MONTHS[m])));
      }
    }
    track.append(h('div', { class: 'tl-today', style: { left: x(today) + 'px', height: height + 'px' } }, h('span', {}, '今天')));

    for (const it of shown) {
      const left = x(it.start);
      const top = AXIS_H + it.lane * LANE_H;
      if (it.locked) {
        track.append(h('button', {
          type: 'button', class: 'tl-item tl-item--day tl-item--locked', style: { left: left + 'px', top: top + 'px' },
          onclick: () => { hint.hidden = false; hint.classList.remove('pop'); void hint.offsetWidth; hint.classList.add('pop'); },
        }, h('span', { class: 'tl-pin' }), h('span', { class: 'tl-label' }, h('b', {}, '？'), h('small', {}, it.p.date.slice(0, 4)))));
        continue;
      }
      const o = ctx.objects[it.p.object] || { name: it.p.object, color: '#999' };
      const period = !!it.end;
      const w = period ? Math.max(10, x(it.end) - left) : 0;
      track.append(h('button', {
        type: 'button', class: 'tl-item' + (period ? ' tl-item--period' : ' tl-item--day') + (period && w < 150 ? ' tl-item--short' : ''),
        style: { left: left + 'px', top: top + 'px', '--obj': o.color, '--w': w + 'px' },
        title: `${say(labelOf(it.p))}\n${ctx.fmtRange(it.p)} · ${objName(it.p.object)}`,
        onclick: () => ctx.openPost(it.p.id),
      },
      period ? h('span', { class: 'tl-bar' }) : h('span', { class: 'tl-pin' }),
      h('span', { class: 'tl-label' }, h('b', {}, (it.early ? '🔒 ' : '') + say(labelOf(it.p))), h('small', {}, `${ctx.fmtRange(it.p)} · ${objName(it.p.object)}`)),
      ));
    }
    viewport.replaceChildren(track);
    if (centerDay != null) viewport.scrollLeft = (centerDay - t0) * ppd - viewport.clientWidth / 2;
  }

  // vertical wheel scrolls sideways; drag to pan
  viewport.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { viewport.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  let drag = null;
  viewport.addEventListener('pointerdown', (e) => { if (e.target.closest('.tl-item')) return; drag = { x: e.clientX, s: viewport.scrollLeft }; viewport.setPointerCapture(e.pointerId); viewport.classList.add('dragging'); });
  viewport.addEventListener('pointermove', (e) => { if (drag) viewport.scrollLeft = drag.s - (e.clientX - drag.x); });
  viewport.addEventListener('pointerup', () => { drag = null; viewport.classList.remove('dragging'); });

  paintLegend();
  paint(false);
  // the panel may still be laying out: scroll to today once the viewport has a width
  const ro = new ResizeObserver(() => { if (viewport.clientWidth) { scrollToDay(today, false); ro.disconnect(); } });
  ro.observe(viewport);
  return () => ro.disconnect();
}
