import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MAP_B_DATA } from './mapBData.js';
import { MAP_CONFIG } from '../map/mapConfig.js?v=198';
import { createRoadTexture } from '../map/textures.js';
import { CUSTOM_BUILDING_OVERRIDES } from '../map/customBuildings.js?v=206';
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
scene.fog = new THREE.Fog(skyColor, 1400, 4800);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 9000);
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
  polygonOffsetFactor: -8,
  polygonOffsetUnits: -8
});
const matMinorRoad = new THREE.MeshStandardMaterial({
  map: roadTex,
  roughness: 0.88,
  metalness: 0.04,
  polygonOffset: true,
  polygonOffsetFactor: -6,
  polygonOffsetUnits: -6
});
function createCobblestoneTexture({ baseHex = '#ACA69B', mortarHex = '#767068', rows = 12, cols = 8, seed = 4401 } = {}) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cRng = createRng(seed);

  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, size, size);

  const cellH = size / rows;
  const cellW = size / cols;
  const shades = ['#B5AFA4', '#A8A297', '#BEB8AD', '#9D978D', '#B0A99C', '#A49E95', '#C3BDB2'];

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2 === 1) ? cellW * 0.5 : 0;
    for (let col = -1; col <= cols; col++) {
      const gap = 3.0;
      const sx = col * cellW + offset + gap * 0.5;
      const sy = r * cellH + gap * 0.5;
      const sw = cellW - gap;
      const sh = cellH - gap;
      const rad = 5.5;

      const fill = shades[Math.floor(cRng() * shades.length)];
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, rad);
      ctx.fill();

      // Dezente Kante oben-links (Licht) & unten-rechts (Schatten) für plastisches Pflaster
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx + 1, sy + 1, sw - 2, sh - 2, rad * 0.85);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(60, 55, 48, 0.24)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx + rad, sy + sh - 1);
      ctx.lineTo(sx + sw - rad, sy + sh - 1);
      ctx.lineTo(sx + sw - 1, sy + rad);
      ctx.stroke();

      // Feine Steinkörnung
      ctx.fillStyle = cRng() < 0.5 ? 'rgba(70,65,58,0.12)' : 'rgba(255,250,240,0.12)';
      ctx.fillRect(sx + 4 + cRng() * (sw - 12), sy + 4 + cRng() * (sh - 12), 4 + cRng() * 5, 3 + cRng() * 4);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

const cobbleTex = createCobblestoneTexture({ seed: 4401 });
const cobblePlazaTex = createCobblestoneTexture({ baseHex: '#B6B1A8', mortarHex: '#847E76', rows: 14, cols: 10, seed: 4409 });

const matCobbleStreet = new THREE.MeshStandardMaterial({
  map: cobbleTex,
  roughness: 0.90,
  metalness: 0.04,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2
});
const matCobblePlaza = new THREE.MeshStandardMaterial({
  map: cobblePlazaTex,
  roughness: 0.91,
  metalness: 0.04,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1
});

const matAsphaltPlainMain = makeMat(MAP_CONFIG.colors.roadAsphalt, -8, 0.86);
const matAsphaltPlainMinor = makeMat(MAP_CONFIG.colors.roadAsphalt, -6, 0.88);
const matPed = matCobbleStreet;
const matPath = makeMat('#9E9585', -2, 0.94);
const matPlaza = matCobblePlaza;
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

function buildRibbonMesh(pts, width, closed, yLift, mat, meta, useUv = false, tileLength = 14, maxStep = 2.4, tileWidth = 0) {
  const dense = densifyPolyline(pts, closed, maxStep);
  if (dense.length < 2) return null;
  const hw = width * 0.5;
  const uMax = tileWidth > 0 ? width / tileWidth : 1;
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
      uvs.push(0, v, uMax * 0.5, v, uMax, v);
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

function buildPolygonMesh(pts, yLift, mat, meta, uvTileMeters = 0) {
  if (pts.length < 3) return null;
  const contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  if (!tris.length) return null;
  const positions = new Float32Array(pts.length * 3);
  const uvs = uvTileMeters > 0 ? new Float32Array(pts.length * 2) : null;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    positions[i * 3] = x;
    positions[i * 3 + 1] = getTerrainHeight(x, z) + yLift;
    positions[i * 3 + 2] = z;
    if (uvs) {
      uvs[i * 2] = x / uvTileMeters;
      uvs[i * 2 + 1] = z / uvTileMeters;
    }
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
  if (uvs) geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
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
const roadLiftByTier = { main: 0.27, minor: 0.24, ped: 0.16, path: 0.14 };

function hashRoadSeg(ax, az, bx, bz, hw, lift, kind, hasCrown = false) {
  const pad = hw + 2.0;
  const x0 = Math.floor((Math.min(ax, bx) - pad) / ROAD_BUCKET);
  const x1 = Math.floor((max(ax, bx) + pad) / ROAD_BUCKET);
  const z0 = Math.floor((Math.min(az, bz) - pad) / ROAD_BUCKET);
  const z1 = Math.floor((max(az, bz) + pad) / ROAD_BUCKET);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const key = `${ix},${iz}`;
      if (!roadSegHash.has(key)) roadSegHash.set(key, []);
      roadSegHash.get(key).push({ ax, az, bx, bz, hw, lift, kind, hasCrown });
    }
  }
}
const max = Math.max;

// Große Boden-Schürze unterhalb des DGM1-Ausschnitts (kein leerer Spalt am Horizont)
const skirtGeo = new THREE.PlaneGeometry(11000, 11000);
skirtGeo.rotateX(-Math.PI / 2);
const skirtMesh = new THREE.Mesh(
  skirtGeo,
  new THREE.MeshStandardMaterial({ color: '#94BA6C', roughness: 0.96, metalness: 0.0 })
);
skirtMesh.position.set(cxWorld, -1.5, czWorld);
skirtMesh.receiveShadow = true;
mapRoot.add(skirtMesh);

// =========================================================================
// MAP-A-KREISVERKEHRE AN EXAKTEN OSM-ZENTREN (TERRAIN-KONFORM)
// =========================================================================
const ROUNDABOUT_DEFS = [
  {
    id: 'hero_kreisverkehr_bahnhof',
    name: 'Kreisverkehr Europaplatz (Bahnhofstraße / Karlstraße)',
    groupName: 'Hero_Kreisverkehr_Europaplatz',
    x: -56.1,
    z: -171.8,
    outerRadius: 15.6
  },
  {
    id: 'hero_kreisverkehr_poststrasse',
    name: 'Kreisverkehr Poststraße / Wangener Straße',
    groupName: 'Hero_Kreisverkehr_Poststrasse_Wangener',
    x: 23.6,
    z: 113.2,
    outerRadius: 17.5
  },
  {
    id: 'hero_kreisverkehr_bhf',
    name: 'Kreisverkehr Bahnhof Leutkirch',
    groupName: 'Hero_Kreisverkehr_Bahnhof_Leutkirch',
    x: -415.2,
    z: -96.8,
    outerRadius: 15.5
  }
];
const ROUNDABOUT_LIFT = 0.26;

function createRoundaboutTexture() {
  const rbCanvas = document.createElement('canvas');
  rbCanvas.width = 512;
  rbCanvas.height = 512;
  const rctx = rbCanvas.getContext('2d');
  rctx.fillStyle = MAP_CONFIG.colors.roadAsphalt;
  rctx.fillRect(0, 0, 512, 512);
  rctx.strokeStyle = MAP_CONFIG.colors.roadCurb;
  rctx.lineWidth = 14;
  rctx.beginPath();
  rctx.arc(256, 256, 246, 0, Math.PI * 2);
  rctx.stroke();
  rctx.strokeStyle = MAP_CONFIG.colors.roadLine;
  rctx.lineWidth = 5;
  rctx.setLineDash([18, 16]);
  rctx.beginPath();
  rctx.arc(256, 256, 178, 0, Math.PI * 2);
  rctx.stroke();
  rctx.setLineDash([]);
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
  const tex = new THREE.CanvasTexture(rbCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildTerrainConformingDisc(cx, cz, radius, lift, rings = 4, segs = 40) {
  const pos = [];
  const uvs = [];
  const idx = [];
  pos.push(cx, getTerrainHeight(cx, cz) + lift, cz);
  uvs.push(0.5, 0.5);
  for (let ri = 1; ri <= rings; ri++) {
    const r = (radius * ri) / rings;
    for (let si = 0; si < segs; si++) {
      const a = (si / segs) * Math.PI * 2;
      const vx = cx + Math.cos(a) * r;
      const vz = cz + Math.sin(a) * r;
      pos.push(vx, getTerrainHeight(vx, vz) + lift, vz);
      uvs.push(0.5 + (Math.cos(a) * r) / (radius * 2), 0.5 - (Math.sin(a) * r) / (radius * 2));
    }
  }
  for (let si = 0; si < segs; si++) {
    const next = (si + 1) % segs;
    idx.push(0, 1 + next, 1 + si);
  }
  for (let ri = 1; ri < rings; ri++) {
    const r0 = 1 + (ri - 1) * segs;
    const r1 = 1 + ri * segs;
    for (let si = 0; si < segs; si++) {
      const next = (si + 1) % segs;
      idx.push(r0 + si, r0 + next, r1 + si);
      idx.push(r0 + next, r1 + next, r1 + si);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const rbTex = createRoundaboutTexture();
const rbAsphaltMat = new THREE.MeshStandardMaterial({
  color: '#FFFFFF',
  map: rbTex,
  roughness: MAP_CONFIG.materials.roughness,
  metalness: MAP_CONFIG.materials.metalness,
  polygonOffset: true,
  polygonOffsetFactor: -7,
  polygonOffsetUnits: -7
});
const rbMatte = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: MAP_CONFIG.materials.roughness,
    metalness: MAP_CONFIG.materials.metalness,
    ...extra
  });
const rbSignPostMat = rbMatte('#8F969E');
const rbSignBlueMat = rbMatte('#2563EB');
const rbEdgeMat = new THREE.LineBasicMaterial({
  color: MAP_CONFIG.colors.edgeLine,
  transparent: true,
  opacity: MAP_CONFIG.colors.edgeOpacity
});

function isPointInsideAnyRoundabout(x, z, pad = 1.0) {
  for (const rb of ROUNDABOUT_DEFS) {
    if (Math.hypot(x - rb.x, z - rb.z) < rb.outerRadius + pad) return true;
  }
  return false;
}

for (const rbDef of ROUNDABOUT_DEFS) {
  const rbY = getTerrainHeight(rbDef.x, rbDef.z);
  const outerRadius = rbDef.outerRadius;
  const rbAsphalt = new THREE.Mesh(
    buildTerrainConformingDisc(rbDef.x, rbDef.z, outerRadius, ROUNDABOUT_LIFT, 4, 40),
    rbAsphaltMat
  );
  rbAsphalt.receiveShadow = true;
  groups.main.add(rbAsphalt);

  const rbGroup = new THREE.Group();
  rbGroup.name = rbDef.groupName;
  rbGroup.position.set(rbDef.x, rbY, rbDef.z);

  const islandScale = Math.min(1, outerRadius / 15.5);
  const rbApron = new THREE.Mesh(
    new THREE.CylinderGeometry(5.1 * islandScale, 6.4 * islandScale, 0.28, 24),
    rbMatte('#CFC8B8')
  );
  rbApron.position.y = 0.22;
  rbApron.receiveShadow = true;
  rbApron.castShadow = true;
  addArchitecturalEdges(rbApron, rbEdgeMat, MAP_CONFIG.colors.edgeThresholdDeg);
  rbGroup.add(rbApron);

  const rbLawn = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6 * islandScale, 5.0 * islandScale, 0.52, 20),
    rbMatte('#7FA95A')
  );
  rbLawn.position.y = 0.56;
  rbLawn.receiveShadow = true;
  rbLawn.castShadow = true;
  addArchitecturalEdges(rbLawn, rbEdgeMat, MAP_CONFIG.colors.edgeThresholdDeg);
  rbGroup.add(rbLawn);

  const rbTrunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28 * islandScale, 0.42 * islandScale, 2.4 * islandScale, 6),
    rbMatte('#8A6B52')
  );
  rbTrunk.position.y = 0.8 + 1.1 * islandScale;
  rbTrunk.castShadow = true;
  addArchitecturalEdges(rbTrunk, rbEdgeMat, MAP_CONFIG.colors.edgeThresholdDeg);
  rbGroup.add(rbTrunk);

  const rbCrown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.1 * islandScale, 0),
    rbMatte('#6DA152', { flatShading: true })
  );
  rbCrown.position.y = 0.8 + 3.4 * islandScale;
  rbCrown.scale.set(1.05, 0.92, 1.05);
  rbCrown.castShadow = true;
  addArchitecturalEdges(rbCrown, rbEdgeMat, MAP_CONFIG.colors.edgeThresholdDeg);
  rbGroup.add(rbCrown);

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
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.1, 6), rbSignPostMat);
    post.position.set(Math.cos(sa) * 4.1 * islandScale, 1.65, Math.sin(sa) * 4.1 * islandScale);
    rbGroup.add(post);

    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 12), rbSignBlueMat);
    disc.rotation.x = Math.PI / 2;
    disc.rotation.z = -sa + Math.PI / 2;
    disc.position.set(Math.cos(sa) * 4.1 * islandScale, 2.55, Math.sin(sa) * 4.1 * islandScale);
    rbGroup.add(disc);
  }

  groups.hero.add(rbGroup);
  rbGroup.updateMatrixWorld(true);
  const rbBox = new THREE.Box3().setFromObject(rbGroup);
  const rbColSize = 7.2 * islandScale;
  addBoxCollider(rbDef.x, rbDef.z, rbColSize, rbColSize, rbDef.id, rbBox.max.y);
}

