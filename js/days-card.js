// The owner's cards about daily life: 我的状态 (tap the status line), 我的日常 (tap the little person), 宠物的日常 (tap a pet).
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T, t } from './i18n.js';
import { modal } from './login.js';
import { ACTIVITIES, USUAL, MAX_LINES, MAX_TEXT, cleanDays } from './schedule.js';
import { WHEN, DO, MAX_HABITS, MAX_ABOUT, cleanHabits } from './pet-days.js';
import { ownAi, ownFirst } from './own-ai.js';

const acts = Object.keys(ACTIVITIES), actName = (id) => t('act.' + id);
const btn = (text, fn, cls = '') => h('button', { type: 'button', class: 'pn-btn ' + cls, onclick: fn }, text);
const chip = (text, on, fn) => h('button', { type: 'button', class: 'su-chip' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: fn }, text);
const pickOne = (list, value, label, fn) => h('select', { class: 'pn-input', 'aria-label': label, onchange: (e) => fn(e.target.value) }, list.map(([id, name]) => h('option', { value: id, selected: id === value }, name)));
function card(...kids) { const box = modal(...kids); box.querySelector('.lg-card').classList.add('dy'); return box; }
async function keep(button, run) {
  button.disabled = true;
  try { await run(); return true; } catch (e) { console.warn(e); toast('没存上，再点一次试试', 4000); button.disabled = false; return false; }
}

// days: the owner's · tonight(): when their day ends, in ms · onSave(days) · go(): look at the little person · edit(): the whole day
export function showStatus({ days, doing, tonight, onSave, go, edit }) {
  let n = days.now ? { ...days.now } : { act: doing.id, text: '', until: tonight() }, long = days.now ? days.now.until == null : false;
  const text = h('input', { class: 'pn-input', type: 'text', maxlength: MAX_TEXT, value: n.text, placeholder: '或者自己写一句，比如：在外婆家', 'aria-label': '自己写一句' }), body = h('div', { class: 'dy-body' });
  const save = btn('就这样', () => keep(save, async () => { const next = { ...days, now: { act: n.act, text: text.value.trim(), until: long ? null : tonight() } }; await content.saveDays(next); onSave(next); box.remove(); toast('状态改好了，来串门的人也能看到', 4000); }), 'pn-btn--main');
  const paint = () => body.replaceChildren(h('div', { class: 'su-chips' }, acts.map((a) => chip(actName(a), n.act === a, () => { n.act = a; paint(); }))), text,
    h('h4', {}, '到什么时候'), h('div', { class: 'su-chips' }, chip('到今晚', !long, () => { long = false; paint(); }), chip('一直到我改回来', long, () => { long = true; paint(); })));
  paint();
  const box = card(h('h3', {}, '我的状态'), body, h('div', { class: 'gate-form' }, save),
    h('div', { class: 'gate-links' }, days.now ? h('button', { type: 'button', class: 'pn-link', onclick: (e) => keep(e.currentTarget, async () => { const next = { ...days, now: null }; await content.saveDays(next); onSave(next); box.remove(); toast('回到平时的作息了'); }) }, '回到平时的作息') : null,
      h('button', { type: 'button', class: 'pn-link', onclick: () => { box.remove(); go(); } }, '去看看我的小人'), h('button', { type: 'button', class: 'pn-link', onclick: () => { box.remove(); edit(); } }, '我的日常')));
}

export function showDays({ days, onSave, status, dress }) {
  const draft = { week: days.week.map((x) => ({ ...x })), weekend: days.weekend.map((x) => ({ ...x })) }, body = h('div', { class: 'dy-body' });
  let on = 'week';
  const line = (x, list) => h('div', { class: 'dy-line' },
    h('input', { class: 'pn-input dy-at', type: 'time', value: x.at, required: true, 'aria-label': '从几点开始', onchange: (e) => { if (e.target.value) x.at = e.target.value; else e.target.value = x.at; } }),
    pickOne(acts.map((a) => [a, actName(a)]), x.act, '做什么', (v) => { x.act = v; }),
    h('input', { class: 'pn-input dy-say', type: 'text', maxlength: MAX_TEXT, value: x.text, placeholder: '自己写一句（可以不写）', 'aria-label': '自己写一句', oninput: (e) => { x.text = e.target.value; } }),
    h('button', { type: 'button', class: 'dy-x', 'aria-label': '删除这一段', disabled: list.length < 2, onclick: () => { list.splice(list.indexOf(x), 1); paint(); } }, '×'));
  const paint = () => {
    const list = draft[on].sort((a, b) => (a.at < b.at ? -1 : 1));
    body.replaceChildren(h('div', { class: 'su-chips' }, chip('工作日', on === 'week', () => { on = 'week'; paint(); }), chip('周末', on === 'weekend', () => { on = 'weekend'; paint(); })),
      ...list.map((x) => line(x, list)),
      list.length < MAX_LINES ? h('button', { type: 'button', class: 'dy-add', 'aria-label': '加一段', onclick: () => {
        const used = new Set(list.map((x) => x.at)), [hh] = list.at(-1).at.split(':').map(Number); let m = Math.min(23, hh + 1) * 60;
        const at = () => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; while (used.has(at())) m = (m + 1410) % 1440;
        list.push({ at: at(), act: 'desk', text: '' }); paint();
      } }, '＋') : null);
  };
  paint();
  const save = btn('保存', () => {
    if (['week', 'weekend'].some((k) => new Set(draft[k].map((x) => x.at)).size < draft[k].length)) return toast('有两段是同一个时间，改一下再保存', 4000);
    keep(save, async () => { const next = cleanDays({ ...draft, now: days.now }); await content.saveDays(next); onSave(next); box.remove(); toast('存好了，小人会照着过'); });
  }, 'pn-btn--main');
  const box = card(h('h3', {}, '我的日常'), h('p', { class: 'lg-msg' }, '每一段管到下一段开始。时间表只有你自己能看，来串门的人只看到你现在在做什么。'), body, h('div', { class: 'gate-form' }, save),
    h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => { Object.assign(draft, { week: USUAL.week.map((x) => ({ ...x })), weekend: USUAL.weekend.map((x) => ({ ...x })) }); paint(); } }, '换回默认的'),
      h('button', { type: 'button', class: 'pn-link', onclick: () => { box.remove(); status(); } }, '我的状态'), h('button', { type: 'button', class: 'pn-link', onclick: () => { box.remove(); dress(); } }, '换个样子')));
}

