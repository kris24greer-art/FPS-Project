import weaponsData from './weapons.json';
import {
  BarrelId,
  CamoId,
  EffectiveWeaponStats,
  GameModeDef,
  GameModeId,
  GripId,
  LethalId,
  LoadoutSlot,
  MagId,
  MuzzleId,
  OpticId,
  Perk1Id,
  Perk2Id,
  Perk3Id,
  RearGripId,
  TacticalId,
  WeaponAttachments,
  WeaponClass,
  WeaponDef,
} from '../types/game';

export const GAME_MODES: GameModeDef[] = [
  {
    id: 'tdm',
    name: 'Team Deathmatch',
    shortName: 'TDM',
    description: 'Eliminate opposing squad operators. First team to reach the elimination limit wins.',
    scoreLimit: 50,
    timeLimitSec: 420,
    isTeamBased: true,
    roundBased: false,
  },
  {
    id: 'domination',
    name: 'Domination',
    shortName: 'DOM',
    description: 'Capture and hold Alpha, Bravo, and Charlie tactical zones to accumulate control points.',
    scoreLimit: 150,
    timeLimitSec: 480,
    isTeamBased: true,
    roundBased: false,
  },
  {
    id: 'hardpoint',
    name: 'Hardpoint',
    shortName: 'HP',
    description: 'Secure the rotating high-value tactical zone every 45 seconds to earn team points.',
    scoreLimit: 150,
    timeLimitSec: 420,
    isTeamBased: true,
    roundBased: false,
  },
  {
    id: 'snd',
    name: 'Search & Destroy',
    shortName: 'S&D',
    description: 'No respawns per round. Alpha plants the charge at Site A or B; Bravo defends and defuses.',
    scoreLimit: 4,
    timeLimitSec: 90,
    isTeamBased: true,
    roundBased: true,
    roundsToWin: 4,
    roundTimeSec: 90,
  },
  {
    id: 'ffa',
    name: 'Free-for-All',
    shortName: 'FFA',
    description: 'Every operator for themselves. First solo combatant to 25 eliminations takes victory.',
    scoreLimit: 25,
    timeLimitSec: 360,
    isTeamBased: false,
    roundBased: false,
  },
];

export const GAME_MODE_MAP: Record<GameModeId, GameModeDef> = Object.fromEntries(
  GAME_MODES.map((m) => [m.id, m]),
) as Record<GameModeId, GameModeDef>;

export interface AttachmentOption<T extends string> {
  id: T;
  name: string;
  desc: string;
  adsZoomMult?: number;
  adsTimeMult?: number;
  sprintToFireMult?: number;
  recoilVertMult?: number;
  recoilHorizMult?: number;
  recoilMult?: number;
  spreadMult?: number;
  rangeMult?: number;
  velocityMult?: number;
  magMult?: number;
  reloadMult?: number;
  mobilityMult?: number;
  suppressed?: boolean;
  unlockLevel?: number;
  colorHex?: string;
  accentHex?: string;
}

