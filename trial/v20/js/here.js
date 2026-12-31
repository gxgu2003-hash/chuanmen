// Below on the left of a place: 第一视角, how many people are here, and the talk. The talk is live only: whoever comes later does not see it.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { MAX_SAY } from './live.js';
import { lookLabel } from './features.js';

const STAYS = 45000;
// say(text) → false when it was not sent · eyes: null where there is no 第一视角
export function createHere({ cap, shut, say, eyes = null, shoot = null, stars = null, inPage = false }) { // inPage: a place without little people
  const log = h('div', { class: 'hr-log', role: 'log', 'aria-live': 'polite' });
  const see = eyes && h('button', { type: 'button', class: 'hr-btn', 'data-tap': '第一视角', onclick: eyes }, '第一视角');
  const cam = shoot && h('button', { type: 'button', class: 'hr-btn hr-cam', onclick: shoot }, '拍立得');
  const what = stars && h('button', { type: 'button', class: 'hr-btn hr-stars', 'data-tap': lookLabel(), title: '看看哪些东西能点开', onclick: stars }, h('i', { 'aria-hidden': 'true' }, '✦'), h('span', {}, lookLabel()));
  const count = h('button', { type: 'button', class: 'hr-btn hr-count', hidden: true, 'aria-expanded': 'false', onclick: () => { names.hidden = !names.hidden; count.setAttribute('aria-expanded', String(!names.hidden)); } });
  const names = h('div', { class: 'hr-names', hidden: true });
  const box = h('input', { class: 'hr-text', type: 'text', maxlength: MAX_SAY, placeholder: '说句话，在场的人都能看到', 'aria-label': '说句话，在场的人都能看到', enterkeyhint: 'send', autocomplete: 'off' });
  const form = h('form', { class: 'hr-form', hidden: true, onsubmit: (e) => { e.preventDefault(); if (!box.value.trim()) return; if (say(box.value)) box.value = ''; else toast('说得太快了，等几秒再发', 2500); } }, box, h('button', { type: 'submit', class: 'hr-send', 'data-tap': '在房间里说话' }, '发送'));
  const el = h('div', { class: 'hr' }, log, names, h('div', { class: 'hr-row' }, see, cam, what, count, form));
  document.body.append(el);
  function line(cls, ...kids) {
    const p = h('p', { class: cls }, ...kids); log.append(p);
    while (log.children.length > 6) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    setTimeout(() => p.remove(), STAYS);
  }
  let full = false;
  const plain = (text) => { const s = document.createElement('span'); s.textContent = text; return s; }; // what somebody wrote is never taken for interface text
  return {
    set(more) { ({ cap, shut } = more); log.replaceChildren(); names.hidden = true; }, // another place, on the same page
    people(list, me) {
      const alone = list.length < 2;
      count.hidden = alone || shut; count.textContent = T`${list.length} 人在这里`; if (alone) names.hidden = true;
      names.replaceChildren(...list.map((p) => h('div', {}, plain(p.name || T('访客')), p.me ? h('small', {}, '我') : p.owner ? h('small', {}, '主人') : !p.inside && !inPage ? h('small', {}, '在看') : null, p.where ? h('small', {}, plain('· ' + p.where)) : null)), inPage ? '' : h('small', {}, T`最多同时 ${cap} 位客人有小人`));
      form.hidden = alone || shut || !content.isMember();
      const now = !inPage && !!me && !me.inside && content.isMember() && !alone;
      if (now && !full) line('hr-note', '这里人满了。你可以先看着，有人离开，你的小人就会进来');
      full = now;
    },
    news: (p) => line('hr-note', T`${p.name || T('访客')} 来了`),
    gone: (name) => line('hr-note', T`${name || T('访客')} 走了`),
    said: (m) => line(m.mine ? 'hr-mine' : '', h('b', {}, plain(m.name)), plain(m.text)),
    eyes(on) { if (see) { see.classList.toggle('on', on); see.textContent = T(on ? '回到平常视角' : '第一视角'); } },
  };
}
