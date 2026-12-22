import * as THREE from 'three';

/**
 * Erzeugt eine saubere, nach vorne gerichtete Einhand-Hammer-Schlaganimation
 * (ohne jede 180°-Drehung der Hüfte!) direkt auf Fabians echten Mixamo-Knochen.
 */
export function buildForwardHammerSmashClip(avatarRoot) {
  avatarRoot.updateMatrixWorld(true);
  const rootQuatInv = avatarRoot.getWorldQuaternion(new THREE.Quaternion()).invert();

  const findBone = (suffix) => {
    let found = null;
    avatarRoot.traverse((obj) => {
      if (found) return;
      if (obj.isBone && obj.name.toLowerCase().endsWith(suffix.toLowerCase())) {
        found = obj;
      }
    });
    return found;
  };

  /**
   * Erzeugt einen QuaternionKeyframeTrack, der den Knochen um eine Achse im
   * Avatar-Koordinatensystem dreht (+X = vor/hoch, +Y = links/rechts, +Z = seitlich).
   */
  function makeBoneTrack(bone, times, eulerAnglesDeg) {
    if (!bone || !bone.parent) return null;
    const parentWorldQuat = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    // Rotation von Avatar-Lokalraum in den Elternraum dieses Knochens
    const avatarToParent = parentWorldQuat.clone().invert().multiply(
      avatarRoot.getWorldQuaternion(new THREE.Quaternion())
    );
    const restQ = bone.quaternion.clone();
    const values = [];

    for (const [rx, ry, rz] of eulerAnglesDeg) {
      const eAvatar = new THREE.Euler(
        THREE.MathUtils.degToRad(rx),
        THREE.MathUtils.degToRad(ry),
        THREE.MathUtils.degToRad(rz),
        'XYZ'
      );
      const qAvatarDelta = new THREE.Quaternion().setFromEuler(eAvatar);
      // Konjugation: qLocalDelta = avatarToParent * qAvatarDelta * avatarToParent^-1
      const qLocalDelta = avatarToParent.clone().multiply(qAvatarDelta).multiply(avatarToParent.clone().invert());
      const qFinal = qLocalDelta.multiply(restQ).normalize();
      values.push(qFinal.x, qFinal.y, qFinal.z, qFinal.w);
    }

    return new THREE.QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, values);
  }

  // Zeitpunkte (0.68 s knackiger Einhand-Hammerschlag nach vorne!)
  // 0.00 = Start, 0.20 = Ausholen über Kopf, 0.36 = Aufprall nach vorne, 0.46 = Nachschwingen, 0.68 = Rückkehr
  const times = [0.0, 0.2, 0.36, 0.46, 0.68];
  const tracks = [];

  const spine = findBone('Spine');
  const spine1 = findBone('Spine1');
  const spine2 = findBone('Spine2');
  const rShoulder = findBone('RightShoulder');
  const rArm = findBone('RightArm');
  const rForeArm = findBone('RightForeArm');
  const rHand = findBone('RightHand');
  const lArm = findBone('LeftArm');
  const lForeArm = findBone('LeftForeArm');

  // Oberkörper: leicht nach hinten ausholen, dann kraftvoll nach vorne kippen (KEINE 180°-Drehung!)
  const tSpine = makeBoneTrack(spine, times, [
    [0, 0, 0],
    [-8, -10, 0],
    [12, 8, 0],
    [10, 6, 0],
    [0, 0, 0]
  ]);
  if (tSpine) tracks.push(tSpine);

  const tSpine1 = makeBoneTrack(spine1, times, [
    [0, 0, 0],
    [-8, -8, 0],
    [14, 10, 0],
    [10, 7, 0],
    [0, 0, 0]
  ]);
  if (tSpine1) tracks.push(tSpine1);

  const tSpine2 = makeBoneTrack(spine2, times, [
    [0, 0, 0],
    [-6, -6, 0],
    [10, 8, 0],
    [6, 5, 0],
    [0, 0, 0]
  ]);
  if (tSpine2) tracks.push(tSpine2);

  // Rechte Schulter & Oberarm: weiter nach außen geöffnet beim Ausholen & Zuschlagen!
  const tRShoulder = makeBoneTrack(rShoulder, times, [
    [0, 0, -6],
    [-14, -8, -22],
    [14, 4, -8],
    [10, 2, -6],
    [0, 0, -6]
  ]);
  if (tRShoulder) tracks.push(tRShoulder);

  const tRArm = makeBoneTrack(rArm, times, [
    [-18, -14, 46],    // Bereit-Haltung leicht nach außen geöffnet
    [-138, -26, 4],    // Weiter nach außen oben ausholen
    [-54, -8, 32],     // Kraftvoll im weiteren Außenbogen nach vorne runter schlagen!
    [-38, -10, 40],    // Nachschwingen
    [-18, -14, 46]     // Zurück in Bereit-Haltung
  ]);
  if (tRArm) tracks.push(tRArm);

  const tRForeArm = makeBoneTrack(rForeArm, times, [
    [-38, 0, 0],
    [-68, 0, 0],
    [-12, 0, 0],       // Arm beim Aufprall fast gestreckt nach vorne!
    [-22, 0, 0],
    [-38, 0, 0]
  ]);
  if (tRForeArm) tracks.push(tRForeArm);

  const tRHand = makeBoneTrack(rHand, times, [
    [0, 0, 0],
    [-25, 0, 0],
    [30, 0, 0],        // Handgelenk schnappt beim Schlag nach vorne
    [18, 0, 0],
    [0, 0, 0]
  ]);
  if (tRHand) tracks.push(tRHand);

  // Linker Arm bleibt locker ausbalancierend an der Seite
  const tLArm = makeBoneTrack(lArm, times, [
    [-8, 0, -68],
    [10, 0, -58],
    [-16, 0, -64],
    [-12, 0, -66],
    [-8, 0, -68]
  ]);
  if (tLArm) tracks.push(tLArm);

  const tLForeArm = makeBoneTrack(lForeArm, times, [
    [-20, 0, 0],
    [-35, 0, 0],
    [-25, 0, 0],
    [-22, 0, 0],
    [-20, 0, 0]
  ]);
  if (tLForeArm) tracks.push(tLForeArm);

  // rootQuatInv unused warning vermeiden
  void rootQuatInv;
  return new THREE.AnimationClip('HammerSmashForward', 0.68, tracks);
}