export const OPTIC_OPTIONS: AttachmentOption<OpticId>[] = [
  {
    id: 'iron',
    name: 'Iron Sights (Factory)',
    desc: 'Authentic weapon-specific iron sights with fastest ADS snap.',
    adsZoomMult: 1.0,
    adsTimeMult: 0.94,
    sprintToFireMult: 0.96,
    unlockLevel: 1,
  },
  {
    id: 'red_dot_sight',
    name: 'Tactical Red Dot Sight (3D)',
    desc: 'Full 3D machined reflex sight (red_dot_sight.glb) with crystal-clear glass and crisp 1.25x red dot.',
    adsZoomMult: 0.9,
    adsTimeMult: 0.99,
    spreadMult: 0.91,
    unlockLevel: 1,
  },
  {
    id: 'crimson_trace_cts-1550_red_dot_sight',
    name: 'Crimson Trace CTS-1550 (3D)',
    desc: 'Ultra-compact micro reflex optic (crimson_trace_cts-1550_red_dot_sight.glb) ideal for pistols & SMGs.',
    adsZoomMult: 0.91,
    adsTimeMult: 0.98,
    sprintToFireMult: 0.98,
    spreadMult: 0.92,
    unlockLevel: 1,
  },
  {
    id: 'red_dot',
    name: 'Red Dot 1 (Micro Reflex)',
    desc: 'Ultra-slim rectangular reflex frame with crisp 1.25x red dot.',
    adsZoomMult: 0.9,
    adsTimeMult: 1.0,
    spreadMult: 0.92,
    unlockLevel: 1,
  },
  {
    id: 'red_dot_2',
    name: 'Red Dot 2 (Arched Reflex)',
    desc: 'Curved-top slim reflex window for unobstructed vertical sightlines.',
    adsZoomMult: 0.9,
    adsTimeMult: 1.0,
    spreadMult: 0.92,
    unlockLevel: 1,
  },
  {
    id: 'red_dot_3',
    name: 'Red Dot 3 (Dome Reflex)',
    desc: 'Tall rounded tactical reflex hood with precision micro dot.',
    adsZoomMult: 0.89,
    adsTimeMult: 1.01,
    spreadMult: 0.91,
    unlockLevel: 1,
  },
  {
    id: 'red_dot_4',
    name: 'Red Dot 4 (Tubular Aimpoint)',
    desc: 'Compact sealed tubular red dot with top turret and rugged zero.',
    adsZoomMult: 0.88,
    adsTimeMult: 1.02,
    spreadMult: 0.9,
    recoilHorizMult: 0.98,
    unlockLevel: 1,
  },
  {
    id: 'red_dot_5',
    name: 'Red Dot 5 (OKP-7 Open Hood)',
    desc: 'Open-side asymmetric curved reflex hood for rapid peripheral tracking.',
    adsZoomMult: 0.9,
    adsTimeMult: 0.99,
    spreadMult: 0.92,
    unlockLevel: 1,
  },
  {
    id: 'red_dot_6',
    name: 'Red Dot 6 (Double-Hood Reflex)',
    desc: 'Reinforced double-wall reflex housing with high-clarity red dot.',
    adsZoomMult: 0.89,
    adsTimeMult: 1.01,
    spreadMult: 0.91,
    unlockLevel: 1,
  },
  {
    id: 'holo_1',
    name: 'Holo 1 (Tubular Green Ring)',
    desc: 'Round tubular holographic sight with illuminated green circle-dot.',
    adsZoomMult: 0.85,
    adsTimeMult: 1.04,
    spreadMult: 0.88,
    recoilHorizMult: 0.96,
    unlockLevel: 1,
  },
  {
    id: 'holo',
    name: 'Holo 2 (EOTech Classic)',
    desc: 'Squared tactical holographic window with red ring-and-dot reticle.',
    adsZoomMult: 0.85,
    adsTimeMult: 1.04,
    spreadMult: 0.88,
    recoilHorizMult: 0.96,
    unlockLevel: 1,
  },
  {
    id: 'holo_3',
    name: 'Holo 3 (Wide Tactical Holo)',
    desc: 'Broad blue-steel holographic housing with wide close-to-mid view.',
    adsZoomMult: 0.84,
    adsTimeMult: 1.05,
    spreadMult: 0.87,
    recoilHorizMult: 0.95,
    unlockLevel: 1,
  },
  {
    id: 'acog',
    name: 'Valkyrie 3.5x Optic',
    desc: 'Mid-range magnified combat scope extending effective precision.',
    adsZoomMult: 0.62,
    adsTimeMult: 1.15,
    sprintToFireMult: 1.06,
    rangeMult: 1.14,
    spreadMult: 0.82,
    recoilVertMult: 0.96,
    unlockLevel: 1,
  },
  {
    id: 'sniper_8x',
    name: 'Longshot 8x Variable',
    desc: 'High-magnification precision scope built for extreme sightlines.',
    adsZoomMult: 0.34,
    adsTimeMult: 1.24,
    sprintToFireMult: 1.1,
    rangeMult: 1.22,
    velocityMult: 1.06,
    spreadMult: 0.7,
    unlockLevel: 1,
  },
  {
    id: 'thermal',
    name: 'IR-NV Tactical Optic',
    desc: 'High-contrast thermal target acquisition through smoke and shadows.',
    adsZoomMult: 0.58,
    adsTimeMult: 1.22,
    sprintToFireMult: 1.1,
    rangeMult: 1.12,
    spreadMult: 0.8,
    mobilityMult: 0.97,
    unlockLevel: 14,
  },
];

