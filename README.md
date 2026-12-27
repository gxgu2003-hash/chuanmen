# Xiang's World · 顾湘的世界

A personal website shaped like my little house: click things in the room to see what I made.
Plain HTML + ES modules + three.js (no build step). Hosted on GitHub Pages.

## 本地预览

双击 `start-preview.bat`，或者：

```
python serve.py 5174
```

然后打开 http://localhost:5174/

本机试用、不碰线上数据：地址后面加 `?local`（只在 localhost 有效）。

## 内容放在哪里

- 没连数据库时：`content/*.json` + 浏览器里的修改（发布台 → 发布 → 写入文件）。
- 连上 Supabase 后：所有内容在数据库里，手机上登录发布台就能写、传照片、音频和视频，保存后所有人马上看到。

## 连接 Supabase（手机编辑、访客便签、预约要用）

1. 在 supabase.com 新建一个项目（免费版就够）。
2. 打开 SQL Editor，把 `supabase/schema.sql` 全部粘贴进去，点 Run。
3. Authentication → URL Configuration：Site URL 填网站地址，Redirect URLs 加上同一个地址。
4. Project Settings → API：把 Project URL 和 anon public key 填进 `js/config.js`。
5. 推送到 GitHub，等一分钟网站更新。
6. 在网站地址后面加 `?me`，点「我」→ 发登录链接 → 在邮箱里点开 → 进入发布台 → 「发布」→「导入到数据库」。

## 文件

| | |
|---|---|
| `index.html`, `js/main.js` | 3D 小屋主页面 |
| `js/world.js`, `js/studio.js`, `js/office.js`, `js/avatar.js`, `js/kit.js` | 建模 |
| `js/room.js`, `js/room-editor.js`, `js/room-plan.js`, `js/house.js`, `js/furniture.js`, `js/walls.js` | 编辑房间（家、菜园、工作室、公司，看着哪个就编辑哪个）：尺寸（`house.js`），在平面图上拖（`room-plan.js`），每件家具、窗户、门的位置、尺寸和款式，以及点它能不能打开（`content`）。布局存在 `site` 表 id 为 `room` 的一行，菜园、工作室、公司各占其中一块 |
| `js/ui.js`, `js/panels/*` | 点开物件后的面板 |
| `js/post-model.js`, `js/moment.js`, `js/moment-form.js`, `js/photo-picker.js` | 帖子：几张照片 + 一段文字（朋友圈式） |
| `js/things.js`, `js/panels/things.js`, `js/thing-form.js`, `js/things-3d.js` | 物品：拍照放进书柜某层、抽屉里，一层层打开 |
| `js/find-note.js` | 主人模式「找便签」：一键飞到便签前面并标出来 |
| `js/idea-talk.js` | 想法下面的回复和讨论。和便签存在同一张表（`scene` 以 `idea\|` 开头） |
| `js/unlock.js` | 时间轴上更早的故事慢慢解锁 |
| `js/content.js`, `js/cloud.js`, `js/config.js` | 数据（本地文件 / Supabase） |
| `js/i18n.js` | 中英文 |
| `admin.html`, `js/admin/*`, `js/post-form.js` | 发布台 |
| `ideas.html` | 精神世界（全部想法）。主人在顶栏「✦ 精神世界」进去，可以加、改、删；访客的回复被主人回满 10 条才打开（`content.js` 的 `innerDoor`） |
| `card.html` | 名片页（二维码落地页） |
