import * as THREE from 'three';
import { addArchitecturalEdges } from './heroSpots.js';
import { createFacadeWindowTexture } from './textures.js';

/**
 * Prozedurale Fassadentextur für die Straßenseite des Werdich-Eckhauses (house_72):
 * Weißer Putz, 2 Obergeschosse mit dunklen Fenstern (oben mit hellgrauen Fensterläden),
 * graue Geschossbänder und klarer „WERDICH“-Schriftzug über dem Vordach.
 */
function createWerdichStreetFacadeTexture() {
  const w = 512;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Helle weiße Putzfassade
  ctx.fillStyle = '#F4F3EE';
  ctx.fillRect(0, 0, w, h);

  // Graue horizontale Gesimsbänder (Dachkante, zwischen 2. OG / 1. OG, über Ladenfront)
  ctx.fillStyle = '#9BA2A8';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillRect(0, 142, w, 10);
  ctx.fillRect(0, 286, w, 10);

  // Oberstes Geschoss (2. OG): 3 Fenster mit dezenten hellgrauen Fensterläden (wie Foto 1 & 2)
  const cols = [115, 255, 395];
  cols.forEach((cx) => {
    const wx = cx - 28;
    const wy = 46;
    // Hellgraue Klappläden links & rechts
    ctx.fillStyle = '#C5C9CC';
    ctx.fillRect(wx - 22, wy, 20, 68);
    ctx.fillRect(wx + 58, wy, 20, 68);
    // Fensterrahmen & Glas
    ctx.fillStyle = '#4B555E';
    ctx.fillRect(wx, wy, 56, 68);
    ctx.fillStyle = '#E6E9EC';
    ctx.fillRect(cx - 2, wy, 4, 68);
    ctx.fillRect(wx, wy + 30, 56, 3);
  });

  // 1. OG: 3 hohe, dunkel gerahmte Fenster
  cols.forEach((cx) => {
    const wx = cx - 28;
    const wy = 182;
    ctx.fillStyle = '#444E57';
    ctx.fillRect(wx, wy, 56, 78);
    ctx.fillStyle = '#E6E9EC';
    ctx.fillRect(cx - 2, wy, 4, 78);
    ctx.fillRect(wx, wy + 36, 56, 3);
  });

  // Markanter schwarzer „WEHR DICH!“-Schriftzug klar lesbar rechts neben dem runden Eckturm
  ctx.fillStyle = '#1E242B';
  ctx.font = '800 32px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WEHR DICH!', 318, 340);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Prozedurale Schaufenster-Textur für das zurückgesetzte, verglaste Erdgeschoss.
 */
function createWerdichStorefrontTexture() {
  const w = 512;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Dunkelgrauer Schaufenster-Grund mit warmem Laden-Innenraum-Schimmer
  ctx.fillStyle = '#3B4650';
  ctx.fillRect(0, 0, w, h);

  // Dezente Auslagen / Lichtakzente hinter Glas
  for (let i = 0; i < 5; i++) {
    const x = 18 + i * 98;
    ctx.fillStyle = '#4B5864';
    ctx.fillRect(x, 12, 82, 98);
    ctx.fillStyle = 'rgba(244, 236, 218, 0.22)';
    ctx.fillRect(x + 8, 56, 66, 46);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(x + 6, 16, 24, 90);
  }

  // Helle Aluminium-Pfosten & Sockel
  ctx.fillStyle = '#9EA5AC';
  ctx.fillRect(0, 0, w, 8);
  ctx.fillRect(0, h - 12, w, 12);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „house_72“ (Werdich-Eckhaus an der Unteren Grabenstraße):
 * - Weißer 3-geschossiger Flachdachbau mit markantem 4-geschossigem rundem Eckturm
 * - Umlaufende graue Gesimsbänder, flaches Kegeldach mit Wetterfahne
 * - Verglastes Erdgeschoss mit Stützpfeilern, überstehendem Vordach & „WERDICH“-Schriftzug
 * - Straßenseite (+X) zeigt Richtung Untere Grabenstraße, runder Eckturm an der vorderen Ecke (+X, +Z)
 */
function buildWerdichBuilding({ config, edgeMaterial }) {
  const g = new THREE.Group();

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const whiteMat = matte('#F4F3EE');
  const trimGreyMat = matte('#9BA2A8');
  const roofGreyMat = matte('#838B93');
  const winDarkMat = matte('#455059');
  const winFrameMat = matte('#E6E9EC');

  const streetFacadeMat = new THREE.MeshStandardMaterial({
    map: createWerdichStreetFacadeTexture(),
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const sideWindowMat = new THREE.MeshStandardMaterial({
    map: createFacadeWindowTexture('#F4F3EE', 1),
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const storefrontMat = new THREE.MeshStandardMaterial({
    map: createWerdichStorefrontTexture(),
    roughness: 0.55,
    metalness: 0.12
  });

  // Hauptmaße (kompakt & proportional zu Spielzeug-Leutkirch)
  const wingW = 8.4;   // Tiefe in X
  const wingL = 12.6;  // Länge entlang Z (Straßenfront = +X)
  const gfH = 3.2;     // Erdgeschoss-Höhe
  const upperH = 7.4;  // 2 Obergeschosse + Blende über Vordach (Gesamthöhe Hauptbau ~10.6 m)

  // 1. Zurückgesetztes verglastes Erdgeschoss (Ladenfront)
  const gfMesh = new THREE.Mesh(
    new THREE.BoxGeometry(wingW - 1.1, gfH, wingL - 0.8),
    [storefrontMat, whiteMat, whiteMat, whiteMat, storefrontMat, whiteMat]
  );
  gfMesh.position.set(-0.45, gfH / 2, -0.3);
  g.add(gfMesh);

  // 2. Überstehendes flaches graues Vordach (rundum Straßenseite & Ecke)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(wingW + 1.0, 0.28, wingL + 0.8), trimGreyMat);
  canopy.position.set(0.15, gfH + 0.14, 0.1);
  g.add(canopy);

  // Stützpfeiler unter dem Vordach an der Straßenseite (+X) & Ecke (+Z)
  const colPositions = [
    [wingW / 2 + 0.25, -wingL / 2 + 1.1],
    [wingW / 2 + 0.25, -1.6],
    [wingW / 2 + 0.25, 2.2],
    [wingW / 2 + 0.1, wingL / 2 - 0.1],
    [0.6, wingL / 2 + 0.15]
  ];
  colPositions.forEach(([cx, cz]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, gfH, 8), trimGreyMat);
    col.position.set(cx, gfH / 2, cz);
    g.add(col);
  });

  // 3. Hauptbau (2 Obergeschosse + WERDICH-Blende, Flachdach mit grauer Attika)
  const mainBody = new THREE.Mesh(
    new THREE.BoxGeometry(wingW, upperH, wingL),
    [streetFacadeMat, sideWindowMat, roofGreyMat, whiteMat, sideWindowMat, sideWindowMat]
  );
  mainBody.position.set(0, gfH + 0.28 + upperH / 2, 0);
  g.add(mainBody);

  // Umlaufende graue Gesimsbänder am Hauptbau (über Vordach, Mitte, Dachkante)
  [gfH + 1.95, gfH + 5.05, gfH + 0.28 + upperH].forEach((gy) => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.26, 0.22, wingL + 0.26), trimGreyMat);
    band.position.set(0, gy, 0);
    g.add(band);
  });

  // 4. MARKANTER 4-GESCHOSSIGER RUNDER ECKTURM an der vorderen Straßenecke (+X, +Z)
  const towerR = 2.75;
  const towerX = wingW / 2 - 1.55;
  const towerZ = wingL / 2 - 1.35;
  const towerBaseY = gfH + 0.28;
  const towerH = 10.1; // Ragt deutlich 1 Vollgeschoss über das Flachdach des Hauptbaus hinaus!

  // Rundes Vordach-Segment unter dem Eckturm
  const towerCanopy = new THREE.Mesh(new THREE.CylinderGeometry(towerR + 0.55, towerR + 0.55, 0.28, 16), trimGreyMat);
  towerCanopy.position.set(towerX, gfH + 0.14, towerZ);
  g.add(towerCanopy);

  // Weißer runder Turmschaft
  const towerShaft = new THREE.Mesh(new THREE.CylinderGeometry(towerR, towerR, towerH, 16), whiteMat);
  towerShaft.position.set(towerX, towerBaseY + towerH / 2, towerZ);
  g.add(towerShaft);

  // 4 charakteristische umlaufende graue Gesimsringe am runden Eckturm
  [1.65, 4.75, 7.65, towerH].forEach((offsetY, idx) => {
    const extraR = idx === 3 ? 0.38 : 0.16;
    const hBand = idx === 3 ? 0.34 : 0.22;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(towerR + extraR, towerR + extraR, hBand, 16), trimGreyMat);
    ring.position.set(towerX, towerBaseY + offsetY, towerZ);
    g.add(ring);
  });

  // Turmfenster rund um die straßenzugewandte Rundung (1. OG, 2. OG & 3. OG Aussichtsetage)
  const winAngles = [-0.25, 0.35, 0.95, 1.55]; // Strahlen Richtung +Z / +X (Ecke & Straße)
  const winLevels = [
    { y: towerBaseY + 3.15, h: 1.75 },
    { y: towerBaseY + 6.15, h: 1.5 },
    { y: towerBaseY + 8.85, h: 1.35 }
  ];
  winLevels.forEach((lvl) => {
    winAngles.forEach((ang) => {
      const wx = towerX + Math.sin(ang) * (towerR + 0.04);
      const wz = towerZ + Math.cos(ang) * (towerR + 0.04);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, lvl.h + 0.14, 0.14), winFrameMat);
      frame.position.set(wx, lvl.y, wz);
      frame.rotation.y = ang;
      frame.userData.noEdges = true;
      g.add(frame);

      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.02, lvl.h, 0.18), winDarkMat);
      glass.position.set(wx, lvl.y, wz);
      glass.rotation.y = ang;
      glass.userData.noEdges = true;
      g.add(glass);
    });
  });

  // Flaches graues Kegeldach auf dem runden Eckturm + zierliche Wetterfahne
  const coneH = 1.65;
  const coneRoof = new THREE.Mesh(new THREE.ConeGeometry(towerR + 0.36, coneH, 16), roofGreyMat);
  coneRoof.position.set(towerX, towerBaseY + towerH + 0.16 + coneH / 2, towerZ);
  g.add(coneRoof);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.35, 6), trimGreyMat);
  pole.position.set(towerX, towerBaseY + towerH + coneH + 0.75, towerZ);
  pole.userData.noEdges = true;
  g.add(pole);

  const vane = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.22, 0.05), trimGreyMat);
  vane.position.set(towerX + 0.2, towerBaseY + towerH + coneH + 1.15, towerZ);
  vane.userData.noEdges = true;
  g.add(vane);

  // Dezente Architekturmodell-Kantenlinien & Schatten auf allen strukturellen Meshes
  g.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (!child.userData.noEdges) {
        addArchitecturalEdges(child, edgeMaterial, config.colors.edgeThresholdDeg);
      }
    }
  });

  return g;
}

