// Which buttons are used, so that the interface keeps only what people need (发布台 → 数据 → 按钮用得怎么样; js/admin/buttons.js).
// Counted per member, day and button: was it on the screen, how often was it tapped. Only the interface's own words are ever sent: a text
// that is not in en.js (a post, a name, a scene somebody named) has no name here and is not counted. New buttons are counted by themselves.
// data-tap="…" on an element gives it, and what is in it, one common name: which scene or which piece was chosen is nobody's business.
import { isEn, words } from './i18n.js';
import * as content from './content.js';

const AREAS = [['.acct', '头像菜单'], ['.re', '编辑房间'], ['.su', '搭小屋'], ['.gate', '进门页'], ['#owner-bar', '主人栏'], ['#scenes', '场景栏'], ['#clock', '时钟'],
  ['.hud-top', '顶栏'], ['#panel', '打开的东西'], ['.pl', '唱片机']];
const CONTROLS = 'button, a[href], [role="button"], summary', EVERY = 1500, SEND = 20000;
let known = null, back = null, seen = new Set(), wait = new Map(), off = false;

const plain = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const real = (s) => (known.has(s) ? s : back?.get(s) || null); // the Chinese of an interface text, or null
export function nameOf(el) {
  const marked = el.closest('[data-tap]');
  if (marked) return marked.dataset.tap;
  const key = el.dataset.i18n || el.querySelector('[data-i18n]')?.dataset.i18n;
  if (key && words(key)) return words(key);
  const copy = el.cloneNode(true); copy.querySelectorAll('i, svg, img').forEach((x) => x.remove()); // the little number beside it
  const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => plain(n.data)).filter(Boolean);
  for (const s of [plain(copy.textContent), ...own, plain(el.getAttribute('aria-label')), plain(el.title)]) { const r = s && real(s); if (r) return r; }
  return null;
}
const areaOf = (el) => (document.body.classList.contains('admin') || /admin/.test(location.pathname) ? '发布台' : AREAS.find(([s]) => el.closest(s))?.[1] || (/ideas/.test(location.pathname) ? '精神世界' : /plaza/.test(location.pathname) ? '广场' : '其他'));
function note(area, name, tap) {
  const k = `${area}|${name}`, w = wait.get(k) || { area, name, taps: 0 };
  if (!tap && seen.has(k)) return;
  seen.add(k); w.taps += tap; wait.set(k, w);
}
// Something that is no button (a piece of furniture in the 3D room): never which one.
export function tapped(area, name, times = 1) { if (!off) note(area, name, times); } // times 0: it is there to be tapped

function look() {
  if (document.hidden) return;
  for (const el of document.querySelectorAll(CONTROLS)) {
    if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
    const name = nameOf(el);
    if (name) note(areaOf(el), name, 0);
  }
}
async function send() {
  if (!wait.size || off || !known) return;
  const list = [...wait.values()].slice(0, 100);
  for (const w of list) wait.delete(`${w.area}|${w.name}`);
  try { await content.sendTaps(list); } catch (e) { off = true; console.info('clicks are not counted', e.message); } // not set up in the database: quiet until the next visit
}
export async function startClicks() {
  if (known || !content.isCloud() || !content.isMember()) return;
  const { EN } = await import('./en.js');
  if (isEn) back = new Map(Object.entries(EN).map(([zh, en]) => [plain(en), zh]));
  known = new Set(Object.keys(EN).filter((k) => !k.includes('{}')));
  addEventListener('click', (e) => { const el = e.target.closest?.(CONTROLS), name = !off && el && nameOf(el); if (name) note(areaOf(el), name, 1); }, true);
  setInterval(() => (window.requestIdleCallback || setTimeout)(look), EVERY);
  setInterval(send, SEND);
  document.addEventListener('visibilitychange', () => { if (document.hidden) send(); });
}
