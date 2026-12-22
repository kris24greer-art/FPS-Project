#!/usr/bin/env python3
"""
Packages a clean, ready-to-open Unreal Engine 5.4/5.5 project archive:
    /home/antigravity/VanguardZero_UE5_Project.zip
Includes:
  - VanguardZero_UE5.uproject (Python, EditorScriptingUtilities, glTF/Interchange, Niagara, MetaSound enabled)
  - Config/DefaultEngine.ini  (Lumen GI/Reflections, Nanite, Virtual Shadow Maps, 60 FPS lock)
  - Content/Python/build_vanguard_zero_ue5.py
  - Content/RawAssets/Weapons/*.glb (all 16 upgraded GLBs with welded smooth normals, UVs, and 5 sockets)
  - Content/RawAssets/Textures/*.png (all 18 2K PBR textures batch-converted from .webp to lossless .png)
  - Content/RawAssets/weapon_sockets.json
  - README_UE5_SETUP.md
Zero Saved/, Intermediate/, DerivedDataCache/, or Binaries/ folders included.
"""

import glob
import json
import os
import shutil
import zipfile
from PIL import Image

REPO_ROOT = os.getcwd()
STAGING_DIR = "/home/antigravity/VanguardZero_UE5"
ZIP_OUT = "/home/antigravity/VanguardZero_UE5_Project.zip"

UPROJECT = {
    "FileVersion": 3,
    "EngineAssociation": "5.4",
    "Category": "",
    "Description": "VanguardZero — Ironbox (Shipment) Arena & 16 AAA Weapons UE5 Upgrade",
    "Plugins": [
        {"Name": "PythonScriptPlugin", "Enabled": True},
        {"Name": "EditorScriptingUtilities", "Enabled": True},
        {"Name": "GLTFImporter", "Enabled": True},
        {"Name": "Interchange", "Enabled": True},
        {"Name": "Niagara", "Enabled": True},
        {"Name": "Metasound", "Enabled": True},
    ],
}

DEFAULT_ENGINE_INI = """[/Script/EngineSettings.GameMapsSettings]
EditorStartupMap=/Game/VanguardZero/Maps/L_Ironbox_Shipment.L_Ironbox_Shipment
GameDefaultMap=/Game/VanguardZero/Maps/L_Ironbox_Shipment.L_Ironbox_Shipment

[/Script/Engine.RendererSettings]
r.DynamicGlobalIlluminationMethod=1
r.ReflectionMethod=1
r.Shadow.Virtual.Enable=1
r.Nanite=1
r.DefaultFeature.AutoExposure.ExtendDefaultLuminanceRange=True
r.SupportSkyAtmosphere=True

[/Script/Engine.Engine]
bSmoothFrameRate=True
SmoothedFrameRateRange=(LowerBound=(Type=Inclusive,Value=30.000000),UpperBound=(Type=Inclusive,Value=60.000000))
"""

README_MD = """# VanguardZero UE5 Project — One-Click 3D Setup

## Requirements
- **Unreal Engine 5.4 or 5.5** (Epic Games Launcher)

## 3-Step Quickstart
1. Unzip `VanguardZero_UE5_Project.zip` and double-click **`VanguardZero_UE5.uproject`** to open it in Unreal Engine 5.
2. In the UE5 Editor top menu, go to:
   **Tools → Execute Python Script…** and select:
   `Content/Python/build_vanguard_zero_ue5.py`
3. Wait ~15–30 seconds while UE5 automatically:
   - Imports all **18 2K PBR textures** (`.png`) with proper sRGB / Normalmap / Masks compression
   - Builds all **5 Master PBR Weapon Finish Materials** (`Factory Gunmetal`, `BO1 24K Gold`, `HD Cut Diamond`, animated swirling `Dark Matter`, and animated swirling `Dark Aether`)
   - Imports all **16 upgraded `.glb` weapons** (welded smooth normals, clean triplanar UVs, upright forward orientation) and attaches all **5 exact sockets** (`MuzzleSocket`, `EjectSocket`, `SightRailSocket`, `RightHandIK`, `LeftHandIK`)
   - Builds and saves **`/Game/VanguardZero/Maps/L_Ironbox_Shipment`** (34m × 34m Shipment layout, puddle-wet cracked asphalt, corrugated rust steel containers, overhead port floodlights, dock cranes, 8 PlayerStart spawns, Lumen + Nanite, exact box collision, 60 FPS cap).
"""


