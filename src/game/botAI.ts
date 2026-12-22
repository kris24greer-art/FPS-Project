import { MapLayoutData } from '../data/maps';
import { WEAPON_BY_ID } from '../data/weapons';
import { BotDifficulty, GameModeId, TeamId, Vec3, WeaponDef } from '../types/game';
import { hasLineOfSight, MatchModeState, resolveCylinderCollisions } from './rules';

export interface BotDifficultyProfile {
  id: BotDifficulty;
  label: string;
  desc: string;
  spreadMult: number;
  warmupMult: number;
  cadenceMult: number;
  damageMult: number;
  speedMult: number;
}

export const BOT_DIFFICULTY_PROFILES: Record<BotDifficulty, BotDifficultyProfile> = {
  recruit: {
    id: 'recruit',
    label: 'Recruit',
    desc: 'Relaxed bots with wider spread and slower reactions.',
    spreadMult: 1.95,
    warmupMult: 1.75,
    cadenceMult: 1.45,
    damageMult: 0.36,
    speedMult: 0.86,
  },
  regular: {
    id: 'regular',
    label: 'Regular',
    desc: 'Balanced classic arcade gunfights.',
    spreadMult: 1.0,
    warmupMult: 1.0,
    cadenceMult: 1.0,
    damageMult: 0.58,
    speedMult: 1.0,
  },
  hardened: {
    id: 'hardened',
    label: 'Hardened',
    desc: 'Sharp tactical bots that flank and punish open lanes.',
    spreadMult: 0.65,
    warmupMult: 0.62,
    cadenceMult: 0.82,
    damageMult: 0.78,
    speedMult: 1.08,
  },
  veteran: {
    id: 'veteran',
    label: 'Veteran',
    desc: 'Elite competitive bots with rapid target lock and lethal bursts.',
    spreadMult: 0.4,
    warmupMult: 0.38,
    cadenceMult: 0.68,
    damageMult: 0.98,
    speedMult: 1.15,
  },
};

export function getBotDifficultyProfile(difficulty?: BotDifficulty): BotDifficultyProfile {
  return BOT_DIFFICULTY_PROFILES[difficulty ?? 'regular'] ?? BOT_DIFFICULTY_PROFILES.regular;
}

export type BotArchetype = 'rusher' | 'anchor' | 'overwatch';

export interface BotEntity {
  id: string;
  name: string;
  team: TeamId;
  archetype: BotArchetype;
  weaponId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  health: number;
  maxHealth: number;
  alive: boolean;
  respawnTimer: number;
  koTimer: number; // 0..0.45s topple transition on defeat
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  currentStreak: number;
  bestStreak: number;
  shotsFired: number;
  shotsHit: number;
  score: number;
  // AI state
  targetWaypoint: { x: number; z: number } | null;
  strafeDir: number;
  strafeTimer: number;
  fireCooldown: number;
  aimWarmup: number; // telegraph windup before first accurate shot
  ammoInMag: number;
  reloadTimer: number;
  lastFireTime: number;
  stuckTimer: number;
  lastPosX: number;
  lastPosZ: number;
  walkPhase: number;
  hitFlashTimer: number;
  flashBlindTimer: number;
  isBoss?: 'hvt' | 'juggernaut';
  bossLabel?: string;
}

const BOT_CALLSIGNS = [
  'SPECTER',
  'VIPER',
  'KESTREL',
  'NOMAD',
  'TALON',
  'WARDEN',
  'BISHOP',
  'REAPER',
  'COBALT',
  'HAVOC',
  'RANGER',
  'JACKAL',
  'SABER',
  'STRIKER',
  'PALADIN',
  'FENRIR',
];

const ARCHETYPE_WEAPONS: Record<BotArchetype, string[]> = {
  rusher: ['smg_mp5_k', 'smg_vector_k', 'smg_p90_pdw', 'smg_mp7_pdw', 'smg_ump45', 'sg_rem870', 'sg_spas12'],
  anchor: ['ar_vx4', 'ar_kestrel47', 'ar_scarab_h', 'ar_acr_vanguard', 'ar_fal_osw', 'ar_honey_s', 'lmg_m249'],
  overwatch: ['sr_l96', 'sr_inter', 'sr_barrett', 'mr_mk14', 'mr_spr208', 'ar_m16_legacy', 'mr_kar98'],
};

export interface CreateBotOverrides {
  name?: string;
  weaponId?: string;
  archetype?: BotArchetype;
  isBoss?: 'hvt' | 'juggernaut';
  bossLabel?: string;
}

