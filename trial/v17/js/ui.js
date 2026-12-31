// The detail panel: a floating 3D copy of the object on the left, content on the right.
// Right-hand content comes from js/panels/<kind>.js (see handoff/STATUS.md for the contract).
import * as THREE from 'three';
import { OBJECTS, objName, objHint } from './objects.js';
import { T, t } from './i18n.js';
import { renderArticle, postCard } from './article.js';
import { comments } from './comments.js';
import { sharePost } from './guest.js';
import { h as H, toast } from './dom.js';
import { labelOf } from './post-model.js';
import { fmtDate, fmtRange, isOwner, isCloud } from './content.js';
import { postForm } from './post-form.js';
import { placeInfo } from './things.js';

const h = (tag, attrs = {}, ...kids) => { const el = document.createElement(tag); Object.assign(el, attrs); el.append(...kids); return el; };
const panelCache = new Map();
async function loadPanel(kind) {
  if (!panelCache.has(kind)) {
    panelCache.set(kind, import(`./panels/${kind}.js`).catch((e) => { console.warn('panel', kind, e); panelCache.delete(kind); return null; }));
  }
  return panelCache.get(kind);
}

// reload(): re-reads posts/ideas/site into `data` (main.js owns the data).
// words(objectId): for its owner, what saves another name or description, or null
// fix(objectId): for its owner, what lets the AI change how it looks, or null
// who(objectId): the choice who may see it, for its owner, or null · shut(objectId): it is not for whoever looks
export function createPanel({ findHotspot, data, extraCtx, reload, onOpen, onClose, who = () => null, words = () => null, fix = () => null, shut = () => false }) {
  const root = document.getElementById('panel');
  const stage = root.querySelector('.panel-stage');
  const title = root.querySelector('.panel-title');
  const hint = root.querySelector('.panel-hint'), circle = H('div', { class: 'pn-who', hidden: true }); hint.after(circle); const mend = H('button', { type: 'button', class: 'pn-fix', hidden: true, onclick: () => mend.go() }, '✦ ', H('span', {}, '让 AI 改这件')); hint.after(mend);
  const body = root.querySelector('.panel-body');
  root.querySelector('.panel-close').addEventListener('click', () => close());
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) close(); });

  /* ---- left: 3D preview ---- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
  cam.position.set(0, 0.55, 3.2); cam.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight('#fff6e8', '#8a7766', 2.2));
  const key = new THREE.DirectionalLight('#fff1dc', 2.4); key.position.set(2, 3, 3); scene.add(key);
  const pivot = new THREE.Group(); scene.add(pivot);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.07 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.55; scene.add(shadow);
  let spin = 0.4, dragX = null, raf = 0, shownFor = null;

  stage.addEventListener('pointerdown', (e) => { dragX = e.clientX; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => { if (dragX !== null) { pivot.rotation.y += (e.clientX - dragX) * 0.01; dragX = e.clientX; } });
  stage.addEventListener('pointerup', () => (dragX = null));

  function showModel(objectId) {
    if (shownFor === objectId) return;
    shownFor = objectId;
    pivot.clear();
    const src = findHotspot(objectId);
    stage.style.setProperty('--obj', OBJECTS[objectId]?.color || '#f19e4a');
    if (!src) return;
    const copy = src.clone(true);
    copy.visible = true; // it may be put away in the room
    copy.position.set(0, 0, 0);
    copy.rotation.set(0, 0, 0);
    copy.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(copy);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    copy.position.copy(center).negate();
    const holder = new THREE.Group(); holder.add(copy);
    holder.userData.size = size;
    pivot.add(holder);
    fit();
    pivot.rotation.set(0.12, -0.5, 0);
  }

  // Scale the model so it fits the stage whatever its shape (it spins, so use the horizontal diagonal).
  function fit() {
    const holder = pivot.children[0];
    if (!holder) return;
    const size = holder.userData.size;
    const visH = 2 * cam.position.length() * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const visW = visH * cam.aspect;
    const span = Math.hypot(size.x, size.z) || 0.01;
    holder.scale.setScalar(Math.min((visW * 0.78) / span, (visH * 0.62) / Math.max(size.y, 0.01), 3));
  }
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    fit();
  }
  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (dragX === null) pivot.rotation.y += spin * 0.016;
    pivot.position.y = Math.sin(t / 900) * 0.04;
    renderer.render(scene, cam);
  }

  /* ---- right: content ---- */
  let cleanup = null;
  function setBody(node) {
    if (typeof cleanup === 'function') { try { cleanup(); } catch {} }
    cleanup = null;
    body.innerHTML = '';
    body.scrollTop = 0;
    if (node) body.appendChild(node);
  }

  const ctx = () => ({
    posts: data.posts, ideas: data.ideas, site: data.site, things: data.things || [], objects: OBJECTS,
    openPost, openObject, openPlace, close, renderArticle, postCard, fmtDate, fmtRange,
    isOwner, newPost, editPost, reload: async () => { if (reload) await reload(); },
    ...(extraCtx ? extraCtx() : {}),
  });

  /* ---- my own name and description: a tap on them, right where they stand ---- */
  function dress(objectId) {
    const save = words(objectId), o = OBJECTS[objectId], told = objHint(objectId);
    title.textContent = objName(objectId); hint.textContent = told;
    if (!save) return;
    const field = (el, k, was, max, label) => {
      const box = H(k === 'name' ? 'input' : 'textarea', { class: 'pn-input pn-word', maxlength: max, 'aria-label': label, placeholder: label, rows: k === 'hint' && 3 });
      let done = false;
      const end = async (keep) => {
        if (done) return; done = true;
        const now = box.value.trim();
        if (keep && now !== was) { box.disabled = true; try { await save({ [k]: now }); } catch (e) { console.warn('words', e); toast('没存上，再试一次'); done = box.disabled = false; return; } }
        if (box.isConnected) dress(objectId);
      };
      box.value = was;
      box.addEventListener('blur', () => end(true));
      box.addEventListener('keydown', (e) => { if (e.isComposing) return; if (e.key === 'Escape') { e.stopPropagation(); end(false); } else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); end(true); } });
      el.replaceChildren(box); box.focus(); box.setSelectionRange(was.length, was.length);
    };
    const tap = (text, label, go, cls = '') => H('button', { type: 'button', class: 'pn-tap ' + cls, title: label, onclick: go }, text, cls ? null : H('i', { 'aria-hidden': 'true' }, '✎'));
    const raw = (k, seen) => (o.piece || o[k === 'name' ? 'named' : 'told'] ? o[k] : seen) || ''; // as I wrote it, not its translation
    title.replaceChildren(tap(objName(objectId), '改名字', () => field(title, 'name', raw('name', objName(objectId)), 20, '名字')));
    hint.replaceChildren(told ? tap(told, '改介绍', () => field(hint, 'hint', raw('hint', told), 200, '写点介绍')) : tap('＋ 写点介绍', '写点介绍', () => field(hint, 'hint', '', 200, '写点介绍'), 'pn-tap--new'));
  }

  function show(objectId, { reading = false } = {}) {
    const o = OBJECTS[objectId];
    root.hidden = false;
    root.classList.toggle('reading', reading); // phones: the 3D strip gets smaller so a post or a thing has the room
    document.body.classList.add('panel-open');
    root.style.setProperty('--obj', o.color);
    root.classList.toggle('wide', !!o.wide);
    dress(objectId); mend.go = reading ? null : fix(objectId); mend.hidden = !mend.go;
    const choice = reading ? null : who(objectId); circle.hidden = !choice; circle.replaceChildren(choice || '');
    showModel(objectId);
    requestAnimationFrame(() => { resize(); if (!raf) raf = requestAnimationFrame(loop); });
    onOpen && onOpen(objectId);
  }

  // `extra` is merged into the panel's ctx, e.g. { noteId } or { ideaId }.
  async function openObject(objectId, extra = {}) {
    const { push = true, ...more } = extra;
    const o = OBJECTS[objectId];
    if (!o) return;
    show(objectId);
    if (push) setHash(`#/o/${objectId}`);
    const holder = document.createElement('div');
    holder.className = `panel-content kind-${o.kind}`;
    setBody(holder);
    if (shut(objectId)) return void holder.append(H('div', { class: 'empty' }, H('div', { class: 'empty-icon' }, '🌿'), H('p', {}, '这里主人没有开放')));
    const mod = await loadPanel(o.kind);
    if (!mod || typeof mod.render !== 'function') {
      holder.innerHTML = `<div class="empty"><div class="empty-icon">🛠</div><p>${t('panel.wip')}</p></div>`;
      return;
    }
    cleanup = mod.render(holder, { ...ctx(), noteId: null, ideaId: null, ...more, objectId, object: o });
  }

  // A shelf, a drawer, or a thing (things.js): opened inside its house object, layer by layer.
  async function openPlace(placeId, { push = true } = {}) {
    if (OBJECTS[placeId]) return openObject(placeId, { push });
    const info = placeInfo(placeId, data.things || []);
    const rootId = (info && OBJECTS[info.root]) ? info.root : 'books';
    show(rootId, { reading: info?.type === 'thing' });
    if (push) setHash(`#/t/${encodeURIComponent(placeId)}`);
    const holder = document.createElement('div');
    holder.className = 'panel-content kind-things';
    setBody(holder);
    const mod = await loadPanel('things');
    if (mod) cleanup = mod.render(holder, { ...ctx(), objectId: rootId, object: OBJECTS[rootId], placeId });
  }

  const asked = new URLSearchParams(location.search).get('p');
  function openPost(postId, { push = true } = {}) {
    const p = data.posts.find((x) => x.id === postId) || (postId === asked && data.allPosts?.find((x) => x.id === postId)); // a link leads to its post, even if it is a story not earned yet
    if (!p) return openObject('timeline', { push });
    show(p.object, { reading: true });
    if (push) setHash(`#/p/${postId}`);
    setBody(H('div', { class: 'post-page' }, renderArticle(p, ctx()),
      isOwner() && isCloud() ? H('button', { type: 'button', class: 'pn-btn post-share', onclick: () => sharePost(p, labelOf(p)) }, '↗ 分享这条') : null,
      comments(p.id)));
  }

  /* ---- owner: write and edit right inside the panel ---- */
  function showForm(post, defaults, backTo) {
    const objectId = (post && post.object) || defaults.object || 'computer';
    if (root.hidden || !OBJECTS[objectId]?.wide) show(objectId);
    const form = postForm({
      post, defaults, title: post ? '编辑' : T`发到「${OBJECTS[objectId]?.name || ''}」`,
      onCancel: () => backTo(),
      onSaved: async (np) => {
        if (reload) await reload();
        if (np && !np.draft) openPost(np.id); else backTo();
      },
    });
    setBody(h('div', { className: 'panel-edit' }, form));
  }
  function newPost(defaults = {}) {
    const back = OBJECTS[defaults.object] ? () => openObject(defaults.object) : () => close();
    const d = { ...defaults };
    if (d.withEnd) { delete d.withEnd; d.dateEnd = new Date().toISOString().slice(0, 10); }
    showForm(null, d, back);
  }
  function editPost(id) {
    const p = data.posts.find((x) => x.id === id);
    if (p) showForm(p, {}, () => openPost(id));
  }

  function close({ push = true } = {}) {
    if (root.hidden) return;
    setBody(null);
    root.hidden = true;
    document.body.classList.remove('panel-open');
    cancelAnimationFrame(raf); raf = 0;
    shownFor = null;
    if (push) setHash('');
    onClose && onClose();
  }

  function isOpen() { return !root.hidden; }

  function setHash(h) {
    const url = location.pathname + location.search + h;
    if (location.hash !== h) history.pushState(null, '', url);
  }

  function route() {
    const m = location.hash.match(/^#\/(o|p|t)\/(.+)$/);
    if (!m) return close({ push: false });
    const id = decodeURIComponent(m[2]);
    if (m[1] === 'o') openObject(id, { push: false });
    else if (m[1] === 't') openPlace(id, { push: false });
    else openPost(id, { push: false });
  }
  addEventListener('popstate', route);
  new ResizeObserver(() => isOpen() && resize()).observe(stage); // also covers turning the phone

  // Re-render whatever is open (after switching visitor/owner mode or new data).
  function refresh() {
    if (!isOpen()) return;
    const m = location.hash.match(/^#\/(o|p|t)\/(.+)$/);
    if (m) route();
  }

  return { openObject, openPost, openPlace, close, isOpen, route, refresh, newPost };
}
