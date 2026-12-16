# Ghostline – Konzept

Nachzeichen-App für die Kinder (8 und 11), ohne Werbung und ohne Abo. Das Handy liegt auf einem Glas über
dem Blatt, die Kamera zeigt das Papier, darüber liegt die Vorlage. Gezeichnet wird auf echtem Papier.

| Thema | Entscheidung |
|---|---|
| Plattform | Web-App (PWA), installierbar, zuerst Android, später auch iPad, offline nutzbar |
| Stil | dunkel, schlicht, werkzeugartig, nicht kindlich |
| Aufbau | Vorlage von Hand ausrichten und fixieren (Schloss); Kamerabild fixieren, Licht. Blatt-Verfolgung höchstens später |
| Modi | Schritte, einzelne Striche, alles; Deckkraft, Zurück |
| Neue Bilder | Galerie-Import mit automatischer Linien-Umwandlung (Regler „Details“), Pixabay-Suche (SafeSearch), Teilen aus Chrome, eigene Vorlagen zeichnen |
| Speicher | nur auf dem Gerät (IndexedDB), Teilen per Export/Import-Datei |
| Ergebnis | Foto am Ende, optional Zeitraffer-Video, „Meine Bilder“ |
| Grundsammlung | etwa 30 eigene Vorlagen mit benannten Schritten, drei Schwierigkeitsstufen |
| Hosting | GitHub Pages, öffentliches Repo `doerschmidt/ghostline` |

## Stufen

1. **Spielbar:** Kamera + Vorlage, Ausrichten/Fixieren, drei Modi, 10 Vorlagen, Galerie-Import mit Umwandlung, installierbar
2. **Suchen & festhalten:** Pixabay-Suche (Schlüssel kommt vom Vater), Share Target, Foto, Zeitraffer, „Meine Bilder“
3. **Vollständig:** Vorlagen selbst zeichnen, Export/Import, restliche ~20 Vorlagen, Feinschliff

## Stand (2026-12-16)

Stufe 1 gebaut und im Browser getestet (ohne echte Kamera, die ist im Test-Browser gesperrt):
Übersicht, Zeichenansicht (Blättern, Striche-Modus, Verschieben, Schloss, Fertig-Bildschirm), Import mit
Umwandlung und Speichern, Manifest, Service Worker, Symbole. Live seit 2026-12-16 unter
<https://doerschmidt.github.io/ghostline/> (GitHub Pages aus `main`, Push = live). Noch nicht am echten Handy
mit Kamera, Licht, „Bild fixieren“, Zwei-Finger-Gesten und Offline-Modus getestet.
