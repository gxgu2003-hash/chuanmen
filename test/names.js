// Names that are used but never defined or imported: they only fail when that line runs, so a page can go blank unnoticed.
//   TYPESCRIPT=<folder of typescript> bun test/names.js
const ts = require((process.env.TYPESCRIPT || 'typescript') + '/lib/typescript.js');
process.chdir(import.meta.dir + '/..');
const files = [...new Bun.Glob('js/**/*.js').scanSync('.')];
const program = ts.createProgram(files, { allowJs: true, checkJs: true, noEmit: true, target: 99, module: 99, moduleResolution: 100, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], types: [] });
const bad = program.getSemanticDiagnostics().filter((d) => [2304, 2305, 2552, 2614, 2724, 18004].includes(d.code));
for (const d of bad) console.log(d.file.fileName.split('/js/').pop() + ':' + (d.file.getLineAndCharacterOfPosition(d.start).line + 1), ts.flattenDiagnosticMessageText(d.messageText, ' '));
console.log(bad.length ? `${bad.length} missing` : `all names in ${files.length} files are known`); process.exit(bad.length ? 1 : 0);
