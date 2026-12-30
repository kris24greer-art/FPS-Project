import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ATTACHMENTS,
  DEFAULT_LOADOUTS,
  WEAPON_BY_ID,
  WEAPON_REGISTRY,
  computeEffectiveWeaponStats,
} from '../data/weapons';
import { MAP_BY_ID, MAP_REGISTRY, getMapLayout } from '../data/maps';
import { CAMPAIGN_MISSIONS, computeCampaignStars } from '../data/campaign';
import { CareerProfile, WeaponDef } from '../types/game';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  KILLSTREAK_THRESHOLDS,
  MAX_FRIENDLY_BOTS,
  MAX_TOTAL_BOTS,
  MIN_ENEMY_BOTS,
  applyHostTeamSwitch,
  clampBotTeamAllocation,
  computeCustomShotDamage,
  computeMatchMvp,
  computeShotDamage,
  createInitialModeState,
  evaluateKillstreakUnlocks,
  hasLineOfSight,
  isExplosiveLauncherWeapon,
  isPlasmaWeapon,
  rayHitActor,
  rayIntersectsBoxWithNormal,
  resolveCylinderCollisions,
  resolveJoiningPeerTeam,
  selectBestSpawn,
  stepMatchModeState,
} from './rules';
import {
  DEFAULT_KEYBINDS,
  formatKeyCode,
  rebindKeyAction,
  sanitizeKeybinds,
} from '../utils/storage';
import {
  MAX_LEVEL,
  MAX_PRESTIGE,
  PRESTIGE_TIERS,
  XP_REWARDS,
  applyXpGain,
  canEnterPrestige,
  computeCareerDerivedStats,
  enforceProgressionLoadout,
  enterPrestige,
  getPrestigeTier,
  getRankTitle,
  isAttachmentUnlocked,
  isWeaponUnlocked,
  xpRequiredForLevel,
} from './progression';
import {
  GamepadManager,
  applyResponseCurve,
  computeAimAssistDelta,
  detectGamepadKind,
  getActionGlyph,
  getControllerLayoutBindings,
} from './gamepad';
import { lerpAngle } from './botAI';
import {
  SOLDIER_FORWARD_YAW_OFFSET,
  WEAPON_GLB_YAW_OVERRIDES,
  computeBotLocomotionState,
  computeWeaponMeshBounds,
  createAdjustableReticle,
  createBuiltInOpticGlassMaterial,
  createFittedWeaponModelInstance,
  getRealAssetsMaxAnisotropy,
  isBuiltInOpticLensMesh,
  isBuiltInOpticReticleMesh,
  isStandaloneOpticGlassMesh,
  resolveOpticGlbId,
  setRealAssetsMaxAnisotropy,
} from './realAssets';
import { WEAPON_MODEL_OVERRIDES, computeAutoWeaponOverride } from './viewmodel';
import {
  OPTIC_RETICLE_CATALOG,
  RETICLE_TUNING_STORAGE_KEY,
  SIGHT_ALIGNMENT_STORAGE_KEY,
  StorageLike,
  buildTuningFromOverride,
  computeNudgedValue,
  formatAllWeaponOverridesJson,
  formatSingleWeaponOverrideJson,
  loadAllSavedAlignments,
  loadAllSavedReticles,
  loadEffectiveReticleTuning,
  loadSavedAlignment,
  makeWeaponOpticReticleKey,
  normalizeHexColor,
  resetReticleTuning,
  resetSavedAlignment,
  resolveActiveReticleKey,
  saveReticleTuning,
  saveWeaponAlignment,
  tuningToWeaponModelOverride,
} from '../utils/sightAlignmentStorage';

test('Weapon Registry contains 12 GLB weapons and 6 procedural builds across eight classes', () => {
  assert.equal(WEAPON_REGISTRY.length, 18);
  const ids = new Set(WEAPON_REGISTRY.map((w) => w.id));
  const names = new Set(WEAPON_REGISTRY.map((w) => w.name));
  assert.equal(ids.size, WEAPON_REGISTRY.length, 'Every weapon must have a unique ID');
  assert.equal(names.size, WEAPON_REGISTRY.length, 'Every weapon must have a unique Name');
  assert.ok(ids.has('honey_badger'), 'honey_badger must be registered');
  assert.ok(ids.has('fn_502_tactical_.22_lr'), 'fn_502_tactical_.22_lr must be registered');

  const classes = new Set(WEAPON_REGISTRY.map((w) => w.weaponClass));
  for (const cls of ['AR', 'SMG', 'LMG', 'Handgun', 'Launcher', 'Sniper', 'Shotgun', 'Marksman']) {
    assert.ok(classes.has(cls as WeaponDef['weaponClass']), `Missing class ${cls}`);
  }
});

test('Map Registry contains 14 curated presets (>= 5 featured) and every layout loads cleanly with open spawns', () => {
  assert.ok(MAP_REGISTRY.length >= 10, 'At least 10 curated maps required');
  const handcrafted = MAP_REGISTRY.filter((m) => m.handcrafted);
  assert.ok(handcrafted.length >= 4, 'At least 4 handcrafted launch maps required');
  const featured = MAP_REGISTRY.filter((m) => m.featured);
  assert.ok(featured.length >= 5, 'At least 5 featured maps required');

  for (const preset of MAP_REGISTRY) {
    const layout = getMapLayout(preset.id);
    assert.ok(layout.colliders.length >= 6, `Map ${preset.id} has colliders`);
    assert.ok(layout.spawns.length >= 6, `Map ${preset.id} has spawns`);
    assert.ok(layout.zones.length >= 4, `Map ${preset.id} has objective zones`);
  }
});

test('Attachment modifiers properly alter magazine size, ADS speed, and suppressor flag', () => {
  const vx4 = WEAPON_REGISTRY[0];
  const baseStats = computeEffectiveWeaponStats(vx4, {
    ...DEFAULT_ATTACHMENTS,
    muzzle: 'standard',
    mag: 'standard',
  });
  const modStats = computeEffectiveWeaponStats(vx4, {
    ...DEFAULT_ATTACHMENTS,
    muzzle: 'suppressor',
    mag: 'extended',
  });
  assert.equal(baseStats.suppressed, false);
  assert.equal(modStats.suppressed, true);
  assert.ok(modStats.magSize > baseStats.magSize, 'Extended mag increases capacity');
});

test('Ballistics range falloff and headshot multipliers compute accurately', () => {
  const vx4 = WEAPON_REGISTRY[0];
  const closeBody = computeShotDamage(vx4, 10, false);
  const closeHead = computeShotDamage(vx4, 10, true);
  const farBody = computeShotDamage(vx4, 100, false);
  assert.ok(closeHead > closeBody);
  assert.ok(farBody < closeBody);
});

test('Cylinder AABB collision prevents walking through walls and clamps inside map bounds', () => {
  const layout = getMapLayout('ironbox');
  // Try walking straight into NW red container at x=-6.2, z=-6.2, w=3, d=7.4
  const res = resolveCylinderCollisions(
    { x: -6.2, y: 0, z: -6.2 },
    0.45,
    1.72,
    layout.colliders,
    layout.preset.bounds,
  );
  assert.ok(Math.abs(res.x - -6.2) > 0.5 || Math.abs(res.z - -6.2) > 0.5, 'Player pushed out of container');
});

test('Ray-actor intersection distinguishes headshot from torso hit and line-of-sight blocks behind walls', () => {
  const actorPos = { x: 0, y: 0, z: -10 };
  const headHit = rayHitActor({ x: 0, y: 1.58, z: 0 }, { x: 0, y: 0, z: -1 }, actorPos, 50);
  assert.ok(headHit && headHit.headshot === true);

  const bodyHit = rayHitActor({ x: 0, y: 1.0, z: 0 }, { x: 0, y: 0, z: -1 }, actorPos, 50);
  assert.ok(bodyHit && bodyHit.headshot === false);

  const wall = [{ x: 0, y: 0, z: -5, w: 4, h: 4, d: 1, material: 'concrete' as const }];
  assert.equal(hasLineOfSight({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: -10 }, wall), false);
});

test('Spawn selector picks spawn furthest from active enemies', () => {
  const layout = getMapLayout('ironbox');
  const chosen = selectBestSpawn(layout.spawns, 'alpha', true, [{ x: -17, y: 0, z: -17 }]);
  assert.ok(Math.hypot(chosen.x - -17, chosen.z - -17) > 6);
});

test('Domination zone capture awards ownership and passive points', () => {
  const layout = getMapLayout('ironbox');
  const state = createInitialModeState('domination', layout.zones);
  const zoneA = state.zones.find((z) => z.id === 'A')!;
  const actors = [{ id: 'p1', team: 'alpha' as const, x: zoneA.x, z: zoneA.z, alive: true, score: 0, name: 'Op1' }];

  // Step 5 seconds to complete capture
  for (let i = 0; i < 50; i++) {
    stepMatchModeState(state, 0.1, actors, layout.zones);
  }
  assert.equal(zoneA.owner, 'alpha');

  // Step another 3 seconds to accumulate Domination ticks
  for (let i = 0; i < 30; i++) {
    stepMatchModeState(state, 0.1, actors, layout.zones);
  }
  assert.ok(state.alphaScore >= 2, 'Alpha earns passive Domination score');
});

