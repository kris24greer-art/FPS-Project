import * as THREE from 'three';
import {
  getUpgradedWeaponVisual,
  loadWeaponAngleTexture,
  UpgradedWeaponVisualDef,
} from '../assets/visualRegistry';
import { CAMO_OPTIONS } from '../data/weapons';
import { OperatorId, WeaponAttachments, WeaponDef } from '../types/game';
import {
  applyCamoFinishToMaterial,
  createAdjustableReticle,
  createFittedOpticModelInstance,
  createFittedWeaponModelInstance,
  loadOpticModelTemplate,
  loadWeaponModelTemplate,
  resolveOpticGlbId,
  ReticleController,
  WeaponGlbSockets,
  WeaponMaterialGrade,
} from './realAssets';
import { getSharedCombatTextures } from './textures';
import {
  buildTuningFromOverride,
  getDefaultReticleTuning,
  loadEffectiveReticleTuning,
  loadSavedAlignment,
  resolveActiveReticleKey,
  ReticleTuning,
  SightAlignmentTuning,
} from '../utils/sightAlignmentStorage';

export interface WeaponHandRotation {
  right?: [number, number, number];
  left?: [number, number, number];
}

export interface WeaponModelOverride {
  /** Normalized physical weapon length along -Z in meters for authentic first-person scale. */
  targetLength: number;
  /** First-person hipfire position [x, y, z] in camera space. */
  hipOffset: [number, number, number];
  /** Subtle hipfire rotation [rx, ry, rz] in radians. */
  hipRotation: [number, number, number];
  /**
   * Calibrated ADS alignment [x, yTrim, z] in camera space:
   * - x: lateral alignment so rear/front sights or optic dot sit at exact screen x = 0
   * - yTrim: vertical fine trim added on top of exact opticCenter/sightYFrac alignment
   * - z: forward cheek-weld eye-relief Z distance (negative, clear of receiver & near plane)
   */
  adsOffset: [number, number, number];
  /** Subtle ADS rotation [rx, ry, rz] in radians to co-align rear & front sights along -Z. */
  adsRotation: [number, number, number];
  /** Vertical height fraction [minY..maxY] of iron sightline (used when weapon has no built-in opticCenter). */
  sightYFrac: number;
  /** Per-weapon delta [dx, dy, dz] anchoring right hand flush onto the rear pistol grip socket. */
  rightHandOffset: [number, number, number];
  /** Alias for rightHandOffset kept for full compatibility with existing overrides & tooling. */
  gripOffset: [number, number, number];
  /** Per-weapon delta [dx, dy, dz] anchoring left hand onto front foregrip or underbarrel/handguard. */
  leftHandOffset: [number, number, number];
  /** True when the weapon features a front vertical/angled foregrip or chainsaw handle; false cups underbarrel. */
  hasForegrip: boolean;
  /** Optional subtle wrist/hand Euler rotation trims [rx, ry, rz] for right and left hands. */
  handRotation?: WeaponHandRotation;
  /** First-person ergonomic hand pose style. */
  gripStyle: 'rifle' | 'pistol' | 'chainsaw';
  /** Allow cheek-weld ADS forward past the buttstock while clamping safely behind the rear receiver/sight. */
  allowCheekWeldAds?: boolean;
  /** Optional calibrated ADS zoom FOV override in degrees (25° to 85°). */
  adsZoomFov?: number;
  /** Realistic UHD PBR tonal & reflection calibration (balanced envMapIntensity 0.85 - 1.15). */
  materialGrade?: WeaponMaterialGrade;
}

/**
 * Calibrated per-weapon physical scale, hipfire framing, forward cheek-weld ADS centering,
 * conditional foregrip/underbarrel two-hand grip offsets, and UHD PBR material grades
 * for all 10 live sculpted 3D GLB weapons.
 */
export const WEAPON_MODEL_OVERRIDES: Record<string, WeaponModelOverride> = {
  ar_vx4: {
    targetLength: 0.72,
    hipOffset: [0.168, -0.156, -0.41],
    hipRotation: [0.0, 0.02, 0.0],
    // Crystal-clear EOTech + G33 magnifier; cheek-weld forward for wide unobstructed sight window
    adsOffset: [0.0, 0.0, -0.255],
    adsRotation: [0.0, 0.0, 0.0],
    sightYFrac: 0.915,
    rightHandOffset: [-0.002, 0.012, -0.014],
    gripOffset: [-0.002, 0.012, -0.014],
    leftHandOffset: [0.004, -0.024, 0.018],
    hasForegrip: true,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.16, 0.08, -0.24] },
    gripStyle: 'rifle',
    allowCheekWeldAds: true,
    materialGrade: { minRoughness: 0.38, envMapIntensity: 0.96 },
  },
  ar_an94: {
    targetLength: 0.72,
    hipOffset: [0.168, -0.154, -0.41],
    hipRotation: [0.0, 0.02, 0.0],
    // Pull ADS forward past the long stock so iron sights frame large, crisp, and centered at (0,0)
    adsOffset: [0.005, 0.002, -0.215],
    adsRotation: [-0.008, 0.0, 0.0],
    sightYFrac: 0.962,
    rightHandOffset: [-0.002, 0.012, -0.014],
    gripOffset: [-0.002, 0.012, -0.014],
    leftHandOffset: [0.004, -0.014, 0.012],
    hasForegrip: false,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.04, 0.06, 0.0] },
    gripStyle: 'rifle',
    allowCheekWeldAds: true,
    // Deep Russian parkerized steel & dark matte composite polymer (fixes washed-out white daylight glare)
    materialGrade: { tintHex: 0x565d66, minRoughness: 0.46, maxMetalness: 0.62, envMapIntensity: 0.9 },
  },
  ar_scarab_h: {
    targetLength: 0.73,
    hipOffset: [0.17, -0.16, -0.41],
    hipRotation: [0.0, 0.02, 0.0],
    // Pull ADS forward past the stock so hooded front sight sits prominent & centered inside rear sight
    adsOffset: [-0.002, 0.002, -0.225],
    adsRotation: [-0.01, 0.0, 0.0],
    sightYFrac: 0.942,
    rightHandOffset: [-0.002, 0.014, -0.014],
    gripOffset: [-0.002, 0.014, -0.014],
    leftHandOffset: [0.004, -0.014, 0.014],
    hasForegrip: false,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.04, 0.06, 0.0] },
    gripStyle: 'rifle',
    allowCheekWeldAds: true,
    // Authentic matte Coyote/FDE anodized tone (fixes blown-out pale cream/white stock in sunlight)
    materialGrade: { tintHex: 0x8b7c65, minRoughness: 0.48, maxMetalness: 0.52, envMapIntensity: 0.9 },
  },
  smg_vector_k: {
    targetLength: 0.56,
    hipOffset: [0.156, -0.15, -0.37],
    hipRotation: [0.0, 0.024, 0.0],
    // Move ADS closer & vertically aligned so front post sits crisp and dead-center inside rear sight
    adsOffset: [0.004, -0.009, -0.225],
    adsRotation: [0.0, 0.014, 0.0],
    sightYFrac: 0.935,
    rightHandOffset: [-0.002, 0.008, -0.014],
    gripOffset: [-0.002, 0.008, -0.014],
    leftHandOffset: [0.005, -0.008, 0.016],
    hasForegrip: false,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.04, 0.08, 0.0] },
    gripStyle: 'rifle',
    allowCheekWeldAds: true,
    materialGrade: { minRoughness: 0.42, envMapIntensity: 0.96 },
  },
  smg_ump45: {
    targetLength: 0.58,
    hipOffset: [0.158, -0.154, -0.38],
    hipRotation: [0.0, 0.024, 0.0],
    // Pull ADS forward past the flat black rectangular buttplate so rear aperture cleanly frames front post at (0,0)
    adsOffset: [-0.002, -0.008, -0.165],
    adsRotation: [-0.006, 0.0, 0.0],
    sightYFrac: 0.932,
    rightHandOffset: [-0.002, 0.012, -0.012],
    gripOffset: [-0.002, 0.012, -0.012],
    leftHandOffset: [0.005, -0.012, 0.016],
    hasForegrip: false,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.04, 0.06, 0.0] },
    gripStyle: 'rifle',
    allowCheekWeldAds: true,
    materialGrade: { minRoughness: 0.44, envMapIntensity: 0.95 },
  },
  smg_p90_pdw: {
    targetLength: 0.52,
    hipOffset: [0.152, -0.146, -0.36],
    hipRotation: [0.0, 0.024, 0.0],
    // Crystal-clear circular Glass3_glass_0 window + luminous red dot locked dead-center (0,0)
    adsOffset: [0.0, 0.0, -0.245],
    adsRotation: [0.0, 0.0, 0.0],
    sightYFrac: 0.938,
    rightHandOffset: [-0.002, 0.016, -0.008],
    gripOffset: [-0.002, 0.016, -0.008],
    leftHandOffset: [0.006, 0.006, 0.014],
    hasForegrip: false,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.02, 0.08, 0.0] },
    gripStyle: 'rifle',
    allowCheekWeldAds: true,
    materialGrade: { minRoughness: 0.44, envMapIntensity: 0.96 },
  },
  smg_mp40: {
    targetLength: 0.60,
    hipOffset: [0.16, -0.146, -0.39],
    hipRotation: [0.0, 0.024, 0.0],
    // Push ADS forward past the hollow folding wire-loop stock for wide, unobstructed sight clarity
    adsOffset: [-0.002, 0.004, -0.185],
    adsRotation: [-0.012, 0.0, 0.0],
    sightYFrac: 0.945,
    rightHandOffset: [-0.002, 0.012, -0.014],
    gripOffset: [-0.002, 0.012, -0.014],
    leftHandOffset: [0.004, -0.008, 0.012],
    hasForegrip: false,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.04, 0.06, 0.0] },
    gripStyle: 'rifle',
    allowCheekWeldAds: true,
    materialGrade: { minRoughness: 0.36, envMapIntensity: 1.0 },
  },
  hg_jw3_combat: {
    targetLength: 0.24,
    hipOffset: [0.135, -0.125, -0.32],
    hipRotation: [0.02, 0.032, 0.0],
    // Closer eye relief widens visual separation between rear notch and centered front post at (0,0)
    adsOffset: [0.001, -0.0065, -0.275],
    adsRotation: [0.007, 0.0, 0.0],
    sightYFrac: 0.965,
    rightHandOffset: [-0.005, 0.022, -0.02],
    gripOffset: [-0.005, 0.022, -0.02],
    leftHandOffset: [-0.008, 0.016, -0.022],
    hasForegrip: false,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.0, 0.04, 0.0] },
    gripStyle: 'pistol',
    allowCheekWeldAds: false,
    materialGrade: { minRoughness: 0.34, envMapIntensity: 1.02 },
  },
  sp_plasma_rifle: {
    targetLength: 0.32,
    hipOffset: [0.145, -0.132, -0.34],
    hipRotation: [0.02, 0.032, 0.0],
    // Centered shooting-axis sight picture + tight two-hand grip (zero floating)
    adsOffset: [0.002, 0.001, -0.305],
    adsRotation: [-0.01, 0.0, 0.0],
    sightYFrac: 0.962,
    rightHandOffset: [-0.004, 0.022, -0.022],
    gripOffset: [-0.004, 0.022, -0.022],
    leftHandOffset: [0.006, -0.024, 0.072],
    hasForegrip: false,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.06, 0.08, 0.06] },
    gripStyle: 'pistol',
    allowCheekWeldAds: false,
    materialGrade: { minRoughness: 0.36, envMapIntensity: 1.04 },
  },
  lmg_m134: {
    targetLength: 0.80,
    hipOffset: [0.21, -0.22, -0.44],
    hipRotation: [0.04, 0.04, -0.04],
    // Braced low-slung hip-ADS stance keeps rotary barrels clear below center sightline (0,0)
    adsOffset: [0.115, -0.105, -0.42],
    adsRotation: [0.025, 0.02, -0.02],
    sightYFrac: 0.74,
    rightHandOffset: [-0.008, 0.02, -0.022],
    gripOffset: [-0.008, 0.02, -0.022],
    leftHandOffset: [-0.002, -0.036, -0.025],
    hasForegrip: true,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.14, 0.16, 0.48] },
    gripStyle: 'chainsaw',
    allowCheekWeldAds: false,
    materialGrade: { minRoughness: 0.36, envMapIntensity: 1.04 },
  },
  honey_badger: {
    targetLength: 0.64,
    hipOffset: [0.162, -0.152, -0.39],
    hipRotation: [0.0, 0.022, 0.0],
    // Integrally suppressed .300 BLK PDW carbine — cheek-weld ADS framed forward past collapsible stock
    adsOffset: [0.0, 0.002, -0.22],
    adsRotation: [-0.006, 0.0, 0.0],
    sightYFrac: 0.945,
    rightHandOffset: [-0.002, 0.012, -0.014],
    gripOffset: [-0.002, 0.012, -0.014],
    leftHandOffset: [0.004, -0.014, 0.014],
    hasForegrip: false,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.04, 0.06, 0.0] },
    gripStyle: 'rifle',
    allowCheekWeldAds: true,
    materialGrade: { minRoughness: 0.44, envMapIntensity: 0.96 },
  },
  'fn_502_tactical_.22_lr': {
    targetLength: 0.24,
    hipOffset: [0.135, -0.125, -0.32],
    hipRotation: [0.02, 0.032, 0.0],
    // Optics-ready .22 LR tactical pistol — crisp centered iron sights / micro red dot eye relief
    adsOffset: [0.0, -0.004, -0.275],
    adsRotation: [0.004, 0.0, 0.0],
    sightYFrac: 0.962,
    rightHandOffset: [-0.005, 0.02, -0.02],
    gripOffset: [-0.005, 0.02, -0.02],
    leftHandOffset: [-0.008, 0.015, -0.022],
    hasForegrip: false,
    handRotation: { right: [0.0, 0.0, 0.0], left: [0.0, 0.04, 0.0] },
    gripStyle: 'pistol',
    allowCheekWeldAds: false,
    materialGrade: { minRoughness: 0.42, envMapIntensity: 0.98 },
  },
};

/**
 * Unified first-pass auto-calibration pipeline for any newly added weapon .glb
 * without a manual WEAPON_MODEL_OVERRIDES entry.
 */
export function computeAutoWeaponOverride(
  weaponClass: WeaponDef['weaponClass'],
  glbBox?: THREE.Box3,
  sockets?: WeaponGlbSockets,
  hasForegrip = false,
): WeaponModelOverride {
  const isPistol = weaponClass === 'Handgun';
  const isSniper = weaponClass === 'Sniper';
  const isSmg = weaponClass === 'SMG';
  const targetLength = isPistol ? 0.25 : isSniper ? 0.84 : isSmg ? 0.56 : 0.72;
  const maxZ = glbBox && Number.isFinite(glbBox.max.z) ? glbBox.max.z : targetLength * 0.42;
  const railZ = sockets?.sightRail?.z ?? 0;
  // Auto-compute forward cheek-weld ADS Z safely ahead of the buttstock yet behind the rear sight
  const autoAdsZ = isPistol ? -0.28 : -Math.max(0.18, Math.min(maxZ + 0.04, Math.abs(railZ) + 0.19));
  const rightHandOffset: [number, number, number] = isPistol ? [-0.005, 0.02, -0.02] : [-0.002, 0.012, -0.014];
  const leftHandOffset: [number, number, number] = isPistol
    ? [-0.008, 0.016, -0.022]
    : hasForegrip
    ? [0.004, -0.024, 0.016]
    : [0.004, -0.012, 0.014];

  return {
    targetLength,
    hipOffset: isPistol ? [0.138, -0.128, -0.32] : isSmg ? [0.156, -0.15, -0.37] : [0.168, -0.156, -0.41],
    hipRotation: isPistol ? [0.02, 0.032, 0.0] : [0.0, 0.022, 0.0],
    adsOffset: [0.0, 0.002, Number(autoAdsZ.toFixed(3))],
    adsRotation: [-0.006, 0.0, 0.0],
    sightYFrac: isPistol ? 0.962 : 0.94,
    rightHandOffset,
    gripOffset: [...rightHandOffset],
    leftHandOffset,
    hasForegrip,
    handRotation: hasForegrip ? { left: [0.14, 0.08, -0.22] } : undefined,
    gripStyle: isPistol ? 'pistol' : 'rifle',
    allowCheekWeldAds: !isPistol,
    materialGrade: { minRoughness: 0.4, envMapIntensity: 0.98 },
  };
}

