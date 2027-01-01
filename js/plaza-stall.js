// 摆摊 during an event (stalls.js, people.js): choose what it looks like, or have it made by an AI; write what one does there; take orders. All of it is live only
// (live.js: stall, order): the stall is there as long as its owner is, and goes when the event is over. What an AI made is kept in 我的库.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { STALL, readyStalls, cleanStall, NEWYEAR, newYearStall } from './stalls.js';
import { ownAi, ownLast } from './own-ai.js';
import { readThing } from './from-photos.js';
import { pictures } from './gift.js';
import { tipBox } from './tips.js';
import { PAPERS, crane, lantern, wishCard } from './handy.js';

const own = (s, tag = 'span') => { const e = document.createElement(tag); e.textContent = s; return e; };
// events(): those that are on now · make(text, u, act): do an order (plaza-hand.js) · putUp(): 放东西
export function createStall({ me, folk, cards, name, events, make, putUp, fold: folded, reload, showCard }) {
  const KEEP = 'xw-stall:' + me, row = h('div', { class: 'ph', hidden: true }); document.querySelector('.hr').insertBefore(row, document.querySelector('.hr-row'));
  let mine = null, orders = [], made = [], read = null, form = { name: '', text: '', wish: '' }, chosen = null; // mine: { name, text, model, act }
  const { btn } = cards, keep = () => { try { localStorage.setItem(KEEP, JSON.stringify({ ...(mine || chosen || {}), ...(mine ? {} : form), up: mine ? Date.now() : 0 })); } catch { /* full */ } };
  try { const was = JSON.parse(localStorage.getItem(KEEP)), s = was && cleanStall(was); if (was) form = { name: String(was.name || '').slice(0, 20), text: String(was.text || '').slice(0, 200), wish: '' }; if (s) { chosen = { ...s, act: was.act }; if (Date.now() - was.up < 6 * 36e5 && (s.ny || events().length)) mine = { ...s, name: s.name || name(me), act: was.act }; } } catch { /* nothing was left */ }
  const small = (label, fn, main) => h('button', { type: 'button', class: 'hr-btn' + (main ? ' on' : ''), onclick: fn }, label);
  function sync() {
    const o = orders[0]; row.hidden = !mine; if (!mine) return row.replaceChildren();
    row.replaceChildren(...[h('span', { class: 'ph-what' }, T('我的摊'), ' ', own(mine.name, 'b')), small('转个方向', () => folk.turn()), small('收摊', () => fold()),
      ...(o ? [h('span', { class: 'ph-what ph-order' }, own(`${name(o.u)}：${o.text}`, 'b'), orders.length > 1 ? T`还有 ${orders.length - 1} 单` : ''), small('做给 TA', () => { make(o.text, o.u, mine.act); }, true), small('不接', () => { orders = orders.filter((x) => x !== o); sync(); })] : [])].filter(Boolean));
  }
  const show = () => { folk.stall(mine && { name: mine.name, text: mine.text, ...(mine.ny ? { ny: mine.ny } : { model: mine.model }) }); sync(); };
  function fold(why = '摊子收起来了，下次还能用') { if (!mine) return; if (mine.ny) { mine = null; orders = []; keep(); show(); return toast('谢谢你看摊。摊子还在街上，谁都能接着来', 4500); } chosen = mine; form = { ...form, name: mine.name, text: mine.text }; mine = null; orders = []; keep(); show(); toast(why, 4000); }
  setInterval(() => { if (mine && !mine.ny && !events().length) fold('活动结束了，摊子收起来了'); }, 15000);

  // ---- the stalls of the street ----
  function doHere(ny) { // what anybody can do there, whether somebody looks after it or not
    if (ny === 'wish') {
      const say = h('textarea', { class: 'pn-input', rows: 3, maxlength: 200, 'aria-label': '新年愿望', placeholder: '新的一年，我想……' });
      return h('div', { class: 'pz-form' }, say, h('div', { class: 'pz-do' }, btn('挂到大树上', cards.doing(null, async () => { const text = say.value.trim(); if (!text) return say.focus(); let id; try { id = await content.plaza('put', { t: { place: 'tree', text: `🏮 ${text}`, piece: {} } }); } catch (e) { if (/full/.test(e.message)) return toast('你挂满 3 张了，先拿下来一张', 4000); throw e; } await reload(); cards.shut(); showCard(id); folded(wishCard()); }), true)));
    }
    let c = PAPERS[0]; const row = h('div', { class: 'pz-papers', role: 'group', 'aria-label': '挑一张纸' }), paint = () => row.replaceChildren(...PAPERS.map((x, i) => h('button', { type: 'button', class: x === c ? 'on' : '', 'aria-pressed': String(x === c), 'aria-label': T`第 ${i + 1} 种颜色`, 'data-tap': '挑一张纸', style: { background: x }, onclick: () => { c = x; paint(); } }))); paint();
    return h('div', { class: 'pz-form' }, h('p', { class: 'pz-label' }, '挑一张纸'), row, h('div', { class: 'pz-do' }, btn(ny === 'crane' ? '折一只千纸鹤' : '折一个灯笼', () => { cards.shut(); folded((ny === 'crane' ? crane : lantern)(c)); }, true)));
  }
  function street(ny) { // nobody is there
    const n = NEWYEAR[ny]; cards.open(n.name, h('p', {}, n.text), doHere(ny), h('div', { class: 'pz-do ph-gap' }, mine ? null : btn('我来当摊主', () => { if (folk.taken(ny)) return toast('刚刚有人接手了', 3000); cards.shut(); mine = { ...newYearStall(ny), name: T(n.name).slice(0, 20), text: T(n.text) }; const [x, z] = n.at; keep(); folk.sit(x, z, n.at[2]); show(); toast('这个摊子归你看了。想走到哪都行，它跟着你', 5000); })), mine ? null : h('p', { class: 'pz-note' }, '当摊主：坐在摊子后面招呼大家，别人能找你点单。不想看了就点「收摊」。'));
  }
  function setup() {
    if (mine?.ny) { const title = h('input', { class: 'pn-input', maxlength: 20, value: mine.name }), text = h('textarea', { class: 'pn-input', rows: 2, maxlength: 200 }); text.value = mine.text; return cards.open('我的摊', h('div', { class: 'pz-form' }, h('label', {}, '摊子叫什么', title), h('label', {}, '你在这儿做什么？', text)), h('div', { class: 'pz-do' }, btn('就这样', () => { mine = { ...mine, name: title.value.trim() || mine.name, text: text.value.trim() }; keep(); cards.shut(); show(); }, true), btn('收摊', () => { cards.shut(); fold(); })), doHere(mine.ny)); }
    if (!events().length) return cards.open('摆摊', h('p', {}, '有活动的时候才能摆摊。现在没有正在进行的活动。'), h('p', { class: 'pz-note' }, '自己办一个也行：放一样东西，选「活动」，写上时间。活动开始前半小时就能支摊子。'), h('div', { class: 'pz-do' }, btn('去办一个活动', putUp, true)));
    const title = h('input', { class: 'pn-input', maxlength: 20, value: form.name, placeholder: '比如：月亮塔罗', oninput: () => { form.name = title.value; } }), text = h('textarea', { class: 'pn-input', rows: 2, maxlength: 200, placeholder: '比如：抽三张牌，帮你看看这个月。也卖鸡尾酒和章鱼小丸子', oninput: () => { form.text = text.value; } }); text.value = form.text;
    const wish = h('textarea', { class: 'pn-input', rows: 2, maxlength: 300, 'aria-label': '摊子长什么样？', placeholder: '摊子长什么样？比如：深紫色的布，金色的星星，桌上一个水晶球', oninput: () => { form.wish = wish.value; } }); wish.value = form.wish;
    const grid = h('div', { class: 'gf-things' }), told = h('p', { class: 'pz-note', role: 'status', hidden: true }); let busy = false;
    const words = () => STALL + ([form.wish, form.name, form.text].map((x) => x.trim()).filter(Boolean).join('. ') || 'whatever you like'), same = (a, b) => !!a && !!b && JSON.stringify(a.model) === JSON.stringify(b.model);
    const paint = () => {
      const pics = pictures(), all = [...(chosen && ![...made, ...readyStalls()].some((x) => same(x, chosen)) ? [{ ...chosen, name: chosen.look || T('上次的') }] : []), ...made, ...readyStalls().map((x) => ({ ...x, name: T(x.name) }))]; chosen ||= all[0];
      try { grid.replaceChildren(...all.map((x) => h('button', { type: 'button', class: 'gf-thing' + (same(x, chosen) ? ' on' : ''), 'aria-pressed': String(same(x, chosen)), 'data-tap': '选一个摊子', onclick: () => { chosen = x; paint(); } }, h('img', { src: pics.of(x.model), alt: '' }), own(x.name)))); } finally { pics.stop(); }
    };
    const got = (x) => { const it = { name: String(x.name || T('我的摊')).slice(0, 24), act: 'knead', model: x.model }; made = [it, ...made]; chosen = it; form.wish = ''; content.addToLibrary({ id: 'stall-' + Date.now().toString(36), name: it.name, cat: 'floor', piece: { kind: 'own', name: it.name, cat: 'floor', model: it.model } }).catch((e) => { console.warn(e); toast('摊子能用，不过没收进你的库', 4000); }); };
    const ours = btn('用串门的 AI，开始做', async () => {
      if (busy) return; busy = ours.disabled = true; ours.textContent = T('正在做，大概半分钟…'); told.hidden = true; const tip = tipBox(); ours.after(tip);
      try { got(await readThing({ text: words() }, 'item')); if (body.isConnected) paint(); toast('摊子做好了', 3500); if (body.isConnected) grid.scrollIntoView({ block: 'center' }); } catch (e) { console.warn(e); told.textContent = e.message; told.hidden = false; }
      tip.remove(); busy = ours.disabled = false; ours.textContent = T('用串门的 AI，开始做');
    });
    const mineAi = () => cards.open('用自己的 AI 做', ownAi('deco', () => ({ text: words() }), (x) => { got(x); setup(); }), h('div', { class: 'pz-do' }, btn('返回', setup)));
    const go = btn(mine ? '就这样' : '支起来', () => {
      if (!title.value.trim()) { toast('先给摊子起个名字', 3000); return title.focus(); }
      const first = !mine; mine = { name: title.value.trim(), text: text.value.trim(), model: chosen.model, act: chosen.act || 'knead' }; keep(); cards.shut(); show(); if (first) { folk.face(); toast('支好了。走到哪，就在哪坐下摆摊', 5000); }
    }, true);
    const body = cards.open(mine ? '我的摊' : '摆摊', h('div', { class: 'pz-form' }, h('label', {}, '摊子叫什么', title), h('label', {}, '你在这儿做什么？', text)), h('p', { class: 'pz-label' }, '选一个摊子'), grid, h('div', { class: 'pz-do pz-go' }, go, mine ? btn('收摊', () => { cards.shut(); fold(); }) : null),
      h('p', { class: 'pz-label ph-gap' }, '或者让 AI 做一个我自己的'), wish, told, h('div', { class: 'pz-do' }, ours), ...ownLast('用自己的 AI 做', mineAi));
    paint(); read ||= content.plazaThings().then((d) => { made = [...made, ...d.library.filter((x) => x.id.startsWith('stall-') && !x.gone && Array.isArray(x.piece?.model?.parts)).reverse().slice(0, 8).map((x) => ({ name: x.name, act: 'knead', model: x.piece.model })).filter((x) => !made.some((y) => same(x, y)))]; if (body.isConnected) paint(); }).catch((e) => { console.warn(e); read = null; });
  }
  function see(u) { // somebody else's
    const s = folk.stallOf(u); if (!s) return cards.person(u); const say = h('input', { class: 'pn-input', maxlength: 100, placeholder: '比如：一杯草莓奶茶，少冰', 'aria-label': '想要什么', enterkeyhint: 'send' });
    const go = () => { const text = say.value.trim(); if (!text) return say.focus(); cards.shut(); folk.order(u, text); toast(T`告诉${name(u)}了，等 TA 做给你`, 4000); };
    say.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) go(); });
    cards.open(own(s.name || name(u), 'h3'), cards.by(u), s.text ? (() => { const e = own(s.text, 'p'); e.className = 'pz-text'; return e; })() : null, s.ny ? doHere(s.ny) : null, h('div', { class: 'pz-form' }, h('p', { class: 'pz-label' }, '想要什么？'), h('div', { class: 'pz-send' }, say, btn('点单', go, true))));
  }
  sync(); if (mine) setTimeout(() => { if (mine) show(); }, 1200);
  return {
    open: setup, see, street,
    ordered(u, text) { if (!mine || orders.length >= 20 || orders.filter((x) => x.u === u).length >= 3) return; orders.push({ u, text }); sync(); toast(T`${name(u)}点单了`, 3500); },
    done(u) { const i = orders.findIndex((x) => x.u === u); if (i >= 0) { orders.splice(i, 1); sync(); } },
    get state() { return { up: mine && mine.name, orders: orders.length, made: made.length }; },
  };
}
