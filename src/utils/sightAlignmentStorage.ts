import type { WeaponModelOverride } from '../game/viewmodel';

export const SIGHT_ALIGNMENT_STORAGE_KEY = 'vanguard_zero_sight_alignments_v2';

export type Vec3Tuple = [number, number, number];

export interface SightAlignmentTuning {
  /** Uniform scale multiplier relative to calibrated base targetLength (0.2 to 3.0, 1.0 = default). */
  scale: number;
  /** First-person hipfire position [x, y, z] in camera space. */
  hipOffset: Vec3Tuple;
  /** First-person hipfire rotation [pitchDeg, yawDeg, rollDeg] in degrees. */
  hipRotationDeg: Vec3Tuple;
  /** Calibrated ADS position [x, yTrim, z] in camera space. */
  adsOffset: Vec3Tuple;
  /** Calibrated ADS rotation [pitchDeg, yawDeg, rollDeg] in degrees. */
  adsRotationDeg: Vec3Tuple;
  /** Optional ADS zoom FOV override in degrees (25° to 85°); null uses weapon default ADS FOV. */
  adsZoomFov: number | null;
  /** Right hand grip anchor delta [x, y, z]. */
  rightHandOffset: Vec3Tuple;
  /** Right hand wrist rotation [pitchDeg, yawDeg, rollDeg] in degrees. */
  rightHandRotationDeg: Vec3Tuple;
  /** Left hand foregrip/underbarrel anchor delta [x, y, z]. */
  leftHandOffset: Vec3Tuple;
  /** Left hand wrist rotation [pitchDeg, yawDeg, rollDeg] in degrees. */
  leftHandRotationDeg: Vec3Tuple;
  /** True wraps a vertical/angled foregrip; false cups underbarrel/handguard. */
  hasForegrip: boolean;
  /** Editor-only live preview flag to hide operator hands while inspecting iron sights/optics. */
  showHands?: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export function roundAlignmentNumber(value: number, decimals = 4): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function clampAlignmentNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function sanitizeTuple(raw: unknown, fallback: Vec3Tuple, min: number, max: number, decimals = 4): Vec3Tuple {
  if (!Array.isArray(raw) || raw.length < 3) return [...fallback];
  return [
    roundAlignmentNumber(clampAlignmentNumber(Number(raw[0]), min, max), decimals),
    roundAlignmentNumber(clampAlignmentNumber(Number(raw[1]), min, max), decimals),
    roundAlignmentNumber(clampAlignmentNumber(Number(raw[2]), min, max), decimals),
  ];
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    // Restricted iframe or SSR environment
  }
  return null;
}

/** Build a clean SightAlignmentTuning from a WeaponModelOverride + default weapon ADS FOV. */
export function buildTuningFromOverride(
  base: WeaponModelOverride,
  defaultAdsZoomFov: number,
): SightAlignmentTuning {
  const rightRot = base.handRotation?.right ?? [0, 0, 0];
  const leftRot = base.handRotation?.left ?? [0, 0, 0];
  return {
    scale: 1.0,
    hipOffset: [
      roundAlignmentNumber(base.hipOffset[0], 4),
      roundAlignmentNumber(base.hipOffset[1], 4),
      roundAlignmentNumber(base.hipOffset[2], 4),
    ],
    hipRotationDeg: [
      roundAlignmentNumber(base.hipRotation[0] * RAD_TO_DEG, 1),
      roundAlignmentNumber(base.hipRotation[1] * RAD_TO_DEG, 1),
      roundAlignmentNumber(base.hipRotation[2] * RAD_TO_DEG, 1),
    ],
    adsOffset: [
      roundAlignmentNumber(base.adsOffset[0], 4),
      roundAlignmentNumber(base.adsOffset[1], 4),
      roundAlignmentNumber(base.adsOffset[2], 4),
    ],
    adsRotationDeg: [
      roundAlignmentNumber(base.adsRotation[0] * RAD_TO_DEG, 1),
      roundAlignmentNumber(base.adsRotation[1] * RAD_TO_DEG, 1),
      roundAlignmentNumber(base.adsRotation[2] * RAD_TO_DEG, 1),
    ],
    adsZoomFov:
      typeof base.adsZoomFov === 'number' && Number.isFinite(base.adsZoomFov)
        ? roundAlignmentNumber(clampAlignmentNumber(base.adsZoomFov, 25, 85), 1)
        : roundAlignmentNumber(clampAlignmentNumber(defaultAdsZoomFov, 25, 85), 1),
    rightHandOffset: [
      roundAlignmentNumber(base.rightHandOffset[0], 4),
      roundAlignmentNumber(base.rightHandOffset[1], 4),
      roundAlignmentNumber(base.rightHandOffset[2], 4),
    ],
    rightHandRotationDeg: [
      roundAlignmentNumber(rightRot[0] * RAD_TO_DEG, 1),
      roundAlignmentNumber(rightRot[1] * RAD_TO_DEG, 1),
      roundAlignmentNumber(rightRot[2] * RAD_TO_DEG, 1),
    ],
    leftHandOffset: [
      roundAlignmentNumber(base.leftHandOffset[0], 4),
      roundAlignmentNumber(base.leftHandOffset[1], 4),
      roundAlignmentNumber(base.leftHandOffset[2], 4),
    ],
    leftHandRotationDeg: [
      roundAlignmentNumber(leftRot[0] * RAD_TO_DEG, 1),
      roundAlignmentNumber(leftRot[1] * RAD_TO_DEG, 1),
      roundAlignmentNumber(leftRot[2] * RAD_TO_DEG, 1),
    ],
    hasForegrip: Boolean(base.hasForegrip),
    showHands: true,
  };
}

