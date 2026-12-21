#!/usr/bin/env python3
"""
Vanguard Zero — Weapons Balance Simulator & Exporter
====================================================
Simulates ballistics, distance-based TTK (0m-80m, 5m steps), DPS, sprint-to-fire,
ADS/reload handling, and deterministic 20-shot 2D recoil patterns for the 40 curated
weapons across 8 classes.

Automatically detects and smooths class balance outliers (before vs. after audit)
and exports the balanced weapon registry to `src/data/weapons.json`.
"""

from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path
from typing import Any

# ---------------------------------------------------------------------------
# Constants & Class Definitions
# ---------------------------------------------------------------------------

DISTANCES = list(range(0, 85, 5))  # 0, 5, 10, ..., 80m (17 points)

HERO_WEAPONS = {
    "ar_vx4",
    "smg_mp5_k",
    "sg_rem870",
    "lmg_m249",
    "sr_inter",
}

# Smooth Level 1 -> Level 55 progression across all 40 weapons.
# All 5 hero weapons + all default loadout primaries/secondaries are unlockLevel 1.
UNLOCK_LEVELS: dict[str, int] = {
    # Level 1 — All hero weapons & default loadout weapons (11 total)
    "ar_vx4": 1,
    "smg_mp5_k": 1,
    "sg_rem870": 1,
    "lmg_m249": 1,
    "sr_inter": 1,
    "mr_kar98": 1,
    "hg_m1911": 1,
    "hg_g18": 1,
    "hg_deagle": 1,
    "hg_93r": 1,
    "ln_rpg7": 1,
    # Early progression (Levels 3-19)
    "ar_acr_vanguard": 3,
    "smg_ump45": 5,
    "sg_spas12": 7,
    "mr_mk14": 9,
    "ar_kestrel47": 11,
    "smg_mp7_pdw": 13,
    "hg_revolver": 15,
    "lmg_holger": 17,
    "sr_l96": 19,
    # Mid progression (Levels 21-39)
    "ar_m16_legacy": 21,
    "smg_p90_pdw": 23,
    "sg_ksg": 25,
    "ar_honey_s": 27,
    "mr_spr208": 29,
    "smg_ak74u": 31,
    "lmg_pkm": 33,
    "sr_dragunov": 35,
    "ar_valkyrie_b": 37,
    "sg_db725": 39,
    # Late & Apex progression (Levels 41-55)
    "smg_ppsh": 41,
    "ar_fal_osw": 43,
    "sr_ax50": 45,
    "lmg_mg42": 47,
    "mr_vss": 49,
    "smg_vector_k": 50,
    "sg_aa12": 51,
    "ar_scarab_h": 52,
    "ln_m32": 54,
    "sr_barrett": 55,
}

BODY_DIMS: dict[str, tuple[float, float, float, float]] = {
    "AR": (0.34, 0.085, 0.052, 0.32),
    "SMG": (0.24, 0.08, 0.048, 0.18),
    "Shotgun": (0.34, 0.075, 0.052, 0.34),
    "LMG": (0.42, 0.11, 0.072, 0.38),
    "Sniper": (0.42, 0.08, 0.052, 0.52),
    "Marksman": (0.38, 0.08, 0.05, 0.42),
    "Handgun": (0.16, 0.052, 0.036, 0.14),
    "Launcher": (0.56, 0.12, 0.12, 0.56),
}

# Recoil signature archetypes controlling horizontal S-curve shape over 20 shots
RECOIL_ARCHETYPES: dict[str, str] = {
    "ar_vx4": "steady_right",
    "ar_kestrel47": "ak_s_curve",
    "ar_scarab_h": "heavy_climb",
    "ar_acr_vanguard": "laser_tight",
    "ar_valkyrie_b": "burst_triad",
    "ar_m16_legacy": "burst_triad",
    "ar_honey_s": "cqb_flutter",
    "ar_fal_osw": "heavy_climb",
    "smg_mp5_k": "steady_right",
    "smg_ump45": "heavy_climb",
    "smg_p90_pdw": "figure_eight",
    "smg_vector_k": "rapid_vertical",
    "smg_mp7_pdw": "laser_tight",
    "smg_ak74u": "ak_s_curve",
    "smg_ppsh": "figure_eight",
    "sg_rem870": "single_kick",
    "sg_spas12": "single_kick",
    "sg_aa12": "cqb_flutter",
    "sg_db725": "single_kick",
    "sg_ksg": "single_kick",
    "lmg_m249": "figure_eight",
    "lmg_pkm": "ak_s_curve",
    "lmg_mg42": "figure_eight",
    "lmg_holger": "steady_right",
    "sr_inter": "single_kick",
    "sr_barrett": "single_kick",
    "sr_l96": "single_kick",
    "sr_ax50": "single_kick",
    "sr_dragunov": "heavy_climb",
    "mr_kar98": "single_kick",
    "mr_mk14": "heavy_climb",
    "mr_spr208": "single_kick",
    "mr_vss": "steady_right",
    "hg_m1911": "heavy_climb",
    "hg_deagle": "single_kick",
    "hg_g18": "rapid_vertical",
    "hg_revolver": "single_kick",
    "hg_93r": "burst_triad",
    "ln_rpg7": "single_kick",
    "ln_m32": "single_kick",
}

