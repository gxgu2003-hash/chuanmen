// The pages are many small files that ask for each other; a phone would wait for them one layer after another. So index.html and plaza.html name all of them
// at the top, and they come at once.   bun tools/preload.js writes the lists (after a new import), with --check it only says whether they are right (test/names.js runs it).
import { readFileSync, writeFileSync } from 'node:fs';
import { posix as path } from 'node:path';
const ROOT = new URL('..', import.meta.url).pathname, read = (f) => readFileSync(ROOT + f, 'utf8'), check = process.argv.includes('--check');
const IMPORT = /^\s*(?:import|export)\s(?:[^;'"]*?\sfrom\s*)?['"]([^'"]+)['"]/gm;
const PAGES = { 'index.html': ['js/gate.js', 'js/main.js'], 'plaza.html': ['js/plaza.js'] };
let wrong = 0;
for (const [page, roots] of Object.entries(PAGES)) {
  const html = read(page), map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports, all = [...roots];
  for (const f of all) { // grows while it is read
    if (f.startsWith('http')) continue;
    for (const [, to] of read(f).matchAll(IMPORT)) {
      const at = to.startsWith('.') ? path.join(path.dirname(f), to) : map[to] || (to.startsWith('three/addons/') ? map['three/addons/'] + to.slice(13) : to.startsWith('http') ? to : null);
      if (at && !all.includes(at)) all.push(at);
    }
  }
  const list = `<!-- preload: tools/preload.js writes this -->\n${all.map((f) => `<link rel="modulepreload" href="${f}"${f.startsWith('http') ? ' crossorigin' : ''}>`).join('\n')}\n<!-- /preload -->`;
  const next = /<!-- preload:[\s\S]*?<!-- \/preload -->/.test(html) ? html.replace(/<!-- preload:[\s\S]*?<!-- \/preload -->/, () => list) : html.replace('</head>', () => list + '\n</head>');
  if (next !== html) { if (check) { wrong++; console.log(`${page}: the list of files is old. Run: bun tools/preload.js`); } else { writeFileSync(ROOT + page, next); console.log(page, all.length); } }
}
process.exit(wrong ? 1 : 0);
