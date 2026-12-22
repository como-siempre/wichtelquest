#!/usr/bin/env python3
"""
Leutkirch Geodaten-Pipeline (Experiment-Branch exp/lod2-dgm1)
=============================================================
Liest die rohen Open-Geodata-BW-Archive (DGM1 + LoD2 CityGML) direkt aus
assets/geodata/ und erzeugt zwei kompakte, spieloptimierte JS-Datenmodule:
  1. src/map/geodataTerrain.js   (Echtes DGM1-Relief 1100x900m inkl. nördlicher Wilhelmshöhe)
  2. src/map/geodataBuildings.js (Echte 3D-LoD2-Gebäude mit Dachformen, Straßen-Freischnitt & E4/F4-Ausdünnung)

Ausführung:
  python3 tools/geodata/build_leutkirch_geodata.py
"""

import base64
import glob
import json
import math
import os
import struct
import zipfile
import xml.etree.ElementTree as ET

LOD2_ZIPS = sorted(glob.glob("assets/geodata/LoD2_*.zip"))
DGM1_ZIPS = sorted(glob.glob("assets/geodata/dgm1_*.zip"))

OUT_TERRAIN_JS = "src/map/geodataTerrain.js"
OUT_BUILDINGS_JS = "src/map/geodataBuildings.js"
SELECTED_WATERS_JSON = "tools/geodata/selected_waters.json"
SELECTED_ROADS_JSON = "tools/geodata/selected_roads.json"
OUT_VERIFY_PNG = "/Users/wimmerle/.gemini/antigravity/brain/0331fc70-05f4-41ba-b29b-52c82f93a735/scratch/exp_lod2_verify.png"
OUT_OVERVIEW_PNG = "/Users/wimmerle/.gemini/antigravity/brain/0331fc70-05f4-41ba-b29b-52c82f93a735/scratch/exp_dgm1_4tiles_overview.png"

# Koordinaten-Ursprung (bleibt 100 % stabil auf Mitte E2..H4: E=576500, N=5297375, damit alle bestehenden Gebäude & Straßen exakt stehen bleiben!)
CENTER_E = 576500.0
CENTER_N = 5297375.0
REF_ELEV_M = 653.5  # Altstadt / Marktstraße liegt auf ~0 m Höhe

# Auswahlbereich für bestehende Gebäude (E2..H4 = 1000 x 750 m -> wx in [-500..+500], wz in [-375..+375])
BLDG_MIN_X, BLDG_MAX_X = -500.0, 500.0
BLDG_MIN_Z, BLDG_MAX_Z = -375.0, 375.0

# Erweitertes 4-Kachel-Terrain-Raster (3800 x 3800 m über alle 4 DGM1-Archive: E 575100..578900, N 5296100..5299900)
TERR_SIZE_X = 3800.0
TERR_SIZE_Z = 3800.0
TERR_CENTER_X = 500.0   # X: [-1400 .. +2400]
TERR_CENTER_Z = -625.0  # Z: [-2525 .. +1275]
TERR_SEG_X = 475        # 8.0 m Raster (crisp + sehr schnell!)
TERR_SEG_Z = 475        # 8.0 m Raster

# =========================================================================
# 1. REALE ARCADE-STRASSENACHSEN (abgeglichen mit den echten Häuserlücken!)
# =========================================================================
ROADS = [
    {
        "id": "altstadtring",
        "name": "Altstadt-Ring (Untere Grabenstraße / Oberer Graben)",
        "width": 10.2,
        "closed": True,
        "kind": "main",
        "points": [
            [135, -296],
            [218, -258],
            [258, -165],
            [256, -55],
            [228, 12],
            [152, 38],
            [68, 36],
            [-20, -52],
            [-42, -138],
            [-56.2, -186.0],  # Kreisverkehr Untere Grabenstraße / Bahnhofstraße / Eschachstraße!
            [-18, -236],
            [56, -280],
        ],
    },
    {
        "id": "marktstrasse",
        "name": "Marktstraße",
        "width": 9.2,
        "closed": False,
        "kind": "main",
        "points": [
            [135, -296],
            [144, -225],
            [148, -168],
            [150, -108],
            [150, -40],
            [152, 38],
        ],
    },
    {
        "id": "kornhaus_bach",
        "name": "Kornhausstraße / Gänsbühl",
        "width": 8.4,
        "closed": False,
        "kind": "inner",
        "points": [
            [-36, -112],
            [52, -148],
            [148, -168],
            [188, -182],
            [254, -184],
        ],
    },
    {
        "id": "bahnhof_rewe",
        "name": "Bahnhofstraße & Bahnhofsarkaden (REWE)",
        "width": 10.4,
        "closed": False,
        "kind": "main",
        "points": [
            [-56.2, -186.0],  # Anschluss direkt im Kreisverkehr West!
            [-125, -172],     # Zwischen Volksbank & Praxis Dr. Bufler
            [-218, -144],     # Bahnhofstraße West
            [-335, -108],     # Bahnhofsplatz Nord
            [-418, -96],      # Bahnhof Westkurve
        ],
    },
    {
        "id": "wangener_vorstadt",
        "name": "Wangener Straße / Obere Vorstadtstraße / Kemptener Straße",
        "width": 10.8,
        "closed": False,
        "kind": "main",
        "points": [
            [-475, 165],
            [-330, 195],
            [-180, 198],
            [-45, 195],
            [75, 185],
            [145, 130],
            [152, 38],
            [248, 76],
            [355, 118],
            [485, 128],
        ],
    },
    {
        "id": "festhalle_friedhof",
        "name": "Seelhausweg (Friedhof & Festhalle)",
        "width": 9.4,
        "closed": False,
        "kind": "spur",
        "points": [
            [158, 42],
            [138, 142],
            [116, 240],
            [75, 295],     # Festhalle Vorplatz (Seelhausweg 6)
            [-22, 265],    # Konrad-Adenauer-Platz / Park
            [-55, 195],    # Anschluss Wangener Straße
        ],
    },
    {
        "id": "memminger_nord",
        "name": "Memminger Straße (Nord)",
        "width": 10.0,
        "closed": False,
        "kind": "spur",
        "points": [
            [135, -296],
            [118, -368],
        ],
    },
    {
        "id": "wurzacher_nordwest",
        "name": "Eschachstraße / Wurzacher Str. (Nordwest)",
        "width": 9.6,
        "closed": False,
        "kind": "spur",
        "points": [
            [-56.2, -186.0],  # Anschluss direkt im Kreisverkehr NW!
            [-95, -234],      # Eschachstraße
            [-152, -294],     # Weiter Richtung Nordwest
            [-218, -365],
        ],
    },
    {
        "id": "wilhelmshoehe",
        "name": "Wilhelmshöhe-Bergstraße",
        "width": 9.0,
        "closed": False,
        "kind": "mountain",
        "points": [
            [256, -55],    # Abzweig Oberer Graben
            [338, -18],    # Hoherbergweg Anstieg
            [435, -45],    # Ost-Serpentine
            [458, -125],   # Südost-Gipfelkurve
            [395, -135],   # Gipfelplateau Wilhelmshöhe
            [348, -205],   # Nord-Abfahrt
            [285, -250],   # Hang-Rückfahrt
            [218, -258],   # Anschluss Oberer Graben Nordost
        ],
    },
]

STADTBACH_POINTS = [
    [-228, -355],
    [-162, -285],
    [-106, -225],
    [-76, -155],
    [-54, -48],
    [-12, 72],
    [-28, 195],
    [-90, 355],
]
STADTBACH_WIDTH = 5.2

# Ausgewählte DTK10-Straßenachsen (R1, R3, R4, R5, R6, R9, R11) anbinden (ersetzt alten 2-Pkt-Stub memminger_nord)
if os.path.exists(SELECTED_ROADS_JSON):
    with open(SELECTED_ROADS_JSON, "r", encoding="utf-8") as rf:
        _extra_roads = json.load(rf)
        if _extra_roads:
            ROADS = [r for r in ROADS if r.get("id") != "memminger_nord"] + _extra_roads

ALTSTADT_RING_POLY = next((r["points"] for r in ROADS if r.get("id") == "altstadtring"), ROADS[0]["points"])