/**
 * Prozedurale Straßenseiten-Fassade für „house_81“ (Historisches Amtsgericht / Eck-Erkerhaus):
 * Warmer sandbeiger Putz, grauer Sockel, eng gereihte 1.-OG-Fenster mit ockergelb-grauen
 * Fensterläden, hohe EG-Fenster mit grauen Steingewänden und roten Geranien-Blumenkästen.
 */
function createAmtsgerichtStreetTexture() {
  const w = 1024;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Warmer sandbeiger Rauhputz
  ctx.fillStyle = '#DBD1BC';
  ctx.fillRect(0, 0, w, h);

  // Dezente Putz-Körnung
  ctx.fillStyle = 'rgba(70, 62, 50, 0.04)';
  for (let i = 0; i < 420; i++) {
    ctx.fillRect((i * 89) % w, (i * 53) % (h - 68), 3, 3);
  }

  // Dunkelbraun-graues Traufgesims oben & glatter Steinsockel unten
  ctx.fillStyle = '#5E564D';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillStyle = '#A89F91';
  ctx.fillRect(0, h - 64, w, 64);
  ctx.fillStyle = '#8F877B';
  ctx.fillRect(0, h - 68, w, 5);

  // 1. OG: 10 dicht gereihte Fenster mit charakteristischen ockergelb-grauen Klappläden!
  const upperCols = 10;
  const marginX = 56;
  const uStep = (w - marginX * 2) / upperCols;
  for (let i = 0; i < upperCols; i++) {
    const cx = marginX + uStep * (i + 0.5);
    const wy = 40;
    const ww = 38;
    const wh = 76;
    const wx = cx - ww / 2;

    // Ockergelbe Fensterläden mit grauer Rahmung links & rechts
    [wx - 21, wx + ww + 3].forEach((sx) => {
      ctx.fillStyle = '#687078';
      ctx.fillRect(sx, wy, 18, wh);
      ctx.fillStyle = '#D6AE54';
      ctx.fillRect(sx + 3, wy + 4, 12, wh - 8);
      ctx.fillStyle = '#9C7E3B';
      for (let ly = wy + 10; ly < wy + wh - 6; ly += 8) {
        ctx.fillRect(sx + 4, ly, 10, 2);
      }
    });

    // Weißer Sprossen-Fensterrahmen + dunkles Glas
    ctx.fillStyle = '#F2EFE9';
    ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
    ctx.fillStyle = '#44505B';
    ctx.fillRect(wx, wy, ww, wh);
    ctx.fillStyle = '#F2EFE9';
    ctx.fillRect(cx - 1.5, wy, 3, wh);
    ctx.fillRect(wx, wy + wh * 0.45, ww, 3);
  }

  // EG: 7 hohe Fenster mit breiten grauen Steingewänden (Mitte bleibt frei für Rundbogenportal)
  const lowerPositions = [110, 224, 338, 444, 580, 690, 804, 914];
  lowerPositions.forEach((cx) => {
    const wy = 166;
    const ww = 46;
    const wh = 106;
    const wx = cx - ww / 2;

    // Graue Stein-Umrahmung
    ctx.fillStyle = '#8E8A82';
    ctx.fillRect(wx - 11, wy - 10, ww + 22, wh + 20);
    // Weißes Sprossenfenster
    ctx.fillStyle = '#F3F0E9';
    ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
    ctx.fillStyle = '#38434D';
    ctx.fillRect(wx, wy, ww, wh);
    ctx.fillStyle = '#F3F0E9';
    ctx.fillRect(cx - 1.5, wy, 3, wh);
    ctx.fillRect(wx, wy + 34, ww, 3);
    ctx.fillRect(wx, wy + 70, ww, 2);

    // Kleines vergittertes Kellerfenster im Sockel
    ctx.fillStyle = '#403D39';
    ctx.fillRect(cx - 18, h - 44, 36, 26);
    ctx.strokeStyle = '#D7D2C8';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 18, h - 44, 36, 26);
  });

  // Mittiges Rundbogen-Steinportal mit dunkler Holztür
  const pCx = w / 2;
  ctx.fillStyle = '#B8B2A6';
  ctx.beginPath();
  ctx.arc(pCx, 212, 34, Math.PI, 0);
  ctx.lineTo(pCx + 34, h - 42);
  ctx.lineTo(pCx - 34, h - 42);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#5B3624';
  ctx.beginPath();
  ctx.arc(pCx, 214, 24, Math.PI, 0);
  ctx.lineTo(pCx + 24, h - 42);
  ctx.lineTo(pCx - 24, h - 42);
  ctx.closePath();
  ctx.fill();

  // Kleiner weißer Schlussstein / Wappen über dem Bogen
  ctx.fillStyle = '#EAE5DA';
  ctx.fillRect(pCx - 9, 166, 18, 20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Erzeugt ein Walmdach (abgeschrägt an allen 4 Seiten).
 */
function createHippedRoofGeo(width, height, depth, ridgeLength) {
  const hw = width / 2;
  const hd = depth / 2;
  const hr = Math.max(0.2, Math.min(hw - 0.6, ridgeLength / 2));

  const positions = new Float32Array([
    // Süd (+Z)
    -hw, 0, hd,   hw, 0, hd,   hr, height, 0,
    -hw, 0, hd,   hr, height, 0,  -hr, height, 0,
    // Nord (-Z)
     hw, 0, -hd, -hw, 0, -hd, -hr, height, 0,
     hw, 0, -hd, -hr, height, 0,   hr, height, 0,
    // West (-X)
    -hw, 0, -hd, -hw, 0, hd,  -hr, height, 0,
    // Ost (+X)
     hw, 0, hd,   hw, 0, -hd,  hr, height, 0
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Individuelles Low-Poly-Modell für „house_81“ (Repräsentatives historisches Gebäude mit 2 Ecktürmchen):
 * - Warm sandbeiger 2-geschossiger Bau mit grauem Sockel & steilem rotem Walmdach
 * - Zwei vorkragende polygonale Eckerker mit roten Spitzdächern & Patina-Spitzen an beiden Front-Ecken
 * - Mittiges Zwerchhaus mit Walmdach + zwei geschwungene Fledermausgauben
 * - Gelb-graue Klappläden im 1. OG, rote Geranien-Blumenkästen im EG und doppelläufige steinerne Freitreppe
 * - Straßenseite = lokales +Z (bei Rotation 187° exakt Richtung Straße ausgerichtet)
 */
function buildAmtsgerichtBuilding({ config, edgeMaterial }) {
  const g = new THREE.Group();

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plasterMat = matte('#DBD1BC');
  const stoneMat = matte('#A89F91');
  const stoneLightMat = matte('#C8C2B6');
  const roofRedMat = matte('#C55133');
  const copperTipMat = matte('#5A8272');
  const winDarkMat = matte('#3E4A54');
  const winWhiteMat = matte('#F2EFE9');
  const shutterYellowMat = matte('#D6AE54');
  const foliageGreenMat = matte('#4A7C3A');
  const geraniumRedMat = matte('#D93829');

  const streetTexMat = new THREE.MeshStandardMaterial({
    map: createAmtsgerichtStreetTexture(),
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const sideTexMat = new THREE.MeshStandardMaterial({
    map: createFacadeWindowTexture('#DBD1BC', 0),
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });

  const w = 21.2;
  const h = 7.8;
  const d = 11.2;

  // 1. Hauptkörper (Straßenseite = +Z)
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    [sideTexMat, sideTexMat, plasterMat, stoneMat, streetTexMat, sideTexMat]
  );
  body.position.y = h / 2;
  g.add(body);

  // Umlaufendes Traufgesims
  const eaves = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.34, d + 0.7), matte('#635A50'));
  eaves.position.y = h + 0.08;
  g.add(eaves);

  // 2. Steiles rotes Walmdach (Foto!)
  const roofH = 6.2;
  const mainRoof = new THREE.Mesh(createHippedRoofGeo(w + 1.2, roofH, d + 1.2, w * 0.56), roofRedMat);
  mainRoof.position.y = h + 0.22;
  g.add(mainRoof);

  // 3. ZWEI VORKRAGENDE POLYGONALE ECKERKER (links & rechts an der Straßenseite +Z!)
  [-1, 1].forEach((side) => {
    const tx = side * (w / 2 + 0.15);
    const tz = d / 2 + 0.15;
    const turret = new THREE.Group();
    turret.position.set(tx, 0, tz);

    // Steinerne Konsole (trichterförmig nach unten verjüngt, trägt den Erker)
    const corbel = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 0.75, 1.9, 6), stoneLightMat);
    corbel.position.y = 3.55;
    turret.add(corbel);

    // 6-eckiger Erkerkörper (1. OG)
    const bay = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3.35, 6), plasterMat);
    bay.position.y = 6.15;
    turret.add(bay);

    // Dekoratives Brüstungsband
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.34, 2.34, 0.24, 6), stoneLightMat);
    band.position.y = 5.65;
    turret.add(band);

    // Fenster auf den straßenzugewandten Erkerflächen
    for (let f = 0; f < 6; f++) {
      const a = (f / 6) * Math.PI * 2 + Math.PI / 6;
      const wx = Math.sin(a) * 1.96;
      const wz = Math.cos(a) * 1.96;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.16), winDarkMat);
      win.position.set(wx, 6.65, wz);
      win.rotation.y = a;
      win.userData.noEdges = true;
      turret.add(win);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.38, 0.1), winWhiteMat);
      frame.position.set(wx * 0.99, 6.65, wz * 0.99);
      frame.rotation.y = a;
      frame.userData.noEdges = true;
      turret.add(frame);
    }

    // Steiles spitzes rotes 6-eckiges Ziegeldach + grüne Kupfer-Turmspitze
    const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(2.65, 4.6, 6), roofRedMat);
    spireRoof.position.y = 7.82 + 2.3;
    turret.add(spireRoof);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.35, 6), copperTipMat);
    finial.position.y = 12.9;
    finial.userData.noEdges = true;
    turret.add(finial);

    g.add(turret);
  });

  // 4. MITTIGES ZWERCHHAUS IM DACH + ZWEI FLEDERMAUSGAUBEN (Foto!)
  const zwerchW = 6.2;
  const zwerchH = 2.4;
  const zwerchD = 3.8;
  const zwerch = new THREE.Mesh(new THREE.BoxGeometry(zwerchW, zwerchH, zwerchD), plasterMat);
  zwerch.position.set(0, h + 1.35, d / 2 - 2.35);
  g.add(zwerch);

  const zwerchRoof = new THREE.Mesh(createHippedRoofGeo(zwerchW + 0.8, 2.8, zwerchD + 0.9, zwerchW * 0.45), roofRedMat);
  zwerchRoof.position.set(0, h + 2.55, d / 2 - 2.35);
  g.add(zwerchRoof);

  // 2 Fenster mit ockergelben Läden am Zwerchhaus
  [-1.45, 1.45].forEach((zx) => {
    const zw = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.25, 0.16), winDarkMat);
    zw.position.set(zx, h + 1.45, d / 2 - 0.44);
    zw.userData.noEdges = true;
    g.add(zw);
    [-0.78, 0.78].forEach((ox) => {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 0.12), shutterYellowMat);
      sh.position.set(zx + ox, h + 1.45, d / 2 - 0.45);
      sh.userData.noEdges = true;
      g.add(sh);
    });
  });

  // 2 geschwungene Fledermausgauben links & rechts vom Zwerchhaus
  [-5.6, 5.6].forEach((fx) => {
    const eyeHood = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.45, 2.2, 10, 1, false, 0, Math.PI), roofRedMat);
    eyeHood.rotation.z = Math.PI / 2;
    eyeHood.rotation.y = Math.PI / 2;
    eyeHood.scale.set(1.0, 0.75, 1.4);
    eyeHood.position.set(fx, h + 1.85, d / 2 - 1.9);
    g.add(eyeHood);

    const eyeWin = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.18, 10, 1, false, 0, Math.PI), winDarkMat);
    eyeWin.rotation.z = Math.PI / 2;
    eyeWin.rotation.x = Math.PI / 2;
    eyeWin.position.set(fx, h + 1.55, d / 2 - 0.95);
    eyeWin.userData.noEdges = true;
    g.add(eyeWin);
  });

  // 5. DOPPELLÄUFIGE STEINERNE FREITREPPE VOR DEM EINGANGSPORTAL (+Z)
  const stairGroup = new THREE.Group();
  stairGroup.position.set(0, 0, d / 2 + 0.85);

  // Mittleres Podest
  const landing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.15, 1.6), stoneLightMat);
  landing.position.y = 0.575;
  stairGroup.add(landing);

  // Treppenstufen links & rechts absteigend
  [-1, 1].forEach((side) => {
    for (let step = 0; step < 3; step++) {
      const sh = 0.3 + step * 0.28;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.55, sh, 1.45), stoneLightMat);
      st.position.set(side * (2.15 + (2 - step) * 0.52), sh / 2, 0);
      stairGroup.add(st);
    }
    // Steinerne Brüstungspfeiler mit Kugeln
    const pInner = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.75, 0.48), stoneLightMat);
    pInner.position.set(side * 1.65, 1.15, 0.72);
    stairGroup.add(pInner);
    const ball1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), stoneLightMat);
    ball1.position.set(side * 1.65, 2.15, 0.72);
    stairGroup.add(ball1);

    const pOuter = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.25, 0.45), stoneLightMat);
    pOuter.position.set(side * 3.2, 0.65, 0.72);
    stairGroup.add(pOuter);
  });

  // Brüstungsmauer vorn
  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.75, 0.25), stoneMat);
  frontWall.position.set(0, 1.35, 0.72);
  stairGroup.add(frontWall);
  g.add(stairGroup);

  // 6. ROTE GERANIEN-BLUMENKÄSTEN UNTER DEN EG-FENSTERN (charmantes Foto-Detail!)
  [-8.3, -5.9, -3.6, 3.6, 5.9, 8.3].forEach((bx) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.36, 0.42), stoneMat);
    box.position.set(bx, 1.95, d / 2 + 0.22);
    g.add(box);
    const bush = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.42, 0.54), foliageGreenMat);
    bush.position.set(bx, 2.24, d / 2 + 0.26);
    bush.userData.noEdges = true;
    g.add(bush);
    // Rote Blüten-Akzente
    [-0.45, 0, 0.45].forEach((ox) => {
      const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), geraniumRedMat);
      bloom.position.set(bx + ox, 2.46, d / 2 + 0.34);
      bloom.userData.noEdges = true;
      g.add(bloom);
    });
  });

  // Dezente Architekturmodell-Kantenlinien & Schatten
  g.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (!child.userData.noEdges) {
        addArchitecturalEdges(child, edgeMaterial, config.colors.edgeThresholdDeg);
      }
    }
  });

  return g;
}

