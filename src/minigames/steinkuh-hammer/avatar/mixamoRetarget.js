import * as THREE from 'three';

/**
 * Normalisiert Knochennamen (z. B. "mixamorig:Hips", "mixamorig1Hips", "Hips")
 * auf einen einheitlichen Schlüssel, damit externe Mixamo-FBX-Animationen
 * zuverlässig auf Blender-/GLB-Avatare (wie fabian_v2.glb) gemappt werden.
 */
export function canonicalizeBoneName(rawName) {
  if (!rawName || typeof rawName !== 'string') return '';
  let name = rawName.split('/').pop().split('|').pop();
  // Mixamo-Präfixe ("mixamorig:", "mixamorig1:", "mixamorig_", "mixamorig") entfernen
  name = name.replace(/^mixamorig\d*[:_]?/i, '');
  // Nur alphanumerische Zeichen behalten (ignoriert Doppelpunkte, Punkte, Unterstriche)
  return name.replace(/[^a-z0-9]/gi, '').toLowerCase();
}

/**
 * Prüft, ob ein kanonischer Knochenname der Hüft-/Root-Knochen ist.
 */
export function isHipsBoneCanonical(canonical) {
  return canonical === 'hips' || canonical === 'pelvis' || canonical === 'root';
}

/**
 * Analysiert ein geladenes Avatar-Skelett und sammelt Knochen-Map sowie
 * Orientierungs- und Maßstabsdaten des Hüftknochens (für exaktes Retargeting).
 */
export function analyzeTargetRig(targetRoot, embeddedClips = []) {
  targetRoot.updateMatrixWorld(true);

  const boneMap = new Map();
  let hipsBone = null;

  targetRoot.traverse((obj) => {
    if (!obj.name) return;
    const key = canonicalizeBoneName(obj.name);
    if (!key) return;
    // Echte THREE.Bone-Objekte immer priorisieren
    if (obj.isBone || !boneMap.has(key)) {
      boneMap.set(key, obj);
    }
    if (!hipsBone && obj.isBone && isHipsBoneCanonical(key)) {
      hipsBone = obj;
    }
  });

  // Fallback falls Hips kein explizites Bone-Flag hat
  if (!hipsBone) {
    hipsBone = boneMap.get('hips') || boneMap.get('pelvis') || null;
  }

  // Welt-Bounding-Box des Avatars (Füße bei minY)
  const box = new THREE.Box3().setFromObject(targetRoot);
  const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
  const heightWorld = Number.isFinite(box.max.y - box.min.y) ? Math.max(0.2, box.max.y - box.min.y) : 1.8;

  const hipsParentWorldQuat = new THREE.Quaternion();
  const hipsParentWorldScale = new THREE.Vector3(1, 1, 1);
  const hipsWorldPos = new THREE.Vector3(0, heightWorld * 0.53, 0);
  const restHipsLocalPos = new THREE.Vector3();

  if (hipsBone) {
    restHipsLocalPos.copy(hipsBone.position);
    hipsBone.getWorldPosition(hipsWorldPos);
    if (hipsBone.parent) {
      hipsBone.parent.getWorldQuaternion(hipsParentWorldQuat);
      hipsBone.parent.getWorldScale(hipsParentWorldScale);
    }
  }

  // Referenz-Hüftposition bevorzugt aus einem eingebetteten Idle-Clip (Frame 0)
  // übernehmen, damit der Übergang Idle -> Mixamo-Walk keinen Seitwärtssprung macht.
  if (hipsBone && Array.isArray(embeddedClips) && embeddedClips.length > 0) {
    const idleClip =
      embeddedClips.find((c) => /idle/i.test(c.name || '')) ||
      embeddedClips[0];
    if (idleClip) {
      const hipsPosTrack = idleClip.tracks.find((t) => {
        if (!t.name.endsWith('.position')) return false;
        const nodePart = t.name.slice(0, t.name.lastIndexOf('.'));
        return isHipsBoneCanonical(canonicalizeBoneName(nodePart));
      });
      if (hipsPosTrack && hipsPosTrack.values.length >= 3) {
        restHipsLocalPos.set(
          hipsPosTrack.values[0],
          hipsPosTrack.values[1],
          hipsPosTrack.values[2]
        );
      }
    }
  }

  const hipsHeightWorld = Math.max(0.3, hipsWorldPos.y - minY);
  const avgParentScale =
    (Math.abs(hipsParentWorldScale.x) + Math.abs(hipsParentWorldScale.y) + Math.abs(hipsParentWorldScale.z)) / 3 || 1;

  return {
    boneMap,
    hipsBone,
    restHipsLocalPos,
    hipsParentWorldQuat,
    hipsParentWorldScale: avgParentScale,
    hipsHeightWorld,
    heightWorld
  };
}

