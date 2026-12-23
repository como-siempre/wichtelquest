import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Stilisierter Dönerverkäufer hinter der Theke:
 * - Kochjacke, Schürze, klassische hohe Kochmütze (Toque)
 * - Großes, glänzendes Dönermesser in der rechten Hand
 * - Sauber getrennte headGroup (leicht austauschbar für Schritt 2: Gesichtstextur oder eigenes GLB)
 * - Animiertes Atmen, gelegentliches Schneiden am Spieß, Begrüßung & Servieren
 */
export function createDoenerVendorSystem({
  scene,
  position = new THREE.Vector3(0.15, 0, -3.15),
  spitPosition = new THREE.Vector3(1.15, 1.52, -4.19)
}) {
  const root = new THREE.Group();
  root.name = 'DoenerVendorRoot';
  root.position.copy(position);
  scene.add(root);

  // Materialien
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
  const matShirt = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const matApron = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 }); // Bayerisch-blau
  const matPants = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 });
  const matShoe = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 }); // Grau-meliert
  const matHat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const matBlade = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.2, metalness: 0.45 });
  const matHandle = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });
  const matEye = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 });
  const matMouth = new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.6 });

  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  const dummyGroup = new THREE.Group();
  dummyGroup.name = 'VendorDummyGroup';
  bodyRig.add(dummyGroup);

  const soederGroup = new THREE.Group();
  soederGroup.name = 'VendorSoederGroup';
  soederGroup.visible = false;
  bodyRig.add(soederGroup);

  const gltfLoader = new GLTFLoader();

  /* -----------------------------------------------------------------------
     1. BEINE & SCHUHE
     ----------------------------------------------------------------------- */
  [-0.14, 0.14].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.82, 14), matPants);
    leg.position.set(x, 0.45, 0);
    leg.castShadow = true;
    dummyGroup.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.26), matShoe);
    shoe.position.set(x, 0.045, 0.05);
    shoe.castShadow = true;
    dummyGroup.add(shoe);
  });

  /* -----------------------------------------------------------------------
     2. OBERKÖRPER (KOCHJACKE + SCHÜRZE)
     ----------------------------------------------------------------------- */
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.88, 0);
  dummyGroup.add(upperBody);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.64, 18), matShirt);
  torso.position.y = 0.32;
  torso.scale.set(1.15, 1, 0.78);
  torso.castShadow = true;
  upperBody.add(torso);

  // Zweireihige Kochjacken-Knöpfe
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 });
  for (let i = 0; i < 3; i++) {
    [-0.07, 0.07].forEach((bx) => {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), buttonMat);
      btn.position.set(bx, 0.42 + i * 0.08, 0.185);
      upperBody.add(btn);
    });
  }

  // Schürze (Vorderteil + Hüftband)
  const apronFront = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.74, 0.05), matApron);
  apronFront.position.set(0, 0.08, 0.17);
  apronFront.castShadow = true;
  upperBody.add(apronFront);

  const apronBelt = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.38), matApron);
  apronBelt.position.set(0, 0.28, 0);
  upperBody.add(apronBelt);

  // Kragen
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 14), matShirt);
  collar.position.y = 0.64;
  upperBody.add(collar);

  /* -----------------------------------------------------------------------
     3. KOPF-GRUPPE + KOCHMÜTZE (SAUBER GEKAPSELT FÜR SCHRITT 2)
     ----------------------------------------------------------------------- */
  const headPivot = new THREE.Group();
  headPivot.name = 'VendorHeadPivot';
  headPivot.position.set(0, 0.68, 0);
  upperBody.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 12), matSkin);
  neck.position.y = 0.05;
  headPivot.add(neck);

  // Kopf
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 18), matSkin);
  headMesh.position.y = 0.21;
  headMesh.scale.set(0.92, 1.08, 0.96);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Ohren
  [-0.155, 0.155].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), matSkin);
    ear.position.set(ex, 0.21, -0.01);
    ear.scale.set(0.55, 1.1, 0.8);
    headPivot.add(ear);
  });

  // Gesichtszüge (stilisiert, freundlich)
  [-0.055, 0.055].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), matEye);
    eye.position.set(ex, 0.23, 0.145);
    headPivot.add(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.014, 0.018), matHair);
    brow.position.set(ex, 0.268, 0.145);
    brow.rotation.z = ex < 0 ? 0.08 : -0.08;
    headPivot.add(brow);
  });

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.068, 10), matSkin);
  nose.position.set(0, 0.2, 0.168);
  nose.rotation.x = Math.PI * 0.42;
  headPivot.add(nose);

  // Freundliches Lächeln
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 8, 14, Math.PI), matMouth);
  smile.position.set(0, 0.155, 0.148);
  smile.rotation.z = Math.PI;
  headPivot.add(smile);

  // Seiten- & Hinterkopfhaare unter der Kochmütze
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    matHair
  );
  hairBack.position.set(0, 0.225, -0.018);
  hairBack.scale.set(0.95, 1.02, 0.96);
  headPivot.add(hairBack);

  // Klassische weiße Kochmütze (Toque)
  const chefHat = new THREE.Group();
  chefHat.name = 'ChefHat';
  chefHat.position.set(0, 0.34, 0);
  headPivot.add(chefHat);

  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.148, 0.11, 20), matHat);
  hatBand.position.y = 0.05;
  hatBand.castShadow = true;
  chefHat.add(hatBand);

  // Luftige Falten-Krone der Kochmütze
  const puffOffsets = [
    [0, 0.18, 0, 0.16],
    [-0.09, 0.16, 0.05, 0.11],
    [0.09, 0.16, 0.05, 0.11],
    [-0.08, 0.16, -0.06, 0.11],
    [0.08, 0.16, -0.06, 0.11],
    [0, 0.23, 0, 0.13]
  ];
  puffOffsets.forEach(([px, py, pz, pr]) => {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 14, 12), matHat);
    puff.position.set(px, py, pz);
    puff.castShadow = true;
    chefHat.add(puff);
  });

  /* -----------------------------------------------------------------------
     4. ARME & GROSSES DÖNERMESSER IN DER RECHTEN HAND
     ----------------------------------------------------------------------- */
  // Linker Arm (winkt bei Begrüßung)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.31, 0.56, 0);
  upperBody.add(leftArmPivot);

  const leftSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.34, 12), matShirt);
  leftSleeve.position.y = -0.17;
  leftSleeve.castShadow = true;
  leftArmPivot.add(leftSleeve);

  const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.26, 12), matSkin);
  leftForearm.position.set(0, -0.44, 0.05);
  leftForearm.rotation.x = -0.25;
  leftArmPivot.add(leftForearm);

  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), matSkin);
  leftHand.position.set(0, -0.56, 0.09);
  leftArmPivot.add(leftHand);

  // Rechter Arm (hält das große Dönermesser!)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.31, 0.56, 0);
  upperBody.add(rightArmPivot);

  const rightSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.34, 12), matShirt);
  rightSleeve.position.y = -0.17;
  rightSleeve.castShadow = true;
  rightArmPivot.add(rightSleeve);

  const rightForearmGroup = new THREE.Group();
  rightForearmGroup.position.set(0, -0.32, 0);
  rightArmPivot.add(rightForearmGroup);

  const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.28, 12), matSkin);
  rightForearm.position.set(0, -0.12, 0.08);
  rightForearm.rotation.x = -0.58;
  rightForearmGroup.add(rightForearm);

  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), matSkin);
  rightHand.position.set(0, -0.23, 0.16);
  rightForearmGroup.add(rightHand);

  // Großes Dönermesser (langes, schlankes Säbel-/Schneidemesser, ~62 cm Gesamtlänge)
  const knifeGroup = new THREE.Group();
  knifeGroup.name = 'DoenerKnife';
  knifeGroup.position.set(0, -0.23, 0.18);
  knifeGroup.rotation.set(0.18, 0, -0.08);
  rightForearmGroup.add(knifeGroup);

  const knifeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.042, 0.16), matHandle);
  knifeHandle.position.set(0, 0, 0.04);
  knifeGroup.add(knifeHandle);

  const knifeGuard = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.068, 0.018), matBlade);
  knifeGuard.position.set(0, 0.005, 0.125);
  knifeGroup.add(knifeGuard);

  // Lange, glänzende Dönermesser-Klinge (48 cm)
  const knifeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.058, 0.48), matBlade);
  knifeBlade.position.set(0, 0.01, 0.37);
  knifeBlade.castShadow = true;
  knifeGroup.add(knifeBlade);

  // Abgerundete Klingenspitze
  const bladeTip = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.01, 12), matBlade);
  bladeTip.rotation.z = Math.PI / 2;
  bladeTip.position.set(0, 0.01, 0.61);
  knifeGroup.add(bladeTip);

  /* -----------------------------------------------------------------------
     5. ANIMATIONS- & INTERAKTIONS-STATE
     ----------------------------------------------------------------------- */
  const state = {
    mode: 'idle', // 'idle' | 'greet' | 'serve'
    vendorType: 'dummy', // 'dummy' | 'soeder'
    soederLoaded: false,
    soederLoading: false,
    soederYawOffset: 0,
    soederMorphMeshes: [],
    soederMouthMesh: null,
    jawOpen: 0,
    jawOverride: null,
    showThumbsUp: false,
    armDown: 1.0,
    greetTimer: 0,
    serveTimer: 0,
    hasGreeted: false,
    isSpeaking: false,
    onServedCallback: null
  };

  function setSpeaking(speaking) {
    state.isSpeaking = Boolean(speaking);
  }

  function setJawOverride(val) {
    state.jawOverride = typeof val === 'number' ? THREE.MathUtils.clamp(val, 0, 1) : null;
  }

  function setThumbsUp(on) {
    state.showThumbsUp = Boolean(on);
  }

  function smoothstep(edge0, edge1, x) {
    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /**
   * Baut ein 3D-MorphTarget („JawOpen“) direkt auf Söders Kopf-Geometrie:
   * - Schwenkt Unterlippe & Kinn sauber um das Kiefergelenk nach unten
   * - Hebt die Oberlippe leicht mit an
   * - Färbt die tiefe Mundspalte per Vertex-Color dunkelrot, sodass beim Öffnen
   *   sofort eine plastische 3D-Mundöffnung sichtbar wird (ohne UV-Textur-Artefakte)
   */
  function setupSoederJawMorph(mesh) {
    const geom = mesh.geometry;
    const posAttr = geom?.attributes?.position;
    if (!posAttr) return false;

    const count = posAttr.count;
    const jawPositions = new Float32Array(count * 3);
    const armPositions = new Float32Array(count * 3);

    // Exakt vermessene Kopf-Koordinaten im Roh-GLB (y ∈ [0, 1]):
    // Nasenspitze y≈0.754, Oberlippe y≈0.708..0.717, Mundlinie y≈0.704,
    // Unterlippe y≈0.690..0.702, Kinn y≈0.648..0.688, Hals/Kragen y<0.635
    const pivotX = -0.0017;
    const pivotY = 0.73;
    const pivotZ = 0.02;
    const maxJawAngle = 0.15; // Natürlich-ausdrucksstarkes Aufklappen des Unterkiefers

    // Exakt vermessener rechter Ellbogen im Roh-GLB (x < -0.158, Unterarm/Daumen z > 0.02):
    const elbowY = 0.525;
    const elbowZ = 0.035;
    const armDownAngle = 1.18; // ~68° nach unten in entspannte Ruheposition neben dem Körper

    for (let i = 0; i < count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);

      let jx = x;
      let jy = y;
      let jz = z;

      const dx = Math.abs(x - pivotX);

      // 1. Unterkiefer, Kinn & Unterlippe: scharfer Schnitt an der Mundlinie (y ≈ 0.704)
      if (y < 0.706 && y > 0.632 && z > 0.015 && dx < 0.118) {
        const topMask = smoothstep(0.706, 0.696, y);
        const botMask = smoothstep(0.634, 0.656, y);
        const sideMask = smoothstep(0.118, 0.048, dx);
        const frontMask = smoothstep(0.015, 0.075, z);
        const jawW = topMask * botMask * sideMask * frontMask;

        if (jawW > 0.0005) {
          const angle = maxJawAngle * jawW;
          const cosA = Math.cos(angle);
          const sinA = Math.sin(angle);
          const ry = y - pivotY;
          const rz = z - pivotZ;
          jy = pivotY + ry * cosA - rz * sinA - 0.005 * jawW;
          jz = pivotZ + ry * sinA + rz * cosA;
        }
      }

      // 2. Oberlippe minimal mit anheben für lebendige Artikulation
      if (y >= 0.706 && y <= 0.724 && z > 0.105 && dx < 0.052) {
        const lipBot = smoothstep(0.705, 0.71, y);
        const lipTop = smoothstep(0.724, 0.714, y);
        const lipSide = smoothstep(0.052, 0.018, dx);
        const lipFront = smoothstep(0.105, 0.128, z);
        const lipW = lipBot * lipTop * lipSide * lipFront;
        jy += 0.0035 * lipW;
        jz += 0.0015 * lipW;
      }

      jawPositions[i * 3] = jx;
      jawPositions[i * 3 + 1] = jy;
      jawPositions[i * 3 + 2] = jz;

      // 3. Rechter Unterarm & Daumen-hoch-Hand in entspannte Ruheposition nach unten schwenken
      let ax = x;
      let ay = y;
      let az = z;
      if (x < -0.155 && y > 0.42 && y < 0.73 && z > 0.01) {
        const xMask = smoothstep(-0.156, -0.184, x);
        const zMask = smoothstep(0.012, 0.11, z);
        const yMask = smoothstep(0.42, 0.47, y) * smoothstep(0.73, 0.705, y);
        const armW = xMask * zMask * yMask;
        if (armW > 0.0005) {
          const ang = armDownAngle * armW;
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);
          const ry = y - elbowY;
          const rz = z - elbowZ;
          ay = elbowY + ry * cosA - rz * sinA;
          az = elbowZ + ry * sinA + rz * cosA;
        }
      }

      armPositions[i * 3] = ax;
      armPositions[i * 3 + 1] = ay;
      armPositions[i * 3 + 2] = az;
    }

    const jawAttr = new THREE.BufferAttribute(jawPositions, 3);
    jawAttr.name = 'JawOpen';
    const armAttr = new THREE.BufferAttribute(armPositions, 3);
    armAttr.name = 'ArmDown';
    geom.morphAttributes.position = [jawAttr, armAttr];
    mesh.updateMorphTargets();
    if (mesh.morphTargetInfluences && mesh.morphTargetInfluences.length >= 2) {
      mesh.morphTargetInfluences[1] = state.armDown;
    }
    return true;
  }

  /**
   * Erzeugt ein leicht gebogenes 3D-Mundöffnungs-Mesh (Mundhöhle, obere Zähne, Zunge),
   * das exakt der Gesichtskrümmung von soeder.glb anliegt und sich synchron zum Unterkiefer öffnet.
   */
  function createSoederMouthMesh() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);

    // 1. Weicher Lippenschatten-Rand
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(128, 64, 108, 52, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(138, 86, 62, 0.85)';
    ctx.fill();

    // 2. Dunkle Mundhöhle innen
    ctx.beginPath();
    ctx.ellipse(128, 64, 96, 44, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#26060a';
    ctx.fill();
    ctx.clip();

    // 3. Obere Zahnreihe (leicht abgerundet)
    const teethGrad = ctx.createLinearGradient(0, 18, 0, 44);
    teethGrad.addColorStop(0, '#f8fafc');
    teethGrad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = teethGrad;
    ctx.beginPath();
    ctx.roundRect(42, 16, 172, 24, [0, 0, 14, 14]);
    ctx.fill();

    // Feine Zahntrennlinien
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = 2;
    for (let tx = 66; tx <= 190; tx += 24) {
      ctx.beginPath();
      ctx.moveTo(tx, 18);
      ctx.lineTo(tx, 39);
      ctx.stroke();
    }

    // 4. Zunge am unteren Rand der Mundhöhle
    const tongueGrad = ctx.createRadialGradient(128, 104, 8, 128, 100, 68);
    tongueGrad.addColorStop(0, '#c44954');
    tongueGrad.addColorStop(1, '#7a1d28');
    ctx.fillStyle = tongueGrad;
    ctx.beginPath();
    ctx.ellipse(128, 104, 66, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const mouthTex = new THREE.CanvasTexture(canvas);
    mouthTex.colorSpace = THREE.SRGBColorSpace;
    mouthTex.needsUpdate = true;

    // Gebogene Fläche passend zur exakt vermessenen Gesichtskrümmung (z(x) ≈ 0.1435 - 15 * x²)
    const w = 0.072;
    const h = 0.032;
    const geom = new THREE.PlaneGeometry(w, h, 16, 6);
    const p = geom.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i);
      const ly = p.getY(i);
      const curveZ = -15.5 * lx * lx - 3.5 * ly * ly;
      p.setZ(i, curveZ);
    }
    geom.computeVertexNormals();

    const mat = new THREE.MeshBasicMaterial({
      map: mouthTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = 'SoederAnimatedMouth';
    mesh.position.set(-0.0017, 0.704, 0.1425);
    mesh.visible = false;
    mesh.renderOrder = 2;
    return mesh;
  }

  /**
   * Malt die türkise Krawatte in der Söder-Textur in sattes Türkei-Rot (#E30A17) um
   * und zeichnet einen klaren weißen Halbmond + 5-zackigen Stern darauf.
   */
  function applyTurkishFlagTieToTexture(map) {
    if (!map || !map.image) return map;
    const img = map.image;
    const srcW = img.width || 2048;
    const srcH = img.height || 2048;
    const w = Math.min(2048, srcW);
    const h = Math.min(2048, srcH);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // 1. Alle türkisen Krawatten-Pixel in leuchtendes Türkei-Rot (#E30A17) umfärben
    let minX = w, maxX = 0, minY = h, maxY = 0;
    let upperSumX = 0, upperSumY = 0, upperCount = 0;
    let lowerSumX = 0, lowerSumY = 0, lowerCount = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        // Türkis-Erkennung (hohes G & B im Vergleich zu R, aber kein reines Grün des Janker-Kragens)
        const isTurquoise = g > r + 22 && b > r + 18 && g > 85 && b > 85 && Math.abs(g - b) < 75;
        if (isTurquoise) {
          // Helligkeit/Schattierung der Original-Krawatte leicht erhalten
          const lum = (g * 0.55 + b * 0.45) / 185;
          const shade = THREE.MathUtils.clamp(lum, 0.55, 1.15);
          data[idx] = Math.min(255, Math.round(227 * shade));
          data[idx + 1] = Math.min(255, Math.round(10 * shade));
          data[idx + 2] = Math.min(255, Math.round(23 * shade));

          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;

          // Obere Brust-Krawatte (y ~ 22%..38%) vs. unteres Krawattenende (y ~ 75%..96%)
          if (y > h * 0.2 && y < h * 0.4 && x > w * 0.55 && x < w * 0.82) {
            upperSumX += x;
            upperSumY += y;
            upperCount++;
          } else if (y > h * 0.72 && x > w * 0.65 && x < w * 0.82) {
            lowerSumX += x;
            lowerSumY += y;
            lowerCount++;
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Hilfsfunktion: Weißer Halbmond + 5-zackiger Stern (türkische Flagge)
    function drawCrescentAndStar(cx, cy, radius, rotationRad = 0) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotationRad);

      // Äußerer weißer Kreis des Halbmonds
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-radius * 0.18, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      // Innerer roter Ausschnitt für scharfen Halbmond
      ctx.fillStyle = '#e30a17';
      ctx.beginPath();
      ctx.arc(radius * 0.08, 0, radius * 0.78, 0, Math.PI * 2);
      ctx.fill();

      // 5-zackiger weißer Stern rechts vom Halbmond
      const sx = radius * 0.68;
      const sy = 0;
      const outerR = radius * 0.42;
      const innerR = radius * 0.17;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? outerR : innerR;
        const px = sx + Math.cos(ang) * rad;
        const py = sy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    // 2. Halbmond + Stern auf den sichtbaren oberen Brustteil der Krawatte setzen
    if (upperCount > 50) {
      const ucx = upperSumX / upperCount;
      const ucy = upperSumY / upperCount;
      // Hoch platziert (direkt unter dem Knoten), damit Halbmond + Stern komplett über der Theke sichtbar sind
      drawCrescentAndStar(ucx - w * 0.042, ucy, w * 0.014, 0);
      drawCrescentAndStar(ucx + w * 0.004, ucy, w * 0.015, 0);
    }

    // 3. Auch auf das untere Krawattenblatt setzen
    if (lowerCount > 50) {
      const lcx = lowerSumX / lowerCount;
      const lcy = lowerSumY / lowerCount;
      drawCrescentAndStar(lcx, lcy, w * 0.014, 0);
    }

    const newTex = new THREE.CanvasTexture(canvas);
    newTex.colorSpace = THREE.SRGBColorSpace;
    newTex.flipY = map.flipY;
    newTex.wrapS = map.wrapS;
    newTex.wrapT = map.wrapT;
    newTex.anisotropy = 8;
    newTex.needsUpdate = true;
    return newTex;
  }

  async function loadSoederModel(url = '../../../assets/models/soeder.glb', { targetHeight = 2.08, yawOffset = 0 } = {}) {
    if (state.soederLoaded) return;
    if (state.soederLoading) return;
    state.soederLoading = true;
    state.soederYawOffset = yawOffset;

    try {
      const gltf = await gltfLoader.loadAsync(url);
      const model = gltf.scene;
      state.soederMorphMeshes = [];
      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const hasJawMorph = setupSoederJawMorph(obj);
          if (hasJawMorph) state.soederMorphMeshes.push(obj);
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (!m) return;
            if (m.map && m.map.image) {
              m.map = applyTurkishFlagTieToTexture(m.map);
            }
            if (typeof m.metalness === 'number' && m.metalness > 0.35) m.metalness = 0.08;
            if (typeof m.roughness === 'number' && m.roughness < 0.45) m.roughness = 0.65;
            m.needsUpdate = true;
          });
        }
      });

      // Auf Zielhöhe skalieren und sauber auf y = 0 setzen
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.y > 0.001 ? targetHeight / size.y : 1.0;
      model.scale.setScalar(scale);

      const scaledBox = new THREE.Box3().setFromObject(model);
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);
      model.position.x -= scaledCenter.x;
      model.position.z -= scaledCenter.z;
      model.position.y -= scaledBox.min.y;
      model.rotation.y = yawOffset;

      // Gebogenes 3D-Mundöffnungs-Mesh direkt im Roh-Koordinatensystem des Modells verankern
      state.soederMouthMesh = createSoederMouthMesh();
      model.add(state.soederMouthMesh);

      while (soederGroup.children.length > 0) {
        soederGroup.remove(soederGroup.children[0]);
      }
      soederGroup.add(model);
      state.soederLoaded = true;
    } finally {
      state.soederLoading = false;
    }
  }

  async function setVendorType(type = 'dummy', url = '../../../assets/models/soeder.glb') {
    const next = type === 'soeder' ? 'soeder' : 'dummy';
    if (next === 'soeder' && !state.soederLoaded) {
      await loadSoederModel(url);
    }
    state.vendorType = next;
    dummyGroup.visible = next === 'dummy';
    soederGroup.visible = next === 'soeder';
    return state.vendorType;
  }

  function triggerGreeting() {
    if (state.mode === 'serve') return;
    state.mode = 'greet';
    state.greetTimer = 2.6;
    state.hasGreeted = true;
  }

  function triggerServe(onDone = null) {
    state.mode = 'serve';
    state.serveTimer = 2.4;
    state.onServedCallback = onDone;
  }

  /**
   * Optionaler Hook für Schritt 2: Gesichtstextur (Foto/Grafik) auf die Kopf-Vorderseite legen.
   */
  function applyFaceTexture(textureUrl) {
    const loader = new THREE.TextureLoader();
    loader.load(textureUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      const facePlane = new THREE.Mesh(
        new THREE.CircleGeometry(0.13, 24),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 })
      );
      facePlane.position.set(0, 0.21, 0.162);
      headPivot.add(facePlane);
    });
  }

  function update(dt, elapsed, playerPos) {
    // Sanftes Atmen
    upperBody.position.y = 0.88 + Math.sin(elapsed * 2.2) * 0.012;

    // Zielrichtung berechnen (Standard: Richtung Eingang +Z; bei Nähe: Richtung Spieler; bei Serve: Richtung Spieß)
    let targetYaw = 0;
    let playerDist = 99;
    if (playerPos) {
      const dx = playerPos.x - root.position.x;
      const dz = playerPos.z - root.position.z;
      playerDist = Math.hypot(dx, dz);
      if (playerDist < 5.5) {
        targetYaw = Math.atan2(dx, dz);
      }
    }

    if (state.mode === 'serve') {
      state.serveTimer -= dt;
      // Erste Hälfte: zum Spieß drehen und dynamisch Fleisch abschneiden
      if (state.serveTimer > 0.75) {
        const sdx = spitPosition.x - root.position.x;
        const sdz = spitPosition.z - root.position.z;
        targetYaw = Math.atan2(sdx, sdz);
        const sliceWave = Math.sin(elapsed * 14);
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, -1.05 + sliceWave * 0.35, Math.min(1, dt * 12));
        rightArmPivot.rotation.z = THREE.MathUtils.lerp(rightArmPivot.rotation.z, -0.15, Math.min(1, dt * 10));
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -0.45, Math.min(1, dt * 8));
        leftArmPivot.rotation.z = THREE.MathUtils.lerp(leftArmPivot.rotation.z, 0.12, Math.min(1, dt * 8));
      } else {
        // Zweite Hälfte: zum Spieler zurückdrehen und Döner präsentieren
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, -0.75, Math.min(1, dt * 8));
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -0.95, Math.min(1, dt * 8));
      }

      if (state.serveTimer <= 0) {
        state.mode = 'idle';
        state.showThumbsUp = true; // Bestellung abgeschlossen -> Arm heben & Daumen hoch!
        const cb = state.onServedCallback;
        state.onServedCallback = null;
        if (typeof cb === 'function') cb();
      }
    } else if (state.mode === 'greet') {
      state.greetTimer -= dt;
      // Linker Arm winkt freundlich, rechter Arm hält das Dönermesser stolz leicht angehoben
      leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -2.25, Math.min(1, dt * 8));
      leftArmPivot.rotation.z = Math.sin(elapsed * 10) * 0.28 - 0.25;

      rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, -0.82, Math.min(1, dt * 6));
      rightArmPivot.rotation.z = THREE.MathUtils.lerp(rightArmPivot.rotation.z, -0.12, Math.min(1, dt * 6));

      if (state.greetTimer <= 0) {
        state.mode = 'idle';
      }
    } else {
      // Idle hinter der Theke: hält das Dönermesser einsatzbereit vor sich, sanfte Bewegung
      const idleSway = Math.sin(elapsed * 1.9) * 0.08;
      rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, -0.68 + idleSway, Math.min(1, dt * 5));
      rightArmPivot.rotation.z = THREE.MathUtils.lerp(rightArmPivot.rotation.z, -0.06, Math.min(1, dt * 5));
      leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -0.12 - idleSway * 0.5, Math.min(1, dt * 5));
      leftArmPivot.rotation.z = THREE.MathUtils.lerp(leftArmPivot.rotation.z, 0.08, Math.min(1, dt * 5));
    }

    // Sanft Richtung Ziel drehen
    let diff = targetYaw - bodyRig.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    bodyRig.rotation.y += diff * Math.min(1, dt * 5.2);

    // Kopf folgt leicht dem Spieler
    headPivot.rotation.y = THREE.MathUtils.lerp(headPivot.rotation.y, THREE.MathUtils.clamp(diff * 0.45, -0.45, 0.45), Math.min(1, dt * 6));

    // Einfache Mund-Animation beim Sprechen (TTS) + lebendige Bewegung für das GLB-Modell
    if (state.isSpeaking) {
      const mouthScale = 1.0 + Math.abs(Math.sin(elapsed * 16)) * 1.45;
      smile.scale.set(1.0, mouthScale, 1.0);
    } else {
      smile.scale.y = THREE.MathUtils.lerp(smile.scale.y, 1.0, Math.min(1, dt * 12));
    }

    if (soederGroup.visible) {
      const talkBob = state.isSpeaking ? Math.abs(Math.sin(elapsed * 11)) * 0.022 : Math.sin(elapsed * 2.2) * 0.008;
      const greetTilt = state.mode === 'greet' ? Math.sin(elapsed * 7) * 0.06 : 0;
      const serveLean = state.mode === 'serve' ? Math.sin(elapsed * 12) * 0.07 : 0;
      const talkNod = state.isSpeaking ? Math.sin(elapsed * 6.5) * 0.03 : 0;
      soederGroup.position.y = talkBob;
      soederGroup.rotation.z = THREE.MathUtils.lerp(soederGroup.rotation.z, greetTilt + serveLean, Math.min(1, dt * 8));
      soederGroup.rotation.x = THREE.MathUtils.lerp(soederGroup.rotation.x, talkNod, Math.min(1, dt * 10));

      // Kiefer- & Mund-Animation (Silben-Rhythmus beim Sprechen)
      let targetJaw = 0;
      if (state.jawOverride !== null) {
        targetJaw = state.jawOverride;
      } else if (state.isSpeaking) {
        const s1 = Math.sin(elapsed * 13.5);
        const s2 = Math.sin(elapsed * 22.1 + 1.1) * 0.5;
        const s3 = Math.sin(elapsed * 7.3 + 0.4) * 0.35;
        const raw = 0.48 + 0.46 * (s1 + s2 + s3) / 1.85;
        targetJaw = THREE.MathUtils.clamp(raw, 0.08, 1.0);
      }
      state.jawOpen = THREE.MathUtils.lerp(state.jawOpen, targetJaw, Math.min(1, dt * 20));
      // Rechter Arm: im Normalzustand unten (1.0), nach abgeschlossener Dönerbestellung gehoben (0.0 -> Daumen hoch!)
      const targetArmDown = state.showThumbsUp ? 0.0 : 1.0;
      state.armDown = THREE.MathUtils.lerp(state.armDown, targetArmDown, Math.min(1, dt * 7.5));
      state.soederMorphMeshes.forEach((m) => {
        if (m.morphTargetInfluences && m.morphTargetInfluences.length > 0) {
          m.morphTargetInfluences[0] = state.jawOpen;
        }
        if (m.morphTargetInfluences && m.morphTargetInfluences.length > 1) {
          m.morphTargetInfluences[1] = state.armDown;
        }
      });
      if (state.soederMouthMesh) {
        const openAmt = state.jawOpen;
        state.soederMouthMesh.visible = openAmt > 0.04;
        if (state.soederMouthMesh.visible) {
          state.soederMouthMesh.scale.set(0.86 + 0.16 * openAmt, 0.1 + 1.05 * openAmt, 1);
          state.soederMouthMesh.position.y = 0.706 - 0.0085 * openAmt;
          state.soederMouthMesh.position.z = 0.1425 - 0.0015 * openAmt;
        }
      }
    }

    return { playerDist };
  }

  return {
    root,
    headPivot,
    knifeGroup,
    soederGroup,
    state,
    triggerGreeting,
    triggerServe,
    setSpeaking,
    setJawOverride,
    setThumbsUp,
    loadSoederModel,
    setVendorType,
    applyFaceTexture,
    update
  };
}
