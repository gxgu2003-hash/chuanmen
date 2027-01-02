// What opens in the plaza: the two boards under the tree, the notices of the community center, a thing somebody put up, a person, private talks.
// There are no rules, points or rankings here, only places: people decide what happens. ask: the plaza itself (plaza.js), nothing is drawn here.
import * as content from './content.js';
import { h, safeUrl, toast } from './dom.js';
import { T, bilingual } from './i18n.js';
import { modal } from './login.js';
import { small } from './gift.js';
import { showAlbum } from './polaroid.js';
import { heart, canLike } from './likes.js';
import { when, forInput, zone, isNow, copyLink, toCalendar, poster, posterKeys } from './plaza-event.js';

export const KIND_NAMES = { event: '活动', shop: '店铺', words: '说几句话', board: '留言板' };
const own = (s, tag = 'span', cls = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = s; return e; }; // what somebody wrote is never taken for interface text
const face = (name) => own([...name][0]?.toUpperCase() || '·', 'i', 'ac-face');
const day = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const why = (e) => { console.warn(e); const m = String(e?.message || ''); return /find the function|does not exist/i.test(m) ? '数据库还差一步，管理员点一下 Run 就好' : /bad_time/.test(m) ? '时间要在将来，一年以内' : /full/.test(m) ? '已经放满了，先拿走一样' : /too_many/.test(m) ? '今天发得太多了，过一会儿再来' : /not_there/.test(m) ? 'TA 现在不在广场，发不过去' : /bad_place/.test(m) ? '这里放不下，换个地方' : /piece|octet|size/.test(m) ? '这件东西太复杂了，换一件' : /link/.test(m) ? '链接要以 http 开头' : '没成功，过一会儿再试一次'; };

// What is saved of a thing (schema.sql: plaza_put)
export const saved = (t) => ({ id: t.id, place: t.place, x: t.x, z: t.z, r: t.r, piece: t.piece, kind: t.kind, title: t.title, text: t.text, link: t.link, ...(t.kind === 'event' && t.event ? { starts: t.event.starts, weekly: t.event.weekly, tz: zone() } : {}) });
const photoOf = (t) => (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(t.piece?.photo || '') ? t.piece.photo : '');

// A shop is one of its owner's rooms (piece.room: 'home' or the id of a scene). Its address, or '' when there is none.
export const shopRoom = (t) => (t.kind === 'shop' && /^[a-z0-9]{4,16}$/.test(t.piece?.room || '') ? t.piece.room : '');
function shopUrl(t) {
  const room = shopRoom(t), w = room && content.houses().find((x) => x.owner === t.by); if (!w) return '';
  const u = new URL(content.pageUrl('index.html', w.id), location.href); if (room !== 'home') u.searchParams.set('s', room); return u.pathname + u.search;
}

