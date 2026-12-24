// A small turntable for one model: it turns slowly by itself, drag to turn it by hand.
// Has its own little renderer; it stops and frees itself once its element leaves the page.
//   modelViewer(recipe, { height }) → { el, dispose() }
import * as THREE from 'three';
import { h } from '../dom.js';
import { buildModel } from './build.js';

export function modelViewer(recipe, { height = 220 } = {}) {
  const el = h('div', { class: 'mv', style: { height: height + 'px' } });
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  el.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff6e6', '#7d6a58', 1.6));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.2);
  sun.position.set(1.5, 2.5, 2.2);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 20);
  const turn = new THREE.Group();
  scene.add(turn);
  // a round wooden base for it to stand on
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.06, 20), new THREE.MeshStandardMaterial({ color: '#d9c2a3', roughness: 0.9, flatShading: true }));
  base.position.y = -0.03;
  turn.add(base);

  let model = null, alive = true, seen = false, drag = null, spin = 0.008, angle = -0.5;
  buildModel(recipe).then((g) => {
    if (!alive) return;
    const box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3());
    const k = 1 / Math.max(size.x, size.y, size.z * 1.2);
    g.scale.setScalar(k);
    model = g; turn.add(g);
    const H = size.y * k;
    camera.position.set(0, H * 0.75 + 0.35, 2.9);
    camera.lookAt(0, H * 0.42, 0);
  }).catch(() => { el.classList.add('mv--broken'); });

  function resize() {
    const w = el.clientWidth || 300;
    renderer.setSize(w, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = height + 'px';
    camera.aspect = w / height;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(el);

  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, a: angle }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (drag) angle = drag.a + (e.clientX - drag.x) * 0.012; });
  const up = () => { drag = null; };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  function frame() {
    if (!alive) return;
    if (el.isConnected) seen = true;
    else if (seen) { dispose(); return; }
    if (!drag) angle += spin;
    turn.rotation.y = angle;
    if (el.isConnected) renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function dispose() {
    if (!alive) return;
    alive = false;
    ro.disconnect();
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      [].concat(o.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    });
    renderer.dispose();
    renderer.forceContextLoss && renderer.forceContextLoss();
  }
  resize();
  return { el, dispose };
}
