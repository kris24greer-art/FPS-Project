import { GAME_MODE_MAP, WEAPON_BY_ID } from '../data/weapons';
import {
  BombState,
  GameModeId,
  KillstreakId,
  LobbyPlayer,
  MapBoxCollider,
  MapSpawnPoint,
  MapZoneDef,
  MatchMvpSummary,
  TeamId,
  Vec3,
  WeaponDef,
  ZoneStatus,
} from '../types/game';

/**
 * Computes bullet damage with linear range falloff and headshot multiplier.
 */
export function computeShotDamage(
  weapon: WeaponDef,
  distanceMeters: number,
  isHeadshot: boolean,
  rangeMult = 1.0,
): number {
  const start = weapon.rangeFalloffStart * rangeMult;
  const end = weapon.rangeFalloffEnd * rangeMult;
  let falloff = 1.0;
  if (distanceMeters > start) {
    if (distanceMeters >= end) {
      falloff = weapon.minDamageRatio;
    } else {
      const t = (distanceMeters - start) / Math.max(0.01, end - start);
      falloff = 1 - t * (1 - weapon.minDamageRatio);
    }
  }
  const mult = isHeadshot ? weapon.headshotMult : 1.0;
  return Math.max(1, Math.round(weapon.damage * falloff * mult));
}

/**
 * Computes bullet damage respecting Private Match custom rules (e.g. Headshots-Only).
 */
export function computeCustomShotDamage(
  weapon: WeaponDef,
  distanceMeters: number,
  isHeadshot: boolean,
  rangeMult = 1.0,
  headshotsOnly = false,
): number {
  if (headshotsOnly && !isHeadshot) {
    return 0;
  }
  return computeShotDamage(weapon, distanceMeters, isHeadshot, rangeMult);
}

/**
 * Returns true only for true explosive rocket launchers (blastRadius > 0).
 * Directed-energy weapons like sp_plasma_rifle fire pinpoint hitscan plasma bolts
 * so hits reliably deal damage, headshots, hitmarkers, XP, and kill feed entries.
 */
export function isExplosiveLauncherWeapon(weapon: WeaponDef): boolean {
  return weapon.weaponClass === 'Launcher' && (weapon.blastRadius ?? 0) > 0 && weapon.id !== 'sp_plasma_rifle';
}

export function isPlasmaWeapon(weapon: WeaponDef): boolean {
  return weapon.id === 'sp_plasma_rifle';
}

export const KILLSTREAK_THRESHOLDS: Record<KillstreakId, number> = {
  uav: 3,
  counter_uav: 5,
  airstrike: 7,
};

/**
 * Evaluates which 3-tier killstreaks unlock when moving from prevStreak to nextStreak.
 */
export function evaluateKillstreakUnlocks(prevStreak: number, nextStreak: number): KillstreakId[] {
  const unlocked: KillstreakId[] = [];
  if (nextStreak <= prevStreak) return unlocked;
  if (prevStreak < KILLSTREAK_THRESHOLDS.uav && nextStreak >= KILLSTREAK_THRESHOLDS.uav) {
    unlocked.push('uav');
  }
  if (prevStreak < KILLSTREAK_THRESHOLDS.counter_uav && nextStreak >= KILLSTREAK_THRESHOLDS.counter_uav) {
    unlocked.push('counter_uav');
  }
  if (prevStreak < KILLSTREAK_THRESHOLDS.airstrike && nextStreak >= KILLSTREAK_THRESHOLDS.airstrike) {
    unlocked.push('airstrike');
  }
  return unlocked;
}

/**
 * Computes Post-Match MVP Showcase cards: Top Killer, Highest Accuracy, Longest Killstreak.
 */
