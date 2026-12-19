import * as THREE from 'three';
import { MAP_CONFIG } from './mapConfig.js';
import { createFacadeWindowTexture, createGrassTexture } from './textures.js';
import { buildRoadNetwork } from './roadNetwork.js';
import { buildHeroSpots, addArchitecturalEdges, tagBuildingMetadata } from './heroSpots.js';

/**
 * Deterministischer PRNG (Mulberry32) für reproduzierbare, ausgewogene Stadtbebauung.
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

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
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
 * Baut die verfeinerte „Spielzeug-Leutkirch“-Map (v1.1) modular auf:
 * - Straßennetz nach assets/ref/map.svg (Ring, Marktstraße, Kornhaus-/Bachstraße, Autokino-Abzweiger)
 * - Leicht ansteigender Gänsbühl mit echter Höhen-Topografie
 * - Bewaldete Wilhelmshöhe als markanter Festberg im Nordost-Hintergrund
 * - Alle 8 Leutkircher Hero-Spots + Steinkuh-Platz + Autokino
 * - Eindeutige Gebäude-IDs (hero_* & house_01..house_N) für den In-Game-Editor
 */
export function createLeutkirchMap({ scene, hemiLight, dirLight, gltfLoader, addBoxCollider }) {
  const config = MAP_CONFIG;
  const rng = createRng(config.seed);

  const mapRoot = new THREE.Group();
  mapRoot.name = 'SpielzeugLeutkirchMap';
  scene.add(mapRoot);

  // =========================================================================
  // 1. TOPOGRAFIE: LEICHT ANSTEIGENDER GÄNSBÜHL (glatt & ohne Stufen befahrbar)
  // =========================================================================
  const gs = config.gaensbuehlSlope;
  const UP_VEC = new THREE.Vector3(0, 1, 0);

  function getTerrainHeight(x, z) {
    // Seiten-Ausblendung in X
    const dx = Math.abs(x - gs.centerX);
    if (dx >= gs.halfWidth + gs.fadeMargin) return 0;
    const xWeight = 1 - smoothstep(gs.halfWidth - 3, gs.halfWidth + gs.fadeMargin, dx);

    // Z-Profil: steigt sanft von zBottom (-19, Höhe 0) bis zTop (-62, maxHeight),
    // und fällt nördlich davon bis z = -86 sanft wieder auf 0 ab (damit der Nordring flach bleibt).
    if (z >= gs.zBottom || z <= gs.zTop - 24) return 0;

    let zWeight = 0;
    if (z >= gs.zTop) {
      zWeight = smoothstep(gs.zBottom, gs.zTop, z);
    } else {
      zWeight = 1 - smoothstep(gs.zTop, gs.zTop - 24, z);
    }

    return gs.maxHeight * xWeight * zWeight;
  }

  function getTerrainNormal(x, z) {
    const h = getTerrainHeight(x, z);
    if (h <= 0.0001) return UP_VEC;
    const eps = 0.45;
    const hx = getTerrainHeight(x + eps, z);
    const hz = getTerrainHeight(x, z + eps);
    return new THREE.Vector3(-(hx - h) / eps, 1, -(hz - h) / eps).normalize();
  }

  // =========================================================================
  // 2. ATMOSPHÄRE, LICHT & NEBEL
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
    dirLight.shadow.camera.far = 620;
    dirLight.shadow.camera.left = -285;
    dirLight.shadow.camera.right = 235;
    dirLight.shadow.camera.top = 225;
    dirLight.shadow.camera.bottom = -225;
    dirLight.shadow.bias = -0.0004;
    dirLight.shadow.normalBias = 0.04;
    dirLight.shadow.camera.updateProjectionMatrix();
  }

  // =========================================================================
  // 3. BODEN, WILHELMSHÖHE (BEWALDETER FESTBERG), HORIZONT-HÜGEL & WOLKEN
  // =========================================================================
  const grassTex = createGrassTexture(config.colors.groundGrass);
  const groundMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  groundMesh.name = 'Leutkirch_Ground';
  mapRoot.add(groundMesh);

  // --- 9. Wilhelmshöhe: markanter grüner, bewaldeter Hügel oberhalb der Altstadt ---
  const wh = config.wilhelmshoehe;
  const whGroup = new THREE.Group();
  whGroup.name = 'Wilhelmshoehe';

  function sampleWilhelmshoeheY(wx, wz) {
    const nx = (wx - wh.centerX) / wh.radiusX;
    const nz = (wz - wh.centerZ) / wh.radiusZ;
    const rSq = nx * nx + nz * nz;
    if (rSq >= 1) return 0;
    const dome = Math.pow(1 - rSq, 1.55);
    const ridge = 1 + 0.14 * Math.sin(nx * 3.1) * Math.cos(nz * 2.4);
    return Math.max(0, wh.height * dome * ridge);
  }

  const whGeo = new THREE.PlaneGeometry(wh.radiusX * 2.1, wh.radiusZ * 2.1, 28, 18);
  whGeo.rotateX(-Math.PI / 2);
  const whPos = whGeo.attributes.position;
  for (let i = 0; i < whPos.count; i++) {
    const wx = wh.centerX + whPos.getX(i);
    const wz = wh.centerZ + whPos.getZ(i);
    whPos.setY(i, sampleWilhelmshoeheY(wx, wz) - 0.15);
  }
  whGeo.computeVertexNormals();

  const whMat = new THREE.MeshStandardMaterial({
    color: config.colors.wilhelmshoeheGrass,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true
  });
  const whMesh = new THREE.Mesh(whGeo, whMat);
  whMesh.position.set(wh.centerX, 0, wh.centerZ);
  whMesh.receiveShadow = true;
  whMesh.castShadow = true;
  whGroup.add(whMesh);

  // Kleiner stilisierter Festplatz-Pavillon auf der Kuppe der Wilhelmshöhe
  const summitY = sampleWilhelmshoeheY(wh.centerX, wh.centerZ);
  const pavilionRoof = new THREE.Mesh(
    new THREE.ConeGeometry(4.2, 2.4, 6),
    new THREE.MeshStandardMaterial({ color: '#B85D43', roughness: 0.88, metalness: 0.05 })
  );
  pavilionRoof.position.set(wh.centerX, summitY + 3.4, wh.centerZ);
  pavilionRoof.castShadow = true;
  whGroup.add(pavilionRoof);
  const pavilionBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.4, 2.3, 6),
    new THREE.MeshStandardMaterial({ color: '#EFECE6', roughness: 0.88, metalness: 0.05 })
  );
  pavilionBase.position.set(wh.centerX, summitY + 1.1, wh.centerZ);
  pavilionBase.castShadow = true;
  whGroup.add(pavilionBase);

  mapRoot.add(whGroup);

  // Sanfte Horizont-Hügel rundum (Allgäu-Kulisse)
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
  const hillCount = 26;
  for (let i = 0; i < hillCount; i++) {
    const angle = (i / hillCount) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const isFar = i % 2 === 0;
    const dist = isFar ? 390 + rng() * 95 : 325 + rng() * 55;
    const hx = -15 + Math.cos(angle) * dist;
    const hz = Math.sin(angle) * dist * 0.86;
    // Wilhelmshöhe nicht mit generischen Kegeln verdecken
    if (Math.hypot(hx - wh.centerX, hz - wh.centerZ) < 125) continue;

    const radius = isFar ? 78 + rng() * 52 : 56 + rng() * 38;
    const height = isFar ? 30 + rng() * 26 : 16 + rng() * 16;

    const hill = new THREE.Mesh(hillGeo, isFar ? hillMatFar : hillMatNear);
    hill.scale.set(radius, height, radius * (0.85 + rng() * 0.35));
    hill.position.set(hx, height * 0.42, hz);
    hill.rotation.y = rng() * Math.PI * 2;
    hill.receiveShadow = true;
    hillsGroup.add(hill);
  }
  mapRoot.add(hillsGroup);

  // Helle Low-Poly-Wolken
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
  for (let i = 0; i < 11; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      const s = 4.4 + rng() * 3.8;
      m.scale.set(s * 1.35, s * 0.62, s);
      m.position.set((p - (puffs - 1) / 2) * 5.2, (rng() - 0.5) * 1.4, (rng() - 0.5) * 2.6);
      cg.add(m);
    }
    cg.position.set(-260 + rng() * 500, 148 + rng() * 28, -230 + rng() * 440);
    cloudsGroup.add(cg);
    cloudItems.push({ group: cg, speed: 0.6 + rng() * 0.9 });
  }
  mapRoot.add(cloudsGroup);

  // =========================================================================
  // 4. STRASSENNETZ & STADTBACH
  // =========================================================================
  const roadNetwork = buildRoadNetwork(config);
  mapRoot.add(roadNetwork.group);

  // =========================================================================
  // 5. BLAUPAUSEN-MODUS (assets/ref/map.svg, Fallback karte.gif – Taste B)
  // =========================================================================
  let blueprintMesh = null;
  let blueprintAvailable = false;

  const bpLoader = new THREE.TextureLoader();
  function attachBlueprintTexture(tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    const bpGeo = new THREE.PlaneGeometry(config.blueprint.width, config.blueprint.height);
    const bpMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: config.blueprint.opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6
    });
    blueprintMesh = new THREE.Mesh(bpGeo, bpMat);
    blueprintMesh.rotation.x = -Math.PI / 2;
    blueprintMesh.position.set(config.blueprint.centerX, config.blueprint.y, config.blueprint.centerZ);
    blueprintMesh.visible = false;
    blueprintMesh.name = 'Blueprint_MapSvg';
    mapRoot.add(blueprintMesh);
    blueprintAvailable = true;
  }

  bpLoader.load(
    config.blueprint.url,
    attachBlueprintTexture,
    undefined,
    () => {
      if (config.blueprint.fallbackUrl) {
        bpLoader.load(config.blueprint.fallbackUrl, attachBlueprintTexture, undefined, () => {
          blueprintAvailable = false;
        });
      }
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
  // 6. ALLE 8 HERO-SPOTS + STEINKUH + AUTOKINO (mit Gebäude-ID-Registry)
  // =========================================================================
  const buildings = [];
  function registerBuilding(entry) {
    buildings.push(entry);
  }

  const edgeMaterial = new THREE.LineBasicMaterial({
    color: config.colors.edgeLine,
    transparent: true,
    opacity: config.colors.edgeOpacity
  });

  const heroResult = buildHeroSpots({
    config,
    edgeMaterial,
    gltfLoader,
    addBoxCollider,
    getTerrainHeight,
    registerBuilding
  });
  mapRoot.add(heroResult.group);

  // Sperrzonen rund um alle 8 Hero-Spots, Gänsbühl-Platz, Steinkuh-Platz, Autokino & Spawn
  const keepOutZones = [
    ...Object.values(config.heroSpots).map((s) => ({ x: s.x, z: s.z, r: s.keepOutRadius })),
    // Gesamten Gänsbühl-Platz freihalten (befahrbar zwischen Rathaus, Bockgebäude & Bockturm)
    { x: gs.centerX, z: gs.centerZ, r: 22 },
    { x: config.heroSpots.autokino.screenX, z: config.heroSpots.autokino.screenZ, r: 24 },
    { x: config.spawn.x, z: config.spawn.z, r: 15 }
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
  // 7. PROZEDURALE KULISSEN-HÄUSER (mit eindeutigen IDs house_01..house_N)
  // =========================================================================
  const housesGroup = new THREE.Group();
  housesGroup.name = 'ProceduralHouses';
  mapRoot.add(housesGroup);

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
   * Strenge 9-Punkte-Prüfung über alle Straßenachsen, Stadtbach & Hero-Spots:
   * garantiert null Häuser auf oder an der Fahrbahn!
   */
  function canPlaceHouse(cx, cz, w, d, rotY) {
    const halfW = w / 2;
    const halfD = d / 2;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const minRoadClearance = config.houseOffsetFromRoad;
    const footprintRadius = Math.hypot(halfW, halfD);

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
      if (roadNetwork.distanceToBachEdge(wx, wz) < 8.5) return false;
      // Keine Kulissen-Häuser auf den ansteigenden Gänsbühl-Platz setzen
      if (getTerrainHeight(wx, wz) > 0.25) return false;
    }

    if (isInsideKeepOut(cx, cz, footprintRadius + 1.6)) return false;

    for (let i = 0; i < placedHouses.length; i++) {
      const h = placedHouses[i];
      const dx = cx - h.x;
      const dz = cz - h.z;
      const minDist = footprintRadius + h.radius + 1.5;
      if (dx * dx + dz * dz < minDist * minDist) return false;
    }

    return true;
  }

  function createHouseMesh(cx, cz, w, h, d, rotY) {
    const houseIndex = placedHouses.length + 1;
    const buildingId = `house_${String(houseIndex).padStart(2, '0')}`;

    const house = new THREE.Group();
    const baseY = getTerrainHeight(cx, cz);
    house.position.set(cx, baseY, cz);
    house.rotation.y = rotY;

    const palette = facadeMaterials[Math.floor(rng() * facadeMaterials.length)];
    const bodyMats = [
      palette.sideMat,
      palette.sideMat,
      palette.solidMat,
      palette.solidMat,
      palette.sideMat,
      palette.sideMat
    ];

    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMats);
    bodyMesh.position.y = h / 2;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    addArchitecturalEdges(bodyMesh, edgeMaterial, config.colors.edgeThresholdDeg);
    house.add(bodyMesh);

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

    if (rng() < 0.45) {
      const chimney = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 1.5, 0.65),
        palette.solidMat
      );
      chimney.position.set((rng() - 0.5) * (w * 0.45), h + roofH * 0.68, d * 0.18);
      chimney.castShadow = true;
      house.add(chimney);
    }

    const meta = tagBuildingMetadata(house, {
      id: buildingId,
      name: `Altstadthaus ${houseIndex}`,
      kind: 'house',
      x: cx,
      z: cz,
      rotationY: rotY
    });
    registerBuilding({ ...meta, object: house });

    housesGroup.add(house);

    house.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(house);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    addBoxCollider(center.x, center.z, size.x, size.z);

    placedHouses.push({
      id: buildingId,
      x: cx,
      z: cz,
      radius: Math.hypot(w / 2, d / 2)
    });
  }

  const houseCandidates = [];

  function collectCurveCandidates(curve, roadW, sampleCount, sides, extraOffsetMin, extraOffsetMax) {
    for (let i = 0; i < sampleCount; i++) {
      const t = (i + 0.35 + rng() * 0.3) / sampleCount;
      const p = curve.getPointAt(t % 1);
      const tan = curve.getTangentAt(t % 1);
      const len = Math.hypot(tan.x, tan.z) || 1;
      const rx = -tan.z / len;
      const rz = tan.x / len;
      const roadAngle = Math.atan2(tan.x, tan.z);

      for (const side of sides) {
        const w = 7.4 + rng() * 4.4;
        const d = 6.2 + rng() * 3.2;
        const h = 4.6 + rng() * 4.0;
        const distFromCenter =
          roadW / 2 +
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

  // 1. Entlang der Marktstraße
  collectCurveCandidates(roadNetwork.marktstrasseCurve, config.roadWidth, 14, [-1, 1], 1.0, 3.6);
  // 2. Entlang Kornhausstraße / Bachstraße
  collectCurveCandidates(roadNetwork.kornhausBachCurve, config.innerRoadWidth, 12, [-1, 1], 1.0, 3.6);
  // 3. Entlang des äußeren Altstadt-Rings
  collectCurveCandidates(roadNetwork.ringCurve, config.roadWidth, 36, [-1, 1], 1.2, 4.8);
  // 4. Altstadt-Innenquartiere (gemäß map.svg zwischen Marktstraße, Kornhaus, Kirchen & Ring)
  const infillCenters = [
    [-112, -52], [-18, -78], [16, -78], [40, -56], [116, -54],
    [16, 16], [52, 16], [92, 16], [118, 12],
    [22, 48], [88, 52], [-66, 82], [-56, 114], [-28, 118], [92, -38]
  ];
  infillCenters.forEach(([ix, iz]) => {
    houseCandidates.push({
      x: ix + (rng() - 0.5) * 5,
      z: iz + (rng() - 0.5) * 5,
      w: 7.4 + rng() * 4.2,
      h: 4.8 + rng() * 3.8,
      d: 6.4 + rng() * 3.0,
      rotY: Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.22
    });
  });

  for (let i = 0; i < houseCandidates.length && placedHouses.length < config.houseDensity; i++) {
    const c = houseCandidates[i];
    if (canPlaceHouse(c.x, c.z, c.w, c.d, c.rotY)) {
      createHouseMesh(c.x, c.z, c.w, c.h, c.d, c.rotY);
    }
  }

  // =========================================================================
  // 8. GRÜNER BAUMGÜRTEL + BEWALDUNG DER WILHELMSHÖHE (InstancedMesh)
  // =========================================================================
  const treeTransforms = [];

  function canPlaceFlatTree(tx, tz) {
    if (roadNetwork.distanceToRoadEdge(tx, tz) < 4.8) return false;
    if (roadNetwork.distanceToBachEdge(tx, tz) < 2.2) return false;
    if (isInsideKeepOut(tx, tz, 4.2)) return false;
    if (getTerrainHeight(tx, tz) > 0.2) return false;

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
      if (dx * dx + dz * dz < 18) return false;
    }
    return true;
  }

  // a) Allee entlang des Stadtbachs
  for (let i = 0; i < 44; i++) {
    const u = i / 43;
    const p = roadNetwork.stadtbachCurve.getPointAt(u);
    const tan = roadNetwork.stadtbachCurve.getTangentAt(u);
    const len = Math.hypot(tan.x, tan.z) || 1;
    const rx = -tan.z / len;
    const rz = tan.x / len;
    const side = i % 2 === 0 ? 1 : -1;
    const offset = config.stadtbach.width / 2 + 4.2 + rng() * 5.0;
    const tx = p.x + rx * side * offset;
    const tz = p.z + rz * side * offset;
    if (canPlaceFlatTree(tx, tz)) {
      treeTransforms.push({ x: tx, y: 0, z: tz, scale: 0.85 + rng() * 0.55, type: rng() < 0.55 ? 'deciduous' : 'conifer' });
    }
  }

  // b) Lichter Baumbestand auf der Wilhelmshöhe (Foto 9!)
  let whPlaced = 0;
  let whAttempts = 0;
  while (whPlaced < wh.treeCount && whAttempts < wh.treeCount * 10) {
    whAttempts++;
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.92;
    const tx = wh.centerX + Math.cos(a) * wh.radiusX * r;
    const tz = wh.centerZ + Math.sin(a) * wh.radiusZ * r;
    // Pavillon-Kuppe leicht freilassen
    if (Math.hypot(tx - wh.centerX, tz - wh.centerZ) < 10) continue;
    const ty = sampleWilhelmshoeheY(tx, tz);
    if (ty < 1.5) continue;

    let tooClose = false;
    for (let i = Math.max(0, treeTransforms.length - whPlaced); i < treeTransforms.length; i++) {
      const t = treeTransforms[i];
      if ((tx - t.x) * (tx - t.x) + (tz - t.z) * (tz - t.z) < 28) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    treeTransforms.push({
      x: tx,
      y: ty - 0.3,
      z: tz,
      scale: 1.0 + rng() * 0.85,
      type: rng() < 0.65 ? 'deciduous' : 'conifer'
    });
    whPlaced++;
  }

  // c) Breiter Baumgürtel rund um die Altstadt
  let attempts = 0;
  const targetTotalTrees = config.treeCount;
  while (treeTransforms.length < targetTotalTrees && attempts < targetTotalTrees * 14) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const dist = 158 + rng() * 140;
    const tx = -12 + Math.cos(angle) * dist * 1.12;
    const tz = Math.sin(angle) * dist * 0.92;
    if (sampleWilhelmshoeheY(tx, tz) > 0.5) continue;
    if (canPlaceFlatTree(tx, tz)) {
      treeTransforms.push({
        x: tx,
        y: 0,
        z: tz,
        scale: 0.8 + rng() * 0.75,
        type: rng() < 0.55 ? 'conifer' : 'deciduous'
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

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.2, 6);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  treeTransforms.forEach((t, idx) => {
    dummy.position.set(t.x, t.y + 1.1 * t.scale, t.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  mapRoot.add(trunkInst);

  if (conifers.length > 0) {
    const coneGeo = new THREE.ConeGeometry(2.1, 5.4, 7);
    const coneInst = new THREE.InstancedMesh(coneGeo, foliageMat, conifers.length);
    coneInst.castShadow = true;
    coneInst.receiveShadow = true;
    conifers.forEach((t, idx) => {
      dummy.position.set(t.x, t.y + 4.3 * t.scale, t.z);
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

  if (deciduous.length > 0) {
    const crownGeo = new THREE.IcosahedronGeometry(2.15, 0);
    const crownInst = new THREE.InstancedMesh(crownGeo, foliageMat, deciduous.length);
    crownInst.castShadow = true;
    crownInst.receiveShadow = true;
    deciduous.forEach((t, idx) => {
      dummy.position.set(t.x, t.y + 3.8 * t.scale, t.z);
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
  // 9. UNSICHTBARE AUSSENGRENZEN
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
  // 10. UNTERGRUND- & HÖHENABFRAGE (GÄNSBÜHL-STEIGUNG + UNTERGRUND-TYP)
  // =========================================================================
  const kuhCfg = config.heroSpots.steinkuhPlatz;
  const kinoCfg = config.heroSpots.autokino;

  function getSurface(x, z) {
    if (roadNetwork.isOnRoad(x, z, 0.25)) return 'Asphalt';

    if (
      Math.abs(x - kinoCfg.x) <= kinoCfg.plazaWidth / 2 &&
      Math.abs(z - kinoCfg.z) <= kinoCfg.plazaDepth / 2
    ) {
      return 'Asphalt';
    }

    // Gänsbühl-Pflasterplatz
    if (Math.abs(x - gs.centerX) <= 23 && Math.abs(z - gs.centerZ) <= 23) {
      return 'Pflaster';
    }

    // Steinkuh-Platz
    if (Math.hypot(x - kuhCfg.x, z - kuhCfg.z) <= kuhCfg.plazaRadius) {
      return 'Pflaster';
    }

    if (roadNetwork.distanceToBachEdge(x, z) < -0.5) {
      return 'Stadtbach';
    }

    return 'Wiese';
  }

  function getGroundInfo(x, z) {
    const height = getTerrainHeight(x, z);
    const normal = height > 0.0001 ? getTerrainNormal(x, z) : UP_VEC;
    const surface = getSurface(x, z);
    return { height, normal, surface, isRamp: false };
  }

  function update(dt) {
    for (let i = 0; i < cloudItems.length; i++) {
      const c = cloudItems[i];
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 290) {
        c.group.position.x = -290;
      }
    }
  }

  return {
    root: mapRoot,
    config,
    roadNetwork,
    autokino: heroResult.autokino,
    buildings,
    buildingGroups: [heroResult.group, housesGroup],
    houseCount: placedHouses.length,
    treeCount: treeTransforms.length,
    getTerrainHeight,
    getSurface,
    getGroundInfo,
    toggleBlueprint,
    update
  };
}
