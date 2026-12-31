// The little sign on every page of the trial version (trial.js): what this is, what to look at, and for the admin the way to publish it.
import { h, toast } from './dom.js';
import { isEn } from './i18n.js';

export async function mountTrialBar(admin) {
  const about = await fetch('trial.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({}));
  const real = () => { const u = new URL(location.href); u.pathname = u.pathname.replace(/\/trial\/(v\d+\/)?/, '/'); return u.href; };
  function open() {
    const close = () => box.remove();
    const box = h('div', { class: 'tb-back', onclick: (e) => { if (e.target === box) close(); } }, h('div', { class: 'tb-card', role: 'dialog', 'aria-modal': 'true' },
      h('button', { type: 'button', class: 'tb-x', 'aria-label': '关闭', onclick: close }, '×'),
      h('h3', {}, '这是试用版'),
      h('p', {}, '这里是你真的家。在这里改的，正式版也一起变，大家看到的都一样。第一次改之前的样子都替你留了一份。用 AI 会算进真的额度。'),
      about.news?.length ? h('div', {}, h('b', {}, '这次看什么'), h('ul', {}, ...about.news.map((x) => h('li', {}, isEn ? x.en : x.zh)))) : null,
      h('div', { class: 'tb-row' },
        h('a', { class: 'pn-btn', href: real() }, '看正式版'),
        admin && about.publish ? h('a', { class: 'pn-btn pn-btn--main', href: about.publish, target: '_blank', rel: 'noopener' }, '满意，去发布') : null),
      admin && about.publish ? h('small', {}, '会打开 GitHub，点绿色的「Merge pull request」，再点一次确认，大约 1 分钟后正式版就更新了。') : null));
    document.body.append(box);
    const go = box.querySelector('.pn-btn--main'), pr = about.publish?.match(/github\.com\/([\w.-]+\/[\w.-]+\/pull)\/(\d+)/); // published already? Then say so instead of asking again
    if (go && pr) fetch(`https://api.github.com/repos/${pr[1].replace(/pull$/, 'pulls')}/${pr[2]}`).then((r) => r.json()).then((r) => { if (r.merged) { go.replaceWith(h('a', { class: 'pn-btn pn-btn--main', href: real() }, '已经发布过了，去正式版')); box.querySelector('small')?.remove(); } }, () => {});
  }
  document.body.append(h('button', { type: 'button', class: 'tb-sign', onclick: open }, '试用版'));
  if (!sessionStorage.getItem('cm-trial-said')) { sessionStorage.setItem('cm-trial-said', '1'); setTimeout(() => toast('这是试用版。你在这里改的都是真的，正式版也一起变', 5000), 3500); }
}
