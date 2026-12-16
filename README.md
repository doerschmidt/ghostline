# Ghostline

Nachzeichen-App für Kinder, ohne Werbung und ohne Abo. Das Handy liegt auf einem Glas über dem Blatt,
die Kamera zeigt das Papier, darüber liegt die Vorlage.

Live: <https://doerschmidt.github.io/ghostline/> (GitHub Pages aus `main`, **Push = live**).

Web-App (PWA) ohne Build-Schritt und ohne Abhängigkeiten: reines HTML, CSS und JavaScript-Module.
Entscheidungen und Ausbaustufen stehen in [KONZEPT.md](KONZEPT.md).

## Lokal starten

Kamera und Module brauchen einen Server (nicht `file://`):

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Dann <http://localhost:8765> öffnen. Auf `localhost`/`127.0.0.1` ist der Service Worker absichtlich aus.
Am Handy funktioniert die Kamera nur über HTTPS, also auf der Live-Seite.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/app.js` | Einstieg, Router (`#/`, `#/zeichnen/<id>`, `#/import`) |
| `js/library.js` | Übersicht: Suche (eigene + Pixabay), Zuletzt / Meine / Alle, „+“ für eigene Bilder |
| `js/draw.js` | Zeichenansicht: Gesten, Festhalten, Deutlichkeit, Farbe, Licht |
| `js/photos.js` | Fotos der fertigen Bilder: Großansicht (Foto/Zeitraffer), Teilen, Löschen |
| `js/backup.js` | Sichern & Laden aller eigenen Bilder und Fotos als JSON-Datei |
| `js/timelapse.js` | Zeitraffer: Einzelbilder sammeln, daraus ein Video machen |
| `js/camera.js` | Gemeinsamer Kamera-Zugang, bleibt zwischen Vorlagen an |
| `js/import.js` | Eigenes Bild: zuschneiden, Hintergrund weg, Original (Weiß durchsichtig) oder Linien |
| `js/vectorize.js` | Bild → Linien (läuft im Worker `vectorize-worker.js`) |
| `js/pixabay.js`, `js/config.js` | Bildersuche; der Pixabay-Schlüssel steht (öffentlich) in `config.js` |
| `js/ui.js` | DOM-Helfer, Symbole; Vorlagen werden als CSS-Maske in beliebiger Farbe gezeigt |
| `js/templates.js` | Mitgelieferte Vorlagen als Vektorpfade |
| `js/store.js` | IndexedDB für eigene Bilder, localStorage für Einstellungen |
| `sw.js` | Offline-Cache; **bei jeder Dateiänderung `VERSION` hochzählen** |

## Werkzeuge

- `node tools/make-icons.mjs`: App-Symbole neu erzeugen
- `tools/vorlagen.html` (über den lokalen Server): alle Vorlagen prüfen, `?id=fuchs` für eine einzelne

## Neue Vorlage hinzufügen

In `js/templates.js` einen Eintrag `T(id, name, kategorie, schwierigkeit, breite, höhe, [[teil, pfad, …], …])`
ergänzen und mit `tools/vorlagen.html?id=<id>` prüfen. Nur eigene Zeichnungen, keine bekannten Figuren.
