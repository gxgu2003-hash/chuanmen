// Room photo → the AI's room plan (Claude). The photo goes to our server and from there to Anthropic;
// the key stays on the server: supabase/functions/read-room online, read_room.py in trial mode.
// If the AI is not set up or fails, the caller falls back to detect.js (in the browser, rougher).
//   askAI(blob) → { how: 'ai', w, d, h, wall, floor, found }   (see room-plan.js)
import { CATALOG } from './catalog.js';
import { cleanPlan } from './room-plan.js';
import { shrink } from './photos.js';
import { readRoomAI } from './store.js';

const SAY = {
  no_key: 'AI 还没设置好（缺少密钥）', no_sdk: 'AI 还没设置好（电脑上要先装 anthropic）', bad_key: 'AI 的密钥不对',
  limit: '这个月的 AI 额度用完了', busy: 'AI 现在太忙，等一下再试', offline: '连不上 AI，检查一下网络',
  not_member: '要先加入才能用 AI', refusal: 'AI 不处理这张照片', bad_image: '照片太大或打不开', no_server: 'AI 没接上（要用 serve.py 打开，或者联网版）',
};

// What the AI may choose from, from the catalog (so new furniture is known to the AI without other changes).
const kinds = () => Object.entries(CATALOG).map(([type, d]) => ({ type, name: d.name, size: d.size, ...(d.wall ? { wall: true } : {}), ...(d.top ? { top: true } : {}) }));

async function base64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function askAI(file) {
  const image = await base64(await shrink(file, 1280, 0.82));
  const { plan, error } = await readRoomAI({ image, catalog: kinds() });
  if (!plan) throw new Error(SAY[error] || 'AI 这次没看成（' + (error || '出错了') + '）');
  return { how: 'ai', ...cleanPlan(plan, CATALOG) };
}
