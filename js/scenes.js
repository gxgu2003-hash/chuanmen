// The scenes of a house: the row of buttons at the bottom. For the owner everything happens right there: the grey + at the end adds
// a scene (setup.js: photos, words, by hand), and the scene they are in opens its own small settings (name, who may see it, delete).
// The house itself, its garden and (in the cottage) the studio and the office are one page; every added scene is a page of its own.
// What is private is kept back by the database (supabase/schema.sql: scene_open), not only left out here.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';
import { T, t } from './i18n.js';

const leave = (url) => { document.getElementById('loading')?.classList.remove('done'); location.href = url; };

// What can come with one tap: the ready-made places. Shown under the ways to make a new one. Deleted scenes come back from 最近删除 (bin.js).
export function readyScenes(scenes) {
  const link = (text, next, url) => h('button', { type: 'button', class: 'pn-link', onclick: async (e) => {
    e.currentTarget.disabled = true;
    try { await content.saveScenes({ ...scenes, ...next }); leave(url); } catch (err) { console.warn(err); e.target.disabled = false; toast('没存上，再试一次', 4000); }
  } }, text);
  return [content.placesOf(scenes).includes('garden') || scenes.goneAt.garden ? null : link('要一个现成的菜园', content.bringBack(scenes, 'garden'), content.sceneUrl('', 'garden')),
    ...['studio', 'office'].filter((p) => scenes.away?.includes(p) && !scenes.goneAt[p]).map((p) => link(T`要一个现成的「${t('scene.' + p)}」`, content.bringBack(scenes, p), content.sceneUrl('', p)))].filter(Boolean);
}

