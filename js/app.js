// Start: log in, then show the square (#) or a world (#w/<world>/<place>).
import { h, toast } from './dom.js';
import { createStage } from './stage.js';
import { openSheet, closeSheet, field, input, area, btn, busy } from './ui.js';
import { plazaView, ROOFS } from './plaza.js';
import { placeView } from './place-view.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id), el = $('view');
let stage, view = null, turn = 0;
const go = (hash, force) => { if (location.hash === '#' + hash || (!hash && !location.hash)) { if (force) route(); } else location.hash = hash; };

async function route() {
  const t = ++turn; view?.dispose(); view = null; closeSheet();
  $('top').hidden = !store.me(); $('gate').hidden = !!store.me();
  if (!store.me()) { el.replaceChildren(); return gate(); }
  const [kind, world, place] = location.hash.slice(1).split('/'), ctx = { stage, el, go }, opt = { alive: () => t === turn };
  try {
    const v = kind === 'w' && world ? await placeView(ctx, world, place, opt) : await plazaView(ctx, opt);
    if (t === turn) view = v; else v?.dispose();
  } catch (e) { console.error(e); if (t === turn) el.replaceChildren(h('div', { class: 'empty' }, h('p', {}, e.message || '出错了'), btn('再试一次', route, 'main'))); }
}

/* ---------- the door: log in, or join ---------- */
async function gate(mode = 'in') {
  const box = $('gate-body'), known = await store.accounts();
  const name = input('', { maxlength: 20, placeholder: '大家怎么叫你', autocomplete: 'nickname' });
  const enter = () => { if (location.hash) { history.replaceState(null, '', location.pathname + location.search); } route(); };
  if (!store.isCloud) {
    const make = btn('进来看看', () => busy(make, async () => { if (!name.value.trim()) return toast('先写个名字'); await store.join({ name: name.value.trim() }); enter(); }), 'main wide');
    return box.replaceChildren(h('p', { class: 'trial' }, '本机试玩：不用注册，东西只存在这个浏览器里，别人看不到。'),
      ...(known.length ? [h('div', { class: 'chips' }, known.map((a) => h('button', { type: 'button', class: 'chip', onclick: async () => { await store.signIn(a); enter(); } }, a.name)))] : []), field(known.length ? '再加一个人试试' : '你的名字', name), make);
  }
  const code = input('', { placeholder: '朋友发给你的', autocapitalize: 'characters' });
  if (known.length) { // logged in, but not joined yet
    const join = btn('进村', () => busy(join, async () => { if (!name.value.trim()) return toast('先写个名字'); await store.join({ code: code.value, name: name.value.trim() }); enter(); }), 'main wide');
    return box.replaceChildren(h('p', {}, '还差一步：填邀请码。'), field('邀请码', code), field('你的名字', name), join, btn('换个账号', async () => { await store.signOut(); gate(); }, 'plain'));
  }
  const email = input('', { type: 'email', autocomplete: 'email' }), pass = input('', { type: 'password', autocomplete: mode === 'in' ? 'current-password' : 'new-password', minlength: 8 });
  const ok = btn(mode === 'in' ? '进门' : '进村', () => busy(ok, async () => {
    const who = { email: email.value.trim(), password: pass.value };
    if (mode === 'in') await store.signIn(who);
    else {
      if (!name.value.trim() || !code.value.trim()) return toast('邀请码和名字都要填');
      if (pass.value.length < 8) return toast('密码至少 8 位');
      await store.signUp(who); try { await store.join({ code: code.value, name: name.value.trim() }); } catch (e) { toast(e.message, 4500); return gate(); }
    }
    if (store.me()) enter(); else gate();
  }), 'main wide');
  box.replaceChildren(...(mode === 'in' ? [] : [field('邀请码', code), field('你的名字', name)]), field('邮箱', email), field('密码', pass, mode === 'in' ? null : '至少 8 位。记好它，忘了要找管理员'), ok, btn(mode === 'in' ? '第一次来？我有邀请码' : '我有账号，直接进门', () => gate(mode === 'in' ? 'new' : 'in'), 'plain'));
}

/* ---------- me ---------- */
async function meSheet() {
  const me = store.me(), w = (await store.worlds()).find((x) => x.id === me.world);
  const name = input(w.name, { maxlength: 20 }), intro = area(w.intro, { rows: 2, maxlength: 100, placeholder: '一句话介绍这里' }); let roof = w.roof || ROOFS[0];
  const dots = h('div', { class: 'swatches' }), paint = () => dots.replaceChildren(...ROOFS.map((c) => h('button', { type: 'button', class: c === roof ? 'on' : '', 'aria-label': c, style: { background: c }, onclick: () => { roof = c; paint(); } }))); paint();
  const save = btn('保存', () => busy(save, async () => { await store.saveWorld({ ...w, name: name.value.trim() || w.name, intro: intro.value.trim(), roof }); closeSheet(); route(); }), 'main wide');
  const inv = h('div', { class: 'invite' });
  const showInv = (i) => inv.replaceChildren(h('small', {}, '邀请码（只有管理员看得到）'), h('b', {}, i ? i.code : '没有'), h('small', {}, i ? `还能用 ${i.uses_left} 次` : ''), btn('换一个新的', async (e) => busy(e.currentTarget, async () => showInv(await store.newInvite())), 'plain'));
  openSheet('我', [h('p', {}, '你是 ', h('b', {}, me.name)), field('家的名字', name), field('介绍', intro), field('屋顶颜色', dots), save, store.isCloud && me.admin ? inv : null, btn(store.isCloud ? '退出' : '换个人试玩', async () => { await store.signOut(); closeSheet(); route(); }, 'plain')]);
  if (store.isCloud && me.admin) store.invite().then(showInv).catch(() => {});
}

$('to-plaza').addEventListener('click', () => go('', true));
$('to-home').addEventListener('click', () => go('w/' + store.me().world, true));
$('to-me').addEventListener('click', () => meSheet().catch((e) => toast(e.message)));
try {
  stage = createStage($('stage'));
  await store.init();
  addEventListener('hashchange', route);
  await route();
  window.__app = { stage, store }; // for test/run.js
} catch (e) { console.error(e); $('gate').hidden = false; $('gate-body').replaceChildren(h('p', {}, '打不开：' + (e.message || e)), btn('再试一次', () => location.reload(), 'main')); }
document.body.classList.add('ready');
