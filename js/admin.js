// admin.html entry: a tab per file in js/admin/. To add a tab: write js/admin/<name>.js with
// `export async function render(root)`, then add it to TABS and to the nav in admin.html.
import { T } from './i18n.js';
import { noteCounts, isOwner, localChangeCount, onContentChange, ready, isCloud, isAdmin, canBeOwner, signOut, loadRoom, loadHouse, loadScenes, placesOf } from './content.js';
import { registerRoom, registerHouse, registerScenes } from './objects.js';
import { h } from './dom.js';
import { tipBox } from './tips.js';

const TABS = {
  posts: () => import('./admin/posts.js'),
  things: () => import('./admin/things.js'),
  ideas: () => import('./admin/ideas.js'),
  notes: () => import('./admin/notes.js'),
  site: () => import('./admin/site.js'),
  publish: () => import('./admin/publish.js'),
  numbers: () => import('./admin/numbers.js'),   // these two for the admin only (the database enforces it too)
  feedback: () => import('./admin/feedback.js'),
};

const root = document.getElementById('admin');

function badges() {
  const nb = document.getElementById('notes-badge');
  const c = noteCounts();
  const hot = isOwner() ? c.unfound + c.unread : 0;
  nb.hidden = !hot; nb.textContent = hot;
  nb.title = T`没找到 ${c.unfound}，没读 ${c.unread}`;
  const pb = document.getElementById('publish-badge');
  const n = localChangeCount();
  pb.hidden = !n; pb.textContent = n;
}

async function route() {
  await ready;
  // cloud: only I can use this page (the database enforces it too)
  if (isCloud() && !canBeOwner()) {
    document.getElementById('tabs').hidden = true; // nothing to browse for visitors
    root.replaceChildren(h('div', { class: 'ad-narrow pg-card' },
      h('h2', {}, '这一页不对外开放'),
      h('p', { class: 'muted' }, '这里是网站主人写东西的地方。想看作品，请回到小屋。'),
      h('div', { class: 'pn-row' },
        h('a', { class: 'pn-btn pn-btn--main', href: 'index.html' }, '回到小屋'),
        h('button', { type: 'button', class: 'pn-link', onclick: () => location.reload() }, '再试一次'))));
    return;
  }
  const scenes = await loadScenes().catch(() => ({ garden: true, hidden: [], list: [] })), places = placesOf(scenes);
  registerScenes('', await Promise.all(scenes.list.map(async (s) => ({ ...s, room: await loadRoom(s.id).catch(() => null) }))), places);
  registerHouse({ ...(await loadHouse().catch(() => null)), scenes: places });
  registerRoom(await loadRoom().catch(() => null)); // furniture I made clickable is a place for posts too
  for (const a of document.querySelectorAll('#tabs [data-admin]')) a.hidden = !isAdmin();
  let tab = (location.hash.slice(1) || 'posts').split('/')[0];
  if (['numbers', 'feedback'].includes(tab) && !isAdmin()) tab = 'posts';
  const load = TABS[tab] || TABS.posts;
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + (TABS[tab] ? tab : 'posts')));
  root.replaceChildren(h('div', { class: 'wait-page' }, h('p', { class: 'muted' }, '……'), tipBox('desk')));
  const mod = await load();
  await mod.render(root);
  badges();
}

ready.then(() => import('./clicks.js')).then((m) => m.startClicks());
addEventListener('hashchange', route);
onContentChange(badges);
route();

// cloud: a small "log out" link in the top bar
ready.then(async () => {
  if (!isCloud() || !canBeOwner()) return;
  const pw = h('a', { href: '#', onclick: async (e) => { e.preventDefault(); (await import('./login.js')).showSetPassword(); } }, '改密码');
  const out = h('a', { href: '#', onclick: async (e) => { e.preventDefault(); await signOut(); location.reload(); } }, '退出登录');
  document.getElementById('tabs').append(pw, out);
});
