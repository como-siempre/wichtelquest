#!/usr/bin/env python3
"""
Stellt fehlende reale LoD2-Gebäude in den 3 rot markierten Bereichen aus dem
Nutzer-Screenshot wieder her, OHNE bestehende IDs (lod2_001..lod2_802) zu verändern.

Nutzung:
  python3 tools/geodata/restore_circled_lod2.py
"""

import base64
import json
import math
import re
import struct
import zipfile
import xml.etree.ElementTree as ET

LOD2_ZIP = "assets/geodata/LoD2_32_575_5296_2_bw.zip"
BUILDINGS_JS = "src/map/geodataBuildings.js"
MAP_OBJECTS_JSON = "data/map-objects.json"

CENTER_E = 576500.0
CENTER_N = 5297375.0
REF_ELEV_M = 653.5

NS_GML = "{http://www.opengis.net/gml}"
NS_BLDG = "{http://www.opengis.net/citygml/building/1.0}"
NS_XAL = "{urn:oasis:names:tc:ciq:xsdschema:xAL:2.0}"

# 3 rot markierte Suchbereiche aus dem Nutzer-Screenshot (Weltkoordinaten X, Z)
CIRCLED_ZONES = [
    ("Kreis 1 (Wiese Poststraße / Eschach)", -45.0, 45.0, 20.0, 120.0),
    ("Kreis 2 (Baumgruppe Wangener Str. / Zaungasse / Storchenstr.)", -130.0, -30.0, 105.0, 175.0),
    ("Kreis 3 (Grünlücke Stadtbach / Wangener Str.)", 95.0, 170.0, 45.0, 125.0),
]

# Explizit gewünschte Adressen, die trotz Straßen-/Bach-Nähe aufgenommen werden sollen
FORCE_INCLUDE_ADDRESSES = {"Wangener Straße 1"}

def catmull_rom_point(p0, p1, p2, p3, t):
    t2 = t * t
    t3 = t2 * t
    x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
    z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    return (x, z)

def sample_spline_segments(points, closed, half_width, samples_per_seg=12):
    n = len(points)
    if n < 2:
        return []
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

def point_to_segments_dist(x, z, segs):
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

def triangulate_3d_polygon(pts, force_up_y=False):
    n = len(pts)
    if n < 3:
        return []
    if n == 3:
        p0, p1, p2 = pts
        if force_up_y:
            ux, uz = p1[0] - p0[0], p1[2] - p0[2]
            vx, vz = p2[0] - p0[0], p2[2] - p0[2]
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
    nx /= nl; ny /= nl; nz /= nl

    work_pts = list(pts)
    if force_up_y and ny < 0:
        work_pts.reverse()
        nx, ny, nz = -nx, -ny, -nz

    if abs(ny) < 0.9:
        rx, ry, rz = 0.0, 1.0, 0.0
    else:
        rx, ry, rz = 1.0, 0.0, 0.0
    ux = ry * nz - rz * ny
    uy = rz * nx - rx * nz
    uz = rx * ny - ry * nx
    ul = math.sqrt(ux * ux + uy * uy + uz * uz)
    if ul < 1e-6:
        return []
    ux /= ul; uy /= ul; uz /= ul
    vx = ny * uz - nz * uy
    vy = nz * ux - nx * uz
    vz = nx * uy - ny * ux

    p0 = work_pts[0]
    pts2d = [
        ((p[0] - p0[0]) * ux + (p[1] - p0[1]) * uy + (p[2] - p0[2]) * uz,
         (p[0] - p0[0]) * vx + (p[1] - p0[1]) * vy + (p[2] - p0[2]) * vz)
        for p in work_pts
    ]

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
            if any(
                idxs[j] not in (ia, ib, ic) and pt_in_tri(pts2d[idxs[j]], a, b, c)
                for j in range(m)
            ):
                continue
            tris.append((work_pts[ia], work_pts[ic], work_pts[ib]) if flipped else (work_pts[ia], work_pts[ib], work_pts[ic]))
            idxs.pop(i)
            ear_found = True
            break
        if not ear_found:
            break
    if len(idxs) == 3:
        ia, ib, ic = idxs
        tris.append((work_pts[ia], work_pts[ic], work_pts[ib]) if flipped else (work_pts[ia], work_pts[ib], work_pts[ic]))
    return tris

