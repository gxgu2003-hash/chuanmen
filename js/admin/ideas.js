// Admin tab: my inner world (the ideas). As light as possible: type, add tags, press Enter.
import { T } from '../i18n.js';
import { h, toast } from '../dom.js';
import { ideaTalk } from '../idea-talk.js';
import { loadReplies, loadIdeas, saveIdea, deleteIdea, uid, fmtDate, loadSite, saveSite, thoughtTimes } from '../content.js';

const today = () => new Date().toLocaleDateString('sv');
const splitTags = (s) => s.split(/[,，、\s]+/).map((t) => t.replace(/^#/, '').trim()).filter(Boolean);

export async function render(root) {
  const [ideas, replies, site] = await Promise.all([loadIdeas(), loadReplies(), loadSite()]);
  const text = h('textarea', { class: 'pn-input', rows: '3', placeholder: '冒出一个想法？写下来……（Ctrl + Enter 保存）' });
  const tags = h('input', { class: 'pn-input', placeholder: '标签，可以不写' });
  const add = async () => {
    const t = text.value.trim();
    if (!t) return;
    await saveIdea({ id: uid('idea'), date: today(), text: t, tags: splitTags(tags.value) });
    toast('放进精神世界了');
    render(root);
  };
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) add(); });

  const row = (it) => {
    const t = h('textarea', { class: 'pn-input', rows: '2' }, it.text);
    const g = h('input', { class: 'pn-input', value: (it.tags || []).join('，') });
    return h('div', { class: 'ad-idea' },
      h('div', { class: 'ad-idea-date' }, fmtDate(it.date), it._local ? h('em', {}, '未发布') : null),
      t, g,
      h('div', { class: 'pn-row' },
        h('button', { type: 'button', class: 'pn-btn', onclick: async () => { await saveIdea({ ...it, text: t.value.trim(), tags: splitTags(g.value) }); toast('已保存'); } }, '保存修改'),
        h('button', { type: 'button', class: 'pn-link ad-del', onclick: async () => { if (confirm(T('删掉这条想法？7 天内能恢复。'))) { await deleteIdea(it.id); render(root); } } }, '删除')),
      talkRow(it));
  };
  const talkRow = (it) => {
    const n = replies.filter((r) => r.ideaId === it.id), fresh = n.filter((r) => !r.read && !r.byOwner).length;
    if (!n.length) return null;
    const box = h('div', {}), b = h('button', { type: 'button', class: 'pn-link', onclick: () => { b.remove(); box.append(ideaTalk(it)); } }, T`看 ${n.length} 条回复${fresh ? T`（${fresh} 条新的）` : ''}`);
    return h('div', {}, b, box);
  };

  // how often the little me says one of them out loud
  const times = thoughtTimes(site);
  const pick = (key, label, options) => {
    if (!options.some(([v]) => v === times[key])) options.push([times[key], times[key] + (key === 'first' ? T(' 秒') : T(' 分钟'))]);
    const sel = h('select', { class: 'pn-input' }, options.map(([v, l]) => h('option', { value: v, selected: v === times[key] }, l)));
    sel.addEventListener('change', async () => {
      const before = times[key];
      times[key] = +sel.value;
      try { await saveSite({ ...(await loadSite()), thoughts: { ...times } }); toast('已保存'); }
      catch (e) { console.warn(e); times[key] = before; sel.value = before; toast('没保存上，再试一次'); }
    });
    return h('label', { class: 'ad-field' }, h('span', {}, label), sel);
  };
  const often = h('div', { class: 'pg-card', style: { margin: '14px 0' } }, h('b', {}, '小人多久冒一个想法'), h('div', { class: 'ad-grid3' },
    pick('first', '进来后第一个', [[10, '10 秒'], [30, '30 秒'], [60, '1 分钟']]),
    pick('every', '之后', [[1, '每 1 分钟'], [3, '每 3 分钟'], [5, '每 5 分钟'], [10, '每 10 分钟'], [30, '每 30 分钟'], [0, '不再冒了']])));

  root.replaceChildren(h('div', { class: 'ad-narrow' },
    h('div', { class: 'pg-card ad-idea-new' }, text, tags, h('div', { class: 'pn-row' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: add }, '放进精神世界'), h('a', { class: 'pn-link', href: 'ideas.html' }, '✦ 进去看看'))),
    often,
    h('div', { class: 'list-head' }, T`精神世界里有 ${ideas.length} 个想法`),
    h('div', { class: 'ad-ideas' }, ideas.map(row)),
  ));
  setTimeout(() => text.focus(), 30);
}
