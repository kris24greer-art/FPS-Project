#!/usr/bin/env python3
"""
Fetches CC0 Poly Haven 1K photographic HDRI skyboxes, Three.js MIT rigged Soldier.glb,
and CC0 Poly Haven photogrammetry 3D props (packed into self-contained compact GLB 2.0 files
with 512px JPEG textures for instant browser loading), then updates public/assets/manifest.json.
"""
import io
import json
import os
import struct
import urllib.request
from pathlib import Path
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = REPO_ROOT / "public" / "assets"
HDRI_DIR = ASSETS_DIR / "hdri"
MODELS_DIR = ASSETS_DIR / "models"
MANIFEST_PATH = ASSETS_DIR / "manifest.json"

UA = "VanguardZeroRealismFetcher/1.0"

HDRIS = [
    "docklands_01",
    "kloofendal_48d_partly_cloudy_puresky",
    "goegap_road",
    "industrial_workshop_foundry",
    "shanghai_bund",
    "snowy_park_01",
]

POLYHAVEN_MODELS = [
    "concrete_road_barrier",
    "wooden_military_crate",
    "barrel_03",
    "ammo_box",
    "portable_generator",
    "old_tyre",
]

SOLDIER_URL = "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Soldier.glb"


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()


def fetch_json(url: str):
    return json.loads(fetch_bytes(url).decode("utf-8"))


def pad4(data: bytes, pad_byte: bytes = b"\x00") -> bytes:
    rem = len(data) % 4
    return data if rem == 0 else data + pad_byte * (4 - rem)


def compress_image_to_jpeg_or_png(raw: bytes, max_dim: int = 512) -> tuple[bytes, str]:
    im = Image.open(io.BytesIO(raw))
    if max(im.size) > max_dim:
        im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
    out = io.BytesIO()
    if has_alpha:
        im.convert("RGBA").save(out, format="PNG", optimize=True)
        return out.getvalue(), "image/png"
    else:
        im.convert("RGB").save(out, format="JPEG", quality=84, optimize=True)
        return out.getvalue(), "image/jpeg"


def pack_polyhaven_gltf_to_glb(slug: str, out_path: Path) -> None:
    files_meta = fetch_json(f"https://api.polyhaven.com/files/{slug}")
    gltf_entry = files_meta["gltf"]["1k"]["gltf"]
    gltf_url = gltf_entry["url"]
    include_map = gltf_entry.get("include", {})

    gltf = fetch_json(gltf_url)

    # Assemble single binary buffer combining original .bin buffers + embedded compressed images
    bin_chunks = bytearray()

    def append_chunk(data: bytes) -> tuple[int, int]:
        # Align start to 4-byte boundary
        while len(bin_chunks) % 4 != 0:
            bin_chunks.append(0)
        offset = len(bin_chunks)
        bin_chunks.extend(data)
        return offset, len(data)

    # 1. Embed external .bin buffer(s)
    orig_buffers = gltf.get("buffers", [])
    buffer_offsets = []
    for buf in orig_buffers:
        uri = buf.get("uri", "")
        if uri in include_map:
            raw_bin = fetch_bytes(include_map[uri]["url"])
        else:
            # Resolve relative to gltf_url
            base = gltf_url.rsplit("/", 1)[0]
            raw_bin = fetch_bytes(f"{base}/{uri}")
        off, length = append_chunk(raw_bin)
        buffer_offsets.append(off)

    # Re-index bufferViews onto buffer 0
    buffer_views = gltf.setdefault("bufferViews", [])
    for bv in buffer_views:
        b_idx = bv.get("buffer", 0)
        bv["buffer"] = 0
        bv["byteOffset"] = bv.get("byteOffset", 0) + buffer_offsets[b_idx]

    # 2. Embed images as compressed JPEG/PNG bufferViews
    for img in gltf.get("images", []):
        uri = img.pop("uri", None)
        if not uri:
            continue
        if uri in include_map:
            img_url = include_map[uri]["url"]
        else:
            base = gltf_url.rsplit("/", 1)[0]
            img_url = f"{base}/{uri}"
        raw_img = fetch_bytes(img_url)
        comp_bytes, mime = compress_image_to_jpeg_or_png(raw_img, max_dim=512)
        off, length = append_chunk(comp_bytes)
        bv_idx = len(buffer_views)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": off,
            "byteLength": length,
        })
        img["bufferView"] = bv_idx
        img["mimeType"] = mime

    # Final single buffer descriptor
    padded_bin = pad4(bytes(bin_chunks), b"\x00")
    gltf["buffers"] = [{"byteLength": len(padded_bin)}]

    # Write GLB 2.0 binary
    json_bytes = pad4(json.dumps(gltf, separators=(",", ":")).encode("utf-8"), b" ")
    total_len = 12 + 8 + len(json_bytes) + 8 + len(padded_bin)

    header = struct.pack("<III", 0x46546C67, 2, total_len)  # "glTF", v2, totalLength
    json_chunk = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes  # "JSON"
    bin_chunk = struct.pack("<II", len(padded_bin), 0x004E4942) + padded_bin   # "BIN\0"

    out_path.write_bytes(header + json_chunk + bin_chunk)


def main():
    HDRI_DIR.mkdir(parents=True, exist_ok=True)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Fetch HDRIs
    print("=== Downloading 6 CC0 Poly Haven 1K HDRI Skyboxes ===")
    downloaded_hdris = []
    for slug in HDRIS:
        dest = HDRI_DIR / f"{slug}.hdr"
        if dest.exists() and dest.stat().st_size > 100_000:
            print(f"  [skip] {dest.name} ({dest.stat().st_size/1024/1024:.2f} MB)")
        else:
            url = f"https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/{slug}_1k.hdr"
            data = fetch_bytes(url)
            dest.write_bytes(data)
            print(f"  [ok]   {dest.name} ({len(data)/1024/1024:.2f} MB)")
        downloaded_hdris.append(slug)

    # 2. Fetch Rigged Soldier GLB
    print("\n=== Downloading Rigged Tactical Soldier GLB ===")
    soldier_dest = MODELS_DIR / "soldier.glb"
    if soldier_dest.exists() and soldier_dest.stat().st_size > 100_000:
        print(f"  [skip] soldier.glb ({soldier_dest.stat().st_size/1024/1024:.2f} MB)")
    else:
        data = fetch_bytes(SOLDIER_URL)
        soldier_dest.write_bytes(data)
        print(f"  [ok]   soldier.glb ({len(data)/1024/1024:.2f} MB)")

    downloaded_models = ["soldier"]

    # 3. Fetch & Pack Photogrammetry CC0 Props to compact GLB
    print("\n=== Downloading & Packing 6 CC0 Photogrammetry Props to GLB ===")
    for slug in POLYHAVEN_MODELS:
        dest = MODELS_DIR / f"{slug}.glb"
        if dest.exists() and dest.stat().st_size > 50_000:
            print(f"  [skip] {dest.name} ({dest.stat().st_size/1024:.1f} KB)")
        else:
            pack_polyhaven_gltf_to_glb(slug, dest)
            print(f"  [ok]   {dest.name} ({dest.stat().st_size/1024:.1f} KB)")
        downloaded_models.append(slug)

    # 4. Update public/assets/manifest.json preserving all existing fields
    manifest = {}
    if MANIFEST_PATH.exists():
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    manifest["hdris"] = sorted(downloaded_hdris)
    manifest["models"] = sorted(downloaded_models)
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"\nUpdated {MANIFEST_PATH} with {len(downloaded_hdris)} HDRIs and {len(downloaded_models)} GLB models.")


if __name__ == "__main__":
    main()
