# LIES MICH – Import in dein Leutkirch-Projekt zu Hause (Antigravity)

Dieses ZIP-Archiv enthält den kompletten, eigenständig lauffähigen Zwischenstand deiner **Dönerladen-Station („Bavaria Kebab“)** inklusive Fabian-Avatar, Markus-Söder-3D-Modell (mit Türkei-Krawatte), drehendem Döner- und Weißwurst-Spieß sowie Sprachdialog.

---

## Inhalt dieses Pakets

```text
doenerladen-soeder/
├── LIES_MICH.md               ← Diese Anleitung
├── doener_laden.html          ← Komplette 3D-Szene (Startdatei)
├── doenerShopSystem.js        ← Bavaria Kebab, autom. Tür, Theke, Dönerspieß, Weißwurst-Spieß & Kollisionen
├── doenerVendorSystem.js      ← Verkäufer-Modul: Umschalter Dummy ↔ Söder (inkl. Türkei-Krawatte)
├── voiceDialogSystem.js       ← Sprachdialog (Web Speech API, tiefe männliche Stimme, Freistil/Random)
├── avatar/                    ← Fabian (fabian_v2.glb), Söder (soeder.glb), Controller & Mixamo-FBX-Clips
└── docs/
    ├── PROJEKT_KONTEXT.md     ← Kompakte technische Zusammenfassung für Antigravity zu Hause
    └── CHAT_VERLAUF.md        ← Vollständiger exportierter Chatverlauf aus dieser Sitzung
```

---

## Schritt 1: Station ins Leutkirch-Projekt importieren

1. **ZIP entpacken:** Entpacke `Doenerladen-Soeder-Station_Leutkirch.zip` auf deinem Heim-Rechner. Du erhältst den Ordner `doenerladen-soeder/`.
2. **In deine Ordnerstruktur kopieren:** Kopiere den Ordner als eigene Station in dein Leutkirch-Projekt, z. B.:
   ```text
   <Dein-Leutkirch-Projekt>/src/minigames/doenerladen-soeder/
   ```
3. **Eigenständig lauffähig:** Der Ordner enthält eigene Kopien von `fabian_v2.glb`, `soeder.glb` und den Mixamo-Clips unter `avatar/`, sodass die Szene **sofort ohne Anpassungen läuft**. Später kannst du die Pfade für Fabian auf deinen zentralen Asset-Ordner umstellen.

---

## Schritt 2: Lokal starten (am besten in Chrome oder Safari)

1. Starte im Projektordner einen lokalen Webserver, z. B.:
   ```bash
   python3 -m http.server 8766 --directory src/minigames/doenerladen-soeder
   ```
2. Öffne **http://localhost:8766/doener_laden.html** direkt in **Google Chrome** oder **Safari** (wichtig für echte Mikrofon-Spracherkennung und deutsche Sprachausgabe; eingebettete Vorschau-Browser blockieren oft `SpeechRecognition`).

**Steuerung & Features:**
- `WASD` / `Pfeiltasten`: Fabian bewegen · `Shift`: Sprint · `Space`: Springen
- **🤖 Auto-Demo: In den Laden:** Fabian geht selbst durch die automatische Tür bis vor die Theke und startet das Gespräch
- **🤖 Dummy / 🥨 Söder:** Sofortiges Umschalten der Figur hinter der Theke
- **`E` / 💬 Gespräch starten:** Startet den Dialog an der Theke
- **`V` / 🎤 Antworten:** Per Mikrofon antworten (alternativ jederzeit per Textfeld oder Antwort-Buttons)
- **🔊 Stimme: An/Aus** & **🔊 Vorlesen:** Deutsche Sprachausgabe (tiefe männliche Stimme)
- **🎥 Kamera: Folge / Frei** & **👨‍🍳 Theken-Blick**

---

## Schritt 3: Den Chatverlauf in deine Antigravity-Seitenleiste bekommen

**Wichtiger technischer Hinweis:** Antigravity synchronisiert lokale Büro-Chats nicht automatisch in die Seitenleiste deines Heim-Rechners (und rohe interne Datenbankdateien zwischen zwei Macs zu kopieren wird nicht empfohlen, da es zu Pfad-Konflikten führt). Deshalb liegt der komplette Chatverlauf sauber exportiert in `docs/CHAT_VERLAUF.md` bei.

**So bekommst du die Konversation sauber und in 10 Sekunden in deine Seitenleiste:**

1. Öffne zu Hause in Antigravity dein **Leutkirch-Projekt** (links unter **Projects**).
2. Klicke auf **New Conversation** (dadurch erscheint sofort ein neuer Eintrag in deiner **Seitenleiste**).
3. Kopiere diesen **Start-Prompt** in den neuen Chat (passe den Pfad an, falls du den Ordner woanders abgelegt hast):

```text
Ich habe meine Dönerladen-Station („Bavaria Kebab“ mit Markus Söder, Weißwurst-Spieß und Sprachdialog) aus dem Büro importiert. Bitte lies zuerst diese Dateien ein, um den kompletten Stand und unseren bisherigen Chatverlauf zu kennen:
- @src/minigames/doenerladen-soeder/LIES_MICH.md
- @src/minigames/doenerladen-soeder/docs/PROJEKT_KONTEXT.md
- @src/minigames/doenerladen-soeder/docs/CHAT_VERLAUF.md

Schau dir danach kurz @src/minigames/doenerladen-soeder/doener_laden.html an. Wir möchten das als eigene Station weiterentwickeln und in meine Leutkirch-Map integrieren. Sag kurz Bescheid, wenn du alles eingelesen hast!
```

4. **Chat umbenennen:** Klicke in der Seitenleiste auf den neuen Chat und benenne ihn z. B. in **`Station: Dönerladen (Söder)`** um (optional: anpinnen).

Fertig! Ab diesem Moment kennt Antigravity zu Hause den **gesamten Chatverlauf, alle Entscheidungen und alle Dateien** und du hast das Thema dauerhaft in deiner Seitenleiste.
