#!/usr/bin/env python3
"""
Generator aset prototipe EduVape AR (zero external dependencies):
1. Menghasilkan 8 file glTF 2.0 binary (.glb) ringan & valid di assets/models/
2. Menghasilkan gambar target AR kontras tinggi (target-ar.png & target-ar.svg) di assets/targets/
"""

import json
import math
import os
import struct
import zlib

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(ROOT_DIR, "assets", "models")
TARGETS_DIR = os.path.join(ROOT_DIR, "assets", "targets")


# ==============================================================================
# 1. MINI GLTF 2.0 (.GLB) BUILDER
# ==============================================================================

def _normalize(v):
    length = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
    if length < 1e-9:
        return (0.0, 1.0, 0.0)
    return (v[0] / length, v[1] / length, v[2] / length)


def _transform_point(p, scale=(1, 1, 1), rot=(0, 0, 0), pos=(0, 0, 0)):
    x, y, z = p[0] * scale[0], p[1] * scale[1], p[2] * scale[2]
    rx, ry, rz = rot
    # Rotate X
    if rx:
        c, s = math.cos(rx), math.sin(rx)
        y, z = y * c - z * s, y * s + z * c
    # Rotate Y
    if ry:
        c, s = math.cos(ry), math.sin(ry)
        x, z = x * c + z * s, -x * s + z * c
    # Rotate Z
    if rz:
        c, s = math.cos(rz), math.sin(rz)
        x, y = x * c - y * s, x * s + y * c
    return (x + pos[0], y + pos[1], z + pos[2])


def _transform_normal(n, scale=(1, 1, 1), rot=(0, 0, 0)):
    # Inverse transpose scale for normals
    nx = n[0] / (scale[0] if abs(scale[0]) > 1e-6 else 1.0)
    ny = n[1] / (scale[1] if abs(scale[1]) > 1e-6 else 1.0)
    nz = n[2] / (scale[2] if abs(scale[2]) > 1e-6 else 1.0)
    rx, ry, rz = rot
    if rx:
        c, s = math.cos(rx), math.sin(rx)
        ny, nz = ny * c - nz * s, ny * s + nz * c
    if ry:
        c, s = math.cos(ry), math.sin(ry)
        nx, nz = nx * c + nz * s, -nx * s + nz * c
    if rz:
        c, s = math.cos(rz), math.sin(rz)
        nx, ny = nx * c - ny * s, nx * s + ny * c
    return _normalize((nx, ny, nz))


def make_sphere(radius=1.0, rings=14, sectors=20, scale=(1, 1, 1), rot=(0, 0, 0), pos=(0, 0, 0)):
    positions, normals, indices = [], [], []
    for r in range(rings + 1):
        phi = math.pi * r / rings
        sp, cp = math.sin(phi), math.cos(phi)
        for s in range(sectors + 1):
            theta = 2.0 * math.pi * s / sectors
            st, ct = math.sin(theta), math.cos(theta)
            nx, ny, nz = sp * ct, cp, sp * st
            p = _transform_point((radius * nx, radius * ny, radius * nz), scale, rot, pos)
            n = _transform_normal((nx, ny, nz), scale, rot)
            positions.append(p)
            normals.append(n)
    stride = sectors + 1
    for r in range(rings):
        for s in range(sectors):
            i0 = r * stride + s
            i1 = i0 + 1
            i2 = (r + 1) * stride + s
            i3 = i2 + 1
            indices.extend([i0, i1, i2, i1, i3, i2])
    return positions, normals, indices


def make_cylinder(r_top=0.5, r_bottom=0.5, height=1.0, segs=20, scale=(1, 1, 1), rot=(0, 0, 0), pos=(0, 0, 0)):
    positions, normals, indices = [], [], []
    half_h = height * 0.5
    slope = (r_bottom - r_top) / max(height, 1e-6)

    # Side surface
    for row, (y, rad) in enumerate([(half_h, r_top), (-half_h, r_bottom)]):
        for s in range(segs + 1):
            theta = 2.0 * math.pi * s / segs
            ct, st = math.cos(theta), math.sin(theta)
            p = _transform_point((rad * ct, y, rad * st), scale, rot, pos)
            n = _transform_normal(_normalize((ct, slope, st)), scale, rot)
            positions.append(p)
            normals.append(n)
    stride = segs + 1
    for s in range(segs):
        i0 = s
        i1 = s + 1
        i2 = stride + s
        i3 = stride + s + 1
        indices.extend([i0, i1, i2, i1, i3, i2])

    # Caps
    for is_top, y, rad, ny in [(True, half_h, r_top, 1.0), (False, -half_h, r_bottom, -1.0)]:
        if rad <= 1e-6:
            continue
        center_idx = len(positions)
        positions.append(_transform_point((0, y, 0), scale, rot, pos))
        normals.append(_transform_normal((0, ny, 0), scale, rot))
        ring_start = len(positions)
        for s in range(segs + 1):
            theta = 2.0 * math.pi * s / segs
            ct, st = math.cos(theta), math.sin(theta)
            positions.append(_transform_point((rad * ct, y, rad * st), scale, rot, pos))
            normals.append(_transform_normal((0, ny, 0), scale, rot))
        for s in range(segs):
            if is_top:
                indices.extend([center_idx, ring_start + s + 1, ring_start + s])
            else:
                indices.extend([center_idx, ring_start + s, ring_start + s + 1])

    return positions, normals, indices


