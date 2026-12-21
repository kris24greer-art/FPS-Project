import {
  AttachmentOption,
  BARREL_OPTIONS,
  CAMO_OPTIONS,
  GRIP_OPTIONS,
  MAG_OPTIONS,
  MUZZLE_OPTIONS,
  OPTIC_OPTIONS,
  REAR_GRIP_OPTIONS,
  computeEffectiveWeaponStats,
} from '../data/weapons';
import {
  EffectiveWeaponStats,
  RecoilPoint,
  TtkPoint,
  WeaponAttachments,
  WeaponClass,
  WeaponDef,
} from '../types/game';

export type AttachmentSlotKey =
  | 'optic'
  | 'barrel'
  | 'muzzle'
  | 'grip'
  | 'mag'
  | 'rearGrip'
  | 'camo';

export type ImpactSeverity = 'Minor' | 'Moderate' | 'Major';

export interface AttachmentDeltaItem {
  label: string;
  pctText: string;
  rawText: string;
  isPro: boolean;
  severity: ImpactSeverity;
  statKey: string;
}

export interface AttachmentAnalysis {
  pros: AttachmentDeltaItem[];
  cons: AttachmentDeltaItem[];
  verdict: string;
  stackingWarning: string | null;
}

export interface WeaponCompareRow {
  statKey: string;
  label: string;
  unit: string;
  valueA: number;
  valueB: number;
  displayA: string;
  displayB: string;
  deltaText: string;
  winner: 'A' | 'B' | 'tie';
  higherIsBetter: boolean;
}

export interface WeaponBuildComparison {
  statsA: EffectiveWeaponStats;
  statsB: EffectiveWeaponStats;
  ttkA: TtkPoint[];
  ttkB: TtkPoint[];
  recoilA: RecoilPoint[];
  recoilB: RecoilPoint[];
  rows: WeaponCompareRow[];
  winsA: number;
  winsB: number;
}

const TTK_DISTANCES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80] as const;

const SEVERITY_ORDER: Record<ImpactSeverity, number> = {
  Major: 3,
  Moderate: 2,
  Minor: 1,
};

export function getStockAttachmentId(slot: AttachmentSlotKey): string {
  switch (slot) {
    case 'optic':
      return 'iron';
    case 'grip':
      return 'none';
    case 'camo':
      return 'factory';
    case 'barrel':
    case 'muzzle':
    case 'mag':
    case 'rearGrip':
      return 'standard';
  }
}

export function getSlotOptions(slot: AttachmentSlotKey): AttachmentOption<string>[] {
  switch (slot) {
    case 'optic':
      return OPTIC_OPTIONS;
    case 'barrel':
      return BARREL_OPTIONS;
    case 'muzzle':
      return MUZZLE_OPTIONS;
    case 'grip':
      return GRIP_OPTIONS;
    case 'mag':
      return MAG_OPTIONS;
    case 'rearGrip':
      return REAR_GRIP_OPTIONS;
    case 'camo':
      return CAMO_OPTIONS;
  }
}

function getEquippedSlotOption(
  slot: Exclude<AttachmentSlotKey, 'camo'>,
  attachments: WeaponAttachments,
): AttachmentOption<string> {
  const list = getSlotOptions(slot);
  const id = attachments[slot] ?? getStockAttachmentId(slot);
  return list.find((item) => item.id === id) ?? list[0];
}

function falloffFactor(dist: number, start: number, end: number, minRatio: number): number {
  if (dist <= start) return 1.0;
  if (dist >= end) return minRatio;
  const t = (dist - start) / Math.max(0.01, end - start);
  return 1.0 - t * (1.0 - minRatio);
}

function firingTimeMs(
  shots: number,
  rpm: number,
  fireMode: WeaponDef['fireMode'],
  weaponClass: WeaponClass,
): number {
  if (shots <= 1) return 0;
  let base = ((shots - 1) * 60000) / rpm;
  if (fireMode === 'burst') {
    const burstDelay = weaponClass === 'Handgun' ? 75 : 65;
    base += Math.floor((shots - 1) / 3) * burstDelay;
  }
  return base;
}

