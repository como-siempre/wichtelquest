import * as THREE from 'three';

/**
 * Definitionen, Low-Poly-Meshes und Spiel-Logik für die 6 platzierbaren
 * Editor-Objekte in „Spielzeug-Leutkirch“.
 */

export const OBJECT_CATALOG = [
  {
    id: 'ramp',
    name: 'Stunt-Schanze',
    short: 'Schanze',
    icon: '📐',
    desc: 'Knallgelb/orange Schanze mit funktionierender Sprung-Physik',
    accent: '#f59e0b'
  },
  {
    id: 'boost',
    name: 'Boost-Pad',
    short: 'Boost',
    icon: '⚡',
    desc: 'Leuchtende Pfeile – gibt beim Überfahren kräftigen Temposchub',
    accent: '#d946ef'
  },
  {
    id: 'obstacle',
    name: 'Hindernis',
    short: 'Hindernis',
    icon: '🚧',
    desc: 'Pylonen & Strohballen mit echter Kollision',
    accent: '#ef4444'
  },
  {
    id: 'collectible',
    name: 'Sammel-Stern',
    short: 'Stern',
    icon: '⭐',
    desc: 'Schwebender, rotierender Stern fürs Punktesystem',
    accent: '#eab308'
  },
  {
    id: 'animal',
    name: 'Tier-Spawner',
    short: 'Tier',
    icon: '🐄',
    desc: 'Low-Poly Kuh oder Biber – läuft gemächlich über die Straße',
    accent: '#22c55e'
  },
  {
    id: 'npcCar',
    name: 'NPC-Fahrzeug',
    short: 'NPC-Auto',
    icon: '🚗',
    desc: 'Buntes Low-Poly-Auto auf dem äußeren Altstadt-Ring',
    accent: '#38bdf8'
  }
];

// Abmessungen für Stunt-Schanze & Boost-Pad (Grafik + exakte Physik-Abfrage identisch)
export const RAMP_SPEC = {
  width: 6.4,
  length: 11.5,
  height: 3.1
};

export const BOOST_SPEC = {
  width: 5.2,
  length: 7.4
};

// --- Gecachte prozedurale Texturen für Schanze & Boost-Pad ---
let _rampStripeTex = null;
let _boostChevronTex = null;

function getRampStripeTexture() {
  if (_rampStripeTex) return _rampStripeTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Knallgelber Grund
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(0, 0, 256, 512);

  // Orange diagonale Chevron-Streifen (zeigen Richtung Absprungkante)
  ctx.fillStyle = '#F97316';
  for (let y = -128; y < 640; y += 72) {
    ctx.beginPath();
    ctx.moveTo(0, y + 48);
    ctx.lineTo(128, y);
    ctx.lineTo(256, y + 48);
    ctx.lineTo(256, y + 82);
    ctx.lineTo(128, y + 34);
    ctx.lineTo(0, y + 82);
    ctx.closePath();
    ctx.fill();
  }

  // Weiße Seitenränder
  ctx.fillStyle = '#FFFBEB';
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(242, 0, 14, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _rampStripeTex = tex;
  return tex;
}

function getBoostChevronTexture() {
  if (_boostChevronTex) return _boostChevronTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Kräftiger Arcade-Untergrund (wie im Moodboard: Violett/Magenta + gelbe Pfeile)
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#7E22CE');
  bg.addColorStop(0.5, '#A21CAF');
  bg.addColorStop(1, '#6B21A8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 512);

  // Helle Umrandung
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 498);

  // 3 leuchtende Pfeile nach vorne (-Z)
  for (let i = 0; i < 3; i++) {
    const baseY = 120 + i * 150;
    ctx.fillStyle = i === 0 ? '#FEF08A' : '#FACC15';
    ctx.beginPath();
    ctx.moveTo(36, baseY + 56);
    ctx.lineTo(128, baseY - 26);
    ctx.lineTo(220, baseY + 56);
    ctx.lineTo(192, baseY + 86);
    ctx.lineTo(128, baseY + 28);
    ctx.lineTo(64, baseY + 86);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _boostChevronTex = tex;
  return tex;
}

/**
 * Erzeugt ein 5-zackiges Stern-Mesh (für Sammel-Items).
 */
function createStarGeometry(outerR = 1.05, innerR = 0.46, depth = 0.34) {
  const shape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08
  });
  geo.center();
  return geo;
}

/**
 * Baut das 3D-Mesh für einen der 6 platzierbaren Objekttypen.
 */