def make_box(w=1.0, h=1.0, d=1.0, scale=(1, 1, 1), rot=(0, 0, 0), pos=(0, 0, 0)):
    hw, hh, hd = w * 0.5, h * 0.5, d * 0.5
    faces = [
        ((0, 0, 1), [(-hw, -hh, hd), (hw, -hh, hd), (hw, hh, hd), (-hw, hh, hd)]),
        ((0, 0, -1), [(hw, -hh, -hd), (-hw, -hh, -hd), (-hw, hh, -hd), (hw, hh, -hd)]),
        ((1, 0, 0), [(hw, -hh, hd), (hw, -hh, -hd), (hw, hh, -hd), (hw, hh, hd)]),
        ((-1, 0, 0), [(-hw, -hh, -hd), (-hw, -hh, hd), (-hw, hh, hd), (-hw, hh, -hd)]),
        ((0, 1, 0), [(-hw, hh, hd), (hw, hh, hd), (hw, hh, -hd), (-hw, hh, -hd)]),
        ((0, -1, 0), [(-hw, -hh, -hd), (hw, -hh, -hd), (hw, -hh, hd), (-hw, -hh, hd)]),
    ]
    positions, normals, indices = [], [], []
    for n, verts in faces:
        base = len(positions)
        tn = _transform_normal(n, scale, rot)
        for v in verts:
            positions.append(_transform_point(v, scale, rot, pos))
            normals.append(tn)
        indices.extend([base, base + 1, base + 2, base, base + 2, base + 3])
    return positions, normals, indices


def make_torus(major_r=0.8, minor_r=0.1, major_segs=28, minor_segs=12, arc=2.0 * math.pi,
               scale=(1, 1, 1), rot=(0, 0, 0), pos=(0, 0, 0)):
    positions, normals, indices = [], [], []
    for i in range(major_segs + 1):
        u = arc * i / major_segs
        cu, su = math.cos(u), math.sin(u)
        for j in range(minor_segs + 1):
            v = 2.0 * math.pi * j / minor_segs
            cv, sv = math.cos(v), math.sin(v)
            x = (major_r + minor_r * cv) * cu
            y = minor_r * sv
            z = (major_r + minor_r * cv) * su
            nx, ny, nz = cv * cu, sv, cv * su
            positions.append(_transform_point((x, y, z), scale, rot, pos))
            normals.append(_transform_normal((nx, ny, nz), scale, rot))
    stride = minor_segs + 1
    for i in range(major_segs):
        for j in range(minor_segs):
            i0 = i * stride + j
            i1 = i0 + 1
            i2 = (i + 1) * stride + j
            i3 = i2 + 1
            indices.extend([i0, i2, i1, i1, i2, i3])
    return positions, normals, indices


class GLBBuilder:
    def __init__(self):
        self.materials = []
        self.primitives = []  # list of (mat_idx, positions, normals, indices)

    def add_material(self, name, rgba, metallic=0.1, roughness=0.55, emissive=None, alpha_mode="OPAQUE"):
        mat = {
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorFactor": [float(c) for c in rgba],
                "metallicFactor": float(metallic),
                "roughnessFactor": float(roughness),
            },
            "doubleSided": True,
        }
        if emissive:
            mat["emissiveFactor"] = [float(c) for c in emissive]
        if alpha_mode != "OPAQUE":
            mat["alphaMode"] = alpha_mode
        idx = len(self.materials)
        self.materials.append(mat)
        return idx

    def add_mesh_part(self, mat_idx, geometry):
        positions, normals, indices = geometry
        self.primitives.append((mat_idx, positions, normals, indices))

    def export(self, filepath):
        # Merge primitives by material to keep GLB compact and fast
        grouped = {}
        for mat_idx, pos, norm, idx in self.primitives:
            if mat_idx not in grouped:
                grouped[mat_idx] = ([], [], [])
            g_pos, g_norm, g_idx = grouped[mat_idx]
            offset = len(g_pos)
            g_pos.extend(pos)
            g_norm.extend(norm)
            g_idx.extend([i + offset for i in idx])

        bin_data = bytearray()
        buffer_views = []
        accessors = []
        gltf_primitives = []

        def _append_bytes(raw, target=None):
            while len(bin_data) % 4 != 0:
                bin_data.append(0)
            byte_offset = len(bin_data)
            bin_data.extend(raw)
            bv = {
                "buffer": 0,
                "byteOffset": byte_offset,
                "byteLength": len(raw),
            }
            if target is not None:
                bv["target"] = target
            bv_idx = len(buffer_views)
            buffer_views.append(bv)
            return bv_idx

        for mat_idx, (positions, normals, indices) in grouped.items():
            # Positions
            pos_bytes = bytearray()
            min_v = [float("inf")] * 3
            max_v = [float("-inf")] * 3
            for p in positions:
                pos_bytes.extend(struct.pack("<3f", p[0], p[1], p[2]))
                for k in range(3):
                    if p[k] < min_v[k]:
                        min_v[k] = p[k]
                    if p[k] > max_v[k]:
                        max_v[k] = p[k]
            pos_bv = _append_bytes(pos_bytes, target=34962)
            pos_acc = len(accessors)
            accessors.append({
                "bufferView": pos_bv,
                "componentType": 5126,  # FLOAT
                "count": len(positions),
                "type": "VEC3",
                "min": min_v,
                "max": max_v,
            })

            # Normals
            norm_bytes = bytearray()
            for n in normals:
                norm_bytes.extend(struct.pack("<3f", n[0], n[1], n[2]))
            norm_bv = _append_bytes(norm_bytes, target=34962)
            norm_acc = len(accessors)
            accessors.append({
                "bufferView": norm_bv,
                "componentType": 5126,
                "count": len(normals),
                "type": "VEC3",
            })

            # Indices (UNSIGNED_SHORT if < 65535 else UNSIGNED_INT)
            use_u32 = len(positions) >= 65535
            idx_bytes = bytearray()
            fmt = "<I" if use_u32 else "<H"
            for i in indices:
                idx_bytes.extend(struct.pack(fmt, i))
            idx_bv = _append_bytes(idx_bytes, target=34963)
            idx_acc = len(accessors)
            accessors.append({
                "bufferView": idx_bv,
                "componentType": 5125 if use_u32 else 5123,
                "count": len(indices),
                "type": "SCALAR",
            })

            gltf_primitives.append({
                "attributes": {
                    "POSITION": pos_acc,
                    "NORMAL": norm_acc,
                },
                "indices": idx_acc,
                "material": mat_idx,
            })

        while len(bin_data) % 4 != 0:
            bin_data.append(0)

        gltf = {
            "asset": {
                "version": "2.0",
                "generator": "EduVape-AR-AssetGenerator",
            },
            "scene": 0,
            "scenes": [{"nodes": [0]}],
            "nodes": [{"mesh": 0, "name": "EduVapeModel"}],
            "meshes": [{"name": "EduVapeMesh", "primitives": gltf_primitives}],
            "materials": self.materials,
            "buffers": [{"byteLength": len(bin_data)}],
            "bufferViews": buffer_views,
            "accessors": accessors,
        }

        json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(json_bytes) % 4 != 0:
            json_bytes += b" "

        total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
        header = struct.pack("<3I", 0x46546C67, 2, total_len)
        json_chunk = struct.pack("<2I", len(json_bytes), 0x4E4F534A) + json_bytes
        bin_chunk = struct.pack("<2I", len(bin_data), 0x004E4942) + bytes(bin_data)

        os.makedirs(os.path.dirname(filepath), exist_ok=True)
        with open(filepath, "wb") as f:
            f.write(header + json_chunk + bin_chunk)
        return os.path.getsize(filepath)


