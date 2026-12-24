// Turning a photo cut-out into the numbers a low-poly model is made from.
// Pure functions: no DOM, no three.js, so the test page can check them.
//
// A mask is { w, h, a } where a is a Uint8Array, 1 = the thing, 0 = background, row by row from the top.
// A picture is { w, h, data } with data an RGBA Uint8ClampedArray (like ImageData).

export const SHAPES = ['round', 'block', 'soft']; // turned on a lathe / a solid slab / a puffy slab

/* ---------- cleaning a mask ---------- */

// Keep one connected piece: the one under `near` ({x, y} in pixels), or else the biggest.
export function largestBlob(m, near) {
  const { w, h, a } = m;
  const lab = new Int32Array(w * h);
  const q = new Int32Array(w * h);
  let best = 0, bestSize = 0, want = 0, n = 0;
  const pick = near ? Math.round(near.y) * w + Math.round(near.x) : -1;
  for (let s = 0; s < w * h; s++) {
    if (!a[s] || lab[s]) continue;
    n++; let head = 0, tail = 0, size = 0;
    q[tail++] = s; lab[s] = n;
    while (head < tail) {
      const p = q[head++]; size++;
      const x = p % w, y = (p - x) / w;
      if (x > 0 && a[p - 1] && !lab[p - 1]) { lab[p - 1] = n; q[tail++] = p - 1; }
      if (x < w - 1 && a[p + 1] && !lab[p + 1]) { lab[p + 1] = n; q[tail++] = p + 1; }
      if (y > 0 && a[p - w] && !lab[p - w]) { lab[p - w] = n; q[tail++] = p - w; }
      if (y < h - 1 && a[p + w] && !lab[p + w]) { lab[p + w] = n; q[tail++] = p + w; }
    }
    if (size > bestSize) { bestSize = size; best = n; }
  }
  if (pick >= 0 && pick < w * h && lab[pick] && countLabel(lab, lab[pick]) > bestSize * 0.15) want = lab[pick];
  const keep = want || best;
  const out = new Uint8Array(w * h);
  if (keep) for (let i = 0; i < w * h; i++) out[i] = lab[i] === keep ? 1 : 0;
  return { w, h, a: out };
}
function countLabel(lab, v) { let c = 0; for (let i = 0; i < lab.length; i++) if (lab[i] === v) c++; return c; }

