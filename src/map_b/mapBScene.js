import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MAP_B_DATA } from './mapBData.js';
import { MAP_CONFIG } from '../map/mapConfig.js?v=198';
import { createRoadTexture } from '../map/textures.js';
import { CUSTOM_BUILDING_OVERRIDES } from '../map/customBuildings.js?v=200';
import { buildHeroSpots, addArchitecturalEdges, tagBuildingMetadata } from '../map/heroSpots.js?v=172';
import { COLLIDER_WALL_INSET, buildTightRotatedColliders } from '../map/colliderUtils.js?v=172';
import { createWeatherSystem, WEATHER_MODES, TIME_MODES } from '../map/weatherSystem.js?v=200';
import { createMapEditor } from '../editor/mapEditor.js?v=189';

function decodeInt16Base64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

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

const rng = createRng(20261228);

const { bounds, terrain, buildings, bldgPolys, heroFits, stations, roads, junctions, areas, watersLine, watersPoly } = MAP_B_DATA;
const cols = terrain.segX + 1;
const rows = terrain.segZ + 1;
const cellX = bounds.sizeX / terrain.segX;
const cellZ = bounds.sizeZ / terrain.segZ;
const heightsCm = decodeInt16Base64(terrain.heightsCmB64);

// Live veränderbare Terrain-Höhen (für Editor-Modus 4: 3D-Terrain)
const liveHeights = new Float32Array(cols * rows);
const baseHeights = new Float32Array(cols * rows);
for (let i = 0; i < cols * rows; i++) {
  const h = heightsCm[i] * 0.01;
  liveHeights[i] = h;
  baseHeights[i] = h;
}

function getTerrainHeight(wx, wz) {
  let fx = (wx - bounds.minX) / cellX;
  let fz = (wz - bounds.minZ) / cellZ;
  fx = Math.max(0, Math.min(terrain.segX - 1e-6, fx));
  fz = Math.max(0, Math.min(terrain.segZ - 1e-6, fz));
  const c0 = Math.floor(fx);
  const r0 = Math.floor(fz);
  const tx = fx - c0;
  const tz = fz - r0;
  const h00 = liveHeights[r0 * cols + c0];
  const h10 = liveHeights[r0 * cols + c0 + 1];
  const h01 = liveHeights[(r0 + 1) * cols + c0];
  const h11 = liveHeights[(r0 + 1) * cols + c0 + 1];
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

function getTerrainNormal(wx, wz) {
  const eps = 1.5;
  const hL = getTerrainHeight(wx - eps, wz);
  const hR = getTerrainHeight(wx + eps, wz);
  const hD = getTerrainHeight(wx, wz - eps);
  const hU = getTerrainHeight(wx, wz + eps);
  return new THREE.Vector3(hL - hR, 2 * eps, hD - hU).normalize();
}

// =========================================================================
// SCENE, RENDERER, CAMERA & LICHT (Map A Atmosphäre)
// =========================================================================
const canvasContainer = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
canvasContainer.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const skyColor = new THREE.Color(MAP_CONFIG.colors.skyAndFog);
scene.background = skyColor;
scene.fog = new THREE.Fog(skyColor, MAP_CONFIG.lighting.fogNear, MAP_CONFIG.lighting.fogFar);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 5000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 12;
controls.maxDistance = 2200;

const hemiLight = new THREE.HemisphereLight(MAP_CONFIG.colors.hemiSky, MAP_CONFIG.colors.hemiGround, MAP_CONFIG.lighting.hemiIntensity);
scene.add(hemiLight);

const sun = new THREE.DirectionalLight(MAP_CONFIG.colors.sunLight, MAP_CONFIG.lighting.sunIntensity);
sun.position.set(...MAP_CONFIG.lighting.sunPosition);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 20;
sun.shadow.camera.far = 2600;
sun.shadow.camera.left = -900;
sun.shadow.camera.right = 900;
sun.shadow.camera.top = 700;
sun.shadow.camera.bottom = -700;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.08;
scene.add(sun);
scene.add(sun.target);

// =========================================================================
// TERRAIN MESH (DGM1 ~4m, Wilhelmshöhe 1.5×) + LIVE-SCULPTING
// =========================================================================
const terrainGeo = new THREE.PlaneGeometry(bounds.sizeX, bounds.sizeZ, terrain.segX, terrain.segZ);
terrainGeo.rotateX(-Math.PI / 2);
const posAttr = terrainGeo.attributes.position;
const colorArr = new Float32Array(posAttr.count * 3);
const cLow = new THREE.Color('#9AC06E');
const cMid = new THREE.Color('#86B05E');
const cHigh = new THREE.Color('#6F9650');
const cPeak = new THREE.Color('#8B9A76');
const tmpColor = new THREE.Color();
const snowColor = new THREE.Color('#EDF3F9');
let terrainSnowAmount = 0;

const cxWorld = (bounds.minX + bounds.maxX) * 0.5;
const czWorld = (bounds.minZ + bounds.maxZ) * 0.5;

function updateTerrainVerticesAndColors() {
  for (let i = 0; i < posAttr.count; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = bounds.minX + c * cellX;
    const z = bounds.minZ + r * cellZ;
    const h = liveHeights[r * cols + c];
    posAttr.setXYZ(i, x, h, z);

    if (h < 6) tmpColor.copy(cLow);
    else if (h < 28) tmpColor.lerpColors(cLow, cMid, (h - 6) / 22);
    else if (h < 62) tmpColor.lerpColors(cMid, cHigh, (h - 28) / 34);
    else tmpColor.lerpColors(cHigh, cPeak, Math.min(1, (h - 62) / 50));

    if (terrainSnowAmount > 0.001) {
      tmpColor.lerp(snowColor, terrainSnowAmount);
    }
    colorArr[i * 3] = tmpColor.r;
    colorArr[i * 3 + 1] = tmpColor.g;
    colorArr[i * 3 + 2] = tmpColor.b;
  }
  posAttr.needsUpdate = true;
  if (terrainGeo.attributes.color) terrainGeo.attributes.color.needsUpdate = true;
  terrainGeo.computeVertexNormals();
}

terrainGeo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
updateTerrainVerticesAndColors();

const terrainMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.92,
  metalness: 0.02
});
const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
terrainMesh.receiveShadow = true;
terrainMesh.name = 'MapB_Terrain';
scene.add(terrainMesh);

// =========================================================================
// HILFSFUNKTIONEN: GEOMETRIE, SPATIAL HASHES, BRÜCKEN
// =========================================================================
function pointInPoly2D(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / ((zj - zi) || 1e-9) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function pointToSegDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function segIntersect2D(ax, az, bx, bz, cx, cz, dx, dz) {
  const rX = bx - ax, rZ = bz - az;
  const sX = dx - cx, sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((cx - ax) * sZ - (cz - az) * sX) / denom;
  const u = ((cx - ax) * rZ - (cz - az) * rX) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: ax + t * rX, z: az + t * rZ };
  }
  return null;
}

function densifyPolyline(pts, closed, maxStep = 3.6) {
  const out = [];
  const count = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(len / maxStep));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}

// =========================================================================
// LAYER-GRUPPEN & MAP-A-MATERIALIEN
// =========================================================================
const mapRoot = new THREE.Group();
mapRoot.name = 'LeutkirchMapB_Root';
scene.add(mapRoot);

const groups = {
  buildings: new THREE.Group(),
  hero: new THREE.Group(),
  main: new THREE.Group(),
  minor: new THREE.Group(),
  path: new THREE.Group(),
  areas: new THREE.Group(),
  water: new THREE.Group(),
  trees: new THREE.Group()
};
Object.values(groups).forEach((g) => mapRoot.add(g));

const pickables = [];
const allBuildingEntries = [];
const colliders = [];

function addBoxCollider(cx, cz, bw, bd, buildingId = null, maxY = null) {
  const entry = {
    minX: cx - bw * 0.5,
    maxX: cx + bw * 0.5,
    minZ: cz - bd * 0.5,
    maxZ: cz + bd * 0.5
  };
  if (typeof maxY === 'number' && Number.isFinite(maxY)) entry.maxY = maxY;
  if (buildingId) entry.__buildingId = buildingId;
  colliders.push(entry);
  return entry;
}

const roadTex = createRoadTexture({
  asphaltHex: MAP_CONFIG.colors.roadAsphalt,
  curbHex: MAP_CONFIG.colors.roadCurb,
  lineHex: MAP_CONFIG.colors.roadLine
});

const makeMat = (color, polyFactor, rough = 0.88, extra = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: rough,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: polyFactor,
    polygonOffsetUnits: polyFactor,
    side: THREE.DoubleSide,
    ...extra
  });

const matMainRoad = new THREE.MeshStandardMaterial({
  map: roadTex,
  roughness: 0.86,
  metalness: 0.05,
  polygonOffset: true,
  polygonOffsetFactor: -6,
  polygonOffsetUnits: -6
});
const matMinorRoad = new THREE.MeshStandardMaterial({
  map: roadTex,
  roughness: 0.88,
  metalness: 0.04,
  polygonOffset: true,
  polygonOffsetFactor: -4,
  polygonOffsetUnits: -4
});
const matAsphaltPlainMain = makeMat(MAP_CONFIG.colors.roadAsphalt, -6, 0.86);
const matAsphaltPlainMinor = makeMat(MAP_CONFIG.colors.roadAsphalt, -4, 0.88);
const matPed = makeMat('#C8BEB0', -3, 0.90);
const matPath = makeMat('#9E9585', -2, 0.94);
const matPlaza = makeMat('#D5CCC0', -1, 0.90);
const matParking = makeMat('#727882', -1, 0.90);
const matWater = makeMat('#5AA9D6', -2, 0.24, { transparent: true, opacity: 0.82, metalness: 0.14 });

// Map A Brücken-Materialien
const bridgeDeckMat = new THREE.MeshStandardMaterial({
  map: roadTex,
  roughness: 0.86,
  metalness: 0.05,
  polygonOffset: true,
  polygonOffsetFactor: -7,
  polygonOffsetUnits: -7
});
const bridgeConcreteMat = new THREE.MeshStandardMaterial({ color: '#CBD2D9', roughness: 0.88, metalness: 0.05 });
const bridgeGirderMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.84, metalness: 0.12 });
const bridgeAbutmentMat = new THREE.MeshStandardMaterial({ color: '#7B8794', roughness: 0.90, metalness: 0.05 });
const bridgeCurbMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.85, metalness: 0.06 });
const bridgeRailMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.55 });

