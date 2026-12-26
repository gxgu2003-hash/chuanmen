// End-to-end check in a real (headless) Chrome, trial mode.
//   bun test/run.js          all parts at the same time, each with its own browser and server
//   bun test/run.js things   one part: things | places | visit | ai (pretend AI answer, costs nothing)
// Needs two pictures in test/out: room.jpg (a room) and thing.jpg (one object).
import { mkdirSync, rmSync } from 'fs';
import { resolve } from 'path';
const PARTS = ['things', 'places', 'visit', 'ai'], part = process.argv[2];
if (!part) {
  const runs = PARTS.map((p) => Bun.spawn(['bun', 'test/run.js', p].with(0, process.execPath), { stdout: 'pipe', stderr: 'ignore' }));
  setTimeout(() => { runs.forEach((r) => r.kill()); console.log('gave up'); process.exit(1); }, 110000);
  let bad = 0; await Promise.all(runs.map(async (r, i) => { const text = await new Response(r.stdout).text(); if (await r.exited) bad++; console.log(`== ${PARTS[i]}\n${text}`); })); process.exit(bad ? 1 : 0);
}
const n = PARTS.indexOf(part), WEB = 5196 + n, CDP = 9333 + n;
const OUT = resolve('test/out'), CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe', PROFILE = OUT + '/profile-' + part;
mkdirSync(OUT, { recursive: true }); rmSync(PROFILE, { recursive: true, force: true });
const server = Bun.spawn(['python', 'serve.py', String(WEB)], { stdout: 'ignore', stderr: 'ignore' });
const chrome = Bun.spawn([CHROME, '--headless=new', '--remote-debugging-port=' + CDP, '--user-data-dir=' + PROFILE, '--no-first-run', '--window-size=390,844', 'about:blank'], { stdout: 'ignore', stderr: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.log('FAIL took longer than 100 s'); chrome.kill(); server.kill(); process.exit(1); }, 100000);
let failed = 0; const errors = [];
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name, extra); if (!ok) failed++; };
try {
  let tab; for (let i = 0; i < 60 && !tab; i++) { await sleep(300); tab = await fetch(`http://127.0.0.1:${CDP}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null); }
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.description || a.value).join(' ')); };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  const until = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr).catch(() => false)) return true; await sleep(200); } return false; };
  const shot = async (n) => Bun.write(`${OUT}/${n}.png`, Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64'));
  const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const tap = async (x, y) => { await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await sleep(250); };
  const drag = async (a, b) => { await mouse('mousePressed', ...a); for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8); await sleep(30); } await mouse('mouseReleased', ...b); await sleep(250); };
  const click = async (text, scope = 'document') => { const p = await js(`(() => { const b = [...${scope}.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === ${JSON.stringify(text)})[0]; if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return b.contains(document.elementFromPoint(x, y)) ? [x, y] : 'covered'; })()`); if (!Array.isArray(p)) throw new Error('button ' + text + ': ' + p); await tap(...p); };
  const type = (sel, v) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const files = async (sel, path) => { const { result: { root } } = await send('DOM.getDocument'); const { result: { nodeId } } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: sel }); await send('DOM.setFileInputFiles', { nodeId, files: [path] }); };
  // where on the screen an item of this kind is, and where a floor point is
  const items = () => js(`(async () => { const s = __app.store; return (await s.loadWorld(s.me().world)).items; })()`);
  const spot = (id) => js(`(() => { const st = __app.stage; let n; st.scene.traverse(o => { if (o.userData.item === ${JSON.stringify(id)}) n = o; }); const r = st.el.getBoundingClientRect(); let sum = null; n.children[0].traverse(o => { if (!sum && o.isMesh) { o.geometry.computeBoundingBox(); sum = o.geometry.boundingBox.getCenter(o.position.clone()).applyMatrix4(o.matrixWorld); } }); const p = sum.project(st.camera); return [(p.x + 1) / 2 * r.width, (1 - p.y) / 2 * r.height]; })()`);
  await send('Runtime.enable'); await send('Page.enable'); await send('DOM.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send('Page.navigate', { url: `http://localhost:${WEB}/?local` });

  check('door opens', await until(`!document.getElementById('gate').hidden && !!document.querySelector('#gate-body input')`)); await shot('01-gate');
  await type('#gate-body input', '小香'); await click('进来看看');
  check('square shows two houses', await until(`document.querySelectorAll('.tabs button').length === 2`)); await sleep(1200); await shot('02-plaza');
  await click('我的家', `document.getElementById('top')`); check('my world starts empty', await until(`document.querySelector('.empty')?.textContent.includes('空地')`));
  await click('建第一个地方'); await sleep(400); await shot('03-new-place'); await click('建好它');
  check('new place opens in arranging mode', await until(`document.body.classList.contains('editing')`)); await sleep(1500); await shot('04-edit');
  let list = await items(); check('starting furniture saved', list.length === 7, list.length);

  if (part === 'things') {
  await click('家具'); await sleep(1500); await shot('05-furniture'); await js(`document.querySelector('[data-type=table]').click()`); await sleep(900);
  const table = (await items()).find((i) => i.type === 'table'); check('furniture added', !!table);
  await shot('06-selected');
  let p = await spot(table.id); await drag(p, [p[0] - 45, p[1] + 25]); await sleep(1000);
  let t2 = (await items()).find((i) => i.id === table.id); check('drag moves it and saves', t2.x !== table.x || t2.z !== table.z, `${table.x},${table.z} -> ${t2.x},${t2.z}`);
  await click('左转'); await click('大一点'); await sleep(1000); t2 = (await items()).find((i) => i.id === table.id); check('turn and grow save', Math.abs(t2.rot - Math.PI / 4) < 0.01 && t2.s > 1.1);
  await click('选好了');
  await click('家具'); await sleep(400); await js(`document.querySelector('[data-type=desklamp]').click()`); await sleep(900);
  const lamp = (await items()).find((i) => i.type === 'desklamp'); p = await spot(lamp.id); await drag(p, await spot(table.id)); await sleep(1000);
  let l2 = (await items()).find((i) => i.id === lamp.id); check('lamp stands on the table', l2.on === table.id && l2.y > 0.6, `on=${l2.on === table.id} y=${l2.y}`); await shot('07-lamp-on-table');
  await click('选好了');

  await click('拍一件东西'); await sleep(500); await files('#sheet input[type=file]', OUT + '/thing.jpg');
  check('photo becomes a model', await until(`!!document.querySelector('#sheet .mv canvas')`, 90000)); await sleep(1500); await shot('08-thing');
  await type('#sheet input[type=text]', '我的东西'); await type('#sheet textarea', '它的故事'); await click('放进去'); await sleep(1200);
  const thing = (await items()).find((i) => i.kind === 'thing'); check('thing saved with model and photo', !!thing?.model && thing.photos.length === 1); await click('选好了'); await sleep(300); await shot('09-room');
  await click('布置好了'); check('leaving arranging mode', await until(`!document.body.classList.contains('editing')`));
  await js('location.reload()'); await until('!!window.__app'); await sleep(2000); check('still there after reload', (await items()).length === 10, (await items()).length);
  p = await spot(thing.id); await tap(...p); check('tap opens its story', await until(`document.getElementById('sheet-body').textContent.includes('它的故事')`, 4000)); await sleep(800); await shot('10-story'); await js(`document.getElementById('sheet-x').click()`);

  // remove the table: the lamp must drop to the floor, and undo must bring the table back with the lamp on it
  await click('布置'); await sleep(300); p = await spot(table.id); await tap(p[0] - 24, p[1]); // beside the lamp
  if (await js(`document.querySelector('.bar-tip b')?.textContent === '圆桌'`)) {
    await click('拿走'); await sleep(900); list = await items(); check('removed; lamp now on the floor', !list.some((i) => i.id === table.id) && !list.find((i) => i.id === lamp.id).on);
    await js(`document.querySelector('.pn-toast button').click()`); await sleep(900); list = await items(); check('undo restores both', list.some((i) => i.id === table.id) && list.find((i) => i.id === lamp.id).on === table.id);
  } else check('select table by tapping', false, await js(`document.querySelector('.bar').textContent`));
  if (await js(`[...document.querySelectorAll('.bar button')].some(b => b.textContent === '选好了')`)) await click('选好了');
  await click('布置好了');
  }
  if (part === 'places') {
  await click('改这个地方'); await sleep(300); await js(`(() => { const r = document.querySelector('#sheet input[type=range]'); r.value = 3; r.dispatchEvent(new Event('input')); })()`); await click('保存'); await sleep(900);
  list = await items(); check('smaller room keeps everything inside', list.every((i) => i.on || Math.abs(i.x) <= 1.5)); await shot('11-smaller'); await click('布置好了'); await sleep(300);

  await click('+ 新地方'); await sleep(300); await files('#sheet input[type=file]', OUT + '/room.jpg');
  const got = await until(`!!document.querySelector('.guess')`, 120000); const found = await js(`[...document.querySelectorAll('.guess .chip')].map(c => c.textContent).join(' ')`); check('room photo is read', got && found.length > 0, found); await shot('12-room-photo');
  await type('#sheet input[type=text]', '照片里的客厅'); await click('建好它'); await until(`document.body.classList.contains('editing')`); await sleep(1800); await shot('13-room-built'); await click('布置好了');

  }
  if (part === 'ai') {
  await click('布置好了'); const old = list.map((i) => i.id);
  const plan = { w: 6, d: 5, h: 2.8, wall_color: '#aabbcc', floor_color: '#998877', items: [
    { type: 'table', x: 1, z: -1, facing: 'south', wall: 'none', y: 0, on: -1, color: '#b98a5e' },
    { type: 'laptop', x: 1, z: -1, facing: 'south', wall: 'none', y: 0, on: 0, color: '#c9cbcc' },
    { type: 'window', x: 0, z: -2.5, facing: 'south', wall: 'north', y: 1, on: -1, color: '#ffffff' }] };
  await js(`(() => { const real = window.fetch; window.fetch = async (u, o) => { if (String(u) !== '/api/read-room') return real(u, o); window.sentBody = JSON.parse(o.body); return new Response(${JSON.stringify(JSON.stringify({ plan }))}, { headers: { 'Content-Type': 'application/json' } }); }; })()`);
  await click('+ 新地方'); await sleep(300); check('says the photo goes to the AI', await js(`document.getElementById('sheet').textContent.includes('Anthropic')`));
  await files('#sheet input[type=file]', OUT + '/room.jpg');
  check('AI plan is shown', await until(`document.querySelector('.guess')?.textContent.includes('6 × 5')`)); check('photo and catalog were sent', await js(`sentBody.image.length > 1000 && sentBody.catalog.length > 5`)); await shot('17-ai-plan');
  await type('#sheet input[type=text]', 'AI 看的房间'); await click('建好它'); await until(`document.body.classList.contains('editing')`); await sleep(1500); await shot('18-ai-room');
  const made = (await items()).filter((i) => !old.includes(i.id)), tb = made.find((i) => i.type === 'table'), lp = made.find((i) => i.type === 'laptop'), win = made.find((i) => i.type === 'window');
  check('furniture stands where the AI said', made.length === 3 && Math.abs(tb.x - 1) < 0.01 && Math.abs(tb.z + 1) < 0.01, JSON.stringify(made.map((i) => [i.type, i.x, i.z]))); check('laptop on table, window on back wall', lp?.on === tb?.id && win?.wall === 0);
  }
  if (part === 'visit') {
  await click('布置好了');
  await click('广场', `document.getElementById('top')`); await until(`document.querySelectorAll('.tabs button').length === 2`); await click('示例邻居的家'); check('visit a neighbour', await until(`document.querySelector('.who h1')?.textContent === '示例邻居的家'`)); await sleep(1500);
  check('cannot arrange their place', await js(`![...document.querySelectorAll('#view button')].some(b => b.textContent === '布置')`)); await shot('14-visit');
  check('store refuses writing there', await js(`(async () => { const s = __app.store, w = (await s.worlds()).find(w => w.id !== s.me().world), d = await s.loadWorld(w.id); try { await s.saveItems([d.items[0]]); return false; } catch { return true; } })()`));
  await click('留言'); await sleep(300); await type('#sheet textarea', '来玩过啦'); await click('留下'); check('note left', await until(`document.querySelector('.notes')?.textContent.includes('来玩过啦')`)); await js(`document.getElementById('sheet-x').click()`);
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }); await click('我的家', `document.getElementById('top')`); await sleep(2500); await shot('15-desktop'); await click('布置'); await click('家具'); await sleep(800); await shot('16-desktop-edit');
  }
  check('no errors in the browser', !errors.filter((e) => !/^INFO:/.test(e)).length, errors.slice(0, 5).join('\n'));
} catch (e) { check('run finished', false, e.stack); if (errors.length) console.log(errors.join('\n')); }
finally { chrome.kill(); server.kill(); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
