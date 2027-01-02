// The little person who lives in a house. LOOK is how they look until their owner changes it (avatar-setup.js).
// Chibi proportions, about 1.2 m tall. createAvatar(look) → { group, setLook, setPose, update, wave, headPos }
// Poses: stand | sit (at a desk, typing) | rest (sitting, hands in the lap) | sleep | guitar | walk | cook | play (on the floor) | busy | look (use.js). wave() plays on top of any pose.
import * as THREE from 'three';
import { B, C, S, group, mat, bakeStatic } from './kit.js';
import { cleanPersonParts, dressWith, topOf } from './person.js';

export const LOOK = { skin: '#f6d2b3', hair: 'long', hairColor: '#5a3825', wear: 'overalls', top: '#fbf8f1', bottom: '#5576a8', shoes: '#3a2a22', glasses: false };
export const HAIRS = [['long', '长发'], ['bob', '短发'], ['short', '利落'], ['bun', '丸子头'], ['tails', '双马尾'], ['curly', '卷发']];
export const WEARS = [['overalls', '背带裤'], ['tee', '上衣和裤子'], ['hoodie', '卫衣'], ['dress', '裙子']];
const isColor = (c) => /^#[0-9a-f]{6}$/i.test(c);
export function cleanLook(l) { // whatever was saved, only what can be drawn
  const out = { ...LOOK };
  for (const k of ['skin', 'hairColor', 'top', 'bottom', 'shoes']) if (isColor(l?.[k])) out[k] = l[k];
  if (l?.hair === 'none' || HAIRS.some(([id]) => id === l?.hair)) out.hair = l.hair; // none: bald, or hair made by an AI (person.js)
  if (WEARS.some(([id]) => id === l?.wear)) out.wear = l.wear;
  out.glasses = !!l?.glasses;
  const parts = cleanPersonParts(l?.parts); if (parts.length) out.parts = parts;
  if (l?.ghost) out.ghost = true;
  return out;
}
// Somebody who has not dressed their little person yet: one can see through them (js/plaza.js).
export const GHOST = { ghost: true, hair: 'short', wear: 'tee', skin: '#eaf3fa', top: '#eaf3fa', bottom: '#eaf3fa' };
const tone = (c, k) => { const t = new THREE.Color(c); return '#' + (k < 0 ? t.multiplyScalar(1 + k) : t.lerp(new THREE.Color('#ffffff'), k)).getHexString(); }; // darker or lighter