function buildRibbonMesh(pts, width, closed, yLift, mat, meta, useUv = false, tileLength = 14) {
  const dense = densifyPolyline(pts, closed, 3.6);
  if (dense.length < 2) return null;
  const hw = width * 0.5;
  const n = dense.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  let accLen = 0;
  for (let i = 0; i < n; i++) {
    const p = dense[i];
    if (i > 0) accLen += Math.hypot(p[0] - dense[i - 1][0], p[1] - dense[i - 1][1]);
    const prev = i > 0 ? dense[i - 1] : (closed ? dense[n - 1] : p);
    const next = i < n - 1 ? dense[i + 1] : (closed ? dense[0] : p);
    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    const rx = -tz, rz = tx;

    const lx = p[0] - rx * hw, lz = p[1] - rz * hw;
    const mx = p[0], mz = p[1];
    const rpx = p[0] + rx * hw, rpz = p[1] + rz * hw;

    positions.push(
      lx, getTerrainHeight(lx, lz) + yLift, lz,
      mx, getTerrainHeight(mx, mz) + yLift + 0.015, mz,
      rpx, getTerrainHeight(rpx, rpz) + yLift, rpz
    );
    if (useUv) {
      const v = accLen / tileLength;
      uvs.push(0, v, 0.5, v, 1, v);
    }
  }

  const segCount = closed ? n : n - 1;
  for (let i = 0; i < segCount; i++) {
    const a = i * 3;
    const b = ((i + 1) % n) * 3;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
    indices.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (useUv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.userData = meta;
  return mesh;
}

function buildPolygonMesh(pts, yLift, mat, meta) {
  if (pts.length < 3) return null;
  const contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  if (!tris.length) return null;
  const positions = new Float32Array(pts.length * 3);
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    positions[i * 3] = x;
    positions[i * 3 + 1] = getTerrainHeight(x, z) + yLift;
    positions[i * 3 + 2] = z;
  }
  const indices = [];
  for (const [a, b, c] of tris) {
    const ax = pts[a][0], az = pts[a][1];
    const bx = pts[b][0], bz = pts[b][1];
    const cx = pts[c][0], cz = pts[c][1];
    const crossY = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (crossY >= 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.userData = meta;
  return mesh;
}

// =========================================================================
// STEINGRAUER ALTSTADT-BODEN (OHNE OSTHANG BEI ST. MARTIN & BOCKTURM)
// =========================================================================
const ALTSTADT_RING_POLY = [
  [135, -296], [218, -258], [258, -165], [256, -55], [228, 12],
  [152, 38], [68, 36], [-20, -52], [-42, -138], [-56.2, -186.0],
  [-18, -236], [56, -280]
];

function isAltstadtGrayGround(wx, wz) {
  if (!pointInPoly2D(wx, wz, ALTSTADT_RING_POLY)) return false;
  // Östlich der Kirche St. Martin (x ~ 208) und östlich des Bockturms (x ~ 202) Richtung Wilhelmshöhe bleibt es GRÜN!
  if (wx > 214) return false;
  if (wz < -150 && wx > 204) return false;
  return true;
}

function createAltstadtPavingTexture() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const pRng = createRng(9901);
  ctx.fillStyle = '#B4B3AE';
  ctx.fillRect(0, 0, size, size);
  const shades = ['#A7A6A1', '#AEADA8', '#BAB9B4', '#C0BFB9', '#A2A19C'];
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = shades[i % shades.length];
    ctx.globalAlpha = 0.08 + pRng() * 0.1;
    ctx.beginPath();
    ctx.ellipse(pRng() * size, pRng() * size, 28 + pRng() * 95, 24 + pRng() * 88, pRng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 6500; i++) {
    ctx.fillStyle = pRng() < 0.5 ? '#8E8D88' : '#C9C8C2';
    ctx.globalAlpha = 0.14 + pRng() * 0.16;
    ctx.fillRect(pRng() * size, pRng() * size, 1 + pRng() * 3.2, 1 + pRng() * 3.2);
  }
  ctx.globalAlpha = 1.0;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

const altstadtPavingMat = new THREE.MeshStandardMaterial({
  map: createAltstadtPavingTexture(),
  roughness: 0.90,
  metalness: 0.04,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1
});

function buildAltstadtPaving() {
  const minX = -60, maxX = 220, minZ = -300, maxZ = 44;
  const step = 4.0;
  const nx = Math.ceil((maxX - minX) / step);
  const nz = Math.ceil((maxZ - minZ) / step);
  const inside = new Uint8Array((nx + 1) * (nz + 1));
  const vMap = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      if (isAltstadtGrayGround(minX + ix * step, minZ + iz * step)) {
        inside[iz * (nx + 1) + ix] = 1;
      }
    }
  }
  const pos = [], uvs = [], idx = [];
  function getV(ix, iz) {
    const k = iz * (nx + 1) + ix;
    if (vMap[k] !== -1) return vMap[k];
    const x = minX + ix * step;
    const z = minZ + iz * step;
    const id = pos.length / 3;
    pos.push(x, getTerrainHeight(x, z) + 0.07, z);
    uvs.push((x - minX) / (maxX - minX), (z - minZ) / (maxZ - minZ));
    vMap[k] = id;
    return id;
  }
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const k00 = iz * (nx + 1) + ix;
      const cIn = inside[k00] + inside[k00 + 1] + inside[k00 + nx + 1] + inside[k00 + nx + 2];
      if (cIn >= 3) {
        const a = getV(ix, iz), b = getV(ix + 1, iz), c = getV(ix + 1, iz + 1), d = getV(ix, iz + 1);
        idx.push(a, d, b, b, d, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, altstadtPavingMat);
  mesh.receiveShadow = true;
  mesh.name = 'Altstadt_Paving_Gray';
  groups.areas.add(mesh);
}
buildAltstadtPaving();

// =========================================================================
// PLÄTZE, GEWÄSSER, STRASSEN (MAP A OPTIK) & AUTOMATISCHE BRÜCKEN
// =========================================================================
const ROAD_BUCKET = 20.0;
const roadSegHash = new Map();
const roadLiftByTier = { main: 0.28, minor: 0.22, ped: 0.20, path: 0.18 };

function hashRoadSeg(ax, az, bx, bz, hw, lift, kind) {
  const pad = hw + 2.0;
  const x0 = Math.floor((Math.min(ax, bx) - pad) / ROAD_BUCKET);
  const x1 = Math.floor((max(ax, bx) + pad) / ROAD_BUCKET);
  const z0 = Math.floor((Math.min(az, bz) - pad) / ROAD_BUCKET);
  const z1 = Math.floor((max(az, bz) + pad) / ROAD_BUCKET);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const key = `${ix},${iz}`;
      if (!roadSegHash.has(key)) roadSegHash.set(key, []);
      roadSegHash.get(key).push({ ax, az, bx, bz, hw, lift, kind });
    }
  }
}
const max = Math.max;

for (const a of areas) {
  const mat = a.kind === 'plaza' ? matPlaza : matParking;
  const lift = a.kind === 'plaza' ? 0.15 : 0.13;
  const mesh = buildPolygonMesh(a.pts, lift, mat, {
    type: a.kind === 'plaza' ? 'Platz' : 'Parkplatz',
    name: a.name || '(ohne Namen)',
    hw: a.hw,
    widthText: 'Fläche (OSM-Polygon)'
  });
  if (mesh) {
    groups.areas.add(mesh);
    pickables.push(mesh);
  }
}

for (const wp of watersPoly) {
  const mesh = buildPolygonMesh(wp.pts, 0.18, matWater, {
    type: 'Wasserfläche', name: wp.name || 'Gewässer', hw: 'natural=water', widthText: 'Fläche'
  });
  if (mesh) groups.water.add(mesh);
}

const mainStreamSegs = [];
for (const wl of watersLine) {
  const mesh = buildRibbonMesh(wl.pts, wl.w, false, 0.20, matWater, {
    type: 'Fließgewässer', name: wl.name || 'Bach', hw: 'waterway', widthText: `${wl.w.toFixed(1)} m`
  });
  if (mesh) groups.water.add(mesh);
  if (wl.w >= 2.8) {
    for (let i = 0; i < wl.pts.length - 1; i++) {
      mainStreamSegs.push({ ax: wl.pts[i][0], az: wl.pts[i][1], bx: wl.pts[i + 1][0], bz: wl.pts[i + 1][1], w: wl.w });
    }
  }
}

const wSrcLabel = { osm_width: 'OSM width-Tag', osm_lanes: 'OSM lanes-Tag', default: 'Standardwert (Typ)' };
const roadSegsForBridges = [];

for (const rd of roads) {
  const isPed = rd.hw === 'pedestrian';
  const useRoadTex = (rd.tier === 'main' || (rd.tier === 'minor' && !isPed && rd.hw !== 'service'));
  let mat = matMinorRoad;
  let lift = roadLiftByTier.minor;
  if (rd.tier === 'main') {
    mat = matMainRoad;
    lift = roadLiftByTier.main;
  } else if (rd.tier === 'path') {
    mat = matPath;
    lift = roadLiftByTier.path;
  } else if (isPed) {
    mat = matPed;
    lift = roadLiftByTier.ped;
  } else if (rd.hw === 'service') {
    mat = matAsphaltPlainMinor;
    lift = 0.21;
  }

  const mesh = buildRibbonMesh(rd.pts, rd.w, rd.closed, lift, mat, {
    type: rd.tier === 'main' ? 'Hauptstraße' : rd.tier === 'minor' ? 'Nebenstraße' : 'Weg/Pfad',
    name: rd.name || '(ohne Namen)',
    hw: rd.hw,
    widthText: `${rd.w.toFixed(1)} m (${wSrcLabel[rd.wSrc] || rd.wSrc})`
  }, useUvFor(useRoadTex), 14);
  if (mesh) {
    groups[rd.tier].add(mesh);
    pickables.push(mesh);
  }

  const segCount = rd.closed ? rd.pts.length : rd.pts.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = rd.pts[i];
    const b = rd.pts[(i + 1) % rd.pts.length];
    hashRoadSeg(a[0], a[1], b[0], b[1], rd.w * 0.5, lift, rd.tier === 'path' ? 'Weg' : 'Asphalt');
    if (rd.tier === 'main' || (rd.tier === 'minor' && rd.hw !== 'pedestrian')) {
      roadSegsForBridges.push({ id: rd.id, ax: a[0], az: a[1], bx: b[0], bz: b[1], halfW: rd.w * 0.5, lift });
    }
  }
}
function useUvFor(b) { return b; }

const discGeo = new THREE.CircleGeometry(1, 16);
discGeo.rotateX(-Math.PI / 2);
for (const j of junctions) {
  const mat = j.tier === 'main' ? matAsphaltPlainMain : matAsphaltPlainMinor;
  const lift = j.tier === 'main' ? roadLiftByTier.main + 0.005 : roadLiftByTier.minor + 0.005;
  const m = new THREE.Mesh(discGeo, mat);
  m.position.set(j.x, getTerrainHeight(j.x, j.z) + lift, j.z);
  m.scale.setScalar(j.r);
  m.receiveShadow = true;
  groups[j.tier].add(m);
}