for (const a of areas) {
  const isPlaza = a.kind === 'plaza';
  const mat = isPlaza ? matPlaza : matParking;
  const lift = isPlaza ? 0.13 : 0.11;
  const mesh = buildPolygonMesh(a.pts, lift, mat, {
    type: isPlaza ? 'Platz (Kopfsteinpflaster)' : 'Parkplatz',
    name: a.name || '(ohne Namen)',
    hw: a.hw,
    widthText: 'Fläche (OSM-Polygon)'
  }, isPlaza ? 5.5 : 0);
  if (mesh) {
    groups.areas.add(mesh);
    pickables.push(mesh);
  }
}

for (const wp of watersPoly) {
  const mesh = buildPolygonMesh(wp.pts, 0.16, matWater, {
    type: 'Wasserfläche', name: wp.name || 'Gewässer', hw: 'natural=water', widthText: 'Fläche'
  });
  if (mesh) groups.water.add(mesh);
}

const mainStreamSegs = [];
for (const wl of watersLine) {
  const mesh = buildRibbonMesh(wl.pts, wl.w, false, 0.18, matWater, {
    type: 'Fließgewässer', name: wl.name || 'Bach', hw: 'waterway', widthText: `${wl.w.toFixed(1)} m`
  }, false, 14, 3.0);
  if (mesh) groups.water.add(mesh);
  if (wl.w >= 2.8) {
    for (let i = 0; i < wl.pts.length - 1; i++) {
      mainStreamSegs.push({ ax: wl.pts[i][0], az: wl.pts[i][1], bx: wl.pts[i + 1][0], bz: wl.pts[i + 1][1], w: wl.w });
    }
  }
}

const wSrcLabel = { osm_width: 'OSM width-Tag', osm_lanes: 'OSM lanes-Tag', default: 'Standardwert (Typ)' };
const roadSegsForBridges = [];

const DRIVING_ROAD_TYPES = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'primary_link', 'secondary_link', 'tertiary_link']);
const ALTSTADT_DRIVING_ROAD_IDS = new Set([
  'osm_r_24613175',   // Postplatz (ab Schuhhaus Werdich)
  'osm_r_37848060',   // Marktstraße (Werdich -> Evangelische Kirchgasse)
  'osm_r_1357730113', // Marktstraße (Mitte)
  'osm_r_26384821',   // Marktstraße (bis Rathaus / Ecke Kornhausstraße)
  'osm_r_26387611',   // Kornhausstraße (Rathaus hinunter zum Kornhaus)
  'osm_r_1262205891', // Bachstraße-Verbindung am Kornhaus
  'osm_r_41574104',   // Bachstraße am Kino vorbei Richtung Memminger Straße
  'osm_r_26384823',   // Kornhausstraße geradeaus Richtung Ev. Kirche
  'osm_r_776027297',  // Kornhausstraße an der Ev. Kirche
  'osm_r_1527596130', // Lindenstraße Anschluss Ev. Kirche -> Untere Grabenstraße
  'osm_r_24613554'    // Lindenstraße Anschluss Ev. Kirche -> Untere Grabenstraße
]);
const drivingSegs = [];

for (const rd of roads) {
  const isPed = rd.hw === 'pedestrian';
  const inAltstadt = rd.pts.some(([px, pz]) => isAltstadtGrayGround(px, pz));
  const isDrivingRoad = DRIVING_ROAD_TYPES.has(rd.hw) || ALTSTADT_DRIVING_ROAD_IDS.has(rd.id);
  const isAltstadtNonDrivingStreet = inAltstadt && !isDrivingRoad;
  const useCobble = isPed || isAltstadtNonDrivingStreet;
  const useRoadTex = !useCobble && (rd.tier === 'main' || (rd.tier === 'minor' && rd.hw !== 'service') || ALTSTADT_DRIVING_ROAD_IDS.has(rd.id));
  if (isDrivingRoad) {
    const sc = rd.closed ? rd.pts.length : rd.pts.length - 1;
    for (let i = 0; i < sc; i++) {
      const a = rd.pts[i], b = rd.pts[(i + 1) % rd.pts.length];
      drivingSegs.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1] });
    }
  }

  let mat = matMinorRoad;
  let lift = roadLiftByTier.minor;
  let surfaceKind = rd.tier === 'path' ? 'Weg' : 'Asphalt';
  if (useCobble) {
    mat = matCobbleStreet;
    lift = rd.tier === 'path' ? roadLiftByTier.path : roadLiftByTier.ped;
    surfaceKind = 'Kopfsteinpflaster';
  } else if (rd.tier === 'main') {
    mat = matMainRoad;
    lift = roadLiftByTier.main;
  } else if (rd.tier === 'path') {
    mat = matPath;
    lift = roadLiftByTier.path;
  } else if (rd.hw === 'service') {
    mat = matAsphaltPlainMinor;
    lift = 0.22;
  }

  // Keine doppelten OSM-Bänder innerhalb der 3 Map-A-Kreisverkehre (verhindert Z-Fighting)
  const skipRbRibbon = rd.rb && rd.pts.every(([px, pz]) => isPointInsideAnyRoundabout(px, pz, 2.5));
  const maxStep = rd.tier === 'path' ? 3.2 : 2.4;

  if (!skipRbRibbon) {
    const mesh = buildRibbonMesh(rd.pts, rd.w, rd.closed, lift, mat, {
      type: useCobble ? 'Altstadt-Pflaster (Kopfstein)' : rd.tier === 'main' ? 'Hauptstraße' : rd.tier === 'minor' ? 'Nebenstraße' : 'Weg/Pfad',
      name: rd.name || '(ohne Namen)',
      hw: rd.hw,
      widthText: `${rd.w.toFixed(1)} m (${wSrcLabel[rd.wSrc] || rd.wSrc})`
    }, useUvFor(useRoadTex || useCobble), useCobble ? 5.0 : 14, maxStep, useCobble ? 5.0 : 0);
    if (mesh) {
      groups[rd.tier].add(mesh);
      pickables.push(mesh);
    }
  }

  // Verdichtete Segmente hashen, damit getGroundInfo() exakt der gerenderten Straßenfläche folgt
  const densePts = densifyPolyline(rd.pts, rd.closed, maxStep);
  const segCount = rd.closed ? densePts.length : densePts.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = densePts[i];
    const b = densePts[(i + 1) % densePts.length];
    hashRoadSeg(a[0], a[1], b[0], b[1], rd.w * 0.5, lift, surfaceKind, true);
  }
  const origSegCount = rd.closed ? rd.pts.length : rd.pts.length - 1;
  for (let i = 0; i < origSegCount; i++) {
    const a = rd.pts[i];
    const b = rd.pts[(i + 1) % rd.pts.length];
    if (rd.tier === 'main' || (rd.tier === 'minor' && rd.hw !== 'pedestrian')) {
      roadSegsForBridges.push({ id: rd.id, ax: a[0], az: a[1], bx: b[0], bz: b[1], halfW: rd.w * 0.5, lift });
    }
  }
}
function useUvFor(b) { return b; }

// Terrain-konforme Kreuzungsscheiben (nie wieder schwarze Asphalt-Punkte auf Kopfsteinpflaster!)
function touchesDrivingRoad(x, z, tol = 2.0) {
  for (let i = 0; i < drivingSegs.length; i++) {
    const s = drivingSegs[i];
    if (pointToSegDist(x, z, s.ax, s.az, s.bx, s.bz) <= tol) return true;
  }
  return false;
}
for (const j of junctions) {
  if (isPointInsideAnyRoundabout(j.x, j.z, 2.0)) continue;
  const isCobbleJunction = j.tier !== 'main' && isAltstadtGrayGround(j.x, j.z) && !touchesDrivingRoad(j.x, j.z, j.r + 1.0);
  if (isCobbleJunction) continue;
  const mat = j.tier === 'main' ? matAsphaltPlainMain : matAsphaltPlainMinor;
  const lift = j.tier === 'main' ? roadLiftByTier.main + 0.008 : roadLiftByTier.minor + 0.008;
  const m = new THREE.Mesh(buildTerrainConformingDisc(j.x, j.z, j.r, lift, 2, 16), mat);
  m.receiveShadow = true;
  groups[j.tier].add(m);
}