export function createAvatar(look, { bake = false } = {}) { // bake: fewer, bigger meshes, for places with many people
  const root = new THREE.Group();          // placed in the world
  const body = group(root, 0, 0, 0);      // posed (sleep rotates this)
  const hips = group(body, 0, 0.42, 0);
  const legL = group(hips, -0.07, 0, 0), legR = group(hips, 0.07, 0, 0);
  const torso = group(hips, 0, 0, 0);
  const armL = group(torso, -0.17, 0.3, 0), armR = group(torso, 0.17, 0.3, 0); // pivot at the shoulder
  const neck = group(torso, 0, 0.33, 0), head = group(neck, 0, 0.2, 0);

  /* body, clothes, face and hair: drawn again for every look */
  let drawn = [], above = 0.26; // above: from the middle of the head to over the hair, or the hat
  const on = (parent) => { const g = group(parent, 0, 0, 0); drawn.push(g); return g; };
  function setLook(l) {
    for (const g of drawn) { g.removeFromParent(); g.traverse((o) => { if (o.userData.own) o.geometry.dispose(); }); }
    drawn = [];
    const { skin: SKIN, hair, hairColor: HAIR, wear, top: TOP, bottom: BOTTOM, shoes: SHOE, glasses, ghost, parts = [] } = cleanLook(l), HAIR2 = tone(HAIR, 0.12), BOTTOM2 = tone(BOTTOM, -0.16), TOP2 = tone(TOP, -0.1);
    const mesh = (parent, geo, color, opts = { flatShading: false }) => { const m = new THREE.Mesh(geo, mat(color, opts)); m.userData.own = true; parent.add(m); return m; };
    const limb = (parent, r, len, color) => { const m = mesh(parent, new THREE.CapsuleGeometry(r, len, 3, 8), color, {}); m.position.y = -len / 2 - r * 0.4; return m; };

    const bare = wear === 'dress';
    for (const leg of [legL, legR]) { const g = on(leg); limb(g, bare ? 0.05 : 0.06, 0.26, bare ? SKIN : BOTTOM); B(g, 0.11, 0.07, 0.16, SHOE, 0, -0.42, 0.025, 0.03); }

    const t = on(torso);
    if (wear === 'dress') {
      C(t, 0.12, 0.21, 0.24, TOP, 0, -0.16, 0, 14).userData.own = true;
      B(t, 0.27, 0.26, 0.18, TOP, 0, 0.07, 0, 0.07); B(t, 0.28, 0.035, 0.19, BOTTOM, 0, 0.055, 0, 0.012);
      for (const x of [-0.035, 0.035]) B(t, 0.06, 0.03, 0.015, BOTTOM, x, 0.27, 0.09, 0.012).rotation.z = x * 6;
    } else {
      B(t, 0.3, 0.12, 0.2, BOTTOM, 0, -0.02, 0, 0.05); B(t, wear === 'hoodie' ? 0.31 : 0.28, 0.27, wear === 'hoodie' ? 0.22 : 0.19, TOP, 0, 0.06, 0, 0.07);
      if (wear === 'overalls') {
        B(t, 0.2, 0.15, 0.02, BOTTOM2, 0, 0.06, 0.095, 0.02);
        for (const sx of [-1, 1]) {
          B(t, 0.04, 0.2, 0.02, BOTTOM2, sx * 0.08, 0.15, 0.09, 0.01).rotation.x = -0.15;
          B(t, 0.04, 0.2, 0.02, BOTTOM2, sx * 0.08, 0.13, -0.095, 0.01); S(t, 0.014, '#f3c13a', sx * 0.07, 0.2, 0.108, 0);
        }
        B(t, 0.06, 0.04, 0.01, BOTTOM, 0, 0.1, 0.106, 0.005);
      }
      if (wear === 'hoodie') {
        B(t, 0.17, 0.08, 0.02, TOP2, 0, 0.08, 0.108, 0.02); B(t, 0.24, 0.1, 0.09, TOP2, 0, 0.27, -0.085, 0.04);
        for (const x of [-0.035, 0.035]) B(t, 0.012, 0.09, 0.012, '#f4f0e6', x, 0.2, 0.108, 0.005);
      }
    }
    for (const arm of [armL, armR]) { const g = on(arm); limb(g, wear === 'hoodie' ? 0.052 : 0.045, 0.2, TOP); S(g, 0.045, SKIN, 0, -0.32, 0, 1); }

    C(on(neck), 0.04, 0.045, 0.05, SKIN, 0, 0, 0, 8);
    const f = on(head);
    mesh(f, new THREE.SphereGeometry(0.19, 18, 14), SKIN).scale.set(1, 0.95, 0.95);
    for (const sx of [-1, 1]) {
      const eye = mesh(f, new THREE.SphereGeometry(0.024, 10, 8), '#2a2020'); eye.scale.set(0.8, 1.15, 0.5); eye.position.set(sx * 0.068, -0.01, 0.172);
      mesh(f, new THREE.SphereGeometry(0.007, 6, 4), '#ffffff').position.set(sx * 0.068 + 0.006, 0.004, 0.183);
      const blush = mesh(f, new THREE.CircleGeometry(0.026, 12), '#f08f8a', { transparent: true, opacity: 0.55, flatShading: false }); blush.position.set(sx * 0.105, -0.055, 0.158); blush.rotation.y = sx * 0.55;
      if (glasses) {
        const rim = mesh(f, new THREE.TorusGeometry(0.044, 0.006, 6, 20), '#33302f'); rim.position.set(sx * 0.07, -0.01, 0.187); rim.rotation.y = sx * 0.2;
        B(f, 0.006, 0.008, 0.16, '#33302f', sx * 0.165, -0.004, 0.09, 0.002).rotation.y = -sx * 0.25;
      }
    }
    if (glasses) B(f, 0.05, 0.007, 0.007, '#33302f', 0, -0.008, 0.196, 0.002);
    const mouth = mesh(f, new THREE.TorusGeometry(0.018, 0.005, 4, 10, Math.PI), '#b5574f', {}); mouth.position.set(0, -0.07, 0.178); mouth.rotation.z = Math.PI;

    /* hair: a cap that leaves the face open, the back of the head, bangs, and what hangs or sits on it */
    if (hair !== 'none') { const r = on(head), ball = (x, y, z, s, c = HAIR, [a, b, d] = [1, 1, 1]) => { const m = mesh(r, new THREE.SphereGeometry(s, 12, 9), c); m.position.set(x, y, z); m.scale.set(a, b, d); return m; };
    const cap = mesh(r, new THREE.SphereGeometry(0.205, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), HAIR); cap.rotation.x = -0.35; cap.position.set(0, 0.012, -0.01);
    const gap = hair === 'short' ? 0.95 : 0.62; // the opening is centred on +z
    mesh(r, new THREE.SphereGeometry(0.205, 18, 12, Math.PI / 2 + gap, Math.PI * 2 - gap * 2, 0.25, Math.PI * (hair === 'short' ? 0.56 : 0.72)), HAIR, { flatShading: false, side: THREE.DoubleSide }).position.set(0, -0.005, -0.01);
    if (hair === 'short') for (let i = 0; i < 4; i++) ball(-0.09 + i * 0.055, 0.135 + i * 0.008, 0.125 - i * 0.008, 0.055, i % 2 ? HAIR2 : HAIR, [1.1, 0.7, 0.7]).rotation.z = -0.35;
    else for (let i = 0; i < 5; i++) ball(-0.12 + i * 0.06, 0.1 - Math.abs(i - 2) * 0.012, 0.15 - Math.abs(i - 2) * 0.015, 0.06, i % 2 ? HAIR2 : HAIR, [1, 0.75, 0.55]);
    const locks = (len) => { for (const sx of [-1, 1]) B(r, 0.075, len, 0.08, HAIR2, sx * 0.165, -len, 0.02, 0.035).rotation.z = sx * 0.06; };
    if (hair === 'long') { B(r, 0.3, 0.42, 0.1, HAIR, 0, -0.42, -0.1, 0.05).material = mat(HAIR, { flatShading: false }); locks(0.36); B(r, 0.05, 0.02, 0.02, '#f19e4a', 0.11, 0.12, 0.13, 0.008).rotation.z = -0.4; }
    if (hair === 'bob') { B(r, 0.33, 0.2, 0.15, HAIR, 0, -0.17, -0.09, 0.06).material = mat(HAIR, { flatShading: false }); locks(0.17); }
    if (hair === 'bun') { ball(0, 0.24, -0.05, 0.095, HAIR2); mesh(r, new THREE.TorusGeometry(0.06, 0.014, 6, 16), '#f19e4a').position.set(0, 0.185, -0.045); r.children.at(-1).rotation.x = Math.PI / 2; }
    if (hair === 'tails') for (const sx of [-1, 1]) { ball(sx * 0.2, 0.05, -0.05, 0.03, '#f19e4a'); ball(sx * 0.245, -0.06, -0.05, 0.075, HAIR2, [0.75, 1.6, 0.8]).rotation.z = sx * 0.2; ball(sx * 0.265, -0.19, -0.045, 0.05, HAIR, [0.7, 1.4, 0.75]); }
    if (hair === 'curly') for (let i = 0; i < 17; i++) { const a = -0.15 + (i / 16) * (Math.PI + 0.3), low = i % 2; ball(Math.cos(a) * 0.19, (low ? -0.09 : 0.06) + Math.sin(i * 2.4) * 0.02, -0.02 - Math.sin(a) * 0.17, 0.075, i % 3 ? HAIR : HAIR2); if (i % 3 === 0) ball(Math.cos(a) * 0.12, 0.17, -0.02 - Math.sin(a) * 0.1, 0.075, HAIR2); }
      if (ghost) r.clear(); }
    dressWith(parts, { head: on(head), body: on(torso), arms: [on(armL), on(armR)], legs: [on(legL), on(legR)] }); above = Math.max(0.26, topOf(parts) - 0.9);
    if (ghost) { for (const g of drawn) g.traverse((o) => { if (o.isMesh && o.material !== mat('#2a2020', { flatShading: false })) o.material = mat('#cfe6ff', { transparent: true, opacity: 0.32, emissive: '#5aa6ee', emissiveIntensity: 0.3, roughness: 0.3, flatShading: false }); }); }
    if (bake) for (const g of drawn) { bakeStatic(g); for (const m of g.children) if (m.userData.baked) m.userData.own = true; }
    root.traverse((o) => { if (o.isMesh && !o.material.transparent) o.castShadow = true; });
  }
  setLook(look);

  /* props: guitar (only in the guitar pose), blanket (only when sleeping) */
  const gtr = group(torso, 0.02, 0.02, 0.13);
  const gb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), mat('#d9a066')); gb.scale.set(1, 1.15, 0.35); gtr.add(gb);
  const hole = C(gtr, 0.035, 0.035, 0.01, '#3a2418', 0, 0, 0, 10); hole.rotation.x = Math.PI / 2; hole.position.set(0, 0.03, 0.045);
  const neckG = B(gtr, 0.035, 0.36, 0.02, '#7a3a1c', 0, 0.1, 0.0, 0.006); neckG.position.set(0.2, 0.1, 0.01); neckG.rotation.z = -1.25;
  gtr.rotation.z = 0.15;
  gtr.visible = false;
  const blanket = B(root, 0.62, 0.12, 0.62, '#9aa3b8', 0, 0, 0, 0.05);
  blanket.visible = false;

  let pan = null; // only when cooking
  const cooking = (on) => { if (on && !pan) { pan = group(torso, 0.12, 0.1, 0.36); C(pan, 0.1, 0.08, 0.035, '#3b3f46', 0, 0, 0, 14); C(pan, 0.085, 0.085, 0.01, '#e8a04c', 0, 0.018, 0, 12); const grip = C(pan, 0.012, 0.012, 0.16, '#5b4031', 0, 0, 0, 6); grip.rotation.x = Math.PI / 2; grip.position.set(0, 0.02, -0.16); } if (pan) pan.visible = on; };
  gtr.traverse((o) => { o.castShadow = true; });

  let hands = null; // { group, step(t, armL, armR) } (hands.js)
  function setHands(x) { hands?.group.removeFromParent(); hands = x; if (x) { torso.add(x.group); x.group.traverse((o) => { if (o.isMesh) o.castShadow = true; }); } setPose(pose); }

  let pose = 'stand', waveUntil = 0, lookUntil = 0, turn = 0;
  const lookTmp = new THREE.Vector3();

  function setPose(p) {
    pose = p;
    body.rotation.set(0, 0, 0); body.position.set(0, 0, 0);
    hips.position.y = 0.42;
    legL.rotation.set(0, 0, 0); legR.rotation.set(0, 0, 0);
    armL.rotation.set(0, 0, 0.12); armR.rotation.set(0, 0, -0.12);
    gtr.visible = p === 'guitar';
    blanket.visible = p === 'sleep'; cooking(p === 'cook' && !hands);
    if (p === 'cook') { armL.rotation.set(-0.5, 0, 0.2); armR.rotation.set(-1.15, 0, -0.05); }
    if (p === 'busy') armL.rotation.x = armR.rotation.x = -1.1;
    if (p === 'look') { armL.rotation.set(0.45, 0, -0.1); armR.rotation.set(0.45, 0, 0.1); } // the hands behind the back
    if (p === 'sit' || p === 'rest' || p === 'play' || p === 'guitar') {
      hips.position.y = 0.46;
      legL.rotation.x = legR.rotation.x = -1.45;
      if (p === 'sit') { armL.rotation.x = armR.rotation.x = -0.9; }
      if (p === 'rest') { armL.rotation.set(-0.62, 0, 0.16); armR.rotation.set(-0.62, 0, -0.16); }
      if (p === 'guitar') { armL.rotation.set(-0.9, 0, 0.5); armR.rotation.set(-0.5, 0, -0.3); }
    }
    if (p === 'sleep') {
      body.rotation.x = -Math.PI / 2;
      body.position.set(0, 0.12, 0);
      blanket.position.set(0, 0.12, -0.38);
    }
  }

  function update(t, camera) {
    const breathe = Math.sin(t * 2.2) * 0.008;
    torso.position.y = breathe;
    if (pose === 'walk') {
      const k = Math.sin(t * 9);
      legL.rotation.x = k * 0.5; legR.rotation.x = -k * 0.5;
      armL.rotation.x = -k * 0.4; armR.rotation.x = k * 0.4;
      body.position.y = Math.abs(Math.cos(t * 9)) * 0.03;
    }
    if (pose === 'sit') { armL.rotation.x = -0.9 + Math.sin(t * 14) * 0.04; armR.rotation.x = -0.9 + Math.cos(t * 13) * 0.04; }
    if (pose === 'busy' || pose === 'play') { const a = pose === 'busy' ? -1.1 : -0.95; armL.rotation.x = a + Math.sin(t * 5) * 0.2; armR.rotation.x = a + Math.sin(t * 5 + 2.2) * 0.2; }
    if (pose === 'cook') { const k = Math.sin(t * 6); armR.rotation.x = -1.15 - Math.max(0, k) * 0.18; if (pan) pan.position.y = 0.1 + Math.max(0, k) * 0.06; if (pan) pan.rotation.x = -Math.max(0, k) * 0.3; }
    if (pose === 'guitar') armR.rotation.x = -0.5 + Math.sin(t * 8) * 0.18;
    if (hands && pose !== 'sleep') hands.step(t, armL, armR);
    if (performance.now() < waveUntil) {
      armR.rotation.set(0, 0, -2.6 + Math.sin(t * 14) * 0.35);
    } else if (waveUntil) { waveUntil = 0; setPose(pose); }
    // she swivels round to face you when you pay attention to her (game-like)
    if (camera && pose !== 'sleep') {
      root.updateMatrixWorld();
      const c = root.worldToLocal(camera.position.clone());
      const want = performance.now() < lookUntil ? Math.atan2(c.x, c.z) : 0;
      turn += (want - turn) * 0.08;
      body.rotation.y = turn;
    }
    // the head turns a little toward the camera too, not when asleep
    if (camera && pose !== 'sleep') {
      root.updateMatrixWorld();
      lookTmp.copy(camera.position); head.parent.worldToLocal(lookTmp);
      const yaw = Math.atan2(lookTmp.x, lookTmp.z);
      head.rotation.y += (Math.max(-0.7, Math.min(0.7, yaw)) - head.rotation.y) * 0.05;
    } else head.rotation.y *= 0.9;
  }

  function wave(ms = 1800) { waveUntil = performance.now() + ms; lookAt(ms + 1500); }
  function lookAt(ms = 2500) { lookUntil = Math.max(lookUntil, performance.now() + ms); }
  function headPos(out = new THREE.Vector3()) { return head.getWorldPosition(out).add(new THREE.Vector3(0, above, 0)); }

  setPose('stand');
  return { group: root, setLook, setPose, setHands, update, wave, look: lookAt, headPos, get pose() { return pose; } };
}
