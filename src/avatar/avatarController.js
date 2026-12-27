import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import {
  analyzeTargetRig,
  retargetMixamoClip,
  buildProcessedClip,
  createDefaultClipConfig
} from './mixamoRetarget.js';

/**
 * Erweiterbare State-Machine für Fabians komplettes Bewegungs- & Aktionsrepertoire.
 * Minigames können jeden Slot direkt auslösen (z. B. triggerPickup / triggerThrow / triggerAction).
 */
export const AVATAR_STATES = [
  { key: 'IDLE', label: 'Idle (Stehen)', kind: 'movement', hotkey: '–' },
  { key: 'WALK', label: 'Walk (Gehen)', kind: 'movement', hotkey: 'WASD / Stick' },
  { key: 'RUN', label: 'Run / Sprint', kind: 'movement', hotkey: 'Shift / R2' },
  { key: 'JUMP', label: 'Jump (Springen)', kind: 'jump', hotkey: 'Space / X' },
  { key: 'PICKUP', label: 'Aufheben (Bücken)', kind: 'interact', hotkey: 'E / ○' },
  { key: 'THROW', label: 'Werfen', kind: 'interact', hotkey: 'F / Q / △' },
  { key: 'CROUCH', label: 'Ducken (Toggle)', kind: 'pose', hotkey: 'C / L1' },
  { key: 'SIT', label: 'Sitzen (Toggle)', kind: 'pose', hotkey: '5' },
  { key: 'VICTORY', label: 'Jubeln (Victory)', kind: 'action', hotkey: '1 / R1' },
  { key: 'CLAP', label: 'Klatschen', kind: 'action', hotkey: '2' },
  { key: 'WAVE', label: 'Winken', kind: 'action', hotkey: '3' },
  { key: 'DANCE', label: 'Tanzen', kind: 'action', hotkey: '4' }
];

/**
 * Wiederverwendbares Avatar-Modul für Wichtel-Quest (Overworld & alle Minigames).
 * Kapselt GLB/FBX-Laden, Mixamo-Retargeting, Material-Fixes, State-Machine,
 * Sprung-Physik, Hand-Socket für Greifobjekte und Tastatur-/PS5-Controller-Steuerung.
 */
