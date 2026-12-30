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

export type OperatorId =
  | 'spector_recon'
  | 'vanguard_breacher'
  | 'ironclad_heavy'
  | 'shadow_infiltrator'
  | 'stitch_medic';

export type BotSkinId =
  | 'bot_spector'
  | 'bot_vanguard'
  | 'bot_ironclad'
  | 'bot_shadow'
  | 'bot_stitch';

export type UpgradedWeaponId = 'smg_vector_k' | 'smg_ump45' | 'smg_p90_pdw';

export type OpticId =
  | 'iron'
  | 'red_dot_sight'
  | 'crimson_trace_cts-1550_red_dot_sight'
  | 'red_dot'
  | 'red_dot_2'
  | 'red_dot_3'
  | 'red_dot_4'
  | 'red_dot_5'
  | 'red_dot_6'
  | 'holo_1'
  | 'holo'
  | 'holo_3'
  | 'acog'
  | 'sniper_8x'
  | 'thermal';
export type BarrelId = 'standard' | 'long_heavy' | 'short_cqb' | 'fluted_match';
export type MuzzleId = 'standard' | 'suppressor' | 'compensator' | 'flash_hider' | 'heavy_brake';
export type GripId = 'none' | 'angled' | 'vertical' | 'stubby' | 'bipod';
export type MagId = 'standard' | 'extended' | 'fast_mag' | 'drum';
export type RearGripId = 'standard' | 'stippled' | 'rubberized' | 'skeleton';
export type CamoId =
  | 'factory'
  | 'bo1_gold'
  | 'dark_matter'
  | 'diamond_mastery'
  | 'dark_aether'
  | 'matte_obsidian'
  | 'desert_tan'
  | 'olive_drab'
  | 'arctic_slate'
  | 'crimson_tiger'
  | 'cobalt_hex'
  | 'gilded_brass';

export interface WeaponAttachments {
  optic: OpticId;
  barrel: BarrelId;
  muzzle: MuzzleId;
  grip: GripId;
  mag: MagId;
  rearGrip: RearGripId;
  camo: CamoId;
}

export interface RecoilPoint {
  x: number;
  y: number;
  shot: number;
}

export interface TtkPoint {
  dist: number;
  bodyMs: number;
  headMs: number;
  bodyDmg: number;
  headDmg: number;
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
  sprintToFireMs: number; // milliseconds
  adsZoomFov: number; // FOV when ADS (lower = more zoom)
  recoilVertical: number; // degrees kick up per shot
  recoilHorizontal: number; // degrees random sway
  hipSpread: number; // degrees
  adsSpread: number; // degrees
  mobility: number; // 0.72 - 1.05 movement speed multiplier
  muzzleVelocity: number; // m/s (for tracers/projectiles)
  pellets: number; // >1 for shotguns
  blastRadius?: number; // >0 for launchers
  unlockLevel: number; // Career level required to unlock (1..55)
  featured?: boolean; // Phase-1 hero showcase weapon
  dpsClose: number;
  dpsLong: number;
  recoilPattern: RecoilPoint[];
  ttkByDistance: TtkPoint[];
  description: string;
  geometry: WeaponGeometryProfile;
}

export interface EffectiveWeaponStats {
  damage: number;
  damageClose: number;
  damageMid: number;
  damageLong: number;
  rpm: number;
  range: number; // 0-100 display bar
  accuracy: number; // 0-100 display bar
  control: number; // 0-100 display bar
  mobility: number; // 0-100 display bar
  handling: number; // 0-100 display bar
  magSize: number;
  reserveAmmo: number;
  reloadTime: number;
  adsTime: number;
  sprintToFireMs: number;
  movementSpeedMs: number;
  muzzleVelocity: number;
  effectiveRangeM: number;
  rangeFalloffStart: number;
  rangeFalloffEnd: number;
  minDamageRatio: number;
  headshotMult: number;
  pellets: number;
  adsZoomFov: number;
  recoilVertical: number;
  recoilHorizontal: number;
  recoilVerticalMult: number;
  recoilHorizontalMult: number;
  hipSpread: number;
  adsSpread: number;
  suppressed: boolean;
  ttkMs: number; // milliseconds to deal 100 HP at optimal range (body)
  ttkHeadMs: number; // milliseconds to deal 100 HP at optimal range (head)
  dpsClose: number;
}