/**
 * Computes exact 0m-80m (step 5m) chest & headshot TTK and damage curve,
 * reflecting attachment range, muzzle velocity, and pellet spread modifiers.
 */
export function computeTtkCurve(
  weapon: WeaponDef,
  attachments: WeaponAttachments,
): TtkPoint[] {
  const stats = computeEffectiveWeaponStats(weapon, attachments);
  const start = stats.rangeFalloffStart;
  const end = stats.rangeFalloffEnd;
  const minRatio = stats.minDamageRatio;
  const hsMult = stats.headshotMult;
  const pellets = stats.pellets;
  const adsSpread = stats.adsSpread;
  const vel = Math.max(10, stats.muzzleVelocity);
  const rpm = stats.rpm;

  return TTK_DISTANCES.map((dist) => {
    const fo = falloffFactor(dist, start, end, minRatio);
    const perPelletBody = Math.max(1, Math.round(stats.damage * fo));
    const perPelletHead = Math.max(1, Math.round(stats.damage * fo * hsMult));

    let bodyDmg: number;
    let headDmg: number;

    if (pellets <= 1) {
      bodyDmg = perPelletBody;
      headDmg = perPelletHead;
    } else {
      const halfSpreadM = dist * Math.tan(((adsSpread * Math.PI) / 180) * 0.5);
      const bodyFrac =
        halfSpreadM <= 0.34
          ? 1.0
          : Math.min(1.0, (0.34 / halfSpreadM) * Math.min(1.0, 0.72 / halfSpreadM));
      const effPellets = Math.max(1.0, pellets * bodyFrac);
      bodyDmg = Math.max(1, Math.round(perPelletBody * effPellets));

      const headFrac =
        halfSpreadM <= 0.23 ? 1.0 : Math.min(1.0, Math.pow(0.23 / halfSpreadM, 2));
      headDmg = Math.max(bodyDmg, Math.round(bodyDmg * (1.0 + (hsMult - 1.0) * headFrac)));
    }

    const shotsBody = Math.ceil(100 / Math.max(1, bodyDmg));
    const shotsHead = Math.ceil(100 / Math.max(1, headDmg));
    const travelMs = dist > 0 ? (dist / vel) * 1000 : 0;

    const bodyMs = Math.round(
      firingTimeMs(shotsBody, rpm, weapon.fireMode, weapon.weaponClass) + travelMs,
    );
    const headMs = Math.round(
      firingTimeMs(shotsHead, rpm, weapon.fireMode, weapon.weaponClass) + travelMs,
    );

    return { dist, bodyMs, headMs, bodyDmg, headDmg };
  });
}

/**
 * Transforms the weapon's deterministic 20-shot 2D recoil signature using the build's
 * effective horizontal and vertical recoil multipliers.
 */
export function computeScaledRecoilPattern(
  weapon: WeaponDef,
  attachments: WeaponAttachments,
): RecoilPoint[] {
  const stats = computeEffectiveWeaponStats(weapon, attachments);
  return weapon.recoilPattern.map((pt) => ({
    shot: pt.shot,
    x: Number((pt.x * stats.recoilHorizontalMult).toFixed(3)),
    y: Number((pt.y * stats.recoilVerticalMult).toFixed(3)),
  }));
}

/**
 * Detects compounding handling/mobility penalties across all 6 functional slots
 * and returns a concise warning string when 2+ heavy penalties stack.
 */
