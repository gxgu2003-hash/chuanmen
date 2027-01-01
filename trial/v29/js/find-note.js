// One-tap "take me to the note" (owner mode). Each tap flies to the next sticky note and puts a pin on it.
// The pin is a normal page button drawn over the room, so it shows even when furniture covers the note; tapping it opens the note.
import { T } from './i18n.js';
import * as THREE from 'three';

const DIST = 2.7;                       // metres from the note (closer than this the orbit controls push back)
const LOW = 0.32, HIGH = 1.25;          // camera height above the note, as a slope; keeps inside the orbit limits
const TURNS = [0, 25, -25, 50, -50, 75, -75, 110, -110, 150, -150, 180];

export function createNoteFinder({ el, camera, getNotes, flyTo, updateWalls, blockers, open }) {
  let current = null, at = null;
  const ray = new THREE.Raycaster();
  const seen = (o) => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };

  // Not found yet first, then found but unread; when all are read, walk through every note.
  function queue() {
    const all = getNotes().filter((n) => n.pos && n.normal);
    const todo = [...all.filter((n) => !n.found), ...all.filter((n) => n.found && !n.read)];
    return todo.length ? todo : all;
  }

  // Try camera spots around the note, starting straight in front of it, and take the first with a clear view.
  function bestSpot(pos, normal) {
    const flat = new THREE.Vector3(normal.x, 0, normal.z);
    const base = flat.length() > 0.2 ? Math.atan2(flat.x, flat.z) : Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z);
    const slopes = normal.y > 0.5 ? [HIGH, 0.7] : [LOW, 0.7, HIGH];
    const keep = camera.position.clone();
    let first = null, clear = null;
    for (const turn of TURNS) {
      for (const up of slopes) {
        const a = base + THREE.MathUtils.degToRad(turn);
        const dir = new THREE.Vector3(Math.sin(a), up, Math.cos(a)).normalize();
        const p = pos.clone().addScaledVector(dir, DIST);
        first = first || p;
        if (dir.dot(normal) < 0.15) continue;          // would look at the back or the edge of the note
        camera.position.copy(p); updateWalls();        // walls between camera and room are cut away from there
        ray.set(p, dir.clone().negate()); ray.far = DIST - 0.03;
        if (!ray.intersectObjects(blockers, true).some((h) => h.object.isMesh && seen(h.object))) { clear = p; break; }
      }
      if (clear) break;
    }
    camera.position.copy(keep); updateWalls();
    return clear || first;
  }

  const block = (list) => { blockers = list; }; // another room is on show
  function clear() { at = null; el.hidden = true; }

  function next() {
    const list = queue();
    if (!list.length) { clear(); return null; }
    const i = (list.findIndex((n) => n.id === current) + 1) % list.length;
    const note = list[i];
    current = note.id;
    clear();
    const pos = new THREE.Vector3(...note.pos), normal = new THREE.Vector3(...note.normal).normalize();
    flyTo(pos, bestSpot(pos, normal), 1100, () => { at = pos; });
    el.textContent = list.length > 1 ? T`便签在这里 ${i + 1}/${list.length}` : T('便签在这里');
    return note;
  }

  el.addEventListener('click', () => { const id = current; clear(); open(id); });

  // Every frame: keep the pin on the note.
  const v = new THREE.Vector3();
  function step() {
    if (!at) return;
    v.copy(at).project(camera);
    el.hidden = v.z > 1;
    el.style.left = ((v.x + 1) / 2) * innerWidth + 'px';
    el.style.top = ((1 - v.y) / 2) * innerHeight + 'px';
  }
  // The note I was led to may have been deleted meanwhile.
  function sync() { if (at && !getNotes().some((n) => n.id === current)) clear(); }
  return { block, next, clear, step, sync };
}
