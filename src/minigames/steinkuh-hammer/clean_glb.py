import json
import struct
import sys
from collections import defaultdict


COMP_FMT = {
    5120: ("b", 1),
    5121: ("B", 1),
    5122: ("h", 2),
    5123: ("H", 2),
    5125: ("I", 4),
    5126: ("f", 4),
}


def read_glb(path):
    with open(path, "rb") as f:
        data = f.read()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF" and version == 2, f"Not glTF 2.0: {magic} v{version}"
    off = 12
    jlen, jtype = struct.unpack_from("<I4s", data, off)
    assert jtype == b"JSON"
    off += 8
    meta = json.loads(data[off : off + jlen].decode("utf-8"))
    off += jlen
    blen, btype = struct.unpack_from("<I4s", data, off)
    assert btype == b"BIN\x00"
    off += 8
    bin_buf = bytearray(data[off : off + blen])
    return meta, bin_buf


def write_glb(path, meta, bin_buf):
    jbytes = json.dumps(meta, separators=(",", ":")).encode("utf-8")
    while len(jbytes) % 4 != 0:
        jbytes += b" "
    while len(bin_buf) % 4 != 0:
        bin_buf.append(0)
    total_len = 12 + 8 + len(jbytes) + 8 + len(bin_buf)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total_len))
        f.write(struct.pack("<I4s", len(jbytes), b"JSON"))
        f.write(jbytes)
        f.write(struct.pack("<I4s", len(bin_buf), b"BIN\x00"))
        f.write(bin_buf)


def get_accessor_slice(meta, acc_idx):
    acc = meta["accessors"][acc_idx]
    bv = meta["bufferViews"][acc["bufferView"]]
    base_off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    stride = bv.get("byteStride")
    return acc, bv, base_off, stride


def read_positions(meta, bin_buf, acc_idx):
    acc, bv, off, stride = get_accessor_slice(meta, acc_idx)
    assert acc["type"] == "VEC3" and acc["componentType"] == 5126
    count = acc["count"]
    step = stride if stride else 12
    pts = []
    for i in range(count):
        pts.append(struct.unpack_from("<fff", bin_buf, off + i * step))
    return pts


def read_indices(meta, bin_buf, acc_idx):
    acc, bv, off, stride = get_accessor_slice(meta, acc_idx)
    fmt, sz = COMP_FMT[acc["componentType"]]
    count = acc["count"]
    assert not stride or stride == sz
    return list(struct.unpack_from(f"<{count}{fmt}", bin_buf, off)), fmt, sz, acc, bv, off


def clean_glb(src_path, dst_path, weld_scale=1000.0):
    meta, bin_buf = read_glb(src_path)

    # Collect all primitives and weld vertices spatially across all primitives
    prim_data = []
    key_to_id = {}
    parent = []

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    def get_vid(pt):
        k = (int(round(pt[0] * weld_scale)), int(round(pt[1] * weld_scale)), int(round(pt[2] * weld_scale)))
        vid = key_to_id.get(k)
        if vid is None:
            vid = len(parent)
            parent.append(vid)
            key_to_id[k] = vid
        return vid

    for mi, mesh in enumerate(meta.get("meshes", [])):
        for pi, prim in enumerate(mesh.get("primitives", [])):
            if "indices" not in prim or "POSITION" not in prim.get("attributes", {}):
                continue
            pts = read_positions(meta, bin_buf, prim["attributes"]["POSITION"])
            idxs, fmt, sz, acc, bv, off = read_indices(meta, bin_buf, prim["indices"])
            vids = [get_vid(p) for p in pts]
            tri_vids = []
            for t in range(0, len(idxs), 3):
                i0, i1, i2 = idxs[t], idxs[t + 1], idxs[t + 2]
                v0, v1, v2 = vids[i0], vids[i1], vids[i2]
                union(v0, v1)
                union(v1, v2)
                tri_vids.append((i0, i1, i2, v0))
            prim_data.append((mi, pi, prim, idxs, fmt, sz, acc, bv, off, tri_vids))

    # Count triangles per connected component
    comp_tris = defaultdict(int)
    for item in prim_data:
        for _, _, _, v0 in item[9]:
            comp_tris[find(v0)] += 1

    sorted_comps = sorted(comp_tris.items(), key=lambda kv: kv[1], reverse=True)
    total_tris = sum(comp_tris.values())
    print(f"Total triangles: {total_tris}, connected components: {len(sorted_comps)}")
    for idx, (cid, cnt) in enumerate(sorted_comps[:15]):
        pct = 100.0 * cnt / total_tris
        print(f"  comp[{idx}]: {cnt} tris ({pct:.2f}%)")

    # Keep only the largest connected component (main cow + calf sculpture)
    main_comp = sorted_comps[0][0]
    kept_total = 0
    removed_total = 0

    empty_prims = set()
    for mi, pi, prim, idxs, fmt, sz, acc, bv, off, tri_vids in prim_data:
        new_idxs = []
        for i0, i1, i2, v0 in tri_vids:
            if find(v0) == main_comp:
                new_idxs.extend((i0, i1, i2))
                kept_total += 1
            else:
                removed_total += 1

        if not new_idxs:
            empty_prims.add((mi, pi))
            continue

        # Write filtered indices in-place into existing index bufferView
        packed = struct.pack(f"<{len(new_idxs)}{fmt}", *new_idxs)
        bin_buf[off : off + len(packed)] = packed
        acc["count"] = len(new_idxs)

    # Drop any completely emptied primitives
    if empty_prims:
        for mi, mesh in enumerate(meta.get("meshes", [])):
            mesh["primitives"] = [
                p for pi, p in enumerate(mesh["primitives"]) if (mi, pi) not in empty_prims
            ]
        print(f"Removed {len(empty_prims)} empty primitives")

    print(f"Kept triangles: {kept_total}, removed triangles: {removed_total} ({100.0 * removed_total / total_tris:.2f}%)")
    write_glb(dst_path, meta, bin_buf)
    print(f"Wrote cleaned GLB to {dst_path}")


if __name__ == "__main__":
    clean_glb(sys.argv[1], sys.argv[2])
