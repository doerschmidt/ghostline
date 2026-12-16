// Gemeinsamer Kamera-Zugang für die ganze App.
// Die Kamera bleibt beim Wechsel zwischen Vorlagen an, damit der Browser nicht jedes Mal neu fragt,
// und geht erst nach einer Weile ohne Zeichenansicht oder im Hintergrund aus.

let stream = null;
let pending = null;
let stopTimer = 0;

const live = () => stream?.getVideoTracks().some(t => t.readyState === 'live');

export async function acquireCamera() {
  clearTimeout(stopTimer);
  if (live()) return stream;
  pending ??= navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  }).finally(() => { pending = null; });
  stream = await pending;
  return stream;
}

/** Kamera nach einer Wartezeit ausschalten (wird abgebrochen, wenn sie vorher wieder gebraucht wird). */
export function releaseCamera(ms = 2 * 60 * 1000) {
  clearTimeout(stopTimer);
  stopTimer = setTimeout(stopCamera, ms);
}

export function stopCamera() {
  clearTimeout(stopTimer);
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && stream) releaseCamera(60 * 1000);
});