// Fill every hole: background that cannot reach the border (4-connected) becomes part of the thing.
export function fillHoles(m) {
  const { w, h, a } = m;
  const out = new Uint8Array(a);
  const seen = new Uint8Array(w * h);
  const q = new Int32Array(w * h);
  let tail = 0;
  const push = (p) => { if (!a[p] && !seen[p]) { seen[p] = 1; q[tail++] = p; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  for (let head = 0; head < tail; head++) {
    const p = q[head], x = p % w, y = (p - x) / w;
    if (x > 0) push(p - 1); if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w); if (y < h - 1) push(p + w);
  }
  for (let i = 0; i < w * h; i++) if (!a[i] && !seen[i]) out[i] = 1;
  return { w, h, a: out };
}

export function bbox(m) {
  const { w, h, a } = m;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export function area(m) { let c = 0; for (let i = 0; i < m.a.length; i++) c += m.a[i]; return c; }

// Runs of the thing along one row: [[left, right], …] (inclusive).
export function rowRuns(m, y) {
  const runs = [], { w, a } = m;
  let start = -1;
  for (let x = 0; x <= w; x++) {
    const on = x < w && a[y * w + x];
    if (on && start < 0) start = x;
    if (!on && start >= 0) { runs.push([start, x - 1]); start = -1; }
  }
  return runs;
}
const longest = (runs) => runs.reduce((b, r) => (!b || r[1] - r[0] > b[1] - b[0] ? r : b), null);

/* ---------- what kind of thing is it? ---------- */
// Nearly fills its box → a slab (book, box, card, frame).
// Each row one span, mirror-symmetric → turned (cup, bottle, vase, microphone, ball).
// Anything else → a puffy slab that keeps its outline (plush toy, shoe, leaf).
export function guessShape(m) {
  const b = bbox(m);
  if (!b) return 'soft';
  const cx = (b.x0 + b.x1) / 2;
  let total = 0, mainA = 0, sym = 0, rows = 0, split = 0;
  for (let y = b.y0; y <= b.y1; y++) {
    const runs = rowRuns(m, y);
    if (!runs.length) continue;
    const r = longest(runs);
    rows++;
    if (runs.length > 1) split++;
    runs.forEach(([l, rr]) => { total += rr - l + 1; });
    mainA += r[1] - r[0] + 1;
    sym += Math.abs((r[0] + r[1]) / 2 - cx);
  }
  const fill = total / (b.w * b.h);
  if (fill > 0.9) return 'block';
  if (sym / rows / b.w < 0.035 && mainA / total > 0.9 && split / rows < 0.06) return 'round';
  return 'soft';
}

/* ---------- outline (for slabs) ---------- */
// The boundary of a single hole-free blob, walked along pixel edges. Points are pixel corners,
// x to the right, y down. Then simplified so a slab has a few dozen corners: low-poly on purpose.
export function outline(m, tol = 1.1) {
  const { w, h, a } = m;
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[y * w + x];
  const W = w + 1, next = new Map();
  const add = (x0, y0, x1, y1) => next.set(y0 * W + x0, y1 * W + x1);
  let start = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y)) continue;
    if (!on(x, y - 1)) { add(x, y, x + 1, y); if (start < 0) start = y * W + x; }
    if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!on(x - 1, y)) add(x, y + 1, x, y);
  }
  if (start < 0) return [];
  const pts = [];
  let k = start, guard = 0;
  do { pts.push([k % W, Math.floor(k / W)]); k = next.get(k); } while (k !== undefined && k !== start && ++guard < 200000);
  return simplifyClosed(dropStraight(pts), tol);
}

function dropStraight(p) {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) out.push(b);
  }
  return out;
}

function distToSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function dp(p, tol) {
  if (p.length < 3) return p;
  let far = 0, idx = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = distToSeg(p[i], p[0], p[p.length - 1]); if (d > far) { far = d; idx = i; } }
  if (far <= tol) return [p[0], p[p.length - 1]];
  return [...dp(p.slice(0, idx + 1), tol).slice(0, -1), ...dp(p.slice(idx), tol)];
}
// Douglas–Peucker on a closed loop: split it at the two points farthest apart.
export function simplifyClosed(p, tol) {
  if (p.length < 8) return p;
  let i0 = 0, i1 = 0, far = -1;
  for (let i = 0; i < p.length; i += Math.max(1, p.length >> 6)) for (let j = 0; j < p.length; j++) {
    const d = (p[i][0] - p[j][0]) ** 2 + (p[i][1] - p[j][1]) ** 2;
    if (d > far) { far = d; i0 = i; i1 = j; }
  }
  if (i0 > i1) [i0, i1] = [i1, i0];
  const A = dp(p.slice(i0, i1 + 1), tol);
  const B = dp([...p.slice(i1), ...p.slice(0, i0 + 1)], tol);
  return [...A.slice(0, -1), ...B.slice(0, -1)];
}

// Signed area (positive = counter-clockwise when y points up).
export function polyArea(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}

/* ---------- profile (for turned things) ---------- */
// Half-width of the main span at n heights, as [radius, height] from the bottom up, both divided by the height.
export function profile(m, n = 14) {
  const b = bbox(m);
  if (!b) return [];
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const y = Math.min(b.y1, Math.round(b.y0 + ((i + 0.5) / n) * b.h - 0.5));
    const r = longest(rowRuns(m, Math.max(b.y0, y)));
    out.push([r ? (r[1] - r[0] + 1) / 2 / b.h : 0, 1 - (i + 0.5) / n]);
  }
  return out;
}

/* ---------- colours: a few flat patches, like everything else in the room ---------- */

