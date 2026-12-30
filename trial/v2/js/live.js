// Who is in this place right now, and what they say to each other. Nothing of it is kept anywhere: it goes through a live channel of
// Supabase (presence and broadcast) from browser to browser, one channel per place. No 3D here: people.js draws the little people.
// A place that is private has no channel: nobody else can be in it.
import * as content from './content.js';

export const MAX_SAY = 200;
const num = (v) => (Number.isFinite(v) && Math.abs(v) < 200 ? Math.round(v * 100) / 100 : null);
const point = (p) => (Array.isArray(p) && num(p[0]) != null && num(p[1]) != null ? [num(p[0]), num(p[1])] : null);

// place: id of the scene · shut: private · cap: how many guests get a little person · look: how I look
// on: { people(list, first), said({ key, name, text, mine }), moved(key, { at, r, path }), wave(key) }
// list: [{ key, name, owner, look, me, inside }] in the order they came; first: they were here before me; inside: with a little person, otherwise only looking.
export function goLive({ place, shut, cap, look, on }) {
  const line = content.live(), key = Math.random().toString(36).slice(2, 12), mine = content.isOwner(), member = content.isMember() && !!line?.me;
  const me = { key, name: line ? line.me?.name || '' : content.ownerName(), owner: mine, look, me: true, inside: member || !line, t: 0 };
  let room = null, open = false, last = '', times = [], where = null;
  const self = () => [me];
  let list = self();
  on.people(list);
  if (!line || shut) return { me, list: () => list, canSpeak: () => false, move() {}, say() {}, wave() {}, look(l) { me.look = l; on.people(list); }, stop() {} };

  room = line.channel(`place:${content.worldId()}:${place}`, { config: { presence: { key }, broadcast: { self: false, ack: false } } });
  const send = (event, payload) => { if (open && list.length > 1) room.send({ type: 'broadcast', event, payload: { ...payload, k: key } }).catch?.(() => {}); };
  const known = (k) => list.find((p) => p.key === k);
  function count(first) {
    const all = Object.entries(room.presenceState()).filter(([k]) => k !== key).map(([k, m]) => ({ k, m: m[0] || {} })).map(({ k, m }) => {
      const id = String(m.u || ''), name = (line.nameOf(id) || String(m.n || '')).slice(0, 24);
      return { key: k, name, owner: !!m.o && id === line.owner, member: !!id, look: m.l, t: +m.t || 0, me: false };
    });
    if (!me.t) me.t = Math.max(Date.now(), ...all.map((p) => p.t + 1)); // after everybody who is here already, whatever their clocks say
    const everybody = [...all, { ...me, member }].sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : 1)).slice(0, 80);
    let guests = 0;
    for (const p of everybody) p.inside = p.owner || (p.member && guests++ < cap);
    me.inside = everybody.find((p) => p.key === key)?.inside ?? false;
    list = everybody.map((p) => (p.key === key ? me : p));
    const now = JSON.stringify(list.map((p) => [p.key, p.name, p.inside, p.look]));
    if (now !== last) { last = now; on.people(list, first); }
  }
  const track = () => room.track({ n: me.name, u: line.me?.id || '', o: mine, l: me.look, t: me.t });
  room.on('presence', { event: 'sync' }, () => { const first = !me.t; count(first); if (first) track(); })
    .on('presence', { event: 'join' }, ({ key: k }) => { if (k !== key && where) setTimeout(() => send('move', where), 200 + Math.random() * 500); }) // the newcomer has to know where I am
    .on('broadcast', { event: 'move' }, ({ payload: p }) => {
      const at = point(p?.at), who = known(p?.k);
      if (at && who?.inside && !who.me) on.moved(who.key, { at, r: num(p.r) ?? 0, path: Array.isArray(p.path) ? p.path.slice(0, 40).map(point).filter(Boolean) : [] });
    })
    .on('broadcast', { event: 'wave' }, ({ payload: p }) => { const who = known(p?.k); if (who?.inside) on.wave(who.key); })
    .on('broadcast', { event: 'say' }, ({ payload: p }) => {
      const who = known(p?.k), text = String(p?.text || '').trim().slice(0, MAX_SAY);
      if (who?.member && text) on.said({ key: who.key, name: who.name, text });
    })
    .subscribe((state) => { open = state === 'SUBSCRIBED'; if (open && me.t) track(); });
  addEventListener('pagehide', () => line.leave(room));

  return {
    me, list: () => list, canSpeak: () => member && list.length > 1,
    move(m) { where = { at: m.path?.length ? m.path.at(-1) : m.at, r: m.r }; send('move', m); }, // whoever comes later finds me where I am going
    wave: () => send('wave', {}),
    // At most five in ten seconds. false: not sent.
    say(text) {
      text = text.trim().slice(0, MAX_SAY);
      const now = Date.now(); times = times.filter((t) => now - t < 10000);
      if (!text || !member || times.length >= 5) return false;
      times.push(now); send('say', { text }); on.said({ key, name: me.name, text, mine: true });
      return true;
    },
    look(l) { me.look = l; last = ''; if (me.t) { track(); count(); } else on.people(list); },
    stop: () => line.leave(room),
  };
}
