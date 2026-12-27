import * as THREE from 'three';

/**
 * Authentisches Allgäuer Auwald- / Bruchwald-Wäldchen nach den 2 Referenzfotos:
 * - Vorfrühlings-/Spätwinter-Stimmung: Laubbrauner Waldboden, Moosflecken, helle Holzspäne
 * - Lichter Stangenwald aus schlanken, kahlen Birken (weiß mit schwarzen Querstrichen)
 *   und moosigen Erlen/Weiden + vereinzelt dunkle Fichten am fernen Waldrand
 * - Hohes, trockenes beiges Schilf / Röhricht entlang des dunklen Feuchtwald-Bachs
 * - Typische Biber-Fraßspuren: stehende Bäume mit Sanduhr-Nagekerbe + Spänering,
 *   spitz abgenagte Stümpfe & lange, abgeschälte umgefallene Stämme
 * - 3 authentische Rundholz-Stapel (an Bäume gelehnt, wie auf Foto 1) + lockere Holzhaufen & Reisig
 * - Hochperformant via geteilte Geometrien, Canvas-Texturen & InstancedMesh
 */
export function createBiberForestEnvironment({ scene, worldHalf = 40, maxAnisotropy = 4 }) {
  const envGroup = new THREE.Group();
  envGroup.name = 'BiberForestEnvironment';
  scene.add(envGroup);

  const colliders = []; // { x, z, r }

  let seed = 73129;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  // =========================================================================
  // 1. PROZEDURALE TEXTUREN (LAUBBODEN, BIRKENRINDE, MOOSIGE ERLENRINDE)
  // =========================================================================
  function createLeafLitterTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Erdig-braune Basis (wie auf Foto 1 & 2)
    ctx.fillStyle = '#4e3c2c';
    ctx.fillRect(0, 0, 512, 512);

    // Feuchte Boden-Flecken & leichte Moos-Schattierungen
    const soilPalette = ['#3d2f22', '#5b4633', '#66503a', '#443527', '#4a4c2d'];
    for (let i = 0; i < 380; i++) {
      ctx.fillStyle = soilPalette[Math.floor(rand() * soilPalette.length)];
      ctx.globalAlpha = 0.22 + rand() * 0.24;
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 512, 10 + rand() * 34, 8 + rand() * 24, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dichtes Herbstlaub (trockene braune, ockerfarbene & graubraune Blätter)
    const leafColors = ['#7c5c3e', '#94704d', '#624831', '#a8855c', '#533d2a', '#b6966b', '#6d5841'];
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = leafColors[Math.floor(rand() * leafColors.length)];
      ctx.globalAlpha = 0.35 + rand() * 0.45;
      ctx.save();
      ctx.translate(rand() * 512, rand() * 512);
      ctx.rotate(rand() * Math.PI);
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.5 + rand() * 4.5, 1.3 + rand() * 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Kleine graue Zweige & vereinzelte grüne Moos-/Kräuterpunkte
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 240; i++) {
      ctx.strokeStyle = rand() > 0.3 ? '#4b3b2c' : '#7b6b58';
      ctx.lineWidth = 1 + rand() * 1.5;
      const x = rand() * 512;
      const y = rand() * 512;
      const a = rand() * Math.PI * 2;
      const l = 6 + rand() * 18;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#556e32' : '#435b28';
      ctx.globalAlpha = 0.35 + rand() * 0.3;
      ctx.beginPath();
      ctx.arc(rand() * 512, rand() * 512, 2 + rand() * 5, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(18, 18);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAnisotropy;
    return tex;
  }

  function createBirchBarkTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#d8d5cd';
    ctx.fillRect(0, 0, 256, 512);

    // Dunkler, rauer Stammfuß (weicher Übergang, kein hartes Aliasing)
    const grad = ctx.createLinearGradient(0, 512, 0, 388);
    grad.addColorStop(0, '#2e2822');
    grad.addColorStop(0.6, '#4c453b');
    grad.addColorStop(1, 'rgba(216,213,205,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 388, 256, 124);

    // Weiche, breitere Birken-Rindenstreifen (Anti-Moiré / flimmerfrei in der Bewegung!)
    for (let i = 0; i < 64; i++) {
      ctx.fillStyle = rand() > 0.3 ? '#433d36' : '#7a746a';
      ctx.globalAlpha = 0.42 + rand() * 0.3;
      const y = rand() * 470;
      const w = 22 + rand() * 68;
      const h = 5 + rand() * 9;
      ctx.beginPath();
      ctx.ellipse(rand() * 256, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAnisotropy;
    return tex;
  }

  function createMossyAlderTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#5e574a';
    ctx.fillRect(0, 0, 256, 512);

    // Weiche vertikale Rindenbahnen (ohne scharfe 1px-Linien)
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#4c453a' : '#6f6758';
      ctx.globalAlpha = 0.28;
      ctx.fillRect(rand() * 256, 0, 8 + rand() * 14, 512);
    }

    // Charakteristischer olivgrüner Moos-Streifen
    const mossGrad = ctx.createLinearGradient(0, 0, 256, 0);
    mossGrad.addColorStop(0, 'rgba(104, 114, 42, 0.62)');
    mossGrad.addColorStop(0.45, 'rgba(92, 102, 38, 0.34)');
    mossGrad.addColorStop(0.85, 'rgba(80, 82, 46, 0.08)');
    ctx.fillStyle = mossGrad;
    ctx.globalAlpha = 1;
    ctx.fillRect(0, 0, 256, 512);

    // Weiche Flechtenflecken
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = '#c8ccc1';
      ctx.globalAlpha = 0.35 + rand() * 0.28;
      ctx.beginPath();
      ctx.ellipse(rand() * 256, rand() * 512, 6 + rand() * 11, 7 + rand() * 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAnisotropy;
    return tex;
  }

  // =========================================================================
  // 2. WALDBODEN, FEUCHTWIESEN-HINTERGRUND, SÄGESPÄNE & WALD-BACHLAUF
  // =========================================================================
  const groundSize = worldHalf * 2 + 52;
  const floorMat = new THREE.MeshStandardMaterial({
    map: createLeafLitterTexture(),
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.02
  });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  envGroup.add(floorMesh);

  // Grüne Feuchtwiese hinter dem Stangenwald im Hintergrund (wie auf Foto 1 hinten sichtbar!)
  const meadowMat = new THREE.MeshStandardMaterial({ color: 0x627a3d, roughness: 0.95 });
  const meadowBack = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, 26), meadowMat);
  meadowBack.rotation.x = -Math.PI / 2;
  meadowBack.position.set(0, 0.008, -worldHalf - 6);
  meadowBack.receiveShadow = true;
  envGroup.add(meadowBack);

  // Dezente Sägespäne-/Holzspäne-Teppiche um den Arbeitsplatz & die Holzstapel (wie Foto 1 Vordergrund!)
  const sawdustMat = new THREE.MeshStandardMaterial({
    color: 0xc9b086,
    roughness: 0.95,
    transparent: true,
    opacity: 0.62,
    depthWrite: false
  });
  const sawdustPatches = [
    [1.8, -1.6, 3.6, 2.4, 0.3],
    [4.6, -2.5, 2.8, 2.0, -0.4],
    [-16.2, -10.8, 3.4, 2.5, 0.5],
    [16.8, -14.4, 3.4, 2.4, -0.6],
    [-5.8, -6.2, 1.8, 1.5, 0.2],
    [-12.2, -14.8, 2.2, 1.8, 0.1]
  ];
  const circleGeo = new THREE.CircleGeometry(1, 16);
  sawdustPatches.forEach(([x, z, sx, sz, rot]) => {
    const p = new THREE.Mesh(circleGeo, sawdustMat);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = rot;
    p.position.set(x, 0.016, z);
    p.scale.set(sx, sz, 1);
    p.receiveShadow = true;
    envGroup.add(p);
  });

  // Dunkler, spiegelnder Feuchtwald-Bach / Tümpel im Norden & Nordwesten (wie Foto 2!)
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x263532,
    roughness: 0.18,
    metalness: 0.25,
    transparent: true,
    opacity: 0.9
  });
  const mudBankMat = new THREE.MeshStandardMaterial({ color: 0x3b3126, roughness: 0.96 });
  const brookPoints = [
    [-36, -23], [-25, -26.5], [-15, -29.2], [-4, -29.8], [7, -30.5], [18, -29.0], [29, -26.2], [38, -24.0]
  ];
  for (let i = 0; i < brookPoints.length - 1; i++) {
    const [x1, z1] = brookPoints[i];
    const [x2, z2] = brookPoints[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1) + 1.4;
    const angle = Math.atan2(x2 - x1, z2 - z1);

    const bank = new THREE.Mesh(new THREE.PlaneGeometry(6.2, len), mudBankMat);
    bank.rotation.x = -Math.PI / 2;
    bank.rotation.z = -angle;
    bank.position.set((x1 + x2) / 2, 0.012, (z1 + z2) / 2);
    bank.receiveShadow = true;
    envGroup.add(bank);

    const water = new THREE.Mesh(new THREE.PlaneGeometry(4.0, len), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.rotation.z = -angle;
    water.position.set((x1 + x2) / 2, 0.026, (z1 + z2) / 2);
    envGroup.add(water);
  }

  // =========================================================================
  // 3. MATERIALIEN & GEOMETRIEN (AUWALD-BIRKEN, MOOSIGE ERLEN, HOLZ, SCHILF)
  // =========================================================================
  const birchBarkMat = new THREE.MeshStandardMaterial({ map: createBirchBarkTexture(), roughness: 0.96, metalness: 0 });
  const alderBarkMat = new THREE.MeshStandardMaterial({ map: createMossyAlderTexture(), roughness: 0.97, metalness: 0 });
  const darkBarkMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.97, metalness: 0 });
  const midBarkMat = new THREE.MeshStandardMaterial({ color: 0x674e38, roughness: 0.96, metalness: 0 });
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x46392e, roughness: 0.98, metalness: 0 });
  const freshWoodMat = new THREE.MeshStandardMaterial({ color: 0xe9c987, roughness: 0.88, metalness: 0 });
  const freshCutMat = new THREE.MeshStandardMaterial({ color: 0xf1d494, roughness: 0.86, metalness: 0 });
  const peeledLogMat = new THREE.MeshStandardMaterial({ color: 0xdcc599, roughness: 0.9, metalness: 0 });

  // Kleiner Biberdamm aus Ästen am Waldbach bei (2.5, -30.2)
  const damGroup = new THREE.Group();
  damGroup.position.set(2.5, 0, -30.2);
  const damStickGeo = new THREE.CylinderGeometry(0.05, 0.08, 2.3, 6);
  for (let i = 0; i < 18; i++) {
    const stick = new THREE.Mesh(damStickGeo, i % 3 === 0 ? peeledLogMat : darkBarkMat);
    stick.position.set((rand() - 0.5) * 3.4, 0.14 + rand() * 0.4, (rand() - 0.5) * 1.4);
    stick.rotation.set((rand() - 0.5) * 0.85, rand() * Math.PI, Math.PI / 2 + (rand() - 0.5) * 0.45);
    damGroup.add(stick);
  }
  envGroup.add(damGroup);
  colliders.push({ x: 2.5, z: -30.2, r: 1.8 });

  // Schlanke, hohe, kahle Stangenwald-Bäume (Anti-Aliasing-optimierte Durchmesser ohne Sub-Pixel-Flimmern)
  const tallTrunkGeo = new THREE.CylinderGeometry(0.115, 0.19, 9.2, 8);
  const branchGeo = new THREE.CylinderGeometry(0.032, 0.058, 2.8, 6);
  const fineTwigGeo = new THREE.CylinderGeometry(0.022, 0.036, 1.8, 5);

  function addSlenderTree(x, z, {
    isBirch = false,
    scaleY = 1.0,
    scaleR = 1.0,
    leanX = 0,
    leanZ = 0,
    castShadow = true,
    withCollider = true,
    chewedBase = false
  } = {}) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rand() * Math.PI * 2;
    g.rotation.x = leanX;
    g.rotation.z = leanZ;

    const barkMat = isBirch ? birchBarkMat : (rand() > 0.25 ? alderBarkMat : darkBarkMat);

    if (chewedBase) {
      // Stehender Baum mit extrem typischer Biber-Sanduhr-Nagekerbe ganz unten (wie auf Foto 2!)
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scaleR, 0.2 * scaleR, 0.3, 7), barkMat);
      foot.position.y = 0.15;
      g.add(foot);

      const coneUp = new THREE.Mesh(new THREE.ConeGeometry(0.15 * scaleR, 0.34, 7), freshWoodMat);
      coneUp.position.y = 0.44;
      g.add(coneUp);

      const coneDown = new THREE.Mesh(new THREE.ConeGeometry(0.15 * scaleR, 0.34, 7), freshWoodMat);
      coneDown.rotation.x = Math.PI;
      coneDown.position.y = 0.72;
      g.add(coneDown);

      const upperTrunk = new THREE.Mesh(tallTrunkGeo, barkMat);
      upperTrunk.scale.set(scaleR, scaleY * 0.9, scaleR);
      upperTrunk.position.y = 0.82 + 4.14 * scaleY;
      upperTrunk.castShadow = castShadow;
      g.add(upperTrunk);
    } else {
      const trunk = new THREE.Mesh(tallTrunkGeo, barkMat);
      trunk.scale.set(scaleR, scaleY, scaleR);
      trunk.position.y = 4.6 * scaleY;
      trunk.castShadow = castShadow;
      trunk.receiveShadow = false; // Vermeidet Shadow-Acne-Flimmern auf dünnen Stämmen!
      g.add(trunk);
    }

    // Kahle obere Hauptäste & feines Geäst (wie in Foto 1 & 2)
    const branchCount = 4 + Math.floor(rand() * 3);
    for (let i = 0; i < branchCount; i++) {
      const bH = (4.2 + rand() * 4.4) * scaleY;
      const bYaw = (i / branchCount) * Math.PI * 2 + (rand() - 0.5) * 0.7;
      const bTilt = 0.35 + rand() * 0.45;
      const bPivot = new THREE.Group();
      bPivot.position.y = bH;
      bPivot.rotation.y = bYaw;

      const br = new THREE.Mesh(branchGeo, twigMat);
      br.position.set(Math.sin(bTilt) * 1.2, Math.cos(bTilt) * 1.2, 0);
      br.rotation.z = -bTilt;
      bPivot.add(br);

      const tw = new THREE.Mesh(fineTwigGeo, twigMat);
      tw.position.set(Math.sin(bTilt) * 2.1, Math.cos(bTilt) * 2.1 + 0.55, 0.28);
      tw.rotation.z = -bTilt * 0.65;
      tw.rotation.x = 0.35;
      bPivot.add(tw);

      g.add(bPivot);
    }

    envGroup.add(g);
    if (withCollider) colliders.push({ x, z, r: Math.max(0.28, 0.25 * scaleR) });
  }

  // Einzelne ferne dunkle Fichten-Silhouetten ganz am Horizont (wie im Hintergrund von Foto 2)
  const spruceMat = new THREE.MeshStandardMaterial({ color: 0x263a2a, roughness: 0.95 });
  const spCone1 = new THREE.ConeGeometry(2.1, 4.2, 7);
  const spCone2 = new THREE.ConeGeometry(1.5, 3.8, 7);
  const spCone3 = new THREE.ConeGeometry(0.95, 3.0, 7);
  function addDistantSpruce(x, z, scale = 1.2) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    const trunk = new THREE.Mesh(tallTrunkGeo, darkBarkMat);
    trunk.position.y = 4.6;
    trunk.scale.set(1.3, 1.0, 1.3);
    g.add(trunk);
    const c1 = new THREE.Mesh(spCone1, spruceMat);
    c1.position.y = 4.4;
    g.add(c1);
    const c2 = new THREE.Mesh(spCone2, spruceMat);
    c2.position.y = 6.9;
    g.add(c2);
    const c3 = new THREE.Mesh(spCone3, spruceMat);
    c3.position.y = 9.2;
    g.add(c3);
    envGroup.add(g);
  }

  // =========================================================================
  // 4. BIBER-STÜMPFE, SÄGE-STÜMPFE & GEFÄLLTE / ABGESCHÄLTE STÄMME (FOTO 1 & 2)
  // =========================================================================
  const stumpCylGeo = new THREE.CylinderGeometry(0.2, 0.26, 0.36, 8);
  const stumpConeGeo = new THREE.ConeGeometry(0.2, 0.32, 8);
  const broadStumpGeo = new THREE.CylinderGeometry(0.36, 0.48, 0.56, 10);
  const broadCapGeo = new THREE.CircleGeometry(0.355, 10);
  const longFallenGeo = new THREE.CylinderGeometry(0.11, 0.16, 6.4, 7);
  const fallenTipGeo = new THREE.ConeGeometry(0.16, 0.42, 7);

  // Sammelliste für Holzspäne (1 InstancedMesh Draw Call!)
  const chipPlacements = [];
  function queueChipsAround(x, z, count = 14, radius = 0.85) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.25 + rand() * radius;
      chipPlacements.push({
        x: x + Math.cos(a) * r,
        z: z + Math.sin(a) * r,
        rotY: rand() * Math.PI * 2,
        sx: 0.7 + rand() * 1.1,
        sz: 0.6 + rand() * 1.0
      });
    }
  }

  // Vom Biber spitz abgenagter Stumpf + langer, abgeschälter umgefallener Stamm (wie Foto 2!)
  function addBeaverFelledLog(x, z, fallAngle, peeled = true) {
    const stump = new THREE.Group();
    stump.position.set(x, 0, z);
    const base = new THREE.Mesh(stumpCylGeo, alderBarkMat);
    base.position.y = 0.18;
    base.castShadow = true;
    stump.add(base);

    const tip = new THREE.Mesh(stumpConeGeo, freshWoodMat);
    tip.position.y = 0.52;
    tip.castShadow = true;
    stump.add(tip);
    envGroup.add(stump);
    colliders.push({ x, z, r: 0.38 });
    queueChipsAround(x, z, 18, 0.9);

    // Langer, schlanker gefällter Baumstamm am Boden (oft vom Biber hell abgeschält wie auf Foto 2!)
    const fx = x + Math.sin(fallAngle) * 0.75;
    const fz = z + Math.cos(fallAngle) * 0.75;
    const fallen = new THREE.Group();
    fallen.position.set(fx, 0.15, fz);
    fallen.rotation.y = fallAngle;

    const log = new THREE.Mesh(longFallenGeo, peeled ? peeledLogMat : midBarkMat);
    log.rotation.x = Math.PI / 2;
    log.position.z = 3.2;
    log.castShadow = true;
    log.receiveShadow = true;
    fallen.add(log);

    const chewedEnd = new THREE.Mesh(fallenTipGeo, freshWoodMat);
    chewedEnd.rotation.x = -Math.PI / 2;
    chewedEnd.position.z = -0.2;
    fallen.add(chewedEnd);

    // Kahle Äste an der Spitze des gefällten Baumes
    for (let i = 0; i < 4; i++) {
      const br = new THREE.Mesh(branchGeo, twigMat);
      br.scale.setScalar(0.7);
      br.position.set((i % 2 === 0 ? 1 : -1) * 0.45, 0.18 + rand() * 0.15, 4.6 + i * 0.5);
      br.rotation.z = (i % 2 === 0 ? -1 : 1) * (0.9 + rand() * 0.4);
      br.rotation.x = 0.4;
      fallen.add(br);
    }

    envGroup.add(fallen);
    colliders.push({ x: fx + Math.sin(fallAngle) * 2.1, z: fz + Math.cos(fallAngle) * 2.1, r: 0.45 });
    colliders.push({ x: fx + Math.sin(fallAngle) * 4.4, z: fz + Math.cos(fallAngle) * 4.4, r: 0.45 });
  }

  // Glatt abgesägter breiter Baumstumpf (Multi-Material: Rinde außen, frische Schnittfläche oben – 0 Z-Fighting!)
  const cutStumpMats = [midBarkMat, freshCutMat, midBarkMat];
  function addCutStump(x, z, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);

    const body = new THREE.Mesh(broadStumpGeo, cutStumpMats);
    body.position.y = 0.28;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    envGroup.add(g);
    colliders.push({ x, z, r: 0.48 * scale });
    queueChipsAround(x, z, 10, 0.8);
  }

  // =========================================================================
  // 5. 3 AUTHENTISCHE RUNDHOLZ-STAPEL (WIE FOTO 1) + LOCKERE HOLZHAUFEN & REISIG
  // =========================================================================
  const stackLogGeo = new THREE.CylinderGeometry(0.095, 0.105, 1.05, 8);
  const stackLogMats = [
    [birchBarkMat, freshCutMat, freshCutMat],
    [darkBarkMat, freshCutMat, freshCutMat],
    [midBarkMat, freshCutMat, freshCutMat]
  ];

  const woodpileSpots = [
    { x: 4.9, z: -4.2, rotY: -0.35, label: 'Start-Holzstapel' },
    { x: -16.4, z: -11.2, rotY: 0.55, label: 'West-Holzstapel' },
    { x: 17.2, z: -14.2, rotY: -0.78, label: 'Ost-Holzstapel' }
  ];

  // Authentischer, keilförmig an eine Birke gelehnter Rundholz-Stapel (Multi-Material, 100% ohne Z-Fighting!)
  function addNaturalWoodpile(x, z, rotY = 0) {
    const pile = new THREE.Group();
    pile.position.set(x, 0, z);
    pile.rotation.y = rotY;

    // 7 gestaffelte Reihen (links flach ansteigend, rechts hoch an den Birkenstamm gelehnt!)
    const rowSpecs = [
      { count: 13, startIdx: 0, y: 0.10 },
      { count: 11, startIdx: 2, y: 0.28 },
      { count: 9, startIdx: 4, y: 0.46 },
      { count: 7, startIdx: 6, y: 0.64 },
      { count: 6, startIdx: 7, y: 0.82 },
      { count: 4, startIdx: 9, y: 1.00 },
      { count: 3, startIdx: 10, y: 1.18 }
    ];

    rowSpecs.forEach((row) => {
      for (let i = 0; i < row.count; i++) {
        const col = row.startIdx + i;
        const lx = -1.45 + col * 0.22 + (rand() - 0.5) * 0.025;
        const lz = (rand() - 0.5) * 0.08;
        const rScale = 0.85 + rand() * 0.3;
        const matSet = i % 3 === 0 ? stackLogMats[0] : (i % 2 === 0 ? stackLogMats[1] : stackLogMats[2]);
        const log = new THREE.Mesh(stackLogGeo, matSet);
        log.rotation.x = Math.PI / 2;
        log.scale.set(rScale, 1, rScale);
        log.position.set(lx, row.y, lz);
        log.castShadow = row.y > 0.6;
        log.receiveShadow = false;
        pile.add(log);
      }
    });

    // Stützende Birke rechts am hohen Ende des Stapels (exakt wie Foto 1!)
    const propBirch = new THREE.Mesh(tallTrunkGeo, birchBarkMat);
    propBirch.scale.set(1.05, 0.95, 1.05);
    propBirch.position.set(1.56, 4.35, 0.08);
    propBirch.rotation.z = 0.08;
    propBirch.castShadow = true;
    pile.add(propBirch);

    envGroup.add(pile);
    colliders.push({ x, z, r: 1.65 });
    queueChipsAround(x, z, 20, 2.2);
  }

  woodpileSpots.forEach((wp) => addNaturalWoodpile(wp.x, wp.z, wp.rotY));

  // Lockerer Haufen frisch gesägter kurzer Holzklötze am Boden (Multi-Material – 0 Z-Fighting!)
  const shortLogGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.72, 10);
  const shortLogMatsAlder = [alderBarkMat, freshCutMat, freshCutMat];
  const shortLogMatsMid = [midBarkMat, freshCutMat, freshCutMat];
  function addLooseLogHeap(x, z, count = 12) {
    const heap = new THREE.Group();
    heap.position.set(x, 0, z);
    for (let i = 0; i < count; i++) {
      const layer = i >= 7 ? 1 : 0;
      const lx = (rand() - 0.5) * (layer ? 1.25 : 2.1);
      const lz = (rand() - 0.5) * (layer ? 0.95 : 1.5);
      const sc = 0.78 + rand() * 0.45;
      const ly = 0.12 * sc + layer * 0.21;

      const m = new THREE.Mesh(shortLogGeo, i % 3 === 0 ? shortLogMatsAlder : shortLogMatsMid);
      m.position.set(lx, ly, lz);
      m.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI, Math.PI / 2 + (rand() - 0.5) * 0.18);
      m.scale.set(sc, 0.82 + rand() * 0.42, sc);
      m.castShadow = true;
      m.receiveShadow = false;
      heap.add(m);
    }
    envGroup.add(heap);
    colliders.push({ x, z, r: 1.05 });
    queueChipsAround(x, z, 16, 1.5);
  }

  addLooseLogHeap(-2.9, -2.8, 13);   // Vordergrund links (wie Foto 1!)
  addLooseLogHeap(3.6, -7.8, 10);    // Mitte rechts
  addLooseLogHeap(-13.8, -11.5, 11); // West-Lichtung
  addLooseLogHeap(14.5, -12.8, 11);  // Ost-Lichtung

  // Flache Reisig- & Asthaufen (wie Foto 1 links hinten)
  const brushStickGeo = new THREE.CylinderGeometry(0.018, 0.032, 2.2, 5);
  function addBrushwoodPile(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    for (let i = 0; i < 24; i++) {
      const st = new THREE.Mesh(brushStickGeo, twigMat);
      st.position.set((rand() - 0.5) * 2.4, 0.08 + rand() * 0.34, (rand() - 0.5) * 1.6);
      st.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI, Math.PI / 2 + (rand() - 0.5) * 0.35);
      g.add(st);
    }
    envGroup.add(g);
    colliders.push({ x, z, r: 1.15 });
  }
  addBrushwoodPile(-7.4, -3.5);
  addBrushwoodPile(9.5, -5.8);
  addBrushwoodPile(-6.5, -19.2);
  addBrushwoodPile(11.8, -21.0);

  // =========================================================================
  // 6. MARKANTE BIBER-FRAẞSTELLEN & BAUMSTÜMPFE ÜBER DIE 3 LICHTUNGEN VERTEILT
  // =========================================================================
  // Start-Lichtung (glatte Stümpfe wie Foto 1 + angenagte Bäume wie Foto 2)
  addCutStump(2.2, -3.6, 0.95);
  addCutStump(-0.9, -5.8, 0.85);
  addSlenderTree(-5.2, -5.5, { isBirch: false, scaleY: 0.95, scaleR: 1.05, leanZ: 0.14, chewedBase: true });
  queueChipsAround(-5.2, -5.5, 22, 1.0);
  addBeaverFelledLog(-6.2, -7.2, -2.05, true);

  // West-Lichtung (Biber 1)
  addSlenderTree(-10.2, -13.2, { isBirch: false, scaleY: 0.9, scaleR: 1.0, leanX: -0.1, chewedBase: true });
  queueChipsAround(-10.2, -13.2, 20, 0.95);
  addBeaverFelledLog(-15.5, -18.2, 2.25, true);
  addBeaverFelledLog(-9.6, -11.4, -1.85, false);

  // Ost-Lichtung (Biber 2)
  addSlenderTree(11.8, -7.2, { isBirch: true, scaleY: 1.0, scaleR: 1.0, leanZ: -0.11, chewedBase: true });
  queueChipsAround(11.8, -7.2, 20, 0.95);
  addBeaverFelledLog(12.2, -5.8, 1.35, true);
  addBeaverFelledLog(19.2, -8.2, -2.45, true);

  // Nord-Lichtung am Schilf-Bach (Biber 3 – genau wie Foto 2!)
  addSlenderTree(-3.4, -22.8, { isBirch: false, scaleY: 0.95, scaleR: 1.1, leanZ: 0.16, chewedBase: true });
  queueChipsAround(-3.4, -22.8, 26, 1.1);
  addSlenderTree(5.2, -23.6, { isBirch: false, scaleY: 0.92, scaleR: 0.95, leanX: 0.06, chewedBase: true });
  queueChipsAround(5.2, -23.6, 22, 1.0);
  addBeaverFelledLog(-5.4, -24.2, 1.25, true);
  addBeaverFelledLog(6.8, -22.6, -1.55, true);

  // =========================================================================
  // 7. LICHTER STANGENWALD (BIRKEN & MOOSIGE ERLEN, WIE FOTO 1 & 2)
  // =========================================================================
  const keepClearZones = [
    { x: 0, z: 0, r: 5.8 },
    { x: 4.9, z: -4.2, r: 3.6 },
    { x: -16.4, z: -11.2, r: 3.8 },
    { x: 17.2, z: -14.2, r: 3.8 },
    { x: -12.5, z: -15.0, r: 6.2 }, // Biber 1
    { x: 15.0, z: -9.8, r: 6.2 },   // Biber 2
    { x: 1.5, z: -24.8, r: 6.2 },   // Biber 3
    { x: -2.9, z: -2.8, r: 2.6 },
    { x: 0, z: -8.0, r: 3.6 },
    { x: 1.0, z: -16.0, r: 3.0 },
    { x: -6.5, z: -12.5, r: 3.0 },
    { x: 8.0, z: -8.8, r: 3.0 }
  ];

  function isClearForTree(x, z, extraR = 0) {
    if (z < -27.2 && z > -32.6) return false;
    for (const zc of keepClearZones) {
      const dx = x - zc.x;
      const dz = z - zc.z;
      const lim = zc.r + extraR;
      if (dx * dx + dz * dz < lim * lim) return false;
    }
    for (const c of colliders) {
      const dx = x - c.x;
      const dz = z - c.z;
      const lim = c.r + 1.35 + extraR;
      if (dx * dx + dz * dz < lim * lim) return false;
    }
    return true;
  }

  // Innere schlanke Baum-Gruppen (trennen die 3 Lichtungen wie ein echter Stangenwald!)
  const clusterCenters = [
    [-5.8, -16.8], [7.6, -15.8], [-10.5, -2.5], [10.8, 1.8],
    [-2.5, 9.5], [9.5, 10.5], [-14.2, 8.8], [21.5, 1.5], [-22.5, -4.0]
  ];
  clusterCenters.forEach(([cx, cz]) => {
    const count = 6 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i++) {
      const tx = cx + (rand() - 0.5) * 8.5;
      const tz = cz + (rand() - 0.5) * 8.5;
      if (!isClearForTree(tx, tz, 0.2)) continue;
      addSlenderTree(tx, tz, {
        isBirch: rand() > 0.52,
        scaleY: 0.85 + rand() * 0.45,
        scaleR: 0.78 + rand() * 0.55,
        leanX: (rand() - 0.5) * 0.1,
        leanZ: (rand() - 0.5) * 0.1,
        castShadow: true,
        withCollider: true
      });
    }
  });

  // Verstreute schlanke Birken & Erlen im äußeren Wäldchen (r = 16..35)
  for (let i = 0; i < 115; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 15 + rand() * 21;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist - 6;
    if (Math.abs(tx) > worldHalf - 2 || Math.abs(tz) > worldHalf - 2) continue;
    if (!isClearForTree(tx, tz, 0.15)) continue;
    addSlenderTree(tx, tz, {
      isBirch: rand() > 0.5,
      scaleY: 0.85 + rand() * 0.5,
      scaleR: 0.72 + rand() * 0.62,
      leanX: (rand() - 0.5) * 0.11,
      leanZ: (rand() - 0.5) * 0.11,
      castShadow: i % 2 === 0,
      withCollider: true
    });
  }

  // Dichter Stangenwald-Rahmen außen (ohne Shadow-Overhead, verschmilzt weich im Nebel!)
  const rimCount = 135;
  for (let i = 0; i < rimCount; i++) {
    const a = (i / rimCount) * Math.PI * 2 + (rand() - 0.5) * 0.04;
    const r = worldHalf - 2.5 + rand() * 8.5;
    const tx = Math.cos(a) * r;
    const tz = Math.sin(a) * r - 4;
    addSlenderTree(tx, tz, {
      isBirch: i % 3 === 0,
      scaleY: 0.95 + rand() * 0.55,
      scaleR: 0.8 + rand() * 0.55,
      leanX: (rand() - 0.5) * 0.12,
      leanZ: (rand() - 0.5) * 0.12,
      castShadow: false,
      withCollider: false
    });
  }

  // 8 vereinzelte dunkle Fichten weit im Hintergrund (wie in Foto 2 Mitte hinten)
  [[-22, -43], [-14, -45], [-6, -44], [11, -45], [24, -42], [-38, -28], [38, -25], [2, -47]].forEach(([fx, fz]) => {
    addDistantSpruce(fx, fz, 1.15 + rand() * 0.45);
  });

  // =========================================================================
  // 8. HOHES GOLD-BEIGES SCHILF / RÖHRICHT AM BACH & FEUCHTUFER (FOTO 2!)
  // =========================================================================
  const reedMat = new THREE.MeshStandardMaterial({ color: 0xa89268, roughness: 0.92, side: THREE.DoubleSide });
  const reedDarkMat = new THREE.MeshStandardMaterial({ color: 0x8d7952, roughness: 0.94, side: THREE.DoubleSide });
  // Kreuzförmiges Schilfbüschel (4 Halm-Flächen) für hohe Dichte bei minimalem Draw-Call-Aufwand
  const reedBladeGeo = new THREE.ConeGeometry(0.055, 1.95, 4);
  reedBladeGeo.translate(0, 0.95, 0);

  const reedCount = 420;
  const reedMeshA = new THREE.InstancedMesh(reedBladeGeo, reedMat, reedCount);
  const reedMeshB = new THREE.InstancedMesh(reedBladeGeo, reedDarkMat, reedCount);
  const dummy = new THREE.Object3D();

  let rIdx = 0;
  for (let i = 0; i < reedCount; i++) {
    // Schilf-Gürtel links und rechts entlang des gesamten Bachlaufs (z ≈ -26..-34) + Feuchtwald-Ränder
    const seg = i % (brookPoints.length - 1);
    const t = rand();
    const [x1, z1] = brookPoints[seg];
    const [x2, z2] = brookPoints[seg + 1];
    const side = rand() > 0.32 ? -1 : 1; // besonders dicht am hinteren Ufer (wie Foto 2!)
    const offset = side * (2.0 + rand() * 3.8);
    const rx = x1 + (x2 - x1) * t + (rand() - 0.5) * 1.4;
    const rz = z1 + (z2 - z1) * t + offset;

    dummy.position.set(rx, 0, rz);
    dummy.rotation.set((rand() - 0.5) * 0.24, rand() * Math.PI * 2, (rand() - 0.5) * 0.24);
    const h = 0.72 + rand() * 0.65;
    dummy.scale.set(0.9 + rand() * 0.6, h, 0.9 + rand() * 0.6);
    dummy.updateMatrix();
    reedMeshA.setMatrixAt(rIdx, dummy.matrix);

    dummy.position.set(rx + (rand() - 0.5) * 0.35, 0, rz + (rand() - 0.5) * 0.35);
    dummy.rotation.set((rand() - 0.5) * 0.28, rand() * Math.PI * 2, (rand() - 0.5) * 0.28);
    dummy.scale.set(0.85 + rand() * 0.55, h * 0.9, 0.85 + rand() * 0.55);
    dummy.updateMatrix();
    reedMeshB.setMatrixAt(rIdx, dummy.matrix);
    rIdx++;
  }
  envGroup.add(reedMeshA);
  envGroup.add(reedMeshB);

  // =========================================================================
  // 9. PERFORMANTE BODEN-DETAILS VIA INSTANCEDMESH (SPÄNE, ZWEIGE, MOOS-FARNE)
  // =========================================================================
  // 9a. Helle Holzspäne um Biber-Stümpfe & Holzstapel (1 Draw Call!)
  const chipGeo = new THREE.BoxGeometry(0.11, 0.025, 0.055);
  const chipMat = new THREE.MeshStandardMaterial({ color: 0xf1daa0, roughness: 0.85 });
  const chipInst = new THREE.InstancedMesh(chipGeo, chipMat, Math.max(1, chipPlacements.length));
  chipPlacements.forEach((cp, idx) => {
    dummy.position.set(cp.x, 0.02, cp.z);
    dummy.rotation.set(0, cp.rotY, 0);
    dummy.scale.set(cp.sx, 1, cp.sz);
    dummy.updateMatrix();
    chipInst.setMatrixAt(idx, dummy.matrix);
  });
  envGroup.add(chipInst);

  // 9b. Verstreute trockene Zweige & Ästchen auf dem Waldboden (1 Draw Call!)
  const groundTwigGeo = new THREE.CylinderGeometry(0.016, 0.024, 1.25, 5);
  const groundTwigCount = 160;
  const groundTwigInst = new THREE.InstancedMesh(groundTwigGeo, twigMat, groundTwigCount);
  for (let i = 0; i < groundTwigCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = 2.0 + rand() * (worldHalf - 5);
    dummy.position.set(Math.cos(a) * d, 0.025, Math.sin(a) * d - 6);
    dummy.rotation.set(Math.PI / 2, rand() * Math.PI * 2, (rand() - 0.5) * 0.15);
    dummy.scale.set(1, 0.5 + rand() * 1.1, 1);
    dummy.updateMatrix();
    groundTwigInst.setMatrixAt(i, dummy.matrix);
  }
  envGroup.add(groundTwigInst);

  // 9c. Dezente Mooshügel & niedrige grüne Farne auf dem braunen Laub (wie Foto 2 unten links!)
  const fernGeo = new THREE.ConeGeometry(0.45, 0.34, 6);
  const fernMat = new THREE.MeshStandardMaterial({ color: 0x4f682c, roughness: 0.92 });
  const fernCount = 65;
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
  for (let i = 0; i < fernCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = 3.0 + rand() * (worldHalf - 6);
    dummy.position.set(Math.cos(a) * d, 0.14, Math.sin(a) * d - 6);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const s = 0.55 + rand() * 0.85;
    dummy.scale.set(s, s * 0.65, s);
    dummy.updateMatrix();
    fernInst.setMatrixAt(i, dummy.matrix);
  }
  envGroup.add(fernInst);

  // =========================================================================
  // 10. KOLLISIONS-AUFLÖSUNG FÜR FABIAN
  // =========================================================================
  function resolvePlayerCollision(player, playerRadius = 0.42) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const dx = player.x - c.x;
      const dz = player.z - c.z;
      const minD = playerRadius + c.r;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = minD - dist;
        player.x += (dx / dist) * push;
        player.z += (dz / dist) * push;
      }
    }
    const maxCoord = worldHalf - 3.0;
    player.x = THREE.MathUtils.clamp(player.x, -maxCoord, maxCoord);
    player.z = THREE.MathUtils.clamp(player.z, -maxCoord - 4, maxCoord - 4);
  }

  return {
    group: envGroup,
    floorMesh,
    woodpileSpots,
    colliders,
    resolvePlayerCollision
  };
}