export const BARREL_OPTIONS: AttachmentOption<BarrelId>[] = [
  {
    id: 'standard',
    name: 'Standard Factory Barrel',
    desc: 'Balanced OEM barrel contour with baseline velocity and handling.',
    unlockLevel: 1,
  },
  {
    id: 'long_heavy',
    name: 'Heavy Marksman Barrel',
    desc: 'Extended bull-profile barrel maximizing range, bullet velocity, and vertical control.',
    rangeMult: 1.22,
    velocityMult: 1.2,
    recoilVertMult: 0.86,
    recoilHorizMult: 0.92,
    spreadMult: 0.9,
    adsTimeMult: 1.14,
    sprintToFireMult: 1.12,
    mobilityMult: 0.94,
    unlockLevel: 8,
  },
  {
    id: 'short_cqb',
    name: 'CQB Fluted Short Barrel',
    desc: 'Compact cut-down barrel built for rapid ADS snap, sprint-to-fire, and strafe agility.',
    adsTimeMult: 0.86,
    sprintToFireMult: 0.85,
    mobilityMult: 1.05,
    rangeMult: 0.84,
    velocityMult: 0.86,
    recoilVertMult: 1.14,
    recoilHorizMult: 1.08,
    unlockLevel: 4,
  },
  {
    id: 'fluted_match',
    name: 'Match-Grade Rifled Barrel',
    desc: 'Precision-fluted match barrel boosting range and velocity with light handling weight.',
    rangeMult: 1.12,
    velocityMult: 1.12,
    recoilVertMult: 0.92,
    spreadMult: 0.92,
    adsTimeMult: 1.05,
    sprintToFireMult: 1.04,
    mobilityMult: 0.98,
    unlockLevel: 16,
  },
];

export const MUZZLE_OPTIONS: AttachmentOption<MuzzleId>[] = [
  {
    id: 'standard',
    name: 'Standard Birdcage',
    desc: 'Balanced factory flash suppressor with no handling drag.',
    unlockLevel: 1,
  },
  {
    id: 'suppressor',
    name: 'Whisper Tactical Suppressor',
    desc: 'Silences muzzle signature and conceals minimap pings with smooth recoil damping.',
    suppressed: true,
    rangeMult: 0.92,
    velocityMult: 0.94,
    recoilVertMult: 0.92,
    recoilHorizMult: 0.94,
    adsTimeMult: 1.07,
    sprintToFireMult: 1.05,
    unlockLevel: 1,
  },
  {
    id: 'compensator',
    name: 'Tri-Port Compensator',
    desc: 'Vents muzzle gas upward to sharply tame vertical climb during sustained bursts.',
    recoilVertMult: 0.78,
    recoilHorizMult: 1.04,
    adsTimeMult: 1.05,
    sprintToFireMult: 1.03,
    unlockLevel: 1,
  },
  {
    id: 'flash_hider',
    name: 'Vortex Flash Hider',
    desc: 'Eliminates muzzle flash, tightens hip spread, and steadies lateral sway.',
    spreadMult: 0.86,
    recoilHorizMult: 0.9,
    recoilVertMult: 0.95,
    adsTimeMult: 1.02,
    unlockLevel: 1,
  },
  {
    id: 'heavy_brake',
    name: 'Titan Muzzle Brake',
    desc: 'Heavy twin-baffle brake delivering elite horizontal stability and extra range.',
    recoilVertMult: 0.84,
    recoilHorizMult: 0.78,
    rangeMult: 1.1,
    velocityMult: 1.06,
    mobilityMult: 0.96,
    adsTimeMult: 1.12,
    sprintToFireMult: 1.08,
    unlockLevel: 1,
  },
];

