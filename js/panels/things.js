// kind = "things": open a container layer by layer. Bookcase → a shelf → a thing → what is inside that thing …
// One panel for every level; which level is shown comes from ctx.placeId (an object, a part like 'books/2', or a thing id).
// Things are added by me (owner mode): photo, name, story, optional sound and link. Data: things.js / content.js.
//
// Also exports thingsSection(): the "things kept here" strip that ordinary post panels show.
import { h } from '../dom.js';
import { OBJECTS, partsOf, objName } from '../objects.js';
import { placeInfo, pathTo, inside, countInside, photosInside } from '../things.js';
import { thingsStatus } from '../content.js';
import { carousel } from '../moment.js';
import { thingForm } from '../thing-form.js';
import { ownerNewButton } from '../article.js';
import { L, isEn, autoText } from '../i18n.js';

const owner = (ctx) => !!(ctx.isOwner && ctx.isOwner());
const bg = (src) => ({ backgroundImage: `url("${String(src).replace(/"/g, '')}")` });

export function render(el, ctx) {
  const id = ctx.placeId || ctx.objectId;
  const things = ctx.things || [];
  const info = placeInfo(id, things);
  const stop = [];
  if (!info) { el.append(h('div', { class: 'empty' }, h('p', {}, L('这件东西不在了。', 'This thing is gone.')))); return; }

  const view = h('div', { class: 'th th-enter' });
  el.append(view);
  if (info.type !== 'object') view.append(crumbs(id, ctx));
  if (owner(ctx) && thingsStatus() === 'no-table') view.append(h('p', { class: 'ad-flag' }, '数据库还差一步：把 supabase/schema.sql 最新的内容粘贴到 Supabase 的 SQL Editor 里运行一次，才能存东西。'));

  if (info.type === 'thing') thingView(view, info.thing, ctx, stop);
  else containerView(view, info, ctx);
  return () => stop.forEach((fn) => fn());
}

/* ---------- where am I: 书柜 › 第二层 › 话筒 ---------- */
function crumbs(id, ctx) {
  const path = pathTo(id, ctx.things);
  return h('nav', { class: 'th-crumbs' }, path.flatMap((p, i) => i < path.length - 1
    ? [h('button', { type: 'button', onclick: () => ctx.openPlace(p.id) }, p.name), h('span', {}, '›')]
    : h('b', {}, p.name)));
}

/* ---------- a container: the object itself (with its shelves / drawers), or one shelf / drawer ---------- */
function containerView(view, info, ctx) {
  const things = ctx.things || [];
  const o = OBJECTS[info.root] || {};
  if (info.type === 'object' && o.parts) {
    const look = o.look || 'shelf';
    view.append(h('div', { class: `th-furn th-look-${look}` }, partsOf(info.id).map((p) => {
      const n = countInside(p.id, things);
      const peek = look === 'shelf' ? photosInside(p.id, things, 5) : []; // shelves are open; drawers and boxes keep their secrets
      return h('button', { type: 'button', class: 'th-part' + (n ? '' : ' th-part--empty'), onclick: () => ctx.openPlace(p.id) },
        h('span', { class: 'th-part-name' }, p.name, h('small', {}, n ? L(`${n} 件`, `${n}`) : L('空的', 'empty'))),
        look === 'shelf' ? h('span', { class: 'th-part-row' }, peek.map((src) => h('i', { style: bg(src) }))) : h('span', { class: 'th-handle' }));
    })));
  }
  const here = inside(info.id, things);
  if (here.length) view.append(grid(here, ctx));
  else if (info.type !== 'object') view.append(h('div', { class: 'empty' }, h('p', {}, L('这里还空着。', 'Nothing here yet.'))));
  if (owner(ctx)) view.append(addButton(view, info.id, ctx, info.type === 'object' && o.parts ? L('＋ 放一件东西（之后可选哪一层）', '+ Add a thing') : L(`＋ 放一件东西到「${info.name}」`, '+ Add a thing here')));

  // the posts filed under this object still live here
  if (info.type === 'object') {
    const posts = (ctx.posts || []).filter((p) => p.object === info.id);
    const add = ownerNewButton(ctx);
    if (posts.length || add) view.append(h('h3', { class: 'th-h th-h--posts' }, L('发在这里的', 'Posts')));
    if (add) view.append(add);
    if (posts.length) view.append(h('div', { class: 'post-grid' }, posts.map((p) => ctx.postCard(p, ctx))));
  }
}