export function createWichtelAvatarController({
  targetHeight = 1.8,
  worldHalf = 25,
  onStatusChange = null
} = {}) {
  const gltfLoader = new GLTFLoader();
  const fbxLoader = new FBXLoader();

  const root = new THREE.Group();
  root.name = 'WichtelAvatarRoot';

  const adjustGroup = new THREE.Group();
  adjustGroup.name = 'WichtelAvatarAdjust';
  root.add(adjustGroup);

  const emptyStateMap = () => {
    const map = {};
    AVATAR_STATES.forEach(({ key }) => {
      map[key] = '';
    });
    return map;
  };

  const state = {
    isDummy: true,
    modelName: 'Standard-Dummy (1,80 m)',
    modelUrl: null,
    targetHeight,
    targetRig: null,
    rightHandBone: null,
    mixer: null,
    loadedMeshes: [],
    dummyParts: null,

    materialFix: {
      alphaFix: true,
      matteFix: true,
      faceSide: 'double'
    },

    calibration: {
      rotOffsetDeg: 0,
      userScale: 1.0,
      groundOffset: 0.0
    },

    globalSpeed: 1.0,
    blendTime: 0.2,
    procWalkFallback: true,

    clips: [],
    activeClipId: null,
    activeAction: null,

    stateMap: emptyStateMap(),

    playState: 'IDLE',
    activeActionSlot: null,
    actionTimer: 0,
    poseMode: null, // null | 'CROUCH' | 'SIT'
    pendingAnimEvent: null, // { slot, triggerRatio, fired, callback }

    player: {
      x: 0,
      y: 0,
      z: 0,
      vy: 0,
      grounded: true,
      angle: 0,
      speed: 0,
      walkSpeed: 3.1,
      runSpeed: 6.4,
      jumpVelocity: 6.6,
      gravity: 18.0,
      walkCycle: 0
    }
  };

  function emitChange(reason = 'update') {
    if (typeof onStatusChange === 'function') {
      onStatusChange(reason, state);
    }
  }

  function createDummyAvatar() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.55 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.65 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.75 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.16, 0.85, 0);
    const lLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, 0.24), pantsMat);
    lLegMesh.position.y = -0.425;
    lLegMesh.castShadow = true;
    leftLeg.add(lLegMesh);
    group.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.16, 0.85, 0);
    const rLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, 0.24), pantsMat);
    rLegMesh.position.y = -0.425;
    rLegMesh.castShadow = true;
    rightLeg.add(rLegMesh);
    group.add(rightLeg);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.3), bodyMat);
    torso.position.y = 1.16;
    torso.castShadow = true;
    group.add(torso);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.39, 1.42, 0);
    const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.18), bodyMat);
    lArmMesh.position.y = -0.25;
    lArmMesh.castShadow = true;
    leftArm.add(lArmMesh);
    group.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.39, 1.42, 0);
    const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.18), bodyMat);
    rArmMesh.position.y = -0.25;
    rArmMesh.castShadow = true;
    rightArm.add(rArmMesh);
    group.add(rightArm);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), skinMat);
    head.position.y = 1.64;
    head.castShadow = true;
    group.add(head);

    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.38, 12), hatMat);
    hat.position.y = 1.96;
    hat.castShadow = true;
    group.add(hat);

    state.dummyParts = { leftLeg, rightLeg, leftArm, rightArm };
    return group;
  }

  function clearAvatar() {
    if (state.mixer) {
      state.mixer.stopAllAction();
      state.mixer = null;
    }
    while (adjustGroup.children.length > 0) {
      adjustGroup.remove(adjustGroup.children[0]);
    }
    state.clips = [];
    state.loadedMeshes = [];
    state.targetRig = null;
    state.rightHandBone = null;
    state.activeClipId = null;
    state.activeAction = null;
    state.dummyParts = null;
    state.poseMode = null;
    state.activeActionSlot = null;
    state.actionTimer = 0;
    state.pendingAnimEvent = null;
    state.stateMap = emptyStateMap();
  }

  function loadDummy() {
    clearAvatar();
    adjustGroup.add(createDummyAvatar());
    state.isDummy = true;
    state.modelName = 'Standard-Dummy (1,80 m)';
    state.modelUrl = null;
    applyCalibration();
    emitChange('model');
  }

  function applyMaterialFixes() {
    const targetSide = state.materialFix.faceSide === 'double' ? THREE.DoubleSide : THREE.FrontSide;
    state.loadedMeshes.forEach((entry) => {
      const mats = Array.isArray(entry.mesh.material) ? entry.mesh.material : [entry.mesh.material];
      mats.forEach((mat) => {
        if (!mat) return;
        const orig = entry.originalMats.get(mat);
        if (!orig) return;

        if (state.materialFix.alphaFix) {
          mat.transparent = false;
          mat.opacity = 1.0;
          mat.depthWrite = true;
        } else {
          mat.transparent = orig.transparent;
          mat.opacity = orig.opacity;
          mat.depthWrite = orig.depthWrite;
        }

        if (state.materialFix.matteFix) {
          if ('metalness' in mat) mat.metalness = 0.0;
          if ('roughness' in mat) mat.roughness = Math.max(orig.roughness ?? 0.8, 0.75);
        } else {
          if ('metalness' in mat && orig.metalness !== undefined) mat.metalness = orig.metalness;
          if ('roughness' in mat && orig.roughness !== undefined) mat.roughness = orig.roughness;
        }

        mat.side = targetSide;
        mat.needsUpdate = true;
      });
    });
  }

  function applyCalibration() {
    adjustGroup.rotation.y = THREE.MathUtils.degToRad(state.calibration.rotOffsetDeg);
    adjustGroup.scale.setScalar(state.calibration.userScale);
    adjustGroup.position.y = state.calibration.groundOffset;
  }

  function rebuildClip(entry) {
    entry.processedClip = buildProcessedClip(entry.rawClip, entry.config, state.targetRig);
    if (state.activeClipId === entry.id && state.mixer) {
      playClip(entry.id, 0.06, true);
    }
  }

  function autoAssignClipToState(entry) {
    const n = (entry.name || '').toLowerCase();
    const isMixamo = entry.sourceType === 'mixamo';

    if ((!state.stateMap.IDLE || (isMixamo && n === 'idle')) && (n === 'idle' || n.includes('armature|idle'))) {
      state.stateMap.IDLE = entry.id;
    } else if ((!state.stateMap.WALK || isMixamo) && (n.includes('walk') || n.includes('geh'))) {
      state.stateMap.WALK = entry.id;
    } else if ((!state.stateMap.RUN || isMixamo) && (n.includes('run') || n.includes('sprint') || n.includes('jog'))) {
      state.stateMap.RUN = entry.id;
    } else if ((!state.stateMap.JUMP || isMixamo) && (n.includes('jump') || n.includes('spring'))) {
      state.stateMap.JUMP = entry.id;
    } else if ((!state.stateMap.PICKUP || isMixamo) && (n.includes('pick') || n.includes('grab') || n.includes('aufheb'))) {
      state.stateMap.PICKUP = entry.id;
    } else if ((!state.stateMap.THROW || isMixamo) && (n.includes('throw') || n.includes('wurf') || n.includes('toss'))) {
      state.stateMap.THROW = entry.id;
    } else if ((!state.stateMap.CROUCH || isMixamo) && (n.includes('crouch') || n.includes('duck'))) {
      state.stateMap.CROUCH = entry.id;
    } else if ((!state.stateMap.SIT || isMixamo) && (n.includes('sit') || n.includes('sitz'))) {
      state.stateMap.SIT = entry.id;
    } else if ((!state.stateMap.VICTORY || isMixamo) && (n.includes('victor') || n.includes('cheer') || n.includes('jubel'))) {
      state.stateMap.VICTORY = entry.id;
    } else if ((!state.stateMap.CLAP || isMixamo) && (n.includes('clap') || n.includes('klatsch'))) {
      state.stateMap.CLAP = entry.id;
    } else if (!state.stateMap.WAVE && (n.includes('wav') || n.includes('wink'))) {
      state.stateMap.WAVE = entry.id;
    } else if (!state.stateMap.DANCE && (n.includes('danc') || n.includes('daning') || n.includes('tanz'))) {
      state.stateMap.DANCE = entry.id;
    }
  }

  function mountAvatarObject(rootObj, animations, modelName, modelUrl = null) {
    clearAvatar();

    let meshIdx = 1;
    rootObj.traverse((child) => {
      if (child.isMesh || child.isSkinnedMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.frustumCulled = false;

        const origMap = new Map();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (!m) return;
          origMap.set(m, {
            transparent: m.transparent,
            opacity: m.opacity,
            depthWrite: m.depthWrite,
            metalness: m.metalness,
            roughness: m.roughness,
            side: m.side
          });
        });

        state.loadedMeshes.push({
          name: child.name || `Mesh_${meshIdx++}`,
          mesh: child,
          isSkinned: Boolean(child.isSkinnedMesh),
          originalMats: origMap
        });
      }
    });

    rootObj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rootObj);
    const size = box.getSize(new THREE.Vector3());
    const rawH = size.y > 0.001 ? size.y : targetHeight;
    const scaleFactor = targetHeight / rawH;
    rootObj.scale.setScalar(scaleFactor);
    rootObj.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(rootObj);
    const center = scaledBox.getCenter(new THREE.Vector3());
    rootObj.position.x -= center.x;
    rootObj.position.z -= center.z;
    rootObj.position.y -= scaledBox.min.y;

    const wrapper = new THREE.Group();
    wrapper.add(rootObj);
    adjustGroup.add(wrapper);

    // Rig-Analyse im komplett unrotierten Zustand (sowohl root als auch adjustGroup!)
    const savedRootRotX = root.rotation.x;
    const savedRootRotY = root.rotation.y;
    const savedRootRotZ = root.rotation.z;
    const savedRotY = adjustGroup.rotation.y;
    const savedScale = adjustGroup.scale.x;
    const savedPosY = adjustGroup.position.y;
    root.rotation.set(0, 0, 0);
    adjustGroup.rotation.set(0, 0, 0);
    adjustGroup.scale.setScalar(1);
    adjustGroup.position.set(0, 0, 0);
    root.updateMatrixWorld(true);

    state.targetRig = analyzeTargetRig(rootObj, animations || []);
    state.rightHandBone =
      state.targetRig.boneMap.get('righthandmiddle1') ||
      state.targetRig.boneMap.get('righthand') ||
      state.targetRig.boneMap.get('rightforearm') ||
      null;

    root.rotation.set(savedRootRotX, savedRootRotY, savedRootRotZ);
    adjustGroup.rotation.y = savedRotY;
    adjustGroup.scale.setScalar(savedScale);
    adjustGroup.position.y = savedPosY;
    root.updateMatrixWorld(true);

    state.isDummy = false;
    state.modelName = modelName;
    state.modelUrl = modelUrl;

    applyMaterialFixes();
    applyCalibration();

    state.mixer = new THREE.AnimationMixer(rootObj);

    (animations || []).forEach((clip, idx) => {
      const id = `emb_${idx}`;
      const lower = (clip.name || '').toLowerCase();
      const isOneShot = lower.includes('wav') || lower.includes('jump') || lower.includes('throw');
      const entry = {
        id,
        name: clip.name || `Clip ${idx + 1}`,
        rawClip: clip,
        processedClip: null,
        sourceType: 'embedded',
        sourceUrl: modelUrl,
        sourceFileName: modelName,
        config: createDefaultClipConfig({
          loop: isOneShot ? 'once' : 'repeat',
          rootLock: 'xz',
          trimEnd: Number(clip.duration.toFixed(2))
        }),
        stats: {
          matchedBoneCount: state.targetRig.boneMap.size,
          unmatchedBoneCount: 0,
          trackCount: clip.tracks.length
        }
      };
      entry.processedClip = buildProcessedClip(entry.rawClip, entry.config, state.targetRig);
      state.clips.push(entry);
      autoAssignClipToState(entry);
    });

    const preferredIdle = state.clips.find((c) => c.name === 'Armature|Idle');
    if (preferredIdle) state.stateMap.IDLE = preferredIdle.id;
    if (!state.stateMap.IDLE && state.clips.length > 0) state.stateMap.IDLE = state.clips[0].id;

    emitChange('model');
    return state;
  }

  function loadAvatarFromUrl(url, displayName = null) {
    const fileName = displayName || url.split('/').pop().split('?')[0];
    const lower = fileName.toLowerCase();
    return new Promise((resolve, reject) => {
      if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
        gltfLoader.load(
          url,
          (gltf) => resolve(mountAvatarObject(gltf.scene, gltf.animations || [], fileName, url)),
          undefined,
          reject
        );
      } else if (lower.endsWith('.fbx')) {
        fbxLoader.load(
          url,
          (fbx) => resolve(mountAvatarObject(fbx, fbx.animations || [], fileName, url)),
          undefined,
          reject
        );
      } else {
        reject(new Error(`Nicht unterstütztes Avatar-Format: ${fileName}`));
      }
    });
  }

  function loadAvatarFromFile(file) {
    const url = URL.createObjectURL(file);
    return loadAvatarFromUrl(url, file.name).finally(() => URL.revokeObjectURL(url));
  }

  function addMixamoAnimationFromUrl(url, options = {}) {
    if (!state.targetRig || !state.mixer) {
      return Promise.reject(new Error('Bitte zuerst einen 3D-Avatar laden.'));
    }

    const fileName = options.fileName || url.split('/').pop().split('?')[0];
    const baseName = options.name || fileName.replace(/\.(fbx|glb|gltf)$/i, '').replace(/_/g, ' ');
    const lower = fileName.toLowerCase();

    const handleLoaded = (sourceScene, sourceAnims) => {
      if (!sourceAnims || sourceAnims.length === 0) {
        throw new Error(`Keine Animationsdaten in "${fileName}" gefunden.`);
      }

      const addedEntries = [];
      sourceAnims.forEach((srcClip, idx) => {
        const label = sourceAnims.length === 1 ? baseName : `${baseName}_${idx + 1}`;
        const { clip: retargeted, stats } = retargetMixamoClip({
          sourceClip: srcClip,
          sourceScene,
          targetRig: state.targetRig,
          clipName: label
        });

        const lowerName = label.toLowerCase();
        const isOneShot =
          options.loop === 'once' ||
          lowerName.includes('jump') ||
          lowerName.includes('throw') ||
          lowerName.includes('pick') ||
          lowerName.includes('victory') ||
          lowerName.includes('wav');

        const entry = {
          id: `mix_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
          name: label,
          rawClip: retargeted,
          processedClip: null,
          sourceType: 'mixamo',
          sourceUrl: options.persistUrl || (url.startsWith('blob:') ? null : url),
          sourceFileName: fileName,
          config: createDefaultClipConfig({
            speed: options.speed ?? 1.0,
            loop: options.loop ?? (isOneShot ? 'once' : 'repeat'),
            rootLock: options.rootLock ?? 'xz',
            hipsMotionScale: options.hipsMotionScale ?? 1.0,
            trimStart: options.trimStart ?? 0,
            trimEnd: options.trimEnd ?? Number(retargeted.duration.toFixed(2)),
            fadeTime: options.fadeTime ?? null
          }),
          stats
        };
        entry.processedClip = buildProcessedClip(entry.rawClip, entry.config, state.targetRig);
        state.clips.push(entry);

        if (options.state && options.state in state.stateMap) {
          state.stateMap[options.state] = entry.id;
        } else {
          autoAssignClipToState(entry);
        }
        addedEntries.push(entry);
      });

      emitChange('clips');
      return addedEntries;
    };

    return new Promise((resolve, reject) => {
      if (lower.endsWith('.fbx')) {
        fbxLoader.load(
          url,
          (fbx) => {
            try {
              resolve(handleLoaded(fbx, fbx.animations || []));
            } catch (err) {
              reject(err);
            }
          },
          undefined,
          reject
        );
      } else if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
        gltfLoader.load(
          url,
          (gltf) => {
            try {
              resolve(handleLoaded(gltf.scene, gltf.animations || []));
            } catch (err) {
              reject(err);
            }
          },
          undefined,
          reject
        );
      } else {
        reject(new Error(`Nicht unterstütztes Animationsformat: ${fileName}`));
      }
    });
  }

  function addMixamoAnimationFromFile(file, options = {}) {
    const url = URL.createObjectURL(file);
    return addMixamoAnimationFromUrl(url, { ...options, fileName: file.name, persistUrl: null }).finally(() =>
      URL.revokeObjectURL(url)
    );
  }

  function createSubClip(sourceId, customName, trimStart, trimEnd) {
    const src = state.clips.find((c) => c.id === sourceId);
    if (!src) return null;
    const fps = 30;
    const startFrame = Math.floor(Math.max(0, trimStart) * fps);
    const endFrame = Math.max(startFrame + 2, Math.floor(Math.min(src.rawClip.duration, trimEnd) * fps));
    const subRaw = THREE.AnimationUtils.subclip(src.rawClip, customName, startFrame, endFrame, fps);

    const entry = {
      id: `sub_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name: customName,
      rawClip: subRaw,
      processedClip: null,
      sourceType: 'subclip',
      sourceId: src.id,
      sourceFileName: src.sourceFileName,
      sourceStart: Number(trimStart.toFixed(2)),
      sourceEnd: Number(trimEnd.toFixed(2)),
      config: createDefaultClipConfig({
        ...src.config,
        trimStart: 0,
        trimEnd: Number(subRaw.duration.toFixed(2))
      }),
      stats: src.stats
    };
    entry.processedClip = buildProcessedClip(entry.rawClip, entry.config, state.targetRig);
    state.clips.push(entry);
    emitChange('clips');
    return entry;
  }

  function removeClip(clipId) {
    const idx = state.clips.findIndex((c) => c.id === clipId);
    if (idx === -1) return false;
    state.clips.splice(idx, 1);

    Object.keys(state.stateMap).forEach((k) => {
      if (state.stateMap[k] === clipId) state.stateMap[k] = '';
    });

    if (state.activeClipId === clipId) {
      state.activeClipId = null;
      if (state.activeAction) {
        state.activeAction.stop();
        state.activeAction = null;
      }
    }
    emitChange('clips');
    return true;
  }

  function updateClipConfig(clipId, partialConfig) {
    const entry = state.clips.find((c) => c.id === clipId);
    if (!entry) return null;
    Object.assign(entry.config, partialConfig);
    rebuildClip(entry);
    emitChange('clipConfig');
    return entry;
  }

  function playClip(clipId, fadeTimeOverride = null, forceRestart = false) {
    const entry = state.clips.find((c) => c.id === clipId);
    if (!state.mixer || !entry || !entry.processedClip) return null;
    if (state.activeClipId === clipId && !forceRestart && state.activeAction) {
      state.activeAction.setEffectiveTimeScale(entry.config.speed * state.globalSpeed);
      return state.activeAction;
    }

    const fade = fadeTimeOverride ?? entry.config.fadeTime ?? state.blendTime;
    const nextAction = state.mixer.clipAction(entry.processedClip);
    nextAction.reset();

    if (entry.config.loop === 'once') {
      nextAction.setLoop(THREE.LoopOnce, 1);
      nextAction.clampWhenFinished = true;
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.clampWhenFinished = false;
    }

    nextAction.setEffectiveWeight(1);
    nextAction.setEffectiveTimeScale(entry.config.speed * state.globalSpeed);
    nextAction.play();

    if (state.activeAction && state.activeAction !== nextAction) {
      state.activeAction.crossFadeTo(nextAction, fade, true);
    }

    state.activeClipId = clipId;
    state.activeAction = nextAction;
    return nextAction;
  }

  function triggerJump() {
    if (!state.player.grounded) return false;
    state.poseMode = null;
    state.player.grounded = false;
    state.player.vy = state.player.jumpVelocity;
    state.activeActionSlot = null;
    state.actionTimer = 0;
    state.pendingAnimEvent = null;
    if (state.stateMap.JUMP) {
      playClip(state.stateMap.JUMP, 0.08, true);
    }
    return true;
  }

  function togglePose(poseKey) {
    if (!state.player.grounded) return false;
    if (state.poseMode === poseKey) {
      state.poseMode = null;
      return false;
    }
    state.poseMode = poseKey;
    state.activeActionSlot = null;
    state.actionTimer = 0;
    state.pendingAnimEvent = null;
    if (state.stateMap[poseKey]) {
      playClip(state.stateMap[poseKey], 0.18, true);
    }
    return true;
  }

  function triggerAction(slotKey, { onEvent = null, eventRatio = 0.4 } = {}) {
    const clipId = state.stateMap[slotKey];
    if (!clipId) {
      if (typeof onEvent === 'function') onEvent();
      return false;
    }
    const entry = state.clips.find((c) => c.id === clipId);
    if (!entry) {
      if (typeof onEvent === 'function') onEvent();
      return false;
    }
    state.poseMode = null;
    state.activeActionSlot = slotKey;
    const effSpeed = Math.max(0.2, entry.config.speed * state.globalSpeed);
    const dur = Math.max(0.45, entry.processedClip.duration / effSpeed);
    state.actionTimer = entry.config.loop === 'once' ? dur : Math.max(2.4, dur);
    state.pendingAnimEvent =
      typeof onEvent === 'function'
        ? { slot: slotKey, triggerRatio: eventRatio, fired: false, callback: onEvent }
        : null;
    playClip(clipId, 0.12, true);
    return true;
  }

  function triggerPickup(onGrab = null) {
    return triggerAction('PICKUP', { onEvent: onGrab, eventRatio: 0.42 });
  }

  function triggerThrow(onRelease = null) {
    return triggerAction('THROW', { onEvent: onRelease, eventRatio: 0.36 });
  }

  /**
   * Liefert die aktuelle Welt-Position & -Rotation von Fabians rechter Hand
   * (maßstabsfrei, damit gehaltene Flaschen/Holzscheite 1:1 in Weltgröße bleiben).
   */
  function getRightHandWorldTransform(outPos = new THREE.Vector3(), outQuat = new THREE.Quaternion()) {
    root.updateMatrixWorld(true);
    if (state.rightHandBone) {
      state.rightHandBone.getWorldPosition(outPos);
      state.rightHandBone.getWorldQuaternion(outQuat);
      return true;
    }
    // Fallback für Dummy
    outPos.set(
      state.player.x + Math.cos(state.player.angle) * 0.35 + Math.sin(state.player.angle) * 0.25,
      state.player.y + 1.05,
      state.player.z - Math.sin(state.player.angle) * 0.35 + Math.cos(state.player.angle) * 0.25
    );
    outQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, state.player.angle);
    return false;
  }

  function facePoint(targetX, targetZ) {
    const dx = targetX - state.player.x;
    const dz = targetZ - state.player.z;
    if (dx * dx + dz * dz > 0.001) {
      state.player.angle = Math.atan2(dx, dz);
      root.rotation.y = state.player.angle;
    }
  }

  function resetPosition() {
    const p = state.player;
    p.x = 0;
    p.y = 0;
    p.z = 0;
    p.vy = 0;
    p.grounded = true;
    p.angle = 0;
    p.speed = 0;
    state.poseMode = null;
    state.activeActionSlot = null;
    state.actionTimer = 0;
    state.pendingAnimEvent = null;
    root.position.set(0, 0, 0);
    root.rotation.y = 0;
  }

  const camForward = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const moveDir = new THREE.Vector3();

  function updatePlayMode(dt, input, camera) {
    const p = state.player;
    const prevX = p.x;
    const prevZ = p.z;

    // Während Aufheben/Werfen Bewegung kurz drosseln, damit die Animation sauber sitzt
    const isLockedAction = state.activeActionSlot === 'PICKUP' || state.activeActionSlot === 'THROW';
    const isHoldingItem = Boolean(input.aimMode) && !isLockedAction;
    const isStrafeAim = Boolean(input.aimCameraActive) && !isLockedAction;

    camera.getWorldDirection(camForward);
    camForward.y = 0;
    if (camForward.lengthSq() < 1e-6) camForward.set(0, 0, -1);
    camForward.normalize();
    camRight.crossVectors(camForward, THREE.Object3D.DEFAULT_UP).normalize();

    moveDir.set(0, 0, 0);
    if (!isLockedAction) {
      moveDir.addScaledVector(camForward, -input.moveZ);
      moveDir.addScaledVector(camRight, input.moveX);
    }

    // Feine Drehung auf der Stelle (Pfeiltasten / Maus / Rechter Stick)
    const hasFineYaw = typeof input.fineYawDelta === 'number' && Math.abs(input.fineYawDelta) > 1e-5;
    if (hasFineYaw && !isLockedAction) {
      p.angle += input.fineYawDelta;
    }

    const mag = Math.min(1, moveDir.length());
    if (mag > 0.02) {
      state.poseMode = null;
      moveDir.normalize();
      const baseSpd = isStrafeAim
        ? p.walkSpeed * 0.62
        : isHoldingItem
          ? (input.sprint ? p.runSpeed * 0.78 : p.walkSpeed * 0.85)
          : (input.sprint ? p.runSpeed : p.walkSpeed);
      const targetSpd = baseSpd * mag;
      p.speed = THREE.MathUtils.lerp(p.speed, targetSpd, Math.min(1, dt * 12));
      p.x = THREE.MathUtils.clamp(p.x + moveDir.x * p.speed * dt, -worldHalf + 1, worldHalf - 1);
      p.z = THREE.MathUtils.clamp(p.z + moveDir.z * p.speed * dt, -worldHalf + 1, worldHalf - 1);

      // In der Zielkamera (oder während aktiv fein gedreht wird) bleibt Fabians Zielrichtung fix (Strafe-Laufen!)
      if (!isStrafeAim && !hasFineYaw) {
        const targetAngle = Math.atan2(moveDir.x, moveDir.z);
        let diff = targetAngle - p.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.angle += diff * Math.min(1, dt * 12);
      }

      if (state.activeActionSlot && !isLockedAction && p.grounded) {
        state.activeActionSlot = null;
        state.actionTimer = 0;
      }
    } else {
      p.speed = THREE.MathUtils.lerp(p.speed, 0, Math.min(1, dt * 14));
      if (p.speed < 0.05) p.speed = 0;
    }

    if (input.jumpTrigger && !isLockedAction) {
      triggerJump();
    }
    if (!p.grounded) {
      p.vy -= p.gravity * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0;
        p.vy = 0;
        p.grounded = true;
      }
    }

    if (input.poseToggle && p.grounded && !isLockedAction) {
      togglePose(input.poseToggle);
    }
    if (input.actionTrigger && p.grounded && !isLockedAction) {
      triggerAction(input.actionTrigger);
    }

    if (state.actionTimer > 0) {
      state.actionTimer -= dt;
      // Zeitgenaues Event für Aufheben / Wurf-Release prüfen
      if (state.pendingAnimEvent && !state.pendingAnimEvent.fired && state.activeAction) {
        const clipDur = Math.max(0.05, state.activeAction.getClip().duration);
        const ratio = state.activeAction.time / clipDur;
        if (ratio >= state.pendingAnimEvent.triggerRatio) {
          state.pendingAnimEvent.fired = true;
          const cb = state.pendingAnimEvent.callback;
          if (typeof cb === 'function') cb();
        }
      }
      if (state.actionTimer <= 0) {
        // Sicherheits-Fallback: falls Event wegen kurzer Dauer noch nicht gefeuert wurde
        if (state.pendingAnimEvent && !state.pendingAnimEvent.fired) {
          state.pendingAnimEvent.fired = true;
          const cb = state.pendingAnimEvent.callback;
          if (typeof cb === 'function') cb();
        }
        state.pendingAnimEvent = null;
        state.activeActionSlot = null;
      }
    }

    // Aktiven Play-State ermitteln
    if (!p.grounded) {
      state.playState = 'JUMP';
    } else if (state.activeActionSlot) {
      state.playState = state.activeActionSlot;
    } else if (p.speed > 4.4) {
      state.playState = 'RUN';
    } else if (p.speed > 0.15) {
      state.playState = 'WALK';
    } else if (state.poseMode) {
      state.playState = state.poseMode;
    } else {
      state.playState = 'IDLE';
    }

    root.position.set(p.x, p.y, p.z);
    root.rotation.y = p.angle;

    const desiredClipId =
      state.stateMap[state.playState] ||
      (state.playState === 'RUN' ? state.stateMap.WALK : '') ||
      state.stateMap.IDLE;

    const hasWalkClip = Boolean(state.stateMap.WALK || state.stateMap.RUN);

    if (state.mixer && desiredClipId) {
      playClip(desiredClipId, null, false);
      state.mixer.timeScale = 1;
      state.mixer.update(dt);
    }

    const useProc = state.isDummy || (state.procWalkFallback && !hasWalkClip);
    if (useProc && p.speed > 0.15 && p.grounded) {
      p.walkCycle += dt * p.speed * 3.1;
      adjustGroup.position.y = state.calibration.groundOffset + Math.abs(Math.sin(p.walkCycle)) * 0.07;
      adjustGroup.rotation.z = Math.sin(p.walkCycle) * 0.04;
      if (state.dummyParts) {
        const s = Math.sin(p.walkCycle) * 0.65;
        state.dummyParts.leftLeg.rotation.x = s;
        state.dummyParts.rightLeg.rotation.x = -s;
        state.dummyParts.leftArm.rotation.x = -s * 0.8;
        state.dummyParts.rightArm.rotation.x = s * 0.8;
      }
    } else {
      adjustGroup.position.y = THREE.MathUtils.lerp(
        adjustGroup.position.y,
        state.calibration.groundOffset,
        Math.min(1, dt * 10)
      );
      adjustGroup.rotation.z = THREE.MathUtils.lerp(adjustGroup.rotation.z, 0, Math.min(1, dt * 10));
      if (state.dummyParts) {
        state.dummyParts.leftLeg.rotation.x *= 0.85;
        state.dummyParts.rightLeg.rotation.x *= 0.85;
        state.dummyParts.leftArm.rotation.x *= 0.85;
        state.dummyParts.rightArm.rotation.x *= 0.85;
      }
    }

    return { dx: p.x - prevX, dz: p.z - prevZ };
  }

  function exportConfig(extra = {}) {
    const resolveName = (id) => {
      const c = state.clips.find((x) => x.id === id);
      return c ? c.name : null;
    };

    const stateMappings = {};
    AVATAR_STATES.forEach(({ key }) => {
      stateMappings[key] = resolveName(state.stateMap[key]);
    });

    return {
      schemaVersion: 'wichtel-avatar-v3.1',
      model: {
        name: state.modelName,
        url: state.modelUrl
      },
      materialFix: {
        alphaBlendFix: state.materialFix.alphaFix,
        pbrMatteFix: state.materialFix.matteFix,
        faceCulling: state.materialFix.faceSide === 'double' ? 'DoubleSide' : 'FrontSide',
        hiddenMeshes: state.loadedMeshes.filter((m) => !m.mesh.visible).map((m) => m.name)
      },
      calibration: {
        yRotationDeg: state.calibration.rotOffsetDeg,
        scale: state.calibration.userScale,
        groundOffsetY: state.calibration.groundOffset
      },
      animation: {
        globalSpeed: state.globalSpeed,
        blendTime: state.blendTime,
        proceduralWalkFallback: state.procWalkFallback
      },
      stateMappings,
      clips: state.clips.map((c) => ({
        name: c.name,
        sourceType: c.sourceType,
        sourceFileName: c.sourceFileName,
        sourceUrl: c.sourceUrl || null,
        config: { ...c.config }
      })),
      ...extra
    };
  }

  function applyImportedConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    if (cfg.materialFix) {
      if (typeof cfg.materialFix.alphaBlendFix === 'boolean') state.materialFix.alphaFix = cfg.materialFix.alphaBlendFix;
      if (typeof cfg.materialFix.pbrMatteFix === 'boolean') state.materialFix.matteFix = cfg.materialFix.pbrMatteFix;
      if (cfg.materialFix.faceCulling) {
        state.materialFix.faceSide = cfg.materialFix.faceCulling === 'FrontSide' ? 'front' : 'double';
      }
      if (Array.isArray(cfg.materialFix.hiddenMeshes)) {
        const hidden = new Set(cfg.materialFix.hiddenMeshes);
        state.loadedMeshes.forEach((m) => {
          m.mesh.visible = !hidden.has(m.name);
        });
      }
      applyMaterialFixes();
    }
    if (cfg.calibration) {
      if (typeof cfg.calibration.yRotationDeg === 'number') state.calibration.rotOffsetDeg = cfg.calibration.yRotationDeg;
      if (typeof cfg.calibration.scale === 'number') state.calibration.userScale = cfg.calibration.scale;
      if (typeof cfg.calibration.groundOffsetY === 'number') state.calibration.groundOffset = cfg.calibration.groundOffsetY;
      applyCalibration();
    }
    if (cfg.animation) {
      if (typeof cfg.animation.globalSpeed === 'number') state.globalSpeed = cfg.animation.globalSpeed;
      if (typeof cfg.animation.blendTime === 'number') state.blendTime = cfg.animation.blendTime;
      if (typeof cfg.animation.proceduralWalkFallback === 'boolean') {
        state.procWalkFallback = cfg.animation.proceduralWalkFallback;
      }
    }
    if (Array.isArray(cfg.clips)) {
      cfg.clips.forEach((saved) => {
        const match = state.clips.find((c) => c.name === saved.name);
        if (match && saved.config) {
          Object.assign(match.config, saved.config);
          rebuildClip(match);
        }
      });
    }
    if (cfg.stateMappings) {
      Object.entries(cfg.stateMappings).forEach(([slot, clipName]) => {
        if (!(slot in state.stateMap)) return;
        const found = clipName ? state.clips.find((c) => c.name === clipName) : null;
        state.stateMap[slot] = found ? found.id : '';
      });
    }
    emitChange('import');
  }

  return {
    root,
    adjustGroup,
    state,
    loadDummy,
    loadAvatarFromUrl,
    loadAvatarFromFile,
    addMixamoAnimationFromUrl,
    addMixamoAnimationFromFile,
    createSubClip,
    removeClip,
    updateClipConfig,
    rebuildClip,
    applyMaterialFixes,
    applyCalibration,
    playClip,
    triggerJump,
    togglePose,
    triggerAction,
    triggerPickup,
    triggerThrow,
    getRightHandWorldTransform,
    facePoint,
    resetPosition,
    updatePlayMode,
    exportConfig,
    applyImportedConfig
  };
}
