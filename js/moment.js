// How a moment (photos + text, like Instagram / 朋友圈) looks: the full view, the card in lists,
// and the photo carousel (also used by things.js for the photos of an item).
// Photos always sit together in one block above the words, so they never cut the text apart.
import { h } from './dom.js';
import { OBJECTS, objName } from './objects.js';
import { fmtRange } from './content.js';
import { t, isEn, field, autoText } from './i18n.js';
import { photosOf, textOf, labelOf } from './post-model.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const safeSrc = (u) => (/^(https?:|data:image\/|blob:|content\/)/i.test(String(u || '')) ? u : '');

// Swipe through photos. The box takes the shape of the first photo (between 4:5 tall and 1.91:1 wide, like Instagram);
// other photos fit inside it without being cropped.
export function carousel(photos, { alt = '' } = {}) {
  const list = photos.map(safeSrc).filter(Boolean);
  const wrap = h('div', { class: 'mo-car' + (list.length > 1 ? ' mo-car--many' : '') });
  if (!list.length) return wrap;
  const track = h('div', { class: 'mo-track' }, list.map((src) => h('div', { class: 'mo-slide' }, h('img', { src, alt, loading: 'lazy', decoding: 'async', draggable: 'false' }))));
  wrap.append(track);
  const probe = new Image();
  probe.onload = () => wrap.style.setProperty('--ratio', clamp(probe.naturalWidth / probe.naturalHeight || 1, 0.8, 1.91));
  probe.src = list[0];
  if (list.length > 1) {
    const count = h('span', { class: 'mo-count' }, `1/${list.length}`);
    const dots = h('div', { class: 'mo-dots' }, list.map((_, i) => h('i', { class: i ? '' : 'on' })));
    const go = (d) => track.scrollBy({ left: d * track.clientWidth, behavior: 'smooth' });
    const prev = h('button', { type: 'button', class: 'mo-arrow mo-arrow--prev', 'aria-label': 'previous', onclick: () => go(-1) }, '‹');
    const next = h('button', { type: 'button', class: 'mo-arrow mo-arrow--next', 'aria-label': 'next', onclick: () => go(1) }, '›');
    let at = 0;
    const paint = () => {
      const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      if (i === at) return;
      at = i; count.textContent = `${i + 1}/${list.length}`;
      [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
      prev.hidden = i === 0; next.hidden = i === list.length - 1;
    };
    prev.hidden = true;
    track.addEventListener('scroll', () => requestAnimationFrame(paint), { passive: true });
    wrap.append(count, prev, next, dots);
  }
  return wrap;
}

// English reader + no English version written by me → translate in the browser, clearly labelled.
function translateInto(el, text, note) {
  autoText(text).then((out) => {
    if (!out || out === text) return;
    el.textContent = out;
    note.hidden = false;
    note.replaceChildren('Auto-translated from Chinese. ', h('button', { type: 'button', onclick: () => { el.textContent = text; note.textContent = 'Original (Chinese).'; } }, 'Show original'));
  });
}

export function renderMoment(post, ctx = {}) {
  const o = OBJECTS[post.object] || { color: '#999' };
  const title = field(post, 'title'), words = textOf(post);
  const photos = photosOf(post);
  const back = h('button', { type: 'button', class: 'article-back', onclick: () => ctx.openObject && ctx.openObject(post.object) }, t('article.back', objName(post.object)));
  const text = h('p', { class: 'mo-text' }, words.text);
  const note = h('div', { class: 'article-lang', hidden: true });
  const el = h('article', { class: 'mo', style: { '--obj': o.color } },
    h('header', { class: 'mo-head' }, back,
      h('div', { class: 'article-meta' }, h('span', { class: 'dot' }), `${objName(post.object)} · ${fmtRange(post)}`)),
    photos.length ? carousel(photos, { alt: title.text }) : null,
    h('div', { class: 'mo-body' },
      title.text ? h('h1', { class: 'mo-title' }, title.text) : null,
      note,
      words.text ? text : null,
      (post.tags || []).length ? h('div', { class: 'article-tags' }, post.tags.map((x) => h('span', {}, '#' + x))) : null),
  );
  if (isEn && words.text && !words.mine) translateInto(text, words.text, note);
  if (isEn && title.text && !title.mine) autoText(title.text).then((out) => { if (out && out !== title.text) el.querySelector('.mo-title').textContent = out; });
  if (ctx.editPost && ctx.isOwner && ctx.isOwner()) {
    el.querySelector('.mo-head').prepend(h('button', { type: 'button', class: 'owner-edit', onclick: () => ctx.editPost(post.id) }, '✎ 编辑这篇'));
  }
  return el;
}

// The square tile in a list (like an Instagram profile grid), with a short caption under it.
export function momentCard(post, ctx = {}) {
  const o = OBJECTS[post.object] || { color: '#999' };
  const photos = photosOf(post);
  const words = textOf(post).text;
  const cover = safeSrc(photos[0]);
  const face = cover
    ? h('span', { class: 'mo-card-photo', style: { backgroundImage: `url("${cover.replace(/"/g, '')}")` } })
    : h('span', { class: 'mo-card-photo mo-card-photo--text' }, h('span', {}, words.slice(0, 60) || labelOf(post)));
  const el = h('button', { type: 'button', class: 'mo-card', style: { '--obj': o.color }, onclick: () => ctx.openPost && ctx.openPost(post.id) },
    face,
    photos.length > 1 ? h('span', { class: 'mo-card-many', title: `${photos.length}` }, '❐') : null,
    h('span', { class: 'mo-card-cap' },
      h('b', {}, labelOf(post)),
      h('small', {}, fmtRange(post) + (post._local ? ' · 本机预览' : '') + (post.draft ? ' · 草稿' : ''))),
  );
  if (isEn && !field(post, 'title').mine) autoText(labelOf(post)).then((out) => { if (out) el.querySelector('.mo-card-cap b').textContent = out; });
  return el;
}
