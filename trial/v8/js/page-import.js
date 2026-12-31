// 贴链接 / 传文件: somebody's own 3D page (one html file, or several with pictures, from any AI, from GitHub …) becomes a bundle that 串门 keeps
// and shows in a closed frame (page-frame.js). The browser fetches it by itself; no server and no AI has a part in it.
// A bundle: { entry: 'index.html', title, source, files: Map(path → { text } or { file: Blob }) , left: [what did not come along] }
import { T } from './i18n.js';

const MAX_FILES = 60, MAX_TEXT = 600000, MAX_MEDIA = 12e6, MAX_INLINE = 180000;
const TEXT = /\.(html?|css|m?js|json|txt|glsl|vert|frag|svg|gltf)$/i, PICTURE = /\.(png|jpe?g|webp|gif|avif|bmp)$/i, SOUND = /\.(mp3|m4a|ogg|wav|mp4|webm)$/i, OTHER = /\.(glb|bin|woff2?|ttf|otf|hdr)$/i;
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm',
  glb: 'model/gltf-binary', bin: 'application/octet-stream', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', hdr: 'application/octet-stream' };
const ext = (p) => (p.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
export const isPage = (p) => /\.html?$/i.test(p);
const known = (p) => TEXT.test(p) || PICTURE.test(p) || SOUND.test(p) || OTHER.test(p);
class Say extends Error {} // its message is for the reader
const say = (text) => new Say(T(text));
export const reason = (e) => (e instanceof Say ? e.message : T('没读出来，可能是网络的问题，再试一次'));

// Where a name written in `from` leads, inside the bundle: 'a/b.html' + '../c.png' → 'c.png'. null: outside, or an address of its own.
export function inside(from, name) {
  let n = String(name).split(/[?#]/)[0].trim();
  if (!n || /^([a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(n)) return null;
  try { n = decodeURIComponent(n); } catch { /* as it is */ }
  const out = from.split('/').slice(0, -1);
  for (const part of n.split('/')) { if (part === '..') { if (!out.length) return null; out.pop(); } else if (part && part !== '.') out.push(part); }
  return out.join('/');
}
// Everything a text file mentions that looks like a file of its own: in quotes or in url( ).
export const MENTION = /(["'`(])((?:[^"'`()\s<>\\{}$]|%20)+?\.(?:html?|css|m?js|json|txt|glsl|vert|frag|svg|gltf|png|jpe?g|webp|gif|avif|bmp|mp3|m4a|ogg|wav|mp4|webm|glb|bin|woff2?|ttf|otf|hdr))([?#][^"'`()\s<>]*)?(?=["'`)])/gi;
const mentions = (path, text) => [...text.matchAll(MENTION)].map((m) => inside(path, m[2])).filter((p) => p && known(p));

const title = (text) => { const d = new DOMParser().parseFromString(text, 'text/html'); return (d.querySelector('title')?.textContent || d.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24); };
const empty = (text) => /<script[^>]+src=["'][^"']*\.(tsx|jsx|ts|vue)["']/i.test(text); // a project that has to be built first

// get(path) → Response or File, or null when it is not there
async function collect(entry, get, on = () => {}) {
  const files = new Map(), left = [], queue = [entry], met = new Set(queue); let words = 0, inline = 0;
  while (queue.length) {
    const some = queue.splice(0, 4);
    await Promise.all(some.map(async (path) => {
      const got = await get(path).catch(() => null);
      if (!got) { if (path !== entry) left.push(path); return; }
      if (TEXT.test(path)) {
        const text = await got.text();
        if (path !== entry && isPage(path) === false && /^\s*<!doctype html/i.test(text)) return void left.push(path); // a "not found" page
        words += text.length;
        if (words > MAX_TEXT) throw say('文字和代码太大了（最多 600 KB）。大的模型文件先别放进去');
        files.set(path, { text });
        for (const p of mentions(path, text)) if (!met.has(p)) { met.add(p); if (files.size + queue.length < MAX_FILES) queue.push(p); else left.push(p); }
      } else {
        const blob = await got.blob?.() ?? got, file = new Blob([blob], { type: TYPES[ext(path)] || blob.type });
        if (OTHER.test(path)) { inline += file.size; if (inline > MAX_INLINE) return void left.push(path); } else if (file.size > MAX_MEDIA) return void left.push(path);
        files.set(path, { file });
      }
    }));
    on(files.size);
  }
  const first = files.get(entry)?.text;
  if (!first) return null;
  if (empty(first)) throw say('这是还没打包的源代码，要先变成能直接打开的网页。让帮你做它的 AI「给我一个单独的 html 文件」，再传上来');
  return { entry, title: title(first), files, left };
}

/* ---------- a link ---------- */
const fetchOk = async (url) => { const r = await fetch(url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.ok) return r; if (r.status === 404) return null; throw new Error('HTTP ' + r.status); };
export async function fromLink(input, on) {
  let u; try { u = new URL(/^https?:\/\//i.test(input.trim()) ? input.trim() : 'https://' + input.trim()); } catch { throw say('这个链接看起来不对，再检查一下'); }
  if (u.protocol === 'http:' && u.hostname !== 'localhost') u.protocol = 'https:';
  const tries = [];
  const under = (root, entry) => tries.push({ entry, get: (p) => fetchOk(root + p.split('/').map(encodeURIComponent).join('/')) });
  const git = u.hostname.replace(/^www\./, '') === 'github.com' && u.pathname.split('/').filter(Boolean);
  if (git) {
    const [who, repo0, kind, branch, ...rest] = git.map(decodeURIComponent), repo = repo0?.replace(/\.git$/, '');
    if (!repo) throw say('这是一个人的主页。打开具体的项目，把那一页的链接贴过来');
    const path = rest.join('/'), page = isPage(path) ? path : (path ? path + '/' : '') + 'index.html', site = repo.toLowerCase() === `${who}.github.io`.toLowerCase() ? `https://${who}.github.io/` : `https://${who}.github.io/${repo}/`;
    const raw = `https://raw.githubusercontent.com/${who}/${repo}/${kind && branch ? branch : 'HEAD'}/`;
    if (!kind) under(site, 'index.html'); // the finished page, where there is one
    under(raw, page); under(site, page);
    if (!path) for (const d of ['docs/', 'dist/', 'build/', 'public/']) under(raw + d, 'index.html');
  } else {
    const parts = u.pathname.split('/'), last = parts.pop(), here = parts.join('/') + '/';
    if (last && !/\./.test(last)) under(u.origin + u.pathname + '/', 'index.html'); // a folder written without its slash
    under(u.origin + here, isPage(last) ? decodeURIComponent(last) : 'index.html');
    if (last && isPage(last) === false && /\./.test(last)) throw say('这个链接是一个文件，不是网页。把网页的链接贴过来，或者点「传文件」');
  }
  let source = null, reached = false;
  for (const t of tries) {
    let got = null;
    try { got = await collect(t.entry, async (p) => { const r = await t.get(p); reached = true; return r; }, on); } catch (e) { if (e instanceof Say) { source = e; continue; } }
    if (got) return { ...got, source: u.href.split('#')[0] };
  }
  if (source) throw source;
  throw say(git ? '这个项目里没找到能直接打开的网页（index.html）。项目要是公开的；也可以把网页文件传上来' : reached ? '这个地址没有网页，再检查一下链接' : '这个网站不让别的网站读取它。把网页存成 html 文件，点「传文件」传上来');
}

/* ---------- files ---------- */
export async function fromFiles(list, on) {
  let all = [];
  for (const f of list) {
    if (/\.zip$/i.test(f.name)) all.push(...await unzip(f));
    else all.push({ path: f.webkitRelativePath || f.name, file: f });
  }
  all = all.filter((x) => known(x.path) && !/(^|\/)(node_modules|__MACOSX|\.[^/]+)(\/|$)/.test(x.path));
  const pages = all.filter((x) => isPage(x.path)).sort((a, b) => a.path.split('/').length - b.path.split('/').length || !/index\.html?$/i.test(a.path) - !/index\.html?$/i.test(b.path));
  if (!pages.length) throw say(list.length && [...list].some((f) => /\.(tsx|jsx|ts|vue)$/i.test(f.name)) ? '这是还没打包的源代码，要先变成能直接打开的网页。让帮你做它的 AI「给我一个单独的 html 文件」，再传上来' : '里面没有网页文件（.html）');
  const root = pages[0].path.split('/').slice(0, -1).join('/'), cut = (p) => (root && p.startsWith(root + '/') ? p.slice(root.length + 1) : p), here = new Map(all.map((x) => [cut(x.path), x.file]));
  const got = await collect(cut(pages[0].path), async (p) => here.get(p) || null, on);
  if (!got) throw say('里面没有网页文件（.html）');
  return { ...got, title: got.title || list[0].name.replace(/\.[^.]+$/, '').slice(0, 24), source: '' };
}
// A .zip, as every computer makes them (stored or deflated).
async function unzip(file) {
  const b = new DataView(await file.arrayBuffer()), bytes = new Uint8Array(b.buffer), out = [], bad = () => say('这个压缩包打不开，解压以后再传');
  let end = b.byteLength - 22; while (end >= 0 && b.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw bad();
  let at = b.getUint32(end + 16, true), total = 0;
  for (let n = b.getUint16(end + 10, true); n > 0 && out.length < 400; n--) {
    if (at + 46 > b.byteLength || b.getUint32(at, true) !== 0x02014b50) throw bad();
    const how = b.getUint16(at + 10, true), size = b.getUint32(at + 20, true), full = b.getUint32(at + 24, true), nl = b.getUint16(at + 28, true), xl = b.getUint16(at + 30, true), cl = b.getUint16(at + 32, true), start = b.getUint32(at + 42, true);
    const path = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nl)); at += 46 + nl + xl + cl;
    if (path.endsWith('/') || !known(path) || (total += full) > 80e6) continue;
    const from = start + 30 + b.getUint16(start + 26, true) + b.getUint16(start + 28, true), raw = new Blob([bytes.subarray(from, from + size)]);
    if (how !== 0 && how !== 8) throw bad();
    out.push({ path, file: how ? await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : raw });
  }
  return out;
}

/* ---------- to keep it ---------- */
async function smaller(file) { // pictures become webp of at most 2048 pixels
  if (!/^image\/(png|jpeg|bmp|webp|avif)$/.test(file.type) || (file.size < 250000 && file.type !== 'image/bmp')) return file;
  try {
    const img = await createImageBitmap(file), k = Math.min(1, 2048 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const out = await new Promise((r) => c.toBlob(r, 'image/webp', 0.86));
    return out && out.type === 'image/webp' && out.size < file.size ? out : file;
  } catch { return file; }
}
const base64 = async (blob) => { const u = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); }); return u.slice(u.indexOf(',') + 1); };
// The bundle as it is saved: texts as they are, pictures and sounds in the member's own media, small other files as base64.
export async function pack(bundle, upload, on = () => {}) {
  const files = {}; let n = 0;
  for (const [path, f] of bundle.files) {
    if (f.text != null) files[path] = { t: f.text };
    else if (/^(image|audio|video)\//.test(f.file.type)) { const small = await smaller(f.file); files[path] = { m: await upload(small, path.split('/').pop().replace(/\.[^.]+$/, '') + '.' + (small.type.split('/')[1] || 'bin').replace('mpeg', 'mp3')), y: small.type }; }
    else files[path] = { b: await base64(f.file), y: f.file.type };
    on(++n, bundle.files.size);
  }
  const page = { entry: bundle.entry, title: bundle.title, source: bundle.source, files };
  if (JSON.stringify(page).length > 900000) throw say('文字和代码太大了（最多 600 KB）。大的模型文件先别放进去');
  return page;
}