# Ausgewählte DTK10-Gewässer laden (Stadtweiher, Repsweiher, Ochsenweiher, Krahofweiher + komplette Eschach & Stadtweiher-Abfluss)
SELECTED_LAKES = []
SELECTED_STREAMS = []
if os.path.exists(SELECTED_WATERS_JSON):
    with open(SELECTED_WATERS_JSON, "r", encoding="utf-8") as wf:
        _wdata = json.load(wf)
        SELECTED_LAKES = _wdata.get("lakes", [])
        SELECTED_STREAMS = _wdata.get("streams", [])
        for _st in SELECTED_STREAMS:
            if _st.get("id") == "stadtbach" and len(_st.get("points", [])) >= 2:
                STADTBACH_POINTS = _st["points"]
                STADTBACH_WIDTH = float(_st.get("width", 5.6))

ROUNDABOUT_CENTER = (-56.2, -186.0)
ROUNDABOUT_RADIUS = 16.5

# =========================================================================
# HILFSFUNKTIONEN: CATMULL-ROM SPLINE & ABSTAND ZU STRASSEN
# =========================================================================
def catmull_rom_point(p0, p1, p2, p3, t):
    t2 = t * t
    t3 = t2 * t
    x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
    z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    return (x, z)

def sample_spline_segments(points, closed, half_width, samples_per_seg=14):
    n = len(points)
    pts = []
    seg_count = n if closed else n - 1
    for i in range(seg_count):
        if closed:
            p0 = points[(i - 1) % n]
            p1 = points[i % n]
            p2 = points[(i + 1) % n]
            p3 = points[(i + 2) % n]
        else:
            p0 = points[max(0, i - 1)]
            p1 = points[i]
            p2 = points[min(n - 1, i + 1)]
            p3 = points[min(n - 1, i + 2)]
        for s in range(samples_per_seg):
            pts.append(catmull_rom_point(p0, p1, p2, p3, s / samples_per_seg))
    if not closed:
        pts.append((points[-1][0], points[-1][1]))

    segs = []
    m = len(pts)
    cnt = m if closed else m - 1
    for i in range(cnt):
        ax, az = pts[i]
        bx, bz = pts[(i + 1) % m]
        segs.append((ax, az, bx, bz, half_width))
    return segs

ALL_ROAD_SEGS = []
for rd in ROADS:
    ALL_ROAD_SEGS.extend(sample_spline_segments(rd["points"], rd["closed"], rd["width"] * 0.5, 12))

BACH_SEGS = sample_spline_segments(STADTBACH_POINTS, False, STADTBACH_WIDTH * 0.5, 12)

def point_to_segments_dist(x, z, segs):
    """Returns (signed_edge_dist, closest_x, closest_z, half_w) where <0 means inside road."""
    best_edge = 1e9
    best_cx, best_cz, best_hw = x, z, 0.0
    for ax, az, bx, bz, hw in segs:
        dx = bx - ax
        dz = bz - az
        l2 = dx * dx + dz * dz
        t = 0.0 if l2 < 1e-6 else max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2))
        cx = ax + dx * t
        cz = az + dz * t
        dist = math.hypot(x - cx, z - cz)
        edge = dist - hw
        if edge < best_edge:
            best_edge = edge
            best_cx, best_cz, best_hw = cx, cz, hw
    return best_edge, best_cx, best_cz, best_hw

# =========================================================================
# 2. DGM1-TERRAIN LADEN, GLÄTTEN & WILHELMSHÖHE DRAMATISIEREN
# =========================================================================
print(f"1) Lade echtes DGM1-Terrain ({int(TERR_SIZE_X)} x {int(TERR_SIZE_Z)} m aus {len(DGM1_ZIPS)} DGM1-Archiven)...")
cols = TERR_SEG_X + 1
rows = TERR_SEG_Z + 1
min_x = TERR_CENTER_X - TERR_SIZE_X * 0.5
min_z = TERR_CENTER_Z - TERR_SIZE_Z * 0.5
cell_x = TERR_SIZE_X / TERR_SEG_X
cell_z = TERR_SIZE_Z / TERR_SEG_Z

z_sum = [0.0] * (cols * rows)
z_cnt = [0] * (cols * rows)

for dgm_zip_path in DGM1_ZIPS:
    print("  Archiv:", os.path.basename(dgm_zip_path))
    with zipfile.ZipFile(dgm_zip_path) as zf:
        for name in sorted(n for n in zf.namelist() if n.endswith(".xyz")):
            print("   Lese", name)
            with zf.open(name) as f:
                for idx, line in enumerate(f):
                    if idx % 4 != 0:
                        continue
                    parts = line.split()
                    if len(parts) < 3:
                        continue
                    wx = float(parts[0]) - CENTER_E
                    wz = CENTER_N - float(parts[1])
                    if wx < min_x - cell_x or wx > min_x + TERR_SIZE_X + cell_x:
                        continue
                    if wz < min_z - cell_z or wz > min_z + TERR_SIZE_Z + cell_z:
                        continue
                    c = int(round((wx - min_x) / cell_x))
                    r = int(round((wz - min_z) / cell_z))
                    if 0 <= c < cols and 0 <= r < rows:
                        ci = r * cols + c
                        z_sum[ci] += float(parts[2])
                        z_cnt[ci] += 1

heights = [0.0] * (cols * rows)
for i in range(cols * rows):
    if z_cnt[i] > 0:
        heights[i] = (z_sum[i] / z_cnt[i]) - REF_ELEV_M
    else:
        heights[i] = 0.0

# Fehlende Randzellen (falls vorhanden) per Nachbar füllen
for r in range(rows):
    for c in range(cols):
        i = r * cols + c
        if z_cnt[i] == 0:
            acc, n = 0.0, 0
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    rr, cc = r + dr, c + dc
                    if 0 <= rr < rows and 0 <= cc < cols and z_cnt[rr * cols + cc] > 0:
                        acc += heights[rr * cols + cc]
                        n += 1
            if n > 0:
                heights[i] = acc / n

# Sanftes 2-Pass-Smoothing für butterweiches Arcade-Fahrgefühl (behält alle Hügel!)
for _ in range(2):
    prev = heights[:]
    for r in range(1, rows - 1):
        for c in range(1, cols - 1):
            i = r * cols + c
            heights[i] = (
                prev[i] * 4.0
                + prev[i - 1] + prev[i + 1] + prev[i - cols] + prev[i + cols]
                + 0.5 * (prev[i - cols - 1] + prev[i - cols + 1] + prev[i + cols - 1] + prev[i + cols + 1])
            ) / 10.0

# Dramatische Wilhelmshöhe-Überhöhung (wie gewünscht: Berg oberhalb +5 m um ~1.28x plastischer!)
def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3.0 - 2.0 * t)

for r in range(rows):
    wz = min_z + r * cell_z
    for c in range(cols):
        wx = min_x + c * cell_x
        i = r * cols + c
        h = heights[i]
        # Hügel & Wilhelmshöhe oberhalb +5 m sanft plastischer betonen (~1.16x)
        if h > 5.0:
            h += (h - 5.0) * 0.16
        # Sanfter natürlicher Auslauf nur am ganz äußeren 140 m Rand der 3.8 x 3.8 km Welt Richtung 0 m
        margin_x = min(wx - min_x, (min_x + TERR_SIZE_X) - wx)
        margin_z = min(wz - min_z, (min_z + TERR_SIZE_Z) - wz)
        edge_dist = min(margin_x, margin_z)
        if edge_dist < 140.0:
            fade = smoothstep(0.0, 140.0, edge_dist)
            h *= fade
        heights[i] = h

# Sanftes Straßenbett-Glätten direkt unter allen Straßen (per schnellem Segment-BBox-Pass -> < 1s!)
prev = heights[:]
road_smooth_cells = set()
for ax, az, bx, bz, hw in ALL_ROAD_SEGS:
    pad = hw + 10.0
    c0 = max(2, int((min(ax, bx) - pad - min_x) / cell_x))
    c1 = min(cols - 3, int((max(ax, bx) + pad - min_x) / cell_x) + 1)
    r0 = max(2, int((min(az, bz) - pad - min_z) / cell_z))
    r1 = min(rows - 3, int((max(az, bz) + pad - min_z) / cell_z) + 1)
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1):
            road_smooth_cells.add((r, c))

for r, c in road_smooth_cells:
    wx = min_x + c * cell_x
    wz = min_z + r * cell_z
    d_road, _, _, _ = point_to_segments_dist(wx, wz, ALL_ROAD_SEGS)
    if d_road < 5.5:
        acc = 0.0
        for dr in (-2, -1, 0, 1, 2):
            for dc in (-2, -1, 0, 1, 2):
                acc += prev[(r + dr) * cols + (c + dc)]
        avg = acc / 25.0
        w = 1.0 - smoothstep(-1.5, 5.5, d_road)
        i = r * cols + c
        heights[i] = prev[i] * (1.0 - 0.72 * w) + avg * (0.72 * w)

