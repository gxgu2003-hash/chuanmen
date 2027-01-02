// 现做一件 on the plaza: something made on the spot, with one's own AI or ours, while everybody sees the hands at work. It lies in the hands afterwards, to be given
// to somebody, put up, or taken home (in a house as well: house-hand.js); and presents from others are unwrapped here. Others see it through the live channel (live.js: hold, gift), nothing of that is kept.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { TOYS } from './handy.js';
import { ACTS, handKey, inHand } from './hands.js';
import { showGive, showUnwrap, cleanGift } from './gift.js';
import { keepGift } from './presents.js';
import { readThing, MAX_THING_PHOTOS } from './from-photos.js';
import { ownAi, ownLast } from './own-ai.js';
import { forPlaza, createPicker } from './plaza-pick.js';

const YUM = ['好吃！', '真香', '还想再来一口', '吃饱了一点']; const own = (s, tag = 'span') => { const e = document.createElement(tag); e.textContent = s; return e; };
// folk: people.js · cards: plaza-cards.js · name(u) · place(piece, then): choose a spot · worldOf(u): the id of their house or ''
// place null: nothing can be put up here · doorbell: presents for me are unwrapped here
// served(u): what somebody ordered is theirs now (plaza-stall.js)
export function createHand({ served = () => {}, me, folk, cards, name, place, worldOf, shape, table = () => null, doorbell = true }) {
  const KEEP = handKey(me), row = h('div', { class: 'ph', hidden: true }); document.querySelector('.hr').insertBefore(row, document.querySelector('.hr-row'));
  let hand = null, making = null, presents = [], passes = [], act = 'knead', draft = { text: '', files: [] }; // hand: { thing, kept: it is in my library already, loose: ready-made or a copy, so it may be put away without keeping it }
  hand = inHand(me);
  const btn = (label, fn, main, rest) => h('button', { type: 'button', class: 'hr-btn' + (main ? ' on' : '') + (rest ? ' ph-x' : ''), onclick: fn }, label); // rest: behind ⋯ on a phone (css/tidy.css)
  const more = () => h('button', { type: 'button', class: 'hr-btn ph-more', 'aria-label': '还能做什么', 'aria-expanded': String(row.classList.contains('open')), onclick: (e) => e.currentTarget.setAttribute('aria-expanded', String(row.classList.toggle('open'))) }, '⋯');
  function sync() {
    try { if (hand) localStorage.setItem(KEEP, JSON.stringify({ thing: hand.thing, lib: !!hand.kept, loose: !!hand.loose, id: hand.id })); else localStorage.removeItem(KEEP); } catch { /* full */ }
    folk.hold(making?.thing || hand?.thing || null, making?.act || null);
    row.replaceChildren(...[
      ...(passes.length ? [h('span', { class: 'ph-what' }, T`${name(passes[0].u)}递来`, ' ', own(passes[0].thing.name, 'b')), btn('接过来', take, true), btn('不用了', () => { passes.shift(); sync(); })] : []),
      presents.length ? btn(T`🎁 拆礼物（${presents.length}）`, unwrap, true) : null,
      making ? h('span', { class: 'ph-what' }, making.thing ? T`正在吃：${making.what}` : making.what ? T`正在做：${making.what}` : '正在做…') : null,
      !making && hand ? h('span', { class: 'ph-what' }, T('手上'), ' ', own(hand.thing.name, 'b')) : null,
      ...(!making && hand?.to ? [btn(T`递给${name(hand.to)}`, serve, true)] : []),
      ...(!making && hand ? [btn('送人', () => toWhom(), !hand.to, !!hand.to), more(), table() ? btn('放到桌上', () => table()(), false, true) : null, place ? btn('摆下', down, false, true) : null, TOYS.has(hand.thing.name) ? null : btn('吃掉', () => { const it = hand; eat(it.thing, () => { if (hand === it) hand = null; }); }, false, true), hand.kept ? null : btn('收进我的库', store, false, true), btn('放下', away, false, true)] : [])].filter(Boolean));
    row.hidden = !row.children.length;
  }
  const filed = (thing, id) => content.addToLibrary({ id, name: thing.name, cat: thing.cat, piece: { kind: 'own', name: thing.name, cat: thing.cat, model: thing.model } });
  const why = (e) => { console.warn(e); return e.message === 'library full' ? '你的库满了，先清掉几件' : '没存上，再点一次试试'; };
  async function keep(it) { it.id ||= 'made-' + Date.now().toString(36); try { await filed(it.thing, it.id); } catch (e) { toast(why(e), 4500); return false; } it.kept = true; return true; }
  async function store() { const it = hand; if (it && (await keep(it))) { sync(); toast('收进你的库了', 3500); } } // it stays in the hands
  // What I made is never lost: put up in the plaza, one of it stays in my library
  async function leave(it) { if (hand === it) hand = null; sync(); if (!it.kept && !it.loose && (await keep(it))) setTimeout(() => toast('你的库里也留了一件', 3000), 3600); }
  async function away() { // true: the hands are free
    if (!hand) return true; const it = hand;
    if (!it.kept && !it.loose) { if (!(await keep(it))) return false; toast('收进你的库了', 3500); }
    if (hand === it) hand = null; sync(); return true;
  }
  function down() { const piece = forPlaza({ ...hand.thing, kind: 'own' }), it = hand; if (!piece) return toast('这件东西太复杂了，换一件', 4000); place(piece, () => leave(it)); }

  /* ---------- giving ---------- */
  function toWhom() {
    const p = folk.where(), d = (x) => (p && x.pos ? Math.hypot(x.pos.x - p.x, x.pos.z - p.z) : 999), met = new Set(), list = folk.here().filter((x) => !x.me && x.u && worldOf(x.u) && !met.has(x.u) && met.add(x.u)).sort((a, b) => d(a) - d(b));
    cards.open('送给谁？', list.length ? h('div', { class: 'pz-list' }, list.map((x) => h('button', { type: 'button', class: 'pz-row', 'data-tap': '送给广场里的一个人', onclick: () => { cards.shut(); give(x.u, true); } }, own(name(x.u))))) : h('p', { class: 'pz-note' }, '现在这里没有别人。等有人来，点 TA 就能送。'));
  }
  function give(u, now = false) {
    const it = making ? null : hand;
    showGive({ name: name(u), world: worldOf(u), hand: it?.thing || null, now, here: folk.here().some((x) => x.u === u), onSent: (thing) => { if (it && thing === it.thing && !it.kept && !it.loose && hand === it) { hand = null; sync(); } if (it?.to === u) served(u); folk.gave(u); } });
  }
  function serve() { // over the counter: from hand to hand, as long as they are here; otherwise it waits at their door
    const it = hand, all = folk.here(); if (!it?.to) return; if (!all.some((x) => x.u === it.to) || !all.find((x) => x.me)?.inside) { toast('TA 现在不在，包成礼物送到 TA 家门口', 4500); return worldOf(it.to) ? give(it.to, true) : undefined; }
    if (!folk.pass(it.to, it.thing)) return toast('这件东西太复杂了，换一件', 4000); served(it.to); hand = null; sync();
  }
  async function take() { const x = passes[0]; if (!x) return; if (making) return toast('手上这件还没做完', 3000); if (!(await away())) return; passes = passes.filter((y) => y !== x); hand = { thing: x.thing, kept: false }; sync(); }
  /* ---------- presents for me ---------- */
  async function look() { if (doorbell) try { presents = (await content.myGifts()).map(cleanGift).filter(Boolean); } catch (e) { console.warn('gifts', e); } sync(); }
  function unwrap() {
    const g = presents[0]; if (!g) return;
    const keep = async () => {
      await keepGift(g); presents = presents.filter((x) => x.id !== g.id);
    };
    showUnwrap(g, { put: g.photo ? null : async () => { if (!making && !(await away())) throw new Error('hands full'); await keep(); hand = { thing: g.thing, kept: true }; sync(); toast('拿在手上了，也收进了你的库', 4000); }, putLabel: '拿在手上', keepLabel: g.photo ? '收进相册' : '收进我的库', keep: async () => { await keep(); sync(); toast(g.photo ? '收进相册了' : '收进你的库了', 3500); } });
  }

  /* ---------- making ---------- */
  const busy = (e) => { e.preventDefault(); e.returnValue = ''; };
  let to = ''; // who ordered it
  function begin(what) { making = { act, what }; sync(); }
  function end() { making = null; removeEventListener('beforeunload', busy); sync(); }
  function got(x) { hand = { thing: { name: String(x.name || T('物品')).slice(0, 24), cat: x.cat, model: x.model }, kept: false, to }; to = ''; draft = { text: '', files: [] }; end(); toast(hand.to ? '做好了，递过去吧' : place ? '做好了，在你手上。可以送人，也可以摆下' : '做好了，在你手上。可以送人，也可以收进库', 5000); }
  async function make(problem = '') {
    if (making) return toast('手上这件还没做完', 3000);
    const say = h('textarea', { class: 'pn-input', rows: 3, maxlength: 600, 'aria-label': '做什么', placeholder: '做什么？比如：一杯草莓奶茶，插着粉色吸管', oninput: () => { draft.text = say.value; } }); say.value = draft.text;
    const count = h('small', { class: 'muted' }), counted = () => { count.textContent = draft.files.length ? T`${draft.files.length} 张照片` : ''; }, file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { draft.files = [...draft.files, ...file.files].slice(0, MAX_THING_PHOTOS); file.value = ''; counted(); } }); counted();
    const chips = h('div', { class: 'pz-tabs', role: 'group', 'aria-label': '做的时候什么动作' }), paint = () => chips.replaceChildren(...ACTS.map(([id, label]) => h('button', { type: 'button', class: id === act ? 'on' : '', 'aria-pressed': String(id === act), onclick: () => { act = id; paint(); } }, label))); paint();
    const wanted = () => { if (draft.text.trim() || draft.files.length) return true; say.focus(); toast('先写一句要做什么', 3000); return false; };
    cards.open(to ? own(T`给${name(to)}现做一件`, 'h3') : '现做一件', say, h('div', { class: 'pz-do' }, h('button', { type: 'button', class: 'pn-btn', onclick: () => file.click() }, '加照片'), count, file), h('p', { class: 'pz-label ph-gap' }, '做的时候什么动作？旁边的人都看得到'), chips,
      problem ? h('p', { class: 'lg-err', role: 'alert' }, problem) : null, h('div', { class: 'pz-do' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async () => { if (wanted() && (await away())) ours(); } }, '用串门的 AI，开始做')), ownLast('用自己的 AI 做', () => { if (wanted()) mine(); }));
  }
  async function mine() {
    if (!(await away())) return;
    const box = ownAi('item', () => ({ text: draft.text, photos: draft.files.length > 0 }), (x) => { clearInterval(timer); cards.shut(); got(x); });
    cards.open('用自己的 AI 做', box); begin(''); const timer = setInterval(() => { if (!box.isConnected) { clearInterval(timer); if (making) end(); } }, 500);
  }
  async function ours() {
    cards.shut(); const job = { ...draft }; begin([...job.text.trim()].slice(0, 12).join('')); addEventListener('beforeunload', busy);
    try { got(await readThing({ files: job.files, text: job.text.trim() }, 'item')); } catch (e) { console.warn(e); end(); make(e.message); }
  }
  look(); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  // Something ready-made, folded from paper at a New Year stall: a few seconds, no AI
  async function fold(thing) { if (making) return toast('手上这件还没做完', 3000); if (!(await away())) return; to = ''; making = { act: 'fold', what: T(thing.name) }; sync(); setTimeout(() => { making = null; hand = { thing: { ...thing, name: T(thing.name) }, kept: false }; sync(); toast('折好了，在你手上。可以送人，也可以提着走', 4500); }, 4500); }
  function eat(thing, then = () => {}) { // everybody near sees it; what lay in the hands is there again afterwards
    if (making) return toast('手上这件还没做完', 3000); making = { act: 'eat', what: thing.name, thing }; sync(); setTimeout(() => { making = null; then(); sync(); toast(YUM[Math.floor(Math.random() * YUM.length)], 2500); }, 5600);
  }
  async function takeOne(thing) { if (making) return toast('手上这件还没做完', 3000); if (!(await away())) return; hand = { thing, kept: false, loose: true }; sync(); }
  function carry() { // anything of mine, or ready-made, to walk about with
    const picker = createPicker({ hands: true, shape, own, pick: async (p, lib) => { if (making || !(await away())) return; cards.shut(); hand = { thing: { name: p.name, cat: p.cat, model: p.model }, kept: !!lib, loose: true }; sync(); } }); cards.open('手上拿点什么', picker.box);
    const timer = setInterval(() => { if (!picker.box.isConnected) { clearInterval(timer); picker.stop(); } }, 1000);
  }
  // An order from my stall: what they said is written down already
  const order = (text, u, how) => { if (making) return toast('手上这件还没做完', 3000); draft = { text, files: [] }; to = u; if (ACTS.some(([id]) => id === how)) act = how; make(); };
  return { make: () => { to = ''; make(); }, order, give, fold, carry, eat, take: takeOne, empty: () => { if (hand) leave(hand); }, holding: () => (making ? null : hand?.thing || null), passed(u, data) { const t = cleanGift({ data })?.thing; if (t && passes.length < 5) { passes.push({ u, thing: t }); sync(); } }, came: () => setTimeout(look, 500), again: sync, get state() { return { hand: hand && { name: hand.thing.name, kept: !!hand.kept, loose: !!hand.loose }, making: making?.act || null, presents: presents.length }; } };
}
