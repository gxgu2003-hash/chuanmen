// What somebody changed in the trial version (trial.js) comes into their real house, once the trial is published: this file is only on the real site
// from then on. Asked before anything of the house is read. A row nobody touched since is simply written; where the real one was changed as well,
// they are asked, and the version they do not want is kept ('house:was4-…'), never thrown away.
import { KEPT, KEPT_KEYS, readKept, mark } from './trial.js';

const DERIVED = ['scenes', 'room-open', 'room:for-friends']; // made from the others: content.js writes them again
const MAY = { // what the database lets a person write (schema.sql)
  notes: { add: ['id', 'world', 'text', 'color', 'scene', 'pos', 'normal'], change: ['color', 'pos', 'normal', 'found', 'read', 'published'] },
  bookings: { add: ['id', 'world', 'slot', 'name', 'contact', 'topic'], change: ['status', 'answer', 'answered_at'] },
  feedback: { add: ['kind', 'text', 'page'], change: ['status', 'answer', 'answered_at'] }, wants: { add: ['what'], change: [] }, members: { add: [], change: ['name'] },
};
const MINE = ['site', 'posts', 'ideas', 'things', 'availability'];
const only = (row, list) => Object.fromEntries(list.filter((k) => row[k] !== undefined).map((k) => [k, row[k]]));
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

async function write(sb, world, { table, key, row }, now) {
  const at = (q) => { const v = key.split('|'); KEPT_KEYS[table].forEach((k, i) => { q = q.eq(k, v[i]); }); return q; };
  if (row === null) { if (now) ok(await at(sb.from(table).delete())); return; }
  if (MINE.includes(table)) { if (row.world === world) ok(await sb.from(table).upsert({ ...row, ...(table === 'availability' ? {} : { updated_at: new Date().toISOString() }) }, { onConflict: KEPT_KEYS[table].join(',') })); return; }
  const may = MAY[table]; if (!may) return;
  if (now) { const patch = only(row, may.change); if (Object.keys(patch).length) ok(await at(sb.from(table).update(patch))); } else if (may.add.length) {
    ok(await sb.from(table).insert(only(row, may.add))); const patch = only(row, may.change);
    if (table === 'notes' && row.world === world && (row.found || row.read || row.published)) ok(await at(sb.from(table).update(patch)));
  }
}
// → { done: how many came over, doubt: [{ table, key, row, now }] what was changed on both sides, use(d, trial) }
export async function carry(sb, world) {
  const rows = await readKept(sb, world), doubt = []; let done = 0;
  const drop = async (id) => ok(await sb.from('site').delete().eq('world', world).eq('id', id));
  const keep = async (d, row) => ok(await sb.from('site').upsert({ id: `house:was4-${Date.now().toString(36)}-${d.table}-${d.key}`, world, data: { table: d.table, key: d.key, row }, updated_at: new Date().toISOString() }, { onConflict: 'world,id' }));
  for (const { id, data: d } of rows) {
    try {
      if (!KEPT_KEYS[d?.table] || ['counters', 'worlds'].includes(d.table) || (d.table === 'site' && DERIVED.includes(d.row?.id ?? d.key.split('|')[1]))) { await drop(id); continue; }
      let q = sb.from(d.table).select('*'); const v = d.key.split('|'); KEPT_KEYS[d.table].forEach((k, i) => { q = q.eq(k, v[i]); });
      const now = ok(await q.maybeSingle());
      const same = d.row !== null && now && mark({ ...now, created_at: 0 }) === mark({ ...d.row, created_at: 0 });
      if (!same && mark(now) !== d.base && d.table !== 'availability') { doubt.push({ ...d, id, now }); continue; }
      if (!same) { await write(sb, world, d, now); done++; }
      await drop(id);
    } catch (e) { console.warn('from the trial', id, e); } // it waits for the next time
  }
  return { done, doubt, async use(d, trial) { await keep(d, trial ? d.now : d.row); if (trial) await write(sb, world, d, d.now); await drop(d.id); } };
}