# ==============================================================================
# 2. DEFINISI 8 MODEL 3D EDUKATIF
# ==============================================================================

def build_vape_device():
    b = GLBBuilder()
    m_body = b.add_material("PodBody", [0.13, 0.17, 0.24, 1.0], metallic=0.45, roughness=0.32)
    m_accent = b.add_material("Accent", [0.22, 0.74, 0.97, 1.0], metallic=0.3, roughness=0.35, emissive=[0.04, 0.16, 0.24])
    m_tank = b.add_material("TankGlass", [0.95, 0.65, 0.18, 0.72], metallic=0.05, roughness=0.18, alpha_mode="BLEND")
    m_coil = b.add_material("Coil", [0.88, 0.34, 0.14, 1.0], metallic=0.75, roughness=0.3, emissive=[0.35, 0.08, 0.02])
    m_mouth = b.add_material("Mouthpiece", [0.08, 0.10, 0.14, 1.0], metallic=0.1, roughness=0.45)
    m_vapor = b.add_material("Aerosol", [0.80, 0.87, 0.94, 0.65], metallic=0.0, roughness=0.85, alpha_mode="BLEND")
    m_warn = b.add_material("HazardDot", [0.96, 0.28, 0.32, 1.0], metallic=0.1, roughness=0.35, emissive=[0.28, 0.05, 0.06])

    # Main pod battery body
    b.add_mesh_part(m_body, make_box(0.46, 1.05, 0.24, pos=(0, -0.35, 0)))
    # Side rounded trim cylinders
    b.add_mesh_part(m_body, make_cylinder(0.12, 0.12, 1.05, pos=(-0.23, -0.35, 0)))
    b.add_mesh_part(m_body, make_cylinder(0.12, 0.12, 1.05, pos=(0.23, -0.35, 0)))
    # Power button & LED bar
    b.add_mesh_part(m_accent, make_cylinder(0.065, 0.065, 0.04, rot=(math.pi / 2, 0, 0), pos=(0, -0.15, 0.12)))
    b.add_mesh_part(m_accent, make_box(0.22, 0.035, 0.02, pos=(0, -0.58, 0.122)))
    # E-liquid pod tank
    b.add_mesh_part(m_tank, make_box(0.42, 0.36, 0.20, pos=(0, 0.36, 0)))
    # Glowing heating coil inside tank
    b.add_mesh_part(m_coil, make_cylinder(0.055, 0.055, 0.32, pos=(0, 0.35, 0)))
    b.add_mesh_part(m_coil, make_torus(0.075, 0.018, pos=(0, 0.35, 0)))
    b.add_mesh_part(m_coil, make_torus(0.075, 0.018, pos=(0, 0.42, 0)))
    # Mouthpiece
    b.add_mesh_part(m_mouth, make_cylinder(0.10, 0.15, 0.26, scale=(1.4, 1.0, 0.8), pos=(0, 0.66, 0)))
    # Rising aerosol cloud puffs + fine chemical hazard dots
    puffs = [
        (0.02, 0.92, 0.0, 0.11),
        (-0.08, 1.08, 0.04, 0.14),
        (0.09, 1.18, -0.03, 0.13),
        (-0.02, 1.32, 0.02, 0.16),
        (0.14, 1.38, 0.05, 0.11),
    ]
    for px, py, pz, pr in puffs:
        b.add_mesh_part(m_vapor, make_sphere(pr, pos=(px, py, pz)))
    # Fine particle indicators inside vapor
    for px, py, pz in [(-0.14, 1.02, 0.10), (0.15, 1.14, 0.09), (-0.06, 1.28, 0.12), (0.07, 1.40, -0.06)]:
        b.add_mesh_part(m_warn, make_sphere(0.032, pos=(px, py, pz)))

    return b.export(os.path.join(MODELS_DIR, "vape-device.glb"))