// Automatische Beton-Asphalt-Brücken an allen Eschach-Querungen (Map A Stil)
const bridges = [];
const bridgeHits = [];
for (const rs of roadSegsForBridges) {
  const rLen = Math.hypot(rs.bx - rs.ax, rs.bz - rs.az);
  if (rLen < 0.1) continue;
  const rtx = (rs.bx - rs.ax) / rLen, rtz = (rs.bz - rs.az) / rLen;
  for (const ws of mainStreamSegs) {
    const hit = segIntersect2D(rs.ax, rs.az, rs.bx, rs.bz, ws.ax, ws.az, ws.bx, ws.bz);
    if (!hit) continue;
    const wLen = Math.hypot(ws.bx - ws.ax, ws.bz - ws.az) || 1;
    const sinAng = Math.abs(rtx * ((ws.bz - ws.az) / wLen) - rtz * ((ws.bx - ws.ax) / wLen));
    if (sinAng < 0.25) continue;
    bridgeHits.push({ x: hit.x, z: hit.z, tx: rtx, tz: rtz, halfW: rs.halfW, lift: rs.lift, waterW: ws.w, sinAng });
  }
}
const bridgeClusters = [];
for (const h of bridgeHits) {
  const c = bridgeClusters.find((cl) => Math.hypot(cl.x - h.x, cl.z - h.z) < 16);
  if (!c) bridgeClusters.push({ ...h, count: 1 });
  else {
    c.x = (c.x * c.count + h.x) / (c.count + 1);
    c.z = (c.z * c.count + h.z) / (c.count + 1);
    c.halfW = Math.max(c.halfW, h.halfW);
    c.waterW = Math.max(c.waterW, h.waterW);
    c.count += 1;
  }
}
for (const cl of bridgeClusters) {
  const W = cl.halfW * 2;
  const spanLen = Math.min(24, Math.max(cl.waterW + 8.0, (cl.waterW + 4.0) / Math.max(0.45, cl.sinAng)));
  const halfLen = spanLen * 0.5;
  const rampLen = 6.0;
  const h1 = getTerrainHeight(cl.x - cl.tx * (halfLen + 3), cl.z - cl.tz * (halfLen + 3));
  const h2 = getTerrainHeight(cl.x + cl.tx * (halfLen + 3), cl.z + cl.tz * (halfLen + 3));
  const hc = getTerrainHeight(cl.x, cl.z);
  const deckY = Math.max(Math.max(h1, h2) + cl.lift + 0.16, hc + 1.65);

  bridges.push({ cx: cl.x, cz: cl.z, tx: cl.tx, tz: cl.tz, halfLen, halfW: cl.halfW, deckY, rampLen });

  const bg = new THREE.Group();
  bg.position.set(cl.x, 0, cl.z);
  bg.rotation.y = Math.atan2(cl.tx, cl.tz);

  const deckGeo = new THREE.PlaneGeometry(W, spanLen);
  const uv = deckGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (spanLen / 14));
  deckGeo.rotateX(-Math.PI / 2);
  const deckMesh = new THREE.Mesh(deckGeo, bridgeDeckMat);
  deckMesh.position.y = deckY + 0.02;
  deckMesh.receiveShadow = true;
  bg.add(deckMesh);

  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 1.0, 0.45, spanLen), bridgeConcreteMat);
  slab.position.y = deckY - 0.22;
  slab.castShadow = true; slab.receiveShadow = true;
  bg.add(slab);

  for (const s of [-1, 1]) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, spanLen), bridgeGirderMat);
    girder.position.set(s * (cl.halfW + 0.28), deckY - 0.45, 0);
    girder.castShadow = true;
    bg.add(girder);

    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, spanLen), bridgeCurbMat);
    curb.position.set(s * (cl.halfW + 0.28), deckY + 0.11, 0);
    curb.receiveShadow = true;
    bg.add(curb);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, spanLen), bridgeRailMat);
    rail.position.set(s * (cl.halfW + 0.46), deckY + 1.05, 0);
    bg.add(rail);
    const railLow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, spanLen), bridgeRailMat);
    railLow.position.set(s * (cl.halfW + 0.46), deckY + 0.62, 0);
    bg.add(railLow);

    const postCount = Math.max(3, Math.floor(spanLen / 3.5));
    for (let pi = 0; pi <= postCount; pi++) {
      const pz = -halfLen + (pi / postCount) * spanLen;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.12), bridgeRailMat);
      post.position.set(s * (cl.halfW + 0.46), deckY + 0.58, pz);
      bg.add(post);
    }

    const abut = new THREE.Mesh(new THREE.BoxGeometry(W + 1.4, 3.5, 1.4), bridgeAbutmentMat);
    abut.position.set(0, deckY - 1.9, s * (halfLen - 0.5));
    bg.add(abut);

    // Auffahrtsrampe
    const rEndX = cl.x + cl.tx * s * (halfLen + rampLen);
    const rEndZ = cl.z + cl.tz * s * (halfLen + rampLen);
    const rEndY = getTerrainHeight(rEndX, rEndZ) + cl.lift;
    const rGeo = new THREE.BufferGeometry();
    const hw = cl.halfW;
    const zIn = s * halfLen, zOut = s * (halfLen + rampLen);
    const vPos = new Float32Array([
      -hw, deckY + 0.015, zIn,  hw, deckY + 0.015, zIn,  hw, rEndY, zOut,
      -hw, deckY + 0.015, zIn,  hw, rEndY, zOut,         -hw, rEndY, zOut
    ]);
    rGeo.setAttribute('position', new THREE.BufferAttribute(vPos, 3));
    rGeo.computeVertexNormals();
    const rMat = new THREE.MeshStandardMaterial({ color: MAP_CONFIG.colors.roadAsphalt, roughness: 0.86, side: THREE.DoubleSide });
    bg.add(new THREE.Mesh(rGeo, rMat));
  }
  groups.water.add(bg);
}

// =========================================================================
// GENERISCHE LoD2-GEBÄUDE (OHNE DIE 24 ERSETZTEN HERO-/CUSTOM-STANDORTE)
// =========================================================================
function createTrisMesh(b64, scale, mat, addEdges) {
  const q = decodeInt16Base64(b64);
  const pos = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) pos[i] = q[i] / scale;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (addEdges) {
    const edgeGeo = new THREE.EdgesGeometry(geo, 28);
    const edgeMat = new THREE.LineBasicMaterial({ color: '#3A3532', transparent: true, opacity: 0.16 });
    mesh.add(new THREE.LineSegments(edgeGeo, edgeMat));
  }
  return mesh;
}

const wallMat = new THREE.MeshStandardMaterial({ color: '#F1ECE1', roughness: 0.88, metalness: 0.04 });
const roofMat = new THREE.MeshStandardMaterial({ color: '#C66A4E', roughness: 0.86, metalness: 0.05 });

const lod2WallMesh = createTrisMesh(buildings.wallTrisB64, buildings.quantScale, wallMat, true);
const lod2RoofMesh = createTrisMesh(buildings.roofTrisB64, buildings.quantScale, roofMat, true);
groups.buildings.add(lod2WallMesh);
groups.buildings.add(lod2RoofMesh);

// =========================================================================
// HERO- & STREET-VIEW-CUSTOM-GEBÄUDE AUS MAP A (KUBATUR-ANGEPASST)
// =========================================================================
const edgeMaterial = new THREE.LineBasicMaterial({
  color: MAP_CONFIG.colors.edgeLine,
  transparent: true,
  opacity: MAP_CONFIG.colors.edgeOpacity
});

function getFitTransform(id, baseX, baseZ, baseColW, baseColD, baseScale = [1, 1, 1]) {
  const hf = heroFits && heroFits[id];
  if (!hf || !hf.matched) {
    return { x: baseX, z: baseZ, scale: baseScale };
  }
  const refW = Math.max(2, baseColW * baseScale[0]);
  const refD = Math.max(2, baseColD * baseScale[2]);
  const ratioW = Math.max(0.82, Math.min(1.25, hf.lodW / refW));
  const ratioD = Math.max(0.82, Math.min(1.25, hf.lodD / refD));
  return {
    x: hf.cx,
    z: hf.cz,
    scale: [baseScale[0] * ratioW, baseScale[1] * ((ratioW + ratioD) * 0.5), baseScale[2] * ratioD]
  };
}

const rathausFit = getFitTransform('hero_rathaus', 170.83, -162.52, 14.0, 20.0, [1, 1, 1]);
const bockFit = getFitTransform('hero_bockgebaeude', 188.2, -215.4, 14.0, 11.0, [1, 1, 1]);
const gotFit = getFitTransform('hero_gotisches_haus', 149.88, -236.92, 11.0, 15.0, [1.35, 1.35, 1.35]);

const heroConfigB = {
  ...MAP_CONFIG,
  gaensbuehlSlope: { ...MAP_CONFIG.gaensbuehlSlope, centerX: 184, centerZ: -188, plazaSize: 28 },
  heroSpots: {
    ...MAP_CONFIG.heroSpots,
    gaensbuehl: { ...MAP_CONFIG.heroSpots.gaensbuehl, x: 184.0, z: -188.0, rotationY: 0.15, disabled: false },
    rathaus: { ...MAP_CONFIG.heroSpots.rathaus, x: 171.03, z: -165.54, rotationY: THREE.MathUtils.degToRad(300.5), scale: 1.0, disabled: false },
    bockgebaeude: { ...MAP_CONFIG.heroSpots.bockgebaeude, x: bockFit.x, z: bockFit.z, rotationY: 0.55, scale: bockFit.scale[0], disabled: false },
    gotischesHaus: { ...MAP_CONFIG.heroSpots.gotischesHaus, x: 146.26, z: -241.60, rotationY: THREE.MathUtils.degToRad(284.0), scale: 1.0, disabled: false },
    bockturm: { ...MAP_CONFIG.heroSpots.bockturm, disabled: true },
    stMartin: { ...MAP_CONFIG.heroSpots.stMartin, disabled: true },
    dreifaltigkeitskirche: { ...MAP_CONFIG.heroSpots.dreifaltigkeitskirche, disabled: true },
    kornhaus: { ...MAP_CONFIG.heroSpots.kornhaus, disabled: true },
    pulverturm: { ...MAP_CONFIG.heroSpots.pulverturm, disabled: true },
    altesKloster: { ...MAP_CONFIG.heroSpots.altesKloster, disabled: true },
    gedaechtniskirche: { ...MAP_CONFIG.heroSpots.gedaechtniskirche, disabled: true },
    marktOsthaus: { ...MAP_CONFIG.heroSpots.marktOsthaus, disabled: true },
    schlossSued: { ...MAP_CONFIG.heroSpots.schlossSued, disabled: true },
    kornhausNachbar: { ...MAP_CONFIG.heroSpots.kornhausNachbar, disabled: true },
    lammgasseHaus: { ...MAP_CONFIG.heroSpots.lammgasseHaus, disabled: true },
    rathausNachbar: { ...MAP_CONFIG.heroSpots.rathausNachbar, disabled: true },
    steinkuhPlatz: { ...MAP_CONFIG.heroSpots.steinkuhPlatz, disabled: true },
    autokino: { ...MAP_CONFIG.heroSpots.autokino, disabled: true }
  }
};

const gltfLoader = new GLTFLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
gltfLoader.setDRACOLoader(dracoLoader);

const heroResult = buildHeroSpots({
  config: heroConfigB,
  edgeMaterial,
  gltfLoader,
  addBoxCollider,
  getTerrainHeight,
  registerBuilding: (entry) => allBuildingEntries.push(entry)
});
groups.hero.add(heroResult.group);

// Exakte 3D-Kubatur- & Collider-Anpassung für Rathaus (Marktstraße 26) und Gotisches Haus (Marktstraße 32)
[
  {
    id: 'hero_rathaus',
    x: 171.03,
    z: -165.54,
    rotY: THREE.MathUtils.degToRad(300.5),
    scale: [1.234, 1.188, 1.268],
    colW: 21.60,
    colD: 14.20
  },
  {
    id: 'hero_gotisches_haus',
    x: 146.26,
    z: -241.60,
    rotY: THREE.MathUtils.degToRad(284.0),
    scale: [1.315, 1.269, 1.294],
    colW: 15.85,
    colD: 15.33
  }
].forEach((fit) => {
  const entry = allBuildingEntries.find((b) => (b.buildingId || b.id) === fit.id);
  if (!entry || !entry.object) return;
  entry.object.position.set(fit.x, getTerrainHeight(fit.x, fit.z), fit.z);
  entry.object.rotation.y = fit.rotY;
  entry.object.scale.set(fit.scale[0], fit.scale[1], fit.scale[2]);
  entry.object.updateMatrixWorld(true);
  const maxY = new THREE.Box3().setFromObject(entry.object).max.y;

  // Alte gleichmäßige Collider entfernen und exakte gedrehte LoD2-Collider eintragen
  for (let i = colliders.length - 1; i >= 0; i--) {
    if (colliders[i].__buildingId === fit.id) colliders.splice(i, 1);
  }
  const subs = buildTightRotatedColliders({
    centerX: fit.x,
    centerZ: fit.z,
    width: fit.colW,
    depth: fit.colD,
    rotY: fit.rotY,
    inset: COLLIDER_WALL_INSET
  });
  let firstCol = null;
  subs.forEach((s) => {
    const c = addBoxCollider(s.cx, s.cz, s.w, s.d, fit.id, maxY);
    if (!firstCol) firstCol = c;
  });
  entry.collider = firstCol;
});

