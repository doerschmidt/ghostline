// Zeitraffer: beim Zeichnen regelmäßig ein kleines Bild vom Blatt merken, am Ende daraus ein Video machen.
const SIDE = 720;        // Größe der Einzelbilder (längere Seite)
const MAX_FRAMES = 360;  // darüber wird ausgedünnt und seltener aufgenommen

/** Sammelt Einzelbilder aus dem Kamerabild, solange start() läuft. */
export function createRecorder(video, every = 2000) {
  const frames = [];
  const canvas = document.createElement('canvas');
  let timer = 0, busy = false;

  async function grab() {
    if (busy || document.hidden || !video.videoWidth) return;
    busy = true;
    const k = Math.min(1, SIDE / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * k);
    canvas.height = Math.round(video.videoHeight * k);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.72));
    busy = false;
    if (!blob) return;
    frames.push(blob);
    if (frames.length >= MAX_FRAMES) {
      // Jedes zweite Bild weg und ab jetzt halb so oft: lange Bilder werden nicht zu lang und sprengen nicht den Speicher
      for (let i = frames.length - 2; i > 0; i -= 2) frames.splice(i, 1);
      every *= 2;
      if (timer) { clearInterval(timer); timer = setInterval(grab, every); }
    }
  }

  return {
    frames,
    get running() { return !!timer; },
    start() { if (!timer) { grab(); timer = setInterval(grab, every); } },
    stop() { clearInterval(timer); timer = 0; },
  };
}

function pickType() {
  if (typeof MediaRecorder === 'undefined') return null;
  return ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    .find(t => MediaRecorder.isTypeSupported(t)) || null;
}

export const canTimelapse = () => !!pickType() && !!HTMLCanvasElement.prototype.captureStream;

/**
 * Spielt die Bilder schnell hintereinander ab und nimmt das als Video auf (3–15 Sekunden),
 * am Ende steht das fertige Foto noch kurz. Gibt einen Video-Blob zurück oder null.
 */
export async function renderTimelapse(frames, finalImage) {
  const type = pickType();
  if (!type || !frames.length) return null;
  const first = await createImageBitmap(frames[0]);
  const canvas = document.createElement('canvas');
  canvas.width = first.width - (first.width % 2);   // Video-Encoder mögen gerade Maße
  canvas.height = first.height - (first.height % 2);
  const ctx = canvas.getContext('2d');
  const draw = (bmp, keep = false) => {
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    if (!keep) bmp.close?.();
  };
  draw(first);

  const seconds = Math.min(15, Math.max(3, frames.length / 12));
  const fps = Math.min(24, Math.max(4, frames.length / seconds));
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2_500_000 });
  const chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise(r => { rec.onstop = r; });
  const wait = ms => new Promise(r => setTimeout(r, ms));

  rec.start(500);
  let next = performance.now();
  for (let i = 1; i < frames.length; i++) {
    const bmp = await createImageBitmap(frames[i]);
    next += 1000 / fps;
    await wait(Math.max(0, next - performance.now()));
    draw(bmp);
  }
  // Ergebnis kurz stehen lassen. Die Aufnahme sieht nur Änderungen, also das Endbild mehrfach neu malen.
  await wait(1000 / fps);
  const last = finalImage ? await createImageBitmap(finalImage) : await createImageBitmap(frames[frames.length - 1]);
  for (let i = 0; i < 15; i++) {
    draw(last, true);
    await wait(100);
  }
  last.close?.();
  rec.stop();
  await done;
  stream.getTracks().forEach(tr => tr.stop());
  const blob = new Blob(chunks, { type: type.split(';')[0] });
  return blob.size ? blob : null;
}
