// kind = "posts": every post filed under this object, newest first.
// In owner mode there is a "write one here" button on top.
import { ownerNewButton } from '../article.js';
import { t } from '../i18n.js';
import { objHint } from '../objects.js';
import { thingsSection } from './things.js';

export function render(el, ctx) {
  const list = ctx.posts.filter((p) => p.object === ctx.objectId);
  const add = ownerNewButton(ctx);
  if (add) el.append(add);
  const things = thingsSection(ctx); // real things kept here (and, for me, a way to add one)
  if (!list.length) {
    if (things) { el.append(things); if (!(ctx.things || []).some((t) => t.in === ctx.objectId)) things.before(emptyNote(ctx)); return; }
    el.insertAdjacentHTML('beforeend', `<div class="empty"><div class="empty-icon">✦</div><p>${t('panel.empty')}</p><p class="muted">${t('panel.soon', objHint(ctx.objectId))}</p></div>`);
    return;
  }
  const head = document.createElement('div');
  head.className = 'list-head';
  head.textContent = t('panel.count', list.length);
  const grid = document.createElement('div');
  grid.className = 'post-grid';
  list.forEach((p) => grid.appendChild(ctx.postCard(p, ctx)));
  el.append(head, grid);
  if (things) el.append(things);
}

function emptyNote(ctx) {
  const d = document.createElement('div');
  d.className = 'empty';
  d.innerHTML = `<div class="empty-icon">✦</div><p>${t('panel.empty')}</p><p class="muted">${t('panel.soon', objHint(ctx.objectId))}</p>`;
  return d;
}
