// 开麦 in the plaza: whoever opens their microphone is heard by those near them who chose to listen. The sound goes straight from browser to browser
// (WebRTC), one connection for each speaker and listener; only the arranging goes through the live channels (live.js: voice). Nothing is recorded or kept.
// There is no relay: between some networks it does not work, and then we say so. What the two see of each other is their network address, so both agree first.
import { h, toast } from './dom.js';
import { T } from './i18n.js';
import { modal } from './login.js';

const NEAR = 10, FAR = 13, EARS = 14, OK = 'cm-voice'; // metres; how many can hear one person
const SERVERS = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] };
const sdp = (s) => (typeof s === 'string' && s.length < 20000 ? s : null);
// All ways to reach me are found first, then one message is enough.
const found = (pc) => new Promise((done) => { if (pc.iceGatheringState === 'complete') return done(); const t = setTimeout(done, 2000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } }); });

// send(payload): on my own channel · people(): [{ key, name, me, pos }] · hush(key): is this one not to be heard here? · draw({ on, talkers, listen }): the state changed
export function createVoice({ send, people, hush = () => false, draw }) {
  const talkers = new Map(), ears = new Map(); let mic = null, listen = false, known = new Set(), busy = false;
  const who = (key) => people().find((p) => p.key === key), names = () => [...talkers.keys()].filter((k) => near(k)).map((k) => who(k)?.name || T('一位成员'));
  const far = (key) => { const a = people().find((p) => p.me)?.pos, b = who(key)?.pos; return a && b ? Math.hypot(a.x - b.x, a.z - b.z) : 99; }, near = (key) => far(key) < (talkers.get(key)?.pc ? FAR : NEAR) && !hush(key);
  const paint = () => draw({ on: !!mic, talkers: names(), listen });
  const hang = (t) => { t.pc?.close(); t.pc = null; if (t.audio) { t.audio.srcObject = null; t.audio = null; } };
  async function agree() { // once on every device
    if (localStorage.getItem(OK)) return true;
    return new Promise((done) => {
      let yes = false; const box = modal(h('h3', {}, '用声音聊天'), h('p', { class: 'lg-msg' }, '声音直接在你们的设备之间传，不录音，也不保存。只有离你近、也点了「听」的成员听得到。'), h('p', { class: 'gate-small' }, '因为是直接连接，对方的设备能看到你的网络地址（IP）。介意的话就用打字。'),
        h('div', { class: 'gate-form' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => { yes = true; localStorage.setItem(OK, '1'); box.remove(); } }, '知道了，开始'), h('button', { type: 'button', class: 'pn-btn', onclick: () => box.remove() }, '还是打字')));
      new MutationObserver((_, o) => { if (!box.isConnected) { o.disconnect(); done(yes); } }).observe(document.body, { childList: true });
    });
  }
  async function speak() {
    if (mic) return quiet(); if (busy) return; busy = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) return void toast('这个浏览器不能开麦，换一个试试', 4000);
      if (!(await agree())) return;
      try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { console.warn('mic', e); return void toast(e.name === 'NotAllowedError' ? '没有麦克风权限。在浏览器的网站设置里允许麦克风，再点一次' : '没找到麦克风', 5000); }
      mic.getAudioTracks()[0].addEventListener('ended', quiet); listen = true; send({ on: true }); toast('麦开着，附近的人能听到你。再点一次关掉', 4000);
    } finally { busy = false; paint(); step(); }
  }
  function quiet() { if (!mic) return; mic.getTracks().forEach((t) => t.stop()); mic = null; for (const e of ears.values()) e.close(); ears.clear(); send({ on: false }); paint(); }
  async function hear() { if (listen) { listen = false; for (const [k, t] of talkers) { if (t.pc) send({ to: k, bye: true }); hang(t); } return paint(); } if (!(await agree())) return; listen = true; paint(); step(); }

  async function offerTo(key) { // somebody wants to hear me
    if (!mic || (ears.size >= EARS && !ears.has(key))) return; ears.get(key)?.close();
    const pc = new RTCPeerConnection(SERVERS); ears.set(key, pc); for (const t of mic.getTracks()) pc.addTrack(t, mic);
    pc.addEventListener('connectionstatechange', () => { if (['failed', 'closed'].includes(pc.connectionState) && ears.get(key) === pc) ears.delete(key); });
    await pc.setLocalDescription(await pc.createOffer()); await found(pc); if (ears.get(key) === pc) send({ to: key, offer: pc.localDescription.sdp });
  }
  async function answerTo(key, offer) { // the one I asked to hear
    const t = talkers.get(key); if (!t?.asked || !listen) return; hang(t); const pc = (t.pc = new RTCPeerConnection(SERVERS)); t.asked = 0;
    pc.addEventListener('track', (e) => { if (t.pc !== pc) return; t.audio = new Audio(); t.audio.autoplay = true; t.audio.srcObject = e.streams[0] || new MediaStream([e.track]); t.audio.play().catch((x) => { console.warn('audio', x); listen = false; hang(t); paint(); }); step(); });
    pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'connected') t.fails = 0; if (pc.connectionState !== 'failed' || t.pc !== pc) return; hang(t); t.wait = Date.now() + 15000; t.fails = (t.fails || 0) + 1; if (t.fails === 2) toast(T`听不到 ${who(key)?.name || ''}，你们的网络之间连不通`, 5000); });
    await pc.setRemoteDescription({ type: 'offer', sdp: offer }); await pc.setLocalDescription(await pc.createAnswer()); await found(pc); if (t.pc === pc) send({ to: key, answer: pc.localDescription.sdp });
  }
  function got(key, p, me) { // from the channel; whoever sent it is certain (live.js)
    if (typeof p?.on === 'boolean') { if (p.on && !talkers.has(key)) talkers.set(key, {}); else if (!p.on && talkers.has(key)) { hang(talkers.get(key)); talkers.delete(key); } paint(); return step(); }
    if (p?.to !== me) return; const bad = (e) => console.warn('voice', e);
    if (p.want) offerTo(key).catch(bad); else if (sdp(p.offer)) answerTo(key, p.offer).catch(bad); else if (sdp(p.answer)) ears.get(key)?.setRemoteDescription({ type: 'answer', sdp: p.answer }).catch(bad); else if (p.bye) { ears.get(key)?.close(); ears.delete(key); }
  }
  let said = '';
  function step() {
    const here = new Set(people().map((p) => p.key)), now = Date.now();
    for (const [k, t] of talkers) {
      if (!here.has(k)) { hang(t); talkers.delete(k); continue; }
      const on = near(k); if (t.pc && (!on || !listen)) { send({ to: k, bye: true }); hang(t); }
      if (on && listen && !t.pc && now > (t.wait || 0)) { t.asked = now; t.wait = now + 9000; send({ to: k, want: true }); }
      if (t.audio) t.audio.volume = Math.max(0.08, Math.min(1, 1.15 - far(k) / FAR));
    }
    for (const [k, pc] of ears) if (!here.has(k)) { pc.close(); ears.delete(k); }
    if (mic && [...here].some((k) => !known.has(k))) for (const ms of [1200, 4000, 8000]) setTimeout(() => mic && send({ on: true }), ms); // whoever comes later learns of it
    known = here; const as = names().join(); if (as !== said) { said = as; paint(); }
  }
  setInterval(step, 700); addEventListener('pagehide', () => { quiet(); for (const t of talkers.values()) hang(t); });
  return { speak, hear, got, quiet, get state() { return { on: !!mic, listen, talkers: [...talkers].map(([k, t]) => ({ k, state: t.pc?.connectionState || '', audio: !!t.audio, volume: t.audio?.volume })), ears: [...ears.values()].map((p) => p.connectionState) }; } };
}
