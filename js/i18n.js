// Two languages, for people who read only one of them.
//  - The interface: every reader sees it in their own language. The text in the code is Chinese; en.js has the English. dom.js h() and
//    toast() look plain strings up by themselves; text with values in it is written T`还有 ${n} 张`. L('中文', 'English') is for one-offs.
//    Names of furniture and places are saved in Chinese and looked up too, so a room reads right for everybody.
//  - What people write stays as they wrote it. A post can carry a second version (title_en / text_en …, "another language"): each reader
//    gets the one they can read. Everything else that is not in the reader's language is translated for them, always labelled, with the
//    original one tap away: see "what people write" below.
import { linkify } from './links.js';

const KEY = 'xw-lang';

export function getLang() {
  const saved = localStorage.getItem(KEY);
  if (saved === 'zh' || saved === 'en') return saved;
  return /^zh/i.test(navigator.language || 'zh') ? 'zh' : 'en';
}
export function setLang(l) { localStorage.setItem(KEY, l); location.reload(); }
export const lang = getLang();
export const isEn = lang === 'en';
document.documentElement.lang = isEn ? 'en' : 'zh-CN';
const EN = isEn ? (await import('./en.js')).EN : null;

const STR = {
  zh: {
    'whose': (name, mine) => (mine ? '我的家' : `${name}的家`), 'nav.inbox': '消息', 'nav.visit': '⌂ 串门', 'nav.plaza': '广场', 'plaza.home': '⌂ 回我的家', 'plaza.loading': '正在走去广场……', 'nav.own': '搭我的小屋', 'nav.note': '✎ 留便签', 'nav.card': '名片', 'nav.timeline': '时间轴', 'nav.mind': '✦ 精神世界',
    'mode.visitor': '访客', 'mode.owner': '我', 'lang.switch': 'EN',
    'scene.home': '家', 'scene.garden': '菜园', 'scene.studio': '工作室', 'scene.office': '公司',
    'loading': '正在打开小屋的门……',
    'clock.title': '预览时间', 'clock.weekend': '周末', 'clock.now': '回到现在',
    'tip.cat': '摸摸它', 'tip.note': '看看写了什么', 'tip.noteOwner': '找到一张！', 'tip.can': '浇水壶', 'tip.canHint': '帮我浇浇菜园', 'tip.me': '点一下打招呼',
    'cat.say': ['喵～', '呼噜呼噜……', '（蹭蹭你）', '喵！再摸一下'], 'cat.roll': '（翻过来露出肚皮）呼噜呼噜……',
    'mia.hiss': '哈——！（炸毛，一溜烟跑了）', 'mia.swipe': '啪！（挠了你一下，然后躲起来了）',
    'mia.trust': '（远远地闻了闻你的手……她好像开始认得你了）', 'mia.owner': '（蹭蹭你的腿）——只对主人这样',
    'tip.mia': '看起来不太好惹……',
    'dog.say': ['汪！', '（尾巴摇成了小风扇）', '（把爪子搭在你手上）', '汪汪！再摸一下'], 'dog.roll': '（躺平露出肚皮）嘿嘿嘿……',
    'dog.shy.hiss': '呜……汪！（往后退，跑开了）', 'dog.shy.swipe': '汪汪汪！（吓得躲起来了）', 'dog.shy.trust': '（慢慢走过来闻了闻你的手……好像开始认得你了）', 'dog.shy.owner': '（扑过来摇尾巴）只对主人这样',
    'pet.say': ['（凑过来闻闻你）', '（舒服地眯起眼）', '（蹭蹭你）', '（还想再摸一下）'], 'pet.roll': '（舒服得翻了个身）',
    'pet.shy.hiss': '（吓了一跳，一溜烟跑了）', 'pet.shy.swipe': '（躲起来了）', 'pet.shy.trust': '（远远地闻了闻你的手……好像开始认得你了）', 'pet.shy.owner': '（安心地靠着你）只对主人这样',
    'thought.cue': '小人冒出了一个想法，去看看', 'thought.open': '点开，聊聊这个', 'thought.answered': '我回复你啦', 'thought.see': '点开看看',
    'tip.thing': '打开看看', 'story.unlocked': '✦ 我想起一段更早的故事，讲给你听：去墙上的时间卷轴看看',
    'water.wait': '土还是湿的，等一下再浇吧',
    'water.done': (n) => `💧 菜园喝饱了水！（大家一共浇了 ${n} 次，菜长大了一点）`,
    'hi': ['嗨～欢迎来玩！', '你来啦 ✿', '随便逛逛，东西都可以点开'], 'hi.sleep': '……zZ（翻了个身）',
    'note.place': '点一下房间里任何地方，把便签贴上去（Esc 取消）', 'note.done': '贴好啦！主人下次回来会在房间里找到它 ✿', 'note.fail': '没贴上，网络好像有问题。再点一下试试（Esc 取消）', 'cancelled': '取消了',
    'invite.title': '这扇门为你打开了', 'invite.body': '我们已经聊了十条，每一条我都认真回了。进来看看我的脑子里都有什么吧。', 'invite.go': '走进我的精神世界 →', 'invite.no': '下次吧',
    'panel.drag': '拖动转一转', 'panel.count': (n) => `${n} 篇`, 'panel.empty': '这里还空着。', 'panel.soon': (h) => `很快会放上「${h}」。`, 'panel.wip': '这个角落还在布置中。',
    'article.back': (n) => `← 返回${n}`,
    'status.of': (name, label) => `${name}${label}`,
    'ip.back': '← 回小屋',
    'act.sleep': '在睡觉 💤', 'act.kitchen': '在厨房做饭', 'act.desk': '在书桌前', 'act.guitar': '在弹吉他', 'act.garden': '在菜园浇水', 'act.office': '在公司上班', 'act.studio': '在工作室做东西', 'act.out': '出门了',
  },
  en: {
    'whose': (name, mine) => (mine ? 'My house' : `${name}'s house`), 'nav.inbox': 'Messages', 'nav.visit': '⌂ Visit', 'nav.plaza': 'Plaza', 'plaza.home': '⌂ My house', 'plaza.loading': 'Walking to the plaza…', 'nav.own': 'Build my house', 'nav.note': '✎ Leave a note', 'nav.card': 'Card', 'nav.timeline': 'Timeline', 'nav.mind': '✦ Inner world',
    'mode.visitor': 'Visitor', 'mode.owner': 'Me', 'lang.switch': '中文',
    'scene.home': 'Home', 'scene.garden': 'Garden', 'scene.studio': 'Studio', 'scene.office': 'Office',
    'loading': 'Opening the door…',
    'clock.title': 'Preview time', 'clock.weekend': 'Weekend', 'clock.now': 'Back to now',
    'tip.cat': 'Pet me', 'tip.note': 'Read it', 'tip.noteOwner': 'Found one!', 'tip.can': 'Watering can', 'tip.canHint': 'Water the garden', 'tip.me': 'Click to say hi',
    'cat.say': ['meow~', 'purr purr…', '(rubs against you)', 'meow! more please'], 'cat.roll': '(rolls over, belly up) purr purr…',
    'mia.hiss': 'HSSS! (fur puffed up, she bolts)', 'mia.swipe': 'Swat! (she scratched you, then hid)',
    'mia.trust': '(sniffs your hand from a distance… she seems to recognize you now)', 'mia.owner': '(rubs against your leg) — only for the owner',
    'tip.mia': 'She does not look friendly…',
    'dog.say': ['Woof!', '(tail going like a fan)', '(puts a paw on your hand)', 'Woof woof! more please'], 'dog.roll': '(flops over, belly up)',
    'dog.shy.hiss': 'Grr… woof! (backs off and runs)', 'dog.shy.swipe': 'Woof woof! (hides)', 'dog.shy.trust': '(comes slowly to sniff your hand…)', 'dog.shy.owner': '(jumps up, tail wagging) — only for the owner',
    'pet.say': ['(comes to sniff you)', '(closes its eyes happily)', '(nuzzles you)', '(wants more)'], 'pet.roll': '(rolls over happily)',
    'pet.shy.hiss': '(startled, runs off)', 'pet.shy.swipe': '(hides)', 'pet.shy.trust': '(sniffs your hand from a distance…)', 'pet.shy.owner': '(leans on you) — only for the owner',
    'thought.cue': 'There is a new thought. Go and see', 'thought.open': 'Tap to talk about it', 'thought.answered': 'I wrote back to you', 'thought.see': 'Tap to read',
    'tip.thing': 'Take a look', 'story.unlocked': '✦ That reminds me of an older story. Find it on the scroll on the wall.',
    'water.wait': 'The soil is still wet — try again in a bit',
    'water.done': (n) => `💧 The garden had a good drink! (watered ${n} times by everyone — the veggies grew a little)`,
    'hi': ['Hi~ welcome!', 'Oh, you came ✿', 'Look around — you can open almost anything'], 'hi.sleep': '…zZ (rolls over)',
    'note.place': 'Click anywhere in the room to stick your note (Esc to cancel)', 'note.done': "Stuck! It will be found next time the owner is home ✿", 'note.fail': 'Could not stick it — maybe the connection. Click to try again (Esc to cancel)', 'cancelled': 'Cancelled',
    'invite.title': 'This door is open for you', 'invite.body': 'We have talked ten times over, and I answered every one. Come and see what is in my head.', 'invite.go': 'Enter my inner world →', 'invite.no': 'Maybe later',
    'panel.drag': 'drag to turn', 'panel.count': (n) => `${n} ${n === 1 ? 'post' : 'posts'}`, 'panel.empty': 'Nothing here yet.', 'panel.soon': (h) => `Soon: ${h}.`, 'panel.wip': 'This corner is still being set up.',
    'article.back': (n) => `← Back to ${n}`,
    'status.of': (name, label) => `${name} is ${label}`,
    'ip.back': '← Back to the house',
    'act.sleep': 'asleep 💤', 'act.kitchen': 'cooking', 'act.desk': 'at the desk', 'act.guitar': 'playing guitar', 'act.garden': 'watering the garden', 'act.office': 'at work', 'act.studio': 'making things in the studio', 'act.out': 'out',
  },
};