export type GunDebugTuning = SightAlignmentTuning;

export interface BuiltWeaponModel {
  root: THREE.Group;
  muzzlePoint: THREE.Vector3;
  muzzleFlashMesh: THREE.Object3D;
  ejectionPoint: THREE.Vector3;
  /** Per-weapon hipfire camera-space position [x, y, z]. */
  hipOffset?: [number, number, number];
  /** Per-weapon hipfire rotation [rx, ry, rz]. */
  hipRotation?: [number, number, number];
  /** Exact ADS X alignment so iron sights or built-in optic dot sit at screen x = 0. */
  adsOffsetX?: number;
  /** Exact ADS Y alignment computed from built-in optic center or calibrated iron sightline. */
  adsOffsetY?: number;
  /** Exact ADS Z offset computed for comfortable eye relief with zero near-plane clipping. */
  adsOffsetZ?: number;
  /** Subtle ADS rotation [rx, ry, rz] to co-align rear & front sights along -Z. */
  adsRotation?: [number, number, number];
  /** Optional calibrated ADS zoom FOV override in degrees (25° to 85°). */
  adsZoomFov?: number;
  /** Active reticle key for the currently equipped built-in or rail optic (null for iron sights). */
  activeReticleKey?: string | null;
  /** Live alignment hook used by the Sight Alignment Editor and saved localStorage overrides. */
  applyDebugTuning?: (tuning: GunDebugTuning) => void;
  /** Live per-optic reticle hook (placement, size, hex color, glow intensity, style). */
  applyReticleTuning?: (tuning: ReticleTuning) => void;
  dispose: () => void;
}

export interface BuildWeaponOptions {
  /** Include gloved first-person operator arms & hands gripping the weapon (true in FPS view, false in Armory preview). */
  showArms?: boolean;
  /** Active player operator skin ID so first-person sleeves, cuffs, and gloves match the chosen character model. */
  operatorId?: OperatorId;
  /** Optional callback fired when a sculpted 3D weapon GLB finishes async mount (used by on-demand Armory preview). */
  onGlbMounted?: () => void;
}

/**
 * Helper to create a chamfered/beveled box along Z via ExtrudeGeometry so receivers,
 * slides, handguards, and optic hoods catch real specular edge highlights.
 */
function createBeveledExtrude(
  width: number,
  height: number,
  length: number,
  bevel = 0.005,
): THREE.ExtrudeGeometry {
  const hw = Math.max(0.004, width * 0.5 - bevel);
  const hh = Math.max(0.004, height * 0.5 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, length - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
  });
  geo.center();
  return geo;
}

/**
 * Creates a swept curved banana-style rifle/SMG magazine profile extruded along X.
 */
function createCurvedMagazine(width: number, height: number, depth: number, curveOffset: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // 2D shape in YZ plane (x=Z forward/back, y=Y up/down), then rotated so depth is X width
  shape.moveTo(-depth * 0.5, 0);
  shape.lineTo(depth * 0.5, 0);
  shape.quadraticCurveTo(depth * 0.5 - curveOffset * 0.45, -height * 0.55, depth * 0.45 - curveOffset, -height);
  shape.lineTo(-depth * 0.48 - curveOffset, -height - 0.008);
  shape.quadraticCurveTo(-depth * 0.5 - curveOffset * 0.45, -height * 0.55, -depth * 0.5, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.012, width - 0.004),
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -(width - 0.004) * 0.5);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/**
 * Builds a high-detail composite procedural 3D weapon viewmodel from WeaponDef + WeaponAttachments.
 * Supports all 8 weapon archetypes (AR, SMG, Shotgun, LMG, Sniper, Marksman, Handgun, Launcher)
 * with beveled receivers, instanced Picatinny rail teeth, ventilated handguards, curved mags,
 * glass optics with glowing reticles, muzzle brakes, PBR brushed metal/polymer materials,
 * and optional gloved first-person arms.
 * Forward barrel direction is -Z (Three.js camera forward).
 */
