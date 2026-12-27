import * as THREE from 'three';
import { GEODATA_BUILDINGS } from './geodataBuildings.js?v=181';
import { addArchitecturalEdges } from './heroSpots.js';
import { COLLIDER_WALL_INSET, insetColliderDimensions } from './colliderUtils.js?v=172';

function decodeBase64Int16(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

/**
 * Erzeugt ein sauberes Low-Poly-BufferGeometry aus einem Slice des quantisierten
 * Int16-Dreieckspuffers (ohne gekachelte Fenster-Texturen – reiner Architekturmodell-Stil).
 */
function buildTriGeometry(i16Arr, triOffset, triCount, invQ) {
  const vertCount = triCount * 3;
  const positions = new Float32Array(vertCount * 3);

  let src = triOffset * 9;
  for (let t = 0; t < triCount; t++) {
    const pBase = t * 9;
    positions[pBase]     = i16Arr[src++] * invQ;
    positions[pBase + 1] = i16Arr[src++] * invQ;
    positions[pBase + 2] = i16Arr[src++] * invQ;

    positions[pBase + 3] = i16Arr[src++] * invQ;
    positions[pBase + 4] = i16Arr[src++] * invQ;
    positions[pBase + 5] = i16Arr[src++] * invQ;

    positions[pBase + 6] = i16Arr[src++] * invQ;
    positions[pBase + 7] = i16Arr[src++] * invQ;
    positions[pBase + 8] = i16Arr[src++] * invQ;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Lädt alle 570+ realen 3D-LoD2-Gebäude aus geodataBuildings.js im Spielzeug-Leutkirch-Stil,
 * inklusive individueller Selektierbarkeit im Editor (ID + echte Straße/Hausnummer) und
 * präziser AABB-Kollisionsboxen.
 */
export function buildLod2Buildings({ config, getTerrainHeight, addBoxCollider }) {
  const group = new THREE.Group();
  group.name = 'Leutkirch_LoD2_Buildings';

  const wallI16 = decodeBase64Int16(GEODATA_BUILDINGS.wallTrisB64);
  const roofI16 = decodeBase64Int16(GEODATA_BUILDINGS.roofTrisB64);
  const invQ = 1 / GEODATA_BUILDINGS.quantScale;

  const rough = config.materials.roughness;
  const metal = config.materials.metalness;

  // Reine matte Spielzeug-Leutkirch Fassaden-Palette (ohne gekachelte Fenster – simple Geometrie!)
  const resWallMats = config.colors.houseWalls.map((hex) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      roughness: rough,
      metalness: metal,
      side: THREE.DoubleSide
    })
  );

  const rathausWallMat = new THREE.MeshStandardMaterial({
    color: '#C76C54',
    roughness: rough,
    metalness: metal,
    side: THREE.DoubleSide
  });

  const kornhausWallMat = new THREE.MeshStandardMaterial({
    color: '#DFD1B4',
    roughness: rough,
    metalness: metal,
    side: THREE.DoubleSide
  });

  const churchWallMat = new THREE.MeshStandardMaterial({
    color: '#F5F3EE',
    roughness: rough,
    metalness: metal,
    side: THREE.DoubleSide
  });

  const commercialWallMat = new THREE.MeshStandardMaterial({
    color: '#E6E8EB',
    roughness: rough,
    metalness: metal,
    side: THREE.DoubleSide
  });

  const terracottaRoofMats = config.colors.houseRoofsTerracotta.map((hex) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      roughness: rough,
      metalness: metal,
      side: THREE.DoubleSide
    })
  );

  const slateRoofMat = new THREE.MeshStandardMaterial({
    color: '#6A727B',
    roughness: rough,
    metalness: metal,
    side: THREE.DoubleSide
  });

  const flatRoofMat = new THREE.MeshStandardMaterial({
    color: '#888E96',
    roughness: rough,
    metalness: metal,
    side: THREE.DoubleSide
  });

  const churchRoofMat = new THREE.MeshStandardMaterial({
    color: '#B5553C',
    roughness: rough,
    metalness: metal,
    side: THREE.DoubleSide
  });

  const edgeMaterial = new THREE.LineBasicMaterial({
    color: config.colors.edgeLine,
    transparent: true,
    opacity: config.colors.edgeOpacity
  });

  const buildings = [];
  const footprints = []; // Für Baum-Freihalteprüfung

  const REPLACED_LOD2_IDS = new Set(['lod2_011', 'lod2_014', 'lod2_119', 'lod2_234', 'lod2_284', 'lod2_288', 'lod2_814', 'lod2_542', 'lod2_478', 'lod2_810', 'lod2_626']);
  const items = GEODATA_BUILDINGS.items;
  for (let i = 0; i < items.length; i++) {
    const [id, name, x, preY, z, cat, isFlat, wallOff, wallCnt, roofOff, roofCnt, safeCols] = items[i];
    if (REPLACED_LOD2_IDS.has(id)) continue;
    const bGroup = new THREE.Group();
    const groundY = typeof getTerrainHeight === 'function' ? getTerrainHeight(x, z) : preY;
    bGroup.position.set(x, groundY, z);
    bGroup.name = `LoD2_${id}`;

    // Materialauswahl nach Gebäudetyp (Spielzeug-Leutkirch-Stil)
    let wallMat;
    let roofMat;
    if (cat === 'rathaus') {
      wallMat = rathausWallMat;
      roofMat = slateRoofMat;
    } else if (cat === 'kornhaus') {
      wallMat = kornhausWallMat;
      roofMat = terracottaRoofMats[0];
    } else if (cat === 'church') {
      wallMat = churchWallMat;
      roofMat = churchRoofMat;
    } else if (cat === 'commercial' || cat === 'werdich') {
      wallMat = commercialWallMat;
      roofMat = isFlat ? flatRoofMat : slateRoofMat;
    } else if (cat === 'landmark') {
      wallMat = resWallMats[i % resWallMats.length];
      roofMat = isFlat ? flatRoofMat : terracottaRoofMats[i % terracottaRoofMats.length];
    } else {
      wallMat = resWallMats[i % resWallMats.length];
      roofMat = isFlat
        ? flatRoofMat
        : (i % 4 === 0 ? slateRoofMat : terracottaRoofMats[i % terracottaRoofMats.length]);
    }

    const isImportant = cat === 'church' || cat === 'rathaus' || cat === 'kornhaus' || cat === 'landmark' || cat === 'werdich';

    if (wallCnt > 0) {
      const wGeo = buildTriGeometry(wallI16, wallOff, wallCnt, invQ);
      const wMesh = new THREE.Mesh(wGeo, wallMat);
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      addArchitecturalEdges(wMesh, edgeMaterial, config.colors.edgeThresholdDeg);
      bGroup.add(wMesh);
    }

    if (roofCnt > 0) {
      const rGeo = buildTriGeometry(roofI16, roofOff, roofCnt, invQ);
      const rMesh = new THREE.Mesh(rGeo, roofMat);
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      addArchitecturalEdges(rMesh, edgeMaterial, config.colors.edgeThresholdDeg);
      bGroup.add(rMesh);
    }

    // Metadaten für In-Game-Editor-Inspektor (Auswahl, Verschieben, Drehen, KI-Prompt kopieren)
    bGroup.userData.buildingId = id;
    bGroup.userData.buildingName = name;
    bGroup.userData.buildingCategory = isImportant ? 'hero' : 'house';
    bGroup.userData.isMapBuilding = true;
    bGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData.buildingId = id;
        child.userData.buildingName = name;
        child.userData.buildingCategory = isImportant ? 'hero' : 'house';
        child.userData.isMapBuilding = true;
      }
    });

    group.add(bGroup);
    bGroup.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(bGroup);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Straßenfreie, polygon-interne & eng eingepasste AABB-Sub-Collider (inkl. realer Dachhöhe box.max.y,
    // damit enge Altstadt-Lücken realistisch passierbar bleiben und man über Dächer schanzen kann!)
    let primaryCollider = null;
    if (Array.isArray(safeCols) && safeCols.length > 0) {
      let placedAny = false;
      for (let k = 0; k < safeCols.length; k++) {
        const [bx, bz, bw, bd] = safeCols[k];
        if (safeCols.length > 1 && (bw < 1.5 || bd < 1.5)) continue;
        const { w: sw, d: sd } = insetColliderDimensions(
          bw,
          bd,
          COLLIDER_WALL_INSET,
          safeCols.length === 1 ? 0.8 : 0.55
        );
        const col = addBoxCollider(bx, bz, sw, sd, id, box.max.y);
        if (!primaryCollider) primaryCollider = col;
        placedAny = true;
      }
      if (!placedAny) {
        const [bx, bz, bw, bd] = safeCols[0];
        const { w: sw, d: sd } = insetColliderDimensions(bw, bd, COLLIDER_WALL_INSET, 0.8);
        primaryCollider = addBoxCollider(bx, bz, sw, sd, id, box.max.y);
      }
    }

    buildings.push({
      id,
      buildingId: id,
      name,
      buildingName: name,
      category: isImportant ? 'hero' : 'house',
      object: bGroup,
      collider: primaryCollider
    });

    footprints.push({
      x: center.x,
      z: center.z,
      radius: Math.hypot(size.x * 0.5, size.z * 0.5)
    });
  }

  return { group, buildings, footprints };
}