export const words = (key) => (typeof STR.zh[key] === 'string' ? STR.zh[key] : null); // what a text of the page is called in Chinese (clicks.js)
export function t(key, ...args) {
  const v = STR[lang][key] ?? STR.zh[key] ?? key;
  return typeof v === 'function' ? v(...args) : v;
}

// <el data-i18n="key">, <el data-i18n-title="key">
export function applyDom(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18n_title || el.dataset.i18nTitle); });
}

/* ---------- the interface ---------- */
const known = new Map(); // short words of people (names of things, titles) that were translated: original → translation
// One plain string in the reader's language, if there is one; anything unknown comes back as it is.
export function say(text) {
  if (typeof text !== 'string' || !text) return text;
  if (known.has(text)) return known.get(text);
  if (!EN || !/[\u4e00-\u9fff]/.test(text)) return text;
  if (EN[text] != null) return EN[text];
  const nums = text.match(/\d+/g), out = nums && EN[text.replace(/\d+/g, '{}')]; // 场景 3, 树 2
  if (out) return fill(out, nums);
  const numbered = text.match(/^(.+) (\d+)$/); // 西墙 2
  if (numbered && EN[numbered[1]] != null) return `${EN[numbered[1]]} ${numbered[2]}`;
  return text.includes(' · ') ? text.split(' · ').map(say).join(' · ') : text; // 画室 · 书柜
}
const fill = (s, vals) => { let i = 0; return s.replace(/\{(\d*)\}/g, (_, n) => vals[n === '' ? i++ : +n] ?? ''); };
// T`还有 ${n} 张` or T('保存')
export function T(parts, ...vals) {
  if (typeof parts === 'string') return say(parts);
  vals = vals.map((v) => say(v) ?? '');
  const key = parts.join('{}');
  return EN && EN[key] != null ? fill(EN[key], vals) : parts.reduce((a, s, i) => a + vals[i - 1] + s);
}
// The words that stand in the html files themselves.
applyDom();
if (isEn) {
  document.title = say(document.title);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode, s = n.nodeValue.trim(); if (s && say(s) !== s) n.nodeValue = n.nodeValue.replace(s, say(s)); }
  for (const el of document.body.querySelectorAll('[title], [aria-label]')) for (const k of ['title', 'aria-label']) if (el.hasAttribute(k)) el.setAttribute(k, say(el.getAttribute(k)));
}
// The other language, one tap away (the front door; index.html has its own).
export function langButton() {
  const b = document.createElement('button');
  Object.assign(b, { type: 'button', className: 'lang', textContent: t('lang.switch'), onclick: () => setLang(isEn ? 'zh' : 'en') });
  return b;
}

