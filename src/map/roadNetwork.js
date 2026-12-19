import * as THREE from 'three';
import { createRoadTexture } from './textures.js';

/**
 * Berechnet den kürzesten quadratischen Abstand eines 2D-Punktes (px, pz)
 * zu einem Liniensegment (ax, az) -> (bx, bz).
 */
function pointToSegmentDistSq(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) {
    const dx = px - ax;
    const dz = pz - az;
    return dx * dx + dz * dz;
  }
  let t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * abx;
  const cz = az + t * abz;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

/**
 * Erzeugt ein flaches, nahtloses Band-Mesh (Ribbon) entlang einer 3D-Spline-Kurve.
 */
function buildRibbonGeometry(curve, width, segments, closed, tileLength = 14) {
  const halfW = width / 2;
  const count = closed ? segments : segments;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const points = [];
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    points.push(curve.getPointAt(u % 1));
  }

  let accLen = 0;
  for (let i = 0; i <= count; i++) {
    const p = points[i];
    if (i > 0) {
      accLen += p.distanceTo(points[i - 1]);
    }

    // Glatte Tangente über Vorgänger & Nachfolger
    const prev = i > 0 ? points[i - 1] : (closed ? points[count - 1] : points[0]);
    const next = i < count ? points[i + 1] : (closed ? points[1] : points[count]);
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    // Rechtsnormale in der XZ-Ebene
    const rx = -tz / tLen;
    const rz = tx / tLen;

    const lx = p.x - rx * halfW;
    const lz = p.z - rz * halfW;
    const rpx = p.x + rx * halfW;
    const rpz = p.z + rz * halfW;

    positions.push(lx, 0, lz, rpx, 0, rpz);
    normals.push(0, 1, 0, 0, 1, 0);

    const vCoord = accLen / tileLength;
    uvs.push(0, vCoord, 1, vCoord);

    if (i < count) {
      const base = i * 2;
      // Gegen den Uhrzeigersinn von +Y betrachtet -> Normale zeigt sauber nach oben (+Y)
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Samplet eine Kurve in Liniensegmente für schnelle Abstands- und Kollisionsprüfungen.
 */
function sampleCurveSegments(curve, halfWidth, segments, closed) {
  const list = [];
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    pts.push(curve.getPointAt((i / segments) % 1));
  }
  const limit = closed ? segments : segments;
  for (let i = 0; i < limit; i++) {
    list.push({
      ax: pts[i].x,
      az: pts[i].z,
      bx: pts[i + 1].x,
      bz: pts[i + 1].z,
      halfWidth
    });
  }
  return list;
}

/**
 * Erstellt das gesamte Spline-Straßennetz (Altstadt-Ring, Marktstraße, Autokino-Abzweiger)
 * sowie das stilisierte Stadtbach-Band.
 */
export function buildRoadNetwork(config) {
  const group = new THREE.Group();
  group.name = 'LeutkirchRoadNetwork';

  const toVec3 = (arr) => arr.map(([x, z]) => new THREE.Vector3(x, 0, z));

  const ringCurve = new THREE.CatmullRomCurve3(toVec3(config.roads.ringPoints), true, 'centripetal', 0.5);
  const marktstrasseCurve = new THREE.CatmullRomCurve3(toVec3(config.roads.marktstrassePoints), false, 'centripetal', 0.5);
  const autokinoSpurCurve = new THREE.CatmullRomCurve3(toVec3(config.roads.autokinoSpurPoints), false, 'centripetal', 0.5);
  const stadtbachCurve = new THREE.CatmullRomCurve3(toVec3(config.stadtbach.points), false, 'centripetal', 0.5);

  const roadTex = createRoadTexture({
    asphaltHex: config.colors.roadAsphalt,
    curbHex: config.colors.roadCurb,
    lineHex: config.colors.roadLine
  });

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });

  const junctionAsphaltMat = new THREE.MeshStandardMaterial({
    color: config.colors.roadAsphalt,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });

  // 1. Äußerer Altstadt-Ring
  const ringGeo = buildRibbonGeometry(ringCurve, config.roadWidth, 160, true, 16);
  const ringMesh = new THREE.Mesh(ringGeo, roadMat);
  ringMesh.position.y = 0.055;
  ringMesh.receiveShadow = true;
  ringMesh.name = 'Road_AltstadtRing';
  group.add(ringMesh);

  // 2. Marktstraße (Hauptachse quer durch den Ring)
  const marktGeo = buildRibbonGeometry(marktstrasseCurve, config.roadWidth * 0.96, 70, false, 16);
  const marktMesh = new THREE.Mesh(marktGeo, roadMat);
  marktMesh.position.y = 0.046;
  marktMesh.receiveShadow = true;
  marktMesh.name = 'Road_Marktstrasse';
  group.add(marktMesh);

  // 3. Abzweiger zum Autokino-Areal (Stadtrand)
  const spurGeo = buildRibbonGeometry(autokinoSpurCurve, config.spurRoadWidth, 36, false, 14);
  const spurMesh = new THREE.Mesh(spurGeo, roadMat);
  spurMesh.position.y = 0.042;
  spurMesh.receiveShadow = true;
  spurMesh.name = 'Road_AutokinoSpur';
  group.add(spurMesh);

  // Saubere Kreuzungs-Asphaltflächen an den Einmündungen (verhindert Bordstein-Linien quer über die Fahrbahn)
  const junctions = [
    { pt: config.roads.marktstrassePoints[0], r: config.roadWidth * 0.62 },
    { pt: config.roads.marktstrassePoints[config.roads.marktstrassePoints.length - 1], r: config.roadWidth * 0.62 }
  ];
  junctions.forEach((j, idx) => {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(j.r, 24), junctionAsphaltMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(j.pt[0], 0.062, j.pt[1]);
    disc.receiveShadow = true;
    disc.name = `Road_Junction_${idx}`;
    group.add(disc);
  });

  // 4. Stilisierter Stadtbach entlang der Unteren Grabenstraße
  const bankGeo = buildRibbonGeometry(stadtbachCurve, config.stadtbach.width + 2.4, 72, false, 20);
  const bankMat = new THREE.MeshStandardMaterial({
    color: config.colors.stadtbachBank,
    roughness: 0.92,
    metalness: 0.02
  });
  const bankMesh = new THREE.Mesh(bankGeo, bankMat);
  bankMesh.position.y = 0.015;
  bankMesh.receiveShadow = true;
  group.add(bankMesh);

  const waterGeo = buildRibbonGeometry(stadtbachCurve, config.stadtbach.width, 72, false, 20);
  const waterMat = new THREE.MeshStandardMaterial({
    color: config.colors.stadtbachWater,
    roughness: 0.55,
    metalness: 0.08
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0.025;
  waterMesh.receiveShadow = true;
  waterMesh.name = 'Stadtbach_Water';
  group.add(waterMesh);

  // Dezente dekorative Holzstege über den Stadtbach
  const bridgeMat = new THREE.MeshStandardMaterial({
    color: '#A67C52',
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  [0.32, 0.68].forEach((t) => {
    const p = stadtbachCurve.getPointAt(t);
    const tan = stadtbachCurve.getTangentAt(t);
    const angle = Math.atan2(tan.x, tan.z);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(config.stadtbach.width + 3.2, 0.35, 3.0), bridgeMat);
    bridge.position.set(p.x, 0.25, p.z);
    bridge.rotation.y = angle;
    bridge.castShadow = true;
    bridge.receiveShadow = true;
    group.add(bridge);
  });

  // Vorberechnete Segmente für schnelle Abstandsabfragen
  const roadSegments = [
    ...sampleCurveSegments(ringCurve, config.roadWidth / 2, 120, true),
    ...sampleCurveSegments(marktstrasseCurve, (config.roadWidth * 0.96) / 2, 56, false),
    ...sampleCurveSegments(autokinoSpurCurve, config.spurRoadWidth / 2, 28, false)
  ];

  const bachSegments = sampleCurveSegments(stadtbachCurve, (config.stadtbach.width + 2.4) / 2, 60, false);

  /**
   * Liefert den signierten Abstand zum nächsten Straßenrand.
   * < 0 bedeutet auf der Fahrbahn, > 0 bedeutet außerhalb der Fahrbahn.
   */
  function distanceToRoadEdge(x, z) {
    let minEdgeDist = Infinity;
    for (let i = 0; i < roadSegments.length; i++) {
      const s = roadSegments[i];
      const d = Math.sqrt(pointToSegmentDistSq(x, z, s.ax, s.az, s.bx, s.bz)) - s.halfWidth;
      if (d < minEdgeDist) minEdgeDist = d;
    }
    return minEdgeDist;
  }

  function isOnRoad(x, z, extraMargin = 0) {
    return distanceToRoadEdge(x, z) <= extraMargin;
  }

  function distanceToBachEdge(x, z) {
    let minEdgeDist = Infinity;
    for (let i = 0; i < bachSegments.length; i++) {
      const s = bachSegments[i];
      const d = Math.sqrt(pointToSegmentDistSq(x, z, s.ax, s.az, s.bx, s.bz)) - s.halfWidth;
      if (d < minEdgeDist) minEdgeDist = d;
    }
    return minEdgeDist;
  }

  return {
    group,
    ringCurve,
    marktstrasseCurve,
    autokinoSpurCurve,
    stadtbachCurve,
    distanceToRoadEdge,
    isOnRoad,
    distanceToBachEdge
  };
}
