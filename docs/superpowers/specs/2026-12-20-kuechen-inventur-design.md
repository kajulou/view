# Küchen-Inventur – Design

Stand: 20.12.2026 · Design-Entwürfe: https://claude.ai/artifact/E7AKpmRibzodBNmjH4WEhS (Stil A + zweite Reihe)

## Wozu

Eine kleine private iPhone-App für eine Person: Was ist in meiner Küche, wie viel ist es wert, ein paar Notizen und ein einfaches Geld-Heft. So simpel wie möglich, elegant und modern im Apple-Stil.

## Ziele

- Produkte erfassen: Name, Foto, Beschreibung (optional), Menge mit Komma, Einheit, Preis, Kategorie.
- Produkte nach Kategorien geordnet sehen; Kategorien selbst anlegen, umbenennen, löschen.
- Menge schnell mit − / + ändern, ohne das Produkt zu öffnen.
- Warenwert automatisch aus Menge × Preis.
- Notizen wie Apple Notizen.
- Geld: Einkauf und eine freie Spalte (Einträge mit Summe), dazu „Manuell“ (zwei Zahlen speichern, nichts ausrechnen), Taschenrechner.
- Archiv und Löschen für Produkte und Notizen.
- Läuft auf dem iPhone vom Home-Bildschirm aus, im Vollbild, auch ohne Internet.

## Nicht-Ziele

- Mehrere Nutzer, Sync, Konten, Cloud.
- Barcode-Scan, Ablaufdaten, Benachrichtigungen, Einkaufslisten-Automatik.
- App Store.

## Anti-Ziele (wäre ein Fehlschlag, auch wenn es technisch läuft)

- Daten gehen verloren (Update, Fehler, Handywechsel).
- Unübersichtlich oder überladen, fühlt sich nicht nach Apple an.

## Rahmenbedingungen

- Nur iPhone, Safari. Nutzer ist am Handy, nicht am PC; gebaut wird auf dem PC des Nutzers.
- Kein Mac → keine native App.
- Hosting: GitHub Pages; der Nutzer hat vermutlich schon ein GitHub-Konto.
- Sprache Deutsch, Zahlen im deutschen Format (Komma, „€“ hinten).

## Wege (Approaches)

1. **Eigene Web-App (PWA) auf GitHub Pages – gewählt.** Icon auf dem Home-Bildschirm, Vollbild, offline, Daten nur auf dem iPhone. Preis: einmal Hosting einrichten, Daten nur lokal → Sicherung nötig.
2. App in Claude (Artefakt mit Datenbank). Null Einrichtung, Daten sicher im Claude-Konto. Abgelehnt: kein eigenes App-Icon, braucht Internet.
3. Native iOS-App. Abgelehnt: braucht Mac und Entwickler-Konto.

Der Nutzer hat Weg 1 gewählt, weil ihm das App-Gefühl wichtig ist.

## Entscheidungen des Nutzers

