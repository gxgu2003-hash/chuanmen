// kind = "music": the record player. The owner puts records on the shelf by pasting a link (the grey ＋), anybody plays them:
// the music itself comes from the small player in the corner (js/player.js), so it goes on when this panel closes.
// Records are `playlist` in the site's data: [{ label, url }]. Posts filed under "music" show below.
import { h, safeUrl, toast } from '../dom.js';
import { ownerNewButton } from '../article.js';
import { loadSite, saveSite } from '../content.js';
import { L, T } from '../i18n.js';
import { embedFor, playing, put, recordFrom } from '../player.js';

const SLEEVES = ['#e07a5f', '#3d405b', '#81b29a', '#f2cc8f', '#8d6a9f', '#5b8bd6'];
const sleeve = (i) => SLEEVES[i % SLEEVES.length];

export function render(el, ctx) {
  const mine = !!ctx.isOwner?.();
  let records = [];
  const read = (site) => { records = (site?.playlist || []).filter((r) => r.url); };
  read(ctx.site);
  const deck = h('div', { class: 'pn-music-deck' }, h('div', { class: 'pn-music-disc' }, h('div', { class: 'pn-music-label' })), h('div', { class: 'pn-music-arm' }));
  const now = h('div', { class: 'pn-music-now' }), more = h('div', { class: 'pn-music-more' }), shelf = h('div', { class: 'pn-music-shelf' });

  // change the shelf: always starts from what is saved, so nothing else on the site gets lost
  async function change(fn) {
    const site = await loadSite(), playlist = fn([...(site.playlist || [])]);
    await saveSite({ ...site, playlist });
    if (ctx.site) ctx.site.playlist = playlist;
    read({ playlist }); more.replaceChildren(); paint();
  }
  function play(r) {
    const url = safeUrl(r.url, { mail: false });
    if (url && put({ ...r, url })) return more.replaceChildren();
    if (url) more.replaceChildren(h('a', { class: 'pn-btn', href: url, target: '_blank', rel: 'noopener' }, L('去原网站听 ↗', 'Listen on the original site ↗')));
  }
  function form(old) {
    const link = h('input', { class: 'pn-input', value: old?.url || '', placeholder: '粘贴歌单、专辑或一首歌的链接', 'aria-label': '粘贴歌单、专辑或一首歌的链接', inputmode: 'url' });
    const name = h('input', { class: 'pn-input', value: old?.label || '', maxlength: '60', placeholder: '唱片名字，不填就用歌单自己的名字', 'aria-label': '唱片名字，不填就用歌单自己的名字' });
    const wrong = h('p', { class: 'pn-music-wrong', role: 'alert' });
    const save = h('button', { type: 'submit', class: 'pn-btn pn-btn--main' }, old ? '保存' : '放上唱片机');
    const same = (r) => r.url === old.url && r.label === old.label;
    const box = h('form', { class: 'pn-music-form', onsubmit: async (e) => {
      e.preventDefault(); wrong.textContent = '';
      save.disabled = true;
      try {
        const found = await recordFrom(link.value).catch(() => null), em = found && embedFor(found.url);
        if (!em) {
          save.disabled = false;
          wrong.textContent = !found ? T`这个短链接现在打不开，等一下再试，或者换成浏览器地址栏里的长链接。` : !found.url ? T`这里没有找到链接。`
            : T`这个链接没法在网站里放。现在支持 Spotify、Apple Music、网易云、YouTube、SoundCloud 和 B 站视频。`;
          return;
        }
        const r = { label: name.value.trim() || found.name || T(em.by), url: found.url };
        await change((list) => { const i = old ? list.findIndex(same) : -1; if (i >= 0) list[i] = r; else list.push(r); return list; });
        if (!old) play(r);
      } catch (err) { save.disabled = false; toast(T('没保存成功：') + (err.message || err)); }
    } }, link, name, wrong,
      h('small', { class: 'muted' }, 'YouTube 最稳，能放完整的歌。Spotify 和 Apple Music 要在这个浏览器里登录过才放完整的，没登录的人只能听到片段。网易云在国外大多放不出声音。'),
      h('div', { class: 'pn-row' }, save, h('button', { type: 'button', class: 'pn-btn', onclick: () => more.replaceChildren() }, '取消'),
        old ? h('button', { type: 'button', class: 'pn-link', onclick: async () => {
          try { await change((list) => list.filter((r) => !same(r))); toast('拿走了'); } catch (err) { toast(T('没保存成功：') + (err.message || err)); }
        } }, '从唱片架拿走') : null));
    more.replaceChildren(box); link.focus();
  }

  function paint() {
    const p = playing(), at = p ? records.findIndex((r) => r.url === p.url) : -1;
    deck.classList.toggle('playing', !!p);
    if (at >= 0) deck.style.setProperty('--sleeve', sleeve(at));
    now.replaceChildren(document.createTextNode(p ? L('唱片机上：', 'On the record player: ') + p.label
      : records.length ? L('从下面挑一张唱片放上去。', 'Pick a record below and put it on.')
        : mine ? L('唱片架还空着。点下面的 ＋，粘贴一个歌单链接，就能在这里放。', 'The shelf is empty. Click the ＋ below and paste a playlist link to play it here.') : L('唱片架还空着。', 'The record shelf is empty.')));
    shelf.replaceChildren(...records.map((r, i) => h('div', { class: 'pn-music-slot' },
      h('button', { type: 'button', class: 'pn-music-sleeve' + (i === at ? ' on' : ''), style: { '--sleeve': sleeve(i) }, onclick: () => play(r) }, h('span', {}, document.createTextNode(r.label || T('唱片')))),
      mine ? h('button', { type: 'button', class: 'pn-music-edit', 'aria-label': '改这张唱片', title: '改这张唱片', onclick: () => form(r) }, '✎') : null)),
    ...(mine ? [h('button', { type: 'button', class: 'pn-music-sleeve pn-music-add', 'aria-label': '加一张唱片', title: '加一张唱片', onclick: () => form() }, '＋')] : []));
  }

  const posts = (ctx.posts || []).filter((p) => p.object === ctx.objectId);
  paint();
  addEventListener('xw:music', paint);
  el.append(h('div', { class: 'pn-music' }, deck, now,
    records.length || mine ? h('div', { class: 'list-head' }, L('唱片架', 'Record shelf')) : null, shelf, more,
    posts.length ? h('div', { class: 'list-head' }, L(`关于音乐的 ${posts.length} 篇`, `${posts.length} posts about music`)) : null,
    posts.length ? h('div', { class: 'post-grid' }, posts.map((p) => ctx.postCard(p, ctx))) : null,
    ownerNewButton(ctx)));
  return () => removeEventListener('xw:music', paint); // the music goes on
}