export const GRIP_OPTIONS: AttachmentOption<GripId>[] = [
  {
    id: 'none',
    name: 'Factory Rail',
    desc: 'Unmodified handguard geometry and weight distribution.',
    unlockLevel: 1,
  },
  {
    id: 'angled',
    name: 'Angled Foregrip',
    desc: 'Faster ADS snap and improved horizontal recoil stabilization.',
    adsTimeMult: 0.89,
    sprintToFireMult: 0.92,
    recoilHorizMult: 0.86,
    recoilVertMult: 0.98,
    unlockLevel: 1,
  },
  {
    id: 'vertical',
    name: 'Vertical Combat Grip',
    desc: 'Strong vertical recoil control during extended automatic fire.',
    recoilVertMult: 0.8,
    recoilHorizMult: 0.95,
    adsTimeMult: 1.06,
    sprintToFireMult: 1.05,
    unlockLevel: 1,
  },
  {
    id: 'stubby',
    name: 'CQB Stubby Grip',
    desc: 'Tightens hipfire spread and boosts close-quarters sprint agility.',
    spreadMult: 0.82,
    mobilityMult: 1.03,
    sprintToFireMult: 0.9,
    recoilHorizMult: 0.94,
    unlockLevel: 1,
  },
  {
    id: 'bipod',
    name: 'Tactical Heavy Bipod',
    desc: 'Maximum lane-holding stability at significant mobility and ADS cost.',
    recoilVertMult: 0.76,
    recoilHorizMult: 0.78,
    spreadMult: 0.88,
    mobilityMult: 0.94,
    adsTimeMult: 1.12,
    sprintToFireMult: 1.12,
    unlockLevel: 1,
  },
];

export const MAG_OPTIONS: AttachmentOption<MagId>[] = [
  {
    id: 'standard',
    name: 'Standard Issue Mag',
    desc: 'Factory capacity and balanced reload cadence.',
    unlockLevel: 1,
  },
  {
    id: 'extended',
    name: 'Extended 1.4x Mag',
    desc: '40% larger magazine capacity for sustained multi-target fights.',
    magMult: 1.4,
    reloadMult: 1.12,
    mobilityMult: 0.97,
    adsTimeMult: 1.05,
    sprintToFireMult: 1.05,
    unlockLevel: 1,
  },
  {
    id: 'fast_mag',
    name: 'Dual-Pull Fast Mag',
    desc: '25% faster tactical reloads with lighter handling profile.',
    reloadMult: 0.75,
    adsTimeMult: 0.97,
    sprintToFireMult: 0.96,
    unlockLevel: 1,
  },
  {
    id: 'drum',
    name: 'High-Cap Drum',
    desc: '85% more ammo per mag at heavy mobility and ADS penalties.',
    magMult: 1.85,
    reloadMult: 1.32,
    mobilityMult: 0.92,
    adsTimeMult: 1.14,
    sprintToFireMult: 1.16,
    unlockLevel: 12,
  },
];

export const REAR_GRIP_OPTIONS: AttachmentOption<RearGripId>[] = [
  {
    id: 'standard',
    name: 'Standard Polymer Grip',
    desc: 'Factory textured receiver grip with neutral ergonomics.',
    unlockLevel: 1,
  },
  {
    id: 'stippled',
    name: 'Stippled Speed Tape',
    desc: 'High-friction tactical grip wrap accelerating ADS and sprint-to-fire snap.',
    adsTimeMult: 0.88,
    sprintToFireMult: 0.84,
    recoilVertMult: 1.06,
    recoilHorizMult: 1.05,
    unlockLevel: 5,
  },
  {
    id: 'rubberized',
    name: 'Rubberized Control Grip',
    desc: 'Shock-absorbing elastomer grip reducing both vertical climb and lateral drift.',
    recoilVertMult: 0.88,
    recoilHorizMult: 0.86,
    adsTimeMult: 1.04,
    sprintToFireMult: 1.05,
    unlockLevel: 10,
  },
  {
    id: 'skeleton',
    name: 'Skeletonized Tac Grip',
    desc: 'Machined lightweight alloy grip improving ADS speed and strafe agility.',
    adsTimeMult: 0.91,
    sprintToFireMult: 0.9,
    mobilityMult: 1.03,
    recoilVertMult: 1.04,
    recoilHorizMult: 1.08,
    unlockLevel: 18,
  },
];