def main():
    if os.path.exists(STAGING_DIR):
        shutil.rmtree(STAGING_DIR)
    os.makedirs(os.path.join(STAGING_DIR, "Config"), exist_ok=True)
    os.makedirs(os.path.join(STAGING_DIR, "Content", "Python"), exist_ok=True)
    os.makedirs(os.path.join(STAGING_DIR, "Content", "RawAssets", "Weapons"), exist_ok=True)
    os.makedirs(os.path.join(STAGING_DIR, "Content", "RawAssets", "Textures"), exist_ok=True)

    # 1. Write .uproject, DefaultEngine.ini, README
    with open(os.path.join(STAGING_DIR, "VanguardZero_UE5.uproject"), "w", encoding="utf-8") as f:
        json.dump(UPROJECT, f, indent=2)
    with open(os.path.join(STAGING_DIR, "Config", "DefaultEngine.ini"), "w", encoding="utf-8") as f:
        f.write(DEFAULT_ENGINE_INI)
    with open(os.path.join(STAGING_DIR, "README_UE5_SETUP.md"), "w", encoding="utf-8") as f:
        f.write(README_MD)

    # 2. Copy Python builder & sockets JSON
    shutil.copy2(
        os.path.join(REPO_ROOT, "ue5_tools", "build_vanguard_zero_ue5.py"),
        os.path.join(STAGING_DIR, "Content", "Python", "build_vanguard_zero_ue5.py"),
    )
    shutil.copy2(
        os.path.join(REPO_ROOT, "ue5_tools", "weapon_sockets.json"),
        os.path.join(STAGING_DIR, "Content", "RawAssets", "weapon_sockets.json"),
    )

    # 3. Copy all 16 upgraded weapon GLBs
    glb_paths = sorted(glob.glob(os.path.join(REPO_ROOT, "public", "assets", "models", "weapons", "*.glb")))
    for p in glb_paths:
        shutil.copy2(p, os.path.join(STAGING_DIR, "Content", "RawAssets", "Weapons", os.path.basename(p)))

    # 4. Batch-convert all 18 .webp PBR textures to lossless .png for UE5
    webp_paths = sorted(glob.glob(os.path.join(REPO_ROOT, "public", "assets", "textures", "*.webp")))
    for wp in webp_paths:
        base = os.path.splitext(os.path.basename(wp))[0]
        out_png = os.path.join(STAGING_DIR, "Content", "RawAssets", "Textures", f"{base}.png")
        with Image.open(wp) as im:
            im.save(out_png, format="PNG")

    # 5. Zip cleanly (excluding Saved/, Intermediate/, DerivedDataCache/)
    if os.path.exists(ZIP_OUT):
        os.remove(ZIP_OUT)
    with zipfile.ZipFile(ZIP_OUT, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for root, dirs, files in os.walk(STAGING_DIR):
            dirs[:] = [d for d in dirs if d not in ("Saved", "Intermediate", "DerivedDataCache", "Binaries")]
            for fn in sorted(files):
                full = os.path.join(root, fn)
                arc = os.path.relpath(full, os.path.dirname(STAGING_DIR))
                zf.write(full, arc)

    size_mb = os.path.getsize(ZIP_OUT) / (1024 * 1024)
    print(f"Created {ZIP_OUT} ({size_mb:.2f} MB) with {len(glb_paths)} GLBs and {len(webp_paths)} PNG textures.")


if __name__ == "__main__":
    main()
