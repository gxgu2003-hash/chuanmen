// What the little person can do with a piece (js/use.js).   bun test/use.js
import { USES, isUse, guessUse, onGround } from '../js/use.js';
let bad = 0, n = 0; const check = (what, ok) => { n++; if (!ok) { bad++; console.log('✗', what); } };
for (const [name, use] of [['橱柜', 'cook'], ['灶台', 'cook'], ['玩具车', 'play'], ['积木', 'play'], ['小木吉他', 'guitar'], ['电视', 'look'], ['洗衣机', 'busy'], ['', 'busy'], [undefined, 'busy'], ['Toy train', 'play'], ['Kitchen', 'cook']]) check(`${name} → ${guessUse(name)}`, guessUse(name) === use);
check('a kind', guessUse('柜子', 'tv') === 'look'); check('known ones only', USES.every(([u]) => isUse(u)) && ![undefined, null, '', 'sit', 'sleep', 'constructor', {}].some(isUse)); check('on the floor', onGround('play') && !onGround('cook'));
console.log(bad ? `${bad} of ${n} wrong` : `${n} checks pass`); process.exit(bad ? 1 : 0);