const customPlacements = [
  { id: 'house_72', name: 'Werdich Eckhaus – WEHR DICH! (Marktstraße 1)', x: 125.12, z: 16.2, rotYDeg: 347, scale: [1.11, 1.0, 1.14], colW: 11.0, colD: 13.5, build: CUSTOM_BUILDING_OVERRIDES.house_72.build },
  { id: 'house_81', name: 'Historisches Eck-Erkerhaus (Untere Grabenstraße 39)', x: 82.4, z: -323.9, rotYDeg: 17, colW: 19.0, colD: 10.5, build: CUSTOM_BUILDING_OVERRIDES.house_81.build },
  { id: 'hero_grundschule_oberer_graben', name: 'Grundschule Oberer Graben', x: 273.3, z: -172.6, rotYDeg: 287, scale: [1.15, 1.15, 1.15], colW: 16.0, colD: 26.0, build: CUSTOM_BUILDING_OVERRIDES.lod2_010.build },
  { id: 'lod2_011', name: 'Amtsgericht Leutkirch', x: -127.7, z: -78.3, rotYDeg: 30, colW: 26.0, colD: 14.8, build: CUSTOM_BUILDING_OVERRIDES.lod2_011.build },
  { id: 'hero_polizeirevier_bahnhofstrasse', name: 'Polizeirevier Leutkirch', x: -177.48, z: -131.52, rotYDeg: 69, colW: 21.0, colD: 14.0, maxColliderHeight: 14.0, build: CUSTOM_BUILDING_OVERRIDES.polizeirevier.build },
  { id: 'lod2_288', name: 'Stadtvilla 1908 (Bahnhofstraße 5)', x: -137.0, z: -143.8, rotYDeg: 17.3, colW: 14.6, colD: 9.6, build: CUSTOM_BUILDING_OVERRIDES.lod2_288.build },
  { id: 'lod2_814', name: 'Brauerei-Gasthof zum Mohren (Wangener Straße 1)', x: 154.5, z: 80.2, rotYDeg: -26.7, colW: 30.8, colD: 12.0, build: CUSTOM_BUILDING_OVERRIDES.lod2_814.build },
  { id: 'lod2_542', name: 'Marktstraße 5 (Notz Uhren & Schmuck)', x: 126.2, z: -25.4, rotYDeg: 15.6, colW: 6.4, colD: 7.3, build: CUSTOM_BUILDING_OVERRIDES.lod2_542.build },
  { id: 'lod2_478', name: 'Pfefferbergweg 3', x: 173.0, z: -331.2, rotYDeg: 14.5, colW: 6.5, colD: 9.8, build: CUSTOM_BUILDING_OVERRIDES.lod2_478.build },
  { id: 'lod2_810', name: 'Poststraße 8 (Jugendhaus Leutkirch)', x: 3.7, z: 34.0, rotYDeg: -40.3, colW: 16.6, colD: 12.6, build: CUSTOM_BUILDING_OVERRIDES.lod2_810.build },
  { id: 'lod2_626', name: 'Künkelinstraße 9 (ALDI SÜD)', x: 224.8, z: 432.9, rotYDeg: -21.8, colW: 25.0, colD: 56.0, build: CUSTOM_BUILDING_OVERRIDES.lod2_626.build },
  { id: 'lod2_014', name: 'Bahnhof Leutkirch (Bürgerbahnhof)', x: -447.8, z: -81.6, rotYDeg: 113.0, colW: 37.0, colD: 14.8, build: CUSTOM_BUILDING_OVERRIDES.lod2_014.build },
  { id: 'hero_bockturm', name: 'Bockturm', x: 202.0, z: -211.4, rotYDeg: 14, colW: 5.4, colD: 5.4, build: CUSTOM_BUILDING_OVERRIDES.hero_bockturm.build },
  { id: 'lod2_284', name: 'Untere Grabenstraße 28 (Kaffee- & Teehaus Harr)', x: -11.2, z: -231.4, rotYDeg: -124, colW: 12.2, colD: 10.2, build: CUSTOM_BUILDING_OVERRIDES.lod2_284.build },
  { id: 'hero_kornhaus', name: 'Kornhaus (Stadtbibliothek)', x: 109.6, z: -174.75, rotYDeg: 290, colW: 14.8, colD: 17.5, build: CUSTOM_BUILDING_OVERRIDES.hero_kornhaus.build },
  { id: 'lod2_119', name: 'Bachstraße 6 (Kunstschule Sauterleute)', x: 110.4, z: -151.0, rotYDeg: 290.5, colW: 16.0, colD: 13.8, build: CUSTOM_BUILDING_OVERRIDES.lod2_119.build },
  { id: 'lod2_234', name: 'Bachstraße 7 (König Keramik)', x: 101.9, z: -112.3, rotYDeg: 112.0, colW: 11.6, colD: 12.4, build: CUSTOM_BUILDING_OVERRIDES.lod2_234.build },
  { id: 'hero_dreifaltigkeitskirche', name: 'Evang. Dreifaltigkeitskirche', x: 13.2, z: -89.1, rotYDeg: 27, scale: [1.15, 1.15, 1.15], colW: 14.2, colD: 24.5, build: CUSTOM_BUILDING_OVERRIDES.hero_dreifaltigkeitskirche.build },
  { id: 'hero_st_martin', name: 'Kath. Pfarrkirche St. Martin', x: 208.0, z: -46.2, rotYDeg: 288, scale: [1.05, 1.05, 1.05], colW: 19.0, colD: 37.0, build: CUSTOM_BUILDING_OVERRIDES.hero_st_martin.build },
  { id: 'hero_pulverturm', name: 'Pulverturm', x: 263.5, z: -23.1, rotYDeg: 0, colW: 7.0, colD: 7.0, build: CUSTOM_BUILDING_OVERRIDES.hero_pulverturm.build }
];

customPlacements.forEach((cp) => {
  const fit = getFitTransform(cp.id, cp.x, cp.z, cp.colW, cp.colD, cp.scale || [1, 1, 1]);
  const meshGroup = cp.build({ config: MAP_CONFIG, edgeMaterial });
  const baseY = getTerrainHeight(fit.x, fit.z);
  meshGroup.position.set(fit.x, baseY, fit.z);
  meshGroup.rotation.y = THREE.MathUtils.degToRad(cp.rotYDeg);
  meshGroup.scale.set(fit.scale[0], fit.scale[1], fit.scale[2]);
  const meta = tagBuildingMetadata(meshGroup, {
    id: cp.id, name: cp.name, kind: 'hero', x: fit.x, z: fit.z, rotationY: meshGroup.rotation.y
  });
  groups.hero.add(meshGroup);
  meshGroup.updateMatrixWorld(true);
  const cpBox = new THREE.Box3().setFromObject(meshGroup);
  const cpMaxY = typeof cp.maxColliderHeight === 'number'
    ? Math.min(cpBox.max.y, baseY + cp.maxColliderHeight)
    : cpBox.max.y;
  const subs = buildTightRotatedColliders({
    centerX: fit.x,
    centerZ: fit.z,
    width: cp.colW * fit.scale[0],
    depth: cp.colD * fit.scale[2],
    rotY: meshGroup.rotation.y,
    inset: COLLIDER_WALL_INSET
  });
  let firstCol = null;
  subs.forEach((s) => {
    const c = addBoxCollider(s.cx, s.cz, s.w, s.d, cp.id, cpMaxY);
    if (!firstCol) firstCol = c;
  });
  allBuildingEntries.push({ ...meta, object: meshGroup, collider: firstCol });
});

// Wilhelmshöhe Gipfel-Pavillon
const pavFit = getFitTransform('hero_wilhelmshoehe_pavillon', 398.1, -90.3, 8.0, 8.0, [1, 1, 1]);
const summitGroup = new THREE.Group();
summitGroup.position.set(pavFit.x, getTerrainHeight(pavFit.x, pavFit.z), pavFit.z);
const pavBase = new THREE.Mesh(
  new THREE.CylinderGeometry(3.8, 4.0, 3.0, 6),
  new THREE.MeshStandardMaterial({ color: '#EFECE6', roughness: 0.88, metalness: 0.05 })
);
pavBase.position.y = 1.5; pavBase.castShadow = true; pavBase.receiveShadow = true;
addArchitecturalEdges(pavBase, edgeMaterial, MAP_CONFIG.colors.edgeThresholdDeg);
summitGroup.add(pavBase);
const pavRoof = new THREE.Mesh(
  new THREE.ConeGeometry(4.8, 3.4, 6),
  new THREE.MeshStandardMaterial({ color: '#C86D51', roughness: 0.88, metalness: 0.05 })
);
pavRoof.position.y = 4.65; pavRoof.castShadow = true;
addArchitecturalEdges(pavRoof, edgeMaterial, MAP_CONFIG.colors.edgeThresholdDeg);
summitGroup.add(pavRoof);
const summitMeta = tagBuildingMetadata(summitGroup, {
  id: 'hero_wilhelmshoehe_pavillon', name: 'Wilhelmshöhe Gipfel-Pavillon', kind: 'hero', x: pavFit.x, z: pavFit.z, rotationY: 0
});
groups.hero.add(summitGroup);
summitGroup.updateMatrixWorld(true);
const sumCol = addBoxCollider(pavFit.x, pavFit.z, 5.2, 5.2, 'hero_wilhelmshoehe_pavillon', new THREE.Box3().setFromObject(summitGroup).max.y);
allBuildingEntries.push({ ...summitMeta, object: summitGroup, collider: sumCol });

// =========================================================================
// SPATIAL HASH FÜR EXAKTE 2D-POLYGON-KOLLISION (ALLE 3034 LoD2-GEBÄUDE!)
// =========================================================================
const POLY_BUCKET = 25.0;
const polyHash = new Map();
const parsedPolys = [];

