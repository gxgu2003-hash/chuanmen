// Main page: renderer, camera, light by time of day, hover/click, the little me, cats, thoughts, notes,
// visitor/owner mode, language. Small visitor interactions (petting, waving, watering) live in play.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as content from './content.js';
import { OBJECTS, registerRoom, registerHouse, registerScenes, resetObjects } from './objects.js';
import { buildWorld } from './world.js';
import { buildStudio, STUDIO_ORIGIN } from './studio.js';
import { buildOffice, OFFICE_ORIGIN } from './office.js';
import { ORIGINAL, housePlan } from './house.js';
import { createPanel } from './ui.js';
import { createAvatar } from './avatar.js';
import { createPlay } from './play.js';
import { T, t as tr, applyDom, isEn, setLang, field, autoText, learn } from './i18n.js';
import { objName, objHint } from './objects.js';
import { bakeStatic } from './kit.js';
import { stepMoving } from './motion.js';
import { esc, h } from './dom.js';
import { showNeighbours, plazaNews } from './neighbours.js';
import { localNow, activityAt, act as actOf, cleanDays, ACTIVITIES } from './schedule.js';
import { cleanHabits, habitsNow, placeFor } from './pet-days.js';
import { createPolaroid, showPhoto, showAlbum, pieceOf as photoPiece, giftLine } from './polaroid.js';
import { inHand } from './hands.js';
import { keepGift } from './presents.js';
import { showGive, showUnwrap, cleanGift, buildBox, giftPiece } from './gift.js';
import { modal } from './login.js';
import { createJoined } from './joined.js';
import { turned } from './together.js';
import { MAX_FLOORS } from './floors.js';
import { tapped } from './clicks.js';
import { cutWalls } from './walls.js';
import { mountAccount } from './account.js';
import { mountInbox } from './inbox.js';
import { lookFor, comments } from './comments.js';
import { heart, withLikes } from './likes.js';
import { mountGuest, welcomeGuest, shareScene, readyShare } from './guest.js';
import { createThings3D } from './things-3d.js';
import { placeInfo } from './things.js';
import * as unlock from './unlock.js';
import { createNoteFinder } from './find-note.js';
import { createRoomEditor } from './room-editor.js';
import { createTalkCard } from './idea-talk.js';
import { PETS, COTTAGE } from './pets.js';
import { MAX_LANDS } from './lands.js';
import { readThing, readChanges, readLook, canRead, MAX_THING_PHOTOS } from './from-photos.js';
import { labelOf, textOf } from './post-model.js';
import { createSceneBar } from './scenes.js';
import { createSceneMap } from './scene-map.js';
import { whoCan } from './who.js';
import { isOn } from './features.js';
import { setSources } from './room.js';
import { newsOf, loadSeen, saveSeen, stillNew, DAY } from './news.js';
import { LIB, allOf, storing } from './library.js';
import { createRemake } from './remake.js';
import { showAvatarSetup } from './avatar-setup.js';
import { createDusk, lightAt } from './dusk.js';
import { createPeople } from './people.js';
import { createPace } from './pace.js';
import { mountTidy, spread } from './tidy.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function toast(msg, ms = 2600) {
  const el = $('#toast');
  el.textContent = T(msg); el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), ms);
}

/* ---------------- data + mode ---------------- */
// posts = what this visitor can read; allPosts also has the earlier stories still folded (unlock.js)
const data = { site: {}, posts: [], allPosts: [], lockedPosts: [], ideas: [], notes: [], things: [], room: null };
let play = null; // game layer (play.js), created at boot
let friendly = false; // the database knows who friends are (schema.sql: is_friend)
let people = null; // everybody who is here now (people.js), created at boot
const owner = () => content.isOwner();
const myName = () => (isEn ? data.site.nameEn : data.site.name) || data.site.name || '';
document.getElementById('lang').addEventListener('click', () => setLang(isEn ? 'zh' : 'en'));
const readAll = () => Promise.all([content.loadSite(), content.loadPosts(), content.loadIdeas(), content.loadThings(),
  content.loadRoom().catch((e) => { console.warn('room', e); return data.room; })]);
async function reload(all = null) {
  if (!all && moving) return; // on the way to another room: it is read anyway
  const at = placeId, [s, p, i, th, room] = all || await readAll(); if (at !== placeId) return;
  const { open, locked } = unlock.split(p, s, { owner: owner() });
  Object.assign(data, { site: s, allPosts: p, posts: open, lockedPosts: locked, ideas: i, things: th });
  if (things3d) things3d.update(th);
  avatar.setLook(s.look);
  data.room = room;
  if (!editor.isOpen()) showRoom(room);
  readNews(); placeSparkles();
  learnNames();
}
// Names and titles in the language this reader does not read: once translated, every list, tooltip and button shows them (i18n.js: learn).
function learnNames() {
  const { site, allPosts, things, room } = data;
  learn([site.title, site.bio, ...allPosts.flatMap((p) => [labelOf(p), textOf(p).text.slice(0, 60), ...(p.tags || [])]), ...things.map((t) => t.name), ...Object.values(room?.content || {}).flatMap((c) => [c?.name, c?.title, c?.hint]),
    ...(room?.added || []).map((a) => a?.name), ...scenes.list.map((s) => s.name)]).then((news) => { if (news) sceneBar.paint(); }).catch(() => {});
}
// A visitor earned an earlier story (a return visit, a note they left …): tell them, and show it on the scroll.
function storyEvent(type, text = '') {
  const p = unlock.trigger(type, { posts: data.allPosts, site: data.site, text });
  if (!p) return;
  const { open, locked } = unlock.split(data.allPosts, data.site, { owner: owner() });
  Object.assign(data, { posts: open, lockedPosts: locked });
  setTimeout(() => toast(tr('story.unlocked'), 5000), type === 'visit' ? 2500 : 3800);
}

// Whose house this is, and the way to the others.
$('#whose').textContent = content.isCloud() ? tr('whose', content.ownerName(), content.canBeOwner()) : '';
new ResizeObserver(([e]) => document.documentElement.style.setProperty('--head', Math.ceil(e.target.offsetHeight) + 'px')).observe($('.hud-top')); // css/dusk.css
$('#nav-visit').hidden = !content.isCloud() || content.isGuest();
$('#nav-visit').addEventListener('click', showNeighbours);
plazaNews($('#nav-visit i')); content.iAmHere();
if (content.isGuest()) mountGuest($('#account'), $('#nav-own'));
else if (content.isCloud()) { const menu = mountAccount($('#account')); menu.onPerson(() => dressMe()); if (content.isMember()) { menu.onGuide(openGuide); offerGuide(); } }
async function openGuide() {
  localStorage.setItem('cm-guide', '1');
  const together = spread(), away = !content.canBeOwner(), seen = (s) => { const el = $(s); return el && el.offsetParent ? () => el.click() : null; };
  const can = away ? { calendar: () => panel.openObject('calendar'), note: seen('.for-visitor[data-open="notepad"]'), talk: seen('.hr-text') && (() => $('.hr-text').focus()), eyes: people && !people.seeing() ? seen('.hr-row .hr-btn') : null, photo: seen('.hr-cam'), gift: () => showGive({ name: content.ownerName() }) }
    : { plaza: seen('#nav-visit'), calendar: () => panel.openObject('calendar'), status: openStatus, days: openDays, pet: cats.length ? () => openPet(0) : null, post: () => panel.newPost({}), edit: seen('#scenes .on') || seen('#owner-room'), scene: seen('.sc-add'), privacy: seen('#scenes .on'), share: seen('#owner-share'), inbox: seen('#nav-inbox'), photo: seen('.hr-cam'), album: () => polaroid.album(), dress: () => dressMe() };
  together();
  (await import('./guide.js')).showGuide({ can: owner() || away ? can : {}, away });
}
// Said once on every device, when the house has been looked at for a moment.
function offerGuide() { if (!localStorage.getItem('cm-guide')) setTimeout(() => { if (document.querySelector('.lg') || editor.isOpen() || panel.isOpen()) return; localStorage.setItem('cm-guide', '1'); toast(isOn('book') ? '想知道这里能做什么？点右上角的小书' : '想知道这里能做什么？点右上角你的名字，选「能做什么」', 9000); }, 12000); }
function dressMe(first = false) { showAvatarSetup({ look: data.site.look, first, onSave: (look) => { data.site.look = look; avatar.setLook(look); people?.look(look); } }); }
if (content.isCloud()) { $('#owner-share').hidden = false; $('#owner-share').addEventListener('click', () => { const at = extra ? placeId : currentView; shareScene(at, placeName(at)); }); if (content.canBeOwner()) readyShare(); }
// Somebody who came with an invitation looks around here first; their own house is one tap away.
if (content.needsHouse() && !content.canBeOwner()) { $('#nav-own').hidden = false; $('#nav-own').addEventListener('click', () => { location.href = 'index.html'; }); }
$('#nav-mind').href = document.querySelector('#invite .invite-go').href = content.pageUrl('ideas.html');

/* ---------------- renderer + camera ---------------- */
const host = $('#scene');
const renderer = (() => {
  try { return new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { // say so, instead of a door that never opens
    $('#loading .loading-box').replaceChildren(h('p', {}, '这个浏览器现在画不出 3D 画面。关掉别的标签页，把浏览器重新打开再试；还不行的话换一个浏览器，或者在浏览器设置里打开「硬件加速」。'), h('button', { type: 'button', class: 'pn-btn', onclick: () => location.reload() }, '再试一次'));
    throw e;
  }
})();
// Sharp on phones (their screens are 2–3× dense); capped at 2 so it stays smooth.
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const pace = createPace(renderer, { resize: () => resize() }); // how often it is drawn, and how sharp
host.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 140);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 2.5; controls.maxDistance = 24;
controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.32;
controls.screenSpacePanning = false;

const VIEWS = {
  home:   { target: [1.8, 0.75, 3.2], offset: [7.6, 6.5, 8.5] },
  garden: { target: [1.9, -0.1, 9.2], offset: [4.6, 5.6, 6.4] },
  studio: { target: [STUDIO_ORIGIN.x + 2.3, 0.6, STUDIO_ORIGIN.z + 2.0], offset: [5.4, 7.4, 7.0] },
  office: { target: [OFFICE_ORIGIN.x + 1.0, 0.5, OFFICE_ORIGIN.z + 0.9], offset: [3.4, 4.2, 4.6] },
};
let houseSize = null; // set in showRoom
// Several rooms in one scene: each is looked at from the same side of the scene, whichever room the page belongs to.
const turnBack = (v) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), -near.turn());
function poseOver(id) {
  const t = near.middle(id), k = Math.max(0.75, near.big(id) / 6) * (innerWidth / innerHeight < 0.8 ? 1.75 : 1.2); if (near.stands() && id === near.ground) t.y -= 0.3;
  return { target: t, pos: t.clone().add(turnBack(new THREE.Vector3(...VIEWS.home.offset).multiplyScalar(k))) };
}
function viewPose(name) {
  const v = VIEWS[name], s = houseSize;
  if (s && name === 'home' && near.many() && !floors.below.length) return poseOver(placeId);
  const t = new THREE.Vector3(...v.target);
  let narrow = innerWidth / innerHeight < 0.8 ? 1.45 : 1;
  if (s) {
    const [w0, l0] = housePlan.extent(ORIGINAL), [w, l] = world.room.plan.extent(s);
    if (name === 'home') { // a bigger house is seen from further away, a single room from nearer
      t.x += (w - w0) / 2; t.z += (l - l0) / 2;
      narrow *= Math.max(world.own ? 0.6 : 1, w / w0, l / l0);
    }
    if (name === 'home' && near.stands()) { t.y -= 0.7; narrow *= 1.2; } // upstairs: a little of the house below
    if (name === 'garden') t.z += l - l0;
  }
  if (name === 'studio' && studio) {
    const a = studio.room.size, o = studio.room.plan.original;
    t.x += (a.w - o.w) / 2; t.z += (a.d - o.d) / 2; narrow *= Math.max(1, a.w / o.w, a.d / o.d);
  }
  return { target: t, pos: t.clone().add(new THREE.Vector3(...v.offset).multiplyScalar(narrow)) };
}
const askedView = new URLSearchParams(location.search).get('v');
let currentView = 'home', studio = null; // the studio is built below
{ const p = viewPose('home'); camera.position.copy(p.pos); controls.target.copy(p.target); }

let fly = null;
function flyTo(target, pos, ms = 900, done) {
  if (people?.seeing()) people.leave(false);
  fly = { t0: performance.now(), ms, fromT: controls.target.clone(), fromP: camera.position.clone(), toT: target.clone(), toP: pos.clone(), done };
  controls.enabled = false;
}
function stepFly(now) {
  if (!fly) return;
  const k = ease(clamp((now - fly.t0) / fly.ms, 0, 1));
  controls.target.lerpVectors(fly.fromT, fly.toT, k);
  camera.position.lerpVectors(fly.fromP, fly.toP, k);
  if (k >= 1) { const d = fly.done; fly = null; controls.enabled = true; d && d(); }
}

/* ---------------- lights ---------------- */
const dusk = createDusk(scene, () => new THREE.Vector3(2.2, 0, 3)); // sky, haze, fireflies (dusk.js)
const hemi = new THREE.HemisphereLight('#fff6e6', '#7d6a58', 1.6); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d8', 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 44 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

