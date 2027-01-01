// Effects: fireworks, a fountain, glitter … small lights that fly, which no solid shape can be. They belong to a piece ({ fx: [...] } in its entry or in its
// model) and are drawn by the graphics card from the time alone, so many of them cost little. fx (at most 4) = [{ kind, at, colors, height, size, every }]
//   kind: one of FX · at: where it starts, in the piece's own metres · colors: 1 to 6 · height, size: metres · every: seconds between two fireworks
import * as THREE from 'three';

export const FX = [ // [id, name, height, size, every, how many lights, how large one is]
  ['firework', '烟花', 3.2, 1.3, 1.6, 3600, 0.12], ['fountain', '喷泉', 1.1, 0.45, 1, 260, 0.045], ['sparkle', '闪光', 0.6, 0.35, 1, 90, 0.06], ['fall', '飘落', 1.4, 0.7, 1, 110, 0.05],
  ['rise', '升起', 1.3, 0.3, 1, 80, 0.06], ['orbit', '环绕', 0.12, 0.45, 1, 180, 0.045], ['float', '萤火虫', 0.9, 0.8, 1, 36, 0.085]];
export const MAX_FX = 4;
const num = (v, d, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d), r2 = (v) => Math.round(v * 100) / 100, kindOf = (id) => FX.findIndex((k) => k[0] === id);
export function cleanFx(list) {
  return (Array.isArray(list) ? list : []).flatMap((f) => {
    const k = FX[kindOf(f?.kind)]; if (!k) return [];
    const colors = (Array.isArray(f.colors) ? f.colors : []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 6);
    return [{ kind: k[0], at: [0, 1, 2].map((i) => r2(num(f.at?.[i], 0, -3, 4))), colors: colors.length ? colors : ['#ffd46b', '#ff7aa8', '#7fd4ff'], height: r2(num(f.height, k[2], 0.02, 8)), size: r2(num(f.size, k[3], 0.02, 3)), ...(k[0] === 'firework' ? { every: r2(num(f.every, k[4], 0.5, 20)) } : {}) }];
  }).slice(0, MAX_FX);
}
// The effects of a piece: what was chosen in the editor counts before what its model came with.
export const fxOf = (entry) => cleanFx(Array.isArray(entry?.fx) ? entry.fx : entry?.model?.fx);

const clock = { value: 2.4 }, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function stepFx(dt) { if (!calm) clock.value = (clock.value + dt) % 7200; }

