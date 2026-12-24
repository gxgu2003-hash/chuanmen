// A thing's model, made fresh from its recipe every time (so if the room's style changes, every model follows).
// Recipe (saved in the thing's data as `model`):
//   { v: 1, shape: 'round' | 'block' | 'soft', aspect: width / height, tex: small PNG data URL }
// The PNG is the cut-out photo, shrunk to ~96 px and reduced to a few flat colours; its alpha is the outline.
//   round → turned on a lathe from the outline's width at each height, photo wrapped around the front
//   block → the outline pushed out into a slab
//   soft  → the same, with rounded puffy edges
// Same material settings as the room (kit.js): flat shading, rough, no shine.
import * as THREE from 'three';
import { maskOf, outline, profile, mainColor, bleed, unwrap } from './shape.js';

const pics = new Map(); // tex → Promise<picture>

export function decode(src) {
  if (typeof src !== 'string' || !src.startsWith('data:image/png;base64,')) return Promise.reject(new Error('model picture'));
  if (!pics.has(src)) pics.set(src, new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height);
      ok({ w: d.width, h: d.height, data: d.data });
    };
    img.onerror = () => { pics.delete(src); fail(new Error('model picture')); };
    img.src = src;
  }));
  return pics.get(src);
}

function texture(pic) {
  const c = document.createElement('canvas');
  c.width = pic.w; c.height = pic.h;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pic.data), pic.w, pic.h), 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const surface = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, flatShading: true, ...opts });

// → THREE.Group, standing on y = 0, centred on x and z, height 1.
export async function buildModel(recipe) {
  const pic = await decode(recipe.tex);
  const m = maskOf(pic);
  const g = new THREE.Group();
  let mesh;
  if (recipe.shape === 'round') {
    const prof = profile(m, 14);
    const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(Math.max(prof[0][0], 0.004), 0)];
    prof.forEach(([r, y]) => pts.push(new THREE.Vector2(Math.max(r, 0.004), y)));
    pts.push(new THREE.Vector2(Math.max(prof[prof.length - 1][0], 0.004), 1), new THREE.Vector2(0, 1));
    const geo = new THREE.LatheGeometry(pts, 12);
    // wrap the photo around the front: u from left to right as seen from the front, v up the height
    const P = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), R = Math.hypot(x, z);
      uv.setXY(i, R > 1e-5 ? (x / R + 1) / 2 : 0.5, P.getY(i));
    }
    mesh = new THREE.Mesh(geo, surface({ map: texture(unwrap(pic, m, 64)) }));
  } else {
    const soft = recipe.shape === 'soft';
    const s = 1 / pic.h, half = pic.w / pic.h / 2;
    const poly = outline(m, soft ? 1.1 : 1.6);
    const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x * s - half, 1 - y * s)));
    const thin = Math.min(pic.w / pic.h, 1);
    const depth = (soft ? 0.18 : 0.3) * thin;
    const bev = soft ? 0.07 * thin : 0.012;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth, curveSegments: 1, bevelEnabled: true, bevelSegments: soft ? 2 : 1,
      bevelThickness: soft ? 0.09 * thin : 0.01, bevelSize: bev, bevelOffset: -bev,
    });
    geo.translate(0, 0, -depth / 2);
    const P = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) + half) / (2 * half), P.getY(i));
    // ExtrudeGeometry: group 0 = front and back faces (the photo), group 1 = the sides (its main colour)
    mesh = new THREE.Mesh(geo, [surface({ map: texture(bleed(pic)) }), surface({ color: mainColor(pic) })]);
  }
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}

// Scale a model so it fits in w × h × d (metres), still standing on y = 0.
export function fit(obj, w, h, d) {
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
  const k = Math.min(w / (size.x || 1), h / (size.y || 1), d / (size.z || 1));
  obj.scale.setScalar(k);
  return obj;
}