def build_lungs(damaged=False):
    b = GLBBuilder()
    if not damaged:
        m_lung = b.add_material("HealthyLung", [0.95, 0.50, 0.56, 1.0], metallic=0.05, roughness=0.45)
        m_trachea = b.add_material("HealthyTrachea", [0.85, 0.89, 0.94, 1.0], metallic=0.05, roughness=0.4)
        m_air = b.add_material("CleanAir", [0.22, 0.82, 0.72, 1.0], metallic=0.1, roughness=0.3, emissive=[0.04, 0.20, 0.16])
    else:
        m_lung = b.add_material("DamagedLung", [0.46, 0.37, 0.35, 1.0], metallic=0.05, roughness=0.75)
        m_trachea = b.add_material("IrritatedTrachea", [0.70, 0.52, 0.48, 1.0], metallic=0.05, roughness=0.6)
        m_inflame = b.add_material("Inflammation", [0.94, 0.32, 0.16, 1.0], metallic=0.1, roughness=0.35, emissive=[0.35, 0.08, 0.02])
        m_spot = b.add_material("DarkDeposit", [0.22, 0.18, 0.17, 1.0], metallic=0.05, roughness=0.85)

    # Trachea + cartilage rings
    b.add_mesh_part(m_trachea, make_cylinder(0.095, 0.105, 0.78, pos=(0, 0.58, 0)))
    for ry in [0.84, 0.72, 0.60, 0.48]:
        b.add_mesh_part(m_trachea, make_torus(0.105, 0.022, pos=(0, ry, 0)))
    # Bronchi branches
    b.add_mesh_part(m_trachea, make_cylinder(0.065, 0.075, 0.42, rot=(0, 0, -0.62), pos=(-0.18, 0.18, 0)))
    b.add_mesh_part(m_trachea, make_cylinder(0.065, 0.075, 0.42, rot=(0, 0, 0.62), pos=(0.18, 0.18, 0)))

    # Left & Right lung lobes (multi-sphere sculpted silhouette)
    lobe_scale = (0.95, 1.0, 0.92) if damaged else (1.0, 1.0, 1.0)
    for side in (-1, 1):
        # Upper lobe
        b.add_mesh_part(m_lung, make_sphere(0.32, scale=(0.85 * lobe_scale[0], 1.18, 0.72), rot=(0, 0, -0.15 * side), pos=(side * 0.40, 0.16, 0)))
        # Lower lobe
        b.add_mesh_part(m_lung, make_sphere(0.36, scale=(0.98 * lobe_scale[0], 1.25, 0.78), rot=(0, 0, -0.08 * side), pos=(side * 0.47, -0.32, 0)))
        # Base curve
        b.add_mesh_part(m_lung, make_sphere(0.28, scale=(1.1 * lobe_scale[0], 0.62, 0.75), pos=(side * 0.48, -0.64, 0)))

    if not damaged:
        # Clean oxygen indicator rings around bronchi/lungs
        b.add_mesh_part(m_air, make_torus(0.16, 0.022, rot=(math.pi / 2, 0, 0), pos=(-0.44, -0.15, 0.27)))
        b.add_mesh_part(m_air, make_torus(0.16, 0.022, rot=(math.pi / 2, 0, 0), pos=(0.44, -0.15, 0.27)))
        for sx, sy, sz in [(-0.44, -0.15, 0.27), (0.44, -0.15, 0.27), (0, 0.98, 0)]:
            b.add_mesh_part(m_air, make_sphere(0.055, pos=(sx, sy, sz)))
    else:
        # Inflammation hotspots & particulate patches on front and back
        hotspots = [
            (-0.46, 0.08, 0.24, 0.085),
            (-0.54, -0.35, 0.25, 0.095),
            (0.42, -0.12, 0.26, 0.09),
            (0.55, -0.46, 0.22, 0.08),
            (-0.42, -0.22, -0.24, 0.085),
            (0.48, 0.02, -0.23, 0.085),
        ]
        for hx, hy, hz, hr in hotspots:
            b.add_mesh_part(m_inflame, make_sphere(hr, pos=(hx, hy, hz)))
        deposits = [
            (-0.36, -0.52, 0.23, 0.065),
            (0.35, 0.18, 0.21, 0.06),
            (0.60, -0.20, 0.22, 0.06),
            (-0.62, -0.14, 0.19, 0.06),
        ]
        for dx, dy, dz, dr in deposits:
            b.add_mesh_part(m_spot, make_sphere(dr, pos=(dx, dy, dz)))

    fname = "paru-terdampak.glb" if damaged else "paru-sehat.glb"
    return b.export(os.path.join(MODELS_DIR, fname))


