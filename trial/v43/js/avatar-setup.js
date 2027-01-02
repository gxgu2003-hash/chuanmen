// 我的小人: how the little person in my house looks. A small preview and a few choices; saved with the site's data (content.js: saveLook).
import { T } from './i18n.js';
import * as THREE from 'three';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';
import { createAvatar, cleanLook, HAIRS, WEARS } from './avatar.js';
import { asAnswer, topOf } from './person.js';
import { isOn } from './features.js';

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
    h('div', { class: 'av-top' }, stage, h('button', { type: 'button', class: 'pn-btn', onclick: () => { now = random(); show(); me.wave(900); paint(); } }, '随机换一个')),
    body, h('div', { class: 'gate-form' }, save), h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => close() }, first ? '以后再说' : '不改了')));
  box.querySelector('.lg-card').classList.add('av');

  /* the preview */
  const renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: true, alpha: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20), me = createAvatar(now);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(190, 210, false);
  camera.aspect = 190 / 210; camera.position.set(0.55, 0.95, 3.1); camera.lookAt(0, 0.62, 0); camera.updateProjectionMatrix();
  const sun = new THREE.DirectionalLight('#fff0d8', 2.2); sun.position.set(2, 3, 4);
  scene.add(new THREE.HemisphereLight('#fff6e6', '#9a8672', 1.9), sun, me.group);
  me.wave(1500);
  const far = () => { const k = Math.max(1, (topOf(now.parts || []) + 0.2) / 1.36); camera.position.set(0.55 * k, 0.95 * k, 3.1 * k); camera.lookAt(0, 0.62 * k, 0); }, show = () => { me.setLook(now); far(); }; // further off for a tall hat
  far();
  let drag = null; stage.addEventListener('pointerdown', (e) => { drag = e.clientX; stage.setPointerCapture(e.pointerId); }); stage.addEventListener('pointermove', (e) => { if (drag === null) return; me.group.rotation.y += (e.clientX - drag) * 0.02; drag = e.clientX; }); for (const e of ['pointerup', 'pointercancel']) stage.addEventListener(e, () => { drag = null; }); // look at them from behind, too
  let open = true;
  (function frame(t = 0) {
    if (!open || !box.isConnected) { renderer.dispose(); renderer.forceContextLoss(); return; } // closed, also with × or a tap outside
    requestAnimationFrame(frame); me.update(t / 1000, camera); renderer.render(scene, camera);
  })();
  const close = () => { open = false; box.remove(); };

  /* the choices */
  const set = (more) => { now = { ...now, ...more }; show(); paint(); };
  const chips = (list, key) => h('div', { class: 'su-chips' }, list.map(([id, name]) => h('button', { type: 'button', class: 'su-chip' + (now[key] === id ? ' on' : ''), 'aria-pressed': String(now[key] === id), onclick: () => set({ [key]: id }) }, name)));
  const colors = (list, key, name, own = true) => h('div', { class: 'su-swatches', role: 'group', 'aria-label': name }, list.map((c, i) => h('button', { type: 'button', class: 'su-swatch' + (now[key] === c ? ' on' : ''), style: { '--c': c }, 'aria-label': `${T(name)} ${i + 1}`, 'aria-pressed': String(now[key] === c), onclick: () => set({ [key]: c }) })),
    own ? h('label', { class: 'su-swatch su-own' + (list.includes(now[key]) ? '' : ' on'), title: '自己挑' }, h('input', { type: 'color', value: now[key], 'aria-label': T`自己挑${name}`, onchange: (e) => set({ [key]: e.target.value }) }), '＋') : null);
  function paint() {
    const top = body.scrollTop, dress = now.wear === 'dress';
    const ai = !isOn('person') || !content.isCloud() ? [] : [h('div', { class: 'av-ai' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => withAi(false) }, '让 AI 做'), h('button', { type: 'button', class: 'pn-btn', onclick: () => withAi(true) }, '让 AI 改一改'),
      now.parts ? h('button', { type: 'button', class: 'pn-link', onclick: () => { const { parts, ...rest } = now; now = { ...rest, hair: rest.hair === 'none' ? 'short' : rest.hair }; show(); paint(); } }, '去掉 AI 做的部分') : null), h('p', { class: 'gate-small' }, '传照片，或者用文字描述，AI 照着做你的小人。')];
    body.replaceChildren(...ai, h('h4', {}, '发型'), chips(HAIRS, 'hair'), h('h4', {}, '头发颜色'), colors(HAIR_COLORS, 'hairColor', '头发颜色'), h('h4', {}, '肤色'), colors(SKINS, 'skin', '肤色', false),
      h('h4', {}, '衣服'), chips(WEARS, 'wear'), h('h4', {}, dress ? '裙子颜色' : '上衣颜色'), colors(CLOTHES, 'top', '上衣颜色'), h('h4', {}, dress ? '腰带颜色' : now.wear === 'overalls' ? '背带裤颜色' : '裤子颜色'), colors(CLOTHES, 'bottom', '裤子颜色'),
      h('h4', {}, '眼镜'), h('div', { class: 'su-chips' }, [[false, '不戴'], [true, '戴']].map(([v, n]) => h('button', { type: 'button', class: 'su-chip' + (now.glasses === v ? ' on' : ''), 'aria-pressed': String(now.glasses === v), onclick: () => set({ glasses: v }) }, n))));
    body.scrollTop = top;
  }
  // 让 AI 做: photos and words → a description to correct → the little person. change: only what the words say, on how they look now
  async function withAi(change) {
    body.replaceChildren(h('p', { class: 'muted' }, '正在打开…'));
    let ai, own; try { [ai, own] = await Promise.all([import('./from-photos.js'), import('./own-ai.js')]); } catch (e) { console.warn(e); toast('没打开，刷新再试一次', 4000); return paint(); }
    let files = [], plan = false, busy = false; save.disabled = true;
    const back = () => { save.disabled = false; paint(); body.scrollTop = 0; }, done = (l) => { if (!box.isConnected) return; now = cleanLook(l); show(); me.group.rotation.y = 0; me.wave(1500); back(); toast('做好了。拖一下能转着看，喜欢就点保存', 5000); };
    const say = h('textarea', { class: 'pn-input', rows: 4, maxlength: 600, 'aria-label': change ? '哪里要改' : '想要什么样子', placeholder: change ? '哪里要改？比如：帽子换成蓝色，再背一个小书包' : '想要什么样子？比如：黑色短发，圆眼镜，绿色卫衣，戴一顶红色的帽子' }), told = h('p', { class: 'lg-msg', role: 'status', hidden: true });
    const count = h('small', { class: 'muted' }), file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { files = [...files, ...file.files].slice(0, ai.MAX_THING_PHOTOS); file.value = ''; count.textContent = files.length ? T`${files.length} 张照片` : ''; } });
    const label = () => T(change ? '开始改' : plan ? '就这样，开始做' : '下一步'), tell = (s) => { told.textContent = s; told.hidden = !s; }, empty = () => !say.value.trim() && (change || !files.length);
    const go = h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async () => {
      if (busy) return; if (empty()) return say.focus();
      busy = go.disabled = true; go.textContent = T(change || plan ? '正在做，大概半分钟…' : '正在写描述…'); tell('');
      try {
        if (!(await ai.canRead())) throw new Error(T('AI 生成还没开通，或者网络不通'));
        if (change) return done(await ai.readPerson({ files, text: say.value, now: asAnswer(now) }));
        if (plan) return done(await ai.readPerson({ files, text: say.value }));
        say.value = (await ai.readLook({ files, text: say.value }, 'person')).description; plan = true; tell(T('会照这段话做，哪里不对直接改。'));
      } catch (e) { console.warn(e); tell(e.message); }
      busy = go.disabled = false; go.textContent = label();
    } }, label());
    const mine = () => { if (empty()) return say.focus(); body.replaceChildren(link(), own.ownAi('person', () => ({ text: say.value.trim(), photos: files.length > 0, now: change ? asAnswer(now) : null }), done)); };
    const link = () => h('button', { type: 'button', class: 'pn-link', onclick: back }, '‹ 返回');
    body.replaceChildren(link(), say, h('div', { class: 'dy-read' }, h('button', { type: 'button', class: 'pn-btn', onclick: () => file.click() }, '加照片'), count, file), told, h('div', { class: 'gate-form' }, go),
      h('p', { class: 'gate-small' }, '照片只用来做小人，串门不保存。会用掉一点你的 AI 额度。'), ...own.ownLast('用自己的 AI 做', mine));
  }
  paint();
  return { close, get look() { return now; }, set };
}