export type Perk1Id = 'double_time' | 'flak_jacket' | 'scavenger' | 'lightweight';
export type Perk2Id = 'sleight_of_hand' | 'ghost' | 'quickdraw' | 'hardline';
export type Perk3Id = 'dead_silence' | 'tac_mask' | 'tracker' | 'steady_aim';

export type LethalId = 'frag' | 'semtex' | 'thermite' | 'c4';
export type TacticalId = 'flashbang' | 'stun' | 'smoke' | 'stim';

export interface LoadoutSlot {
  id: string;
  name: string;
  operatorId?: OperatorId;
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
  featured?: boolean;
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
  operatorId?: OperatorId;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  alive: boolean;
  prestige?: number;
  level?: number;
  headshots?: number;
  bestStreak?: number;
  shotsFired?: number;
  shotsHit?: number;
}

export type HealthPreset = 30 | 100 | 150;
export type KillstreakId = 'uav' | 'counter_uav' | 'airstrike';

export type MedalId =
  | 'headshot'
  | 'double_kill'
  | 'triple_kill'
  | 'bloodthirsty'
  | 'one_shot'
  | 'longshot'
  | 'revenge';

export interface MedalPopup {
  id: string;
  medal: MedalId;
  title: string;
  subtitle: string;
  xpBonus: number;
  timestamp: number;
}

export interface FloatingDamageEvent {
  id: string;
  amount: number;
  headshot: boolean;
  kill: boolean;
  offsetX: number;
  offsetY: number;
  timestamp: number;
}

export interface DeathCamInfo {
  killerId: string;
  killerName: string;
  killerTeam: TeamId;
  weaponName: string;
  headshot: boolean;
  killerHealth: number;
  killerMaxHealth: number;
  distanceM: number;
}

export interface KillstreakHudState {
  uavReady: boolean;
  counterUavReady: boolean;
  airstrikeReady: boolean;
  nextReadyId: KillstreakId | null;
  uavActiveTimer: number;
  counterUavActiveTimer: number;
  airstrikeIncomingTimer: number;
}

export interface MinimapColliderRect {
  x: number;
  z: number;
  w: number;
  d: number;
  material: MapBoxCollider['material'];
  rotY?: number;
}

export interface MvpHighlight {
  playerId: string;
  playerName: string;
  team: TeamId;
  valueLabel: string;
  detail: string;
  prestige?: number;
  level?: number;
}

export interface MatchMvpSummary {
  topKiller: MvpHighlight | null;
  highestAccuracy: MvpHighlight | null;
  longestStreak: MvpHighlight | null;
}

export interface TouchControlState {
  interact?:boolean;
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (forward positive)
  sprint: boolean;
  fire: boolean;
  ads: boolean;
}

export type ShadowQuality = 'off' | 'medium' | 'high' | 'ultra';
export type AudioMixPreset = 'headphones' | 'studio' | 'boost_high' | 'midnight';
export type ResponseCurve = 'linear' | 'standard' | 'dynamic';
export type ControllerLayout = 'default' | 'tactical' | 'bumper_jumper';
export type InputToggleMode = 'hold' | 'toggle';
export type InputDeviceKind = 'kbm' | 'xbox' | 'playstation' | 'generic';
export type BotDifficulty = 'recruit' | 'regular' | 'hardened' | 'veteran';

export interface GraphicsSettings {
  resolutionScale: number; // 0.5 - 2.0
  shadows: boolean; // derived/synced with shadowQuality !== 'off'
  shadowQuality: ShadowQuality;
  dynamicLighting: boolean;
  fogParticles: boolean;
  fov: number; // 70 - 110
  antialias: boolean;
  fpsCap: number; // 0 = uncapped, 30, 60, 120, 144, 240
}

export interface AudioSettings {
  masterVolume: number; // 0 - 1
  sfxVolume: number; // 0 - 1
  footstepsVolume: number; // 0 - 1
  announcerVolume: number; // 0 - 1
  uiVolume: number; // 0 - 1
  musicVolume: number; // 0 - 1
  audioMixPreset: AudioMixPreset;
  muteAll: boolean;
  audioOutputDeviceId?: string;
}

