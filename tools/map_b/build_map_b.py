#!/usr/bin/env python3
"""
Map B Geodaten-Pipeline (Leutkirch isolierter Entwurf)
======================================================
Baut src/map_b/mapBData.js ausschließlich aus:
  - DGM1-3D-Höhenmodell (assets/geodata/dgm1_*.zip), ~4 m Raster, Wilhelmshöhe-Überhöhung 1.8× ab +5 m
  - Echte 3D-LoD2-Gebäude (assets/geodata/LoD2_*.zip), 100 % unverändert (kein Verschieben/Löschen!)
  - Echte OpenStreetMap-Vektordaten (tools/map_b/osm_leutkirch_raw.json): Straßen mit Breiten, Plätze, Parkplätze & Gewässer

Verändert KEINE bestehenden Spiel-Dateien!

Ausführung:
  python3 tools/map_b/build_map_b.py
"""

import base64
import glob
import json
import math
import os
import re
import struct
import zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict

# Koordinaten-Ursprung (identisch mit Haupt-Map für 1:1 Wiederverwendbarkeit!)
CENTER_E = 576500.0
CENTER_N = 5297375.0
REF_ELEV_M = 653.5

# Map B Ausschnitt: X [-700 .. 1234], Z [-643 .. 490] (1934 × 1133 m)
MIN_X = -700.0
MAX_X = 1234.0
MIN_Z = -643.0
MAX_Z = 490.0
SIZE_X = MAX_X - MIN_X
SIZE_Z = MAX_Z - MIN_Z

# ~4.0 m DGM1-Raster (deutlich feiner als die 8 m der Großkarte)
SEG_X = 484
SEG_Z = 284

HILL_EXAG_FACTOR = 1.5  # Faktor 1.5 über +5 m Altstadt-Niveau (Wilhelmshöhe)
HILL_BASE_M = 5.0

DGM1_ZIPS = sorted(glob.glob("assets/geodata/dgm1_*.zip"))
LOD2_ZIPS = sorted(glob.glob("assets/geodata/LoD2_*.zip"))
OSM_JSON = "tools/map_b/osm_leutkirch_raw.json"
OUT_JS = "src/map_b/mapBData.js"

NS_BLDG = "{http://www.opengis.net/citygml/building/1.0}"
NS_GML = "{http://www.opengis.net/gml}"
NS_XAL = "{urn:oasis:names:tc:ciq:xsdschema:xAL:2.0}"


# =========================================================================
# PROJEKTION: WGS84 (lat, lon) -> UTM Zone 32N (EPSG:25832) -> Lokal (x, z)
# =========================================================================
def wgs84_to_utm32n(lat_deg, lon_deg):
    a = 6378137.0
    f = 1.0 / 298.257223563
    e2 = f * (2.0 - f)
    ep2 = e2 / (1.0 - e2)
    k0 = 0.9996
    lat = math.radians(lat_deg)
    lon = math.radians(lon_deg)
    lon0 = math.radians(9.0)

    sin_l = math.sin(lat)
    cos_l = math.cos(lat)
    tan_l = math.tan(lat)

    N = a / math.sqrt(1.0 - e2 * sin_l * sin_l)
    T = tan_l * tan_l
    C = ep2 * cos_l * cos_l
    A = cos_l * (lon - lon0)

    M = a * (
        (1.0 - e2 / 4.0 - 3.0 * e2**2 / 64.0 - 5.0 * e2**3 / 256.0) * lat
        - (3.0 * e2 / 8.0 + 3.0 * e2**2 / 32.0 + 45.0 * e2**3 / 1024.0) * math.sin(2.0 * lat)
        + (15.0 * e2**2 / 256.0 + 45.0 * e2**3 / 1024.0) * math.sin(4.0 * lat)
        - (35.0 * e2**3 / 3072.0) * math.sin(6.0 * lat)
    )

    E = 500000.0 + k0 * N * (
        A
        + (1.0 - T + C) * A**3 / 6.0
        + (5.0 - 18.0 * T + T**2 + 72.0 * C - 58.0 * ep2) * A**5 / 120.0
    )
    N_coord = k0 * (
        M
        + N * tan_l * (
            A**2 / 2.0
            + (5.0 - T + 9.0 * C + 4.0 * C**2) * A**4 / 24.0
            + (61.0 - 58.0 * T + T**2 + 600.0 * C - 330.0 * ep2) * A**6 / 720.0
        )
    )
    return E, N_coord


def wgs84_to_local(lat, lon):
    e, n = wgs84_to_utm32n(lat, lon)
    return (e - CENTER_E, CENTER_N - n)


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


# =========================================================================
# OSM PARSER: STRAßEN, BREITEN, PLÄTZE, PARKPLÄTZE & GEWÄSSER
# =========================================================================
MAIN_HIGHWAYS = {"primary", "secondary", "tertiary", "primary_link", "secondary_link", "tertiary_link"}
MINOR_HIGHWAYS = {"unclassified", "residential", "living_street", "service", "pedestrian"}
PATH_HIGHWAYS = {"track", "cycleway", "footway", "path"}
EXCLUDED_HIGHWAYS = {"steps", "bus_stop", "platform", "construction", "proposed", "elevator", "corridor"}

DEFAULT_WIDTHS = {
    "primary": 8.0,
    "primary_link": 5.5,
    "secondary": 7.4,
    "secondary_link": 5.2,
    "tertiary": 6.8,
    "tertiary_link": 4.8,
    "unclassified": 5.6,
    "residential": 5.6,
    "living_street": 5.0,
    "pedestrian": 4.5,
    "service": 4.0,
    "track": 3.0,
    "cycleway": 2.4,
    "footway": 1.8,
    "path": 1.8,
}


def parse_width_tag(val):
    if not val:
        return None
    s = str(val).strip().lower().replace(",", ".")
    m = re.search(r"(\d+(?:\.\d+)?)", s)
    if not m:
        return None
    w = float(m.group(1))
    if "cm" in s:
        w *= 0.01
    return max(1.2, min(18.0, w))