# Exact 40 curated weapons seeded from original Vanguard Zero definitions
# (with realistic muzzle velocities & class parameters before balance smoothing)
RAW_SEEDS: list[dict[str, Any]] = [
    # ================= ASSAULT RIFLES (8) =================
    {
        "id": "ar_vx4", "name": "VX-4 Carbine", "cls": "AR", "mode": "auto",
        "dmg": 31, "rpm": 760, "mag": 30, "rel": 2.0, "ads": 0.22, "recV": 1.15, "recH": 0.45,
        "mob": 0.94, "rng": [26, 56], "vel": 740,
        "desc": "Versatile modular 5.56 carbine trusted across every engagement range.",
        "col": "#2a2e35", "acc": "#444b54", "stock": "tactical", "magStyle": "curved", "hand": "rail",
    },
    {
        "id": "ar_kestrel47", "name": "Kestrel-47", "cls": "AR", "mode": "auto",
        "dmg": 39, "rpm": 600, "mag": 30, "rel": 2.35, "ads": 0.25, "recV": 1.65, "recH": 0.65,
        "mob": 0.91, "rng": [30, 62], "vel": 715,
        "desc": "Hard-hitting 7.62 rifle with punishing stopping power and distinct kick.",
        "col": "#3a342e", "acc": "#7a5233", "stock": "solid", "magStyle": "curved", "hand": "wood",
    },
    {
        "id": "ar_scarab_h", "name": "Scarab-H", "cls": "AR", "mode": "auto",
        "dmg": 41, "rpm": 575, "mag": 24, "rel": 2.25, "ads": 0.26, "recV": 1.5, "recH": 0.5,
        "mob": 0.90, "rng": [34, 68], "vel": 790,
        "desc": "Heavy battle rifle boasting crisp 3-shot elimination potential.",
        "col": "#8d7a5e", "acc": "#3c3832", "stock": "solid", "magStyle": "straight", "hand": "rail",
    },
    {
        "id": "ar_acr_vanguard", "name": "Aegis CR-9", "cls": "AR", "mode": "auto",
        "dmg": 29, "rpm": 730, "mag": 30, "rel": 1.95, "ads": 0.21, "recV": 0.8, "recH": 0.28,
        "mob": 0.95, "rng": [30, 60], "vel": 760,
        "desc": "Laser-accurate adaptive combat rifle with minimal recoil drift.",
        "col": "#4a4e54", "acc": "#2b2e33", "stock": "tactical", "magStyle": "curved", "hand": "sleek",
    },
    {
        "id": "ar_valkyrie_b", "name": "Valkyrie F1", "cls": "AR", "mode": "burst",
        "dmg": 36, "rpm": 920, "mag": 30, "rel": 2.1, "ads": 0.22, "recV": 1.1, "recH": 0.35,
        "mob": 0.95, "rng": [28, 58], "vel": 775,
        "desc": "High-tempo 3-round bullpup rewarding crisp burst placement and headshots.",
        "col": "#2b3038", "acc": "#586270", "stock": "bullpup", "magStyle": "straight", "hand": "sleek",
    },
    {
        "id": "ar_m16_legacy", "name": "Sovereign A4", "cls": "AR", "mode": "burst",
        "dmg": 38, "rpm": 880, "mag": 30, "rel": 2.1, "ads": 0.23, "recV": 1.05, "recH": 0.3,
        "mob": 0.93, "rng": [34, 66], "vel": 820,
        "desc": "Precision 3-round burst rifle with exceptional mid-lane accuracy.",
        "col": "#25282e", "acc": "#3c414a", "stock": "solid", "magStyle": "straight", "hand": "vented",
    },
    {
        "id": "ar_honey_s", "name": "Specter .300", "cls": "AR", "mode": "auto",
        "dmg": 31, "rpm": 820, "mag": 30, "rel": 1.85, "ads": 0.19, "recV": 1.15, "recH": 0.45,
        "mob": 0.97, "rng": [22, 46], "vel": 580,
        "desc": "Short-barreled subsonic carbine built for fast close-quarters sweeps.",
        "col": "#4a473f", "acc": "#28292c", "stock": "tactical", "magStyle": "curved", "hand": "rail",
        "bLen": 0.24,
    },
    {
        "id": "ar_fal_osw", "name": "Monarch-762", "cls": "AR", "mode": "semi",
        "dmg": 49, "rpm": 460, "mag": 20, "rel": 2.2, "ads": 0.24, "recV": 1.85, "recH": 0.4,
        "mob": 0.92, "rng": [36, 74], "vel": 830,
        "desc": "Semi-automatic heavy rifle capable of devastating two-shot headshots.",
        "col": "#2f3237", "acc": "#555b63", "stock": "solid", "magStyle": "straight", "hand": "vented",
    },

    # ================= SMGs (7) =================
    {
        "id": "smg_mp5_k", "name": "Vektor-5", "cls": "SMG", "mode": "auto",
        "dmg": 31, "rpm": 800, "mag": 30, "rel": 1.75, "ads": 0.17, "recV": 0.95, "recH": 0.45,
        "mob": 1.02, "rng": [14, 34], "vel": 460,
        "desc": "Iconic roller-delayed 9mm submachine gun dominating close lanes.",
        "col": "#22252b", "acc": "#414752", "stock": "tactical", "magStyle": "curved", "hand": "sleek",
        "bLen": 0.18,
    },
    {
        "id": "smg_ump45", "name": "Bison-45", "cls": "SMG", "mode": "auto",
        "dmg": 36, "rpm": 640, "mag": 25, "rel": 1.85, "ads": 0.18, "recV": 1.05, "recH": 0.36,
        "mob": 1.00, "rng": [20, 44], "vel": 435,
        "desc": "Heavy .45 ACP SMG with crisp 3-shot close impact and steady handling.",
        "col": "#292c32", "acc": "#4a5059", "stock": "folded", "magStyle": "straight", "hand": "rail",
        "bLen": 0.20,
    },
    {
        "id": "smg_p90_pdw", "name": "Trident-90", "cls": "SMG", "mode": "auto",
        "dmg": 25, "rpm": 920, "mag": 50, "rel": 2.15, "ads": 0.18, "recV": 0.9, "recH": 0.42,
        "mob": 1.02, "rng": [16, 38], "vel": 520,
        "desc": "High-capacity bullpup PDW built for non-stop room clearing.",
        "col": "#2f333a", "acc": "#555c66", "stock": "bullpup", "magStyle": "straight", "hand": "sleek",
        "bLen": 0.16,
    },
    {
        "id": "smg_vector_k", "name": "Fennec-45", "cls": "SMG", "mode": "auto",
        "dmg": 24, "rpm": 1090, "mag": 28, "rel": 1.9, "ads": 0.16, "recV": 1.15, "recH": 0.55,
        "mob": 1.03, "rng": [12, 28], "vel": 395,
        "desc": "Blistering 1090 RPM close-range shredder built for point-blank duels.",
        "col": "#343840", "acc": "#c28b38", "stock": "folded", "magStyle": "straight", "hand": "sleek",
        "bLen": 0.15,
    },
    {
        "id": "smg_mp7_pdw", "name": "Hornet-7", "cls": "SMG", "mode": "auto",
        "dmg": 26, "rpm": 940, "mag": 40, "rel": 1.85, "ads": 0.16, "recV": 0.88, "recH": 0.38,
        "mob": 1.03, "rng": [16, 36], "vel": 510,
        "desc": "High-velocity 4.6mm PDW with razor-tight hipfire and low kick.",
        "col": "#2b2e34", "acc": "#4d5460", "stock": "skeleton", "magStyle": "pistol", "hand": "rail",
        "bLen": 0.16,
    },
    {
        "id": "smg_ak74u", "name": "Kestrel-74U", "cls": "SMG", "mode": "auto",
        "dmg": 35, "rpm": 700, "mag": 30, "rel": 1.95, "ads": 0.19, "recV": 1.35, "recH": 0.5,
        "mob": 0.99, "rng": [18, 40], "vel": 500,
        "desc": "Hybrid carbine-SMG delivering rifle punch in compact quarters.",
        "col": "#3b332d", "acc": "#785032", "stock": "folded", "magStyle": "curved", "hand": "wood",
        "bLen": 0.20,
    },
    {
        "id": "smg_ppsh", "name": "Tundra-41", "cls": "SMG", "mode": "auto",
        "dmg": 26, "rpm": 910, "mag": 55, "rel": 2.35, "ads": 0.19, "recV": 1.25, "recH": 0.58,
        "mob": 1.00, "rng": [14, 34], "vel": 445,
        "desc": "Classic high-RPM drum SMG engineered to overwhelm objectives.",
        "col": "#4a3d33", "acc": "#2a2c30", "stock": "solid", "magStyle": "drum", "hand": "vented",
        "bLen": 0.20,
    },

    # ================= SHOTGUNS (5) =================
    {
        "id": "sg_rem870", "name": "Breacher-870", "cls": "Shotgun", "mode": "pump",
        "dmg": 19, "rpm": 82, "mag": 8, "rel": 2.5, "ads": 0.22, "recV": 3.4, "recH": 0.8,
        "mob": 0.98, "rng": [8, 20], "vel": 390, "pellets": 8,
        "desc": "Devastating 12-gauge pump-action capable of crisp one-shot kills up close.",
        "col": "#282b30", "acc": "#6b4d36", "stock": "solid", "magStyle": "tube", "hand": "wood",
        "bLen": 0.34,
    },
    {
        "id": "sg_spas12", "name": "Viper-12", "cls": "Shotgun", "mode": "pump",
        "dmg": 20, "rpm": 92, "mag": 8, "rel": 2.6, "ads": 0.23, "recV": 3.2, "recH": 0.75,
        "mob": 0.97, "rng": [9, 21], "vel": 400, "pellets": 8,
        "desc": "Heavy tactical combat shotgun with iconic ventilated heat shield.",
        "col": "#24272c", "acc": "#4a505a", "stock": "folded", "magStyle": "tube", "hand": "vented",
        "bLen": 0.34,
    },
    {
        "id": "sg_aa12", "name": "Cyclone-12A", "cls": "Shotgun", "mode": "auto",
        "dmg": 12, "rpm": 280, "mag": 12, "rel": 2.7, "ads": 0.25, "recV": 2.3, "recH": 0.9,
        "mob": 0.93, "rng": [7, 16], "vel": 360, "pellets": 6,
        "desc": "Full-auto drum-fed room sweeper that saturates corridors in buckshot.",
        "col": "#31353c", "acc": "#505763", "stock": "solid", "magStyle": "drum", "hand": "heavy",
        "bLen": 0.28,
    },
    {
        "id": "sg_db725", "name": "Sovereign-725", "cls": "Shotgun", "mode": "semi",
        "dmg": 23, "rpm": 210, "mag": 2, "rel": 1.8, "ads": 0.20, "recV": 4.0, "recH": 0.6,
        "mob": 0.99, "rng": [11, 24], "vel": 420, "pellets": 8,
        "desc": "Over-under double-barrel shotgun with terrifying tight-choke lethality.",
        "col": "#3d3128", "acc": "#5a5f66", "stock": "solid", "magStyle": "tube", "hand": "wood",
        "bLen": 0.40,
    },
    {
        "id": "sg_ksg", "name": "Slugger-KS", "cls": "Shotgun", "mode": "pump",
        "dmg": 92, "rpm": 76, "mag": 10, "rel": 2.6, "ads": 0.23, "recV": 3.1, "recH": 0.35,
        "mob": 0.97, "rng": [16, 34], "vel": 485, "pellets": 1,
        "desc": "Precision single-slug bullpup shotgun rewarding clean chest and head shots.",
        "col": "#2a2e36", "acc": "#5e6673", "stock": "bullpup", "magStyle": "tube", "hand": "rail",
        "bLen": 0.28,
    },

    # ================= LMGs (4) =================
    {
        "id": "lmg_m249", "name": "Bastion-249", "cls": "LMG", "mode": "auto",
        "dmg": 31, "rpm": 800, "mag": 100, "rel": 3.8, "ads": 0.34, "recV": 1.25, "recH": 0.58,
        "mob": 0.84, "rng": [32, 68], "vel": 800,
        "desc": "Belt-fed squad automatic weapon built for relentless lane suppression.",
        "col": "#2d3136", "acc": "#4a5443", "stock": "tactical", "magStyle": "box", "hand": "heavy",
        "bLen": 0.38,
    },
    {
        "id": "lmg_pkm", "name": "Ural-PK", "cls": "LMG", "mode": "auto",
        "dmg": 37, "rpm": 720, "mag": 100, "rel": 4.1, "ads": 0.36, "recV": 1.45, "recH": 0.52,
        "mob": 0.82, "rng": [36, 76], "vel": 835,
        "desc": "Heavy 7.62 general-purpose machine gun with brutal sustained punch.",
        "col": "#33363b", "acc": "#6b4d36", "stock": "solid", "magStyle": "box", "hand": "heavy",
        "bLen": 0.42,
    },
    {
        "id": "lmg_mg42", "name": "Tempest-42", "cls": "LMG", "mode": "auto",
        "dmg": 27, "rpm": 1000, "mag": 100, "rel": 4.0, "ads": 0.36, "recV": 1.45, "recH": 0.72,
        "mob": 0.82, "rng": [30, 64], "vel": 790,
        "desc": "Blistering 1000 RPM buzzsaw machine gun melting chokepoints.",
        "col": "#272a2f", "acc": "#525760", "stock": "solid", "magStyle": "drum", "hand": "vented",
        "bLen": 0.42,
    },
    {
        "id": "lmg_holger", "name": "Rhein-26", "cls": "LMG", "mode": "auto",
        "dmg": 30, "rpm": 740, "mag": 75, "rel": 2.75, "ads": 0.28, "recV": 1.05, "recH": 0.42,
        "mob": 0.89, "rng": [30, 62], "vel": 760,
        "desc": "Agile drum-fed light support rifle handling almost like an AR.",
        "col": "#2c3038", "acc": "#4f5766", "stock": "skeleton", "magStyle": "drum", "hand": "vented",
        "bLen": 0.34,
    },

    # ================= SNIPER RIFLES (5) =================
    {
        "id": "sr_inter", "name": "Apex-M200", "cls": "Sniper", "mode": "bolt",
        "dmg": 105, "rpm": 48, "mag": 5, "rel": 2.75, "ads": 0.34, "recV": 4.2, "recH": 0.4,
        "mob": 0.87, "rng": [60, 140], "vel": 960,
        "desc": "Iconic bolt-action .408 precision rifle built for crisp one-shot kills.",
        "col": "#2d3138", "acc": "#5c636e", "stock": "skeleton", "magStyle": "straight", "hand": "heavy",
        "bLen": 0.52,
    },
    {
        "id": "sr_barrett", "name": "Goliath-.50", "cls": "Sniper", "mode": "semi",
        "dmg": 110, "rpm": 115, "mag": 5, "rel": 3.2, "ads": 0.42, "recV": 5.5, "recH": 0.9,
        "mob": 0.82, "rng": [65, 150], "vel": 990,
        "desc": "Semi-automatic anti-materiel .50 cal delivering thunderous follow-ups.",
        "col": "#272a2f", "acc": "#4f555e", "stock": "solid", "magStyle": "box", "hand": "heavy",
        "bLen": 0.56,
    },
    {
        "id": "sr_l96", "name": "Arctic-96", "cls": "Sniper", "mode": "bolt",
        "dmg": 102, "rpm": 52, "mag": 5, "rel": 2.65, "ads": 0.32, "recV": 3.8, "recH": 0.35,
        "mob": 0.89, "rng": [58, 135], "vel": 930,
        "desc": "Cold-weather precision bolt rifle favored by mobile quick-scopers.",
        "col": "#475743", "acc": "#262b25", "stock": "solid", "magStyle": "straight", "hand": "sleek",
        "bLen": 0.50,
    },
    {
        "id": "sr_ax50", "name": "Sovereign-50", "cls": "Sniper", "mode": "bolt",
        "dmg": 112, "rpm": 44, "mag": 5, "rel": 2.95, "ads": 0.36, "recV": 4.5, "recH": 0.45,
        "mob": 0.86, "rng": [65, 145], "vel": 1020,
        "desc": "Heavy-caliber bolt sniper with massive upper-torso lethal hitbox.",
        "col": "#31353d", "acc": "#6b7380", "stock": "skeleton", "magStyle": "box", "hand": "rail",
        "bLen": 0.54,
    },
    {
        "id": "sr_dragunov", "name": "Steppe-SVD", "cls": "Sniper", "mode": "semi",
        "dmg": 76, "rpm": 210, "mag": 10, "rel": 2.5, "ads": 0.31, "recV": 3.2, "recH": 0.6,
        "mob": 0.90, "rng": [54, 125], "vel": 860,
        "desc": "Semi-auto designated sniper rifle rewarding one-shot headshots and rapid follow-ups.",
        "col": "#3a342e", "acc": "#754e32", "stock": "skeleton", "magStyle": "curved", "hand": "wood",
        "bLen": 0.52,
    },

    # ================= MARKSMAN RIFLES (4) =================
    {
        "id": "mr_kar98", "name": "K98-Vanguard", "cls": "Marksman", "mode": "bolt",
        "dmg": 96, "rpm": 62, "mag": 5, "rel": 2.4, "ads": 0.24, "recV": 3.1, "recH": 0.3,
        "mob": 0.94, "rng": [44, 105], "vel": 850,
        "desc": "Snappy tactical bolt carbine prized for lightning-quick headshots.",
        "col": "#5c4632", "acc": "#2d3036", "stock": "solid", "magStyle": "straight", "hand": "wood",
        "bLen": 0.42,
    },
    {
        "id": "mr_mk14", "name": "EBR-14", "cls": "Marksman", "mode": "semi",
        "dmg": 58, "rpm": 320, "mag": 15, "rel": 2.3, "ads": 0.24, "recV": 2.1, "recH": 0.42,
        "mob": 0.93, "rng": [42, 95], "vel": 840,
        "desc": "Enhanced battle rifle delivering pinpoint two-tap eliminations.",
        "col": "#31363d", "acc": "#596370", "stock": "tactical", "magStyle": "straight", "hand": "rail",
        "bLen": 0.40,
    },
    {
        "id": "mr_spr208", "name": "Raptor-208", "cls": "Marksman", "mode": "bolt",
        "dmg": 98, "rpm": 60, "mag": 5, "rel": 2.25, "ads": 0.23, "recV": 3.0, "recH": 0.28,
        "mob": 0.95, "rng": [48, 110], "vel": 890,
        "desc": "Modern ultra-fast marksman bolt rifle dominating mid-range peaks.",
        "col": "#2c3037", "acc": "#7a6e58", "stock": "tactical", "magStyle": "straight", "hand": "rail",
        "bLen": 0.42,
    },
    {
        "id": "mr_vss", "name": "Shadow-VSS", "cls": "Marksman", "mode": "auto",
        "dmg": 44, "rpm": 580, "mag": 15, "rel": 2.0, "ads": 0.22, "recV": 1.4, "recH": 0.4,
        "mob": 0.95, "rng": [34, 72], "vel": 580,
        "desc": "Integrally suppressed tactical sniper-DMR with full-auto capability.",
        "col": "#2a2d32", "acc": "#5e4430", "stock": "skeleton", "magStyle": "straight", "hand": "sleek",
        "bLen": 0.38,
    },

    # ================= HANDGUNS (5) =================
    {
        "id": "hg_m1911", "name": "Sentinel .45", "cls": "Handgun", "mode": "semi",
        "dmg": 42, "rpm": 400, "mag": 8, "rel": 1.45, "ads": 0.14, "recV": 1.6, "recH": 0.35,
        "mob": 1.05, "rng": [12, 30], "vel": 335,
        "desc": "Classic hard-hitting .45 tactical sidearm with crisp trigger break.",
        "col": "#2a2d33", "acc": "#5e4b3c", "stock": "none", "magStyle": "pistol", "hand": "sleek",
        "bLen": 0.14,
    },
    {
        "id": "hg_deagle", "name": "Titan .50", "cls": "Handgun", "mode": "semi",
        "dmg": 68, "rpm": 230, "mag": 7, "rel": 1.75, "ads": 0.18, "recV": 3.4, "recH": 0.6,
        "mob": 1.01, "rng": [20, 46], "vel": 450,
        "desc": "Hand cannon firing .50 magnum rounds capable of one-shot headshots.",
        "col": "#7d838c", "acc": "#2b2e33", "stock": "none", "magStyle": "pistol", "hand": "heavy",
        "bLen": 0.18,
    },
    {
        "id": "hg_g18", "name": "Viper-18", "cls": "Handgun", "mode": "auto",
        "dmg": 22, "rpm": 1020, "mag": 20, "rel": 1.6, "ads": 0.15, "recV": 1.45, "recH": 0.7,
        "mob": 1.04, "rng": [9, 22], "vel": 345,
        "desc": "Full-auto machine pistol shredding anyone rushing your flank.",
        "col": "#2b2e34", "acc": "#4d5460", "stock": "none", "magStyle": "pistol", "hand": "sleek",
        "bLen": 0.13,
    },
    {
        "id": "hg_revolver", "name": "Python .357", "cls": "Handgun", "mode": "semi",
        "dmg": 64, "rpm": 220, "mag": 6, "rel": 2.0, "ads": 0.17, "recV": 3.1, "recH": 0.5,
        "mob": 1.02, "rng": [18, 44], "vel": 430,
        "desc": "Heavy double-action magnum revolver rewarding calm precision.",
        "col": "#69707a", "acc": "#5c422e", "stock": "none", "magStyle": "drum", "hand": "sleek",
        "bLen": 0.17,
    },
    {
        "id": "hg_93r", "name": "Raffica-93", "cls": "Handgun", "mode": "burst",
        "dmg": 28, "rpm": 920, "mag": 18, "rel": 1.55, "ads": 0.15, "recV": 1.3, "recH": 0.42,
        "mob": 1.04, "rng": [14, 30], "vel": 365,
        "desc": "3-round burst tactical pistol capable of swift close-range takedowns.",
        "col": "#2a2e36", "acc": "#505763", "stock": "none", "magStyle": "pistol", "hand": "sleek",
        "bLen": 0.15,
    },

    # ================= LAUNCHERS (2) =================
    {
        "id": "ln_rpg7", "name": "Valkyrie-RPG", "cls": "Launcher", "mode": "semi",
        "dmg": 135, "rpm": 32, "mag": 1, "rel": 2.8, "ads": 0.34, "recV": 4.5, "recH": 0.8,
        "mob": 0.84, "rng": [40, 100], "vel": 52, "blast": 5.2,
        "desc": "Unguided high-explosive rocket launcher clearing entrenched zones.",
        "col": "#4a5440", "acc": "#705236", "stock": "solid", "magStyle": "rocket", "hand": "heavy",
        "bLen": 0.56,
    },
    {
        "id": "ln_m32", "name": "Thunder-M32", "cls": "Launcher", "mode": "semi",
        "dmg": 105, "rpm": 140, "mag": 6, "rel": 3.6, "ads": 0.32, "recV": 3.4, "recH": 0.75,
        "mob": 0.86, "rng": [28, 70], "vel": 42, "blast": 4.0,
        "desc": "6-round rotary 40mm grenade launcher saturating objectives.",
        "col": "#2c3037", "acc": "#575f6b", "stock": "tactical", "magStyle": "drum", "hand": "heavy",
        "bLen": 0.34,
    },
]


