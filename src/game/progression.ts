import {
  BARREL_OPTIONS,
  DEFAULT_ATTACHMENTS,
  DEFAULT_SECONDARY_ATTACHMENTS,
  GRIP_OPTIONS,
  MAG_OPTIONS,
  MUZZLE_OPTIONS,
  OPTIC_OPTIONS,
  REAR_GRIP_OPTIONS,
  WEAPON_BY_ID,
} from '../data/weapons';
import { CareerProfile, CareerStats, LoadoutSlot, WeaponAttachments, WeaponDef } from '../types/game';

export const MAX_LEVEL = 55;
export const MAX_PRESTIGE = 10;

export const XP_REWARDS = {
  kill: 100,
  headshotBonus: 50,
  assist: 50,
  doubleKill: 100,
  multiKill: 200,
  bombPlant: 250,
  bombDefuse: 250,
  zoneCapture: 150,
  matchWin: 500,
  matchComplete: 250,
} as const;

export interface PrestigeTierDef {
  tier: number;
  name: string;
  subtitle: string;
  primaryColor: string;
  accentColor: string;
  glowColor: string;
}

export const PRESTIGE_TIERS: PrestigeTierDef[] = [
  {
    tier: 1,
    name: 'Iron Vanguard',
    subtitle: 'First Tour Veteran',
    primaryColor: '#94a3b8',
    accentColor: '#e2e8f0',
    glowColor: 'rgba(148, 163, 184, 0.45)',
  },
  {
    tier: 2,
    name: 'Ghost Recon',
    subtitle: 'Deep Cover Specialist',
    primaryColor: '#10b981',
    accentColor: '#6ee7b7',
    glowColor: 'rgba(16, 185, 129, 0.45)',
  },
  {
    tier: 3,
    name: 'Crimson Reaper',
    subtitle: 'Close Quarters Executioner',
    primaryColor: '#ef4444',
    accentColor: '#fca5a5',
    glowColor: 'rgba(239, 68, 68, 0.48)',
  },
  {
    tier: 4,
    name: 'Cobalt Sentinel',
    subtitle: 'Tactical Overwatch Lead',
    primaryColor: '#3b82f6',
    accentColor: '#93c5fd',
    glowColor: 'rgba(59, 130, 246, 0.48)',
  },
  {
    tier: 5,
    name: 'Obsidian Hawk',
    subtitle: 'Night Strike Commander',
    primaryColor: '#6366f1',
    accentColor: '#c7d2fe',
    glowColor: 'rgba(99, 102, 241, 0.5)',
  },
  {
    tier: 6,
    name: 'Solar Valkyrie',
    subtitle: 'Vanguard Air Wing Ace',
    primaryColor: '#f59e0b',
    accentColor: '#fde68a',
    glowColor: 'rgba(245, 158, 11, 0.5)',
  },
  {
    tier: 7,
    name: 'Phantom Warlord',
    subtitle: 'Black Ops Director',
    primaryColor: '#a855f7',
    accentColor: '#e9d5ff',
    glowColor: 'rgba(168, 85, 247, 0.52)',
  },
  {
    tier: 8,
    name: 'Titanium Sovereign',
    subtitle: 'Armored Division Marshal',
    primaryColor: '#06b6d4',
    accentColor: '#a5f3fc',
    glowColor: 'rgba(6, 182, 212, 0.52)',
  },
  {
    tier: 9,
    name: 'Apex Overlord',
    subtitle: 'Theater Strike General',
    primaryColor: '#f43f5e',
    accentColor: '#fda4af',
    glowColor: 'rgba(244, 63, 94, 0.55)',
  },
  {
    tier: 10,
    name: 'Prestige Master',
    subtitle: 'Supreme Vanguard Legend',
    primaryColor: '#fbbf24',
    accentColor: '#fef3c7',
    glowColor: 'rgba(251, 191, 36, 0.62)',
  },
];

