# Kapitel 1 – Vorbereitung, Prompts & Produktionsstand (Google Flow / Nano Banana 3)

Alle **27 Bilder** für Kapitel 1 wurden direkt in Google Flow erstellt – **ausschließlich Bilder, 0 Videos**.

---

## 1. Auftrags-Zusammenfassung & Produktionsstatus in Google Flow

- **Projekt / Ablageort:** `Wichtel` → Sammlung **`T`** → neue Unter-Sammlung **`V1`** *(Hinweis: statt einer Sammlung „K“ direkt unter `T` neben `Baum und Szenerie` angelegt)*
- **URL von `V1`:** [Google Flow – Wichtel / T / V1](https://flow.google.com/project/3b0cc2d2-7143-4697-ba27-528c42a68875/collection/1cf83f37-3599-428e-949f-838aa6456f80)
- **Medienmodus & Einstellungen:** `Modus: Bild` (**0 Videos**), `Modellfamilie: Nano Banana 3`, `Seitenverhältnis: 16:9`, `Bildauflösung: 2K`, `Denkaufwand: Mittel` (`0 Guthabenpunkte` pro Generierung)
- **Erzeugte Bildanzahl (gesamt: 27 Bilder in `V1`):**
  - **Schritt 1 (Character-Entwicklung):** **6 Bilder** — 2× Master Turnaround Sheet (`C1`), je 1× Frontalporträt (`C2`), Dreiviertel-Halbtotale (`C3`), Seitenprofil (`C4`), Ganzkörper (`C5`)
  - **Schritt 2 (Shotlist Kapitel 1):** **21 Bilder** — **7 Shots × je 3 unterschiedliche Prompt-Varianten (`A`, `B`, `C`)**
- **Visueller Qualitätscheck:**
  - **Character-Basis (6/6 per Screenshot geprüft):** Starke Ähnlichkeit zu Thomas (Brille, Gesichtsform, graue Schläfen, schlanke Statur), **keine** Neon-Kleidung übernommen, durchgängig matter olivgrauer Parka, dunkelgraue Rippmütze, Schal, Arbeitshandschuhe, graue Arbeitshose, matschige Boots und lakonisch-ernster Ausdruck.
  - **Stärkste Charakter-Referenzen für Shots 1–7:** `C1 (1/2)` (4-teiliges Turnaround-Sheet auf hellem Grau mit großem Porträt links) und `C2` (Frontalporträt vor schlichtem grauem Hintergrund).
  - **Szenenbilder (2A–7C per Screenshot geprüft, 1A–1C fertig gerendert & im Zähler bestätigt):** Durchgehend hohe Konsistenz bei Gesicht, Kleidung, mickrigem Fichtenbäumchen und trister Winteratmosphäre. Besonders stark wirken **3A** (lakonischer Blick in die Kamera beim Sägen), **4A** (seitliche Totale beim Baum-Schleppen über das Schilffeld), **5C** (Nahaufnahme mit Baumspitze im Bildrand) und **7A** (streng symmetrisches Schlusstableau neben vier leeren Bierkästen ohne Markenlogos und freiliegendem Kabel an der verwitterten Hauswand). Bei **3C** zeigt das Sägeblatt leicht nach vorne über den Ast – als Schnitt-Variante nutzbar, 3A/3B sind aber sauberer.

---

## 2. Analyse der gefundenen Referenzordner

### Lokaler Workspace (`Wichtel-AG`)
Enthält ausschließlich das 3D-Kartenprojekt (`src/`, `assets/geodata`, `assets/models`, `assets/ref`) – **keine** Personen- oder Szenerie-Referenzordner für Kapitel 1.

### Google Flow – Personen-Ordner (`T`, 8 Referenzfotos von Thomas)
| Datei | Nutzung für Identität | Zu ignorieren |
|---|---|---|
| `IMG_4413.jpeg`, `IMG_0141.jpeg`, `IMG_4533.jpeg`, `IMG_2569.jpeg` *(primär verwendet)* | Schmale, markante Gesichtsform, Alter (frühe 50er), dünne eckige Metallbrille, schlanke/drahtige Statur, graues/kurzes Haar an den Schläfen | Zahnarzt-/Supermarkt-/Outdoor-Hintergründe, Grinsen/Gestik, grelle Neon-Shirts, gelbe/orange Jacken, Radhelm, blaue Stirnbänder, rote Hose, Senfmütze |
| `IMG_4076.JPG`, `IMG_3117.jpeg`, `IMG_4003.jpeg`, `IMG_3418.jpeg` | Ergänzende Bestätigung von Statur und Kopfform | Fahrrad-, Höhlen- und Sommer-Kontext (inkl. zweiter Person in `IMG_4003.jpeg`) |

### Google Flow – Szenerie-Ordner (`T` → `Baum und Szenerie`, 5 Fotos)
| Datei | Inhalt & Detailbeschreibung | Saisonale Transformation für Kapitel 1 |
|---|---|---|
| `Baum IMG_1840.jpeg` | Frontalansicht der kleinen, wilden, untersetzten Fichte (~1–1,3 m): breiter, ungleichmäßiger unterer Astkranz, Lücken, krumme kurze Spitze | Feuchte Nadeln, leichter Frost/Schneematsch am Boden, fahles graues Winterlicht |
| `Baum IMG_1843.jpeg` | Seitlichere Ansicht desselben mickrigen Bäumchens neben moosigem Stamm auf braunem Laub | Ohne warmes Gegenlicht, stattdessen tristes, diffuses Grau |
| `IMG_4866.jpeg` | Kahler Laubwaldrand mit umgefallenen dünnen Stämmen, **frisch angenagtem, hellem konischem Biber-Stumpf** und trockenem Schilffeld im Hintergrund | Warme Sonne ersetzt durch kaltes, diesiges Wintergrau mit dreckigem Schneematsch |
| `IMG_0383.jpeg`, `IMG_0452.jpeg` | Waldlichtung mit Brennholzstapeln, abgesägten Ästen/Stämmen und kahlen Laubbäumen | Optional als ergänzende Stimmungsvorlage (für Shots 1–5 fokussiert auf `IMG_4866`, `Baum IMG_1840` & `Baum IMG_1843`) |

---

## 3. Teil 1: Character-Design & Referenz-Prompts (Schritt 1)

### Definierter Charakter-Look (Thomas, Kapitel 1)
- **Identität:** Schlanker, drahtiger Mann (frühe 50er), kantiges, wettergegerbtes Gesicht, dünne unauffällige rechteckige Metallbrille, kurzes ergrauendes Haar an den Schläfen.
- **Kleidung (über alle Shots fixiert):** Abgetragener, matter, ausgewaschen olivgrauer Funktions-Winterparka; schlichte dunkelgraue Rippmütze; stumpfer anthrazitfarbener Strickschal; abgenutzte dunkelgraue gummierte Arbeitshandschuhe; verblasste schiefergraue robuste Arbeitshose; matschige dunkelbraune Winter-Arbeitsstiefel. Nichts Modisches, nichts Glänzendes.
- **Ausdruck & Stimmung:** Ernst, lakonisch, melancholisch, leicht erschöpft, kein Lächeln.
- **Farb- & Bildwelt:** Flaches, kaltes Winter-Overcast-Licht, 35mm-Kino-Look, dezentes Filmkorn, entsättigte Grau-/Oliv-/Schlammbraun-Töne.

### Referenz-Prompts (Englisch, für Nano Banana 3)
*Referenzbilder in Flow:* `IMG_4413.jpeg`, `IMG_0141.jpeg`, `IMG_4533.jpeg`, `IMG_2569.jpeg`

- **C1 — Master Character Reference Sheet (`2-mal` generiert):**
```text
Cinematic character reference turnaround sheet for a realistic European indie winter film, showing four clean aligned views of the exact same man from the reference photos (front portrait, three-quarter view, side profile, and full-body standing view) against a flat neutral matte overcast gray studio background. Keep only his true facial identity, angular weathered face, early-50s age, lean wiry build, short thinning salt-and-pepper hair at the temples, and thin understated rectangular wire-rimmed eyeglasses; completely ignore all colorful clothes, hats, smiles, and backgrounds from the references. Expression: serious, deadpan, melancholic, slightly exhausted, laconic, zero smile. Outfit (identical across all four views): worn matte faded olive-gray utilitarian winter parka jacket zipped up over a dull dark charcoal knit scarf, plain worn dark charcoal-gray ribbed knit beanie, scuffed dark gray rubber-dipped fabric work gloves, faded dark slate-gray heavy canvas utility trousers, and muddy dark brown rubber-soled winter work boots. Flat diffused overcast lighting, naturalistic 35mm cinema photography, crisp skin and fabric texture, subtle film grain, muted desaturated palette, no glossy AI sheen.
```

- **C2 — Frontal Close-Up Portrait (`1-mal` generiert):**
```text
Cinematic frontal head-and-shoulders character portrait of the exact same lean early-50s European man from the reference photos against a plain muted overcast winter-gray background. Preserve only his exact facial features, narrow weathered face, graying hair peeking slightly at the temples, and thin rectangular wire-rimmed eyeglasses; ignore all clothing, expressions, and backgrounds from the references. Serious, deadpan, slightly tired melancholic expression, cold-chapped pale skin, no smile. Wearing a plain worn dark charcoal-gray ribbed knit beanie, a dull dark charcoal knit scarf tucked into the collar of a worn matte faded olive-gray utilitarian winter parka jacket. Flat cold overcast natural daylight, 35mm cinema lens, shallow depth of field, authentic skin texture, subtle film grain, austere European art-house film aesthetic.
```

- **C3 — Three-Quarter Medium Shot (`1-mal` generiert):**
```text
Cinematic three-quarter angle medium shot from waist up of the exact same lean early-50s European man from the reference photos standing against a soft out-of-focus bleak winter-gray overcast backdrop. Preserve only his exact facial likeness, narrow weathered face, slender build, and thin rectangular wire-rimmed eyeglasses; ignore all original outfits and backgrounds. Expression: laconic, serious, faintly exhausted, deadpan gaze slightly off-camera. Wearing a worn matte faded olive-gray functional winter parka jacket with dull matte fabric, dark charcoal knit scarf at the neck, plain worn dark charcoal-gray ribbed knit beanie, and scuffed dark gray rubber-dipped fabric work gloves hanging loosely at his sides. Flat cold winter overcast light, 35mm naturalistic film photography, muted gray-olive palette, subtle grain, grounded realism.
```

- **C4 — Side Profile Medium Close-Up (`1-mal` generiert):**
```text
Cinematic side-profile medium close-up of the exact same lean early-50s European man from the reference photos against a neutral dull winter-gray overcast background. Maintain his exact side-profile facial structure, nose, jawline, graying temples under the beanie, and thin understated rectangular wire-rimmed eyeglasses; ignore all original clothes and settings. Expression: grim, resigned, quiet, slightly worn out. Wearing a plain worn dark charcoal-gray ribbed knit beanie, dull dark charcoal knit scarf, and zipped-up worn matte faded olive-gray utilitarian winter parka jacket. Diffused flat overcast daylight, realistic 35mm cinema still, muted desaturated tones, natural skin texture, subtle film grain.
```

- **C5 — Full-Body Standing Reference (`1-mal` generiert):**
```text
Cinematic full-body standing character reference shot of the exact same lean, wiry early-50s European man from the reference photos standing straight with relaxed posture on dull damp gray winter gravel against a quiet overcast gray background. Preserve only his real face, slim stature, and thin rectangular wire-rimmed eyeglasses; completely replace his clothing and expression. Serious, deadpan, mildly exhausted expression. Full locked winter outfit: plain worn dark charcoal-gray ribbed knit beanie, worn matte faded olive-gray utilitarian winter parka jacket zipped up over a dull dark charcoal knit scarf, scuffed dark gray rubber-dipped fabric work gloves, faded dark slate-gray heavy canvas utility trousers slightly damp at the cuffs, and muddy scuffed dark brown rubber-soled winter work boots. Flat diffused winter overcast lighting, 35mm naturalistic cinema photography, muted desaturated earth and gray tones, authentic fabric wear, no fashion polish.
```

---

## 4. Teil 2: Kapitel-1-Shotlist mit Prompt-Varianten (Schritt 2)

Alle 21 Varianten wurden je `1-mal` in `16:9` / `2K` in `T` → `V1` generiert.

### Shot 1 — Totale im Biber-Feld / Waldstück
*Referenzen:* `C1 (1/2)` + `C2` + `IMG_4866.jpeg`

- **1A (Wide Establishing):**
```text
Wide establishing 35mm cinema still in a bleak, freezing Central European winter woodland bordering a flat marshy reed field, closely matching the sparse slender bare deciduous trees, mossy trunks, fallen slender logs, and freshly beaver-gnawed pale tan pointed conical tree stumps from the scenery reference. The damp brown leaf-littered ground is covered with thin patches of dirty gray wet snow and slush. Standing motionless in the left third of the frame is the exact same lean early-50s man from the character reference, wearing his worn matte faded olive-gray winter parka, dark charcoal knit scarf, dark charcoal ribbed beanie, scuffed dark gray work gloves, faded dark slate-gray utility trousers, muddy dark brown winter boots, and thin rectangular wire-rimmed glasses. Deadpan melancholic posture, arms hanging heavily at his sides; a clear, distinct white cloud of warm breath drifts from his mouth into the frigid overcast air. Flat oppressive gray winter sky, muted desaturated cold blue-gray and muddy brown color palette, subtle 35mm film grain, austere laconic European indie film tone, no cozy winter charm.
```
- **1B (Low-Angle Past Beaver-Gnawed Stump):**
```text
Low-angle wide 35mm film still looking past a prominent freshly beaver-gnawed pale conical tree stump and a felled slender log in the slushy leaf-strewn left foreground toward the exact same lean early-50s man from the character reference standing further back in the sparse bare deciduous winter woods matching the scenery reference. He wears his worn matte faded olive-gray winter parka, dark charcoal knit beanie, dark scarf, scuffed dark work gloves, faded dark slate utility pants, muddy winter boots, and thin rectangular glasses, staring bleakly across the dismal frozen clearing as a visible puff of white breath rises from his mouth in the freezing air. Patchy dirty wet snow mixed with wet brown dead leaves, bare gray tree trunks fading into cold misty reed fields under a heavy flat gray overcast sky. Naturalistic cinematography, cold desaturated earth and slate tones, subtle film grain, deeply bleak and unromantic.
```
- **1C (High-Wide Austere Isolated Landscape):**
```text
Austere slightly elevated wide 35mm cinema frame looking through sparse slender bare winter deciduous trunks toward a dreary misty marshy reed field, faithfully matching the woodland clearing, felled timber, and beaver-gnawed pointed tree stumps from the scenery reference. The exact same lean early-50s man from the character reference (wearing his worn faded olive-gray parka, dark charcoal beanie, dark scarf, work gloves, faded slate trousers, muddy boots, and thin glasses) stands tiny, hunched, and isolated near a gnawed stump in dirty patchy snow and wet mud, his freezing breath forming a visible white vapor cloud in the cold gray air. Heavy flat overcast winter light, cold muted blue-gray and drab brown palette, crisp realistic textures, quiet tragicomic European art-house cinematography.
```

### Shot 2 — Nahaufnahme des Baums (ohne Person)
*Referenzen:* `Baum IMG_1840.jpeg` + `Baum IMG_1843.jpeg` + `IMG_4866.jpeg`

- **2A (Deadpan Straight-On Medium Close-Up):**
```text
Deadpan straight-on medium close-up 35mm cinema still of the exact same tiny, wild-grown, pathetic young spruce sapling from the tree reference photos — barely waist-to-chest height, squat, asymmetrical, with a scruffy wide lower skirt of drooping dark-green needled branches, uneven bald gaps, and a short crooked sparse top tip. No people in frame. Standing alone on a freezing woodland floor of sodden brown fallen leaves dusted with patchy dirty wet snow and gray slush, surrounded by slender straight bare gray deciduous trunks matching the scenery reference. Flat cold overcast winter daylight, pale dreary gray sky filtering through bare branches, muted cold desaturated greens and muddy grays, realistic damp needle texture, subtle 35mm film grain, ironic bleak anti-Christmas aesthetic.
```
- **2B (Low-Angle Ironic Close-Up):**
```text
Low-angle close-up 35mm film still looking slightly upward at the exact same pathetic, lopsided little wild spruce sapling from the tree reference photos, emphasizing its sparse irregular branches, awkward gaps, and stunted crooked top leader dusted with cold damp frost and sleet. No people in frame. Tall bare gray winter deciduous trunks and a heavy flat pale gray overcast sky behind it, giving the miserable undersized tree an ironically solemn presence. Cold muted blue-gray and dark dull green palette, natural flat winter lighting, crisp realistic pine-needle detail, subtle analog film grain, zero holiday warmth.
```
- **2C (Tight Detail Shot of Branches & Slushy Base):**
```text
Intimate tight 35mm cinema close-up of the thin, drooping, uneven dark-green branches and patchy bare twigs of the exact same scraggly wild spruce sapling from the tree reference photos, glistening with freezing damp droplets and specks of dirty wet snow. No people in frame. Shallow depth of field showing the crooked thin stem anchored in wet brown dead leaves, muddy slush, and mossy bare tree trunks behind. Bleak flat overcast winter light, cold desaturated colors, documentary-level texture, subtle 35mm grain, melancholy and austere.
```

### Shot 3 — Das Absägen
*Referenzen:* `C1 (1/2)` + `Baum IMG_1840.jpeg` + `Baum IMG_1843.jpeg`

- **3A (Low-Crouch Side-Angle):**
```text
Raw, unromantic 35mm medium cinema shot at low crouch level in the bleak bare deciduous winter woodland from the scenery reference. The exact same lean early-50s man from the character reference (worn matte faded olive-gray winter parka, dark charcoal ribbed beanie, dark charcoal scarf, scuffed dark gray rubber-dipped work gloves, faded dark slate utility trousers, muddy winter boots, thin rectangular glasses) kneels awkwardly in wet brown fallen leaves and dirty gray slush, gripping the thin crooked stem of the exact same tiny scraggly waist-high spruce sapling from the tree reference photos with one gloved hand while sawing its base with an old utilitarian wooden-handled metal hand saw. Strained, deadpan, joyless expression, a clear white cloud of cold breath escaping his mouth into the freezing air, fresh pale sawdust scattered on wet leaves. Flat overcast winter daylight, muted cold colors, realistic handheld European indie cinematography, subtle grain.
```
- **3B (Three-Quarter Rear-Side):**
```text
Grounded three-quarter over-the-shoulder 35mm medium cinema shot showing the exact same lean early-50s man from the character reference (faded olive-gray winter parka, dark charcoal beanie, dark scarf, scuffed dark work gloves, muddy dark trousers and boots) hunched uncomfortably in the slushy leaf-covered woodland beside a mossy bare deciduous trunk, sawing through the narrow base of the exact same pathetic lopsided wild spruce sapling from the tree reference photos with a plain rusty-edged hand saw. Fine pale wood shavings drop onto sodden brown leaves and gray wet snow; a wisp of visible white cold breath drifts past his weathered cheek and thin glasses. Heavy flat gray winter overcast lighting, cold desaturated blue-gray and muddy earth palette, raw unglamorous realism, subtle 35mm film grain.
```
- **3C (Tight Low Close-Up on Gloves, Saw & Cold Breath):**
```text
Tight low-angle 35mm medium close-up focused on the scuffed dark gray work gloves of the exact same lean early-50s man from the character reference gripping a plain weathered hand saw biting into the thin base of the exact same tiny scraggly spruce sapling from the tree reference photos amid wet brown leaves and dirty snow slush. In soft-sharp focus just behind the crooked branches, his deadpan weathered face with thin rectangular glasses, dark charcoal beanie, and faded olive parka collar leans forward with grim concentration as a thick puff of white breath lingers in the freezing overcast air. Flat cold winter light, muted drab palette, tactile natural textures, subtle film grain.
```

### Shot 4 — Der mühsame Weg (Halbtotale)
*Referenzen:* `C1 (1/2)` + `Baum IMG_1840.jpeg` + `IMG_4866.jpeg`

- **4A (Side-Tracking Dragging the Tree):**
```text
Wide medium-long side-tracking 35mm cinema still in a barren, freezing winter landscape matching the bare slender deciduous woodland edge and flat marshy reed field from the scenery reference. The exact same lean early-50s man from the character reference (worn matte faded olive-gray winter parka, dark charcoal beanie, dark scarf, scuffed dark work gloves, faded dark slate utility trousers, muddy brown winter boots, thin rectangular glasses) trudges laboriously from left to right along a muddy, gray slush-covered rural track, dragging the exact same freshly cut, tiny, pathetic lopsided spruce sapling from the tree reference behind him by its trunk through dirty wet snow and brown mud. Both the hunched man and the miserable small tree appear small, awkward, and lost against the vast dreary gray winter emptiness. Visible faint white breath, flat heavy overcast sky, cold desaturated blue-gray and muddy tones, subtle 35mm film grain.
```
- **4B (Deadpan Frontal Along Muddy Slush Track):**
```text
Deadpan frontal medium-long 35mm cinema shot looking down a dreary rutted dirt track coated in dirty gray snow slush and cold muddy puddles cutting through bare winter deciduous woods and gray reed fields matching the scenery reference. Walking straight toward the camera with heavy resigned posture is the exact same lean early-50s man from the character reference (worn faded olive-gray winter parka, dark charcoal ribbed beanie, dark scarf, scuffed work gloves, faded slate trousers, muddy boots, thin rectangular glasses), carrying the exact same tiny, crooked, scraggly felled spruce sapling from the tree reference awkwardly tucked under one arm with sparse lower branches dragging close to his muddy boots. Pale mist of cold breath in front of his deadpan face, oppressive flat gray winter overcast sky, austere European tragicomedy framing, subtle film grain.
```
- **4C (Three-Quarter Rear Hauling Over Shoulder):**
```text
Bleak three-quarter rear medium-long 35mm cinema still following the exact same lean early-50s man from the character reference (worn matte faded olive-gray winter parka, dark charcoal beanie, scuffed work gloves, faded slate trousers, muddy winter boots) as he trudges away across patchy dirty snow slush and wet dead leaves at the edge of the sparse bare winter woodland from the scenery reference, hauling the exact same pathetic waist-high crooked spruce sapling awkwardly over one shoulder. Hunched solitary silhouette dwarfed by bare gray tree trunks and an empty flat pale gray winter sky. Cold desaturated earth and slate palette, flat diffused light, realistic damp textures, subtle 35mm grain.
```

### Shot 5 — Blick beim Gehen (Nahaufnahme)
*Referenzen:* `C2` + `IMG_4866.jpeg`

- **5A (Frontal Tracking Close-Up):**
```text
Intimate frontal tracking close-up 35mm cinema portrait of the exact same lean early-50s man from the character reference walking steadily forward through freezing winter air. Preserve his exact narrow weathered face, thin understated rectangular wire-rimmed glasses, graying temples peeking from beneath his plain worn dark charcoal ribbed knit beanie, dull dark charcoal scarf, and zipped-up matte faded olive-gray winter parka collar. His expression is deeply serious, laconic, slightly exhausted, and lost in bleak inner thought; cold-reddened nose and cheeks, a dense clear plume of white breath curling out from his mouth into the frigid air. Softly blurred dreary bare gray winter woodland and pale overcast sky behind him, naturalistic 35mm lens, shallow depth of field, authentic skin texture, muted cold blue-gray palette, subtle film grain.
```
- **5B (Tight Three-Quarter Profile):**
```text
Tight three-quarter profile 35mm cinema close-up moving alongside the exact same lean early-50s man from the character reference as he walks silently through the bleak gray winter woods. Worn matte faded olive-gray parka collar pulled up over a dull dark charcoal knit scarf, plain dark charcoal beanie, thin wire-rimmed rectangular glasses, serious deadpan melancholic eyes fixed forward with quiet resignation. Crisp white cloud of freezing breath visible drifting in front of his face against the softly defocused bare gray winter tree trunks and pale overcast light. Muted cold desaturated color grade, raw authentic skin texture, subtle analog 35mm film grain.
```
- **5C (Off-Center with Crooked Tree Tip in Frame):**
```text
Slightly off-center 35mm cinema medium close-up of the exact same lean early-50s man from the character reference walking forward in cold flat overcast winter light, serious laconic deadpan expression behind his thin rectangular glasses, dark charcoal beanie, dull scarf, and faded olive-gray winter parka, with a clear wisp of white breath trailing in the freezing air. The rough, sparse, crooked dark-green branches of the tiny felled spruce tree he is carrying poke awkwardly into the lower edge of the frame beside his shoulder. Blurred dreary bare gray woodland and dirty slushy ground behind, austere European art-house film aesthetic, cold muted tones, subtle grain.
```

### Shot 6 — Ankunft am Haus
*Referenzen:* `C1 (1/2)` + `Baum IMG_1840.jpeg`

- **6A (Wide Transition Woodland → Yard):**
```text
Wide 35mm cinema establishing shot capturing the bleak transition from bare winter woodland edge into a dismal, slightly run-down rural German yard covered in dirty gray snow slush, wet gravel, and cracked concrete. Walking across the slushy foreground toward a dreary, weathered, water-stained pale gray stucco exterior house wall is the exact same lean early-50s man from the character reference (worn matte faded olive-gray winter parka, dark charcoal beanie, dark scarf, scuffed work gloves, faded slate utility trousers, muddy brown boots, thin rectangular glasses), carrying the exact same tiny pathetic crooked spruce sapling from the tree reference under his arm. Along the grim unadorned house wall are exposed gray exterior utility cables, a weathered metal drainpipe, and a single bare unlit glass light bulb mounted above a plain worn side door; zero Christmas decorations. Heavy flat gray winter overcast sky, cold desaturated blue-gray and dingy beige tones, stark grounded European indie realism, subtle film grain.
```
- **6B (Medium-Wide Side Angle):**
```text
Medium-wide side-angle 35mm cinema shot of the exact same lean early-50s man from the character reference (faded olive-gray winter parka, dark charcoal beanie, scuffed work gloves, faded slate trousers, muddy boots, thin glasses) trudging through tire-rutted gray snow slush and wet mud toward the grim back wall of a neglected provincial German house. He hauls the exact same undersized, lopsided wild spruce sapling from the tree reference by its trunk. The bleak house facade shows damp peeling lower plaster, concrete foundation stains, exposed electrical conduit cables, a bare naked utility light bulb in a cheap porcelain socket, and dull gray overcast winter light with bare trees receding behind. Laconic, slightly shabby everyday realism, muted cold palette, subtle 35mm grain.
```
- **6C (Low-Angle Facade with Glowing Bare Bulb):**
```text
Bleak low-angle 35mm cinema still framing the dreary weathered gray-plaster exterior wall of a slightly run-down German working-class house under cold late-afternoon overcast winter sky — stained damp concrete base, exposed utility cables stapled along the plaster, and a single bare naked glass light bulb glowing weakly with cold pale light. In the slushy gray gravel foreground, the exact same lean early-50s man from the character reference (worn faded olive-gray parka, dark charcoal beanie, work gloves, faded slate pants, muddy boots, thin glasses) approaches heavily with the exact same tiny pathetic crooked spruce sapling dragged beside him, faint white breath visible in the freezing air. Stark unsentimental realism, muted cold gray-brown tones, subtle film grain.
```

### Shot 7 — Schlussbild: Abstellen des Baums neben leeren Bierkästen
*Referenzen:* `C1 (1/2)` + `Baum IMG_1840.jpeg`

- **7A (Symmetrical Deadpan Final Tableau):**
```text
Deadpan static wide-medium 35mm cinema final tableau, austere symmetrical European tragicomedy composition. Outside against the dreary, damp, water-stained weathered gray stucco exterior wall of a run-down German house on cracked slushy concrete, the exact same tiny, pathetic, crooked wild spruce sapling from the tree reference leans awkwardly upright directly next to a neat stack of four weathered empty German plastic beer crates (muted dark green and faded blue plastic crates filled with empty brown glass bottles, no readable brand logos). Standing motionless right beside the tree and beer crates is the exact same lean early-50s man from the character reference (worn matte faded olive-gray winter parka, dark charcoal ribbed beanie, dark scarf, scuffed dark work gloves, faded slate trousers, muddy boots, thin rectangular glasses), arms hanging heavily at his sides, deadpan laconic expression staring straight ahead, faint white breath in the freezing air. Exposed gray cable along the plain wall, zero Christmas lights or decorations, flat cold overcast gray winter light, desaturated muddy gray-green palette, subtle 35mm film grain.
```
- **7B (Medium Propping the Tree Down):**
```text
Bleak, ironic 35mm medium cinema shot capturing the exact awkward moment as the exact same lean early-50s man from the character reference (worn matte faded olive-gray winter parka, dark charcoal beanie, dark scarf, scuffed dark work gloves, faded slate utility trousers, muddy boots, thin glasses) leans slightly forward to prop the exact same tiny, scraggly, asymmetrical wild spruce sapling from the tree reference against a stained, weathered gray exterior house wall — right next to two uneven stacks of empty weathered German plastic beer crates holding empty brown glass bottles (no legible logos). Dirty gray snow slush puddles along the cracked concrete base, exposed utility cable and bare concrete step nearby, cold white breath curling from his deadpan face. Flat overcast winter light, raw unglamorous realism, muted cold tones, subtle film grain.
```
- **7C (Wider Closing Shot in Resignation):**
```text
Austere slightly wider 35mm cinema closing shot outside a dreary, slightly run-down German house in cold fading gray winter overcast dusk. Leaning pathetically against the damp stained gray plaster exterior wall on dirty slushy concrete is the exact same tiny, crooked, bare-gapped spruce sapling from the tree reference, placed immediately next to several stacked empty weathered plastic German beer crates with empty brown glass bottles (no readable brand text) and a bare utility light fixture mounted high on the wall. Half a step away, the exact same lean early-50s man from the character reference (worn faded olive-gray winter parka, dark charcoal beanie, dark scarf, scuffed work gloves, faded slate trousers, muddy boots, thin glasses) stands still looking down at the miserable tree and empty beer crates with utter deadpan, laconic resignation. Cold muted blue-gray and drab brown palette, authentic 35mm film grain, bleakly ironic anti-Christmas finale.
```
