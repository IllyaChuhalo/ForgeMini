import json
import math
import os
import struct
import numpy as np

OUT_DIR = "/home/chipi/study/webdev/forgemini/apps/web/public/models"
os.makedirs(OUT_DIR, exist_ok=True)

ADV_CHAR = "/tmp/kaykit-src/adventures/addons/kaykit_character_pack_adventures/Characters/gltf"
SKEL_CHAR = "/tmp/kaykit-src/skeletons/addons/kaykit_character_pack_skeletons/Characters/gltf"
SKEL_ASSETS = "/tmp/kaykit-src/skeletons/addons/kaykit_character_pack_skeletons/Assets/gltf"
DUNGEON_ASSETS = "/tmp/kaykit-src/dungeon/addons/kaykit_dungeon_remastered/Assets/gltf"

COMP_DTYPE = {
    5120: np.int8,
    5121: np.uint8,
    5122: np.int16,
    5123: np.uint16,
    5125: np.uint32,
    5126: np.float32,
}
TYPE_COUNTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def load_gltf_asset(path: str):
    if path.endswith(".glb"):
        with open(path, "rb") as f:
            magic, ver, length = struct.unpack("<III", f.read(12))
            assert magic == 0x46546C67, f"Not GLB: {path}"
            gltf = None
            bin_blob = b""
            while f.tell() < length:
                clen, ctype = struct.unpack("<II", f.read(8))
                chunk = f.read(clen)
                if ctype == 0x4E4F534A:
                    gltf = json.loads(chunk.decode("utf-8"))
                elif ctype == 0x004E4942:
                    bin_blob = chunk
            return gltf, [bin_blob], os.path.dirname(path)
    else:
        with open(path, "r", encoding="utf-8") as f:
            gltf = json.load(f)
        base = os.path.dirname(path)
        buffers = []
        for buf in gltf.get("buffers", []):
            uri = buf["uri"]
            with open(os.path.join(base, uri), "rb") as bf:
                buffers.append(bf.read())
        return gltf, buffers, base


def read_accessor(gltf, buffers, acc_idx: int) -> np.ndarray:
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    buf = buffers[bv.get("buffer", 0)]
    offset = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    dtype = np.dtype(COMP_DTYPE[acc["componentType"]])
    n_comp = TYPE_COUNTS[acc["type"]]
    count = acc["count"]
    stride = bv.get("byteStride")
    item_size = dtype.itemsize * n_comp

    if stride and stride != item_size:
        arr = np.empty((count, n_comp), dtype=dtype)
        for i in range(count):
            start = offset + i * stride
            arr[i] = np.frombuffer(buf, dtype=dtype, count=n_comp, offset=start)
    else:
        raw = np.frombuffer(buf, dtype=dtype, count=count * n_comp, offset=offset)
        arr = raw.reshape((count, n_comp)) if n_comp > 1 else raw.copy()

    if acc.get("normalized", False):
        if acc["componentType"] == 5121:
            arr = arr.astype(np.float32) / 255.0
        elif acc["componentType"] == 5123:
            arr = arr.astype(np.float32) / 65535.0
    return arr


def mat_from_trs(t, q, s) -> np.ndarray:
    x, y, z, w = q
    norm = math.sqrt(x * x + y * y + z * z + w * w) or 1.0
    x, y, z, w = x / norm, y / norm, z / norm, w / norm
    xx, yy, zz = x * x, y * y, z * z
    xy, xz, yz = x * y, x * z, y * z
    wx, wy, wz = w * x, w * y, w * z
    m = np.array([
        [1 - 2 * (yy + zz), 2 * (xy - wz), 2 * (xz + wy), t[0]],
        [2 * (xy + wz), 1 - 2 * (xx + zz), 2 * (yz - wx), t[1]],
        [2 * (xz - wy), 2 * (yz + wx), 1 - 2 * (xx + yy), t[2]],
        [0.0, 0.0, 0.0, 1.0],
    ], dtype=np.float64)
    S = np.diag([s[0], s[1], s[2], 1.0])
    return m @ S


