// What the little person can do with a piece besides sitting and lying down (seats.js finds those by itself): the owner says so in the editor
// (room-editor.js: useView), it is kept with the piece (`use`, next to `moves` and `fx`), and a tap on the piece offers 使用. No three.js here. bun test/use.js
export const USES = [['cook', '做饭'], ['play', '坐地上玩'], ['busy', '站着忙'], ['look', '站着看'], ['guitar', '弹吉他']]; // [id, name]
export const isUse = (id) => USES.some(([u]) => u === id);
export const onGround = (use) => use === 'play' || use === 'guitar'; // they sit down on the floor for it
// What fits a piece, by its name or kind: only the first suggestion.
const GUESS = [['guitar', /吉他|guitar|ukulele|尤克里里/i], ['cook', /灶|炉|橱柜|厨|锅|烤箱|料理|烧烤|stove|oven|kitchen|cooker|hob|grill/i], ['look', /电视|画|照片|海报|窗|镜|鱼缸|书架|书柜|唱片|投影|望远镜|\btv\b|television|painting|poster|mirror|aquarium|bookcase|bookshelf|telescope/i],
  ['play', /玩具|积木|乐高|娃娃|玩偶|公仔|小熊|小车|火车|拼图|棋|球|游戏|木马|toy|lego|doll|teddy|puzzle|chess|ball\b|game|train/i]];
export const guessUse = (name, kind = '') => (['tv', 'bookcase'].includes(kind) ? 'look' : GUESS.find(([, re]) => re.test(name || ''))?.[0] || 'busy');
