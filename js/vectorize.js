// Wandelt ein Rasterbild in nachzeichenbare Linien um.
// Reine Funktionen ohne DOM: läuft im Worker, im Browser und in Node (Tests).
// Eingabe ist ein ImageData-artiges Objekt { width, height, data (RGBA) }.

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function toGray({ width: w, height: h, data }) {
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    const a = data[j + 3] / 255;
    const l = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2];
    g[i] = l * a + 255 * (1 - a); // Transparenz zählt als weißes Papier
  }
  return g;
}

function blur(src, w, h, sigma) {
  if (sigma <= 0.1) return src.slice();
  const r = Math.ceil(sigma * 2.5);
  const k = new Float32Array(r * 2 + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += (k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)));
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let i = -r; i <= r; i++) v += src[row + clamp(x + i, 0, w - 1)] * k[i + r];
      tmp[row + x] = v;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let i = -r; i <= r; i++) v += tmp[clamp(y + i, 0, h - 1) * w + x] * k[i + r];
      out[y * w + x] = v;
    }
  }
  return out;
}

function otsu(g) {
  const hist = new Float64Array(256);
  for (let i = 0; i < g.length; i++) hist[clamp(g[i] | 0, 0, 255)]++;
  const n = g.length;
  let total = 0;
  for (let i = 0; i < 256; i++) total += i * hist[i];
  let sumB = 0, wB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sumB += i * hist[i];
    const mB = sumB / wB, mF = (total - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; t = i; }
  }
  return t;
}

/** Schätzt, ob das Bild eher eine Strichzeichnung (heller Grund, dunkle Linien) oder ein Foto ist. */
export function detectMode(img) {
  const g = toGray(img);
  let light = 0;
  for (let i = 0; i < g.length; i++) if (g[i] > 200) light++;
  return light / g.length > 0.5 ? 'zeichnung' : 'foto';
}

// ---------- Kantenbilder ----------

/** Strichzeichnung: dunkle Linien; breite Flächen werden durch ihren Umriss ersetzt. */
function inkLines(g, w, h, d) {
  const b = blur(g, w, h, 0.7);
  const t = clamp(otsu(b) + lerp(-35, 30, d), 40, 225);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = b[i] < t ? 1 : 0;

  // Schachbrett-Distanz zum Rand der Maske: dicke Stellen sind Flächen, keine Linien.
  const k = Math.max(4, Math.round(Math.max(w, h) / 110));
  const dt = new Uint16Array(w * h);
  const INF = 65535;
  for (let i = 0; i < dt.length; i++) dt[i] = mask[i] ? INF : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!dt[i]) continue;
    let m = dt[i];
    if (x > 0) m = Math.min(m, dt[i - 1] + 1); else m = 1;
    if (y > 0) {
      m = Math.min(m, dt[i - w] + 1);
      if (x > 0) m = Math.min(m, dt[i - w - 1] + 1);
      if (x < w - 1) m = Math.min(m, dt[i - w + 1] + 1);
    } else m = 1;
    dt[i] = m;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (!dt[i]) continue;
    let m = dt[i];
    if (x < w - 1) m = Math.min(m, dt[i + 1] + 1); else m = 1;
    if (y < h - 1) {
      m = Math.min(m, dt[i + w] + 1);
      if (x < w - 1) m = Math.min(m, dt[i + w + 1] + 1);
      if (x > 0) m = Math.min(m, dt[i + w - 1] + 1);
    } else m = 1;
    dt[i] = m;
  }

  // Flächenkerne (dt > k) innerhalb der Maske um k Pixel wachsen lassen.
  const fill = new Uint8Array(w * h);
  let queue = [];
  for (let i = 0; i < dt.length; i++) if (dt[i] > k) { fill[i] = 1; queue.push(i); }
  for (let step = 0; step < k && queue.length; step++) {
    const next = [];
    for (const i of queue) {
      const x = i % w, y = (i / w) | 0;
      for (const [dx, dy] of N8) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (mask[j] && !fill[j]) { fill[j] = 1; next.push(j); }
      }
    }
    queue = next;
  }

  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!mask[i]) continue;
    if (!fill[i]) { out[i] = 1; continue; }
    // Rand der Fläche zum Papier hin
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1 ||
        !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w]) out[i] = 1;
  }
  return out;
}

