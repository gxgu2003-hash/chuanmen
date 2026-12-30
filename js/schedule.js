// Where the little person of a house is and what they do, by the owner's own clock (not the visitor's).
// The owner can change it (days-card.js): days = { week: [{ at: '08:00', act, text }], weekend: [...], now: { act, text, until } | null }.
// Each line holds until the next one; before the first line of a day the last one still holds. now: said by hand, until a moment (ms) or
// until taken back (null). Nobody but the owner gets the list: visitors are told only what holds now (supabase/schema.sql: day_now).
export const ACTIVITIES = {
  desk:    { scene: 'home',   spot: 'desk' },
  kitchen: { scene: 'home',   spot: 'kitchen' },
  guitar:  { scene: 'home',   spot: 'guitar' },
  sleep:   { scene: 'home',   spot: 'bed' },
  garden:  { scene: 'home',   spot: 'garden' },
  studio:  { scene: 'studio', spot: 'studio' },
  office:  { scene: 'office', spot: 'office' },
  out:     { scene: 'home',   spot: null },
};
const day = (list) => list.map(([at, act]) => ({ at, act, text: '' }));
export const USUAL = {
  week: day([['07:00', 'kitchen'], ['08:00', 'office'], ['18:00', 'kitchen'], ['19:00', 'desk'], ['20:30', 'guitar'], ['21:15', 'desk'], ['22:00', 'sleep']]),
  weekend: day([['07:00', 'desk'], ['10:00', 'studio'], ['16:00', 'garden'], ['18:00', 'kitchen'], ['19:00', 'desk'], ['20:30', 'guitar'], ['21:15', 'desk'], ['22:00', 'sleep']]),
};
export const MAX_LINES = 16, MAX_TEXT = 24;

const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const words = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
const cleanList = (list, usual) => {
  const met = new Set(), out = (Array.isArray(list) ? list : []).filter((x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x?.at) && Object.hasOwn(ACTIVITIES, x.act) && !met.has(x.at) && met.add(x.at))
    .slice(0, MAX_LINES).map((x) => ({ at: x.at, act: x.act, text: words(x.text) })).sort((a, b) => (a.at < b.at ? -1 : 1));
  return out.length ? out : usual;
};
export function cleanDays(d) {
  const n = d?.now, now = n && Object.hasOwn(ACTIVITIES, n.act) ? { act: n.act, text: words(n.text), until: Number.isFinite(n.until) ? n.until : null } : null;
  return { week: cleanList(d?.week, USUAL.week), weekend: cleanList(d?.weekend, USUAL.weekend), now, own: !!(d?.week || d?.weekend) };
}

// Returns { minutes, weekday(0-6), hour } in the given IANA timezone.
export function localNow(tz, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hour12: false, hour: '2-digit', minute: '2-digit', weekday: 'short',
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const h = Number(get('hour')) % 24, m = Number(get('minute'));
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { minutes: h * 60 + m, weekday: wd, hour: h + m / 60 };
}

export const act = (id, text = '', own = false) => ({ id, text, own, ...ACTIVITIES[id] });
// own: the owner said so themselves, so it is not put aside when the house has no such place
export function activityAt(days, minutes, weekday, now = 0) {
  if (now && days.now && (days.now.until == null || days.now.until > now)) return act(days.now.act, days.now.text, true);
  const list = weekday === 0 || weekday === 6 ? days.weekend : days.week;
  const x = list.findLast((l) => toMin(l.at) <= minutes) || list.at(-1);
  return act(x.act, x.text, days.own);
}