export function createBotEntity(
  index: number,
  team: TeamId,
  spawn: { x: number; y: number; z: number; yaw: number },
  maxHealth = 100,
  overrides?: CreateBotOverrides,
): BotEntity {
  const archetypes: BotArchetype[] = ['rusher', 'anchor', 'overwatch'];
  const archetype = overrides?.archetype ?? archetypes[index % archetypes.length];
  const weaponPool = ARCHETYPE_WEAPONS[archetype];
  const pickIdx = (Math.floor(index / archetypes.length) + index * 2) % weaponPool.length;
  const weaponId =
    overrides?.weaponId && WEAPON_BY_ID[overrides.weaponId]
      ? overrides.weaponId
      : weaponPool[pickIdx];
  const weapon = WEAPON_BY_ID[weaponId];

  return {
    id: overrides?.isBoss ? `boss-${overrides.isBoss}-${index}` : `bot-${index}-${team}`,
    name: overrides?.name ?? `${BOT_CALLSIGNS[index % BOT_CALLSIGNS.length]}-${index + 1}`,
    team,
    archetype,
    weaponId,
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    vx: 0,
    vz: 0,
    yaw: spawn.yaw,
    pitch: 0,
    health: maxHealth,
    maxHealth,
    alive: true,
    respawnTimer: 0,
    koTimer: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    headshots: 0,
    currentStreak: 0,
    bestStreak: 0,
    shotsFired: 0,
    shotsHit: 0,
    score: 0,
    targetWaypoint: null,
    strafeDir: index % 2 === 0 ? 1 : -1,
    strafeTimer: 1.5,
    fireCooldown: 0.4,
    aimWarmup: 0.45,
    ammoInMag: weapon?.magSize ?? 30,
    reloadTimer: 0,
    lastFireTime: -10,
    stuckTimer: 0,
    lastPosX: spawn.x,
    lastPosZ: spawn.z,
    walkPhase: 0,
    hitFlashTimer: 0,
    flashBlindTimer: 0,
    isBoss: overrides?.isBoss,
    bossLabel: overrides?.bossLabel,
  };
}

export interface CombatTarget {
  id: string;
  team: TeamId;
  x: number;
  y: number;
  z: number;
  alive: boolean;
}

export interface BotShotEvent {
  bot: BotEntity;
  weapon: WeaponDef;
  origin: Vec3;
  dir: Vec3;
  targetId: string;
}

/**
 * Steps a single bot's tactical movement, objective routing, target acquisition, and firing.
 */
