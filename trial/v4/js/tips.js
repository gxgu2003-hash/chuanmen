// Little tips to read while something loads or is being made, as in a game. The texts are in the folder tips/, one file for every kind of
// waiting, in both languages, so that they can be changed without touching the code: "- 中文" and, on the next line, "  English".
// On the page that opens a house this runs before everything else and fills the loading screen.
import { isEn, T } from './i18n.js';
import { parse } from './tips-text.js';

const STAY = 7000;
const kept = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* no storage: the first tip again */ } };
const away = () => new URLSearchParams(location.search).has('w');
const forMe = (t) => (isEn ? t.en : t.zh) && (!t.who || t.who === '所有人' || t.who === (away() ? '去别人家做客' : '回自己家'));

// kind: the name of a file in tips/. The box shows one tip after the other, going on where it stopped the last time; a tap shows the next.
export function tipBox(kind) {
  const label = document.createElement('small'), text = document.createElement('span'), box = document.createElement('button');
  box.type = 'button'; box.className = 'wait-tip'; box.dataset.tap = '下一条小贴士'; box.hidden = true;
  label.textContent = T('小贴士'); box.append(label, text);
  const file = 'cm-tips-' + kind, place = `cm-tip-${kind}${kind === 'door' && away() ? '-away' : ''}`;
  let list = parse(kept(file)).filter(forMe), timer = 0;
  function next() {
    if (!list.length) return;
    const n = (Number(kept(place)) || 0) % list.length;
    text.textContent = isEn ? list[n].en : list[n].zh; box.hidden = false;
    text.style.animation = 'none'; void text.offsetWidth; text.style.animation = '';
    keep(place, String((n + 1) % list.length));
    clearInterval(timer);
    timer = setInterval(() => (box.isConnected ? next() : clearInterval(timer)), STAY);
  }
  box.addEventListener('click', next);
  next(); // what was read last time is there at once, the file may be newer
  fetch(new URL(`../tips/${kind}.md`, import.meta.url)).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((s) => {
    keep(file, s); list = parse(s).filter(forMe); if (box.hidden) next();
  }).catch((e) => console.warn('tips', e.message));
  return Object.assign(box, { next, rest: () => clearInterval(timer) });
}

const door = document.querySelector('#loading .loading-box');
if (door) {
  const box = tipBox('door'), screen = door.parentElement;
  door.after(box);
  const seen = new MutationObserver(() => { if (screen.classList.contains('done')) box.rest(); else box.next(); }); // it comes back on the way to another scene
  seen.observe(screen, { attributeFilter: ['class'] });
}
