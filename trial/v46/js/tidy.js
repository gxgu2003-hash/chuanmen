// A small screen, so few buttons: the rest waits behind 更多, at the top and at the bottom, and 只看画面 puts all of them away (css/tidy.css; only up to 760px wide).
// Nothing is moved or built twice, a class on <body> says what is open: tidy-top, tidy-tools, tidy-none. main.js and plaza.js mount it once the row of here.js is there.
import { h } from './dom.js';
import { T } from './i18n.js';

const body = document.body, $ = (s) => document.querySelector(s), is = (c) => body.classList.contains(c);
export function mountTidy() {
  body.classList.add('tidy');
  const n = h('i', { hidden: true }, '0'), word = h('span', {}, '更多'), upWord = h('span', {}, '更多');
  const tools = h('button', { type: 'button', class: 'hr-btn td-tools', 'data-tap': '下面的更多', onclick: () => set('tidy-tools', !is('tidy-tools')) }, word, n);
  const up = h('button', { type: 'button', class: 'td-up', 'data-tap': '上面的更多', onclick: () => set('tidy-top', !is('tidy-top')) }, upWord);
  const clear = h('button', { type: 'button', class: 'hr-btn td-clear', onclick: () => { set('tidy-tools', false); set('tidy-top', false); set('tidy-none', true); back.focus(); } }, '只看画面');
  const back = h('button', { type: 'button', class: 'hr-btn td-back', onclick: () => set('tidy-none', false) }, '显示按钮');
  function set(c, on) {
    body.classList.toggle(c, on); if (on && c !== 'tidy-none') body.classList.remove(c === 'tidy-top' ? 'tidy-tools' : 'tidy-top'); // one at a time
    for (const [b, w, k] of [[tools, word, 'tidy-tools'], [up, upWord, 'tidy-top']]) { w.textContent = T(is(k) ? '收回去' : '更多'); b.setAttribute('aria-expanded', String(is(k))); }
    count();
  }
  const bar = $('#owner-bar'), row = $('.hr-row'), nav = $('.hud-nav');
  function count() { const k = bar ? [...bar.querySelectorAll('i')].reduce((s, i) => s + (+i.textContent || 0), 0) : 0; n.textContent = k; n.hidden = !k || is('tidy-tools') || !is('owner'); } // what waits in the bar for the owner
  row.prepend(tools); row.insertBefore(clear, row.querySelector('.hr-ready')); if (nav.children.length > 3) nav.append(up); else nav.classList.add('td-few'); /* the plaza has two buttons there */ body.append(back);
  if (bar) { new MutationObserver(count).observe(bar, { subtree: true, childList: true, characterData: true }); new ResizeObserver(() => body.style.setProperty('--bar', bar.offsetHeight + 'px')).observe(bar); }
  // What was asked for is there now: the rest goes away again. The list of names and the clock are looked at, they stay.
  addEventListener('click', (e) => {
    const b = e.target.closest?.('button, a'); if (b === tools || b === up) return;
    if (is('tidy-top') && b?.closest('.hud-nav')) set('tidy-top', false);
    if (is('tidy-tools') && b && (b.closest('#owner-bar') || (b.closest('.hr-row') && !b.matches('.hr-count, .hr-send, .hr-plus, .hr-chip')))) set('tidy-tools', false);
  });
  addEventListener('pointerdown', (e) => { if (e.target.tagName === 'CANVAS') { set('tidy-top', false); set('tidy-tools', false); } });
  set('tidy-tools', false);
}
// The guide asks which buttons there are (main.js: openGuide): for a moment all of them are on show. → a function that puts it back
export function spread() { if (!is('tidy')) return () => {}; const was = body.className; body.classList.remove('tidy', 'tidy-none'); return () => { body.className = was; }; }