def sample_anim_trs(gltf, buffers, anim_name: str, anim_time: float):
    overrides = {}
    if not anim_name:
        return overrides
    target_anim = None
    for a in gltf.get("animations", []):
        if a.get("name") == anim_name:
            target_anim = a
            break
    if target_anim is None:
        # Try partial match
        for a in gltf.get("animations", []):
            if anim_name.lower() in a.get("name", "").lower():
                target_anim = a
                break
    if target_anim is None:
        return overrides

    samplers = target_anim["samplers"]
    for ch in target_anim["channels"]:
        tgt = ch["target"]
        if "node" not in tgt:
            continue
        node_idx = tgt["node"]
        path = tgt["path"]
        if path not in ("translation", "rotation", "scale"):
            continue
        smp = samplers[ch["sampler"]]
        times = read_accessor(gltf, buffers, smp["input"]).astype(np.float64)
        vals = read_accessor(gltf, buffers, smp["output"]).astype(np.float64)
        if len(times) == 0:
            continue
        t_clamped = max(times[0], min(times[-1], anim_time))
        idx = int(np.searchsorted(times, t_clamped, side="right")) - 1
        idx = max(0, min(len(times) - 1, idx))
        if idx == len(times) - 1 or times[idx + 1] == times[idx]:
            val = vals[idx]
        else:
            alpha = (t_clamped - times[idx]) / (times[idx + 1] - times[idx])
            v0, v1 = vals[idx], vals[idx + 1]
            if path == "rotation":
                if np.dot(v0, v1) < 0:
                    v1 = -v1
                val = v0 * (1 - alpha) + v1 * alpha
                val = val / (np.linalg.norm(val) or 1.0)
            else:
                val = v0 * (1 - alpha) + v1 * alpha
        overrides.setdefault(node_idx, {})[path] = val
    return overrides


def compute_world_matrices(gltf, overrides):
    nodes = gltf.get("nodes", [])
    n = len(nodes)
    parents = [-1] * n
    for i, node in enumerate(nodes):
        for ch in node.get("children", []):
            parents[ch] = i

    local_mats = []
    for i, node in enumerate(nodes):
        if "matrix" in node and i not in overrides:
            m = np.array(node["matrix"], dtype=np.float64).reshape((4, 4)).T
        else:
            t = overrides.get(i, {}).get("translation", node.get("translation", [0.0, 0.0, 0.0]))
            q = overrides.get(i, {}).get("rotation", node.get("rotation", [0.0, 0.0, 0.0, 1.0]))
            s = overrides.get(i, {}).get("scale", node.get("scale", [1.0, 1.0, 1.0]))
            m = mat_from_trs(t, q, s)
        local_mats.append(m)

    world = [None] * n

    def get_world(idx):
        if world[idx] is not None:
            return world[idx]
        if parents[idx] == -1:
            world[idx] = local_mats[idx]
        else:
            world[idx] = get_world(parents[idx]) @ local_mats[idx]
        return world[idx]

    for i in range(n):
        get_world(i)
    return world


