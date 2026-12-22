# LIES MICH – Import in dein Leutkirch-Projekt zu Hause (Antigravity)

Dieses ZIP-Archiv enthält den kompletten, lauffähigen Zwischenstand deines **Steinkuh-Hammer-Minigames** inklusive bereinigtem 3D-Modell, Avatar-Dateien, Simulator und exportiertem Chatverlauf.

---

## Inhalt dieses Pakets

```text
steinkuh-hammer/
├── LIES_MICH.md                 ← Diese Anleitung
├── simulator.html               ← Der komplette 3D-Simulator (Startdatei)
├── cowFractureSystem.js         ← 110 Voronoi-Brocken, 40cm-Trefferzone, Innen-Deckflächen & Physik
├── hammerSystem.js              ← Einhand-Hammer, Aufheben & Vorwärts-Schlaganimation
├── model_low_clean.glb          ← Bereinigte Low-Poly-Steinkuh (ohne Artefakte)
├── clean_glb.py                 ← Python-Tool zum Bereinigen von GLB-Artefakten
├── avatar/                      ← Fabian (fabian_v2.glb), Controller & Mixamo-FBX-Clips
└── docs/
    ├── PROJEKT_KONTEXT.md       ← Kompakte technische Zusammenfassung für Antigravity
    └── CHAT_VERLAUF.md          ← Vollständiger exportierter Chatverlauf aus dem Büro
```

---

## Schritt 1: Assets & Minigame als separaten Zweig ins Leutkirch-Projekt importieren

1. **ZIP entpacken:** Entpacke das ZIP-Archiv auf deinem Heim-Rechner. Du erhältst den Ordner `steinkuh-hammer/`.
2. **In deine Ordnerstruktur kopieren:** Kopiere den gesamten Ordner `steinkuh-hammer/` als eigene Station in dein Leutkirch-Projekt, z. B.:
   ```text
   <Dein-Leutkirch-Projekt>/src/minigames/steinkuh-hammer/
   ```
   *(Tipp: Falls du Git nutzt, kannst du vorher einen eigenen Branch anlegen, z. B. `git checkout -b feature/station-steinkuh-hammer`, damit das Minigame sauber als separater Zweig im Projekt liegt.)*
3. **Optional (Speicher sparen):** Das Paket enthält unter `avatar/` eigene Kopien von `fabian_v2.glb` und den Mixamo-Clips, damit es **sofort eigenständig läuft**. Später kann dir Antigravity die Pfade in `simulator.html` auf deinen zentralen Ordner `assets/models/` umstellen.

---

## Schritt 2: Den Simulator zu Hause in Antigravity laden & starten

Der Simulator ist kein proprietäres „Artefakt“, sondern ganz normaler **HTML/JavaScript/3D-Code** (`simulator.html`).

1. Öffne dein **Leutkirch-Projekt** in der **Antigravity App** (links unter **Projects**).
2. Sobald der Ordner `src/minigames/steinkuh-hammer/` im Projekt liegt, starte einfach deinen normalen lokalen Projekt-Webserver (oder starte im Projektordner kurz im Terminal `python3 -m http.server 8791`).
3. Sag im Antigravity-Chat einfach:
   > *„Starte einen lokalen Server und öffne `src/minigames/steinkuh-hammer/simulator.html` im Browser.“*

**Steuerung im Simulator:**
- `W` / `S` (oder `↑` / `↓`): Vorwärts / Rückwärts laufen
- `A` / `D` (oder `←` / `→`): Links / Rechts drehen
- `E`: Hammer vom Boden aufheben
- `F` oder Linksklick: Mit dem Hammer zuschlagen (Hammerspitze muss in die 40-cm-Zone)
- `C`: Kamera umschalten (`Hinter Fabian` ↔ `Frei`)
- `R`: Steinkuh wieder auf 100 % zusammensetzen
- `🤖 Auto-Demo starten`: Fabian spielt den Ablauf komplett autonom ab

---

## Schritt 3: Den Chatverlauf in deine Antigravity-Seitenleiste bekommen

**Wichtiger technischer Hinweis:** Antigravity synchronisiert lokale Büro-Chats nicht automatisch in die Seitenleiste deines Heim-Rechners (und rohe interne Datenbankdateien zwischen zwei Macs zu kopieren wird nicht empfohlen, da es zu Pfad-Konflikten führt).

**So bekommst du die Konversation sauber und in 10 Sekunden in deine Seitenleiste:**

1. Öffne zu Hause in Antigravity dein **Leutkirch-Projekt** (links unter **Projects**).
2. Klicke auf **New Conversation** (dadurch erscheint sofort ein neuer Eintrag in deiner **Seitenleiste**).
3. Kopiere diesen **Start-Prompt** in den neuen Chat (passe den Pfad an, falls du den Ordner woanders abgelegt hast):

```text
Ich habe mein Steinkuh-Hammer-Minigame aus dem Büro importiert. Bitte lies zuerst diese beiden Dateien ein, um den kompletten Stand und unseren bisherigen Chatverlauf zu kennen:
- @src/minigames/steinkuh-hammer/docs/PROJEKT_KONTEXT.md
- @src/minigames/steinkuh-hammer/docs/CHAT_VERLAUF.md

Schau dir danach kurz @src/minigames/steinkuh-hammer/simulator.html an. Wir möchten das als eigene Minigame-Station in meine Leutkirch-Map integrieren. Sag kurz Bescheid, wenn du alles eingelesen hast!
```

4. **Chat umbenennen:** Klicke in der Seitenleiste auf den neuen Chat und benenne ihn z. B. in **`Station: Steinkuh-Hammer`** um (optional: anpinnen).

Fertig! Ab diesem Moment kennt Antigravity zu Hause den **gesamten Verlauf, alle Entscheidungen und alle Dateien** und du hast das Thema dauerhaft in deiner Seitenleiste.
