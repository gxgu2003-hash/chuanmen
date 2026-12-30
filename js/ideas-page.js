// ideas.html: my inner world. Every idea is a star; click one to read it.
// Open to me (I can add, change and delete here), and to visitors once I have answered ten of their replies (content.js innerDoor).
import * as content from './content.js';
import { h, toast } from './dom.js';
import { ideaTalk } from './idea-talk.js';
import { tipBox } from './tips.js';
import { T, L, field, say, bilingual, learn, applyDom } from './i18n.js';

applyDom();
const main = document.getElementById('ip-main');
const card = document.getElementById('ip-card');
const viewBtn = document.getElementById('ip-view');
viewBtn.textContent = L('列表', 'List');
main.append(h('div', { class: 'wait-page' }, tipBox('desk')));
await content.ready;
import('./clicks.js').then((m) => m.startClicks());
document.getElementById('ip-title').textContent = L(content.ownerName() ? `${content.ownerName()}的精神世界` : '精神世界', 'Inner world');
document.getElementById('ip-back').href = content.pageUrl('index.html');
const owner = content.isOwner();

/* twinkling background */
const sky = document.getElementById('sky');
const g = sky.getContext('2d');
const dust = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + 0.2, p: Math.random() * 6 }));
function drawSky(t) {
  sky.width = innerWidth * devicePixelRatio; sky.height = innerHeight * devicePixelRatio;
  g.scale(devicePixelRatio, devicePixelRatio);
  for (const d of dust) {
    g.globalAlpha = 0.35 + 0.35 * Math.sin(t / 900 + d.p);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(d.x * innerWidth, d.y * innerHeight, d.r, 0, 7); g.fill();
  }
  requestAnimationFrame(drawSky);
}
requestAnimationFrame(drawSky);

// string → stable number in [0,1), well mixed so similar ids land far apart
const hash = (s) => {
  let x = 2166136261;
  for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619);
  x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};

// The closed door. preview = I am looking at what visitors see.
async function locked(preview = false) {
  const door = preview ? { count: 0, needs: content.DOOR_NEEDS } : await content.innerDoor();
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const isMe = !owner && (content.isCloud() ? content.canBeOwner() : local); // logged in, but looking as a visitor
  viewBtn.hidden = true;
  main.replaceChildren(h('div', { class: 'ip-locked' },
    h('div', { class: 'ip-door' }, '🚪'),
    h('h2', {}, L('这扇门还没打开', 'This door is still closed')),
    h('p', {}, L(`小屋里的小人会冒出一些想法。点开聊聊。等主人回了你 ${door.needs} 条，门就会为你打开。`, `In the little house, thoughts pop up now and then. Tap one and talk about it. Once ${door.needs} of your replies have been answered, this door opens for you.`)),
    door.count ? h('p', { class: 'ip-count' }, L(`主人已经回了你 ${door.count} 条`, `${door.count} answered so far`)) : null,
    preview ? h('button', { type: 'button', class: 'ip-btn ip-btn--main', onclick: () => { viewBtn.hidden = false; paint(); } }, '看好了，回去')
      : h('a', { class: 'ip-btn ip-btn--main', href: content.pageUrl('index.html') }, L('回小屋看看', 'Back to the house')),
    isMe ? h('button', { type: 'button', class: 'ip-btn ip-me', onclick: async () => { await content.setOwner(true); location.reload(); } }, '我是主人，进去') : null,
  ));
}

