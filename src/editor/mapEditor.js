import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import {
  OBJECT_CATALOG,
  buildPlaceableMesh,
  sampleRotatedRamp,
  isInsideRotatedBoost,
  findClosestCurveT
} from './placeableObjects.js';
import { COLLIDER_WALL_INSET, buildTightRotatedColliders } from '../map/colliderUtils.js?v=172';

/**
 * In-Game-Map-Editor (Taste E) mit 4 klaren Modi:
 *  [1] 🧭 Nav / Objekt : Freie OrbitControls-Kamera + Gebäude & Objekte auswählen, verschieben (G), rotieren (R), löschen (Entf).
 *  [2] 🔨 Bau-Modus    : 6 Arcade-Objekte per Linksklick platzieren (mit Vorschau & R 15°-Drehung).
 *  [3] 🛣️ Straßenbau   : Straßenzüge live über 3D-Spline-Stützpunkte verschieben, Punkte einfügen/löschen, Breite ändern, neue Straßen anlegen.
 *  [4] 🏔️ 3D-Terrain   : Landschaft live modellieren (Anheben, Gruben/Bachbett graben, Glätten, Einebnen) inkl. automatischer Straßen-Anpassung.
 */
export function createMapEditor({
  scene,
  camera,
  renderer,
  leutkirchMap,
  colliders,
  carPhysics,
  keys,
  showToast,
  spawnParticle,
  triggerCollisionFeedback,
  onSnapCameraToCar
}) {
  const placedRoot = new THREE.Group();
  placedRoot.name = 'EditorPlacedObjects';
  scene.add(placedRoot);

  // 3D-Visualisierung für Straßen-Stützpunkte (nur im Straßenbau-Modus sichtbar)
  const roadHandlesGroup = new THREE.Group();
  roadHandlesGroup.name = 'EditorRoadHandles';
  roadHandlesGroup.visible = false;
  scene.add(roadHandlesGroup);

  // 3D-Live-Vorschau beim interaktiven Zeichnen einer neuen Straße
  const roadDrawPreviewGroup = new THREE.Group();
  roadDrawPreviewGroup.name = 'EditorRoadDrawPreview';
  roadDrawPreviewGroup.visible = false;
  const roadDrawStartMarker = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#34D399', depthTest: false })
  );
  roadDrawStartMarker.renderOrder = 1000;
  roadDrawStartMarker.visible = false;
  const roadDrawStartRing = new THREE.Mesh(
    new THREE.RingGeometry(2.0, 2.7, 24),
    new THREE.MeshBasicMaterial({ color: '#34D399', side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false })
  );
  roadDrawStartRing.rotation.x = -Math.PI / 2;
  roadDrawStartRing.position.y = -1.0;
  roadDrawStartRing.renderOrder = 999;
  roadDrawStartMarker.add(roadDrawStartRing);
  roadDrawPreviewGroup.add(roadDrawStartMarker);

  const roadDrawCursorMarker = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 12, 10),
    new THREE.MeshBasicMaterial({ color: '#6EE7B7', depthTest: false })
  );
  roadDrawCursorMarker.renderOrder = 1000;
  roadDrawCursorMarker.visible = false;
  roadDrawPreviewGroup.add(roadDrawCursorMarker);

  const DRAW_LINE_SAMPLES = 13;
  const roadDrawRubberGeo = new THREE.BufferGeometry();
  roadDrawRubberGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DRAW_LINE_SAMPLES * 3), 3));
  const roadDrawRubberLine = new THREE.Line(
    roadDrawRubberGeo,
    new THREE.LineBasicMaterial({ color: '#34D399', depthTest: false })
  );
  roadDrawRubberLine.renderOrder = 999;
  roadDrawRubberLine.visible = false;
  roadDrawPreviewGroup.add(roadDrawRubberLine);
  scene.add(roadDrawPreviewGroup);

  const state = {
    isActive: false,
    editorMode: 'navigate',        // 'navigate' | 'build' | 'roads' | 'terrain'
    transformMode: 'translate',    // 'translate' | 'rotate'
    selectedTool: 'ramp',
    previewRotDeg: 0,
    selectedObjectId: null,
    nextId: 1,
    nextVariant: 0,
    objects: [],
    buildingOverrides: {},
    buildingOriginalTransforms: {},
    buildingOriginalColliders: {},
    // Straßenbau-Zustand
    activeRoadId: 'wilhelmshoehe',
    selectedRoadNode: null,        // { roadId, pointIndex, mesh }
    roadInsertMode: false,         // Wenn aktiv: Klick auf Boden fügt Punkt in aktive Straße ein
    roadDrawMode: false,           // Wenn aktiv: Klick für Klick neue eigenständige Straße zeichnen
    roadDrawStartPt: null,         // [x, z] für Klick 1 vor Anlage des 2-Punkt-Splines
    roadDrawRoadId: null,          // ID der neu gezeichneten Straße ab Klick 2
    roadDrawWidth: 9.5,            // Wunschbreite für die neue Straße
    xrayBuildings: false,          // Röntgenmodus: Häuser halbtransparent, Knotenpunkte darunter klickbar
    // 3D-Terrain-Sculpting-Zustand
    terrainTool: 'raise',          // 'raise' | 'lower' | 'smooth' | 'flatten'
    terrainRadius: 22,
    terrainStrength: 12,
    isSculpting: false,
    sculptTargetY: 0,
    sculptDirtyRoadTimer: 0,
    // Boost & Sammel-Items
    boostTimer: 0,
    boostTargetSpeed: 42.5,
    collectedCount: 0,
    totalCollectibles: 0
  };

  if (leutkirchMap && leutkirchMap.config && leutkirchMap.config.useGeodataMode && camera) {
    camera.far = 1650;
    camera.updateProjectionMatrix();
  }

  const canvasEl = renderer.domElement;

  // =========================================================================
  // 0. THREE.JS ORBITCONTROLS & TRANSFORMCONTROLS
  // =========================================================================
  // Erweiterte Sichtweite für 4-Kachel-DGM1-Landschaft (ohne index.html zu verändern)
  if (camera && camera.far < 2900) {
    camera.far = 2900;
    camera.updateProjectionMatrix();
  }

  const orbitControls = new OrbitControls(camera, canvasEl);
  orbitControls.enabled = false;
  orbitControls.enableDamping = true;
  orbitControls.dampingFactor = 0.08;
  orbitControls.screenSpacePanning = false;
  orbitControls.maxPolarAngle = Math.PI * 0.468;
  orbitControls.minPolarAngle = 0.1;
  orbitControls.minDistance = 16;
  orbitControls.maxDistance = 2100;
  orbitControls.rotateSpeed = 0.75;
  orbitControls.panSpeed = 0.95;
  orbitControls.zoomSpeed = 1.1;

  const transformControls = new TransformControls(camera, canvasEl);
  transformControls.enabled = false;
  transformControls.visible = false;
  transformControls.setSize(0.95);
  scene.add(transformControls);

  let isGizmoDragging = false;
  transformControls.addEventListener('dragging-changed', (event) => {
    const started = Boolean(event.value);
    if (started && !isGizmoDragging) {
      pushUndoSnapshot(state.editorMode === 'roads' ? 'Spline-Punkt verschoben' : 'Transformiert');
    } else if (!started && isGizmoDragging && state.editorMode === 'roads' && state.selectedRoadNode) {
      const movedDef = leutkirchMap && leutkirchMap.roadNetwork.getRoadDef(state.selectedRoadNode.roadId);
      if (movedDef && movedDef.isWater) {
        syncStreamsToTerrain();
      }
    }
    isGizmoDragging = started;
    orbitControls.enabled = state.isActive && !isGizmoDragging;
  });

  // Raycasting auf 3D-Terrain (und Fallback-Ebene y = 0)
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  let pointerOnCanvas = false;
  let pointerDownPos = null;
  let lastPointerHit = new THREE.Vector3();
  let hasPointerHit = false;

  // Transparentes Vorschau-Objekt (Bau-Modus)
  let ghostGroup = null;

  // Auswahl-Ring für angeklicktes Editor-Objekt
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.25, 32),
    new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.visible = false;
  scene.add(selectionRing);

  // 3D-Pinselring für den Terrain-Modus (schmiegt sich an die Geländehöhe an!)
  const BRUSH_SEGMENTS = 48;
  const brushRingGeo = new THREE.BufferGeometry();
  brushRingGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((BRUSH_SEGMENTS + 1) * 3), 3));
  const brushRingMat = new THREE.LineBasicMaterial({ color: '#38BDF8' });
  const brushRingLine = new THREE.Line(brushRingGeo, brushRingMat);
  brushRingLine.visible = false;
  scene.add(brushRingLine);

  // 3D-Standort-Pin (📍 Punkt auf Map setzen, um Bau-Stellen wie Kreisverkehr/Tankstelle zu markieren)
  const mapPinGroup = new THREE.Group();
  mapPinGroup.name = 'EditorMapPin';
  mapPinGroup.visible = false;
  const pinStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.06, 8.5, 8),
    new THREE.MeshStandardMaterial({ color: '#F43F5E', roughness: 0.45, metalness: 0.15 })
  );
  pinStem.position.y = 4.25;
  mapPinGroup.add(pinStem);
  const pinHead = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 16, 12),
    new THREE.MeshStandardMaterial({ color: '#F43F5E', emissive: '#E11D48', emissiveIntensity: 0.35, roughness: 0.35 })
  );
  pinHead.position.y = 9.2;
  mapPinGroup.add(pinHead);
  const pinRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.6, 32),
    new THREE.MeshBasicMaterial({ color: '#FB7185', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  pinRing.rotation.x = -Math.PI / 2;
  pinRing.position.y = 0.25;
  mapPinGroup.add(pinRing);
  scene.add(mapPinGroup);

  let mapPinData = null; // { x, y, z }
  let pinDropMode = false;

  // Gebäude-Auswahl
  let buildingBoxHelper = null;
  let inspectedBuilding = null;
  let inspectedBuildingRoot = null;

  function getBaseY(x, z) {
    return leutkirchMap && typeof leutkirchMap.getTerrainHeight === 'function'
      ? leutkirchMap.getTerrainHeight(x, z)
      : 0;
  }

  function normalizeDeg(rad) {
    return ((Math.round(THREE.MathUtils.radToDeg(rad)) % 360) + 360) % 360;
  }

  function raycastTerrainPoint(targetVec) {
    if (leutkirchMap && leutkirchMap.terrain && leutkirchMap.terrain.mesh) {
      const tHits = raycaster.intersectObject(leutkirchMap.terrain.mesh, false);
      if (tHits.length > 0) {
        targetVec.copy(tHits[0].point);
        return true;
      }
    }
    if (raycaster.ray.intersectPlane(groundPlane, targetVec)) {
      targetVec.y = getBaseY(targetVec.x, targetVec.z);
      return true;
    }
    return false;
  }

  function updateBrushRingVisual(cx, cz) {
    const pos = brushRingGeo.attributes.position;
    const r = state.terrainRadius;
    for (let i = 0; i <= BRUSH_SEGMENTS; i++) {
      const a = (i / BRUSH_SEGMENTS) * Math.PI * 2;
      const px = cx + Math.cos(a) * r;
      const pz = cz + Math.sin(a) * r;
      const py = getBaseY(px, pz) + 0.35;
      pos.setXYZ(i, px, py, pz);
    }
    pos.needsUpdate = true;
    const colorMap = { raise: '#4ADE80', lower: '#FB7185', smooth: '#38BDF8', flatten: '#FACC15' };
    brushRingMat.color.set(colorMap[state.terrainTool] || '#38BDF8');
    brushRingLine.visible = state.isActive && state.editorMode === 'terrain' && pointerOnCanvas;
  }

  function resnapPlacedObjectsToTerrain() {
    for (let i = 0; i < state.objects.length; i++) {
      const o = state.objects[i];
      if (o.type === 'npcCar' && leutkirchMap && leutkirchMap.roadNetwork && leutkirchMap.roadNetwork.ringCurve) {
        positionNpcOnRing(o, leutkirchMap.roadNetwork.ringCurve);
      } else {
        const y = getBaseY(o.x, o.z);
        o.mesh.position.y = y;
      }
    }
  }

  function syncStreamsToTerrain() {
    if (!leutkirchMap || !leutkirchMap.terrain || !leutkirchMap.roadNetwork) return;
    if (typeof leutkirchMap.terrain.updateRiverCarve === 'function' && typeof leutkirchMap.roadNetwork.sampleBachCarve === 'function') {
      leutkirchMap.terrain.updateRiverCarve(leutkirchMap.roadNetwork.sampleBachCarve);
    }
    if (typeof leutkirchMap.syncToTerrain === 'function') {
      leutkirchMap.syncToTerrain();
    }
    resnapPlacedObjectsToTerrain();
    if (state.editorMode === 'roads') {
      rebuildRoadHandles();
    }
  }

  // Original-Transformationen & enge Original-Collider aller Gebäude merken
  if (leutkirchMap && Array.isArray(leutkirchMap.buildings)) {
    leutkirchMap.buildings.forEach((b) => {
      const bId = b && (b.buildingId || b.id);
      if (bId && b.object) {
        if (!b.buildingId) b.buildingId = bId;
        state.buildingOriginalTransforms[bId] = {
          x: b.object.position.x,
          y: b.object.position.y,
          z: b.object.position.z,
          rotY: b.object.rotation.y,
          sx: b.object.scale.x,
          sy: b.object.scale.y,
          sz: b.object.scale.z
        };
        state.buildingOriginalColliders[bId] = colliders
          .filter((c) => c.__buildingId === bId)
          .map((c) => ({
            minX: c.minX,
            maxX: c.maxX,
            minZ: c.minZ,
            maxZ: c.maxZ,
            maxY: typeof c.maxY === 'number' ? c.maxY : undefined
          }));
      }
    });
  }

  // =========================================================================
  // UNDO / REDO VERLAUF (Cmd+Z / Cmd+Shift+Z bzw. Ctrl+Z / Ctrl+Shift+Z)
  // =========================================================================
  const MAX_HISTORY = 45;
  const undoStack = [];
  const redoStack = [];
  let isApplyingHistory = false;

  function captureHistorySnapshot(label = 'Aktion') {
    return {
      label,
      objects: state.objects.map((o) => ({
        type: o.type,
        x: Number(o.x.toFixed(2)),
        z: Number(o.z.toFixed(2)),
        rotYDeg: Math.round(o.rotYDeg),
        variant: o.variant
      })),
      buildingOverrides: JSON.parse(JSON.stringify(state.buildingOverrides || {})),
      roadOverrides: leutkirchMap && leutkirchMap.roadNetwork
        ? JSON.parse(JSON.stringify(leutkirchMap.roadNetwork.serializeRoads()))
        : null,
      terrainDeltas: leutkirchMap && leutkirchMap.terrain
        ? leutkirchMap.terrain.serializeDeltas()
        : []
    };
  }

  function updateUndoRedoUI() {
    if (!uiRefs) return;
    if (uiRefs.undoBtn) {
      uiRefs.undoBtn.disabled = undoStack.length === 0;
      uiRefs.undoBtn.classList.toggle('opacity-40', undoStack.length === 0);
      uiRefs.undoBtn.classList.toggle('cursor-not-allowed', undoStack.length === 0);
      uiRefs.undoBtn.title = undoStack.length > 0
        ? `Rückgängig: ${undoStack[undoStack.length - 1].label} (⌘Z)`
        : 'Nichts rückgängig zu machen (⌘Z)';
    }
    if (uiRefs.redoBtn) {
      uiRefs.redoBtn.disabled = redoStack.length === 0;
      uiRefs.redoBtn.classList.toggle('opacity-40', redoStack.length === 0);
      uiRefs.redoBtn.classList.toggle('cursor-not-allowed', redoStack.length === 0);
      uiRefs.redoBtn.title = redoStack.length > 0
        ? `Wiederherstellen: ${redoStack[redoStack.length - 1].label} (⇧⌘Z)`
        : 'Nichts wiederherzustellen (⇧⌘Z)';
    }
  }

  function pushUndoSnapshot(label = 'Änderung') {
    if (isApplyingHistory) return;
    undoStack.push(captureHistorySnapshot(label));
    if (undoStack.length > MAX_HISTORY) {
      undoStack.shift();
    }
    redoStack.length = 0;
    updateUndoRedoUI();
  }

  function restoreHistorySnapshot(snap) {
    if (!snap) return;
    isApplyingHistory = true;
    try {
      clearSelection();
      clearRoadNodeSelection();

      // 1) Terrain & Straßen/Bäche wiederherstellen
      if (leutkirchMap && leutkirchMap.terrain && Array.isArray(snap.terrainDeltas)) {
        leutkirchMap.terrain.loadDeltas(snap.terrainDeltas);
      }
      if (leutkirchMap && leutkirchMap.roadNetwork && Array.isArray(snap.roadOverrides)) {
        leutkirchMap.roadNetwork.loadSerializedRoads(snap.roadOverrides);
      }
      if (leutkirchMap && leutkirchMap.terrain && typeof leutkirchMap.terrain.updateRiverCarve === 'function' && leutkirchMap.roadNetwork && typeof leutkirchMap.roadNetwork.sampleBachCarve === 'function') {
        leutkirchMap.terrain.updateRiverCarve(leutkirchMap.roadNetwork.sampleBachCarve);
      }
      if (leutkirchMap && typeof leutkirchMap.syncToTerrain === 'function') {
        leutkirchMap.syncToTerrain();
      }

      // 2) Alle zuvor geänderten Gebäude ggf. auf Original zurücksetzen, dann Snapshot-Overrides anwenden
      const prevIds = Object.keys(state.buildingOverrides || {});
      prevIds.forEach((bId) => {
        if (!snap.buildingOverrides || !snap.buildingOverrides[bId]) {
          const orig = state.buildingOriginalTransforms[bId];
          const b = leutkirchMap && leutkirchMap.buildings
            ? leutkirchMap.buildings.find((item) => (item.buildingId || item.id) === bId)
            : null;
          if (orig && b && b.object) {
            b.object.visible = true;
            const y = getBaseY(orig.x, orig.z);
            b.object.position.set(orig.x, y, orig.z);
            b.object.rotation.y = orig.rotY;
            b.object.scale.set(orig.sx || 1, orig.sy || 1, orig.sz || 1);
            b.x = orig.x;
            b.z = orig.z;
            b.rotationY = orig.rotY;
            restoreOriginalBuildingColliders(bId);
          }
        }
      });
      state.buildingOverrides = {};
      if (snap.buildingOverrides) {
        applyBuildingOverrides(snap.buildingOverrides);
      }

      // 3) Platzierte Objekte wiederherstellen
      clearAllObjects();
      if (Array.isArray(snap.objects)) {
        snap.objects.forEach((item, idx) => {
          spawnPlacedObject({
            type: item.type,
            x: item.x,
            z: item.z,
            rotYDeg: typeof item.rotYDeg === 'number' ? item.rotYDeg : 0,
            variant: typeof item.variant === 'number' ? item.variant : idx
          });
        });
      }

      if (state.editorMode === 'roads') {
        if (state.roadDrawMode) finishRoadDrawMode(true);
        rebuildRoadHandles();
        refreshRoadUI();
      }
    } finally {
      isApplyingHistory = false;
      updateUndoRedoUI();
    }
  }

  function performUndo() {
    if (!state.isActive || undoStack.length === 0) {
      if (state.isActive) showToast('ℹ️ Nichts rückgängig zu machen');
      return false;
    }
    const prev = undoStack.pop();
    redoStack.push(captureHistorySnapshot(prev.label));
    if (redoStack.length > MAX_HISTORY) redoStack.shift();
    restoreHistorySnapshot(prev);
    showToast(`↩️ Rückgängig: ${prev.label}`);
    return true;
  }

  function performRedo() {
    if (!state.isActive || redoStack.length === 0) {
      if (state.isActive) showToast('ℹ️ Nichts wiederherzustellen');
      return false;
    }
    const next = redoStack.pop();
    undoStack.push(captureHistorySnapshot(next.label));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    restoreHistorySnapshot(next);
    showToast(`↪️ Wiederhergestellt: ${next.label}`);
    return true;
  }

  // WebAudio-Chime für Sterne
  let audioCtx = null;
  function playCollectChime() {
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.14);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    } catch (_) {}
  }

  // =========================================================================
  // 1. UI-ELEMENTE (4 MODI: NAV/OBJEKT, BAU, STRASSENBAU, 3D-TERRAIN)
  // =========================================================================
  const uiRefs = createEditorUI();

  function createEditorUI() {
    // 1a) Obere Modus-Leiste
    const topBadge = document.createElement('div');
    topBadge.id = 'map-editor-badge';
    topBadge.className =
      'hidden fixed top-3 left-1/2 -translate-x-1/2 z-30 glass-panel rounded-2xl px-3 py-2 border-amber-400/60 flex flex-wrap items-center gap-2 pointer-events-auto max-w-[96vw]';
    topBadge.innerHTML = `
      <span class="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0"></span>
      <div class="flex flex-wrap items-center gap-1 bg-slate-900/90 p-0.5 rounded-xl border border-slate-700/80">
        <button id="editor-mode-nav-top" type="button" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer">🧭 Nav / Objekt [1]</button>
        <button id="editor-mode-build-top" type="button" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer">🔨 Bauen [2]</button>
        <button id="editor-mode-roads-top" type="button" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer">🛣️ Straßen [3]</button>
        <button id="editor-mode-terrain-top" type="button" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer">🏔️ 3D-Terrain [4]</button>
      </div>
      <span id="editor-top-hint" class="text-[11px] text-slate-300 hidden xl:inline"></span>
      <div class="flex items-center gap-1 bg-slate-900/90 p-0.5 rounded-xl border border-slate-700/80">
        <button id="editor-undo-btn" type="button" title="Rückgängig (⌘Z)" class="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-200 hover:bg-slate-800 transition cursor-pointer opacity-40 cursor-not-allowed" disabled>↩</button>
        <button id="editor-redo-btn" type="button" title="Wiederherstellen (⇧⌘Z)" class="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-200 hover:bg-slate-800 transition cursor-pointer opacity-40 cursor-not-allowed" disabled>↪</button>
      </div>
      <button id="editor-xray-btn" type="button" title="Häuser durchsichtig schalten (Röntgenmodus) [V]" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-700/80">
        🦴 Röntgen [V]
      </button>
      <button id="editor-exit-btn" type="button" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] transition cursor-pointer">
        Fertig [E]
      </button>
    `;
    document.body.appendChild(topBadge);

    // 1b) Kompakte Seitenleiste links
    const sidebar = document.createElement('div');
    sidebar.id = 'map-editor-sidebar';
    sidebar.className =
      'hidden fixed top-20 left-3 sm:left-4 bottom-4 z-30 w-72 glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-3 pointer-events-auto overflow-y-auto';

    const paletteButtonsHtml = OBJECT_CATALOG.map(
      (item) => `
        <button
          type="button"
          data-tool="${item.id}"
          class="editor-tool-btn w-full text-left px-2.5 py-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 hover:bg-slate-800/90 transition flex items-center gap-2.5 cursor-pointer"
        >
          <span class="w-7 h-7 rounded-lg flex items-center justify-center text-sm shrink-0 bg-slate-800 border border-white/10">${item.icon}</span>
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${item.name}</div>
            <div class="text-[10px] text-slate-400 leading-tight truncate">${item.desc}</div>
          </div>
        </button>
      `
    ).join('');

    sidebar.innerHTML = `
      <div class="space-y-2.5">
        <!-- 4-Wege Modus-Umschalter -->
        <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/85 border border-slate-700/70">
          <button id="editor-mode-nav" type="button" class="py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer">🧭 Nav / Objekt</button>
          <button id="editor-mode-build" type="button" class="py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer">🔨 Bauen</button>
          <button id="editor-mode-roads" type="button" class="py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer">🛣️ Straßen</button>
          <button id="editor-mode-terrain" type="button" class="py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer">🏔️ 3D-Terrain</button>
        </div>

        <!-- PANEL 1: NAV / OBJEKT-TRANSFORM -->
        <div id="editor-panel-nav" class="space-y-2">
          <div id="editor-transform-box" class="hidden p-2.5 rounded-xl bg-sky-950/60 border border-sky-400/55 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div id="editor-sel-badge" class="text-[9px] uppercase tracking-wider font-extrabold text-sky-300">Ausgewählt</div>
                <div id="editor-sel-title" class="text-xs font-mono font-extrabold text-white truncate select-text">house_01</div>
                <div id="editor-sel-sub" class="text-[10px] text-slate-300 truncate">Altstadthaus</div>
              </div>
              <button id="editor-deselect-btn" type="button" title="Auswahl aufheben [Esc]" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer">&times;</button>
            </div>
            <div id="editor-sel-coords" class="text-[10px] font-mono text-slate-300 bg-slate-950/60 rounded-lg px-2 py-1">x: 0.0 · z: 0.0 · 0°</div>
            <div class="grid grid-cols-3 gap-1">
              <button id="editor-gizmo-translate" type="button" class="py-1.5 px-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer">✥ Bewegen [G]</button>
              <button id="editor-gizmo-rotate" type="button" class="py-1.5 px-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer">↻ Drehen [R]</button>
              <button id="editor-gizmo-scale" type="button" class="py-1.5 px-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer">⤢ Skal. [X]</button>
            </div>
            <div id="editor-building-scale-row" class="hidden pt-0.5 space-y-1">
              <div class="flex items-center justify-between text-[10px] text-slate-300">
                <span>Größe (Proportional)</span>
                <span id="editor-scale-val" class="font-mono font-bold text-sky-300">1.00×</span>
              </div>
              <input id="editor-scale-slider" type="range" min="0.35" max="2.50" step="0.05" value="1.00" class="w-full accent-sky-400 cursor-pointer" />
            </div>
            <div id="editor-object-actions" class="hidden pt-1">
              <button id="editor-delete-btn" type="button" class="w-full py-2 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition cursor-pointer">
                🗑️ Objekt löschen [Entf]
              </button>
            </div>
            <div id="editor-building-actions" class="hidden grid grid-cols-2 gap-1.5 pt-1">
              <button id="editor-copy-building-id" type="button" class="py-1.5 px-2 rounded-lg bg-amber-500/25 hover:bg-amber-500/45 border border-amber-400/40 text-amber-200 text-[11px] font-bold cursor-pointer">📋 ID kopieren</button>
              <button id="editor-reset-building" type="button" class="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[11px] font-bold cursor-pointer">↺ Reset Pos</button>
              <button id="editor-copy-sv-prompt" type="button" class="col-span-2 py-2 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 border border-sky-400/50 text-white text-[11px] font-extrabold transition cursor-pointer">🛰️ Street-View rekonstruieren</button>
              <button id="editor-copy-ai-prompt" type="button" class="col-span-2 py-2 px-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 border border-violet-400/50 text-white text-[11px] font-extrabold transition cursor-pointer">✨ KI-Prompt kopieren</button>
              <button id="editor-delete-building" type="button" class="col-span-2 py-1.5 px-2.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 border border-rose-400/50 text-white text-[11px] font-extrabold transition cursor-pointer">🗑️ Gebäude entfernen [Entf]</button>
            </div>
          </div>

          <div id="editor-nav-tip" class="p-2.5 rounded-xl bg-slate-900/75 border border-slate-700/70 text-[11px] text-slate-300 leading-snug space-y-1">
            <div class="font-bold text-sky-300">Navigations- &amp; Objektmodus</div>
            <div>&bull; <b>Links ziehen:</b> 3D-Kamera drehen</div>
            <div>&bull; <b>Rechts ziehen / WASD:</b> Kamera schieben</div>
            <div>&bull; <b>Klick auf Gebäude:</b> Bewegen [G], Drehen [R], Skalieren [X]</div>
            <div>&bull; <b>Shift + Klick:</b> 📍 Standort-Pin auf der Map setzen</div>
          </div>

          <!-- GEBÄUDE VIA GOOGLE STREET VIEW REKONSTRUIEREN -->
          <div class="p-2.5 rounded-xl bg-sky-950/45 border border-sky-400/45 space-y-2">
            <div class="text-[10px] uppercase tracking-wider font-extrabold text-sky-300">🛰️ Gebäude via Street View rekonstruieren</div>
            <div class="flex items-center gap-1.5">
              <input id="editor-sv-id-input" type="text" placeholder="z. B. lod2_288" class="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-slate-950/80 border border-slate-600 focus:border-sky-400 focus:outline-none text-[11px] font-mono text-white placeholder-slate-500" />
              <button id="editor-sv-open-btn" type="button" title="Google Street View öffnen" class="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-[10px] font-bold transition cursor-pointer shrink-0">🌍 Street View</button>
            </div>
            <button id="editor-sv-run-btn" type="button" class="w-full py-2 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 border border-sky-400/50 text-white text-[11px] font-extrabold transition cursor-pointer">
              🛰️ Rekonstruktions-Prompt kopieren
            </button>
            <div id="editor-sv-status" class="text-[10px] text-slate-400 leading-snug">
              Gebäude anklicken oder ID eingeben → kopiert GPS, Street-View-Link &amp; Bau-Auftrag.
            </div>
          </div>

          <!-- STANDORT-PIN FÜR BAU-ANWEISUNGEN (KREISVERKEHR, TANKSTELLE ETC.) -->
          <div class="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/45 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] uppercase tracking-wider font-extrabold text-rose-300">📍 Standort-Pin</span>
              <button id="editor-pin-mode-btn" type="button" class="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-extrabold transition cursor-pointer">
                📍 Pin setzen
              </button>
            </div>
            <div id="editor-pin-empty" class="text-[10px] text-slate-400 leading-snug">
              Klicke „Pin setzen“ oder <b>Shift + Linksklick</b> irgendwo auf der Map, um eine exakte Position zu markieren.
            </div>
            <div id="editor-pin-active" class="hidden space-y-1.5">
              <div class="flex items-center justify-between gap-1 bg-slate-950/70 rounded-lg px-2 py-1">
                <span id="editor-pin-coords" class="text-[10px] font-mono text-rose-200 select-text">X=0.0 · Z=0.0</span>
                <button id="editor-pin-clear-btn" type="button" title="Pin entfernen" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer">&times;</button>
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                <button id="editor-pin-copy-pos" type="button" class="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-[10px] font-bold transition cursor-pointer">📋 Pos kopieren</button>
                <button id="editor-pin-copy-prompt" type="button" class="py-1.5 px-2 rounded-lg bg-violet-600 hover:bg-violet-500 border border-violet-400/50 text-white text-[10px] font-extrabold transition cursor-pointer">✨ Bau-Prompt</button>
              </div>
            </div>
          </div>
        </div>

        <!-- PANEL 2: BAU-MODUS (6 ARCADE-OBJEKTE) -->
        <div id="editor-panel-build" class="hidden space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-[10px] uppercase tracking-wider text-amber-400 font-bold">Bau-Palette (Linksklick = Bauen)</span>
            <span class="text-[10px] font-mono text-sky-300">[R]: <strong id="editor-rot-val">0°</strong></span>
          </div>
          <div id="editor-palette-list" class="space-y-1">
            ${paletteButtonsHtml}
          </div>
        </div>

        <!-- PANEL 3: STRASSENBAU-MODUS -->
        <div id="editor-panel-roads" class="hidden space-y-2.5">
          <!-- NEUE EIGENSTÄNDIGE STRASSE ZEICHNEN -->
          <div class="p-2.5 rounded-xl bg-emerald-950/45 border border-emerald-400/50 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] uppercase tracking-wider font-extrabold text-emerald-300">✨ Neue Straße anlegen</span>
              <span class="text-[9px] text-emerald-200/80">unabhängig</span>
            </div>
            <input id="road-new-name-input" type="text" placeholder="Name (optional, z. B. Zufahrt Nord)" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-emerald-700/60 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 select-text" />
            <div class="grid grid-cols-3 gap-1">
              <button type="button" data-rwidth="6" class="road-new-width-btn py-1 px-1 rounded-md text-[10px] font-bold transition cursor-pointer bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-200">Schmal 6m</button>
              <button type="button" data-rwidth="9.5" class="road-new-width-btn py-1 px-1 rounded-md text-[10px] font-extrabold transition cursor-pointer bg-emerald-500 text-slate-950 border border-emerald-300">Normal 9.5m</button>
              <button type="button" data-rwidth="12" class="road-new-width-btn py-1 px-1 rounded-md text-[10px] font-bold transition cursor-pointer bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-200">Breit 12m</button>
            </div>
            <button id="road-draw-btn" type="button" class="w-full py-2 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold shadow-sm transition cursor-pointer">
              🛣️ Neue Straße zeichnen (Klick für Klick)
            </button>
            <div id="road-draw-active-box" class="hidden space-y-1.5 pt-1 border-t border-emerald-500/30">
              <div id="road-draw-status" class="text-[10px] text-emerald-200 leading-snug">
                Klick 1: Startpunkt auf der Map wählen.
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                <button id="road-draw-finish-btn" type="button" class="py-1.5 px-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[10px] font-extrabold transition cursor-pointer">
                  ✓ Fertig [Enter]
                </button>
                <button id="road-draw-cancel-btn" type="button" class="py-1.5 px-2 rounded-lg bg-rose-700/85 hover:bg-rose-600 text-white text-[10px] font-bold transition cursor-pointer">
                  ✕ Verwerfen
                </button>
              </div>
            </div>
          </div>

          <div class="p-2.5 rounded-xl bg-slate-900/80 border border-cyan-500/40 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[10px] uppercase tracking-wider font-bold text-cyan-300">Bestehende Straße bearbeiten</span>
            </div>
            <select id="road-select" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"></select>

            <div>
              <div class="flex justify-between text-[11px] text-slate-300 mb-1">
                <span id="road-width-label">Straßenbreite</span>
                <span id="road-width-val" class="font-mono font-bold text-cyan-300">11.5 m</span>
              </div>
              <input id="road-width-slider" type="range" min="3" max="18" step="0.5" value="11.5" class="w-full h-1.5 bg-slate-700 rounded-lg cursor-pointer" />
            </div>

            <div class="grid grid-cols-2 gap-1.5 pt-1">
              <button id="road-insert-toggle" type="button" class="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-[11px] font-bold transition cursor-pointer">
                ➕ Punkt setzen
              </button>
              <button id="road-delete-point-btn" type="button" class="py-1.5 px-2 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white text-[11px] font-bold transition cursor-pointer">
                🗑️ Punkt [Entf]
              </button>
            </div>

            <div class="grid grid-cols-2 gap-1.5">
              <button id="road-xray-btn" type="button" class="col-span-2 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-[11px] font-bold transition cursor-pointer">
                🦴 Häuser-Röntgen [V]
              </button>
              <button id="road-delete-custom-btn" type="button" class="hidden col-span-2 py-1.5 px-2 rounded-lg bg-rose-900/80 hover:bg-rose-800 border border-rose-500/50 text-rose-100 text-[11px] font-bold transition cursor-pointer">
                🗑️ Straße löschen
              </button>
              <button id="road-reset-all-btn" type="button" class="col-span-2 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer">
                ↺ Straßen &amp; Bäche zurücksetzen
              </button>
            </div>
          </div>

          <!-- BÄCHE & AUTOMATISCHES BACHBETT -->
          <div class="p-2.5 rounded-xl bg-sky-950/45 border border-sky-400/45 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] uppercase tracking-wider font-extrabold text-sky-300">💧 Bäche &amp; Bachbett</span>
              <button id="stream-new-btn" type="button" class="px-2 py-0.5 rounded-md bg-sky-400 hover:bg-sky-300 text-slate-950 text-[10px] font-extrabold cursor-pointer">+ Neuer Bach</button>
            </div>
            <select id="stream-select" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-sky-700/70 text-xs text-sky-100 focus:outline-none focus:border-sky-400"></select>
            <div>
              <div class="flex justify-between text-[11px] text-sky-200 mb-1">
                <span>Bachbett-Tiefe (Terrain-Absenkung)</span>
                <span id="stream-depth-val" class="font-mono font-bold text-sky-300">2.2 m</span>
              </div>
              <input id="stream-depth-slider" type="range" min="0.5" max="4.0" step="0.1" value="2.15" class="w-full h-1.5 bg-slate-700 rounded-lg cursor-pointer" />
            </div>
            <div class="text-[10px] text-sky-200/80 leading-snug">
              Verschiebe blaue Bach-Punkte oder setze neue Punkte (<b>➕</b> / <b>Shift+Klick</b>) – das 3D-Terrain senkt sich automatisch als Bachbett ab!
            </div>
          </div>

          <div class="p-2 rounded-xl bg-slate-900/65 border border-slate-700/60 text-[10px] text-slate-300 leading-snug">
            <b>Tipp:</b> Klicke einen leuchtenden Punkt an und ziehe die Pfeile, um Straßen oder Bäche live anzupassen!
          </div>
        </div>

        <!-- PANEL 4: 3D-TERRAIN-SCULPTING -->
        <div id="editor-panel-terrain" class="hidden space-y-2.5">
          <div class="p-2.5 rounded-xl bg-slate-900/80 border border-emerald-500/40 space-y-2">
            <div class="text-[10px] uppercase tracking-wider font-bold text-emerald-300">3D-Landschafts-Pinsel</div>
            <div class="grid grid-cols-2 gap-1.5">
              <button type="button" data-ttool="raise" class="terrain-tool-btn py-2 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer">⬆️ Berg / Hügel</button>
              <button type="button" data-ttool="lower" class="terrain-tool-btn py-2 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer">⬇️ Grube / Bett</button>
              <button type="button" data-ttool="smooth" class="terrain-tool-btn py-2 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer">〰️ Glätten</button>
              <button type="button" data-ttool="flatten" class="terrain-tool-btn py-2 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer">📏 Einebnen</button>
            </div>

            <div>
              <div class="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>Pinsel-Radius</span>
                <span id="terrain-radius-val" class="font-mono font-bold text-emerald-300">22 m</span>
              </div>
              <input id="terrain-radius-slider" type="range" min="8" max="55" step="1" value="22" class="w-full h-1.5 bg-slate-700 rounded-lg cursor-pointer" />
            </div>

            <div>
              <div class="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>Stärke</span>
                <span id="terrain-strength-val" class="font-mono font-bold text-emerald-300">12</span>
              </div>
              <input id="terrain-strength-slider" type="range" min="3" max="26" step="1" value="12" class="w-full h-1.5 bg-slate-700 rounded-lg cursor-pointer" />
            </div>

            <button id="terrain-reset-btn" type="button" class="w-full py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer">
              ↺ Terrain zurücksetzen (inkl. Wilhelmshöhe &amp; Bachbett)
            </button>
          </div>

          <div class="p-2 rounded-xl bg-slate-900/65 border border-slate-700/60 text-[10px] text-slate-300 leading-snug">
            <b>Linksklick halten &amp; ziehen</b> formt das 3D-Gelände live. Straßen, Häuser &amp; Fahrphysik passen sich sofort an! Rechts-Ziehen schiebt die Kamera.
          </div>
        </div>
      </div>

      <!-- Speichern & Laden (JSON – speichert Objekte, Gebäude, Straßen & 3D-Terrain!) -->
      <div class="space-y-1.5 pt-2 border-t border-slate-700/60">
        <div class="flex items-center justify-between text-[11px] text-slate-400">
          <span>Platzierte Objekte</span>
          <span id="editor-object-count" class="font-mono font-bold text-white">0</span>
        </div>
        <div class="grid grid-cols-2 gap-1.5">
          <button id="editor-export-btn" type="button" class="py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition cursor-pointer">
            💾 Export JSON
          </button>
          <button id="editor-import-btn" type="button" class="py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-[11px] font-bold transition cursor-pointer">
            📂 Import JSON
          </button>
        </div>
        <input id="editor-import-input" type="file" accept=".json,application/json" class="hidden" />
      </div>
    `;
    document.body.appendChild(sidebar);

    // 1c) Sammel-Stern-Zähler oben rechts
    const counterPill = document.createElement('div');
    counterPill.id = 'collectible-counter-hud';
    const topRightStack = document.getElementById('hud-top-right');
    counterPill.className = topRightStack
      ? 'hidden glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-2.5 pointer-events-auto border-amber-400/40'
      : 'hidden fixed top-[118px] right-3 sm:right-4 z-20 glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-2.5 pointer-events-auto border-amber-400/40';
    counterPill.innerHTML = `
      <span class="text-base leading-none">⭐</span>
      <div>
        <div class="text-[9px] uppercase tracking-wider text-amber-300 font-bold leading-none">Sterne</div>
        <div id="collectible-counter-val" class="text-sm font-extrabold text-white tabular-nums leading-tight">0 / 0</div>
      </div>
      <button id="collectible-reset-btn" type="button" title="Sterne zurücksetzen" class="ml-1 px-1.5 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-300 cursor-pointer">↻</button>
    `;
    if (topRightStack) topRightStack.appendChild(counterPill);
    else document.body.appendChild(counterPill);

    // 1d) Schwebender Tooltip
    const buildingTooltip = document.createElement('div');
    buildingTooltip.id = 'editor-building-tooltip';
    buildingTooltip.className =
      'hidden fixed z-40 pointer-events-none px-2.5 py-1 rounded-lg bg-slate-950/90 border border-amber-400/60 text-[11px] font-mono font-bold text-amber-200 shadow-lg whitespace-nowrap';
    document.body.appendChild(buildingTooltip);

    // --- Event-Bindings ---
    topBadge.querySelector('#editor-exit-btn').addEventListener('click', () => toggleEditor(false));
    const xrayTopBtn = topBadge.querySelector('#editor-xray-btn');
    const xrayRoadBtn = sidebar.querySelector('#road-xray-btn');
    xrayTopBtn.addEventListener('click', () => setBuildingsXray(!state.xrayBuildings));
    xrayRoadBtn.addEventListener('click', () => setBuildingsXray(!state.xrayBuildings));
    const undoBtn = topBadge.querySelector('#editor-undo-btn');
    const redoBtn = topBadge.querySelector('#editor-redo-btn');
    undoBtn.addEventListener('click', performUndo);
    redoBtn.addEventListener('click', performRedo);
    topBadge.querySelector('#editor-mode-nav-top').addEventListener('click', () => setEditorMode('navigate'));
    topBadge.querySelector('#editor-mode-build-top').addEventListener('click', () => setEditorMode('build'));
    topBadge.querySelector('#editor-mode-roads-top').addEventListener('click', () => setEditorMode('roads'));
    topBadge.querySelector('#editor-mode-terrain-top').addEventListener('click', () => setEditorMode('terrain'));

    sidebar.querySelector('#editor-mode-nav').addEventListener('click', () => setEditorMode('navigate'));
    sidebar.querySelector('#editor-mode-build').addEventListener('click', () => setEditorMode('build'));
    sidebar.querySelector('#editor-mode-roads').addEventListener('click', () => setEditorMode('roads'));
    sidebar.querySelector('#editor-mode-terrain').addEventListener('click', () => setEditorMode('terrain'));

    sidebar.querySelector('#editor-deselect-btn').addEventListener('click', clearSelection);
    sidebar.querySelector('#editor-gizmo-translate').addEventListener('click', () => setTransformMode('translate'));
    sidebar.querySelector('#editor-gizmo-rotate').addEventListener('click', () => setTransformMode('rotate'));
    sidebar.querySelector('#editor-gizmo-scale').addEventListener('click', () => setTransformMode('scale'));
    sidebar.querySelector('#editor-delete-btn').addEventListener('click', deleteSelectedObject);

    const scaleSlider = sidebar.querySelector('#editor-scale-slider');
    scaleSlider.addEventListener('pointerdown', () => {
      if (inspectedBuilding && inspectedBuildingRoot) {
        pushUndoSnapshot('Gebäude skaliert');
      }
    });
    scaleSlider.addEventListener('input', (e) => {
      if (!inspectedBuilding || !inspectedBuildingRoot) return;
      const val = THREE.MathUtils.clamp(parseFloat(e.target.value) || 1, 0.25, 4.0);
      inspectedBuildingRoot.scale.set(val, val, val);
      const nx = inspectedBuildingRoot.position.x;
      const nz = inspectedBuildingRoot.position.z;
      const deg = normalizeDeg(inspectedBuildingRoot.rotation.y);
      state.buildingOverrides[inspectedBuilding.buildingId] = {
        x: Number(nx.toFixed(2)),
        z: Number(nz.toFixed(2)),
        rotYDeg: deg,
        sx: Number(val.toFixed(2)),
        sy: Number(val.toFixed(2)),
        sz: Number(val.toFixed(2))
      };
      syncBuildingCollider(inspectedBuilding.buildingId, inspectedBuildingRoot);
      if (buildingBoxHelper) buildingBoxHelper.update();
      updateSelectionCoordsUI(nx, nz, deg, inspectedBuildingRoot.scale);
      sidebar.querySelector('#editor-scale-val').textContent = `${val.toFixed(2)}×`;
    });

    sidebar.querySelector('#editor-copy-building-id').addEventListener('click', () => {
      if (!inspectedBuilding) return;
      const ta = document.createElement('textarea');
      ta.value = inspectedBuilding.buildingId;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        showToast(`📋 Gebäude-ID "${inspectedBuilding.buildingId}" kopiert!`);
      } catch (_) {
        showToast(`ID: ${inspectedBuilding.buildingId}`);
      }
      document.body.removeChild(ta);
    });
    sidebar.querySelector('#editor-reset-building').addEventListener('click', resetInspectedBuilding);
    sidebar.querySelector('#editor-delete-building').addEventListener('click', deleteInspectedBuilding);

    const copyAiPromptBtn = sidebar.querySelector('#editor-copy-ai-prompt');
    const copySvPromptBtn = sidebar.querySelector('#editor-copy-sv-prompt');
    const svIdInput = sidebar.querySelector('#editor-sv-id-input');
    const svOpenBtn = sidebar.querySelector('#editor-sv-open-btn');
    const svRunBtn = sidebar.querySelector('#editor-sv-run-btn');
    const svStatusEl = sidebar.querySelector('#editor-sv-status');

    // UTM 32N (EPSG:25832) -> WGS84 GPS für Google Street View Links
    function worldXZToLatLon(wx, wz) {
      const CENTER_E = 576500.0;
      const CENTER_N = 5297375.0;
      const E = CENTER_E + wx;
      const N = CENTER_N - wz;
      const a = 6378137.0;
      const fEll = 1 / 298.257223563;
      const e2 = fEll * (2 - fEll);
      const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
      const k0 = 0.9996;
      const xUtm = E - 500000.0;
      const M = N / k0;
      const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * Math.pow(e2, 3) / 256));
      const phi1 = mu
        + (3 * e1 / 2 - 27 * Math.pow(e1, 3) / 32) * Math.sin(2 * mu)
        + (21 * e1 * e1 / 16 - 55 * Math.pow(e1, 4) / 32) * Math.sin(4 * mu)
        + (151 * Math.pow(e1, 3) / 96) * Math.sin(6 * mu)
        + (1097 * Math.pow(e1, 4) / 512) * Math.sin(8 * mu);
      const ep2 = e2 / (1 - e2);
      const sinP = Math.sin(phi1);
      const cosP = Math.cos(phi1);
      const tanP = Math.tan(phi1);
      const N1 = a / Math.sqrt(1 - e2 * sinP * sinP);
      const T1 = tanP * tanP;
      const C1 = ep2 * cosP * cosP;
      const R1 = a * (1 - e2) / Math.pow(1 - e2 * sinP * sinP, 1.5);
      const D = xUtm / (N1 * k0);
      const latRad = phi1 - (N1 * tanP / R1) * (
        D * D / 2
        - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * Math.pow(D, 4) / 24
        + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * Math.pow(D, 6) / 720
      );
      const lonRad = (9.0 * Math.PI / 180) + (
        D
        - (1 + 2 * T1 + C1) * Math.pow(D, 3) / 6
        + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * Math.pow(D, 5) / 120
      ) / cosP;
      const lat = (latRad * 180) / Math.PI;
      const lon = (lonRad * 180) / Math.PI;
      return {
        lat,
        lon,
        streetViewUrl: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lon.toFixed(6)}`
      };
    }

    function findBuildingById(rawId) {
      const q = String(rawId || '').trim().toLowerCase();
      if (!q || !leutkirchMap || !Array.isArray(leutkirchMap.buildings)) return null;
      return leutkirchMap.buildings.find((b) => {
        const bid = String((b && (b.buildingId || b.id)) || '').toLowerCase();
        return bid === q;
      }) || null;
    }

    function buildStreetViewPrompt(entry) {
      const root = entry.object;
      const id = entry.buildingId || entry.id;
      const name = entry.buildingName || entry.name || id;
      const x = root.position.x.toFixed(1);
      const z = root.position.z.toFixed(1);
      const rot = normalizeDeg(root.rotation.y);
      const sx = root.scale.x.toFixed(2);
      const sy = root.scale.y.toFixed(2);
      const sz = root.scale.z.toFixed(2);
      const gps = worldXZToLatLon(root.position.x, root.position.z);
      return {
        gps,
        text: `Rekonstruiere das Gebäude "${id}" (${name}) anhand von Google Street View als individuelles Low-Poly-Modell in src/map/customBuildings.js (inkl. Ersatz in lod2Loader.js & Collider-Update). Position: X=${x}, Z=${z}, Rotation: ${rot}°, Skalierung: [${sx}, ${sy}, ${sz}]. GPS: ${gps.lat.toFixed(6)}, ${gps.lon.toFixed(6)} — Street View: ${gps.streetViewUrl} . Stil: matte Materialien, dezente EdgesGeometry-Kanten, passend zu Spielzeug-Leutkirch.`
      };
    }

    function triggerStreetViewCopy(rawId, btn, defaultLabel) {
      const entry = findBuildingById(rawId);
      if (!entry || !entry.object) {
        svStatusEl.textContent = rawId ? `⚠️ ID "${rawId}" nicht gefunden.` : '⚠️ Bitte zuerst eine Gebäude-ID eingeben.';
        svStatusEl.className = 'text-[10px] text-rose-300 leading-snug';
        showToast(rawId ? `⚠️ Gebäude-ID "${rawId}" nicht gefunden` : '⚠️ Bitte zuerst eine Gebäude-ID eingeben');
        return;
      }
      const { gps, text } = buildStreetViewPrompt(entry);
      const bId = entry.buildingId || entry.id;
      svIdInput.value = bId;
      svStatusEl.textContent = `✓ ${bId} (${entry.buildingName || entry.name || ''}) · ${gps.lat.toFixed(5)}, ${gps.lon.toFixed(5)}`;
      svStatusEl.className = 'text-[10px] text-emerald-300 leading-snug';

      copyTextWithFeedback(text, btn, 'Street-View-Prompt ✓');
      if (btn !== svRunBtn) {
        btn.classList.remove('bg-sky-600', 'hover:bg-sky-500');
        btn.classList.add('bg-emerald-600', 'hover:bg-emerald-500');
        setTimeout(() => {
          btn.textContent = defaultLabel;
          btn.classList.remove('bg-emerald-600', 'hover:bg-emerald-500');
          btn.classList.add('bg-sky-600', 'hover:bg-sky-500');
        }, 2000);
      }
      showToast(`🛰️ Street-View-Auftrag für "${bId}" kopiert!`);
    }

    copySvPromptBtn.addEventListener('click', () => {
      if (!inspectedBuilding) return;
      triggerStreetViewCopy(inspectedBuilding.buildingId || inspectedBuilding.id, copySvPromptBtn, '🛰️ Street-View rekonstruieren');
    });

    svRunBtn.addEventListener('click', () => {
      triggerStreetViewCopy(svIdInput.value, svRunBtn, '🛰️ Rekonstruktions-Prompt kopieren');
    });

    svIdInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerStreetViewCopy(svIdInput.value, svRunBtn, '🛰️ Rekonstruktions-Prompt kopieren');
      }
    });

    svOpenBtn.addEventListener('click', () => {
      const targetId = svIdInput.value.trim() || (inspectedBuilding ? (inspectedBuilding.buildingId || inspectedBuilding.id) : '');
      const entry = findBuildingById(targetId);
      if (!entry || !entry.object) {
        svStatusEl.textContent = targetId ? `⚠️ ID "${targetId}" nicht gefunden.` : '⚠️ Bitte Gebäude anklicken oder ID eingeben.';
        svStatusEl.className = 'text-[10px] text-rose-300 leading-snug';
        showToast('⚠️ Gebäude-ID nicht gefunden');
        return;
      }
      const gps = worldXZToLatLon(entry.object.position.x, entry.object.position.z);
      svStatusEl.textContent = `🌍 Öffne Street View für ${entry.buildingId || entry.id}`;
      svStatusEl.className = 'text-[10px] text-sky-300 leading-snug';
      window.open(gps.streetViewUrl, '_blank', 'noopener,noreferrer');
    });

    // Standort-Pin Event-Bindings
    const pinModeBtn = sidebar.querySelector('#editor-pin-mode-btn');
    const pinEmptyEl = sidebar.querySelector('#editor-pin-empty');
    const pinActiveEl = sidebar.querySelector('#editor-pin-active');
    const pinCoordsEl = sidebar.querySelector('#editor-pin-coords');
    const pinCopyPosBtn = sidebar.querySelector('#editor-pin-copy-pos');
    const pinCopyPromptBtn = sidebar.querySelector('#editor-pin-copy-prompt');

    function copyTextWithFeedback(text, btn, doneLabel) {
      const finish = () => {
        const orig = btn.dataset.origLabel || btn.textContent;
        btn.dataset.origLabel = orig;
        btn.textContent = doneLabel;
        setTimeout(() => { btn.textContent = orig; }, 2000);
      };
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(finish).catch(() => {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch (_) {}
          document.body.removeChild(ta);
          finish();
        });
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (_) {}
        document.body.removeChild(ta);
        finish();
      }
    }

    pinModeBtn.addEventListener('click', () => {
      pinDropMode = !pinDropMode;
      refreshPinUI();
      if (pinDropMode) {
        showToast('📍 Klicke jetzt irgendwo auf die Map, um den Standort-Pin zu setzen');
      }
    });

    sidebar.querySelector('#editor-pin-clear-btn').addEventListener('click', () => {
      mapPinData = null;
      mapPinGroup.visible = false;
      pinDropMode = false;
      refreshPinUI();
      showToast('📍 Standort-Pin entfernt');
    });

    pinCopyPosBtn.addEventListener('click', () => {
      if (!mapPinData) return;
      const txt = `Position (X=${mapPinData.x.toFixed(1)}, Z=${mapPinData.z.toFixed(1)}, Höhe=${mapPinData.y.toFixed(1)}m)`;
      copyTextWithFeedback(txt, pinCopyPosBtn, 'Kopiert ✓');
      showToast(`📋 ${txt} kopiert!`);
    });

    pinCopyPromptBtn.addEventListener('click', () => {
      if (!mapPinData) return;
      const txt = `An der markierten Position (X=${mapPinData.x.toFixed(1)}, Z=${mapPinData.z.toFixed(1)}, Höhe=${mapPinData.y.toFixed(1)}m): [HIER BESCHREIBEN, was dort gebaut, gespawnt oder geändert werden soll].`;
      copyTextWithFeedback(txt, pinCopyPromptBtn, 'Prompt ✓');
      showToast('✨ Positions-Prompt kopiert!');
    });
    let copyAiPromptTimer = null;
    copyAiPromptBtn.addEventListener('click', () => {
      if (!inspectedBuilding || !inspectedBuildingRoot) return;
      const id = inspectedBuilding.buildingId;
      const x = inspectedBuildingRoot.position.x.toFixed(1);
      const z = inspectedBuildingRoot.position.z.toFixed(1);
      const rot = normalizeDeg(inspectedBuildingRoot.rotation.y);
      const sx = inspectedBuildingRoot.scale.x.toFixed(2);
      const sy = inspectedBuildingRoot.scale.y.toFixed(2);
      const sz = inspectedBuildingRoot.scale.z.toFixed(2);

      const promptText = `Ersetze das Gebäude mit der ID "${id}" (Position: X=${x}, Z=${z}, Rotation: ${rot}°, Skalierung: [${sx}, ${sy}, ${sz}]) dauerhaft im Code durch ein individuelles Low-Poly-Modell nach den angehängten Fotos (Bild 1 = Straßenseite). Stil: matte Materialien, dezente EdgesGeometry-Kanten, passend zu Spielzeug-Leutkirch. AABB-Kollision bitte passend zur neuen Form aktualisieren.`;

      const showCopiedFeedback = () => {
        copyAiPromptBtn.textContent = 'Prompt kopiert ✓';
        copyAiPromptBtn.classList.remove('bg-violet-600', 'hover:bg-violet-500');
        copyAiPromptBtn.classList.add('bg-emerald-600', 'hover:bg-emerald-500');
        showToast('Prompt kopiert ✓');
        clearTimeout(copyAiPromptTimer);
        copyAiPromptTimer = setTimeout(() => {
          copyAiPromptBtn.textContent = '✨ KI-Prompt kopieren';
          copyAiPromptBtn.classList.remove('bg-emerald-600', 'hover:bg-emerald-500');
          copyAiPromptBtn.classList.add('bg-violet-600', 'hover:bg-violet-500');
        }, 2000);
      };

      const fallbackCopy = () => {
        const ta = document.createElement('textarea');
        ta.value = promptText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          showCopiedFeedback();
        } catch (_) {
          showToast('⚠️ Kopieren fehlgeschlagen.');
        }
        document.body.removeChild(ta);
      };

      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(promptText).then(showCopiedFeedback).catch(fallbackCopy);
      } else {
        fallbackCopy();
      }
    });

    sidebar.querySelectorAll('.editor-tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setTool(btn.dataset.tool);
        setEditorMode('build');
      });
    });

    // Straßenbau-Controls
    const roadNewNameInput = sidebar.querySelector('#road-new-name-input');
    const roadDrawBtn = sidebar.querySelector('#road-draw-btn');
    const roadDrawActiveBox = sidebar.querySelector('#road-draw-active-box');
    const roadDrawStatus = sidebar.querySelector('#road-draw-status');
    const roadDrawFinishBtn = sidebar.querySelector('#road-draw-finish-btn');
    const roadDrawCancelBtn = sidebar.querySelector('#road-draw-cancel-btn');

    sidebar.querySelectorAll('.road-new-width-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = parseFloat(btn.dataset.rwidth);
        if (!Number.isFinite(w)) return;
        state.roadDrawWidth = w;
        if (state.roadDrawMode && state.roadDrawRoadId && leutkirchMap && leutkirchMap.roadNetwork) {
          const cur = leutkirchMap.roadNetwork.getRoadDef(state.roadDrawRoadId);
          if (cur) {
            cur.width = w;
            leutkirchMap.roadNetwork.rebuild();
          }
        }
        refreshRoadUI();
      });
    });

    roadNewNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        roadNewNameInput.blur();
        if (!state.roadDrawMode) startRoadDrawMode();
      }
    });

    roadDrawBtn.addEventListener('click', () => {
      if (state.roadDrawMode) {
        finishRoadDrawMode();
      } else {
        startRoadDrawMode();
      }
    });
    roadDrawFinishBtn.addEventListener('click', () => finishRoadDrawMode());
    roadDrawCancelBtn.addEventListener('click', () => cancelRoadDrawMode());

    const roadSelect = sidebar.querySelector('#road-select');
    roadSelect.addEventListener('change', (e) => {
      if (state.roadDrawMode) finishRoadDrawMode(true);
      state.activeRoadId = e.target.value;
      clearRoadNodeSelection();
      rebuildRoadHandles();
      refreshRoadUI();
    });

    const roadWidthSlider = sidebar.querySelector('#road-width-slider');
    roadWidthSlider.addEventListener('pointerdown', () => {
      pushUndoSnapshot('Breite angepasst');
    });
    roadWidthSlider.addEventListener('input', (e) => {
      const def = leutkirchMap && leutkirchMap.roadNetwork.getRoadDef(state.activeRoadId);
      if (!def) return;
      def.width = parseFloat(e.target.value);
      sidebar.querySelector('#road-width-val').textContent = `${def.width.toFixed(1)} m`;
      leutkirchMap.roadNetwork.rebuild();
      if (def.isWater) {
        syncStreamsToTerrain();
      }
    });

    const streamSelect = sidebar.querySelector('#stream-select');
    streamSelect.addEventListener('change', (e) => {
      if (!e.target.value) return;
      if (state.roadDrawMode) finishRoadDrawMode(true);
      state.activeRoadId = e.target.value;
      clearRoadNodeSelection();
      rebuildRoadHandles();
      refreshRoadUI();
    });

    const streamDepthSlider = sidebar.querySelector('#stream-depth-slider');
    streamDepthSlider.addEventListener('pointerdown', () => {
      pushUndoSnapshot('Bachbett-Tiefe');
    });
    streamDepthSlider.addEventListener('input', (e) => {
      if (!leutkirchMap || !leutkirchMap.roadNetwork) return;
      let def = leutkirchMap.roadNetwork.getRoadDef(state.activeRoadId);
      if (!def || !def.isWater) {
        def = leutkirchMap.roadNetwork.getRoadDef(streamSelect.value);
      }
      if (!def || !def.isWater) return;
      state.activeRoadId = def.id;
      def.carveDepth = parseFloat(e.target.value);
      sidebar.querySelector('#stream-depth-val').textContent = `${def.carveDepth.toFixed(1)} m`;
      leutkirchMap.roadNetwork.rebuild();
      syncStreamsToTerrain();
    });

    sidebar.querySelector('#stream-new-btn').addEventListener('click', () => {
      if (!leutkirchMap || !leutkirchMap.roadNetwork) return;
      pushUndoSnapshot('Neuer Bach');
      const def = leutkirchMap.roadNetwork.addCustomStream(orbitControls.target.x, orbitControls.target.z);
      state.activeRoadId = def.id;
      clearRoadNodeSelection();
      syncStreamsToTerrain();
      refreshRoadUI();
      showToast(`💧 "${def.name}" erstellt – Terrain wurde automatisch als Bachbett abgesenkt!`);
    });

    sidebar.querySelector('#road-insert-toggle').addEventListener('click', () => {
      if (state.roadDrawMode) finishRoadDrawMode(true);
      state.roadInsertMode = !state.roadInsertMode;
      applyOrbitMouseButtons();
      refreshRoadUI();
      if (state.roadInsertMode) {
        showToast('➕ Klicke auf den Boden/Berg, um einen neuen Straßenpunkt einzufügen');
      }
    });

    sidebar.querySelector('#road-delete-point-btn').addEventListener('click', deleteSelectedRoadPoint);

    sidebar.querySelector('#road-delete-custom-btn').addEventListener('click', () => {
      if (!leutkirchMap || !leutkirchMap.roadNetwork) return;
      if (state.roadDrawMode) finishRoadDrawMode(true);
      const curDef = leutkirchMap.roadNetwork.getRoadDef(state.activeRoadId);
      if (!curDef) return;
      const removedName = curDef.name;
      const wasWater = Boolean(curDef.isWater);
      const wasRing = curDef.id === 'altstadtring' || curDef.id === 'ring';
      pushUndoSnapshot(wasWater ? 'Bach gelöscht' : 'Straße gelöscht');
      const removeFn = leutkirchMap.roadNetwork.removeRoad || leutkirchMap.roadNetwork.removeCustomRoad;
      if (removeFn(state.activeRoadId)) {
        const defs = leutkirchMap.roadNetwork.getRoadDefs();
        state.activeRoadId = defs.length > 0 ? defs[0].id : '';
        clearRoadNodeSelection();
        if (wasWater || wasRing) {
          syncStreamsToTerrain();
        } else {
          rebuildRoadHandles();
        }
        refreshRoadUI();
        showToast(`🗑️ "${removedName}" gelöscht (⌘Z = Rückgängig · 💾 Export JSON zum Sichern)`);
      } else {
        undoStack.pop();
        updateUndoRedoUI();
      }
    });

    sidebar.querySelector('#road-reset-all-btn').addEventListener('click', () => {
      if (!leutkirchMap || !leutkirchMap.roadNetwork) return;
      if (state.roadDrawMode) cancelRoadDrawMode(true);
      pushUndoSnapshot('Straßen & Bäche zurückgesetzt');
      leutkirchMap.roadNetwork.resetRoadsToDefault();
      state.activeRoadId = 'wilhelmshoehe';
      clearRoadNodeSelection();
      syncStreamsToTerrain();
      refreshRoadUI();
      showToast('↺ Alle Straßen & Bäche auf Standard zurückgesetzt');
    });

    // 3D-Terrain-Controls
    sidebar.querySelectorAll('.terrain-tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.terrainTool = btn.dataset.ttool;
        refreshTerrainUI();
      });
    });

    sidebar.querySelector('#terrain-radius-slider').addEventListener('input', (e) => {
      state.terrainRadius = parseFloat(e.target.value);
      sidebar.querySelector('#terrain-radius-val').textContent = `${state.terrainRadius} m`;
    });

    sidebar.querySelector('#terrain-strength-slider').addEventListener('input', (e) => {
      state.terrainStrength = parseFloat(e.target.value);
      sidebar.querySelector('#terrain-strength-val').textContent = `${state.terrainStrength}`;
    });

    sidebar.querySelector('#terrain-reset-btn').addEventListener('click', () => {
      if (!leutkirchMap || !leutkirchMap.terrain) return;
      pushUndoSnapshot('3D-Terrain zurückgesetzt');
      leutkirchMap.terrain.resetTerrain();
      leutkirchMap.syncToTerrain();
      resnapPlacedObjectsToTerrain();
      if (state.editorMode === 'roads') rebuildRoadHandles();
      showToast('↺ 3D-Terrain auf Standard zurückgesetzt');
    });

    // JSON Export / Import
    sidebar.querySelector('#editor-export-btn').addEventListener('click', exportMapJson);
    const importInput = sidebar.querySelector('#editor-import-input');
    sidebar.querySelector('#editor-import-btn').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          pushUndoSnapshot('JSON-Import');
          importMapData(JSON.parse(String(reader.result || '{}')), true);
        } catch (err) {
          console.error('JSON-Import fehlgeschlagen:', err);
          showToast('❌ Ungültige JSON-Datei.');
        }
      };
      reader.readAsText(file);
      importInput.value = '';
    });

    counterPill.querySelector('#collectible-reset-btn').addEventListener('click', resetCollectibles);

    return {
      topBadge,
      xrayTopBtn,
      xrayRoadBtn,
      undoBtn,
      redoBtn,
      topHint: topBadge.querySelector('#editor-top-hint'),
      modeButtonsTop: {
        navigate: topBadge.querySelector('#editor-mode-nav-top'),
        build: topBadge.querySelector('#editor-mode-build-top'),
        roads: topBadge.querySelector('#editor-mode-roads-top'),
        terrain: topBadge.querySelector('#editor-mode-terrain-top')
      },
      sidebar,
      modeButtonsSide: {
        navigate: sidebar.querySelector('#editor-mode-nav'),
        build: sidebar.querySelector('#editor-mode-build'),
        roads: sidebar.querySelector('#editor-mode-roads'),
        terrain: sidebar.querySelector('#editor-mode-terrain')
      },
      panels: {
        navigate: sidebar.querySelector('#editor-panel-nav'),
        build: sidebar.querySelector('#editor-panel-build'),
        roads: sidebar.querySelector('#editor-panel-roads'),
        terrain: sidebar.querySelector('#editor-panel-terrain')
      },
      navTip: sidebar.querySelector('#editor-nav-tip'),
      transformBox: sidebar.querySelector('#editor-transform-box'),
      selBadge: sidebar.querySelector('#editor-sel-badge'),
      selTitle: sidebar.querySelector('#editor-sel-title'),
      selSub: sidebar.querySelector('#editor-sel-sub'),
      selCoords: sidebar.querySelector('#editor-sel-coords'),
      gizmoTranslateBtn: sidebar.querySelector('#editor-gizmo-translate'),
      gizmoRotateBtn: sidebar.querySelector('#editor-gizmo-rotate'),
      gizmoScaleBtn: sidebar.querySelector('#editor-gizmo-scale'),
      buildingScaleRow: sidebar.querySelector('#editor-building-scale-row'),
      scaleSlider,
      scaleVal: sidebar.querySelector('#editor-scale-val'),
      pinModeBtn,
      pinEmptyEl,
      pinActiveEl,
      pinCoordsEl,
      svIdInput,
      svStatusEl,
      objectActions: sidebar.querySelector('#editor-object-actions'),
      buildingActions: sidebar.querySelector('#editor-building-actions'),
      rotVal: sidebar.querySelector('#editor-rot-val'),
      roadSelect,
      roadNewNameInput,
      roadDrawBtn,
      roadDrawActiveBox,
      roadDrawStatus,
      roadDrawFinishBtn,
      roadDrawCancelBtn,
      roadWidthLabel: sidebar.querySelector('#road-width-label'),
      roadWidthSlider,
      roadWidthVal: sidebar.querySelector('#road-width-val'),
      roadInsertToggle: sidebar.querySelector('#road-insert-toggle'),
      roadDeleteCustomBtn: sidebar.querySelector('#road-delete-custom-btn'),
      roadResetAllBtn: sidebar.querySelector('#road-reset-all-btn'),
      streamSelect,
      streamDepthSlider,
      streamDepthVal: sidebar.querySelector('#stream-depth-val'),
      objectCount: sidebar.querySelector('#editor-object-count'),
      buildingTooltip,
      counterPill,
      counterVal: counterPill.querySelector('#collectible-counter-val')
    };
  }

  // =========================================================================
  // 2. STRASSENBAU-HANDLES (3D-SPLINE-STÜTZPUNKTE)
  // =========================================================================
  const nodeGeoActive = new THREE.SphereGeometry(1.35, 14, 12);
  const nodeGeoOther = new THREE.SphereGeometry(0.9, 10, 8);
  const nodeMatActive = new THREE.MeshBasicMaterial({ color: '#22D3EE' });
  const nodeMatWaterActive = new THREE.MeshBasicMaterial({ color: '#38BDF8' });
  const nodeMatWaterOther = new THREE.MeshBasicMaterial({ color: '#60A5FA', transparent: true, opacity: 0.72 });
  const nodeMatSelected = new THREE.MeshBasicMaterial({ color: '#FACC15' });
  const nodeMatOther = new THREE.MeshBasicMaterial({ color: '#E2E8F0', transparent: true, opacity: 0.55 });

  // Röntgenmodus (X-Ray): Häuser halbtransparent + Kantenlinien sichtbar, Straßen-Knoten darunter voll klickbar
  const xrayMeshMatCache = new WeakMap();
  const xrayEdgeLineMat = new THREE.LineBasicMaterial({
    color: '#CBD5E1',
    transparent: true,
    opacity: 0.45,
    depthWrite: false
  });

  function getXrayMeshMaterial(origMat) {
    if (!origMat) return origMat;
    if (Array.isArray(origMat)) return origMat.map((m) => getXrayMeshMaterial(m));
    let cached = xrayMeshMatCache.get(origMat);
    if (!cached) {
      cached = origMat.clone();
      cached.transparent = true;
      cached.opacity = 0.14;
      cached.depthWrite = false;
      cached.side = THREE.DoubleSide;
      cached.needsUpdate = true;
      xrayMeshMatCache.set(origMat, cached);
    }
    return cached;
  }

  function refreshXrayUI() {
    if (!uiRefs) return;
    const on = Boolean(state.xrayBuildings);
    if (uiRefs.xrayTopBtn) {
      uiRefs.xrayTopBtn.className = on
        ? 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer bg-cyan-400 text-slate-950 border border-cyan-300 shadow-sm'
        : 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-700/80';
      uiRefs.xrayTopBtn.textContent = on ? '🦴 Röntgen AN [V]' : '🦴 Röntgen [V]';
    }
    if (uiRefs.xrayRoadBtn) {
      uiRefs.xrayRoadBtn.className = on
        ? 'col-span-2 py-1.5 px-2 rounded-lg bg-cyan-400 text-slate-950 border border-cyan-300 text-[11px] font-extrabold transition cursor-pointer'
        : 'col-span-2 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-[11px] font-bold transition cursor-pointer';
      uiRefs.xrayRoadBtn.textContent = on ? '🦴 Häuser-Röntgen AN [V]' : '🦴 Häuser-Röntgen [V]';
    }
  }

  function setBuildingsXray(enabled, silent = false) {
    const next = Boolean(enabled);
    if (next && leutkirchMap && typeof leutkirchMap.resetCameraOcclusion === 'function') {
      leutkirchMap.resetCameraOcclusion();
    }
    state.xrayBuildings = next;

    if (leutkirchMap && Array.isArray(leutkirchMap.buildings)) {
      leutkirchMap.buildings.forEach((b) => {
        if (!b || !b.object) return;
        const bId = b.buildingId || b.id || '';
        if (bId === 'hero_gaensbuehl') return;
        b.object.traverse((child) => {
          if (child.isMesh) {
            if (next) {
              if (!child.userData.__origXrayMat) {
                child.userData.__origXrayMat = child.material;
              }
              child.material = getXrayMeshMaterial(child.userData.__origXrayMat);
            } else if (child.userData.__origXrayMat) {
              child.material = child.userData.__origXrayMat;
              delete child.userData.__origXrayMat;
            }
          } else if (child.isLine || child.isLineSegments) {
            if (next) {
              if (!child.userData.__origXrayLineMat) {
                child.userData.__origXrayLineMat = child.material;
              }
              child.material = xrayEdgeLineMat;
            } else if (child.userData.__origXrayLineMat) {
              child.material = child.userData.__origXrayLineMat;
              delete child.userData.__origXrayLineMat;
            }
          }
        });
      });
    }

    // Straßen- & Bach-Stützpunkte im Röntgenmodus immer klar über den Häusern rendern
    [nodeMatActive, nodeMatWaterActive, nodeMatSelected, nodeMatOther, nodeMatWaterOther].forEach((m) => {
      m.depthTest = !next;
      m.needsUpdate = true;
    });
    roadHandlesGroup.children.forEach((ch) => {
      if (ch.isMesh) {
        ch.renderOrder = next ? 999 : 0;
      } else if (ch.isLine) {
        ch.renderOrder = next ? 998 : 0;
        if (ch.material) {
          ch.material.depthTest = !next;
          ch.material.needsUpdate = true;
        }
      }
    });

    refreshXrayUI();
    if (!silent) {
      showToast(
        next
          ? '🦴 Röntgenmodus AN – Knotenpunkte unter Gebäuden sichtbar & klickbar [V]'
          : '🏠 Röntgenmodus AUS – Gebäude wieder solide'
      );
    }
  }

  function clearRoadNodeSelection() {
    state.selectedRoadNode = null;
    if (state.editorMode === 'roads') {
      transformControls.detach();
      transformControls.enabled = false;
      transformControls.visible = false;
    }
  }

  function rebuildRoadHandles() {
    while (roadHandlesGroup.children.length > 0) {
      const ch = roadHandlesGroup.children[0];
      roadHandlesGroup.remove(ch);
      if (ch.isLine && ch.geometry) ch.geometry.dispose();
    }

    if (!leutkirchMap || !leutkirchMap.roadNetwork) return;
    const defs = leutkirchMap.roadNetwork.getRoadDefs();

    defs.forEach((def) => {
      const isActiveRoad = def.id === state.activeRoadId;

      // Stützpunkt-Kugeln
      def.points.forEach((pt, idx) => {
        const isSel =
          state.selectedRoadNode &&
          state.selectedRoadNode.roadId === def.id &&
          state.selectedRoadNode.pointIndex === idx;

        const mat = isSel
          ? nodeMatSelected
          : (def.isWater ? (isActiveRoad ? nodeMatWaterActive : nodeMatWaterOther) : (isActiveRoad ? nodeMatActive : nodeMatOther));
        const geo = isActiveRoad ? nodeGeoActive : nodeGeoOther;
        const sphere = new THREE.Mesh(geo, mat);
        const py = getBaseY(pt[0], pt[1]) + (def.isWater ? 1.85 : 1.25);
        sphere.position.set(pt[0], py, pt[1]);
        sphere.renderOrder = state.xrayBuildings ? 999 : 0;
        sphere.userData.roadHandle = { roadId: def.id, pointIndex: idx };
        roadHandlesGroup.add(sphere);

        if (isSel) {
          state.selectedRoadNode.mesh = sphere;
          transformControls.attach(sphere);
          transformControls.enabled = true;
          transformControls.visible = true;
          transformControls.setMode('translate');
          transformControls.showX = true;
          transformControls.showY = false;
          transformControls.showZ = true;
        }
      });

      // Leuchtende Mittellinie über der aktiven Straße zur klaren Orientierung
      if (isActiveRoad) {
        const curve = leutkirchMap.roadNetwork.getCurveById(def.id);
        if (curve) {
          const sampled = curve.getPoints(72);
          const linePts = sampled.map((p) => new THREE.Vector3(p.x, getBaseY(p.x, p.z) + 0.55, p.z));
          if (def.closed && linePts.length > 0) linePts.push(linePts[0].clone());
          const lGeo = new THREE.BufferGeometry().setFromPoints(linePts);
          const lMat = new THREE.LineBasicMaterial({
            color: def.isWater ? '#38BDF8' : '#22D3EE',
            depthTest: !state.xrayBuildings
          });
          const guideLine = new THREE.Line(lGeo, lMat);
          guideLine.renderOrder = state.xrayBuildings ? 998 : 0;
          roadHandlesGroup.add(guideLine);
        }
      }
    });
  }

  function selectRoadNode(roadId, pointIndex) {
    state.activeRoadId = roadId;
    state.selectedRoadNode = { roadId, pointIndex, mesh: null };
    state.roadInsertMode = false;
    applyOrbitMouseButtons();
    rebuildRoadHandles();
    refreshRoadUI();
  }

  function deleteSelectedRoadPoint() {
    if (!state.selectedRoadNode || !leutkirchMap || !leutkirchMap.roadNetwork) {
      showToast('ℹ️ Bitte zuerst einen Straßen- oder Bach-Stützpunkt anklicken.');
      return false;
    }
    const { roadId, pointIndex } = state.selectedRoadNode;
    const def = leutkirchMap.roadNetwork.getRoadDef(roadId);
    const wasWater = Boolean(def && def.isWater);
    pushUndoSnapshot(wasWater ? 'Bachpunkt gelöscht' : 'Straßenpunkt gelöscht');
    if (leutkirchMap.roadNetwork.removeRoadPoint(roadId, pointIndex)) {
      clearRoadNodeSelection();
      if (wasWater) {
        syncStreamsToTerrain();
      } else {
        rebuildRoadHandles();
      }
      refreshRoadUI();
      showToast(wasWater ? '🗑️ Bachpunkt gelöscht & Bachbett angepasst' : '🗑️ Straßenpunkt gelöscht');
      return true;
    }
    undoStack.pop();
    updateUndoRedoUI();
    showToast('⚠️ Mindestanzahl an Stützpunkten erreicht.');
    return false;
  }

  function getRoadDrawAnchorPt() {
    if (state.roadDrawRoadId && leutkirchMap && leutkirchMap.roadNetwork) {
      const def = leutkirchMap.roadNetwork.getRoadDef(state.roadDrawRoadId);
      if (def && def.points.length > 0) {
        return def.points[def.points.length - 1];
      }
    }
    return state.roadDrawStartPt;
  }

  function updateRoadDrawPreview(cursorVec) {
    const active = state.isActive && state.editorMode === 'roads' && state.roadDrawMode;
    roadDrawPreviewGroup.visible = active;
    if (!active) return;

    const anchor = getRoadDrawAnchorPt();
    if (anchor) {
      roadDrawStartMarker.visible = true;
      roadDrawStartMarker.position.set(anchor[0], getBaseY(anchor[0], anchor[1]) + 1.15, anchor[1]);
    } else {
      roadDrawStartMarker.visible = false;
    }

    if (cursorVec && pointerOnCanvas) {
      roadDrawCursorMarker.visible = true;
      roadDrawCursorMarker.position.set(cursorVec.x, getBaseY(cursorVec.x, cursorVec.z) + 0.9, cursorVec.z);
      if (anchor) {
        const pos = roadDrawRubberGeo.attributes.position;
        for (let i = 0; i < DRAW_LINE_SAMPLES; i++) {
          const t = i / (DRAW_LINE_SAMPLES - 1);
          const lx = anchor[0] + (cursorVec.x - anchor[0]) * t;
          const lz = anchor[1] + (cursorVec.z - anchor[1]) * t;
          pos.setXYZ(i, lx, getBaseY(lx, lz) + 0.75, lz);
        }
        pos.needsUpdate = true;
        roadDrawRubberLine.visible = true;
      } else {
        roadDrawRubberLine.visible = false;
      }
    } else {
      roadDrawCursorMarker.visible = false;
      roadDrawRubberLine.visible = false;
    }
  }

  function startRoadDrawMode() {
    if (!leutkirchMap || !leutkirchMap.roadNetwork) return;
    state.roadInsertMode = false;
    clearRoadNodeSelection();
    state.roadDrawMode = true;
    state.roadDrawStartPt = null;
    state.roadDrawRoadId = null;
    applyOrbitMouseButtons();
    updateRoadDrawPreview(null);
    refreshRoadUI();
    uiRefs.topHint.textContent = '🛣️ Neue Straße zeichnen: Linksklick setzt Punkte · Rechts-Ziehen/WASD: Kamera · Enter: Fertig · Esc: Abbrechen';
    showToast('🛣️ Zeichenmodus aktiv – klicke auf die Map für den Startpunkt!');
  }

  function finishRoadDrawMode(silent = false) {
    const createdId = state.roadDrawRoadId;
    const hadRoad = Boolean(createdId && leutkirchMap && leutkirchMap.roadNetwork.getRoadDef(createdId));
    const createdDef = hadRoad ? leutkirchMap.roadNetwork.getRoadDef(createdId) : null;
    state.roadDrawMode = false;
    state.roadDrawStartPt = null;
    state.roadDrawRoadId = null;
    roadDrawPreviewGroup.visible = false;
    roadDrawStartMarker.visible = false;
    roadDrawCursorMarker.visible = false;
    roadDrawRubberLine.visible = false;
    if (hadRoad && uiRefs && uiRefs.roadNewNameInput) {
      uiRefs.roadNewNameInput.value = '';
    }
    applyOrbitMouseButtons();
    if (state.editorMode === 'roads' && uiRefs && uiRefs.topHint) {
      uiRefs.topHint.textContent = 'Klick auf Punkt: Verschieben · Shift+Klick / ➕: Punkt einfügen · Entf: Punkt löschen';
    }
    rebuildRoadHandles();
    refreshRoadUI();
    if (!silent) {
      if (createdDef) {
        showToast(`✓ "${createdDef.name}" angelegt (${createdDef.points.length} Pkt.) – über „💾 Export JSON“ dauerhaft sichern.`);
      } else {
        showToast('Zeichenmodus beendet.');
      }
    }
  }

  function cancelRoadDrawMode(silent = false) {
    const createdId = state.roadDrawRoadId;
    state.roadDrawMode = false;
    state.roadDrawStartPt = null;
    state.roadDrawRoadId = null;
    roadDrawPreviewGroup.visible = false;
    roadDrawStartMarker.visible = false;
    roadDrawCursorMarker.visible = false;
    roadDrawRubberLine.visible = false;
    if (createdId && leutkirchMap && leutkirchMap.roadNetwork) {
      leutkirchMap.roadNetwork.removeCustomRoad(createdId);
      const defs = leutkirchMap.roadNetwork.getRoadDefs();
      state.activeRoadId = defs.length > 0 ? defs[0].id : 'altstadtring';
    }
    applyOrbitMouseButtons();
    if (state.editorMode === 'roads' && uiRefs && uiRefs.topHint) {
      uiRefs.topHint.textContent = 'Klick auf Punkt: Verschieben · Shift+Klick / ➕: Punkt einfügen · Entf: Punkt löschen';
    }
    rebuildRoadHandles();
    refreshRoadUI();
    if (!silent) {
      showToast(createdId ? '✕ Neue Straße verworfen' : 'Zeichenmodus abgebrochen');
    }
  }

  function refreshRoadUI() {
    if (!leutkirchMap || !leutkirchMap.roadNetwork) return;
    const defs = leutkirchMap.roadNetwork.getRoadDefs();
    if (!defs.some((d) => d.id === state.activeRoadId) && defs.length > 0) {
      state.activeRoadId = defs[0].id;
    }

    const roadOnly = defs.filter((d) => !d.isWater);
    const waterOnly = defs.filter((d) => d.isWater);

    uiRefs.roadSelect.innerHTML = defs.length === 0
      ? '<option value="">(Keine Straßen vorhanden)</option>'
      : (`<optgroup label="🛣️ Straßen">${roadOnly
          .map((d) => `<option value="${d.id}" ${d.id === state.activeRoadId ? 'selected' : ''}>${d.name} (${d.points.length} Pkt.)</option>`)
          .join('')}</optgroup>` +
        `<optgroup label="💧 Bäche">${waterOnly
          .map((d) => `<option value="${d.id}" ${d.id === state.activeRoadId ? 'selected' : ''}>${d.name} (${d.points.length} Pkt.)</option>`)
          .join('')}</optgroup>`);

    const activeDef = leutkirchMap.roadNetwork.getRoadDef(state.activeRoadId);
    if (uiRefs.streamSelect) {
      const selectedStreamId = activeDef && activeDef.isWater
        ? activeDef.id
        : (waterOnly[0] ? waterOnly[0].id : '');
      uiRefs.streamSelect.innerHTML = waterOnly
        .map((d) => `<option value="${d.id}" ${d.id === selectedStreamId ? 'selected' : ''}>${d.name} (${d.points.length} Pkt.)</option>`)
        .join('');
      const streamDef = waterOnly.find((d) => d.id === selectedStreamId) || waterOnly[0];
      if (streamDef && uiRefs.streamDepthSlider && uiRefs.streamDepthVal) {
        const depth = typeof streamDef.carveDepth === 'number' ? streamDef.carveDepth : 2.15;
        uiRefs.streamDepthSlider.value = depth.toFixed(1);
        uiRefs.streamDepthVal.textContent = `${depth.toFixed(1)} m`;
      }
    }

    if (activeDef) {
      if (uiRefs.roadWidthLabel) {
        uiRefs.roadWidthLabel.textContent = activeDef.isWater ? 'Bachbreite' : 'Straßenbreite';
      }
      uiRefs.roadWidthSlider.value = String(activeDef.width);
      uiRefs.roadWidthVal.textContent = `${activeDef.width.toFixed(1)} m`;
      uiRefs.roadDeleteCustomBtn.textContent = activeDef.isWater ? '🗑️ Ausgewählten Bach löschen' : '🗑️ Ausgewählte Straße löschen';
      uiRefs.roadDeleteCustomBtn.classList.remove('hidden');
    } else {
      uiRefs.roadDeleteCustomBtn.classList.add('hidden');
    }

    // Neue-Straße-Zeichnen UI aktualisieren
    uiRefs.sidebar.querySelectorAll('.road-new-width-btn').forEach((btn) => {
      const w = parseFloat(btn.dataset.rwidth);
      const isAct = Math.abs(w - state.roadDrawWidth) < 0.05;
      btn.className = isAct
        ? 'road-new-width-btn py-1 px-1 rounded-md text-[10px] font-extrabold transition cursor-pointer bg-emerald-500 text-slate-950 border border-emerald-300'
        : 'road-new-width-btn py-1 px-1 rounded-md text-[10px] font-bold transition cursor-pointer bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-200';
    });

    if (uiRefs.roadDrawBtn && uiRefs.roadDrawActiveBox && uiRefs.roadDrawStatus && uiRefs.roadDrawFinishBtn) {
      const drawOn = Boolean(state.roadDrawMode);
      uiRefs.roadDrawBtn.textContent = drawOn
        ? '● Zeichnen aktiv – klicken zum Beenden'
        : '🛣️ Neue Straße zeichnen (Klick für Klick)';
      uiRefs.roadDrawBtn.className = drawOn
        ? 'w-full py-2 px-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-extrabold ring-2 ring-emerald-200/70 transition cursor-pointer'
        : 'w-full py-2 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold shadow-sm transition cursor-pointer';
      uiRefs.roadDrawActiveBox.classList.toggle('hidden', !drawOn);

      if (drawOn) {
        const curDef = state.roadDrawRoadId ? leutkirchMap.roadNetwork.getRoadDef(state.roadDrawRoadId) : null;
        if (curDef) {
          uiRefs.roadDrawStatus.textContent = `${curDef.points.length} Punkte gesetzt – weiterklicken für nächsten Punkt oder „Fertig [Enter]“.`;
          uiRefs.roadDrawFinishBtn.textContent = '✓ Fertig [Enter]';
        } else if (state.roadDrawStartPt) {
          uiRefs.roadDrawStatus.textContent = 'Startpunkt gesetzt! Klick 2 legt die neue Straße sofort an.';
          uiRefs.roadDrawFinishBtn.textContent = '✓ Beenden';
        } else {
          uiRefs.roadDrawStatus.textContent = 'Klick 1: Startpunkt irgendwo auf der Map wählen (Brücken über Wasser entstehen automatisch).';
          uiRefs.roadDrawFinishBtn.textContent = '✓ Beenden';
        }
      }
    }

    uiRefs.roadInsertToggle.className = state.roadInsertMode
      ? 'py-1.5 px-2 rounded-lg bg-cyan-500 text-slate-950 text-[11px] font-extrabold transition cursor-pointer'
      : 'py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-[11px] font-bold transition cursor-pointer';
  }

  function refreshTerrainUI() {
    const activeColors = {
      raise: 'bg-emerald-500 text-slate-950',
      lower: 'bg-rose-500 text-white',
      smooth: 'bg-sky-400 text-slate-950',
      flatten: 'bg-amber-400 text-slate-950'
    };
    uiRefs.sidebar.querySelectorAll('.terrain-tool-btn').forEach((btn) => {
      const t = btn.dataset.ttool;
      const active = t === state.terrainTool;
      btn.className = `terrain-tool-btn py-2 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
        active ? activeColors[t] : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
      }`;
    });
  }

  // =========================================================================
  // 3. MODUS-UMSCHALTUNG (4 MODI) & TRANSFORM-GIZMO
  // =========================================================================
  function applyOrbitMouseButtons() {
    const leftForCanvas =
      state.editorMode === 'build' ||
      state.editorMode === 'terrain' ||
      (state.editorMode === 'roads' && (state.roadInsertMode || state.roadDrawMode));

    if (leftForCanvas) {
      orbitControls.mouseButtons = {
        LEFT: null,
        MIDDLE: THREE.MOUSE.ROTATE,
        RIGHT: THREE.MOUSE.PAN
      };
    } else {
      orbitControls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN
      };
    }
  }

  function applyTransformAxes() {
    transformControls.setMode(state.transformMode);
    if (state.transformMode === 'translate') {
      transformControls.showX = true;
      transformControls.showY = false;
      transformControls.showZ = true;
    } else if (state.transformMode === 'rotate') {
      transformControls.showX = false;
      transformControls.showY = true;
      transformControls.showZ = false;
    } else {
      // 'scale': alle 3 Achsen + Mittelwürfel (proportional)
      transformControls.showX = true;
      transformControls.showY = true;
      transformControls.showZ = true;
    }

    const activeCls = 'py-1.5 px-1.5 rounded-lg text-[10px] font-bold bg-sky-500 text-slate-950 transition cursor-pointer';
    const idleCls = 'py-1.5 px-1.5 rounded-lg text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer';
    uiRefs.gizmoTranslateBtn.className = state.transformMode === 'translate' ? activeCls : idleCls;
    uiRefs.gizmoRotateBtn.className = state.transformMode === 'rotate' ? activeCls : idleCls;
    if (uiRefs.gizmoScaleBtn) {
      uiRefs.gizmoScaleBtn.className = state.transformMode === 'scale' ? activeCls : idleCls;
    }
  }

  function setTransformMode(mode) {
    if (mode !== 'translate' && mode !== 'rotate' && mode !== 'scale') return;
    if (mode === 'scale' && state.selectedObjectId && !inspectedBuilding) {
      showToast('ℹ️ Skalieren ist für Gebäude & Hero-Spots aktiv.');
      return;
    }
    state.transformMode = mode;
    applyTransformAxes();
  }

  function setEditorMode(mode) {
    if (!['navigate', 'build', 'roads', 'terrain'].includes(mode)) return;
    state.editorMode = mode;
    state.isSculpting = false;
    if (mode !== 'roads') {
      state.roadInsertMode = false;
      if (state.roadDrawMode) finishRoadDrawMode(true);
    }

    applyOrbitMouseButtons();

    const activeStyles = {
      navigate: 'bg-sky-500 text-slate-950 shadow-sm',
      build: 'bg-amber-500 text-slate-950 shadow-sm',
      roads: 'bg-cyan-400 text-slate-950 shadow-sm',
      terrain: 'bg-emerald-500 text-slate-950 shadow-sm'
    };
    const inactiveStyle = 'bg-transparent text-slate-300 hover:text-white hover:bg-slate-800/80';

    ['navigate', 'build', 'roads', 'terrain'].forEach((m) => {
      const isAct = m === mode;
      uiRefs.modeButtonsSide[m].className = `py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${isAct ? activeStyles[m] : inactiveStyle}`;
      uiRefs.modeButtonsTop[m].className = `px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${isAct ? activeStyles[m] : inactiveStyle}`;
      uiRefs.panels[m].classList.toggle('hidden', !isAct);
    });

    // Sichtbarkeit der Modus-Helfer
    roadHandlesGroup.visible = state.isActive && mode === 'roads';
    brushRingLine.visible = false;
    if (ghostGroup) ghostGroup.visible = false;
    uiRefs.buildingTooltip.classList.add('hidden');

    if (mode === 'navigate') {
      clearRoadNodeSelection();
      uiRefs.topHint.textContent = 'Links-Ziehen: Drehen · Rechts-Ziehen: Schieben · Klick: Auswählen · G/R: Transform · Entf: Löschen';
    } else if (mode === 'build') {
      clearSelection();
      clearRoadNodeSelection();
      rebuildGhostPreview();
      uiRefs.topHint.textContent = 'Linksklick: Objekt platzieren · R: 15° drehen · Rechts-Ziehen: Schieben · [1] / Esc: Navigation';
    } else if (mode === 'roads') {
      clearSelection();
      rebuildRoadHandles();
      refreshRoadUI();
      uiRefs.topHint.textContent = 'Klick auf Punkt: Verschieben · Shift+Klick / ➕: Punkt einfügen · Entf: Punkt löschen';
    } else if (mode === 'terrain') {
      clearSelection();
      clearRoadNodeSelection();
      refreshTerrainUI();
      uiRefs.topHint.textContent = 'Linksklick halten & ziehen: 3D-Terrain formen · Rechts-Ziehen: Kamera schieben · Mausrad: Zoom';
    }

    refreshSelectionUI();
    refreshPaletteHighlight();
  }

  function refreshPaletteHighlight() {
    uiRefs.sidebar.querySelectorAll('.editor-tool-btn').forEach((btn) => {
      const active = state.editorMode === 'build' && btn.dataset.tool === state.selectedTool;
      btn.className = active
        ? 'editor-tool-btn w-full text-left px-2.5 py-1.5 rounded-xl border border-amber-400 bg-amber-500/20 shadow-[0_0_0_1px_rgba(251,191,36,0.45)] transition flex items-center gap-2.5 cursor-pointer'
        : 'editor-tool-btn w-full text-left px-2.5 py-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 hover:bg-slate-800/90 transition flex items-center gap-2.5 cursor-pointer';
    });
  }

  function rebuildGhostPreview() {
    if (ghostGroup) {
      scene.remove(ghostGroup);
      ghostGroup = null;
    }
    const g = buildPlaceableMesh(state.selectedTool, state.nextVariant);
    g.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = false;
        child.receiveShadow = false;
        if (child.material) {
          const mat = child.material.clone();
          mat.transparent = true;
          mat.opacity = 0.52;
          mat.depthWrite = false;
          child.material = mat;
        }
      }
    });
    g.rotation.y = THREE.MathUtils.degToRad(state.previewRotDeg);
    g.visible = state.isActive && state.editorMode === 'build' && pointerOnCanvas;
    scene.add(g);
    ghostGroup = g;
  }

  function setTool(toolId) {
    if (!OBJECT_CATALOG.some((c) => c.id === toolId)) return;
    state.selectedTool = toolId;
    refreshPaletteHighlight();
    if (state.editorMode === 'build') {
      rebuildGhostPreview();
    }
  }

  function updateObjectCountUI() {
    uiRefs.objectCount.textContent = String(state.objects.length);
  }

  function updateCollectibleHUD(isPlayingNow = true) {
    let total = 0;
    let collected = 0;
    for (const obj of state.objects) {
      if (obj.type === 'collectible') {
        total++;
        if (obj.collected) collected++;
      }
    }
    state.totalCollectibles = total;
    state.collectedCount = collected;
    uiRefs.counterVal.textContent = `${collected} / ${total}`;
    const shouldShow = total > 0 && isPlayingNow && !state.isActive;
    uiRefs.counterPill.classList.toggle('hidden', !shouldShow);
  }

  function resetCollectibles() {
    for (const obj of state.objects) {
      if (obj.type === 'collectible') {
        obj.collected = false;
        obj.mesh.visible = true;
      }
    }
    updateCollectibleHUD(true);
    showToast('⭐ Alle Sammel-Sterne zurückgesetzt!');
  }

  // =========================================================================
  // 4. LIVE-SYNCHRONISATION BEI TRANSFORMCONTROLS (OBJEKTE, GEBÄUDE, STRASSEN!)
  // =========================================================================
  function replaceBuildingColliders(buildingId, entries) {
    for (let i = colliders.length - 1; i >= 0; i--) {
      if (colliders[i].__buildingId === buildingId) {
        colliders.splice(i, 1);
      }
    }
    if (!Array.isArray(entries)) return;
    entries.forEach((e) => {
      const col = {
        minX: e.minX,
        maxX: e.maxX,
        minZ: e.minZ,
        maxZ: e.maxZ,
        __buildingId: buildingId
      };
      if (typeof e.maxY === 'number' && Number.isFinite(e.maxY)) {
        col.maxY = e.maxY;
      }
      colliders.push(col);
    });
  }

  function restoreOriginalBuildingColliders(buildingId) {
    const origCols = state.buildingOriginalColliders[buildingId];
    if (Array.isArray(origCols)) {
      replaceBuildingColliders(buildingId, origCols);
    }
  }

  function setBuildingHiddenState(buildingId, rootObj, hidden) {
    if (rootObj) rootObj.visible = !hidden;
    if (hidden) {
      replaceBuildingColliders(buildingId, []);
    } else {
      restoreOriginalBuildingColliders(buildingId);
    }
  }

  function syncBuildingCollider(buildingId, rootObj) {
    rootObj.updateMatrixWorld(true);
    const worldBox = new THREE.Box3().setFromObject(rootObj);
    const orig = state.buildingOriginalTransforms[buildingId];
    const origCols = state.buildingOriginalColliders[buildingId];

    if (orig && Array.isArray(origCols) && origCols.length > 0) {
      let dRot = Math.abs((rootObj.rotation.y - orig.rotY) % (Math.PI * 2));
      if (dRot > Math.PI) dRot = Math.PI * 2 - dRot;
      if (dRot < 0.03) {
        const scaleX = (rootObj.scale.x || 1) / (orig.sx || 1);
        const scaleZ = (rootObj.scale.z || 1) / (orig.sz || 1);
        const updated = origCols.map((oc) => {
          const ocx = (oc.minX + oc.maxX) * 0.5;
          const ocz = (oc.minZ + oc.maxZ) * 0.5;
          const ow = (oc.maxX - oc.minX) * scaleX;
          const od = (oc.maxZ - oc.minZ) * scaleZ;
          const ncx = rootObj.position.x + (ocx - orig.x) * scaleX;
          const ncz = rootObj.position.z + (ocz - orig.z) * scaleZ;
          return {
            minX: ncx - ow * 0.5,
            maxX: ncx + ow * 0.5,
            minZ: ncz - od * 0.5,
            maxZ: ncz + od * 0.5,
            maxY: worldBox.max.y
          };
        });
        replaceBuildingColliders(buildingId, updated);
        if (buildingBoxHelper) buildingBoxHelper.box.copy(worldBox);
        return;
      }
    }

    // Gedrehtes Gebäude: unrotierte lokale Maße bestimmen & in enge gedrehte Innen-Quadrate zerlegen
    const savedRotY = rootObj.rotation.y;
    rootObj.rotation.y = 0;
    rootObj.updateMatrixWorld(true);
    const localBox = new THREE.Box3().setFromObject(rootObj);
    const localSize = new THREE.Vector3();
    const localCenter = new THREE.Vector3();
    localBox.getSize(localSize);
    localBox.getCenter(localCenter);
    const offX = localCenter.x - rootObj.position.x;
    const offZ = localCenter.z - rootObj.position.z;
    rootObj.rotation.y = savedRotY;
    rootObj.updateMatrixWorld(true);

    const rcx = rootObj.position.x + offX * Math.cos(savedRotY) + offZ * Math.sin(savedRotY);
    const rcz = rootObj.position.z - offX * Math.sin(savedRotY) + offZ * Math.cos(savedRotY);
    const subs = buildTightRotatedColliders({
      centerX: rcx,
      centerZ: rcz,
      width: localSize.x,
      depth: localSize.z,
      rotY: savedRotY,
      inset: COLLIDER_WALL_INSET
    });
    const updated = subs.map((sub) => ({
      minX: sub.cx - sub.w * 0.5,
      maxX: sub.cx + sub.w * 0.5,
      minZ: sub.cz - sub.d * 0.5,
      maxZ: sub.cz + sub.d * 0.5,
      maxY: worldBox.max.y
    }));
    replaceBuildingColliders(buildingId, updated);

    if (buildingBoxHelper) {
      buildingBoxHelper.box.copy(worldBox);
    }
  }

  function syncObstacleCollider(entry) {
    entry.mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(entry.mesh);
    const col = colliders.find((c) => c.__editorId === entry.id);
    if (col) {
      col.minX = box.min.x;
      col.maxX = box.max.x;
      col.minZ = box.min.z;
      col.maxZ = box.max.z;
    }
  }

  transformControls.addEventListener('objectChange', () => {
    const attached = transformControls.object;
    if (!attached) return;

    // A) Straßen-Stützpunkt wird live im Straßenbau-Modus verschoben!
    if (state.editorMode === 'roads' && state.selectedRoadNode && state.selectedRoadNode.mesh === attached) {
      const { roadId, pointIndex } = state.selectedRoadNode;
      const def = leutkirchMap && leutkirchMap.roadNetwork.getRoadDef(roadId);
      if (def && def.points[pointIndex]) {
        const nx = attached.position.x;
        const nz = attached.position.z;
        attached.position.y = getBaseY(nx, nz) + 1.25;
        def.points[pointIndex][0] = Number(nx.toFixed(2));
        def.points[pointIndex][1] = Number(nz.toFixed(2));
        leutkirchMap.roadNetwork.rebuild();

        // Mittellinie live aktualisieren
        const curve = leutkirchMap.roadNetwork.getCurveById(roadId);
        const guideLine = roadHandlesGroup.children.find((c) => c.isLine);
        if (curve && guideLine) {
          const sampled = curve.getPoints(72);
          const linePts = sampled.map((p) => new THREE.Vector3(p.x, getBaseY(p.x, p.z) + 0.55, p.z));
          if (def.closed && linePts.length > 0) linePts.push(linePts[0].clone());
          guideLine.geometry.setFromPoints(linePts);
        }
      }
      return;
    }

    // B) Platziertes Editor-Objekt wird verschoben/rotiert
    if (state.selectedObjectId) {
      const entry = state.objects.find((o) => o.id === state.selectedObjectId);
      if (entry && entry.mesh === attached) {
        const nx = attached.position.x;
        const nz = attached.position.z;
        const baseY = getBaseY(nx, nz);
        attached.position.y = baseY;

        entry.x = nx;
        entry.z = nz;
        entry.worldX = nx;
        entry.worldZ = nz;
        entry.rotY = attached.rotation.y;
        entry.rotYDeg = normalizeDeg(attached.rotation.y);

        if (entry.type === 'obstacle') {
          syncObstacleCollider(entry);
        } else if (entry.type === 'npcCar' && leutkirchMap && leutkirchMap.roadNetwork && leutkirchMap.roadNetwork.ringCurve) {
          entry.curveT = findClosestCurveT(leutkirchMap.roadNetwork.ringCurve, nx, nz, 140);
        }

        selectionRing.position.set(nx, baseY + 0.16, nz);
        updateSelectionCoordsUI(nx, nz, entry.rotYDeg);
      }
      return;
    }

    // C) Gebäude (Hero-Spot oder Kulissen-Haus) wird verschoben/rotiert/skaliert
    if (inspectedBuilding && inspectedBuildingRoot && attached === inspectedBuildingRoot) {
      const nx = attached.position.x;
      const nz = attached.position.z;
      const baseY = getBaseY(nx, nz);
      attached.position.y = baseY;

      // Skalierung sicher begrenzen (kein Invertieren / Verschwinden)
      attached.scale.x = THREE.MathUtils.clamp(attached.scale.x, 0.25, 4.0);
      attached.scale.y = THREE.MathUtils.clamp(attached.scale.y, 0.25, 4.0);
      attached.scale.z = THREE.MathUtils.clamp(attached.scale.z, 0.25, 4.0);

      const deg = normalizeDeg(attached.rotation.y);
      inspectedBuilding.x = nx;
      inspectedBuilding.z = nz;
      inspectedBuilding.rotationY = attached.rotation.y;

      state.buildingOverrides[inspectedBuilding.buildingId] = {
        x: Number(nx.toFixed(2)),
        z: Number(nz.toFixed(2)),
        rotYDeg: deg,
        sx: Number(attached.scale.x.toFixed(2)),
        sy: Number(attached.scale.y.toFixed(2)),
        sz: Number(attached.scale.z.toFixed(2))
      };

      syncBuildingCollider(inspectedBuilding.buildingId, attached);
      if (buildingBoxHelper) buildingBoxHelper.update();
      updateSelectionCoordsUI(nx, nz, deg, attached.scale);
      if (uiRefs.scaleSlider && uiRefs.scaleVal) {
        const avgS = (attached.scale.x + attached.scale.y + attached.scale.z) / 3;
        uiRefs.scaleSlider.value = THREE.MathUtils.clamp(avgS, 0.35, 2.5).toFixed(2);
        uiRefs.scaleVal.textContent = `${avgS.toFixed(2)}×`;
      }
    }
  });

  function updateSelectionCoordsUI(x, z, deg, scaleVec = null) {
    let txt = `x: ${Number(x).toFixed(1)} · z: ${Number(z).toFixed(1)} · ${Math.round(deg)}°`;
    if (scaleVec) {
      const sx = scaleVec.x.toFixed(2);
      const sy = scaleVec.y.toFixed(2);
      const sz = scaleVec.z.toFixed(2);
      txt += sx === sy && sy === sz ? ` · ${sx}×` : ` · [${sx},${sy},${sz}]`;
    }
    uiRefs.selCoords.textContent = txt;
  }

  function refreshSelectionUI() {
    const hasObject = Boolean(state.selectedObjectId);
    const hasBuilding = Boolean(inspectedBuilding && inspectedBuildingRoot);
    const hasSelection = hasObject || hasBuilding;

    uiRefs.transformBox.classList.toggle('hidden', !hasSelection);
    uiRefs.navTip.classList.toggle('hidden', hasSelection);
    uiRefs.objectActions.classList.toggle('hidden', !hasObject);
    uiRefs.buildingActions.classList.toggle('hidden', !hasBuilding);
    if (uiRefs.buildingScaleRow) uiRefs.buildingScaleRow.classList.toggle('hidden', !hasBuilding);
    if (uiRefs.gizmoScaleBtn) uiRefs.gizmoScaleBtn.classList.toggle('hidden', !hasBuilding);
    if (hasObject && state.transformMode === 'scale') {
      setTransformMode('translate');
    }

    if (hasObject) {
      const entry = state.objects.find((o) => o.id === state.selectedObjectId);
      if (entry) {
        const meta = OBJECT_CATALOG.find((c) => c.id === entry.type);
        uiRefs.selBadge.textContent = 'Platziertes Objekt';
        uiRefs.selTitle.textContent = `${meta ? meta.icon : ''} ${meta ? meta.name : entry.type}`;
        uiRefs.selSub.textContent = `ID: ${entry.id}`;
        updateSelectionCoordsUI(entry.x, entry.z, entry.rotYDeg);
      }
    } else if (hasBuilding) {
      const isHero = inspectedBuilding.buildingKind === 'hero';
      uiRefs.selBadge.textContent = isHero ? '🏛️ Hero-Spot (Gebäude)' : '🏠 Kulissen-Haus';
      uiRefs.selTitle.textContent = inspectedBuilding.buildingId;
      uiRefs.selSub.textContent = inspectedBuilding.buildingName;
      updateSelectionCoordsUI(
        inspectedBuildingRoot.position.x,
        inspectedBuildingRoot.position.z,
        normalizeDeg(inspectedBuildingRoot.rotation.y),
        inspectedBuildingRoot.scale
      );
      if (uiRefs.scaleSlider && uiRefs.scaleVal) {
        const avgS = (inspectedBuildingRoot.scale.x + inspectedBuildingRoot.scale.y + inspectedBuildingRoot.scale.z) / 3;
        uiRefs.scaleSlider.value = THREE.MathUtils.clamp(avgS, 0.35, 2.5).toFixed(2);
        uiRefs.scaleVal.textContent = `${avgS.toFixed(2)}×`;
      }
    }
  }

  function clearSelection() {
    state.selectedObjectId = null;
    inspectedBuilding = null;
    inspectedBuildingRoot = null;
    selectionRing.visible = false;

    if (buildingBoxHelper) {
      scene.remove(buildingBoxHelper);
      buildingBoxHelper = null;
    }

    if (state.editorMode !== 'roads') {
      transformControls.detach();
      transformControls.enabled = false;
      transformControls.visible = false;
    }
    refreshSelectionUI();
  }

  function attachGizmoTo(object3d) {
    if (!state.isActive || !object3d) return;
    transformControls.attach(object3d);
    transformControls.enabled = true;
    transformControls.visible = true;
    applyTransformAxes();
  }

  function selectObjectById(id) {
    if (!id) {
      clearSelection();
      return;
    }
    const entry = state.objects.find((o) => o.id === id);
    if (!entry) {
      clearSelection();
      return;
    }
    clearSelection();
    state.selectedObjectId = id;
    const pos = entry.mesh.position;
    selectionRing.position.set(pos.x, pos.y + 0.16, pos.z);
    selectionRing.visible = state.isActive;
    attachGizmoTo(entry.mesh);
    refreshSelectionUI();
  }

  function selectBuilding(buildingInfo, rootObject) {
    if (!buildingInfo || !rootObject) {
      clearSelection();
      return;
    }
    clearSelection();
    inspectedBuilding = buildingInfo;
    inspectedBuildingRoot = rootObject;
    if (uiRefs && uiRefs.svIdInput && (buildingInfo.buildingId || buildingInfo.id)) {
      uiRefs.svIdInput.value = buildingInfo.buildingId || buildingInfo.id;
    }
    rootObject.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rootObject);
    buildingBoxHelper = new THREE.Box3Helper(box, 0xfbbf24);
    scene.add(buildingBoxHelper);
    attachGizmoTo(rootObject);
    refreshSelectionUI();
  }

  function refreshPinUI() {
    if (!uiRefs || !uiRefs.pinModeBtn) return;
    uiRefs.pinModeBtn.textContent = pinDropMode ? '🎯 Klick auf Map…' : '📍 Pin setzen';
    uiRefs.pinModeBtn.className = pinDropMode
      ? 'px-2 py-1 rounded-lg bg-amber-400 text-slate-950 text-[10px] font-extrabold animate-pulse transition cursor-pointer'
      : 'px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-extrabold transition cursor-pointer';
    const hasPin = Boolean(mapPinData);
    uiRefs.pinEmptyEl.classList.toggle('hidden', hasPin);
    uiRefs.pinActiveEl.classList.toggle('hidden', !hasPin);
    if (hasPin) {
      uiRefs.pinCoordsEl.textContent = `X=${mapPinData.x.toFixed(1)} · Z=${mapPinData.z.toFixed(1)} · H=${mapPinData.y.toFixed(1)}m`;
    }
  }

  function placeMapPin(x, z) {
    const y = getBaseY(x, z);
    mapPinData = { x, y, z };
    mapPinGroup.position.set(x, y, z);
    mapPinGroup.visible = true;
    pinDropMode = false;
    refreshPinUI();
    showToast(`📍 Pin gesetzt: X=${x.toFixed(1)}, Z=${z.toFixed(1)} (Höhe ${y.toFixed(1)} m)`);
  }

  function resetInspectedBuilding() {
    if (!inspectedBuilding || !inspectedBuildingRoot) return;
    const orig = state.buildingOriginalTransforms[inspectedBuilding.buildingId];
    if (!orig) return;

    pushUndoSnapshot('Gebäude zurückgesetzt');
    inspectedBuildingRoot.visible = true;
    const y = getBaseY(orig.x, orig.z);
    inspectedBuildingRoot.position.set(orig.x, y, orig.z);
    inspectedBuildingRoot.rotation.y = orig.rotY;
    inspectedBuildingRoot.scale.set(orig.sx || 1, orig.sy || 1, orig.sz || 1);
    inspectedBuilding.x = orig.x;
    inspectedBuilding.z = orig.z;
    inspectedBuilding.rotationY = orig.rotY;
    delete state.buildingOverrides[inspectedBuilding.buildingId];

    restoreOriginalBuildingColliders(inspectedBuilding.buildingId);
    if (buildingBoxHelper) {
      inspectedBuildingRoot.updateMatrixWorld(true);
      buildingBoxHelper.box.setFromObject(inspectedBuildingRoot);
    }
    refreshSelectionUI();
    showToast(`↺ "${inspectedBuilding.buildingId}" zurückgesetzt`);
  }

  function deleteInspectedBuilding() {
    if (!inspectedBuilding || !inspectedBuildingRoot) return false;
    const bId = inspectedBuilding.buildingId;
    const bName = inspectedBuilding.buildingName;
    pushUndoSnapshot('Gebäude entfernt');
    state.buildingOverrides[bId] = {
      x: Number(inspectedBuildingRoot.position.x.toFixed(2)),
      z: Number(inspectedBuildingRoot.position.z.toFixed(2)),
      rotYDeg: normalizeDeg(inspectedBuildingRoot.rotation.y),
      sx: Number(inspectedBuildingRoot.scale.x.toFixed(2)),
      sy: Number(inspectedBuildingRoot.scale.y.toFixed(2)),
      sz: Number(inspectedBuildingRoot.scale.z.toFixed(2)),
      hidden: true
    };
    setBuildingHiddenState(bId, inspectedBuildingRoot, true);
    clearSelection();
    showToast(`🗑️ "${bName}" (${bId}) entfernt – ⌘Z zum Rückgängigmachen`);
    return true;
  }

  // =========================================================================
  // 5. OBJEKTE PLATZIEREN & LÖSCHEN
  // =========================================================================
  function addObstacleCollider(entry) {
    entry.mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(entry.mesh);
    colliders.push({
      __editorId: entry.id,
      minX: box.min.x,
      maxX: box.max.x,
      minZ: box.min.z,
      maxZ: box.max.z
    });
  }

  function removeObstacleCollider(id) {
    for (let i = colliders.length - 1; i >= 0; i--) {
      if (colliders[i].__editorId === id) {
        colliders.splice(i, 1);
      }
    }
  }

  function spawnPlacedObject({ type, x, z, rotYDeg = 0, variant = null, id = null }) {
    if (!OBJECT_CATALOG.some((c) => c.id === type)) return null;

    const assignedId = id || `obj-${state.nextId++}`;
    const assignedVariant = variant !== null && variant !== undefined ? variant : state.nextVariant++;
    const rotY = THREE.MathUtils.degToRad(rotYDeg);

    const mesh = buildPlaceableMesh(type, assignedVariant);
    const baseY = getBaseY(x, z);
    mesh.position.set(x, baseY, z);
    mesh.rotation.y = rotY;
    mesh.userData.editorObjectId = assignedId;
    mesh.traverse((child) => {
      child.userData.editorObjectId = assignedId;
    });
    placedRoot.add(mesh);

    const entry = {
      id: assignedId,
      type,
      x,
      z,
      rotYDeg,
      rotY,
      variant: assignedVariant,
      mesh,
      cooldown: 0,
      collected: false,
      walkOffset: 0,
      walkDir: 1,
      walkPause: 0,
      walkRange: 7.5,
      walkSpeed: 2.3 + (assignedVariant % 3) * 0.4,
      worldX: x,
      worldZ: z,
      curveT: 0,
      npcSpeed: 0.0145 + (assignedVariant % 4) * 0.0022,
      laneOffset: assignedVariant % 2 === 0 ? 2.4 : -2.4
    };

    if (type === 'obstacle') addObstacleCollider(entry);

    if (type === 'npcCar' && leutkirchMap && leutkirchMap.roadNetwork && leutkirchMap.roadNetwork.ringCurve) {
      const curve = leutkirchMap.roadNetwork.ringCurve;
      entry.curveT = findClosestCurveT(curve, x, z, 140);
      positionNpcOnRing(entry, curve);
    }

    state.objects.push(entry);
    updateObjectCountUI();
    updateCollectibleHUD(!state.isActive);
    return entry;
  }

  function positionNpcOnRing(entry, curve) {
    const p = curve.getPointAt(entry.curveT % 1);
    const tan = curve.getTangentAt(entry.curveT % 1);
    const len = Math.hypot(tan.x, tan.z) || 1;
    const rx = -tan.z / len;
    const rz = tan.x / len;

    entry.worldX = p.x + rx * entry.laneOffset;
    entry.worldZ = p.z + rz * entry.laneOffset;
    entry.mesh.position.set(entry.worldX, getBaseY(entry.worldX, entry.worldZ), entry.worldZ);
    entry.mesh.rotation.y = Math.atan2(tan.x, tan.z);
  }

  function deleteSelectedObject() {
    if (!state.selectedObjectId) return false;
    const idx = state.objects.findIndex((o) => o.id === state.selectedObjectId);
    if (idx === -1) return false;

    pushUndoSnapshot('Objekt gelöscht');
    const [removed] = state.objects.splice(idx, 1);
    placedRoot.remove(removed.mesh);
    if (removed.type === 'obstacle') removeObstacleCollider(removed.id);

    clearSelection();
    updateObjectCountUI();
    updateCollectibleHUD(!state.isActive);
    showToast('🗑️ Objekt gelöscht');
    return true;
  }

  function clearAllObjects() {
    clearSelection();
    for (const obj of state.objects) {
      placedRoot.remove(obj.mesh);
      if (obj.type === 'obstacle') removeObstacleCollider(obj.id);
    }
    state.objects.length = 0;
    updateObjectCountUI();
    updateCollectibleHUD(!state.isActive);
  }

  // =========================================================================
  // 6. JSON EXPORT, IMPORT & AUTO-LOAD (Objekte + Gebäude + Straßen + 3D-Terrain!)
  // =========================================================================
  function applyBuildingOverrides(overrides) {
    if (!overrides || typeof overrides !== 'object' || !leutkirchMap || !Array.isArray(leutkirchMap.buildings)) return;
    Object.entries(overrides).forEach(([buildingId, tr]) => {
      if (!tr || typeof tr.x !== 'number' || typeof tr.z !== 'number') return;
      const b = leutkirchMap.buildings.find((item) => (item.buildingId || item.id) === buildingId);
      if (!b || !b.object) return;
      if (tr.hidden === true) {
        b.object.position.set(tr.x, getBaseY(tr.x, tr.z), tr.z);
        const rotY = THREE.MathUtils.degToRad(typeof tr.rotYDeg === 'number' ? tr.rotYDeg : 0);
        b.object.rotation.y = rotY;
        const sx = typeof tr.sx === 'number' ? tr.sx : 1;
        const sy = typeof tr.sy === 'number' ? tr.sy : 1;
        const sz = typeof tr.sz === 'number' ? tr.sz : 1;
        b.object.scale.set(sx, sy, sz);
        b.x = tr.x;
        b.z = tr.z;
        b.rotationY = rotY;
        setBuildingHiddenState(buildingId, b.object, true);
        state.buildingOverrides[buildingId] = {
          x: Number(tr.x.toFixed(2)),
          z: Number(tr.z.toFixed(2)),
          rotYDeg: Math.round(typeof tr.rotYDeg === 'number' ? tr.rotYDeg : 0),
          sx: Number(sx.toFixed(2)),
          sy: Number(sy.toFixed(2)),
          sz: Number(sz.toFixed(2)),
          hidden: true
        };
        return;
      }
      b.object.visible = true;
      const baseY = getBaseY(tr.x, tr.z);
      b.object.position.set(tr.x, baseY, tr.z);
      const rotY = THREE.MathUtils.degToRad(typeof tr.rotYDeg === 'number' ? tr.rotYDeg : 0);
      b.object.rotation.y = rotY;
      const sx = typeof tr.sx === 'number' ? tr.sx : 1;
      const sy = typeof tr.sy === 'number' ? tr.sy : 1;
      const sz = typeof tr.sz === 'number' ? tr.sz : 1;
      b.object.scale.set(sx, sy, sz);
      b.x = tr.x;
      b.z = tr.z;
      b.rotationY = rotY;
      state.buildingOverrides[buildingId] = {
        x: Number(tr.x.toFixed(2)),
        z: Number(tr.z.toFixed(2)),
        rotYDeg: Math.round(typeof tr.rotYDeg === 'number' ? tr.rotYDeg : 0),
        sx: Number(sx.toFixed(2)),
        sy: Number(sy.toFixed(2)),
        sz: Number(sz.toFixed(2))
      };
      syncBuildingCollider(buildingId, b.object);
    });
  }

  function exportMapJson() {
    const payload = {
      version: 3,
      map: 'spielzeug-leutkirch',
      exportedAt: new Date().toISOString(),
      objects: state.objects.map((o) => ({
        type: o.type,
        x: Number(o.x.toFixed(2)),
        z: Number(o.z.toFixed(2)),
        rotYDeg: Math.round(o.rotYDeg),
        variant: o.variant
      })),
      buildingOverrides: state.buildingOverrides,
      roadOverrides: leutkirchMap && leutkirchMap.roadNetwork ? leutkirchMap.roadNetwork.serializeRoads() : null,
      terrainDeltas: leutkirchMap && leutkirchMap.terrain ? leutkirchMap.terrain.serializeDeltas() : []
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'map-objects.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast(`💾 map-objects.json exportiert (${payload.objects.length} Objekte + Straßen & 3D-Terrain)`);
  }

  function importMapData(data, showFeedback = true) {
    const list = Array.isArray(data) ? data : (data && Array.isArray(data.objects) ? data.objects : null);
    if (!list) {
      if (showFeedback) showToast('⚠️ Keine gültige Objekt-Liste im JSON gefunden.');
      return 0;
    }

    // Zuerst Terrain & Straßen laden, damit Objekte & Gebäude direkt auf der richtigen Höhe sitzen!
    if (data && Array.isArray(data.terrainDeltas) && leutkirchMap && leutkirchMap.terrain) {
      leutkirchMap.terrain.loadDeltas(data.terrainDeltas);
    }
    if (data && Array.isArray(data.roadOverrides) && leutkirchMap && leutkirchMap.roadNetwork) {
      leutkirchMap.roadNetwork.loadSerializedRoads(data.roadOverrides);
    }
    if (leutkirchMap && leutkirchMap.terrain && typeof leutkirchMap.terrain.updateRiverCarve === 'function' && leutkirchMap.roadNetwork && typeof leutkirchMap.roadNetwork.sampleBachCarve === 'function') {
      leutkirchMap.terrain.updateRiverCarve(leutkirchMap.roadNetwork.sampleBachCarve);
    }
    if (leutkirchMap && typeof leutkirchMap.syncToTerrain === 'function') {
      leutkirchMap.syncToTerrain();
    }

    clearAllObjects();
    let count = 0;
    for (const item of list) {
      if (!item || typeof item.type !== 'string' || typeof item.x !== 'number' || typeof item.z !== 'number') continue;
      const created = spawnPlacedObject({
        type: item.type,
        x: item.x,
        z: item.z,
        rotYDeg: typeof item.rotYDeg === 'number' ? item.rotYDeg : 0,
        variant: typeof item.variant === 'number' ? item.variant : count
      });
      if (created) count++;
    }

    if (data && data.buildingOverrides) {
      applyBuildingOverrides(data.buildingOverrides);
    }

    if (state.editorMode === 'roads') {
      rebuildRoadHandles();
      refreshRoadUI();
    }

    if (showFeedback) showToast(`📂 Map geladen (${count} Objekte)!`);
    return count;
  }

  function autoLoadDataJson() {
    const proto = window.location.protocol;
    if (proto !== 'http:' && proto !== 'https:') return;
    fetch('./data/map-objects.json', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) importMapData(json, false);
      })
      .catch(() => {});
  }

  // =========================================================================
  // 7. EDITOR UMSCHALTEN (Taste E) & MAUS-/TASTATUR-EVENTS
  // =========================================================================
  function toggleEditor(forceState = null) {
    const next = forceState !== null ? Boolean(forceState) : !state.isActive;
    if (next === state.isActive) return state.isActive;

    state.isActive = next;
    uiRefs.topBadge.classList.toggle('hidden', !next);
    uiRefs.sidebar.classList.toggle('hidden', !next);

    if (next) {
      if (leutkirchMap && typeof leutkirchMap.resetCameraOcclusion === 'function') {
        leutkirchMap.resetCameraOcclusion();
      }
      const carY = getBaseY(carPhysics.x, carPhysics.z);
      orbitControls.target.set(carPhysics.x, carY, carPhysics.z);
      camera.position.set(carPhysics.x, carY + 68, carPhysics.z + 56);
      orbitControls.enabled = true;
      orbitControls.update();

      setEditorMode('navigate');
      setTransformMode('translate');
      refreshXrayUI();

      for (const obj of state.objects) {
        if (obj.type === 'collectible') obj.mesh.visible = true;
      }
      uiRefs.counterPill.classList.add('hidden');
      showToast('🧭 Editor aktiv (Navigationsmodus – nichts wird versehentlich gebaut)');
    } else {
      if (state.xrayBuildings) {
        setBuildingsXray(false, true);
      }
      clearSelection();
      clearRoadNodeSelection();
      if (state.roadDrawMode) finishRoadDrawMode(true);
      state.isSculpting = false;
      roadHandlesGroup.visible = false;
      roadDrawPreviewGroup.visible = false;
      brushRingLine.visible = false;
      orbitControls.enabled = false;
      isGizmoDragging = false;
      if (ghostGroup) ghostGroup.visible = false;
      uiRefs.buildingTooltip.classList.add('hidden');

      for (const obj of state.objects) {
        if (obj.type === 'collectible' && obj.collected) obj.mesh.visible = false;
      }
      updateCollectibleHUD(true);
      if (typeof onSnapCameraToCar === 'function') onSnapCameraToCar();
      showToast('🚗 Zurück im Fahrmodus');
    }
    return state.isActive;
  }

  function updatePointerRay(event) {
    const rect = canvasEl.getBoundingClientRect();
    pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
  }

  function findPlacedObjectHit() {
    const hits = raycaster.intersectObjects(placedRoot.children, true);
    for (let i = 0; i < hits.length; i++) {
      let visible = true;
      let checkVis = hits[i].object;
      while (checkVis) {
        if (checkVis.visible === false) {
          visible = false;
          break;
        }
        checkVis = checkVis.parent;
      }
      if (!visible) continue;
      let cur = hits[i].object;
      while (cur && !cur.userData.editorObjectId && cur.parent) cur = cur.parent;
      if (cur && cur.userData.editorObjectId) return cur.userData.editorObjectId;
    }
    return null;
  }

  function findBuildingHit() {
    if (!leutkirchMap || !Array.isArray(leutkirchMap.buildingGroups)) return null;
    const hits = raycaster.intersectObjects(leutkirchMap.buildingGroups, true);
    for (let i = 0; i < hits.length; i++) {
      let visible = true;
      let checkVis = hits[i].object;
      while (checkVis) {
        if (checkVis.visible === false) {
          visible = false;
          break;
        }
        checkVis = checkVis.parent;
      }
      if (!visible) continue;
      let cur = hits[i].object;
      while (cur && !cur.userData.buildingId && cur.parent) cur = cur.parent;
      if (cur && cur.userData.buildingId) {
        let rootObj = cur;
        while (rootObj.parent && rootObj.parent.userData && rootObj.parent.userData.buildingId === cur.userData.buildingId) {
          rootObj = rootObj.parent;
        }
        return { info: cur.userData, rootObject: rootObj };
      }
    }
    return null;
  }

  function findRoadHandleHit() {
    const meshes = roadHandlesGroup.children.filter((c) => c.isMesh && c.userData.roadHandle);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) return hits[0].object.userData.roadHandle;
    return null;
  }

  canvasEl.addEventListener('pointermove', (e) => {
    if (!state.isActive) return;
    pointerOnCanvas = true;

    if (isGizmoDragging) {
      uiRefs.buildingTooltip.classList.add('hidden');
      if (ghostGroup) ghostGroup.visible = false;
      brushRingLine.visible = false;
      return;
    }

    updatePointerRay(e);

    if (state.editorMode === 'terrain') {
      if (raycastTerrainPoint(hitPoint)) {
        lastPointerHit.copy(hitPoint);
        hasPointerHit = true;
        updateBrushRingVisual(hitPoint.x, hitPoint.z);
      }
      return;
    }

    if (state.editorMode === 'navigate') {
      const objId = findPlacedObjectHit();
      if (objId) {
        const entry = state.objects.find((o) => o.id === objId);
        const meta = entry ? OBJECT_CATALOG.find((c) => c.id === entry.type) : null;
        uiRefs.buildingTooltip.textContent = `${meta ? meta.icon : '📦'} ${meta ? meta.name : objId} (Klick: Transform / Löschen)`;
        uiRefs.buildingTooltip.style.left = `${e.clientX + 14}px`;
        uiRefs.buildingTooltip.style.top = `${e.clientY - 12}px`;
        uiRefs.buildingTooltip.classList.remove('hidden');
        return;
      }
      const bHit = findBuildingHit();
      if (bHit) {
        const icon = bHit.info.buildingKind === 'hero' ? '🏛️' : '🏠';
        uiRefs.buildingTooltip.textContent = `${icon} ${bHit.info.buildingId} · ${bHit.info.buildingName}`;
        uiRefs.buildingTooltip.style.left = `${e.clientX + 14}px`;
        uiRefs.buildingTooltip.style.top = `${e.clientY - 12}px`;
        uiRefs.buildingTooltip.classList.remove('hidden');
        return;
      }
      uiRefs.buildingTooltip.classList.add('hidden');
      return;
    }

    if (state.editorMode === 'roads') {
      if (state.roadDrawMode) {
        if (raycastTerrainPoint(hitPoint)) {
          updateRoadDrawPreview(hitPoint);
          const anchor = getRoadDrawAnchorPt();
          if (anchor) {
            const segLen = Math.hypot(hitPoint.x - anchor[0], hitPoint.z - anchor[1]);
            uiRefs.buildingTooltip.textContent = `🟢 Nächster Straßenpunkt (${segLen.toFixed(1)} m) · Enter: Fertig`;
          } else {
            uiRefs.buildingTooltip.textContent = '🟢 Klick 1: Startpunkt der neuen Straße setzen';
          }
          uiRefs.buildingTooltip.style.left = `${e.clientX + 14}px`;
          uiRefs.buildingTooltip.style.top = `${e.clientY - 12}px`;
          uiRefs.buildingTooltip.classList.remove('hidden');
        } else {
          uiRefs.buildingTooltip.classList.add('hidden');
        }
        return;
      }
      const rh = findRoadHandleHit();
      if (rh) {
        const def = leutkirchMap && leutkirchMap.roadNetwork.getRoadDef(rh.roadId);
        uiRefs.buildingTooltip.textContent = `🛣️ ${def ? def.name : rh.roadId} · Punkt #${rh.pointIndex + 1}`;
        uiRefs.buildingTooltip.style.left = `${e.clientX + 14}px`;
        uiRefs.buildingTooltip.style.top = `${e.clientY - 12}px`;
        uiRefs.buildingTooltip.classList.remove('hidden');
      } else {
        uiRefs.buildingTooltip.classList.add('hidden');
      }
      return;
    }

    // Bau-Modus: Vorschau auf 3D-Terrain
    uiRefs.buildingTooltip.classList.add('hidden');
    if (raycastTerrainPoint(hitPoint) && ghostGroup) {
      ghostGroup.position.set(hitPoint.x, hitPoint.y, hitPoint.z);
      ghostGroup.visible = true;
    }
  });

  canvasEl.addEventListener('pointerleave', () => {
    pointerOnCanvas = false;
    state.isSculpting = false;
    uiRefs.buildingTooltip.classList.add('hidden');
    if (ghostGroup) ghostGroup.visible = false;
    roadDrawCursorMarker.visible = false;
    roadDrawRubberLine.visible = false;
    brushRingLine.visible = false;
  });

  canvasEl.addEventListener('pointerdown', (e) => {
    if (!state.isActive || e.button !== 0) return;
    pointerDownPos = { x: e.clientX, y: e.clientY };

    if (state.editorMode === 'terrain') {
      updatePointerRay(e);
      if (raycastTerrainPoint(hitPoint)) {
        pushUndoSnapshot('3D-Terrain bearbeitet');
        lastPointerHit.copy(hitPoint);
        hasPointerHit = true;
        state.sculptTargetY = hitPoint.y;
        state.isSculpting = true;
        updateBrushRingVisual(hitPoint.x, hitPoint.z);
      }
    }
  });

  window.addEventListener('pointerup', () => {
    if (state.isSculpting) {
      state.isSculpting = false;
      if (leutkirchMap && typeof leutkirchMap.syncToTerrain === 'function') {
        leutkirchMap.syncToTerrain();
        resnapPlacedObjectsToTerrain();
      }
    }
  });

  canvasEl.addEventListener('pointerup', (e) => {
    if (!state.isActive || e.button !== 0 || !pointerDownPos) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    pointerDownPos = null;

    if (state.editorMode === 'terrain') return;
    if (dist > 5 || isGizmoDragging) return;

    updatePointerRay(e);

    if (state.editorMode === 'navigate') {
      // Standort-Pin setzen per aktivem Button ODER Shift+Linksklick überall auf der Map!
      if ((pinDropMode || e.shiftKey) && raycastTerrainPoint(hitPoint)) {
        placeMapPin(hitPoint.x, hitPoint.z);
        return;
      }

      const objId = findPlacedObjectHit();
      if (objId) {
        selectObjectById(objId);
        return;
      }
      const bHit = findBuildingHit();
      if (bHit) {
        selectBuilding(bHit.info, bHit.rootObject);
        return;
      }
      clearSelection();
      return;
    }

    if (state.editorMode === 'roads') {
      // Interaktives Zeichnen einer komplett neuen Straße (VOR insertRoadPoint & handle selection)
      if (state.roadDrawMode && raycastTerrainPoint(hitPoint)) {
        const px = Number(hitPoint.x.toFixed(2));
        const pz = Number(hitPoint.z.toFixed(2));
        if (!state.roadDrawStartPt && !state.roadDrawRoadId) {
          state.roadDrawStartPt = [px, pz];
          updateRoadDrawPreview(hitPoint);
          refreshRoadUI();
          showToast('🟢 Startpunkt gesetzt – klicke für den 2. Punkt (legt die Straße an)!');
          return;
        }
        if (state.roadDrawStartPt && !state.roadDrawRoadId) {
          const d = Math.hypot(px - state.roadDrawStartPt[0], pz - state.roadDrawStartPt[1]);
          if (d < 1.5) {
            showToast('ℹ️ Der 2. Punkt muss mindestens 1,5 m entfernt sein.');
            return;
          }
          pushUndoSnapshot('Neue Straße gezeichnet');
          const desiredName = uiRefs.roadNewNameInput ? uiRefs.roadNewNameInput.value.trim() : '';
          const def = leutkirchMap.roadNetwork.addCustomRoadFromPoints(
            [state.roadDrawStartPt, [px, pz]],
            { width: state.roadDrawWidth, name: desiredName }
          );
          if (def) {
            state.roadDrawRoadId = def.id;
            state.activeRoadId = def.id;
            state.roadDrawStartPt = null;
            rebuildRoadHandles();
            refreshRoadUI();
            updateRoadDrawPreview(hitPoint);
            showToast(`🛣️ "${def.name}" angelegt – weiterklicken zum Verlängern oder Enter zum Beenden!`);
          }
          return;
        }
        if (state.roadDrawRoadId) {
          const curDef = leutkirchMap.roadNetwork.getRoadDef(state.roadDrawRoadId);
          const lastPt = curDef && curDef.points.length > 0 ? curDef.points[curDef.points.length - 1] : null;
          if (lastPt && Math.hypot(px - lastPt[0], pz - lastPt[1]) < 1.5) {
            showToast('ℹ️ Punkt zu nah am letzten Stützpunkt.');
            return;
          }
          pushUndoSnapshot('Straßenpunkt angefügt');
          const idx = leutkirchMap.roadNetwork.appendRoadPoint(state.roadDrawRoadId, px, pz);
          if (idx >= 0) {
            rebuildRoadHandles();
            refreshRoadUI();
            updateRoadDrawPreview(hitPoint);
            showToast(`➕ Punkt #${idx + 1} angefügt – Enter beendet das Zeichnen`);
          } else {
            undoStack.pop();
            updateUndoRedoUI();
          }
          return;
        }
      }

      // Punkt einfügen per aktivem Button ODER Shift+Klick
      if ((state.roadInsertMode || e.shiftKey) && raycastTerrainPoint(hitPoint)) {
        const curDef = leutkirchMap.roadNetwork.getRoadDef(state.activeRoadId);
        const isWater = Boolean(curDef && curDef.isWater);
        pushUndoSnapshot(isWater ? 'Bachpunkt eingefügt' : 'Straßenpunkt eingefügt');
        const newIdx = leutkirchMap.roadNetwork.insertRoadPoint(state.activeRoadId, hitPoint.x, hitPoint.z);
        if (newIdx >= 0) {
          if (isWater) {
            syncStreamsToTerrain();
          }
          selectRoadNode(state.activeRoadId, newIdx);
          showToast(isWater ? `💧 Bachpunkt #${newIdx + 1} eingefügt & Bachbett abgesenkt` : `➕ Straßenpunkt #${newIdx + 1} eingefügt`);
        } else {
          undoStack.pop();
          updateUndoRedoUI();
        }
        return;
      }

      const rh = findRoadHandleHit();
      if (rh) {
        selectRoadNode(rh.roadId, rh.pointIndex);
      } else {
        clearRoadNodeSelection();
        rebuildRoadHandles();
      }
      return;
    }

    // Bau-Modus: Objekt auf 3D-Terrain / Straße platzieren
    if (state.editorMode === 'build' && raycastTerrainPoint(hitPoint)) {
      pushUndoSnapshot('Objekt platziert');
      const placed = spawnPlacedObject({
        type: state.selectedTool,
        x: hitPoint.x,
        z: hitPoint.z,
        rotYDeg: state.previewRotDeg
      });
      if (placed) {
        rebuildGhostPreview();
        if (ghostGroup) {
          ghostGroup.position.set(hitPoint.x, hitPoint.y, hitPoint.z);
          ghostGroup.visible = true;
        }
      }
    }
  });

  // Globale Undo/Redo-Tastenkürzel im Editor (⌘Z / ⇧⌘Z auf Mac, Strg+Z / Strg+Shift+Z / Strg+Y)
  window.addEventListener('keydown', (e) => {
    if (!state.isActive) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;

    const keyLower = (e.key || '').toLowerCase();
    if (keyLower === 'z') {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) {
        performRedo();
      } else {
        performUndo();
      }
    } else if (keyLower === 'y') {
      e.preventDefault();
      e.stopPropagation();
      performRedo();
    }
  });

  function handleEditorKeyDown(code) {
    if (!state.isActive) return false;

    if (code === 'Digit1') { setEditorMode('navigate'); return true; }
    if (code === 'Digit2') { setEditorMode('build'); return true; }
    if (code === 'Digit3') { setEditorMode('roads'); return true; }
    if (code === 'Digit4') { setEditorMode('terrain'); return true; }

    if (code === 'KeyV') {
      setBuildingsXray(!state.xrayBuildings);
      return true;
    }

    if (code === 'KeyG' || code === 'KeyT') {
      if (state.editorMode === 'navigate') setTransformMode('translate');
      return true;
    }

    if (code === 'KeyX') {
      if (state.editorMode === 'navigate' && inspectedBuilding) setTransformMode('scale');
      return true;
    }

    if (code === 'KeyR') {
      if (state.editorMode === 'navigate' && (state.selectedObjectId || inspectedBuilding)) {
        setTransformMode('rotate');
      } else if (state.editorMode === 'build') {
        state.previewRotDeg = (state.previewRotDeg + 15) % 360;
        uiRefs.rotVal.textContent = `${state.previewRotDeg}°`;
        if (ghostGroup) ghostGroup.rotation.y = THREE.MathUtils.degToRad(state.previewRotDeg);
      }
      return true;
    }

    if (code === 'Delete' || code === 'Backspace') {
      if (state.editorMode === 'roads' && state.selectedRoadNode) {
        deleteSelectedRoadPoint();
      } else if (state.selectedObjectId) {
        deleteSelectedObject();
      } else if (inspectedBuilding) {
        deleteInspectedBuilding();
      }
      return true;
    }

    if (code === 'Enter' && state.editorMode === 'roads' && state.roadDrawMode) {
      finishRoadDrawMode();
      return true;
    }

    if (code === 'Escape') {
      if (pinDropMode) {
        pinDropMode = false;
        refreshPinUI();
      } else if (state.editorMode === 'roads' && state.roadDrawMode) {
        if (state.roadDrawRoadId) {
          finishRoadDrawMode();
        } else {
          cancelRoadDrawMode();
        }
      } else if (state.editorMode === 'roads' && state.roadInsertMode) {
        state.roadInsertMode = false;
        applyOrbitMouseButtons();
        refreshRoadUI();
      } else if (state.editorMode !== 'navigate') {
        setEditorMode('navigate');
      } else if (state.selectedObjectId || inspectedBuilding) {
        clearSelection();
      } else {
        toggleEditor(false);
      }
      return true;
    }
    return false;
  }

  // =========================================================================
  // 8. PHYSIK-HOOK (SCHANZEN) & GAME-LOOP-UPDATES
  // =========================================================================
  function sampleRamp(x, z) {
    let bestHit = null;
    for (let i = 0; i < state.objects.length; i++) {
      const obj = state.objects[i];
      if (obj.type !== 'ramp') continue;
      const hit = sampleRotatedRamp(obj, x, z);
      if (hit) {
        const baseY = getBaseY(obj.x, obj.z);
        const totalH = hit.height + baseY;
        if (!bestHit || totalH > bestHit.height) {
          bestHit = { ...hit, height: totalH };
        }
      }
    }
    return bestHit;
  }

  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _panDelta = new THREE.Vector3();

  function updateEditorCamera(dt) {
    // Live-Terrain-Sculpting solange linke Maustaste im Terrain-Modus gedrückt ist
    if (state.editorMode === 'terrain' && state.isSculpting && hasPointerHit && leutkirchMap && leutkirchMap.terrain) {
      const changed = leutkirchMap.terrain.applyBrush({
        tool: state.terrainTool,
        worldX: lastPointerHit.x,
        worldZ: lastPointerHit.z,
        radius: state.terrainRadius,
        strength: state.terrainStrength,
        dt,
        targetHeight: state.sculptTargetY
      });
      if (changed) {
        updateBrushRingVisual(lastPointerHit.x, lastPointerHit.z);
        state.sculptDirtyRoadTimer += dt;
        if (state.sculptDirtyRoadTimer >= 0.08) {
          state.sculptDirtyRoadTimer = 0;
          leutkirchMap.syncToTerrain();
          resnapPlacedObjectsToTerrain();
        }
      }
    }

    // Kamera-orientiertes WASD-/Pfeiltasten-Panning
    let inFwd = 0;
    let inRight = 0;
    if (keys['KeyW'] || keys['ArrowUp']) inFwd += 1;
    if (keys['KeyS'] || keys['ArrowDown']) inFwd -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) inRight += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) inRight -= 1;

    if (inFwd !== 0 || inRight !== 0) {
      camera.getWorldDirection(_fwd);
      _fwd.y = 0;
      if (_fwd.lengthSq() > 1e-4) _fwd.normalize();
      else _fwd.set(0, 0, -1);

      _right.crossVectors(_fwd, camera.up).normalize();

      const camDist = camera.position.distanceTo(orbitControls.target);
      const panSpeed = Math.max(28, camDist * 0.85);
      _panDelta.set(0, 0, 0).addScaledVector(_fwd, inFwd).addScaledVector(_right, inRight);
      if (_panDelta.lengthSq() > 0) {
        _panDelta.normalize().multiplyScalar(panSpeed * dt);
        camera.position.add(_panDelta);
        orbitControls.target.add(_panDelta);

        const bounds = leutkirchMap.config.worldBounds;
        const clampedX = THREE.MathUtils.clamp(orbitControls.target.x, bounds.minX, bounds.maxX);
        const clampedZ = THREE.MathUtils.clamp(orbitControls.target.z, bounds.minZ, bounds.maxZ);
        camera.position.x += clampedX - orbitControls.target.x;
        camera.position.z += clampedZ - orbitControls.target.z;
        orbitControls.target.x = clampedX;
        orbitControls.target.z = clampedZ;
      }
    }

    orbitControls.update();
  }

  function updateGameplay(dt, elapsed, isPlaying) {
    updateCollectibleHUD(isPlaying);

    if (state.boostTimer > 0 && isPlaying && !state.isActive) {
      state.boostTimer -= dt;
      if (carPhysics.grounded) {
        carPhysics.speed = Math.min(state.boostTargetSpeed, Math.max(carPhysics.speed + 26 * dt, 38.5));
      }
      if (Math.random() < 0.65 && spawnParticle) {
        const fx = Math.sin(carPhysics.angle);
        const fz = Math.cos(carPhysics.angle);
        spawnParticle(
          carPhysics.x - fx * 2.3 + (Math.random() - 0.5) * 0.8,
          carPhysics.y + 0.35,
          carPhysics.z - fz * 2.3 + (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 2.0,
          0.9 + Math.random() * 1.4,
          (Math.random() - 0.5) * 2.0,
          Math.random() < 0.5 ? 0xfacc15 : 0xd946ef,
          0.32,
          0.85
        );
      }
    }

    const ringCurve = leutkirchMap && leutkirchMap.roadNetwork ? leutkirchMap.roadNetwork.ringCurve : null;

    for (let i = 0; i < state.objects.length; i++) {
      const obj = state.objects[i];
      if (obj.cooldown > 0) obj.cooldown -= dt;

      if (obj.type === 'collectible') {
        const starMesh = obj.mesh.getObjectByName('CollectibleStarMesh');
        if (starMesh) {
          starMesh.rotation.y = elapsed * 2.3 + i * 0.7;
          starMesh.position.y = 1.65 + Math.sin(elapsed * 3.0 + i) * 0.25;
        }
        if (isPlaying && !state.isActive && !obj.collected) {
          const dx = carPhysics.x - obj.x;
          const dz = carPhysics.z - obj.z;
          const baseY = getBaseY(obj.x, obj.z);
          if (dx * dx + dz * dz < 3.0 * 3.0 && Math.abs(carPhysics.y - baseY) < 5.5) {
            obj.collected = true;
            obj.mesh.visible = false;
            playCollectChime();
            updateCollectibleHUD(true);

            if (spawnParticle) {
              for (let p = 0; p < 12; p++) {
                const a = (p / 12) * Math.PI * 2;
                spawnParticle(
                  obj.x,
                  baseY + 1.5,
                  obj.z,
                  Math.cos(a) * (2.5 + Math.random() * 2.5),
                  2.5 + Math.random() * 3.0,
                  Math.sin(a) * (2.5 + Math.random() * 2.5),
                  0xfacc15,
                  0.55,
                  0.9
                );
              }
            }

            if (state.collectedCount === state.totalCollectibles && state.totalCollectibles > 0) {
              showToast(`🏆 Alle ${state.totalCollectibles} Sterne eingesammelt!`);
            } else {
              showToast(`⭐ Stern eingesammelt (${state.collectedCount}/${state.totalCollectibles})`);
            }
          }
        }
      } else if (obj.type === 'boost') {
        if (isPlaying && !state.isActive && carPhysics.grounded && obj.cooldown <= 0) {
          if (isInsideRotatedBoost(obj, carPhysics.x, carPhysics.z)) {
            obj.cooldown = 0.7;
            state.boostTimer = 1.1;
            carPhysics.speed = Math.max(carPhysics.speed + 11, 38.5);
            showToast('⚡ BOOST!');
          }
        }
      } else if (obj.type === 'animal') {
        if (!state.isActive) {
          if (obj.walkPause > 0) {
            obj.walkPause -= dt;
          } else {
            obj.walkOffset += obj.walkDir * obj.walkSpeed * dt;
            if (Math.abs(obj.walkOffset) >= obj.walkRange) {
              obj.walkOffset = Math.sign(obj.walkOffset) * obj.walkRange;
              obj.walkDir *= -1;
              obj.walkPause = 0.45;
            }
          }

          const dirX = Math.sin(obj.rotY);
          const dirZ = Math.cos(obj.rotY);
          obj.worldX = obj.x + dirX * obj.walkOffset;
          obj.worldZ = obj.z + dirZ * obj.walkOffset;
          const animalY = getBaseY(obj.worldX, obj.worldZ);
          obj.mesh.position.set(obj.worldX, animalY, obj.worldZ);

          const walker = obj.mesh.getObjectByName('AnimalWalker');
          if (walker) {
            walker.rotation.y = obj.walkDir >= 0 ? 0 : Math.PI;
            const legs = walker.userData.legs || [];
            const stride = obj.walkPause > 0 ? 0 : Math.sin(elapsed * 8.5 + i) * 0.35;
            legs.forEach((leg, lIdx) => {
              leg.rotation.x = lIdx % 2 === 0 ? stride : -stride;
            });
          }

          if (isPlaying && Math.abs(carPhysics.y - animalY) < 1.8) {
            const dx = carPhysics.x - obj.worldX;
            const dz = carPhysics.z - obj.worldZ;
            const minR = carPhysics.radius + 1.1;
            const distSq = dx * dx + dz * dz;
            if (distSq < minR * minR) {
              const dist = Math.sqrt(distSq) || 0.001;
              const overlap = minR - dist;
              carPhysics.x += (dx / dist) * overlap;
              carPhysics.z += (dz / dist) * overlap;
              carPhysics.speed *= -0.22;
              if (triggerCollisionFeedback) triggerCollisionFeedback();
            }
          }
        }
      } else if (obj.type === 'npcCar' && ringCurve) {
        if (!state.isActive) {
          obj.curveT = (obj.curveT + obj.npcSpeed * dt) % 1;
          positionNpcOnRing(obj, ringCurve);

          const wheels = obj.mesh.userData.wheels || [];
          wheels.forEach((w) => {
            w.rotation.x += dt * 16;
          });

          const npcY = obj.mesh.position.y;
          if (isPlaying && Math.abs(carPhysics.y - npcY) < 1.8) {
            const dx = carPhysics.x - obj.worldX;
            const dz = carPhysics.z - obj.worldZ;
            const minR = carPhysics.radius + 1.45;
            const distSq = dx * dx + dz * dz;
            if (distSq < minR * minR) {
              const dist = Math.sqrt(distSq) || 0.001;
              const overlap = minR - dist;
              carPhysics.x += (dx / dist) * overlap;
              carPhysics.z += (dz / dist) * overlap;
              carPhysics.speed *= -0.28;
              if (triggerCollisionFeedback) triggerCollisionFeedback();
            }
          }
        }
      }
    }

    if (state.isActive && state.selectedObjectId) {
      const sel = state.objects.find((o) => o.id === state.selectedObjectId);
      if (sel) {
        selectionRing.position.set(sel.mesh.position.x, sel.mesh.position.y + 0.16, sel.mesh.position.z);
        selectionRing.rotation.z = elapsed * 1.2;
      }
    }
  }

  autoLoadDataJson();

  return {
    get isActive() {
      return state.isActive;
    },
    get editorMode() {
      return state.editorMode;
    },
    get objects() {
      return state.objects;
    },
    toggleEditor,
    setEditorMode,
    setTransformMode,
    handleEditorKeyDown,
    sampleRamp,
    updateEditorCamera,
    updateGameplay,
    spawnPlacedObject,
    deleteSelectedObject,
    exportMapJson,
    importMapData,
    clearAllObjects
  };
}