/**
 * Prozedurale Jugendstil-Tafel „Grundschule Oberer Graben“ (Foto 1 & 3)
 * mit hellblau-grünem Rankenrahmen, orangefarbenen Blüten und blauer Schrift.
 */
function createGrundschuleSignTexture() {
  const w = 512;
  const h = 320;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Sandstein-Rahmen außen
  ctx.fillStyle = '#D7CFC0';
  ctx.fillRect(0, 0, w, h);

  // Hellblauer Jugendstil-Bogenhintergrund
  ctx.fillStyle = '#7AA7D9';
  ctx.beginPath();
  ctx.moveTo(22, h - 18);
  ctx.lineTo(22, 130);
  ctx.quadraticCurveTo(22, 48, 155, 52);
  ctx.quadraticCurveTo(256, 8, 357, 52);
  ctx.quadraticCurveTo(w - 22, 48, w - 22, 130);
  ctx.lineTo(w - 22, h - 18);
  ctx.closePath();
  ctx.fill();

  // Grüne Ranken-Akzente rundherum
  ctx.strokeStyle = '#4B9B64';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(36, 62, w - 72, h - 92, 42);
  ctx.stroke();

  // Orangefarbene Jugendstil-Mohnblüten am Rand
  const flowers = [
    [256, 36], [140, 62], [372, 62],
    [48, 125], [464, 125], [46, 215], [466, 215],
    [115, 282], [256, 286], [397, 282]
  ];
  flowers.forEach(([fx, fy]) => {
    ctx.fillStyle = '#D46E44';
    ctx.beginPath();
    ctx.arc(fx, fy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E89668';
    ctx.beginPath();
    ctx.arc(fx, fy - 4, 8, 0, Math.PI * 2);
    ctx.fill();
  });

  // Cremeweiße Innenkartusche mit Terrakotta-Kontur
  ctx.fillStyle = '#F2E7DA';
  ctx.strokeStyle = '#B8643D';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(78, h - 48);
  ctx.lineTo(78, 118);
  ctx.quadraticCurveTo(165, 92, 256, 68);
  ctx.quadraticCurveTo(347, 92, w - 78, 118);
  ctx.lineTo(w - 78, h - 48);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Kleines Jugendstil-Ornament oben in der Kartusche
  ctx.fillStyle = '#C96F47';
  ctx.beginPath();
  ctx.arc(256, 98, 16, 0, Math.PI * 2);
  ctx.fill();

  // Kräftige blaue Jugendstil-Schrift „Grundschule / Oberer Graben“
  ctx.fillStyle = '#3C64B8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('Grundschule', 256, 166);
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText('Oberer Graben', 256, 224);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Prozedurale Fassadentextur für die Grundschule Oberer Graben (Foto 2 & 3):
 * Lachs-Altrosa Putz (#DA9F8B), cremeweiße Lisenen & Gesimsbänder (#F3EDE4),
 * 3 Obergeschosse mit sprossengegliederten Schulfenstern + Sockelgeschoss mit Holzläden.
 */
function createGrundschuleFacadeTexture(colsCount = 6, isSideWing = false) {
  const w = 512;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Altrosa-Aprikose Putzgrund
  ctx.fillStyle = '#DA9F8B';
  ctx.fillRect(0, 0, w, h);

  // Cremeweiße horizontale Gesimsbänder (Traufe, über 2. OG, über 1. OG, über Sockel)
  ctx.fillStyle = '#F3EDE4';
  ctx.fillRect(0, 0, w, 14);
  ctx.fillRect(0, 96, w, 12);
  ctx.fillRect(0, 196, w, 10);
  ctx.fillRect(0, 296, w, 14);

  // Vertikale cremeweiße Pilaster / Lisenen zwischen den Fensterachsen
  const marginX = isSideWing ? 28 : 16;
  const usableW = w - marginX * 2;
  const stepX = usableW / colsCount;

  ctx.fillStyle = '#F3EDE4';
  ctx.fillRect(0, 0, marginX * 0.65, 306);
  ctx.fillRect(w - marginX * 0.65, 0, marginX * 0.65, 306);
  for (let i = 1; i < colsCount; i++) {
    const px = marginX + i * stepX - 5;
    ctx.fillRect(px, 12, 10, 286);
  }

  // Fenster in 3 Obergeschossen + Sockel
  const floors = [
    { y: 24, h: 62, isUpper: true },
    { y: 118, h: 68, isUpper: false },
    { y: 216, h: 70, isUpper: false }
  ];

  floors.forEach((fl) => {
    for (let i = 0; i < colsCount; i++) {
      const cx = marginX + (i + 0.5) * stepX;
      const winW = Math.min(isSideWing ? 92 : 52, stepX * 0.68);
      const wx = cx - winW / 2;

      // Helle Putzfasche
      ctx.fillStyle = '#F6F1EA';
      ctx.fillRect(wx - 4, fl.y - 4, winW + 8, fl.h + 8);

      // Dunkelgraublaues Fensterglas
      ctx.fillStyle = '#3B4B59';
      ctx.fillRect(wx, fl.y, winW, fl.h);

      // Weiße Sprossen (Doppelfenster mit Oberlicht wie auf Foto 3)
      ctx.fillStyle = '#F3EDE4';
      ctx.fillRect(cx - 2, fl.y, 4, fl.h);
      ctx.fillRect(wx, fl.y + fl.h * 0.34, winW, 3);
      ctx.fillRect(wx, fl.y + fl.h * 0.68, winW, 2);
      if (isSideWing) {
        ctx.fillRect(wx + winW * 0.25, fl.y, 2, fl.h);
        ctx.fillRect(wx + winW * 0.75, fl.y, 2, fl.h);
      }

      // Sandstein-Fensterbank
      ctx.fillStyle = '#C9BFA9';
      ctx.fillRect(wx - 5, fl.y + fl.h + 2, winW + 10, 4);
    }
  });

  // Sockelgeschoss unten (kleinere Fenster mit dunklen Holzläden wie Foto 2)
  const baseCount = Math.max(3, Math.floor(colsCount * 0.6));
  const baseStep = usableW / baseCount;
  for (let i = 0; i < baseCount; i++) {
    const cx = marginX + (i + 0.5) * baseStep;
    const bw = 28;
    const bh = 38;
    const bx = cx - bw / 2;
    const by = 326;
    ctx.fillStyle = '#5C4A42';
    ctx.fillRect(bx - 12, by, 10, bh);
    ctx.fillRect(bx + bw + 2, by, 10, bh);
    ctx.fillStyle = '#323E48';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#EFEBE3';
    ctx.fillRect(cx - 1, by, 2, bh);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für `lod2_010` – Grundschule Oberer Graben (Leutkirch):
 * - Stattlicher 3-geschossiger Jugendstil-Schulbau in warmem Altrosa/Aprikose mit cremeweißen Lisenen
 * - Symmetrische Seitenrisalite mit steilen Dreiecksgiebeln & Ochsenaugen
 * - Rotes Walmdach mit 3 Gauben, grün patiniertem Kupfer-Dachreiter (Kuppel) & Schornstein
 * - Mittiger polygonaler Eingangs-Erker mit geschweiftem Glockendach
 * - Pausenhof-Terrasse mit Sandstein-Stützmauer, Eisengeländer, Hofbäumen, Freitreppe
 *   und dem ikonischen Jugendstil-Schild „Grundschule Oberer Graben“ zur Straßenseite (+Z)
 */
function buildGrundschuleObererGraben({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_010_GrundschuleObererGraben';

  const rough = config.materials.roughness;
  const metal = config.materials.metalness;
  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

  const roseSolidMat = matte('#DA9F8B');
  const creamMat = matte('#F3EDE4');
  const stoneMat = matte('#D4CCB9');
  const stoneDarkMat = matte('#B4AC9B');
  const roofRedMat = matte('#B85942');
  const copperPatinaMat = matte('#5D9184', { roughness: 0.72, metalness: 0.12 });
  const slateDarkMat = matte('#3E4D52');
  const winDarkMat = matte('#3B4B59');
  const railDarkMat = matte('#3B3F46');
  const yardMat = matte('#A5A8AB');
  const trunkMat = matte('#7B5D44');
  const crownMat = matte('#6F8251');

  const mainFacadeMat = matte('#FFFFFF', { map: createGrundschuleFacadeTexture(7, false) });
  const wingFacadeMat = matte('#FFFFFF', { map: createGrundschuleFacadeTexture(3, true) });
  const sideFacadeMat = matte('#FFFFFF', { map: createGrundschuleFacadeTexture(4, false) });
  const signMat = matte('#FFFFFF', { map: createGrundschuleSignTexture() });

  const w = 27.6;
  const h = 12.6;
  const d = 12.8;

  // 1. TIEFES HANG-FUNDAMENT (verhindert Schweben am Wilhelmshöhe-Hang!)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 4.6, d + 0.6), stoneDarkMat);
  plinth.position.set(0, -2.2, 0);
  g.add(plinth);

  // 2. HAUPTGEBÄUDE (3 Geschosse + Sockel)
  const mainBody = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    [sideFacadeMat, sideFacadeMat, roseSolidMat, roseSolidMat, mainFacadeMat, mainFacadeMat]
  );
  mainBody.position.set(0, h / 2, 0);
  g.add(mainBody);

  // Umlaufendes weißes Traufgesims
  const eaves = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.45, d + 0.8), creamMat);
  eaves.position.set(0, h + 0.05, 0);
  g.add(eaves);

  // 3. HAUPT-WALMDACH (Terrakotta-Rot)
  const roofH = 6.6;
  const mainRoof = new THREE.Mesh(createHippedRoofGeo(w + 1.2, roofH, d + 1.2, w - 8.5), roofRedMat);
  mainRoof.position.set(0, h + 0.25, 0);
  g.add(mainRoof);

  // 4. SYMMETRISCHE SEITENRISALITE LINKS & RECHTS (+Z Straßenseite) MIT GIEBELN & OCHSENAUGEN
  const wingW = 7.4;
  const wingProj = 1.4;
  const gableH = 5.4;

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-wingW / 2, 0);
  gableShape.lineTo(0, gableH);
  gableShape.lineTo(wingW / 2, 0);
  gableShape.closePath();
  const gableRoofGeo = new THREE.ExtrudeGeometry(gableShape, { depth: d * 0.56, bevelEnabled: false });
  gableRoofGeo.translate(0, 0, -d * 0.56);
  gableRoofGeo.computeVertexNormals();

  const gableWallGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.35, bevelEnabled: false });
  gableWallGeo.computeVertexNormals();

  [-w / 2 + wingW / 2 - 0.15, w / 2 - wingW / 2 + 0.15].forEach((wx) => {
    // Vorstehender Risalit-Baukörper
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(wingW, h, wingProj + 0.6),
      [roseSolidMat, roseSolidMat, roseSolidMat, roseSolidMat, wingFacadeMat, roseSolidMat]
    );
    wing.position.set(wx, h / 2, d / 2 + wingProj / 2 - 0.2);
    g.add(wing);

    // Fundament unter Risalit
    const wingPlinth = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.2, 4.4, wingProj + 0.8), stoneDarkMat);
    wingPlinth.position.set(wx, -2.15, d / 2 + wingProj / 2 - 0.2);
    g.add(wingPlinth);

    // Giebel-Querdach in Rot
    const gRoof = new THREE.Mesh(gableRoofGeo, roofRedMat);
    gRoof.scale.set(1.06, 1.04, 1.0);
    gRoof.position.set(wx, h + 0.15, d / 2 + wingProj + 0.15);
    g.add(gRoof);

    // Altrosa Giebeldreieck vorne + cremeweiße Lisenen & Oval-Ochsenauge (Foto 2 & 3!)
    const gWall = new THREE.Mesh(gableWallGeo, roseSolidMat);
    gWall.position.set(wx, h + 0.15, d / 2 + wingProj - 0.1);
    g.add(gWall);

    [-1.4, 1.4].forEach((px) => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.0, 0.2), creamMat);
      pil.position.set(wx + px, h + 1.65, d / 2 + wingProj + 0.22);
      pil.userData.noEdges = true;
      g.add(pil);
    });
    const oculusFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.2, 12), creamMat);
    oculusFrame.rotation.x = Math.PI / 2;
    oculusFrame.scale.set(0.78, 1, 1.25);
    oculusFrame.position.set(wx, h + 2.35, d / 2 + wingProj + 0.25);
    oculusFrame.userData.noEdges = true;
    g.add(oculusFrame);

    const oculusGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 10), winDarkMat);
    oculusGlass.rotation.x = Math.PI / 2;
    oculusGlass.scale.set(0.75, 1, 1.25);
    oculusGlass.position.set(wx, h + 2.35, d / 2 + wingProj + 0.27);
    oculusGlass.userData.noEdges = true;
    g.add(oculusGlass);
  });

  // 5. DREI KLEINE DACHGAUBEN ZWISCHEN DEN GIEBELN (+Z)
  [-3.8, 0, 3.8].forEach((dx) => {
    const dormBox = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 1.8), slateDarkMat);
    dormBox.position.set(dx, h + 1.55, d / 2 - 1.35);
    g.add(dormBox);
    const dormRoof = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.25, 4), roofRedMat);
    dormRoof.rotation.y = Math.PI / 4;
    dormRoof.position.set(dx, h + 2.85, d / 2 - 1.35);
    g.add(dormRoof);
    const dormWin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.14), winDarkMat);
    dormWin.position.set(dx, h + 1.5, d / 2 - 0.42);
    dormWin.userData.noEdges = true;
    g.add(dormWin);
  });

  // 6. GRÜNER KUPFER-DACHREITER (OKTOGONALE KUPPEL AUF DEM FIRST!) + SCHORNSTEIN
  const cupola = new THREE.Group();
  cupola.position.set(-0.6, h + roofH - 0.4, 0);
  const cupBase = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 2.2, 8), copperPatinaMat);
  cupBase.position.y = 1.1;
  cupola.add(cupBase);
  // Dunkle Laternen-Fenster rundum
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lw = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 0.14), slateDarkMat);
    lw.position.set(Math.sin(a) * 1.38, 1.35, Math.cos(a) * 1.38);
    lw.rotation.y = a;
    lw.userData.noEdges = true;
    cupola.add(lw);
  }
  const cupDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.45, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    copperPatinaMat
  );
  cupDome.position.y = 2.15;
  cupola.add(cupDome);
  const cupTip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 1.2, 6), copperPatinaMat);
  cupTip.position.y = 4.0;
  cupola.add(cupTip);
  g.add(cupola);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.4, 0.95), roofRedMat);
  chimney.position.set(5.2, h + roofH - 0.5, 0.4);
  g.add(chimney);

  // 7. MITTIGER POLYGONALER EINGANGS-ERKER MIT GLOCKENDACH (+Z, Foto 2 & 3!)
  const porch = new THREE.Group();
  porch.position.set(0, 0, d / 2 + 1.2);
  // Sandstein-Vorhalle unten mit 2 Pfeilern & dunklem Portal
  const porchBase = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.2, 3.6, 6), stoneMat);
  porchBase.position.y = 1.8;
  porch.add(porchBase);
  const porchDoor = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.7, 0.5), slateDarkMat);
  porchDoor.position.set(0, 1.35, 1.85);
  porchDoor.userData.noEdges = true;
  porch.add(porchDoor);
  // Obergeschoss-Erker mit Fenstern
  const porchUpper = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.15, 2.8, 6), creamMat);
  porchUpper.position.y = 5.0;
  porch.add(porchUpper);
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.42;
    const pw = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.15), winDarkMat);
    pw.position.set(Math.sin(a) * 2.12, 5.05, Math.cos(a) * 2.12);
    pw.rotation.y = a;
    pw.userData.noEdges = true;
    porch.add(pw);
  }
  // Geschweiftes dunkles Kupfer-Glockendach + Spitze
  const bellRoof = new THREE.Mesh(new THREE.ConeGeometry(2.65, 2.6, 6), slateDarkMat);
  bellRoof.position.y = 7.7;
  porch.add(bellRoof);
  const bellFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 1.1, 6), copperPatinaMat);
  bellFinial.position.y = 9.4;
  porch.add(bellFinial);
  g.add(porch);

  // 8. PAUSENHOF-TERRASSE, SANDSTEIN-STÜTZMAUER, JUGENDSTIL-SCHILD & HOFBÄUME (+Z)
  const yardD = 4.2;
  const yardZ = d / 2 + yardD / 2 + 0.5;
  const yardDeck = new THREE.Mesh(new THREE.BoxGeometry(w - 1.0, 0.4, yardD), yardMat);
  yardDeck.position.set(0, 0.1, yardZ);
  g.add(yardDeck);

  // Hohe Sandstein-Stützmauer vorne (reicht tief in den Hang hinab!)
  const wallZ = d / 2 + yardD + 0.45;
  const retainWall = new THREE.Mesh(new THREE.BoxGeometry(w - 1.0, 5.2, 0.7), stoneMat);
  retainWall.position.set(0, -2.0, wallZ);
  g.add(retainWall);

  // Pfeiler + dunkles Eisengeländer oben auf der Mauer
  for (let px = -12; px <= 12; px += 4.0) {
    if (Math.abs(px) < 2.2) continue;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 0.78), stoneMat);
    post.position.set(px, 1.1, wallZ);
    g.add(post);
  }
  const railLeft = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.75, 0.12), railDarkMat);
  railLeft.position.set(-7.6, 1.05, wallZ);
  railLeft.userData.noEdges = true;
  g.add(railLeft);
  const railRight = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.75, 0.12), railDarkMat);
  railRight.position.set(7.6, 1.05, wallZ);
  railRight.userData.noEdges = true;
  g.add(railRight);

  // Ikonisches geschwungenes Mauer-Portal mit „Grundschule Oberer Graben“-Tafel (Foto 1 & 3!)
  const signArch = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.1, 0.85), stoneMat);
  signArch.position.set(0, 1.85, wallZ + 0.08);
  g.add(signArch);
  const signCrown = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 0.85, 8), stoneMat);
  signCrown.rotation.x = Math.PI / 2;
  signCrown.scale.set(1.25, 1, 0.55);
  signCrown.position.set(0, 3.45, wallZ + 0.08);
  g.add(signCrown);
  const signPlaque = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 2.55), signMat);
  signPlaque.position.set(0, 1.9, wallZ + 0.53);
  signPlaque.userData.noEdges = true;
  g.add(signPlaque);

  // 4 kleine kugelig geschnittene Pausenhof-Bäume hinter der Mauer (wie auf Foto 2 & 3!)
  [-9.5, -5.5, 5.5, 9.5].forEach((tx) => {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.9, 6), trunkMat);
    tr.position.set(tx, 1.1, wallZ - 1.2);
    g.add(tr);
    const cr = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), crownMat);
    cr.position.set(tx, 2.65, wallZ - 1.2);
    cr.userData.noEdges = true;
    g.add(cr);
  });

  // Dezente Architekturmodell-Kantenlinien & Schatten
  g.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (!child.userData.noEdges) {
        addArchitecturalEdges(child, edgeMaterial, config.colors.edgeThresholdDeg);
      }
    }
  });

  return g;
}

