// The little person an AI made: only what can be drawn gets through.   bun test/person.js (NODE_PATH: a folder with three)
import { cleanPersonParts, lookOf, asAnswer, topOf, MAX_PERSON } from '../js/person.js';
let bad = 0, n = 0; const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('✗', what, more); } };
const p = (m = {}) => ({ of: 'head', shape: 'ball', size: [0.1, 0.1, 0.1], at: [0, 1.2, 0], turn: [0, 0, 0], color: '#FF0000', finish: 'matte', ...m });
check('a good one', JSON.stringify(cleanPersonParts([p()])) === '[{"of":"head","shape":"ball","size":[0.1,0.1,0.1],"at":[0,1.2,0],"color":"#ff0000"}]');
check('bad ones are left out', !cleanPersonParts([null, 5, p({ of: 'tail' }), p({ shape: 'x' }), p({ size: [1, 2] }), p({ at: [0, NaN, 0] }), p({ at: [5, 1, 0] }), p({ at: [0, 4, 0] })]).length); check('no list', !cleanPersonParts('x').length);
check('a colour and a finish that do not exist', (([x]) => x.color === '#b9b2a6' && !x.finish)(cleanPersonParts([p({ color: 'url(x)', finish: 'constructor' })]))); check('not too large', cleanPersonParts([p({ size: [99, 1, 1] })])[0].size[0] === 1);
check('not too many', cleanPersonParts(Array(200).fill(p())).length === MAX_PERSON); check('nobody', lookOf({ found: false, skin: '#ffffff' }) === null && lookOf({ found: true }) === null && lookOf(null) === null);
const l = lookOf({ found: true, skin: '#ffffff', hair: 'none', hair_color: '#000000', wear: 'tee', top: '#111111', bottom: '#222222', shoes: '#333333', glasses: true, parts: [p()] });
check('there and back', JSON.stringify(lookOf(asAnswer(l))) === JSON.stringify(l)); check('a tall hat', topOf(cleanPersonParts([p({ at: [0, 1.5, 0] })])) === 1.55 && topOf([]) === 1.16);
console.log(bad ? `${bad} of ${n} wrong` : `${n} checks pass`); process.exit(bad ? 1 : 0);
