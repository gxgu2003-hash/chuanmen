// The rooms of a house, scene by scene: the row of buttons at the bottom. For the owner everything happens right there: the grey + at the end adds
// a room, to this scene or as a new one (setup.js: photos, words, by hand), and the room they are in opens its own small settings (name, who may see it, its place, delete).
// The house itself, its garden and (in the cottage) the studio and the office are one page; every added room is a page of its own.
// What is private is kept back by the database (supabase/schema.sql: scene_open), not only left out here.
import { showPlan } from './plan.js';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';
import { T, t } from './i18n.js';
import { whoCan } from './who.js';
import { isOn } from './features.js';

const leave = (url) => { document.getElementById('loading')?.classList.remove('done'); location.href = url; };

// What can come with one tap: the studio and office of a house that had them. Shown under the ways to make a new one. Deleted scenes come back from 最近删除 (bin.js).
export function readyScenes(scenes) {
  const link = (text, next, url) => h('button', { type: 'button', class: 'pn-link', onclick: async (e) => {
    e.currentTarget.disabled = true;
    try { await content.saveScenes({ ...scenes, ...next }); leave(url); } catch (err) { console.warn(err); e.target.disabled = false; toast('没存上，再试一次', 4000); }
  } }, text);
  return ['studio', 'office'].filter((p) => scenes.away?.includes(p) && !scenes.goneAt[p]).map((p) => link(T`要一个现成的「${t('scene.' + p)}」`, content.bringBack(scenes, p), content.sceneUrl('', p)));
}