export function buildPlaceableMesh(type, variant = 0) {
  const group = new THREE.Group();
  group.userData.placeableType = type;

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.82,
      metalness: 0.06,
      ...extra
    });

  if (type === 'ramp') {
    const { width, length, height } = RAMP_SPEC;
    const segZ = 14;

    // Fahrfläche exakt passend zur analytischen Kurve h(t) = height * t^1.15
    // Lokal: +length/2 = Auffahrt (y=0), -length/2 = Absprungkante (y=height)
    const surfGeo = new THREE.PlaneGeometry(width, length, 2, segZ);
    surfGeo.rotateX(-Math.PI / 2);
    const pos = surfGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lz = pos.getZ(i);
      const t = Math.max(0, Math.min(1, (length / 2 - lz) / length));
      pos.setY(i, height * Math.pow(t, 1.15) + 0.04);
    }
    surfGeo.computeVertexNormals();

    const surfMat = new THREE.MeshStandardMaterial({
      map: getRampStripeTexture(),
      roughness: 0.65,
      metalness: 0.05,
      side: THREE.DoubleSide
    });
    const surfMesh = new THREE.Mesh(surfGeo, surfMat);
    surfMesh.castShadow = true;
    surfMesh.receiveShadow = true;
    group.add(surfMesh);

    // Seitliche Wangen (extrudiertes Profil)
    const sideShape = new THREE.Shape();
    sideShape.moveTo(0, 0);
    for (let i = 0; i <= segZ; i++) {
      const t = i / segZ;
      sideShape.lineTo(t * length, height * Math.pow(t, 1.15));
    }
    sideShape.lineTo(length, 0);
    sideShape.closePath();

    const sideGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 0.35, bevelEnabled: false });
    sideGeo.rotateY(Math.PI / 2);

    const sideMat = matte('#EA580C');
    [-width / 2 - 0.35, width / 2].forEach((sx) => {
      const side = new THREE.Mesh(sideGeo, sideMat);
      side.position.set(sx, 0, length / 2);
      side.castShadow = true;
      side.receiveShadow = true;
      group.add(side);
    });

    // Rückwand an der Absprungkante
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.7, height, 0.35),
      matte('#DC2626')
    );
    back.position.set(0, height / 2, -length / 2 - 0.12);
    back.castShadow = true;
    back.receiveShadow = true;
    group.add(back);
  } else if (type === 'boost') {
    const { width, length } = BOOST_SPEC;
    // Leuchtendes Boost-Pad knapp über der Straße
    const padMat = new THREE.MeshStandardMaterial({
      map: getBoostChevronTexture(),
      emissive: '#A855F7',
      emissiveIntensity: 0.45,
      roughness: 0.45,
      metalness: 0.1
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, length), padMat);
    pad.position.y = 0.34;
    pad.receiveShadow = true;
    group.add(pad);

    // Seitliche kleine Leucht-Leisten
    const stripMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    [-width / 2 - 0.14, width / 2 + 0.14].forEach((sx) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, length), stripMat);
      strip.position.set(sx, 0.37, 0);
      group.add(strip);
    });
  } else if (type === 'obstacle') {
    // Abwechslung: Variante 0 = Pylonen-Barriere, Variante 1 = Strohballen-Gruppe
    if (variant % 2 === 0) {
      const coneOrange = matte('#F97316');
      const coneWhite = matte('#F8FAFC');
      const baseDark = matte('#334155');

      const offsets = [
        [-1.3, 0],
        [0, -0.35],
        [1.3, 0]
      ];
      offsets.forEach(([ox, oz]) => {
        const coneGroup = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.75), baseDark);
        base.position.y = 0.06;
        coneGroup.add(base);

        const body = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 8), coneOrange);
        body.position.y = 0.65;
        body.castShadow = true;
        coneGroup.add(body);

        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.26, 8), coneWhite);
        stripe.position.y = 0.68;
        coneGroup.add(stripe);

        coneGroup.position.set(ox, 0, oz);
        group.add(coneGroup);
      });

      // Rot-weiße Absperr-Latte dazwischen
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.14), matte('#EF4444'));
      bar.position.set(0, 0.85, -0.1);
      bar.castShadow = true;
      group.add(bar);
    } else {
      // Strohballen-Gruppe
      const hayMat = matte('#D4A359');
      const ropeMat = matte('#854D0E');
      const bales = [
        { x: -0.95, y: 0.65, z: 0.2, ry: 0.12 },
        { x: 0.95, y: 0.65, z: -0.15, ry: -0.18 },
        { x: 0.0, y: 1.75, z: 0.05, ry: 0.05 }
      ];
      bales.forEach((b) => {
        const bale = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.25, 1.25), hayMat);
        bale.position.set(b.x, b.y, b.z);
        bale.rotation.y = b.ry;
        bale.castShadow = true;
        bale.receiveShadow = true;
        group.add(bale);

        const rope = new THREE.Mesh(new THREE.BoxGeometry(1.84, 1.28, 0.12), ropeMat);
        rope.position.set(b.x, b.y, b.z);
        rope.rotation.y = b.ry;
        group.add(rope);
      });
    }
  } else if (type === 'collectible') {
    const starMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#F59E0B',
      emissiveIntensity: 0.5,
      roughness: 0.35,
      metalness: 0.25
    });
    const starMesh = new THREE.Mesh(createStarGeometry(1.1, 0.48, 0.32), starMat);
    starMesh.position.y = 1.65;
    starMesh.castShadow = true;
    starMesh.name = 'CollectibleStarMesh';
    group.add(starMesh);

    // Dezenter Bodenring zur Orientierung
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.35, 24),
      new THREE.MeshBasicMaterial({
        color: '#FDE047',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.07;
    group.add(halo);
  } else if (type === 'animal') {
    // Low-Poly Allgäu-Kuh (Variante 0) oder Biber (Variante 1)
    const walker = new THREE.Group();
    walker.name = 'AnimalWalker';
    group.add(walker);

    if (variant % 2 === 0) {
      // Niedliche Low-Poly Allgäu-Kuh (Kopf zeigt nach +Z)
      const whiteMat = matte('#F8FAFC');
      const spotMat = matte('#3B2F2F');
      const snoutMat = matte('#F5B7B1');
      const hornMat = matte('#E5D5B5');

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.0, 2.0), whiteMat);
      body.position.set(0, 1.15, 0);
      body.castShadow = true;
      walker.add(body);

      const spot1 = new THREE.Mesh(new THREE.BoxGeometry(1.09, 0.55, 0.72), spotMat);
      spot1.position.set(0, 1.25, -0.25);
      walker.add(spot1);

      const spot2 = new THREE.Mesh(new THREE.BoxGeometry(1.09, 0.4, 0.52), spotMat);
      spot2.position.set(0, 1.0, 0.55);
      walker.add(spot2);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 0.78), whiteMat);
      head.position.set(0, 1.48, 1.22);
      head.castShadow = true;
      walker.add(head);

      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.24), snoutMat);
      snout.position.set(0, 1.32, 1.66);
      walker.add(snout);

      [-0.3, 0.3].forEach((hx) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 6), hornMat);
        horn.position.set(hx, 1.92, 1.18);
        horn.rotation.z = hx > 0 ? -0.35 : 0.35;
        walker.add(horn);
      });

      const legs = [];
      [[-0.35, 0.65], [0.35, 0.65], [-0.35, -0.65], [0.35, -0.65]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.75, 0.24), spotMat);
        leg.position.set(lx, 0.38, lz);
        leg.castShadow = true;
        walker.add(leg);
        legs.push(leg);
      });
      walker.userData.legs = legs;
    } else {
      // Niedlicher Low-Poly Biber (braun mit breiter Kelle & Zähnchen)
      const furMat = matte('#7C4A2D');
      const bellyMat = matte('#A47148');
      const tailMat = matte('#3E3632');
      const toothMat = matte('#FFFBEB');

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 1.55), furMat);
      body.position.set(0, 0.65, 0);
      body.castShadow = true;
      walker.add(body);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.68), bellyMat);
      head.position.set(0, 0.85, 0.95);
      head.castShadow = true;
      walker.add(head);

      const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), toothMat);
      teeth.position.set(0, 0.64, 1.3);
      walker.add(teeth);

      // Flache Biber-Kelle
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.95), tailMat);
      tail.position.set(0, 0.35, -1.15);
      tail.rotation.x = -0.18;
      tail.castShadow = true;
      walker.add(tail);

      const legs = [];
      [[-0.32, 0.42], [0.32, 0.42], [-0.32, -0.42], [0.32, -0.42]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.36, 0.22), tailMat);
        leg.position.set(lx, 0.18, lz);
        walker.add(leg);
        legs.push(leg);
      });
      walker.userData.legs = legs;
    }
  } else if (type === 'npcCar') {
    const palette = ['#38BDF8', '#FBBF24', '#FB7185', '#34D399', '#A78BFA', '#FB923C'];
    const bodyColor = palette[variant % palette.length];
    const bodyMat = matte(bodyColor, { roughness: 0.55 });
    const glassMat = matte('#1E293B', { roughness: 0.25, metalness: 0.45 });
    const tireMat = matte('#1E293B', { roughness: 0.9 });
    const rimMat = matte('#E2E8F0', { roughness: 0.4 });

    // Kompakter, freundlicher Spielzeug-Kleinwagen (Front = +Z)
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 3.85), bodyMat);
    lower.position.y = 0.72;
    lower.castShadow = true;
    lower.receiveShadow = true;
    group.add(lower);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.68, 2.05), bodyMat);
    cabin.position.set(0, 1.38, -0.15);
    cabin.castShadow = true;
    group.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.48, 2.1), glassMat);
    windshield.position.set(0, 1.38, -0.15);
    group.add(windshield);

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.44, 1.75), glassMat);
    sideGlass.position.set(0, 1.38, -0.15);
    group.add(sideGlass);

    // Scheinwerfer & Rücklichter
    const headMat = new THREE.MeshBasicMaterial({ color: '#FEF9C3' });
    const tailMat = new THREE.MeshBasicMaterial({ color: '#EF4444' });
    [-0.6, 0.6].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headMat);
      hl.position.set(lx, 0.78, 1.94);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), tailMat);
      tl.position.set(lx, 0.78, -1.94);
      group.add(tl);
    });

    // 4 Räder
    const wheels = [];
    const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 12);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10);
    rimGeo.rotateZ(Math.PI / 2);

    [[-0.94, 1.18], [0.94, 1.18], [-0.94, -1.18], [0.94, -1.18]].forEach(([wx, wz]) => {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.38, wz);
      const t = new THREE.Mesh(tireGeo, tireMat);
      t.castShadow = true;
      wg.add(t);
      wg.add(new THREE.Mesh(rimGeo, rimMat));
      group.add(wg);
      wheels.push(wg);
    });
    group.userData.wheels = wheels;
  }

  return group;
}