/* ---------------- world: home + garden, studio, office ---------------- */
// Which house stands here. Never guess: with the wrong house on show, saving the room would mix the two up.
async function surely(load) {
  for (let i = 0; ; i++) {
    try { return await load(); } catch (e) {
      console.warn('house', e);
      if (i === 1) toast('网络不太好，正在再试…', 6000);
      await new Promise((r) => setTimeout(r, Math.min(8000, 800 * 2 ** i)));
    }
  }
}
const scenes = await surely(content.loadScenes), homePlaces = content.placesOf(scenes), parts = homePlaces.filter((p) => p !== 'home');
let house = await surely(content.loadHouse);
let extra = content.sceneId();                                // one of the added scenes, or '' for the house itself
const layouts = new Map(await Promise.all([{ id: '' }, ...scenes.list].map(async (s) => [s.id, s.id === extra ? null : await content.loadRoom(s.id).catch(() => null)])));
const libraryNames = async () => Object.fromEntries((await content.loadLibrary()).items.filter((x) => x.opens).map((x) => [x.id, x.opens])); // what lies in 我的库 keeps its name on the timeline
if (content.isCloud() && content.isOwner()) await libraryNames().then((c) => layouts.set(LIB, { content: c }), () => {});
const loaded = new Map(); // other rooms, asked for once
const loadRoomOf = (id) => { if (!loaded.has(id)) loaded.set(id, content.loadPlace(id).then((p) => p && { ...p, parts: id === 'home' ? parts : [] })); return loaded.get(id); };
/* ---- rooms built out of sight: the cottage's own pieces, for a copy of one elsewhere (room.js: setSources), and any room, to see what is in it (library.js) ---- */
const sources = new Map();
setSources((place) => {
  if (!sources.has(place)) {
    const g = new THREE.Group(); if (place === 'studio') sources.set(place, buildStudio(g).room); else if (place === 'office') sources.set(place, buildOffice(g).room);
    else { const w = buildWorld(g, { posts: [], house: null, yard: true, near: true }); sources.set('home', w.room); sources.set('garden', w.garden); }
  }
  return sources.get(place);
});
async function roomApart(id) { // → what library.js needs of a room, as it is saved now
  const fixed = ['garden', 'studio', 'office'].includes(id), got = await content.loadPlace(fixed ? 'home' : id), g = new THREE.Group(); if (!got) throw new Error('nothing there');
  const w = id === 'studio' ? buildStudio(g) : id === 'office' ? buildOffice(g) : buildWorld(g, { posts: [], house: got.house, yard: true, near: true }); w.setLayout(got.room);
  return { place: id, area: fixed ? id : 'home', room: id === 'garden' ? w.garden : w.room, layout: got.room || {}, house: fixed ? null : got.house };
}
// Before a room is deleted: its furniture, ready for the library, and the floors above it (content.js: deletePlace).
async function storeAll(id) {
  const written = await content.writtenIn(), ops = []; let n = 0;
  for (const p of content.withFloors(scenes, id)) { const at = await roomApart(p), list = allOf(at, (o) => !!written[o]); ops.push(...storing(at, list, { newId: (k) => `${k}-${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 5)}`, mark: true }).map(({ took, ...o }) => o)); }
  const goes = ops.reduce((m, o) => m + (o.was ? written[o.was] || 0 : 0), 0); return { ops, goes };
}
const library = isOn('library') && content.isCloud() ? { load: content.loadLibrary, change: content.changeLibrary, written: content.writtenIn, room: roomApart, here: () => placeId,
  places: () => [...homePlaces, ...scenes.list.filter((s) => !s.off && !s.page).map((s) => s.id)].map((id) => ({ id, name: placeName(id) })) } : null;
const copies = new Map(); // how the rooms of this scene look from the others (joined.js)
/* ---- the room on show, and all that belongs to it. Another room of the same scene takes its place without a new page: enter() below. ---- */
let stage, stand, world, office, placeId, ground, near, areas, rooms, roots, floors, hotspots, spots, things3d, anim, windows, hsById, clickables;
let places, closed; // what this page can show; closed: the house itself is private, its garden or studio is not
const hasScene = (id) => places.includes(id);
const known = () => { registerScenes(extra, [{ id: '', name: tr('scene.home') }, ...scenes.list].map((s) => ({ ...s, room: s.id === extra ? null : layouts.get(s.id) })).concat(content.isOwner() && layouts.get(LIB) ? { id: LIB, lib: true, name: T('我的库'), room: layouts.get(LIB) } : []), homePlaces); registerHouse({ ...house, scenes: places }); };
function buildStage(id) { // the room `id`, whose house was just read
  const stand = new THREE.Group(), extra = id === 'home' ? '' : id, places = extra ? ['home'] : homePlaces, closed = !extra && !places.includes('home');
  scene.add(stand);
  const world = buildWorld(stand, { posts: [], house, yard: places.includes('garden'), closed }), studio = buildStudio(stand), office = buildOffice(stand);
  studio.root.visible = places.includes('studio'); office.root.visible = places.includes('office');
  const ground = content.groundOf(scenes, id), areas = [world, studio, office], all = (k) => areas.flatMap((a) => a[k]); // ground: the room on the grass, when this one is upstairs
  const st = { stand, house, extra, places, closed, world, studio, office, placeId: id, ground, near: createJoined(stand, world, loadRoomOf, ground, copies), areas,
    rooms: [world.room, world.garden, studio.room, office.room], // what 编辑房间 can change
    roots: areas.map((a) => a.root), floors: content.floorsOf(scenes, id), // floors: the ones under this one, and the one on top (floors.js)
    hotspots: all('hotspots'), spots: Object.assign({}, ...areas.map((a) => a.spots)), things3d: createThings3D(Object.assign({}, ...areas.map((a) => a.slots || {}))), anim: all('anim'), windows: all('windows'), hsById: new Map(), clickables: [] };
  for (const h of st.hotspots) {
    if (!st.hsById.has(h.id) || h.group.userData.primary) st.hsById.set(h.id, h.group);
    h.group.traverse((o) => { if (o.isMesh) o.userData.hs = h.id; });
  }
  // merge everything that never moves or gets clicked into a few big meshes (much less work per frame)
  for (const a of areas) bakeStatic(a.root);
  for (const r of st.rooms) r.bake(); // each piece of furniture on its own, so it can still be moved
  for (const h of st.hotspots) bakeStatic(h.group);          // inside each clickable thing too (moving parts are marked noBake)
  for (const w of areas.flatMap((a) => a.walls)) { bakeStatic(w.full); bakeStatic(w.stub); }
  for (const h of st.hotspots) h.group.traverse((o) => { if (o.isMesh) o.userData.hs = h.id; }); // merged meshes need their tag too
  // tiny things do not need to cast shadows (each shadow caster is drawn a second time)
  for (const a of areas) a.root.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    if (o.geometry.boundingSphere.radius * o.getWorldScale(new THREE.Vector3()).x < 0.12) o.castShadow = false;
  });
  // hover/click only needs to test things you can actually interact with
  for (const a of areas) a.root.traverse((o) => { if (o.userData.hotspot || o.userData.play) st.clickables.push(o); });
  for (const r of st.rooms) for (const it of r.items.values()) it.plays = !!it.group.userData.play; // the watering can already does something when clicked
  return st;
}
function takeStage(st) {
  ({ stand, house, extra, places, closed, world, studio, office, placeId, ground, near, areas, rooms, roots, floors, hotspots, spots, things3d, anim, windows, hsById, clickables } = stage = st);
  known(); lightLamps();
}
// Only the house lamps: every point light costs on every pixel. Always the same number of them in one scene: another number makes every material new.
const lampLights = [], NO_LAMP = { off: true, color: '#ffffff', power: 0, pos: new THREE.Vector3() };
function lightLamps(least = 0) {
  while (lampLights.length < Math.max(least, world.lamps.length)) { const p = new THREE.PointLight('#ffffff', 0, 4.5, 2); scene.add(p); lampLights.push(p); }
  lampLights.forEach((p, i) => { const l = world.lamps[i] || NO_LAMP; p.color.set(l.color); p.position.copy(l.pos); p.userData = { power: l.power, lamp: l }; });
}
takeStage(buildStage(extra || 'home'));
const sceneNow = () => content.setOf(scenes, placeId), scenePlan = () => { const g = sceneNow(); return { ids: g.rooms, links: content.setLinks(scenes, g), spots: scenes.spots || {}, around: g.around, parts, room: () => data.room }; };
async function keepLands(all) { await content.saveScenes(all); Object.assign(scenes, all); }
async function layScene() { await near.set(scenePlan()); controls.maxDistance = 24 + (near.many() ? near.land().half * 1.6 : 0); near.place(); placeNew(); }
function pieceOf(o) { for (const r of rooms) { const it = r.pieceOf(o); if (it) return it; } return null; }
const opens = (it) => it.room.objectOf(it); // the object a piece opens, or null
const allPieces = () => rooms.flatMap((r) => [...r.items.values()]);
const allWalls = () => areas.flatMap((a) => a.walls); // walls inside a room come and go
// What opens can be changed in 编辑房间 (room.js: objectOf). For one object: every group on show that opens it, the main one first.
function groupsOf(id) {
  const out = [], pieces = allPieces();
  for (const h of hotspots) {
    if (h.id !== id) continue;
    const it = pieceOf(h.group);
    if (h.group.userData.holder ? !pieces.some((p) => p.hs === id && opens(p) === id) : it ? opens(it) !== id : world.room.isClosed(id)) continue;
    if (h.group === hsById.get(id)) out.unshift(h.group); else out.push(h.group);
  }
  for (const it of pieces) if (!it.hs && opens(it) === id) out.push(it.body);
  return out;
}
const groupOf = (id) => groupsOf(id)[0] || hsById.get(id) || null;
function objectAt(mesh) { // the object a mesh opens, or null
  const it = pieceOf(mesh);
  if (it) return opens(it);
  const id = mesh.userData.hs;
  return id && !world.room.isClosed(id) ? id : null;
}

/* ---------------- the little me ---------------- */
const avatar = createAvatar();
scene.add(avatar.group);

/* ---------------- panel ---------------- */
let returnPose = null;
const panel = createPanel({
  shut: (id) => content.isShut(scenes, id),
  words: (id) => (isOn('words') && owner() && OBJECTS[id] && !/[~:]/.test(id) ? async ({ name, hint }) => { // only what is in this room
    const at = placeId, room = structuredClone((await content.loadRoom()) || {}), piece = OBJECTS[id].piece, key = piece ? id.slice(5) : '@' + id; if (at !== placeId) throw new Error('on the way');
    const now = { ...room.content?.[key], ...(name != null && (name || !piece) ? { [piece ? 'name' : 'title']: name } : {}), ...(hint != null ? { hint } : {}) };
    room.content = { ...room.content, [key]: now };
    await content.saveRoom(room); data.room = room; layouts.set(extra, room); showRoom(room);
  } : null),
  who: (id) => (friendly && owner() && content.isCloud() && ['posts', 'things', 'collection', 'calendar'].includes(OBJECTS[id]?.kind) ? whoCan({ level: () => content.thingLevel(scenes, id),
    set: async (level) => { const all = content.withThingLevel(scenes, id, level); await content.saveScenes(all); Object.assign(scenes, all); }, note: () => '' }) : null),
  findHotspot: groupOf,
  data,
  reload,
  extraCtx: () => ({ startPlacing, lockedPosts: data.lockedPosts }),
  onClose: () => { if (returnPose) { flyTo(returnPose.target, returnPose.pos, 700); returnPose = null; } },
});

function focusAndOpen(id, extra, open = () => panel.openObject(id, extra)) {
  lookedAt(id);
  const g = groupOf(id);
  if (!g || !visibleChain(g) || people?.seeing()) return open(); // put away (编辑房间): its stories still open
  const box = new THREE.Box3().setFromObject(g);
  if (box.isEmpty()) return open();
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length();
  const dir = camera.position.clone().sub(controls.target).normalize();
  const dist = clamp(size * 2.2, 1.6, 5);
  returnPose = returnPose || { target: controls.target.clone(), pos: camera.position.clone() };
  bounce(g);
  flyTo(c, c.clone().add(dir.multiplyScalar(dist)), 650, open);
}

const bounces = [];
function bounce(g) { bounces.push({ g, t0: performance.now(), s: g.scale.clone() }); }
function stepBounces(now) {
  for (let i = bounces.length - 1; i >= 0; i--) {
    const b = bounces[i], k = (now - b.t0) / 450;
    if (k >= 1) { b.g.scale.copy(b.s); bounces.splice(i, 1); continue; }
    const s = 1 + Math.sin(k * Math.PI) * 0.12 * (1 - k);
    b.g.scale.set(b.s.x * s, b.s.y * (1 + (s - 1) * 1.3), b.s.z * s);
  }
}

/* ---------------- hover / click ---------------- */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let pointer = null, hovered = null, downAt = null, needHover = false;
const tip = $('#tip');

function visibleChain(o) { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; }
function pick(clientX, clientY, roots, accept = () => true) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(roots, true);
  return hits.find((h) => visibleChain(h.object) && !h.object.userData.ghost && accept(h)) || null;
}
const giftBox = new THREE.Group(); scene.add(giftBox); // presents at the door, not unwrapped yet
const keepsakes = () => allPieces().filter((it) => (it.photo || it.gift || it.room.canTap(it) || (it.use && isOn('use') && people?.use(it))) && it.room.shown(it)).map((it) => it.group);
let openedPieces = []; // plain furniture I made clickable
function starAt(x, y) { // a tap on the star is a tap on what it stands over
  const on = [newStars, sparkles].filter((g) => isOn('stars') && g.visible && g.children.length); if (!on.length) return null;
  const s = pick(x, y, on)?.object.userData; return !s ? null : s.next ? { kind: 'next', id: s.next, how: '' } : { kind: 'hs', id: s.id };
}
const pickTarget = (x, y) => starAt(x, y) || hoverTarget(pick(x, y, [...clickables, ...openedPieces, ...keepsakes(), giftBox, notesGroup, avatar.group], hoverTarget)); // things only for show let the click through