// go(name): show a place of the house itself on this page. ok: false when the list could not be read, so it must not be changed.
// edit(): 编辑房间, for the room on show
// near(id): it stands in the scene on show: walk over there instead of loading a page at once; false: it does not. map(): the rooms from above (scene-map.js)
export function createSceneBar(host, { scenes, go, ok = true, near = () => false, map = null, moved = null, edit = null, store = null }) {
  let here = content.sceneId(), now = here || 'home', owner = false, shown = null;
  const nameOf = (id) => scenes.list.find((s) => s.id === id)?.name || t('scene.' + id); // h() puts it in the reader's language
  const mayEdit = () => owner && ok && content.isCloud();
  function paint(view = now, isOwner = owner) {
    here = content.sceneId(); now = here || view; owner = isOwner;
    const btn = (id, open) => {
      const on = id === now, shut = owner ? content.levelOf(scenes, id) : 'all';
      return h('button', { type: 'button', class: on ? 'on' : '', 'data-scene': id, 'data-tap': on ? '改名字、设置谁能看' : '换场景', 'aria-current': on ? 'true' : null, title: on && mayEdit() ? '改名字、设置谁能看' : null, onclick: () => (on && mayEdit() ? settings(id) : open()) },
        nameOf(id), shut === 'all' ? null : h('span', { class: 'sc-lock', title: shut === 'me' ? '只有我能看' : '仅朋友可见' }, shut === 'me' ? ' 🔒' : ' 👥'), on && mayEdit() ? h('span', { class: 'sc-more', 'aria-hidden': 'true' }, '⋯') : null);
    };
    const all = [...content.placesOf(scenes).map((p) => btn(p, () => (!here ? go(p) : near(p) || leave(content.sceneUrl('', p === 'home' ? '' : p))))),
      ...scenes.list.filter((s) => !s.off).map((s) => btn(s.id, () => (s.id === here ? go('home') : near(s.id) || leave(content.sceneUrl(s.id)))))], count = all.length;
    const by = new Map(all.map((b) => [b.dataset.scene, b])), rows = content.scenesTogether(scenes, [...by.keys()]), lone = !isOn('map') || rows.length < 2;
    all.splice(0, all.length, ...rows.flatMap(({ set, ids }) => (lone ? ids.map((id) => by.get(id)) : [h('span', { class: 'sc-group' + (ids.includes(now) ? ' here' : ''), role: 'group', 'aria-label': sceneName(set) }, ids.length > 1 || set.name ? h('small', {}, sceneName(set)) : null, ids.map((id) => by.get(id)))]))); // rooms of one scene side by side
    if (mayEdit()) all.push(h('button', { type: 'button', class: 'sc-add', title: '加一个房间', 'aria-label': '加一个房间', onclick: add }, '＋'));
    const at = host.scrollLeft, same = shown === now; shown = now; // drawn again for the same room: it stays where the finger left it
    host.replaceChildren(...all);
    host.hidden = !mayEdit() && count < 2; // one place and nothing to change: no buttons needed
    if (same) host.scrollLeft = at; else host.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  const sceneName = (g) => (g.name ? T(g.name) : T`场景 ${content.setsOf(scenes).findIndex((x) => x.id === g.id) + 1}`);
  function add() {
    if (content.sceneCount(scenes) < content.maxRooms()) {
      if (!isOn('map')) return leave(content.sceneUrl('new', '', 'setup'));
      const go = (to) => () => { sessionStorage.setItem('cm-into', to); leave(content.sceneUrl('new', '', 'setup')); }, set = content.setOf(scenes, now);
      return void modal(h('h3', {}, '加一个房间'), h('div', { class: 'sc-set' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: go(set.id) }, '放在这个场景里'), h('p', { class: 'gate-small' }, '和现在的房间站在一起，一眼都能看到。'),
        h('button', { type: 'button', class: 'pn-btn', onclick: content.moreScenes() ? go('new') : () => showPlan() }, content.moreScenes() ? '开一个新场景' : '开一个新场景（Pro 版）'), h('p', { class: 'gate-small' }, '另外一个地方，周围的风景也能不一样。')));
    }
    const full = T`你的 ${content.maxRooms()} 个房间都用上了。先删掉一个不要的`;
    if (!content.plan() || content.plan().pro) toast(full, 5000); else showPlan(full + T('，或者申请 Pro 版。'));
  }

  function settings(id) {
    const own = scenes.list.find((s) => s.id === id), builtIn = !own && id !== 'home';
    const box = modal(h('h3', {}, nameOf(id))), title = box.querySelector('h3');
    let busy = false;
    async function save(more, url = null) {
      while (busy) await new Promise((ok) => setTimeout(ok, 60)); // one after the other: nothing that was changed gets lost
      busy = true;
      const next = { ...scenes, ...(typeof more === 'function' ? more() : more) };
      try { await content.saveScenes(next); Object.assign(scenes, next); if (url !== null) return leave(url); draw(); paint(); } catch (e) { console.warn(e); toast('没存上，再试一次', 4000); }
      busy = false;
    }
    const change = (more) => ({ list: scenes.list.map((s) => (s.id === id ? { ...s, ...more } : s)) });
    const draw = () => { if (!own) title.textContent = T(nameOf(id)); };
    const who = whoCan({ level: () => content.levelOf(scenes, id), set: (level) => save(() => content.withLevel(scenes, id, level)), note: (level) => (level === 'me' ? T('只有你能看到，里面的内容和便签也一样。') : T('来串门的人都能看到。')) });
    const name = own ? h('input', { class: 'pn-input', maxlength: 24, value: T(own.name), 'aria-label': '名字', onchange: () => { const v = name.value.trim(); if (v && v !== scenes.list.find((s) => s.id === id).name) save(() => change({ name: v })); else name.value = nameOf(id); } }) : null;
    async function del(e) {
      const b = e.currentTarget; b.disabled = true;
      try {
        const n = await content.whatIsIn(id), kept = store && !own?.page ? await store(id) : null, inside = [n.posts ? T`${n.posts} 条帖子` : '', n.things ? T`${n.things} 件物品` : ''].filter(Boolean).join(T('、'));
        if (!confirm([T`删除「${nameOf(id)}」？`, n.floors ? T('它上面的楼层会一起删掉。') : '', kept?.ops.length ? T`里面的 ${kept.ops.length} 件东西会收进「我的库」，写在里面的跟着走，换个房间还能摆。` : '', kept ? (n.posts + n.things > kept.goes ? T`还有 ${n.posts + n.things - kept.goes} 篇没写在能搬走的东西里，会一起删掉。` : '') : inside ? T`里面的 ${inside} 也会一起删掉。` : '', T('7 天内能在右上角头像的「最近删除」里恢复，过了就永久删除。')].filter(Boolean).join('\n'))) return void (b.disabled = false);
        await content.deletePlace(id, kept?.ops);
        sessionStorage.setItem('cm-new', 'deleted'); leave(content.sceneUrl());
      } catch (err) { console.warn(err); b.disabled = false; toast('没删掉，再试一次', 4000); }
    }
    const cap = (own && !own.page) || id === 'home' ? h('select', { class: 'pn-input', 'aria-label': '同时最多几位客人', onchange: () => save(() => ({ caps: { ...scenes.caps, [id]: +cap.value } })) },
      ...[...new Set([0, 1, 2, 3, 5, 8, 10, 15, 20, content.MAX_GUESTS, content.guestsIn(scenes, id)])].sort((a, b) => a - b).map((n) => h('option', { value: n, selected: n === content.guestsIn(scenes, id) }, n ? T`${n} 位` : '不让客人的小人进来'))) : null;
    const back = own?.page && id === here ? h('button', { type: 'button', class: 'pn-link', hidden: true, onclick: async () => { back.disabled = true; try { await content.swapOld(); location.reload(); } catch (e) { console.warn(e); back.disabled = false; toast('没换成，再试一次', 4000); } } }, '换回上一个版本') : null;
    if (back) content.hasOld().then((yes) => { back.hidden = !yes; }, () => {});
    const shots = mayEdit() ? h('label', { class: 'sc-cap' }, h('span', {}, '客人可以拍照'), h('input', { type: 'checkbox', class: 'sc-switch', role: 'switch', checked: !scenes.noPhotos, onchange: (e) => save({ noPhotos: !e.target.checked }) })) : null;
    draw();
    const plan = mayEdit() ? map?.() : null, sets = content.setsOf(scenes), mySet = content.setOf(scenes, id), room = scenes.list.find((x) => x.id === id);
    const swap = isOn('swap'), roomsIn = (g) => g.rooms.filter((x) => x !== id).map((x) => T(nameOf(x))).join(T('、')); // the first room too, and what else stands in each scene
    const where = isOn('map') && mayEdit() && (own ? !own.page && !room.on : swap && id === 'home') ? h('select', { class: 'pn-input', 'aria-label': '在哪个场景', onchange: async () => { if (where.value === 'new' && !content.moreScenes()) { where.value = mySet.id; return showPlan(); } where.disabled = true; try { await moved(content.intoSet(scenes, id, where.value)); paint(); box.remove(); settings(id); } catch (e) { console.warn(e); toast('没存上，再试一次', 4000); where.disabled = false; } } },
      ...sets.map((g) => h('option', { value: g.id, selected: g.id === mySet.id }, swap && g.id !== mySet.id ? T`${sceneName(g)}：${roomsIn(g)}` : sceneName(g))), mySet.rooms.length > 1 ? h('option', { value: 'new' }, content.moreScenes() ? '开一个新场景' : '开一个新场景（Pro 版）') : null) : null;
    const called = isOn('map') && mayEdit() && sets.length > 1 ? h('input', { class: 'pn-input', maxlength: 24, value: sceneName(mySet), 'aria-label': '场景的名字', onchange: () => { const v = called.value.trim(); if (v && v !== sceneName(mySet)) save({ sets: content.withSet(scenes, mySet.id, { name: v }).sets }); else called.value = sceneName(mySet); } }) : null;
    // from the top: its name, what is in it, who sees it, where it stands, the guests; what is dangerous comes last
    const part = (head, ...kids) => { const l = kids.filter(Boolean); return l.length ? h('section', { class: 'sc-part' }, h('h4', {}, head), ...l) : null; };
    const line = (text, field) => (field ? h('label', { class: 'sc-cap' }, h('span', {}, text), field) : null);
    if (name) title.replaceWith(h('label', { class: 'sc-name', title: '改名字' }, name, h('span', { 'aria-hidden': 'true' }, '✎')));
    box.querySelector('.lg-card').classList.add('sc-card');
    box.querySelector('.lg-card').append(h('div', { class: 'sc-set' },
      edit && id === now && !own?.page ? h('button', { type: 'button', class: 'pn-btn pn-btn--main sc-edit', onclick: () => { box.remove(); edit(); } }, h('b', {}, '编辑房间'), h('small', {}, '挪家具、换颜色、改墙和门窗')) : null,
      part('谁能看', who),
      part('放在哪里', where?.options.length > 1 ? line(swap ? '换到哪个场景' : '在哪个场景', where) : swap && own?.on ? h('p', { class: 'gate-small' }, '楼上跟着楼下走，去楼下那间换场景。') : swap && builtIn && isOn('map') && mayEdit() ? h('p', { class: 'gate-small' }, '它和「家」连在一起。家换到哪个场景，它就跟到哪里。') : null, line('场景的名字', called), plan),
      part('来串门的客人', line('同时最多几位', cap), cap ? h('p', { class: 'gate-small' }, '满了以后还能进来看，只是没有小人。你自己不算在内。') : null, shots)),
      h('div', { class: 'gate-links sc-end' }, own?.page ? h('button', { type: 'button', class: 'pn-link', onclick: () => leave(content.sceneUrl(id, '', 'setup')) }, '换一个新版本') : null, back,
        h('span', { class: 'gate-small' }, '改了就自动保存'), own || builtIn ? h('button', { type: 'button', class: 'pn-link ad-del', onclick: del }, '删除这个房间') : null));
  }
  return { paint, canSet: mayEdit };
}