for (const flat of bldgPolys) {
  const maxY = flat[0];
  const pts = [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 1; i + 1 < flat.length; i += 2) {
    const x = flat[i], z = flat[i + 1];
    pts.push([x, z]);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  if (pts.length < 3) continue;
  const cxP = pts.reduce((acc, p) => acc + p[0], 0) / pts.length;
  const czP = pts.reduce((acc, p) => acc + p[1], 0) / pts.length;
  let ignoreCollision = false;
  for (let bi = 0; bi < bridges.length; bi++) {
    const b = bridges[bi];
    const maxAlong = b.halfLen + b.rampLen + 1.5;
    const maxAcross = b.halfW + 1.5;
    if (maxY < b.deckY + 6.5) {
      const dxC = cxP - b.cx, dzC = czP - b.cz;
      const alongC = Math.abs(dxC * b.tx + dzC * b.tz);
      const acrossC = Math.abs(-dxC * b.tz + dzC * b.tx);
      if ((alongC <= maxAlong && acrossC <= maxAcross) || pointInPoly2D(b.cx, b.cz, pts)) {
        ignoreCollision = true;
        break;
      }
      for (let t = -maxAlong; t <= maxAlong; t += 2.0) {
        const px = b.cx + b.tx * t;
        const pz = b.cz + b.tz * t;
        if (pointInPoly2D(px, pz, pts)) {
          ignoreCollision = true;
          break;
        }
        let nearEdge = false;
        for (let pi = 0; pi < pts.length; pi++) {
          const a = pts[pi], c = pts[(pi + 1) % pts.length];
          if (pointToSegDist(px, pz, a[0], a[1], c[0], c[1]) < b.halfW * 0.75) {
            nearEdge = true;
            break;
          }
        }
        if (nearEdge) {
          ignoreCollision = true;
          break;
        }
      }
      if (ignoreCollision) break;
    }
  }
  const entry = { maxY, pts, minX, maxX, minZ, maxZ, ignoreCollision };
  const idx = parsedPolys.length;
  parsedPolys.push(entry);

  const bx0 = Math.floor((minX - 2) / POLY_BUCKET);
  const bx1 = Math.floor((maxX + 2) / POLY_BUCKET);
  const bz0 = Math.floor((minZ - 2) / POLY_BUCKET);
  const bz1 = Math.floor((maxZ + 2) / POLY_BUCKET);
  for (let ix = bx0; ix <= bx1; ix++) {
    for (let iz = bz0; iz <= bz1; iz++) {
      const k = `${ix},${iz}`;
      if (!polyHash.has(k)) polyHash.set(k, []);
      polyHash.get(k).push(idx);
    }
  }
}

function isNearRoadOrBuilding(x, z, roadMargin = 3.8, bldgMargin = 2.6) {
  const rk = `${Math.floor(x / ROAD_BUCKET)},${Math.floor(z / ROAD_BUCKET)}`;
  const rlist = roadSegHash.get(rk);
  if (rlist) {
    for (const s of rlist) {
      if (pointToSegDist(x, z, s.ax, s.az, s.bx, s.bz) < s.hw + roadMargin) return true;
    }
  }
  const pk = `${Math.floor(x / POLY_BUCKET)},${Math.floor(z / POLY_BUCKET)}`;
  const plist = polyHash.get(pk);
  if (plist) {
    for (const idx of plist) {
      const e = parsedPolys[idx];
      if (x < e.minX - bldgMargin || x > e.maxX + bldgMargin || z < e.minZ - bldgMargin || z > e.maxZ + bldgMargin) continue;
      if (pointInPoly2D(x, z, e.pts)) return true;
      for (let i = 0; i < e.pts.length; i++) {
        const a = e.pts[i], b = e.pts[(i + 1) % e.pts.length];
        if (pointToSegDist(x, z, a[0], a[1], b[0], b[1]) < bldgMargin) return true;
      }
    }
  }
  for (const c of colliders) {
    if (x >= c.minX - bldgMargin && x <= c.maxX + bldgMargin && z >= c.minZ - bldgMargin && z <= c.maxZ + bldgMargin) return true;
  }
  return false;
}

// =========================================================================
// BEWALDUNG (WILHELMSHÖHE & GRÜNFLÄCHEN ENTLANG WANGENER STRASSE)
// =========================================================================
const treeTransforms = [];
function tryAddTree(tx, tz, isConifer, scale) {
  if (tx < bounds.minX + 12 || tx > bounds.maxX - 12 || tz < bounds.minZ + 12 || tz > bounds.maxZ - 12) return false;
  if (isAltstadtGrayGround(tx, tz)) return false;
  if (isNearRoadOrBuilding(tx, tz, 3.8, 2.8)) return false;
  for (const st of stations) {
    if (Math.hypot(tx - st.x, tz - st.z) < st.radius + 3.0) return false;
  }
  for (const ws of mainStreamSegs) {
    if (pointToSegDist(tx, tz, ws.ax, ws.az, ws.bx, ws.bz) < ws.w * 0.5 + 2.8) return false;
  }
  treeTransforms.push({ x: tx, y: getTerrainHeight(tx, tz), z: tz, isConifer, scale });
  return true;
}

// 1) Dichter Allgäu-Wald auf der Wilhelmshöhe (Osthang, östlich Kirche/Bockturm)
let whCount = 0;
for (let tries = 0; tries < 2800 && whCount < 340; tries++) {
  const tx = 215 + rng() * 540;
  const tz = -520 + rng() * 720;
  if (getTerrainHeight(tx, tz) < 5.5) continue;
  if (tryAddTree(tx, tz, rng() < 0.78, 0.85 + rng() * 0.78)) whCount++;
}

// 2) Grünflächen & Parkbäume entlang der Wangener Straße / Festhalle
let wgCount = 0;
for (let tries = 0; tries < 1800 && wgCount < 150; tries++) {
  const tx = -460 + rng() * 880;
  const tz = 62 + rng() * 310;
  if (tryAddTree(tx, tz, rng() < 0.34, 0.78 + rng() * 0.62)) wgCount++;
}

// 3) Uferbäume entlang der Eschach
let riverCount = 0;
for (let i = 0; i < mainStreamSegs.length && riverCount < 85; i++) {
  const ws = mainStreamSegs[i];
  const mx = (ws.ax + ws.bx) * 0.5, mz = (ws.az + ws.bz) * 0.5;
  for (const side of [-1, 1]) {
    const off = ws.w * 0.5 + 4.5 + rng() * 7.0;
    const len = Math.hypot(ws.bx - ws.ax, ws.bz - ws.az) || 1;
    const nx = -(ws.bz - ws.az) / len, nz = (ws.bx - ws.ax) / len;
    if (tryAddTree(mx + nx * off * side, mz + nz * off * side, rng() < 0.4, 0.8 + rng() * 0.5)) riverCount++;
  }
}

const trunkMat = new THREE.MeshStandardMaterial({ color: MAP_CONFIG.colors.treeTrunk, roughness: 0.9 });
const foliageMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.88, flatShading: true });
const dummy = new THREE.Object3D();

if (treeTransforms.length > 0) {
  const tInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.44, 2.2, 6), trunkMat, treeTransforms.length);
  tInst.castShadow = true; tInst.receiveShadow = true;
  treeTransforms.forEach((t, i) => {
    dummy.position.set(t.x, t.y + 1.0 * t.scale, t.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    tInst.setMatrixAt(i, dummy.matrix);
  });
  tInst.instanceMatrix.needsUpdate = true;
  groups.trees.add(tInst);
}
const conifers = treeTransforms.filter((t) => t.isConifer);
const deciduous = treeTransforms.filter((t) => !t.isConifer);
if (conifers.length > 0) {
  const cInst = new THREE.InstancedMesh(new THREE.ConeGeometry(2.05, 5.8, 6), foliageMat, conifers.length);
  cInst.castShadow = true; cInst.receiveShadow = true;
  conifers.forEach((t, i) => {
    dummy.position.set(t.x, t.y + 4.35 * t.scale, t.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    cInst.setMatrixAt(i, dummy.matrix);
    cInst.setColorAt(i, tmpColor.set(MAP_CONFIG.colors.treeFoliageConifer[i % MAP_CONFIG.colors.treeFoliageConifer.length]));
  });
  cInst.instanceMatrix.needsUpdate = true;
  cInst.instanceColor.needsUpdate = true;
  groups.trees.add(cInst);
}
if (deciduous.length > 0) {
  const dInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.15, 0), foliageMat, deciduous.length);
  dInst.castShadow = true; dInst.receiveShadow = true;
  deciduous.forEach((t, i) => {
    dummy.position.set(t.x, t.y + 3.8 * t.scale, t.z);
    dummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
    dummy.scale.set(t.scale * 1.05, t.scale * 0.95, t.scale);
    dummy.updateMatrix();
    dInst.setMatrixAt(i, dummy.matrix);
    dInst.setColorAt(i, tmpColor.set(MAP_CONFIG.colors.treeFoliageDeciduous[i % MAP_CONFIG.colors.treeFoliageDeciduous.length]));
  });
  dInst.instanceMatrix.needsUpdate = true;
  dInst.instanceColor.needsUpdate = true;
  groups.trees.add(dInst);
}

// =========================================================================
// EXAKTE BODEN-, STRASSEN- & BRÜCKENHÖHE (getGroundInfo)
// =========================================================================
function getBridgeAt(x, z) {
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    const dx = x - b.cx, dz = z - b.cz;
    const along = dx * b.tx + dz * b.tz;
    const across = Math.abs(-dx * b.tz + dz * b.tx);
    if (across > b.halfW + 0.35) continue;
    if (Math.abs(along) <= b.halfLen) {
      return { height: b.deckY + 0.02, surface: 'Brücke' };
    }
    if (Math.abs(along) <= b.halfLen + b.rampLen) {
      const s = along >= 0 ? 1 : -1;
      const t = (Math.abs(along) - b.halfLen) / b.rampLen;
      const endX = b.cx + b.tx * s * (b.halfLen + b.rampLen);
      const endZ = b.cz + b.tz * s * (b.halfLen + b.rampLen);
      const endY = getTerrainHeight(endX, endZ) + 0.24;
      return { height: (b.deckY + 0.02) * (1 - t) + endY * t, surface: 'Brücke' };
    }
  }
  return null;
}

let editor = null;

function getGroundInfo(x, z) {
  const br = getBridgeAt(x, z);
  if (br) return { height: br.height, surface: br.surface, isRamp: false };

  const baseY = getTerrainHeight(x, z);
  const rk = `${Math.floor(x / ROAD_BUCKET)},${Math.floor(z / ROAD_BUCKET)}`;
  const rlist = roadSegHash.get(rk);
  let bestLift = 0;
  let surface = isAltstadtGrayGround(x, z) ? 'Pflaster' : 'Wiese';

  if (rlist) {
    for (let i = 0; i < rlist.length; i++) {
      const s = rlist[i];
      if (pointToSegDist(x, z, s.ax, s.az, s.bx, s.bz) <= s.hw + 0.25) {
        if (s.lift > bestLift) {
          bestLift = s.lift;
          surface = s.kind;
        }
      }
    }
  }

  let height = baseY + bestLift;
  if (bestLift === 0 && isAltstadtGrayGround(x, z)) {
    height = baseY + 0.07;
  }

  // Editor-Schanzen berücksichtigen
  if (editor && typeof editor.sampleRamp === 'function') {
    const rHit = editor.sampleRamp(x, z);
    if (rHit && rHit.height > height) {
      return { height: rHit.height, surface: 'Schanze', isRamp: true };
    }
  }
  return { height, surface, isRamp: false };
}

function getSurface(x, z) { return getGroundInfo(x, z).surface; }

// =========================================================================
// INTERAKTIVE STATIONEN & MINIGAME-OVERLAY
// =========================================================================
const stationVisuals = [];
function createLabelSprite(text, accentHex) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.beginPath();
  ctx.roundRect(12, 18, 488, 92, 24);
  ctx.fill();
  ctx.strokeStyle = '#' + accentHex.toString(16).padStart(6, '0');
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 65);
  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(9.0, 2.25, 1);
  return sp;
}