/** Validate and normalize a saved tuning entry against a fallback tuning object. */
export function sanitizeSightAlignmentTuning(
  raw: unknown,
  fallback: SightAlignmentTuning,
): SightAlignmentTuning {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  const scaleRaw = Number(obj.scale);
  const scale = Number.isFinite(scaleRaw)
    ? roundAlignmentNumber(clampAlignmentNumber(scaleRaw, 0.2, 3.0), 2)
    : fallback.scale;
  const fovRaw = obj.adsZoomFov;
  const adsZoomFov =
    fovRaw === null
      ? null
      : typeof fovRaw === 'number' && Number.isFinite(fovRaw)
      ? roundAlignmentNumber(clampAlignmentNumber(fovRaw, 25, 85), 1)
      : fallback.adsZoomFov;

  return {
    scale,
    hipOffset: sanitizeTuple(obj.hipOffset, fallback.hipOffset, -0.6, 0.6, 4),
    hipRotationDeg: sanitizeTuple(obj.hipRotationDeg, fallback.hipRotationDeg, -60, 60, 1),
    adsOffset: sanitizeTuple(obj.adsOffset, fallback.adsOffset, -0.6, 0.6, 4),
    adsRotationDeg: sanitizeTuple(obj.adsRotationDeg, fallback.adsRotationDeg, -60, 60, 1),
    adsZoomFov,
    rightHandOffset: sanitizeTuple(obj.rightHandOffset, fallback.rightHandOffset, -0.35, 0.35, 4),
    rightHandRotationDeg: sanitizeTuple(obj.rightHandRotationDeg, fallback.rightHandRotationDeg, -90, 90, 1),
    leftHandOffset: sanitizeTuple(obj.leftHandOffset, fallback.leftHandOffset, -0.35, 0.35, 4),
    leftHandRotationDeg: sanitizeTuple(obj.leftHandRotationDeg, fallback.leftHandRotationDeg, -90, 90, 1),
    hasForegrip: typeof obj.hasForegrip === 'boolean' ? obj.hasForegrip : fallback.hasForegrip,
    showHands: true,
  };
}

/** Load the raw map of all saved per-weapon alignments from localStorage. */
export function loadAllSavedAlignments(
  storage: StorageLike | null = getDefaultStorage(),
): Record<string, SightAlignmentTuning> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(SIGHT_ALIGNMENT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, SightAlignmentTuning>;
  } catch {
    return {};
  }
}