export const CAMO_OPTIONS: AttachmentOption<CamoId>[] = [
  { id: 'factory', name: 'Factory Gunmetal', desc: 'Tactical dark anodized steel finish.', colorHex: '#2b313c', accentHex: '#181c24', unlockLevel: 1 },
  { id: 'bo1_gold', name: 'BO1 24K Gold', desc: 'Classic Black Ops mirror-polished 24K solid gold plating.', colorHex: '#f5c542', accentHex: '#92620a', unlockLevel: 1 },
  { id: 'dark_matter', name: 'Dark Matter', desc: 'Reactive cosmic nebula plasma with glowing violet-magenta veins.', colorHex: '#9333ea', accentHex: '#ec4899', unlockLevel: 1 },
  { id: 'diamond_mastery', name: 'Diamond Mastery', desc: 'Mirror-chrome platinum receiver encrusted with cut diamonds.', colorHex: '#e2e8f0', accentHex: '#38bdf8', unlockLevel: 1 },
  { id: 'dark_aether', name: 'Dark Aether', desc: 'Glowing ultraviolet amethyst crystal energy finish.', colorHex: '#6d28d9', accentHex: '#22d3ee', unlockLevel: 1 },
  { id: 'matte_obsidian', name: 'Obsidian Carbon', desc: 'Stealth black ceramic coat.', colorHex: '#181b20', accentHex: '#2f3540', unlockLevel: 1 },
  { id: 'desert_tan', name: 'Coyote FDE', desc: 'Arid flat dark earth coating.', colorHex: '#9c8462', accentHex: '#6e5c44', unlockLevel: 1 },
  { id: 'olive_drab', name: 'Ranger Olive', desc: 'Woodland tactical drab.', colorHex: '#4b5842', accentHex: '#333d2e', unlockLevel: 1 },
  { id: 'arctic_slate', name: 'Arctic Slate', desc: 'Alpine matte winter polymer.', colorHex: '#aeb8c2', accentHex: '#54616e', unlockLevel: 1 },
  { id: 'crimson_tiger', name: 'Crimson Stripe', desc: 'High-contrast burnt red finish.', colorHex: '#7d2626', accentHex: '#27292e', unlockLevel: 1 },
  { id: 'cobalt_hex', name: 'Cobalt Steel', desc: 'Deep naval blue gunmetal.', colorHex: '#254268', accentHex: '#1b2636', unlockLevel: 1 },
  { id: 'gilded_brass', name: 'Sovereign Brass', desc: 'Brushed tactical gold trim.', colorHex: '#b38b3c', accentHex: '#202226', unlockLevel: 1 },
];

export const PERK1_OPTIONS: { id: Perk1Id; name: string; desc: string }[] = [
  { id: 'double_time', name: 'Double Time', desc: '+10% sprint speed and faster stamina recovery.' },
  { id: 'flak_jacket', name: 'Blast Shield', desc: 'Reduces explosive and launcher damage by 40%.' },
  { id: 'scavenger', name: 'Scavenger', desc: 'Start with +2 extra reserve magazines and resupply on kills.' },
  { id: 'lightweight', name: 'Lightweight', desc: '+7% base movement speed and higher jump impulse.' },
];

export const PERK2_OPTIONS: { id: Perk2Id; name: string; desc: string }[] = [
  { id: 'sleight_of_hand', name: 'Sleight of Hand', desc: 'Reload weapons 25% faster.' },
  { id: 'ghost', name: 'Specter', desc: 'Hidden from enemy minimap sweeps while moving.' },
  { id: 'quickdraw', name: 'Quickdraw', desc: 'Aim Down Sights 22% faster.' },
  { id: 'hardline', name: 'Tactician', desc: 'Faster zone capture speed (+25%) and bomb actions.' },
];

export const PERK3_OPTIONS: { id: Perk3Id; name: string; desc: string }[] = [
  { id: 'dead_silence', name: 'Silent Step', desc: 'Quieter footsteps and improved tactical strafe.' },
  { id: 'tac_mask', name: 'Battle Hardened', desc: 'Reduces flashbang and stun duration by 60%.' },
  { id: 'tracker', name: 'Recon Eye', desc: 'Wider minimap awareness and faster health regen.' },
  { id: 'steady_aim', name: 'Steady Aim', desc: 'Tightens hipfire spread by 25%.' },
];

export const LETHAL_OPTIONS: { id: LethalId; name: string; desc: string }[] = [
  { id: 'frag', name: 'M67 Frag Grenade', desc: 'Cookable fragmentation grenade with lethal blast radius.' },
  { id: 'semtex', name: 'Sticky Charge', desc: 'Timed adhesive explosive with short fuse.' },
  { id: 'thermite', name: 'Thermite Flare', desc: 'High-heat incendiary impact charge.' },
  { id: 'c4', name: 'Breach Satchel', desc: 'Heavy directional explosive pack.' },
];