# ---------------------------------------------------------------------------
# Ballistic & Stat Math (100% matched with src/game/gunsmith.ts)
# ---------------------------------------------------------------------------

def js_round(val: float) -> int:
    """Round half towards +infinity for non-negative numbers, matching JS Math.round."""
    return int(math.floor(val + 0.5))


def burst_delay_ms(weapon_class: str) -> float:
    return 75.0 if weapon_class == "Handgun" else 65.0


def falloff_factor(dist: float, start: float, end: float, min_ratio: float) -> float:
    if dist <= start:
        return 1.0
    if dist >= end:
        return min_ratio
    t = (dist - start) / max(0.01, end - start)
    return 1.0 - t * (1.0 - min_ratio)


def firing_time_ms(shots: int, rpm: float, fire_mode: str, weapon_class: str) -> float:
    if shots <= 1:
        return 0.0
    base = (shots - 1) * (60000.0 / rpm)
    if fire_mode == "burst":
        bursts = (shots - 1) // 3
        base += bursts * burst_delay_ms(weapon_class)
    return base


def compute_ttk_curve(w: dict[str, Any]) -> list[dict[str, Any]]:
    """Compute exact 0m..80m (step 5m) chest & headshot TTK and damage curve."""
    curve: list[dict[str, Any]] = []
    dmg = w["damage"]
    hs_mult = w["headshotMult"]
    start = w["rangeFalloffStart"]
    end = w["rangeFalloffEnd"]
    min_ratio = w["minDamageRatio"]
    rpm = w["rpm"]
    pellets = w["pellets"]
    ads_spread = w["adsSpread"]
    vel = max(10.0, w["muzzleVelocity"])
    fire_mode = w["fireMode"]
    w_class = w["weaponClass"]

    for d in DISTANCES:
        fo = falloff_factor(d, start, end, min_ratio)
        per_pellet_body = max(1, js_round(dmg * fo))
        per_pellet_head = max(1, js_round(dmg * fo * hs_mult))

        if pellets <= 1:
            body_dmg = per_pellet_body
            head_dmg = per_pellet_head
        else:
            half_spread_m = d * math.tan(math.radians(ads_spread) * 0.5)
            if half_spread_m <= 0.34:
                body_frac = 1.0
            else:
                body_frac = min(1.0, (0.34 / half_spread_m) * min(1.0, 0.72 / half_spread_m))
            eff_pellets = max(1.0, pellets * body_frac)
            body_dmg = max(1, js_round(per_pellet_body * eff_pellets))

            if half_spread_m <= 0.23:
                head_frac = 1.0
            else:
                head_frac = min(1.0, (0.23 / half_spread_m) ** 2)
            head_dmg = max(body_dmg, js_round(body_dmg * (1.0 + (hs_mult - 1.0) * head_frac)))

        shots_body = math.ceil(100.0 / max(1, body_dmg))
        shots_head = math.ceil(100.0 / max(1, head_dmg))
        travel_ms = (d / vel) * 1000.0 if d > 0 else 0.0

        body_ms = js_round(firing_time_ms(shots_body, rpm, fire_mode, w_class) + travel_ms)
        head_ms = js_round(firing_time_ms(shots_head, rpm, fire_mode, w_class) + travel_ms)

        curve.append({
            "dist": d,
            "bodyMs": body_ms,
            "headMs": head_ms,
            "bodyDmg": body_dmg,
            "headDmg": head_dmg,
        })
    return curve