test('Search & Destroy bomb timer explosion wins round for Alpha', () => {
  const layout = getMapLayout('ironbox');
  const state = createInitialModeState('snd', layout.zones);
  state.bomb.status = 'planted';
  state.bomb.site = 'A';
  state.bomb.timer = 0.5;

  const actors = [
    { id: 'a1', team: 'alpha' as const, x: -10, z: -10, alive: true, score: 0, name: 'A1' },
    { id: 'b1', team: 'bravo' as const, x: 10, z: 10, alive: true, score: 0, name: 'B1' },
  ];
  const res = stepMatchModeState(state, 0.6, actors, layout.zones);
  assert.equal(res.bombEvent, 'exploded');
  assert.equal(res.roundEnded?.winner, 'alpha');
  assert.equal(state.alphaRounds, 1);
});

test('rayIntersectsBoxWithNormal returns accurate face normals for bullet decals', () => {
  const box = { x: 0, y: 0, z: 0, w: 4, h: 4, d: 4, material: 'concrete' as const };

  const hitFront = rayIntersectsBoxWithNormal({ x: 0, y: 2, z: -6 }, { x: 0, y: 0, z: 1 }, box, 20);
  assert.ok(hitFront);
  assert.ok(Math.abs(hitFront.dist - 4) < 0.01);
  assert.deepEqual(hitFront.normal, { x: 0, y: 0, z: -1 });

  const hitRight = rayIntersectsBoxWithNormal({ x: 8, y: 2, z: 0 }, { x: -1, y: 0, z: 0 }, box, 20);
  assert.ok(hitRight);
  assert.ok(Math.abs(hitRight.dist - 6) < 0.01);
  assert.deepEqual(hitRight.normal, { x: 1, y: 0, z: 0 });

  const hitTop = rayIntersectsBoxWithNormal({ x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }, box, 20);
  assert.ok(hitTop);
  assert.ok(Math.abs(hitTop.dist - 6) < 0.01);
  assert.deepEqual(hitTop.normal, { x: 0, y: 1, z: 0 });
});

// ---------------------------------------------------------------------------
// Progression & Prestige Tests
// ---------------------------------------------------------------------------
function makeTestProfile(overrides: Partial<CareerProfile> = {}): CareerProfile {
  return {
    level: 1,
    xp: 0,
    totalXp: 0,
    prestige: 0,
    showPrestigeBadge: true,
    stats: {
      kills: 120,
      deaths: 60,
      assists: 25,
      headshots: 36,
      wins: 9,
      losses: 3,
      matchesPlayed: 12,
      shotsFired: 1000,
      shotsHit: 275,
      timePlayedSec: 3905,
      weaponKills: { ar_vx4: 72, smg_mp5_k: 48 },
      plants: 4,
      defuses: 2,
      captures: 18,
      multiKills: 5,
    },
    ...overrides,
  };
}

test('Progression XP curve scales monotonically from Level 1 (600 XP) to Level 55 cap (9000 XP)', () => {
  assert.equal(MAX_LEVEL, 55);
  assert.equal(MAX_PRESTIGE, 10);
  assert.equal(PRESTIGE_TIERS.length, 10);
  assert.equal(XP_REWARDS.kill, 100);
  assert.equal(xpRequiredForLevel(1), 600);
  assert.equal(xpRequiredForLevel(54), 8500);
  assert.equal(xpRequiredForLevel(55), 9000);

  let prev = 0;
  for (let lvl = 1; lvl <= MAX_LEVEL; lvl++) {
    const req = xpRequiredForLevel(lvl);
    assert.ok(req > prev, `XP requirement must strictly increase at level ${lvl}`);
    prev = req;
  }

  assert.equal(getRankTitle(1), 'Private I');
  assert.equal(getRankTitle(55), '5-Star Commander');
  assert.equal(getPrestigeTier(0), null);
  assert.equal(getPrestigeTier(1)?.name, 'Iron Vanguard');
  assert.equal(getPrestigeTier(10)?.name, 'Prestige Master');
});

test('Progression leveling 1->55 and Prestige reset preserves CareerStats, totalXp, and badge preference', () => {
  const start = makeTestProfile({ level: 1, xp: 0, totalXp: 0, prestige: 0 });

  // Single small gain levels from 1 -> 2 with remainder XP
  const step1 = applyXpGain(start, 750);
  assert.equal(start.level, 1, 'applyXpGain must not mutate input profile');
  assert.equal(step1.profile.level, 2);
  assert.equal(step1.profile.xp, 150);
  assert.deepEqual(step1.levelsGained, [2]);
  assert.equal(step1.canPrestige, false);

  // Sum total XP required to hit Level 55 + 9000 cap bar
  let xpToMax = 0;
  for (let lvl = 1; lvl <= MAX_LEVEL; lvl++) {
    xpToMax += xpRequiredForLevel(lvl);
  }

  const maxed = applyXpGain(start, xpToMax + 2500);
  assert.equal(maxed.profile.level, MAX_LEVEL);
  assert.equal(maxed.profile.xp, xpRequiredForLevel(MAX_LEVEL));
  assert.equal(maxed.profile.totalXp, xpToMax + 2500);
  assert.equal(maxed.levelsGained.length, 54);
  assert.equal(maxed.canPrestige, true);
  assert.equal(canEnterPrestige(maxed.profile), true);

  const prestiged = enterPrestige(maxed.profile);
  assert.equal(prestiged.level, 1);
  assert.equal(prestiged.xp, 0);
  assert.equal(prestiged.prestige, 1);
  assert.equal(prestiged.totalXp, maxed.profile.totalXp, 'Total lifetime XP preserved');
  assert.equal(prestiged.showPrestigeBadge, true, 'Badge preference preserved');
  assert.deepEqual(prestiged.stats, start.stats, 'All career stats preserved after Prestige');
  assert.equal(canEnterPrestige(prestiged), false);

  // Prestige 10 Master cannot prestige further even at Level 55 max XP
  const master = makeTestProfile({
    level: MAX_LEVEL,
    xp: xpRequiredForLevel(MAX_LEVEL),
    prestige: MAX_PRESTIGE,
  });
  assert.equal(canEnterPrestige(master), false);
  const unchanged = enterPrestige(master);
  assert.equal(unchanged.prestige, MAX_PRESTIGE);
  assert.equal(unchanged.level, MAX_LEVEL);
});

test('Weapon and attachment unlocks enforce career level gates and Unlock All Private override', () => {
  const highLvlWeapon = { ...WEAPON_REGISTRY[0], unlockLevel: 32 };
  const starterWeapon = { ...WEAPON_REGISTRY[0], unlockLevel: 1 };
  const lvl10Profile = makeTestProfile({ level: 10, prestige: 2 });
  const lvl32Profile = makeTestProfile({ level: 32, prestige: 0 });

  assert.equal(isWeaponUnlocked(starterWeapon, lvl10Profile, false), true);
  assert.equal(isWeaponUnlocked(highLvlWeapon, lvl10Profile, false), false);
  assert.equal(isWeaponUnlocked(highLvlWeapon, lvl32Profile, false), true);
  assert.equal(isWeaponUnlocked(highLvlWeapon, lvl10Profile, true), true, 'Unlock All overrides level gate');

  assert.equal(isAttachmentUnlocked(undefined, lvl10Profile, false), true);
  assert.equal(isAttachmentUnlocked(15, lvl10Profile, false), false);
  assert.equal(isAttachmentUnlocked(15, lvl32Profile, false), true);
  assert.equal(isAttachmentUnlocked(45, lvl10Profile, true), true);
});

test('computeCareerDerivedStats computes accurate K/D, Win %, Accuracy, Headshot %, Favorite Weapon & Time', () => {
  const profile = makeTestProfile();
  const derived = computeCareerDerivedStats(profile.stats);
  assert.equal(derived.kd, '2.00');
  assert.equal(derived.winRate, '75.0%');
  assert.equal(derived.accuracyPct, '27.5%');
  assert.equal(derived.headshotPct, '30.0%');
  assert.equal(derived.favoriteWeaponId, 'ar_vx4');
  assert.equal(derived.formattedTime, '1h 5m');

  const empty = computeCareerDerivedStats({
    kills: 0,
    deaths: 0,
    assists: 0,
    headshots: 0,
    wins: 0,
    losses: 0,
    matchesPlayed: 0,
    shotsFired: 0,
    shotsHit: 0,
    timePlayedSec: 42,
    weaponKills: {},
    plants: 0,
    defuses: 0,
    captures: 0,
    multiKills: 0,
  });
  assert.equal(empty.kd, '0.00');
  assert.equal(empty.winRate, '0.0%');
  assert.equal(empty.accuracyPct, '0.0%');
  assert.equal(empty.headshotPct, '0.0%');
  assert.equal(empty.favoriteWeaponId, null);
  assert.equal(empty.formattedTime, '42s');
});

