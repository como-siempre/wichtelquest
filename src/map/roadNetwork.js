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
    const list = [];
    if (Array.isArray(config.geodataRoads) && config.geodataRoads.length > 0) {
      config.geodataRoads.forEach((rd, idx) => {
        list.push({
          id: rd.id,
          name: rd.name,
          closed: Boolean(rd.closed),
          width: rd.width,
          yOffset: rd.kind === 'main' ? 0.18 : (rd.kind === 'mountain' ? 0.21 : 0.16 + (idx % 3) * 0.005),
          segments: rd.closed ? 220 : Math.max(72, rd.points.length * 24),
          polyLevel: rd.kind === 'main' ? 'ring' : (rd.kind === 'inner' ? 'markt' : 'inner'),
          isCore: true,
          isWater: false,
          points: rd.points.map(([x, z]) => [x, z])
        });
      });
    } else {
      const innerW = config.innerRoadWidth || 9.8;
      list.push(
        {
          id: 'ring',
          name: 'Altstadt-Ring (Untere Grabenstr.)',
          closed: true,
          width: config.roadWidth,
          yOffset: 0.11,
          segments: 180,
          polyLevel: 'ring',
          isCore: true,
          isWater: false,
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
          isWater: false,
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
          isWater: false,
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
          isWater: false,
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
          isWater: false,
          points: (config.roads.wilhelmshoeheRoadPoints || [[18, -134], [44, -225], [84, -206]]).map(([x, z]) => [x, z])
        }
      );
    }

    // Ausgewählte DTK10-Fließgewässer (komplette Eschach + Stadtweiher-Abfluss) als live editierbare Wasser-Splines!
    if (Array.isArray(config.geodataStreams) && config.geodataStreams.length > 0) {
      config.geodataStreams.forEach((st) => {
        if (!st || !Array.isArray(st.points) || st.points.length < 2) return;
        list.push({
          id: st.id,
          name: st.name || st.id,
          closed: false,
          width: typeof st.width === 'number' ? st.width : 5.2,
          carveDepth: typeof st.carveDepth === 'number' ? st.carveDepth : 2.15,
          yOffset: 0.68,
          segments: Math.max(80, st.points.length * 10),
          polyLevel: 'water',
          isCore: true,
          isWater: true,
          points: st.points.map(([x, z]) => [x, z])
        });
      });
    } else if (config.stadtbach && Array.isArray(config.stadtbach.points) && config.stadtbach.points.length >= 2) {
      list.push({
        id: 'stadtbach',
        name: '💧 Eschach / Stadtbach',
        closed: false,
        width: config.stadtbach.width || 5.5,
        carveDepth: 2.15,
        yOffset: 0.68,
        segments: 96,
        polyLevel: 'water',
        isCore: true,
        isWater: true,
        points: config.stadtbach.points.map(([x, z]) => [x, z])
      });
    }
    return list;
  }

  let roadDefs = createDefaultRoadDefs();
  let curvesById = {};
  let roadSegments = [];
  let bachSegments = [];
  let roadBridges = [];
  let roundaboutExclusions = [];
  let bachBBox = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  let customCounter = 1;
  let customStreamCounter = 1;
  let terrainHeightFn = null;

  const bridgesContainer = new THREE.Group();
  bridgesContainer.name = 'Auto_Road_Bridges';
  group.add(bridgesContainer);

  const waterMat = new THREE.MeshStandardMaterial({
    color: config.colors.stadtbachWater,
    roughness: 0.28,
    metalness: 0.14,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });

  const bridgeDeckAsphaltMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness,
    polygonOffset: true,
    polygonOffsetFactor: -7,
    polygonOffsetUnits: -7
  });
  const bridgeConcreteMat = new THREE.MeshStandardMaterial({
    color: '#C7C4BC',
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const bridgeGirderMat = new THREE.MeshStandardMaterial({
    color: '#DAD7CF',
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const bridgeAbutmentMat = new THREE.MeshStandardMaterial({
    color: '#B5B2AA',
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const bridgeCurbMat = new THREE.MeshStandardMaterial({
    color: '#DFDCD4',
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const bridgeRailMat = new THREE.MeshStandardMaterial({
    color: '#3D454F',
    roughness: 0.62,
    metalness: 0.28
  });

  function smoothstep01(t) {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  function segmentIntersect2D(ax, az, bx, bz, cx, cz, dx, dz) {
    const rdx = bx - ax;
    const rdz = bz - az;
    const sdx = dx - cx;
    const sdz = dz - cz;
    const denom = rdx * sdz - rdz * sdx;
    if (Math.abs(denom) < 1e-6) return null;
    const t = ((cx - ax) * sdz - (cz - az) * sdx) / denom;
    const u = ((cx - ax) * rdz - (cz - az) * rdx) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return { x: ax + t * rdx, z: az + t * rdz, t, u };
    }
    return null;
  }

  /**
   * Erzeugt automatisch überall dort eine befahrbare, straßenbreite Beton-Asphalt-Brücke
   * („aus einem Guss“ mit der kreuzenden Straße), wo eine Straße einen Wasserlauf schneidet.
   * Ersetzt die früheren Holzfußgängerbrücken vollständig.
   */
  function rebuildRoadBridges() {
    while (bridgesContainer.children.length > 0) {
      const child = bridgesContainer.children[0];
      bridgesContainer.remove(child);
      child.traverse((c) => {
        if (c.isMesh && c.geometry) c.geometry.dispose();
      });
    }
    roadBridges = [];
    if (roadSegments.length === 0 || bachSegments.length === 0) return;

    const rawHits = [];
    for (let i = 0; i < roadSegments.length; i++) {
      const rs = roadSegments[i];
      const rLen = Math.hypot(rs.bx - rs.ax, rs.bz - rs.az);
      if (rLen < 0.01) continue;
      const rtx = (rs.bx - rs.ax) / rLen;
      const rtz = (rs.bz - rs.az) / rLen;
      for (let j = 0; j < bachSegments.length; j++) {
        const bs = bachSegments[j];
        const hit = segmentIntersect2D(rs.ax, rs.az, rs.bx, rs.bz, bs.ax, bs.az, bs.bx, bs.bz);
        if (!hit) continue;
        const bLen = Math.hypot(bs.bx - bs.ax, bs.bz - bs.az) || 1;
        const btx = (bs.bx - bs.ax) / bLen;
        const btz = (bs.bz - bs.az) / bLen;
        const sinAng = Math.abs(rtx * btz - rtz * btx);
        // Flache Streif-Treffer (parallel am Ufer) filtern
        if (sinAng < 0.28) continue;
        rawHits.push({
          x: hit.x,
          z: hit.z,
          roadId: rs.roadId,
          tx: rtx,
          tz: rtz,
          halfW: rs.halfWidth,
          surfaceLift: typeof rs.surfaceLift === 'number' ? rs.surfaceLift : 0.2,
          waterW: bs.halfWidth * 2,
          sinAng
        });
      }
    }

    // Nahe Schnittpunkte auf derselben Straße (< 22 m) zu je einer Brücke zusammenfassen
    const clusters = [];
    for (let i = 0; i < rawHits.length; i++) {
      const h = rawHits[i];
      let target = null;
      for (let k = 0; k < clusters.length; k++) {
        const cl = clusters[k];
        if (cl.roadId === h.roadId && Math.hypot(cl.x - h.x, cl.z - h.z) < 22.0) {
          target = cl;
          break;
        }
      }
      if (!target) {
        clusters.push({ ...h, count: 1 });
      } else {
        target.x = (target.x * target.count + h.x) / (target.count + 1);
        target.z = (target.z * target.count + h.z) / (target.count + 1);
        target.waterW = Math.max(target.waterW, h.waterW);
        target.sinAng = Math.max(target.sinAng, h.sinAng);
        target.halfW = Math.max(target.halfW, h.halfW);
        target.count += 1;
      }
    }

    const sampleH = terrainHeightFn || (() => 0);

    clusters.forEach((cl) => {
      const W = cl.halfW * 2;
      const tx = cl.tx;
      const tz = cl.tz;

      // Echte, trockene Uferhöhe außerhalb des eingeschnittenen riverCarve-Grabens abtasten!
      const bankProbe = Math.min(24, (cl.waterW * 0.5 + 8.5) / Math.max(0.45, cl.sinAng));
      const hBank1 = sampleH(cl.x - tx * bankProbe, cl.z - tz * bankProbe);
      const hBank2 = sampleH(cl.x + tx * bankProbe, cl.z + tz * bankProbe);
      const hBank1Far = sampleH(cl.x - tx * (bankProbe + 4.0), cl.z - tz * (bankProbe + 4.0));
      const hBank2Far = sampleH(cl.x + tx * (bankProbe + 4.0), cl.z + tz * (bankProbe + 4.0));
      const centerH = sampleH(cl.x, cl.z);
      const waterSurfH = centerH + 0.72;
      const bankTop = Math.max(hBank1, hBank2, hBank1Far, hBank2Far);
      // Bündig/leicht stolz über beiden Uferstraßen UND mind. 1.55 m lichte Höhe über dem Wasserspiegel!
      const deckY = Math.max(bankTop + cl.surfaceLift + 0.14, waterSurfH + 1.55);

      // Asymmetrische Brücken-Halblängen & Rampen (werden bei angrenzenden Kreisverkehren sauber gekürzt!)
      const halfLenBase = Math.min(
        16,
        Math.max((cl.waterW + 8.5) * 0.5, ((cl.waterW + 4.0) / Math.max(0.45, cl.sinAng)) * 0.5)
      );
      let halfLenNeg = halfLenBase;
      let halfLenPos = halfLenBase;
      let rampLenNeg = 6.2;
      let rampLenPos = 6.2;

      for (let ri = 0; ri < roundaboutExclusions.length; ri++) {
        const rb = roundaboutExclusions[ri];
        const dx = rb.x - cl.x;
        const dz = rb.z - cl.z;
        const along = dx * tx + dz * tz;
        const across = Math.abs(-dx * tz + dz * tx);
        if (across < rb.radius + cl.halfW + 1.5) {
          if (along > 0) {
            const maxReach = Math.max(cl.waterW * 0.5 + 1.4, along - rb.radius + 0.6);
            if (halfLenPos > maxReach) {
              halfLenPos = maxReach;
              rampLenPos = Math.min(rampLenPos, 2.2);
            }
          } else if (along < 0) {
            const maxReach = Math.max(cl.waterW * 0.5 + 1.4, -along - rb.radius + 0.6);
            if (halfLenNeg > maxReach) {
              halfLenNeg = maxReach;
              rampLenNeg = Math.min(rampLenNeg, 2.2);
            }
          }
        }
      }

      const spanLen = halfLenNeg + halfLenPos;
      const halfLen = spanLen * 0.5;
      const centerOffset = (halfLenPos - halfLenNeg) * 0.5;
      const deckCenterX = cl.x + tx * centerOffset;
      const deckCenterZ = cl.z + tz * centerOffset;

      roadBridges.push({
        roadId: cl.roadId,
        cx: deckCenterX,
        cz: deckCenterZ,
        tx,
        tz,
        halfLen,
        halfW: cl.halfW,
        deckY,
        rampLenNeg,
        rampLenPos
      });

      const bGroup = new THREE.Group();
      bGroup.name = `Bridge_${cl.roadId}`;
      bGroup.position.set(deckCenterX, 0, deckCenterZ);
      bGroup.rotation.y = Math.atan2(tx, tz);

      // 1. Fahrbahn-Asphaltplatte in exakter Straßenbreite & mit roadTex (wie die Straße!)
      const deckGeo = new THREE.PlaneGeometry(W, spanLen);
      const uvAttr = deckGeo.attributes.uv;
      const tileV = spanLen / 15.0;
      for (let vi = 0; vi < uvAttr.count; vi++) {
        uvAttr.setY(vi, uvAttr.getY(vi) * tileV);
      }
      uvAttr.needsUpdate = true;
      deckGeo.rotateX(-Math.PI / 2);
      const deckAsphalt = new THREE.Mesh(deckGeo, bridgeDeckAsphaltMat);
      deckAsphalt.position.y = deckY + 0.02;
      deckAsphalt.receiveShadow = true;
      bGroup.add(deckAsphalt);

      // 2. Massiver hellgrauer Beton-Überbau & markante Seitenträger darunter
      const slabThickness = 0.68;
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(W + 0.9, slabThickness, spanLen),
        bridgeConcreteMat
      );
      slab.position.y = deckY - slabThickness * 0.5;
      slab.castShadow = true;
      slab.receiveShadow = true;
      bGroup.add(slab);

      const girderX = W * 0.5 + 0.34;
      [-girderX, girderX].forEach((gx) => {
        const girder = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.78, spanLen + 0.2),
          bridgeGirderMat
        );
        girder.position.set(gx, deckY - 0.36, 0);
        girder.castShadow = true;
        girder.receiveShadow = true;
        bGroup.add(girder);
      });

      // 3. Zwei tiefe Beton-Widerlager an den Brückenenden (reichen tief ins Ufer)
      [-(halfLen - 0.8), halfLen - 0.8].forEach((az) => {
        const abutment = new THREE.Mesh(
          new THREE.BoxGeometry(W + 1.1, 3.4, 1.5),
          bridgeAbutmentMat
        );
        abutment.position.set(0, deckY - slabThickness - 1.45, az);
        abutment.castShadow = true;
        abutment.receiveShadow = true;
        bGroup.add(abutment);
      });

      // 4. Klare Beton-Bordsteine & kontraststarke dunkelgraue Metall-Geländer streng AUSSERHALB der Fahrbahn
      const railX = W * 0.5 + 0.34;
      [-railX, railX].forEach((rx) => {
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 0.32, spanLen),
          bridgeCurbMat
        );
        curb.position.set(rx, deckY + 0.16, 0);
        curb.castShadow = true;
        curb.receiveShadow = true;
        bGroup.add(curb);

        const topBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 0.12, spanLen),
          bridgeRailMat
        );
        topBar.position.set(rx, deckY + 1.05, 0);
        topBar.castShadow = true;
        bGroup.add(topBar);

        const midBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.10, 0.08, spanLen),
          bridgeRailMat
        );
        midBar.position.set(rx, deckY + 0.64, 0);
        bGroup.add(midBar);

        const postStep = 2.6;
        const postCount = Math.max(2, Math.round(spanLen / postStep) + 1);
        for (let pi = 0; pi < postCount; pi++) {
          const pz = -halfLen + 0.25 + ((spanLen - 0.5) * pi) / Math.max(1, postCount - 1);
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.15, 0.98, 0.15),
            bridgeRailMat
          );
          post.position.set(rx, deckY + 0.60, pz);
          post.castShadow = true;
          bGroup.add(post);
        }
      });

      // 5. Nahtlose Auffahrtsrampen-Keile an beiden Brückenenden (bündig zur Uferstraße)
      [-1, 1].forEach((dir) => {
        const rLen = dir > 0 ? rampLenPos : rampLenNeg;
        const outerX = deckCenterX + tx * dir * (halfLen + rLen);
        const outerZ = deckCenterZ + tz * dir * (halfLen + rLen);
        const endY = sampleH(outerX, outerZ) + cl.surfaceLift;
        const rGeo = new THREE.BufferGeometry();
        const hw = cl.halfW;
        const zInner = dir * halfLen;
        const zOuter = dir * (halfLen + rLen);
        const verts = dir > 0
          ? new Float32Array([
              -hw, deckY, zInner,  hw, deckY, zInner,  hw, endY, zOuter,
              -hw, deckY, zInner,  hw, endY, zOuter,  -hw, endY, zOuter
            ])
          : new Float32Array([
              -hw, endY, zOuter,  hw, endY, zOuter,  hw, deckY, zInner,
              -hw, endY, zOuter,  hw, deckY, zInner,  -hw, deckY, zInner
            ]);
        const rUvs = new Float32Array([
          0, 0,  1, 0,  1, rLen / 15.0,
          0, 0,  1, rLen / 15.0,  0, rLen / 15.0
        ]);
        rGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
        rGeo.setAttribute('uv', new THREE.BufferAttribute(rUvs, 2));
        rGeo.computeVertexNormals();
        const rMesh = new THREE.Mesh(rGeo, bridgeDeckAsphaltMat);
        rMesh.receiveShadow = true;
        bGroup.add(rMesh);
      });

      bridgesContainer.add(bGroup);
    });
  }

  function setRoundaboutExclusions(list) {
    roundaboutExclusions = Array.isArray(list) ? list : [];
    rebuildRoadBridges();
  }

  function setHeightSampler(fn) {
    terrainHeightFn = typeof fn === 'function' ? fn : null;
    rebuild();
    rebuildRoadBridges();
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
    bachSegments = [];
    bachBBox = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };

    roadDefs.forEach((def, idx) => {
      if (!def.points || def.points.length < (def.closed ? 3 : 2)) return;
      const curve = new THREE.CatmullRomCurve3(toVec3(def.points), Boolean(def.closed), 'centripetal', 0.5);
      curvesById[def.id] = curve;

      if (def.isWater) {
        const segCount = Math.min(340, Math.max(64, def.points.length * 8));
        const waterLift = terrainHeightFn ? 0.72 : -1.65;
        const geo = buildRibbonGeometry(curve, def.width + 2.0, segCount, false, 20, terrainHeightFn, waterLift);
        const mesh = new THREE.Mesh(geo, waterMat);
        mesh.receiveShadow = true;
        mesh.name = `Stream_${def.id}`;
        roadsContainer.add(mesh);

        const sampleCount = Math.min(260, Math.max(48, def.points.length * 6));
        const segs = sampleCurveSegments(curve, (def.width + 1.8) / 2, sampleCount, false);
        const depth = typeof def.carveDepth === 'number' ? def.carveDepth : 2.15;
        segs.forEach((s) => {
          s.depth = depth;
          bachSegments.push(s);
          const pad = s.halfWidth + 10.0;
          const sMinX = Math.min(s.ax, s.bx) - pad;
          const sMaxX = Math.max(s.ax, s.bx) + pad;
          const sMinZ = Math.min(s.az, s.bz) - pad;
          const sMaxZ = Math.max(s.az, s.bz) + pad;
          if (sMinX < bachBBox.minX) bachBBox.minX = sMinX;
          if (sMaxX > bachBBox.maxX) bachBBox.maxX = sMaxX;
          if (sMinZ < bachBBox.minZ) bachBBox.minZ = sMinZ;
          if (sMaxZ > bachBBox.maxZ) bachBBox.maxZ = sMaxZ;
        });
        return;
      }

      const segCount = def.segments || Math.max(48, def.points.length * 16);
      const yLift = def.yOffset !== undefined ? def.yOffset : 0.09 + (idx % 4) * 0.008;
      const geo = buildRibbonGeometry(curve, def.width, segCount, Boolean(def.closed), 15, terrainHeightFn, yLift);
      const mat = def.polyLevel === 'ring' ? roadMatRing : (def.polyLevel === 'markt' ? roadMatMarkt : roadMatInner);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.name = `Road_${def.id}`;
      roadsContainer.add(mesh);

      const sampleCount = def.closed ? 136 : Math.max(32, def.points.length * 12);
      const rSegs = sampleCurveSegments(curve, def.width / 2, sampleCount, Boolean(def.closed));
      const surfaceLift = yLift + 0.02;
      for (let si = 0; si < rSegs.length; si++) {
        rSegs[si].surfaceLift = surfaceLift;
        rSegs[si].roadId = def.id;
        roadSegments.push(rSegs[si]);
      }

      // Saubere runde Asphalt-Einmündung an flachen Anschlussstellen (Start/Ende)
      if (!def.closed) {
        const startPt = def.points[0];
        const endPt = def.points[def.points.length - 1];
        [startPt, endPt].forEach((pt, eIdx) => {
          const baseH = terrainHeightFn ? terrainHeightFn(pt[0], pt[1]) : 0;
          const slopeX = terrainHeightFn ? Math.abs(terrainHeightFn(pt[0] + 3, pt[1]) - terrainHeightFn(pt[0] - 3, pt[1])) : 0;
          const slopeZ = terrainHeightFn ? Math.abs(terrainHeightFn(pt[0], pt[1] + 3) - terrainHeightFn(pt[0], pt[1] - 3)) : 0;
          if (slopeX < 0.45 && slopeZ < 0.45) {
            const disc = new THREE.Mesh(new THREE.CircleGeometry(def.width * 0.62, 20), junctionAsphaltMat);
            disc.rotation.x = -Math.PI / 2;
            disc.position.set(pt[0], baseH + 0.186, pt[1]);
            disc.receiveShadow = true;
            disc.name = `Road_Junction_${def.id}_${eIdx}`;
            roadsContainer.add(disc);
          }
        });
      }
    });

    rebuildRoadBridges();
  }

  // Initialer Aufbau (ohne Terrain; wird nach Terrain-Erstellung sofort neu gedrapt)
  rebuild();

  // =========================================================================
  // HILFSFUNKTIONEN FÜR DEN STRASSENBAU-EDITOR
  // =========================================================================
  function getRoadDefs() {
    return roadDefs;
  }

  function getRoadDef(id) {
    return roadDefs.find((r) => r.id === id) || null;
  }

  function nextUniqueCustomRoadId() {
    while (roadDefs.some((r) => r.id === `custom_road_${customCounter}`)) {
      customCounter++;
    }
    const num = customCounter++;
    return { id: `custom_road_${num}`, num };
  }

  function addCustomRoadFromPoints(points, options = {}) {
    if (!Array.isArray(points) || points.length < 2) return null;
    const pts = points
      .filter((p) => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number' && Number.isFinite(p[0]) && Number.isFinite(p[1]))
      .map(([x, z]) => [Number(x.toFixed(2)), Number(z.toFixed(2))]);
    if (pts.length < 2) return null;

    const { id, num } = nextUniqueCustomRoadId();
    const rawWidth = Number(options.width);
    const width = Number.isFinite(rawWidth) ? THREE.MathUtils.clamp(rawWidth, 3, 18) : 9.5;
    const customName = typeof options.name === 'string' && options.name.trim() ? options.name.trim() : `Eigene Straße #${num}`;
    const closed = Boolean(options.closed) && pts.length >= 3;

    const def = {
      id,
      name: customName,
      closed,
      width,
      yOffset: 0.21,
      segments: Math.max(56, pts.length * 20),
      polyLevel: 'inner',
      isCore: false,
      isWater: false,
      points: pts
    };
    roadDefs.push(def);
    rebuild();
    return def;
  }

  function appendRoadPoint(roadId, x, z) {
    const def = getRoadDef(roadId);
    if (!def || def.closed) return -1;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return -1;
    def.points.push([Number(x.toFixed(2)), Number(z.toFixed(2))]);
    def.segments = Math.max(56, def.points.length * 20);
    rebuild();
    return def.points.length - 1;
  }

  function addCustomRoad(centerX, centerZ) {
    return addCustomRoadFromPoints(
      [
        [centerX - 24, centerZ],
        [centerX, centerZ],
        [centerX + 24, centerZ]
      ],
      { width: 9.5 }
    );
  }

  function addCustomStream(centerX, centerZ) {
    const id = `custom_stream_${customStreamCounter++}`;
    const def = {
      id,
      name: `💧 Eigener Bach #${customStreamCounter - 1}`,
      closed: false,
      width: 5.2,
      carveDepth: 2.15,
      yOffset: 0.68,
      segments: 64,
      polyLevel: 'water',
      isCore: false,
      isWater: true,
      points: [
        [Number((centerX - 28).toFixed(1)), Number(centerZ.toFixed(1))],
        [Number(centerX.toFixed(1)), Number((centerZ + 6).toFixed(1))],
        [Number((centerX + 28).toFixed(1)), Number(centerZ.toFixed(1))]
      ]
    };
    roadDefs.push(def);
    rebuild();
    return def;
  }

  function removeRoad(id) {
    const idx = roadDefs.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    roadDefs.splice(idx, 1);
    rebuild();
    return true;
  }

  function removeCustomRoad(id) {
    return removeRoad(id);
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
    customStreamCounter = 1;
    rebuild();
  }

  function serializeRoads() {
    return roadDefs.map((d) => ({
      id: d.id,
      name: d.name,
      closed: Boolean(d.closed),
      width: Number(d.width.toFixed(2)),
      isCore: Boolean(d.isCore),
      isWater: Boolean(d.isWater),
      carveDepth: d.isWater ? Number((d.carveDepth || 2.15).toFixed(2)) : undefined,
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

      const isWater = Boolean(item.isWater || item.id === 'stadtbach' || item.id.startsWith('custom_stream_'));
      const isRing = item.id === 'ring' || item.id === 'altstadtring';
      const isMarkt = item.id === 'marktstrasse';
      const isMtn = item.id === 'wilhelmshoehe';
      next.push({
        id: item.id,
        name: item.name || item.id,
        closed: isWater ? false : Boolean(item.closed),
        width: typeof item.width === 'number' ? item.width : (isWater ? 5.2 : 10),
        carveDepth: isWater ? (typeof item.carveDepth === 'number' ? item.carveDepth : 2.15) : undefined,
        yOffset: isWater ? 0.68 : (isMtn ? 0.21 : (isRing ? 0.18 : 0.16 + (idx % 3) * 0.005)),
        segments: isRing ? 220 : Math.max(72, pts.length * 24),
        polyLevel: isWater ? 'water' : (isRing ? 'ring' : (isMarkt ? 'markt' : 'inner')),
        isCore: Boolean(item.isCore),
        isWater,
        points: pts
      });
    });

    if (next.length === 0) return false;
    // Falls ein älteres JSON ohne Stadtbach geladen wird, Standard-Stadtbach behalten
    if (!next.some((d) => d.isWater) && config.stadtbach && Array.isArray(config.stadtbach.points)) {
      next.push({
        id: 'stadtbach',
        name: '💧 Eschach / Stadtbach',
        closed: false,
        width: config.stadtbach.width || 5.5,
        carveDepth: 2.15,
        yOffset: 0.68,
        segments: 96,
        polyLevel: 'water',
        isCore: true,
        isWater: true,
        points: config.stadtbach.points.map(([x, z]) => [x, z])
      });
    }
    roadDefs = next;
    let maxCustomRoad = 0;
    let maxCustomStream = 0;
    roadDefs.forEach((d) => {
      const rm = /^custom_road_(\d+)$/.exec(d.id);
      if (rm) maxCustomRoad = Math.max(maxCustomRoad, Number(rm[1]));
      const sm = /^custom_stream_(\d+)$/.exec(d.id);
      if (sm) maxCustomStream = Math.max(maxCustomStream, Number(sm[1]));
    });
    customCounter = Math.max(customCounter, maxCustomRoad + 1);
    customStreamCounter = Math.max(customStreamCounter, maxCustomStream + 1);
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

  function getRoadLiftAt(x, z) {
    let maxLift = 0;
    for (let i = 0; i < roadSegments.length; i++) {
      const s = roadSegments[i];
      const d = Math.sqrt(pointToSegmentDistSq(x, z, s.ax, s.az, s.bx, s.bz)) - s.halfWidth;
      if (d < 1.35) {
        const t = d <= 0.2 ? 1 : Math.max(0, 1 - (d - 0.2) / 1.15);
        const lift = (typeof s.surfaceLift === 'number' ? s.surfaceLift : 0.20) * t;
        if (lift > maxLift) maxLift = lift;
      }
    }
    return maxLift;
  }

  function isOnRoad(x, z, extraMargin = 0) {
    return distanceToRoadEdge(x, z) <= extraMargin;
  }

  function sampleBachCarve(x, z) {
    if (
      bachSegments.length === 0 ||
      x < bachBBox.minX ||
      x > bachBBox.maxX ||
      z < bachBBox.minZ ||
      z > bachBBox.maxZ
    ) {
      return { dist: Infinity, depth: 2.15 };
    }
    let minEdgeDist = Infinity;
    let bestDepth = 2.15;
    for (let i = 0; i < bachSegments.length; i++) {
      const s = bachSegments[i];
      const d = Math.sqrt(pointToSegmentDistSq(x, z, s.ax, s.az, s.bx, s.bz)) - s.halfWidth;
      if (d < minEdgeDist) {
        minEdgeDist = d;
        bestDepth = typeof s.depth === 'number' ? s.depth : 2.15;
      }
    }
    return { dist: minEdgeDist, depth: bestDepth };
  }

  function distanceToBachEdge(x, z) {
    return sampleBachCarve(x, z).dist;
  }

  function getBridgeHeightAt(x, z) {
    if (roadBridges.length === 0) return null;
    const sampleH = terrainHeightFn || (() => 0);
    let best = null;
    for (let i = 0; i < roadBridges.length; i++) {
      const b = roadBridges[i];
      const dx = x - b.cx;
      const dz = z - b.cz;
      const along = dx * b.tx + dz * b.tz;
      const across = -dx * b.tz + dz * b.tx;
      const rLen = along >= 0 ? (b.rampLenPos ?? 6.2) : (b.rampLenNeg ?? 6.2);
      if (Math.abs(along) <= b.halfLen + rLen && Math.abs(across) <= b.halfW + 0.6) {
        let h;
        let onDeck = false;
        if (Math.abs(along) <= b.halfLen) {
          h = b.deckY;
          onDeck = true;
        } else {
          const distFromDeck = Math.abs(along) - b.halfLen;
          const t = smoothstep01(1 - distFromDeck / rLen);
          const base = sampleH(x, z);
          h = base + (b.deckY - base) * t;
        }
        if (!best || h > best.height) {
          best = { height: h, onDeck };
        }
      }
    }
    return best;
  }

  const cRoadBase = new THREE.Color('#FFFFFF');
  const cRoadRain = new THREE.Color('#B4BEC8');
  const cRoadSnow = new THREE.Color('#E6EEF6');
  const cRoadTmp = new THREE.Color();
  const cJuncBase = new THREE.Color(config.colors.roadAsphalt);
  const cJuncRain = new THREE.Color('#2B3138');
  const cJuncSnow = new THREE.Color('#7F8992');
  const cJuncTmp = new THREE.Color();
  const cWaterBase = new THREE.Color(config.colors.stadtbachWater);
  const cWaterTarget = new THREE.Color();

  function setWeatherVisuals({ rain = 0, snow = 0, waterHex = null } = {}) {
    const r = Math.max(0, Math.min(1, rain));
    const s = Math.max(0, Math.min(1, snow));

    const rough = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(config.materials.roughness, 0.30, r),
      0.92,
      s
    );
    const metal = THREE.MathUtils.lerp(config.materials.metalness, 0.22, r) * (1 - s * 0.65);

    cRoadTmp.copy(cRoadBase).lerp(cRoadRain, r).lerp(cRoadSnow, s * 0.65);
    [roadMatRing, roadMatMarkt, roadMatInner, bridgeDeckAsphaltMat].forEach((m) => {
      if (!m) return;
      m.roughness = rough;
      m.metalness = metal;
      m.color.copy(cRoadTmp);
    });

    cJuncTmp.copy(cJuncBase).lerp(cJuncRain, r).lerp(cJuncSnow, s * 0.55);
    junctionAsphaltMat.roughness = rough;
    junctionAsphaltMat.metalness = metal;
    junctionAsphaltMat.color.copy(cJuncTmp);

    if (waterHex) {
      cWaterTarget.set(waterHex);
      waterMat.color.copy(cWaterTarget);
    } else {
      waterMat.color.copy(cWaterBase);
    }
  }

  return {
    group,
    get ringCurve() {
      return curvesById.ring || curvesById.altstadtring;
    },
    get marktstrasseCurve() {
      return curvesById.marktstrasse;
    },
    get kornhausBachCurve() {
      return curvesById.kornhausBach || curvesById.kornhaus_bach;
    },
    get autokinoSpurCurve() {
      return curvesById.autokinoSpur;
    },
    get stadtbachCurve() {
      return curvesById.stadtbach;
    },
    getCurveById: (id) => curvesById[id] || null,
    getRoadDefs,
    getRoadDef,
    addCustomRoad,
    addCustomRoadFromPoints,
    appendRoadPoint,
    addCustomStream,
    removeRoad,
    removeCustomRoad,
    insertRoadPoint,
    removeRoadPoint,
    resetRoadsToDefault,
    serializeRoads,
    loadSerializedRoads,
    setHeightSampler,
    setRoundaboutExclusions,
    rebuild,
    distanceToRoadEdge,
    getRoadLiftAt,
    isOnRoad,
    distanceToBachEdge,
    sampleBachCarve,
    getBridgeHeightAt,
    setWeatherVisuals
  };
}
