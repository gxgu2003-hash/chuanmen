// An event in the plaza: when it is, its link (whoever has no account may sign up with it, ten for each event), its poster, and the calendar of the phone, which
// reminds people better than a page that is closed. What is stored: schema.sql (plaza_events, event_card).
import { h, toast } from './dom.js';
import { T, isEn } from './i18n.js';
import { TRIAL } from './trial.js';
import { isLive } from './features.js';

export const HOURS = 3; // an event is on from half an hour before until three hours after it began
export const isNow = (e) => { const d = Date.now() - new Date(e.starts); return d > -18e5 && d < HOURS * 36e5; };
export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export const when = (e, more = {}) => { const s = new Date(e.starts).toLocaleString(isEn ? 'en-US' : 'zh-CN', { month: 'long', day: 'numeric', weekday: 'long', hour: 'numeric', minute: '2-digit', ...more }); return e.weekly ? T`${s}，每周都有` : s; };
export const forInput = (iso) => { const d = iso ? new Date(iso) : new Date(Math.ceil((Date.now() + 36e5) / 36e5) * 36e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
// Before the plaza is on the real site, the link leads to the trial, where nobody can sign up.
export const eventUrl = (code) => { const u = new URL('../plaza.html', import.meta.url); if (TRIAL && isLive('plaza')) u.pathname = u.pathname.replace(/trial\/v\d+\//, ''); u.searchParams.set('e', code); return u.href; };
export async function copyLink(t) {
  const url = eventUrl(t.event.code), text = `${t.title}\n${when(t.event)}\n${url}`;
  try { await navigator.clipboard.writeText(text); toast(TRIAL && !isLive('plaza') ? '复制好了。广场正式发布之前，这个链接只有成员能用' : '复制好了，直接发给朋友', 4500); } catch { prompt(T('复制这段发给朋友'), text); }
}

export function toCalendar(t) {
  const day = (d) => new Date(d).toISOString().replace(/[-:]|\.\d+/g, ''), clean = (s) => String(s || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//chuanmen//plaza//ZH', 'BEGIN:VEVENT', `UID:${t.id}@chuanmen.world`, `DTSTAMP:${day(Date.now())}`, `DTSTART:${day(t.event.starts)}`, `DTEND:${day(+new Date(t.event.starts) + 36e5)}`, ...(t.event.weekly ? ['RRULE:FREQ=WEEKLY'] : []),
    `SUMMARY:${clean(t.title)}`, `DESCRIPTION:${clean([t.text, t.event.code ? eventUrl(t.event.code) : ''].filter(Boolean).join('\n'))}`, `LOCATION:${clean(T('串门的广场'))}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${clean(t.title)}`, 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  save(new Blob([lines.join('\r\n')], { type: 'text/calendar' }), 'chuanmen.ics'); toast('打开下载的文件，就加进日历了，会提前 30 分钟提醒你', 5000);
}
function save(blob, name) { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

/* ---------- the poster ---------- */
const FONT = "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif", W = 1080, H = 1440;
function lines(g, text, width, most) { // Chinese may break anywhere, English between words
  const out = []; let line = '';
  for (const part of String(text || '').split(/\n/)) { for (const w of part.match(/[A-Za-z0-9'’.,:;!?()&@/_-]+\s*|\s+|./gu) || []) { if (g.measureText(line + w).width > width && line) { out.push(line.trimEnd()); line = w.trimStart(); } else line += w; } out.push(line); line = ''; }
  const l = out.filter((s) => s.trim()); return l.length > most ? [...l.slice(0, most - 1), l[most - 1].slice(0, -1) + '…'] : l;
}
async function code(g, url, x, y, side) { // the link as a square to scan
  const make = (await import('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm')).default, q = make(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), k = side / (n + 4);
  g.fillStyle = '#fff'; g.fillRect(x, y, side, side); g.fillStyle = '#2b2440'; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (q.isDark(a, b)) g.fillRect(Math.floor(x + (b + 2) * k), Math.floor(y + (a + 2) * k), Math.ceil(k), Math.ceil(k));
}
// picture(g, w, h): draws the plaza as one sees it now
export async function poster(t, host, picture) {
  const c = h('canvas', { width: W, height: H }), g = c.getContext('2d'), pad = 84; g.fillStyle = '#fbf3e2'; g.fillRect(0, 0, W, H); picture(g, W, 700);
  g.textBaseline = 'alphabetic'; g.fillStyle = '#2b2440'; let y = 700;
  g.font = `800 84px ${FONT}`; for (const s of lines(g, t.title, W - pad * 2, 2)) g.fillText(s, pad, (y += 104));
  g.fillStyle = '#b4532f'; g.font = `700 42px ${FONT}`; y += 12; for (const s of lines(g, when(t.event, { timeZoneName: 'short' }), W - pad * 2, 2)) g.fillText(s, pad, (y += 58));
  g.fillStyle = '#4a4058'; g.font = `34px ${FONT}`; y += 8; for (const s of lines(g, t.text, W - pad * 2, Math.max(0, Math.floor((1130 - y) / 50)))) g.fillText(s, pad, (y += 50));
  g.fillStyle = '#e4d2b2'; g.fillRect(pad, 1170, W - pad * 2, 3); g.fillStyle = '#2b2440'; g.font = `700 38px ${FONT}`; g.fillText(lines(g, T`${host} 邀请你来`, 600, 1)[0] || '', pad, 1250); g.fillStyle = '#6f6480'; g.font = `32px ${FONT}`; g.fillText(T('串门的广场'), pad, 1305); g.fillText('chuanmen.world', pad, 1352);
  if (t.event.code) try { await code(g, eventUrl(t.event.code), W - pad - 210, 1198, 210); } catch (e) { console.warn('code', e); }
  return new Promise((done) => c.toBlob(done, 'image/jpeg', 0.9));
}
export function posterKeys(blob) { // share it where the phone can, or keep it
  const file = new File([blob], 'chuanmen-event.jpg', { type: 'image/jpeg' });
  return navigator.canShare?.({ files: [file] }) && matchMedia('(hover: none)').matches ? ['分享海报', () => navigator.share({ files: [file] }).catch(() => {})] : ['存下来', () => save(blob, file.name)];
}

/* ---------- opened by somebody without an account ---------- */
export function strangerCard(e, c, say) {
  const own = (s, tag, cls = '') => { const x = document.createElement(tag); x.className = cls; x.textContent = s; return x; };
  if (!e) return say(h('h1', {}, '这个活动结束了'), h('p', { class: 'lg-msg' }, '可能已经办完，或者主办人取消了。'), h('div', { class: 'gate-form' }, h('a', { class: 'pn-btn', href: 'index.html?login' }, '我有账号，登录')));
  const back = new URL('plaza.html?e=' + encodeURIComponent(c), location.href), go = () => { try { sessionStorage.setItem('cm-back', back.pathname + back.search); localStorage.setItem('cm-event', JSON.stringify([c, Date.now()])); } catch { /* they can open the link again */ } };
  say(own(T`${e.host} 邀请你来`, 'p', 'lg-msg'), own(e.title, 'h1'), own(when(e), 'p', 'pz-when'), e.text ? own(e.text, 'p', 'pz-text') : null, h('p', { class: 'gate-small' }, T('在串门的广场，一个大家一起走动、聊天的 3D 地方。') + (e.going ? T` 已经有 ${e.going} 位要来。` : '')),
    h('div', { class: 'gate-form' }, TRIAL ? h('p', { class: 'gate-small' }, '这是试用版的链接，还不能注册。') : e.room ? h('a', { class: 'pn-btn pn-btn--main', href: 'index.html?code=' + encodeURIComponent(c), onclick: go }, '注册，来参加') : h('p', { class: 'gate-small' }, '这个活动的新人名额满了，已经是成员的还能来。'), h('a', { class: 'pn-btn', href: 'index.html?login', onclick: go }, '我有账号，登录')));
}
