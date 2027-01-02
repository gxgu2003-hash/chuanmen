// 搭小屋: what a member sees before their house exists (gate.js), and again when they want another one (?setup).
// The same screens make every further scene (?setup&s=new) and make one again (?setup&s=<id>).
// Three ways: photos of a real room, a few words (both from-photos.js, by AI), or put together here. All end in the same screen,
// where colours and furniture are chosen, and become the same kind of house (starter.js). Nothing is saved before 住进去.
import { T } from './i18n.js';
import { readyScenes } from './scenes.js';
import { keepOwn } from './room.js';
import * as THREE from 'three';
import { tipBox } from './tips.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as content from './content.js';
import { h, toast } from './dom.js';
import { buildWorld } from './world.js';
import { bakeStatic } from './kit.js';
import { cutWalls } from './walls.js';
import { mountAccount } from './account.js';
import { SIDE_STYLES } from './walls.js';
import { AROUND } from './surroundings.js';
import { myLands } from './lands.js';
import { outdoor, BALCONY, defaultsOutside } from './starter.js';
import { SIZES, WALLS, FLOORS, PIECES, pieceById, defaults, standardOpenings, makeHouse } from './starter.js';
import { readRoom, readLook, readWish, roomFromWords, canRead, MAX_PHOTOS, MAX_WISH, MAX_NOTE } from './from-photos.js';
import { ownAi, findJson, readAnswer } from './own-ai.js';
import { isOwnRoom } from './own-room.js';
import { fromLink, fromFiles, pack, reason } from './page-import.js';
import { mountFrame } from './page-frame.js';
import { createPace } from './pace.js';
import { askOut } from './page-scene.js';
import { isOn } from './features.js';
import { demo } from './demo.js';