export function buildWeaponViewmodel(
  weapon: WeaponDef,
  attachments: WeaponAttachments,
  options: BuildWeaponOptions = {},
): BuiltWeaponModel {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const sharedTex = getSharedCombatTextures();
  const camo = CAMO_OPTIONS.find((c) => c.id === attachments.camo);
  const bodyColor = camo && camo.colorHex ? camo.colorHex : weapon.geometry.primaryColor;
  const accentColor = camo && camo.accentHex ? camo.accentHex : weapon.geometry.accentColor;

  const isBrass = attachments.camo === 'gilded_brass';
  const isWood = weapon.geometry.handguardStyle === 'wood' && attachments.camo === 'factory';

  // Clean Matte Gunmetal / Cerakote Receiver Material (zero brushedNormal canvas override)
  const bodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(bodyColor),
      roughness: isBrass ? 0.28 : 0.52,
      metalness: isBrass ? 0.88 : 0.44,
      envMapIntensity: 1.0,
    }),
  );

  // Handguard / Secondary Accent Material (Matte Polymer or Oiled Wood — zero brushedNormal)
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentColor),
      normalMap: isWood ? undefined : sharedTex.polymerNormal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: isWood ? undefined : sharedTex.polymerRough,
      roughness: isWood ? 0.58 : 0.62,
      metalness: isWood ? 0.12 : 0.22,
      envMapIntensity: 0.96,
    }),
  );

  if (
    attachments.camo === 'bo1_gold' ||
    attachments.camo === 'dark_matter' ||
    attachments.camo === 'diamond_mastery' ||
    attachments.camo === 'dark_aether'
  ) {
    applyCamoFinishToMaterial(bodyMat, attachments.camo, camo?.colorHex, false);
    if (attachments.camo === 'dark_matter' || attachments.camo === 'dark_aether') {
      applyCamoFinishToMaterial(accentMat, attachments.camo, camo?.colorHex, false);
    }
  }

  // Clean Matte Gunmetal PBR Finish (Barrels, Rails, Muzzle Brakes, Bolt — roughness 0.48..0.58, metalness 0.35..0.50, env 0.9..1.1)
  const gunmetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2c323c'),
      roughness: 0.5,
      metalness: 0.46,
      envMapIntensity: 1.02,
    }),
  );

  // Satin Machined Steel (Bolt Carrier, Ejection Port Steel, Receiver Pins)
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#7a8492'),
      roughness: 0.48,
      metalness: 0.5,
      envMapIntensity: 1.06,
    }),
  );

  // Stippled Matte Tactical Polymer / Rubberized Grip (High matte contrast against steel)
  const polymerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#181c22'),
      normalMap: sharedTex.polymerNormal,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughnessMap: sharedTex.polymerRough,
      roughness: 0.9,
      metalness: 0.1,
      envMapIntensity: 0.75,
    }),
  );

  // Dark Recessed Interior Shadow (Vents, Ejection Cavity, Barrel Bore)
  const cavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#080a0e'),
      roughness: 0.96,
      metalness: 0.08,
    }),
  );

  // Brass Accent (Ammo Belt / Shell Tips / Sight Screws)
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d4aa4c'),
      roughness: 0.24,
      metalness: 0.94,
      envMapIntensity: 1.65,
    }),
  );

  // Crystal-Clear Anti-Reflective Optical Lens Glass (opacity 0.08, depthWrite: false, zero dark/gray tint)
  const lensGlassMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: attachments.optic === 'thermal' ? 0x38bdf8 : 0xffffff,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    }),
  );

  // Glowing Reticle / Tritium Sight Material (unlit, crisp against bright sky and dark interiors)
  const reticleGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: attachments.optic === 'thermal' ? 0x38bdf8 : 0xff2218,
      toneMapped: false,
    }),
  );
  const tritiumGreenMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      toneMapped: false,
    }),
  );

  const activeReticleKey = resolveActiveReticleKey(weapon.id, attachments.optic);
  let activeReticleTuning: ReticleTuning | null = activeReticleKey
    ? loadEffectiveReticleTuning(activeReticleKey, weapon.id).tuning
    : null;
  const activeReticleControllers: ReticleController[] = [];
  const registerReticleController = (ctrl: ReticleController) => {
    activeReticleControllers.push(ctrl);
    if (activeReticleTuning) {
      ctrl.applyTuning(activeReticleTuning);
    }
  };

  const g = weapon.geometry;
  const isPistol = weapon.weaponClass === 'Handgun';
  const isLauncher = weapon.weaponClass === 'Launcher';
  const isShotgun = weapon.weaponClass === 'Shotgun';
  const isLMG = weapon.weaponClass === 'LMG';
  const isSniper = weapon.weaponClass === 'Sniper' || weapon.weaponClass === 'Marksman';

  // =========================================================================
  // 1. BEVELED UPPER & LOWER RECEIVER SILHOUETTE
  // =========================================================================
  if (isLauncher) {
    // Tubular Military Rocket Launcher Body + Flared Exhaust Cone
    const mainTubeGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, g.bodyLength + g.barrelLength, 16));
    mainTubeGeo.rotateX(Math.PI / 2);
    const mainTube = new THREE.Mesh(mainTubeGeo, bodyMat);
    mainTube.position.set(0, 0.01, -g.barrelLength * 0.32);
    root.add(mainTube);

    // Front protective rubber ring & rear Venturi exhaust bell
    const frontRingGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.045, 16));
    frontRingGeo.rotateX(Math.PI / 2);
    const frontRing = new THREE.Mesh(frontRingGeo, polymerMat);
    frontRing.position.set(0, 0.01, -g.bodyLength * 0.5 - g.barrelLength * 0.82);
    root.add(frontRing);

    const rearBellGeo = trackGeo(new THREE.CylinderGeometry(0.054, 0.072, 0.14, 16));
    rearBellGeo.rotateX(Math.PI / 2);
    const rearBell = new THREE.Mesh(rearBellGeo, gunmetalMat);
    rearBell.position.set(0, 0.01, g.bodyLength * 0.52);
    root.add(rearBell);

    // Side optical targeting pod
    const pod = new THREE.Mesh(trackGeo(createBeveledExtrude(0.04, 0.05, 0.14, 0.005)), polymerMat);
    pod.position.set(-0.062, 0.032, -0.06);
    root.add(pod);
  } else {
    // Upper Receiver (beveled metallic upper housing)
    const upperH = g.bodyHeight * 0.56;
    const lowerH = g.bodyHeight * 0.46;
    const upperGeo = trackGeo(createBeveledExtrude(g.bodyWidth, upperH, g.bodyLength, 0.005));
    const upper = new THREE.Mesh(upperGeo, bodyMat);
    upper.position.set(0, g.bodyHeight * 0.22, 0);
    root.add(upper);

    // Lower Receiver (polymer or dark alloy lower + flared magwell)
    const lowerLen = isPistol ? g.bodyLength * 0.86 : g.bodyLength * 0.82;
    const lowerGeo = trackGeo(createBeveledExtrude(g.bodyWidth * 0.94, lowerH, lowerLen, 0.004));
    const lower = new THREE.Mesh(lowerGeo, isPistol ? polymerMat : bodyMat);
    lower.position.set(0, -g.bodyHeight * 0.25, g.bodyLength * 0.04);
    root.add(lower);

    // Flared Magwell Collar (non-shotgun/non-pistol)
    if (!isPistol && g.magStyle !== 'tube') {
      const magZ = g.stockStyle === 'bullpup' ? g.bodyLength * 0.34 : -g.bodyLength * 0.14;
      const magwell = new THREE.Mesh(
        trackGeo(createBeveledExtrude(g.bodyWidth * 1.04, 0.034, 0.068, 0.004)),
        polymerMat,
      );
      magwell.position.set(0, -g.bodyHeight * 0.44, magZ);
      root.add(magwell);
    }

    // Recessed Ejection Port + Brushed Steel Bolt Carrier (Right Side +X)
    const portLen = isPistol ? 0.042 : 0.072;
    const portCavity = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.006, upperH * 0.46, portLen)),
      cavityMat,
    );
    portCavity.position.set(g.bodyWidth * 0.5 - 0.001, g.bodyHeight * 0.24, -0.02);
    root.add(portCavity);

    const boltFace = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.007, upperH * 0.38, portLen * 0.78)),
      steelMat,
    );
    boltFace.position.set(g.bodyWidth * 0.5 - 0.003, g.bodyHeight * 0.24, -0.022);
    root.add(boltFace);

    // Shell Deflector bump behind ejection port
    if (!isPistol) {
      const deflector = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.012, 0.018, 0.016)),
        gunmetalMat,
      );
      deflector.position.set(g.bodyWidth * 0.5 + 0.004, g.bodyHeight * 0.22, 0.034);
      root.add(deflector);
    }

    // Charging Handle / Sniper Bolt Handle / Pistol Slide Serrations
    if (isSniper) {
      const boltStem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.042, 8)),
        steelMat,
      );
      boltStem.rotation.z = Math.PI / 2 - 0.35;
      boltStem.position.set(g.bodyWidth * 0.5 + 0.016, g.bodyHeight * 0.14, 0.045);
      root.add(boltStem);
      const boltKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.011, 10, 8)), polymerMat);
      boltKnob.position.set(g.bodyWidth * 0.5 + 0.034, g.bodyHeight * 0.06, 0.045);
      root.add(boltKnob);
    } else if (isPistol) {
      // Slide rear serration ribs on both sides
      const serGeo = trackGeo(new THREE.BoxGeometry(g.bodyWidth + 0.003, upperH * 0.62, 0.004));
      for (let i = 0; i < 5; i++) {
        const ser = new THREE.Mesh(serGeo, gunmetalMat);
        ser.position.set(0, g.bodyHeight * 0.22, g.bodyLength * 0.24 + i * 0.009);
        root.add(ser);
      }
    } else {
      // T-Handle or Side Tactical Charging Handle
      const chargeHandle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.036, 0.012, 0.014)),
        gunmetalMat,
      );
      chargeHandle.position.set(0, g.bodyHeight * 0.32, g.bodyLength * 0.5 + 0.008);
      root.add(chargeHandle);

      // Left-side Fire Selector Switch
      const selector = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.006, 0.008, 0.022)),
        steelMat,
      );
      selector.position.set(-g.bodyWidth * 0.5 - 0.002, -g.bodyHeight * 0.12, g.bodyLength * 0.22);
      selector.rotation.x = 0.4;
      root.add(selector);
    }

    // Machined Receiver Takedown Pins, Hex Screws & Edge-Wear Chamfer Seam (Both Flanks)
    const pinGeo = trackGeo(new THREE.CylinderGeometry(0.0036, 0.0036, g.bodyWidth + 0.004, 8));
    pinGeo.rotateZ(Math.PI / 2);
    const pinCoords: [number, number][] = [
      [-g.bodyHeight * 0.14, -g.bodyLength * 0.28],
      [-g.bodyHeight * 0.14, g.bodyLength * 0.28],
      [-g.bodyHeight * 0.3, g.bodyLength * 0.06],
      [g.bodyHeight * 0.02, -g.bodyLength * 0.08],
    ];
    for (const [py, pz] of pinCoords) {
      const pin = new THREE.Mesh(pinGeo, steelMat);
      pin.position.set(0, py, pz);
      root.add(pin);
    }
    // Crisp recessed upper/lower receiver split seam + subtle brushed edge-wear bevel strip
    const splitSeam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(g.bodyWidth + 0.0022, 0.0026, g.bodyLength * 0.92)),
      cavityMat,
    );
    splitSeam.position.set(0, -g.bodyHeight * 0.02, 0.004);
    root.add(splitSeam);

    if (!isPistol) {
      const edgeWearGeo = trackGeo(new THREE.BoxGeometry(0.0024, 0.0024, g.bodyLength * 0.86));
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(edgeWearGeo, steelMat);
        edge.position.set(side * (g.bodyWidth * 0.5 - 0.001), g.bodyHeight * 0.47, 0);
        root.add(edge);
      }
    }

    // LMG Hinged Feed-Tray Cover + Brass Cartridge Belt Feed
    if (isLMG) {
      const feedTray = new THREE.Mesh(
        trackGeo(createBeveledExtrude(g.bodyWidth * 1.06, 0.024, g.bodyLength * 0.52, 0.004)),
        gunmetalMat,
      );
      feedTray.position.set(0, g.bodyHeight * 0.52, -0.02);
      root.add(feedTray);

      // Visible brass cartridge links curving from box mag into left feed port
      const roundGeo = trackGeo(new THREE.CylinderGeometry(0.0042, 0.0045, 0.036, 8));
      roundGeo.rotateX(Math.PI / 2);
      for (let i = 0; i < 4; i++) {
        const rMesh = new THREE.Mesh(roundGeo, brassMat);
        rMesh.position.set(
          -g.bodyWidth * 0.52 - i * 0.006,
          -g.bodyHeight * 0.05 - i * 0.016,
          -g.bodyLength * 0.12,
        );
        rMesh.rotation.z = 0.55;
        root.add(rMesh);
      }
    }
  }

  // =========================================================================
  // 2. PICATINNY RAIL BASE + INSTANCED RAIL TEETH (Crisp Specular Catch-Light)
  // =========================================================================
  const barrelType = attachments.barrel ?? 'standard';
  const barrelLenMult =
    barrelType === 'long_heavy'
      ? 1.28
      : barrelType === 'short_cqb'
      ? 0.72
      : barrelType === 'fluted_match'
      ? 1.14
      : 1.0;
  const barrelRadMult =
    barrelType === 'long_heavy'
      ? 1.24
      : barrelType === 'short_cqb'
      ? 0.95
      : barrelType === 'fluted_match'
      ? 1.1
      : 1.0;
  const hgScale =
    barrelType === 'long_heavy'
      ? 1.2
      : barrelType === 'short_cqb'
      ? 0.74
      : barrelType === 'fluted_match'
      ? 1.04
      : 1.0;

  const effectiveBarrelLen = isLauncher ? g.barrelLength : g.barrelLength * barrelLenMult;
  const effectiveBarrelRad = isLauncher ? g.barrelRadius : g.barrelRadius * barrelRadMult;
  const handguardLen = isPistol ? 0.0 : Math.min(effectiveBarrelLen * 0.78, g.barrelLength * 0.62 * hgScale);

  if (!isPistol && !isLauncher) {
    const totalRailLen = g.bodyLength * 0.88 + handguardLen * 0.86;
    const railCenterZ = -handguardLen * 0.42;
    const railY = g.bodyHeight * 0.5 + 0.005;

    const railBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(g.bodyWidth * 0.48, 0.009, totalRailLen)),
      gunmetalMat,
    );
    railBase.position.set(0, railY, railCenterZ);
    root.add(railBase);

    // Instanced Picatinny rail teeth lugs + recessed dark cross-grooves (2 draw calls total!)
    const toothPitch = 0.016;
    const toothCount = Math.min(42, Math.max(8, Math.floor(totalRailLen / toothPitch)));
    const toothGeo = trackGeo(new THREE.BoxGeometry(g.bodyWidth * 0.56, 0.0068, 0.0085));
    const grooveGeo = trackGeo(new THREE.BoxGeometry(g.bodyWidth * 0.58, 0.0038, 0.006));
    const teethInst = new THREE.InstancedMesh(toothGeo, gunmetalMat, toothCount);
    const grooveInst = new THREE.InstancedMesh(grooveGeo, cavityMat, toothCount);
    const dummy = new THREE.Object3D();
    const startZ = railCenterZ + totalRailLen * 0.5 - 0.012;
    for (let i = 0; i < toothCount; i++) {
      const tz = startZ - i * toothPitch;
      dummy.position.set(0, railY + 0.007, tz);
      dummy.updateMatrix();
      teethInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(0, railY + 0.0046, tz - toothPitch * 0.5);
      dummy.updateMatrix();
      grooveInst.setMatrixAt(i, dummy.matrix);
    }
    teethInst.instanceMatrix.needsUpdate = true;
    grooveInst.instanceMatrix.needsUpdate = true;
    root.add(teethInst);
    root.add(grooveInst);
  }

  // =========================================================================
  // 3. VENTILATED HANDGUARD / SHROUD + GAS BLOCK + BARREL ATTACHMENT VARIANTS
  // =========================================================================
  const barrelZ = -g.bodyLength * 0.5 - effectiveBarrelLen * 0.5;
  if (!isLauncher) {
    if (!isPistol) {
      // Chamfered M-LOK / Quad-Rail Handguard (thicker reinforced shroud on long_heavy)
      const hgZ = -g.bodyLength * 0.5 - handguardLen * 0.48;
      const hgWidthScale = barrelType === 'long_heavy' ? 1.03 : barrelType === 'short_cqb' ? 0.91 : 0.94;
      const hgHeightScale = barrelType === 'long_heavy' ? 0.9 : 0.84;
      const hgGeo = trackGeo(
        createBeveledExtrude(g.bodyWidth * hgWidthScale, g.bodyHeight * hgHeightScale, handguardLen, 0.006),
      );
      const handguard = new THREE.Mesh(hgGeo, accentMat);
      handguard.position.set(0, 0.006, hgZ);
      root.add(handguard);

      // Recessed Handguard Cooling Vents (Instanced on left & right flanks)
      const ventCount = Math.min(9, Math.max(2, Math.floor(handguardLen / 0.04)));
      const ventGeo = trackGeo(new THREE.BoxGeometry(g.bodyWidth * (hgWidthScale + 0.04), 0.011, 0.022));
      const vents = new THREE.InstancedMesh(ventGeo, cavityMat, ventCount);
      const vDummy = new THREE.Object3D();
      const vStart = -g.bodyLength * 0.5 - 0.032;
      for (let i = 0; i < ventCount; i++) {
        vDummy.position.set(0, 0.018, vStart - i * 0.036);
        vDummy.updateMatrix();
        vents.setMatrixAt(i, vDummy.matrix);
      }
      vents.instanceMatrix.needsUpdate = true;
      root.add(vents);

      // Heavy Marksman Shroud Front Collar + Heat-Sink Ribs
      if (barrelType === 'long_heavy') {
        const shroudRing = new THREE.Mesh(
          trackGeo(createBeveledExtrude(g.bodyWidth * 1.06, g.bodyHeight * 0.94, 0.024, 0.003)),
          gunmetalMat,
        );
        shroudRing.position.set(0, 0.006, -g.bodyLength * 0.5 - handguardLen + 0.012);
        root.add(shroudRing);
      }

      // Front Gas Block & Gas Tube
      const gasBlock = new THREE.Mesh(
        trackGeo(
          createBeveledExtrude(
            g.bodyWidth * (barrelType === 'long_heavy' ? 0.72 : 0.62),
            g.bodyHeight * 0.72,
            barrelType === 'long_heavy' ? 0.034 : 0.026,
            0.003,
          ),
        ),
        gunmetalMat,
      );
      gasBlock.position.set(0, g.bodyHeight * 0.16, -g.bodyLength * 0.5 - handguardLen - 0.018);
      root.add(gasBlock);

      const gasTubeGeo = trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, handguardLen * 0.95, 8));
      gasTubeGeo.rotateX(Math.PI / 2);
      const gasTube = new THREE.Mesh(gasTubeGeo, steelMat);
      gasTube.position.set(0, g.bodyHeight * 0.34, hgZ);
      root.add(gasTube);
    }

    // Main Cold-Hammer-Forged Barrel (extended/heavy/CQB/fluted-match)
    const barrelGeo = trackGeo(
      new THREE.CylinderGeometry(effectiveBarrelRad, effectiveBarrelRad * 1.12, effectiveBarrelLen, 16),
    );
    barrelGeo.rotateX(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, barrelType === 'fluted_match' ? steelMat : gunmetalMat);
    barrel.position.set(0, g.bodyHeight * 0.14, barrelZ);
    root.add(barrel);

    // Fluted Match-Grade Longitudinal Milled Barrel Flutes + Crown Collar
    if (barrelType === 'fluted_match') {
      const exposedLen = Math.max(0.06, effectiveBarrelLen - handguardLen * 0.85);
      const fluteZ = -g.bodyLength * 0.5 - effectiveBarrelLen + exposedLen * 0.5 + 0.01;
      const fluteGeo = trackGeo(new THREE.BoxGeometry(0.0042, 0.0042, exposedLen * 0.82));
      for (let f = 0; f < 4; f++) {
        const ang = (f / 4) * Math.PI * 2 + Math.PI / 4;
        const flute = new THREE.Mesh(fluteGeo, cavityMat);
        flute.position.set(
          Math.cos(ang) * effectiveBarrelRad * 0.92,
          g.bodyHeight * 0.14 + Math.sin(ang) * effectiveBarrelRad * 0.92,
          fluteZ,
        );
        flute.rotation.z = ang;
        root.add(flute);
      }
      const matchCollarGeo = trackGeo(
        new THREE.CylinderGeometry(effectiveBarrelRad * 1.32, effectiveBarrelRad * 1.32, 0.018, 14),
      );
      matchCollarGeo.rotateX(Math.PI / 2);
      const matchCollar = new THREE.Mesh(matchCollarGeo, gunmetalMat);
      matchCollar.position.set(0, g.bodyHeight * 0.14, -g.bodyLength * 0.5 - effectiveBarrelLen + 0.015);
      root.add(matchCollar);
    } else if (barrelType === 'long_heavy') {
      // Heavy bull-barrel harmonic stabilizer sleeve
      const heavySleeveGeo = trackGeo(
        new THREE.CylinderGeometry(effectiveBarrelRad * 1.28, effectiveBarrelRad * 1.34, effectiveBarrelLen * 0.36, 14),
      );
      heavySleeveGeo.rotateX(Math.PI / 2);
      const heavySleeve = new THREE.Mesh(heavySleeveGeo, gunmetalMat);
      heavySleeve.position.set(0, g.bodyHeight * 0.14, -g.bodyLength * 0.5 - effectiveBarrelLen * 0.72);
      root.add(heavySleeve);
    }

    // Under-barrel magazine tube + ribbed pump slide for Shotguns
    if (g.magStyle === 'tube' || isShotgun) {
      const tubeGeo = trackGeo(
        new THREE.CylinderGeometry(effectiveBarrelRad * 0.88, effectiveBarrelRad * 0.88, effectiveBarrelLen * 0.88, 12),
      );
      tubeGeo.rotateX(Math.PI / 2);
      const tube = new THREE.Mesh(tubeGeo, gunmetalMat);
      tube.position.set(0, -g.bodyHeight * 0.22, barrelZ + 0.025);
      root.add(tube);

      // Ribbed Shotgun Pump Forend
      const pumpGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, Math.min(0.15, handguardLen * 0.78), 12));
      pumpGeo.rotateX(Math.PI / 2);
      const pump = new THREE.Mesh(pumpGeo, isWood ? accentMat : polymerMat);
      pump.position.set(0, -g.bodyHeight * 0.22, -g.bodyLength * 0.5 - handguardLen * 0.52);
      root.add(pump);
    }
  }

  // =========================================================================
  // 4. ERGONOMIC PISTOL GRIP (RearGrip Variants) + TRIGGER GUARD + CURVED TRIGGER
  // =========================================================================
  const gripZ = isPistol ? g.bodyLength * 0.28 : g.bodyLength * 0.24;
  const rearGripType = attachments.rearGrip ?? 'standard';
  const gripBaseY = -g.bodyHeight * 0.5 - 0.048;

  if (rearGripType === 'skeleton') {
    // CNC Skeletonized Alloy Frame Grip with weight-reduction through-cutouts
    const gripFrame = new THREE.Mesh(
      trackGeo(createBeveledExtrude(g.bodyWidth * 0.64, 0.118, 0.044, 0.004)),
      gunmetalMat,
    );
    gripFrame.position.set(0, gripBaseY, gripZ);
    gripFrame.rotation.x = 0.28;
    root.add(gripFrame);

    for (const cyOff of [-0.022, 0.018]) {
      const cutout = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(g.bodyWidth * 0.68, 0.024, 0.022)),
        cavityMat,
      );
      cutout.position.set(0, gripBaseY + cyOff, gripZ + cyOff * 0.28);
      cutout.rotation.x = 0.28;
      root.add(cutout);
    }

    // Bright machined edge accent rails along front & back straps
    const strapRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(g.bodyWidth * 0.36, 0.105, 0.048)),
      steelMat,
    );
    strapRail.position.set(0, gripBaseY, gripZ);
    strapRail.rotation.x = 0.28;
    root.add(strapRail);
  } else if (rearGripType === 'rubberized') {
    // Contoured Overmolded Tactical Rubber Grip with ergonomic finger grooves & palm swell
    const rubberMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#1c252e'),
        normalMap: sharedTex.polymerNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.94,
        metalness: 0.06,
        envMapIntensity: 0.75,
      }),
    );
    const gripMesh = new THREE.Mesh(
      trackGeo(createBeveledExtrude(g.bodyWidth * 0.75, 0.12, 0.05, 0.006)),
      rubberMat,
    );
    gripMesh.position.set(0, gripBaseY, gripZ);
    gripMesh.rotation.x = 0.28;
    root.add(gripMesh);

    // Molded horizontal finger groove ribs along front strap
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.005, 0.005, g.bodyWidth * 0.72, 8)),
        rubberMat,
      );
      rib.rotation.z = Math.PI / 2;
      const dy = -0.028 + r * 0.024;
      rib.position.set(0, gripBaseY + dy, gripZ - 0.024 + dy * 0.28);
      root.add(rib);
    }
  } else if (rearGripType === 'stippled') {
    // High-Traction Stippled Speed Tape Wrap with angled tactical tape bands
    const tapeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#30353d'),
        normalMap: sharedTex.polymerNormal,
        normalScale: new THREE.Vector2(1.05, 1.05),
        roughness: 0.92,
        metalness: 0.08,
      }),
    );
    const tapeAccentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#4a4338'),
        normalMap: sharedTex.polymerNormal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 0.9,
        metalness: 0.06,
      }),
    );
    const gripMesh = new THREE.Mesh(
      trackGeo(createBeveledExtrude(g.bodyWidth * 0.69, 0.118, 0.047, 0.005)),
      tapeMat,
    );
    gripMesh.position.set(0, gripBaseY, gripZ);
    gripMesh.rotation.x = 0.28;
    root.add(gripMesh);

    // 4 overlapping tactical grip-tape bands wrapped diagonally
    for (let b = 0; b < 4; b++) {
      const dy = -0.036 + b * 0.024;
      const band = new THREE.Mesh(
        trackGeo(createBeveledExtrude(g.bodyWidth * 0.74, 0.015, 0.051, 0.002)),
        b % 2 === 0 ? tapeAccentMat : tapeMat,
      );
      band.position.set(0, gripBaseY + dy, gripZ + dy * 0.28);
      band.rotation.set(0.28, 0, b % 2 === 0 ? 0.08 : -0.08);
      root.add(band);
    }
  } else {
    // Standard factory ergonomic polymer grip
    const gripGeo = trackGeo(createBeveledExtrude(g.bodyWidth * 0.68, 0.118, 0.046, 0.005));
    const gripMesh = new THREE.Mesh(gripGeo, polymerMat);
    gripMesh.position.set(0, gripBaseY, gripZ);
    gripMesh.rotation.x = 0.28;
    root.add(gripMesh);
  }

  // Trigger Guard Frame + Trigger Blade
  const tgBottom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.006, 0.056)), polymerMat);
  tgBottom.position.set(0, -g.bodyHeight * 0.5 - 0.036, gripZ - 0.048);
  root.add(tgBottom);

  const tgFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.038, 0.006)), polymerMat);
  tgFront.position.set(0, -g.bodyHeight * 0.5 - 0.018, gripZ - 0.074);
  tgFront.rotation.x = -0.22;
  root.add(tgFront);

  const trigger = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.005, 0.026, 0.006)), steelMat);
  trigger.position.set(0, -g.bodyHeight * 0.5 - 0.016, gripZ - 0.042);
  trigger.rotation.x = 0.35;
  root.add(trigger);

  // =========================================================================
  // 5. SCULPTED STOCK (Buffer Tube + Cheek Riser + Rubber Recoil Pad)
  // =========================================================================
  if (g.stockStyle !== 'none' && g.stockStyle !== 'bullpup' && !isLauncher) {
    const stockLen = g.stockStyle === 'folded' ? 0.08 : 0.22;
    const stockStartZ = g.bodyLength * 0.5;

    if (g.stockStyle === 'skeleton') {
      // Twin tubular folding struts + buttplate
      for (const sy of [0.022, -0.028]) {
        const strutGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.008, stockLen, 10));
        strutGeo.rotateX(Math.PI / 2);
        const strut = new THREE.Mesh(strutGeo, gunmetalMat);
        strut.position.set(0, sy, stockStartZ + stockLen * 0.5);
        root.add(strut);
      }
    } else if (g.stockStyle === 'tactical') {
      // Cylindrical buffer tube + sloped SOPMOD tactical buttstock
      const bufGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.017, stockLen * 0.72, 12));
      bufGeo.rotateX(Math.PI / 2);
      const buf = new THREE.Mesh(bufGeo, gunmetalMat);
      buf.position.set(0, 0.018, stockStartZ + stockLen * 0.36);
      root.add(buf);

      const cheek = new THREE.Mesh(
        trackGeo(createBeveledExtrude(g.bodyWidth * 0.82, g.bodyHeight * 0.92, stockLen * 0.65, 0.006)),
        polymerMat,
      );
      cheek.position.set(0, -0.004, stockStartZ + stockLen * 0.64);
      root.add(cheek);
    } else {
      // Solid contoured stock (wood or sniper chassis with cheek riser)
      const solid = new THREE.Mesh(
        trackGeo(createBeveledExtrude(g.bodyWidth * 0.78, g.bodyHeight * 0.92, stockLen, 0.006)),
        isWood ? accentMat : polymerMat,
      );
      solid.position.set(0, -0.012, stockStartZ + stockLen * 0.48);
      root.add(solid);

      if (isSniper) {
        const riser = new THREE.Mesh(
          trackGeo(createBeveledExtrude(g.bodyWidth * 0.72, 0.022, stockLen * 0.48, 0.004)),
          polymerMat,
        );
        riser.position.set(0, g.bodyHeight * 0.44, stockStartZ + stockLen * 0.5);
        root.add(riser);
      }
    }

    // Ribbed Rubber Buttpad
    const buttpad = new THREE.Mesh(
      trackGeo(createBeveledExtrude(g.bodyWidth * 0.86, g.bodyHeight * 1.18, 0.022, 0.004)),
      polymerMat,
    );
    buttpad.position.set(0, -0.016, stockStartZ + stockLen);
    root.add(buttpad);
  }

  // =========================================================================
  // 6. MAGAZINE (Curved Banana / Drum / LMG Box / Straight Tactical)
  // =========================================================================
  const magMult = attachments.mag === 'extended' ? 1.32 : 1.0;
  const magZ = g.stockStyle === 'bullpup' ? g.bodyLength * 0.34 : -g.bodyLength * 0.14;

  if (attachments.mag === 'drum' || g.magStyle === 'drum') {
    const drumGeo = trackGeo(new THREE.CylinderGeometry(0.064, 0.064, 0.058, 20));
    drumGeo.rotateX(Math.PI / 2);
    const drum = new THREE.Mesh(drumGeo, polymerMat);
    drum.position.set(0, -g.bodyHeight * 0.5 - 0.054, magZ);
    root.add(drum);
    // Drum hub cap
    const hubGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.066, 14));
    hubGeo.rotateX(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, gunmetalMat);
    hub.position.copy(drum.position);
    root.add(hub);
  } else if (g.magStyle === 'box') {
    const boxH = 0.115 * magMult;
    const boxMag = new THREE.Mesh(
      trackGeo(createBeveledExtrude(0.105, boxH, 0.09, 0.005)),
      accentMat,
    );
    boxMag.position.set(0, -g.bodyHeight * 0.5 - boxH * 0.52, magZ);
    root.add(boxMag);
  } else if (g.magStyle !== 'tube' && g.magStyle !== 'rocket') {
    const magH = (g.magStyle === 'pistol' ? 0.088 : 0.155) * magMult;
    const magW = g.bodyWidth * 0.58;
    const magD = g.magStyle === 'straight' ? 0.044 : 0.052;
    if (g.magStyle === 'curved') {
      const curvedGeo = trackGeo(createCurvedMagazine(magW, magH, magD, 0.038 * magMult));
      const magMesh = new THREE.Mesh(curvedGeo, polymerMat);
      magMesh.position.set(0, -g.bodyHeight * 0.44, magZ);
      root.add(magMesh);
    } else {
      const magMesh = new THREE.Mesh(
        trackGeo(createBeveledExtrude(magW, magH, magD, 0.003)),
        polymerMat,
      );
      magMesh.position.set(0, -g.bodyHeight * 0.5 - magH * 0.44, isPistol ? gripZ + 0.01 : magZ);
      if (isPistol) magMesh.rotation.x = 0.28;
      root.add(magMesh);
    }
  }

  // =========================================================================
  // 7. PORTED MUZZLE BRAKE / SUPPRESSOR / FLASH HIDER
  // =========================================================================
  let muzzleEndZ = -g.bodyLength * 0.5 - effectiveBarrelLen;
  if (!isLauncher) {
    if (attachments.muzzle === 'suppressor') {
      const supLen = 0.175;
      const supGeo = trackGeo(new THREE.CylinderGeometry(effectiveBarrelRad * 1.75, effectiveBarrelRad * 1.82, supLen, 16));
      supGeo.rotateX(Math.PI / 2);
      const sup = new THREE.Mesh(supGeo, polymerMat);
      sup.position.set(0, g.bodyHeight * 0.14, muzzleEndZ - supLen * 0.46);
      root.add(sup);

      // Heat-treated mounting collar ring
      const collarGeo = trackGeo(new THREE.CylinderGeometry(effectiveBarrelRad * 1.95, effectiveBarrelRad * 1.95, 0.022, 16));
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, steelMat);
      collar.position.set(0, g.bodyHeight * 0.14, muzzleEndZ - 0.01);
      root.add(collar);
      muzzleEndZ -= supLen * 0.92;
    } else {
      // Tactical Multi-Port Muzzle Brake (always give barrels a detailed muzzle device!)
      const isHeavy = attachments.muzzle === 'compensator' || attachments.muzzle === 'heavy_brake' || isSniper;
      const brakeLen = isHeavy ? 0.068 : 0.044;
      const brakeW = effectiveBarrelRad * (isHeavy ? 3.1 : 2.3);
      const brakeH = effectiveBarrelRad * (isHeavy ? 2.55 : 2.3);
      const brake = new THREE.Mesh(
        trackGeo(createBeveledExtrude(brakeW, brakeH, brakeLen, 0.0025)),
        gunmetalMat,
      );
      brake.position.set(0, g.bodyHeight * 0.14, muzzleEndZ - brakeLen * 0.45);
      root.add(brake);

      // Dark gas baffle ports along sides of muzzle brake
      for (let i = 0; i < (isHeavy ? 3 : 2); i++) {
        const port = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(brakeW + 0.002, brakeH * 0.48, 0.009)),
          cavityMat,
        );
        port.position.set(0, g.bodyHeight * 0.14, muzzleEndZ - 0.014 - i * 0.016);
        root.add(port);
      }
      muzzleEndZ -= brakeLen * 0.9;
    }

    // Dark recessed barrel muzzle bore
    const bore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(effectiveBarrelRad * 0.72, 12)), cavityMat);
    bore.rotation.y = Math.PI;
    bore.position.set(0, g.bodyHeight * 0.14, muzzleEndZ - 0.002);
    root.add(bore);
  }

  // =========================================================================
  // 8. UNDER-BARREL FOREGRIP / BIPOD
  // =========================================================================
  const gripAttachZ = -g.bodyLength * 0.5 - handguardLen * 0.52;
  if (attachments.grip !== 'none' && !isPistol && !isLauncher) {
    if (attachments.grip === 'angled') {
      const ag = new THREE.Mesh(trackGeo(createBeveledExtrude(0.03, 0.036, 0.1, 0.004)), polymerMat);
      ag.position.set(0, -g.bodyHeight * 0.46 - 0.016, gripAttachZ);
      ag.rotation.x = -0.24;
      root.add(ag);
    } else if (attachments.grip === 'bipod') {
      const mount = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.02, 0.04)), gunmetalMat);
      mount.position.set(0, -g.bodyHeight * 0.46 - 0.008, gripAttachZ - 0.04);
      root.add(mount);
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.007, 0.145, 8)), gunmetalMat);
        leg.position.set(side * 0.034, -g.bodyHeight * 0.46 - 0.056, gripAttachZ - 0.04);
        leg.rotation.z = side * 0.28;
        root.add(leg);
      }
    } else {
      const vgH = attachments.grip === 'stubby' ? 0.068 : 0.105;
      const vg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.017, vgH, 12)), polymerMat);
      vg.position.set(0, -g.bodyHeight * 0.46 - vgH * 0.5, gripAttachZ);
      root.add(vg);
    }
  }

  // =========================================================================
  // 9. WEAPON-AUTHENTIC 3D IRON SIGHTS & ALL 9 RED DOT / HOLO OPTIC HOUSINGS
  // =========================================================================
  const buildMountedOpticOrIrons = (
    rearRailY: number,
    frontRailY: number,
    rearZ: number,
    frontZ: number,
  ): { group: THREE.Group; sightLineY: number } => {
    const sightGroup = new THREE.Group();
    const optic = attachments.optic;
    const isDotOptic =
      optic === 'red_dot_sight' ||
      optic === 'crimson_trace_cts-1550_red_dot_sight' ||
      optic === 'red_dot' ||
      optic === 'red_dot_2' ||
      optic === 'red_dot_3' ||
      optic === 'red_dot_4' ||
      optic === 'red_dot_5' ||
      optic === 'red_dot_6';
    const isHoloOptic = optic === 'holo_1' || optic === 'holo' || optic === 'holo_3';

    if (isDotOptic || isHoloOptic) {
      const z = Math.min(rearZ - 0.025, -0.02);
      const railY = rearRailY;
      // Extend mount base 14mm down into receiver mesh so optic is physically bolted flush with zero air gap!
      const embedDepth = 0.014;
      const baseH = 0.012;
      const sightLineY = railY + baseH + (isHoloOptic ? 0.023 : 0.02);

      // Solid rail riser block sunk into receiver
      const railPedestal = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.026, embedDepth + 0.004, 0.068)),
        gunmetalMat,
      );
      railPedestal.position.set(0, railY - embedDepth * 0.5, z);
      sightGroup.add(railPedestal);

      // Rail mount base (blue-steel tint for Holo 3, matte polymer/gunmetal for others)
      const holoBlueMat =
        optic === 'holo_3'
          ? trackMat(
              new THREE.MeshStandardMaterial({
                color: new THREE.Color('#273142'),
                roughness: 0.52,
                metalness: 0.42,
              }),
            )
          : polymerMat;

      if (optic === 'red_dot_4' || optic === 'holo_1') {
        const rad = optic === 'holo_1' ? 0.02 : 0.0155;
        const tubeLen = optic === 'holo_1' ? 0.068 : 0.064;
        const base = new THREE.Mesh(trackGeo(createBeveledExtrude(0.034, baseH, tubeLen * 0.85, 0.0025)), gunmetalMat);
        base.position.set(0, railY + baseH * 0.5, z);
        sightGroup.add(base);

        for (const dz of [-tubeLen * 0.42, 0, tubeLen * 0.42]) {
          const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(rad, 0.0036, 10, 24)), polymerMat);
          ring.position.set(0, sightLineY, z + dz);
          sightGroup.add(ring);
        }
        const dial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0085, 0.009, 0.008, 14)), gunmetalMat);
        dial.position.set(0, sightLineY + rad + 0.004, z + 0.008);
        sightGroup.add(dial);
        const sideCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.01, 12)), steelMat);
        sideCap.rotation.z = Math.PI / 2;
        sideCap.position.set(rad + 0.004, sightLineY, z);
        sightGroup.add(sideCap);

        const glass = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(rad * 0.88, 20)), lensGlassMat);
        glass.position.set(0, sightLineY, z - 0.006);
        glass.renderOrder = 2;
        sightGroup.add(glass);
      } else if (optic === 'red_dot_5') {
        const base = new THREE.Mesh(trackGeo(createBeveledExtrude(0.038, baseH, 0.062, 0.0025)), gunmetalMat);
        base.position.set(-0.004, railY + baseH * 0.5, z);
        sightGroup.add(base);
        const emitter = new THREE.Mesh(trackGeo(createBeveledExtrude(0.015, 0.018, 0.044, 0.0025)), polymerMat);
        emitter.position.set(-0.022, railY + baseH + 0.007, z + 0.004);
        sightGroup.add(emitter);
        const hoodArc = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(0.019, 0.0024, 8, 22, Math.PI * 1.32)),
          polymerMat,
        );
        hoodArc.position.set(0, sightLineY, z - 0.006);
        hoodArc.rotation.z = -Math.PI * 0.14;
        sightGroup.add(hoodArc);

        const glass = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.0175, 18)), lensGlassMat);
        glass.position.set(0, sightLineY, z - 0.006);
        glass.renderOrder = 2;
        sightGroup.add(glass);
      } else if (optic === 'red_dot_2' || optic === 'red_dot_3' || optic === 'red_dot_6') {
        const isDome = optic === 'red_dot_3';
        const isDouble = optic === 'red_dot_6';
        const w = isDome ? 0.034 : 0.042;
        const h = isDome ? 0.036 : 0.032;
        const base = new THREE.Mesh(trackGeo(createBeveledExtrude(w, baseH, 0.056, 0.0025)), gunmetalMat);
        base.position.set(0, railY + baseH * 0.5, z);
        sightGroup.add(base);

        for (const s of [-1, 1]) {
          const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0036, h * 0.56, 0.014)), polymerMat);
          post.position.set(s * (w * 0.44), railY + baseH + h * 0.28, z - 0.008);
          sightGroup.add(post);
        }
        const archRad = w * 0.44;
        const arch = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(archRad, 0.0028, 8, 18, Math.PI)),
          polymerMat,
        );
        arch.position.set(0, railY + baseH + h * 0.54, z - 0.008);
        sightGroup.add(arch);

        if (isDouble) {
          const outerArch = new THREE.Mesh(
            trackGeo(new THREE.TorusGeometry(archRad + 0.0042, 0.0026, 8, 18, Math.PI)),
            gunmetalMat,
          );
          outerArch.position.set(0, railY + baseH + h * 0.54, z - 0.008);
          sightGroup.add(outerArch);
        }

        const glass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w * 0.78, h * 0.8)), lensGlassMat);
        glass.position.set(0, sightLineY, z - 0.008);
        glass.renderOrder = 2;
        sightGroup.add(glass);
      } else {
        const w = optic === 'holo_3' ? 0.056 : optic === 'holo' ? 0.046 : 0.042;
        const h = optic === 'holo' ? 0.042 : optic === 'holo_3' ? 0.038 : 0.031;
        const d = isHoloOptic ? 0.072 : 0.052;
        const wall = isHoloOptic ? 0.0058 : 0.0034;

        const base = new THREE.Mesh(trackGeo(createBeveledExtrude(w, baseH + (isHoloOptic ? 0.006 : 0), d, 0.0025)), holoBlueMat);
        base.position.set(0, railY + (baseH + (isHoloOptic ? 0.006 : 0)) * 0.5, z);
        sightGroup.add(base);

        for (const s of [-1, 1]) {
          const pillar = new THREE.Mesh(
            trackGeo(createBeveledExtrude(wall, h, d * (isHoloOptic ? 0.62 : 0.3), 0.0014)),
            holoBlueMat,
          );
          pillar.position.set(s * (w * 0.45), sightLineY, z - 0.004);
          sightGroup.add(pillar);
        }
        const topHood = new THREE.Mesh(
          trackGeo(createBeveledExtrude(w, wall, d * (isHoloOptic ? 0.62 : 0.3), 0.0014)),
          holoBlueMat,
        );
        topHood.position.set(0, sightLineY + h * 0.48, z - 0.004);
        sightGroup.add(topHood);

        if (isHoloOptic) {
          for (const bx of [-0.011, 0, 0.011]) {
            const btn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.007, 0.007, 0.004)), steelMat);
            btn.position.set(bx, railY + baseH * 0.85, z + d * 0.51);
            sightGroup.add(btn);
          }
          const knob = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 10)), steelMat);
          knob.rotation.z = Math.PI / 2;
          knob.position.set(w * 0.52, railY + baseH, z);
          sightGroup.add(knob);
        }

        const glass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w * 0.78, h * 0.82)), lensGlassMat);
        glass.position.set(0, sightLineY, z - 0.008);
        glass.renderOrder = 2;
        sightGroup.add(glass);
      }

      const railReticleTuning =
        activeReticleTuning ??
        getDefaultReticleTuning(activeReticleKey ?? optic);
      const railReticle = createAdjustableReticle(
        new THREE.Vector3(0, sightLineY, z - 0.006),
        railReticleTuning,
        1.15,
        '__rail_optic_reticle__',
      );
      sightGroup.add(railReticle.group);
      registerReticleController(railReticle);

      return { group: sightGroup, sightLineY };
    }

    if (optic === 'acog' || optic === 'sniper_8x' || optic === 'thermal') {
      const railY = rearRailY;
      const isLong = optic === 'sniper_8x';
      const tubeLen = isLong ? 0.24 : 0.15;
      const tubeRad = isLong ? 0.019 : 0.017;
      const scopeY = railY + 0.034;
      const z = Math.min(rearZ - 0.02, -0.025);

      for (const rz of [-tubeLen * 0.26, tubeLen * 0.24]) {
        const mountBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.034, 0.018)), gunmetalMat);
        mountBase.position.set(0, railY + 0.004, z + rz);
        sightGroup.add(mountBase);
        const ringGeo = trackGeo(new THREE.CylinderGeometry(tubeRad * 1.18, tubeRad * 1.18, 0.016, 14));
        ringGeo.rotateX(Math.PI / 2);
        const ring = new THREE.Mesh(ringGeo, gunmetalMat);
        ring.position.set(0, scopeY, z + rz);
        sightGroup.add(ring);
      }

      const bodyGeo = trackGeo(new THREE.CylinderGeometry(tubeRad, tubeRad, tubeLen, 16));
      bodyGeo.rotateX(Math.PI / 2);
      const scopeTube = new THREE.Mesh(bodyGeo, polymerMat);
      scopeTube.position.set(0, scopeY, z);
      sightGroup.add(scopeTube);

      const objGeo = trackGeo(new THREE.CylinderGeometry(tubeRad * 1.38, tubeRad, 0.055, 16));
      objGeo.rotateX(Math.PI / 2);
      const objBell = new THREE.Mesh(objGeo, polymerMat);
      objBell.position.set(0, scopeY, z - tubeLen * 0.5 - 0.02);
      sightGroup.add(objBell);

      const eyeGeo = trackGeo(new THREE.CylinderGeometry(tubeRad, tubeRad * 1.24, 0.044, 16));
      eyeGeo.rotateX(Math.PI / 2);
      const eyeBell = new THREE.Mesh(eyeGeo, polymerMat);
      eyeBell.position.set(0, scopeY, z + tubeLen * 0.5 + 0.016);
      sightGroup.add(eyeBell);

      const lens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(tubeRad * 1.05, 16)), lensGlassMat);
      lens.position.set(0, scopeY, z + tubeLen * 0.5 + 0.039);
      lens.renderOrder = 2;
      sightGroup.add(lens);

      const topTurret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.016, 12)), steelMat);
      topTurret.position.set(0, scopeY + tubeRad + 0.006, z);
      sightGroup.add(topTurret);

      const sideTurret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 12)), steelMat);
      sideTurret.rotation.z = Math.PI / 2;
      sideTurret.position.set(tubeRad + 0.005, scopeY, z);
      sightGroup.add(sideTurret);

      return { group: sightGroup, sightLineY: scopeY };
    }

    // =======================================================================
    // AUTHENTIC WEAPON-SPECIFIC 3D IRON SIGHTS (Physically sunk into receiver/barrel + aligned on sightLineY!)
    // =======================================================================
    if (isLauncher) {
      return { group: sightGroup, sightLineY: rearRailY + 0.02 };
    }

    const wid = weapon.id;

    // 1. FN P90 / HK G36: Integrated factory tubular bullpup / carry-handle optic bolted flush to receiver!
    if (wid === 'smg_p90_pdw' || wid === 'ar_valkyrie_b') {
      const isP90 = wid === 'smg_p90_pdw';
      const railY = rearRailY;
      const sightLineY = railY + (isP90 ? 0.028 : 0.026);
      const z = Math.min(rearZ - 0.02, -0.02);
      const bridge = new THREE.Mesh(trackGeo(createBeveledExtrude(0.032, 0.028, 0.066, 0.0025)), polymerMat);
      bridge.position.set(0, railY - 0.002, z);
      sightGroup.add(bridge);

      const rad = 0.016;
      for (const dz of [-0.022, 0, 0.022]) {
        const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(rad, 0.0034, 10, 22)), polymerMat);
        ring.position.set(0, sightLineY, z + dz);
        sightGroup.add(ring);
      }
      const glass = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(rad * 0.88, 18)), lensGlassMat);
      glass.position.set(0, sightLineY, z);
      glass.renderOrder = 2;
      sightGroup.add(glass);

      const retMat = isP90 ? tritiumGreenMat : reticleGlowMat;
      const dot = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.0018, 12)), retMat);
      dot.position.set(0, sightLineY, z - 0.002);
      dot.renderOrder = 3;
      sightGroup.add(dot);
      const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.0062, 0.0074, 20)), retMat);
      ring.position.set(0, sightLineY, z - 0.002);
      ring.renderOrder = 3;
      sightGroup.add(ring);
      return { group: sightGroup, sightLineY };
    }

    // Both foresight tip and rear sight aperture share ONE exact sightLineY, seated tightly onto the factory rail!
    const topRailMax = Math.max(rearRailY, frontRailY);
    const sightHeight = wid === 'ar_scarab_h' ? 0.017 : wid === 'ar_kestrel47' ? 0.012 : 0.015;
    const sightLineY = topRailMax + sightHeight;

    // --- FRONT SIGHT (FORESIGHT) — Base sunk 22mm into frontRailY, tip at exact sightLineY ---
    const frontEmbedBottom = frontRailY - 0.022;
    const frontTowerH = Math.max(0.016, sightLineY - frontEmbedBottom);
    const frontBaseH = Math.max(0.014, (sightLineY - 0.009) - frontEmbedBottom);
    const frontBlock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.015, frontBaseH, 0.014)), gunmetalMat);
    frontBlock.position.set(0, frontEmbedBottom + frontBaseH * 0.5, frontZ);
    sightGroup.add(frontBlock);

    const frontPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0026, frontTowerH, 0.005)), gunmetalMat);
    frontPost.position.set(0, frontEmbedBottom + frontTowerH * 0.5, frontZ);
    sightGroup.add(frontPost);

    const frontTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0016, 8, 8)), tritiumGreenMat);
    frontTip.position.set(0, sightLineY, frontZ + 0.0022);
    sightGroup.add(frontTip);

    if (wid === 'smg_mp5_k' || wid === 'ar_fal_osw' || wid === 'ar_scarab_h' || wid === 'smg_mp7_pdw') {
      const hood = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0102, 0.0018, 8, 20)), gunmetalMat);
      hood.position.set(0, sightLineY, frontZ);
      sightGroup.add(hood);
    } else if (wid === 'ar_kestrel47') {
      const akHood = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.0086, 0.0018, 8, 18, Math.PI * 1.35)),
        gunmetalMat,
      );
      akHood.position.set(0, sightLineY, frontZ);
      akHood.rotation.z = -Math.PI * 0.175;
      sightGroup.add(akHood);
    } else if (wid === 'ar_vx4' || wid === 'ar_m16_legacy' || wid === 'ar_honey_s') {
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0028, 0.018, 0.007)), gunmetalMat);
        wing.position.set(s * 0.0085, sightLineY - 0.003, frontZ);
        wing.rotation.z = -s * 0.14;
        sightGroup.add(wing);
      }
    } else if (!isPistol) {
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0028, 0.017, 0.0065)), gunmetalMat);
        ear.position.set(s * 0.0084, sightLineY - 0.004, frontZ);
        sightGroup.add(ear);
      }
    }

    // --- REAR SIGHT — Base sunk 22mm into rearRailY, aperture center at exact sightLineY ---
    const rearEmbedBottom = rearRailY - 0.022;
    const rearBaseH = Math.max(0.016, (sightLineY - 0.007) - rearEmbedBottom);
    const rearBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, rearBaseH, 0.016)), gunmetalMat);
    rearBase.position.set(0, rearEmbedBottom + rearBaseH * 0.5, rearZ);
    sightGroup.add(rearBase);

    if (wid === 'smg_mp5_k' || wid === 'ar_fal_osw' || wid === 'ar_scarab_h') {
      const diopter = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.012, 0.0026, 8, 22)), gunmetalMat);
      diopter.position.set(0, sightLineY, rearZ);
      sightGroup.add(diopter);
      if (wid === 'ar_scarab_h') {
        for (const s of [-1, 1]) {
          const knob = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.007, 10)), steelMat);
          knob.rotation.z = Math.PI / 2;
          knob.position.set(s * 0.016, sightLineY - 0.01, rearZ);
          sightGroup.add(knob);
        }
      }
    } else if (wid === 'ar_kestrel47') {
      for (const s of [-1, 1]) {
        const leaf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.014, 0.01)), gunmetalMat);
        leaf.position.set(s * 0.009, sightLineY - 0.006, rearZ);
        sightGroup.add(leaf);
        const rDot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0014, 6, 6)), tritiumGreenMat);
        rDot.position.set(s * 0.0065, sightLineY - 0.002, rearZ + 0.0055);
        sightGroup.add(rDot);
      }
    } else {
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0032, 0.016, 0.011)), gunmetalMat);
        wing.position.set(s * 0.0115, sightLineY - 0.002, rearZ);
        sightGroup.add(wing);
        const rDot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0014, 6, 6)), tritiumGreenMat);
        rDot.position.set(s * 0.0115, sightLineY, rearZ + 0.006);
        sightGroup.add(rDot);
      }
      if (!isPistol && wid !== 'smg_ump45') {
        const peep = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0082, 0.0015, 8, 18)), gunmetalMat);
        peep.position.set(0, sightLineY, rearZ);
        sightGroup.add(peep);
      }
    }

    return { group: sightGroup, sightLineY };
  };

  // Mount procedural weapon's optic / iron sights
  const procRailY = g.bodyHeight * 0.5 + 0.012;
  const procRearZ = g.bodyLength * 0.34;
  const procFrontZ = isPistol ? -g.bodyLength * 0.42 : -g.bodyLength * 0.5 - handguardLen * 0.88;
  const procSights = buildMountedOpticOrIrons(procRailY, procRailY, procRearZ, procFrontZ);
  root.add(procSights.group);

  // =========================================================================
  // 10. REAL FIRST-PERSON TACTICAL OPERATOR ARMS & MULTI-FINGER GLOVED HANDS
  // =========================================================================
  // Create operator arm materials ONCE per viewmodel & track disposable arm geometries separately
  // so live 60 FPS hand-position slider drags never leak duplicate materials or geometries on the GPU.
  const activeArmGeometries: THREE.BufferGeometry[] = [];
  const disposeArmGeometries = () => {
    for (const geo of activeArmGeometries) geo.dispose();
    activeArmGeometries.length = 0;
  };
  const trackArmGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    activeArmGeometries.push(g);
    return g;
  };

  let cachedArmMaterials: {
    sleeveMat: THREE.MeshStandardMaterial;
    cuffMat: THREE.MeshStandardMaterial;
    skinMat: THREE.MeshStandardMaterial;
    gloveMat: THREE.MeshStandardMaterial;
    palmPadMat: THREE.MeshStandardMaterial;
    knuckleMat: THREE.MeshStandardMaterial;
  } | null = null;

  const getArmMaterials = () => {
    if (cachedArmMaterials) return cachedArmMaterials;
    // Darker, gritty matte tactical combat-shirt & glove palettes (zero plastic tan/orange glare)
    const opPalettes: Record<string, { sleeve: string; cuff: string; glove: string; knuckle: string }> = {
      spector_recon: { sleeve: '#252d24', cuff: '#181e17', glove: '#15181a', knuckle: '#283028' },
      vanguard_breacher: { sleeve: '#383026', cuff: '#26201a', glove: '#171615', knuckle: '#332d25' },
      ironclad_heavy: { sleeve: '#31302c', cuff: '#22211e', glove: '#161719', knuckle: '#32312d' },
      shadow_infiltrator: { sleeve: '#181c22', cuff: '#101318', glove: '#101216', knuckle: '#232931' },
      stitch_medic: { sleeve: '#2a1f20', cuff: '#1c1415', glove: '#151417', knuckle: '#302325' },
    };
    const opPal = opPalettes[options.operatorId ?? 'spector_recon'] ?? opPalettes.spector_recon;

    cachedArmMaterials = {
      sleeveMat: trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(opPal.sleeve),
          normalMap: sharedTex.polymerNormal,
          normalScale: new THREE.Vector2(0.55, 0.55),
          bumpMap: sharedTex.polymerBump,
          bumpScale: 0.012,
          roughnessMap: sharedTex.polymerRough,
          roughness: 0.94,
          metalness: 0.03,
          envMapIntensity: 0.72,
        }),
      ),
      cuffMat: trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(opPal.cuff),
          normalMap: sharedTex.polymerNormal,
          normalScale: new THREE.Vector2(0.45, 0.45),
          bumpMap: sharedTex.polymerBump,
          bumpScale: 0.01,
          roughnessMap: sharedTex.polymerRough,
          roughness: 0.92,
          metalness: 0.04,
          envMapIntensity: 0.7,
        }),
      ),
      skinMat: trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color('#9c745a'),
          roughness: 0.82,
          metalness: 0.02,
          envMapIntensity: 0.65,
        }),
      ),
      gloveMat: trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(opPal.glove),
          normalMap: sharedTex.polymerNormal,
          normalScale: new THREE.Vector2(0.42, 0.42),
          bumpMap: sharedTex.polymerBump,
          bumpScale: 0.008,
          roughnessMap: sharedTex.polymerRough,
          roughness: 0.88,
          metalness: 0.05,
          envMapIntensity: 0.75,
        }),
      ),
      palmPadMat: trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color('#22262c'),
          roughness: 0.95,
          metalness: 0.03,
          envMapIntensity: 0.65,
        }),
      ),
      knuckleMat: trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(opPal.knuckle),
          roughness: 0.56,
          metalness: 0.18,
          envMapIntensity: 0.8,
        }),
      ),
    };
    return cachedArmMaterials;
  };

  const buildOperatorArms = (
    rightGrip: THREE.Vector3,
    leftSupport: THREE.Vector3,
    handguardHalfWidth: number,
    gripStyle: 'rifle' | 'pistol' | 'chainsaw' = isPistol ? 'pistol' : 'rifle',
    hasForegrip = false,
    handRotation?: WeaponHandRotation,
  ): THREE.Group => {
    const isPistolPose = gripStyle === 'pistol';
    const isChainsawPose = gripStyle === 'chainsaw';
    const { sleeveMat, cuffMat, skinMat, gloveMat, palmPadMat, knuckleMat } = getArmMaterials();

    const armsGroup = new THREE.Group();
    armsGroup.name = '__operator_arms__';
    const yAxis = new THREE.Vector3(0, 1, 0);

    // Clean, clip-free anatomical tactical forearm: matte glove cuff -> snug wrist -> textured ripstop combat sleeve
    const buildAnatomicalForearm = (
      wrist: THREE.Vector3,
      elbow: THREE.Vector3,
      isLeft: boolean,
    ) => {
      const dir = new THREE.Vector3().subVectors(elbow, wrist);
      const totalLen = dir.length();
      const quat = new THREE.Quaternion().setFromUnitVectors(yAxis, dir.clone().normalize());

      const addSegment = (
        t0: number,
        t1: number,
        rStart: number,
        rEnd: number,
        mat: THREE.Material,
        scaleX = 1.1,
        scaleZ = 0.88,
      ) => {
        const segLen = Math.max(0.008, (t1 - t0) * totalLen);
        const pos = new THREE.Vector3().lerpVectors(wrist, elbow, (t0 + t1) * 0.5);
        const mesh = new THREE.Mesh(
          trackArmGeo(new THREE.CylinderGeometry(rEnd, rStart, segLen, 16)),
          mat,
        );
        mesh.position.copy(pos);
        mesh.quaternion.copy(quat);
        mesh.scale.set(scaleX, 1, scaleZ);
        armsGroup.add(mesh);
      };

      // 1. Snug tactical glove wrist closure (zero protruding watch/bezel clipping)
      addSegment(0.0, 0.11, 0.03, 0.032, gloveMat, 1.1, 0.86);
      // 2. Narrow transition wrist band
      addSegment(0.10, 0.17, 0.029, 0.032, skinMat, 1.08, 0.85);
      // 3. Fitted tactical combat-shirt sleeve cuff
      addSegment(0.16, 0.27, 0.036, 0.039, cuffMat, 1.12, 0.9);
      // 4. Lower contoured ripstop sleeve with fabric fold taper
      addSegment(0.26, 0.64, 0.038, 0.048, sleeveMat, 1.12, 0.9);
      // 5. Upper forearm sleeve toward elbow
      addSegment(0.62, 1.0, 0.048, 0.055, sleeveMat, 1.1, 0.92);

      // 6. Seamless wrist + elbow + upper-arm transition
      const wristCap = new THREE.Mesh(trackArmGeo(new THREE.SphereGeometry(0.031, 12, 10)), gloveMat);
      wristCap.position.copy(wrist);
      armsGroup.add(wristCap);

      const elbowCap = new THREE.Mesh(trackArmGeo(new THREE.SphereGeometry(0.056, 14, 12)), sleeveMat);
      elbowCap.position.copy(elbow);
      armsGroup.add(elbowCap);

      const shoulder = elbow.clone().add(new THREE.Vector3(isLeft ? -0.055 : 0.055, -0.045, 0.24));
      const upperDir = new THREE.Vector3().subVectors(shoulder, elbow);
      const upperLen = upperDir.length();
      const upperQuat = new THREE.Quaternion().setFromUnitVectors(yAxis, upperDir.clone().normalize());
      const upperArm = new THREE.Mesh(
        trackArmGeo(new THREE.CylinderGeometry(0.064, 0.055, upperLen, 16)),
        sleeveMat,
      );
      upperArm.position.copy(new THREE.Vector3().lerpVectors(elbow, shoulder, 0.5));
      upperArm.quaternion.copy(upperQuat);
      upperArm.scale.set(1.1, 1, 0.92);
      armsGroup.add(upperArm);
    };

    // Helper to add a 2-phalange articulated gloved finger
    const addFinger = (
      parent: THREE.Group,
      basePos: THREE.Vector3,
      len1: number,
      len2: number,
      radius: number,
      rot1: [number, number, number],
      curl2X: number,
    ) => {
      const fRoot = new THREE.Group();
      fRoot.position.copy(basePos);
      fRoot.rotation.set(rot1[0], rot1[1], rot1[2]);

      const phalange1 = new THREE.Mesh(
        trackArmGeo(new THREE.CapsuleGeometry(radius, len1, 4, 8)),
        gloveMat,
      );
      phalange1.position.set(0, -len1 * 0.5, 0);
      fRoot.add(phalange1);

      const joint = new THREE.Group();
      joint.position.set(0, -len1, 0);
      joint.rotation.x = curl2X;

      const phalange2 = new THREE.Mesh(
        trackArmGeo(new THREE.CapsuleGeometry(radius * 0.9, len2, 4, 8)),
        palmPadMat,
      );
      phalange2.position.set(0, -len2 * 0.5, 0);
      joint.add(phalange2);

      fRoot.add(joint);
      parent.add(fRoot);
    };

    // --- RIGHT TRIGGER HAND & FOREARM (snug rear pistol grip, zero protruding blocks) ---
    const rHand = new THREE.Group();
    rHand.position.copy(rightGrip);
    if (handRotation?.right) {
      rHand.rotation.set(...handRotation.right);
    }

    const rPalm = new THREE.Mesh(
      trackArmGeo(createBeveledExtrude(0.044, 0.054, 0.058, 0.008)),
      gloveMat,
    );
    rPalm.position.set(0.004, -0.004, 0.004);
    rPalm.rotation.set(0.2, -0.08, -0.05);
    rHand.add(rPalm);

    // Flush low-profile molded knuckle domes (no boxy floating wrist/knuckle cubes)
    for (let i = 0; i < 4; i++) {
      const dome = new THREE.Mesh(trackArmGeo(new THREE.SphereGeometry(0.0062, 8, 8)), knuckleMat);
      dome.position.set(0.024, 0.012 - i * 0.0125, -0.01 + i * 0.002);
      rHand.add(dome);
    }

    // Trigger finger (index) resting near trigger guard + 3 grip fingers curled around pistol grip
    addFinger(rHand, new THREE.Vector3(0.018, 0.013, -0.015), 0.025, 0.019, 0.007, [Math.PI * 0.54, 0, 0.16], -0.45);
    addFinger(rHand, new THREE.Vector3(0.016, 0.0, -0.017), 0.024, 0.019, 0.007, [Math.PI * 0.5, 0.52, 0.35], 1.15);
    addFinger(rHand, new THREE.Vector3(0.015, -0.013, -0.014), 0.022, 0.018, 0.0066, [Math.PI * 0.5, 0.56, 0.38], 1.2);
    addFinger(rHand, new THREE.Vector3(0.013, -0.025, -0.01), 0.018, 0.014, 0.0062, [Math.PI * 0.5, 0.6, 0.42], 1.22);
    // Thumb wrapping over backstrap
    addFinger(rHand, new THREE.Vector3(-0.009, 0.012, 0.017), 0.022, 0.017, 0.0078, [0.95, -0.55, -0.62], 0.42);

    armsGroup.add(rHand);

    const rWrist = rightGrip.clone().add(new THREE.Vector3(0.012, -0.02, 0.03));
    const rElbow = rightGrip.clone().add(
      isPistolPose
        ? new THREE.Vector3(0.115, -0.155, 0.21)
        : isChainsawPose
        ? new THREE.Vector3(0.15, -0.19, 0.24)
        : new THREE.Vector3(0.13, -0.17, 0.225),
    );
    buildAnatomicalForearm(rWrist, rElbow, false);

    // --- LEFT SUPPORT HAND & FOREARM (conditional: front foregrip wrap vs underbarrel cup vs pistol wrap) ---
    const lHand = new THREE.Group();
    lHand.position.copy(leftSupport);
    if (handRotation?.left) {
      lHand.rotation.set(...handRotation.left);
    } else if (isChainsawPose) {
      lHand.rotation.set(0.14, 0.16, 0.48);
    }

    const lPalm = new THREE.Mesh(
      trackArmGeo(createBeveledExtrude(0.05, 0.038, 0.062, 0.008)),
      gloveMat,
    );
    lPalm.position.set(-0.004, -0.008, 0.004);
    lPalm.rotation.set(0.08, 0.12, isPistolPose ? 0.12 : hasForegrip ? -0.42 : -0.18);
    lHand.add(lPalm);

    // Suede grip palm pad
    const lPad = new THREE.Mesh(
      trackArmGeo(createBeveledExtrude(0.044, 0.012, 0.048, 0.004)),
      palmPadMat,
    );
    lPad.position.set(0.0, 0.005, 0.002);
    lPad.rotation.set(0.06, 0.1, isPistolPose ? 0.1 : hasForegrip ? -0.38 : -0.16);
    lHand.add(lPad);

    if (isPistolPose) {
      // Two-handed pistol/plasma support wrap cradling the right grip
      for (let i = 0; i < 4; i++) {
        addFinger(
          lHand,
          new THREE.Vector3(0.006, 0.008 - i * 0.012, -0.017),
          0.021,
          0.017,
          0.0065,
          [Math.PI * 0.48, -0.45, -0.32],
          -1.05,
        );
      }
    } else if (hasForegrip && !isChainsawPose) {
      // Vertical / angled front foregrip wrap (curled snugly around front grip post)
      addFinger(lHand, new THREE.Vector3(-0.012, 0.016, 0.014), 0.023, 0.018, 0.0076, [0.75, 0.45, 0.32], 0.48);
      for (let i = 0; i < 4; i++) {
        addFinger(
          lHand,
          new THREE.Vector3(-0.014, 0.012 - i * 0.0125, -0.014),
          0.023,
          0.018,
          i === 3 ? 0.0062 : 0.0069,
          [Math.PI * 0.48, -0.52, -0.34],
          1.15,
        );
      }
    } else {
      // Clean underbarrel / handguard cup directly below barrel (or chainsaw top bar wrap)
      addFinger(
        lHand,
        new THREE.Vector3(-Math.min(0.024, handguardHalfWidth * 0.66), 0.007, 0.013),
        0.024,
        0.019,
        0.0078,
        [-0.9, 0.16, -0.32],
        -0.55,
      );
      for (let i = 0; i < 4; i++) {
        const zOff = -0.02 + i * 0.0135;
        const fLen = i === 3 ? 0.019 : 0.024;
        addFinger(
          lHand,
          new THREE.Vector3(0.015, -0.008, zOff),
          fLen,
          fLen * 0.82,
          i === 3 ? 0.0062 : 0.0069,
          [0, 0, Math.PI * 0.64],
          -0.85,
        );
      }
    }

    armsGroup.add(lHand);

    const lWrist = leftSupport.clone().add(
      isChainsawPose
        ? new THREE.Vector3(-0.024, -0.018, 0.022)
        : hasForegrip
        ? new THREE.Vector3(-0.014, -0.02, 0.026)
        : new THREE.Vector3(-0.012, -0.014, 0.026),
    );
    const lElbow = leftSupport.clone().add(
      isPistolPose
        ? new THREE.Vector3(-0.115, -0.155, 0.21)
        : isChainsawPose
        ? new THREE.Vector3(-0.24, -0.24, 0.16)
        : new THREE.Vector3(-0.16, -0.165, 0.215),
    );
    buildAnatomicalForearm(lWrist, lElbow, true);

    return armsGroup;
  };

  const defaultProcRightAnchor = new THREE.Vector3(0.006, -g.bodyHeight * 0.5 - 0.052, gripZ + 0.004);
  const procSupportZ = isPistol
    ? gripZ - 0.01
    : isLauncher
    ? -0.05
    : -g.bodyLength * 0.5 - handguardLen * 0.34;
  const procSupportY = isPistol
    ? -g.bodyHeight * 0.5 - 0.058
    : -g.bodyHeight * 0.5 - 0.012;
  const defaultProcLeftAnchor = new THREE.Vector3(isPistol ? -0.016 : -0.012, procSupportY, procSupportZ);
  const defaultProcArmRadius = Math.max(0.024, g.bodyWidth * 0.56);

  if (options.showArms) {
    root.add(buildOperatorArms(defaultProcRightAnchor, defaultProcLeftAnchor, defaultProcArmRadius));
  }

  // =========================================================================
  // 11. SUBTLE COMPACT MUZZLE FLASH (Never obstructs ADS iron sights!)
  // =========================================================================
  const muzzleFlashGroup = new THREE.Group();
  const flashMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sharedTex.muzzleStar,
      color: 0xffd27d,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // Compact front star disk & side flame wisps
  const frontStar = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.085, 0.085)), flashMat);
  muzzleFlashGroup.add(frontStar);

  const sidePlaneGeo = trackGeo(new THREE.PlaneGeometry(0.10, 0.048));
  const flameH = new THREE.Mesh(sidePlaneGeo, flashMat);
  flameH.rotation.y = Math.PI / 2;
  flameH.position.z = -0.04;
  muzzleFlashGroup.add(flameH);

  const flameV = new THREE.Mesh(sidePlaneGeo, flashMat);
  flameV.rotation.y = Math.PI / 2;
  flameV.rotation.x = Math.PI / 2;
  flameV.position.z = -0.04;
  muzzleFlashGroup.add(flameV);

  const muzzlePoint = new THREE.Vector3(0, isLauncher ? 0.01 : g.bodyHeight * 0.14, muzzleEndZ - 0.02);
  muzzleFlashGroup.position.copy(muzzlePoint);
  muzzleFlashGroup.visible = false;
  muzzleFlashGroup.name = '__muzzle_flash__';
  root.add(muzzleFlashGroup);

  const ejectionPoint = new THREE.Vector3(g.bodyWidth * 0.62, g.bodyHeight * 0.24, -0.02);

  const modelHandle: BuiltWeaponModel = {
    root,
    muzzlePoint,
    muzzleFlashMesh: muzzleFlashGroup,
    ejectionPoint,
    adsOffsetY: -procSights.sightLineY,
    activeReticleKey,
    applyReticleTuning: (next: ReticleTuning) => {
      activeReticleTuning = next;
      for (const ctrl of activeReticleControllers) {
        ctrl.applyTuning(next);
      }
    },
    dispose: () => {
      disposed = true;
      disposeArmGeometries();
      for (const ctrl of activeReticleControllers) {
        ctrl.dispose();
      }
      activeReticleControllers.length = 0;
      glbDispose?.();
      glbDispose = null;
      geometries.forEach((geo) => geo.dispose());
      materials.forEach((mat) => mat.dispose());
    },
  };

  // Sample exact local-space top-center mesh surface Y of a sculpted GLB at a given Z station
  // so rear sights, front sights, and optics sit 100% physically fused onto the gun with zero air gap!
  const sampleGlbSurfaceY = (group: THREE.Group, targetZ: number, halfBandZ: number, fallbackY: number): number => {
    let maxY = -Infinity;
    const v = new THREE.Vector3();
    group.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const pos = mesh.geometry?.getAttribute?.('position');
      if (!pos) return;
      const step = Math.max(1, Math.floor(pos.count / 2400));
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        if (Math.abs(v.x) <= 0.045 && Math.abs(v.z - targetZ) <= halfBandZ) {
          if (v.y > maxY) maxY = v.y;
        }
      }
    });
    return Number.isFinite(maxY) ? maxY : fallbackY;
  };

  // Upgraded Hyper-Realistic Multi-Angle Weapon Assembly for the 3 modeled SMGs
  // (KRISS Vector G2 -> smg_vector_k, HK UMP-9 -> smg_ump45, QCW-05 -> smg_p90_pdw)
  let disposed = false;
  let glbDispose: (() => void) | null = null;
  const upgradedDef: UpgradedWeaponVisualDef | null = getUpgradedWeaponVisual(weapon.id);

  if (upgradedDef && !upgradedDef.glbUrl) {
    // Hide legacy procedural parts while keeping muzzle flash visible
    for (const child of root.children) {
      if (child === muzzleFlashGroup) continue;
      child.visible = false;
    }

    const upgradedGroup = new THREE.Group();
    upgradedGroup.name = '__upgraded_weapon_group__';
    root.add(upgradedGroup);

    const len = upgradedDef.length;
    const h = upgradedDef.height;
    const w = upgradedDef.width;
    const coreW = w * 0.76;
    // Calibrated default heights (refined once sideBundle aspect hydrates)
    const barrelFrac =
      upgradedDef.weaponId === 'smg_vector_k'
        ? 0.27
        : upgradedDef.weaponId === 'smg_ump45'
        ? 0.22
        : 0.12;
    const railFrac =
      upgradedDef.weaponId === 'smg_vector_k'
        ? 0.445
        : upgradedDef.weaponId === 'smg_ump45'
        ? 0.415
        : 0.465;

    const topRailY = h * railFrac;
    const barrelY = h * barrelFrac;

    const isMasteryCamo =
      attachments.camo === 'bo1_gold' ||
      attachments.camo === 'dark_matter' ||
      attachments.camo === 'diamond_mastery' ||
      attachments.camo === 'dark_aether';
    const hasCustomCamo = attachments.camo !== 'factory';

    const corePrimaryColor = hasCustomCamo && camo?.colorHex ? camo.colorHex : upgradedDef.receiverBaseHex;
    const coreAccentColor = hasCustomCamo && camo?.accentHex ? camo.accentHex : upgradedDef.accentHex;

    const coreBodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(corePrimaryColor),
        roughness: attachments.camo === 'gilded_brass' ? 0.28 : 0.52,
        metalness: attachments.camo === 'gilded_brass' ? 0.88 : 0.44,
        envMapIntensity: 1.0,
      }),
    );
    if (isMasteryCamo) {
      applyCamoFinishToMaterial(coreBodyMat, attachments.camo, camo?.colorHex, false);
    }

    const coreAccentMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(coreAccentColor),
        normalMap: sharedTex.polymerNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughnessMap: sharedTex.polymerRough,
        roughness: 0.68,
        metalness: 0.28,
        clearcoat: 0.14,
        clearcoatRoughness: 0.42,
        envMapIntensity: 1.1,
      }),
    );

    // Helper that mounts the volumetric 3D internal chassis tightly registered to exact side-plane height
    const coreChassisGroup = new THREE.Group();
    upgradedGroup.add(coreChassisGroup);
    const buildRegisteredCore = (sH: number) => {
      while (coreChassisGroup.children.length > 0) {
        coreChassisGroup.remove(coreChassisGroup.children[0]);
      }
      const bY = sH * barrelFrac;
      const rY = sH * railFrac;

      if (upgradedDef.weaponId === 'smg_vector_k') {
        // KRISS Vector G2: FDE upper spine + rectangular Osprey suppressor + compact stock spine (zero protruding edges)
        const upperSpine = new THREE.Mesh(
          trackGeo(createBeveledExtrude(coreW, sH * 0.2, len * 0.34, 0.003)),
          coreBodyMat,
        );
        upperSpine.position.set(0, rY - sH * 0.14, 0.03);
        coreChassisGroup.add(upperSpine);

        const shroudLen = len * 0.33;
        const shroud = new THREE.Mesh(
          trackGeo(createBeveledExtrude(coreW * 0.74, sH * 0.115, shroudLen, 0.0025)),
          coreAccentMat,
        );
        shroud.position.set(0, bY, -len * 0.48 + shroudLen * 0.5);
        coreChassisGroup.add(shroud);

        const bore = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.01, 12)),
          cavityMat,
        );
        bore.rotation.x = Math.PI / 2;
        bore.position.set(0, bY, -len * 0.485);
        coreChassisGroup.add(bore);

        const stockCore = new THREE.Mesh(
          trackGeo(createBeveledExtrude(coreW * 0.62, sH * 0.11, len * 0.17, 0.0025)),
          coreAccentMat,
        );
        stockCore.position.set(0, bY, len * 0.37);
        coreChassisGroup.add(stockCore);
      } else if (upgradedDef.weaponId === 'smg_ump45') {
        // HK UMP-9: Matte black polymer receiver + steel barrel & flash hider + skeletal folding stock spine
        const receiverCore = new THREE.Mesh(
          trackGeo(createBeveledExtrude(coreW, sH * 0.2, len * 0.48, 0.003)),
          coreBodyMat,
        );
        receiverCore.position.set(0, bY + sH * 0.01, -0.04);
        coreChassisGroup.add(receiverCore);

        const barrelMesh = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.008, 0.009, len * 0.1, 14)),
          gunmetalMat,
        );
        barrelMesh.rotation.x = Math.PI / 2;
        barrelMesh.position.set(0, bY + sH * 0.01, -len * 0.44);
        coreChassisGroup.add(barrelMesh);

        const stockCore = new THREE.Mesh(
          trackGeo(createBeveledExtrude(coreW * 0.54, sH * 0.08, len * 0.22, 0.0025)),
          coreAccentMat,
        );
        stockCore.position.set(0, bY + sH * 0.04, len * 0.34);
        coreChassisGroup.add(stockCore);
      } else {
        // QCW-05 Bullpup: Compact bullpup body + ribbed cylindrical handguard + steel muzzle + carry-handle spine
        const bullpupBody = new THREE.Mesh(
          trackGeo(createBeveledExtrude(coreW, sH * 0.2, len * 0.64, 0.004)),
          coreBodyMat,
        );
        bullpupBody.position.set(0, bY + sH * 0.02, 0.07);
        coreChassisGroup.add(bullpupBody);

        const forendCyl = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(coreW * 0.46, coreW * 0.5, len * 0.18, 16)),
          coreAccentMat,
        );
        forendCyl.rotation.x = Math.PI / 2;
        forendCyl.position.set(0, bY + sH * 0.02, -len * 0.31);
        coreChassisGroup.add(forendCyl);

        const muzzleTip = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.0075, 0.0085, len * 0.08, 14)),
          gunmetalMat,
        );
        muzzleTip.rotation.x = Math.PI / 2;
        muzzleTip.position.set(0, bY + sH * 0.02, -len * 0.44);
        coreChassisGroup.add(muzzleTip);

        const carryBridge = new THREE.Mesh(
          trackGeo(createBeveledExtrude(coreW * 0.56, sH * 0.055, len * 0.28, 0.0025)),
          coreBodyMat,
        );
        carryBridge.position.set(0, rY - sH * 0.05, -0.05);
        coreChassisGroup.add(carryBridge);
      }
    };
    buildRegisteredCore(h);

    // 2. Optional aftermarket muzzle attachment (Suppressor / Heavy Brake / Flash Hider) anchored at muzzle tip
    let finalMuzzleZ = -len * 0.5;
    if (attachments.muzzle === 'suppressor' && upgradedDef.weaponId !== 'smg_vector_k') {
      const supMesh = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.14, 16)),
        gunmetalMat,
      );
      supMesh.rotation.x = Math.PI / 2;
      supMesh.position.set(0, barrelY, -len * 0.5 - 0.065);
      upgradedGroup.add(supMesh);
      finalMuzzleZ = -len * 0.5 - 0.135;
    } else if (attachments.muzzle === 'heavy_brake' || attachments.muzzle === 'flash_hider') {
      const brakeMesh = new THREE.Mesh(
        trackGeo(createBeveledExtrude(0.022, 0.02, 0.044, 0.003)),
        gunmetalMat,
      );
      brakeMesh.position.set(0, barrelY, -len * 0.5 - 0.02);
      upgradedGroup.add(brakeMesh);
      finalMuzzleZ = -len * 0.5 - 0.044;
    }

    // 3. Aftermarket 3D Optic mount when the player chooses a non-default optic
    const usesNativeAdsFrame =
      attachments.optic === 'iron' ||
      (upgradedDef.hasIntegratedHoloAds && attachments.optic === 'holo');

    if (!usesNativeAdsFrame) {
      const opticMount = buildMountedOpticOrIrons(
        topRailY + 0.003,
        topRailY + 0.003,
        0.02,
        -len * 0.24,
      );
      upgradedGroup.add(opticMount.group);
      modelHandle.adsOffsetY = -opticMount.sightLineY;
    } else {
      modelHandle.adsOffsetY = -(topRailY + 0.028);
    }
    modelHandle.adsOffsetZ = -Math.max(0.32, len * 0.5 + 0.08);

    // 4. Snap muzzle flash, ejection port, and gloved operator hands to exact upgraded dimensions
    muzzlePoint.set(0, barrelY, finalMuzzleZ - 0.018);
    muzzleFlashGroup.position.copy(muzzlePoint);
    ejectionPoint.set(w * 0.62, barrelY + 0.012, -0.01);

    if (options.showArms) {
      const oldArms = root.getObjectByName('__operator_arms__');
      if (oldArms) root.remove(oldArms);
      const uRightGrip = new THREE.Vector3(
        0.008,
        -h * 0.22,
        len * upgradedDef.gripZFrac,
      );
      const uLeftSupport = new THREE.Vector3(
        -0.012,
        barrelY - h * 0.18,
        len * upgradedDef.supportZFrac,
      );
      root.add(buildOperatorArms(uRightGrip, uLeftSupport, Math.max(0.024, w * 0.55)));
    }

    // 5. Hydrate crisp high-resolution Side & Top-Down PBR cutout textures onto flanking & spine planes
    //    Orientation verified: Stock at u=0 (+Z), Muzzle at u=1 (-Z), Top at v=1 (+Y).
    if (typeof window !== 'undefined') {
      void Promise.all([
        loadWeaponAngleTexture(upgradedDef.weaponId, 'side'),
        loadWeaponAngleTexture(upgradedDef.weaponId, 'top'),
      ]).then(([sideBundle, topBundle]) => {
        if (disposed) return;

        const camoTint =
          hasCustomCamo && camo?.colorHex && !isMasteryCamo
            ? new THREE.Color('#ffffff').lerp(new THREE.Color(camo.colorHex), 0.38)
            : new THREE.Color('#ffffff');

        let actualSideH = h;
        if (sideBundle) {
          // Preserve exact native studio side aspect ratio — zero UV stretching!
          actualSideH = Math.min(h * 1.18, Math.max(h * 0.72, len / Math.max(1.2, sideBundle.aspect)));
          buildRegisteredCore(actualSideH);
          const flankX = coreW * 0.5 + 0.0022;

          const sideMat = trackMat(
            new THREE.MeshStandardMaterial({
              map: sideBundle.colorMap,
              bumpMap: sideBundle.bumpMap,
              bumpScale: 0.006,
              roughnessMap: sideBundle.roughnessMap,
              color: camoTint,
              metalness: isMasteryCamo ? 0.72 : 0.44,
              roughness: isMasteryCamo ? 0.32 : 0.56,
              alphaTest: 0.36,
              transparent: false,
              side: THREE.FrontSide,
              polygonOffset: true,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -1,
              envMapIntensity: 1.35,
            }),
          );
          if (attachments.camo === 'dark_matter' || attachments.camo === 'dark_aether') {
            sideMat.emissive.set(attachments.camo === 'dark_matter' ? '#4c1d95' : '#0f766e');
            sideMat.emissiveIntensity = 0.22;
          }

          // Right flank (+X): rotation.y = +PI/2 maps local +X (u=1, muzzle) to -Z and normal +Z to +X
          const rightGeo = trackGeo(new THREE.PlaneGeometry(len, actualSideH));
          const rightMesh = new THREE.Mesh(rightGeo, sideMat);
          rightMesh.rotation.y = Math.PI / 2;
          rightMesh.position.set(flankX, 0, 0);
          upgradedGroup.add(rightMesh);

          // Left flank (-X): rotation.y = -PI/2 maps normal +Z to -X; flip UVs (u -> 1 - u) so u=1 (muzzle) points to -Z!
          const leftGeo = trackGeo(new THREE.PlaneGeometry(len, actualSideH));
          const uvAttr = leftGeo.getAttribute('uv');
          for (let i = 0; i < uvAttr.count; i++) {
            uvAttr.setX(i, 1 - uvAttr.getX(i));
          }
          uvAttr.needsUpdate = true;
          const leftMesh = new THREE.Mesh(leftGeo, sideMat);
          leftMesh.rotation.y = -Math.PI / 2;
          leftMesh.position.set(-flankX, 0, 0);
          upgradedGroup.add(leftMesh);
        }

        if (topBundle) {
          // Fuse top-down Picatinny rail & receiver plane cleanly along the exact top rail height
          const topPlaneW = Math.min(w * 1.45, Math.max(w * 0.88, len / Math.max(3.2, topBundle.aspect)));
          const topGeo = trackGeo(new THREE.PlaneGeometry(len, topPlaneW));
          // Rotate X(-PI/2) -> normal +Y, then Rotate Y(+PI/2) -> local +X (u=1, muzzle) points to -Z!
          topGeo.rotateX(-Math.PI / 2);
          topGeo.rotateY(Math.PI / 2);

          const topMat = trackMat(
            new THREE.MeshStandardMaterial({
              map: topBundle.colorMap,
              bumpMap: topBundle.bumpMap,
              bumpScale: 0.006,
              roughnessMap: topBundle.roughnessMap,
              color: camoTint,
              metalness: isMasteryCamo ? 0.72 : 0.48,
              roughness: isMasteryCamo ? 0.32 : 0.52,
              alphaTest: 0.36,
              transparent: false,
              side: THREE.DoubleSide,
              polygonOffset: true,
              polygonOffsetFactor: -2,
              polygonOffsetUnits: -2,
              envMapIntensity: 1.4,
            }),
          );
          if (attachments.camo === 'dark_matter' || attachments.camo === 'dark_aether') {
            topMat.emissive.set(attachments.camo === 'dark_matter' ? '#4c1d95' : '#0f766e');
            topMat.emissiveIntensity = 0.22;
          }

          const flushTopY = actualSideH * railFrac;
          const topMesh = new THREE.Mesh(topGeo, topMat);
          topMesh.position.set(0, flushTopY, 0);
          upgradedGroup.add(topMesh);
        }

        options.onGlbMounted?.();
      });
    }
  } else if (typeof window !== 'undefined') {
    // Unified sculpted 3D weapon GLB path calibrated via WEAPON_MODEL_OVERRIDES + saved localStorage overrides
    const manualOverride = WEAPON_MODEL_OVERRIDES[weapon.id];
    const preOverride = manualOverride ?? computeAutoWeaponOverride(weapon.weaponClass);
    const targetLen = preOverride.targetLength;
    const defaultTuning = buildTuningFromOverride(preOverride, weapon.adsZoomFov);
    const savedTuning = loadSavedAlignment(weapon.id, defaultTuning);

    modelHandle.hipOffset = [...preOverride.hipOffset];
    modelHandle.hipRotation = [...preOverride.hipRotation];
    modelHandle.adsRotation = [...preOverride.adsRotation];
    modelHandle.adsOffsetX = preOverride.adsOffset[0];
    modelHandle.adsOffsetY = -procSights.sightLineY + preOverride.adsOffset[1];
    modelHandle.adsOffsetZ = preOverride.adsOffset[2];
    if (typeof preOverride.adsZoomFov === 'number') {
      modelHandle.adsZoomFov = preOverride.adsZoomFov;
    }

    // Live Sight Alignment Editor state (works smoothly for both GLB and procedural fallback meshes)
    let activeFittedGroup: THREE.Group | null = null;
    let baseRightAnchor: THREE.Vector3 = defaultProcRightAnchor.clone();
    let baseLeftAnchor: THREE.Vector3 = defaultProcLeftAnchor.clone();
    let baseArmGripRadius = defaultProcArmRadius;
    let baseGripStyle: WeaponModelOverride['gripStyle'] = preOverride.gripStyle;
    let baseSightAnchorX = 0;
    let baseSightAnchorY = procSights.sightLineY;
    let opticGlbDispose: (() => void) | null = null;
    let pendingDebugTuning: GunDebugTuning | null = savedTuning;

    // Collect procedural fallback children so live scale works even before/without a GLB on disk
    const procFallbackChildren = root.children.filter(
      (child) => child !== muzzleFlashGroup && child.name !== '__operator_arms__',
    );
    const procInitialScales = procFallbackChildren.map((child) => child.scale.clone());
    const procInitialPositions = procFallbackChildren.map((child) => child.position.clone());

    const prevDispose = modelHandle.dispose;
    modelHandle.dispose = () => {
      opticGlbDispose?.();
      opticGlbDispose = null;
      prevDispose();
    };

    const removeAllOperatorArms = () => {
      while (true) {
        const oldArms = root.getObjectByName('__operator_arms__');
        if (!oldArms) break;
        root.remove(oldArms);
      }
      disposeArmGeometries();
    };

    const applyTuningNow = (tuning: GunDebugTuning) => {
      pendingDebugTuning = tuning;
      const safeScale = THREE.MathUtils.clamp(tuning.scale, 0.2, 3.0);
      if (activeFittedGroup) {
        activeFittedGroup.scale.setScalar(safeScale);
      } else {
        for (let i = 0; i < procFallbackChildren.length; i++) {
          const child = procFallbackChildren[i];
          child.scale.copy(procInitialScales[i]).multiplyScalar(safeScale);
          child.position.copy(procInitialPositions[i]).multiplyScalar(safeScale);
        }
      }

      const degToRad = Math.PI / 180;
      modelHandle.hipOffset = [...tuning.hipOffset];
      modelHandle.hipRotation = [
        tuning.hipRotationDeg[0] * degToRad,
        tuning.hipRotationDeg[1] * degToRad,
        tuning.hipRotationDeg[2] * degToRad,
      ];
      modelHandle.adsRotation = [
        tuning.adsRotationDeg[0] * degToRad,
        tuning.adsRotationDeg[1] * degToRad,
        tuning.adsRotationDeg[2] * degToRad,
      ];
      modelHandle.adsOffsetX = -baseSightAnchorX * safeScale + tuning.adsOffset[0];
      modelHandle.adsOffsetY = -baseSightAnchorY * safeScale + tuning.adsOffset[1];
      modelHandle.adsOffsetZ = tuning.adsOffset[2];
      modelHandle.adsZoomFov =
        typeof tuning.adsZoomFov === 'number' && Number.isFinite(tuning.adsZoomFov)
          ? THREE.MathUtils.clamp(tuning.adsZoomFov, 25, 85)
          : undefined;

      if (options.showArms) {
        removeAllOperatorArms();
        if (tuning.showHands !== false) {
          const rPos = baseRightAnchor
            .clone()
            .multiplyScalar(safeScale)
            .add(new THREE.Vector3(...tuning.rightHandOffset));
          const lPos = baseLeftAnchor
            .clone()
            .multiplyScalar(safeScale)
            .add(new THREE.Vector3(...tuning.leftHandOffset));
          const liveHandRot: WeaponHandRotation = {
            right: [
              tuning.rightHandRotationDeg[0] * degToRad,
              tuning.rightHandRotationDeg[1] * degToRad,
              tuning.rightHandRotationDeg[2] * degToRad,
            ],
            left: [
              tuning.leftHandRotationDeg[0] * degToRad,
              tuning.leftHandRotationDeg[1] * degToRad,
              tuning.leftHandRotationDeg[2] * degToRad,
            ],
          };
          root.add(
            buildOperatorArms(
              rPos,
              lPos,
              baseArmGripRadius,
              baseGripStyle,
              tuning.hasForegrip,
              liveHandRot,
            ),
          );
        }
      }
    };
    modelHandle.applyDebugTuning = applyTuningNow;

    // Immediately apply saved localStorage alignment to procedural fallback / initial handle state
    if (savedTuning) {
      applyTuningNow(savedTuning);
    }

    const camoHex = camo && camo.colorHex ? camo.colorHex : undefined;
    void loadWeaponModelTemplate(weapon.id).then((tpl) => {
      if (disposed || !tpl) return;
      const fitted = createFittedWeaponModelInstance(
        tpl,
        targetLen,
        camoHex,
        attachments.camo,
        preOverride.materialGrade,
        activeReticleTuning ?? undefined,
      );
      glbDispose = fitted.dispose;
      activeFittedGroup = fitted.group;
      if (fitted.reticleController) {
        registerReticleController(fitted.reticleController);
      }
      // Hide procedural gun parts while keeping muzzle flash visible (arms & sights are rebuilt to exact GLB bounds)
      for (const child of root.children) {
        if (child === muzzleFlashGroup) continue;
        child.visible = false;
      }
      // Measure exact LOCAL bounds BEFORE parenting to root (avoids world-space playerPos.y offset!)
      fitted.group.updateMatrixWorld(true);
      const glbBox = new THREE.Box3().setFromObject(fitted.group);
      const { sockets } = fitted;
      const override = manualOverride ?? computeAutoWeaponOverride(weapon.weaponClass, glbBox, sockets);
      baseGripStyle = override.gripStyle;

      if (Number.isFinite(glbBox.max.y) && Number.isFinite(glbBox.max.z)) {
        const glbW = Math.max(0.04, glbBox.max.x - glbBox.min.x);
        const glbH = Math.max(0.08, glbBox.max.y - glbBox.min.y);
        const glbLen = Math.max(0.2, glbBox.max.z - glbBox.min.z);
        const frontZ = glbBox.min.z + Math.max(0.04, glbLen * 0.12);
        const rearZ = sockets.sightRail ? sockets.sightRail.z : Math.min(glbBox.max.z - glbLen * 0.34, 0.0);

        const fallbackRailY = glbBox.min.y + glbH * 0.78;
        const rearSurfaceY = sockets.sightRail
          ? sockets.sightRail.y
          : sampleGlbSurfaceY(fitted.group, rearZ, 0.065, fallbackRailY);
        const frontSurfaceY = sampleGlbSurfaceY(fitted.group, frontZ, 0.065, rearSurfaceY);

        // Snap muzzle flash & brass ejection directly to embedded MuzzleSocket / EjectSocket
        if (sockets.muzzle) {
          muzzlePoint.copy(sockets.muzzle);
        } else {
          muzzlePoint.set(0, frontSurfaceY - 0.012, glbBox.min.z - 0.02);
        }
        muzzleFlashGroup.position.copy(muzzlePoint);
        if (sockets.eject) {
          ejectionPoint.copy(sockets.eject);
        }

        // Rebuild operator arms anchored directly onto GLB RightHandIK & LeftHandIK + conditional foregrip/underbarrel offsets
        baseRightAnchor =
          sockets.rightHandIK?.clone() ??
          new THREE.Vector3(
            Math.max(0.01, glbW * 0.2),
            glbBox.min.y + glbH * 0.28,
            glbBox.min.z + glbLen * 0.64,
          );
        baseLeftAnchor =
          sockets.leftHandIK?.clone() ??
          new THREE.Vector3(
            -Math.max(0.01, glbW * 0.2),
            glbBox.min.y + glbH * 0.44,
            glbBox.min.z + glbLen * 0.34,
          );
        baseArmGripRadius = Math.max(0.022, glbW * 0.48);

        if (options.showArms && !pendingDebugTuning) {
          removeAllOperatorArms();

          const rightDelta = override.rightHandOffset ?? override.gripOffset;
          const glbRightGrip = baseRightAnchor.clone().add(new THREE.Vector3(...rightDelta));
          const glbLeftSupport = baseLeftAnchor.clone().add(new THREE.Vector3(...override.leftHandOffset));
          root.add(
            buildOperatorArms(
              glbRightGrip,
              glbLeftSupport,
              baseArmGripRadius,
              override.gripStyle,
              override.hasForegrip,
              override.handRotation,
            ),
          );
        }

        // Align camera eye dead-center (0, 0) onto exact built-in optic dot (P90 / AR-15 EOTech)
        // OR calibrated iron-sight line via WEAPON_MODEL_OVERRIDES, using forward cheek-weld framing past stocks.
        const [ovAdsX, ovAdsYTrim, ovAdsZ] = override.adsOffset;
        if (sockets.opticCenter) {
          baseSightAnchorX = sockets.opticCenter.x;
          baseSightAnchorY = sockets.opticCenter.y;
          modelHandle.adsOffsetX = -sockets.opticCenter.x + ovAdsX;
          modelHandle.adsOffsetY = -sockets.opticCenter.y + ovAdsYTrim;
        } else {
          const builtInSightY = glbBox.min.y + glbH * override.sightYFrac;
          baseSightAnchorX = 0;
          baseSightAnchorY = builtInSightY;
          modelHandle.adsOffsetX = ovAdsX;
          modelHandle.adsOffsetY = -builtInSightY + ovAdsYTrim;
        }

        // Safe near-plane guard: cheek-weld weapons clamp safely behind the rear sight/receiver
        // so stocks never fill the ADS viewport, while non-stocked pistols clamp behind the rear slide.
        if (override.allowCheekWeldAds) {
          const receiverRearZ = sockets.sightRail ? sockets.sightRail.z + 0.085 : glbBox.min.z + glbLen * 0.56;
          const minSafeReceiverAdsZ = -(Math.max(0.04, receiverRearZ) + 0.065);
          modelHandle.adsOffsetZ = Math.min(ovAdsZ, minSafeReceiverAdsZ);
        } else {
          const minSafeAdsZ = -(glbBox.max.z + 0.055);
          modelHandle.adsOffsetZ = Math.min(ovAdsZ, minSafeAdsZ);
        }
        modelHandle.adsRotation = [...override.adsRotation];

        // Built-in holographic projector sight for the Plasma Gun when on its factory sight
        if (weapon.id === 'sp_plasma_rifle' && attachments.optic === 'iron' && !sockets.opticCenter) {
          const plasmaSightPos = new THREE.Vector3(
            0,
            baseSightAnchorY,
            sockets.sightRail ? sockets.sightRail.z : rearZ,
          );
          const plasmaReticle = createAdjustableReticle(
            plasmaSightPos,
            activeReticleTuning ?? getDefaultReticleTuning('builtin_sp_plasma_rifle'),
            1.15,
            '__plasma_optic_reticle__',
          );
          fitted.group.add(plasmaReticle.group);
          registerReticleController(plasmaReticle);
        }

        // Mount real 3D optic GLB (red_dot_sight.glb / crimson_trace_cts-1550_red_dot_sight.glb) on compatible weapons,
        // falling back cleanly to the crystal-clear 3D rail housing when a standalone GLB isn't bundled or for Holo sights.
        const opticGlbSlug = resolveOpticGlbId(attachments.optic, weapon.weaponClass);
        const hasFixedBuiltInOptic = Boolean(sockets.opticCenter);
        const isAftermarketReflectorOptic =
          attachments.optic !== 'iron' &&
          attachments.optic !== 'acog' &&
          attachments.optic !== 'sniper_8x' &&
          attachments.optic !== 'thermal';

        const mountProceduralRailOpticOnGlb = () => {
          if (disposed || !activeFittedGroup) return;
          const railMount = buildMountedOpticOrIrons(
            rearSurfaceY - 0.002,
            frontSurfaceY,
            rearZ,
            frontZ,
          );
          activeFittedGroup.add(railMount.group);
          baseSightAnchorX = 0;
          baseSightAnchorY = railMount.sightLineY;
          if (pendingDebugTuning) {
            applyTuningNow(pendingDebugTuning);
          } else {
            modelHandle.adsOffsetX = ovAdsX;
            modelHandle.adsOffsetY = -baseSightAnchorY + ovAdsYTrim;
          }
          options.onGlbMounted?.();
        };

        if (opticGlbSlug && !hasFixedBuiltInOptic) {
          const mountX = sockets.sightRail?.x ?? 0;
          const mountY = rearSurfaceY - 0.002;
          const mountZ = rearZ;
          const opticLen = opticGlbSlug === 'crimson_trace_cts-1550_red_dot_sight' ? 0.042 : 0.062;
          void loadOpticModelTemplate(opticGlbSlug).then((opticTpl) => {
            if (disposed || !activeFittedGroup) return;
            if (!opticTpl) {
              mountProceduralRailOpticOnGlb();
              return;
            }
            const mountedOptic = createFittedOpticModelInstance(
              opticTpl,
              opticLen,
              activeReticleTuning ?? undefined,
            );
            opticGlbDispose = mountedOptic.dispose;
            mountedOptic.group.position.set(mountX, mountY, mountZ);
            activeFittedGroup.add(mountedOptic.group);
            registerReticleController(mountedOptic.reticleController);
            // Center ADS sightline dead-on the mounted GLB optic's glowing reticle
            baseSightAnchorX = mountX + mountedOptic.reticleCenter.x;
            baseSightAnchorY = mountY + mountedOptic.reticleCenter.y;
            if (pendingDebugTuning) {
              applyTuningNow(pendingDebugTuning);
            } else {
              modelHandle.adsOffsetX = -baseSightAnchorX + ovAdsX;
              modelHandle.adsOffsetY = -baseSightAnchorY + ovAdsYTrim;
            }
            options.onGlbMounted?.();
          });
        } else if (isAftermarketReflectorOptic && !hasFixedBuiltInOptic) {
          mountProceduralRailOpticOnGlb();
        }
      }

      root.add(fitted.group);
      if (pendingDebugTuning) {
        applyTuningNow(pendingDebugTuning);
      }
      options.onGlbMounted?.();
    });
  }

  return modelHandle;
}