def extract_triangles_from_asset(
    path: str,
    include_nodes: set[str] | None = None,
    exclude_nodes: set[str] | None = None,
    anim_name: str | None = None,
    anim_time: float = 0.0,
) -> tuple[np.ndarray, dict]:
    gltf, buffers, _ = load_gltf_asset(path)
    overrides = sample_anim_trs(gltf, buffers, anim_name, anim_time)
    world = compute_world_matrices(gltf, overrides)
    nodes = gltf.get("nodes", [])
    skins = gltf.get("skins", [])
    meshes = gltf.get("meshes", [])

    name_to_world = {n.get("name", f"node_{i}"): world[i] for i, n in enumerate(nodes)}
    tri_chunks = []

    for ni, node in enumerate(nodes):
        if "mesh" not in node:
            continue
        nname = node.get("name", "")
        if include_nodes is not None and nname not in include_nodes:
            continue
        if exclude_nodes is not None and nname in exclude_nodes:
            continue

        mesh = meshes[node["mesh"]]
        skin = skins[node["skin"]] if "skin" in node else None
        joint_mats = None
        if skin is not None:
            ibm = read_accessor(gltf, buffers, skin["inverseBindMatrices"]).astype(np.float64)
            # GLTF MAT4 is column-major
            ibm = ibm.reshape((-1, 4, 4)).transpose((0, 2, 1))
            inv_mesh_world = np.linalg.inv(world[ni])
            joint_mats = []
            for ji, jnode in enumerate(skin["joints"]):
                jm = inv_mesh_world @ world[jnode] @ ibm[ji]
                joint_mats.append(jm)
            joint_mats = np.array(joint_mats, dtype=np.float64)

        for prim in mesh.get("primitives", []):
            attrs = prim.get("attributes", {})
            if "POSITION" not in attrs:
                continue
            pos = read_accessor(gltf, buffers, attrs["POSITION"]).astype(np.float64)
            vcount = len(pos)
            ones = np.ones((vcount, 1), dtype=np.float64)
            pos4 = np.hstack([pos, ones])

            if skin is not None and "JOINTS_0" in attrs and "WEIGHTS_0" in attrs:
                joints = read_accessor(gltf, buffers, attrs["JOINTS_0"]).astype(np.int32)
                weights = read_accessor(gltf, buffers, attrs["WEIGHTS_0"]).astype(np.float64)
                wsum = weights.sum(axis=1, keepdims=True)
                wsum[wsum == 0] = 1.0
                weights = weights / wsum

                skinned = np.zeros((vcount, 4), dtype=np.float64)
                for k in range(4):
                    w_k = weights[:, k:k + 1]
                    j_k = joints[:, k]
                    mats_k = joint_mats[j_k]
                    transformed = np.einsum("vij,vj->vi", mats_k, pos4)
                    skinned += w_k * transformed
                local_pos4 = skinned
            else:
                local_pos4 = pos4

            final_pos = (world[ni] @ local_pos4.T).T[:, :3]

            if "indices" in prim:
                idx = read_accessor(gltf, buffers, prim["indices"]).astype(np.int32).reshape(-1)
            else:
                idx = np.arange(vcount, dtype=np.int32)
            idx = idx[: (len(idx) // 3) * 3].reshape((-1, 3))
            tri_chunks.append(final_pos[idx])

    if not tri_chunks:
        return np.zeros((0, 3, 3), dtype=np.float32), name_to_world
    return np.concatenate(tri_chunks, axis=0).astype(np.float64), name_to_world


def create_beveled_base_tris(diameter_mm: float = 28.0, height_mm: float = 3.2, segments: int = 40) -> np.ndarray:
    """Create a clean tabletop miniature round plinth base centered on XY, Z in [0, height_mm]."""
    r_bot = diameter_mm / 2.0
    r_top = r_bot * 0.88
    z_mid = height_mm * 0.65
    angles = np.linspace(0, 2 * math.pi, segments, endpoint=False)
    tris = []

    def pt(r, a, z):
        return np.array([r * math.cos(a), r * math.sin(a), z], dtype=np.float64)

    c_bot = np.array([0.0, 0.0, 0.0], dtype=np.float64)
    c_top = np.array([0.0, 0.0, height_mm], dtype=np.float64)

    for i in range(segments):
        a0 = angles[i]
        a1 = angles[(i + 1) % segments]
        b0, b1 = pt(r_bot, a0, 0.0), pt(r_bot, a1, 0.0)
        m0, m1 = pt(r_bot * 0.98, a0, z_mid), pt(r_bot * 0.98, a1, z_mid)
        t0, t1 = pt(r_top, a0, height_mm), pt(r_top, a1, height_mm)

        # Bottom cap (downward normal)
        tris.append([c_bot, b1, b0])
        # Lower vertical rim
        tris.append([b0, b1, m1])
        tris.append([b0, m1, m0])
        # Upper beveled chamfer
        tris.append([m0, m1, t1])
        tris.append([m0, t1, t0])
        # Top cap (upward normal)
        tris.append([c_top, t0, t1])

    return np.array(tris, dtype=np.float64)


def to_z_up_and_save_stl(tris_y_up: np.ndarray, out_path: str, target_height_mm: float, base_diam_mm: float):
    """Convert Y-up GLTF triangles to Z-up tabletop mm, attach round plinth base, save binary STL."""
    # Y-up -> Z-up: (x, y, z) -> (x, -z, y) so front faces -Y (standard front in STL/Three rotation)
    x = tris_y_up[:, :, 0]
    y = tris_y_up[:, :, 1]
    z = tris_y_up[:, :, 2]
    # Rotate so character faces +Y or -Y nicely (KayKit characters face +Z in GLTF)
    # Mapping (x, y, z) -> (x, z, y) keeps +Z front -> +Y front, and Y height -> Z height!
    # Wait: determinant check! (x, z, y) flips handedness unless X is negated: (-x, z, y) preserves handedness!
    tris_z = np.stack([-x, z, y], axis=2)

    mins = tris_z.reshape(-1, 3).min(axis=0)
    maxs = tris_z.reshape(-1, 3).max(axis=0)
    cur_h = max(1e-5, maxs[2] - mins[2])
    base_h = 3.2
    fig_h = target_height_mm - base_h
    scale = fig_h / cur_h

    cx = (mins[0] + maxs[0]) * 0.5
    cy = (mins[1] + maxs[1]) * 0.5
    tris_z[:, :, 0] = (tris_z[:, :, 0] - cx) * scale
    tris_z[:, :, 1] = (tris_z[:, :, 1] - cy) * scale
    tris_z[:, :, 2] = (tris_z[:, :, 2] - mins[2]) * scale + (base_h - 0.3)

    # Check if base diameter needs widening to fit wide axes/capes/wyrm wings slightly
    base_tris = create_beveled_base_tris(diameter_mm=base_diam_mm, height_mm=base_h, segments=48)
    all_tris = np.concatenate([tris_z, base_tris], axis=0).astype(np.float32)

    # Write Binary STL
    header = b"ForgeMini CC0 Tabletop Miniature STL (KayKit Source)".ljust(80, b" ")[:80]
    v0 = all_tris[:, 0, :]
    v1 = all_tris[:, 1, :]
    v2 = all_tris[:, 2, :]
    normals = np.cross(v1 - v0, v2 - v0)
    nlen = np.linalg.norm(normals, axis=1, keepdims=True)
    nlen[nlen == 0] = 1.0
    normals = (normals / nlen).astype(np.float32)

    dtype_stl = np.dtype([
        ("normal", "<f4", 3),
        ("v0", "<f4", 3),
        ("v1", "<f4", 3),
        ("v2", "<f4", 3),
        ("attr", "<u2"),
    ])
    records = np.empty(len(all_tris), dtype=dtype_stl)
    records["normal"] = normals
    records["v0"] = v0
    records["v1"] = v1
    records["v2"] = v2
    records["attr"] = 0

    with open(out_path, "wb") as f:
        f.write(header)
        f.write(struct.pack("<I", len(all_tris)))
        f.write(records.tobytes())
    return len(all_tris), os.path.getsize(out_path)


def merge_weapon_to_hand(char_path, slot_name, weapon_path, anim_name=None, anim_time=0.0,
                         include_nodes=None, exclude_nodes=None, extra_weapon=None):
    tris, world_map = extract_triangles_from_asset(
        char_path, include_nodes=include_nodes, exclude_nodes=exclude_nodes,
        anim_name=anim_name, anim_time=anim_time
    )
    chunks = [tris]
    slots = [(slot_name, weapon_path)]
    if extra_weapon:
        slots.append(extra_weapon)
    for sname, wpath in slots:
        if sname in world_map:
            wtris, _ = extract_triangles_from_asset(wpath)
            if len(wtris) > 0:
                M = world_map[sname]
                flat = wtris.reshape(-1, 3)
                ones = np.ones((len(flat), 1))
                w_trans = (M @ np.hstack([flat, ones]).T).T[:, :3].reshape(wtris.shape)
                chunks.append(w_trans)
    return np.concatenate(chunks, axis=0)


# Define the 14-model cohesive D&D miniature kit
KIT_SPECS = [
    # 1. Oathsworn Paladin (Knight + 1H Sword + Badge Shield + Helmet + Cape)
    ("01_oathsworn_paladin.stl", f"{ADV_CHAR}/Knight.glb", 32.0, 26.0, "Idle_A", 0.0,
     {"Knight_Body", "Knight_Head", "Knight_ArmLeft", "Knight_ArmRight", "Knight_LegLeft", "Knight_LegRight",
      "Knight_Helmet", "Knight_Cape", "1H_Sword", "Badge_Shield"}, None, None),

    # 2. Crimson Templar (Knight + 2H Greatsword + Spike Shield on back/offhand or clean 2H stance)
    ("02_crimson_templar.stl", f"{ADV_CHAR}/Knight.glb", 33.0, 26.0, "2H_Melee_Idle", 0.1,
     {"Knight_Body", "Knight_Head", "Knight_ArmLeft", "Knight_ArmRight", "Knight_LegLeft", "Knight_LegRight",
      "Knight_Helmet", "Knight_Cape", "2H_Sword"}, None, None),

    # 3. Ironclad Warden (Knight + Rectangle Tower Shield + 1H Sword + Block pose)
    ("03_ironclad_warden.stl", f"{ADV_CHAR}/Knight.glb", 32.0, 26.0, "Blocking", 0.2,
     {"Knight_Body", "Knight_Head", "Knight_ArmLeft", "Knight_ArmRight", "Knight_LegLeft", "Knight_LegRight",
      "Knight_Helmet", "1H_Sword", "Rectangle_Shield"}, None, None),

    # 4. Berserker Chieftain (Barbarian + 2H Greataxe + Hat + Cape)
    ("04_berserker_chieftain.stl", f"{ADV_CHAR}/Barbarian.glb", 34.0, 28.0, "2H_Melee_Idle", 0.15,
     {"Barbarian_Body", "Barbarian_Head", "Barbarian_ArmLeft", "Barbarian_ArmRight", "Barbarian_LegLeft", "Barbarian_LegRight",
      "Barbarian_Hat", "Barbarian_Cape", "2H_Axe"}, None, None),

    # 5. Shieldmaiden Raider (Barbarian + 1H Axe + Round Barbarian Shield)
    ("05_shieldmaiden_raider.stl", f"{ADV_CHAR}/Barbarian.glb", 32.0, 26.0, "1H_Melee_Attack_Slice_Diagonal", 0.18,
     {"Barbarian_Body", "Barbarian_Head", "Barbarian_ArmLeft", "Barbarian_ArmRight", "Barbarian_LegLeft", "Barbarian_LegRight",
      "1H_Axe", "Barbarian_Round_Shield", "Barbarian_Cape"}, None, None),

    # 6. Archmage of Embers (Mage + 2H Staff + Open Spellbook + Hat + Cape)
    ("06_archmage_embers.stl", f"{ADV_CHAR}/Mage.glb", 33.0, 26.0, "Spellcast_Long", 0.15,
     {"Mage_Body", "Mage_Head", "Mage_ArmLeft", "Mage_ArmRight", "Mage_LegLeft", "Mage_LegRight",
      "Mage_Hat", "Mage_Cape", "2H_Staff", "Spellbook_open"}, None, None),

    # 7. Astral Spellweaver (Mage + Arcane Wand + Spellbook + Hat)
    ("07_astral_spellweaver.stl", f"{ADV_CHAR}/Mage.glb", 32.0, 26.0, "Spellcast_Shoot", 0.12,
     {"Mage_Body", "Mage_Head", "Mage_ArmLeft", "Mage_ArmRight", "Mage_LegLeft", "Mage_LegRight",
      "Mage_Hat", "1H_Wand", "Spellbook"}, None, None),

    # 8. Shadowblade Assassin (Rogue Hooded + Dual Daggers + Cape)
    ("08_shadowblade_rogue.stl", f"{ADV_CHAR}/Rogue_Hooded.glb", 31.0, 25.0, "Dualwield_Melee_Attack_Slice", 0.1,
     {"Rogue_Body", "Rogue_Head_Hooded", "Rogue_ArmLeft", "Rogue_ArmRight", "Rogue_LegLeft", "Rogue_LegRight",
      "Rogue_Cape", "Knife", "Knife_Offhand"}, None, None),

    # 9. Twilight Crossbowman (Rogue + 2H Crossbow Aiming)
    ("09_twilight_ranger.stl", f"{ADV_CHAR}/Rogue.glb", 31.5, 25.0, "2H_Ranged_Aiming", 0.1,
     {"Rogue_Body", "Rogue_Head", "Rogue_ArmLeft", "Rogue_ArmRight", "Rogue_LegLeft", "Rogue_LegRight",
      "Rogue_Cape", "2H_Crossbow"}, None, None),

    # 10. Risen Death Knight (Skeleton Warrior + Bone Blade + Large Shield)
    ("10_risen_death_knight.stl", f"{SKEL_CHAR}/Skeleton_Warrior.glb", 32.0, 26.0, "Idle_A", 0.0,
     None, None, ("handslot.r", f"{SKEL_ASSETS}/Skeleton_Blade.gltf", ("handslot.l", f"{SKEL_ASSETS}/Skeleton_Shield_Large_A.gltf"))),

    # 11. Bone Lich Necromancer (Skeleton Mage + Skull Staff)
    ("11_bone_lich.stl", f"{SKEL_CHAR}/Skeleton_Mage.glb", 33.0, 26.0, "Spellcast_Shoot", 0.1,
     None, None, ("handslot.r", f"{SKEL_ASSETS}/Skeleton_Staff.gltf", None)),

    # 12. Crypt Stalker (Skeleton Rogue + Bone Crossbow)
    ("12_crypt_stalker.stl", f"{SKEL_CHAR}/Skeleton_Rogue.glb", 31.0, 25.0, "2H_Ranged_Aiming", 0.1,
     None, None, ("handslot.r", f"{SKEL_ASSETS}/Skeleton_Crossbow.gltf", None)),

    # 13. Tomb Ravager (Skeleton Minion + Cleaver Axe)
    ("13_tomb_ravager.stl", f"{SKEL_CHAR}/Skeleton_Minion.glb", 30.0, 25.0, "1H_Melee_Attack_Chop", 0.12,
     None, None, ("handslot.r", f"{SKEL_ASSETS}/Skeleton_Axe.gltf", None)),

    # 14. Dragonvault Mimic Chest (Gold Treasure Chest centerpiece on Heroic 42mm base)
    ("14_dragonvault_chest.stl", f"{DUNGEON_ASSETS}/chest_gold.glb", 26.0, 34.0, None, 0.0,
     None, None, None),
]

for item in KIT_SPECS:
    fname, cpath, h_mm, b_diam, anim, atime, inc, exc, weapon = item
    if weapon is not None:
        slot_r, w_r, extra_l = weapon
        tris = merge_weapon_to_hand(
            cpath, slot_r, w_r, anim_name=anim, anim_time=atime,
            include_nodes=inc, exclude_nodes=exc, extra_weapon=extra_l
        )
    else:
        tris, _ = extract_triangles_from_asset(
            cpath, include_nodes=inc, exclude_nodes=exc, anim_name=anim, anim_time=atime
        )
    out_p = os.path.join(OUT_DIR, fname)
    ntri, fbytes = to_z_up_and_save_stl(tris, out_p, target_height_mm=h_mm, base_diam_mm=b_diam)
    expected = 84 + 50 * ntri
    assert fbytes == expected and ntri > 100, f"Invalid STL {fname}: {fbytes} vs {expected}"
    print(f"OK {fname:28s} | tris={ntri:6d} | size={fbytes/1024:6.1f} KB")
