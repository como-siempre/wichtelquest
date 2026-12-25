import * as THREE from 'three';
import { MAP_CONFIG } from './mapConfig.js?v=170';
import { createFacadeWindowTexture } from './textures.js';
import { buildRoadNetwork } from './roadNetwork.js?v=130';
import { buildHeroSpots, addArchitecturalEdges, tagBuildingMetadata } from './heroSpots.js?v=130';
import { createTerrainSystem } from './terrainSystem.js?v=130';
import { SVG_GREY_BUILDINGS } from './svgBuildingsData.js?v=130';
import { CUSTOM_BUILDING_OVERRIDES } from './customBuildings.js?v=178';
import { buildGeodataLeutkirchMap } from './leutkirchGeodataMap.js?v=178';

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
  if (config.useGeodataMode) {
    return buildGeodataLeutkirchMap({ config, scene, hemiLight, dirLight, gltfLoader, addBoxCollider });
  }
  const rng = createRng(config.seed);

  const mapRoot = new THREE.Group();
  mapRoot.name = 'SpielzeugLeutkirchMap';
  scene.add(mapRoot);

  // =========================================================================
  // 1. STRASSENNETZ + ECHTES 3D-HEIGHTMAP-TERRAIN (GÄNSBÜHL, BACHBETT, WILHELMSHÖHE)
  // =========================================================================
  const gs = config.gaensbuehlSlope;
  const wh = config.wilhelmshoehe;

  const roadNetwork = buildRoadNetwork(config);

  const terrain = createTerrainSystem({
    config,
    stadtbachDistFn: roadNetwork.distanceToBachEdge
  });
  mapRoot.add(terrain.group);

  // Straßen nahtlos ans 3D-Terrain anschmiegen (inkl. Wilhelmshöhe-Bergstraße!)
  roadNetwork.setHeightSampler(terrain.getHeight);
  mapRoot.add(roadNetwork.group);

  const getTerrainHeight = terrain.getHeight;
  const getTerrainNormal = terrain.getNormal;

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
    dirLight.shadow.camera.far = 660;
    dirLight.shadow.camera.left = -290;
    dirLight.shadow.camera.right = 240;
    dirLight.shadow.camera.top = 290;
    dirLight.shadow.camera.bottom = -235;
    dirLight.shadow.bias = -0.0004;
    dirLight.shadow.normalBias = 0.04;
    dirLight.shadow.camera.updateProjectionMatrix();
  }

  // =========================================================================
  // 3. WILHELMSHÖHE-GIPFEL-PAVILLON, HORIZONT-HÜGEL & WOLKEN
  // =========================================================================
  const buildings = [];
  function registerBuilding(entry) {
    buildings.push(entry);
  }

  // Kleiner Festberg-Pavillon auf dem Gipfel der Wilhelmshöhe (erreichbar über die Bergstraße!)
  const summitGroup = new THREE.Group();
  const summitY = getTerrainHeight(wh.centerX, wh.centerZ);
  summitGroup.position.set(wh.centerX, summitY, wh.centerZ);
  const pavilionBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.6, 2.8, 6),
    new THREE.MeshStandardMaterial({ color: '#EFECE6', roughness: 0.88, metalness: 0.05 })
  );
  pavilionBase.position.y = 1.2;
  pavilionBase.castShadow = true;
  pavilionBase.receiveShadow = true;
  summitGroup.add(pavilionBase);

  const pavilionRoof = new THREE.Mesh(
    new THREE.ConeGeometry(4.4, 2.6, 6),
    new THREE.MeshStandardMaterial({ color: '#B85D43', roughness: 0.88, metalness: 0.05 })
  );
  pavilionRoof.position.y = 3.7;
  pavilionRoof.castShadow = true;
  summitGroup.add(pavilionRoof);

  const summitMeta = tagBuildingMetadata(summitGroup, {
    id: 'hero_wilhelmshoehe_pavillon',
    name: 'Wilhelmshöhe Fest-Pavillon',
    kind: 'hero',
    x: wh.centerX,
    z: wh.centerZ,
    rotationY: 0
  });
  registerBuilding({ ...summitMeta, object: summitGroup });
  mapRoot.add(summitGroup);
  addBoxCollider(wh.centerX, wh.centerZ, 7.2, 7.2, 'hero_wilhelmshoehe_pavillon');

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
    const dist = isFar ? 410 + rng() * 95 : 350 + rng() * 55;
    const hx = -15 + Math.cos(angle) * dist;
    const hz = Math.sin(angle) * dist * 0.88;
    if (Math.hypot(hx - wh.centerX, hz - wh.centerZ) < 150) continue;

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
    cg.position.set(-260 + rng() * 500, 165 + rng() * 30, -230 + rng() * 440);
    cloudsGroup.add(cg);
    cloudItems.push({ group: cg, speed: 0.6 + rng() * 0.9 });
  }
  mapRoot.add(cloudsGroup);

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
    ...Object.values(CUSTOM_BUILDING_OVERRIDES).map((c) => ({ x: c.x, z: c.z, r: c.keepOutRadius || 10 })),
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
      // Keine Kulissen-Häuser auf dem ansteigenden Gänsbühl-Platz oder am steilen Wilhelmshöhe-Hang
      const ty = getTerrainHeight(wx, wz);
      if (ty > 0.35 || ty < -0.35) return false;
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
    const customSpec = CUSTOM_BUILDING_OVERRIDES[buildingId];

    // PRNG-Verbrauch konstant halten, damit alle nachfolgenden Häuser ihre Farben/Formen exakt behalten
    const palette = facadeMaterials[Math.floor(rng() * facadeMaterials.length)];
    const isTerracotta = rng() < 0.72;
    const roofMat = isTerracotta
      ? terracottaRoofMats[Math.floor(rng() * terracottaRoofMats.length)]
      : slateRoofMats[Math.floor(rng() * slateRoofMats.length)];
    const roofH = 2.6 + rng() * 2.2;
    const hasChimney = rng() < 0.45;
    const chimneyRand = hasChimney ? rng() : 0;

    let house;
    let finalX = cx;
    let finalZ = cz;
    let finalRotY = rotY;
    let buildingName = `Altstadthaus ${houseIndex}`;

    if (customSpec && typeof customSpec.build === 'function') {
      finalX = typeof customSpec.x === 'number' ? customSpec.x : cx;
      finalZ = typeof customSpec.z === 'number' ? customSpec.z : cz;
      finalRotY = typeof customSpec.rotYDeg === 'number' ? THREE.MathUtils.degToRad(customSpec.rotYDeg) : rotY;
      buildingName = customSpec.name || buildingName;

      house = customSpec.build({ config, edgeMaterial });
      house.position.set(finalX, getTerrainHeight(finalX, finalZ), finalZ);
      house.rotation.y = finalRotY;
      if (Array.isArray(customSpec.scale) && customSpec.scale.length === 3) {
        house.scale.set(customSpec.scale[0], customSpec.scale[1], customSpec.scale[2]);
      }
    } else {
      house = new THREE.Group();
      const baseY = getTerrainHeight(cx, cz);
      house.position.set(cx, baseY, cz);
      house.rotation.y = rotY;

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

      const roofOverhang = 0.55;
      const roofGeo = createGableRoofGeo(d + roofOverhang, roofH, w + roofOverhang);
      const roofMesh = new THREE.Mesh(roofGeo, roofMat);
      roofMesh.rotation.y = Math.PI / 2;
      roofMesh.position.y = h - 0.02;
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      addArchitecturalEdges(roofMesh, edgeMaterial, config.colors.edgeThresholdDeg);
      house.add(roofMesh);

      if (hasChimney) {
        const chimney = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 1.5, 0.65),
          palette.solidMat
        );
        chimney.position.set((chimneyRand - 0.5) * (w * 0.45), h + roofH * 0.68, d * 0.18);
        chimney.castShadow = true;
        house.add(chimney);
      }
    }

    const meta = tagBuildingMetadata(house, {
      id: buildingId,
      name: buildingName,
      kind: customSpec ? 'hero' : 'house',
      x: finalX,
      z: finalZ,
      rotationY: finalRotY
    });
    registerBuilding({ ...meta, object: house });

    housesGroup.add(house);

    house.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(house);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    addBoxCollider(center.x, center.z, size.x, size.z, buildingId);

    placedHouses.push({
      id: buildingId,
      x: finalX,
      z: finalZ,
      radius: Math.hypot(size.x / 2, size.z / 2)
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

  // 0. Zuerst alle exakt aus assets/ref/map.svg extrahierten grauen Gebäude (Randgebäude + Altstadt-Blöcke)!
  const outerSvg = SVG_GREY_BUILDINGS.filter((b) => b.zone === 'outer');
  const innerSvg = SVG_GREY_BUILDINGS.filter((b) => b.zone === 'inner');
  [...outerSvg, ...innerSvg].forEach((b) => {
    houseCandidates.push({
      x: b.x,
      z: b.z,
      w: b.w,
      h: b.h,
      d: b.d,
      rotY: b.rotY
    });
  });

  // 1. Ergänzende Lückenfüller entlang der Hauptachsen (nur falls noch freie Plätze bleiben)
  collectCurveCandidates(roadNetwork.marktstrasseCurve, config.roadWidth, 12, [-1, 1], 1.0, 3.6);
  collectCurveCandidates(roadNetwork.kornhausBachCurve, config.innerRoadWidth, 10, [-1, 1], 1.0, 3.6);
  collectCurveCandidates(roadNetwork.ringCurve, config.roadWidth, 32, [-1, 1], 1.2, 4.8);

  for (let i = 0; i < houseCandidates.length && placedHouses.length < config.houseDensity; i++) {
    const c = houseCandidates[i];
    if (canPlaceHouse(c.x, c.z, c.w, c.d, c.rotY)) {
      createHouseMesh(c.x, c.z, c.w, c.h, c.d, c.rotY);
    }
  }

  // Sicherstellen, dass jedes explizit definierte Custom-Gebäude (z. B. house_72)
  // garantiert an seiner Zielposition steht – auch wenn weniger reguläre Häuser platziert wurden.
  Object.entries(CUSTOM_BUILDING_OVERRIDES).forEach(([customId, customSpec]) => {
    if (placedHouses.some((h) => h.id === customId)) return;
    if (!customSpec || typeof customSpec.build !== 'function') return;

    const finalX = customSpec.x;
    const finalZ = customSpec.z;
    const finalRotY = THREE.MathUtils.degToRad(customSpec.rotYDeg || 0);
    const house = customSpec.build({ config, edgeMaterial });
    house.position.set(finalX, getTerrainHeight(finalX, finalZ), finalZ);
    house.rotation.y = finalRotY;
    if (Array.isArray(customSpec.scale) && customSpec.scale.length === 3) {
      house.scale.set(customSpec.scale[0], customSpec.scale[1], customSpec.scale[2]);
    }

    const meta = tagBuildingMetadata(house, {
      id: customId,
      name: customSpec.name || customId,
      kind: 'hero',
      x: finalX,
      z: finalZ,
      rotationY: finalRotY
    });
    registerBuilding({ ...meta, object: house });
    housesGroup.add(house);

    house.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(house);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    addBoxCollider(center.x, center.z, size.x, size.z, customId);

    placedHouses.push({
      id: customId,
      x: finalX,
      z: finalZ,
      radius: Math.hypot(size.x / 2, size.z / 2)
    });
  });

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
      treeTransforms.push({ x: tx, y: getTerrainHeight(tx, tz), z: tz, scale: 0.85 + rng() * 0.55, type: rng() < 0.55 ? 'deciduous' : 'conifer' });
    }
  }

  // b) Lichter Baumbestand auf der Wilhelmshöhe (hält Abstand zur Bergstraße!)
  let whPlaced = 0;
  let whAttempts = 0;
  while (whPlaced < wh.treeCount && whAttempts < wh.treeCount * 12) {
    whAttempts++;
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.92;
    const tx = wh.centerX + Math.cos(a) * wh.radiusX * r;
    const tz = wh.centerZ + Math.sin(a) * wh.radiusZ * r;
    // Pavillon-Kuppe & Bergstraße sauber freilassen
    if (Math.hypot(tx - wh.centerX, tz - wh.centerZ) < 12) continue;
    if (roadNetwork.distanceToRoadEdge(tx, tz) < 5.5) continue;
    const ty = getTerrainHeight(tx, tz);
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
    if (getTerrainHeight(tx, tz) > 1.2) continue;
    if (canPlaceFlatTree(tx, tz)) {
      treeTransforms.push({
        x: tx,
        y: getTerrainHeight(tx, tz),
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
    const normal = getTerrainNormal(x, z);
    const surface = getSurface(x, z);
    return { height, normal, surface, isRamp: false };
  }

  /**
   * Synchronisiert Straßen, Gebäude & Pavillon nach Live-Änderungen am 3D-Terrain.
   */
  function syncToTerrain() {
    roadNetwork.rebuild();
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (b && b.object) {
        b.object.position.y = getTerrainHeight(b.object.position.x, b.object.position.z);
      }
    }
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
    terrain,
    autokino: heroResult.autokino,
    buildings,
    buildingGroups: [heroResult.group, housesGroup, summitGroup],
    houseCount: placedHouses.length,
    treeCount: treeTransforms.length,
    getTerrainHeight,
    getSurface,
    getGroundInfo,
    syncToTerrain,
    toggleBlueprint,
    update
  };
}
