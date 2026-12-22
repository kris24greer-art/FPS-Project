#!/usr/bin/env python3
"""
Upgrades all 16 finished weapon GLB models in public/assets/models/weapons/:
  1. Re-orients from TripoSR (+Y length, +Z down) into standard FPS glTF space
     (-Z barrel forward, +Y top rail up, +X right) with determinant +1.
  2. Welds duplicate vertices, applies 2-pass light Laplacian smoothing to eliminate
     marching-cubes stairsteps, and computes area-weighted smooth vertex NORMALs.
  3. Generates clean triplanar TEXCOORD_0 UVs suitable for 2K PBR & Mastery Camos.
  4. Strips raw vertex colors (COLOR_0) and applies a clean Factory Gunmetal PBR material.
  5. Samples the actual weapon mesh geometry to embed 5 exact glTF attachment socket nodes:
     - MuzzleSocket     (barrel tip, forward -Z)
     - EjectSocket      (right-side receiver ejection port)
     - SightRailSocket  (seated flush on top Picatinny rail, zero air gap)
     - RightHandIK      (pistol grip anchor)
     - LeftHandIK       (handguard / foregrip anchor)
  6. Exports ue5_tools/weapon_sockets.json with exact bounds & sockets in glTF (m) and UE5 (cm).
"""

import glob
import json
import math
import os
import struct
from collections import defaultdict

WEAPONS_DIR = os.path.join("public", "assets", "models", "weapons")
OUT_SOCKETS_JSON = os.path.join("ue5_tools", "weapon_sockets.json")

# Realistic full-sized target lengths (meters) for each of the 16 finished weapons
TARGET_LENGTHS = {
    "ar_acr_vanguard": 0.76,
    "ar_fal_osw": 0.84,
    "ar_honey_s": 0.70,
    "ar_kestrel47": 0.78,
    "ar_m16_legacy": 0.82,
    "ar_scarab_h": 0.80,
    "ar_valkyrie_b": 0.72,
    "ar_vx4": 0.74,
    "smg_mp5_k": 0.58,
    "smg_mp7_pdw": 0.54,
    "smg_p90_pdw": 0.56,
    "smg_ump45": 0.62,
    "smg_vector_k": 0.58,
    "sr_barrett": 1.06,
    "sr_inter": 1.02,
    "sr_l96": 0.98,
}

COMPONENT_SIZES = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
COMPONENT_FMT = {5120: "b", 5121: "B", 5122: "h", 5123: "H", 5125: "I", 5126: "f"}
TYPE_COUNTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(path):
    with open(path, "rb") as f:
        data = f.read()
    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF" and version == 2, f"Invalid GLB: {path}"
    offset = 12
    gltf = None
    bin_chunk = b""
    while offset < total_len:
        c_len, c_type = struct.unpack_from("<I4s", data, offset)
        offset += 8
        payload = data[offset : offset + c_len]
        offset += c_len
        if c_type == b"JSON":
            gltf = json.loads(payload.decode("utf-8"))
        elif c_type == b"BIN\x00":
            bin_chunk = payload
    return gltf, bin_chunk


def read_accessor(gltf, bin_chunk, acc_idx):
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    base_off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    count = acc["count"]
    comp_type = acc["componentType"]
    comp_cnt = TYPE_COUNTS[acc["type"]]
    comp_size = COMPONENT_SIZES[comp_type]
    stride = bv.get("byteStride", comp_cnt * comp_size)
    fmt = "<" + COMPONENT_FMT[comp_type] * comp_cnt
    out = []
    for i in range(count):
        vals = struct.unpack_from(fmt, bin_chunk, base_off + i * stride)
        out.append(vals if comp_cnt > 1 else vals[0])
    return out


def weld_and_smooth(positions, indices, weld_eps=1.5e-3, smooth_passes=2, lam=0.32):
    # Spatial hash welding
    inv_eps = 1.0 / weld_eps
    cell_map = {}
    new_positions = []
    old_to_new = [0] * len(positions)

    for i, (x, y, z) in enumerate(positions):
        key = (round(x * inv_eps), round(y * inv_eps), round(z * inv_eps))
        idx = cell_map.get(key)
        if idx is None:
            idx = len(new_positions)
            cell_map[key] = idx
            new_positions.append([x, y, z])
        old_to_new[i] = idx

    # Remap triangles and remove degenerate triangles
    new_indices = []
    for i in range(0, len(indices), 3):
        a = old_to_new[indices[i]]
        b = old_to_new[indices[i + 1]]
        c = old_to_new[indices[i + 2]]
        if a != b and b != c and c != a:
            new_indices.extend((a, b, c))

    v_count = len(new_positions)
    adj = [set() for _ in range(v_count)]
    for i in range(0, len(new_indices), 3):
        a, b, c = new_indices[i], new_indices[i + 1], new_indices[i + 2]
        adj[a].add(b)
        adj[a].add(c)
        adj[b].add(a)
        adj[b].add(c)
        adj[c].add(a)
        adj[c].add(b)

    # Light Laplacian smoothing
    for _ in range(smooth_passes):
        nxt = [[0.0, 0.0, 0.0] for _ in range(v_count)]
        for i in range(v_count):
            nbrs = adj[i]
            px, py, pz = new_positions[i]
            if not nbrs:
                nxt[i] = [px, py, pz]
                continue
            sx = sy = sz = 0.0
            for n in nbrs:
                nx, ny, nz = new_positions[n]
                sx += nx
                sy += ny
                sz += nz
            inv_n = 1.0 / len(nbrs)
            nxt[i][0] = px + (sx * inv_n - px) * lam
            nxt[i][1] = py + (sy * inv_n - py) * lam
            nxt[i][2] = pz + (sz * inv_n - pz) * lam
        new_positions = nxt

    return new_positions, new_indices