// ---------------------------------------------------------------------------
// Gamepad Curve, Layout Glyph & Aim Assist Tests
// ---------------------------------------------------------------------------
test('Gamepad applyResponseCurve zeroes deadzone, preserves sign, and is strictly monotonic in [-1, 1]', () => {
  const curves = ['linear', 'standard', 'dynamic'] as const;
  const dz = 0.15;

  for (const curve of curves) {
    assert.equal(applyResponseCurve(0, dz, curve), 0);
    assert.equal(applyResponseCurve(0.149, dz, curve), 0);
    assert.equal(applyResponseCurve(-0.15, dz, curve), 0);
    assert.equal(applyResponseCurve(1, dz, curve), 1);
    assert.equal(applyResponseCurve(-1, dz, curve), -1);

    let prev = 0;
    for (let step = 1; step <= 20; step++) {
      const raw = dz + ((1 - dz) * step) / 20;
      const pos = applyResponseCurve(raw, dz, curve);
      const neg = applyResponseCurve(-raw, dz, curve);
      assert.ok(pos > prev, `${curve} curve must strictly increase at raw=${raw}`);
      assert.ok(pos <= 1 && pos >= 0, `${curve} output must stay in [0, 1]`);
      assert.ok(Math.abs(neg + pos) < 1e-9, `${curve} curve must be odd-symmetric`);
      prev = pos;
    }
  }

  // Verify qualitative shape differences near inner range (t = 0.2 -> raw = 0.32 with dz 0.15)
  const rawInner = 0.15 + 0.85 * 0.2;
  const lin = applyResponseCurve(rawInner, dz, 'linear');
  const std = applyResponseCurve(rawInner, dz, 'standard');
  const dyn = applyResponseCurve(rawInner, dz, 'dynamic');
  assert.ok(std < lin, 'Standard curve is finer/gentler near center than linear');
  assert.ok(dyn > lin, 'Dynamic S-curve snaps faster initially than linear');
});

test('Gamepad layout glyphs and device detection switch cleanly across KBM, Xbox, PlayStation, and all 3 layouts', () => {
  assert.equal(detectGamepadKind('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)'), 'xbox');
  assert.equal(detectGamepadKind('Sony DualSense Wireless Controller (054c)'), 'playstation');
  assert.equal(detectGamepadKind('Wireless Controller'), 'playstation');
  assert.equal(detectGamepadKind('Generic USB Gamepad'), 'generic');

  // KBM
  assert.equal(getActionGlyph('reload', 'kbm', 'default'), 'R');
  assert.equal(getActionGlyph('lethal', 'kbm', 'tactical'), 'Q');
  assert.equal(getActionGlyph('tactical', 'kbm', 'bumper_jumper'), 'E');
  assert.equal(getActionGlyph('melee', 'kbm', 'default'), 'V');

  // Xbox Default vs Tactical vs Bumper Jumper
  assert.equal(getActionGlyph('crouch', 'xbox', 'default'), 'B');
  assert.equal(getActionGlyph('melee', 'xbox', 'default'), 'RS');
  assert.equal(getActionGlyph('crouch', 'xbox', 'tactical'), 'RS');
  assert.equal(getActionGlyph('melee', 'xbox', 'tactical'), 'B');
  assert.equal(getActionGlyph('jump', 'xbox', 'bumper_jumper'), 'LB');
  assert.equal(getActionGlyph('tactical', 'xbox', 'bumper_jumper'), 'A');

  // PlayStation Default vs Tactical vs Bumper Jumper
  assert.equal(getActionGlyph('reload', 'playstation', 'default'), '□');
  assert.equal(getActionGlyph('crouch', 'playstation', 'default'), '○');
  assert.equal(getActionGlyph('crouch', 'playstation', 'tactical'), 'R3');
  assert.equal(getActionGlyph('melee', 'playstation', 'tactical'), '○');
  assert.equal(getActionGlyph('jump', 'playstation', 'bumper_jumper'), 'L1');
  assert.equal(getActionGlyph('tactical', 'playstation', 'bumper_jumper'), '✕');

  const summary = getControllerLayoutBindings('tactical', 'playstation');
  assert.equal(summary.length, 12);
});

test('GamepadManager polls safely in headless environment and computeAimAssistDelta pulls toward in-cone targets', () => {
  const mgr = new GamepadManager();
  const polled = mgr.poll();
  assert.equal(polled.connected, false);
  assert.equal(polled.deviceKind, 'kbm');
  assert.doesNotThrow(() => mgr.rumble(true, 0.8, 0.5, 100));

  // Target slightly to the right (+X) along -Z (yaw=0 looks straight down -Z, right is negative yaw in YXZ)
  const assist = computeAimAssistDelta({
    eyePos: { x: 0, y: 1.56, z: 0 },
    playerYaw: 0,
    playerPitch: 0,
    targets: [{ x: 1.0, y: 1.56, z: -15 }],
    isAds: true,
    isMovingOrAiming: true,
    strength: 0.8,
    dt: 0.016,
  });
  assert.equal(assist.locked, true);
  assert.ok(assist.yawDelta < 0, 'Aim assist pulls yaw negative (rightward) toward +X target');
  assert.ok(assist.slowdownFactor < 1 && assist.slowdownFactor >= 0.45, 'Reticle slows near target');

  // Disabled strength produces zero pull and 1.0 slowdown
  const disabled = computeAimAssistDelta({
    eyePos: { x: 0, y: 1.56, z: 0 },
    playerYaw: 0,
    playerPitch: 0,
    targets: [{ x: 1.0, y: 1.56, z: -15 }],
    isAds: true,
    isMovingOrAiming: true,
    strength: 0,
    dt: 0.016,
  });
  assert.equal(disabled.locked, false);
  assert.equal(disabled.yawDelta, 0);
  assert.equal(disabled.slowdownFactor, 1);
});

test('TacticalAudioEngine respects muteAll and runs safely without AudioContext or asset fetches', async () => {
  const { TacticalAudioEngine } = await import('./audio');
  const { DEFAULT_SETTINGS } = await import('../utils/storage');
  const audio = new TacticalAudioEngine();
  assert.equal(audio.isMuted(), false);

  audio.updateSettings({ ...DEFAULT_SETTINGS, muteAll: true, audioMixPreset: 'midnight' });
  assert.equal(audio.isMuted(), true);

  audio.updateSettings({ ...DEFAULT_SETTINGS, muteAll: false, audioMixPreset: 'boost_high' });
  assert.equal(audio.isMuted(), false);

  audio.setMuted(true);
  assert.equal(audio.isMuted(), true);
  audio.setMuted(false);

  assert.doesNotThrow(() => {
    audio.unlock();
    audio.setMenuMusicActive(true);
    audio.playAnnouncerCallout('tdm');
    audio.playAnnouncerCallout('prestige');
    audio.playMeleeSwing(true);
    audio.playLevelUpStinger();
    audio.playPrestigeFanfare();
    audio.playTestSound();
    audio.playReload('release');
    audio.playReload('out');
    audio.playReload('in');
    audio.playReload('bolt');
    audio.playShellBounce('concrete', 1.2);
    audio.playShellBounce('metal', 2.0);
    audio.playJetFlyover();
    audio.playKillstreakActivated('uav');
    audio.playKillstreakActivated('counter_uav');
    audio.playKillstreakActivated('airstrike');
    audio.playMedalStinger('headshot');
    audio.playMedalStinger('bloodthirsty');
    audio.setMenuMusicActive(false);
  });
});

test('Custom Headshots-Only rule zeroes body damage while preserving headshot damage', () => {
  const vx4 = WEAPON_REGISTRY[0];
  const normalBody = computeCustomShotDamage(vx4, 12, false, 1.0, false);
  const hsOnlyBody = computeCustomShotDamage(vx4, 12, false, 1.0, true);
  const hsOnlyHead = computeCustomShotDamage(vx4, 12, true, 1.0, true);
  assert.ok(normalBody > 0);
  assert.equal(hsOnlyBody, 0);
  assert.ok(hsOnlyHead > normalBody);
});

test('Killstreak unlock thresholds trigger cleanly at 3 (UAV), 5 (Counter-UAV), and 7 (Airstrike)', () => {
  assert.equal(KILLSTREAK_THRESHOLDS.uav, 3);
  assert.equal(KILLSTREAK_THRESHOLDS.counter_uav, 5);
  assert.equal(KILLSTREAK_THRESHOLDS.airstrike, 7);

  assert.deepEqual(evaluateKillstreakUnlocks(2, 3), ['uav']);
  assert.deepEqual(evaluateKillstreakUnlocks(4, 5), ['counter_uav']);
  assert.deepEqual(evaluateKillstreakUnlocks(6, 7), ['airstrike']);
  assert.deepEqual(evaluateKillstreakUnlocks(2, 7), ['uav', 'counter_uav', 'airstrike']);
  assert.deepEqual(evaluateKillstreakUnlocks(7, 8), []);
});

