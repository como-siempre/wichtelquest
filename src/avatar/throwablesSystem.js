import * as THREE from 'three';

/**
 * Wiederverwendbares Greif-, Aufheben-, Feinziel- & Wurf-Physik-Modul für Wichtel-Quest
 * (Basis für „Kuh aus Stein“ & „Biber & Brennholz“ – inkl. Zielscheibe & beweglichem Low-Poly-Biber).
 */
export function createThrowablesSystem({
  scene,
  avatar,
  worldHalf = 24,
  onToast = null,
  onScoreChange = null
}) {
  const group = new THREE.Group();
  group.name = 'WichtelThrowablesSandbox';
  scene.add(group);

  const items = [];
  const particles = [];
  const MAX_AMMO_PER_PICKUP = 3;
  let heldItem = null;
  let nearbyItem = null;
  let ammoRemaining = 0;
  let ammoKind = null;
  let pendingRespawnTimer = 0;
  let score = 0;

  const aim = {
    pitchDeg: 24,
    minPitchDeg: 8,
    maxPitchDeg: 62,
    willHitTarget: false,
    lockedTargetName: null, // 'Zielscheibe' | 'Biber' | null
    predictedImpact: new THREE.Vector3()
  };

  const GRAVITY = 14.5;

  // Synthetischer Treffer-Sound (Web Audio API)
  let audioCtx = null;
  function playHitSound(isBeaver = false) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = isBeaver ? 'sine' : 'triangle';
      if (isBeaver) {
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(1320, now + 0.09);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
      } else {
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.exponentialRampToValueAtTime(1180, now + 0.14);
      }
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    } catch {
      // Audio optional
    }
  }

  const _segAB = new THREE.Vector3();
  const _segAP = new THREE.Vector3();
  const _segClosest = new THREE.Vector3();
  function distancePointToSegment(point, segA, segB) {
    _segAB.subVectors(segB, segA);
    const lenSq = _segAB.lengthSq();
    if (lenSq < 1e-8) return point.distanceTo(segA);
    _segAP.subVectors(point, segA);
    const t = THREE.MathUtils.clamp(_segAP.dot(_segAB) / lenSq, 0, 1);
    _segClosest.copy(segA).addScaledVector(_segAB, t);
    return _segClosest.distanceTo(point);
  }

  // =========================================================================
  // 1. STATISCHES ZIEL: ZIELSCHEIBE (+1 Punkt)
  // =========================================================================
  const targetPos = new THREE.Vector3(-4.2, 0, -7.2);
  const targetBullWorld = new THREE.Vector3(targetPos.x, 1.65, targetPos.z);
  const TARGET_HIT_RADIUS = 1.2;
  let targetHitFlash = 0;

  const targetGroup = new THREE.Group();
  targetGroup.position.copy(targetPos);

  const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const targetMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 });
  const ringRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 });
  const ringWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });

  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 1.3), pedestalMat);
  pedestal.position.y = 0.35;
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  targetGroup.add(pedestal);

  const bullOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 24), ringRedMat);
  bullOuter.rotation.x = Math.PI / 2;
  bullOuter.position.set(0, 1.65, 0.3);
  bullOuter.castShadow = true;
  targetGroup.add(bullOuter);

  const bullMid = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 24), ringWhiteMat);
  bullMid.rotation.x = Math.PI / 2;
  bullMid.position.set(0, 1.65, 0.31);
  targetGroup.add(bullMid);

  const bullCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 24), ringRedMat);
  bullCenter.rotation.x = Math.PI / 2;
  bullCenter.position.set(0, 1.65, 0.32);
  targetGroup.add(bullCenter);

  const standPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.0, 12), targetMat);
  standPost.position.set(0, 1.05, 0.2);
  targetGroup.add(standPost);

  targetGroup.rotation.y = Math.atan2(-targetPos.x, -targetPos.z);
  group.add(targetGroup);

  // =========================================================================
  // 2. BEWEGLICHES ZIEL: LOW-POLY-BIBER (+2 Punkte, Basis für „Biber & Brennholz“)
  // =========================================================================
  const beaver = {
    speedMode: 'normal', // 'pause' | 'slow' | 'normal' | 'fast'
    phase: 0,
    pauseTimer: 0,
    nextPauseIn: 4.5,
    scareTimer: 0,
    hitFlash: 0,
    hitRadius: 0.95,
    hits: 0,
    worldCenter: new THREE.Vector3(1.5, 0.55, -7.8)
  };

  const beaverGroup = new THREE.Group();
  beaverGroup.name = 'MovingBeaverTarget';
  const beaverFurMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.88, metalness: 0.04 });
  const beaverBellyMat = new THREE.MeshStandardMaterial({ color: 0xa67346, roughness: 0.9 });
  const beaverTailMat = new THREE.MeshStandardMaterial({ color: 0x3b2c25, roughness: 0.78 });
  const beaverToothMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.35 });
  const beaverEyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

  const beaverVisual = new THREE.Group();
  beaverGroup.add(beaverVisual);

  // Runder Biber-Körper (etwas spielerisch-groß für gute Sichtbarkeit im Wurfspiel)
  const bBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.86), beaverFurMat);
  bBody.position.set(0, 0.42, 0);
  bBody.castShadow = true;
  bBody.receiveShadow = true;
  beaverVisual.add(bBody);

  const bBelly = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.64), beaverBellyMat);
  bBelly.position.set(0, 0.28, 0.02);
  beaverVisual.add(bBelly);

  // Kopf + Schnauze + Nagezähne
  const bHead = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.46), beaverFurMat);
  bHead.position.set(0, 0.62, 0.52);
  bHead.castShadow = true;
  beaverVisual.add(bHead);

  const bSnout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.18), beaverBellyMat);
  bSnout.position.set(0, 0.54, 0.78);
  beaverVisual.add(bSnout);

  const bNose = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.06), beaverTailMat);
  bNose.position.set(0, 0.59, 0.88);
  beaverVisual.add(bNose);

  [-0.045, 0.045].forEach((tx) => {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.04), beaverToothMat);
    tooth.position.set(tx, 0.44, 0.84);
    beaverVisual.add(tooth);
  });

  // Ohren & Augen
  [-0.18, 0.18].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.08), beaverFurMat);
    ear.position.set(ex, 0.86, 0.46);
    beaverVisual.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), beaverEyeMat);
    eye.position.set(ex * 1.05, 0.68, 0.74);
    beaverVisual.add(eye);
  });

  // 4 kurze Pfötchen
  const beaverPaws = [];
  [[-0.22, 0.28], [0.22, 0.28], [-0.24, -0.26], [0.24, -0.26]].forEach(([px, pz]) => {
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.18), beaverTailMat);
    paw.position.set(px, 0.1, pz);
    paw.castShadow = true;
    beaverVisual.add(paw);
    beaverPaws.push(paw);
  });

  // Unverkennbare flache Biber-Kelle (Schwanz)
  const beaverTailPivot = new THREE.Group();
  beaverTailPivot.position.set(0, 0.26, -0.44);
  const bTail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.66), beaverTailMat);
  bTail.position.set(0, -0.04, -0.32);
  bTail.rotation.x = 0.22;
  bTail.castShadow = true;
  beaverTailPivot.add(bTail);
  beaverVisual.add(beaverTailPivot);

  // Dezenter Ziel-Marker über dem Biber (schwebender Diamant)
  const beaverMarkerMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85 });
  const beaverMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), beaverMarkerMat);
  beaverMarker.position.set(0, 1.38, 0);
  beaverGroup.add(beaverMarker);

  beaverGroup.position.set(1.5, 0, -7.8);
  group.add(beaverGroup);

  function setBeaverSpeedMode(mode) {
    if (['pause', 'slow', 'normal', 'fast'].includes(mode)) {
      beaver.speedMode = mode;
    }
    return beaver.speedMode;
  }

  function updateBeaver(dt, elapsed) {
    const speedFactors = { pause: 0, slow: 0.45, normal: 0.88, fast: 1.48 };
    let spd = speedFactors[beaver.speedMode] ?? 0.88;

    // Kurzzeitiger Flucht-Sprint nach Treffer
    if (beaver.scareTimer > 0) {
      beaver.scareTimer -= dt;
      spd = Math.max(spd, 0.88) * 2.15;
    } else if (spd > 0) {
      // Gelegentliche kurze Knabber-Pause (macht das Spiel lebendig & fair!)
      if (beaver.pauseTimer > 0) {
        beaver.pauseTimer -= dt;
        spd = 0;
      } else {
        beaver.nextPauseIn -= dt;
        if (beaver.nextPauseIn <= 0) {
          beaver.pauseTimer = 1.1;
          beaver.nextPauseIn = 4.2 + Math.random() * 2.6;
        }
      }
    }

    const prevX = beaverGroup.position.x;
    const prevZ = beaverGroup.position.z;

    if (spd > 0) {
      beaver.phase += dt * spd;
    }

    // Geschwungene Lemniskate / Patrouillenbahn im vorderen Spielfeld (gut sichtbar & treffbar!)
    const centerX = 1.8;
    const centerZ = -7.8;
    const targetX = centerX + Math.sin(beaver.phase) * 5.2;
    const targetZ = centerZ + Math.sin(beaver.phase * 2.0) * 2.1;

    beaverGroup.position.x = targetX;
    beaverGroup.position.z = targetZ;

    const dx = targetX - prevX;
    const dz = targetZ - prevZ;
    if (dx * dx + dz * dz > 1e-6) {
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - beaverGroup.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      beaverGroup.rotation.y += diff * Math.min(1, dt * 10);
    }

    // Watschel- & Schwanz-Animation
    if (spd > 0) {
      const waddle = elapsed * (beaver.scareTimer > 0 ? 18 : 11);
      beaverVisual.rotation.z = Math.sin(waddle) * 0.12;
      beaverVisual.position.y = Math.abs(Math.sin(waddle)) * (beaver.scareTimer > 0 ? 0.22 : 0.08);
      beaverTailPivot.rotation.y = Math.sin(waddle * 0.8) * 0.25;
      beaverPaws.forEach((paw, idx) => {
        paw.position.z = (idx < 2 ? 0.28 : -0.26) + Math.sin(waddle + idx * Math.PI) * 0.08;
      });
    } else {
      beaverVisual.rotation.z = THREE.MathUtils.lerp(beaverVisual.rotation.z, 0, Math.min(1, dt * 10));
      beaverVisual.position.y = THREE.MathUtils.lerp(beaverVisual.position.y, 0, Math.min(1, dt * 10));
      beaverTailPivot.rotation.y = Math.sin(elapsed * 2.5) * 0.08;
    }

    // Treffer-Flash am Biber
    if (beaver.hitFlash > 0) {
      beaver.hitFlash -= dt;
      beaverFurMat.emissive.setHex(0x22c55e);
      beaverFurMat.emissiveIntensity = (beaver.hitFlash / 0.65) * 1.2;
      beaverMarkerMat.color.setHex(0x22c55e);
    } else {
      beaverFurMat.emissiveIntensity = 0;
      beaverMarkerMat.color.setHex(aim.lockedTargetName === 'Biber' ? 0x22c55e : 0xf59e0b);
    }

    beaverMarker.position.y = 1.38 + Math.sin(elapsed * 4.5) * 0.08;
    beaverMarker.rotation.y = elapsed * 2.2;

    beaver.worldCenter.set(beaverGroup.position.x, 0.55 + beaverVisual.position.y, beaverGroup.position.z);
  }

  // Highlight-Ring am Boden für das nächste greifbare Objekt
  const highlightRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.44, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  highlightRing.rotation.x = -Math.PI / 2;
  highlightRing.position.y = 0.03;
  highlightRing.visible = false;
  group.add(highlightRing);

  // =========================================================================
  // 3. FEINZIEL-VISUALISIERUNG: 3D-Punkt-Parabel + Lande-/Treffer-Marker
  // =========================================================================
  const ARC_DOT_COUNT = 26;
  const arcDotsGroup = new THREE.Group();
  arcDotsGroup.visible = false;
  const arcDotMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 });
  const arcDotGeo = new THREE.SphereGeometry(0.055, 10, 8);
  const arcDots = [];
  for (let i = 0; i < ARC_DOT_COUNT; i++) {
    const dot = new THREE.Mesh(arcDotGeo, arcDotMat);
    dot.scale.setScalar(1.0 - (i / ARC_DOT_COUNT) * 0.35);
    arcDotsGroup.add(dot);
    arcDots.push(dot);
  }
  group.add(arcDotsGroup);

  const arcPositions = new Float32Array(ARC_DOT_COUNT * 3);
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
  const arcLineMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55 });
  const arcLine = new THREE.Line(arcGeo, arcLineMat);
  arcLine.visible = false;
  group.add(arcLine);

  const impactMarker = new THREE.Group();
  impactMarker.visible = false;
  const impactOuterMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9
  });
  const impactOuter = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.36, 28), impactOuterMat);
  impactOuter.rotation.x = -Math.PI / 2;
  impactMarker.add(impactOuter);

  const impactCore = new THREE.Mesh(new THREE.CircleGeometry(0.1, 18), impactOuterMat);
  impactCore.rotation.x = -Math.PI / 2;
  impactMarker.add(impactCore);

  const targetLockHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.62, 28),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  targetLockHalo.visible = false;
  group.add(targetLockHalo);
  group.add(impactMarker);

  function createBottleMesh() {
    const g = new THREE.Group();
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.25, metalness: 0.1 });
    const labelMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.4 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 12), glassMat);
    body.position.y = 0.12;
    body.castShadow = true;
    g.add(body);

    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.067, 0.1, 12), labelMat);
    label.position.y = 0.12;
    g.add(label);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.055, 0.14, 10), glassMat);
    neck.position.y = 0.3;
    neck.castShadow = true;
    g.add(neck);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.025, 10), capMat);
    cap.position.y = 0.38;
    g.add(cap);
    return g;
  }

  function createFirewoodMesh() {
    const g = new THREE.Group();
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 });
    const cutMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.85 });

    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.44, 8), barkMat);
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.08;
    log.castShadow = true;
    g.add(log);

    [-0.221, 0.221].forEach((ex) => {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(0.074, 8), cutMat);
      cap.rotation.y = ex > 0 ? Math.PI / 2 : -Math.PI / 2;
      cap.position.set(ex, 0.08, 0);
      g.add(cap);
    });
    return g;
  }

  function spawnProp(kind, x, z) {
    const mesh = kind === 'bottle' ? createBottleMesh() : createFirewoodMesh();
    mesh.position.set(x, 0, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    group.add(mesh);

    const item = {
      id: `prop_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      kind,
      label: kind === 'bottle' ? 'Glasflasche' : 'Brennholz',
      mesh,
      state: 'ground',
      velocity: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      radius: 0.16,
      hitCounted: false
    };
    items.push(item);
    return item;
  }

  function resetProps() {
    items.forEach((it) => group.remove(it.mesh));
    items.length = 0;
    heldItem = null;
    nearbyItem = null;
    ammoRemaining = 0;
    ammoKind = null;
    pendingRespawnTimer = 0;

    spawnProp('bottle', -1.4, -1.6);
    spawnProp('bottle', -2.1, -0.4);
    spawnProp('bottle', 1.3, -2.0);
    spawnProp('log', 1.5, -0.5);
    spawnProp('log', -0.9, -2.7);
    spawnProp('log', 0.4, -3.1);
  }

  function trimExcessGroundProps(maxTotal = 18) {
    while (items.length > maxTotal) {
      const idx = items.findIndex((it) => it.state === 'ground');
      if (idx === -1) break;
      group.remove(items[idx].mesh);
      items.splice(idx, 1);
    }
  }

  function spawnHitBurst(pos, isBeaver = false) {
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.085, 0.085),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? (isBeaver ? 0xf59e0b : 0x22c55e) : 0xfef08a })
      );
      m.position.copy(pos);
      group.add(m);
      particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 7.0,
          2.4 + Math.random() * 4.2,
          (Math.random() - 0.5) * 7.0
        ),
        life: 0.8 + Math.random() * 0.35
      });
    }
  }

  function adjustPitch(deltaDeg) {
    aim.pitchDeg = THREE.MathUtils.clamp(aim.pitchDeg + deltaDeg, aim.minPitchDeg, aim.maxPitchDeg);
    return aim.pitchDeg;
  }

  function setPitchDeg(deg) {
    aim.pitchDeg = THREE.MathUtils.clamp(deg, aim.minPitchDeg, aim.maxPitchDeg);
    return aim.pitchDeg;
  }

  function getThrowVelocity(power = 0.65) {
    const speed = 7.5 + power * 11.0;
    const yaw = avatar.state.player.angle;
    const pitchRad = THREE.MathUtils.degToRad(aim.pitchDeg);
    const horiz = Math.cos(pitchRad) * speed;
    const vert = Math.sin(pitchRad) * speed;
    return new THREE.Vector3(Math.sin(yaw) * horiz, vert, Math.cos(yaw) * horiz);
  }

  const tmpHandPos = new THREE.Vector3();
  const tmpHandQuat = new THREE.Quaternion();
  const tmpSamplePos = new THREE.Vector3();

  function getPredictedReleaseOrigin(outVec) {
    avatar.getRightHandWorldTransform(tmpHandPos, tmpHandQuat);
    if (avatar.state.activeActionSlot !== 'THROW') {
      const yaw = avatar.state.player.angle;
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const fwdX = Math.sin(yaw);
      const fwdZ = Math.cos(yaw);
      outVec.set(
        avatar.state.player.x + rightX * 0.24 + fwdX * 0.35,
        avatar.state.player.y + 1.48,
        avatar.state.player.z + rightZ * 0.24 + fwdZ * 0.35
      );
      return outVec;
    }
    return outVec.copy(tmpHandPos);
  }

  function tryPickupNearest() {
    if (heldItem || pendingRespawnTimer > 0) {
      const curLabel = heldItem ? heldItem.label : ammoKind === 'bottle' ? 'Glasflasche' : 'Brennholz';
      if (onToast) onToast(`ℹ️ Fabian hat noch ${ammoRemaining}/${MAX_AMMO_PER_PICKUP}× ${curLabel} parat ([F/△] zum Werfen)`);
      return false;
    }
    if (!nearbyItem) {
      avatar.triggerPickup();
      if (onToast) onToast('🤲 Bücken / Aufheben (kein Objekt in Reichweite)');
      return true;
    }

    const targetItem = nearbyItem;
    avatar.facePoint(targetItem.mesh.position.x, targetItem.mesh.position.z);
    avatar.triggerPickup(() => {
      if (targetItem.state === 'ground' && !heldItem) {
        targetItem.state = 'held';
        targetItem.hitCounted = false;
        heldItem = targetItem;
        ammoRemaining = MAX_AMMO_PER_PICKUP;
        ammoKind = targetItem.kind;
        pendingRespawnTimer = 0;
        if (onToast) {
          onToast(`✋ ${targetItem.label} aufgehoben (${ammoRemaining}/${MAX_AMMO_PER_PICKUP} Würfe)!`);
        }
      }
    });
    return true;
  }

  function tryThrow(power = 0.65) {
    if (!heldItem) {
      if (pendingRespawnTimer > 0) return false;
      avatar.triggerThrow();
      if (onToast) onToast('🎯 Wurf-Animation (heb erst mit [E] ein Objekt auf!)');
      return true;
    }

    const launching = heldItem;
    const clampedPower = THREE.MathUtils.clamp(power, 0.15, 1.0);
    const lockedOrigin = getPredictedReleaseOrigin(new THREE.Vector3());
    const lockedVelocity = getThrowVelocity(clampedPower);

    avatar.triggerThrow(() => {
      if (heldItem !== launching) return;
      launching.mesh.position.copy(lockedOrigin);
      launching.velocity.copy(lockedVelocity);
      launching.spin.set(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 6,
        6 + Math.random() * 5
      );
      launching.state = 'flying';
      heldItem = null;

      ammoRemaining = Math.max(0, ammoRemaining - 1);
      if (ammoRemaining > 0 && ammoKind) {
        pendingRespawnTimer = 0.38;
        if (onToast) {
          onToast(`🚀 ${launching.label} geworfen! (noch ${ammoRemaining}/${MAX_AMMO_PER_PICKUP} – lädt nach...)`);
        }
      } else {
        ammoKind = null;
        pendingRespawnTimer = 0;
        if (onToast) {
          onToast(`🚀 Letzter Wurf (${launching.label})! Mit [E] neue Munition aufheben.`);
        }
      }
    });
    return true;
  }

  function updateTrajectoryPreview(elapsed, { isAiming = false, isChargingThrow = false, throwPower = 0.65 } = {}) {
    if (!heldItem || avatar.state.activeActionSlot === 'THROW') {
      arcDotsGroup.visible = false;
      arcLine.visible = false;
      impactMarker.visible = false;
      targetLockHalo.visible = false;
      aim.willHitTarget = false;
      aim.lockedTargetName = null;
      return;
    }

    const origin = getPredictedReleaseOrigin(new THREE.Vector3());
    const pwr = isChargingThrow ? throwPower : 0.65;
    const v0 = getThrowVelocity(pwr);

    bullCenter.getWorldPosition(targetBullWorld);
    const MAX_SIM_TIME = 2.4;
    const SIM_STEPS = 90;
    const stepDt = MAX_SIM_TIME / SIM_STEPS;
    let impactTime = MAX_SIM_TIME;
    let lockedName = null;
    const hitPoint = new THREE.Vector3();
    const prevSample = origin.clone();

    for (let s = 1; s <= SIM_STEPS; s++) {
      const t = s * stepDt;
      tmpSamplePos.set(
        origin.x + v0.x * t,
        origin.y + v0.y * t - 0.5 * GRAVITY * t * t,
        origin.z + v0.z * t
      );
      if (distancePointToSegment(beaver.worldCenter, prevSample, tmpSamplePos) < beaver.hitRadius) {
        impactTime = t;
        lockedName = 'Biber';
        hitPoint.copy(tmpSamplePos);
        break;
      }
      if (distancePointToSegment(targetBullWorld, prevSample, tmpSamplePos) < TARGET_HIT_RADIUS) {
        impactTime = t;
        lockedName = 'Zielscheibe';
        hitPoint.copy(tmpSamplePos);
        break;
      }
      if (tmpSamplePos.y <= 0.04) {
        impactTime = t;
        hitPoint.set(tmpSamplePos.x, 0.04, tmpSamplePos.z);
        break;
      }
      prevSample.copy(tmpSamplePos);
      hitPoint.copy(tmpSamplePos);
    }

    aim.willHitTarget = Boolean(lockedName);
    aim.lockedTargetName = lockedName;
    aim.predictedImpact.copy(hitPoint);

    const colorHex = lockedName ? 0x22c55e : isChargingThrow ? 0xf43f5e : isAiming ? 0x38bdf8 : 0xfbbf24;
    arcDotMat.color.setHex(colorHex);
    arcLineMat.color.setHex(colorHex);
    impactOuterMat.color.setHex(colorHex);

    const attr = arcGeo.attributes.position;
    for (let i = 0; i < ARC_DOT_COUNT; i++) {
      const frac = i / (ARC_DOT_COUNT - 1);
      const t = frac * impactTime;
      const x = origin.x + v0.x * t;
      const y = Math.max(0.04, origin.y + v0.y * t - 0.5 * GRAVITY * t * t);
      const z = origin.z + v0.z * t;
      arcDots[i].position.set(x, y, z);
      attr.setXYZ(i, x, y, z);
    }
    attr.needsUpdate = true;
    arcDotsGroup.visible = true;
    arcLine.visible = true;

    if (lockedName) {
      impactMarker.visible = false;
      targetLockHalo.visible = true;
      targetLockHalo.position.copy(hitPoint);
      targetLockHalo.lookAt(origin);
      targetLockHalo.scale.setScalar(1 + Math.sin(elapsed * 10) * 0.12);
    } else {
      targetLockHalo.visible = false;
      impactMarker.visible = true;
      impactMarker.position.set(hitPoint.x, 0.04, hitPoint.z);
      impactMarker.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.08);
    }
  }

  function update(dt, elapsed, { isAiming = false, isChargingThrow = false, throwPower = 0.65 } = {}) {
    updateBeaver(dt, elapsed);

    // Nach Wurf 1 & Wurf 2 automatisch das nächste Wurfgeschoss direkt in die Hand nachladen
    if (!heldItem && pendingRespawnTimer > 0 && ammoRemaining > 0 && ammoKind) {
      pendingRespawnTimer -= dt;
      if (pendingRespawnTimer <= 0) {
        pendingRespawnTimer = 0;
        const fresh = spawnProp(ammoKind, avatar.state.player.x, avatar.state.player.z);
        fresh.state = 'held';
        fresh.hitCounted = false;
        heldItem = fresh;
        trimExcessGroundProps(18);
      }
    }

    const px = avatar.state.player.x;
    const pz = avatar.state.player.z;

    nearbyItem = null;
    let bestDistSq = 2.25 * 2.25;
    if (!heldItem && pendingRespawnTimer <= 0) {
      items.forEach((it) => {
        if (it.state !== 'ground') return;
        const dx = it.mesh.position.x - px;
        const dz = it.mesh.position.z - pz;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          nearbyItem = it;
        }
      });
    }

    if (nearbyItem) {
      highlightRing.visible = true;
      highlightRing.position.set(nearbyItem.mesh.position.x, 0.03, nearbyItem.mesh.position.z);
      highlightRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.08);
    } else {
      highlightRing.visible = false;
    }

    if (heldItem) {
      avatar.getRightHandWorldTransform(tmpHandPos, tmpHandQuat);
      heldItem.mesh.position.copy(tmpHandPos);
      heldItem.mesh.quaternion.copy(tmpHandQuat);
    }

    updateTrajectoryPreview(elapsed, { isAiming, isChargingThrow, throwPower });

    // Fliegende Objekte & kontinuierliche Kollision (Biber + Zielscheibe!)
    bullCenter.getWorldPosition(targetBullWorld);
    const prevPos = new THREE.Vector3();

    items.forEach((it) => {
      if (it.state !== 'flying') return;

      prevPos.copy(it.mesh.position);
      it.velocity.y -= GRAVITY * dt;
      it.mesh.position.addScaledVector(it.velocity, dt);
      it.mesh.rotation.x += it.spin.x * dt;
      it.mesh.rotation.y += it.spin.y * dt;
      it.mesh.rotation.z += it.spin.z * dt;

      // 1. Beweglicher Biber (+2 Punkte!)
      if (!it.hitCounted && distancePointToSegment(beaver.worldCenter, prevPos, it.mesh.position) < beaver.hitRadius) {
        it.hitCounted = true;
        score += 2;
        beaver.hits += 1;
        beaver.hitFlash = 0.65;
        beaver.scareTimer = 2.2;
        beaver.pauseTimer = 0;
        it.velocity.multiplyScalar(-0.28);
        it.velocity.y = Math.max(2.4, Math.abs(it.velocity.y));
        spawnHitBurst(it.mesh.position, true);
        playHitSound(true);
        if (onScoreChange) onScoreChange(score, it.label, 'Biber', 2);
        if (onToast) onToast(`🦫 BIBER GETROFFEN mit ${it.label}! +2 (Punkte: ${score})`);
      }

      // 2. Zielscheibe (+1 Punkt!)
      if (!it.hitCounted && distancePointToSegment(targetBullWorld, prevPos, it.mesh.position) < TARGET_HIT_RADIUS) {
        it.hitCounted = true;
        score += 1;
        targetHitFlash = 0.65;
        it.velocity.multiplyScalar(-0.32);
        it.velocity.y = Math.max(2.0, Math.abs(it.velocity.y));
        spawnHitBurst(it.mesh.position, false);
        playHitSound(false);
        if (onScoreChange) onScoreChange(score, it.label, 'Zielscheibe', 1);
        if (onToast) onToast(`🎯 VOLLTREFFER Zielscheibe mit ${it.label}! +1 (Punkte: ${score})`);
      }

      if (it.mesh.position.y <= 0.02) {
        it.mesh.position.y = 0.02;
        it.velocity.y = -it.velocity.y * 0.35;
        it.velocity.x *= 0.65;
        it.velocity.z *= 0.65;
        it.spin.multiplyScalar(0.5);

        if (it.velocity.length() < 0.45) {
          it.velocity.set(0, 0, 0);
          it.spin.set(0, 0, 0);
          it.mesh.rotation.x = 0;
          it.mesh.rotation.z = 0;
          it.state = 'ground';
        }
      }

      it.mesh.position.x = THREE.MathUtils.clamp(it.mesh.position.x, -worldHalf, worldHalf);
      it.mesh.position.z = THREE.MathUtils.clamp(it.mesh.position.z, -worldHalf, worldHalf);
    });

    if (targetHitFlash > 0) {
      targetHitFlash -= dt;
      targetGroup.rotation.x = -Math.sin((targetHitFlash / 0.65) * Math.PI) * 0.38;
      ringRedMat.emissive.setHex(0x22c55e);
      ringRedMat.emissiveIntensity = (targetHitFlash / 0.65) * 1.4;
      ringWhiteMat.emissive.setHex(0xfef08a);
      ringWhiteMat.emissiveIntensity = (targetHitFlash / 0.65) * 0.9;
    } else {
      targetGroup.rotation.x = 0;
      ringRedMat.emissiveIntensity = 0;
      ringWhiteMat.emissiveIntensity = 0;
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        group.remove(pt.mesh);
        particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= 12 * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life));
    }
  }

  resetProps();

  return {
    group,
    aim,
    beaver,
    get heldItem() {
      return heldItem;
    },
    get nearbyItem() {
      return nearbyItem;
    },
    get score() {
      return score;
    },
    get ammoRemaining() {
      return ammoRemaining;
    },
    get maxAmmo() {
      return MAX_AMMO_PER_PICKUP;
    },
    get hasActiveAmmo() {
      return Boolean(heldItem || ammoRemaining > 0);
    },
    setBeaverSpeedMode,
    adjustPitch,
    setPitchDeg,
    tryPickupNearest,
    tryThrow,
    resetProps,
    update
  };
}