/**
 * Kompakter Einhand-Steinmetz-Hammer (Fäustel, ~38 cm):
 * - Deutlich kleiner & realistisch für einhändige Führung
 * - Echte 3D-Hammerspitzen-Trefferprüfung gegen die 40cm-Trefferzone der Steinkuh
 * - Kein 180°-Drehen mehr – schlägt sauber geradeaus nach vorne!
 */
export function createHammerSystem({
  scene,
  avatar,
  cowSystem,
  groundSpawn = new THREE.Vector3(-1.55, 0.04, 0.95),
  onToast = null,
  onHammerStateChange = null,
  onImpactShake = null
}) {
  const hammerGroup = new THREE.Group();
  hammerGroup.name = 'OneHandMasonHammer';

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.78, metalness: 0.05 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9, metalness: 0.08 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.34, metalness: 0.84 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.24, metalness: 0.92 });

  // Kompakter Einhand-Stiel (~36 cm)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.36, 12), woodMat);
  shaft.position.y = 0.14;
  shaft.castShadow = true;
  hammerGroup.add(shaft);

  // Gummierter Griff unten
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.019, 0.13, 12), gripMat);
  grip.position.y = 0.02;
  grip.castShadow = true;
  hammerGroup.add(grip);

  // Kompakte Stahl-Manschette
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.032, 12), steelMat);
  collar.position.y = 0.305;
  collar.castShadow = true;
  hammerGroup.add(collar);

  // Kompakter Fäustel-Kopf (realistische Einhand-Größe: 6,2 × 6,8 × 14,5 cm)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.068, 0.145), steelMat);
  head.position.y = 0.345;
  head.castShadow = true;
  hammerGroup.add(head);

  const faceFront = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.064, 0.014), edgeMat);
  faceFront.position.set(0, 0.345, 0.076);
  hammerGroup.add(faceFront);

  const faceBack = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.064, 0.014), edgeMat);
  faceBack.position.set(0, 0.345, -0.076);
  hammerGroup.add(faceBack);

  // Exakter Marker an der vorderen Hammerspitze für 3D-Trefferprüfung
  const headTip = new THREE.Object3D();
  headTip.position.set(0, 0.35, 0.085);
  hammerGroup.add(headTip);

  scene.add(hammerGroup);

  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide
  });
  const beaconRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.38, 32), beaconMat);
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.set(groundSpawn.x, 0.02, groundSpawn.z);
  scene.add(beaconRing);

  const state = {
    held: false,
    pickingUp: false,
    swinging: false,
    swingElapsed: 0,
    swingDuration: 0.68,
    hitRegisteredThisSwing: false,
    closestDistThisSwing: Infinity,
    groundPos: groundSpawn.clone()
  };

  // Leises Luft-Whoosh bei Fehlschlag
  let audioCtx = null;
  function playWhoosh() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const dur = 0.18;
      const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI);
      }
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const filt = audioCtx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(500, now);
      filt.frequency.exponentialRampToValueAtTime(220, now + dur);
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(audioCtx.destination);
      src.start(now);
    } catch {
      // Optional
    }
  }

  function placeOnGround(pos = groundSpawn) {
    state.held = false;
    state.pickingUp = false;
    state.swinging = false;
    state.groundPos.copy(pos);
    hammerGroup.position.set(pos.x, 0.04, pos.z);
    hammerGroup.rotation.set(Math.PI / 2, 0.45, Math.PI / 2);
    beaconRing.position.set(pos.x, 0.02, pos.z);
    beaconRing.visible = true;
    if (typeof onHammerStateChange === 'function') onHammerStateChange({ ...state });
  }

  placeOnGround(groundSpawn);

  function distanceToAvatar() {
    const p = avatar.state.player;
    return Math.hypot(state.groundPos.x - p.x, state.groundPos.z - p.z);
  }

  function canPickup() {
    return !state.held && !state.pickingUp && distanceToAvatar() <= 2.1;
  }

  function triggerPickup() {
    if (state.held || state.pickingUp) return false;
    if (distanceToAvatar() > 2.1) {
      if (typeof onToast === 'function') onToast('🚶 Geh näher zum Hammer, um ihn aufzuheben!');
      return false;
    }
    state.pickingUp = true;
    avatar.facePoint(state.groundPos.x, state.groundPos.z);

    avatar.triggerPickup(() => {
      state.held = true;
      state.pickingUp = false;
      beaconRing.visible = false;
      if (typeof onToast === 'function') onToast('🔨 Hammer aufgehoben! Geh nah an die Steinkuh und drück [F] oder Klick!');
      if (typeof onHammerStateChange === 'function') onHammerStateChange({ ...state });
    });
    return true;
  }

  function triggerSwing() {
    if (!state.held || state.swinging || state.pickingUp) {
      if (!state.held && typeof onToast === 'function') {
        onToast('🔨 Heb zuerst den Hammer mit [E] vom Boden auf!');
      }
      return false;
    }

    // KEIN erzwungenes 180°-Umdrehen! Fabian schlägt genau in seine aktuelle Blickrichtung nach vorne.
    state.swinging = true;
    state.swingElapsed = 0;
    state.hitRegisteredThisSwing = false;
    state.closestDistThisSwing = Infinity;
    if (typeof onHammerStateChange === 'function') onHammerStateChange({ ...state });

    const fired = avatar.triggerAction('THROW', { eventRatio: 0.99, onEvent: null });
    if (!fired) {
      state.swinging = false;
      return false;
    }
    return true;
  }

  const _handPos = new THREE.Vector3();
  const _handQuat = new THREE.Quaternion();
  const _gripQuat = new THREE.Quaternion();
  const _swingQuat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _tipWorld = new THREE.Vector3();
  const _fwd = new THREE.Vector3();

  function update(dt, elapsedTime) {
    if (!state.held) {
      const pulse = 1 + Math.sin(elapsedTime * 4) * 0.08;
      beaconRing.scale.setScalar(pulse);
      beaconMat.opacity = 0.42 + Math.sin(elapsedTime * 4) * 0.22;
      return;
    }

    // Hammer exakt an Fabians rechter Hand positionieren (kompakt & ohne Clipping)
    avatar.getRightHandWorldTransform(_handPos, _handQuat);
    hammerGroup.position.copy(_handPos);

    // Im Idle zeigt der Hammer sauber nach außen (weg vom Körper/Hüfte); beim Schlag schwenkt er nach vorne in Schlagrichtung
    let extraPitch = 0;
    let swingBlend = 0;
    if (state.swinging) {
      state.swingElapsed += dt;
      const t = Math.min(1, state.swingElapsed / state.swingDuration);
      swingBlend = Math.sin(t * Math.PI);
      if (t < 0.30) {
        extraPitch = -Math.sin((t / 0.30) * Math.PI * 0.5) * 0.65;
      } else if (t < 0.56) {
        const k = (t - 0.30) / 0.26;
        extraPitch = -0.65 + k * 1.5;
      } else {
        const k = (t - 0.56) / 0.44;
        extraPitch = 0.85 * (1 - k);
      }
    }

    // Idle: Hammer zeigt klar nach außen (roll +0.72 rad nach rechts/außen, kein Clipping an der Hüfte)
    // Swing: dreht sich flüssig in die Vorwärts-Schlaglinie
    const idleOutZ = 0.78 * (1 - swingBlend) - 0.1 * swingBlend;
    const idleOutY = -0.55 * (1 - swingBlend) + 0.08 * swingBlend;
    _euler.set(Math.PI * 0.34 + extraPitch, idleOutY, idleOutZ);
    _gripQuat.setFromEuler(_euler);
    _swingQuat.copy(_handQuat).multiply(_gripQuat);
    hammerGroup.quaternion.copy(_swingQuat);
    hammerGroup.updateMatrixWorld(true);

    // Während der aktiven Vorwärts-Schlagphase: echte 3D-Hammerspitze gegen 40cm-Trefferzone prüfen!
    if (state.swinging) {
      const t = state.swingElapsed / state.swingDuration;
      if (t >= 0.28 && t <= 0.58 && !state.hitRegisteredThisSwing) {
        headTip.getWorldPosition(_tipWorld);
        _fwd.set(Math.sin(avatar.state.player.angle), 0, Math.cos(avatar.state.player.angle)).normalize();

        const res = cowSystem.strikeAtHammerTip(_tipWorld, _fwd, {
          hitMargin: 0.4,       // Strikt 40 cm 3D-Abstand von der Hammerspitze zur Kuh-Oberfläche!
          fractureRadius: 0.36, // Kleinere lokale Bruchzone
          maxChunksPerHit: 4,   // 110 Brocken / ~4 pro Schlag => 22–28 Schläge!
          power: 0.95
        });

        if (res.hit) {
          state.hitRegisteredThisSwing = true;
          if (typeof onImpactShake === 'function') onImpactShake(res.isNowDestroyed ? 0.28 : 0.13);
        } else if (typeof res.nearestDist === 'number') {
          state.closestDistThisSwing = Math.min(state.closestDistThisSwing, res.nearestDist);
        }
      }

      if (state.swingElapsed >= state.swingDuration) {
        if (!state.hitRegisteredThisSwing && cowSystem.status.intactCount > 0) {
          playWhoosh();
          const cm = Math.round(state.closestDistThisSwing * 100);
          if (typeof onToast === 'function') {
            onToast(
              Number.isFinite(cm)
                ? `💨 Daneben (${cm} cm Abstand – max. 40 cm)! Geh näher an die Steinkuh.`
                : '💨 Daneben! Geh näher an die Steinkuh.'
            );
          }
        }
        state.swinging = false;
        if (typeof onHammerStateChange === 'function') onHammerStateChange({ ...state });
      }
    }
  }

  return {
    hammerGroup,
    headTip,
    state,
    canPickup,
    distanceToAvatar,
    triggerPickup,
    triggerSwing,
    placeOnGround,
    update
  };
}