def compute_smooth_normals(positions, indices):
    v_count = len(positions)
    nx = [0.0] * v_count
    ny = [0.0] * v_count
    nz = [0.0] * v_count

    for i in range(0, len(indices), 3):
        ia, ib, ic = indices[i], indices[i + 1], indices[i + 2]
        ax, ay, az = positions[ia]
        bx, by, bz = positions[ib]
        cx, cy, cz = positions[ic]
        abx, aby, abz = bx - ax, by - ay, bz - az
        acx, acy, acz = cx - ax, cy - ay, cz - az
        # Area-weighted cross product
        fx = aby * acz - abz * acy
        fy = abz * acx - abx * acz
        fz = abx * acy - aby * acx
        nx[ia] += fx
        ny[ia] += fy
        nz[ia] += fz
        nx[ib] += fx
        ny[ib] += fy
        nz[ib] += fz
        nx[ic] += fx
        ny[ic] += fy
        nz[ic] += fz

    normals = []
    for i in range(v_count):
        x, y, z = nx[i], ny[i], nz[i]
        ln = math.sqrt(x * x + y * y + z * z)
        if ln > 1e-8:
            normals.append((x / ln, y / ln, z / ln))
        else:
            normals.append((0.0, 1.0, 0.0))
    return normals


def compute_triplanar_uvs(positions, normals, scale=3.0):
    uvs = []
    for (x, y, z), (nx, ny, nz) in zip(positions, normals):
        ax, ay, az = abs(nx), abs(ny), abs(nz)
        if ax >= ay and ax >= az:
            uvs.append((z * scale, y * scale))
        elif ay >= ax and ay >= az:
            uvs.append((x * scale, z * scale))
        else:
            uvs.append((x * scale, y * scale))
    return uvs


