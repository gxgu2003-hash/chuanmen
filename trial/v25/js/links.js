// Web addresses in what people write (posts, comments, notes, stories, the talk in the room …) become links that open in a new tab.
// It works on the text of the page itself, so it holds everywhere, also for what is added later. Not inside buttons, fields and links.
const ADDRESS = /(?:https?:\/\/|www\.(?=[a-z0-9-]+\.[a-z]))[^\s<>"'`\u3000-\u303f\u4e00-\u9fff\uff00-\uffef\u2018-\u201d]+/gi;
const NOT_IN = 'a, button, textarea, input, select, script, style, code, pre, svg, [contenteditable], [role="button"]';

// Where the address ends: a full stop or a bracket that belongs to the sentence is not part of it.
function trim(s) {
  for (;;) {
    const c = s.at(-1);
    if (/[.,;:!?*_…\]}]/.test(c) || (c === ')' && s.split(')').length > s.split('(').length)) s = s.slice(0, -1); else return s;
  }
}
// 'text https://… text' → ['text ', { url, label }, ' text']; null: no address in it
export function cut(text) {
  if (!/:\/\/|www\./i.test(text)) return null;
  const out = []; let at = 0;
  for (const m of text.matchAll(ADDRESS)) {
    const label = trim(m[0]); let url;
    try { url = new URL(/^www\./i.test(label) ? 'https://' + label : label); } catch { continue; }
    if (!url.hostname.includes('.')) continue;
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push({ url: url.href, label }); at = m.index + label.length;
  }
  if (!out.length) return null;
  if (at < text.length) out.push(text.slice(at));
  return out;
}
function linkNode(n) {
  const parts = cut(n.nodeValue);
  if (!parts || !n.parentElement || n.parentElement.closest(NOT_IN)) return;
  n.replaceWith(...parts.map((p) => {
    if (typeof p === 'string') return document.createTextNode(p);
    const a = Object.assign(document.createElement('a'), { className: 'ext-link', href: p.url, target: '_blank', rel: 'noopener noreferrer nofollow', textContent: p.label });
    a.addEventListener('click', (e) => e.stopPropagation()); // what it stands on may be something to tap as well
    return a;
  }));
}
export function linkify(el) {
  if (el.nodeType === 3) return linkNode(el);
  if (el.nodeType !== 1 || !/:\/\/|www\./i.test(el.textContent)) return;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), all = [];
  while (w.nextNode()) all.push(w.currentNode);
  all.forEach(linkNode);
}
if (typeof MutationObserver === 'function' && globalThis.document?.documentElement) {
  linkify(document.documentElement);
  new MutationObserver((list) => { for (const m of list) if (m.type === 'characterData') linkNode(m.target); else m.addedNodes.forEach(linkify); })
    .observe(document.documentElement, { childList: true, characterData: true, subtree: true });
}
