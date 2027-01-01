// 开一家店: a small building on the plaza that leads into one of its owner's rooms. How it looks: made by the owner's own AI (first choice), by ours (a simpler
// one, from the monthly allowance), or one of the ready-made ones. Which room it is, its name and its words: plaza-cards.js (edit). Nothing is sold here.
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { ownAi, ownFirst } from './own-ai.js';
import { readLook, readThing, canRead, thingOf, MAX_THING_PHOTOS } from './from-photos.js';
import { pictures } from './gift.js';

const p = (shape, size, at, color, turn = [0, 0, 0], finish = 'matte') => ({ shape, size, at, turn, color, finish });
const flower = (x, z, c) => [p('box', [0.42, 0.24, 0.3], [x, 0.12, z], '#94683f'), p('ball', [0.4, 0.34, 0.3], [x, 0.36, z], '#6d8a45'), p('ball', [0.1, 0.1, 0.1], [x - 0.1, 0.5, z + 0.08], c), p('ball', [0.1, 0.1, 0.1], [x + 0.11, 0.46, z + 0.1], c)];
const READY = [
  ['小房子', [p('box', [2.8, 1.9, 2], [0, 0.95, -0.1], '#f3e3c6'), p('box', [3.2, 0.12, 1.6], [0, 2.3, 0.52], '#b5603a', [36, 0, 0]), p('box', [3.2, 0.12, 1.6], [0, 2.3, -0.72], '#a8541f', [-36, 0, 0]), p('box', [2.7, 0.5, 0.9], [0, 2.05, -0.1], '#f3e3c6'),
    p('box', [0.8, 1.5, 0.08], [-0.75, 0.75, 0.92], '#5e8a3e'), p('ball', [0.08, 0.08, 0.08], [-0.48, 0.75, 0.98], '#f2c55c'), p('box', [1.2, 0.9, 0.06], [0.6, 1, 0.92], '#ffe3ad', [0, 0, 0], 'glow'), p('box', [1.34, 0.08, 0.14], [0.6, 0.52, 0.94], '#7a5436'), p('box', [0.06, 0.9, 0.08], [0.6, 1, 0.94], '#7a5436'), p('box', [1.1, 0.1, 0.4], [-0.75, 0.05, 1.1], '#cbb48c'), ...flower(0.6, 1.1, '#e9a0a8')]],
  ['条纹棚小店', [p('box', [3, 2.3, 1.9], [0, 1.15, -0.2], '#bcd3c4'), p('box', [3.2, 0.16, 2.1], [0, 2.38, -0.2], '#5b7d6e'), ...Array.from({ length: 6 }, (_, i) => p('box', [0.5, 0.05, 0.8], [-1.25 + i * 0.5, 1.82, 1.05], i % 2 ? '#fbf3e2' : '#c8553d', [22, 0, 0])),
    p('box', [1.7, 1.05, 0.06], [-0.5, 1.02, 0.77], '#ffe3ad', [0, 0, 0], 'glow'), p('box', [1.84, 0.1, 0.24], [-0.5, 0.45, 0.82], '#7a5436'), p('box', [0.75, 1.6, 0.08], [0.95, 0.8, 0.78], '#7a5436'), p('ball', [0.08, 0.08, 0.08], [0.68, 0.8, 0.84], '#f2c55c'), ...flower(-0.95, 1.05, '#f2c55c')]],
  ['蘑菇屋', [p('cylinder', [2, 1.7, 2], [0, 0.85, 0], '#fbf3e2'), p('ball', [3.2, 1.9, 3.2], [0, 1.95, 0], '#c8553d'), ...[[-0.8, 2.35, 1.05], [0.5, 2.6, 0.9], [1.25, 2.1, 0.75], [-1.35, 2.05, 0.2], [0, 2.86, -0.1]].map((at) => p('ball', [0.4, 0.3, 0.4], at, '#fbf3e2')), p('box', [0.7, 1.2, 0.12], [0, 0.6, 0.98], '#8a5a3a'), p('ball', [0.08, 0.08, 0.08], [0.22, 0.62, 1.07], '#f2c55c'), p('ball', [0.4, 0.4, 0.14], [0.72, 0.85, 0.76], '#ffe3ad', [0, 42, 0], 'glow'), ...flower(-0.95, 0.95, '#cdbfe6')]],
];
export const ready = () => READY.map(([name, parts]) => ({ ...thingOf({ found: true, w: 3.4, h: 3.2, d: 3.2, place: 'floor', parts }, 'shop', true), name: T(name) }));
const MAX = 100000, piece = (got) => ({ kind: 'own', shop: true, name: got.name || '', cat: 'floor', model: { mats: got.model.mats, parts: got.model.parts } });

