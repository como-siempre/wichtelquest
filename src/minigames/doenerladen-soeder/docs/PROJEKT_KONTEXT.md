# Projekt-Kontext – Dönerladen-Station („Bavaria Kebab“)

**Stand:** 21.12.2026 (Zwischenstand / Platzhalter-Paket für die Weiterarbeit zu Hause)  
**Tech-Stack:** Three.js `0.170.0` (ES Modules via Importmap), Web Speech API (`SpeechRecognition` + `speechSynthesis`), GLB + Mixamo FBX (`avatarController.js`, `mixamoRetarget.js`).

---

## 1. Umgesetzte Module & Dateien

| Datei | Aufgabe |
|---|---|
| `doener_laden.html` | Einstiegspunkt, Three.js-Szene, HUD (Auto-Demo, Dummy/Söder-Umschalter, Kamera-Presets, Dialogbox mit Mikrofon, Textfeld, Vorlesen-Button & Antwort-Buttons). |
| `doenerShopSystem.js` | Begehbarer Dönerladen (**Bavaria Kebab**): Außenbereich, Leuchtschild, Schaufenster, automatische Doppeltür, gefliester Innenraum, Menütafel, Theke mit Zutaten-Vitrine & serviertem Döner, **klassischer drehender Dönerspieß** + **zweiter drehender Weißwurst-Dönerspieß** (20 aufgespießte Weißwürste mit Petersilien-Sprenkeln & „WEISSWURST-SPIESS“-Schild), AABB-Kollisionen. |
| `doenerVendorSystem.js` | Verkäufer hinter der Theke mit Live-Umschalter `setVendorType('dummy' \| 'soeder')`:<br>• **Dummy:** Stilisierte Figur mit Kochjacke, blauer Schürze, hoher weißer Kochmütze, großem Dönermesser, Wink-/Schneide-/Mund-Animation.<br>• **Söder (`avatar/soeder.glb`):** Lädt das statische 3D-Modell (`2,08 m` Höhe), färbt die ursprünglich türkise Krawatte per Canvas-Texture-Pass beim Laden in **Türkei-Rot (`#E30A17`) mit weißem Halbmond & 5-zackigem Stern** um, und animiert leichtes Sprech-/Begrüßungswippen + Blickausrichtung zum Spieler. |
| `voiceDialogSystem.js` | Web-Speech-Sprachdialog (`de-DE`) mit tiefer männlicher Stimmlage (`pitch: 0.72`, `rate: 0.94`, bevorzugt `Rocko`/`Reed`/`Eddy`/`Markus`/`Martin`), bayerisch gefärbten Dialogzeilen, Freitext-/Button-Fallback und klarer Browser-Diagnose. |
| `avatar/` | `fabian_v2.glb`, `soeder.glb`, `avatarController.js`, `mixamoRetarget.js`, `mixamo/*.fbx` (`Walking`, `Running`, `Jumping`, `Victory`). |

---

## 2. Aktueller Dialog-Ablauf (`voiceDialogSystem.js`)

1. **Begrüßung an der Theke:**  
   *„Servus! Wos wollen Sie – an Döner oder Kässpatzn?“*
   - **„Döner“** → *„Basst scho, a Döner – mit scharf und ohne Populismus! Darf’s a Weißwurst-Döner sei?“*
   - **„Käsespätzle“** → *„Ja, kannst du dir abholen bei deiner Mama dahoam, ned bei mir! Also – doch lieber an Döner?“*
2. **Rückfrage Weißwurst-Döner:**  
   - **„Nein, auf keinen Fall!“** → Verkäufer lacht (*„Haha, sehr vernünftig! Einmal klassischer Döner frisch vom Spieß – kimmt sofort!“*), dreht sich zum Spieß, schneidet animiert und stellt den fertigen Döner auf die Theke (*„Bittschön, Ihr frischer Döner! Lass da’s schmecka!“*).
   - **„Ja“** → Witzige Rückfrage (*„Weißwurst gehört ins Wasserbad, nicht auf den Spieß…“*).
3. **Freistil & Random-Sprüche:**  
   - Reagiert auf Stichworte (*Instagram/Foto*, *Politik/Bayern/CSU*, *Spezi/Ayran/Bier*, *Preis*, *Vegan*, *Scharf/Soße*, *Outfit/Spieß*, *Servus/Danke*).
   - Für alles andere wählt `pickRandomFallback()` zufällig (ohne direkte Wiederholung) aus 7 spontanen bayerischen Sprüchen.

---

## 3. Bekannte Hinweise & mögliche nächste Schritte zu Hause

- **Spracherkennung & Ton:** Für echte Mikrofon-Steuerung und Stimme immer direkt in **Google Chrome** oder **Safari** öffnen (`http://localhost:...` oder später `https://`). Eingebettete Vorschau-Browser blockieren `SpeechRecognition`.
- **Authentischer bayerischer Dialekt (optional):** Browser-`speechSynthesis` spricht phonetisch eher Hochdeutsch. Für echten Dialekt lassen sich in `voiceDialogSystem.js` leicht `.mp3`-Sprachclips (z. B. per KI-TTS oder selbst eingesprochen) statt `speechSynthesis` abspielen.
- **Söder-Rigging (optional):** `soeder.glb` ist aktuell ein statisches 1-Mesh-Modell (ohne Skelett). Falls Söder später auch Arme bewegen / Messer halten soll, kann `soeder.glb` über Mixamo/AccuRIG geriggt und direkt über `mixamoRetarget.js` animiert werden.
- **Integration in Leutkirch-Overworld:** `doenerShopSystem.js`, `doenerVendorSystem.js` und `voiceDialogSystem.js` sind sauber gekapselte ES-Module und lassen sich direkt als Gebäude/Station auf der Hauptkarte platzieren.
