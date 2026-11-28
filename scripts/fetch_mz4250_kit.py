#!/usr/bin/env python3
"""Downloads and normalizes 14 cohesive, single-piece D&D hero & monster STL sculpts by MZ4250 via Printables API."""

from pathlib import Path
import json
import struct
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT / "apps" / "web" / "public" / "models"

def rotate_binary_stl_x_plus_90(data: bytes) -> bytes:
    """Rotate every normal and vertex +90 deg about STL X: (x, y, z) -> (x, -z, y)."""
    import struct

    tri_count = struct.unpack_from("<I", data, 80)[0]
    out = bytearray(data[:84])
    unpack_tri = struct.Struct("<12fH").unpack_from
    pack_tri = struct.Struct("<12fH").pack
    for i in range(tri_count):
        nx, ny, nz, x1, y1, z1, x2, y2, z2, x3, y3, z3, attr = unpack_tri(data, 84 + i * 50)
        out.extend(
            pack_tri(
                nx, -nz, ny,
                x1, -z1, y1,
                x2, -z2, y2,
                x3, -z3, y3,
                attr,
            )
        )
    return bytes(out)


MZ4250_KIT = [
    ("01_mz_paladin.stl", "60184", "259015", "Horned Helm Tower Shield and Spear Paladin"),
    ("02_mz_champion.stl", "14586", "52773", "Helmed Great Weapon Fighter"),
    ("03_mz_cleric.stl", "14581", "52637", "War Cleric in Chainmail with Hammer"),
    ("04_mz_berserker.stl", "59712", "255768", "Half-Orc Barbarian Raging"),
    ("05_mz_rogue.stl", "14600", "53323", "Human Shadowblade Rogue"),
    ("06_mz_ranger.stl", "60186", "259099", "Human Male Ranger"),
    ("07_mz_archmage.stl", "60194", "259575", "Tiefling Wizard in Archmage Robes"),
    ("08_mz_wizard.stl", "60194", "259651", "Human Wizard Holding Spellbook"),
    ("09_mz_warlock.stl", "60193", "259476", "Human Blind Glaive Warlock"),
    ("10_mz_chimera.stl", "935575", "3935938", "Chimera Updated Boss"),
    ("11_mz_death_tyrant.stl", "935575", "3935733", "Death Tyrant Beholder Boss"),
    ("12_mz_chain_devil.stl", "935575", "3935974", "Chain Devil Fiend"),
    ("13_mz_skeleton_minotaur.stl", "935575", "3935333", "Skeleton Minotaur"),
    ("14_mz_goblin_chief.stl", "935575", "3940072", "Goblin Chief"),
    ("15_mz_rakshasa.stl", "935575", "3935936", "Rakshasa Tiger Fiend"),
]


def get_download_url(print_id: str, stl_id: str) -> str:
    query = (
        f'mutation {{ getDownloadLink(id: "{stl_id}", printId: "{print_id}", '
        f'fileType: stl, source: model_detail) {{ ok output {{ link }} }} }}'
    )
    req = urllib.request.Request(
        "https://api.printables.com/graphql/",
        data=json.dumps({"query": query}).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "ForgeMini-AssetKit/1.0"},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    out = payload.get("data", {}).get("getDownloadLink", {})
    if not out.get("ok") or not out.get("output", {}).get("link"):
        raise RuntimeError(f"Printables API refused {print_id}/{stl_id}: {payload}")
    return out["output"]["link"]


def ascii_to_binary_stl(raw_bytes: bytes, title: str) -> bytes:
    text = raw_bytes.decode("latin1", errors="ignore")
    tris: list[tuple[tuple[float, float, float], list[tuple[float, float, float]]]] = []
    cur_norm = (0.0, 0.0, 0.0)
    cur_verts: list[tuple[float, float, float]] = []
    for line in text.splitlines():
        s = line.strip()
        if s.startswith("facet normal "):
            parts = s.split()
            if len(parts) >= 5:
                cur_norm = (float(parts[2]), float(parts[3]), float(parts[4]))
            cur_verts = []
        elif s.startswith("vertex "):
            parts = s.split()
            if len(parts) >= 4:
                cur_verts.append((float(parts[1]), float(parts[2]), float(parts[3])))
        elif s.startswith("endfacet") and len(cur_verts) == 3:
            tris.append((cur_norm, cur_verts))
            cur_verts = []
    if not tris:
        raise ValueError(f"ASCII STL had 0 triangles for {title}")
    header = f"ForgeMini MZ4250 - {title}".encode("ascii", errors="ignore")[:80].ljust(80, b" ")
    out = bytearray(header + struct.pack("<I", len(tris)))
    for norm, verts in tris:
        out.extend(struct.pack("<3f", *norm))
        for v in verts:
            out.extend(struct.pack("<3f", *v))
        out.extend(b"\x00\x00")
    return bytes(out)


def inspect_binary_stl(data: bytes) -> tuple[int, tuple[float, float, float]]:
    if len(data) < 84:
        raise ValueError("STL shorter than 84 bytes")
    tri_count = struct.unpack("<I", data[80:84])[0]
    expected = 84 + tri_count * 50
    if len(data) < expected or tri_count == 0:
        raise ValueError(f"Invalid binary STL: tris={tri_count}, len={len(data)}, expected={expected}")
    min_x = min_y = min_z = float("inf")
    max_x = max_y = max_z = float("-inf")
    mv = memoryview(data)[84 : 84 + tri_count * 50]
    for (
        _nx, _ny, _nz,
        x1, y1, z1,
        x2, y2, z2,
        x3, y3, z3,
        _attr,
    ) in struct.iter_unpack("<12fH", mv):
        min_x = min(min_x, x1, x2, x3)
        max_x = max(max_x, x1, x2, x3)
        min_y = min(min_y, y1, y2, y3)
        max_y = max(max_y, y1, y2, y3)
        min_z = min(min_z, z1, z2, z3)
        max_z = max(max_z, z1, z2, z3)
    return tri_count, (round(max_x - min_x, 1), round(max_y - min_y, 1), round(max_z - min_z, 1))


def main() -> None:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    for old_file in MODELS_DIR.glob("*.stl"):
        old_file.unlink()

    for filename, print_id, stl_id, title in MZ4250_KIT:
        dl_url = get_download_url(print_id, stl_id)
        req = urllib.request.Request(dl_url, headers={"User-Agent": "ForgeMini-AssetKit/1.0"})
        with urllib.request.urlopen(req, timeout=60) as resp:
            raw = resp.read()

        is_binary = False
        if len(raw) >= 84:
            tri_count = struct.unpack("<I", raw[80:84])[0]
            if tri_count > 0 and len(raw) == 84 + tri_count * 50:
                is_binary = True
        if not is_binary and raw.lstrip()[:5].lower() == b"solid":
            raw = ascii_to_binary_stl(raw, title)
        elif not is_binary and len(raw) >= 84:
            tri_count = struct.unpack("<I", raw[80:84])[0]
            if tri_count > 0 and len(raw) >= 84 + tri_count * 50:
                raw = raw[: 84 + tri_count * 50]

        if filename == "11_mz_death_tyrant.stl":
            raw = rotate_binary_stl_x_plus_90(raw)
        tris, dims = inspect_binary_stl(raw)
        dest = MODELS_DIR / filename
        dest.write_bytes(raw)
        print(f"OK {filename:28s} | {len(raw)/1024/1024:5.2f} MB | {tris:7d} tris | bbox={dims}")


if __name__ == "__main__":
    main()