# Ausgewählte stehende Gewässer (Stadtweiher, Repsweiher, Ochsenweiher, Krahofweiher) als echte 3D-Seebecken einmodellieren!
def point_in_poly_2d(px, pz, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, zi = poly[i][0], poly[i][1]
        xj, zj = poly[j][0], poly[j][1]
        if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / ((zj - zi) or 1e-9) + xi):
            inside = not inside
        j = i
    return inside

def dist_to_poly_edges(px, pz, poly):
    best_sq = 1e18
    n = len(poly)
    for i in range(n):
        ax, az = poly[i][0], poly[i][1]
        bx, bz = poly[(i + 1) % n][0], poly[(i + 1) % n][1]
        abx, abz = bx - ax, bz - az
        lsq = abx * abx + abz * abz
        if lsq < 1e-6:
            d2 = (px - ax) ** 2 + (pz - az) ** 2
        else:
            t = max(0.0, min(1.0, ((px - ax) * abx + (pz - az) * abz) / lsq))
            dx = px - (ax + t * abx)
            dz = pz - (az + t * abz)
            d2 = dx * dx + dz * dz
        if d2 < best_sq:
            best_sq = d2
    return math.sqrt(best_sq)

PROCESSED_LAKES = []
for lk in SELECTED_LAKES:
    poly = lk["points"]
    if len(poly) < 3:
        continue
    xs = [p[0] for p in poly]
    zs = [p[1] for p in poly]
    lx0, lx1 = min(xs) - 18.0, max(xs) + 18.0
    lz0, lz1 = min(zs) - 18.0, max(zs) + 18.0
    # Natürliche Wasserhöhe = Median der DGM1-Höhen innerhalb des Sees
    inside_hs = []
    r0 = max(1, int((lz0 - min_z) / cell_z))
    r1 = min(rows - 2, int((lz1 - min_z) / cell_z) + 1)
    c0 = max(1, int((lx0 - min_x) / cell_x))
    c1 = min(cols - 2, int((lx1 - min_x) / cell_x) + 1)
    for r in range(r0, r1 + 1):
        wz = min_z + r * cell_z
        for c in range(c0, c1 + 1):
            wx = min_x + c * cell_x
            if point_in_poly_2d(wx, wz, poly):
                inside_hs.append(heights[r * cols + c])
    inside_hs.sort()
    water_y = inside_hs[len(inside_hs) // 2] if inside_hs else 0.0
    # Sanftes Seebecken (-2.3 m tief) + 12 m Uferböschung um die Wasserfläche
    for r in range(r0, r1 + 1):
        wz = min_z + r * cell_z
        for c in range(c0, c1 + 1):
            wx = min_x + c * cell_x
            inside = point_in_poly_2d(wx, wz, poly)
            de = dist_to_poly_edges(wx, wz, poly)
            idx_v = r * cols + c
            if inside:
                t_deep = smoothstep(0.0, 14.0, de)
                target_h = water_y - 0.55 - 1.85 * t_deep
                heights[idx_v] = min(heights[idx_v], target_h)
            elif de < 14.0:
                t_bank = 1.0 - smoothstep(0.0, 14.0, de)
                rim_h = water_y + 0.35
                # Sanfter Übergang zum Seeufer ohne künstliche Stufe
                if heights[idx_v] > rim_h:
                    heights[idx_v] = heights[idx_v] * (1.0 - 0.45 * t_bank) + rim_h * (0.45 * t_bank)
                else:
                    heights[idx_v] = heights[idx_v] * (1.0 - 0.6 * t_bank) + rim_h * (0.6 * t_bank)
    PROCESSED_LAKES.append({
        "id": lk["id"],
        "name": lk["name"],
        "waterY": round(water_y, 2),
        "points": poly,
    })
    print(f"   See eingearbeitet: {lk['name']:24s} waterY={water_y:6.2f} m ({len(poly)} Punkte)")

# Kreisverkehr-Fläche sauber einebnen (Bachbett wird im Browser live & verschiebbar von terrainSystem.js eingeschnitten!)
rb_cx, rb_cz = ROUNDABOUT_CENTER
for r in range(1, rows - 1):
    wz = min_z + r * cell_z
    for c in range(1, cols - 1):
        wx = min_x + c * cell_x
        d_rb = math.hypot(wx - rb_cx, wz - rb_cz)
        if d_rb < ROUNDABOUT_RADIUS + 8.0:
            t_flat = 1.0 - smoothstep(ROUNDABOUT_RADIUS - 1.0, ROUNDABOUT_RADIUS + 8.0, d_rb)
            rb_base_h = -0.2
            heights[r * cols + c] = heights[r * cols + c] * (1.0 - t_flat) + rb_base_h * t_flat

def sample_terrain_h(wx, wz):
    fx = (wx - min_x) / cell_x
    fz = (wz - min_z) / cell_z
    if fx < 0 or fz < 0 or fx >= TERR_SEG_X or fz >= TERR_SEG_Z:
        return 0.0
    c0 = int(fx)
    r0 = int(fz)
    tx = fx - c0
    tz = fz - r0
    i00 = r0 * cols + c0
    h0 = heights[i00] + (heights[i00 + 1] - heights[i00]) * tx
    h1 = heights[i00 + cols] + (heights[i00 + cols + 1] - heights[i00 + cols]) * tx
    return h0 + (h1 - h0) * tz

h_min = min(heights)
h_max = max(heights)
print(f"   Terrain fertig: {cols}x{rows} Vertices, Höhe relativ zur Altstadt: {h_min:.2f} m .. +{h_max:.2f} m")

# Packe Höhen in Int16Array (Zentimeter = 0.01 m Genauigkeit) -> Base64
terr_i16 = bytearray(cols * rows * 2)
for idx, h in enumerate(heights):
    cm = max(-32000, min(32000, int(round(h * 100.0))))
    struct.pack_into("<h", terr_i16, idx * 2, cm)
terr_b64 = base64.b64encode(bytes(terr_i16)).decode("ascii")

# =========================================================================
# 3. ECHTE 3D-LoD2-GEBÄUDE EXTRAHIEREN, TRIANGULIEREN & AUSFILTERN
# =========================================================================
print(f"2) Extrahiere 3D-LoD2-Gebäude aus {len(LOD2_ZIPS)} Archiven (Kernstadt E2..H4 + symbolische Vorstadt-Kulisse)...")

NS_BLDG = "{http://www.opengis.net/citygml/building/1.0}"
NS_GML = "{http://www.opengis.net/gml}"
NS_XAL = "{urn:oasis:names:tc:ciq:xsdschema:xAL:2.0}"

def parse_poslist_3d(text):
    vals = text.strip().split()
    pts = []
    for i in range(0, len(vals) - 2, 3):
        wx = float(vals[i]) - CENTER_E
        wz = CENTER_N - float(vals[i + 1])
        wy = float(vals[i + 2]) - REF_ELEV_M
        pts.append((wx, wy, wz))
    if len(pts) > 1 and (abs(pts[0][0] - pts[-1][0]) < 1e-4 and abs(pts[0][1] - pts[-1][1]) < 1e-4 and abs(pts[0][2] - pts[-1][2]) < 1e-4):
        pts.pop()
    # Doppelte aufeinanderfolgende Punkte entfernen
    clean = []
    for p in pts:
        if not clean or (abs(p[0] - clean[-1][0]) + abs(p[1] - clean[-1][1]) + abs(p[2] - clean[-1][2]) > 0.03):
            clean.append(p)
    if len(clean) > 1 and (abs(clean[0][0] - clean[-1][0]) + abs(clean[0][1] - clean[-1][1]) + abs(clean[0][2] - clean[-1][2]) <= 0.03):
        clean.pop()
    return clean

def poly_area_xz(pts):
    if len(pts) < 3:
        return 0.0
    a = 0.0
    n = len(pts)
    for i in range(n):
        a += pts[i][0] * pts[(i + 1) % n][2] - pts[(i + 1) % n][0] * pts[i][2]
    return abs(a) * 0.5

def triangulate_3d_polygon(pts, force_up_y=False):
    """Trianguliert ein planares 3D-Polygon (auch konkave L/U-Formen) per Ear-Clipping."""
    n = len(pts)
    if n < 3:
        return []
    if n == 3:
        p0, p1, p2 = pts
        if force_up_y:
            ux, uy, uz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
            vx, vy, vz = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
            ny = uz * vx - ux * vz
            if ny < 0:
                return [(p0, p2, p1)]
        return [(p0, p1, p2)]

    # Newell-Normale berechnen
    nx = ny = nz = 0.0
    for i in range(n):
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        nx += (p1[1] - p2[1]) * (p1[2] + p2[2])
        ny += (p1[2] - p2[2]) * (p1[0] + p2[0])
        nz += (p1[0] - p2[0]) * (p1[1] + p2[1])
    nl = math.sqrt(nx * nx + ny * ny + nz * nz)
    if nl < 1e-6:
        return []
    nx /= nl; ny /= nl; nz /= nl

    # Bei Dachflächen sicherstellen, dass Normale nach oben (+Y) zeigt
    work_pts = list(pts)
    if force_up_y and ny < 0:
        work_pts.reverse()
        nx, ny, nz = -nx, -ny, -nz

    # Orthonormale 2D-Basis (u, v) auf der Polygonebene
    if abs(ny) < 0.9:
        rx, ry, rz = 0.0, 1.0, 0.0
    else:
        rx, ry, rz = 1.0, 0.0, 0.0
    # u = normalize(r x n)
    ux = ry * nz - rz * ny
    uy = rz * nx - rx * nz
    uz = rx * ny - ry * nx
    ul = math.sqrt(ux * ux + uy * uy + uz * uz)
    if ul < 1e-6:
        return []
    ux /= ul; uy /= ul; uz /= ul
    # v = n x u
    vx = ny * uz - nz * uy
    vy = nz * ux - nx * uz
    vz = nx * uy - ny * ux

    p0 = work_pts[0]
    pts2d = []
    for p in work_pts:
        dx, dy, dz = p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]
        pts2d.append((dx * ux + dy * uy + dz * uz, dx * vx + dy * vy + dz * vz))

    # Signed area in 2D -> sicherstellen, dass CCW (> 0)
    area2 = 0.0
    for i in range(n):
        x1, y1 = pts2d[i]
        x2, y2 = pts2d[(i + 1) % n]
        area2 += x1 * y2 - x2 * y1
    flipped = False
    idxs = list(range(n))
    if area2 < 0:
        idxs.reverse()
        flipped = True

    def cross2(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    def pt_in_tri(p, a, b, c):
        c1 = cross2(a, b, p)
        c2 = cross2(b, c, p)
        c3 = cross2(c, a, p)
        return c1 >= -1e-6 and c2 >= -1e-6 and c3 >= -1e-6

    tris = []
    guard = 0
    while len(idxs) > 3 and guard < n * n + 20:
        guard += 1
        ear_found = False
        m = len(idxs)
        for i in range(m):
            ia = idxs[(i - 1) % m]
            ib = idxs[i]
            ic = idxs[(i + 1) % m]
            a, b, c = pts2d[ia], pts2d[ib], pts2d[ic]
            if cross2(a, b, c) <= 1e-7:
                continue
            inside = False
            for j in range(m):
                ij = idxs[j]
                if ij == ia or ij == ib or ij == ic:
                    continue
                if pt_in_tri(pts2d[ij], a, b, c):
                    inside = True
                    break
            if not inside:
                if flipped:
                    tris.append((work_pts[ia], work_pts[ic], work_pts[ib]))
                else:
                    tris.append((work_pts[ia], work_pts[ib], work_pts[ic]))
                idxs.pop(i)
                ear_found = True
                break
        if not ear_found:
            # Fallback fan für leicht entartete Polygone
            for k in range(1, len(idxs) - 1):
                if flipped:
                    tris.append((work_pts[idxs[0]], work_pts[idxs[k + 1]], work_pts[idxs[k]]))
                else:
                    tris.append((work_pts[idxs[0]], work_pts[idxs[k]], work_pts[idxs[k + 1]]))
            idxs = []
            break

    if len(idxs) == 3:
        if flipped:
            tris.append((work_pts[idxs[0]], work_pts[idxs[2]], work_pts[idxs[1]]))
        else:
            tris.append((work_pts[idxs[0]], work_pts[idxs[1]], work_pts[idxs[2]]))
    return tris

# Bekannte Leutkircher Wahrzeichen-Labels für den In-Game-Inspektor
LANDMARK_OVERRIDES = {
    "Marienplatz 2": ("Kath. Pfarrkirche St. Martin", "church"),
    "Martin-Luther-Platz 1": ("Evang. Dreifaltigkeitskirche", "church"),
    "Marktstraße 26": ("Historisches Rathaus", "rathaus"),
    "Gänsbühl 9": ("Bockgebäude am Gänsbühl", "landmark"),
    "Kornhausstraße 2": ("Historisches Kornhaus", "kornhaus"),
    "Seelhausweg 6": ("Festhalle Leutkirch", "landmark"),
    "Bahnhofsarkaden 1, 1/1, 3": ("Bahnhofsarkaden (REWE Ost)", "commercial"),
    "Bahnhofsarkaden 11, 5, 7, 9": ("Bahnhofsarkaden (REWE Mitte)", "commercial"),
    "Bahnhofsarkaden 19": ("Bahnhofsarkaden West", "commercial"),
    "Bahnhof 1": ("Bahnhof Leutkirch", "landmark"),
    "Bahnhof 11": ("Bahnhof Empfangsgebäude", "landmark"),
    "Bahnhofsarkaden 19": ("Bahnhofsarkaden (West)", "commercial"),
    "Bahnhofsarkaden 1, 1/1, 3": ("Bahnhofsarkaden (Ost / REWE)", "commercial"),
    "Obere Vorstadtstraße 1": ("Werdich Eckhaus (WEHR DICH!)", "werdich"),
    "Karlstraße 2": ("Amtsgericht / Historisches Eck-Erkerhaus", "amtsgericht"),
    "Wilhelmshöhe 1": ("Wilhelmshöhe Pavillon", "landmark"),
    "Konrad-Adenauer-Platz 1": ("Schulzentrum Süd", "landmark"),
    "Konrad-Adenauer-Platz 3": ("Schulzentrum / Sporthalle", "landmark"),
}

# Diese 10 realen Standorte werden durch unsere handgebauten Hero- & Custom-Modelle ersetzt!
HERO_REPLACED_ADDRESSES = {
    "Marienplatz 2",
    "Martin-Luther-Platz 1",
    "Marktstraße 26",
    "Marktstraße 1",
    "Gänsbühl 9",
    "Kornhausstraße 2",
    "Marktstraße 32",
    "Untere Grabenstraße 39",
    "Oberer Graben 17",
    "Wilhelmshöhe 1",
}
HERO_KEEP_OUT_CIRCLES = [
    (208.0, -46.2, 20.0),   # St. Martin
    (13.2, -89.1, 18.0),    # Dreifaltigkeitskirche
    (171.5, -155.0, 16.5),  # Rathaus (frei an Marktstraße)
    (188.2, -215.4, 12.0),  # Bockgebäude
    (202.0, -211.4, 7.5),   # Bockturm
    (124.5, -209.9, 12.5),  # Kornhaus
    (128.0, -238.0, 11.5),  # Gotisches Haus
    (263.5, -23.1, 6.5),    # Pulverturm
    (128.4, 24.0, 13.5),    # Werdich ("WEHR DICH!") exakt an Marktstraße 1 (ehem. lod2_108)
    (82.4, -323.9, 16.5),   # Historisches Eck-Erkerhaus (Untere Grabenstraße 39 / ehem. lod2_060)
    (273.3, -172.6, 17.5),  # Grundschule Oberer Graben (Oberer Graben 17 / ehem. lod2_010)
    (-56.2, -186.0, 19.5),  # Kreisverkehr Untere Grabenstraße / Bahnhofstraße / Eschachstraße freihalten!
    (398.1, -90.3, 10.0),   # Wilhelmshöhe Pavillon
]
WISHLIST_STREETS = {"Buchenweg", "Balterazhofer Straße"}

raw_candidates = []
for lod2_zip_path in LOD2_ZIPS:
    print("  Archiv:", os.path.basename(lod2_zip_path))
    with zipfile.ZipFile(lod2_zip_path) as zf:
        for name in sorted(n for n in zf.namelist() if n.endswith(".gml")):
            with zf.open(name) as f:
                for event, elem in ET.iterparse(f, events=("end",)):
                    if elem.tag != NS_BLDG + "Building":
                        continue
                    fn_el = elem.find(NS_BLDG + "function")
                    fn = fn_el.text.strip() if fn_el is not None and fn_el.text else ""
                    # Strommasten ausschließen
                    if fn.startswith("51002_"):
                        elem.clear()
                        continue

                    # Grundriss prüfen (Kernstadt E2..H4 oder erweiterter 3.8x3.8km-Korridor)
                    ground_polys = []
                    best_area = 0.0
                    best_gpoly = None
                    for gs in elem.findall(".//" + NS_BLDG + "GroundSurface"):
                        for pl in gs.findall(".//" + NS_GML + "posList"):
                            if pl.text:
                                pts = parse_poslist_3d(pl.text)
                                a = poly_area_xz(pts)
                                if a > best_area:
                                    best_area = a
                                    best_gpoly = pts
                                if a > 2.0:
                                    ground_polys.append(pts)

                    if not best_gpoly:
                        elem.clear()
                        continue

                    cx = sum(p[0] for p in best_gpoly) / len(best_gpoly)
                    cz = sum(p[2] for p in best_gpoly) / len(best_gpoly)
                    st_el = elem.find(".//" + NS_XAL + "ThoroughfareName")
                    street = st_el.text.strip() if st_el is not None and st_el.text else ""
                    hn_el = elem.find(".//" + NS_XAL + "ThoroughfareNumber")
                    hnum = hn_el.text.strip() if hn_el is not None and hn_el.text else ""
                    addr = f"{street} {hnum}".strip() if street else ""

                    in_core = (BLDG_MIN_X + 6 <= cx <= BLDG_MAX_X - 6 and BLDG_MIN_Z + 6 <= cz <= BLDG_MAX_Z - 6)
                    in_altstadt = point_in_poly_2d(cx, cz, ALTSTADT_RING_POLY)
                    is_wishlist_street = street in WISHLIST_STREETS
                    is_pfingstweide_zone = (500.0 <= cx <= 920.0 and -1560.0 <= cz <= -1150.0)
                    is_wishlist = False
                    wishlist_kind = ""
                    if is_wishlist_street:
                        is_wishlist = True
                        wishlist_kind = "buchenweg" if street == "Buchenweg" else "balterazhofer"

                    if not in_core:
                        if not (-1340.0 <= cx <= 2340.0 and -2465.0 <= cz <= 1215.0):
                            elem.clear()
                            continue
                        if is_wishlist_street:
                            if best_area < 48.0:
                                elem.clear()
                                continue
                        elif is_pfingstweide_zone:
                            if best_area < 120.0:
                                elem.clear()
                                continue
                        elif best_area < 110.0:
                            elem.clear()
                            continue

                    mh_el = elem.find(NS_BLDG + "measuredHeight")
                    mh = float(mh_el.text.strip()) if mh_el is not None and mh_el.text else 0.0

                    # Nur echte historische Türme (CityGML-Code 51001_*, z.B. Bockturm & Pulverturm), NICHT normale 15m-Altstadthäuser!
                    is_tower = fn.startswith("51001_") and best_area < 80.0
                    is_wilhelmshoehe = "Wilhelmshöhe" in street
                    if in_core:
                        # Kleinstschuppen rausfiltern (im Altstadt-Ring ab 28 m², sonst ab 40 m²), außer Türme oder Wilhelmshöhe!
                        min_core_area = 28.0 if in_altstadt else 40.0
                        if best_area < min_core_area and not is_tower and not is_wilhelmshoehe:
                            elem.clear()
                            continue

                    # Korrupte CityGML-Ausreißer-Spitzen (z.B. Brühlstraße 3 mit 67.7m Lidar-Fehler!) filtern/kappen
                    max_mh = 36.0 if is_pfingstweide_zone else 34.0
                    if mh > max_mh and not is_tower and not fn.startswith("31001_304"):
                        elem.clear()
                        continue

                    corridor_ok = True
                    if not in_core:
                        if not is_wishlist_street:
                            # Korridor-Filter: nur entlang der ausgewählten Straßen oder nahe der 4 Weiher
                            d_road_edge = point_to_segments_dist(cx, cz, ALL_ROAD_SEGS)[0]
                            max_road_dist = 165.0 if best_area >= 450.0 else 75.0
                            near_road = d_road_edge <= max_road_dist
                            near_lake = any(dist_to_poly_edges(cx, cz, lk["points"]) <= 70.0 for lk in PROCESSED_LAKES)
                            corridor_ok = near_road or near_lake
                            if not corridor_ok and not is_pfingstweide_zone:
                                elem.clear()
                                continue
                        # Seen- & Bach-Freischnitt (auch für Whitelist-Straßen, damit kein Haus im Stadtweiher steht!)
                        in_or_near_lake = any(
                            point_in_poly_2d(cx, cz, lk["points"]) or dist_to_poly_edges(cx, cz, lk["points"]) < 6.0
                            for lk in PROCESSED_LAKES
                        )
                        if in_or_near_lake:
                            elem.clear()
                            continue
                        if point_to_segments_dist(cx, cz, BACH_SEGS)[0] < 3.5:
                            elem.clear()
                            continue

                    rt_el = elem.find(NS_BLDG + "roofType")
                    rt = rt_el.text.strip() if rt_el is not None and rt_el.text else ""

                    # Sammle WallSurface & RoofSurface Polygone
                    walls_raw = []
                    roofs_raw = []
                    min_y = 1e9
                    max_y = -1e9
                    for ws in elem.findall(".//" + NS_BLDG + "WallSurface"):
                        for pl in ws.findall(".//" + NS_GML + "posList"):
                            if pl.text:
                                pts = parse_poslist_3d(pl.text)
                                if len(pts) >= 3:
                                    walls_raw.append(pts)
                                    for p in pts:
                                        if p[1] < min_y: min_y = p[1]
                                        if p[1] > max_y: max_y = p[1]
                    for rs in elem.findall(".//" + NS_BLDG + "RoofSurface"):
                        for pl in rs.findall(".//" + NS_GML + "posList"):
                            if pl.text:
                                pts = parse_poslist_3d(pl.text)
                                if len(pts) >= 3:
                                    roofs_raw.append(pts)
                                    for p in pts:
                                        if p[1] < min_y: min_y = p[1]
                                        if p[1] > max_y: max_y = p[1]

                    if not walls_raw and not roofs_raw:
                        elem.clear()
                        continue

                    true_h = max(mh, (max_y - min_y) if max_y > min_y else 0.0)
                    if mh < 0.5 and max_y > min_y:
                        mh = max_y - min_y

                    # Pfingstweide-Hochhäuser anhand echter 3D-Höhe (>= 14.5 m) aufnehmen!
                    if not in_core and is_pfingstweide_zone and not is_wishlist_street:
                        if true_h >= 14.5:
                            is_wishlist = True
                            wishlist_kind = "pfingstweide"
                        elif not corridor_ok or best_area < 110.0:
                            elem.clear()
                            continue

                    # Radius für Straßen- & E4/F4-Abstandsprüfung
                    max_r = max(math.hypot(p[0] - cx, p[2] - cz) for p in best_gpoly)

                    raw_candidates.append({
                        "cx": cx,
                        "cz": cz,
                        "min_y": min_y,
                        "max_y": max_y,
                        "h": mh,
                        "area": best_area,
                        "radius": max_r,
                        "fn": fn,
                        "rt": rt,
                        "addr": addr,
                        "is_tower": is_tower,
                        "is_wilhelmshoehe": is_wilhelmshoehe,
                        "in_core": in_core,
                        "in_altstadt": in_altstadt,
                        "is_wishlist": is_wishlist,
                        "wishlist_kind": wishlist_kind,
                        "gpoly": best_gpoly,
                        "walls": walls_raw,
                        "roofs": roofs_raw,
                    })
                    elem.clear()

core_raw_cnt = sum(1 for b in raw_candidates if b["in_core"])
outer_raw_cnt = len(raw_candidates) - core_raw_cnt
print(f"   Rohkandidaten: {len(raw_candidates)} (Kernstadt E2..H4: {core_raw_cnt}, Vorstadt-Korridor: {outer_raw_cnt})")

# Sortiere Kernstadt zuerst (stabile IDs), dann größere / wichtigere Gebäude zuerst!
raw_candidates.sort(key=lambda b: (
    0 if b["in_core"] else 1,
    0 if (b["addr"] in LANDMARK_OVERRIDES or b["is_tower"] or b["fn"].startswith("31001_3")) else 1,
    -b["area"]
))

# Filter + E4/F4-Ausdünnung + symbolische Vorstadt-Ausdünnung + Arcade-Straßen-Freischnitt!
kept_buildings = []
e4f4_placed = []
outer_placed = []
dropped_road = 0
dropped_e4f4 = 0
dropped_outer = 0
nudged_road = 0

for b in raw_candidates:
    cx, cz = b["cx"], b["cz"]
    addr = b["addr"]
    is_landmark = (
        addr in LANDMARK_OVERRIDES
        or b["is_tower"]
        or b["is_wilhelmshoehe"]
        or b["fn"].startswith("31001_304")  # Kirchen
        or b["fn"].startswith("31001_321")  # Festhalle
    )

    # 0) Wenn dieses LoD2-Gebäude durch eines unserer handgebauten Hero-/Custom-Modelle ersetzt wird -> überspringen!
    if addr in HERO_REPLACED_ADDRESSES or b["is_tower"]:
        continue
    # Kreisverkehr West immer freihalten
    rb_x, rb_z = ROUNDABOUT_CENTER
    if (cx - rb_x) ** 2 + (cz - rb_z) ** 2 < 19.5 * 19.5:
        continue
    in_hero_zone = False
    for hx, hz, hr in HERO_KEEP_OUT_CIRCLES:
        if hx == rb_x and hz == rb_z:
            continue
        if b.get("in_altstadt"):
            # In der Altstadt keine breiten Sperrkreise, nur unadressierte Direkt-Fragmente im 5.5 m Hero-Zentrum auslassen
            if not addr and (cx - hx) ** 2 + (cz - hz) ** 2 < 5.5 * 5.5:
                in_hero_zone = True
                break
        elif (cx - hx) ** 2 + (cz - hz) ** 2 < hr * hr:
            in_hero_zone = True
            break
    if in_hero_zone:
        continue

    # 1) Gezielte Ausdünnung in E4 & F4 (wx < 15 und wz > 125) bzw. symbolische Vorstadt-Kulisse außerhalb E2..H4
    in_e4_f4 = b["in_core"] and (cx < 15.0 and cz > 125.0)
    if in_e4_f4 and not is_landmark:
        # Große Gebäude (z. B. Gewerbe/Wohnblöcke >= 190 m²) behalten, kleine stark ausdünnen!
        if b["area"] < 190.0:
            min_gap = 26.0 if b["area"] < 110.0 else 20.0
            too_close = False
            for ox, oz in e4f4_placed:
                if (cx - ox) ** 2 + (cz - oz) ** 2 < min_gap * min_gap:
                    too_close = True
                    break
            if too_close:
                dropped_e4f4 += 1
                continue
    elif not b["in_core"]:
        if b.get("is_wishlist"):
            if b.get("wishlist_kind") == "balterazhofer":
                # Nur minimaler Dubletten-Abstand von 10 m, sonst alle Häuser behalten
                too_close = any((cx - ox) ** 2 + (cz - oz) ** 2 < 10.0 * 10.0 for ox, oz in outer_placed)
                if too_close:
                    dropped_outer += 1
                    continue
        else:
            min_gap = 24.0 if (b["area"] >= 480.0 or b["fn"].startswith("31001_304")) else 54.0
            too_close = False
            for ox, oz in outer_placed:
                if (cx - ox) ** 2 + (cz - oz) ** 2 < min_gap * min_gap:
                    too_close = True
                    break
            if too_close:
                dropped_outer += 1
                continue

    # 2) Straßen-Freischnitt: Prüfe Grundriss-Ecken + Zentrum gegen alle breiten Arcade-Straßen
    def min_poly_road_clearance(dx, dz):
        worst = 1e9
        worst_vec = (0.0, 0.0)
        pts_check = [(cx + dx, cz + dz)]
        gp = b["gpoly"]
        n = len(gp)
        for i in range(n):
            p1 = gp[i]
            p2 = gp[(i + 1) % n]
            pts_check.append((p1[0] + dx, p1[2] + dz))
            pts_check.append((p1[0] * 0.75 + p2[0] * 0.25 + dx, p1[2] * 0.75 + p2[2] * 0.25 + dz))
            pts_check.append(((p1[0] + p2[0]) * 0.5 + dx, (p1[2] + p2[2]) * 0.5 + dz))
            pts_check.append((p1[0] * 0.25 + p2[0] * 0.75 + dx, p1[2] * 0.25 + p2[2] * 0.75 + dz))
        for px, pz in pts_check:
            d_edge, rcx, rcz, _ = point_to_segments_dist(px, pz, ALL_ROAD_SEGS)
            if d_edge < worst:
                worst = d_edge
                vx = px - rcx
                vz = pz - rcz
                vl = math.hypot(vx, vz)
                if vl > 1e-4:
                    worst_vec = (vx / vl, vz / vl)
        return worst, worst_vec

    shift_x, shift_z = 0.0, 0.0
    if b.get("in_altstadt"):
        # Historische Altstadt vollständig am Original-Grundriss wiederherstellen (Nutzer schiebt/entfernt selbst im Editor)
        shift_x, shift_z = 0.0, 0.0
    else:
        min_clear = 1.0 if is_landmark else 1.4
        clr, vec = min_poly_road_clearance(0.0, 0.0)

        if clr < min_clear:
            # Versuche sanft von der Straße wegzuschieben (bis 7.5 m)
            need = min(7.5, (min_clear - clr) + 0.8)
            cand_sx = vec[0] * need
            cand_sz = vec[1] * need
            clr2, _ = min_poly_road_clearance(cand_sx, cand_sz)
            if clr2 >= 0.85:
                shift_x, shift_z = cand_sx, cand_sz
                nudged_road += 1
            elif is_landmark:
                # Wahrzeichen (z. B. Festhalle, Amtsgericht, Bahnhofsarkaden) niemals verwerfen!
                if clr2 > clr:
                    shift_x, shift_z = cand_sx, cand_sz
                    nudged_road += 1
            else:
                dropped_road += 1
                continue

        # Auch Stadtbach-Mitte freihalten (keine Häuser direkt im Wasser!)
        d_bach, _, _, _ = point_to_segments_dist(cx + shift_x, cz + shift_z, BACH_SEGS)
        if d_bach < 0.8 and not is_landmark:
            dropped_road += 1
            continue

    if in_e4_f4:
        e4f4_placed.append((cx + shift_x, cz + shift_z))
    elif not b["in_core"]:
        outer_placed.append((cx + shift_x, cz + shift_z))

    b["shift_x"] = shift_x
    b["shift_z"] = shift_z
    b["is_landmark"] = is_landmark
    kept_buildings.append(b)

core_kept_cnt = sum(1 for b in kept_buildings if b["in_core"])
altstadt_kept_cnt = sum(1 for b in kept_buildings if b.get("in_altstadt"))
outer_kept_cnt = len(kept_buildings) - core_kept_cnt
wl_buch = sum(1 for b in kept_buildings if b.get("wishlist_kind") == "buchenweg")
wl_balt = sum(1 for b in kept_buildings if b.get("wishlist_kind") == "balterazhofer")
wl_pfingst = sum(1 for b in kept_buildings if b.get("wishlist_kind") == "pfingstweide")
print(f"   Behalten: {len(kept_buildings)} Gebäude (Kernstadt E2..H4: {core_kept_cnt}, Altstadt-Ring: {altstadt_kept_cnt}, Vorstadt: {outer_kept_cnt} [Whitelist: Buchenweg={wl_buch}, Balterazhofer Str.={wl_balt}, Pfingstweide-HH={wl_pfingst}] | E4/F4: -{dropped_e4f4}, ausgedünnt: -{dropped_outer}, Straßen-Freischnitt: -{dropped_road}, abgerückt: {nudged_road})")

# =========================================================================
# 4. 3D-DREIECKE IN KOMPAKTEN INT16-BUFFER PACKEN
# =========================================================================
# Quantisierung: 0.05 m (20 Einheiten pro Meter -> +/-1638 m in Int16!)
Q = 20.0

wall_verts_i16 = bytearray()
roof_verts_i16 = bytearray()
bldg_meta = []

total_wall_tris = 0
total_roof_tris = 0

def pack_tri(buf, p0, p1, p2):
    for p in (p0, p1, p2):
        ix = max(-32000, min(32000, int(round(p[0] * Q))))
        iy = max(-32000, min(32000, int(round(p[1] * Q))))
        iz = max(-32000, min(32000, int(round(p[2] * Q))))
        buf.extend(struct.pack("<hhh", ix, iy, iz))

def point_in_poly_xz(px, pz, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, zi = poly[i][0], poly[i][2]
        xj, zj = poly[j][0], poly[j][2]
        if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / ((zj - zi) or 1e-9) + xi):
            inside = not inside
        j = i
    return inside

def compute_road_safe_interior_colliders(gpoly, shift_x, shift_z, orig_cx, orig_cz, xz_scale):
    """
    Erzeugt 1..N enge AABB-Innen-Collider streng INNERHALB des realen Gebäudegrundrisses
    und garantiert >= 1,4 m Abstand von jeder Fahrbahnkante.
    Verhindert 100 % unsichtbare Blockaden bei schrägen Gebäuden (z. B. Bahnhofsarkaden)!
    """
    poly = [
        (orig_cx + (p[0] - orig_cx) * xz_scale + shift_x, 0.0, orig_cz + (p[2] - orig_cz) * xz_scale + shift_z)
        for p in gpoly
    ]
    xs = [p[0] for p in poly]
    zs = [p[2] for p in poly]
    min_x, max_x = min(xs), max(xs)
    min_z, max_z = min(zs), max(zs)
    w = max_x - min_x
    d = max_z - min_z

    def box_is_safe(bx, bz, bw, bd):
        hw, hd = bw * 0.5, bd * 0.5
        for ox, oz in ((0, 0), (-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd), (0, -hd), (0, hd), (-hw, 0), (hw, 0)):
            d_edge, _, _, _ = point_to_segments_dist(bx + ox, bz + oz, ALL_ROAD_SEGS)
            if d_edge < 1.35:
                return False
        return True

    # Schneller Fall: kompaktes, fast achsenparalleles Haus (Bounding-Box passt fast exakt zum Grundriss)
    poly_a = poly_area_xz(poly)
    bbox_a = max(1.0, w * d)
    if poly_a / bbox_a >= 0.72 and max(w, d) <= 22.0:
        cw = max(1.8, w * 0.86)
        cd = max(1.8, d * 0.86)
        bcx = (min_x + max_x) * 0.5
        bcz = (min_z + max_z) * 0.5
        if box_is_safe(bcx, bcz, cw, cd):
            return [[round(bcx, 1), round(bcz, 1), round(cw, 1), round(cd, 1)]]

    # Allgemeiner Fall (diagonale oder große Gebäude wie Bahnhofsarkaden): Raster-Streifen streng im Grundriss!
    step = 4.5 if max(w, d) > 30.0 else 3.2
    nx = max(1, int(math.ceil(w / step)))
    nz = max(1, int(math.ceil(d / step)))
    cell_w = w / nx
    cell_d = d / nz

    boxes = []
    for iz in range(nz):
        cz_cell = min_z + (iz + 0.5) * cell_d
        run_start = None
        for ix in range(nx + 1):
            ok = False
            if ix < nx:
                cx_cell = min_x + (ix + 0.5) * cell_w
                # Nur Zellen, deren Zentrum IM Grundriss liegt UND straßenfrei sind!
                if point_in_poly_xz(cx_cell, cz_cell, poly):
                    d_edge, _, _, _ = point_to_segments_dist(cx_cell, cz_cell, ALL_ROAD_SEGS)
                    if d_edge >= 1.55 + max(cell_w, cell_d) * 0.45:
                        ok = True
            if ok and run_start is None:
                run_start = ix
            elif (not ok) and run_start is not None:
                x0 = min_x + run_start * cell_w
                x1 = min_x + ix * cell_w
                bw = max(1.5, (x1 - x0) * 0.90)
                bd = max(1.5, cell_d * 0.90)
                bx = (x0 + x1) * 0.5
                if box_is_safe(bx, cz_cell, bw, bd):
                    boxes.append([round(bx, 1), round(cz_cell, 1), round(bw, 1), round(bd, 1)])
                run_start = None
    return boxes

for idx, b in enumerate(kept_buildings):
    cx = b["cx"] + b["shift_x"]
    cz = b["cz"] + b["shift_z"]
    base_y = b["min_y"]
    # Leichte Luft-Skalierung (0.94x) für reguläre Wohnhäuser -> charmanter Spielzeug-Abstand!
    xz_scale = 1.0 if (b["is_landmark"] or b["area"] >= 350.0) else 0.94

    def to_local(p, extend_floor=False):
        lx = (p[0] - b["cx"]) * xz_scale
        lz = (p[2] - b["cz"]) * xz_scale
        ly = p[1] - base_y
        # Fundament-Schürze nach unten (-2.2 m), damit kein Haus am Wilhelmshöhe-Hang schwebt!
        if extend_floor and ly < 0.25:
            ly = -2.2
        return (lx, ly, lz)

    wall_off = total_wall_tris
    w_cnt = 0
    for poly in b["walls"]:
        lpoly = [to_local(p, extend_floor=True) for p in poly]
        for tri in triangulate_3d_polygon(lpoly, force_up_y=False):
            pack_tri(wall_verts_i16, tri[0], tri[1], tri[2])
            w_cnt += 1
    total_wall_tris += w_cnt

    roof_off = total_roof_tris
    r_cnt = 0
    for poly in b["roofs"]:
        lpoly = [to_local(p, extend_floor=False) for p in poly]
        for tri in triangulate_3d_polygon(lpoly, force_up_y=True):
            pack_tri(roof_verts_i16, tri[0], tri[1], tri[2])
            r_cnt += 1
    total_roof_tris += r_cnt

    if w_cnt == 0 and r_cnt == 0:
        continue

    # Kategorie & Name für Editor-Inspektor
    addr = b["addr"]
    if addr in LANDMARK_OVERRIDES:
        label, cat = LANDMARK_OVERRIDES[addr]
    elif b["fn"].startswith("31001_3"):
        label = addr if addr else "Öffentliches Gebäude"
        cat = "landmark"
    elif b["fn"].startswith("31001_2") or b["area"] >= 450.0:
        label = addr if addr else "Gewerbegebäude"
        cat = "commercial"
    else:
        label = addr if addr else f"Leutkirch Haus {idx + 1}"
        cat = "residential"

    is_flat = (b["rt"] == "1000")
    terr_y = sample_terrain_h(cx, cz)
    safe_cols = compute_road_safe_interior_colliders(b["gpoly"], b["shift_x"], b["shift_z"], b["cx"], b["cz"], xz_scale)

    bldg_meta.append([
        f"lod2_{idx + 1:03d}",   # 0: id
        label,                    # 1: name
        round(cx, 1),             # 2: x
        round(terr_y, 2),         # 3: y (DGM1 terrain height)
        round(cz, 1),             # 4: z
        cat,                      # 5: category
        1 if is_flat else 0,      # 6: flatRoof
        wall_off,                 # 7: wallTriOffset
        w_cnt,                    # 8: wallTriCount
        roof_off,                 # 9: roofTriOffset
        r_cnt,                    # 10: roofTriCount
        safe_cols,                # 11: road-safe interior AABB sub-colliders [[bx,bz,bw,bd],...]
    ])

wall_b64 = base64.b64encode(bytes(wall_verts_i16)).decode("ascii")
roof_b64 = base64.b64encode(bytes(roof_verts_i16)).decode("ascii")

print(f"   Trianguliert: {len(bldg_meta)} Gebäude | {total_wall_tris} Wand-Dreiecke ({len(wall_b64)//1024} KB) | {total_roof_tris} Dach-Dreiecke ({len(roof_b64)//1024} KB)")

# =========================================================================
# 5. JS-DATENMODULE SCHREIBEN
# =========================================================================
os.makedirs(os.path.dirname(OUT_TERRAIN_JS), exist_ok=True)

world_bounds = {
    "minX": round(min_x + 40.0, 1),
    "maxX": round(min_x + TERR_SIZE_X - 40.0, 1),
    "minZ": round(min_z + 40.0, 1),
    "maxZ": round(min_z + TERR_SIZE_Z - 40.0, 1),
}

with open(OUT_TERRAIN_JS, "w", encoding="utf-8") as f:
    f.write(f"// Automatisch generiert aus {len(DGM1_ZIPS)} DGM1 Open-Geodata-BW-Archiven ({int(TERR_SIZE_X)}x{int(TERR_SIZE_Z)}m)\n")
    f.write("export const GEODATA_TERRAIN = {\n")
    f.write(f"  sizeX: {TERR_SIZE_X},\n")
    f.write(f"  sizeZ: {TERR_SIZE_Z},\n")
    f.write(f"  centerX: {TERR_CENTER_X},\n")
    f.write(f"  centerZ: {TERR_CENTER_Z},\n")
    f.write(f"  segX: {TERR_SEG_X},\n")
    f.write(f"  segZ: {TERR_SEG_Z},\n")
    f.write(f"  refElevM: {REF_ELEV_M},\n")
    f.write(f"  minH: {round(h_min, 2)},\n")
    f.write(f"  maxH: {round(h_max, 2)},\n")
    f.write(f"  tileCount: {len(DGM1_ZIPS)},\n")
    f.write(f"  worldBounds: {json.dumps(world_bounds)},\n")
    f.write(f"  roads: {json.dumps(ROADS, ensure_ascii=False)},\n")
    f.write(f"  stadtbach: {json.dumps({'width': STADTBACH_WIDTH, 'points': STADTBACH_POINTS})},\n")
    f.write(f"  streams: {json.dumps(SELECTED_STREAMS, ensure_ascii=False)},\n")
    f.write(f"  lakes: {json.dumps(PROCESSED_LAKES, ensure_ascii=False)},\n")
    f.write(f'  heightsCmB64: "{terr_b64}"\n')
    f.write("};\n")

with open(OUT_BUILDINGS_JS, "w", encoding="utf-8") as f:
    f.write("// Automatisch generiert aus LoD2 CityGML Open Geodata BW (Kacheln E2..H4, gefiltert & straßenfreigeschnitten)\n")
    f.write("export const GEODATA_BUILDINGS = {\n")
    f.write(f"  quantScale: {Q},\n")
    f.write(f"  count: {len(bldg_meta)},\n")
    f.write(f'  wallTrisB64: "{wall_b64}",\n')
    f.write(f'  roofTrisB64: "{roof_b64}",\n')
    f.write("  // [id, name, x, y, z, category, isFlatRoof, wallOff, wallCnt, roofOff, roofCnt]\n")
    f.write(f"  items: {json.dumps(bldg_meta, ensure_ascii=False, separators=(',', ':'))}\n")
    f.write("};\n")

print(f"Geschrieben: {OUT_TERRAIN_JS} ({os.path.getsize(OUT_TERRAIN_JS)//1024} KB)")
print(f"Geschrieben: {OUT_BUILDINGS_JS} ({os.path.getsize(OUT_BUILDINGS_JS)//1024} KB)")

# =========================================================================
# 6. 2D-PRÜFBILD (STRAßEN vs. BEREINIGTE GEBÄUDE) RENDERN
# =========================================================================
import zlib
W, H = 1000, 750
img = bytearray(W * H * 3)
for py in range(H):
    wz = py - 375.0
    for px in range(W):
        wx = px - 500.0
        h = sample_terrain_h(wx, wz)
        t = max(0.0, min(1.0, (h - h_min) / max(1.0, h_max - h_min)))
        r = int(158 + t * 68); g = int(202 - t * 28); b = int(136 - t * 44)
        idx = (py * W + px) * 3
        img[idx], img[idx + 1], img[idx + 2] = r, g, b

def draw_seg(x1, y1, x2, y2, rad, col):
    steps = max(2, int(math.hypot(x2 - x1, y2 - y1)))
    for s in range(steps + 1):
        t = s / steps
        cx = int(x1 + (x2 - x1) * t); cy = int(y1 + (y2 - y1) * t)
        for dy in range(-rad, rad + 1):
            yy = cy + dy
            if 0 <= yy < H:
                for dx in range(-rad, rad + 1):
                    if dx * dx + dy * dy <= rad * rad:
                        xx = cx + dx
                        if 0 <= xx < W:
                            idx = (yy * W + xx) * 3
                            img[idx], img[idx + 1], img[idx + 2] = col

for ax, az, bx, bz, hw in BACH_SEGS:
    draw_seg(ax + 500, az + 375, bx + 500, bz + 375, max(2, int(hw)), (70, 155, 225))
for ax, az, bx, bz, hw in ALL_ROAD_SEGS:
    draw_seg(ax + 500, az + 375, bx + 500, bz + 375, max(3, int(hw)), (80, 86, 94))

def fill_poly(pts, col):
    if len(pts) < 3: return
    ys = [p[1] for p in pts]
    y0 = max(0, int(math.floor(min(ys))))
    y1 = min(H - 1, int(math.ceil(max(ys))))
    n = len(pts)
    for y in range(y0, y1 + 1):
        xs = []
        for i in range(n):
            x1, y_1 = pts[i]; x2, y_2 = pts[(i + 1) % n]
            if (y_1 <= y < y_2) or (y_2 <= y < y_1):
                xs.append(x1 + (y - y_1) * (x2 - x1) / (y_2 - y_1))
        xs.sort()
        for k in range(0, len(xs) - 1, 2):
            xa = max(0, int(math.floor(xs[k])))
            xb = min(W - 1, int(math.ceil(xs[k + 1])))
            for x in range(xa, xb + 1):
                idx = (y * W + x) * 3
                img[idx], img[idx + 1], img[idx + 2] = col

for b in kept_buildings:
    sx, sz = b["shift_x"], b["shift_z"]
    pts = [(p[0] + sx + 500, p[2] + sz + 375) for p in b["gpoly"]]
    col = (210, 62, 48) if b["is_landmark"] else (200, 108, 76)
    fill_poly(pts, col)

raw = bytearray()
for y in range(H):
    raw.append(0); raw.extend(img[y * W * 3:(y + 1) * W * 3])
def chunk(tag, data_b):
    return struct.pack(">I", len(data_b)) + tag + data_b + struct.pack(">I", zlib.crc32(tag + data_b) & 0xFFFFFFFF)
ihdr = struct.pack(">IIBBBBB", W, H, 8, 2, 0, 0, 0)
with open(OUT_VERIFY_PNG, "wb") as f:
    f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b""))
