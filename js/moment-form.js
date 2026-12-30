// Write a moment: a few photos + some words, like Instagram / 朋友圈. Phone first.
// Everything else (title, end date, tags, English, draft) is folded under 「更多」.
// momentForm({ post, defaults, onSaved, onCancel, state, title }) → element. post = null makes a new one.
import { T } from './i18n.js';
import { h, toast } from './dom.js';
import { savePost, deletePost, revertPost, uid, isCloud } from './content.js';
import { POSTABLE, SCENES } from './objects.js';
import { toMoment } from './post-model.js';
import { photoPicker } from './photo-picker.js';

const today = () => new Date().toISOString().slice(0, 10);

export function momentForm({ post, defaults = {}, onSaved, onCancel, state = null, title }) {
  const isNew = !post;
  const p = post ? toMoment(post) : { id: uid('p'), object: 'computer', date: today(), tags: [], photos: [], text: '', format: 'moment', ...defaults };

  const photos = photoPicker(p.photos);
  const f = {
    text: h('textarea', { class: 'pn-input mf-text', placeholder: '说点什么……', rows: '5' }, p.text || ''),
    object: h('select', { class: 'pn-input' }, Object.entries(SCENES).map(([sid, s]) => h('optgroup', { label: s.name },
      POSTABLE.filter((o) => o.scene === sid).map((o) => h('option', { value: o.id, selected: o.id === p.object }, o.name))))),
    date: h('input', { class: 'pn-input', type: 'date', value: p.date || '' }),
    title: h('input', { class: 'pn-input', value: p.title || '', placeholder: '可以不写；时间轴上会显示它' }),
    dateEnd: h('input', { class: 'pn-input', type: 'date', value: p.dateEnd || '' }),
    tags: h('input', { class: 'pn-input', value: (p.tags || []).join('，'), placeholder: '用逗号分开，比如：木作，模型' }),
    titleEn: h('input', { class: 'pn-input', value: p.title_en || '', placeholder: '另一种语言的标题（可以不写）' }),
    textEn: h('textarea', { class: 'pn-input', rows: '3', placeholder: '另一种语言的文字（可以不写）。不写的话，网站会帮朋友翻译。' }, p.text_en || ''),
    draft: h('input', { type: 'checkbox', checked: !!p.draft }),
  };
  const saveBtn = h('button', { type: 'button', class: 'pn-btn pn-btn--main mf-save', onclick: () => save() }, '发布');
  const paintBtn = () => { saveBtn.disabled = photos.busy(); saveBtn.textContent = photos.busy() ? T('照片上传中…') : f.draft.checked ? T('存草稿') : isNew ? T('发布') : T('保存'); };
  photos.onChange(paintBtn); f.draft.addEventListener('change', paintBtn);

  const read = () => {
    const out = {
      ...p,
      format: 'moment',
      photos: photos.get(),
      text: f.text.value.trim(),
      object: f.object.value,
      date: f.date.value || today(),
      title: f.title.value.trim() || undefined,
      dateEnd: f.dateEnd.value || undefined,
      tags: f.tags.value.split(/[,，、\s]+/).map((t) => t.trim()).filter(Boolean),
      title_en: f.titleEn.value.trim() || undefined,
      text_en: f.textEn.value.trim() || undefined,
      draft: f.draft.checked || undefined,
    };
    // the old long-form fields are folded into photos + text now
    for (const k of ['cover', 'summary', 'body', 'summary_en', 'body_en', 'style', '_local', '_deleted', '_savedAt']) delete out[k];
    return out;
  };

  async function save() {
    if (photos.busy()) return;
    const np = read();
    if (!np.photos.length && !np.text) { toast('加一张照片或者写几个字'); f.text.focus(); return; }
    if (np.dateEnd && np.dateEnd < np.date) { toast('结束日期早于开始日期'); return; }
    saveBtn.disabled = true;
    try { await savePost(np); }
    catch (e) { toast(isCloud() ? T('没保存成功：') + (e.message || e) : '浏览器空间满了：照片太多'); paintBtn(); return; }
    toast(np.draft ? '草稿已保存' : '发好了，网站上马上能看到');
    onSaved && onSaved(np);
  }

  const L = (label, el, note) => h('label', { class: 'ad-field' }, h('span', {}, label), el, note ? h('small', {}, note) : null);
  const el = h('div', { class: 'mf' },
    h('div', { class: 'mf-head' },
      h('h2', {}, title || (isNew ? '发一条' : '编辑')),
      onCancel ? h('button', { type: 'button', class: 'pn-link', onclick: onCancel }, '取消') : null),
    photos.el,
    f.text,
    h('div', { class: 'mf-row' }, L('放在哪里', f.object), L('日期', f.date)),
    h('details', { class: 'mf-more', open: p.title || p.dateEnd || (p.tags || []).length || p.title_en || p.text_en ? true : null },
      h('summary', {}, '更多：标题、一段时间、标签、另一种语言'),
      L('标题', f.title),
      L('结束日期', f.dateEnd, '一段时间的经历才填，时间轴上会画成一条'),
      L('标签', f.tags),
      L('另一种语言的版本（可以不写）', f.titleEn), f.textEn,
      h('label', { class: 'ad-check' }, f.draft, '先存成草稿（网站上不显示）')),
    saveBtn,
    !isNew ? h('div', { class: 'ad-danger' },
      state === 'mod' ? h('button', { type: 'button', class: 'pn-link', onclick: () => { revertPost(p.id); toast('已恢复成发布的版本'); onSaved && onSaved(null); } }, '放弃这次修改') : null,
      state === 'del' ? h('button', { type: 'button', class: 'pn-link', onclick: () => { revertPost(p.id); toast('已恢复'); onSaved && onSaved(null); } }, '撤销删除') : null,
      state !== 'del' ? h('button', { type: 'button', class: 'pn-link ad-del', onclick: async () => { if (confirm(T('删除这一条？7 天内能恢复。'))) { await deletePost(p.id); toast(isCloud() ? '删掉了，7 天内能在「最近删除」里恢复' : '已删除', 4000); onSaved && onSaved(null); } } }, '删除这条') : null) : null,
  );
  paintBtn();
  return el;
}
