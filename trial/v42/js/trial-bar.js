// The little sign on every page of the trial version (trial.js): what this is, what is being tried out, and for the admin a button beside each thing that
// puts it on the real site, or takes it back (features.js).
import { h, toast } from './dom.js';
import { FEATURES, isLive } from './features.js';

export async function mountTrialBar(admin) {
  const real = () => { const u = new URL(location.href); u.pathname = u.pathname.replace(/\/trial\/(v\d+\/)?/, '/'); return u.href; };
  function thing([id, name, what]) {
    const on = isLive(id);
    const go = async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { await (await import('./content.js')).setFeature(id, !on); toast(on ? '收回来了，正式版回到原来的样子' : '发布了。大家刷新正式版就能看到', 5000); } catch (err) { console.warn(err); b.disabled = false; return toast(/set_feature|PGRST202/.test(err.message) ? '数据库还没更新，先去点一次 Run' : '没成功，再试一次', 6000); }
      row.replaceWith(thing([id, name, what]));
    };
    const row = h('div', { class: 'tb-thing' }, h('div', {}, h('b', {}, name), h('p', {}, what)), admin ? h('div', { class: 'tb-do' }, on ? h('small', {}, '✓ 已发布') : null, h('button', { type: 'button', class: on ? 'pn-link' : 'pn-btn pn-btn--main', 'data-tap': on ? '收回一个功能' : '发布一个功能', onclick: go }, on ? '收回' : '发布')) : null);
    return row;
  }
  function open() {
    const close = () => box.remove();
    const box = h('div', { class: 'tb-back', onclick: (e) => { if (e.target === box) close(); } }, h('div', { class: 'tb-card', role: 'dialog', 'aria-modal': 'true' },
      h('button', { type: 'button', class: 'tb-x', 'aria-label': '关闭', onclick: close }, '×'),
      h('h3', {}, '这是试用版'),
      h('p', {}, '这里是你真的家。在这里改的，正式版也一起变，大家看到的都一样。第一次改之前的样子都替你留了一份。用 AI 会算进真的额度。'),
      h('b', {}, admin ? '在试的功能，喜欢哪个就发布哪个' : '在试的功能'), h('div', { class: 'tb-things' }, FEATURES.map(thing)),
      h('div', { class: 'tb-row' }, h('a', { class: 'pn-btn', href: real() }, '看正式版'))));
    document.body.append(box);
  }
  document.body.append(h('button', { type: 'button', class: 'tb-sign', onclick: open }, '试用版'));
  if (!sessionStorage.getItem('cm-trial-said')) { sessionStorage.setItem('cm-trial-said', '1'); setTimeout(() => toast('这是试用版。你在这里改的都是真的，正式版也一起变', 5000), 3500); }
}
