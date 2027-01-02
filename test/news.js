// What counts as new. bun test/news.js
import { newsOf, stampNew, firstShown, stillNew, housesNews, DAY } from '../js/news.js';
let bad = 0, n = 0; const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('✗', what, more); } };
const now = 1e12, root = (o) => ({ t1: 'books' })[o] || String(o).split('/')[0];
check('a new post is new', firstShown(null, { id: 'a' }, now).newAt === now); check('an old one edited is not', !firstShown({ id: 'a' }, { id: 'a', newAt: now }, now).newAt);
check('edited within the day keeps its time', firstShown({ id: 'a', newAt: 5 }, { id: 'a' }, now).newAt === 5); check('a draft is not', !firstShown(null, { draft: true }, now).newAt); check('a draft that is published is', firstShown({ draft: true }, {}, now).newAt === now);
const N = newsOf({ posts: [{ object: 'books/2', newAt: now - 5 }, { object: 'map', newAt: now - DAY - 1 }, { object: 'music' }, { object: 'x', draft: true, newAt: now }], things: [{ id: 't1', createdAt: new Date(now - 1).toISOString() }, { id: 't2', hidden: true, createdAt: now }],
  rooms: [{ id: 'home', content: { sofa: { open: true, newAt: now }, bed: { open: false, newAt: now }, '@music': { open: true, newAt: now } } }, { id: 'smroom', content: { cup: { open: true, newAt: now } } }] }, root, now);
check('what is new', [...N.keys()].sort().join() === 'books,item-sofa,smroom:item-cup', [...N.keys()]); check('the newest counts', N.get('books') === now - 1);
check('seen before: new again after a newer post', stillNew(N, { books: now - 3 }).has('books') && !stillNew(N, { books: now }).has('books'));
const c = (open, more = {}) => ({ open, name: 'x', ...more }), run = (old, room, keep) => stampNew(old, room, keep, now).content;
check('an added piece that opens', run({}, { added: [{ id: 'a' }], content: { a: c(true) } }).a.newAt === now); check('only for show: no', !run({}, { added: [{ id: 'a' }], content: { a: c(false) } }).a.newAt);
check('out of the library: no', !run({}, { added: [{ id: 'a' }], content: { a: c(true) } }, ['a']).a.newAt); check('was there already: no', !run({ added: [{ id: 'a' }], content: { a: c(true) } }, { added: [{ id: 'a' }], content: { a: c(true) } }).a.newAt);
check('saved again: the first time stays', run({ added: [{ id: 'a' }], content: { a: c(true, { newAt: 7 }) } }, { added: [{ id: 'a' }], content: { a: c(true) } }).a.newAt === 7);
check('from show to open: yes', run({ content: { bed: c(false) } }, { content: { bed: c(true) } }).bed.newAt === now); check('switches of the house: no', !run({}, { content: { '@music': c(true) } })['@music'].newAt);
const iso = (t) => new Date(t).toISOString(), H = housesNews({ posts: [{ world: 'a', id: 'p', title: '面包', object: 'books', newAt: now - 5e6 }, { world: 'a', id: 'old', title: 'x' }, { world: 'b', id: 'q', newAt: now - 15 * DAY }, { world: 'b', id: 'd', draft: true, newAt: now }],
  things: [{ world: 'a', id: 't-1', name: '杯', created_at: iso(now - 9e6) }], rooms: [{ world: 'a', id: 'room', updated_at: iso(now - 1e6), content: { sofa: { open: true, name: '沙发', newAt: now - 1e6 - 50 } } }, { world: 'a', id: 'room:smroom', updated_at: iso(now - 2e6) }, { world: 'a', id: 'house:smroom', updated_at: iso(now - 3e6) },
    { world: 'c', id: 'room-open', updated_at: iso(now), content: {} }, { world: 'c', id: 'scenes', updated_at: iso(now) }, { world: 'c', id: 'house:was5-site-room', updated_at: iso(now) }, { world: 'e', id: 'room-open', updated_at: iso(now), content: { cup: { open: true, newAt: now - 9 } } }, { world: 'e', id: 'room:for-friends', updated_at: iso(now), content: { cup: { open: true, newAt: now - 9 } } }] }, now);
check('houses: the newest first, one line for one change', H.get('a')?.map((n) => n.kind + (n.scene || '')).join() === 'piece,roomsmroom,post,thing', JSON.stringify(H.get('a')));
check('houses: old, drafts', !H.has('b')); check('houses: a change in a private place is not told', !H.has('c')); check('houses: the same piece once', H.get('e')?.length === 1);
check('houses: two days, not more', housesNews({ posts: [{ world: 'a', id: 'p', newAt: now - 2 * DAY + 9 }, { world: 'b', id: 'q', newAt: now - 2 * DAY - 9 }] }, now).size === 1);
console.log(bad ? `${bad} of ${n} wrong` : `${n} checks pass`); process.exit(bad ? 1 : 0);
