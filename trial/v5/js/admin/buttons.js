// 发布台 → 数据: the weekly report on the buttons. The database gives counts per button (supabase/schema.sql: taps_report), the advice is made here.
import { T, say } from '../i18n.js';
import { h, toast } from '../dom.js';

// Needed even if hardly anybody taps them: safety, leaving, undoing, and what one does once.
const KEEP = /退出|登出|密码|删|撤|取消|关闭|返回|全部|回到|保存|隐私|语言|^EN$|反馈|意见|改名|再试/;
const ENOUGH = 5; // people who saw it; below that a percentage says nothing
export const KINDS = [
  ['need', '大家常用，放在最前面'], ['hard', '用过的人会反复用，但多数人没点。可能没找着，换位置或者说清楚'], ['bury', '看到的人少，看到的多数会点。值得往前放'],
  ['drop', '看得见，几乎没人点。考虑收进菜单、合并或者拿掉'], ['fine', '正常，不用动'], ['wait', '看过的人还不够，先不下结论'],
];
// { area, name, saw, used, again, taps } → one of KINDS. everyone: how many members were here in that time.
export function judge(b, everyone) {
  if (KEEP.test(b.name)) return 'fine';
  if (b.saw < ENOUGH) return 'wait';
  const rate = b.used / b.saw, again = b.used ? b.again / b.used : 0;
  if (rate >= 0.4) return b.saw < everyone * 0.4 ? 'bury' : 'need';
  if (rate < 0.25 && b.used >= 2 && again >= 0.5) return 'hard';
  if (rate < 0.1) return 'drop';
  return 'fine';
}
const pct = (b) => (b?.saw ? Math.round((b.used / b.saw) * 100) : null);

export function report(r) {
  const rows = r.month.map((b) => ({ ...b, kind: judge(b, r.people_month), now: r.week.find((x) => x.area === b.area && x.name === b.name), was: r.before.find((x) => x.area === b.area && x.name === b.name) }));
  const line = (b) => `${say(b.area)} · ${say(b.name)}`, trend = (b) => { const a = pct(b.now), c = pct(b.was); return a == null ? '–' : c == null || a === c ? a + '%' : `${c}% → ${a}%`; };
  const table = (list) => h('div', { class: 'nm-table' }, h('table', {}, h('thead', {}, h('tr', {}, ['按钮', '看到的人', '点过的人', '点击率', '又来点的', '这一周'].map((c) => h('th', {}, c)))),
    h('tbody', {}, list.map((b) => h('tr', {}, [line(b), b.saw, b.used, pct(b) + '%', b.again, trend(b)].map((c) => h('td', {}, String(c))))))));
  const parts = KINDS.map(([id, text]) => [id, text, rows.filter((b) => b.kind === id).sort((a, b) => (id === 'drop' ? b.saw - a.saw : pct(b) - pct(a) || b.saw - a.saw))]).filter((p) => p[2].length);
  const text = () => [T`按钮用得怎么样，${r.today}`, T`最近 28 天来过 ${r.people_month} 位朋友，这一周 ${r.people_week} 位`, ...parts.flatMap(([, title, list]) => ['', say(title), ...list.map((b) => `${line(b)}: ${b.used}/${b.saw}, ${b.again}, ${b.taps}, ${trend(b)}`)])].join('\n');
  return [
    h('h3', { class: 'ad-h3' }, '按钮用得怎么样'),
    h('p', { class: 'muted ad-small' }, '每周看一次。按最近 28 天算，不算你自己。只记界面上的按钮，不记谁写了什么、点了哪件东西。'),
    h('p', {}, T`最近 28 天来过 ${r.people_month} 位朋友，这一周 ${r.people_week} 位`),
    r.people_month < ENOUGH ? h('p', { class: 'muted ad-small' }, T`至少 ${ENOUGH} 位朋友用过，才会给建议。`) : null,
    ...parts.map(([id, title, list]) => h('details', { class: 'nm-kind', open: ['drop', 'hard', 'bury'].includes(id) }, h('summary', {}, h('b', {}, `${say(title)} (${list.length})`)), table(list))),
    rows.length ? h('button', { type: 'button', class: 'pn-btn', onclick: () => navigator.clipboard.writeText(text()).then(() => toast('复制好了，可以发给 Claude 一起看'), () => toast('没复制上')) }, '复制这份报告') : h('p', { class: 'muted ad-small' }, '还没有记录。'),
  ].filter(Boolean);
}
