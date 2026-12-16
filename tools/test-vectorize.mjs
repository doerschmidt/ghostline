// Schneller Selbsttest der Linien-Umwandlung: node tools/test-vectorize.mjs [ausgabe.svg]
import { writeFileSync } from 'node:fs';
import { convert, detectMode } from '../js/vectorize.js';

function makeImage(w, h, paint) {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = paint(x, y);
    if (v !== null) { const i = (y * w + x) * 4; data[i] = data[i + 1] = data[i + 2] = v; }
  }
  return { width: w, height: h, data };
}

// Kreisring (Linie 6 px), schräge Linie (4 px), gefülltes Quadrat (Fläche), kleines "X"
const img = makeImage(400, 300, (x, y) => {
  const r = Math.hypot(x - 120, y - 140);
  if (Math.abs(r - 70) < 3) return 20;
  const dl = Math.abs((y - 40) - (x - 220) * 0.5) / Math.hypot(1, 0.5);
  if (dl < 2 && x > 220 && x < 380) return 30;
  if (x > 260 && x < 340 && y > 160 && y < 240) return 10;
  if (Math.abs((x - 60) - (y - 250)) < 2 && x > 40 && x < 80) return 0;
  if (Math.abs((x - 60) + (y - 250)) < 2 && x > 40 && x < 80) return 0;
  return null;
});

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'FEHLER'} ${msg}`); if (!cond) ok = false; };

check(detectMode(img) === 'zeichnung', 'Strichzeichnung wird erkannt');
const t0 = performance.now();
const r = convert(img, { mode: 'zeichnung', detail: 50 });
const ms = performance.now() - t0;
console.log(`${r.strokeCount} Striche in ${r.steps.length} Schritten, ${ms.toFixed(0)} ms`);
check(r.strokeCount >= 3 && r.strokeCount <= 10, 'Strichzahl plausibel (3-10)');
check(r.steps[0].p.length >= 1, 'erster Schritt nicht leer');
check(r.steps.flatMap(s => s.p).every(d => /^M[\d.]+ [\d.]+/.test(d)), 'alle Pfade gültig');

const foto = convert(img, { mode: 'foto', detail: 50 });
console.log(`Foto-Modus: ${foto.strokeCount} Striche in ${foto.steps.length} Schritten`);
check(foto.strokeCount >= 3, 'Foto-Modus findet Kanten');

const out = process.argv[2];
if (out) {
  const colors = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2'];
  const paths = r.steps.map((s, i) => s.p.map(d => `<path d="${d}" stroke="${colors[i % colors.length]}"/>`).join('')).join('');
  writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r.w} ${r.h}" width="${r.w * 2}" fill="none" stroke-width="2" stroke-linecap="round">${paths}</svg>`);
}
process.exit(ok ? 0 : 1);