export function analyzeBuildStacking(
  weapon: WeaponDef,
  attachments: WeaponAttachments,
): string | null {
  const stats = computeEffectiveWeaponStats(weapon, attachments);
  const functionalSlots: Exclude<AttachmentSlotKey, 'camo'>[] = [
    'optic',
    'barrel',
    'muzzle',
    'grip',
    'mag',
    'rearGrip',
  ];

  let adsPenaltyCount = 0;
  let stfPenaltyCount = 0;
  let mobPenaltyCount = 0;

  for (const slot of functionalSlots) {
    const opt = getEquippedSlotOption(slot, attachments);
    if ((opt.adsTimeMult ?? 1) >= 1.05) adsPenaltyCount += 1;
    if ((opt.sprintToFireMult ?? 1) >= 1.05) stfPenaltyCount += 1;
    if ((opt.mobilityMult ?? 1) <= 0.96) mobPenaltyCount += 1;
  }

  const adsDeltaMs = Math.round((stats.adsTime - weapon.adsTime) * 1000);
  const stfDeltaMs = Math.round(stats.sprintToFireMs - weapon.sprintToFireMs);
  const baseMoveSpeed = weapon.mobility * 5.6;
  const mobDeltaPct = Math.round(((stats.movementSpeedMs - baseMoveSpeed) / baseMoveSpeed) * 100);

  if (adsPenaltyCount >= 2 && adsDeltaMs >= 26) {
    return `Stacking ADS penalty (+${adsDeltaMs}ms total)`;
  }
  if (stfPenaltyCount >= 2 && stfDeltaMs >= 22) {
    return `Stacking sprint-to-fire penalty (+${stfDeltaMs}ms total)`;
  }
  if (mobPenaltyCount >= 2 && mobDeltaPct <= -6) {
    return `Stacking mobility penalty (${mobDeltaPct}% move speed)`;
  }
  if (adsDeltaMs >= 55) {
    return `Heavy ADS slowdown (+${adsDeltaMs}ms total)`;
  }
  return null;
}

function classifySeverity(absPct: number, statKey: string, absRaw: number): ImpactSeverity {
  if (statKey === 'adsTime') {
    if (absRaw >= 30 || absPct > 18) return 'Major';
    if (absRaw >= 15 || absPct >= 8) return 'Moderate';
    return 'Minor';
  }
  if (statKey === 'sprintToFireMs') {
    if (absRaw >= 28 || absPct > 18) return 'Major';
    if (absRaw >= 14 || absPct >= 8) return 'Moderate';
    return 'Minor';
  }
  if (absPct > 18) return 'Major';
  if (absPct >= 8) return 'Moderate';
  return 'Minor';
}