export interface MouseSettings {
  mouseSensitivity: number; // 0.2 - 3.0 (legacy master scale)
  mouseSensX: number; // 0.2 - 4.0
  mouseSensY: number; // 0.2 - 4.0
  adsSensitivity: number; // 0.2 - 1.5 (legacy master ADS mult)
  adsSensLowZoom: number; // 0.2 - 2.0
  adsSensHighZoom: number; // 0.2 - 2.0
  invertY: boolean;
  adsMode: InputToggleMode;
  sprintMode: InputToggleMode;
  crouchMode: InputToggleMode;
}

export interface ControllerSettings {
  controllerSensX: number; // 0.2 - 4.0
  controllerSensY: number; // 0.2 - 4.0
  controllerAdsMult: number; // 0.2 - 1.5
  controllerCurve: ResponseCurve;
  controllerDeadzoneLeft: number; // 0.02 - 0.35
  controllerDeadzoneRight: number; // 0.02 - 0.35
  controllerAimAssist: boolean;
  controllerAimAssistStrength: number; // 0 - 1
  controllerVibration: boolean;
  controllerLayout: ControllerLayout;
  controllerInvertY: boolean;
}

export type KeybindAction =
  | 'moveForward'
  | 'moveBack'
  | 'moveLeft'
  | 'moveRight'
  | 'jump'
  | 'crouchSlide'
  | 'sprint'
  | 'reload'
  | 'swapWeapon'
  | 'melee'
  | 'lethal'
  | 'tactical'
  | 'killstreak'
  | 'inspect'
  | 'interact'
  | 'scoreboard';

export type KeybindMap = Record<KeybindAction, string>;

export interface GameplaySettings {
  showHitMarkers: boolean;
  showKillFeed: boolean;
  dynamicCrosshair: boolean;
  screenShakeScale: number; // 0 - 1
  showPrestigeBadge: boolean;
  botDifficulty: BotDifficulty;
}

export interface GameSettings
  extends GraphicsSettings,
    AudioSettings,
    MouseSettings,
    ControllerSettings,
    GameplaySettings {
  keybinds: KeybindMap;
}

export interface CareerStats {
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  wins: number;
  losses: number;
  matchesPlayed: number;
  shotsFired: number;
  shotsHit: number;
  timePlayedSec: number;
  weaponKills: Record<string, number>;
  plants: number;
  defuses: number;
  captures: number;
  multiKills: number;
}

export interface CareerProfile {
  level: number;
  xp: number;
  totalXp: number;
  prestige: number;
  showPrestigeBadge: boolean;
  stats: CareerStats;
}

export interface XpFeedItem {
  id: string;
  label: string;
  amount: number;
  accent: 'amber' | 'sky' | 'emerald' | 'rose';
  timestamp: number;
}

export interface MatchXpBreakdown {
  totalXpEarned: number;
  startLevel: number;
  startXp: number;
  endLevel: number;
  endXp: number;
  leveledUp: boolean;
  items: { label: string; count: number; xp: number }[];
}

export interface KillFeedItem {
  id: string;
  killerName: string;
  killerTeam: TeamId;
  killerPrestige?: number;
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
  isBoss?: 'hvt' | 'juggernaut';
}

export type CampaignObjectiveType =
  | 'eliminate'
  | 'waves'
  | 'defuse'
  | 'hvt'
  | 'hardpoint'
  | 'sniper'
  | 'finale';

export interface CampaignBossSpec {
  kind: 'hvt' | 'juggernaut';
  name: string;
  maxHealth: number;
  weaponId: string;
}

