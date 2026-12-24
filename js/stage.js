// One renderer, camera and light for the whole app. Views put their group on it with show().
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Draw only while something is changing (saves phone batteries). Anything that changes the picture calls wake().
let awakeUntil = 0;
export const wake = (ms = 700) => { awakeUntil = Math.max(awakeUntil, performance.now() + ms); };
for (const t of ['pointerdown', 'pointerup', 'click', 'input', 'wheel', 'keydown']) addEventListener(t, () => wake(), { capture: true, passive: true });
addEventListener('pointermove', (e) => { if (e.buttons) wake(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => wake());

export function createStage(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minPolarAngle: 0.15, maxPolarAngle: 1.4, minDistance: 1 });
  scene.add(new THREE.HemisphereLight('#fff6e6', '#7d6a58', 1.6));
  const sun = new THREE.DirectionalLight('#fff0d8', 2.3);
  sun.position.set(6, 12, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0004;
  scene.add(sun);

  let root = null, tick = null;
  const frees = (o) => o.traverse((m) => { if (m.isMesh || m.isSprite) { m.geometry.dispose(); [].concat(m.material).forEach((x) => { x.map?.dispose(); x.dispose(); }); } });
  // span = how wide the scene is (metres); the camera backs off until it fits, also on a narrow phone
  function frame(span, { height = 0.4, angle = [0.75, 0.8, 1] } = {}) {
    const a = camera.aspect, dist = (span * 0.62) / Math.tan((camera.fov * Math.PI) / 360) / Math.min(1, a) * (a < 1 ? 0.86 : 1);
    controls.target.set(0, height, 0);
    camera.position.copy(new THREE.Vector3(...angle).normalize().multiplyScalar(dist)).y += height;
    controls.maxDistance = dist * 2;
    const s = span * 0.85; Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: 60 }); sun.shadow.camera.updateProjectionMatrix();
    controls.update();
  }
  function show(group, { span, onTick = null, ...view }) {
    if (root) { scene.remove(root); frees(root); }
    root = group; tick = onTick; scene.add(group); frame(span, view); wake(1500);
  }
  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); wake();
  }
  new ResizeObserver(resize).observe(host); resize();
  renderer.setAnimationLoop((t) => { if (performance.now() > awakeUntil) return; if (controls.update()) wake(200); tick && tick(t); renderer.render(scene, camera); });

  const ray = new THREE.Raycaster(), p = new THREE.Vector2();
  function aim(e) {
    const r = renderer.domElement.getBoundingClientRect();
    p.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(p, camera); return ray;
  }
  const seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const hits = (e, objs) => aim(e).intersectObjects(objs, true).filter((x) => seen(x.object));
  return { renderer, scene, camera, controls, frame, show, hits, aim, free: frees, el: renderer.domElement };
}

// Calls fn for a tap or click, not for a drag.
export function onTap(el, fn) {
  let at = null;
  const down = (e) => { at = e.isPrimary ? [e.clientX, e.clientY] : null; };
  const up = (e) => { if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) < 7) fn(e); at = null; };
  el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up);
  return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); };
}