const RANK_TITLES: readonly string[] = [
  // 1-3
  'Private I',
  'Private II',
  'Private III',
  // 4-6
  'Private First Class I',
  'Private First Class II',
  'Private First Class III',
  // 7-9
  'Specialist I',
  'Specialist II',
  'Specialist III',
  // 10-12
  'Corporal I',
  'Corporal II',
  'Corporal III',
  // 13-15
  'Sergeant I',
  'Sergeant II',
  'Sergeant III',
  // 16-18
  'Staff Sergeant I',
  'Staff Sergeant II',
  'Staff Sergeant III',
  // 19-21
  'Sergeant First Class I',
  'Sergeant First Class II',
  'Sergeant First Class III',
  // 22-24
  'Master Sergeant I',
  'Master Sergeant II',
  'Master Sergeant III',
  // 25-27
  'First Sergeant I',
  'First Sergeant II',
  'First Sergeant III',
  // 28-30
  'Sergeant Major I',
  'Sergeant Major II',
  'Sergeant Major III',
  // 31-33
  'Warrant Officer I',
  'Warrant Officer II',
  'Chief Warrant Officer',
  // 34-36
  'Second Lieutenant I',
  'Second Lieutenant II',
  'Second Lieutenant III',
  // 37-39
  'First Lieutenant I',
  'First Lieutenant II',
  'First Lieutenant III',
  // 40-42
  'Captain I',
  'Captain II',
  'Captain III',
  // 43-45
  'Major I',
  'Major II',
  'Major III',
  // 46-48
  'Lieutenant Colonel I',
  'Lieutenant Colonel II',
  'Lieutenant Colonel III',
  // 49-51
  'Colonel I',
  'Colonel II',
  'Brigadier General',
  // 52-55
  'Major General',
  'Lieutenant General',
  'Four-Star General',
  '5-Star Commander',
];

/**
 * Escalating quadratic XP requirement for advancing from `level` to `level + 1`.
 * Level 1->2 = 600 XP, scaling smoothly to 8500 XP at Level 54->55.
 * Level 55 requires a 9000 XP cap bar to unlock Prestige eligibility.
 */
export function xpRequiredForLevel(level: number): number {
  const clamped = Math.max(1, Math.floor(level));
  if (clamped >= MAX_LEVEL) {
    return 9000;
  }
  const i = clamped - 1; // 0..53
  const raw = 600 + 55 * i + 1.78 * i * i;
  return Math.round(raw / 50) * 50;
}

export function getPrestigeTier(prestige: number): PrestigeTierDef | null {
  if (prestige <= 0) return null;
  const idx = Math.min(MAX_PRESTIGE, Math.floor(prestige)) - 1;
  return PRESTIGE_TIERS[idx] ?? null;
}

export function getRankTitle(level: number): string {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return RANK_TITLES[clamped - 1] ?? '5-Star Commander';
}

export function canEnterPrestige(profile: CareerProfile): boolean {
  return (
    profile.level >= MAX_LEVEL &&
    profile.xp >= xpRequiredForLevel(MAX_LEVEL) &&
    profile.prestige < MAX_PRESTIGE
  );
}

/**
 * Purely applies an XP delta to a CareerProfile, advancing through levels up to
 * MAX_LEVEL (55) and filling the Level 55 cap bar (9000 XP) for Prestige eligibility.
 */
export function applyXpGain(
  profile: CareerProfile,
  xpDelta: number,
): { profile: CareerProfile; levelsGained: number[]; canPrestige: boolean } {
  const safeDelta = Number.isFinite(xpDelta) ? Math.max(0, Math.floor(xpDelta)) : 0;
  let level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(profile.level)));
  let xp = Math.max(0, Math.floor(profile.xp)) + safeDelta;
  const totalXp = Math.max(0, Math.floor(profile.totalXp)) + safeDelta;
  const levelsGained: number[] = [];

  while (level < MAX_LEVEL) {
    const req = xpRequiredForLevel(level);
    if (xp >= req) {
      xp -= req;
      level += 1;
      levelsGained.push(level);
    } else {
      break;
    }
  }

  if (level >= MAX_LEVEL) {
    level = MAX_LEVEL;
    const cap = xpRequiredForLevel(MAX_LEVEL);
    if (xp > cap) {
      xp = cap;
    }
  }

  const nextProfile: CareerProfile = {
    ...profile,
    level,
    xp,
    totalXp,
    stats: {
      ...profile.stats,
      weaponKills: { ...profile.stats.weaponKills },
    },
  };

  return {
    profile: nextProfile,
    levelsGained,
    canPrestige: canEnterPrestige(nextProfile),
  };
}

