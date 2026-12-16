# Ghostline

Nachzeichen-App für Kinder, ohne Werbung und ohne Abo. Das Handy liegt auf einem Glas über dem Blatt,
die Kamera zeigt das Papier, darüber liegt die Vorlage, und die Linien kommen Schritt für Schritt.

Web-App (PWA) ohne Build-Schritt und ohne Abhängigkeiten: reines HTML, CSS und JavaScript-Module.
Entscheidungen und Ausbaustufen stehen in [KONZEPT.md](KONZEPT.md).

## Lokal starten

Kamera und Module brauchen einen Server (nicht `file://`):

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Dann <http://localhost:8765> öffnen. Auf `localhost`/`127.0.0.1` ist der Service Worker absichtlich aus.
Am Handy funktioniert die Kamera nur über HTTPS, also erst nach dem Hochladen auf GitHub Pages.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/app.js` | Einstieg, Router (`#/`, `#/zeichnen/<id>`, `#/import`) |
| `js/library.js` | Übersicht mit Filtern |
| `js/draw.js` | Zeichenansicht: Kamera, Gesten, Modi Schritte/Striche/Alles, Fixieren |
| `js/import.js` | Bild-Import mit Vorschau, Regler „Details“ |
| `js/vectorize.js` | Bild → Linien → Schritte (läuft im Worker `vectorize-worker.js`) |
| `js/templates.js` | Mitgelieferte Vorlagen (Schritte mit Titel, ein Pfad = ein Strich) |
| `js/store.js` | IndexedDB für eigene Vorlagen, localStorage für Einstellungen |
| `sw.js` | Offline-Cache; **bei jeder Dateiänderung `VERSION` hochzählen** |

## Werkzeuge

- `node tools/test-vectorize.mjs [aus.svg]`: Selbsttest der Linien-Umwandlung
- `node tools/make-icons.mjs`: App-Symbole neu erzeugen
- `tools/vorlagen.html` (über den lokalen Server): alle Vorlagen mit farbigen Schritten prüfen, `?id=fuchs` für eine einzelne

## Neue Vorlage hinzufügen

In `js/templates.js` einen Eintrag `T(id, name, kategorie, schwierigkeit, breite, höhe, [[schritt, pfad, …], …])`
ergänzen. Erst die groben Formen, dann die Details; jeder Pfad soll ein Strich sein, den man in einem Zug zieht.
Mit `tools/vorlagen.html?id=<id>` prüfen.
