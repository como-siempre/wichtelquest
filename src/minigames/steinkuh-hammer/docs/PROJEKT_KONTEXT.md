# Projekt-Kontext: Station „Steinkuh-Hammer“ (Minigame für Leutkirch-Map)

## Aktueller Zwischenstand (Büro-Session, 2026-12-21)
Dieses Paket enthält den fertigen, lauffähigen Zwischenstand des **Steinkuh-Zerstörungs-Simulators** als eigenständiges Web-3D-Modul (Three.js + Cannon-es Physik) für die Integration als Station/Minigame in die **Leutkirch-Map**.

## Enthaltene Dateien & Architektur
- **`simulator.html`** – Vollständiger interaktiver 3D-Simulator inkl. HUD, Steuerung, Auto-Demo und Reset.
- **`cowFractureSystem.js`** – Lädt `model_low_clean.glb`, zerlegt die Steinkuh per 3D-Voronoi-Clustering in **110 kleinere texturierte Steinbrocken** mit solidem innerem Steinkern und **grauen Innen-Deckflächen** für freigelegte Bruchstellen (keine hohle Hülle). Enthält Cannon-es 3D-Rigid-Body-Physik, Partikel, Web-Audio-Sound und eine **strikte 40 cm 3D-Trefferzone** (inkl. zuverlässiger Zerstörbarkeit des unteren Viertels `y <= 0,48 m`).
- **`hammerSystem.js`** – Kompakter Einhand-Steinmetz-Hammer (~36 cm), goldener Boden-Markierungsring, Aufheben per Mixamo `Picking_Up.fbx`, nach außen zeigende Idle-Haltung, eigene Vorwärts-Schlaganimation (`HammerSmashForward`, weiter Außenbogen ohne 180°-Drehung) und exakte 3D-Hammerspitzen-Trefferprüfung.
- **`model_low_clean.glb`** – Bereinigtes Low-Poly-3D-Mesh der Steinkuh mit Kalb (23.750 Dreiecke; 59 Scan-Artefakte wie der freistehende Steinpfosten vorne und schwebende Grasfragmente wurden per `clean_glb.py` verlustfrei entfernt).
- **`clean_glb.py`** – Pure-Python-Skript zum Entfernen abgetrennter Artefakt-Inseln aus GLB-Dateien.
- **`avatar/`** – Eigenständige Kopie von Fabian (`fabian_v2.glb`), `avatarController.js`, `mixamoRetarget.js` und den Mixamo-FBX-Clips (`Walking.fbx`, `Running.fbx`, `Jumping.fbx`, `Picking_Up.fbx`, `Victory.fbx`).

## Wichtige gelöste technische Details
1. **Mixamo 180°-Flip gelöst:** Fabian wird erst **nach** dem Laden und Retargeting der Mixamo-FBX-Clips auf `angle = Math.PI` gedreht, sodass `Walking.fbx` sauber vorwärts läuft.
2. **Third-Person-Kamera & Steuerung:** Standardmäßig `🎥 Kamera: Hinter Fabian` (leicht über der rechten Schlag-Schulter, per `C` umschaltbar). `W/S` laufen vor/zurück ohne Kamera-Drehschleife, `A/D` drehen weich links/rechts.
3. **Treffer- & Bruch-Tuning:** 110 Voronoi-Brocken, ca. 4 Brocken pro direktem 40-cm-Treffer (≈ 25–39 Schläge bis `0%`), graue Innen-Deckflächen gegen hohlen Look, optionaler Button für eigene Mixamo-Swing-`.fbx`.

## Nächste Schritte zu Hause (Leutkirch-Map)
- Ordner als eigene Station / separaten Zweig (z. B. `src/minigames/steinkuh-hammer/`) in das Leutkirch-Projekt einbinden.
- Optional: Pfade in `simulator.html` auf die zentralen `assets/models/fabian_v2.glb` & `assets/models/mixamo/` der Leutkirch-Map umbiegen, um doppelte Assets zu sparen.
- Optional: Mit einer echten Gaussian-Splat-Umgebungsszene (`.ply` / `.splat` / `.spz`) kombinieren oder als Minigame-Station an die Leutkirch-Auto-Map anbinden.