function highlight(id, on) {
  for (const g of groupsOf(id)) {
    g.traverse((o) => {
      if (!o.isMesh || o.userData.screen || !o.material.emissive) return;
      if (!o.userData.ownMat) { o.material = o.material.clone(); o.userData.ownMat = true; o.userData.em0 = o.material.emissive.getHex(); o.userData.ei0 = o.material.emissiveIntensity; }
      o.material.emissive.setHex(on ? 0xffa64d : o.userData.em0);
      o.material.emissiveIntensity = on ? 0.32 : o.userData.ei0;
    });
  }
}

function hoverTarget(hit) {
  if (!hit) return null;
  const o = hit.object;
  if (o.userData.thing) { // a photo card on a shelf
    const it = pieceOf(o);
    return it && !opens(it) ? null : { kind: 'thing', id: o.userData.thing };
  }
  const kept = pieceOf(o);
  if (kept?.photo) return { kind: 'photo', id: kept.id };
  const id = objectAt(o);
  const taps = kept?.room.canTap(kept) ? kept : null; // it moves when one taps it (motion.js)
  if (id) return { kind: 'hs', id, taps };
  if (taps) return { kind: 'taps', id: kept.id, taps };
  if (kept?.gift) return { kind: 'gift', id: kept.id };
  if (kept?.use && isOn('use')) return { kind: 'use', id: kept.id };
  for (let n = o; n; n = n.parent) {
    if (n.userData.cat !== undefined) return { kind: 'cat', i: n.userData.cat };
    if (n.userData.note) return { kind: 'note', id: n.userData.note };
    if (n.userData.play) return { kind: 'play', id: n.userData.play };
    if (n === avatar.group) return { kind: 'me' };
    if (n === giftBox) return { kind: 'box' };
  }
  return null;
}

// The place next door, when it is what one sees there.
function nextDoor(x, y) {
  if (!near.roots().length && !floors.above) return null;
  const o = pick(x, y, [world.root, studio.root, office.root, ...near.roots()])?.object;
  if (o && floors.above && world.room.pieceOf(o)?.kind === 'stairs') return { kind: 'next', id: floors.above.id, how: '点一下上楼' };
  const id = near.at(o);
  return id && { kind: 'next', id, how: floors.below.includes(id) ? '点一下下楼' : '' };
}
const placeName = (id) => scenes.list.find((s) => s.id === id)?.name || tr('scene.' + id);
// Over to another room of this scene: the camera goes there, and the page of that room opens with the very same picture, so nothing seems to have moved.
const spotOfView = () => ({ target: near.toScene(controls.target), pos: near.toScene(camera.position) });
function goNext(id) {
  if (moving) return;
  const upstairs = floors.above?.id === id, to = upstairs ? controls.target.clone().setY(world.room.plan.bounds(world.room.size).h) : near.middle(id);
  const pose = !upstairs && near.many() && !floors.below.includes(id) && near.big(id) ? poseOver(id) : { target: to, pos: camera.position.clone().add(to).sub(controls.target) };
  if (!editor.isOpen() && canEnter(id)) return enter(id, pose);
  const leave = () => {
    try {
      const st = getComputedStyle($('#sky')); updateWalls(); renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/webp', 0.86);
      sessionStorage.setItem('cm-view', JSON.stringify({ id, at: Date.now(), set: sceneNow().id, ...spotOfView(), lift: upstairs ? world.room.plan.bounds(world.room.size).h : 0, w: innerWidth, h: innerHeight, url, sky: [st.getPropertyValue('--sky-top').trim(), st.getPropertyValue('--sky-bottom').trim()] }));
    } catch (e) { console.warn('view', e); $('#loading').classList.remove('done'); } // too big to keep: the usual door
    location.href = ['studio', 'office', 'garden'].includes(id) ? content.sceneUrl('', id) : content.sceneUrl(id === 'home' ? '' : id);
  };
  flyTo(pose.target, pose.pos, 850, leave);
}
/* ---- another room of this scene, on the same page: the camera goes there, and once it stands still that room takes the place of this one, under the very same picture ---- */
const stages = new Map(); let moving = false;
const roomOfView = (id) => (['studio', 'office', 'garden'].includes(id) ? 'home' : id);
const canEnter = (id) => isOn('together') && roomOfView(id) !== placeId && !(roomOfView(id) === 'home' && !homePlaces.includes('home')) && !scenes.list.find((s) => s.id === id)?.page;
async function enter(id, pose = null, push = true) {
  const to = roomOfView(id), was = content.sceneId(), next = to === 'home' ? '' : to; moving = true; setHover(null); dropSeat(); finder.clear(); returnPose = null;
  if (panel.isOpen()) panel.close({ push: false });
  const flight = pose ? new Promise((done) => flyTo(pose.target, pose.pos, 850, () => { controls.enabled = false; done(); })) : null;
  content.useScene(next); // what is read from here on is read for that room
  let got, all;
  try { [got, all] = await Promise.all([content.loadPlace(to), readAll()]); if (!got) throw new Error('nothing there'); } catch (e) {
    console.warn('enter', e); content.useScene(was); moving = false; controls.enabled = true;
    $('#loading').classList.remove('done'); location.href = to === id ? content.sceneUrl(next) : content.sceneUrl('', id); return;
  }
  await flight;
  frozen = true; // the last picture stays until the other room is ready
  try {
    const seen = spotOfView(), left = people?.toAll();
    loaded.set(placeId, Promise.resolve({ house, room: data.room, parts: placeId === 'home' ? parts : [] })); layouts.set(extra, data.room); loaded.set(to, Promise.resolve({ ...got, parts: to === 'home' ? parts : [] }));
    for (const c of cats) clickables.splice(clickables.indexOf(c.g), 1); cats.length = 0; bounces.length = 0; near.sleep(); scene.remove(stand);
    if (floors.below.length) stages.delete(placeId); else stages.set(placeId, stage); // upstairs is built anew each time: it stands on the others
    house = got.house; resetObjects();
    const old = stages.get(to), same = old && JSON.stringify(old.house) === JSON.stringify(house); if (same) scene.add(old.stand);
    data.room = null; shownRoom = 'null'; houseSize = null; openedPieces = [];
    takeStage(same ? old : buildStage(to)); currentView = 'home';
    if (!same && floors.below.length) await near.standOn(floors.below);
    if (push) history.pushState(null, '', content.sceneUrl(next));
    asEditable(); finder.block(roots); editor.moved();
    await reload(all); world.around0 = data.room?.around; await layScene(); lightLamps(near.lamps());
    controls.target.copy(near.fromScene(seen.target)); camera.position.copy(near.fromScene(seen.pos)); controls.enabled = true; controls.update();
    people?.enter(peopleHere(), left); play.changed(); drawNotes(); showBox(); paintScenes(); tick(true);
  } finally { frozen = false; moving = false; }
  if (id !== to) goView(id); else if (!pose) flyHome();
  refreshNotes();
}
let frozen = false;
addEventListener('popstate', () => { // back and forward lead through the rooms one has seen
  const q = new URLSearchParams(location.search), at = q.get('s') || ''; if (at === content.sceneId()) return;
  if (!moving && !editor.isOpen() && canEnter(at || 'home') && near.has(at || 'home')) enter(at || 'home', near.big(at || 'home') ? poseOver(at || 'home') : null, false); else location.reload();
});
// What the page before was looking at, when it led over here.
const cameFrom = (() => { try { const v = JSON.parse(sessionStorage.getItem('cm-view') || 'null'); sessionStorage.removeItem('cm-view'); return v && Date.now() - v.at < 30000 && (v.id === placeId || (!extra && homePlaces.includes(v.id))) ? v : null; } catch { return null; } })();
function arrive() {
  const p = cameFrom && !cameFrom.lift && near.many() ? { target: near.fromScene(cameFrom.target), pos: near.fromScene(cameFrom.pos) } : near.many() && currentView === 'home' ? viewPose('home') : null;
  if (p) { camera.position.copy(p.pos); controls.target.copy(p.target); controls.update(); }
}
function updateHover() {
  if (!pointer || fly || moving || panel.isOpen() || placing || editor.isOpen()) { setHover(null); return; }
  setHover(pickTarget(pointer.x, pointer.y) || nextDoor(pointer.x, pointer.y));
}
function setHover(t) {
  const key = t ? t.kind + (t.id ?? t.i ?? '') : null;
  if (key === (hovered && hovered.key)) { if (t) placeTip(); return; }
  if (hovered && hovered.kind === 'hs') highlight(hovered.id, false);
  hovered = t ? { ...t, key } : null;
  document.body.classList.toggle('hovering', !!t);
  if (!t) { tip.hidden = true; return; }
  if (t.kind === 'hs') { highlight(t.id, true); tip.innerHTML = '<b></b><span></span>'; tip.querySelector('b').textContent = objName(t.id); tip.querySelector('span').textContent = short(objHint(t.id)) || tr('tip.thing'); }
  if (t.kind === 'cat') { const c = catInfo(t.i); tip.innerHTML = `<b>${esc(T(c.name))}</b><span>${owner() ? T('看看它的日常') : c.personality === 'shy' ? tr('tip.mia') : tr('tip.cat')}</span>`; }
  if (t.kind === 'note') tip.innerHTML = `<b>${objName('notepad')}</b><span>${owner() ? tr('tip.noteOwner') : tr('tip.note')}</span>`;
  if (t.kind === 'play') tip.innerHTML = `<b>${tr('tip.can')}</b><span>${tr('tip.canHint')}</span>`;
  if (t.kind === 'thing') { const i = placeInfo(t.id, data.things); tip.innerHTML = i ? `<b></b><span></span>` : ''; if (i) { tip.querySelector('b').textContent = T(i.name); tip.querySelector('span').textContent = tr('tip.thing'); } }
  if (['photo', 'gift', 'box', 'taps', 'use'].includes(t.kind)) { const it = t.id && pieceById(t.id); tip.innerHTML = '<b></b><span></span>'; tip.querySelector('b').textContent = it ? T(it.name) : T('礼物'); tip.querySelector('span').textContent = T({ photo: '点一下看大图', gift: '看看是谁送的', box: '点一下拆开', taps: '点一下，它会动', use: '点一下使用' }[t.kind]); }
  if (t.kind === 'next') { tip.innerHTML = '<b></b><span></span>'; tip.querySelector('b').textContent = T(placeName(t.id)); tip.querySelector('span').textContent = T(t.how || '点一下走过去'); }
  if (t.kind === 'me') { tip.innerHTML = `<b>${esc(myName())}</b><span>${owner() ? T('看看我的日常') : tr('tip.me')}</span>`; avatar.look(2500); }
  tip.hidden = matchMedia('(hover: none)').matches;
  placeTip();
}
function placeTip() { if (pointer) { tip.style.left = pointer.x + 'px'; tip.style.top = pointer.y + 'px'; } }