/** Load a single saved alignment by weapon ID (sanitized against fallback when provided). */
export function loadSavedAlignment(
  weaponId: string,
  fallback?: SightAlignmentTuning,
  storage: StorageLike | null = getDefaultStorage(),
): SightAlignmentTuning | null {
  const all = loadAllSavedAlignments(storage);
  const entry = all[weaponId];
  if (!entry) return null;
  return fallback ? sanitizeSightAlignmentTuning(entry, fallback) : entry;
}

/** Persist a single weapon's sight alignment tuning to localStorage (always saving showHands=true for live gameplay). */
export function saveWeaponAlignment(
  weaponId: string,
  tuning: SightAlignmentTuning,
  storage: StorageLike | null = getDefaultStorage(),
): Record<string, SightAlignmentTuning> {
  const all = loadAllSavedAlignments(storage);
  const sanitized = sanitizeSightAlignmentTuning(tuning, tuning);
  const next: Record<string, SightAlignmentTuning> = {
    ...all,
    [weaponId]: { ...sanitized, showHands: true },
  };
  if (storage) {
    try {
      storage.setItem(SIGHT_ALIGNMENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota / private-mode storage errors
    }
  }
  return next;
}

/** Remove one weapon's saved alignment override from localStorage (reverting to code defaults). */
export function resetSavedAlignment(
  weaponId: string,
  storage: StorageLike | null = getDefaultStorage(),
): Record<string, SightAlignmentTuning> {
  const all = loadAllSavedAlignments(storage);
  if (!(weaponId in all)) return all;
  const next = { ...all };
  delete next[weaponId];
  if (storage) {
    try {
      if (Object.keys(next).length === 0) {
        storage.removeItem(SIGHT_ALIGNMENT_STORAGE_KEY);
      } else {
        storage.setItem(SIGHT_ALIGNMENT_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

/** Convert a SightAlignmentTuning + base WEAPON_MODEL_OVERRIDES entry into a complete WEAPON_MODEL_OVERRIDES object. */
export function tuningToWeaponModelOverride(
  base: WeaponModelOverride,
  tuning: SightAlignmentTuning,
): WeaponModelOverride {
  const rightOff: Vec3Tuple = [
    roundAlignmentNumber(tuning.rightHandOffset[0], 4),
    roundAlignmentNumber(tuning.rightHandOffset[1], 4),
    roundAlignmentNumber(tuning.rightHandOffset[2], 4),
  ];
  const leftOff: Vec3Tuple = [
    roundAlignmentNumber(tuning.leftHandOffset[0], 4),
    roundAlignmentNumber(tuning.leftHandOffset[1], 4),
    roundAlignmentNumber(tuning.leftHandOffset[2], 4),
  ];
  const out: WeaponModelOverride = {
    ...base,
    targetLength: roundAlignmentNumber(base.targetLength * clampAlignmentNumber(tuning.scale, 0.2, 3.0), 4),
    hipOffset: [
      roundAlignmentNumber(tuning.hipOffset[0], 4),
      roundAlignmentNumber(tuning.hipOffset[1], 4),
      roundAlignmentNumber(tuning.hipOffset[2], 4),
    ],
    hipRotation: [
      roundAlignmentNumber(tuning.hipRotationDeg[0] * DEG_TO_RAD, 4),
      roundAlignmentNumber(tuning.hipRotationDeg[1] * DEG_TO_RAD, 4),
      roundAlignmentNumber(tuning.hipRotationDeg[2] * DEG_TO_RAD, 4),
    ],
    adsOffset: [
      roundAlignmentNumber(tuning.adsOffset[0], 4),
      roundAlignmentNumber(tuning.adsOffset[1], 4),
      roundAlignmentNumber(tuning.adsOffset[2], 4),
    ],
    adsRotation: [
      roundAlignmentNumber(tuning.adsRotationDeg[0] * DEG_TO_RAD, 4),
      roundAlignmentNumber(tuning.adsRotationDeg[1] * DEG_TO_RAD, 4),
      roundAlignmentNumber(tuning.adsRotationDeg[2] * DEG_TO_RAD, 4),
    ],
    rightHandOffset: rightOff,
    gripOffset: [...rightOff],
    leftHandOffset: leftOff,
    hasForegrip: Boolean(tuning.hasForegrip),
    handRotation: {
      right: [
        roundAlignmentNumber(tuning.rightHandRotationDeg[0] * DEG_TO_RAD, 4),
        roundAlignmentNumber(tuning.rightHandRotationDeg[1] * DEG_TO_RAD, 4),
        roundAlignmentNumber(tuning.rightHandRotationDeg[2] * DEG_TO_RAD, 4),
      ],
      left: [
        roundAlignmentNumber(tuning.leftHandRotationDeg[0] * DEG_TO_RAD, 4),
        roundAlignmentNumber(tuning.leftHandRotationDeg[1] * DEG_TO_RAD, 4),
        roundAlignmentNumber(tuning.leftHandRotationDeg[2] * DEG_TO_RAD, 4),
      ],
    },
  };
  if (typeof tuning.adsZoomFov === 'number' && Number.isFinite(tuning.adsZoomFov)) {
    out.adsZoomFov = roundAlignmentNumber(clampAlignmentNumber(tuning.adsZoomFov, 25, 85), 1);
  }
  return out;
}

/** Export a single calibrated weapon entry formatted as valid JSON matching WEAPON_MODEL_OVERRIDES (plus optional active reticle override). */
export function formatSingleWeaponOverrideJson(
  weaponId: string,
  base: WeaponModelOverride,
  tuning: SightAlignmentTuning,
  activeReticle?: { key: string; tuning: ReticleTuning } | null,
): string {
  const payload: Record<string, unknown> = {
    [weaponId]: tuningToWeaponModelOverride(base, tuning),
  };
  if (activeReticle) {
    payload.OPTIC_RETICLE_OVERRIDES = {
      [activeReticle.key]: sanitizeReticleTuning(activeReticle.tuning, activeReticle.tuning),
    };
  }
  return JSON.stringify(payload, null, 2);
}

/** Export ALL weapons (merging saved localStorage calibrations over code defaults) formatted for WEAPON_MODEL_OVERRIDES (and optional OPTIC_RETICLE_OVERRIDES). */
export function formatAllWeaponOverridesJson(
  weaponIds: string[],
  getBaseOverride: (weaponId: string) => WeaponModelOverride,
  getDefaultAdsFov: (weaponId: string) => number,
  savedMap: Record<string, SightAlignmentTuning>,
  savedReticles?: Record<string, ReticleTuning>,
): string {
  const weaponsResult: Record<string, WeaponModelOverride> = {};
  for (const id of weaponIds) {
    const base = getBaseOverride(id);
    const saved = savedMap[id];
    if (saved) {
      const fallback = buildTuningFromOverride(base, getDefaultAdsFov(id));
      weaponsResult[id] = tuningToWeaponModelOverride(base, sanitizeSightAlignmentTuning(saved, fallback));
    } else {
      weaponsResult[id] = base;
    }
  }
  if (savedReticles && Object.keys(savedReticles).length > 0) {
    const sanitizedReticles: Record<string, ReticleTuning> = {};
    for (const [key, val] of Object.entries(savedReticles)) {
      const baseOpticKey = extractBaseOpticKey(key);
      sanitizedReticles[key] = sanitizeReticleTuning(val, getDefaultReticleTuning(baseOpticKey));
    }
    return JSON.stringify(
      {
        WEAPON_MODEL_OVERRIDES: weaponsResult,
        OPTIC_RETICLE_OVERRIDES: sanitizedReticles,
      },
      null,
      2,
    );
  }
  return JSON.stringify(weaponsResult, null, 2);
}

/** Pure keyboard nudge calculator for sliders & numeric inputs (Shift = 10x larger step). */
export function computeNudgedValue(
  current: number,
  direction: -1 | 1,
  step: number,
  min: number,
  max: number,
  shiftKey: boolean,
  decimals = 4,
): number {
  const delta = direction * step * (shiftKey ? 10 : 1);
  return roundAlignmentNumber(clampAlignmentNumber(current + delta, min, max), decimals);
}

// ============================================================================
// PER-OPTIC RETICLE TUNING (Placement, Size, Color, Glow Intensity, Style)
// ============================================================================

export const RETICLE_TUNING_STORAGE_KEY = 'vanguard_zero_optic_reticles_v2';

export type ReticleStyle = 'dot' | 'circle_dot' | 'crosshair_dot' | 'chevron';

export interface ReticleTuning {
  /** Fine [x, y, z] offset inside the optic window in meters (step 0.0005 / 0.001). */
  offset: Vec3Tuple;
  /** Uniform reticle diameter/scale multiplier (0.2 to 3.0, 1.0 = default). */
  scale: number;
  /** Hex color string (#rrggbb). */
  color: string;
  /** Emissive brightness / glow intensity multiplier (0.5 to 3.0). */
  glowIntensity: number;
  /** Reticle geometry pattern. */
  style: ReticleStyle;
}

export interface ReticleColorPreset {
  name: string;
  hex: string;
}

export const RETICLE_COLOR_PRESETS: ReticleColorPreset[] = [
  { name: 'Red', hex: '#ff2218' },
  { name: 'Green', hex: '#22ff66' },
  { name: 'Amber', hex: '#ffaa1a' },
  { name: 'Cyan', hex: '#00e5ff' },
  { name: 'White', hex: '#ffffff' },
  { name: 'Magenta', hex: '#ff2ee6' },
];

export const RETICLE_STYLE_OPTIONS: { id: ReticleStyle; label: string }[] = [
  { id: 'dot', label: 'Dot' },
  { id: 'circle_dot', label: 'Circle + Dot' },
  { id: 'crosshair_dot', label: 'Crosshair Dot' },
  { id: 'chevron', label: 'Chevron' },
];

export interface OpticReticleCatalogEntry {
  id: string;
  label: string;
  group: 'builtin' | 'glb' | 'rail';
  weaponId?: string;
  opticAttachmentId?: string;
  defaultTuning: ReticleTuning;
}

export const DEFAULT_RETICLE_TUNING: ReticleTuning = {
  offset: [0, 0, 0],
  scale: 1.0,
  color: '#ff2218',
  glowIntensity: 1.4,
  style: 'dot',
};

export const OPTIC_RETICLE_CATALOG: OpticReticleCatalogEntry[] = [
  {
    id: 'builtin_ar_vx4',
    label: 'AR-15 Tactical — Built-in EOTech Sight',
    group: 'builtin',
    weaponId: 'ar_vx4',
    opticAttachmentId: 'iron',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.45, style: 'circle_dot' },
  },
  {
    id: 'builtin_smg_p90_pdw',
    label: 'FN P90 Tactical — Built-in Reflex Sight',
    group: 'builtin',
    weaponId: 'smg_p90_pdw',
    opticAttachmentId: 'iron',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.4, style: 'dot' },
  },
  {
    id: 'builtin_sp_plasma_rifle',
    label: 'Plasma Gun — Built-in Holographic Sight',
    group: 'builtin',
    weaponId: 'sp_plasma_rifle',
    opticAttachmentId: 'iron',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#00e5ff', glowIntensity: 1.7, style: 'crosshair_dot' },
  },
  {
    id: 'builtin_fn_502',
    label: 'FN 502 Tactical — Built-in Micro Red Dot',
    group: 'builtin',
    weaponId: 'fn_502_tactical_.22_lr',
    opticAttachmentId: 'iron',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.4, style: 'dot' },
  },
  {
    id: 'red_dot_sight',
    label: 'Red Dot Sight (red_dot_sight.glb)',
    group: 'glb',
    opticAttachmentId: 'red_dot_sight',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.4, style: 'dot' },
  },
  {
    id: 'crimson_trace_cts-1550_red_dot_sight',
    label: 'Crimson Trace CTS-1550 (crimson_trace_cts-1550.glb)',
    group: 'glb',
    opticAttachmentId: 'crimson_trace_cts-1550_red_dot_sight',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.4, style: 'dot' },
  },
  {
    id: 'red_dot',
    label: 'Red Dot 1 (Micro Reflex)',
    group: 'rail',
    opticAttachmentId: 'red_dot',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.4, style: 'dot' },
  },
  {
    id: 'red_dot_2',
    label: 'Red Dot 2 (Arched Reflex)',
    group: 'rail',
    opticAttachmentId: 'red_dot_2',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.4, style: 'dot' },
  },
  {
    id: 'red_dot_3',
    label: 'Red Dot 3 (Dome Reflex)',
    group: 'rail',
    opticAttachmentId: 'red_dot_3',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.4, style: 'dot' },
  },
  {
    id: 'red_dot_4',
    label: 'Red Dot 4 (Tubular Aimpoint)',
    group: 'rail',
    opticAttachmentId: 'red_dot_4',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.4, style: 'dot' },
  },
  {
    id: 'red_dot_5',
    label: 'Red Dot 5 (OKP-7 Open Hood)',
    group: 'rail',
    opticAttachmentId: 'red_dot_5',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#22ff66', glowIntensity: 1.45, style: 'chevron' },
  },
  {
    id: 'red_dot_6',
    label: 'Red Dot 6 (Double-Hood Reflex)',
    group: 'rail',
    opticAttachmentId: 'red_dot_6',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.4, style: 'dot' },
  },
  {
    id: 'holo_1',
    label: 'Holo 1 (Tubular Green Ring)',
    group: 'rail',
    opticAttachmentId: 'holo_1',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#22ff66', glowIntensity: 1.45, style: 'circle_dot' },
  },
  {
    id: 'holo',
    label: 'Holo 2 (EOTech Classic)',
    group: 'rail',
    opticAttachmentId: 'holo',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.45, style: 'circle_dot' },
  },
  {
    id: 'holo_3',
    label: 'Holo 3 (Wide Tactical Holo)',
    group: 'rail',
    opticAttachmentId: 'holo_3',
    defaultTuning: { offset: [0, 0, 0], scale: 1.0, color: '#ff2218', glowIntensity: 1.45, style: 'circle_dot' },
  },
];

