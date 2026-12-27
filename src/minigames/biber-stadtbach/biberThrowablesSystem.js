import * as THREE from 'three';

/**
 * Greif-, Aufheben-, Feinziel- & Wurf-Physik-Modul für die Minigame-Station
 * „Biber am Stadtbach“:
 * - Nur noch Brennholz-Stückchen als Wurf-Items (keine Flaschen, keine Zielscheibe)
 * - 5 Würfe pro aufgehobenem Holzstückchen
 * - 3 bewegliche Low-Poly-Biber über das Wäldchen verteilt
 */
export function createBiberThrowablesSystem({
  scene,
  avatar,
  worldHalf = 38,
  onToast = null,
  onScoreChange = null
}) {
  const group = new THREE.Group();
  group.name = 'BiberStationThrowables';
  scene.add(group);

  const items = [];
  const particles = [];
  const MAX_AMMO_PER_PICKUP = 5;
  const HITS_TO_DEFEAT = 3;
  let heldItem = null;
  let nearbyItem = null;
  let ammoRemaining = 0;
  let pendingRespawnTimer = 0;
  let score = 0;

  const aim = {
    pitchDeg: 24,
    minPitchDeg: 8,
    maxPitchDeg: 62,
    willHitTarget: false,
    lockedTargetName: null,
    lockedBeaverId: null,
    predictedImpact: new THREE.Vector3()
  };

  const GRAVITY = 14.5;

  // Synthetischer Treffer- / K.O.-Sound (Web Audio API)
  let audioCtx = null;
  function playHitSound(mode = 'hit') {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = mode === 'ko' ? 'triangle' : 'sine';
      if (mode === 'all') {
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.09);
        osc.frequency.setValueAtTime(784, now + 0.18);
        osc.frequency.setValueAtTime(1046, now + 0.27);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.55);
      } else if (mode === 'ko') {
        // Lustiger Cartoon-Umfall-Sound (absteigendes Pfeifen + Plumps)
        osc.frequency.setValueAtTime(680, now);
        osc.frequency.exponentialRampToValueAtTime(150, now + 0.34);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.45);
      } else {
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(1320, now + 0.09);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.3);
      }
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
  // 1. DREI VERTEILTE BEWEGLICHE LOW-POLY-BIBER IM WÄLDCHEN (+2 Punkte)
  // =========================================================================
  let globalSpeedMode = 'normal'; // 'pause' | 'slow' | 'normal' | 'fast'
  let celebratedAllThree = false;

  const beaverConfigs = [
    {
      id: 'biber_west',
      name: 'West-Biber',
      centerX: -12.5,
      centerZ: -15.0,
      ampX: 4.4,
      ampZ: 2.3,
      phase: 0.4,
      furColor: 0x7c4a26
    },
    {
      id: 'biber_ost',
      name: 'Ost-Biber',
      centerX: 15.0,
      centerZ: -9.8,
      ampX: 4.1,
      ampZ: 2.5,
      phase: 2.3,
      furColor: 0x6b3e1f
    },
    {
      id: 'biber_bach',
      name: 'Bach-Biber',
      centerX: 1.5,
      centerZ: -24.8,
      ampX: 5.0,
      ampZ: 2.0,
      phase: 4.1,
      furColor: 0x8a542d
    }
  ];

  // Geteilte Materialien für Zähne/Augen/Schwanz; Fell & Marker pro Biber für individuelles Hit-Flash
  const sharedBellyMat = new THREE.MeshStandardMaterial({ color: 0xa67346, roughness: 0.9 });
  const sharedTailMat = new THREE.MeshStandardMaterial({ color: 0x3b2c25, roughness: 0.78 });
  const sharedToothMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.35 });
  const sharedEyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

  const beavers = beaverConfigs.map((cfg) => {
    const furMat = new THREE.MeshStandardMaterial({ color: cfg.furColor, roughness: 0.88, metalness: 0.04 });
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.88 });

    const root = new THREE.Group();
    root.name = `MovingBeaver_${cfg.id}`;
    const visual = new THREE.Group();
    root.add(visual);

    const bBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.86), furMat);
    bBody.position.set(0, 0.42, 0);
    bBody.castShadow = true;
    bBody.receiveShadow = true;
    visual.add(bBody);

    const bBelly = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.64), sharedBellyMat);
    bBelly.position.set(0, 0.28, 0.02);
    visual.add(bBelly);

    const bHead = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.46), furMat);
    bHead.position.set(0, 0.62, 0.52);
    bHead.castShadow = true;
    visual.add(bHead);

    const bSnout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.18), sharedBellyMat);
    bSnout.position.set(0, 0.54, 0.78);
    visual.add(bSnout);

    const bNose = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.06), sharedTailMat);
    bNose.position.set(0, 0.59, 0.88);
    visual.add(bNose);

    [-0.045, 0.045].forEach((tx) => {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.04), sharedToothMat);
      tooth.position.set(tx, 0.44, 0.84);
      visual.add(tooth);
    });

    [-0.18, 0.18].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.08), furMat);
      ear.position.set(ex, 0.86, 0.46);
      visual.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), sharedEyeMat);
      eye.position.set(ex * 1.05, 0.68, 0.74);
      visual.add(eye);
    });

    const paws = [];
    [[-0.22, 0.28], [0.22, 0.28], [-0.24, -0.26], [0.24, -0.26]].forEach(([px, pz]) => {
      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.18), sharedTailMat);
      paw.position.set(px, 0.1, pz);
      paw.castShadow = true;
      visual.add(paw);
      paws.push(paw);
    });

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.26, -0.44);
    const bTail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.66), sharedTailMat);
    bTail.position.set(0, -0.04, -0.32);
    bTail.rotation.x = 0.22;
    bTail.castShadow = true;
    tailPivot.add(bTail);
    visual.add(tailPivot);

    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), markerMat);
    marker.position.set(0, 1.38, 0);
    root.add(marker);

    root.position.set(cfg.centerX, 0, cfg.centerZ);
    group.add(root);

    return {
      ...cfg,
      root,
      visual,
      tailPivot,
      paws,
      furMat,
      marker,
      markerMat,
      pauseTimer: 1.2 + Math.random() * 2.5,
      nextPauseIn: 2.2 + Math.random() * 2.0,
      scareTimer: 0,
      hitFlash: 0,
      hitRadius: 0.98,
      hits: 0,
      defeated: false,
      fallProgress: 0,
      worldCenter: new THREE.Vector3(cfg.centerX, 0.55, cfg.centerZ)
    };
  });

  function getDefeatedBeaverCount() {
    return beavers.filter((b) => b.defeated).length;
  }

  function resetBeavers() {
    score = 0;
    celebratedAllThree = false;
    beavers.forEach((b) => {
      b.hits = 0;
      b.defeated = false;
      b.fallProgress = 0;
      b.scareTimer = 0;
      b.hitFlash = 0;
      b.pauseTimer = 0;
      b.visual.position.set(0, 0, 0);
      b.visual.rotation.set(0, 0, 0);
      b.paws.forEach((paw, idx) => {
        paw.rotation.set(0, 0, 0);
        paw.position.z = idx < 2 ? 0.28 : -0.26;
      });
      b.tailPivot.rotation.set(0, 0, 0);
      b.furMat.emissiveIntensity = 0;
      b.marker.visible = true;
      b.markerMat.color.setHex(0xf59e0b);
    });
  }

  function setBeaverSpeedMode(mode) {
    if (['pause', 'slow', 'normal', 'fast'].includes(mode)) {
      globalSpeedMode = mode;
    }
    return globalSpeedMode;
  }

  function updateBeavers(dt, elapsed) {
    // Ruhigeres Watscheltempo & deutlich längere Knabber-Pausen an einem Ort
    const speedFactors = { pause: 0, slow: 0.28, normal: 0.52, fast: 0.95 };
    const baseSpd = speedFactors[globalSpeedMode] ?? 0.52;

    for (let i = 0; i < beavers.length; i++) {
      const b = beavers[i];

      // Besiegter Biber (3 Treffer): kippt auf den Rücken und liegt mit den Füßen nach oben am Boden!
      if (b.defeated) {
        if (b.fallProgress < 1) {
          b.fallProgress = Math.min(1, b.fallProgress + dt * 2.4);
          const ease = 1 - Math.pow(1 - b.fallProgress, 3);
          // 180° auf den Rücken drehen + kurzer Hopser beim Umfallen
          b.visual.rotation.z = ease * Math.PI;
          b.visual.rotation.x = ease * 0.06;
          const hop = Math.sin(b.fallProgress * Math.PI) * 0.42;
          b.visual.position.y = ease * 0.78 + hop;
          b.tailPivot.rotation.y = Math.sin(b.fallProgress * Math.PI * 3) * 0.25 * (1 - b.fallProgress);
          // Pfötchen nach außen spreizen (Füße deutlich nach oben!)
          b.paws.forEach((paw, idx) => {
            paw.rotation.z = ease * (idx % 2 === 0 ? 0.28 : -0.28);
            paw.position.z = idx < 2 ? 0.28 : -0.26;
          });
        } else {
          b.visual.rotation.z = Math.PI;
          b.visual.rotation.x = 0.06;
          b.visual.position.y = 0.78;
        }

        if (b.hitFlash > 0) {
          b.hitFlash = Math.max(0, b.hitFlash - dt);
          b.furMat.emissive.setHex(0xef4444);
          b.furMat.emissiveIntensity = (b.hitFlash / 0.85) * 1.1;
        } else {
          b.furMat.emissiveIntensity = 0;
        }
        b.marker.visible = false;
        b.worldCenter.set(b.root.position.x, 0.35, b.root.position.z);
        continue;
      }

      let spd = baseSpd;

      if (b.scareTimer > 0) {
        b.scareTimer -= dt;
        spd = Math.max(spd, 0.52) * 1.7;
      } else if (spd > 0) {
        if (b.pauseTimer > 0) {
          b.pauseTimer -= dt;
          spd = 0;
        } else {
          b.nextPauseIn -= dt;
          if (b.nextPauseIn <= 0) {
            b.pauseTimer = 3.6 + Math.random() * 2.4;
            b.nextPauseIn = 2.4 + Math.random() * 2.0;
          }
        }
      }

      const prevX = b.root.position.x;
      const prevZ = b.root.position.z;

      if (spd > 0) {
        b.phase += dt * spd;
      }

      const targetX = b.centerX + Math.sin(b.phase) * b.ampX;
      const targetZ = b.centerZ + Math.sin(b.phase * 2.0) * b.ampZ;

      b.root.position.x = targetX;
      b.root.position.z = targetZ;

      const dx = targetX - prevX;
      const dz = targetZ - prevZ;
      if (dx * dx + dz * dz > 1e-6) {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - b.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        b.root.rotation.y += diff * Math.min(1, dt * 10);
      }

      if (spd > 0) {
        const waddle = elapsed * (b.scareTimer > 0 ? 18 : 11) + i * 1.7;
        b.visual.rotation.z = Math.sin(waddle) * 0.12;
        b.visual.position.y = Math.abs(Math.sin(waddle)) * (b.scareTimer > 0 ? 0.22 : 0.08);
        b.tailPivot.rotation.y = Math.sin(waddle * 0.8) * 0.25;
        b.paws.forEach((paw, idx) => {
          paw.position.z = (idx < 2 ? 0.28 : -0.26) + Math.sin(waddle + idx * Math.PI) * 0.08;
        });
      } else {
        b.visual.rotation.z = THREE.MathUtils.lerp(b.visual.rotation.z, 0, Math.min(1, dt * 10));
        b.visual.position.y = THREE.MathUtils.lerp(b.visual.position.y, 0, Math.min(1, dt * 10));
        b.tailPivot.rotation.y = Math.sin(elapsed * 2.5 + i) * 0.08;
      }

      if (b.hitFlash > 0) {
        b.hitFlash -= dt;
        b.furMat.emissive.setHex(0x22c55e);
        b.furMat.emissiveIntensity = (b.hitFlash / 0.65) * 1.2;
        b.markerMat.color.setHex(0x22c55e);
      } else {
        b.furMat.emissiveIntensity = 0;
        const isLocked = aim.lockedBeaverId === b.id;
        // Marker zeigt Schaden an: Gelb (0/3) -> Orange (1/3) -> Rot (2/3) -> Grün (im Visier)
        const baseColor = b.hits >= 2 ? 0xef4444 : b.hits === 1 ? 0xf97316 : 0xf59e0b;
        b.markerMat.color.setHex(isLocked ? 0x22c55e : baseColor);
      }

      b.marker.position.y = 1.38 + Math.sin(elapsed * 4.5 + i) * 0.08;
      b.marker.rotation.y = elapsed * 2.2 + i;

      b.worldCenter.set(b.root.position.x, 0.55 + b.visual.position.y, b.root.position.z);
    }
  }

  // Highlight-Ring am Boden für das nächste greifbare Holzstückchen
  const highlightRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.44, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
  );
  highlightRing.rotation.x = -Math.PI / 2;
  highlightRing.position.y = 0.04;
  highlightRing.visible = false;
  group.add(highlightRing);

  // =========================================================================
  // 2. FEINZIEL-VISUALISIERUNG: 3D-Punkt-Parabel + Lande-/Treffer-Marker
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

  // =========================================================================
  // 3. WURF-ITEMS: NUR BRENNHOLZ-STÜCKCHEN (MULTI-MATERIAL, 0 Z-FIGHTING)
  // =========================================================================
  const firewoodBarkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.94, metalness: 0 });
  const firewoodCutMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.86, metalness: 0 });
  const firewoodGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.44, 10);
  const firewoodMats = [firewoodBarkMat, firewoodCutMat, firewoodCutMat];

  function createFirewoodMesh() {
    const g = new THREE.Group();
    const log = new THREE.Mesh(firewoodGeo, firewoodMats);
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.08;
    log.castShadow = true;
    g.add(log);
    return g;
  }

  function spawnFirewood(x, z) {
    const mesh = createFirewoodMesh();
    mesh.position.set(x, 0, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    group.add(mesh);

    const item = {
      id: `wood_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      kind: 'log',
      label: 'Brennholz',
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
    pendingRespawnTimer = 0;

    // Brennholz-Spots: Start-Lichtung, bei den 3 Holzstapeln & nahe den gefällten Bäumen
    const spawnCoords = [
      // Start-Lichtung (direkt beim losen Holzhaufen & Start-Holzstapel)
      [1.3, -1.3],
      [-1.3, -1.8],
      [2.8, -3.2],
      [3.2, -1.0],
      [4.1, -5.8],
      // Auf dem Weg & West-Lichtung (beim West-Holzstapel & Holzhaufen)
      [-6.2, -11.2],
      [-13.8, -9.8],
      [-14.8, -12.8],
      [-11.8, -18.0],
      // Ost-Lichtung (beim Ost-Holzstapel & Holzhaufen)
      [9.2, -8.4],
      [14.8, -14.2],
      [16.2, -11.8],
      // Nord-Lichtung am Schilf-Bach (beim Bach-Biber)
      [-0.8, -19.2],
      [3.2, -20.5],
      [-2.2, -24.2]
    ];
    spawnCoords.forEach(([x, z]) => spawnFirewood(x, z));
  }

  function trimExcessGroundProps(maxTotal = 28) {
    while (items.length > maxTotal) {
      const idx = items.findIndex((it) => it.state === 'ground');
      if (idx === -1) break;
      group.remove(items[idx].mesh);
      items.splice(idx, 1);
    }
  }

  function spawnHitBurst(pos) {
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.085, 0.085),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf59e0b : 0xfef08a })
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
        life: 0.75 + Math.random() * 0.3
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
      if (onToast) onToast(`ℹ️ Fabian hat noch ${ammoRemaining}/${MAX_AMMO_PER_PICKUP}× Brennholz parat ([F/△] zum Werfen)`);
      return false;
    }
    if (!nearbyItem) {
      avatar.triggerPickup();
      if (onToast) onToast('🤲 Kein Brennholz in Reichweite – geh zu einem Holzstück oder Holzstapel!');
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
        pendingRespawnTimer = 0;
        if (onToast) {
          onToast(`🪵 Brennholz aufgehoben (${ammoRemaining}/${MAX_AMMO_PER_PICKUP} Würfe)!`);
        }
      }
    });
    return true;
  }

  function tryThrow(power = 0.65) {
    if (!heldItem) {
      if (pendingRespawnTimer > 0) return false;
      avatar.triggerThrow();
      if (onToast) onToast('🎯 Heb erst mit [E] ein Stück Brennholz auf!');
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
      if (ammoRemaining > 0) {
        pendingRespawnTimer = 0.28;
        if (onToast) {
          onToast(`🪵 Brennholz geworfen! (noch ${ammoRemaining}/${MAX_AMMO_PER_PICKUP} Würfe)`);
        }
      } else {
        pendingRespawnTimer = 0;
        if (onToast) {
          onToast('🪵 Alle 5 Würfe verbraucht! Mit [E] neues Brennholz aufheben.');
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
      aim.lockedBeaverId = null;
      return;
    }

    const origin = getPredictedReleaseOrigin(new THREE.Vector3());
    const pwr = isChargingThrow ? throwPower : 0.65;
    const v0 = getThrowVelocity(pwr);

    const MAX_SIM_TIME = 2.4;
    const SIM_STEPS = 90;
    const stepDt = MAX_SIM_TIME / SIM_STEPS;
    let impactTime = MAX_SIM_TIME;
    let lockedName = null;
    let lockedId = null;
    const hitPoint = new THREE.Vector3();
    const prevSample = origin.clone();

    for (let s = 1; s <= SIM_STEPS; s++) {
      const t = s * stepDt;
      tmpSamplePos.set(
        origin.x + v0.x * t,
        origin.y + v0.y * t - 0.5 * GRAVITY * t * t,
        origin.z + v0.z * t
      );

      for (let bi = 0; bi < beavers.length; bi++) {
        const b = beavers[bi];
        if (b.defeated) continue;
        if (distancePointToSegment(b.worldCenter, prevSample, tmpSamplePos) < b.hitRadius) {
          impactTime = t;
          lockedName = b.name;
          lockedId = b.id;
          hitPoint.copy(tmpSamplePos);
          break;
        }
      }
      if (lockedId) break;

      if (tmpSamplePos.y <= 0.04) {
        impactTime = t;
        hitPoint.set(tmpSamplePos.x, 0.04, tmpSamplePos.z);
        break;
      }
      prevSample.copy(tmpSamplePos);
      hitPoint.copy(tmpSamplePos);
    }

    aim.willHitTarget = Boolean(lockedId);
    aim.lockedTargetName = lockedName;
    aim.lockedBeaverId = lockedId;
    aim.predictedImpact.copy(hitPoint);

    const colorHex = lockedId ? 0x22c55e : isChargingThrow ? 0xf43f5e : isAiming ? 0x38bdf8 : 0xfbbf24;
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

    if (lockedId) {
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
    updateBeavers(dt, elapsed);

    // Nach jedem Wurf automatisch das nächste Holzstückchen in die Hand nachladen (bis 5 Würfe aufgebraucht sind)
    if (!heldItem && pendingRespawnTimer > 0 && ammoRemaining > 0) {
      pendingRespawnTimer -= dt;
      if (pendingRespawnTimer <= 0) {
        pendingRespawnTimer = 0;
        const fresh = spawnFirewood(avatar.state.player.x, avatar.state.player.z);
        fresh.state = 'held';
        fresh.hitCounted = false;
        heldItem = fresh;
        trimExcessGroundProps(28);
      }
    }

    const px = avatar.state.player.x;
    const pz = avatar.state.player.z;

    nearbyItem = null;
    let bestDistSq = 2.4 * 2.4;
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
      highlightRing.position.set(nearbyItem.mesh.position.x, 0.04, nearbyItem.mesh.position.z);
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

    // Fliegendes Brennholz & kontinuierliche Kollision mit allen 3 Bibern
    const prevPos = new THREE.Vector3();

    items.forEach((it) => {
      if (it.state !== 'flying') return;

      prevPos.copy(it.mesh.position);
      it.velocity.y -= GRAVITY * dt;
      it.mesh.position.addScaledVector(it.velocity, dt);
      it.mesh.rotation.x += it.spin.x * dt;
      it.mesh.rotation.y += it.spin.y * dt;
      it.mesh.rotation.z += it.spin.z * dt;

      if (!it.hitCounted) {
        for (let bi = 0; bi < beavers.length; bi++) {
          const b = beavers[bi];
          if (b.defeated) continue;
          if (distancePointToSegment(b.worldCenter, prevPos, it.mesh.position) < b.hitRadius) {
            it.hitCounted = true;
            b.hits += 1;
            const justDefeated = b.hits >= HITS_TO_DEFEAT;
            const pts = justDefeated ? 3 : 2;
            score += pts;

            if (justDefeated) {
              b.defeated = true;
              b.fallProgress = 0;
              b.hitFlash = 0.85;
              b.scareTimer = 0;
              b.pauseTimer = 0;
            } else {
              b.hitFlash = 0.65;
              b.scareTimer = 1.35;
              b.pauseTimer = 0;
            }

            it.velocity.multiplyScalar(-0.28);
            it.velocity.y = Math.max(2.4, Math.abs(it.velocity.y));
            spawnHitBurst(it.mesh.position);

            const defeatedCount = getDefeatedBeaverCount();
            const justCompletedAll = defeatedCount === beavers.length && !celebratedAllThree;
            if (justCompletedAll) {
              celebratedAllThree = true;
              ammoRemaining = 0;
              pendingRespawnTimer = 0;
              if (heldItem) {
                heldItem.state = 'ground';
                heldItem.mesh.position.y = 0.03;
                heldItem = null;
              }
            }
            playHitSound(justCompletedAll ? 'all' : justDefeated ? 'ko' : 'hit');

            if (onScoreChange) {
              onScoreChange({
                score,
                itemLabel: it.label,
                targetName: b.name,
                pts,
                beaverHits: b.hits,
                hitsToDefeat: HITS_TO_DEFEAT,
                justDefeated,
                defeatedCount,
                totalBeavers: beavers.length,
                allDefeated: justCompletedAll
              });
            }
            if (onToast) {
              if (justCompletedAll) {
                onToast(`🏆 ALLE 3 BIBER K.O.! (${b.name} liegt am Boden · Gesamt: ${score} Pkt)`);
              } else if (justDefeated) {
                onToast(`💀 ${b.name} K.O. (${b.hits}/${HITS_TO_DEFEAT}) – Füße nach oben! (${defeatedCount}/${beavers.length} besiegt)`);
              } else {
                onToast(`🦫 ${b.name} getroffen! (${b.hits}/${HITS_TO_DEFEAT} Treffer · +${pts} Pkt)`);
              }
            }
            break;
          }
        }
      }

      if (it.mesh.position.y <= 0.03) {
        it.mesh.position.y = 0.03;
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
      it.mesh.position.z = THREE.MathUtils.clamp(it.mesh.position.z, -worldHalf - 4, worldHalf - 4);
    });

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
    beavers,
    get beaverCount() {
      return beavers.length;
    },
    get defeatedBeaverCount() {
      return getDefeatedBeaverCount();
    },
    get hitsToDefeat() {
      return HITS_TO_DEFEAT;
    },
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
    resetBeavers,
    update
  };
}