renderer.domElement.addEventListener('pointermove', (e) => { pointer = { x: e.clientX, y: e.clientY }; needHover = true; if (placing) movePlacing(e); });
renderer.domElement.addEventListener('pointerleave', () => { pointer = null; setHover(null); });
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) return;
  downAt = null;
  if (editor.isOpen()) return editor.tap(e);
  if (placing) return confirmPlacing(e);
  const t = pickTarget(e.clientX, e.clientY) || nextDoor(e.clientX, e.clientY);
  if (polaroid.isOpen()) return;
  const who = hand && guestAt(e.clientX, e.clientY); if (who) return hand.see(who);
  if (!t || ['hs', 'taps', 'gift', 'use'].includes(t.kind)) { const s = seatAt(e.clientX, e.clientY); if (s) return askSeat(s, t, e); }
  act(t, e);
});
function act(t, e) {
  if (moving) return;
  if (!t) { if (!panel.isOpen() && people?.tap(pick(e.clientX, e.clientY, [world.root]))) tapped('小屋', '点地面走路'); return; }
  if (['hs', 'taps', 'thing', 'next', 'me', 'cat'].includes(t.kind)) tapped('小屋', { next: '走去隔壁或上下楼', me: '点小人', cat: '摸宠物' }[t.kind] || '点开房间里的东西');
  t.taps?.room.tapIt(t.taps);
  if (t.kind === 'next') goNext(t.id);
  if (t.kind === 'photo') openPhoto(t.id);
  if (t.kind === 'gift') { const it = pieceById(t.id); modal(h('h3', {}, it.name), giftLine(it.gift)); }
  if (t.kind === 'box') unwrapNext();
  if (t.kind === 'hs') focusAndOpen(t.id);
  if (t.kind === 'thing') { const i = placeInfo(t.id, data.things); focusAndOpen(i?.root || 'books', null, () => panel.openPlace(t.id)); }
  if (t.kind === 'cat') { if (owner()) openPet(t.i); else reactCat(t.i); }
  if (t.kind === 'note') openNote(t.id);
  if (t.kind === 'play' && t.id === 'water') play.water();
  if (t.kind === 'me') { if (owner()) openDays(); else if (!content.isMember() || preview || content.canBeOwner() || !content.isCloud()) { play.wave(); sayHi(); } else meetOwner(); }
}
function openPhoto(id) { // one that hangs or stands here: everybody who sees it may like it and say something
  const it = pieceById(id); if (!it?.photo) return false; const key = content.savedName('item-' + it.id), box = showPhoto(it.photo, [], it.gift), card = box.querySelector('.lg-card');
  const like = heart('photo|' + key); if (like) { card.classList.add('pl-talk'); card.append(h('div', { class: 'pl-said' }, like, withLikes('photo|' + key, () => comments(key, 'photo')))); }
  return true;
}
// Somebody who is here (not the owner: pickTarget knows them): their id, or ''
function guestAt(x, y) {
  if (!people || panel.isOpen() || closed || moving) return '';
  const hit = pick(x, y, [world.root]), who = people.touched(ray); return who?.u && who.u !== content.live()?.owner && (!hit || who.distance < hit.distance + 0.05) ? who.u : '';
}
/* ---- a chair, a sofa, a bed: sit down, lie down; what the owner made usable: 使用 (use.js); or what it opens (seats.js) ---- */
function seatAt(x, y) {
  if (!people || panel.isOpen() || closed) return null;
  const hit = pick(x, y, [world.root]); if (!hit) return null;
  for (let it = pieceOf(hit.object); it; it = it.parent) { const seat = people.seat(it), use = isOn('use') ? people.use(it) : null, can = (seat || use) && { sit: !!seat, lie: seat?.lie, use, here: seat?.here || use?.here }; if (can) return { it, can, point: hit.point }; } // the pillow on the bed is the bed
  return null;
}
let seatPop = null;
const dropSeat = () => { seatPop?.remove(); seatPop = null; };
addEventListener('pointerdown', (e) => { if (seatPop && !seatPop.contains(e.target)) dropSeat(); }, true);
function askSeat({ it, can, point }, t, e) {
  // Only what is pressed on the menu itself counts: a phone sends the click of the tap that opened it to the nearest button.
  let pressed = false; const b = (label, fn) => h('button', { type: 'button', onclick: (ev) => { if (ev.detail && !pressed) return; dropSeat(); fn(); } }, label);
  dropSeat();
  seatPop = h('div', { class: 'seat-pop', role: 'group', 'aria-label': T(it.name) },
    can.here ? b(can.use?.here ? '不用了' : '起来', () => people.up()) : null, can.use && !can.use.here ? b('使用', () => people.useIt(it, point)) : null, can.sit ? b('坐下', () => people.rest(it, 'sit', point)) : null, can.lie ? b('躺下', () => people.rest(it, 'sleep', point)) : null,
    t && t.kind !== 'use' ? b(t.kind === 'hs' ? T`打开「${objName(t.id)}」` : t.kind === 'gift' ? '看看是谁送的' : '让它动一动', () => act(t, e)) : null);
  seatPop.addEventListener('pointerdown', () => { pressed = true; });
  document.body.append(seatPop); setHover(null);
  const w = seatPop.offsetWidth, tall = seatPop.offsetHeight;
  seatPop.style.left = clamp(e.clientX - w / 2, 8, innerWidth - w - 8) + 'px'; seatPop.style.top = clamp(e.clientY - tall - 14, 8, innerHeight - tall - 8) + 'px';
}

/* ---------------- 拍立得 and presents ---------------- */
const pieceById = (id) => allPieces().find((it) => it.id === id);
const atHome = () => owner() && !editor.isOpen();
async function putUp(piece) { // into the room on show, with the editor open so that it can be moved
  if (!atHome()) return;
  editor.start(data.room, currentView); editor.addOwn(piece);
}
const polaroid = createPolaroid({
  canvas: renderer.domElement, where: () => ({ scene: placeId, place: placeName(extra ? placeId : currentView) }),
  sky: () => { const s = getComputedStyle($('#sky')); return [s.getPropertyValue('--sky-top').trim() || '#a4c5d8', s.getPropertyValue('--sky-bottom').trim() || '#f6e0c2']; },
  draw: () => { const was = sparkles.visible, too = newStars.visible; sparkles.visible = newStars.visible = false; renderer.render(scene, camera); sparkles.visible = was; newStars.visible = too; },
  hang: content.canBeOwner() ? (p) => putUp(photoPiece(p)) : null,
});
const mayShoot = () => content.isMember() && (content.canBeOwner() || !scenes.noPhotos);
let hand = null; // what one makes for others here (house-hand.js)
function meetOwner() {
  if (hand) return hand.see(content.live().owner);
  const name = content.ownerName(), box = modal(h('h3', {}, name), h('div', { class: 'gate-form' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => { box.remove(); play.wave(); sayHi(); } }, '打招呼'), h('button', { type: 'button', class: 'pn-btn', onclick: () => { box.remove(); showGive({ name }); } }, '送礼物')));
}
let presents = [];
const giftPin = h('button', { type: 'button', class: 'gf-pin', hidden: true, onclick: () => unwrapNext() }), pinAt = new THREE.Vector3(); document.body.append(giftPin); // furniture may stand before the box
function stepPin() {
  if (!giftBox.visible) return void (giftPin.hidden = true);
  pinAt.copy(giftBox.position).setY(giftBox.position.y + 0.55).project(camera);
  const x = Math.max(60, Math.min(innerWidth - 60, ((pinAt.x + 1) / 2) * innerWidth)), y = Math.max(130, Math.min(innerHeight - 140, ((1 - pinAt.y) / 2) * innerHeight));
  giftPin.hidden = panel.isOpen() || pinAt.z > 1; giftPin.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
}
async function lookForPresents() {
  if (!content.isCloud() || !content.canBeOwner()) return;
  presents = (await content.myGifts().catch((e) => { console.warn('gifts', e); return []; })).map(cleanGift).filter(Boolean); showBox();
}
function showBox() {
  giftBox.clear(); giftPin.textContent = T`🎁 拆礼物（${presents.length}）`; giftBox.visible = owner() && presents.length > 0; if (!giftBox.visible || !people) return;
  giftBox.add(buildBox(presents.length)); const [x, z] = people.door(), p = world.room.plan.put, a = Math.atan2(p[0] - x, p[2] - z), at = people.floor().around(x + Math.cos(a) * 0.5, z - Math.sin(a) * 0.5, 0.35) || [x, z];
  giftBox.position.set(at[0], people.floor().height(...at), at[1]); giftBox.rotation.y = a;
}
async function took(id) { await content.takeGift(id); presents = presents.filter((g) => g.id !== id); showBox(); }
function unwrapNext() {
  const g = presents[0]; if (!g || !owner()) return;
  const own = async () => { if (g.photo?.src.startsWith('data:')) g.photo.src = await content.uploadMedia(await (await fetch(g.photo.src)).blob(), 'polaroid.jpg'); }; // the giver's picture becomes a file of mine
  showUnwrap(g, {
    ...(isOn('library') && !g.photo ? { keepLabel: '收进我的库' } : {}),
    put: async () => { await own(); await putUp(giftPiece(g)); }, // it leaves the door once the room is saved
    keep: async () => {
      if (isOn('library') || g.photo) { await keepGift(g); presents = presents.filter((x) => x !== g); showBox(); return void toast(g.photo ? '收进相册了' : '收进你的库了', 5000); }
      await own();
      { const layout = structuredClone(data.room || {}), part = currentView === 'home' || extra ? layout : (layout[currentView] ||= {}), [x, y, z] = world.room.plan.put; (part.added ||= []).push({ id: `${currentView === 'home' || extra ? 'add' : currentView + '-add'}-${Date.now().toString(36)}`, kind: 'own', ...giftPiece(g), x, y, z, r: 0, off: true }); await content.saveRoom(layout); data.room = layout; showRoom(layout); }
      await took(g.id); toast('收起来了，想摆的时候在「编辑房间」里拿出来', 5000);
    },
  });
}
function placedPresents(layout) { // saved with a present in it: its box is empty now
  const ids = new Set([layout, layout.garden, layout.studio, layout.office].flatMap((p) => p?.added || []).map((a) => a.gift?.id)); for (const g of presents.filter((x) => ids.has(x.id))) took(g.id).catch((e) => console.warn('gift', e));
}

/* ---------------- wall cutaway ---------------- */
const updateWalls = () => {
  if (people?.seeing()) for (const w of allWalls()) { w.full.visible = true; w.stub.visible = false; } // from inside the walls are all there
  else cutWalls(allWalls(), camera);
  near.cut(camera);
};

/* ---------------- time of day ---------------- */
let preview = null; // { minutes, weekday } while scrubbing the clock
function nowLocal() {
  if (preview) return { minutes: preview.minutes, weekday: preview.weekday, hour: preview.minutes / 60 };
  return localNow(data.site.timezone || 'America/Los_Angeles');
}
function applyTime(h) {
  const l = lightAt(h), night = l.night;
  const sky = $('#sky');
  sky.style.setProperty('--sky-top', '#' + l.top.getHexString());
  sky.style.setProperty('--sky-bottom', '#' + l.low.getHexString());
  hemi.intensity = l.soft; hemi.color.copy(l.above); hemi.groundColor.copy(l.below);
  sun.intensity = l.strong; sun.color.copy(l.sun);
  dusk.set(l, world.around() !== 'grass');
  const ang = ((h - 6) / 12) * Math.PI;
  const t = controls.target;
  const from = night > 0.6 ? new THREE.Vector3(5, 10, -6) : new THREE.Vector3(-Math.cos(ang) * 8, 3 + Math.max(0.25, Math.sin(ang)) * 9, -5);
  sun.position.copy(t).setY(0).add(turnBack(from)); // from the same side for every room of a scene
  sun.target.position.copy(t);
  const lit = night > 0.05 || (editor.isOpen() && !!lampLights[0]?.visible); // by day they are not there at all: even a dark one costs on every pixel. All or none, another number makes every material new
  for (const l of lampLights) l.visible = lit;
  for (const l of lampLights) l.intensity = l.userData.lamp.off ? 0 : l.userData.power * 4.5 * night;
  for (const w of [...windows, ...near.windows()]) { if (w.material.emissive) { w.material.emissive.set('#ffcf86'); w.material.emissiveIntensity = 0.9 * night; } }
  for (const b of world.bulbs) b.material.emissiveIntensity = 1.4 * night;
  document.body.classList.toggle('night', night > 0.5);
}

/* ---------------- where the little me is ---------------- */
let currentAct = actOf('desk');
let days = cleanDays(null), told = null; // days: the whole of it, for the owner; told: all a visitor learns, what holds now
async function readDays() {
  try { if (content.canBeOwner()) days = cleanDays(await content.ownDays()); else told = await content.dayNow(); } catch (e) { console.warn('days', e); }
}
const actNow = (minutes, weekday) => (told ? (told.hidden ? { ...actOf('out', '', true), hidden: true } : actOf(told.act in ACTIVITIES ? told.act : 'desk', String(told.text || '').slice(0, 24), true)) : activityAt(days, minutes, weekday, preview ? 0 : Date.now()));
const doing = () => currentAct.text || tr('act.' + currentAct.id);
// By the clock I am in one room of a scene, the first (the house, when it is among them), and seen there from the others.
function hostHere() { // the copy of that room, or null: it is this one
  const id = isOn('together') && near.many() ? sceneNow().rooms[0] : placeId; return id === ground || id === placeId || !near.has(id) ? null : copies.get(id);
}
function spotAt(n, name) { const s = [n, ...n.more.map((m) => m[1])].map((x) => x.spots?.[name]).find(Boolean); return s && { ...s, pos: n.holder.localToWorld(s.pos.clone()), rotY: (s.rotY || 0) + n.holder.rotation.y }; }
const meInside = () => { const p = avatar.group.position, b = world.room.plan.bounds(world.room.size); return avatar.group.visible && p.x > b.x0 - 0.3 && p.x < b.x1 + 0.3 && p.z > b.z0 - 0.3 && p.z < b.z1 + 0.3; };
function placeMe() {
  const { minutes, weekday } = nowLocal();
  let act = actNow(minutes, weekday);
  const put = act.spot === 'garden' ? 'garden' : act.scene;
  if (put !== 'home' && !hasScene(put)) act = act.own ? { ...act, scene: 'home', spot: null } : actOf('desk'); // not in this house: out, if they said so themselves
  else if (house?.v === 2 && ['kitchen', 'guitar'].includes(act.id) && !groupsOf(act.id).some(visibleChain)) act = act.own ? { ...act, spot: 'desk' } : actOf('desk');
  currentAct = act;
  const away = (extra && act.id === 'sleep' && !house?.me?.bed?.on) || (closed && act.scene === 'home' && act.spot !== 'garden'); // asleep at home, or behind a closed door
  const other = away ? null : hostHere(), spot = away || !act.spot ? null : other ? spotAt(other, act.spot) : spots[act.spot];
  const walks = people?.holds() && !editor.isOpen(); // the owner is here and goes where they like
  if (!walks) avatar.group.visible = !!spot && !editor.isOpen();
  world.guitarMesh.visible = act.id !== 'guitar';
  if (spot && !walks) {
    avatar.group.position.copy(spot.pos);
    avatar.group.rotation.y = spot.rotY || 0;
    if (avatar.pose !== spot.pose) avatar.setPose(spot.pose);
  }
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0'), mm = String(minutes % 60).padStart(2, '0');
  // what the owner is doing in a private place is private too
  $('#status-text').textContent = act.hidden || (!owner() && !homePlaces.includes(sceneOfAct())) ? `${hh}:${mm}` : `${hh}:${mm} · ${tr('status.of', myName(), doing())}`;
}
function sceneOfAct() { return currentAct.scene === 'studio' ? 'studio' : currentAct.scene === 'office' ? 'office' : currentAct.spot === 'garden' ? 'garden' : 'home'; }
const seeMe = () => { const n = hostHere(); if (n) goNext(n.id); else if (extra && !avatar.group.visible && homePlaces.includes('home')) location.href = content.sceneUrl(); else goView(sceneOfAct()); };
const newDays = (d) => { days = cleanDays(d); tick(true); };
const dayCards = () => import('./days-card.js');
async function openStatus() { (await dayCards()).showStatus({ days, doing: currentAct, tonight: () => Date.now() + (1440 - localNow(data.site.timezone || 'America/Los_Angeles').minutes) * 60000, onSave: newDays, go: seeMe, edit: openDays }); }
async function openDays() { (await dayCards()).showDays({ days, onSave: newDays, status: openStatus, dress: () => dressMe() }); }
async function openPet(i) {
  const pet = cats[i].g.userData.pet, name = T(catInfo(i).name);
  (await dayCards()).showPet({ pet: { ...pet, shy: catInfo(i).personality === 'shy', name: pet.name || (data.room?.pets ? '' : data.site.cats?.[i]?.name || '') }, name, touch: () => reactCat(cats.findIndex((c) => c.g.userData.pet.id === pet.id)), save: async (more) => {
    const layout = { ...(data.room || {}), pets: (data.room?.pets || usualPets()).map((p) => (p.id === pet.id ? { ...p, ...more } : p)) };
    await content.saveRoom(layout); data.room = layout; showRoom(layout);
  } });
}
$('#status').addEventListener('click', () => (owner() ? openStatus() : seeMe()));