/**
 * Analytische Höhen-, Normalen- und Rampen-Abfrage für eine beliebig gedrehte
 * Stunt-Schanze. Klinkt sich nahtlos in getGroundInfo(x, z) ein!
 */
export function sampleRotatedRamp(rampObj, x, z) {
  const dx = x - rampObj.x;
  const dz = z - rampObj.z;
  const cos = Math.cos(rampObj.rotY);
  const sin = Math.sin(rampObj.rotY);

  // Welt -> Lokal (Inversion von Three.js rotation.y = rotY)
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const halfW = RAMP_SPEC.width / 2;
  const halfL = RAMP_SPEC.length / 2;
  if (Math.abs(lx) > halfW || Math.abs(lz) > halfL) return null;

  const t = Math.max(0, Math.min(1, (halfL - lz) / RAMP_SPEC.length));
  const h = RAMP_SPEC.height * Math.pow(t, 1.15);

  // Ableitung dh/dlz (lokal steigt die Rampe nach -Z an)
  const dt = 0.02;
  const t2 = Math.min(1, t + dt);
  const h2 = RAMP_SPEC.height * Math.pow(t2, 1.15);
  const slope = (h2 - h) / (dt * RAMP_SPEC.length);

  // Lokale Normale (0, 1, slope) zurück in Weltkoordinaten drehen
  const nx = slope * sin;
  const nz = slope * cos;
  const normal = new THREE.Vector3(nx, 1, nz).normalize();

  return {
    height: h,
    normal,
    surface: 'Stunt-Schanze',
    isRamp: true
  };
}

/**
 * Prüft, ob ein Punkt (x, z) auf einem gedrehten Boost-Pad liegt.
 */
export function isInsideRotatedBoost(boostObj, x, z) {
  const dx = x - boostObj.x;
  const dz = z - boostObj.z;
  const cos = Math.cos(boostObj.rotY);
  const sin = Math.sin(boostObj.rotY);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  return Math.abs(lx) <= BOOST_SPEC.width / 2 + 0.4 && Math.abs(lz) <= BOOST_SPEC.length / 2 + 0.4;
}

/**
 * Findet den nächsten Parameter t ∈ [0, 1) auf einer geschlossenen Kurve
 * für einen platzierten NPC-Wagen.
 */
export function findClosestCurveT(curve, x, z, samples = 120) {
  let bestT = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    const p = curve.getPointAt(t);
    const dx = p.x - x;
    const dz = p.z - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestT = t;
    }
  }
  return bestT;
}