export const TACTICAL_OPTIONS: { id: TacticalId; name: string; desc: string }[] = [
  { id: 'flashbang', name: 'M84 Flashbang', desc: 'Blinds nearby enemies with a blinding flash.' },
  { id: 'stun', name: 'Concussion Grenade', desc: 'Disorients and slows opposing operators.' },
  { id: 'smoke', name: 'Tactical Smoke', desc: 'Deploys a dense smoke screen to cross sightlines.' },
  { id: 'stim', name: 'Combat Stim', desc: 'Instantly restores +55 HP and clears sprint fatigue.' },
];

// 40 curated, balance-simulated weapons across 8 classes (exported by scripts/weapon_balance_sim.py)
export const WEAPON_REGISTRY: WeaponDef[] = weaponsData as WeaponDef[];

export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(
  WEAPON_REGISTRY.map((w) => [w.id, w]),
);

export const WEAPON_CLASSES: { id: WeaponClass; label: string; slotType: 'primary' | 'secondary' }[] = [
  { id: 'AR', label: 'Assault Rifles', slotType: 'primary' },
  { id: 'SMG', label: 'SMGs', slotType: 'primary' },
  { id: 'Shotgun', label: 'Shotguns', slotType: 'primary' },
  { id: 'LMG', label: 'LMGs', slotType: 'primary' },
  { id: 'Sniper', label: 'Sniper Rifles', slotType: 'primary' },
  { id: 'Marksman', label: 'Marksman', slotType: 'primary' },
  { id: 'Handgun', label: 'Handguns', slotType: 'secondary' },
  { id: 'Launcher', label: 'Launchers', slotType: 'secondary' },
];

function computeOptimalTtkMs(
  perShotTotalDamage: number,
  rpm: number,
  fireMode: WeaponDef['fireMode'],
  weaponClass: WeaponClass,
): number {
  const shotsToKill = Math.ceil(100 / Math.max(1, perShotTotalDamage));
  if (shotsToKill <= 1) return 0;
  let ms = ((shotsToKill - 1) * 60000) / rpm;
  if (fireMode === 'burst') {
    const burstDelay = weaponClass === 'Handgun' ? 75 : 65;
    ms += Math.floor((shotsToKill - 1) / 3) * burstDelay;
  }
  return Math.round(ms);
}