def parse_lanes_tag(val):
    if not val:
        return None
    m = re.search(r"(\d+)", str(val))
    if not m:
        return None
    lanes = int(m.group(1))
    if lanes <= 0 or lanes > 6:
        return None
    return lanes * 3.1 + 0.8


def clip_polyline_to_bbox(pts, min_x, max_x, min_z, max_z):
    """Behält Teil-Segmente, die die Bounding Box berühren (mit kleinem Rand)."""
    pad = 15.0
    bx0, bx1 = min_x - pad, max_x + pad
    bz0, bz1 = min_z - pad, max_z + pad

    def inside(p):
        return bx0 <= p[0] <= bx1 and bz0 <= p[1] <= bz1

    # Einfache Segment-Zerlegung in zusammenhängende Abschnitte
    chunks = []
    cur = []
    for i, p in enumerate(pts):
        in_p = inside(p)
        in_prev = inside(pts[i - 1]) if i > 0 else False
        in_next = inside(pts[i + 1]) if i + 1 < len(pts) else False
        if in_p or in_prev or in_next:
            cur.append(p)
        else:
            if len(cur) >= 2:
                chunks.append(cur)
            cur = []
    if len(cur) >= 2:
        chunks.append(cur)
    return chunks


def load_osm_features():
    print(f"1) Lese OSM-Daten aus {OSM_JSON}...")
    with open(OSM_JSON, "r", encoding="utf-8") as f:
        data = json.load(f)

    nodes = {}
    ways = {}
    relations = []
    for el in data.get("elements", []):
        t = el.get("type")
        if t == "node":
            wx, wz = wgs84_to_local(el["lat"], el["lon"])
            nodes[el["id"]] = (wx, wz)
        elif t == "way":
            ways[el["id"]] = el
        elif t == "relation":
            relations.append(el)

    roads = []
    areas = []
    waters_line = []
    waters_poly = []

    node_use_roads = defaultdict(list)  # nid -> list of (tier, width)

    def add_area_poly(tags, nd_list, kind, way_id):
        pts = [nodes[nid] for nid in nd_list if nid in nodes]
        if len(pts) < 4:
            return
        if pts[0] == pts[-1]:
            pts = pts[:-1]
        if len(pts) < 3:
            return
        # Prüfen ob wenigstens teilweise im Ausschnitt
        if not any(MIN_X - 30 <= p[0] <= MAX_X + 30 and MIN_Z - 30 <= p[1] <= MAX_Z + 30 for p in pts):
            return
        areas.append({
            "id": f"osm_a_{way_id}",
            "kind": kind,
            "name": tags.get("name", ""),
            "hw": tags.get("highway", tags.get("place", tags.get("amenity", kind))),
            "pts": [[round(p[0], 2), round(p[1], 2)] for p in pts],
        })

    # Multipolygon-Relationen (für Plätze / Gewässer)
    rel_outer_ways = set()
    for rel in relations:
        tags = rel.get("tags", {})
        is_plaza = tags.get("place") == "square" or (tags.get("highway") in ("pedestrian", "living_street", "residential", "service"))
        is_water = tags.get("natural") == "water"
        if not (is_plaza or is_water):
            continue
        for mem in rel.get("members", []):
            if mem.get("type") == "way" and mem.get("role") == "outer":
                wid = mem.get("ref")
                w = ways.get(wid)
                if not w:
                    continue
                rel_outer_ways.add(wid)
                if is_water:
                    pts = [nodes[nid] for nid in w.get("nodes", []) if nid in nodes]
                    if len(pts) >= 4 and pts[0] == pts[-1]:
                        pts = pts[:-1]
                    if len(pts) >= 3 and any(MIN_X - 50 <= p[0] <= MAX_X + 50 and MIN_Z - 50 <= p[1] <= MAX_Z + 50 for p in pts):
                        waters_poly.append({
                            "id": f"osm_wp_{wid}",
                            "name": tags.get("name", ""),
                            "pts": [[round(p[0], 2), round(p[1], 2)] for p in pts],
                        })
                elif is_plaza:
                    add_area_poly(tags, w.get("nodes", []), "plaza", wid)

    for wid, w in ways.items():
        if wid in rel_outer_ways:
            continue
        tags = w.get("tags", {})
        nds = w.get("nodes", [])
        if len(nds) < 2:
            continue
        is_closed = (len(nds) >= 4 and nds[0] == nds[-1])

        # Gewässer
        if tags.get("natural") == "water" and is_closed:
            pts = [nodes[nid] for nid in nds[:-1] if nid in nodes]
            if len(pts) >= 3 and any(MIN_X - 50 <= p[0] <= MAX_X + 50 and MIN_Z - 50 <= p[1] <= MAX_Z + 50 for p in pts):
                waters_poly.append({
                    "id": f"osm_wp_{wid}",
                    "name": tags.get("name", ""),
                    "pts": [[round(p[0], 2), round(p[1], 2)] for p in pts],
                })
            continue

        if "waterway" in tags:
            ww = tags["waterway"]
            pts = [nodes[nid] for nid in nds if nid in nodes]
            width = parse_width_tag(tags.get("width")) or (5.2 if ww == "river" else 3.2 if ww == "stream" else 2.2)
            for chunk in clip_polyline_to_bbox(pts, MIN_X, MAX_X, MIN_Z, MAX_Z):
                waters_line.append({
                    "id": f"osm_wl_{wid}",
                    "name": tags.get("name", ww),
                    "w": round(width, 2),
                    "pts": [[round(p[0], 2), round(p[1], 2)] for p in chunk],
                })
            continue

        # Plätze / Parkplätze
        if tags.get("place") == "square" and is_closed:
            add_area_poly(tags, nds, "plaza", wid)
            continue
        if tags.get("amenity") == "parking" and is_closed:
            add_area_poly(tags, nds, "parking", wid)
            continue
        hw = tags.get("highway")
        if hw and tags.get("area") == "yes" and is_closed:
            add_area_poly(tags, nds, "plaza", wid)
            continue

        # Lineare Straßen & Wege
        if not hw or hw in EXCLUDED_HIGHWAYS:
            continue
        if hw in MAIN_HIGHWAYS:
            tier = "main"
        elif hw in MINOR_HIGHWAYS:
            tier = "minor"
        elif hw in PATH_HIGHWAYS:
            tier = "path"
        else:
            continue

        w_tag = parse_width_tag(tags.get("width"))
        w_lanes = parse_lanes_tag(tags.get("lanes"))
        if w_tag is not None:
            width, w_src = w_tag, "osm_width"
        elif w_lanes is not None:
            width, w_src = w_lanes, "osm_lanes"
        else:
            width, w_src = DEFAULT_WIDTHS.get(hw, 4.5), "default"

        raw_pts = [(nid, nodes[nid]) for nid in nds if nid in nodes]
        if len(raw_pts) < 2:
            continue

        pts = [p for _, p in raw_pts]
        if not any(MIN_X - 25 <= p[0] <= MAX_X + 25 and MIN_Z - 25 <= p[1] <= MAX_Z + 25 for p in pts):
            continue

        for nid, p in raw_pts:
            if tier in ("main", "minor") and MIN_X <= p[0] <= MAX_X and MIN_Z <= p[1] <= MAX_Z:
                node_use_roads[nid].append((tier, width))

        for chunk in clip_polyline_to_bbox(pts, MIN_X, MAX_X, MIN_Z, MAX_Z):
            roads.append({
                "id": f"osm_r_{wid}",
                "name": tags.get("name", ""),
                "hw": hw,
                "tier": tier,
                "w": round(width, 2),
                "wSrc": w_src,
                "closed": bool(is_closed and len(chunk) == len(pts) - 1),
                "rb": tags.get("junction") == "roundabout",
                "pts": [[round(p[0], 2), round(p[1], 2)] for p in chunk],
            })

    # Knotenpunkte / Kreuzungen (für saubere Asphalt-/Pflaster-Kreise ohne Lücken)
    junctions = []
    for nid, uses in node_use_roads.items():
        if len(uses) < 2:
            continue
        p = nodes[nid]
        max_w = max(u[1] for u in uses)
        tier = "main" if any(u[0] == "main" for u in uses) else "minor"
        junctions.append({
            "x": round(p[0], 2),
            "z": round(p[1], 2),
            "r": round(max_w * 0.52, 2),
            "tier": tier,
        })

    print(
        f"   OSM geladen: {len(roads)} Straßen/Wege, {len(junctions)} Kreuzungen, "
        f"{len(areas)} Plätze/Parkplätze, {len(waters_line)} Fließgewässer, {len(waters_poly)} Wasserflächen"
    )
    return roads, junctions, areas, waters_line, waters_poly