// Deterministic k-means on [r, g, b] colours. Returns k colours, most common first.
export function palette(colors, k = 5) {
  if (!colors.length) return [[200, 190, 175]];
  k = Math.min(k, colors.length);
  const C = [colors[0].slice()];
  while (C.length < k) { // farthest-point start: picks distinct colours, same answer every time
    let far = -1, pick = colors[0];
    for (const c of colors) { const d = Math.min(...C.map((q) => dist2(c, q))); if (d > far) { far = d; pick = c; } }
    C.push(pick.slice());
  }
  let count = new Array(k).fill(0);
  for (let it = 0; it < 8; it++) {
    const sum = C.map(() => [0, 0, 0]); count = new Array(k).fill(0);
    for (const c of colors) { const j = nearest(c, C); sum[j][0] += c[0]; sum[j][1] += c[1]; sum[j][2] += c[2]; count[j]++; }
    for (let j = 0; j < k; j++) if (count[j]) C[j] = sum[j].map((v) => v / count[j]);
  }
  return C.map((c, j) => ({ c: c.map(Math.round), n: count[j] })).filter((x) => x.n).sort((x, y) => y.n - x.n).map((x) => x.c);
}
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export function nearest(c, C) { let j = 0, d = Infinity; C.forEach((q, i) => { const e = dist2(c, q); if (e < d) { d = e; j = i; } }); return j; }

// Shrink the thing's box to `size` px on the long side: average colour of the thing in each cell,
// alpha 255 where the thing covers at least half the cell. Then snap colours to a small palette and
// smooth away specks. Result is a picture (RGBA) small enough to keep inside the thing's data.
export function smallPicture(pic, m, size = 96, k = 5) {
  const b = bbox(m);
  if (!b) return null;
  const s = Math.max(b.w, b.h) / size;
  const w = Math.max(1, Math.round(b.w / s)), h = Math.max(1, Math.round(b.h / s));
  const acc = new Float64Array(w * h * 4), cov = new Float64Array(w * h), all = new Float64Array(w * h);
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
    const cx = Math.min(w - 1, Math.floor((x - b.x0) / s)), cy = Math.min(h - 1, Math.floor((y - b.y0) / s));
    const c = cy * w + cx, p = y * pic.w + x;
    all[c]++;
    if (!m.a[p]) continue;
    cov[c]++;
    acc[c * 4] += pic.data[p * 4]; acc[c * 4 + 1] += pic.data[p * 4 + 1]; acc[c * 4 + 2] += pic.data[p * 4 + 2];
  }
  const cells = [], inside = new Uint8Array(w * h);
  for (let c = 0; c < w * h; c++) if (all[c] && cov[c] / all[c] >= 0.5) {
    inside[c] = 1;
    cells.push([acc[c * 4] / cov[c], acc[c * 4 + 1] / cov[c], acc[c * 4 + 2] / cov[c]]);
  }
  const P = palette(cells, k);
  let idx = new Int16Array(w * h).fill(-1);
  for (let c = 0, i = 0; c < w * h; c++) if (inside[c]) idx[c] = nearest(cells[i++], P);
  idx = majority(idx, w, h);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let c = 0; c < w * h; c++) if (idx[c] >= 0) {
    const col = P[idx[c]];
    data[c * 4] = col[0]; data[c * 4 + 1] = col[1]; data[c * 4 + 2] = col[2]; data[c * 4 + 3] = 255;
  }
  return { w, h, data, palette: P };
}

// Each cell takes the colour most of its neighbours have (twice): turns noise into clean patches.
function majority(idx, w, h) {
  for (let pass = 0; pass < 2; pass++) {
    const out = new Int16Array(idx);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = y * w + x;
      if (idx[c] < 0) continue;
      const votes = new Map();
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const v = idx[yy * w + xx];
        if (v >= 0) votes.set(v, (votes.get(v) || 0) + 1);
      }
      let best = idx[c], n = 0;
      for (const [v, k] of votes) if (k > n) { n = k; best = v; }
      if (n >= 5) out[c] = best;
    }
    idx = out;
  }
  return idx;
}

