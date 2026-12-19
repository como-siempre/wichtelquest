import * as THREE from 'three';
import {
  OBJECT_CATALOG,
  buildPlaceableMesh,
  sampleRotatedRamp,
  isInsideRotatedBoost,
  findClosestCurveT
} from './placeableObjects.js';

/**
 * In-Game-Map-Editor (Taste E) + Laufzeit-Steuerung für alle platzierten
 * interaktiven Objekte (Schanzen, Boost-Pads, Hindernisse, Sterne, Tiere, NPC-Autos).
 *
 * Komplett modular gekapselt – verändert weder Fahrphysik, Controller noch GLB-Loader.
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

  // Zustand des Editors
  const state = {
    isActive: false,
    selectedTool: 'ramp',      // Aktiver Objekttyp aus OBJECT_CATALOG
    previewRotDeg: 0,          // Drehung in 15°-Schritten (Taste R)
    selectedObjectId: null,    // ID eines angeklickten bestehenden Objekts
    nextId: 1,
    nextVariant: 0,
    objects: [],               // Array aller platzierten Einträge
    // Editor-Kamera (schräge Vogelperspektive)
    camFocus: new THREE.Vector3(0, 0, 0),
    camZoom: 68,               // Höhe über dem Boden (Mausrad: 24..170)
    // Aktiver Boost-Effekt durch Boost-Pads
    boostTimer: 0,
    boostTargetSpeed: 42.5,
    // Sammel-Items
    collectedCount: 0,
    totalCollectibles: 0
  };

  // Raycasting auf Bodenebene (y = 0) & bestehende Objekte
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  let pointerOnCanvas = false;

  // Transparentes Vorschau-Objekt unter dem Mauszeiger
  let ghostGroup = null;

  // Auswahl-Markierung (leuchtender Ring um angeklicktes bestehendes Editor-Objekt)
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
  selectionRing.position.y = 0.14;
  selectionRing.visible = false;
  scene.add(selectionRing);

  // Auswahl-Rahmen für angeklicktes Gebäude (Hero-Spot oder Kulissen-Haus)
  let buildingBoxHelper = null;
  let inspectedBuilding = null;
  let hoveredBuilding = null;

  function getBaseY(x, z) {
    return leutkirchMap && typeof leutkirchMap.getTerrainHeight === 'function'
      ? leutkirchMap.getTerrainHeight(x, z)
      : 0;
  }

  // Dezenter WebAudio-Sound beim Stern-Einsammeln (ohne externe Dateien)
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
    } catch (_) {
      // Audio optional – niemals blockieren
    }
  }

  // =========================================================================
  // 1. UI-ELEMENTE ERZEUGEN (kompakte Seitenleiste links + Stern-Zähler oben)
  // =========================================================================
  const uiRefs = createEditorUI();

  function createEditorUI() {
    // 1a) Editor-Status-Banner oben mittig
    const topBadge = document.createElement('div');
    topBadge.id = 'map-editor-badge';
    topBadge.className =
      'hidden fixed top-4 left-1/2 -translate-x-1/2 z-30 glass-panel rounded-2xl px-4 py-2 border-amber-400/60 flex items-center gap-3 pointer-events-auto';
    topBadge.innerHTML = `
      <span class="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0"></span>
      <span class="text-xs font-extrabold tracking-wide text-amber-300 uppercase">Map-Editor aktiv</span>
      <span class="text-[11px] text-slate-300 hidden sm:inline">WASD: Kamera &middot; Mausrad: Zoom &middot; R: Drehen &middot; Entf: Löschen</span>
      <button id="editor-exit-btn" type="button" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] transition cursor-pointer">
        Fertig [E]
      </button>
    `;
    document.body.appendChild(topBadge);

    // 1b) Kompakte Objekt-Palette (Seitenleiste links im Editor-Modus)
    const sidebar = document.createElement('div');
    sidebar.id = 'map-editor-sidebar';
    sidebar.className =
      'hidden fixed top-20 left-3 sm:left-4 bottom-4 z-30 w-64 glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-3 pointer-events-auto overflow-y-auto';

    const paletteButtonsHtml = OBJECT_CATALOG.map(
      (item) => `
        <button
          type="button"
          data-tool="${item.id}"
          class="editor-tool-btn w-full text-left px-2.5 py-2 rounded-xl border border-slate-700/80 bg-slate-900/70 hover:bg-slate-800/90 transition flex items-center gap-2.5 cursor-pointer"
        >
          <span class="w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0 bg-slate-800 border border-white/10">${item.icon}</span>
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${item.name}</div>
            <div class="text-[10px] text-slate-400 leading-tight line-clamp-2">${item.desc}</div>
          </div>
        </button>
      `
    ).join('');

    sidebar.innerHTML = `
      <div class="space-y-2.5">
        <div class="flex items-center justify-between border-b border-slate-700/60 pb-2">
          <div>
            <div class="text-[10px] uppercase tracking-wider text-amber-400 font-bold">Bau-Modus</div>
            <div class="text-sm font-extrabold text-white">Objekt-Palette</div>
          </div>
          <div class="text-right">
            <div class="text-[10px] text-slate-400">Winkel [R]</div>
            <div id="editor-rot-val" class="text-xs font-mono font-bold text-sky-300">0°</div>
          </div>
        </div>

        <div id="editor-palette-list" class="space-y-1.5">
          ${paletteButtonsHtml}
        </div>

        <!-- Auswahl-Box für angeklicktes Editor-Objekt -->
        <div id="editor-selection-box" class="hidden p-2.5 rounded-xl bg-sky-950/60 border border-sky-400/50 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span id="editor-selected-label" class="text-[11px] font-bold text-sky-200 truncate">Objekt gewählt</span>
            <button id="editor-delete-btn" type="button" class="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer">
              Löschen [Entf]
            </button>
          </div>
        </div>

        <!-- Gebäude-ID-Inspektor (Hero-Spots & Kulissen-Häuser wie house_17) -->
        <div id="editor-building-box" class="hidden p-2.5 rounded-xl bg-amber-950/55 border border-amber-400/50 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] uppercase tracking-wider font-bold text-amber-300">Gebäude-ID</span>
            <button id="editor-copy-building-id" type="button" class="px-2 py-0.5 rounded-md bg-amber-500/25 hover:bg-amber-500/45 border border-amber-400/40 text-amber-200 text-[10px] font-bold cursor-pointer">
              Kopieren
            </button>
          </div>
          <div id="editor-building-id" class="text-xs font-mono font-extrabold text-white select-text">house_01</div>
          <div id="editor-building-name" class="text-[11px] text-slate-300 truncate">Altstadthaus</div>
          <div id="editor-building-coords" class="text-[10px] font-mono text-slate-400">x: 0 · z: 0</div>
        </div>
      </div>

      <!-- Speichern & Laden (JSON) -->
      <div class="space-y-2 pt-2.5 border-t border-slate-700/60">
        <div class="flex items-center justify-between text-[11px] text-slate-400">
          <span>Platzierte Objekte</span>
          <span id="editor-object-count" class="font-mono font-bold text-white">0</span>
        </div>
        <button
          id="editor-export-btn"
          type="button"
          class="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
        >
          💾 Map exportieren (JSON)
        </button>
        <button
          id="editor-import-btn"
          type="button"
          class="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-bold transition cursor-pointer"
        >
          📂 Map importieren (JSON)
        </button>
        <input id="editor-import-input" type="file" accept=".json,application/json" class="hidden" />
      </div>
    `;
    document.body.appendChild(sidebar);

    // 1c) Kompakter Sammel-Item-Zähler oben rechts (Vorbereitung fürs Punktesystem)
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
      <button id="collectible-reset-btn" type="button" title="Sterne zurücksetzen" class="ml-1 px-1.5 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-300 cursor-pointer">
        ↻
      </button>
    `;
    if (topRightStack) {
      topRightStack.appendChild(counterPill);
    } else {
      document.body.appendChild(counterPill);
    }

    // Events an UI binden
    topBadge.querySelector('#editor-exit-btn').addEventListener('click', () => toggleEditor(false));

    sidebar.querySelectorAll('.editor-tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setTool(btn.dataset.tool);
      });
    });

    sidebar.querySelector('#editor-delete-btn').addEventListener('click', () => {
      deleteSelectedObject();
    });

    sidebar.querySelector('#editor-export-btn').addEventListener('click', exportMapJson);

    const importInput = sidebar.querySelector('#editor-import-input');
    sidebar.querySelector('#editor-import-btn').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          importMapData(parsed, true);
        } catch (err) {
          console.error('JSON-Import fehlgeschlagen:', err);
          showToast('❌ Ungültige JSON-Datei.');
        }
      };
      reader.readAsText(file);
      importInput.value = '';
    });

    counterPill.querySelector('#collectible-reset-btn').addEventListener('click', resetCollectibles);

    // 1d) Schwebender Gebäude-ID-Tooltip beim Überfahren mit der Maus im Editor
    const buildingTooltip = document.createElement('div');
    buildingTooltip.id = 'editor-building-tooltip';
    buildingTooltip.className =
      'hidden fixed z-40 pointer-events-none px-2.5 py-1 rounded-lg bg-slate-950/90 border border-amber-400/60 text-[11px] font-mono font-bold text-amber-200 shadow-lg whitespace-nowrap';
    document.body.appendChild(buildingTooltip);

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

    return {
      topBadge,
      sidebar,
      rotVal: sidebar.querySelector('#editor-rot-val'),
      selectionBox: sidebar.querySelector('#editor-selection-box'),
      selectedLabel: sidebar.querySelector('#editor-selected-label'),
      buildingBox: sidebar.querySelector('#editor-building-box'),
      buildingIdVal: sidebar.querySelector('#editor-building-id'),
      buildingNameVal: sidebar.querySelector('#editor-building-name'),
      buildingCoordsVal: sidebar.querySelector('#editor-building-coords'),
      buildingTooltip,
      objectCount: sidebar.querySelector('#editor-object-count'),
      counterPill,
      counterVal: counterPill.querySelector('#collectible-counter-val')
    };
  }

  function refreshPaletteHighlight() {
    uiRefs.sidebar.querySelectorAll('.editor-tool-btn').forEach((btn) => {
      const active = btn.dataset.tool === state.selectedTool;
      btn.className = active
        ? 'editor-tool-btn w-full text-left px-2.5 py-2 rounded-xl border border-amber-400 bg-amber-500/20 shadow-[0_0_0_1px_rgba(251,191,36,0.45)] transition flex items-center gap-2.5 cursor-pointer'
        : 'editor-tool-btn w-full text-left px-2.5 py-2 rounded-xl border border-slate-700/80 bg-slate-900/70 hover:bg-slate-800/90 transition flex items-center gap-2.5 cursor-pointer';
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
    g.visible = state.isActive && pointerOnCanvas;
    scene.add(g);
    ghostGroup = g;
  }

  function setTool(toolId) {
    if (!OBJECT_CATALOG.some((c) => c.id === toolId)) return;
    state.selectedTool = toolId;
    refreshPaletteHighlight();
    rebuildGhostPreview();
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
  // 2. OBJEKTE PLATZIEREN, AUSWÄHLEN & LÖSCHEN
  // =========================================================================
  function addObstacleCollider(entry) {
    const halfW = 1.9;
    const halfD = 1.4;
    colliders.push({
      __editorId: entry.id,
      minX: entry.x - halfW,
      maxX: entry.x + halfW,
      minZ: entry.z - halfD,
      maxZ: entry.z + halfD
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
      // Runtime-Felder
      cooldown: 0,
      collected: false,
      // Tier-Pfad-Zustand
      walkOffset: 0,
      walkDir: 1,
      walkPause: 0,
      walkRange: 7.5,
      walkSpeed: 2.3 + (assignedVariant % 3) * 0.4,
      worldX: x,
      worldZ: z,
      // NPC-Ring-Zustand
      curveT: 0,
      npcSpeed: 0.0145 + (assignedVariant % 4) * 0.0022, // Bruchteil der Ring-Runde pro Sekunde
      laneOffset: assignedVariant % 2 === 0 ? 2.4 : -2.4
    };

    if (type === 'obstacle') {
      addObstacleCollider(entry);
    }

    if (type === 'npcCar' && leutkirchMap && leutkirchMap.roadNetwork) {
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
    entry.mesh.position.set(entry.worldX, 0, entry.worldZ);
    entry.mesh.rotation.y = Math.atan2(tan.x, tan.z);
  }

  function inspectBuilding(buildingInfo, rootObject = null) {
    if (buildingBoxHelper) {
      scene.remove(buildingBoxHelper);
      buildingBoxHelper = null;
    }
    inspectedBuilding = buildingInfo || null;
    if (!buildingInfo) {
      uiRefs.buildingBox.classList.add('hidden');
      return;
    }

    selectObjectById(null);
    uiRefs.buildingIdVal.textContent = buildingInfo.buildingId;
    const prefix = buildingInfo.buildingKind === 'hero' ? '🏛️ Hero-Spot · ' : '🏠 ';
    uiRefs.buildingNameVal.textContent = `${prefix}${buildingInfo.buildingName}`;
    uiRefs.buildingCoordsVal.textContent = `x: ${Number(buildingInfo.x).toFixed(1)} · z: ${Number(buildingInfo.z).toFixed(1)}`;
    uiRefs.buildingBox.classList.remove('hidden');

    if (rootObject) {
      const box = new THREE.Box3().setFromObject(rootObject);
      buildingBoxHelper = new THREE.Box3Helper(box, 0xfbbf24);
      scene.add(buildingBoxHelper);
    }
  }

  function findBuildingHit() {
    if (!leutkirchMap || !Array.isArray(leutkirchMap.buildingGroups)) return null;
    const hits = raycaster.intersectObjects(leutkirchMap.buildingGroups, true);
    for (let i = 0; i < hits.length; i++) {
      let cur = hits[i].object;
      while (cur && !cur.userData.buildingId && cur.parent) {
        cur = cur.parent;
      }
      if (cur && cur.userData.buildingId) {
        // Wurzel-Gruppe des Gebäudes finden (für saubere Box3-Markierung)
        let rootObj = cur;
        while (rootObj.parent && rootObj.parent.userData && rootObj.parent.userData.buildingId === cur.userData.buildingId) {
          rootObj = rootObj.parent;
        }
        return { info: cur.userData, rootObject: rootObj };
      }
    }
    return null;
  }

  function selectObjectById(id) {
    state.selectedObjectId = id;
    if (id) {
      inspectBuilding(null);
    }
    const entry = state.objects.find((o) => o.id === id);
    if (!entry) {
      selectionRing.visible = false;
      uiRefs.selectionBox.classList.add('hidden');
      return;
    }

    const meta = OBJECT_CATALOG.find((c) => c.id === entry.type);
    uiRefs.selectedLabel.textContent = `${meta ? meta.icon : ''} ${meta ? meta.name : entry.type}`;
    uiRefs.selectionBox.classList.remove('hidden');

    const pos = entry.mesh.position;
    selectionRing.position.set(pos.x, pos.y + 0.14, pos.z);
    selectionRing.visible = state.isActive;
  }

  function deleteSelectedObject() {
    if (!state.selectedObjectId) return false;
    const idx = state.objects.findIndex((o) => o.id === state.selectedObjectId);
    if (idx === -1) return false;

    const [removed] = state.objects.splice(idx, 1);
    placedRoot.remove(removed.mesh);
    if (removed.type === 'obstacle') {
      removeObstacleCollider(removed.id);
    }

    selectObjectById(null);
    updateObjectCountUI();
    updateCollectibleHUD(!state.isActive);
    showToast('🗑️ Objekt entfernt');
    return true;
  }

  function clearAllObjects() {
    for (const obj of state.objects) {
      placedRoot.remove(obj.mesh);
      if (obj.type === 'obstacle') {
        removeObstacleCollider(obj.id);
      }
    }
    state.objects.length = 0;
    selectObjectById(null);
    updateObjectCountUI();
    updateCollectibleHUD(!state.isActive);
  }

  // =========================================================================
  // 3. JSON EXPORT, IMPORT & AUTO-LOAD (data/map-objects.json)
  // =========================================================================
  function exportMapJson() {
    const payload = {
      version: 1,
      map: 'spielzeug-leutkirch',
      exportedAt: new Date().toISOString(),
      objects: state.objects.map((o) => ({
        type: o.type,
        x: Number(o.x.toFixed(2)),
        z: Number(o.z.toFixed(2)),
        rotYDeg: Math.round(o.rotYDeg),
        variant: o.variant
      }))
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

    showToast(`💾 map-objects.json exportiert (${payload.objects.length} Objekte)`);
  }

  function importMapData(data, showFeedback = true) {
    const list = Array.isArray(data) ? data : (data && Array.isArray(data.objects) ? data.objects : null);
    if (!list) {
      if (showFeedback) showToast('⚠️ Keine gültige Objekt-Liste im JSON gefunden.');
      return 0;
    }

    clearAllObjects();
    let count = 0;
    for (const item of list) {
      if (!item || typeof item.type !== 'string' || typeof item.x !== 'number' || typeof item.z !== 'number') {
        continue;
      }
      const created = spawnPlacedObject({
        type: item.type,
        x: item.x,
        z: item.z,
        rotYDeg: typeof item.rotYDeg === 'number' ? item.rotYDeg : 0,
        variant: typeof item.variant === 'number' ? item.variant : count
      });
      if (created) count++;
    }

    if (showFeedback) {
      showToast(`📂 ${count} Objekte aus JSON geladen!`);
    }
    return count;
  }

  function autoLoadDataJson() {
    const proto = window.location.protocol;
    if (proto !== 'http:' && proto !== 'https:') return;

    fetch('./data/map-objects.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) {
          importMapData(json, false);
        }
      })
      .catch(() => {
        // Datei fehlt oder nicht erreichbar -> absolut kein Fehler
      });
  }

  // =========================================================================
  // 4. EDITOR-MODUS UMSCHALTEN (Taste E) & EINGABE-EVENTS
  // =========================================================================
  function toggleEditor(forceState = null) {
    const next = forceState !== null ? Boolean(forceState) : !state.isActive;
    if (next === state.isActive) return state.isActive;

    state.isActive = next;
    uiRefs.topBadge.classList.toggle('hidden', !next);
    uiRefs.sidebar.classList.toggle('hidden', !next);

    if (next) {
      // Kamera schräg über der aktuellen Fahrzeugposition zentrieren
      state.camFocus.set(carPhysics.x, 0, carPhysics.z);
      state.camZoom = 68;
      // Gesammelte Sterne im Editor sichtbar machen, damit man sie bearbeiten kann
      for (const obj of state.objects) {
        if (obj.type === 'collectible') obj.mesh.visible = true;
      }
      refreshPaletteHighlight();
      rebuildGhostPreview();
      uiRefs.counterPill.classList.add('hidden');
      showToast('🛠️ Map-Editor aktiv (Klick: Platzieren · R: Drehen · Entf: Löschen)');
    } else {
      if (ghostGroup) ghostGroup.visible = false;
      selectObjectById(null);
      inspectBuilding(null);
      uiRefs.buildingTooltip.classList.add('hidden');
      // Gesammelte Sterne im Fahrmodus wieder ausblenden
      for (const obj of state.objects) {
        if (obj.type === 'collectible' && obj.collected) obj.mesh.visible = false;
      }
      updateCollectibleHUD(true);
      // Kamera springt sofort zurück ans Fahrzeug
      if (typeof onSnapCameraToCar === 'function') {
        onSnapCameraToCar();
      }
      showToast('🚗 Zurück im Fahrmodus');
    }
    return state.isActive;
  }

  // Maus- & Rad-Events auf dem Three.js-Canvas
  const canvasEl = renderer.domElement;

  function updatePointerRay(event) {
    const rect = canvasEl.getBoundingClientRect();
    pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
  }

  canvasEl.addEventListener('pointermove', (e) => {
    if (!state.isActive) return;
    pointerOnCanvas = true;
    updatePointerRay(e);

    // Gebäude-ID-Tooltip anzeigen, wenn Maus über einem Hero-Spot oder Kulissen-Haus schwebt
    const bHit = findBuildingHit();
    hoveredBuilding = bHit;
    if (bHit) {
      const icon = bHit.info.buildingKind === 'hero' ? '🏛️' : '🏠';
      uiRefs.buildingTooltip.textContent = `${icon} ${bHit.info.buildingId} · ${bHit.info.buildingName}`;
      uiRefs.buildingTooltip.style.left = `${e.clientX + 14}px`;
      uiRefs.buildingTooltip.style.top = `${e.clientY - 12}px`;
      uiRefs.buildingTooltip.classList.remove('hidden');
      if (ghostGroup) ghostGroup.visible = false;
      return;
    }

    uiRefs.buildingTooltip.classList.add('hidden');
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint) && ghostGroup) {
      ghostGroup.position.set(hitPoint.x, getBaseY(hitPoint.x, hitPoint.z), hitPoint.z);
      ghostGroup.visible = true;
    }
  });

  canvasEl.addEventListener('pointerleave', () => {
    pointerOnCanvas = false;
    hoveredBuilding = null;
    uiRefs.buildingTooltip.classList.add('hidden');
    if (ghostGroup) ghostGroup.visible = false;
  });

  canvasEl.addEventListener('pointerdown', (e) => {
    if (!state.isActive || e.button !== 0) return;
    updatePointerRay(e);

    // 1. Zuerst prüfen, ob ein bestehendes Editor-Objekt angeklickt wurde -> Auswählen
    const hits = raycaster.intersectObjects(placedRoot.children, true);
    if (hits.length > 0) {
      let cur = hits[0].object;
      while (cur && !cur.userData.editorObjectId && cur.parent) {
        cur = cur.parent;
      }
      if (cur && cur.userData.editorObjectId) {
        selectObjectById(cur.userData.editorObjectId);
        return;
      }
    }

    // 2. Prüfen, ob ein Gebäude (Hero-Spot oder Kulissen-Haus) angeklickt wurde -> Gebäude-ID anzeigen
    const bHit = findBuildingHit();
    if (bHit) {
      inspectBuilding(bHit.info, bHit.rootObject);
      return;
    }

    // 3. Ansonsten auf Boden/Straße platzieren
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
      selectObjectById(null);
      inspectBuilding(null);
      const placed = spawnPlacedObject({
        type: state.selectedTool,
        x: hitPoint.x,
        z: hitPoint.z,
        rotYDeg: state.previewRotDeg
      });
      if (placed) {
        rebuildGhostPreview();
        if (ghostGroup) {
          ghostGroup.position.set(hitPoint.x, getBaseY(hitPoint.x, hitPoint.z), hitPoint.z);
          ghostGroup.visible = true;
        }
      }
    }
  });

  canvasEl.addEventListener(
    'wheel',
    (e) => {
      if (!state.isActive) return;
      e.preventDefault();
      state.camZoom = THREE.MathUtils.clamp(state.camZoom + e.deltaY * 0.06, 24, 175);
    },
    { passive: false }
  );

  // Tastatur-Handler speziell für den Editor (R = 15° drehen, Entf/Backspace = Löschen)
  function handleEditorKeyDown(code) {
    if (!state.isActive) return false;
    if (code === 'KeyR') {
      state.previewRotDeg = (state.previewRotDeg + 15) % 360;
      uiRefs.rotVal.textContent = `${state.previewRotDeg}°`;
      if (ghostGroup) {
        ghostGroup.rotation.y = THREE.MathUtils.degToRad(state.previewRotDeg);
      }
      return true;
    }
    if (code === 'Delete' || code === 'Backspace') {
      deleteSelectedObject();
      return true;
    }
    if (code === 'Escape') {
      if (state.selectedObjectId || inspectedBuilding) {
        selectObjectById(null);
        inspectBuilding(null);
      } else {
        toggleEditor(false);
      }
      return true;
    }
    return false;
  }

  // =========================================================================
  // 5. PHYSIK-HOOK (SCHANZEN) & GAME-LOOP-UPDATE (BOOST, STERNE, TIERE, NPCs)
  // =========================================================================

  /**
   * Wird direkt von getGroundInfo(x, z) aufgerufen -> gedrehte Editor-Schanzen
   * nutzen 100 % nativ die bestehende Sprung-, Pitch- und Federungsphysik!
   */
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

  /**
   * Editor-Kamera: schräge Vogelperspektive, verschiebbar mit WASD / Pfeiltasten.
   */
  function updateEditorCamera(dt) {
    const panSpeed = state.camZoom * 0.95;
    let dx = 0;
    let dz = 0;
    if (keys['KeyW'] || keys['ArrowUp']) dz -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) dz += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) dx += 1;

    if (dx !== 0 || dz !== 0) {
      const len = Math.hypot(dx, dz);
      state.camFocus.x += (dx / len) * panSpeed * dt;
      state.camFocus.z += (dz / len) * panSpeed * dt;

      const bounds = leutkirchMap.config.worldBounds;
      state.camFocus.x = THREE.MathUtils.clamp(state.camFocus.x, bounds.minX, bounds.maxX);
      state.camFocus.z = THREE.MathUtils.clamp(state.camFocus.z, bounds.minZ, bounds.maxZ);
    }

    const desiredPos = new THREE.Vector3(
      state.camFocus.x,
      state.camZoom,
      state.camFocus.z + state.camZoom * 0.72
    );
    camera.position.lerp(desiredPos, Math.min(1, dt * 10));
    camera.lookAt(state.camFocus.x, 0, state.camFocus.z);
  }

  /**
   * Aktualisiert alle interaktiven Objekte im Fahrmodus (und sanfte Animationen).
   */
  function updateGameplay(dt, elapsed, isPlaying) {
    updateCollectibleHUD(isPlaying);

    // Aktiven Boost-Pad-Schub anwenden (klingt sanft ab, ohne updatePhysics zu ändern)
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

      // 1. Sammel-Sterne: Schweben, rotieren & einsammeln
      if (obj.type === 'collectible') {
        const starMesh = obj.mesh.getObjectByName('CollectibleStarMesh');
        if (starMesh) {
          starMesh.rotation.y = elapsed * 2.3 + i * 0.7;
          starMesh.position.y = 1.65 + Math.sin(elapsed * 3.0 + i) * 0.25;
        }
        if (isPlaying && !state.isActive && !obj.collected) {
          const dx = carPhysics.x - obj.x;
          const dz = carPhysics.z - obj.z;
          if (dx * dx + dz * dz < 3.0 * 3.0 && carPhysics.y < 5.5) {
            obj.collected = true;
            obj.mesh.visible = false;
            playCollectChime();
            updateCollectibleHUD(true);

            // Goldene Funken-Explosion
            if (spawnParticle) {
              for (let p = 0; p < 12; p++) {
                const a = (p / 12) * Math.PI * 2;
                spawnParticle(
                  obj.x,
                  1.5,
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
      }

      // 2. Boost-Pads: Kurzer Geschwindigkeitsschub beim Überfahren
      else if (obj.type === 'boost') {
        if (isPlaying && !state.isActive && carPhysics.grounded && obj.cooldown <= 0) {
          if (isInsideRotatedBoost(obj, carPhysics.x, carPhysics.z)) {
            obj.cooldown = 0.7;
            state.boostTimer = 1.1;
            carPhysics.speed = Math.max(carPhysics.speed + 11, 38.5);
            showToast('⚡ BOOST!');
          }
        }
      }

      // 3. Tier-Spawner (Kuh / Biber läuft gemächlich hin & her)
      else if (obj.type === 'animal') {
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
          obj.mesh.position.set(obj.worldX, 0, obj.worldZ);

          const walker = obj.mesh.getObjectByName('AnimalWalker');
          if (walker) {
            walker.rotation.y = obj.walkDir >= 0 ? 0 : Math.PI;
            const legs = walker.userData.legs || [];
            const stride = obj.walkPause > 0 ? 0 : Math.sin(elapsed * 8.5 + i) * 0.35;
            legs.forEach((leg, lIdx) => {
              leg.rotation.x = lIdx % 2 === 0 ? stride : -stride;
            });
          }

          // Sanfte Kollision mit dem Spieler-Fahrzeug
          if (isPlaying && carPhysics.y < 1.8) {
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
      }

      // 4. NPC-Fahrzeug fährt gemütlich auf dem äußeren Altstadt-Ring
      else if (obj.type === 'npcCar' && ringCurve) {
        if (!state.isActive) {
          obj.curveT = (obj.curveT + obj.npcSpeed * dt) % 1;
          positionNpcOnRing(obj, ringCurve);

          const wheels = obj.mesh.userData.wheels || [];
          wheels.forEach((w) => {
            w.rotation.x += dt * 16;
          });

          // Sanfte Kollision mit dem Spieler-Fahrzeug
          if (isPlaying && carPhysics.y < 1.8) {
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

    // Auswahl-Ring im Editor synchron auf der Position des ausgewählten Objekts halten
    if (state.isActive && state.selectedObjectId) {
      const sel = state.objects.find((o) => o.id === state.selectedObjectId);
      if (sel) {
        selectionRing.position.set(sel.mesh.position.x, 0.14, sel.mesh.position.z);
        selectionRing.rotation.z = elapsed * 1.2;
      }
    }
  }

  // Initialen Auto-Load von data/map-objects.json starten
  autoLoadDataJson();

  return {
    get isActive() {
      return state.isActive;
    },
    get objects() {
      return state.objects;
    },
    toggleEditor,
    handleEditorKeyDown,
    sampleRamp,
    updateEditorCamera,
    updateGameplay,
    spawnPlacedObject,
    exportMapJson,
    importMapData,
    clearAllObjects
  };
}
