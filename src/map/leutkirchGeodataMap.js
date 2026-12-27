import * as THREE from 'three';
import { GEODATA_TERRAIN } from './geodataTerrain.js?v=169';
import { buildRoadNetwork } from './roadNetwork.js?v=200';
import { createTerrainSystem } from './terrainSystem.js?v=200';
import { buildLod2Buildings } from './lod2Loader.js?v=194';
import { buildHeroSpots, addArchitecturalEdges, tagBuildingMetadata } from './heroSpots.js?v=172';
import { CUSTOM_BUILDING_OVERRIDES } from './customBuildings.js?v=200';
import { createCameraOcclusionController } from './cameraRig.js?v=170';
import { COLLIDER_WALL_INSET, buildTightRotatedColliders } from './colliderUtils.js?v=172';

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
    stadtbachDistFn: roadNetwork.sampleBachCarve
  });
  mapRoot.add(terrain.group);

  roadNetwork.setHeightSampler(terrain.getHeight);
  mapRoot.add(roadNetwork.group);

  const lakes = Array.isArray(GEODATA_TERRAIN.lakes) ? GEODATA_TERRAIN.lakes : [];

  function pointInLakePoly(px, pz, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0];
      const zi = poly[i][1];
      const xj = poly[j][0];
      const zj = poly[j][1];
      if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / ((zj - zi) || 1e-9) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function findLakeAt(px, pz) {
    for (let i = 0; i < lakes.length; i++) {
      const lk = lakes[i];
      if (px < lk._minX || px > lk._maxX || pz < lk._minZ || pz > lk._maxZ) continue;
      if (pointInLakePoly(px, pz, lk.points)) return lk;
    }
    return null;
  }

  // =========================================================================
  // 1b. AUSGEWÄHLTE STEHENDE GEWÄSSER (STADTWEIHER, REPSWEIHER, OCHSENWEIHER, KRAHOFWEIHER)
  // =========================================================================
  const lakesGroup = new THREE.Group();
  lakesGroup.name = 'Leutkirch_SelectedLakes';
  const lakeWaterMat = new THREE.MeshStandardMaterial({
    color: '#5AA9D6',
    roughness: 0.24,
    metalness: 0.14,
    transparent: true,
    opacity: 0.80,
    depthWrite: false
  });
  const lakeShoreEdgeMat = new THREE.LineBasicMaterial({
    color: '#D8CDB8',
    transparent: true,
    opacity: 0.55
  });

  lakes.forEach((lk) => {
    if (!Array.isArray(lk.points) || lk.points.length < 3) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const shape = new THREE.Shape();
    const borderPts = [];
    lk.points.forEach(([x, z], idx) => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      // Shape liegt in XY -> rotateX(-PI/2) bildet +Y auf -Z ab, daher (x, -z)!
      if (idx === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
      borderPts.push(new THREE.Vector3(x, lk.waterY - 0.14, z));
    });
    shape.closePath();
    if (borderPts.length > 0) borderPts.push(borderPts[0].clone());

    lk._minX = minX - 10;
    lk._maxX = maxX + 10;
    lk._minZ = minZ - 10;
    lk._maxZ = maxZ + 10;

    const geo = new THREE.ShapeGeometry(shape, 1);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, lakeWaterMat);
    mesh.position.y = lk.waterY - 0.22;
    mesh.receiveShadow = true;
    mesh.name = `Lake_${lk.id}`;
    lakesGroup.add(mesh);

    const rimGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const rimLine = new THREE.Line(rimGeo, lakeShoreEdgeMat);
    lakesGroup.add(rimLine);
  });
  mapRoot.add(lakesGroup);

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
  const cameraRig = createCameraOcclusionController({
    getBuildings: () => buildings,
    getTerrainHeight
  });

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
      rathaus: { ...config.heroSpots.rathaus, x: 170.83, z: -162.52, rotationY: THREE.MathUtils.degToRad(299), scale: 1.0, disabled: false },
      bockgebaeude: { ...config.heroSpots.bockgebaeude, x: 188.2, z: -215.4, rotationY: 0.55, scale: 1.0, disabled: false },
      bockturm: { ...config.heroSpots.bockturm, x: 202.0, z: -211.4, rotationY: 0.25, scale: 1.0, disabled: true },
      stMartin: { ...config.heroSpots.stMartin, x: 208.0, z: -46.2, rotationY: THREE.MathUtils.degToRad(288), scale: 1.05, disabled: true },
      dreifaltigkeitskirche: { ...config.heroSpots.dreifaltigkeitskirche, x: 13.2, z: -89.1, rotationY: THREE.MathUtils.degToRad(27), scale: 1.15, disabled: true },
      kornhaus: { ...config.heroSpots.kornhaus, x: 109.6, z: -174.75, rotationY: THREE.MathUtils.degToRad(290), scale: 1.0, disabled: true },
      gotischesHaus: { ...config.heroSpots.gotischesHaus, x: 149.88, z: -236.92, rotationY: THREE.MathUtils.degToRad(70), scale: 1.35, disabled: false },
      pulverturm: { ...config.heroSpots.pulverturm, x: 263.5, z: -23.1, rotationY: 0, scale: 1.0, disabled: true },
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
      name: 'Werdich Eckhaus – WEHR DICH! (Marktstraße 1)',
      x: 125.12,
      z: 16.2,
      rotYDeg: 347,
      scale: [1.11, 1.0, 1.14],
      colW: 11.0,
      colD: 13.5,
      build: CUSTOM_BUILDING_OVERRIDES.house_72.build
    },
    {
      id: 'house_81',
      name: 'Historisches Eck-Erkerhaus (Untere Grabenstraße 39)',
      x: 82.4,
      z: -323.9,
      rotYDeg: 17, // Parallel zur Unteren Grabenstraße 39, Straßenseite mit Freitreppe Richtung Altstadt-Ring!
      colW: 19.0,
      colD: 10.5,
      build: CUSTOM_BUILDING_OVERRIDES.house_81.build
    },
    {
      id: 'hero_grundschule_oberer_graben',
      name: 'Grundschule Oberer Graben (ehem. lod2_010)',
      x: 273.3,
      z: -172.6,
      rotYDeg: 287,
      scale: [1.15, 1.15, 1.15],
      colW: 16.0,
      colD: 26.0,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_010.build
    },
    {
      id: 'lod2_011',
      name: 'Amtsgericht Leutkirch (lod2_011)',
      x: -127.7,
      z: -78.3,
      rotYDeg: 30,
      colW: 26.0,
      colD: 14.8,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_011.build
    },
    {
      id: 'hero_polizeirevier_bahnhofstrasse',
      name: 'Polizeirevier Leutkirch (Bahnhofstraße)',
      x: -177.48,
      z: -131.52,
      rotYDeg: 69,
      colW: 21.0,
      colD: 14.0,
      maxColliderHeight: 14.0,
      build: CUSTOM_BUILDING_OVERRIDES.polizeirevier.build
    },
    {
      id: 'lod2_288',
      name: 'Stadtvilla 1908 (Bahnhofstraße 5)',
      x: -137.0,
      z: -143.8,
      rotYDeg: 17.3,
      colW: 14.6,
      colD: 9.6,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_288.build
    },
    {
      id: 'lod2_814',
      name: 'Brauerei-Gasthof zum Mohren (Wangener Straße 1)',
      x: 154.5,
      z: 80.2,
      rotYDeg: -26.7,
      colW: 30.8,
      colD: 12.0,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_814.build
    },
    {
      id: 'lod2_542',
      name: 'Marktstraße 5 (Notz Uhren & Schmuck)',
      x: 126.2,
      z: -25.4,
      rotYDeg: 15.6,
      colW: 6.4,
      colD: 7.3,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_542.build
    },
    {
      id: 'lod2_478',
      name: 'Pfefferbergweg 3',
      x: 173.0,
      z: -331.2,
      rotYDeg: 14.5,
      colW: 6.5,
      colD: 9.8,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_478.build
    },
    {
      id: 'lod2_810',
      name: 'Poststraße 8 (Jugendhaus Leutkirch)',
      x: 3.7,
      z: 34.0,
      rotYDeg: -40.3,
      colW: 16.6,
      colD: 12.6,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_810.build
    },
    {
      id: 'lod2_626',
      name: 'Künkelinstraße 9 (ALDI SÜD)',
      x: 224.8,
      z: 432.9,
      rotYDeg: -21.8,
      colW: 25.0,
      colD: 56.0,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_626.build
    },
    {
      id: 'lod2_014',
      name: 'Bahnhof Leutkirch (Bürgerbahnhof)',
      x: -447.8,
      z: -81.6,
      rotYDeg: 113.0,
      colW: 37.0,
      colD: 14.8,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_014.build
    },
    {
      id: 'hero_bockturm',
      name: 'Bockturm',
      x: 202.0,
      z: -211.4,
      rotYDeg: 14,
      colW: 5.4,
      colD: 5.4,
      build: CUSTOM_BUILDING_OVERRIDES.hero_bockturm.build
    },
    {
      id: 'lod2_284',
      name: 'Untere Grabenstraße 28 (Kaffee- & Teehaus Harr)',
      x: -11.2,
      z: -231.4,
      rotYDeg: -124,
      colW: 12.2,
      colD: 10.2,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_284.build
    },
    {
      id: 'hero_kornhaus',
      name: 'Kornhaus (Stadtbibliothek)',
      x: 109.6,
      z: -174.75,
      rotYDeg: 290,
      colW: 14.8,
      colD: 17.5,
      build: CUSTOM_BUILDING_OVERRIDES.hero_kornhaus.build
    },
    {
      id: 'lod2_119',
      name: 'Bachstraße 6 (Kunstschule Sauterleute)',
      x: 110.4,
      z: -151.0,
      rotYDeg: 290.5,
      colW: 16.0,
      colD: 13.8,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_119.build
    },
    {
      id: 'lod2_234',
      name: 'Bachstraße 7 (König Keramik)',
      x: 101.9,
      z: -112.3,
      rotYDeg: 112.0,
      colW: 11.6,
      colD: 12.4,
      build: CUSTOM_BUILDING_OVERRIDES.lod2_234.build
    },
    {
      id: 'hero_dreifaltigkeitskirche',
      name: 'Evang. Dreifaltigkeitskirche',
      x: 13.2,
      z: -89.1,
      rotYDeg: 27,
      scale: [1.15, 1.15, 1.15],
      colW: 14.2,
      colD: 24.5,
      build: CUSTOM_BUILDING_OVERRIDES.hero_dreifaltigkeitskirche.build
    },
    {
      id: 'hero_st_martin',
      name: 'Kath. Pfarrkirche St. Martin',
      x: 208.0,
      z: -46.2,
      rotYDeg: 288,
      scale: [1.05, 1.05, 1.05],
      colW: 19.0,
      colD: 37.0,
      build: CUSTOM_BUILDING_OVERRIDES.hero_st_martin.build
    },
    {
      id: 'hero_pulverturm',
      name: 'Pulverturm',
      x: 263.5,
      z: -23.1,
      rotYDeg: 0,
      colW: 7.0,
      colD: 7.0,
      build: CUSTOM_BUILDING_OVERRIDES.hero_pulverturm.build
    }
  ];

  customPlacements.forEach((cp) => {
    const meshGroup = cp.build({ config, edgeMaterial });
    const baseY = getTerrainHeight(cp.x, cp.z);
    meshGroup.position.set(cp.x, baseY, cp.z);
    meshGroup.rotation.y = THREE.MathUtils.degToRad(cp.rotYDeg);
    if (Array.isArray(cp.scale) && cp.scale.length === 3) {
      meshGroup.scale.set(cp.scale[0], cp.scale[1], cp.scale[2]);
    }
    const scaleX = Array.isArray(cp.scale) ? cp.scale[0] : 1;
    const scaleZ = Array.isArray(cp.scale) ? cp.scale[2] : 1;
    const meta = tagBuildingMetadata(meshGroup, {
      id: cp.id,
      name: cp.name,
      kind: 'hero',
      x: cp.x,
      z: cp.z,
      rotationY: meshGroup.rotation.y
    });
    customGroup.add(meshGroup);
    meshGroup.updateMatrixWorld(true);
    const cpBox = new THREE.Box3().setFromObject(meshGroup);
    const cpSubs = buildTightRotatedColliders({
      centerX: cp.x,
      centerZ: cp.z,
      width: cp.colW * scaleX,
      depth: cp.colD * scaleZ,
      rotY: meshGroup.rotation.y,
      inset: COLLIDER_WALL_INSET
    });
    let col = null;
    const cpMaxY = typeof cp.maxColliderHeight === 'number'
      ? Math.min(cpBox.max.y, baseY + cp.maxColliderHeight)
      : cpBox.max.y;
    cpSubs.forEach((sub) => {
      const created = addBoxCollider(sub.cx, sub.cz, sub.w, sub.d, cp.id, cpMaxY);
      if (!col) col = created;
    });
    buildings.push({ ...meta, object: meshGroup, collider: col });
    footprints.push({ x: cp.x, z: cp.z, radius: Math.max(cp.colW, cp.colD) * 0.65 });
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
  summitGroup.updateMatrixWorld(true);
  const sumBox = new THREE.Box3().setFromObject(summitGroup);
  const sumCol = addBoxCollider(sumX, sumZ, 5.2, 5.2, 'hero_wilhelmshoehe_pavillon', sumBox.max.y);
  buildings.push({ ...summitMeta, object: summitGroup, collider: sumCol });
  footprints.push({ x: sumX, z: sumZ, radius: 9 });

  // =========================================================================
  // 3c. KREISVERKEHRE (BAHNHOFSTRASSE & POSTSTRASSE / WANGENER STRASSE)
  // =========================================================================
  const rbMatte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  // Prozedurale Kreisverkehr-Asphalt-Textur (mit Randstein, gestrichelter Leitlinie & Fahrpfeilen!)
  const rbCanvas = document.createElement('canvas');
  rbCanvas.width = 512;
  rbCanvas.height = 512;
  const rctx = rbCanvas.getContext('2d');
  rctx.fillStyle = config.colors.roadAsphalt;
  rctx.fillRect(0, 0, 512, 512);
  // Helle äußere Randstein-Kontur
  rctx.strokeStyle = config.colors.roadCurb;
  rctx.lineWidth = 14;
  rctx.beginPath();
  rctx.arc(256, 256, 246, 0, Math.PI * 2);
  rctx.stroke();
  // Gestrichelte Mittellinie im Kreisverkehr
  rctx.strokeStyle = config.colors.roadLine;
  rctx.lineWidth = 5;
  rctx.setLineDash([18, 16]);
  rctx.beginPath();
  rctx.arc(256, 256, 178, 0, Math.PI * 2);
  rctx.stroke();
  rctx.setLineDash([]);
  // 4 weiße Richtungspfeile (gegen den Uhrzeigersinn, wie auf dem Stadtplan!)
  rctx.fillStyle = 'rgba(241, 239, 234, 0.85)';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    rctx.save();
    rctx.translate(256 + Math.cos(a) * 178, 256 + Math.sin(a) * 178);
    rctx.rotate(a - Math.PI / 2);
    rctx.beginPath();
    rctx.moveTo(0, -18);
    rctx.lineTo(11, 6);
    rctx.lineTo(4, 6);
    rctx.lineTo(4, 18);
    rctx.lineTo(-4, 18);
    rctx.lineTo(-4, 6);
    rctx.lineTo(-11, 6);
    rctx.closePath();
    rctx.fill();
    rctx.restore();
  }
  const rbTex = new THREE.CanvasTexture(rbCanvas);
  rbTex.colorSpace = THREE.SRGBColorSpace;
  rbTex.anisotropy = 4;

  const signPostMat = rbMatte('#8F969E');
  const signBlueMat = rbMatte('#2563EB');
  const roundaboutGroups = [];

  function addRoundabout({ id, name, groupName, x, z, outerRadius = 16.0 }) {
    const rbY = getTerrainHeight(x, z);
    const rbGroup = new THREE.Group();
    rbGroup.name = groupName;
    rbGroup.position.set(x, rbY, z);

    // Breite befahrbare Asphalt-Kreisfläche (deckt alle Einmündungen sauber ab!)
    const rbAsphalt = new THREE.Mesh(
      new THREE.CircleGeometry(outerRadius, 40),
      rbMatte('#FFFFFF', {
        map: rbTex,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6
      })
    );
    rbAsphalt.rotation.x = -Math.PI / 2;
    rbAsphalt.position.y = 0.20;
    rbAsphalt.receiveShadow = true;
    rbGroup.add(rbAsphalt);

    // Gepflasterter, leicht abgeschrägter Überfahr-Innenring & Mittelinsel (proportional bei kleineren Kreisverkehren)
    const islandScale = Math.min(1, outerRadius / 15.5);
    const rbApron = new THREE.Mesh(
      new THREE.CylinderGeometry(5.1 * islandScale, 6.4 * islandScale, 0.28, 24),
      rbMatte('#CFC8B8')
    );
    rbApron.position.y = 0.22;
    rbApron.receiveShadow = true;
    rbApron.castShadow = true;
    addArchitecturalEdges(rbApron, edgeMaterial, config.colors.edgeThresholdDeg);
    rbGroup.add(rbApron);

    // Grüne Mittelinsel mit Bordstein, kleinen Büschen & Low-Poly-Mittelbaum
    const rbLawn = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6 * islandScale, 5.0 * islandScale, 0.52, 20),
      rbMatte('#7FA95A')
    );
    rbLawn.position.y = 0.56;
    rbLawn.receiveShadow = true;
    rbLawn.castShadow = true;
    addArchitecturalEdges(rbLawn, edgeMaterial, config.colors.edgeThresholdDeg);
    rbGroup.add(rbLawn);

    const rbTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * islandScale, 0.42 * islandScale, 2.4 * islandScale, 6), rbMatte('#8A6B52'));
    rbTrunk.position.y = 0.8 + 1.1 * islandScale;
    rbTrunk.castShadow = true;
    addArchitecturalEdges(rbTrunk, edgeMaterial, config.colors.edgeThresholdDeg);
    rbGroup.add(rbTrunk);

    const rbCrown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1 * islandScale, 0), rbMatte('#6DA152', { flatShading: true }));
    rbCrown.position.y = 0.8 + 3.4 * islandScale;
    rbCrown.scale.set(1.05, 0.92, 1.05);
    rbCrown.castShadow = true;
    addArchitecturalEdges(rbCrown, edgeMaterial, config.colors.edgeThresholdDeg);
    rbGroup.add(rbCrown);

    // 4 bunte Low-Poly-Blumenbüsche + 4 blaue Kreisverkehr-Schilder auf der Insel
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.75 * islandScale, 0),
        rbMatte(i % 2 === 0 ? '#5E8F54' : '#D9824C', { flatShading: true })
      );
      bush.position.set(Math.cos(a) * 2.75 * islandScale, 1.05, Math.sin(a) * 2.75 * islandScale);
      bush.castShadow = true;
      rbGroup.add(bush);

      const sa = (i / 4) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.1, 6), signPostMat);
      post.position.set(Math.cos(sa) * 4.1 * islandScale, 1.65, Math.sin(sa) * 4.1 * islandScale);
      rbGroup.add(post);

      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 12), signBlueMat);
      disc.rotation.x = Math.PI / 2;
      disc.rotation.z = -sa + Math.PI / 2;
      disc.position.set(Math.cos(sa) * 4.1 * islandScale, 2.55, Math.sin(sa) * 4.1 * islandScale);
      rbGroup.add(disc);
    }

    const rbMeta = tagBuildingMetadata(rbGroup, {
      id,
      name,
      kind: 'hero',
      x,
      z,
      rotationY: 0
    });
    mapRoot.add(rbGroup);
    rbGroup.updateMatrixWorld(true);
    const rbBox = new THREE.Box3().setFromObject(rbGroup);
    // Enger Collider NUR auf der erhöhten Mittelinsel – der komplette Asphalt-Ring bleibt voll befahr- & driftbar!
    const rbColSize = 7.2 * islandScale;
    const rbCol = addBoxCollider(x, z, rbColSize, rbColSize, id, rbBox.max.y);
    buildings.push({ ...rbMeta, object: rbGroup, collider: rbCol });
    footprints.push({ x, z, radius: outerRadius + 3 });
    roundaboutGroups.push({ group: rbGroup, radius: outerRadius });
  }

  addRoundabout({
    id: 'hero_kreisverkehr_bahnhof',
    name: 'Kreisverkehr Untere Grabenstraße / Bahnhofstraße',
    groupName: 'Hero_Kreisverkehr_Bahnhofstrasse',
    x: -56.2,
    z: -186.0,
    outerRadius: 16.0
  });

  addRoundabout({
    id: 'hero_kreisverkehr_poststrasse',
    name: 'Kreisverkehr Poststraße / Wangener Straße',
    groupName: 'Hero_Kreisverkehr_Poststrasse_Wangener',
    x: 26.8,
    z: 137.4,
    outerRadius: 16.0
  });

  addRoundabout({
    id: 'hero_kreisverkehr_oberes_tor',
    name: 'Kreisverkehr Oberes Tor (Marktstraße / Wangener Str. / Untere Grabenstr.)',
    groupName: 'Hero_Kreisverkehr_Oberes_Tor',
    x: 148.0,
    z: 35.2,
    outerRadius: 13.4
  });

  if (typeof roadNetwork.setRoundaboutExclusions === 'function') {
    roadNetwork.setRoundaboutExclusions(
      roundaboutGroups.map((r) => ({ x: r.group.position.x, z: r.group.position.z, radius: r.radius }))
    );
  }

  // =========================================================================
  // 3d. STEINGRAUER ALTSTADT-PFLASTERBODEN (INNERHALB DES ALTSTADTRINGS, OHNE TILING!)
  // =========================================================================
  function createAltstadtPavingTexture() {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const pRng = createRng(config.seed + 9901);

    // Ruhiges Steingrau als Basis
    ctx.fillStyle = '#B4B3AE';
    ctx.fillRect(0, 0, size, size);

    // Großflächige, organische Helligkeits-Nuancen (verhindert jegliches Tiling / Wiederholungsmuster!)
    const shades = ['#A7A6A1', '#AEADA8', '#BAB9B4', '#C0BFB9', '#A2A19C'];
    for (let i = 0; i < 420; i++) {
      const px = pRng() * size;
      const py = pRng() * size;
      const rx = 28 + pRng() * 95;
      const ry = 24 + pRng() * 88;
      ctx.fillStyle = shades[i % shades.length];
      ctx.globalAlpha = 0.08 + pRng() * 0.1;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, pRng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Feine, subtile mineralische Körnung (wirkt aus Nah- & Vogelperspektive natürlich steinig)
    for (let i = 0; i < 6500; i++) {
      const px = pRng() * size;
      const py = pRng() * size;
      const s = 1 + pRng() * 3.2;
      ctx.fillStyle = pRng() < 0.5 ? '#8E8D88' : '#C9C8C2';
      ctx.globalAlpha = 0.14 + pRng() * 0.16;
      ctx.fillRect(px, py, s, s);
    }
    ctx.globalAlpha = 1.0;

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  let altstadtPoly = [];
  let altstadtBBox = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  let altstadtPavingMesh = null;

  function pointInAltstadtPoly(px, pz) {
    if (
      altstadtPoly.length < 3 ||
      px < altstadtBBox.minX ||
      px > altstadtBBox.maxX ||
      pz < altstadtBBox.minZ ||
      pz > altstadtBBox.maxZ
    ) {
      return false;
    }
    let inside = false;
    for (let i = 0, j = altstadtPoly.length - 1; i < altstadtPoly.length; j = i++) {
      const xi = altstadtPoly[i][0];
      const zi = altstadtPoly[i][1];
      const xj = altstadtPoly[j][0];
      const zj = altstadtPoly[j][1];
      if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / ((zj - zi) || 1e-9) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function rebuildAltstadtPaving() {
    if (altstadtPavingMesh) {
      mapRoot.remove(altstadtPavingMesh);
      if (altstadtPavingMesh.geometry) altstadtPavingMesh.geometry.dispose();
      altstadtPavingMesh = null;
    }
    const ringCurve = roadNetwork.ringCurve;
    if (!ringCurve) return;

    const ringSamples = 96;
    altstadtPoly = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < ringSamples; i++) {
      const pt = ringCurve.getPointAt(i / ringSamples);
      altstadtPoly.push([pt.x, pt.z]);
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.z < minZ) minZ = pt.z;
      if (pt.z > maxZ) maxZ = pt.z;
    }
    altstadtBBox = { minX, maxX, minZ, maxZ };
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);

    // Feines Raster (4.5 m) innerhalb des Altstadtrings -> schmiegt sich lückenlos ans 3D-Terrain an!
    const step = 4.5;
    const positions = [];
    const uvs = [];
    const indices = [];
    const nx = Math.ceil(spanX / step);
    const nz = Math.ceil(spanZ / step);

    const vertIndexMap = new Int32Array((nx + 1) * (nz + 1));
    vertIndexMap.fill(-1);
    const insideFlags = new Uint8Array((nx + 1) * (nz + 1));
    for (let iz = 0; iz <= nz; iz++) {
      const wz = minZ + iz * step;
      for (let ix = 0; ix <= nx; ix++) {
        const wx = minX + ix * step;
        if (pointInAltstadtPoly(wx, wz)) {
          insideFlags[iz * (nx + 1) + ix] = 1;
        }
      }
    }

    function getVert(ix, iz) {
      const key = iz * (nx + 1) + ix;
      if (vertIndexMap[key] !== -1) return vertIndexMap[key];
      const wx = minX + ix * step;
      const wz = minZ + iz * step;
      const wy = getTerrainHeight(wx, wz) + 0.055;
      const idx = positions.length / 3;
      positions.push(wx, wy, wz);
      uvs.push((wx - minX) / spanX, (wz - minZ) / spanZ);
      vertIndexMap[key] = idx;
      return idx;
    }

    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const k00 = iz * (nx + 1) + ix;
        const k10 = k00 + 1;
        const k01 = k00 + (nx + 1);
        const k11 = k01 + 1;
        const cIn = insideFlags[k00] + insideFlags[k10] + insideFlags[k01] + insideFlags[k11];
        if (cIn >= 3) {
          const a = getVert(ix, iz);
          const b = getVert(ix + 1, iz);
          const c = getVert(ix + 1, iz + 1);
          const d = getVert(ix, iz + 1);
          indices.push(a, d, b, b, d, c);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: createAltstadtPavingTexture(),
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    altstadtPavingMesh = new THREE.Mesh(geo, mat);
    altstadtPavingMesh.name = 'Altstadt_Paving_Base';
    altstadtPavingMesh.receiveShadow = true;
    mapRoot.add(altstadtPavingMesh);
  }

  rebuildAltstadtPaving();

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
  const terrCx = GEODATA_TERRAIN.centerX || 0;
  const terrCz = GEODATA_TERRAIN.centerZ || 0;
  const terrHalfSpan = Math.max(GEODATA_TERRAIN.sizeX || 1100, GEODATA_TERRAIN.sizeZ || 900) * 0.5;
  const hillAngles = 28;
  for (let i = 0; i < hillAngles; i++) {
    const a = (i / hillAngles) * Math.PI * 2 + rng() * 0.12;
    const dist = terrHalfSpan + 420 + rng() * 280;
    const radius = 210 + rng() * 190;
    const height = 52 + rng() * 72;
    const hillGeo = new THREE.ConeGeometry(radius, height, 7);
    const hill = new THREE.Mesh(hillGeo, i % 2 === 0 ? hillMatNear : hillMatFar);
    hill.position.set(terrCx + Math.cos(a) * dist, height * 0.34, terrCz + Math.sin(a) * dist);
    hill.scale.set(1.75, 0.75, 1.5);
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
  const cloudSpanX = Math.max(1050, (GEODATA_TERRAIN.sizeX || 1100) * 0.92);
  const cloudSpanZ = Math.max(860, (GEODATA_TERRAIN.sizeZ || 900) * 0.92);
  const cloudCount = (GEODATA_TERRAIN.sizeX || 1100) > 1500 ? 24 : 14;
  for (let i = 0; i < cloudCount; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      const sx = 11.0 + rng() * 9.5;
      const sy = 5.0 + rng() * 3.5;
      const sz = 8.0 + rng() * 6.0;
      m.scale.set(sx, sy, sz);
      m.position.set((p - (puffs - 1) / 2) * 10.5, (rng() - 0.5) * 2.5, (rng() - 0.5) * 5.0);
      cg.add(m);
    }
    cg.position.set(
      terrCx + (rng() - 0.5) * cloudSpanX,
      205 + rng() * 58,
      terrCz + (rng() - 0.5) * cloudSpanZ
    );
    mapRoot.add(cg);
    cloudItems.push({ group: cg, speed: 1.2 + rng() * 1.5 });
  }

  // =========================================================================
  // 5. LOW-POLY-BAUMBESTAND (WILHELMSHÖHE-WALD, FRIEDHOF/PARK, STADTBACH)
  // =========================================================================
  function isClearForTree(tx, tz) {
    if (roadNetwork.distanceToRoadEdge(tx, tz) < 4.5) return false;
    if (roadNetwork.distanceToBachEdge(tx, tz) < 3.5) return false;
    if (findLakeAt(tx, tz)) return false;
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

  // D) Erweiterte Allgäu-Hügelwälder auf den neuen DGM1-Kacheln (Wilhelmshöhe-Rücken & Nord-/Osthügel)
  if ((GEODATA_TERRAIN.sizeX || 1100) > 1500) {
    const minWX = terrCx - (GEODATA_TERRAIN.sizeX || 3800) * 0.46;
    const spanWX = (GEODATA_TERRAIN.sizeX || 3800) * 0.92;
    const minWZ = terrCz - (GEODATA_TERRAIN.sizeZ || 3800) * 0.46;
    const spanWZ = (GEODATA_TERRAIN.sizeZ || 3800) * 0.92;
    let outerForest = 0;
    for (let tries = 0; tries < 3600 && outerForest < 620; tries++) {
      const tx = minWX + rng() * spanWX;
      const tz = minWZ + rng() * spanWZ;
      if (tx > -510 && tx < 510 && tz > -390 && tz < 390) continue;
      const ty = getTerrainHeight(tx, tz);
      if (ty < 12.5) continue;
      const scale = 0.95 + rng() * 0.85;
      if (tryAddTree(tx, tz, rng() < 0.72, scale)) {
        outerForest++;
      }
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
    for (let i = 0; i < roundaboutGroups.length; i++) {
      const rb = roundaboutGroups[i];
      if (Math.hypot(x - rb.group.position.x, z - rb.group.position.z) <= rb.radius + 0.2) return 'Asphalt';
    }
    if (typeof roadNetwork.getBridgeHeightAt === 'function' && roadNetwork.getBridgeHeightAt(x, z)) {
      return 'Asphalt';
    }
    if (roadNetwork.isOnRoad(x, z, 0.25)) return 'Asphalt';
    const lake = findLakeAt(x, z);
    if (lake) return lake.name;
    if (roadNetwork.distanceToBachEdge(x, z) < -0.5) return 'Stadtbach';
    // Innerhalb des Altstadtrings: immer steingraues Pflaster statt Wiese
    if (pointInAltstadtPoly(x, z)) return 'Pflaster';
    // Gänsbühl-Pflasterzone
    if (Math.abs(x - 185) <= 24 && Math.abs(z - -182) <= 20) return 'Pflaster';
    return 'Wiese';
  }

  function getGroundInfo(x, z) {
    const baseHeight = getTerrainHeight(x, z);
    const roadLift = typeof roadNetwork.getRoadLiftAt === 'function' ? roadNetwork.getRoadLiftAt(x, z) : 0;
    let height = baseHeight + roadLift;
    let normal = getTerrainNormal(x, z);

    // Automatische befahrbare Straßenbrücken über Wasserläufe
    const bridgeInfo = typeof roadNetwork.getBridgeHeightAt === 'function'
      ? roadNetwork.getBridgeHeightAt(x, z)
      : null;
    if (bridgeInfo) {
      height = Math.max(height, bridgeInfo.height);
      if (bridgeInfo.onDeck) {
        normal = new THREE.Vector3(0, 1, 0);
      }
    }

    // Exakte Höhenanbindung an beide flache Kreisverkehr-Asphaltscheiben (inkl. sanftem Rand-Übergang)
    for (let i = 0; i < roundaboutGroups.length; i++) {
      const rb = roundaboutGroups[i];
      const dRb = Math.hypot(x - rb.group.position.x, z - rb.group.position.z);
      const outer = rb.radius + 1.6;
      if (dRb < outer) {
        const rbSurfaceY = rb.group.position.y + 0.205;
        const inner = rb.radius - 0.2;
        const t = dRb <= inner ? 1 : Math.max(0, 1 - (dRb - inner) / 1.8);
        const targetY = Math.max(height, rbSurfaceY);
        height = height + (targetY - height) * t;
      }
    }

    const surface = getSurface(x, z);
    return { height, normal, surface, isRamp: false };
  }

  function syncToTerrain() {
    roadNetwork.rebuild();
    rebuildAltstadtPaving();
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
    const maxCloudX = terrCx + cloudSpanX * 0.55;
    const minCloudX = terrCx - cloudSpanX * 0.55;
    for (let i = 0; i < cloudItems.length; i++) {
      const c = cloudItems[i];
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > maxCloudX) {
        c.group.position.x = minCloudX;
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
    buildingGroups: [heroResult.group, customGroup, summitGroup, ...roundaboutGroups.map((r) => r.group), lod2Result.group],
    houseCount: buildings.length,
    treeCount: treeTransforms.length,
    getTerrainHeight,
    getSurface,
    getGroundInfo,
    syncToTerrain,
    toggleBlueprint,
    applyCameraCollision: cameraRig.applyCameraCollision,
    resetCameraOcclusion: cameraRig.resetCameraOcclusion,
    weatherTargets: {
      terrain,
      roadNetwork,
      getAltstadtPavingMat: () => (altstadtPavingMesh ? altstadtPavingMesh.material : null),
      hillMatNear,
      hillMatFar,
      cloudMat,
      foliageMat,
      lakeWaterMat,
      getTerrainHeight
    },
    update
  };
}