def build_heart_brain(damaged=False):
    b = GLBBuilder()
    if not damaged:
        m_heart = b.add_material("HealthyHeart", [0.88, 0.22, 0.28, 1.0], metallic=0.08, roughness=0.38)
        m_brain = b.add_material("HealthyBrain", [0.95, 0.66, 0.72, 1.0], metallic=0.05, roughness=0.45)
        m_link = b.add_material("HealthySignal", [0.16, 0.78, 0.68, 1.0], metallic=0.15, roughness=0.3, emissive=[0.04, 0.18, 0.15])
    else:
        m_heart = b.add_material("StressedHeart", [0.56, 0.12, 0.16, 1.0], metallic=0.08, roughness=0.6)
        m_brain = b.add_material("StressedBrain", [0.68, 0.56, 0.62, 1.0], metallic=0.05, roughness=0.65)
        m_link = b.add_material("StressSignal", [0.96, 0.45, 0.12, 1.0], metallic=0.15, roughness=0.35, emissive=[0.32, 0.10, 0.02])
        m_alert = b.add_material("NicotineAlert", [0.98, 0.22, 0.22, 1.0], metallic=0.1, roughness=0.3, emissive=[0.40, 0.05, 0.05])

    # Sculpted Heart (lower-left)
    hx, hy = -0.34, -0.34
    b.add_mesh_part(m_heart, make_sphere(0.24, scale=(1.0, 1.05, 0.9), pos=(hx - 0.12, hy + 0.14, 0)))
    b.add_mesh_part(m_heart, make_sphere(0.24, scale=(1.0, 1.05, 0.9), pos=(hx + 0.12, hy + 0.14, 0)))
    b.add_mesh_part(m_heart, make_cylinder(0.29, 0.02, 0.44, scale=(1.05, 1.0, 0.82), pos=(hx, hy - 0.10, 0)))
    # Aorta stub
    b.add_mesh_part(m_heart, make_cylinder(0.055, 0.065, 0.22, rot=(0, 0, -0.25), pos=(hx + 0.06, hy + 0.36, 0)))

    # Sculpted Brain (upper-right) — two hemispheres + prefrontal cortex
    bx, by = 0.26, 0.42
    for side in (-1, 1):
        b.add_mesh_part(m_brain, make_sphere(0.25, scale=(0.82, 0.92, 1.15), pos=(bx + side * 0.16, by, 0)))
        b.add_mesh_part(m_brain, make_sphere(0.18, scale=(0.85, 0.85, 0.95), pos=(bx + side * 0.14, by + 0.08, 0.15)))
        b.add_mesh_part(m_brain, make_sphere(0.15, scale=(0.9, 0.72, 0.9), pos=(bx + side * 0.13, by - 0.16, -0.10)))
    # Brainstem
    b.add_mesh_part(m_brain, make_cylinder(0.075, 0.055, 0.24, rot=(0.2, 0, 0), pos=(bx, by - 0.28, -0.06)))

    # Vascular / neural connection pathway between heart and brain
    b.add_mesh_part(m_link, make_torus(0.55, 0.028, arc=math.pi * 0.85, rot=(0.15, 0.2, -0.85), pos=(-0.04, 0.05, 0)))
    b.add_mesh_part(m_link, make_sphere(0.055, pos=(-0.05, 0.08, 0.14)))
    b.add_mesh_part(m_link, make_sphere(0.055, pos=(0.06, 0.24, 0.10)))

    if damaged:
        # Constriction/stress rings around heart & addiction hotspots on prefrontal cortex
        b.add_mesh_part(m_alert, make_torus(0.36, 0.028, rot=(0.35, 0.2, 0.2), pos=(hx, hy + 0.02, 0)))
        for ax, ay, az in [(bx + 0.16, by + 0.14, 0.26), (bx - 0.16, by + 0.14, 0.26), (bx, by + 0.24, 0.12)]:
            b.add_mesh_part(m_alert, make_sphere(0.075, pos=(ax, ay, az)))
    else:
        # Calm balance halo around brain
        b.add_mesh_part(m_link, make_torus(0.42, 0.022, rot=(0.35, 0, -0.2), pos=(bx, by + 0.04, 0)))

    fname = "jantung-otak-terdampak.glb" if damaged else "jantung-otak-sehat.glb"
    return b.export(os.path.join(MODELS_DIR, fname))


def build_reproductive_symbol(damaged=False):
    """Simbol edukatif ramah remaja: keseimbangan sel, DNA & hormon (sehat vs stres oksidatif)."""
    b = GLBBuilder()
    if not damaged:
        m_core = b.add_material("HealthyCell", [0.12, 0.72, 0.65, 1.0], metallic=0.1, roughness=0.35, emissive=[0.02, 0.14, 0.12])
        m_helix1 = b.add_material("HelixTeal", [0.22, 0.84, 0.76, 1.0], metallic=0.2, roughness=0.3)
        m_helix2 = b.add_material("HelixGold", [0.96, 0.78, 0.26, 1.0], metallic=0.25, roughness=0.3)
        m_ring = b.add_material("ProtectRing", [0.35, 0.88, 0.62, 1.0], metallic=0.2, roughness=0.32, emissive=[0.04, 0.16, 0.08])
    else:
        m_core = b.add_material("StressedCell", [0.50, 0.45, 0.48, 1.0], metallic=0.08, roughness=0.7)
        m_helix1 = b.add_material("DamagedHelix", [0.68, 0.42, 0.36, 1.0], metallic=0.15, roughness=0.55)
        m_helix2 = b.add_material("DamagedStrand", [0.56, 0.36, 0.46, 1.0], metallic=0.15, roughness=0.55)
        m_toxin = b.add_material("OxidativeStress", [0.94, 0.24, 0.28, 1.0], metallic=0.1, roughness=0.35, emissive=[0.35, 0.05, 0.06])

    # Central vertical stylized DNA double helix (10 rungs)
    steps = 12
    for i in range(steps):
        t = (i / (steps - 1)) * 1.3 - 0.65
        ang = i * 0.58
        r = 0.26
        x1, z1 = r * math.cos(ang), r * math.sin(ang)
        x2, z2 = -x1, -z1
        b.add_mesh_part(m_helix1, make_sphere(0.068, pos=(x1, t, z1)))
        b.add_mesh_part(m_helix2, make_sphere(0.068, pos=(x2, t, z2)))
        # Connecting rung (skip 2 rungs if damaged to illustrate stress)
        if not damaged or i not in (4, 7):
            b.add_mesh_part(m_core, make_cylinder(0.022, 0.022, r * 1.85, rot=(0, -ang, math.pi / 2), pos=(0, t, 0)))

    if not damaged:
        # Smooth protective equilibrium orbit rings
        b.add_mesh_part(m_ring, make_torus(0.56, 0.028, rot=(0.45, 0.2, 0.3), pos=(0, 0, 0)))
        b.add_mesh_part(m_ring, make_torus(0.56, 0.028, rot=(-0.45, -0.2, -0.3), pos=(0, 0, 0)))
    else:
        # Broken/incomplete orbit arcs + oxidative stress toxin spheres attacking the helix
        b.add_mesh_part(m_toxin, make_torus(0.56, 0.028, arc=math.pi * 1.1, rot=(0.45, 0.2, 0.3), pos=(0, 0, 0)))
        b.add_mesh_part(m_toxin, make_torus(0.56, 0.028, arc=math.pi * 0.9, rot=(-0.45, 0.4, -0.3), pos=(0, 0, 0)))
        for ang, py in [(0.3, 0.35), (1.7, 0.05), (3.1, -0.28), (4.5, 0.18), (5.4, -0.45), (2.4, 0.48)]:
            tx, tz = 0.46 * math.cos(ang), 0.46 * math.sin(ang)
            b.add_mesh_part(m_toxin, make_sphere(0.075, pos=(tx, py, tz)))

    fname = "reproduksi-terdampak.glb" if damaged else "reproduksi-sehat.glb"
    return b.export(os.path.join(MODELS_DIR, fname))