stations.forEach((st) => {
  const gy = getGroundInfo(st.x, st.z).height;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(st.radius - 0.4, st.radius, 40),
    new THREE.MeshBasicMaterial({ color: st.color, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(st.x, gy + 0.16, st.z);
  scene.add(ring);

  const fill = new THREE.Mesh(
    new THREE.CircleGeometry(st.radius - 0.4, 36),
    new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: 0.15 })
  );
  fill.rotation.x = -Math.PI / 2;
  fill.position.set(st.x, gy + 0.12, st.z);
  scene.add(fill);

  if (st.minigameUrl) {
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(st.radius * 0.15, st.radius * 0.35, 28, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
    );
    beacon.position.set(st.x, gy + 14, st.z);
    scene.add(beacon);
  }
  const label = createLabelSprite(st.shortLabel, st.color);
  label.position.set(st.x, gy + 5.6, st.z);
  scene.add(label);
  stationVisuals.push({ station: st, ring, label, baseY: gy + 5.6 });
});

const stationPrompt = document.getElementById('stationPrompt');
const stationPromptTitle = document.getElementById('stationPromptTitle');
const stationPromptDesc = document.getElementById('stationPromptDesc');
const stationLaunchBtn = document.getElementById('stationLaunchBtn');
const minigameOverlay = document.getElementById('minigame-overlay');
const minigameIframe = document.getElementById('minigame-iframe');
const minigameCloseBtn = document.getElementById('minigame-close-btn');
let activeStation = null;
let minigameOpen = false;

function openMinigame(st) {
  if (!st || !st.minigameUrl) return;
  minigameOpen = true;
  document.getElementById('minigame-overlay-badge').textContent = st.minigameBadge || 'Minigame';
  document.getElementById('minigame-overlay-title').textContent = st.title;
  minigameIframe.src = st.minigameUrl;
  minigameOverlay.classList.remove('hidden');
}
function closeMinigame() {
  if (!minigameOpen) return;
  minigameOpen = false;
  minigameOverlay.classList.add('hidden');
  minigameIframe.src = 'about:blank';
}
stationLaunchBtn.addEventListener('click', () => openMinigame(activeStation));
minigameCloseBtn.addEventListener('click', closeMinigame);

// =========================================================================
// FAHRZEUG (VW CADDY .GLB), SCHEINWERFER & EXAKTE KOLLISION
// =========================================================================
const TARGET_CADDY_LENGTH = 4.5;
const GLASS_NAME_REGEX = /(glass|glas|window|windshield|scheibe|light)/i;

const carRoot = new THREE.Group();
carRoot.name = 'MapB_CarRoot';
scene.add(carRoot);

const carBodyTilt = new THREE.Group();
carRoot.add(carBodyTilt);

// Automatische Scheinwerfer für Abend/Nacht/Nebel
const carHeadlightTarget = new THREE.Object3D();
carHeadlightTarget.position.set(0, 0.2, 22);
carRoot.add(carHeadlightTarget);
const carHeadlightSpot = new THREE.SpotLight(0xfff1c4, 0, 56, Math.PI / 5, 0.65, 1.35);
carHeadlightSpot.position.set(0, 1.05, 1.85);
carHeadlightSpot.target = carHeadlightTarget;
carRoot.add(carHeadlightSpot);

const placeholderGroup = new THREE.Group();
const pBody = new THREE.Mesh(
  new THREE.BoxGeometry(1.9, 1.0, 4.35),
  new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5, metalness: 0.2 })
);
pBody.position.y = 0.72; pBody.castShadow = true;
placeholderGroup.add(pBody);
carBodyTilt.add(placeholderGroup);

const carStatusEl = document.getElementById('carStatus');
gltfLoader.load(
  './assets/models/caddy-01.glb',
  (gltf) => {
    const model = gltf.scene;
    model.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (!m) return;
        const isGlass = GLASS_NAME_REGEX.test(m.name || '') || GLASS_NAME_REGEX.test(child.name || '') || m.opacity < 0.92;
        if (!isGlass) {
          m.transparent = false; m.depthWrite = true; m.alphaTest = 0; m.opacity = 1.0; m.needsUpdate = true;
        }
      });
    });
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    model.scale.setScalar(TARGET_CADDY_LENGTH / (Math.max(size.x, size.z) || 1));
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = scaledBox.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBox.min.y;
    carBodyTilt.remove(placeholderGroup);
    carBodyTilt.add(model);
    if (carStatusEl) carStatusEl.textContent = 'VW Caddy (caddy-01.glb)';
  },
  undefined,
  () => { if (carStatusEl) carStatusEl.textContent = 'Platzhalter (GLB-Fehler)'; }
);

const SPAWNS = {
  altstadt: { x: 148.5, z: -102, angle: Math.PI },
  marktstrasse: { x: 149.5, z: -48, angle: Math.PI },
  bahnhof: { x: -320, z: -112, angle: Math.PI * 0.5 },
  wilhelmshoehe: { x: 265, z: -45, angle: Math.PI * 0.4 }
};
let activeSpawn = SPAWNS.altstadt;

const carPhysics = {
  x: activeSpawn.x,
  y: getGroundInfo(activeSpawn.x, activeSpawn.z).height,
  z: activeSpawn.z,
  vy: 0,
  angle: activeSpawn.angle,
  speed: 0,
  radius: 1.45,
  grounded: true,
  wasOnRamp: false,
  lastSlopePitch: 0,
  pitch: 0,
  roll: 0,
  maxForward: 32.5,
  maxTurboForward: 40.0,
  maxReverse: -12.0,
  accel: 22.0,
  turboAccel: 32.0,
  brakePower: 34.0,
  friction: 8.5,
  gravity: 24.0
};

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast-box');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

// Exakte Kreis-vs-Polygon- & AABB-Gebäudekollision (kein Durchfahren von Häusern!)
function resolveBuildingCollisions() {
  const r = carPhysics.radius;
  const rSq = r * r;
  let hitAny = false;

  // 1. Exakte 2D-Grundrisse aller LoD2-Gebäude (ohne Brücken-/Durchlass-Polygone unter Brücken!)
  const onBridgeNow = getBridgeAt(carPhysics.x, carPhysics.z) !== null;
  const pk = `${Math.floor(carPhysics.x / POLY_BUCKET)},${Math.floor(carPhysics.z / POLY_BUCKET)}`;
  const plist = polyHash.get(pk);
  if (plist) {
    for (let pi = 0; pi < plist.length; pi++) {
      const e = parsedPolys[plist[pi]];
      if (e.ignoreCollision) continue;
      if (onBridgeNow && e.maxY < carPhysics.y + 6.5) continue;
      if (carPhysics.y > e.maxY - 0.35) continue;
      if (carPhysics.x < e.minX - r || carPhysics.x > e.maxX + r || carPhysics.z < e.minZ - r || carPhysics.z > e.maxZ + r) continue;

      const pts = e.pts;
      let bestDistSq = Infinity;
      let bestCx = carPhysics.x, bestCz = carPhysics.z;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const l2 = dx * dx + dz * dz;
        const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((carPhysics.x - a[0]) * dx + (carPhysics.z - a[1]) * dz) / l2));
        const cx = a[0] + dx * t, cz = a[1] + dz * t;
        const dSq = (carPhysics.x - cx) ** 2 + (carPhysics.z - cz) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq; bestCx = cx; bestCz = cz;
        }
      }

      const inside = pointInPoly2D(carPhysics.x, carPhysics.z, pts);
      if (inside || bestDistSq < rSq) {
        let nx = carPhysics.x - bestCx, nz = carPhysics.z - bestCz;
        const nl = Math.hypot(nx, nz) || 1;
        nx /= nl; nz /= nl;
        if (inside) {
          carPhysics.x = bestCx - nx * (r + 0.05);
          carPhysics.z = bestCz - nz * (r + 0.05);
        } else {
          const push = r - Math.sqrt(bestDistSq);
          carPhysics.x += nx * push;
          carPhysics.z += nz * push;
        }
        hitAny = true;
      }
    }
  }

  // 2. Hero-/Custom-Gebäude & Editor-Objekt-Collider
  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    if (typeof box.maxY === 'number' && carPhysics.y > box.maxY - 0.35) continue;
    const cx = Math.max(box.minX, Math.min(carPhysics.x, box.maxX));
    const cz = Math.max(box.minZ, Math.min(carPhysics.z, box.maxZ));
    const dx = carPhysics.x - cx, dz = carPhysics.z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < rSq) {
      const d = Math.sqrt(dSq) || 0.0001;
      const overlap = r - d;
      carPhysics.x += (dx / d) * overlap;
      carPhysics.z += (dz / d) * overlap;
      hitAny = true;
    }
  }

  if (hitAny) {
    carPhysics.speed *= -0.18;
  }
}

// =========================================================================
// MAP-A-ADAPTER FÜR EDITOR (1–4) & WETTER-SYSTEM
// =========================================================================
const customRoadDefs = [];
const roadNetworkAdapter = {
  ringCurve: new THREE.CatmullRomCurve3(ALTSTADT_RING_POLY.map(([x, z]) => new THREE.Vector3(x, 0, z)), true),
  getRoadDefs: () => customRoadDefs,
  getRoadDef: (id) => customRoadDefs.find((r) => r.id === id) || null,
  addCustomRoad: (cx, cz, width = 8.5) => {
    const def = {
      id: `custom_road_${Date.now()}`, name: 'Eigene Straße', width, closed: false, isWater: false,
      points: [[cx - 12, cz], [cx + 12, cz]]
    };
    customRoadDefs.push(def);
    return def;
  },
  addCustomStream: (cx, cz) => {
    const def = {
      id: `custom_stream_${Date.now()}`, name: 'Eigener Bach', width: 4.5, closed: false, isWater: true,
      points: [[cx - 16, cz], [cx + 16, cz]]
    };
    customRoadDefs.push(def);
    return def;
  },
  removeRoad: (id) => {
    const i = customRoadDefs.findIndex((r) => r.id === id);
    if (i >= 0) customRoadDefs.splice(i, 1);
  },
  rebuild: () => {},
  serializeRoads: () => customRoadDefs,
  loadSerializedRoads: () => {},
  sampleBachCarve: () => 0,
  setSnowWetness: () => {}
};

const terrainAdapter = {
  mesh: terrainMesh,
  getHeight: getTerrainHeight,
  getNormal: getTerrainNormal,
  applyBrush: ({ tool, worldX, worldZ, radius = 22, strength = 10, dt = 0.016, targetHeight = 0 }) => {
    const c0 = Math.max(0, Math.floor((worldX - radius - bounds.minX) / cellX));
    const c1 = Math.min(cols - 1, Math.ceil((worldX + radius - bounds.minX) / cellX));
    const r0 = Math.max(0, Math.floor((worldZ - radius - bounds.minZ) / cellZ));
    const r1 = Math.min(rows - 1, Math.ceil((worldZ + radius - bounds.minZ) / cellZ));
    const rSq = radius * radius;
    let changed = false;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const wx = bounds.minX + c * cellX;
        const wz = bounds.minZ + r * cellZ;
        const dSq = (wx - worldX) ** 2 + (wz - worldZ) ** 2;
        if (dSq > rSq) continue;
        const fall = Math.cos((Math.sqrt(dSq) / radius) * Math.PI * 0.5);
        const i = r * cols + c;
        if (tool === 'raise') liveHeights[i] += strength * fall * dt;
        else if (tool === 'lower') liveHeights[i] -= strength * fall * dt;
        else if (tool === 'flatten') liveHeights[i] = THREE.MathUtils.lerp(liveHeights[i], targetHeight, Math.min(1, fall * dt * 4));
        else if (tool === 'smooth' && r > 0 && r < rows - 1 && c > 0 && c < cols - 1) {
          const avg = (liveHeights[i - 1] + liveHeights[i + 1] + liveHeights[i - cols] + liveHeights[i + cols]) * 0.25;
          liveHeights[i] = THREE.MathUtils.lerp(liveHeights[i], avg, Math.min(1, fall * dt * 5));
        }
        changed = true;
      }
    }
    if (changed) updateTerrainVerticesAndColors();
  },
  serializeDeltas: () => [],
  loadDeltas: () => {},
  reset: () => {
    liveHeights.set(baseHeights);
    updateTerrainVerticesAndColors();
  },
  updateRiverCarve: () => {},
  setSnowAmount: (amount) => {
    terrainSnowAmount = Math.max(0, Math.min(1, amount));
    updateTerrainVerticesAndColors();
  }
};