function signedPct(pct: number): string {
  const rounded = Math.round(pct);
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

function buildVerdict(
  slot: AttachmentSlotKey,
  pros: AttachmentDeltaItem[],
  cons: AttachmentDeltaItem[],
  isStockSelected: boolean,
): string {
  if (slot === 'camo') {
    return 'Cosmetic tactical finish — zero ballistic or handling impact.';
  }
  if (pros.length === 0 && cons.length === 0) {
    return isStockSelected
      ? 'Factory baseline — balanced handling with zero stat penalties.'
      : 'Matches current build profile with identical ballistic numbers.';
  }

  const hasPro = (key: string) => pros.some((p) => p.statKey === key);
  const hasCon = (key: string) => cons.some((c) => c.statKey === key);

  if (hasPro('suppressed')) {
    return hasCon('effectiveRangeM')
      ? 'Stealth minimap suppression and smoother kick with modest range drop.'
      : 'Full stealth suppression with balanced handling.';
  }

  if (hasPro('effectiveRangeM') && hasPro('muzzleVelocity')) {
    if (hasCon('adsTime') || hasCon('movementSpeedMs')) {
      return 'Extends lethal range and velocity at the cost of heavier ADS handling.';
    }
    return 'Strong range and velocity upgrade with minimal mobility tax.';
  }

  if ((hasPro('adsTime') || hasPro('sprintToFireMs')) && hasCon('effectiveRangeM')) {
    return 'Snappier CQB handling and sprint-to-fire built for aggressive close pushes.';
  }

  if ((hasPro('adsTime') || hasPro('sprintToFireMs')) && (hasCon('recoilVertical') || hasCon('recoilHorizontal'))) {
    return 'Faster snap aim and ready speed in exchange for livelier muzzle kick.';
  }

  if (hasPro('magSize')) {
    return hasCon('reloadTime') || hasCon('adsTime')
      ? 'Sustained multi-kill capacity trading away reload speed and agility.'
      : 'Boosts magazine uptime for extended gunfights.';
  }

  if (hasPro('reloadTime') && cons.length === 0) {
    return 'Pure reload tempo upgrade with zero handling downsides.';
  }

  if (hasPro('recoilVertical') && hasPro('recoilHorizontal')) {
    return hasCon('adsTime') || hasCon('movementSpeedMs')
      ? 'Locks down recoil tightly for lane control, trading away snap speed.'
      : 'Clean all-around recoil stabilization with virtually no downside.';
  }

  if (hasPro('recoilVertical')) {
    return hasCon('adsTime')
      ? 'Sharply tames vertical muzzle climb for slightly slower ADS.'
      : 'Reduces vertical kick for easier mid-range tracking.';
  }

  if (hasPro('hipSpread') && (hasPro('sprintToFireMs') || hasPro('movementSpeedMs'))) {
    return 'Tightens hipfire grouping and sharpens close-quarters mobility.';
  }

  if (hasPro('adsZoomFov')) {
    return hasCon('adsTime')
      ? 'Precision optical magnification for distant targets with slower ADS.'
      : 'Clear sight picture for accurate target acquisition.';
  }

  if (pros.length > 0 && cons.length === 0) {
    return `Pure ${pros[0].label.toLowerCase()} upgrade with zero trade-offs.`;
  }
  if (pros.length === 0 && cons.length > 0) {
    return `Resets slot benefits, trading away ${cons[0].label.toLowerCase()}.`;
  }

  return `Trades ${cons[0].label.toLowerCase()} to strengthen ${pros[0].label.toLowerCase()}.`;
}

/**
 * Analyzes an attachment candidate against the current build (or against factory stock
 * when inspecting the currently equipped item), returning exact % & raw-unit pros/cons,
 * impact severity, one-line Smart Verdict, and build stacking warnings.
 */
export function analyzeAttachmentCandidate(
  weapon: WeaponDef,
  currentAttachments: WeaponAttachments,
  slot: AttachmentSlotKey,
  candidateId: string,
): AttachmentAnalysis {
  if (slot === 'camo') {
    return {
      pros: [],
      cons: [],
      verdict: 'Cosmetic tactical finish — zero ballistic or handling impact.',
      stackingWarning: analyzeBuildStacking(weapon, currentAttachments),
    };
  }

  const candidateAttachments: WeaponAttachments = {
    ...currentAttachments,
    [slot]: candidateId,
  };

  const stockId = getStockAttachmentId(slot);
  const isAlreadyEquipped = currentAttachments[slot] === candidateId;
  const baselineAttachments: WeaponAttachments = isAlreadyEquipped
    ? { ...currentAttachments, [slot]: stockId }
    : currentAttachments;

  const baseStats = computeEffectiveWeaponStats(weapon, baselineAttachments);
  const candStats = computeEffectiveWeaponStats(weapon, candidateAttachments);

  const pros: AttachmentDeltaItem[] = [];
  const cons: AttachmentDeltaItem[] = [];

  const pushDelta = (
    statKey: string,
    label: string,
    baseVal: number,
    candVal: number,
    higherIsBetter: boolean,
    formatRaw: (delta: number) => string,
    minPctThreshold = 0.8,
  ) => {
    const rawDelta = candVal - baseVal;
    if (Math.abs(rawDelta) < 1e-6 || Math.abs(baseVal) < 1e-6) return;
    const pct = (rawDelta / baseVal) * 100;
    const absPct = Math.abs(pct);
    const absRawMs = statKey === 'adsTime' ? Math.abs(rawDelta * 1000) : Math.abs(rawDelta);

    if (absPct < minPctThreshold && !(statKey === 'adsTime' && absRawMs >= 4)) return;

    const isPro = higherIsBetter ? rawDelta > 0 : rawDelta < 0;
    const severity = classifySeverity(absPct, statKey, absRawMs);

    const item: AttachmentDeltaItem = {
      label,
      pctText: signedPct(pct),
      rawText: formatRaw(rawDelta),
      isPro,
      severity,
      statKey,
    };

    if (isPro) pros.push(item);
    else cons.push(item);
  };

  // Suppressor toggle
  if (candStats.suppressed !== baseStats.suppressed) {
    const item: AttachmentDeltaItem = {
      label: 'Sound Suppression',
      pctText: candStats.suppressed ? 'STEALTH' : 'UNSUPPRESSED',
      rawText: candStats.suppressed ? 'Off minimap' : 'Reveals pings',
      isPro: candStats.suppressed,
      severity: 'Major',
      statKey: 'suppressed',
    };
    if (item.isPro) pros.push(item);
    else cons.push(item);
  }

  pushDelta(
    'effectiveRangeM',
    'Effective Range',
    baseStats.effectiveRangeM,
    candStats.effectiveRangeM,
    true,
    (d) => `${d > 0 ? '+' : ''}${d.toFixed(1)}m`,
  );

  pushDelta(
    'muzzleVelocity',
    'Muzzle Velocity',
    baseStats.muzzleVelocity,
    candStats.muzzleVelocity,
    true,
    (d) => `${d > 0 ? '+' : ''}${Math.round(d)} m/s`,
  );

  pushDelta(
    'recoilVertical',
    'Vertical Recoil',
    baseStats.recoilVertical,
    candStats.recoilVertical,
    false,
    (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}°`,
  );

  pushDelta(
    'recoilHorizontal',
    'Horizontal Recoil',
    baseStats.recoilHorizontal,
    candStats.recoilHorizontal,
    false,
    (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}°`,
  );

  pushDelta(
    'adsTime',
    'ADS Time',
    baseStats.adsTime,
    candStats.adsTime,
    false,
    (d) => {
      const ms = Math.round(d * 1000);
      return `${ms > 0 ? '+' : ''}${ms}ms`;
    },
  );

  pushDelta(
    'sprintToFireMs',
    'Sprint-to-Fire',
    baseStats.sprintToFireMs,
    candStats.sprintToFireMs,
    false,
    (d) => `${d > 0 ? '+' : ''}${Math.round(d)}ms`,
  );

  pushDelta(
    'magSize',
    'Mag Capacity',
    baseStats.magSize,
    candStats.magSize,
    true,
    (d) => `${d > 0 ? '+' : ''}${Math.round(d)} rds`,
  );

  pushDelta(
    'reloadTime',
    'Reload Time',
    baseStats.reloadTime,
    candStats.reloadTime,
    false,
    (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}s`,
  );

  pushDelta(
    'movementSpeedMs',
    'Move Speed',
    baseStats.movementSpeedMs,
    candStats.movementSpeedMs,
    true,
    (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)} m/s`,
  );

  pushDelta(
    'hipSpread',
    'Hipfire Spread',
    baseStats.hipSpread,
    candStats.hipSpread,
    false,
    (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}°`,
  );

  // Include ADS Spread explicitly for Optics / Precision classes where aim cone matters most
  if (
    slot === 'optic' ||
    weapon.weaponClass === 'Shotgun' ||
    weapon.weaponClass === 'Sniper' ||
    weapon.weaponClass === 'Marksman'
  ) {
    pushDelta(
      'adsSpread',
      'ADS Accuracy',
      baseStats.adsSpread,
      candStats.adsSpread,
      false,
      (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}°`,
    );
  }

  // Optic magnification note when zoom level shifts meaningfully
  if (slot === 'optic' && Math.abs(candStats.adsZoomFov - baseStats.adsZoomFov) >= 3) {
    const zoomFactor = Number((90 / Math.max(12, candStats.adsZoomFov)).toFixed(1));
    const moreZoom = candStats.adsZoomFov < baseStats.adsZoomFov;
    const fovDiff = Math.abs(Math.round(candStats.adsZoomFov - baseStats.adsZoomFov));
    pros.push({
      label: moreZoom ? 'Optic Magnification' : 'Wider Sight Picture',
      pctText: `${zoomFactor}x`,
      rawText: `${Math.round(candStats.adsZoomFov)}° FOV`,
      isPro: true,
      severity: fovDiff >= 18 ? 'Major' : fovDiff >= 8 ? 'Moderate' : 'Minor',
      statKey: 'adsZoomFov',
    });
  }

  const sortItems = (list: AttachmentDeltaItem[]) =>
    list.sort((a, b) => {
      const sevDiff = SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity];
      if (sevDiff !== 0) return sevDiff;
      const numA = Math.abs(parseFloat(a.pctText)) || 0;
      const numB = Math.abs(parseFloat(b.pctText)) || 0;
      return numB - numA;
    });

  sortItems(pros);
  sortItems(cons);

  return {
    pros,
    cons,
    verdict: buildVerdict(slot, pros, cons, candidateId === stockId),
    stackingWarning: analyzeBuildStacking(weapon, candidateAttachments),
  };
}