// ask: { me, admin, all(): what is in the plaza, reload(), name(u), here(): who is here now, walk(x, z), put(thing or null), move(thing), dress(), again(), unread(n) }
export function createCards(ask) {
  let box = null, stop = null;
  const shut = () => { stop?.(); stop = null; box?.remove(); box = null; };
  function open(title, ...kids) {
    shut(); const body = h('div', { class: 'pz-body' }, ...kids); box = modal(title.nodeType ? title : h('h3', {}, title), body); box.querySelector('.lg-card').classList.add('pz'); return body;
  }
  const btn = (label, fn, main = false) => h('button', { type: 'button', class: 'pn-btn' + (main ? ' pn-btn--main' : ''), onclick: fn }, label), link = (label, fn) => h('button', { type: 'button', class: 'pn-link', onclick: fn }, label);
  const doing = (b, fn) => async (e) => { const el = b || e.currentTarget; if (el.disabled) return; el.disabled = true; try { await fn(); } catch (x) { toast(why(x), 4500); } el.disabled = false; };
  const by = (u) => h('button', { type: 'button', class: 'pz-by', 'data-tap': '广场里的一个人', onclick: () => person(u) }, face(ask.name(u)), own(ask.name(u)));
  const things = (place) => ask.all().things.filter((t) => t.place === place && !t.gone), present = () => new Set(ask.here().map((p) => p.u));
  const house = (u) => content.houses().find((w) => w.owner === u), inPlaza = (u) => ask.all().people.includes(u);

  /* ---------- people ---------- */
  function members() {
    const now = present(), away = new Set(ask.all().blocked), list = content.houses().filter((w) => w.name && !away.has(w.owner)).sort((a, b) => now.has(b.owner) - now.has(a.owner) || a.name.localeCompare(b.name));
    open('社区成员板', h('p', { class: 'pz-note' }, T`${list.length} 位成员。点名字，去 TA 家看看，或者说句话。`),
      h('div', { class: 'pz-list' }, list.map((w) => h('button', { type: 'button', class: 'pz-row', 'data-tap': '广场里的一个人', onclick: () => person(w.owner) }, face(w.name), own(w.name), w.mine ? h('em', {}, '我') : now.has(w.owner) ? h('em', { class: 'on' }, '在广场') : null))),
      ask.all().blocked.length ? h('div', { class: 'pz-do' }, link('我拉黑的人', blocked)) : null);
  }
  function blocked() {
    open('我拉黑的人', h('p', { class: 'pz-note' }, '你们互相看不到对方放的东西，也不能私聊。'), h('div', { class: 'pz-list' }, ask.all().blocked.map((u) => h('div', { class: 'pz-row' }, face(ask.name(u)), own(ask.name(u)), btn('取消拉黑', async (e) => doing(e.currentTarget, async () => { await content.plaza('block', { p: u, apart: false }); await ask.reload(); ask.again(); ask.all().blocked.length ? blocked() : members(); })())))));
  }
  function person(u) {
    const w = house(u), name = ask.name(u), at = ask.here().find((p) => p.u === u && p.pos), barred = ask.all().barred.includes(u);
    if (u === ask.me) return open(own(name, 'h3'), h('p', { class: 'pz-note' }, '这是你自己。'), h('div', { class: 'pz-do' }, btn('换个样子', () => { shut(); ask.dress(); }, true), ask.carry ? btn('手上拿点什么', () => ask.carry()) : null, ask.pets ? btn('带宠物出来', () => ask.pets()) : null, h('a', { class: 'pn-btn', href: 'index.html' }, '回我的家')));
    open(own(name, 'h3'), at ? h('p', { class: 'pz-note' }, 'TA 现在就在广场上。') : null,
      h('div', { class: 'pz-do' }, w ? h('a', { class: 'pn-btn pn-btn--main', href: content.pageUrl('index.html', w.id) }, '去 TA 家') : null, inPlaza(u) ? btn('私聊', () => talk(u)) : null, ask.gift && w ? btn('送礼物', () => { shut(); ask.gift(u); }) : null, at ? btn('走过去', () => { shut(); ask.walk(at.pos.x, at.pos.z + 0.8); }) : null),
      inPlaza(u) || w ? null : h('p', { class: 'pz-note' }, 'TA 还没来过广场。'),
      ...ask.all().things.filter((t) => t.by === ask.me && t.event && !t.gone && !t.old && (isNow(t.event) || t.event.going.includes(u) || t.event.out.includes(u))).map((t) => { const out = t.event.out.includes(u); // I am the host
        return h('div', { class: 'pz-do' }, link(out ? T`让 TA 再来「${t.title}」` : T`请 TA 离开「${t.title}」`, (e) => doing(e.currentTarget, async () => { await content.plaza('out', { e: t.id, p: u, away: !out }); await ask.reload(); person(u); toast(out ? 'TA 又能来了' : '好了。活动附近的人不再听到 TA 说话，TA 也会被请到旁边', 5000); })())); }),
      h('div', { class: 'pz-do' }, link('拉黑', () => sureBlock(u)), link('举报', () => report(u, {})),
        ask.admin ? link(barred ? '让 TA 回到广场' : '请 TA 离开广场', async (e) => doing(e.currentTarget, async () => { await content.plaza('bar', { p: u, shut: !barred }); await ask.reload(); person(u); })()) : null));
  }
  function sureBlock(u) {
    open(T`拉黑 ${ask.name(u)}？`, h('p', {}, '你们会互相看不到对方的小人和放的东西，也不能私聊。TA 不会收到通知。以后可以在社区成员板里取消。'),
      h('div', { class: 'pz-do' }, btn('拉黑', async (e) => doing(e.currentTarget, async () => { await content.plaza('block', { p: u, apart: true }); await ask.reload(); ask.again(); shut(); toast('已经拉黑'); })(), true), btn('算了', () => person(u))));
  }
  function report(u, { thing = null, chat = false, about = '' }) {
    const text = h('textarea', { class: 'pn-input', rows: 3, maxlength: 300, placeholder: '发生了什么？', 'aria-label': '发生了什么？' });
    open(T`举报 ${ask.name(u)}`, h('p', { class: 'pz-note' }, chat ? '管理员会看到你写的话，和 TA 最近发给你的 4 条消息。TA 不会知道是谁举报的。' : '管理员会看到你写的话。TA 不会知道是谁举报的。'), text,
      h('div', { class: 'pz-do' }, btn('发给管理员', async (e) => { if (!text.value.trim()) return text.focus(); await doing(e.currentTarget, async () => { await content.plaza('report', { p: u, why: (about ? `${T('以物换物')} ${about}: ` : '') + text.value, thing, talk: chat }); shut(); toast('收到了，管理员会来看', 4000); })(); }, true), link('同时拉黑 TA', () => sureBlock(u))));
    text.focus();
  }

  /* ---------- Give & Gain ---------- */
  function give() {
    const all = things('give').reverse(), left = (t) => Math.max(1, Math.ceil((new Date(t.until) - Date.now()) / 864e5));
    open('Give & Gain 板', h('p', { class: 'pz-note' }, '写下你能给什么、想要什么。看到合适的，私聊 TA。'), h('button', { type: 'button', class: 'pz-plus', onclick: () => editGive() }, '＋ 写一张'),
      h('div', { class: 'pz-cards' }, all.length ? all.map((t) => {
        const a = own(t.title, 'dd'), b = own(t.text, 'dd'), mine = t.by === ask.me;
        return h('div', { class: 'pz-card' + (t.old ? ' old' : '') }, h('dl', {}, t.title ? [h('dt', {}, '我能给'), a] : null, t.text ? [h('dt', {}, '我想要'), b] : null), bilingual([a, b], { small: true }),
          h('div', { class: 'pz-do' }, by(t.by), h('small', { class: 'pz-note' }, t.old ? '已经到期，只有你看得到' : T`还有 ${left(t)} 天`)), t.old ? null : under(t, false),
          h('div', { class: 'pz-do' }, mine ? [btn(t.old ? '再放 30 天' : '改', () => editGive(t)), link('拿下来', () => gone(t, give))] : [btn('我有兴趣', () => talk(t.by, t), true), ask.admin ? link('拿下来', () => gone(t, give)) : link('举报', () => report(t.by, { thing: t.id }))]));
      }) : h('p', { class: 'pz-note' }, '还没有人写。第一张可以是你的。')));
  }
  function editGive(t = null) {
    const area = (label, v, hint, max) => { const e = h('textarea', { class: 'pn-input', rows: 2, maxlength: max, placeholder: hint }); e.value = v; return [h('label', {}, label, e), e]; };
    const [la, a] = area('我能给', t?.title || '', '比如：会修自行车', 200), [lb, b] = area('我想要', t?.text || '', '比如：想学做饭', 300);
    open(t ? '改这张卡' : '写一张', h('div', { class: 'pz-form' }, la, lb, h('p', { class: 'pz-note' }, '两样写一样也行。放 30 天，到期可以再放。这里不谈钱。'), h('div', { class: 'pz-do' }, btn('贴上去', async (e) => { if (!a.value.trim() && !b.value.trim()) return a.focus(); await doing(e.currentTarget, async () => { await content.plaza('put', { t: { id: t?.id, place: 'give', title: a.value, text: b.value } }); await ask.reload(); give(); })(); }, true), btn('取消', give))));
    a.focus();
  }
  async function gone(t, then) {
    try { await content.plaza('gone', { i: t.id, away: true }); await ask.reload(); then(); toast(t.by === ask.me ? '拿走了。7 天内能在「放东西」里放回来' : '拿走了', 4500); } catch (e) { toast(why(e), 4500); }
  }

  /* ---------- the big tree: cards and photos anybody hangs up; each hangs there to be tapped (plaza-place.js) ---------- */
  function tree(id) {
    const all = things('tree'), i = all.findIndex((t) => t.id === id), t = all[i]; if (!t) return;
    const words = t.text ? own(t.text, 'p', 'pz-text') : null, src = photoOf(t), turn = (d) => () => tree(all[(i + d + all.length) % all.length].id);
    open('树上的卡片', src ? h('img', { class: 'pz-pic', src, alt: '' }) : null, words, words ? bilingual([words], { small: true }) : null, h('div', { class: 'pz-do' }, by(t.by), h('small', { class: 'pz-note' }, day(t.at))),
      h('div', { class: 'pz-do' }, all.length > 1 ? [btn('上一张', turn(-1)), btn('下一张', turn(1))] : null, t.by === ask.me || ask.admin ? link('拿下来', () => gone(t, shut)) : null, t.by === ask.me ? null : link('举报', () => report(t.by, { thing: t.id }))), under(t));
  }
  function hangUp() {
    if (things('tree').filter((t) => t.by === ask.me).length >= 3) return toast('你挂满 3 张了，先拿下来一张', 4000);
    const text = h('textarea', { class: 'pn-input', rows: 3, maxlength: 120, placeholder: '写句话', 'aria-label': '写句话' }), seen = h('div', {}); let photo = '';
    const use = async (src) => { try { photo = await small(src, 400, 55000); seen.replaceChildren(h('img', { class: 'pz-pic sq', src: photo, alt: '' }), link('不要这张', () => { photo = ''; seen.replaceChildren(); })); } catch (e) { console.warn(e); toast('这张照片打不开，换一张', 4000); } };
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (!f) return; const u = URL.createObjectURL(f); await use(u); URL.revokeObjectURL(u); } });
    open('挂一张', h('div', { class: 'pz-form' }, h('p', { class: 'pz-note' }, '写句话，或者放张照片，挂在大树上。大家都看得到。每人能挂 3 张。'), text, seen, h('div', { class: 'pz-do' }, btn('放张照片', () => file.click()), btn('从相册选', () => showAlbum({ pick: (p) => use(p.src) })), file),
      h('div', { class: 'pz-do' }, btn('挂上去', async (e) => { if (!text.value.trim() && !photo) return text.focus(); await doing(e.currentTarget, async () => { const id = await content.plaza('put', { t: { place: 'tree', text: text.value, piece: photo ? { photo } : {} } }); await ask.reload(); shut(); ask.showCard(id); toast('挂上去了，在树上能看到', 3500); })(); }, true), btn('取消', () => shut()))));
    text.focus();
  }

  /* ---------- the community center: about 串门 itself ---------- */
  function center() {
    const all = things('center').reverse();
    open('社区公告', h('p', { class: 'pz-note' }, '和串门有关的事：线下活动、新功能、通知。'), ask.admin ? h('button', { type: 'button', class: 'pz-plus', onclick: () => edit({ place: 'center' }, center) }, '＋ 写公告') : null,
      h('div', { class: 'pz-cards' }, all.length ? all.map((t) => { const a = own(t.title, 'b'), b = own(t.text, 'p', 'pz-text'); return h('div', { class: 'pz-card' }, a, b, bilingual([a, b], { small: true }), out(t.link), under(t, false), h('div', { class: 'pz-do' }, h('small', { class: 'pz-note' }, day(t.at)), t.by === ask.me ? link('改', () => edit(t, center)) : null, ask.admin ? link('拿下来', () => gone(t, center)) : null)); }) : h('p', { class: 'pz-note' }, '现在还没有公告。')));
  }
  const out = (url) => { const u = safeUrl(url, { mail: false }); if (!/^https?:/i.test(u)) return null; let host = u; try { host = new URL(u).hostname; } catch { return null; } return h('a', { class: 'pn-btn', href: u, target: '_blank', rel: 'noopener noreferrer nofollow', 'data-tap': '广场东西里的链接' }, own(host + ' ↗')); };

  const enter = (t) => { const to = shopUrl(t); if (to) { sessionStorage.setItem('cm-shop', shopRoom(t)); location.href = to; } return !!to; }; // a tap on somebody's shop

  /* ---------- a thing somebody put up ---------- */
  function thing(t) {
    const mine = t.by === ask.me, title = own(t.title || T(KIND_NAMES[t.kind] || String(t.piece?.name || '物品')), 'h3'), words = t.text ? own(t.text, 'p', 'pz-text') : null;
    const e = t.kind === 'event' ? t.event : null, coming = e?.going.includes(ask.me), away = e?.out.includes(ask.me);
    const body = open(title, t.kind && t.kind !== 'words' ? h('p', { class: 'pz-note' }, KIND_NAMES[t.kind]) : null, e ? own(when(e), 'p', 'pz-when') : null, e ? h('p', { class: 'pz-note' }, isNow(e) ? (new Date(e.starts) > Date.now() ? '马上开始。走到它旁边，就能一起聊天。' : '正在进行。走到它旁边，就能一起聊天。') : '时间是按你这边算的。') : null, words, bilingual([title, words], { small: true }), shopUrl(t) ? h('a', { class: 'pn-btn pn-btn--main pz-enter', href: shopUrl(t), 'data-tap': '进店逛逛', onclick: () => sessionStorage.setItem('cm-shop', shopRoom(t)) }, mine ? '进我的店' : '进店逛逛') : null, out(t.link), t.kind === 'board' ? [heart('card|' + t.id, { plaza: true }), board(t)] : null, h('div', {}, by(t.by)), e ? eventMore(t, e, mine) : null,
      (() => { const more = ask.offers?.(t) || []; return more.length ? h('div', { class: 'pz-do' }, more) : null; })(),
      h('div', { class: 'pz-do' }, mine ? [btn('改内容', () => edit(t, (n) => (n ? thing(n) : shut()))), btn('挪一挪', () => { shut(); ask.move(t); }), t.kind === 'shop' ? btn(t.piece?.shop ? '换外观' : '换成店面', () => ask.look(t)) : null, link('拿走', () => gone(t, shut))]
        : [e ? (away ? h('p', { class: 'pz-note' }, '主办人请你先不要参加这个活动。') : btn(coming ? '不去了' : '我要来', (x) => doing(x.currentTarget, async () => { await content.plaza('go', { e: t.id, coming: !coming }); await ask.reload(); again(t); if (!coming) toast('记下了。开始前一天内打开串门，会提醒你', 4500); })(), !coming)) : null, e ? btn('问主办人', () => talk(t.by, t)) : btn(t.kind === 'event' ? '我想参加' : '我有兴趣', () => talk(t.by, t), t.kind !== 'board' && !shopUrl(t)), ask.admin ? link('拿走', () => gone(t, shut)) : null, link('举报', () => report(t.by, { thing: t.id }))]), ...(t.kind === 'board' ? [] : [under(t)].filter(Boolean)));
    return body;
  }
  const again = (t) => { const now = ask.all().things.find((x) => x.id === t.id); if (now) thing(now); else shut(); };
  function eventMore(t, e, mine) {
    return h('div', { class: 'pz-form' }, e.going.length ? h('div', {}, h('p', { class: 'pz-note' }, T`${e.going.length} 位要来`), h('div', { class: 'pz-do' }, e.going.slice(0, 40).map(by))) : null,
      e.code ? h('div', { class: 'pz-do' }, btn('复制邀请链接', () => copyLink(t), mine), btn('海报', () => showPoster(t)), btn('加到日历', () => toCalendar(t))) : null,
      e.code ? h('p', { class: 'pz-note' }, e.left ? T`没有账号的朋友，点开链接就能注册进来，还有 ${e.left} 个新人名额。` : '新人名额用完了，已经是成员的还能来。') : null);
  }
  async function showPoster(t) {
    const at = h('div', { class: 'pz-form' }, h('p', { class: 'pz-note' }, '正在画海报…')), body = open('海报', at);
    try {
      const blob = await poster(t, ask.name(t.by), ask.picture), url = URL.createObjectURL(blob), [label, fn] = posterKeys(blob); if (!body.isConnected) return;
      at.replaceChildren(h('img', { class: 'pz-poster', src: url, alt: t.title }), h('p', { class: 'pz-note' }, '扫上面的码就能打开活动。手机上也可以长按图片保存。'), h('div', { class: 'pz-do' }, btn(label, fn, true), btn('返回', () => again(t))));
    } catch (e) { console.warn(e); at.replaceChildren(h('p', {}, '海报没画出来，再试一次')); }
  }
  // 点赞 and comments under everything that is put up here. open: the comments are there at once, else after a tap (in a list of cards).
  function under(t, open = true) {
    if (!canLike()) return null;
    const n = (ask.all().things.find((x) => x.id === t.id) || t).lines, at = h('div', { class: 'pz-under' }), row = h('div', { class: 'pz-do' }, heart('card|' + t.id, { plaza: true }));
    if (Array.isArray(n)) { // the database knows comments under everything
      if (open) at.append(board(t)); else row.append(h('button', { type: 'button', class: 'pn-link', onclick: (e) => { e.currentTarget.remove(); at.append(board(t)); } }, n.length ? T`评论 ${n.length}` : T('写评论')));
    }
    at.prepend(row); return at;
  }
  function board(t) {
    const talk = t.kind !== 'board', hintText = talk ? '写评论……' : '写一句';
    const list = h('div', { class: 'pz-lines' }), box2 = h('input', { class: 'pn-input', maxlength: 200, placeholder: hintText, 'aria-label': hintText, autocomplete: 'off', enterkeyhint: 'send' });
    const paint = () => { const now = ask.all().things.find((x) => x.id === t.id) || t; list.replaceChildren(...((now.lines || []).length ? now.lines.map((l) => { const p = h('p', {}, own(ask.name(l.by), 'b'), own(l.text)); return h('div', { class: 'pz-line' }, p, heart('line|' + l.id, { plaza: true, small: true }), l.by === ask.me || t.by === ask.me || ask.admin ? h('button', { type: 'button', 'aria-label': '擦掉这一句', title: '擦掉这一句', onclick: (e) => doing(e.currentTarget, async () => { await content.plaza('line_drop', { l: l.id }); await ask.reload(); paint(); })() }, '×') : null); }) : talk ? [] : [h('p', { class: 'pz-note' }, '还没有人写。')])); list.scrollTop = list.scrollHeight; };
    const send = h('button', { type: 'submit', class: 'pn-btn pn-btn--main' }, talk ? '发送' : '写上去'); setTimeout(paint);
    return h('div', { class: 'pz-form' }, list, h('form', { class: 'pz-send', onsubmit: (e) => { e.preventDefault(); if (box2.value.trim()) doing(send, async () => { await content.plaza('line', { i: t.id, t: box2.value }); box2.value = ''; await ask.reload(); paint(); })(); } }, box2, send));
  }
  async function openRoom(id) { // as its owner, whatever I look at my house as; read again, it may have changed meanwhile
    const was = content.isOwner(); if (!was) content.setOwner(true);
    try { await content.saveScenes(content.withLevel(await content.loadScenes(), id, 'all')); } finally { if (!was) content.setOwner(false); }
  }
  // What a tap on it does. t: an existing one, or a new one that already has its piece and its place. then(saved thing or null)
  function edit(t, then) {
    let kind = t.kind || null; const news = t.place === 'center', isBoard = t.piece?.kind === 'board'; if (isBoard && !t.id) kind = 'board'; const isShop = !!t.piece?.shop; if (isShop) kind = 'shop';
    const title = h('input', { class: 'pn-input', maxlength: news ? 80 : 40, value: t.title || '' }), text = h('textarea', { class: 'pn-input', rows: 4, maxlength: 600 }), url = h('input', { class: 'pn-input', type: 'url', maxlength: 300, placeholder: 'https://', value: t.link || '' }); text.value = t.text || '';
    const starts = h('input', { class: 'pn-input', type: 'datetime-local', value: t.event ? forInput(t.event.starts) : forInput() }), weekly = h('input', { type: 'checkbox' }); weekly.checked = !!t.event?.weekly; const time = h('div', { class: 'pz-form' }, h('label', {}, '什么时候开始', starts), h('label', { class: 'pz-check' }, weekly, h('span', {}, '每周这个时间都有')));
    // A shop: which of my rooms it is. Whoever taps the thing gets there.
    let room = shopRoom(t), scenes = null; const pick = h('div', { class: 'su-chips' }), said = h('p', { class: 'pz-note' }), where = h('div', { class: 'pz-form' }, h('p', { class: 'pz-label' }, '店开在哪间房间？别人点一下就能进去'), pick, said), rooms = () => [['home', T`${content.memberName()}的家`], ...scenes.list.filter((s) => !s.off).map((s) => [s.id, s.name])];
    const paintRooms = () => {
      if (!scenes) return; if (room && !rooms().some(([id]) => id === room)) room = '';
      pick.replaceChildren(...rooms().map(([id, name]) => { const b = h('button', { type: 'button', class: 'su-chip' + (id === room ? ' on' : ''), 'aria-pressed': String(id === room), onclick: () => { room = id; if (!title.value.trim()) title.value = name.slice(0, 40); paintRooms(); } }); b.textContent = name; return b; }),
        h('button', { type: 'button', class: 'su-chip pz-new', onclick: () => { if (content.sceneCount(scenes) >= content.maxRooms()) return toast('你的房间满了。先删掉一间不要的，或者选一间现有的', 5000); if (confirm(T('先回家搭一间新的？搭好以后，再回广场把东西放下。'))) { content.setOwner(true); location.href = content.sceneUrl('new', '', 'setup'); } } }, '＋ 新搭一间'));
      said.textContent = !room ? '' : content.levelOf(scenes, room) === 'all' ? T('这间大家都能进。') : T('这间现在不是所有人都能进。放好以后，它会对所有人开放。');
    };
    content.loadScenes().then((s) => { scenes = s; paintRooms(); }).catch((e) => { console.warn(e); said.textContent = T('房间没读出来，关掉再打开试试'); });
    const HINT = { event: '做什么？比如：在树下喝茶，聊聊最近看的书', shop: '你的店是做什么的？', words: '想说什么？', board: '想让大家聊什么？' };
    const chips = h('div', { class: 'su-chips' }), more = h('div', { class: 'pz-form' });
    const paint = () => {
      chips.replaceChildren(...[[null, '只是摆着'], ...Object.entries(KIND_NAMES)].filter(([k]) => !(isBoard && k === null)).map(([k, name]) => h('button', { type: 'button', class: 'su-chip' + (k === kind ? ' on' : ''), 'aria-pressed': String(k === kind), onclick: () => { kind = k; paint(); } }, name)));
      more.hidden = !news && !kind; time.hidden = news || kind !== 'event'; where.hidden = news || kind !== 'shop'; text.placeholder = T(news ? '写什么？' : HINT[kind] || '');
    };
    paint(); let done = false; const pieceWith = (r) => { if (!t.piece) return t.piece; const { room: _, ...p } = t.piece; return r ? { ...p, room: r } : p; };
    const save = btn(t.id ? '保存' : news ? '贴上去' : '放好了', async (e) => {
      if ((news || kind) && !title.value.trim()) return title.focus();
      if (!news && kind === 'event' && !starts.value) return starts.focus(); if (!news && kind === 'shop' && !room && scenes) return toast('先选店开在哪间房间', 3500); let l = url.value.trim(); if (l && !/^https?:\/\//i.test(l)) l = 'https://' + l;
      await doing(e.currentTarget, async () => {
        const plain = !news && !kind, n = { id: t.id, place: t.place, x: t.x, z: t.z, r: t.r, piece: pieceWith(kind === 'shop' ? room : ''), kind: news ? null : kind, title: plain ? '' : title.value, text: plain ? '' : text.value, link: plain ? '' : l, ...(!news && kind === 'event' ? { starts: t.event && starts.value === forInput(t.event.starts) ? t.event.starts : new Date(starts.value).toISOString(), weekly: weekly.checked, tz: zone() } : {}) };
        const id = await content.plaza('put', { t: n }); done = true;
        if (n.piece?.room && scenes && content.levelOf(scenes, room) !== 'all') try { await openRoom(room); } catch (x) { console.warn(x); toast('店放好了，但是房间还没对大家开放。回家点房间名字旁边的 ⋯ ，选「所有人」', 7000); }
        await ask.reload(); shut(); then(ask.all().things.find((x) => x.id === id) || null);
      })();
    }, true);
    open(news ? '公告' : isShop ? '我的店' : '别人点它，会看到什么？', news || isShop ? null : chips, more, h('div', { class: 'pz-do' }, save, btn('取消', () => shut())));
    more.append(where, h('label', {}, isShop ? '店名' : '标题', title), time, h('label', {}, '内容（可以不写）', text), h('label', {}, '链接（可以不写）', url));
    stop = () => { if (!done && !t.id) then(null); }; const mine = box; new MutationObserver((_, o) => { if (!mine.isConnected) { o.disconnect(); if (box === mine) { stop?.(); stop = null; box = null; } } }).observe(document.body, { childList: true });
  }

  /* ---------- private talks ---------- */
  const read = () => content.plaza('talks_mine');
  async function talks() {
    const list = h('div', { class: 'pz-list' }, h('p', { class: 'pz-note' }, '正在打开…')); open('私信', list);
    let all = []; try { all = await read(); } catch (e) { list.replaceChildren(h('p', { class: 'pz-note' }, why(e))); return; }
    const who = new Map(); for (const m of all) { const w = who.get(m.p) || { n: 0 }; w.last = m; if (!m.mine && !m.seen) w.n++; who.set(m.p, w); }
    list.replaceChildren(...(who.size ? [...who].sort((a, b) => new Date(b[1].last.at) - new Date(a[1].last.at)).map(([u, w]) => h('button', { type: 'button', class: 'pz-row', 'data-tap': '一段私信', onclick: () => talk(u) }, face(ask.name(u)), h('span', {}, own(ask.name(u), 'b'), own(w.last.text, 'small')), w.n ? own(w.n, 'i', 'pz-n') : h('em', {}, day(w.last.at)))) : [h('p', { class: 'pz-note' }, '还没有私信。点一个人，或者在他们放的东西上点「我有兴趣」，就能聊。')]));
  }
  function talk(u, about = null) {
    const list = h('div', { class: 'pz-talk', role: 'log' }), box2 = h('input', { class: 'pn-input', maxlength: 1000, placeholder: '写点什么', 'aria-label': '写点什么', autocomplete: 'off', enterkeyhint: 'send' }), send = h('button', { type: 'submit', class: 'pn-btn pn-btn--main' }, '发送');
    const said = about && (about.title || about.text); let last = '';
    const topicNow = said ? h('p', { class: 'pz-note' }, T('关于：'), own(said.slice(0, 80))) : null;
    const body = open(own(ask.name(u), 'h3'), h('p', { class: 'pz-note' }, '只有你们两个看得到。'), list, topicNow,
      h('form', { class: 'pz-send', onsubmit: (e) => { e.preventDefault(); const s = box2.value.trim(); if (s) doing(send, async () => { await content.plaza('say', { p: u, t: s, about: about?.id || null }); about = null; topicNow?.remove(); box2.value = ''; await paint(); })(); } }, box2, send),
      h('div', { class: 'pz-do' }, link('看看 TA', () => person(u)), link('拉黑', () => sureBlock(u)), link('举报', () => report(u, { chat: true }))));
    async function paint() {
      let all; try { all = (await read()).filter((m) => m.p === u); } catch (e) { console.warn(e); return; }
      if (!list.isConnected) return; const as = String(all.length) + all.at(-1)?.at; if (as === last) return; last = as;
      const kids = []; let was = 0, topic = '';
      for (const m of all) { const at = +new Date(m.at); if (at - was > 36e5) kids.push(own(day(m.at), 'small')); was = at; if (m.about && m.about !== topic) kids.push(h('small', {}, T('关于：'), own(m.about))); topic = m.about || topic; const p = own(m.text, 'p', m.mine ? 'mine' : ''); kids.push(p); if (!m.mine) kids.push(bilingual(p, { small: true })); }
      list.replaceChildren(...(kids.length ? kids : [h('small', {}, '打个招呼吧。')])); list.scrollTop = list.scrollHeight;
      if (all.some((m) => !m.mine && !m.seen)) content.plaza('seen', { p: u }).then(() => ask.unread(), () => {});
    }
    paint(); const timer = setInterval(() => (body.isConnected ? !document.hidden && paint() : clearInterval(timer)), 5000); stop = () => clearInterval(timer); if (matchMedia('(hover: hover)').matches) box2.focus();
  }
  return { by, doing, report, why, tree, hangUp, enter, again, open, shut, members, give, center, thing, person, edit, talks, talk, gone, btn, link, own, isOpen: () => !!box?.isConnected };
}