# =========================================================================
# DGM1-TERRAIN LADEN + 1.8× WILHELMSHÖHE-ÜBERHÖHUNG + STRASSENBETT-GLÄTTUNG
# =========================================================================
def build_terrain(roads):
    print(f"2) Lade DGM1-Terrain ({int(SIZE_X)}×{int(SIZE_Z)} m, Raster {SEG_X}×{SEG_Z}, ~{SIZE_X/SEG_X:.2f} m)...")
    cols = SEG_X + 1
    rows = SEG_Z + 1
    cell_x = SIZE_X / SEG_X
    cell_z = SIZE_Z / SEG_Z

    z_sum = [0.0] * (cols * rows)
    z_cnt = [0] * (cols * rows)

    pad = 12.0
    for dgm_zip_path in DGM1_ZIPS:
        with zipfile.ZipFile(dgm_zip_path) as zf:
            for name in sorted(n for n in zf.namelist() if n.endswith(".xyz")):
                with zf.open(name) as f:
                    for idx, line in enumerate(f):
                        if idx % 2 != 0:
                            continue
                        parts = line.split()
                        if len(parts) < 3:
                            continue
                        wx = float(parts[0]) - CENTER_E
                        wz = CENTER_N - float(parts[1])
                        if wx < MIN_X - pad or wx > MAX_X + pad or wz < MIN_Z - pad or wz > MAX_Z + pad:
                            continue
                        c = int(round((wx - MIN_X) / cell_x))
                        r = int(round((wz - MIN_Z) / cell_z))
                        if 0 <= c < cols and 0 <= r < rows:
                            ci = r * cols + c
                            z_sum[ci] += float(parts[2])
                            z_cnt[ci] += 1

    heights = [0.0] * (cols * rows)
    for i in range(cols * rows):
        heights[i] = (z_sum[i] / z_cnt[i]) - REF_ELEV_M if z_cnt[i] > 0 else 0.0

    # Leere Zellen aus Nachbarn füllen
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

    # 1-Pass sanfte Glättung für ruhige Kanten
    prev = heights[:]
    for r in range(1, rows - 1):
        for c in range(1, cols - 1):
            i = r * cols + c
            heights[i] = (
                prev[i] * 4.0
                + prev[i - 1] + prev[i + 1] + prev[i - cols] + prev[i + cols]
                + 0.5 * (prev[i - cols - 1] + prev[i - cols + 1] + prev[i + cols - 1] + prev[i + cols + 1])
            ) / 10.0

    # Sanfte Wilhelmshöhe- / Hügel-Überhöhung um Faktor 1.8 oberhalb +5 m (wie bestehende Pipeline, Faktor 1.16 -> 1.8)
    orig_max = max(heights)
    extra_mult = HILL_EXAG_FACTOR - 1.0  # 0.8
    for i in range(len(heights)):
        h = heights[i]
        if h > 3.0:
            blend = smoothstep(3.0, 8.0, h)
            h = h + blend * (max(0.0, h - HILL_BASE_M) * extra_mult)
        heights[i] = h

    exag_max = max(heights)
    print(f"   Höhenbereich: min {min(heights):.2f} m | orig max {orig_max:.2f} m -> überhöht ({HILL_EXAG_FACTOR}×) max {exag_max:.2f} m")

    # Sanfte Straßenbett-Glättung nur direkt unter Haupt-/Wohnstraßen
    road_cells = set()
    segs_by_cell = defaultdict(list)
    bucket = 20.0
    for rd in roads:
        if rd["tier"] not in ("main", "minor"):
            continue
        if rd["hw"] in ("service", "pedestrian"):
            continue
        pts = rd["pts"]
        hw = rd["w"] * 0.5
        for k in range(len(pts) - 1):
            ax, az = pts[k]
            bx, bz = pts[k + 1]
            pad_s = hw + 6.0
            c0 = max(1, int((min(ax, bx) - pad_s - MIN_X) / cell_x))
            c1 = min(cols - 2, int((max(ax, bx) + pad_s - MIN_X) / cell_x) + 1)
            r0 = max(1, int((min(az, bz) - pad_s - MIN_Z) / cell_z))
            r1 = min(rows - 2, int((max(az, bz) + pad_s - MIN_Z) / cell_z) + 1)
            for r in range(r0, r1 + 1):
                for c in range(c0, c1 + 1):
                    road_cells.add((r, c))
            bx0 = int(math.floor((min(ax, bx) - pad_s) / bucket))
            bx1 = int(math.floor((max(ax, bx) + pad_s) / bucket))
            bz0 = int(math.floor((min(az, bz) - pad_s) / bucket))
            bz1 = int(math.floor((max(az, bz) + pad_s) / bucket))
            for ix in range(bx0, bx1 + 1):
                for iz in range(bz0, bz1 + 1):
                    segs_by_cell[(ix, iz)].append((ax, az, bx, bz, hw))

    prev2 = heights[:]
    for r, c in road_cells:
        wx = MIN_X + c * cell_x
        wz = MIN_Z + r * cell_z
        bkey = (int(math.floor(wx / bucket)), int(math.floor(wz / bucket)))
        best = 1e9
        for ax, az, bx, bz, hw in segs_by_cell.get(bkey, []):
            dx = bx - ax
            dz = bz - az
            l2 = dx * dx + dz * dz
            t = 0.0 if l2 < 1e-6 else max(0.0, min(1.0, ((wx - ax) * dx + (wz - az) * dz) / l2))
            d = math.hypot(wx - (ax + dx * t), wz - (az + dz * t)) - hw
            if d < best:
                best = d
        if best < 4.0:
            acc = 0.0
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    acc += prev2[(r + dr) * cols + (c + dc)]
            avg = acc / 9.0
            w = 1.0 - smoothstep(-1.0, 4.0, best)
            i = r * cols + c
            heights[i] = prev2[i] * (1.0 - 0.55 * w) + avg * (0.55 * w)

    def get_height(wx, wz):
        fx = (wx - MIN_X) / cell_x
        fz = (wz - MIN_Z) / cell_z
        fx = max(0.0, min(SEG_X - 1e-6, fx))
        fz = max(0.0, min(SEG_Z - 1e-6, fz))
        c0 = int(fx)
        r0 = int(fz)
        tx = fx - c0
        tz = fz - r0
        h00 = heights[r0 * cols + c0]
        h10 = heights[r0 * cols + c0 + 1]
        h01 = heights[(r0 + 1) * cols + c0]
        h11 = heights[(r0 + 1) * cols + c0 + 1]
        return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz

    q = [max(-32767, min(32767, int(round(h * 100.0)))) for h in heights]
    b64 = base64.b64encode(struct.pack(f"<{len(q)}h", *q)).decode("ascii")
    return heights, b64, get_height, orig_max, exag_max