print("Prüfbild geschrieben:", OUT_VERIFY_PNG)

# 7. 4-Kachel Gesamt-Höhenrelief-Übersicht (3800 x 3800 m) mit markierter Altstadt-Zone E2..H4
OW, OH = 760, 760
oimg = bytearray(OW * OH * 3)
for py in range(OH):
    wz = min_z + (py / (OH - 1)) * TERR_SIZE_Z
    for px in range(OW):
        wx = min_x + (px / (OW - 1)) * TERR_SIZE_X
        h = sample_terrain_h(wx, wz)
        t = max(0.0, min(1.0, (h - h_min) / max(1.0, h_max - h_min)))
        # Schattiertes Relief (Hillshade)
        hx = sample_terrain_h(wx + 12.0, wz) - sample_terrain_h(wx - 12.0, wz)
        hz = sample_terrain_h(wx, wz + 12.0) - sample_terrain_h(wx, wz - 12.0)
        shade = max(0.76, min(1.22, 1.0 - (hx * 0.015 + hz * 0.015)))
        r = int(max(0, min(255, (118 + t * 112) * shade)))
        g = int(max(0, min(255, (186 - t * 22) * shade)))
        b = int(max(0, min(255, (116 - t * 44) * shade)))
        # Markiere bisherige Gebäude-Zone E2..H4 (-500..+500, -375..+375) als roten Rahmen
        on_x = (-500 <= wx <= 500) and (abs(wz + 375) < 12 or abs(wz - 375) < 12)
        on_z = (-375 <= wz <= 375) and (abs(wx + 500) < 12 or abs(wx - 500) < 12)
        if on_x or on_z:
            r, g, b = 235, 65, 55
        idx = (py * OW + px) * 3
        oimg[idx], oimg[idx + 1], oimg[idx + 2] = r, g, b

oraw = bytearray()
for y in range(OH):
    oraw.append(0); oraw.extend(oimg[y * OW * 3:(y + 1) * OW * 3])
oihdr = struct.pack(">IIBBBBB", OW, OH, 8, 2, 0, 0, 0)
with open(OUT_OVERVIEW_PNG, "wb") as f:
    f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", oihdr) + chunk(b"IDAT", zlib.compress(bytes(oraw), 6)) + chunk(b"IEND", b""))
print("4-Kachel-Übersicht geschrieben:", OUT_OVERVIEW_PNG)
