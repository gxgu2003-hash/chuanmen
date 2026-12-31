// 我的库: nothing is lost and nothing is there twice. bun test/library.js
globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.document ||= { documentElement: {}, querySelectorAll: () => [], addEventListener() {} };
const { settleLibrary, cleanLibrary, moved, takeOut, libObject, objectIn, wallItem, openingItem, areaItem } = await import('../js/library.js');
let bad = 0, n = 0; const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('✗', what, more); } };
const it = (id, more = {}) => ({ id, name: id, cat: 'floor', piece: { kind: 'chair' }, opens: { open: true, name: id }, ...more });
{ const { lib, only, marks } = settleLibrary(null, [{ in: it('a'), was: 'item-x', mark: { place: 'home', id: 'x' } }], { 'item-x': 'friends', other: 'me' });
  check('it is in', lib.items.length === 1); check('who may read goes along', lib.items[0].level === 'friends' && !only['item-x'] && only.other === 'me'); check('the room is told', marks[0].id === 'x'); check('posts move', moved(lib.moves, 'item-x/p1') === libObject('a') + '/p1' && moved(lib.moves, 'item-xy') === 'item-xy');
  const out = settleLibrary(lib, [{ out: 'a', to: objectIn('smroom', 'item-n') }], only); check('it is out', !out.lib.items.length); check('posts follow to the new room', moved(out.lib.moves, 'item-x') === 'smroom:item-n'); check('and who may read', out.only['smroom:item-n'] === 'friends');
  let failed = false; try { settleLibrary(out.lib, [{ out: 'a', to: 'item-m' }]); } catch { failed = true; } check('not taken twice', failed);
  check('the same step twice counts once', settleLibrary(lib, [{ in: it('a'), was: 'item-x' }]).lib.moves.length === lib.moves.length); }
let seed = 9; const rnd = (k) => (seed = (seed * 16807) % 2147483647) % k;
for (let t = 0; t < 300; t++) { // pieces wander between three rooms and the library; a post is always where its piece is
  const at = {}, posts = {}; let lib = null, only = {}, next = 0; for (let k = 0; k < 5; k++) { at['p' + k] = objectIn(['home', 'sm1', 'sm2'][k % 3], 'item-' + next++); posts['p' + k] = at['p' + k] + '/x'; only[at['p' + k]] = 'l' + k; }
  for (let s = 0; s < 6; s++) { const ops = []; for (let k = 0; k < 1 + rnd(4); k++) { const p = 'p' + rnd(5), lying = at[p].startsWith('lib!'); if (lying) { const id = at[p].slice(4), to = objectIn(['home', 'sm1', 'sm2'][rnd(3)], 'item-' + next++); ops.push({ out: id, to }); at[p] = to; } else { const id = 'l' + next++; ops.push({ in: it(id, { name: p }), was: at[p] }); at[p] = 'lib!' + id; } }
    const r = settleLibrary(lib, ops, only); lib = r.lib; only = r.only; if (rnd(2)) { for (const p in posts) posts[p] = moved(lib.moves, posts[p]); lib = { ...lib, moves: [] }; } }
  for (let k = 0; k < 5; k++) { const p = 'p' + k, lying = at[p].startsWith('lib!'), place = lying ? libObject(at[p].slice(4)) : at[p]; check('the post is with its piece', moved(lib.moves, posts[p]) === place + '/x', p); check('in one place only', lib.items.filter((x) => x.name === p).length === (lying ? 1 : 0), p); check('level kept', lying ? lib.items.find((x) => x.name === p).level === 'l' + k : only[place] === 'l' + k, p); }
}
{ const l = { added: [{ id: 'add-1' }, { id: 'add-2' }], content: { 'add-1': { name: 'x' }, sofa: { name: 's' } } }; takeOut(l, 'home', 'add-1'); takeOut(l, 'home', 'sofa'); check('an added piece leaves', l.added.length === 1 && !l.content['add-1']); check('a built one is marked', l.items.sofa.off && l.items.sofa.away && !l.content.sofa); takeOut(l, 'garden', 'tree'); check('the garden too', l.garden.items.tree.away); }
check('a wall keeps its length and its door', (() => { const w = wallItem('w', { a: [0, 0], b: [3, 4] }, [{ id: 'd', wall: 'i', kind: 'door', u: 1 }]); return w.piece.len === 5 && w.piece.openings[0].u === 1 && !w.piece.openings[0].wall; })());
check('a door forgets its wall', !openingItem('o', { id: 'd', wall: 'n', kind: 'door', w: 1 }, '门').piece.wall); check('a floor keeps its size', areaItem('a', { kind: 'tiles', color: '#fff', x0: 1, x1: 3, z0: 0, z1: 1 }, 'x').piece.w === 2);
check('rubbish is read as nothing', cleanLibrary({ items: [null, { id: '<b>' }, it('a'), it('a')], cats: 'x', moves: [1] }).items.length === 1);
console.log(bad ? `${bad} of ${n} wrong` : `${n} checks pass`); process.exit(bad ? 1 : 0);
