import {
  CamoId,
  EffectiveWeaponStats,
  FireMode,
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
  TacticalId,
  WeaponAttachments,
  WeaponClass,
  WeaponDef,
  WeaponGeometryProfile,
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
  recoilMult?: number;
  spreadMult?: number;
  rangeMult?: number;
  magMult?: number;
  reloadMult?: number;
  mobilityMult?: number;
  suppressed?: boolean;
  colorHex?: string;
  accentHex?: string;
}

export const OPTIC_OPTIONS: AttachmentOption<OpticId>[] = [
  { id: 'iron', name: 'Iron Sights', desc: 'Fastest ADS speed with open sightline.', adsZoomMult: 1.0, adsTimeMult: 0.94 },
  { id: 'red_dot', name: 'Reflex Micro-Dot', desc: 'Crisp 1.25x tactical reflex sight.', adsZoomMult: 0.9, adsTimeMult: 1.0, spreadMult: 0.92 },
  { id: 'holo', name: 'EOT-X Holographic', desc: 'Wide reticle window for close-to-mid tracking.', adsZoomMult: 0.85, adsTimeMult: 1.04, spreadMult: 0.88 },
  { id: 'acog', name: 'Valkyrie 3.5x Optic', desc: 'Mid-range magnified combat scope.', adsZoomMult: 0.62, adsTimeMult: 1.15, rangeMult: 1.15, spreadMult: 0.82 },
  { id: 'sniper_8x', name: 'Longshot 8x Variable', desc: 'High-magnification precision scope.', adsZoomMult: 0.34, adsTimeMult: 1.25, rangeMult: 1.25, spreadMult: 0.7 },
  { id: 'thermal', name: 'IR-NV Tactical Optic', desc: 'High-contrast thermal target acquisition.', adsZoomMult: 0.58, adsTimeMult: 1.22, rangeMult: 1.12, spreadMult: 0.8 },
];

export const MUZZLE_OPTIONS: AttachmentOption<MuzzleId>[] = [
  { id: 'standard', name: 'Standard Birdcage', desc: 'Balanced factory flash suppressor.' },
  { id: 'suppressor', name: 'Whisper Tactical Suppressor', desc: 'Reduces audio signature and hides minimap pings.', suppressed: true, rangeMult: 0.92, recoilMult: 0.93, adsTimeMult: 1.06 },
  { id: 'compensator', name: 'Tri-Port Compensator', desc: 'Significantly tames vertical muzzle climb.', recoilMult: 0.82, adsTimeMult: 1.04 },
  { id: 'flash_hider', name: 'Vortex Flash Hider', desc: 'Eliminates muzzle flash and tightens hip spread.', spreadMult: 0.88, recoilMult: 0.94 },
  { id: 'heavy_brake', name: 'Titan Muzzle Brake', desc: 'Max recoil stabilization and range extension.', recoilMult: 0.78, rangeMult: 1.12, mobilityMult: 0.96, adsTimeMult: 1.1 },
];

export const GRIP_OPTIONS: AttachmentOption<GripId>[] = [
  { id: 'none', name: 'Factory Rail', desc: 'Unmodified handguard balance.' },
  { id: 'angled', name: 'Angled Foregrip', desc: 'Faster ADS snap and improved horizontal stability.', adsTimeMult: 0.88, recoilMult: 0.94 },
  { id: 'vertical', name: 'Vertical Combat Grip', desc: 'Strong vertical recoil control during sustained fire.', recoilMult: 0.84, adsTimeMult: 1.05 },
  { id: 'stubby', name: 'CQB Stubby Grip', desc: 'Tightens hipfire spread and boost sprint agility.', spreadMult: 0.84, mobilityMult: 1.03 },
  { id: 'bipod', name: 'Tactical Heavy Bipod', desc: 'Superior stability when crouched or holding lanes.', recoilMult: 0.76, mobilityMult: 0.94, adsTimeMult: 1.1 },
];

export const MAG_OPTIONS: AttachmentOption<MagId>[] = [
  { id: 'standard', name: 'Standard Issue Mag', desc: 'Factory capacity and reload balance.' },
  { id: 'extended', name: 'Extended 1.4x Mag', desc: '40% larger magazine capacity.', magMult: 1.4, reloadMult: 1.12, mobilityMult: 0.97 },
  { id: 'fast_mag', name: 'Dual-Pull Fast Mag', desc: '25% faster tactical reloads.', reloadMult: 0.75, adsTimeMult: 0.98 },
  { id: 'drum', name: 'High-Cap Drum', desc: '85% more ammo per mag at mobility cost.', magMult: 1.85, reloadMult: 1.32, mobilityMult: 0.92, adsTimeMult: 1.12 },
];

