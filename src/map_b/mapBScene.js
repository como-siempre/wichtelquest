import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MAP_B_DATA } from './mapBData.js';

function decodeInt16Base64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

const { bounds, terrain, buildings, roads, junctions, areas, watersLine, watersPoly } = MAP_B_DATA;
const cols = terrain.segX + 1;
const rows = terrain.segZ + 1;
const cellX = bounds.sizeX / terrain.segX;
const cellZ = bounds.sizeZ / terrain.segZ;
const heightsCm = decodeInt16Base64(terrain.heightsCmB64);

function getHeight(wx, wz) {
  let fx = (wx - bounds.minX) / cellX;
  let fz = (wz - bounds.minZ) / cellZ;
  fx = Math.max(0, Math.min(terrain.segX - 1e-6, fx));
  fz = Math.max(0, Math.min(terrain.segZ - 1e-6, fz));
  const c0 = Math.floor(fx);
  const r0 = Math.floor(fz);
  const tx = fx - c0;
  const tz = fz - r0;
  const h00 = heightsCm[r0 * cols + c0] * 0.01;
  const h10 = heightsCm[r0 * cols + c0 + 1] * 0.01;
  const h01 = heightsCm[(r0 + 1) * cols + c0] * 0.01;
  const h11 = heightsCm[(r0 + 1) * cols + c0 + 1] * 0.01;
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

// =========================================================================
// SCENE, RENDERER, CAMERA & LICHT
// =========================================================================
const canvasContainer = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
canvasContainer.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const skyColor = new THREE.Color('#D8ECFA');
scene.background = skyColor;
scene.fog = new THREE.Fog(skyColor, 950, 2900);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 1, 5000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 25;
controls.maxDistance = 2200;

const hemiLight = new THREE.HemisphereLight('#CBE7FF', '#9EA88E', 0.92);
scene.add(hemiLight);

const sun = new THREE.DirectionalLight('#FFF1D6', 1.45);
sun.position.set(520, 620, 380);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 100;
sun.shadow.camera.far = 2600;
sun.shadow.camera.left = -1200;
sun.shadow.camera.right = 1200;
sun.shadow.camera.top = 900;
sun.shadow.camera.bottom = -900;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.08;
scene.add(sun);

// =========================================================================
// TERRAIN MESH (DGM1 ~4m, Wilhelmshöhe 1.8×)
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

const cxWorld = (bounds.minX + bounds.maxX) * 0.5;
const czWorld = (bounds.minZ + bounds.maxZ) * 0.5;

for (let i = 0; i < posAttr.count; i++) {
  const x = posAttr.getX(i) + cxWorld;
  const z = posAttr.getZ(i) + czWorld;
  const r = Math.floor(i / cols);
  const c = i % cols;
  const h = heightsCm[r * cols + c] * 0.01;
  posAttr.setXYZ(i, x, h, z);

  if (h < 6) {
    tmpColor.copy(cLow);
  } else if (h < 28) {
    tmpColor.lerpColors(cLow, cMid, (h - 6) / 22);
  } else if (h < 62) {
    tmpColor.lerpColors(cMid, cHigh, (h - 28) / 34);
  } else {
    tmpColor.lerpColors(cHigh, cPeak, Math.min(1, (h - 62) / 50));
  }
  colorArr[i * 3] = tmpColor.r;
  colorArr[i * 3 + 1] = tmpColor.g;
  colorArr[i * 3 + 2] = tmpColor.b;
}
terrainGeo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
terrainGeo.computeVertexNormals();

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
// HILFSFUNKTION: TERRAIN-ANPASSENDE RIBBONS & POLYGONE
// =========================================================================
function densifyPolyline(pts, closed, maxStep = 3.8) {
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

function buildRibbonMesh(pts, width, closed, yLift, mat, meta) {
  const dense = densifyPolyline(pts, closed, 3.8);
  if (dense.length < 2) return null;
  const hw = width * 0.5;
  const n = dense.length;
  const positions = [];
  const indices = [];

  for (let i = 0; i < n; i++) {
    const p = dense[i];
    const prev = i > 0 ? dense[i - 1] : (closed ? dense[n - 1] : p);
    const next = i < n - 1 ? dense[i + 1] : (closed ? dense[0] : p);
    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const rx = -tz;
    const rz = tx;

    const lx = p[0] - rx * hw;
    const lz = p[1] - rz * hw;
    const mx = p[0];
    const mz = p[1];
    const rpx = p[0] + rx * hw;
    const rpz = p[1] + rz * hw;

    positions.push(
      lx, getHeight(lx, lz) + yLift, lz,
      mx, getHeight(mx, mz) + yLift + 0.02, mz,
      rpx, getHeight(rpx, rpz) + yLift, rpz
    );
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
    positions[i * 3 + 1] = getHeight(x, z) + yLift;
    positions[i * 3 + 2] = z;
  }
  const indices = [];
  for (const [a, b, c] of tris) {
    // Winding so normal points +Y in XZ plane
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
// LAYER-GRUPPEN & MATERIALIEN
// =========================================================================
const groups = {
  buildings: new THREE.Group(),
  main: new THREE.Group(),
  minor: new THREE.Group(),
  path: new THREE.Group(),
  areas: new THREE.Group(),
  water: new THREE.Group()
};
Object.values(groups).forEach((g) => scene.add(g));

const pickables = [];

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

const matMain = makeMat('#42474E', -6, 0.86);
const matMinor = makeMat('#5D636C', -4, 0.88);
const matPed = makeMat('#C8BEB0', -3, 0.90);
const matPath = makeMat('#9E9585', -2, 0.94);
const matPlaza = makeMat('#D5CCC0', -1, 0.90);
const matParking = makeMat('#727882', -1, 0.90);
const matWater = makeMat('#58A6D8', -2, 0.25, { transparent: true, opacity: 0.82, metalness: 0.12 });

// Plätze & Parkplätze
for (const a of areas) {
  const mat = a.kind === 'plaza' ? matPlaza : matParking;
  const lift = a.kind === 'plaza' ? 0.16 : 0.14;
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

// Gewässer
for (const wp of watersPoly) {
  const mesh = buildPolygonMesh(wp.pts, 0.20, matWater, {
    type: 'Wasserfläche',
    name: wp.name || 'Gewässer',
    hw: 'natural=water',
    widthText: 'Fläche'
  });
  if (mesh) groups.water.add(mesh);
}
for (const wl of watersLine) {
  const mesh = buildRibbonMesh(wl.pts, wl.w, false, 0.22, matWater, {
    type: 'Fließgewässer',
    name: wl.name || 'Bach',
    hw: 'waterway',
    widthText: `${wl.w.toFixed(1)} m`
  });
  if (mesh) groups.water.add(mesh);
}

// Straßen & Wege
const wSrcLabel = {
  osm_width: 'OSM width-Tag',
  osm_lanes: 'OSM lanes-Tag',
  default: 'Standardwert (Typ)'
};

for (const rd of roads) {
  let mat = matMinor;
  let lift = 0.22;
  if (rd.tier === 'main') {
    mat = matMain;
    lift = 0.28;
  } else if (rd.tier === 'path') {
    mat = matPath;
    lift = 0.18;
  } else if (rd.hw === 'pedestrian') {
    mat = matPed;
    lift = 0.21;
  }
  const mesh = buildRibbonMesh(rd.pts, rd.w, rd.closed, lift, mat, {
    type: rd.tier === 'main' ? 'Hauptstraße' : rd.tier === 'minor' ? 'Nebenstraße' : 'Weg/Pfad',
    name: rd.name || '(ohne Namen)',
    hw: rd.hw,
    widthText: `${rd.w.toFixed(1)} m (${wSrcLabel[rd.wSrc] || rd.wSrc})`
  });
  if (mesh) {
    groups[rd.tier].add(mesh);
    pickables.push(mesh);
  }
}

// Kreuzungs-Scheiben für saubere Übergänge
const discGeoCache = new THREE.CircleGeometry(1, 16);
discGeoCache.rotateX(-Math.PI / 2);
for (const j of junctions) {
  const mat = j.tier === 'main' ? matMain : matMinor;
  const lift = j.tier === 'main' ? 0.29 : 0.23;
  const m = new THREE.Mesh(discGeoCache, mat);
  m.position.set(j.x, getHeight(j.x, j.z) + lift, j.z);
  m.scale.setScalar(j.r);
  m.receiveShadow = true;
  groups[j.tier].add(m);
}

// =========================================================================
// ECHTE 3D-LoD2-GEBÄUDE (Spielzeug-Leutkirch Stil)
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

groups.buildings.add(createTrisMesh(buildings.wallTrisB64, buildings.quantScale, wallMat, true));
groups.buildings.add(createTrisMesh(buildings.roofTrisB64, buildings.quantScale, roofMat, true));

// =========================================================================
// FAHRZEUG (VW CADDY .GLB) & ARCADE-FAHRPHYSIK
// =========================================================================
const TARGET_CADDY_LENGTH = 4.5;
const GLASS_NAME_REGEX = /(glass|glas|window|windshield|scheibe|light)/i;

const carRoot = new THREE.Group();
carRoot.name = 'MapB_CarRoot';
scene.add(carRoot);

const carBodyTilt = new THREE.Group();
carRoot.add(carBodyTilt);

// Sofortiger Low-Poly-Platzhalter, bis caddy-01.glb geladen ist
const placeholderGroup = new THREE.Group();
const pBody = new THREE.Mesh(
  new THREE.BoxGeometry(1.9, 1.0, 4.35),
  new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5, metalness: 0.2 })
);
pBody.position.y = 0.72;
pBody.castShadow = true;
placeholderGroup.add(pBody);
const pCab = new THREE.Mesh(
  new THREE.BoxGeometry(1.75, 0.72, 2.75),
  new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.5, metalness: 0.2 })
);
pCab.position.set(0, 1.5, -0.35);
pCab.castShadow = true;
placeholderGroup.add(pCab);
const pWheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.28, 16);
pWheelGeo.rotateZ(Math.PI / 2);
const pWheelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 });
for (const [wx, wz] of [[-0.92, 1.3], [0.92, 1.3], [-0.92, -1.3], [0.92, -1.3]]) {
  const w = new THREE.Mesh(pWheelGeo, pWheelMat);
  w.position.set(wx, 0.4, wz);
  w.castShadow = true;
  placeholderGroup.add(w);
}
carBodyTilt.add(placeholderGroup);

