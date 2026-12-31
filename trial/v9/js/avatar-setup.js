// 我的小人: how the little person in my house looks. A small preview and a few choices; saved with the site's data (content.js: saveLook).
import { T } from './i18n.js';
import * as THREE from 'three';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';
import { createAvatar, cleanLook, HAIRS, WEARS } from './avatar.js';

const SKINS = ['#fbe3cf', '#f6d2b3', '#e9b98f', '#c98f63', '#96633f', '#6a4430'];
const HAIR_COLORS = ['#2a2426', '#5a3825', '#96603a', '#d9b06a', '#b5502f', '#8d8a90', '#e79ab0', '#6a86c0'];
const CLOTHES = ['#fbf8f1', '#33363d', '#5576a8', '#7a9a6a', '#f0c65a', '#d9744a', '#e6a1ad', '#a58cc4', '#a8794f'];
const any = (list) => list[Math.floor(Math.random() * list.length)];
const random = () => ({ skin: any(SKINS), hair: any(HAIRS)[0], hairColor: any(HAIR_COLORS.slice(0, 6)), wear: any(WEARS)[0], top: any(CLOTHES), bottom: any(CLOTHES), glasses: Math.random() < 0.3 });

// onSave(look): the room shows it at once. first: right after moving in.
export function showAvatarSetup({ look, first = false, onSave = () => {} }) {
  let now = cleanLook(look || (first ? random() : null));
  const stage = h('canvas', { class: 'av-stage', 'aria-label': '小人预览' }), body = h('div', { class: 'av-body' });
  const save = h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async () => {
    save.disabled = true;
    try { await content.saveLook(now); onSave(now); close(); if (!first) toast('小人换好了'); } catch (e) { console.warn(e); save.disabled = false; toast('没存上，再点一次试试', 4000); }
  } }, first ? '就是我' : '保存');
  const box = modal(h('h3', {}, first ? '这是你的小人' : '我的小人'), h('p', { class: 'lg-msg' }, first ? '会住在小屋里，朋友来了能看到。简单打扮一下吧。' : '朋友来串门时看到的样子。'),
    h('div', { class: 'av-top' }, stage, h('button', { type: 'button', class: 'pn-btn', onclick: () => { now = random(); me.setLook(now); me.wave(900); paint(); } }, '随机换一个')),
    body, h('div', { class: 'gate-form' }, save), h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => close() }, first ? '以后再说' : '不改了')));
  box.querySelector('.lg-card').classList.add('av');

  /* the preview */
  const renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: true, alpha: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20), me = createAvatar(now);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(190, 210, false);
  camera.aspect = 190 / 210; camera.position.set(0.55, 0.95, 3.1); camera.lookAt(0, 0.62, 0); camera.updateProjectionMatrix();
  const sun = new THREE.DirectionalLight('#fff0d8', 2.2); sun.position.set(2, 3, 4);
  scene.add(new THREE.HemisphereLight('#fff6e6', '#9a8672', 1.9), sun, me.group);
  me.wave(1500);
  let open = true;
  (function frame(t = 0) {
    if (!open || !box.isConnected) { renderer.dispose(); renderer.forceContextLoss(); return; } // closed, also with × or a tap outside
    requestAnimationFrame(frame); me.update(t / 1000, camera); renderer.render(scene, camera);
  })();
  const close = () => { open = false; box.remove(); };

  /* the choices */
  const set = (more) => { now = { ...now, ...more }; me.setLook(now); paint(); };
  const chips = (list, key) => h('div', { class: 'su-chips' }, list.map(([id, name]) => h('button', { type: 'button', class: 'su-chip' + (now[key] === id ? ' on' : ''), 'aria-pressed': String(now[key] === id), onclick: () => set({ [key]: id }) }, name)));
  const colors = (list, key, name, own = true) => h('div', { class: 'su-swatches', role: 'group', 'aria-label': name }, list.map((c, i) => h('button', { type: 'button', class: 'su-swatch' + (now[key] === c ? ' on' : ''), style: { '--c': c }, 'aria-label': `${T(name)} ${i + 1}`, 'aria-pressed': String(now[key] === c), onclick: () => set({ [key]: c }) })),
    own ? h('label', { class: 'su-swatch su-own' + (list.includes(now[key]) ? '' : ' on'), title: '自己挑' }, h('input', { type: 'color', value: now[key], 'aria-label': T`自己挑${name}`, onchange: (e) => set({ [key]: e.target.value }) }), '＋') : null);
  function paint() {
    const top = body.scrollTop, dress = now.wear === 'dress';
    body.replaceChildren(h('h4', {}, '发型'), chips(HAIRS, 'hair'), h('h4', {}, '头发颜色'), colors(HAIR_COLORS, 'hairColor', '头发颜色'), h('h4', {}, '肤色'), colors(SKINS, 'skin', '肤色', false),
      h('h4', {}, '衣服'), chips(WEARS, 'wear'), h('h4', {}, dress ? '裙子颜色' : '上衣颜色'), colors(CLOTHES, 'top', '上衣颜色'), h('h4', {}, dress ? '腰带颜色' : now.wear === 'overalls' ? '背带裤颜色' : '裤子颜色'), colors(CLOTHES, 'bottom', '裤子颜色'),
      h('h4', {}, '眼镜'), h('div', { class: 'su-chips' }, [[false, '不戴'], [true, '戴']].map(([v, n]) => h('button', { type: 'button', class: 'su-chip' + (now.glasses === v ? ' on' : ''), 'aria-pressed': String(now.glasses === v), onclick: () => set({ glasses: v }) }, n))));
    body.scrollTop = top;
  }
  paint();
  return { close, get look() { return now; }, set };
}
