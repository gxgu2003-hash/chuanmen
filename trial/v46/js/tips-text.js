// The files in tips/, read.
// One file → [{ zh, en, who }]; who: the heading it stands under ('' without one).
export function parse(text) {
  const out = [];
  let who = '';
  for (const line of text.split(/\r?\n/)) {
    if (/^##\s/.test(line)) who = line.replace(/^##\s*/, '').trim();
    else if (/^-\s+\S/.test(line)) out.push({ zh: line.replace(/^-\s+/, '').trim(), en: '', who });
    else if (/^\s{2,}\S/.test(line) && out.length && !out.at(-1).en) out.at(-1).en = line.trim();
  }
  return out;
}
