import * as THREE from 'three';
import { GEODATA_TERRAIN } from './geodataTerrain.js';
import { buildRoadNetwork } from './roadNetwork.js?v=130';
import { createTerrainSystem } from './terrainSystem.js?v=130';
import { buildLod2Buildings } from './lod2Loader.js';
import { buildHeroSpots, addArchitecturalEdges, tagBuildingMetadata } from './heroSpots.js?v=130';
import { CUSTOM_BUILDING_OVERRIDES } from './customBuildings.js';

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
 * Baut die reale Geodaten-Leutkirch-Map (Experiment-Branch exp/lod2-dgm1):
 * - Echtes DGM1-3D-Höhenmodell (1100 x 900 m inkl. nördlicher & dramatischer Wilhelmshöhe bis +70 m)
 * - 10 breite, live-editierbare Arcade-Straßen entlang der realen Leutkircher Hauptachsen
 * - 570+ echte 3D-LoD2-Gebäude mit originalen Dachformen, Spielzeug-Leutkirch-Stil,
 *   straßenfreigeschnitten und in E4/F4 gezielt ausgedünnt
 * - Bewaldung (Wilhelmshöhe, Friedhof/Park, Stadtbach) per InstancedMesh
 */
export function buildGeodataLeutkirchMap({ config, scene, hemiLight, dirLight, gltfLoader, addBoxCollider }) {
  const rng = createRng(config.seed + 1401);

  const mapRoot = new THREE.Group();
  mapRoot.name = 'LeutkirchGeodataMap_LoD2_DGM1';
  scene.add(mapRoot);

  // =========================================================================
  // 1. STRASSENNETZ + REALES DGM1-3D-TERRAIN (1100 x 900 m)
  // =========================================================================
  const roadNetwork = buildRoadNetwork(config);

  const terrain = createTerrainSystem({
    config,
    geodataTerrain: GEODATA_TERRAIN,
    stadtbachDistFn: roadNetwork.distanceToBachEdge
  });
  mapRoot.add(terrain.group);

  roadNetwork.setHeightSampler(terrain.getHeight);
  mapRoot.add(roadNetwork.group);

  const getTerrainHeight = terrain.getHeight;
  const getTerrainNormal = terrain.getNormal;

  // =========================================================================
  // 2. ATMOSPHÄRE, LICHT, SCHATTEN & NEBEL (für 1000 x 750 m Großstadt-Fläche)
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
    dirLight.shadow.camera.near = 30;
    dirLight.shadow.camera.far = 1280;
    dirLight.shadow.camera.left = -540;
    dirLight.shadow.camera.right = 540;
    dirLight.shadow.camera.top = 500;
    dirLight.shadow.camera.bottom = -460;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.06;
    dirLight.shadow.camera.updateProjectionMatrix();
  }

  // =========================================================================
  // 3. ECHTE 3D-LoD2-GEBÄUDE (Kacheln E2..H4, simple Geometrie ohne Fenster)
  // =========================================================================
  const lod2Result = buildLod2Buildings({
    config,
    getTerrainHeight,
    addBoxCollider
  });
  mapRoot.add(lod2Result.group);

  const buildings = [...lod2Result.buildings];
  const footprints = [...lod2Result.footprints];

  // =========================================================================
  // 3b. HANDGEBAUTE v1.4 HERO-SPOTS & CUSTOM-GEBÄUDE AN REALEN STANDORTEN!
  // =========================================================================
  const edgeMaterial = new THREE.LineBasicMaterial({
    color: config.colors.edgeLine,
    transparent: true,
    opacity: config.colors.edgeOpacity
  });

  // Exakte reale Leutkircher Koordinaten für alle detailreichen Hero-Spots aus v1.4
  const geodataHeroConfig = {
    ...config,
    gaensbuehlSlope: {
      ...config.gaensbuehlSlope,
      centerX: 184,
      centerZ: -188,
      plazaSize: 28
    },
    heroSpots: {
      ...config.heroSpots,
      gaensbuehl: { ...config.heroSpots.gaensbuehl, x: 184.0, z: -188.0, rotationY: 0.15, disabled: false },
      rathaus: { ...config.heroSpots.rathaus, x: 171.5, z: -154.0, rotationY: -Math.PI / 2, scale: 1.0, disabled: false },
      bockgebaeude: { ...config.heroSpots.bockgebaeude, x: 188.2, z: -215.4, rotationY: 0.55, scale: 1.0, disabled: false },
      bockturm: { ...config.heroSpots.bockturm, x: 202.0, z: -211.4, rotationY: 0.25, scale: 1.0, disabled: false },
      stMartin: { ...config.heroSpots.stMartin, x: 208.0, z: -46.2, rotationY: 0.35, scale: 1.05, disabled: false },
      dreifaltigkeitskirche: { ...config.heroSpots.dreifaltigkeitskirche, x: 13.2, z: -89.1, rotationY: -1.04, scale: 1.0, disabled: false },
      kornhaus: { ...config.heroSpots.kornhaus, x: 124.5, z: -209.9, rotationY: -1.22, scale: 1.0, disabled: false },
      gotischesHaus: { ...config.heroSpots.gotischesHaus, x: 128.0, z: -238.0, rotationY: Math.PI / 2, scale: 1.0, disabled: false },
      pulverturm: { ...config.heroSpots.pulverturm, x: 263.5, z: -23.1, rotationY: 0, scale: 1.0, disabled: false },
      // Zusätzliche v1.3-Platzhalter & alte Rand-Spots hier aus, da echte LoD2-Umgebung steht
      altesKloster: { ...config.heroSpots.altesKloster, disabled: true },
      gedaechtniskirche: { ...config.heroSpots.gedaechtniskirche, disabled: true },
      marktOsthaus: { ...config.heroSpots.marktOsthaus, disabled: true },
      schlossSued: { ...config.heroSpots.schlossSued, disabled: true },
      kornhausNachbar: { ...config.heroSpots.kornhausNachbar, disabled: true },
      lammgasseHaus: { ...config.heroSpots.lammgasseHaus, disabled: true },
      rathausNachbar: { ...config.heroSpots.rathausNachbar, disabled: true },
      steinkuhPlatz: { ...config.heroSpots.steinkuhPlatz, disabled: true },
      autokino: { ...config.heroSpots.autokino, disabled: true }
    }
  };

  const heroResult = buildHeroSpots({
    config: geodataHeroConfig,
    edgeMaterial,
    gltfLoader,
    addBoxCollider,
    getTerrainHeight,
    registerBuilding: (entry) => {
      buildings.push(entry);
      if (entry && entry.object) {
        footprints.push({ x: entry.object.position.x, z: entry.object.position.z, radius: 14 });
      }
    }
  });
  mapRoot.add(heroResult.group);

  // Handgebaute Custom-Gebäude (Werdich „WEHR DICH!“ & Historisches Eck-Erkerhaus / Amtsgericht) an realen Standorten!
  const customGroup = new THREE.Group();
  customGroup.name = 'LeutkirchCustomBuildings';
  const customPlacements = [
    {
      id: 'house_72',
      name: 'Werdich Eckhaus (WEHR DICH!)',
      x: 178.5,
      z: 19.0,
      rotYDeg: 340, // Runder Eckturm zeigt direkt zur Marktstraße / Obere Vorstadtstraße Kreuzung!
      colW: 11.5,
      colD: 9.5,
      build: CUSTOM_BUILDING_OVERRIDES.house_72.build
    },
    {
      id: 'house_81',
      name: 'Amtsgericht / Historisches Eck-Erkerhaus',
      x: -135.3,
      z: -70.5,
      rotYDeg: 332, // Parallel zur Karlstraße Richtung Bahnhofsarkaden / Poststraße
      colW: 18.0,
      colD: 10.0,
      build: CUSTOM_BUILDING_OVERRIDES.house_81.build
    }
  ];

  customPlacements.forEach((cp) => {
    const meshGroup = cp.build({ config, edgeMaterial });
    const baseY = getTerrainHeight(cp.x, cp.z);
    meshGroup.position.set(cp.x, baseY, cp.z);
    meshGroup.rotation.y = THREE.MathUtils.degToRad(cp.rotYDeg);
    const meta = tagBuildingMetadata(meshGroup, {
      id: cp.id,
      name: cp.name,
      kind: 'hero',
      x: cp.x,
      z: cp.z,
      rotationY: meshGroup.rotation.y
    });
    customGroup.add(meshGroup);
    const col = addBoxCollider(cp.x, cp.z, cp.colW, cp.colD, cp.id);
    buildings.push({ ...meta, object: meshGroup, collider: col });
    footprints.push({ x: cp.x, z: cp.z, radius: 14 });
  });
  mapRoot.add(customGroup);

  // Wilhelmshöhe-Gipfel-Pavillon am echten Standort Wilhelmshöhe 1
  const summitGroup = new THREE.Group();
  const sumX = 398.1;
  const sumZ = -90.3;
  summitGroup.position.set(sumX, getTerrainHeight(sumX, sumZ), sumZ);
  const pavBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.0, 3.0, 6),
    new THREE.MeshStandardMaterial({ color: '#EFECE6', roughness: 0.88, metalness: 0.05 })
  );
  pavBase.position.y = 1.5;
  pavBase.castShadow = true;
  pavBase.receiveShadow = true;
  addArchitecturalEdges(pavBase, edgeMaterial, config.colors.edgeThresholdDeg);
  summitGroup.add(pavBase);
  const pavRoof = new THREE.Mesh(
    new THREE.ConeGeometry(4.8, 3.4, 6),
    new THREE.MeshStandardMaterial({ color: '#C86D51', roughness: 0.88, metalness: 0.05 })
  );
  pavRoof.position.y = 4.65;
  pavRoof.castShadow = true;
  addArchitecturalEdges(pavRoof, edgeMaterial, config.colors.edgeThresholdDeg);
  summitGroup.add(pavRoof);
  const summitMeta = tagBuildingMetadata(summitGroup, {
    id: 'hero_wilhelmshoehe_pavillon',
    name: 'Wilhelmshöhe Gipfel-Pavillon',
    kind: 'hero',
    x: sumX,
    z: sumZ,
    rotationY: 0
  });
  mapRoot.add(summitGroup);
  const sumCol = addBoxCollider(sumX, sumZ, 6.5, 6.5, 'hero_wilhelmshoehe_pavillon');
  buildings.push({ ...summitMeta, object: summitGroup, collider: sumCol });
  footprints.push({ x: sumX, z: sumZ, radius: 9 });

  // =========================================================================
  // 4. WEICHE ALLGÄU-HORIZONT-HÜGEL & LOW-POLY-WOLKEN
  // =========================================================================
  const hillMatNear = new THREE.MeshStandardMaterial({
    color: config.colors.groundHillNear,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness,
    flatShading: true
  });
  const hillMatFar = new THREE.MeshStandardMaterial({
    color: config.colors.groundHillFar,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness,
    flatShading: true
  });

  const horizonGroup = new THREE.Group();
  horizonGroup.name = 'AllgaeuHorizonHills';
  const hillAngles = 26;
  for (let i = 0; i < hillAngles; i++) {
    const a = (i / hillAngles) * Math.PI * 2 + rng() * 0.12;
    const dist = 620 + rng() * 190;
    const radius = 145 + rng() * 130;
    const height = 36 + rng() * 52;
    const hillGeo = new THREE.ConeGeometry(radius, height, 7);
    const hill = new THREE.Mesh(hillGeo, i % 2 === 0 ? hillMatNear : hillMatFar);
    hill.position.set(Math.cos(a) * dist, height * 0.34, Math.sin(a) * dist - 25);
    hill.scale.set(1.6, 0.72, 1.4);
    hill.rotation.y = rng() * Math.PI;
    horizonGroup.add(hill);
  }
  mapRoot.add(horizonGroup);

  const cloudItems = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true
  });
  const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      const sx = 9.5 + rng() * 8.0;
      const sy = 4.5 + rng() * 3.0;
      const sz = 7.0 + rng() * 5.0;
      m.scale.set(sx, sy, sz);
      m.position.set((p - (puffs - 1) / 2) * 9.0, (rng() - 0.5) * 2.2, (rng() - 0.5) * 4.5);
      cg.add(m);
    }
    cg.position.set((rng() - 0.5) * 1050, 172 + rng() * 44, (rng() - 0.5) * 860);
    mapRoot.add(cg);
    cloudItems.push({ group: cg, speed: 1.0 + rng() * 1.3 });
  }

  // =========================================================================
  // 5. LOW-POLY-BAUMBESTAND (WILHELMSHÖHE-WALD, FRIEDHOF/PARK, STADTBACH)
  // =========================================================================
  function isClearForTree(tx, tz) {
    if (roadNetwork.distanceToRoadEdge(tx, tz) < 4.5) return false;
    if (roadNetwork.distanceToBachEdge(tx, tz) < 3.5) return false;
    for (let i = 0; i < footprints.length; i++) {
      const fp = footprints[i];
      const dx = tx - fp.x;
      const dz = tz - fp.z;
      const minD = fp.radius + 3.2;
      if (dx * dx + dz * dz < minD * minD) return false;
    }
    return true;
  }

  const treeTransforms = [];
  function tryAddTree(tx, tz, isConifer, scale) {
    if (!isClearForTree(tx, tz)) return false;
    const ty = getTerrainHeight(tx, tz);
    treeTransforms.push({ x: tx, y: ty, z: tz, isConifer, scale });
    return true;
  }

  // A) Dichter Allgäu-Wald auf der echten Wilhelmshöhe (Ost & Nordost, Höhe > 10 m)
  let whTrees = 0;
  for (let tries = 0; tries < 2200 && whTrees < 260; tries++) {
    const tx = 250 + rng() * 285;
    const tz = -440 + rng() * 520;
    const ty = getTerrainHeight(tx, tz);
    if (ty < 8.5) continue;
    const scale = 0.85 + rng() * 0.72;
    if (tryAddTree(tx, tz, rng() < 0.78, scale)) {
      whTrees++;
    }
  }

  // B) Grüner Friedhof- & Stadtweiher-Park im Süden (zwischen Wangener Str. & Festhalle)
  let parkTrees = 0;
  for (let tries = 0; tries < 700 && parkTrees < 85; tries++) {
    const tx = -45 + rng() * 175;
    const tz = 95 + rng() * 195;
    const scale = 0.78 + rng() * 0.58;
    if (tryAddTree(tx, tz, rng() < 0.32, scale)) {
      parkTrees++;
    }
  }

  // C) Uferbäume entlang Stadtbach & lockere Stadt-/Randbäume in E2..H4
  let cityTrees = 0;
  const targetCityTrees = Math.max(120, config.treeCount - whTrees - parkTrees);
  for (let tries = 0; tries < 2400 && cityTrees < targetCityTrees; tries++) {
    const tx = -490 + rng() * 980;
    const tz = -390 + rng() * 760;
    const scale = 0.75 + rng() * 0.62;
    if (tryAddTree(tx, tz, rng() < 0.48, scale)) {
      cityTrees++;
    }
  }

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

  if (treeTransforms.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 2.2, 6);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;
    treeTransforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y + 1.0 * t.scale, t.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    mapRoot.add(trunkInst);
  }

  const conifers = treeTransforms.filter((t) => t.isConifer);
  const deciduous = treeTransforms.filter((t) => !t.isConifer);

  if (conifers.length > 0) {
    const coneGeo = new THREE.ConeGeometry(2.05, 5.8, 6);
    const coneInst = new THREE.InstancedMesh(coneGeo, foliageMat, conifers.length);
    coneInst.castShadow = true;
    coneInst.receiveShadow = true;
    conifers.forEach((t, idx) => {
      dummy.position.set(t.x, t.y + 4.35 * t.scale, t.z);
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
  // 6. UNSICHTBARE WELTGRENZEN (1000 x 750 m)
  // =========================================================================
  const { minX, maxX, minZ, maxZ } = config.worldBounds;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const wallT = 6;
  addBoxCollider(midX, minZ - wallT / 2, spanX + wallT * 2, wallT);
  addBoxCollider(midX, maxZ + wallT / 2, spanX + wallT * 2, wallT);
  addBoxCollider(minX - wallT / 2, midZ, wallT, spanZ + wallT * 2);
  addBoxCollider(maxX + wallT / 2, midZ, wallT, spanZ + wallT * 2);

  // =========================================================================
  // 7. UNTERGRUND-, HÖHEN- & EDITOR-SYNCHRONISATION
  // =========================================================================
  function getSurface(x, z) {
    if (roadNetwork.isOnRoad(x, z, 0.25)) return 'Asphalt';
    if (roadNetwork.distanceToBachEdge(x, z) < -0.5) return 'Stadtbach';
    // Gänsbühl-Pflasterzone
    if (Math.abs(x - 185) <= 24 && Math.abs(z - -182) <= 20) return 'Pflaster';
    return 'Wiese';
  }

  function getGroundInfo(x, z) {
    const height = getTerrainHeight(x, z);
    const normal = getTerrainNormal(x, z);
    const surface = getSurface(x, z);
    return { height, normal, surface, isRamp: false };
  }

  function syncToTerrain() {
    roadNetwork.rebuild();
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (b && b.object) {
        b.object.position.y = getTerrainHeight(b.object.position.x, b.object.position.z);
      }
    }
  }

  function toggleBlueprint() {
    return false;
  }

  function update(dt) {
    for (let i = 0; i < cloudItems.length; i++) {
      const c = cloudItems[i];
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 540) {
        c.group.position.x = -540;
      }
    }
  }

  return {
    root: mapRoot,
    config,
    roadNetwork,
    terrain,
    autokino: null,
    buildings,
    buildingGroups: [heroResult.group, customGroup, summitGroup, lod2Result.group],
    houseCount: buildings.length,
    treeCount: treeTransforms.length,
    getTerrainHeight,
    getSurface,
    getGroundInfo,
    syncToTerrain,
    toggleBlueprint,
    update
  };
}