def build_prevention_shield():
    b = GLBBuilder()
    m_shield = b.add_material("ShieldTeal", [0.06, 0.56, 0.50, 1.0], metallic=0.25, roughness=0.32)
    m_rim = b.add_material("ShieldGold", [0.96, 0.78, 0.26, 1.0], metallic=0.65, roughness=0.25)
    m_check = b.add_material("CheckWhite", [0.97, 0.99, 1.0, 1.0], metallic=0.05, roughness=0.25, emissive=[0.18, 0.22, 0.22])
    m_halo = b.add_material("HealthyHalo", [0.22, 0.86, 0.68, 1.0], metallic=0.2, roughness=0.3, emissive=[0.05, 0.20, 0.14])

    # Shield body (upper plate + tapered lower point)
    b.add_mesh_part(m_shield, make_box(0.86, 0.64, 0.16, pos=(0, 0.22, 0)))
    b.add_mesh_part(m_shield, make_cylinder(0.48, 0.03, 0.66, segs=6, scale=(1.02, 1.0, 0.20), rot=(0, math.pi / 6, 0), pos=(0, -0.42, 0)))
    # Top crown bar & metallic border accents
    b.add_mesh_part(m_rim, make_box(0.94, 0.09, 0.20, pos=(0, 0.56, 0)))
    b.add_mesh_part(m_rim, make_box(0.08, 0.66, 0.20, pos=(-0.44, 0.22, 0)))
    b.add_mesh_part(m_rim, make_box(0.08, 0.66, 0.20, pos=(0.44, 0.22, 0)))

    # Bold 3D Checkmark emblem on front and back
    for z_side in (0.11, -0.11):
        b.add_mesh_part(m_check, make_box(0.24, 0.09, 0.06, rot=(0, 0, -0.78), pos=(-0.12, -0.02, z_side)))
        b.add_mesh_part(m_check, make_box(0.46, 0.09, 0.06, rot=(0, 0, 0.78), pos=(0.11, 0.07, z_side)))

    # Outer protective halo ring
    b.add_mesh_part(m_halo, make_torus(0.76, 0.026, rot=(math.pi / 2, 0, 0), pos=(0, 0.02, 0)))

    return b.export(os.path.join(MODELS_DIR, "perisai-pencegahan.glb"))


# ==============================================================================
# 3. GENERATOR GAMBAR TARGET AR KONTRAS TINGGI (PNG & SVG)
# ==============================================================================

def write_png(filepath, width, height, rgb_bytes):
    """Pure Python RGB PNG encoder (zero dependencies)."""
    def _chunk(chunk_type, data):
        chunk = chunk_type + data
        return struct.pack(">I", len(data)) + chunk + struct.pack(">I", zlib.crc32(chunk) & 0xFFFFFFFF)

    raw = bytearray()
    row_bytes = width * 3
    for y in range(height):
        raw.append(0)  # Filter type 0 (None)
        start = y * row_bytes
        raw.extend(rgb_bytes[start:start + row_bytes])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=6)

    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(_chunk(b"IHDR", ihdr))
        f.write(_chunk(b"IDAT", idat))
        f.write(_chunk(b"IEND", b""))
    return os.path.getsize(filepath)


