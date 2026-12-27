// Where the shared data lives. Leave url empty to run without a database (everything stays in this browser).
// Project URL + publishable key (Supabase → Project Settings → API Keys). The publishable key is meant to be public:
// who may read or write what is decided by supabase/schema.sql. Never put a secret / service_role key here.
export const SUPABASE = {
  url: 'https://tokfganfdsqhawnquvuf.supabase.co',
  anonKey: 'sb_publishable_XVFtFKt6tRLX-NjRU74JHA_08QRQwg-',
};

// The personal site this one grew out of. Its public content can be copied into the admin's house once (发布台 → 发布).
export const PERSONAL_SITE = { url: 'https://swpopljvfliedgsfefya.supabase.co', anonKey: 'sb_publishable_Zp2Z09q8s1CSIfg8OThLqQ_nMuIEwgt' };

// Readers see what friends wrote in the other language translated (i18n.js). The browser does it by itself where it can (Chrome on a
// computer). true: every reader gets a switch, off at first, for AI translation by our server function (read-room, step 'translate'),
// paid with the admin's Anthropic key. false: no switch, nobody can use it.
export const AI_TRANSLATE = true;