// Automatische Beton-Asphalt-Brücken an allen Eschach-Querungen (exakt Map A Stil!)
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
    c.lift = Math.max(c.lift, h.lift);
    c.count += 1;
  }
}
for (const cl of bridgeClusters) {
  const W = cl.halfW * 2;
  const baseSpanLen = Math.min(24, Math.max(cl.waterW + 8.0, (cl.waterW + 4.0) / Math.max(0.45, cl.sinAng)));
  let halfLenPos = baseSpanLen * 0.5;
  let halfLenNeg = baseSpanLen * 0.5;
  let rampLenPos = 6.0;
  let rampLenNeg = 6.0;

  // Bei angrenzendem Kreisverkehr Brückenende & Rampe asymmetrisch kürzen (wie Map A!)
  for (const rb of ROUNDABOUT_DEFS) {
    const dx = rb.x - cl.x;
    const dz = rb.z - cl.z;
    const along = dx * cl.tx + dz * cl.tz;
    const across = Math.abs(-dx * cl.tz + dz * cl.tx);
    if (across > rb.outerRadius + cl.halfW + 4) continue;
    const maxReach = Math.max(3.5, Math.abs(along) - rb.outerRadius - 1.2);
    if (along > 0 && halfLenPos + rampLenPos > maxReach) {
      if (halfLenPos > maxReach - 2.5) halfLenPos = Math.max(3.0, maxReach - 2.5);
      rampLenPos = Math.max(1.5, Math.min(rampLenPos, maxReach - halfLenPos));
    } else if (along < 0 && halfLenNeg + rampLenNeg > maxReach) {
      if (halfLenNeg > maxReach - 2.5) halfLenNeg = Math.max(3.0, maxReach - 2.5);
      rampLenNeg = Math.max(1.5, Math.min(rampLenNeg, maxReach - halfLenNeg));
    }
  }

  const spanLen = halfLenPos + halfLenNeg;
  const halfLen = spanLen * 0.5;
  const centerShift = (halfLenPos - halfLenNeg) * 0.5;
  const deckCenterX = cl.x + cl.tx * centerShift;
  const deckCenterZ = cl.z + cl.tz * centerShift;

  const h1 = getTerrainHeight(deckCenterX - cl.tx * (halfLen + 3), deckCenterZ - cl.tz * (halfLen + 3));
  const h2 = getTerrainHeight(deckCenterX + cl.tx * (halfLen + 3), deckCenterZ + cl.tz * (halfLen + 3));
  const hc = getTerrainHeight(deckCenterX, deckCenterZ);
  const deckY = Math.max(Math.max(h1, h2) + cl.lift + 0.16, hc + 1.65);

  bridges.push({
    cx: deckCenterX,
    cz: deckCenterZ,
    tx: cl.tx,
    tz: cl.tz,
    halfLen,
    halfW: cl.halfW,
    deckY,
    lift: cl.lift,
    rampLenPos,
    rampLenNeg
  });

  const bg = new THREE.Group();
  bg.position.set(deckCenterX, 0, deckCenterZ);
  bg.rotation.y = Math.atan2(cl.tx, cl.tz);

  // 1. Fahrbahndecke mit Asphalt-Textur
  const deckGeo = new THREE.PlaneGeometry(W, spanLen);
  const uv = deckGeo.attributes.uv;
  const tileV = spanLen / 15.0;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * tileV);
  uv.needsUpdate = true;
  deckGeo.rotateX(-Math.PI / 2);
  const deckMesh = new THREE.Mesh(deckGeo, bridgeDeckMat);
  deckMesh.position.y = deckY + 0.02;
  deckMesh.receiveShadow = true;
  bg.add(deckMesh);

  // 2. Massiver hellgrauer Beton-Überbau & markante Seitenträger (Map A)
  const slabThickness = 0.68;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.9, slabThickness, spanLen), bridgeConcreteMat);
  slab.position.y = deckY - slabThickness * 0.5;
  slab.castShadow = true;
  slab.receiveShadow = true;
  bg.add(slab);

  const girderX = W * 0.5 + 0.34;
  [-girderX, girderX].forEach((gx) => {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.78, spanLen + 0.2), bridgeGirderMat);
    girder.position.set(gx, deckY - 0.36, 0);
    girder.castShadow = true;
    girder.receiveShadow = true;
    bg.add(girder);
  });

  // 3. Zwei tiefe Beton-Widerlager an den Brückenenden
  [-(halfLen - 0.8), halfLen - 0.8].forEach((az) => {
    const abutment = new THREE.Mesh(new THREE.BoxGeometry(W + 1.1, 3.4, 1.5), bridgeAbutmentMat);
    abutment.position.set(0, deckY - slabThickness - 1.45, az);
    abutment.castShadow = true;
    abutment.receiveShadow = true;
    bg.add(abutment);
  });

  // 4. Beton-Bordsteine & zweistufige dunkelgraue Metall-Geländer
  const railX = W * 0.5 + 0.34;
  [-railX, railX].forEach((rx) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, spanLen), bridgeCurbMat);
    curb.position.set(rx, deckY + 0.16, 0);
    curb.castShadow = true;
    curb.receiveShadow = true;
    bg.add(curb);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, spanLen), bridgeRailMat);
    topBar.position.set(rx, deckY + 1.05, 0);
    topBar.castShadow = true;
    bg.add(topBar);

    const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, spanLen), bridgeRailMat);
    midBar.position.set(rx, deckY + 0.64, 0);
    bg.add(midBar);

    const postStep = 2.6;
    const postCount = Math.max(2, Math.round(spanLen / postStep) + 1);
    for (let pi = 0; pi < postCount; pi++) {
      const pz = -halfLen + 0.25 + ((spanLen - 0.5) * pi) / Math.max(1, postCount - 1);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.98, 0.15), bridgeRailMat);
      post.position.set(rx, deckY + 0.60, pz);
      post.castShadow = true;
      bg.add(post);
    }
  });

  // 5. Texturierte Asphalt-Auffahrtsrampen-Keile an beiden Enden (exakt Map A)
  [-1, 1].forEach((dir) => {
    const rLen = dir > 0 ? rampLenPos : rampLenNeg;
    const outerX = deckCenterX + cl.tx * dir * (halfLen + rLen);
    const outerZ = deckCenterZ + cl.tz * dir * (halfLen + rLen);
    const endY = getTerrainHeight(outerX, outerZ) + cl.lift;
    const rGeo = new THREE.BufferGeometry();
    const hw = cl.halfW;
    const zInner = dir * halfLen;
    const zOuter = dir * (halfLen + rLen);
    const yInner = deckY + 0.02;
    const verts = dir > 0
      ? new Float32Array([
          -hw, yInner, zInner,  hw, yInner, zInner,  hw, endY, zOuter,
          -hw, yInner, zInner,  hw, endY, zOuter,    -hw, endY, zOuter
        ])
      : new Float32Array([
          -hw, endY, zOuter,    hw, endY, zOuter,    hw, yInner, zInner,
          -hw, endY, zOuter,    hw, yInner, zInner,  -hw, yInner, zInner
        ]);
    const rUvs = new Float32Array([
      0, 0,  1, 0,  1, rLen / 15.0,
      0, 0,  1, rLen / 15.0,  0, rLen / 15.0
    ]);
    rGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    rGeo.setAttribute('uv', new THREE.BufferAttribute(rUvs, 2));
    rGeo.computeVertexNormals();
    const rMesh = new THREE.Mesh(rGeo, bridgeDeckMat);
    rMesh.receiveShadow = true;
    bg.add(rMesh);
  });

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
  { id: 'house_72', name: 'Werdich Eckhaus – WEHR DICH! (Marktstraße 1)', x: 124.5, z: 15.2, rotYDeg: 358, scale: [1.14, 1.0, 1.18], skipFit: true, colW: 10.6, colD: 14.2, build: CUSTOM_BUILDING_OVERRIDES.house_72.build },
  { id: 'house_81', name: 'Historisches Eck-Erkerhaus (Untere Grabenstraße 39)', x: 82.4, z: -323.9, rotYDeg: 17, colW: 19.0, colD: 10.5, build: CUSTOM_BUILDING_OVERRIDES.house_81.build },
  { id: 'hero_grundschule_oberer_graben', name: 'Grundschule Oberer Graben', x: 273.3, z: -172.6, rotYDeg: 287, scale: [1.15, 1.15, 1.15], colW: 16.0, colD: 26.0, build: CUSTOM_BUILDING_OVERRIDES.lod2_010.build },
  { id: 'lod2_011', name: 'Amtsgericht Leutkirch', x: -127.7, z: -78.3, rotYDeg: 30, colW: 26.0, colD: 14.8, build: CUSTOM_BUILDING_OVERRIDES.lod2_011.build },
  { id: 'hero_polizeirevier_bahnhofstrasse', name: 'Polizeirevier Leutkirch', x: -174.77, z: -126.00, rotYDeg: 120.5, scale: [1.0, 1.15, 1.0], skipFit: true, colW: 21.0, colD: 14.0, maxColliderHeight: 16.0, build: CUSTOM_BUILDING_OVERRIDES.polizeirevier.build },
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
  { id: 'hero_pulverturm', name: 'Pulverturm', x: 263.5, z: -23.1, rotYDeg: 0, colW: 7.0, colD: 7.0, build: CUSTOM_BUILDING_OVERRIDES.hero_pulverturm.build },
  { id: 'lod2_b_1691', name: 'Isnyer Straße 3 (Allgäuer Einhaus)', x: 388.4, z: 155.1, rotYDeg: 0, scale: [1.0, 1.0, 1.0], skipFit: true, colW: 10.1, colD: 16.4, build: CUSTOM_BUILDING_OVERRIDES.lod2_b_1691.build },
  { id: 'lod2_b_1776', name: 'Hoherbergweg 1 (Modernes Holzdach-Wohnhaus)', x: 315.8, z: 72.7, rotYDeg: 0, scale: [1.0, 1.0, 1.0], skipFit: true, colW: 11.1, colD: 11.8, build: CUSTOM_BUILDING_OVERRIDES.lod2_b_1776.build },
  { id: 'lod2_b_1958', name: 'Kornhausstraße 2 (Steinig Eckhaus)', x: 130.4, z: -207.0, rotYDeg: 0, scale: [1.0, 1.0, 1.0], skipFit: true, colW: 21.1, colD: 23.8, build: CUSTOM_BUILDING_OVERRIDES.lod2_b_1958.build },
  { id: 'lod2_b_1950', name: 'Kornhausstraße 6 (Goldene Krone)', x: 102.4, z: -206.5, rotYDeg: 0, scale: [1.0, 1.0, 1.0], skipFit: true, colW: 22.6, colD: 31.4, build: CUSTOM_BUILDING_OVERRIDES.lod2_b_1950.build },
  { id: 'lod2_b_1883', name: 'Bachstraße 10 (Kino Centraltheater)', x: 91.7, z: -242.3, rotYDeg: 0, scale: [1.0, 1.0, 1.0], skipFit: true, colW: 17.4, colD: 16.2, build: CUSTOM_BUILDING_OVERRIDES.lod2_b_1883.build }
];

