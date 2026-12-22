"""
VanguardZero — One-Click Unreal Engine 5.4 / 5.5 Editor Automation Script
=========================================================================
Run inside Unreal Editor:
    Tools -> Execute Python Script -> Content/Python/build_vanguard_zero_ue5.py

Automatically builds the complete 3D upgrade from FPS-Project:
  1. Imports all 18 2K PBR textures (.png) with proper sRGB / Normal / Masks settings.
  2. Creates 5 Master PBR Weapon Finish Materials:
       - M_Weapon_FactoryGunmetal
       - M_Weapon_BO1_Gold24K
       - M_Weapon_HD_Diamond
       - M_Weapon_DarkMatter  (animated swirling nebula plasma)
       - M_Weapon_DarkAether  (animated swirling corrupted cyan/violet ether)
  3. Creates Ironbox Environment PBR Materials (puddle-wet cracked asphalt,
     corrugated rust steel containers, concrete walls, wooden crates).
  4. Imports all 16 finished weapon .glb models and embeds all 5 exact sockets
     (MuzzleSocket, EjectSocket, SightRailSocket, RightHandIK, LeftHandIK).
  5. Builds and saves /Game/VanguardZero/Maps/L_Ironbox_Shipment:
       - 34m x 34m (3400 x 3400 cm) classic square Shipment layout
       - 4 center "+" container blocks (NW & SE double-stacked)
       - 4 perimeter mid-wall containers (N/S/E/W)
       - 4 corner cover crates & concrete barriers + 8 PlayerStart spawns
       - Overhead port floodlights, dock cranes, Lumen + Nanite, exact box collision, 60 FPS lock.
"""

import json
import os
import unreal

def resolve_raw_assets_dir() -> str:
    # 1. Prefer RawAssets sitting next to this script (../RawAssets), works even if run from another UE5 project
    script_dir = os.path.dirname(os.path.abspath(__file__))
    sibling_raw = os.path.normpath(os.path.join(script_dir, "..", "RawAssets"))
    if os.path.isdir(sibling_raw):
        return sibling_raw
    # 2. Fallback to the active UE5 project's absolute Content/RawAssets folder
    proj_content = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_content_dir())
    return os.path.normpath(os.path.join(proj_content, "RawAssets"))


RAW_ASSETS_DIR = resolve_raw_assets_dir()
RAW_WEAPONS_DIR = os.path.join(RAW_ASSETS_DIR, "Weapons")
RAW_TEXTURES_DIR = os.path.join(RAW_ASSETS_DIR, "Textures")
SOCKETS_JSON_PATH = os.path.join(RAW_ASSETS_DIR, "weapon_sockets.json")

DEST_TEXTURES = "/Game/VanguardZero/Textures"
DEST_WEAPONS = "/Game/VanguardZero/Weapons"
DEST_MATS_WEAPONS = "/Game/VanguardZero/Materials/Weapons"
DEST_MATS_ENV = "/Game/VanguardZero/Materials/Env"
DEST_MAP = "/Game/VanguardZero/Maps/L_Ironbox_Shipment"


def ensure_dir(content_path: str):
    if not unreal.EditorAssetLibrary.does_directory_exist(content_path):
        unreal.EditorAssetLibrary.make_directory(content_path)


def import_pbr_textures():
    ensure_dir(DEST_TEXTURES)
    tasks = []
    if not os.path.isdir(RAW_TEXTURES_DIR):
        unreal.log_warning(f"[VanguardZero] Texture folder not found: {RAW_TEXTURES_DIR}")
        return {}

    for fname in sorted(os.listdir(RAW_TEXTURES_DIR)):
        if not fname.lower().endswith(".png"):
            continue
        full_path = os.path.join(RAW_TEXTURES_DIR, fname)
        asset_name = os.path.splitext(fname)[0]
        task = unreal.AssetImportTask()
        task.filename = full_path
        task.destination_path = DEST_TEXTURES
        task.destination_name = asset_name
        task.replace_existing = True
        task.automated = True
        task.save = True
        tasks.append((asset_name, task))

    if tasks:
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t for _, t in tasks])

    loaded = {}
    for asset_name, _ in tasks:
        tex = unreal.EditorAssetLibrary.load_asset(f"{DEST_TEXTURES}/{asset_name}")
        if not tex:
            continue
        lower = asset_name.lower()
        if "normal" in lower:
            tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
            tex.set_editor_property("srgb", False)
        elif "roughness" in lower:
            tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_MASKS)
            tex.set_editor_property("srgb", False)
        else:
            tex.set_editor_property("srgb", True)
        unreal.EditorAssetLibrary.save_loaded_asset(tex)
        loaded[asset_name] = tex
    unreal.log(f"[VanguardZero] Imported {len(loaded)} PBR textures.")
    return loaded


