import * as THREE from 'three';

/**
 * Erstellt eine Canvas-Textur für Schilder, Menütafeln oder Kacheln.
 */
function createCanvasTexture(width, height, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Baut den kompletten 3D-Dönerladen:
 * - Gehweg & Fassade mit Leuchtschild und Schaufenstern
 * - Automatische Schiebe-/Schwenktür
 * - Gefliester Innenraum, Menütafel, Getränkekühlschrank, Stehtisch
 * - Große Theke mit Zutaten-Vitrine
 * - Vertikaler Dönerspieß-Grill mit drehendem Spieß, Glühelementen & Dampf
 * - AABB-Kollisionen für den Spieler-Avatar
 */
export function createDoenerShopSystem({ scene }) {
  const shopGroup = new THREE.Group();
  shopGroup.name = 'DoenerShopRoot';
  scene.add(shopGroup);

  // Laden-Koordinaten:
  // Innenraum: X in [-4.5, +4.5] (9 m breit), Z in [-5.5, +1.5] (7 m tief), Höhe 3.4 m
  // Eingangstür in der Südwand (Z = +1.5), mittig X in [-1.05, +1.05]
  // Theke: X in [-3.1, +2.6], Z in [-2.6, -1.65] (Verkäufer steht dahinter bei Z ≈ -3.2)
  const ROOM = {
    minX: -4.5,
    maxX: 4.5,
    minZ: -5.5,
    maxZ: 1.5,
    height: 3.4,
    wallThick: 0.22,
    doorHalfWidth: 1.05
  };

  /* -----------------------------------------------------------------------
     1. TEXTUREN (Prozedural per Canvas)
     ----------------------------------------------------------------------- */
  const tileTex = createCanvasTexture(512, 512, (ctx, w, h) => {
    const n = 8;
    const s = w / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#e7e2d8' : '#d6cfc2';
        ctx.fillRect(x * s, y * s, s, s);
        ctx.strokeStyle = '#bfb6a6';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * s, y * s, s, s);
      }
    }
  });
  tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
  tileTex.repeat.set(5, 4);

  const wallTileTex = createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f5f2eb';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ded8cc';
    ctx.lineWidth = 3;
    const rows = 10;
    const cols = 6;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        ctx.strokeRect(c * cw + offset, r * rh, cw, rh);
      }
    }
  });
  wallTileTex.wrapS = wallTileTex.wrapT = THREE.RepeatWrapping;
  wallTileTex.repeat.set(4, 2);

  const signTex = createCanvasTexture(1024, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#991b1b');
    grad.addColorStop(0.5, '#b91c1c');
    grad.addColorStop(1, '#991b1b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Goldener Rahmen
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 12;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    // Bayerisches Rautenband links & rechts
    ctx.fillStyle = '#38bdf8';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(58, 52 + i * 42);
      ctx.lineTo(78, 72 + i * 42);
      ctx.lineTo(58, 92 + i * 42);
      ctx.lineTo(38, 72 + i * 42);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(w - 58, 52 + i * 42);
      ctx.lineTo(w - 38, 72 + i * 42);
      ctx.lineTo(w - 58, 92 + i * 42);
      ctx.lineTo(w - 78, 72 + i * 42);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#fef3c7';
    ctx.font = '900 84px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BAVARIA KEBAB', w / 2, h * 0.42);

    ctx.fillStyle = '#fde68a';
    ctx.font = '700 34px system-ui, -apple-system, sans-serif';
    ctx.fillText('★ ORIGINAL DÖNER · FRISCH VOM SPIESS · MIT ALLEM ★', w / 2, h * 0.78);
  });

  const menuTex = createCanvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPEISEKARTE', w / 2, 74);

    const items = [
      ['1. Döner Kebab (mit allem & scharf)', '6,50 €'],
      ['2. Mega-Döner Spezial', '8,00 €'],
      ['3. Dürüm Yufka', '7,50 €'],
      ['4. Döner-Box mit Pommes', '7,00 €'],
      ['5. Ayran / Spezi (0,33 l)', '2,50 €']
    ];
    ctx.font = '600 34px system-ui, sans-serif';
    items.forEach(([name, price], i) => {
      const y = 152 + i * 68;
      ctx.fillStyle = '#f4f4f5';
      ctx.textAlign = 'left';
      ctx.fillText(name, 56, y);
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'right';
      ctx.fillText(price, w - 56, y);
    });
  });

  const meatTex = createCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7c3f1d';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) {
      const shade = 95 + Math.floor(Math.sin(y * 0.35) * 28 + (Math.random() - 0.5) * 30);
      const r = Math.min(255, shade + 48);
      const g = Math.max(20, Math.floor(shade * 0.62));
      const b = Math.max(10, Math.floor(shade * 0.28));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, y, w, 6);
    }
    // Knusprige Grillsprenkel
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(55, 22, 8, 0.55)' : 'rgba(180, 105, 45, 0.45)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 4 + Math.random() * 10, 3);
    }
  });
  meatTex.wrapS = meatTex.wrapT = THREE.RepeatWrapping;

  /* -----------------------------------------------------------------------
     2. MATERIALIEN
     ----------------------------------------------------------------------- */
  const matExteriorWall = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.85 });
  const matInteriorWall = new THREE.MeshStandardMaterial({ map: wallTileTex, roughness: 0.45 });
  const matDarkTrim = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.5, metalness: 0.25 });
  const matWood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.65 });
  const matCounterBase = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.6 });
  const matCounterTop = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.55 });
  const matSteel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.82 });
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.26,
    roughness: 0.08,
    metalness: 0.05
  });
  const matWarmRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });

  /* -----------------------------------------------------------------------
     3. BODEN (AUSSENBEREICH + LADENFLIESEN)
     ----------------------------------------------------------------------- */
  const sidewalk = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92 })
  );
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.receiveShadow = true;
  shopGroup.add(sidewalk);

  // Pflasterstreifen vor dem Laden
  const frontMat = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.03, 4.4),
    new THREE.MeshStandardMaterial({ color: 0xb5b0a6, roughness: 0.88 })
  );
  frontMat.position.set(0, 0.015, 3.7);
  frontMat.receiveShadow = true;
  shopGroup.add(frontMat);

  // Fußmatte am Eingang
  const welcomeMat = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.025, 0.85),
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.95 })
  );
  welcomeMat.position.set(0, 0.02, 1.9);
  welcomeMat.receiveShadow = true;
  shopGroup.add(welcomeMat);

  // Innenraum-Fliesenboden
  const shopFloor = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM.maxX - ROOM.minX, 0.04, ROOM.maxZ - ROOM.minZ),
    new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.42 })
  );
  shopFloor.position.set(0, 0.02, (ROOM.minZ + ROOM.maxZ) / 2);
  shopFloor.receiveShadow = true;
  shopGroup.add(shopFloor);

  /* -----------------------------------------------------------------------
     4. WÄNDE, FASSADE, SCHAUFENSTER & AUTOMATISCHE TÜR
     ----------------------------------------------------------------------- */
  const colliders = []; // { minX, maxX, minZ, maxZ, active: () => boolean }

  function addWallBox(cx, cy, cz, w, h, d, mat, addCollider = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shopGroup.add(mesh);
    if (addCollider) {
      colliders.push({
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        isActive: () => true
      });
    }
    return mesh;
  }

  const roomW = ROOM.maxX - ROOM.minX;
  const roomD = ROOM.maxZ - ROOM.minZ;
  const centerZ = (ROOM.minZ + ROOM.maxZ) / 2;

  // Rückwand (Nord, Z = -5.5)
  addWallBox(0, ROOM.height / 2, ROOM.minZ, roomW + ROOM.wallThick, ROOM.height, ROOM.wallThick, matInteriorWall);
  // Linke Wand (West, X = -4.5)
  addWallBox(ROOM.minX, ROOM.height / 2, centerZ, ROOM.wallThick, ROOM.height, roomD, matInteriorWall);
  // Rechte Wand (Ost, X = +4.5)
  addWallBox(ROOM.maxX, ROOM.height / 2, centerZ, ROOM.wallThick, ROOM.height, roomD, matInteriorWall);

  // Außenverkleidung (damit der Laden von außen sauber aussieht)
  const backExt = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.3, ROOM.height + 0.5, 0.08), matExteriorWall);
  backExt.position.set(0, (ROOM.height + 0.5) / 2, ROOM.minZ - 0.14);
  shopGroup.add(backExt);

  // Frontwand (Süd, Z = +1.5) mit Schaufenstern links & rechts und breiter Türöffnung in der Mitte
  const sideSpan = ROOM.maxX - ROOM.doorHalfWidth; // 3.45 m pro Seite
  const leftSideCenterX = -ROOM.doorHalfWidth - sideSpan / 2;
  const rightSideCenterX = ROOM.doorHalfWidth + sideSpan / 2;

  // Brüstung unter den Schaufenstern (0 .. 0.9 m)
  addWallBox(leftSideCenterX, 0.45, ROOM.maxZ, sideSpan, 0.9, ROOM.wallThick, matExteriorWall, true);
  addWallBox(rightSideCenterX, 0.45, ROOM.maxZ, sideSpan, 0.9, ROOM.wallThick, matExteriorWall, true);

  // Sturz über Schaufenstern und Tür (2.55 .. 3.4 m)
  addWallBox(0, 2.98, ROOM.maxZ, roomW + ROOM.wallThick, 0.85, ROOM.wallThick, matExteriorWall, false);

  // Eckpfeiler & Türpfosten
  addWallBox(ROOM.minX + 0.12, 1.72, ROOM.maxZ, 0.34, 1.7, ROOM.wallThick + 0.04, matDarkTrim, false);
  addWallBox(ROOM.maxX - 0.12, 1.72, ROOM.maxZ, 0.34, 1.7, ROOM.wallThick + 0.04, matDarkTrim, false);
  addWallBox(-ROOM.doorHalfWidth - 0.06, 1.32, ROOM.maxZ, 0.14, 2.64, ROOM.wallThick + 0.06, matDarkTrim, false);
  addWallBox(ROOM.doorHalfWidth + 0.06, 1.32, ROOM.maxZ, 0.14, 2.64, ROOM.wallThick + 0.06, matDarkTrim, false);

  // Schaufenster-Glasscheiben links & rechts
  const winW = sideSpan - 0.4;
  const winLeft = new THREE.Mesh(new THREE.BoxGeometry(winW, 1.65, 0.05), matGlass);
  winLeft.position.set(leftSideCenterX, 1.72, ROOM.maxZ);
  shopGroup.add(winLeft);
  const winRight = new THREE.Mesh(new THREE.BoxGeometry(winW, 1.65, 0.05), matGlass);
  winRight.position.set(rightSideCenterX, 1.72, ROOM.maxZ);
  shopGroup.add(winRight);

  // Leuchtschild & Markise über dem Eingang
  const signBox = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 1.05, 0.24),
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0x3b1212,
      emissiveIntensity: 0.45,
      roughness: 0.35
    })
  );
  signBox.position.set(0, 3.65, ROOM.maxZ + 0.18);
  signBox.castShadow = true;
  shopGroup.add(signBox);

  // Markise
  const awning = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.12, 1.15), matWarmRed);
  awning.position.set(0, 2.86, ROOM.maxZ + 0.62);
  awning.rotation.x = 0.22;
  awning.castShadow = true;
  shopGroup.add(awning);

  // Dachrand (nur als Rand/Rahmen + hohe Deckenbalken, damit die Kamera auch von schräg oben freie Sicht hat)
  const roofFrameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
  const roofBack = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.4, 0.22, 0.5), roofFrameMat);
  roofBack.position.set(0, ROOM.height + 0.1, ROOM.minZ);
  shopGroup.add(roofBack);
  const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, roomD + 0.4), roofFrameMat);
  roofLeft.position.set(ROOM.minX, ROOM.height + 0.1, centerZ);
  shopGroup.add(roofLeft);
  const roofRight = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, roomD + 0.4), roofFrameMat);
  roofRight.position.set(ROOM.maxX, ROOM.height + 0.1, centerZ);
  shopGroup.add(roofRight);

  // Automatische Doppeltür (Glastüren, die sich nach innen öffnen, wenn Fabian in der Nähe ist)
  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.set(-ROOM.doorHalfWidth + 0.02, 0, ROOM.maxZ);
  shopGroup.add(doorLeftPivot);

  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.set(ROOM.doorHalfWidth - 0.02, 0, ROOM.maxZ);
  shopGroup.add(doorRightPivot);

  function buildDoorLeaf(sign) {
    const leafW = ROOM.doorHalfWidth - 0.04;
    const leafGroup = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(leafW, 2.48, 0.06), matDarkTrim);
    frame.position.set(sign * (leafW / 2), 1.24, 0);
    leafGroup.add(frame);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.18, 1.92, 0.08), matGlass);
    glass.position.set(sign * (leafW / 2), 1.32, 0);
    leafGroup.add(glass);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 10), matSteel);
    handle.position.set(sign * (leafW - 0.14), 1.05, 0.06);
    leafGroup.add(handle);
    return leafGroup;
  }

  doorLeftPivot.add(buildDoorLeaf(1));
  doorRightPivot.add(buildDoorLeaf(-1));

  /* -----------------------------------------------------------------------
     5. DIE THEKE + SALAT-VITRINE
     ----------------------------------------------------------------------- */
  const counterGroup = new THREE.Group();
  counterGroup.name = 'DoenerCounter';
  shopGroup.add(counterGroup);

  const counterX = -0.35;
  const counterZ = -2.1;
  const counterW = 5.6;
  const counterD = 0.92;
  const counterH = 1.04;

  // Hauptkorpus der Theke
  const counterBody = new THREE.Mesh(new THREE.BoxGeometry(counterW, counterH, counterD), matCounterBase);
  counterBody.position.set(counterX, counterH / 2, counterZ);
  counterBody.castShadow = true;
  counterBody.receiveShadow = true;
  counterGroup.add(counterBody);

  // Deko-Streifen an der Thekenfront
  const counterAccent = new THREE.Mesh(new THREE.BoxGeometry(counterW + 0.02, 0.14, 0.04), matWarmRed);
  counterAccent.position.set(counterX, 0.82, counterZ + counterD / 2 + 0.01);
  counterGroup.add(counterAccent);

  // Edelstahl-Arbeitsplatte
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(counterW + 0.08, 0.06, counterD + 0.08), matCounterTop);
  counterTop.position.set(counterX, counterH + 0.03, counterZ);
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  counterGroup.add(counterTop);

  // Kollision für die Theke (inkl. kleinem Seitenabschluss links zur Wand)
  colliders.push({
    minX: counterX - counterW / 2 - 0.08,
    maxX: counterX + counterW / 2 + 0.08,
    minZ: counterZ - counterD / 2 - 0.08,
    maxZ: counterZ + counterD / 2 + 0.08,
    isActive: () => true
  });

  // Zutaten-Schalen in der Vitrine (Salat, Tomaten, Rotkohl, Zwiebeln, Knoblauchsoße)
  const toppings = [
    { x: -2.2, color: 0x4ade80 }, // Eisbergsalat
    { x: -1.65, color: 0xef4444 }, // Tomaten
    { x: -1.1, color: 0x9333ea }, // Rotkohl
    { x: -0.55, color: 0xfef08a }, // Zwiebeln / Mais
    { x: 0.0, color: 0xf8fafc } // Knoblauchsoße
  ];
  toppings.forEach(({ x, color }) => {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.44), matSteel);
    tray.position.set(x, counterH + 0.08, counterZ + 0.1);
    counterGroup.add(tray);

    const fill = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.08, 0.38),
      new THREE.MeshStandardMaterial({ color, roughness: 0.7 })
    );
    fill.position.set(x, counterH + 0.11, counterZ + 0.1);
    counterGroup.add(fill);
  });

  // Glas-Nieschutz über den Zutaten
  const sneezeFront = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.46, 0.04), matGlass);
  sneezeFront.position.set(-1.1, counterH + 0.29, counterZ + 0.38);
  counterGroup.add(sneezeFront);
  const sneezeTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.04, 0.46), matGlass);
  sneezeTop.position.set(-1.1, counterH + 0.52, counterZ + 0.17);
  counterGroup.add(sneezeTop);

  // Kasse rechts auf der Theke
  const register = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.38), matDarkTrim);
  register.position.set(1.85, counterH + 0.18, counterZ);
  register.castShadow = true;
  counterGroup.add(register);

  // Servier-Teller-Position auf der Theke (für den bestellten Döner)
  const servedDoenerGroup = new THREE.Group();
  servedDoenerGroup.position.set(0.92, counterH + 0.07, counterZ + 0.12);
  servedDoenerGroup.visible = false;
  counterGroup.add(servedDoenerGroup);

  const paperWrap = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 })
  );
  paperWrap.rotation.x = Math.PI;
  paperWrap.position.y = 0.11;
  servedDoenerGroup.add(paperWrap);

  const breadTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 })
  );
  breadTop.position.y = 0.2;
  servedDoenerGroup.add(breadTop);

  const fillingBit = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.75 })
  );
  fillingBit.position.set(0, 0.23, 0.03);
  servedDoenerGroup.add(fillingBit);

  /* -----------------------------------------------------------------------
     6. DÖNERSPIESS-GRILL (HINTER DER THEKE, DREHEND & GLÜHEND)
     ----------------------------------------------------------------------- */
  const spitStation = new THREE.Group();
  spitStation.name = 'DoenerSpitStation';
  // Direkt hinter der Theke, leicht rechts vom Verkäufer, damit der Verkäufer daneben steht & schneiden kann
  spitStation.position.set(1.15, 0, -4.35);
  shopGroup.add(spitStation);

  // Unterschrank für den Dönergrill
  const grillCabinet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.92, 0.95), matSteel);
  grillCabinet.position.y = 0.46;
  grillCabinet.castShadow = true;
  grillCabinet.receiveShadow = true;
  spitStation.add(grillCabinet);

  // Edelstahl-Rückwand / Reflektor des Grills
  const grillHousing = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.32, 0.28), matSteel);
  grillHousing.position.set(0, 1.58, -0.26);
  grillHousing.castShadow = true;
  spitStation.add(grillHousing);

  // 4 glühende Keramik-Brenner (warmes Orange-Rot)
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xff5500,
    emissive: 0xff3b00,
    emissiveIntensity: 2.2,
    roughness: 0.4
  });
  for (let i = 0; i < 4; i++) {
    const burner = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.19, 0.05), glowMat);
    burner.position.set(0, 1.15 + i * 0.26, -0.1);
    spitStation.add(burner);
  }

  // Fett-Auffangschale
  const dripPan = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.08, 20), matSteel);
  dripPan.position.set(0, 0.96, 0.16);
  spitStation.add(dripPan);

  // Rotierende Spieß-Gruppe
  const spitPivot = new THREE.Group();
  spitPivot.position.set(0, 1.0, 0.16);
  spitStation.add(spitPivot);

  // Metall-Spießstange
  const skewerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.32, 12), matSteel);
  skewerRod.position.y = 0.62;
  spitPivot.add(skewerRod);

  // Konisch geschichteter Fleischspieß (oben breiter, unten schmaler)
  const meatMat = new THREE.MeshStandardMaterial({
    map: meatTex,
    roughness: 0.52,
    metalness: 0.08
  });
  const meatCone = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.13, 0.96, 24, 6), meatMat);
  meatCone.position.y = 0.56;
  meatCone.castShadow = true;
  spitPivot.add(meatCone);

  // Kleine geschichtete Fleischringe für plastische Silhouette
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const rad = THREE.MathUtils.lerp(0.15, 0.285, t);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad - 0.02, 0.026, 8, 20), meatMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.16 + t * 0.8;
    spitPivot.add(ring);
  }

  // Warmes Punktlicht direkt vom Dönergrill
  const grillLight = new THREE.PointLight(0xff6b2b, 2.2, 5.5, 1.6);
  grillLight.position.set(1.15, 1.65, -3.95);
  shopGroup.add(grillLight);

  /* -----------------------------------------------------------------------
     6b. ZWEITER DREHENDER DÖNERSPIESS: WEISSWURST-SPIESS (NEBEN DEM DÖNERSPIESS)
     ----------------------------------------------------------------------- */
  const weisswurstTex = createCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f3eedc';
    ctx.fillRect(0, 0, w, h);
    // Feine cremige Struktur
    for (let y = 0; y < h; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(232, 223, 197, 0.55)' : 'rgba(255, 252, 240, 0.45)';
      ctx.fillRect(0, y, w, 6);
    }
    // Authentische grüne Petersilien-Sprenkel
    for (let i = 0; i < 320; i++) {
      ctx.fillStyle = Math.random() > 0.35 ? 'rgba(34, 120, 56, 0.72)' : 'rgba(74, 158, 84, 0.65)';
      const px = Math.random() * w;
      const py = Math.random() * h;
      ctx.fillRect(px, py, 2 + Math.random() * 4, 2 + Math.random() * 3);
    }
  });
  weisswurstTex.wrapS = weisswurstTex.wrapT = THREE.RepeatWrapping;

  const wwSignTex = createCanvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    // Bayerisch-blaue Rauten-Kante oben & unten
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillRect(0, h - 24, w, 24);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WEISSWURST-SPIESS', w / 2, h * 0.52);
  });

  const wwStation = new THREE.Group();
  wwStation.name = 'WeisswurstSpitStation';
  wwStation.position.set(2.38, 0, -4.35);
  shopGroup.add(wwStation);

  // Unterschrank + Schild
  const wwCabinet = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.92, 0.92), matSteel);
  wwCabinet.position.y = 0.46;
  wwCabinet.castShadow = true;
  wwCabinet.receiveShadow = true;
  wwStation.add(wwCabinet);

  const wwSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.26, 0.03),
    new THREE.MeshStandardMaterial({ map: wwSignTex, roughness: 0.4 })
  );
  wwSign.position.set(0, 0.68, 0.47);
  wwStation.add(wwSign);

  // Edelstahl-Grillgehäuse + sanft glühende Brenner
  const wwHousing = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.32, 0.26), matSteel);
  wwHousing.position.set(0, 1.58, -0.26);
  wwHousing.castShadow = true;
  wwStation.add(wwHousing);

  const wwGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff7a29,
    emissive: 0xff5a14,
    emissiveIntensity: 1.65,
    roughness: 0.4
  });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.05), wwGlowMat);
    b.position.set(0, 1.15 + i * 0.26, -0.11);
    wwStation.add(b);
  }

  const wwDripPan = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.25, 0.08, 20), matSteel);
  wwDripPan.position.set(0, 0.96, 0.16);
  wwStation.add(wwDripPan);

  // Rotierender Weißwurst-Spieß
  const wwSpitPivot = new THREE.Group();
  wwSpitPivot.position.set(0, 1.0, 0.16);
  wwStation.add(wwSpitPivot);

  const wwRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.32, 12), matSteel);
  wwRod.position.y = 0.62;
  wwSpitPivot.add(wwRod);

  const matWeisswurst = new THREE.MeshStandardMaterial({
    map: weisswurstTex,
    color: 0xfaf7eb,
    roughness: 0.36,
    metalness: 0.04
  });

  // Konischer Kern im Dönerspieß-Stil (helle Weißwurst-Masse)
  const wwCore = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.1, 0.88, 20), matWeisswurst);
  wwCore.position.y = 0.54;
  wwCore.castShadow = true;
  wwSpitPivot.add(wwCore);

  // 20 klar erkennbare, pralle Weißwürste aufgespießt in versetzten Ebenen (Kegelform)
  const sausageGeom = new THREE.CapsuleGeometry(0.046, 0.16, 8, 14);
  for (let layer = 0; layer < 7; layer++) {
    const t = layer / 6;
    const y = 0.16 + t * 0.78;
    const count = layer < 2 ? 2 : 3;
    const radialOut = THREE.MathUtils.lerp(0.08, 0.18, t);
    for (let j = 0; j < count; j++) {
      const ang = (j / count) * Math.PI * 2 + layer * 0.72;
      const wurst = new THREE.Mesh(sausageGeom, matWeisswurst);
      wurst.position.set(Math.cos(ang) * radialOut, y, Math.sin(ang) * radialOut);
      // Quer/leicht schräg auf dem Spieß aufgespießt
      wurst.rotation.set(0.22 * (j % 2 === 0 ? 1 : -1), ang + Math.PI / 2, Math.PI / 2 + 0.14);
      wurst.scale.set(1.0, 0.85 + t * 0.4, 1.0);
      wurst.castShadow = true;
      wwSpitPivot.add(wurst);
    }
  }

  // Kleine Zier-Weißwurst quer oben auf der Spießspitze + Petersilie
  const topWurst = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.22, 8, 14), matWeisswurst);
  topWurst.position.set(0, 1.02, 0);
  topWurst.rotation.z = Math.PI / 2 + 0.12;
  topWurst.castShadow = true;
  wwSpitPivot.add(topWurst);

  // Leichter Dampf / Wärme-Partikel über dem Spieß
  const steamParticles = [];
  const steamMat = new THREE.MeshBasicMaterial({
    color: 0xfff7ed,
    transparent: true,
    opacity: 0.25,
    depthWrite: false
  });
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.06 + (i % 3) * 0.02, 8, 8), steamMat.clone());
    p.position.set(
      1.15 + (Math.random() - 0.5) * 0.26,
      2.05 + (i / 8) * 0.85,
      -4.18 + (Math.random() - 0.5) * 0.22
    );
    p.userData = { phase: i * 0.85, baseX: p.position.x, baseZ: p.position.z };
    shopGroup.add(p);
    steamParticles.push(p);
  }

  /* -----------------------------------------------------------------------
     7. WEITERE LADEN-DEKO (MENÜTAFEL, KÜHLSCHRANK, STEHTISCH, LAMPEN)
     ----------------------------------------------------------------------- */
  // Menütafel an der Rückwand
  const menuBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.5, 0.08),
    new THREE.MeshStandardMaterial({ map: menuTex, emissive: 0x111111, roughness: 0.4 })
  );
  menuBoard.position.set(-1.35, 2.35, ROOM.minZ + 0.16);
  shopGroup.add(menuBoard);

  // Getränkekühlschrank rechts an der Wand
  const fridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 2.05, 0.82),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.25 })
  );
  fridge.position.set(3.85, 1.025, -4.85);
  fridge.castShadow = true;
  shopGroup.add(fridge);

  const fridgeDoor = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.55, 0.06), matGlass);
  fridgeDoor.position.set(3.85, 1.15, -4.42);
  shopGroup.add(fridgeDoor);

  // Bunte Getränkedosen im Kühlschrank
  const drinkColors = [0xef4444, 0xf59e0b, 0x3b82f6, 0x10b981];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const can = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10),
        new THREE.MeshStandardMaterial({ color: drinkColors[(row + col) % drinkColors.length], roughness: 0.35 })
      );
      can.position.set(3.58 + col * 0.18, 0.65 + row * 0.44, -4.62);
      shopGroup.add(can);
    }
  }

  // Stehtisch im Gastraum (links vorne)
  const tableX = -3.15;
  const tableZ = -0.15;
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 20), matWood);
  tableTop.position.set(tableX, 1.02, tableZ);
  tableTop.castShadow = true;
  shopGroup.add(tableTop);
  const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.0, 12), matDarkTrim);
  tableLeg.position.set(tableX, 0.5, tableZ);
  shopGroup.add(tableLeg);
  colliders.push({
    minX: tableX - 0.56,
    maxX: tableX + 0.56,
    minZ: tableZ - 0.56,
    maxZ: tableZ + 0.56,
    isActive: () => true
  });

  // Warme Innenbeleuchtung (3 Decken-Punktlichter + Lampenschirme)
  const lampPositions = [
    [-2.0, 3.1, -0.5],
    [1.8, 3.1, -0.5],
    [-0.3, 3.1, -3.2]
  ];
  lampPositions.forEach(([lx, ly, lz]) => {
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.18, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x18181b, side: THREE.DoubleSide, roughness: 0.5 })
    );
    shade.position.set(lx, ly, lz);
    shopGroup.add(shade);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb })
    );
    bulb.position.set(lx, ly - 0.06, lz);
    shopGroup.add(bulb);

    const light = new THREE.PointLight(0xffe7ba, 2.4, 9.5, 1.5);
    light.position.set(lx, ly - 0.15, lz);
    shopGroup.add(light);
  });

  /* -----------------------------------------------------------------------
     8. UPDATE (SPIESS-ROTATION, DAMPF, AUTOMATISCHE TÜR) & KOLLISIONEN
     ----------------------------------------------------------------------- */
  let doorOpenAmount = 0; // 0 = zu, 1 = offen

  function isPointInsideShop(x, z) {
    return x > ROOM.minX + 0.2 && x < ROOM.maxX - 0.2 && z > ROOM.minZ + 0.2 && z < ROOM.maxZ;
  }

  function update(dt, elapsed, playerPos) {
    // Dönerspieß & Weißwurst-Spieß langsam drehen
    spitPivot.rotation.y += dt * 0.75;
    wwSpitPivot.rotation.y -= dt * 0.68;

    // Glüh-Flimmern leicht animieren
    grillLight.intensity = 2.05 + Math.sin(elapsed * 5.2) * 0.22;

    // Dampfpartikel über dem Spieß aufsteigen lassen
    for (const p of steamParticles) {
      p.position.y += dt * 0.34;
      p.position.x = p.userData.baseX + Math.sin(elapsed * 1.8 + p.userData.phase) * 0.06;
      if (p.position.y > 2.95) {
        p.position.y = 2.02;
      }
      const norm = (p.position.y - 2.02) / 0.93;
      p.material.opacity = Math.sin(norm * Math.PI) * 0.24;
      const sc = 0.8 + norm * 0.9;
      p.scale.setScalar(sc);
    }

    // Automatische Tür öffnen, sobald der Avatar nah am Eingang ist
    let shouldOpen = false;
    if (playerPos) {
      const distDoor = Math.hypot(playerPos.x, playerPos.z - ROOM.maxZ);
      shouldOpen = distDoor < 2.55;
    }
    const targetOpen = shouldOpen ? 1 : 0;
    doorOpenAmount = THREE.MathUtils.lerp(doorOpenAmount, targetOpen, Math.min(1, dt * 5.5));
    const maxAngle = Math.PI * 0.48;
    doorLeftPivot.rotation.y = doorOpenAmount * maxAngle;
    doorRightPivot.rotation.y = -doorOpenAmount * maxAngle;
  }

  /**
   * Hält den Spieler-Avatar außerhalb von Wänden, Theke und Stehtisch.
   */
  function resolveAvatarCollision(player, radius = 0.32) {
    for (const box of colliders) {
      if (!box.isActive()) continue;
      const closestX = Math.max(box.minX, Math.min(player.x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(player.z, box.maxZ));
      const dx = player.x - closestX;
      const dz = player.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          player.x += (dx / dist) * push;
          player.z += (dz / dist) * push;
        } else {
          // Fallback: entlang der kürzesten Achse herausschieben
          const penLeft = Math.abs(player.x - box.minX);
          const penRight = Math.abs(box.maxX - player.x);
          const penFront = Math.abs(box.maxZ - player.z);
          const penBack = Math.abs(player.z - box.minZ);
          const m = Math.min(penLeft, penRight, penFront, penBack);
          if (m === penFront) player.z = box.maxZ + radius;
          else if (m === penBack) player.z = box.minZ - radius;
          else if (m === penLeft) player.x = box.minX - radius;
          else player.x = box.maxX + radius;
        }
      }
    }
  }

  function setServedDoenerVisible(visible) {
    servedDoenerGroup.visible = Boolean(visible);
  }

  return {
    root: shopGroup,
    ROOM,
    spitWorldPos: new THREE.Vector3(1.15, 1.52, -4.19),
    counterStandPoint: new THREE.Vector3(0.15, 0, -1.02), // Idealer Stehplatz vor der Theke
    vendorAnchorPos: new THREE.Vector3(0.15, 0, -3.15), // Standplatz des Verkäufers hinter der Theke
    doorCenterPos: new THREE.Vector3(0, 0, ROOM.maxZ),
    isPointInsideShop,
    resolveAvatarCollision,
    setServedDoenerVisible,
    update
  };
}