const BUILTIN_OPTIC_BY_WEAPON: Record<string, string> = {
  ar_vx4: 'builtin_ar_vx4',
  smg_p90_pdw: 'builtin_smg_p90_pdw',
  sp_plasma_rifle: 'builtin_sp_plasma_rifle',
  'fn_502_tactical_.22_lr': 'builtin_fn_502',
};

/** Resolve the active optic reticle key for a given weapon + equipped optic attachment. */
export function resolveActiveReticleKey(weaponId: string, opticId: string): string | null {
  // Weapons with permanent molded optics always use their built-in sight on iron or default
  if (weaponId === 'ar_vx4' || weaponId === 'smg_p90_pdw') {
    return BUILTIN_OPTIC_BY_WEAPON[weaponId];
  }
  if (opticId === 'iron') {
    return BUILTIN_OPTIC_BY_WEAPON[weaponId] ?? null;
  }
  if (opticId === 'acog' || opticId === 'sniper_8x' || opticId === 'thermal') {
    return null;
  }
  return opticId;
}

/** Build a per-weapon override storage key (`weaponId::opticKey`). */
export function makeWeaponOpticReticleKey(weaponId: string, opticKey: string): string {
  return `${weaponId}::${opticKey}`;
}

/** Extract the base optic key from either a global key (`red_dot_sight`) or a weapon-scoped key (`ar_an94::red_dot_sight`). */
export function extractBaseOpticKey(storageKey: string): string {
  const sep = storageKey.indexOf('::');
  return sep >= 0 ? storageKey.slice(sep + 2) : storageKey;
}

