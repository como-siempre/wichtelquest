# Zielbeschreibung: Prozedurale Arcade-Map „Spielzeug-Leutkirch“ + In-Game-Editor

## 1. Kontext & oberste Regel (Bestandsschutz)
Dieses Projekt ist ein browserbasiertes 3D-Spiel in Three.js („Wichtel-Quest“).
**WICHTIG – Nicht kaputtmachen:**
- Bestehende Fahrzeug-Physik (Fahren, Federung, Sprung-Verhalten) muss 100 % intakt bleiben.
- Bestehende Gamepad-/Controller-Steuerung muss unverändert funktionieren.
- Bestehender UI-Layer zum Auswählen und Laden von Fahrzeugen (`caddy-01.glb` etc.) darf nicht gebrochen werden.
- Alle neuen Map- und Editor-Funktionen müssen sauber modular in eigenen JS-Dateien gekapselt werden (z. B. `src/map/` und `src/editor/`).

---

## 2. Zielbild & Visueller Stil („Spielzeug-Leutkirch“)
Wir bauen **kein** fotorealistisches Stadtmodell, sondern eine charmante, reduzierte **Low-Poly-Arcade-Welt** (Stil: *Art of Rally* / Architekturmodell / Mario-Kart-Spielzeugstadt) auf Basis des groben Grundrisses der Leutkircher Altstadt.

### Farb- & Material-Regeln (zentral steuerbar in `src/map/mapConfig.js`)
- **Materialien:** Durchgehend matt (`MeshStandardMaterial` mit `roughness: 0.88`, `metalness: 0.05` – kein Plastikglanz).
- **Kulissen-Häuser (ruhig & entsättigt):**
  - Wände: Zufällig aus 4–5 hellen, warmen Putztönen (`#F4F1EA`, `#EAE4D3`, `#E8DFCA`, `#DFE5DC`, `#EFECE6`).
  - Dächer (Satteldach/Giebel): Warmes Terrakotta/Ziegelrot (`#C86D51`, `#B85D43`) oder helles Schiefergrau (`#6E757C`).
  - Kanten: Dezente Architekturmodell-Kantenlinien via `THREE.EdgesGeometry` (Threshold ~28°, Farbe `#3A3532`, `opacity: 0.18`).
  - Fenster: Einfache, prozedural per HTML5-Canvas generierte Kachel-Textur mit dezenten Fenster-Rechtecken auf den Fassaden.
- **Atmosphäre & Licht:**
  - `HemisphereLight` (helles Himmelblau `#CBE7FF` oben, warmes Gras-/Sandgrau `#9EA88E` unten).
  - Ein `DirectionalLight` als tiefstehende, warme Nachmittagssonne mit weichen Schatten (`PCFSoftShadowMap`).
  - `THREE.Fog` in Horizontfarbe (`#D8ECFA`) für Tiefenwirkung und weichen Kartenrand.
- **Umgebung:** Helle, freundliche Grünflächen (`#9BC472`), sanfte Hügel-Kulisse am Horizont, ein breiter grüner Baumgürtel aus simplen Low-Poly-Bäumen (`InstancedMesh`, Kegel/Kugel auf Stamm) sowie ein stilisiertes blaues Bach-Band (Stadtbach entlang der Unteren Grabenstraße, `#6BAED6`).

---

## 3. Straßen-Layout & Grundriss (Altstadt-Ring Leutkirch)
Die Straßen sind **bewusst breit im Arcade-Maßstab** (mind. 3,5 bis 4 Fahrzeugbreiten), damit Driften, Springen und Überholen Spaß machen.

1. **Blaupausen-Modus (Hilfsebene):**
   - Lade optional die Referenzkarte `assets/ref/karte.gif` als große, flache Textur knapp über dem Boden.
   - Per Taste **`B`** lässt sich diese Blaupause jederzeit ein- und ausblenden (Standard: ausgeblendet, solange die Datei fehlt – kein Absturz, wenn das Bild nicht vorhanden ist!).
2. **Straßennetz (Spline-basiert & parametrisierbar):**
   - **Äußerer Altstadt-Ring:** Geschlossene, leicht D-förmige Rundstrecke (inspiriert von Unterer Grabenstraße / Graben / Altstadtring) als weiche Kurve (`CatmullRomCurve3`).
   - **Marktstraße (Hauptachse):** Breite Querverbindung quer durch den Ring.
   - **Abzweiger zum Stadtrand (Autokino-Platz):** Eine kleine Ausfahrt vom Ring zu einer freien Fläche für das spätere Autokino.
   - **Straßen-Optik:** Dunkles Anthrazit (`#4A4E54`) mit dezenten hellen Randsteinen/Bordsteinen und gestrichelter Mittellinie.
   - **Parameter in `mapConfig.js`:** `roadWidth`, `houseOffsetFromRoad`, `houseDensity`, `treeCount` müssen einfach über Zahlen anpassbar sein.
