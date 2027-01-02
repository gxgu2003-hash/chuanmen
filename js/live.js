// Who is in this place right now, and what they say to each other. Nothing of it is kept anywhere: it goes through live channels of
// Supabase from browser to browser: one per place that says who is here (presence), and one per person that only they can send on (broadcast).
// So who somebody is comes from the channel, never from what a message claims; a person is shown once their own channel has confirmed them.
// The rules are in supabase/schema.sql (live_open, live_mine). No 3D here: people.js draws the little people.
// A place that is private has no channel: nobody else can be in it.
import { isUse } from './use.js';
import * as content from './content.js';

export const MAX_SAY = 200, MAX_PHOTO = 90000;
const isPhoto = (s) => typeof s === 'string' && s.length <= MAX_PHOTO && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);
const num = (v) => (Number.isFinite(v) && Math.abs(v) < 200 ? Math.round(v * 100) / 100 : null);
const point = (p) => (Array.isArray(p) && num(p[0]) != null && num(p[1]) != null ? [num(p[0]), num(p[1]), ...(num(p[2]) != null ? [num(p[2])] : [])] : null); // [x, z] or [x, z, how high]
const roomIn = (v) => (typeof v === 'string' && /^(-|[a-z0-9]{4,16})$/.test(v) ? v : null);
const rested = (s) => (point(s?.at) && (['sit', 'sleep'].includes(s.pose) || isUse(s.pose)) ? { at: point(s.at), r: num(s.r) ?? 0, pose: s.pose } : null); // on a chair, in a bed (seats.js), or busy with something (use.js)