/**
 * Enters the next Prestige tier: resets level to 1 and current level XP to 0,
 * increments prestige (up to MAX_PRESTIGE), while preserving totalXp,
 * showPrestigeBadge, and all CareerStats intact.
 */
export function enterPrestige(profile: CareerProfile): CareerProfile {
  const clonedStats: CareerStats = {
    ...profile.stats,
    weaponKills: { ...profile.stats.weaponKills },
  };
  if (!canEnterPrestige(profile)) {
    return {
      ...profile,
      stats: clonedStats,
    };
  }
  return {
    ...profile,
    level: 1,
    xp: 0,
    totalXp: profile.totalXp,
    prestige: Math.min(MAX_PRESTIGE, profile.prestige + 1),
    showPrestigeBadge: profile.showPrestigeBadge,
    stats: clonedStats,
  };
}

export function isWeaponUnlocked(
  weapon: WeaponDef,
  profile: CareerProfile,
  unlockAllPrivate: boolean,
): boolean {
  if (unlockAllPrivate) return true;
  const required = weapon.unlockLevel ?? 1;
  return required <= 1 || profile.level >= required;
}

export function isAttachmentUnlocked(
  unlockLevel: number | undefined,
  profile: CareerProfile,
  unlockAllPrivate: boolean,
): boolean {
  if (unlockAllPrivate) return true;
  if (!unlockLevel || unlockLevel <= 1) return true;
  return profile.level >= unlockLevel;
}

function sanitizeAttachmentsForProfile(
  attachments: WeaponAttachments,
  defaults: WeaponAttachments,
  profile: CareerProfile,
  unlockAll: boolean,
): WeaponAttachments {
  if (unlockAll) return { ...attachments };
  const opticOpt = OPTIC_OPTIONS.find((o) => o.id === attachments.optic);
  const barrelOpt = BARREL_OPTIONS.find((o) => o.id === attachments.barrel);
  const muzzleOpt = MUZZLE_OPTIONS.find((o) => o.id === attachments.muzzle);
  const gripOpt = GRIP_OPTIONS.find((o) => o.id === attachments.grip);
  const magOpt = MAG_OPTIONS.find((o) => o.id === attachments.mag);
  const rearGripOpt = REAR_GRIP_OPTIONS.find((o) => o.id === attachments.rearGrip);

  return {
    optic: isAttachmentUnlocked(opticOpt?.unlockLevel, profile, false)
      ? attachments.optic
      : defaults.optic,
    barrel: isAttachmentUnlocked(barrelOpt?.unlockLevel, profile, false)
      ? attachments.barrel
      : defaults.barrel,
    muzzle: isAttachmentUnlocked(muzzleOpt?.unlockLevel, profile, false)
      ? attachments.muzzle
      : defaults.muzzle,
    grip: isAttachmentUnlocked(gripOpt?.unlockLevel, profile, false)
      ? attachments.grip
      : defaults.grip,
    mag: isAttachmentUnlocked(magOpt?.unlockLevel, profile, false)
      ? attachments.mag
      : defaults.mag,
    rearGrip: isAttachmentUnlocked(rearGripOpt?.unlockLevel, profile, false)
      ? attachments.rearGrip
      : defaults.rearGrip,
    camo: attachments.camo,
  };
}

/**
 * Enforces Career progression locks for Quick Play matches.
 * If a player equipped a high-level weapon or attachment while Private Match "Unlock All"
 * was enabled, Quick Play automatically falls back to starter weapons (`ar_vx4` / `hg_m1911`)
 * and unlocked stock attachments while keeping the saved loadout intact.
 */
