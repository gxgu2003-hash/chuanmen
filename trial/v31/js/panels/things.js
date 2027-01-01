// kind = "things": open a container layer by layer. Bookcase → a shelf → a thing → what is inside that thing …
// One panel for every level; which level is shown comes from ctx.placeId (an object, a part like 'books/2', or a thing id).
// What belongs to a piece of furniture is published in it as a post. Things (photo, name, story, sound, link) that were put on its
// shelves before that are still shown here and can be edited; new ones are not added any more. Data: things.js / content.js.
//
// Also exports thingsSection(): the "things kept here" strip that ordinary post panels show.
import { h } from '../dom.js';
import { OBJECTS, partsOf, objName } from '../objects.js';
import { placeInfo, pathTo, inside, countInside, photosInside } from '../things.js';
import { thingsStatus } from '../content.js';
import { carousel } from '../moment.js';
import { comments } from '../comments.js';
import { heart, withLikes } from '../likes.js';
import { thingForm } from '../thing-form.js';
import { ownerNewButton } from '../article.js';
import { L, t, say, bilingual } from '../i18n.js';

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
    const used = partsOf(info.id).filter((p) => countInside(p.id, things)); // empty shelves have nothing to say
    if (used.length) view.append(h('div', { class: `th-furn th-look-${look}` }, used.map((p) => {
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

  // the posts filed under this object still live here
  if (info.type === 'object') {
    const posts = (ctx.posts || []).filter((p) => p.object === info.id);
    const add = ownerNewButton(ctx);
    if (view.childElementCount && (posts.length || add)) view.append(h('h3', { class: 'th-h th-h--posts' }, L('发在这里的', 'Posts')));
    if (add) view.append(add);
    if (!posts.length && !view.querySelector('.th-furn, .th-grid')) view.append(h('div', { class: 'empty' }, h('div', { class: 'empty-icon' }, '✦'), h('p', {}, t('panel.empty'))));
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
    return tile;
  }));
}

/* ---------- one thing: its photos, its story, its sound, its link, and what is inside it ---------- */
function thingView(view, t, ctx, stop) {
  if (t.photos?.length) view.append(carousel(t.photos, { alt: t.name }));
  const name = h('h2', { class: 'th-name' }), text = t.text ? h('p', { class: 'mo-text th-text' }) : null;
  name.textContent = t.name; if (text) text.textContent = t.text;
  view.append(h('div', { class: 'th-body' }, name, t.hidden ? h('p', { class: 'ad-flag' }, '藏起来了：只有你看得到') : null, text, bilingual([name, text])));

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
    view.append(h('a', { class: 'pn-btn pn-btn--main th-link', href: t.link.url, target: '_blank', rel: 'noopener' }, (say(t.link.label) || L(`去看看 · ${host}`, `Open · ${host}`)) + ' ↗'));
  }

  const like = heart('thing|' + t.id); if (like) view.append(h('div', { class: 'th-body' }, like));
  const kids = inside(t.id, ctx.things);
  if (kids.length) view.append(h('h3', { class: 'th-h' }, L('里面', 'Inside')));
  if (kids.length) view.append(grid(kids, ctx));
  if (owner(ctx)) {
    view.append(h('div', { class: 'pn-row' },
      h('button', { type: 'button', class: 'pn-btn', onclick: () => view.replaceChildren(thingForm({
        thing: t, things: ctx.things,
        onCancel: () => ctx.openPlace(t.id),
        onSaved: async (nt) => { await ctx.reload(); ctx.openPlace(nt ? nt.id : t.in); },
      })) }, '✎ 编辑')));
  }
  const said = withLikes('thing|' + t.id, () => comments(t.id, 'thing')); if (said) view.append(h('div', { class: 'th-body' }, said));
}

/* ---------- for ordinary post panels: things kept in this object ---------- */
export function thingsSection(ctx) {
  const here = inside(ctx.objectId, ctx.things || []);
  if (!here.length) return null;
  return h('div', { class: 'th th-section' }, h('h3', { class: 'th-h' }, L(`${objName(ctx.objectId)}里的东西`, 'Things here')), grid(here, ctx));
}