/**
 * Erzeugt Standard-Konfiguration für einen Clip (Mixamo oder eingebettet).
 */
export function createDefaultClipConfig(overrides = {}) {
  return {
    speed: 1.0,
    loop: 'repeat',       // 'repeat' | 'once'
    rootLock: 'xz',       // 'xz' | 'xyz' | 'off'
    hipsMotionScale: 1.0, // Multiplikator für Hüft-Hub / Sprung-Amplitude
    trimStart: 0,
    trimEnd: null,        // null = volle Clip-Länge
    fadeTime: null,       // null = globalen Blend-Wert verwenden
    ...overrides
  };
}

/**
 * Retargetet einen externen Mixamo-Clip (aus FBX oder GLB) sauber auf das Ziel-Rig
 * (z. B. fabian_v2.glb) und liefert sowohl den gemappten Roh-Clip als auch Diagnosewerte.
 */
export function retargetMixamoClip({
  sourceClip,
  sourceScene = null,
  targetRig,
  clipName = null
}) {
  const name = clipName || sourceClip.name || 'MixamoClip';
  const targetTracks = [];

  // Quell-Hips-Parent-Orientierung und Quell-Hüfthöhe ermitteln
  const sourceParentWorldQuat = new THREE.Quaternion();
  let sourceHipsHeight = 0;

  if (sourceScene) {
    sourceScene.updateMatrixWorld(true);
    let srcHips = null;
    sourceScene.traverse((obj) => {
      if (!srcHips && obj.name && isHipsBoneCanonical(canonicalizeBoneName(obj.name))) {
        srcHips = obj;
      }
    });
    if (srcHips) {
      if (srcHips.parent) {
        srcHips.parent.getWorldQuaternion(sourceParentWorldQuat);
      }
      const sBox = new THREE.Box3().setFromObject(sourceScene);
      const sPos = new THREE.Vector3();
      srcHips.getWorldPosition(sPos);
      if (Number.isFinite(sBox.min.y)) {
        sourceHipsHeight = Math.abs(sPos.y - sBox.min.y);
      }
      if (sourceHipsHeight < 0.05) {
        sourceHipsHeight = Math.abs(srcHips.position.y);
      }
    }
  }

  // Fallback: Quell-Hüfthöhe aus Frame 0 des Hips.position-Tracks schätzen (typ. ~95 cm in Mixamo FBX)
  if (sourceHipsHeight < 0.05) {
    const srcHipsTrack = sourceClip.tracks.find((t) => {
      if (!t.name.endsWith('.position')) return false;
      const nodePart = t.name.slice(0, t.name.lastIndexOf('.'));
      return isHipsBoneCanonical(canonicalizeBoneName(nodePart));
    });
    if (srcHipsTrack && srcHipsTrack.values.length >= 3) {
      sourceHipsHeight = Math.max(Math.abs(srcHipsTrack.values[1]), Math.abs(srcHipsTrack.values[2]));
    }
  }
  if (sourceHipsHeight < 0.05) {
    sourceHipsHeight = 95; // Standard Mixamo cm-Hüfthöhe
  }

  // Orientierungs-Ausgleich: qPre = inv(targetParentWorldQuat) * sourceParentWorldQuat
  // Für fabian_v2.glb (Armature +90° X) -> qPre = -90° X!
  const qPre = targetRig.hipsParentWorldQuat.clone().invert().multiply(sourceParentWorldQuat);

  // Maßstabsfaktor: 1 Quell-Einheit -> Ziel-Hips-Parent-Einheiten
  const posUnitScale =
    (targetRig.hipsHeightWorld / Math.max(0.001, sourceHipsHeight)) /
    Math.max(1e-6, targetRig.hipsParentWorldScale);

  const matchedBones = new Set();
  const unmatchedBones = new Set();
  const tmpQuat = new THREE.Quaternion();
  const tmpVec = new THREE.Vector3();

  sourceClip.tracks.forEach((track) => {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx === -1) return;

    const rawNodeName = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);
    const canonical = canonicalizeBoneName(rawNodeName);
    const targetBone = targetRig.boneMap.get(canonical);

    if (!targetBone) {
      unmatchedBones.add(rawNodeName);
      return;
    }

    const isHips = isHipsBoneCanonical(canonical);

    // Skalierungs-Tracks und Positions-Tracks aller Nicht-Hips-Knochen überspringen,
    // damit unterschiedliche Knochenlängen (FBX cm vs. Blender GLB) den Avatar nicht verzerren.
    if (prop === 'scale') return;
    if (prop === 'position' && !isHips) return;

    matchedBones.add(targetBone.name);

    if (prop === 'quaternion') {
      const clonedVals = new Float32Array(track.values.length);
      if (isHips) {
        for (let i = 0; i < track.values.length; i += 4) {
          tmpQuat.set(
            track.values[i],
            track.values[i + 1],
            track.values[i + 2],
            track.values[i + 3]
          );
          tmpQuat.premultiply(qPre).normalize();
          clonedVals[i] = tmpQuat.x;
          clonedVals[i + 1] = tmpQuat.y;
          clonedVals[i + 2] = tmpQuat.z;
          clonedVals[i + 3] = tmpQuat.w;
        }
      } else {
        clonedVals.set(track.values);
      }
      targetTracks.push(
        new THREE.QuaternionKeyframeTrack(
          `${targetBone.name}.quaternion`,
          track.times.slice(),
          clonedVals
        )
      );
    } else if (prop === 'position' && isHips) {
      // Delta-Bewegung ab Frame 0 in Ziel-Hips-Parent-Raum transformieren & auf restHipsLocalPos legen.
      // Speichern wir zusätzlich die Roh-Deltas in userData für dynamisches Root-Lock & Hüft-Skalierung!
      const vals = track.values;
      const x0 = vals[0] || 0;
      const y0 = vals[1] || 0;
      const z0 = vals[2] || 0;

      const outVals = new Float32Array(vals.length);
      const rawDeltas = new Float32Array(vals.length);

      for (let i = 0; i < vals.length; i += 3) {
        const dx = (vals[i] - x0) * posUnitScale;
        const dy = (vals[i + 1] - y0) * posUnitScale;
        const dz = (vals[i + 2] - z0) * posUnitScale;
        rawDeltas[i] = dx;
        rawDeltas[i + 1] = dy;
        rawDeltas[i + 2] = dz;

        tmpVec.set(dx, dy, dz).applyQuaternion(qPre).add(targetRig.restHipsLocalPos);
        outVals[i] = tmpVec.x;
        outVals[i + 1] = tmpVec.y;
        outVals[i + 2] = tmpVec.z;
      }

      const posTrack = new THREE.VectorKeyframeTrack(
        `${targetBone.name}.position`,
        track.times.slice(),
        outVals
      );
      // Metadaten für sauberes, wiederholbares Root-Motion-Locking & Hüft-Skalierung
      posTrack._mixamoMeta = {
        rawDeltas,
        qPre: qPre.clone(),
        restHipsLocalPos: targetRig.restHipsLocalPos.clone()
      };
      targetTracks.push(posTrack);
    }
  });

  const retargetedClip = new THREE.AnimationClip(name, sourceClip.duration, targetTracks);

  return {
    clip: retargetedClip,
    stats: {
      matchedBoneCount: matchedBones.size,
      unmatchedBoneCount: unmatchedBones.size,
      trackCount: targetTracks.length,
      posUnitScale: Number(posUnitScale.toFixed(4)),
      sourceHipsHeight: Number(sourceHipsHeight.toFixed(2))
    }
  };
}

