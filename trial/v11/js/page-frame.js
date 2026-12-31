// Shows somebody's own page (page-import.js) in a closed frame. The frame has no address of its own, so it cannot read the login or anything
// else of 串门; it can load nothing except well-known code libraries and fonts, send nothing anywhere, open no windows and no forms.
// Links between its own pages work, a link to another website asks first.
import { inside, isPage, MENTION } from './page-import.js';

const LIBS = 'https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com https://esm.sh https://threejs.org';
const RULES = `default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: data: ${LIBS}; style-src 'unsafe-inline' data: ${LIBS} https://fonts.googleapis.com; font-src data: ${LIBS} https://fonts.gstatic.com; img-src data: blob: ${LIBS}; media-src data: blob:; connect-src data: blob: ${LIBS}; worker-src blob: data:; form-action 'none'; frame-src 'none'; base-uri 'none'`;
// What runs first in every page. Storage does not exist in such a frame; many pages expect it, so they get one that forgets.
const HELPER = `(()=>{const mem=()=>{const m=new Map();return{getItem:k=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>void m.set(String(k),String(v)),removeItem:k=>void m.delete(String(k)),clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}}};
for(const n of['localStorage','sessionStorage'])try{Object.defineProperty(window,n,{value:mem(),configurable:true})}catch{}
const tell=(o)=>parent.postMessage({cm:1,...o},'*');
Object.defineProperty(window,'__cmGo',{set:v=>tell({go:String(v)}),get:()=>'about:srcdoc'});
addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href]');if(!a)return;const u=a.getAttribute('href');if(!u||/^(#|javascript:)/i.test(u))return;e.preventDefault();tell({go:u})});
window.open=u=>{if(u)tell({go:String(u)});return null};
addEventListener('error',e=>{if(e.message)tell({bad:String(e.message).slice(0,200)})});
addEventListener('load',()=>tell({ready:1}));})();`;