export function enforceProgressionLoadout(
  loadout: LoadoutSlot,
  profile: CareerProfile,
  unlockAll: boolean,
): LoadoutSlot {
  if (unlockAll) return loadout;

  const primaryDef = WEAPON_BY_ID[loadout.primaryId];
  const primaryAllowed = Boolean(primaryDef && isWeaponUnlocked(primaryDef, profile, false));
  const safePrimaryId = primaryAllowed ? loadout.primaryId : 'ar_vx4';

  const secondaryDef = WEAPON_BY_ID[loadout.secondaryId];
  const secondaryAllowed = Boolean(secondaryDef && isWeaponUnlocked(secondaryDef, profile, false));
  const safeSecondaryId = secondaryAllowed ? loadout.secondaryId : 'hg_jw3_combat';

  const primaryDefaults: WeaponAttachments = {
    ...DEFAULT_ATTACHMENTS,
    optic: WEAPON_BY_ID[safePrimaryId]?.weaponClass === 'Sniper' ? 'sniper_8x' : 'iron',
  };

  return {
    ...loadout,
    primaryId: safePrimaryId,
    primaryAttachments: primaryAllowed
      ? sanitizeAttachmentsForProfile(loadout.primaryAttachments, primaryDefaults, profile, false)
      : primaryDefaults,
    secondaryId: safeSecondaryId,
    secondaryAttachments: secondaryAllowed
      ? sanitizeAttachmentsForProfile(loadout.secondaryAttachments, DEFAULT_SECONDARY_ATTACHMENTS, profile, false)
      : { ...DEFAULT_SECONDARY_ATTACHMENTS },
  };
}

export interface CareerDerivedStats {
  kd: string;
  winRate: string;
  accuracyPct: string;
  headshotPct: string;
  favoriteWeaponId: string | null;
  formattedTime: string;
}

export function computeCareerDerivedStats(stats: CareerStats): CareerDerivedStats {
  const kills = Math.max(0, stats.kills || 0);
  const deaths = Math.max(0, stats.deaths || 0);
  const wins = Math.max(0, stats.wins || 0);
  const losses = Math.max(0, stats.losses || 0);
  const matchesTotal = Math.max(stats.matchesPlayed || 0, wins + losses);
  const shotsFired = Math.max(0, stats.shotsFired || 0);
  const shotsHit = Math.max(0, stats.shotsHit || 0);
  const headshots = Math.max(0, stats.headshots || 0);
  const timeSec = Math.max(0, Math.floor(stats.timePlayedSec || 0));

  const kd = deaths === 0 ? kills.toFixed(2) : (kills / deaths).toFixed(2);
  const winRate = matchesTotal === 0 ? '0.0%' : `${Math.min(100, (wins / matchesTotal) * 100).toFixed(1)}%`;
  const accuracyPct = shotsFired === 0 ? '0.0%' : `${Math.min(100, (shotsHit / shotsFired) * 100).toFixed(1)}%`;
  const headshotPct = kills === 0 ? '0.0%' : `${Math.min(100, (headshots / kills) * 100).toFixed(1)}%`;

  let favoriteWeaponId: string | null = null;
  let bestKills = 0;
  for (const [weaponId, count] of Object.entries(stats.weaponKills || {})) {
    if (count > bestKills) {
      bestKills = count;
      favoriteWeaponId = weaponId;
    }
  }

  const hours = Math.floor(timeSec / 3600);
  const minutes = Math.floor((timeSec % 3600) / 60);
  const seconds = timeSec % 60;
  const formattedTime =
    hours > 0
      ? `${hours}h ${minutes}m`
      : minutes > 0
      ? `${minutes}m ${String(seconds).padStart(2, '0')}s`
      : `${seconds}s`;

  return {
    kd,
    winRate,
    accuracyPct,
    headshotPct,
    favoriteWeaponId,
    formattedTime,
  };
}
