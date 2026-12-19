import * as THREE from 'three';
import {
  createPlazaTexture,
  createRathausFacadeTexture,
  createAutokinoStandbyTexture
} from './textures.js';

/**
 * Fügt einem Mesh dezente Architekturmodell-Kantenlinien via THREE.EdgesGeometry hinzu.
 */
export function addArchitecturalEdges(mesh, edgeMaterial, thresholdDeg = 28) {
  if (!mesh || !mesh.geometry) return null;
  const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, thresholdDeg);
  const lines = new THREE.LineSegments(edgesGeo, edgeMaterial);
  mesh.add(lines);
  return lines;
}

/**
 * Erzeugt ein Satteldach-Prisma (entlang Z extrudiert) mit sauberer Giebelfront.
 */
function createGableRoofGeometry(width, height, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(0, height);
  shape.lineTo(width / 2, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Erstellt die 5 markanten Leutkirch-Hero-Spots.
 * Jeder Spot besitzt eine klare Hook-Stelle (`spotConfig.glbPath`),
 * um ihn später 1:1 durch ein eigenes .glb-Modell zu ersetzen.
 */
export function buildHeroSpots({ config, edgeMaterial, gltfLoader, addBoxCollider }) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'LeutkirchHeroSpots';

  const matte = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: config.materials.roughness,
      metalness: config.materials.metalness,
      ...extra
    });

  const addEdgesRecursive = (obj) => {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (!child.userData.noEdges) {
          addArchitecturalEdges(child, edgeMaterial, config.colors.edgeThresholdDeg);
        }
      }
    });
  };

  /**
   * Generischer Hero-Spot-Hook:
   * Baut zuerst den Low-Poly-Platzhalter und ersetzt ihn automatisch 1:1,
   * sobald in mapConfig.js `glbPath` hinterlegt ist.
   */
  function mountHeroSpot(spotCfg, buildPlaceholderFn, colliderSize) {
    const anchor = new THREE.Group();
    anchor.name = `HeroSpot_${spotCfg.id}`;
    anchor.position.set(spotCfg.x, 0, spotCfg.z);
    anchor.rotation.y = spotCfg.rotationY || 0;

    const placeholder = buildPlaceholderFn();
    placeholder.name = `Placeholder_${spotCfg.id}`;
    anchor.add(placeholder);
    rootGroup.add(anchor);

    if (colliderSize) {
      addBoxCollider(spotCfg.x, spotCfg.z, colliderSize.w, colliderSize.d);
    }

    // 1:1 GLB-Austausch-Hook
    if (spotCfg.glbPath && gltfLoader) {
      gltfLoader.load(
        spotCfg.glbPath,
        (gltf) => {
          const model = gltf.scene;
          model.traverse((c) => {
            if (c.isMesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });
          const scale = spotCfg.glbScale || 1.0;
          model.scale.setScalar(scale);
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          model.position.y -= box.min.y;

          anchor.remove(placeholder);
          anchor.add(model);
        },
        undefined,
        (err) => {
          console.warn(`[HeroSpot:${spotCfg.id}] GLB "${spotCfg.glbPath}" nicht geladen – Platzhalter aktiv.`, err);
        }
      );
    }

    return anchor;
  }

  // =========================================================================
  // 1. HISTORISCHES RATHAUS (zentral an der Marktstraße – rötliche Fassade + Treppengiebel)
  // =========================================================================
  const rathausCfg = config.heroSpots.rathaus;
  // Kleiner Pflaster-Vorplatz vor dem Rathaus (befahrbar)
  const rathausPlaza = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 14),
    matte('#FFFFFF', { map: createPlazaTexture(config.colors.plazaStone) })
  );
  rathausPlaza.rotation.x = -Math.PI / 2;
  rathausPlaza.position.set(rathausCfg.x, 0.028, rathausCfg.z + 9);
  rathausPlaza.receiveShadow = true;
  rathausPlaza.userData.noEdges = true;
  rootGroup.add(rathausPlaza);

  mountHeroSpot(
    rathausCfg,
    () => {
      const g = new THREE.Group();
      const facadeTex = createRathausFacadeTexture();
      const wallMat = new THREE.MeshStandardMaterial({
        map: facadeTex,
        roughness: config.materials.roughness,
        metalness: config.materials.metalness
      });
      const redSolidMat = matte('#B84B3E');
      const slateMat = matte('#525A63');
      const creamTrimMat = matte('#F2ECE1');

      const w = 15.5;
      const h = 9.2;
      const d = 10.5;

      // Hauptkörper
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      body.position.y = h / 2;
      g.add(body);

      // Steiles Schiefer-Satteldach
      const roofH = 6.2;
      const roof = new THREE.Mesh(createGableRoofGeometry(d + 0.8, roofH, w - 0.6), slateMat);
      roof.rotation.y = Math.PI / 2;
      roof.position.y = h;
      g.add(roof);

      // Markante Treppengiebel links und rechts
      const steps = 5;
      [-w / 2 - 0.15, w / 2 + 0.15].forEach((gx) => {
        for (let s = 0; s < steps; s++) {
          const frac = s / steps;
          const stepW = (d + 0.4) * (1 - frac * 0.82);
          const stepH = (roofH / steps) * 1.15;
          const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(0.65, stepH, stepW), redSolidMat);
          stepMesh.position.set(gx, h + stepH * 0.5 + s * (roofH / steps) * 0.92, 0);
          g.add(stepMesh);
        }
      });

      // Kleiner Dachreiter / Glockentürmchen
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 2.8, 8), creamTrimMat);
      turret.position.set(0, h + roofH + 0.8, 0);
      g.add(turret);

      const turretCap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.3, 8), slateMat);
      turretCap.position.set(0, h + roofH + 3.2, 0);
      g.add(turretCap);

      // Kleine Rathaus-Uhr an der Marktstraßen-Front
      const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.18, 16), creamTrimMat);
      clock.rotation.x = Math.PI / 2;
      clock.position.set(0, h - 1.1, d / 2 + 0.1);
      g.add(clock);

      addEdgesRecursive(g);
      return g;
    },
    { w: 16.5, d: 11.5 }
  );

  // =========================================================================
  // 2. ST. MARTIN KIRCHE (Nordost – groß, weiß, hoher Turm, rotes Dach)
  // =========================================================================
  const stMartinCfg = config.heroSpots.stMartin;
  mountHeroSpot(
    stMartinCfg,
    () => {
      const g = new THREE.Group();
      const whiteMat = matte('#F7F6F2');
      const redRoofMat = matte('#C84D37');
      const domeMat = matte('#4F665D'); // Klassische Patina-Haube
      const windowMat = matte('#5A6875');

      // Kirchenschiff
      const naveW = 14.0;
      const naveH = 11.2;
      const naveL = 24.0;
      const nave = new THREE.Mesh(new THREE.BoxGeometry(naveW, naveH, naveL), whiteMat);
      nave.position.y = naveH / 2;
      g.add(nave);

      // Hohes rotes Satteldach
      const roofH = 7.4;
      const roof = new THREE.Mesh(createGableRoofGeometry(naveW + 1.0, roofH, naveL + 0.8), redRoofMat);
      roof.position.y = naveH;
      g.add(roof);

      // Chor-Anbau
      const choir = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 9.2, 6), whiteMat);
      choir.position.set(0, 4.6, -naveL / 2 - 2.2);
      g.add(choir);
      const choirRoof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 4.8, 6), redRoofMat);
      choirRoof.position.set(0, 9.2 + 2.4, -naveL / 2 - 2.2);
      g.add(choirRoof);

      // Hoher weißer Kirchturm
      const towerBase = new THREE.Mesh(new THREE.BoxGeometry(6.2, 23.5, 6.2), whiteMat);
      towerBase.position.set(-4.5, 11.75, naveL / 2 - 2.5);
      g.add(towerBase);

      // Achteckiges Glockengeschoss + markante Haube
      const belfry = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 5.5, 8), whiteMat);
      belfry.position.set(-4.5, 23.5 + 2.75, naveL / 2 - 2.5);
      g.add(belfry);

      const capLower = new THREE.Mesh(new THREE.SphereGeometry(3.35, 8, 6), domeMat);
      capLower.scale.set(1, 0.72, 1);
      capLower.position.set(-4.5, 29.8, naveL / 2 - 2.5);
      g.add(capLower);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.7, 5.2, 8), domeMat);
      spire.position.set(-4.5, 33.8, naveL / 2 - 2.5);
      g.add(spire);

      // Stilisierte Kirchenfenster seitlich
      [-naveW / 2 - 0.06, naveW / 2 + 0.06].forEach((sideX) => {
        for (let i = -2; i <= 2; i++) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.4, 1.4), windowMat);
          win.position.set(sideX, 5.8, i * 4.2);
          win.userData.noEdges = true;
          g.add(win);
        }
      });

      addEdgesRecursive(g);
      return g;
    },
    { w: 18, d: 26 }
  );

  // =========================================================================
  // 3. DREIFALTIGKEITSKIRCHE (Südost am Ring – weiß mit spitzem Turm)
  // =========================================================================
  const dreifCfg = config.heroSpots.dreifaltigkeitskirche;
  mountHeroSpot(
    dreifCfg,
    () => {
      const g = new THREE.Group();
      const whiteMat = matte('#F7F6F2');
      const redRoofMat = matte('#C84D37');
      const spireMat = matte('#5A636E');
      const windowMat = matte('#5A6875');

      const naveW = 11.5;
      const naveH = 9.5;
      const naveL = 19.5;
      const nave = new THREE.Mesh(new THREE.BoxGeometry(naveW, naveH, naveL), whiteMat);
      nave.position.y = naveH / 2;
      g.add(nave);

      const roofH = 6.2;
      const roof = new THREE.Mesh(createGableRoofGeometry(naveW + 0.9, roofH, naveL + 0.6), redRoofMat);
      roof.position.y = naveH;
      g.add(roof);

      // Schlanker weißer Turm mit markanter, spitzer Schiefer-Haube
      const tower = new THREE.Mesh(new THREE.BoxGeometry(5.0, 19.5, 5.0), whiteMat);
      tower.position.set(0, 9.75, naveL / 2 + 1.8);
      g.add(tower);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 13.5, 8), spireMat);
      spire.position.set(0, 19.5 + 6.75, naveL / 2 + 1.8);
      g.add(spire);

      // Seitliche Kirchenfenster
      [-naveW / 2 - 0.06, naveW / 2 + 0.06].forEach((sideX) => {
        for (let i = -1.5; i <= 1.5; i += 1) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.8, 1.2), windowMat);
          win.position.set(sideX, 5.0, i * 4.2);
          win.userData.noEdges = true;
          g.add(win);
        }
      });

      addEdgesRecursive(g);
      return g;
    },
    { w: 14, d: 24 }
  );

  // =========================================================================
  // 4. STEINKUH-PLATZ (freier Platz + Low-Poly-Kuh-Platzhalter auf Sockel)
  // =========================================================================
  const kuhCfg = config.heroSpots.steinkuhPlatz;
  // Freier gepflasterter Platz zum Anfahren / Driften / späteres Minigame
  const kuhPlaza = new THREE.Mesh(
    new THREE.CircleGeometry(kuhCfg.plazaRadius, 32),
    matte('#FFFFFF', { map: createPlazaTexture(config.colors.plazaStone) })
  );
  kuhPlaza.rotation.x = -Math.PI / 2;
  kuhPlaza.position.set(kuhCfg.x, 0.032, kuhCfg.z);
  kuhPlaza.receiveShadow = true;
  kuhPlaza.userData.noEdges = true;
  rootGroup.add(kuhPlaza);

  const kuhBorder = new THREE.Mesh(
    new THREE.RingGeometry(kuhCfg.plazaRadius - 0.6, kuhCfg.plazaRadius + 0.2, 32),
    matte(config.colors.roadCurb)
  );
  kuhBorder.rotation.x = -Math.PI / 2;
  kuhBorder.position.set(kuhCfg.x, 0.038, kuhCfg.z);
  kuhBorder.receiveShadow = true;
  kuhBorder.userData.noEdges = true;
  rootGroup.add(kuhBorder);

  mountHeroSpot(
    kuhCfg,
    () => {
      const g = new THREE.Group();
      const plinthMat = matte('#8E8A82');
      const stoneMat = matte('#ACA89F');
      const hornMat = matte('#D9D3C7');

      // Zweistufiger Sockel
      const base1 = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.55, 3.6), plinthMat);
      base1.position.y = 0.275;
      g.add(base1);

      const base2 = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.65, 2.6), plinthMat);
      base2.position.y = 0.55 + 0.325;
      g.add(base2);

      // Low-Poly Steinkuh
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.35, 1.25), stoneMat);
      body.position.set(0, 2.45, 0);
      g.add(body);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.85), stoneMat);
      head.position.set(1.65, 2.85, 0);
      g.add(head);

      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.52, 0.72), hornMat);
      snout.position.set(2.2, 2.68, 0);
      g.add(snout);

      // Hörner
      [-0.36, 0.36].forEach((hz) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 6), hornMat);
        horn.position.set(1.55, 3.45, hz);
        horn.rotation.z = -0.35;
        horn.rotation.x = hz > 0 ? 0.35 : -0.35;
        g.add(horn);
      });

      // 4 Beine
      [[-0.9, -0.4], [-0.9, 0.4], [0.9, -0.4], [0.9, 0.4]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.0, 0.36), stoneMat);
        leg.position.set(lx, 1.65, lz);
        g.add(leg);
      });

      addEdgesRecursive(g);
      return g;
    },
    { w: 5.2, d: 3.8 }
  );

  // =========================================================================
  // 5. AUTOKINO-AREAL (am Stadtrand – Leinwand vorbereitet für THREE.VideoTexture)
  // =========================================================================
  const kinoCfg = config.heroSpots.autokino;

  // Befahrbare Autokino-Platzfläche
  const kinoPad = new THREE.Mesh(
    new THREE.PlaneGeometry(kinoCfg.plazaWidth, kinoCfg.plazaDepth),
    matte(config.colors.roadAsphalt)
  );
  kinoPad.rotation.x = -Math.PI / 2;
  kinoPad.position.set(kinoCfg.x, 0.036, kinoCfg.z);
  kinoPad.receiveShadow = true;
  kinoPad.userData.noEdges = true;
  rootGroup.add(kinoPad);

  // Dezente Stellplatz-Linien auf dem Autokino-Platz
  const stripeMat = matte(config.colors.roadLine);
  for (let row = -1; row <= 1; row++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.25, kinoCfg.plazaDepth - 8), stripeMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(kinoCfg.x - 4 + row * 11, 0.044, kinoCfg.z);
    line.userData.noEdges = true;
    rootGroup.add(line);
  }

  // Kino-Leinwand-Referenz für spätere THREE.VideoTexture
  let autokinoScreenMesh = null;
  const standbyTex = createAutokinoStandbyTexture();

  const screenAnchorCfg = {
    ...kinoCfg,
    x: kinoCfg.screenX,
    z: kinoCfg.screenZ
  };

  mountHeroSpot(
    screenAnchorCfg,
    () => {
      const g = new THREE.Group();
      const frameMat = matte('#3E444D');
      const accentMat = matte('#D97736');
      const pillarMat = matte('#6E757C');

      const screenW = 20;
      const screenH = 10.5;
      const bottomY = 3.2;

      // 2 Stützpfeiler + Querträger
      [-screenW * 0.36, screenW * 0.36].forEach((px) => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, bottomY + screenH, 1.3), pillarMat);
        pillar.position.set(px, (bottomY + screenH) / 2, -0.6);
        g.add(pillar);

        // Hintere Diagonal-Stütze
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.5, 0.65), pillarMat);
        brace.position.set(px, 3.8, -2.6);
        brace.rotation.x = 0.48;
        g.add(brace);
      });

      // Rahmen der Leinwand
      const frame = new THREE.Mesh(new THREE.BoxGeometry(screenW + 1.4, screenH + 1.4, 0.9), frameMat);
      frame.position.set(0, bottomY + screenH / 2, 0);
      g.add(frame);

      // Retro-Farbstreifen oben
      const crown = new THREE.Mesh(new THREE.BoxGeometry(screenW + 1.8, 0.9, 1.05), accentMat);
      crown.position.set(0, bottomY + screenH + 0.9, 0);
      g.add(crown);

      // Leinwand-Fläche (technisch vorbereitet für THREE.VideoTexture)
      const screenMat = new THREE.MeshBasicMaterial({
        map: standbyTex,
        toneMapped: false
      });
      autokinoScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), screenMat);
      autokinoScreenMesh.name = 'Autokino_VideoScreen';
      autokinoScreenMesh.position.set(0, bottomY + screenH / 2, 0.5);
      autokinoScreenMesh.userData.noEdges = true;
      g.add(autokinoScreenMesh);

      addEdgesRecursive(g);
      return g;
    },
    { w: 4.5, d: 22 }
  );

  // Kleines Projektor-Häuschen am gegenüberliegenden Rand des Autokinos (dekorativ)
  const booth = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 5.2), matte('#EAE4D3'));
  booth.position.set(kinoCfg.x + kinoCfg.plazaWidth / 2 - 2.6, 1.6, kinoCfg.z - 12);
  booth.castShadow = true;
  booth.receiveShadow = true;
  addArchitecturalEdges(booth, edgeMaterial, config.colors.edgeThresholdDeg);
  rootGroup.add(booth);
  addBoxCollider(booth.position.x, booth.position.z, 4.4, 5.4);

  /**
   * Direkter Hook, um später ein HTMLVideoElement oder eine THREE.VideoTexture
   * auf der Autokino-Leinwand abzuspielen.
   */
  function setAutokinoVideoTexture(videoTextureOrElement) {
    if (!autokinoScreenMesh) return false;
    const tex = videoTextureOrElement && videoTextureOrElement.isTexture
      ? videoTextureOrElement
      : new THREE.VideoTexture(videoTextureOrElement);
    tex.colorSpace = THREE.SRGBColorSpace;
    autokinoScreenMesh.material.map = tex;
    autokinoScreenMesh.material.needsUpdate = true;
    return true;
  }

  return {
    group: rootGroup,
    autokino: {
      getScreenMesh: () => autokinoScreenMesh,
      setVideoTexture: setAutokinoVideoTexture
    }
  };
}
