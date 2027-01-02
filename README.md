# 串门

一小群朋友的社群：每人一间能点、能逛的 3D 小屋，互相串门。只有登录的成员看得到。
Plain HTML + ES modules + three.js，不需要编译。GitHub Pages 托管，数据在 Supabase。

线上：https://chuanmen.world/

## 怎么进来

- 用邮箱、密码和邀请码注册（邀请链接会自动填好邀请码，只发这一个链接就够）。注册后先到邀请人的家里，再点「搭我的小屋」。之后同一台设备会记住登录。
- 搭小屋有三种方式：上传房间照片、用文字描述（AI 先理解意思，不清楚时最多反问 3 个问题，写好描述给你看过再搭）、自己选大小颜色和家具。已经有小屋文件的可以直接上传。住进去以后可以打扮自己的小人。
- 一开始只有一个场景。点底下那排末尾的灰色 ＋ 加新的，方式一样。点一下正待着的场景名，可以改名、设成公开或私密、收起来。私密的场景连同里面的内容和便签，只有主人读得到（由数据库规则决定）。
- 编辑房间里，每一栏末尾的灰色 ＋ 就是加东西：拍照（最多 3 张）照着做一件，放地上、桌上、柜上或墙上，自己选能不能点开。「宠物」一栏默认是空的，可以选猫、狗、兔子，也可以拍照做成自家那只（`js/pets.js`）。
- 右上角的头像：看现在是哪个账号，改名字、改密码、重新搭小屋、退出登录。
- 第一个注册的人是管理员，能在「⌂ 串门」里看到和更换邀请码。
- 主人能改自己家里的一切；在别人家里只能看、留便签、回复想法、约时间、浇水、打招呼。

## 本地预览

双击 `start-preview.bat`，或者 `python serve.py 5174`，然后打开 http://localhost:5174/ 。
地址后面加 `?local` 就不连数据库，数据只在这个浏览器里（只在 localhost 有效）。

## 检查

需要 `bun` 和 PGlite（环境变量 `PGLITE` 指向装了 `@electric-sql/pglite` 的文件夹）。

- `bun test/rules.js`：数据库规则，谁能看、谁能改。
- `bun test/languages.js`：每句界面文字都有英文（环境变量 `TYPESCRIPT` 指向装了 `typescript` 的文件夹）。
- `bun test/allowance.js`：AI 用量是不是每次都记账、到了限额就停（用假的 AI，不花钱）。
- `bun test/person.js`：AI 做的小人，坏数据进不来（环境变量 `NODE_PATH` 指向装了 `three` 的文件夹）。
- `bun test/names.js`：有没有用到却忘了引入的东西（同样要 `TYPESCRIPT`）。上线前跑。
- `bun test/server.js 5190`：网站加一个假的 Supabase，用的是真规则，可以随便注册试用。

## 重新搭一个数据库

1. Supabase 新建项目，在 SQL Editor 里运行 `supabase/schema.sql`。最后一行会显示邀请码。
2. Authentication → URL Configuration：Site URL 填网站地址。
3. Project URL 和 publishable key 填进 `js/config.js`。secret key 绝不放进来。

## 打开「上传照片生成」

照片由 Claude 来看，用的是管理员自己的 Anthropic API key，按用量收费。没设置好之前，网页会说「还没开通」，自己搭不受影响。

`site` 表里的行：`house`/`room` 是家，`house:<场景>`/`room:<场景>` 是加的场景，`scenes` 是访客能看到的场景名单，`scenes-private` 是完整名单（只有主人能读），`room-open` 是家里公开部分的摆设。

1. 在 Claude Console 建一个 API key，并设好每月上限（Spend limits）。
2. Supabase → Edge Functions → Secrets：名字 `ANTHROPIC_API_KEY`，值填 key。key 只放在这里，绝不放进仓库。
3. 部署函数 `supabase/functions/read-room`。

每个成员每月有 2 美元的 AI 额度，照片、文字搭房间、宠物、物品、翻译都算在里面，每月 1 号（UTC）重新开始。按真实用量记在 `ai_usage` 表，只有服务器函数能改；调用前先占一个估计数，快到头时可能超出一两毛。改额度：`supabase/schema.sql` 里的 `ai_cap()`。总上限另在 Console 的 Spend limits 设。

