import { CampaignMissionDef } from '../types/game';

/**
 * OPERATION IRON VEIL — 10 Short Tactical Story Campaign Missions (2–4 min each)
 * Uses existing handcrafted & curated maps, sculpted weapons, and tactical bot AI.
 */
export const CAMPAIGN_OPERATION_TITLE = 'OPERATION IRON VEIL';
export const CAMPAIGN_OPERATION_TAGLINE =
  'Task Force Vanguard tracks a rogue paramilitary syndicate from canyon staging grounds to a final warhead showdown.';

export const CAMPAIGN_MISSIONS: CampaignMissionDef[] = [
  {
    id: 'm01_first_contact',
    number: 1,
    code: 'M01',
    title: 'First Contact',
    operationSubtitle: 'Recon Insertion · Sector 01',
    mapId: 'canyon_killhouse',
    objectiveType: 'eliminate',
    objectiveSummary: 'Eliminate 8 Iron Veil scouts in the killhouse compound.',
    briefing:
      'Satellite sweeps caught an Iron Veil advance unit occupying the canyon killhouse. Breach the compound with your standard service carbine and neutralize all 8 scouts before they relay our insertion vector.',
    radioIntro: 'OVERLORD // Weapons hot, Vanguard. Sweep the canyon killhouse and eliminate 8 hostile scouts.',
    targetKills: 8,
    timeLimitSec: 240,
    botDifficulty: 'recruit',
    enemyWeaponPool: ['smg_mp40', 'ar_vx4', 'smg_ump45'],
    assignedPrimaryId: 'ar_vx4',
    assignedAttachments: { optic: 'red_dot', muzzle: 'compensator', grip: 'vertical', camo: 'olive_drab' },
    assignedSecondaryId: 'hg_jw3_combat',
    xpReward: 500,
    parTimeSec: 95,
  },
  {
    id: 'm02_close_quarters',
    number: 2,
    code: 'M02',
    title: 'Close Quarters',
    operationSubtitle: 'Container Yard Ambush · Sector 02',
    mapId: 'ironbox',
    objectiveType: 'waves',
    objectiveSummary: 'Survive 2 rapid ambush waves (10 hostiles) inside Ironbox.',
    briefing:
      'Intel from the killhouse points to a weapons cache at the dockyard container yard. Expect a tight close-quarters trap — stay mobile around the central cross and clear both 5-man strike waves.',
    radioIntro: 'OVERLORD // Ambush confirmed! Hold the container yard through two 5-hostile breach waves.',
    targetKills: 10,
    waveCounts: [5, 5],
    timeLimitSec: 240,
    botDifficulty: 'recruit',
    enemyWeaponPool: ['smg_vector_k', 'smg_ump45', 'smg_vector_k', 'ar_an94'],
    assignedPrimaryId: 'ar_an94',
    assignedAttachments: { optic: 'holo_1', barrel: 'short_cqb', grip: 'angled', mag: 'fast_mag', camo: 'matte_obsidian' },
    assignedSecondaryId: 'hg_jw3_combat',
    xpReward: 600,
    parTimeSec: 105,
  },
  {
    id: 'm03_quiet_sweep',
    number: 3,
    code: 'M03',
    title: 'Quiet Sweep',
    operationSubtitle: 'Suppressed Market Sweep · Sector 03',
    mapId: 'bazaar',
    objectiveType: 'eliminate',
    objectiveSummary: 'Eliminate 8 syndicate sentries with a suppressed SMG.',
    briefing:
      'Iron Veil couriers are moving encrypted firing keys through the desert souk. Deploy with an integrally suppressed MP5-K loadout, stay off radar, and clear 8 sentries before the convoy departs.',
    radioIntro: 'OVERLORD // Going dark in the market district. Suppressor fitted — clear 8 syndicate sentries.',
    targetKills: 8,
    timeLimitSec: 240,
    botDifficulty: 'regular',
    enemyWeaponPool: ['ar_an94', 'smg_mp40', 'ar_scarab_h'],
    assignedPrimaryId: 'smg_mp40',
    assignedAttachments: { optic: 'red_dot_2', muzzle: 'suppressor', grip: 'angled', mag: 'extended', camo: 'desert_tan' },
    assignedSecondaryId: 'hg_jw3_combat',
    xpReward: 700,
    parTimeSec: 100,
  },
  {
    id: 'm04_overpass_overwatch',
    number: 4,
    code: 'M04',
    title: 'Overpass Overwatch',
    operationSubtitle: 'Suburban Killzone · Sector 04',
    mapId: 'culdesac',
    objectiveType: 'eliminate',
    objectiveSummary: 'Hold the lane and eliminate 10 hostiles including precision marksmen.',
    briefing:
      'Enemy marksmen have locked down the Oakridge residential lane to cover a safehouse evacuation. Work the flanking houses, counter-snipe the overwatch shooters, and neutralize 10 hostiles.',
    radioIntro: 'OVERLORD // Hostile marksmen on the lane. Use cover, watch long sightlines, and drop 10 targets.',
    targetKills: 10,
    timeLimitSec: 260,
    botDifficulty: 'regular',
    enemyWeaponPool: ['ar_scarab_h', 'sp_plasma_rifle', 'ar_vx4', 'ar_scarab_h'],
    assignedPrimaryId: 'ar_scarab_h',
    assignedAttachments: { optic: 'acog', barrel: 'long_heavy', muzzle: 'compensator', grip: 'vertical', camo: 'desert_tan' },
    assignedSecondaryId: 'hg_jw3_combat',
    xpReward: 800,
    parTimeSec: 120,
  },
  {
    id: 'm05_bomb_squad',
    number: 5,
    code: 'M05',
    title: 'Bomb Squad',
    operationSubtitle: 'Rail Depot EOD · Sector 05',
    mapId: 'freight',
    objectiveType: 'defuse',
    objectiveSummary: 'Fight through 8 defenders and defuse the planted charge within 60 seconds.',
    briefing:
      'Iron Veil rigged a demolition charge at Depot 09 to destroy the manifest records. You have 60 seconds on the clock — push straight to Site A, hold [F] to disarm the charge, and survive the 8 defenders.',
    radioIntro: 'OVERLORD // Charge is live at Site A — 60 seconds! Fight through the depot and defuse it now!',
    targetKills: 8,
    timeLimitSec: 60,
    botDifficulty: 'regular',
    enemyWeaponPool: ['smg_p90_pdw', 'ar_vx4', 'smg_vector_k', 'smg_p90_pdw'],
    assignedPrimaryId: 'smg_p90_pdw',
    assignedAttachments: { optic: 'red_dot_3', muzzle: 'suppressor', grip: 'stubby', mag: 'fast_mag', camo: 'matte_obsidian' },
    assignedSecondaryId: 'hg_jw3_combat',
    xpReward: 900,
    parTimeSec: 45,
  },
  {
    id: 'm06_blackout_ambush',
    number: 6,
    code: 'M06',
    title: 'Blackout Ambush',
    operationSubtitle: 'Night Terminal Raid · Sector 06',
    mapId: 'neon_terminal',
    objectiveType: 'eliminate',
    objectiveSummary: 'Eliminate 12 hostiles in intense close-to-mid terminal firefights.',
    briefing:
      'Power grids just tripped across Skyline Terminal. Twelve heavily armed Iron Veil contractors are sweeping the concourse. Keep your weapon up, control the central hub, and clear every hostile.',
    radioIntro: 'OVERLORD // Terminal grid is down. Twelve hostiles converging on your position — clear the concourse.',
    targetKills: 12,
    timeLimitSec: 270,
    botDifficulty: 'regular',
    enemyWeaponPool: ['smg_vector_k', 'sp_plasma_rifle', 'ar_an94', 'smg_vector_k'],
    assignedPrimaryId: 'sp_plasma_rifle',
    assignedAttachments: { optic: 'holo', muzzle: 'flash_hider', grip: 'angled', mag: 'extended', camo: 'arctic_slate' },
    assignedSecondaryId: 'hg_jw3_combat',
    xpReward: 1000,
    parTimeSec: 125,
  },
  {
    id: 'm07_high_value_target',
    number: 7,
    code: 'M07',
    title: 'High-Value Target',
    operationSubtitle: 'Commander Elimination · Sector 07',
    mapId: 'canyon_killhouse',
    objectiveType: 'hvt',
    objectiveSummary: 'Hunt down the armored HVT Commander (300 HP) and 8 bodyguards.',
    briefing:
      'Field Commander "Valkyr" has returned to the canyon staging compound with an armored 8-man personal detail. Watch for his gold-crimson visor beacon, punch through his 300 HP ballistic vest, and wipe the escort.',
    radioIntro: 'OVERLORD // HVT Commander spotted in the killhouse! 300 HP heavy armor plus 8 guards — neutralize all.',
    targetKills: 9,
    timeLimitSec: 280,
    boss: {
      kind: 'hvt',
      name: 'HVT COMMANDER',
      maxHealth: 300,
      weaponId: 'ar_scarab_h',
    },
    botDifficulty: 'hardened',
    enemyWeaponPool: ['ar_an94', 'ar_scarab_h', 'smg_ump45', 'smg_ump45'],
    assignedPrimaryId: 'ar_scarab_h',
    assignedAttachments: { optic: 'red_dot_4', barrel: 'long_heavy', muzzle: 'heavy_brake', mag: 'extended', camo: 'olive_drab' },
    assignedSecondaryId: 'hg_jw3_combat',
    xpReward: 1150,
    parTimeSec: 135,
  },
  {
    id: 'm08_hold_the_line',
    number: 8,
    code: 'M08',
    title: 'Hold the Line',
    operationSubtitle: 'Hardpoint Extraction · Sector 08',
    mapId: 'ironbox',
    objectiveType: 'hardpoint',
    objectiveSummary: 'Hold the center Hardpoint zone for 60 total seconds against relentless waves.',
    briefing:
      'Our decryption relay needs 60 seconds of uninterrupted uplink from the center of Ironbox. Stand inside the center zone to advance the uplink while fighting off continuous Iron Veil strike teams.',
    radioIntro: 'OVERLORD // Uplink live in the center yard! Hold the Hardpoint for 60 total seconds — expect waves.',
    targetKills: 12,
    hardpointGoalSec: 60,
    timeLimitSec: 300,
    botDifficulty: 'hardened',
    enemyWeaponPool: ['smg_mp40', 'smg_p90_pdw', 'ar_vx4', 'smg_vector_k'],
    assignedPrimaryId: 'lmg_m134',
    assignedAttachments: { optic: 'holo_3', muzzle: 'compensator', grip: 'vertical', mag: 'fast_mag', camo: 'matte_obsidian' },
    assignedSecondaryId: 'hg_jw3_combat',
    xpReward: 1250,
    parTimeSec: 110,
  },
  {
    id: 'm09_longshot_extraction',
    number: 9,
    code: 'M09',
    title: 'Longshot Extraction',
    operationSubtitle: 'Precision Marksman Cover · Sector 09',
    mapId: 'bazaar',
    objectiveType: 'sniper',
    objectiveSummary: 'Eliminate 10 enemy soldiers with a sniper rifle (headshots award +5s & bonus XP).',
    briefing:
      'Friendly extraction assets are pinned near the souk perimeter. Equip the L96 precision bolt-action rifle, work the sightlines, and drop 10 enemy soldiers. Clean headshots extend your mission clock and award bonus XP.',
    radioIntro: 'OVERLORD // Sniper overwatch online. Eliminate 10 hostiles — headshots grant +5s and bonus XP.',
    targetKills: 10,
    timeLimitSec: 150,
    headshotBonusSec: 5,
    headshotBonusXp: 50,
    botDifficulty: 'hardened',
    enemyWeaponPool: ['ar_vx4', 'ar_an94', 'ar_an94', 'smg_mp40'],
    assignedPrimaryId: 'sp_plasma_rifle',
    assignedAttachments: { optic: 'sniper_8x', barrel: 'fluted_match', muzzle: 'suppressor', mag: 'fast_mag', camo: 'desert_tan' },
    assignedSecondaryId: 'hg_jw3_combat',
    xpReward: 1350,
    parTimeSec: 115,
  },
  {
    id: 'm10_iron_veil_finale',
    number: 10,
    code: 'M10',
    title: 'Iron Veil Finale',
    operationSubtitle: 'Multi-Stage Warhead Showdown · Sector 10',
    mapId: 'canyon_killhouse',
    objectiveType: 'finale',
    objectiveSummary: 'Stage 1: Clear 10 guards · Stage 2: Defuse warhead · Stage 3: Destroy Heavy Juggernaut (450 HP).',
    briefing:
      'This is it — Iron Veil’s final warhead is armed inside the canyon fortress. Break through 10 elite guards, race to Site A to defuse the warhead before detonation, then take down the 450 HP Heavy Juggernaut Boss to end Operation Iron Veil.',
    radioIntro: 'OVERLORD // Final strike! Stage 1: Eliminate 10 elite guards before breaching the warhead site.',
    targetKills: 10,
    timeLimitSec: 300,
    boss: {
      kind: 'juggernaut',
      name: 'HEAVY JUGGERNAUT',
      maxHealth: 450,
      weaponId: 'lmg_m134',
    },
    botDifficulty: 'hardened',
    enemyWeaponPool: ['ar_an94', 'ar_scarab_h', 'smg_vector_k', 'lmg_m134'],
    assignedPrimaryId: 'ar_an94',
    assignedAttachments: { optic: 'red_dot_5', barrel: 'fluted_match', muzzle: 'compensator', grip: 'vertical', mag: 'extended', camo: 'crimson_tiger' },
    assignedSecondaryId: 'hg_jw3_combat',
    xpReward: 1500,
    parTimeSec: 185,
  },
];

export const CAMPAIGN_MISSION_BY_ID: Record<string, CampaignMissionDef> = Object.fromEntries(
  CAMPAIGN_MISSIONS.map((m) => [m.id, m]),
);

/**
 * Pure 1–3 star rating calculator for Story Campaign completion.
 * - 1 Star: Mission accomplished
 * - 2 Stars: Cleared with good pace or accuracy (<= parTimeSec * 1.45 OR accuracy >= 22%) and 0 deaths
 * - 3 Stars: Elite run (<= parTimeSec AND accuracy >= 28% AND 0 deaths)
 */
export function computeCampaignStars(
  mission: CampaignMissionDef,
  clearTimeSec: number,
  accuracyPct: number,
  deaths: number,
): 1 | 2 | 3 {
  if (deaths <= 0 && clearTimeSec <= mission.parTimeSec && accuracyPct >= 28) {
    return 3;
  }
  if (deaths <= 0 && (clearTimeSec <= mission.parTimeSec * 1.45 || accuracyPct >= 22)) {
    return 2;
  }
  return 1;
}