export function stepBotAI(
  bot: BotEntity,
  dt: number,
  layout: MapLayoutData,
  modeId: GameModeId,
  modeState: MatchModeState,
  targets: CombatTarget[],
  nowSec: number,
  gracePeriodActive: boolean,
  difficulty: BotDifficulty = 'regular',
  jammedByCounterUav = false,
): BotShotEvent | null {
  const diff = getBotDifficultyProfile(difficulty);
  if (!bot.alive) {
    if (bot.koTimer > 0) {
      bot.koTimer = Math.max(0, bot.koTimer - dt);
    }
    return null;
  }

  if (bot.hitFlashTimer > 0) bot.hitFlashTimer = Math.max(0, bot.hitFlashTimer - dt);
  if (bot.flashBlindTimer > 0) bot.flashBlindTimer = Math.max(0, bot.flashBlindTimer - dt);
  if (bot.fireCooldown > 0) bot.fireCooldown -= dt;

  const weapon = WEAPON_BY_ID[bot.weaponId] ?? Object.values(WEAPON_BY_ID)[0];

  // Reloading
  if (bot.reloadTimer > 0) {
    bot.reloadTimer -= dt;
    if (bot.reloadTimer <= 0) {
      bot.ammoInMag = weapon.magSize;
    }
  }

  // 1. Find closest visible enemy target
  const isTeamMode = modeId !== 'ffa';
  let bestTarget: CombatTarget | null = null;
  let bestDist = Infinity;
  const botEye: Vec3 = { x: bot.x, y: bot.y + 1.52, z: bot.z };
  const jamSightMult = jammedByCounterUav ? 0.72 : 1.0;

  if (bot.flashBlindTimer <= 0) {
    for (const t of targets) {
      if (!t.alive || t.id === bot.id) continue;
      if (isTeamMode && t.team === bot.team) continue;
      const d = Math.hypot(t.x - bot.x, t.z - bot.z);
      const maxSight = (bot.archetype === 'overwatch' ? 48 : bot.archetype === 'anchor' ? 36 : 26) * jamSightMult;
      if (d < maxSight && d < bestDist) {
        const targetEye: Vec3 = { x: t.x, y: t.y + 1.35, z: t.z };
        if (hasLineOfSight(botEye, targetEye, layout.colliders)) {
          bestDist = d;
          bestTarget = t;
        }
      }
    }
  }

  // 2. Choose movement goal based on archetype + game mode objective
  let moveX = 0;
  let moveZ = 0;
  const baseSpeed =
    bot.archetype === 'rusher' ? 5.9 : bot.archetype === 'anchor' ? 4.8 : 4.3;

  let speedScale = 1.0;

  if (bestTarget) {
    // Face target smoothly
    const dx = bestTarget.x - bot.x;
    const dz = bestTarget.z - bot.z;
    const targetYaw = Math.atan2(-dx, -dz);

    // Tactical range-keeping without sideways ice-skating
    bot.strafeTimer -= dt;
    if (bot.strafeTimer <= 0) {
      bot.strafeTimer = 1.4 + Math.random() * 1.8;
      bot.strafeDir *= -1;
    }

    const desiredRange =
      bot.archetype === 'rusher' ? 7.5 : bot.archetype === 'anchor' ? 14 : 22;
    const nx = dx / Math.max(0.01, bestDist);
    const nz = dz / Math.max(0.01, bestDist);
    const rx = -nz * bot.strafeDir;
    const rz = nx * bot.strafeDir;

    if (bestDist > desiredRange + 3.0) {
      // Advance cleanly forward with only slight diagonal angle, facing direction of travel
      moveX = nx * 0.94 + rx * 0.22;
      moveZ = nz * 0.94 + rz * 0.22;
      speedScale = 0.88;
      const moveYaw = Math.atan2(-moveX, -moveZ);
      bot.yaw = lerpAngle(bot.yaw, moveYaw, Math.min(1, dt * 8));
    } else if (bestDist < desiredRange - 3.5) {
      // Tactical backpedal while keeping rifle on target
      moveX = -nx * 0.85;
      moveZ = -nz * 0.85;
      speedScale = 0.38;
      bot.yaw = lerpAngle(bot.yaw, targetYaw, Math.min(1, dt * 9));
    } else {
      // Plant feet in firing stance (no sideways sliding!)
      moveX = 0;
      moveZ = 0;
      speedScale = 0;
      bot.yaw = lerpAngle(bot.yaw, targetYaw, Math.min(1, dt * 9));
    }

    // Aim telegraph warmup before firing
    bot.aimWarmup = Math.max(0, bot.aimWarmup - dt);
  } else {
    bot.aimWarmup = Math.min(0.42, bot.aimWarmup + dt * 0.6);

    // Pick objective or waypoint
    if (!bot.targetWaypoint || Math.hypot(bot.targetWaypoint.x - bot.x, bot.targetWaypoint.z - bot.z) < 2.2) {
      bot.targetWaypoint = pickBotDestination(bot, layout, modeId, modeState);
    }

    if (bot.targetWaypoint) {
      const dx = bot.targetWaypoint.x - bot.x;
      const dz = bot.targetWaypoint.z - bot.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.2) {
        moveX = dx / d;
        moveZ = dz / d;
        const desiredYaw = Math.atan2(-moveX, -moveZ);
        bot.yaw = lerpAngle(bot.yaw, desiredYaw, Math.min(1, dt * 8));
      }
    }
  }

  // Normalize movement vector & apply collision resolution
  const moveLen = Math.hypot(moveX, moveZ);
  if (moveLen > 0.01 && speedScale > 0) {
    bot.vx = (moveX / moveLen) * baseSpeed * speedScale;
    bot.vz = (moveZ / moveLen) * baseSpeed * speedScale;
  } else {
    bot.vx = 0;
    bot.vz = 0;
  }

  const nextPos = resolveCylinderCollisions(
    { x: bot.x + bot.vx * dt, y: bot.y, z: bot.z + bot.vz * dt },
    0.45,
    1.72,
    layout.colliders,
    layout.preset.bounds,
  );
  bot.x = nextPos.x;
  bot.y = nextPos.y;
  bot.z = nextPos.z;

  // Walk cycle synced to distance
  const movedDist = Math.hypot(bot.x - bot.lastPosX, bot.z - bot.lastPosZ);
  bot.walkPhase += movedDist * 2.4;

  // Stuck detection — pick a new waypoint if blocked
  if (movedDist < 0.02 && !bestTarget) {
    bot.stuckTimer += dt;
    if (bot.stuckTimer > 0.9) {
      bot.stuckTimer = 0;
      bot.targetWaypoint = pickRandomWaypoint(layout);
    }
  } else {
    bot.stuckTimer = 0;
  }
  bot.lastPosX = bot.x;
  bot.lastPosZ = bot.z;

  // 3. Fire weapon if target acquired, warmed up, not reloading, and grace period elapsed
  if (
    bestTarget &&
    !gracePeriodActive &&
    bot.aimWarmup <= 0.01 &&
    bot.fireCooldown <= 0 &&
    bot.reloadTimer <= 0
  ) {
    if (bot.ammoInMag <= 0) {
      bot.reloadTimer = weapon.reloadTime;
      return null;
    }

    bot.ammoInMag -= 1;
    // Slightly paced arcade bot RPM scaled by BotDifficulty
    const baseInterval = 60 / weapon.rpm;
    bot.fireCooldown = Math.max(baseInterval * 1.45 * diff.cadenceMult, 0.11);
    bot.lastFireTime = nowSec;

    // Calculate aim direction with archetype & difficulty angular spread
    const targetPos: Vec3 = { x: bestTarget.x, y: bestTarget.y + 1.25, z: bestTarget.z };
    const dx = targetPos.x - botEye.x;
    const dy = targetPos.y - botEye.y;
    const dz = targetPos.z - botEye.z;
    const dist = Math.max(0.01, Math.hypot(dx, dy, dz));

    const baseSpreadRad =
      bot.archetype === 'overwatch' ? 0.032 : bot.archetype === 'anchor' ? 0.048 : 0.064;
    const spreadRad = baseSpreadRad * diff.spreadMult * (jammedByCounterUav ? 1.3 : 1.0);
    bot.shotsFired += 1;
    const sx = (Math.random() - 0.5) * spreadRad;
    const sy = (Math.random() - 0.5) * spreadRad;
    const sz = (Math.random() - 0.5) * spreadRad;

    const dirX = dx / dist + sx;
    const dirY = dy / dist + sy;
    const dirZ = dz / dist + sz;
    const len = Math.hypot(dirX, dirY, dirZ);

    return {
      bot,
      weapon,
      origin: botEye,
      dir: { x: dirX / len, y: dirY / len, z: dirZ / len },
      targetId: bestTarget.id,
    };
  }

  return null;
}

