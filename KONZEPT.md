# Ghostline – Konzept

Nachzeichen-App für die Kinder (8 und 11), ohne Werbung und ohne Abo. Das Handy liegt auf einem Glas über
dem Blatt, die Kamera zeigt das Papier, darüber liegt die Vorlage. Gezeichnet wird auf echtem Papier.

| Thema | Entscheidung |
|---|---|
| Plattform | Web-App (PWA), installierbar, zuerst Android, später auch iPad, offline nutzbar |
| Stil | hell und freundlich, neutraler hellgrauer Grund mit weißen Karten, Indigo-Violett nur für Knöpfe und Akzente (kein Orange, kein Lila auf Lila, keine bunten Kachelfarben), runde Knöpfe; keine Erklärtexte, nicht kindlich |
| Anzeige | **immer das ganze Bild**, kein Strich-für-Strich (Entscheidung vom 2026-12-16) |
| Übersicht | Suche oben, Reiter Zuletzt / Meine / Alle (keine Schwierigkeitsstufen) |
| Suche | eigene Vorlagen nach Name + Pixabay („Aus dem Internet“, SafeSearch, Suchwort + „ausmalbild“; Treffer ohne das Suchwort in den Schlagwörtern werden aussortiert, weil Pixabay unbekannte Wörter ignoriert). Bekannte Figuren (Grinch …) gibt es dort nicht → Knopf „Bei Google suchen“ (SafeSearch), Bild dann an Ghostline teilen |
| Eigene Bilder | Zuschneiden, „Hintergrund weg“ (vom Rand erreichbare ähnliche Farben), dann **Original** (1:1, Weiß durchsichtig) oder **Linien** (automatische Umwandlung, Regler wenig/viel). Fotos starten mit Linien, Ausmalbilder mit Original |
| Zeichnen | verschieben/zoomen/drehen mit Fingern, Doppeltipp zentriert, Schloss hält Vorlage und Belichtung/Schärfe fest; Deutlichkeit, Farbe, Licht |
| Foto am Ende | Kamera-Knopf oben in der Zeichenansicht: Foto vom Blatt ohne Vorlage, Reiter „Fotos“ (nur sichtbar, wenn es welche gibt), Teilen übers Handy-Menü oder Herunterladen |
| Zeitraffer | eigener Knopf oben (Wunsch 2026-12-16, vorher automatisch ans Schloss gekoppelt): ● Aufnehmen → ‖ Pause/weiter, ■ Stopp, Zeitanzeige darunter. Alle 2 s ein Bild vom Blatt (720 px), ab 360 Bildern ausgedünnt. Stopp = Schlussfoto + Video (3–15 s, MP4 wo möglich, sonst WebM), gespeichert in „Fotos“. **Zurück während der Aufnahme zählt als Stopp** (wird im Hintergrund fertig, kurze Meldung). Der Kamera-Knopf macht nur ein Foto |
| Teilen aus anderen Apps | Web Share Target (nur bei installierter App, **nicht auf dem iPhone**): Bild landet über `sw.js` (POST `./teilen`, Cache `ghostline-geteilt`) in „Neues Bild“; nur ein Link → Hinweis, das Bild selbst zu teilen |
| Einfügen | im „+“-Menü („Bild auswählen“ / „Kopiertes Bild einfügen“) und per Strg+V – der Weg fürs iPhone: Bild gedrückt halten → Kopieren → in Ghostline einfügen. Ohne Zwischenablage-Zugriff öffnet „+“ direkt die Bildauswahl |
| Browser-Gesten | Seiten-Zoom (Doppeltipp, zwei Finger), Markieren und Menü bei langem Drücken sind abgeschaltet (CSS + `app.js`), außer in Eingabefeldern |
| Kamera | bleibt beim Wechsel zwischen Vorlagen an (2 min Nachlauf, im Hintergrund 1 min), damit nicht ständig neu gefragt wird |
| Speicher | nur auf dem Gerät (IndexedDB) |
| Sichern & Laden | im Reiter „Meine“: alle eigenen Bilder und Fotos (mit Zeitraffer) als eine JSON-Datei (`backup.js`), teilen oder herunterladen; Laden ergänzt nur, Vorhandenes bleibt |
| Mitgelieferte Vorlagen | 17 eigene Originalmotive (u. a. Mandala, Burg, Leuchtturm, T-Rex). Der Nutzer will keine weiteren selbst gezeichneten Vorlagen (2026-12-16); neue Bilder kommen über Suche, Einfügen und Teilen |
| Hosting | GitHub Pages, öffentliches Repo `doerschmidt/ghostline`, Push = live |

## Stufen

1. **Spielbar** (fertig)
2. **Suchen & festhalten:** Pixabay-Suche, Zuschneiden, Hintergrund weg, Zuletzt, Foto am Ende mit Reiter „Fotos“, Teilen aus anderen Apps, Einfügen, Zeitraffer (fertig)
3. **Vollständig:** Sichern & Laden, 7 neue detailreichere Vorlagen, Einfügen im „+“-Menü (fertig). Weitere eigene Vorlagen sind nicht gewünscht

## Stand (2026-12-16)

Live unter <https://doerschmidt.github.io/ghostline/>. Im Browser getestet: Suche (Pixabay liefert Treffer und
Bilder lassen sich übernehmen), Original/Linien, Zuschneiden, Hintergrund weg, Zuletzt, Reiter Fotos (Ansicht,
Löschen), Empfang geteilter Bilder (nachgestellt), Zeitraffer-Video aus künstlichem Kamerabild, Einfügen (Strg+V und
Knopf mit nachgestellter Zwischenablage), abgefangene Browser-Gesten, „+“-Menü, Sichern → alles löschen → Laden
(inkl. Foto mit Video, kein doppeltes Laden, kaputte Datei abgelehnt). Noch nicht am echten Handy getestet: Kamera,
Foto-Knopf, Zeitraffer mit echter Kamera, Teilen-Menü, Einfügen auf dem iPhone, ob die Kamera-Abfrage seltener
kommt, Play/Pause weg, Licht, Gesten, offline.
