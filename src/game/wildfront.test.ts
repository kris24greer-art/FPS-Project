import test from 'node:test';
import assert from 'node:assert/strict';
import { getMapLayout } from '../data/maps';
import { wildMaps } from '../data/wildfront';
import { fieldKits, fieldWeapons } from '../data/fieldWeapons';
import { GAME_MODES, WEAPON_BY_ID, DEFAULT_ATTACHMENTS, computeEffectiveWeaponStats } from '../data/weapons';
import { forestRoute } from './forestRoutes';
import { smokeBlocks, projectileImpact, charges } from './fieldGear';
import {
  resolveCylinderCollisions,
  createInitialModeState,
  computeShotDamage,
  isExplosiveLauncherWeapon,
} from './rules';
import { recordCampaignMissionComplete } from '../utils/storage';
import { CAMPAIGN_MISSIONS } from '../data/campaign';
import { createBotEntity, stepBotAI } from './botAI';

for (const preset of wildMaps) {
  const map = getMapLayout(preset.id);
  test(preset.name + ' has open routes to every objective from both insertions', () => {
    assert.deepEqual(map, getMapLayout(preset.id));
    assert.equal(map.colliders.filter((c) => c.id?.startsWith('cache_')).length, fieldKits.length);
    for (const p of [...map.spawns, ...map.waypoints, ...map.zones]) {
      const start = { x: p.x, y: 0, z: p.z };
      const resolved = resolveCylinderCollisions(start, 0.45, 1.72, map.colliders, preset.bounds);
      assert.equal(resolved.x, p.x);
      assert.equal(resolved.z, p.z);
      assert.equal(resolved.y, 0);
    }
    for (const p of map.spawns)
      for (const zone of map.zones) {
        const route = forestRoute(map, p, zone);
        assert.ok(route.length);
        assert.deepEqual(route.at(-1), { x: zone.x, z: zone.z });
        let current = { x: p.x, z: p.z };
        for (const end of route) {
          const steps = Math.max(Math.abs(end.x - current.x), Math.abs(end.z - current.z));
          for (let k = 1; k <= steps; k++) {
            const t = k / steps;
            const x = current.x + (end.x - current.x) * t,
              z = current.z + (end.z - current.z) * t;
            const r = resolveCylinderCollisions({ x, y: 0, z }, 0.45, 1.72, map.colliders, preset.bounds);
            assert.equal(r.x, x);
            assert.equal(r.z, z);
          }
          current = end;
        }
      }
  });
  test(preset.name + ' supports five modes and a full bot patrol', () => {
    for (const mode of GAME_MODES) {
      const state = createInitialModeState(mode.id, map.zones);
      assert.ok(state.timeRemainingSec > 0);
      const bot = createBotEntity(0, 'alpha', map.spawns[0]);
      const start = { ...bot };
      // Route to a fixed objective first, then let the bot choose.
      bot.route = forestRoute(map, start, { x: 0, z: 0 });
      for (let frame = 0; frame < 240; frame++)
        stepBotAI(bot, 1 / 60, map, mode.id, state, [], frame / 60, false);
      assert.ok(Math.hypot(bot.x - start.x, bot.z - start.z) > 6);
    }
  });
}
test('Smoke breaks sightlines only on the segment and dissipates', () => {
  const a = { x: -9, y: 1, z: 0 },
    b = { x: 9, y: 1, z: 0 },
    s = { x: 0, y: 1, z: 0, life: 5 };
  assert.ok(smokeBlocks(a, b, [s]));
  for (const change of [{ x: 14 }, { z: -6 }, { y: 10 }, { life: 0.4 }])
    assert.ok(!smokeBlocks(a, b, [{ ...s, ...change }]));
});
test('Projectile sweeps stop at the nearest face or ground even at low frame rates', () => {
  const wall = { x: 4, y: 0, z: 0, w: 0.15, d: 8, h: 3, material: 'wood' as const };
  const origin = { x: 0, y: 1, z: 0 };
  const velocity = { x: 49, y: 0, z: 0 };
  const hit = projectileImpact(origin, velocity, 0.2, [{ ...wall, x: 6 }, wall]);
  assert.ok(hit && hit.x > 3.8 && hit.x < 4);
  assert.equal(hit.normal.x, -1);
  assert.equal(projectileImpact(origin, velocity, 0.05, [wall]), null);
  assert.equal(projectileImpact(origin, { x: 0, y: -15, z: 0 }, 0.2, [])?.normal.y, 1);
  assert.equal(new Set(Object.values(charges).map((c) => c.fuse)).size, 4);
});
test('Field kits cover all new weapons, with usable telemetry and distinct roles', () => {
  const ids = new Set(fieldKits.flatMap((k) => [k.primaryId, k.secondaryId]));
  for (const id of ids) assert.ok(WEAPON_BY_ID[id]);
  for (const w of fieldWeapons) {
    assert.ok(ids.has(w.id));
    const stats = computeEffectiveWeaponStats(w, DEFAULT_ATTACHMENTS);
    assert.ok(stats.magSize > 0 && stats.damageClose > 0 && stats.ttkMs >= 0);
    for (const point of w.ttkByDistance)
      assert.equal(point.bodyDmg, w.pellets * computeShotDamage(w, point.dist, false));
  }
  assert.ok(isExplosiveLauncherWeapon(WEAPON_BY_ID.rl_comet));
  assert.ok(WEAPON_BY_ID.sg_briar.pellets > 1);
  assert.ok(computeShotDamage(WEAPON_BY_ID.sr_summit, 28, false) >= 100);
});
test('Iron Veil completion unlocks the new missions and stops at the last one', () => {
  let save = { unlockedMissionIndex: 9, missions: {}, unlockAllMissions: false };
  for (const m of CAMPAIGN_MISSIONS.slice(9)) {
    save = recordCampaignMissionComplete(save, m.id, m.number, 3, 90);
    assert.equal(save.unlockedMissionIndex, Math.min(m.number, 11));
  }
});

test('A fast rocket hits the nearest actor and cannot hit through a wall', () => {
  const wall = { x: 4, y: 0, z: 0, w: 0.15, d: 8, h: 3, material: 'wood' as const };
  const from = { x: 0, y: 1, z: 0 },
    v = { x: 49, y: 0, z: 0 };
  const targets = [
    { x: 5, y: 0, z: 0 },
    { x: 2, y: 0, z: 0 },
  ];
  const actor = projectileImpact(from, v, 0.2, [wall], targets);
  assert.ok(actor && actor.x > 1 && actor.x < 2);
  assert.deepEqual(
    projectileImpact(from, v, 0.2, [wall], targets.slice(0, 1)),
    projectileImpact(from, v, 0.2, [wall]),
  );
});