customPlacements.forEach((cp) => {
  const fit = cp.skipFit
    ? { x: cp.x, z: cp.z, scale: cp.scale || [1, 1, 1] }
    : getFitTransform(cp.id, cp.x, cp.z, cp.colW, cp.colD, cp.scale || [1, 1, 1]);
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

// =========================================================================
// RÖNTGEN & LAZY-DETACH FÜR ALLE 3.034 LoD2-GEBÄUDE IM EDITOR (MODUS 1)
// =========================================================================
const detachedLod2Group = new THREE.Group();
detachedLod2Group.name = 'Detached_LoD2_Buildings';
mapRoot.add(detachedLod2Group);

// LoD2-Batch-Mesh in allBuildingEntries registrieren -> Röntgen [V] wirkt auf ALLE Gebäude!
allBuildingEntries.push({
  id: '__lod2_batch__',
  buildingId: '__lod2_batch__',
  name: 'LoD2-Gebäude (alle)',
  kind: 'lod2_batch',
  object: groups.buildings
});

function buildTriOwnerMap(mesh) {
  const pos = mesh.geometry.attributes.position.array;
  const triCount = pos.length / 9;
  const owner = new Int32Array(triCount).fill(-1);
  const byBldg = new Map();
  for (let t = 0; t < triCount; t++) {
    const o = t * 9;
    const cx = (pos[o] + pos[o + 3] + pos[o + 6]) / 3;
    const cz = (pos[o + 2] + pos[o + 5] + pos[o + 8]) / 3;
    const pk = `${Math.floor(cx / POLY_BUCKET)},${Math.floor(cz / POLY_BUCKET)}`;
    const plist = polyHash.get(pk);
    if (!plist) continue;
    let found = -1;
    // 1. Exakter Punkt-in-Polygon-Treffer
    for (let i = 0; i < plist.length; i++) {
      const bIdx = plist[i];
      const e = parsedPolys[bIdx];
      if (cx < e.minX - 0.8 || cx > e.maxX + 0.8 || cz < e.minZ - 0.8 || cz > e.maxZ + 0.8) continue;
      if (pointInPoly2D(cx, cz, e.pts)) { found = bIdx; break; }
    }
    // 2. Nächstes Gebäude (Dachüberstand / Außenwand)
    if (found < 0) {
      let bestD = 1.6;
      for (let i = 0; i < plist.length; i++) {
        const bIdx = plist[i];
        const e = parsedPolys[bIdx];
        if (cx < e.minX - 1.6 || cx > e.maxX + 1.6 || cz < e.minZ - 1.6 || cz > e.maxZ + 1.6) continue;
        for (let pi = 0; pi < e.pts.length; pi++) {
          const a = e.pts[pi], b = e.pts[(pi + 1) % e.pts.length];
          const d = pointToSegDist(cx, cz, a[0], a[1], b[0], b[1]);
          if (d < bestD) { bestD = d; found = bIdx; }
        }
      }
    }
    if (found >= 0) {
      owner[t] = found;
      if (!byBldg.has(found)) byBldg.set(found, []);
      byBldg.get(found).push(t);
    }
  }
  return { owner, byBldg };
}

const wallOwnerInfo = buildTriOwnerMap(lod2WallMesh);
const roofOwnerInfo = buildTriOwnerMap(lod2RoofMesh);
const detachedLod2Map = new Map();
const lod2StubGroups = new Array(parsedPolys.length);
const lod2EntriesByIdx = new Array(parsedPolys.length);

const CUSTOM_REPLACED_LOD2 = new Set([1691, 1776, 1958, 1950, 1883]);
// Leichtgewichtige Stub-Gruppen für ALLE LoD2-Gebäude vorab registrieren,
// damit createMapEditor() deren Original-Transforms für Undo (⌘Z) / Redo / Reset erfasst!
for (let bIdx = 0; bIdx < parsedPolys.length; bIdx++) {
  if (CUSTOM_REPLACED_LOD2.has(bIdx)) continue;
  const e = parsedPolys[bIdx];
  const cx = (e.minX + e.maxX) * 0.5;
  const cz = (e.minZ + e.maxZ) * 0.5;
  const baseY = getTerrainHeight(cx, cz);
  const bId = `lod2_b_${bIdx}`;
  const stubGrp = new THREE.Group();
  stubGrp.position.set(cx, baseY, cz);
  const meta = tagBuildingMetadata(stubGrp, {
    id: bId,
    name: `LoD2 Gebäude #${bIdx + 1}`,
    kind: 'lod2',
    x: cx,
    z: cz,
    rotationY: 0
  });
  detachedLod2Group.add(stubGrp);
  const entry = { ...meta, object: stubGrp, collider: null };
  allBuildingEntries.push(entry);
  lod2StubGroups[bIdx] = stubGrp;
  lod2EntriesByIdx[bIdx] = entry;
}

function detachLod2Building(bIdx) {
  if (bIdx < 0 || bIdx >= parsedPolys.length) return null;
  if (detachedLod2Map.has(bIdx)) return detachedLod2Map.get(bIdx);
  const e = parsedPolys[bIdx];
  const wTris = wallOwnerInfo.byBldg.get(bIdx) || [];
  const rTris = roofOwnerInfo.byBldg.get(bIdx) || [];
  if (wTris.length === 0 && rTris.length === 0) return null;

  const grp = lod2StubGroups[bIdx];
  const cx = grp.position.x;
  const cz = grp.position.z;
  const baseY = grp.position.y;

  const isXrayNow = Boolean(lod2WallMesh.userData.__origXrayMat);

  function extractTris(srcMesh, tris, baseMat) {
    if (!tris.length) return null;
    const srcAttr = srcMesh.geometry.attributes.position;
    const srcArr = srcAttr.array;
    const outArr = new Float32Array(tris.length * 9);
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      const so = t * 9;
      const dO = i * 9;
      for (let v = 0; v < 3; v++) {
        outArr[dO + v * 3]     = srcArr[so + v * 3]     - cx;
        outArr[dO + v * 3 + 1] = srcArr[so + v * 3 + 1] - baseY;
        outArr[dO + v * 3 + 2] = srcArr[so + v * 3 + 2] - cz;
        // Originaldreieck im Batch nullen, damit nichts doppelt gerendert wird
        srcArr[so + v * 3] = 0;
        srcArr[so + v * 3 + 1] = -999;
        srcArr[so + v * 3 + 2] = 0;
      }
    }
    srcAttr.needsUpdate = true;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(outArr, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, isXrayNow ? srcMesh.material : baseMat);
    if (isXrayNow) mesh.userData.__origXrayMat = baseMat;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const edgeGeo = new THREE.EdgesGeometry(geo, 28);
    const edgeMat = new THREE.LineBasicMaterial({ color: '#3A3532', transparent: true, opacity: 0.16 });
    mesh.add(new THREE.LineSegments(edgeGeo, edgeMat));
    return mesh;
  }

  const wm = extractTris(lod2WallMesh, wTris, wallMat);
  const rm = extractTris(lod2RoofMesh, rTris, roofMat);
  if (wm) grp.add(wm);
  if (rm) grp.add(rm);
  if (grp.children.length === 0) return null;

  // Kind-Meshes mit den Gebäude-Metadaten taggen (für findBuildingHit)
  grp.traverse((child) => {
    if (child !== grp) Object.assign(child.userData, grp.userData);
  });
  e.ignoreCollision = true;
  const col = addBoxCollider(cx, cz, Math.max(2, e.maxX - e.minX - 0.2), Math.max(2, e.maxZ - e.minZ - 0.2), grp.userData.buildingId, e.maxY);
  lod2EntriesByIdx[bIdx].collider = col;
  grp.userData.__detachedLod2 = true;
  detachedLod2Map.set(bIdx, grp);
  return grp;
}

function makeLod2Raycast(mesh, ownerArr) {
  const protoRaycast = THREE.Mesh.prototype.raycast;
  return function lod2Raycast(rc, intersects) {
    if (!editor || !editor.isActive) {
      return protoRaycast.call(mesh, rc, intersects);
    }
    const startIdx = intersects.length;
    protoRaycast.call(mesh, rc, intersects);
    for (let i = startIdx; i < intersects.length; i++) {
      const hit = intersects[i];
      if (typeof hit.faceIndex !== 'number') continue;
      const bIdx = ownerArr[hit.faceIndex];
      if (bIdx < 0) continue;
      const grp = detachLod2Building(bIdx);
      if (grp && grp.children[0]) {
        hit.object = grp.children[0];
      }
    }
  };
}
lod2WallMesh.raycast = makeLod2Raycast(lod2WallMesh, wallOwnerInfo.owner);
lod2RoofMesh.raycast = makeLod2Raycast(lod2RoofMesh, roofOwnerInfo.owner);

// Generische LoD2-Dreiecke für individuell rekonstruierte Map-2-Gebäude nullen (Ersatz liegt in customPlacements)
CUSTOM_REPLACED_LOD2.forEach((bIdx) => {
  const hideTris = (srcMesh, tris) => {
    if (!tris || !tris.length) return;
    const attr = srcMesh.geometry.attributes.position;
    const arr = attr.array;
    for (let i = 0; i < tris.length; i++) {
      const so = tris[i] * 9;
      for (let v = 0; v < 3; v++) {
        arr[so + v * 3] = 0;
        arr[so + v * 3 + 1] = -999;
        arr[so + v * 3 + 2] = 0;
      }
    }
    attr.needsUpdate = true;
  };
  hideTris(lod2WallMesh, wallOwnerInfo.byBldg.get(bIdx));
  hideTris(lod2RoofMesh, roofOwnerInfo.byBldg.get(bIdx));
  if (parsedPolys[bIdx]) parsedPolys[bIdx].ignoreCollision = true;
});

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
// BEGRENZUNGSMAUER (75 cm HOCH) RUND UM DIE MAP-GRENZEN
// =========================================================================
const WALL_MARGIN = 1.5;
const wMinX = bounds.minX + WALL_MARGIN;
const wMaxX = bounds.maxX - WALL_MARGIN;
const wMinZ = bounds.minZ + WALL_MARGIN;
const wMaxZ = bounds.maxZ - WALL_MARGIN;

function buildMapBoundaryWall() {
  const wallGroup = new THREE.Group();
  wallGroup.name = 'MapBoundaryWall';
  const wallMat = new THREE.MeshStandardMaterial({ color: '#C8C2B6', roughness: 0.90, metalness: 0.04 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#DBD5C9', roughness: 0.86, metalness: 0.04 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#BEB7AA', roughness: 0.90, metalness: 0.04 });

  const wallH = 0.75;      // exakt 75 cm über Gelände
  const wallDepth = 0.45;  // Verankerung im Boden (keine Spalten an Hängen)
  const wallThick = 0.55;
  const step = 4.0;

  const sides = [
    [wMinX, wMinZ, wMaxX, wMinZ], // Nord
    [wMaxX, wMinZ, wMaxX, wMaxZ], // Ost
    [wMaxX, wMaxZ, wMinX, wMaxZ], // Süd
    [wMinX, wMaxZ, wMinX, wMinZ]  // West
  ];

  const wallPositions = [];
  const wallIndices = [];
  const capPositions = [];
  const capIndices = [];
  const pillarMatrices = [];
  const tmpMat4 = new THREE.Matrix4();

  for (const [x1, z1, x2, z2] of sides) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const segs = Math.max(1, Math.ceil(len / step));
    const tx = dx / len;
    const tz = dz / len;
    const nx = -tz;
    const nz = tx;
    const hw = wallThick * 0.5;
    const chw = hw + 0.06;

    const baseWallV = wallPositions.length / 3;
    const baseCapV = capPositions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const px = x1 + dx * f;
      const pz = z1 + dz * f;
      const gy = getTerrainHeight(px, pz);
      const yBot = gy - wallDepth;
      const yTop = gy + wallH;
      const yCapTop = yTop + 0.08;

      // 4 Vertices pro Querschnitt (innen unten, außen unten, außen oben, innen oben)
      wallPositions.push(
        px - nx * hw, yBot, pz - nz * hw,
        px + nx * hw, yBot, pz + nz * hw,
        px + nx * hw, yTop, pz + nz * hw,
        px - nx * hw, yTop, pz - nz * hw
      );
      capPositions.push(
        px - nx * chw, yTop,    pz - nz * chw,
        px + nx * chw, yTop,    pz + nz * chw,
        px + nx * chw, yCapTop, pz + nz * chw,
        px - nx * chw, yCapTop, pz - nz * chw
      );

      // Kleiner Steinpfeiler alle 40 m (und an den Ecken)
      const distAlong = f * len;
      if (i === 0 || Math.abs(distAlong - Math.round(distAlong / 40) * 40) < step * 0.5) {
        tmpMat4.makeTranslation(px, gy + (0.90 - wallDepth) * 0.5, pz);
        pillarMatrices.push(tmpMat4.clone());
      }
    }

    for (let i = 0; i < segs; i++) {
      const a = baseWallV + i * 4;
      const b = baseWallV + (i + 1) * 4;
      // Außen, oben, innen
      wallIndices.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
      wallIndices.push(a + 2, b + 2, b + 3, a + 2, b + 3, a + 3);
      wallIndices.push(a + 3, b + 3, b + 0, a + 3, b + 0, a + 0);

      const ca = baseCapV + i * 4;
      const cb = baseCapV + (i + 1) * 4;
      capIndices.push(ca + 1, cb + 1, cb + 2, ca + 1, cb + 2, ca + 2);
      capIndices.push(ca + 2, cb + 2, cb + 3, ca + 2, cb + 3, ca + 3);
      capIndices.push(ca + 3, cb + 3, cb + 0, ca + 3, cb + 0, ca + 0);
    }
  }

  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
  wGeo.setIndex(wallIndices);
  wGeo.computeVertexNormals();
  const wMesh = new THREE.Mesh(wGeo, wallMat);
  wMesh.castShadow = true;
  wMesh.receiveShadow = true;
  wallGroup.add(wMesh);

  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute('position', new THREE.Float32BufferAttribute(capPositions, 3));
  cGeo.setIndex(capIndices);
  cGeo.computeVertexNormals();
  const cMesh = new THREE.Mesh(cGeo, capMat);
  cMesh.castShadow = true;
  cMesh.receiveShadow = true;
  wallGroup.add(cMesh);

  if (pillarMatrices.length > 0) {
    const pGeo = new THREE.BoxGeometry(0.75, 0.90 + wallDepth, 0.75);
    const pInst = new THREE.InstancedMesh(pGeo, pillarMat, pillarMatrices.length);
    pInst.castShadow = true;
    pInst.receiveShadow = true;
    pillarMatrices.forEach((m, idx) => pInst.setMatrixAt(idx, m));
    pInst.instanceMatrix.needsUpdate = true;
    wallGroup.add(pInst);
  }

  mapRoot.add(wallGroup);
}
buildMapBoundaryWall();

// =========================================================================
// UMLAND: ALLGÄU-HÜGEL (>= 300 m HINTER MAUER), ALPEN & LOW-POLY-WOLKEN
// =========================================================================
const hillMatNear = new THREE.MeshStandardMaterial({
  color: MAP_CONFIG.colors.groundHillNear,
  roughness: MAP_CONFIG.materials.roughness,
  metalness: MAP_CONFIG.materials.metalness,
  flatShading: true
});
const hillMatFar = new THREE.MeshStandardMaterial({
  color: MAP_CONFIG.colors.groundHillFar,
  roughness: MAP_CONFIG.materials.roughness,
  metalness: MAP_CONFIG.materials.metalness,
  flatShading: true
});

function distToMapBounds(px, pz) {
  const dx = Math.max(bounds.minX - px, 0, px - bounds.maxX);
  const dz = Math.max(bounds.minZ - pz, 0, pz - bounds.maxZ);
  return Math.hypot(dx, dz);
}

function rayToMapBorder(angle) {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const hx = bounds.sizeX * 0.5;
  const hz = bounds.sizeZ * 0.5;
  const tx = Math.abs(ca) > 1e-6 ? hx / Math.abs(ca) : Infinity;
  const tz = Math.abs(sa) > 1e-6 ? hz / Math.abs(sa) : Infinity;
  return Math.min(tx, tz);
}

const horizonGroup = new THREE.Group();
horizonGroup.name = 'AllgaeuHorizonHills';
for (let i = 0; i < 40; i++) {
  const a = (i / 40) * Math.PI * 2 + rng() * 0.09;
  const radius = 190 + rng() * 170;
  const sx = 1.6;
  const sz = 1.4;
  const effRadius = radius * sx;
  const height = 58 + rng() * 88;
  const clearance = 320 + rng() * 340; // garantiert >= 320 m Freiraum bis zum Hügelfuß!
  let dist = rayToMapBorder(a) + effRadius + clearance;
  let px = cxWorld + Math.cos(a) * dist;
  let pz = czWorld + Math.sin(a) * dist;
  while (distToMapBounds(px, pz) - effRadius < 300) {
    dist += 60;
    px = cxWorld + Math.cos(a) * dist;
    pz = czWorld + Math.sin(a) * dist;
  }
  const hillGeo = new THREE.ConeGeometry(radius, height, 7);
  const hill = new THREE.Mesh(hillGeo, i % 2 === 0 ? hillMatNear : hillMatFar);
  hill.position.set(px, height * 0.34, pz);
  hill.scale.set(sx, 0.78, sz);
  hill.rotation.y = rng() * Math.PI;
  horizonGroup.add(hill);
}
mapRoot.add(horizonGroup);

// Zweiter äußerer Ring: entfernte Alpen-Bergkette (>= 950 m hinter der Mauer)
const alpsGroup = new THREE.Group();
alpsGroup.name = 'AllgaeuAlpsPanorama';
const alpsMatA = new THREE.MeshStandardMaterial({ color: '#88A2BA', roughness: 0.94, metalness: 0.02, flatShading: true });
const alpsMatB = new THREE.MeshStandardMaterial({ color: '#7792AC', roughness: 0.95, metalness: 0.02, flatShading: true });
const snowCapMat = new THREE.MeshStandardMaterial({ color: '#EEF4FA', roughness: 0.92, metalness: 0.02, flatShading: true });
for (let i = 0; i < 36; i++) {
  const a = (i / 36) * Math.PI * 2 + rng() * 0.07;
  const isSouthAlps = Math.sin(a) > 0;
  const radius = 290 + rng() * 230;
  const sx = 1.4;
  const sz = 1.25;
  const effRadius = radius * sx;
  const height = isSouthAlps ? (280 + rng() * 260) : (160 + rng() * 120);
  const clearance = 950 + rng() * 700;
  let dist = rayToMapBorder(a) + effRadius + clearance;
  let px = cxWorld + Math.cos(a) * dist;
  let pz = czWorld + Math.sin(a) * dist;
  const peak = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 6), i % 2 === 0 ? alpsMatA : alpsMatB);
  peak.position.set(px, height * 0.44 - 8, pz);
  peak.scale.set(sx, 1.0, sz);
  peak.rotation.y = rng() * Math.PI;
  alpsGroup.add(peak);

  if (isSouthAlps && height > 300) {
    const capH = height * 0.34;
    const capR = radius * 0.34;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(capR, capH, 6), snowCapMat);
    cap.position.set(px, peak.position.y + height * 0.5 - capH * 0.49, pz);
    cap.scale.set(sx, 1.0, sz);
    cap.rotation.y = peak.rotation.y;
    alpsGroup.add(cap);
  }
}
mapRoot.add(alpsGroup);