/* ---------- what people write ---------- */
// Is this in the language the reader does not read? Links, numbers and single names do not count.
export function foreign(text) {
  const s = String(text || '').replace(/<[^>]*>/g, ' ').replace(/\S+(:\/\/|@)\S+/g, ' ');
  const zh = (s.match(/[\u4e00-\u9fff]/g) || []).length;
  if (isEn) return zh > 0;
  const en = (s.match(/[A-Za-z\u00c0-\u024f][A-Za-z\u00c0-\u024f'’]+/g) || []).length;
  return en > 1 && en > zh;
}
// One field of a post / idea / site, in the version this reader can read: { text, mine }, mine = no translation needed.
export function field(item, name) {
  const main = item?.[name] || '', other = item?.[name + '_en'] || '';
  const text = other && (!main || (foreign(main) && !foreign(other))) ? other : main;
  return { text, mine: !foreign(text) };
}

// Who translates: first the browser itself (Chrome on a computer has it built in; nothing leaves the device), then our server
// function with AI, only for a reader who switched it on (aiTranslate; off at first, because every text costs the admin money; config.js
// AI_TRANSLATE = false takes the switch away for everybody). Neither: the reader gets a button, see bilingual().
const DIR = isEn ? { sourceLanguage: 'zh', targetLanguage: 'en' } : { sourceLanguage: 'en', targetLanguage: 'zh' };
const AI_KEY = 'xw-ai-tr';
let server = null, broken = '', local = null; // broken: why there is no use asking again until the page is opened anew
export const setTranslator = (fn) => { server = fn; }; // fn([texts], 'zh' | 'en') → [texts]
export const translatorBroke = (why) => { broken = why; };
export const aiTranslate = {
  offered: () => !!server,
  on: () => !!server && localStorage.getItem(AI_KEY) === '1',
  set: (v) => { try { v ? localStorage.setItem(AI_KEY, '1') : localStorage.removeItem(AI_KEY); } catch {} },
};
const remote = () => (aiTranslate.on() && !broken ? server : null);
async function browser(tapped = false) {
  if (local) return local;
  try {
    const st = await Promise.race([self.Translator?.availability(DIR), new Promise((r) => setTimeout(r, 3000))]);
    if (st === 'available' || (tapped && (st === 'downloadable' || st === 'downloading'))) local = await self.Translator.create(DIR); // a download only when they asked for it
  } catch {}
  return local;
}
const MEMO = 'xw-tr-' + lang, memo = new Map(); // translations are kept on the device
try { for (const [k, v] of JSON.parse(localStorage.getItem(MEMO) || '[]')) memo.set(k, v); } catch {}
function keep() {
  const all = [...memo]; let size = 0, i = all.length;
  while (i > 0 && size < 250000) { i--; size += all[i][0].length + all[i][1].length; }
  try { localStorage.setItem(MEMO, JSON.stringify(all.slice(i))); } catch {}
}
// Texts asked for at about the same time go to the server together.
let waiting = null;
function ask(text) {
  if (!waiting) { waiting = { list: new Map() }; const w = waiting; w.done = new Promise((r) => setTimeout(r, 60)).then(() => { waiting = null; return sendAll([...w.list.keys()]); }); }
  waiting.list.set(text, 1);
  return waiting.done.then((got) => got.get(text) ?? null);
}
async function sendAll(texts) {
  const got = new Map(), groups = [[]];
  let size = 0;
  for (const s of texts) { if (groups.at(-1).length >= 40 || (size && size + s.length > 6000)) { groups.push([]); size = 0; } groups.at(-1).push(s); size += s.length; }
  await Promise.all(groups.map(async (g) => {
    try { const out = await server(g, lang); if (Array.isArray(out) && out.length === g.length) g.forEach((s, i) => { if (typeof out[i] === 'string' && out[i].trim()) got.set(s, out[i]); }); } catch (e) { console.warn('translate', e); }
  }));
  return got;
}
// Plain text → the reader's language; the text itself when they can read it; null when nobody can translate it now.
export async function autoText(text, tapped = false) {
  if (!foreign(text)) return text;
  if (say(text) !== text) return say(text);
  if (memo.has(text)) return memo.get(text);
  const tr = await browser(tapped);
  let out = null;
  if (tr) try { out = await tr.translate(text); } catch {}
  if (!out && remote() && text.length <= 6000) out = await ask(text);
  if (out) { memo.set(text, out); keep(); }
  return out || null;
}
// Short words shown in many places (names of things, titles): from now on say() and h() know them. → true if there is something new.
export async function learn(list) {
  const todo = [...new Set(list)].filter((s) => s && s.length < 200 && foreign(s) && say(s) === s);
  const out = await Promise.all(todo.map((s) => autoText(s)));
  todo.forEach((s, i) => { if (out[i] && out[i] !== s) known.set(s, out[i]); });
  return todo.some((s) => known.has(s));
}
const textNodes = (el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) if (foreign(w.currentNode.nodeValue) || (isEn && /[\u4e00-\u9fff]/.test(w.currentNode.nodeValue))) out.push(w.currentNode); return out; };

// Something somebody wrote, on show in el (or several: title and text). Translates it in place and returns the line that goes under it:
// "auto-translated · see the original", or a button when it has to be asked for. Hidden when the reader can read it as it is.
export function bilingual(els, { small = false } = {}) {
  els = [els].flat().filter(Boolean);
  els.forEach(linkify); // before the pieces of text are remembered: addresses are not translated
  const note = document.createElement('div');
  note.className = 'article-lang' + (small ? ' article-lang--small' : '');
  note.hidden = true;
  const nodes = els.flatMap(textNodes).map((n) => ({ n, was: n.nodeValue, now: null }));
  if (!nodes.length) return note;
  const link = (label, fn) => Object.assign(document.createElement('button'), { type: 'button', textContent: label, onclick: (e) => { e.stopPropagation(); fn(e); } });
  const show = (translated) => {
    for (const x of nodes) x.n.nodeValue = translated ? x.now ?? x.was : x.was;
    note.replaceChildren(translated ? L('自动翻译 · ', 'Auto-translated · ') : L('原文 · ', 'Original · '), link(translated ? L('看原文', 'See original') : L('看翻译', 'See translation'), () => show(!translated)));
    note.hidden = false;
  };
  const run = async (tapped) => {
    await Promise.all(nodes.map(async (x) => { const lead = x.was.match(/^\s*/)[0], tail = x.was.match(/\s*$/)[0], out = await autoText(x.was.trim(), tapped); x.now = out ? lead + out.trim() + tail : null; }));
    return nodes.some((x) => x.now && x.now !== x.was);
  };
  const offer = () => {
    note.replaceChildren(link(L('翻译', 'Translate'), async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = L('翻译中…', 'Translating…');
      const all = nodes.map((x) => x.was.trim()).join('\n');
      if (self.Translator || remote()) { if (await run(true)) return show(true); }
      b.disabled = false; b.textContent = L('用 Google 翻译打开 ↗', 'Open in Google Translate ↗');
      b.onclick = (ev) => { ev.stopPropagation(); window.open(googleTranslateUrl(all), '_blank', 'noopener'); };
    }));
    if (broken === 'allowance') note.append(' · ' + L('你这个月的 AI 额度用完了', 'Your AI allowance for this month is used up'));
    if (aiTranslate.offered() && !aiTranslate.on()) note.append(' · ', link(L('打开 AI 自动翻译', 'Turn on AI translation'), async (e) => {
      aiTranslate.set(true); e.currentTarget.disabled = true; e.currentTarget.textContent = L('翻译中…', 'Translating…');
      (await run(false)) ? show(true) : offer();
    }));
    note.hidden = false;
  };
  run(false).then((ok) => (ok ? show(true) : offer()));
  return note;
}
export const googleTranslateUrl = (text) => `https://translate.google.com/?sl=${isEn ? 'zh-CN' : 'en'}&tl=${isEn ? 'en' : 'zh-CN'}&op=translate&text=${encodeURIComponent(String(text).slice(0, 1500))}`;

// Inline pair for one-off UI strings: L('中文', 'English')
export const L = (zh, en) => (isEn ? en : zh);
