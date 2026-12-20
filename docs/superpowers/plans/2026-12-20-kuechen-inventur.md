# Küchen-Inventur Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine offline-fähige iPhone-Web-App (PWA) für Küchen-Inventur, Notizen und Geld, im Design „Stil A“, gehostet auf GitHub Pages.

**Architecture:** Eine statische Seite (`app/index.html`) mit ES-Modulen ohne Build-Schritt. Reine Logik (Rechnen, Formatieren, Rechner) liegt in `app/js/logic.js` und wird mit `node --test` getestet; Speicherung in IndexedDB über `app/js/db.js`; jeder Bildschirm ist ein Modul, das HTML in `#view` rendert. Service Worker cached alles für Offline.

**Tech Stack:** HTML, CSS, JavaScript (ES2022-Module), IndexedDB, Service Worker, Node 26 (`node:test`) nur für Tests, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-20-kuechen-inventur-design.md` · Design-Vorlage: https://claude.ai/artifact/E7AKpmRibzodBNmjH4WEhS (Lokale Kopie der Artboards: `docs/design/*.dc.html` – Task 1 kopiert sie hinein.)

## Global Constraints

- Keine Abhängigkeiten, kein Bundler; alles unter `app/` wird 1:1 ausgeliefert.
- UI-Sprache Deutsch. Zahlen deutsch: Komma, Tausenderpunkt, „ €“ hinten (`127,40 €`). Eingaben akzeptieren `,` und `.` als Dezimalzeichen.
- Farben/Maße aus Stil A: Hintergrund `#F2F2F7`, Karten `#FFFFFF` Radius 18–22 px, Text `#1C1C1E`, Grau `#6E6E73`, Linie `#E5E5EA`, Akzent `#007AFF`, Archiv `#FF9500`, Löschen `#FF3B30`. Schrift: `-apple-system, system-ui, Inter, sans-serif`. Titel 34 px / 800.
- Touch-Ziele ≥ 44 px, Eingabefelder 16 px (sonst zoomt iOS).
- Safe-Area: `viewport-fit=cover` + `env(safe-area-inset-*)` für Kopf und Tab-Leiste.
- Einheiten: `g`, `kg`, `ml`, `l`, `stk`. Preisbasis folgt der Einheit: g/kg → pro 100 g, ml/l → pro 100 ml, stk → pro Stück.
- Archivierte Produkte zählen nicht zum Warenwert.
- Jedes endgültige Löschen fragt per eigenem Dialog nach (kein `confirm()`).
- „Manuell“ rechnet nichts aus.
- Datenbank `kueche`, Version 1, Migrationen über `onupgradeneeded` nach Versionsnummer.

## Review Focus

1. Eingabe „1,5“, „1.5“, „ 2 “, leer, „abc“ in Menge/Preis/Betrag → Komma-Zahl korrekt, leer/ungültig wird abgelehnt, nie `NaN` in der Anzeige. (Test in Task 1: `parseDecimal`.)
2. Menge per − unter 0 → bleibt bei 0. (Test in Task 1: `stepQty`.)
3. Foto vom iPhone (HEIC/großes JPEG, 12 MP) → wird auf ≤ 1000 px JPEG verkleinert gespeichert; Speicher läuft nicht voll. (Manuelle Prüfung in Task 4.)
4. Sicherung laden mit kaputter/fremder Datei → Fehlermeldung, bestehende Daten bleiben unverändert. (Test in Task 9: `validateBackup`.)
5. Neue App-Version, während Daten existieren → Daten bleiben, Hinweis „Neue Version – neu laden“. (Manuelle Prüfung in Task 10.)

---

### Task 1: Grundgerüst und reine Logik

**Files:**
- Create: `.gitignore`, `package.json` (nur `"type":"module"` und `"scripts":{"test":"node --test"}`), `app/js/logic.js`, `tests/logic.test.js`, `docs/design/` (die `.dc.html`-Artboards aus der Design-Fläche als Referenz)

**Interfaces – Produces (`app/js/logic.js`):**
- `parseDecimal(s: string) -> number | null` (trim; `.` als Tausenderpunkt nur wenn zusätzlich `,` vorkommt; sonst `.` oder `,` als Dezimal; ungültig/leer → `null`)
- `formatEUR(n: number) -> string` → `"1.234,50 €"`
- `formatNumber(n: number, maxDigits = 2) -> string` → `"1,5"`
- `basisLabel(unit) -> "pro 100 g" | "pro 100 ml" | "pro Stück"`
- `unitLabel(unit) -> "g"|"kg"|"ml"|"l"|"Stk"`
- `productValue({qty, unit, price}) -> number` (gerundet auf Cent)
- `stockValue(products) -> number` (ohne `archived`)
- `stepFor(unit) -> number` (g/ml: 50, kg/l: 0.1, stk: 1)
- `stepQty(qty, unit, dir: 1|-1) -> number` (nie < 0, auf 3 Nachkommastellen gerundet)
- `calcExpr(s: string) -> number | null` (Tokens `0-9 , + − × ÷`, Punkt vor Strich, Ergebnis auf 2 Stellen, Division durch 0 / unvollständig → `null`)
- `dayLabel(date) -> "Freitag, 18.12."`, `shortDate(date) -> "18.12."`
- `groupSum(items) -> number`

- [ ] **Step 1:** `git init`, Dateien anlegen, Artboards nach `docs/design/` kopieren.
- [ ] **Step 2: Tests schreiben** (`tests/logic.test.js`, `node:test` + `node:assert/strict`):
  - `parseDecimal`: `"1,5"→1.5`, `"1.5"→1.5`, `" 2 "→2`, `"1.234,5"→1234.5`, `""→null`, `"abc"→null`
  - `formatEUR(1234.5)` → `"1.234,50 €"`; `formatEUR(0)` → `"0,00 €"`
  - `productValue({qty:1.5, unit:"kg", price:0.09})` → `1.35`; `({qty:2, unit:"l", price:0.11})` → `2.2`; `({qty:250, unit:"g", price:0.92})` → `2.3`; `({qty:2, unit:"stk", price:0.79})` → `1.58`
  - `stockValue` ignoriert `archived:true`
  - `stepQty(0.05,"kg",-1)` → `0`; `stepQty(1.5,"kg",1)` → `1.6`; `stepQty(0,"stk",-1)` → `0`
  - `calcExpr`: `"2+3×4"→14`, `"10−4−3"→3`, `"12,5÷2"→6.25`, `"1÷0"→null`, `"5+"→null`, `"120−45,5"→74.5`
  - `dayLabel(new Date(2026,11,18))` → `"Freitag, 18.12."`
- [ ] **Step 3:** `npm test` → FAIL (Modul fehlt).
- [ ] **Step 4:** `logic.js` implementieren (`toLocaleString('de-DE')` für Format; `calcExpr` wie im Design-Artboard `Geld.dc.html`).
- [ ] **Step 5:** `npm test` → alle PASS.
- [ ] **Step 6:** Commit `feat: Grundgerüst und Rechen-Logik`.

### Task 2: Datenbank

**Files:** Create `app/js/db.js`

**Interfaces – Produces:**
- Stores (keyPath `id`, `id = crypto.randomUUID()`): `categories {id,name,order}`, `products {id,name,categoryId|null,qty,unit,price,description,photo:Blob|null,archived,updatedAt}`, `notes {id,text,pinned,archived,updatedAt}` (Titel = erste Zeile), `groups {id,name,createdAt,archived}`, `groupItems {id,groupId,what,amount,addedAt}` (Index `groupId`), `budget {id,amount,note,date}`, `manual {id,a,b,date}`, `meta {key,value}` (keyPath `key`; Schlüssel `budgetName`, `lastBackup`, `installHintSeen`)
- `openDB() -> Promise<IDBDatabase>`; beim ersten Anlegen Startkategorien Kühlschrank, Vorrat, Gewürze, Getränke (order 0–3), `budgetName = "Budget"`
- `all(store) -> Promise<object[]>`, `get(store,id)`, `put(store,obj) -> obj` (setzt `updatedAt` bei products/notes), `del(store,id)`, `byIndex(store,index,value)`, `getMeta(key)`, `setMeta(key,value)`, `clearAll()`, `persist()` (ruft `navigator.storage.persist()`)
- `deleteGroup(id)` löscht auch ihre `groupItems`; `deleteCategory(id)` setzt `categoryId=null` bei deren Produkten.

- [ ] **Step 1:** `db.js` schreiben.
- [ ] **Step 2: Prüfen im Browser** (`npx --yes http-server app -p 8080` oder Preview-Server): In der Konsole `put/all/del` je Store ausführen, Seite neu laden → Daten noch da; `deleteCategory` → Produkt hat `categoryId === null`.
- [ ] **Step 3:** Commit `feat: IndexedDB-Speicher`.

### Task 3: App-Hülle und gemeinsame Bausteine

**Files:** Create `app/index.html`, `app/styles.css`, `app/js/app.js`, `app/js/ui.js`

**Interfaces – Produces (`ui.js`):**
- `h(strings, ...vals)` Tagged Template, escaped Werte (Schutz gegen HTML in Namen/Notizen)
- `swipeRow(innerHtml, {id, kind}) -> string` + `initSwipe(root, onAction(kind,id,action))`; Wischen nach links öffnet Aktionen `archive` (orange) / `delete` (rot), 148 px; Tippen anderswo schließt.
- `confirmDialog({title, text, okLabel, danger}) -> Promise<boolean>`
- `sheet(html) -> {el, close()}` (Bottom-Sheet für Formulare)
- `toast(text)`
- Router (`app.js`): Hash `#start`, `#vorrat`, `#produkt-<id>`, `#notizen`, `#notiz-<id>`, `#geld`, `#einkauf-<id>`, `#archiv`, `#rechner`, `#einstellungen`; jede Bildschirm-Datei exportiert `render(el, param)`. Tab-Leiste: Übersicht · Vorrat · Notizen · Geld (Icons wie im Design).
- `styles.css` enthält die Tokens aus Global Constraints und die Grundklassen `.card`, `.list`, `.row`, `.btn`, `.btn-round`, `.seg` (Umschalter), `.title`, `.muted`.

- [ ] **Step 1:** Dateien schreiben; Bildschirm-Module als Platzhalter (`render` zeigt Titel).
- [ ] **Step 2: Prüfen** im Browser bei 390×844: Tabs wechseln, Hash ändert sich, Zurück-Taste funktioniert; Swipe mit Maus-Drag zeigt Aktionen; `h` escaped `<b>` als Text.
- [ ] **Step 3:** Commit `feat: App-Hülle, Navigation, Bausteine`.

### Task 4: Vorrat, Produkt und Kategorien

**Files:** Create `app/js/screens/vorrat.js`, `app/js/screens/produkt.js`, `app/js/photo.js`

**Interfaces:** Consumes `db.js`, `logic.js`, `ui.js`. Produces `resizePhoto(file) -> Promise<Blob>` (Canvas, längste Seite ≤ 1000 px, JPEG 0.8).

- Vorrat wie `Vorrat.dc.html`: Suche (Name/Beschreibung, sofort), Filter-Chips „Alle“ + Kategorien, Gruppen je Kategorie mit „Anzahl · Wert“, „Ohne Kategorie“ zuletzt, Zeile mit Foto-Thumbnail, Preis-Zeile, −/+ (`stepQty`), Wischen → archivieren/löschen (Rückfrage). Knöpfe oben: Archiv, +.
- Produkt wie `Produkt.dc.html`; „Bearbeiten“ und „+“ öffnen ein Sheet-Formular: Name (Pflicht), Foto (`<input type=file accept="image/*">`), Kategorie (Auswahl + „Neue Kategorie…“), Menge, Einheit (Segment g/kg/ml/l/Stk), Preis mit Label `basisLabel(unit)`, Beschreibung. Wert-Zeile = `productValue`.
- Kategorien verwalten (aus Vorrat „Kategorien bearbeiten“): umbenennen, löschen (Rückfrage, Produkte → „Ohne Kategorie“), neu.

- [ ] **Step 1:** Bildschirme schreiben.
- [ ] **Step 2: Prüfen:** Produkt „Mehl“, 1,5 kg, 0,09 → Wert `1,35 €`; − bis 0 bleibt 0; Foto eines großen Bildes → gespeichertes Blob < 400 KB; Kategorie mit Produkt löschen → Produkt unter „Ohne Kategorie“; archivieren → verschwindet aus Vorrat.
- [ ] **Step 3:** Commit `feat: Vorrat, Produkt, Kategorien`.

### Task 5: Startseite

**Files:** Create `app/js/screens/start.js`

- Wie `Main.dc.html`: Datum (`dayLabel` mit Monatsnamen: „Sonntag, 20. Dezember“), „Meine Küche“, +; Karte Warenwert (`stockValue`) mit Produkte / Kategorien / Letzter Einkauf (Summe neueste nicht archivierte Gruppe, sonst „–“); Kategorie-Kacheln (Anzahl · Wert, Tippen → Vorrat gefiltert); „Zuletzt geändert“ (3 neueste Produkte nach `updatedAt`); Sicherungs-Hinweis, wenn `lastBackup` fehlt oder > 14 Tage und mindestens 1 Produkt existiert; Zahnrad → `#einstellungen`.

- [ ] **Step 1:** Schreiben. **Step 2: Prüfen:** Werte stimmen mit Vorrat überein; leere App zeigt freundlichen Leerzustand. **Step 3:** Commit `feat: Startseite`.

### Task 6: Notizen

**Files:** Create `app/js/screens/notizen.js`

- Wie `Notizen.dc.html`: Suche, „Angeheftet“, dann nach Monat gruppiert (neueste zuerst), Zeile = erste Zeile fett + Datum + Vorschau; Stift-Knopf → neue Notiz. Editor (`#notiz-<id>`): eine `textarea` im Vollbild, speichert beim Tippen (debounce 400 ms), leere Notiz beim Verlassen löschen; Menü: Anheften, Archivieren, Löschen. Wischen → archivieren/löschen.

- [ ] **Step 1:** Schreiben. **Step 2: Prüfen:** Notiz schreiben, App neu laden → Text da; anheften → oben. **Step 3:** Commit `feat: Notizen`.

### Task 7: Geld und Taschenrechner

**Files:** Create `app/js/screens/geld.js`, `app/js/screens/einkauf.js`, `app/js/screens/rechner.js`, `app/js/calcpad.js`

**Interfaces – Produces:** `calcPad(el, {size: "small"|"large"})` (Tastatur und Anzeige aus `Geld.dc.html`/`Rechner.dc.html`, nutzt `calcExpr`).

- Geld wie `Geld.dc.html`: Warenwert-Karte; Knöpfe Archiv + Rechner; Umschalter Einkauf | {budgetName} | Manuell (Budget-Name per langem Druck/„Umbenennen“ änderbar).
  - Einkauf: Gruppen-Karten (Name, „N Sachen · erstellt TT.MM.“, Summe), „Neue Gruppe“ (Sheet: Name, Vorschlag `Einkauf TT.MM.`), Wischen → archivieren/löschen.
  - `einkauf.js` (`#einkauf-<id>`) wie `Einkauf.dc.html`: Summe, Felder Sache + Betrag, Hinzufügen → `addedAt = now`, Liste „hinzugefügt TT.MM.“, Sache wischen → löschen; unten Archivieren / Gruppe löschen; Name antippen → umbenennen.
  - Budget: Liste Betrag/Notiz/Datum mit Summe, „Betrag eintragen“, Wischen → löschen.
  - Manuell: Zahl 1 / Zahl 2, Speichern (beide Pflicht), Liste „120,00 € – 45,50 €“ + `dayLabel`, Wischen → löschen; darunter `calcPad(size:"small")`.
- Rechner (`#rechner`): `calcPad(size:"large")`, „Fertig“ → zurück.

- [ ] **Step 1:** Schreiben. **Step 2: Prüfen:** Gruppe anlegen, 34,50 + 6,80 → Summe `41,30 €`; Manuell speichert ohne Rechnung; Rechner `2+3×4 = 14`. **Step 3:** Commit `feat: Geld, Einkauf-Gruppen, Rechner`.

### Task 8: Archiv

**Files:** Create `app/js/screens/archiv.js`

- Wie `Archiv.dc.html`: Umschalter Produkte | Notizen | Einkäufe, Hinweistext je Reiter, Zeile mit „Zurückholen“ und Löschen (Rückfrage), „Archiv leeren“ (Rückfrage, nur aktueller Reiter). Zurück-Link je nach Herkunft.

- [ ] **Step 1:** Schreiben. **Step 2: Prüfen:** archiviertes Produkt zurückholen → wieder im Vorrat und im Warenwert. **Step 3:** Commit `feat: Archiv`.

### Task 9: Einstellungen, Sicherung, Installations-Hinweis

**Files:** Create `app/js/backup.js`, `app/js/screens/einstellungen.js`, `tests/backup.test.js`

**Interfaces – Produces:** `exportData() -> Promise<Blob>` (JSON `{app:"kueche", version:1, exportedAt, stores:{...}}`, Fotos als Data-URL), `validateBackup(obj) -> string|null` (Fehlertext oder `null`), `importData(file) -> Promise<void>` (validiert zuerst, ersetzt erst dann alles in einer Transaktion).

- [ ] **Step 1: Test** `validateBackup`: `{}` → Fehler; `{app:"x"}` → Fehler; gültiges Objekt mit allen Stores als Arrays → `null`; `version: 2` → Fehler „Sicherung ist neuer als die App“.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** Implementieren. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Einstellungen: „Sicherung erstellen“ (`navigator.share({files})`, sonst Download; setzt `lastBackup`), „Sicherung laden“ (Rückfrage „Alle aktuellen Daten werden ersetzt“), Budget-Spalte umbenennen, Version.
- [ ] **Step 6:** Installations-Hinweis: wenn nicht `navigator.standalone` und `installHintSeen` leer → Vollbild-Hinweis „Tippe auf Teilen → Zum Home-Bildschirm“ mit „Trotzdem weiter“. `persist()` beim Start aufrufen.
- [ ] **Step 7: Prüfen:** Export → Daten löschen → Import → alles wieder da inkl. Fotos; kaputte Datei → Meldung, Daten unverändert. **Step 8:** Commit `feat: Sicherung und Einstellungen`.

### Task 10: PWA (offline, Icon, Updates)

**Files:** Create `app/manifest.webmanifest`, `app/sw.js`, `app/icons/icon-180.png`, `icon-192.png`, `icon-512.png`; Modify `app/index.html` (Meta-Tags `apple-mobile-web-app-capable`, `apple-touch-icon`, `theme-color #F2F2F7`), `app/js/app.js` (SW registrieren)

- Icon: weißes abgerundetes Quadrat-Motiv in `#007AFF` (Topf/Glas-Silhouette), per Canvas-Skript oder SVG→PNG erzeugt.
- `sw.js`: Cache-Name `kueche-v<VERSION>`; alle Dateien beim Install cachen; Cache-first; alte Caches beim Activate löschen. Neue Version wartet → App zeigt Leiste „Neue Version – neu laden“ → `skipWaiting` + reload. Der SW fasst IndexedDB nie an.

- [ ] **Step 1:** Schreiben. **Step 2: Prüfen:** Lighthouse/DevTools „installierbar“; offline (Netz aus) lädt App; VERSION erhöhen → Update-Leiste erscheint, Daten bleiben. **Step 3:** Commit `feat: Offline und Installierbarkeit`.

### Task 11: Veröffentlichen auf GitHub Pages

- [ ] **Step 1:** `gh` installieren (`winget install GitHub.cli`), `gh auth login --web` im Geräte-Modus: Code wird angezeigt, Nutzer bestätigt ihn am Handy auf github.com/login/device. (Claude gibt keine Passwörter oder Tokens ein.)
- [ ] **Step 2:** Nutzer bestätigt Repo-Name (Vorschlag `kueche`) und dass es öffentlich sein darf (nur Code, keine Daten).
- [ ] **Step 3:** `gh repo create kueche --public --source . --push`; Pages aus Branch `main`, Ordner per GitHub-Action oder `docs`-freier Variante: Workflow `.github/workflows/pages.yml`, der `app/` als Pages-Artefakt hochlädt.
- [ ] **Step 4: Prüfen:** URL öffnen, App lädt; Nutzer fügt sie am iPhone zum Home-Bildschirm hinzu.
- [ ] **Step 5:** Commit + Push.