// Schwebende Low-Poly-Wolken
const cloudItems = [];
const cloudMat = new THREE.MeshStandardMaterial({
  color: '#FFFFFF',
  roughness: 0.96,
  metalness: 0.0,
  flatShading: true
});
const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
const cloudSpanX = 2400;
const cloudSpanZ = 1800;
for (let i = 0; i < 28; i++) {
  const cg = new THREE.Group();
  const puffs = 3 + Math.floor(rng() * 3);
  for (let p = 0; p < puffs; p++) {
    const m = new THREE.Mesh(cloudGeo, cloudMat);
    m.scale.set(14 + rng() * 12, 5.5 + rng() * 4.5, 10 + rng() * 8);
    m.position.set((p - (puffs - 1) / 2) * 12.5, (rng() - 0.5) * 2.8, (rng() - 0.5) * 6.0);
    cg.add(m);
  }
  cg.position.set(
    cxWorld + (rng() - 0.5) * cloudSpanX,
    205 + rng() * 70,
    czWorld + (rng() - 0.5) * cloudSpanZ
  );
  mapRoot.add(cg);
  cloudItems.push({ group: cg, speed: 2.0 + rng() * 2.8 });
}

// =========================================================================
// EXAKTE BODEN-, STRASSEN-, KREISVERKEHR- & BRÜCKENHÖHE (getGroundInfo)
// =========================================================================
function getRoundaboutAt(x, z) {
  for (let i = 0; i < ROUNDABOUT_DEFS.length; i++) {
    const rb = ROUNDABOUT_DEFS[i];
    if (Math.hypot(x - rb.x, z - rb.z) <= rb.outerRadius + 0.35) {
      return { height: getTerrainHeight(x, z) + ROUNDABOUT_LIFT, surface: 'Kreisverkehr' };
    }
  }
  return null;
}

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
    const rLen = along >= 0 ? b.rampLenPos : b.rampLenNeg;
    if (Math.abs(along) <= b.halfLen + rLen) {
      const s = along >= 0 ? 1 : -1;
      const t = (Math.abs(along) - b.halfLen) / rLen;
      const endX = b.cx + b.tx * s * (b.halfLen + rLen);
      const endZ = b.cz + b.tz * s * (b.halfLen + rLen);
      const endY = getTerrainHeight(endX, endZ) + b.lift;
      return { height: (b.deckY + 0.02) * (1 - t) + endY * t, surface: 'Brücke' };
    }
  }
  return null;
}