const ICON = {
  photo: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M7 15h8l3-5h12l3 5h8v24H7z"/><circle cx="24" cy="26" r="7.5"/></svg>',
  words: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M7 9h34v24H22l-9 8v-8H7z"/><path d="M15 18h18M15 25h11"/></svg>',
  ai: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><rect x="15" y="15" width="26" height="26" rx="4"/><path d="M33 15v-4a4 4 0 0 0-4-4H11a4 4 0 0 0-4 4v18a4 4 0 0 0 4 4h4"/><path d="m28 21 2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></svg>',
  link: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="m20 28 8-8"/><path d="m22 15 5-5a8 8 0 0 1 11 11l-5 5"/><path d="m26 33-5 5a8 8 0 0 1-11-11l5-5"/></svg>',
  build: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M6 22 24 8l18 14"/><path d="M11 19v21h26V19"/><path d="M20 40V28h8v12"/></svg>',
};
const SIDE_NAMES = { north: '北边', west: '西边', east: '东边', south: '南边' };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// first: no house yet. scene: null for the house itself, or { id, name, isNew } · scenes: all of them (content.js: loadScenes)
export function showSetup({ first = true, scene = null, scenes = { garden: false, hidden: [], list: [] }, now = {} } = {}) {
  const what = scene ? '场景' : '小屋', home = scene?.from ? content.sceneUrl('', scene.from) : content.sceneUrl(scene && !scene.isNew ? scene.id : '');
  let out = !!now.outside, said = out; // is it a place outdoors? asked before the photos and the words · said: not only assumed
  const fresh = () => ({ room: null, wanted: out ? defaultsOutside() : defaults(!!scene), sides: out ? { ...BALCONY } : {}, around: now.around || 'grass' });
  const state = { name: scene?.name || '', shut: !!scene?.from && scenes.hidden.includes(scene.from), size: { ...SIZES.medium }, look: { wall: WALLS[0], floor: FLOORS[0] }, ...fresh(), away: new Set() };
  const view = createView();
  const plan = () => {
    const r = state.room;
    return makeHouse({ size: state.size, look: state.look, sides: state.sides, around: state.around, wanted: state.wanted, openings: r?.openings || standardOpenings(state.size), items: (r?.items || []).map(strip), mats: r?.mats, covers: r?.covers, taken: r?.taken, extra: r?.extra, away: state.away });
  };
  const strip = ({ type, dim, color, photos, world, ...it }) => it;
  let shown = null;
  function draw(fresh = false) { shown = plan(); view.show(shown, fresh); return shown.full; }

  const card = h('div', { class: 'su' }), corner = h('div', { class: 'acct gate-acct su-acct' });
  document.body.append(card, corner);
  document.body.classList.add('at-setup');
  mountAccount(corner);
  const screen = (cls, ...kids) => { card.className = 'su ' + cls; card.replaceChildren(...kids.flat().filter(Boolean)); card.scrollTop = 0; document.getElementById('pn-toast')?.classList.remove('on'); view.fit(cls === 'su--make'); };
  const gifts = h('div', { hidden: true }); // presents that came before the house (presents.js)
  const back = (fn) => h('button', { type: 'button', class: 'su-back', onclick: fn }, '‹ 返回');
  const mainBtn = (text, fn) => h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: fn }, text);

  /* ---------- 1. how? ---------- */
  let ready = null; // can photos be read? asked once, early
  const asked = canRead().then((r) => (ready = r));
  function start() {
    if (state.room) { Object.assign(state, fresh()); draw(true); }
    state.away.clear();
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => fromFile(file.files[0]) });
    const way = (icon, title, text, fn) => h('button', { type: 'button', class: 'su-way', onclick: fn }, h('i', { html: icon, 'aria-hidden': 'true' }), h('b', {}, title), h('span', {}, text));
    const shows = isOn('demo'), ready = (x) => h('button', { type: 'button', class: 'su-chip', 'data-tap': '现成的例子', onclick: () => { wish = T(x); if (out !== (x === READY[3])) { out = !out; Object.assign(state, fresh()); draw(true); } words(); } }, x); // the last one is outdoors
    screen('su--start', h('h1', {}, first ? '搭一间你的小屋' : scene?.isNew && !scene.from ? '加一个新场景' : scene ? T`重新搭「${scene.name}」` : '重新搭一间小屋'), h('p', { class: 'lg-msg' }, shows ? '不用会画图，也不用自己摆。之后随时能改。' : '选一种方式开始，之后随时能改。'), shows ? [demo(), h('h3', { class: 'su-ready' }, '没想好？点一个试试'), h('div', { class: 'su-chips su-examples' }, READY.map(ready))] : null,
      h('div', { class: 'su-ways' },
        way(ICON.photo, '上传照片', shows ? '拍一两张就行，AI 照着搭，一般一两分钟' : '串门的 AI 照着真实的样子搭，会用掉额度', photos),
        way(ICON.words, '用文字描述', shows ? '一句话就行，AI 帮你想好，再搭出来' : '说说想要什么样的，串门的 AI 帮你搭，会用掉额度', words),
        way(ICON.ai, '用自己的 AI 搭', '不花这里的额度。复制一段提示词给你的 AI，再把它的回答带回来', () => own(start)),
        way(ICON.build, '自己搭', '选大小、颜色和家具，一分钟就好', () => { draw(true); make(); }),
        scene ? way(ICON.link, '贴链接或传文件', '你在别处做好的 3D 页面，整个搬进来，比如 GitHub 上的', link) : null),
      shows ? h('p', { class: 'gate-small' }, '照片、文字和上面的例子都用串门的 AI，算在你的额度里。') : null,
      scene?.isNew && !scene.from ? h('div', { class: 'gate-links' }, readyScenes(scenes)) : null,
      h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => file.click() }, T`我有做好的${what}文件`), first ? null : h('a', { class: 'pn-link', href: home }, '不搭了，回去')), file);
    if (first && isOn('nohouse')) { card.querySelector('h1').before(gifts); if (!gifts.dataset.on) { gifts.dataset.on = 1; import('./presents.js').then((m) => m.giftCorner(gifts)).catch((e) => console.warn(e)); } }
  }
  // 用自己的 AI: the text for it holds what was written so far; photos go along by hand. from: the screen before.
  function own(from) {
    const box = h('textarea', { class: 'pn-input su-text', rows: 3, maxlength: 1500, 'aria-label': '你想要的样子', placeholder: '想要什么样的？随便写。要照着照片搭，就把照片一起发给你的 AI', oninput: () => { ownText = box.value; } });
    box.value = ownText;
    screen('su--photos', back(from), h('h2', {}, '用自己的 AI'), whereRow(), box, picked.length ? h('div', { class: 'su-photos su-photos--small' }, picked.map((p) => h('div', { class: 'su-photo', style: { backgroundImage: `url("${p.src}")` } }))) : null,
      ownAi('room', () => ({ text: ownText, photos: picked.length > 0, place: place() }), (room) => { use(room); make(() => own(from)); }));
  }
  let ownText = '';
  // 贴链接或传文件: a page made elsewhere becomes this scene as it is (page-import.js), shown in a closed frame (page-frame.js).
  let linkText = '';
  function link() {
    const url = h('input', { class: 'pn-input', type: 'url', inputmode: 'url', autocapitalize: 'off', spellcheck: 'false', 'aria-label': '链接', placeholder: 'https://github.com/…', value: linkText, oninput: () => { linkText = url.value; }, onkeydown: (e) => { if (e.key === 'Enter' && url.value.trim()) read(() => fromLink(url.value, count)); } });
    const files = h('input', { type: 'file', multiple: true, hidden: true, onchange: () => { if (files.files.length) read(() => fromFiles([...files.files], count)); } });
    const msg = h('p', { class: 'su-note', hidden: true, role: 'status' }), go = mainBtn('读进来', () => { if (url.value.trim()) read(() => fromLink(url.value, count)); else url.focus(); }), pick = h('button', { type: 'button', class: 'pn-btn', onclick: () => { files.value = ''; files.click(); } }, '传文件');
    const say = (text) => { msg.hidden = false; msg.textContent = text; }, count = (n) => say(T`正在读，已经拿到 ${n} 个文件……`);
    let gone = false;
    async function read(get) {
      go.disabled = pick.disabled = true; say(T('正在读……'));
      try { const got = await get(); if (!gone && msg.isConnected) lookAt(got); } catch (e) { console.warn(e); say(reason(e)); } finally { go.disabled = pick.disabled = false; }
    }
    screen('su--photos', back(() => { gone = true; if (now.page) location.href = home; else start(); }), h('h2', {}, '贴链接或传文件'),
      h('p', { class: 'lg-msg' }, '公开的 GitHub 项目、GitHub 网页，或者你自己的网页都可以。只有文件的话，html、压缩包或者一起选中几个文件都行。'), url, go, pick, files, msg,
      h('p', { class: 'gate-small' }, '搬进来的是一份复制品，原来的不会变。只搬你自己做的，或者对方同意的。'), h('p', { class: 'gate-small' }, '还需要打包的源代码项目用不了，先让 AI 给你一个能直接打开的 html。'));
    url.focus();
  }
  function lookAt(got) {
    const stage = h('div', { class: 'pg-try' }); document.body.append(stage); document.body.classList.add('trying');
    const frame = mountFrame(stage, got, { out: askOut, bad: (m) => console.warn('page:', m) }), end = () => { frame.stop(); stage.remove(); document.body.classList.remove('trying'); };
    if (!state.name) state.name = got.title;
    const go = mainBtn('放进我的家', async () => {
      go.disabled = true;
      try { const page = await pack(got, content.uploadMedia, (n, all) => { go.textContent = T`正在放进来 ${n}/${all}`; }); await save(go, { house: { page }, room: {} }); }
      catch (e) { console.warn(e); toast(reason(e), 6000); go.disabled = false; go.textContent = T('再试一次'); }
    });
    const pages = [...got.files.keys()].filter((p) => /\.html?$/i.test(p)).length;
    screen('su--make su--page', h('div', { class: 'su-head' }, back(() => { end(); link(); }), h('h2', {}, '看看对不对')),
      h('p', { class: 'lg-msg' }, '这就是放进来以后的样子，可以直接在里面点点看。'),
      h('p', { class: 'gate-small' }, pages > 1 ? T`一共 ${got.files.size} 个文件，里面 ${pages} 个页面，互相跳转都保留。` : T`一共 ${got.files.size} 个文件。`),
      got.left.length ? h('p', { class: 'su-note' }, T`有 ${got.left.length} 个文件没拿到：${got.left.slice(0, 4).join('、')}`) : null,
      h('div', { class: 'su-foot' }, nameField(), go));
  }
  const ownLink = (from, text) => h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => { ownText = text(); own(from); } }, '用自己的 AI 搭，不花这里的额度 ›'));
  const use = (room) => { Object.assign(state, { room, size: { ...room.size }, look: { ...room.look }, sides: { ...room.sides }, around: room.around, wanted: new Set(), away: new Set() }); draw(true); };
  function notReady(note, go) { // says so when the AI is not switched on
    asked.then(() => {
      if (ready || !note.isConnected) return;
      note.hidden = false; go.disabled = true;
      note.replaceChildren(T('AI 生成现在用不了。可以先自己搭一间，之后再换掉。'), h('button', { type: 'button', class: 'pn-link', onclick: () => { draw(true); make(); } }, '先自己搭 ›'));
    });
  }

  // Indoors or outdoors, before the AI begins. then(): what else on the screen depends on it.
  function whereRow(then = () => {}) {
    const row = h('div', { class: 'su-chips', role: 'group', 'aria-label': '室内还是户外' }), paint = () => row.replaceChildren(...[[false, '室内'], [true, '户外：阳台、院子']].map(([v, n]) => h('button', { type: 'button', class: 'su-chip' + (out === v ? ' on' : ''), 'aria-pressed': String(out === v), onclick: () => { if (out === v) return; out = v; said = true; Object.assign(state, fresh()); draw(true); paint(); then(); } }, n)));
    paint(); return row;
  }
  const place = () => (!said ? '' : out ? 'outdoor' : 'indoor'); // not said: the AI finds out

  /* ---------- 2a. photos ---------- */
  let picked = [], note = '', seenFor = ''; // { file, src }; what the owner adds in words; which photos and words the description is about
  function photos() {
    const seen = () => (out ? '拍到地面、栏杆或围栏、大件东西，还有外面的风景' : '拍到墙、地板、窗户、门和大件家具'), what2 = h('li', {}, seen());
    const input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => {
      const more = [...input.files].filter((f) => f.type.startsWith('image/') || /\.hei[cf]$/i.test(f.name));
      if (picked.length + more.length > MAX_PHOTOS) toast(T`最多 ${MAX_PHOTOS} 张`);
      picked.push(...more.slice(0, MAX_PHOTOS - picked.length).map((f) => ({ file: f, src: URL.createObjectURL(f) })));
      input.value = ''; paint();
    } });
    const grid = h('div', { class: 'su-photos' }), go = mainBtn('下一步', look), warn = h('p', { class: 'su-note', hidden: true });
    const words = h('textarea', { class: 'pn-input su-text', rows: 3, maxlength: MAX_NOTE, 'aria-label': '补充说明', placeholder: '想补充什么？可以不写。比如：床单其实是蓝色的，纸箱不要放进去，窗边多放一盆植物', oninput: () => { note = words.value; } });
    words.value = note;
    function paint() {
      grid.replaceChildren(...picked.map((p, i) => h('div', { class: 'su-photo', style: { backgroundImage: `url("${p.src}")` } }, h('button', { type: 'button', 'aria-label': T`去掉第 ${i + 1} 张`, onclick: () => { URL.revokeObjectURL(p.src); picked.splice(i, 1); paint(); } }, '×'))),
        ...(picked.length < MAX_PHOTOS ? [h('button', { type: 'button', class: 'su-add', onclick: () => input.click() }, h('b', {}, '＋'), picked.length ? '再加几张' : '选照片')] : []));
      go.disabled = !picked.length || ready === false;
    }
    screen('su--photos', back(start), h('h2', {}, '上传照片'), whereRow(() => { what2.textContent = T(seen()); }),
      h('ul', { class: 'su-tips' }, h('li', {}, '全景照最好，或者站在四个角落各拍一张'), what2, h('li', {}, '收起有名字、地址的东西，人也别入镜')),
      grid, input, words, warn, go, h('p', { class: 'gate-small' }, 'AI 会先写一段描述给你看，你改好、点头了才开始搭。'), h('p', { class: 'gate-small' }, '照片会发给 AI（Anthropic 的 Claude）看，用来搭场景。串门不保存这些照片。'), ownLink(photos, () => note));
    paint();
    notReady(warn, go);
  }
  async function look() { // what the AI sees, in words
    const about = JSON.stringify([picked.map((p) => p.src), note.trim(), place()]), files = picked.map((p) => p.file);
    const check = () => agree(photos, (step) => readRoom(files, brief.description, step, place()), '正在照着照片和描述，认出里面的每样东西……', picked);
    if (brief && seenFor === about) return check(); // nothing changed: keep what was corrected
    const turn = ++thinking;
    waiting('正在看照片，写一段描述给你核对', photos);
    try {
      const b = await readLook({ files, text: note }, 'room', place());
      if (turn !== thinking) return;
      brief = b; seenFor = about; check();
    } catch (e) { if (turn !== thinking) return; console.warn(e); photos(); toast(e.message, 6000); }
  }

  /* ---------- 2b. a few words: first what they mean, then the room ---------- */
  let wish = '', brief = null; // kept when going back
  const READY = ['海边的小书房，一整面墙的书', '猫咪咖啡馆，暖暖的灯光', '森林里的小木屋，有壁炉', '种满花的阳台，能喝茶'];
  const EXAMPLES = ['海边的小书房，安静，能喝茶看书', '复古唱片店，暖暖的灯光', '适合一个人窝着的卧室'];
  function words() {
    const note = h('p', { class: 'su-note', hidden: true });
    const box = h('textarea', { class: 'pn-input su-text', rows: 5, maxlength: MAX_WISH, 'aria-label': '你想要的房间', placeholder: '随便说，几个字也行。比如用来做什么、想要什么感觉、一定要有什么' });
    box.value = wish;
    const go = mainBtn('下一步', () => think(null)), typed = () => { wish = box.value; go.disabled = !wish.trim() || ready === false; };
    box.addEventListener('input', typed);
    screen('su--photos', back(start), h('h2', {}, scene ? '说说你想要的场景' : '说说你想要的房间'), whereRow(), box,
      h('div', { class: 'su-chips su-examples' }, EXAMPLES.map((x) => h('button', { type: 'button', class: 'su-chip', onclick: () => { box.value = x; typed(); box.focus(); } }, x))),
      note, go, h('p', { class: 'gate-small' }, 'AI 会先理解你的意思，写一段更完整的描述给你看，你点头了才开始搭。'), ownLink(words, () => wish));
    typed(); notReady(note, go);
  }
  let thinking = 0;
  const waiting = (title, cancel) => screen('su--work', h('h2', {}, title), h('div', { class: 'su-bar su-bar--idle' }, h('i')), h('p', { class: 'lg-msg', role: 'status' }, '一般十几秒。'), tipBox('making'),
    h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => { thinking++; cancel(); } }, '取消')));
  async function think(answers) {
    const turn = ++thinking;
    waiting(answers ? '正在写成完整的描述' : '正在想你要的是什么样', words);
    try {
      const b = await readWish(wish, answers, place());
      if (turn !== thinking) return;
      brief = b; seenFor = '';
      if (b.questions.length) questions(b); else agree(words, (step) => roomFromWords(brief.description, step, place()), '正在画平面图，想好每件家具放哪……');
    } catch (e) { if (turn !== thinking) return; console.warn(e); words(); toast(e.message, 6000); }
  }
  function questions({ understood, questions: list }) {
    const said = list.map(() => '');
    const block = (q, i) => {
      const own = h('input', { class: 'pn-input', maxlength: 100, 'aria-label': T`${q.ask} 自己写`, placeholder: q.options.length ? '或者自己写' : '写在这里' });
      const chips = q.options.map((o) => h('button', { type: 'button', class: 'su-chip', 'aria-pressed': 'false', onclick: () => { said[i] = said[i] === o ? '' : o; own.value = ''; mark(); } }, o));
      const mark = () => chips.forEach((c, k) => { const on = said[i] === q.options[k]; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
      own.addEventListener('input', () => { said[i] = own.value; mark(); });
      return h('div', { class: 'su-q' }, h('h3', {}, q.ask), h('div', { class: 'su-chips' }, chips), own);
    };
    const answers = () => list.map((q, i) => ({ ask: q.ask, answer: said[i].trim() })).filter((x) => x.answer);
    screen('su--photos', back(words), h('h2', {}, list.length > 1 ? T`先问你 ${list.length} 个小问题` : '先问你一个小问题'), understood ? h('p', { class: 'lg-msg' }, understood) : null,
      list.map(block), mainBtn('下一步', () => think(answers())), h('p', { class: 'gate-small' }, '没选的，AI 会帮你定。'));
  }
  // The description, to be corrected before anything is built. from: the screen before; job: the building.
  function agree(from, job, doing, pics = []) {
    const box = h('textarea', { class: 'pn-input su-text su-text--long', rows: 9, maxlength: 1500, 'aria-label': '房间的描述' }), go = mainBtn('就这样，开始搭', () => {
      state.name = scene?.name || brief.name;
      run(job, () => agree(from, job, doing, pics), doing);
    });
    box.value = brief.description;
    box.addEventListener('input', () => { brief.description = box.value; go.disabled = !box.value.trim(); });
    screen('su--photos', back(from), h('h2', {}, '我打算这样搭'), brief.understood ? h('p', { class: 'lg-msg' }, brief.understood) : null,
      pics.length ? h('div', { class: 'su-photos su-photos--small' }, pics.map((p) => h('div', { class: 'su-photo', style: { backgroundImage: `url("${p.src}")` } }))) : null,
      box, h('p', { class: 'su-hint' }, '哪里不对，直接在上面改。改描述几乎不花 AI 额度，点了开始才用。'), go, ownLink(() => agree(from, job, doing, pics), () => brief.description));
  }

  /* ---------- the AI at work, for photos and words ---------- */
  async function run(job, again, doing) {
    const bar = h('i', {}), text = h('p', { class: 'lg-msg', role: 'status' }, doing);
    let at = 0.04, stop = false;
    const set = (v) => { at = Math.max(at, v); bar.style.width = at * 100 + '%'; };
    const creep = setInterval(() => set(at + (0.45 - at) * 0.02), 500); // the first look takes a while
    const stay = (e) => { e.preventDefault(); };
    addEventListener('beforeunload', stay);
    screen('su--work', h('h2', {}, scene ? '正在搭你的场景' : '正在搭你的房间'), h('div', { class: 'su-bar' }, bar), text, h('p', { class: 'gate-small' }, '一般要一两分钟，先别关这个页面。'), tipBox('making'), h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'pn-link', onclick: () => { stop = true; done(); again(); } }, '取消')));
    const done = () => { clearInterval(creep); removeEventListener('beforeunload', stay); };
    try {
      const room = await job((step, k, found) => {
        if (stop) return;
        if (found) { clearInterval(creep); text.textContent = T`有 ${found.items.length} 样东西，正在一件一件做出来……`; set(0.48); use(found); }
        if (step === 'build') set(0.48 + 0.5 * k);
      });
      if (stop) return;
      use(room); make();
      if (room.simple) toast('有几件家具没做细，先用简单的样子代替', 5000);
    } catch (e) {
      if (stop) return;
      console.warn(e); Object.assign(state, fresh()); draw(true); again(); toast(e.message, 6000);
    } finally { done(); }
  }

  /* ---------- 2c. a house that is already made ---------- */
  async function fromFile(file) {
    if (!file) return;
    try {
      const text = await file.text(), house = findJson(text);
      if (house.items && house.w && !house.walls) { use(readAnswer(text, 'room')); return make(); } // what an own AI made
      if (!isOwnRoom(house) || JSON.stringify(house).length > 900000) throw new Error('not a house');
      view.show({ house, room: {} }, true);
      const go = mainBtn('就用这间，住进去', () => save(go, { house, room: {} }));
      screen('su--make', h('div', { class: 'su-head' }, back(start), h('h2', {}, T`这是文件里的${what}`)), h('p', { class: 'lg-msg' }, '拖动画面可以转着看。住进去以后，家具和尺寸都还能改。'), h('div', { class: 'su-foot' }, nameField(), go));
    } catch (e) { console.warn(e); toast(T`这个文件不是${what}文件，或者坏了`, 4000); }
  }

  /* ---------- 3. colours and furniture ---------- */
  let tab = '家具';
  function make(before = start) {
    const body = h('div', { class: 'su-body' }), names = state.room ? ['家具', '颜色', '环境'] : ['大小', '环境', '颜色', '家具'];
    if (!state.room) tab = '大小'; else tab = '家具';
    const bar = h('div', { class: 'gate-tabs su-tabs', role: 'tablist' }), go = mainBtn('搭好了，住进去', () => save(go, shown));
    const change = (fresh) => { const before = new Set(shown.full), full = draw(fresh).filter((id) => !before.has(id)); if (full.length) toast(T`${full.map((id) => pieceById(id).name).join('、')}放不下了，房间大一点就能放`, 4000); paint(); };
    const chip = (name, on, fn, does) => h('button', { type: 'button', class: 'su-chip' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: fn }, name, does ? h('small', {}, does) : null);
    function toggle(id) {
      const p = pieceById(id), w = state.wanted;
      if (w.has(id)) { w.delete(id); for (const q of PIECES) if (q.upon === id) w.delete(q.id); }
      else { w.add(id); if (p.upon && !state.room?.covers[p.upon]) w.add(p.upon); }
      change();
      if (w.has(id) && shown.full.includes(id)) { w.delete(id); toast(T`${p.name}放不下，收起一两件或者把房间变大`, 4000); change(); }
    }
    const pieces = (list) => h('div', { class: 'su-chips' }, list.map((p) => chip(p.name, state.wanted.has(p.id) && !shown.full.includes(p.id), () => toggle(p.id), p.does)));
    const swatch = (value, now, name, fn) => h('button', { type: 'button', class: `su-swatch${same(value, now) ? ' on' : ''} ${value.kind || ''}`, style: { '--c': value.color || value }, 'aria-label': name, 'aria-pressed': String(same(value, now)), onclick: fn });
    const own = (now, fn) => h('label', { class: 'su-swatch su-own', style: { '--c': now }, title: '自己挑' }, h('input', { type: 'color', value: now, 'aria-label': '自己挑颜色', onchange: (e) => fn(e.target.value) }), '＋');
    const look = (more) => { Object.assign(state.look, more); shown = plan(); view.look(state.look); paint(); };
    function slider(key, name) {
      const out = h('output', {}, T`${state.size[key].toFixed(1)} 米`);
      return h('label', { class: 'su-range' }, h('span', {}, name, out), h('input', { type: 'range', min: key === 'h' ? 2.2 : 2.4, max: key === 'h' ? 3.4 : 6, step: 0.1, value: state.size[key], oninput: (e) => { state.size[key] = +e.target.value; out.textContent = T`${state.size[key].toFixed(1)} 米`; draw(); }, onchange: () => change() }));
    }
    const BODY = {
      大小: () => [h('div', { class: 'su-chips su-three' }, [['small', '小'], ['medium', '中'], ['large', '大']].map(([id, n]) => chip(n, same(state.size, SIZES[id]), () => { state.size = { ...SIZES[id] }; change(); }))),
        slider('w', '宽'), slider('l', '长'), slider('h', '高')],
      环境: () => [h('h3', {}, '室内还是户外'), h('div', { class: 'su-chips' }, [[false, '室内'], [true, '户外']].map(([v, n]) => chip(n, outdoor(state.sides) === v, () => {
        if (outdoor(state.sides) === v) return;
        state.sides = v ? { ...BALCONY } : {}; if (!state.room) state.wanted = v ? defaultsOutside() : defaults(!!scene); change();
      }))),
        outdoor(state.sides) ? [h('p', { class: 'su-hint' }, '阳台、露台、院子都行。每一边单独选。'), ['north', 'west', 'east', 'south'].map((id) => h('div', { class: 'su-side' }, h('span', {}, SIDE_NAMES[id]), h('div', { class: 'su-chips' }, SIDE_STYLES.map(([s, n]) => chip(n, (state.sides[id] || 'wall') === s, () => { state.sides = { ...BALCONY, ...state.sides, [id]: s }; change(); })))))] : null,
        h('h3', {}, '周围是什么'), h('div', { class: 'su-chips' }, [...AROUND, ...myLands()].map(([id, n]) => chip(n, state.around === id, () => { state.around = id; change(); })))],
      颜色: () => [h('h3', {}, '墙'), h('div', { class: 'su-swatches' }, WALLS.map((c, i) => swatch(c, state.look.wall, T`墙的颜色 ${i + 1}`, () => look({ wall: c }))), own(state.look.wall, (c) => look({ wall: c }))),
        h('h3', {}, '地板'), h('div', { class: 'su-swatches' }, FLOORS.map((f, i) => swatch(f, state.look.floor, T`地板 ${i + 1}`, () => look({ floor: f }))), own(state.look.floor.color || state.look.floor, (c) => look({ floor: state.look.floor.kind ? { ...state.look.floor, color: c } : c })))],
      家具: () => [
        state.room ? [h('h3', {}, '房间里的'), h('p', { class: 'su-hint' }, '不对的点一下就不放。'), h('div', { class: 'su-chips' }, state.room.items.map((it) => chip(it.name, !state.away.has(it.id), () => { const on = state.away.has(it.id); if (on) state.away.delete(it.id); else state.away.add(it.id); change(); })))] : null,
        h('h3', {}, '能点开的'), h('p', { class: 'su-hint' }, '以后点开它，就能在里面发帖子。'), pieces(PIECES.filter((p) => p.does && !state.room?.covers[p.id])),
        state.room ? null : [h('h3', {}, '其他家具'), pieces(PIECES.filter((p) => !p.does))],
        h('p', { class: 'su-hint' }, '摆在哪、换款式、加窗户，住进去以后点房间名字，再点「编辑房间」。')],
    };
    function paint() {
      const top = body.scrollTop;
      bar.replaceChildren(...names.map((n) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(n === tab), class: n === tab ? 'on' : '', onclick: () => { tab = n; paint(); body.scrollTop = 0; } }, n)));
      bar.style.gridTemplateColumns = `repeat(${names.length}, 1fr)`;
      body.replaceChildren(...BODY[tab]().flat(3).filter(Boolean));
      body.scrollTop = top;
    }
    paint();
    screen('su--make', h('div', { class: 'su-head' }, back(() => { if (!state.room || confirm(T('回去的话，这次生成的房间就没有了。确定吗？'))) before(); }), h('h2', {}, state.room ? '看看像不像' : scene ? '搭这个场景' : '搭你的小屋')), bar, body, h('div', { class: 'su-foot' }, nameField(), go));
  }

  /* ---------- 4. move in ---------- */
  const nameField = () => (scene?.isNew ? h('div', {}, h('label', { class: 'su-name' }, h('span', {}, '名字'), h('input', { class: 'pn-input', maxlength: 24, value: T(state.name), placeholder: T`场景 ${scenes.list.length + 2}`, oninput: (e) => { state.name = e.target.value; } })), whoField()) : null);
  function whoField() {
    const row = h('div', { class: 'su-name su-who', role: 'group', 'aria-label': '谁能看' }), draw = () => row.replaceChildren(h('span', {}, '谁能看'), ...[[false, '来串门的朋友'], [true, '只有我']].map(([v, t]) => h('button', { type: 'button', class: 'su-chip' + (state.shut === v ? ' on' : ''), 'aria-pressed': String(state.shut === v), onclick: () => { state.shut = v; draw(); } }, t)));
    draw(); return row;
  }
  async function save(btn, { house, room }) {
    btn.disabled = true; btn.textContent = T('正在搬进去……');
    try {
      content.setOwner(true);
      if (scene) content.useScene(scene.id);
      const { size, items, added, openings, sides, around, inner, look, ...rest } = (await content.loadRoom()) || {}; // the garden and what I made clickable stay as they are
      const mine = keepOwn(added, house.page ? [1.5, 0, 1.5] : [house.size.w / 2, 0, house.size.l * 0.6]); // what was made from photos moves in too
      const arranged = { ...rest, ...room, ...(mine.length ? { added: [...(room.added || []), ...mine] } : {}) };
      if (first || scene?.isNew) { await content.saveRoom(arranged); await content.saveHouse(house); }
      else await content.replaceHouse(house, arranged); // how it was is kept: 撤回 in 编辑房间 (remake.js)
      if (scene?.isNew) { // last, so a scene in the list always has its room; read again: another device may have added one
        const all = await content.loadScenes();
        if (!all.list.some((s) => s.id === scene.id)) await content.saveScenes(((s, id, to) => (isOn('map') || s.sets ? content.intoSet(s, id, to) : s))({ ...(scene.from ? content.putAway(all, scene.from) : all), hidden: state.shut ? [...all.hidden, scene.id] : all.hidden, list: [...all.list, { id: scene.id, name: state.name.trim().slice(0, 24) || `房间 ${all.list.length + 2}`, ...(scene.from ? { from: scene.from } : {}), ...(house.page ? { page: true } : {}) }] }, scene.id, house.page ? 'new' : sessionStorage.getItem('cm-into') || 'new'));
      } else if (scene) { // from a page to a room, or the other way round
        const all = await content.loadScenes(), x = all.list.find((s) => s.id === scene.id);
        if (x && !!x.page !== !!house.page) await content.saveScenes({ ...all, list: all.list.map((s) => (s === x ? { ...s, page: !!house.page } : s)) });
      }
      sessionStorage.setItem('cm-new', first ? '1' : 'again');
      location.href = content.sceneUrl(scene?.id || '');
    } catch (e) { console.warn(e); toast('没存上，网络可能不好。再点一次试试', 5000); btn.disabled = false; btn.textContent = T('再试一次'); }
  }

  draw(true); if (now.page) link(); else start();
  window.__setup = { state, view, plan, make, layoutOf: () => shown }; // for checks
}

