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
 * Erzeugt ein 3D-Band-Mesh (Ribbon) entlang einer Spline-Kurve, das sich
 * nahtlos an beliebige 3D-Terrain-Höhen (z. B. Wilhelmshöhe-Bergstraße, Hügel, Gruben) anschmiegt.
 * Nutzt 3 Querschnitts-Stützpunkte (Links, Mitte, Rechts), damit auch am Hang nichts absteht.
 */
function buildRibbonGeometry(curve, width, segments, closed, tileLength = 14, heightFn = null, yLift = 0.08) {
  const halfW = width / 2;
  const count = segments;
  const positions = [];
  const uvs = [];
  const indices = [];

  const points = [];
  for (let i = 0; i <= count; i++) {
    const u = closed ? (i / count) % 1 : i / count;
    points.push(curve.getPointAt(u));
  }

  let accLen = 0;
  for (let i = 0; i <= count; i++) {
    const p = points[i];
    if (i > 0) {
      accLen += p.distanceTo(points[i - 1]);
    }

    const prev = i > 0 ? points[i - 1] : (closed ? points[count - 1] : points[0]);
    const next = i < count ? points[i + 1] : (closed ? points[1] : points[count]);
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    const rx = -tz / tLen;
    const rz = tx / tLen;

    const lx = p.x - rx * halfW;
    const lz = p.z - rz * halfW;
    const mx = p.x;
    const mz = p.z;
    const rpx = p.x + rx * halfW;
    const rpz = p.z + rz * halfW;

    const ly = (heightFn ? heightFn(lx, lz) : 0) + yLift;
    const my = (heightFn ? heightFn(mx, mz) : 0) + yLift + 0.02;
    const ry = (heightFn ? heightFn(rpx, rpz) : 0) + yLift;

    positions.push(lx, ly, lz, mx, my, mz, rpx, ry, rpz);

    const vCoord = accLen / tileLength;
    uvs.push(0, vCoord, 0.5, vCoord, 1, vCoord);

    if (i < count) {
      const base = i * 3;
      // Linke Spur-Hälfte (+Y oben)
      indices.push(base, base + 1, base + 3);
      indices.push(base + 1, base + 4, base + 3);
      // Rechte Spur-Hälfte (+Y oben)
      indices.push(base + 1, base + 2, base + 4);
      indices.push(base + 2, base + 5, base + 4);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function sampleCurveSegments(curve, halfWidth, segments, closed = false) {
  const list = [];
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const u = closed ? (i / segments) % 1 : i / segments;
    pts.push(curve.getPointAt(u));
  }
  for (let i = 0; i < segments; i++) {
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
 * Erstellt das live-editierbare Leutkircher Straßennetz (Ring, Marktstraße,
 * Bach-/Kornhausstraße, Autokino-Abzweiger + beliebige eigene Straßen) sowie den Stadtbach.
 */
export function buildRoadNetwork(config) {
  const group = new THREE.Group();
  group.name = 'LeutkirchRoadNetwork';

  const roadsContainer = new THREE.Group();
  roadsContainer.name = 'EditableRoadMeshes';
  group.add(roadsContainer);

  const toVec3 = (arr) => arr.map(([x, z]) => new THREE.Vector3(x, 0, z));

  const roadTex = createRoadTexture({
    asphaltHex: config.colors.roadAsphalt,
    curbHex: config.colors.roadCurb,
    lineHex: config.colors.roadLine
  });

  const makeRoadMat = (polyFactor) =>
    new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      polygonOffset: true,
      polygonOffsetFactor: polyFactor,
      polygonOffsetUnits: polyFactor
    });

  const roadMatRing = makeRoadMat(-4);
  const roadMatMarkt = makeRoadMat(-3);
  const roadMatInner = makeRoadMat(-2);

  const junctionAsphaltMat = new THREE.MeshStandardMaterial({
    color: config.colors.roadAsphalt,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5
  });

  function createDefaultRoadDefs() {
    if (Array.isArray(config.geodataRoads) && config.geodataRoads.length > 0) {
      return config.geodataRoads.map((rd, idx) => ({
        id: rd.id,
        name: rd.name,
        closed: Boolean(rd.closed),
        width: rd.width,
        yOffset: rd.kind === 'main' ? 0.24 : (rd.kind === 'mountain' ? 0.28 : 0.20 + (idx % 3) * 0.008),
        segments: rd.closed ? 180 : Math.max(48, rd.points.length * 18),
        polyLevel: rd.kind === 'main' ? 'ring' : (rd.kind === 'inner' ? 'markt' : 'inner'),
        isCore: true,
        points: rd.points.map(([x, z]) => [x, z])
      }));
    }

    const innerW = config.innerRoadWidth || 9.8;
    return [
      {
        id: 'ring',
        name: 'Altstadt-Ring (Untere Grabenstr.)',
        closed: true,
        width: config.roadWidth,
        yOffset: 0.11,
        segments: 180,
        polyLevel: 'ring',
        isCore: true,
        points: config.roads.ringPoints.map(([x, z]) => [x, z])
      },
      {
        id: 'marktstrasse',
        name: 'Marktstraße (Hauptachse)',
        closed: false,
        width: Number((config.roadWidth * 0.96).toFixed(2)),
        yOffset: 0.085,
        segments: 80,
        polyLevel: 'markt',
        isCore: true,
        points: config.roads.marktstrassePoints.map(([x, z]) => [x, z])
      },
      {
        id: 'kornhausBach',
        name: 'Bach- / Kornhausstraße',
        closed: false,
        width: innerW,
        yOffset: 0.068,
        segments: 72,
        polyLevel: 'inner',
        isCore: true,
        points: config.roads.kornhausBachPoints.map(([x, z]) => [x, z])
      },
      {
        id: 'autokinoSpur',
        name: 'Autokino-Abzweiger',
        closed: false,
        width: config.spurRoadWidth,
        yOffset: 0.062,
        segments: 36,
        polyLevel: 'inner',
        isCore: true,
        points: config.roads.autokinoSpurPoints.map(([x, z]) => [x, z])
      },
      {
        id: 'wilhelmshoehe',
        name: 'Wilhelmshöhe-Bergstraße',
        closed: false,
        width: 8.8,
        yOffset: 0.14,
        segments: 96,
        polyLevel: 'inner',
        isCore: true,
        points: (config.roads.wilhelmshoeheRoadPoints || [[18, -134], [44, -225], [84, -206]]).map(([x, z]) => [x, z])
      }
    ];
  }

  let roadDefs = createDefaultRoadDefs();
  let curvesById = {};
  let roadSegments = [];
  let customCounter = 1;
  let terrainHeightFn = null;

  let waterMesh = null;
  const bridgesContainer = new THREE.Group();
  bridgesContainer.name = 'Stadtbach_Bridges';
  group.add(bridgesContainer);

  const stadtbachCurve = new THREE.CatmullRomCurve3(toVec3(config.stadtbach.points), false, 'centripetal', 0.5);
  const waterMat = new THREE.MeshStandardMaterial({
    color: config.colors.stadtbachWater,
    roughness: 0.28,
    metalness: 0.14,
    transparent: true,
    opacity: 0.68,
    depthWrite: false
  });
  const bridgeMat = new THREE.MeshStandardMaterial({
    color: '#A67C52',
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: '#785538',
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });

  function rebuildStadtbach() {
    if (waterMesh) {
      group.remove(waterMesh);
      waterMesh.geometry.dispose();
      waterMesh = null;
    }
    while (bridgesContainer.children.length > 0) {
      bridgesContainer.remove(bridgesContainer.children[0]);
    }

    const useTerrainWater = Boolean(config.useGeodataMode && terrainHeightFn);
    const waterGeo = buildRibbonGeometry(
      stadtbachCurve,
      config.stadtbach.width + 2.2,
      84,
      false,
      20,
      useTerrainWater ? terrainHeightFn : null,
      useTerrainWater ? 0.65 : 0
    );
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = useTerrainWater ? 0 : -1.65;
    waterMesh.receiveShadow = true;
    waterMesh.name = 'Stadtbach_Water';
    group.add(waterMesh);

    [0.34, 0.7].forEach((t) => {
      const p = stadtbachCurve.getPointAt(t);
      const tan = stadtbachCurve.getTangentAt(t);
      const angle = Math.atan2(tan.x, tan.z);
      const baseH = useTerrainWater ? terrainHeightFn(p.x, p.z) + 2.1 : 0;
      const bGroup = new THREE.Group();
      bGroup.position.set(p.x, baseH, p.z);
      bGroup.rotation.y = angle;

      const spanW = config.stadtbach.width + 9.0;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.32, 3.6), bridgeMat);
      deck.position.y = 0.85;
      deck.castShadow = true;
      deck.receiveShadow = true;
      bGroup.add(deck);

      [-1.65, 1.65].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.65, 0.16), railMat);
        rail.position.set(0, 1.32, rz);
        rail.castShadow = true;
        bGroup.add(rail);
      });
      [-spanW * 0.45, spanW * 0.45].forEach((px) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.2, 3.2), railMat);
        post.position.set(px, -0.75, 0);
        bGroup.add(post);
      });

      bridgesContainer.add(bGroup);
    });
  }

  function setHeightSampler(fn) {
    terrainHeightFn = typeof fn === 'function' ? fn : null;
    rebuild();
    rebuildStadtbach();
  }

  function disposeRoadsContainer() {
    while (roadsContainer.children.length > 0) {
      const child = roadsContainer.children[0];
      roadsContainer.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
  }

  /**
   * Baut alle Straßen-Meshes (3D-Terrain-angepasst!), Einmündungen & Abstandssegmente
   * in < 2 ms neu auf (wird live beim Straßenbau & Terrain-Sculpting aufgerufen!).
   */
  function rebuild() {
    disposeRoadsContainer();
    curvesById = {};
    roadSegments = [];

    roadDefs.forEach((def, idx) => {
      if (!def.points || def.points.length < (def.closed ? 3 : 2)) return;
      const curve = new THREE.CatmullRomCurve3(toVec3(def.points), Boolean(def.closed), 'centripetal', 0.5);
      curvesById[def.id] = curve;

      const segCount = def.segments || Math.max(48, def.points.length * 16);
      const yLift = def.yOffset !== undefined ? def.yOffset : 0.09 + (idx % 4) * 0.008;
      const geo = buildRibbonGeometry(curve, def.width, segCount, Boolean(def.closed), 15, terrainHeightFn, yLift);
      const mat = def.polyLevel === 'ring' ? roadMatRing : (def.polyLevel === 'markt' ? roadMatMarkt : roadMatInner);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.name = `Road_${def.id}`;
      roadsContainer.add(mesh);

      const sampleCount = def.closed ? 136 : Math.max(32, def.points.length * 12);
      roadSegments.push(...sampleCurveSegments(curve, def.width / 2, sampleCount, Boolean(def.closed)));

      // Saubere runde Asphalt-Einmündung an flachen Anschlussstellen (Start/Ende)
      if (!def.closed) {
        const startPt = def.points[0];
        const endPt = def.points[def.points.length - 1];
        [startPt, endPt].forEach((pt, eIdx) => {
          const baseH = terrainHeightFn ? terrainHeightFn(pt[0], pt[1]) : 0;
          const slopeX = terrainHeightFn ? Math.abs(terrainHeightFn(pt[0] + 3, pt[1]) - terrainHeightFn(pt[0] - 3, pt[1])) : 0;
          const slopeZ = terrainHeightFn ? Math.abs(terrainHeightFn(pt[0], pt[1] + 3) - terrainHeightFn(pt[0], pt[1] - 3)) : 0;
          // Nur auf weitgehend flachen Kreuzungen eine flache Scheibe setzen (am Berghang keine steife Platte)
          if (slopeX < 0.45 && slopeZ < 0.45) {
            const disc = new THREE.Mesh(new THREE.CircleGeometry(def.width * 0.62, 20), junctionAsphaltMat);
            disc.rotation.x = -Math.PI / 2;
            disc.position.set(pt[0], baseH + 0.138, pt[1]);
            disc.receiveShadow = true;
            disc.name = `Road_Junction_${def.id}_${eIdx}`;
            roadsContainer.add(disc);
          }
        });
      }
    });
  }

  // Initialer Aufbau (ohne Terrain; wird nach Terrain-Erstellung sofort neu gedrapt)
  rebuild();
  rebuildStadtbach();

  const bachSegments = sampleCurveSegments(stadtbachCurve, (config.stadtbach.width + 2.4) / 2, 60);

  // =========================================================================
  // HILFSFUNKTIONEN FÜR DEN STRASSENBAU-EDITOR
  // =========================================================================
  function getRoadDefs() {
    return roadDefs;
  }

  function getRoadDef(id) {
    return roadDefs.find((r) => r.id === id) || null;
  }

  function addCustomRoad(centerX, centerZ) {
    const id = `custom_road_${customCounter++}`;
    const def = {
      id,
      name: `Eigene Straße #${customCounter - 1}`,
      closed: false,
      width: 9.5,
      yOffset: 0.078,
      segments: 56,
      polyLevel: 'inner',
      isCore: false,
      points: [
        [Number((centerX - 24).toFixed(1)), Number(centerZ.toFixed(1))],
        [Number(centerX.toFixed(1)), Number(centerZ.toFixed(1))],
        [Number((centerX + 24).toFixed(1)), Number(centerZ.toFixed(1))]
      ]
    };
    roadDefs.push(def);
    rebuild();
    return def;
  }

  function removeCustomRoad(id) {
    const idx = roadDefs.findIndex((r) => r.id === id && !r.isCore);
    if (idx === -1) return false;
    roadDefs.splice(idx, 1);
    rebuild();
    return true;
  }

  /**
   * Fügt einen neuen Stützpunkt sauber in das nächstgelegene Segment einer Straße ein
   * (oder hängt ihn ans Ende an, falls er deutlich jenseits des Endpunkts liegt).
   */
  function insertRoadPoint(roadId, x, z) {
    const def = getRoadDef(roadId);
    if (!def || def.points.length < 2) return -1;

    const pts = def.points;
    let bestIdx = pts.length;
    let bestDistSq = Infinity;

    const segCount = def.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dSq = pointToSegmentDistSq(x, z, a[0], a[1], b[0], b[1]);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i + 1;
      }
    }

    // Bei offenen Straßen: wenn der Klick näher am Endpunkt-Fortgang liegt, sauber anhängen
    if (!def.closed) {
      const last = pts[pts.length - 1];
      const dLastSq = (x - last[0]) * (x - last[0]) + (z - last[1]) * (z - last[1]);
      if (dLastSq <= bestDistSq * 1.15 && bestIdx === pts.length - 1) {
        bestIdx = pts.length;
      }
    }

    pts.splice(bestIdx, 0, [Number(x.toFixed(2)), Number(z.toFixed(2))]);
    rebuild();
    return bestIdx;
  }

  function removeRoadPoint(roadId, pointIndex) {
    const def = getRoadDef(roadId);
    if (!def) return false;
    const minPts = def.closed ? 3 : 2;
    if (def.points.length <= minPts) return false;
    if (pointIndex < 0 || pointIndex >= def.points.length) return false;
    def.points.splice(pointIndex, 1);
    rebuild();
    return true;
  }

  function resetRoadsToDefault() {
    roadDefs = createDefaultRoadDefs();
    customCounter = 1;
    rebuild();
  }

  function serializeRoads() {
    return roadDefs.map((d) => ({
      id: d.id,
      name: d.name,
      closed: Boolean(d.closed),
      width: Number(d.width.toFixed(2)),
      isCore: Boolean(d.isCore),
      points: d.points.map(([x, z]) => [Number(x.toFixed(2)), Number(z.toFixed(2))])
    }));
  }

  function loadSerializedRoads(serialized) {
    if (!Array.isArray(serialized) || serialized.length === 0) return false;
    const next = [];
    serialized.forEach((item, idx) => {
      if (!item || typeof item.id !== 'string' || !Array.isArray(item.points)) return;
      const pts = item.points
        .filter((p) => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number')
        .map(([x, z]) => [x, z]);
      if (pts.length < (item.closed ? 3 : 2)) return;

      const isRing = item.id === 'ring';
      const isMarkt = item.id === 'marktstrasse';
      next.push({
        id: item.id,
        name: item.name || item.id,
        closed: Boolean(item.closed),
        width: typeof item.width === 'number' ? item.width : 10,
        yOffset: isRing ? 0.11 : (isMarkt ? 0.085 : 0.068 + (idx % 3) * 0.004),
        segments: isRing ? 180 : Math.max(48, pts.length * 12),
        polyLevel: isRing ? 'ring' : (isMarkt ? 'markt' : 'inner'),
        isCore: Boolean(item.isCore),
        points: pts
      });
    });

    if (next.length === 0) return false;
    roadDefs = next;
    rebuild();
    return true;
  }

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
    get ringCurve() {
      return curvesById.ring;
    },
    get marktstrasseCurve() {
      return curvesById.marktstrasse;
    },
    get kornhausBachCurve() {
      return curvesById.kornhausBach;
    },
    get autokinoSpurCurve() {
      return curvesById.autokinoSpur;
    },
    stadtbachCurve,
    getCurveById: (id) => curvesById[id] || null,
    getRoadDefs,
    getRoadDef,
    addCustomRoad,
    removeCustomRoad,
    insertRoadPoint,
    removeRoadPoint,
    resetRoadsToDefault,
    serializeRoads,
    loadSerializedRoads,
    setHeightSampler,
    rebuild,
    distanceToRoadEdge,
    isOnRoad,
    distanceToBachEdge
  };
}
