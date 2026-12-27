// Admin tab: things. Every thing in my world, listed by where it is; add, edit, move.
// (The same form also opens inside the house in owner mode: open a shelf → 「放一件东西」.)
import { T } from '../i18n.js';
import { h } from '../dom.js';
import { loadThings, thingsStatus } from '../content.js';
import { pathTo } from '../things.js';
import { thingForm } from '../thing-form.js';

export async function render(root) {
  const things = await loadThings();
  const pane = h('div', { class: 'ad-pane' });
  const where = (t) => pathTo(t.in, things).map((p) => p.name).join(' › ') || t.in;
  const sorted = [...things].sort((a, b) => where(a).localeCompare(where(b)) || String(a.name).localeCompare(String(b.name)));

  function edit(t) {
    pane.replaceChildren(thingForm({
      thing: t, things, defaults: { in: 'books/1' },
      onCancel: () => render(root),
      onSaved: () => render(root),
    }));
    pane.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  const list = h('div', { class: 'ad-list' }, sorted.map((t) => h('button', { type: 'button', class: 'ad-item ad-thing', onclick: () => edit(t) },
    t.photos?.[0] ? h('i', { class: 'ad-thing-photo', style: { backgroundImage: `url("${String(t.photos[0]).replace(/"/g, '')}")` } }) : h('i', { class: 'ad-thing-photo' }),
    h('span', { class: 'ad-item-title' }, t.name || '…'),
    h('span', { class: 'ad-item-meta' }, where(t) + (t.hidden ? T(' · 藏起来了') : '') + (t.audio ? ' · ♪' : '') + (t.link ? ' · ↗' : '')))));
  if (!things.length) list.append(h('p', { class: 'muted' }, '还没有东西。拍一张照片，放进书柜或抽屉里吧。'));

  root.replaceChildren(...[
    thingsStatus() === 'no-table' ? h('p', { class: 'ad-flag' }, '数据库还差一步：把 supabase/schema.sql 最新的内容粘贴到 Supabase → SQL Editor 里运行一次，才能存东西。') : null,
    h('div', { class: 'ad-split' },
      h('aside', { class: 'ad-side' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main ad-new', onclick: () => edit(null) }, '＋ 放一件东西'), list),
      pane),
  ].filter(Boolean));
  const [, a1] = location.hash.slice(1).split('/');
  if (a1 === 'new') return edit(null);
  if (a1) { const t = things.find((x) => x.id === decodeURIComponent(a1)); if (t) return edit(t); }
  pane.append(h('div', { class: 'ad-hello' }, h('p', {}, '左边点一件来编辑，或者放一件新的。'), h('p', { class: 'muted' }, T`一共 ${things.length} 件。`)));
}