export function computeMatchMvp(players: LobbyPlayer[]): MatchMvpSummary {
  if (players.length === 0) {
    return { topKiller: null, highestAccuracy: null, longestStreak: null };
  }

  const byKills = [...players].sort((a, b) => b.kills - a.kills || b.score - a.score || a.deaths - b.deaths);
  const topK = byKills[0];
  const topKiller = topK
    ? {
        playerId: topK.id,
        playerName: topK.name,
        team: topK.team,
        valueLabel: `${topK.kills} KILLS`,
        detail: `${WEAPON_BY_ID[topK.weaponId]?.name ?? topK.weaponId} · ${topK.score} PTS`,
        prestige: topK.prestige,
        level: topK.level,
      }
    : null;

  // Highest Accuracy (prefer players who fired at least 5 shots, otherwise fallback to highest shotsHit ratio)
  const accuracyRanked = [...players]
    .map((p) => {
      const fired = Math.max(0, p.shotsFired ?? 0);
      const hit = Math.max(0, p.shotsHit ?? 0);
      const pct = fired > 0 ? Math.min(100, Math.round((hit / fired) * 100)) : 0;
      return { p, fired, hit, pct };
    })
    .sort((a, b) => {
      const aQual = a.fired >= 5 ? 1 : 0;
      const bQual = b.fired >= 5 ? 1 : 0;
      if (aQual !== bQual) return bQual - aQual;
      return b.pct - a.pct || b.hit - a.hit || b.p.kills - a.p.kills;
    });
  const topAcc = accuracyRanked[0];
  const highestAccuracy = topAcc
    ? {
        playerId: topAcc.p.id,
        playerName: topAcc.p.name,
        team: topAcc.p.team,
        valueLabel: `${topAcc.pct}% ACC`,
        detail: `${topAcc.hit}/${topAcc.fired} HITS · ${topAcc.p.headshots ?? 0} HS`,
        prestige: topAcc.p.prestige,
        level: topAcc.p.level,
      }
    : null;

  const byStreak = [...players].sort(
    (a, b) => (b.bestStreak ?? 0) - (a.bestStreak ?? 0) || b.kills - a.kills || b.score - a.score,
  );
  const topStr = byStreak[0];
  const streakVal = topStr ? Math.max(topStr.bestStreak ?? 0, topStr.kills > 0 ? 1 : 0) : 0;
  const longestStreak = topStr
    ? {
        playerId: topStr.id,
        playerName: topStr.name,
        team: topStr.team,
        valueLabel: `${streakVal} STREAK`,
        detail: `${topStr.kills}K / ${topStr.deaths}D · ${(topStr.kills / Math.max(1, topStr.deaths)).toFixed(2)} K/D`,
        prestige: topStr.prestige,
        level: topStr.level,
      }
    : null;

  return { topKiller, highestAccuracy, longestStreak };
}

/**
 * Resolves a player cylinder (radius r, feet at y, height h) against static AABB colliders.
 * Returns updated position and whether the player is grounded.
 */
export function resolveCylinderCollisions(
  pos: Vec3,
  radius: number,
  height: number,
  colliders: MapBoxCollider[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): { x: number; y: number; z: number; grounded: boolean } {
  let x = Math.max(bounds.minX + radius, Math.min(bounds.maxX - radius, pos.x));
  let y = pos.y;
  let z = Math.max(bounds.minZ + radius, Math.min(bounds.maxZ - radius, pos.z));
  let grounded = false;

  if (y <= 0) {
    y = 0;
    grounded = true;
  }

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.collidable === false) continue;

    const minX = c.x - c.w * 0.5;
    const maxX = c.x + c.w * 0.5;
    const minY = c.y;
    const maxY = c.y + c.h;
    const minZ = c.z - c.d * 0.5;
    const maxZ = c.z + c.d * 0.5;

    // Vertical overlap check
    if (y + height <= minY + 0.01 || y >= maxY - 0.01) continue;

    // Closest point on AABB XZ to cylinder center
    const closestX = Math.max(minX, Math.min(x, maxX));
    const closestZ = Math.max(minZ, Math.min(z, maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      // Allow stepping up onto low surfaces (<= 0.45m above feet) or landing on top of boxes
      if (y >= maxY - 0.45 && y <= maxY + 0.08) {
        y = maxY;
        grounded = true;
        continue;
      }

      if (distSq > 0.000001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        x += (dx / dist) * push;
        z += (dz / dist) * push;
      } else {
        // Center is inside box: push out along smallest penetration axis
        const penLeft = Math.abs(x - minX);
        const penRight = Math.abs(maxX - x);
        const penBack = Math.abs(z - minZ);
        const penFront = Math.abs(maxZ - z);
        const minPen = Math.min(penLeft, penRight, penBack, penFront);
        if (minPen === penLeft) x = minX - radius;
        else if (minPen === penRight) x = maxX + radius;
        else if (minPen === penBack) z = minZ - radius;
        else z = maxZ + radius;
      }
    }
  }

  return { x, y, z, grounded };
}

/**
 * Slab ray-AABB intersection returning distance t >= 0 or null if no hit.
 */