def generate_ar_target_images():
    """
    Membuat gambar target AR asimetris berdetail & kontras tinggi (768x768 PNG + SVG).
    Pola kaya sudut tajam & tekstur multi-skala dirancang khusus agar deteksi fitur
    MindAR stabil saat dicetak di kertas matte.
    """
    W = H = 768
    buf = bytearray([248, 250, 252] * (W * H))  # Off-white background

    def set_px(x, y, c):
        if 0 <= x < W and 0 <= y < H:
            i = (y * W + x) * 3
            buf[i], buf[i + 1], buf[i + 2] = c

    def fill_rect(x0, y0, x1, y1, c):
        x0, y0 = max(0, int(x0)), max(0, int(y0))
        x1, y1 = min(W, int(x1)), min(H, int(y1))
        r, g, b = c
        for y in range(y0, y1):
            row = y * W * 3
            for x in range(x0, x1):
                i = row + x * 3
                buf[i], buf[i + 1], buf[i + 2] = r, g, b

    def fill_circle(cx, cy, rad, c):
        r2 = rad * rad
        x0, x1 = max(0, int(cx - rad)), min(W, int(cx + rad + 1))
        y0, y1 = max(0, int(cy - rad)), min(H, int(cy + rad + 1))
        for y in range(y0, y1):
            dy2 = (y - cy) * (y - cy)
            for x in range(x0, x1):
                if (x - cx) * (x - cx) + dy2 <= r2:
                    set_px(x, y, c)

    def fill_poly_tri(p0, p1, p2, c):
        min_x = max(0, int(min(p0[0], p1[0], p2[0])))
        max_x = min(W - 1, int(max(p0[0], p1[0], p2[0])))
        min_y = max(0, int(min(p0[1], p1[1], p2[1])))
        max_y = min(H - 1, int(max(p0[1], p1[1], p2[1])))

        def edge(a, b, x, y):
            return (x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])

        area = edge(p0, p1, p2[0], p2[1])
        if abs(area) < 1e-6:
            return
        for y in range(min_y, max_y + 1):
            for x in range(min_x, max_x + 1):
                w0 = edge(p1, p2, x, y)
                w1 = edge(p2, p0, x, y)
                w2 = edge(p0, p1, x, y)
                if area > 0:
                    if w0 >= 0 and w1 >= 0 and w2 >= 0:
                        set_px(x, y, c)
                else:
                    if w0 <= 0 and w1 <= 0 and w2 <= 0:
                        set_px(x, y, c)

    # Palette (high contrast for camera tracking)
    NAVY = (15, 23, 42)
    TEAL = (13, 148, 136)
    AMBER = (245, 158, 11)
    CORAL = (225, 29, 72)
    SKY = (2, 132, 199)
    WHITE = (255, 255, 255)
    SLATE = (51, 65, 85)

    # Outer crisp frame
    fill_rect(16, 16, W - 16, H - 16, NAVY)
    fill_rect(34, 34, W - 34, H - 34, WHITE)

    # Rich asymmetric mosaic grid (gives hundreds of sharp corners for MindAR)
    svg_shapes = []
    cell = 44
    margin = 52
    cols = (W - 2 * margin) // cell
    palette = [NAVY, TEAL, SKY, AMBER, CORAL, SLATE]

    for gy in range(cols):
        for gx in range(cols):
            cx0 = margin + gx * cell
            cy0 = margin + gy * cell
            # Leave central emblem ring clear
            dist_center = math.hypot((cx0 + cell / 2) - W / 2, (cy0 + cell / 2) - H / 2)
            if dist_center < 210:
                continue
            # Deterministic pseudo-random asymmetric hash per cell
            h = (gx * 73 + gy * 151 + gx * gy * 31) % 19
            col = palette[h % len(palette)]
            col_hex = "#%02x%02x%02x" % col
            pad = 4
            x0, y0, x1, y1 = cx0 + pad, cy0 + pad, cx0 + cell - pad, cy0 + cell - pad
            if h % 4 == 0:
                fill_rect(x0, y0, x1, y1, col)
                fill_rect(x0 + 9, y0 + 9, x1 - 9, y1 - 9, WHITE)
                svg_shapes.append(f'<rect x="{x0}" y="{y0}" width="{x1-x0}" height="{y1-y0}" fill="{col_hex}"/>')
                svg_shapes.append(f'<rect x="{x0+9}" y="{y0+9}" width="{x1-x0-18}" height="{y1-y0-18}" fill="#ffffff"/>')
            elif h % 4 == 1:
                fill_poly_tri((x0, y0), (x1, y0), (x0, y1), col)
                svg_shapes.append(f'<polygon points="{x0},{y0} {x1},{y0} {x0},{y1}" fill="{col_hex}"/>')
            elif h % 4 == 2:
                fill_poly_tri((x1, y0), (x1, y1), (x0, y1), col)
                fill_circle((x0 + x1) / 2, (y0 + y1) / 2, 7, NAVY)
                svg_shapes.append(f'<polygon points="{x1},{y0} {x1},{y1} {x0},{y1}" fill="{col_hex}"/>')
                svg_shapes.append(f'<circle cx="{(x0+x1)/2}" cy="{(y0+y1)/2}" r="7" fill="#0f172a"/>')
            else:
                fill_rect(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2, col)
                fill_rect((x0 + x1) / 2, (y0 + y1) / 2, x1, y1, NAVY)
                svg_shapes.append(f'<rect x="{x0}" y="{y0}" width="{(x1-x0)/2}" height="{(y1-y0)/2}" fill="{col_hex}"/>')
                svg_shapes.append(f'<rect x="{(x0+x1)/2}" y="{(y0+y1)/2}" width="{(x1-x0)/2}" height="{(y1-y0)/2}" fill="#0f172a"/>')

    # Distinct asymmetric corner fiducials (helps orientation lock)
    corners = [
        (56, 56, TEAL, 0),
        (W - 148, 56, CORAL, 1),
        (56, H - 148, AMBER, 2),
        (W - 148, H - 148, SKY, 3),
    ]
    for cx, cy, col, kind in corners:
        fill_rect(cx, cy, cx + 92, cy + 92, NAVY)
        fill_rect(cx + 12, cy + 12, cx + 80, cy + 80, WHITE)
        fill_rect(cx + 24, cy + 24, cx + 68, cy + 68, col)
        # Asymmetric inner notch
        nx = cx + (28 if kind in (0, 2) else 46)
        ny = cy + (28 if kind in (0, 1) else 46)
        fill_rect(nx, ny, nx + 18, ny + 18, NAVY)
        ch = "#%02x%02x%02x" % col
        svg_shapes.append(
            f'<rect x="{cx}" y="{cy}" width="92" height="92" fill="#0f172a"/>'
            f'<rect x="{cx+12}" y="{cy+12}" width="68" height="68" fill="#ffffff"/>'
            f'<rect x="{cx+24}" y="{cy+24}" width="44" height="44" fill="{ch}"/>'
            f'<rect x="{nx}" y="{ny}" width="18" height="18" fill="#0f172a"/>'
        )

    # Central high-contrast emblem: Health Shield + Stylized Lungs + Prohibited Vape Slash
    mid = W // 2
    fill_circle(mid, mid, 198, NAVY)
    fill_circle(mid, mid, 180, WHITE)
    # Starburst ticks around ring for extra radial feature points
    for k in range(24):
        ang = 2 * math.pi * k / 24
        r_in = 152 if k % 2 == 0 else 162
        r_out = 178
        p0 = (mid + r_in * math.cos(ang - 0.05), mid + r_in * math.sin(ang - 0.05))
        p1 = (mid + r_in * math.cos(ang + 0.05), mid + r_in * math.sin(ang + 0.05))
        p2 = (mid + r_out * math.cos(ang), mid + r_out * math.sin(ang))
        tc = TEAL if k % 3 == 0 else (AMBER if k % 3 == 1 else NAVY)
        fill_poly_tri(p0, p1, p2, tc)
        th = "#%02x%02x%02x" % tc
        svg_shapes.append(f'<polygon points="{p0[0]:.1f},{p0[1]:.1f} {p1[0]:.1f},{p1[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}" fill="{th}"/>')

    # Stylized shield inside center
    fill_rect(mid - 96, mid - 96, mid + 96, mid + 24, TEAL)
    fill_poly_tri((mid - 96, mid + 24), (mid + 96, mid + 24), (mid, mid + 132), TEAL)
    fill_rect(mid - 78, mid - 78, mid + 78, mid + 14, WHITE)
    fill_poly_tri((mid - 78, mid + 14), (mid + 78, mid + 14), (mid, mid + 108), WHITE)

    # Stylized vape bar crossed out inside shield (asymmetric & bold)
    fill_rect(mid - 20, mid - 58, mid + 20, mid + 54, NAVY)
    fill_rect(mid - 14, mid - 38, mid + 14, mid - 12, AMBER)
    fill_circle(mid + 26, mid - 62, 12, SKY)
    fill_circle(mid + 44, mid - 76, 15, SKY)
    # Bold red diagonal slash
    for t in range(-88, 89):
        cx = mid + t
        cy = mid + int(t * 0.85)
        fill_circle(cx, cy, 11, CORAL)

    # Save PNG
    png_path = os.path.join(TARGETS_DIR, "target-ar.png")
    png_size = write_png(png_path, W, H, buf)

    # Save crisp SVG version for printing at arbitrary DPI
    svg_content = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">
  <rect width="{W}" height="{H}" fill="#f8fafc"/>
  <rect x="16" y="16" width="{W-32}" height="{H-32}" fill="#0f172a"/>
  <rect x="34" y="34" width="{W-68}" height="{H-68}" fill="#ffffff"/>
  <g id="tracking-mosaic">
    {"".join(svg_shapes)}
  </g>
  <g id="center-emblem">
    <circle cx="{mid}" cy="{mid}" r="198" fill="#0f172a"/>
    <circle cx="{mid}" cy="{mid}" r="180" fill="#ffffff"/>
    <path d="M {mid-96} {mid-96} H {mid+96} V {mid+24} L {mid} {mid+132} L {mid-96} {mid+24} Z" fill="#0d9488"/>
    <path d="M {mid-78} {mid-78} H {mid+78} V {mid+14} L {mid} {mid+108} L {mid-78} {mid+14} Z" fill="#ffffff"/>
    <rect x="{mid-20}" y="{mid-58}" width="40" height="112" rx="6" fill="#0f172a"/>
    <rect x="{mid-14}" y="{mid-38}" width="28" height="26" rx="3" fill="#f59e0b"/>
    <circle cx="{mid+26}" cy="{mid-62}" r="12" fill="#0284c7"/>
    <circle cx="{mid+44}" cy="{mid-76}" r="15" fill="#0284c7"/>
    <line x1="{mid-84}" y1="{mid-72}" x2="{mid+84}" y2="{mid+72}" stroke="#e11d48" stroke-width="22" stroke-linecap="round"/>
  </g>