/* ---------------- the picture behind it ---------------- */
function createView() {
  const host = document.getElementById('scene'), renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; const pace = createPace(renderer, { resize: () => resize() });
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 140), controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 3, maxDistance: 26, minPolarAngle: 0.25, maxPolarAngle: 1.32, enablePan: false });
  scene.add(new THREE.HemisphereLight('#fff6e6', '#7d6a58', 1.9));
  const sun = new THREE.DirectionalLight('#fff0d8', 2.3);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 44 });
  scene.add(sun, sun.target);
  let world = null, base = null, making = false, seen = null;

  // The house is built once; what is chosen after that only moves, hides and recolours what is there.
  function show({ house, room }, fresh) {
    if (fresh || !world) {
      if (world) { scene.remove(world.root); world.root.traverse((o) => { if (o.userData.baked || o.userData.floor) o.geometry.dispose(); }); }
      world = buildWorld(scene, { house, yard: false }); base = house;
      bakeStatic(world.root); world.room.bake(); world.garden.bake();
      for (const w of world.walls) { bakeStatic(w.full); bakeStatic(w.stub); }
      for (const c of world.cats) c.visible = false;
      world.setLayout(room);
    } else world.setLayout({ size: house.size, items: { ...posesIn(house), ...merge(house, room) }, openings: room.openings || openingsIn(house), added: room.added, inner: room.inner, floors: room.floors, sides: { north: 'wall', east: 'wall', south: 'wall', west: 'wall', ...house.sides }, around: house.around || 'grass' });
    world.setFront(house.front);
    aim();
  }
  const merge = (house, room) => { const p = posesIn(house); return Object.fromEntries(Object.entries(room.items || {}).map(([id, o]) => [id, { ...p[id], ...o }])); };
  function posesIn(house) {
    const out = {};
    for (const i of house.items) out[i.id] = { x: i.at[0], y: i.at[1], z: i.at[2], r: i.r || 0 };
    for (const [id, k] of Object.entries(house.keep || {})) out[id] = { x: k.at[0], y: k.at[1], z: k.at[2], r: k.r || 0 };
    return out;
  }
  const openingsIn = (house) => Object.entries(house.walls).flatMap(([wall, list]) => list.map((o) => ({ id: o.id, wall, kind: o.kind, u: (o.u0 + o.u1) / 2, w: o.u1 - o.u0, sill: o.sill, h: o.head - o.sill, style: o.style, curtain: !!o.curtain })));

  // The room fills the part of the screen the card leaves free.
  function aim(force = false) {
    const s = world.room.size, W = host.clientWidth, H = host.clientHeight, phone = W < 760;
    if (!W || !H) return;
    const freeW = phone ? W : W - (making ? 400 : W < 1000 ? 0 : 600), freeH = phone ? H * 0.46 : H; // as in setup.css
    camera.aspect = W / H; camera.setViewOffset(W, H, (W - freeW) / 2, (H - freeH) / 2, W, H); camera.updateProjectionMatrix();
    const key = JSON.stringify([s, making, phone, W, H]);
    if (key === seen && !force) return;
    seen = key;
    const target = new THREE.Vector3(s.w / 2, s.h * 0.32, (s.l + (s.d || 0)) / 2), half = Math.tan((camera.fov / 2) * (Math.PI / 180));
    const span = Math.hypot(s.w, s.l + (s.d || 0)), dist = Math.max((span * 0.56) / (half * (freeW / H)), (span * 0.36 + s.h * 0.42) / (half * (freeH / H))) + 0.6;
    const dir = making ? new THREE.Vector3(6.6, 8.2, 7.4).normalize() : new THREE.Vector3(5, 5.6, 6.4).normalize();
    controls.maxDistance = Math.max(26, dist * 1.5);
    controls.target.copy(target); camera.position.copy(target).addScaledVector(dir, dist);
    sun.position.set(target.x + 3, 11, target.z + 6); sun.target.position.copy(target);
  }
  const resize = () => { const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return; renderer.setSize(W, H, false); if (world) aim(); };
  new ResizeObserver(resize).observe(host);
  resize();
  (function frame(now) {
    requestAnimationFrame(frame);
    if (!world || document.hidden || !pace.due(now || 0)) return;
    controls.autoRotate = !making && !matchMedia('(prefers-reduced-motion: reduce)').matches; controls.autoRotateSpeed = 1; // at 30 pictures a second
    controls.update(); cutWalls(world.walls, camera);
    for (const f of world.anim) f((now || 0) / 1000);
    renderer.render(scene, camera);
  })();
  return { show, look: (l) => world.setLook(l), fit: (on) => { making = on; aim(); }, get world() { return world; }, get base() { return base; }, camera };
}