export function getDefaultReticleTuning(opticKey: string): ReticleTuning {
  const entry = OPTIC_RETICLE_CATALOG.find((o) => o.id === opticKey);
  if (entry) {
    return {
      offset: [...entry.defaultTuning.offset],
      scale: entry.defaultTuning.scale,
      color: entry.defaultTuning.color,
      glowIntensity: entry.defaultTuning.glowIntensity,
      style: entry.defaultTuning.style,
    };
  }
  return {
    offset: [...DEFAULT_RETICLE_TUNING.offset],
    scale: DEFAULT_RETICLE_TUNING.scale,
    color: DEFAULT_RETICLE_TUNING.color,
    glowIntensity: DEFAULT_RETICLE_TUNING.glowIntensity,
    style: DEFAULT_RETICLE_TUNING.style,
  };
}

export function normalizeHexColor(raw: unknown, fallback = '#ff2218'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^[0-9a-f]{6}$/.test(trimmed)) return `#${trimmed}`;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return fallback;
}

export function sanitizeReticleTuning(raw: unknown, fallback: ReticleTuning): ReticleTuning {
  if (!raw || typeof raw !== 'object') {
    return {
      offset: [...fallback.offset],
      scale: fallback.scale,
      color: fallback.color,
      glowIntensity: fallback.glowIntensity,
      style: fallback.style,
    };
  }
  const obj = raw as Record<string, unknown>;
  const scaleRaw = Number(obj.scale);
  const scale = Number.isFinite(scaleRaw)
    ? roundAlignmentNumber(clampAlignmentNumber(scaleRaw, 0.2, 3.0), 2)
    : fallback.scale;
  const glowRaw = Number(obj.glowIntensity);
  const glowIntensity = Number.isFinite(glowRaw)
    ? roundAlignmentNumber(clampAlignmentNumber(glowRaw, 0.5, 3.0), 2)
    : fallback.glowIntensity;
  const styleCandidate = obj.style;
  const style: ReticleStyle =
    styleCandidate === 'dot' ||
    styleCandidate === 'circle_dot' ||
    styleCandidate === 'crosshair_dot' ||
    styleCandidate === 'chevron'
      ? styleCandidate
      : fallback.style;

  return {
    offset: sanitizeTuple(obj.offset, fallback.offset, -0.08, 0.08, 4),
    scale,
    color: normalizeHexColor(obj.color, fallback.color),
    glowIntensity,
    style,
  };
}