/**
 * Prozedurale Fassaden-Plakette „Amtsgericht“ für das Eckgebäude lod2_011.
 */
function createAmtsgerichtPlaqueTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3A312A';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#C9B38D';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = '#F2E8D5';
  ctx.font = '700 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Amtsgericht', c.width / 2, c.height / 2 + 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für `lod2_011` – Amtsgericht Leutkirch (Klinker-Neorenaissance):
 * - Maße exakt passend zum realen LoD2-Grundriss: 26,0 m × 14,8 m, Traufe ~10,15 m, First ~14,2 m
 * - Sandsteinsockel mit Kellerfenstern, rotes Klinker-EG mit 2 hellen Sandsteinbändern
 * - Creme-gelbes Klinker-OG mit roten Backstein-Ecklisenen und Fensterverdachungen
 * - Dunkles Schiefer-Walmdach mit Rundbogen-Gauben, Schornstein & 2 kleinen Firstspitzen
 * - Eingangsgiebel an der Stirnseite (-X) mit Sandsteinportal & Doppelfenster darüber
 * - „Amtsgericht“-Schild an der vorderen Ecke (-X / +Z) zur Straßenseite (+Z)
 */
function buildAmtsgerichtLod2011({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_011_AmtsgerichtLeutkirch';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const sandstoneBaseMat = matte('#BEB094');
  const sandstoneTrimMat = matte('#E2D7BA');
  const portalStoneMat = matte('#C7BCA6');
  const brickRedMat = matte('#B0553C');
  const brickRedDarkMat = matte('#9E4832');
  const corniceRedMat = matte('#A85038');
  const brickCreamMat = matte('#E4DBBF');
  const roofSlateMat = matte('#2C333B');
  const windowGlassMat = matte('#283746');
  const dormerGlassMat = matte('#263442');
  const windowFrameMat = matte('#F2F0EA');
  const doorWoodMat = matte('#4B3224');
  const lampGlowMat = matte('#FFE8B0', { emissive: '#FFCC66', emissiveIntensity: 0.65 });
  const cellarDarkMat = matte('#22262B');

  const W = 26.0;
  const D = 14.8;
  const halfW = W / 2;
  const halfD = D / 2;

  // 1. Sandsteinsockel (y: 0..1.55) + Sockelgesims (1.55..1.72)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.28, 1.55, D + 0.28), sandstoneBaseMat);
  plinth.position.y = 0.775;
  g.add(plinth);

  const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(W + 0.42, 0.17, D + 0.42), sandstoneTrimMat);
  plinthCap.position.y = 1.635;
  g.add(plinthCap);

  // 2. Rotes Klinker-Erdgeschoss (y: 1.72..5.45) mit 2 umlaufenden Sandsteinbändern
  const egH = 5.45 - 1.72;
  const egCore = new THREE.Mesh(new THREE.BoxGeometry(W, egH, D), brickRedMat);
  egCore.position.y = 1.72 + egH / 2;
  g.add(egCore);

  [2.65, 4.35].forEach((by) => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 0.2, D + 0.14), sandstoneTrimMat);
    band.position.y = by;
    band.userData.noEdges = true;
    g.add(band);
  });

  // 3. Geschossgesims (y: 5.45..5.85)
  const beltRed = new THREE.Mesh(new THREE.BoxGeometry(W + 0.46, 0.22, D + 0.46), corniceRedMat);
  beltRed.position.y = 5.56;
  g.add(beltRed);

  const beltCream = new THREE.Mesh(new THREE.BoxGeometry(W + 0.34, 0.18, D + 0.34), sandstoneTrimMat);
  beltCream.position.y = 5.76;
  g.add(beltCream);

  // 4. Creme-gelbes Klinker-Obergeschoss (y: 5.85..9.65)
  const ogH = 9.65 - 5.85;
  const ogCore = new THREE.Mesh(new THREE.BoxGeometry(W, ogH, D), brickCreamMat);
  ogCore.position.y = 5.85 + ogH / 2;
  g.add(ogCore);

  // Leichte Eck-Risalite (+0.24 m) an den beiden äußeren Feldern der Längsseiten (2+4+2 Rhythmus)
  const risalitW = 6.2;
  const risalitX = halfW - risalitW / 2;
  [-risalitX, risalitX].forEach((rx) => {
    const egRis = new THREE.Mesh(new THREE.BoxGeometry(risalitW, egH, D + 0.48), brickRedMat);
    egRis.position.set(rx, 1.72 + egH / 2, 0);
    g.add(egRis);

    const ogRis = new THREE.Mesh(new THREE.BoxGeometry(risalitW, ogH, D + 0.48), brickCreamMat);
    ogRis.position.set(rx, 5.85 + ogH / 2, 0);
    g.add(ogRis);
  });

  // Rote Backstein-Ecklisenen & vertikale Gliederungs-Lisenen im Obergeschoss
  const cornerPilasterOffsets = [
    [-halfW - 0.06, -halfD - 0.24],
    [halfW + 0.06, -halfD - 0.24],
    [-halfW - 0.06, halfD + 0.24],
    [halfW + 0.06, halfD + 0.24]
  ];
  cornerPilasterOffsets.forEach(([px, pz]) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.68, ogH + 0.02, 0.68), brickRedMat);
    pil.position.set(px, 5.85 + ogH / 2, pz);
    pil.userData.noEdges = true;
    g.add(pil);
  });

  // Vertikale Pilaster zwischen Risalit und Mittelteil sowie an den Längsfeldern
  [-6.8, -2.2, 2.2, 6.8].forEach((px) => {
    [-1, 1].forEach((sz) => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.56, ogH, 0.22), brickRedMat);
      pil.position.set(px, 5.85 + ogH / 2, sz * (halfD + 0.08));
      pil.userData.noEdges = true;
      g.add(pil);
    });
  });

  // Oberes rotes Abschlussband unter der Traufe
  const ogTopBand = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, 0.34, D + 0.56), brickRedMat);
  ogTopBand.position.y = 9.48;
  ogTopBand.userData.noEdges = true;
  g.add(ogTopBand);

  // 5. Abgestuftes Traufgesims (y: 9.65..10.15)
  const eaveLower = new THREE.Mesh(new THREE.BoxGeometry(W + 0.62, 0.24, D + 0.78), brickRedDarkMat);
  eaveLower.position.y = 9.77;
  g.add(eaveLower);

  const eaveUpper = new THREE.Mesh(new THREE.BoxGeometry(W + 0.92, 0.26, D + 1.04), brickRedDarkMat);
  eaveUpper.position.y = 10.02;
  g.add(eaveUpper);

  // 6. Dunkles Schiefer-Walmdach (y: 10.15..14.2, First x = -7.5..+7.5)
  const eX = halfW + 0.5;   // 13.5 -> 27.0 m Traufe
  const eZ = halfD + 0.5;   // 7.9  -> 15.8 m Traufe
  const rX = 7.5;
  const rY = 14.2;
  const eY = 10.15;

  const hipVerts = new Float32Array([
    // Süd (+Z) Trapez
    -eX, eY, eZ,   eX, eY, eZ,   rX, rY, 0,
    -eX, eY, eZ,   rX, rY, 0,   -rX, rY, 0,
    // Nord (-Z) Trapez
     eX, eY, -eZ, -eX, eY, -eZ, -rX, rY, 0,
     eX, eY, -eZ, -rX, rY, 0,    rX, rY, 0,
    // West (-X) Walm-Dreieck
    -eX, eY, -eZ, -eX, eY, eZ,  -rX, rY, 0,
    // Ost (+X) Walm-Dreieck
     eX, eY, eZ,   eX, eY, -eZ,  rX, rY, 0
  ]);
  const hipGeo = new THREE.BufferGeometry();
  hipGeo.setAttribute('position', new THREE.BufferAttribute(hipVerts, 3));
  hipGeo.computeVertexNormals();
  const hipRoof = new THREE.Mesh(hipGeo, roofSlateMat);
  g.add(hipRoof);

  // Firstkappe
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(rX * 2 + 0.16, 0.2, 0.28), matte('#1F252B'));
  ridgeCap.position.y = rY + 0.06;
  ridgeCap.userData.noEdges = true;
  g.add(ridgeCap);

  // 2 kleine Firstspitzen an den Walm-Ecken (x = ±7.5)
  [-rX, rX].forEach((fx) => {
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 6), matte('#22282E'));
    finial.position.set(fx, rY + 0.36, 0);
    finial.userData.noEdges = true;
    g.add(finial);
  });

  // Dunkler Schornstein auf dem Dach bei x = +1.5
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.9, 0.95), matte('#252B31'));
  chimney.position.set(1.5, 13.75, 1.4);
  g.add(chimney);

  // Hilfsfunktion: Rundbogen-Gaube
  function addArchedDormer(x, y, z, rotY) {
    const dg = new THREE.Group();
    dg.position.set(x, y, z);
    dg.rotation.y = rotY;

    // Dunkle Schiefer-Tonnenhaube
    const hood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.76, 1.65, 12, 1, false, 0, Math.PI),
      roofSlateMat
    );
    hood.rotation.z = Math.PI / 2;
    hood.rotation.y = Math.PI / 2;
    hood.position.set(0, 0, -0.55);
    dg.add(hood);

    // Weißer Rundbogen-Rahmen
    const frame = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 0.14, 12, 1, false, 0, Math.PI),
      windowFrameMat
    );
    frame.rotation.z = Math.PI / 2;
    frame.rotation.y = Math.PI / 2;
    frame.position.set(0, 0, 0.25);
    frame.userData.noEdges = true;
    dg.add(frame);

    // Dunkles Glas im Bogen
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.54, 0.16, 12, 1, false, 0, Math.PI),
      dormerGlassMat
    );
    glass.rotation.z = Math.PI / 2;
    glass.rotation.y = Math.PI / 2;
    glass.position.set(0, 0, 0.26);
    glass.userData.noEdges = true;
    dg.add(glass);

    // Mittel-Sprosse
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.08), windowFrameMat);
    mullion.position.set(0, 0.26, 0.34);
    mullion.userData.noEdges = true;
    dg.add(mullion);

    g.add(dg);
  }

  // 3 Rundbogen-Gauben je Längsseite (+Z / -Z)
  [-5.2, 0, 5.2].forEach((dx) => {
    addArchedDormer(dx, 11.45, 5.1, 0);
    addArchedDormer(dx, 11.45, -5.1, Math.PI);
  });
  // 2 Rundbogen-Gauben je Schmalseite (-X / +X)
  [-2.4, 2.4].forEach((dz) => {
    addArchedDormer(-10.85, 11.45, dz, -Math.PI / 2);
    addArchedDormer(10.85, 11.45, dz, Math.PI / 2);
  });

  // Hilfsfunktion: Fenster mit weißem Kreuzrahmen und Klinker-Verdachung
  function addWindow(x, y, z, rotY, isUpper = false, width = 1.26, height = 2.05) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    // Rote Klinker-Rahmung im OG (im EG Sandstein-Sturz)
    const surroundMat = isUpper ? brickRedMat : sandstoneTrimMat;
    const surround = new THREE.Mesh(new THREE.BoxGeometry(width + 0.34, height + 0.26, 0.14), surroundMat);
    surround.position.z = 0.04;
    surround.userData.noEdges = true;
    wg.add(surround);

    // Fensterverdachung (kleine rote Klinker-Gesimsleiste oben)
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.56, 0.22, 0.24), isUpper ? brickRedDarkMat : brickRedMat);
    lintel.position.set(0, height / 2 + 0.2, 0.09);
    lintel.userData.noEdges = true;
    wg.add(lintel);

    // Fensterbank
    const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.42, 0.14, 0.26), sandstoneTrimMat);
    sill.position.set(0, -height / 2 - 0.1, 0.1);
    sill.userData.noEdges = true;
    wg.add(sill);

    // Weißer Außenrahmen
    const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.16), windowFrameMat);
    outerFrame.position.z = 0.07;
    outerFrame.userData.noEdges = true;
    wg.add(outerFrame);

    // Dunkles Fensterglas
    const glass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, height - 0.2, 0.17), windowGlassMat);
    glass.position.z = 0.08;
    glass.userData.noEdges = true;
    wg.add(glass);

    // Kreuzsprossen
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, height - 0.14, 0.19), windowFrameMat);
    vBar.position.z = 0.085;
    vBar.userData.noEdges = true;
    wg.add(vBar);

    const hBar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, 0.08, 0.19), windowFrameMat);
    hBar.position.set(0, height * 0.18, 0.085);
    hBar.userData.noEdges = true;
    wg.add(hBar);

    g.add(wg);
  }

  // Hilfsfunktion: Kellerfenster im Sandsteinsockel
  function addCellarWindow(x, z, rotY) {
    const cw = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.16), cellarDarkMat);
    cw.position.set(x, 0.85, z);
    cw.rotation.y = rotY;
    cw.userData.noEdges = true;
    g.add(cw);
  }

  // Längsseiten (+Z Straßenseite & -Z Rückseite): 8 Achsen im 2 + 4 + 2 Rhythmus
  const longX = [-10.9, -8.5, -4.6, -1.6, 1.6, 4.6, 8.5, 10.9];
  longX.forEach((wx, idx) => {
    const isOuter = idx < 2 || idx >= 6;
    const zFace = halfD + (isOuter ? 0.24 : 0);
    // +Z
    addWindow(wx, 3.65, zFace, 0, false);
    addWindow(wx, 7.65, zFace, 0, true);
    addCellarWindow(wx, halfD + 0.12, 0);
    // -Z
    addWindow(wx, 3.65, -zFace, Math.PI, false);
    addWindow(wx, 7.65, -zFace, Math.PI, true);
    addCellarWindow(wx, -halfD - 0.12, Math.PI);
  });

  // Schmalseite -X (Eingangsseite wie links auf Foto 1): 3 Achsen, Mitte = Portal + Doppelfenster
  const shortZ = [-4.6, 4.6];
  shortZ.forEach((wz) => {
    addWindow(-halfW, 3.65, wz, -Math.PI / 2, false);
    addWindow(-halfW, 7.65, wz, -Math.PI / 2, true);
    addCellarWindow(-halfW - 0.12, wz, -Math.PI / 2);

    addWindow(halfW, 3.65, wz, Math.PI / 2, false);
    addWindow(halfW, 7.65, wz, Math.PI / 2, true);
    addCellarWindow(halfW + 0.12, wz, Math.PI / 2);
  });
  // Mittlere Achse an +X (Rück-Schmalseite)
  addWindow(halfW, 3.65, 0, Math.PI / 2, false);
  addWindow(halfW, 7.65, 0, Math.PI / 2, true);
  addCellarWindow(halfW + 0.12, 0, Math.PI / 2);

  // Eingangsportal an der Stirnseite -X (z = 0)
  const portal = new THREE.Group();
  portal.position.set(-halfW, 0, 0);
  portal.rotation.y = -Math.PI / 2;

  // 2 niedrige Steinstufen
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 1.05), portalStoneMat);
  step1.position.set(0, 0.12, 0.52);
  portal.add(step1);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.24, 0.72), portalStoneMat);
  step2.position.set(0, 0.36, 0.36);
  portal.add(step2);

  // Heller Sandstein-Portalrahmen
  const pLeft = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.25, 0.55), portalStoneMat);
  pLeft.position.set(-1.15, 2.52, 0.24);
  portal.add(pLeft);
  const pRight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.25, 0.55), portalStoneMat);
  pRight.position.set(1.15, 2.52, 0.24);
  portal.add(pRight);
  const pTop = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.65, 0.64), portalStoneMat);
  pTop.position.set(0, 4.6, 0.28);
  portal.add(pTop);

  // Dunkelbraune Holztür
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.75, 3.65, 0.16), doorWoodMat);
  door.position.set(0, 2.3, 0.08);
  door.userData.noEdges = true;
  portal.add(door);

  // Warme Außenleuchte über der Tür
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), lampGlowMat);
  lamp.position.set(0, 4.02, 0.36);
  lamp.userData.noEdges = true;
  portal.add(lamp);

  g.add(portal);

  // Gekoppeltes Doppelfenster über dem Eingangsportal im Obergeschoss (-X, z = 0)
  addWindow(-halfW, 7.65, -0.78, -Math.PI / 2, true, 0.92, 2.05);
  addWindow(-halfW, 7.65, 0.78, -Math.PI / 2, true, 0.92, 2.05);

  // Dezente „Amtsgericht“-Plakette an der vorderen Ecke (-X / +Z) auf der Straßenseite (+Z)
  const plaqueTex = createAmtsgerichtPlaqueTexture();
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 0.58),
    new THREE.MeshBasicMaterial({ map: plaqueTex })
  );
  plaque.position.set(-11.2, 4.7, halfD + 0.36);
  plaque.userData.noEdges = true;
  g.add(plaque);

  // Schatten & dezente EdgesGeometry-Architekturkanten
  g.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (!child.userData.noEdges) {
        addArchitecturalEdges(child, edgeMaterial, config.colors.edgeThresholdDeg);
      }
    }
  });

  return g;
}

