# 串门

几个朋友的小社群：每个人拍下自己的东西，搭一个能点、能逛的 3D 小世界，再互相串门。
和个人网站 Xiang's World 是两个独立的项目，代码、数据库、网址都分开。
没有编译步骤：HTML + ES modules + three.js。

## 本机试玩

双击 `start-preview.bat`，打开 http://localhost:5175/ 。不用注册，数据只在这个浏览器里。
「我」→「换个人试玩」可以假装成另一个人。联网以后，地址加 `?local` 仍可进入试玩。

## 联网（免费方案，做一次）

1. 在 supabase.com **新建一个项目**（不要用个人网站那个）。
2. SQL Editor：粘贴 `supabase/schema.sql` 全部内容，Run。最后一行显示第一个邀请码。
3. Authentication → Sign In / Providers → Email：关掉 Confirm email（免费版几乎发不出确认邮件）。
4. Project Settings → API Keys：把 Project URL 和 publishable key 填进 `js/config.js`。不要填 secret key。
5. 放到网上（GitHub Pages）。自己先用邀请码注册：**第一个进来的人是管理员**，能看到和更换邀请码。

谁能看、谁能改由 `supabase/schema.sql` 决定：没有邀请码的人什么都看不到，成员能看所有人的家，只能改自己的。

## 照片建房间用 AI（可选，按用量付费）

建新地方时拍一张房间照片，照片会发给 Anthropic 的 Claude（`claude-opus-5-6`），由它估出房间大小、墙和地板颜色、每件家具的类型、位置和朝向，再用家具目录画出来。串门自己不存这张照片。
GitHub Pages 上的试玩版没有服务端，不会发照片，直接用手机上的粗略识别。没设置好、额度用完或者出错时，会自动退回原来手机上的粗略识别（`js/detect.js`）。估计每张照片约 5 美分，每次用的 token 数会打印在服务端日志里。

1. 在 Claude Console（platform.claude.com）的 **Spend limits** 页面设一个月上限（比如 50 美元）。
2. 建一个 API key。密钥只放在下面的服务端，不要写进 `js/`，不要提交到 GitHub。

本机试玩（`start-preview.bat` / `serve.py` 会顺带提供 `/api/read-room`）：

```
pip install anthropic
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Windows 用密钥的话：`setx ANTHROPIC_API_KEY "你的密钥"`，然后关掉重开 `start-preview.bat`。

联网版（Supabase Edge Function `read-room`，只给成员用）：

```
supabase secrets set ANTHROPIC_API_KEY=你的密钥
supabase functions deploy read-room
```

要改给 AI 的说明、模型或输出格式，只改 `supabase/functions/_shared/read-room.json`，两个服务端都读它。家具目录 `js/catalog.js` 会自动告诉 AI。

## 文件

| | |
|---|---|
| `js/app.js` | 登录、页面切换、「我」 |
| `js/plaza.js` | 广场 |
| `js/place-view.js`、`js/item-sheet.js` | 逛一个家、看一件东西、留言 |
| `js/editor.js`、`js/place-form.js` | 布置模式、新建和修改地方 |
| `js/catalog.js` | 家具目录和地方模板，加新家具只改这里 |
| `js/room-ai.js`、`js/room-plan.js` | 房间照片 → AI 给的房间数据 → 地方的大小、颜色和家具 |
| `read_room.py`、`supabase/functions/read-room/` | 替浏览器去问 AI 的服务端（本机 / 联网），密钥只在这里 |
| `js/detect.js` | AI 用不了时的粗略识别：墙和地板颜色、家具大概位置（在浏览器里算） |
| `js/model/*`、`js/photos.js` | 物品照片 → 小模型 |
| `js/stage.js`、`js/room.js`、`js/place-scene.js`、`js/kit.js` | 3D |
| `js/store.js` | 数据入口：`store-local.js` 试玩，`store-cloud.js` 联网 |

## 检查

`bun test/run.js`（真浏览器走一遍全流程，需要 `test/out/room.jpg` 和 `thing.jpg`），`bun test/rules.js`（数据库权限），`bun test/room-plan.js`（AI 房间数据怎么变成家具）。

`bun test/shared.js`：和 Xiang's World 共用的 7 个文件有没有走样（主版本在这里，只读对比）。