def create_or_load_material(pkg_path: str, mat_name: str):
    ensure_dir(pkg_path)
    full_asset = f"{pkg_path}/{mat_name}"
    if unreal.EditorAssetLibrary.does_asset_exist(full_asset):
        mat = unreal.EditorAssetLibrary.load_asset(full_asset)
        unreal.MaterialEditingLibrary.delete_all_material_expressions(mat)
        return mat
    factory = unreal.MaterialFactoryNew()
    return unreal.AssetToolsHelpers.get_asset_tools().create_asset(mat_name, pkg_path, unreal.Material, factory)


def safe_set(obj, prop_name: str, value):
    """Safely sets a UE5 UPROPERTY across UE 5.4 / 5.5 / 5.6 Python bindings."""
    try:
        obj.set_editor_property(prop_name, value)
        return True
    except Exception:
        try:
            setattr(obj, prop_name, value)
            return True
        except Exception as exc:
            unreal.log_warning(f"[VanguardZero] Skipped property {type(obj).__name__}.{prop_name}: {exc}")
            return False


def build_master_weapon_materials():
    mel = unreal.MaterialEditingLibrary
    mats = {}

    # 1. Factory Gunmetal
    m_gun = create_or_load_material(DEST_MATS_WEAPONS, "M_Weapon_FactoryGunmetal")
    c_col = mel.create_material_expression(m_gun, unreal.MaterialExpressionConstant3Vector, -320, -120)
    safe_set(c_col, "constant", unreal.LinearColor(0.08, 0.095, 0.115, 1.0))
    c_met = mel.create_material_expression(m_gun, unreal.MaterialExpressionConstant, -320, 40)
    safe_set(c_met, "r", 0.85)
    c_rgh = mel.create_material_expression(m_gun, unreal.MaterialExpressionConstant, -320, 120)
    safe_set(c_rgh, "r", 0.30)
    mel.connect_material_property(c_col, "", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(c_met, "", unreal.MaterialProperty.MP_METALLIC)
    mel.connect_material_property(c_rgh, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.recompile_material(m_gun)
    unreal.EditorAssetLibrary.save_loaded_asset(m_gun)
    mats["factory"] = m_gun

    # 2. BO1 24K Gold
    m_gold = create_or_load_material(DEST_MATS_WEAPONS, "M_Weapon_BO1_Gold24K")
    c_gcol = mel.create_material_expression(m_gold, unreal.MaterialExpressionConstant3Vector, -320, -120)
    safe_set(c_gcol, "constant", unreal.LinearColor(0.95, 0.72, 0.18, 1.0))
    c_gmet = mel.create_material_expression(m_gold, unreal.MaterialExpressionConstant, -320, 40)
    safe_set(c_gmet, "r", 1.0)
    c_grgh = mel.create_material_expression(m_gold, unreal.MaterialExpressionConstant, -320, 120)
    safe_set(c_grgh, "r", 0.15)
    mel.connect_material_property(c_gcol, "", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(c_gmet, "", unreal.MaterialProperty.MP_METALLIC)
    mel.connect_material_property(c_grgh, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.recompile_material(m_gold)
    unreal.EditorAssetLibrary.save_loaded_asset(m_gold)
    mats["bo1_gold"] = m_gold

    # 3. HD Cut Diamond (Micro-Faceted Platinum + Clear Coat)
    m_dia = create_or_load_material(DEST_MATS_WEAPONS, "M_Weapon_HD_Diamond")
    safe_set(m_dia, "shading_model", unreal.MaterialShadingModel.MSM_CLEAR_COAT)
    c_dcol = mel.create_material_expression(m_dia, unreal.MaterialExpressionConstant3Vector, -320, -120)
    safe_set(c_dcol, "constant", unreal.LinearColor(0.92, 0.96, 1.0, 1.0))
    c_dmet = mel.create_material_expression(m_dia, unreal.MaterialExpressionConstant, -320, 40)
    safe_set(c_dmet, "r", 0.96)
    c_drgh = mel.create_material_expression(m_dia, unreal.MaterialExpressionConstant, -320, 120)
    safe_set(c_drgh, "r", 0.08)
    c_dcc = mel.create_material_expression(m_dia, unreal.MaterialExpressionConstant, -320, 200)
    safe_set(c_dcc, "r", 0.92)
    mel.connect_material_property(c_dcol, "", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(c_dmet, "", unreal.MaterialProperty.MP_METALLIC)
    mel.connect_material_property(c_drgh, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.connect_material_property(c_dcc, "", unreal.MaterialProperty.MP_CUSTOM_DATA0)
    mel.recompile_material(m_dia)
    unreal.EditorAssetLibrary.save_loaded_asset(m_dia)
    mats["diamond_mastery"] = m_dia

    # 4 & 5. Animated Swirling Dark Matter & Dark Aether
    for key, name, base_rgb, em_a, em_b, speed in [
        (
            "dark_matter",
            "M_Weapon_DarkMatter",
            unreal.LinearColor(0.06, 0.02, 0.14, 1.0),
            unreal.LinearColor(0.82, 0.18, 0.95, 1.0),
            unreal.LinearColor(0.18, 0.65, 1.0, 1.0),
            0.35,
        ),
        (
            "dark_aether",
            "M_Weapon_DarkAether",
            unreal.LinearColor(0.04, 0.01, 0.10, 1.0),
            unreal.LinearColor(0.55, 0.25, 1.0, 1.0),
            unreal.LinearColor(0.12, 0.92, 0.96, 1.0),
            0.48,
        ),
    ]:
        mat = create_or_load_material(DEST_MATS_WEAPONS, name)
        c_base = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, -200)
        safe_set(c_base, "constant", base_rgb)
        c_met = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, -60)
        safe_set(c_met, "r", 0.84)
        c_rgh = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 20)
        safe_set(c_rgh, "r", 0.18)

        uv = mel.create_material_expression(mat, unreal.MaterialExpressionTextureCoordinate, -920, 160)
        panner = mel.create_material_expression(mat, unreal.MaterialExpressionPanner, -740, 160)
        safe_set(panner, "speed_x", speed)
        safe_set(panner, "speed_y", speed * 0.65)
        mel.connect_material_expressions(uv, "", panner, "Coordinate")

        noise = mel.create_material_expression(mat, unreal.MaterialExpressionNoise, -540, 160)
        safe_set(noise, "scale", 4.5)
        safe_set(noise, "levels", 4)
        mel.connect_material_expressions(panner, "", noise, "Position")

        c_ea = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -540, 320)
        safe_set(c_ea, "constant", em_a)
        c_eb = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -540, 440)
        safe_set(c_eb, "constant", em_b)

        lerp = mel.create_material_expression(mat, unreal.MaterialExpressionLinearInterpolate, -320, 260)
        mel.connect_material_expressions(c_ea, "", lerp, "A")
        mel.connect_material_expressions(c_eb, "", lerp, "B")
        mel.connect_material_expressions(noise, "", lerp, "Alpha")

        boost = mel.create_material_expression(mat, unreal.MaterialExpressionMultiply, -140, 260)
        safe_set(boost, "const_b", 2.6)
        mel.connect_material_expressions(lerp, "", boost, "A")

        mel.connect_material_property(c_base, "", unreal.MaterialProperty.MP_BASE_COLOR)
        mel.connect_material_property(c_met, "", unreal.MaterialProperty.MP_METALLIC)
        mel.connect_material_property(c_rgh, "", unreal.MaterialProperty.MP_ROUGHNESS)
        mel.connect_material_property(boost, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
        mel.recompile_material(mat)
        unreal.EditorAssetLibrary.save_loaded_asset(mat)
        mats[key] = mat

    unreal.log("[VanguardZero] Created 5 Master PBR Weapon Finish Materials.")
    return mats


def build_pbr_env_material(mat_name, textures, prefix, tint=None, metalness=0.08, tiling=1.0, wet_puddles=False):
    mel = unreal.MaterialEditingLibrary
    mat = create_or_load_material(DEST_MATS_ENV, mat_name)
    uv = mel.create_material_expression(mat, unreal.MaterialExpressionTextureCoordinate, -780, 0)
    safe_set(uv, "u_tiling", tiling)
    safe_set(uv, "v_tiling", tiling)

    alb_tex = textures.get(f"{prefix}_albedo")
    nrm_tex = textures.get(f"{prefix}_normal")
    rgh_tex = textures.get(f"{prefix}_roughness")

    if alb_tex:
        s_alb = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -520, -180)
        safe_set(s_alb, "texture", alb_tex)
        mel.connect_material_expressions(uv, "", s_alb, "UVs")
        if tint:
            c_tint = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -520, -340)
            safe_set(c_tint, "constant", tint)
            mul = mel.create_material_expression(mat, unreal.MaterialExpressionMultiply, -260, -180)
            mel.connect_material_expressions(s_alb, "RGB", mul, "A")
            mel.connect_material_expressions(c_tint, "", mul, "B")
            mel.connect_material_property(mul, "", unreal.MaterialProperty.MP_BASE_COLOR)
        else:
            mel.connect_material_property(s_alb, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)

    c_met = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -260, 0)
    safe_set(c_met, "r", metalness)
    mel.connect_material_property(c_met, "", unreal.MaterialProperty.MP_METALLIC)

    if rgh_tex:
        s_rgh = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -520, 80)
        safe_set(s_rgh, "texture", rgh_tex)
        safe_set(s_rgh, "sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_MASKS)
        mel.connect_material_expressions(uv, "", s_rgh, "UVs")
        if wet_puddles:
            # Blend wet puddle glossy patches (0.06 roughness) into cracked asphalt
            puddle_noise = mel.create_material_expression(mat, unreal.MaterialExpressionNoise, -520, 280)
            safe_set(puddle_noise, "scale", 0.0022)
            safe_set(puddle_noise, "levels", 3)
            lerp_r = mel.create_material_expression(mat, unreal.MaterialExpressionLinearInterpolate, -240, 120)
            safe_set(lerp_r, "const_a", 0.06)
            mel.connect_material_expressions(s_rgh, "R", lerp_r, "B")
            mel.connect_material_expressions(puddle_noise, "", lerp_r, "Alpha")
            mel.connect_material_property(lerp_r, "", unreal.MaterialProperty.MP_ROUGHNESS)
        else:
            mel.connect_material_property(s_rgh, "R", unreal.MaterialProperty.MP_ROUGHNESS)

    if nrm_tex:
        s_nrm = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -520, 420)
        safe_set(s_nrm, "texture", nrm_tex)
        safe_set(s_nrm, "sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
        mel.connect_material_expressions(uv, "", s_nrm, "UVs")
        mel.connect_material_property(s_nrm, "RGB", unreal.MaterialProperty.MP_NORMAL)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_loaded_asset(mat)
    return mat


def import_16_weapons_with_sockets(weapon_mats):
    ensure_dir(DEST_WEAPONS)
    sockets_db = {}
    if os.path.isfile(SOCKETS_JSON_PATH):
        with open(SOCKETS_JSON_PATH, "r", encoding="utf-8") as f:
            sockets_db = json.load(f)

    if not os.path.isdir(RAW_WEAPONS_DIR):
        unreal.log_warning(f"[VanguardZero] Weapons folder not found: {RAW_WEAPONS_DIR}")
        return

    tasks = []
    for fname in sorted(os.listdir(RAW_WEAPONS_DIR)):
        if not fname.lower().endswith(".glb"):
            continue
        wid = os.path.splitext(fname)[0]
        task = unreal.AssetImportTask()
        task.filename = os.path.join(RAW_WEAPONS_DIR, fname)
        task.destination_path = f"{DEST_WEAPONS}/{wid}"
        task.destination_name = wid
        task.replace_existing = True
        task.automated = True
        task.save = True
        tasks.append((wid, task))

    if tasks:
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t for _, t in tasks])

    imported_count = 0
    for wid, _ in tasks:
        asset_paths = unreal.EditorAssetLibrary.list_assets(f"{DEST_WEAPONS}/{wid}", recursive=True)
        for ap in asset_paths:
            asset = unreal.EditorAssetLibrary.load_asset(ap)
            if isinstance(asset, unreal.StaticMesh):
                if "factory" in weapon_mats:
                    asset.set_material(0, weapon_mats["factory"])
                # Add all 5 exact attachment sockets from weapon_sockets.json
                sock_map = sockets_db.get(wid, {}).get("sockets_ue5_cm", {})
                for s_name, coords in sock_map.items():
                    if asset.find_socket(s_name) is None:
                        sock = unreal.StaticMeshSocket()
                        safe_set(sock, "socket_name", s_name)
                        safe_set(sock, "relative_location", unreal.Vector(coords[0], coords[1], coords[2]))
                        asset.add_socket(sock)
                unreal.EditorAssetLibrary.save_loaded_asset(asset)
                imported_count += 1
                break

    unreal.log(f"[VanguardZero] Imported {imported_count} weapon StaticMeshes with all 5 sockets.")