test('computeMatchMvp selects Top Killer, Highest Accuracy, and Longest Killstreak accurately', () => {
  const mvp = computeMatchMvp([
    {
      id: 'p1',
      name: 'VanguardOne',
      team: 'alpha',
      isHost: true,
      isBot: false,
      ping: 0,
      ready: true,
      weaponId: 'ar_vx4',
      kills: 24,
      deaths: 8,
      assists: 4,
      score: 2650,
      alive: true,
      headshots: 9,
      bestStreak: 6,
      shotsFired: 120,
      shotsHit: 48, // 40%
    },
    {
      id: 'b1',
      name: 'SniperBot',
      team: 'bravo',
      isHost: false,
      isBot: true,
      ping: 24,
      ready: true,
      weaponId: 'sp_plasma_rifle',
      kills: 15,
      deaths: 6,
      assists: 2,
      score: 1700,
      alive: true,
      headshots: 10,
      bestStreak: 9,
      shotsFired: 20,
      shotsHit: 14, // 70%
    },
  ]);

  assert.equal(mvp.topKiller?.playerId, 'p1');
  assert.equal(mvp.highestAccuracy?.playerId, 'b1');
  assert.equal(mvp.longestStreak?.playerId, 'b1');
  assert.match(mvp.highestAccuracy?.valueLabel ?? '', /70%/);
  assert.match(mvp.longestStreak?.valueLabel ?? '', /9/);
});

test('Story Campaign defines 12 valid Operation Iron Veil missions with valid maps, weapons, and boss encounters', () => {
  assert.equal(CAMPAIGN_MISSIONS.length, 12);
  const ids = new Set(CAMPAIGN_MISSIONS.map((m) => m.id));
  assert.equal(ids.size, 12, 'Every campaign mission must have a unique ID');

  for (let i = 0; i < CAMPAIGN_MISSIONS.length; i++) {
    const m = CAMPAIGN_MISSIONS[i];
    assert.equal(m.number, i + 1);
    assert.equal(m.code, `M${String(i + 1).padStart(2, '0')}`);
    assert.ok(MAP_BY_ID[m.mapId], `Mission ${m.code} references valid map ${m.mapId}`);
    assert.ok(
      WEAPON_BY_ID[m.assignedPrimaryId],
      `Mission ${m.code} references valid primary ${m.assignedPrimaryId}`,
    );
    assert.ok(
      WEAPON_BY_ID[m.assignedSecondaryId],
      `Mission ${m.code} references valid secondary ${m.assignedSecondaryId}`,
    );
    assert.ok(m.xpReward >= 500 && m.xpReward <= 1500, `Mission ${m.code} XP reward within 500..1500`);
    assert.ok(m.parTimeSec > 0 && m.timeLimitSec > 0);
  }

  const m07 = CAMPAIGN_MISSIONS[6];
  assert.equal(m07.boss?.kind, 'hvt');
  assert.equal(m07.boss?.maxHealth, 300);

  const m10 = CAMPAIGN_MISSIONS[9];
  assert.equal(m10.boss?.kind, 'juggernaut');
  assert.equal(m10.boss?.maxHealth, 450);
  assert.equal(m10.objectiveType, 'finale');
});

test('computeCampaignStars awards 3 stars for fast accurate zero-death clears, 2 for solid runs, and 1 for completion', () => {
  const m01 = CAMPAIGN_MISSIONS[0];
  assert.equal(computeCampaignStars(m01, m01.parTimeSec - 10, 35, 0), 3);
  assert.equal(computeCampaignStars(m01, m01.parTimeSec * 1.2, 24, 0), 2);
  assert.equal(computeCampaignStars(m01, m01.parTimeSec * 2, 15, 0), 1);
  assert.equal(computeCampaignStars(m01, m01.parTimeSec - 20, 50, 1), 1);
});

test('enforceProgressionLoadout falls back to starter weapons in Quick Play while preserving Private Unlock-All loadouts', () => {
  const isSec = (cls: WeaponDef['weaponClass']) => cls === 'Handgun' || cls === 'Launcher';
  const highLockPrimary = WEAPON_REGISTRY.find(
    (w) => !isSec(w.weaponClass) && (w.unlockLevel ?? 1) >= 10,
  )!;
  const highLockSecondary = WEAPON_REGISTRY.find(
    (w) => isSec(w.weaponClass) && (w.unlockLevel ?? 1) >= 10,
  )!;
  assert.ok(highLockPrimary && highLockSecondary);

  const lockedLoadout = {
    ...DEFAULT_LOADOUTS[0],
    primaryId: highLockPrimary.id,
    secondaryId: highLockSecondary.id,
  };

  const lvl1 = makeTestProfile({ level: 1, prestige: 0 });
  const enforced = enforceProgressionLoadout(lockedLoadout, lvl1, false);
  assert.notEqual(enforced.primaryId, highLockPrimary.id, 'Locked primary falls back for Level 1 Quick Play');
  assert.notEqual(
    enforced.secondaryId,
    highLockSecondary.id,
    'Locked secondary falls back for Level 1 Quick Play',
  );
  assert.equal(
    isWeaponUnlocked(WEAPON_BY_ID[enforced.primaryId], lvl1, false),
    true,
    'Fallback primary must be unlocked at Level 1',
  );

  const privateAllowed = enforceProgressionLoadout(lockedLoadout, lvl1, true);
  assert.equal(privateAllowed.primaryId, highLockPrimary.id);
  assert.equal(privateAllowed.secondaryId, highLockSecondary.id);

  const lvl55 = makeTestProfile({ level: 55, prestige: 0 });
  const highLevelAllowed = enforceProgressionLoadout(lockedLoadout, lvl55, false);
  assert.equal(highLevelAllowed.primaryId, highLockPrimary.id);
  assert.equal(highLevelAllowed.secondaryId, highLockSecondary.id);
});

test('Keybinds formatting, duplicate-key swap, Escape guard, and sanitization work cleanly', () => {
  assert.equal(DEFAULT_KEYBINDS.moveForward, 'KeyW');
  assert.equal(DEFAULT_KEYBINDS.killstreak, 'Digit4');
  assert.equal(DEFAULT_KEYBINDS.scoreboard, 'Tab');
  assert.equal(formatKeyCode('KeyW'), 'W');
  assert.equal(formatKeyCode('Space'), 'SPACE');
  assert.equal(formatKeyCode('ShiftLeft'), 'L-SHIFT');
  assert.equal(formatKeyCode('Digit4'), '4');

  // Normal non-conflicting rebind
  const simple = rebindKeyAction(DEFAULT_KEYBINDS, 'reload', 'KeyX');
  assert.equal(simple.keybinds.reload, 'KeyX');
  assert.equal(simple.swappedWith, null);

  // Duplicate key automatically swaps with the conflicting action
  const swapped = rebindKeyAction(DEFAULT_KEYBINDS, 'reload', 'KeyF');
  assert.equal(swapped.keybinds.reload, 'KeyF');
  assert.equal(swapped.keybinds.interact, 'KeyR');
  assert.equal(swapped.swappedWith, 'interact');

  // Escape is ignored so it never overrides pause / cancel
  const escAttempt = rebindKeyAction(DEFAULT_KEYBINDS, 'jump', 'Escape');
  assert.equal(escAttempt.keybinds.jump, 'Space');
  assert.equal(escAttempt.swappedWith, null);

  // Sanitization fills missing or invalid keys from defaults
  const sanitized = sanitizeKeybinds({ reload: 'KeyT', jump: '' as unknown as string });
  assert.equal(sanitized.reload, 'KeyT');
  assert.equal(sanitized.jump, 'Space');
  assert.equal(sanitized.moveForward, 'KeyW');
});

test('clampBotTeamAllocation enforces min 1 enemy bot, 0..10 friendly bots, and 11 total bot cap', () => {
  assert.equal(MAX_TOTAL_BOTS, 11);
  assert.equal(MIN_ENEMY_BOTS, 1);
  assert.equal(MAX_FRIENDLY_BOTS, 10);

  // Enforces minimum 1 enemy bot even if 0 or negative passed
  const minEnemy = clampBotTeamAllocation(3, 0, 'enemy');
  assert.equal(minEnemy.enemyBots, 1);
  assert.equal(minEnemy.friendlyBots, 3);

  // Increasing friendly to 10 clamps enemy down to 1 (total 11)
  const maxFriendly = clampBotTeamAllocation(12, 5, 'friendly');
  assert.equal(maxFriendly.friendlyBots, 10);
  assert.equal(maxFriendly.enemyBots, 1);
  assert.equal(maxFriendly.totalBots, 11);

  // Increasing enemy to 11 clamps friendly down to 0 (total 11)
  const maxEnemy = clampBotTeamAllocation(6, 15, 'enemy');
  assert.equal(maxEnemy.enemyBots, 11);
  assert.equal(maxEnemy.friendlyBots, 0);
  assert.equal(maxEnemy.totalBots, 11);

  // Mid-range values within cap pass through unchanged
  const balanced = clampBotTeamAllocation(4, 6, 'friendly');
  assert.deepEqual(balanced, { friendlyBots: 4, enemyBots: 6, totalBots: 10 });
});

