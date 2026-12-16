# Ghostline – Konzept

Nachzeichen-App für die Kinder (8 und 11), ohne Werbung und ohne Abo. Das Handy liegt auf einem Glas über
dem Blatt, die Kamera zeigt das Papier, darüber liegt die Vorlage. Gezeichnet wird auf echtem Papier.

| Thema | Entscheidung |
|---|---|
| Plattform | Web-App (PWA), installierbar, zuerst Android, später auch iPad, offline nutzbar |
| Stil | hell, warm und freundlich, runde Knöpfe, Pastellkarten; keine Erklärtexte, nicht kindlich |
| Anzeige | **immer das ganze Bild** (keine Schritte, keine Einzelstriche – Entscheidung vom 2026-12-16) |
| Aufbau | Vorlage mit Fingern verschieben/zoomen/drehen, Doppeltipp zentriert, Schloss hält sie fest (und Belichtung/Schärfe gleich mit); Deutlichkeit, Farbe, Licht |
| Eigene Bilder | Bild wird 1:1 übernommen, Weiß wird durchsichtig, Ränder abgeschnitten (bis 1800 px). Keine Umwandlung in Linien, damit detailreiche Ausmalbilder vollständig bleiben |
| Bilder finden | Galerie-Import; später Pixabay-Suche (SafeSearch) und Teilen aus Chrome |
| Speicher | nur auf dem Gerät (IndexedDB), Teilen per Export/Import-Datei |
| Ergebnis | Foto am Ende, optional Zeitraffer-Video, „Meine Bilder“ |
| Eingebaute Vorlagen | eigene Linienzeichnungen in drei Schwierigkeitsstufen; schwierige Bilder kommen vor allem über Import und Suche |
| Hosting | GitHub Pages, öffentliches Repo `doerschmidt/ghostline`, Push = live |

## Stufen

1. **Spielbar** (fertig): Kamera + Vorlage, Ausrichten/Festhalten, 10 Vorlagen, eigene Bilder importieren, installierbar
2. **Suchen & festhalten:** Pixabay-Suche (Schlüssel kommt vom Vater), Teilen aus Chrome, Foto, Zeitraffer, „Meine Bilder“
3. **Vollständig:** Export/Import von Vorlagen, mehr und schwierigere eigene Vorlagen, Feinschliff

## Stand (2026-12-16)

Live unter <https://doerschmidt.github.io/ghostline/>. Umgebaut auf „nur ganzes Bild“ und freundliches Design;
Import mit einem detailreichen Ausmalbild getestet (alle Details bleiben). Noch nicht am echten Handy mit Kamera,
Licht, Zwei-Finger-Gesten und Offline-Modus getestet.