let editor = null;
const customRoadSegs = [];

function getGroundInfo(x, z) {
  const br = getBridgeAt(x, z);
  if (br) return { height: br.height, surface: br.surface, isRamp: false };

  const rb = getRoundaboutAt(x, z);
  if (rb) return { height: rb.height, surface: rb.surface, isRamp: false };

  const baseY = getTerrainHeight(x, z);
  const rk = `${Math.floor(x / ROAD_BUCKET)},${Math.floor(z / ROAD_BUCKET)}`;
  const rlist = roadSegHash.get(rk);
  let bestLift = 0;
  let surface = isAltstadtGrayGround(x, z) ? 'Pflaster' : 'Wiese';

  if (rlist) {
    for (let i = 0; i < rlist.length; i++) {
      const s = rlist[i];
      const d = pointToSegDist(x, z, s.ax, s.az, s.bx, s.bz);
      if (d <= s.hw + 0.25) {
        const crown = s.hasCrown ? 0.015 * Math.max(0, 1 - d / Math.max(0.5, s.hw)) : 0;
        const lift = s.lift + crown;
        if (lift > bestLift) {
          bestLift = lift;
          surface = s.kind;
        }
      }
    }
  }

  // Eigene Straßen aus Editor-Modus 3 berücksichtigen
  for (let i = 0; i < customRoadSegs.length; i++) {
    const s = customRoadSegs[i];
    const d = pointToSegDist(x, z, s.ax, s.az, s.bx, s.bz);
    if (d <= s.hw + 0.25 && s.lift > bestLift) {
      bestLift = s.lift;
      surface = s.kind;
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
// FAHRZEUGE (VW CADDY, FIAT-KITT, BUGGY), DRAG&DROP GLB & TURBO-FLAMMEN
// =========================================================================
const TARGET_CADDY_LENGTH = 4.5;
const GLASS_NAME_REGEX = /(glass|glas|window|windshield|scheibe|light)/i;

const VEHICLES = [
  {
    id: 'caddy',
    name: 'VW Caddy (Rot)',
    subtitle: '3D-Modell (caddy-01.glb)',
    color: 0xdc2626,
    accent: 0x991b1b,
    dimensions: { w: 1.9, h: 1.6, l: 4.35, cabinL: 2.85, cabinH: 0.92 },
    glbUrl: './assets/models/caddy-01.glb',
    glbFileName: 'caddy-01.glb'
  },
  {
    id: 'kitt',
    name: 'Fiat-KITT Hybrid',
    subtitle: '3D-Modell (fiat-1MB.glb)',
    color: 0x111827,
    accent: 0xef4444,
    dimensions: { w: 1.85, h: 1.32, l: 4.3, cabinL: 2.1, cabinH: 0.65 },
    glbUrl: './assets/models/fiat-1MB.glb',
    glbFileName: 'fiat-1MB.glb',
    kittScanner: true
  },
  {
    id: 'gast',
    name: 'Gast-Wichtel Buggy',
    subtitle: 'Offroad-Winter-Buggy',
    color: 0x0284c7,
    accent: 0x38bdf8,
    dimensions: { w: 1.82, h: 1.45, l: 3.85, cabinL: 1.7, cabinH: 0.78 },
    buggyStyle: true
  }
];

let selectedVehicleId = 'caddy';
let loginOpen = true;
let customGlbActive = false;
let customGlbName = '';
const presetGlbCache = new Map();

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

let exhaustFlameGroup = null;
let brakeLightMat = null;
let wheelMeshes = [];
let frontWheelPivots = [];
let kittLedMeshes = [];

// Leichtgewichtiges 3D-Partikelsystem für Turbo-Funken & Editor
const particles = [];
const particleGeo = new THREE.SphereGeometry(0.18, 6, 6);
function spawnParticle(x, y, z, vx, vy, vz, color = 0xfb923c, size = 0.25, life = 0.6) {
  if (particles.length > 90) {
    const old = particles.shift();
    scene.remove(old.mesh);
    old.mesh.material.dispose();
  }
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
  const mesh = new THREE.Mesh(particleGeo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(size / 0.18);
  scene.add(mesh);
  particles.push({ mesh, vx, vy, vz, life, maxLife: life });
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mesh.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    const f = p.life / p.maxLife;
    p.mesh.material.opacity = f * 0.9;
    p.mesh.scale.multiplyScalar(1 - dt * 0.7);
  }
}

function attachExhaustFlame(zPos, yPos) {
  const grp = new THREE.Group();
  const outerGeo = new THREE.ConeGeometry(0.24, 1.15, 8);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 });
  grp.add(new THREE.Mesh(outerGeo, outerMat));

  const innerGeo = new THREE.ConeGeometry(0.13, 0.72, 8);
  innerGeo.rotateX(-Math.PI / 2);
  const innerMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95 });
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  innerMesh.position.z = 0.14;
  grp.add(innerMesh);

  grp.position.set(0, yPos, zPos);
  grp.visible = false;
  carBodyTilt.add(grp);
  exhaustFlameGroup = grp;
}

const carStatusEl = document.getElementById('carStatus');
const hudVehicleNameEl = document.getElementById('hudVehicleName');
const glbLoadingOverlay = document.getElementById('glb-loading-overlay');
const glbLoadingTitle = document.getElementById('glb-loading-title');
const glbLoadingSub = document.getElementById('glb-loading-sub');
const loginGlbStatus = document.getElementById('login-glb-status');

function setGlbLoading(visible, title = 'Lade 3D-Fahrzeug…', sub = 'Bitte kurz warten') {
  if (!glbLoadingOverlay) return;
  glbLoadingOverlay.classList.toggle('hidden', !visible);
  if (glbLoadingTitle) glbLoadingTitle.textContent = title;
  if (glbLoadingSub) glbLoadingSub.textContent = sub;
}

function clearCarBodyTilt() {
  while (carBodyTilt.children.length > 0) {
    carBodyTilt.remove(carBodyTilt.children[0]);
  }
  exhaustFlameGroup = null;
  brakeLightMat = null;
  wheelMeshes = [];
  frontWheelPivots = [];
  kittLedMeshes = [];
}

function buildProceduralVehicle(vehicleConfig) {
  clearCarBodyTilt();
  const { w, h, l, cabinL, cabinH } = vehicleConfig.dimensions;
  const bodyMat = new THREE.MeshStandardMaterial({ color: vehicleConfig.color, roughness: 0.35, metalness: 0.25 });
  const lowerH = h * 0.52;
  const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, l), bodyMat);
  bodyMesh.position.y = 0.48 + lowerH / 2;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  carBodyTilt.add(bodyMesh);

  const cabinMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.88, cabinH, cabinL),
    vehicleConfig.buggyStyle
      ? new THREE.MeshStandardMaterial({ color: vehicleConfig.accent, roughness: 0.45 })
      : bodyMat
  );
  cabinMesh.position.set(0, 0.48 + lowerH + cabinH / 2 - 0.04, -0.25);
  cabinMesh.castShadow = true;
  carBodyTilt.add(cabinMesh);

  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.7 });
  const fw = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, cabinH * 0.7, 0.08), glassMat);
  fw.position.set(0, 0.48 + lowerH + cabinH * 0.48, -0.25 + cabinL / 2 + 0.01);
  carBodyTilt.add(fw);
  const rw = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, cabinH * 0.66, 0.08), glassMat);
  rw.position.set(0, 0.48 + lowerH + cabinH * 0.48, -0.25 - cabinL / 2 - 0.01);
  carBodyTilt.add(rw);

  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.95 });
  [-w * 0.34, w * 0.34].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.08), headMat);
    hl.position.set(hx, 0.48 + lowerH * 0.55, l / 2 + 0.02);
    carBodyTilt.add(hl);
  });

  brakeLightMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 0.25 });
  [-w * 0.35, w * 0.35].forEach((bx) => {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.08), brakeLightMat);
    bl.position.set(bx, 0.48 + lowerH * 0.58, -l / 2 - 0.02);
    carBodyTilt.add(bl);
  });

  if (vehicleConfig.kittScanner) {
    for (let i = 0; i < 7; i++) {
      const lm = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xff0000, emissiveIntensity: 0.1 });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.09), lm);
      led.position.set((i - 3) * 0.17, 0.48 + lowerH * 0.55, l / 2 + 0.03);
      carBodyTilt.add(led);
      kittLedMeshes.push(led);
    }
  }

  const wheelRadius = vehicleConfig.buggyStyle ? 0.48 : 0.42;
  const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.32, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.7 });
  const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.55, wheelRadius * 0.55, 0.34, 10);
  rimGeo.rotateZ(Math.PI / 2);

  [
    { x: -w * 0.48, z: l * 0.32, front: true },
    { x: w * 0.48, z: l * 0.32, front: true },
    { x: -w * 0.48, z: -l * 0.32, front: false },
    { x: w * 0.48, z: -l * 0.32, front: false }
  ].forEach((wp) => {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, wheelRadius, wp.z);
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.castShadow = true;
    wheel.add(new THREE.Mesh(rimGeo, rimMat));
    pivot.add(wheel);
    carBodyTilt.add(pivot);
    wheelMeshes.push(wheel);
    if (wp.front) frontWheelPivots.push(pivot);
  });

  attachExhaustFlame(-l / 2 - 0.65, 0.52);
  if (carStatusEl) carStatusEl.textContent = vehicleConfig.name;
  if (hudVehicleNameEl) hudVehicleNameEl.textContent = vehicleConfig.name;
}

function mountGlbVehicle(rootModel, displayName, fileName) {
  clearCarBodyTilt();
  carBodyTilt.add(rootModel);
  attachExhaustFlame(-TARGET_CADDY_LENGTH / 2 - 0.55, 0.48);
  if (carStatusEl) carStatusEl.textContent = `${displayName} (${fileName})`;
  if (hudVehicleNameEl) hudVehicleNameEl.textContent = displayName;
}