# =========================================================================
# LoD2-3D-GEBÄUDE (EXAKT, OHNE VERSCHIEBEN/LÖSCHEN)
# =========================================================================
def parse_poslist_3d(text):
    vals = text.strip().split()
    pts = []
    for i in range(0, len(vals) - 2, 3):
        wx = float(vals[i]) - CENTER_E
        wz = CENTER_N - float(vals[i + 1])
        wy = float(vals[i + 2]) - REF_ELEV_M
        pts.append((wx, wy, wz))
    if len(pts) > 1 and (
        abs(pts[0][0] - pts[-1][0]) < 1e-4
        and abs(pts[0][1] - pts[-1][1]) < 1e-4
        and abs(pts[0][2] - pts[-1][2]) < 1e-4
    ):
        pts.pop()
    clean = []
    for p in pts:
        if not clean or (abs(p[0] - clean[-1][0]) + abs(p[1] - clean[-1][1]) + abs(p[2] - clean[-1][2]) > 0.03):
            clean.append(p)
    if len(clean) > 1 and (
        abs(clean[0][0] - clean[-1][0]) + abs(clean[0][1] - clean[-1][1]) + abs(clean[0][2] - clean[-1][2]) <= 0.03
    ):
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
    n = len(pts)
    if n < 3:
        return []
    if n == 3:
        p0, p1, p2 = pts
        if force_up_y:
            ux, _, uz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
            vx, _, vz = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
            if uz * vx - ux * vz < 0:
                return [(p0, p2, p1)]
        return [(p0, p1, p2)]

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
    nx /= nl
    ny /= nl
    nz /= nl

    work_pts = list(pts)
    if force_up_y and ny < 0:
        work_pts.reverse()
        nx, ny, nz = -nx, -ny, -nz

    rx, ry, rz = (0.0, 1.0, 0.0) if abs(ny) < 0.9 else (1.0, 0.0, 0.0)
    ux = ry * nz - rz * ny
    uy = rz * nx - rx * nz
    uz = rx * ny - ry * nx
    ul = math.sqrt(ux * ux + uy * uy + uz * uz)
    if ul < 1e-6:
        return []
    ux /= ul
    uy /= ul
    uz /= ul
    vx = ny * uz - nz * uy
    vy = nz * ux - nx * uz
    vz = nx * uy - ny * ux

    p0 = work_pts[0]
    pts2d = [((p[0] - p0[0]) * ux + (p[1] - p0[1]) * uy + (p[2] - p0[2]) * uz,
              (p[0] - p0[0]) * vx + (p[1] - p0[1]) * vy + (p[2] - p0[2]) * vz) for p in work_pts]

    area2 = sum(pts2d[i][0] * pts2d[(i + 1) % n][1] - pts2d[(i + 1) % n][0] * pts2d[i][1] for i in range(n))
    flipped = False
    idxs = list(range(n))
    if area2 < 0:
        idxs.reverse()
        flipped = True

    def cross2(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    def pt_in_tri(p, a, b, c):
        return cross2(a, b, p) >= -1e-6 and cross2(b, c, p) >= -1e-6 and cross2(c, a, p) >= -1e-6

    tris = []
    guard = 0
    while len(idxs) > 3 and guard < n * n + 20:
        guard += 1
        ear_found = False
        m = len(idxs)
        for i in range(m):
            ia, ib, ic = idxs[(i - 1) % m], idxs[i], idxs[(i + 1) % m]
            a, b, c = pts2d[ia], pts2d[ib], pts2d[ic]
            if cross2(a, b, c) <= 1e-7:
                continue
            if any(idxs[j] not in (ia, ib, ic) and pt_in_tri(pts2d[idxs[j]], a, b, c) for j in range(m)):
                continue
            tris.append((work_pts[ia], work_pts[ic], work_pts[ib]) if flipped else (work_pts[ia], work_pts[ib], work_pts[ic]))
            idxs.pop(i)
            ear_found = True
            break
        if not ear_found:
            for k in range(1, len(idxs) - 1):
                tris.append(
                    (work_pts[idxs[0]], work_pts[idxs[k + 1]], work_pts[idxs[k]])
                    if flipped
                    else (work_pts[idxs[0]], work_pts[idxs[k]], work_pts[idxs[k + 1]])
                )
            idxs = []
            break
    if len(idxs) == 3:
        tris.append(
            (work_pts[idxs[0]], work_pts[idxs[2]], work_pts[idxs[1]])
            if flipped
            else (work_pts[idxs[0]], work_pts[idxs[1]], work_pts[idxs[2]])
        )
    return tris


# Alle 24 Hero- & Street-View-Custom-Gebäude aus Map A (für LoD2-Abgleich & Ausschluss)
HERO_CUSTOM_SPECS = [
    {"id": "house_72", "name": "Werdich Eckhaus (Marktstr. 1)", "x": 125.12, "z": 16.2, "rotYDeg": 347.0, "colW": 11.0, "colD": 13.5, "scale": [1.11, 1.0, 1.14]},
    {"id": "house_81", "name": "Eck-Erkerhaus (Untere Grabenstr. 39)", "x": 82.4, "z": -323.9, "rotYDeg": 17.0, "colW": 19.0, "colD": 10.5, "scale": [1.0, 1.0, 1.0]},
    {"id": "hero_grundschule_oberer_graben", "name": "Grundschule Oberer Graben", "x": 273.3, "z": -172.6, "rotYDeg": 287.0, "colW": 16.0, "colD": 26.0, "scale": [1.15, 1.15, 1.15]},
    {"id": "lod2_011", "name": "Amtsgericht Leutkirch", "x": -127.7, "z": -78.3, "rotYDeg": 30.0, "colW": 26.0, "colD": 14.8, "scale": [1.0, 1.0, 1.0]},
    {"id": "hero_polizeirevier_bahnhofstrasse", "name": "Polizeirevier Leutkirch", "x": -177.48, "z": -131.52, "rotYDeg": 69.0, "colW": 21.0, "colD": 14.0, "scale": [1.0, 1.0, 1.0]},
    {"id": "lod2_288", "name": "Stadtvilla 1908 (Bahnhofstr. 5)", "x": -137.0, "z": -143.8, "rotYDeg": 17.3, "colW": 14.6, "colD": 9.6, "scale": [1.0, 1.0, 1.0]},
    {"id": "lod2_814", "name": "Gasthof zum Mohren (Wangener Str. 1)", "x": 154.5, "z": 80.2, "rotYDeg": -26.7, "colW": 30.8, "colD": 12.0, "scale": [1.0, 1.0, 1.0]},
    {"id": "lod2_542", "name": "Marktstraße 5 (Notz)", "x": 126.2, "z": -25.4, "rotYDeg": 15.6, "colW": 6.4, "colD": 7.3, "scale": [1.0, 1.0, 1.0]},
    {"id": "lod2_478", "name": "Pfefferbergweg 3", "x": 173.0, "z": -331.2, "rotYDeg": 14.5, "colW": 6.5, "colD": 9.8, "scale": [1.0, 1.0, 1.0]},
    {"id": "lod2_810", "name": "Poststraße 8 (Jugendhaus)", "x": 3.7, "z": 34.0, "rotYDeg": -40.3, "colW": 16.6, "colD": 12.6, "scale": [1.0, 1.0, 1.0]},
    {"id": "lod2_626", "name": "Künkelinstraße 9 (ALDI SÜD)", "x": 224.8, "z": 432.9, "rotYDeg": -21.8, "colW": 25.0, "colD": 56.0, "scale": [1.0, 1.0, 1.0]},
    {"id": "lod2_014", "name": "Bahnhof Leutkirch", "x": -447.8, "z": -81.6, "rotYDeg": 113.0, "colW": 37.0, "colD": 14.8, "scale": [1.0, 1.0, 1.0]},
    {"id": "hero_bockturm", "name": "Bockturm", "x": 202.0, "z": -211.4, "rotYDeg": 14.0, "colW": 5.4, "colD": 5.4, "scale": [1.0, 1.0, 1.0]},
    {"id": "lod2_284", "name": "Untere Grabenstr. 28 (Harr)", "x": -11.2, "z": -231.4, "rotYDeg": -124.0, "colW": 12.2, "colD": 10.2, "scale": [1.0, 1.0, 1.0]},
    {"id": "hero_kornhaus", "name": "Kornhaus (Stadtbibliothek)", "x": 109.6, "z": -174.75, "rotYDeg": 290.0, "colW": 14.8, "colD": 17.5, "scale": [1.0, 1.0, 1.0]},
    {"id": "lod2_119", "name": "Bachstraße 6 (Kunstschule)", "x": 110.4, "z": -151.0, "rotYDeg": 290.5, "colW": 16.0, "colD": 13.8, "scale": [1.0, 1.0, 1.0]},
    {"id": "lod2_234", "name": "Bachstraße 7 (König Keramik)", "x": 101.9, "z": -112.3, "rotYDeg": 112.0, "colW": 11.6, "colD": 12.4, "scale": [1.0, 1.0, 1.0]},
    {"id": "hero_dreifaltigkeitskirche", "name": "Dreifaltigkeitskirche", "x": 13.2, "z": -89.1, "rotYDeg": 27.0, "colW": 14.2, "colD": 24.5, "scale": [1.15, 1.15, 1.15]},
    {"id": "hero_st_martin", "name": "St. Martin Kirche", "x": 208.0, "z": -46.2, "rotYDeg": 288.0, "colW": 19.0, "colD": 37.0, "scale": [1.05, 1.05, 1.05]},
    {"id": "hero_pulverturm", "name": "Pulverturm", "x": 263.5, "z": -23.1, "rotYDeg": 0.0, "colW": 7.0, "colD": 7.0, "scale": [1.0, 1.0, 1.0]},
    {"id": "hero_rathaus", "name": "Historisches Rathaus", "x": 170.83, "z": -162.52, "rotYDeg": 299.0, "colW": 14.0, "colD": 20.0, "scale": [1.0, 1.0, 1.0]},
    {"id": "hero_bockgebaeude", "name": "Bockgebäude", "x": 188.2, "z": -215.4, "rotYDeg": 31.5, "colW": 14.0, "colD": 11.0, "scale": [1.0, 1.0, 1.0]},
    {"id": "hero_gotisches_haus", "name": "Gotisches Haus", "x": 149.88, "z": -236.92, "rotYDeg": 70.0, "colW": 11.0, "colD": 15.0, "scale": [1.35, 1.35, 1.35]},
    {"id": "hero_wilhelmshoehe_pavillon", "name": "Wilhelmshöhe Pavillon", "x": 398.1, "z": -90.3, "rotYDeg": 0.0, "colW": 8.0, "colD": 8.0, "scale": [1.0, 1.0, 1.0]},
]

STATIONS_FROM_MAP_A = [
    {"id": "gaensbuehl", "title": "Gänsbühl & Historisches Rathaus", "shortLabel": "Gänsbühl", "desc": "Das echte Herz der Leutkircher Altstadt – direkt zwischen Marktstraße, Rathaus, Bockgebäude und dem 33 m hohen Bockturm.", "x": 184.0, "z": -182.0, "radius": 8.5, "color": 0xf97316},
    {"id": "rewe_bahnhof", "title": "Bahnhofsarkaden (REWE) & Bahnhof", "shortLabel": "Bahnhof / REWE", "desc": "Der westliche Treffpunkt zwischen Bahnhof Leutkirch und den Bahnhofsarkaden.", "x": -180.0, "z": -42.0, "radius": 9.0, "color": 0x38bdf8},
    {"id": "festhalle", "title": "Festhalle & Friedhof-Park", "shortLabel": "Festhalle", "desc": "Am Seelhausweg direkt vor der Festhalle Leutkirch.", "x": 75.0, "z": 295.0, "radius": 9.0, "color": 0xa855f7},
    {"id": "wilhelmshoehe", "title": "Wilhelmshöhe Gipfelblick", "shortLabel": "Wilhelmshöhe", "desc": "Hoch oben über der Altstadt auf dem echten DGM1-Berg (1,5× überhöht).", "x": 395.0, "z": -135.0, "radius": 9.5, "color": 0x22c55e},
    {"id": "steinkuh_hammer", "title": "Steinkuh-Hammer (Viehmarktplatz)", "shortLabel": "🐄 Steinkuh-Hammer", "desc": "Am Bogen der Memminger Straße beim Viehmarktplatz – schwing den Hammer auf die Leutkircher Steinkuh!", "x": 127.4, "z": -299.2, "radius": 10.5, "color": 0xf59e0b, "minigameUrl": "./src/minigames/steinkuh-hammer/simulator.html", "minigameBadge": "Minigame • Steinkuh-Hammer"},
    {"id": "biber_stadtbach", "title": "Biber am Stadtbach", "shortLabel": "🦫 Biber-Station", "desc": "Direkt am Eschach-Uferweg am Stadtbach – schnapp dir Gegenstände und bewirf den Biber!", "x": 442.7, "z": 135.4, "radius": 10.5, "color": 0x06b6d4, "minigameUrl": "./src/minigames/biber-stadtbach/biber_station.html", "minigameBadge": "Minigame • Biber-Wurfstation"},
    {"id": "doenerladen_soeder", "title": "Dönerladen Söder", "shortLabel": "🥙 Dönerladen Söder", "desc": "Bestell dir beim Söder-Dönermann einen frischen Döner!", "x": -2.3, "z": 93.8, "radius": 9.5, "color": 0xef4444, "minigameUrl": "./src/minigames/doenerladen-soeder/doener_laden.html", "minigameBadge": "Minigame • Dönerladen Söder"},
    {"id": "autokino", "title": "Autokino", "shortLabel": "🎬 Autokino", "desc": "Das Leutkircher Autokino – hier entsteht die neue Station!", "x": 200.0, "z": -147.0, "radius": 10.5, "color": 0xec4899},
]


def point_in_poly_xz(px, pz, poly2d):
    inside = False
    n = len(poly2d)
    j = n - 1
    for i in range(n):
        xi, zi = poly2d[i]
        xj, zj = poly2d[j]
        if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / ((zj - zi) or 1e-9) + xi):
            inside = not inside
        j = i
    return inside