/* ---------------- thought bubbles: how often is set in the 发布台 (content.js thoughtTimes) ---------------- */
const THOUGHT_STAYS = 10000;
const thoughtGap = () => (content.thoughtTimes(data.site).every || Infinity) * 60000;
const bubble = $('#thought');
let bubbleIdea = null, bubbleUntil = 0, nextBubble = Infinity, // set at boot
  bubbleMode = '';
function bubbleText(text, more) {
  bubble.textContent = text;
  const m = document.createElement('small'); m.className = 'th-talk'; m.textContent = more;
  bubble.append(m);
}
function showThought() {
  if (!avatar.group.visible || !data.ideas.length) return;
  const others = data.ideas.filter((i) => i.id !== bubbleIdea?.id); // not the same one twice in a row
  bubbleIdea = (others.length ? others : data.ideas)[Math.floor(Math.random() * (others.length || data.ideas.length))];
  const t = field(bubbleIdea, 'text').text;
  const short = (s) => (s.length > (isEn ? 40 : 18) ? s.slice(0, isEn ? 40 : 18) + '…' : s);
  bubbleMode = 'peek';
  bubble.classList.remove('open');
  const icon = currentAct.id === 'sleep' ? '💤 ' : '💭 ';
  bubbleText(icon + short(t), tr('thought.open'));
  if (!field(bubbleIdea, 'text').mine) autoText(t).then((o) => { if (o && bubbleMode === 'peek') bubbleText(icon + short(o), tr('thought.open')); });
  bubble.hidden = false;
  bubbleUntil = performance.now() + THOUGHT_STAYS;
  avatar.look(THOUGHT_STAYS);
}
function sayHi() {
  bubbleMode = 'hi';
  bubble.classList.remove('open');
  bubble.innerHTML = currentAct.id === 'sleep' ? tr('hi.sleep') : tr('hi')[Math.floor(Math.random() * 3)];
  bubble.hidden = false;
  bubbleUntil = performance.now() + 2600;
}
bubble.addEventListener('click', () => {
  if (!['peek', 'answer'].includes(bubbleMode) || !bubbleIdea) return;
  bubble.hidden = true;
  openTalk(bubbleIdea);
});
// The whole thought, and the conversation about it.
const talk = createTalkCard({ onClose: () => paintDoor(true) });
const openTalk = (idea) => talk.open(idea);
// The way into my inner world (ideas.html). It is in the top bar for me, and for a visitor once I have answered ten of
// their replies (content.js innerDoor); the first time, a card tells them.
async function paintDoor(invite = false) {
  const door = await content.innerDoor().catch((e) => { console.warn('door', e); return { open: owner() }; });
  $('#nav-mind').hidden = !door.open;
  if (!invite || !door.open || owner() || content.wasInvited() || panel.isOpen() || talk.isOpen() || placing) return;
  content.setInvited();
  $('#invite').hidden = false;
}
$('#invite [data-no]').addEventListener('click', () => { $('#invite').hidden = true; });
// A visitor whose reply I answered: she tells them.
async function tellAnswers() {
  if (owner() || !avatar.group.visible || panel.isOpen() || talk.isOpen()) return;
  const [a] = await content.newAnswers().catch(() => []);
  const idea = a && data.ideas.find((i) => i.id === a.ideaId);
  if (!idea) return paintDoor(true);
  bubbleIdea = idea; bubbleMode = 'answer';
  bubble.classList.remove('open');
  bubbleText('💬 ' + tr('thought.answered'), tr('thought.see'));
  bubble.hidden = false;
  bubbleUntil = performance.now() + 20000;
  nextBubble = Math.max(nextBubble, bubbleUntil + 15000);
}
function stepBubble(now) {
  const busy = panel.isOpen() || talk.isOpen() || editor.isOpen() || !!placing;
  if (now > nextBubble) {
    if (busy) nextBubble = now + 4000; // wait until they are back in the room
    else { nextBubble = now + thoughtGap(); if (bubble.hidden) showThought(); }
  }
  if (bubble.hidden || busy || !avatar.group.visible) { cue.hidden = true; if (busy || !avatar.group.visible) bubble.hidden = true; return; }
  const p = avatar.headPos().project(camera), behind = p.z > 1;
  const x = ((p.x + 1) / 2) * innerWidth, y = ((1 - p.y) / 2) * innerHeight;
  const away = behind || x < 10 || x > innerWidth - 10 || y < 60 || y > innerHeight - 20;
  if (away && bubbleMode !== 'hi') { // she has something to say but is out of sight: point to her, and keep it until they have seen it
    bubbleUntil = now + THOUGHT_STAYS;
    nextBubble = Math.max(nextBubble, bubbleUntil + 15000);
    pointAt(behind ? innerWidth - x : x, behind ? innerHeight * 2 : y); // behind the camera: down and to the mirrored side
  } else cue.hidden = true;
  if (now > bubbleUntil) { bubble.hidden = true; return; }
  bubble.style.visibility = away ? 'hidden' : '';
  bubble.style.left = x + 'px';
  bubble.style.top = y + 'px';
}
// The "!" at the edge of the screen, with its tip towards her. Tapping it takes them there.
const cue = $('#thought-cue');
function pointAt(x, y) {
  const phone = innerWidth <= 760, side = 52, top = phone ? 124 : 96, bottom = innerHeight - (owner() && phone ? 200 : 104);
  const cx = innerWidth / 2, cy = (top + bottom) / 2, dx = x - cx, dy = y - cy;
  const k = Math.min(1, (cx - side) / Math.max(1, Math.abs(dx)), (bottom - top) / 2 / Math.max(1, Math.abs(dy)));
  cue.style.left = cx + dx * k + 'px';
  cue.style.top = cy + dy * k + 'px';
  cue.style.setProperty('--turn', Math.atan2(dy, dx) + 'rad');
  cue.hidden = false;
}
cue.addEventListener('click', () => {
  const name = sceneOfAct(), v = viewPose(name), head = avatar.headPos();
  currentView = name; paintScenes(); finder.clear();
  returnPose = null;
  flyTo(head, head.clone().add(v.pos.sub(v.target).multiplyScalar(0.7)), 1200);
});

/* ---------------- cats ---------------- */
const cats = []; // the pets that are out now (pets.js); the list follows the layout
function syncCats() {
  if (cats.length && cats.length === world.cats.length && cats.every((c, i) => c.g === world.cats[i])) return;
  for (const c of cats) clickables.splice(clickables.indexOf(c.g), 1);
  cats.splice(0, cats.length, ...world.cats.map((g, i) => {
    g.userData.cat = i;
    g.position.set(...world.catSpots[(i * 3) % world.catSpots.length].p);
    return { g, path: [], wait: 2 + i * 3, sit: true, speed: 0.38, puff: 0, lunge: 0, roll: 0, calmAt: 0 };
  }));
  clickables.push(...world.cats);
}
syncCats();
const usualPets = () => (house ? [] : COTTAGE.map((p, i) => ({ ...p, name: data.site.cats?.[i]?.name || '' }))); // until the owner changes the list
const petKind = (p) => (p.kind === 'own' ? p.animal || 'other' : p.kind);
function catInfo(i) {
  const p = cats[i].g.userData.pet, known = !data.room?.pets && data.site.cats?.[i];
  return { kind: petKind(p), name: p.name || known?.name || PETS[petKind(p)]?.name || '小家伙', personality: known?.personality || (p.shy ? 'shy' : 'friendly') };
}
// Places a scared cat runs to (floor level, tucked away)
const HIDES = () => world.hides || [{ p: [0.3, 0, 0.75], sit: true }, { p: [2.05, 0, 2.75], sit: true }, { p: [0.95, 0, 5.15], sit: true }];
function reactCat(i) {
  const c = cats[i], info = catInfo(i);
  const r = play.petCat(c.g, T(info.name), info.personality, info.kind);
  if (r === 'love' || r === 'sniff') { bounce(c.g); c.path = []; c.wait = 4; }
  if (r === 'roll') { c.path = []; c.wait = 5; c.roll = 2.6; }
  if (r === 'hiss' || r === 'swipe') {
    c.puff = 0.6;                                 // fur stands up
    if (r === 'swipe') c.lunge = 0.25;            // quick swat toward you
    const far = HIDES().slice().sort((a, b) => new THREE.Vector3(...b.p).distanceTo(c.g.position) - new THREE.Vector3(...a.p).distanceTo(c.g.position))[0];
    setTimeout(() => { planCat(c, far); c.speed = 1.3; c.wait = 25; c.calmAt = performance.now() + 4000; }, 450);
  }
}
// What it likes to do just now (pet-days.js): mostly that, sometimes a stroll.
function followHabit(c) {
  const habits = cleanHabits(c.g.userData.pet.habits); if (!habits.length || !people || closed || c.calmAt) return false;
  const me = meInside() ? avatar.group.position : null, list = habitsNow(habits, { act: currentAct.id, home: !!me, guests: people.guests(), hour: nowLocal().hour });
  if (!list.length || Math.random() > 0.88) return false;
  const what = list[Math.floor(Math.random() * list.length)].do; if (what === c.habit && !c.path.length && !(what === 'follow' && me && me.distanceTo(c.g.position) > 1.1)) { c.wait = 8 + Math.random() * 12; return true; } // it stays
  const floor = people.floor(), n = cats.indexOf(c), to = placeFor(what, { room: world.room, floor, me, beds: world.catSpots, door: people.door(), from: c.g.position, n }); if (!to) return false;
  const path = floor.way([c.g.position.x, c.g.position.z], [to.p.x, to.p.z]).map(([x, z]) => new THREE.Vector3(x, floor.height(x, z), z));
  const last = path.at(-1) || c.g.position; if (to.p.y < 0.05 && Math.hypot(last.x - to.p.x, last.z - to.p.z) > 0.5) return false; // no way there
  if (Math.hypot(last.x - to.p.x, last.z - to.p.z) > 1.3) return false; // too far to jump
  if (last.distanceTo(to.p) > 0.02) path.push(to.p);
  Object.assign(c, { path, sit: !!to.sit, lie: !!to.lie, face: to.face ?? null, habit: what, wait: 14 + Math.random() * 14 });
  return true;
}
let mood = '';
function newMood() { // something changed at home: they notice, one after the other
  const now = `${currentAct.id} ${avatar.group.visible} ${!!people?.guests()}`; if (now === mood) return;
  mood = now; cats.forEach((c, i) => { if (cleanHabits(c.g.userData.pet.habits).length && !c.calmAt) c.wait = Math.min(c.wait, 1 + i * 0.8); });
}
function planCat(c, forced) {
  Object.assign(c, { habit: '', lie: false, face: null });
  const dest = forced || world.catSpots[Math.floor(Math.random() * world.catSpots.length)];
  const from = c.g.position.clone();
  const to = new THREE.Vector3(...dest.p);
  const aisleX = 1.45;
  const path = [], through = (list) => list.some((p, i) => { const a = i ? list[i - 1] : from; return world.blocked([a.x, a.z], [p.x, p.z]); });
  if (from.y > 0.05) path.push(new THREE.Vector3(from.x + (aisleX - from.x) * 0.35, 0, from.z));
  path.push(new THREE.Vector3(aisleX, 0, from.z), new THREE.Vector3(aisleX, 0, to.z));
  path.push(to.y > 0.05 ? new THREE.Vector3(to.x + (aisleX - to.x) * 0.3, 0, to.z) : to.clone());
  if (to.y > 0.05) path.push(to.clone());
  if (!forced && through(path)) { c.path = []; c.wait = 1; return; } // a wall is in the way: somewhere else, in a moment
  c.path = path; c.sit = !!dest.sit;
}
function stepCats(dt, t) {
  newMood();
  for (const c of cats) {
    const u = c.g.userData;
    // little reactions: puffing up, swatting, rolling over
    if (c.puff > 0) { c.puff -= dt; const k = Math.max(0, c.puff) / 0.6; u.body.scale.set(1 + 0.25 * k, 1 + 0.25 * k, 1 + 0.1 * k); }
    if (c.lunge > 0) { c.lunge -= dt; u.head.position.z = u.headZ + Math.sin((c.lunge / 0.25) * Math.PI) * 0.08; }
    if (c.roll > 0) { c.roll -= dt; u.body.rotation.z += ((c.roll > 0.4 ? 1.5 : 0) - u.body.rotation.z) * Math.min(1, dt * 6); }
    else if (u.body.rotation.z) u.body.rotation.z *= 0.85;
    if (c.calmAt && performance.now() > c.calmAt) { c.speed = 0.38; c.calmAt = 0; }
    u.tail.rotation.y = Math.sin(t * (c.path.length ? 6 : 1.6) + c.g.id) * 0.5;
    if (!c.path.length) {
      c.wait -= dt;
      u.body.position.y = 0; if (!(c.puff > 0)) u.body.scale.y = c.lie ? 0.66 : c.sit ? 0.86 : 1;
      if (c.face != null) c.g.rotation.y += Math.atan2(Math.sin(c.face - c.g.rotation.y), Math.cos(c.face - c.g.rotation.y)) * Math.min(1, dt * 5);
      if (c.habit === 'follow' && c.wait > 1.5 && avatar.group.visible && avatar.group.position.distanceTo(c.g.position) > 1.4) c.wait = 0.5; // it comes along
      if (c.wait < 0 && !followHabit(c)) { planCat(c); c.wait = 6 + Math.random() * 10; }
      continue;
    }
    if (!(c.puff > 0)) u.body.scale.set(1, 1, 1);
    const p = c.path[0];
    const d = p.clone().sub(c.g.position);
    const step = c.speed * dt;
    if (Math.abs(d.y) <= 0.05 && Math.hypot(d.x, d.z) <= Math.max(step, 0.004)) { c.g.position.copy(p); c.path.shift(); continue; }
    if (Math.abs(d.y) > 0.05) c.g.position.y += Math.sign(d.y) * Math.min(Math.abs(d.y), dt * 2.2);
    const flat = new THREE.Vector3(d.x, 0, d.z);
    if (flat.length() > 0.001) {
      c.g.position.addScaledVector(flat.normalize(), Math.min(step, Math.hypot(d.x, d.z)));
      c.g.rotation.y = Math.atan2(flat.x, flat.z);
    }
    u.body.position.y = Math.abs(Math.sin(t * 12)) * 0.015;
  }
}

