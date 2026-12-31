// kind = "posts": every post filed under this object, newest first.
// In owner mode there is a "write one here" button on top.
import { ownerNewButton, esc } from '../article.js';
import { t } from '../i18n.js';
import { objHint } from '../objects.js';
import { thingsSection } from './things.js';

export function render(el, ctx) {
  const list = ctx.posts.filter((p) => p.object === ctx.objectId);
  const add = ownerNewButton(ctx);
  if (add) el.append(add);
  const things = thingsSection(ctx); // things kept here since before (panels/things.js)
  if (!list.length) {
    if (things) { el.append(things); if (!(ctx.things || []).some((t) => t.in === ctx.objectId)) things.before(emptyNote(ctx)); return; }
    el.insertAdjacentHTML('beforeend', `<div class="empty"><div class="empty-icon">✦</div><p>${t('panel.empty')}</p>${soon(ctx)}</div>`);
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

function soon(ctx) {
  const hint = !ctx.object?.told && !ctx.object?.piece && objHint(ctx.objectId); // what I wrote myself stands above already
  return hint ? `<p class="muted">${esc(t('panel.soon', hint))}</p>` : '';
}
function emptyNote(ctx) {
  const d = document.createElement('div');
  d.className = 'empty';
  d.innerHTML = `<div class="empty-icon">✦</div><p>${t('panel.empty')}</p>${soon(ctx)}`;
  return d;
}