def min_dist_to_poly_xz(px, pz, poly2d):
    if point_in_poly_xz(px, pz, poly2d):
        return -1.0
    best = 1e9
    n = len(poly2d)
    for i in range(n):
        ax, az = poly2d[i]
        bx, bz = poly2d[(i + 1) % n]
        dx = bx - ax
        dz = bz - az
        l2 = dx * dx + dz * dz
        t = 0.0 if l2 < 1e-6 else max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / l2))
        d = math.hypot(px - (ax + dx * t), pz - (az + dz * t))
        if d < best:
            best = d
    return best


def compute_footprint_fit(poly2d, target_rot_deg):
    rad = math.radians(target_rot_deg)
    # Three.js rotation.y: local X -> (cos, -sin), local Z -> (sin, cos)
    ux, uz = math.cos(rad), -math.sin(rad)
    vx, vz = math.sin(rad), math.cos(rad)
    cx = sum(p[0] for p in poly2d) / len(poly2d)
    cz = sum(p[1] for p in poly2d) / len(poly2d)
    us = [(p[0] - cx) * ux + (p[1] - cz) * uz for p in poly2d]
    vs = [(p[0] - cx) * vx + (p[1] - cz) * vz for p in poly2d]
    return cx, cz, (max(us) - min(us)), (max(vs) - min(vs))