/* ---------------- stars: over everything that opens (the first seconds of a first visit, or 能点什么), and over what is new, until one has opened it (news.js) ---------------- */
let seenHere = loadSeen(content.worldId()), fresh = new Set();
function readNews() {
  fresh = new Set(); if (!isOn('stars')) return;
  const rooms = [[content.sceneId(), data.room], ...[...layouts].filter(([k]) => k !== LIB && (k || '') !== content.sceneId())].map(([id, r]) => ({ id: id || 'home', content: r?.content }));
  const news = newsOf({ posts: data.posts || [], things: data.things || [], rooms }, (o) => content.savedName(placeInfo(o, data.things)?.root || String(o || '').split('/')[0]));
  fresh = stillNew(news, owner() ? {} : seenHere); // whose house it is sees them all day
}
function lookedAt(id) { // opened: for this person it is no longer new
  if (owner() || !isOn('stars')) return;
  const o = content.savedName(id); if (!fresh.has(o)) return;
  seenHere = { ...seenHere, [o]: Date.now() }; saveSeen(content.worldId(), seenHere); readNews(); placeSparkles();
}
const newTex = (() => { // the same star, larger, and a small "new" above it
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.lineJoin = 'round'; g.fillStyle = '#fff6d6'; g.strokeStyle = '#f19e4a'; g.lineWidth = 5;
  g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 13 : 38, a = (i / 8) * Math.PI * 2; g.lineTo(64 + Math.cos(a) * r, 84 + Math.sin(a) * r); } g.closePath(); g.stroke(); g.fill();
  g.font = '800 34px system-ui, sans-serif'; g.textAlign = 'center'; g.strokeStyle = '#2b2440'; g.lineWidth = 9; g.strokeText('new', 64, 34); g.fillStyle = '#ffcf8f'; g.fillText('new', 64, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const newStars = new THREE.Group(); scene.add(newStars);
function placeNew() {
  const spots = [];
  for (const s of sparkles.children) if (s.visible && fresh.has(content.savedName(s.userData.id))) spots.push([s.position.x, s.userData.y0 + 0.06, s.position.z, { id: s.userData.id, next: '' }]);
  if (near.many()) for (const id of new Set([...fresh].map((o) => (o.includes(':') ? o.split(':')[0] : 'home')))) if (id !== placeId && near.has(id)) { const m = near.middle(id); spots.push([m.x, 2.6, m.z, { id: '', next: id }]); } // in the room next door: one for all of it
  while (newStars.children.length > spots.length) { const s = newStars.children.at(-1); newStars.remove(s); s.material.dispose(); }
  while (newStars.children.length < spots.length) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: newTex, transparent: true, depthTest: false })); s.scale.setScalar(0.42); s.renderOrder = 11; s.userData.ph = Math.random() * 6; newStars.add(s); }
  spots.forEach(([x, y, z, to], i) => { const s = newStars.children[i]; s.position.set(x, y, z); Object.assign(s.userData, to, { y0: y }); });
}
const showStars = () => { if (panel.isOpen() || editor.isOpen()) return; placeSparkles(); sparkUntil = performance.now() + 10000; };
setInterval(() => { if (fresh.size && !document.hidden) { readNews(); placeNew(); } }, 600000); // a day is over at some time
const sparkTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); g.fillStyle = '#fff6d6'; g.strokeStyle = '#f19e4a'; g.lineWidth = 2;
  g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 5 : 14, a = (i / 8) * Math.PI * 2; g.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const sparkles = new THREE.Group(); scene.add(sparkles);
function addSparkle(id) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, transparent: true, depthTest: false }));
  s.scale.setScalar(0.16); s.userData = { y0: 0, ph: Math.random() * 6, id }; s.renderOrder = 10;
  sparkles.add(s);
}
function placeSparkles() {
  const ids = new Set([...hsById.keys()].filter((id) => OBJECTS[id]));
  for (const it of allPieces()) { const id = opens(it); if (id) ids.add(id); }
  for (const id of ids) if (!sparkles.children.some((s) => s.userData.id === id)) addSparkle(id);
  for (const s of sparkles.children) {
    const g = groupsOf(s.userData.id).find(visibleChain), box = new THREE.Box3();
    if (g) box.setFromObject(g);
    s.visible = !!g && !box.isEmpty();
    if (s.visible) s.position.set((box.min.x + box.max.x) / 2, s.userData.y0 = box.max.y + 0.16, (box.min.z + box.max.z) / 2);
  }
  placeNew();
}
let sparkUntil = 0; // set at boot: only on a first visit
function stepSparkles(now) {
  const free = !panel.isOpen() && !editor.isOpen() && !placing, on = now < sparkUntil && free;
  newStars.visible = free && newStars.children.length > 0;
  if (newStars.visible) for (const s of newStars.children) s.position.y = s.userData.y0 + Math.sin(now / 520 + s.userData.ph) * 0.03;
  sparkles.visible = on;
  if (!on) return;
  const fade = clamp((sparkUntil - now) / 1500, 0, 1);
  for (const s of sparkles.children) {
    s.position.y = s.userData.y0 + Math.sin(now / 400 + s.userData.ph) * 0.04;
    s.material.opacity = fade * (0.7 + 0.3 * Math.sin(now / 250 + s.userData.ph));
  }
}

