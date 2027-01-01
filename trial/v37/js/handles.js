// What a finger holds in 编辑房间: a ring with a knob around the selected piece, to turn it freely, and a knob at each end of a wall inside the room.
import * as THREE from 'three';

const REACH = 26; // how near (px) a finger must come
const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity, side: THREE.DoubleSide });

export function createHandles(scene, camera, canvas) {
  const root = new THREE.Group(); root.visible = false; root.userData.ghost = true; scene.add(root);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 64), glow('#f19e4a', 0.75));
  const knobs = [0, 1].map(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), glow('#ffffff')), new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), glow('#f19e4a'))); return g; });
  root.add(ring, ...knobs);
  root.traverse((o) => { o.raycast = () => {}; o.renderOrder = 21; o.userData.ghost = true; });
  knobs.forEach((k) => { k.children[1].renderOrder = 22; });
  let shown = []; // [{ key, at }]
  const v = new THREE.Vector3();
  return {
    // turn: { center, radius, axis (the direction one looks along when it turns), at (where the knob is) } · ends: { a, b } · nothing: hidden
    show({ turn, ends } = {}) {
      shown = turn ? [{ key: 'turn', at: turn.at }] : ends ? [{ key: 'a', at: ends.a }, { key: 'b', at: ends.b }] : [];
      root.visible = shown.length > 0; ring.visible = !!turn;
      if (turn) { ring.position.copy(turn.center); ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), turn.axis); ring.scale.setScalar(turn.radius); }
      knobs.forEach((k, i) => { k.visible = !!shown[i]; if (shown[i]) k.position.copy(shown[i].at); });
    },
    at(x, y) { // which one is under the finger
      const r = canvas.getBoundingClientRect();
      let best = null, bd = REACH;
      for (const s of shown) {
        v.copy(s.at).project(camera);
        const d = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - x, r.top + ((1 - v.y) / 2) * r.height - y);
        if (v.z < 1 && d < bd) { bd = d; best = s.key; }
      }
      return best;
    },
    get list() { return shown; },
  };
}