/** Foto: Canny-Kantenerkennung. */
function cannyLines(g, w, h, d) {
  const b = blur(g, w, h, lerp(3.2, 1.2, d));
  const mag = new Float32Array(w * h), dir = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = -b[i - w - 1] - 2 * b[i - 1] - b[i + w - 1] + b[i - w + 1] + 2 * b[i + 1] + b[i + w + 1];
    const gy = -b[i - w - 1] - 2 * b[i - w] - b[i - w + 1] + b[i + w - 1] + 2 * b[i + w] + b[i + w + 1];
    mag[i] = Math.hypot(gx, gy);
    let a = Math.atan2(gy, gx) * 180 / Math.PI;
    if (a < 0) a += 180;
    dir[i] = a < 22.5 || a >= 157.5 ? 0 : a < 67.5 ? 1 : a < 112.5 ? 2 : 3;
  }
  const nms = new Float32Array(w * h);
  let max = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, m = mag[i];
    if (!m) continue;
    let a, c;
    switch (dir[i]) {
      case 0: a = mag[i - 1]; c = mag[i + 1]; break;
      case 1: a = mag[i - w - 1]; c = mag[i + w + 1]; break;
      case 2: a = mag[i - w]; c = mag[i + w]; break;
      default: a = mag[i - w + 1]; c = mag[i + w - 1];
    }
    if (m >= a && m >= c) { nms[i] = m; if (m > max) max = m; }
  }
  if (!max) return new Uint8Array(w * h);
  // Obere Schwelle so, dass ein bestimmter Anteil der Pixel starke Kanten sind
  const bins = 1024, hist = new Uint32Array(bins);
  for (let i = 0; i < nms.length; i++) if (nms[i]) hist[Math.min(bins - 1, (nms[i] / max * bins) | 0)]++;
  const want = w * h * lerp(0.012, 0.07, d);
  let acc = 0, hiBin = bins - 1;
  for (; hiBin > 0; hiBin--) { acc += hist[hiBin]; if (acc >= want) break; }
  const hi = Math.max(hiBin / bins * max, max * 0.04), lo = hi * 0.45;
  const out = new Uint8Array(w * h), stack = [];
  for (let i = 0; i < nms.length; i++) if (nms[i] >= hi && !out[i]) { out[i] = 1; stack.push(i); }
  while (stack.length) {
    const i = stack.pop(), x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of N8) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (!out[j] && nms[j] >= lo) { out[j] = 1; stack.push(j); }
    }
  }
  return out;
}

// ---------- Skelett und Linienverfolgung ----------

const N8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];

/** Zhang-Suen-Verdünnung auf 1 Pixel Breite (arbeitet in place). */
function thin(m, w, h) {
  const del = [];
  let changed = true;
  const px = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? m[y * w + x] : 0);
  while (changed) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      del.length = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!m[y * w + x]) continue;
        const p2 = px(x, y - 1), p3 = px(x + 1, y - 1), p4 = px(x + 1, y), p5 = px(x + 1, y + 1),
              p6 = px(x, y + 1), p7 = px(x - 1, y + 1), p8 = px(x - 1, y), p9 = px(x - 1, y - 1);
        const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
        if (B < 2 || B > 6) continue;
        const A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) +
                  (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
        if (A !== 1) continue;
        if (pass === 0 ? (p2 * p4 * p6 || p4 * p6 * p8) : (p2 * p4 * p8 || p2 * p6 * p8)) continue;
        del.push(y * w + x);
      }
      if (del.length) { changed = true; for (const i of del) m[i] = 0; }
    }
  }
  return m;
}

/** Verfolgt das Skelett zu Polylinien. An Kreuzungen läuft die Linie möglichst geradeaus weiter. */
function trace(sk, w, h) {
  const seen = new Uint8Array(w * h);
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && sk[y * w + x];
  const degree = (x, y) => { let n = 0; for (const [dx, dy] of N8) if (on(x + dx, y + dy)) n++; return n; };

  function walk(pts) {
    for (;;) {
      const [cx, cy] = pts[pts.length - 1];
      const [bx, by] = pts[Math.max(0, pts.length - 5)];
      let dx = cx - bx, dy = cy - by;
      const dl = Math.hypot(dx, dy) || 1;
      let best = null, bestScore = -Infinity;
      for (let k = 0; k < 8; k++) {
        const nx = cx + N8[k][0], ny = cy + N8[k][1];
        if (!on(nx, ny) || seen[ny * w + nx]) continue;
        const nl = Math.hypot(N8[k][0], N8[k][1]);
        let s = pts.length > 1 ? (N8[k][0] * dx + N8[k][1] * dy) / (nl * dl) : 0;
        if (k >= 4) s -= 0.05; // gerade Nachbarn bevorzugen
        if (s > bestScore) { bestScore = s; best = [nx, ny]; }
      }
      if (!best) return pts;
      seen[best[1] * w + best[0]] = 1;
      pts.push(best);
    }
  }

  // Ein Ende an eine schon verfolgte Linie andocken, damit an Kreuzungen keine Lücke bleibt.
  function dock(pts) {
    const [ex, ey] = pts[pts.length - 1];
    const recent = new Set(pts.slice(-4).map(([x, y]) => y * w + x));
    for (const [dx, dy] of N8) {
      const nx = ex + dx, ny = ey + dy;
      if (on(nx, ny) && seen[ny * w + nx] && !recent.has(ny * w + nx)) { pts.push([nx, ny]); return; }
    }
  }

  function from(x, y) {
    seen[y * w + x] = 1;
    const a = walk([[x, y]]);
    const b = walk([[x, y]]);
    dock(a); dock(b);
    return b.reverse().concat(a.slice(1));
  }

  const lines = [];
  // Zuerst von Linienenden aus, dann alles Übrige (geschlossene Formen)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (sk[y * w + x] && !seen[y * w + x] && degree(x, y) === 1) lines.push(from(x, y));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (sk[y * w + x] && !seen[y * w + x]) lines.push(from(x, y));
  return lines;
}