function pickBotDestination(
  bot: BotEntity,
  layout: MapLayoutData,
  modeId: GameModeId,
  modeState: MatchModeState,
): { x: number; z: number } {
  if (modeId === 'hardpoint') {
    const active = modeState.zones.find((z) => z.active);
    if (active && Math.random() < 0.8) {
      return {
        x: active.x + (Math.random() - 0.5) * 3,
        z: active.z + (Math.random() - 0.5) * 3,
      };
    }
  } else if (modeId === 'domination') {
    const targetZones = modeState.zones.filter((z) => z.owner !== bot.team);
    if (targetZones.length > 0 && Math.random() < 0.72) {
      const pick = targetZones[Math.floor(Math.random() * targetZones.length)];
      return {
        x: pick.x + (Math.random() - 0.5) * 3,
        z: pick.z + (Math.random() - 0.5) * 3,
      };
    }
  } else if (modeId === 'snd') {
    const sites = modeState.zones;
    if (sites.length > 0 && Math.random() < 0.78) {
      const targetSite =
        modeState.bomb.status === 'planted' && modeState.bomb.site
          ? sites.find((s) => s.id === modeState.bomb.site) ?? sites[0]
          : sites[Math.floor(Math.random() * sites.length)];
      return {
        x: targetSite.x + (Math.random() - 0.5) * 4,
        z: targetSite.z + (Math.random() - 0.5) * 4,
      };
    }
  }

  return pickRandomWaypoint(layout);
}

function pickRandomWaypoint(layout: MapLayoutData): { x: number; z: number } {
  const wps = layout.waypoints;
  if (wps.length === 0) return { x: 0, z: 0 };
  const wp = wps[Math.floor(Math.random() * wps.length)];
  return {
    x: wp.x + (Math.random() - 0.5) * 3.5,
    z: wp.z + (Math.random() - 0.5) * 3.5,
  };
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
