// All data goes through here. Same functions in both modes:
//   store-local.js  trial: this browser only (IndexedDB), pretend accounts
//   store-cloud.js  Supabase: real accounts, everyone sees each other
// Shapes:
//   me     { id, name, admin, world }
//   world  { id, owner, ownerName, name, intro, roof }
//   place  { id, world, name, type, w, d, h, wall, floor, order }                       metres
//   item   { id, world, place, kind: 'furn' | 'thing', type?, color?, model?, size?,
//            x, y, z, rot, s, on?, wall?, name?, text?, photos?: [photo path], link? }
//          on   = id of the furniture it stands on; then x y z rot are relative to that furniture
//          wall = 0 north, 1 east, 2 south, 3 west, for things that hang
// hasRoomAI = there is a server to ask; if false, photos must stay in the browser
// readRoomAI({ image, catalog }) → { plan } or { error }   (room photo → AI room plan, see room-ai.js)
import { SUPABASE } from './config.js';

export const isCloud = !!SUPABASE.url && !new URLSearchParams(location.search).has('local');
const impl = await import(isCloud ? './store-cloud.js' : './store-local.js');
export const {
  init, me, signIn, signUp, join, signOut, accounts,
  worlds, saveWorld, loadWorld, savePlace, deletePlace, saveItems, deleteItem,
  notes, addNote, deleteNote, uploadPhoto, photoUrl, invite, newInvite, hasRoomAI, readRoomAI,
} = impl;
export const newId = () => crypto.randomUUID();