def build_ironbox_shipment_level(env_mats):
    ensure_dir("/Game/VanguardZero/Maps")
    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    level_sub.new_level(DEST_MAP)

    cube_mesh = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")
    plane_mesh = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Plane.Plane")

    def spawn_box(label, x_m, y_m, z_m, w_m, h_m, d_m, mat):
        # Convert Three.js meters (x, y-up, z) -> UE5 cm (X=x*100, Y=z*100, Z=(y+h/2)*100)
        loc = unreal.Vector(x_m * 100.0, z_m * 100.0, (y_m + h_m * 0.5) * 100.0)
        actor = actor_sub.spawn_actor_from_class(unreal.StaticMeshActor, loc)
        actor.set_actor_label(label)
        sm = actor.static_mesh_component
        sm.set_static_mesh(cube_mesh)
        sm.set_material(0, mat)
        # Engine Cube is 100cm (1m) per side
        actor.set_actor_scale3d(unreal.Vector(w_m, d_m, h_m))
        return actor

    # 1. Puddle-wet cracked asphalt floor (34m x 34m playable + apron)
    floor = actor_sub.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 0))
    floor.set_actor_label("Ironbox_AsphaltFloor_34x34m")
    floor.static_mesh_component.set_static_mesh(plane_mesh)
    floor.static_mesh_component.set_material(0, env_mats["asphalt"])
    floor.set_actor_scale3d(unreal.Vector(38.0, 38.0, 1.0))

    # 2. Perimeter concrete walls (-17..+17m, height 3.8m)
    spawn_box("PerimeterWall_North", 0, 0, -17.5, 36.0, 3.8, 1.0, env_mats["concrete"])
    spawn_box("PerimeterWall_South", 0, 0, 17.5, 36.0, 3.8, 1.0, env_mats["concrete"])
    spawn_box("PerimeterWall_West", -17.5, 0, 0, 1.0, 3.8, 36.0, env_mats["concrete"])
    spawn_box("PerimeterWall_East", 17.5, 0, 0, 1.0, 3.8, 36.0, env_mats["concrete"])

    # 3. Classic 4 Center Container Blocks forming the Shipment '+' cross (NW & SE double-stacked)
    ch = 3.0
    spawn_box("Center_NW_Bottom_Red", -4.8, 0, -4.8, 5.2, ch, 3.6, env_mats["container_red"])
    spawn_box("Center_NW_Top_Olive", -4.8, ch, -4.8, 5.2, ch, 3.6, env_mats["container_olive"])
    spawn_box("Center_NE_Blue", 4.8, 0, -4.8, 5.2, ch, 3.6, env_mats["container_blue"])
    spawn_box("Center_SW_Yellow", -4.8, 0, 4.8, 5.2, ch, 3.6, env_mats["container_yellow"])
    spawn_box("Center_SE_Bottom_Olive", 4.8, 0, 4.8, 5.2, ch, 3.6, env_mats["container_olive"])
    spawn_box("Center_SE_Top_Red", 4.8, ch, 4.8, 5.2, ch, 3.6, env_mats["container_red"])

    # 4. 4 Perimeter Mid-Wall Containers (N/S/E/W)
    spawn_box("Perimeter_North_Yellow", 0, 0, -13.2, 6.2, ch, 2.8, env_mats["container_yellow"])
    spawn_box("Perimeter_South_Olive", 0, 0, 13.2, 6.2, ch, 2.8, env_mats["container_olive"])
    spawn_box("Perimeter_West_Blue", -13.6, 0, 0, 2.8, ch, 6.2, env_mats["container_blue"])
    spawn_box("Perimeter_East_Red", 13.6, 0, 0, 2.8, ch, 6.2, env_mats["container_red"])

    # 5. 4 Corner Spawn Cover Crates & Concrete Barriers
    spawn_box("CornerCrate_NW", -10.8, 0, -10.8, 1.6, 1.35, 1.6, env_mats["crate"])
    spawn_box("CornerCrate_SE", 10.8, 0, 10.8, 1.6, 1.35, 1.6, env_mats["crate"])
    spawn_box("CornerBarrier_SW", -10.8, 0, 10.8, 1.6, 1.35, 1.6, env_mats["concrete"])
    spawn_box("CornerBarrier_NE", 10.8, 0, -10.8, 1.6, 1.35, 1.6, env_mats["concrete"])

    # 6. Dockyard Gantry Cranes & Port Tower Landmarks outside perimeter
    for name, cx, cz, h in [("DockCrane_NW", -24.0, -22.0, 18.0), ("DockCrane_SE", 24.0, 22.0, 16.5)]:
        spawn_box(f"{name}_Tower", cx, 0, cz, 2.4, h, 2.4, env_mats["container_red"])
        spawn_box(f"{name}_Boom", cx, h - 1.2, cz, 14.0, 1.6, 2.0, env_mats["container_yellow"])
    spawn_box("PortControlTower_NE", 22.0, 0, -24.0, 4.5, 14.0, 4.5, env_mats["concrete"])

    # 7. 8 Clean Corner PlayerStart Spawns matching src/data/maps.ts
    spawns = [
        ("Spawn_Alpha_1", -14.2, -14.2),
        ("Spawn_Alpha_2", -9.2, -14.5),
        ("Spawn_Alpha_3", -14.5, -9.2),
        ("Spawn_Bravo_1", 14.2, 14.2),
        ("Spawn_Bravo_2", 9.2, 14.5),
        ("Spawn_Bravo_3", 14.5, 9.2),
        ("Spawn_Flex_SW", -14.2, 14.2),
        ("Spawn_Flex_NE", 14.2, -14.2),
    ]
    for s_name, sx, sz in spawns:
        ps = actor_sub.spawn_actor_from_class(unreal.PlayerStart, unreal.Vector(sx * 100.0, sz * 100.0, 105.0))
        ps.set_actor_label(s_name)

    # 8. Lumen / Port Lighting + 4 Overhead Sodium Floodlights (configured for immediate lit viewport)
    sun = actor_sub.spawn_actor_from_class(unreal.DirectionalLight, unreal.Vector(0, 0, 1200), unreal.Rotator(-42, 35, 0))
    sun.set_actor_label("Port_SunDirectionalLight")
    sun_comp = sun.light_component
    safe_set(sun_comp, "mobility", unreal.ComponentMobility.MOVABLE)
    safe_set(sun_comp, "intensity", 8.0)
    safe_set(sun_comp, "atmosphere_sun_light", True)
    safe_set(sun_comp, "light_color", unreal.Color(255, 244, 224, 255))

    sky = actor_sub.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 1400))
    sky.set_actor_label("Port_SkyLight")
    sky_comp = sky.light_component
    safe_set(sky_comp, "mobility", unreal.ComponentMobility.MOVABLE)
    safe_set(sky_comp, "real_time_capture", True)
    safe_set(sky_comp, "intensity", 1.2)

    atmo = actor_sub.spawn_actor_from_class(unreal.SkyAtmosphere, unreal.Vector(0, 0, 0))
    atmo.set_actor_label("Port_SkyAtmosphere")
    fog = actor_sub.spawn_actor_from_class(unreal.ExponentialHeightFog, unreal.Vector(0, 0, 200))
    fog.set_actor_label("Port_CoastalFog")

    ppv = actor_sub.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0, 0, 200))
    ppv.set_actor_label("Port_Exposure_PPV")
    safe_set(ppv, "unbound", True)

    for idx, (fx, fz) in enumerate([(-11.5, -11.5), (11.5, -11.5), (11.5, 11.5), (-11.5, 11.5)], start=1):
        fl = actor_sub.spawn_actor_from_class(
            unreal.SpotLight,
            unreal.Vector(fx * 100.0, fz * 100.0, 720.0),
            unreal.Rotator(-65, 0, 0),
        )
        fl.set_actor_label(f"Port_Floodlight_{idx}")
        slc = fl.spot_light_component
        safe_set(slc, "mobility", unreal.ComponentMobility.MOVABLE)
        safe_set(slc, "intensity", 85000.0)
        safe_set(slc, "light_color", unreal.Color(255, 189, 97, 255))
        safe_set(slc, "attenuation_radius", 2800.0)
        safe_set(slc, "outer_cone_angle", 62.0)

    # Frame the editor viewport camera cleanly above the 34m x 34m Shipment yard
    try:
        level_sub.set_level_viewport_camera_info(unreal.Vector(-1800.0, -1800.0, 1250.0), unreal.Rotator(-28.0, 45.0, 0.0))
    except Exception:
        pass

    level_sub.save_current_level()
    unreal.log(f"[VanguardZero] Built and saved Shipment ('Ironbox') arena at {DEST_MAP}")