export function computeEffectiveWeaponStats(
  weapon: WeaponDef,
  attachments: WeaponAttachments,
  baseFov = 90,
): EffectiveWeaponStats {
  const optic = OPTIC_OPTIONS.find((o) => o.id === attachments.optic) ?? OPTIC_OPTIONS[0];
  const barrel = BARREL_OPTIONS.find((b) => b.id === (attachments.barrel ?? 'standard')) ?? BARREL_OPTIONS[0];
  const muzzle = MUZZLE_OPTIONS.find((m) => m.id === attachments.muzzle) ?? MUZZLE_OPTIONS[0];
  const grip = GRIP_OPTIONS.find((g) => g.id === attachments.grip) ?? GRIP_OPTIONS[0];
  const mag = MAG_OPTIONS.find((m) => m.id === attachments.mag) ?? MAG_OPTIONS[0];
  const rearGrip = REAR_GRIP_OPTIONS.find((r) => r.id === (attachments.rearGrip ?? 'standard')) ?? REAR_GRIP_OPTIONS[0];

  const allSlots = [optic, barrel, muzzle, grip, mag, rearGrip];

  let adsTimeMult = 1;
  let sprintToFireMult = 1;
  let recoilVerticalMult = 1;
  let recoilHorizontalMult = 1;
  let spreadMult = 1;
  let rangeMult = 1;
  let velocityMult = 1;
  let mobMult = 1;

  for (const s of allSlots) {
    if (s.adsTimeMult !== undefined) adsTimeMult *= s.adsTimeMult;
    if (s.sprintToFireMult !== undefined) sprintToFireMult *= s.sprintToFireMult;
    if (s.recoilMult !== undefined) {
      recoilVerticalMult *= s.recoilMult;
      recoilHorizontalMult *= s.recoilMult;
    }
    if (s.recoilVertMult !== undefined) recoilVerticalMult *= s.recoilVertMult;
    if (s.recoilHorizMult !== undefined) recoilHorizontalMult *= s.recoilHorizMult;
    if (s.spreadMult !== undefined) spreadMult *= s.spreadMult;
    if (s.rangeMult !== undefined) rangeMult *= s.rangeMult;
    if (s.velocityMult !== undefined) velocityMult *= s.velocityMult;
    if (s.mobilityMult !== undefined) mobMult *= s.mobilityMult;
  }

  const adsTime = Number(Math.max(0.08, weapon.adsTime * adsTimeMult).toFixed(3));
  const sprintToFireMs = Math.max(55, Math.round(weapon.sprintToFireMs * sprintToFireMult));
  const magSize = Math.max(1, Math.round(weapon.magSize * (mag.magMult ?? 1)));
  const reserveAmmo = magSize * weapon.reserveMags;
  const reloadTime = Number(Math.max(0.75, weapon.reloadTime * (mag.reloadMult ?? 1)).toFixed(2));
  const recoilVertical = Number((weapon.recoilVertical * recoilVerticalMult).toFixed(3));
  const recoilHorizontal = Number((weapon.recoilHorizontal * recoilHorizontalMult).toFixed(3));
  const hipSpread = Number((weapon.hipSpread * spreadMult).toFixed(3));
  const adsSpread = Number((weapon.adsSpread * spreadMult).toFixed(3));
  const effectiveMobility = weapon.mobility * mobMult;
  const movementSpeedMs = Number((effectiveMobility * 5.6).toFixed(2));
  const muzzleVelocity = Math.round(weapon.muzzleVelocity * velocityMult);

  const rangeFalloffStart = Number((weapon.rangeFalloffStart * rangeMult).toFixed(1));
  const rangeFalloffEnd = Number((weapon.rangeFalloffEnd * rangeMult).toFixed(1));
  const effectiveRangeM = Number((rangeFalloffStart * 0.6 + rangeFalloffEnd * 0.4).toFixed(1));

  const zoomRatio = optic.adsZoomMult ?? 1;
  const adsZoomFov = Math.max(16, Math.min(baseFov - 6, weapon.adsZoomFov * zoomRatio));

  const damageClose = Math.max(1, Math.round(weapon.damage * weapon.pellets));
  const midFalloff = (1 + weapon.minDamageRatio) * 0.5;
  const damageMid = Math.max(1, Math.round(weapon.damage * midFalloff * weapon.pellets));
  const damageLong = Math.max(1, Math.round(weapon.damage * weapon.minDamageRatio * weapon.pellets));

  const closeHeadTotal = Math.max(1, Math.round(weapon.damage * weapon.headshotMult) * weapon.pellets);
  const ttkMs = computeOptimalTtkMs(damageClose, weapon.rpm, weapon.fireMode, weapon.weaponClass);
  const ttkHeadMs = computeOptimalTtkMs(closeHeadTotal, weapon.rpm, weapon.fireMode, weapon.weaponClass);

  const damageBar = Math.min(100, Math.round(weapon.pellets > 1 ? damageClose * 0.68 : weapon.damage * 0.92));
  const rangeBar = Math.min(100, Math.round((rangeFalloffEnd / 145) * 100));
  const accuracyBar = Math.min(100, Math.max(18, Math.round(100 - adsSpread * 18 - recoilHorizontal * 14)));
  const controlBar = Math.min(100, Math.max(18, Math.round(100 - recoilVertical * 15)));
  const mobilityBar = Math.min(100, Math.max(20, Math.round(effectiveMobility * 92)));
  const handlingBar = Math.min(100, Math.max(20, Math.round(100 - adsTime * 155)));

  return {
    damage: weapon.damage,
    damageClose,
    damageMid,
    damageLong,
    rpm: weapon.rpm,
    range: rangeBar,
    accuracy: accuracyBar,
    control: controlBar,
    mobility: mobilityBar,
    handling: handlingBar,
    magSize,
    reserveAmmo,
    reloadTime,
    adsTime,
    sprintToFireMs,
    movementSpeedMs,
    muzzleVelocity,
    effectiveRangeM,
    rangeFalloffStart,
    rangeFalloffEnd,
    minDamageRatio: weapon.minDamageRatio,
    headshotMult: weapon.headshotMult,
    pellets: weapon.pellets,
    adsZoomFov,
    recoilVertical,
    recoilHorizontal,
    recoilVerticalMult: Number(recoilVerticalMult.toFixed(4)),
    recoilHorizontalMult: Number(recoilHorizontalMult.toFixed(4)),
    hipSpread,
    adsSpread,
    suppressed: Boolean(muzzle.suppressed),
    ttkMs,
    ttkHeadMs,
    dpsClose: weapon.dpsClose,
  };
}

