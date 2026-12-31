// Admin tab 反馈: what members wrote (js/feedback.js). An answer or a new state reaches them in their messages.
import { T } from '../i18n.js';
import { h, toast } from '../dom.js';
import { loadFeedback, answerFeedback, deleteFeedback, planList, setPlan } from '../content.js';
import { KINDS, STATES } from '../feedback.js';

let only = 'open';
const OPEN = ['new', 'planned'];
export async function render(root) {
  const [all, plans] = await Promise.all([loadFeedback(), planList().catch(() => ({}))]), names = Object.fromEntries(KINDS), draw = () => render(root);
  const save = async (fn, done) => { try { await fn(); toast(done); draw(); } catch (e) { console.warn(e); toast('没保存上，请检查网络或重新登录'); } };
  const row = (f) => {
    if (f.page === 'pro' && plans[f.author]?.asked && !f.answer) return h('div', { class: 'ad-idea' }, h('div', { class: 'ad-idea-date' }, `${f.who} · ${f.createdAt.slice(0, 10)}`), h('p', { class: 'fb-text' }, f.text), // asks for Pro (js/plan.js)
      h('div', { class: 'pn-row' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => save(() => setPlan(f.author, true), '开通了，TA 会在消息里看到') }, '同意，开通 Pro 版'), h('button', { type: 'button', class: 'pn-btn', onclick: () => save(() => setPlan(f.author, false), '存好了，TA 会在消息里看到') }, '先不开通')));
    const a = h('textarea', { class: 'pn-input', rows: '2', maxlength: 500, 'aria-label': '回复', placeholder: '回一句（可以不写）' }, f.answer || '');
    return h('div', { class: 'ad-idea' }, h('div', { class: 'ad-idea-date' }, `${f.who} · ${T(names[f.kind])} · ${f.createdAt.slice(0, 10)}`, h('em', {}, STATES[f.status])),
      h('p', { class: 'fb-text' }, f.text), h('small', { class: 'muted' }, f.page || ''), a,
      h('div', { class: 'pn-row' }, Object.entries(STATES).filter(([s]) => s !== 'new').map(([s, name]) => h('button', { type: 'button', class: 'pn-btn' + (f.status === s ? ' pn-btn--main' : ''), onclick: () => save(() => answerFeedback(f.id, s, a.value), '存好了，TA 会在消息里看到') }, name)),
        h('button', { type: 'button', class: 'pn-link ad-del', onclick: () => { if (confirm(T('删掉这条反馈？'))) save(() => deleteFeedback(f.id), '删掉了'); } }, '删除')));
  };
  const list = all.filter((f) => only === 'all' || (only === 'open') === OPEN.includes(f.status));
  root.replaceChildren(h('div', { class: 'ad-narrow' }, h('h2', { class: 'ad-h2' }, '用户反馈'), h('p', { class: 'muted ad-small' }, '写句回复，再点一个状态。对方会收到消息。'),
    h('div', { class: 'pn-row' }, [['open', '还没处理完'], ['closed', '处理完的'], ['all', '全部']].map(([id, name]) => h('button', { type: 'button', class: 'pn-btn' + (only === id ? ' pn-btn--main' : ''), 'aria-pressed': String(only === id), onclick: () => { only = id; draw(); } }, name))),
    h('div', { class: 'ad-ideas ad-gap' }, list.length ? list.map(row) : h('p', { class: 'muted' }, '这里没有反馈。'))));
}
