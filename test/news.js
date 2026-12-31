// What counts as new. bun test/news.js
import { newsOf, stampNew, firstShown, stillNew, DAY } from '../js/news.js';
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
console.log(bad ? `${bad} of ${n} wrong` : `${n} checks pass`); process.exit(bad ? 1 : 0);
