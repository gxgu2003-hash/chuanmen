// The music player: a small box in the corner that keeps playing while the visitor closes the record player and walks around.
// The songs stay with the service they come from; its own player is shown in a frame. panels/music.js puts the records on.
import { h, safeUrl } from './dom.js';
import { T } from './i18n.js';
import { askRoom } from './content.js';

const ID = '[A-Za-z0-9_-]+';
const find = (s, re) => (String(s ?? '').match(new RegExp(re)) || [])[1] || '';
const SHORT = /^https?:\/\/(spotify\.link|spotify\.app\.link|163cn\.tv|on\.soundcloud\.com|b23\.tv)\//i; // these do not say which list they lead to: the server looks

// Apps copy a whole sentence ("分享歌单 … https://… (来自@网易云音乐)"): keep the link.
export function linkIn(text) { return safeUrl((String(text || '').match(/https?:\/\/[^\s"'<>，。）]+/i) || [''])[0], { mail: false }); }

// A music link → { by, src, h, title? }, or null when that service has no player for other sites. `title`: where to ask for the name.
export function embedFor(url) {
  let u; try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^www\./, ''), q = u.searchParams, ask = encodeURIComponent(url);
  if (host === 'open.spotify.com') {
    const m = u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/);
    return m && { by: 'Spotify', src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, h: m[1] === 'track' ? 152 : 352, title: `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/${m[1]}/${m[2]}`)}` };
  }
  if (host === 'music.apple.com' || host === 'embed.music.apple.com') {
    if (!/\/(album|playlist|song|station|music-video)\//.test(u.pathname)) return null;
    return { by: 'Apple Music', src: `https://embed.music.apple.com${u.pathname}${u.search}`, h: q.get('i') || /\/song\//.test(u.pathname) ? 175 : 450 };
  }
  if (/(^|\.)music\.163\.com$/.test(host)) {
    const path = u.pathname + u.hash, id = find(u.search + u.hash, '[?&]id=(\\d+)') || find(path, '/(?:playlist|song|album)/(\\d+)');
    const type = /song/.test(path) ? 2 : /album/.test(path) ? 1 : /playlist/.test(path) ? 0 : -1;
    return id && type >= 0 ? { by: '网易云音乐', src: `https://music.163.com/outchain/player?type=${type}&id=${id}&auto=1&height=${type === 2 ? 66 : 430}`, h: type === 2 ? 86 : 450 } : null;
  }
  if (/^((m|music)\.)?youtube\.com$/.test(host) || host === 'youtu.be') {
    const list = find(q.get('list'), `^(${ID})$`), v = find(q.get('v') || (host === 'youtu.be' ? u.pathname.slice(1) : find(u.pathname, `^/(?:shorts|embed|live)/(${ID})`)), `^(${ID})$`);
    if (!v && !list) return null;
    return {
      by: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${v && v !== 'videoseries' ? v : 'videoseries'}?autoplay=1&playsinline=1${list ? `&list=${list}` : ''}`, h: 190,
      title: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(list ? `https://www.youtube.com/playlist?list=${list}` : `https://www.youtube.com/watch?v=${v}`)}`,
    };
  }
  if (host === 'soundcloud.com' || host === 'm.soundcloud.com') {
    return u.pathname.split('/').filter(Boolean).length < 2 ? null : { by: 'SoundCloud', src: `https://w.soundcloud.com/player/?url=${ask}&auto_play=true`, h: /\/sets\//.test(u.pathname) ? 350 : 166, title: `https://soundcloud.com/oembed?format=json&url=${ask}` };
  }
  if (/^(m\.)?bilibili\.com$/.test(host)) {
    const bv = find(u.pathname, '/video/(BV[A-Za-z0-9]+)');
    return bv ? { by: 'Bilibili', src: `https://player.bilibili.com/player.html?bvid=${bv}&autoplay=1`, h: 190 } : null;
  }
  return null;
}
// What somebody pasted → { url, name } ready for the shelf; url '' when there is no link in it. The name comes from the shared
// sentence (《…》) or from the service; '' when neither says.
export async function recordFrom(text) {
  let url = linkIn(text).replace(/^http:/i, 'https:');
  if (SHORT.test(url)) url = (await askRoom({ step: 'link', url })).url;
  const said = find(text, '《([^》]+)》').trim(), ask = embedFor(url)?.title;
  if (said || !ask) return { url, name: said.slice(0, 60) };
  try { const r = await fetch(ask, { signal: AbortSignal.timeout(5000), credentials: 'omit' }); return { url, name: r.ok ? String((await r.json()).title || '').trim().slice(0, 60) : '' }; } catch { return { url, name: '' }; }
}

let box = null, on = null, frame = null; // on = the record that is playing: { url, label }
const tell = () => dispatchEvent(new CustomEvent('xw:music'));
export const playing = () => on;

export function stop() { box?.remove(); box = frame = on = null; document.body.classList.remove('has-player'); tell(); }
export function put(record) {
  const e = embedFor(record.url);
  if (!e) return false;
  if (box) { box.remove(); box = null; }
  on = record;
  frame = h('iframe', { src: e.src, allow: 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture', title: T`${e.by} 播放器` });
  const fold = h('button', { type: 'button', class: 'mp-btn', 'aria-label': '收起', 'aria-expanded': 'true', onclick: () => {
    const small = box.classList.toggle('small');
    fold.setAttribute('aria-expanded', String(!small)); fold.textContent = small ? '▴' : '▾';
  } }, '▾');
  box = h('aside', { class: 'mp', 'aria-label': '播放器' },
    h('div', { class: 'mp-bar' }, h('i', { class: 'mp-disc' }), h('b', { class: 'mp-name' }, document.createTextNode(record.label || e.by)), fold,
      h('button', { type: 'button', class: 'mp-btn', 'aria-label': '停下', onclick: stop }, '✕')),
    h('div', { class: 'mp-frame', style: { '--h': e.h + 'px' } }, frame));
  document.body.append(box); document.body.classList.add('has-player');
  tell();
  return true;
}
// Spotify does not start by itself: its player says when it is ready, and is then asked to play (the same messages its own script sends).
addEventListener('message', (e) => {
  if (e.origin !== 'https://open.spotify.com' || !frame || e.source !== frame.contentWindow || e.data?.type !== 'ready') return;
  for (const command of ['load_complete_ack', 'play']) frame.contentWindow.postMessage({ command }, e.origin);
});