export const DEFAULT_ATTACHMENTS: WeaponAttachments = {
  optic: 'red_dot',
  barrel: 'standard',
  muzzle: 'standard',
  grip: 'angled',
  mag: 'standard',
  rearGrip: 'standard',
  camo: 'factory',
};

export const DEFAULT_SECONDARY_ATTACHMENTS: WeaponAttachments = {
  optic: 'iron',
  barrel: 'standard',
  muzzle: 'standard',
  grip: 'none',
  mag: 'standard',
  rearGrip: 'standard',
  camo: 'factory',
};

export const DEFAULT_LOADOUTS: LoadoutSlot[] = [
  {
    id: 'slot-1',
    name: 'Assault Vanguard',
    operatorId: 'vanguard_breacher',
    primaryId: 'ar_vx4',
    primaryAttachments: {
      optic: 'red_dot',
      barrel: 'standard',
      muzzle: 'compensator',
      grip: 'angled',
      mag: 'extended',
      rearGrip: 'standard',
      camo: 'matte_obsidian',
    },
    secondaryId: 'hg_jw3_combat',
    secondaryAttachments: { ...DEFAULT_SECONDARY_ATTACHMENTS },
    perk1: 'double_time',
    perk2: 'sleight_of_hand',
    perk3: 'dead_silence',
    lethal: 'frag',
    tactical: 'flashbang',
  },
  {
    id: 'slot-2',
    name: 'CQB Breacher',
    operatorId: 'shadow_infiltrator',
    primaryId: 'smg_vector_k',
    primaryAttachments: {
      optic: 'holo',
      barrel: 'standard',
      muzzle: 'suppressor',
      grip: 'stubby',
      mag: 'fast_mag',
      rearGrip: 'standard',
      camo: 'cobalt_hex',
    },
    secondaryId: 'hg_jw3_combat',
    secondaryAttachments: { ...DEFAULT_SECONDARY_ATTACHMENTS, mag: 'extended' },
    perk1: 'lightweight',
    perk2: 'quickdraw',
    perk3: 'steady_aim',
    lethal: 'semtex',
    tactical: 'stim',
  },
  {
    id: 'slot-3',
    name: 'Overwatch Recon',
    operatorId: 'spector_recon',
    primaryId: 'ar_scarab_h',
    primaryAttachments: {
      optic: 'sniper_8x',
      barrel: 'standard',
      muzzle: 'heavy_brake',
      grip: 'bipod',
      mag: 'fast_mag',
      rearGrip: 'standard',
      camo: 'arctic_slate',
    },
    secondaryId: 'hg_jw3_combat',
    secondaryAttachments: { ...DEFAULT_SECONDARY_ATTACHMENTS, camo: 'gilded_brass' },
    perk1: 'scavenger',
    perk2: 'ghost',
    perk3: 'tracker',
    lethal: 'c4',
    tactical: 'smoke',
  },
  {
    id: 'slot-4',
    name: 'Heavy Anchor',
    operatorId: 'ironclad_heavy',
    primaryId: 'lmg_m134',
    primaryAttachments: {
      optic: 'acog',
      barrel: 'standard',
      muzzle: 'compensator',
      grip: 'vertical',
      mag: 'standard',
      rearGrip: 'standard',
      camo: 'olive_drab',
    },
    secondaryId: 'hg_jw3_combat',
    secondaryAttachments: { ...DEFAULT_SECONDARY_ATTACHMENTS },
    perk1: 'flak_jacket',
    perk2: 'hardline',
    perk3: 'tac_mask',
    lethal: 'thermite',
    tactical: 'stun',
  },
  {
    id: 'slot-5',
    name: 'Killbox Sweeper',
    operatorId: 'stitch_medic',
    primaryId: 'sp_plasma_rifle',
    primaryAttachments: {
      optic: 'red_dot',
      barrel: 'standard',
      muzzle: 'flash_hider',
      grip: 'stubby',
      mag: 'extended',
      rearGrip: 'standard',
      camo: 'crimson_tiger',
    },
    secondaryId: 'hg_jw3_combat',
    secondaryAttachments: { ...DEFAULT_SECONDARY_ATTACHMENTS },
    perk1: 'double_time',
    perk2: 'sleight_of_hand',
    perk3: 'steady_aim',
    lethal: 'frag',
    tactical: 'flashbang',
  },
];