- **Design-Stil A „Hell & klar“:** heller iOS-Grau-Hintergrund (#F2F2F7), weiße Karten mit großen Rundungen, Akzent Apple-Blau (#007AFF), Schrift wie SF (Inter als Ersatz bzw. Systemschrift). Tab-Leiste unten: Übersicht · Vorrat · Notizen · Geld. Die Entwürfe sind die Vorlage für jeden Bildschirm.
- **Startseite:** Datum, Titel „Meine Küche“, +-Knopf; Karte Warenwert mit Produkte / Kategorien / Einkauf diesen Monat; Kategorie-Kacheln; zuletzt geänderte Produkte.
- **Produkt:** Foto, Name, Kategorie, Menge mit großen − / +, Einheit (g, kg, ml, l, Stück), Preis pro 100 g / 100 ml oder pro Stück, berechneter Wert, Beschreibung.
- **Vorrat:** Suche, Kategorie-Filter, Liste nach Kategorie gruppiert mit Anzahl und Wert, − / + in jeder Zeile.
- **Kategorien:** frei anlegbar; Startkategorien Kühlschrank, Vorrat, Gewürze, Getränke.
- **Notizen:** wie Apple Notizen – Suche, Angeheftet, nach Monat gruppiert, Stift-Knopf für neue Notiz.
- **Geld:**
  - Oben Warenwert (automatisch).
  - Umschalter **Einkauf | Budget | Manuell**. „Budget“ ist eine freie Spalte, Name änderbar.
  - **Einkauf = Gruppen:** Liste von Einkauf-Gruppen (Name frei, z. B. „Einkauf 27.08.“, Erstell-Datum automatisch), je Karte Anzahl Sachen und Summe. Knopf „Neue Gruppe“. In einer Gruppe: Sache + Betrag eintragen → Eintrag zeigt „hinzugefügt 29.08.“; Summe der Gruppe oben. Gruppen archivieren und löschen (Wischen oder Knöpfe in der Gruppe); einzelne Sachen löschen per Wischen.
  - Budget: Einträge mit Betrag, Datum automatisch, Notiz optional; Summe; Löschen per Wischen.
  - **Manuell:** zwei Felder nebeneinander (Zahl 1, Zahl 2), Speichern; Anzeige „120,00 € – 45,50 €“ und darunter „Freitag, 18.12.“. **Es wird nichts ausgerechnet.** Darunter ein kleiner Rechner.
  - Großer Taschenrechner über Knopf oben rechts.
- **Archiv & Löschen:** Wischen nach links zeigt Archiv (orange) und Löschen (rot), bei Produkten und Notizen. Archiv-Bildschirm mit Produkte | Notizen, Zurückholen, endgültig löschen, Archiv leeren.

## Vorschläge von mir (vom Nutzer nicht widersprochen)

- Archivierte Produkte zählen nicht zum Warenwert.
- Endgültiges Löschen fragt einmal nach.
- Sicherung: Daten als Datei exportieren und wieder importieren (Schutz bei Handywechsel/-verlust).

## Technik (meine Wahl, Nutzer hat das „Wie“ abgegeben)

- Reines HTML/CSS/JavaScript ohne Build-Schritt; eine Seite, Bildschirme per Tab-Wechsel.
- Speicher: IndexedDB (Fotos als verkleinerte JPEGs, ~1000 px). localStorage reicht für Fotos nicht.
- `navigator.storage.persist()` anfragen; als Home-Bildschirm-App löscht iOS die Daten nicht nach Inaktivität.
- Web-App-Manifest, Apple-Touch-Icon, Service Worker für Offline-Betrieb.
- Foto: `<input type="file" accept="image/*">` – iOS bietet Kamera und Mediathek an.
- Hosting: öffentliches GitHub-Repository mit GitHub Pages. Der Code ist öffentlich, die Daten nie (sie liegen nur auf dem iPhone).

## Wert-Rechnung

- g/kg → Preis pro 100 g; ml/l → Preis pro 100 ml; Stück → Preis pro Stück.
- Wert = Menge in g bzw. ml ÷ 100 × Preis, bzw. Stückzahl × Preis. kg und l werden × 1000 umgerechnet.
- Warenwert = Summe aller nicht archivierten Produkte. Anzeige auf 2 Stellen gerundet.

## Weitere Entscheidungen von mir (nach Builder-Check)

- **Sicherung:** Einstellungen → „Sicherung erstellen“ erzeugt eine JSON-Datei (Fotos als Base64) und öffnet das iOS-Teilen-Menü (`navigator.share` mit Datei, sonst Download) → in „Dateien“/iCloud sichern. „Sicherung laden“ per Datei-Auswahl ersetzt alle Daten nach Rückfrage. Die Startseite zeigt einen dezenten Hinweis, wenn die letzte Sicherung über 14 Tage alt ist.
- **Updates:** Datenbank-Schema hat ab Tag 1 eine Versionsnummer mit Migrationen. Service Worker: bei neuer Version Hinweis „Neue Version – neu laden“, nie stilles Löschen.
- **Erster Start in Safari:** Hinweis-Seite „Zum Home-Bildschirm hinzufügen“ (Home-Bildschirm-App und Safari haben getrennte Speicher). Weiter-Knopf erlaubt trotzdem die Nutzung.
- **Geld-Einträge** (Sachen in einer Gruppe, Budget, Manuell) werden nur gelöscht, nicht archiviert; ganze Einkauf-Gruppen lassen sich archivieren (Archiv bekommt den Reiter „Einkäufe“, Archiv-Knopf auch im Geld-Bereich). Manuell behält alle gespeicherten Paare, neueste oben.
- **Einheit wechseln:** Preis-Bezeichnung wechselt mit (pro 100 g / 100 ml / Stück); die eingegebene Zahl bleibt stehen.
- **Kategorie löschen**, die noch Produkte hat: Rückfrage, Produkte landen in „Ohne Kategorie“.
- **Startseite** zeigt statt „Einkauf Dez.“ die Summe des **letzten Einkaufs** (neueste nicht archivierte Gruppe).

## Dem Builder überlassen

- Schrittweite von − / + je Einheit.
- Genaue Animationen, Leerzustände, Formular-Layout für „Produkt hinzufügen/bearbeiten“, Kategorie-Verwaltung, Notiz-Editor (erste Zeile = Titel).
- App-Icon.
