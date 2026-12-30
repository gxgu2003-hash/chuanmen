// Things I put on open shelves show up in the room as small framed photos standing on that shelf.
// (Drawers and boxes are closed: what is inside is only seen when you open them.)
// world.js gives the shelf positions (`slots`); main.js calls update(things) whenever the data changes.
// Each card is tagged userData.thing = id so a click opens that thing.
import * as THREE from 'three';

const W = 0.1, H = 0.125, FRAME = 0.008;
const loader = new THREE.TextureLoader();
loader.setCrossOrigin('anonymous');
const texCache = new Map();
const frameMat = new THREE.MeshStandardMaterial({ color: '#fbf8f1', roughness: 0.8 });
const backMat = new THREE.MeshStandardMaterial({ color: '#d9cfbf', roughness: 0.9 });

// Crop the photo to the card's shape (like CSS background-size: cover).
function photoTex(url) {
  if (texCache.has(url)) return texCache.get(url);
  const tex = loader.load(url, (t) => {
    const img = t.image, a = (img.width / img.height) / (W / H);
    if (a > 1) { t.repeat.set(1 / a, 1); t.offset.set((1 - 1 / a) / 2, 0); } else { t.repeat.set(1, a); t.offset.set(0, (1 - a) / 2); }
    t.needsUpdate = true;
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(url, tex);
  return tex;
}

function card(thing) {
  const g = new THREE.Group();
  const back = new THREE.Mesh(new THREE.BoxGeometry(W + FRAME * 2, H + FRAME * 2, 0.006), [frameMat, frameMat, frameMat, frameMat, frameMat, backMat]);
  back.position.y = (H + FRAME * 2) / 2;
  g.add(back);
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: photoTex(thing.photos[0]), toneMapped: false }));
  photo.position.set(0, back.position.y, 0.0035);
  g.add(photo);
  g.rotation.x = -0.18; // leaning back against the books
  g.traverse((o) => { o.userData.thing = thing.id; });
  return g;
}

export function createThings3D(slots) {
  const holders = new Map(); // slot id → group added under the furniture
  function update(things = []) {
    for (const [id, s] of Object.entries(slots)) {
      let holder = holders.get(id);
      if (!holder) { holder = new THREE.Group(); holder.userData.noBake = true; s.group.add(holder); holders.set(id, holder); }
      holder.clear();
      const here = things.filter((t) => t.in === id && t.photos?.length && !t.hidden).slice(0, s.max);
      here.forEach((t, i) => {
        const c = card(t);
        c.position.set(s.x0 + i * s.step, s.y, s.z);
        holder.add(c);
      });
    }
  }
  return { update };
}