function polyLength(p) {
  let l = 0;
  for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return l;
}

function smooth(p, rounds = 2) {
  let cur = p;
  for (let r = 0; r < rounds; r++) {
    if (cur.length < 3) return cur;
    const next = [cur[0]];
    for (let i = 1; i < cur.length - 1; i++)
      next.push([(cur[i - 1][0] + 2 * cur[i][0] + cur[i + 1][0]) / 4, (cur[i - 1][1] + 2 * cur[i][1] + cur[i + 1][1]) / 4]);
    next.push(cur[cur.length - 1]);
    cur = next;
  }
  return cur;
}

function simplify(p, eps) {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = p[a], [bx, by] = p[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let far = -1, fd = 0;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - p[i][1]) - (ax - p[i][0]) * (by - ay)) / len;
      if (d > fd) { fd = d; far = i; }
    }
    if (fd > eps) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

/** Liefert Polylinien (Arrays aus [x, y]) im Koordinatensystem des Bildes. */
export function vectorize(img, { mode = 'zeichnung', detail = 50 } = {}) {
  const { width: w, height: h } = img;
  const d = clamp(detail / 100, 0, 1);
  const g = toGray(img);
  const edges = mode === 'foto' ? cannyLines(g, w, h, d) : inkLines(g, w, h, d);
  const sk = thin(edges, w, h);
  const minLen = Math.max(w, h) * lerp(0.07, 0.012, d);
  return trace(sk, w, h)
    .filter(p => polyLength(p) >= minLen)
    .map(p => simplify(smooth(p), 0.9));
}

// ---------- Reihenfolge und Schritte ----------

/** Ordnet Linien zu Schritten: große Formen zuerst, kleine Details zuletzt, räumlich nah beieinander. */
export function buildSteps(lines, w, h) {
  const diag = Math.hypot(w, h);
  let rest = lines.map(p => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { p, size: Math.hypot(x1 - x0, y1 - y0) / diag };
  });
  const tiers = [[0.35, 3], [0.18, 4], [0.09, 6], [0.04, 10], [0, 16]];
  const steps = [];
  let last = [w / 2, 0];
  for (const [min, per] of tiers) {
    let group = rest.filter(i => i.size >= min);
    rest = rest.filter(i => i.size < min);
    const ordered = [];
    while (group.length) {
      let bi = 0, bd = Infinity, flip = false;
      group.forEach((it, i) => {
        const s = it.p[0], e = it.p[it.p.length - 1];
        const ds = Math.hypot(s[0] - last[0], s[1] - last[1]);
        const de = Math.hypot(e[0] - last[0], e[1] - last[1]);
        if (ds < bd) { bd = ds; bi = i; flip = false; }
        if (de < bd) { bd = de; bi = i; flip = true; }
      });
      const [it] = group.splice(bi, 1);
      const p = flip ? it.p.slice().reverse() : it.p;
      ordered.push(p);
      last = p[p.length - 1];
    }
    for (let i = 0; i < ordered.length; i += per) steps.push(ordered.slice(i, i + per));
  }
  return steps;
}

const r1 = v => Math.round(v * 10) / 10;

/** Polylinie als geglätteter SVG-Pfad (Quadratkurven durch die Mittelpunkte). */
export function toPath(p) {
  if (p.length < 2) return '';
  const closed = p.length > 3 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 2.5;
  let d = `M${r1(p[0][0])} ${r1(p[0][1])}`;
  if (p.length === 2) return d + `L${r1(p[1][0])} ${r1(p[1][1])}`;
  for (let i = 1; i < p.length - 1; i++) {
    const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
    d += `Q${r1(p[i][0])} ${r1(p[i][1])} ${r1(mx)} ${r1(my)}`;
  }
  const e = p[p.length - 1];
  d += `L${r1(e[0])} ${r1(e[1])}`;
  return closed ? d + 'Z' : d;
}

/** Komplette Umwandlung für die App. */
export function convert(img, opts) {
  const lines = vectorize(img, opts);
  const steps = buildSteps(lines, img.width, img.height);
  return {
    w: img.width,
    h: img.height,
    steps: steps.map(s => ({ p: s.map(toPath) })),
    strokeCount: lines.length,
  };
}