// put(piece, thing): the owner looks for its place. thing: the shop that gets a new look, or null
export function createShop(cards, { put }) {
  const { open, btn, own } = cards; let made = null, note = '', files = [];
  const shot = (list, fn) => { const pics = pictures(); try { return list.map((x) => fn(x, pics.of(x.model))); } finally { pics.stop(); } };
  function look(t = null) {
    const again = () => look(t);
    const take = (got) => { if (JSON.stringify(got.model).length > MAX) return toast('这件东西太复杂了，换一件', 4500); put(piece(got), t); };
    const show = (got) => { made = got; open('店的样子', h('div', { class: 'pz-form' }, shot([got], (x, src) => h('img', { class: 'pz-shop', src, alt: '' })), h('p', { class: 'pz-note' }, '店名会挂在屋顶上，下一步再写。'), h('div', { class: 'pz-do' }, btn('摆到广场上', () => take(got), true), btn('重新做', again)))); };
    const words = () => { const e = h('textarea', { class: 'pn-input', rows: 3, maxlength: 480, 'aria-label': '想要什么样的店面？', placeholder: '想要什么样的店面？比如：一间奶油色的小面包店，绿白条纹的雨棚，门口摆着一篮面包', oninput: () => { note = e.value; } }); e.value = note; return e; };
    const mine = () => { const say = words(); open('用自己的 AI', h('div', { class: 'pz-form' }, say, ownAi('shop', () => ({ text: say.value }), show), h('div', { class: 'pz-do' }, btn('返回', again)))); };
    let plan = null, busy = false; const say = words(), told = h('p', { class: 'pz-note', role: 'status', hidden: true }), count = h('small', { class: 'pz-note' }, files.length ? T`${files.length} 张照片` : '');
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { files = [...files, ...file.files].slice(0, MAX_THING_PHOTOS); file.value = ''; count.textContent = files.length ? T`${files.length} 张照片` : ''; } });
    const go = btn('下一步', async () => {
      if (busy || (!say.value.trim() && !files.length)) return say.focus();
      busy = go.disabled = true; go.textContent = T(plan ? '正在做，大概半分钟…' : '正在写描述…'); told.hidden = true;
      try {
        if (!(await canRead())) throw new Error(T('AI 生成还没开通，或者网络不通'));
        if (!plan) { plan = await readLook({ files, text: `The outside of a little shop: one whole small building, about 3 m wide, with a door and a shop window in the front, nothing written on it. ${say.value.trim()}` }, 'item'); say.value = plan.description; told.textContent = T('会照这段话做，哪里不对直接改。'); told.hidden = false; }
        else { const got = await readThing({ files, text: say.value.trim() }, 'item'); made = { ...got, name: got.name || plan.name }; files = []; if (body.isConnected) return show(made); toast('店面做好了，在「放东西」里点「开一家店」就能看到', 6000); }
      } catch (e) { console.warn(e); told.textContent = e.message; told.hidden = false; }
      busy = go.disabled = false; go.textContent = T(plan ? '就这样，开始做' : '下一步');
    }, true);
    const tile = (x, src) => h('button', { type: 'button', class: 'gf-thing', 'data-tap': '选一样放到广场', onclick: () => take(x) }, h('img', { src, alt: '' }), own(x.name));
    const body = open('店的样子', h('p', { class: 'pz-note' }, '一栋小房子，立在广场上。别人点它，就走进你的店。'), made ? h('div', { class: 'pz-form' }, h('p', { class: 'pz-label' }, '刚做好的'), h('div', { class: 'gf-things' }, shot([made], tile))) : null,
      ...ownFirst('用自己的 AI 做', mine), h('div', { class: 'pz-form' }, say, h('div', { class: 'pz-do' }, btn('加照片', () => file.click()), count, file), told, h('div', { class: 'pz-do' }, go)),
      h('p', { class: 'pz-label' }, '或者先用现成的'), h('div', { class: 'gf-things' }, shot(ready(), tile)));
  }
  return { look };
}
