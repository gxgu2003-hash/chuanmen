// Admin tab: publish. Turns this browser's saved changes into the real files in content/.
// Chrome / Edge: pick the project's content folder once and the files are written directly
// (photos added in the editor become files in content/media/). Other browsers: download the files.
import { T } from '../i18n.js';
import { h, toast } from '../dom.js';
import { buildExport, clearLocalContent, localChangeCount, isCloud, importPersonalSite, account } from '../content.js';

const pretty = (v) => JSON.stringify(v, null, 2) + '\n';

function dataUrlToBlob(d) {
  const [head, b64] = d.split(',');
  const mime = (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

// Replace inline images with files under content/media/. Returns [{name, blob}].
function externalizeImages(posts) {
  const files = [];
  for (const p of posts) {
    let n = 0;
    const take = (src) => {
      const ext = /image\/png/.test(src) ? 'png' : 'jpg';
      const name = `${p.id}-${++n}.${ext}`;
      files.push({ name, blob: dataUrlToBlob(src) });
      return `content/media/${name}`;
    };
    if (p.cover && p.cover.startsWith('data:image/')) p.cover = take(p.cover);
    if (p.body && p.body.includes('data:image/')) p.body = p.body.replace(/src="(data:image\/[^"]+)"/g, (_, src) => `src="${take(src)}"`);
  }
  return files;
}

async function writeFile(dir, name, data) {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(data);
  await w.close();
}

function download(name, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function render(root, doneMessage = '') {
  if (isCloud()) return renderCloud(root);
  const n = localChangeCount();
  const canWrite = 'showDirectoryPicker' in window;
  const log = h('div', { class: 'ad-log' }, doneMessage ? h('p', {}, doneMessage) : null);

  async function writeToFolder() {
    let dir;
    try { dir = await window.showDirectoryPicker({ id: 'xw-content', mode: 'readwrite' }); } catch { return; }
    try { await dir.getFileHandle('posts.json'); } catch {
      toast('请选项目里的 content 文件夹（里面有 posts.json）');
      return;
    }
    const out = await buildExport();
    const media = externalizeImages(out['posts.json']);
    if (media.length) {
      const mdir = await dir.getDirectoryHandle('media', { create: true });
      for (const f of media) await writeFile(mdir, f.name, f.blob);
    }
    for (const [name, value] of Object.entries(out)) await writeFile(dir, name, pretty(value));
    clearLocalContent();
    toast('已写入 content 文件夹');
    render(root, T`写好了：posts.json（${out['posts.json'].length} 篇）、ideas.json（${out['ideas.json'].length} 条）、site.json`
      + (media.length ? T`，另外 ${media.length} 张照片放进了 content/media/` : '') + T('。浏览器里的临时修改已清空，网站现在直接读这些文件。'));
  }

  async function downloadAll() {
    const out = await buildExport();
    for (const [name, value] of Object.entries(out)) download(name, pretty(value));
    log.replaceChildren(h('p', {}, '三个文件已下载。把它们放进项目的 content 文件夹，替换旧文件，然后回来点"清空浏览器里的修改"。'),
      h('p', { class: 'muted' }, '注意：用这种方式时，正文里的照片会留在 posts.json 里，文件会比较大。用 Chrome 或 Edge 的"直接写入"会把照片单独存成文件。'));
  }

  root.replaceChildren(h('div', { class: 'ad-narrow' },
    h('div', { class: 'pg-card' },
      h('h2', { class: 'ad-h2' }, n ? T`有 ${n} 处修改还没写进文件` : '所有内容都已经写进文件了'),
      h('p', { class: 'muted' }, '你在这里保存的内容，先存在这个浏览器里，网站上马上能看到，但只有这台电脑看得到。写进 content 文件夹之后，才算真正发布；以后网站上线，把这个文件夹一起上传就行。'),
      h('div', { class: 'pn-row' },
        canWrite ? h('button', { type: 'button', class: 'pn-btn pn-btn--main', disabled: !n, onclick: writeToFolder }, '直接写入 content 文件夹') : null,
        h('button', { type: 'button', class: 'pn-btn' + (canWrite ? '' : ' pn-btn--main'), onclick: downloadAll }, '下载三个文件'),
      ),
      canWrite ? h('p', { class: 'muted ad-small' }, '第一次点"直接写入"时，浏览器会让你选文件夹：选 项目里的 content 文件夹，然后允许编辑。') : null,
      log,
    ),
    h('div', { class: 'pg-card ad-gap' },
      h('h3', { class: 'ad-h3' }, '其他'),
      h('div', { class: 'pn-row' },
        h('button', { type: 'button', class: 'pn-btn', onclick: async () => download(`chuanmen-backup-${new Date().toISOString().slice(0, 10)}.json`, pretty(await buildExport())) }, '下载一份备份'),
        h('button', { type: 'button', class: 'pn-link ad-del', disabled: !n, onclick: () => { if (confirm(T('清空浏览器里还没写进文件的修改？已经下载或写入的文件不受影响。'))) { clearLocalContent(); toast('已清空'); render(root); } } }, '清空浏览器里的修改'),
      ),
    ),
  ));
}

// Cloud: everything you save is already live. The only job here is the first import of the old files.
function renderCloud(root) {
  const { me } = account();
  const log = h('div', { class: 'ad-log' });
  root.replaceChildren(h('div', { class: 'ad-narrow' },
    h('div', { class: 'pg-card' },
      h('h2', { class: 'ad-h2' }, '保存就是发布'),
      h('p', { class: 'muted' }, '现在你保存的每一篇、每一个想法，登录的朋友马上就能看到，手机上也能发。'),
      me.admin ? h('h3', { class: 'ad-h3' }, '把个人网站的内容搬过来') : null,
      me.admin ? h('p', { class: 'muted' }, '把 Xiang\'s World 上公开的帖子、想法、物品、照片和网站信息复制到你在这里的家。草稿和便签不会搬。只补上这里还没有的，你在这里改过的不会动。') : null,
      me.admin ? h('div', { class: 'pn-row' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: async (e) => {
        if (!confirm(T('把个人网站上有、这里还没有的内容复制过来？'))) return;
        e.target.disabled = true;
        try { const r = await importPersonalSite((n, all) => log.replaceChildren(h('p', {}, T`正在搬照片：${n} / ${all}`))); log.replaceChildren(h('p', {}, T`搬好了：${r.posts} 篇帖子、${r.ideas} 个想法、${r.things} 件物品、${r.photos} 张照片。`)); }
        catch (err) { log.replaceChildren(h('p', {}, T('没成功：') + (err.message || err))); e.target.disabled = false; }
      } }, '搬过来')) : null,
      log,
      h('h3', { class: 'ad-h3' }, '备份'),
      h('div', { class: 'pn-row' }, h('button', { type: 'button', class: 'pn-btn', onclick: async () => download(`chuanmen-backup-${new Date().toISOString().slice(0, 10)}.json`, pretty(await buildExport())) }, '下载一份备份')),
    ),
  ));
}