// The mask of a picture: where alpha is set.
export function maskOf(pic) {
  const a = new Uint8Array(pic.w * pic.h);
  for (let i = 0; i < a.length; i++) a[i] = pic.data[i * 4 + 3] > 127 ? 1 : 0;
  return { w: pic.w, h: pic.h, a };
}

// The most common opaque colour, as '#rrggbb' (for the sides of a slab).
export function mainColor(pic) {
  const n = new Map();
  for (let i = 0; i < pic.w * pic.h; i++) {
    if (pic.data[i * 4 + 3] < 128) continue;
    const key = (pic.data[i * 4] << 16) | (pic.data[i * 4 + 1] << 8) | pic.data[i * 4 + 2];
    n.set(key, (n.get(key) || 0) + 1);
  }
  let best = 0xc8beaf, k = 0;
  for (const [key, c] of n) if (c > k) { k = c; best = key; }
  return '#' + best.toString(16).padStart(6, '0');
}

// Spread colour into the transparent cells next to the thing, so edges never sample background.
export function bleed(pic, passes = 4) {
  const { w, h } = pic;
  let d = new Uint8ClampedArray(pic.data);
  for (let p = 0; p < passes; p++) {
    const out = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = y * w + x;
      if (d[c * 4 + 3]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const n = yy * w + xx;
        if (d[n * 4 + 3]) { out[c * 4] = d[n * 4]; out[c * 4 + 1] = d[n * 4 + 1]; out[c * 4 + 2] = d[n * 4 + 2]; out[c * 4 + 3] = 255; break; }
      }
    }
    d = out;
  }
  return { w, h, data: d };
}

// For turned things: stretch the thing's span on every row to the full width, so wrapping the
// picture around the lathe puts the front of the photo on the front of the model.
export function unwrap(pic, m, W = 64) {
  const { h } = pic;
  const data = new Uint8ClampedArray(W * h * 4);
  for (let y = 0; y < h; y++) {
    const r = longest(rowRuns(m, y)) || longest(rowRuns(m, Math.max(0, y - 1))) || [0, pic.w - 1];
    for (let x = 0; x < W; x++) {
      const sx = Math.round(r[0] + ((x + 0.5) / W) * (r[1] - r[0] + 1) - 0.5);
      const s = (y * pic.w + Math.max(r[0], Math.min(r[1], sx))) * 4, o = (y * W + x) * 4;
      data[o] = pic.data[s]; data[o + 1] = pic.data[s + 1]; data[o + 2] = pic.data[s + 2]; data[o + 3] = 255;
    }
  }
  return { w: W, h, data };
}

/* ---------- background guess without any AI: flood in from the border ---------- */
// Works when the thing is photographed on a plain table, wall or sheet of paper.
export function borderMask(pic) {
  const { w, h, data } = pic;
  const ring = [];
  for (let x = 0; x < w; x += 2) ring.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 2) ring.push(y * w, y * w + w - 1);
  const med = [0, 1, 2].map((ch) => ring.map((p) => data[p * 4 + ch]).sort((a, b) => a - b)[ring.length >> 1]);
  const spread = ring.map((p) => Math.sqrt(dist2([data[p * 4], data[p * 4 + 1], data[p * 4 + 2]], med))).sort((a, b) => a - b);
  const tol = Math.max(18, Math.min(60, spread[Math.floor(spread.length * 0.8)] * 1.6));
  const bg = new Uint8Array(w * h), q = new Int32Array(w * h);
  let tail = 0;
  const close = (p, ref) => Math.sqrt(dist2([data[p * 4], data[p * 4 + 1], data[p * 4 + 2]], ref)) < tol;
  for (const p of ring) if (!bg[p] && close(p, med)) { bg[p] = 1; q[tail++] = p; }
  for (let head = 0; head < tail; head++) {
    const p = q[head], x = p % w, y = (p - x) / w;
    const ref = [data[p * 4], data[p * 4 + 1], data[p * 4 + 2]];
    for (const n of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
      if (n >= 0 && !bg[n] && close(n, med) && close(n, ref)) { bg[n] = 1; q[tail++] = n; }
    }
  }
  const a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = bg[i] ? 0 : 1;
  return { w, h, a };
}
