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
  }
};