只有成员能调用。照片只转发给 Anthropic，串门不保存；Anthropic 可能保留最多 30 天。

## 中文和英文

- 每个人看自己的语言：第一次按浏览器的语言，之后按右上角的「EN / 中文」。只影响自己看到的。
- 界面文字在代码里写中文，英文在 `js/en.js`（中文 → 英文）。`dom.js` 的 `h()` 和 `toast()` 自动查；带数字、名字的句子用 `` T`…${x}…` ``。新加一句中文，就在 `js/en.js` 加一行。
- 成员写的东西（帖子、想法、便签、回复）存原文，读的人语言不同就在原处翻译，下面写着「自动翻译 · 看原文」。作者自己写了另一种语言的版本，就用作者的。人名不翻译。
- 谁来翻译：先用浏览器自带的（电脑上的 Chrome，免费）；没有的话显示「翻译」按钮，点了打开 Google 翻译。每个人还可以自己打开「AI 自动翻译」（账号菜单里，或者「翻译」旁边），默认关，记在这个浏览器里。打开后由函数 `read-room` 翻译，费用算在管理员的 Anthropic key 上，文字会发给 Anthropic。`js/config.js` 的 `AI_TRANSLATE` 改成 `false`，所有人的开关都收走。

## 要知道的

- 照片、音频、视频在私有的文件夹里，每个文件最大 25 MB，每人 150 MB。
- 草稿和藏起来的物品别人看不到，但它们的照片文件本身，懂技术的成员有办法打开。太私密的照片不要传。
- 小屋有两种：管理员的木屋，和成员自己搭的、照片生成的或量出来的（`js/own-room.js`）。真实尺寸和家具清单只存在数据库里，不进这个公开仓库。

## 文件

| | |
|---|---|
| `index.html`, `js/main.js` | 3D 小屋主页面 |
| `js/world.js`, `js/studio.js`, `js/office.js`, `js/avatar.js`, `js/kit.js` | 建模 |
| `js/room.js`, `js/room-editor.js`, `js/room-plan.js`, `js/house.js`, `js/furniture.js`, `js/walls.js` | 编辑房间（家、菜园、工作室、公司，看着哪个就编辑哪个）：尺寸（`house.js`），在平面图上拖（`room-plan.js`），每件家具、窗户、门的位置、尺寸和款式，以及点它能不能打开（`content`）。布局存在 `site` 表 id 为 `room` 的一行，菜园、工作室、公司各占其中一块 |
| `js/own-room.js` | 按真实房间搭的小屋：平面图、画家具，数据来自 `site` 表的 `house` 行 |
| `js/gate.js`, `js/login.js`, `js/account.js`, `js/neighbours.js` | 门口：登录、注册、邀请码；右上角的账号菜单；「⌂ 串门」里的邻居列表，和谁家最近有更新（`js/news.js` 的 `housesNews`） |
| `js/setup.js`, `js/starter.js`, `js/from-photos.js`, `supabase/functions/read-room` | 搭小屋：页面，家具清单和自动摆放，照片变成房间，看照片的服务端函数 |
| `tools/preload.js` | 加了新的 js 文件或 import 以后跑一次：`bun tools/preload.js`，网页一打开就把要用的文件一起下载 |
| `js/demo.js`, `css/demo.css`, `assets/demo/` | 搭小屋的无声演示，和在朋友家问「你也来一间？」的卡片 |
| `js/pace.js` | 画面多久画一次：有人动就全速，安静时省着画，手机慢就少画一点像素 |
| `js/use.js` | 小人能用的东西：「使用」和五种动作（坐和躺在 `js/seats.js`） |
| `js/tidy.js`, `css/tidy.css` | 手机上收起按钮：「更多」和「只看画面」 |
| `js/house-hand.js` | 在家里点人、给 TA 现做一件（和广场共用 `js/plaza-hand.js`） |
| `js/scenes.js`, `js/avatar-setup.js`, `js/person.js` | 底下那排场景按钮和场景设置；打扮小人；AI 做的小人（函数 `read-room` 的 `person` 一步，改了要重新部署） |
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