/* ---------------- visitor notes ---------------- */
const notesGroup = new THREE.Group(); scene.add(notesGroup);
function noteMesh(n, ghost = false) {
  const small = owner() && !n.found && !n.mine;
  const size = small ? 0.1 : 0.2;
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = n.color || '#ffe27a'; g.fillRect(0, 0, 96, 96);
  g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, 80, 96, 16);
  if (!small && n.text) {
    g.fillStyle = '#3a3330'; g.font = '13px sans-serif';
    let line = '', y = 20;
    for (const ch of [...n.text]) { if (g.measureText(line + ch).width > 82) { g.fillText(line, 7, y); line = ch; y += 16; if (y > 76) break; } else line += ch; }
    if (y <= 76) g.fillText(line, 7, y);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide, transparent: ghost, opacity: ghost ? 0.7 : 1 }));
  const tape = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.45, size * 0.14), new THREE.MeshStandardMaterial({ color: '#f3efe6', transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  tape.position.set(0, size / 2, 0.001); m.add(tape);
  const holder = new THREE.Group(); holder.add(m);
  m.position.z = 0.006;
  if (ghost) holder.traverse((o) => (o.userData.ghost = true));
  return holder;
}
function orientNote(obj, pos, normal) {
  obj.position.copy(pos);
  obj.lookAt(pos.clone().add(normal.clone().normalize()));
  obj.rotateZ((((pos.x * 13 + pos.z * 7) % 1) - 0.5) * 0.25);
}
let drawnNotes = '';
const notesHere = () => data.notes.filter((n) => (extra ? n.scene === extra : !n.scene || ['home', 'garden', 'studio', 'office'].includes(n.scene)));
const notesKey = () => JSON.stringify([owner(), data.notes]);
function drawNotes() {
  drawnNotes = notesKey();
  notesGroup.clear();
  for (const n of notesHere()) {
    if (!n.pos || !n.normal) continue;
    const m = noteMesh(n);
    m.userData.note = n.id;
    orientNote(m, new THREE.Vector3(...n.pos), new THREE.Vector3(...n.normal));
    notesGroup.add(m);
  }
  paintOwnerBar();
}
const short = (s) => (s.length > 40 ? s.slice(0, 40) + '…' : s);
function openNote(id) { finder.clear(); panel.openObject('notepad', { noteId: id }); }
const finder = createNoteFinder({
  el: $('#note-pin'), camera, flyTo, updateWalls, open: openNote,
  getNotes: notesHere, blockers: roots,
});

/* ---------------- 编辑房间 (room-editor.js) ---------------- */
let shownRoom = 'null';
// Put the furniture where the layout says; everything tied to it (me, cats, lamps, sparkles) follows.
function showRoom(layout) {
  const key = JSON.stringify(layout ?? null);
  if (key === shownRoom) return;
  shownRoom = key; people?.changed();
  setHover(null);
  registerRoom(layout);
  for (const a of areas) a.setLayout(layout);
  near.place();
  syncCats();
  if (houseSize !== world.room.size) {
    const start = !houseSize && !play; // still opening the page: start from the right place
    houseSize = world.room.size;
    if (start) { const p = viewPose(currentView); camera.position.copy(p.pos); controls.target.copy(p.target); }
  }
  openedPieces = allPieces().filter((it) => !it.hs && opens(it)).map((it) => it.body);
  lightLamps();
  placeSparkles();
  if (editor.isOpen()) showPets(); else settle();
}
function settle() { // nobody is left sitting in the air
  cats.forEach((c, i) => { c.g.position.set(...world.catSpots[(i * 3) % world.catSpots.length].p); c.path = []; c.wait = 2 + i * 3; });
  tick(true);
}
let petsOut = true;
const showPets = (on = petsOut) => { petsOut = on; for (const c of cats) c.g.visible = on; };
const hideForEditing = (on) => { showPets(!on); notesGroup.visible = world.beam.visible = !on; controls.minDistance = on ? 1.4 : 2.5; };
const stay = (p, n) => () => ({ pos: p.clone(), normal: n.clone() });
const inScene = (id, title, name, room, more) => ({ id, title, name, room, roots, noteAnchor: (p, n) => room.noteAnchor(p, n) || stay(p, n), ...more });
// The rooms from above (scene-map.js): which of them stand together. What always stands at the house is on it too.
const flyHome = () => { if (near.many()) { const p = poseOver(ground); flyTo(p.target, p.pos, 700); } };
function sceneMap() {
  return createSceneMap({ scenes, here: ground, load: loadRoomOf, parts, home: () => data.room, name: placeName, size: () => (ground === placeId ? world.room.size : null),
    save: async (all) => { await content.saveScenes(all); Object.assign(scenes, all); paintScenes(); const was = spotOfView(); await layScene(); controls.target.copy(near.fromScene(was.target)); camera.position.copy(near.fromScene(was.pos)); controls.update(); flyHome(); tick(true); people?.enter(peopleHere()); } });
}
// 编辑房间 edits the scene on show
const editable = {};
let remakeBar = null;
function asEditable() { remakeBar = content.isCloud() ? createRemake({ here: extra, scenes, ready: () => !editor.dirty() }) : null; Object.assign(editable, {
  home: inScene('home', '编辑房间', '房间', world.room, { noteAnchor: world.noteAnchor }),
  garden: inScene('garden', '编辑菜园', '菜园', world.garden),
  studio: inScene('studio', '编辑工作室', '工作室', studio.room),
  office: inScene('office', '编辑公司', '公司', office.room),
}); }
asEditable();
const editor = createRoomEditor({
  scenes: editable, scene, camera, controls, host, canvas: renderer.domElement, flyTo, toast,
  preview: showRoom,
  save: async ({ lib, ...layout }) => {
    const more = await content.saveRoom(lib ? { ...layout, lib } : layout); data.room = layout;
    if (more?.rooms) { // other rooms gave something away as well
      if (scenes.only || Object.keys(more.only).length) scenes.only = more.only;
      for (const [k, room] of Object.entries(more.rooms)) if (k !== extra) { layouts.set(k, room); loaded.delete(k || 'home'); }
      layouts.set(LIB, { content: await libraryNames() }); layouts.set(extra, layout); resetObjects(); known(); registerRoom(layout); await layScene();
    } layouts.set(extra, layout); placedPresents(layout);
    if (near.many() && layout?.around && layout.around !== world.around0) { const all = content.withSet(scenes, sceneNow().id, { around: layout.around }); await content.saveScenes(all); Object.assign(scenes, all); await layScene(); } // one land for the whole scene
  },
  album: content.isMember() ? (pick) => showAlbum({ pick }) : null,
  getNotes: notesHere, moveNote: content.moveNote, showPets, usualPets,
  photo: content.isCloud() ? { look: readLook, make: readThing, adjust: readChanges, house: () => house, ready: canRead, max: MAX_THING_PHOTOS } : null,
  lands: content.isCloud() ? { // 自己的周围: belongs to the whole house, so it is saved at once
    gone: () => (scenes.lands || []).filter((l) => l.off), full: () => (scenes.lands || []).filter((l) => !l.off).length >= MAX_LANDS,
    add: (land) => keepLands(content.withLand(scenes, land)), remove: (id) => keepLands(content.changeLand(scenes, id, true)), back: (id) => keepLands(content.changeLand(scenes, id, false)),
  } : null,
  map: isOn('map') ? sceneMap : null, drawLofts: isOn('loft'), design: isOn('design'), library,
  joins: isOn('map') ? null : {
    all: () => [...(homePlaces.includes('home') || content.isOwner() ? ['home'] : []), ...scenes.list.filter((s) => !s.off && !s.page).map((s) => s.id)].filter((id) => id !== placeId && !floors.below.includes(id) && floors.above?.id !== id).map((id) => ({ id, name: placeName(id) })),
    now: () => near.links().filter((l) => l.base === placeId),
    free: () => (placeId !== 'home' || house ? ['north', 'west', 'east', 'south'] : ['west', 'east', 'south']).filter((s) => placeId !== 'home' || !((s === 'south' && hasScene('garden')) || (s === 'east' && hasScene('studio')) || (s === 'west' && hasScene('office')))),
    set: async (id, next) => { const all = content.joinPlaces(scenes, placeId, id, next); await content.saveScenes(all); Object.assign(scenes, all); await layScene(); tick(true); },
  },
  floors: content.isCloud() ? {
    above: () => floors.above, below: () => floors.below, name: placeName,
    full: () => (floors.below.length + 1 >= MAX_FLOORS ? '最多三层' : content.sceneCount(scenes) >= content.maxRooms() ? '房间已经满了，先删掉一个不要的' : ''),
    go: (id) => { $('#loading').classList.remove('done'); location.href = content.sceneUrl(id === 'home' ? '' : id); },
    add: async () => {
      const all = await content.loadScenes(), id = 's' + Date.now().toString(36), { upstairs } = await import('./starter.js');
      await content.saveOther(id, upstairs(world.room.size, house?.look));
      const list = [...all.list, { id, name: ['二楼', '三楼'][floors.below.length], on: placeId }];
      await content.saveScenes({ ...all, list });
      return id;
    },
  } : null,
  remake: content.isCloud() ? (area) => remakeBar(area) : null,
  onOpen: (id) => { setHover(null); goView(id); hideForEditing(true); tick(true); },
  onClose: (id) => { hideForEditing(false); settle(); goView(id); refreshNotes(); },
});
placeSparkles();
if (hasScene(askedView) || closed) { // a link to the garden …
  currentView = hasScene(askedView) ? askedView : places[0];
  const p = viewPose(currentView); camera.position.copy(p.pos); controls.target.copy(p.target);
}
$('#owner-room').addEventListener('click', () => { if (owner() && !moving) editor.start(data.room, currentView); });

let placing = null, ghost = null;
function startPlacing(draft) {
  panel.close();
  placing = draft;
  ghost = noteMesh({ ...draft, mine: true, found: true }, true);
  ghost.visible = false; scene.add(ghost);
  document.body.classList.add('placing');
  toast(tr('note.place'), 6000);
}
function surfaceAt(clientX, clientY) {
  const hit = pick(clientX, clientY, [world.root, studio.root, office.root]);
  if (!hit || !hit.face) return null;
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  if (n.dot(ray.ray.direction) > 0) n.negate();
  return { pos: hit.point.clone().addScaledVector(n, 0.004), normal: n };
}
function movePlacing(e) {
  const s = surfaceAt(e.clientX, e.clientY);
  ghost.visible = !!s;
  if (s) orientNote(ghost, s.pos, s.normal);
}
async function confirmPlacing(e) {
  const s = surfaceAt(e.clientX, e.clientY);
  if (!s) return;
  const draft = placing;
  stopPlacing();
  const scn = extra || (s.pos.x > STUDIO_ORIGIN.x - 1 ? 'studio' : s.pos.x < OFFICE_ORIGIN.x + 4 ? 'office' : hasScene('garden') && s.pos.z > world.room.plan.extent(world.room.size)[1] + 0.2 ? 'garden' : 'home');
  try {
    await content.submitNote({ ...draft, pos: s.pos.toArray().map((v) => +v.toFixed(3)), normal: s.normal.toArray().map((v) => +v.toFixed(3)), scene: scn });
  } catch (err) { console.warn(err); startPlacing(draft); toast(tr('note.fail'), 6000); return; } // keep what they wrote
  await refreshNotes();
  toast(tr('note.done'), 3500);
  storyEvent('story', draft.text);
}
function stopPlacing() {
  placing = null;
  if (ghost) { scene.remove(ghost); ghost = null; }
  document.body.classList.remove('placing');
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && placing) { stopPlacing(); toast(tr('cancelled')); } });
async function refreshNotes() {
  try { data.notes = await content.loadNotes(); } catch (e) { console.warn(e); data.notes = []; }
  if (notesKey() !== drawnNotes) drawNotes();
  paintDoor();
  finder.sync();
}
// A note can be deleted from another page or another phone while the room stays open here:
// look again when the room comes back into view, and once a minute, so a deleted note also leaves the wall.
let notesAt = 0;
function checkNotes(gap) {
  if (document.hidden || placing || editor.isOpen() || performance.now() - notesAt < gap) return;
  notesAt = performance.now();
  refreshNotes().then(tellAnswers);
}
document.addEventListener('visibilitychange', () => checkNotes(1500));
addEventListener('focus', () => checkNotes(1500));
addEventListener('pageshow', () => checkNotes(1500));
setInterval(() => checkNotes(55000), 60000);

/* ---------------- visitor / owner mode ---------------- */
function paintMode() {
  const on = owner();
  const modeBox = document.querySelector('.mode');
  // Only I ever see the 访客/我 switch: when logged in (live site) or on my own computer (local preview).
  // Visitors get no owner button, no login prompt, nothing to click. I log in from the 发布台 page.
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (modeBox) modeBox.hidden = !(content.isCloud() ? content.canBeOwner() : local);
  document.body.classList.toggle('owner', on);
  paintScenes();
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', (b.dataset.mode === 'owner') === on));
  giftBox.visible = on && presents.length > 0;
  paintOwnerBar();
}
function paintOwnerBar() {
  if (!owner()) return;
  const n = content.noteCounts(), b = content.bookingCounts(), p = content.loadPlay();
  $('#ob-notes').textContent = n.unfound + n.unread;
  $('#ob-book').textContent = b.pending;
  $('#ob-waves').textContent = p.waves;
}
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', async () => {
  const want = b.dataset.mode === 'owner';
  if (want === owner()) return;
  if (want && !content.canBeOwner()) return; // only reachable by me; logging in happens on the 发布台 page
  if (want && !content.isCloud() && !confirm(T('进入主人模式？（本地模式：只在这台电脑的这个浏览器里有效）'))) return;
  content.setOwner(want);
  if (visiting || scenes.hidden.length || scenes.only || scenes.list.length) return location.reload(); // what can be seen is different
  finder.clear();
  paintMode();
  await reload();
  await refreshNotes();
  panel.refresh();
  toast(want ? '主人模式：点任何东西都能直接写 ✎' : '现在是访客看到的样子');
}));
const visiting = !owner(); // how this page was opened
$('#owner-waves').addEventListener('click', () => $('#nav-inbox').click()); // who it was stands in the messages
$('#owner-new').addEventListener('click', () => panel.newPost({}));
$('#owner-notes').addEventListener('click', () => { // fly to the next note
  const todo = (n) => !n.found || !n.read, away = notesHere().some(todo) ? null : data.notes.find((n) => todo(n) && !notesHere().includes(n));
  if (away && (scenes.list.some((s) => s.id === away.scene && !s.off) || (extra && !scenes.list.some((s) => s.id === away.scene)))) { // the next one is in another scene
    sessionStorage.setItem('cm-find', '1');
    location.href = content.sceneUrl(scenes.list.some((s) => s.id === away.scene) ? away.scene : '');
    return;
  }
  if (away) return openNote(away.id); // in a scene that is put away
  const n = finder.next();
  if (!n) { toast('房间里还没有便签'); return; }
  if (n.found && n.read) toast('所有便签都找到了，带你再看一遍');
  returnPose = null;
  currentView = extra || !n.scene || !hasScene(n.scene) || n.scene === 'home' ? (!extra && hasScene('garden') && n.pos[2] > 6.6 ? 'garden' : 'home') : n.scene;
  paintScenes();
});

/* ---------------- scenes ---------------- */
const sceneBar = createSceneBar($('#scenes'), { scenes, go: (id) => goView(id), map: isOn('map') ? sceneMap : null, edit: () => { if (owner() && !moving) editor.start(data.room, currentView); }, near: (id) => { if (!near.has(id) && !floors.below.includes(id) && floors.above?.id !== id) return false; goNext(id); return true; },
  store: library ? storeAll : null,
  moved: async (all) => { await content.saveScenes(all); Object.assign(scenes, all); await layScene(); flyHome(); tick(true); people?.enter(peopleHere()); } });
const paintScenes = () => {
  sceneBar.paint(currentView, owner());
  $('#owner-room').textContent = T(editable[currentView].title);
  $('#owner-room').hidden = sceneBar.canSet(); // it is in the settings of the room then
};
function goView(name) {
  if (!VIEWS[name] || !hasScene(name)) return;
  currentView = name;
  paintScenes();
  finder.clear();
  const p = viewPose(name);
  returnPose = null;
  flyTo(p.target, p.pos, 1100);
}
document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
  const id = b.dataset.open;
  const scn = OBJECTS[id]?.scene;
  if (scn && scn !== 'home' && VIEWS[scn] && currentView !== scn) { goView(scn); setTimeout(() => focusAndOpen(id), 1150); }
  else focusAndOpen(id);
}));

/* ---------------- clock preview ---------------- */
const pop = $('#clock-pop'), range = $('#clock-range'), out = $('#clock-out'), wk = $('#clock-weekend');
const showClock = () => { const m = +range.value; out.textContent = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
$('#clock-btn').addEventListener('click', () => {
  pop.hidden = !pop.hidden;
  if (!pop.hidden) { const n = nowLocal(); range.value = n.minutes; wk.checked = n.weekday === 0 || n.weekday === 6; showClock(); }
});
range.addEventListener('input', () => { preview = { minutes: +range.value, weekday: wk.checked ? 6 : 3 }; showClock(); tick(true); });
wk.addEventListener('change', () => { preview = { minutes: +range.value, weekday: wk.checked ? 6 : 3 }; tick(true); });
$('#clock-live').addEventListener('click', () => { preview = null; pop.hidden = true; tick(true); });

/* ---------------- loop ---------------- */
// Keep the picture's proportions right whenever the screen changes size — including turning a phone.
// Phones report the new size a moment after rotating, so we watch the element itself and check again shortly after.
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.render(scene, camera); // redraw now, even while a panel is open (the old frame would look stretched)
}
new ResizeObserver(resize).observe(host);
addEventListener('orientationchange', () => { setTimeout(resize, 150); setTimeout(resize, 500); });
visualViewport?.addEventListener('resize', resize);
resize();

let lastTick = 0;
function tick(force) {
  const now = performance.now();
  if (!force && now - lastTick < 20000) return;
  lastTick = now;
  applyTime(editor.isOpen() ? 11 : nowLocal().hour); // daylight while editing
  placeMe();
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (!pace.due(now, !!fly || moving || !!placing || !!people?.moving())) return;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = now / 1000;
  // A panel covers the room: keep the last picture instead of drawing the room again every frame.
  if (panel.isOpen() && !fly) { play.step(dt); return; }
  stepFly(now);
  if (frozen) return;
  if (!fly && !moving && !people?.seeing()) controls.update();
  dusk.step(t, camera);
  stepBounces(now);
  for (const f of anim) f(t);
  stepMoving(dt);
  stepCats(dt, t);
  stepSparkles(now);
  play.step(dt);
  if (!editor.isOpen()) people?.step(dt, t, now);
  updateWalls();
  tick(false);
  if (avatar.group.visible) avatar.update(t, camera);
  stepBubble(now); stepPin();
  finder.step();
  editor.step();
  if (needHover) { needHover = false; updateHover(); }
  renderer.render(scene, camera);
}