3. **Prozedurale Kulissen-Häuser:**
   - Platziere ca. 45–60 einfache Low-Poly-Giebelhäuser automatisch entlang der Straßen – **zwingend mit garantiertem Sicherheitsabstand** zur Fahrbahn (keine Häuser auf der Straße!).
   - Jedes Haus hat eine einfache Bounding-Box für die Kollisionserkennung.

---

## 4. Hero-Spots (Markante Leutkirch-Wahrzeichen)
Im Kontrast zur ruhigen Kulisse werden **5 markante Hero-Spots** hervorgehoben (sattere Farben, etwas markantere Low-Poly-Formen und jeweils eine klare Hook-Stelle im Code, um sie später 1:1 durch eigene `.glb`-Modelle zu ersetzen):

1. **Historisches Rathaus** (zentral an der Marktstraße – markante rötliche Fassade + Treppengiebel).
2. **St. Martin Kirche** (Nordost-Bereich – groß, weiß mit hohem Turm und rotem Dach).
3. **Dreifaltigkeitskirche** (Südost-Bereich am Ring – weiß mit spitzem Turm).
4. **Steinkuh-Platz** (kleiner freier Platz als Spot für das spätere Minigame, mit einfachem Low-Poly-Kuh-Platzhalter auf Sockel).
5. **Autokino-Areal** (am Stadtrand – große Kino-Leinwand-Konstruktion, technisch so vorbereitet, dass später eine `THREE.VideoTexture` darauf abgespielt werden kann).

---

## 5. In-Game-Map-Editor (Taste `E`)
Um die Welt kreativ und spielerisch selbst auszustatten, bauen wir einen simplen, robusten Bau-Modus direkt ins Spiel:

- **Umschalten:** Taste **`E`** wechselt zwischen **Fahrmodus** und **Editor-Modus**.
- **Kamera im Editor:** Wechselt auf eine übersichtliche schräge Vogelperspektive (mit WASD / Pfeiltasten verschiebbar, Mausrad zum Zoomen) – beim Verlassen mit `E` springt die Kamera sofort zurück ans Fahrzeug.
- **Objekt-Palette (kompakte Seitenleiste links im Editor-Modus):**
  1. **Stunt-Schanze** (knallgelb/orange gestreift, mit funktionierender Fahr- und Sprung-Kollision!).
  2. **Boost-Pad** (leuchtende Pfeile auf der Straße, gibt beim Überfahren kurz Geschwindigkeitsschub).
  3. **Hindernis / Obstacle** (z. B. Pylonen-Gruppe oder Strohballen, mit Kollision).
  4. **Sammel-Item** (schwebender, rotierender Stern/Coin auf der Strecke – beim Einsammeln kleines visuelles Feedback + einfacher Zähler oben rechts als Vorbereitung fürs Punktesystem).
  5. **Tier-Spawner** (simples Low-Poly-Tier, z. B. Kuh oder Biber, das gemächlich auf einem kurzen Pfad über die Straße läuft und umkehrt).
  6. **NPC-Fahrzeug** (einfaches buntes Low-Poly-Auto, das gemütlich eine Runde auf der äußeren Ring-Spline fährt).
- **Bedienung im Editor:**
  - Linksklick auf Boden/Straße platziert das gewählte Objekt (mit transparenter Vorschau unter dem Mauszeiger).
  - Taste **`R`** dreht das Vorschau-Objekt in 15°-Schritten.
  - Klick auf ein bestehendes Objekt + **`Entf` / `Backspace`** löscht es.
- **Speichern & Laden (JSON):**
  - Button **„Map exportieren (JSON)“** lädt alle platzierten Objekte als `map-objects.json` herunter.
  - Button **„Map importieren (JSON)“** lädt eine lokale JSON-Datei direkt in die Szene.
  - Beim Spielstart prüft das Spiel automatisch, ob `data/map-objects.json` existiert, und lädt die gespeicherten Objekte direkt mit.

---

## 6. Vorgehensweise für den Agenten (Schritt-für-Schritt)
Bitte gehe in dieser Reihenfolge vor und warte nach Schritt 1 auf mein kurzes OK:

1. **Analyse & Plan:** Lies die bestehende Projektstruktur ein, identifiziere, wie Physik, Kollision, Kamera und Game-Loop aktuell funktionieren, und zeige mir deinen kurzen Datei- und Integrationsplan.
2. **Basis-Map & Optik:** Implementiere `mapConfig.js`, Beleuchtung/Nebel, Boden, Straßen-Splines, prozedurale Kulissen-Häuser, Baumgürtel, Stadtbach und die 5 Hero-Spot-Platzhalter.
3. **In-Game-Editor & interaktive Objekte:** Implementiere den `E`-Modus, die Platzierungs-Palette (inkl. funktionierender Schanzen, Boost-Pads, Sammel-Items, laufender Tiere und NPC-Autos) sowie JSON-Export/-Import.
4. **Test & Feinschliff:** Prüfe in der Browser-Konsole auf Fehler, stelle sicher, dass Fahrzeug-Loader, Controller und Sprungphysik einwandfrei laufen, und fasse kurz zusammen, wo ich Parameter (Straßenbreite, Farben, Hero-`.glb`-Pfade) anpassen kann.