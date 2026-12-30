// Does every Chinese text in the code have its English (js/en.js)? Needs TypeScript to read the code: the environment variable
// TYPESCRIPT points at its folder (the one with lib/typescript.js in it).   TYPESCRIPT=… bun test/languages.js
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { EN } from '../js/en.js';

const ts = createRequire(import.meta.url)(process.env.TYPESCRIPT + '/lib/typescript.js');
const root = new URL('../js/', import.meta.url), ZH = /[\u4e00-\u9fff]/;
const files = ['', 'admin/', 'panels/'].flatMap((d) => readdirSync(new URL(d || './', root)).filter((f) => f.endsWith('.js')).map((f) => d + f)).filter((f) => !['i18n.js', 'en.js'].includes(f));
const missing = [];
for (const f of files) {
  const src = readFileSync(new URL(f, root), 'utf8'), sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true);
  const pairs = /import \{[^}]*\bL\b[^}]*\} from '[./]*i18n\.js'/.test(src) ? ['L', 't', 'tr'] : ['t', 'tr']; // L('中文', 'English') brings its own
  const look = (n) => {
    if (ts.isCallExpression(n) && pairs.includes(n.expression.getText(sf))) return;
    let key = null;
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) key = n.text;
    if (ts.isTemplateExpression(n)) key = n.head.text + n.templateSpans.map((s) => '{}' + s.literal.text).join('');
    if (key && ZH.test(key) && EN[key] == null && EN[key.replace(/\d+/g, '{}')] == null && !(f === 'objects.js' && (key.length === 1 || /^第\{\}/.test(key)))) missing.push(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}  ${key}`);
    ts.forEachChild(n, look);
  };
  look(sf);
}
const bad = Object.entries(EN).filter(([zh, en]) => (zh.match(/\{\}/g) || []).length !== (en.match(/\{\d*\}/g) || []).length || ZH.test(en)).map(([zh]) => zh);
// the tips (tips/*.md): both languages, in the right place
const { parse } = await import('../js/tips-text.js'), folder = new URL('../tips/', import.meta.url);
for (const f of readdirSync(folder).filter((x) => x.endsWith('.md'))) {
  const list = parse(readFileSync(new URL(f, folder), 'utf8'));
  if (!list.length) missing.push(f + ' is empty');
  for (const x of list) if (!x.en || ZH.test(x.en) || !ZH.test(x.zh)) missing.push(`${f}  ${x.zh}`);
}
if (missing.length || bad.length) { console.log([...missing.map((m) => 'no English: ' + m), ...bad.map((b) => 'values do not match: ' + b)].join('\n')); process.exit(1); }
console.log(`all of it has English (${Object.keys(EN).length} texts)`);
