// The scenes of a house: the row of buttons at the bottom. For the owner everything happens right there: the grey + at the end adds
// a scene (setup.js: photos, words, by hand), and the scene they are in opens its own small settings (name, who may see it, put away).
// The house itself, its garden and (in the cottage) the studio and the office are one page; every added scene is a page of its own.
// What is private is kept back by the database (supabase/schema.sql: scene_open), not only left out here.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';
import { T, t } from './i18n.js';

const leave = (url) => { document.getElementById('loading')?.classList.remove('done'); location.href = url; };

// What can come (back) with one tap: scenes that were put away, and the ready-made garden. Shown under the ways to make a new one.
export function readyScenes(scenes) {
  const link = (text, next, url) => h('button', { type: 'button', class: 'pn-link', onclick: async (e) => {
    e.currentTarget.disabled = true;
    try { await content.saveScenes({ ...scenes, ...next }); leave(url); } catch (err) { console.warn(err); e.target.disabled = false; toast('没存上，再试一次', 4000); }
  } }, text);
  return [...scenes.list.filter((s) => s.off).map((s) => link(T`放回「${s.name}」`, { list: scenes.list.map((x) => (x.id === s.id ? { ...x, off: false } : x)) }, content.sceneUrl(s.id))),
    content.placesOf(scenes).includes('garden') ? null : link('要一个现成的菜园', content.bringBack(scenes, 'garden'), content.sceneUrl('', 'garden')),
    ...['studio', 'office'].filter((p) => scenes.away?.includes(p)).map((p) => link(T`放回「${t('scene.' + p)}」`, content.bringBack(scenes, p), content.sceneUrl('', p)))].filter(Boolean);
}

// go(name): show a place of the house itself on this page. ok: false when the list could not be read, so it must not be changed.
export function createSceneBar(host, { scenes, go, ok = true }) {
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
    const all = [...content.placesOf(scenes).map((p) => btn(p, () => (here ? leave(content.sceneUrl('', p === 'home' ? '' : p)) : go(p)))),
      ...scenes.list.filter((s) => !s.off).map((s) => btn(s.id, () => (s.id === here ? go('home') : leave(content.sceneUrl(s.id)))))];
    const count = all.length;
    if (mayEdit()) all.push(h('button', { type: 'button', class: 'sc-add', title: '加一个场景', 'aria-label': '加一个场景', onclick: add }, '＋'));
    host.replaceChildren(...all);
    host.hidden = !mayEdit() && count < 2; // one place and nothing to change: no buttons needed
    host.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function add() {
    if (scenes.list.length < content.MAX_SCENES) return leave(content.sceneUrl('new', '', 'setup'));
    const back = readyScenes(scenes); // full: only what is already there can come back
    if (!back.length) return toast(T`最多加 ${content.MAX_SCENES} 个场景`, 4000);
    modal(h('h3', {}, '场景')).querySelector('.lg-card').append(h('p', { class: 'lg-msg' }, T`最多做 ${content.MAX_SCENES} 个新场景，已经满了。`), h('div', { class: 'gate-links' }, back));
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
    const away = own ? () => { if (confirm(T`把「${nameOf(id)}」收起来？里面的摆设都留着，点 ＋ 随时能放回来。`)) save(change({ off: true }), content.sceneUrl()); }
      : builtIn ? () => { if (confirm(T`把「${nameOf(id)}」收起来？里面的东西都留着，点 ＋ 随时能放回来。`)) save(content.putAway(scenes, id), content.sceneUrl()); } : null;
    draw();
    box.querySelector('.lg-card').append(h('div', { class: 'sc-set' }, name, who, note), away ? h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: away }, '收起来')) : '');
  }
  return { paint };
}