const carStatusEl = document.getElementById('carStatus');
const gltfLoader = new GLTFLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
gltfLoader.setDRACOLoader(dracoLoader);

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
        const isGlass =
          GLASS_NAME_REGEX.test(m.name || '') ||
          GLASS_NAME_REGEX.test(child.name || '') ||
          m.opacity < 0.92;
        if (!isGlass) {
          m.transparent = false;
          m.depthWrite = true;
          m.alphaTest = 0;
          m.opacity = 1.0;
          m.needsUpdate = true;
        }
      });
    });

    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const maxHoriz = Math.max(size.x, size.z) || 1;
    model.scale.setScalar(TARGET_CADDY_LENGTH / maxHoriz);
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
  (err) => {
    console.error('Fehler beim Laden von caddy-01.glb:', err);
    if (carStatusEl) carStatusEl.textContent = 'Platzhalter (GLB-Fehler)';
  }
);

const SPAWNS = {
  altstadt: { x: 148, z: -110, angle: Math.PI },
  marktstrasse: { x: 148, z: -40, angle: Math.PI },
  bahnhof: { x: -320, z: -112, angle: Math.PI * 0.5 },
  wilhelmshoehe: { x: 265, z: -45, angle: Math.PI * 0.4 }
};
let activeSpawn = SPAWNS.altstadt;