test('Party same-team lock assigns joining friends to Host team and moves squad together on Host switch', () => {
  const hostAlpha = {
    id: 'host',
    name: 'HostOp',
    team: 'alpha' as const,
    isHost: true,
    isBot: false,
    ping: 0,
    ready: true,
    weaponId: 'ar_vx4',
    kills: 0,
    deaths: 0,
    assists: 0,
    score: 0,
    alive: true,
  };
  const friend = { ...hostAlpha, id: 'p2', name: 'FriendOne', isHost: false, team: 'alpha' as const };
  const botBravo = { ...hostAlpha, id: 'bot1', name: 'BotBravo', isHost: false, isBot: true, team: 'bravo' as const };

  // Joining friend always lands on Host's team when lockPartySameTeam is true
  assert.equal(resolveJoiningPeerTeam([hostAlpha, friend], true), 'alpha');
  assert.equal(resolveJoiningPeerTeam([{ ...hostAlpha, team: 'bravo' }], true), 'bravo');

  // When unlocked, joining peer balances to the smaller human team
  assert.equal(resolveJoiningPeerTeam([hostAlpha, friend], false), 'bravo');

  // Switching Host team moves ALL human party members together, leaving bots untouched
  const switchedLocked = applyHostTeamSwitch([hostAlpha, friend, botBravo], 'host', 'bravo', true);
  assert.equal(switchedLocked.find((p) => p.id === 'host')?.team, 'bravo');
  assert.equal(switchedLocked.find((p) => p.id === 'p2')?.team, 'bravo');
  assert.equal(switchedLocked.find((p) => p.id === 'bot1')?.team, 'bravo');

  // When unlocked, switching Host team only moves the Host
  const switchedUnlocked = applyHostTeamSwitch([hostAlpha, friend], 'host', 'bravo', false);
  assert.equal(switchedUnlocked.find((p) => p.id === 'host')?.team, 'bravo');
  assert.equal(switchedUnlocked.find((p) => p.id === 'p2')?.team, 'alpha');
});

test('Ironbox (Shipment) maintains exact 34m x 34m square layout with double-stacked NW/SE center containers and unobstructed spawns', () => {
  const layout = getMapLayout('ironbox');
  assert.equal(layout.preset.bounds.maxX - layout.preset.bounds.minX, 34);
  assert.equal(layout.preset.bounds.maxZ - layout.preset.bounds.minZ, 34);

  const upperContainers = layout.colliders.filter((c) => c.y >= 3.0 && c.material.startsWith('container_'));
  assert.equal(upperContainers.length, 2, 'NW and SE inner containers must be double-stacked');

  for (const sp of layout.spawns) {
    const resolved = resolveCylinderCollisions(
      { x: sp.x, y: sp.y, z: sp.z },
      0.38,
      1.74,
      layout.colliders,
      layout.preset.bounds,
    );
    const shift = Math.hypot(resolved.x - sp.x, resolved.z - sp.z);
    assert.ok(shift < 0.05, `Ironbox spawn (${sp.x}, ${sp.z}) overlaps collider by ${shift.toFixed(3)}m`);
  }
});

test('WEAPON_MODEL_OVERRIDES covers all 12 GLB weapons with normalized proportions, hand-grip offsets, cheek-weld ADS, and balanced PBR materialGrade', () => {
  for (const w of WEAPON_REGISTRY) {
    const ov = WEAPON_MODEL_OVERRIDES[w.id];
    assert.ok(ov, `Missing WEAPON_MODEL_OVERRIDES entry for ${w.id}`);
    assert.ok(Number.isFinite(ov.targetLength) && ov.targetLength >= 0.18 && ov.targetLength <= 0.95, `${w.id} targetLength out of bounds`);
    if (w.weaponClass === 'Handgun') {
      assert.ok(ov.targetLength <= 0.30, `Handgun ${w.id} should be pistol-scaled (<= 0.30m)`);
      assert.equal(ov.gripStyle, 'pistol');
    }
    assert.ok(ov.adsOffset[2] <= -0.14 && ov.adsOffset[2] >= -0.60, `${w.id} adsOffsetZ (${ov.adsOffset[2]}) out of cheek-weld ADS range`);
    assert.equal(typeof ov.hasForegrip, 'boolean', `${w.id} must explicitly declare hasForegrip`);
    if (ov.materialGrade?.envMapIntensity !== undefined) {
      assert.ok(
        ov.materialGrade.envMapIntensity >= 0.85 && ov.materialGrade.envMapIntensity <= 1.15,
        `${w.id} envMapIntensity (${ov.materialGrade.envMapIntensity}) must stay within [0.85, 1.15]`,
      );
    }
    for (const vec of [
      ov.hipOffset,
      ov.hipRotation,
      ov.adsOffset,
      ov.adsRotation,
      ov.rightHandOffset,
      ov.gripOffset,
      ov.leftHandOffset,
    ]) {
      assert.equal(vec.length, 3);
      for (const n of vec) {
        assert.ok(Number.isFinite(n), `${w.id} override contains non-finite value`);
      }
    }
  }
});

test('Plasma Gun (sp_plasma_rifle) routes through hitscan plasma bolt damage instead of wall-only explosive rockets', () => {
  const plasma = WEAPON_BY_ID['sp_plasma_rifle'];
  assert.ok(plasma, 'sp_plasma_rifle must exist in WEAPON_BY_ID');
  assert.equal(isPlasmaWeapon(plasma), true);
  assert.equal(isExplosiveLauncherWeapon(plasma), false, 'Plasma Gun must NOT use explosive wall-only rocket routing');

  const bodyDmg = computeCustomShotDamage(plasma, 12, false, 1.0, false);
  const headDmg = computeCustomShotDamage(plasma, 12, true, 1.0, false);
  assert.equal(bodyDmg, 38, 'Plasma Gun must deal full 38 body damage at 12m');
  assert.equal(headDmg, 57, 'Plasma Gun must deal full 57 headshot damage at 12m');

  // Verify true explosive launchers with blastRadius > 0 still route as explosive
  const mockRocket: WeaponDef = { ...plasma, id: 'rl_rpg7', blastRadius: 4.5 };
  assert.equal(isExplosiveLauncherWeapon(mockRocket), true);
});

test('computeAutoWeaponOverride calibrates drop-in weapon GLBs with forward cheek-weld ADS and two-hand grip sockets', () => {
  const rifleBox = new THREE.Box3(new THREE.Vector3(-0.04, -0.11, -0.34), new THREE.Vector3(0.04, 0.09, 0.34));
  const rifleOv = computeAutoWeaponOverride('AR', rifleBox, {
    rightHandIK: new THREE.Vector3(0, -0.08, 0.14),
    leftHandIK: new THREE.Vector3(0, -0.02, -0.14),
    sightRail: new THREE.Vector3(0, 0.08, 0.02),
  }, true);
  assert.equal(rifleOv.hasForegrip, true);
  assert.equal(rifleOv.allowCheekWeldAds, true);
  assert.ok(rifleOv.adsOffset[2] <= -0.16 && rifleOv.adsOffset[2] >= -0.36);
  assert.equal(rifleOv.rightHandOffset.length, 3);
  assert.equal(rifleOv.leftHandOffset.length, 3);

  const pistolBox = new THREE.Box3(new THREE.Vector3(-0.02, -0.09, -0.12), new THREE.Vector3(0.02, 0.05, 0.12));
  const pistolOv = computeAutoWeaponOverride('Handgun', pistolBox, {}, false);
  assert.equal(pistolOv.gripStyle, 'pistol');
  assert.equal(pistolOv.hasForegrip, false);
  assert.ok(pistolOv.targetLength <= 0.30);
});

test('Asset manifest registers all 12 weapon GLBs, 2 optic GLBs, PR #3 mapEnvs, and on-disk GLBs stay below 25 MiB', () => {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  const weaponsDir = path.resolve(process.cwd(), 'public/assets/models/weapons');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    weapons: string[];
    weaponModels: string[];
    optics: string[];
    mapEnvs: string[];
  };
  const diskGlbs = fs
    .readdirSync(weaponsDir)
    .filter((f) => f.endsWith('.glb'))
    .map((f) => f.replace(/\.glb$/, ''))
    .sort();

  assert.equal(manifest.weaponModels.length, 12);
  assert.ok(manifest.weaponModels.includes('honey_badger'));
  assert.ok(manifest.weaponModels.includes('fn_502_tactical_.22_lr'));
  for (const id of diskGlbs) {
    assert.ok(manifest.weaponModels.includes(id), `Disk weapon GLB ${id} must be registered in manifest.weaponModels`);
  }

  assert.deepEqual(manifest.optics, ['red_dot_sight', 'crimson_trace_cts-1550_red_dot_sight']);
  assert.ok(manifest.mapEnvs.includes('canyon_killhouse_env'));
  assert.ok(manifest.mapEnvs.includes('test_map'));
  assert.ok(manifest.mapEnvs.includes('resoforge_tdm'));

  for (const weapon of WEAPON_REGISTRY) {
    assert.ok(WEAPON_MODEL_OVERRIDES[weapon.id], `WEAPON_MODEL_OVERRIDES missing entry for ${weapon.id}`);
  }

  const MAX_CF_BYTES = 25 * 1024 * 1024;
  for (const id of diskGlbs) {
    const stat = fs.statSync(path.join(weaponsDir, `${id}.glb`));
    assert.ok(stat.size < MAX_CF_BYTES, `${id}.glb (${stat.size} bytes) exceeds Cloudflare 25 MiB static asset limit`);
  }
});