</svg>
'''
    svg_path = os.path.join(TARGETS_DIR, "target-ar.svg")
    os.makedirs(TARGETS_DIR, exist_ok=True)
    with open(svg_path, "w", encoding="utf-8") as f:
        f.write(svg_content)

    return png_size, os.path.getsize(svg_path)


def main():
    print("Generating 3D .glb models...")
    results = [
        ("vape-device.glb", build_vape_device()),
        ("paru-sehat.glb", build_lungs(damaged=False)),
        ("paru-terdampak.glb", build_lungs(damaged=True)),
        ("jantung-otak-sehat.glb", build_heart_brain(damaged=False)),
        ("jantung-otak-terdampak.glb", build_heart_brain(damaged=True)),
        ("reproduksi-sehat.glb", build_reproductive_symbol(damaged=False)),
        ("reproduksi-terdampak.glb", build_reproductive_symbol(damaged=True)),
        ("perisai-pencegahan.glb", build_prevention_shield()),
    ]
    for name, size in results:
        print(f"  [OK] assets/models/{name} ({size / 1024:.1f} KB)")

    print("Generating high-contrast AR target images...")
    png_sz, svg_sz = generate_ar_target_images()
    print(f"  [OK] assets/targets/target-ar.png ({png_sz / 1024:.1f} KB)")
    print(f"  [OK] assets/targets/target-ar.svg ({svg_sz / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