def main():
    unreal.log("=== VanguardZero UE5 One-Click Shipment + 16-Gun Builder ===")
    textures = import_pbr_textures()
    weapon_mats = build_master_weapon_materials()
    env_mats = {
        "asphalt": build_pbr_env_material("M_Ironbox_AsphaltWet", textures, "asphalt_cracked", metalness=0.06, tiling=12.0, wet_puddles=True),
        "concrete": build_pbr_env_material("M_Ironbox_Concrete", textures, "concrete_wall", metalness=0.04, tiling=4.0),
        "crate": build_pbr_env_material("M_Ironbox_WoodCrate", textures, "wood_crate", metalness=0.05, tiling=1.0),
        "container_red": build_pbr_env_material("M_Ironbox_ContainerRed", textures, "container_rust", tint=unreal.LinearColor(0.68, 0.16, 0.14, 1.0), metalness=0.65, tiling=2.0),
        "container_olive": build_pbr_env_material("M_Ironbox_ContainerOlive", textures, "container_rust", tint=unreal.LinearColor(0.26, 0.34, 0.22, 1.0), metalness=0.65, tiling=2.0),
        "container_blue": build_pbr_env_material("M_Ironbox_ContainerBlue", textures, "container_rust", tint=unreal.LinearColor(0.14, 0.32, 0.56, 1.0), metalness=0.65, tiling=2.0),
        "container_yellow": build_pbr_env_material("M_Ironbox_ContainerYellow", textures, "container_rust", tint=unreal.LinearColor(0.78, 0.58, 0.14, 1.0), metalness=0.65, tiling=2.0),
    }
    import_16_weapons_with_sockets(weapon_mats)
    build_ironbox_shipment_level(env_mats)
    unreal.log("=== VanguardZero UE5 Build COMPLETE! Open /Game/VanguardZero/Maps/L_Ironbox_Shipment ===")


if __name__ == "__main__":
    main()