const mapBAdapter = {
  root: mapRoot,
  config: { ...MAP_CONFIG, useGeodataMode: true },
  roadNetwork: roadNetworkAdapter,
  terrain: terrainAdapter,
  buildings: allBuildingEntries,
  buildingGroups: [groups.hero, groups.buildings],
  getTerrainHeight,
  getSurface,
  getGroundInfo,
  syncToTerrain: () => {},
  weatherTargets: {
    terrain: terrainAdapter,
    roadNetwork: roadNetworkAdapter,
    getAltstadtPavingMat: () => altstadtPavingMat,
    hillMatNear: null,
    hillMatFar: null,
    cloudMat: null,
    foliageMat,
    lakeWaterMat: matWater,
    getTerrainHeight
  }
};

// Verhindern, dass Map-A-Gebäude-Overrides aus ./data/map-objects.json die Map-B-Kubaturen überschreiben!
const origFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const res = await origFetch(input, init);
  const url = typeof input === 'string' ? input : (input && input.url) || '';
  if (url.includes('map-objects.json') && res.ok) {
    const json = await res.clone().json().catch(() => null);
    if (json && typeof json === 'object') {
      const stripped = { ...json, buildingOverrides: {}, roadOverrides: [], terrainDeltas: [] };
      return new Response(JSON.stringify(stripped), {
        status: res.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }
  return res;
};

const keys = new Set();
editor = createMapEditor({
  scene,
  camera,
  renderer,
  leutkirchMap: mapBAdapter,
  colliders,
  carPhysics,
  keys,
  showToast,
  spawnParticle: () => {},
  triggerCollisionFeedback: () => {},
  onSnapCameraToCar: () => setDriveMode(true)
});

const weatherSystem = createWeatherSystem({
  scene,
  hemiLight,
  dirLight: sun,
  config: MAP_CONFIG,
  getWeatherTargets: () => mapBAdapter.weatherTargets,
  getFollowPosition: () => carRoot.position
});

// =========================================================================
// ANTI-OKKLUSIONS-KAMERA (AUTO IMMER SICHTBAR AUCH IN ENGEN GASSEN!)
// =========================================================================
const camRaycaster = new THREE.Raycaster();
const occlusionTargets = [lod2WallMesh, lod2RoofMesh, groups.hero];
const camPivot = new THREE.Vector3();
const camDesired = new THREE.Vector3();
const camDir = new THREE.Vector3();
const camLook = new THREE.Vector3();

function updateChaseCamera(dt, isTurbo) {
  const fx = Math.sin(carPhysics.angle);
  const fz = Math.cos(carPhysics.angle);
  const camDist = isTurbo ? 12.6 : 11.2;
  const camHeight = isTurbo ? 5.1 : 4.7;

  camPivot.set(carPhysics.x, carPhysics.y + 1.65, carPhysics.z);
  camDesired.set(carPhysics.x - fx * camDist, carPhysics.y + camHeight, carPhysics.z - fz * camDist);
  const camGround = getTerrainHeight(camDesired.x, camDesired.z) + 1.9;
  if (camDesired.y < camGround) camDesired.y = camGround;

  // Raycast vom Auto zur Wunschkamera gegen ALLE Gebäude -> bei Wandkontakt heranziehen & leicht anheben!
  camDir.subVectors(camDesired, camPivot);
  const maxDist = camDir.length();
  if (maxDist > 0.5) {
    camDir.divideScalar(maxDist);
    camRaycaster.set(camPivot, camDir);
    camRaycaster.near = 0.4;
    camRaycaster.far = maxDist;
    const hits = camRaycaster.intersectObjects(occlusionTargets, true);
    if (hits.length > 0) {
      const safeDist = Math.max(2.6, hits[0].distance - 0.9);
      const liftBoost = (1 - safeDist / maxDist) * 4.8;
      camDesired.copy(camPivot).addScaledVector(camDir, safeDist);
      camDesired.y += liftBoost;
    }
  }

  camera.position.lerp(camDesired, Math.min(1, dt * 8.5));
  camLook.set(carPhysics.x + fx * 5.0, carPhysics.y + 1.35, carPhysics.z + fz * 5.0);
  camera.lookAt(camLook);
}

// =========================================================================
// KAMERA-PRESETS, MODUS & UI
// =========================================================================
const PRESETS = {
  altstadt: { pos: [140, 240, 110], target: [130, 5, -155] },
  marktstrasse: { pos: [145, 95, 55], target: [148, 4, -150] },
  bahnhof: { pos: [-490, 145, 55], target: [-310, 4, -110] },
  wilhelmshoehe: { pos: [650, 220, 180], target: [395, 48, -125] },
  gesamt: { pos: [260, 920, 980], target: [220, 10, -80] }
};

let driveMode = true;
const btnModeToggle = document.getElementById('btnModeToggle');
const modeLabel = document.getElementById('modeLabel');
const controlsHint = document.getElementById('controlsHint');
const speedHud = document.getElementById('speedHud');
const speedValueEl = document.getElementById('speedValue');
const surfaceValueEl = document.getElementById('surfaceValue');
const turboBadgeEl = document.getElementById('turboBadge');
const altValueEl = document.getElementById('altValue');
const inspector = document.getElementById('inspector');

function teleportCar(spawn, snapCamera = true) {
  activeSpawn = spawn;
  carPhysics.x = spawn.x;
  carPhysics.z = spawn.z;
  carPhysics.y = getGroundInfo(spawn.x, spawn.z).height;
  carPhysics.vy = 0;
  carPhysics.angle = spawn.angle;
  carPhysics.speed = 0;
  carPhysics.grounded = true;
  carPhysics.pitch = 0;
  carPhysics.roll = 0;
  carRoot.position.set(carPhysics.x, carPhysics.y, carPhysics.z);
  carRoot.rotation.set(0, carPhysics.angle, 0);
  carBodyTilt.rotation.set(0, 0, 0);
  if (snapCamera && driveMode) updateChaseCamera(1.0, false);
}

function setDriveMode(enabled) {
  driveMode = enabled;
  controls.enabled = !enabled && !editor.isActive;
  if (enabled) {
    if (editor.isActive) editor.toggleEditor();
    btnModeToggle.textContent = '🎥 Freie Kamera (C)';
    btnModeToggle.className = 'flex-1 px-2 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/60 font-semibold text-white transition-colors';
    modeLabel.textContent = 'Fahrmodus';
    modeLabel.className = 'px-1.5 py-0.5 rounded bg-emerald-600/30 border border-emerald-400/50 text-emerald-200 text-[10px] font-semibold uppercase tracking-wide';
    controlsHint.textContent = 'WASD/Pfeile = Fahren · Shift = Turbo · Space = Drift · C = Kamera · E = Editor · V = Wetter · R = Reset';
    speedHud.classList.remove('hidden');
    inspector.classList.add('hidden');
  } else {
    btnModeToggle.textContent = '🚗 Fahrmodus (C)';
    btnModeToggle.className = 'flex-1 px-2 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 border border-sky-400/60 font-semibold text-white transition-colors';
    modeLabel.textContent = editor.isActive ? 'Editor [1-4]' : 'Freie Kamera';
    modeLabel.className = 'px-1.5 py-0.5 rounded bg-sky-600/30 border border-sky-400/50 text-sky-200 text-[10px] font-semibold uppercase tracking-wide';
    controlsHint.textContent = 'Klick auf Straße/Platz für OSM-Details · Maus = Orbit/Zoom · WASD = Bewegen · E = Editor · C = Fahren';
    speedHud.classList.add('hidden');
    sun.shadow.camera.left = -900; sun.shadow.camera.right = 900;
    sun.shadow.camera.top = 700; sun.shadow.camera.bottom = -700;
    sun.shadow.camera.updateProjectionMatrix();
  }
}

function toggleEditor() {
  const wasActive = editor.isActive;
  editor.toggleEditor();
  const active = editor.isActive;
  if (active && !wasActive) {
    driveMode = false;
    controls.enabled = false;
    speedHud.classList.add('hidden');
    modeLabel.textContent = 'Editor [1-4]';
    modeLabel.className = 'px-1.5 py-0.5 rounded bg-amber-600/30 border border-amber-400/50 text-amber-200 text-[10px] font-semibold uppercase tracking-wide';
  } else if (!active && wasActive) {
    setDriveMode(true);
  }
}

const weatherPanel = document.getElementById('weather-panel');
function toggleWeatherPanel() {
  weatherPanel.classList.toggle('hidden');
}

document.getElementById('statsText').textContent =
  `${buildings.count} LoD2 + 24 Hero/Custom · ${roads.length} Straßen · ${bridges.length} Brücken · ${treeTransforms.length} Bäume · Berg ${terrain.maxH.toFixed(1)} m (×${terrain.hillExagFactor})`;

btnModeToggle.addEventListener('click', () => setDriveMode(!driveMode));
document.getElementById('btnResetCar').addEventListener('click', () => teleportCar(activeSpawn, true));
document.getElementById('editor-toggle-btn').addEventListener('click', toggleEditor);
document.getElementById('weather-toggle-btn').addEventListener('click', toggleWeatherPanel);
document.getElementById('weather-panel-close').addEventListener('click', () => weatherPanel.classList.add('hidden'));

document.querySelectorAll('.weather-mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.weatherMode;
    weatherSystem.setWeather(mode);
    showToast(`Wetter: ${WEATHER_MODES[mode]?.label || mode}`);
  });
});
document.querySelectorAll('.time-mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.timeMode;
    weatherSystem.setTimeOfDay(mode);
    showToast(`Tageszeit: ${TIME_MODES[mode]?.label || mode}`);
  });
});
document.querySelectorAll('[data-preset-weather]').forEach((btn) => {
  btn.addEventListener('click', () => {
    weatherSystem.setPreset(btn.dataset.presetWeather, btn.dataset.presetTime);
  });
});

function teleportToStation(id) {
  const st = stations.find((s) => s.id === id);
  if (!st) return;
  if (!driveMode) setDriveMode(true);
  teleportCar({ x: st.x, z: st.z, angle: 0 }, true);
  showToast(`📍 ${st.title}`);
}
document.getElementById('teleport-steinkuh-btn').addEventListener('click', () => teleportToStation('steinkuh_hammer'));
document.getElementById('teleport-biber-btn').addEventListener('click', () => teleportToStation('biber_stadtbach'));
document.getElementById('teleport-doener-btn').addEventListener('click', () => teleportToStation('doenerladen_soeder'));

document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.preset;
    if (key === 'gesamt') {
      setDriveMode(false);
      camera.position.set(...PRESETS.gesamt.pos);
      controls.target.set(...PRESETS.gesamt.target);
      controls.update();
      return;
    }
    if (driveMode && SPAWNS[key]) { teleportCar(SPAWNS[key], true); return; }
    const p = PRESETS[key];
    if (p) { camera.position.set(...p.pos); controls.target.set(...p.target); controls.update(); }
  });
});