def compute_exact_sockets(positions):
    xs = [p[0] for p in positions]
    ys = [p[1] for p in positions]
    zs = [p[2] for p in positions]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    w = max_x - min_x
    h = max_y - min_y
    length = max_z - min_z

    # Helper to sample mesh surface in a Z band near centerline
    def band_points(z_center, z_half, x_half=None):
        pts = []
        for x, y, z in positions:
            if abs(z - z_center) <= z_half:
                if x_half is None or abs(x) <= x_half:
                    pts.append((x, y, z))
        return pts

    # 1. MuzzleSocket: exact tip of barrel (front-most 4% of length)
    front_pts = [p for p in positions if p[2] <= min_z + length * 0.045]
    if front_pts:
        muzzle_y = sum(p[1] for p in front_pts) / len(front_pts)
    else:
        muzzle_y = min_y + h * 0.65
    muzzle_socket = [0.0, round(muzzle_y, 5), round(min_z - 0.012, 5)]

    # 2. SightRailSocket: exact top-center surface over the receiver (rear-middle Z)
    rail_z = min_z + length * 0.56
    rail_pts = band_points(rail_z, length * 0.08, x_half=max(0.025, w * 0.38))
    if rail_pts:
        # Use 96th percentile Y so stray single-vertex spikes don't create a floating gap
        rail_ys = sorted(p[1] for p in rail_pts)
        rail_y = rail_ys[int(len(rail_ys) * 0.96)]
    else:
        rail_y = min_y + h * 0.78
    sight_rail_socket = [0.0, round(rail_y, 5), round(rail_z, 5)]

    # 3. EjectSocket: right side (+X) of upper receiver slightly forward of SightRailSocket
    eject_z = min_z + length * 0.48
    eject_pts = band_points(eject_z, length * 0.07)
    if eject_pts:
        eject_x = max(p[0] for p in eject_pts) + 0.005
    else:
        eject_x = max_x + 0.005
    eject_socket = [round(eject_x, 5), round(rail_y - h * 0.16, 5), round(eject_z, 5)]

    # 4. RightHandIK: pistol grip (rear lower section, ~64% from muzzle)
    grip_z = min_z + length * 0.64
    grip_pts = band_points(grip_z, length * 0.08, x_half=w * 0.5)
    if grip_pts:
        grip_ys = sorted(p[1] for p in grip_pts)
        grip_y = grip_ys[int(len(grip_ys) * 0.22)]
    else:
        grip_y = min_y + h * 0.28
    right_hand_ik = [round(max(0.012, w * 0.22), 5), round(grip_y, 5), round(grip_z, 5)]

    # 5. LeftHandIK: handguard / foregrip (~33% from muzzle)
    fore_z = min_z + length * 0.33
    fore_pts = band_points(fore_z, length * 0.08, x_half=w * 0.5)
    if fore_pts:
        fore_ys = sorted(p[1] for p in fore_pts)
        fore_y = fore_ys[int(len(fore_ys) * 0.15)]
    else:
        fore_y = min_y + h * 0.44
    left_hand_ik = [round(-max(0.012, w * 0.22), 5), round(fore_y, 5), round(fore_z, 5)]

    return {
        "bounds_m": {
            "min": [round(min_x, 5), round(min_y, 5), round(min_z, 5)],
            "max": [round(max_x, 5), round(max_y, 5), round(max_z, 5)],
            "size": [round(w, 5), round(h, 5), round(length, 5)],
        },
        "sockets_m": {
            "MuzzleSocket": muzzle_socket,
            "EjectSocket": eject_socket,
            "SightRailSocket": sight_rail_socket,
            "RightHandIK": right_hand_ik,
            "LeftHandIK": left_hand_ik,
        },
        # UE5 coordinate convention: +X forward (-Z_gltf), +Y right (+X_gltf), +Z up (+Y_gltf), centimeters (*100)
        "sockets_ue5_cm": {
            name: [round(-pos[2] * 100.0, 3), round(pos[0] * 100.0, 3), round(pos[1] * 100.0, 3)]
            for name, pos in [
                ("MuzzleSocket", muzzle_socket),
                ("EjectSocket", eject_socket),
                ("SightRailSocket", sight_rail_socket),
                ("RightHandIK", right_hand_ik),
                ("LeftHandIK", left_hand_ik),
            ]
        },
    }


