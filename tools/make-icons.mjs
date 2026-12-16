// Erzeugt die App-Symbole (SVG + PNG) ohne Zusatzpakete: node tools/make-icons.mjs
// Motiv: eine geschwungene Geisterlinie (mint), deren erste 60 % schon weiß nachgezogen sind.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [91, 75, 219], GHOST = [110, 231, 200], INK = [255, 255, 255];
const P = [[104, 372], [180, 120], [320, 420], [408, 150]]; // kubische Kurve im 512er-Raster
const WIDTH = 36, DONE = 0.6;

const bez = t => {
  const u = 1 - t;
  return [0, 1].map(k => u * u * u * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t * t * t * P[3][k]);
};
const pts = Array.from({ length: 241 }, (_, i) => bez(i / 240));
const inkPts = pts.slice(0, Math.round(240 * DONE) + 1);

function segDist(px, py, poly) {
  let best = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const [ax, ay] = poly[i - 1], [bx, by] = poly[i];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
  }
  return best;
}

function render(size, { maskable }) {
  const out = Buffer.alloc(size * size * 4);
  const scale = 512 / size;
  const shrink = maskable ? 0.78 : 1; // Maskable: Motiv in die sichere Zone
  const tip = inkPts[inkPts.length - 1];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    // Rasterpunkt in 512er-Koordinaten des Motivs
    const X = ((x + 0.5) * scale - 256) / shrink + 256, Y = ((y + 0.5) * scale - 256) / shrink + 256;
    let r = BG[0], g = BG[1], b = BG[2], a = 1;
    if (!maskable) { // abgerundetes Quadrat
      const R = 112, qx = Math.max(Math.abs((x + 0.5) * scale - 256) - (256 - R), 0), qy = Math.max(Math.abs((y + 0.5) * scale - 256) - (256 - R), 0);
      a = Math.max(0, Math.min(1, R - Math.hypot(qx, qy) + 0.5));
    }
    const px = scale / shrink; // Pixelgröße im Motivraum für Kantenglättung
    const cov = d => Math.max(0, Math.min(1, (WIDTH / 2 - d) / px + 0.5));
    const cg = cov(segDist(X, Y, pts)) * 0.5;
    r += (GHOST[0] - r) * cg; g += (GHOST[1] - g) * cg; b += (GHOST[2] - b) * cg;
    const ci = Math.max(cov(segDist(X, Y, inkPts)), Math.max(0, Math.min(1, (26 - Math.hypot(X - tip[0], Y - tip[1])) / px + 0.5)));
    r += (INK[0] - r) * ci; g += (INK[1] - g) * ci; b += (INK[2] - b) * ci;
    const i = (y * size + x) * 4;
    out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = Math.round(a * 255);
  }
  return out;
}

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const v of buf) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 Bit, RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const dir = new URL('../icons/', import.meta.url);
for (const [name, size, maskable] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['maskable-512.png', 512, true]]) {
  writeFileSync(new URL(name, dir), png(size, render(size, { maskable })));
}

const d = `M${P[0]}C${P[1]} ${P[2]} ${P[3]}`;
const tip = inkPts[inkPts.length - 1].map(v => v.toFixed(1));
writeFileSync(new URL('icon.svg', dir), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" rx="112" fill="rgb(${BG})"/>
<path d="${d}" fill="none" stroke="rgb(${GHOST})" stroke-opacity=".5" stroke-width="${WIDTH}" stroke-linecap="round"/>
<path d="${d}" fill="none" stroke="rgb(${INK})" stroke-width="${WIDTH}" stroke-linecap="round" pathLength="1" stroke-dasharray="${DONE} 1"/>
<circle cx="${tip[0]}" cy="${tip[1]}" r="26" fill="rgb(${INK})"/>
</svg>
`);
console.log('Symbole geschrieben.');
