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
 * Prozedurale Fassaden-Schriftzug-Textur „Stadtvilla 1908“ für die Ostwand von lod2_288.
 */
function createStadtvilla1908SignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 220;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#E6D5A1';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#4A463E';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 700 84px Georgia, "Times New Roman", serif';
  ctx.fillText('Stadtvilla', c.width / 2, 86);
  ctx.font = 'italic 700 58px Georgia, "Times New Roman", serif';
  ctx.fillText('1908', c.width / 2, 162);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Ovales graues Hausnummern-Medaillon „5“ über dem Eingangs-Vordach von lod2_288.
 */
function createStadtvillaHouseNumberTexture() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#9C9E99';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(80, 64, 62, 46, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#F2EFE6';
  ctx.beginPath();
  ctx.ellipse(80, 64, 52, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2B3036';
  ctx.font = '800 44px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('5', 80, 67);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Zwei kleine Firmenschilder links neben der Haustür (Bahnhofstraße 5).
 */
function createStadtvillaPlaquesTexture() {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  // Oberes silbergraues Schild (Eugen Schmid / Armin Schmid)
  ctx.fillStyle = '#D7DCE0';
  ctx.fillRect(16, 14, 160, 102);
  ctx.strokeStyle = '#6B7278';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 14, 160, 102);
  ctx.fillStyle = '#1E40AF';
  ctx.fillRect(58, 30, 76, 14);
  ctx.fillStyle = '#1F2937';
  ctx.font = '700 17px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Eugen Schmid', 96, 68);
  ctx.fillText('Armin Schmid', 96, 94);

  // Unteres dunkleres Messingschild (brain at work)
  ctx.fillStyle = '#9D937E';
  ctx.fillRect(16, 138, 160, 102);
  ctx.strokeStyle = '#5C5547';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 138, 160, 102);
  ctx.fillStyle = '#2B2620';
  ctx.font = '700 20px Inter, system-ui, sans-serif';
  ctx.fillText('brain at work', 96, 184);
  ctx.font = '500 13px Inter, system-ui, sans-serif';
  ctx.fillText('internetagentur', 96, 208);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_288“ (Stadtvilla 1908, Bahnhofstraße 5):
 * - Referenzen: Google Street View (Sept. 2023) + LoD2-Abmessungen (~14.55 x 9.68 m, Traufe 8.2 m, First 13.95 m)
 * - Lokales -Z = Nord / Bahnhofstraße, +X = Ost / Eingangsflügel, -X = West / 2-geschossiger Erker
 * - Warmblassgelbe Putzfassade auf hohem grauem Betonsockel mit 4 vergitterten Kellerfenstern
 * - Westlicher 2-geschossiger Vorbau mit breiten 3-teiligen Fenstern, EG-Brüstungsfeldern & OG-Balustraden-Relief
 * - Markanter straßenseitiger Zwerchgiebel mit 2 DG-Fenstern (Rollladenkästen) & Spitzbodenfenster
 * - Zurückgesetzter NO-Eingangsflügel mit 2 Granitstufen, brauner Kassettentür, Glas-Vordach, Medaillon „5“,
 *   6er-Briefkastenanlage, Verkehrsspiegel, Firmenschildern & „Stadtvilla 1908“-Schriftzug an der Ostwand
 */
function buildStadtvilla1908Lod2288({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_288_Stadtvilla1908';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plasterMat = matte('#E6D5A1');
  const plinthMat = matte('#9C9E99');
  const trimMat = matte('#A9ABA5');
  const trimLightMat = matte('#C2C3BC');
  const roofMat = matte('#BC6045');
  const roofDarkTrimMat = matte('#4A443F');
  const windowFrameMat = matte('#F5F4F0');
  const windowGlassMat = matte('#3B4B5C');
  const shutterBoxMat = matte('#8E918B');
  const cellarDarkMat = matte('#252A30');
  const doorWoodMat = matte('#5A3825');
  const sideDoorMat = matte('#D4D1C8');
  const graniteMat = matte('#7B7E82');
  const metalDarkMat = matte('#33383E');
  const mailboxMat = matte('#3E3934');
  const lampGlowMat = matte('#F5E6B8', { emissive: '#E5B869', emissiveIntensity: 0.35 });
  const canopyGlassMat = new THREE.MeshStandardMaterial({
    color: '#9FB5C4',
    roughness: 0.35,
    metalness: 0.15,
    transparent: true,
    opacity: 0.65
  });

  // -------------------------------------------------------------------------
  // 1. HAUPTBAU (X: -6.2 .. +6.0 => W=12.2, cx=-0.1 | Z: -4.6 .. +4.3 => D=8.9, cz=-0.15)
  // -------------------------------------------------------------------------
  const mainW = 12.2;
  const mainD = 8.9;
  const mainCX = -0.1;
  const mainCZ = -0.15;
  const plinthH = 1.55;
  const eaveY = 8.2;
  const ridgeY = 13.95;
  const mainRoofH = ridgeY - eaveY;
  const northFaceZ = -4.6;
  const southFaceZ = 4.3;

  // Tiefere Fundament-Schürze gegen Hangspalten
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.12, 1.6, mainD + 0.12), plinthMat);
  skirt.position.set(mainCX, -0.8, mainCZ);
  g.add(skirt);

  // Grauer Putzsockel
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.14, plinthH, mainD + 0.14), plinthMat);
  plinth.position.set(mainCX, plinthH / 2, mainCZ);
  g.add(plinth);

  // Sockel-Abschlussgesims
  const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.24, 0.12, mainD + 0.24), trimMat);
  plinthCap.position.set(mainCX, plinthH + 0.04, mainCZ);
  g.add(plinthCap);

  // Hauptkörper (blassgelber Putz, y: 1.55 .. 8.2)
  const wallH = eaveY - plinthH;
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(mainW, wallH, mainD), plasterMat);
  mainBody.position.set(mainCX, plinthH + wallH / 2, mainCZ);
  g.add(mainBody);

  // Traufgesimsband
  const eaveBand = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.28, 0.22, mainD + 0.28), trimMat);
  eaveBand.position.set(mainCX, eaveY - 0.1, mainCZ);
  g.add(eaveBand);

  // -------------------------------------------------------------------------
  // 2. STEILES HAUPT-SATTELDACH (First entlang X, Terrakotta #BC6045)
  // -------------------------------------------------------------------------
  const roofOverhangX = 0.35;
  const roofOverhangZ = 0.42;
  const mainRoofShape = new THREE.Shape();
  mainRoofShape.moveTo(-(mainD / 2 + roofOverhangZ), 0);
  mainRoofShape.lineTo(0, mainRoofH);
  mainRoofShape.lineTo(mainD / 2 + roofOverhangZ, 0);
  mainRoofShape.closePath();

  const mainRoofGeo = new THREE.ExtrudeGeometry(mainRoofShape, {
    depth: mainW + roofOverhangX * 2,
    bevelEnabled: false
  });
  mainRoofGeo.translate(0, 0, -(mainW + roofOverhangX * 2) / 2);
  mainRoofGeo.rotateY(Math.PI / 2);
  mainRoofGeo.computeVertexNormals();
  const mainRoof = new THREE.Mesh(mainRoofGeo, roofMat);
  mainRoof.position.set(mainCX, eaveY - 0.08, mainCZ);
  g.add(mainRoof);

  // Gelbe Giebeldreiecke links (-X) und rechts (+X) bündig unter dem Hauptdach
  const gableTriShape = new THREE.Shape();
  gableTriShape.moveTo(-mainD / 2, 0);
  gableTriShape.lineTo(0, mainRoofH - 0.12);
  gableTriShape.lineTo(mainD / 2, 0);
  gableTriShape.closePath();
  const gableTriGeo = new THREE.ExtrudeGeometry(gableTriShape, { depth: mainW - 0.04, bevelEnabled: false });
  gableTriGeo.translate(0, 0, -(mainW - 0.04) / 2);
  gableTriGeo.rotateY(Math.PI / 2);
  gableTriGeo.computeVertexNormals();
  const gableTri = new THREE.Mesh(gableTriGeo, plasterMat);
  gableTri.position.set(mainCX, eaveY, mainCZ);
  g.add(gableTri);

  // Dunkle Regenrinne & Schneefang an der Straßen-Traufe (-Z)
  const gutterN = new THREE.Mesh(new THREE.BoxGeometry(mainW + roofOverhangX * 2, 0.14, 0.16), roofDarkTrimMat);
  gutterN.position.set(mainCX, eaveY - 0.1, northFaceZ - roofOverhangZ);
  gutterN.userData.noEdges = true;
  g.add(gutterN);

  // -------------------------------------------------------------------------
  // 3. STRASSEN-ZWERCHGIEBEL (X: -1.7 .. +5.3 => W=7.0, cx=1.8, bündig bei Z=-4.6)
  // -------------------------------------------------------------------------
  const zgW = 7.0;
  const zgCX = 1.8;
  const zgPeakY = 13.7;
  const zgWallH = zgPeakY - eaveY;
  const zgDepth = 4.65;

  const zgShape = new THREE.Shape();
  zgShape.moveTo(-zgW / 2, 0);
  zgShape.lineTo(zgW / 2, 0);
  zgShape.lineTo(zgW / 2, 2.35);
  zgShape.lineTo(0, zgWallH);
  zgShape.lineTo(-zgW / 2, 2.35);
  zgShape.closePath();

  const zgGeo = new THREE.ExtrudeGeometry(zgShape, { depth: zgDepth, bevelEnabled: false });
  zgGeo.computeVertexNormals();
  const zgBody = new THREE.Mesh(zgGeo, plasterMat);
  zgBody.position.set(zgCX, eaveY, northFaceZ);
  g.add(zgBody);

  // Quer einschneidendes Terrakotta-Satteldach auf dem Zwerchgiebel
  const zgRoofOver = 0.32;
  const zgHalfW = zgW / 2 + zgRoofOver;
  const zgRoofSlopeTop = zgWallH + 0.18;
  const zgRoofEave = 2.22;
  const zgRoofThick = 0.24;
  const zgRoofDepth = zgDepth + 0.55;

  const zgRoofShape = new THREE.Shape();
  zgRoofShape.moveTo(-zgHalfW, zgRoofEave);
  zgRoofShape.lineTo(0, zgRoofSlopeTop);
  zgRoofShape.lineTo(zgHalfW, zgRoofEave);
  zgRoofShape.lineTo(zgHalfW, zgRoofEave - zgRoofThick);
  zgRoofShape.lineTo(0, zgRoofSlopeTop - zgRoofThick);
  zgRoofShape.lineTo(-zgHalfW, zgRoofEave - zgRoofThick);
  zgRoofShape.closePath();

  const zgRoofGeo = new THREE.ExtrudeGeometry(zgRoofShape, { depth: zgRoofDepth, bevelEnabled: false });
  zgRoofGeo.computeVertexNormals();
  const zgRoof = new THREE.Mesh(zgRoofGeo, roofMat);
  zgRoof.position.set(zgCX, eaveY, northFaceZ - 0.26);
  g.add(zgRoof);

  // -------------------------------------------------------------------------
  // 4. WESTLICHER 2-GESCHOSSIGER VORBAU / ERKER (X: -6.35 .. -2.55, Z: -5.05 .. +0.35)
  // -------------------------------------------------------------------------
  const bayW = 3.8;
  const bayD = 5.4;
  const bayCX = -4.45;
  const bayCZ = -2.35;

  const baySkirt = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.1, 1.6, bayD + 0.1), plinthMat);
  baySkirt.position.set(bayCX, -0.8, bayCZ);
  g.add(baySkirt);

  const bayPlinth = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.12, plinthH, bayD + 0.12), plinthMat);
  bayPlinth.position.set(bayCX, plinthH / 2, bayCZ);
  g.add(bayPlinth);

  const bayPlinthCap = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.22, 0.12, bayD + 0.22), trimMat);
  bayPlinthCap.position.set(bayCX, plinthH + 0.04, bayCZ);
  g.add(bayPlinthCap);

  const bayBody = new THREE.Mesh(new THREE.BoxGeometry(bayW, wallH, bayD), plasterMat);
  bayBody.position.set(bayCX, plinthH + wallH / 2, bayCZ);
  g.add(bayBody);

  // Gesims & kleiner abgeschrägter Dachabschluss auf dem Erker
  const bayCornice = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.36, 0.24, bayD + 0.36), roofDarkTrimMat);
  bayCornice.position.set(bayCX, eaveY - 0.08, bayCZ);
  g.add(bayCornice);

  const bayCap = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.26, 0.52, bayD + 0.26), roofMat);
  bayCap.position.set(bayCX, eaveY + 0.28, bayCZ);
  g.add(bayCap);

  // -------------------------------------------------------------------------
  // 5. NORDOST-EINGANGSFLÜGEL (X: +5.9 .. +8.2 => W=2.3, cx=7.05 | Z: -3.9 .. +2.2 => D=6.1, cz=-0.85)
  // -------------------------------------------------------------------------
  const ewW = 2.3;
  const ewD = 6.1;
  const ewCX = 7.05;
  const ewCZ = -0.85;
  const ewH = 8.8;
  const ewFrontZ = -3.9;
  const ewEastX = 8.2;

  const ewSkirt = new THREE.Mesh(new THREE.BoxGeometry(ewW + 0.08, 1.6, ewD + 0.08), plinthMat);
  ewSkirt.position.set(ewCX, -0.8, ewCZ);
  g.add(ewSkirt);

  const ewPlinth = new THREE.Mesh(new THREE.BoxGeometry(ewW + 0.1, plinthH, ewD + 0.1), plinthMat);
  ewPlinth.position.set(ewCX, plinthH / 2, ewCZ);
  g.add(ewPlinth);

  const ewBody = new THREE.Mesh(new THREE.BoxGeometry(ewW, ewH - plinthH, ewD), plasterMat);
  ewBody.position.set(ewCX, plinthH + (ewH - plinthH) / 2, ewCZ);
  g.add(ewBody);

  const ewCornice = new THREE.Mesh(new THREE.BoxGeometry(ewW + 0.24, 0.22, ewD + 0.24), trimMat);
  ewCornice.position.set(ewCX, ewH - 0.1, ewCZ);
  g.add(ewCornice);

  // Dachabschluss des Eingangsflügels (geneigt bis y ≈ 11.2)
  const ewRoofGeo = new THREE.ConeGeometry(Math.max(ewW, ewD) * 0.62, 2.4, 4);
  ewRoofGeo.rotateY(Math.PI / 4);
  ewRoofGeo.scale(0.65, 1.0, 1.18);
  const ewRoof = new THREE.Mesh(ewRoofGeo, roofMat);
  ewRoof.position.set(ewCX, ewH + 1.18, ewCZ);
  g.add(ewRoof);

  // -------------------------------------------------------------------------
  // 6. HILFSFUNKTIONEN FÜR FENSTER, BALUSTRADEN & KELLERFENSTER
  // -------------------------------------------------------------------------
  function addWindow(x, y, z, rotY, w, h, { panes = 2, hasRollerBox = false } = {}) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    // Graues Steingewände
    const surround = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, h + 0.22, 0.08), trimMat);
    surround.position.z = 0.02;
    surround.userData.noEdges = true;
    wg.add(surround);

    // Sohlbank
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.12, 0.14), trimMat);
    sill.position.set(0, -h / 2 - 0.08, 0.05);
    sill.userData.noEdges = true;
    wg.add(sill);

    // Weißer Rahmen
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), windowFrameMat);
    frame.position.z = 0.04;
    frame.userData.noEdges = true;
    wg.add(frame);

    // Glasfläche
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, h - 0.14, 0.11), windowGlassMat);
    glass.position.z = 0.045;
    glass.userData.noEdges = true;
    wg.add(glass);

    // Sprossen / Unterteilungen
    const barZ = 0.095;
    if (panes === 2) {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, h - 0.12, 0.03), windowFrameMat);
      vBar.position.z = barZ;
      vBar.userData.noEdges = true;
      wg.add(vBar);
    } else if (panes === 3) {
      [-w / 6, w / 6].forEach((bx) => {
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, h - 0.12, 0.03), windowFrameMat);
        vBar.position.set(bx, 0, barZ);
        vBar.userData.noEdges = true;
        wg.add(vBar);
      });
    }
    if (h >= 1.3) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.07, 0.03), windowFrameMat);
      hBar.position.set(0, h * 0.2, barZ);
      hBar.userData.noEdges = true;
      wg.add(hBar);
    }

    if (hasRollerBox) {
      const rBox = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.2, 0.14), shutterBoxMat);
      rBox.position.set(0, h / 2 - 0.05, 0.06);
      rBox.userData.noEdges = true;
      wg.add(rBox);
    }

    g.add(wg);
  }

  function addCellarWindow(x, z, rotY, w = 0.92, h = 0.56) {
    const cg = new THREE.Group();
    cg.position.set(x, 0.88, z);
    cg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.12, 0.08), trimLightMat);
    frame.position.z = 0.04;
    frame.userData.noEdges = true;
    cg.add(frame);
    const hole = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), cellarDarkMat);
    hole.position.z = 0.05;
    hole.userData.noEdges = true;
    cg.add(hole);
    // Dezentes Gitter
    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, h, 0.03), metalDarkMat);
      bar.position.set((i * w) / 6, 0, 0.105);
      bar.userData.noEdges = true;
      cg.add(bar);
    }
    g.add(cg);
  }

  function addBayParapetRelief(x, z, rotY, w, isUpper) {
    const rg = new THREE.Group();
    rg.position.set(x, isUpper ? 5.18 : 2.1, z);
    rg.rotation.y = rotY;

    if (isUpper) {
      // Balustraden-Relief mit 6 kleinen Säulchen
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.12, 0.14), trimMat);
      topRail.position.y = 0.42;
      topRail.userData.noEdges = true;
      rg.add(topRail);
      const botRail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.12, 0.14), trimMat);
      botRail.position.y = -0.35;
      botRail.userData.noEdges = true;
      rg.add(botRail);
      const count = 6;
      for (let i = 0; i < count; i++) {
        const bx = -w / 2 + (w / (count - 1)) * i;
        const bal = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.1), trimLightMat);
        bal.position.set(bx, 0.03, 0.03);
        bal.userData.noEdges = true;
        rg.add(bal);
      }
    } else {
      // Vertiefte graue Wandfelder im EG
      const panelL = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 0.76, 0.08), trimMat);
      panelL.position.set(-w * 0.25, 0.02, 0.03);
      panelL.userData.noEdges = true;
      rg.add(panelL);
      const panelR = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 0.76, 0.08), trimMat);
      panelR.position.set(w * 0.25, 0.02, 0.03);
      panelR.userData.noEdges = true;
      rg.add(panelR);
    }
    g.add(rg);
  }

  // -------------------------------------------------------------------------
  // 7. FENSTERANORDNUNG (NORD / BAHNHOFSTRASSE = -Z)
  // -------------------------------------------------------------------------
  // 3 zentrale Fensterachsen in EG & 1. OG + 3 Kellerfenster im Sockel
  const frontCols = [-0.65, 1.85, 4.35];
  frontCols.forEach((fx) => {
    addWindow(fx, 3.35, northFaceZ, Math.PI, 1.25, 1.85, { panes: 2 });
    addWindow(fx, 6.45, northFaceZ, Math.PI, 1.25, 1.8, { panes: 2 });
    addCellarWindow(fx, northFaceZ - 0.06, Math.PI);
  });

  // Zwerchgiebel: 2 DG-Fenster mit Rollladenkästen + 1 kleines Spitzbodenfenster
  addWindow(0.65, 9.85, northFaceZ, Math.PI, 1.18, 1.48, { panes: 2, hasRollerBox: true });
  addWindow(3.05, 9.85, northFaceZ, Math.PI, 1.18, 1.48, { panes: 2, hasRollerBox: true });
  addWindow(1.85, 12.15, northFaceZ, Math.PI, 0.72, 0.86, { panes: 1 });

  // Westlicher Vorbau (-X, Nord- & Westseite)
  const bayNorthZ = bayCZ - bayD / 2;
  const bayWestX = bayCX - bayW / 2;
  // Nordseite (-Z) des Erkers
  addWindow(bayCX, 3.45, bayNorthZ, Math.PI, 2.35, 1.78, { panes: 3 });
  addWindow(bayCX, 6.48, bayNorthZ, Math.PI, 2.35, 1.7, { panes: 3 });
  addBayParapetRelief(bayCX, bayNorthZ - 0.02, Math.PI, 2.3, false);
  addBayParapetRelief(bayCX, bayNorthZ - 0.02, Math.PI, 2.3, true);
  addCellarWindow(bayCX, bayNorthZ - 0.06, Math.PI, 1.05, 0.56);

  // Westseite (-X) des Erkers
  addWindow(bayWestX, 3.45, bayCZ - 0.35, -Math.PI / 2, 2.55, 1.78, { panes: 3 });
  addWindow(bayWestX, 6.48, bayCZ - 0.35, -Math.PI / 2, 2.55, 1.7, { panes: 3 });
  addBayParapetRelief(bayWestX - 0.02, bayCZ - 0.35, -Math.PI / 2, 2.5, false);
  addBayParapetRelief(bayWestX - 0.02, bayCZ - 0.35, -Math.PI / 2, 2.5, true);

  // Dezente Rückseiten-Fenster (+Z) für vollständige Rundum-Ansicht
  [-3.8, -0.65, 1.85, 4.35].forEach((bx) => {
    addWindow(bx, 3.35, southFaceZ, 0, 1.2, 1.75, { panes: 2 });
    addWindow(bx, 6.45, southFaceZ, 0, 1.2, 1.7, { panes: 2 });
  });

  // -------------------------------------------------------------------------
  // 8. EINGANGSBEREICH, STUFEN, VORDACH, BRIEFKÄSTEN, „5“ & „Stadtvilla 1908“
  // -------------------------------------------------------------------------
  // 2 graue Granitstufen vor der Haustür (X=7.05, Z=-3.9)
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.24, 0.92), graniteMat);
  step1.position.set(ewCX, 0.12, ewFrontZ - 0.48);
  g.add(step1);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.28, 0.54), graniteMat);
  step2.position.set(ewCX, 0.38, ewFrontZ - 0.27);
  g.add(step2);

  // Dunkles Geländer rechts an den Stufen
  const railPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6), metalDarkMat);
  railPost.position.set(ewCX - 0.8, 0.62, ewFrontZ - 0.86);
  railPost.userData.noEdges = true;
  g.add(railPost);
  const railBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.92), metalDarkMat);
  railBar.position.set(ewCX - 0.8, 1.15, ewFrontZ - 0.45);
  railBar.rotation.x = 0.35;
  railBar.userData.noEdges = true;
  g.add(railBar);

  // Dunkelbraune Kassettentür mit Oberlicht
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.55, 0.12), trimMat);
  doorFrame.position.set(ewCX, 1.82, ewFrontZ - 0.02);
  doorFrame.userData.noEdges = true;
  g.add(doorFrame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.4, 0.14), doorWoodMat);
  door.position.set(ewCX, 1.76, ewFrontZ - 0.04);
  door.userData.noEdges = true;
  g.add(door);
  const transom = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.46, 0.16), windowGlassMat);
  transom.position.set(ewCX, 2.66, ewFrontZ - 0.05);
  transom.userData.noEdges = true;
  g.add(transom);

  // Auskragendes dunkles Metall-/Glas-Vordach über dem Eingang
  const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 1.12), metalDarkMat);
  canopyFrame.position.set(ewCX, 3.35, ewFrontZ - 0.56);
  canopyFrame.rotation.x = 0.12;
  canopyFrame.userData.noEdges = true;
  g.add(canopyFrame);
  const canopyGlass = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.04, 0.98), canopyGlassMat);
  canopyGlass.position.set(ewCX, 3.37, ewFrontZ - 0.56);
  canopyGlass.rotation.x = 0.12;
  canopyGlass.userData.noEdges = true;
  g.add(canopyGlass);

  // Hausnummern-Medaillon „5“ über dem Vordach
  const numTex = createStadtvillaHouseNumberTexture();
  const numPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.72),
    new THREE.MeshBasicMaterial({ map: numTex, transparent: true })
  );
  numPlate.position.set(ewCX, 3.92, ewFrontZ - 0.08);
  numPlate.rotation.y = Math.PI;
  numPlate.userData.noEdges = true;
  g.add(numPlate);

  // Zwei Firmenschilder links der Haustür (aus Sicht von der Straße ist links = +X)
  const plaquesTex = createStadtvillaPlaquesTexture();
  const plaques = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.62),
    new THREE.MeshBasicMaterial({ map: plaquesTex, transparent: true })
  );
  plaques.position.set(ewCX + 0.84, 1.92, ewFrontZ - 0.07);
  plaques.rotation.y = Math.PI;
  plaques.userData.noEdges = true;
  g.add(plaques);

  // Dunkle 6er-Briefkastenanlage rechts der Tür (X ≈ 5.95, an der schmalen Hauptbau-Kante / Z=-4.6)
  const mailboxes = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.74, 0.14), mailboxMat);
  mailboxes.position.set(5.45, 2.05, northFaceZ - 0.07);
  mailboxes.userData.noEdges = true;
  g.add(mailboxes);

  // Fenster im Eingangsflügel über der Haustür (1. OG & DG)
  addWindow(ewCX, 5.55, ewFrontZ, Math.PI, 0.96, 1.48, { panes: 2 });
  addWindow(ewCX, 7.65, ewFrontZ, Math.PI, 0.82, 1.05, { panes: 1 });

  // Schmale vertikale Treppenhaus-Schlitzfenster neben dem Eingangsflügel (Hauptbau-Ostkante / +X)
  [3.4, 6.2].forEach((sy) => {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.15, 0.12), trimMat);
    slit.position.set(5.98, sy, -4.18);
    slit.rotation.y = Math.PI / 2;
    slit.userData.noEdges = true;
    g.add(slit);
    const slitGlass = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.98, 0.14), windowGlassMat);
    slitGlass.position.set(5.99, sy, -4.18);
    slitGlass.rotation.y = Math.PI / 2;
    slitGlass.userData.noEdges = true;
    g.add(slitGlass);
  });

  // Kleiner runder Verkehrsspiegel an der NO-Ecke
  const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.05), metalDarkMat);
  mirrorStem.position.set(6.02, 2.55, northFaceZ - 0.15);
  mirrorStem.userData.noEdges = true;
  g.add(mirrorStem);
  const mirrorDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14), metalDarkMat);
  mirrorDisc.position.set(6.1, 2.55, northFaceZ - 0.26);
  mirrorDisc.rotation.z = Math.PI / 2;
  mirrorDisc.rotation.y = 0.6;
  mirrorDisc.userData.noEdges = true;
  g.add(mirrorDisc);

  // Ostwand (+X = 8.2): Nebeneingang & klassischer Schriftzug „Stadtvilla 1908“
  const sideDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.25, 1.12), trimLightMat);
  sideDoorFrame.position.set(ewEastX + 0.02, 1.62, -2.1);
  sideDoorFrame.userData.noEdges = true;
  g.add(sideDoorFrame);
  const sideDoor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.12, 0.94), sideDoorMat);
  sideDoor.position.set(ewEastX + 0.03, 1.56, -2.1);
  sideDoor.userData.noEdges = true;
  g.add(sideDoor);

  const signTex = createStadtvilla1908SignTexture();
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.65, 1.15),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  signMesh.position.set(ewEastX + 0.06, 4.75, -1.3);
  signMesh.rotation.y = Math.PI / 2;
  signMesh.userData.noEdges = true;
  g.add(signMesh);

  // Fenster an der Ostwand weiter südlich
  addWindow(ewEastX, 3.45, 0.9, Math.PI / 2, 1.05, 1.55, { panes: 2 });
  addWindow(ewEastX, 6.45, 0.9, Math.PI / 2, 1.05, 1.55, { panes: 2 });

  // -------------------------------------------------------------------------
  // 9. WANDLATERNE & REGENFALLROHRE AN DER STRASSENFASSADE (-Z)
  // -------------------------------------------------------------------------
  const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.85), metalDarkMat);
  lampArm.position.set(3.2, 5.75, northFaceZ - 0.42);
  lampArm.userData.noEdges = true;
  g.add(lampArm);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.16, 10), metalDarkMat);
  lampShade.position.set(3.2, 5.58, northFaceZ - 0.82);
  lampShade.userData.noEdges = true;
  g.add(lampShade);
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), lampGlowMat);
  lampBulb.position.set(3.2, 5.44, northFaceZ - 0.82);
  lampBulb.userData.noEdges = true;
  g.add(lampBulb);

  // Dunkle Regenfallrohre links (am Erker) und rechts (am Eingangsflügel)
  [
    [-2.52, northFaceZ - 0.06],
    [5.94, northFaceZ - 0.06]
  ].forEach(([px, pz]) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, eaveY + 0.1, 6), roofDarkTrimMat);
    pipe.position.set(px, eaveY / 2, pz);
    pipe.userData.noEdges = true;
    g.add(pipe);
  });

  // Schatten & dezente Architekturmodell-Kantenlinien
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
 * Kalligrafischer Fassadenschriftzug für den Brauerei-Gasthof zum Mohren (transparent).
 */
function createMohrenScriptTexture(label, width = 1024, height = 160) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#5D4433';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = label.length > 24 ? 58 : 66;
  ctx.font = `italic 700 ${fontSize}px Georgia, "Times New Roman", serif`;
  ctx.fillText(label, width / 2, height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Ovales Wirtshausschild „Gasthof Mohren“ für den schmiedeeisernen Eck-Ausleger.
 */
function createMohrenAuslegerTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#F7F4EC';
  ctx.strokeStyle = '#2B241E';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(128, 96, 114, 80, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#B8923A';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(128, 96, 100, 68, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#2B241E';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 700 40px Georgia, "Times New Roman", serif';
  ctx.fillText('Gasthof', 128, 76);
  ctx.font = 'italic 700 42px Georgia, "Times New Roman", serif';
  ctx.fillText('Mohren', 128, 120);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Rote horizontal gelattete Speisekarten-Tafel an der SW-Ecke (Wangener Straße).
 */
function createMohrenMenuBoardTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9E3A2F';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#6E241C';
  for (let y = 0; y < 256; y += 16) {
    ctx.fillRect(0, y, 256, 3);
  }
  // Zwei weiße Speisekarten-Aushänge
  ctx.fillStyle = '#F2EFE6';
  ctx.fillRect(36, 48, 84, 112);
  ctx.fillRect(136, 48, 84, 112);
  ctx.fillStyle = '#6B7280';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(46, 66 + i * 14, 64, 4);
    ctx.fillRect(146, 66 + i * 14, 64, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_814“ (Brauerei-Gasthof zum Mohren, Wangener Straße 1):
 * - Referenzen: Google Street View (Mai 2022 / Sept. 2023) + LoD2 (30.8 × 12.0 m, Traufe 5.75 m, First 12.8 m)
 * - Lokale Achse bei rotY = -26.7°: -X = Wangener Straße (West-Stirnseite), +Z = Biergarten (Süd), -Z = Eschach (Nord)
 * - Cremeweiße Putzfassade mit niedrigem grauem Sockel, olivgrünen Klappläden & Lüftlmalerei-Verdachungen
 * - Hohes steiles Walmdach in verwittertem Terrakotta-Rotbraun, 2 Backstein-Schornsteine & dunkle Schleppgaube (-X)
 * - Schmiedeeiserner Eck-Ausleger „Gasthof Mohren“ (SW), rote Speisekarten-Tafel, Vordach-Haupteingang (+Z)
 *   sowie 2 kompakte weiße Biergarten-Sonnenschirme mit Holztischen an der Südseite
 */
function buildGasthofMohrenLod2814({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_814_GasthofMohren';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plasterMat = matte('#F1EDE4');
  const plinthMat = matte('#B2B1AA');
  const trimMat = matte('#C7B69E');
  const roofMat = matte('#A8543B');
  const chimneyMat = matte('#9C5440');
  const gutterMat = matte('#4A3E36');
  const shutterMat = matte('#5E7354');
  const windowFrameMat = matte('#F8F7F3');
  const windowGlassMat = matte('#354554');
  const dormerWallMat = matte('#4D433C');
  const woodDarkMat = matte('#5D3D2A');
  const ironBlackMat = matte('#25272B');
  const goldMat = matte('#C69C3A', { roughness: 0.45, metalness: 0.35 });
  const umbrellaMat = matte('#F5F2EB');
  const tableWoodMat = matte('#A87B4F');

  const W = 30.8;
  const D = 12.0;
  const halfW = W / 2;
  const halfD = D / 2;
  const plinthH = 0.45;
  const eaveY = 5.75;
  const ridgeY = 12.8;
  const roofH = ridgeY - eaveY;
  const over = 0.48;
  const ridgeLen = 23.2;

  // 1. Fundament-Schürze gegen Hangspalten
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 1.6, D + 0.1), plinthMat);
  skirt.position.y = -0.8;
  g.add(skirt);

  // 2. Niedriger hellgrauer Sockel
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, plinthH, D + 0.14), plinthMat);
  plinth.position.y = plinthH / 2;
  g.add(plinth);

  // 3. Cremeweißer Putzkörper (y: 0.45 .. 5.75)
  const bodyH = eaveY - plinthH;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, D), plasterMat);
  body.position.y = plinthH + bodyH / 2;
  g.add(body);

  // Dezentes Traufgesimsband
  const eaveTrim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.24, 0.2, D + 0.24), trimMat);
  eaveTrim.position.y = eaveY - 0.1;
  g.add(eaveTrim);

  // 4. Markantes hohes, steiles Walmdach (y: 5.75 .. 12.8, Firstlänge 23.2 m entlang X)
  const hw = halfW + over;
  const hd = halfD + over;
  const hr = ridgeLen / 2;
  const roofPositions = new Float32Array([
    // Süd (+Z)
    -hw, 0, hd,   hw, 0, hd,   hr, roofH, 0,
    -hw, 0, hd,   hr, roofH, 0, -hr, roofH, 0,
    // Nord (-Z)
     hw, 0, -hd, -hw, 0, -hd, -hr, roofH, 0,
     hw, 0, -hd, -hr, roofH, 0,  hr, roofH, 0,
    // West (-X, Wangener Straße)
    -hw, 0, -hd, -hw, 0, hd,  -hr, roofH, 0,
    // Ost (+X)
     hw, 0, hd,   hw, 0, -hd,  hr, roofH, 0
  ]);
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.BufferAttribute(roofPositions, 3));
  roofGeo.computeVertexNormals();
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = eaveY - 0.08;
  g.add(roof);

  // Dunkelbraune Regenrinnen entlang Nord & Süd
  [-hd, hd].forEach((gz) => {
    const gutter = new THREE.Mesh(new THREE.BoxGeometry(W + over * 2, 0.14, 0.16), gutterMat);
    gutter.position.set(0, eaveY - 0.1, gz);
    gutter.userData.noEdges = true;
    g.add(gutter);
  });

  // 5. Zwei hohe Backstein-Schornsteine auf dem Hauptfirst
  [-5.8, 3.6].forEach((cx) => {
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.35, 0.95), chimneyMat);
    stack.position.set(cx, ridgeY + 0.55, 0);
    g.add(stack);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 1.12), gutterMat);
    cap.position.set(cx, ridgeY + 1.75, 0);
    cap.userData.noEdges = true;
    g.add(cap);
  });

  // 6. Dunkle 2-fenstrige Schleppgaube auf der West-Dachfläche (-X, Wangener Straße)
  const dormer = new THREE.Group();
  dormer.position.set(-halfW + 1.7, eaveY + 1.55, 0);
  const dBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.45, 3.1), dormerWallMat);
  dormer.add(dBody);
  const dRoof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 3.4), gutterMat);
  dRoof.position.set(-0.08, 0.78, 0);
  dRoof.rotation.z = 0.16;
  dormer.add(dRoof);
  [-0.72, 0.72].forEach((wz) => {
    const dWin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 0.85), windowFrameMat);
    dWin.position.set(-1.3, 0.02, wz);
    dWin.userData.noEdges = true;
    dormer.add(dWin);
    const dGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.68), windowGlassMat);
    dGlass.position.set(-1.3, 0.02, wz);
    dGlass.userData.noEdges = true;
    dormer.add(dGlass);
  });
  g.add(dormer);

  // 7. Hilfsfunktion: Fenster mit weißen Sprossen, Lüftlmalerei-Verdachung & olivgrünen Klappläden
  function addMohrenWindow(x, y, z, rotY, w = 1.15, h = 1.42) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    // Lüftlmalerei-Giebelverdachung oben & Schürze unten
    const pediment = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.22, 0.06), trimMat);
    pediment.position.set(0, h / 2 + 0.16, 0.02);
    pediment.userData.noEdges = true;
    wg.add(pediment);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.26, 0.05), trimMat);
    apron.position.set(0, -h / 2 - 0.16, 0.02);
    apron.userData.noEdges = true;
    wg.add(apron);

    // Weißer Rahmen & dunkles Glas
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), windowFrameMat);
    frame.position.z = 0.04;
    frame.userData.noEdges = true;
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, h - 0.14, 0.09), windowGlassMat);
    glass.position.z = 0.045;
    glass.userData.noEdges = true;
    wg.add(glass);

    // Kreuzsprossen (4-teilig)
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.12, 0.03), windowFrameMat);
    vBar.position.z = 0.09;
    vBar.userData.noEdges = true;
    wg.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.06, 0.03), windowFrameMat);
    hBar.position.set(0, 0.06, 0.09);
    hBar.userData.noEdges = true;
    wg.add(hBar);

    // Olivgrüne Klappläden links & rechts
    const sW = w * 0.44;
    [-w / 2 - sW / 2 - 0.04, w / 2 + sW / 2 + 0.04].forEach((sx) => {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(sW, h - 0.04, 0.07), shutterMat);
      shutter.position.set(sx, 0, 0.065);
      shutter.userData.noEdges = true;
      wg.add(shutter);
    });

    g.add(wg);
  }

  // Westseite (-X, Wangener Straße): 4 regelmäßige Achsen
  [-4.1, -1.35, 1.35, 4.1].forEach((wz) => {
    addMohrenWindow(-halfW, 1.85, wz, -Math.PI / 2, 1.05, 1.32);
    addMohrenWindow(-halfW, 4.25, wz, -Math.PI / 2, 1.05, 1.32);
  });

  // Südseite (+Z, Biergarten): 7 Achsen im 1. OG, 6 im EG + Haupteingang
  const southCols = [-12.0, -8.2, -4.4, -0.6, 3.2, 7.0, 10.8];
  southCols.forEach((sx, idx) => {
    addMohrenWindow(sx, 4.25, halfD, 0, 1.15, 1.38);
    if (idx !== 2) {
      addMohrenWindow(sx, 1.85, halfD, 0, 1.15, 1.38);
    }
  });

  // Haupteingang Südseite (+Z) mit ziegelgedecktem Holzvordach
  const sDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.35, 0.14), trimMat);
  sDoorFrame.position.set(-4.4, 1.38, halfD + 0.03);
  sDoorFrame.userData.noEdges = true;
  g.add(sDoorFrame);
  const sDoor = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.2, 0.16), woodDarkMat);
  sDoor.position.set(-4.4, 1.32, halfD + 0.05);
  sDoor.userData.noEdges = true;
  g.add(sDoor);
  const sCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 1.45), roofMat);
  sCanopy.position.set(-4.4, 2.75, halfD + 0.65);
  sCanopy.rotation.x = 0.28;
  g.add(sCanopy);
  [-5.45, -3.35].forEach((px) => {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), woodDarkMat);
    brace.position.set(px, 2.38, halfD + 0.45);
    brace.rotation.x = -0.65;
    brace.userData.noEdges = true;
    g.add(brace);
  });

  // Nordseite (-Z, Eschach / Stadtbach): 8 Achsen + Nebeneingang
  const northCols = [-12.6, -9.0, -5.4, -1.8, 1.8, 5.4, 9.0, 12.6];
  northCols.forEach((nx, idx) => {
    addMohrenWindow(nx, 4.25, -halfD, Math.PI, 1.15, 1.38);
    if (idx !== 4) {
      addMohrenWindow(nx, 1.85, -halfD, Math.PI, 1.15, 1.38);
    }
  });
  const nDoor = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.15, 0.14), woodDarkMat);
  nDoor.position.set(1.8, 1.3, -halfD - 0.04);
  nDoor.userData.noEdges = true;
  g.add(nDoor);

  // Ostseite (+X): 3 Achsen
  [-3.2, 0, 3.2].forEach((oz) => {
    addMohrenWindow(halfW, 1.85, oz, Math.PI / 2, 1.05, 1.32);
    addMohrenWindow(halfW, 4.25, oz, Math.PI / 2, 1.05, 1.32);
  });

  // 8. Kalligrafische Fassaden-Schriftzüge (transparent, MeshStandardMaterial)
  const addScriptSign = (label, x, y, z, rotY, pw, ph) => {
    const tex = createMohrenScriptTexture(label);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.05,
      roughness: 0.9,
      metalness: 0.0
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.userData.noEdges = true;
    g.add(mesh);
  };
  addScriptSign('Brauerei-Gasthof zum Mohren', -halfW - 0.05, 3.02, 0, -Math.PI / 2, 7.2, 1.05);
  addScriptSign('Brauerei-Gasthof Mohren', -1.8, 3.02, halfD + 0.05, 0, 8.6, 1.1);
  addScriptSign('Brauerei-Gasthof Mohren', -5.4, 3.02, -halfD - 0.05, Math.PI, 8.6, 1.1);

  // 9. Schmiedeeiserner Eck-Ausleger „Gasthof Mohren“ an der SW-Ecke (-X, +Z)
  const bracket = new THREE.Group();
  bracket.position.set(-halfW, 4.15, halfD - 0.4);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.08), ironBlackMat);
  arm.position.set(-0.88, 0.25, 0);
  arm.userData.noEdges = true;
  bracket.add(arm);
  const scroll = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 0.06), goldMat);
  scroll.position.set(-0.62, 0.02, 0);
  scroll.rotation.z = 0.42;
  scroll.userData.noEdges = true;
  bracket.add(scroll);
  const signTex = createMohrenAuslegerTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    transparent: true,
    alphaTest: 0.05,
    side: THREE.DoubleSide,
    roughness: 0.55,
    metalness: 0.1
  });
  const ovalSign = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.86), signMat);
  ovalSign.position.set(-1.35, -0.35, 0);
  ovalSign.userData.noEdges = true;
  bracket.add(ovalSign);
  g.add(bracket);

  // 10. Rote gelattete Speisekarten-Tafel an der SW-Ecke (+Z Seite)
  const menuTex = createMohrenMenuBoardTexture();
  const menuStand = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 1.75, 0.14),
    matte('#FFFFFF', { map: menuTex })
  );
  menuStand.position.set(-halfW + 1.65, 1.15, halfD + 0.55);
  menuStand.rotation.y = 0.0;
  menuStand.userData.noEdges = true;
  g.add(menuStand);

  // 11. Kompakte Biergarten-Sonnenschirme & Holztische an der Südseite (+Z)
  [-9.5, -0.5].forEach((ux) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.55, 6), woodDarkMat);
    pole.position.set(ux, 1.28, halfD + 2.15);
    pole.userData.noEdges = true;
    g.add(pole);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.95, 0.65, 8), umbrellaMat);
    canopy.position.set(ux, 2.68, halfD + 2.15);
    canopy.userData.noEdges = true;
    g.add(canopy);
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 0.82), tableWoodMat);
    table.position.set(ux, 0.36, halfD + 2.15);
    table.userData.noEdges = true;
    g.add(table);
  });

  // Dunkle Regenfallrohre an den 4 Hausecken
  [
    [-halfW - 0.05, halfD - 0.08],
    [-halfW - 0.05, -halfD + 0.08],
    [halfW + 0.05, halfD - 0.08],
    [halfW + 0.05, -halfD + 0.08]
  ].forEach(([px, pz]) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, eaveY, 6), gutterMat);
    pipe.position.set(px, eaveY / 2, pz);
    pipe.userData.noEdges = true;
    g.add(pipe);
  });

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
 * Ovales dunkelgrün-schwarzes Schild „OPTIK SCHMUCK UHREN“ mit Goldrand (Marktstraße 5).
 */
function createNotzOvalSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 176;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#252B26';
  ctx.strokeStyle = '#C9A44A';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(128, 88, 118, 76, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#DEC06F';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 28px Georgia, "Times New Roman", serif';
  ctx.fillText('OPTIK', 128, 56);
  ctx.fillText('SCHMUCK', 128, 89);
  ctx.fillText('UHREN', 128, 122);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Schaufenster-Textur für Notz Uhren & Schmuck mit Oberlichtband & goldenen Auslagen.
 */
function createNotzShopfrontTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Oberlichtband mit gedämpftem Gold-Schriftzug
  ctx.fillStyle = '#B8B4A8';
  ctx.fillRect(0, 0, 256, 56);
  ctx.fillStyle = '#C4A04A';
  ctx.font = '700 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OPTIK UHREN SCHMUCK', 128, 34);
  // Dunkles Schaufenster-Glas
  ctx.fillStyle = '#262E36';
  ctx.fillRect(0, 56, 256, 200);
  // Warme Vitrinen-Auslagen
  ctx.fillStyle = 'rgba(235, 212, 165, 0.25)';
  ctx.fillRect(22, 150, 212, 82);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(22, 70, 54, 162);
  // Dunkler Sprossenrahmen
  ctx.strokeStyle = '#1E2328';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.lineTo(256, 56);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Hufeisenförmige Sonnenuhr mit Sonnenstern für den Fachwerkgiebel (Marktstraße 5).
 */
function createNotzSundialTexture() {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 192, 192);
  // Hufeisen-Bogen
  ctx.strokeStyle = '#52493F';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(96, 106, 54, Math.PI * 0.12, Math.PI * 0.88, false);
  ctx.stroke();
  // Stunden-Marken
  ctx.strokeStyle = '#8F7A52';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (0.14 + (i / 8) * 0.72);
    ctx.beginPath();
    ctx.moveTo(96 + Math.cos(a) * 44, 106 + Math.sin(a) * 44);
    ctx.lineTo(96 + Math.cos(a) * 62, 106 + Math.sin(a) * 62);
    ctx.stroke();
  }
  // Sonnenstern oben mittig
  ctx.fillStyle = '#B8923A';
  ctx.beginPath();
  ctx.arc(96, 56, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#B8923A';
  ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(96 + Math.cos(a) * 16, 56 + Math.sin(a) * 16);
    ctx.lineTo(96 + Math.cos(a) * 28, 56 + Math.sin(a) * 28);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Zifferblatt für die schmiedeeiserne Eckuhr an der SO-Ecke (Marktstraße 5).
 */
function createNotzClockFaceTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#F5F2EA';
  ctx.strokeStyle = '#25272B';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#C9A44A';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#1E2328';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 30);
  ctx.moveTo(64, 64);
  ctx.lineTo(88, 72);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_542“ (Marktstraße 5 – Notz Uhren & Schmuck):
 * - Referenzen: 360°-Street-View-Panorama (Feb. 2023) + Außenfoto (Okt. 2025) + LoD2 (6.4 × 7.25 m, First 11.2 m)
 * - Lokales +Z = Süd-Giebelfront zur Marktstraße, +X = Ost-Ecke (Eck-Schaufenster, Eckuhr & Zwerchhaus)
 * - Hellgraues Erdgeschoss mit zentraler Ladentür, 2 Front- + 1 Eck-Schaufenster, Oval-Schild & Pflanzkübeln
 * - Leicht vorkragendes 1. OG & steiles Giebeldreieck in cremeweißem Putz mit plastischem dunkelbraunem Fachwerk
 * - Hufeisen-Sonnenuhr zwischen den beiden 1.-OG-Fenstern, steiles rotbraunes Satteldach & Ost-Zwerchhaus
 */
function buildMarktstrasse5Lod2542({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_542_Marktstrasse5';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const gfStoneMat = matte('#D5D2CA');
  const plasterMat = matte('#EFE9DC');
  const timberMat = matte('#3B2D25');
  const roofMat = matte('#A9553C');
  const roofEdgeMat = matte('#3E332B');
  const shopFrameMat = matte('#2B3036');
  const windowFrameMat = matte('#F6F5F0');
  const windowGlassMat = matte('#354656');
  const planterMat = matte('#3A3E42');
  const plantGreenMat = matte('#5A7348');
  const shopTex = createNotzShopfrontTexture();
  const shopWinMat = new THREE.MeshStandardMaterial({
    map: shopTex,
    roughness: 0.45,
    metalness: 0.1
  });

  const W = 6.4;
  const D = 7.25;
  const halfW = W / 2;
  const halfD = D / 2;
  const gfH = 3.2;
  const eaveY = 6.6;
  const ridgeY = 11.2;
  const upperH = eaveY - gfH;
  const roofH = ridgeY - eaveY;
  const overhang = 0.45;

  // 1. Fundament-Schürze gegen Hangspalten
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 1.6, D + 0.1), gfStoneMat);
  skirt.position.y = -0.8;
  g.add(skirt);

  // 2. Hellgraues Erdgeschoss (y: 0 .. 3.2)
  const gfBody = new THREE.Mesh(new THREE.BoxGeometry(W, gfH, D), gfStoneMat);
  gfBody.position.y = gfH / 2;
  g.add(gfBody);

  // Zurückgesetzte zentrale Ladentür an +Z
  const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.55, 0.18), shopFrameMat);
  doorRecess.position.set(0, 1.28, halfD + 0.02);
  doorRecess.userData.noEdges = true;
  g.add(doorRecess);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.28, 0.2), windowGlassMat);
  doorGlass.position.set(0, 1.22, halfD + 0.03);
  doorGlass.userData.noEdges = true;
  g.add(doorGlass);

  // Zwei große Schaufenster an der Südfront (+Z) + dunkles Querbalken-Gesims
  [-1.78, 1.78].forEach((sx) => {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 2.08), shopWinMat);
    sw.position.set(sx, 1.56, halfD + 0.06);
    sw.userData.noEdges = true;
    g.add(sw);
  });
  const shopBand = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 0.16, D + 0.14), shopFrameMat);
  shopBand.position.y = 2.66;
  shopBand.userData.noEdges = true;
  g.add(shopBand);

  // Drittes Schaufenster um die Ost-Ecke (+X)
  const sideShop = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.08), shopWinMat);
  sideShop.position.set(halfW + 0.06, 1.56, halfD - 1.75);
  sideShop.rotation.y = Math.PI / 2;
  sideShop.userData.noEdges = true;
  g.add(sideShop);

  // Zwei dunkle Pflanzkübel vor der Südfront
  [-1.25, 1.25].forEach((px) => {
    const pot = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.58, 0.52), planterMat);
    pot.position.set(px, 0.29, halfD + 0.62);
    pot.userData.noEdges = true;
    g.add(pot);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), plantGreenMat);
    bush.position.set(px, 0.72, halfD + 0.62);
    bush.scale.set(1.1, 0.75, 0.9);
    bush.userData.noEdges = true;
    g.add(bush);
  });

  // 3. Leicht vorkragendes 1. OG (y: 3.2 .. 6.6)
  const uW = W + 0.24;
  const uD = D + 0.24;
  const uhW = uW / 2;
  const uhD = uD / 2;
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(uW, upperH, uD), plasterMat);
  upperBody.position.y = gfH + upperH / 2;
  g.add(upperBody);

  // 4. Steiles Giebeldreieck & Satteldach (First entlang Z, y: 6.6 .. 11.2)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-uhW, 0);
  gableShape.lineTo(0, roofH - 0.08);
  gableShape.lineTo(uhW, 0);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: uD, bevelEnabled: false });
  gableGeo.translate(0, 0, -uhD);
  gableGeo.computeVertexNormals();
  const gableBody = new THREE.Mesh(gableGeo, plasterMat);
  gableBody.position.y = eaveY;
  g.add(gableBody);

  // Satteldach-Schalen mit tiefem Überstand & dunkler Unterseite
  const rHalfW = uhW + overhang;
  const rLen = uD + overhang * 2;
  const slopeLen = Math.hypot(rHalfW, roofH);
  const slopeAng = Math.atan2(roofH, rHalfW);
  [-1, 1].forEach((side) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.14, 0.24, rLen), roofMat);
    slab.position.set(side * (rHalfW / 2), eaveY + roofH / 2 - 0.06, 0);
    slab.rotation.z = -side * slopeAng;
    g.add(slab);
    // Dunkles Ortgang-Brett vorne
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.16, 0.28, 0.12), roofEdgeMat);
    fascia.position.set(side * (rHalfW / 2), eaveY + roofH / 2 - 0.1, uhD + overhang - 0.06);
    fascia.rotation.z = -side * slopeAng;
    fascia.userData.noEdges = true;
    g.add(fascia);
  });

  // 5. Markantes ostseitiges Zwerchhaus (+X) mit eigenem rotbraunem Satteldach
  const zwW = 3.2; // Breite entlang Z
  const zwD = 2.6; // Tiefe entlang X
  const zwH = 2.45;
  const zwZ = -0.3;
  const zwBody = new THREE.Mesh(new THREE.BoxGeometry(zwD, zwH, zwW), plasterMat);
  zwBody.position.set(uhW - 0.55, eaveY + zwH / 2 - 0.2, zwZ);
  g.add(zwBody);

  const zwRoofShape = new THREE.Shape();
  zwRoofShape.moveTo(-zwW / 2 - 0.25, 0);
  zwRoofShape.lineTo(0, 1.55);
  zwRoofShape.lineTo(zwW / 2 + 0.25, 0);
  zwRoofShape.closePath();
  const zwRoofGeo = new THREE.ExtrudeGeometry(zwRoofShape, { depth: zwD + 0.55, bevelEnabled: false });
  zwRoofGeo.translate(0, 0, -(zwD + 0.55) / 2);
  zwRoofGeo.rotateY(Math.PI / 2);
  zwRoofGeo.computeVertexNormals();
  const zwRoof = new THREE.Mesh(zwRoofGeo, roofMat);
  zwRoof.position.set(uhW - 0.55, eaveY + zwH - 0.26, zwZ);
  g.add(zwRoof);

  // 6. Hilfsfunktion: plastische Fachwerkbalken
  function addBeam(x, y, z, w, h, d, rotZ = 0, rotX = 0) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), timberMat);
    b.position.set(x, y, z);
    b.rotation.set(rotX, 0, rotZ);
    b.userData.noEdges = true;
    g.add(b);
  }

  // Front-Fachwerk (+Z) & Rückseite (-Z)
  [uhD + 0.03, -uhD - 0.03].forEach((fz) => {
    const bt = 0.08;
    // Horizontale Rähme/Schwellen
    addBeam(0, gfH + 0.09, fz, uW + 0.08, 0.18, bt);
    addBeam(0, gfH + 1.05, fz, uW + 0.06, 0.15, bt);
    addBeam(0, eaveY - 0.08, fz, uW + 0.08, 0.18, bt);
    addBeam(0, eaveY + 1.95, fz, uW * 0.58, 0.15, bt);
    // Vertikale Ständer im 1. OG
    [-uhW + 0.1, -1.25, 1.25, uhW - 0.1].forEach((bx) => {
      addBeam(bx, gfH + upperH / 2, fz, 0.16, upperH, bt);
    });
    // Diagonale Eckstreben im 1. OG
    addBeam(-uhW + 0.52, gfH + 1.85, fz, 0.13, 2.2, bt, -0.34);
    addBeam(uhW - 0.52, gfH + 1.85, fz, 0.13, 2.2, bt, 0.34);
    // Ständer & Andreaskreuz im Giebel
    [-1.4, 0, 1.4].forEach((bx) => {
      const colH = bx === 0 ? roofH * 0.55 : 1.95;
      addBeam(bx, eaveY + colH / 2, fz, 0.15, colH, bt);
    });
    addBeam(0, eaveY + 0.95, fz, 0.12, 2.05, bt, 0.68);
    addBeam(0, eaveY + 0.95, fz, 0.12, 2.05, bt, -0.68);
    addBeam(0, eaveY + 3.1, fz, 0.12, 1.55, bt, 0.55);
    addBeam(0, eaveY + 3.1, fz, 0.12, 1.55, bt, -0.55);
  });

  // Seiten-Fachwerk (+X Ost & -X West)
  [uhW + 0.03, -uhW - 0.03].forEach((fx) => {
    const bt = 0.08;
    addBeam(fx, gfH + 0.09, 0, bt, 0.18, uD + 0.08);
    addBeam(fx, gfH + 1.12, 0, bt, 0.15, uD + 0.06);
    addBeam(fx, eaveY - 0.08, 0, bt, 0.18, uD + 0.08);
    [-uhD + 0.12, -1.25, 1.25, uhD - 0.12].forEach((bz) => {
      addBeam(fx, gfH + upperH / 2, bz, bt, upperH, 0.16);
    });
    addBeam(fx, gfH + 1.9, uhD - 0.65, bt, 2.1, 0.13, 0, 0.35);
    addBeam(fx, gfH + 1.9, -uhD + 0.65, bt, 2.1, 0.13, 0, -0.35);
  });

  // 7. Weiße Sprossenfenster (ohne Läden!)
  function addNotzWindow(x, y, z, rotY, w, h) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), windowFrameMat);
    frame.position.z = 0.04;
    frame.userData.noEdges = true;
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, h - 0.14, 0.09), windowGlassMat);
    glass.position.z = 0.045;
    glass.userData.noEdges = true;
    wg.add(glass);
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.12, 0.03), windowFrameMat);
    vBar.position.z = 0.09;
    vBar.userData.noEdges = true;
    wg.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.06, 0.03), windowFrameMat);
    hBar.position.set(0, 0.08, 0.09);
    hBar.userData.noEdges = true;
    wg.add(hBar);
    g.add(wg);
  }

  // Süd-Giebelfront (+Z): 2 symmetrische 1.-OG-Fenster + 1 DG-Fenster
  addNotzWindow(-1.82, 5.15, uhD + 0.02, 0, 1.15, 1.38);
  addNotzWindow(1.82, 5.15, uhD + 0.02, 0, 1.15, 1.38);
  addNotzWindow(0, 8.65, uhD + 0.02, 0, 0.96, 0.92);

  // Ostseite (+X): 1.-OG-Fenster + 2 Fenster im Zwerchhaus
  addNotzWindow(uhW + 0.02, 5.15, 1.95, Math.PI / 2, 0.95, 1.2);
  addNotzWindow(uhW + 0.76, eaveY + 1.0, zwZ - 0.65, Math.PI / 2, 0.76, 0.88);
  addNotzWindow(uhW + 0.76, eaveY + 1.0, zwZ + 0.65, Math.PI / 2, 0.76, 0.88);

  // Nordseite (-Z): 2 dezente Fenster für Rundum-Ansicht
  addNotzWindow(-1.5, 5.15, -uhD - 0.02, Math.PI, 1.0, 1.2);
  addNotzWindow(1.5, 5.15, -uhD - 0.02, Math.PI, 1.0, 1.2);

  // 8. Ovales Schild „OPTIK SCHMUCK UHREN“ über der Eingangstür (+Z)
  const ovalTex = createNotzOvalSignTexture();
  const ovalMat = new THREE.MeshStandardMaterial({
    map: ovalTex,
    transparent: true,
    alphaTest: 0.05,
    roughness: 0.6,
    metalness: 0.1
  });
  const ovalSign = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.82), ovalMat);
  ovalSign.position.set(0, 3.22, uhD + 0.12);
  ovalSign.userData.noEdges = true;
  g.add(ovalSign);

  // 9. Hufeisen-Sonnenuhr mit Sonnenstern zwischen den 1.-OG-Fenstern (+Z)
  const sunTex = createNotzSundialTexture();
  const sunMat = new THREE.MeshStandardMaterial({
    map: sunTex,
    transparent: true,
    alphaTest: 0.05,
    roughness: 0.85,
    metalness: 0.05
  });
  const sundial = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.28), sunMat);
  sundial.position.set(0, 5.18, uhD + 0.08);
  sundial.userData.noEdges = true;
  g.add(sundial);

  // 10. Schmiedeeiserne Eckuhr an der SO-Ecke (+X, +Z)
  const clkBracket = new THREE.Group();
  clkBracket.position.set(uhW, 5.15, uhD - 0.25);
  const clkArm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.06), shopFrameMat);
  clkArm.position.set(0.7, 0.12, 0);
  clkArm.userData.noEdges = true;
  clkBracket.add(clkArm);
  const clkTex = createNotzClockFaceTexture();
  const clkMat = new THREE.MeshStandardMaterial({
    map: clkTex,
    transparent: true,
    alphaTest: 0.05,
    side: THREE.DoubleSide,
    roughness: 0.5,
    metalness: 0.1
  });
  const clkFace = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), clkMat);
  clkFace.position.set(1.15, -0.22, 0);
  clkFace.userData.noEdges = true;
  clkBracket.add(clkFace);
  g.add(clkBracket);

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
 * Individuelles Low-Poly-Modell für „lod2_478“ (Pfefferbergweg 3, Hanglage am Pfefferberg):
 * - Referenzen: Street View Apr. 2022 (von 1 Memminger Str.) + Photosphere Sept. 2023 + 3D-Satellit + LoD2
 * - Maße: 6.5 × 9.75 m, Traufe 9.9 m, First 13.6 m, rotY = 14.5° (-X = West-Straßenfassade, First entlang Z)
 * - Tiefe Hang-Fundamentschürze, dunkelgraues Sockelgeschoss mit dunkelbraunem Vordach
 * - Niedrige Beton-/Naturstein-Stützmauer mit 5 kegelförmigen dunkelgrünen Thujen vor der Westseite
 * - 2 hellgelb-cremefarbene Obergeschosse mit 3 Fensterachsen (weiße Rahmen, dezente Rollladenkästen, ohne Läden)
 * - Steiles orangerot-terrakottafarbenes Satteldach mit 2 großen weißen Dachflächenfenstern & grauem Schornstein
 */
function buildPfefferbergweg3Lod2478({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_478_Pfefferbergweg3';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plasterMat = matte('#ECE5C4');
  const plinthMat = matte('#55595E');
  const canopyBrownMat = matte('#5C4030');
  const wallStoneMat = matte('#9C9A92');
  const thujaMat = matte('#3E5936');
  const trunkMat = matte('#4A3628');
  const roofMat = matte('#C25E41');
  const trimWhiteMat = matte('#F5F3EE');
  const windowGlassMat = matte('#344656');
  const rollerMat = matte('#D4D7DA');
  const chimneyMat = matte('#B5B7BA');

  const W = 6.5;
  const D = 9.75;
  const halfW = W / 2;
  const halfD = D / 2;
  const plinthH = 2.7;
  const eaveY = 9.9;
  const ridgeY = 13.6;
  const upperH = eaveY - plinthH;
  const roofH = ridgeY - eaveY;
  const overhang = 0.38;

  // 1. Tiefe Hang-Fundament-Schürze (y: -2.6 .. 0)
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 2.6, D + 0.1), plinthMat);
  skirt.position.y = -1.3;
  g.add(skirt);

  // 2. Dunkelgraues Sockel-/Hanggeschoss (y: 0 .. 2.7)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, plinthH, D), plinthMat);
  plinth.position.set(0.06, plinthH / 2, 0);
  g.add(plinth);

  // Dunkelbraunes auskragendes Vordach / Gesims entlang der Westfassade (-X)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, D + 0.2), canopyBrownMat);
  canopy.position.set(-halfW - 0.32, plinthH + 0.05, 0);
  g.add(canopy);

  // Niedrige Beton-/Naturstein-Stützmauer vor der Westseite + 5 kegelförmige Thujen
  const retWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, D + 1.4), wallStoneMat);
  retWall.position.set(-halfW - 1.15, 0.48, 0);
  g.add(retWall);
  for (let i = 0; i < 5; i++) {
    const tz = -3.6 + i * 1.8;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.45, 6), trunkMat);
    trunk.position.set(-halfW - 0.72, 0.95, tz);
    trunk.userData.noEdges = true;
    g.add(trunk);
    const bush = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.85, 7), thujaMat);
    bush.position.set(-halfW - 0.72, 1.95, tz);
    bush.userData.noEdges = true;
    g.add(bush);
  }

  // 3. Zwei volle hellgelb-cremefarbene Obergeschosse (y: 2.7 .. 9.9)
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, upperH, D), plasterMat);
  body.position.y = plinthH + upperH / 2;
  g.add(body);

  // Weißes Traufband
  const eaveBand = new THREE.Mesh(new THREE.BoxGeometry(W + 0.22, 0.2, D + 0.22), trimWhiteMat);
  eaveBand.position.y = eaveY - 0.1;
  g.add(eaveBand);

  // 4. Gelbe Giebeldreiecke an Nord (-Z) & Süd (+Z) + steiles Terrakotta-Satteldach
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfW, 0);
  gableShape.lineTo(0, roofH - 0.08);
  gableShape.lineTo(halfW, 0);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D - 0.04, bevelEnabled: false });
  gableGeo.translate(0, 0, -(D - 0.04) / 2);
  gableGeo.computeVertexNormals();
  const gableMesh = new THREE.Mesh(gableGeo, plasterMat);
  gableMesh.position.y = eaveY;
  g.add(gableMesh);

  const rHalfW = halfW + overhang;
  const rLen = D + overhang * 2;
  const slopeLen = Math.hypot(rHalfW, roofH);
  const slopeAng = Math.atan2(roofH, rHalfW);
  [-1, 1].forEach((side) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.14, 0.22, rLen), roofMat);
    slab.position.set(side * (rHalfW / 2), eaveY + roofH / 2 - 0.05, 0);
    slab.rotation.z = -side * slopeAng;
    g.add(slab);
  });

  // 5. Zwei große weiße Dachflächenfenster (Skylights) auf der West-Dachfläche (-X)
  [-1.1, 1.35].forEach((sz, idx) => {
    const distFromRidge = idx === 0 ? 0.42 : 0.62;
    const fx = -rHalfW * distFromRidge;
    const fy = eaveY + roofH * (1 - distFromRidge) + 0.06;
    const sky = new THREE.Group();
    sky.position.set(fx, fy, sz);
    sky.rotation.z = slopeAng;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 1.05), trimWhiteMat);
    frame.userData.noEdges = true;
    sky.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.84), windowGlassMat);
    glass.userData.noEdges = true;
    sky.add(glass);
    g.add(sky);
  });

  // Hellgrauer Schornstein nahe dem Nordende des Firsts (-Z)
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.55, 0.72), chimneyMat);
  chimney.position.set(0.15, ridgeY + 0.35, -3.1);
  g.add(chimney);

  // 6. Fenster (weiße Rahmen, dezente Rollladenkästen, ohne Klappläden)
  function addHanghausWindow(x, y, z, rotY, w = 1.24, h = 1.48) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), trimWhiteMat);
    frame.position.z = 0.04;
    frame.userData.noEdges = true;
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, h - 0.14, 0.09), windowGlassMat);
    glass.position.z = 0.045;
    glass.userData.noEdges = true;
    wg.add(glass);
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.12, 0.03), trimWhiteMat);
    vBar.position.z = 0.09;
    vBar.userData.noEdges = true;
    wg.add(vBar);
    const roller = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.16, 0.12), rollerMat);
    roller.position.set(0, h / 2 - 0.04, 0.06);
    roller.userData.noEdges = true;
    wg.add(roller);
    g.add(wg);
  }

  // Westfassade (-X) & Ostfassade (+X): 3 gleichmäßige Fensterachsen
  [-3.0, 0.0, 3.0].forEach((wz) => {
    addHanghausWindow(-halfW, 4.65, wz, -Math.PI / 2);
    addHanghausWindow(-halfW, 7.75, wz, -Math.PI / 2);
    addHanghausWindow(halfW, 4.65, wz, Math.PI / 2);
    addHanghausWindow(halfW, 7.75, wz, Math.PI / 2);
  });

  // Nord- (-Z) & Südgiebel (+Z): 2 Achsen in 1. & 2. OG + kleines Giebelfenster
  [-halfD, halfD].forEach((gz) => {
    const ry = gz < 0 ? Math.PI : 0;
    [-1.45, 1.45].forEach((wx) => {
      addHanghausWindow(wx, 4.65, gz, ry, 1.15, 1.42);
      addHanghausWindow(wx, 7.75, gz, ry, 1.15, 1.42);
    });
    addHanghausWindow(0, 11.2, gz, ry, 0.85, 0.92);
  });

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
 * Schwarzes Oberlicht-Schild „JUGENDHAUS“ über dem Haupteingang (Poststraße 8).
 */
function createJugendhausSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1E2124';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#F2F0E8';
  ctx.font = '800 32px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('JUGENDHAUS', c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Warm oliv-ockerfarbene vertikale Holzschalung (Deckleisten) für das OG von Poststraße 8.
 */
function createJugendhausSidingTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9C9476';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = '#857E62';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = 'rgba(255,250,235,0.08)';
    ctx.fillRect(x + 4, 0, 4, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Transparenter 8-zackiger Stern-/Rosetten-Giebellüfter für Poststraße 8.
 */
function createJugendhausRosetteTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#7A746A';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? 54 : 36;
    const px = 64 + Math.cos(a) * r;
    const py = 64 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#25292E';
  ctx.beginPath();
  ctx.arc(64, 64, 24, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_810“ (Poststraße 8 – Jugendhaus Leutkirch):
 * - Referenzen: Google Street View (Sept. 2023) + LoD2 (Hauptbau 12.6 × 12.6 m, Kreuzgiebel First 9.4 m, SO-Anbau +4.0 m)
 * - Lokales -X = NW-Haupteingang (Doppeltreppe, „JUGENDHAUS“-Schild, Risalit), +Z = SW-Straße (L308), +X = SO-Terrassenanbau
 * - Blaugrauer Sockel, beige Holzschindel-EG & Mittelrisalite, oliv-ockerfarbene vertikale Holzschalung im OG
 * - Schieferblaue Klappläden & Ortgangbretter, taupefarbene Zierrahmen, 8-zackige Stern-Rosetten in den Giebeln
 * - Kreuz-Satteldach in Terrakotta & eingeschossiger SO-Flachdach-Anbau mit blauer Dachterrassen-Balustrade
 */
function buildJugendhausLod2810({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_810_Jugendhaus';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plinthMat = matte('#6F7E8C');
  const shingleMat = matte('#DDD1B7');
  const sidingTex = createJugendhausSidingTexture();
  const sidingMat = new THREE.MeshStandardMaterial({
    map: sidingTex,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const trimTaupeMat = matte('#7A746A');
  const slateBlueMat = matte('#3C7399');
  const roofMat = matte('#B85D43');
  const soffitMat = matte('#D4D2CA');
  const windowFrameMat = matte('#F6F5F0');
  const windowGlassMat = matte('#314152');
  const doorMat = matte('#7E877E');
  const stoneStepMat = matte('#9E9D96');
  const railDarkMat = matte('#292C30');

  const W = 12.6;
  const D = 12.6;
  const halfW = W / 2;
  const halfD = D / 2;
  const plinthH = 1.35;
  const gfTopY = 4.15;
  const eaveY = 6.2;
  const ridgeY = 9.4;
  const roofH = ridgeY - eaveY;
  const over = 0.55;

  // 1. Fundament-Schürze gegen Hangspalten
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 1.6, D + 0.1), plinthMat);
  skirt.position.y = -0.8;
  g.add(skirt);

  // 2. Blaugrauer Sockel (y: 0 .. 1.35)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, plinthH, D + 0.14), plinthMat);
  plinth.position.y = plinthH / 2;
  g.add(plinth);

  // Kleine weiße Kellerfenster an NW (-X) & SW (+Z)
  [-3.8, -2.5].forEach((kz) => {
    const cw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.72), windowFrameMat);
    cw.position.set(-halfW - 0.08, 0.65, kz);
    cw.userData.noEdges = true;
    g.add(cw);
    const cg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.58), windowGlassMat);
    cg.position.set(-halfW - 0.08, 0.65, kz);
    cg.userData.noEdges = true;
    g.add(cg);
  });

  // 3. Erdgeschoss (y: 1.35 .. 4.15) – beige Holzschindel-Optik
  const gfH = gfTopY - plinthH;
  const gfBody = new THREE.Mesh(new THREE.BoxGeometry(W, gfH, D), shingleMat);
  gfBody.position.y = plinthH + gfH / 2;
  g.add(gfBody);

  // 4. Obergeschoss-Flanken (y: 4.15 .. 6.2) – leicht vorkragende oliv-ockerfarbene Holzschalung
  const ogH = eaveY - gfTopY;
  const ogBody = new THREE.Mesh(new THREE.BoxGeometry(W + 0.22, ogH, D + 0.22), sidingMat);
  ogBody.position.y = gfTopY + ogH / 2;
  g.add(ogBody);

  // 5. Zwei Mittelrisalite (NW -X & SW +Z, Breite 4.4 m) in hellem Beige bis in den Giebel
  const risW = 4.4;
  const risProj = 0.55;
  // NW-Risalit (-X)
  const risNW = new THREE.Mesh(new THREE.BoxGeometry(risProj + 0.2, eaveY - plinthH, risW), shingleMat);
  risNW.position.set(-halfW - risProj / 2 + 0.08, plinthH + (eaveY - plinthH) / 2, 0);
  g.add(risNW);
  // SW-Risalit (+Z)
  const risSW = new THREE.Mesh(new THREE.BoxGeometry(risW, eaveY - plinthH, risProj + 0.2), shingleMat);
  risSW.position.set(0, plinthH + (eaveY - plinthH) / 2, halfD + risProj / 2 - 0.08);
  g.add(risSW);

  // Giebeldreiecke für Kreuzgiebel (alle 4 Seiten)
  const makeGableTri = (span, h, depth, rotY) => {
    const sh = new THREE.Shape();
    sh.moveTo(-span / 2, 0);
    sh.lineTo(0, h - 0.06);
    sh.lineTo(span / 2, 0);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
    geo.translate(0, 0, -depth / 2);
    if (rotY) geo.rotateY(rotY);
    geo.computeVertexNormals();
    return geo;
  };
  const gableZ = new THREE.Mesh(makeGableTri(W + 0.22, roofH, D + risProj * 2 - 0.2, 0), shingleMat);
  gableZ.position.set(0, eaveY, 0);
  g.add(gableZ);
  const gableX = new THREE.Mesh(makeGableTri(D + 0.22, roofH, W + risProj * 2 - 0.2, Math.PI / 2), shingleMat);
  gableX.position.set(0, eaveY, 0);
  g.add(gableX);

  // 6. Kreuz-Satteldach (Terrakotta #B85D43) mit schieferblauen Ortgangblenden & weiter Auskragung
  const addSaddleRoof = (span, len, rotY) => {
    const rg = new THREE.Group();
    rg.rotation.y = rotY;
    const rHalf = span / 2 + over;
    const rLen = len + over * 2;
    const slopeLen = Math.hypot(rHalf, roofH);
    const slopeAng = Math.atan2(roofH, rHalf);
    [-1, 1].forEach((side) => {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.14, 0.2, rLen), roofMat);
      slab.position.set(side * (rHalf / 2), eaveY + roofH / 2 - 0.04, 0);
      slab.rotation.z = -side * slopeAng;
      rg.add(slab);
      // Hellgraue Untersicht
      const sof = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.08, 0.06, rLen - 0.04), soffitMat);
      sof.position.set(side * (rHalf / 2), eaveY + roofH / 2 - 0.14, 0);
      sof.rotation.z = -side * slopeAng;
      sof.userData.noEdges = true;
      rg.add(sof);
      // Schieferblaue Ortgangblenden vorne & hinten
      [-rLen / 2 + 0.06, rLen / 2 - 0.06].forEach((fz) => {
        const barge = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.18, 0.26, 0.12), slateBlueMat);
        barge.position.set(side * (rHalf / 2), eaveY + roofH / 2 - 0.08, fz);
        barge.rotation.z = -side * slopeAng;
        barge.userData.noEdges = true;
        rg.add(barge);
      });
    });
    g.add(rg);
  };
  addSaddleRoof(W, D + risProj, 0);
  addSaddleRoof(D, W + risProj, Math.PI / 2);

  // 8-zackige Stern-Rosetten in den beiden Straßen-Giebeln (NW -X & SW +Z)
  const rosTex = createJugendhausRosetteTexture();
  const rosMat = new THREE.MeshStandardMaterial({
    map: rosTex,
    transparent: true,
    alphaTest: 0.05,
    roughness: 0.85,
    metalness: 0.05
  });
  const rosNW = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), rosMat);
  rosNW.position.set(-halfW - risProj + 0.02, eaveY + 1.85, 0);
  rosNW.rotation.y = -Math.PI / 2;
  rosNW.userData.noEdges = true;
  g.add(rosNW);
  const rosSW = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), rosMat);
  rosSW.position.set(0, eaveY + 1.85, halfD + risProj - 0.02);
  rosSW.userData.noEdges = true;
  g.add(rosSW);

  // 7. SO-Flachdach-Anbau (+X: X=+6.2..+10.2, Z=-0.5..+5.2, y=0..4.8) mit blauer Dachterrassen-Balustrade
  const exW = 4.0;
  const exD = 5.7;
  const exH = 4.8;
  const exX = halfW + exW / 2 - 0.1;
  const exZ = 2.35;
  const exSkirt = new THREE.Mesh(new THREE.BoxGeometry(exW, 1.6, exD), plinthMat);
  exSkirt.position.set(exX, -0.8, exZ);
  g.add(exSkirt);
  const exBody = new THREE.Mesh(new THREE.BoxGeometry(exW, exH, exD), shingleMat);
  exBody.position.set(exX, exH / 2, exZ);
  g.add(exBody);
  const exRoofCap = new THREE.Mesh(new THREE.BoxGeometry(exW + 0.24, 0.18, exD + 0.24), trimTaupeMat);
  exRoofCap.position.set(exX, exH + 0.06, exZ);
  g.add(exRoofCap);
  // Schieferblaue Holz-Balustrade rund um die Dachterrasse
  const railH = 0.95;
  const makeRail = (rx, rz, rw, rd) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, railH, rd), slateBlueMat);
    r.position.set(rx, exH + 0.15 + railH / 2, rz);
    r.userData.noEdges = true;
    g.add(r);
  };
  makeRail(exX + exW / 2 - 0.06, exZ, 0.12, exD);
  makeRail(exX, exZ + exD / 2 - 0.06, exW, 0.12);
  makeRail(exX, exZ - exD / 2 + 0.06, exW, 0.12);

  // 8. NW-Haupteingang (-X): doppelläufige Steintreppe, Doppeltür, Vordach & „JUGENDHAUS“-Schild
  const stairX = -halfW - risProj - 0.72;
  const stairBase = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.32, 3.0), stoneStepMat);
  stairBase.position.set(stairX, 0.66, 0);
  g.add(stairBase);
  // Flankierende Treppenläufe links & rechts
  [-1.95, 1.95].forEach((tz) => {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 1.1), stoneStepMat);
    step.position.set(stairX, 0.36, tz);
    g.add(step);
  });
  // Schwarzes Metallgeländer am Podest
  const pRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 3.05), railDarkMat);
  pRail.position.set(stairX - 0.72, 1.72, 0);
  pRail.userData.noEdges = true;
  g.add(pRail);

  // Graugrüne Doppeltür + „JUGENDHAUS“-Oberlichtschild + Vordach
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.35, 1.65), doorMat);
  door.position.set(-halfW - risProj - 0.02, 2.52, 0);
  door.userData.noEdges = true;
  g.add(door);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 1.25), windowGlassMat);
  doorGlass.position.set(-halfW - risProj - 0.03, 2.75, 0);
  doorGlass.userData.noEdges = true;
  g.add(doorGlass);
  const jhTex = createJugendhausSignTexture();
  const jhSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.62, 0.38),
    new THREE.MeshStandardMaterial({ map: jhTex, roughness: 0.7, metalness: 0.05 })
  );
  jhSign.position.set(-halfW - risProj - 0.08, 3.68, 0);
  jhSign.rotation.y = -Math.PI / 2;
  jhSign.userData.noEdges = true;
  g.add(jhSign);
  const doorCanopy = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 2.25), trimTaupeMat);
  doorCanopy.position.set(-halfW - risProj - 0.42, 3.96, 0);
  g.add(doorCanopy);

  // 9. Fenster mit schieferblauen Klappläden & taupefarbenen Zierrahmen
  function addJugendhausWindow(x, y, z, rotY, w = 1.15, h = 1.48, shutters = true) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    // Zierrahmen oben & unten
    const topT = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, 0.22, 0.07), trimTaupeMat);
    topT.position.set(0, h / 2 + 0.1, 0.02);
    topT.userData.noEdges = true;
    wg.add(topT);
    const botT = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.14, 0.08), trimTaupeMat);
    botT.position.set(0, -h / 2 - 0.07, 0.03);
    botT.userData.noEdges = true;
    wg.add(botT);
    // Weißer Rahmen & Glas
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.09), windowFrameMat);
    frame.position.z = 0.04;
    frame.userData.noEdges = true;
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, h - 0.14, 0.1), windowGlassMat);
    glass.position.z = 0.045;
    glass.userData.noEdges = true;
    wg.add(glass);
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.12, 0.03), windowFrameMat);
    vBar.position.z = 0.095;
    vBar.userData.noEdges = true;
    wg.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.06, 0.03), windowFrameMat);
    hBar.position.set(0, h * 0.2, 0.095);
    hBar.userData.noEdges = true;
    wg.add(hBar);
    if (shutters) {
      const sW = w * 0.44;
      [-w / 2 - sW / 2 - 0.03, w / 2 + sW / 2 + 0.03].forEach((sx) => {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(sW, h, 0.07), slateBlueMat);
        sh.position.set(sx, 0, 0.065);
        sh.userData.noEdges = true;
        wg.add(sh);
      });
    }
    g.add(wg);
  }

  // NW-Fassade (-X): Eingangsbereich + gepaarte EG-Fenster + OG-Fenster
  addJugendhausWindow(-halfW - 0.02, 2.75, -3.9, -Math.PI / 2, 1.85, 1.55, true);
  addJugendhausWindow(-halfW - 0.02, 2.75, 3.9, -Math.PI / 2, 1.85, 1.55, true);
  addJugendhausWindow(-halfW - 0.12, 5.2, -4.65, -Math.PI / 2, 0.85, 1.05, false);
  addJugendhausWindow(-halfW - 0.12, 5.2, -3.25, -Math.PI / 2, 0.85, 1.05, false);
  addJugendhausWindow(-halfW - risProj - 0.02, 5.55, 0, -Math.PI / 2, 1.25, 1.38, true);
  addJugendhausWindow(-halfW - 0.12, 5.2, 3.9, -Math.PI / 2, 1.55, 1.25, true);

  // SW-Fassade (+Z, L308)
  addJugendhausWindow(0, 2.75, halfD + risProj - 0.02, 0, 2.05, 1.55, true);
  addJugendhausWindow(-4.0, 2.75, halfD + 0.02, 0, 1.25, 1.55, true);
  addJugendhausWindow(4.0, 2.75, halfD + 0.02, 0, 1.25, 1.55, true);
  addJugendhausWindow(0, 5.55, halfD + risProj - 0.02, 0, 1.65, 1.38, false);
  addJugendhausWindow(-4.0, 5.2, halfD + 0.12, 0, 1.15, 1.18, true);
  addJugendhausWindow(4.0, 5.2, halfD + 0.12, 0, 1.15, 1.18, true);

  // NO- (-Z) & SO-Fassade (+X) für Rundum-Ansicht
  [-3.8, 0, 3.8].forEach((nx) => {
    addJugendhausWindow(nx, 2.75, -halfD - 0.02, Math.PI, 1.15, 1.45, true);
    addJugendhausWindow(nx, 5.2, -halfD - 0.12, Math.PI, 1.15, 1.18, true);
  });
  addJugendhausWindow(halfW + exW - 0.1, 2.55, exZ, Math.PI / 2, 1.55, 1.45, true);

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
 * Ikonisches ALDI-SÜD-Logo (dunkelblaues Schild mit hellblauem A-Balken & orange-gelbem Rahmen).
 */
function createAldiLogoTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#E87722';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#F5B800';
  ctx.fillRect(10, 10, 236, 236);
  ctx.fillStyle = '#0B2E6B';
  ctx.fillRect(22, 22, 212, 212);
  // Stilisierte blaue A-Streifen
  ctx.fillStyle = '#3DA5E8';
  ctx.beginPath();
  ctx.moveTo(106, 44);
  ctx.lineTo(150, 44);
  ctx.lineTo(192, 162);
  ctx.lineTo(162, 162);
  ctx.lineTo(128, 68);
  ctx.lineTo(94, 162);
  ctx.lineTo(64, 162);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(92, 118, 72, 16);
  ctx.font = '900 58px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ALDI', 128, 198);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Dunkelblaue Photovoltaik-Modulfelder mit feinem silbergrauem Zellraster.
 */
function createSolarArrayTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1F344D';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#9AA8B8';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Hellgraue vertikale Stehfalz-/Blechverkleidung für die Giebeldreiecke (ALDI SÜD).
 */
function createMetalGableTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#B7BDC2';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = '#9AA1A8';
    ctx.fillRect(x, 0, 2, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 3, 0, 3, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Gelbe DHL Packstation 163 mit rotem DHL-Kopfband & angedeuteten Paketfächern.
 */
function createDhlPackstationTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#F5C518';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#D40511';
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillStyle = '#F5C518';
  ctx.font = 'italic 900 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DHL PACKSTATION', 10, 19);
  ctx.strokeStyle = '#C79B0C';
  ctx.lineWidth = 2;
  for (let x = 16; x < 248; x += 28) {
    ctx.strokeRect(x, 34, 24, 84);
    for (let y = 50; y < 110; y += 20) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 24, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_626“ (Künkelinstraße 9 – ALDI SÜD & DHL Packstation):
 * - Referenzen: Street View Sept. 2023 (1 Blaichstr. & Seelhausweg) + 3D-Satellit + LoD2
 * - Maße: Hauptachse ~60 m entlang Z, Breite ~26 m (Nord/Mitte) & ~16 m (Südflügel), rotY = -21.8°
 * - Lokales +X = Ost-Parkplatz (3 Quergiebel mit ALDI-Logo, NO-Glaseingang, Einkaufswagen-Box & DHL Packstation)
 * - Lokales -X = Westseite zum Seelhausweg (weiße Wand mit anthrazit Lisenen, West-Giebelflügel & SW-Anlieferung)
 * - Terrakotta-Satteldächer mit großen dunkelblauen Photovoltaik-Modulfeldern & hellgrauen Blech-Giebeln
 */
function buildAldiSuedLod2626({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_626_AldiSued';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const whiteWallMat = matte('#F2F1EC');
  const plinthMat = matte('#8E9399');
  const darkTrimMat = matte('#2E333A');
  const roofMat = matte('#B85D43');
  const galvMat = matte('#A6AEB5');
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#2B3A48',
    roughness: 0.3,
    metalness: 0.2
  });
  const solarMat = new THREE.MeshStandardMaterial({
    map: createSolarArrayTexture(),
    roughness: 0.35,
    metalness: 0.25
  });
  const metalGableMat = new THREE.MeshStandardMaterial({
    map: createMetalGableTexture(),
    roughness: 0.65,
    metalness: 0.15
  });
  const aldiLogoMat = new THREE.MeshStandardMaterial({
    map: createAldiLogoTexture(),
    roughness: 0.55,
    metalness: 0.05
  });
  const dhlMat = new THREE.MeshStandardMaterial({
    map: createDhlPackstationTexture(),
    roughness: 0.55,
    metalness: 0.05
  });

  const eaveY = 4.8;
  const ridgeMainY = 9.0;
  const ridgeSouthY = 7.8;

  // 1. Hauptkörper Nord-/Mittelteil (X: -11..+13 => W=24, cx=1 | Z: -25..+14 => D=39, cz=-5.5)
  const mainW = 24.0;
  const mainD = 39.0;
  const mainCX = 1.0;
  const mainCZ = -5.5;
  const mainSkirt = new THREE.Mesh(new THREE.BoxGeometry(mainW, 1.8, mainD), plinthMat);
  mainSkirt.position.set(mainCX, -0.9, mainCZ);
  g.add(mainSkirt);
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(mainW, eaveY, mainD), whiteWallMat);
  mainBody.position.set(mainCX, eaveY / 2, mainCZ);
  g.add(mainBody);
  // Niedriger Sockelstreifen
  const mainPlinth = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.14, 0.45, mainD + 0.14), plinthMat);
  mainPlinth.position.set(mainCX, 0.225, mainCZ);
  g.add(mainPlinth);

  // 2. Südflügel (X: -11..+5 => W=16, cx=-3 | Z: +14..+33 => D=19, cz=23.5)
  const sW = 16.0;
  const sD = 19.0;
  const sCX = -3.0;
  const sCZ = 23.5;
  const sSkirt = new THREE.Mesh(new THREE.BoxGeometry(sW, 1.8, sD), plinthMat);
  sSkirt.position.set(sCX, -0.9, sCZ);
  g.add(sSkirt);
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(sW, eaveY, sD), whiteWallMat);
  sBody.position.set(sCX, eaveY / 2, sCZ);
  g.add(sBody);

  // 3. NO-Kundeneingang (+X, Z: -24..-9): bodentiefe Glasfront & anthrazit Stützpfeiler
  const glassFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.1, 14.5), glassMat);
  glassFront.position.set(13.02, 2.05, -16.5);
  glassFront.userData.noEdges = true;
  g.add(glassFront);
  [-23.2, -19.5, -16.0, -12.5, -9.2].forEach((pz) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, eaveY, 0.45), darkTrimMat);
    col.position.set(13.18, eaveY / 2, pz);
    col.userData.noEdges = true;
    g.add(col);
  });

  // Anthrazit-Lisenen an der Westfassade (-X, Seelhausweg)
  [-21, -13, -5, 11, 20, 29].forEach((wz) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.24, eaveY, 0.42), darkTrimMat);
    pil.position.set(-11.08, eaveY / 2, wz);
    pil.userData.noEdges = true;
    g.add(pil);
  });

  // 4. Hilfsfunktion für Satteldach mit Blech-Giebeln & optionalen Solarmodulen
  function addGabledRoof(cx, cz, spanX, lenZ, baseY, peakY, rotY = 0, addSolar = false) {
    const rg = new THREE.Group();
    rg.position.set(cx, baseY, cz);
    rg.rotation.y = rotY;
    const h = peakY - baseY;
    const halfSpan = spanX / 2 + 0.45;
    const rLen = lenZ + 0.6;
    const slopeLen = Math.hypot(halfSpan, h);
    const slopeAng = Math.atan2(h, halfSpan);

    // Giebeldreiecke in hellgrauer Stehfalz-Optik
    const sh = new THREE.Shape();
    sh.moveTo(-spanX / 2, 0);
    sh.lineTo(0, h - 0.08);
    sh.lineTo(spanX / 2, 0);
    sh.closePath();
    const gGeo = new THREE.ExtrudeGeometry(sh, { depth: lenZ - 0.06, bevelEnabled: false });
    gGeo.translate(0, 0, -(lenZ - 0.06) / 2);
    gGeo.computeVertexNormals();
    const gMesh = new THREE.Mesh(gGeo, metalGableMat);
    rg.add(gMesh);

    // Terrakotta-Dachschalen
    [-1, 1].forEach((side) => {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.14, 0.2, rLen), roofMat);
      slab.position.set(side * (halfSpan / 2), h / 2 - 0.04, 0);
      slab.rotation.z = -side * slopeAng;
      rg.add(slab);
      if (addSolar) {
        const pv = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 0.72, 0.08, lenZ * 0.82), solarMat);
        pv.position.set(side * (halfSpan * 0.48), h * 0.52 + 0.1, 0);
        pv.rotation.z = -side * slopeAng;
        pv.userData.noEdges = true;
        rg.add(pv);
      }
    });
    g.add(rg);
  }

  // Haupt-Satteldach Nord/Mitte (mit Solarmodulen!) + Südflügel (mit Solarmodulen!)
  addGabledRoof(mainCX, mainCZ, mainW, mainD, eaveY, ridgeMainY, 0, true);
  addGabledRoof(sCX, sCZ, sW, sD, eaveY, ridgeSouthY, 0, true);

  // 5. Drei markante ostseitige Quergiebel (+X) mit hellgrauer Blechverkleidung
  [
    { z: -16.0, span: 13.0, len: 8.2, peak: 7.9, logo: true },
    { z: -2.0, span: 14.5, len: 9.0, peak: 8.1, logo: true },
    { z: 11.0, span: 11.0, len: 7.2, peak: 7.5, logo: false }
  ].forEach((cg) => {
    addGabledRoof(10.8, cg.z, cg.span, cg.len, eaveY, cg.peak, Math.PI / 2, false);
    if (cg.logo) {
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), aldiLogoMat);
      logo.position.set(10.8 + cg.len / 2 + 0.06, eaveY + 1.45, cg.z);
      logo.rotation.y = Math.PI / 2;
      logo.userData.noEdges = true;
      g.add(logo);
    }
  });

  // 6. West-Giebelflügel (-X, Z=+4) + SW-Anlieferungs-Vordach (-X, Z=+18)
  const wWing = new THREE.Mesh(new THREE.BoxGeometry(6.5, eaveY, 13.0), whiteWallMat);
  wWing.position.set(-13.8, eaveY / 2, 4.0);
  g.add(wWing);
  addGabledRoof(-13.8, 4.0, 13.0, 6.5, eaveY, 7.6, Math.PI / 2, false);

  const loadCanopy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 9.5), darkTrimMat);
  loadCanopy.position.set(-12.9, 4.15, 18.5);
  g.add(loadCanopy);

  // 7. Freistehende Einkaufswagen-Box vor dem mittleren Ostgiebel (+X)
  const cartX = 18.2;
  const cartZ = -2.0;
  const cartBase = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.14, 9.6), plinthMat);
  cartBase.position.set(cartX, 0.07, cartZ);
  g.add(cartBase);
  const cartWall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.1, 9.0), new THREE.MeshStandardMaterial({
    color: '#B8C7D4',
    roughness: 0.35,
    metalness: 0.1,
    transparent: true,
    opacity: 0.52
  }));
  cartWall.position.set(cartX, 1.15, cartZ);
  cartWall.userData.noEdges = true;
  g.add(cartWall);
  const cartRoof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 9.8), galvMat);
  cartRoof.position.set(cartX, 2.35, cartZ);
  g.add(cartRoof);

  // 8. Gelbe DHL Packstation 163 außen an der Ostseite (+X, Z=+16.5)
  const dhlBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.25, 5.2),
    [dhlMat, matte('#F5C518'), matte('#F5C518'), matte('#F5C518'), matte('#F5C518'), matte('#F5C518')]
  );
  dhlBox.position.set(14.2, 1.125, 16.5);
  g.add(dhlBox);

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
 * Transparenter Fassaden-Schriftzug „LEUTKIRCH“ für den Bahnhof (Mittelrisalit).
 * Transparent + MeshStandardMaterial, damit im Schatten kein heller Kasten entsteht.
 */
function createBahnhofLeutkirchSignTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#3C4045';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 92px "Inter", "Helvetica Neue", Arial, sans-serif';
  // Gesperrte Großbuchstaben exakt wie am Vorbild
  const letters = 'LEUTKIRCH'.split('');
  const spacing = 104;
  const startX = c.width / 2 - ((letters.length - 1) * spacing) / 2;
  letters.forEach((ch, idx) => {
    ctx.fillText(ch, startX + idx * spacing, c.height / 2 + 4);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Klassisches weißes Zifferblatt für die Bahnhofsuhr am Mittelrisalit.
 */
function createBahnhofClockTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#F5F4EF';
  ctx.strokeStyle = '#3A3E44';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Stundenstriche
  ctx.strokeStyle = '#25282D';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const isMajor = i % 3 === 0;
    ctx.lineWidth = isMajor ? 10 : 5;
    const r0 = isMajor ? 78 : 88;
    const r1 = 102;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
    ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    ctx.stroke();
  }
  // Zeiger (ca. 10:10)
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1E2125';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(84, 96);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(182, 86);
  ctx.stroke();
  ctx.fillStyle = '#1E2125';
  ctx.beginPath();
  ctx.arc(128, 128, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_014“ (Bahnhof Leutkirch / Bürgerbahnhof):
 * - Referenzen: Google Street View (Sept. 2023, Bahnhofplatz) + LoD2 (39.6 × 16.5 m, First 13.8 m)
 * - Lokales +Z = Bahnhofplatz-Vorderseite (ESE), +X = Nordost / Betrachter-Rechts (Anbau), -Z = Gleisseite
 * - Fünfteiliger Bau: 2 zurückgesetzte Verbindungsflügel + Mittelrisalit + 2 Eckrisalite + 1-gesch. NO-Anbau
 * - Kühles Putzgrau im EG mit roten Ziegel-Rundbögen, warmes Ockergelb im OG, Terrakotta-Krüppelwalmdächer
 * - Bahnhofsuhr & „LEUTKIRCH“-Schriftzug am Mittelrisalit, dreiteilige Giebelfenster, Blitzableiter & Kamin
 */
function buildBahnhofLeutkirchLod2014({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_014_Bahnhof_Leutkirch';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plinthMat = matte('#747980');
  const gfGreyMat = matte('#9AA0A8');
  const ogOchreMat = matte('#D4B458');
  const trimMat = matte('#D9DCE0');
  const eavesTimberMat = matte('#C8CDD2');
  const roofMat = matte('#C35A39', { side: THREE.DoubleSide });
  const annexRoofMat = matte('#6F747A', { side: THREE.DoubleSide });
  const brickArchMat = matte('#B3573E');
  const winFrameMat = matte('#F2F2ED');
  const glassMat = matte('#2F3C49');
  const darkDoorMat = matte('#262B31');
  const canopyGlassMat = new THREE.MeshStandardMaterial({
    color: '#A7C3D4',
    roughness: 0.25,
    metalness: 0.12,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide
  });
  const metalMat = matte('#4F555C', { roughness: 0.55, metalness: 0.4 });
  const flowerBoxMat = matte('#6B5647');
  const foliageMat = matte('#4F7A42');
  const blossomMat = matte('#C84F6B');

  const gfH = 4.55;
  const sideEaveY = 8.9;
  const sideRidgeY = 13.15;
  const pavEaveY = 9.35;
  const pavHipY = 12.45;

  // Hilfsfunktion: Rundbogenfenster / -tür mit rotem Ziegelbogen & hellem Schlussstein
  function addRoundArch(x, yBase, zFace, faceDir, width, totalH, isOpenDoor = false) {
    const r = width * 0.5;
    const rectH = Math.max(0.6, totalH - r);
    const out = faceDir >= 0 ? 1 : -1;
    const zBase = zFace + out * 0.05;

    // Ziegel-Archivolte (Halbkreisring)
    const archGeo = new THREE.RingGeometry(r + 0.01, r + 0.34, 14, 1, 0, Math.PI);
    const archMesh = new THREE.Mesh(archGeo, brickArchMat);
    archMesh.position.set(x, yBase + rectH, zBase + out * 0.03);
    if (out < 0) archMesh.rotation.y = Math.PI;
    archMesh.userData.noEdges = true;
    g.add(archMesh);

    // Heller Schlussstein im Scheitel + Kämpfersteine links/rechts
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.14), trimMat);
    keystone.position.set(x, yBase + rectH + r + 0.17, zBase + out * 0.04);
    keystone.userData.noEdges = true;
    g.add(keystone);
    [-r - 0.17, r + 0.17].forEach((ox) => {
      const imp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.14), trimMat);
      imp.position.set(x + ox, yBase + rectH, zBase + out * 0.04);
      imp.userData.noEdges = true;
      g.add(imp);
    });

    // Weißer Rahmen (Rechteck + Halbkreis)
    const fillMat = isOpenDoor ? darkDoorMat : glassMat;
    const frameRect = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, rectH, 0.10), winFrameMat);
    frameRect.position.set(x, yBase + rectH / 2, zBase);
    frameRect.userData.noEdges = true;
    g.add(frameRect);

    const frameCap = new THREE.Mesh(new THREE.CircleGeometry(r + 0.05, 14, 0, Math.PI), winFrameMat);
    frameCap.position.set(x, yBase + rectH, zBase + out * 0.01);
    if (out < 0) frameCap.rotation.y = Math.PI;
    frameCap.userData.noEdges = true;
    g.add(frameCap);

    // Glas / dunkler Eingang
    const innerR = Math.max(0.2, r - 0.09);
    const paneRect = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, rectH - 0.1, 0.12), fillMat);
    paneRect.position.set(x, yBase + rectH / 2 + 0.03, zBase + out * 0.015);
    paneRect.userData.noEdges = true;
    g.add(paneRect);

    const paneCap = new THREE.Mesh(new THREE.CircleGeometry(innerR, 12, 0, Math.PI), fillMat);
    paneCap.position.set(x, yBase + rectH, zBase + out * 0.03);
    if (out < 0) paneCap.rotation.y = Math.PI;
    paneCap.userData.noEdges = true;
    g.add(paneCap);

    // Weiße Sprossen-Teilung
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, totalH - 0.16, 0.15), winFrameMat);
    mullionV.position.set(x, yBase + (totalH - 0.12) / 2, zBase + out * 0.025);
    mullionV.userData.noEdges = true;
    g.add(mullionV);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(width, 0.09, 0.15), winFrameMat);
    mullionH.position.set(x, yBase + rectH, zBase + out * 0.025);
    mullionH.userData.noEdges = true;
    g.add(mullionH);
    if (!isOpenDoor) {
      const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.34, 0.14, 0.22), trimMat);
      sill.position.set(x, yBase - 0.02, zBase + out * 0.05);
      sill.userData.noEdges = true;
      g.add(sill);
    }
  }

  // Hilfsfunktion: Rechteckiges OG-/Giebelfenster mit hellgrauer Fasche & weißen Sprossen
  function addRectWindow(x, yCenter, zFace, faceDir, w, h, hasCross = true, hasSill = true) {
    const out = faceDir >= 0 ? 1 : -1;
    const zBase = zFace + out * 0.04;
    const surround = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, h + 0.34, 0.09), trimMat);
    surround.position.set(x, yCenter, zBase);
    surround.userData.noEdges = true;
    g.add(surround);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.12), winFrameMat);
    frame.position.set(x, yCenter, zBase + out * 0.02);
    frame.userData.noEdges = true;
    g.add(frame);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, h - 0.12, 0.14), glassMat);
    glass.position.set(x, yCenter, zBase + out * 0.03);
    glass.userData.noEdges = true;
    g.add(glass);

    if (hasCross) {
      const mv = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.16), winFrameMat);
      mv.position.set(x, yCenter, zBase + out * 0.035);
      mv.userData.noEdges = true;
      g.add(mv);
      const mh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.16), winFrameMat);
      mh.position.set(x, yCenter + h * 0.14, zBase + out * 0.035);
      mh.userData.noEdges = true;
      g.add(mh);
    }

    if (hasSill) {
      const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.14, 0.24), trimMat);
      sill.position.set(x, yCenter - h / 2 - 0.14, zBase + out * 0.06);
      sill.userData.noEdges = true;
      g.add(sill);
    }
  }

  // Hilfsfunktion: Seitenfenster auf ±X
  function addSideWindow(xFace, sideDir, yCenter, zPos, w, h, arched = false) {
    const out = sideDir >= 0 ? 1 : -1;
    const xBase = xFace + out * 0.05;
    if (arched) {
      const r = w * 0.5;
      const rectH = Math.max(0.6, h - r);
      const arch = new THREE.Mesh(new THREE.RingGeometry(r + 0.01, r + 0.30, 12, 1, 0, Math.PI), brickArchMat);
      arch.position.set(xBase + out * 0.03, yCenter - h / 2 + rectH, zPos);
      arch.rotation.y = out > 0 ? Math.PI / 2 : -Math.PI / 2;
      arch.userData.noEdges = true;
      g.add(arch);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.12, rectH, w), glassMat);
      pane.position.set(xBase, yCenter - h / 2 + rectH / 2, zPos);
      pane.userData.noEdges = true;
      g.add(pane);
      const cap = new THREE.Mesh(new THREE.CircleGeometry(r, 12, 0, Math.PI), glassMat);
      cap.position.set(xBase + out * 0.02, yCenter - h / 2 + rectH, zPos);
      cap.rotation.y = out > 0 ? Math.PI / 2 : -Math.PI / 2;
      cap.userData.noEdges = true;
      g.add(cap);
    } else {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, h + 0.24, w + 0.24), trimMat);
      frame.position.set(xBase, yCenter, zPos);
      frame.userData.noEdges = true;
      g.add(frame);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.15, h - 0.08, w - 0.08), glassMat);
      glass.position.set(xBase + out * 0.02, yCenter, zPos);
      glass.userData.noEdges = true;
      g.add(glass);
    }
  }

  // Hilfsfunktion: Quergiebel-Risalit mit echtem Krüppelwalmdach (half-hipped / jerkinhead)
  function buildPavilion(cx, w, zBack, zFront, ridgeY) {
    const d = zFront - zBack;
    const cz = (zBack + zFront) / 2;
    const hw = w / 2;
    const ov = 0.72;

    // EG grau + Sockel + Fundament
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 1.6, d + 0.1), plinthMat);
    skirt.position.set(cx, -0.8, cz);
    g.add(skirt);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.58, d + 0.16), plinthMat);
    plinth.position.set(cx, 0.29, cz);
    plinth.userData.noEdges = true;
    g.add(plinth);

    const gf = new THREE.Mesh(new THREE.BoxGeometry(w, gfH, d), gfGreyMat);
    gf.position.set(cx, gfH / 2, cz);
    g.add(gf);

    // Gurtgesims auf y = gfH
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.28, d + 0.34), trimMat);
    band.position.set(cx, gfH, cz);
    band.userData.noEdges = true;
    g.add(band);

    // OG ockergelb
    const ogH = pavEaveY - gfH;
    const og = new THREE.Mesh(new THREE.BoxGeometry(w, ogH, d), ogOchreMat);
    og.position.set(cx, gfH + ogH / 2, cz);
    g.add(og);

    // Hellgraue Ecklisenen im EG & OG
    [-hw + 0.04, hw - 0.04].forEach((lx) => {
      [zBack + 0.04, zFront - 0.04].forEach((lz) => {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.28, pavEaveY, 0.28), trimMat);
        pil.position.set(cx + lx, pavEaveY / 2, lz);
        pil.userData.noEdges = true;
        g.add(pil);
      });
    });

    // Trauf-Fries unter dem Dach
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.28, d + 0.22), trimMat);
    frieze.position.set(cx, pavEaveY - 0.18, cz);
    frieze.userData.noEdges = true;
    g.add(frieze);

    // Trapezförmiger Quergiebel (ab y = pavEaveY bis pavHipY)
    const ratio = (pavHipY - pavEaveY) / (ridgeY - pavEaveY);
    const topHalfW = hw * (1 - ratio);
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-hw, 0);
    gableShape.lineTo(hw, 0);
    gableShape.lineTo(topHalfW, pavHipY - pavEaveY);
    gableShape.lineTo(-topHalfW, pavHipY - pavEaveY);
    gableShape.closePath();

    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: d, bevelEnabled: false });
    const gableMesh = new THREE.Mesh(gableGeo, ogOchreMat);
    gableMesh.position.set(cx, pavEaveY, zBack);
    g.add(gableMesh);

    // Krüppelwalmdach: zwei lange Dachflächen + zwei kurze abgewalmte Hauben vorne/hinten
    const roofRun = hw + ov;
    const roofRise = ridgeY - pavEaveY + (ov / hw) * (ridgeY - pavEaveY);
    const slopeLen = Math.hypot(roofRun, roofRise);
    const slopeAng = Math.atan2(ridgeY - pavEaveY, hw);
    const roofLenZ = d + ov * 2;
    const midY = (pavEaveY + ridgeY) / 2 - (ov / hw) * (ridgeY - pavEaveY) * 0.5;
    const midXOffset = (hw + ov) * 0.5;

    [-1, 1].forEach((side) => {
      const plane = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.22, roofLenZ - 1.9), roofMat);
      plane.position.set(cx + side * midXOffset, midY + 0.12, cz);
      plane.rotation.z = -side * slopeAng;
      g.add(plane);
    });

    // Krüppelwalm-Abschlüsse vorne (+Z) und hinten (-Z)
    const hipDepth = 1.95;
    const eaveOutY = pavEaveY - (ov / hw) * (ridgeY - pavEaveY);
    const rLeftX = cx - hw - ov;
    const rRightX = cx + hw + ov;
    [-1, 1].forEach((endDir) => {
      const zOuter = endDir > 0 ? zFront + ov : zBack - ov;
      const zHipRidge = endDir > 0 ? zFront + ov - hipDepth : zBack - ov + hipDepth;
      const verts = new Float32Array([
        cx - topHalfW - 0.55, pavHipY - 0.18, zOuter,
        cx + topHalfW + 0.55, pavHipY - 0.18, zOuter,
        cx, ridgeY + 0.08, zHipRidge,
        rLeftX, eaveOutY, zOuter,
        cx - topHalfW - 0.55, pavHipY - 0.18, zOuter,
        cx, ridgeY + 0.08, zHipRidge,
        cx + topHalfW + 0.55, pavHipY - 0.18, zOuter,
        rRightX, eaveOutY, zOuter,
        cx, ridgeY + 0.08, zHipRidge
      ]);
      const hipGeo = new THREE.BufferGeometry();
      hipGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      hipGeo.computeVertexNormals();
      const hipMesh = new THREE.Mesh(hipGeo, roofMat);
      g.add(hipMesh);

      // Helles Stirnbrett / Sparren-Gesims unter dem Krüppelwalm
      const collar = new THREE.Mesh(new THREE.BoxGeometry((topHalfW + 0.6) * 2, 0.24, 0.34), eavesTimberMat);
      collar.position.set(cx, pavHipY - 0.24, zOuter - endDir * 0.12);
      collar.userData.noEdges = true;
      g.add(collar);

      // Blitzableiter / Firstspitze am Walm-Ende
      const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 2.25, 6), metalMat);
      finial.position.set(cx, ridgeY + 1.05, zHipRidge);
      finial.userData.noEdges = true;
      g.add(finial);
    });

    // Helle Balkenköpfe / Konsolen an Vorder- und Rückgiebel
    [-hw + 0.25, -hw * 0.5, hw * 0.5, hw - 0.25].forEach((bx) => {
      const yB = pavEaveY + Math.abs(bx / hw < 0.01 ? 0 : (1 - Math.abs(bx) / hw)) * (pavHipY - pavEaveY) * 0.35;
      [-1, 1].forEach((endDir) => {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.45, 0.72), eavesTimberMat);
        bracket.position.set(cx + bx, Math.min(yB, pavEaveY - 0.05), (endDir > 0 ? zFront : zBack) + endDir * 0.35);
        bracket.userData.noEdges = true;
        g.add(bracket);
      });
    });

    // Dreiteilige Giebelfenster-Gruppe vorne (+Z) und hinten (-Z)
    [-1, 1].forEach((endDir) => {
      const zF = endDir > 0 ? zFront : zBack;
      addRectWindow(cx, 10.75, zF, endDir, 0.92, 1.55, true, true);
      addRectWindow(cx - 1.15, 10.62, zF, endDir, 0.72, 1.28, false, true);
      addRectWindow(cx + 1.15, 10.62, zF, endDir, 0.72, 1.28, false, true);
    });
  }

  // 1. Zurückgesetzter Haupt-Verbindungsbau (-11.0 .. +11.0, Z: -8.3 .. +4.15)
  const mainW = 22.0;
  const mainD = 12.45;
  const mainCZ = -2.075;
  const mainZFront = 4.15;
  const mainZBack = -8.3;

  const mainSkirt = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.1, 1.6, mainD + 0.1), plinthMat);
  mainSkirt.position.set(0, -0.8, mainCZ);
  g.add(mainSkirt);

  const mainPlinth = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.14, 0.56, mainD + 0.14), plinthMat);
  mainPlinth.position.set(0, 0.28, mainCZ);
  mainPlinth.userData.noEdges = true;
  g.add(mainPlinth);

  const mainGF = new THREE.Mesh(new THREE.BoxGeometry(mainW, gfH, mainD), gfGreyMat);
  mainGF.position.set(0, gfH / 2, mainCZ);
  g.add(mainGF);

  const mainBand = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.26, 0.26, mainD + 0.26), trimMat);
  mainBand.position.set(0, gfH, mainCZ);
  mainBand.userData.noEdges = true;
  g.add(mainBand);

  const mainOG = new THREE.Mesh(new THREE.BoxGeometry(mainW, sideEaveY - gfH, mainD), ogOchreMat);
  mainOG.position.set(0, gfH + (sideEaveY - gfH) / 2, mainCZ);
  g.add(mainOG);

  // Haupt-Satteldach entlang X (Terrakotta)
  const mainHalfD = mainD / 2;
  const mainOv = 0.72;
  const mainSlopeLen = Math.hypot(mainHalfD + mainOv, (sideRidgeY - sideEaveY) * ((mainHalfD + mainOv) / mainHalfD));
  const mainSlopeAng = Math.atan2(sideRidgeY - sideEaveY, mainHalfD);
  [-1, 1].forEach((dirZ) => {
    const mSlope = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.6, 0.24, mainSlopeLen), roofMat);
    mSlope.position.set(
      0,
      (sideEaveY + sideRidgeY) / 2 - ((mainOv / mainHalfD) * (sideRidgeY - sideEaveY)) * 0.45 + 0.12,
      mainCZ + dirZ * (mainHalfD + mainOv) * 0.5
    );
    mSlope.rotation.x = dirZ * mainSlopeAng;
    g.add(mSlope);
  });

  // 2. Drei markante Krüppelwalm-Risalite (Mittel-, Links-, Rechts-)
  buildPavilion(0, 8.1, -9.1, 7.05, 13.8);
  buildPavilion(-14.375, 6.75, -9.35, 5.2, 13.65);
  buildPavilion(14.375, 6.75, -9.35, 5.2, 13.65);

  // 3. 1-geschossiger Nordost-Anbau (+X rechts: 17.75 .. 21.85)
  const anW = 4.1;
  const anD = 13.15;
  const anCX = 19.8;
  const anCZ = -1.925;
  const anH = 4.25;
  const anSkirt = new THREE.Mesh(new THREE.BoxGeometry(anW + 0.08, 1.6, anD + 0.08), plinthMat);
  anSkirt.position.set(anCX, -0.8, anCZ);
  g.add(anSkirt);
  const anBody = new THREE.Mesh(new THREE.BoxGeometry(anW, anH, anD), gfGreyMat);
  anBody.position.set(anCX, anH / 2, anCZ);
  g.add(anBody);
  const anCornice = new THREE.Mesh(new THREE.BoxGeometry(anW + 0.3, 0.24, anD + 0.3), trimMat);
  anCornice.position.set(anCX, anH, anCZ);
  anCornice.userData.noEdges = true;
  g.add(anCornice);
  const anRoof = new THREE.Mesh(new THREE.BoxGeometry(anW + 0.5, 0.42, anD + 0.5), annexRoofMat);
  anRoof.position.set(anCX, anH + 0.26, anCZ);
  g.add(anRoof);
  // Rundbogenfenster am Anbau vorne & hinten
  addRoundArch(anCX, 0.85, anCZ + anD / 2, 1, 1.55, 2.55, false);
  addRoundArch(anCX, 0.85, anCZ - anD / 2, -1, 1.55, 2.55, false);

  // 4. Vorderseite (+Z = Bahnhofplatz): Ziegel-Rundbögen, Eingang, Uhr, LEUTKIRCH & Blumenkästen
  [-1.38, 1.38].forEach((bx) => {
    addRoundArch(bx, 1.12, 7.05, 1, 1.62, 2.48, false);
    const fBox = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.28, 0.36), flowerBoxMat);
    fBox.position.set(bx, 1.0, 7.26);
    fBox.userData.noEdges = true;
    g.add(fBox);
    const green = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.24, 0.32), foliageMat);
    green.position.set(bx, 1.24, 7.27);
    green.userData.noEdges = true;
    g.add(green);
    [-0.36, 0.02, 0.36].forEach((fx) => {
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), blossomMat);
      bloom.position.set(bx + fx, 1.32, 7.36);
      bloom.userData.noEdges = true;
      g.add(bloom);
    });
  });

  // Bahnhofsuhr mittig direkt über den Zwillingsbögen
  const clockTex = createBahnhofClockTexture();
  const clockMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.14, 20),
    [metalMat, matte('#FFFFFF', { map: clockTex }), matte('#FFFFFF')]
  );
  clockMesh.rotation.x = Math.PI / 2;
  clockMesh.position.set(0, 4.02, 7.12);
  clockMesh.userData.noEdges = true;
  g.add(clockMesh);

  // Schriftzug „LEUTKIRCH“ (transparenter Canvas -> kein Kasten im Schatten!)
  const signTex = createBahnhofLeutkirchSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    transparent: true,
    alphaTest: 0.05,
    roughness: 0.72,
    metalness: 0.18
  });
  const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.88), signMat);
  signPlane.position.set(0, 5.15, 7.09);
  signPlane.userData.noEdges = true;
  g.add(signPlane);

  // Linker Verbindungsflügel (+Z): 2 hohe verglaste Rundbogentüren
  addRoundArch(-9.1, 0.05, mainZFront, 1, 2.05, 3.62, false);
  addRoundArch(-5.9, 0.05, mainZFront, 1, 2.05, 3.62, false);
  // Rechter Verbindungsflügel (+Z): offener Haupteingang + hohes Rundbogenfenster
  addRoundArch(5.9, 0.05, mainZFront, 1, 2.05, 3.62, true);
  addRoundArch(9.1, 0.05, mainZFront, 1, 2.05, 3.62, false);

  // Linker Eckrisalit (+Z): 1 mittiges Rundbogenfenster
  addRoundArch(-14.375, 1.15, 5.2, 1, 1.72, 2.52, false);
  // Rechter Eckrisalit (+Z): 2 gekoppelte Rundbogenfenster
  addRoundArch(13.05, 1.15, 5.2, 1, 1.56, 2.48, false);
  addRoundArch(15.70, 1.15, 5.2, 1, 1.56, 2.48, false);

  // OG-Fenster Vorderseite (+Z): breite Doppelfenster an Risaliten, Einzelfenster an Zwischenflügeln
  addRectWindow(0, 7.05, 7.05, 1, 2.75, 2.38, true, true);
  addRectWindow(-14.375, 6.95, 5.2, 1, 2.42, 2.28, true, true);
  addRectWindow(14.375, 6.95, 5.2, 1, 2.42, 2.28, true, true);
  [-9.1, -5.9, 5.9, 9.1].forEach((wx) => {
    addRectWindow(wx, 6.82, mainZFront, 1, 1.38, 2.15, true, true);
  });

  // 5. Rückseite (-Z = Gleis-/Bahnsteigseite) + verglastes Bahnsteig-Vordach
  [-1.38, 1.38].forEach((bx) => addRoundArch(bx, 0.15, -9.1, -1, 1.65, 3.35, false));
  [-9.1, -5.9, 5.9, 9.1].forEach((wx) => {
    addRoundArch(wx, 0.15, mainZBack, -1, 1.85, 3.35, wx === -5.9);
    addRectWindow(wx, 6.82, mainZBack, -1, 1.38, 2.15, true, true);
  });
  addRoundArch(-14.375, 1.15, -9.35, -1, 1.72, 2.52, false);
  addRoundArch(13.05, 1.15, -9.35, -1, 1.56, 2.48, false);
  addRoundArch(15.70, 1.15, -9.35, -1, 1.56, 2.48, false);
  addRectWindow(0, 7.05, -9.1, -1, 2.75, 2.38, true, true);
  addRectWindow(-14.375, 6.95, -9.35, -1, 2.42, 2.28, true, true);
  addRectWindow(14.375, 6.95, -9.35, -1, 2.42, 2.28, true, true);

  // Gleisseitiges Bahnsteig-Vordach (Metall + Glas)
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.16, 3.1), canopyGlassMat);
  canopyRoof.position.set(0, 3.72, mainZBack - 1.55);
  canopyRoof.rotation.x = -0.06;
  canopyRoof.userData.noEdges = true;
  g.add(canopyRoof);
  [-10.2, -5.1, 0, 5.1, 10.2].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.68, 6), metalMat);
    post.position.set(px, 1.84, mainZBack - 2.65);
    post.userData.noEdges = true;
    g.add(post);
  });

  // 6. Stirnseiten (-X links, +X rechts oberhalb Anbau)
  [-4.9, 1.2].forEach((sz) => {
    addSideWindow(-17.75, -1, 2.2, sz, 1.5, 2.55, true);
    addSideWindow(-17.75, -1, 6.85, sz, 1.45, 2.15, false);
    addSideWindow(17.75, 1, 6.85, sz, 1.45, 2.15, false);
  });

  // 7. Dachdetails: 3 Dachflächenfenster, Backstein-Kamin & 1 Firstspitze auf dem linken Verbindungsdach
  const skylightMat = matte('#29333E', { roughness: 0.3, metalness: 0.25 });
  [
    [-8.6, 11.45, 1.35],
    [-5.4, 11.45, 1.35],
    [6.6, 11.45, 1.35]
  ].forEach(([sx, sy, sz]) => {
    const sk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 1.45), skylightMat);
    sk.position.set(sx, sy, sz);
    sk.rotation.x = mainSlopeAng;
    sk.userData.noEdges = true;
    g.add(sk);
  });
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.4, 0.92), brickArchMat);
  chimney.position.set(9.2, 12.1, 0.85);
  chimney.userData.noEdges = true;
  g.add(chimney);
  const ridgeFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 2.6, 6), metalMat);
  ridgeFinial.position.set(-7.5, sideRidgeY + 1.35, mainCZ);
  ridgeFinial.userData.noEdges = true;
  g.add(ridgeFinial);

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
 * Quadratisches blau-rot-goldenes Turmuhr-Zifferblatt für den Bockturm (West- & Südseite).
 */
function createBockturmClockTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Rot-brauner Außenrahmen
  ctx.fillStyle = '#9F3C2F';
  ctx.fillRect(0, 0, 256, 256);
  // Schieferblaues Innenfeld
  ctx.fillStyle = '#314D63';
  ctx.fillRect(16, 16, 224, 224);
  // Feiner goldener Innenrahmen
  ctx.strokeStyle = '#DFBF6B';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 216, 216);
  // Goldener Ziffernring
  ctx.strokeStyle = '#E5C76F';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.stroke();
  // 12 goldene Stundenstriche
  ctx.strokeStyle = '#F0D88A';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.lineWidth = i % 3 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62);
    ctx.lineTo(128 + Math.cos(a) * 78, 128 + Math.sin(a) * 78);
    ctx.stroke();
  }
  // Goldene Zeiger (ca. 10:12)
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#F5DE93';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(84, 96);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(182, 92);
  ctx.stroke();
  ctx.fillStyle = '#F5DE93';
  ctx.beginPath();
  ctx.arc(128, 128, 10, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „hero_bockturm“ (Bockturm, Gänsbühl 6, Leutkirch):
 * - Referenzen: Google Street View & place photos (März 2026 / Jan. 2025 / Okt. 2020)
 * - Lokales -X = Westseite (Gänsbühl-Platz: Eingang, Laterne, 3 Schlitze, Uhr, vorkragender Erker!)
 * - Lokales +Z = Südseite (Giebelwand: Uhr, Schlitze, Giebelluke)
 * - Lokales +X = Ostseite (abgesetzter Sockel, 4 gestapelte Schießscharten, ohne Uhr & ohne Erker)
 * - Lokales -Z = Nordseite (Giebelwand Richtung Stadtmauer/Museum im Bock)
 * - Steiles rotbraunes Satteldach (First N–S) mit grün-patiniertem Dachreiter, Spitzhelm & Wetterfahne
 */
function buildBockturmHero({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_hero_bockturm';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plasterMat = matte('#ECE6D7');
  const plinthMat = matte('#DDD6C6');
  const foundationMat = matte('#ABA599');
  const roofMat = matte('#B35139', { side: THREE.DoubleSide });
  const corbelMat = matte('#9E4A36');
  const copperMat = matte('#4D7468', { roughness: 0.58, metalness: 0.3 });
  const belfryDarkMat = matte('#252E2C');
  const woodDoorMat = matte('#5A4030');
  const darkSlitMat = matte('#2B3136');
  const stoneStepMat = matte('#B9B3A8');
  const metalMat = matte('#2D3136', { roughness: 0.55, metalness: 0.4 });
  const clockTex = createBockturmClockTexture();
  const clockMat = matte('#FFFFFF', { map: clockTex });

  const W = 5.1;
  const D = 5.2;
  const halfW = W / 2;
  const halfD = D / 2;
  const eaveY = 22.8;
  const ridgeY = 29.2;
  const roofH = ridgeY - eaveY;
  const ov = 0.32;

  // 1. Fundament-Schürze gegen Hangspalten
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.35, 1.8, D + 0.35), foundationMat);
  skirt.position.y = -0.9;
  g.add(skirt);

  // 2. Leicht abgesetzter Sockel auf der äußeren Ost-/Südseite (ca. 1 Geschoss hoch)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.34, 5.2, D + 0.14), plinthMat);
  plinth.position.set(0.14, 2.6, 0);
  g.add(plinth);
  const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(W + 0.42, 0.24, D + 0.2), plinthMat);
  plinthCap.position.set(0.14, 5.28, 0);
  plinthCap.userData.noEdges = true;
  g.add(plinthCap);

  // 3. Hoher, schlanker cremefarbener Haupt-Turmschaft (ohne vorkragendes Fachwerk-OG!)
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(W, eaveY, D), plasterMat);
  shaft.position.y = eaveY / 2;
  g.add(shaft);

  // 4. Hohe dreieckige Giebelwände auf Süd (+Z) und Nord (-Z) (First läuft N–S entlang Z!)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfW, 0);
  gableShape.lineTo(halfW, 0);
  gableShape.lineTo(0, roofH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D, bevelEnabled: false });
  const gableMesh = new THREE.Mesh(gableGeo, plasterMat);
  gableMesh.position.set(0, eaveY, -halfD);
  g.add(gableMesh);

  // 5. Steiles rotbraunes Terrakotta-Satteldach (West- & Ost-Dachfläche)
  const slopeRun = halfW + ov;
  const slopeRise = roofH * ((halfW + ov) / halfW);
  const slopeLen = Math.hypot(slopeRun, slopeRise);
  const slopeAng = Math.atan2(roofH, halfW);
  const midY = (eaveY + ridgeY) / 2 - (ov / halfW) * roofH * 0.45 + 0.10;
  [-1, 1].forEach((sideX) => {
    const plane = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.26, D + ov * 1.4), roofMat);
    plane.position.set(sideX * (halfW + ov) * 0.5, midY, 0);
    plane.rotation.z = -sideX * slopeAng;
    g.add(plane);
  });

  // Firstkappe
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, D + ov * 1.4), roofMat);
  ridgeCap.position.set(0, ridgeY + 0.12, 0);
  ridgeCap.userData.noEdges = true;
  g.add(ridgeCap);

  // 6. Grün-patinierter Dachreiter (Glockentürmchen) + Spitzhelm + Wetterfahne
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.96, 1.35, 8), copperMat);
  turretBase.position.y = ridgeY + 0.55;
  g.add(turretBase);
  const belfry = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 1.05, 8), belfryDarkMat);
  belfry.position.y = ridgeY + 1.55;
  belfry.userData.noEdges = true;
  g.add(belfry);
  // 4 schmale Eckpfeiler am offenen Glockenstuhl
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), copperMat);
    p.position.set(Math.cos(a) * 0.72, ridgeY + 1.55, Math.sin(a) * 0.72);
    p.userData.noEdges = true;
    g.add(p);
  }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.06, 3.3, 8), copperMat);
  spire.position.y = ridgeY + 2.0 + 1.65;
  g.add(spire);
  // Schlanke Metall-Stange + Knauf + Wetterfahne
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 2.05, 6), metalMat);
  rod.position.y = ridgeY + 5.95;
  rod.userData.noEdges = true;
  g.add(rod);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), matte('#C9A44A'));
  knob.position.y = ridgeY + 5.35;
  knob.userData.noEdges = true;
  g.add(knob);
  const vane = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.05), metalMat);
  vane.position.set(0.38, ridgeY + 6.72, 0);
  vane.userData.noEdges = true;
  g.add(vane);

  // 7. Markanter weißer Eckerker / Auslucht-Turm an der oberen WEST-Traufe (-X)
  const erkerX = -halfW - 0.36;
  const erkerY = eaveY - 0.15;
  const erkerCorbel = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.15, 8), corbelMat);
  erkerCorbel.rotation.x = Math.PI;
  erkerCorbel.position.set(erkerX, erkerY - 1.45, 0);
  g.add(erkerCorbel);
  const erkerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 1.95, 8), plasterMat);
  erkerBody.position.set(erkerX, erkerY + 0.05, 0);
  g.add(erkerBody);
  const erkerCap = new THREE.Mesh(new THREE.ConeGeometry(1.02, 1.15, 8), roofMat);
  erkerCap.position.set(erkerX, erkerY + 1.55, 0);
  g.add(erkerCap);
  const erkerWin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.42), darkSlitMat);
  erkerWin.position.set(erkerX - 0.74, erkerY + 0.12, 0);
  erkerWin.userData.noEdges = true;
  g.add(erkerWin);
  [-0.52, 0.52].forEach((oz) => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.62, 0.16), darkSlitMat);
    sw.position.set(erkerX - 0.42, erkerY + 0.12, oz);
    sw.userData.noEdges = true;
    g.add(sw);
  });

  // Hilfsfunktion: Schmale Schießscharte / Turmfenster
  function addSlit(x, y, z, w, h, dAxis) {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(dAxis === 'x' ? 0.12 : w + 0.16, h + 0.16, dAxis === 'z' ? 0.12 : w + 0.16),
      plinthMat
    );
    frame.position.set(x, y, z);
    frame.userData.noEdges = true;
    g.add(frame);
    const hole = new THREE.Mesh(
      new THREE.BoxGeometry(dAxis === 'x' ? 0.16 : w, h, dAxis === 'z' ? 0.16 : w),
      darkSlitMat
    );
    hole.position.set(x, y, z);
    hole.userData.noEdges = true;
    g.add(hole);
  }

  // 8. WEST-FASSADE (-X, Gänsbühl-Platz): Tür, Stufen, Laterne, Schlitze & große Quadratuhr
  // Zwei Steinstufen + Holztür leicht nach links versetzt (-Z)
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 1.55), stoneStepMat);
  step1.position.set(-halfW - 0.35, 0.11, -0.78);
  step1.userData.noEdges = true;
  g.add(step1);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 1.42), stoneStepMat);
  step2.position.set(-halfW - 0.22, 0.22, -0.78);
  step2.userData.noEdges = true;
  g.add(step2);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.25, 1.12), woodDoorMat);
  door.position.set(-halfW - 0.04, 1.52, -0.78);
  door.userData.noEdges = true;
  g.add(door);
  // Schmiedeeiserne Wandlaterne über der Tür
  const lanternArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), metalMat);
  lanternArm.position.set(-halfW - 0.28, 3.65, -0.78);
  lanternArm.userData.noEdges = true;
  g.add(lanternArm);
  const lanternBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.32), matte('#E8E1C8'));
  lanternBox.position.set(-halfW - 0.48, 3.42, -0.78);
  lanternBox.userData.noEdges = true;
  g.add(lanternBox);
  // Kleines vergittertes Fenster rechts neben der Tür + mittleres Quadratfenster
  addSlit(-halfW - 0.02, 1.85, 1.25, 0.62, 0.62, 'x');
  addSlit(-halfW - 0.02, 7.2, 0.0, 0.56, 0.56, 'x');
  // 3 gestapelte vertikale Schießscharten
  [10.2, 13.0, 15.6].forEach((sy) => addSlit(-halfW - 0.02, sy, 0.0, 0.38, 0.96, 'x'));
  // Große quadratische blau-rot-goldene Turmuhr direkt unter dem Erker
  const clockWest = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), clockMat);
  clockWest.rotation.y = -Math.PI / 2;
  clockWest.position.set(-halfW - 0.06, 18.85, 0.0);
  clockWest.userData.noEdges = true;
  g.add(clockWest);

  // 9. SÜD-FASSADE (+Z, Giebelwand): Uhr, Schlitze & Giebelluke
  addSlit(0, 11.4, halfD + 0.02, 0.42, 1.12, 'z');
  const clockSouth = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.05), clockMat);
  clockSouth.position.set(0, 18.8, halfD + 0.06);
  clockSouth.userData.noEdges = true;
  g.add(clockSouth);
  addSlit(0, 22.8, halfD + 0.02, 0.38, 0.96, 'z');
  addSlit(0, 25.4, halfD + 0.02, 0.72, 1.05, 'z');

  // 10. OST-FASSADE (+X, Oberer Graben): Sockelfenster + 4 Schießscharten (ohne Uhr / ohne Erker)
  addSlit(halfW + 0.31, 2.7, 0.2, 0.78, 0.68, 'x');
  [8.4, 12.6, 16.4, 20.1].forEach((sy) => addSlit(halfW + 0.02, sy, 0.0, 0.40, 1.02, 'x'));

  // 11. NORD-FASSADE (-Z, Stadtmauer-Seite): Schießscharte & Giebelluke
  addSlit(0, 16.2, -halfD - 0.02, 0.38, 0.98, 'z');
  addSlit(0, 24.8, -halfD - 0.02, 0.68, 0.98, 'z');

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
 * Schaufenster-Textur für „Harr Kaffee- & Teehaus“ (Untere Grabenstraße 28):
 * Dunkles Glas mit warmem Laden-Display und dem bordeauxroten Mittelband inkl. Oval-Emblem.
 */
function createHarrShopfrontTexture(bays = 2) {
  const c = document.createElement('canvas');
  c.width = bays === 1 ? 512 : 1024;
  c.height = 384;
  const ctx = c.getContext('2d');

  // Dunkles, leicht reflektierendes Schaufensterglas
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#3C4A58');
  grad.addColorStop(0.55, '#2A343E');
  grad.addColorStop(1, '#232B33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Dezente warme Waren- & Flaschen-Silhouetten im unteren Schaufensterbereich
  ctx.fillStyle = 'rgba(214, 188, 146, 0.22)';
  ctx.fillRect(0, c.height * 0.72, c.width, c.height * 0.28);
  const items = bays === 1 ? 7 : 15;
  for (let i = 0; i < items; i++) {
    const ix = 28 + (i * (c.width - 56)) / Math.max(1, items - 1);
    const ih = 32 + (i % 3) * 16;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 86, 52, 0.55)' : 'rgba(225, 214, 194, 0.42)';
    ctx.fillRect(ix - 8, c.height - 26 - ih, 16, ih);
  }

  // Bordeauxrotes horizontales Dekorband quer über das Glas
  const bandY = 102;
  const bandH = 44;
  ctx.fillStyle = '#7D292B';
  ctx.fillRect(0, bandY, c.width, bandH);
  ctx.fillStyle = '#D9BE89';
  ctx.fillRect(0, bandY, c.width, 3);
  ctx.fillRect(0, bandY + bandH - 3, c.width, 3);

  // Oval-Emblem + „Harr“ & „Kaffee- & Teehaus“ je Scheibe
  const paneW = c.width / bays;
  for (let b = 0; b < bays; b++) {
    const cx = paneW * (b + 0.5);
    const cy = bandY + bandH / 2;
    ctx.fillStyle = '#6E2224';
    ctx.strokeStyle = '#DFC48E';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Kleines helles Café-Emblem-Detail im Oval
    ctx.fillStyle = '#E8D5A8';
    ctx.beginPath();
    ctx.arc(cx - 16, cy - 4, 8, 0, Math.PI * 2);
    ctx.arc(cx + 16, cy - 4, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 22, cy + 6, 44, 6);

    ctx.fillStyle = '#F0DEC0';
    ctx.font = 'italic 600 28px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('Harr', cx - 74, cy + 1);

    ctx.textAlign = 'left';
    ctx.font = 'italic 500 22px Georgia, serif';
    ctx.fillText('Kaffee- & Teehaus', cx + 72, cy + 1);

    // Silberner Pfosten zwischen Scheiben
    if (b > 0) {
      ctx.fillStyle = '#C8CCD0';
      ctx.fillRect(b * paneW - 6, 0, 12, c.height);
    }
  }

  // Feiner silberner Fensterrahmen außen
  ctx.strokeStyle = '#CFD3D7';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_284“ (Untere Grabenstraße 28 – Kaffee- & Teehaus Harr):
 * - Referenzen: Google Street View (Sept. 2023 / Apr. 2022) + LoD2 (11.68 × 9.33 m, First 11.65 m)
 * - Lokales +Z = NW-Straßenfront (Untere Grabenstraße), +X = SW-Giebel (Balkon), -X = NO-Giebel (Garagenanbau)
 * - Vorgezogenes vollverglastes Laden-EG mit Eingangsnische, bordeauxrotem Harr-Band & umlaufendem Vordach
 * - Hellgrauer Putz im 1. OG, asymmetrische Rollladen-Fenster, steiles dunkelbraunes Satteldach mit
 *   4-fenstriger blaugrauer Blech-Schleppgaube & 2-teiligem Flachdach-Garagenanbau an der NO-Seite
 */
function buildUntereGrabenstr28Lod2284({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_284_Untere_Grabenstr_28';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plasterMat = matte('#DDDAD2');
  const plinthMat = matte('#5B616A');
  const sillMat = matte('#D4D6D8');
  const canopyMat = matte('#E8E4DA');
  const canopyEdgeMat = matte('#4F565F');
  const roofMat = matte('#4C403A', { side: THREE.DoubleSide });
  const dormerMetalMat = matte('#7E97AE');
  const dormerRoofMat = matte('#58626C');
  const winFrameMat = matte('#F2F2EE');
  const glassMat = matte('#2E3A46');
  const shutterMat = matte('#CFD4D9');
  const darkGarageMat = matte('#272C32');
  const whiteGarageMat = matte('#E0DDD6');
  const zincMat = matte('#9AA0A6', { roughness: 0.55, metalness: 0.35 });
  const shopTex2 = createHarrShopfrontTexture(2);
  const shopTex1 = createHarrShopfrontTexture(1);
  const shopMat2 = new THREE.MeshStandardMaterial({ map: shopTex2, roughness: 0.36, metalness: 0.12 });
  const shopMat1 = new THREE.MeshStandardMaterial({ map: shopTex1, roughness: 0.36, metalness: 0.12 });

  const W = 11.7;
  const D = 9.35;
  const halfW = W / 2;
  const halfD = D / 2;
  const gfH = 3.25;
  const eaveY = 6.75;
  const ridgeY = 11.65;
  const roofH = ridgeY - eaveY;
  const ov = 0.42;

  // Hilfsfunktion: Fenster mit weißem Rahmen, Glas & optionalem Rollladen
  function addWindow(x, y, z, w, h, rotY = 0, { shutterFrac = 0, panes = 2 } = {}) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.10), winFrameMat);
    frame.userData.noEdges = true;
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.10, h - 0.10, 0.12), glassMat);
    glass.userData.noEdges = true;
    wg.add(glass);
    if (panes > 1) {
      for (let p = 1; p < panes; p++) {
        const mx = -w / 2 + (w * p) / panes;
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.14), winFrameMat);
        mul.position.x = mx;
        mul.userData.noEdges = true;
        wg.add(mul);
      }
    }
    if (shutterFrac > 0) {
      const shH = (h - 0.08) * shutterFrac;
      const sh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, shH, 0.15), shutterMat);
      sh.position.y = (h - 0.08) / 2 - shH / 2;
      sh.userData.noEdges = true;
      wg.add(sh);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.10, 0.20), sillMat);
    sill.position.set(0, -h / 2 - 0.06, 0.04);
    sill.userData.noEdges = true;
    wg.add(sill);
    g.add(wg);
  }

  // 1. Fundament-Schürze gegen Hangspalten
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 1.6, D + 1.2), plinthMat);
  skirt.position.set(0, -0.8, 0.35);
  g.add(skirt);

  // 2. Hauptkörper (EG + 1. OG)
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(W, eaveY, D), plasterMat);
  mainBody.position.set(0, eaveY / 2, 0);
  g.add(mainBody);

  // 3. Vorgezogener Laden-Vorbau an der NW-Straßenfront (+Z, um +0.62 m vorgezogen)
  const shopFrontZ = halfD + 0.62;
  const shopDepth = 1.4;
  const plinthBox = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, 0.68, D + 0.72), plinthMat);
  plinthBox.position.set(0, 0.34, 0.30);
  g.add(plinthBox);
  const plinthSill = new THREE.Mesh(new THREE.BoxGeometry(W + 0.26, 0.10, D + 0.82), sillMat);
  plinthSill.position.set(0, 0.71, 0.30);
  plinthSill.userData.noEdges = true;
  g.add(plinthSill);

  // Rückwand der Ladenzone + Eingangsnische links der Mitte (x = -1.75)
  const shopCore = new THREE.Mesh(new THREE.BoxGeometry(W, gfH - 0.68, shopDepth), glassMat);
  shopCore.position.set(0, 0.68 + (gfH - 0.68) / 2, shopFrontZ - shopDepth / 2 - 0.04);
  shopCore.userData.noEdges = true;
  g.add(shopCore);

  // Linkes (NO) Schaufenster (1 Feld, x = -5.85 .. -2.55)
  const leftShop = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 2.38), shopMat1);
  leftShop.position.set(-4.22, 1.94, shopFrontZ + 0.02);
  leftShop.userData.noEdges = true;
  g.add(leftShop);

  // Zurückgesetzte Eingangsnische (x = -2.55 .. -0.95) mit dunklem Boden & Glastür
  const recessBack = new THREE.Mesh(new THREE.BoxGeometry(1.58, 2.85, 0.18), winFrameMat);
  recessBack.position.set(-1.75, 1.48, halfD - 0.18);
  recessBack.userData.noEdges = true;
  g.add(recessBack);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.48, 0.20), glassMat);
  doorGlass.position.set(-1.75, 1.42, halfD - 0.16);
  doorGlass.userData.noEdges = true;
  g.add(doorGlass);
  const doormat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.72), darkGarageMat);
  doormat.position.set(-1.75, 0.04, halfD + 0.22);
  doormat.userData.noEdges = true;
  g.add(doormat);

  // Rechtes (SW) breites 2-Feld-Schaufenster (x = -0.95 .. +5.85)
  const rightShop = new THREE.Mesh(new THREE.PlaneGeometry(6.75, 2.38), shopMat2);
  rightShop.position.set(2.45, 1.94, shopFrontZ + 0.02);
  rightShop.userData.noEdges = true;
  g.add(rightShop);

  // Schaufenster-Umlauf um beide vorderen Ecken (NO -X und SW +X)
  [-1, 1].forEach((sideX) => {
    const cornerShop = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 2.38), shopMat1);
    cornerShop.position.set(sideX * (halfW + 0.06), 1.94, shopFrontZ - 1.32);
    cornerShop.rotation.y = sideX * (Math.PI / 2);
    cornerShop.userData.noEdges = true;
    g.add(cornerShop);
  });

  // 4. Durchgehendes auskragendes Flach-Vordach über der gesamten Ladenfront (+ SW-Balkonplatte)
  const canopyW = W + 1.15;
  const canopyD = 2.45;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(canopyW, 0.36, canopyD), canopyMat);
  canopy.position.set(0.08, gfH + 0.18, shopFrontZ - 0.32);
  g.add(canopy);
  const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(canopyW + 0.08, 0.12, canopyD + 0.08), canopyEdgeMat);
  canopyTrim.position.set(0.08, gfH + 0.38, shopFrontZ - 0.32);
  canopyTrim.userData.noEdges = true;
  g.add(canopyTrim);

  // SW-Seitenterrasse / Balkon-Geländer auf dem Vordach (+X)
  const railH = 0.96;
  const railX = halfW + 0.52;
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 5.2), sillMat);
  railTop.position.set(railX, gfH + 0.38 + railH, 1.1);
  railTop.userData.noEdges = true;
  g.add(railTop);
  const railMid = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 5.2), sillMat);
  railMid.position.set(railX, gfH + 0.38 + railH * 0.5, 1.1);
  railMid.userData.noEdges = true;
  g.add(railMid);
  [-1.4, 0.2, 1.8, 3.6].forEach((rz) => {
    const rp = new THREE.Mesh(new THREE.BoxGeometry(0.06, railH, 0.06), sillMat);
    rp.position.set(railX, gfH + 0.38 + railH / 2, rz);
    rp.userData.noEdges = true;
    g.add(rp);
  });

  // 5. Giebeldreiecke (±X) & steiles dunkelbraunes Satteldach (First entlang X!)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfD, 0);
  gableShape.lineTo(halfD, 0);
  gableShape.lineTo(0, roofH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: W, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  const gableMesh = new THREE.Mesh(gableGeo, plasterMat);
  gableMesh.position.set(-halfW, eaveY, 0);
  g.add(gableMesh);

  const slopeRun = halfD + ov;
  const slopeRise = roofH * ((halfD + ov) / halfD);
  const slopeLen = Math.hypot(slopeRun, slopeRise);
  const slopeAng = Math.atan2(roofH, halfD);
  const roofMidY = (eaveY + ridgeY) / 2 - (ov / halfD) * roofH * 0.46 + 0.12;
  [-1, 1].forEach((sideZ) => {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(W + ov * 1.5, 0.24, slopeLen), roofMat);
    slope.position.set(0, roofMidY, sideZ * (halfD + ov) * 0.5);
    slope.rotation.x = sideZ * slopeAng;
    g.add(slope);
  });

  // 6. Blaugraue 4-Fenster-Blech-Schleppgaube an der NW-Straßenseite (+Z)
  const dormW = 4.65;
  const dormH = 1.65;
  const dormD = 2.6;
  const dormX = -0.35;
  const dormY = eaveY + 1.38;
  const dormZ = 2.55;
  const dormerBody = new THREE.Mesh(new THREE.BoxGeometry(dormW, dormH, dormD), dormerMetalMat);
  dormerBody.position.set(dormX, dormY, dormZ);
  g.add(dormerBody);
  const dormerRoof = new THREE.Mesh(new THREE.BoxGeometry(dormW + 0.34, 0.16, dormD + 0.45), dormerRoofMat);
  dormerRoof.position.set(dormX, dormY + dormH / 2 + 0.12, dormZ - 0.1);
  dormerRoof.rotation.x = 0.16;
  g.add(dormerRoof);
  // 4 gleichmäßige weiße Gaubenfenster
  for (let i = 0; i < 4; i++) {
    const wx = dormX - dormW / 2 + 0.62 + i * 1.13;
    addWindow(wx, dormY - 0.04, dormZ + dormD / 2 + 0.03, 0.88, 1.18, 0, { panes: 1 });
  }

  // 7. 1.-OG-Fenster (NW-Front +Z, SW-Giebel +X, NO-Giebel -X, Rückseite -Z)
  // NW-Front: links (NO) kleineres Fenster, rechts (SW) sehr breites 2-teiliges Rollladenfenster
  addWindow(-3.85, 5.15, halfD + 0.02, 1.65, 1.32, 0, { shutterFrac: 0.45, panes: 1 });
  addWindow(1.55, 5.15, halfD + 0.02, 4.65, 1.48, 0, { shutterFrac: 0.92, panes: 2 });

  // SW-Giebel (+X): 1. OG 2 Fenster, DG breites 3-teiliges Bandfenster + kleine Spitzboden-Luke
  addWindow(halfW + 0.02, 5.1, 1.35, 2.35, 1.55, Math.PI / 2, { shutterFrac: 0.85, panes: 2 });
  addWindow(halfW + 0.02, 5.15, -2.35, 1.42, 1.25, Math.PI / 2, { panes: 2 });
  addWindow(halfW + 0.02, 8.05, 0.0, 3.65, 1.18, Math.PI / 2, { panes: 3 });
  addWindow(halfW + 0.02, 10.15, 0.0, 0.56, 0.88, Math.PI / 2, { panes: 1 });

  // NO-Giebel (-X): 1. OG 1 Fenster straßenseitig, DG 2 getrennte Hochformatfenster
  addWindow(-halfW - 0.02, 5.15, 1.45, 1.62, 1.35, -Math.PI / 2, { panes: 2 });
  addWindow(-halfW - 0.02, 8.15, 1.25, 0.92, 1.22, -Math.PI / 2, { panes: 1 });
  addWindow(-halfW - 0.02, 8.15, -1.25, 0.92, 1.22, -Math.PI / 2, { panes: 1 });

  // Rückseite (-Z): stimmige Wohnfenster in EG & 1. OG
  [-3.2, 0.0, 3.2].forEach((rx) => {
    addWindow(rx, 2.1, -halfD - 0.02, 1.45, 1.32, Math.PI, { panes: 2 });
    addWindow(rx, 5.15, -halfD - 0.02, 1.55, 1.35, Math.PI, { panes: 2 });
  });

  // 8. Angeschlossener 1-geschossiger 2-Tor-Flachdach-Garagenanbau an der NO-Seite (-X)
  // Teil A: Hauptgarage mit Seitentür-Nische & dunkelgrauem Sektionaltor
  const gar1W = 4.35;
  const gar1D = 6.2;
  const gar1H = 3.15;
  const gar1X = -halfW - gar1W / 2;
  const gar1Z = 0.25;
  const gar1Skirt = new THREE.Mesh(new THREE.BoxGeometry(gar1W + 0.1, 1.4, gar1D + 0.1), plinthMat);
  gar1Skirt.position.set(gar1X, -0.7, gar1Z);
  g.add(gar1Skirt);
  const gar1Body = new THREE.Mesh(new THREE.BoxGeometry(gar1W, gar1H, gar1D), plasterMat);
  gar1Body.position.set(gar1X, gar1H / 2, gar1Z);
  g.add(gar1Body);
  const gar1Trim = new THREE.Mesh(new THREE.BoxGeometry(gar1W + 0.24, 0.18, gar1D + 0.24), canopyEdgeMat);
  gar1Trim.position.set(gar1X, gar1H + 0.08, gar1Z);
  gar1Trim.userData.noEdges = true;
  g.add(gar1Trim);
  // Weiße Seitentür rechts (nah am Haupthaus) & schwarzes Sektionaltor
  const sideDoor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.15, 0.14), winFrameMat);
  sideDoor.position.set(-halfW - 0.58, 1.08, gar1Z + gar1D / 2 + 0.03);
  sideDoor.userData.noEdges = true;
  g.add(sideDoor);
  const garDoor1 = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.28, 0.14), darkGarageMat);
  garDoor1.position.set(-halfW - 2.75, 1.16, gar1Z + gar1D / 2 + 0.04);
  garDoor1.userData.noEdges = true;
  g.add(garDoor1);

  // Teil B: Leicht zurückgesetzte 2. Garage weiter NO mit weißem Schwingtor
  const gar2W = 3.25;
  const gar2D = 5.4;
  const gar2H = 2.78;
  const gar2X = -halfW - gar1W - gar2W / 2 + 0.05;
  const gar2Z = -0.55;
  const gar2Skirt = new THREE.Mesh(new THREE.BoxGeometry(gar2W + 0.1, 1.4, gar2D + 0.1), plinthMat);
  gar2Skirt.position.set(gar2X, -0.7, gar2Z);
  g.add(gar2Skirt);
  const gar2Body = new THREE.Mesh(new THREE.BoxGeometry(gar2W, gar2H, gar2D), plasterMat);
  gar2Body.position.set(gar2X, gar2H / 2, gar2Z);
  g.add(gar2Body);
  const gar2Trim = new THREE.Mesh(new THREE.BoxGeometry(gar2W + 0.2, 0.16, gar2D + 0.2), canopyEdgeMat);
  gar2Trim.position.set(gar2X, gar2H + 0.06, gar2Z);
  gar2Trim.userData.noEdges = true;
  g.add(gar2Trim);
  const garDoor2 = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.12, 0.14), whiteGarageMat);
  garDoor2.position.set(gar2X, 1.08, gar2Z + gar2D / 2 + 0.04);
  garDoor2.userData.noEdges = true;
  g.add(garDoor2);

  // Zink-Fallrohre an den vorderen Ecken
  [-halfW - 0.08, halfW + 0.08].forEach((dx) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, eaveY, 6), zincMat);
    pipe.position.set(dx, eaveY / 2, halfD + 0.04);
    pipe.userData.noEdges = true;
    g.add(pipe);
  });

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
 * Charakteristische graubraune Andreaskreuz-Holzbrüstung für den Ost-Erker,
 * den West-Vorbau und die Außentreppe des Kornhauses.
 */
function createKornhausErkerXPanelTexture(bays = 4) {
  const c = document.createElement('canvas');
  c.width = bays * 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#D6D0C4';
  ctx.fillRect(0, 0, c.width, c.height);

  const timber = '#63594D';
  ctx.strokeStyle = timber;
  ctx.fillStyle = timber;
  // Rahmen oben/unten
  ctx.fillRect(0, 0, c.width, 14);
  ctx.fillRect(0, c.height - 14, c.width, 14);

  const bw = c.width / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = i * bw;
    ctx.fillRect(x0, 0, 12, c.height);
    if (i === bays - 1) ctx.fillRect(c.width - 12, 0, 12, c.height);
    // Gebogenes Andreaskreuz
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(x0 + 12, 14);
    ctx.quadraticCurveTo(x0 + bw * 0.5, c.height * 0.5, x0 + bw - 12, c.height - 14);
    ctx.moveTo(x0 + bw - 12, 14);
    ctx.quadraticCurveTo(x0 + bw * 0.5, c.height * 0.5, x0 + 12, c.height - 14);
    ctx.stroke();
    // Horizontale Zierleiste in der Mitte
    ctx.fillRect(x0 + 10, c.height / 2 - 4, bw - 20, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Transparenter Fassaden-Schriftzug „STADTBIBLIOTHEK“ über dem mittleren Ost-Rundbogen.
 */
function createKornhausPlaqueTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#33363A';
  ctx.font = '700 44px "Inter", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('STADTBIBLIOTHEK', c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „hero_kornhaus“ (Kornhaus / Lilo-Gollowitsch-Stadtbibliothek):
 * - Referenzen: Google Street View & Place-Fotos (Ost-Giebel, West-Giebel, Nord- & Süd-Längsseite)
 * - Position X=109.6, Z=-174.8, rotYDeg=290°:
 *   local -Z = Ost-Hauptgiebel (Kornhausplatz / Marktstraße, 2-gesch. Fachwerk-Erker + STADTBIBLIOTHEK)
 *   local +Z = West-Rückgiebel (Bachstraße, 1-gesch. Vorbau auf Steinpfeilern + eingehauste Außentreppe)
 *   local -X = Nord-Längsseite (Kornhausstraße, 3 Bögen, 2×5 Fenster, Solarband & weißer Kamin)
 *   local +X = Süd-Längsseite (3 Bögen, 2×4 Fenster mit Blumenkästen)
 */
function buildKornhausHero({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_hero_kornhaus';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const wallMat = matte('#D8D3C6');
  const plinthMat = matte('#8E8B83');
  const roofMat = matte('#57443B', { side: THREE.DoubleSide });
  const friezeMat = matte('#ECE9E0');
  const surroundMat = matte('#F1EFE8');
  const frameBlueGreyMat = matte('#586977');
  const glassMat = matte('#2C3640');
  const timberMat = matte('#685F54');
  const shutterTaupeMat = matte('#8A7C6E');
  const stonePierMat = matte('#9E9A92');
  const metalRailMat = matte('#2B2F34', { roughness: 0.55, metalness: 0.4 });
  const solarMat = matte('#222B38', { roughness: 0.28, metalness: 0.35 });
  const flowerBoxMat = matte('#654F3E');
  const foliageMat = matte('#4B7A42');
  const bloomPurpleMat = matte('#5D4B9E');
  const bloomRedMat = matte('#C7586A');

  const xPanel4Tex = createKornhausErkerXPanelTexture(4);
  const xPanel4Mat = matte('#FFFFFF', { map: xPanel4Tex });
  const xPanel2Tex = createKornhausErkerXPanelTexture(2);
  const xPanel2Mat = matte('#FFFFFF', { map: xPanel2Tex });
  const plaqueTex = createKornhausPlaqueTexture();
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    transparent: true,
    alphaTest: 0.05,
    roughness: 0.72,
    metalness: 0.1
  });

  const W = 14.2;
  const D = 16.5;
  const halfW = W / 2;
  const halfD = D / 2;
  const eaveY = 9.6;
  const ridgeY = 17.6;
  const roofH = ridgeY - eaveY;
  const ov = 0.52;

  // Hilfsfunktion: Breiter EG-Rundbogen (Fenster oder verglaster Eingang)
  function addGroundArch(x, z, rotY, width = 2.75, totalH = 3.05, isDoor = false) {
    const r = width * 0.5;
    const rectH = Math.max(0.45, totalH - r);
    const ag = new THREE.Group();
    ag.position.set(x, 0, z);
    ag.rotation.y = rotY;

    const frameRect = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, rectH, 0.12), frameBlueGreyMat);
    frameRect.position.y = rectH / 2 + 0.05;
    frameRect.userData.noEdges = true;
    ag.add(frameRect);
    const frameCap = new THREE.Mesh(new THREE.CircleGeometry(r + 0.09, 14, 0, Math.PI), frameBlueGreyMat);
    frameCap.position.set(0, rectH + 0.05, 0.065);
    frameCap.userData.noEdges = true;
    ag.add(frameCap);

    const fillMat = isDoor ? matte('#3C454E') : glassMat;
    const paneRect = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, rectH - 0.06, 0.14), fillMat);
    paneRect.position.y = rectH / 2 + 0.07;
    paneRect.userData.noEdges = true;
    ag.add(paneRect);
    const paneCap = new THREE.Mesh(new THREE.CircleGeometry(r - 0.08, 12, 0, Math.PI), fillMat);
    paneCap.position.set(0, rectH + 0.05, 0.078);
    paneCap.userData.noEdges = true;
    ag.add(paneCap);

    // Sprossenkreuz
    const mv = new THREE.Mesh(new THREE.BoxGeometry(0.10, totalH - 0.12, 0.16), frameBlueGreyMat);
    mv.position.y = totalH / 2;
    mv.userData.noEdges = true;
    ag.add(mv);
    const mh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.10, 0.16), frameBlueGreyMat);
    mh.position.y = rectH + 0.05;
    mh.userData.noEdges = true;
    ag.add(mh);

    g.add(ag);
  }

  // Hilfsfunktion: Blaugraues Sprossenfenster in weißer Fasche (+ optional Klappladen / Blumenkasten)
  function addKornhausWin(x, y, z, rotY, w, h, { shutterSide = 0, flower = false, twoSideShutters = false } = {}) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    const sur = new THREE.Mesh(new THREE.BoxGeometry(w + 0.30, h + 0.30, 0.08), surroundMat);
    sur.userData.noEdges = true;
    wg.add(sur);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.11), frameBlueGreyMat);
    frame.userData.noEdges = true;
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, h - 0.14, 0.13), glassMat);
    glass.userData.noEdges = true;
    wg.add(glass);
    const mv = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.15), frameBlueGreyMat);
    mv.userData.noEdges = true;
    wg.add(mv);
    const mh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, 0.15), frameBlueGreyMat);
    mh.position.y = h * 0.12;
    mh.userData.noEdges = true;
    wg.add(mh);

    if (shutterSide !== 0) {
      const shW = Math.min(0.62, w * 0.72);
      const sh = new THREE.Mesh(new THREE.BoxGeometry(shW, h, 0.08), shutterTaupeMat);
      sh.position.set(shutterSide * (w / 2 + shW / 2 + 0.08), 0, 0.06);
      sh.userData.noEdges = true;
      wg.add(sh);
    }
    if (twoSideShutters) {
      [-1, 1].forEach((side) => {
        const shW = Math.min(0.55, w * 0.65);
        const sh = new THREE.Mesh(new THREE.BoxGeometry(shW, h, 0.08), shutterTaupeMat);
        sh.position.set(side * (w / 2 + shW / 2 + 0.08), 0, 0.06);
        sh.userData.noEdges = true;
        wg.add(sh);
      });
    }

    if (flower) {
      const fb = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.24, 0.34), flowerBoxMat);
      fb.position.set(0, -h / 2 - 0.12, 0.18);
      fb.userData.noEdges = true;
      wg.add(fb);
      const gr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.22, 0.30), foliageMat);
      gr.position.set(0, -h / 2 + 0.06, 0.18);
      gr.userData.noEdges = true;
      wg.add(gr);
      [-0.36, 0.02, 0.38].forEach((fx) => {
        const bl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), bloomRedMat);
        bl.position.set(fx, -h / 2 + 0.14, 0.28);
        bl.userData.noEdges = true;
        wg.add(bl);
      });
    }

    g.add(wg);
  }

  // 1. Fundament-Schürze & Sockel
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 1.6, D + 0.2), plinthMat);
  skirt.position.y = -0.8;
  g.add(skirt);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 0.56, D + 0.14), plinthMat);
  plinth.position.y = 0.28;
  plinth.userData.noEdges = true;
  g.add(plinth);

  // 2. Hauptkörper (3 Vollgeschosse)
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, eaveY, D), wallMat);
  body.position.y = eaveY / 2;
  g.add(body);

  // 3. Steile Giebeldreiecke (-Z Ost, +Z West) & dunkelbraunes Satteldach (First entlang Z!)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfW, 0);
  gableShape.lineTo(halfW, 0);
  gableShape.lineTo(0, roofH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D, bevelEnabled: false });
  const gableMesh = new THREE.Mesh(gableGeo, wallMat);
  gableMesh.position.set(0, eaveY, -halfD);
  g.add(gableMesh);

  const slopeRun = halfW + ov;
  const slopeRise = roofH * ((halfW + ov) / halfW);
  const slopeLen = Math.hypot(slopeRun, slopeRise);
  const slopeAng = Math.atan2(roofH, halfW);
  const roofMidY = (eaveY + ridgeY) / 2 - (ov / halfW) * roofH * 0.45 + 0.12;
  [-1, 1].forEach((sideX) => {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.28, D + ov * 1.4), roofMat);
    slope.position.set(sideX * (halfW + ov) * 0.5, roofMidY, 0);
    slope.rotation.z = -sideX * slopeAng;
    g.add(slope);

    // Weißes Trauf-Fries entlang der Längsseiten (-X Nord, +X Süd)
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, D + 0.1), friezeMat);
    fr.position.set(sideX * (halfW + 0.06), eaveY - 0.26, 0);
    fr.userData.noEdges = true;
    g.add(fr);
  });

  // Dunkles Solarpanel-Band auf oberer Nord-Dachfläche (-X) & hoher weißer Kamin nahe West-Ende
  const solarPanel = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.10, 8.6), solarMat);
  solarPanel.position.set(-2.35, ridgeY - 2.45, 0.6);
  solarPanel.rotation.z = slopeAng;
  solarPanel.userData.noEdges = true;
  g.add(solarPanel);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.9, 0.92), friezeMat);
  chimney.position.set(-1.35, ridgeY - 0.55, 5.15);
  g.add(chimney);

  // 4. OST-HAUPTGIEBEL (-Z, Kornhausplatz / Marktstraße): 3 Bögen, 2-gesch. Erker, STADTBIBLIOTHEK
  addGroundArch(-4.35, -halfD - 0.04, Math.PI, 2.65, 2.95, false);
  addGroundArch(0, -halfD - 0.04, Math.PI, 2.85, 3.05, true);
  addGroundArch(4.35, -halfD - 0.04, Math.PI, 2.65, 2.95, false);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.58), plaqueMat);
  plaque.position.set(0, 3.38, -halfD - 0.08);
  plaque.rotation.y = Math.PI;
  plaque.userData.noEdges = true;
  g.add(plaque);

  // 2-geschossiger vorkragender Fachwerk-Erker (1. & 2. OG) mit Andreaskreuz-Brüstungen
  const erkW = 4.65;
  const erkD = 1.65;
  const erkZ = -halfD - erkD / 2;
  // Holzkonsolen unter dem Erker
  [-1.95, 1.95].forEach((kx) => {
    const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, erkD * 0.85), timberMat);
    corbel.position.set(kx, 3.35, erkZ + 0.12);
    corbel.rotation.x = 0.25;
    corbel.userData.noEdges = true;
    g.add(corbel);
  });
  const erkBody = new THREE.Mesh(new THREE.BoxGeometry(erkW, 5.75, erkD), timberMat);
  erkBody.position.set(0, 3.68 + 5.75 / 2, erkZ);
  g.add(erkBody);
  // Zwei Brüstungsbänder mit Andreaskreuzen & 4-teilige Fensterreihen
  [4.18, 7.05].forEach((by) => {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(erkW - 0.08, 0.96), xPanel4Mat);
    band.position.set(0, by, -halfD - erkD - 0.03);
    band.rotation.y = Math.PI;
    band.userData.noEdges = true;
    g.add(band);
  });
  [5.48, 8.32].forEach((wy) => {
    for (let i = 0; i < 4; i++) {
      const wx = -erkW / 2 + 0.62 + i * 1.13;
      const wg = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.48), glassMat);
      wg.position.set(wx, wy, -halfD - erkD - 0.03);
      wg.rotation.y = Math.PI;
      wg.userData.noEdges = true;
      g.add(wg);
    }
  });
  // Schwarzes Metall-Balkongeländer & üppige lila Blumenkaskade auf dem Erker
  const bRail = new THREE.Mesh(new THREE.BoxGeometry(erkW + 0.08, 0.08, 0.08), metalRailMat);
  bRail.position.set(0, 10.38, -halfD - erkD + 0.04);
  bRail.userData.noEdges = true;
  g.add(bRail);
  [-erkW / 2 + 0.08, -erkW / 6, erkW / 6, erkW / 2 - 0.08].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.06), metalRailMat);
    post.position.set(px, 9.9, -halfD - erkD + 0.04);
    post.userData.noEdges = true;
    g.add(post);
  });
  for (let i = 0; i < 6; i++) {
    const bx = -erkW / 2 + 0.45 + i * 0.75;
    const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), i % 3 === 0 ? foliageMat : bloomPurpleMat);
    bloom.position.set(bx, 9.48, -halfD - erkD - 0.12);
    bloom.userData.noEdges = true;
    g.add(bloom);
  }
  // Flankierende Fenster im 1. & 2. OG mit Blumenkästen
  [-4.6, 4.6].forEach((fx) => {
    addKornhausWin(fx, 5.15, -halfD - 0.03, Math.PI, 1.38, 1.48, { flower: true });
    addKornhausWin(fx, 8.05, -halfD - 0.03, Math.PI, 1.38, 1.48, { flower: true });
  });
  // Ost-Giebel DG-Reihen: DG1 (2 Balkontüren + 1 Ladenfenster links), DG2 (2 Ladenfenster), DG3 (1 Spitze)
  [-1.0, 1.0].forEach((bx) => addKornhausWin(bx, 10.65, -halfD - 0.03, Math.PI, 0.95, 1.65));
  addKornhausWin(-4.15, 11.15, -halfD - 0.03, Math.PI, 0.85, 1.05, { shutterSide: 1 });
  addKornhausWin(-1.1, 13.4, -halfD - 0.03, Math.PI, 0.82, 0.98, { shutterSide: -1 });
  addKornhausWin(1.1, 13.4, -halfD - 0.03, Math.PI, 0.82, 0.98, { shutterSide: 1 });
  addKornhausWin(0, 15.6, -halfD - 0.03, Math.PI, 0.72, 0.82);

  // 5. WEST-RÜCKGIEBEL (+Z, Bachstraße): 1-gesch. Vorbau, Steinpfeiler, Außentreppe & WC-Tür
  addGroundArch(0, halfD + 0.04, 0, 2.55, 2.85, true);
  // Doppelte WC-Holztür links (Nord -X)
  const wcDoor = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.45, 0.14), timberMat);
  wcDoor.position.set(-4.3, 1.24, halfD + 0.04);
  wcDoor.userData.noEdges = true;
  g.add(wcDoor);
  // 2 Steinpfeiler unter dem West-Vorbau
  [-1.95, 1.95].forEach((px) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.55, 0.55), stonePierMat);
    pier.position.set(px, 1.775, halfD + 1.82);
    g.add(pier);
  });
  const wPorchW = 4.6;
  const wPorchD = 2.05;
  const wPorch = new THREE.Mesh(new THREE.BoxGeometry(wPorchW, 2.85, wPorchD), timberMat);
  wPorch.position.set(0, 3.55 + 2.85 / 2, halfD + wPorchD / 2);
  g.add(wPorch);
  const wPorchBand = new THREE.Mesh(new THREE.PlaneGeometry(wPorchW - 0.1, 0.96), xPanel4Mat);
  wPorchBand.position.set(0, 4.08, halfD + wPorchD + 0.03);
  wPorchBand.userData.noEdges = true;
  g.add(wPorchBand);
  for (let i = 0; i < 4; i++) {
    const wx = -wPorchW / 2 + 0.62 + i * 1.12;
    const wg = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.42), glassMat);
    wg.position.set(wx, 5.45, halfD + wPorchD + 0.03);
    wg.userData.noEdges = true;
    g.add(wg);
  }
  const wPorchRoof = new THREE.Mesh(new THREE.BoxGeometry(wPorchW + 0.4, 0.18, wPorchD + 0.5), roofMat);
  wPorchRoof.position.set(0, 6.52, halfD + wPorchD / 2 + 0.1);
  wPorchRoof.rotation.x = 0.18;
  g.add(wPorchRoof);

  // Eingehauste schräge Holz-Außentreppe an der Süd-Hälfte (+X) absteigend
  const stair = new THREE.Mesh(new THREE.BoxGeometry(4.65, 2.35, 1.55), timberMat);
  stair.position.set(3.95, 2.95, halfD + 0.78);
  stair.rotation.z = -0.56;
  g.add(stair);
  const stairBase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.55, 1.62), timberMat);
  stairBase.position.set(5.95, 1.28, halfD + 0.8);
  g.add(stairBase);
  const stairSideX = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.86), xPanel2Mat);
  stairSideX.position.set(3.95, 2.65, halfD + 1.58);
  stairSideX.rotation.z = -0.56;
  stairSideX.userData.noEdges = true;
  g.add(stairSideX);

  // West-Fassade Fenster (2 links im 1.&2. OG, DG1=4, DG2=2, DG3=1)
  addKornhausWin(-4.25, 5.15, halfD + 0.03, 0, 1.38, 1.48);
  addKornhausWin(-4.25, 8.05, halfD + 0.03, 0, 1.38, 1.48);
  addKornhausWin(4.15, 8.05, halfD + 0.03, 0, 1.25, 1.38);
  [-3.2, -1.1, 1.1, 3.2].forEach((wx, idx) => {
    addKornhausWin(wx, 11.15, halfD + 0.03, 0, 0.84, 1.02, {
      shutterSide: idx < 2 ? -1 : 1
    });
  });
  addKornhausWin(-1.15, 13.45, halfD + 0.03, 0, 0.82, 0.96, { shutterSide: -1 });
  addKornhausWin(1.15, 13.45, halfD + 0.03, 0, 0.82, 0.96, { shutterSide: 1 });
  addKornhausWin(0, 15.65, halfD + 0.03, 0, 0.72, 0.82);

  // 6. NORD-LÄNGSSEITE (-X, Kornhausstraße): 3 Rundbögen + 2×5 Fenster
  [-4.6, 0, 4.6].forEach((az, i) => addGroundArch(-halfW - 0.04, az, -Math.PI / 2, 2.75, 2.95, i === 2));
  [-5.8, -2.9, 0, 2.9, 5.8].forEach((wz) => {
    addKornhausWin(-halfW - 0.03, 5.05, wz, -Math.PI / 2, 1.35, 1.48);
    addKornhausWin(-halfW - 0.03, 7.95, wz, -Math.PI / 2, 1.35, 1.48);
  });

  // 7. SÜD-LÄNGSSEITE (+X): 3 Rundbögen + 2×4 Fenster mit Blumenkästen
  [-4.6, 0, 4.6].forEach((az) => addGroundArch(halfW + 0.04, az, Math.PI / 2, 2.75, 2.95, false));
  [-5.0, -1.65, 1.65, 5.0].forEach((wz) => {
    addKornhausWin(halfW + 0.03, 5.05, wz, Math.PI / 2, 1.35, 1.48, { flower: true });
    addKornhausWin(halfW + 0.03, 7.95, wz, Math.PI / 2, 1.35, 1.48, { flower: true });
  });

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
 * Schaufenster-Textur für „Kunstschule Sauterleute e. V.“ (Bachstraße 6):
 * Dunkles Glas mit bunten gerahmten Bildern/Staffeleien und schlanken hellbronze Sprossen.
 */
function createKunstschuleShopfrontTexture(bays = 4) {
  const c = document.createElement('canvas');
  c.width = bays * 256;
  c.height = 384;
  const ctx = c.getContext('2d');

  // Dunkles Schaufensterglas
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#36414C');
  grad.addColorStop(0.55, '#262E36');
  grad.addColorStop(1, '#1E252B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Heller Sockelstreifen unten im Schaufenster
  ctx.fillStyle = '#B8B4AC';
  ctx.fillRect(0, c.height - 38, c.width, 38);

  // Bunte gerahmte Bilder & Ausstellungs-Tafeln
  const palette = ['#D96C4A', '#4B8FB3', '#E3B94F', '#6DA35E', '#A8649C', '#E4E0D8'];
  const bw = c.width / bays;
  for (let b = 0; b < bays; b++) {
    const x0 = b * bw;
    // 2 kleine oder 1 größeres Kunstwerk pro Feld
    if (b % 2 === 0) {
      for (let r = 0; r < 2; r++) {
        for (let k = 0; k < 2; k++) {
          const px = x0 + 36 + k * 96;
          const py = 128 + r * 92;
          ctx.fillStyle = '#EFECE4';
          ctx.fillRect(px - 6, py - 6, 78, 76);
          ctx.fillStyle = palette[(b * 3 + r * 2 + k) % palette.length];
          ctx.fillRect(px, py, 66, 64);
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.beginPath();
          ctx.arc(px + 33, py + 32, 16, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      ctx.fillStyle = '#EFECE4';
      ctx.fillRect(x0 + 42, 118, bw - 84, 186);
      ctx.fillStyle = palette[(b + 2) % palette.length];
      ctx.fillRect(x0 + 50, 126, bw - 100, 170);
      ctx.fillStyle = palette[(b + 4) % palette.length];
      ctx.fillRect(x0 + 70, 158, bw - 140, 82);
    }

    // Dünner hellbronze/goldener Metallpfosten
    if (b > 0) {
      ctx.fillStyle = '#B6A47E';
      ctx.fillRect(x0 - 5, 0, 10, c.height);
    }
  }

  // Rahmen
  ctx.strokeStyle = '#B6A47E';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_119“ (Bachstraße 6 – Kunstschule Sauterleute e. V.):
 * - Referenzen: Google Street View (Apr. 2022) + LoD2 (15.88 × 13.61 m, Traufe 10.1 m, First 15.9 m)
 * - Position X=110.4, Z=-151.0, rotYDeg=290.5°:
 *   local +Z = WSW-Hauptfront (Bachstraße: Ladenfront, 5-achsig, mittiger 3-achsiger Quergiebel)
 *   local -X = NNW-Nordgiebel (Gasse zum Kornhaus: umlaufende Ladenfront + Eingang, Spitz-Rundbogenfenster)
 *   local +X = SSE-Südseite (an Bachstraße 4)
 *   local -Z = ENE-Rückseite / Innenhof
 */
function buildBachstrasse6Lod2119({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_119_Bachstrasse_6';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plasterMat = matte('#CFA49A');
  const trimMat = matte('#7E726A');
  const winFrameMat = matte('#F2F1EC');
  const glassMat = matte('#2D3843');
  const roofMat = matte('#864C3E', { side: THREE.DoubleSide });
  const canopyTopMat = matte('#383C42');
  const canopyFasciaMat = matte('#B6B4AE');
  const bannerMat = matte('#7D4973');
  const zincMat = matte('#9BA0A6', { roughness: 0.55, metalness: 0.35 });
  const plinthMat = matte('#B4B0A8');
  const shopTex4 = createKunstschuleShopfrontTexture(4);
  const shopTex2 = createKunstschuleShopfrontTexture(2);
  const shopMat4 = new THREE.MeshStandardMaterial({ map: shopTex4, roughness: 0.36, metalness: 0.12 });
  const shopMat2 = new THREE.MeshStandardMaterial({ map: shopTex2, roughness: 0.36, metalness: 0.12 });

  const W = 15.8;
  const D = 13.5;
  const halfW = W / 2;
  const halfD = D / 2;
  const gfH = 3.35;
  const eaveY = 10.1;
  const ridgeY = 15.9;
  const roofH = ridgeY - eaveY;
  const ov = 0.44;

  function addWindow(x, y, z, rotY, w, h, { panes = 1, arched = false, lunette = false } = {}) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    if (lunette) {
      const r = w / 2;
      const sur = new THREE.Mesh(new THREE.CircleGeometry(r + 0.12, 14, 0, Math.PI), trimMat);
      sur.position.z = 0.02;
      sur.userData.noEdges = true;
      wg.add(sur);
      const gl = new THREE.Mesh(new THREE.CircleGeometry(r - 0.04, 14, 0, Math.PI), glassMat);
      gl.position.z = 0.04;
      gl.userData.noEdges = true;
      wg.add(gl);
      g.add(wg);
      return;
    }
    if (arched) {
      const r = w / 2;
      const rectH = Math.max(0.4, h - r);
      const surR = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, rectH, 0.08), trimMat);
      surR.position.y = -r / 2;
      surR.userData.noEdges = true;
      wg.add(surR);
      const surC = new THREE.Mesh(new THREE.CircleGeometry(r + 0.12, 12, 0, Math.PI), trimMat);
      surC.position.set(0, rectH - r / 2, 0.02);
      surC.userData.noEdges = true;
      wg.add(surC);
      const glR = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, rectH - 0.06, 0.12), glassMat);
      glR.position.y = -r / 2;
      glR.userData.noEdges = true;
      wg.add(glR);
      const glC = new THREE.Mesh(new THREE.CircleGeometry(r - 0.06, 12, 0, Math.PI), glassMat);
      glC.position.set(0, rectH - r / 2, 0.065);
      glC.userData.noEdges = true;
      wg.add(glC);
      g.add(wg);
      return;
    }

    const sur = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, h + 0.26, 0.08), trimMat);
    sur.userData.noEdges = true;
    wg.add(sur);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.11), winFrameMat);
    frame.userData.noEdges = true;
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, h - 0.14, 0.13), glassMat);
    glass.userData.noEdges = true;
    wg.add(glass);
    if (panes > 1) {
      const mv = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.15), winFrameMat);
      mv.userData.noEdges = true;
      wg.add(mv);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.12, 0.22), trimMat);
    sill.position.set(0, -h / 2 - 0.10, 0.05);
    sill.userData.noEdges = true;
    wg.add(sill);
    g.add(wg);
  }

  // 1. Fundament-Schürze & Hauptkörper (EG + 1. OG + 2. OG)
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, 1.6, D + 0.16), plinthMat);
  skirt.position.y = -0.8;
  g.add(skirt);

  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(W, eaveY, D), plasterMat);
  mainBody.position.y = eaveY / 2;
  g.add(mainBody);

  // 2. Haupt-Satteldach entlang X (Giebel auf -X Nord & +X Süd)
  const mainGable = new THREE.Shape();
  mainGable.moveTo(-halfD, 0);
  mainGable.lineTo(halfD, 0);
  mainGable.lineTo(0, roofH);
  mainGable.closePath();
  const mainGableGeo = new THREE.ExtrudeGeometry(mainGable, { depth: W, bevelEnabled: false });
  mainGableGeo.rotateY(Math.PI / 2);
  const mainGableMesh = new THREE.Mesh(mainGableGeo, plasterMat);
  mainGableMesh.position.set(-halfW, eaveY, 0);
  g.add(mainGableMesh);

  const slopeRun = halfD + ov;
  const slopeRise = roofH * ((halfD + ov) / halfD);
  const slopeLen = Math.hypot(slopeRun, slopeRise);
  const slopeAng = Math.atan2(roofH, halfD);
  const roofMidY = (eaveY + ridgeY) / 2 - (ov / halfD) * roofH * 0.45 + 0.12;
  [-1, 1].forEach((sideZ) => {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(W + ov * 1.4, 0.24, slopeLen), roofMat);
    slope.position.set(0, roofMidY, sideZ * (halfD + ov) * 0.5);
    slope.rotation.x = sideZ * slopeAng;
    g.add(slope);
  });

  // 3. Markanter mittiger 3-achsiger Quergiebel (Zwerchhaus) zur WSW-Bachstraße (+Z)
  const crossW = 9.0;
  const crossHW = crossW / 2;
  const crossH = ridgeY - 0.05 - eaveY;
  const crossDepth = halfD + 0.1;
  const crossGable = new THREE.Shape();
  crossGable.moveTo(-crossHW, 0);
  crossGable.lineTo(crossHW, 0);
  crossGable.lineTo(0, crossH);
  crossGable.closePath();
  const crossGeo = new THREE.ExtrudeGeometry(crossGable, { depth: crossDepth, bevelEnabled: false });
  const crossMesh = new THREE.Mesh(crossGeo, plasterMat);
  crossMesh.position.set(0, eaveY, 0);
  g.add(crossMesh);

  const cSlopeRun = crossHW + 0.35;
  const cSlopeRise = crossH * (cSlopeRun / crossHW);
  const cSlopeLen = Math.hypot(cSlopeRun, cSlopeRise);
  const cSlopeAng = Math.atan2(crossH, crossHW);
  [-1, 1].forEach((sideX) => {
    const cs = new THREE.Mesh(new THREE.BoxGeometry(cSlopeLen, 0.24, crossDepth + 0.45), roofMat);
    cs.position.set(
      sideX * (crossHW + 0.35) * 0.5,
      eaveY + crossH * 0.5 - (0.35 / crossHW) * crossH * 0.45 + 0.12,
      crossDepth * 0.5 + 0.15
    );
    cs.rotation.z = -sideX * cSlopeAng;
    g.add(cs);
  });

  // Verputzter Kamin nahe dem Nordgiebel
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.86, 2.35, 0.86), trimMat);
  chimney.position.set(-4.2, ridgeY - 0.65, -0.5);
  g.add(chimney);

  // 4. Durchgehende EG-Ladenfront (+Z Bachstraße) & Umlauf auf Nordseite (-X) + Flach-Vordach
  const westShop = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.2, 2.88), shopMat4);
  westShop.position.set(0, 1.56, halfD + 0.04);
  westShop.userData.noEdges = true;
  g.add(westShop);

  const northShopW = D * 0.64;
  const northShop = new THREE.Mesh(new THREE.PlaneGeometry(northShopW, 2.88), shopMat2);
  northShop.position.set(-halfW - 0.04, 1.56, halfD - northShopW / 2 - 0.35);
  northShop.rotation.y = -Math.PI / 2;
  northShop.userData.noEdges = true;
  g.add(northShop);

  // Verglaste Eingangstür am östlichen Ende der Nord-Ladenfront
  const nDoor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.55, 1.15), glassMat);
  nDoor.position.set(-halfW - 0.04, 1.32, halfD - northShopW - 0.25);
  nDoor.userData.noEdges = true;
  g.add(nDoor);

  // Schlankes Flach-Vordach an Westfront (+Z) & umlaufend um NW-Ecke (-X)
  const wCanopyFascia = new THREE.Mesh(new THREE.BoxGeometry(W + 0.35, 0.38, 1.15), canopyFasciaMat);
  wCanopyFascia.position.set(0, gfH - 0.05, halfD + 0.55);
  g.add(wCanopyFascia);
  const wCanopyRim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.42, 0.14, 1.22), canopyTopMat);
  wCanopyRim.position.set(0, gfH + 0.18, halfD + 0.55);
  wCanopyRim.userData.noEdges = true;
  g.add(wCanopyRim);

  const nCanopyLen = northShopW + 1.4;
  const nCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.26, nCanopyLen), canopyTopMat);
  nCanopy.position.set(-halfW - 0.52, gfH + 0.10, halfD - nCanopyLen / 2 + 0.55);
  g.add(nCanopy);

  // Lila-weißes Banner Kunstschule unter linkem West-Vordach
  const banner = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.34, 0.08), bannerMat);
  banner.position.set(-5.2, gfH - 0.36, halfD + 0.85);
  banner.userData.noEdges = true;
  g.add(banner);

  // 5. WSW-HAUPTFASSADE (+Z): 5 Fenster im 1. OG & 2. OG, 3 im 1. DG, 1 Lünettenfenster im 2. DG
  const bayXs = [-5.8, -2.9, 0.0, 2.9, 5.8];
  bayXs.forEach((bx, idx) => {
    // 1. OG: links 2-flügelig, Mitte 3 schmal, rechts breit 2-flügelig
    const w1 = idx === 4 ? 2.15 : (idx === 0 ? 1.55 : 1.08);
    const panes1 = idx === 0 || idx === 4 ? 2 : 1;
    addWindow(bx, 5.45, halfD + 0.03, 0, w1, 1.62, { panes: panes1 });
    // 2. OG: 5 ausgerichtete Hochformatfenster
    addWindow(bx, 8.35, halfD + 0.03, 0, 1.15, 1.48);
  });
  // Quergiebel: 3 Rechteckfenster + 1 halbrundes Lünettenfenster
  [-2.6, 0.0, 2.6].forEach((gx) => addWindow(gx, 11.45, halfD + 0.03, 0, 1.12, 1.38));
  addWindow(0.0, 13.75, halfD + 0.03, 0, 2.05, 1.05, { lunette: true });

  // 6. NNW-NORDGIEBEL (-X): 1. OG leer, 2. OG = 3 Fenster, 1. DG = 2, 2. DG = 1 Rundbogen
  addWindow(-halfW - 0.03, 8.35, -3.55, -Math.PI / 2, 1.08, 1.42);
  addWindow(-halfW - 0.03, 8.35, -1.65, -Math.PI / 2, 1.08, 1.42);
  addWindow(-halfW - 0.03, 8.35, 3.35, -Math.PI / 2, 1.08, 1.42);
  addWindow(-halfW - 0.03, 11.35, -1.65, -Math.PI / 2, 1.02, 1.32);
  addWindow(-halfW - 0.03, 11.35, 1.65, -Math.PI / 2, 1.02, 1.32);
  addWindow(-halfW - 0.03, 13.85, 0.0, -Math.PI / 2, 0.85, 1.38, { arched: true });

  // 7. ENE-RÜCKSEITE (-Z): schlichte Innenhof-Fenster
  [-4.2, 0.0, 4.2].forEach((rx) => {
    addWindow(rx, 5.45, -halfD - 0.03, Math.PI, 1.45, 1.48, { panes: 2 });
    addWindow(rx, 8.35, -halfD - 0.03, Math.PI, 1.25, 1.42);
  });

  // Zink-Fallrohre an NW- und SW-Ecke
  [-halfW - 0.08, halfW + 0.08].forEach((dx) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, eaveY, 6), zincMat);
    pipe.position.set(dx, eaveY / 2, halfD + 0.06);
    pipe.userData.noEdges = true;
    g.add(pipe);
  });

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
 * Individuelles Low-Poly-Modell für „lod2_234“ (Bachstraße 7 – König Keramik Fachwerkhaus):
 * - Referenzen: Google Street View (Juni/Juli 2022 & Apr. 2022) + LoD2 (11.28 × 12.13 m, First 15.9 m)
 * - Position X=101.9, Z=-112.3, rotYDeg=112.0°:
 *   local +Z = ENE-Hauptgiebelfront (Bachstraße: 3 Segmentbögen, waldgrüne Läden, rotbraunes Fachwerk!)
 *   local +X = NNW-Nordseite (3×2 olivgrüne Paarfenster im Fachwerk, 2 Dachgauben, roter Ziegelkamin)
 *   local -X = SSE-Südseite (Lammgasse)
 *   local -Z = WSW-Rückseite
 */
function buildBachstrasse7Lod2234({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_lod2_234_Bachstrasse_7';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plasterMat = matte('#F1ECE0');
  const plinthMat = matte('#8A9683');
  const archTrimMat = matte('#B79E97');
  const timberMat = matte('#8A372B');
  const woodPorchMat = matte('#8A5C38');
  const frameWhiteMat = matte('#F1EFE8');
  const glassMat = matte('#2C3640');
  const shutterForestMat = matte('#256E4B');
  const shutterOliveMat = matte('#7E8E5A');
  const roofMat = matte('#5E3B33', { side: THREE.DoubleSide });
  const brickChimneyMat = matte('#8F4D3F');
  const ironMat = matte('#2E3236', { roughness: 0.55, metalness: 0.4 });

  const W = 11.3;
  const D = 12.1;
  const halfW = W / 2;
  const halfD = D / 2;
  const og1Top = 6.10;
  const eaveY = 8.85;
  const ridgeY = 15.9;
  const roofH = ridgeY - eaveY;
  const ov = 0.46;

  // Hilfsfunktion: Fenster mit weißem Rahmen & optionalen Klappläden
  function addWindow(x, y, z, rotY, w, h, { shutterMat = null, panes = 2 } = {}) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.10), frameWhiteMat);
    frame.userData.noEdges = true;
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.10, h - 0.10, 0.12), glassMat);
    glass.userData.noEdges = true;
    wg.add(glass);
    if (panes > 1) {
      const mv = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.14), frameWhiteMat);
      mv.userData.noEdges = true;
      wg.add(mv);
      const mh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.14), frameWhiteMat);
      mh.position.y = h * 0.14;
      mh.userData.noEdges = true;
      wg.add(mh);
    }
    if (shutterMat) {
      const shW = w * 0.46;
      [-1, 1].forEach((side) => {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(shW, h, 0.08), shutterMat);
        sh.position.set(side * (w / 2 + shW / 2 + 0.06), 0, 0.06);
        sh.userData.noEdges = true;
        wg.add(sh);
      });
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.10, 0.20), plinthMat);
    sill.position.set(0, -h / 2 - 0.08, 0.04);
    sill.userData.noEdges = true;
    wg.add(sill);
    g.add(wg);
  }

  // Hilfsfunktion: Fachwerk-Balken (ohne Kantenlinien für sauberen Low-Poly-Look)
  function addBeam(x, y, z, sx, sy, sz, rz = 0, rx = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), timberMat);
    m.position.set(x, y, z);
    if (rz) m.rotation.z = rz;
    if (rx) m.rotation.x = rx;
    m.userData.noEdges = true;
    g.add(m);
  }

  // 1. Fundament-Schürze, Sockel & EG + 1. OG (verputzt)
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 1.6, D + 0.2), plinthMat);
  skirt.position.y = -0.8;
  g.add(skirt);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 0.48, D + 0.14), plinthMat);
  plinth.position.y = 0.24;
  plinth.userData.noEdges = true;
  g.add(plinth);

  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(W, og1Top, D), plasterMat);
  lowerBody.position.y = og1Top / 2;
  g.add(lowerBody);

  // 2. Leicht vorkragendes 2. OG in rotbraunem Sichtfachwerk (y: 6.10 .. 8.85)
  const uW = W + 0.30;
  const uD = D + 0.30;
  const uhW = uW / 2;
  const uhD = uD / 2;
  const upperH = eaveY - og1Top;
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(uW, upperH, uD), plasterMat);
  upperBody.position.y = og1Top + upperH / 2;
  g.add(upperBody);

  // Knaggen-Balkenköpfe entlang der Vorkragung an ENE-Front (+Z)
  for (let i = -4; i <= 4; i++) {
    addBeam(i * 1.25, og1Top - 0.12, halfD + 0.14, 0.18, 0.34, 0.32);
  }
  // Rotbraunes Fachwerk am 2. OG (+Z Ostfront)
  addBeam(0, og1Top + 0.12, uhD + 0.04, uW + 0.08, 0.22, 0.14);
  addBeam(0, eaveY - 0.12, uhD + 0.04, uW + 0.08, 0.22, 0.14);
  addBeam(0, og1Top + 0.96, uhD + 0.03, uW + 0.06, 0.16, 0.10);
  [-uhW + 0.12, -2.85, 0, 2.85, uhW - 0.12].forEach((bx) => {
    addBeam(bx, og1Top + upperH / 2, uhD + 0.04, 0.20, upperH, 0.14);
  });
  // Schräge Fachwerk-Streben (K-Streben / Eckstreben)
  addBeam(-4.95, og1Top + 0.55, uhD + 0.03, 0.16, 1.35, 0.10, -0.58);
  addBeam(4.95, og1Top + 0.55, uhD + 0.03, 0.16, 1.35, 0.10, 0.58);
  addBeam(-0.85, og1Top + 0.55, uhD + 0.03, 0.14, 1.25, 0.10, 0.58);
  addBeam(0.85, og1Top + 0.55, uhD + 0.03, 0.14, 1.25, 0.10, -0.58);

  // Fachwerk am 2. OG auf Nord- (+X) und Süd-Längsseite (-X)
  [-1, 1].forEach((sideX) => {
    const fx = sideX * (uhW + 0.04);
    addBeam(fx, og1Top + 0.12, 0, 0.14, 0.22, uD + 0.08);
    addBeam(fx, eaveY - 0.12, 0, 0.14, 0.22, uD + 0.08);
    addBeam(fx, og1Top + 0.96, 0, 0.10, 0.16, uD + 0.06);
    [-uhD + 0.12, -2.0, 2.0, uhD - 0.12].forEach((bz) => {
      addBeam(fx, og1Top + upperH / 2, bz, 0.14, upperH, 0.20);
    });
    addBeam(fx, og1Top + 0.55, 5.2, 0.10, 1.35, 0.16, 0, 0.55);
    addBeam(fx, og1Top + 0.55, -5.2, 0.10, 1.35, 0.16, 0, -0.55);
  });

  // 3. Steiles Satteldach (First entlang Z) + leicht vorkragendes Ost-Giebel-Fachwerk (+Z)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-uhW, 0);
  gableShape.lineTo(uhW, 0);
  gableShape.lineTo(0, roofH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: uD, bevelEnabled: false });
  const gableMesh = new THREE.Mesh(gableGeo, plasterMat);
  gableMesh.position.set(0, eaveY, -uhD);
  g.add(gableMesh);

  // Knaggen unter der Ost-Giebel-Vorkragung (+Z)
  for (let i = -4; i <= 4; i++) {
    addBeam(i * 1.25, eaveY - 0.08, uhD + 0.14, 0.18, 0.34, 0.34);
  }
  // Plastisches rotbraunes Fachwerk im Ost-Giebeldreieck (+Z)
  const gF = uhD + 0.04;
  addBeam(0, eaveY + 0.14, gF, uW, 0.22, 0.14);
  addBeam(0, eaveY + 2.35, gF, uW * 0.68, 0.20, 0.14);
  addBeam(0, eaveY + 4.45, gF, uW * 0.38, 0.18, 0.14);
  [-1.95, 0, 1.95].forEach((gx) => {
    const colH = gx === 0 ? roofH - 0.2 : roofH * (1 - Math.abs(gx) / uhW);
    addBeam(gx, eaveY + colH / 2, gF, 0.18, colH, 0.14);
  });
  addBeam(-3.2, eaveY + 1.2, gF, 0.16, 2.5, 0.10, -0.56);
  addBeam(3.2, eaveY + 1.2, gF, 0.16, 2.5, 0.10, 0.56);
  addBeam(-1.1, eaveY + 3.4, gF, 0.14, 2.1, 0.10, -0.56);
  addBeam(1.1, eaveY + 3.4, gF, 0.14, 2.1, 0.10, 0.56);

  // Dachflächen (dunkles gealtertes Rotbraun)
  const slopeRun = uhW + ov;
  const slopeRise = roofH * ((uhW + ov) / uhW);
  const slopeLen = Math.hypot(slopeRun, slopeRise);
  const slopeAng = Math.atan2(roofH, uhW);
  const roofMidY = (eaveY + ridgeY) / 2 - (ov / uhW) * roofH * 0.45 + 0.12;
  [-1, 1].forEach((sideX) => {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.26, uD + ov * 1.4), roofMat);
    slope.position.set(sideX * (uhW + ov) * 0.5, roofMidY, 0);
    slope.rotation.z = -sideX * slopeAng;
    g.add(slope);
  });

  // 2 kleine Dachgauben & 1 hoher schmaler Ziegelkamin auf der Nord-Dachfläche (+X)
  [-2.85, 2.45].forEach((dz) => {
    const dBody = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.25, 1.38), roofMat);
    dBody.position.set(2.95, 11.45, dz);
    g.add(dBody);
    const dWin = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.85, 0.92), glassMat);
    dWin.position.set(3.68, 11.42, dz);
    dWin.userData.noEdges = true;
    g.add(dWin);
  });
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.76, 3.1, 0.82), brickChimneyMat);
  chimney.position.set(2.1, 14.35, -0.35);
  g.add(chimney);

  // 4. ENE-HAUPTFASSADE (+Z, Bachstraße): 3 Segmentbögen im EG + waldgrüne/olivgrüne Fensterläden
  // Links & rechts Schaufenster mit zart taupe-rosa Fasche
  [-3.45, 3.45].forEach((sx) => {
    const sur = new THREE.Mesh(new THREE.BoxGeometry(3.05, 2.25, 0.10), archTrimMat);
    sur.position.set(sx, 1.55, halfD + 0.04);
    sur.userData.noEdges = true;
    g.add(sur);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.92, 0.12), glassMat);
    gl.position.set(sx, 1.52, halfD + 0.06);
    gl.userData.noEdges = true;
    g.add(gl);
  });
  // Mittige holzverkleidete Eingangsnische
  const porchSur = new THREE.Mesh(new THREE.BoxGeometry(2.25, 2.68, 0.12), archTrimMat);
  porchSur.position.set(0, 1.34, halfD + 0.04);
  porchSur.userData.noEdges = true;
  g.add(porchSur);
  const porchWood = new THREE.Mesh(new THREE.BoxGeometry(1.92, 2.52, 0.14), woodPorchMat);
  porchWood.position.set(0, 1.26, halfD + 0.05);
  porchWood.userData.noEdges = true;
  g.add(porchWood);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.92, 0.16), glassMat);
  doorGlass.position.set(0, 1.58, halfD + 0.06);
  doorGlass.userData.noEdges = true;
  g.add(doorGlass);

  // 1. OG: 3 Fenster mit waldgrünen Klappläden + schmiedeeiserner Ausleger
  addWindow(-3.45, 4.48, halfD + 0.03, 0, 1.48, 1.38, { shutterMat: shutterForestMat });
  addWindow(0.0, 4.48, halfD + 0.03, 0, 1.18, 1.32, { shutterMat: shutterForestMat });
  addWindow(3.45, 4.48, halfD + 0.03, 0, 1.28, 1.32, { shutterMat: shutterForestMat });
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 1.25), ironMat);
  bracket.position.set(1.75, 5.15, halfD + 0.62);
  bracket.userData.noEdges = true;
  g.add(bracket);

  // 2. OG (Fachwerk): 2×2 Paarfenster mit salbei-/olivgrünen Läden
  [-3.85, -1.65, 1.65, 3.85].forEach((wx) => {
    addWindow(wx, 7.65, uhD + 0.04, 0, 1.05, 1.22, { shutterMat: shutterOliveMat, panes: 1 });
  });
  // Giebel 1. DG: 2 kleine Fenster ohne Läden
  addWindow(-1.15, 10.65, uhD + 0.04, 0, 0.88, 1.02, { panes: 1 });
  addWindow(1.15, 10.65, uhD + 0.04, 0, 0.88, 1.02, { panes: 1 });

  // 5. NNW-NORDSEITE (+X): 1 waldgrünes Fenster im 1. OG, 3×2 olivgrüne Paarfenster im 2. OG Fachwerk
  addWindow(halfW + 0.03, 4.48, 3.25, Math.PI / 2, 1.28, 1.32, { shutterMat: shutterForestMat });
  [-4.2, -2.5, -0.3, 1.4, 3.4, 4.9].forEach((wz) => {
    addWindow(uhW + 0.04, 7.65, wz, Math.PI / 2, 0.92, 1.18, { shutterMat: shutterOliveMat, panes: 1 });
  });

  // 6. SSE-SÜDSEITE (-X, Lammgasse) & WSW-RÜCKSEITE (-Z)
  [-3.2, 0.5, 3.8].forEach((wz) => {
    addWindow(-halfW - 0.03, 4.48, wz, -Math.PI / 2, 1.22, 1.32);
    addWindow(-uhW - 0.04, 7.65, wz, -Math.PI / 2, 1.15, 1.22);
  });
  [-2.6, 2.6].forEach((rx) => {
    addWindow(rx, 4.48, -halfD - 0.03, Math.PI, 1.28, 1.32);
    addWindow(rx, 7.65, -uhD - 0.04, Math.PI, 1.18, 1.22);
  });

  // Rotbraunes Fallrohr an der SO-Ecke
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, eaveY, 6), timberMat);
  pipe.position.set(-halfW - 0.06, eaveY / 2, halfD + 0.06);
  pipe.userData.noEdges = true;
  g.add(pipe);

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
 * Quadratisches rot-schwarz-goldenes Turmuhr-Zifferblatt für die Dreifaltigkeitskirche.
 */
function createDreifaltigkeitClockTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8F322A';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#25262B';
  ctx.strokeStyle = '#DFBF68';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#F0D88A';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.lineWidth = i % 3 === 0 ? 8 : 4;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 66, 128 + Math.sin(a) * 66);
    ctx.lineTo(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#F5DE93';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(86, 98);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(176, 90);
  ctx.stroke();
  ctx.fillStyle = '#F5DE93';
  ctx.beginPath();
  ctx.arc(128, 128, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Transparente gemalte ocker-terrakotta-goldene Sonnenuhr mit kleinem Wappen (SO-Ecke).
 */
function createDreifaltigkeitSundialTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 320);

  // Sonnenuhr-Halbkreis / Kartusche
  ctx.fillStyle = '#C99B53';
  ctx.strokeStyle = '#9F4636';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 118, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Strahlen
  ctx.strokeStyle = '#7C3226';
  ctx.lineWidth = 4;
  for (let i = 0; i < 11; i++) {
    const a = Math.PI * 0.12 + (i / 10) * Math.PI * 0.76;
    ctx.beginPath();
    ctx.moveTo(128, 96);
    ctx.lineTo(128 + Math.cos(a) * 76, 96 + Math.sin(a) * 76);
    ctx.stroke();
  }
  // Schattenstab
  ctx.strokeStyle = '#3B2B22';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(128, 96);
  ctx.lineTo(156, 168);
  ctx.stroke();

  // Kleines Wappen darunter
  ctx.fillStyle = '#A84838';
  ctx.strokeStyle = '#DFBF68';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(96, 224);
  ctx.lineTo(160, 224);
  ctx.lineTo(154, 272);
  ctx.lineTo(128, 294);
  ctx.lineTo(102, 272);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „hero_dreifaltigkeitskirche“ (Evang. Dreifaltigkeitskirche):
 * - Referenzen: Google Street View & Place-Fotos (Süd, West, Nord, Ost)
 * - Position X=13.2, Z=-89.1, rotYDeg=27°, scale=[1.15, 1.15, 1.15]:
 *   local +Z = SSE-Südgiebel (Freitreppe & Portal rechts, Spitzbogenfenster, Okulus, Sonnenuhr, SW-Turm links)
 *   local -Z = NNW-Nordgiebel (neugotisches Steinportal, 2 hohe Spitzbogenfenster, Okulus, Storchennest!)
 *   local -X = WSW-Westseite (Untere Grabenstraße: 5 Spitzbogenfenster + grober Bruchsteinsockel)
 *   local +X = ENE-Ostseite (Evang. Kirchgasse: 5 Spitzbogenfenster + mittleres neugotisches Portal)
 */
function buildDreifaltigkeitskircheHero({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_hero_dreifaltigkeitskirche';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const wallMat = matte('#ECE6D8');
  const plinthMat = matte('#CFCBC0');
  const copperMat = matte('#4E7A6B', { roughness: 0.56, metalness: 0.25 });
  const roofMat = matte('#8D4B3A', { side: THREE.DoubleSide });
  const stoneMat = matte('#9E9A90');
  const frameDarkMat = matte('#323940');
  const glassMat = matte('#28323C');
  const doorWoodMat = matte('#5A4030');
  const stepMat = matte('#ABA69C');
  const nestMat = matte('#7D6A54');
  const metalMat = matte('#3A4046', { roughness: 0.5, metalness: 0.45 });
  const goldMat = matte('#D8B55B', { roughness: 0.4, metalness: 0.55 });
  const clockMat = matte('#FFFFFF', { map: createDreifaltigkeitClockTexture() });
  const sundialMat = new THREE.MeshStandardMaterial({
    map: createDreifaltigkeitSundialTexture(),
    transparent: true,
    alphaTest: 0.05,
    roughness: 0.82,
    metalness: 0.05
  });

  const naveW = 12.2;
  const naveL = 21.0;
  const halfW = naveW / 2;
  const halfL = naveL / 2;
  const eaveY = 9.8;
  const ridgeY = 16.5;
  const roofH = ridgeY - eaveY;
  const ov = 0.34;

  // Hilfsfunktion: Spitzbogen-Fenster (Lanzette) mit dunklem Rahmen & Sprossen
  function addLancet(x, yBase, z, rotY, w, h) {
    const wg = new THREE.Group();
    wg.position.set(x, yBase, z);
    wg.rotation.y = rotY;
    const hw = w / 2;
    const archH = Math.min(h * 0.32, w * 1.15);
    const bodyH = h - archH;

    const s = new THREE.Shape();
    s.moveTo(-hw, 0);
    s.lineTo(hw, 0);
    s.lineTo(hw, bodyH);
    s.quadraticCurveTo(hw * 0.85, bodyH + archH * 0.72, 0, h);
    s.quadraticCurveTo(-hw * 0.85, bodyH + archH * 0.72, -hw, bodyH);
    s.closePath();

    const frame = new THREE.Mesh(new THREE.ShapeGeometry(s, 10), frameDarkMat);
    frame.position.z = 0.03;
    frame.userData.noEdges = true;
    wg.add(frame);

    const glass = new THREE.Mesh(new THREE.ShapeGeometry(s, 10), glassMat);
    glass.scale.set(0.84, 0.94, 1);
    glass.position.set(0, 0.08, 0.05);
    glass.userData.noEdges = true;
    wg.add(glass);

    // Horizontale Sprossen
    for (let i = 1; i <= 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.07, 0.08), frameDarkMat);
      bar.position.set(0, (bodyH * i) / 3.2, 0.06);
      bar.userData.noEdges = true;
      wg.add(bar);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.16, 0.24), stoneMat);
    sill.position.set(0, -0.06, 0.06);
    sill.userData.noEdges = true;
    wg.add(sill);

    g.add(wg);
  }

  // Hilfsfunktion: Neugotisches graues Stein-Spitzbogenportal (Nord & Ost)
  function addGothicPortal(x, z, rotY) {
    const pg = new THREE.Group();
    pg.position.set(x, 0, z);
    pg.rotation.y = rotY;
    const sur = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.15, 0.28), stoneMat);
    sur.position.set(0, 2.08, 0.14);
    pg.add(sur);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.55, 0.30), doorWoodMat);
    door.position.set(0, 1.32, 0.18);
    door.userData.noEdges = true;
    pg.add(door);
    const rose = new THREE.Mesh(new THREE.CircleGeometry(0.68, 12), glassMat);
    rose.position.set(0, 3.15, 0.30);
    rose.userData.noEdges = true;
    pg.add(rose);
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.32, 0.95), stepMat);
    step.position.set(0, 0.16, 0.45);
    step.userData.noEdges = true;
    pg.add(step);
    g.add(pg);
  }

  // 1. Fundament-Schürze & einschiffiges Kirchenschiff (Saalkirche)
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(naveW + 0.3, 1.6, naveL + 0.3), plinthMat);
  skirt.position.y = -0.8;
  g.add(skirt);

  const nave = new THREE.Mesh(new THREE.BoxGeometry(naveW, eaveY, naveL), wallMat);
  nave.position.y = eaveY / 2;
  g.add(nave);

  // West-Bruchsteinsockel mit grün-patinierter Blechabdeckung (-X)
  const westPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.25, naveL + 0.12), plinthMat);
  westPlinth.position.set(-halfW - 0.18, 1.125, 0);
  g.add(westPlinth);
  const westCap = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, naveL + 0.18), copperMat);
  westCap.position.set(-halfW - 0.2, 2.30, 0);
  westCap.userData.noEdges = true;
  g.add(westCap);

  // 2. Steiles Satteldach (First NNW–SSE entlang Z) + Giebeldreiecke
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfW, 0);
  gableShape.lineTo(halfW, 0);
  gableShape.lineTo(0, roofH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: naveL, bevelEnabled: false });
  const gableMesh = new THREE.Mesh(gableGeo, wallMat);
  gableMesh.position.set(0, eaveY, -halfL);
  g.add(gableMesh);

  const slopeRun = halfW + ov;
  const slopeRise = roofH * ((halfW + ov) / halfW);
  const slopeLen = Math.hypot(slopeRun, slopeRise);
  const slopeAng = Math.atan2(roofH, halfW);
  const roofMidY = (eaveY + ridgeY) / 2 - (ov / halfW) * roofH * 0.45 + 0.12;
  [-1, 1].forEach((sideX) => {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.26, naveL + ov * 1.4), roofMat);
    slope.position.set(sideX * (halfW + ov) * 0.5, roofMidY, 0);
    slope.rotation.z = -sideX * slopeAng;
    g.add(slope);
  });

  // Storchennest auf der Nord-Giebelspitze (-Z)!
  const nest = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.52, 0.52, 8), nestMat);
  nest.position.set(0, ridgeY + 0.26, -halfL + 0.2);
  nest.userData.noEdges = true;
  g.add(nest);

  // 3. Bündiger SW-Eckturm (links an der Südgiebelfront, fluchtend mit West- & Südwand!)
  const tW = 4.6;
  const tX = -halfW + 1.55;
  const tZ = halfL - 0.55;
  const sqTopY = 18.5;

  const tSkirt = new THREE.Mesh(new THREE.BoxGeometry(tW + 0.3, 1.6, tW + 0.3), plinthMat);
  tSkirt.position.set(tX, -0.8, tZ);
  g.add(tSkirt);
  const tShaft = new THREE.Mesh(new THREE.BoxGeometry(tW, sqTopY, tW), wallMat);
  tShaft.position.set(tX, sqTopY / 2, tZ);
  g.add(tShaft);

  // Kleine versetzte Treppen-Schlitze am quadratischen Turmschaft (Süd & West)
  [5.5, 8.8, 12.1, 15.2].forEach((sy) => {
    const slS = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.14), frameDarkMat);
    slS.position.set(tX + 0.75, sy, tZ + tW / 2 + 0.04);
    slS.userData.noEdges = true;
    g.add(slS);
    const slW = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.32), frameDarkMat);
    slW.position.set(tX - tW / 2 - 0.04, sy + 0.8, tZ - 0.45);
    slW.userData.noEdges = true;
    g.add(slW);
  });

  // 3 gestapelte Achteck-Stufen mit Gesimsen (y: 18.5 .. 26.4)
  const tiers = [
    { y0: 18.5, h: 2.5, r: 2.25 },
    { y0: 21.0, h: 2.7, r: 2.18 },
    { y0: 23.7, h: 2.7, r: 2.12 }
  ];
  tiers.forEach((tr, ti) => {
    const corn = new THREE.Mesh(new THREE.CylinderGeometry(tr.r + 0.24, tr.r + 0.22, 0.28, 8), stoneMat);
    corn.position.set(tX, tr.y0, tZ);
    corn.userData.noEdges = true;
    g.add(corn);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(tr.r, tr.r, tr.h, 8), wallMat);
    body.position.set(tX, tr.y0 + tr.h / 2, tZ);
    g.add(body);

    const cardR = tr.r * 0.94;
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2;
      const dx = Math.sin(ang) * cardR;
      const dz = Math.cos(ang) * cardR;
      if (ti === 0) {
        // Untere Oktogonstufe: kleine Einzelfenster
        const w0 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.95, 0.14), frameDarkMat);
        w0.position.set(tX + dx, tr.y0 + tr.h * 0.52, tZ + dz);
        w0.rotation.y = ang;
        w0.userData.noEdges = true;
        g.add(w0);
      } else if (ti === 1) {
        // Glockenstube: gepaarte dunkle Schallluken
        [-0.36, 0.36].forEach((off) => {
          const lx = tX + dx + Math.cos(ang) * off;
          const lz = tZ + dz - Math.sin(ang) * off;
          const louv = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.38, 0.14), frameDarkMat);
          louv.position.set(lx, tr.y0 + tr.h * 0.52, lz);
          louv.rotation.y = ang;
          louv.userData.noEdges = true;
          g.add(louv);
        });
      } else {
        // Uhrgeschoss: quadratische rot-schwarz-goldene Zifferblätter
        const cl = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.42), clockMat);
        cl.position.set(tX + dx * 1.01, tr.y0 + tr.h * 0.52, tZ + dz * 1.01);
        cl.rotation.y = ang;
        cl.userData.noEdges = true;
        g.add(cl);
      }
    }
  });

  // Überstehender Traufkranz + steiler, 2-stufig konkav eingezogener grüner Kupferhelm
  const spireBase = 26.4;
  const eavesSkirt = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.75, 1.1, 8), copperMat);
  eavesSkirt.position.set(tX, spireBase + 0.45, tZ);
  g.add(eavesSkirt);
  const spireMid = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 2.05, 4.2, 8), copperMat);
  spireMid.position.set(tX, spireBase + 3.05, tZ);
  g.add(spireMid);
  const spireTop = new THREE.Mesh(new THREE.ConeGeometry(0.78, 5.2, 8), copperMat);
  spireTop.position.set(tX, spireBase + 5.1 + 2.6, tZ);
  g.add(spireTop);
  // Stange, Kugel & Kreuz
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.1, 6), metalMat);
  rod.position.set(tX, spireBase + 11.1, tZ);
  rod.userData.noEdges = true;
  g.add(rod);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), goldMat);
  orb.position.set(tX, spireBase + 10.65, tZ);
  orb.userData.noEdges = true;
  g.add(orb);
  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.10, 0.10), goldMat);
  crossBar.position.set(tX, spireBase + 11.85, tZ);
  crossBar.userData.noEdges = true;
  g.add(crossBar);

  // 4. SEITENWÄNDE (-X West & +X Ost): je 5 hohe Spitzbogenfenster
  const bayZs = [-7.6, -3.8, 0.0, 3.8, 7.6];
  bayZs.forEach((bz, idx) => {
    // West (-X)
    if (bz < 5.0) addLancet(-halfW - 0.02, 3.25, bz, -Math.PI / 2, 1.55, 5.15);
    // Ost (+X)
    addLancet(halfW + 0.02, 3.25, bz, Math.PI / 2, 1.55, 5.15);
    // Ost-EG: in Jochen 1, 2, 4, 5 kleine quadratische Fenster; Joch 3 = neugotisches Portal
    if (idx === 2) {
      addGothicPortal(halfW + 0.02, bz, Math.PI / 2);
    } else {
      const sq = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.95), frameDarkMat);
      sq.position.set(halfW + 0.04, 1.65, bz);
      sq.userData.noEdges = true;
      g.add(sq);
    }
  });

  // 5. SSE-SÜDGIEBEL (+Z): Steintreppe & Portal rechts, 3 Schlitze links, Spitzbogenfenster, Okulus, Sonnenuhr
  const sDoor = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.75, 0.18), frameDarkMat);
  sDoor.position.set(2.85, 1.48, halfL + 0.05);
  sDoor.userData.noEdges = true;
  g.add(sDoor);
  const sSteps = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 1.9), stepMat);
  sSteps.position.set(2.85, 0.425, halfL + 0.95);
  sSteps.userData.noEdges = true;
  g.add(sSteps);
  [-1.0, -0.35, 0.3].forEach((sx) => {
    const sl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.45, 0.12), frameDarkMat);
    sl.position.set(sx, 1.65, halfL + 0.04);
    sl.userData.noEdges = true;
    g.add(sl);
  });
  addLancet(0.65, 3.1, halfL + 0.02, 0, 1.85, 6.25);
  const sOculus = new THREE.Mesh(new THREE.CircleGeometry(0.75, 14), glassMat);
  sOculus.position.set(0.65, 11.4, halfL + 0.05);
  sOculus.userData.noEdges = true;
  g.add(sOculus);
  // Gemalte Sonnenuhr oben rechts (SO-Ecke)
  const sundial = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 3.2), sundialMat);
  sundial.position.set(4.15, 7.65, halfL + 0.06);
  sundial.userData.noEdges = true;
  g.add(sundial);

  // 6. NNW-NORDGIEBEL (-Z): Zentrales neugotisches Portal, 2 hohe Lanzetten (Mitte & Ost), Okulus
  addGothicPortal(0, -halfL - 0.02, Math.PI);
  addLancet(0, 4.35, -halfL - 0.02, Math.PI, 1.72, 5.25);
  addLancet(3.45, 3.25, -halfL - 0.02, Math.PI, 1.65, 5.95);
  const nOculus = new THREE.Mesh(new THREE.CircleGeometry(0.75, 14), glassMat);
  nOculus.rotation.y = Math.PI;
  nOculus.position.set(0, 11.55, -halfL - 0.05);
  nOculus.userData.noEdges = true;
  g.add(nOculus);
  [-2.6, -2.05, -1.5, 1.5, 2.05, 2.6].forEach((sx) => {
    const sl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.45, 0.12), frameDarkMat);
    sl.position.set(sx, 2.45, -halfL - 0.04);
    sl.userData.noEdges = true;
    g.add(sl);
  });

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
 * Turmuhr-Zifferblatt für den oktogonalen Glockenturm von St. Martin:
 * Dunkelgrün-anthrazitfarbenes Quadrat mit Goldrahmen, Rundzifferblatt & Goldzeigern.
 */
function createStMartinClockTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#22302B';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#C8A24A';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 118, 118);

  ctx.beginPath();
  ctx.arc(64, 64, 46, 0, Math.PI * 2);
  ctx.fillStyle = '#1B2521';
  ctx.fill();
  ctx.strokeStyle = '#C8A24A';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 12 goldene Stundenpunkte/-striche
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const isMain = i % 3 === 0;
    const r0 = isMain ? 33 : 37;
    const r1 = 42;
    ctx.strokeStyle = '#DFBC63';
    ctx.lineWidth = isMain ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0);
    ctx.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Goldene Zeiger (~10:10)
  ctx.strokeStyle = '#E6C66F';
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(44, 48);
  ctx.stroke();
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(90, 44);
  ctx.stroke();

  ctx.fillStyle = '#E6C66F';
  ctx.beginPath();
  ctx.arc(64, 64, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „hero_st_martin“ (Kath. Pfarrkirche St. Martin):
 * - Referenzen: Street View & Place Gallery (step_26, step_28, step_32, step_39, step_86, step_90)
 * - Ausrichtung für rotYDeg = 288°:
 *     local +Z -> WSW (West-Giebelfront mit klassizistischem Säulen-Portikus, Rosette & St.-Martin-Statue)
 *     local -Z -> ENE (schmalerer, niedrigerer Ostchor mit polygonaler 5/8-Apsis & Maßwerkfenstern)
 *     local -X -> NNW (hoher quadratisch-oktogonaler Zwiebelturm + 1,5-geschossige Sakristei)
 *     local +X -> SSE (Südwand des Hallenschiffs mit kleinem kupfergrünem Seitenportal)
 * - Weiß verputzte glatte Hallenkirche OHNE Außen-Strebepfeiler!
 */
function buildStMartinHero({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_hero_st_martin_Pfarrkirche';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const whiteMat = matte('#F4F2EC');
  const plinthMat = matte('#E4E0D6');
  const stoneTrimMat = matte('#CFC9BC');
  const roofMat = matte('#A84E35');
  const ridgeMat = matte('#6E3526');
  const copperMat = matte('#3F5D52');
  const glassMat = matte('#364452');
  const traceryMat = matte('#B8B2A5');
  const louverMat = matte('#24292E');
  const woodMat = matte('#4D3526');
  const metalDarkMat = matte('#2B3036');
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#D9B24C',
    roughness: 0.48,
    metalness: 0.25
  });
  const clockMat = new THREE.MeshStandardMaterial({
    map: createStMartinClockTexture(),
    roughness: 0.55,
    metalness: 0.1
  });

  // Hilfsfunktion: schlankes gotisches Spitzbogen-Lanzettfenster (optional mit Maßwerk-Mittelpfosten)
  function addPointedLancet(x, baseY, z, rotY, w, bodyH, options = {}) {
    const {
      withTracery = false,
      withSill = true,
      archH = w * 0.92,
      mat = glassMat,
      frameInset = 0.08
    } = options;
    const wg = new THREE.Group();
    wg.position.set(x, baseY, z);
    wg.rotation.y = rotY;

    const frameGeo = new THREE.BoxGeometry(w + frameInset * 2, bodyH + 0.08, 0.14);
    const frame = new THREE.Mesh(frameGeo, stoneTrimMat);
    frame.position.set(0, bodyH / 2, 0.03);
    frame.userData.noEdges = true;
    wg.add(frame);

    const glassShape = new THREE.Shape();
    glassShape.moveTo(-w / 2, 0);
    glassShape.lineTo(w / 2, 0);
    glassShape.lineTo(w / 2, bodyH);
    glassShape.quadraticCurveTo(w * 0.34, bodyH + archH * 0.62, 0, bodyH + archH);
    glassShape.quadraticCurveTo(-w * 0.34, bodyH + archH * 0.62, -w / 2, bodyH);
    glassShape.closePath();

    const glassGeo = new THREE.ExtrudeGeometry(glassShape, { depth: 0.06, bevelEnabled: false });
    const glass = new THREE.Mesh(glassGeo, mat);
    glass.position.z = 0.075;
    glass.userData.noEdges = true;
    wg.add(glass);

    if (withTracery) {
      [-w * 0.18, w * 0.18].forEach((mx) => {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, bodyH + archH * 0.45, 0.05), traceryMat);
        mullion.position.set(mx, (bodyH + archH * 0.45) / 2, 0.13);
        mullion.userData.noEdges = true;
        wg.add(mullion);
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.19, 0.038, 6, 12), traceryMat);
      ring.position.set(0, bodyH + archH * 0.34, 0.135);
      ring.userData.noEdges = true;
      wg.add(ring);
    }

    if (withSill) {
      const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, 0.14, 0.42), copperMat);
      sill.position.set(0, -0.02, 0.16);
      sill.rotation.x = 0.32;
      sill.userData.noEdges = true;
      wg.add(sill);
    }

    g.add(wg);
  }

  // Hilfsfunktion: niedriges Spitzbogen-Holzportal
  function addPointedDoor(x, baseY, z, rotY, w, bodyH, archH = w * 0.52) {
    const dg = new THREE.Group();
    dg.position.set(x, baseY, z);
    dg.rotation.y = rotY;

    const frameShape = new THREE.Shape();
    const fw = w + 0.28;
    frameShape.moveTo(-fw / 2, 0);
    frameShape.lineTo(fw / 2, 0);
    frameShape.lineTo(fw / 2, bodyH);
    frameShape.quadraticCurveTo(fw * 0.3, bodyH + archH * 0.72, 0, bodyH + archH + 0.16);
    frameShape.quadraticCurveTo(-fw * 0.3, bodyH + archH * 0.72, -fw / 2, bodyH);
    frameShape.closePath();
    const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.14, bevelEnabled: false });
    const frame = new THREE.Mesh(frameGeo, stoneTrimMat);
    frame.position.z = 0.0;
    frame.userData.noEdges = true;
    dg.add(frame);

    const doorShape = new THREE.Shape();
    doorShape.moveTo(-w / 2, 0);
    doorShape.lineTo(w / 2, 0);
    doorShape.lineTo(w / 2, bodyH - 0.04);
    doorShape.quadraticCurveTo(w * 0.3, bodyH + archH * 0.62, 0, bodyH + archH);
    doorShape.quadraticCurveTo(-w * 0.3, bodyH + archH * 0.62, -w / 2, bodyH - 0.04);
    doorShape.closePath();
    const doorGeo = new THREE.ExtrudeGeometry(doorShape, { depth: 0.08, bevelEnabled: false });
    const door = new THREE.Mesh(doorGeo, woodMat);
    door.position.z = 0.1;
    door.userData.noEdges = true;
    dg.add(door);

    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.05, bodyH + archH * 0.6, 0.03), metalDarkMat);
    seam.position.set(0, (bodyH + archH * 0.6) / 2, 0.185);
    seam.userData.noEdges = true;
    dg.add(seam);

    g.add(dg);
  }

  // Hilfsfunktion: rundes Okulus-Fenster
  function addOculus(x, y, z, rotY, r, withSpokes = false) {
    const og = new THREE.Group();
    og.position.set(x, y, z);
    og.rotation.y = rotY;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, Math.max(0.08, r * 0.12), 8, 18), stoneTrimMat);
    rim.position.z = 0.07;
    rim.userData.noEdges = true;
    og.add(rim);
    const pane = new THREE.Mesh(new THREE.CircleGeometry(r * 0.94, 18), glassMat);
    pane.position.z = 0.06;
    pane.userData.noEdges = true;
    og.add(pane);
    if (withSpokes) {
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.38, 0.055, 6, 12), traceryMat);
      innerRing.position.z = 0.095;
      innerRing.userData.noEdges = true;
      og.add(innerRing);
      for (let i = 0; i < 8; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.07, r * 1.82, 0.04), traceryMat);
        spoke.rotation.z = (i / 8) * Math.PI;
        spoke.position.z = 0.09;
        spoke.userData.noEdges = true;
        og.add(spoke);
      }
    }
    g.add(og);
  }

  // -------------------------------------------------------------------------
  // 1. FUNDAMENT-SCHÜRZE (y = -1.8 .. 0) gegen Hangspalten
  // -------------------------------------------------------------------------
  const naveSkirt = new THREE.Mesh(new THREE.BoxGeometry(16.2, 1.8, 25.2), plinthMat);
  naveSkirt.position.set(0, -0.9, 0);
  g.add(naveSkirt);
  const choirSkirt = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.8, 10.2), plinthMat);
  choirSkirt.position.set(0, -0.9, -17.3);
  g.add(choirSkirt);
  const towerSkirt = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.8, 6.2), plinthMat);
  towerSkirt.position.set(-8.6, -0.9, -11.8);
  g.add(towerSkirt);
  const sacristySkirt = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, 7.4), plinthMat);
  sacristySkirt.position.set(-8.2, -0.9, -17.8);
  g.add(sacristySkirt);
  const porticoSkirt = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.8, 5.2), stoneTrimMat);
  porticoSkirt.position.set(0, -0.9, 14.9);
  g.add(porticoSkirt);

  // -------------------------------------------------------------------------
  // 2. HALLEN-KIRCHENSCHIFF (zentriert auf 0,0 — OHNE Außen-Strebepfeiler!)
  // -------------------------------------------------------------------------
  const naveW = 16.0;
  const naveH = 11.4;
  const naveL = 25.0;
  const roofH = 8.6;
  const halfNaveW = naveW / 2;
  const halfNaveL = naveL / 2;

  const naveBody = new THREE.Mesh(new THREE.BoxGeometry(naveW, naveH, naveL), whiteMat);
  naveBody.position.set(0, naveH / 2, 0);
  g.add(naveBody);

  const navePlinth = new THREE.Mesh(new THREE.BoxGeometry(naveW + 0.36, 1.1, naveL + 0.36), plinthMat);
  navePlinth.position.set(0, 0.55, 0);
  g.add(navePlinth);

  // Giebel-Prisma (weiße Giebeldreiecke an +Z und -Z)
  const naveGableShape = new THREE.Shape();
  naveGableShape.moveTo(-halfNaveW, 0);
  naveGableShape.lineTo(0, roofH - 0.08);
  naveGableShape.lineTo(halfNaveW, 0);
  naveGableShape.closePath();
  const naveGableGeo = new THREE.ExtrudeGeometry(naveGableShape, { depth: naveL, bevelEnabled: false });
  naveGableGeo.translate(0, 0, -halfNaveL);
  naveGableGeo.computeVertexNormals();
  const naveGables = new THREE.Mesh(naveGableGeo, whiteMat);
  naveGables.position.y = naveH;
  g.add(naveGables);

  // Steiles Terrakotta-Satteldach mit Überstand
  const eavesOverhang = 0.55;
  const rHalfW = halfNaveW + eavesOverhang;
  const rLen = naveL + eavesOverhang * 1.6;
  const slopeLen = Math.hypot(rHalfW, roofH);
  const slopeAng = Math.atan2(roofH, rHalfW);
  [-1, 1].forEach((side) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.2, 0.32, rLen), roofMat);
    slab.position.set(side * (rHalfW / 2), naveH + roofH / 2 - 0.1, 0);
    slab.rotation.z = -side * slopeAng;
    g.add(slab);
  });
  const naveRidge = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, rLen + 0.08), ridgeMat);
  naveRidge.position.set(0, naveH + roofH - 0.04, 0);
  naveRidge.userData.noEdges = true;
  g.add(naveRidge);

  // -------------------------------------------------------------------------
  // 3. OSTCHOR & POLYGONALE 5/8-APSIS (-Z, z = -12.5 .. -22.5)
  // -------------------------------------------------------------------------
  const choirW = 10.6;
  const choirH = 10.2;
  const choirBayL = 5.1;
  const choirRoofH = 6.4;
  const apseCenterZ = -halfNaveL - choirBayL; // -17.6
  const apseRadius = 5.3;
  const apseApothem = apseRadius * Math.cos(Math.PI / 8); // ~4.896

  const choirBody = new THREE.Mesh(new THREE.BoxGeometry(choirW, choirH, choirBayL), whiteMat);
  choirBody.position.set(0, choirH / 2, -halfNaveL - choirBayL / 2);
  g.add(choirBody);

  const choirPlinth = new THREE.Mesh(new THREE.BoxGeometry(choirW + 0.34, 1.05, choirBayL + 0.2), plinthMat);
  choirPlinth.position.set(0, 0.525, -halfNaveL - choirBayL / 2);
  g.add(choirPlinth);

  const apseBody = new THREE.Mesh(new THREE.CylinderGeometry(apseRadius, apseRadius, choirH, 8), whiteMat);
  apseBody.rotation.y = Math.PI / 8;
  apseBody.position.set(0, choirH / 2, apseCenterZ);
  g.add(apseBody);

  const apsePlinth = new THREE.Mesh(new THREE.CylinderGeometry(apseRadius + 0.17, apseRadius + 0.17, 1.05, 8), plinthMat);
  apsePlinth.rotation.y = Math.PI / 8;
  apsePlinth.position.set(0, 0.525, apseCenterZ);
  g.add(apsePlinth);

  // Chor-Satteldach + polygonales Walmdach über der Apsis
  const cOverhang = 0.45;
  const crHalfW = choirW / 2 + cOverhang;
  const cSlopeLen = Math.hypot(crHalfW, choirRoofH);
  const cSlopeAng = Math.atan2(choirRoofH, crHalfW);
  [-1, 1].forEach((side) => {
    const cSlab = new THREE.Mesh(new THREE.BoxGeometry(cSlopeLen + 0.16, 0.28, choirBayL + 0.6), roofMat);
    cSlab.position.set(side * (crHalfW / 2), choirH + choirRoofH / 2 - 0.08, -halfNaveL - choirBayL / 2 + 0.2);
    cSlab.rotation.z = -side * cSlopeAng;
    g.add(cSlab);
  });
  const choirRidge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, choirBayL + 0.5), ridgeMat);
  choirRidge.position.set(0, choirH + choirRoofH - 0.04, -halfNaveL - choirBayL / 2 + 0.2);
  choirRidge.userData.noEdges = true;
  g.add(choirRidge);

  const apseRoof = new THREE.Mesh(new THREE.ConeGeometry(5.85, choirRoofH + 0.1, 8), roofMat);
  apseRoof.rotation.y = Math.PI / 8;
  apseRoof.position.set(0, choirH + (choirRoofH + 0.1) / 2 - 0.06, apseCenterZ);
  g.add(apseRoof);

  // Maßwerkfenster am Chor (Südwand + 3 Ost/SO/NO-Apsisfacetten)
  addPointedLancet(choirW / 2 + 0.01, 2.7, -halfNaveL - 2.55, Math.PI / 2, 1.38, 5.2, { withTracery: true });
  [Math.PI * 0.75, Math.PI, Math.PI * 1.25].forEach((theta) => {
    const fx = Math.sin(theta) * apseApothem;
    const fz = apseCenterZ + Math.cos(theta) * apseApothem;
    addPointedLancet(fx, 2.7, fz, theta, 1.38, 5.2, { withTracery: true });
  });

  // -------------------------------------------------------------------------
  // 4. WEST-GIEBELFRONT (+Z = +12.5, Blickrichtung Marktstraße/Marienplatz)
  // -------------------------------------------------------------------------
  // Klassizistischer Eingangs-Portikus (z = +12.5 .. +15.8)
  const portW = 6.2;
  const portD = 3.2;
  const portFloorY = 1.35;
  const portBase = new THREE.Mesh(new THREE.BoxGeometry(portW, portFloorY, portD), stoneTrimMat);
  portBase.position.set(0, portFloorY / 2, halfNaveL + portD / 2);
  g.add(portBase);

  // 7 Steinstufen nach vorne (+Z = +15.8 .. +17.55)
  for (let i = 0; i < 7; i++) {
    const stepH = portFloorY / 7;
    const sh = (i + 1) * stepH;
    const sz = halfNaveL + portD + (6 - i) * 0.25 + 0.125;
    const step = new THREE.Mesh(new THREE.BoxGeometry(portW - 0.15, sh, 0.28), stoneTrimMat);
    step.position.set(0, sh / 2, sz);
    step.userData.noEdges = true;
    g.add(step);
  }
  // Dunkle Metall-Handläufe an den Treppenseiten
  [-2.15, 2.15].forEach((hx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.15), metalDarkMat);
    rail.position.set(hx, portFloorY * 0.5 + 0.82, halfNaveL + portD + 0.86);
    rail.rotation.x = Math.atan2(portFloorY, 1.75);
    rail.userData.noEdges = true;
    g.add(rail);
    const postLow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), metalDarkMat);
    postLow.position.set(hx, 0.55, halfNaveL + portD + 1.65);
    postLow.userData.noEdges = true;
    g.add(postLow);
  });

  // 4 schlanke Frontsäulen + 2 Wandpilaster
  [-2.6, -1.0, 1.0, 2.6].forEach((cx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.5, 10), stoneTrimMat);
    col.position.set(cx, portFloorY + 1.75, halfNaveL + 2.85);
    col.userData.noEdges = true;
    g.add(col);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.56), stoneTrimMat);
    cap.position.set(cx, portFloorY + 3.45, halfNaveL + 2.85);
    cap.userData.noEdges = true;
    g.add(cap);
  });
  [-2.6, 2.6].forEach((px) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.38, 3.5, 0.3), stoneTrimMat);
    pil.position.set(px, portFloorY + 1.75, halfNaveL + 0.15);
    pil.userData.noEdges = true;
    g.add(pil);
  });

  // Architrav, weißer Dreiecksgiebel mit Okulus & kupfergrünes Stehfalzdach
  const portArch = new THREE.Mesh(new THREE.BoxGeometry(portW + 0.24, 0.42, portD + 0.2), stoneTrimMat);
  portArch.position.set(0, portFloorY + 3.7, halfNaveL + portD / 2);
  g.add(portArch);

  const portPedShape = new THREE.Shape();
  portPedShape.moveTo(-portW / 2 - 0.1, 0);
  portPedShape.lineTo(0, 1.85);
  portPedShape.lineTo(portW / 2 + 0.1, 0);
  portPedShape.closePath();
  const portPedGeo = new THREE.ExtrudeGeometry(portPedShape, { depth: portD + 0.05, bevelEnabled: false });
  const portPed = new THREE.Mesh(portPedGeo, whiteMat);
  portPed.position.set(0, portFloorY + 3.88, halfNaveL);
  g.add(portPed);

  const portRoofHalfW = portW / 2 + 0.32;
  const portSlopeLen = Math.hypot(portRoofHalfW, 1.98);
  const portSlopeAng = Math.atan2(1.98, portRoofHalfW);
  [-1, 1].forEach((side) => {
    const pRoof = new THREE.Mesh(new THREE.BoxGeometry(portSlopeLen + 0.14, 0.18, portD + 0.42), copperMat);
    pRoof.position.set(side * (portRoofHalfW / 2), portFloorY + 3.88 + 0.96, halfNaveL + portD / 2 + 0.12);
    pRoof.rotation.z = -side * portSlopeAng;
    g.add(pRoof);
  });
  addOculus(0, portFloorY + 4.58, halfNaveL + portD + 0.04, 0, 0.52, false);

  // Hauptportal (Spitzbogen-Doppeltür) unter dem Portikus
  addPointedDoor(0, portFloorY, halfNaveL + 0.01, 0, 2.2, 2.55, 1.05);

  // Hohes mittleres West-Lanzettfenster + 2 seitliche kürzere Lanzetten + große Rosette
  addPointedLancet(0, 7.1, halfNaveL + 0.01, 0, 1.24, 4.1, { withSill: true, archH: 1.08 });
  [-4.7, 4.7].forEach((fx) => {
    addPointedLancet(fx, 4.6, halfNaveL + 0.01, 0, 1.08, 3.45, { withSill: true, archH: 0.95 });
  });
  addOculus(0, 14.3, halfNaveL + 0.02, 0, 1.45, true);

  // Heiligenfigur (St. Martin) auf Konsole & 2 kleine Giebel-Fialen an der West-Giebelspitze
  const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.48, 0.65), stoneTrimMat);
  corbel.position.set(0, 17.55, halfNaveL + 0.25);
  corbel.userData.noEdges = true;
  g.add(corbel);
  const statueBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.48, 8), stoneTrimMat);
  statueBody.position.set(0, 18.55, halfNaveL + 0.26);
  statueBody.userData.noEdges = true;
  g.add(statueBody);
  const statueHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), stoneTrimMat);
  statueHead.position.set(0, 19.48, halfNaveL + 0.26);
  statueHead.userData.noEdges = true;
  g.add(statueHead);
  [-0.55, 0.55].forEach((fx) => {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.95, 4), stoneTrimMat);
    fin.position.set(fx, 19.75, halfNaveL + 0.14);
    fin.userData.noEdges = true;
    g.add(fin);
  });

  // -------------------------------------------------------------------------
  // 5. LANGHAUS-SEITENWÄNDE (+X Süd, -X Nord): Je 5 schlanke Spitzbogenfenster
  // -------------------------------------------------------------------------
  const bayZs = [-9.2, -4.6, 0.0, 4.6, 9.2];
  bayZs.forEach((lz) => {
    // Südwand (+X)
    addPointedLancet(halfNaveW + 0.01, 4.2, lz, Math.PI / 2, 1.15, 4.35, { withSill: true, archH: 1.05 });
    // Nordwand (-X) — beim östlichsten Joch (-9.2) liegt der Turm davor
    if (lz > -8.5) {
      addPointedLancet(-halfNaveW - 0.01, 4.2, lz, -Math.PI / 2, 1.15, 4.35, { withSill: true, archH: 1.05 });
    }
  });

  // Nord-Seitentür (zwischen Turm und erstem Nord-Joch, vgl. step_32.png)
  addPointedDoor(-halfNaveW - 0.01, 0.0, -6.9, -Math.PI / 2, 1.25, 1.85, 0.68);
  // Süd-Seitentür nahe Ostende
  addPointedDoor(halfNaveW + 0.01, 0.0, -6.9, Math.PI / 2, 1.25, 1.85, 0.68);

  // Kleiner kupfergrüner Süd-Vorbau (step_94.png) an +X, z = +2.3
  const southPorchW = 2.6;
  const southPorchD = 1.3;
  const southPorchH = 3.1;
  const southPorch = new THREE.Mesh(new THREE.BoxGeometry(southPorchD, southPorchH, southPorchW), whiteMat);
  southPorch.position.set(halfNaveW + southPorchD / 2, southPorchH / 2, 2.3);
  g.add(southPorch);
  const spRoofShape = new THREE.Shape();
  spRoofShape.moveTo(-southPorchW / 2 - 0.2, 0);
  spRoofShape.lineTo(0, 1.35);
  spRoofShape.lineTo(southPorchW / 2 + 0.2, 0);
  spRoofShape.closePath();
  const spRoofGeo = new THREE.ExtrudeGeometry(spRoofShape, { depth: southPorchD + 0.25, bevelEnabled: false });
  spRoofGeo.rotateY(Math.PI / 2);
  const spRoof = new THREE.Mesh(spRoofGeo, copperMat);
  spRoof.position.set(halfNaveW - 0.05, southPorchH - 0.04, 2.3);
  g.add(spRoof);
  addPointedDoor(halfNaveW + southPorchD + 0.01, 0.0, 2.3, Math.PI / 2, 1.18, 1.85, 0.58);

  // -------------------------------------------------------------------------
  // 6. KIRCHTURM (NNW-Seite an Chor/Schiff-Übergang: x = -8.6, z = -11.8)
  // -------------------------------------------------------------------------
  const tx = -8.6;
  const tz = -11.8;
  const tSize = 6.0;
  const tShaftH = 26.2;

  const towerShaft = new THREE.Mesh(new THREE.BoxGeometry(tSize, tShaftH, tSize), whiteMat);
  towerShaft.position.set(tx, tShaftH / 2, tz);
  g.add(towerShaft);

  const towerPlinth = new THREE.Mesh(new THREE.BoxGeometry(tSize + 0.34, 1.1, tSize + 0.34), plinthMat);
  towerPlinth.position.set(tx, 0.55, tz);
  g.add(towerPlinth);

  // Kleine vertikale Lichtschlitze am Turmschaft
  [14.0, 18.5].forEach((sy) => {
    const slitN = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.1, 0.14), louverMat);
    slitN.position.set(tx, sy, tz + tSize / 2 + 0.03);
    slitN.userData.noEdges = true;
    g.add(slitN);
    const slitW = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.28), louverMat);
    slitW.position.set(tx - tSize / 2 - 0.03, sy, tz);
    slitW.userData.noEdges = true;
    g.add(slitW);
  });

  // Große dunkle Schallarkaden-Rundbogenfenster im oberen Quadratschaft (alle 4 Seiten)
  const bellFaces = [
    { dx: 0, dz: tSize / 2 + 0.01, ry: 0 },
    { dx: 0, dz: -tSize / 2 - 0.01, ry: Math.PI },
    { dx: -tSize / 2 - 0.01, dz: 0, ry: -Math.PI / 2 },
    { dx: tSize / 2 + 0.01, dz: 0, ry: Math.PI / 2 }
  ];
  bellFaces.forEach((f) => {
    addPointedLancet(tx + f.dx, 21.4, tz + f.dz, f.ry, 1.5, 2.0, {
      withSill: true,
      archH: 0.72,
      mat: louverMat,
      frameInset: 0.07
    });
  });

  // Auskragendes Quadratgesims bei y = 26.2 m
  const tCornice = new THREE.Mesh(new THREE.BoxGeometry(6.55, 0.48, 6.55), stoneTrimMat);
  tCornice.position.set(tx, tShaftH, tz);
  g.add(tCornice);

  // Oktogonales weißes Glockengeschoss / Uhrgeschoss (y = 26.4 .. 30.8 m)
  const octH = 4.4;
  const octDrum = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.85, octH, 8), whiteMat);
  octDrum.rotation.y = Math.PI / 8;
  octDrum.position.set(tx, tShaftH + 0.2 + octH / 2, tz);
  g.add(octDrum);

  const octTopCornice = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 2.9, 0.36, 8), stoneTrimMat);
  octTopCornice.rotation.y = Math.PI / 8;
  octTopCornice.position.set(tx, tShaftH + 0.2 + octH + 0.08, tz);
  g.add(octTopCornice);

  // 4 quadratische Turmuhren auf den Hauptseiten (±X, ±Z) + kleine Öffnungen auf den Diagonalen
  const octApothem = 2.8 * Math.cos(Math.PI / 8); // ~2.587
  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((theta) => {
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 1.68), clockMat);
    dial.position.set(
      tx + Math.sin(theta) * (octApothem + 0.05),
      28.7,
      tz + Math.cos(theta) * (octApothem + 0.05)
    );
    dial.rotation.y = theta;
    dial.userData.noEdges = true;
    g.add(dial);
  });
  [Math.PI / 4, Math.PI * 0.75, -Math.PI * 0.75, -Math.PI / 4].forEach((theta) => {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 0.14), louverMat);
    slit.position.set(
      tx + Math.sin(theta) * (octApothem + 0.01),
      28.7,
      tz + Math.cos(theta) * (octApothem + 0.01)
    );
    slit.rotation.y = theta;
    slit.userData.noEdges = true;
    g.add(slit);
  });

  // Einzelne bauchige oktogonale Zwiebelhaube (OHNE offene Laterne!) in patiniertem Kupfergrün
  const domePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(2.68, 0.0),
    new THREE.Vector2(3.15, 0.85),
    new THREE.Vector2(3.26, 1.85),
    new THREE.Vector2(2.82, 2.85),
    new THREE.Vector2(1.85, 3.85),
    new THREE.Vector2(1.0, 4.7),
    new THREE.Vector2(0.56, 5.45),
    new THREE.Vector2(0.32, 6.45),
    new THREE.Vector2(0.14, 7.4),
    new THREE.Vector2(0.0, 7.55)
  ];
  const domeGeo = new THREE.LatheGeometry(domePts, 8);
  const onionDome = new THREE.Mesh(domeGeo, copperMat);
  onionDome.rotation.y = Math.PI / 8;
  onionDome.position.set(tx, 30.9, tz);
  g.add(onionDome);

  // Goldene Turmkugel + Kreuz
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), goldMat);
  orb.position.set(tx, 38.65, tz);
  orb.userData.noEdges = true;
  g.add(orb);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.25, 0.14), goldMat);
  crossV.position.set(tx, 40.05, tz);
  crossV.userData.noEdges = true;
  g.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.14), goldMat);
  crossH.position.set(tx, 40.42, tz);
  crossH.userData.noEdges = true;
  g.add(crossH);

  // -------------------------------------------------------------------------
  // 7. NORD-SAKRISTEI (direkt östlich des Turms an der Nordseite des Chors)
  // -------------------------------------------------------------------------
  const sacW = 5.6; // X
  const sacH = 6.0;
  const sacD = 7.2; // Z
  const sacX = -8.2;
  const sacZ = -17.8;

  const sacBody = new THREE.Mesh(new THREE.BoxGeometry(sacW, sacH, sacD), whiteMat);
  sacBody.position.set(sacX, sacH / 2, sacZ);
  g.add(sacBody);

  const sacPlinth = new THREE.Mesh(new THREE.BoxGeometry(sacW + 0.28, 0.9, sacD + 0.28), plinthMat);
  sacPlinth.position.set(sacX, 0.45, sacZ);
  g.add(sacPlinth);

  // Pultdach / Walmdach (fällt von y=8.4 am Chor auf y=5.9 nach NNW)
  const sacSlopeDX = 6.05;
  const sacSlopeDY = 2.5;
  const sacSlopeLen = Math.hypot(sacSlopeDX, sacSlopeDY);
  const sacSlopeAng = Math.atan2(sacSlopeDY, sacSlopeDX);
  const sacRoof = new THREE.Mesh(new THREE.BoxGeometry(sacSlopeLen, 0.24, sacD + 0.7), roofMat);
  sacRoof.position.set(-8.32, 7.18, sacZ);
  sacRoof.rotation.z = sacSlopeAng;
  g.add(sacRoof);

  // Dreieckige Dachzwickel-Seitenwand an der Ostseite (-Z) der Sakristei
  const sacGableShape = new THREE.Shape();
  sacGableShape.moveTo(sacX - sacW / 2, 0);
  sacGableShape.lineTo(sacX + sacW / 2, 0);
  sacGableShape.lineTo(sacX + sacW / 2, 2.3);
  sacGableShape.closePath();
  const sacGableGeo = new THREE.ExtrudeGeometry(sacGableShape, { depth: sacD, bevelEnabled: false });
  sacGableGeo.translate(0, 0, -sacD / 2);
  const sacGable = new THREE.Mesh(sacGableGeo, whiteMat);
  sacGable.position.set(0, sacH - 0.05, sacZ);
  g.add(sacGable);

  // Nord-Sakristeifassade (-X = -11.0): 4 Okuli oben, 2 Spitzbogenfenster + 1 kleines + Seitentür mit 3 Stufen
  const sacNorthX = sacX - sacW / 2 - 0.01;
  [-20.3, -18.7, -17.1, -15.5].forEach((oz) => {
    addOculus(sacNorthX, 4.65, oz, -Math.PI / 2, 0.36, false);
  });
  addPointedLancet(sacNorthX, 1.55, -19.8, -Math.PI / 2, 0.85, 1.65, { withSill: true, archH: 0.48 });
  addPointedLancet(sacNorthX, 1.55, -17.8, -Math.PI / 2, 0.85, 1.65, { withSill: true, archH: 0.48 });
  addPointedLancet(sacNorthX, 2.65, -15.6, -Math.PI / 2, 0.48, 0.72, { withSill: false, archH: 0.28 });
  addPointedDoor(sacNorthX, 0.55, -15.6, -Math.PI / 2, 0.9, 1.45, 0.32);
  for (let i = 0; i < 3; i++) {
    const sh = (i + 1) * (0.55 / 3);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.28, sh, 1.2), stoneTrimMat);
    st.position.set(sacNorthX - 0.14 - (2 - i) * 0.24, sh / 2, -15.6);
    st.userData.noEdges = true;
    g.add(st);
  }

  // Ost-Sakristeiwand (-Z): Rundbogen-Blindnische & kleiner Okulus (step_86.png)
  const niche = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.65, 0.12), plinthMat);
  niche.position.set(sacX, 3.05, sacZ - sacD / 2 - 0.02);
  niche.userData.noEdges = true;
  g.add(niche);
  addOculus(sacX, 4.75, sacZ - sacD / 2 - 0.02, Math.PI, 0.3, false);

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
 * Individuelles Low-Poly-Modell für „hero_pulverturm“ (Pulverturm):
 * - Referenzen: Street View, 360°-Panoramen & Place Gallery (step_139_shot_2, step_143_shot_1, step_245, step_289_shot_1)
 * - Ausrichtung für rotYDeg = 0°:
 *     local +Z -> Süd (theta = 0°)
 *     local +X -> Ost (theta = +90°)
 *     local -Z -> Nord (theta = 180°)
 *     local -X -> West (theta = -90°)
 * - Schlanker, glatt verputzter weißer Rundturm OHNE Holz-Wehrgang / Zwischengesimse,
 *   geschwungenes weißes Traufgesims, steiles Biberschwanz-Kegeldach mit Glockenschwung,
 *   versetzt angeordnete rote Klappladen-Fenster, SSE-Erdgeschosstür & bemooster Stadtmauer-Stumpf.
 */
function buildPulverturmHero({ config, edgeMaterial }) {
  const g = new THREE.Group();
  g.name = 'Custom_hero_pulverturm_Pulverturm';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const whiteMat = matte('#F4F2EC');
  const plinthStoneMat = matte('#A8A295');
  const mossStoneMat = matte('#7E8272');
  const roofMat = matte('#B34C33');
  const shutterRedMat = matte('#A4342B');
  const frameWhiteMat = matte('#F7F6F2');
  const glassMat = matte('#354350');
  const woodDoorMat = matte('#3E2B20');
  const darkMetalMat = matte('#2B3036');
  const vaneMat = matte('#EAE6DC');

  // 1. Fundament-Schürze (y = -2.2 .. 0) für die Böschung am Oberen Graben
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(3.08, 3.16, 2.2, 16), plinthStoneMat);
  skirt.position.y = -1.1;
  g.add(skirt);

  // 2. Glatter weißer Rundturm-Schaft (y = 0 .. 10.2 m, ohne Holz-Wehrgang / Zwischengesimse)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 3.05, 10.2, 16), whiteMat);
  shaft.position.y = 5.1;
  g.add(shaft);

  // Geschwungene weiße Putz-Hohlkehle / Traufgesims (y = 10.1 .. 10.72 m)
  const cornicePts = [
    new THREE.Vector2(2.94, 0.0),
    new THREE.Vector2(3.02, 0.16),
    new THREE.Vector2(3.14, 0.34),
    new THREE.Vector2(3.26, 0.5),
    new THREE.Vector2(3.30, 0.62),
    new THREE.Vector2(2.94, 0.62)
  ];
  const cornice = new THREE.Mesh(new THREE.LatheGeometry(cornicePts, 16), whiteMat);
  cornice.position.y = 10.1;
  g.add(cornice);

  // 3. Steiles Kegeldach mit leichtem Glockenschwung an der Traufe (y = 10.65 .. 16.35 m)
  const roofPts = [
    new THREE.Vector2(3.48, 0.0),
    new THREE.Vector2(3.05, 0.75),
    new THREE.Vector2(2.45, 1.9),
    new THREE.Vector2(1.68, 3.25),
    new THREE.Vector2(0.85, 4.65),
    new THREE.Vector2(0.22, 5.55),
    new THREE.Vector2(0.0, 5.7)
  ];
  const roof = new THREE.Mesh(new THREE.LatheGeometry(roofPts, 16), roofMat);
  roof.position.y = 10.65;
  g.add(roof);

  // Zwei kleine dunkle Dachlüftungs-Schlitze auf der NO/Ost-Dachfläche (step_289_shot_1)
  [
    { thetaDeg: 115, y: 13.4, r: 1.98 },
    { thetaDeg: 135, y: 14.3, r: 1.48 }
  ].forEach((v) => {
    const theta = THREE.MathUtils.degToRad(v.thetaDeg);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.14), darkMetalMat);
    vent.position.set(Math.sin(theta) * v.r, v.y, Math.cos(theta) * v.r);
    vent.rotation.y = theta;
    vent.rotation.x = -0.52;
    vent.userData.noEdges = true;
    g.add(vent);
  });

  // 4. Dachspitze: dunkle Metallkappe, Turmkugel, Spitze & helle Wetterfahne
  const apexCap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.45, 12), darkMetalMat);
  apexCap.position.y = 16.45;
  apexCap.userData.noEdges = true;
  g.add(apexCap);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), darkMetalMat);
  orb.position.y = 16.82;
  orb.userData.noEdges = true;
  g.add(orb);

  const spireRod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.75, 8), darkMetalMat);
  spireRod.position.y = 17.75;
  spireRod.userData.noEdges = true;
  g.add(spireRod);

  const weathervane = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.03), vaneMat);
  weathervane.position.set(0.34, 18.38, 0);
  weathervane.userData.noEdges = true;
  g.add(weathervane);

  // 5. Hilfsfunktion für weiße 2x2-Sprossenfenster mit roten Klappläden
  function addTowerWindow(thetaDeg, centerY, w, h, hasShutters = true) {
    const theta = THREE.MathUtils.degToRad(thetaDeg);
    const rSurf = 3.05 - (centerY / 10.2) * 0.1;
    const wg = new THREE.Group();
    wg.position.set(Math.sin(theta) * rSurf, centerY, Math.cos(theta) * rSurf);
    wg.rotation.y = theta;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), frameWhiteMat);
    frame.position.z = 0.03;
    frame.userData.noEdges = true;
    wg.add(frame);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, h - 0.16, 0.08), glassMat);
    glass.position.z = 0.08;
    glass.userData.noEdges = true;
    wg.add(glass);

    // 2x2-Sprossenkreuz
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, h - 0.14, 0.04), frameWhiteMat);
    vBar.position.z = 0.125;
    vBar.userData.noEdges = true;
    wg.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.05, 0.04), frameWhiteMat);
    hBar.position.z = 0.125;
    hBar.userData.noEdges = true;
    wg.add(hBar);

    if (hasShutters) {
      const shW = w * 0.46;
      const shH = h - 0.04;
      [-1, 1].forEach((side) => {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(shW, shH, 0.06), shutterRedMat);
        sh.position.set(side * (w / 2 + shW / 2 + 0.02), 0, 0.08);
        sh.rotation.y = -side * 0.18;
        sh.userData.noEdges = true;
        wg.add(sh);

        // Zwei dezente dunkle Winkelbänder / Beschläge
        [-shH * 0.28, shH * 0.28].forEach((hy) => {
          const strap = new THREE.Mesh(new THREE.BoxGeometry(shW * 0.72, 0.04, 0.02), darkMetalMat);
          strap.position.set(side * (w / 2 + shW / 2 + 0.02), hy, 0.115);
          strap.rotation.y = -side * 0.18;
          strap.userData.noEdges = true;
          wg.add(strap);
        });
      });
    }

    g.add(wg);
  }

  // Versetzte Fenster über 3 Ebenen (West/NW zur Kapelle bleibt fensterlos!)
  // Oberste Ebene (y = 8.45 m): 3 große 2x2-Fenster mit roten Klappläden (SSW, OSO, NO)
  addTowerWindow(-22, 8.45, 1.05, 1.15, true);
  addTowerWindow(72, 8.45, 1.05, 1.15, true);
  addTowerWindow(145, 8.45, 1.05, 1.15, true);

  // Obere Mittelebene (y = 5.65 m): 2 kleinere versetzte Fenster (SW/SSW, SO)
  addTowerWindow(-38, 5.65, 0.78, 0.96, true);
  addTowerWindow(45, 5.65, 0.78, 0.96, true);

  // Untere Mittelebene (y = 3.15 m): 1 kleines Fenster (Süd/SSO) + 1 Schießscharte (NO/Ost)
  addTowerWindow(8, 3.15, 0.72, 0.9, true);

  const slitTheta = THREE.MathUtils.degToRad(125);
  const slitR = 3.05 - (3.15 / 10.2) * 0.1;
  const slitGroup = new THREE.Group();
  slitGroup.position.set(Math.sin(slitTheta) * slitR, 3.15, Math.cos(slitTheta) * slitR);
  slitGroup.rotation.y = slitTheta;
  const slitFrame = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.28, 0.12), shutterRedMat);
  slitFrame.position.z = 0.03;
  slitFrame.userData.noEdges = true;
  slitGroup.add(slitFrame);
  const slitInner = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.08), darkMetalMat);
  slitInner.position.z = 0.075;
  slitInner.userData.noEdges = true;
  slitGroup.add(slitInner);
  g.add(slitGroup);

  // 6. Ebenerdige, dunkel zurückgesetzte Rechtecktür auf der SSO-Seite (theta = +22°)
  const doorTheta = THREE.MathUtils.degToRad(22);
  const doorGroup = new THREE.Group();
  doorGroup.position.set(Math.sin(doorTheta) * 3.02, 0, Math.cos(doorTheta) * 3.02);
  doorGroup.rotation.y = doorTheta;
  const doorSurround = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.28, 0.18), plinthStoneMat);
  doorSurround.position.set(0, 1.14, 0.02);
  doorSurround.userData.noEdges = true;
  doorGroup.add(doorSurround);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.15, 0.14), woodDoorMat);
  doorPanel.position.set(0, 1.075, 0.09);
  doorPanel.userData.noEdges = true;
  doorGroup.add(doorPanel);
  g.add(doorGroup);

  // 7. Mittelalterlicher Stadtmauer-Rest / Böschungsstumpf an der O/NO-Seite (bis y = -1.8)
  const wallStub = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.0, 0.95), plinthStoneMat);
  wallStub.position.set(3.4, 0.2, -1.15);
  wallStub.rotation.y = 0.35;
  g.add(wallStub);

  const wallCoping = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.24, 1.02), mossStoneMat);
  wallCoping.position.set(3.4, 2.28, -1.15);
  wallCoping.rotation.y = 0.35;
  g.add(wallCoping);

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
    x: 125.12,
    z: 16.2,
    rotYDeg: 347,
    scale: [1.11, 1.0, 1.14],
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
    scale: [1.15, 1.15, 1.15],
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
    x: -177.48,
    z: -131.52,
    rotYDeg: 69,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 17,
    build: buildPolizeirevierLeutkirch
  },
  lod2_288: {
    name: 'Stadtvilla 1908 (Bahnhofstraße 5)',
    x: -137.0,
    z: -143.8,
    rotYDeg: 17.3,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 15,
    build: buildStadtvilla1908Lod2288
  },
  lod2_814: {
    name: 'Brauerei-Gasthof zum Mohren (Wangener Straße 1)',
    x: 154.5,
    z: 80.2,
    rotYDeg: -26.7,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 18,
    build: buildGasthofMohrenLod2814
  },
  lod2_542: {
    name: 'Marktstraße 5 (Notz Uhren & Schmuck)',
    x: 126.2,
    z: -25.4,
    rotYDeg: 15.6,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 8,
    build: buildMarktstrasse5Lod2542
  },
  lod2_478: {
    name: 'Pfefferbergweg 3',
    x: 173.0,
    z: -331.2,
    rotYDeg: 14.5,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 9,
    build: buildPfefferbergweg3Lod2478
  },
  lod2_810: {
    name: 'Poststraße 8 (Jugendhaus Leutkirch)',
    x: 3.7,
    z: 34.0,
    rotYDeg: -40.3,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 12,
    build: buildJugendhausLod2810
  },
  lod2_626: {
    name: 'Künkelinstraße 9 (ALDI SÜD)',
    x: 224.8,
    z: 432.9,
    rotYDeg: -21.8,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 28,
    build: buildAldiSuedLod2626
  },
  lod2_014: {
    name: 'Bahnhof Leutkirch (Bürgerbahnhof)',
    x: -447.8,
    z: -81.6,
    rotYDeg: 113.0,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 22,
    build: buildBahnhofLeutkirchLod2014
  },
  hero_bockturm: {
    name: 'Bockturm',
    x: 202.0,
    z: -211.4,
    rotYDeg: 14,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 6,
    build: buildBockturmHero
  },
  lod2_284: {
    name: 'Untere Grabenstraße 28 (Kaffee- & Teehaus Harr)',
    x: -11.2,
    z: -231.4,
    rotYDeg: -124,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 12,
    build: buildUntereGrabenstr28Lod2284
  },
  hero_kornhaus: {
    name: 'Kornhaus (Stadtbibliothek)',
    x: 109.6,
    z: -174.75,
    rotYDeg: 290,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 12,
    build: buildKornhausHero
  },
  lod2_119: {
    name: 'Bachstraße 6 (Kunstschule Sauterleute)',
    x: 110.4,
    z: -151.0,
    rotYDeg: 290.5,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 11,
    build: buildBachstrasse6Lod2119
  },
  lod2_234: {
    name: 'Bachstraße 7 (König Keramik)',
    x: 101.9,
    z: -112.3,
    rotYDeg: 112.0,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 10,
    build: buildBachstrasse7Lod2234
  },
  hero_dreifaltigkeitskirche: {
    name: 'Evang. Dreifaltigkeitskirche',
    x: 13.2,
    z: -89.1,
    rotYDeg: 27,
    scale: [1.15, 1.15, 1.15],
    keepOutRadius: 15,
    build: buildDreifaltigkeitskircheHero
  },
  hero_st_martin: {
    name: 'Kath. Pfarrkirche St. Martin',
    x: 208.0,
    z: -46.2,
    rotYDeg: 288,
    scale: [1.05, 1.05, 1.05],
    keepOutRadius: 20,
    build: buildStMartinHero
  },
  hero_pulverturm: {
    name: 'Pulverturm',
    x: 263.5,
    z: -23.1,
    rotYDeg: 0,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 7,
    build: buildPulverturmHero
  },
  lod2_b_1691: {
    name: 'Isnyer Straße 3 (Allgäuer Einhaus)',
    x: 388.4,
    z: 155.1,
    rotYDeg: 0,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 12,
    build: buildIsnyerStrasse3Lod2_1691
  },
  lod2_b_1776: {
    name: 'Hoherbergweg 1 (Modernes Holzdach-Wohnhaus)',
    x: 315.8,
    z: 72.7,
    rotYDeg: 0,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 10,
    build: buildHoherbergweg1Lod2_1776
  },
  lod2_b_1958: {
    name: 'Kornhausstraße 2 (Steinig Eckhaus)',
    x: 130.4,
    z: -207.0,
    rotYDeg: 0,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 15,
    build: buildKornhausstrasse2Lod2_1958
  },
  lod2_b_1950: {
    name: 'Kornhausstraße 6 (Goldene Krone)',
    x: 102.4,
    z: -206.5,
    rotYDeg: 0,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 16,
    build: buildGoldeneKroneLod2_1950
  },
  lod2_b_1883: {
    name: 'Bachstraße 10 (Kino Centraltheater)',
    x: 91.7,
    z: -242.3,
    rotYDeg: 0,
    scale: [1.0, 1.0, 1.0],
    keepOutRadius: 12,
    build: buildKinoCentraltheaterLod2_1883
  }
};

/**
 * Individuelles Low-Poly-Modell für „lod2_b_1691“ (Isnyer Straße 3, Leutkirch im Allgäu):
 * - Rekonstruiert anhand von Google Street View (47.823732, 10.027249) & LoD2-Grundriss
 * - Traditionelles Allgäuer Einhaus (Wohnteil links/Ost + Scheunen-/Werkstattteil rechts/West)
 *   + leicht abgesetzter Ost-Anbau (3,6 × 5,9 m) mit wärmerem Terrakotta-Dach & Solarmodul
 * - Fassade: glatter elfenbeinweißer Putz, niedriger grauer Sockel, abgetrepptes Stuck-Gesims
 * - Wohnteil: OG mit 3 Fenstern & himmelblauen Klappläden, EG mit Fenster + schmalem
 *   Treppenhausfenster, zurückgesetzte Haustür mit dünnem Vordach, Hausnummer „3“ & Laterne
 * - Scheunenteil: hohes weinrotes/ochsenblutrotes Doppel-Scheunentor mit halbrundem Lichtausschnitt
 *   & gelbem Schild, kleines dunkles Quadratfenster mit Fensterbank, seitliche Nebentür („3/1“)
 * - Dach: dunkelrotbraunes Satteldach mit sichtbaren Sparrenköpfen, kleinem Dachflächenfenster
 *   und 3 Blitzableiter-Spitzen auf dem First
 */
function buildIsnyerStrasse3Lod2_1691({ config, edgeMaterial }) {
  const root = new THREE.Group();
  root.name = 'Custom_lod2_b_1691_IsnyerStr3';

  // Innengruppe um +90° gedreht (81,4° statt -8,6°), damit die Hauptfassade nach Westen zur Isnyer Straße zeigt
  const g = new THREE.Group();
  g.rotation.y = THREE.MathUtils.degToRad(81.4);
  root.add(g);

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plasterMat = matte('#EAE6DD');
  const plinthMat = matte('#858A8E');
  const trimWhiteMat = matte('#F2EFE8');
  const sillMat = matte('#B6B8BA');
  const roofMainMat = matte('#6E352B');
  const roofExtMat = matte('#A8543C');
  const timberDarkMat = matte('#4A3326');
  const gutterMat = matte('#4E5358');
  const shutterBlueMat = matte('#5F87A8');
  const winFrameMat = matte('#F4F3EE');
  const winGlassMat = matte('#2C3B48');
  const barnDoorMat = matte('#7D3439');
  const barnDoorTrimMat = matte('#5C2227');
  const signYellowMat = matte('#E5B82C');
  const doorDarkMat = matte('#2E2522');
  const solarMat = matte('#243447', { roughness: 0.35, metalness: 0.35 });

  // Hauptbau-Abmessungen (W=12.1 m entlang X, D=8.4 m entlang Z, Einhaus-Mitte leicht nach West)
  const mainX = -1.6;
  const W = 12.1;
  const D = 8.4;
  const hw = W * 0.5;
  const hd = D * 0.5;
  const plinthH = 0.55;
  const wallH = 6.2;
  const ridgeH = 10.65;

  function addEdges(mesh) {
    if (!edgeMaterial || !mesh.geometry) return;
    const eg = new THREE.EdgesGeometry(mesh.geometry, config.colors.edgeThresholdDeg || 28);
    mesh.add(new THREE.LineSegments(eg, edgeMaterial));
  }

  function makeGableRoof(spanX, spanZ, eaveY, topY, overhangX, overhangZ, mat) {
    const x0 = -spanX * 0.5 - overhangX;
    const x1 = spanX * 0.5 + overhangX;
    const z0 = -spanZ * 0.5 - overhangZ;
    const z1 = spanZ * 0.5 + overhangZ;
    const verts = new Float32Array([
      // Nordseite (-Z)
      x0, eaveY, z0,  x1, eaveY, z0,  x1, topY, 0,
      x0, eaveY, z0,  x1, topY, 0,    x0, topY, 0,
      // Südseite (+Z)
      x1, eaveY, z1,  x0, eaveY, z1,  x0, topY, 0,
      x1, eaveY, z1,  x0, topY, 0,    x1, topY, 0
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.material.side = THREE.DoubleSide;
    m.castShadow = true;
    m.receiveShadow = true;
    addEdges(m);
    return m;
  }

  function makeGableWall(xPos, spanZ, baseY, topY, mat) {
    const hz = spanZ * 0.5;
    const verts = new Float32Array([
      0, baseY, -hz,  0, baseY, hz,  0, topY, 0
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.material.side = THREE.DoubleSide;
    m.position.x = xPos;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // 1. Hauptbaukörper (Wohnteil + Scheunenteil)
  const mainGroup = new THREE.Group();
  mainGroup.position.x = mainX;
  g.add(mainGroup);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, plinthH, D + 0.08), plinthMat);
  plinth.position.y = plinthH * 0.5;
  plinth.receiveShadow = true;
  mainGroup.add(plinth);

  const body = new THREE.Mesh(new THREE.BoxGeometry(W, wallH - plinthH, D), plasterMat);
  body.position.y = plinthH + (wallH - plinthH) * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  addEdges(body);
  mainGroup.add(body);

  // Giebeldreiecke West & Ost
  mainGroup.add(makeGableWall(-hw, D, wallH, ridgeH, plasterMat));
  mainGroup.add(makeGableWall(hw, D, wallH, ridgeH, plasterMat));

  // Dunkelrotbraunes Satteldach
  const mainRoof = makeGableRoof(W, D, wallH - 0.12, ridgeH, 0.35, 0.58, roofMainMat);
  mainGroup.add(mainRoof);

  // Sichtbare dunkle Sparrenköpfe + Regenrinne entlang der Nord-/Straßentraufe (-Z)
  const rafterCount = 12;
  for (let i = 0; i < rafterCount; i++) {
    const rx = -hw + 0.35 + (i / (rafterCount - 1)) * (W - 0.7);
    const raf = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.55), timberDarkMat);
    raf.position.set(rx, wallH - 0.18, -hd - 0.25);
    mainGroup.add(raf);
    const rafS = raf.clone();
    rafS.position.z = hd + 0.25;
    mainGroup.add(rafS);
  }
  const gutter = new THREE.Mesh(new THREE.BoxGeometry(W + 0.7, 0.12, 0.12), gutterMat);
  gutter.position.set(0, wallH - 0.15, -hd - 0.56);
  mainGroup.add(gutter);
  const downspout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, wallH, 6), gutterMat);
  downspout.position.set(-hw + 0.06, wallH * 0.5, -hd - 0.12);
  mainGroup.add(downspout);

  // Kleines Dachflächenfenster über dem Wohnteil (links = +X auf -Z-Fassade)
  const skylight = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.95), winGlassMat);
  skylight.position.set(2.8, wallH + 2.15, -2.05);
  skylight.rotation.x = Math.atan2(ridgeH - wallH, hd);
  mainGroup.add(skylight);

  // 3 Blitzableiter-Spitzen auf dem First
  [-4.1, -0.4, 3.6].forEach((fx, idx) => {
    const hFin = idx === 0 ? 1.45 : 0.82;
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, hFin, 6), gutterMat);
    fin.position.set(fx, ridgeH + hFin * 0.5 - 0.05, 0);
    mainGroup.add(fin);
  });

  // Abgetrepptes weißes Stuck-Gesims unter der Traufe zwischen Wohnteil (+X) und Scheunenteil (-X)
  for (let s = 0; s < 5; s++) {
    const sw = 0.24 + s * 0.16;
    const corbel = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.14, 0.26), trimWhiteMat);
    corbel.position.set(0.95, wallH - 0.85 + s * 0.15, -hd - 0.12);
    mainGroup.add(corbel);
  }

  // Hilfsfunktion: Fenster mit weißem Rahmen & himmelblauen Klappläden an -Z (Straßenseite)
  function addShutteredWindow(x, y, z, w = 1.02, h = 1.28, withShutters = true, rotY = Math.PI) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.12), winFrameMat);
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, h - 0.08, 0.14), winGlassMat);
    glass.position.z = 0.01;
    wg.add(glass);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.15), winFrameMat);
    mullion.position.z = 0.015;
    wg.add(mullion);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.09, 0.2), sillMat);
    sill.position.set(0, -h * 0.5 - 0.06, 0.05);
    wg.add(sill);
    if (withShutters) {
      const shW = w * 0.44;
      [-1, 1].forEach((side) => {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(shW, h + 0.04, 0.07), shutterBlueMat);
        sh.position.set(side * (w * 0.5 + shW * 0.5 + 0.08), 0, 0.05);
        wg.add(sh);
      });
    }
    mainGroup.add(wg);
  }

  // === NORD- / STRASSENSEITE (-Z): links (+X) Wohnteil, rechts (-X) Scheunenteil ===
  // Wohnteil OG: 3 Fenster mit himmelblauen Läden (engeres Paar links + eins über Eingang)
  addShutteredWindow(5.05, 4.35, -hd, 0.96, 1.24, true, Math.PI);
  addShutteredWindow(3.55, 4.35, -hd, 0.96, 1.24, true, Math.PI);
  addShutteredWindow(1.85, 4.35, -hd, 1.02, 1.28, true, Math.PI);

  // Wohnteil EG: 1 Fenster mit blauen Läden + 1 schmales Treppenhausfenster links neben Eingang
  addShutteredWindow(4.05, 1.95, -hd, 1.02, 1.24, true, Math.PI);
  addShutteredWindow(2.90, 1.92, -hd, 0.48, 1.18, true, Math.PI);

  // Haustür zurückgesetzt + flaches Vordach + Hausnummer „3“
  const entryRecess = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.25, 0.28), doorDarkMat);
  entryRecess.position.set(1.75, 1.12, -hd + 0.04);
  mainGroup.add(entryRecess);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.09, 0.85), trimWhiteMat);
  canopy.position.set(1.75, 2.48, -hd - 0.36);
  canopy.castShadow = true;
  mainGroup.add(canopy);
  const numPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.05), trimWhiteMat);
  numPlaque.position.set(2.55, 2.25, -hd - 0.02);
  mainGroup.add(numPlaque);

  // Scheunenteil: hohes weinrotes Doppel-Scheunentor + halbrundes Lichtfeld + gelbes Schild
  const barnW = 3.25;
  const barnH = 3.55;
  const barnX = -1.05;
  const barnReveal = new THREE.Mesh(new THREE.BoxGeometry(barnW + 0.28, barnH + 0.22, 0.14), sillMat);
  barnReveal.position.set(barnX, barnH * 0.5 + 0.06, -hd - 0.02);
  mainGroup.add(barnReveal);
  const barnDoor = new THREE.Mesh(new THREE.BoxGeometry(barnW, barnH, 0.12), barnDoorMat);
  barnDoor.position.set(barnX, barnH * 0.5 + 0.04, -hd - 0.05);
  mainGroup.add(barnDoor);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.06, barnH, 0.14), barnDoorTrimMat);
  seam.position.set(barnX, barnH * 0.5 + 0.04, -hd - 0.06);
  mainGroup.add(seam);
  const halfLight = new THREE.Mesh(new THREE.CircleGeometry(0.2, 10, 0, Math.PI), winFrameMat);
  halfLight.rotation.y = Math.PI;
  halfLight.position.set(barnX + 0.26, 2.28, -hd - 0.12);
  mainGroup.add(halfLight);
  const warnSign = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.04), signYellowMat);
  warnSign.position.set(barnX, 1.82, -hd - 0.12);
  mainGroup.add(warnSign);

  // Kleines dunkles Quadratfenster rechts neben dem Scheunentor
  const sqWin = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.12), winGlassMat);
  sqWin.position.set(-3.45, 2.02, -hd - 0.02);
  mainGroup.add(sqWin);
  const sqSill = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.1, 0.2), sillMat);
  sqSill.position.set(-3.45, 1.54, -hd - 0.06);
  mainGroup.add(sqSill);

  // Seitliche Nebentür ganz rechts („3/1“)
  const sideDoor = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.15, 0.12), barnDoorMat);
  sideDoor.position.set(-5.2, 1.12, -hd - 0.03);
  mainGroup.add(sideDoor);
  const plaque31 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.04), signYellowMat);
  plaque31.position.set(-5.8, 1.8, -hd - 0.03);
  mainGroup.add(plaque31);

  // Rückseite (+Z): dezente Wohnfenster für Rundum-Stimmigkeit
  addShutteredWindow(3.8, 4.35, hd, 1.0, 1.24, true, 0);
  addShutteredWindow(1.8, 4.35, hd, 1.0, 1.24, true, 0);
  addShutteredWindow(3.2, 1.95, hd, 1.0, 1.24, true, 0);

  // 2. Ost-Anbau (3,6 × 5,9 m) mit wärmerem Terrakotta-Satteldach & Solarmodul
  const extW = 3.6;
  const extD = 5.9;
  const extWallH = 5.2;
  const extRidgeH = 7.95;
  const extGroup = new THREE.Group();
  extGroup.position.set(mainX + hw + extW * 0.5 - 0.15, 0, 0.25);
  g.add(extGroup);

  const extPlinth = new THREE.Mesh(new THREE.BoxGeometry(extW + 0.06, plinthH, extD + 0.06), plinthMat);
  extPlinth.position.y = plinthH * 0.5;
  extGroup.add(extPlinth);

  const extBody = new THREE.Mesh(new THREE.BoxGeometry(extW, extWallH - plinthH, extD), plasterMat);
  extBody.position.y = plinthH + (extWallH - plinthH) * 0.5;
  extBody.castShadow = true;
  extBody.receiveShadow = true;
  addEdges(extBody);
  extGroup.add(extBody);

  extGroup.add(makeGableWall(extW * 0.5, extD, extWallH, extRidgeH, plasterMat));
  const extRoof = makeGableRoof(extW, extD, extWallH - 0.1, extRidgeH, 0.28, 0.42, roofExtMat);
  extGroup.add(extRoof);

  // Kleines dunkles Solar-/Dachfenster auf dem Ost-Anbau
  const solar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 1.1), solarMat);
  solar.position.set(0.2, extWallH + 1.4, 1.35);
  solar.rotation.x = -Math.atan2(extRidgeH - extWallH, extD * 0.5);
  extGroup.add(solar);

  // Kleiner Vorgarten-Busch links am Wohnteil (wie auf Street View)
  const hedge = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.2, 0),
    matte('#4F7A44', { flatShading: true })
  );
  hedge.scale.set(1.25, 1.15, 0.85);
  hedge.position.set(mainX + 5.75, 1.1, -hd - 1.15);
  hedge.castShadow = true;
  g.add(hedge);

  return root;
}

/**
 * Prozedurale Textur für die vertikale, naturbelassene Holzschalung (2. OG Hoherbergweg 1).
 */
function createWeatheredVerticalWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9D9385';
  ctx.fillRect(0, 0, 256, 256);

  const boards = 24;
  const bw = 256 / boards;
  const shades = ['#A79C8D', '#998E7F', '#B0A698', '#8F8578', '#A29788', '#958C7F'];
  for (let i = 0; i < boards; i++) {
    ctx.fillStyle = shades[i % shades.length];
    ctx.fillRect(i * bw, 0, bw - 1.5, 256);
    ctx.fillStyle = 'rgba(58, 52, 44, 0.32)';
    ctx.fillRect(i * bw + bw - 1.5, 0, 1.5, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Prozedurale Textur für den silbergrauen Raffstore (2. OG SSE-Fassade Hoherbergweg 1).
 */
function createRaffstoreTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7F868C';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 6) {
    ctx.fillStyle = '#C8CFD6';
    ctx.fillRect(0, y, 128, 3);
    ctx.fillStyle = '#5F666C';
    ctx.fillRect(0, y + 3, 128, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_b_1776“ (Hoherbergweg 1 / 3, Leutkirch im Allgäu):
 * - Rekonstruiert anhand von Google Street View (47.824482, 10.026293) & LoD2-Grundriss
 * - Modernes, turmartiges 3-geschossiges Wohnhaus (6,0 × 10,5 m, H = 10,1 m)
 * - EG & 1. OG: glatter reinweißer Putz; 2. OG: vertikale naturbelassene Holzschalung
 * - Flach geneigtes Pult-/Flachdach mit überstehendem silbergrauem Metall-Ortgang, Kiesfläche & Dachmast
 * - SSE-Hauptfassade (+Z): 2×2 weiße Doppelfenster (EG & 1. OG) + breites Raffstore-Fenster im 2. OG
 * - WSW-Fassade (-X): 1 Doppelfenster im 1. OG + orange-rote Terrassen-Markise mit blau-weißem Volant
 * - ENE-Fassade (+X): offenes Flachdach-Carport mit Holz-Untersicht & schlanken Pfosten
 * - Kalkstein-Stützmauer-Akzent & Gabionen-Korb an der SW-Ecke
 */
function buildHoherbergweg1Lod2_1776({ config, edgeMaterial }) {
  const root = new THREE.Group();
  root.name = 'Custom_lod2_b_1776_Hoherbergweg1';

  // Innengruppe an reale LoD2-Flucht (+38,1°) drehen, sodass bei rotYDeg = 0 exakt bündig
  // (+Z -> SSE zur Kreuzung/Schotterplatz, +X -> ENE zum Hoherbergweg)
  const g = new THREE.Group();
  g.rotation.y = THREE.MathUtils.degToRad(38.1);
  root.add(g);

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const whitePlasterMat = matte('#F4F3EE');
  const woodMat = new THREE.MeshStandardMaterial({
    map: createWeatheredVerticalWoodTexture(),
    roughness: 0.90,
    metalness: 0.02
  });
  const woodSoffitMat = matte('#BFA98B');
  const fasciaMetalMat = matte('#BDC3C9', { roughness: 0.55, metalness: 0.25 });
  const roofGravelMat = matte('#CFC6B5');
  const winFrameMat = matte('#F8F7F4');
  const winGlassMat = matte('#2C3B48');
  const raffstoreMat = new THREE.MeshStandardMaterial({
    map: createRaffstoreTexture(),
    roughness: 0.55,
    metalness: 0.25
  });
  const awningOrangeMat = matte('#D95A38');
  const awningBlueMat = matte('#3B6EA5');
  const stoneWallMat = matte('#CFC6B4');
  const gabionMat = matte('#8F8B82');
  const mastMat = matte('#D4DAE0', { roughness: 0.45, metalness: 0.35 });

  function addEdges(mesh) {
    if (!edgeMaterial || !mesh.geometry) return;
    const eg = new THREE.EdgesGeometry(mesh.geometry, config.colors.edgeThresholdDeg || 28);
    mesh.add(new THREE.LineSegments(eg, edgeMaterial));
  }

  const W = 6.0;    // X (ENE <-> WSW)
  const D = 10.5;   // Z (NNW <-> SSE)
  const hw = W * 0.5;
  const hd = D * 0.5;
  const lowerH = 6.2;   // EG + 1. OG (weißer Putz)
  const upperH = 3.45;  // 2. OG (vertikale Holzschalung)
  const roofBaseY = lowerH + upperH; // 9.65 m

  // 1. Weiß verputzte Untergeschosse (EG + 1. OG)
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(W, lowerH, D), whitePlasterMat);
  lowerBody.position.y = lowerH * 0.5;
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  addEdges(lowerBody);
  g.add(lowerBody);

  // 2. Holzverschaltes Obergeschoss (2. OG)
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(W, upperH, D), woodMat);
  upperBody.position.y = lowerH + upperH * 0.5;
  upperBody.castShadow = true;
  upperBody.receiveShadow = true;
  addEdges(upperBody);
  g.add(upperBody);

  // 3. Flach geneigtes Pult-/Flachdach mit rundum silbergrauem Metall-Ortgang & Kiesfläche
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, roofBaseY + 0.14, 0);
  roofGroup.rotation.z = THREE.MathUtils.degToRad(3.2); // steigt sanft von ENE (+X) nach WSW (-X)
  g.add(roofGroup);

  const roofOver = 0.52;
  const roofPlate = new THREE.Mesh(
    new THREE.BoxGeometry(W + roofOver * 2, 0.28, D + roofOver * 2),
    fasciaMetalMat
  );
  roofPlate.castShadow = true;
  roofPlate.receiveShadow = true;
  addEdges(roofPlate);
  roofGroup.add(roofPlate);

  const roofTop = new THREE.Mesh(
    new THREE.BoxGeometry(W + roofOver * 2 - 0.35, 0.08, D + roofOver * 2 - 0.35),
    roofGravelMat
  );
  roofTop.position.y = 0.14;
  roofTop.receiveShadow = true;
  roofGroup.add(roofTop);

  // Dunkle kleine Dachlüftungskappe
  const vent = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.26, 0.45), matte('#4A5056'));
  vent.position.set(-0.9, 0.29, -0.6);
  roofGroup.add(vent);

  // Schlanker weiß-grauer Dachmast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 2.35, 6), mastMat);
  mast.position.set(0.35, 1.3, 2.4);
  roofGroup.add(mast);

  // Hilfsfunktion: weißes Doppelfenster mit Mittelpfosten
  function addDoubleWindow(x, y, z, rotY, w = 1.18, h = 1.12) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.1), winFrameMat);
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, h - 0.08, 0.12), winGlassMat);
    glass.position.z = 0.01;
    wg.add(glass);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.13), winFrameMat);
    mullion.position.z = 0.015;
    wg.add(mullion);
    g.add(wg);
  }

  // === SSE-Hauptfassade (+Z): 2×2 weiße Doppelfenster + breites Raffstore-Fenster ===
  // EG
  addDoubleWindow(-1.35, 1.95, hd, 0, 1.18, 1.14);
  addDoubleWindow(1.25, 1.95, hd, 0, 1.18, 1.14);
  // 1. OG
  addDoubleWindow(-1.35, 4.55, hd, 0, 1.18, 1.14);
  addDoubleWindow(1.25, 4.55, hd, 0, 1.18, 1.14);
  // 2. OG: breites mittiges Raffstore-Fenster
  const raffW = 3.1;
  const raffH = 2.05;
  const raffFrame = new THREE.Mesh(new THREE.BoxGeometry(raffW + 0.16, raffH + 0.16, 0.12), fasciaMetalMat);
  raffFrame.position.set(0, 7.85, hd + 0.02);
  g.add(raffFrame);
  const raffScreen = new THREE.Mesh(new THREE.BoxGeometry(raffW, raffH, 0.14), raffstoreMat);
  raffScreen.position.set(0, 7.85, hd + 0.04);
  g.add(raffScreen);

  // === WSW-Fassade (-X): 1 Doppelfenster im 1. OG + orange-rote Terrassen-Markise ===
  addDoubleWindow(-hw, 4.55, 2.8, -Math.PI / 2, 1.18, 1.12);
  // Orange-rote Markise mit blau-weißem Volant im EG
  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 3.3), awningOrangeMat);
  awning.position.set(-hw - 0.72, 2.85, 2.1);
  awning.rotation.z = THREE.MathUtils.degToRad(14);
  awning.castShadow = true;
  g.add(awning);
  const valance = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 3.3), awningBlueMat);
  valance.position.set(-hw - 1.46, 2.55, 2.1);
  g.add(valance);

  // === ENE-Fassade (+X, Hoherbergweg): offenes Flachdach-Carport ===
  const cpW = 3.2;
  const cpD = 5.4;
  const cpH = 2.95;
  const cpGroup = new THREE.Group();
  cpGroup.position.set(hw + cpW * 0.5 - 0.05, 0, -0.4);
  g.add(cpGroup);

  const cpRoof = new THREE.Mesh(new THREE.BoxGeometry(cpW, 0.24, cpD), fasciaMetalMat);
  cpRoof.position.y = cpH;
  cpRoof.castShadow = true;
  cpRoof.receiveShadow = true;
  addEdges(cpRoof);
  cpGroup.add(cpRoof);

  const cpSoffit = new THREE.Mesh(new THREE.BoxGeometry(cpW - 0.14, 0.06, cpD - 0.14), woodSoffitMat);
  cpSoffit.position.y = cpH - 0.12;
  cpGroup.add(cpSoffit);

  // Schlanke Stützpfosten am äußeren Rand des Carports
  [-cpD * 0.5 + 0.22, 0, cpD * 0.5 - 0.22].forEach((pz) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, cpH, 0.14), fasciaMetalMat);
    post.position.set(cpW * 0.5 - 0.18, cpH * 0.5, pz);
    post.castShadow = true;
    cpGroup.add(post);
  });

  // Dezente Kalkstein-Terrassenkante & Gabionen-Korb an der Südwestecke (Street-View-Charakteristik)
  const terraceWall = new THREE.Mesh(new THREE.BoxGeometry(W + 2.4, 0.9, 0.65), stoneWallMat);
  terraceWall.position.set(0.2, 0.45, hd + 1.2);
  terraceWall.receiveShadow = true;
  addEdges(terraceWall);
  g.add(terraceWall);

  const gabion = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 0.45), gabionMat);
  gabion.position.set(-2.2, 0.675, hd + 0.85);
  gabion.castShadow = true;
  addEdges(gabion);
  g.add(gabion);

  return root;
}

/**
 * Textur für das linke Schaufenster (ULLA'S TATTOO) an der Kornhausstraße 2.
 */
function createUllasTattooWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#384B5C');
  grad.addColorStop(1, '#222F3A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  // Dezente Reflexionsstreifen
  ctx.fillStyle = 'rgba(220,235,248,0.12)';
  ctx.beginPath();
  ctx.moveTo(40, 0); ctx.lineTo(130, 0); ctx.lineTo(70, 256); ctx.lineTo(-10, 256);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(220,235,248,0.08)';
  ctx.beginPath();
  ctx.moveTo(310, 0); ctx.lineTo(360, 0); ctx.lineTo(290, 256); ctx.lineTo(240, 256);
  ctx.closePath(); ctx.fill();
  // Weißer Mittelpfosten
  ctx.fillStyle = '#D5D8DC';
  ctx.fillRect(251, 0, 10, 256);
  // Weißer Schriftzug "ULLA'S TATTOO"
  ctx.fillStyle = '#F2F4F7';
  ctx.font = '700 28px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText("ULLA'S TATTOO", 128, 128);
  ctx.fillText("ULLA'S TATTOO", 384, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Textur für das Apollo-Schild (weißer Grund, blauer Schriftzug, roter Akzent).
 */
function createApolloSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#F2F4F7';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#1D5CA4';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#1D5CA4';
  ctx.font = '800 34px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Apollo', 112, 34);
  // Rotes Punkt-/Augen-Icon rechts
  ctx.fillStyle = '#D13B34';
  ctx.beginPath();
  ctx.arc(204, 32, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F2F4F7';
  ctx.beginPath();
  ctx.arc(204, 32, 5, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_b_1958“ (Steinig Eckhaus – Kornhausstraße 2, Leutkirch im Allgäu):
 * - Rekonstruiert anhand von Google Street View (47.827020, 10.023867, Sept. 2023) & LoD2-Grundriss
 * - Lokales +Z = SSW (Kornhausstraße, Giebelseite), +X = ENE (Marktstraße, Traufseite),
 *   -Z = NNW (hellgrauer Nordgiebel), -X = WSW (Anschluss an Kornhausstraße 4 mit Efeu-Naht)
 * - Pastell-/buttergelber Putz, dunkelgraues Metall-Gurtgesims über dem EG, steiles Terrakotta-Satteldach
 * - Weiße Fensterrahmen mit offenen schieferblauen Klappläden & Blumenkästen im 1. OG
 */
function buildKornhausstrasse2Lod2_1958({ config, edgeMaterial }) {
  const root = new THREE.Group();
  root.name = 'Custom_lod2_b_1958_Kornhausstrasse2';

  const g = new THREE.Group();
  // Exakte LoD2-Kantenrichtung (17.2°), damit rotYDeg: 0 bündig auf dem Grundriss sitzt
  g.rotation.y = THREE.MathUtils.degToRad(17.2);
  root.add(g);

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plinthMat = matte('#A9AAA4');
  const stuccoMat = matte('#ECD99E');
  const northGableMat = matte('#C8C9C4');
  const corniceMat = matte('#50565D');
  const roofMat = matte('#9D4F3B');
  const vergeMat = matte('#8B4433');
  const soffitMat = matte('#F2F1EC');
  const gutterMat = matte('#7B3E31');
  const frameWhiteMat = matte('#F5F4F0');
  const frameDarkMat = matte('#4C5258');
  const sillMat = matte('#B8B9B3');
  const glassMat = matte('#2A3945');
  const frostedGlassMat = matte('#9DAAB2');
  const shutterMat = matte('#4E6B84');
  const flowerBoxMat = matte('#4A3B31');
  const foliageDarkMat = matte('#2F5D2E');
  const foliageLightMat = matte('#3D7039');
  const doorDarkMat = matte('#3E3B38');
  const doorLightMat = matte('#DADBD5');
  const awningMat = matte('#EAEAE4');
  const apolloBlueMat = matte('#1D5CA4');
  const apolloRedMat = matte('#D13B34');
  const benchWoodMat = matte('#8E6743');
  const ironMat = matte('#25282C');
  const chimneyMat = matte('#B5AEA1');

  const ullasTex = createUllasTattooWindowTexture();
  const ullasMat = new THREE.MeshStandardMaterial({
    map: ullasTex,
    roughness: 0.45,
    metalness: 0.1
  });
  const apolloSignTex = createApolloSignTexture();
  const apolloSignMat = new THREE.MeshStandardMaterial({
    map: apolloSignTex,
    roughness: 0.5,
    metalness: 0.05
  });

  function addEdges(mesh) {
    if (!edgeMaterial || !mesh.geometry) return;
    const eg = new THREE.EdgesGeometry(mesh.geometry, config.colors.edgeThresholdDeg || 28);
    mesh.add(new THREE.LineSegments(eg, edgeMaterial));
  }

  const W = 15.6;   // lokales X (Kornhausstraße, Giebelseite)
  const D = 19.4;   // lokales Z (Marktstraße, Traufseite)
  const hw = W * 0.5;
  const hd = D * 0.5;
  const plinthH = 0.65;
  const eaveY = 11.15;
  const ridgeY = 19.4;
  const roofH = ridgeY - eaveY; // 8.25 m
  const bodyH = eaveY - plinthH; // 10.5 m
  const over = 0.55;

  // 1. Fundament-Schürze gegen Hangspalten
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 1.2, D + 0.06), plinthMat);
  skirt.position.y = -0.6;
  skirt.receiveShadow = true;
  g.add(skirt);

  // 2. Niedriger hellgrauer Sockel (y: 0 .. 0.65)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, plinthH, D + 0.08), plinthMat);
  plinth.position.y = plinthH * 0.5;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  addEdges(plinth);
  g.add(plinth);

  // 3. Pastellgelber Hauptkörper (EG + 1. OG + 2. OG, y: 0.65 .. 11.15)
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, D), stuccoMat);
  body.position.y = plinthH + bodyH * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  addEdges(body);
  g.add(body);

  // Schlichter hellgrauer Putz auf der freiliegenden Nordwand (oberhalb Nachbargebäude)
  const northPatch = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, bodyH * 0.45, 0.08), northGableMat);
  northPatch.position.set(0, eaveY - bodyH * 0.225, -hd - 0.03);
  g.add(northPatch);

  // 4. Durchgehendes dunkel-schiefergraues Metall-Gurtgesims über dem EG (Süd + Ost)
  const corniceS = new THREE.Mesh(new THREE.BoxGeometry(W + 0.26, 0.22, 0.34), corniceMat);
  corniceS.position.set(0.06, 3.95, hd + 0.12);
  corniceS.castShadow = true;
  addEdges(corniceS);
  g.add(corniceS);

  const corniceE = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, D + 0.26), corniceMat);
  corniceE.position.set(hw + 0.12, 3.95, 0.06);
  corniceE.castShadow = true;
  addEdges(corniceE);
  g.add(corniceE);

  // 5. Giebeldreiecke (Süd: pastellgelb, Nord: hellgrau)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-hw, 0);
  gableShape.lineTo(0, roofH - 0.06);
  gableShape.lineTo(hw, 0);
  gableShape.closePath();

  const southGableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D * 0.5, bevelEnabled: false });
  southGableGeo.computeVertexNormals();
  const southGable = new THREE.Mesh(southGableGeo, stuccoMat);
  southGable.position.set(0, eaveY, 0);
  southGable.castShadow = true;
  southGable.receiveShadow = true;
  addEdges(southGable);
  g.add(southGable);

  const northGableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D * 0.5, bevelEnabled: false });
  northGableGeo.computeVertexNormals();
  const northGable = new THREE.Mesh(northGableGeo, northGableMat);
  northGable.position.set(0, eaveY, -D * 0.5);
  northGable.castShadow = true;
  northGable.receiveShadow = true;
  addEdges(northGable);
  g.add(northGable);

  // 6. Steiles Terrakotta-Satteldach (First parallel zu lokalem Z)
  const rHalfW = hw + over;
  const rLen = D + over * 2;
  const slopeLen = Math.hypot(rHalfW, roofH);
  const slopeAng = Math.atan2(roofH, rHalfW);

  [-1, 1].forEach((side) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.18, 0.24, rLen), roofMat);
    slab.position.set(side * (rHalfW * 0.5), eaveY + roofH * 0.5 - 0.04, 0);
    slab.rotation.z = -side * slopeAng;
    slab.castShadow = true;
    slab.receiveShadow = true;
    addEdges(slab);
    g.add(slab);

    // Weiße Traufuntersicht
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(over + 0.2, 0.12, D + 0.2), soffitMat);
    soffit.position.set(side * (hw + over * 0.45), eaveY - 0.06, 0);
    g.add(soffit);

    // Rotbrauner Ortgang an Süd- & Nordgiebel
    [-1, 1].forEach((endZ) => {
      const verge = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.24, 0.3, 0.14), vergeMat);
      verge.position.set(side * (rHalfW * 0.5), eaveY + roofH * 0.5 - 0.04, endZ * (rLen * 0.5 - 0.04));
      verge.rotation.z = -side * slopeAng;
      g.add(verge);
    });
  });

  // Firstziegel-Leiste
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, rLen + 0.08), vergeMat);
  ridgeCap.position.set(0, ridgeY + 0.06, 0);
  g.add(ridgeCap);

  // Halbrunde Regenrinne & vertikales Fallrohr an der Ost-Traufe (+X, Nordende)
  const gutter = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, rLen, 8), gutterMat);
  gutter.rotation.x = Math.PI / 2;
  gutter.position.set(hw + over + 0.06, eaveY - 0.12, 0);
  g.add(gutter);

  const downspout = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, eaveY, 7), gutterMat);
  downspout.position.set(hw + 0.14, eaveY * 0.5, -hd + 0.35);
  g.add(downspout);

  // 3 flache dunkle Dachflächenfenster auf der Ost-Dachfläche (+X)
  [-5.2, -0.4, 4.4].forEach((sz) => {
    const distFromRidge = 0.48;
    const fx = rHalfW * distFromRidge;
    const fy = eaveY + roofH * (1 - distFromRidge) + 0.09;
    const sky = new THREE.Group();
    sky.position.set(fx, fy, sz);
    sky.rotation.z = -slopeAng;
    const skyFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.95), frameDarkMat);
    sky.add(skyFrame);
    const skyGlass = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.15, 0.78), glassMat);
    sky.add(skyGlass);
    g.add(sky);
  });

  // Kleiner gemauerter Schornstein nahe dem Nordfirst
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.8, 0.85), chimneyMat);
  chimney.position.set(-0.6, ridgeY + 0.55, -5.8);
  chimney.castShadow = true;
  addEdges(chimney);
  g.add(chimney);

  // Hilfsfunktion: Altstadt-Fenster mit weißen Rahmen, grauer Fensterbank, schieferblauen Klappläden & optionalem Blumenkasten
  function addAltstadtWindow(x, y, z, rotY, w, h, { flowerBox = false, shutters = true, panes = 2 } = {}) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.1), frameWhiteMat);
    frame.position.z = 0.05;
    wg.add(frame);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, h - 0.08, 0.12), glassMat);
    glass.position.z = 0.055;
    wg.add(glass);

    if (panes >= 2) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, h - 0.06, 0.14), frameWhiteMat);
      mullion.position.z = 0.06;
      wg.add(mullion);
    }
    const transom = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.06, 0.14), frameWhiteMat);
    transom.position.set(0, h * 0.18, 0.06);
    wg.add(transom);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.1, 0.22), sillMat);
    sill.position.set(0, -h * 0.5 - 0.07, 0.08);
    wg.add(sill);

    if (shutters) {
      const sw = Math.min(0.62, w * 0.46);
      [-1, 1].forEach((side) => {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(sw, h + 0.02, 0.06), shutterMat);
        sh.position.set(side * (w * 0.5 + sw * 0.5 + 0.09), 0, 0.08);
        sh.castShadow = true;
        wg.add(sh);
      });
    }

    if (flowerBox) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.24, 0.24), flowerBoxMat);
      box.position.set(0, -h * 0.5 - 0.02, 0.2);
      wg.add(box);
      for (let i = -1; i <= 1; i++) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), i === 0 ? foliageLightMat : foliageDarkMat);
        bush.position.set(i * (w * 0.28), -h * 0.5 + 0.14, 0.24);
        bush.scale.set(1.15, 0.85, 0.9);
        wg.add(bush);
      }
    }

    g.add(wg);
  }

  // === SÜDFASSADE (+Z, Kornhausstraße — Giebelseite) ===
  // EG links: Schaufenster ULLA'S TATTOO + Keller-Lüftungsgitter darunter
  const ullaFrame = new THREE.Mesh(new THREE.BoxGeometry(4.15, 2.35, 0.14), frameDarkMat);
  ullaFrame.position.set(-4.2, 2.15, hd + 0.05);
  g.add(ullaFrame);
  const ullaGlass = new THREE.Mesh(new THREE.BoxGeometry(3.9, 2.1, 0.16), ullasMat);
  ullaGlass.position.set(-4.2, 2.15, hd + 0.06);
  g.add(ullaGlass);
  const ventGrate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.52, 0.1), frameDarkMat);
  ventGrate.position.set(-4.2, 0.42, hd + 0.06);
  g.add(ventGrate);

  // EG Mitte: Tief zurückgesetzte Eingangsnische (dunkle Laibung, helle Schwelle, dunkle Tür)
  const alcoveW = 2.2;
  const alcoveH = 3.1;
  const alcoveBack = new THREE.Mesh(new THREE.BoxGeometry(alcoveW, alcoveH, 0.14), doorDarkMat);
  alcoveBack.position.set(-0.3, 1.55, hd - 0.02);
  g.add(alcoveBack);
  const alcoveReveal = new THREE.Mesh(new THREE.BoxGeometry(alcoveW + 0.22, alcoveH + 0.12, 0.28), matte('#D9C68D'));
  alcoveReveal.position.set(-0.3, 1.6, hd - 0.04);
  g.add(alcoveReveal);
  const alcoveDoor = new THREE.Mesh(new THREE.BoxGeometry(alcoveW - 0.28, alcoveH - 0.24, 0.22), doorDarkMat);
  alcoveDoor.position.set(-0.3, 1.5, hd + 0.03);
  g.add(alcoveDoor);
  const alcoveStep = new THREE.Mesh(new THREE.BoxGeometry(alcoveW + 0.2, 0.18, 0.55), sillMat);
  alcoveStep.position.set(-0.3, 0.09, hd + 0.22);
  g.add(alcoveStep);

  // EG rechts: Apollo-Schaufenster + weiße Markisenkassette + Apollo-Schild
  const apolloSFrame = new THREE.Mesh(new THREE.BoxGeometry(4.45, 2.35, 0.14), frameDarkMat);
  apolloSFrame.position.set(4.2, 2.15, hd + 0.05);
  g.add(apolloSFrame);
  const apolloSGlass = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.1, 0.16), glassMat);
  apolloSGlass.position.set(4.2, 2.15, hd + 0.06);
  g.add(apolloSGlass);
  const apolloSBand = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.36, 0.18), apolloBlueMat);
  apolloSBand.position.set(4.2, 2.96, hd + 0.07);
  g.add(apolloSBand);
  const cassetteAwning = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.24, 0.3), awningMat);
  cassetteAwning.position.set(4.2, 3.65, hd + 0.18);
  cassetteAwning.castShadow = true;
  g.add(cassetteAwning);
  const apolloSignS = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 0.08), apolloSignMat);
  apolloSignS.position.set(4.2, 3.45, hd + 0.09);
  g.add(apolloSignS);

  // 1. OG (4 Achsen mit Blumenkästen) & 2. OG (4 Achsen ohne Blumenkästen)
  [-5.2, -1.75, 1.75, 5.2].forEach((wx) => {
    addAltstadtWindow(wx, 5.65, hd, 0, 1.28, 1.48, { flowerBox: true, shutters: true });
    addAltstadtWindow(wx, 9.05, hd, 0, 1.28, 1.42, { flowerBox: false, shutters: true });
  });

  // Kleine gelb-blaue Fahnenstange neben 2. Fenster von links im 2. OG
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.8, 6), sillMat);
  flagPole.position.set(-0.35, 8.9, hd + 0.72);
  flagPole.rotation.x = THREE.MathUtils.degToRad(58);
  g.add(flagPole);
  const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 0.85), matte('#E5C33A'));
  flagCloth.position.set(-0.35, 8.85, hd + 1.05);
  flagCloth.rotation.x = THREE.MathUtils.degToRad(20);
  g.add(flagCloth);
  const flagStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.85), apolloBlueMat);
  flagStripe.position.set(-0.35, 8.65, hd + 1.05);
  flagStripe.rotation.x = THREE.MathUtils.degToRad(20);
  g.add(flagStripe);

  // DG-Giebel: 2 Fenster mit schieferblauen Klappläden + kleines oberes Dachbodenfenster
  addAltstadtWindow(-2.1, 12.8, hd, 0, 1.12, 1.28, { flowerBox: false, shutters: true });
  addAltstadtWindow(2.1, 12.8, hd, 0, 1.12, 1.28, { flowerBox: false, shutters: true });
  addAltstadtWindow(0, 15.6, hd, 0, 0.86, 0.92, { flowerBox: false, shutters: false, panes: 1 });

  // Vertikale dunkelgrüne Efeu-Säule an der SW-Ecke (Naht zu Kornhausstraße 4)
  for (let i = 0; i < 11; i++) {
    const iy = 1.0 + i * 0.98;
    const r = 0.55 + (i % 3) * 0.14;
    const ivy = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 0),
      i % 2 === 0 ? foliageDarkMat : foliageLightMat
    );
    ivy.position.set(-hw + 0.18 + (i % 2) * 0.18, iy, hd + 0.18);
    ivy.scale.set(1.15, 1.1, 0.72);
    ivy.castShadow = true;
    g.add(ivy);
  }

  // === OSTFASSADE (+X, Marktstraße — Traufseite, 5 Achsen) ===
  // EG: Langes mehrteiliges Apollo-Schaufenster (z: +2.2 .. +8.4)
  const apolloEFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.45, 6.2), frameDarkMat);
  apolloEFrame.position.set(hw + 0.05, 2.15, 5.3);
  g.add(apolloEFrame);
  const apolloEGlass = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 5.9), glassMat);
  apolloEGlass.position.set(hw + 0.06, 2.15, 5.3);
  g.add(apolloEGlass);
  const apolloEBand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 5.9), apolloBlueMat);
  apolloEBand.position.set(hw + 0.07, 3.0, 5.3);
  g.add(apolloEBand);
  // Rundes 3D-Apollo-Augen-Logo am Südende der Ostfassade
  const logoDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 14), apolloBlueMat);
  logoDisc.rotation.z = Math.PI / 2;
  logoDisc.position.set(hw + 0.16, 3.55, 7.6);
  g.add(logoDisc);
  const logoDot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.13, 12), apolloRedMat);
  logoDot.rotation.z = Math.PI / 2;
  logoDot.position.set(hw + 0.17, 3.55, 7.6);
  g.add(logoDot);

  // EG: 2 kleine quadratische Milchglasfenster + schmale weiße Seitentür
  const frost1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 1.05), frameDarkMat);
  frost1.position.set(hw + 0.05, 2.25, 0.0);
  g.add(frost1);
  const frost1G = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.85), frostedGlassMat);
  frost1G.position.set(hw + 0.06, 2.25, 0.0);
  g.add(frost1G);

  const sideDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 1.2), frameDarkMat);
  sideDoorFrame.position.set(hw + 0.05, 1.35, -3.3);
  g.add(sideDoorFrame);
  const sideDoor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.26, 1.02), doorLightMat);
  sideDoor.position.set(hw + 0.06, 1.32, -3.3);
  g.add(sideDoor);

  const frost2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 1.05), frameDarkMat);
  frost2.position.set(hw + 0.05, 2.25, -6.6);
  g.add(frost2);
  const frost2G = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.85), frostedGlassMat);
  frost2G.position.set(hw + 0.06, 2.25, -6.6);
  g.add(frost2G);

  // Hölzerne Straßenbank + Pflanzkübel vor der Ostfassade
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 1.8), benchWoodMat);
  benchSeat.position.set(hw + 0.55, 0.48, -0.5);
  benchSeat.castShadow = true;
  g.add(benchSeat);
  const benchBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 1.8), benchWoodMat);
  benchBack.position.set(hw + 0.34, 0.78, -0.5);
  g.add(benchBack);
  [-0.75, 0.75].forEach((bz) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.08), ironMat);
    leg.position.set(hw + 0.55, 0.24, -0.5 + bz);
    g.add(leg);
  });

  const planter = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), frameDarkMat);
  planter.position.set(hw + 0.55, 0.275, -8.3);
  g.add(planter);
  const planterPlant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), foliageLightMat);
  planterPlant.position.set(hw + 0.55, 0.78, -8.3);
  g.add(planterPlant);

  // 1. OG & 2. OG (5 Achsen: breit – breit – schmal – breit – breit)
  const eastBays = [
    { z: 6.6, w: 1.38, panes: 2, flower: true },
    { z: 3.3, w: 1.38, panes: 2, flower: true },
    { z: 0.0, w: 0.88, panes: 1, flower: false },
    { z: -3.3, w: 1.38, panes: 2, flower: true },
    { z: -6.6, w: 1.38, panes: 2, flower: true }
  ];
  eastBays.forEach((b) => {
    addAltstadtWindow(hw, 5.65, b.z, Math.PI / 2, b.w, 1.48, { flowerBox: b.flower, shutters: true, panes: b.panes });
    addAltstadtWindow(hw, 9.05, b.z, Math.PI / 2, b.w, 1.42, { flowerBox: false, shutters: true, panes: b.panes });
  });

  // Schwarze schmiedeeiserne Wandlaterne nahe der Nordecke
  const lanternArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), ironMat);
  lanternArm.position.set(hw + 0.28, 7.35, -8.7);
  g.add(lanternArm);
  const lanternHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.42, 6), ironMat);
  lanternHead.position.set(hw + 0.52, 7.12, -8.7);
  g.add(lanternHead);

  return root;
}

/**
 * Transparenter Fassaden-Schriftzug „Goldene Krone“ mit kleinem goldenen Kronen-Emblem darüber.
 */
function createGoldeneKroneSignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  // Kleines goldgelbes Kronen-Emblem oben mittig
  ctx.fillStyle = '#CFA338';
  ctx.beginPath();
  ctx.moveTo(234, 48);
  ctx.lineTo(226, 20);
  ctx.lineTo(244, 34);
  ctx.lineTo(256, 12);
  ctx.lineTo(268, 34);
  ctx.lineTo(286, 20);
  ctx.lineTo(278, 48);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#9E7820';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Grauer Serif-/Fraktur-artiger Schriftzug
  ctx.fillStyle = '#6A6A66';
  ctx.font = '700 44px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Goldene Krone', c.width / 2, 86);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_b_1950“ (Historische „Goldene Krone“, Kornhausstraße 6):
 * - Rekonstruiert anhand von Google Street View (47.827019, 10.023492, Sept. 2023) & LoD2-Grundriss
 * - Lokales +Z = SSW (Kornhausstraße, 6-achsige Traufseite), -X = WNW (Bachstraße, 5-achsige Giebelseite),
 *   +X = ONO (Anschluss an Kornhausstraße 4 / Blauer Affe), -Z = NNW (Nord-Rückflügel)
 * - Weißer Putz, warmgrauer Sockel, rosagraue Eckquaderung, blaugraue Fensterrahmen, olivgelbe Klappläden
 * - Steiles Satteldach (First parallel zu Kornhausstraße) mit 4 dunklen Spitzgauben & 2 Dachflächenfenstern
 */
function buildGoldeneKroneLod2_1950({ config, edgeMaterial }) {
  const root = new THREE.Group();
  root.name = 'Custom_lod2_b_1950_GoldeneKrone';

  const g = new THREE.Group();
  // Exakte LoD2-Ausrichtung (15.0°), damit rotYDeg: 0 bündig auf dem Grundriss sitzt
  g.rotation.y = THREE.MathUtils.degToRad(15.0);
  root.add(g);

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const plinthMat = matte('#B4ABA8');
  const stuccoMat = matte('#F2F3F0');
  const quoinMat = matte('#C5B6B4');
  const roofSouthMat = matte('#B8543A');
  const roofNorthMat = matte('#8D4635');
  const zincMat = matte('#4A4E54');
  const frameBlueMat = matte('#6B859C');
  const sillMat = matte('#D8D9D5');
  const glassMat = matte('#2C3B48');
  const shutterOliveMat = matte('#A4A054');
  const timberDarkMat = matte('#4A3628');
  const doorDarkMat = matte('#35383B');
  const streetSignMat = matte('#1F4687');
  const ironMat = matte('#24272B');
  const chimneyMat = matte('#B8B2AA');

  const signTex = createGoldeneKroneSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    transparent: true,
    roughness: 0.9,
    metalness: 0.0,
    depthWrite: false
  });

  function addEdges(mesh) {
    if (!edgeMaterial || !mesh.geometry) return;
    const eg = new THREE.EdgesGeometry(mesh.geometry, config.colors.edgeThresholdDeg || 28);
    mesh.add(new THREE.LineSegments(eg, edgeMaterial));
  }

  // Hauptbau Goldene Krone: z = -5.2 .. +13.8 (D_main = 19.0, zMid = +4.3), W = 15.2
  const W = 15.2;
  const hw = W * 0.5;
  const zFront = 13.8;
  const zBackMain = -5.2;
  const D_main = zFront - zBackMain; // 19.0 m
  const zMid = (zFront + zBackMain) * 0.5; // +4.3 m
  const plinthH = 2.4;
  const eaveY = 12.2;
  const ridgeY = 21.0;
  const roofH = ridgeY - eaveY; // 8.8 m
  const bodyH = eaveY - plinthH; // 9.8 m
  const over = 0.45;

  // 1. Fundament-Schürze gegen Hangspalten (Hauptbau)
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 1.2, D_main + 0.06), plinthMat);
  skirt.position.set(0, -0.6, zMid);
  skirt.receiveShadow = true;
  g.add(skirt);

  // 2. Hoher warmgrauer Sockel (EG, y: 0 .. 2.4) + Sockelgesims
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, plinthH, D_main + 0.06), plinthMat);
  plinth.position.set(0, plinthH * 0.5, zMid);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  addEdges(plinth);
  g.add(plinth);

  const plinthLedge = new THREE.Mesh(new THREE.BoxGeometry(W + 0.18, 0.16, D_main + 0.18), sillMat);
  plinthLedge.position.set(0, plinthH + 0.02, zMid);
  g.add(plinthLedge);

  // 3. Weißer Putz-Hauptkörper (1. OG – 3. OG, y: 2.4 .. 12.2)
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, D_main), stuccoMat);
  body.position.set(0, plinthH + bodyH * 0.5, zMid);
  body.castShadow = true;
  body.receiveShadow = true;
  addEdges(body);
  g.add(body);

  // 4. Rosagraue Eckquaderung an SW-, SE- und NW-Ecke über volle Höhe
  function addCornerQuoins(cx, cz, sx, sz) {
    const stepH = 0.72;
    const count = Math.floor(eaveY / stepH);
    for (let i = 0; i < count; i++) {
      const y = i * stepH + stepH * 0.5;
      const isLongX = i % 2 === 0;
      const qx = isLongX ? 0.72 : 0.42;
      const qz = isLongX ? 0.42 : 0.72;
      const q = new THREE.Mesh(new THREE.BoxGeometry(qx, stepH - 0.06, qz), quoinMat);
      q.position.set(cx + sx * (qx * 0.5 - 0.06), y, cz + sz * (qz * 0.5 - 0.06));
      g.add(q);
    }
  }
  addCornerQuoins(-hw, zFront, 1, -1);     // SW-Ecke
  addCornerQuoins(hw, zFront, -1, -1);     // SE-Ecke
  addCornerQuoins(-hw, zBackMain, 1, 1);   // NW-Ecke (Hauptbau)

  // 5. Steiles Satteldach (First parallel zu lokalem X / Kornhausstraße)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-D_main * 0.5, 0);
  gableShape.lineTo(0, roofH - 0.05);
  gableShape.lineTo(D_main * 0.5, 0);
  gableShape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: W, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  gableGeo.translate(-hw, 0, 0);
  gableGeo.computeVertexNormals();
  const gableMesh = new THREE.Mesh(gableGeo, stuccoMat);
  gableMesh.position.set(0, eaveY, zMid);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  addEdges(gableMesh);
  g.add(gableMesh);

  const rHalfD = D_main * 0.5 + over;
  const rLen = W + over * 2;
  const slopeLen = Math.hypot(rHalfD, roofH);
  const slopeAng = Math.atan2(roofH, rHalfD);

  // Süd-Dachfläche (ziegelrot-orange)
  const southRoof = new THREE.Mesh(new THREE.BoxGeometry(rLen, 0.24, slopeLen + 0.16), roofSouthMat);
  southRoof.position.set(0, eaveY + roofH * 0.5 - 0.04, zMid + rHalfD * 0.5);
  southRoof.rotation.x = slopeAng;
  southRoof.castShadow = true;
  southRoof.receiveShadow = true;
  addEdges(southRoof);
  g.add(southRoof);

  // Nord-Dachfläche (dunkleres Rotbraun)
  const northRoof = new THREE.Mesh(new THREE.BoxGeometry(rLen, 0.24, slopeLen + 0.16), roofNorthMat);
  northRoof.position.set(0, eaveY + roofH * 0.5 - 0.04, zMid - rHalfD * 0.5);
  northRoof.rotation.x = -slopeAng;
  northRoof.castShadow = true;
  northRoof.receiveShadow = true;
  addEdges(northRoof);
  g.add(northRoof);

  // Firstkappe, Süd-Regenrinne & Schneefanggitter
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(rLen + 0.06, 0.28, 0.38), roofNorthMat);
  ridgeCap.position.set(0, ridgeY + 0.08, zMid);
  g.add(ridgeCap);

  const southGutter = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, rLen, 8), zincMat);
  southGutter.rotation.z = Math.PI / 2;
  southGutter.position.set(0, eaveY - 0.12, zFront + over + 0.05);
  g.add(southGutter);

  const snowGuard = new THREE.Mesh(new THREE.BoxGeometry(rLen - 0.6, 0.18, 0.06), zincMat);
  snowGuard.position.set(0, eaveY + 0.9, zFront - 0.65);
  snowGuard.rotation.x = slopeAng;
  g.add(snowGuard);

  // 4 dunkle Spitzgauben auf der Süd-Dachfläche (1 westlich über Achse 2, 3 östlich über Achsen 4–6)
  [-3.8, 1.5, 3.8, 6.0].forEach((gx) => {
    const dg = new THREE.Group();
    const gy = eaveY + 2.35;
    const gz = zMid + rHalfD * 0.72;
    dg.position.set(gx, gy, gz);

    const cheeks = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.55, 2.2), zincMat);
    cheeks.castShadow = true;
    addEdges(cheeks);
    dg.add(cheeks);

    // Dreieckiges Spitzdach
    const dRoofShape = new THREE.Shape();
    dRoofShape.moveTo(-0.92, 0);
    dRoofShape.lineTo(0, 0.95);
    dRoofShape.lineTo(0.92, 0);
    dRoofShape.closePath();
    const dRoofGeo = new THREE.ExtrudeGeometry(dRoofShape, { depth: 2.35, bevelEnabled: false });
    dRoofGeo.translate(0, 0, -1.175);
    dRoofGeo.computeVertexNormals();
    const dRoof = new THREE.Mesh(dRoofGeo, zincMat);
    dRoof.position.y = 0.75;
    dRoof.castShadow = true;
    addEdges(dRoof);
    dg.add(dRoof);

    const dWinFrame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.1), sillMat);
    dWinFrame.position.set(0, 0.0, 1.12);
    dg.add(dWinFrame);
    const dWinGlass = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.12), glassMat);
    dWinGlass.position.set(0, 0.0, 1.13);
    dg.add(dWinGlass);
    g.add(dg);
  });

  // 2 flache Dachflächenfenster zwischen westlicher und östlicher Gaubengruppe
  [-1.6, -0.2].forEach((sx) => {
    const distFromRidge = 0.56;
    const sky = new THREE.Group();
    sky.position.set(sx, eaveY + roofH * (1 - distFromRidge) + 0.08, zMid + rHalfD * distFromRidge);
    sky.rotation.x = slopeAng;
    const sf = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 1.2), zincMat);
    sky.add(sf);
    const sg = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.15, 1.02), glassMat);
    sky.add(sg);
    g.add(sky);
  });

  // Kleiner Schornstein nahe Ost-First
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.9, 0.8), chimneyMat);
  chimney.position.set(5.1, ridgeY + 0.6, zMid - 0.8);
  chimney.castShadow = true;
  addEdges(chimney);
  g.add(chimney);

  // 6. Nördlicher Rückflügel (z: -13.8 .. -5.2, D_rear = 8.6, zMid = -9.5, W_rear = 14.4)
  const W_rear = 14.4;
  const D_rear = 8.6;
  const zRearMid = -9.5;
  const rearSkirt = new THREE.Mesh(new THREE.BoxGeometry(W_rear + 0.06, 1.2, D_rear + 0.06), plinthMat);
  rearSkirt.position.set(0.15, -0.6, zRearMid);
  g.add(rearSkirt);
  const rearPlinth = new THREE.Mesh(new THREE.BoxGeometry(W_rear + 0.04, plinthH, D_rear + 0.04), plinthMat);
  rearPlinth.position.set(0.15, plinthH * 0.5, zRearMid);
  rearPlinth.receiveShadow = true;
  g.add(rearPlinth);
  const rearBody = new THREE.Mesh(new THREE.BoxGeometry(W_rear, 7.8, D_rear), stuccoMat);
  rearBody.position.set(0.15, plinthH + 3.9, zRearMid);
  rearBody.castShadow = true;
  rearBody.receiveShadow = true;
  addEdges(rearBody);
  g.add(rearBody);
  const rearRoofH = 5.2;
  const rearGable = new THREE.Shape();
  rearGable.moveTo(-W_rear * 0.5, 0);
  rearGable.lineTo(0, rearRoofH);
  rearGable.lineTo(W_rear * 0.5, 0);
  rearGable.closePath();
  const rearGableGeo = new THREE.ExtrudeGeometry(rearGable, { depth: D_rear + 0.4, bevelEnabled: false });
  rearGableGeo.translate(0, 0, -(D_rear + 0.4) * 0.5);
  rearGableGeo.computeVertexNormals();
  const rearRoof = new THREE.Mesh(rearGableGeo, roofNorthMat);
  rearRoof.position.set(0.15, plinthH + 7.8, zRearMid);
  rearRoof.castShadow = true;
  rearRoof.receiveShadow = true;
  addEdges(rearRoof);
  g.add(rearRoof);

  // Hilfsfunktionen für Fenster & Rundbögen
  function addKroneWindow(x, y, z, rotY, w = 1.18, h = 1.48, shutters = true) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.1), frameBlueMat);
    frame.position.z = 0.04;
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, h - 0.08, 0.12), glassMat);
    glass.position.z = 0.045;
    wg.add(glass);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.08, 0.14), frameBlueMat);
    mullion.position.z = 0.05;
    wg.add(mullion);
    const transom = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.06, 0.14), frameBlueMat);
    transom.position.set(0, h * 0.2, 0.05);
    wg.add(transom);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.1, 0.2), sillMat);
    sill.position.set(0, -h * 0.5 - 0.07, 0.08);
    wg.add(sill);
    if (shutters) {
      const sw = Math.min(0.56, w * 0.45);
      [-1, 1].forEach((side) => {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(sw, h + 0.02, 0.06), shutterOliveMat);
        sh.position.set(side * (w * 0.5 + sw * 0.5 + 0.08), 0, 0.07);
        sh.castShadow = true;
        wg.add(sh);
      });
    }
    g.add(wg);
  }

  function addArchedWindow(x, y, z, rotY, r = 0.52, straightH = 0.6) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const fShape = new THREE.Shape();
    fShape.moveTo(-r - 0.08, -straightH * 0.5);
    fShape.lineTo(r + 0.08, -straightH * 0.5);
    fShape.lineTo(r + 0.08, straightH * 0.5);
    fShape.absarc(0, straightH * 0.5, r + 0.08, 0, Math.PI, false);
    fShape.closePath();
    const fGeo = new THREE.ExtrudeGeometry(fShape, { depth: 0.1, bevelEnabled: false });
    wg.add(new THREE.Mesh(fGeo, frameBlueMat));

    const gShape = new THREE.Shape();
    gShape.moveTo(-r + 0.04, -straightH * 0.5 + 0.08);
    gShape.lineTo(r - 0.04, -straightH * 0.5 + 0.08);
    gShape.lineTo(r - 0.04, straightH * 0.5);
    gShape.absarc(0, straightH * 0.5, r - 0.04, 0, Math.PI, false);
    gShape.closePath();
    const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.12, bevelEnabled: false });
    const gMesh = new THREE.Mesh(gGeo, glassMat);
    gMesh.position.z = 0.01;
    wg.add(gMesh);
    g.add(wg);
  }

  function addArchGateway(x, z, rotY, r = 1.45, wallH = 2.0) {
    const ag = new THREE.Group();
    ag.position.set(x, 0, z);
    ag.rotation.y = rotY;
    const shape = new THREE.Shape();
    shape.moveTo(-r, 0);
    shape.lineTo(r, 0);
    shape.lineTo(r, wallH);
    shape.absarc(0, wallH, r, 0, Math.PI, false);
    shape.closePath();
    const aGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false });
    aGeo.translate(0, 0, -0.1);
    ag.add(new THREE.Mesh(aGeo, timberDarkMat));

    // Graue Bogen-Umrahmung
    const rim = new THREE.Shape();
    rim.moveTo(-r - 0.18, 0);
    rim.lineTo(r + 0.18, 0);
    rim.lineTo(r + 0.18, wallH);
    rim.absarc(0, wallH, r + 0.18, 0, Math.PI, false);
    rim.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-r, 0);
    hole.lineTo(r, 0);
    hole.lineTo(r, wallH);
    hole.absarc(0, wallH, r, 0, Math.PI, false);
    hole.closePath();
    rim.holes.push(hole);
    const rimGeo = new THREE.ExtrudeGeometry(rim, { depth: 0.16, bevelEnabled: false });
    rimGeo.translate(0, 0, -0.04);
    ag.add(new THREE.Mesh(rimGeo, quoinMat));
    g.add(ag);
  }

  // === SÜDFASSADE (+Z = +13.8, Kornhausstraße — Traufseite, 6 Achsen West → Ost) ===
  const southBays = [-6.0, -3.6, -1.2, 1.2, 3.6, 6.0];
  southBays.forEach((bx, idx) => {
    addKroneWindow(bx, 10.45, zFront, 0, 1.18, 1.44, true); // 3. OG
    addKroneWindow(bx, 7.45, zFront, 0, 1.18, 1.44, true);  // 2. OG
    if (idx < 5) {
      addKroneWindow(bx, 4.25, zFront, 0, 1.18, 1.48, true); // 1. OG
    } else {
      // Achse 6 (Ost): kleineres Segmentbogenfenster ohne Klappläden über dem Torbogen
      addArchedWindow(bx, 4.15, zFront, 0, 0.56, 0.55);
    }
  });

  // Schriftzug „Goldene Krone“ + goldene Krone (Süd)
  const signSouth = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.45), signMat);
  signSouth.position.set(0.0, 5.8, zFront + 0.06);
  g.add(signSouth);

  // EG-Sockel (Süd): Eingang links, 3 niedrige Fenster mittig, Rundbogen-Torbogen rechts
  const doorS = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.15, 0.12), doorDarkMat);
  doorS.position.set(-5.3, 1.075, zFront + 0.06);
  g.add(doorS);
  const doorGlassS = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 0.14), glassMat);
  doorGlassS.position.set(-5.3, 1.35, zFront + 0.07);
  g.add(doorGlassS);
  [-2.6, -0.3, 2.0].forEach((wx) => {
    const wf = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.95, 0.1), sillMat);
    wf.position.set(wx, 1.45, zFront + 0.05);
    g.add(wf);
    const wg = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.75, 0.12), glassMat);
    wg.position.set(wx, 1.45, zFront + 0.06);
    g.add(wg);
  });
  addArchGateway(5.55, zFront + 0.05, 0, 1.35, 1.85);

  // SW-Ecke: Wandlaterne + blaues Straßenschild
  const lanternArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), ironMat);
  lanternArm.position.set(-hw - 0.25, 3.85, zFront - 0.2);
  g.add(lanternArm);
  const lanternHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.42, 6), ironMat);
  lanternHead.position.set(-hw - 0.48, 3.6, zFront - 0.2);
  g.add(lanternHead);
  const stSign = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.05), streetSignMat);
  stSign.position.set(-hw + 0.75, 3.25, zFront + 0.06);
  g.add(stSign);

  // === WESTFASSADE (-X = -hw, Bachstraße — Giebelseite, 5 Achsen Nord → Süd) ===
  const westBays = [-2.5, 1.1, 4.7, 8.2, 11.4];
  westBays.forEach((bz, idx) => {
    addKroneWindow(-hw, 10.45, bz, -Math.PI / 2, 1.18, 1.44, true); // 3. OG
    addKroneWindow(-hw, 7.45, bz, -Math.PI / 2, 1.18, 1.44, true);  // 2. OG
    if (idx !== 1) {
      addKroneWindow(-hw, 4.25, bz, -Math.PI / 2, 1.18, 1.48, true); // 1. OG (frei über Torbogen)
    }
  });

  // Schriftzug „Goldene Krone“ (West)
  const signWest = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.4), signMat);
  signWest.rotation.y = -Math.PI / 2;
  signWest.position.set(-hw - 0.06, 5.8, 5.2);
  g.add(signWest);

  // EG-Sockel (West): Schaufenster mit kleinem Vordach, großer Torbogen, 2 niedrige Sockelfenster
  const shopW = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.65, 2.2), frameBlueMat);
  shopW.position.set(-hw - 0.05, 1.3, -2.5);
  g.add(shopW);
  const shopWG = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 1.95), glassMat);
  shopWG.position.set(-hw - 0.06, 1.3, -2.5);
  g.add(shopWG);
  const shopHood = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 2.5), zincMat);
  shopHood.position.set(-hw - 0.28, 2.25, -2.5);
  g.add(shopHood);

  addArchGateway(-hw - 0.05, 1.1, -Math.PI / 2, 1.55, 2.2);

  [7.8, 10.9].forEach((wz) => {
    const wf = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 1.35), sillMat);
    wf.position.set(-hw - 0.05, 1.45, wz);
    g.add(wf);
    const wg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.75, 1.15), glassMat);
    wg.position.set(-hw - 0.06, 1.45, wz);
    g.add(wg);
  });

  // DG-Westgiebel (3 Ebenen, alle ohne Klappläden, blaugraue Bogenfenster)
  // Ebene 1: großes zentrales Halbkreis-Fächerfenster + 2 kleine flankierende Bogenfenster
  addArchedWindow(-hw - 0.03, 13.55, zMid, -Math.PI / 2, 1.05, 0.75);
  addArchedWindow(-hw - 0.03, 13.55, zMid - 3.6, -Math.PI / 2, 0.48, 0.6);
  addArchedWindow(-hw - 0.03, 13.55, zMid + 3.6, -Math.PI / 2, 0.48, 0.6);
  // Ebene 2: 3 kleine Bogenfenster
  [-2.4, 0, 2.4].forEach((oz) => {
    addArchedWindow(-hw - 0.03, 16.3, zMid + oz, -Math.PI / 2, 0.44, 0.55);
  });
  // Ebene 3: 1 kleines Bogenfenster unter der Giebelspitze
  addArchedWindow(-hw - 0.03, 18.7, zMid, -Math.PI / 2, 0.38, 0.45);

  return root;
}

/**
 * Transparenter Fassaden-Schriftzug „CentralTHEATER“ über dem Vordach von Bachstraße 10.
 */
function createCentraltheaterSignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  // Dunkler Schlagschatten
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#252422';
  ctx.font = 'italic 700 62px Georgia, "Times New Roman", serif';
  ctx.fillText('Central', 32, 68);
  ctx.font = '800 44px Inter, system-ui, sans-serif';
  ctx.fillText('THEATER', 252, 66);

  // Silberweiße Front
  ctx.fillStyle = '#E8EAEB';
  ctx.font = 'italic 700 62px Georgia, "Times New Roman", serif';
  ctx.fillText('Central', 28, 64);
  ctx.font = '800 44px Inter, system-ui, sans-serif';
  ctx.fillText('THEATER', 248, 62);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Vertikaler Schriftzug „K I N O“ für die Nordwand des Centraltheater.
 */
function createVerticalKinoSignTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const letters = ['K', 'I', 'N', 'O'];
  ctx.font = '800 84px Inter, system-ui, sans-serif';
  letters.forEach((ch, idx) => {
    const y = 84 + idx * 114;
    ctx.fillStyle = '#262523';
    ctx.fillText(ch, 67, y + 4);
    ctx.fillStyle = '#E4E6E8';
    ctx.fillText(ch, 64, y);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Filmplakat-Vitrine mit dünnem gelbem Innenrahmen (#D8B236).
 */
function createCinemaPosterTexture(variant = 0) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');
  // Dunkler Hintergrund
  ctx.fillStyle = '#2B3136';
  ctx.fillRect(0, 0, 256, 192);
  // Stilisierte bunte Plakatflächen
  const palettes = [
    ['#C85C3C', '#E4B859', '#3D6C8A'],
    ['#4D7A68', '#D96D4A', '#DCE0E3'],
    ['#54628E', '#E3C35F', '#B65047']
  ];
  const pal = palettes[variant % palettes.length];
  ctx.fillStyle = '#D8D6CF';
  ctx.fillRect(14, 14, 228, 164);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = pal[i];
    ctx.fillRect(24 + i * 72, 24, 62, 114);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(30 + i * 72, 112, 50, 12);
    ctx.fillStyle = '#3B3B38';
    ctx.fillRect(26 + i * 72, 146, 56, 10);
  }
  // Gelber Innenrahmen
  ctx.strokeStyle = '#D8B236';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 182);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Individuelles Low-Poly-Modell für „lod2_b_1883“ (Kino Centraltheater – Bachstraße 10, Leutkirch):
 * - Rekonstruiert anhand von Google Street View (47.827342, 10.023356, Juni 2023) & LoD2-Grundriss
 * - Lokales -X = WSW (Bachstraße, Giebelseite), -Z = NNW (Gasse zur Kreissparkasse, Nordwand),
 *   +Z = SSO (Anschluss an Bachstraße 8), +X = ONO (Richtung Marktstraße)
 * - Dunkelbraun-anthrazitfarbenes EG mit durchgehendem Flach-Vordach & gelb gerahmten Schaukästen
 * - Warm-taupegraue Obergeschosse mit dünnen weißen Rand-, Trauf- und Ortgang-Zierbändern
 * - 3D-Schriftzüge „CentralTHEATER“ (West) und vertikales „KINO“ (Nord)
 */
function buildKinoCentraltheaterLod2_1883({ config, edgeMaterial }) {
  const root = new THREE.Group();
  root.name = 'Custom_lod2_b_1883_KinoCentraltheater';

  const g = new THREE.Group();
  // Exakte LoD2-Kantenrichtung (19.4°), damit rotYDeg: 0 bündig auf dem Grundriss sitzt
  g.rotation.y = THREE.MathUtils.degToRad(19.4);
  root.add(g);

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const egMat = matte('#423E38');
  const upperMat = matte('#7E7872');
  const trimWhiteMat = matte('#ECEBE6');
  const roofMat = matte('#5B4B44');
  const vergeMetalMat = matte('#3E4145');
  const canopyFrameMat = matte('#2E2D2A');
  const canopySoffitMat = matte('#B5B2AC');
  const glassMat = matte('#26323C');
  const doorDarkMat = matte('#353432');
  const metalFrameMat = matte('#8F9499');
  const stepMat = matte('#B0ACA5');

  const signTex = createCentraltheaterSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    transparent: true,
    roughness: 0.45,
    metalness: 0.15,
    depthWrite: false
  });
  const kinoTex = createVerticalKinoSignTexture();
  const kinoMat = new THREE.MeshStandardMaterial({
    map: kinoTex,
    transparent: true,
    roughness: 0.45,
    metalness: 0.15,
    depthWrite: false
  });

  function addEdges(mesh) {
    if (!edgeMaterial || !mesh.geometry) return;
    const eg = new THREE.EdgesGeometry(mesh.geometry, config.colors.edgeThresholdDeg || 28);
    mesh.add(new THREE.LineSegments(eg, edgeMaterial));
  }

  const W = 14.2;   // lokales X (Ost-West-Tiefe)
  const D = 11.7;   // lokales Z (Bachstraßen-Breite)
  const hw = W * 0.5;
  const hd = D * 0.5;
  const egH = 3.5;
  const eaveY = 9.6;
  const ridgeY = 15.6;
  const roofH = ridgeY - eaveY; // 6.0 m
  const upperH = eaveY - egH;   // 6.1 m
  const overZ = 0.25;
  const overX = 0.22;

  // 1. Fundament-Schürze gegen Hangspalten
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 1.2, D + 0.04), egMat);
  skirt.position.y = -0.6;
  skirt.receiveShadow = true;
  g.add(skirt);

  // 2. Dunkelbraun-anthrazitfarbenes Erdgeschoss (y: 0 .. 3.5)
  const egBody = new THREE.Mesh(new THREE.BoxGeometry(W, egH, D), egMat);
  egBody.position.y = egH * 0.5;
  egBody.castShadow = true;
  egBody.receiveShadow = true;
  addEdges(egBody);
  g.add(egBody);

  // 3. Durchgehendes dünnes Flach-Vordach über die gesamte Westbreite (-X)
  const canopyProj = 0.95;
  const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(canopyProj, 0.18, D + 0.16), canopyFrameMat);
  canopyFrame.position.set(-hw - canopyProj * 0.5 + 0.04, 3.52, 0);
  canopyFrame.castShadow = true;
  canopyFrame.receiveShadow = true;
  addEdges(canopyFrame);
  g.add(canopyFrame);

  const canopySoffit = new THREE.Mesh(new THREE.BoxGeometry(canopyProj - 0.1, 0.05, D), canopySoffitMat);
  canopySoffit.position.set(-hw - canopyProj * 0.5 + 0.04, 3.43, 0);
  g.add(canopySoffit);

  // 4. Warm-taupegraue Obergeschosse (y: 3.5 .. 9.6)
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(W, upperH, D), upperMat);
  upperBody.position.y = egH + upperH * 0.5;
  upperBody.castShadow = true;
  upperBody.receiveShadow = true;
  addEdges(upperBody);
  g.add(upperBody);

  // 5. Giebeldreiecke (West -X & Ost +X) + steiles Satteldach (First parallel zu lokalem X)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-hd, 0);
  gableShape.lineTo(0, roofH - 0.05);
  gableShape.lineTo(hd, 0);
  gableShape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: W, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  gableGeo.translate(-hw, 0, 0);
  gableGeo.computeVertexNormals();
  const gableMesh = new THREE.Mesh(gableGeo, upperMat);
  gableMesh.position.y = eaveY;
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  addEdges(gableMesh);
  g.add(gableMesh);

  const rHalfD = hd + overZ;
  const rLen = W + overX * 2;
  const slopeLen = Math.hypot(rHalfD, roofH);
  const slopeAng = Math.atan2(roofH, rHalfD);

  [-1, 1].forEach((side) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(rLen, 0.22, slopeLen + 0.14), roofMat);
    slab.position.set(0, eaveY + roofH * 0.5 - 0.02, side * (rHalfD * 0.5));
    slab.rotation.x = side * slopeAng;
    slab.castShadow = true;
    slab.receiveShadow = true;
    addEdges(slab);
    g.add(slab);

    // Dunkelgraues Metall-Ortgangblech am Westgiebel
    const verge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, slopeLen + 0.16), vergeMetalMat);
    verge.position.set(-hw - overX, eaveY + roofH * 0.5 - 0.02, side * (rHalfD * 0.5));
    verge.rotation.x = side * slopeAng;
    g.add(verge);
  });

  // Firstkappe & dunkle Regenrinne an der Nordtraufe (-Z)
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(rLen + 0.06, 0.22, 0.32), vergeMetalMat);
  ridgeCap.position.set(0, ridgeY + 0.05, 0);
  g.add(ridgeCap);

  const northGutter = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, rLen, 8), vergeMetalMat);
  northGutter.rotation.z = Math.PI / 2;
  northGutter.position.set(0, eaveY - 0.1, -hd - overZ - 0.04);
  g.add(northGutter);

  // 6. Charakteristische dünne weiße Zierbänder auf der Westfassade (-X)
  [-hd + 0.14, hd - 0.14].forEach((tz) => {
    const vBand = new THREE.Mesh(new THREE.BoxGeometry(0.06, upperH, 0.24), trimWhiteMat);
    vBand.position.set(-hw - 0.03, egH + upperH * 0.5, tz);
    g.add(vBand);
  });
  const eaveBand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, D), trimWhiteMat);
  eaveBand.position.set(-hw - 0.03, eaveY, 0);
  g.add(eaveBand);

  const rakeLen = Math.hypot(hd, roofH);
  const rakeAng = Math.atan2(roofH, hd);
  [-1, 1].forEach((side) => {
    const rake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, rakeLen), trimWhiteMat);
    rake.position.set(-hw - 0.03, eaveY + roofH * 0.5, side * hd * 0.5);
    rake.rotation.x = side * rakeAng;
    g.add(rake);
  });

  // Hilfsfunktion: schlichtes weiß gerahmtes Fenster (ohne Klappläden)
  function addKinoWindow(x, y, z, rotY, w, h, panes = 1) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.1), trimWhiteMat);
    frame.position.z = 0.03;
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, h - 0.08, 0.12), glassMat);
    glass.position.z = 0.035;
    wg.add(glass);
    if (panes === 2) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.06, 0.14), trimWhiteMat);
      m.position.z = 0.04;
      wg.add(m);
    } else if (panes === 3) {
      [-w / 6, w / 6].forEach((mx) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.06, 0.14), trimWhiteMat);
        m.position.set(mx, 0, 0.04);
        wg.add(m);
      });
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.09, 0.18), trimWhiteMat);
    sill.position.set(0, -h * 0.5 - 0.07, 0.06);
    wg.add(sill);
    g.add(wg);
  }

  // === WESTFASSADE (-X = -hw, Bachstraße — Kino-Hauptfassade) ===
  // EG: Seiten-Ausgangstür, 1 Schaukasten, Haupteingang mit Stufe & Doppeltür, 2 große Schaukästen
  const sideExit = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.25, 1.0), doorDarkMat);
  sideExit.position.set(-hw - 0.04, 1.125, -4.9);
  g.add(sideExit);

  const poster0Mat = new THREE.MeshStandardMaterial({ map: createCinemaPosterTexture(0), roughness: 0.4, metalness: 0.1 });
  const poster1Mat = new THREE.MeshStandardMaterial({ map: createCinemaPosterTexture(1), roughness: 0.4, metalness: 0.1 });
  const poster2Mat = new THREE.MeshStandardMaterial({ map: createCinemaPosterTexture(2), roughness: 0.4, metalness: 0.1 });

  const vitrine1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.55, 1.25), poster0Mat);
  vitrine1.position.set(-hw - 0.04, 1.75, -3.4);
  g.add(vitrine1);

  // Haupteingang (leicht zurückgesetzte Doppeltür mit Metallrahmen + Steinstufe)
  const entranceStep = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 2.35), stepMat);
  entranceStep.position.set(-hw - 0.22, 0.09, -1.5);
  g.add(entranceStep);
  const entranceFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.45, 2.15), metalFrameMat);
  entranceFrame.position.set(-hw - 0.02, 1.25, -1.5);
  g.add(entranceFrame);
  const entranceGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.15, 1.85), glassMat);
  entranceGlass.position.set(-hw - 0.01, 1.25, -1.5);
  g.add(entranceGlass);
  const entranceDiv = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.08), metalFrameMat);
  entranceDiv.position.set(-hw - 0.02, 1.25, -1.5);
  g.add(entranceDiv);

  // 2 große Querformat-Schaukästen südlich des Eingangs
  const vitrine2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.6, 2.2), poster1Mat);
  vitrine2.position.set(-hw - 0.04, 1.75, 1.0);
  g.add(vitrine2);
  const vitrine3 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.6, 2.2), poster2Mat);
  vitrine3.position.set(-hw - 0.04, 1.75, 3.9);
  g.add(vitrine3);

  // 3D-Schriftzug „CentralTHEATER“ über dem Vordach
  const mainSign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.4), signMat);
  mainSign.rotation.y = -Math.PI / 2;
  mainSign.position.set(-hw - 0.08, 4.55, -0.3);
  g.add(mainSign);

  // 1. OG: 3 kleine hochrechteckige Fenster links/mittig gruppiert (rechtes Drittel bleibt glatte Wand)
  [-3.3, -1.6, 0.1].forEach((wz) => {
    addKinoWindow(-hw, 6.1, wz, -Math.PI / 2, 0.85, 1.15, 1);
  });

  // 2. OG: 3 größere Fensterachsen (links 2-flüglig, Mitte 2-flüglig, rechts breiter 3-flüglig)
  addKinoWindow(-hw, 8.2, -3.5, -Math.PI / 2, 1.35, 1.38, 2);
  addKinoWindow(-hw, 8.2, -0.6, -Math.PI / 2, 1.35, 1.38, 2);
  addKinoWindow(-hw, 8.2, 2.8, -Math.PI / 2, 2.15, 1.38, 3);

  // 1. DG: 3 hochrechteckige Giebelfenster
  addKinoWindow(-hw, 11.0, -2.8, -Math.PI / 2, 0.82, 1.15, 1);
  addKinoWindow(-hw, 11.2, -0.3, -Math.PI / 2, 0.92, 1.45, 1);
  addKinoWindow(-hw, 11.2, 2.3, -Math.PI / 2, 0.92, 1.45, 1);

  // 2. DG: 1 kleines Fenster mittig unter dem First
  addKinoWindow(-hw, 13.75, 0.0, -Math.PI / 2, 0.68, 0.78, 1);

  // === NORDWAND (-Z = -hd, Gasse neben Kreissparkasse) ===
  const kinoVertSign = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 4.2), kinoMat);
  kinoVertSign.rotation.y = Math.PI;
  kinoVertSign.position.set(-hw + 1.3, 6.4, -hd - 0.08);
  g.add(kinoVertSign);

  addKinoWindow(-1.8, 2.2, -hd, Math.PI, 1.65, 1.05, 2);
  addKinoWindow(-1.8, 5.4, -hd, Math.PI, 1.65, 1.05, 2);
  addKinoWindow(-2.8, 7.9, -hd, Math.PI, 0.78, 0.78, 1);

  return root;
}