// pet: how it is saved · name: what it is called now · save(changes) · touch(): stroke it
export function showPet({ pet, name, save, touch }) {
  const d = { shy: !!pet.shy, habits: cleanHabits(pet.habits) }, called = h('input', { class: 'pn-input', type: 'text', maxlength: 24, value: pet.name || '', placeholder: name, 'aria-label': '名字' });
  const about = h('textarea', { class: 'pn-input', rows: 4, maxlength: MAX_ABOUT, 'aria-label': '它是什么样的', placeholder: '比如：我在桌前工作的时候，它总喜欢跳到桌上来。晚上爱趴在窗边，有客人来就躲起来。' }, pet.about || '');
  const list = h('div', { class: 'dy-habits' }), told = h('p', { class: 'lg-msg', role: 'status', hidden: true }), shy = h('div', { class: 'su-chips' });
  const paint = () => {
    shy.replaceChildren(chip('亲人', !d.shy, () => { d.shy = false; paint(); }), chip('怕生', d.shy, () => { d.shy = true; paint(); }));
    list.replaceChildren(...d.habits.map((x) => h('div', { class: 'dy-line' }, pickOne(WHEN, x.when, '什么时候', (v) => { x.when = v; }), h('span', { 'aria-hidden': 'true' }, '→'), pickOne(DO, x.do, '做什么', (v) => { x.do = v; }),
      h('button', { type: 'button', class: 'dy-x', 'aria-label': '删除这条习惯', onclick: () => { d.habits.splice(d.habits.indexOf(x), 1); paint(); } }, '×'))),
      d.habits.length < MAX_HABITS ? h('button', { type: 'button', class: 'dy-add', 'aria-label': '加一条习惯', onclick: () => { d.habits.push({ when: 'any', do: 'sleep' }); paint(); } }, '＋') : '');
  };
  paint();
  const take = (got) => {
    const found = cleanHabits(got.habits);
    const add = found.filter((x) => !d.habits.some((y) => y.when === x.when && y.do === x.do)); d.habits.push(...add.slice(0, MAX_HABITS - d.habits.length)); paint();
    const no = (Array.isArray(got.cannot) ? got.cannot : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, 4).map((x) => x.trim().slice(0, 40));
    told.textContent = (found.length ? T('写在下面了，看看对不对，改好再保存。') : T('没读出能做的习惯，可以点下面的 ＋ 自己选。')) + (no.length ? T` 这些它现在还不会：${no.join('、')}` : '');
  };
  const read = btn('照描述写成习惯', async () => {
    const text = about.value.trim(); if (!text) return about.focus();
    read.disabled = true; read.textContent = T('正在读…'); told.hidden = true;
    try { take(await content.askRoom({ step: 'habit', text })); } catch (e) { console.warn(e); told.textContent = T({ allowance: '你这个月的 AI 额度用完了，可以点下面的 ＋ 自己选。' }[e.message] || 'AI 现在没回答，等一下再试，或者点下面的 ＋ 自己选。'); }
    told.hidden = false; read.disabled = false; read.textContent = T('照描述写成习惯');
  });
  const mine = () => { // with the owner's own AI (own-ai.js)
    if (!about.value.trim()) return about.focus();
    const own = card(h('h3', {}, '用自己的 AI'), ownAi('habit', () => ({ text: about.value }), (got) => { own.remove(); take(got); told.hidden = false; }));
  };
  const done = btn('保存', () => keep(done, async () => { await save({ name: called.value.trim(), shy: d.shy, about: about.value.trim(), habits: cleanHabits(d.habits) }); box.remove(); toast('记住了，它会照着做'); }), 'pn-btn--main');
  const box = card(h('h3', {}, T`${name} 的日常`), h('div', { class: 'dy-body' }, h('h4', {}, '名字'), called, h('h4', {}, '性格'), shy, h('h4', {}, '它是什么样的'), about, ...ownFirst('用自己的 AI 写成习惯', mine), h('div', { class: 'dy-read' }, read), told, h('h4', {}, '习惯'), list),
    h('div', { class: 'gate-form' }, done), h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => { box.remove(); touch(); } }, '摸摸它')));
}
