// Below on the left of a place: 第一视角, how many people are here, and the talk. The talk is live only: whoever comes later does not see it.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { MAX_SAY, MAX_PHOTO } from './live.js';
import { isOn, lookLabel } from './features.js';

// A photo small enough to travel with what is said, as a JPEG written as text
async function jpegText(file, side, most) {
  const url = URL.createObjectURL(file); try {
    const img = new Image(); img.src = url; await img.decode(); let out = '';
    for (const big of [side, side * 0.75, side * 0.5]) {
      const k = Math.min(1, big / Math.max(img.naturalWidth, img.naturalHeight)), c = h('canvas', { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.82, 0.68, 0.5]) { out = c.toDataURL('image/jpeg', q); if (out.length <= most) return out; }
    }
    throw new Error('photo too big');
  } finally { URL.revokeObjectURL(url); }
}
const STAYS = 45000, PHOTO_STAYS = 180000;
// say(text, photo) → false when it was not sent · eyes: null where there is no 第一视角
export function createHere({ cap, shut, say, eyes = null, shoot = null, stars = null, mic = null, hear = null, inPage = false }) { // inPage: a place without little people
  const log = h('div', { class: 'hr-log', role: 'log', 'aria-live': 'polite' });
  const see = eyes && h('button', { type: 'button', class: 'hr-btn', 'data-tap': '第一视角', onclick: eyes }, '第一视角');
  const cam = shoot && h('button', { type: 'button', class: 'hr-btn hr-cam', onclick: shoot }, '拍立得');
  const what = stars && h('button', { type: 'button', class: 'hr-btn hr-stars', 'data-tap': lookLabel(), title: '看看哪些东西能点开', onclick: stars }, h('i', { 'aria-hidden': 'true' }, '✦'), h('span', {}, lookLabel()));
  const talk = mic && h('button', { type: 'button', class: 'hr-btn hr-mic', 'data-tap': '开麦', 'aria-pressed': 'false', hidden: true, onclick: mic }, '开麦'), who = mic && document.createElement('span'), ear = mic && h('button', { type: 'button', class: 'hr-ear', 'data-tap': '听人说话', onclick: hear }, '听'), heard = mic && h('div', { class: 'hr-heard', hidden: true }, h('i', { 'aria-hidden': 'true' }), who, ear);
  const count = h('button', { type: 'button', class: 'hr-btn hr-count', hidden: true, 'aria-expanded': 'false', onclick: () => { names.hidden = !names.hidden; count.setAttribute('aria-expanded', String(!names.hidden)); } });
  const names = h('div', { class: 'hr-names', hidden: true });
  const box = h('input', { class: 'hr-text', type: 'text', maxlength: MAX_SAY, placeholder: '说句话，在场的人都能看到', 'aria-label': '说句话，在场的人都能看到', enterkeyhint: 'send', autocomplete: 'off' });
  // ＋: a photo of what I am doing, eating or drinking. It is made small here, and like all talk it is kept nowhere.
  let photo = ''; const plus = isOn('chatphoto') ? h('button', { type: 'button', class: 'hr-plus', 'aria-label': '发照片', 'data-tap': '在聊天里发照片', onclick: () => file.click() }, '＋') : null, ready = h('div', { class: 'hr-ready', hidden: true });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (!f) return; try { choose(await jpegText(f, 720, MAX_PHOTO)); } catch (e) { console.warn(e); toast('这张照片打不开，换一张', 3500); } } });
  function choose(src) {
    photo = src; ready.hidden = !src; if (!src) return ready.replaceChildren();
    const start = (label, words) => h('button', { type: 'button', class: 'hr-chip', onclick: () => { box.value = T(words); box.focus(); } }, label);
    ready.replaceChildren(h('img', { src, alt: '要发的照片' }), h('div', {}, start('在吃', '我在吃'), start('在喝', '我在喝'), start('在做', '我正在'), h('button', { type: 'button', class: 'hr-chip', onclick: () => choose('') }, '不发了'))); box.focus();
  }
  const form = h('form', { class: 'hr-form', hidden: true, onsubmit: (e) => { e.preventDefault(); if (!box.value.trim() && !photo) return; if (say(box.value, photo)) { box.value = ''; choose(''); } else toast('说得太快了，等几秒再发', 2500); } }, plus, box, h('button', { type: 'submit', class: 'hr-send', 'data-tap': '在房间里说话' }, '发送'));
  const el = h('div', { class: 'hr' }, log, names, heard, h('div', { class: 'hr-row' }, see, cam, what, talk, count, ready, form), file);
  document.body.append(el);
  function line(cls, ...kids) {
    const p = h('p', { class: cls }, ...kids), long = !!p.querySelector('img'); log.append(p);
    while (log.children.length > 6) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    setTimeout(() => p.remove(), long ? PHOTO_STAYS : STAYS);
  }
  const big = (m) => { const box2 = h('div', { class: 'hr-big', role: 'dialog', 'aria-label': '照片', tabindex: '-1', onclick: () => box2.remove(), onkeydown: (e) => { if (e.key === 'Escape') box2.remove(); } }, h('figure', {}, h('img', { src: m.photo, alt: '' }), h('figcaption', {}, h('b', {}, plain(m.name)), ' ', plain(m.text)))); document.body.append(box2); box2.focus(); };
  let full = false;
  const plain = (text) => { const s = document.createElement('span'); s.textContent = text; return s; }; // what somebody wrote is never taken for interface text
  return {
    set(more) { ({ cap, shut } = more); log.replaceChildren(); names.hidden = true; }, // another place, on the same page
    people(list, me) {
      const alone = list.length < 2;
      count.hidden = alone || shut; count.textContent = T`${list.length} 人在这里`; if (alone) names.hidden = true;
      names.replaceChildren(...list.map((p) => h('div', {}, plain(p.name || T('访客')), p.me ? h('small', {}, '我') : p.owner ? h('small', {}, '主人') : !p.inside && !inPage ? h('small', {}, '在看') : null, p.where ? h('small', {}, plain('· ' + p.where)) : null)), inPage ? '' : h('small', {}, T`最多同时 ${cap} 位客人有小人`));
      form.hidden = alone || shut || !content.isMember(); if (talk) talk.hidden = form.hidden && !talk.classList.contains('on');
      const now = !inPage && !!me && !me.inside && content.isMember() && !alone;
      if (now && !full) line('hr-note', '这里人满了。你可以先看着，有人离开，你的小人就会进来');
      full = now;
    },
    news: (p) => line('hr-note', T`${p.name || T('访客')} 来了`),
    gone: (name) => line('hr-note', T`${name || T('访客')} 走了`),
    said: (m) => line(m.mine ? 'hr-mine' : '', h('b', {}, plain(m.name)), plain(m.text), m.photo ? h('button', { type: 'button', class: 'hr-photo', 'aria-label': '看大图', 'data-tap': '看聊天里的照片', onclick: () => big(m) }, h('img', { src: m.photo, alt: '' })) : null),
    voice({ on, talkers, listen }) { // my microphone, and who near me has theirs open
      talk.classList.toggle('on', on); talk.textContent = T(on ? '关麦' : '开麦'); talk.setAttribute('aria-pressed', String(on)); if (!on && form.hidden) talk.hidden = true;
      heard.hidden = !talkers.length; heard.classList.toggle('on', listen); who.textContent = T`${talkers.slice(0, 3).join('、')}${talkers.length > 3 ? '…' : ''} 开着麦`; ear.textContent = T(listen ? '不听了' : '听');
    },
    eyes(on) { if (see) { see.classList.toggle('on', on); see.textContent = T(on ? '回到平常视角' : '第一视角'); } },
  };
}
