// The little person as an AI makes them, from photos or words (from-photos.js, own-ai.js, supabase/functions/read-room: PERSON).
// The body stays the one that can walk, sit and wave (avatar.js). The AI chooses skin, hair and clothes from what there is, and builds what is special out of simple
// shapes: hair of its own, a hat, a beard, ears, a bag. look.parts = [{ of, shape, size, at, turn, color, finish }], measured on the whole person: standing, feet at y = 0.
// Somebody else wrote it: cleanPersonParts lets through only what can be drawn. No content.js here. bun test/person.js
import * as THREE from 'three';
import { mat } from './kit.js';

export const MAX_PERSON = 48;
export const OF = ['head', 'body', 'arms', 'legs'], SHAPE = ['box', 'cylinder', 'cone', 'ball'], FINISH = { matte: { roughness: 0.82 }, shiny: { roughness: 0.3 }, metal: { roughness: 0.35, metalness: 0.7 }, glass: { roughness: 0.12, transparent: true, opacity: 0.35 }, glow: { roughness: 0.6 } };
const r3 = (v) => Math.round(v * 1000) / 1000, three = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), hex = (c) => /^#[0-9a-f]{6}$/i.test(c);
export function cleanPersonParts(list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX_PERSON).flatMap((p) => {
    if (!p || !OF.includes(p.of) || !SHAPE.includes(p.shape) || !three(p.size) || !three(p.at)) return [];
    const [x, y, z] = p.at; if (Math.abs(x) > 0.8 || y < -0.02 || y > 1.9 || Math.abs(z) > 0.8) return []; // not on the person
    const turn = three(p.turn) ? p.turn.map((v) => r3(Math.max(-360, Math.min(360, v)))) : [0, 0, 0];
    return [{ of: p.of, shape: p.shape, size: p.size.map((v) => r3(Math.max(0.004, Math.min(1, Math.abs(v))))), at: p.at.map(r3), ...(turn.some(Boolean) ? { turn } : {}), color: hex(p.color) ? p.color.toLowerCase() : '#b9b2a6', ...(p.finish !== 'matte' && Object.hasOwn(FINISH, p.finish) ? { finish: p.finish } : {}) }];
  });
}
// Where every limb begins when the person stands (avatar.js): arms and legs have two, the side of the shape says which.
const FROM = { head: [0, 0.95, 0], body: [0, 0.42, 0], arms: [0.17, 0.72, 0], legs: [0.07, 0.42, 0] };
const GEO = { box: () => new THREE.BoxGeometry(1, 1, 1), cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 16), cone: () => new THREE.ConeGeometry(0.5, 1, 16), ball: () => new THREE.SphereGeometry(0.5, 16, 12) };
// onto: { head, body, arms: [left, right], legs: [left, right] }, groups that move with the limbs
export function dressWith(parts, onto) {
  for (const p of parts) {
    const pair = p.of === 'arms' || p.of === 'legs', right = p.at[0] >= 0, [fx, fy, fz] = FROM[p.of], to = pair ? onto[p.of][+right] : onto[p.of];
    const m = new THREE.Mesh(GEO[p.shape](), mat(p.color, { flatShading: false, ...FINISH[p.finish || 'matte'], ...(p.finish === 'glow' ? { emissive: p.color, emissiveIntensity: 0.55 } : {}) })); m.userData.own = true;
    m.scale.set(...p.size); m.position.set(p.at[0] - (pair && !right ? -fx : fx), p.at[1] - fy, p.at[2] - fz); if (p.turn) m.rotation.set(...p.turn.map((v) => (v * Math.PI) / 180)); to.add(m);
  }
}
export const topOf = (parts) => Math.max(1.16, ...parts.filter((p) => p.of === 'head').map((p) => p.at[1] + (p.turn ? Math.hypot(...p.size) : p.size[1]) / 2));

// An answer of an AI → a look (avatar.js: cleanLook); null if there is nobody in it
export function lookOf(a) {
  if (!a?.found) return null;
  const parts = cleanPersonParts(a.parts), bald = a.hair === 'none';
  if (!parts.length && !a.skin && !a.hair && !a.wear && !a.top) return null;
  return { skin: a.skin, hair: a.hair, hairColor: a.hair_color, wear: a.wear, top: a.top, bottom: a.bottom, shoes: a.shoes, glasses: a.glasses === true, ...(bald ? { hair: 'none' } : {}), ...(parts.length ? { parts } : {}) };
}
// …and back: how the person looks now, for an AI that is to change something
export const asAnswer = (l) => ({ found: true, skin: l.skin, hair: l.hair, hair_color: l.hairColor, wear: l.wear, top: l.top, bottom: l.bottom, shoes: l.shoes, glasses: l.glasses, parts: l.parts || [] });