test('Standalone GLB optic routing, clear glass lens detection, matte gunmetal PBR, and PCFShadowMap hold', () => {
  assert.equal(resolveOpticGlbId('red_dot_sight', 'AR'), 'red_dot_sight');
  assert.equal(resolveOpticGlbId('crimson_trace_cts-1550_red_dot_sight', 'Handgun'), 'crimson_trace_cts-1550_red_dot_sight');
  assert.equal(resolveOpticGlbId('red_dot', 'Handgun'), 'crimson_trace_cts-1550_red_dot_sight');
  assert.equal(resolveOpticGlbId('red_dot', 'AR'), 'red_dot_sight');
  assert.equal(resolveOpticGlbId('iron', 'AR'), null);

  assert.equal(isStandaloneOpticGlassMesh('Sight_Glass_Lens', 'GlassMat'), true);
  assert.equal(isStandaloneOpticGlassMesh('Housing_Body', 'MatteAluminum'), false);

  // Confirm procedural fallback guns no longer apply noisy brushedNormal override
  const viewmodelSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/viewmodel.ts'), 'utf8');
  assert.equal(viewmodelSrc.includes('sharedTex.brushedNormal'), false, 'viewmodel.ts must not apply brushedNormal override');

  // Confirm Three.js r188 deprecated PCFSoftShadowMap is removed from engine.ts
  const engineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/engine.ts'), 'utf8');
  assert.equal(engineSrc.includes('PCFSoftShadowMap'), false, 'engine.ts must use THREE.PCFShadowMap');
});

test('Built-in optic classifiers clear opaque/tinted lens meshes while preserving P90 red dot and magazine glass', () => {
  // AR-15 Tactical (ar_vx4) opaque magnifier + EOTech lenses must be cleared
  assert.equal(isBuiltInOpticLensMesh('Glass_scope_low_texture set 2_0'), true);
  assert.equal(isBuiltInOpticLensMesh('Glass_scope.001_low_texture set 2_0'), true);
  assert.equal(isBuiltInOpticLensMesh('EOTech_Sight_Glass_low_texture set 2_0'), true);
  assert.equal(isBuiltInOpticLensMesh('EOTech_Sight_Glass.001_low_texture set 2_0'), true);

  // FN P90 Tactical (smg_p90_pdw): clear smoky Glass3_glass_0, preserve Red_dot_Accs1_0, ignore translucent magazine
  assert.equal(isBuiltInOpticLensMesh('Glass3_glass_0'), true);
  assert.equal(isBuiltInOpticLensMesh('glass_body_glass_0'), false);
  assert.equal(isBuiltInOpticReticleMesh('Red_dot_Accs1_0'), true);
  assert.equal(isBuiltInOpticLensMesh('Red_dot_Accs1_0'), false);

  // Texture anisotropy is strictly capped at 8x
  setRealAssetsMaxAnisotropy(16);
  assert.equal(getRealAssetsMaxAnisotropy(), 8);
  setRealAssetsMaxAnisotropy(4);
  assert.equal(getRealAssetsMaxAnisotropy(), 4);
  setRealAssetsMaxAnisotropy(8);
});

test('Bot forward-axis offset, shortest-arc yaw lerp, and velocity-synced stride locomotion prevent back-facing and skating', () => {
  // Authored soldier GLBs face +Z and must rotate by PI to align with -Z actor forward
  assert.equal(SOLDIER_FORWARD_YAW_OFFSET, Math.PI);

  // Shortest-arc angular lerp across the +/-PI wrap boundary
  const acrossPi = lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
  assert.ok(Math.abs(Math.abs(acrossPi) - Math.PI) < 0.02, `Expected wrap across PI, got ${acrossPi}`);
  const acrossNegPi = lerpAngle(-Math.PI + 0.1, Math.PI - 0.1, 0.5);
  assert.ok(Math.abs(Math.abs(acrossNegPi) - Math.PI) < 0.02, `Expected wrap across -PI, got ${acrossNegPi}`);

  // Velocity-synced locomotion blends smoothly to idle at low speed and scales stride with ground velocity
  const idle = computeBotLocomotionState(0.05, 'walk');
  assert.equal(idle.state, 'idle');
  assert.equal(idle.timeScale, 1.0);

  const slowWalk = computeBotLocomotionState(1.6, 'idle');
  const fastWalk = computeBotLocomotionState(3.2, 'walk');
  assert.equal(slowWalk.state, 'walk');
  assert.equal(fastWalk.state, 'walk');
  assert.ok(fastWalk.timeScale > slowWalk.timeScale, 'Faster ground speed must drive higher walk timeScale');

  const sprint = computeBotLocomotionState(5.6, 'walk');
  assert.equal(sprint.state, 'run');
  assert.ok(sprint.timeScale > 1.0 && sprint.timeScale <= 1.75);
});

test('Sight Alignment storage persists per-weapon Hipfire/ADS/Hands/Zoom tuning, nudges cleanly, and exports valid WEAPON_MODEL_OVERRIDES JSON', () => {
  const backing = new Map<string, string>();
  const mockStorage: StorageLike = {
    getItem: (k) => (backing.has(k) ? backing.get(k)! : null),
    setItem: (k, v) => {
      backing.set(k, v);
    },
    removeItem: (k) => {
      backing.delete(k);
    },
  };

  const base = WEAPON_MODEL_OVERRIDES.ar_vx4;
  const initial = buildTuningFromOverride(base, 54);
  assert.equal(initial.scale, 1.0);
  assert.equal(initial.adsZoomFov, 58);

  // Tune Hipfire, ADS, scale, ADS zoom FOV, Right & Left hands, and hide hands in editor
  const tuned = {
    ...initial,
    scale: 1.15,
    hipOffset: [0.18, -0.14, -0.38] as [number, number, number],
    hipRotationDeg: [1.2, 2.5, -1.5] as [number, number, number],
    adsOffset: [0.004, -0.003, -0.24] as [number, number, number],
    adsRotationDeg: [-0.8, 0.4, 1.1] as [number, number, number],
    adsZoomFov: 44.5,
    rightHandOffset: [0.005, 0.015, -0.01] as [number, number, number],
    rightHandRotationDeg: [4.0, -3.0, 2.5] as [number, number, number],
    leftHandOffset: [-0.006, -0.02, 0.025] as [number, number, number],
    leftHandRotationDeg: [8.5, 5.0, -12.0] as [number, number, number],
    hasForegrip: false,
    showHands: false,
  };

  saveWeaponAlignment('ar_vx4', tuned, mockStorage);
  assert.ok(backing.has(SIGHT_ALIGNMENT_STORAGE_KEY));

  // Reloading from storage restores every calibrated value while always restoring showHands = true for live play
  const reloaded = loadSavedAlignment('ar_vx4', initial, mockStorage);
  assert.ok(reloaded);
  assert.equal(reloaded!.scale, 1.15);
  assert.equal(reloaded!.adsZoomFov, 44.5);
  assert.deepEqual(reloaded!.adsOffset, [0.004, -0.003, -0.24]);
  assert.deepEqual(reloaded!.hipOffset, [0.18, -0.14, -0.38]);
  assert.deepEqual(reloaded!.rightHandRotationDeg, [4.0, -3.0, 2.5]);
  assert.deepEqual(reloaded!.leftHandRotationDeg, [8.5, 5.0, -12.0]);
  assert.equal(reloaded!.hasForegrip, false);
  assert.equal(reloaded!.showHands, true);

  // Single-gun & All-guns JSON exports parse cleanly as valid WEAPON_MODEL_OVERRIDES entries
  const converted = tuningToWeaponModelOverride(base, reloaded!);
  assert.equal(converted.adsZoomFov, 44.5);
  assert.ok(Math.abs(converted.targetLength - base.targetLength * 1.15) < 0.001);
  assert.deepEqual(converted.gripOffset, converted.rightHandOffset);
  assert.ok(converted.handRotation?.right && converted.handRotation?.left);

  const singleParsed = JSON.parse(formatSingleWeaponOverrideJson('ar_vx4', base, reloaded!)) as Record<string, unknown>;
  assert.ok(singleParsed.ar_vx4);

  const allParsed = JSON.parse(
    formatAllWeaponOverridesJson(
      WEAPON_REGISTRY.map((w) => w.id),
      (id) => WEAPON_MODEL_OVERRIDES[id],
      (id) => WEAPON_REGISTRY.find((w) => w.id === id)?.adsZoomFov ?? 55,
      loadAllSavedAlignments(mockStorage),
    ),
  ) as Record<string, { adsZoomFov?: number }>;
  assert.equal(Object.keys(allParsed).length, WEAPON_REGISTRY.length);
  assert.equal(allParsed.ar_vx4.adsZoomFov, 44.5);

  // Keyboard nudge stepping (1x normal, 10x Shift, clamped to bounds)
  assert.equal(computeNudgedValue(0.0, 1, 0.001, -0.2, 0.2, false, 3), 0.001);
  assert.equal(computeNudgedValue(0.0, 1, 0.001, -0.2, 0.2, true, 3), 0.01);
  assert.equal(computeNudgedValue(0.198, 1, 0.001, -0.2, 0.2, true, 3), 0.2);

  // Resetting removes the saved entry and cleans storage when empty
  resetSavedAlignment('ar_vx4', mockStorage);
  assert.equal(loadSavedAlignment('ar_vx4', initial, mockStorage), null);
  assert.equal(backing.has(SIGHT_ALIGNMENT_STORAGE_KEY), false);
});