const enc = (s) => { const b = new TextEncoder().encode(s); let out = ''; for (let i = 0; i < b.length; i += 8192) out += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(out); };
const TEXT_TYPE = { css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', gltf: 'model/gltf+json', svg: 'image/svg+xml' };
const dataUrl = (blob) => new Promise((yes, no) => { const f = new FileReader(); f.onload = () => yes(f.result); f.onerror = no; f.readAsDataURL(blob); });

// page: as saved (page-import.js: pack), or a fresh bundle that is only looked at. on: { out(url), home(), ready(), bad(text) }
export function mountFrame(host, page, on = {}) {
  const files = page.files instanceof Map ? page.files : new Map(Object.entries(page.files || {})), links = new Map(); // path → data: address
  const text = (p) => files.get(p)?.text ?? files.get(p)?.t ?? null;
  const frame = document.createElement('iframe');
  frame.className = 'pg-frame'; frame.title = page.title || ''; frame.setAttribute('sandbox', 'allow-scripts allow-pointer-lock'); frame.referrerPolicy = 'no-referrer'; frame.allow = '';
  let now = '', stopped = false;

  async function linkOf(p, trail = []) { // a file of the bundle as an address the frame may open
    if (links.has(p)) return links.get(p);
    const f = files.get(p); if (!f || trail.includes(p)) return null;
    let url;
    if (text(p) != null) url = `data:${TEXT_TYPE[p.split('.').pop().toLowerCase()] || 'text/plain'};base64,${enc(await filled(p, text(p), [...trail, p]))}`;
    else if (f.file) url = await dataUrl(f.file);
    else if (f.b) url = `data:${f.y};base64,${f.b}`;
    else url = await fetch(f.m).then((r) => { if (!r.ok) throw new Error('media ' + r.status); return r.blob(); }).then((b) => dataUrl(new Blob([b], { type: f.y || b.type })));
    links.set(p, url); return url;
  }
  async function filled(from, t, trail = []) { // every mention of another file becomes that file; links to other pages stay
    const want = new Map();
    for (const m of t.matchAll(MENTION)) { const p = inside(from, m[2]); if (p && files.has(p) && !isPage(p)) want.set(p, null); }
    await Promise.all([...want.keys()].map(async (p) => want.set(p, await linkOf(p, trail).catch((e) => { console.warn(p, e); return null; }))));
    return t.replace(MENTION, (all, open, name) => { const url = want.get(inside(from, name)); return url ? open + url : all; });
  }
  async function build(p) {
    let t = text(p);
    // scripts and styles of its own go into the page itself
    for (const m of [...t.matchAll(/<script\b([^>]*?)\ssrc=(["'])([^"']+)\2([^>]*)><\/script>/gi)]) { const q = inside(p, m[3]), code = q && text(q); if (code != null) { const own = await filled(q, code, [q]); t = t.replace(m[0], () => `<script${m[1]}${m[4]}>${own.replace(/<\/script/gi, '<\\/script')}</script>`); } }
    for (const m of [...t.matchAll(/<link\b[^>]*\bhref=(["'])([^"']+)\1[^>]*>/gi)]) { const q = /stylesheet/i.test(m[0]) && inside(p, m[2]), css = q && text(q); if (css != null) { const own = await filled(q, css, [q]); t = t.replace(m[0], () => `<style>${own.replace(/<\/style/gi, '<\\/style')}</style>`); } }
    t = await filled(p, t, [p]);
    t = t.replace(/\b(?:(?:window|document|top|parent|self)\.)?location(?:\.href)?\s*=(?![=>])/g, 'window.__cmGo=').replace(/\b(?:(?:window|document|top|parent|self)\.)?location\.(?:assign|replace)\(([^()]*)\)/g, '(window.__cmGo=$1)');
    const head = `<meta http-equiv="Content-Security-Policy" content="${RULES}"><meta name="viewport" content="width=device-width, initial-scale=1"><script>${HELPER}</script>`;
    const kind = t.match(/^\s*<!doctype[^>]*>/i)?.[0] || '<!DOCTYPE html>';
    return kind + head + t.replace(/^\s*<!doctype[^>]*>/i, ''); // before anything of theirs: what they write cannot come first
  }
  async function show(p) {
    now = p; const html = await build(p);
    if (!stopped && now === p) frame.srcdoc = html;
  }
  function go(url) {
    const p = inside(now, url), at = p && [p, p + '/index.html', p + '.html'].find((q) => text(q) != null && isPage(q));
    if (at) return show(at);
    if (p === '') return show(now);
    let u; try { u = new URL(url, page.source || 'https://none.invalid/'); } catch { return; }
    if (u.host === location.host && location.pathname.startsWith(u.pathname.replace(/[^/]*$/, ''))) return on.home?.(); // „back to 串门“
    if (page.source && u.origin === new URL(page.source).origin) { const q = isPage(u.pathname) ? u.pathname.split('/').pop() : 'index.html'; if (text(q) != null) return show(q); }
    if (/^https?:$/.test(u.protocol) && !u.host.endsWith('.invalid')) on.out?.(u.href);
  }
  const hear = (e) => {
    if (e.source !== frame.contentWindow || e.data?.cm !== 1) return;
    if (typeof e.data.go === 'string') go(e.data.go.slice(0, 2000)); else if (e.data.ready) on.ready?.(); else if (e.data.bad) on.bad?.(String(e.data.bad));
  };
  addEventListener('message', hear);
  keepIn();
  host.append(frame); const first = show(page.entry);
  return { frame, first, show, get now() { return now; }, stop() { stopped = true; removeEventListener('message', hear); frame.remove(); } };
}
// The frame may not wander off to another website by itself: this page allows no other page inside it.
function keepIn() {
  if (document.querySelector('meta[data-pg]')) return;
  const m = document.createElement('meta'); m.httpEquiv = 'Content-Security-Policy'; m.content = 'frame-src about:'; m.dataset.pg = '1'; document.head.append(m);
}
