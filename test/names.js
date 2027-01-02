// Names that are used but never defined or imported: they only fail when that line runs, so a page can go blank unnoticed.
//   TYPESCRIPT=<folder of typescript> bun test/names.js
const ts = require((process.env.TYPESCRIPT || 'typescript') + '/lib/typescript.js');
process.chdir(import.meta.dir + '/..');
const files = [...new Bun.Glob('js/**/*.js').scanSync('.')];
const program = ts.createProgram(files, { allowJs: true, checkJs: true, noEmit: true, target: 99, module: 99, moduleResolution: 100, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], types: [] });
const bad = program.getSemanticDiagnostics().filter((d) => [2304, 2305, 2552, 2614, 2724, 18004].includes(d.code));
for (const d of bad) console.log(d.file.fileName.split('/js/').pop() + ':' + (d.file.getLineAndCharacterOfPosition(d.start).line + 1), ts.flattenDiagnosticMessageText(d.messageText, ' '));
// A function inside another one with the name of a parameter hides that parameter from the first line on (the visitors' looks were lost this way).
const hides = (f, node) => { if (node.body?.statements && node.parameters) { const names = new Set(), take = (n) => (ts.isIdentifier(n) ? names.add(n.text) : n.elements.forEach((e) => e.name && take(e.name))); node.parameters.forEach((p) => take(p.name));
  for (const s of node.body.statements) if (ts.isFunctionDeclaration(s) && names.has(s.name?.text)) { bad.push(s); console.log(`${f.fileName}:${f.getLineAndCharacterOfPosition(s.name.pos).line + 1} function ${s.name.text} hides a parameter`); } }
  ts.forEachChild(node, (n) => hides(f, n)); };
for (const f of program.getSourceFiles()) if (!f.isDeclarationFile) hides(f, f);
if (Bun.spawnSync(['bun', new URL('../tools/preload.js', import.meta.url).pathname, '--check'], { stdout: 'inherit' }).exitCode) bad.push(0);
console.log(bad.length ? `${bad.length} missing` : `all names in ${files.length} files are known`); process.exit(bad.length ? 1 : 0);
