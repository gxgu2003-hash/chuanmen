// Add or edit a thing: photograph it, name it, say something about it, choose where it goes.
// Optional: a sound (upload a recording or record right here) and a link to somewhere outside.
// thingForm({ thing, defaults: { in }, things, onSaved(thing|null), onCancel }) → element
import { T } from './i18n.js';
import { h, toast, safeUrl } from './dom.js';
import { saveThing, deleteThing, uid, isCloud, uploadMedia } from './content.js';
import { placeChoices, inside } from './things.js';
import { photoPicker } from './photo-picker.js';

export function thingForm({ thing, defaults = {}, things = [], onSaved, onCancel }) {
  const isNew = !thing;
  const t = thing ? { ...thing } : { id: uid('t'), in: defaults.in || 'books/1', name: '', text: '', photos: [] };
  const photos = photoPicker(t.photos || [], { max: 8, label: '拍照 / 选照片' });

  const f = {
    name: h('input', { class: 'pn-input', value: t.name || '', placeholder: '它叫什么，比如：话筒' }),
    text: h('textarea', { class: 'pn-input mf-text', rows: '4', placeholder: '关于它的故事……' }, t.text || ''),
    where: h('select', { class: 'pn-input' }, placeChoices(things, { exclude: t.id }).map((c) => h('option', { value: c.id, selected: c.id === t.in }, c.label))),
    linkUrl: h('input', { class: 'pn-input', type: 'url', value: t.link?.url || '', placeholder: 'https://……（点开它就能跳过去）' }),
    linkLabel: h('input', { class: 'pn-input', value: t.link?.label || '', placeholder: '按钮上的字，比如：去看 road trip 地图' }),
    hidden: h('input', { type: 'checkbox', checked: !!t.hidden }),
  };
  if (![...f.where.options].some((o) => o.value === t.in)) f.where.prepend(h('option', { value: t.in, selected: true }, t.in));

  /* ---- sound: upload a file, or record right here ---- */
  let audio = t.audio || '';
  let audioBusy = false;
  const audioBox = h('div', { class: 'th-audio-edit' });
  const audioFile = h('input', { type: 'file', accept: 'audio/*', hidden: true });
  let rec = null;
  async function putAudio(blob, name) {
    if (!isCloud()) { toast('本地预览不能存声音；网站上可以'); return; }
    if (blob.size > 50 * 1024 * 1024) { toast('超过 50MB，剪短一点再传'); return; }
    audioBusy = true; paintAudio(); paintBtn();
    try { audio = await uploadMedia(blob, name); toast('声音传好了'); }
    catch (e) { toast(T('没传上去：') + (e.message || e)); }
    audioBusy = false; paintAudio(); paintBtn();
  }
  audioFile.addEventListener('change', () => { const file = audioFile.files[0]; audioFile.value = ''; if (file) putAudio(file, file.name); });
  async function toggleRec() {
    if (rec) { rec.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const type = rec.mimeType || 'audio/webm';
        rec = null;
        putAudio(new Blob(chunks, { type }), 'recording.' + (/mp4|m4a|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : 'webm'));
      };
      rec.start();
      paintAudio();
    } catch { toast('打不开麦克风：请允许网站使用麦克风'); rec = null; paintAudio(); }
  }
  function paintAudio() {
    audioBox.replaceChildren(...[
      audio && !audioBusy ? h('audio', { controls: true, src: audio, preload: 'none' }) : null,
      audioBusy ? h('p', { class: 'muted' }, '声音上传中……') : null,
      h('div', { class: 'pn-row' },
        h('button', { type: 'button', class: 'pn-btn', onclick: () => audioFile.click(), disabled: audioBusy || !!rec }, audio ? '换一段录音' : '上传录音'),
        window.MediaRecorder ? h('button', { type: 'button', class: 'pn-btn' + (rec ? ' th-rec-on' : ''), onclick: toggleRec, disabled: audioBusy }, rec ? '■ 停止录音' : '🎙 现在录') : null,
        audio && !audioBusy ? h('button', { type: 'button', class: 'pn-link ad-del', onclick: () => { audio = ''; paintAudio(); } }, '去掉声音') : null),
      audioFile].filter(Boolean));
  }
  paintAudio();

  const saveBtn = h('button', { type: 'button', class: 'pn-btn pn-btn--main mf-save', onclick: () => save() }, '放进去');
  const paintBtn = () => {
    const busy = photos.busy() || audioBusy;
    saveBtn.disabled = busy;
    saveBtn.textContent = busy ? T('上传中…') : isNew ? T('放进去') : T('保存');
  };
  photos.onChange(paintBtn);

  async function save() {
    const name = f.name.value.trim();
    if (!name) { toast('给它起个名字'); f.name.focus(); return; }
    const url = f.linkUrl.value.trim();
    if (url && !safeUrl(url, { mail: false })) { toast('链接要以 https:// 开头'); f.linkUrl.focus(); return; }
    const out = {
      ...t,
      name, text: f.text.value.trim(), in: f.where.value, photos: photos.get(),
      audio: audio || undefined,
      link: url ? { url, label: f.linkLabel.value.trim() || undefined } : undefined,
      hidden: f.hidden.checked || undefined,
    };
    saveBtn.disabled = true;
    try { await saveThing(out); } catch (e) { toast(T('没保存成功：') + (e.message || e)); paintBtn(); return; }
    toast(isNew ? '放好了' : '已保存');
    onSaved && onSaved(out);
  }
  async function remove() {
    const n = inside(t.id, things).length;
    if (n) { toast(T`它里面还有 ${n} 件东西，先把它们移到别处`); return; }
    if (!confirm(T`删除「${t.name || T('它')}」？7 天内能恢复。`)) return;
    try { await deleteThing(t.id); } catch (e) { toast(T('没删掉：') + (e.message || e)); return; }
    toast(isCloud() ? '删掉了，7 天内能在「最近删除」里恢复' : '拿走了', 4000);
    onSaved && onSaved(null);
  }

  const L = (label, el, note) => h('label', { class: 'ad-field' }, h('span', {}, label), el, note ? h('small', {}, note) : null);
  const el = h('div', { class: 'mf th-form' },
    h('div', { class: 'mf-head' },
      h('h2', {}, isNew ? '放一件东西进来' : '编辑这件东西'),
      onCancel ? h('button', { type: 'button', class: 'pn-link', onclick: onCancel }, '取消') : null),
    photos.el,
    L('名字', f.name),
    f.text,
    L('放在哪里', f.where, '书柜的某一层、某个抽屉，或者放进另一件东西里面'),
    h('details', { class: 'mf-more', open: t.audio || t.link ? true : null },
      h('summary', {}, '更多：声音、外部链接'),
      h('div', { class: 'ad-field' }, h('span', {}, '声音（点开它就播放，比如我唱的歌）'), audioBox),
      L('链接（点开它可以跳到别的地方）', f.linkUrl), f.linkLabel),
    h('label', { class: 'ad-check' }, f.hidden, '先藏起来（只有我看得到）'),
    saveBtn,
    !isNew ? h('div', { class: 'ad-danger' }, h('button', { type: 'button', class: 'pn-link ad-del', onclick: remove }, '从世界里拿走')) : null,
  );
  paintBtn();
  return el;
}