function normalizeCarGlb(gltfScene) {
  gltfScene.traverse((child) => {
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
  gltfScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltfScene);
  const size = box.getSize(new THREE.Vector3());
  gltfScene.scale.setScalar(TARGET_CADDY_LENGTH / (Math.max(size.x, size.z) || 1));
  gltfScene.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(gltfScene);
  const center = scaledBox.getCenter(new THREE.Vector3());
  gltfScene.position.x -= center.x;
  gltfScene.position.z -= center.z;
  gltfScene.position.y -= scaledBox.min.y;
  const normalized = new THREE.Group();
  normalized.add(gltfScene);
  return normalized;
}

function selectVehicle(vehicleId) {
  const v = VEHICLES.find((x) => x.id === vehicleId) || VEHICLES[0];
  selectedVehicleId = v.id;
  customGlbActive = false;
  renderVehicleCards();
  if (!v.glbUrl) {
    buildProceduralVehicle(v);
    showToast(`🚗 ${v.name} ausgewählt`);
    return;
  }
  if (presetGlbCache.has(v.glbUrl)) {
    mountGlbVehicle(presetGlbCache.get(v.glbUrl), v.name, v.glbFileName);
    showToast(`🚗 ${v.name} ausgewählt`);
    return;
  }
  buildProceduralVehicle(v);
  setGlbLoading(true, `Lade ${v.name}…`, `3D-Modell (${v.glbFileName}) wird geladen`);
  gltfLoader.load(
    v.glbUrl,
    (gltf) => {
      const normalized = normalizeCarGlb(gltf.scene);
      presetGlbCache.set(v.glbUrl, normalized);
      if (selectedVehicleId === v.id && !customGlbActive) {
        mountGlbVehicle(normalized, v.name, v.glbFileName);
      }
      setGlbLoading(false);
    },
    undefined,
    () => {
      setGlbLoading(false);
      if (carStatusEl) carStatusEl.textContent = `${v.name} (Dummy)`;
      showToast(`⚠️ Konnte ${v.glbFileName} nicht laden (Dummy aktiv).`);
    }
  );
}

function loadCustomCarFile(file) {
  if (!file) return;
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
    showToast('⚠️ Bitte eine .glb oder .gltf Datei wählen.');
    return;
  }
  const url = URL.createObjectURL(file);
  setGlbLoading(true, `Lade ${file.name}…`, `${(file.size / (1024 * 1024)).toFixed(1)} MB werden verarbeitet`);
  gltfLoader.load(
    url,
    (gltf) => {
      const normalized = normalizeCarGlb(gltf.scene);
      customGlbActive = true;
      customGlbName = file.name.replace(/\.(glb|gltf)$/i, '');
      mountGlbVehicle(normalized, customGlbName, file.name);
      if (loginGlbStatus) loginGlbStatus.textContent = `Aktiv: ${file.name}`;
      setGlbLoading(false);
      URL.revokeObjectURL(url);
      showToast(`✅ "${customGlbName}" geladen!`);
    },
    undefined,
    () => {
      setGlbLoading(false);
      URL.revokeObjectURL(url);
      showToast('❌ Fehler beim Laden der GLB-Datei.');
    }
  );
}

function renderVehicleCards() {
  const grid = document.getElementById('vehicle-grid');
  if (!grid) return;
  grid.innerHTML = '';
  VEHICLES.forEach((v) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSel = !customGlbActive && selectedVehicleId === v.id;
    btn.className = `vehicle-card text-left p-3 rounded-xl border cursor-pointer ${
      isSel ? 'selected' : 'border-slate-700 bg-slate-900/70 hover:bg-slate-800/80'
    }`;
    const hex = '#' + v.color.toString(16).padStart(6, '0');
    btn.innerHTML = `
      <div class="flex items-center gap-2 mb-1">
        <span class="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0" style="background:${hex}"></span>
        <span class="text-xs font-extrabold text-white truncate">${v.name}</span>
      </div>
      <div class="text-[11px] text-slate-400 truncate">${v.subtitle}</div>
    `;
    btn.addEventListener('click', () => selectVehicle(v.id));
    grid.appendChild(btn);
  });
}

// Starte mit VW Caddy (wird sofort im Hintergrund geladen)
selectVehicle('caddy');

const SPAWNS = {
  werdich: { x: 139.8, z: 28.0, angle: Math.atan2(-2.0, -14.0) },
  altstadt: { x: 148.5, z: -102, angle: Math.PI },
  marktstrasse: { x: 149.5, z: -48, angle: Math.PI },
  bahnhof: { x: -320, z: -112, angle: Math.PI * 0.5 },
  wilhelmshoehe: { x: 265, z: -45, angle: Math.PI * 0.4 }
};
let activeSpawn = SPAWNS.werdich;

const carPhysics = {
  x: activeSpawn.x,
  y: getGroundInfo(activeSpawn.x, activeSpawn.z).height,
  z: activeSpawn.z,
  vy: 0,
  angle: activeSpawn.angle,
  speed: 0,
  radius: 0.92,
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

// Exakte Kreis-vs-Polygon- & AABB-Gebäudekollision mit weichem Wand-Gleiten!
function resolveBuildingCollisions() {
  const r = carPhysics.radius;
  const rSq = r * r;
  let hitAny = false;
  let sumNx = 0, sumNz = 0;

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
          carPhysics.x = bestCx - nx * (r + 0.02);
          carPhysics.z = bestCz - nz * (r + 0.02);
          sumNx -= nx; sumNz -= nz;
        } else {
          const push = r - Math.sqrt(bestDistSq);
          carPhysics.x += nx * push;
          carPhysics.z += nz * push;
          sumNx += nx; sumNz += nz;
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
      const nx = dx / d, nz = dz / d;
      const overlap = r - d;
      carPhysics.x += nx * overlap;
      carPhysics.z += nz * overlap;
      sumNx += nx; sumNz += nz;
      hitAny = true;
    }
  }

  if (hitAny) {
    // Weiches Entlanggleiten statt abruptem Zurückprallen / Festklemmen
    const nl = Math.hypot(sumNx, sumNz) || 1;
    const nx = sumNx / nl, nz = sumNz / nl;
    const fx = Math.sin(carPhysics.angle), fz = Math.cos(carPhysics.angle);
    const vn = (fx * nx + fz * nz) * carPhysics.speed;
    if (vn < 0) {
      const headOn = Math.abs(fx * nx + fz * nz);
      if (headOn > 0.85) {
        carPhysics.speed *= -0.10;
      } else {
        carPhysics.speed *= Math.max(0.55, 1.0 - headOn * 0.45);
      }
    }
  }
}

// =========================================================================
// MAP-A-ADAPTER FÜR EDITOR (1–4) & WETTER-SYSTEM
// =========================================================================
const customRoadDefs = [];
const customRoadsGroup = new THREE.Group();
customRoadsGroup.name = 'Custom_Editor_Roads';
mapRoot.add(customRoadsGroup);
let customRoadSeq = 1;
let customStreamSeq = 1;

function getCustomRoadCurve(def) {
  if (!def || !Array.isArray(def.points) || def.points.length < 2) return null;
  const pts3 = def.points.map(([x, z]) => new THREE.Vector3(x, getTerrainHeight(x, z) + (def.isWater ? 0.18 : 0.28), z));
  return new THREE.CatmullRomCurve3(pts3, Boolean(def.closed));
}

function rebuildCustomRoads() {
  while (customRoadsGroup.children.length > 0) {
    const ch = customRoadsGroup.children[0];
    if (ch.geometry) ch.geometry.dispose();
    customRoadsGroup.remove(ch);
  }
  customRoadSegs.length = 0;

  for (const def of customRoadDefs) {
    if (!def || !Array.isArray(def.points) || def.points.length < 2) continue;
    const curve = getCustomRoadCurve(def);
    if (!curve) continue;
    const segs = Math.max(24, def.points.length * 16);
    const sampled = curve.getPoints(segs).map((p) => [p.x, p.z]);
    const w = def.width || (def.isWater ? 4.8 : 9.0);
    const lift = def.isWater ? 0.18 : 0.28;
    const mat = def.isWater ? matWater : matMainRoad;
    const mesh = buildRibbonMesh(
      sampled, w, Boolean(def.closed), lift, mat,
      { type: def.isWater ? 'Eigener Bach' : 'Eigene Straße', name: def.name, hw: 'custom', widthText: `${w.toFixed(1)} m` },
      !def.isWater, 14, 2.5
    );
    if (mesh) {
      customRoadsGroup.add(mesh);
      if (!def.isWater) pickables.push(mesh);
    }
    if (!def.isWater) {
      const sc = def.closed ? sampled.length : sampled.length - 1;
      for (let i = 0; i < sc; i++) {
        const a = sampled[i], b = sampled[(i + 1) % sampled.length];
        customRoadSegs.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], hw: w * 0.5, lift, kind: 'Asphalt' });
      }
    }
  }
}