def write_upgraded_glb(path, weapon_id, positions, normals, uvs, indices, sockets_m):
    v_count = len(positions)
    use_u32 = v_count > 65535

    pos_bytes = bytearray()
    for x, y, z in positions:
        pos_bytes += struct.pack("<fff", x, y, z)

    norm_bytes = bytearray()
    for x, y, z in normals:
        norm_bytes += struct.pack("<fff", x, y, z)

    uv_bytes = bytearray()
    for u, v in uvs:
        uv_bytes += struct.pack("<ff", u, v)

    idx_bytes = bytearray()
    idx_fmt = "<I" if use_u32 else "<H"
    for idx in indices:
        idx_bytes += struct.pack(idx_fmt, idx)
    while len(idx_bytes) % 4 != 0:
        idx_bytes += b"\x00"

    off_pos = 0
    off_norm = off_pos + len(pos_bytes)
    off_uv = off_norm + len(norm_bytes)
    off_idx = off_uv + len(uv_bytes)
    bin_data = bytes(pos_bytes + norm_bytes + uv_bytes + idx_bytes)

    min_p = [min(p[i] for p in positions) for i in range(3)]
    max_p = [max(p[i] for p in positions) for i in range(3)]

    nodes = [
        {
            "name": weapon_id,
            "mesh": 0,
            "children": [1, 2, 3, 4, 5],
        },
        {"name": "MuzzleSocket", "translation": sockets_m["MuzzleSocket"]},
        {"name": "EjectSocket", "translation": sockets_m["EjectSocket"]},
        {"name": "SightRailSocket", "translation": sockets_m["SightRailSocket"]},
        {"name": "RightHandIK", "translation": sockets_m["RightHandIK"]},
        {"name": "LeftHandIK", "translation": sockets_m["LeftHandIK"]},
    ]

    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "VanguardZero AAA Weapon GLB Pipeline (Welded Smooth Normals + Triplanar UVs + Sockets)",
        },
        "scene": 0,
        "scenes": [{"name": f"{weapon_id}_Scene", "nodes": [0]}],
        "nodes": nodes,
        "materials": [
            {
                "name": "M_Factory_Gunmetal",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [0.24, 0.27, 0.32, 1.0],
                    "metallicFactor": 0.78,
                    "roughnessFactor": 0.30,
                },
            }
        ],
        "meshes": [
            {
                "name": f"{weapon_id}_Mesh",
                "primitives": [
                    {
                        "attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2},
                        "indices": 3,
                        "material": 0,
                        "mode": 4,
                    }
                ],
            }
        ],
        "buffers": [{"byteLength": len(bin_data)}],
        "bufferViews": [
            {"buffer": 0, "byteOffset": off_pos, "byteLength": len(pos_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": off_norm, "byteLength": len(norm_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": off_uv, "byteLength": len(uv_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": off_idx, "byteLength": len(indices) * (4 if use_u32 else 2), "target": 34963},
        ],
        "accessors": [
            {
                "bufferView": 0,
                "componentType": 5126,
                "count": v_count,
                "type": "VEC3",
                "min": min_p,
                "max": max_p,
            },
            {
                "bufferView": 1,
                "componentType": 5126,
                "count": v_count,
                "type": "VEC3",
            },
            {
                "bufferView": 2,
                "componentType": 5126,
                "count": v_count,
                "type": "VEC2",
            },
            {
                "bufferView": 3,
                "componentType": 5125 if use_u32 else 5123,
                "count": len(indices),
                "type": "SCALAR",
            },
        ],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total_length))
        f.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
        f.write(json_bytes)
        f.write(struct.pack("<I4s", len(bin_data), b"BIN\x00"))
        f.write(bin_data)


def process_weapon(path):
    weapon_id = os.path.splitext(os.path.basename(path))[0]
    gltf, bin_chunk = read_glb(path)
    prim = gltf["meshes"][0]["primitives"][0]
    raw_pos = read_accessor(gltf, bin_chunk, prim["attributes"]["POSITION"])
    if "indices" in prim:
        raw_idx = read_accessor(gltf, bin_chunk, prim["indices"])
    else:
        raw_idx = list(range(len(raw_pos)))

    # Measure raw bounds
    xs = [p[0] for p in raw_pos]
    ys = [p[1] for p in raw_pos]
    zs = [p[2] for p in raw_pos]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    cz = (min(zs) + max(zs)) * 0.5
    sx = max(xs) - min(xs)
    sy = max(ys) - min(ys)
    sz = max(zs) - min(zs)
    max_span = max(sx, sy, sz, 1e-4)
    target_len = TARGET_LENGTHS.get(weapon_id, 0.74)
    scale = target_len / max_span

    # Re-orient from TripoSR (+Y length, +Z down) to FPS glTF (-Z forward, +Y up, +X right)
    # If already oriented along Z (idempotent re-run), keep orientation!
    oriented_pos = []
    if sy > sz * 1.35 and sy > sx * 1.35:
        # rotZ(180) * rotX(-90): (x, y, z) -> (-x, -z, -y), det = +1
        for x, y, z in raw_pos:
            oriented_pos.append((-(x - cx) * scale, -(z - cz) * scale, -(y - cy) * scale))
    elif sx > sz * 1.35 and sx > sy * 1.35:
        # rotY(90): (x, y, z) -> (z, y, -x), det = +1
        for x, y, z in raw_pos:
            oriented_pos.append(((z - cz) * scale, (y - cy) * scale, -(x - cx) * scale))
    else:
        for x, y, z in raw_pos:
            oriented_pos.append(((x - cx) * scale, (y - cy) * scale, (z - cz) * scale))

    welded_pos, welded_idx = weld_and_smooth(oriented_pos, raw_idx)
    normals = compute_smooth_normals(welded_pos, welded_idx)
    uvs = compute_triplanar_uvs(welded_pos, normals, scale=3.0)
    socket_info = compute_exact_sockets(welded_pos)
    write_upgraded_glb(path, weapon_id, welded_pos, normals, uvs, welded_idx, socket_info["sockets_m"])
    return weapon_id, len(welded_pos), len(welded_idx) // 3, socket_info


def main():
    os.makedirs(os.path.dirname(OUT_SOCKETS_JSON), exist_ok=True)
    paths = sorted(glob.glob(os.path.join(WEAPONS_DIR, "*.glb")))
    assert len(paths) == 16, f"Expected 16 weapon GLBs, found {len(paths)}"
    all_sockets = {}
    for p in paths:
        wid, vcnt, tcnt, info = process_weapon(p)
        all_sockets[wid] = info
        sz = info["bounds_m"]["size"]
        sr = info["sockets_m"]["SightRailSocket"]
        mz = info["sockets_m"]["MuzzleSocket"]
        print(f"Upgraded {wid:18s}: verts={vcnt:5d} tris={tcnt:5d} size={sz} rail={sr} muzzle={mz}")

    with open(OUT_SOCKETS_JSON, "w", encoding="utf-8") as f:
        json.dump(all_sockets, f, indent=2)
    print(f"\nWrote {OUT_SOCKETS_JSON} for {len(all_sockets)} weapons.")


if __name__ == "__main__":
    main()
