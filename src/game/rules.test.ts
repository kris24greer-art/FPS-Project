import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON_REGISTRY, computeEffectiveWeaponStats, DEFAULT_ATTACHMENTS } from '../data/weapons';
import { MAP_REGISTRY, getMapLayout } from '../data/maps';
import {
  computeShotDamage,
  createInitialModeState,
  hasLineOfSight,
  rayHitActor,
  rayIntersectsBoxWithNormal,
  resolveCylinderCollisions,
  selectBestSpawn,
  stepMatchModeState,
} from './rules';

test('Weapon Registry contains exactly 100 unique original weapons across all 8 classes', () => {
  assert.equal(WEAPON_REGISTRY.length, 100);
  const ids = new Set(WEAPON_REGISTRY.map((w) => w.id));
  const names = new Set(WEAPON_REGISTRY.map((w) => w.name));
  assert.equal(ids.size, 100, 'Every weapon must have a unique ID');
  assert.equal(names.size, 100, 'Every weapon must have a unique Name');

  const classes = new Set(WEAPON_REGISTRY.map((w) => w.weaponClass));
  for (const cls of ['AR', 'SMG', 'Shotgun', 'LMG', 'Sniper', 'Marksman', 'Handgun', 'Launcher']) {
    assert.ok(classes.has(cls as any), `Missing class ${cls}`);
  }
});

test('Map Registry contains 25 presets and every layout loads cleanly with open spawns', () => {
  assert.equal(MAP_REGISTRY.length, 25);
  const handcrafted = MAP_REGISTRY.filter((m) => m.handcrafted);
  assert.ok(handcrafted.length >= 4, 'At least 4 handcrafted launch maps required');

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

