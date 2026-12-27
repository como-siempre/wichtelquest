import * as THREE from 'three';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Einheitliches, live-modellierbares 3D-Heightmap-Terrain für „Spielzeug-Leutkirch“.
 *
 * Enthält von Haus aus:
 * - Leicht ansteigenden Gänsbühl
 * - Eingeschnittenes Bachbett für den Stadtbach
 * - Befahrbaren Festberg „Wilhelmshöhe“ im Nordosten
 *
 * Unterstützt Live-Sculpting im Editor (Anheben, Gruben/Absenken, Glätten, Einebnen)
 * inkl. Vertex-Farbverlauf (Talwiese, sandiges Bachbett/Gruben, Bergwiese) und JSON-Persistenz.
 */
export function createTerrainSystem({ config, stadtbachDistFn, geodataTerrain = null }) {
  const SIZE_X = geodataTerrain ? geodataTerrain.sizeX : 680;
  const SIZE_Z = geodataTerrain ? geodataTerrain.sizeZ : 680;
  const CENTER_X = geodataTerrain ? geodataTerrain.centerX : -15;
  const CENTER_Z = geodataTerrain ? geodataTerrain.centerZ : -35;
  const SEG_X = geodataTerrain ? geodataTerrain.segX : 160;
  const SEG_Z = geodataTerrain ? geodataTerrain.segZ : 160;

  const cols = SEG_X + 1;
  const rows = SEG_Z + 1;
  const minX = CENTER_X - SIZE_X / 2;
  const minZ = CENTER_Z - SIZE_Z / 2;
  const cellX = SIZE_X / SEG_X;
  const cellZ = SIZE_Z / SEG_Z;

  const baseHeights = new Float32Array(cols * rows);
  const heights = new Float32Array(cols * rows);
  const riverCarve = new Float32Array(cols * rows); // Dynamisch eingeschnittene Bachbetten (separat von manuellem Sculpting!)
  const lakeBedMask = new Float32Array(cols * rows); // Sandig-steinige Seebecken (Stadtweiher, Repsweiher, Ochsenweiher, Krahofweiher)

  if (geodataTerrain && Array.isArray(geodataTerrain.lakes) && geodataTerrain.lakes.length > 0) {
    const ptInPoly = (px, pz, poly) => {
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
    };
    geodataTerrain.lakes.forEach((lk) => {
      if (!Array.isArray(lk.points) || lk.points.length < 3) return;
      let lx0 = Infinity;
      let lx1 = -Infinity;
      let lz0 = Infinity;
      let lz1 = -Infinity;
      lk.points.forEach(([x, z]) => {
        if (x < lx0) lx0 = x;
        if (x > lx1) lx1 = x;
        if (z < lz0) lz0 = z;
        if (z > lz1) lz1 = z;
      });
      const c0 = Math.max(0, Math.floor((lx0 - 12 - minX) / cellX));
      const c1 = Math.min(cols - 1, Math.ceil((lx1 + 12 - minX) / cellX));
      const r0 = Math.max(0, Math.floor((lz0 - 12 - minZ) / cellZ));
      const r1 = Math.min(rows - 1, Math.ceil((lz1 + 12 - minZ) / cellZ));
      for (let r = r0; r <= r1; r++) {
        const wz = minZ + r * cellZ;
        for (let c = c0; c <= c1; c++) {
          const wx = minX + c * cellX;
          if (ptInPoly(wx, wz, lk.points)) {
            lakeBedMask[r * cols + c] = 1.0;
          }
        }
      }
    });
  }

  const gs = config.gaensbuehlSlope;
  const wh = config.wilhelmshoehe;

  function computeInitialHeight(x, z) {
    let h = 0;

    // 1. Leicht ansteigender Gänsbühl
    const dxG = Math.abs(x - gs.centerX);
    if (dxG < gs.halfWidth + gs.fadeMargin && z < gs.zBottom && z > gs.zTop - 24) {
      const xW = 1 - smoothstep(gs.halfWidth - 3, gs.halfWidth + gs.fadeMargin, dxG);
      const zW = z >= gs.zTop
        ? smoothstep(gs.zBottom, gs.zTop, z)
        : 1 - smoothstep(gs.zTop, gs.zTop - 24, z);
      h += gs.maxHeight * xW * zW;
    }

    // 2. Wilhelmshöhe (großer bewaldeter Berg im Norden/Nordosten – befahrbar!)
    const nx = (x - wh.centerX) / wh.radiusX;
    const nz = (z - wh.centerZ) / wh.radiusZ;
    const rSq = nx * nx + nz * nz;
    if (rSq < 1) {
      const dome = Math.pow(1 - rSq, 1.5);
      const plateau = rSq < 0.045 ? (1 - (0.045 - rSq) * 1.4) : 1.0;
      const ridge = 1 + 0.08 * Math.sin(nx * 2.8) * Math.cos(nz * 2.1);
      h += Math.max(0, wh.height * dome * plateau * ridge);
    }

    return h;
  }

  if (geodataTerrain && geodataTerrain.heightsCmB64) {
    const bin = atob(geodataTerrain.heightsCmB64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const cmArr = new Int16Array(bytes.buffer);
    const len = Math.min(cmArr.length, cols * rows);
    for (let i = 0; i < len; i++) {
      const h = cmArr[i] * 0.01;
      baseHeights[i] = h;
      heights[i] = h;
    }
  } else {
    for (let r = 0; r < rows; r++) {
      const wz = minZ + r * cellZ;
      for (let c = 0; c < cols; c++) {
        const wx = minX + c * cellX;
        const idx = r * cols + c;
        const h = computeInitialHeight(wx, wz);
        baseHeights[idx] = h;
        heights[idx] = h;
      }
    }
  }

  // Three.js Terrain-Mesh mit Vertex-Farben für klare 3D-Lesbarkeit (Gruben, Bachbett, Berg)
  const geo = new THREE.PlaneGeometry(SIZE_X, SIZE_Z, SEG_X, SEG_Z);
  geo.rotateX(-Math.PI / 2);

  const vertCount = geo.attributes.position.count;
  const colorArr = new Float32Array(vertCount * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));

  const cGrass = new THREE.Color(config.colors.groundGrass);
  const cMountain = new THREE.Color(config.colors.wilhelmshoeheGrass);
  const cSummit = new THREE.Color('#95B263');
  const cPitSoil = new THREE.Color('#B4A486');
  const cDeepBed = new THREE.Color('#8E826E');
  const cSnow = new THREE.Color('#EEF3F8');
  const cSnowShadow = new THREE.Color('#DCE5EF');
  const cTmp = new THREE.Color();
  let snowAmount = 0;

  function updateVertexColors() {
    const col = geo.attributes.color;

    for (let r = 0; r < rows; r++) {
      const wz = minZ + r * cellZ;
      for (let c = 0; c < cols; c++) {
        const wx = minX + c * cellX;
        const idx = r * cols + c;
        const h = heights[idx];
        const rc = riverCarve[idx];
        const lbm = lakeBedMask[idx];

        if (lbm > 0.05) {
          // Eingemodelliertes Seebecken (Stadtweiher, Repsweiher, Ochsenweiher, Krahofweiher)
          cTmp.copy(cPitSoil).lerp(cDeepBed, 0.45 * lbm);
        } else if (rc < -0.15) {
          // Dynamisch eingeschnittenes Bachbett: sandig-steiniges Ufer & Bett
          const t = Math.min(1, Math.abs(rc) / 1.9);
          cTmp.copy(cGrass).lerp(cPitSoil, Math.min(1, t * 1.05));
          if (rc < -1.8) {
            cTmp.lerp(cDeepBed, Math.min(1, (-rc - 1.8) / 2.2));
          }
        } else if (h < (geodataTerrain ? -2.2 : -0.15)) {
          // Manuelle Gruben: sandig-steinige Böschungsfarbe
          const baseThr = geodataTerrain ? -2.2 : -0.15;
          const t = Math.min(1, Math.abs(h - baseThr) / 2.6);
          cTmp.copy(cGrass).lerp(cPitSoil, Math.min(1, t * 0.95));
          if (h < baseThr - 2.4) {
            cTmp.lerp(cDeepBed, Math.min(1, (baseThr - 2.4 - h) / 4.0));
          }
        } else if (h > 4.0) {
          // Berghänge (Wilhelmshöhe / echte DGM1-Höhenstufen): sattes Hügelgrün -> sonniges Gipfelgrün
          const t = Math.min(1, (h - 4.0) / 28.0);
          cTmp.copy(cGrass).lerp(cMountain, t);
          if (h > 36.0) {
            cTmp.lerp(cSummit, Math.min(1, (h - 36.0) / 28.0));
          }
        } else {
          cTmp.copy(cGrass);
        }

        if (snowAmount > 0.001) {
          const patch = 0.5 + 0.5 * Math.sin(wx * 0.022 + Math.cos(wz * 0.019) * 1.4) * Math.cos(wz * 0.024);
          const heightBoost = h > 6 ? Math.min(0.24, (h - 6) / 70) : 0;
          const bedFactor = lbm > 0.05 ? 0.12 : (rc < -0.5 ? 0.28 : 1.0);
          const patchSnow = THREE.MathUtils.clamp(
            snowAmount * (0.68 + 0.34 * patch + heightBoost) * bedFactor,
            0,
            0.94
          );
          cTmp.lerp(patch > 0.55 ? cSnow : cSnowShadow, patchSnow);
        }

        col.setXYZ(idx, cTmp.r, cTmp.g, cTmp.b);
      }
    }

    col.needsUpdate = true;
  }

  function setSnowAmount(amount) {
    const clamped = Math.max(0, Math.min(1, Number(amount) || 0));
    if (Math.abs(clamped - snowAmount) <= 0.004 && !(clamped === 0 && snowAmount !== 0) && !(clamped === 1 && snowAmount !== 1)) {
      return;
    }
    snowAmount = clamped;
    updateVertexColors();
  }

  function syncGeometryFromHeights() {
    const pos = geo.attributes.position;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        pos.setY(idx, heights[idx]);
      }
    }
    pos.needsUpdate = true;
    updateVertexColors();
    geo.computeVertexNormals();
  }

  /**
   * Schneidet alle aktiven Bachläufe (Eschach, Stadtbach, eigene Bäche) live & reversibel
   * als sanftes 3D-Bachbett ins Terrain ein. Beim Verschieben oder Löschen eines Bachs
   * heilt das alte Bett automatisch wieder auf die ursprüngliche Geländehöhe zurück!
   */
  function updateRiverCarve(sampleBachFn) {
    if (typeof sampleBachFn !== 'function') return;
    const bankSlopeWidth = 6.2;
    const rbX = -56.2;
    const rbZ = -186.0;

    for (let r = 0; r < rows; r++) {
      const wz = minZ + r * cellZ;
      for (let c = 0; c < cols; c++) {
        const wx = minX + c * cellX;
        const idx = r * cols + c;

        const uncarved = heights[idx] - riverCarve[idx];

        let newCarve = 0;
        const skipRoundabout = Boolean(geodataTerrain) && Math.hypot(wx - rbX, wz - rbZ) < 16.5;
        if (!skipRoundabout) {
          const info = sampleBachFn(wx, wz);
          const dEdge = typeof info === 'number' ? info : (info ? info.dist : Infinity);
          const depth = typeof info === 'number' ? 2.25 : (info && typeof info.depth === 'number' ? info.depth : 2.15);
          if (dEdge < bankSlopeWidth) {
            const t = 1 - smoothstep(-1.0, bankSlopeWidth, dEdge);
            newCarve = -depth * t;
          }
        }

        riverCarve[idx] = newCarve;
        heights[idx] = uncarved + newCarve;
      }
    }
    syncGeometryFromHeights();
  }

  if (typeof stadtbachDistFn === 'function') {
    updateRiverCarve(stadtbachDistFn);
  } else {
    syncGeometryFromHeights();
  }

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness,
    flatShading: false
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(CENTER_X, 0, CENTER_Z);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.name = 'Leutkirch_3DTerrain';

  // Äußerer Horizont-Rahmen aus 4 separaten Streifen (garantiert 100 % offen über dem 3D-Terrain!)
  const outerMat = new THREE.MeshStandardMaterial({
    color: config.colors.groundGrass,
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const outerGroup = new THREE.Group();
  outerGroup.name = 'Leutkirch_OuterGround';
  const skirtW = geodataTerrain && geodataTerrain.sizeX > 1500 ? 1500 : 700;
  const fullSpan = SIZE_X + skirtW * 2;
  const strips = [
    // Nord- & Süd-Streifen
    { w: fullSpan, d: skirtW, x: CENTER_X, z: CENTER_Z - SIZE_Z / 2 - skirtW / 2 + 0.5 },
    { w: fullSpan, d: skirtW, x: CENTER_X, z: CENTER_Z + SIZE_Z / 2 + skirtW / 2 - 0.5 },
    // West- & Ost-Streifen
    { w: skirtW, d: SIZE_Z, x: CENTER_X - SIZE_X / 2 - skirtW / 2 + 0.5, z: CENTER_Z },
    { w: skirtW, d: SIZE_Z, x: CENTER_X + SIZE_X / 2 + skirtW / 2 - 0.5, z: CENTER_Z }
  ];
  strips.forEach((s) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.d), outerMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(s.x, -0.02, s.z);
    strip.receiveShadow = true;
    outerGroup.add(strip);
  });

  const group = new THREE.Group();
  group.add(outerGroup);
  group.add(mesh);

  const UP_VEC = new THREE.Vector3(0, 1, 0);

  /**
   * Bilinear interpolierte Geländehöhe an jeder beliebigen Weltposition (x, z).
   */
  function getHeight(x, z) {
    const fx = (x - minX) / cellX;
    const fz = (z - minZ) / cellZ;
    if (fx < 0 || fz < 0 || fx >= SEG_X || fz >= SEG_Z) return 0;

    const c0 = Math.floor(fx);
    const r0 = Math.floor(fz);
    const tx = fx - c0;
    const tz = fz - r0;

    const i00 = r0 * cols + c0;
    const h00 = heights[i00];
    const h10 = heights[i00 + 1];
    const h01 = heights[i00 + cols];
    const h11 = heights[i00 + cols + 1];

    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;
    return h0 + (h1 - h0) * tz;
  }

  function getNormal(x, z) {
    const eps = 0.7;
    const hx1 = getHeight(x + eps, z);
    const hx0 = getHeight(x - eps, z);
    const hz1 = getHeight(x, z + eps);
    const hz0 = getHeight(x, z - eps);
    const dx = (hx1 - hx0) / (2 * eps);
    const dz = (hz1 - hz0) / (2 * eps);
    if (Math.abs(dx) < 1e-4 && Math.abs(dz) < 1e-4) return UP_VEC;
    return new THREE.Vector3(-dx, 1, -dz).normalize();
  }

  /**
   * Wendet einen 3D-Terrain-Pinsel live auf die Heightmap an:
   * - 'raise':   Anheben (Hügel / Berg bauen)
   * - 'lower':   Absenken (Gruben / Bachbett graben)
   * - 'smooth':  Weichzeichnen / Glätten
   * - 'flatten': Einebnen auf targetHeight
   */
  function applyBrush({ tool, worldX, worldZ, radius = 22, strength = 10, dt = 0.016, targetHeight = 0 }) {
    const minC = Math.max(1, Math.floor((worldX - radius - minX) / cellX));
    const maxC = Math.min(cols - 2, Math.ceil((worldX + radius - minX) / cellX));
    const minR = Math.max(1, Math.floor((worldZ - radius - minZ) / cellZ));
    const maxR = Math.min(rows - 2, Math.ceil((worldZ + radius - minZ) / cellZ));

    if (minC > maxC || minR > maxR) return false;

    const rSqMax = radius * radius;
    let changed = false;

    // Kopie für Glätten, damit es symmetrisch bleibt
    let snapshot = null;
    if (tool === 'smooth') {
      snapshot = heights.slice();
    }

    for (let r = minR; r <= maxR; r++) {
      const wz = minZ + r * cellZ;
      const dz = wz - worldZ;
      for (let c = minC; c <= maxC; c++) {
        const wx = minX + c * cellX;
        const dx = wx - worldX;
        const dSq = dx * dx + dz * dz;
        if (dSq >= rSqMax) continue;

        const dNorm = Math.sqrt(dSq) / radius;
        const falloff = Math.pow(Math.cos(dNorm * Math.PI * 0.5), 1.6);
        const idx = r * cols + c;

        if (tool === 'raise') {
          heights[idx] = Math.min(95, heights[idx] + strength * falloff * dt);
          changed = true;
        } else if (tool === 'lower') {
          heights[idx] = Math.max(-18, heights[idx] - strength * falloff * dt);
          changed = true;
        } else if (tool === 'flatten') {
          const blend = Math.min(1, strength * 0.45 * falloff * dt);
          heights[idx] += (targetHeight - heights[idx]) * blend;
          changed = true;
        } else if (tool === 'smooth' && snapshot) {
          const avg =
            (snapshot[idx] * 4 +
              snapshot[idx - 1] +
              snapshot[idx + 1] +
              snapshot[idx - cols] +
              snapshot[idx + cols]) /
            8;
          const blend = Math.min(1, strength * 0.55 * falloff * dt);
          heights[idx] += (avg - heights[idx]) * blend;
          changed = true;
        }
      }
    }

    if (changed) {
      syncGeometryFromHeights();
    }
    return changed;
  }

  function resetTerrain() {
    for (let i = 0; i < heights.length; i++) {
      heights[i] = baseHeights[i] + riverCarve[i];
    }
    syncGeometryFromHeights();
  }

  /**
   * Kompakter Sparse-Export aller manuell geänderten Terrain-Zellen für map-objects.json
   * (ohne dynamisches Bachbett, damit Bäche separat verschiebbar bleiben).
   */
  function serializeDeltas() {
    const deltas = [];
    for (let i = 0; i < heights.length; i++) {
      const diff = (heights[i] - riverCarve[i]) - baseHeights[i];
      if (Math.abs(diff) > 0.03) {
        deltas.push([i, Number(diff.toFixed(2))]);
      }
    }
    return deltas;
  }

  function loadDeltas(deltas) {
    for (let i = 0; i < heights.length; i++) {
      heights[i] = baseHeights[i] + riverCarve[i];
    }
    if (Array.isArray(deltas)) {
      for (let i = 0; i < deltas.length; i++) {
        const entry = deltas[i];
        if (Array.isArray(entry) && typeof entry[0] === 'number' && typeof entry[1] === 'number') {
          const idx = entry[0];
          if (idx >= 0 && idx < heights.length) {
            heights[idx] = THREE.MathUtils.clamp(baseHeights[idx] + entry[1] + riverCarve[idx], -18, 95);
          }
        }
      }
    }
    syncGeometryFromHeights();
  }

  return {
    group,
    mesh,
    getHeight,
    getNormal,
    applyBrush,
    updateRiverCarve,
    resetTerrain,
    serializeDeltas,
    loadDeltas,
    setSnowAmount
  };
}