def build_buildings(get_height):
    print("3) Extrahiere echte 3D-LoD2-Gebäude im Map-B-Ausschnitt & gleiche Hero-/Custom-Kubaturen ab...")
    candidates = []

    for lod2_zip_path in LOD2_ZIPS:
        with zipfile.ZipFile(lod2_zip_path) as zf:
            for name in sorted(n for n in zf.namelist() if n.endswith(".gml")):
                with zf.open(name) as f:
                    for _, elem in ET.iterparse(f, events=("end",)):
                        if elem.tag != NS_BLDG + "Building":
                            continue
                        fn_el = elem.find(NS_BLDG + "function")
                        fn = fn_el.text.strip() if fn_el is not None and fn_el.text else ""
                        if fn.startswith("51002_"):
                            elem.clear()
                            continue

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

                        if not best_gpoly or best_area < 6.0:
                            elem.clear()
                            continue

                        cx = sum(p[0] for p in best_gpoly) / len(best_gpoly)
                        cz = sum(p[2] for p in best_gpoly) / len(best_gpoly)
                        if not (MIN_X <= cx <= MAX_X and MIN_Z <= cz <= MAX_Z):
                            elem.clear()
                            continue

                        orig_gy = sum(p[1] for p in best_gpoly) / len(best_gpoly)
                        new_gy = get_height(cx, cz)
                        dy = new_gy - orig_gy

                        b_walls = []
                        min_y_b = min(p[1] for p in best_gpoly)
                        max_y_world = new_gy + 4.0
                        for ws in elem.findall(".//" + NS_BLDG + "WallSurface"):
                            for pl in ws.findall(".//" + NS_GML + "posList"):
                                if pl.text:
                                    pts = parse_poslist_3d(pl.text)
                                    shifted = []
                                    for x, y, z in pts:
                                        sy = y + dy
                                        if sy > max_y_world:
                                            max_y_world = sy
                                        if y <= min_y_b + 0.35:
                                            sy -= 2.5
                                        shifted.append((x, sy, z))
                                    b_walls.extend(triangulate_3d_polygon(shifted, force_up_y=False))

                        b_roofs = []
                        for rs in elem.findall(".//" + NS_BLDG + "RoofSurface"):
                            for pl in rs.findall(".//" + NS_GML + "posList"):
                                if pl.text:
                                    pts = parse_poslist_3d(pl.text)
                                    shifted = []
                                    for x, y, z in pts:
                                        sy = y + dy
                                        if sy > max_y_world:
                                            max_y_world = sy
                                        shifted.append((x, sy, z))
                                    b_roofs.extend(triangulate_3d_polygon(shifted, force_up_y=True))

                        if not b_walls and not b_roofs:
                            elem.clear()
                            continue

                        poly2d = [(p[0], p[2]) for p in best_gpoly]
                        candidates.append({
                            "cx": cx,
                            "cz": cz,
                            "area": best_area,
                            "poly2d": poly2d,
                            "baseY": new_gy,
                            "maxY": max_y_world,
                            "walls": b_walls,
                            "roofs": b_roofs,
                        })
                        elem.clear()

    # Hero- & Street-View-Custom-Gebäude gegen LoD2-Kandidaten abgleichen & ausschließen
    excluded_idx = set()
    hero_fits = {}
    uncertain = []

    for spec in HERO_CUSTOM_SPECS:
        sx, sz = spec["x"], spec["z"]
        match_r = max(8.0, max(spec["colW"] * spec["scale"][0], spec["colD"] * spec["scale"][2]) * 0.52)
        best_i = None
        best_d = 1e9
        containing = []

        for i, cand in enumerate(candidates):
            if i in excluded_idx:
                continue
            d = math.hypot(cand["cx"] - sx, cand["cz"] - sz)
            if point_in_poly_xz(sx, sz, cand["poly2d"]):
                containing.append((d, i))
            elif d <= match_r and d < best_d:
                best_d = d
                best_i = i

        if containing:
            containing.sort()
            chosen_i = containing[0][1]
            excluded_idx.add(chosen_i)
            for _, other_i in containing[1:]:
                if math.hypot(candidates[other_i]["cx"] - sx, candidates[other_i]["cz"] - sz) <= 6.5:
                    excluded_idx.add(other_i)
        elif best_i is not None:
            chosen_i = best_i
            excluded_idx.add(chosen_i)
            if best_d > 7.5:
                uncertain.append(f"{spec['id']} ({spec['name']}): nächstes LoD2 {best_d:.1f} m entfernt")
        else:
            chosen_i = None
            uncertain.append(f"{spec['id']} ({spec['name']}): kein passendes LoD2 gefunden – nutze Map-A-Position")

        if chosen_i is not None:
            cand = candidates[chosen_i]
            fcx, fcz, lod_w, lod_d = compute_footprint_fit(cand["poly2d"], spec["rotYDeg"])
            hero_fits[spec["id"]] = {
                "cx": round(fcx, 2),
                "cz": round(fcz, 2),
                "lodW": round(lod_w, 2),
                "lodD": round(lod_d, 2),
                "lodH": round(cand["maxY"] - cand["baseY"], 2),
                "matched": True,
            }
        else:
            hero_fits[spec["id"]] = {
                "cx": round(sx, 2),
                "cz": round(sz, 2),
                "lodW": round(spec["colW"] * spec["scale"][0], 2),
                "lodD": round(spec["colD"] * spec["scale"][2], 2),
                "lodH": 10.0,
                "matched": False,
            }

    if uncertain:
        print("   ⚠️ Unsichere Hero-/Custom-Zuordnungen:")
        for u in uncertain:
            print("     -", u)

    wall_coords = []
    roof_coords = []
    bldg_polys = []
    kept_polys_for_check = []
    count = 0

    for i, cand in enumerate(candidates):
        if i in excluded_idx:
            continue
        for tri in cand["walls"]:
            for x, y, z in tri:
                wall_coords.extend((x, y, z))
        for tri in cand["roofs"]:
            for x, y, z in tri:
                roof_coords.extend((x, y, z))
        flat = [round(cand["maxY"], 1)]
        for x, z in cand["poly2d"]:
            flat.append(round(x, 1))
            flat.append(round(z, 1))
        bldg_polys.append(flat)
        kept_polys_for_check.append(cand["poly2d"])
        count += 1

    # Minigame-Stationen gegen alle Gebäude (LoD2 + Hero-Boxen) freiprüfen
    verified_stations = []
    for st in STATIONS_FROM_MAP_A:
        sx, sz = st["x"], st["z"]

        def is_clear(px, pz):
            for poly in kept_polys_for_check:
                if min_dist_to_poly_xz(px, pz, poly) < 3.5:
                    return False
            for sp in HERO_CUSTOM_SPECS:
                hf = hero_fits[sp["id"]]
                hx, hz = hf["cx"], hf["cz"]
                hr = min(hf["lodW"], hf["lodD"]) * 0.48 + 3.2
                if math.hypot(px - hx, pz - hz) < hr:
                    return False
            return True

        found_x, found_z = sx, sz
        nudged = False
        if not is_clear(sx, sz):
            for r in (4, 7, 10, 14, 18, 24, 30):
                hit = False
                for k in range(24):
                    ang = (k / 24.0) * math.tau
                    tx = sx + math.cos(ang) * r
                    tz = sz + math.sin(ang) * r
                    if MIN_X + 20 <= tx <= MAX_X - 20 and MIN_Z + 20 <= tz <= MAX_Z - 20 and is_clear(tx, tz):
                        found_x, found_z = tx, tz
                        nudged = True
                        hit = True
                        break
                if hit:
                    break
        if nudged:
            print(f"   📍 Station '{st['id']}' freigerückt: ({sx:.1f}, {sz:.1f}) -> ({found_x:.1f}, {found_z:.1f})")
        verified_stations.append({**st, "x": round(found_x, 2), "z": round(found_z, 2)})

    quant_scale = 20.0

    def pack_coords(coords):
        q = [max(-32767, min(32767, int(round(v * quant_scale)))) for v in coords]
        return base64.b64encode(struct.pack(f"<{len(q)}h", *q)).decode("ascii")

    wall_b64 = pack_coords(wall_coords)
    roof_b64 = pack_coords(roof_coords)
    print(
        f"   Gebäude: {count} generische LoD2 behalten ({len(excluded_idx)} durch Hero/Custom ersetzt), "
        f"{len(wall_coords)//9} Wand-Tris, {len(roof_coords)//9} Dach-Tris"
    )
    return count, quant_scale, wall_b64, roof_b64, bldg_polys, hero_fits, verified_stations