// go(name): show a place of the house itself on this page. ok: false when the list could not be read, so it must not be changed.
// near(id): it stands in the scene on show: walk over there instead of loading a page at once; false: it does not. map(): the rooms from above (scene-map.js)
export function createSceneBar(host, { scenes, go, ok = true, near = () => false, map = null }) {
  const here = content.sceneId();
  let now = here || 'home', owner = false;
  const nameOf = (id) => scenes.list.find((s) => s.id === id)?.name || t('scene.' + id); // h() puts it in the reader's language
  const mayEdit = () => owner && ok && content.isCloud();
  function paint(view = now, isOwner = owner) {
    now = here || view; owner = isOwner;
    const btn = (id, open) => {
      const on = id === now, shut = owner && scenes.hidden.includes(id);
      return h('button', { type: 'button', class: on ? 'on' : '', 'data-scene': id, 'data-tap': on ? '改名字、设置谁能看' : '换场景', 'aria-current': on ? 'true' : null, title: on && mayEdit() ? '改名字、设置谁能看' : null, onclick: () => (on && mayEdit() ? settings(id) : open()) },
        nameOf(id), shut ? h('span', { class: 'sc-lock', title: '只有我能看' }, ' 🔒') : null, on && mayEdit() ? h('span', { class: 'sc-more', 'aria-hidden': 'true' }, '⋯') : null);
    };
    const all = [...content.placesOf(scenes).map((p) => btn(p, () => (!here ? go(p) : near(p) || leave(content.sceneUrl('', p === 'home' ? '' : p))))),
      ...scenes.list.filter((s) => !s.off).map((s) => btn(s.id, () => (s.id === here ? go('home') : near(s.id) || leave(content.sceneUrl(s.id)))))], count = all.length;
    const by = new Map(all.map((b) => [b.dataset.scene, b])), rows = content.scenesTogether(scenes, [...by.keys()]);
    all.splice(0, all.length, ...(rows.length > 1 ? rows.map((ids) => (ids.length > 1 ? h('span', { class: 'sc-group', role: 'group' }, ids.map((id) => by.get(id))) : by.get(ids[0]))) : rows.flat().map((id) => by.get(id)))); // rooms of one scene side by side
    if (mayEdit()) all.push(h('button', { type: 'button', class: 'sc-add', title: '加一个房间', 'aria-label': '加一个房间', onclick: add }, '＋'));
    host.replaceChildren(...all);
    host.hidden = !mayEdit() && count < 2; // one place and nothing to change: no buttons needed
    host.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function add() {
    if (content.sceneCount(scenes) < content.MAX_SCENES) return leave(content.sceneUrl('new', '', 'setup'));
    toast(T`最多同时有 ${content.MAX_SCENES} 个新场景。先删掉一个不要的`, 5000);
  }

  function settings(id) {
    const own = scenes.list.find((s) => s.id === id), builtIn = !own && id !== 'home';
    const box = modal(h('h3', {}, nameOf(id))), title = box.querySelector('h3'), who = h('div', { class: 'su-chips', role: 'group', 'aria-label': '谁能看' }), note = h('p', { class: 'gate-small' });
    let busy = false;
    async function save(more, url = null) {
      if (busy) return;
      busy = true;
      const next = { ...scenes, ...more };
      try { await content.saveScenes(next); Object.assign(scenes, next); if (url !== null) return leave(url); draw(); paint(); } catch (e) { console.warn(e); toast('没存上，再试一次', 4000); }
      busy = false;
    }
    const change = (more) => ({ list: scenes.list.map((s) => (s.id === id ? { ...s, ...more } : s)) });
    function draw() {
      const shut = scenes.hidden.includes(id);
      title.textContent = T(nameOf(id));
      who.replaceChildren(...[[false, '公开'], [true, '🔒 私密']].map(([v, text]) => h('button', { type: 'button', class: 'su-chip' + (shut === v ? ' on' : ''), 'aria-pressed': String(shut === v), onclick: () => { if (shut !== v) save({ hidden: v ? [...scenes.hidden, id] : scenes.hidden.filter((x) => x !== id) }); } }, text)));
      note.textContent = shut ? T('只有你能看到，里面的内容和便签也一样。') : T('来串门的朋友都能看到。');
    }
    const name = own ? h('input', { class: 'pn-input', maxlength: 24, value: T(own.name), 'aria-label': '名字', onchange: () => { const v = name.value.trim(); if (v && v !== scenes.list.find((s) => s.id === id).name) save(change({ name: v })); else name.value = nameOf(id); } }) : null;
    async function del(e) {
      const b = e.currentTarget; b.disabled = true;
      try {
        const n = await content.whatIsIn(id), inside = [n.posts ? T`${n.posts} 条帖子` : '', n.things ? T`${n.things} 件物品` : ''].filter(Boolean).join(T('、'));
        if (!confirm([T`删除「${nameOf(id)}」？`, n.floors ? T('它上面的楼层会一起删掉。') : '', inside ? T`里面的 ${inside} 也会一起删掉。` : '', T('7 天内能在右上角头像的「最近删除」里恢复，过了就永久删除。')].filter(Boolean).join('\n'))) return void (b.disabled = false);
        await content.deletePlace(id);
        sessionStorage.setItem('cm-new', 'deleted'); leave(content.sceneUrl());
      } catch (err) { console.warn(err); b.disabled = false; toast('没删掉，再试一次', 4000); }
    }
    const cap = (own && !own.page) || id === 'home' ? h('select', { class: 'pn-input', 'aria-label': '同时最多几位客人', onchange: () => save({ caps: { ...scenes.caps, [id]: +cap.value } }) },
      ...[...new Set([0, 1, 2, 3, 5, 8, 10, 15, 20, content.MAX_GUESTS, content.guestsIn(scenes, id)])].sort((a, b) => a - b).map((n) => h('option', { value: n, selected: n === content.guestsIn(scenes, id) }, n ? T`${n} 位` : '不让客人的小人进来'))) : null;
    const back = own?.page && id === here ? h('button', { type: 'button', class: 'pn-link', hidden: true, onclick: async () => { back.disabled = true; try { await content.swapOld(); location.reload(); } catch (e) { console.warn(e); back.disabled = false; toast('没换成，再试一次', 4000); } } }, '换回上一个版本') : null;
    if (back) content.hasOld().then((yes) => { back.hidden = !yes; }, () => {});
    const shots = mayEdit() ? h('label', { class: 'sc-cap' }, h('span', {}, '客人可以拍照'), h('input', { type: 'checkbox', checked: !scenes.noPhotos, onchange: (e) => save({ noPhotos: !e.target.checked }) })) : null;
    draw();
    const plan = mayEdit() ? map?.() : null;
    box.querySelector('.lg-card').append(h('div', { class: 'sc-set' }, name, who, note, plan, cap ? h('label', { class: 'sc-cap' }, h('span', {}, '同时最多几位客人'), cap) : null, cap ? h('p', { class: 'gate-small' }, '满了以后还能进来看，只是没有小人。你自己不算在内。') : null, shots), own || builtIn ? h('div', { class: 'gate-links' }, own?.page ? h('button', { type: 'button', class: 'pn-link', onclick: () => leave(content.sceneUrl(id, '', 'setup')) }, '换一个新版本') : null, back, h('button', { type: 'button', class: 'pn-link ad-del', onclick: del }, '删除这个房间')) : '');
  }
  return { paint };
}
