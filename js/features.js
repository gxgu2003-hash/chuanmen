// What is being tried out, one by one. In the trial version (trial.js) all of it is on; on the real site only what the admin published, with one tap in the trial
// (trial-bar.js), and it can be taken back the same way. The code is the same in both places; schema.sql (features, set_feature) remembers which are on.
// Something new: a line here, `isOn('<id>')` where it differs, and a line taken out again once nobody wants the old way any more.
import { TRIAL } from './trial.js';

export const FEATURES = [ // [id, name, what it is]
  ['together', '同一个场景，不用重新开门', '场景里换房间只移动镜头。在同一个场景里的人都能看见彼此、一起聊天。'],
  ['design', '硬装和软装', '编辑房间只分两边：硬装是一张平面图，尺寸、墙、门窗、地板、阁楼、楼梯都在上面改；软装是家具。'],
  ['map', '用小地图摆房间', '点房间名字旁边的 ⋯ ，选它在哪个场景，在小地图上拖它的位置。'],
  ['loft', '自己画阁楼', '在平面图上拖出阁楼的形状，楼梯沿着边拖。'],
];
const KEEP = 'cm-features';
let live = new Set((() => { try { return JSON.parse(localStorage.getItem(KEEP)) || []; } catch { return []; } })()); // as it was the last time, in case the answer does not come
export const setLive = (list) => { if (!Array.isArray(list)) return; live = new Set(list); try { localStorage.setItem(KEEP, JSON.stringify(list)); } catch { /* full */ } };
export const isLive = (id) => live.has(id);
export const isOn = (id) => TRIAL || live.has(id);
