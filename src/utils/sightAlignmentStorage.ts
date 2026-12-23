import type { WeaponModelOverride } from '../game/viewmodel';

export const SIGHT_ALIGNMENT_STORAGE_KEY = 'vanguard_zero_sight_alignments_v1';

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

/** Export a single calibrated weapon entry formatted as valid JSON matching WEAPON_MODEL_OVERRIDES. */
export function formatSingleWeaponOverrideJson(
  weaponId: string,
  base: WeaponModelOverride,
  tuning: SightAlignmentTuning,
): string {
  return JSON.stringify(
    {
      [weaponId]: tuningToWeaponModelOverride(base, tuning),
    },
    null,
    2,
  );
}

/** Export ALL weapons (merging saved localStorage calibrations over code defaults) formatted for WEAPON_MODEL_OVERRIDES. */
export function formatAllWeaponOverridesJson(
  weaponIds: string[],
  getBaseOverride: (weaponId: string) => WeaponModelOverride,
  getDefaultAdsFov: (weaponId: string) => number,
  savedMap: Record<string, SightAlignmentTuning>,
): string {
  const result: Record<string, WeaponModelOverride> = {};
  for (const id of weaponIds) {
    const base = getBaseOverride(id);
    const saved = savedMap[id];
    if (saved) {
      const fallback = buildTuningFromOverride(base, getDefaultAdsFov(id));
      result[id] = tuningToWeaponModelOverride(base, sanitizeSightAlignmentTuning(saved, fallback));
    } else {
      result[id] = base;
    }
  }
  return JSON.stringify(result, null, 2);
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