test('Per-optic reticle storage persists placement/size/color/glow/style, resolves per-weapon overrides, exports combined JSON, and drives 3D reticle controller', () => {
  const backing = new Map<string, string>();
  const mockStorage: StorageLike = {
    getItem: (k) => (backing.has(k) ? backing.get(k)! : null),
    setItem: (k, v) => {
      backing.set(k, v);
    },
    removeItem: (k) => {
      backing.delete(k);
    },
  };

  // Catalog covers built-in weapon optics + standalone GLB optics + rail optics
  const catalogIds = new Set(OPTIC_RETICLE_CATALOG.map((o) => o.id));
  assert.ok(catalogIds.has('builtin_ar_vx4'));
  assert.ok(catalogIds.has('builtin_smg_p90_pdw'));
  assert.ok(catalogIds.has('builtin_sp_plasma_rifle'));
  assert.ok(catalogIds.has('red_dot_sight'));
  assert.ok(catalogIds.has('crimson_trace_cts-1550_red_dot_sight'));

  assert.equal(resolveActiveReticleKey('ar_vx4', 'iron'), 'builtin_ar_vx4');
  assert.equal(resolveActiveReticleKey('sp_plasma_rifle', 'iron'), 'builtin_sp_plasma_rifle');
  assert.equal(resolveActiveReticleKey('ar_an94', 'red_dot_sight'), 'red_dot_sight');
  assert.equal(resolveActiveReticleKey('ar_an94', 'iron'), null);
  assert.equal(normalizeHexColor('00E5FF'), '#00e5ff');
  assert.equal(normalizeHexColor('#0f8'), '#00ff88');

  // Save global red_dot_sight tuning + per-weapon override for ar_an94
  saveReticleTuning(
    'red_dot_sight',
    {
      offset: [0.0015, -0.002, 0.004],
      scale: 1.45,
      color: '#22ff66',
      glowIntensity: 2.1,
      style: 'crosshair_dot',
    },
    mockStorage,
  );
  assert.ok(backing.has(RETICLE_TUNING_STORAGE_KEY));

  const globalLoaded = loadEffectiveReticleTuning('red_dot_sight', 'ar_scarab_h', mockStorage);
  assert.equal(globalLoaded.source, 'optic_global');
  assert.deepEqual(globalLoaded.tuning.offset, [0.0015, -0.002, 0.004]);
  assert.equal(globalLoaded.tuning.scale, 1.45);
  assert.equal(globalLoaded.tuning.color, '#22ff66');
  assert.equal(globalLoaded.tuning.glowIntensity, 2.1);
  assert.equal(globalLoaded.tuning.style, 'crosshair_dot');

  const scopedKey = makeWeaponOpticReticleKey('ar_an94', 'red_dot_sight');
  saveReticleTuning(
    scopedKey,
    {
      offset: [-0.001, 0.0025, 0],
      scale: 0.85,
      color: '#00e5ff',
      glowIntensity: 2.6,
      style: 'chevron',
    },
    mockStorage,
  );
  const overrideLoaded = loadEffectiveReticleTuning('red_dot_sight', 'ar_an94', mockStorage);
  assert.equal(overrideLoaded.source, 'weapon_override');
  assert.equal(overrideLoaded.tuning.color, '#00e5ff');
  assert.equal(overrideLoaded.tuning.style, 'chevron');

  // Combined Export All JSON contains both WEAPON_MODEL_OVERRIDES and OPTIC_RETICLE_OVERRIDES
  const combinedParsed = JSON.parse(
    formatAllWeaponOverridesJson(
      WEAPON_REGISTRY.map((w) => w.id),
      (id) => WEAPON_MODEL_OVERRIDES[id],
      (id) => WEAPON_REGISTRY.find((w) => w.id === id)?.adsZoomFov ?? 55,
      {},
      loadAllSavedReticles(mockStorage),
    ),
  ) as {
    WEAPON_MODEL_OVERRIDES: Record<string, unknown>;
    OPTIC_RETICLE_OVERRIDES: Record<string, { color: string; style: string }>;
  };
  assert.equal(Object.keys(combinedParsed.WEAPON_MODEL_OVERRIDES).length, WEAPON_REGISTRY.length);
  assert.equal(combinedParsed.OPTIC_RETICLE_OVERRIDES.red_dot_sight.color, '#22ff66');
  assert.equal(combinedParsed.OPTIC_RETICLE_OVERRIDES[scopedKey].style, 'chevron');

  // Single-gun JSON includes active reticle override when provided
  const singleWithReticle = JSON.parse(
    formatSingleWeaponOverrideJson(
      'ar_an94',
      WEAPON_MODEL_OVERRIDES.ar_an94,
      buildTuningFromOverride(WEAPON_MODEL_OVERRIDES.ar_an94, 55),
      { key: scopedKey, tuning: overrideLoaded.tuning },
    ),
  ) as {
    ar_an94: unknown;
    OPTIC_RETICLE_OVERRIDES: Record<string, { scale: number; glowIntensity: number }>;
  };
  assert.ok(singleWithReticle.ar_an94);
  assert.equal(singleWithReticle.OPTIC_RETICLE_OVERRIDES[scopedKey].scale, 0.85);
  assert.equal(singleWithReticle.OPTIC_RETICLE_OVERRIDES[scopedKey].glowIntensity, 2.6);

  // Live 3D ReticleController mutates offset, scale, and pattern cleanly across all 4 styles
  const basePos = new THREE.Vector3(0.01, 0.05, -0.02);
  const ctrl = createAdjustableReticle(basePos, globalLoaded.tuning);
  assert.ok(Math.abs(ctrl.group.position.x - 0.0115) < 1e-6);
  assert.ok(Math.abs(ctrl.group.position.y - 0.048) < 1e-6);
  assert.ok(Math.abs(ctrl.group.position.z - -0.016) < 1e-6);
  assert.ok(Math.abs(ctrl.group.scale.x - 1.45) < 1e-6);
  assert.ok(ctrl.group.children.length >= 6, 'crosshair_dot should render dot + 4 bars + halos');

  ctrl.applyTuning(overrideLoaded.tuning);
  assert.ok(Math.abs(ctrl.group.position.x - 0.009) < 1e-6);
  assert.ok(Math.abs(ctrl.group.scale.x - 0.85) < 1e-6);
  assert.ok(ctrl.group.children.length >= 4, 'chevron should render V arms + apex');
  ctrl.dispose();

  // Resetting per-weapon override falls back to global optic; resetting global restores default
  resetReticleTuning(scopedKey, mockStorage);
  assert.equal(loadEffectiveReticleTuning('red_dot_sight', 'ar_an94', mockStorage).source, 'optic_global');
  resetReticleTuning('red_dot_sight', mockStorage);
  assert.equal(loadEffectiveReticleTuning('red_dot_sight', 'ar_an94', mockStorage).source, 'default');
  assert.equal(backing.has(RETICLE_TUNING_STORAGE_KEY), false);
});

test('Honey Badger (honey_badger) flips 180° to point downrange (-Z) and normalizes to rifle scale even with stray outlier meshes', () => {
  const hbOverride = WEAPON_MODEL_OVERRIDES.honey_badger;
  assert.ok(hbOverride);
  assert.equal(hbOverride.baseYawOffset, Math.PI, 'honey_badger must declare Math.PI (180°) yaw correction');
  assert.equal(WEAPON_GLB_YAW_OVERRIDES.honey_badger, Math.PI, 'realAssets default yaw map must enforce Math.PI for honey_badger');
  assert.ok(
    hbOverride.targetLength >= 0.68 && hbOverride.targetLength <= 0.76,
    `honey_badger targetLength (${hbOverride.targetLength}) should match standard carbine/rifle scale (~0.72m)`,
  );

  // Synthetic GLB oriented backwards (barrel pointing +Z, stock toward -Z) plus a distant stray outlier node
  const rawScene = new THREE.Group();
  const receiver = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.16, 0.50),
    new THREE.MeshStandardMaterial({ color: 0x222222 }),
  );
  receiver.name = 'HoneyBadger_Receiver';
  rawScene.add(receiver);

  const barrelTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.30, 8),
    new THREE.MeshStandardMaterial({ color: 0x333333 }),
  );
  barrelTip.name = 'Barrel_Muzzle_Tip';
  barrelTip.rotation.x = Math.PI / 2;
  barrelTip.position.set(0, 0.03, 0.35); // Authored backwards (+Z)
  rawScene.add(barrelTip);

  const outlier = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.01, 0.01),
    new THREE.MeshStandardMaterial({ color: 0x111111 }),
  );
  outlier.name = 'StrayHelperOutlier';
  outlier.position.set(12, 8, -15);
  rawScene.add(outlier);

  const bounds = computeWeaponMeshBounds(rawScene);
  assert.ok(bounds.size.z > 0.7 && bounds.size.z < 1.1, 'Outlier mesh must not inflate rifle bounding length');

  const fitted = createFittedWeaponModelInstance(
    {
      slug: 'honey_badger',
      scene: rawScene,
      size: bounds.size,
      center: bounds.center,
      minY: bounds.box.min.y,
    },
    hbOverride.targetLength,
    undefined,
    'factory',
    hbOverride.materialGrade,
    undefined,
    hbOverride.baseYawOffset,
  );

  fitted.group.updateMatrixWorld(true);
  const fittedBarrel = fitted.group.getObjectByName('Barrel_Muzzle_Tip');
  assert.ok(fittedBarrel, 'Barrel mesh must exist in fitted weapon');
  const barrelWorld = new THREE.Vector3();
  fittedBarrel!.getWorldPosition(barrelWorld);
  assert.ok(
    barrelWorld.z < -0.2,
    `Expected Honey Badger barrel tip to point downrange (-Z), got z=${barrelWorld.z.toFixed(3)}`,
  );

  // Verify rifle body normalized length matches targetLength (~0.72m)
  const rifleOnlyBox = new THREE.Box3();
  const fittedReceiver = fitted.group.getObjectByName('HoneyBadger_Receiver');
  assert.ok(fittedReceiver);
  rifleOnlyBox.expandByObject(fittedReceiver!);
  rifleOnlyBox.expandByObject(fittedBarrel!);
  const fittedSize = new THREE.Vector3();
  rifleOnlyBox.getSize(fittedSize);
  assert.ok(
    Math.abs(fittedSize.z - hbOverride.targetLength) < 0.03,
    `Expected normalized Honey Badger length ~${hbOverride.targetLength}m, got ${fittedSize.z.toFixed(3)}m`,
  );

  fitted.dispose();
});