/**
 * Wendet per-Clip-Konfiguration (Root-Motion-Sperre, Hüft-Skalierung, Trim)
 * auf einen Clip an, ohne den Original-Clip zu verändern.
 */
export function buildProcessedClip(rawClip, clipConfig, targetRig = null) {
  const cfg = createDefaultClipConfig(clipConfig);
  const fps = 30;
  let workingClip = rawClip;

  // Optionales Trimmen per Start-/End-Zeitpunkt
  const hasTrimStart = typeof cfg.trimStart === 'number' && cfg.trimStart > 0.01;
  const hasTrimEnd =
    typeof cfg.trimEnd === 'number' &&
    cfg.trimEnd > 0 &&
    cfg.trimEnd < rawClip.duration - 0.02;

  if (hasTrimStart || hasTrimEnd) {
    const startSec = Math.max(0, cfg.trimStart || 0);
    const endSec = Math.max(startSec + 0.05, cfg.trimEnd || rawClip.duration);
    const startFrame = Math.floor(startSec * fps);
    const endFrame = Math.max(startFrame + 2, Math.floor(endSec * fps));
    workingClip = THREE.AnimationUtils.subclip(rawClip, rawClip.name, startFrame, endFrame, fps);
  } else {
    workingClip = rawClip.clone();
  }

  const rootLock = cfg.rootLock || 'xz';
  const motionScale = typeof cfg.hipsMotionScale === 'number' ? cfg.hipsMotionScale : 1.0;

  if (rootLock === 'off' && Math.abs(motionScale - 1.0) < 0.001) {
    return workingClip;
  }

  const tmpVec = new THREE.Vector3();
  const qInv = targetRig ? targetRig.hipsParentWorldQuat.clone().invert() : null;

  workingClip.tracks.forEach((track, idx) => {
    if (!track.name.endsWith('.position')) return;
    const nodePart = track.name.slice(0, track.name.lastIndexOf('.'));
    if (!isHipsBoneCanonical(canonicalizeBoneName(nodePart))) return;

    const vals = track.values;
    if (vals.length < 3) return;

    // Falls es ein retargeteter Mixamo-Track (ungetrimmt) mit Metadaten ist, exakt im Y-Up-Raum sperren
    const origTrack = !hasTrimStart && !hasTrimEnd ? rawClip.tracks[idx] : null;
    if (origTrack && origTrack._mixamoMeta) {
      const { rawDeltas, qPre, restHipsLocalPos } = origTrack._mixamoMeta;
      for (let i = 0; i < vals.length; i += 3) {
        let dx = rawDeltas[i] * motionScale;
        let dy = rawDeltas[i + 1] * motionScale;
        let dz = rawDeltas[i + 2] * motionScale;

        if (rootLock === 'xz') {
          dx = 0;
          dz = 0;
        } else if (rootLock === 'xyz') {
          dx = 0;
          dy = 0;
          dz = 0;
        }

        tmpVec.set(dx, dy, dz).applyQuaternion(qPre).add(restHipsLocalPos);
        vals[i] = tmpVec.x;
        vals[i + 1] = tmpVec.y;
        vals[i + 2] = tmpVec.z;
      }
      return;
    }

    // Allgemeiner Fall (eingebettete GLB-Clips oder getrimmte Sub-Clips):
    // In Welt-Y-Up-Delta umrechnen, XZ oder XYZ sperren und zurücktransformieren
    const x0 = vals[0];
    const y0 = vals[1];
    const z0 = vals[2];
    const qToWorld = targetRig ? targetRig.hipsParentWorldQuat : null;

    for (let i = 0; i < vals.length; i += 3) {
      tmpVec.set(vals[i] - x0, vals[i + 1] - y0, vals[i + 2] - z0);
      if (qToWorld) tmpVec.applyQuaternion(qToWorld);

      tmpVec.multiplyScalar(motionScale);
      if (rootLock === 'xz') {
        tmpVec.x = 0;
        tmpVec.z = 0;
      } else if (rootLock === 'xyz') {
        tmpVec.set(0, 0, 0);
      }

      if (qInv) tmpVec.applyQuaternion(qInv);
      vals[i] = x0 + tmpVec.x;
      vals[i + 1] = y0 + tmpVec.y;
      vals[i + 2] = z0 + tmpVec.z;
    }
  });

  return workingClip;
}