const VERTEX = `
uniform float uNow, uHigh, uWide, uEvery, uDot, uView; uniform int uKind, uCount; uniform vec3 uColors[6];
attribute vec3 aDir; attribute vec4 aR; attribute float aLag;
varying vec3 vColor; varying float vShine;
float rnd(float n) { return fract(sin(n * 127.1) * 43758.5453); }
vec3 pick(float r) { int k = int(floor(clamp(r, 0.0, 0.999) * float(uCount))); for (int i = 0; i < 6; i++) if (i == k) return uColors[i]; return uColors[0]; }
void main() {
  vec3 p = vec3(0.0); float a = 1.0, s = 1.0, t = uNow; vColor = pick(aR.x);
  if (uKind == 0) {                                     // three rockets in turn; each light of a burst drags a short tail (aLag)
    float round3 = uEvery * 3.0, whole = t / round3 + aR.w, n = floor(whole) * 3.0 + aR.w * 3.0, q = fract(whole) * round3, up = 0.55 + 0.1 * uHigh;
    vec3 top = vec3((rnd(n) - 0.5) * uWide * 1.1, uHigh * (0.82 + 0.18 * rnd(n + 7.0)), (rnd(n + 3.0) - 0.5) * uWide * 1.1);
    if (q < up) { float k = max(0.0, q / up - aR.y * 0.16); k = 1.0 - (1.0 - k) * (1.0 - k); p = top * k + vec3(aR.x - 0.5, 0.0, aR.z - 0.5) * 0.04; a = aR.x < 0.05 ? 1.0 - aR.y : 0.0; s = 0.8; vColor = vec3(1.0, 0.82, 0.5); }
    else {
      float life = 1.5 + 0.5 * rnd(n + 1.0), f = max(0.0, q - up - aLag * 0.4), willow = step(0.72, rnd(n + 5.0)), ring = step(0.8, rnd(n + 9.0)) * (1.0 - willow);
      vec3 d = aDir; if (ring > 0.5) { d = normalize(vec3(aDir.x, aDir.y * 0.06, aDir.z)); float w = rnd(n + 2.0) * 1.2 - 0.6; d = vec3(d.x, d.y * cos(w) - d.z * sin(w), d.y * sin(w) + d.z * cos(w)); }
      p = top + d * uWide * mix(0.72 + 0.28 * aR.z, 1.0, ring) * (1.0 - exp(-3.4 * f)); p.y -= uWide * (0.16 + 0.3 * willow) * f * f;
      float e = clamp(f / life, 0.0, 1.0); a = pow(1.0 - e, 0.8) * (1.0 - aLag * 0.92) * mix(1.0, step(0.35, rnd(floor(t * 14.0) + aR.y * 90.0)), smoothstep(0.45, 0.9, e));
      s = (1.2 - aLag * 0.75) * (1.0 - 0.4 * e); vColor = mix(pick(rnd(n + 11.0)), pick(rnd(n + 13.0)), step(0.62, aR.z)); if (willow > 0.5) vColor = mix(vColor, vec3(1.0, 0.8, 0.42), 0.55); vColor = mix(vec3(1.0), vColor, smoothstep(0.0, 0.18, f));
      if (q - up < aLag * 0.4) a = 0.0;
    }
  } else if (uKind == 1) { float k = fract(t * 0.62 + aR.x), h = uHigh * (0.7 + 0.3 * aR.y); p = vec3(aDir.x * uWide * k, h * 4.0 * k * (1.0 - k * 0.98), aDir.z * uWide * k); a = smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.82, 1.0, k)); s = 1.0 - 0.4 * k; vColor = pick(aR.z); }
  else if (uKind == 2) { p = vec3(aDir.x * uWide, (aDir.y * 0.5 + 0.5) * uHigh, aDir.z * uWide) * vec3(pow(aR.y, 0.4), 1.0, pow(aR.y, 0.4)); float k = max(0.0, sin(t * (1.4 + aR.z * 1.8) + aR.w * 40.0)); a = pow(k, 6.0); s = 0.5 + 0.9 * k * aR.z; }
  else if (uKind == 3) { float k = fract(t * (0.1 + 0.07 * aR.z) + aR.y); p = vec3(aDir.x * uWide * sqrt(aR.w) + sin(t * 0.9 + aR.y * 30.0) * uWide * 0.1, uHigh * (1.0 - k), aDir.z * uWide * sqrt(aR.w) + cos(t * 0.7 + aR.z * 30.0) * uWide * 0.1); a = smoothstep(0.0, 0.1, k) * (1.0 - smoothstep(0.88, 1.0, k)) * 0.9; s = 0.6 + 0.6 * aR.z; }
  else if (uKind == 4) { float k = fract(t * (0.16 + 0.12 * aR.z) + aR.y); p = vec3(aDir.x * uWide * (0.35 + 0.65 * k) * sqrt(aR.w) + sin(t * 1.3 + aR.y * 30.0) * uWide * 0.15, uHigh * k, aDir.z * uWide * (0.35 + 0.65 * k) * sqrt(aR.w)); a = smoothstep(0.0, 0.12, k) * (1.0 - k); s = 0.6 + 0.8 * aR.z; }
  else if (uKind == 5) { float w = aR.y * 6.2832 + t * 0.9, r = uWide * (0.94 + 0.12 * aR.z); p = vec3(cos(w) * r, sin(w * 2.0 + t * 0.6) * uHigh + (aR.w - 0.5) * 0.03, sin(w) * r); float head = fract(aR.y * 3.0); a = 0.12 + 0.88 * head * head; s = 0.45 + 0.75 * head; vColor = pick(fract(aR.y * 3.0)); }
  else { float o = aR.y * 50.0; p = vec3(sin(t * (0.21 + 0.2 * aR.z) + o) * uWide, uHigh * (0.5 + 0.48 * sin(t * (0.17 + 0.15 * aR.w) + o * 1.7)), cos(t * (0.19 + 0.18 * aR.w) + o * 0.6) * uWide) * vec3(sqrt(aR.w), 1.0, sqrt(aR.w)); a = pow(0.5 + 0.5 * sin(t * (0.9 + aR.z) + o), 2.0); }
  vShine = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + p, 1.0);
  gl_PointSize = a < 0.01 ? 0.0 : clamp(uDot * s * length(modelMatrix[1].xyz) * projectionMatrix[1][1] * uView * 0.5 / gl_Position.w, 1.5, 48.0);
}`;
const FRAGMENT = `
varying vec3 vColor; varying float vShine;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0 || vShine < 0.01) discard;
  float soft = pow(1.0 - d, 1.6), core = exp(-9.0 * d * d), a = clamp((soft * 0.75 + core) * vShine, 0.0, 1.0);
  gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.28) * a, a * 0.85); // partly added to what is behind: it shines at night and is still seen by day
}`;
const size = new THREE.Vector2();
class Lights extends THREE.Points { // a clone keeps both of these
  raycast() {} // nothing to tap
  onBeforeRender(renderer) { const t = renderer.getRenderTarget(); this.material.uniforms.uView.value = t ? t.height : renderer.getDrawingBufferSize(size).y; this.material.uniformsNeedUpdate = true; }
}
// → a group to hang on the piece, or null
export function buildFx(list) {
  const all = cleanFx(list); if (!all.length) return null;
  const g = new THREE.Group(); g.userData.noBake = true; g.userData.fx = true;
  all.forEach((f, nth) => {
    const kind = kindOf(f.kind), [, , , wide, , count, dot] = FX[kind], g0 = new THREE.BufferGeometry(), at = new Float32Array(count * 3), dir = new Float32Array(count * 3), r = new Float32Array(count * 4), lag = new Float32Array(count);
    let seed = 7 + nth * 31; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; for (let i = 0; i < 9; i++) rnd();
    const tail = kind === 0 ? 10 : 1;
    for (let i = 0; i < count; i++) {
      at.set(f.at, i * 3);
      if (i % tail) { dir.copyWithin(i * 3, i * 3 - 3, i * 3); r.copyWithin(i * 4, i * 4 - 4, i * 4); lag[i] = (i % tail) / tail; continue; }
      const u = rnd() * 2 - 1, w = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u); dir.set([Math.cos(w) * s, u, Math.sin(w) * s], i * 3);
      if (kind === 3 || kind === 4 || kind === 1) { const k = kind === 1 ? 0.3 + 0.7 * rnd() : 1; dir.set([Math.cos(w) * k, 0, Math.sin(w) * k], i * 3); }
      r.set([rnd(), rnd(), rnd(), kind === 0 ? (Math.floor(i / tail) % 3) / 3 : rnd()], i * 4);
    }
    g0.setAttribute('position', new THREE.BufferAttribute(at, 3)); g0.setAttribute('aDir', new THREE.BufferAttribute(dir, 3)); g0.setAttribute('aR', new THREE.BufferAttribute(r, 4)); g0.setAttribute('aLag', new THREE.BufferAttribute(lag, 1));
    const c = f.colors.map((x) => { const v = new THREE.Color(); v.setStyle(x, THREE.LinearSRGBColorSpace); return new THREE.Vector3(v.r, v.g, v.b); }); while (c.length < 6) c.push(c[0]); // written to the screen as they are
    const m = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uNow: clock, uHigh: { value: f.height }, uWide: { value: f.size }, uEvery: { value: f.every || 1 }, uDot: { value: dot * Math.sqrt(Math.max(0.05, Math.min(2, f.size / wide))) }, uView: { value: 800 }, uKind: { value: kind }, uCount: { value: f.colors.length }, uColors: { value: c } } });
    const p = new Lights(g0, m); p.frustumCulled = false; p.renderOrder = 5; p.castShadow = p.receiveShadow = false; g.add(p);
  });
  return g;
}
export function dropFx(g) { g?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); g?.removeFromParent(); }
