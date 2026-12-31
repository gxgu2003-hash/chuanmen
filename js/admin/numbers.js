// Admin tab 数据: the first round of the business plan (30 friends, 4 weeks) against its goals, and what the AI costs.
// Only counts (supabase/schema.sql: numbers): nothing here says what somebody wrote or looked at.
import { T } from '../i18n.js';
import { h, toast } from '../dom.js';
import { loadNumbers, planList, setPlan, setAiCap, setMemberInvites, tapsReport } from '../content.js';
import { report } from './buttons.js';

const GOAL = { joined: 20, house: 12, story: 8, visit: 10, back1: 8, back4: 4, brought: 3, subscribe: 2 }, AI_ROUND = 30;
const usd = (micro) => '$' + (micro / 1e6).toFixed(2), age = (p, today) => Math.round((Date.parse(today) - Date.parse(p.joined)) / 864e5);

export async function render(root) {
  const [n, plans, taps] = await Promise.all([loadNumbers(), planList().catch(() => ({})), tapsReport().catch((e) => { console.warn('taps', e.message); return null; })]), people = n.people.filter((p) => !p.admin), count = (f) => people.filter(f).length;
  const spent = Object.values(n.ai).reduce((a, b) => a + b, 0), month = n.ai[n.today.slice(0, 7)] || 0;
  const due = (from) => count((p) => age(p, n.today) >= from); // how many have been here long enough to come back at all
  const goal = (name, how, now, want) => h('div', { class: 'nm-goal' + (now >= want ? ' ok' : '') }, h('b', {}, name), h('span', {}, `${now} / ${want}`), h('div', { class: 'nm-bar' }, h('i', { style: { width: Math.min(100, (now / want) * 100) + '%' } })), h('small', {}, how));
  const cell = (tag, list) => h('tr', {}, list.map((c) => h(tag, {}, String(c ?? ''))));
  const table = (head, rows) => h('div', { class: 'nm-table' }, h('table', {}, h('thead', {}, cell('th', head)), h('tbody', {}, rows.map((r) => cell('td', r)))));
  const yes = (b, waiting) => (b ? '✓' : waiting ? '…' : '–');
  const may = h('select', { class: 'pn-input nm-may', 'aria-label': '每位朋友能邀请几人', onchange: async () => { try { await setMemberInvites(+may.value); toast('存好了'); } catch (e) { console.warn(e); toast('没保存上，请检查网络或重新登录'); } } }, [0, 1, 2, 3, 5, 10].map((v) => h('option', { value: v, selected: v === n.member_invites }, v ? T`${v} 人` : '不能邀请')));
  // One line per person: what they used this month, and their limit, which I can change right there.
  const limit = (p) => {
    const box = h('input', { class: 'pn-input nm-cap', type: 'number', min: 0, max: 100, step: 0.5, inputmode: 'decimal', value: p.cap / 1e6, 'aria-label': T`${p.name} 每月的 AI 额度（美元）`, onchange: async () => {
      const v = box.value.trim() === '' ? null : Number(box.value);
      if (v !== null && !(v >= 0 && v <= 100)) { box.value = p.cap / 1e6; return toast('请填 0 到 100'); }
      try { p.cap = await setAiCap(p.id, v); box.value = p.cap / 1e6; toast('存好了'); } catch (e) { console.warn(e); box.value = p.cap / 1e6; toast('没保存上，请检查网络或重新登录'); }
    } });
    const q = plans[p.id], version = q && !p.admin ? h('select', { class: 'pn-input nm-plan', 'aria-label': T`${p.name} 的版本`, onchange: async () => {
      try { await setPlan(p.id, version.value === 'pro'); toast('存好了'); render(root); } catch (e) { console.warn(e); version.value = q.pro ? 'pro' : 'free'; toast('没保存上，请检查网络或重新登录'); }
    } }, h('option', { value: 'free', selected: !q.pro }, q.asked ? '免费版（申请了 Pro）' : '免费版'), h('option', { value: 'pro', selected: q.pro }, 'Pro 版')) : q ? h('span', { class: 'nm-plan' }, 'Pro 版') : null;
    return h('div', { class: 'nm-ai' }, h('b', {}, p.name + (p.admin ? T('（你）') : '')), version, h('span', { class: 'muted' }, T`这个月用了 ${usd(p.ai_now)}`), h('label', {}, '$', box));
  };
  root.replaceChildren(h('div', { class: 'ad-narrow' },
    h('h2', { class: 'ad-h2' }, '第一轮验证'), h('p', { class: 'muted ad-small' }, '只算朋友，不算你自己。只有你能看。来访从这个功能上线那天开始记。'),
    h('div', { class: 'nm-goals' },
      goal('注册', '用邀请链接注册成功', people.length, GOAL.joined),
      goal('搭好小屋', '注册的人里', count((p) => p.house), GOAL.house),
      goal('写故事', '至少一条帖子或一个物品故事', count((p) => p.stories > 0), GOAL.story),
      goal('串门', '去过至少 1 个别人家', count((p) => p.houses > 0), GOAL.visit),
      goal('第 1 周回访', T`注册后第 7 到 13 天回来过。已满 7 天的有 ${due(7)} 人`, count((p) => p.back1), GOAL.back1),
      goal('第 4 周回访', T`第 22 到 28 天回来过。已满 22 天的有 ${due(22)} 人`, count((p) => p.back4), GOAL.back4),
      goal('带人来', '带了朋友注册成功的人', count((p) => p.brought > 0), GOAL.brought),
      goal('想要 Pro 版', '点过订阅或申请过', count((p) => p.subscribe), GOAL.subscribe)),
    h('p', { class: 'muted ad-small' }, '「接单询问」还没有功能，先自己记，目标 4 周 3 单。'),
    taps ? report(taps) : null,
    h('h3', { class: 'ad-h3' }, 'AI 花费'), h('p', {}, T`这个月 ${usd(month)}，一共 ${usd(spent)}。第一轮最多花 $${AI_ROUND}。`),
    n.people[0]?.cap != null ? h('div', {}, h('h3', { class: 'ad-h3' }, '每个人的版本和 AI 额度'), n.people.map(limit), h('p', { class: 'muted ad-small' }, T`直接改右边的数字，马上生效。清空就回到 TA 那个版本的数，免费版 ${usd(n.cap)}，Pro 版 $5.00。每月 1 号重新算，花的是你的 Anthropic 余额。`)) : null,
    h('h3', { class: 'ad-h3' }, '朋友邀请朋友'), h('div', { class: 'pn-row' }, h('span', {}, '每位朋友能邀请'), may), h('p', { class: 'muted ad-small' }, '打开以后，朋友在「⌂ 串门」里会有自己的邀请链接。改成不能邀请，他们的链接马上失效。'),
    h('h3', { class: 'ad-h3' }, '每个人'), table(['名字', '注册', '小屋', '故事', '去过几家', '串门次数', '家里来客', '留言', '来过几天', '最近来', '第1周', '第4周', '带来', 'AI'],
      n.people.map((p) => [p.name + (p.admin ? T('（你）') : ''), p.joined.slice(5), yes(p.house), p.stories, p.houses, p.visits, p.guests, p.left, p.days, p.last?.slice(5) || '–', yes(p.back1, age(p, n.today) < 14), yes(p.back4, age(p, n.today) < 29), p.brought, usd(p.ai)])),
    h('h3', { class: 'ad-h3' }, '每一天'), table(['日期', '来过的人', '串门次数', '新注册'], n.days.map((d) => [d.day.slice(5), d.people, d.visits, d.joined])),
    h('p', { class: 'muted ad-small' }, '日期按世界标准时间算。隔半小时再来，算一次新的串门。')));
}