export const CAMO_OPTIONS: AttachmentOption<CamoId>[] = [
  { id: 'factory', name: 'Factory Matte', desc: 'Standard military anodized finish.', colorHex: '', accentHex: '' },
  { id: 'matte_obsidian', name: 'Obsidian Carbon', desc: 'Stealth black ceramic coat.', colorHex: '#181b20', accentHex: '#2f3540' },
  { id: 'desert_tan', name: 'Coyote FDE', desc: 'Arid flat dark earth coating.', colorHex: '#9c8462', accentHex: '#6e5c44' },
  { id: 'olive_drab', name: 'Ranger Olive', desc: 'Woodland tactical drab.', colorHex: '#4b5842', accentHex: '#333d2e' },
  { id: 'arctic_slate', name: 'Arctic Slate', desc: 'Alpine matte winter polymer.', colorHex: '#aeb8c2', accentHex: '#54616e' },
  { id: 'crimson_tiger', name: 'Crimson Stripe', desc: 'High-contrast burnt red finish.', colorHex: '#7d2626', accentHex: '#27292e' },
  { id: 'cobalt_hex', name: 'Cobalt Steel', desc: 'Deep naval blue gunmetal.', colorHex: '#254268', accentHex: '#1b2636' },
  { id: 'gilded_brass', name: 'Sovereign Brass', desc: 'Brushed tactical gold trim.', colorHex: '#b38b3c', accentHex: '#202226' },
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

interface RawWeaponSeed {
  id: string;
  name: string;
  cls: WeaponClass;
  mode: FireMode;
  dmg: number;
  rpm: number;
  mag: number;
  rel: number;
  ads: number;
  recV: number;
  recH: number;
  mob: number;
  rng: [number, number];
  desc: string;
  col: string;
  acc: string;
  stock?: WeaponGeometryProfile['stockStyle'];
  magStyle?: WeaponGeometryProfile['magStyle'];
  hand?: WeaponGeometryProfile['handguardStyle'];
  bLen?: number;
  pellets?: number;
  blast?: number;
}

// 100 unique original weapons across 8 classes:
// 20 AR, 18 SMG, 10 Shotgun, 10 LMG, 12 Sniper, 10 Marksman, 14 Handgun, 6 Launcher = 100 total
const RAW_WEAPONS: RawWeaponSeed[] = [
  // ================= ASSAULT RIFLES (20) =================
  { id: 'ar_vx4', name: 'VX-4 Carbine', cls: 'AR', mode: 'auto', dmg: 31, rpm: 760, mag: 30, rel: 2.0, ads: 0.22, recV: 1.15, recH: 0.45, mob: 0.94, rng: [26, 56], desc: 'Versatile modular 5.56 carbine trusted across every engagement range.', col: '#2a2e35', acc: '#444b54', stock: 'tactical', magStyle: 'curved', hand: 'rail' },
  { id: 'ar_kestrel47', name: 'Kestrel-47', cls: 'AR', mode: 'auto', dmg: 39, rpm: 600, mag: 30, rel: 2.35, ads: 0.25, recV: 1.65, recH: 0.65, mob: 0.91, rng: [30, 62], desc: 'Hard-hitting 7.62 rifle with punishing stopping power and distinct kick.', col: '#3a342e', acc: '#7a5233', stock: 'solid', magStyle: 'curved', hand: 'wood' },
  { id: 'ar_scarab_h', name: 'Scarab-H', cls: 'AR', mode: 'auto', dmg: 41, rpm: 575, mag: 24, rel: 2.25, ads: 0.26, recV: 1.5, recH: 0.5, mob: 0.9, rng: [34, 68], desc: 'Heavy battle rifle boasting crisp 3-shot elimination potential.', col: '#8d7a5e', acc: '#3c3832', stock: 'solid', magStyle: 'straight', hand: 'rail' },
  { id: 'ar_acr_vanguard', name: 'Aegis CR-9', cls: 'AR', mode: 'auto', dmg: 29, rpm: 730, mag: 30, rel: 1.95, ads: 0.21, recV: 0.8, recH: 0.28, mob: 0.95, rng: [30, 60], desc: 'Laser-accurate adaptive combat rifle with minimal recoil drift.', col: '#4a4e54', acc: '#2b2e33', stock: 'tactical', magStyle: 'curved', hand: 'sleek' },
  { id: 'ar_valkyrie_b', name: 'Valkyrie F1', cls: 'AR', mode: 'burst', dmg: 36, rpm: 920, mag: 30, rel: 2.1, ads: 0.22, recV: 1.1, recH: 0.35, mob: 0.95, rng: [28, 58], desc: 'High-tempo 3-round bullpup capable of blistering one-burst takedowns.', col: '#2b3038', acc: '#586270', stock: 'bullpup', magStyle: 'straight', hand: 'sleek' },
  { id: 'ar_tarantula', name: 'Tarantula-21', cls: 'AR', mode: 'auto', dmg: 32, rpm: 810, mag: 30, rel: 2.15, ads: 0.21, recV: 1.35, recH: 0.58, mob: 0.96, rng: [24, 50], desc: 'Compact bullpup assault rifle built for aggressive flanking.', col: '#3c4239', acc: '#242722', stock: 'bullpup', magStyle: 'curved', hand: 'sleek' },
  { id: 'ar_m16_legacy', name: 'Sovereign A4', cls: 'AR', mode: 'burst', dmg: 38, rpm: 880, mag: 30, rel: 2.1, ads: 0.23, recV: 1.05, recH: 0.3, mob: 0.93, rng: [34, 66], desc: 'Precision 3-round burst rifle with exceptional mid-lane accuracy.', col: '#25282e', acc: '#3c414a', stock: 'solid', magStyle: 'straight', hand: 'vented' },
  { id: 'ar_galil_apex', name: 'Kodiak-556', cls: 'AR', mode: 'auto', dmg: 35, rpm: 680, mag: 35, rel: 2.3, ads: 0.24, recV: 1.3, recH: 0.48, mob: 0.92, rng: [28, 60], desc: 'Rugged 35-round assault rifle balanced for sustained skirmishes.', col: '#2c3138', acc: '#4f565f', stock: 'skeleton', magStyle: 'curved', hand: 'vented' },
  { id: 'ar_an94_hyper', name: 'Volga-94', cls: 'AR', mode: 'auto', dmg: 34, rpm: 670, mag: 30, rel: 2.15, ads: 0.23, recV: 1.1, recH: 0.42, mob: 0.93, rng: [30, 62], desc: 'Cantilevered-magazine rifle prized for crisp initial shot grouping.', col: '#30343a', acc: '#4a423a', stock: 'folded', magStyle: 'curved', hand: 'sleek' },
  { id: 'ar_honey_s', name: 'Specter .300', cls: 'AR', mode: 'auto', dmg: 31, rpm: 820, mag: 30, rel: 1.85, ads: 0.19, recV: 1.15, recH: 0.45, mob: 0.97, rng: [22, 46], desc: 'Short-barreled subsonic carbine built for fast close-quarters sweeps.', col: '#4a473f', acc: '#28292c', stock: 'tactical', magStyle: 'curved', hand: 'rail', bLen: 0.24 },
  { id: 'ar_g36_k', name: 'Rhein-36C', cls: 'AR', mode: 'auto', dmg: 30, rpm: 750, mag: 30, rel: 2.0, ads: 0.21, recV: 1.05, recH: 0.4, mob: 0.94, rng: [28, 56], desc: 'Polymer-framed carbine with elevated carry rail and smooth handling.', col: '#2b2e33', acc: '#4a5059', stock: 'skeleton', magStyle: 'straight', hand: 'vented' },
  { id: 'ar_aug_a3', name: 'Alpen-A3', cls: 'AR', mode: 'auto', dmg: 33, rpm: 710, mag: 30, rel: 2.1, ads: 0.22, recV: 1.0, recH: 0.38, mob: 0.95, rng: [30, 60], desc: 'High-velocity bullpup rifle with integrated ergonomic balance.', col: '#4f5946', acc: '#292c27', stock: 'bullpup', magStyle: 'curved', hand: 'sleek' },
  { id: 'ar_fal_osw', name: 'Monarch-762', cls: 'AR', mode: 'semi', dmg: 49, rpm: 460, mag: 20, rel: 2.2, ads: 0.24, recV: 1.85, recH: 0.4, mob: 0.92, rng: [36, 74], desc: 'Semi-automatic heavy rifle capable of devastating two-shot headshots.', col: '#2f3237', acc: '#555b63', stock: 'solid', magStyle: 'straight', hand: 'vented' },
  { id: 'ar_asval_q', name: 'Wraith-9x39', cls: 'AR', mode: 'auto', dmg: 33, rpm: 870, mag: 25, rel: 2.05, ads: 0.2, recV: 1.4, recH: 0.52, mob: 0.96, rng: [20, 44], desc: 'Rapid-fire covert assault rifle shredding targets at close range.', col: '#23262b', acc: '#3a3f47', stock: 'skeleton', magStyle: 'curved', hand: 'sleek' },
  { id: 'ar_kilo_m', name: 'Kilowatt-141', cls: 'AR', mode: 'auto', dmg: 30, rpm: 755, mag: 30, rel: 2.05, ads: 0.22, recV: 0.95, recH: 0.35, mob: 0.94, rng: [28, 58], desc: 'Dependable full-auto rifle with smooth recoil progression.', col: '#31363d', acc: '#596370', stock: 'tactical', magStyle: 'curved', hand: 'rail' },
  { id: 'ar_grau_55', name: 'Helvetia-556', cls: 'AR', mode: 'auto', dmg: 29, rpm: 740, mag: 30, rel: 1.95, ads: 0.2, recV: 0.82, recH: 0.3, mob: 0.96, rng: [32, 64], desc: 'Ultra-clean iron sights and long-lane laser precision.', col: '#3a3d42', acc: '#6b7078', stock: 'skeleton', magStyle: 'curved', hand: 'vented' },
  { id: 'ar_m13_sig', name: 'Viper-MCX', cls: 'AR', mode: 'auto', dmg: 27, rpm: 890, mag: 30, rel: 1.95, ads: 0.21, recV: 0.92, recH: 0.42, mob: 0.95, rng: [26, 56], desc: 'High-RPM short-stroke piston rifle with high headshot multiplier.', col: '#272a30', acc: '#535861', stock: 'skeleton', magStyle: 'curved', hand: 'rail' },
  { id: 'ar_fara_83', name: 'Pampa-83', cls: 'AR', mode: 'auto', dmg: 32, rpm: 785, mag: 30, rel: 2.2, ads: 0.23, recV: 1.22, recH: 0.46, mob: 0.93, rng: [28, 58], desc: 'Heavy-duty export carbine with brisk fire rate and crisp handling.', col: '#3c403c', acc: '#666b62', stock: 'folded', magStyle: 'curved', hand: 'vented' },
  { id: 'ar_oden_12', name: 'Colossus-12.7', cls: 'AR', mode: 'auto', dmg: 48, rpm: 440, mag: 20, rel: 2.55, ads: 0.29, recV: 2.1, recH: 0.55, mob: 0.87, rng: [36, 72], desc: 'Massive subsonic bullpup firing thunderous heavy rounds.', col: '#36322f', acc: '#5e564d', stock: 'bullpup', magStyle: 'straight', hand: 'heavy' },
  { id: 'ar_xm4_tac', name: 'Commando-X4', cls: 'AR', mode: 'auto', dmg: 31, rpm: 735, mag: 30, rel: 2.0, ads: 0.21, recV: 1.12, recH: 0.44, mob: 0.95, rng: [26, 55], desc: 'Classic compact tactical carbine built for fast objective pushes.', col: '#282c32', acc: '#484f59', stock: 'tactical', magStyle: 'curved', hand: 'vented' },

  // ================= SMGs (18) =================
  { id: 'smg_mp5_k', name: 'Vektor-5', cls: 'SMG', mode: 'auto', dmg: 31, rpm: 800, mag: 30, rel: 1.75, ads: 0.17, recV: 0.95, recH: 0.45, mob: 1.02, rng: [14, 34], desc: 'Iconic roller-delayed 9mm submachine gun dominating close lanes.', col: '#22252b', acc: '#414752', stock: 'tactical', magStyle: 'curved', hand: 'sleek', bLen: 0.18 },
  { id: 'smg_ump45', name: 'Bison-45', cls: 'SMG', mode: 'auto', dmg: 36, rpm: 640, mag: 25, rel: 1.85, ads: 0.18, recV: 1.05, recH: 0.36, mob: 1.0, rng: [20, 44], desc: 'Heavy .45 ACP SMG with remarkable mid-range damage retention.', col: '#292c32', acc: '#4a5059', stock: 'folded', magStyle: 'straight', hand: 'rail', bLen: 0.2 },
  { id: 'smg_p90_pdw', name: 'Trident-90', cls: 'SMG', mode: 'auto', dmg: 25, rpm: 920, mag: 50, rel: 2.15, ads: 0.18, recV: 0.9, recH: 0.42, mob: 1.02, rng: [16, 38], desc: 'High-capacity bullpup PDW built for non-stop room clearing.', col: '#2f333a', acc: '#555c66', stock: 'bullpup', magStyle: 'straight', hand: 'sleek', bLen: 0.16 },
  { id: 'smg_vector_k', name: 'Fennec-45', cls: 'SMG', mode: 'auto', dmg: 24, rpm: 1090, mag: 28, rel: 1.9, ads: 0.16, recV: 1.15, recH: 0.55, mob: 1.03, rng: [12, 28], desc: 'Blistering 1090 RPM close-range shredder with recoilless recoil path.', col: '#343840', acc: '#c28b38', stock: 'folded', magStyle: 'straight', hand: 'sleek', bLen: 0.15 },
  { id: 'smg_mp7_pdw', name: 'Hornet-7', cls: 'SMG', mode: 'auto', dmg: 26, rpm: 940, mag: 40, rel: 1.85, ads: 0.16, recV: 0.88, recH: 0.38, mob: 1.03, rng: [16, 36], desc: 'High-velocity 4.6mm PDW with razor-tight hipfire and low kick.', col: '#2b2e34', acc: '#4d5460', stock: 'skeleton', magStyle: 'pistol', hand: 'rail', bLen: 0.16 },
  { id: 'smg_ak74u', name: 'Kestrel-74U', cls: 'SMG', mode: 'auto', dmg: 35, rpm: 700, mag: 30, rel: 1.95, ads: 0.19, recV: 1.35, recH: 0.5, mob: 0.99, rng: [18, 40], desc: 'Hybrid carbine-SMG delivering rifle punch in compact quarters.', col: '#3b332d', acc: '#785032', stock: 'folded', magStyle: 'curved', hand: 'wood', bLen: 0.2 },
  { id: 'smg_bizon_pp', name: 'Helix-64', cls: 'SMG', mode: 'auto', dmg: 29, rpm: 710, mag: 64, rel: 2.35, ads: 0.2, recV: 1.0, recH: 0.44, mob: 0.99, rng: [16, 36], desc: 'Helical-magazine SMG offering relentless suppression without reloading.', col: '#2c3036', acc: '#50565f', stock: 'folded', magStyle: 'tube', hand: 'sleek', bLen: 0.19 },
  { id: 'smg_mac10', name: 'Mamba-10', cls: 'SMG', mode: 'auto', dmg: 24, rpm: 1050, mag: 32, rel: 1.8, ads: 0.15, recV: 1.3, recH: 0.65, mob: 1.05, rng: [11, 26], desc: 'Ultra-compact machine pistol with frantic fire rate and elite sprint speed.', col: '#25272b', acc: '#464a52', stock: 'skeleton', magStyle: 'pistol', hand: 'sleek', bLen: 0.13 },
  { id: 'smg_scorpion', name: 'Stinger-Evo', cls: 'SMG', mode: 'auto', dmg: 25, rpm: 1020, mag: 32, rel: 1.85, ads: 0.16, recV: 1.2, recH: 0.58, mob: 1.03, rng: [13, 30], desc: 'Rapid-cycling modern polymer SMG built for hyper-aggressive play.', col: '#30343c', acc: '#586170', stock: 'folded', magStyle: 'curved', hand: 'rail', bLen: 0.17 },
  { id: 'smg_pdw57', name: 'Corsair-57', cls: 'SMG', mode: 'auto', dmg: 29, rpm: 770, mag: 45, rel: 2.0, ads: 0.18, recV: 1.02, recH: 0.48, mob: 1.01, rng: [16, 36], desc: 'Balanced 45-round tactical SMG tailored for multi-kill streaks.', col: '#2d323b', acc: '#4f5866', stock: 'bullpup', magStyle: 'straight', hand: 'sleek', bLen: 0.18 },
  { id: 'smg_msmc', name: 'Dagger-CQB', cls: 'SMG', mode: 'auto', dmg: 33, rpm: 750, mag: 30, rel: 1.75, ads: 0.16, recV: 1.25, recH: 0.55, mob: 1.03, rng: [15, 34], desc: 'Snappy close-quarters SMG famed for fast strafe speed and punch.', col: '#3a3e45', acc: '#222529', stock: 'skeleton', magStyle: 'pistol', hand: 'sleek', bLen: 0.16 },
  { id: 'smg_ppsh', name: 'Tundra-41', cls: 'SMG', mode: 'auto', dmg: 26, rpm: 910, mag: 55, rel: 2.35, ads: 0.19, recV: 1.25, recH: 0.58, mob: 1.0, rng: [14, 34], desc: 'Classic high-RPM drum SMG engineered to overwhelm objectives.', col: '#4a3d33', acc: '#2a2c30', stock: 'solid', magStyle: 'drum', hand: 'vented', bLen: 0.2 },
  { id: 'smg_uzi_pro', name: 'Jackal-9', cls: 'SMG', mode: 'auto', dmg: 35, rpm: 620, mag: 32, rel: 1.85, ads: 0.17, recV: 0.95, recH: 0.4, mob: 1.04, rng: [18, 42], desc: 'Controllable open-bolt SMG with strong damage per bullet.', col: '#2c2f34', acc: '#50545c', stock: 'folded', magStyle: 'pistol', hand: 'sleek', bLen: 0.17 },
  { id: 'smg_mp9_tac', name: 'Wasp-9', cls: 'SMG', mode: 'auto', dmg: 27, rpm: 890, mag: 30, rel: 1.65, ads: 0.15, recV: 1.05, recH: 0.48, mob: 1.04, rng: [13, 30], desc: 'Featherweight tactical machine pistol with instant ADS snap.', col: '#383d42', acc: '#606870', stock: 'folded', magStyle: 'pistol', hand: 'sleek', bLen: 0.14 },
  { id: 'smg_chicom', name: 'Lynx-Q3', cls: 'SMG', mode: 'burst', dmg: 32, rpm: 960, mag: 36, rel: 1.75, ads: 0.16, recV: 0.85, recH: 0.3, mob: 1.02, rng: [18, 40], desc: 'Crisp 3-round burst bullpup SMG with near-zero burst delay.', col: '#343a36', acc: '#59635c', stock: 'bullpup', magStyle: 'curved', hand: 'sleek', bLen: 0.17 },
  { id: 'smg_cx9', name: 'Cyclone-9', cls: 'SMG', mode: 'auto', dmg: 26, rpm: 960, mag: 30, rel: 1.8, ads: 0.16, recV: 1.02, recH: 0.44, mob: 1.03, rng: [15, 34], desc: 'Precision tactical SMG excelling at tight corner duels.', col: '#282c33', acc: '#586273', stock: 'skeleton', magStyle: 'curved', hand: 'rail', bLen: 0.17 },
  { id: 'smg_iso_45', name: 'Phantom-45', cls: 'SMG', mode: 'auto', dmg: 32, rpm: 820, mag: 28, rel: 1.8, ads: 0.17, recV: 1.1, recH: 0.42, mob: 1.02, rng: [16, 36], desc: 'High-impact .45 tactical SMG built for sudden ambush bursts.', col: '#35383d', acc: '#707680', stock: 'tactical', magStyle: 'straight', hand: 'rail', bLen: 0.18 },
  { id: 'smg_striker', name: 'Vanguard-45', cls: 'SMG', mode: 'auto', dmg: 34, rpm: 675, mag: 30, rel: 1.9, ads: 0.18, recV: 0.96, recH: 0.36, mob: 1.01, rng: [21, 45], desc: 'Long-reaching heavy SMG bridging the gap into assault rifle ranges.', col: '#2d3138', acc: '#8c6d42', stock: 'tactical', magStyle: 'straight', hand: 'rail', bLen: 0.2 },

  // ================= SHOTGUNS (10) =================
  { id: 'sg_rem870', name: 'Breacher-870', cls: 'Shotgun', mode: 'pump', dmg: 19, rpm: 82, mag: 8, rel: 2.5, ads: 0.22, recV: 3.4, recH: 0.8, mob: 0.98, rng: [8, 20], desc: 'Devastating 12-gauge pump-action capable of crisp one-shot kills up close.', col: '#282b30', acc: '#6b4d36', stock: 'solid', magStyle: 'tube', hand: 'wood', bLen: 0.34, pellets: 8 },
  { id: 'sg_spas12', name: 'Viper-12', cls: 'Shotgun', mode: 'pump', dmg: 20, rpm: 92, mag: 8, rel: 2.6, ads: 0.23, recV: 3.2, recH: 0.75, mob: 0.97, rng: [9, 21], desc: 'Heavy tactical combat shotgun with iconic ventilated heat shield.', col: '#24272c', acc: '#4a505a', stock: 'folded', magStyle: 'tube', hand: 'vented', bLen: 0.34, pellets: 8 },
  { id: 'sg_aa12', name: 'Cyclone-12A', cls: 'Shotgun', mode: 'auto', dmg: 12, rpm: 280, mag: 12, rel: 2.7, ads: 0.25, recV: 2.3, recH: 0.9, mob: 0.93, rng: [7, 16], desc: 'Full-auto drum-fed room sweeper that saturates corridors in buckshot.', col: '#31353c', acc: '#505763', stock: 'solid', magStyle: 'drum', hand: 'heavy', bLen: 0.28, pellets: 6 },
  { id: 'sg_db725', name: 'Sovereign-725', cls: 'Shotgun', mode: 'semi', dmg: 23, rpm: 210, mag: 2, rel: 1.8, ads: 0.2, recV: 4.0, recH: 0.6, mob: 0.99, rng: [11, 24], desc: 'Over-under double-barrel shotgun with terrifying tight-choke lethality.', col: '#3d3128', acc: '#5a5f66', stock: 'solid', magStyle: 'tube', hand: 'wood', bLen: 0.4, pellets: 8 },
  { id: 'sg_m1014', name: 'Rampart-M4', cls: 'Shotgun', mode: 'semi', dmg: 15, rpm: 200, mag: 7, rel: 2.4, ads: 0.22, recV: 2.6, recH: 0.85, mob: 0.96, rng: [8, 18], desc: 'Reliable semi-automatic tactical shotgun for rapid follow-up shots.', col: '#2b2e33', acc: '#4f555e', stock: 'tactical', magStyle: 'tube', hand: 'rail', bLen: 0.32, pellets: 7 },
  { id: 'sg_ksg', name: 'Slugger-KS', cls: 'Shotgun', mode: 'pump', dmg: 92, rpm: 76, mag: 10, rel: 2.6, ads: 0.23, recV: 3.1, recH: 0.35, mob: 0.97, rng: [16, 34], desc: 'Precision single-slug bullpup shotgun rewarding clean chest and head shots.', col: '#2a2e36', acc: '#5e6673', stock: 'bullpup', magStyle: 'tube', hand: 'rail', bLen: 0.28, pellets: 1 },
  { id: 'sg_origin12', name: 'Harrier-12', cls: 'Shotgun', mode: 'semi', dmg: 13, rpm: 260, mag: 10, rel: 2.3, ads: 0.23, recV: 2.4, recH: 0.95, mob: 0.95, rng: [7, 17], desc: 'Box-magazine semi-auto shotgun built for fast reloads in tight boxes.', col: '#34383f', acc: '#616875', stock: 'tactical', magStyle: 'box', hand: 'rail', bLen: 0.28, pellets: 7 },
  { id: 'sg_r90', name: 'Twin-R9', cls: 'Shotgun', mode: 'semi', dmg: 18, rpm: 165, mag: 12, rel: 2.65, ads: 0.23, recV: 2.8, recH: 0.78, mob: 0.96, rng: [8, 19], desc: 'Dual-tube pump hybrid delivering rapid two-blast volleys.', col: '#2d3138', acc: '#70604c', stock: 'bullpup', magStyle: 'tube', hand: 'heavy', bLen: 0.3, pellets: 8 },
  { id: 'sg_striker12', name: 'Revolver-12', cls: 'Shotgun', mode: 'semi', dmg: 14, rpm: 230, mag: 12, rel: 2.8, ads: 0.24, recV: 2.5, recH: 0.88, mob: 0.94, rng: [7, 18], desc: 'Rotary-cylinder tactical shotgun with 12 shells on tap.', col: '#2a2c31', acc: '#4e525c', stock: 'folded', magStyle: 'drum', hand: 'vented', bLen: 0.28, pellets: 7 },
  { id: 'sg_model680', name: 'Warden-680', cls: 'Shotgun', mode: 'pump', dmg: 21, rpm: 78, mag: 8, rel: 2.45, ads: 0.22, recV: 3.5, recH: 0.72, mob: 0.97, rng: [10, 22], desc: 'Heavy-barrel tactical pump with tight pellet grouping.', col: '#26292e', acc: '#50565f', stock: 'tactical', magStyle: 'tube', hand: 'rail', bLen: 0.36, pellets: 8 },

  // ================= LMGs (10) =================
  { id: 'lmg_m249', name: 'Bastion-249', cls: 'LMG', mode: 'auto', dmg: 31, rpm: 800, mag: 100, rel: 3.8, ads: 0.34, recV: 1.25, recH: 0.58, mob: 0.84, rng: [32, 68], desc: 'Belt-fed squad automatic weapon built for relentless lane suppression.', col: '#2d3136', acc: '#4a5443', stock: 'tactical', magStyle: 'box', hand: 'heavy', bLen: 0.38 },
  { id: 'lmg_pkm', name: 'Ural-PK', cls: 'LMG', mode: 'auto', dmg: 37, rpm: 720, mag: 100, rel: 4.1, ads: 0.36, recV: 1.45, recH: 0.52, mob: 0.82, rng: [36, 76], desc: 'Heavy 7.62 general-purpose machine gun with brutal sustained TTK.', col: '#33363b', acc: '#6b4d36', stock: 'solid', magStyle: 'box', hand: 'heavy', bLen: 0.42 },
  { id: 'lmg_rpd', name: 'Vanguard-RPD', cls: 'LMG', mode: 'auto', dmg: 35, rpm: 675, mag: 75, rel: 3.5, ads: 0.32, recV: 1.25, recH: 0.48, mob: 0.85, rng: [34, 70], desc: 'Drum-fed classic LMG combining steady handling and high stopping power.', col: '#383430', acc: '#705035', stock: 'solid', magStyle: 'drum', hand: 'wood', bLen: 0.38 },
  { id: 'lmg_mg42', name: 'Tempest-42', cls: 'LMG', mode: 'auto', dmg: 27, rpm: 1000, mag: 100, rel: 4.0, ads: 0.36, recV: 1.45, recH: 0.72, mob: 0.82, rng: [30, 64], desc: 'Blistering 1000 RPM buzzsaw machine gun melting chokepoints.', col: '#272a2f', acc: '#525760', stock: 'solid', magStyle: 'drum', hand: 'vented', bLen: 0.42 },
  { id: 'lmg_holger', name: 'Rhein-26', cls: 'LMG', mode: 'auto', dmg: 30, rpm: 740, mag: 75, rel: 2.75, ads: 0.28, recV: 1.05, recH: 0.42, mob: 0.89, rng: [30, 62], desc: 'Agile drum-fed light support rifle handling almost like an AR.', col: '#2c3038', acc: '#4f5766', stock: 'skeleton', magStyle: 'drum', hand: 'vented', bLen: 0.34 },
  { id: 'lmg_lsat', name: 'Aegis-LS', cls: 'LMG', mode: 'auto', dmg: 33, rpm: 750, mag: 100, rel: 3.6, ads: 0.33, recV: 1.12, recH: 0.45, mob: 0.85, rng: [34, 72], desc: 'Caseless-ammunition LMG with crisp vertical control and huge reserve.', col: '#3a3e45', acc: '#7d735c', stock: 'tactical', magStyle: 'box', hand: 'rail', bLen: 0.38 },
  { id: 'lmg_m60', name: 'Titan-M60', cls: 'LMG', mode: 'auto', dmg: 44, rpm: 530, mag: 100, rel: 4.3, ads: 0.38, recV: 1.7, recH: 0.55, mob: 0.8, rng: [38, 78], desc: 'Heavy-caliber juggernaut LMG punching through cover with massive rounds.', col: '#2a2d31', acc: '#4c5259', stock: 'solid', magStyle: 'box', hand: 'heavy', bLen: 0.42 },
  { id: 'lmg_stoner', name: 'Sentinel-63', cls: 'LMG', mode: 'auto', dmg: 34, rpm: 725, mag: 75, rel: 3.4, ads: 0.31, recV: 1.02, recH: 0.4, mob: 0.86, rng: [34, 70], desc: 'Pinpoint accurate support machine gun prized for long-range anchors.', col: '#31363d', acc: '#596370', stock: 'solid', magStyle: 'box', hand: 'vented', bLen: 0.36 },
  { id: 'lmg_l86', name: 'Albion-86', cls: 'LMG', mode: 'auto', dmg: 36, rpm: 680, mag: 60, rel: 2.9, ads: 0.29, recV: 1.15, recH: 0.44, mob: 0.88, rng: [34, 70], desc: 'Bullpup light support weapon with punchy rounds and quick ADS.', col: '#454f3d', acc: '#282c25', stock: 'bullpup', magStyle: 'straight', hand: 'sleek', bLen: 0.36 },
  { id: 'lmg_finn', name: 'Chainsaw-X', cls: 'LMG', mode: 'auto', dmg: 28, rpm: 920, mag: 100, rel: 3.7, ads: 0.31, recV: 1.1, recH: 0.52, mob: 0.86, rng: [28, 60], desc: 'High-rate tactical LMG designed for aggressive hipfire suppression.', col: '#2c3037', acc: '#b07b35', stock: 'tactical', magStyle: 'box', hand: 'rail', bLen: 0.34 },

  // ================= SNIPER RIFLES (12) =================
  { id: 'sr_inter', name: 'Apex-M200', cls: 'Sniper', mode: 'bolt', dmg: 105, rpm: 48, mag: 5, rel: 2.75, ads: 0.34, recV: 4.2, recH: 0.4, mob: 0.87, rng: [60, 140], desc: 'Iconic bolt-action .408 precision rifle built for crisp one-shot kills.', col: '#2d3138', acc: '#5c636e', stock: 'skeleton', magStyle: 'straight', hand: 'heavy', bLen: 0.52 },
  { id: 'sr_barrett', name: 'Goliath-.50', cls: 'Sniper', mode: 'semi', dmg: 110, rpm: 115, mag: 5, rel: 3.2, ads: 0.42, recV: 5.5, recH: 0.9, mob: 0.82, rng: [65, 150], desc: 'Semi-automatic anti-materiel .50 cal delivering thunderous follow-ups.', col: '#272a2f', acc: '#4f555e', stock: 'solid', magStyle: 'box', hand: 'heavy', bLen: 0.56 },
  { id: 'sr_l96', name: 'Arctic-96', cls: 'Sniper', mode: 'bolt', dmg: 102, rpm: 52, mag: 5, rel: 2.65, ads: 0.32, recV: 3.8, recH: 0.35, mob: 0.89, rng: [58, 135], desc: 'Cold-weather precision bolt rifle favored by mobile quick-scopers.', col: '#475743', acc: '#262b25', stock: 'solid', magStyle: 'straight', hand: 'sleek', bLen: 0.5 },
  { id: 'sr_msr', name: 'Valkyrie-MSR', cls: 'Sniper', mode: 'bolt', dmg: 100, rpm: 56, mag: 6, rel: 2.5, ads: 0.3, recV: 3.6, recH: 0.35, mob: 0.9, rng: [56, 130], desc: 'Modular sniper system offering ultra-fast bolt cycling and ADS snap.', col: '#8a7a60', acc: '#33363b', stock: 'skeleton', magStyle: 'straight', hand: 'rail', bLen: 0.48 },
  { id: 'sr_ax50', name: 'Sovereign-50', cls: 'Sniper', mode: 'bolt', dmg: 112, rpm: 44, mag: 5, rel: 2.95, ads: 0.36, recV: 4.5, recH: 0.45, mob: 0.86, rng: [65, 145], desc: 'Heavy-caliber bolt sniper with massive upper-torso lethal hitbox.', col: '#31353d', acc: '#6b7380', stock: 'skeleton', magStyle: 'box', hand: 'rail', bLen: 0.54 },
  { id: 'sr_hdr', name: 'Horizon-DR', cls: 'Sniper', mode: 'bolt', dmg: 115, rpm: 40, mag: 5, rel: 3.05, ads: 0.4, recV: 4.6, recH: 0.4, mob: 0.84, rng: [75, 160], desc: 'Extreme-velocity anti-materiel sniper with almost zero drop.', col: '#2b2f36', acc: '#4d5460', stock: 'solid', magStyle: 'box', hand: 'heavy', bLen: 0.58 },
  { id: 'sr_dsr50', name: 'Specter-50', cls: 'Sniper', mode: 'bolt', dmg: 112, rpm: 45, mag: 5, rel: 2.85, ads: 0.36, recV: 4.4, recH: 0.42, mob: 0.86, rng: [62, 140], desc: 'Bullpup heavy sniper delivering devastating one-shot reliability.', col: '#26292e', acc: '#665b4a', stock: 'bullpup', magStyle: 'straight', hand: 'rail', bLen: 0.5 },
  { id: 'sr_ballista', name: 'Talon-B1', cls: 'Sniper', mode: 'bolt', dmg: 96, rpm: 62, mag: 7, rel: 2.35, ads: 0.27, recV: 3.3, recH: 0.32, mob: 0.92, rng: [52, 125], desc: 'Lightweight aggressive bolt sniper built for rapid close-mid flicks.', col: '#393e46', acc: '#8c6e46', stock: 'skeleton', magStyle: 'straight', hand: 'rail', bLen: 0.46 },
  { id: 'sr_dragunov', name: 'Steppe-SVD', cls: 'Sniper', mode: 'semi', dmg: 76, rpm: 210, mag: 10, rel: 2.5, ads: 0.31, recV: 3.2, recH: 0.6, mob: 0.9, rng: [54, 125], desc: 'Semi-auto designated sniper rifle rewarding rapid double-taps.', col: '#3a342e', acc: '#754e32', stock: 'skeleton', magStyle: 'curved', hand: 'wood', bLen: 0.52 },
  { id: 'sr_m40a3', name: 'Sentinel-40', cls: 'Sniper', mode: 'bolt', dmg: 98, rpm: 58, mag: 5, rel: 2.45, ads: 0.29, recV: 3.4, recH: 0.32, mob: 0.91, rng: [56, 130], desc: 'Classic precision field rifle with crisp bolt cycle and clean handling.', col: '#3e473b', acc: '#282b27', stock: 'solid', magStyle: 'straight', hand: 'sleek', bLen: 0.48 },
  { id: 'sr_zrg20', name: 'Obsidian-20mm', cls: 'Sniper', mode: 'bolt', dmg: 120, rpm: 36, mag: 3, rel: 3.25, ads: 0.43, recV: 5.0, recH: 0.5, mob: 0.82, rng: [80, 170], desc: '20mm cannon sniper that obliterates any target on impact.', col: '#22252b', acc: '#505661', stock: 'solid', magStyle: 'box', hand: 'heavy', bLen: 0.6 },
  { id: 'sr_swiss', name: 'K31-Alpine', cls: 'Sniper', mode: 'bolt', dmg: 97, rpm: 64, mag: 6, rel: 2.3, ads: 0.27, recV: 3.2, recH: 0.3, mob: 0.92, rng: [55, 128], desc: 'Straight-pull bolt precision rifle with blistering rechamber speed.', col: '#4e3f32', acc: '#2c2f34', stock: 'solid', magStyle: 'straight', hand: 'wood', bLen: 0.46 },

  // ================= MARKSMAN RIFLES (10) =================
  { id: 'mr_kar98', name: 'K98-Vanguard', cls: 'Marksman', mode: 'bolt', dmg: 96, rpm: 62, mag: 5, rel: 2.4, ads: 0.24, recV: 3.1, recH: 0.3, mob: 0.94, rng: [44, 105], desc: 'Snappy tactical bolt carbine prized for lightning-quick headshots.', col: '#5c4632', acc: '#2d3036', stock: 'solid', magStyle: 'straight', hand: 'wood', bLen: 0.42 },
  { id: 'mr_mk14', name: 'EBR-14', cls: 'Marksman', mode: 'semi', dmg: 58, rpm: 320, mag: 15, rel: 2.3, ads: 0.24, recV: 2.1, recH: 0.42, mob: 0.93, rng: [42, 95], desc: 'Enhanced battle rifle delivering pinpoint two-tap eliminations.', col: '#31363d', acc: '#596370', stock: 'tactical', magStyle: 'straight', hand: 'rail', bLen: 0.4 },
  { id: 'mr_spr208', name: 'Raptor-208', cls: 'Marksman', mode: 'bolt', dmg: 98, rpm: 60, mag: 5, rel: 2.25, ads: 0.23, recV: 3.0, recH: 0.28, mob: 0.95, rng: [48, 110], desc: 'Modern ultra-fast marksman bolt rifle dominating mid-range peaks.', col: '#2c3037', acc: '#7a6e58', stock: 'tactical', magStyle: 'straight', hand: 'rail', bLen: 0.42 },
  { id: 'mr_sks', name: 'Siberian-45', cls: 'Marksman', mode: 'semi', dmg: 54, rpm: 360, mag: 20, rel: 2.1, ads: 0.22, recV: 1.85, recH: 0.38, mob: 0.94, rng: [40, 88], desc: 'Fast-firing semi-auto carbine with generous magazine and low sway.', col: '#4a3a2d', acc: '#2c2f34', stock: 'solid', magStyle: 'curved', hand: 'wood', bLen: 0.38 },
  { id: 'mr_mk2', name: 'Frontier-30', cls: 'Marksman', mode: 'bolt', dmg: 90, rpm: 86, mag: 6, rel: 2.2, ads: 0.21, recV: 2.6, recH: 0.28, mob: 0.97, rng: [36, 80], desc: 'Lever-action tactical carbine with dazzling snap-aim agility.', col: '#45372b', acc: '#5d646e', stock: 'solid', magStyle: 'tube', hand: 'wood', bLen: 0.38 },
  { id: 'mr_dmr14', name: 'Paladin-14', cls: 'Marksman', mode: 'semi', dmg: 56, rpm: 350, mag: 20, rel: 2.2, ads: 0.23, recV: 1.9, recH: 0.38, mob: 0.94, rng: [44, 96], desc: 'High-velocity tactical DMR excelling in rapid mid-lane duels.', col: '#2e333b', acc: '#4f5661', stock: 'solid', magStyle: 'straight', hand: 'rail', bLen: 0.4 },
  { id: 'mr_m16_dmr', name: 'Vanguard-DMR', cls: 'Marksman', mode: 'semi', dmg: 52, rpm: 380, mag: 20, rel: 2.05, ads: 0.21, recV: 1.65, recH: 0.32, mob: 0.95, rng: [42, 92], desc: 'Match-grade 5.56 marksman upper with effortless follow-up shots.', col: '#272a30', acc: '#616975', stock: 'tactical', magStyle: 'straight', hand: 'rail', bLen: 0.4 },
  { id: 'mr_g28', name: 'Rhein-G28', cls: 'Marksman', mode: 'semi', dmg: 60, rpm: 300, mag: 15, rel: 2.35, ads: 0.25, recV: 2.0, recH: 0.36, mob: 0.92, rng: [46, 100], desc: 'Heavy-barrel 7.62 squad designated marksman rifle.', col: '#7d6c54', acc: '#2d3035', stock: 'tactical', magStyle: 'straight', hand: 'rail', bLen: 0.42 },
  { id: 'mr_vss', name: 'Shadow-VSS', cls: 'Marksman', mode: 'auto', dmg: 44, rpm: 580, mag: 15, rel: 2.0, ads: 0.22, recV: 1.4, recH: 0.4, mob: 0.95, rng: [34, 72], desc: 'Integrally suppressed tactical sniper-DMR with full-auto capability.', col: '#2a2d32', acc: '#5e4430', stock: 'skeleton', magStyle: 'straight', hand: 'sleek', bLen: 0.38 },
  { id: 'mr_m1_garand', name: 'Heritage-M1', cls: 'Marksman', mode: 'semi', dmg: 64, rpm: 290, mag: 8, rel: 1.9, ads: 0.22, recV: 2.2, recH: 0.38, mob: 0.94, rng: [44, 96], desc: 'Iconic 8-round clip semi-auto rifle with unmistakable punch.', col: '#5c422e', acc: '#33363c', stock: 'solid', magStyle: 'straight', hand: 'wood', bLen: 0.42 },

  // ================= HANDGUNS (14) =================
  { id: 'hg_m1911', name: 'Sentinel .45', cls: 'Handgun', mode: 'semi', dmg: 42, rpm: 400, mag: 8, rel: 1.45, ads: 0.14, recV: 1.6, recH: 0.35, mob: 1.05, rng: [12, 30], desc: 'Classic hard-hitting .45 tactical sidearm with crisp trigger break.', col: '#2a2d33', acc: '#5e4b3c', stock: 'none', magStyle: 'pistol', hand: 'sleek', bLen: 0.14 },
  { id: 'hg_deagle', name: 'Titan .50', cls: 'Handgun', mode: 'semi', dmg: 68, rpm: 230, mag: 7, rel: 1.75, ads: 0.18, recV: 3.4, recH: 0.6, mob: 1.01, rng: [20, 46], desc: 'Hand cannon firing .50 magnum rounds capable of one-shot headshots.', col: '#7d838c', acc: '#2b2e33', stock: 'none', magStyle: 'pistol', hand: 'heavy', bLen: 0.18 },
  { id: 'hg_m9', name: 'Corsair-9', cls: 'Handgun', mode: 'semi', dmg: 32, rpm: 470, mag: 15, rel: 1.4, ads: 0.13, recV: 1.15, recH: 0.3, mob: 1.06, rng: [12, 28], desc: 'Dependable 15-round 9mm service pistol with low recoil.', col: '#26292e', acc: '#4a5059', stock: 'none', magStyle: 'pistol', hand: 'sleek', bLen: 0.14 },
  { id: 'hg_g18', name: 'Viper-18', cls: 'Handgun', mode: 'auto', dmg: 22, rpm: 1020, mag: 20, rel: 1.6, ads: 0.15, recV: 1.45, recH: 0.7, mob: 1.04, rng: [9, 22], desc: 'Full-auto machine pistol shredding anyone rushing your flank.', col: '#2b2e34', acc: '#4d5460', stock: 'none', magStyle: 'pistol', hand: 'sleek', bLen: 0.13 },
  { id: 'hg_usp45', name: 'Tactical-45', cls: 'Handgun', mode: 'semi', dmg: 38, rpm: 420, mag: 12, rel: 1.45, ads: 0.13, recV: 1.35, recH: 0.32, mob: 1.05, rng: [14, 32], desc: 'Balanced special-operations .45 sidearm with quick draw speed.', col: '#25282e', acc: '#444a54', stock: 'none', magStyle: 'pistol', hand: 'sleek', bLen: 0.14 },
  { id: 'hg_revolver', name: 'Python .357', cls: 'Handgun', mode: 'semi', dmg: 64, rpm: 220, mag: 6, rel: 2.0, ads: 0.17, recV: 3.1, recH: 0.5, mob: 1.02, rng: [18, 44], desc: 'Heavy double-action magnum revolver rewarding calm precision.', col: '#69707a', acc: '#5c422e', stock: 'none', magStyle: 'drum', hand: 'sleek', bLen: 0.17 },
  { id: 'hg_93r', name: 'Raffica-93', cls: 'Handgun', mode: 'burst', dmg: 28, rpm: 920, mag: 18, rel: 1.55, ads: 0.15, recV: 1.3, recH: 0.42, mob: 1.04, rng: [14, 30], desc: '3-round burst tactical pistol capable of instant close-range takedowns.', col: '#2a2e36', acc: '#505763', stock: 'none', magStyle: 'pistol', hand: 'sleek', bLen: 0.15 },
  { id: 'hg_fiveseven', name: 'Aegis-57', cls: 'Handgun', mode: 'semi', dmg: 30, rpm: 500, mag: 20, rel: 1.45, ads: 0.13, recV: 1.0, recH: 0.28, mob: 1.06, rng: [16, 36], desc: 'High-capacity 20-round armor-piercing tactical pistol.', col: '#2c3037', acc: '#575e6b', stock: 'none', magStyle: 'pistol', hand: 'sleek', bLen: 0.15 },
  { id: 'hg_sig_p320', name: 'Valkyrie-19', cls: 'Handgun', mode: 'semi', dmg: 34, rpm: 460, mag: 17, rel: 1.4, ads: 0.13, recV: 1.12, recH: 0.28, mob: 1.06, rng: [14, 32], desc: 'Modern striker-fired sidearm with featherweight trigger reset.', col: '#8a785c', acc: '#2a2d33', stock: 'none', magStyle: 'pistol', hand: 'rail', bLen: 0.14 },
  { id: 'hg_kap40', name: 'Kestrel-40', cls: 'Handgun', mode: 'auto', dmg: 25, rpm: 860, mag: 18, rel: 1.6, ads: 0.15, recV: 1.35, recH: 0.55, mob: 1.04, rng: [10, 24], desc: 'Controllable full-auto sidearm designed for close emergencies.', col: '#31363e', acc: '#c48f3b', stock: 'none', magStyle: 'pistol', hand: 'sleek', bLen: 0.14 },
  { id: 'hg_cz75', name: 'Bohemia-75', cls: 'Handgun', mode: 'semi', dmg: 33, rpm: 475, mag: 16, rel: 1.45, ads: 0.13, recV: 1.15, recH: 0.3, mob: 1.05, rng: [14, 30], desc: 'All-steel ergonomic combat handgun with crisp iron sights.', col: '#2a2e33', acc: '#4f555e', stock: 'none', magStyle: 'pistol', hand: 'sleek', bLen: 0.14 },
  { id: 'hg_b23r', name: 'Banshee-23', cls: 'Handgun', mode: 'burst', dmg: 29, rpm: 900, mag: 15, rel: 1.5, ads: 0.14, recV: 1.25, recH: 0.4, mob: 1.05, rng: [14, 30], desc: 'High-impact burst sidearm tailored for sniper backup kits.', col: '#2d323a', acc: '#586270', stock: 'none', magStyle: 'pistol', hand: 'rail', bLen: 0.15 },
  { id: 'hg_makarov', name: 'Sykov-9', cls: 'Handgun', mode: 'semi', dmg: 33, rpm: 450, mag: 14, rel: 1.4, ads: 0.13, recV: 1.18, recH: 0.3, mob: 1.06, rng: [12, 28], desc: 'Compact cold-steel pistol offering swift draw and clean sights.', col: '#34383f', acc: '#5e4332', stock: 'none', magStyle: 'pistol', hand: 'sleek', bLen: 0.13 },
  { id: 'hg_executioner', name: 'Judge .410', cls: 'Handgun', mode: 'semi', dmg: 15, rpm: 240, mag: 5, rel: 2.1, ads: 0.17, recV: 2.9, recH: 0.75, mob: 1.02, rng: [5, 13], desc: 'Pocket 5-shot buckshot revolver dominating point-blank rooms.', col: '#2d3035', acc: '#525760', stock: 'none', magStyle: 'drum', hand: 'heavy', bLen: 0.16, pellets: 6 },

  // ================= LAUNCHERS (6) =================
  { id: 'ln_rpg7', name: 'Valkyrie-RPG', cls: 'Launcher', mode: 'semi', dmg: 135, rpm: 32, mag: 1, rel: 2.8, ads: 0.34, recV: 4.5, recH: 0.8, mob: 0.84, rng: [40, 100], desc: 'Unguided high-explosive rocket launcher clearing entrenched zones.', col: '#4a5440', acc: '#705236', stock: 'solid', magStyle: 'rocket', hand: 'heavy', bLen: 0.56, blast: 5.2 },
  { id: 'ln_smaw', name: 'Aegis-SMAW', cls: 'Launcher', mode: 'semi', dmg: 130, rpm: 34, mag: 1, rel: 2.75, ads: 0.33, recV: 4.2, recH: 0.6, mob: 0.85, rng: [45, 110], desc: 'Precision shoulder-fired assault rocket with flat flight path.', col: '#4f5748', acc: '#2b2f35', stock: 'solid', magStyle: 'rocket', hand: 'heavy', bLen: 0.58, blast: 4.8 },
  { id: 'ln_m32', name: 'Thunder-M32', cls: 'Launcher', mode: 'semi', dmg: 105, rpm: 140, mag: 6, rel: 3.6, ads: 0.32, recV: 3.4, recH: 0.75, mob: 0.86, rng: [28, 70], desc: '6-round rotary 40mm grenade launcher saturating objectives.', col: '#2c3037', acc: '#575f6b', stock: 'tactical', magStyle: 'drum', hand: 'heavy', bLen: 0.34, blast: 4.0 },
  { id: 'ln_thumper', name: 'M79-Breacher', cls: 'Launcher', mode: 'semi', dmg: 118, rpm: 40, mag: 1, rel: 2.1, ads: 0.25, recV: 3.5, recH: 0.5, mob: 0.92, rng: [26, 65], desc: 'Single-shot break-action 40mm grenade launcher with fast mobility.', col: '#543e2d', acc: '#2a2d33', stock: 'solid', magStyle: 'tube', hand: 'wood', bLen: 0.34, blast: 4.4 },
  { id: 'ln_strela', name: 'Strela-P', cls: 'Launcher', mode: 'semi', dmg: 140, rpm: 30, mag: 1, rel: 2.9, ads: 0.36, recV: 4.8, recH: 0.5, mob: 0.83, rng: [55, 125], desc: 'High-velocity recoilless rifle firing fast direct-impact shells.', col: '#3a4236', acc: '#5e6658', stock: 'solid', magStyle: 'rocket', hand: 'heavy', bLen: 0.6, blast: 3.8 },
  { id: 'ln_javelin', name: 'Spearhead-AT', cls: 'Launcher', mode: 'semi', dmg: 145, rpm: 28, mag: 1, rel: 3.1, ads: 0.4, recV: 4.4, recH: 0.6, mob: 0.81, rng: [50, 120], desc: 'Heavy tactical warhead launcher with massive explosive radius.', col: '#5e5847', acc: '#282b30', stock: 'solid', magStyle: 'rocket', hand: 'heavy', bLen: 0.58, blast: 6.0 },
];

function buildWeaponDef(seed: RawWeaponSeed): WeaponDef {
  const isSniper = seed.cls === 'Sniper';
  const isMarksman = seed.cls === 'Marksman';
  const isShotgun = seed.cls === 'Shotgun';
  const isHandgun = seed.cls === 'Handgun';
  const isLauncher = seed.cls === 'Launcher';
  const isLMG = seed.cls === 'LMG';
  const isSMG = seed.cls === 'SMG';

  const bodyDims: Record<WeaponClass, [number, number, number, number]> = {
    AR: [0.34, 0.085, 0.052, 0.32],
    SMG: [0.24, 0.08, 0.048, 0.18],
    Shotgun: [0.34, 0.075, 0.052, 0.34],
    LMG: [0.42, 0.11, 0.072, 0.38],
    Sniper: [0.42, 0.08, 0.052, 0.52],
    Marksman: [0.38, 0.08, 0.05, 0.42],
    Handgun: [0.16, 0.052, 0.036, 0.14],
    Launcher: [0.56, 0.12, 0.12, 0.56],
  };

  const [bL, bH, bW, defaultBar] = bodyDims[seed.cls];

  return {
    id: seed.id,
    name: seed.name,
    weaponClass: seed.cls,
    fireMode: seed.mode,
    damage: seed.dmg,
    headshotMult: isSniper ? 1.8 : isMarksman ? 1.6 : isShotgun ? 1.25 : isLauncher ? 1.0 : 1.45,
    rangeFalloffStart: seed.rng[0],
    rangeFalloffEnd: seed.rng[1],
    minDamageRatio: isSniper ? 0.85 : isShotgun ? 0.35 : isSMG ? 0.55 : 0.68,
    rpm: seed.rpm,
    magSize: seed.mag,
    reserveMags: isLauncher ? 3 : isSniper ? 5 : isLMG ? 3 : 4,
    reloadTime: seed.rel,
    adsTime: seed.ads,
    adsZoomFov: isSniper ? 26 : isMarksman ? 46 : isLauncher ? 54 : isLMG ? 56 : isARClass(seed.cls) ? 58 : 64,
    recoilVertical: seed.recV,
    recoilHorizontal: seed.recH,
    hipSpread: isShotgun ? 4.8 : isSniper ? 5.2 : isLMG ? 3.2 : isSMG ? 1.5 : isHandgun ? 1.4 : 2.3,
    adsSpread: isShotgun ? 3.2 : isSniper ? 0.06 : isMarksman ? 0.14 : isLauncher ? 0.4 : 0.35,
    mobility: seed.mob,
    muzzleVelocity: isLauncher ? 48 : isSniper ? 920 : isShotgun ? 380 : isSMG ? 420 : 720,
    pellets: seed.pellets ?? 1,
    blastRadius: seed.blast,
    description: seed.desc,
    geometry: {
      bodyLength: bL,
      bodyHeight: bH,
      bodyWidth: bW,
      barrelLength: seed.bLen ?? defaultBar,
      barrelRadius: isLauncher ? 0.045 : isShotgun ? 0.017 : isSniper ? 0.015 : 0.012,
      stockStyle: seed.stock ?? 'tactical',
      magStyle: seed.magStyle ?? 'curved',
      handguardStyle: seed.hand ?? 'rail',
      primaryColor: seed.col,
      accentColor: seed.acc,
      metalColor: '#484f59',
    },
  };
}

function isARClass(cls: WeaponClass): boolean {
  return cls === 'AR';
}

export const WEAPON_REGISTRY: WeaponDef[] = RAW_WEAPONS.map(buildWeaponDef);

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

export function computeEffectiveWeaponStats(
  weapon: WeaponDef,
  attachments: WeaponAttachments,
  baseFov = 90,
): EffectiveWeaponStats {
  const optic = OPTIC_OPTIONS.find((o) => o.id === attachments.optic) ?? OPTIC_OPTIONS[0];
  const muzzle = MUZZLE_OPTIONS.find((m) => m.id === attachments.muzzle) ?? MUZZLE_OPTIONS[0];
  const grip = GRIP_OPTIONS.find((g) => g.id === attachments.grip) ?? GRIP_OPTIONS[0];
  const mag = MAG_OPTIONS.find((m) => m.id === attachments.mag) ?? MAG_OPTIONS[0];

  const adsTime =
    weapon.adsTime *
    (optic.adsTimeMult ?? 1) *
    (muzzle.adsTimeMult ?? 1) *
    (grip.adsTimeMult ?? 1) *
    (mag.adsTimeMult ?? 1);

  const recoilMult = (muzzle.recoilMult ?? 1) * (grip.recoilMult ?? 1);
  const spreadMult = (optic.spreadMult ?? 1) * (muzzle.spreadMult ?? 1) * (grip.spreadMult ?? 1);
  const rangeMult = (optic.rangeMult ?? 1) * (muzzle.rangeMult ?? 1);
  const mobMult = (muzzle.mobilityMult ?? 1) * (grip.mobilityMult ?? 1) * (mag.mobilityMult ?? 1);

  const magSize = Math.max(1, Math.round(weapon.magSize * (mag.magMult ?? 1)));
  const reloadTime = Math.max(0.8, weapon.reloadTime * (mag.reloadMult ?? 1));
  const recoilVertical = weapon.recoilVertical * recoilMult;
  const recoilHorizontal = weapon.recoilHorizontal * recoilMult;
  const hipSpread = weapon.hipSpread * spreadMult;
  const adsSpread = weapon.adsSpread * spreadMult;

  const zoomRatio = optic.adsZoomMult ?? 1;
  const adsZoomFov = Math.max(16, Math.min(baseFov - 6, weapon.adsZoomFov * zoomRatio));

  const perShotTotalDamage = weapon.damage * weapon.pellets;
  const shotsToKill = Math.ceil(100 / Math.max(1, perShotTotalDamage));
  const ttkMs = shotsToKill <= 1 ? 0 : Math.round(((shotsToKill - 1) * 60000) / weapon.rpm);

  const damageBar = Math.min(100, Math.round(weapon.pellets > 1 ? perShotTotalDamage * 0.68 : weapon.damage * 0.92));
  const rangeBar = Math.min(100, Math.round(((weapon.rangeFalloffEnd * rangeMult) / 145) * 100));
  const accuracyBar = Math.min(100, Math.max(18, Math.round(100 - adsSpread * 18 - recoilHorizontal * 14)));
  const controlBar = Math.min(100, Math.max(18, Math.round(100 - recoilVertical * 15)));
  const mobilityBar = Math.min(100, Math.max(20, Math.round(weapon.mobility * mobMult * 92)));
  const handlingBar = Math.min(100, Math.max(20, Math.round(100 - adsTime * 155)));

  return {
    damage: weapon.damage,
    rpm: weapon.rpm,
    range: rangeBar,
    accuracy: accuracyBar,
    control: controlBar,
    mobility: mobilityBar,
    handling: handlingBar,
    magSize,
    reloadTime,
    adsTime,
    adsZoomFov,
    recoilVertical,
    recoilHorizontal,
    hipSpread,
    adsSpread,
    suppressed: Boolean(muzzle.suppressed),
    ttkMs,
  };
}

export const DEFAULT_ATTACHMENTS: WeaponAttachments = {
  optic: 'red_dot',
  muzzle: 'standard',
  grip: 'angled',
  mag: 'standard',
  camo: 'factory',
};

export const DEFAULT_SECONDARY_ATTACHMENTS: WeaponAttachments = {
  optic: 'iron',
  muzzle: 'standard',
  grip: 'none',
  mag: 'standard',
  camo: 'factory',
};

export const DEFAULT_LOADOUTS: LoadoutSlot[] = [
  {
    id: 'slot-1',
    name: 'Assault Vanguard',
    primaryId: 'ar_vx4',
    primaryAttachments: { optic: 'red_dot', muzzle: 'compensator', grip: 'angled', mag: 'extended', camo: 'matte_obsidian' },
    secondaryId: 'hg_m1911',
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
    primaryId: 'smg_mp5_k',
    primaryAttachments: { optic: 'holo', muzzle: 'suppressor', grip: 'stubby', mag: 'fast_mag', camo: 'cobalt_hex' },
    secondaryId: 'hg_g18',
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
    primaryId: 'sr_inter',
    primaryAttachments: { optic: 'sniper_8x', muzzle: 'heavy_brake', grip: 'bipod', mag: 'fast_mag', camo: 'arctic_slate' },
    secondaryId: 'hg_deagle',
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
    primaryId: 'lmg_m249',
    primaryAttachments: { optic: 'acog', muzzle: 'compensator', grip: 'vertical', mag: 'standard', camo: 'olive_drab' },
    secondaryId: 'ln_rpg7',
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
    primaryId: 'sg_rem870',
    primaryAttachments: { optic: 'red_dot', muzzle: 'flash_hider', grip: 'stubby', mag: 'extended', camo: 'crimson_tiger' },
    secondaryId: 'hg_93r',
    secondaryAttachments: { ...DEFAULT_SECONDARY_ATTACHMENTS },
    perk1: 'double_time',
    perk2: 'sleight_of_hand',
    perk3: 'steady_aim',
    lethal: 'frag',
    tactical: 'flashbang',
  },
];
