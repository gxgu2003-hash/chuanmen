// Shared rendering for posts: the list card and the full view. Handles Chinese / English (see i18n.js).
// Moments (photos + text, the usual kind) are drawn by moment.js; long articles (公众号 style) here.
import { objName } from './objects.js';
import { isArticle } from './post-model.js';
import { renderMoment, momentCard } from './moment.js';
import { OBJECTS } from './objects.js';
import { fmtRange } from './content.js';
import { TRIAL } from './trial.js';
import DOMPurify from 'https://cdn.jsdelivr.net/npm/dompurify@3.1.7/+esm';
import { T, t, say, field, bilingual } from './i18n.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Post bodies are written by any member and shown to all the others: only harmless HTML gets through.
const PLAYERS = /^https:\/\/(www\.youtube-nocookie\.com|www\.youtube\.com|player\.bilibili\.com|player\.vimeo\.com|open\.spotify\.com|embed\.music\.apple\.com|music\.163\.com)\//;
function cleanHTML(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = DOMPurify.sanitize(html || '', { ...(TRIAL ? { ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel|blob):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i } : {}), ADD_TAGS: ['iframe'], ADD_ATTR: ['allowfullscreen'], FORBID_TAGS: ['style', 'form', 'input', 'button'] });
  tpl.content.querySelectorAll('iframe').forEach((n) => { if (!PLAYERS.test(n.getAttribute('src') || '')) n.remove(); });
  tpl.content.querySelectorAll('script, style, link, meta').forEach((n) => n.remove());
  tpl.content.querySelectorAll('*').forEach((n) => {
    for (const a of [...n.attributes]) {
      if (/^on/i.test(a.name)) n.removeAttribute(a.name);
      if (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value)) n.removeAttribute(a.name);
    }
    if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener'); }
    if (n.tagName === 'IMG') n.setAttribute('loading', 'lazy');
  });
  return tpl.innerHTML;
}

export function postCard(post, ctx = {}) {
  return momentCard(post, ctx);
}

// Old long-form card (kept for a future reading list of articles).
export function articleCard(post, ctx = {}) {
  const o = OBJECTS[post.object] || { color: '#999' };
  const title = field(post, 'title'), sum = field(post, 'summary');
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'post-card';
  el.style.setProperty('--obj', o.color);
  el.innerHTML = `
    ${post.cover ? `<div class="post-card-cover" style="background-image:url('${esc(post.cover)}')"></div>` : `<div class="post-card-cover post-card-cover--blank"><span>${esc((post.title || '·').slice(0, 1))}</span></div>`}
    <div class="post-card-body">
      <div class="post-card-meta"><span class="dot"></span>${esc(objName(post.object))} · ${esc(fmtRange(post))}${post._local ? T(' · <em>本机预览</em>') : ''}</div>
      <div class="post-card-title">${esc(say(title.text))}</div>
      ${sum.text ? `<div class="post-card-sum">${esc(say(sum.text))}</div>` : ''}
    </div>`;
  el.addEventListener('click', () => ctx.openPost && ctx.openPost(post.id));
  return el;
}

export function renderArticle(post, ctx = {}) {
  return isArticle(post) ? renderLong(post, ctx) : renderMoment(post, ctx);
}

function renderLong(post, ctx = {}) {
  const o = OBJECTS[post.object] || { color: '#999' };
  const title = field(post, 'title'), body = field(post, 'body');
  const el = document.createElement('article');
  el.className = `article style-${post.style || 'plain'}`;
  el.style.setProperty('--obj', o.color);
  el.innerHTML = `
    <header class="article-head">
      <button type="button" class="article-back">${esc(t('article.back', objName(post.object)))}</button>
      <div class="article-meta"><span class="dot"></span>${esc(objName(post.object))} · ${esc(fmtRange(post))}</div>
      <h1 class="article-title">${esc(title.text)}</h1>
      ${(post.tags || []).length ? `<div class="article-tags">${post.tags.map((x) => `<span>#${esc(say(x))}</span>`).join('')}</div>` : ''}
    </header>
    ${post.cover ? `<img class="article-cover" src="${esc(post.cover)}" alt="">` : ''}
    <div class="article-body">${cleanHTML(body.text)}</div>`;
  el.querySelector('.article-back').addEventListener('click', () => ctx.openObject && ctx.openObject(post.object));

  el.querySelector('.article-head').after(bilingual([el.querySelector('.article-title'), el.querySelector('.article-body')]));

  if (ctx.editPost && ctx.isOwner && ctx.isOwner()) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'owner-edit'; b.textContent = T('✎ 编辑这篇');
    b.addEventListener('click', () => ctx.editPost(post.id));
    el.querySelector('.article-head').prepend(b);
  }
  return el;
}

// Owner mode: the "write one here" button on top of any list of posts.
export function ownerNewButton(ctx) {
  if (!(ctx.isOwner && ctx.isOwner() && ctx.newPost)) return null;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'owner-new';
  b.innerHTML = T`<span>＋</span> 发一条到「${esc(say(ctx.object.name))}」`;
  b.addEventListener('click', () => ctx.newPost({ object: ctx.objectId }));
  return b;
}