def main():
    # 1) Aktuelle Straßen & Bäche aus data/map-objects.json laden
    with open(MAP_OBJECTS_JSON, encoding="utf-8") as f:
        mo = json.load(f)
    road_segs = []
    bach_segs = []
    for rd in mo.get("roadOverrides", []):
        pts = rd.get("points", [])
        if len(pts) < 2:
            continue
        hw = float(rd.get("width", 8.0)) * 0.5
        segs = sample_spline_segments(pts, bool(rd.get("closed", False)), hw, 12)
        if rd.get("isWater"):
            bach_segs.extend(segs)
        else:
            road_segs.extend(segs)
    print(f"1) Geladene Segmente aus {MAP_OBJECTS_JSON}: {len(road_segs)} Straßen, {len(bach_segs)} Wasser")

    # 2) Bestehendes geodataBuildings.js einlesen
    with open(BUILDINGS_JS, encoding="utf-8") as f:
        js_text = f.read()
    header_match = re.match(r"^(//.*\n)?", js_text)
    header_comment = header_match.group(1) if header_match and header_match.group(1) else ""
    Q = float(re.search(r"quantScale:\s*([\d.]+)", js_text).group(1))
    wall_b64_old = re.search(r'wallTrisB64:\s*"([^"]+)"', js_text).group(1)
    roof_b64_old = re.search(r'roofTrisB64:\s*"([^"]+)"', js_text).group(1)
    items_idx = js_text.find("items:")
    items_str = js_text[items_idx + 6:].strip()
    if items_str.endswith("};"):
        items_str = items_str[:-2]
    elif items_str.endswith("}"):
        items_str = items_str[:-1]
    items = json.loads(items_str.rstrip().rstrip(","))

    wall_buf = bytearray(base64.b64decode(wall_b64_old))
    roof_buf = bytearray(base64.b64decode(roof_b64_old))
    total_wall_tris = len(wall_buf) // (9 * 2)
    total_roof_tris = len(roof_buf) // (9 * 2)
    existing_pts = [(it[2], it[4]) for it in items]

    max_id_num = 0
    for it in items:
        m = re.match(r"lod2_(\d+)$", it[0])
        if m:
            max_id_num = max(max_id_num, int(m.group(1)))
    print(f"2) Bestehend: {len(items)} Gebäude (höchste ID: lod2_{max_id_num:03d}, wallTris={total_wall_tris}, roofTris={total_roof_tris})")

    def pack_tri(buf, p0, p1, p2):
        for p in (p0, p1, p2):
            ix = max(-32000, min(32000, int(round(p[0] * Q))))
            iy = max(-32000, min(32000, int(round(p[1] * Q))))
            iz = max(-32000, min(32000, int(round(p[2] * Q))))
            buf.extend(struct.pack("<hhh", ix, iy, iz))

    def compute_safe_cols(poly):
        xs = [p[0] for p in poly]
        zs = [p[2] for p in poly]
        min_x, max_x = min(xs), max(xs)
        min_z, max_z = min(zs), max(zs)
        w, d = max_x - min_x, max_z - min_z

        def box_safe(bx, bz, bw, bd):
            hw, hd = bw * 0.5, bd * 0.5
            for ox, oz in ((0, 0), (-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd), (0, -hd), (0, hd), (-hw, 0), (hw, 0)):
                if point_to_segments_dist(bx + ox, bz + oz, road_segs)[0] < 1.2:
                    return False
            return True

        poly_a = poly_area_xz(poly)
        if poly_a / max(1.0, w * d) >= 0.72 and max(w, d) <= 22.0:
            cw, cd = max(1.8, w * 0.86), max(1.8, d * 0.86)
            bcx, bcz = (min_x + max_x) * 0.5, (min_z + max_z) * 0.5
            if box_safe(bcx, bcz, cw, cd):
                return [[round(bcx, 1), round(bcz, 1), round(cw, 1), round(cd, 1)]]

        step = 4.5 if max(w, d) > 30.0 else 3.2
        nx = max(1, int(math.ceil(w / step)))
        nz = max(1, int(math.ceil(d / step)))
        cell_w, cell_d = w / nx, d / nz
        boxes = []
        for iz in range(nz):
            cz_cell = min_z + (iz + 0.5) * cell_d
            run_start = None
            for ix in range(nx + 1):
                ok = False
                if ix < nx:
                    cx_cell = min_x + (ix + 0.5) * cell_w
                    if point_in_poly_xz(cx_cell, cz_cell, poly):
                        if point_to_segments_dist(cx_cell, cz_cell, road_segs)[0] >= 1.35 + max(cell_w, cell_d) * 0.4:
                            ok = True
                if ok and run_start is None:
                    run_start = ix
                elif not ok and run_start is not None:
                    x0 = min_x + run_start * cell_w
                    x1 = min_x + ix * cell_w
                    bw, bd = max(1.5, (x1 - x0) * 0.90), max(1.5, cell_d * 0.90)
                    bx = (x0 + x1) * 0.5
                    if box_safe(bx, cz_cell, bw, bd):
                        boxes.append([round(bx, 1), round(cz_cell, 1), round(bw, 1), round(bd, 1)])
                    run_start = None
        return boxes

    # 3) Fehlende LoD2-Gebäude aus den 3 Bereichen extrahieren
    added = []
    skipped = []
    with zipfile.ZipFile(LOD2_ZIP) as zf:
        for name in sorted(n for n in zf.namelist() if n.endswith(".gml")):
            with zf.open(name) as gf:
                for event, elem in ET.iterparse(gf, events=("end",)):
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
                    if not best_gpoly or best_area < 30.0:
                        elem.clear()
                        continue

                    cx = sum(p[0] for p in best_gpoly) / len(best_gpoly)
                    cz = sum(p[2] for p in best_gpoly) / len(best_gpoly)

                    matched_zone = None
                    for zname, x0, x1, z0, z1 in CIRCLED_ZONES:
                        if x0 <= cx <= x1 and z0 <= cz <= z1:
                            matched_zone = zname
                            break
                    if not matched_zone:
                        elem.clear()
                        continue

                    st_el = elem.find(".//" + NS_XAL + "ThoroughfareName")
                    street = st_el.text.strip() if st_el is not None and st_el.text else ""
                    hn_el = elem.find(".//" + NS_XAL + "ThoroughfareNumber")
                    hnum = hn_el.text.strip() if hn_el is not None and hn_el.text else ""
                    addr = f"{street} {hnum}".strip() if street else ""

                    # Riesenpolygon Bahnhofsarkaden ausschließen (bereits vorhanden)
                    xs_g = [p[0] for p in best_gpoly]
                    zs_g = [p[2] for p in best_gpoly]
                    gw, gd = max(xs_g) - min(xs_g), max(zs_g) - min(zs_g)
                    if gw > 80.0 and gd > 50.0:
                        skipped.append((addr, cx, cz, "riesiges Bahnhofsarkaden-Polygon"))
                        elem.clear()
                        continue

                    # Nur Gebäude, die noch nicht existieren (> 5.5 m zum nächsten Zentrum)
                    near = min(math.hypot(cx - ex, cz - ez) for ex, ez in existing_pts)
                    if near <= 5.5:
                        elem.clear()
                        continue

                    # Straßen- & Bach-Abstandsprüfung gegen neue Straßen aus map-objects.json
                    def min_poly_clearance(dx, dz, segs):
                        worst = 1e9
                        wvec = (0.0, 0.0)
                        pts_check = [(cx + dx, cz + dz)]
                        n = len(best_gpoly)
                        for i in range(n):
                            p1, p2 = best_gpoly[i], best_gpoly[(i + 1) % n]
                            for t in (0.0, 0.5):
                                px = p1[0] * (1 - t) + p2[0] * t + dx
                                pz = p1[2] * (1 - t) + p2[2] * t + dz
                                pts_check.append((px, pz))
                        for px, pz in pts_check:
                            d_edge, rcx, rcz, _ = point_to_segments_dist(px, pz, segs)
                            if d_edge < worst:
                                worst = d_edge
                                vx, vz = px - rcx, pz - rcz
                                vl = math.hypot(vx, vz)
                                if vl > 1e-4:
                                    wvec = (vx / vl, vz / vl)
                        return worst, wvec

                    shift_x = shift_z = 0.0
                    is_forced = addr in FORCE_INCLUDE_ADDRESSES
                    clr_r, vec_r = min_poly_clearance(0.0, 0.0, road_segs)
                    if clr_r < 1.0:
                        max_nudge = 5.5 if is_forced else 4.0
                        need = min(max_nudge, (1.0 - clr_r) + 0.4)
                        sx, sz = vec_r[0] * need, vec_r[1] * need
                        clr_r2, _ = min_poly_clearance(sx, sz, road_segs)
                        if clr_r2 >= 0.85:
                            shift_x, shift_z = sx, sz
                        elif is_forced:
                            if clr_r2 > clr_r:
                                shift_x, shift_z = sx, sz
                        else:
                            skipped.append((addr or f"({cx:.1f},{cz:.1f})", round(cx, 1), round(cz, 1), f"zu nah an Straße (clr={clr_r:.2f}m -> {clr_r2:.2f}m)"))
                            elem.clear()
                            continue

                    if bach_segs and not is_forced:
                        clr_b, _ = min_poly_clearance(shift_x, shift_z, bach_segs)
                        if clr_b < 0.3:
                            skipped.append((addr or f"({cx:.1f},{cz:.1f})", round(cx, 1), round(cz, 1), f"im Stadtbach (clr={clr_b:.2f}m)"))
                            elem.clear()
                            continue

                    # Wall- und Roof-Polygone sammeln
                    walls_raw, roofs_raw = [], []
                    min_y, max_y = 1e9, -1e9
                    for ws in elem.findall(".//" + NS_BLDG + "WallSurface"):
                        for pl in ws.findall(".//" + NS_GML + "posList"):
                            if pl.text:
                                pts = parse_poslist_3d(pl.text)
                                if len(pts) >= 3:
                                    walls_raw.append(pts)
                                    for p in pts:
                                        min_y = min(min_y, p[1])
                                        max_y = max(max_y, p[1])
                    for rs in elem.findall(".//" + NS_BLDG + "RoofSurface"):
                        for pl in rs.findall(".//" + NS_GML + "posList"):
                            if pl.text:
                                pts = parse_poslist_3d(pl.text)
                                if len(pts) >= 3:
                                    roofs_raw.append(pts)
                                    for p in pts:
                                        min_y = min(min_y, p[1])
                                        max_y = max(max_y, p[1])
                    if not walls_raw and not roofs_raw:
                        elem.clear()
                        continue

                    rt_el = elem.find(NS_BLDG + "roofType")
                    rt = rt_el.text.strip() if rt_el is not None and rt_el.text else ""
                    is_flat = 1 if rt == "1000" else 0
                    xz_scale = 1.0 if best_area >= 350.0 else 0.94

                    def to_local(p, extend_floor=False):
                        lx = (p[0] - cx) * xz_scale
                        lz = (p[2] - cz) * xz_scale
                        ly = p[1] - min_y
                        if extend_floor and ly < 0.25:
                            ly = -2.2
                        return (lx, ly, lz)

                    wall_off = total_wall_tris
                    w_cnt = 0
                    for poly in walls_raw:
                        lpoly = [to_local(p, True) for p in poly]
                        for tri in triangulate_3d_polygon(lpoly, False):
                            pack_tri(wall_buf, tri[0], tri[1], tri[2])
                            w_cnt += 1
                    total_wall_tris += w_cnt

                    roof_off = total_roof_tris
                    r_cnt = 0
                    for poly in roofs_raw:
                        lpoly = [to_local(p, False) for p in poly]
                        for tri in triangulate_3d_polygon(lpoly, True):
                            pack_tri(roof_buf, tri[0], tri[1], tri[2])
                            r_cnt += 1
                    total_roof_tris += r_cnt

                    if w_cnt == 0 and r_cnt == 0:
                        elem.clear()
                        continue

                    max_id_num += 1
                    new_id = f"lod2_{max_id_num:03d}"
                    ncx, ncz = cx + shift_x, cz + shift_z
                    shifted_poly = [
                        (cx + (p[0] - cx) * xz_scale + shift_x, 0.0, cz + (p[2] - cz) * xz_scale + shift_z)
                        for p in best_gpoly
                    ]
                    safe_cols = compute_safe_cols(shifted_poly)
                    if fn.startswith("31001_3"):
                        cat = "landmark"
                    elif fn.startswith("31001_2") or best_area >= 450.0:
                        cat = "commercial"
                    else:
                        cat = "residential"
                    label = addr if addr else f"Leutkirch Haus {max_id_num}"

                    items.append([
                        new_id,
                        label,
                        round(ncx, 1),
                        0.0,
                        round(ncz, 1),
                        cat,
                        is_flat,
                        wall_off,
                        w_cnt,
                        roof_off,
                        r_cnt,
                        safe_cols,
                    ])
                    existing_pts.append((round(ncx, 1), round(ncz, 1)))
                    added.append((new_id, label, round(ncx, 1), round(ncz, 1), round(gw, 1), round(gd, 1), round(max_y - min_y, 1), matched_zone))
                    elem.clear()

    print(f"3) Wiederhergestellt: {len(added)} Gebäude | Übersprungen: {len(skipped)}")
    for a in added:
        print(f"   + {a[0]}: {a[1]} @ ({a[2]}, {a[3]}) [{a[4]}x{a[5]}m, H={a[6]}m] <- {a[7]}")
    for s in skipped:
        print(f"   - skip {s[0]} @ ({s[1]}, {s[2]}): {s[3]}")

    if added:
        new_wall_b64 = base64.b64encode(bytes(wall_buf)).decode("ascii")
        new_roof_b64 = base64.b64encode(bytes(roof_buf)).decode("ascii")
        with open(BUILDINGS_JS, "w", encoding="utf-8") as f:
            f.write(header_comment)
            f.write("export const GEODATA_BUILDINGS = {\n")
            f.write(f"  quantScale: {Q},\n")
            f.write(f"  count: {len(items)},\n")
            f.write(f'  wallTrisB64: "{new_wall_b64}",\n')
            f.write(f'  roofTrisB64: "{new_roof_b64}",\n')
            f.write(f"  items: {json.dumps(items, ensure_ascii=False, separators=(',', ':'))}\n")
            f.write("};\n")
        print(f"4) {BUILDINGS_JS} aktualisiert: count={len(items)}")
    else:
        print("4) Keine Änderungen an geodataBuildings.js nötig.")

if __name__ == "__main__":
    main()