const roadNetworkAdapter = {
  ringCurve: new THREE.CatmullRomCurve3(ALTSTADT_RING_POLY.map(([x, z]) => new THREE.Vector3(x, 0, z)), true),
  getRoadDefs: () => customRoadDefs,
  getRoadDef: (id) => customRoadDefs.find((r) => r.id === id) || null,
  getCurveById: (id) => getCustomRoadCurve(customRoadDefs.find((r) => r.id === id)),
  addCustomRoadFromPoints: (points, options = {}) => {
    if (!Array.isArray(points) || points.length < 2) return null;
    const pts = points
      .filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
      .map(([x, z]) => [Number(x.toFixed(2)), Number(z.toFixed(2))]);
    if (pts.length < 2) return null;
    const num = customRoadSeq++;
    const def = {
      id: `custom_road_${Date.now()}_${num}`,
      name: (typeof options.name === 'string' && options.name.trim()) ? options.name.trim() : `Eigene Straße #${num}`,
      width: Number.isFinite(Number(options.width)) ? Math.max(3, Math.min(18, Number(options.width))) : 9.5,
      closed: Boolean(options.closed) && pts.length >= 3,
      isWater: false,
      points: pts
    };
    customRoadDefs.push(def);
    rebuildCustomRoads();
    return def;
  },
  appendRoadPoint: (roadId, x, z) => {
    const def = customRoadDefs.find((r) => r.id === roadId);
    if (!def || def.closed || !Number.isFinite(x) || !Number.isFinite(z)) return -1;
    def.points.push([Number(x.toFixed(2)), Number(z.toFixed(2))]);
    rebuildCustomRoads();
    return def.points.length - 1;
  },
  insertRoadPoint: (roadId, x, z) => {
    const def = customRoadDefs.find((r) => r.id === roadId);
    if (!def || def.points.length < 2) return -1;
    let bestIdx = def.points.length;
    let bestDist = Infinity;
    const sc = def.closed ? def.points.length : def.points.length - 1;
    for (let i = 0; i < sc; i++) {
      const a = def.points[i], b = def.points[(i + 1) % def.points.length];
      const d = pointToSegDist(x, z, a[0], a[1], b[0], b[1]);
      if (d < bestDist) { bestDist = d; bestIdx = i + 1; }
    }
    def.points.splice(bestIdx, 0, [Number(x.toFixed(2)), Number(z.toFixed(2))]);
    rebuildCustomRoads();
    return bestIdx;
  },
  removeRoadPoint: (roadId, pointIndex) => {
    const def = customRoadDefs.find((r) => r.id === roadId);
    if (!def || def.points.length <= 2) return false;
    def.points.splice(pointIndex, 1);
    rebuildCustomRoads();
    return true;
  },
  addCustomRoad: (cx, cz, width = 9.5) =>
    roadNetworkAdapter.addCustomRoadFromPoints([[cx - 20, cz], [cx, cz], [cx + 20, cz]], { width }),
  addCustomStream: (cx, cz) => {
    const num = customStreamSeq++;
    const def = {
      id: `custom_stream_${Date.now()}_${num}`,
      name: `Eigener Bach #${num}`,
      width: 4.8,
      closed: false,
      isWater: true,
      points: [[Number((cx - 24).toFixed(1)), Number(cz.toFixed(1))], [Number((cx + 24).toFixed(1)), Number(cz.toFixed(1))]]
    };
    customRoadDefs.push(def);
    rebuildCustomRoads();
    return def;
  },
  removeRoad: (id) => {
    const i = customRoadDefs.findIndex((r) => r.id === id);
    if (i >= 0) { customRoadDefs.splice(i, 1); rebuildCustomRoads(); }
  },
  removeCustomRoad: (id) => roadNetworkAdapter.removeRoad(id),
  resetRoadsToDefault: () => {
    customRoadDefs.length = 0;
    rebuildCustomRoads();
  },
  rebuild: rebuildCustomRoads,
  serializeRoads: () => customRoadDefs,
  loadSerializedRoads: (arr) => {
    customRoadDefs.length = 0;
    if (Array.isArray(arr)) {
      for (const r of arr) {
        if (r && r.id && Array.isArray(r.points) && r.points.length >= 2) customRoadDefs.push(r);
      }
    }
    rebuildCustomRoads();
  },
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
  resetTerrain: () => {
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
  buildingGroups: [groups.hero, detachedLod2Group, groups.buildings],
  getTerrainHeight,
  getSurface,
  getGroundInfo,
  syncToTerrain: () => roadNetworkAdapter.rebuild(),
  weatherTargets: {
    terrain: terrainAdapter,
    roadNetwork: roadNetworkAdapter,
    getAltstadtPavingMat: () => altstadtPavingMat,
    hillMatNear,
    hillMatFar,
    cloudMat,
    foliageMat,
    lakeWaterMat: matWater,
    getTerrainHeight
  }
};

// Map 2 lädt seine eigenen Editor-Objekte exklusiv aus ./src/map_b/map2-objects.json (Map A bleibt 100 % unberührt!)
const origFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : (input && input.url) || '';
  if (url.includes('map-objects.json') && !url.includes('map2-objects.json')) {
    const res = await origFetch('./src/map_b/map2-objects.json', init);
    if (res.ok) {
      const json = await res.clone().json().catch(() => null);
      if (json && typeof json === 'object') {
        if (json.buildingOverrides && typeof json.buildingOverrides === 'object') {
          Object.keys(json.buildingOverrides).forEach((bId) => {
            const m = /^lod2_b_(\d+)$/.exec(bId);
            if (m) detachLod2Building(Number(m[1]));
          });
        }
        return new Response(JSON.stringify(json), {
          status: res.status,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }
    return res;
  }
  return origFetch(input, init);
};

// THREE.Box3Helper hat in Three r160 kein .update() -> verhindert TypeError beim Skalieren/Ziehen im Map-A-Editor!
if (THREE.Box3Helper && !THREE.Box3Helper.prototype.update) {
  THREE.Box3Helper.prototype.update = function updateBox3Helper() {
    this.updateMatrixWorld(true);
  };
}

const keys = new Set();
const editorKeys = {};
editor = createMapEditor({
  scene,
  camera,
  renderer,
  leutkirchMap: mapBAdapter,
  colliders,
  carPhysics,
  keys: editorKeys,
  showToast,
  spawnParticle,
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
const gearValueEl = document.getElementById('gearValue');
const speedValueEl = document.getElementById('speedValue');
const surfaceValueEl = document.getElementById('surfaceValue');
const turboBadgeEl = document.getElementById('turboBadge');
const altValueEl = document.getElementById('altValue');
const inspector = document.getElementById('inspector');
const loginOverlay = document.getElementById('login-overlay');
const btnOpenMenu = document.getElementById('btnOpenMenu');
const startDriveBtn = document.getElementById('start-drive-btn');
const playerNameInput = document.getElementById('player-name-input');
const glbFileInput = document.getElementById('glb-file-input');
const glbDropOverlay = document.getElementById('glb-drop-overlay');

function openLoginMenu() {
  loginOpen = true;
  if (loginOverlay) loginOverlay.classList.remove('hidden');
}
function closeLoginMenuAndStart() {
  loginOpen = false;
  if (loginOverlay) loginOverlay.classList.add('hidden');
  const pName = playerNameInput ? playerNameInput.value.trim() : '';
  const activeV = VEHICLES.find((x) => x.id === selectedVehicleId) || VEHICLES[0];
  const vLabel = customGlbActive ? customGlbName : activeV.name;
  if (hudVehicleNameEl) hudVehicleNameEl.textContent = pName ? `${pName} · ${vLabel}` : vLabel;
  setDriveMode(true);
}
if (btnOpenMenu) btnOpenMenu.addEventListener('click', openLoginMenu);
if (startDriveBtn) startDriveBtn.addEventListener('click', closeLoginMenuAndStart);
document.getElementById('login-glb-upload-btn')?.addEventListener('click', () => glbFileInput?.click());
glbFileInput?.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (file) loadCustomCarFile(file);
  e.target.value = '';
});
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth++;
  glbDropOverlay?.classList.remove('hidden');
});
window.addEventListener('dragleave', (e) => {
  e.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) glbDropOverlay?.classList.add('hidden');
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  glbDropOverlay?.classList.add('hidden');
  const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (file) loadCustomCarFile(file);
});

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
  const inInput = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA');
  if (loginOpen) {
    if (k === 'enter') closeLoginMenuAndStart();
    return;
  }
  if (minigameOpen) {
    if (k === 'escape') closeMinigame();
    return;
  }
  if (inInput) return;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (editor.isActive && editor.handleEditorKeyDown && editor.handleEditorKeyDown(e.code)) {
    return;
  }
  editorKeys[e.code] = true;
  if (!e.repeat) {
    if (k === 'e') toggleEditor();
    else if (k === 'v') toggleWeatherPanel();
    else if (k === 'c' && !editor.isActive) setDriveMode(!driveMode);
    else if (k === 'r' && !editor.isActive) teleportCar(activeSpawn, true);
    else if ((k === 'enter' || k === 'f') && activeStation && activeStation.minigameUrl) openMinigame(activeStation);
  }
  keys.add(k);
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
  editorKeys[e.code] = false;
});
window.addEventListener('blur', () => {
  keys.clear();
  Object.keys(editorKeys).forEach((k) => { editorKeys[k] = false; });
});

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

teleportCar(SPAWNS.werdich, true);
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

  carPhysics.x = Math.max(wMinX + carPhysics.radius + 0.6, Math.min(wMaxX - carPhysics.radius - 0.6, carPhysics.x));
  carPhysics.z = Math.max(wMinZ + carPhysics.radius + 0.6, Math.min(wMaxZ - carPhysics.radius - 0.6, carPhysics.z));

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

  // Räder drehen & vorne einlenken (bei prozeduralem Fahrzeug / Buggy)
  const wheelRotDelta = (carPhysics.speed * dt) / 0.42;
  wheelMeshes.forEach((w) => { w.rotation.x += wheelRotDelta; });
  frontWheelPivots.forEach((p) => { p.rotation.y = -steer * 0.42; });

  // KITT LED-Lauflicht (falls Dummy aktiv)
  if (kittLedMeshes.length > 0) {
    const idx = Math.floor((Math.sin(elapsed * 5.0) * 0.5 + 0.5) * (kittLedMeshes.length - 1));
    kittLedMeshes.forEach((m, i) => {
      m.material.emissiveIntensity = i === idx ? 3.0 : (Math.abs(i - idx) === 1 ? 0.9 : 0.12);
    });
  }

  // Bremslichter
  if (brakeLightMat) {
    brakeLightMat.emissiveIntensity = (brake > 0.1 || handbrake) ? 2.5 : 0.25;
  }

  // Turbo-Auspuff-Flamme am Heck + orange Funken-Partikel
  if (exhaustFlameGroup) {
    exhaustFlameGroup.visible = isTurbo && carPhysics.grounded;
    if (exhaustFlameGroup.visible) {
      exhaustFlameGroup.scale.set(
        0.85 + Math.random() * 0.35,
        0.85 + Math.random() * 0.35,
        0.8 + Math.random() * 0.65
      );
      if (Math.random() < 0.48) {
        spawnParticle(
          carPhysics.x - fx * 2.45,
          carPhysics.y + 0.48,
          carPhysics.z - fz * 2.45,
          (Math.random() - 0.5) * 1.6,
          0.5 + Math.random() * 1.1,
          (Math.random() - 0.5) * 1.6,
          0xfb923c,
          0.25,
          0.6
        );
      }
    }
  }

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
  if (gearValueEl) {
    if (carPhysics.speed < -0.5) {
      gearValueEl.textContent = 'R';
      gearValueEl.className = 'text-lg font-black text-amber-400 leading-none';
    } else if (isTurbo) {
      gearValueEl.textContent = 'T';
      gearValueEl.className = 'text-lg font-black text-orange-400 leading-none';
    } else {
      gearValueEl.textContent = 'D';
      gearValueEl.className = 'text-lg font-black text-emerald-400 leading-none';
    }
  }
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

let wasEditorActive = false;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  elapsed += dt;

  if (wasEditorActive && !editor.isActive) {
    setDriveMode(true);
  }
  wasEditorActive = Boolean(editor.isActive);

  // Schwebende Stations-Labels
  for (const sv of stationVisuals) {
    sv.label.position.y = sv.baseY + Math.sin(elapsed * 2.2 + sv.station.x * 0.1) * 0.35;
  }

  // Wolken sanft über Leutkirch ziehen lassen
  for (let i = 0; i < cloudItems.length; i++) {
    const ci = cloudItems[i];
    ci.group.position.x += ci.speed * dt;
    if (ci.group.position.x > cxWorld + cloudSpanX * 0.52) {
      ci.group.position.x = cxWorld - cloudSpanX * 0.52;
    }
  }

  updateParticles(dt);

  if (loginOpen) {
    // Sanfter Hintergrund-Orbit während die Fahrzeug-/Spielauswahl offen ist
    const orbitA = elapsed * 0.12;
    camera.position.set(148 + Math.cos(orbitA) * 195, 118, -110 + Math.sin(orbitA) * 175);
    camera.lookAt(130, 8, -125);
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = Array.from(gps).find((g) => g && g.connected);
    if (gp && gp.buttons[0] && gp.buttons[0].pressed) closeLoginMenuAndStart();
  } else if (editor.isActive) {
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