export interface CampaignMissionDef {
  id: string;
  number: number; // 1..10
  code: string; // e.g. 'M01'
  title: string;
  operationSubtitle: string;
  mapId: string;
  objectiveType: CampaignObjectiveType;
  objectiveSummary: string;
  briefing: string;
  radioIntro: string;
  targetKills: number;
  waveCounts?: number[]; // e.g. [5, 5] for M02
  timeLimitSec: number; // mission or defuse timer
  hardpointGoalSec?: number; // e.g. 60s for M08
  headshotBonusSec?: number; // e.g. +5s for M09
  headshotBonusXp?: number;
  boss?: CampaignBossSpec;
  botDifficulty: BotDifficulty;
  enemyWeaponPool?: string[];
  assignedPrimaryId: string;
  assignedAttachments?: Partial<WeaponAttachments>;
  assignedSecondaryId: string;
  xpReward: number; // 500..1500
  parTimeSec: number; // target time for 3-star rating
}

export interface CampaignMissionProgress {
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestTimeSec: number | null;
}

export interface CampaignSaveData {
  unlockedMissionIndex: number; // 0..11 (highest sequentially unlocked index)
  unlockAllMissions: boolean;
  missions: Record<string, CampaignMissionProgress>;
}

export interface CampaignHudState {
  missionId: string;
  missionNumber: number;
  missionCode: string;
  missionTitle: string;
  stageLabel: string;
  objectiveText: string;
  currentCount: number;
  targetCount: number;
  timerSec: number | null;
  bossName: string | null;
  bossKind: 'hvt' | 'juggernaut' | null;
  bossHp: number;
  bossMaxHp: number;
  radioBannerText: string | null;
  radioBannerAlpha: number;
  status: 'active' | 'accomplished' | 'failed';
  starsEarned: 0 | 1 | 2 | 3;
  xpAwarded: number;
  clearTimeSec: number;
  accuracyPct: number;
  deaths: number;
  hasNextMission: boolean;
  failReason?: string;
}

export interface HudSnapshot {
  remoteReady?:boolean;
  fieldOrder?:{label:string;count:number;target:number;xp:number};
  supplyCases?:{x:number;z:number;ready:boolean}[];
  health: number;
  maxHealth: number;
  alive: boolean;
  respawnTimer: number;
  weaponId: string;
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
  adsZoomFov: number;
  activeOptic: OpticId;
  isSliding: boolean;
  isCrouching: boolean;
  crosshairSpread: number; // pixels
  lethalCount: number;
  lethalName: string;
  tacticalCount: number;
  tacticalName: string;
  flashAlpha: number;
  // Match state
  modeId: GameModeId;
  mapId: string;
  mapName: string;
  healthPreset: HealthPreset;
  headshotsOnly: boolean;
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
  localAssists: number;
  localHeadshots: number;
  localStreak: number;
  localBestStreak: number;
  localAccuracyPct: number;
  // Feedback & progression
  hitMarker: 'none' | 'hit' | 'headshot' | 'kill';
  hitMarkerTimestamp: number;
  damageIndicatorAngle: number | null; // radians relative to look dir
  damageIndicatorAlpha: number;
  announcement: string | null;
  interactPrompt: string | null;
  xpFeed: XpFeedItem[];
  levelUpToast: { level: number; prestige: number; timestamp: number } | null;
  medals: MedalPopup[];
  floatingDamage: FloatingDamageEvent[];
  killstreaks: KillstreakHudState;
  deathCam: DeathCamInfo | null;
  isInspecting: boolean;
  // Input & device state
  inputDevice: InputDeviceKind;
  controllerConnected: boolean;
  controllerLayout: ControllerLayout;
  scoreboardToggleFromGamepad: boolean;
  pointerLocked: boolean;
  fps: number;
  ping: number;
  // Mode details
  zones: ZoneStatus[];
  bomb: BombState;
  killFeed: KillFeedItem[];
  scoreboard: LobbyPlayer[];
  minimapBlips: MinimapBlip[];
  mapColliders: MinimapColliderRect[];
  mapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  // End state
  matchOver: boolean;
  winner: TeamId | 'draw' | string | null;
  matchXpSummary: MatchXpBreakdown | null;
  // Story Campaign state (null in multiplayer / private matches)
  campaign: CampaignHudState | null;
  // Silent Sight Alignment Sandbox flag (zero bots, zero timer, zero damage)
  isSandbox?: boolean;
}

export type AppScreen =
  | 'title'
  | 'campaign'
  | 'lobby'
  | 'armory'
  | 'barracks'
  | 'playing'
  | 'paused'
  | 'gameover';