/**
 * Prozedurale blaue „POLIZEI“-Eckschild-Textur für das Polizeirevier Leutkirch.
 */
function createPolizeiSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#EFF6FF';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 36px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POLIZEI', c.width / 2, c.height / 2 + 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für das fehlende Polizeirevier Leutkirch (Bahnhofstraße / Karlstraße):
 * - Maße: 21,0 m × 14,0 m, abgeschrägte NO-Ecke (+X, -Z) zur Kreuzung
 * - Warmer Sandsteinsockel mit Kellerfenstern, elfenbeinweiße Putzfassade mit Sandstein-Lisenen & Gesims
 * - EG: hohe Rundbogenfenster mit Sandstein-Gewänden; OG: Fenster mit oliv-grauen Klappläden
 * - Zweistufiges rotes Terrakotta-Mansardwalmdach mit 3-Bogen-Zwerchhaus (-Z) & geschwungenem Barockgiebel (+X)
 * - Hoher Polizeifunk-Antennenmast auf dem Dach, Eingangstreppe (-X) & blaues „POLIZEI“-Schild (-X, -Z)
 */
function buildPolizeirevierLeutkirch({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_hero_polizeirevier_bahnhofstrasse';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const stuccoMat = matte('#F3EFE4');
  const plinthMat = matte('#D4C7AE');
  const trimMat = matte('#D4C5A6');
  const corniceMat = matte('#D8CBB0');
  const roofLowerMat = matte('#C46145');
  const roofUpperMat = matte('#B8563C');
  const shutterMat = matte('#83846B');
  const windowGlassMat = matte('#314252');
  const windowFrameMat = matte('#F5F3EE');
  const cellarDarkMat = matte('#262C34');
  const doorWoodMat = matte('#4A3628');
  const metalMastMat = matte('#B4BDC6');
  const finialMat = matte('#3B424A');

  const W = 21.0;
  const D = 14.0;
  const halfW = W / 2;
  const halfD = D / 2;
  const chamfer = 2.6;

  // Hilfsfunktion: 5-eckige, an (+X, -Z) abgeschrägte Grundform extrudieren
  function makeChamferedPrism(extraOut, height, bevelSize = chamfer) {
    const hw = halfW + extraOut;
    const hd = halfD + extraOut;
    const ch = bevelSize + extraOut * 0.4;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hd);         // 3D (-hw, y, +hd)
    shape.lineTo(hw, -hd);          // 3D (+hw, y, +hd)
    shape.lineTo(hw, hd - ch);      // 3D (+hw, y, -hd + ch)
    shape.lineTo(hw - ch, hd);      // 3D (+hw - ch, y, -hd)
    shape.lineTo(-hw, hd);          // 3D (-hw, y, -hd)
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }

  // 1. Sandsteinsockel (y: 0..1.45) + Sockelband
  const plinth = new THREE.Mesh(makeChamferedPrism(0.18, 1.45), plinthMat);
  g.add(plinth);

  const plinthCap = new THREE.Mesh(makeChamferedPrism(0.28, 0.16), trimMat);
  plinthCap.position.y = 1.45;
  g.add(plinthCap);

  // 2. Zweigeschossiger elfenbeinweißer Baukörper (y: 1.61..8.8)
  const bodyH = 8.8 - 1.61;
  const body = new THREE.Mesh(makeChamferedPrism(0, bodyH), stuccoMat);
  body.position.y = 1.61;
  g.add(body);

  // Geschossgesims zwischen EG & OG (y: 5.05..5.35)
  const belt = new THREE.Mesh(makeChamferedPrism(0.24, 0.24), corniceMat);
  belt.position.y = 5.08;
  g.add(belt);

  // Abgestuftes Traufgesims (y: 8.5..8.95)
  const eaveLower = new THREE.Mesh(makeChamferedPrism(0.22, 0.2), trimMat);
  eaveLower.position.y = 8.52;
  g.add(eaveLower);

  const eaveUpper = new THREE.Mesh(makeChamferedPrism(0.42, 0.24), corniceMat);
  eaveUpper.position.y = 8.72;
  g.add(eaveUpper);

  // Sandstein-Ecklisenen (rustiziert)
  [
    [-halfW + 0.3, -halfD + 0.3],
    [-halfW + 0.3, halfD - 0.3],
    [halfW - 0.3, halfD - 0.3],
    [halfW - 0.3, -halfD + chamfer + 0.15],
    [halfW - chamfer - 0.15, -halfD + 0.3]
  ].forEach(([px, pz]) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.85, bodyH + 0.02, 0.85), trimMat);
    pil.position.set(px, 1.61 + bodyH / 2, pz);
    pil.userData.noEdges = true;
    g.add(pil);
  });

  // 3. Zweistufiges rotes Terrakotta-Mansardwalmdach (y: 8.95..11.25 steil, 11.25..13.6 flach)
  function makeMansardTier(outBottom, outTop, yBottom, yTop) {
    const hb = halfW + outBottom;
    const db = halfD + outBottom;
    const ht = halfW + outTop;
    const dt = halfD + outTop;
    const cb = chamfer + outBottom * 0.4;
    const ct = Math.max(0.8, chamfer + outTop * 0.4);

    const bPts = [
      [-hb, db], [hb, db], [hb, -db + cb], [hb - cb, -db], [-hb, -db]
    ];
    const tPts = [
      [-ht, dt], [ht, dt], [ht, -dt + ct], [ht - ct, -dt], [-ht, -dt]
    ];

    const verts = [];
    for (let i = 0; i < 5; i++) {
      const ni = (i + 1) % 5;
      const [bx1, bz1] = bPts[i];
      const [bx2, bz2] = bPts[ni];
      const [tx1, tz1] = tPts[i];
      const [tx2, tz2] = tPts[ni];
      verts.push(
        bx1, yBottom, bz1,  bx2, yBottom, bz2,  tx2, yTop, tz2,
        bx1, yBottom, bz1,  tx2, yTop, tz2,     tx1, yTop, tz1
      );
    }
    // Top cap
    verts.push(
      tPts[0][0], yTop, tPts[0][1], tPts[1][0], yTop, tPts[1][1], tPts[2][0], yTop, tPts[2][1],
      tPts[0][0], yTop, tPts[0][1], tPts[2][0], yTop, tPts[2][1], tPts[3][0], yTop, tPts[3][1],
      tPts[0][0], yTop, tPts[0][1], tPts[3][0], yTop, tPts[3][1], tPts[4][0], yTop, tPts[4][1]
    );
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
  }

  const roofLower = new THREE.Mesh(makeMansardTier(0.46, -0.95, 8.95, 11.25), roofLowerMat);
  g.add(roofLower);

  const roofMidTrim = new THREE.Mesh(makeChamferedPrism(-0.92, 0.14, chamfer - 0.35), roofUpperMat);
  roofMidTrim.position.y = 11.2;
  roofMidTrim.userData.noEdges = true;
  g.add(roofMidTrim);

  // Oberes Walmdach (11.25..13.6)
  const rX = 4.6;
  const rY = 13.6;
  const uW = halfW - 0.9;
  const uD = halfD - 0.9;
  const upperVerts = new Float32Array([
    -uW, 11.25,  uD,   uW, 11.25,  uD,   rX, rY, 0,
    -uW, 11.25,  uD,   rX, rY, 0,       -rX, rY, 0,
     uW, 11.25, -uD,  -uW, 11.25, -uD,  -rX, rY, 0,
     uW, 11.25, -uD,  -rX, rY, 0,        rX, rY, 0,
    -uW, 11.25, -uD,  -uW, 11.25,  uD,  -rX, rY, 0,
     uW, 11.25,  uD,   uW, 11.25, -uD,   rX, rY, 0
  ]);
  const upperGeo = new THREE.BufferGeometry();
  upperGeo.setAttribute('position', new THREE.BufferAttribute(upperVerts, 3));
  upperGeo.computeVertexNormals();
  const roofUpper = new THREE.Mesh(upperGeo, roofUpperMat);
  g.add(roofUpper);

  // Firstspitzen (2 Stück)
  [-rX, rX].forEach((fx) => {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.8, 6), finialMat);
    fin.position.set(fx, rY + 0.4, 0);
    fin.userData.noEdges = true;
    g.add(fin);
  });

  // Hoher Polizeifunk-Antennenmast (y: 13.5..22.2)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 8.7, 8), metalMastMat);
  mast.position.set(1.2, 13.5 + 4.35, -0.4);
  mast.userData.noEdges = true;
  g.add(mast);

  [17.4, 19.0, 20.6, 21.8].forEach((ay, idx) => {
    const armLen = 1.6 - idx * 0.25;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.06, 0.06), metalMastMat);
    arm.position.set(1.2, ay, -0.4);
    arm.userData.noEdges = true;
    g.add(arm);
  });

  // 4. Hilfsfunktion: EG-Rundbogenfenster & OG-Fenster mit oliv-grauen Klappläden
  function addArchWindowEG(x, y, z, rotY, width = 1.32, height = 2.15) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    const rectH = height - width * 0.5;
    const surround = new THREE.Mesh(new THREE.BoxGeometry(width + 0.34, rectH + 0.18, 0.14), trimMat);
    surround.position.set(0, -width * 0.25, 0.04);
    surround.userData.noEdges = true;
    wg.add(surround);

    const archOuter = new THREE.Mesh(new THREE.CylinderGeometry(width / 2 + 0.17, width / 2 + 0.17, 0.14, 12, 1, false, 0, Math.PI), trimMat);
    archOuter.rotation.z = Math.PI / 2;
    archOuter.rotation.y = Math.PI / 2;
    archOuter.position.set(0, rectH / 2 - width * 0.25 + 0.08, 0.04);
    archOuter.userData.noEdges = true;
    wg.add(archOuter);

    const glassRect = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, rectH, 0.16), windowGlassMat);
    glassRect.position.set(0, -width * 0.25, 0.07);
    glassRect.userData.noEdges = true;
    wg.add(glassRect);

    const glassArch = new THREE.Mesh(new THREE.CylinderGeometry(width / 2 - 0.06, width / 2 - 0.06, 0.16, 12, 1, false, 0, Math.PI), windowGlassMat);
    glassArch.rotation.z = Math.PI / 2;
    glassArch.rotation.y = Math.PI / 2;
    glassArch.position.set(0, rectH / 2 - width * 0.25 + 0.04, 0.07);
    glassArch.userData.noEdges = true;
    wg.add(glassArch);

    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, height - 0.25, 0.18), windowFrameMat);
    vBar.position.set(0, -0.05, 0.08);
    vBar.userData.noEdges = true;
    wg.add(vBar);

    const hBar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.08, 0.18), windowFrameMat);
    hBar.position.set(0, rectH / 2 - width * 0.25 + 0.04, 0.08);
    hBar.userData.noEdges = true;
    wg.add(hBar);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.42, 0.14, 0.24), trimMat);
    sill.position.set(0, -height / 2 - 0.06, 0.1);
    sill.userData.noEdges = true;
    wg.add(sill);

    g.add(wg);
  }

  function addShutteredWindowOG(x, y, z, rotY, width = 1.28, height = 1.98) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    const surround = new THREE.Mesh(new THREE.BoxGeometry(width + 0.34, height + 0.28, 0.14), trimMat);
    surround.position.z = 0.04;
    surround.userData.noEdges = true;
    wg.add(surround);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.16), windowFrameMat);
    frame.position.z = 0.07;
    frame.userData.noEdges = true;
    wg.add(frame);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, height - 0.2, 0.17), windowGlassMat);
    glass.position.z = 0.08;
    glass.userData.noEdges = true;
    wg.add(glass);

    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, height - 0.12, 0.19), windowFrameMat);
    vBar.position.z = 0.085;
    vBar.userData.noEdges = true;
    wg.add(vBar);

    const hBar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.08, 0.19), windowFrameMat);
    hBar.position.set(0, height * 0.16, 0.085);
    hBar.userData.noEdges = true;
    wg.add(hBar);

    // Oliv-graue Klappläden links & rechts
    const shutterW = 0.56;
    [-1, 1].forEach((side) => {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(shutterW, height + 0.04, 0.09), shutterMat);
      sh.position.set(side * (width / 2 + shutterW / 2 + 0.06), 0, 0.11);
      sh.userData.noEdges = true;
      wg.add(sh);
    });

    const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.44, 0.14, 0.24), trimMat);
    sill.position.set(0, -height / 2 - 0.08, 0.1);
    sill.userData.noEdges = true;
    wg.add(sill);

    g.add(wg);
  }

  function addCellarWindow(x, z, rotY) {
    const cw = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.18), cellarDarkMat);
    cw.position.set(x, 0.78, z);
    cw.rotation.y = rotY;
    cw.userData.noEdges = true;
    g.add(cw);
  }

  // Lange Bahnhofstraße-Fassade (-Z): 5 Achsen (rechts von der abgeschrägten Ecke)
  [-7.8, -4.6, -1.4, 1.8, 5.0].forEach((wx) => {
    addArchWindowEG(wx, 3.35, -halfD, Math.PI);
    addShutteredWindowOG(wx, 6.85, -halfD, Math.PI);
    addCellarWindow(wx, -halfD - 0.12, Math.PI);
  });

  // Rückseite (+Z): 5 Achsen
  [-7.2, -3.6, 0, 3.6, 7.2].forEach((wx) => {
    addArchWindowEG(wx, 3.35, halfD, 0);
    addShutteredWindowOG(wx, 6.85, halfD, 0);
    addCellarWindow(wx, halfD + 0.12, 0);
  });

  // Abgeschrägte NO-Ecke (+X, -Z) – je 1 prominentes Fenster EG & OG
  const chMidX = halfW - chamfer / 2;
  const chMidZ = -halfD + chamfer / 2;
  const chRotY = (3 * Math.PI) / 4; // Normal zeigt nach (+1, -1)
  addArchWindowEG(chMidX, 3.35, chMidZ, chRotY, 1.38, 2.2);
  addShutteredWindowOG(chMidX, 6.85, chMidZ, chRotY, 1.34, 2.02);
  addCellarWindow(chMidX + 0.1, chMidZ - 0.1, chRotY);

  // Kurze Ost-Seite (+X, links auf Foto 1): 2 Achsen + geschwungener Barockgiebel oben
  [-1.2, 3.2].forEach((wz) => {
    addArchWindowEG(halfW, 3.35, wz, Math.PI / 2);
    addShutteredWindowOG(halfW, 6.85, wz, Math.PI / 2);
    addCellarWindow(halfW + 0.12, wz, Math.PI / 2);
  });

  // Geschwungener Barockgiebel (Schweifgiebel) auf der Ost-Seite (+X)
  const gable = new THREE.Group();
  gable.position.set(halfW - 0.4, 8.95, 1.0);
  gable.rotation.y = Math.PI / 2;

  const gBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.1, 1.2), stuccoMat);
  gBase.position.y = 1.05;
  gable.add(gBase);

  const gCurve = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 1.75, 1.22, 16, 1, false, 0, Math.PI),
    stuccoMat
  );
  gCurve.rotation.z = Math.PI / 2;
  gCurve.rotation.y = Math.PI / 2;
  gCurve.position.y = 2.05;
  gable.add(gCurve);

  const gTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(1.88, 1.88, 0.25, 16, 1, false, 0, Math.PI),
    trimMat
  );
  gTrim.rotation.z = Math.PI / 2;
  gTrim.rotation.y = Math.PI / 2;
  gTrim.position.set(0, 2.05, 0.56);
  gTrim.userData.noEdges = true;
  gable.add(gTrim);

  // Kleines ovales Giebelfenster & Doppelfenster darunter
  const oculus = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 12), windowGlassMat);
  oculus.rotation.x = Math.PI / 2;
  oculus.position.set(0, 2.65, 0.6);
  oculus.userData.noEdges = true;
  gable.add(oculus);

  [-0.75, 0.75].forEach((gx) => {
    const gw = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.2, 0.16), windowGlassMat);
    gw.position.set(gx, 1.15, 0.6);
    gw.userData.noEdges = true;
    gable.add(gw);
    const gf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 0.18), windowFrameMat);
    gf.position.set(gx, 1.15, 0.61);
    gf.userData.noEdges = true;
    gable.add(gf);
  });

  // 2 kleine Stein-Urnen links und rechts am Barockgiebel
  [-2.6, 2.6].forEach((ux) => {
    const urnBase = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), trimMat);
    urnBase.position.set(ux, 2.25, 0.18);
    urnBase.userData.noEdges = true;
    gable.add(urnBase);
    const urnCup = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), trimMat);
    urnCup.position.set(ux, 2.7, 0.18);
    urnCup.userData.noEdges = true;
    gable.add(urnCup);
  });
  g.add(gable);

  // 3-Bogen-Zwerchhaus auf der Bahnhofstraße-Dachseite (-Z)
  const dormer = new THREE.Group();
  dormer.position.set(-1.4, 8.95, -halfD + 0.55);
  dormer.rotation.y = Math.PI;

  const dBody = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.1, 1.5), stuccoMat);
  dBody.position.y = 1.05;
  dormer.add(dBody);

  const dCap = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.25, 1.7), trimMat);
  dCap.position.y = 2.18;
  dormer.add(dCap);

  [-2.4, 0, 2.4].forEach((dx) => {
    const archW = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 0.16, 12, 1, false, 0, Math.PI),
      windowGlassMat
    );
    archW.rotation.z = Math.PI / 2;
    archW.rotation.y = Math.PI / 2;
    archW.position.set(dx, 0.85, 0.76);
    archW.userData.noEdges = true;
    dormer.add(archW);
  });
  g.add(dormer);

  // Kurze West-Seite (-X, Foto 2): Eingangstreppe, Rundbogentür & Fenster
  addShutteredWindowOG(-halfW, 6.85, -3.2, -Math.PI / 2);
  addShutteredWindowOG(-halfW, 6.85, 3.2, -Math.PI / 2);
  addArchWindowEG(-halfW, 3.35, 3.2, -Math.PI / 2);
  addCellarWindow(-halfW - 0.12, 3.2, -Math.PI / 2);

  // Steinstufen & Eingangstür an -X (z = -0.8)
  const entry = new THREE.Group();
  entry.position.set(-halfW, 0, -0.8);
  entry.rotation.y = -Math.PI / 2;

  for (let s = 0; s < 4; s++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.26, 2.2 - s * 0.42), plinthMat);
    st.position.set(0, 0.13 + s * 0.26, 1.1 - s * 0.21);
    entry.add(st);
  }
  const eDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.4, 0.35), trimMat);
  eDoorFrame.position.set(0, 2.7, 0.1);
  entry.add(eDoorFrame);
  const eDoor = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.95, 0.16), doorWoodMat);
  eDoor.position.set(0, 2.48, 0.18);
  eDoor.userData.noEdges = true;
  entry.add(eDoor);
  g.add(entry);

  // Kleiner Steinpfeiler vor dem Eingang (wie Foto 2 rechts)
  const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.55, 0.65), trimMat);
  bollard.position.set(-halfW - 1.9, 0.775, -2.5);
  g.add(bollard);

  // Blaues „POLIZEI“-Schild an der NW-Ecke (-X, -Z) zur Bahnhofstraße
  const polizeiTex = createPolizeiSignTexture();
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 0.52),
    new THREE.MeshBasicMaterial({ map: polizeiTex })
  );
  sign.position.set(-halfW + 1.4, 4.4, -halfD - 0.18);
  sign.rotation.y = Math.PI;
  sign.userData.noEdges = true;
  g.add(sign);

  // Schatten & dezente EdgesGeometry-Architekturkanten
  g.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (!child.userData.noEdges) {
        addArchitecturalEdges(child, edgeMaterial, config.colors.edgeThresholdDeg);
      }
    }
  });

  return g;
}