// common: not in a house but in a place of all members, the plaza ('plaza'); nobody is the owner there · hide(id): people I do not want to see (blocked)
// place: id of the scene · shut: private · cap: how many guests get a little person · look: how I look
// on: { people(list), said({ key, name, text, mine }), voice(key, payload): opening a microphone, asked and answered (voice.js), moved(key, { at, r, path, rest, room }), wave(key) } · room: which room of the scene they are in (main.js: peopleHere), '-': one they keep to themselves
// hold(key, { thing, act }): what they have in their hands and what these do (hands.js) · gift(key, u): they gave u a present · stall(key, stall or null): the stall they sit at (stalls.js) · order(key, u, text): they want something from u's stall · pass(key, u, thing): they hand it to u · pets(key, p): their pets (plaza-pets.js)
// list: [{ key, name, owner, look, me, inside, t }] in the order they came (t); inside: with a little person, otherwise only looking.
export function goLive({ place, shut, cap, look, common = '', hide = () => false, on }) {
  const line = content.live(), key = Math.random().toString(36).slice(2, 12), mine = !common && content.isOwner(), member = content.isMember() && !!line?.me;
  const me = { key, name: line ? line.me?.name || '' : content.ownerName(), owner: mine, look, me: true, inside: member || !line, t: 0 };
  let room = null, open = false, last = '', times = [], where = null;
  const self = () => [me];
  let list = self();
  on.people(list);
  if (!line || shut) return { me, list: () => list, canSpeak: () => false, move() {}, say() {}, voice() {}, hold() {}, gift() {}, stall() {}, order() {}, pass() {}, pets() {}, wave() {}, look(l) { me.look = l; on.people(list); }, stop() {} };

  const scene = `${common || content.worldId()}:${place}`, id = line.me?.id || '', voices = new Map(), proved = new Map(), seen = new Map(), placed = new Set(), asked = new Set();
  let here = [], talking = false;
  room = line.channel('place:' + scene, { config: { private: true, presence: { key } } });
  const send = (event, payload) => { if (talking && here.length) voices.get(id).send({ type: 'broadcast', event, payload: { ...payload, k: key } }).catch?.(() => {}); };
  const known = (k) => list.find((p) => p.key === k);
  // Whoever just came has to join my channel first, so I say more than once that I am here and where.
  let calls = [], held = null, stall = null, pets = null;
  const announce = () => { calls.forEach(clearTimeout); calls = [200, 900, 2500, 6000].map((ms) => setTimeout(() => send('here', where || {}), ms + Math.random() * 200)); for (const [what, now] of [['hold', () => held], ['stall', () => stall], ['pets', () => pets]]) if (now()) calls.push(...[1500, 7000].map((ms) => setTimeout(() => now() && send(what, now()), ms + Math.random() * 400))); };
  function count() {
    const now = Date.now();
    here = Object.entries(room.presenceState()).filter(([k]) => k !== key).map(([k, all]) => ({ k, m: all.find((x) => x.u && x.u === proved.get(k)) || all[0] || {} })).filter(({ m }) => !hide(String(m.u || ''))).slice(0, 80);
    if (!me.t) me.t = Math.max(now, ...here.map(({ m }) => (+m.t || 0) + 1)); // after everybody who is here already, whatever their clocks say
    const all = here.map(({ k, m }) => {
      const u = String(m.u || ''), theirs = proved.get(k) === u, sure = !u || (theirs && !!line.nameOf(u)); // confirmed, and I know their name
      if (u) voice(u);
      if (!seen.has(k)) { seen.set(k, now); if (!sure) setTimeout(() => room && count(), 10100); }
      if (theirs && !sure && !asked.has(u)) { asked.add(u); line.askName(u).then(() => room && count()); }
      return { key: k, u, sure, name: line.nameOf(u).slice(0, 24), owner: !common && !!m.o && u === line.owner, member: !!u, look: m.l, t: +m.t || 0, me: false };
    }).filter((p) => p.sure || now - seen.get(p.key) < 10000); // not confirmed yet: keeps its place among the guests for a moment
    let guests = 0;
    const everybody = [...all, { ...me, member, sure: true }].sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : 1));
    for (const p of everybody) p.inside = p.owner || (p.member && guests++ < cap);
    me.inside = everybody.find((p) => p.key === key).inside;
    list = everybody.filter((p) => p.sure).map((p) => (p.key === key ? me : p));
    const as = JSON.stringify(list.map((p) => [p.key, p.name, p.inside, p.look]));
    if (as !== last) { last = as; on.people(list); }
  }
  const uid = (v) => /^[0-9a-f-]{36}$/.test(v);
  const lately = new Map(), often = (k, most = 12) => { const now = Date.now(), l = (lately.get(k) || []).filter((t) => now - t < 10000); l.push(now); lately.set(k, l); return l.length <= most; }; // nobody can keep the others' computers busy
  // The channel of one person. Mine is among them: I speak on it, and hear my other windows.
  function voice(u) {
    if (voices.has(u) || voices.size > 60 || !/^[0-9a-f-]{36}$/.test(u)) return;
    const c = line.channel(`by:${scene}:${u}`, { config: { private: true, broadcast: { self: false, ack: false } } }); voices.set(u, c);
    // who: the one of this channel's owner's windows that spoke. null: it is not theirs, or not here
    const who = (p) => {
      const k = p?.k; if (typeof k !== 'string' || !here.some((x) => x.k === k)) return null;
      if (!proved.has(k)) { proved.set(k, u); count(); }
      return proved.get(k) === u ? known(k) || null : null;
    };
    c.on('broadcast', { event: 'here' }, ({ payload: p }) => { const w = who(p), at = point(p?.at); if (w?.inside && !placed.has(w.key) && (at || p?.room === '-')) { placed.add(w.key); on.moved(w.key, { at, r: num(p.r) ?? 0, path: [], rest: rested(p.rest), room: roomIn(p.room) }); } })
      .on('broadcast', { event: 'move' }, ({ payload: p }) => {
        const w = who(p), at = point(p?.at);
        if ((at || p?.room === '-') && w?.inside) { placed.add(w.key); on.moved(w.key, { at, room: roomIn(p.room), r: num(p.r) ?? 0, path: Array.isArray(p.path) ? p.path.slice(0, 40).map(point).filter(Boolean) : [], rest: rested(p.rest) }); }
      })
      .on('broadcast', { event: 'wave' }, ({ payload: p }) => { const w = who(p); if (w?.inside) on.wave(w.key); })
      .on('broadcast', { event: 'voice' }, ({ payload: p }) => { const w = who(p); if (w?.member && w.inside) on.voice?.(w.key, p); })
      .on('broadcast', { event: 'hold' }, ({ payload: p }) => { const w = who(p); if (w?.member && w.inside && often(w.key)) on.hold?.(w.key, { thing: p.thing || null, act: typeof p.act === 'string' ? p.act : null }); })
      .on('broadcast', { event: 'gift' }, ({ payload: p }) => { const w = who(p); if (w?.member && uid(p?.to) && often(w.key)) on.gift?.(w.key, p.to); })
      .on('broadcast', { event: 'stall' }, ({ payload: p }) => { const w = who(p); if (w?.member && w.inside && often(w.key)) on.stall?.(w.key, p.model || p.ny ? p : null); })
      .on('broadcast', { event: 'order' }, ({ payload: p }) => { const w = who(p), text = String(p?.text || '').replace(/\s+/g, ' ').trim().slice(0, 100); if (w?.member && w.inside && text && uid(p.to) && often(w.key)) on.order?.(w.key, p.to, text); })
      .on('broadcast', { event: 'pets' }, ({ payload: p }) => { const w = who(p); if (w?.member && w.inside && often(w.key + ' pets', 30)) on.pets?.(w.key, p); })
      .on('broadcast', { event: 'pass' }, ({ payload: p }) => { const w = who(p); if (w?.member && w.inside && uid(p?.to) && often(w.key)) on.pass?.(w.key, p.to, p.thing); })
      .on('broadcast', { event: 'say' }, ({ payload: p }) => {
        const w = who(p), text = String(p?.text || '').trim().slice(0, MAX_SAY);
        const photo = isPhoto(p?.photo) && often(w?.key + ' photo', 3) ? p.photo : ''; if (w?.member && (text || photo)) on.said({ key: w.key, name: w.name, text, photo });
      })
      .subscribe((state) => { if (u === id) { talking = state === 'SUBSCRIBED'; if (talking) announce(); } });
  }
  const track = () => room.track({ u: id, o: mine, l: me.look, t: me.t });
  room.on('presence', { event: 'sync' }, () => { const first = !me.t; count(); if (first) track(); })
    .on('presence', { event: 'join' }, ({ key: k }) => { if (k !== key) announce(); })
    .on('presence', { event: 'leave' }, ({ key: k }) => { if (!room?.presenceState()[k]) for (const m of [proved, seen, placed]) m.delete(k); })
    .subscribe((state) => { open = state === 'SUBSCRIBED'; if (open && me.t) track(); });
  if (member) voice(id);
  const stop = () => { if (!room) return; calls.forEach(clearTimeout); for (const c of [room, ...voices.values()]) line.leave(c); room = null; };
  addEventListener('pagehide', stop);

  return {
    me, list: () => list, canSpeak: () => member && list.length > 1,
    move(m) { where = { at: m.path?.length ? m.path.at(-1) : m.at, r: m.r, ...(m.room ? { room: m.room } : {}), ...(m.rest ? { rest: m.rest } : {}) }; send('move', m); }, // whoever comes later finds me where I am going
    wave: () => send('wave', {}),
    voice: (p) => { if (member) send('voice', p); },
    hold(p) { const was = !!held; held = p.thing || p.act ? (JSON.stringify(p).length < 60000 ? p : { thing: null, act: p.act }) : null; if (member && (was || held)) send('hold', held || {}); },
    stall(p) { const was = !!stall; stall = p && JSON.stringify(p).length < 90000 ? p : null; if (member && (was || stall)) send('stall', stall || {}); return !p || !!stall; },
    order: (to, text) => { if (member) send('order', { to, text }); },
    pass: (to, thing) => { if (member && JSON.stringify(thing).length < 90000) { send('pass', { to, thing }); return true; } return false; },
    pets(p) { if (p.t === 'out') pets = p.list.length ? p : null; if (member) send('pets', p); }, // who is out is said again to whoever comes later
    gift: (to) => { if (member) send('gift', { to }); },
    // At most five in ten seconds. false: not sent.
    say(text, photo = '') { // photo: a small JPEG as text (here.js)
      text = text.trim().slice(0, MAX_SAY);
      const now = Date.now(); times = times.filter((t) => now - t < 10000);
      if (!(text || photo) || !member || times.length >= 5) return false;
      times.push(now); send('say', { text, ...(photo ? { photo } : {}) }); on.said({ key, name: me.name, text, photo, mine: true });
      return true;
    },
    again() { if (me.t) { last = ''; count(); } }, // somebody was blocked, or no longer
    look(l) { me.look = l; last = ''; if (me.t) { track(); count(); } else on.people(list); },
    stop,
  };
}