test('FN 502 Tactical optic lens converts ONLY lens glass to crystal-clear transparent glass while keeping housing opaque and reticle centered', () => {
  // Name/material classification checks
  assert.equal(isBuiltInOpticLensMesh('Object_14', 'Glass'), true);
  assert.equal(isBuiltInOpticLensMesh('Sight_0', 'RMR_Lens'), true);
  assert.equal(isBuiltInOpticLensMesh('RedDot_Glass', 'Material_001'), true);
  assert.equal(isBuiltInOpticLensMesh('Red_Dot_Sight_Lens', 'Default'), true);
  assert.equal(isBuiltInOpticReticleMesh('RedDot_Glass'), false);
  assert.equal(isBuiltInOpticReticleMesh('Red_Dot_Housing'), false);
  assert.equal(isBuiltInOpticLensMesh('Optic_Housing', 'MatteBlack'), false);
  assert.equal(isBuiltInOpticLensMesh('Slide_Body', 'Steel'), false);

  // Glass material properties check
  const glassMat = createBuiltInOpticGlassMaterial(0.08);
  assert.equal(glassMat.transparent, true);
  assert.ok(glassMat.opacity >= 0.06 && glassMat.opacity <= 0.12);
  assert.equal(glassMat.depthWrite, false);
  assert.equal(glassMat.roughness, 0.05);
  assert.equal(glassMat.metalness, 0.0);
  glassMat.dispose();

  // Synthetic FN 502 pistol with opaque housing + unnamed opaque thin optic lens pane (tests geometric fallback too)
  const pistolScene = new THREE.Group();
  const slide = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.04, 0.22),
    new THREE.MeshStandardMaterial({ name: 'SlideMat', color: 0x202226 }),
  );
  slide.name = 'Pistol_Slide';
  slide.position.set(0, 0.03, 0);
  pistolScene.add(slide);

  const grip = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.09, 0.05),
    new THREE.MeshStandardMaterial({ name: 'GripMat', color: 0x1a1c20 }),
  );
  grip.name = 'Pistol_Grip';
  grip.position.set(0, -0.035, 0.06);
  pistolScene.add(grip);

  const opticHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.026, 0.042),
    new THREE.MeshStandardMaterial({ name: 'OpticHousingMat', color: 0x181a1d }),
  );
  opticHousing.name = 'Optic_Housing';
  opticHousing.position.set(0, 0.063, 0.03);
  pistolScene.add(opticHousing);

  const opticLens = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.018, 0.002),
    new THREE.MeshStandardMaterial({ name: 'UnnamedOpaqueMat', color: 0x262930, opacity: 1.0, transparent: false }),
  );
  opticLens.name = 'Object_19';
  opticLens.position.set(0, 0.064, 0.025);
  pistolScene.add(opticLens);

  const bounds = computeWeaponMeshBounds(pistolScene);
  const fitted = createFittedWeaponModelInstance(
    {
      slug: 'fn_502_tactical_.22_lr',
      scene: pistolScene,
      size: bounds.size,
      center: bounds.center,
      minY: bounds.box.min.y,
    },
    WEAPON_MODEL_OVERRIDES['fn_502_tactical_.22_lr'].targetLength,
    undefined,
    'factory',
  );

  const lensOut = fitted.group.getObjectByName('Object_19') as THREE.Mesh | undefined;
  const housingOut = fitted.group.getObjectByName('Optic_Housing') as THREE.Mesh | undefined;
  assert.ok(lensOut && housingOut);

  const lensMat = lensOut!.material as THREE.MeshStandardMaterial;
  assert.equal(lensMat.transparent, true, 'FN 502 lens must be converted to transparent');
  assert.ok(lensMat.opacity >= 0.06 && lensMat.opacity <= 0.12, `FN 502 lens opacity (${lensMat.opacity}) must be 0.06..0.12`);
  assert.equal(lensMat.depthWrite, false);
  assert.equal(lensOut!.castShadow, false);
  assert.equal(lensMat.roughness, 0.05);
  assert.equal(lensMat.metalness, 0.0);

  const housingMat = housingOut!.material as THREE.MeshStandardMaterial;
  assert.equal(housingMat.transparent, false, 'FN 502 optic housing must remain opaque');
  assert.ok(fitted.sockets.clearedOpticMeshes?.includes('Object_19'));
  assert.ok(fitted.sockets.opticCenter, 'FN 502 opticCenter socket must be computed from cleared lens');
  assert.ok(fitted.reticleController, 'FN 502 must mount glowing adjustable reticle centered in clear glass');

  fitted.dispose();
});

test('Calibrated Export All defaults are permanently locked in WEAPON_MODEL_OVERRIDES and v2 storage key ignores stale v1 overrides', () => {
  assert.equal(SIGHT_ALIGNMENT_STORAGE_KEY, 'vanguard_zero_sight_alignments_v2');
  assert.equal(RETICLE_TUNING_STORAGE_KEY, 'vanguard_zero_optic_reticles_v2');
  assert.equal(resolveActiveReticleKey('fn_502_tactical_.22_lr', 'iron'), 'builtin_fn_502');

  // Verify user's calibrated Export All defaults are active
  assert.deepEqual(WEAPON_MODEL_OVERRIDES.ar_an94.adsOffset, [0.004, -0.003, -0.215]);
  assert.equal(WEAPON_MODEL_OVERRIDES.ar_an94.adsZoomFov, 65.5);
  assert.deepEqual(WEAPON_MODEL_OVERRIDES.ar_scarab_h.adsOffset, [-0.002, -0.004, -0.225]);
  assert.equal(WEAPON_MODEL_OVERRIDES.smg_vector_k.targetLength, 0.8736);
  assert.deepEqual(WEAPON_MODEL_OVERRIDES.smg_vector_k.adsOffset, [0.002, -0.023, -0.225]);
  assert.deepEqual(WEAPON_MODEL_OVERRIDES.smg_ump45.adsOffset, [-0.005, -0.01, -0.161]);
  assert.equal(WEAPON_MODEL_OVERRIDES.smg_p90_pdw.targetLength, 0.7592);
  assert.deepEqual(WEAPON_MODEL_OVERRIDES.smg_p90_pdw.adsOffset, [0, 0, -0.245]);
  assert.deepEqual(WEAPON_MODEL_OVERRIDES.smg_mp40.adsOffset, [-0.003, -0.003, -0.185]);
  assert.equal(WEAPON_MODEL_OVERRIDES.hg_jw3_combat.targetLength, 0.1992);
  assert.deepEqual(WEAPON_MODEL_OVERRIDES.sp_plasma_rifle.adsOffset, [0, -0.006, -0.305]);
  assert.equal(WEAPON_MODEL_OVERRIDES['fn_502_tactical_.22_lr'].adsZoomFov, 66);

  // Returning browser with stale v1 localStorage values automatically loads fresh v2 defaults
  const backing = new Map<string, string>();
  backing.set(
    'vanguard_zero_sight_alignments_v1',
    JSON.stringify({ ar_an94: { adsOffset: [0.099, 0.099, -0.5] } }),
  );
  backing.set(
    'vanguard_zero_optic_reticles_v1',
    JSON.stringify({ builtin_ar_vx4: { color: '#0000ff', scale: 2.9 } }),
  );
  const mockStorage: StorageLike = {
    getItem: (k) => (backing.has(k) ? backing.get(k)! : null),
    setItem: (k, v) => {
      backing.set(k, v);
    },
    removeItem: (k) => {
      backing.delete(k);
    },
  };

  assert.deepEqual(loadAllSavedAlignments(mockStorage), {});
  assert.deepEqual(loadAllSavedReticles(mockStorage), {});
  assert.equal(
    loadSavedAlignment('ar_an94', buildTuningFromOverride(WEAPON_MODEL_OVERRIDES.ar_an94, 65.5), mockStorage),
    null,
  );
});



