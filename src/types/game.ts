export type WeaponClass =
  | 'AR'
  | 'SMG'
  | 'Shotgun'
  | 'LMG'
  | 'Sniper'
  | 'Marksman'
  | 'Handgun'
  | 'Launcher';

export type FireMode = 'auto' | 'burst' | 'semi' | 'bolt' | 'pump';

export type OpticId = 'iron' | 'red_dot' | 'holo' | 'acog' | 'sniper_8x' | 'thermal';
export type MuzzleId = 'standard' | 'suppressor' | 'compensator' | 'flash_hider' | 'heavy_brake';
export type GripId = 'none' | 'angled' | 'vertical' | 'stubby' | 'bipod';
export type MagId = 'standard' | 'extended' | 'fast_mag' | 'drum';
export type CamoId =
  | 'factory'
  | 'matte_obsidian'
  | 'desert_tan'
  | 'olive_drab'
  | 'arctic_slate'
  | 'crimson_tiger'
  | 'cobalt_hex'
  | 'gilded_brass';

export interface WeaponAttachments {
  optic: OpticId;
  muzzle: MuzzleId;
  grip: GripId;
  mag: MagId;
  camo: CamoId;
}

export interface WeaponGeometryProfile {
  bodyLength: number;
  bodyHeight: number;
  bodyWidth: number;
  barrelLength: number;
  barrelRadius: number;
  stockStyle: 'tactical' | 'skeleton' | 'solid' | 'folded' | 'none' | 'bullpup';
  magStyle: 'curved' | 'straight' | 'box' | 'tube' | 'drum' | 'pistol' | 'rocket';
  handguardStyle: 'rail' | 'vented' | 'wood' | 'sleek' | 'heavy';
  primaryColor: string;
  accentColor: string;
  metalColor: string;
}

export interface WeaponDef {
  id: string;
  name: string;
  weaponClass: WeaponClass;
  fireMode: FireMode;
  damage: number; // Base torso damage at close range
  headshotMult: number;
  rangeFalloffStart: number; // meters
  rangeFalloffEnd: number; // meters
  minDamageRatio: number; // e.g. 0.65
  rpm: number; // rounds per minute
  magSize: number;
  reserveMags: number;
  reloadTime: number; // seconds
  adsTime: number; // seconds
  adsZoomFov: number; // FOV when ADS (lower = more zoom)
  recoilVertical: number; // degrees kick up per shot
  recoilHorizontal: number; // degrees random sway
  hipSpread: number; // degrees
  adsSpread: number; // degrees
  mobility: number; // 0.72 - 1.05 movement speed multiplier
  muzzleVelocity: number; // m/s (for tracers/projectiles)
  pellets: number; // >1 for shotguns
  blastRadius?: number; // >0 for launchers
  description: string;
  geometry: WeaponGeometryProfile;
}

export interface EffectiveWeaponStats {
  damage: number;
  rpm: number;
  range: number; // 0-100 display bar
  accuracy: number; // 0-100 display bar
  control: number; // 0-100 display bar
  mobility: number; // 0-100 display bar
  handling: number; // 0-100 display bar
  magSize: number;
  reloadTime: number;
  adsTime: number;
  adsZoomFov: number;
  recoilVertical: number;
  recoilHorizontal: number;
  hipSpread: number;
  adsSpread: number;
  suppressed: boolean;
  ttkMs: number; // milliseconds to deal 100 HP at optimal range
}

export type Perk1Id = 'double_time' | 'flak_jacket' | 'scavenger' | 'lightweight';
export type Perk2Id = 'sleight_of_hand' | 'ghost' | 'quickdraw' | 'hardline';
export type Perk3Id = 'dead_silence' | 'tac_mask' | 'tracker' | 'steady_aim';

export type LethalId = 'frag' | 'semtex' | 'thermite' | 'c4';
export type TacticalId = 'flashbang' | 'stun' | 'smoke' | 'stim';

export interface LoadoutSlot {
  id: string;
  name: string;
  primaryId: string;
  primaryAttachments: WeaponAttachments;
  secondaryId: string;
  secondaryAttachments: WeaponAttachments;
  perk1: Perk1Id;
  perk2: Perk2Id;
  perk3: Perk3Id;
  lethal: LethalId;
  tactical: TacticalId;
}

export type GameModeId = 'tdm' | 'snd' | 'domination' | 'ffa' | 'hardpoint';

export interface GameModeDef {
  id: GameModeId;
  name: string;
  shortName: string;
  description: string;
  scoreLimit: number;
  timeLimitSec: number;
  isTeamBased: boolean;
  roundBased: boolean;
  roundsToWin?: number;
  roundTimeSec?: number;
}

