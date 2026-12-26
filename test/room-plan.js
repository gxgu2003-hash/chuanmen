// Unit check of js/room-plan.js (the AI's room plan → items). Run: bun test/room-plan.js  (or node)
import { cleanPlan, planToItems } from '../js/room-plan.js';

const CAT = {
  desk: { name: '书桌', size: [1.3, 0.74, 0.65] },
  bed: { name: '床', size: [1.5, 0.95, 2.05] },
  laptop: { name: '笔记本电脑', size: [0.34, 0.24, 0.3], top: true },
  window: { name: '窗户', size: [1.1, 1.0, 0.08], wall: true, y: 0.95 },
};
let bad = 0, n = 0;
const check = (what, ok, got) => { n++; if (!ok) { bad++; console.log('✗', what, got === undefined ? '' : JSON.stringify(got)); } else console.log('✓', what); };
const near = (a, b) => Math.abs(a - b) < 1e-6;
let id = 0; const newId = () => 'i' + ++id;

const plan = cleanPlan({
  w: 4.3, d: 30, h: 2.7, wall_color: '#EFE3CF', floor_color: 'brown',
  items: [
    { type: 'desk', x: 1, z: -1.5, facing: 'south', wall: 'none', y: 0, on: -1, color: '#b98a5e' },
    { type: 'laptop', x: 1.2, z: -1.5, facing: 'south', wall: 'none', y: 0, on: 0, color: 'grey' },
    { type: 'sofa', x: 0, z: 0, facing: 'north', wall: 'none', y: 0, on: -1, color: '#000000' },
    { type: 'window', x: 2.1, z: 0.5, facing: 'west', wall: 'none', y: 9, on: -1, color: '#ffffff' },
    { type: 'bed', x: -9, z: 1, facing: 'east', wall: 'none', y: 0, on: 0, color: '#9db4c0' },
  ],
}, CAT);
check('size rounded and clamped', plan.w === 4.5 && plan.d === 12 && plan.h === 2.7, [plan.w, plan.d, plan.h]);
check('colours checked', plan.wall === '#efe3cf' && plan.floor === null, [plan.wall, plan.floor]);
check('unknown type dropped', plan.found.length === 4 && !plan.found.some((f) => f.type === 'sofa'));
check('laptop stands on desk', plan.found[1].on === 0);
check('bad colour dropped', plan.found[1].color === undefined);
check('window goes on nearest wall (east)', plan.found[2].wall === 1, plan.found[2]);
check('window height kept under the ceiling', near(plan.found[2].y, 1.7), plan.found[2].y);
check('big things never stand on others', plan.found[3].on === undefined && plan.found[3].x === -2.25, plan.found[3]);
check('facing east → quarter turn', near(plan.found[3].rot, Math.PI / 2));

const place = { id: 'p', world: 'w', w: plan.w, d: plan.d };
const items = planToItems(plan.found, new Set(plan.found), place, CAT, newId, plan);
const desk = items[0], lap = items[1], win = items[2], bed = items[3];
check('desk inside the room', near(desk.x, 1) && near(desk.z, -1.5));
check('laptop placed relative to desk', lap.on === desk.id && near(lap.x, 0.2) && near(lap.z, 0) && near(lap.y, 0.74), lap);
check('window keeps its wall', win.wall === 1 && near(win.y, 1.7));
check('turned bed kept inside the room', near(bed.x, -2.25 + 2.05 / 2), bed.x);

// a turned desk: offsets are turned with it
const turned = [{ type: 'desk', x: 0, z: 0, y: 0, rot: Math.PI / 2 }, { type: 'laptop', x: 0.2, z: 0, y: 0, rot: Math.PI / 2, on: 0 }];
const [, lap2] = planToItems(turned, new Set(turned), place, CAT, newId);
check('offset turned with its stand', near(lap2.x, 0) && near(lap2.z, 0.175) && near(lap2.rot, 0), lap2);

// stand not chosen → on the floor
const solo = planToItems(plan.found, new Set([plan.found[1]]), place, CAT, newId, plan);
check('without its desk the laptop goes on the floor', solo.length === 1 && !solo[0].on && solo[0].y === 0);

// room made smaller before building → positions stretched
const small = planToItems(plan.found, new Set([plan.found[0]]), { ...place, w: 3 }, CAT, newId, plan);
check('positions follow a changed room size', near(small[0].x, 2 / 3) , small[0].x);

console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`);
if (bad) process.exit(1);