def compute_dps(w: dict[str, Any]) -> tuple[int, int]:
    """Compute close-range and long-range effective DPS."""
    rpm = w["rpm"]
    if w["fireMode"] == "burst":
        # 3-round burst cycle: 3 shot intervals + inter-burst pause
        cycle_sec = (3.0 * (60.0 / rpm)) + (burst_delay_ms(w["weaponClass"]) / 1000.0)
        shots_per_sec = 3.0 / cycle_sec
    else:
        shots_per_sec = rpm / 60.0

    pellets = w["pellets"]
    dmg_close = w["damage"] * pellets
    eff_long_pellets = 1.0 if pellets == 1 else max(1.0, pellets * 0.25)
    dmg_long = w["damage"] * w["minDamageRatio"] * eff_long_pellets

    return js_round(dmg_close * shots_per_sec), js_round(dmg_long * shots_per_sec)


def compute_sprint_to_fire_ms(cls: str, ads_time: float, mobility: float, barrel_len: float) -> int:
    """Compute class-grounded sprint-to-fire time in milliseconds."""
    base_map = {
        "Handgun": 88.0,
        "SMG": 118.0,
        "Shotgun": 158.0,
        "AR": 168.0,
        "Marksman": 192.0,
        "LMG": 265.0,
        "Sniper": 272.0,
        "Launcher": 302.0,
    }
    base = base_map[cls]
    # Weight adjustments: heavier ADS / lower mobility / longer barrels slightly raise STF
    ads_delta = (ads_time - 0.22) * 140.0
    mob_delta = (0.95 - mobility) * 120.0
    bar_delta = (barrel_len - 0.30) * 45.0
    raw = base + ads_delta * 0.55 + mob_delta * 0.45 + bar_delta * 0.35

    clamps = {
        "Handgun": (75, 115),
        "SMG": (100, 138),
        "Shotgun": (140, 190),
        "AR": (148, 200),
        "Marksman": (170, 220),
        "LMG": (235, 320),
        "Sniper": (235, 340),
        "Launcher": (285, 330),
    }
    lo, hi = clamps[cls]
    return int(max(lo, min(hi, js_round(raw))))