// Debug handle for the browser console: __xw.screenOf('computer') → where to click.
window.__xw = {
  hit: pickTarget,
  screenOf: (id) => {
    const g = groupOf(id); if (!g) return null;
    const c = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()).project(camera);
    const r = renderer.domElement.getBoundingClientRect();
    return [Math.round(r.left + ((c.x + 1) / 2) * r.width), Math.round(r.top + ((1 - c.y) / 2) * r.height)];
  },
  ids: () => [...hsById.keys()],
  scene, camera, controls, editor, panel, get near() { return near; }, get room() { return world.room; }, get rooms() { return { home: world.room, garden: world.garden, studio: studio.room, office: office.room }; }, get moving() { return moving; }, think: showThought,
  info: () => {
    let meshes = 0, casters = 0, sprites = 0; const byArea = {};
    scene.traverseVisible((o) => { if (o.isMesh) { meshes++; if (o.castShadow) casters++; } if (o.isSprite) sprites++; });
    for (const [k, a] of Object.entries({ world, studio, office })) { let n = 0; a.root.traverseVisible((o) => { if (o.isMesh) n++; }); byArea[k] = n; }
    let av = 0; avatar.group.traverseVisible((o) => { if (o.isMesh) av++; });
    return { calls: renderer.info.render.calls, meshes, casters, sprites, byArea, avatar: av };
  },
  go: goView, presents: () => [presents.length, giftBox.visible, giftBox.position.toArray()], unwrap: unwrapNext,
  pet: (i) => reactCat(i), pets: () => cats.map((c, i) => ({ ...catInfo(i), at: c.g.position.toArray(), habit: c.habit || '', way: c.path.map((p) => p.toArray()) })),
  peek: (id, k = 1.4) => { const g = hsById.get(id); if (!g) return; const c = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()); flyTo(c, c.clone().add(new THREE.Vector3(k, 0.4, 0.5)), 300); },
  closeUp: (k = 1.6) => { const c = avatar.headPos(); flyTo(c.clone().setY(c.y - 0.35), c.clone().add(camera.position.clone().sub(controls.target).normalize().multiplyScalar(k)), 600); avatar.look(6000); },
};

/* ---------------- who is together (people.js, live.js) ---------------- */
// Everybody in one scene sees everybody, whichever of its rooms they are in. They meet on the channel of one of its rooms, always the same: the first that is open to all, else the
// first for friends. Places are told the way they are seen from that room. Nobody learns where one is in a private room. Until that is published: a channel for every room.
function peopleHere() {
  const level = (id) => (id === 'home' && !homePlaces.includes('home') ? 'me' : content.levelOf(scenes, id)), mine = { world, room: placeId, garden: hasScene('garden') && !closed && !scenes.hidden.includes('garden') }, me = closed ? 'me' : level(placeId);
  const all = isOn('together') ? [...sceneNow().rooms] : []; if (all.length && !all.includes(placeId)) all.push(placeId);
  const meet = all.length > 1 ? all.find((id) => level(id) === 'all') || all.find((id) => level(id) === 'friends') : null;
  if (!all.length || !meet) return { ...mine, place: placeId, shut: me === 'me', secret: false, cap: content.guestsIn(scenes, placeId) };
  const c = near.spots()[meet], m = near.turn(); // the room where they meet, as it stands in the scene
  const away = (id) => content.floorsOf(scenes, id).below.length;
  return { ...mine, place: meet, shut: false, secret: me === 'me', cap: Math.max(...all.map((id) => content.guestsIn(scenes, id))),
    knows: (id) => id === placeId || near.has(id) || floors.below.includes(id) || floors.above?.id === id, sees: (id) => id === placeId || (!floors.below.includes(id) && !away(id)), // nobody floats up there, and nobody is seen through the floor
    out: ([x, z, y = 0]) => { const [a, b, d] = near.toScene({ x, y, z }), p = turned([a - c.x, d - c.z], -c.r); return [p[0], p[1], b]; }, in: ([x, z, y = 0]) => { const p = turned([x, z], c.r), v = near.fromScene([p[0] + c.x, y, p[1] + c.z]); return [v.x, v.z, v.y]; }, turn: m - c.r };
}

/* ---------------- what I changed in the trial version (carry.js) ---------------- */
function sayFromTrial() {
  const c = content.fromTheTrial(); if (!c) return;
  if (!c.doubt.length) return void (c.done && toast('你在试用版里改的，都搬过来了', 6000));
  const nameOf = (d) => { const id = d.key.split('|')[1] || '', [k, at] = id.split(':'), x = d.row || d.now || {}; return d.table === 'site' ? (['room', 'house'].includes(k) && (!at || scenes.list.some((s) => s.id === at)) ? T`「${placeName(at || 'home')}」的布置` : k === 'scenes-private' ? T('房间的名字和谁能看') : k === 'site' ? T('名片和状态') : T('一些小设置')) : d.table === 'posts' ? T`帖子「${labelOf(x.data || {}) || ''}」` : T('一些小东西'); };
  const pick = (trial) => async (e) => { for (const b of e.currentTarget.parentElement.children) b.disabled = true; try { await content.useFromTrial(trial); location.reload(); } catch (err) { console.warn(err); toast('没存上，再试一次', 4000); for (const b of e.target.parentElement?.children || []) b.disabled = false; } };
  modal(h('h3', {}, '用哪一份？'), h('p', {}, '这几样你在试用版和正式版都改过：'), h('ul', {}, [...new Set(c.doubt.map(nameOf))].map((x) => h('li', {}, x))),
    h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: pick(true) }, '用试用版的'), h('button', { type: 'button', class: 'pn-btn', onclick: pick(false) }, '留正式版的')), h('p', { class: 'gate-small' }, '没选的那份也替你存着，不会丢。'));
}

/* ---------------- boot ---------------- */
// Open what an address points at: ?p= a post, ?i= an idea, ?n= a sticky note, ?b= a booking; c= which comment. false: it points at nothing here.
function arriveAt(href) {
  const u = new URL(href, location.href), q = u.searchParams, id = { p: q.get('p'), i: q.get('i'), n: q.get('n'), b: q.get('b'), f: q.get('f'), t: q.get('t') };
  if (!Object.values(id).some(Boolean)) return false;
  lookFor(q.get('c'));
  for (const k of ['p', 'i', 'n', 'b', 'f', 't', 'c']) q.delete(k);
  history.replaceState(null, '', u.pathname + u.search.replace(/=(?=&|$)/g, ''));
  const idea = id.i && data.ideas.find((x) => x.id === id.i);
  if (id.p) panel.openPost(id.p); else if (idea) { if (panel.isOpen()) panel.close(); openTalk(idea); } else if (id.n) openNote(id.n); else if (id.b) panel.openObject('calendar'); else if (id.t) panel.openPlace(id.t); else if (id.f) openPhoto(id.f.replace(/^([a-z0-9]{4,16}:)?item-/, '')); else return false;
  return true;
}
if (content.isCloud() && content.isMember()) mountInbox($('#nav-inbox'), (to) => {
  const a = new URL(to, location.href).searchParams, b = new URLSearchParams(location.search);
  if ((a.get('w') || '') !== (b.get('w') || '') || (a.get('s') || '') !== (b.get('s') || '')) return false;
  if (a.get('p') && !data.posts.some((p) => p.id === a.get('p'))) return false;
  return arriveAt(to);
});

(async function boot() {
  await content.ready; await readDays();
  const shop = sessionStorage.getItem('cm-shop'); sessionStorage.removeItem('cm-shop'); if (shop && shop !== (content.sceneId() || 'home')) setTimeout(() => toast('这家店现在没开门，先看看别的', 5000), 1500); // from the plaza
  if (content.isCloud() && content.canBeOwner()) content.knowsFriends().then((yes) => { friendly = yes; });
  if (!content.canBeOwner()) setInterval(async () => { if (!document.hidden) { await readDays(); tick(true); } }, 300000);
  tapped('小屋', '点开房间里的东西', 0); if (floors.above || floors.below.length || sceneNow().rooms.length > 1) tapped('小屋', '走去隔壁或上下楼', 0);
  if (avatar.group.visible) tapped('小屋', '点小人', 0); if (world.cats.length) tapped('小屋', '摸宠物', 0);
  await near.standOn(floors.below); // before the first look
  for (const id of sceneNow().rooms) if (id !== ground) loadRoomOf(id).catch(() => {}); // asked for already, while this room is read
  await reload();
  world.around0 = data.room?.around; await layScene(); arrive();
  if (isOn('together')) lightLamps(near.lamps());
  play = createPlay({ scene, world: () => world, avatar, toast, isOwner: owner });
  if (!owner()) storyEvent('visit');
  applyDom();
  if (play.visitor.visits <= 1) sparkUntil = performance.now() + 10000;
  paintMode();
  tick(true);
  setTimeout(() => { avatar.look(3500); if (currentAct.id !== 'sleep') avatar.wave(1400); }, 1200); // she notices you arrive
  await refreshNotes();
  content.onContentChange(async (key) => {
    if (key && /owner/.test(key)) { paintMode(); await reload(); return refreshNotes(); }
    if (key && /notes/.test(key)) { paintMode(); return refreshNotes(); }
    if (key && /avail|bookings|play/.test(key)) return paintOwnerBar();
    await reload();
    tick(true);
  });
  nextBubble = performance.now() + content.thoughtTimes(data.site).first * 1000;
  people = createPeople({ scene, camera, canvas: renderer.domElement, controls, avatar, at: peopleHere(), nameOf: placeName,
    look: await content.myLook().catch(() => null), flyTo, settle: () => tick(true), paused: () => panel.isOpen() || talk.isOpen() || editor.isOpen() || !!placing, shoot: mayShoot() ? () => polaroid.open() : null, stars: isOn('stars') ? showStars : null,
    ...(isOn('makefor') && content.isMember() ? { named: (u) => hand?.see(u), gifted: (who, u) => { people.note(who, T`送给${content.live().nameOf(u) || T('访客')}一份礼物`); if (u === content.account().me?.id) { if (content.canBeOwner()) setTimeout(lookForPresents, 500); else hand?.came(); } },
      passed: (who, u, thing) => { people.note(who, T`递给${content.live().nameOf(u) || T('访客')}`); if (thing && !who.me && u === content.account().me?.id) hand?.passed(who.u, thing); } } : {}) });
  if (isOn('tidy')) mountTidy();
  window.__xw.people = people; lookForPresents();
  if (isOn('makefor') && content.isCloud() && content.isMember()) import('./house-hand.js').then(({ createHouseHand }) => { hand = window.__xw.hand = createHouseHand({ people, putUp: content.canBeOwner() ? putUp : null, hello: (u) => { if (u === content.live()?.owner) { play.wave(); sayHi(); } else people.wave(); } }); }, (e) => console.warn('hand', e));
  else if (isOn('craft') && content.isMember() && !content.isOwner()) { const it = inHand(content.account().me?.id); if (it) people.hold(it.thing); } // from the plaza
  requestAnimationFrame(frame);
  setTimeout(() => $('#loading').classList.add('done'), 250);
  setTimeout(tellAnswers, 4000); setTimeout(sayFromTrial, 1200);
  if (content.isOwner()) content.finishMoves().catch((e) => console.warn('moving what is written', e));
  setTimeout(() => content.emptyBin().catch((e) => console.warn('bin', e)), 8000);
  const moved = sessionStorage.getItem('cm-new');
  if (moved) {
    sessionStorage.removeItem('cm-new');
    toast(moved === 'deleted' ? '删掉了。7 天内能在右上角头像的「最近删除」里恢复' : moved === 'floor' ? '新的一层搭好了，这里是空的，点房间名字，再点「编辑房间」来布置。点楼梯口就能下楼' : moved === 'back' ? '换回来了。想再换过去，点「编辑房间」里的「撤回到上一个样子」' : moved === 'again' ? '搭好了。不喜欢的话，点「编辑房间」里的「撤回到上一个样子」就能换回来' : extra ? '搭好了。下面这一排能在场景之间走来走去' : '欢迎回家。点「编辑房间」能挪家具、换款式；点房间里的东西能在里面发帖子', 9000);
    if (moved === '1' && owner() && !data.site.look) setTimeout(() => dressMe(true), 1800);
  }
  if (isOn('demo') && content.needsHouse() && !content.canBeOwner() && !sessionStorage.getItem('cm-asked')) { // once they have looked around: a card that waits for an answer
    const ask = setInterval(() => { if (document.hidden || panel.isOpen() || polaroid.isOpen() || document.querySelector('.lg, .seat-pop, .invite:not([hidden])') || performance.now() < 40000) return; clearInterval(ask); sessionStorage.setItem('cm-asked', '1'); import('./demo.js').then((m) => m.inviteToBuild(() => { location.href = 'index.html'; })).catch((e) => console.warn(e)); }, 3000);
  }
  if (content.needsHouse() && !content.canBeOwner() && sessionStorage.getItem('cm-guest')) { sessionStorage.removeItem('cm-guest'); toast(T`欢迎来到${content.ownerName()}的家，随便逛。逛够了点「搭我的小屋」`, 9000); }
  if (sessionStorage.getItem('cm-find')) { sessionStorage.removeItem('cm-find'); if (owner()) setTimeout(() => $('#owner-notes').click(), 900); }
  if (location.hash) panel.route();
  else if (arriveAt(location.href)) { /* a link to one post, or a message (content.js: shareUrl, messageUrl) */ }
  else if (content.isGuest()) setTimeout(welcomeGuest, 1500);
  if (owner()) { const n = content.noteCounts(); if (n.unfound) toast(T`房间里还有 ${n.unfound} 张便签没找到，点「找便签」带你过去`, 4000); }
})();