/**
 * Zentrale Registry für individuell nach Fotos ausgearbeitete Altstadt-Gebäude.
 * Beim Laden ersetzt leutkirchMap.js die jeweilige ID dauerhaft durch dieses Modell
 * inklusive exakter Position, Rotation, Skalierung und aktualisierter AABB-Kollision.
 */
export const CUSTOM_BUILDING_OVERRIDES = {
  house_72: {
    name: 'Werdich Eckhaus',
    x: 137.4,
    z: 4.1,
    rotYDeg: 83,
    scale: [1.0, 1.0, 1.0],
    build: buildWerdichBuilding
  },
  house_81: {
    name: 'Historisches Eck-Erkerhaus',
    x: -172.9,
    z: 35.7,
    rotYDeg: 97,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 15,
    build: buildAmtsgerichtBuilding
  },
  lod2_010: {
    name: 'Grundschule Oberer Graben',
    x: 273.3,
    z: -172.6,
    rotYDeg: 287,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 18,
    build: buildGrundschuleObererGraben
  },
  lod2_011: {
    name: 'Amtsgericht Leutkirch',
    x: -127.7,
    z: -78.3,
    rotYDeg: 30,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 18,
    build: buildAmtsgerichtLod2011
  },
  polizeirevier: {
    name: 'Polizeirevier Leutkirch',
    x: -175.1,
    z: -137.5,
    rotYDeg: 17,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 17,
    build: buildPolizeirevierLeutkirch
  }
};
