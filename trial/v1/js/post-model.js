// What a post IS, in one place. Pages ask this file instead of reading post fields directly.
//
// Two formats:
//   moment  (default, like Instagram / 朋友圈): photos[] + text. Optional title (the timeline uses it).
//   article (long read, like 公众号; kept for later): title + rich HTML body.
//
// Posts written before moments existed have { cover, summary, body(HTML) }. They are read as moments
// (cover + pictures from the body become photos; summary + body text become text) unless the body
// really is a long read (headings, quotes, lists, embedded video …).
import { field } from './i18n.js';

const LONG_TAGS = /<(h[1-6]|blockquote|ul|ol|iframe|video|audio|table|hr)\b/i;

export function isArticle(p) {
  if (!p) return false;
  if (p.format) return p.format === 'article';
  return LONG_TAGS.test(p.body || '');
}

// Plain text out of old HTML bodies, keeping line breaks.
function htmlToText(html) {
  if (!html) return '';
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n');
  return (tpl.content.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}
function imgsIn(html) {
  return [...String(html || '').matchAll(/<img[^>]+src="([^"]+)"/gi)].map((m) => m[1]);
}

// Photos of a post, first one is the face of the post.
export function photosOf(p) {
  if (!p) return [];
  if (Array.isArray(p.photos)) return p.photos.filter(Boolean);
  const list = [p.cover, ...(isArticle(p) ? [] : imgsIn(p.body))].filter(Boolean);
  return [...new Set(list)];
}

// The words of a post in the reader's language: { text, mine } (mine = I wrote this version).
export function textOf(p) {
  if (!p) return { text: '', mine: true };
  if (p.text != null || p.text_en != null) return field(p, 'text');
  const pick = (k) => field(p, k);
  const sum = pick('summary'), body = pick('body');
  const parts = [sum.text, isArticle(p) ? '' : htmlToText(body.text)].filter(Boolean);
  return { text: [...new Set(parts)].join('\n\n'), mine: sum.mine && body.mine };
}

// A short name for lists and the timeline: the title, or the first line of the text.
export function labelOf(p, max = 24) {
  const t = field(p, 'title').text;
  if (t) return t;
  const first = textOf(p).text.split('\n').find((s) => s.trim()) || '';
  return first.length > max ? first.slice(0, max) + '…' : first || '·';
}

// The moment shape of any post (for editing an old post in the new form).
export function toMoment(p) {
  return {
    ...p,
    format: 'moment',
    photos: photosOf(p),
    text: p.text != null ? p.text : [...new Set([p.summary, isArticle(p) ? '' : htmlToText(p.body)].filter(Boolean))].join('\n\n'),
    text_en: p.text_en != null ? p.text_en : (p.summary_en || undefined),
  };
}