export type MapSize = 'Small' | 'Medium' | 'Large';
export type MapBiome = 'industrial' | 'suburb' | 'desert' | 'warehouse' | 'arctic' | 'urban' | 'coastal' | 'forest';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface MapBoxCollider {
  id?: string;
  x: number; // center x
  y: number; // bottom y
  z: number; // center z
  w: number; // width (x)
  h: number; // height (y)
  d: number; // depth (z)
  material:
    | 'concrete'
    | 'asphalt'
    | 'container_red'
    | 'container_blue'
    | 'container_olive'
    | 'container_yellow'
    | 'wood'
    | 'sandstone'
    | 'stucco'
    | 'metal'
    | 'crate'
    | 'roof'
    | 'foliage'
    | 'snow'
    | 'glass';
  castShadow?: boolean;
  collidable?: boolean;
  rotY?: number;
}

export interface MapZoneDef {
  id: 'A' | 'B' | 'C' | 'HP1' | 'HP2' | 'HP3' | 'HP4';
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface MapSpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number; // radians, facing open space
  team: 'alpha' | 'bravo' | 'any';
}

export interface MapPreset {
  id: string;
  name: string;
  location: string;
  size: MapSize;
  biome: MapBiome;
  handcrafted: boolean;
  description: string;
  recommendedPlayers: string;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  groundMaterial: 'concrete' | 'asphalt' | 'sandstone' | 'metal' | 'snow';
  accentColor: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  seed: number;
}

export type TeamId = 'alpha' | 'bravo';

export interface LobbyPlayer {
  id: string;
  name: string;
  team: TeamId;
  isHost: boolean;
  isBot: boolean;
  ping: number;
  ready: boolean;
  weaponId: string;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  alive: boolean;
}

export interface GameSettings {
  // Graphics
  resolutionScale: number; // 0.5 - 1.5
  shadows: boolean;
  fov: number; // 70 - 110
  antialias: boolean;
  fpsCap: number; // 0 = uncapped, 30, 60, 120, 144
  // Audio
  masterVolume: number; // 0 - 1
  sfxVolume: number; // 0 - 1
  announcerVolume: number; // 0 - 1
  footstepsVolume: number; // 0 - 1
  // Controls
  mouseSensitivity: number; // 0.2 - 3.0
  adsSensitivity: number; // 0.2 - 1.5
  invertY: boolean;
}

export interface KillFeedItem {
  id: string;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  weaponName: string;
  headshot: boolean;
  timestamp: number;
}

export interface ZoneStatus {
  id: string;
  label: string;
  owner: TeamId | 'neutral';
  capturingTeam: TeamId | null;
  progress: number; // 0..1
  contested: boolean;
  x: number;
  z: number;
  active: boolean;
}

export interface BombState {
  status: 'unplanted' | 'planting' | 'planted' | 'defusing' | 'exploded' | 'defused';
  site: 'A' | 'B' | null;
  timer: number; // seconds left until explosion
  actionProgress: number; // 0..1 plant/defuse bar
  carrierId: string | null;
  plantPos: Vec3 | null;
}

export interface MinimapBlip {
  id: string;
  x: number;
  z: number;
  yaw: number;
  team: TeamId;
  isLocal: boolean;
  isFiring: boolean;
  alive: boolean;
}

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  alive: boolean;
  respawnTimer: number;
  weaponName: string;
  weaponClass: WeaponClass;
  slotIndex: 0 | 1;
  ammoInMag: number;
  magSize: number;
  reserveAmmo: number;
  isReloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  adsFactor: number;
  crosshairSpread: number; // pixels
  lethalCount: number;
  lethalName: string;
  tacticalCount: number;
  tacticalName: string;
  flashAlpha: number;
  // Match state
  modeId: GameModeId;
  mapName: string;
  alphaScore: number;
  bravoScore: number;
  scoreLimit: number;
  timeRemainingSec: number;
  roundNumber: number;
  alphaRounds: number;
  bravoRounds: number;
  localTeam: TeamId;
  localKills: number;
  localDeaths: number;
  localStreak: number;
  // Feedback
  hitMarker: 'none' | 'hit' | 'headshot' | 'kill';
  hitMarkerTimestamp: number;
  damageIndicatorAngle: number | null; // radians relative to look dir
  damageIndicatorAlpha: number;
  announcement: string | null;
  interactPrompt: string | null;
  pointerLocked: boolean;
  fps: number;
  ping: number;
  // Mode details
  zones: ZoneStatus[];
  bomb: BombState;
  killFeed: KillFeedItem[];
  scoreboard: LobbyPlayer[];
  minimapBlips: MinimapBlip[];
  mapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  // End state
  matchOver: boolean;
  winner: TeamId | 'draw' | string | null;
}

export type AppScreen = 'title' | 'lobby' | 'armory' | 'playing' | 'paused' | 'gameover';
