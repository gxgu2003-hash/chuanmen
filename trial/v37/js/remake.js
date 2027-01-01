// 让 AI 重新做 / 撤回: the two buttons at the top of 编辑房间. A scene that is made again (setup.js) keeps how it was before, once
// (content.js: replaceHouse), and 撤回 changes the two over, as often as one likes.
// The garden, and the cottage's studio and office, are built in: made again, a scene of its own takes their place in the row of
// scenes and they are put away; 撤回 brings them back. What was written there is never touched.
import * as content from './content.js';
import { h, toast } from './dom.js';
import { modal } from './login.js';
import { t } from './i18n.js';

const leave = (url) => { document.getElementById('loading')?.classList.remove('done'); location.href = url; };

// here: the scene of this page ('' = the house itself) · ready(): false while changes are not saved
export function createRemake({ here, scenes, ready }) {
  const builtIn = (area) => !here && area !== 'home';
  const saved = () => ready() || (toast('先保存或者退出现在的改动', 4000), false);
  // What 撤回 would do here: a function, or null when there is nothing to go back to.
  async function way(area) {
    if (builtIn(area)) {
      const made = scenes.list.find((s) => s.off && s.from === area);
      return made ? async () => { await content.saveScenes({ ...content.putAway(scenes, area), list: scenes.list.map((s) => (s === made ? { ...s, off: false, gone: undefined } : s)) }); return content.sceneUrl(made.id); } : null;
    }
    if (await content.hasOld()) return async () => { await content.swapOld(); return content.sceneUrl(here); };
    const from = scenes.list.find((s) => s.id === here)?.from;
    return from ? async () => { const back = content.bringBack(scenes, from); await content.saveScenes({ ...back, list: scenes.list.map((s) => (s.id === here ? { ...s, off: true } : s)) }); return content.sceneUrl('', from); } : null;
  }
  const known = {}; // asked once per place
  function begin(area) {
    if (!saved()) return;
    if (builtIn(area) && content.sceneCount(scenes) >= content.maxRooms()) return toast('房间已经满了，先删掉一个不要的', 4000);
    const name = here ? scenes.list.find((s) => s.id === here)?.name || '场景' : t('scene.' + area);
    const url = builtIn(area) ? content.sceneUrl('new', '', 'setup') + '&from=' + area : content.sceneUrl(here, '', 'setup');
    const box = modal(h('h3', {}, `${name} · `, '让 AI 重新做'));
    box.querySelector('.lg-card').append(
      h('p', { class: 'lg-msg' }, '上传照片，或者用文字说你想要什么样，串门的 AI 帮你搭。也可以用自己的 AI，不花这里的额度。'),
      h('p', { class: 'lg-msg' }, builtIn(area) ? '搭好以后，新的会代替它，原来的留着。写过的内容都留着，不喜欢就点「撤回」。' : '你写的内容、照片和便签都留着。现在的样子也会存一份，不喜欢就点「撤回」。'),
      h('div', { class: 'gate-form' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => leave(url) }, '开始')));
  }
  // The row of buttons for one place.
  return function bar(area) {
    const back = h('button', { type: 'button', hidden: true, onclick: async () => {
      if (!saved()) return;
      back.disabled = true;
      try { const url = await (await known[area])(); sessionStorage.setItem('cm-new', 'back'); leave(url); } catch (e) { console.warn(e); back.disabled = false; toast('没换成，再试一次', 4000); }
    } }, '撤回到上一个样子');
    (known[area] ??= way(area).catch((e) => { console.warn(e); delete known[area]; return null; })).then((go) => { back.hidden = !go; });
    return h('div', { class: 're-remake' }, h('button', { type: 'button', onclick: () => begin(area) }, '让 AI 重新做'), back);
  };
}
