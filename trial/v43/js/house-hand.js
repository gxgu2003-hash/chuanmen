// 现做一件 in a house, the same as on the plaza (plaza-hand.js): tap somebody who is here, or the owner, and make them something. Everybody here sees the hands at work,
// and it goes from hand to hand; whoever is not here finds it at their door. Loaded after the room is there (main.js). Nothing stays in the room, unless its owner puts it up.
import * as content from './content.js';
import { h } from './dom.js';
import { modal } from './login.js';
import { T } from './i18n.js';
import { createHand } from './plaza-hand.js';
import { drawPiece } from './room.js';

const own = (s, tag = 'span') => { const e = document.createElement(tag); e.textContent = s; return e; }; // a name is never taken for interface text
// people: people.js · putUp(piece): into my own room, or null · hello(u): greet them
export function createHouseHand({ people, putUp, hello }) {
  const me = content.account().me.id, home = () => content.live()?.owner, house = (u) => content.houses().find((w) => w.owner === u);
  const name = (u) => (u === home() && content.ownerName()) || content.live()?.nameOf(u) || house(u)?.name || T('访客');
  let box = null; const shut = () => { box?.remove(); box = null; };
  const cards = { shut, open(title, ...kids) { shut(); const body = h('div', { class: 'pz-body' }, ...kids); box = modal(title.nodeType ? title : h('h3', {}, title), body); box.querySelector('.lg-card').classList.add('pz'); return body; } };
  const hand = createHand({ me, folk: people, cards, name, worldOf: (u) => house(u)?.id || '', shape: (p) => ({ g: drawPiece(p) }), doorbell: !content.canBeOwner(), // my own door has its box already
    place: putUp && (async (piece, then) => { await putUp(piece); then(); }) });
  const btn = (label, fn, main = false) => h('button', { type: 'button', class: 'pn-btn' + (main ? ' pn-btn--main' : ''), onclick: () => { shut(); fn(); } }, label);
  function see(u) {
    const all = people.here(), at = all.find((p) => p.u === u && p.pos), inside = all.find((p) => p.me)?.inside, w = house(u); // no room for my little person: nobody would see the hands
    if (u === me) return cards.open(own(name(u), 'h3'), h('p', { class: 'pz-note' }, '这是你自己。'), h('div', { class: 'pz-do' }, inside ? btn('现做一件', () => hand.make(), true) : null, inside ? btn('手上拿点什么', () => hand.carry()) : null));
    cards.open(own(name(u), 'h3'), h('p', { class: 'pz-note' }, all.some((p) => p.u === u) ? 'TA 现在就在这里。做好了直接递给 TA。' : 'TA 现在不在线。做好了包成礼物，放在 TA 家门口。'),
      h('div', { class: 'pz-do' }, inside ? btn('给 TA 现做一件', () => hand.order('', u), true) : null, w ? btn('送礼物', () => hand.give(u)) : null, btn('打招呼', () => hello(u)),
        at ? btn('走过去', () => people.goTo(at.pos.x, at.pos.z + 0.7, at.pos.y)) : null, w && u !== home() ? h('a', { class: 'pn-btn', href: content.pageUrl('index.html', w.id) }, '去 TA 家') : null));
  }
  return { see, came: hand.came, passed: hand.passed, get state() { return hand.state; } };
}
