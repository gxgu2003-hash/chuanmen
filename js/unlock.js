// Stories that come out slowly. A new visitor sees my life from university on; what happened before
// (posts dated before site.story.from) stays folded until something earns it.
//
// Two pieces, both plain registries so the open decisions (see PLAN.md) stay settings instead of code:
//   TRIGGERS    when a visitor has earned a story: coming back (visit), leaving me a story (story), chatting (chat, later)
//   STRATEGIES  which story to share then: random | match (by what the visitor wrote) | none | owner (I pick, later) | reply (later)
// Settings live in site.story: { from: 'YYYY-MM-DD', strategy, everyVisits }. Without `from`, nothing is folded.
//
// This is a way of telling, not a lock: the posts are still public in the database. Truly private things do not go online.
// What each visitor has unlocked is kept on their own device (content.js loadStories).
import { loadVisitor, loadStories, saveStories } from './content.js';
import { textOf, labelOf } from './post-model.js';

export function storyRule(site = {}) {
  const s = site.story || {};
  return { from: s.from || '', strategy: s.strategy || 'random', everyVisits: Math.max(1, +s.everyVisits || 2) };
}

// Before university (and not marked as always open)?
export function isEarly(post, site) {
  const { from } = storyRule(site);
  return !!(from && post.date && post.date < from && !post.alwaysOpen);
}

// → { open, locked }. I always see everything.
export function split(posts, site, { owner = false } = {}) {
  if (owner) return { open: posts, locked: [] };
  const got = new Set(loadStories().ids);
  const open = [], locked = [];
  for (const p of posts) (isEarly(p, site) && !got.has(p.id) ? locked : open).push(p);
  return { open, locked };
}

/* ---------- strategies: which story to share ---------- */
// Chinese has no spaces: compare pairs of characters (and English words).
function grams(s) {
  const t = String(s || '').toLowerCase();
  const out = new Set(t.match(/[a-z0-9]{3,}/g) || []);
  const han = t.replace(/[^\u4e00-\u9fff]/g, ' ').split(/\s+/);
  for (const w of han) for (let i = 0; i < w.length - 1; i++) out.add(w.slice(i, i + 2));
  return out;
}
function matchScore(text, post) {
  const want = grams(text);
  let n = 0;
  for (const g of grams(`${labelOf(post, 999)} ${textOf(post).text} ${(post.tags || []).join(' ')}`)) if (want.has(g)) n++;
  for (const tag of post.tags || []) if (String(text).includes(tag)) n += 3;
  return n;
}
const random = ({ locked }) => locked[Math.floor(Math.random() * locked.length)] || null;
export const STRATEGIES = {
  none: () => null,
  random,
  // the story closest to what the visitor told me; if nothing is close (or they wrote nothing), a random one
  match: (a) => {
    if (!a.text) return random(a);
    const best = a.locked.map((p) => [matchScore(a.text, p), p]).sort((x, y) => y[0] - x[0])[0];
    return best && best[0] >= 2 ? best[1] : random(a);
  },
  owner: () => null, // later: the visitor's story comes to my inbox, I choose what to share back
  reply: () => null, // later: I answer in my own words
};

/* ---------- triggers: has the visitor earned one now? ---------- */
export const TRIGGERS = {
  // every few return days (not on the first visit)
  visit: (v, rule, s) => v.visits >= 2 && (v.visits - 1) % rule.everyVisits === 0 && s.lastVisit !== v.visits,
  story: () => true, // they left me a note / a story of their own
  chat: () => true,  // (no chat yet: whoever builds it calls trigger('chat', { text }))
};

// Something happened. Returns the post that just opened for this visitor, or null.
export function trigger(type, { posts = [], site = {}, text = '' } = {}) {
  const rule = storyRule(site);
  if (!rule.from) return null;
  const v = loadVisitor(), s = loadStories();
  if (!(TRIGGERS[type] || (() => false))(v, rule, s)) return null;
  const got = new Set(s.ids);
  const locked = posts.filter((p) => isEarly(p, site) && !got.has(p.id));
  if (!locked.length) return null;
  const pick = (STRATEGIES[rule.strategy] || STRATEGIES.none)({ type, locked, text, visitor: v });
  if (!pick) return null;
  s.ids = [...got, pick.id];
  if (type === 'visit') s.lastVisit = v.visits;
  saveStories(s);
  return pick;
}