const toggleMap = [
  ['chkBuildings', () => groups.buildings],
  ['chkHero', () => groups.hero],
  ['chkMain', () => groups.main],
  ['chkMinor', () => groups.minor],
  ['chkPath', () => groups.path],
  ['chkAreas', () => groups.areas],
  ['chkTrees', () => groups.trees],
  ['chkWater', () => groups.water]
];
for (const [id, getG] of toggleMap) {
  const el = document.getElementById(id);
  el.addEventListener('change', () => { getG().visible = el.checked; });
}
document.getElementById('chkWire').addEventListener('change', (e) => { terrainMat.wireframe = e.target.checked; });

// Raycast auf Straßen/Plätze in Freier Kamera
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downPos = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (driveMode || editor.isActive) return;
  if (!downPos || Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 5) return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickables.filter((o) => o.parent && o.parent.visible), false);
  if (hits.length > 0) {
    const d = hits[0].object.userData;
    inspector.innerHTML =
      `<div class="font-semibold text-white">${d.name}</div>` +
      `<div class="text-slate-300">${d.type} · <span class="font-mono text-sky-300">${d.hw}</span></div>` +
      `<div class="text-slate-200">Breite: <span class="font-mono text-amber-300">${d.widthText}</span></div>`;
    inspector.classList.remove('hidden');
  } else {
    inspector.classList.add('hidden');
  }
});

// Tastatur + Gamepad
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (minigameOpen) {
    if (k === 'escape') closeMinigame();
    return;
  }
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (editor.isActive && editor.handleEditorKeyDown && editor.handleEditorKeyDown(e)) {
    return;
  }
  if (!e.repeat) {
    if (k === 'e') toggleEditor();
    else if (k === 'v') toggleWeatherPanel();
    else if (k === 'c' && !editor.isActive) setDriveMode(!driveMode);
    else if (k === 'r' && !editor.isActive) teleportCar(activeSpawn, true);
    else if ((k === 'enter' || k === 'f') && activeStation && activeStation.minigameUrl) openMinigame(activeStation);
  }
  keys.add(k);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

function readDriveInput() {
  let throttle = (keys.has('w') || keys.has('arrowup')) ? 1 : 0;
  let brake = (keys.has('s') || keys.has('arrowdown')) ? 1 : 0;
  let steer = ((keys.has('d') || keys.has('arrowright')) ? 1 : 0) - ((keys.has('a') || keys.has('arrowleft')) ? 1 : 0);
  let handbrake = keys.has(' ');
  let turbo = keys.has('shift');
  const gps = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = Array.from(gps).find((g) => g && g.connected);
  if (gp) {
    const rawStick = gp.axes[0] || 0;
    const gpSteer = Math.abs(rawStick) > 0.14 ? rawStick : 0;
    if (Math.abs(gpSteer) > Math.abs(steer)) steer = gpSteer;
    const rt = gp.buttons[7] ? gp.buttons[7].value : 0;
    const lt = gp.buttons[6] ? gp.buttons[6].value : 0;
    if (rt > throttle) throttle = rt;
    if (lt > brake) brake = lt;
    if (gp.buttons[0] && gp.buttons[0].pressed) handbrake = true;
    if ((gp.buttons[1] && gp.buttons[1].pressed) || (gp.buttons[5] && gp.buttons[5].pressed)) turbo = true;
  }
  return { throttle, brake, steer, handbrake, turbo };
}

teleportCar(SPAWNS.altstadt, true);
setDriveMode(true);

const clock = new THREE.Clock();
let elapsed = 0;
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();

function updateCar(dt) {
  const { throttle, brake, steer, handbrake, turbo } = readDriveInput();
  const isTurbo = turbo && throttle > 0.1 && carPhysics.speed >= 0;

  if (carPhysics.grounded) {
    const curAccel = isTurbo ? carPhysics.turboAccel : carPhysics.accel;
    const curMax = isTurbo ? carPhysics.maxTurboForward : carPhysics.maxForward;
    if (throttle > 0.05) carPhysics.speed += throttle * curAccel * dt;
    if (brake > 0.05) {
      if (carPhysics.speed > 0.5) carPhysics.speed -= brake * carPhysics.brakePower * dt;
      else carPhysics.speed -= brake * (carPhysics.accel * 0.65) * dt;
    }
    if (handbrake) carPhysics.speed *= Math.max(0, 1 - dt * 3.8);
    if (throttle <= 0.05 && brake <= 0.05) {
      const drag = carPhysics.friction * dt;
      if (Math.abs(carPhysics.speed) <= drag) carPhysics.speed = 0;
      else carPhysics.speed -= Math.sign(carPhysics.speed) * drag;
    }
    carPhysics.speed = Math.max(carPhysics.maxReverse, Math.min(curMax, carPhysics.speed));
  } else {
    carPhysics.speed *= Math.max(0, 1 - dt * 0.12);
  }

  const speedFactor = Math.min(1, Math.abs(carPhysics.speed) / 6.0);
  const airControl = carPhysics.grounded ? 1.0 : 0.22;
  const driftBoost = handbrake && carPhysics.grounded ? 1.45 : 1.0;
  const reverseSign = carPhysics.speed >= -0.05 ? 1 : -1;
  carPhysics.angle -= steer * 2.35 * speedFactor * driftBoost * airControl * reverseSign * dt;

  const fx = Math.sin(carPhysics.angle);
  const fz = Math.cos(carPhysics.angle);
  const rx = -fz, rz = fx;
  carPhysics.x += fx * carPhysics.speed * dt;
  carPhysics.z += fz * carPhysics.speed * dt;

  carPhysics.x = Math.max(bounds.minX + 10, Math.min(bounds.maxX - 10, carPhysics.x));
  carPhysics.z = Math.max(bounds.minZ + 10, Math.min(bounds.maxZ - 10, carPhysics.z));

  resolveBuildingCollisions();

  const ground = getGroundInfo(carPhysics.x, carPhysics.z);
  const aheadGround = getGroundInfo(carPhysics.x + fx * 1.2, carPhysics.z + fz * 1.2);
  if (carPhysics.grounded) {
    if (carPhysics.wasOnRamp && !ground.isRamp && carPhysics.y > ground.height + 0.35) {
      carPhysics.grounded = false;
      carPhysics.vy = Math.max(2.5, carPhysics.speed * Math.sin(Math.max(0.24, carPhysics.lastSlopePitch)) * 1.15);
    } else {
      carPhysics.y = ground.height;
      carPhysics.vy = 0;
      carPhysics.wasOnRamp = ground.isRamp;
      if (ground.isRamp && aheadGround.height > ground.height) {
        carPhysics.lastSlopePitch = Math.atan2(aheadGround.height - ground.height, 1.2);
      }
    }
  }
  if (!carPhysics.grounded) {
    carPhysics.vy -= carPhysics.gravity * dt;
    carPhysics.y += carPhysics.vy * dt;
    if (carPhysics.y <= ground.height) {
      carPhysics.y = ground.height;
      carPhysics.vy = 0;
      carPhysics.grounded = true;
      carPhysics.wasOnRamp = ground.isRamp;
    }
  }

  const hF = getGroundInfo(carPhysics.x + fx * 1.85, carPhysics.z + fz * 1.85).height;
  const hB = getGroundInfo(carPhysics.x - fx * 1.85, carPhysics.z - fz * 1.85).height;
  const hL = getGroundInfo(carPhysics.x - rx * 0.95, carPhysics.z - rz * 0.95).height;
  const hR = getGroundInfo(carPhysics.x + rx * 0.95, carPhysics.z + rz * 0.95).height;
  const targetPitch = Math.atan2(hB - hF, 3.7);
  const targetRoll = Math.atan2(hR - hL, 1.9) + (handbrake ? -steer * 0.06 : -steer * 0.03 * speedFactor);
  carPhysics.pitch = THREE.MathUtils.lerp(carPhysics.pitch, Math.max(-0.55, Math.min(0.55, targetPitch)), Math.min(1, dt * 12));
  carPhysics.roll = THREE.MathUtils.lerp(carPhysics.roll, Math.max(-0.35, Math.min(0.35, targetRoll)), Math.min(1, dt * 12));

  carRoot.position.set(carPhysics.x, carPhysics.y, carPhysics.z);
  carRoot.rotation.set(0, carPhysics.angle, 0);
  carBodyTilt.rotation.set(carPhysics.pitch, 0, carPhysics.roll);

  updateChaseCamera(dt, isTurbo);

  sun.position.set(carPhysics.x + 110, carPhysics.y + 145, carPhysics.z + 85);
  sun.target.position.set(carPhysics.x, carPhysics.y, carPhysics.z);
  sun.target.updateMatrixWorld();
  if (sun.shadow.camera.right !== 160) {
    sun.shadow.camera.left = -160; sun.shadow.camera.right = 160;
    sun.shadow.camera.top = 160; sun.shadow.camera.bottom = -160;
    sun.shadow.camera.updateProjectionMatrix();
  }

  speedValueEl.textContent = String(Math.round(Math.abs(carPhysics.speed) * 3.6));
  surfaceValueEl.textContent = ground.surface;
  turboBadgeEl.classList.toggle('hidden', !isTurbo);
  altValueEl.textContent = `${carPhysics.y.toFixed(1)} m`;

  // Station Proximity Check
  let nearest = null;
  for (const sv of stationVisuals) {
    const d = Math.hypot(carPhysics.x - sv.station.x, carPhysics.z - sv.station.z);
    if (d <= sv.station.radius + 1.5) { nearest = sv.station; break; }
  }
  activeStation = nearest;
  if (nearest) {
    stationPromptTitle.textContent = nearest.title;
    stationPromptDesc.textContent = nearest.desc;
    stationLaunchBtn.classList.toggle('hidden', !nearest.minigameUrl);
    stationPrompt.classList.remove('hidden');
  } else {
    stationPrompt.classList.add('hidden');
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  elapsed += dt;

  // Schwebende Stations-Labels
  for (const sv of stationVisuals) {
    sv.label.position.y = sv.baseY + Math.sin(elapsed * 2.2 + sv.station.x * 0.1) * 0.35;
  }

  if (editor.isActive) {
    if (editor.updateEditorCamera) editor.updateEditorCamera(dt, elapsed);
  } else if (driveMode && !minigameOpen) {
    updateCar(dt);
    if (editor.updateGameplay) editor.updateGameplay(dt, elapsed);
  } else if (!minigameOpen) {
    if (keys.size > 0) {
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      right.crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();
      const spd = (keys.has('shift') ? 420 : 180) * dt;
      const move = new THREE.Vector3();
      if (keys.has('w') || keys.has('arrowup')) move.addScaledVector(fwd, spd);
      if (keys.has('s') || keys.has('arrowdown')) move.addScaledVector(fwd, -spd);
      if (keys.has('d') || keys.has('arrowright')) move.addScaledVector(right, spd);
      if (keys.has('a') || keys.has('arrowleft')) move.addScaledVector(right, -spd);
      if (move.lengthSq() > 0) { camera.position.add(move); controls.target.add(move); }
    }
    controls.update();
  }

  weatherSystem.update(dt, elapsed);
  const hl = weatherSystem.getState().headlightFactor || 0;
  carHeadlightSpot.intensity = hl * 140;

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