def main():
    roads, junctions, areas, waters_line, waters_poly = load_osm_features()
    _, heights_b64, get_height, orig_max, exag_max = build_terrain(roads)
    bldg_count, quant_scale, wall_b64, roof_b64, bldg_polys, hero_fits, stations = build_buildings(get_height)

    os.makedirs(os.path.dirname(OUT_JS), exist_ok=True)
    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("// Automatisch generiert durch tools/map_b/build_map_b.py (isolierter Map-B-Prototyp, B-1.2)\n")
        f.write("export const MAP_B_DATA = {\n")
        f.write(f"  bounds: {{ minX: {MIN_X}, maxX: {MAX_X}, minZ: {MIN_Z}, maxZ: {MAX_Z}, sizeX: {SIZE_X}, sizeZ: {SIZE_Z} }},\n")
        f.write(f"  terrain: {{ segX: {SEG_X}, segZ: {SEG_Z}, refElevM: {REF_ELEV_M}, hillExagFactor: {HILL_EXAG_FACTOR}, origMaxH: {orig_max:.2f}, maxH: {exag_max:.2f}, heightsCmB64: {json.dumps(heights_b64)} }},\n")
        f.write(f"  buildings: {{ count: {bldg_count}, quantScale: {quant_scale}, wallTrisB64: {json.dumps(wall_b64)}, roofTrisB64: {json.dumps(roof_b64)} }},\n")
        f.write(f"  bldgPolys: {json.dumps(bldg_polys, ensure_ascii=False, separators=(',', ':'))},\n")
        f.write(f"  heroFits: {json.dumps(hero_fits, ensure_ascii=False, separators=(',', ':'))},\n")
        f.write(f"  stations: {json.dumps(stations, ensure_ascii=False, separators=(',', ':'))},\n")
        f.write(f"  roads: {json.dumps(roads, ensure_ascii=False, separators=(',', ':'))},\n")
        f.write(f"  junctions: {json.dumps(junctions, ensure_ascii=False, separators=(',', ':'))},\n")
        f.write(f"  areas: {json.dumps(areas, ensure_ascii=False, separators=(',', ':'))},\n")
        f.write(f"  watersLine: {json.dumps(waters_line, ensure_ascii=False, separators=(',', ':'))},\n")
        f.write(f"  watersPoly: {json.dumps(waters_poly, ensure_ascii=False, separators=(',', ':'))}\n")
        f.write("};\n")

    size_mb = os.path.getsize(OUT_JS) / (1024 * 1024)
    print(f"Fertig! Gespeichert unter {OUT_JS} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
