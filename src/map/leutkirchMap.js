import * as THREE from 'three';
import { MAP_CONFIG } from './mapConfig.js';
import { createFacadeWindowTexture, createGrassTexture } from './textures.js';
import { buildRoadNetwork } from './roadNetwork.js';
import { buildHeroSpots, addArchitecturalEdges } from './heroSpots.js';

/**
 * Deterministischer PRNG (Mulberry32), damit die Stadt bei jedem Laden
 * identisch, ausgewogen und ohne zufällige Lücken aufgebaut wird.
 */
function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Erzeugt ein Satteldach-Prisma für prozedurale Kulissen-Häuser.
 */
function createGableRoofGeo(width, roofHeight, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(0, roofHeight);
  shape.lineTo(width / 2, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Baut die gesamte „Spielzeug-Leutkirch“-Map modular auf.
 *
 * @param {Object} params
 * @param {THREE.Scene} params.scene
 * @param {THREE.HemisphereLight} [params.hemiLight]
 * @param {THREE.DirectionalLight} [params.dirLight]
 * @param {Object} [params.gltfLoader]
 * @param {Function} params.addBoxCollider - (cx, cz, width, depth) => void
 */
export function createLeutkirchMap({ scene, hemiLight, dirLight, gltfLoader, addBoxCollider }) {
  const config = MAP_CONFIG;
  const rng = createRng(config.seed);

  const mapRoot = new THREE.Group();
  mapRoot.name = 'SpielzeugLeutkirchMap';
  scene.add(mapRoot);

  // =========================================================================
  // 1. ATMOSPHÄRE, LICHT & NEBEL (tiefstehende warme Nachmittagssonne)
  // =========================================================================
  const skyColor = new THREE.Color(config.colors.skyAndFog);
  scene.background = skyColor;
  scene.fog = new THREE.Fog(skyColor, config.lighting.fogNear, config.lighting.fogFar);

  if (hemiLight) {
    hemiLight.color.set(config.colors.hemiSky);
    hemiLight.groundColor.set(config.colors.hemiGround);
    hemiLight.intensity = config.lighting.hemiIntensity;
  }

  if (dirLight) {
    dirLight.color.set(config.colors.sunLight);
    dirLight.intensity = config.lighting.sunIntensity;
    dirLight.position.set(...config.lighting.sunPosition);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 20;
    dirLight.shadow.camera.far = 560;
    dirLight.shadow.camera.left = -265;
    dirLight.shadow.camera.right = 215;
    dirLight.shadow.camera.top = 195;
    dirLight.shadow.camera.bottom = -195;
    dirLight.shadow.bias = -0.0004;
    dirLight.shadow.normalBias = 0.04;
    dirLight.shadow.camera.updateProjectionMatrix();
  }

  // =========================================================================
  // 2. BODEN, SANFTE HORIZONT-HÜGEL & DEKORATIVE LOW-POLY-WOLKEN
  // =========================================================================
  const grassTex = createGrassTexture(config.colors.groundGrass);
  const groundMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  groundMesh.name = 'Leutkirch_Ground';
  mapRoot.add(groundMesh);

  // Sanfte Hügel-Kulisse am Horizont (Allgäu-Voralpen-Feeling)
  const hillsGroup = new THREE.Group();
  hillsGroup.name = 'HorizonHills';
  const hillMatNear = new THREE.MeshStandardMaterial({
    color: config.colors.groundHillNear,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true
  });
  const hillMatFar = new THREE.MeshStandardMaterial({
    color: config.colors.groundHillFar,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true
  });
  const hillGeo = new THREE.ConeGeometry(1, 1, 7);
  const hillCount = 28;
  for (let i = 0; i < hillCount; i++) {
    const angle = (i / hillCount) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const isFar = i % 2 === 0;
    const dist = isFar ? 340 + rng() * 95 : 275 + rng() * 55;
    const radius = isFar ? 75 + rng() * 55 : 55 + rng() * 40;
    const height = isFar ? 28 + rng() * 28 : 16 + rng() * 16;

    const hill = new THREE.Mesh(hillGeo, isFar ? hillMatFar : hillMatNear);
    hill.scale.set(radius, height, radius * (0.85 + rng() * 0.35));
    hill.position.set(
      -20 + Math.cos(angle) * dist,
      height * 0.42,
      Math.sin(angle) * dist * 0.85
    );
    hill.rotation.y = rng() * Math.PI * 2;
    hill.receiveShadow = true;
    hillsGroup.add(hill);
  }
  mapRoot.add(hillsGroup);

  // Dezente stilisierte Low-Poly-Wolken hoch am Himmel
  const cloudsGroup = new THREE.Group();
  cloudsGroup.name = 'ToyClouds';
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    emissive: '#EEF6FF',
    emissiveIntensity: 0.65,
    roughness: 0.95,
    metalness: 0.0
  });
  const puffGeo = new THREE.DodecahedronGeometry(1, 0);
  const cloudItems = [];
  for (let i = 0; i < 10; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      const s = 4.2 + rng() * 3.8;
      m.scale.set(s * 1.35, s * 0.62, s);
      m.position.set((p - (puffs - 1) / 2) * 5.2, (rng() - 0.5) * 1.4, (rng() - 0.5) * 2.6);
      cg.add(m);
    }
    const cx = -240 + rng() * 460;
    const cy = 62 + rng() * 26;
    const cz = -210 + rng() * 420;
    cg.position.set(cx, cy, cz);
    cloudsGroup.add(cg);
    cloudItems.push({ group: cg, speed: 0.6 + rng() * 0.9 });
  }
  mapRoot.add(cloudsGroup);

  // =========================================================================
  // 3. STRASSENNETZ & STADTBACH
  // =========================================================================
  const roadNetwork = buildRoadNetwork(config);
  mapRoot.add(roadNetwork.group);

  // =========================================================================
  // 4. BLAUPAUSEN-MODUS (assets/ref/karte.gif, per Taste B umschaltbar)
  // =========================================================================
  let blueprintMesh = null;
  let blueprintAvailable = false;

  const bpLoader = new THREE.TextureLoader();
  bpLoader.load(
    config.blueprint.url,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      const bpGeo = new THREE.PlaneGeometry(config.blueprint.width, config.blueprint.height);
      const bpMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: config.blueprint.opacity,
        depthWrite: false
      });
      blueprintMesh = new THREE.Mesh(bpGeo, bpMat);
      blueprintMesh.rotation.x = -Math.PI / 2;
      blueprintMesh.position.set(config.blueprint.centerX, config.blueprint.y, config.blueprint.centerZ);
      blueprintMesh.visible = false; // Standard: ausgeblendet
      blueprintMesh.name = 'Blueprint_KarteGif';
      mapRoot.add(blueprintMesh);
      blueprintAvailable = true;
    },
    undefined,
    () => {
      // Kein Absturz, falls assets/ref/karte.gif fehlt!
      blueprintAvailable = false;
    }
  );

  function toggleBlueprint() {
    if (!blueprintAvailable || !blueprintMesh) {
      return { available: false, visible: false };
    }
    blueprintMesh.visible = !blueprintMesh.visible;
    return { available: true, visible: blueprintMesh.visible };
  }

  // =========================================================================
  // 5. HERO-SPOTS (5 markante Wahrzeichen inkl. GLB-Austausch-Hooks)
  // =========================================================================
  const edgeMaterial = new THREE.LineBasicMaterial({
    color: config.colors.edgeLine,
    transparent: true,
    opacity: config.colors.edgeOpacity
  });

  const heroResult = buildHeroSpots({
    config,
    edgeMaterial,
    gltfLoader,
    addBoxCollider
  });
  mapRoot.add(heroResult.group);

  // Sperrzonen rund um Hero-Spots, Plätze und Startpunkt
  const keepOutZones = [
    ...Object.values(config.heroSpots).map((s) => ({ x: s.x, z: s.z, r: s.keepOutRadius })),
    // Rathaus-Vorplatz freihalten
    { x: config.heroSpots.rathaus.x, z: config.heroSpots.rathaus.z + 10, r: 14 },
    // Autokino-Leinwand-Umfeld freihalten
    { x: config.heroSpots.autokino.screenX, z: config.heroSpots.autokino.screenZ, r: 22 },
    // Fahrzeug-Spawn großzügig freihalten
    { x: config.spawn.x, z: config.spawn.z, r: 14 }
  ];

  function isInsideKeepOut(x, z, extraRadius = 0) {
    for (let i = 0; i < keepOutZones.length; i++) {
      const k = keepOutZones[i];
      const dx = x - k.x;
      const dz = z - k.z;
      const minR = k.r + extraRadius;
      if (dx * dx + dz * dz < minR * minR) return true;
    }
    return false;
  }

  // =========================================================================
  // 6. PROZEDURALE KULISSEN-HÄUSER (45–60 matte Giebelhäuser, garantiert abseits der Straße)
  // =========================================================================
  const housesGroup = new THREE.Group();
  housesGroup.name = 'ProceduralHouses';
  mapRoot.add(housesGroup);

  // Vorbereitete Fassaden- und Dachmaterialien (ruhig, matt, entsättigt)
  const facadeMaterials = [];
  config.colors.houseWalls.forEach((wallHex, wIdx) => {
    for (let v = 0; v < 2; v++) {
      const sideMat = new THREE.MeshStandardMaterial({
        map: createFacadeWindowTexture(wallHex, (wIdx + v) % 3),
        roughness: config.materials.roughness,
        metalness: config.materials.metalness
      });
      const solidMat = new THREE.MeshStandardMaterial({
        color: wallHex,
        roughness: config.materials.roughness,
        metalness: config.materials.metalness
      });
      facadeMaterials.push({ sideMat, solidMat });
    }
  });

  const terracottaRoofMats = config.colors.houseRoofsTerracotta.map(
    (c) => new THREE.MeshStandardMaterial({
      color: c,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness
    })
  );
  const slateRoofMats = config.colors.houseRoofsSlate.map(
    (c) => new THREE.MeshStandardMaterial({
      color: c,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness
    })
  );

  const placedHouses = [];

  /**
   * Prüft alle 4 Ecken, 4 Kantenmitten und das Zentrum eines gedrehten Hauses,
   * damit kein einziges Haus jemals auf die Straße oder in ein anderes Objekt ragt.
   */
  function canPlaceHouse(cx, cz, w, d, rotY) {
    const halfW = w / 2;
    const halfD = d / 2;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const minRoadClearance = config.houseOffsetFromRoad;
    const footprintRadius = Math.hypot(halfW, halfD);

    // 9 Prüfpunkte der Grundfläche
    const localPts = [
      [0, 0],
      [-halfW, -halfD], [halfW, -halfD], [halfW, halfD], [-halfW, halfD],
      [0, -halfD], [0, halfD], [-halfW, 0], [halfW, 0]
    ];

    for (let i = 0; i < localPts.length; i++) {
      const lx = localPts[i][0];
      const lz = localPts[i][1];
      const wx = cx + lx * cos + lz * sin;
      const wz = cz - lx * sin + lz * cos;

      if (roadNetwork.distanceToRoadEdge(wx, wz) < minRoadClearance) return false;
      if (roadNetwork.distanceToBachEdge(wx, wz) < 4.5) return false;
    }

    if (isInsideKeepOut(cx, cz, footprintRadius + 1.5)) return false;

    // Abstand zu bereits platzierten Häusern
    for (let i = 0; i < placedHouses.length; i++) {
      const h = placedHouses[i];
      const dx = cx - h.x;
      const dz = cz - h.z;
      const minDist = footprintRadius + h.radius + 1.4;
      if (dx * dx + dz * dz < minDist * minDist) return false;
    }

    return true;
  }

  function createHouseMesh(cx, cz, w, h, d, rotY) {
    const house = new THREE.Group();
    house.position.set(cx, 0, cz);
    house.rotation.y = rotY;

    const palette = facadeMaterials[Math.floor(rng() * facadeMaterials.length)];
    const bodyMats = [
      palette.sideMat,  // +X
      palette.sideMat,  // -X
      palette.solidMat, // +Y
      palette.solidMat, // -Y
      palette.sideMat,  // +Z
      palette.sideMat   // -Z
    ];

    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMats);
    bodyMesh.position.y = h / 2;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    addArchitecturalEdges(bodyMesh, edgeMaterial, config.colors.edgeThresholdDeg);
    house.add(bodyMesh);

    // Satteldach (ca. 72 % Terrakotta, 28 % helles Schiefergrau)
    const roofMat = rng() < 0.72
      ? terracottaRoofMats[Math.floor(rng() * terracottaRoofMats.length)]
      : slateRoofMats[Math.floor(rng() * slateRoofMats.length)];

    const roofH = 2.6 + rng() * 2.2;
    const roofOverhang = 0.55;
    const roofGeo = createGableRoofGeo(d + roofOverhang, roofH, w + roofOverhang);
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.rotation.y = Math.PI / 2;
    roofMesh.position.y = h - 0.02;
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    addArchitecturalEdges(roofMesh, edgeMaterial, config.colors.edgeThresholdDeg);
    house.add(roofMesh);

    // Gelegentlicher kleiner Schornstein für Spielzeugstadt-Charme
    if (rng() < 0.45) {
      const chimney = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 1.5, 0.65),
        palette.solidMat
      );
      chimney.position.set((rng() - 0.5) * (w * 0.45), h + roofH * 0.68, d * 0.18);
      chimney.castShadow = true;
      house.add(chimney);
    }

    housesGroup.add(house);

    // Exakte World-AABB für Kollisionserkennung berechnen
    house.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(house);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    addBoxCollider(center.x, center.z, size.x, size.z);

    placedHouses.push({
      x: cx,
      z: cz,
      radius: Math.hypot(w / 2, d / 2)
    });
  }

  // Kandidaten entlang der Straßen (Marktstraße + Altstadt-Ring innen/außen) sammeln
  const houseCandidates = [];

  function collectCurveCandidates(curve, sampleCount, sides, extraOffsetMin, extraOffsetMax) {
    for (let i = 0; i < sampleCount; i++) {
      const t = (i + 0.35 + rng() * 0.3) / sampleCount;
      const p = curve.getPointAt(t % 1);
      const tan = curve.getTangentAt(t % 1);
      const len = Math.hypot(tan.x, tan.z) || 1;
      const rx = -tan.z / len;
      const rz = tan.x / len;
      const roadAngle = Math.atan2(tan.x, tan.z);

      for (const side of sides) {
        const w = 7.2 + rng() * 4.4;
        const d = 6.2 + rng() * 3.2;
        const h = 4.6 + rng() * 4.0;
        const distFromCenter =
          config.roadWidth / 2 +
          config.houseOffsetFromRoad +
          d / 2 +
          extraOffsetMin +
          rng() * (extraOffsetMax - extraOffsetMin);

        houseCandidates.push({
          x: p.x + rx * side * distFromCenter,
          z: p.z + rz * side * distFromCenter,
          w,
          h,
          d,
          rotY: roadAngle + (rng() - 0.5) * 0.08
        });
      }
    }
  }

  // 1. Entlang der Marktstraße (beide Seiten)
  collectCurveCandidates(roadNetwork.marktstrasseCurve, 13, [-1, 1], 0.8, 3.2);
  // 2. Entlang der Innenseite des Altstadt-Rings
  collectCurveCandidates(roadNetwork.ringCurve, 34, [-1, 1], 1.0, 4.5);
  // 3. Zweite Reihe / Altstadt-Gassen-Cluster im Inneren des Rings
  const infillCenters = [
    [-78, -42], [-50, -54], [-18, -68], [18, -66], [42, -52],
    [-82, 22], [-76, 56], [-10, 12], [18, 12], [54, 14], [84, 12],
    [-8, 48], [18, 52], [-12, 82], [18, 84], [-68, 82], [84, -36]
  ];
  infillCenters.forEach(([ix, iz]) => {
    houseCandidates.push({
      x: ix + (rng() - 0.5) * 6,
      z: iz + (rng() - 0.5) * 6,
      w: 7.4 + rng() * 4.2,
      h: 4.8 + rng() * 3.8,
      d: 6.4 + rng() * 3.0,
      rotY: Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.25
    });
  });

  // Kandidaten platzieren bis Ziel-Dichte (z. B. 54 Häuser) erreicht ist
  const targetHouses = config.houseDensity;
  for (let i = 0; i < houseCandidates.length && placedHouses.length < targetHouses; i++) {
    const c = houseCandidates[i];
    if (canPlaceHouse(c.x, c.z, c.w, c.d, c.rotY)) {
      createHouseMesh(c.x, c.z, c.w, c.h, c.d, c.rotY);
    }
  }

  // =========================================================================
  // 7. GRÜNER BAUMGÜRTEL (InstancedMesh: Kegel & Kugel auf Stamm)
  // =========================================================================
  const treeCount = config.treeCount;
  const treeTransforms = [];

  function canPlaceTree(tx, tz) {
    if (roadNetwork.distanceToRoadEdge(tx, tz) < 4.8) return false;
    if (roadNetwork.distanceToBachEdge(tx, tz) < 2.2) return false;
    if (isInsideKeepOut(tx, tz, 4.0)) return false;

    for (let i = 0; i < placedHouses.length; i++) {
      const h = placedHouses[i];
      const dx = tx - h.x;
      const dz = tz - h.z;
      const minD = h.radius + 3.4;
      if (dx * dx + dz * dz < minD * minD) return false;
    }

    for (let i = 0; i < treeTransforms.length; i++) {
      const t = treeTransforms[i];
      const dx = tx - t.x;
      const dz = tz - t.z;
      if (dx * dx + dz * dz < 18) return false; // Min. ~4,2 m Abstand zwischen Bäumen
    }
    return true;
  }

  // a) Allee entlang des Stadtbachs (Ost/Südost – wie auf karte.gif)
  for (let i = 0; i < 42; i++) {
    const u = i / 41;
    const p = roadNetwork.stadtbachCurve.getPointAt(u);
    const tan = roadNetwork.stadtbachCurve.getTangentAt(u);
    const len = Math.hypot(tan.x, tan.z) || 1;
    const rx = -tan.z / len;
    const rz = tan.x / len;
    const side = i % 2 === 0 ? 1 : -1;
    const offset = config.stadtbach.width / 2 + 4.2 + rng() * 5.0;
    const tx = p.x + rx * side * offset;
    const tz = p.z + rz * side * offset;
    if (canPlaceTree(tx, tz)) {
      treeTransforms.push({ x: tx, z: tz, scale: 0.85 + rng() * 0.55, type: rng() < 0.55 ? 'deciduous' : 'conifer' });
    }
  }

  // b) Breiter Baumgürtel rund um die Altstadt und den Stadtrand
  let attempts = 0;
  while (treeTransforms.length < treeCount && attempts < treeCount * 14) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const dist = 128 + rng() * 145;
    const tx = -18 + Math.cos(angle) * dist * 1.15;
    const tz = Math.sin(angle) * dist * 0.92;

    if (canPlaceTree(tx, tz)) {
      treeTransforms.push({
        x: tx,
        z: tz,
        scale: 0.8 + rng() * 0.75,
        type: rng() < 0.58 ? 'conifer' : 'deciduous'
      });
    }
  }

  // c) Ein paar lockere Stadt-Bäume an freien Plätzen innerhalb der Altstadt
  for (let i = 0; i < 45 && treeTransforms.length < treeCount + 18; i++) {
    const tx = -110 + rng() * 225;
    const tz = -95 + rng() * 190;
    if (canPlaceTree(tx, tz)) {
      treeTransforms.push({
        x: tx,
        z: tz,
        scale: 0.78 + rng() * 0.35,
        type: 'deciduous'
      });
    }
  }

  const conifers = treeTransforms.filter((t) => t.type === 'conifer');
  const deciduous = treeTransforms.filter((t) => t.type === 'deciduous');

  const trunkMat = new THREE.MeshStandardMaterial({
    color: config.colors.treeTrunk,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: config.materials.roughness,
    metalness: config.materials.metalness,
    flatShading: true
  });

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  // Alle Stämme in einem einzigen InstancedMesh
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.2, 6);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  treeTransforms.forEach((t, idx) => {
    dummy.position.set(t.x, 1.1 * t.scale, t.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  mapRoot.add(trunkInst);

  // Nadelbäume (Kegel)
  if (conifers.length > 0) {
    const coneGeo = new THREE.ConeGeometry(2.1, 5.4, 7);
    const coneInst = new THREE.InstancedMesh(coneGeo, foliageMat, conifers.length);
    coneInst.castShadow = true;
    coneInst.receiveShadow = true;
    conifers.forEach((t, idx) => {
      dummy.position.set(t.x, 4.3 * t.scale, t.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      coneInst.setMatrixAt(idx, dummy.matrix);
      const hex = config.colors.treeFoliageConifer[idx % config.colors.treeFoliageConifer.length];
      coneInst.setColorAt(idx, colorTmp.set(hex));
    });
    coneInst.instanceMatrix.needsUpdate = true;
    coneInst.instanceColor.needsUpdate = true;
    mapRoot.add(coneInst);
  }

  // Laubbäume (Low-Poly-Kugel)
  if (deciduous.length > 0) {
    const crownGeo = new THREE.IcosahedronGeometry(2.15, 0);
    const crownInst = new THREE.InstancedMesh(crownGeo, foliageMat, deciduous.length);
    crownInst.castShadow = true;
    crownInst.receiveShadow = true;
    deciduous.forEach((t, idx) => {
      dummy.position.set(t.x, 3.8 * t.scale, t.z);
      dummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
      dummy.scale.set(t.scale * 1.05, t.scale * 0.95, t.scale);
      dummy.updateMatrix();
      crownInst.setMatrixAt(idx, dummy.matrix);
      const hex = config.colors.treeFoliageDeciduous[idx % config.colors.treeFoliageDeciduous.length];
      crownInst.setColorAt(idx, colorTmp.set(hex));
    });
    crownInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceColor.needsUpdate = true;
    mapRoot.add(crownInst);
  }

  // =========================================================================
  // 8. UNSICHTBARE AUSSENGRENZEN (weicher Horizont statt grauer Betonmauer)
  // =========================================================================
  const { minX, maxX, minZ, maxZ } = config.worldBounds;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const wallT = 4;
  addBoxCollider(midX, minZ - wallT / 2, spanX + wallT * 2, wallT);
  addBoxCollider(midX, maxZ + wallT / 2, spanX + wallT * 2, wallT);
  addBoxCollider(minX - wallT / 2, midZ, wallT, spanZ + wallT * 2);
  addBoxCollider(maxX + wallT / 2, midZ, wallT, spanZ + wallT * 2);

  // =========================================================================
  // 9. UNTERGRUND-ABFRAGE & SANFTE ANIMATION (WOLKEN)
  // =========================================================================
  const kuhCfg = config.heroSpots.steinkuhPlatz;
  const kinoCfg = config.heroSpots.autokino;
  const rathausCfg = config.heroSpots.rathaus;

  function getSurface(x, z) {
    if (roadNetwork.isOnRoad(x, z, 0.2)) return 'Asphalt';

    // Autokino-Asphaltplatz
    if (
      Math.abs(x - kinoCfg.x) <= kinoCfg.plazaWidth / 2 &&
      Math.abs(z - kinoCfg.z) <= kinoCfg.plazaDepth / 2
    ) {
      return 'Asphalt';
    }

    // Steinkuh-Platz Pflaster
    if (Math.hypot(x - kuhCfg.x, z - kuhCfg.z) <= kuhCfg.plazaRadius) {
      return 'Pflaster';
    }

    // Rathaus-Vorplatz
    if (Math.abs(x - rathausCfg.x) <= 12 && Math.abs(z - (rathausCfg.z + 9)) <= 7) {
      return 'Pflaster';
    }

    // Stadtbach
    if (roadNetwork.distanceToBachEdge(x, z) < -0.5) {
      return 'Stadtbach';
    }

    return 'Wiese';
  }

  function update(dt) {
    for (let i = 0; i < cloudItems.length; i++) {
      const c = cloudItems[i];
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 260) {
        c.group.position.x = -260;
      }
    }
  }

  return {
    root: mapRoot,
    config,
    roadNetwork,
    autokino: heroResult.autokino,
    houseCount: placedHouses.length,
    treeCount: treeTransforms.length,
    getSurface,
    toggleBlueprint,
    update
  };
}