const carPhysics = {
  x: activeSpawn.x,
  y: getHeight(activeSpawn.x, activeSpawn.z) + 0.28,
  z: activeSpawn.z,
  vy: 0,
  angle: activeSpawn.angle,
  speed: 0,
  grounded: true,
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

let driveMode = true;
const camPosTarget = new THREE.Vector3();
const camLookTarget = new THREE.Vector3();

function teleportCar(spawn, snapCamera = true) {
  activeSpawn = spawn;
  carPhysics.x = spawn.x;
  carPhysics.z = spawn.z;
  carPhysics.y = getHeight(spawn.x, spawn.z) + 0.28;
  carPhysics.vy = 0;
  carPhysics.angle = spawn.angle;
  carPhysics.speed = 0;
  carPhysics.grounded = true;
  carPhysics.pitch = 0;
  carPhysics.roll = 0;
  carRoot.position.set(carPhysics.x, carPhysics.y, carPhysics.z);
  carRoot.rotation.set(0, carPhysics.angle, 0);
  carBodyTilt.rotation.set(0, 0, 0);

  if (snapCamera && driveMode) {
    const fx = Math.sin(carPhysics.angle);
    const fz = Math.cos(carPhysics.angle);
    camera.position.set(carPhysics.x - fx * 11.5, carPhysics.y + 4.8, carPhysics.z - fz * 11.5);
    camera.lookAt(carPhysics.x + fx * 6, carPhysics.y + 1.4, carPhysics.z + fz * 6);
  }
}

// =========================================================================
// KAMERA-PRESETS & MODUS-UMSCHALTUNG
// =========================================================================
const PRESETS = {
  altstadt: { pos: [140, 260, 120], target: [130, 5, -155] },
  marktstrasse: { pos: [145, 95, 55], target: [148, 4, -150] },
  bahnhof: { pos: [-490, 145, 55], target: [-310, 4, -110] },
  wilhelmshoehe: { pos: [650, 240, 180], target: [395, 55, -125] },
  gesamt: { pos: [260, 920, 980], target: [220, 10, -80] }
};

const btnModeToggle = document.getElementById('btnModeToggle');
const modeLabel = document.getElementById('modeLabel');
const controlsHint = document.getElementById('controlsHint');
const speedHud = document.getElementById('speedHud');
const speedValueEl = document.getElementById('speedValue');
const turboBadgeEl = document.getElementById('turboBadge');
const altValueEl = document.getElementById('altValue');
const inspector = document.getElementById('inspector');

function setDriveMode(enabled) {
  driveMode = enabled;
  controls.enabled = !enabled;
  if (enabled) {
    btnModeToggle.textContent = '🎥 Freie Kamera (C)';
    btnModeToggle.className = 'flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/60 font-semibold text-white transition-colors';
    modeLabel.textContent = 'Fahrmodus';
    modeLabel.className = 'px-1.5 py-0.5 rounded bg-emerald-600/30 border border-emerald-400/50 text-emerald-200 text-[10px] font-semibold uppercase tracking-wide';
    controlsHint.textContent = 'WASD/Pfeile = Fahren · Shift = Turbo · Space = Drift · C = Kamera · R = Reset';
    speedHud.classList.remove('hidden');
    inspector.classList.add('hidden');
  } else {
    btnModeToggle.textContent = '🚗 Fahrmodus (C)';
    btnModeToggle.className = 'flex-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 border border-sky-400/60 font-semibold text-white transition-colors';
    modeLabel.textContent = 'Freie Kamera';
    modeLabel.className = 'px-1.5 py-0.5 rounded bg-sky-600/30 border border-sky-400/50 text-sky-200 text-[10px] font-semibold uppercase tracking-wide';
    controlsHint.textContent = 'Klick auf Straße/Platz für OSM-Details · Maus = Orbit/Zoom · WASD = Bewegen · C = Fahren';
    speedHud.classList.add('hidden');
    // Schatten-Frustum wieder auf Gesamtansicht setzen
    sun.position.set(520, 620, 380);
    sun.target.position.set(0, 0, 0);
    sun.target.updateMatrixWorld();
    sun.shadow.camera.left = -1200;
    sun.shadow.camera.right = 1200;
    sun.shadow.camera.top = 900;
    sun.shadow.camera.bottom = -900;
    sun.shadow.camera.updateProjectionMatrix();
  }
}

function applyPreset(key) {
  if (key === 'gesamt') {
    setDriveMode(false);
    const p = PRESETS.gesamt;
    camera.position.set(...p.pos);
    controls.target.set(...p.target);
    controls.update();
    return;
  }
  if (driveMode && SPAWNS[key]) {
    teleportCar(SPAWNS[key], true);
    return;
  }
  const p = PRESETS[key];
  if (!p) return;
  camera.position.set(...p.pos);
  controls.target.set(...p.target);
  controls.update();
}

scene.add(sun.target);
teleportCar(SPAWNS.altstadt, true);
setDriveMode(true);

// =========================================================================
// UI: STATS, TOGGLES, PRESETS & RAYCAST-INSPEKTOR
// =========================================================================
document.getElementById('statsText').textContent =
  `${buildings.count} Gebäude · ${roads.length} Straßen/Wege · ${areas.length} Plätze/Parkpl. · Berg max ${terrain.maxH.toFixed(1)} m (orig ${terrain.origMaxH.toFixed(1)} m × ${terrain.hillExagFactor})`;

btnModeToggle.addEventListener('click', () => setDriveMode(!driveMode));
document.getElementById('btnResetCar').addEventListener('click', () => {
  teleportCar(activeSpawn, true);
});

document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
});