/**
 * Compares two full weapon builds side-by-side across all key Gunsmith specs,
 * returning exact numeric comparison rows with winner indicators plus TTK & recoil curves.
 */
export function compareWeaponBuilds(
  wA: WeaponDef,
  attA: WeaponAttachments,
  wB: WeaponDef,
  attB: WeaponAttachments,
): WeaponBuildComparison {
  const statsA = computeEffectiveWeaponStats(wA, attA);
  const statsB = computeEffectiveWeaponStats(wB, attB);
  const ttkA = computeTtkCurve(wA, attA);
  const ttkB = computeTtkCurve(wB, attB);
  const recoilA = computeScaledRecoilPattern(wA, attA);
  const recoilB = computeScaledRecoilPattern(wB, attB);

  const specs: {
    statKey: string;
    label: string;
    unit: string;
    valA: number;
    valB: number;
    higherIsBetter: boolean;
    fmt: (v: number) => string;
    fmtDelta: (d: number) => string;
  }[] = [
    {
      statKey: 'damageClose',
      label: 'Damage (Close)',
      unit: 'HP',
      valA: statsA.damageClose,
      valB: statsB.damageClose,
      higherIsBetter: true,
      fmt: (v) => `${Math.round(v)}`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
    },
    {
      statKey: 'damageLong',
      label: 'Damage (Long)',
      unit: 'HP',
      valA: statsA.damageLong,
      valB: statsB.damageLong,
      higherIsBetter: true,
      fmt: (v) => `${Math.round(v)}`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
    },
    {
      statKey: 'rpm',
      label: 'Fire Rate',
      unit: 'RPM',
      valA: statsA.rpm,
      valB: statsB.rpm,
      higherIsBetter: true,
      fmt: (v) => `${Math.round(v)}`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
    },
    {
      statKey: 'ttkMs',
      label: 'Optimal TTK (Body)',
      unit: 'ms',
      valA: statsA.ttkMs,
      valB: statsB.ttkMs,
      higherIsBetter: false,
      fmt: (v) => (v === 0 ? '0ms (1-Shot)' : `${Math.round(v)}ms`),
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}ms`,
    },
    {
      statKey: 'ttkHeadMs',
      label: 'Optimal TTK (Head)',
      unit: 'ms',
      valA: statsA.ttkHeadMs,
      valB: statsB.ttkHeadMs,
      higherIsBetter: false,
      fmt: (v) => (v === 0 ? '0ms (1-Shot)' : `${Math.round(v)}ms`),
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}ms`,
    },
    {
      statKey: 'magSize',
      label: 'Mag Size',
      unit: 'rds',
      valA: statsA.magSize,
      valB: statsB.magSize,
      higherIsBetter: true,
      fmt: (v) => `${Math.round(v)}`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
    },
    {
      statKey: 'reserveAmmo',
      label: 'Reserve Ammo',
      unit: 'rds',
      valA: statsA.reserveAmmo,
      valB: statsB.reserveAmmo,
      higherIsBetter: true,
      fmt: (v) => `${Math.round(v)}`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
    },
    {
      statKey: 'reloadTime',
      label: 'Reload Time',
      unit: 's',
      valA: statsA.reloadTime,
      valB: statsB.reloadTime,
      higherIsBetter: false,
      fmt: (v) => `${v.toFixed(2)}s`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}s`,
    },
    {
      statKey: 'adsTime',
      label: 'ADS Time',
      unit: 'ms',
      valA: Math.round(statsA.adsTime * 1000),
      valB: Math.round(statsB.adsTime * 1000),
      higherIsBetter: false,
      fmt: (v) => `${Math.round(v)}ms`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}ms`,
    },
    {
      statKey: 'sprintToFireMs',
      label: 'Sprint-to-Fire',
      unit: 'ms',
      valA: statsA.sprintToFireMs,
      valB: statsB.sprintToFireMs,
      higherIsBetter: false,
      fmt: (v) => `${Math.round(v)}ms`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}ms`,
    },
    {
      statKey: 'movementSpeedMs',
      label: 'Movement Speed',
      unit: 'm/s',
      valA: statsA.movementSpeedMs,
      valB: statsB.movementSpeedMs,
      higherIsBetter: true,
      fmt: (v) => `${v.toFixed(2)} m/s`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}`,
    },
    {
      statKey: 'muzzleVelocity',
      label: 'Muzzle Velocity',
      unit: 'm/s',
      valA: statsA.muzzleVelocity,
      valB: statsB.muzzleVelocity,
      higherIsBetter: true,
      fmt: (v) => `${Math.round(v)} m/s`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
    },
    {
      statKey: 'effectiveRangeM',
      label: 'Effective Range',
      unit: 'm',
      valA: statsA.effectiveRangeM,
      valB: statsB.effectiveRangeM,
      higherIsBetter: true,
      fmt: (v) => `${v.toFixed(1)}m`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${d.toFixed(1)}m`,
    },
    {
      statKey: 'recoilVertical',
      label: 'Vertical Recoil',
      unit: '°',
      valA: statsA.recoilVertical,
      valB: statsB.recoilVertical,
      higherIsBetter: false,
      fmt: (v) => `${v.toFixed(2)}°`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}°`,
    },
    {
      statKey: 'recoilHorizontal',
      label: 'Horizontal Recoil',
      unit: '°',
      valA: statsA.recoilHorizontal,
      valB: statsB.recoilHorizontal,
      higherIsBetter: false,
      fmt: (v) => `${v.toFixed(2)}°`,
      fmtDelta: (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}°`,
    },
  ];

  let winsA = 0;
  let winsB = 0;

  const rows: WeaponCompareRow[] = specs.map((s) => {
    const diff = s.valA - s.valB;
    let winner: 'A' | 'B' | 'tie' = 'tie';
    if (Math.abs(diff) > 1e-4) {
      winner = (s.higherIsBetter ? diff > 0 : diff < 0) ? 'A' : 'B';
      if (winner === 'A') winsA += 1;
      else winsB += 1;
    }
    return {
      statKey: s.statKey,
      label: s.label,
      unit: s.unit,
      valueA: s.valA,
      valueB: s.valB,
      displayA: s.fmt(s.valA),
      displayB: s.fmt(s.valB),
      deltaText: Math.abs(diff) <= 1e-4 ? '—' : s.fmtDelta(diff),
      winner,
      higherIsBetter: s.higherIsBetter,
    };
  });

  return {
    statsA,
    statsB,
    ttkA,
    ttkB,
    recoilA,
    recoilB,
    rows,
    winsA,
    winsB,
  };
}