function grid(list, ctx) {
  return h('div', { class: 'th-grid' }, list.map((t) => {
    const n = countInside(t.id, ctx.things);
    const tile = h('button', { type: 'button', class: 'th-tile' + (t.hidden ? ' th-tile--hidden' : ''), onclick: () => ctx.openPlace(t.id) },
      t.photos?.[0] ? h('span', { class: 'th-tile-photo', style: bg(t.photos[0]) }) : h('span', { class: 'th-tile-photo th-tile-photo--blank' }, (t.name || '·').slice(0, 1)),
      h('span', { class: 'th-tile-marks' }, t.audio ? h('i', { title: L('有声音', 'sound') }, '♪') : null, t.link ? h('i', { title: L('链接', 'link') }, '↗') : null, n ? h('i', {}, `▣${n}`) : null),
      h('span', { class: 'th-tile-name' }, t.name));
    if (isEn && t.name) autoText(t.name).then((out) => { if (out) tile.querySelector('.th-tile-name').textContent = out; });
    return tile;
  }));
}

function addButton(view, placeId, ctx, label) {
  return h('button', { type: 'button', class: 'owner-new th-add', onclick: () => {
    const parts = partsOf(placeId);
    view.replaceChildren(thingForm({
      things: ctx.things, defaults: { in: parts.length ? parts[0].id : placeId },
      onCancel: () => ctx.openPlace(placeId),
      onSaved: async (t) => { await ctx.reload(); ctx.openPlace(t ? t.id : placeId); },
    }));
    view.scrollIntoView({ block: 'start', behavior: 'smooth' });
  } }, label);
}

/* ---------- one thing: its photos, its story, its sound, its link, and what is inside it ---------- */
function thingView(view, t, ctx, stop) {
  if (t.photos?.length) view.append(carousel(t.photos, { alt: t.name }));
  const name = h('h2', { class: 'th-name' }, t.name);
  const text = t.text ? h('p', { class: 'mo-text th-text' }, t.text) : null;
  view.append(h('div', { class: 'th-body' }, name, t.hidden ? h('p', { class: 'ad-flag' }, '藏起来了：只有你看得到') : null, text));
  if (isEn) {
    autoText(t.name).then((out) => { if (out && out !== t.name) name.textContent = out; });
    if (text) autoText(t.text).then((out) => { if (out && out !== t.text) { text.textContent = out; text.classList.add('is-auto'); } });
  }

  if (t.audio) {
    const player = h('audio', { class: 'th-audio', controls: true, src: t.audio, preload: 'auto' });
    view.append(player);
    // opened by a tap, so most browsers let it start right away (it is fine if one does not: the player is there)
    setTimeout(() => player.play().catch(() => {}), 250);
    stop.push(() => player.pause());
  }
  if (t.link?.url && /^https?:\/\//i.test(t.link.url)) {
    let host = '';
    try { host = new URL(t.link.url).hostname.replace(/^www\./, ''); } catch {}
    view.append(h('a', { class: 'pn-btn pn-btn--main th-link', href: t.link.url, target: '_blank', rel: 'noopener' }, (t.link.label || L(`去看看 · ${host}`, `Open · ${host}`)) + ' ↗'));
  }

  const kids = inside(t.id, ctx.things);
  if (kids.length || owner(ctx)) view.append(h('h3', { class: 'th-h' }, L('里面', 'Inside')));
  if (kids.length) view.append(grid(kids, ctx));
  if (owner(ctx)) {
    view.append(h('div', { class: 'pn-row' },
      addButton(view, t.id, ctx, L(`＋ 往「${t.name}」里放东西`, '+ Put something inside')),
      h('button', { type: 'button', class: 'pn-btn', onclick: () => view.replaceChildren(thingForm({
        thing: t, things: ctx.things,
        onCancel: () => ctx.openPlace(t.id),
        onSaved: async (nt) => { await ctx.reload(); ctx.openPlace(nt ? nt.id : t.in); },
      })) }, '✎ 编辑')));
  }
}

/* ---------- for ordinary post panels: things kept in this object ---------- */
export function thingsSection(ctx) {
  const here = inside(ctx.objectId, ctx.things || []);
  if (!here.length && !owner(ctx)) return null;
  const box = h('div', { class: 'th th-section' });
  if (here.length) box.append(h('h3', { class: 'th-h' }, L(`${objName(ctx.objectId)}里的东西`, 'Things here')), grid(here, ctx));
  if (owner(ctx)) box.append(addButton(box, ctx.objectId, ctx, L('＋ 放一件东西在这里', '+ Add a thing here')));
  return box;
}
