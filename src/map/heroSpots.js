import * as THREE from 'three';
import {
  createPlazaTexture,
  createRathausFacadeTexture,
  createBockgebaeudeTexture,
  createKornhausFacadeTexture,
  createGotischesFachwerkTexture,
  createFacadeWindowTexture,
  createAutokinoStandbyTexture
} from './textures.js';
import { COLLIDER_WALL_INSET, buildTightRotatedColliders } from './colliderUtils.js?v=172';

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
 * Erzeugt ein barockes Walmdach (abgeschrägt an allen 4 Seiten) für das Historische Rathaus.
 */
function createHippedRoofGeometry(width, height, depth, ridgeLength) {
  const hw = width / 2;
  const hd = depth / 2;
  const hr = Math.min(hw - 0.5, ridgeLength / 2);

  // 4 Basisecken + 2 Firstpunkte
  const positions = new Float32Array([
    // Süd-Fläche (+Z)
    -hw, 0, hd,   hw, 0, hd,   hr, height, 0,
    -hw, 0, hd,   hr, height, 0,  -hr, height, 0,
    // Nord-Fläche (-Z)
     hw, 0, -hd, -hw, 0, -hd, -hr, height, 0,
     hw, 0, -hd, -hr, height, 0,   hr, height, 0,
    // West-Walm (-X)
    -hw, 0, -hd, -hw, 0, hd,  -hr, height, 0,
    // Ost-Walm (+X)
     hw, 0, hd,   hw, 0, -hd,  hr, height, 0
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Kennzeichnet ein Gebäude und alle seine Kind-Meshes mit einer eindeutigen,
 * im Editor inspizierbaren Gebäude-ID.
 */
export function tagBuildingMetadata(group, { id, name, kind, x, z, rotationY = 0 }) {
  const meta = { buildingId: id, buildingName: name, buildingKind: kind, x, z, rotationY };
  group.name = id;
  Object.assign(group.userData, meta);
  group.traverse((child) => {
    Object.assign(child.userData, meta);
  });
  return meta;
}

/**
 * Erstellt alle 8 architektonisch erkennbaren Leutkircher Hero-Spots
 * sowie den erhaltenen Steinkuh-Platz und das Autokino-Areal.
 * Jeder Spot besitzt eine eindeutige `buildingId` und einen 1:1-`.glb`-Austausch-Hook.
 */
export function buildHeroSpots({
  config,
  edgeMaterial,
  gltfLoader,
  addBoxCollider,
  getTerrainHeight,
  registerBuilding
}) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'LeutkirchHeroSpots';

  const sampleH = typeof getTerrainHeight === 'function' ? getTerrainHeight : () => 0;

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
   * - setzt das Gebäude exakt auf die lokale Geländehöhe (z. B. Gänsbühl-Anstieg)
   * - stempelt die eindeutige Gebäude-ID für den Editor auf
   * - registriert den Welt-AABB-Collider
   * - tauscht 1:1 gegen ein eigenes .glb aus, sobald `spotCfg.glbPath` gesetzt ist
   */
  function mountHeroSpot(spotCfg, buildPlaceholderFn, colliderSize) {
    if (!spotCfg || spotCfg.disabled) return null;

    const baseY = sampleH(spotCfg.x, spotCfg.z);
    const anchor = new THREE.Group();
    anchor.position.set(spotCfg.x, baseY, spotCfg.z);
    anchor.rotation.y = spotCfg.rotationY || 0;
    if (typeof spotCfg.scale === 'number' && spotCfg.scale !== 1) {
      anchor.scale.setScalar(spotCfg.scale);
    }

    const placeholder = buildPlaceholderFn(baseY);
    placeholder.name = `Placeholder_${spotCfg.id}`;
    anchor.add(placeholder);
    rootGroup.add(anchor);

    const meta = tagBuildingMetadata(anchor, {
      id: spotCfg.id,
      name: spotCfg.label,
      kind: 'hero',
      x: spotCfg.x,
      z: spotCfg.z,
      rotationY: spotCfg.rotationY || 0
    });

    if (typeof registerBuilding === 'function') {
      registerBuilding({ ...meta, object: anchor });
    }

    if (colliderSize) {
      const sc = typeof spotCfg.scale === 'number' ? spotCfg.scale : 1.0;
      anchor.updateMatrixWorld(true);
      const hBox = new THREE.Box3().setFromObject(anchor);
      const subs = buildTightRotatedColliders({
        centerX: spotCfg.x,
        centerZ: spotCfg.z,
        width: colliderSize.w * sc,
        depth: colliderSize.d * sc,
        rotY: spotCfg.rotationY || 0,
        inset: COLLIDER_WALL_INSET
      });
      subs.forEach((sub) => {
        addBoxCollider(sub.cx, sub.cz, sub.w, sub.d, spotCfg.id, hBox.max.y);
      });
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
          tagBuildingMetadata(anchor, meta);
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
  // 1. GÄNSBÜHL – Zentraler, leicht ansteigender Pflasterplatz + Gänsebrunnen
  // =========================================================================
  const gaensCfg = config.heroSpots.gaensbuehl;
  const slopeCfg = config.gaensbuehlSlope;

  if (gaensCfg && !gaensCfg.disabled) {
    // Leicht ansteigendes 3D-Pflaster-Mesh exakt passend zu getTerrainHeight(x, z)
    const plazaW = (slopeCfg && slopeCfg.plazaSize) || 48;
    const plazaL = (slopeCfg && slopeCfg.plazaSize) || 48;
    const pxCenter = config.useGeodataMode ? gaensCfg.x : slopeCfg.centerX;
    const pzCenter = config.useGeodataMode ? gaensCfg.z : slopeCfg.centerZ;
    const plazaGeo = new THREE.PlaneGeometry(plazaW, plazaL, 16, 16);
    plazaGeo.rotateX(-Math.PI / 2);
    const pPos = plazaGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const wx = pxCenter + pPos.getX(i);
      const wz = pzCenter + pPos.getZ(i);
      pPos.setY(i, sampleH(wx, wz) + 0.045);
    }
    plazaGeo.computeVertexNormals();

    const gaensPlazaMesh = new THREE.Mesh(
      plazaGeo,
      matte('#FFFFFF', { map: createPlazaTexture(config.colors.gaensbuehlStone, 7) })
    );
    gaensPlazaMesh.position.set(pxCenter, 0, pzCenter);
    gaensPlazaMesh.receiveShadow = true;
    gaensPlazaMesh.userData.noEdges = true;
    rootGroup.add(gaensPlazaMesh);
  }

  // Gänsebrunnen / Gänse-Statue auf dem Gänsbühl (wie auf Foto 1!)
  mountHeroSpot(
    gaensCfg && !gaensCfg.disabled
      ? { ...gaensCfg, x: config.useGeodataMode ? gaensCfg.x : -54, z: config.useGeodataMode ? gaensCfg.z : -38 }
      : null,
    () => {
      const g = new THREE.Group();
      const stoneMat = matte('#B7B1A4');
      const bronzeMat = matte('#5A635D', { roughness: 0.65, metalness: 0.25 });
      const waterMat = matte('#6BAED6', { roughness: 0.4 });

      // Kleiner abgeschrägter Sockel (reicht leicht ins Gefälle)
      const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 2.6), stoneMat);
      base.position.y = 0.2;
      g.add(base);

      // Brunnenwasser-Streifen
      const water = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 2.0), waterMat);
      water.position.y = 0.64;
      water.userData.noEdges = true;
      g.add(water);

      // 4 stilisierte Low-Poly-Gänse (Wahrzeichen am Gänsbühl!)
      [-1.3, -0.5, 0.3, 1.1].forEach((gx, idx) => {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.68), bronzeMat);
        body.position.set(gx, 0.95, (idx % 2 === 0 ? 0.1 : -0.1));
        g.add(body);
        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), bronzeMat);
        neck.position.set(gx, 1.24, 0.22);
        g.add(neck);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.26), bronzeMat);
        head.position.set(gx, 1.44, 0.3);
        g.add(head);
      });

      // Kleiner Gänsehirte seitlich
      const shepherd = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.45, 7), bronzeMat);
      shepherd.position.set(1.75, 1.38, -0.1);
      g.add(shepherd);
      const sHead = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), bronzeMat);
      sHead.position.set(1.75, 2.25, -0.1);
      g.add(sHead);

      addEdgesRecursive(g);
      return g;
    },
    { w: 4.5, d: 2.8 }
  );

  // =========================================================================
  // 2. HISTORISCHES RATHAUS (Barocker Profanbau, rötlich-terrakotta, Wappen, Walmdach)
  // =========================================================================
  const rathausCfg = config.heroSpots.rathaus;
  mountHeroSpot(
    rathausCfg,
    () => {
      const g = new THREE.Group();
      const facadeMat = new THREE.MeshStandardMaterial({
        map: createRathausFacadeTexture(),
        roughness: config.materials.roughness,
        metalness: config.materials.metalness
      });
      const sideRedMat = matte('#B54B43');
      const creamMat = matte('#EFE9DD');
      const darkRoofMat = matte('#454C55');
      const goldMat = matte('#D4A94E', { roughness: 0.65 });

      const w = 17.5;
      const h = 10.6;
      const d = 11.2;

      // Fundamentsockel (reicht nach unten, damit nichts am Gänsbühl-Hang schwebt)
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 2.0, d + 0.4), matte('#D9D3C7'));
      skirt.position.y = -0.9;
      skirt.userData.noEdges = true;
      g.add(skirt);

      // Barocker Hauptkörper mit Arkaden, 2 symmetrischen Fensterreihen & Wappen-Textur
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        [facadeMat, facadeMat, sideRedMat, sideRedMat, facadeMat, facadeMat]
      );
      body.position.y = h / 2;
      g.add(body);

      // Umlaufendes barockes Traufgesims
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.55, d + 0.7), creamMat);
      cornice.position.y = h + 0.15;
      g.add(cornice);

      // 3D-Wappen-Plakette mittig an der Front
      const crest = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 0.25), goldMat);
      crest.position.set(0, h * 0.64, d / 2 + 0.12);
      g.add(crest);

      // Dunkles barockes Walmdach (wie Foto 2!)
      const roofH = 5.6;
      const roof = new THREE.Mesh(createHippedRoofGeometry(w + 1.0, roofH, d + 1.0, w * 0.52), darkRoofMat);
      roof.position.y = h + 0.4;
      g.add(roof);

      // Symmetrische Dachgauben an der Front
      [-4.4, 0, 4.4].forEach((dx) => {
        const dormer = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 1.8), creamMat);
        dormer.position.set(dx, h + 1.9, d / 2 - 1.3);
        g.add(dormer);
        const dRoof = new THREE.Mesh(createGableRoofGeometry(2.1, 1.0, 2.1), darkRoofMat);
        dRoof.position.set(dx, h + 2.65, d / 2 - 1.3);
        g.add(dRoof);
      });

      // Zierlicher Dachfirst-Knauf / Glockentürmchen
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.1, 6), darkRoofMat);
      finial.position.set(0, h + roofH + 1.3, 0);
      g.add(finial);

      addEdgesRecursive(g);
      return g;
    },
    { w: 18.2, d: 12.2 }
  );

  // =========================================================================
  // 3. BOCKGEBÄUDE (Spätgotisches Haus am Gänsbühl, heller Putz, steiles rotes Satteldach)
  // =========================================================================
  const bockGebCfg = config.heroSpots.bockgebaeude;
  mountHeroSpot(
    bockGebCfg,
    () => {
      const g = new THREE.Group();
      const wallTexMat = new THREE.MeshStandardMaterial({
        map: createBockgebaeudeTexture(),
        roughness: config.materials.roughness,
        metalness: config.materials.metalness
      });
      const wallSolid = matte('#F1EEE7');
      const redRoofMat = matte('#C3553B');

      const w = 13.8;
      const h = 9.4;
      const d = 10.6;

      const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 2.0, d + 0.3), matte('#D5CFC3'));
      skirt.position.y = -0.95;
      skirt.userData.noEdges = true;
      g.add(skirt);

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        [wallTexMat, wallTexMat, wallSolid, wallSolid, wallTexMat, wallTexMat]
      );
      body.position.y = h / 2;
      g.add(body);

      // Steiles rotes spätgotisches Satteldach
      const roofH = 7.4;
      const roof = new THREE.Mesh(createGableRoofGeometry(d + 0.9, roofH, w + 0.8), redRoofMat);
      roof.rotation.y = Math.PI / 2;
      roof.position.y = h - 0.04;
      g.add(roof);

      // Helle Giebeldreiecke links & rechts (mit kleinen Dachboden-Fenstern)
      const gableGeo = createGableRoofGeometry(d - 0.1, roofH - 0.15, 0.35);
      [-w / 2 - 0.05, w / 2 + 0.05].forEach((gx) => {
        const gable = new THREE.Mesh(gableGeo, wallSolid);
        gable.rotation.y = Math.PI / 2;
        gable.position.set(gx, h - 0.04, 0);
        g.add(gable);
      });

      // Historisches Wirtshaus-/Museums-Auslegerschild an der Ecke
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.12), matte('#3E3A37'));
      arm.position.set(w / 2 + 0.65, 5.2, d / 2 - 0.3);
      g.add(arm);
      const sign = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 8), matte('#D9A64A'));
      sign.rotation.x = Math.PI / 2;
      sign.position.set(w / 2 + 1.05, 4.7, d / 2 - 0.3);
      g.add(sign);

      addEdgesRecursive(g);
      return g;
    },
    { w: 14.5, d: 12.2 }
  );

  // =========================================================================
  // 4. BOCKTURM (~30 m hoher schlanker weißer Wehrturm, abgesetztes Obergeschoss, spitzes rotes Dach)
  // =========================================================================
  const bockTurmCfg = config.heroSpots.bockturm;
  mountHeroSpot(
    bockTurmCfg,
    () => {
      const g = new THREE.Group();
      const whiteMat = matte('#F5F4F0');
      const stonePlinthMat = matte('#B8B2A6');
      const redRoofMat = matte('#C84D37');
      const darkWinMat = matte('#3E4852');
      const clockGoldMat = matte('#E8C468');

      // Sockelbereich (ehemaliges Gefängnis)
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 5.2, 5.2), stonePlinthMat);
      plinth.position.y = 1.6;
      g.add(plinth);

      // Schlanker weißer mittelalterlicher Turmschaft (bis ~19.5 m)
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.6, 16.0, 4.6), whiteMat);
      shaft.position.y = 4.0 + 8.0;
      g.add(shaft);

      // Kleine Schießscharten / schmale Turmfenster
      [9.0, 14.2].forEach((wy) => {
        const slitFront = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.35, 0.14), darkWinMat);
        slitFront.position.set(0, wy, 2.32);
        slitFront.userData.noEdges = true;
        g.add(slitFront);
        const slitRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.42), darkWinMat);
        slitRight.position.set(2.32, wy, 0);
        slitRight.userData.noEdges = true;
        g.add(slitRight);
      });

      // Abgesetztes, leicht auskragendes oberes Turmgeschoss (Bläser-Wachstube, ~19.5–23.8 m)
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.65, 5.35), stonePlinthMat);
      corbel.position.y = 19.8;
      g.add(corbel);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(5.15, 3.9, 5.15), whiteMat);
      upper.position.y = 22.0;
      g.add(upper);

      // Markante goldene Turmuhr & Wachfenster an allen 4 Seiten
      const sides = [
        { x: 0, z: 2.6, ry: 0 },
        { x: 0, z: -2.6, ry: Math.PI },
        { x: 2.6, z: 0, ry: Math.PI / 2 },
        { x: -2.6, z: 0, ry: -Math.PI / 2 }
      ];
      sides.forEach((s) => {
        const clock = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.12), clockGoldMat);
        clock.position.set(s.x, 22.4, s.z);
        clock.rotation.y = s.ry;
        clock.userData.noEdges = true;
        g.add(clock);

        const watchWin = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.0, 0.12), darkWinMat);
        watchWin.position.set(s.x * 0.99, 20.9, s.z * 0.99);
        watchWin.rotation.y = s.ry;
        watchWin.userData.noEdges = true;
        g.add(watchWin);
      });

      // Steiles spitzes rotes Dachaufsatz (~24–31 m -> gesamt ca. 30–31 m hoch!)
      const spire = new THREE.Mesh(new THREE.ConeGeometry(3.85, 7.2, 4), redRoofMat);
      spire.rotation.y = Math.PI / 4;
      spire.position.y = 23.95 + 3.6;
      g.add(spire);

      // Kleine Wetterfahne / Spitze
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 5), darkWinMat);
      tip.position.y = 31.6;
      tip.userData.noEdges = true;
      g.add(tip);

      addEdgesRecursive(g);
      return g;
    },
    { w: 6.0, d: 6.0 }
  );

  // =========================================================================
  // 5. KATH. PFARRKIRCHE ST. MARTIN (verfeinert nach Foto 5 & map.svg!)
  //    Weißes Langhaus, rotes Satteldach, klassizistischer Säulen-Portikus,
  //    Rosette, gotische Spitzbogenfenster + Strebepfeiler, Sakristei &
  //    hoher Turm mit echtem LatheGeometry-Zwiebelturm (barocke Zwiebelhaube)
  // =========================================================================
  const stMartinCfg = config.heroSpots.stMartin;
  mountHeroSpot(
    stMartinCfg,
    () => {
      const g = new THREE.Group();
      const whiteMat = matte('#F7F6F2');
      const warmStoneMat = matte('#DED8CC');
      const redRoofMat = matte('#C95137');
      const onionDomeMat = matte('#45655A'); // Barocke Kupfer-Patina-Zwiebelhaube
      const windowMat = matte('#495663');
      const darkWoodMat = matte('#4E3728');
      const goldMat = matte('#DFB858', { roughness: 0.55 });

      // Langes Kirchenschiff
      const naveW = 14.4;
      const naveH = 11.6;
      const naveL = 27.5;
      const nave = new THREE.Mesh(new THREE.BoxGeometry(naveW, naveH, naveL), whiteMat);
      nave.position.y = naveH / 2;
      g.add(nave);

      // Steinsockel rundum
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(naveW + 0.5, 1.3, naveL + 0.5), warmStoneMat);
      plinth.position.y = 0.65;
      g.add(plinth);

      // Langes rotes Satteldach + Dachreiter-First
      const roofH = 8.0;
      const roof = new THREE.Mesh(createGableRoofGeometry(naveW + 1.1, roofH, naveL + 0.9), redRoofMat);
      roof.position.y = naveH - 0.05;
      g.add(roof);

      // Markante weiße West-Giebelfront (Blickrichtung Altstadt) mit Portikus, Rosette & Giebelkreuz
      const frontGable = new THREE.Mesh(createGableRoofGeometry(naveW, roofH - 0.05, 0.5), whiteMat);
      frontGable.position.set(0, naveH - 0.05, naveL / 2 + 0.16);
      g.add(frontGable);

      // Giebel-Gesims
      const gableCornice = new THREE.Mesh(new THREE.BoxGeometry(naveW + 0.9, 0.45, 0.7), warmStoneMat);
      gableCornice.position.set(0, naveH, naveL / 2 + 0.25);
      g.add(gableCornice);

      // Klassischer weißer Eingangs-Portikus (4 Säulen + Dreiecksgiebel + Holzportal)
      const porticoBase = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.55, 2.6), warmStoneMat);
      porticoBase.position.set(0, 0.28, naveL / 2 + 1.25);
      g.add(porticoBase);

      [-2.2, -0.9, 0.9, 2.2].forEach((cx) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.6, 8), whiteMat);
        col.position.set(cx, 2.35, naveL / 2 + 2.15);
        g.add(col);
      });

      const porticoArchitrave = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.48, 2.4), whiteMat);
      porticoArchitrave.position.set(0, 4.35, naveL / 2 + 1.25);
      g.add(porticoArchitrave);

      const porticoPediment = new THREE.Mesh(createGableRoofGeometry(6.0, 1.55, 2.5), redRoofMat);
      porticoPediment.position.set(0, 4.55, naveL / 2 + 1.25);
      g.add(porticoPediment);

      const mainDoor = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.3, 0.25), darkWoodMat);
      mainDoor.position.set(0, 2.0, naveL / 2 + 0.15);
      mainDoor.userData.noEdges = true;
      g.add(mainDoor);

      // Runde Fenster-Rosette (Oculus) mittig über dem Portal + 2 hohe Giebelfenster
      const roseOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.22, 16), warmStoneMat);
      roseOuter.rotation.x = Math.PI / 2;
      roseOuter.position.set(0, 8.6, naveL / 2 + 0.18);
      g.add(roseOuter);
      const roseInner = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.26, 16), windowMat);
      roseInner.rotation.x = Math.PI / 2;
      roseInner.position.set(0, 8.6, naveL / 2 + 0.2);
      roseInner.userData.noEdges = true;
      g.add(roseInner);

      [-4.2, 4.2].forEach((fx) => {
        const fw = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.2, 0.18), windowMat);
        fw.position.set(fx, 7.2, naveL / 2 + 0.12);
        fw.userData.noEdges = true;
        g.add(fw);
      });

      // Kleines Kreuz auf der Giebelspitze
      const gableCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 0.18), goldMat);
      gableCrossV.position.set(0, naveH + roofH + 0.8, naveL / 2 + 0.2);
      gableCrossV.userData.noEdges = true;
      g.add(gableCrossV);
      const gableCrossH = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 0.18), goldMat);
      gableCrossH.position.set(0, naveH + roofH + 1.25, naveL / 2 + 0.2);
      gableCrossH.userData.noEdges = true;
      g.add(gableCrossH);

      // Kleiner seitlicher Sakristei-/Kapellen-Anbau (wie auf map.svg!)
      const sacristy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.2, 8.5), whiteMat);
      sacristy.position.set(naveW / 2 + 2.0, 2.6, -4.5);
      g.add(sacristy);
      const sacRoof = new THREE.Mesh(createGableRoofGeometry(4.6, 2.2, 8.8), redRoofMat);
      sacRoof.position.set(naveW / 2 + 2.0, 5.15, -4.5);
      g.add(sacRoof);

      // Polygonaler gotischer Chor-Anbau
      const choir = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 9.8, 6), whiteMat);
      choir.position.set(0, 4.9, -naveL / 2 - 2.6);
      g.add(choir);
      const choirRoof = new THREE.Mesh(new THREE.ConeGeometry(6.1, 5.4, 6), redRoofMat);
      choirRoof.position.set(0, 9.8 + 2.7, -naveL / 2 - 2.6);
      g.add(choirRoof);

      // 5 hohe gotische Spitzbogenfenster + abgestufte Strebepfeiler an beiden Längsseiten
      [-1, 1].forEach((side) => {
        const sx = side * (naveW / 2);
        for (let i = -2; i <= 2; i++) {
          const lz = i * 4.7;
          // Spitzbogen-Fenster mit hellem Steinrahmen
          const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 5.2, 1.75), warmStoneMat);
          frame.position.set(sx + side * 0.04, 6.2, lz);
          frame.userData.noEdges = true;
          g.add(frame);

          const win = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.8, 1.35), windowMat);
          win.position.set(sx + side * 0.07, 6.1, lz);
          win.userData.noEdges = true;
          g.add(win);

          const arch = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.3, 4), windowMat);
          arch.rotation.y = Math.PI / 4;
          arch.position.set(sx + side * 0.07, 9.05, lz);
          arch.userData.noEdges = true;
          g.add(arch);

          if (i < 2) {
            const buttressLower = new THREE.Mesh(new THREE.BoxGeometry(1.15, 5.8, 0.9), warmStoneMat);
            buttressLower.position.set(sx + side * 0.45, 2.9, lz + 2.35);
            g.add(buttressLower);
            const buttressUpper = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.0, 0.78), whiteMat);
            buttressUpper.position.set(sx + side * 0.25, 7.6, lz + 2.35);
            g.add(buttressUpper);
          }
        }
      });

      // Hoher weißer Kirchturm an der Nordwestflanke (exakt wie Foto 5!)
      const tx = -5.6;
      const tz = -naveL / 2 + 5.2;

      const towerBase = new THREE.Mesh(new THREE.BoxGeometry(6.2, 23.8, 6.2), whiteMat);
      towerBase.position.set(tx, 11.9, tz);
      g.add(towerBase);

      // Horizontale steinerne Turm-Gesimse (charakteristisch für St. Martin)
      [11.5, 18.2, 23.8].forEach((gy) => {
        const band = new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.48, 6.7), warmStoneMat);
        band.position.set(tx, gy, tz);
        g.add(band);
      });

      // Turmuhren an allen 4 Seiten des oberen Turmschafts
      const clockFaces = [
        { dx: 0, dz: 3.16, ry: 0 },
        { dx: 0, dz: -3.16, ry: Math.PI },
        { dx: 3.16, dz: 0, ry: Math.PI / 2 },
        { dx: -3.16, dz: 0, ry: -Math.PI / 2 }
      ];
      clockFaces.forEach((cf) => {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.14, 16), matte('#29313A'));
        dial.rotation.x = Math.PI / 2;
        if (cf.ry === Math.PI / 2 || cf.ry === -Math.PI / 2) {
          dial.rotation.set(0, 0, Math.PI / 2);
        }
        dial.position.set(tx + cf.dx, 21.0, tz + cf.dz);
        dial.userData.noEdges = true;
        g.add(dial);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.1, 6, 16), goldMat);
        rim.rotation.y = cf.ry;
        rim.position.set(tx + cf.dx * 1.01, 21.0, tz + cf.dz * 1.01);
        rim.userData.noEdges = true;
        g.add(rim);
      });

      // Achteckiges Glockengeschoss mit dunklen Schallarkaden
      const belfry = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.45, 6.0, 8), whiteMat);
      belfry.position.set(tx, 23.8 + 3.0, tz);
      g.add(belfry);

      const belfryTopBand = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.4, 0.55, 8), warmStoneMat);
      belfryTopBand.position.set(tx, 29.9, tz);
      g.add(belfryTopBand);

      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const archWin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.5, 0.2), windowMat);
        archWin.position.set(tx + Math.sin(a) * 3.18, 26.8, tz + Math.cos(a) * 3.18);
        archWin.rotation.y = a;
        archWin.userData.noEdges = true;
        g.add(archWin);
      }

      // Echte geschwungene BAROCKE ZWIEBELHAUBE via LatheGeometry (Foto 5!)
      const onionProfile = [
        new THREE.Vector2(3.35, 0.0),
        new THREE.Vector2(3.85, 0.9),
        new THREE.Vector2(3.75, 1.9),
        new THREE.Vector2(2.85, 3.1),
        new THREE.Vector2(1.45, 4.1),
        new THREE.Vector2(0.95, 4.8),
        new THREE.Vector2(1.35, 5.4),
        new THREE.Vector2(1.25, 6.1),
        new THREE.Vector2(0.55, 7.1),
        new THREE.Vector2(0.18, 8.2),
        new THREE.Vector2(0.02, 9.2)
      ];
      const onionGeo = new THREE.LatheGeometry(onionProfile, 12);
      const onionMesh = new THREE.Mesh(onionGeo, onionDomeMat);
      onionMesh.position.set(tx, 30.05, tz);
      g.add(onionMesh);

      // Goldene Turmkugel + Kreuzspitze ganz oben
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), goldMat);
      orb.position.set(tx, 39.3, tz);
      orb.userData.noEdges = true;
      g.add(orb);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 0.14), goldMat);
      crossV.position.set(tx, 40.3, tz);
      crossV.userData.noEdges = true;
      g.add(crossV);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.14), goldMat);
      crossH.position.set(tx, 40.55, tz);
      crossH.userData.noEdges = true;
      g.add(crossH);

      addEdgesRecursive(g);
      return g;
    },
    { w: 20, d: 30 }
  );

  // =========================================================================
  // 6. EVANG. DREIFALTIGKEITSKIRCHE (Südost am Ring – weiß, rotes Dach, sehr schlanker spitzer grauer Turm)
  // =========================================================================
  const dreifCfg = config.heroSpots.dreifaltigkeitskirche;
  mountHeroSpot(
    dreifCfg,
    () => {
      const g = new THREE.Group();
      const whiteMat = matte('#F7F6F2');
      const redRoofMat = matte('#C84D37');
      const spireGreyMat = matte('#4A535E');
      const windowMat = matte('#54626F');

      const naveW = 11.4;
      const naveH = 9.4;
      const naveL = 20.0;
      const nave = new THREE.Mesh(new THREE.BoxGeometry(naveW, naveH, naveL), whiteMat);
      nave.position.y = naveH / 2;
      g.add(nave);

      const roofH = 6.2;
      const roof = new THREE.Mesh(createGableRoofGeometry(naveW + 0.9, roofH, naveL + 0.6), redRoofMat);
      roof.position.y = naveH - 0.04;
      g.add(roof);

      // Neugotische Spitzbogen-Fenster an den Seiten
      [-1, 1].forEach((side) => {
        for (let i = -2; i <= 2; i++) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.2, 1.1), windowMat);
          win.position.set(side * (naveW / 2 + 0.04), 5.2, i * 3.5);
          win.userData.noEdges = true;
          g.add(win);
        }
      });

      // Sehr schlanker weißer Turm + extra spitzer dunkler/grauer Kirchturmhelm (wie Foto 6!)
      const tower = new THREE.Mesh(new THREE.BoxGeometry(4.4, 20.5, 4.4), whiteMat);
      tower.position.set(0, 10.25, naveL / 2 + 1.8);
      g.add(tower);

      const belfryOct = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 4.2, 8), whiteMat);
      belfryOct.position.set(0, 20.5 + 2.1, naveL / 2 + 1.8);
      g.add(belfryOct);

      const tallSpire = new THREE.Mesh(new THREE.ConeGeometry(2.35, 16.5, 8), spireGreyMat);
      tallSpire.position.set(0, 24.7 + 8.25, naveL / 2 + 1.8);
      g.add(tallSpire);

      addEdgesRecursive(g);
      return g;
    },
    { w: 14.5, d: 25 }
  );

  // =========================================================================
  // 7. KORNHAUS (Repräsentatives Gebäude in hellem Ocker/Beige, markanter Giebel, steiles Ziegeldach)
  // =========================================================================
  const kornhausCfg = config.heroSpots.kornhaus;
  mountHeroSpot(
    kornhausCfg,
    () => {
      const g = new THREE.Group();
      const facadeTexMat = new THREE.MeshStandardMaterial({
        map: createKornhausFacadeTexture(),
        roughness: config.materials.roughness,
        metalness: config.materials.metalness
      });
      const ochreSolid = matte('#DEC99D');
      const timberMat = matte('#634736');
      const tileRoofMat = matte('#C1573B');
      const winMat = matte('#4A5761');

      const w = 14.2;
      const h = 10.2;
      const d = 16.5;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        [facadeTexMat, facadeTexMat, ochreSolid, ochreSolid, facadeTexMat, facadeTexMat]
      );
      body.position.y = h / 2;
      g.add(body);

      // Hohes, sehr steiles historisches Ziegeldach
      const roofH = 8.4;
      const roof = new THREE.Mesh(createGableRoofGeometry(w + 1.0, roofH, d + 0.9), tileRoofMat);
      roof.position.y = h - 0.04;
      g.add(roof);

      // Markante ockerfarbene Giebelfronten vorne & hinten mit Dachboden-Fenstern
      const gableGeo = createGableRoofGeometry(w - 0.1, roofH - 0.15, 0.45);
      [-d / 2 - 0.05, d / 2 + 0.05].forEach((gz) => {
        const gable = new THREE.Mesh(gableGeo, ochreSolid);
        gable.position.set(0, h - 0.04, gz);
        g.add(gable);
      });

      // Charakteristische mittige Holz-Loggia / Balkon am Giebel (Foto 7!)
      [-d / 2 - 0.55, d / 2 + 0.55].forEach((gz) => {
        const loggia = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.0, 0.9), timberMat);
        loggia.position.set(0, 6.8, gz);
        g.add(loggia);

        const gableWin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 0.2), winMat);
        gableWin.position.set(0, h + 3.2, gz * 0.97);
        gableWin.userData.noEdges = true;
        g.add(gableWin);
      });

      addEdgesRecursive(g);
      return g;
    },
    { w: 15.2, d: 17.5 }
  );

  // =========================================================================
  // 8. GOTISCHES HAUS (Ältestes Haus: heller Sockel, dunkles Fachwerk-OG, steiles Dach)
  // =========================================================================
  const gotischCfg = config.heroSpots.gotischesHaus;
  mountHeroSpot(
    gotischCfg,
    () => {
      const g = new THREE.Group();
      const whiteBaseMat = matte('#F3F0E8');
      const fachwerkTexMat = new THREE.MeshStandardMaterial({
        map: createGotischesFachwerkTexture(),
        roughness: config.materials.roughness,
        metalness: config.materials.metalness
      });
      const darkWoodMat = matte('#4A3224');
      const steepRoofMat = matte('#B35139');
      const doorMat = matte('#3E2B20');

      const baseW = 11.4;
      const baseH = 3.6;
      const baseD = 11.2;

      // Helles verputztes Erdgeschoss-Sockelgeschoss (Foto 8!)
      const groundFloor = new THREE.Mesh(new THREE.BoxGeometry(baseW, baseH, baseD), whiteBaseMat);
      groundFloor.position.y = baseH / 2;
      g.add(groundFloor);

      // Historische Eingangstür & Erdgeschoss-Fenster
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.3, 0.2), doorMat);
      door.position.set(-2.2, 1.15, baseD / 2 + 0.05);
      door.userData.noEdges = true;
      g.add(door);

      [1.2, 3.6].forEach((fx) => {
        const wMesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, 0.16), matte('#46535E'));
        wMesh.position.set(fx, 1.8, baseD / 2 + 0.05);
        wMesh.userData.noEdges = true;
        g.add(wMesh);
      });

      // Leicht vorkragendes, dunkles Fachwerk-Obergeschoss (2 Etagen) + 3D-Balkenkranz
      const beamBand = new THREE.Mesh(new THREE.BoxGeometry(baseW + 0.9, 0.42, baseD + 0.9), darkWoodMat);
      beamBand.position.y = baseH + 0.18;
      g.add(beamBand);

      const upperW = baseW + 0.65;
      const upperH = 5.4;
      const upperD = baseD + 0.65;
      const upperFloor = new THREE.Mesh(
        new THREE.BoxGeometry(upperW, upperH, upperD),
        [fachwerkTexMat, fachwerkTexMat, darkWoodMat, darkWoodMat, fachwerkTexMat, fachwerkTexMat]
      );
      upperFloor.position.y = baseH + 0.35 + upperH / 2;
      g.add(upperFloor);

      // Steiles historisches Satteldach + dunkler Holzgiebel
      const roofH = 6.8;
      const roof = new THREE.Mesh(createGableRoofGeometry(upperW + 0.9, roofH, upperD + 0.9), steepRoofMat);
      roof.position.y = baseH + 0.35 + upperH - 0.04;
      g.add(roof);

      const gableGeo = createGableRoofGeometry(upperW - 0.1, roofH - 0.15, 0.4);
      [-upperD / 2 - 0.05, upperD / 2 + 0.05].forEach((gz) => {
        const gable = new THREE.Mesh(gableGeo, darkWoodMat);
        gable.position.set(0, baseH + 0.35 + upperH - 0.04, gz);
        g.add(gable);
      });

      addEdgesRecursive(g);
      return g;
    },
    { w: 12.8, d: 12.6 }
  );

  // =========================================================================
  // WEITERE ILLUSTRIERTE LEUTKIRCH-GEBÄUDE AUS assets/ref/map.svg
  // =========================================================================
  const whiteFacadeMat = new THREE.MeshStandardMaterial({
    map: createFacadeWindowTexture('#F5F3EE', 1),
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const warmFacadeMat = new THREE.MeshStandardMaterial({
    map: createFacadeWindowTexture('#EEE8DC', 0),
    roughness: config.materials.roughness,
    metalness: config.materials.metalness
  });
  const whiteSolid = matte('#F5F3EE');
  const slateRoof = matte('#676F78');
  const brickRoof = matte('#C35A3F');

  // A) ALTES KLOSTER & PFARRHAUS (L-förmiger weißer Flügel nordwestlich hinter St. Martin)
  if (config.heroSpots.altesKloster) {
    mountHeroSpot(
      config.heroSpots.altesKloster,
      () => {
        const g = new THREE.Group();
        // Hauptflügel
        const w1 = 21.0, h1 = 8.4, d1 = 9.0;
        const wing1 = new THREE.Mesh(new THREE.BoxGeometry(w1, h1, d1), [whiteFacadeMat, whiteFacadeMat, whiteSolid, whiteSolid, whiteFacadeMat, whiteFacadeMat]);
        wing1.position.set(0, h1 / 2, 0);
        g.add(wing1);
        const roof1 = new THREE.Mesh(createGableRoofGeometry(d1 + 0.7, 5.2, w1 + 0.7), slateRoof);
        roof1.rotation.y = Math.PI / 2;
        roof1.position.set(0, h1 - 0.04, 0);
        g.add(roof1);

        // Querflügel (L-Form Richtung St. Martin)
        const w2 = 9.5, h2 = 7.8, d2 = 13.0;
        const wing2 = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), [whiteFacadeMat, whiteFacadeMat, whiteSolid, whiteSolid, whiteFacadeMat, whiteFacadeMat]);
        wing2.position.set(-w1 / 2 + w2 / 2, h2 / 2, d1 / 2 + d2 / 2 - 1.5);
        g.add(wing2);
        const roof2 = new THREE.Mesh(createGableRoofGeometry(w2 + 0.7, 4.8, d2 + 0.7), slateRoof);
        roof2.position.set(-w1 / 2 + w2 / 2, h2 - 0.04, d1 / 2 + d2 / 2 - 1.5);
        g.add(roof2);

        addEdgesRecursive(g);
        return g;
      },
      { w: 22, d: 21 }
    );
  }

  // B) PULVERTURM (mittelalterlicher weißer Rundturm mit rotem Kegeldach an der Nordost-Ecke)
  if (config.heroSpots.pulverturm) {
    mountHeroSpot(
      config.heroSpots.pulverturm,
      () => {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.05, 2.0, 10), matte('#C2BBB0'));
        base.position.y = 1.0;
        g.add(base);

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.75, 6.4, 10), whiteSolid);
        shaft.position.y = 2.0 + 3.2;
        g.add(shaft);

        // Kleiner umlaufender Holz-Wehrgang unter dem Dach
        const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 2.8, 0.9, 10), matte('#6D523E'));
        gallery.position.y = 8.4 + 0.45;
        g.add(gallery);

        // Rotes Kegeldach (Gesamthöhe jetzt ~12,7 m – halb so hoch wie zuvor)
        const cone = new THREE.Mesh(new THREE.ConeGeometry(3.35, 3.5, 10), brickRoof);
        cone.position.y = 9.3 + 1.75;
        g.add(cone);

        addEdgesRecursive(g);
        return g;
      },
      { w: 7.5, d: 7.5 }
    );
  }

  // C) GEDÄCHTNISKIRCHE & ALTES SPITAL (östlich von St. Martin)
  if (config.heroSpots.gedaechtniskirche) {
    mountHeroSpot(
      config.heroSpots.gedaechtniskirche,
      () => {
        const g = new THREE.Group();
        const w = 10.5, h = 8.0, d = 16.0;
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [whiteFacadeMat, whiteFacadeMat, whiteSolid, whiteSolid, whiteFacadeMat, whiteFacadeMat]);
        body.position.y = h / 2;
        g.add(body);
        const roof = new THREE.Mesh(createGableRoofGeometry(w + 0.8, 5.6, d + 0.7), brickRoof);
        roof.position.y = h - 0.04;
        g.add(roof);
        // Kleiner Dachreiter
        const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 2.8, 6), whiteSolid);
        turret.position.set(0, h + 6.0, 2.0);
        g.add(turret);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.5, 6), slateRoof);
        cap.position.set(0, h + 8.5, 2.0);
        g.add(cap);
        addEdgesRecursive(g);
        return g;
      },
      { w: 11.5, d: 17 }
    );
  }

  // D) PATRIZIERHAUS MARKTSTRASSE OST (markantes Doppelgiebel-Haus wie auf map.svg)
  if (config.heroSpots.marktOsthaus) {
    mountHeroSpot(
      config.heroSpots.marktOsthaus,
      () => {
        const g = new THREE.Group();
        // Großes Haupthaus mit steilem rotem Giebeldach
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(11.5, 9.2, 12.5), [whiteFacadeMat, whiteFacadeMat, whiteSolid, whiteSolid, whiteFacadeMat, whiteFacadeMat]);
        b1.position.set(3.8, 4.6, 0);
        g.add(b1);
        const r1 = new THREE.Mesh(createGableRoofGeometry(12.2, 6.4, 13.1), brickRoof);
        r1.position.set(3.8, 9.15, 0);
        g.add(r1);

        // Angrenzendes weißes Giebelhaus mit grauem Dach
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(8.5, 8.2, 11.0), [warmFacadeMat, warmFacadeMat, whiteSolid, whiteSolid, warmFacadeMat, warmFacadeMat]);
        b2.position.set(-5.8, 4.1, 0.8);
        g.add(b2);
        const r2 = new THREE.Mesh(createGableRoofGeometry(9.2, 5.4, 11.6), slateRoof);
        r2.position.set(-5.8, 8.15, 0.8);
        g.add(r2);

        addEdgesRecursive(g);
        return g;
      },
      { w: 20.5, d: 13.5 }
    );
  }

  // E) ALTES SCHLOSS & SPITALHOF IM SÜDWESTEN (abgewinkeltes weißes Ensemble + Schlossteich!)
  if (config.heroSpots.schlossSued && !config.heroSpots.schlossSued.disabled) {
    const sCfg = config.heroSpots.schlossSued;
    // Kleiner blauer Schlossteich direkt vor dem Schloss (wie auf map.svg!)
    const pond = new THREE.Mesh(
      new THREE.CircleGeometry(6.2, 22),
      matte('#6BAED6', { roughness: 0.35 })
    );
    pond.rotation.x = -Math.PI / 2;
    pond.scale.set(1.35, 0.85, 1);
    pond.position.set(sCfg.x + 2, 0.05, sCfg.z + 13.5);
    pond.receiveShadow = true;
    pond.userData.noEdges = true;
    rootGroup.add(pond);

    mountHeroSpot(
      sCfg,
      () => {
        const g = new THREE.Group();
        // Zentraler langer weißer Schlossbau
        const main = new THREE.Mesh(new THREE.BoxGeometry(22.0, 8.2, 9.2), [whiteFacadeMat, whiteFacadeMat, whiteSolid, whiteSolid, whiteFacadeMat, whiteFacadeMat]);
        main.position.set(0, 4.1, 0);
        g.add(main);
        const mainRoof = new THREE.Mesh(createGableRoofGeometry(9.9, 4.8, 22.6), slateRoof);
        mainRoof.rotation.y = Math.PI / 2;
        mainRoof.position.set(0, 8.15, 0);
        g.add(mainRoof);

        // Leicht abgewinkelter Westflügel
        const westWing = new THREE.Group();
        westWing.position.set(-14.5, 0, 2.2);
        westWing.rotation.y = 0.32;
        const wb = new THREE.Mesh(new THREE.BoxGeometry(11.0, 7.6, 8.6), [whiteFacadeMat, whiteFacadeMat, whiteSolid, whiteSolid, whiteFacadeMat, whiteFacadeMat]);
        wb.position.y = 3.8;
        westWing.add(wb);
        const wr = new THREE.Mesh(createGableRoofGeometry(9.2, 4.6, 11.6), slateRoof);
        wr.rotation.y = Math.PI / 2;
        wr.position.y = 7.55;
        westWing.add(wr);
        g.add(westWing);

        // Kleiner Uhrturm-Dachreiter
        const spireBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.6, 2.6), whiteSolid);
        spireBase.position.set(-8.5, 10.6, 0);
        g.add(spireBase);
        const spireCap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 3.2, 4), slateRoof);
        spireCap.rotation.y = Math.PI / 4;
        spireCap.position.set(-8.5, 13.9, 0);
        g.add(spireCap);

        addEdgesRecursive(g);
        return g;
      },
      { w: 34, d: 13 }
    );
  }

  // F) HOHES BÜRGERHAUS AM KORNHAUS (direkt westlich neben dem Kornhaus)
  if (config.heroSpots.kornhausNachbar) {
    mountHeroSpot(
      config.heroSpots.kornhausNachbar,
      () => {
        const g = new THREE.Group();
        const w = 11.2, h = 10.4, d = 14.2;
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [whiteFacadeMat, whiteFacadeMat, whiteSolid, whiteSolid, whiteFacadeMat, whiteFacadeMat]);
        body.position.y = h / 2;
        g.add(body);
        const roof = new THREE.Mesh(createGableRoofGeometry(w + 0.8, 6.8, d + 0.8), slateRoof);
        roof.position.y = h - 0.04;
        g.add(roof);
        addEdgesRecursive(g);
        return g;
      },
      { w: 12, d: 15 }
    );
  }

  // G) HISTORISCHES TREPPENGIEBELHAUS AN DER LAMMGASSE
  if (config.heroSpots.lammgasseHaus) {
    mountHeroSpot(
      config.heroSpots.lammgasseHaus,
      () => {
        const g = new THREE.Group();
        const w = 8.4, h = 8.8, d = 11.8;
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [whiteFacadeMat, whiteFacadeMat, whiteSolid, whiteSolid, whiteFacadeMat, whiteFacadeMat]);
        body.position.y = h / 2;
        g.add(body);
        const roofH = 5.4;
        const roof = new THREE.Mesh(createGableRoofGeometry(w + 0.6, roofH, d - 0.4), slateRoof);
        roof.position.y = h - 0.04;
        g.add(roof);
        // Markante weiße Treppengiebel vorn & hinten
        [-d / 2 - 0.1, d / 2 + 0.1].forEach((gz) => {
          for (let s = 0; s < 4; s++) {
            const frac = s / 4;
            const sw = (w + 0.3) * (1 - frac * 0.78);
            const sh = (roofH / 4) * 1.15;
            const step = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.55), whiteSolid);
            step.position.set(0, h + sh * 0.5 + s * (roofH / 4) * 0.9, gz);
            g.add(step);
          }
        });
        addEdgesRecursive(g);
        return g;
      },
      { w: 9.2, d: 12.6 }
    );
  }

  // H) WEISSES DOPPELGIEBEL-BÜRGERHAUS ÖSTLICH NEBEN DEM RATHAUS
  if (config.heroSpots.rathausNachbar) {
    mountHeroSpot(
      config.heroSpots.rathausNachbar,
      () => {
        const g = new THREE.Group();
        const w = 11.5, h = 8.2, d = 10.2;
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [warmFacadeMat, warmFacadeMat, whiteSolid, whiteSolid, warmFacadeMat, warmFacadeMat]);
        body.position.y = h / 2;
        g.add(body);
        const roof = new THREE.Mesh(createGableRoofGeometry(w + 0.7, 5.2, d + 0.7), brickRoof);
        roof.position.y = h - 0.04;
        g.add(roof);
        addEdgesRecursive(g);
        return g;
      },
      { w: 12.2, d: 11.0 }
    );
  }

  // =========================================================================
  // ERHALTEN: STEINKUH-PLATZ (freier Platz + Low-Poly-Kuh auf Sockel)
  // =========================================================================
  const kuhCfg = config.heroSpots.steinkuhPlatz;
  if (kuhCfg && !kuhCfg.disabled) {
    const kuhPlaza = new THREE.Mesh(
      new THREE.CircleGeometry(kuhCfg.plazaRadius, 32),
      matte('#FFFFFF', { map: createPlazaTexture(config.colors.plazaStone, 4) })
    );
    kuhPlaza.rotation.x = -Math.PI / 2;
    kuhPlaza.position.set(kuhCfg.x, sampleH(kuhCfg.x, kuhCfg.z) + 0.036, kuhCfg.z);
    kuhPlaza.receiveShadow = true;
    kuhPlaza.userData.noEdges = true;
    rootGroup.add(kuhPlaza);

    const kuhBorder = new THREE.Mesh(
      new THREE.RingGeometry(kuhCfg.plazaRadius - 0.6, kuhCfg.plazaRadius + 0.2, 32),
      matte(config.colors.roadCurb)
    );
    kuhBorder.rotation.x = -Math.PI / 2;
    kuhBorder.position.set(kuhCfg.x, sampleH(kuhCfg.x, kuhCfg.z) + 0.042, kuhCfg.z);
    kuhBorder.receiveShadow = true;
    kuhBorder.userData.noEdges = true;
    rootGroup.add(kuhBorder);
  }

  mountHeroSpot(
    kuhCfg,
    () => {
      const g = new THREE.Group();
      const plinthMat = matte('#8E8A82');
      const stoneMat = matte('#ACA89F');
      const hornMat = matte('#D9D3C7');

      const base1 = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.55, 3.6), plinthMat);
      base1.position.y = 0.275;
      g.add(base1);

      const base2 = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.65, 2.6), plinthMat);
      base2.position.y = 0.55 + 0.325;
      g.add(base2);

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.35, 1.25), stoneMat);
      body.position.set(0, 2.45, 0);
      g.add(body);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.85), stoneMat);
      head.position.set(1.65, 2.85, 0);
      g.add(head);

      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.52, 0.72), hornMat);
      snout.position.set(2.2, 2.68, 0);
      g.add(snout);

      [-0.36, 0.36].forEach((hz) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 6), hornMat);
        horn.position.set(1.55, 3.45, hz);
        horn.rotation.z = -0.35;
        horn.rotation.x = hz > 0 ? 0.35 : -0.35;
        g.add(horn);
      });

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
  // ERHALTEN: AUTOKINO-AREAL (am westlichen Stadtrand mit VideoTexture-Hook)
  // =========================================================================
  const kinoCfg = config.heroSpots.autokino;
  let autokinoScreenMesh = null;

  if (kinoCfg && !kinoCfg.disabled) {
    const kinoPad = new THREE.Mesh(
      new THREE.PlaneGeometry(kinoCfg.plazaWidth, kinoCfg.plazaDepth),
      matte(config.colors.roadAsphalt)
    );
    kinoPad.rotation.x = -Math.PI / 2;
    kinoPad.position.set(kinoCfg.x, 0.038, kinoCfg.z);
    kinoPad.receiveShadow = true;
    kinoPad.userData.noEdges = true;
    rootGroup.add(kinoPad);

    const stripeMat = matte(config.colors.roadLine);
    for (let row = -1; row <= 1; row++) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.25, kinoCfg.plazaDepth - 8), stripeMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(kinoCfg.x - 4 + row * 11, 0.046, kinoCfg.z);
      line.userData.noEdges = true;
      rootGroup.add(line);
    }

    const standbyTex = createAutokinoStandbyTexture();

    mountHeroSpot(
      { ...kinoCfg, x: kinoCfg.screenX, z: kinoCfg.screenZ },
      () => {
        const g = new THREE.Group();
        const frameMat = matte('#3E444D');
        const accentMat = matte('#D97736');
        const pillarMat = matte('#6E757C');

        const screenW = 20;
        const screenH = 10.5;
        const bottomY = 3.2;

        [-screenW * 0.36, screenW * 0.36].forEach((px) => {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, bottomY + screenH, 1.3), pillarMat);
          pillar.position.set(px, (bottomY + screenH) / 2, -0.6);
          g.add(pillar);

          const brace = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.5, 0.65), pillarMat);
          brace.position.set(px, 3.8, -2.6);
          brace.rotation.x = 0.48;
          g.add(brace);
        });

        const frame = new THREE.Mesh(new THREE.BoxGeometry(screenW + 1.4, screenH + 1.4, 0.9), frameMat);
        frame.position.set(0, bottomY + screenH / 2, 0);
        g.add(frame);

        const crown = new THREE.Mesh(new THREE.BoxGeometry(screenW + 1.8, 0.9, 1.05), accentMat);
        crown.position.set(0, bottomY + screenH + 0.9, 0);
        g.add(crown);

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

    // Kleines Projektor-Häuschen (ebenfalls mit Gebäude-ID!)
    const boothGroup = new THREE.Group();
    const boothMesh = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 5.2), matte('#EAE4D3'));
    boothMesh.position.y = 1.6;
    boothMesh.castShadow = true;
    boothMesh.receiveShadow = true;
    addArchitecturalEdges(boothMesh, edgeMaterial, config.colors.edgeThresholdDeg);
    boothGroup.add(boothMesh);
    boothGroup.position.set(kinoCfg.x + kinoCfg.plazaWidth / 2 - 2.6, 0, kinoCfg.z - 12);
    const boothMeta = tagBuildingMetadata(boothGroup, {
      id: 'hero_autokino_booth',
      name: 'Autokino Projektorhaus',
      kind: 'hero',
      x: boothGroup.position.x,
      z: boothGroup.position.z,
      rotationY: 0
    });
    if (typeof registerBuilding === 'function') {
      registerBuilding({ ...boothMeta, object: boothGroup });
    }
    rootGroup.add(boothGroup);
    addBoxCollider(boothGroup.position.x, boothGroup.position.z, 4.4, 5.4, 'hero_autokino_booth');
  }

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