function openCard(idea) {
  card.hidden = false;
  const tx = field(idea, 'text');
  const textEl = h('p', { class: 'ip-text' });
  textEl.textContent = tx.text;
  card.replaceChildren(h('div', { class: 'ip-card-in' },
    h('button', { type: 'button', class: 'ip-x', onclick: () => (card.hidden = true) }, '×'),
    textEl, bilingual(textEl, { small: true }),
    h('div', { class: 'ip-meta' }, [content.fmtDate(idea.date), ...(idea.tags || []).map((t) => '#' + say(t))].filter(Boolean).join('  ')),
    h('div', { class: 'ip-row' },
      h('button', { type: 'button', class: 'ip-btn', onclick: () => openCard(ideas[Math.floor(Math.random() * ideas.length)]) }, L('再看一颗 ✦', 'Another star ✦')),
      owner ? h('button', { type: 'button', class: 'ip-btn', onclick: () => editCard(idea) }, '编辑') : null,
      owner ? h('button', { type: 'button', class: 'ip-link', onclick: async () => { if (confirm(T('删掉这个想法？7 天内能恢复。'))) { await content.deleteIdea(idea.id); card.hidden = true; start(); } } }, '删除') : null),
    h('div', { class: 'ip-talk' }, ideaTalk(idea)),
  ));
}
const splitTags = (s) => s.split(/[,，、\s]+/).map((t) => t.replace(/^#/, '').trim()).filter(Boolean);
function editCard(idea) {
  const text = h('textarea', { class: 'ip-edit', rows: '5', 'aria-label': '想法' }, idea.text);
  const tags = h('input', { class: 'ip-edit', 'aria-label': '标签', placeholder: '标签，用逗号分开', value: (idea.tags || []).join('，') });
  const date = h('input', { class: 'ip-edit', type: 'date', 'aria-label': '日期', value: idea.date || '' });
  const save = h('button', { type: 'button', class: 'ip-btn', onclick: async () => {
    const t = text.value.trim();
    if (!t) { text.focus(); return; }
    save.disabled = true;
    try {
      const next = { ...idea, text: t, tags: splitTags(tags.value), date: date.value || idea.date };
      await content.saveIdea(next);
      await start();
      toast('改好了');
      openCard(next);
    } catch (e) { console.warn(e); toast('没保存上，再点一次试试'); save.disabled = false; }
  } }, '保存');
  card.replaceChildren(h('div', { class: 'ip-card-in' }, text, tags, date,
    h('div', { class: 'ip-row' }, save, h('button', { type: 'button', class: 'ip-link', onclick: () => openCard(idea) }, '取消'))));
  text.focus();
}
// a tap beside the card closes it, unless something is being written there
card.addEventListener('click', (e) => { if (e.target === card && !card.querySelector('.ip-edit')) card.hidden = true; });

let ideas = [], view = 'stars', tag = '';

function paint() {
  const shown = ideas.filter((i) => !tag || (i.tags || []).includes(tag));
  const tags = [...new Set(ideas.flatMap((i) => i.tags || []))];
  const chips = h('div', { class: 'ip-chips' }, ['', ...tags].map((t) => h('button', { type: 'button', class: 'ip-chip' + (t === tag ? ' on' : ''), onclick: () => { tag = t; paint(); } }, t ? '#' + t : L('全部', 'All'))));
  const add = owner ? h('div', {}, addForm(), h('p', { class: 'ip-rule' }, T`访客的回复被你回满 ${content.DOOR_NEEDS} 条，才能进到这里。`, h('button', { type: 'button', class: 'ip-link', onclick: () => locked(true) }, '看看没打开时的门'))) : null;
  if (view === 'stars') {
    const field = h('div', { class: 'ip-field' }, shown.map((i) => {
      const x = 6 + hash(i.id) * 88, y = 6 + hash(i.id + 'y') * 80, s = 10 + Math.min(18, i.text.length / 4);
      return h('button', { type: 'button', class: 'ip-star', style: { left: innerWidth < 760 ? `clamp(68px, ${x}%, calc(100% - 68px))` : x + '%', top: y + '%', '--s': s + 'px', '--d': (hash(i.id + 'd') * 4).toFixed(2) + 's' }, title: i.text.slice(0, 30), onclick: () => openCard(i) }, h('span', {}, i.text.slice(0, 12) + (i.text.length > 12 ? '…' : '')));
    }));
    main.replaceChildren(h('p', { class: 'ip-lead' }, L(`这里有 ${ideas.length} 颗星星，每一颗都是我脑子里的一个想法。`, `${ideas.length} stars here — each one is a thought from my head.`)), chips, add, field);
  } else {
    main.replaceChildren(chips, add, h('div', { class: 'ip-list' }, shown.map((i) => h('button', { type: 'button', class: 'ip-item', onclick: () => openCard(i) },
      h('p', {}, i.text), h('small', {}, [content.fmtDate(i.date), ...(i.tags || []).map((t) => '#' + say(t))].join('  '))))));
  }
}

function addForm() {
  const text = h('textarea', { class: 'ip-input', rows: '2', placeholder: '（主人）又想到什么了？' });
  const tags = h('input', { class: 'ip-input', placeholder: '标签，用逗号分开' });
  return h('div', { class: 'ip-add' }, text, h('div', { class: 'ip-row' }, tags,
    h('button', { type: 'button', class: 'ip-btn ip-btn--main', onclick: async () => {
      const t = text.value.trim();
      if (!t) return toast('先写点什么');
      await content.saveIdea({ id: content.uid('idea'), date: new Date().toLocaleDateString('sv'), text: t, tags: splitTags(tags.value) });
      toast('一颗新星星 ✦');
      start();
    } }, '放进星空')));
}

viewBtn.addEventListener('click', () => { view = view === 'stars' ? 'list' : 'stars'; viewBtn.textContent = view === 'stars' ? L('列表', 'List') : L('星空', 'Stars'); paint(); });

async function start() {
  ideas = await content.loadIdeas();
  paint();
}
if (owner || (await content.innerDoor()).open) start(); else locked();