def generate_recoil_pattern(weapon_id: str, rec_v: float, rec_h: float, weapon_class: str) -> list[dict[str, Any]]:
    """
    Generate a deterministic 20-shot cumulative 2D recoil pattern [{shot, x, y}].
    x: cumulative horizontal kick (degrees, negative=left, positive=right)
    y: cumulative vertical kick (degrees, upward positive)
    """
    archetype = RECOIL_ARCHETYPES.get(weapon_id, "steady_right")
    digest = hashlib.sha256(weapon_id.encode("utf-8")).digest()

    def det_unit(idx: int) -> float:
        # Deterministic float in [-1, 1] from sha256 bytes
        b = digest[idx % len(digest)]
        b2 = digest[(idx * 7 + 3) % len(digest)]
        val = ((b << 8) | b2) / 65535.0
        return val * 2.0 - 1.0

    # Slight bias direction per gun so guns feel unique
    dir_sign = 1.0 if (digest[0] % 2 == 0) else -1.0
    if archetype in ("steady_right", "ak_s_curve"):
        dir_sign = 1.0

    points: list[dict[str, Any]] = []
    cum_x = 0.0
    cum_y = 0.0

    for shot in range(1, 21):
        t = (shot - 1) / 19.0
        jitter_x = det_unit(shot * 3) * 0.16
        jitter_y = det_unit(shot * 5 + 1) * 0.08

        # Vertical kick envelope (first-shot kick slightly sharper, settles on sustained fire)
        if archetype == "single_kick":
            v_scale = 1.05 + 0.05 * det_unit(shot)
        elif archetype == "burst_triad":
            # 3-shot burst grouping with slight reset between bursts
            pos_in_burst = (shot - 1) % 3
            v_scale = [0.85, 1.05, 1.15][pos_in_burst] * (1.0 - 0.15 * t)
        elif archetype == "laser_tight":
            v_scale = 0.92 * (1.0 - 0.18 * t)
        elif archetype == "rapid_vertical":
            v_scale = 1.08 * (1.0 - 0.12 * t)
        else:
            first_shot_kick = 1.18 if shot == 1 else (1.06 if shot == 2 else 1.0)
            v_scale = first_shot_kick * (1.0 - 0.22 * t)

        # Horizontal drift signature
        if archetype == "ak_s_curve":
            # Classic pull right -> hook left -> recover right
            if shot <= 6:
                h_curve = 0.85 * dir_sign
            elif shot <= 13:
                h_curve = -1.05 * dir_sign
            else:
                h_curve = 0.90 * dir_sign
        elif archetype == "steady_right":
            h_curve = (0.55 if shot <= 10 else -0.32) * dir_sign
        elif archetype == "figure_eight":
            h_curve = math.sin(shot * 0.62) * 1.15 * dir_sign
        elif archetype == "laser_tight":
            h_curve = math.sin(shot * 0.45) * 0.35 * dir_sign
        elif archetype == "burst_triad":
            pos_in_burst = (shot - 1) % 3
            h_curve = (0.35 + 0.25 * pos_in_burst) * dir_sign * (1.0 if (shot // 3) % 2 == 0 else -0.65)
        elif archetype == "cqb_flutter":
            h_curve = math.sin(shot * 0.95) * 0.85 * dir_sign + 0.22 * dir_sign
        elif archetype == "rapid_vertical":
            h_curve = math.sin(shot * 1.1) * 0.55 * dir_sign + 0.15 * dir_sign
        elif archetype == "heavy_climb":
            h_curve = (0.45 if shot % 2 == 1 else -0.25) * dir_sign
        else:  # single_kick
            h_curve = 0.35 * det_unit(shot * 2) * dir_sign

        step_y = max(0.08, rec_v * v_scale * (1.0 + jitter_y))
        step_x = rec_h * (h_curve + jitter_x)

        # Normalize visual scale for single-shot heavy classes so 20-shot cumulative plot stays legible
        if weapon_class in ("Sniper", "Shotgun", "Launcher") and archetype == "single_kick":
            step_y *= 0.65

        cum_x += step_x
        cum_y += step_y

        points.append({
            "shot": shot,
            "x": round(cum_x, 3),
            "y": round(cum_y, 3),
        })

    return points


# ---------------------------------------------------------------------------
# Seed -> WeaponDef Builder
# ---------------------------------------------------------------------------

def build_initial_weapon(seed: dict[str, Any]) -> dict[str, Any]:
    cls = seed["cls"]
    is_sniper = cls == "Sniper"
    is_marksman = cls == "Marksman"
    is_shotgun = cls == "Shotgun"
    is_handgun = cls == "Handgun"
    is_launcher = cls == "Launcher"
    is_lmg = cls == "LMG"
    is_smg = cls == "SMG"
    is_ar = cls == "AR"

    b_l, b_h, b_w, default_bar = BODY_DIMS[cls]
    barrel_len = seed.get("bLen", default_bar)
    pellets = seed.get("pellets", 1)

    hs_mult = (
        1.8 if is_sniper else
        1.6 if is_marksman else
        1.25 if is_shotgun else
        1.0 if is_launcher else
        1.45
    )
    min_ratio = (
        0.88 if is_sniper else
        0.35 if is_shotgun else
        0.52 if is_smg else
        0.74 if is_lmg else
        0.78 if is_launcher else
        0.50 if is_handgun else
        0.68
    )
    ads_zoom = (
        26 if is_sniper else
        46 if is_marksman else
        54 if is_launcher else
        56 if is_lmg else
        58 if is_ar else
        64
    )
    hip_spread = (
        4.6 if (is_shotgun and pellets > 1) else
        2.6 if (is_shotgun and pellets == 1) else
        5.2 if is_sniper else
        3.2 if is_lmg else
        1.5 if is_smg else
        1.4 if is_handgun else
        2.3
    )
    ads_spread = (
        3.1 if (is_shotgun and pellets > 1) else
        0.28 if (is_shotgun and pellets == 1) else
        0.06 if is_sniper else
        0.14 if is_marksman else
        0.40 if is_launcher else
        0.35
    )
    reserve_mags = 3 if is_launcher else 5 if is_sniper else 3 if is_lmg else 4
    barrel_rad = 0.045 if is_launcher else 0.017 if is_shotgun else 0.015 if is_sniper else 0.012

    w: dict[str, Any] = {
        "id": seed["id"],
        "name": seed["name"],
        "weaponClass": cls,
        "fireMode": seed["mode"],
        "damage": seed["dmg"],
        "headshotMult": hs_mult,
        "rangeFalloffStart": seed["rng"][0],
        "rangeFalloffEnd": seed["rng"][1],
        "minDamageRatio": min_ratio,
        "rpm": seed["rpm"],
        "magSize": seed["mag"],
        "reserveMags": reserve_mags,
        "reloadTime": seed["rel"],
        "adsTime": seed["ads"],
        "adsZoomFov": ads_zoom,
        "recoilVertical": seed["recV"],
        "recoilHorizontal": seed["recH"],
        "hipSpread": hip_spread,
        "adsSpread": ads_spread,
        "mobility": seed["mob"],
        "muzzleVelocity": seed["vel"],
        "pellets": pellets,
        "description": seed["desc"],
        "geometry": {
            "bodyLength": b_l,
            "bodyHeight": b_h,
            "bodyWidth": b_w,
            "barrelLength": barrel_len,
            "barrelRadius": barrel_rad,
            "stockStyle": seed.get("stock", "tactical"),
            "magStyle": seed.get("magStyle", "curved"),
            "handguardStyle": seed.get("hand", "rail"),
            "primaryColor": seed["col"],
            "accentColor": seed["acc"],
            "metalColor": "#484f59",
        },
        "sprintToFireMs": compute_sprint_to_fire_ms(cls, seed["ads"], seed["mob"], barrel_len),
        "unlockLevel": UNLOCK_LEVELS[seed["id"]],
        "featured": seed["id"] in HERO_WEAPONS,
    }
    if "blast" in seed:
        w["blastRadius"] = seed["blast"]

    refresh_derived(w)
    return w


def refresh_derived(w: dict[str, Any]) -> None:
    """Recompute sprintToFireMs, ttkByDistance, dpsClose, dpsLong, recoilPattern."""
    w["sprintToFireMs"] = compute_sprint_to_fire_ms(
        w["weaponClass"], w["adsTime"], w["mobility"], w["geometry"]["barrelLength"]
    )
    w["ttkByDistance"] = compute_ttk_curve(w)
    dps_c, dps_l = compute_dps(w)
    w["dpsClose"] = dps_c
    w["dpsLong"] = dps_l
    w["recoilPattern"] = generate_recoil_pattern(
        w["id"], w["recoilVertical"], w["recoilHorizontal"], w["weaponClass"]
    )


def ttk_at(w: dict[str, Any], dist: int, head: bool = False) -> int:
    idx = dist // 5
    pt = w["ttkByDistance"][idx]
    return pt["headMs"] if head else pt["bodyMs"]


# ---------------------------------------------------------------------------
# Outlier Detection & Automatic Balance Smoother
# ---------------------------------------------------------------------------

def detect_outliers(weapons: list[dict[str, Any]]) -> dict[str, list[str]]:
    """
    Audit all 40 weapons against AAA class balance invariants.
    Returns mapping of weapon_id -> list of violation descriptions.
    """
    issues: dict[str, list[str]] = {}

    def flag(wid: str, msg: str) -> None:
        issues.setdefault(wid, []).append(msg)

    ars = [w for w in weapons if w["weaponClass"] == "AR"]
    ar_min_10m = min(ttk_at(w, 10) for w in ars)
    ar_avg_35m = sum(ttk_at(w, 35) for w in ars) / len(ars)

    for w in weapons:
        wid = w["id"]
        cls = w["weaponClass"]
        mode = w["fireMode"]
        close_ms = ttk_at(w, 0)
        head_0 = ttk_at(w, 0, head=True)
        ms_10 = ttk_at(w, 10)
        ms_35 = ttk_at(w, 35)
        ms_60 = ttk_at(w, 60)

        # Global safety rule: no full-auto weapon sub-140ms close chest TTK
        if mode == "auto" and close_ms < 140:
            flag(wid, f"Full-auto close TTK {close_ms}ms < 140ms floor")

        if cls == "AR":
            if close_ms < 210 or close_ms > 310:
                flag(wid, f"AR close TTK {close_ms}ms outside [210, 310]ms")
            if w["rangeFalloffStart"] < 20:
                flag(wid, f"AR falloff start {w['rangeFalloffStart']}m too short")

        elif cls == "SMG":
            if close_ms < 150 or close_ms > 208:
                flag(wid, f"SMG close TTK {close_ms}ms outside [150, 208]ms")
            if ms_10 >= ar_min_10m:
                flag(wid, f"SMG 10m TTK {ms_10}ms does not beat fastest AR ({ar_min_10m}ms)")
            if ms_35 <= ar_avg_35m + 20:
                flag(wid, f"SMG 35m TTK {ms_35}ms too strong vs AR avg ({ar_avg_35m:.0f}ms)")
            if w["rangeFalloffStart"] > 17:
                flag(wid, f"SMG falloff start {w['rangeFalloffStart']}m encroaches on AR range")

        elif cls == "Shotgun":
            if mode == "auto":
                if close_ms < 170 or close_ms > 260:
                    flag(wid, f"Auto-shotgun close TTK {close_ms}ms outside [170, 260]ms")
            else:
                if close_ms > 0:
                    flag(wid, f"Pump/DB/Slug shotgun fails close 1-shot chest ({close_ms}ms)")
                if ms_35 < 900 and w["pellets"] > 1:
                    flag(wid, f"Buckshot shotgun too lethal at 35m ({ms_35}ms)")

        elif cls == "LMG":
            if close_ms < 210 or close_ms > 275:
                flag(wid, f"LMG close TTK {close_ms}ms outside [210, 275]ms")
            if w["adsTime"] < 0.285:
                flag(wid, f"LMG ADS {w['adsTime']:.2f}s too fast (needs >= 0.29s)")
            if w["sprintToFireMs"] < 230:
                flag(wid, f"LMG STF {w['sprintToFireMs']}ms too fast (needs >= 230ms)")

        elif cls == "Sniper":
            if wid == "sr_dragunov":
                # Semi-auto SVD: 1-shot head across 0..60m+, 2-shot chest
                if head_0 > 0 or ttk_at(w, 60, head=True) > 120:
                    flag(wid, f"SVD fails clean 1-shot headshot at 60m")
                if close_ms < 250:
                    flag(wid, f"SVD chest TTK {close_ms}ms too fast for semi-auto sniper")
            else:
                # Heavy / Bolt Snipers: 1-shot chest & head cleanly across 0..60m+
                if close_ms > 0:
                    flag(wid, f"Sniper fails 1-shot chest at 0m ({close_ms}ms)")
                if w["ttkByDistance"][12]["bodyDmg"] < 100:  # 60m
                    flag(wid, f"Sniper body dmg drops below 100 at 60m ({w['ttkByDistance'][12]['bodyDmg']})")
                if head_0 > 0:
                    flag(wid, f"Sniper fails 1-shot head at 0m")

        elif cls == "Marksman":
            if mode == "bolt":
                if head_0 > 0 or w["ttkByDistance"][12]["headDmg"] < 100:
                    flag(wid, "Bolt marksman fails clean 1-shot headshot at 60m")
            elif mode == "semi":
                if close_ms < 195 or close_ms > 250:
                    flag(wid, f"Semi marksman close TTK {close_ms}ms outside [195, 250]ms")
                if head_0 > 0:
                    flag(wid, f"Semi marksman should 1-shot head close (headDmg={w['ttkByDistance'][0]['headDmg']})")
            elif mode == "auto":
                if close_ms < 215 or close_ms > 265:
                    flag(wid, f"Auto marksman close TTK {close_ms}ms outside [215, 265]ms")

        elif cls == "Handgun":
            if mode == "auto" and close_ms < 220:
                flag(wid, f"Auto handgun close TTK {close_ms}ms outguns SMGs")
            if mode == "burst" and close_ms < 245:
                flag(wid, f"Burst handgun close TTK {close_ms}ms too fast for sidearm")
            if wid in ("hg_deagle", "hg_revolver") and head_0 > 0:
                flag(wid, f"Magnum handgun fails 1-shot headshot close (headDmg={w['ttkByDistance'][0]['headDmg']})")
            if w["rangeFalloffStart"] > 20:
                flag(wid, f"Handgun range start {w['rangeFalloffStart']}m too long")

        elif cls == "Launcher":
            if close_ms > 0:
                flag(wid, "Launcher fails direct-impact 1-shot")
            if w["adsTime"] < 0.32 or w["sprintToFireMs"] < 285:
                flag(wid, "Launcher handling too snappy")
            if w["rpm"] > 120 and w["magSize"] > 1:
                flag(wid, f"Rotary launcher RPM {w['rpm']} too high (spam risk)")

    return issues


def smooth_outliers(weapons: list[dict[str, Any]]) -> list[str]:
    """
    Automatically smooth detected outliers into balanced class envelopes while
    preserving each weapon's distinct tactical identity.
    Returns a log of applied adjustments.
    """
    adjustments: list[str] = []

    for w in weapons:
        wid = w["id"]
        cls = w["weaponClass"]
        mode = w["fireMode"]

        # --- AR Smoothing (210-310ms close chest TTK) ---
        if cls == "AR":
            close_ms = ttk_at(w, 0)
            if mode == "burst":
                # Tune 3-round bursts so pure chest = 4 shots (inside 210-310ms),
                # while 1 headshot inside burst yields a lethal 1-burst kill!
                if close_ms < 210:
                    old_dmg, old_rpm = w["damage"], w["rpm"]
                    w["damage"] = 33 if wid == "ar_m16_legacy" else 31
                    w["rpm"] = 780 if wid == "ar_m16_legacy" else 830
                    w["headshotMult"] = 1.50
                    adjustments.append(
                        f"{wid}: burst smoothed dmg {old_dmg}->{w['damage']}, rpm {old_rpm}->{w['rpm']} (1-burst w/ HS, balanced chest TTK)"
                    )
            elif close_ms < 210:
                # 3-shot heavy ARs (Kestrel-47, Scarab-H): dial RPM into clean 215-228ms pocket
                old_rpm = w["rpm"]
                shots = math.ceil(100.0 / w["damage"])
                target_ms = 216.0 if wid == "ar_kestrel47" else 224.0
                w["rpm"] = js_round(((shots - 1) * 60000.0) / target_ms / 5.0) * 5
                adjustments.append(f"{wid}: AR close TTK {close_ms}ms<210 -> rpm {old_rpm}->{w['rpm']}")
            elif close_ms > 310:
                old_rpm = w["rpm"]
                shots = math.ceil(100.0 / w["damage"])
                w["rpm"] = js_round(((shots - 1) * 60000.0) / 295.0 / 5.0) * 5
                adjustments.append(f"{wid}: AR close TTK {close_ms}ms>310 -> rpm {old_rpm}->{w['rpm']}")

            if wid == "ar_honey_s":
                # Keep CQB AR just above 210ms while shorter range than mid-lane ARs
                w["rangeFalloffStart"] = 21
                w["rangeFalloffEnd"] = 45
            refresh_derived(w)

        # --- SMG Smoothing (165-205ms close TTK, beat ARs <=14m, lose >30m) ---
        elif cls == "SMG":
            old_dmg, old_rpm = w["damage"], w["rpm"]
            old_rng = (w["rangeFalloffStart"], w["rangeFalloffEnd"])

            # Ensure Vector hits 4-shot close breakpoint (25 dmg * 4 = 100) for true CQB shredder identity
            if wid == "smg_vector_k" and w["damage"] < 25:
                w["damage"] = 25
                w["rangeFalloffStart"] = 11
                w["rangeFalloffEnd"] = 24
                w["minDamageRatio"] = 0.46
            elif wid == "smg_mp5_k":
                w["damage"] = 29
                w["rpm"] = 915
                w["rangeFalloffStart"] = 14
                w["rangeFalloffEnd"] = 30
                w["minDamageRatio"] = 0.49
            elif wid == "smg_ump45":
                w["damage"] = 35
                w["rpm"] = 605
                w["rangeFalloffStart"] = 16
                w["rangeFalloffEnd"] = 33
                w["minDamageRatio"] = 0.50
            elif wid == "smg_p90_pdw":
                w["damage"] = 25
                w["rpm"] = 910
                w["rangeFalloffStart"] = 14
                w["rangeFalloffEnd"] = 31
                w["minDamageRatio"] = 0.48
            elif wid == "smg_mp7_pdw":
                w["damage"] = 26
                w["rpm"] = 975
                w["rangeFalloffStart"] = 13
                w["rangeFalloffEnd"] = 29
                w["minDamageRatio"] = 0.48
            elif wid == "smg_ak74u":
                w["damage"] = 34
                w["rpm"] = 630
                w["headshotMult"] = 1.48
                w["rangeFalloffStart"] = 15
                w["rangeFalloffEnd"] = 32
                w["minDamageRatio"] = 0.50
            elif wid == "smg_ppsh":
                w["damage"] = 26
                w["rpm"] = 955
                w["rangeFalloffStart"] = 12
                w["rangeFalloffEnd"] = 28
                w["minDamageRatio"] = 0.47

            if (w["damage"], w["rpm"]) != (old_dmg, old_rpm) or (w["rangeFalloffStart"], w["rangeFalloffEnd"]) != old_rng:
                adjustments.append(
                    f"{wid}: SMG tuned dmg {old_dmg}->{w['damage']}, rpm {old_rpm}->{w['rpm']}, "
                    f"rng {list(old_rng)}->[{w['rangeFalloffStart']},{w['rangeFalloffEnd']}], minRatio={w['minDamageRatio']}"
                )
            refresh_derived(w)

        # --- Shotgun Smoothing ---
        elif cls == "Shotgun":
            if wid == "sg_ksg" and w["damage"] < 100:
                old_dmg = w["damage"]
                w["damage"] = 104
                w["headshotMult"] = 1.45
                w["rangeFalloffStart"] = 14
                w["rangeFalloffEnd"] = 32
                w["minDamageRatio"] = 0.45
                adjustments.append(f"{wid}: slug shotgun close dmg {old_dmg}->104 for crisp close 1-shot")
            elif wid == "sg_aa12":
                old_dmg = w["damage"]
                w["damage"] = 13
                w["rangeFalloffStart"] = 6
                w["rangeFalloffEnd"] = 15
                w["minDamageRatio"] = 0.32
                adjustments.append(f"{wid}: auto-shotgun close dmg {old_dmg}->13 (2-shot 214ms)")
            refresh_derived(w)

        # --- LMG Smoothing (215-265ms TTK, heavy ADS >=0.29s & STF >=235ms) ---
        elif cls == "LMG":
            close_ms = ttk_at(w, 0)
            if wid == "lmg_pkm":
                old_dmg, old_rpm = w["damage"], w["rpm"]
                w["damage"] = 36
                w["rpm"] = 555
                w["adsTime"] = 0.37
                adjustments.append(f"{wid}: LMG outlier ({close_ms}ms) -> dmg {old_dmg}->36, rpm {old_rpm}->555 (216ms)")
            elif wid == "lmg_mg42":
                old_dmg = w["damage"]
                w["damage"] = 24  # Keeps iconic 1000 RPM buzzsaw at 5-shot 240ms
                w["adsTime"] = 0.37
                adjustments.append(f"{wid}: LMG outlier ({close_ms}ms) -> dmg {old_dmg}->24 @ 1000 RPM (240ms)")
            elif wid == "lmg_holger":
                if w["adsTime"] < 0.29:
                    old_ads = w["adsTime"]
                    w["adsTime"] = 0.295
                    adjustments.append(f"{wid}: LMG ADS {old_ads}->{w['adsTime']}s for class weight")
            refresh_derived(w)

        # --- Sniper Smoothing (clean 1-shot chest/head across 0-80m) ---
        elif cls == "Sniper":
            if wid == "sr_dragunov":
                old_hs = w["headshotMult"]
                w["headshotMult"] = 1.85
                w["minDamageRatio"] = 0.85
                adjustments.append(f"{wid}: SVD headshotMult {old_hs}->1.85 (1-shot head across 0-80m)")
            else:
                if w["damage"] < 104:
                    old_dmg = w["damage"]
                    w["damage"] = 104
                    adjustments.append(f"{wid}: sniper dmg {old_dmg}->104 for clean 1-shot chest past 60m")
                w["minDamageRatio"] = max(w["minDamageRatio"], 0.88)
            refresh_derived(w)

        # --- Marksman Smoothing ---
        elif cls == "Marksman":
            if wid == "mr_mk14":
                old_rpm, old_hs = w["rpm"], w["headshotMult"]
                w["rpm"] = 295
                w["headshotMult"] = 1.75
                adjustments.append(f"{wid}: EBR-14 rpm {old_rpm}->295 (203ms 2-tap), hsMult {old_hs}->1.75 (1-shot HS)")
            elif wid == "mr_vss":
                old_rpm = w["rpm"]
                w["rpm"] = 515
                w["headshotMult"] = 1.55
                adjustments.append(f"{wid}: VSS auto DMR rpm {old_rpm}->515 (233ms 3-shot)")
            elif wid in ("mr_kar98", "mr_spr208"):
                old_hs = w["headshotMult"]
                w["headshotMult"] = 1.70
                w["minDamageRatio"] = 0.72
                adjustments.append(f"{wid}: bolt marksman hsMult {old_hs}->1.70 (1-shot HS past 60m)")
            refresh_derived(w)

        # --- Handgun Smoothing ---
        elif cls == "Handgun":
            if wid == "hg_deagle":
                w["headshotMult"] = 1.60
                adjustments.append(f"{wid}: magnum hsMult->1.60 (clean 1-shot HS)")
            elif wid == "hg_revolver":
                w["headshotMult"] = 1.65
                adjustments.append(f"{wid}: magnum hsMult->1.65 (clean 1-shot HS)")
            elif wid == "hg_93r":
                old_rpm = w["rpm"]
                w["rpm"] = 840
                adjustments.append(f"{wid}: burst pistol rpm {old_rpm}->840 (balanced secondary TTK)")
            refresh_derived(w)

        # --- Launcher Smoothing ---
        elif cls == "Launcher":
            if wid == "ln_m32":
                old_rpm, old_ads = w["rpm"], w["adsTime"]
                w["rpm"] = 110
                w["adsTime"] = 0.34
                w["blastRadius"] = 3.8
                adjustments.append(f"{wid}: rotary launcher rpm {old_rpm}->110, ads {old_ads}->0.34s, blast->3.8m")
            elif wid == "ln_rpg7":
                w["adsTime"] = 0.35
            refresh_derived(w)

    return adjustments


# ---------------------------------------------------------------------------
# Audit Reporting & Main Runner
# ---------------------------------------------------------------------------

def print_audit_table(title: str, weapons: list[dict[str, Any]], issues: dict[str, list[str]]) -> None:
    print(f"\n{'=' * 116}")
    print(f" {title}")
    print(f"{'=' * 116}")
    header = (
        f"{'ID':<16} {'CLS':<9} {'MODE':<5} {'LVL':>3} {'DMG':>4} {'RPM':>4} "
        f"{'TTK0':>5} {'TTK10':>5} {'TTK35':>5} {'HS0':>4} {'ADS':>5} {'STF':>4} "
        f"{'VEL':>4} {'DPSC':>4} {'STATUS'}"
    )
    print(header)
    print("-" * 116)
    for w in weapons:
        wid = w["id"]
        flags = issues.get(wid, [])
        status = "OK" if not flags else "FLAG: " + "; ".join(flags)
        star = "*" if w.get("featured") else " "
        print(
            f"{star}{wid:<15} {w['weaponClass']:<9} {w['fireMode']:<5} {w['unlockLevel']:>3} "
            f"{w['damage']:>4} {w['rpm']:>4} "
            f"{ttk_at(w, 0):>5} {ttk_at(w, 10):>5} {ttk_at(w, 35):>5} {ttk_at(w, 0, True):>4} "
            f"{w['adsTime']:>5.2f} {w['sprintToFireMs']:>4} {w['muzzleVelocity']:>4} {w['dpsClose']:>4} "
            f"{status}"
        )


def print_class_summary(weapons: list[dict[str, Any]]) -> None:
    print(f"\n{'=' * 96}")
    print(" CLASS BALANCE SUMMARY (AFTER SMOOTHING)")
    print(f"{'=' * 96}")
    print(f"{'CLASS':<10} {'CNT':>3} {'TTK 0m (min-max)':>18} {'AVG 10m':>8} {'AVG 35m':>8} {'AVG ADS':>8} {'AVG STF':>8}")
    print("-" * 96)
    order = ["AR", "SMG", "Shotgun", "LMG", "Sniper", "Marksman", "Handgun", "Launcher"]
    for cls in order:
        group = [w for w in weapons if w["weaponClass"] == cls]
        t0 = [ttk_at(w, 0) for w in group]
        t10 = sum(ttk_at(w, 10) for w in group) / len(group)
        t35 = sum(ttk_at(w, 35) for w in group) / len(group)
        ads = sum(w["adsTime"] for w in group) / len(group)
        stf = sum(w["sprintToFireMs"] for w in group) / len(group)
        print(
            f"{cls:<10} {len(group):>3} {f'{min(t0)}-{max(t0)}ms':>18} "
            f"{t10:>7.0f}ms {t35:>7.0f}ms {ads*1000:>6.0f}ms {stf:>6.0f}ms"
        )


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    out_path = repo_root / "src" / "data" / "weapons.json"

    assert len(RAW_SEEDS) == 40, f"Expected 40 curated weapons, got {len(RAW_SEEDS)}"
    assert len({s["id"] for s in RAW_SEEDS}) == 40, "Duplicate weapon IDs detected"
    assert len({s["name"] for s in RAW_SEEDS}) == 40, "Duplicate weapon names detected"

    weapons = [build_initial_weapon(seed) for seed in RAW_SEEDS]

    # 1. BEFORE audit
    before_issues = detect_outliers(weapons)
    print_audit_table(
        f"BEFORE SMOOTHING AUDIT — {len(before_issues)} weapon(s) flagged out of {len(weapons)}",
        weapons,
        before_issues,
    )

    # 2. Automatic smoothing pass
    adjustments = smooth_outliers(weapons)
    print(f"\nApplied {len(adjustments)} automated balance smoothing adjustment(s):")
    for adj in adjustments:
        print(f"  - {adj}")

    # 3. AFTER audit
    after_issues = detect_outliers(weapons)
    print_audit_table(
        f"AFTER SMOOTHING AUDIT — {len(after_issues)} weapon(s) flagged out of {len(weapons)}",
        weapons,
        after_issues,
    )
    print_class_summary(weapons)

    if after_issues:
        raise RuntimeError(f"Unresolved balance outliers remain: {after_issues}")

    # 4. Verify invariants before writing JSON
    must_be_lvl1 = {
        "ar_vx4", "smg_mp5_k", "sg_rem870", "lmg_m249", "sr_inter",
        "mr_kar98", "hg_m1911", "hg_g18", "hg_deagle", "hg_93r", "ln_rpg7",
    }
    for w in weapons:
        if w["id"] in must_be_lvl1:
            assert w["unlockLevel"] == 1, f"{w['id']} must be unlockLevel 1"
        assert 1 <= w["unlockLevel"] <= 55, f"{w['id']} unlockLevel out of 1..55"
        assert len(w["ttkByDistance"]) == 17, f"{w['id']} must have 17 TTK points (0..80m step 5m)"
        assert len(w["recoilPattern"]) == 20, f"{w['id']} must have 20 recoil points"

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as f:
        json.dump(weapons, f, indent=2)
        f.write("\n")

    print(f"\n[OK] Exported {len(weapons)} balanced weapons to {out_path}")


if __name__ == "__main__":
    main()