export function rayIntersectsBox(
  origin: Vec3,
  dir: Vec3,
  box: MapBoxCollider,
  maxDist: number,
): number | null {
  const minX = box.x - box.w * 0.5;
  const maxX = box.x + box.w * 0.5;
  const minY = box.y;
  const maxY = box.y + box.h;
  const minZ = box.z - box.d * 0.5;
  const maxZ = box.z + box.d * 0.5;

  let tmin = 0;
  let tmax = maxDist;

  // X slab
  if (Math.abs(dir.x) < 1e-8) {
    if (origin.x < minX || origin.x > maxX) return null;
  } else {
    const inv = 1 / dir.x;
    let t1 = (minX - origin.x) * inv;
    let t2 = (maxX - origin.x) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  // Y slab
  if (Math.abs(dir.y) < 1e-8) {
    if (origin.y < minY || origin.y > maxY) return null;
  } else {
    const inv = 1 / dir.y;
    let t1 = (minY - origin.y) * inv;
    let t2 = (maxY - origin.y) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  // Z slab
  if (Math.abs(dir.z) < 1e-8) {
    if (origin.z < minZ || origin.z > maxZ) return null;
  } else {
    const inv = 1 / dir.z;
    let t1 = (minZ - origin.z) * inv;
    let t2 = (maxZ - origin.z) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin >= 0 && tmin <= maxDist ? tmin : null;
}

/**
 * Slab ray-AABB intersection returning both hit distance and outward surface normal
 * for accurate bullet hole decal alignment and surface-normal impact sparks/dust.
 */
export function rayIntersectsBoxWithNormal(
  origin: Vec3,
  dir: Vec3,
  box: MapBoxCollider,
  maxDist: number,
): { dist: number; normal: Vec3 } | null {
  const minX = box.x - box.w * 0.5;
  const maxX = box.x + box.w * 0.5;
  const minY = box.y;
  const maxY = box.y + box.h;
  const minZ = box.z - box.d * 0.5;
  const maxZ = box.z + box.d * 0.5;

  let tmin = 0;
  let tmax = maxDist;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  // X slab
  if (Math.abs(dir.x) < 1e-8) {
    if (origin.x < minX || origin.x > maxX) return null;
  } else {
    const inv = 1 / dir.x;
    let t1 = (minX - origin.x) * inv;
    let t2 = (maxX - origin.x) * inv;
    let sign = -1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = sign;
      ny = 0;
      nz = 0;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  // Y slab
  if (Math.abs(dir.y) < 1e-8) {
    if (origin.y < minY || origin.y > maxY) return null;
  } else {
    const inv = 1 / dir.y;
    let t1 = (minY - origin.y) * inv;
    let t2 = (maxY - origin.y) * inv;
    let sign = -1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = 0;
      ny = sign;
      nz = 0;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  // Z slab
  if (Math.abs(dir.z) < 1e-8) {
    if (origin.z < minZ || origin.z > maxZ) return null;
  } else {
    const inv = 1 / dir.z;
    let t1 = (minZ - origin.z) * inv;
    let t2 = (maxZ - origin.z) * inv;
    let sign = -1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = 0;
      ny = 0;
      nz = sign;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (tmin <= 0 || tmin > maxDist) return null;
  return { dist: tmin, normal: { x: nx, y: ny, z: nz } };
}

/**
 * Checks line of sight between two 3D points against all map box colliders.
 */
export function hasLineOfSight(a: Vec3, b: Vec3, colliders: MapBoxCollider[]): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.001) return true;
  const dir: Vec3 = { x: dx / dist, y: dy / dist, z: dz / dist };
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.collidable === false) continue;
    const hit = rayIntersectsBox(a, dir, c, dist - 0.15);
    if (hit !== null && hit > 0.05) return false;
  }
  return true;
}

/**
 * Ray-hit check against a standing humanoid hitbox (body + head sphere).
 */
export function rayHitActor(
  origin: Vec3,
  dir: Vec3,
  actorPos: Vec3,
  maxDist: number,
  crouching = false,
): { dist: number; headshot: boolean } | null {
  const bodyH = crouching ? 1.25 : 1.72;
  const headY = actorPos.y + bodyH - 0.14;
  const headRadius = 0.23;

  // 1. Check Head Sphere first
  const hx = origin.x - actorPos.x;
  const hy = origin.y - headY;
  const hz = origin.z - actorPos.z;
  const b = hx * dir.x + hy * dir.y + hz * dir.z;
  const c = hx * hx + hy * hy + hz * hz - headRadius * headRadius;
  const disc = b * b - c;
  if (disc >= 0) {
    const t = -b - Math.sqrt(disc);
    if (t >= 0 && t <= maxDist) {
      return { dist: t, headshot: true };
    }
  }

  // 2. Check Torso / Legs AABB
  const torsoBox: MapBoxCollider = {
    x: actorPos.x,
    y: actorPos.y,
    z: actorPos.z,
    w: 0.68,
    h: bodyH - 0.22,
    d: 0.68,
    material: 'concrete',
  };
  const bodyHit = rayIntersectsBox(origin, dir, torsoBox, maxDist);
  if (bodyHit !== null) {
    return { dist: bodyHit, headshot: false };
  }

  return null;
}

/**
 * Selects the safest spawn point for a player/team maximizing distance from active enemies.
 * - In team modes with `strictTeamHome = true` (match start & S&D round starts), strictly spawns
 *   each team in its own opposite competitive home zone.
 * - During mid-match team respawns, strongly prefers the team's competitive side (+10m bonus)
 *   while flipping cleanly to the opposite side if enemies push into home spawn.
 */
export function selectBestSpawn(
  spawns: MapSpawnPoint[],
  team: TeamId,
  isTeamBased: boolean,
  enemyPositions: Vec3[],
  strictTeamHome = false,
  colliders?: MapBoxCollider[],
): MapSpawnPoint {
  const dedicatedHome = isTeamBased ? spawns.filter((s) => s.team === team) : [];
  let pool: MapSpawnPoint[];
  if (isTeamBased && strictTeamHome && dedicatedHome.length > 0) {
    pool = dedicatedHome;
  } else if (isTeamBased) {
    const teamAndNeutral = spawns.filter((s) => s.team === team || s.team === 'any');
    pool = teamAndNeutral.length > 0 ? teamAndNeutral : spawns;
  } else {
    pool = spawns;
  }

  if (enemyPositions.length === 0) {
    return pool[Math.floor(Math.random() * pool.length)] ?? pool[0];
  }

  let best = pool[0];
  let bestScore = -Infinity;

  for (const sp of pool) {
    let minEnemyDist = Infinity;
    let visibleByEnemies = 0;
    const spEye: Vec3 = { x: sp.x, y: 1.5, z: sp.z };

    for (const ep of enemyPositions) {
      const d = Math.hypot(sp.x - ep.x, sp.z - ep.z);
      if (d < minEnemyDist) minEnemyDist = d;
      if (colliders && d < 55) {
        const epEye: Vec3 = { x: ep.x, y: ep.y + 1.5, z: ep.z };
        if (hasLineOfSight(spEye, epEye, colliders)) {
          visibleByEnemies += 1;
        }
      }
    }

    // Strong competitive opposite-side preference unless enemy is actively invading home spawn (<16m)
    const homeSafe = minEnemyDist >= 16 && visibleByEnemies === 0;
    const teamBonus = isTeamBased && sp.team === team ? (homeSafe ? 10.0 : 1.5) : 0;
    // Heavy penalties for spawning too close (<12m) or in direct enemy line-of-sight
    const closePenalty = minEnemyDist < 12 ? (12 - minEnemyDist) * 2.5 : 0;
    const losPenalty = visibleByEnemies * 45.0;
    const score = minEnemyDist + teamBonus - closePenalty - losPenalty;

    if (score > bestScore) {
      bestScore = score;
      best = sp;
    }
  }

  return best;
}

/**
 * Pure objective mode state manager for Domination, Hardpoint, TDM, FFA, and Search & Destroy.
 */
export interface MatchModeState {
  modeId: GameModeId;
  alphaScore: number;
  bravoScore: number;
  alphaRounds: number;
  bravoRounds: number;
  roundNumber: number;
  timeRemainingSec: number;
  scoreLimit: number;
  zones: ZoneStatus[];
  hardpointIndex: number;
  hardpointRotationTimer: number;
  domTickAccumulator: number;
  bomb: BombState;
  matchOver: boolean;
  winner: TeamId | 'draw' | string | null;
}

export function createInitialModeState(modeId: GameModeId, mapZones: MapZoneDef[]): MatchModeState {
  const def = GAME_MODE_MAP[modeId];

  let zones: ZoneStatus[] = [];
  if (modeId === 'domination') {
    zones = mapZones
      .filter((z) => z.id === 'A' || z.id === 'B' || z.id === 'C')
      .map((z) => ({
        id: z.id,
        label: z.label,
        owner: 'neutral',
        capturingTeam: null,
        progress: 0,
        contested: false,
        x: z.x,
        z: z.z,
        active: true,
      }));
  } else if (modeId === 'hardpoint') {
    const hps = mapZones.filter((z) => z.id.startsWith('HP'));
    zones = hps.map((z, idx) => ({
      id: z.id,
      label: z.label,
      owner: 'neutral',
      capturingTeam: null,
      progress: 0,
      contested: false,
      x: z.x,
      z: z.z,
      active: idx === 0,
    }));
  } else if (modeId === 'snd') {
    zones = mapZones
      .filter((z) => z.id === 'A' || z.id === 'B')
      .map((z) => ({
        id: z.id,
        label: `Site ${z.id}`,
        owner: 'neutral',
        capturingTeam: null,
        progress: 0,
        contested: false,
        x: z.x,
        z: z.z,
        active: true,
      }));
  }

  return {
    modeId,
    alphaScore: 0,
    bravoScore: 0,
    alphaRounds: 0,
    bravoRounds: 0,
    roundNumber: 1,
    timeRemainingSec: def.roundBased ? def.roundTimeSec ?? 90 : def.timeLimitSec,
    scoreLimit: def.scoreLimit,
    zones,
    hardpointIndex: 0,
    hardpointRotationTimer: 45,
    domTickAccumulator: 0,
    bomb: {
      status: 'unplanted',
      site: null,
      timer: 40,
      actionProgress: 0,
      carrierId: null,
      plantPos: null,
    },
    matchOver: false,
    winner: null,
  };
}

export interface ActorOccupancy {
  id: string;
  team: TeamId;
  x: number;
  z: number;
  alive: boolean;
  score: number;
  name: string;
  captureSpeedMult?: number;
}

export interface ModeTickResult {
  announcement?: string;
  roundEnded?: { winner: TeamId; reason: string };
  zoneCaptured?: { zoneId: string; team: TeamId };
  bombEvent?: 'planted' | 'defused' | 'exploded';
}

export function stepMatchModeState(
  state: MatchModeState,
  dt: number,
  actors: ActorOccupancy[],
  mapZones: MapZoneDef[],
): ModeTickResult {
  if (state.matchOver) return {};
  const result: ModeTickResult = {};
  const def = GAME_MODE_MAP[state.modeId];

  // Countdown match / round clock (in S&D when bomb is planted, bomb timer replaces round timer)
  if (state.modeId !== 'snd' || state.bomb.status !== 'planted') {
    state.timeRemainingSec = Math.max(0, state.timeRemainingSec - dt);
  }

  // DOMINATION
  if (state.modeId === 'domination') {
    for (const z of state.zones) {
      const zDef = mapZones.find((mz) => mz.id === z.id);
      const radius = zDef?.radius ?? 3.5;
      let alphaCount = 0;
      let bravoCount = 0;
      let alphaSpeed = 1;
      let bravoSpeed = 1;

      for (const a of actors) {
        if (!a.alive) continue;
        if (Math.hypot(a.x - z.x, a.z - z.z) <= radius) {
          if (a.team === 'alpha') {
            alphaCount++;
            alphaSpeed = Math.max(alphaSpeed, a.captureSpeedMult ?? 1);
          } else {
            bravoCount++;
            bravoSpeed = Math.max(bravoSpeed, a.captureSpeedMult ?? 1);
          }
        }
      }

      z.contested = alphaCount > 0 && bravoCount > 0;
      if (!z.contested) {
        const capTeam: TeamId | null = alphaCount > 0 ? 'alpha' : bravoCount > 0 ? 'bravo' : null;
        if (capTeam && capTeam !== z.owner) {
          const speed = (capTeam === 'alpha' ? alphaCount * alphaSpeed : bravoCount * bravoSpeed) * 0.24;
          if (z.capturingTeam !== capTeam) {
            z.capturingTeam = capTeam;
            z.progress = 0;
          }
          z.progress = Math.min(1, z.progress + dt * speed);
          if (z.progress >= 1) {
            z.owner = capTeam;
            z.capturingTeam = null;
            z.progress = 0;
            result.zoneCaptured = { zoneId: z.id, team: capTeam };
            result.announcement = `${capTeam.toUpperCase()} SECURED ${z.id}`;
          }
        } else {
          z.capturingTeam = null;
          z.progress = Math.max(0, z.progress - dt * 0.15);
        }
      }
    }

    state.domTickAccumulator += dt;
    if (state.domTickAccumulator >= 1.5) {
      state.domTickAccumulator -= 1.5;
      for (const z of state.zones) {
        if (z.owner === 'alpha') state.alphaScore += 1;
        if (z.owner === 'bravo') state.bravoScore += 1;
      }
    }
  }

  // HARDPOINT
  if (state.modeId === 'hardpoint' && state.zones.length > 0) {
    state.hardpointRotationTimer -= dt;
    if (state.hardpointRotationTimer <= 0) {
      state.hardpointRotationTimer = 45;
      state.hardpointIndex = (state.hardpointIndex + 1) % state.zones.length;
      state.zones.forEach((z, idx) => {
        z.active = idx === state.hardpointIndex;
        z.owner = 'neutral';
        z.contested = false;
      });
      result.announcement = `HARDPOINT RELOCATED: ${state.zones[state.hardpointIndex].label.toUpperCase()}`;
    }

    const activeZone = state.zones[state.hardpointIndex];
    if (activeZone) {
      const zDef = mapZones.find((mz) => mz.id === activeZone.id);
      const radius = zDef?.radius ?? 3.6;
      let alphaCount = 0;
      let bravoCount = 0;
      for (const a of actors) {
        if (!a.alive) continue;
        if (Math.hypot(a.x - activeZone.x, a.z - activeZone.z) <= radius) {
          if (a.team === 'alpha') alphaCount++;
          else bravoCount++;
        }
      }
      activeZone.contested = alphaCount > 0 && bravoCount > 0;
      if (!activeZone.contested) {
        activeZone.owner = alphaCount > 0 ? 'alpha' : bravoCount > 0 ? 'bravo' : 'neutral';
      }
      state.domTickAccumulator += dt;
      if (state.domTickAccumulator >= 1.0) {
        state.domTickAccumulator -= 1.0;
        if (!activeZone.contested && activeZone.owner === 'alpha') state.alphaScore += 2;
        if (!activeZone.contested && activeZone.owner === 'bravo') state.bravoScore += 2;
      }
    }
  }

  // SEARCH & DESTROY
  if (state.modeId === 'snd') {
    if (state.bomb.status === 'planted' || state.bomb.status === 'defusing') {
      state.bomb.timer = Math.max(0, state.bomb.timer - dt);
      if (state.bomb.timer <= 0) {
        state.bomb.status = 'exploded';
        state.alphaRounds += 1;
        state.alphaScore = state.alphaRounds;
        result.bombEvent = 'exploded';
        result.roundEnded = { winner: 'alpha', reason: 'TARGET DESTROYED' };
      }
    } else if (state.timeRemainingSec <= 0) {
      state.bravoRounds += 1;
      state.bravoScore = state.bravoRounds;
      result.roundEnded = { winner: 'bravo', reason: 'TIME EXPIRED' };
    }

    // Check elimination victory for S&D
    if (!result.roundEnded) {
      const alphaAlive = actors.filter((a) => a.team === 'alpha' && a.alive).length;
      const bravoAlive = actors.filter((a) => a.team === 'bravo' && a.alive).length;
      if (bravoAlive === 0 && actors.some((a) => a.team === 'bravo')) {
        state.alphaRounds += 1;
        state.alphaScore = state.alphaRounds;
        result.roundEnded = { winner: 'alpha', reason: 'DEFENDERS ELIMINATED' };
      } else if (
        alphaAlive === 0 &&
        actors.some((a) => a.team === 'alpha') &&
        state.bomb.status !== 'planted' &&
        state.bomb.status !== 'defusing'
      ) {
        state.bravoRounds += 1;
        state.bravoScore = state.bravoRounds;
        result.roundEnded = { winner: 'bravo', reason: 'ATTACKERS ELIMINATED' };
      }
    }

    const roundsToWin = def.roundsToWin ?? 4;
    if (state.alphaRounds >= roundsToWin) {
      state.matchOver = true;
      state.winner = 'alpha';
    } else if (state.bravoRounds >= roundsToWin) {
      state.matchOver = true;
      state.winner = 'bravo';
    }
    return result;
  }

  // WIN CONDITIONS (TDM, DOM, HP, FFA)
  if (state.modeId === 'ffa') {
    let leader: ActorOccupancy | null = null;
    for (const a of actors) {
      if (!leader || a.score > leader.score) leader = a;
    }
    if (leader && leader.score >= state.scoreLimit) {
      state.matchOver = true;
      state.winner = leader.name;
    } else if (state.timeRemainingSec <= 0) {
      state.matchOver = true;
      state.winner = leader ? leader.name : 'draw';
    }
  } else {
    if (state.alphaScore >= state.scoreLimit) {
      state.matchOver = true;
      state.winner = 'alpha';
    } else if (state.bravoScore >= state.scoreLimit) {
      state.matchOver = true;
      state.winner = 'bravo';
    } else if (state.timeRemainingSec <= 0) {
      state.matchOver = true;
      state.winner =
        state.alphaScore > state.bravoScore
          ? 'alpha'
          : state.bravoScore > state.alphaScore
          ? 'bravo'
          : 'draw';
    }
  }

  return result;
}

export function resetSndRound(state: MatchModeState): void {
  const def = GAME_MODE_MAP.snd;
  state.roundNumber += 1;
  state.timeRemainingSec = def.roundTimeSec ?? 90;
  state.bomb = {
    status: 'unplanted',
    site: null,
    timer: 40,
    actionProgress: 0,
    carrierId: null,
    plantPos: null,
  };
}

export const MAX_TOTAL_BOTS = 11;
export const MIN_ENEMY_BOTS = 1;
export const MAX_FRIENDLY_BOTS = MAX_TOTAL_BOTS - MIN_ENEMY_BOTS;

export interface BotTeamAllocation {
  friendlyBots: number;
  enemyBots: number;
  totalBots: number;
}

/**
 * Clamps Friendly (0..10) and Enemy (1..11) bot counts so that:
 * - At least 1 enemy bot is always active
 * - Total bots across both teams never exceed 11
 * - Adjusting one slider automatically clamps the other when the sum would exceed 11
 */
export function clampBotTeamAllocation(
  friendly: number,
  enemy: number,
  priority: 'friendly' | 'enemy' = 'enemy',
): BotTeamAllocation {
  let f = Number.isFinite(friendly) ? Math.floor(friendly) : 0;
  let e = Number.isFinite(enemy) ? Math.floor(enemy) : MIN_ENEMY_BOTS;

  if (priority === 'friendly') {
    f = Math.max(0, Math.min(MAX_FRIENDLY_BOTS, f));
    e = Math.max(MIN_ENEMY_BOTS, Math.min(MAX_TOTAL_BOTS - f, e));
  } else {
    e = Math.max(MIN_ENEMY_BOTS, Math.min(MAX_TOTAL_BOTS, e));
    f = Math.max(0, Math.min(MAX_TOTAL_BOTS - e, f));
  }

  return {
    friendlyBots: f,
    enemyBots: e,
    totalBots: f + e,
  };
}

/**
 * Determines which team a newly joining human peer is assigned to.
 * When lockPartySameTeam is ON (default), friends always join the Host's team.
 */
export function resolveJoiningPeerTeam(
  players: Pick<LobbyPlayer, 'team' | 'isHost' | 'isBot'>[],
  lockPartySameTeam: boolean,
): TeamId {
  if (lockPartySameTeam) {
    const host = players.find((p) => p.isHost);
    return host?.team ?? 'alpha';
  }
  const alphaCount = players.filter((p) => p.team === 'alpha').length;
  const bravoCount = players.filter((p) => p.team === 'bravo').length;
  return alphaCount <= bravoCount ? 'alpha' : 'bravo';
}

/**
 * Moves the Host (and all human party members when lockPartySameTeam is ON) to targetTeam.
 */
export function applyHostTeamSwitch<T extends Pick<LobbyPlayer, 'id' | 'team' | 'isBot'>>(
  players: T[],
  hostId: string,
  targetTeam: TeamId,
  lockPartySameTeam: boolean,
): T[] {
  return players.map((p) => {
    if (lockPartySameTeam && !p.isBot) {
      return { ...p, team: targetTeam };
    }
    if (p.id === hostId) {
      return { ...p, team: targetTeam };
    }
    return p;
  });
}