/** Load all saved per-optic & per-weapon reticle overrides from localStorage. */
export function loadAllSavedReticles(
  storage: StorageLike | null = getDefaultStorage(),
): Record<string, ReticleTuning> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(RETICLE_TUNING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, ReticleTuning>;
  } catch {
    return {};
  }
}

/**
 * Resolve the effective reticle tuning for an optic (optionally mounted on a specific weapon):
 * 1) Per-weapon override (`weaponId::opticKey`) if saved
 * 2) Global optic setting (`opticKey`) if saved
 * 3) Built-in catalog default
 */
export function loadEffectiveReticleTuning(
  opticKey: string,
  weaponId?: string,
  storage: StorageLike | null = getDefaultStorage(),
): { tuning: ReticleTuning; source: 'weapon_override' | 'optic_global' | 'default' } {
  const fallback = getDefaultReticleTuning(opticKey);
  const all = loadAllSavedReticles(storage);
  if (weaponId) {
    const scopedKey = makeWeaponOpticReticleKey(weaponId, opticKey);
    if (all[scopedKey]) {
      return {
        tuning: sanitizeReticleTuning(all[scopedKey], fallback),
        source: 'weapon_override',
      };
    }
  }
  if (all[opticKey]) {
    return {
      tuning: sanitizeReticleTuning(all[opticKey], fallback),
      source: 'optic_global',
    };
  }
  return { tuning: fallback, source: 'default' };
}

/** Save a reticle tuning entry under either a global optic key or a weapon-scoped override key. */
export function saveReticleTuning(
  storageKey: string,
  tuning: ReticleTuning,
  storage: StorageLike | null = getDefaultStorage(),
): Record<string, ReticleTuning> {
  const all = loadAllSavedReticles(storage);
  const fallback = getDefaultReticleTuning(extractBaseOpticKey(storageKey));
  const next: Record<string, ReticleTuning> = {
    ...all,
    [storageKey]: sanitizeReticleTuning(tuning, fallback),
  };
  if (storage) {
    try {
      storage.setItem(RETICLE_TUNING_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota / private-mode storage errors
    }
  }
  return next;
}

/** Delete one optic (or per-weapon optic override) entry from localStorage. */
export function resetReticleTuning(
  storageKey: string,
  storage: StorageLike | null = getDefaultStorage(),
): Record<string, ReticleTuning> {
  const all = loadAllSavedReticles(storage);
  if (!(storageKey in all)) return all;
  const next = { ...all };
  delete next[storageKey];
  if (storage) {
    try {
      if (Object.keys(next).length === 0) {
        storage.removeItem(RETICLE_TUNING_STORAGE_KEY);
      } else {
        storage.setItem(RETICLE_TUNING_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}
