import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * 2-stufiges Kamera-Schutzsystem für enge Altstadt-Gassen:
 * 1. Spring-Arm-Kollision (3-Strahl-Raycast + sanftes Anheben beim Rangieren + harte Post-Lerp-Klemmung)
 * 2. Automatisches Ghost-Cutaway (Gebäude auf der Sichtlinie oder um die Kamera werden halbtransparent)
 */
export function createCameraOcclusionController({ getBuildings, getTerrainHeight }) {
  const raycaster = new THREE.Raycaster();
  const buildingCache = new WeakMap();
  const fadeMaterialCache = new WeakMap();
  const fadedBuildings = new Set();

  // Wiederverwendete temporäre Vektoren & Boxen (0 GC-Druck im Render-Loop)
  const pivot = new THREE.Vector3();
  const arm = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const right = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const originTmp = new THREE.Vector3();
  const resolvedTarget = new THREE.Vector3();
  const adjustedLookAt = new THREE.Vector3();
  const curArm = new THREE.Vector3();
  const curDir = new THREE.Vector3();
  const carCenter = new THREE.Vector3();
  const camToCar = new THREE.Vector3();
  const camToCarDir = new THREE.Vector3();
  const worldBoxTmp = new THREE.Box3();
  const sizeTmp = new THREE.Vector3();

  function getBuildingEntry(b) {
    if (!b || !b.object || !b.object.visible) return null;
    const id = b.buildingId || b.id || '';
    if (id === 'hero_gaensbuehl') return null;

    let entry = buildingCache.get(b.object);
    if (entry) return entry.height < 2.2 || entry.meshes.length === 0 ? null : entry;

    const meshes = [];
    const lines = [];
    const meshToBuilding = [];

    b.object.updateMatrixWorld(true);
    worldBoxTmp.setFromObject(b.object);
    worldBoxTmp.getSize(sizeTmp);

    const sx = Math.abs(b.object.scale.x) || 1;
    const sz = Math.abs(b.object.scale.z) || 1;
    const baseRadius = Math.hypot(sizeTmp.x / sx, sizeTmp.z / sz) * 0.5 + 1.5;

    b.object.traverse((child) => {
      if (child.isMesh) {
        meshes.push(child);
        meshToBuilding.push(child);
      } else if (child.isLine || child.isLineSegments) {
        lines.push(child);
      }
    });

    entry = {
      id,
      object: b.object,
      meshes,
      lines,
      meshToBuilding,
      baseRadius,
      height: sizeTmp.y,
      lastPosX: b.object.position.x,
      lastPosY: b.object.position.y,
      lastPosZ: b.object.position.z,
      lastRotY: b.object.rotation.y,
      lastScaleX: b.object.scale.x,
      lastScaleY: b.object.scale.y,
      lastScaleZ: b.object.scale.z,
      worldBox: worldBoxTmp.clone()
    };
    buildingCache.set(b.object, entry);
    return entry.height < 2.2 || entry.meshes.length === 0 ? null : entry;
  }

  function syncEntryWorldBox(entry) {
    const obj = entry.object;
    if (
      entry.lastPosX !== obj.position.x ||
      entry.lastPosY !== obj.position.y ||
      entry.lastPosZ !== obj.position.z ||
      entry.lastRotY !== obj.rotation.y ||
      entry.lastScaleX !== obj.scale.x ||
      entry.lastScaleY !== obj.scale.y ||
      entry.lastScaleZ !== obj.scale.z
    ) {
      obj.updateMatrixWorld(true);
      entry.worldBox.setFromObject(obj);
      entry.lastPosX = obj.position.x;
      entry.lastPosY = obj.position.y;
      entry.lastPosZ = obj.position.z;
      entry.lastRotY = obj.rotation.y;
      entry.lastScaleX = obj.scale.x;
      entry.lastScaleY = obj.scale.y;
      entry.lastScaleZ = obj.scale.z;
    }
    return entry.worldBox;
  }

  function getFadedMaterial(origMat) {
    if (!origMat) return origMat;
    if (Array.isArray(origMat)) {
      return origMat.map((m) => getFadedMaterial(m));
    }
    let cached = fadeMaterialCache.get(origMat);
    if (!cached) {
      cached = origMat.clone();
      cached.transparent = true;
      cached.opacity = 0.18;
      cached.depthWrite = false;
      cached.side = THREE.FrontSide;
      cached.needsUpdate = true;
      fadeMaterialCache.set(origMat, cached);
    }
    return cached;
  }

  function fadeBuilding(entry) {
    if (fadedBuildings.has(entry)) return;
    for (let i = 0; i < entry.meshes.length; i++) {
      const m = entry.meshes[i];
      if (!m.userData.__origCamMat) {
        m.userData.__origCamMat = m.material;
      }
      m.material = getFadedMaterial(m.userData.__origCamMat);
    }
    for (let i = 0; i < entry.lines.length; i++) {
      entry.lines[i].visible = false;
    }
    fadedBuildings.add(entry);
  }

  function restoreBuilding(entry) {
    for (let i = 0; i < entry.meshes.length; i++) {
      const m = entry.meshes[i];
      if (m.userData.__origCamMat) {
        m.material = m.userData.__origCamMat;
        delete m.userData.__origCamMat;
      }
    }
    for (let i = 0; i < entry.lines.length; i++) {
      entry.lines[i].visible = true;
    }
    fadedBuildings.delete(entry);
  }

  function resetCameraOcclusion() {
    if (fadedBuildings.size === 0) return;
    const items = Array.from(fadedBuildings);
    for (let i = 0; i < items.length; i++) {
      restoreBuilding(items[i]);
    }
  }

  function gatherNearbyEntries(centerX, centerZ, searchRadius) {
    const buildings = typeof getBuildings === 'function' ? getBuildings() : [];
    const nearbyEntries = [];
    const nearbyMeshes = [];
    const meshOwner = new Map();

    for (let i = 0; i < buildings.length; i++) {
      const entry = getBuildingEntry(buildings[i]);
      if (!entry) continue;
      const obj = entry.object;
      const maxScale = Math.max(Math.abs(obj.scale.x), Math.abs(obj.scale.z), 1);
      const r = entry.baseRadius * maxScale;
      const dx = obj.position.x - centerX;
      const dz = obj.position.z - centerZ;
      const limit = searchRadius + r;
      if (dx * dx + dz * dz > limit * limit) continue;

      nearbyEntries.push(entry);
      for (let j = 0; j < entry.meshes.length; j++) {
        const m = entry.meshes[j];
        if (!m.visible) continue;
        nearbyMeshes.push(m);
        meshOwner.set(m, entry);
      }
    }
    return { nearbyEntries, nearbyMeshes, meshOwner };
  }

  function findClosestRayHit(origin, direction, maxDist, meshes, minDist = 0.4) {
    if (meshes.length === 0 || maxDist <= minDist) return Infinity;
    raycaster.set(origin, direction);
    raycaster.near = 0.1;
    raycaster.far = maxDist;
    const hits = raycaster.intersectObjects(meshes, false);
    for (let i = 0; i < hits.length; i++) {
      if (hits[i].distance >= minDist) {
        return hits[i].distance;
      }
    }
    return Infinity;
  }

  function applyCameraCollision({ camera, carPhysics, camTargetPos, camLookAt, cameraMode, dt }) {
    resolvedTarget.copy(camTargetPos);
    adjustedLookAt.copy(camLookAt);

    let isPullingIn = false;
    let nearbyData = null;

    if (cameraMode === 'chase') {
      pivot.set(carPhysics.x, carPhysics.y + 1.85, carPhysics.z);
      arm.subVectors(camTargetPos, pivot);
      const desiredDist = arm.length();

      if (desiredDist > 0.5) {
        dir.copy(arm).divideScalar(desiredDist);
        right.crossVectors(dir, UP);
        if (right.lengthSq() > 1e-5) right.normalize();
        else right.set(1, 0, 0);

        mid.addVectors(pivot, camTargetPos).multiplyScalar(0.5);
        nearbyData = gatherNearbyEntries(mid.x, mid.z, desiredDist + 4.0);

        // 3-Strahl Spring-Arm-Prüfung (Mitte + 0.55 m links/rechts)
        let minHitDist = findClosestRayHit(pivot, dir, desiredDist + 0.6, nearbyData.nearbyMeshes, 0.4);

        originTmp.copy(pivot).addScaledVector(right, 0.55);
        const rightHit = findClosestRayHit(originTmp, dir, desiredDist + 0.6, nearbyData.nearbyMeshes, 0.4);
        if (rightHit < minHitDist) minHitDist = rightHit;

        originTmp.copy(pivot).addScaledVector(right, -0.55);
        const leftHit = findClosestRayHit(originTmp, dir, desiredDist + 0.6, nearbyData.nearbyMeshes, 0.4);
        if (leftHit < minHitDist) minHitDist = leftHit;

        if (minHitDist < desiredDist) {
          isPullingIn = true;
          const safeDist = Math.max(3.0, minHitDist - 0.85);
          const pullRatio = THREE.MathUtils.clamp(1 - safeDist / desiredDist, 0, 1);

          resolvedTarget.copy(pivot).addScaledVector(dir, safeDist);
          // Sanftes Anheben beim Rangieren vor Hauswänden, damit das Dach frei überblickt wird
          resolvedTarget.y += pullRatio * 2.3;

          const lookAhead = THREE.MathUtils.lerp(4.0, 1.1, pullRatio);
          adjustedLookAt.set(
            carPhysics.x + Math.sin(carPhysics.angle) * lookAhead,
            carPhysics.y + 1.45,
            carPhysics.z + Math.cos(carPhysics.angle) * lookAhead
          );
        }

        // Kamera über dem Gelände halten (nie im Hang versinken)
        if (typeof getTerrainHeight === 'function') {
          const terrY = getTerrainHeight(resolvedTarget.x, resolvedTarget.z);
          if (resolvedTarget.y < terrY + 1.6) {
            resolvedTarget.y = terrY + 1.6;
          }
        }
      }

      const lerpFactor = Math.min(1, dt * (isPullingIn ? 16.0 : 5.2));
      camera.position.lerp(resolvedTarget, lerpFactor);

      // Harte Post-Lerp-Wandklemmung: verhindert Clipping auch bei schnellen 180°-Wenden
      if (nearbyData && nearbyData.nearbyMeshes.length > 0) {
        curArm.subVectors(camera.position, pivot);
        const curDist = curArm.length();
        if (curDist > 0.5) {
          curDir.copy(curArm).divideScalar(curDist);
          const clampHit = findClosestRayHit(pivot, curDir, curDist + 0.25, nearbyData.nearbyMeshes, 0.4);
          if (clampHit < curDist) {
            const clampedDist = Math.max(2.75, clampHit - 0.7);
            camera.position.copy(pivot).addScaledVector(curDir, clampedDist);
          }
        }
      }

      if (typeof getTerrainHeight === 'function') {
        const camTerrY = getTerrainHeight(camera.position.x, camera.position.z);
        if (camera.position.y < camTerrY + 1.4) {
          camera.position.y = camTerrY + 1.4;
        }
      }
    } else {
      // Vogelperspektive: gewohntes flüssiges Nachziehen
      camera.position.lerp(camTargetPos, Math.min(1, dt * 6.0));
    }

    camera.lookAt(adjustedLookAt);

    // Stufe 2: Ghost-Cutaway für jedes Gebäude zwischen Kamera und Fahrzeug (oder um die Kamera)
    carCenter.set(carPhysics.x, carPhysics.y + 1.25, carPhysics.z);
    camToCar.subVectors(carCenter, camera.position);
    const camToCarDist = camToCar.length();

    if (!nearbyData) {
      mid.addVectors(camera.position, carCenter).multiplyScalar(0.5);
      nearbyData = gatherNearbyEntries(mid.x, mid.z, camToCarDist * 0.5 + 8.0);
    }

    const nextOccluding = new Set();

    // 2a) Gebäude, deren Bounding-Box die Kamera umschließt (inkl. 0.9 m Sicherheitsrand)
    for (let i = 0; i < nearbyData.nearbyEntries.length; i++) {
      const entry = nearbyData.nearbyEntries[i];
      if (!entry.object.visible) continue;
      worldBoxTmp.copy(syncEntryWorldBox(entry)).expandByScalar(0.9);
      if (worldBoxTmp.containsPoint(camera.position)) {
        nextOccluding.add(entry);
      }
    }

    // 2b) Gebäude auf der direkten Sichtlinie von Kamera -> Caddy
    if (camToCarDist > 1.5 && nearbyData.nearbyMeshes.length > 0) {
      camToCarDir.copy(camToCar).divideScalar(camToCarDist);
      raycaster.set(camera.position, camToCarDir);
      raycaster.near = 0.05;
      raycaster.far = Math.max(0.1, camToCarDist - 1.15);
      const hits = raycaster.intersectObjects(nearbyData.nearbyMeshes, false);
      for (let i = 0; i < hits.length; i++) {
        const owner = nearbyData.meshOwner.get(hits[i].object);
        if (owner) nextOccluding.add(owner);
      }
    }

    // Vorher ausgeblendete Gebäude wieder einblenden, sobald sie frei sind
    if (fadedBuildings.size > 0) {
      const prev = Array.from(fadedBuildings);
      for (let i = 0; i < prev.length; i++) {
        if (!nextOccluding.has(prev[i])) {
          restoreBuilding(prev[i]);
        }
      }
    }

    // Aktuelle Sichtblocker ausblenden
    nextOccluding.forEach((entry) => fadeBuilding(entry));
  }

  return {
    applyCameraCollision,
    resetCameraOcclusion
  };
}
