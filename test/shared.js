// Compares the code this project shares with Xiang's World. Only reads; the copy here is the main one.
//   bun test/shared.js      (expects ../Xiang-World; pass another folder as the first argument)
import { existsSync } from 'fs';
import { join, resolve } from 'path';
const HERE = resolve(import.meta.dir, '..'), THERE = resolve(process.argv[2] || join(HERE, '../Xiang-World'));
const FILES = ['js/kit.js', 'css/tokens.css', ...['build', 'cutout', 'maker', 'shape', 'viewer'].map((n) => `js/model/${n}.js`)];
// differences that are meant to be there: [text here, text there]
const MEANT = { 'js/model/maker.js': [['房间里会立一个相框', '书架上会立一张照片']] };
if (!existsSync(THERE)) { console.log('SKIP no folder ' + THERE); process.exit(0); }
const text = async (dir, f) => existsSync(join(dir, f)) ? (await Bun.file(join(dir, f)).text()).replace(/\r\n/g, '\n') : null;
let bad = 0;
for (const f of FILES) {
  let here = await text(HERE, f); const there = await text(THERE, f);
  for (const [a, b] of MEANT[f] || []) here = here?.replace(a, b) ?? null;
  const ok = here !== null && here === there; console.log((ok ? 'SAME ' : 'DIFF ') + f);
  if (ok) continue;
  bad++;
  if (here === null || there === null) { console.log('  missing ' + (here === null ? 'here' : 'there')); continue; }
  const a = here.split('\n'), b = there.split('\n'), only = (x, y) => x.filter((l) => !y.includes(l));
  only(a, b).forEach((l) => console.log('  here : ' + l.trim())); only(b, a).forEach((l) => console.log('  there: ' + l.trim()));
}
process.exit(bad ? 1 : 0);