const toggleMap = [
  ['chkBuildings', () => groups.buildings],
  ['chkMain', () => groups.main],
  ['chkMinor', () => groups.minor],
  ['chkPath', () => groups.path],
  ['chkAreas', () => groups.areas],
  ['chkWater', () => groups.water]
];
for (const [id, getG] of toggleMap) {
  const el = document.getElementById(id);
  el.addEventListener('change', () => { getG().visible = el.checked; });
}
document.getElementById('chkWire').addEventListener('change', (e) => {
  terrainMat.wireframe = e.target.checked;
});

// Raycast auf Straßen/Plätze (nur in Freier Kamera)
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = null;

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPos = [e.clientX, e.clientY];
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (driveMode) return;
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

// Tastatur + Gamepad Eingabe
const keys = new Set();
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
    e.preventDefault();
  }
  if (!e.repeat) {
    if (k === 'c') setDriveMode(!driveMode);
    if (k === 'r') teleportCar(activeSpawn, true);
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

const clock = new THREE.Clock();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();

function updateCar(dt) {
  const { throttle, brake, steer, handbrake, turbo } = readDriveInput();
  const isTurbo = turbo && throttle > 0.1 && carPhysics.speed >= 0;

  if (carPhysics.grounded) {
    const curAccel = isTurbo ? carPhysics.turboAccel : carPhysics.accel;
    const curMax = isTurbo ? carPhysics.maxTurboForward : carPhysics.maxForward;

    if (throttle > 0.05) {
      carPhysics.speed += throttle * curAccel * dt;
    }
    if (brake > 0.05) {
      if (carPhysics.speed > 0.5) carPhysics.speed -= brake * carPhysics.brakePower * dt;
      else carPhysics.speed -= brake * (carPhysics.accel * 0.65) * dt;
    }
    if (handbrake) {
      carPhysics.speed *= Math.max(0, 1 - dt * 3.8);
    }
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
  const rx = -fz;
  const rz = fx;

  carPhysics.x += fx * carPhysics.speed * dt;
  carPhysics.z += fz * carPhysics.speed * dt;

  // Innerhalb des Map-B-Ausschnitts halten
  carPhysics.x = Math.max(bounds.minX + 10, Math.min(bounds.maxX - 10, carPhysics.x));
  carPhysics.z = Math.max(bounds.minZ + 10, Math.min(bounds.maxZ - 10, carPhysics.z));

  const groundY = getHeight(carPhysics.x, carPhysics.z) + 0.28;
  if (carPhysics.grounded) {
    // Leichter Abheber über steile Kuppen bei hohem Tempo
    const hAhead = getHeight(carPhysics.x + fx * 2.5, carPhysics.z + fz * 2.5) + 0.28;
    const prevSlopeY = carPhysics.y;
    if (carPhysics.speed > 14 && groundY < prevSlopeY - 0.55 && hAhead < groundY - 0.15) {
      carPhysics.grounded = false;
      carPhysics.vy = Math.max(0.5, (prevSlopeY - groundY) * 2.0);
    } else {
      carPhysics.y = groundY;
      carPhysics.vy = 0;
    }
  }
  if (!carPhysics.grounded) {
    carPhysics.vy -= carPhysics.gravity * dt;
    carPhysics.y += carPhysics.vy * dt;
    if (carPhysics.y <= groundY) {
      carPhysics.y = groundY;
      carPhysics.vy = 0;
      carPhysics.grounded = true;
    }
  }

  // Neigung an das 3D-Terrain anpassen (Pitch & Roll)
  const hF = getHeight(carPhysics.x + fx * 1.9, carPhysics.z + fz * 1.9);
  const hB = getHeight(carPhysics.x - fx * 1.9, carPhysics.z - fz * 1.9);
  const hL = getHeight(carPhysics.x - rx * 1.0, carPhysics.z - rz * 1.0);
  const hR = getHeight(carPhysics.x + rx * 1.0, carPhysics.z + rz * 1.0);
  const targetPitch = Math.atan2(hB - hF, 3.8);
  const targetRoll = Math.atan2(hR - hL, 2.0) + (handbrake ? -steer * 0.06 : -steer * 0.03 * speedFactor);
  carPhysics.pitch = THREE.MathUtils.lerp(carPhysics.pitch, Math.max(-0.6, Math.min(0.6, targetPitch)), Math.min(1, dt * 10));
  carPhysics.roll = THREE.MathUtils.lerp(carPhysics.roll, Math.max(-0.4, Math.min(0.4, targetRoll)), Math.min(1, dt * 10));

  carRoot.position.set(carPhysics.x, carPhysics.y, carPhysics.z);
  carRoot.rotation.set(0, carPhysics.angle, 0);
  carBodyTilt.rotation.set(carPhysics.pitch, 0, carPhysics.roll);

  // Verfolgungskamera (smooth Chase-Cam)
  const camDist = isTurbo ? 12.6 : 11.2;
  const camHeight = isTurbo ? 5.1 : 4.7;
  camPosTarget.set(carPhysics.x - fx * camDist, carPhysics.y + camHeight, carPhysics.z - fz * camDist);
  const camGround = getHeight(camPosTarget.x, camPosTarget.z) + 1.8;
  if (camPosTarget.y < camGround) camPosTarget.y = camGround;
  camLookTarget.set(carPhysics.x + fx * 6.5, carPhysics.y + 1.4, carPhysics.z + fz * 6.5);
  camera.position.lerp(camPosTarget, Math.min(1, dt * 7.5));
  camera.lookAt(camLookTarget);

  // Schatten-Frustum folgt dem Auto für knackscharfe Schatten
  sun.position.set(carPhysics.x + 110, carPhysics.y + 145, carPhysics.z + 85);
  sun.target.position.set(carPhysics.x, carPhysics.y, carPhysics.z);
  sun.target.updateMatrixWorld();
  if (sun.shadow.camera.right !== 160) {
    sun.shadow.camera.left = -160;
    sun.shadow.camera.right = 160;
    sun.shadow.camera.top = 160;
    sun.shadow.camera.bottom = -160;
    sun.shadow.camera.updateProjectionMatrix();
  }

  // HUD aktualisieren
  const kmh = Math.round(Math.abs(carPhysics.speed) * 3.6);
  speedValueEl.textContent = String(kmh);
  turboBadgeEl.classList.toggle('hidden', !isTurbo);
  altValueEl.textContent = `${(carPhysics.y - 0.28).toFixed(1)} m`;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  if (driveMode) {
    updateCar(dt);
  } else {
    if (keys.size > 0) {
      camera.getWorldDirection(fwd);
      fwd.y = 0;
      fwd.normalize();
      right.crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();
      const speed = (keys.has('shift') ? 420 : 180) * dt;
      const move = new THREE.Vector3();
      if (keys.has('w') || keys.has('arrowup')) move.addScaledVector(fwd, speed);
      if (keys.has('s') || keys.has('arrowdown')) move.addScaledVector(fwd, -speed);
      if (keys.has('d') || keys.has('arrowright')) move.addScaledVector(right, speed);
      if (keys.has('a') || keys.has('arrowleft')) move.addScaledVector(right, -speed);
      if (move.lengthSq() > 0) {
        camera.position.add(move);
        controls.target.add(move);
      }
    }
    controls.update();
  }
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
