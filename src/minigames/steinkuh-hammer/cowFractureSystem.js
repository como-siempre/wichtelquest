import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as CANNON from 'cannon-es';

/**
 * Lädt die bereinigte Low-Poly-Steinkuh (model_low_clean.glb), zerlegt sie per
 * 3D-Voronoi-Clustering in 110 kleinere texturierte 3D-Steinbrocken mit solidem
 * Steinkern, bietet eine exakte 3D-Trefferzone (40 cm um die intakte Kuh) und
 * simuliert die Zerstörung mit Cannon-es Rigid-Body-Physik (20+ Treffer).
 */
export function createCowFractureSystem({
  scene,
  world,
  cowUrl = './model_low_clean.glb',
  cowPosition = new THREE.Vector3(0, 0, -2.4),
  cowTargetHeight = 1.52,
  chunkCount = 110,
  hitZoneMargin = 0.4,
  onProgressChange = null,
  onStrikeFeedback = null,
  onDestroyed = null
}) {
  const root = new THREE.Group();
  root.name = 'DestructibleStoneCow';
  scene.add(root);

  const chunks = [];
  const debrisParticles = [];
  const dustParticles = [];
  let totalChunks = 0;
  let brokenCount = 0;
  let strikeCount = 0;
  let destroyedTriggered = false;
  let isReady = false;

  // Visualisierbarer 3D-Trefferkörper (40 cm um die intakten Brocken)
  const hitZoneMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0.28
  });
  const hitZoneMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), hitZoneMat);
  hitZoneMesh.visible = false;
  scene.add(hitZoneMesh);

  const stoneMat = new CANNON.Material('stone');
  const groundMat = new CANNON.Material('ground');

  world.addContactMaterial(new CANNON.ContactMaterial(stoneMat, groundMat, { friction: 0.68, restitution: 0.22 }));
  world.addContactMaterial(new CANNON.ContactMaterial(stoneMat, stoneMat, { friction: 0.58, restitution: 0.16 }));

  const groundBody = new CANNON.Body({
    mass: 0,
    material: groundMat,
    shape: new CANNON.Plane()
  });
  groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(groundBody);

  // Inneres graues Stein-Material für Bruchflächen/Deckflächen
  const innerStoneMaterial = new THREE.MeshStandardMaterial({
    color: 0x6b7076,
    roughness: 0.94,
    metalness: 0.03,
    flatShading: true
  });
  const exposedCapMaterial = new THREE.MeshStandardMaterial({
    color: 0x747980,
    roughness: 0.95,
    metalness: 0.02,
    flatShading: true
  });

  const rubbleGeo = new THREE.DodecahedronGeometry(0.038, 0);
  const rubbleMat = new THREE.MeshStandardMaterial({
    color: 0x7c8187,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true
  });
  const dustGeo = new THREE.SphereGeometry(0.075, 6, 6);

  let audioCtx = null;
  function playSmashSound(intensity = 1.0, isFinal = false) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;

      const osc = audioCtx.createOscillator();
      const oscGain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165 * (0.9 + Math.random() * 0.2), now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.15);
      oscGain.gain.setValueAtTime(0.28 * intensity, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(oscGain);
      oscGain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.2);

      const clang = audioCtx.createOscillator();
      const clangGain = audioCtx.createGain();
      clang.type = 'sine';
      clang.frequency.setValueAtTime(920 + Math.random() * 180, now);
      clang.frequency.exponentialRampToValueAtTime(520, now + 0.1);
      clangGain.gain.setValueAtTime(0.11 * intensity, now);
      clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      clang.connect(clangGain);
      clangGain.connect(audioCtx.destination);
      clang.start(now);
      clang.stop(now + 0.13);

      const dur = isFinal ? 0.5 : 0.24;
      const sampleRate = audioCtx.sampleRate;
      const buf = audioCtx.createBuffer(1, Math.floor(sampleRate * dur), sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const env = Math.pow(1 - i / data.length, 2.0);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const noise = audioCtx.createBufferSource();
      noise.buffer = buf;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isFinal ? 680 : 1150, now);
      filter.Q.setValueAtTime(1.0, now);
      const nGain = audioCtx.createGain();
      nGain.gain.setValueAtTime(0.24 * intensity, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(audioCtx.destination);
      noise.start(now);
    } catch {
      // Optional
    }
  }

  function spawnImpactFX(point, count = 14, power = 1.0) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(rubbleGeo, rubbleMat);
      const s = 0.45 + Math.random() * 1.1;
      m.scale.set(s, s * (0.6 + Math.random() * 0.6), s);
      m.position.copy(point).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.22)
      );
      m.castShadow = true;
      scene.add(m);
      debrisParticles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 4.8 * power,
          1.8 + Math.random() * 3.6 * power,
          (Math.random() - 0.5) * 4.8 * power
        ),
        rotVel: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12),
        life: 1.5 + Math.random() * 1.2
      });
    }

    for (let i = 0; i < 7; i++) {
      const dMat = new THREE.MeshBasicMaterial({
        color: 0xd1d5db,
        transparent: true,
        opacity: 0.36
      });
      const d = new THREE.Mesh(dustGeo, dMat);
      d.position.copy(point).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.25)
      );
      d.scale.setScalar(0.7 + Math.random() * 0.9);
      scene.add(d);
      dustParticles.push({
        mesh: d,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 1.2,
          0.6 + Math.random() * 1.0,
          (Math.random() - 0.5) * 1.2
        ),
        life: 0.75 + Math.random() * 0.45,
        maxLife: 1.1
      });
    }
  }

  function pickVoronoiSites(centroids, k) {
    const n = centroids.length;
    if (n === 0) return [];
    const sites = [centroids[0].clone()];
    const minDistSq = new Float32Array(n).fill(Infinity);

    for (let s = 1; s < k && s < n; s++) {
      const last = sites[sites.length - 1];
      let bestIdx = 0;
      let bestD = -1;
      for (let i = 0; i < n; i++) {
        const c = centroids[i];
        const dx = c.x - last.x;
        const dy = c.y - last.y;
        const dz = c.z - last.z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < minDistSq[i]) minDistSq[i] = d;
        if (minDistSq[i] > bestD) {
          bestD = minDistSq[i];
          bestIdx = i;
        }
      }
      sites.push(centroids[bestIdx].clone());
    }
    return sites;
  }

  function updateHitZoneVisual() {
    const intact = chunks.filter((c) => !c.broken);
    if (intact.length === 0) {
      hitZoneMesh.scale.setScalar(0.001);
      return;
    }
    const box = new THREE.Box3();
    for (const c of intact) box.union(c.worldBox);
    box.expandByScalar(hitZoneMargin);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    hitZoneMesh.position.copy(center);
    hitZoneMesh.scale.set(size.x, size.y, size.z);
  }

  function setShowHitZone(visible) {
    hitZoneMesh.visible = Boolean(visible);
    if (visible) updateHitZoneVisual();
  }

  async function loadAndFracture() {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(cowUrl);
    const model = gltf.scene;
    model.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(model);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const rawCenter = rawBox.getCenter(new THREE.Vector3());
    const scale = cowTargetHeight / (rawSize.y || 1);

    model.scale.setScalar(scale);
    model.position.set(
      cowPosition.x - rawCenter.x * scale,
      cowPosition.y - rawBox.min.y * scale,
      cowPosition.z - rawCenter.z * scale
    );
    model.updateMatrixWorld(true);

    const materials = [];
    const triangles = [];
    const centroids = [];

    const v0 = new THREE.Vector3();
    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const n0 = new THREE.Vector3();
    const n1 = new THREE.Vector3();
    const n2 = new THREE.Vector3();
    const normalMatrix = new THREE.Matrix3();

    model.traverse((child) => {
      if (!child.isMesh || !child.geometry) return;
      const geom = child.geometry;
      const posAttr = geom.attributes.position;
      if (!posAttr) return;
      const normAttr = geom.attributes.normal;
      const uvAttr = geom.attributes.uv;
      const idxAttr = geom.index;

      const mat = child.material.clone();
      mat.side = THREE.DoubleSide;
      const matIdx = materials.length;
      materials.push(mat);

      normalMatrix.getNormalMatrix(child.matrixWorld);
      const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);

      for (let t = 0; t < triCount; t++) {
        const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
        const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

        v0.fromBufferAttribute(posAttr, i0).applyMatrix4(child.matrixWorld);
        v1.fromBufferAttribute(posAttr, i1).applyMatrix4(child.matrixWorld);
        v2.fromBufferAttribute(posAttr, i2).applyMatrix4(child.matrixWorld);

        if (normAttr) {
          n0.fromBufferAttribute(normAttr, i0).applyMatrix3(normalMatrix).normalize();
          n1.fromBufferAttribute(normAttr, i1).applyMatrix3(normalMatrix).normalize();
          n2.fromBufferAttribute(normAttr, i2).applyMatrix3(normalMatrix).normalize();
        } else {
          n0.subVectors(v1, v0).cross(new THREE.Vector3().subVectors(v2, v0)).normalize();
          n1.copy(n0);
          n2.copy(n0);
        }

        const uv0 = uvAttr ? [uvAttr.getX(i0), uvAttr.getY(i0)] : [0, 0];
        const uv1 = uvAttr ? [uvAttr.getX(i1), uvAttr.getY(i1)] : [0, 0];
        const uv2 = uvAttr ? [uvAttr.getX(i2), uvAttr.getY(i2)] : [0, 0];

        centroids.push(new THREE.Vector3((v0.x + v1.x + v2.x) / 3, (v0.y + v1.y + v2.y) / 3, (v0.z + v1.z + v2.z) / 3));
        triangles.push({
          matIdx,
          p: [v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z],
          n: [n0.x, n0.y, n0.z, n1.x, n1.y, n1.z, n2.x, n2.y, n2.z],
          uv: [uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]]
        });
      }
    });

    const sampleStep = Math.max(1, Math.floor(centroids.length / 2400));
    const sampledCentroids = [];
    for (let i = 0; i < centroids.length; i += sampleStep) sampledCentroids.push(centroids[i]);
    const sites = pickVoronoiSites(sampledCentroids, chunkCount);

    const buckets = Array.from({ length: sites.length }, () => []);
    for (let i = 0; i < triangles.length; i++) {
      const c = centroids[i];
      let bestS = 0;
      let bestD = Infinity;
      for (let s = 0; s < sites.length; s++) {
        const site = sites[s];
        const dx = c.x - site.x;
        const dy = c.y - site.y;
        const dz = c.z - site.z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < bestD) {
          bestD = d;
          bestS = s;
        }
      }
      buckets[bestS].push(triangles[i]);
    }

    const cowInteriorCenter = new THREE.Vector3(cowPosition.x, cowPosition.y + cowTargetHeight * 0.42, cowPosition.z);

    for (let s = 0; s < buckets.length; s++) {
      const tris = buckets[s];
      if (tris.length < 3) continue;

      const box = new THREE.Box3();
      const center = new THREE.Vector3();
      const tmp = new THREE.Vector3();
      for (const tr of tris) {
        for (let k = 0; k < 9; k += 3) {
          tmp.set(tr.p[k], tr.p[k + 1], tr.p[k + 2]);
          box.expandByPoint(tmp);
          center.add(tmp);
        }
      }
      center.divideScalar(tris.length * 3);
      const size = box.getSize(new THREE.Vector3());

      const group = new THREE.Group();
      group.position.copy(center);

      const byMat = new Map();
      for (const tr of tris) {
        if (!byMat.has(tr.matIdx)) byMat.set(tr.matIdx, []);
        byMat.get(tr.matIdx).push(tr);
      }

      for (const [matIdx, mTris] of byMat.entries()) {
        const posArr = new Float32Array(mTris.length * 9);
        const normArr = new Float32Array(mTris.length * 9);
        const uvArr = new Float32Array(mTris.length * 6);
        let pi = 0;
        let ui = 0;
        for (const tr of mTris) {
          for (let k = 0; k < 9; k += 3) {
            posArr[pi] = tr.p[k] - center.x;
            posArr[pi + 1] = tr.p[k + 1] - center.y;
            posArr[pi + 2] = tr.p[k + 2] - center.z;
            normArr[pi] = tr.n[k];
            normArr[pi + 1] = tr.n[k + 1];
            normArr[pi + 2] = tr.n[k + 2];
            pi += 3;
          }
          for (let k = 0; k < 6; k++) uvArr[ui++] = tr.uv[k];
        }
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        geom.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
        geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
        const mesh = new THREE.Mesh(geom, materials[matIdx]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }

      // 1. Solider Steinkern für abgesprengte Brocken
      const coreRadius = Math.max(0.035, Math.min(size.x, size.y, size.z) * 0.36);
      const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(coreRadius, 0), innerStoneMaterial);
      coreMesh.scale.set(
        Math.max(0.65, Math.min(1.5, size.x / (coreRadius * 3.0))),
        Math.max(0.65, Math.min(1.5, size.y / (coreRadius * 3.0))),
        Math.max(0.65, Math.min(1.5, size.z / (coreRadius * 3.0)))
      );
      coreMesh.visible = false;
      coreMesh.castShadow = true;
      group.add(coreMesh);

      // 2. Graue innere Deckfläche (füllt freigelegte Hohlräume an verbleibenden Nachbar-Teilen!)
      const capRadius = Math.max(0.07, Math.max(size.x, size.y, size.z) * 0.42);
      const innerCapMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(capRadius, 0), exposedCapMaterial);
      const inward = new THREE.Vector3().subVectors(cowInteriorCenter, center);
      if (inward.lengthSq() > 1e-4) {
        inward.normalize().multiplyScalar(Math.min(0.08, capRadius * 0.45));
      }
      innerCapMesh.position.copy(inward);
      innerCapMesh.scale.set(0.95, 0.88, 0.95);
      innerCapMesh.visible = false;
      innerCapMesh.receiveShadow = true;
      group.add(innerCapMesh);

      root.add(group);
      chunks.push({
        id: chunks.length,
        group,
        coreMesh,
        innerCapMesh,
        homePos: center.clone(),
        worldBox: box.clone(),
        halfExtents: new THREE.Vector3(
          Math.max(0.04, size.x * 0.36),
          Math.max(0.04, size.y * 0.36),
          Math.max(0.04, size.z * 0.36)
        ),
        broken: false,
        body: null
      });
    }

    totalChunks = chunks.length;
    brokenCount = 0;
    strikeCount = 0;
    destroyedTriggered = false;
    isReady = true;
    updateHitZoneVisual();

    if (typeof onProgressChange === 'function') {
      onProgressChange({ intact: totalChunks, broken: 0, total: totalChunks, integrityPct: 100, strikes: 0 });
    }
    return { totalChunks, cowPosition: cowPosition.clone() };
  }

  function revealInteriorCapsNear(brokenChunk) {
    for (const c of chunks) {
      if (c.broken || c.innerCapMesh.visible) continue;
      if (c.homePos.distanceTo(brokenChunk.homePos) <= 0.46) {
        c.innerCapMesh.visible = true;
      }
    }
  }

  function detachChunk(chunk, impactPoint, forwardDir, power = 1.0) {
    if (chunk.broken) return;
    chunk.broken = true;
    chunk.coreMesh.visible = true;
    chunk.innerCapMesh.visible = false;
    brokenCount++;
    revealInteriorCapsNear(chunk);

    const he = chunk.halfExtents;
    const volume = Math.max(0.005, he.x * he.y * he.z * 8);
    const mass = Math.min(8, Math.max(0.6, volume * 45));

    const body = new CANNON.Body({
      mass,
      material: stoneMat,
      linearDamping: 0.16,
      angularDamping: 0.24
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(he.x, he.y, he.z)));
    body.position.set(chunk.homePos.x, Math.max(he.y + 0.02, chunk.homePos.y), chunk.homePos.z);

    const away = new THREE.Vector3().subVectors(chunk.homePos, impactPoint);
    const dist = Math.max(0.12, away.length());
    away.normalize();
    const blast = (2.6 + 0.9 / dist) * power;

    body.velocity.set(
      (away.x * 0.72 + forwardDir.x * 0.52 + (Math.random() - 0.5) * 0.55) * blast,
      (1.3 + Math.random() * 2.0) * power,
      (away.z * 0.72 + forwardDir.z * 0.52 + (Math.random() - 0.5) * 0.55) * blast
    );
    body.angularVelocity.set(
      (Math.random() - 0.5) * 10 * power,
      (Math.random() - 0.5) * 10 * power,
      (Math.random() - 0.5) * 10 * power
    );

    world.addBody(body);
    chunk.body = body;
  }

  /**
   * Effektiver Abstand zur Oberfläche eines Brockens:
   * Für das untere Viertel (y <= 0.48 m) wird der horizontale XZ-Abstand genutzt,
   * sobald der Hammer nach unten schwingt (y <= 1.35 m), damit auch die bodennahen
   * Sockel- und Huf-Segmente zuverlässig bis auf 0% zerstört werden können!
   */
  function effectiveChunkDistance(chunk, tipWorldPos) {
    const dist3D = chunk.worldBox.distanceToPoint(tipWorldPos);
    if (chunk.homePos.y <= 0.48 && tipWorldPos.y <= 1.35) {
      const clampedX = THREE.MathUtils.clamp(tipWorldPos.x, chunk.worldBox.min.x, chunk.worldBox.max.x);
      const clampedZ = THREE.MathUtils.clamp(tipWorldPos.z, chunk.worldBox.min.z, chunk.worldBox.max.z);
      const distXZ = Math.hypot(tipWorldPos.x - clampedX, tipWorldPos.z - clampedZ);
      return Math.min(dist3D, distXZ);
    }
    return dist3D;
  }

  function getDistanceToIntactSurface(worldPoint) {
    let bestDist = Infinity;
    let bestChunk = null;
    for (const c of chunks) {
      if (c.broken) continue;
      const d = effectiveChunkDistance(c, worldPoint);
      if (d < bestDist) {
        bestDist = d;
        bestChunk = c;
      }
    }
    return { dist: bestDist, chunk: bestChunk };
  }

  /**
   * Prüft strikt gegen die 3D-Trefferzone (default 40 cm um die intakten Brocken)
   * an der echten 3D-Position der Hammerspitze und sprengt nur 3–4 kleine Brocken ab (20+ Treffer!).
   */
  function strikeAtHammerTip(
    tipWorldPos,
    forwardDir = new THREE.Vector3(0, 0, -1),
    { hitMargin = hitZoneMargin, fractureRadius = 0.36, maxChunksPerHit = 4, power = 0.95 } = {}
  ) {
    if (!isReady) return { hit: false, brokenNow: 0 };

    const intact = chunks.filter((c) => !c.broken);
    if (intact.length === 0) return { hit: false, brokenNow: 0 };

    // Sortiere nach effektivem 3D-Oberflächenabstand zur Hammerspitze (inkl. unteres Viertel!)
    const scored = intact
      .map((c) => ({
        chunk: c,
        surfaceDist: effectiveChunkDistance(c, tipWorldPos),
        centerDist: c.homePos.distanceTo(tipWorldPos)
      }))
      .sort((a, b) => a.surfaceDist - b.surfaceDist);

    // Strikt: Hammerspitze muss innerhalb der 40cm-3D-Trefferzone liegen!
    if (scored[0].surfaceDist > hitMargin) {
      return { hit: false, brokenNow: 0, nearestDist: scored[0].surfaceDist };
    }

    strikeCount++;
    const primary = scored[0].chunk;
    const hitPoint = primary.homePos.clone();

    // Nur die allernächsten kleinen Brocken im engen Bruchradius absprengen (→ 20+ Schläge nötig!)
    const localByImpact = intact
      .map((c) => ({ chunk: c, d: c.homePos.distanceTo(hitPoint) }))
      .sort((a, b) => a.d - b.d);

    const toBreak = localByImpact.filter(
      (item, idx) => idx === 0 || (item.d <= fractureRadius && idx < maxChunksPerHit)
    );

    toBreak.forEach(({ chunk }) => detachChunk(chunk, hitPoint, forwardDir, power));

    // Struktureller Einsturz erst ganz am Schluss (<= 3 winzige Restbrocken)
    const remaining = chunks.filter((c) => !c.broken);
    let collapsedRest = 0;
    if (remaining.length > 0 && remaining.length <= 3) {
      remaining.forEach((c) => {
        detachChunk(c, hitPoint, forwardDir, power * 0.7);
        collapsedRest++;
      });
    }

    const totalBrokenThisHit = toBreak.length + collapsedRest;
    const isNowDestroyed = brokenCount >= totalChunks;

    updateHitZoneVisual();
    playSmashSound(isNowDestroyed ? 1.3 : 1.0, isNowDestroyed);
    spawnImpactFX(hitPoint, isNowDestroyed ? 28 : 14, isNowDestroyed ? 1.2 : 0.95);

    const integrityPct = Math.max(0, Math.round(((totalChunks - brokenCount) / Math.max(1, totalChunks)) * 100));
    if (typeof onProgressChange === 'function') {
      onProgressChange({
        intact: totalChunks - brokenCount,
        broken: brokenCount,
        total: totalChunks,
        integrityPct,
        strikes: strikeCount
      });
    }
    if (typeof onStrikeFeedback === 'function') {
      onStrikeFeedback({ hitPoint, brokenNow: totalBrokenThisHit, integrityPct, strikes: strikeCount, isNowDestroyed });
    }
    if (isNowDestroyed && !destroyedTriggered) {
      destroyedTriggered = true;
      if (typeof onDestroyed === 'function') onDestroyed({ strikes: strikeCount, totalChunks });
    }

    return { hit: true, brokenNow: totalBrokenThisHit, hitPoint, integrityPct, isNowDestroyed };
  }

  function getNearestIntactPoint(fromPos) {
    let best = null;
    let bestDist = Infinity;
    const clamped = new THREE.Vector3();
    for (const c of chunks) {
      if (c.broken) continue;
      c.worldBox.clampPoint(fromPos, clamped);
      const d = clamped.distanceTo(fromPos);
      if (d < bestDist) {
        bestDist = d;
        best = clamped.clone();
      }
    }
    return best ? { point: best, dist: bestDist } : null;
  }

  function resolveAvatarCollision(player, avatarRadius = 0.24) {
    if (!isReady || brokenCount >= totalChunks) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let maxY = 0;
    let count = 0;
    for (const c of chunks) {
      if (c.broken) continue;
      count++;
      if (c.worldBox.min.x < minX) minX = c.worldBox.min.x;
      if (c.worldBox.max.x > maxX) maxX = c.worldBox.max.x;
      if (c.worldBox.min.z < minZ) minZ = c.worldBox.min.z;
      if (c.worldBox.max.z > maxZ) maxZ = c.worldBox.max.z;
      if (c.worldBox.max.y > maxY) maxY = c.worldBox.max.y;
    }
    // Wenn nur noch flache Boden-Segmente (unteres Viertel) übrig sind, darf Fabian frei heranlaufen
    if (count === 0 || maxY <= 0.5) return;

    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const rx = Math.max(0.25, (maxX - minX) * 0.44) + avatarRadius;
    const rz = Math.max(0.25, (maxZ - minZ) * 0.44) + avatarRadius;

    const dx = player.x - cx;
    const dz = player.z - cz;
    const norm = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
    if (norm < 1.0 && norm > 1e-6) {
      const push = 1.0 / Math.sqrt(norm);
      player.x = cx + dx * push;
      player.z = cz + dz * push;
    }
  }

  function resetCow() {
    for (const c of chunks) {
      if (c.body) {
        world.removeBody(c.body);
        c.body = null;
      }
      c.broken = false;
      c.coreMesh.visible = false;
      c.innerCapMesh.visible = false;
      c.group.position.copy(c.homePos);
      c.group.quaternion.identity();
    }
    brokenCount = 0;
    strikeCount = 0;
    destroyedTriggered = false;
    updateHitZoneVisual();
    if (typeof onProgressChange === 'function') {
      onProgressChange({ intact: totalChunks, broken: 0, total: totalChunks, integrityPct: 100, strikes: 0 });
    }
  }

  function update(dt) {
    for (const c of chunks) {
      if (!c.broken || !c.body) continue;
      c.group.position.set(c.body.position.x, c.body.position.y, c.body.position.z);
      c.group.quaternion.set(c.body.quaternion.x, c.body.quaternion.y, c.body.quaternion.z, c.body.quaternion.w);
    }

    for (let i = debrisParticles.length - 1; i >= 0; i--) {
      const p = debrisParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        scene.remove(p.mesh);
        debrisParticles.splice(i, 1);
        continue;
      }
      p.vel.y -= 15.0 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.03) {
        p.mesh.position.y = 0.03;
        p.vel.y *= -0.35;
        p.vel.x *= 0.72;
        p.vel.z *= 0.72;
      }
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      if (p.life < 0.45) p.mesh.scale.multiplyScalar(0.95);
    }

    for (let i = dustParticles.length - 1; i >= 0; i--) {
      const d = dustParticles[i];
      d.life -= dt;
      if (d.life <= 0) {
        scene.remove(d.mesh);
        d.mesh.material.dispose();
        dustParticles.splice(i, 1);
        continue;
      }
      d.mesh.position.addScaledVector(d.vel, dt);
      d.vel.multiplyScalar(0.95);
      d.mesh.scale.addScalar(dt * 1.2);
      d.mesh.material.opacity = Math.max(0, (d.life / d.maxLife) * 0.36);
    }
  }

  return {
    root,
    loadAndFracture,
    strikeAtHammerTip,
    getDistanceToIntactSurface,
    setShowHitZone,
    resetCow,
    resolveAvatarCollision,
    getNearestIntactPoint,
    update,
    get status() {
      return {
        isReady,
        totalChunks,
        brokenCount,
        intactCount: totalChunks - brokenCount,
        integrityPct: totalChunks ? Math.max(0, Math.round(((totalChunks - brokenCount) / totalChunks) * 100)) : 100,
        strikeCount,
        hitZoneMargin,
        cowPosition: cowPosition.clone()
      };
    }
  };
}
