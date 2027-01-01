import {charges,projectileImpact, type SmokeScreen} from './fieldGear';
import {fieldKits} from '../data/fieldWeapons';
import {isWildMap} from "../data/wildfront";
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CAMPAIGN_MISSIONS, computeCampaignStars } from '../data/campaign';
import { getMapLayout, MapLayoutData } from '../data/maps';
import {
  computeEffectiveWeaponStats,
  DEFAULT_ATTACHMENTS,
  DEFAULT_SECONDARY_ATTACHMENTS,
  LETHAL_OPTIONS,
  TACTICAL_OPTIONS,
  WEAPON_BY_ID,
} from '../data/weapons';
import {
  BotDifficulty,
  CampaignHudState,
  CampaignMissionDef,
  DeathCamInfo,
  FloatingDamageEvent,
  GameModeId,
  GameSettings,
  HealthPreset,
  HudSnapshot,
  InputDeviceKind,
  KeybindAction,
  KillFeedItem,
  KillstreakId,
  LoadoutSlot,
  LobbyPlayer,
  MapBoxCollider,
  MatchXpBreakdown,
  MedalId,
  MedalPopup,
  MinimapBlip,
  MinimapColliderRect,
  OpticId,
  TeamId,
  TouchControlState,
  Vec3,
  XpFeedItem,
} from '../types/game';
import { DEFAULT_KEYBINDS, formatKeyCode } from '../utils/storage';
import { soundEngine } from './audio';
import { BotEntity, CombatTarget, createBotEntity, getBotDifficultyProfile, stepBotAI } from './botAI';
import { AimAssistTarget, GamepadActionState, gamepadManager } from './gamepad';
import {
  DEFAULT_OPERATOR_ID,
  getUpgradedWeaponVisual,
  preloadMatchVisualAssets,
  sanitizeOperatorId,
  setVisualRegistryAnisotropy,
} from '../assets/visualRegistry';
import { buildMap3D, buildOperatorAvatar, BuiltMapScene } from './mapBuilder';
import { multiplayerNet, RemotePlayerSnapshot } from './network';
import { TacticalPostProcessor } from './postfx';
import { ReticleTuning } from '../utils/sightAlignmentStorage';
import { detectSoftwareWebGL } from '../utils/webgl';
import { XP_REWARDS } from './progression';
import {
  loadBiomeHdri,
  preloadSoldierTemplate,
  setRealAssetsMaxAnisotropy,
  updateAnimatedCamos,
} from './realAssets';
import {
  ActorOccupancy,
  clampBotTeamAllocation,
  computeCustomShotDamage,
  isExplosiveLauncherWeapon,
  isPlasmaWeapon,
  createInitialModeState,
  evaluateKillstreakUnlocks,
  hasLineOfSight,
  MatchModeState,
  MAX_TOTAL_BOTS,
  MIN_ENEMY_BOTS,
  rayHitActor,
  rayIntersectsBox,
  rayIntersectsBoxWithNormal,
  resetSndRound,
  resolveCylinderCollisions,
  selectBestSpawn,
  stepMatchModeState,
} from './rules';
import { getSharedCombatTextures } from './textures';
import { buildWeaponViewmodel, BuiltWeaponModel, GunDebugTuning } from './viewmodel';

interface PooledSpark {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface PooledShell {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  life: number;
  bounces: number;
}

interface PooledPuff {
  sprite: THREE.Sprite;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

interface ActiveProjectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  kind: 'rocket' | 'frag' | 'flash' | 'smoke' | 'stun' | 'thermite' | 'c4' | 'semtex';
  stuck?:boolean;
  ownerId: string;
  ownerTeam: TeamId;
  ownerName: string;
  damage: number;
  blastRadius: number;
  weaponName: string;
  weaponId?: string;
}

interface RemotePeerActor {
  id: string;
  name: string;
  team: TeamId;
  operatorId: import('../types/game').OperatorId;
  avatar: ReturnType<typeof buildOperatorAvatar>;
  currentPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  currentYaw: number;
  targetYaw: number;
  crouching: boolean;
  alive: boolean;
  health: number;
  firingTimer: number;
  weaponId: string;
  kills: number;
  deaths: number;
  score: number;
  lastUpdate: number;
}

export type CareerMatchEventKind =
  | 'kill'
  | 'headshot_kill'
  | 'assist'
  | 'double_kill'
  | 'multi_kill'
  | 'bomb_plant'
  | 'bomb_defuse'
  | 'zone_capture'
  | 'field_order';

export interface CareerMatchEvent {
  kind: CareerMatchEventKind;
  xp: number;
  label: string;
  accent: 'amber' | 'sky' | 'emerald' | 'rose';
  weaponId?: string;
  headshot?: boolean;
}

export interface MatchCareerDelta {
  won: boolean;
  draw: boolean;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  plants: number;
  defuses: number;
  captures: number;
  doubleKills: number;
  multiKills: number;
  timePlayedSec: number;
  weaponKills: Record<string, number>;
  matchBonusXp: number;
  totalXpEarnedInMatch: number;
  xpItems: { label: string; count: number; xp: number }[];
}

export interface CampaignCompleteResult {
  mission: CampaignMissionDef;
  stars: 1 | 2 | 3;
  xpAwarded: number;
  clearTimeSec: number;
  accuracyPct: number;
  kills: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  weaponKills: Record<string, number>;
}

export interface CampaignStartOptions {
  mission: CampaignMissionDef;
  loadout: LoadoutSlot;
  useCustomLoadout: boolean;
  localName: string;
  localPrestige?: number;
  localLevel?: number;
}

export interface VanguardEngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onPauseRequested: () => void;
  onResumeRequested?: () => void;
  onMatchOver: (hud: HudSnapshot) => void;
  onCareerEvent?: (ev: CareerMatchEvent) => void;
  onMatchSummary?: (summary: MatchCareerDelta) => void;
  onCampaignComplete?: (result: CampaignCompleteResult) => void;
}

interface PendingAirstrikeStrike {
  x: number;
  z: number;
  timer: number;
  flareMesh: THREE.Mesh;
}

export interface MatchStartOptions {
  mapId: string;
  modeId: GameModeId;
  botCount: number;
  friendlyBotCount?: number;
  enemyBotCount?: number;
  botDifficulty?: BotDifficulty;
  customScoreLimit?: number;
  customTimeLimitSec?: number;
  healthPreset?: HealthPreset;
  headshotsOnly?: boolean;
  localTeam: TeamId;
  localName: string;
  loadout: LoadoutSlot;
  localPrestige?: number;
  localLevel?: number;
  remotePlayers?: LobbyPlayer[];
}

export class VanguardFPSEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  private renderer: THREE.WebGLRenderer;
  private postfx: TacticalPostProcessor;
  private hdriLoadToken = 0;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTexture: THREE.Texture | null = null;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private muzzleLight: THREE.PointLight;
  private explosionLight: THREE.PointLight;
  private explosionLightIntensity = 0;
  private bombLight: THREE.PointLight;
  private bombMesh: THREE.Group;
  private bombLedMat: THREE.MeshStandardMaterial;
  private bombBlinkPulse = 0;

  // Map & World
  private layout: MapLayoutData;
  private builtMap: BuiltMapScene | null = null;
  private minimapColliders: MinimapColliderRect[] = [];

  // Viewmodel rig attached to camera
  private weaponHolder = new THREE.Group();
  private viewModel: BuiltWeaponModel | null = null;
  private muzzleFlashTimer = 0;

  // Actors
  private bots: BotEntity[] = [];
  private botAvatars: Map<string, ReturnType<typeof buildOperatorAvatar>> = new Map();
  private remotePeers: Map<string, RemotePeerActor> = new Map();

  // Pooled sparks, brass shells, smoke/dust puffs, bullet decals & tracers (zero GC in loop)
  private sparkPool: PooledSpark[] = [];
  private sparkInstanced: THREE.InstancedMesh;
  private tempColor = new THREE.Color();
  private shellPool: PooledShell[] = [];
  private shellInstanced: THREE.InstancedMesh;
  private puffPool: PooledPuff[] = [];
  private decalGeo: THREE.PlaneGeometry;
  private decalMat: THREE.MeshBasicMaterial;
  private decalPool: THREE.Mesh[] = [];
  private decalCursor = 0;
  private dummyMatrix = new THREE.Matrix4();
  private dummyPos = new THREE.Vector3();
  private dummyScale = new THREE.Vector3();
  private dummyQuat = new THREE.Quaternion();
  private dummyEuler = new THREE.Euler();
  private tracerLines: { mesh: THREE.Mesh; life: number; maxLife: number }[] = [];
  private projectiles: ActiveProjectile[] = [];
  private smokeClouds: SmokeScreen[] = [];
  private fires: {source:ActiveProjectile;life:number;tick:number}[]=[];
  private stunLeft=0;
  private cacheHold=0;
  private cachePrompt:string|null=null;
  private caches:{x:number;z:number;readyAt:number;kit:number;visited:boolean}[]=[];
  private fieldKills=new Set<string>();
  private fieldOrders(){
    return [
      {label:'Open two supply cases',count:this.caches.filter(c=>c.visited).length,target:2,xp:150},
      {label:'Eliminate with 3 weapons',count:this.fieldKills.size,target:3,xp:250},
      {label:'Land 5 headshot kills',count:this.localHeadshots,target:5,xp:300}
    ];
  }
  private completedOrders=new Set<string>();
  private updateField(dt:number){
    this.cachePrompt=null;
    this.stunLeft=Math.max(0,this.stunLeft-dt);
    if(!this.caches.length||!this.playerAlive){this.cacheHold=0;return;}
    for(const task of this.fieldOrders()){
      if(task.count>=task.target&&!this.completedOrders.has(task.label)){
        this.completedOrders.add(task.label);
        this.awardCareerEvent('field_order',task.xp,task.label,'emerald');
        soundEngine.playMedalStinger('longshot');
      }
    }
    const c=this.caches.find(c=>Math.hypot(c.x-this.playerPos.x,c.z-this.playerPos.z)<2.6);
    if(!c||this.matchElapsed<c.readyAt){
      this.cacheHold=0;
      if(c)this.cachePrompt='Resupply in '+Math.ceil(c.readyAt-this.matchElapsed)+'s';
      return;
    }
    const kit=fieldKits[c.kit];
    const key=this.activeInputDevice==='kbm'?formatKeyCode(this.getKeybinds().interact):
      gamepadManager.getActionGlyph('reload',this.activeInputDevice,this.settings.controllerLayout);
    const held=this.keys.has(this.getKeybinds().interact)||this.gamepadInteractHeld||this.touchInput.interact;
    this.cacheHold=held?this.cacheHold+dt:0;
    this.cachePrompt='Hold ['+key+'] · '+WEAPON_BY_ID[kit.primaryId].name+' + '+WEAPON_BY_ID[kit.secondaryId].name+' · '+Math.floor(this.cacheHold/.75*100)+'%';
    if(this.cacheHold<.75)return;
    this.cacheHold=0;c.readyAt=this.matchElapsed+32;c.visited=true;
    c.kit=(c.kit+1)%fieldKits.length;
    this.localLoadout={...this.localLoadout,...kit,
      primaryAttachments:{...DEFAULT_ATTACHMENTS,optic:kit.primaryId==='sr_summit'?'sniper_8x':kit.primaryId==='dmr_rook'?'acog':'iron'},
      secondaryAttachments:{...DEFAULT_SECONDARY_ATTACHMENTS,optic:'iron'}};
    this.activeSlot=0;this.adsToggled=false;this.inspectTimer=0;
    this.equipCurrentWeapon(true);
    this.playerHealth=this.maxHealthSetting;
    this.showAnnouncement(kit.name.toUpperCase()+' · KIT EQUIPPED');
    soundEngine.playReload('in');
    soundEngine.playAnnouncerStinger('capture');
  }
  private pendingAirstrikes: PendingAirstrikeStrike[] = [];

  // Mode & Match State
  private enginePhase: 'tour' | 'playing' | 'paused' | 'gameover' = 'tour';
  private tourAngle = 0;
  private modeId: GameModeId = 'tdm';
  private botDifficulty: BotDifficulty = 'regular';
  private maxHealthSetting: HealthPreset = 100;
  private headshotsOnly = false;
  private modeState: MatchModeState;
  private matchElapsed = 0;
  private sndIntermissionTimer = 0;
  private sndIntermissionBanner = '';
  private localName = 'OPERATOR';
  private localTeam: TeamId = 'alpha';
  private localPrestige = 0;
  private localLevel = 1;
  private localLoadout!: LoadoutSlot;
  private settings: GameSettings;

  // Local Player Physics & Combat State
  private playerPos: Vec3 = { x: -16, y: 0, z: -16 };
  private playerVel: Vec3 = { x: 0, y: 0, z: 0 };
  private playerYaw = 0;
  private playerPitch = 0;
  private smoothCamYaw = 0;
  private smoothCamPitch = 0;
  private smoothEyeHeight = 1.58;
  private shakePhase = 0;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private mantling = false;
  private mantleElapsed = 0;
  private mantleDuration = 0.34;
  private mantleStart: Vec3 = { x: 0, y: 0, z: 0 };
  private mantleTarget: Vec3 = { x: 0, y: 0, z: 0 };
  private crouching = false;
  private crouchLerp = 0;
  private leanLerp = 0;
  private slideTimer = 0;
  private slideBlend = 0;
  private slideDirX = 0;
  private slideDirZ = -1;
  private wasSprintingLastFrame = false;
  private sprintToFireTimer = 0;
  private meleeTimer = 0;
  private meleeCooldown = 0;
  private playerHealth = 100;
  private playerAlive = true;
  private respawnTimer = 0;
  private regenDelay = 0;
  private localKills = 0;
  private localDeaths = 0;
  private localAssists = 0;
  private localHeadshots = 0;
  private localScore = 0;
  private localStreak = 0;
  private localBestStreak = 0;
  private lastKillerId: string | null = null;
  private shotsFired = 0;
  private shotsHit = 0;
  private localPlants = 0;
  private localDefuses = 0;
  private localCaptures = 0;
  private localDoubleKills = 0;
  private localMultiKills = 0;
  private weaponKills: Record<string, number> = {};
  private localDamageOnBots: Map<string, number> = new Map();
  private recentKillTimestamps: number[] = [];
  private footstepAccum = 0;
  private weaponBobPhase = 0;

  // Killstreaks, Death Cam, Medals & Weapon Inspect
  private uavReady = false;
  private counterUavReady = false;
  private airstrikeReady = false;
  private uavActiveTimer = 0;
  private counterUavActiveTimer = 0;
  private airstrikeIncomingTimer = 0;
  private deathCam: DeathCamInfo | null = null;
  private deathCamKillerPos: Vec3 | null = null;
  private medals: MedalPopup[] = [];
  private floatingDamage: FloatingDamageEvent[] = [];
  private inspectTimer = 0;
  private readonly inspectDuration = 2.4;
  private dpadLeftHoldTimer = 0;

  // Weapon slot state & recoil pattern recovery
  private activeSlot: 0 | 1 = 0;
  private slotAmmo: [number, number] = [30, 12];
  private slotReserve: [number, number] = [120, 48];
  private fireCooldown = 0;
  private semiLocked = false;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadDuration = 2.0;
  private reloadStageFlags: [boolean, boolean, boolean] = [false, false, false];
  private adsFactor = 0;
  private debugAdsLock: boolean | null = null;
  private debugFreezeSway = false;
  private debugTuning: GunDebugTuning | null = null;
  private debugReticleTuning: ReticleTuning | null = null;
  private sightSandboxMode = false;
  private burstShotIndex = 0;
  private timeSinceLastShot = 1;
  private pendingRecoilPitch = 0;
  private pendingRecoilYaw = 0;
  private recoilKickPos = 0;
  private recoilKickPitch = 0;
  private weaponStrafeRoll = 0;
  private weaponSwayX = 0;
  private weaponSwayY = 0;
  private sprintBlend = 0;
  private cameraTrauma = 0;
  private hitstopTimer = 0;
  private lethalCount = 1;
  private tacticalCount = 1;
  private flashAlpha = 0;
  private bombHoldProgress = 0;
  private bombBeepAccum = 0;

  // Feedback, XP Feed & HUD Callbacks
  private hitMarker: 'none' | 'hit' | 'headshot' | 'kill' = 'none';
  private hitMarkerTime = 0;
  private damageIndicatorAngle: number | null = null;
  private damageIndicatorAlpha = 0;
  private announcement: string | null = null;
  private announcementTimer = 0;
  private killFeed: KillFeedItem[] = [];
  private xpFeed: XpFeedItem[] = [];
  private xpItemAgg: Map<string, { label: string; count: number; xp: number }> = new Map();
  private matchLiveXpEarned = 0;
  private levelUpToast: { level: number; prestige: number; timestamp: number } | null = null;
  private matchXpSummary: MatchXpBreakdown | null = null;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onPauseRequested: () => void;
  private onResumeRequested?: () => void;
  private onMatchOver: (hud: HudSnapshot) => void;
  private onCareerEvent?: (ev: CareerMatchEvent) => void;
  private onMatchSummary?: (summary: MatchCareerDelta) => void;
  private onCampaignComplete?: (result: CampaignCompleteResult) => void;

  // Story Campaign state
  private campaignMission: CampaignMissionDef | null = null;
  private campaignRuntime: {
    kills: number;
    waveIndex: number;
    pendingSpawns: number;
    spawnCounter: number;
    stage: 1 | 2 | 3;
    hardpointSec: number;
    timerSec: number;
    bossBotId: string | null;
    bossEliminated: boolean;
    headshotBonusXpEarned: number;
    radioBannerText: string | null;
    radioBannerTimer: number;
    status: 'active' | 'accomplished' | 'failed';
    failReason?: string;
    starsEarned: 0 | 1 | 2 | 3;
    xpAwarded: number;
    clearTimeSec: number;
    defuseHoldProgress: number;
  } | null = null;

  // Input, Touch & Gamepad tracking
  private keys = new Set<string>();
  private touchInput: TouchControlState = { moveX: 0, moveY: 0, sprint: false, fire: false, ads: false };
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private adsToggled = false;
  private sprintToggled = false;
  private activeInputDevice: InputDeviceKind = 'kbm';
  private controllerConnected = false;
  private gamepadScoreboardHeld = false;
  private gamepadInteractHeld = false;
  private prevGamepadJumpHeld = false;
  private pauseDebounceUntil = 0;
  private pointerLocked = false;
  private exitingLockProgrammatically = false;
  private dragAimActive = false;
  private lastMouseX: number | null = null;
  private lastMouseY: number | null = null;
  private matchStartTimestamp = 0;

  // Loop & Timing
  private frameId = 0;
  private lastTime = 0;
  private hudPublishAccum = 0;
  private netSyncAccum = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private perfTier = 0;
  private lowFpsStrikes = 0;
  private disposed = false;

  // Bound event listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleMouseMoveBound: (e: MouseEvent) => void;
  private handleMouseDownBound: (e: MouseEvent) => void;
  private handleMouseUpBound: (e: MouseEvent) => void;
  private handleContextMenuBound: (e: MouseEvent) => void;
  private handlePointerLockBound: () => void;
  private handleBlurBound: () => void;

  constructor(
    container: HTMLElement,
    initialMapId: string,
    initialLoadout: LoadoutSlot,
    initialSettings: GameSettings,
    callbacks: VanguardEngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.localLoadout = initialLoadout;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onPauseRequested = callbacks.onPauseRequested;
    this.onResumeRequested = callbacks.onResumeRequested;
    this.onMatchOver = callbacks.onMatchOver;
    this.onCareerEvent = callbacks.onCareerEvent;
    this.onMatchSummary = callbacks.onMatchSummary;
    this.onCampaignComplete = callbacks.onCampaignComplete;
    this.onMatchSummary = callbacks.onMatchSummary;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      (Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''));

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    const gpuMaxAniso = this.renderer.capabilities.getMaxAnisotropy();
    setVisualRegistryAnisotropy(gpuMaxAniso);
    setRealAssetsMaxAnisotropy(gpuMaxAniso);
    this.applyPixelRatio();
    const initialShadowRes = this.getShadowResolution();
    this.renderer.shadowMap.enabled = initialShadowRes > 0;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, width / height, 0.03, 380);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Default to direct hardware WebGL + ACESFilmicToneMapping + native MSAA (2.5-3x faster on phones, DeX, and laptops);
    // only engage heavy multi-pass Bloom/SMAA EffectComposer when desktop user explicitly selects Ultra shadows.
    const enableHeavyPostFx =
      !this.isSoftwareGl && !this.isMobileDevice && this.settings.shadowQuality === 'ultra';
    this.postfx = new TacticalPostProcessor(
      this.renderer,
      this.scene,
      this.camera,
      width,
      height,
      !enableHeavyPostFx,
      this.settings.antialias,
    );
    this.postfx.setQuality(this.settings.dynamicLighting, this.settings.antialias);

    // Preload rigged Soldier.glb in background so bots & peers upgrade immediately
    if (typeof window !== 'undefined') {
      void preloadSoldierTemplate();
    }

    // Attach weapon viewmodel rig to camera
    this.camera.add(this.weaponHolder);
    this.weaponHolder.visible = false;

    // Procedural RoomEnvironment for crisp PBR metallic reflections on weapons & steel containers
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // Warm key directional light + cool HemisphereLight fill
    this.hemiLight = new THREE.HemisphereLight(0xa8c6e8, 0x3d3f44, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe7c4, 2.2);
    this.keyLight.position.set(32, 48, 24);
    this.keyLight.castShadow = initialShadowRes > 0;
    const initMapSize = initialShadowRes > 0 ? initialShadowRes : 2048;
    this.keyLight.shadow.mapSize.set(initMapSize, initMapSize);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 160;
    const d = 42;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.keyLight.shadow.radius = 2.5;
    this.scene.add(this.keyLight);

    // Opposite cool atmospheric rim light (no shadow cost)
    this.rimLight = new THREE.DirectionalLight(0x8db8e6, 0.45);
    this.rimLight.position.set(-28, 22, -24);
    this.scene.add(this.rimLight);

    // Dynamic muzzle flash light attached to camera
    this.muzzleLight = new THREE.PointLight(0xffb347, 0, 16, 1.8);
    this.muzzleLight.position.set(0.22, -0.1, -0.95);
    this.muzzleLight.visible = false;
    this.camera.add(this.muzzleLight);

    // Pooled dynamic explosion flash light (bursts & decays smoothly on grenade/rocket/bomb detonation)
    this.explosionLight = new THREE.PointLight(0xff9238, 0, 28, 1.5);
    this.explosionLight.visible = false;
    this.scene.add(this.explosionLight);

    // Planted S&D tactical charge mesh + blinking red tick PointLight
    this.bombMesh = new THREE.Group();
    const bombCase = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.65, metalness: 0.5 }),
    );
    this.bombMesh.add(bombCase);
    this.bombLedMat = new THREE.MeshStandardMaterial({
      color: 0xff2b2b,
      emissive: 0xff1e1e,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const bombLed = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), this.bombLedMat);
    bombLed.position.set(0, 0.1, 0);
    this.bombMesh.add(bombLed);
    this.bombMesh.visible = false;
    this.scene.add(this.bombMesh);

    this.bombLight = new THREE.PointLight(0xff2626, 0, 14, 1.6);
    this.bombLight.visible = false;
    this.scene.add(this.bombLight);

    // Pooled Spark / Impact InstancedMesh (64 slots, per-surface instanceColor, zero GC)
    const sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.095);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sparkInstanced = new THREE.InstancedMesh(sparkGeo, sparkMat, 64);
    this.sparkInstanced.frustumCulled = false;
    this.tempColor.setHex(0xffd068);
    for (let i = 0; i < 64; i++) {
      this.sparkPool.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.3,
        scale: 1,
      });
      this.dummyPos.set(0, -100, 0);
      this.dummyScale.setScalar(0.001);
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.sparkInstanced.setMatrixAt(i, this.dummyMatrix);
      this.sparkInstanced.setColorAt(i, this.tempColor);
    }
    this.sparkInstanced.instanceMatrix.needsUpdate = true;
    if (this.sparkInstanced.instanceColor) this.sparkInstanced.instanceColor.needsUpdate = true;
    this.scene.add(this.sparkInstanced);

    // Pooled spinning metallic brass shell casings (32 slots)
    const shellGeo = new THREE.CylinderGeometry(0.006, 0.0065, 0.026, 8);
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xd9b04c,
      roughness: 0.25,
      metalness: 0.92,
    });
    this.shellInstanced = new THREE.InstancedMesh(shellGeo, shellMat, 32);
    this.shellInstanced.frustumCulled = false;
    for (let i = 0; i < 32; i++) {
      this.shellPool.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        life: 0,
        bounces: 0,
      });
      this.dummyPos.set(0, -100, 0);
      this.dummyScale.setScalar(0.001);
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.shellInstanced.setMatrixAt(i, this.dummyMatrix);
    }
    this.shellInstanced.instanceMatrix.needsUpdate = true;
    this.scene.add(this.shellInstanced);

    // Pooled muzzle smoke & wall impact dust sprites (128 slots)
    const combatTex = getSharedCombatTextures();
    for (let i = 0; i < 128; i++) {
      const mat = new THREE.SpriteMaterial({
        map: combatTex.smokePuff,
        color: 0xd8dce0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.position.set(0, -100, 0);
      this.scene.add(sprite);
      this.puffPool.push({
        sprite,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        startScale: 0.14,
        endScale: 0.5,
        baseOpacity: 0.35,
      });
    }

    // Pooled crisp bullet hole decals (64 ring-buffer slots)
    this.decalGeo = new THREE.PlaneGeometry(0.14, 0.14);
    this.decalMat = new THREE.MeshBasicMaterial({
      map: combatTex.bulletDecal,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    for (let i = 0; i < 64; i++) {
      const decal = new THREE.Mesh(this.decalGeo, this.decalMat);
      decal.visible = false;
      this.scene.add(decal);
      this.decalPool.push(decal);
    }

    // Load initial map for background title tour
    this.layout = getMapLayout(initialMapId);
    this.modeState = createInitialModeState('tdm', this.layout.zones);
    this.loadMap(initialMapId);

    // Bind listeners
    this.handleResizeBound = this.onResize.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleMouseMoveBound = this.onMouseMove.bind(this);
    this.handleMouseDownBound = this.onMouseDown.bind(this);
    this.handleMouseUpBound = this.onMouseUp.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => {
      if (this.enginePhase === 'playing') e.preventDefault();
    };
    this.handlePointerLockBound = () => {
      const wasLocked = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      if (
        wasLocked &&
        !this.pointerLocked &&
        this.enginePhase === 'playing' &&
        performance.now() >= this.pauseDebounceUntil &&
        !this.exitingLockProgrammatically
      ) {
        this.pauseDebounceUntil = performance.now() + 220;
        this.onPauseRequested();
      }
    };
    this.handleBlurBound = () => {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.adsToggled = false;
      this.sprintToggled = false;
      this.dragAimActive = false;
      this.lastMouseX = null;
      this.lastMouseY = null;
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('mousemove', this.handleMouseMoveBound);
    window.addEventListener('mousedown', this.handleMouseDownBound);
    window.addEventListener('mouseup', this.handleMouseUpBound);
    window.addEventListener('contextmenu', this.handleContextMenuBound);
    document.addEventListener('pointerlockchange', this.handlePointerLockBound);
    window.addEventListener('blur', this.handleBlurBound);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.tick();
  }

  private applyPixelRatio(): void {
    if (this.isSoftwareGl || this.perfTier >= 1) {
      this.renderer.setPixelRatio(1);
    } else if (this.isMobileDevice) {
      const scale = Math.max(0.5, Math.min(1.5, this.settings.resolutionScale || 1.0));
      const scaled = Math.min((window.devicePixelRatio || 1) * scale, 1.35);
      this.renderer.setPixelRatio(scaled);
    } else {
      const scale = Math.max(0.5, Math.min(2.0, this.settings.resolutionScale || 1.0));
      const scaled = Math.min((window.devicePixelRatio || 1) * scale, 1.75);
      this.renderer.setPixelRatio(scaled);
    }
  }

  private getShadowResolution(): number {
    if (this.isSoftwareGl || this.perfTier >= 2) return 0;
    const quality = this.settings.shadowQuality;
    if (quality === 'off' || (!quality && !this.settings.shadows)) return 0;
    if (this.perfTier === 1) return 512;
    if (this.isMobileDevice) {
      return quality === 'medium' ? 512 : 1024;
    }
    if (quality === 'medium') return 1024;
    if (quality === 'ultra') return 4096;
    return 1024;
  }

  private applyShadowSettings(): void {
    const res = this.getShadowResolution();
    const shadowsOn = res > 0;
    const prevEnabled = this.renderer.shadowMap.enabled;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.keyLight.castShadow = shadowsOn;

    if (
      shadowsOn &&
      (this.keyLight.shadow.mapSize.width !== res || this.keyLight.shadow.mapSize.height !== res)
    ) {
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
      this.keyLight.shadow.mapSize.set(res, res);
      this.renderer.shadowMap.needsUpdate = true;
    } else if (prevEnabled !== shadowsOn) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.builtMap && prevEnabled !== shadowsOn) {
      this.builtMap.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !obj.userData.noShadow) {
          obj.receiveShadow = shadowsOn;
          if (obj.geometry && !(obj.geometry instanceof THREE.PlaneGeometry)) {
            obj.castShadow = shadowsOn;
          }
        }
      });
    }
  }

  private applyAtmosphereSettings(): void {
    const preset = this.layout.preset;
    this.scene.fog = this.settings.fogParticles
      ? new THREE.FogExp2(preset.fogColor, preset.fogDensity)
      : null;
    this.builtMap?.updateAtmosphere(0, this.settings.fogParticles, this.settings.dynamicLighting);
    if (!this.settings.dynamicLighting) {
      this.muzzleLight.intensity = 0;
      this.muzzleLight.visible = false;
      this.explosionLight.intensity = 0;
      this.explosionLight.visible = false;
      this.explosionLightIntensity = 0;
      this.bombLight.intensity = 0;
      this.bombLight.visible = false;
    }
  }

  public applySettings(newSettings: GameSettings): void {
    this.settings = { ...newSettings };
    if (newSettings.botDifficulty) {
      this.botDifficulty = newSettings.botDifficulty;
    }
    soundEngine.updateSettings(this.settings);
    this.applyPixelRatio();
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.postfx.setSize(width, height, this.renderer.getPixelRatio());
    this.postfx.setQuality(this.settings.dynamicLighting, this.settings.antialias);
    this.applyShadowSettings();
    this.applyAtmosphereSettings();
    if (this.adsFactor < 0.05) {
      this.camera.fov = this.settings.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  public loadMap(mapId: string): void {
    if (this.builtMap) {
      this.scene.remove(this.builtMap.group);
      this.builtMap.dispose();
      this.builtMap = null;
    }

    this.layout = getMapLayout(mapId);
    const preset = this.layout.preset;
    this.minimapColliders = this.layout.colliders
      .filter((c) => c.collidable !== false && c.h >= 0.65 && c.y < 3.6 && c.material !== 'roof')
      .map((c) => ({
        x: c.x,
        z: c.z,
        w: c.w,
        d: c.d,
        material: c.material,
        rotY: c.rotY,
      }));

    this.scene.background = new THREE.Color(preset.skyColor);
    this.scene.backgroundIntensity = 1.0;
    this.scene.backgroundBlurriness = 0.0;
    this.scene.fog = this.settings.fogParticles
      ? new THREE.FogExp2(preset.fogColor, preset.fogDensity)
      : null;
    this.keyLight.color.set(preset.sunColor);
    this.keyLight.intensity = preset.sunIntensity;
    this.hemiLight.color.set(preset.hemiSky);
    this.hemiLight.groundColor.set(preset.hemiGround);
    this.rimLight.color.set(preset.hemiSky).lerp(new THREE.Color(0x9ac5f4), 0.35);

    // Tight shadow frustum fitted dynamically to the loaded map bounds
    const spanX = preset.bounds.maxX - preset.bounds.minX;
    const spanZ = preset.bounds.maxZ - preset.bounds.minZ;
    const shadowExtent = Math.max(26, Math.max(spanX, spanZ) * 0.62);
    this.keyLight.shadow.camera.left = -shadowExtent;
    this.keyLight.shadow.camera.right = shadowExtent;
    this.keyLight.shadow.camera.top = shadowExtent;
    this.keyLight.shadow.camera.bottom = -shadowExtent;
    this.keyLight.shadow.camera.far = Math.max(150, shadowExtent * 3.2);
    this.keyLight.shadow.camera.updateProjectionMatrix();

    // Clear previous map decals & transient puffs
    this.resetCombatPools();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const shadowsOn = this.getShadowResolution() > 0;
    this.builtMap = buildMap3D(
      this.layout,
      maxAniso,
      shadowsOn,
      this.settings.dynamicLighting,
      this.settings.fogParticles,
    );
    this.scene.add(this.builtMap.group);

    // Load real 1K photographic CC0 Poly Haven HDRI skybox + PMREM reflections for this biome
    const token = ++this.hdriLoadToken;
    const activeBuiltMap = this.builtMap;
    if (typeof window !== 'undefined') {
      void loadBiomeHdri(preset.id, preset.biome, this.renderer).then((hdri) => {
        if (this.disposed || token !== this.hdriLoadToken || !hdri) return;
        this.scene.environment = hdri.envMap;
        if (preset.biome !== 'warehouse' && !isWildMap(preset.id)) {
          this.scene.background = hdri.background;
          this.scene.backgroundIntensity = hdri.backgroundIntensity;
          this.scene.backgroundBlurriness = hdri.backgroundBlurriness;
          if (activeBuiltMap.skyDomeMesh) {
            activeBuiltMap.skyDomeMesh.visible = false;
          }
        }
      });
    }
  }

  public startMatch(opts: MatchStartOptions): void {
    this.sightSandboxMode = false;
    this.campaignMission = null;
    this.campaignRuntime = null;
    soundEngine.unlock();
    this.clearDynamicEntities();

    if (this.layout.preset.id !== opts.mapId) {
      this.loadMap(opts.mapId);
    }

    this.modeId = opts.modeId;
    this.botDifficulty = opts.botDifficulty ?? this.settings.botDifficulty ?? 'regular';
    this.maxHealthSetting = opts.healthPreset ?? 100;
    this.headshotsOnly = Boolean(opts.headshotsOnly);
    this.localTeam = opts.localTeam;
    this.localName = opts.localName;
    if (typeof opts.localPrestige === 'number') this.localPrestige = opts.localPrestige;
    if (typeof opts.localLevel === 'number') this.localLevel = opts.localLevel;
    this.localLoadout = opts.loadout;
    this.caches=this.layout.colliders.filter(c=>c.id?.startsWith('cache_')).map((c,kit)=>({x:c.x,z:c.z,readyAt:0,kit,visited:false}));
    void preloadMatchVisualAssets(
      [sanitizeOperatorId(opts.loadout.operatorId ?? DEFAULT_OPERATOR_ID)],
      [opts.loadout.primaryId, opts.loadout.secondaryId],
    );
    this.modeState = createInitialModeState(this.modeId, this.layout.zones);
    if (typeof opts.customScoreLimit === 'number' && opts.customScoreLimit > 0) {
      this.modeState.scoreLimit = opts.customScoreLimit;
    }
    if (typeof opts.customTimeLimitSec === 'number' && opts.customTimeLimitSec > 0) {
      this.modeState.timeRemainingSec = opts.customTimeLimitSec;
    }
    this.matchElapsed = 0;
    this.sndIntermissionTimer = 0;
    this.sndIntermissionBanner = '';
    this.killFeed = [];
    this.xpFeed = [];
    this.xpItemAgg.clear();
    this.matchLiveXpEarned = 0;
    this.levelUpToast = null;
    this.matchXpSummary = null;
    this.localKills = 0;
    this.localDeaths = 0;
    this.localAssists = 0;
    this.localHeadshots = 0;
    this.localScore = 0;
    this.localStreak = 0;
    this.localBestStreak = 0;
    this.lastKillerId = null;
    this.uavReady = false;
    this.counterUavReady = false;
    this.airstrikeReady = false;
    this.uavActiveTimer = 0;
    this.counterUavActiveTimer = 0;
    this.airstrikeIncomingTimer = 0;
    this.deathCam = null;
    this.deathCamKillerPos = null;
    this.medals = [];
    this.floatingDamage = [];
    this.inspectTimer = 0;
    this.dpadLeftHoldTimer = 0;
    this.touchInput = { moveX: 0, moveY: 0, sprint: false, fire: false, ads: false };
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.localPlants = 0;
    this.localDefuses = 0;
    this.localCaptures = 0;
    this.localDoubleKills = 0;
    this.localMultiKills = 0;
    this.weaponKills = {};
    this.localDamageOnBots.clear();
    this.recentKillTimestamps = [];
    this.activeSlot = 0;
    this.flashAlpha = 0;
    this.hitMarker = 'none';
    this.damageIndicatorAlpha = 0;
    this.bombMesh.visible = false;
    this.bombLight.visible = false;
    this.bombLight.intensity = 0;
    this.explosionLight.visible = false;
    this.explosionLight.intensity = 0;
    this.explosionLightIntensity = 0;
    this.pauseDebounceUntil = performance.now() + 200;

    // Spawn local player at team spawn facing open arena
    this.respawnLocalPlayer(true);
    this.equipCurrentWeapon(true);

    // Spawn smart AI bots with strict allocation: min 1 enemy bot, max 11 total bots across both teams
    const opposingTeam: TeamId = this.localTeam === 'alpha' ? 'bravo' : 'alpha';
    let alphaBots = 0;
    let bravoBots = 0;

    if (opts.friendlyBotCount !== undefined || opts.enemyBotCount !== undefined) {
      const alloc = clampBotTeamAllocation(
        opts.friendlyBotCount ?? 0,
        opts.enemyBotCount ?? MIN_ENEMY_BOTS,
        'enemy',
      );
      if (this.modeId === 'ffa') {
        const ffaBots = Math.max(MIN_ENEMY_BOTS, Math.min(MAX_TOTAL_BOTS, alloc.totalBots));
        alphaBots = ffaBots;
        bravoBots = 0;
      } else {
        alphaBots = this.localTeam === 'alpha' ? alloc.friendlyBots : alloc.enemyBots;
        bravoBots = opposingTeam === 'bravo' ? alloc.enemyBots : alloc.friendlyBots;
      }
    } else {
      const clampedTotal = Math.max(MIN_ENEMY_BOTS, Math.min(MAX_TOTAL_BOTS, opts.botCount));
      const fallbackFriendly = this.modeId === 'ffa' ? 0 : Math.floor((clampedTotal - 1) / 2);
      const fallbackEnemy = clampedTotal - fallbackFriendly;
      const alloc = clampBotTeamAllocation(fallbackFriendly, fallbackEnemy, 'enemy');
      if (this.modeId === 'ffa') {
        alphaBots = alloc.totalBots;
        bravoBots = 0;
      } else {
        alphaBots = this.localTeam === 'alpha' ? alloc.friendlyBots : alloc.enemyBots;
        bravoBots = opposingTeam === 'bravo' ? alloc.enemyBots : alloc.friendlyBots;
      }
    }

    let botIndex = 0;
    const spawnTeamBot = (team: TeamId) => {
      const sp = selectBestSpawn(this.layout.spawns, team, this.modeId !== 'ffa', [], true);
      const jitterX = (Math.random() - 0.5) * 2.2;
      const jitterZ = (Math.random() - 0.5) * 2.2;
      const assignedIndex = botIndex++;
      const bot = createBotEntity(
        assignedIndex,
        team,
        {
          x: sp.x + jitterX,
          y: 0,
          z: sp.z + jitterZ,
          yaw: sp.yaw,
        },
        this.maxHealthSetting,
      );
      this.bots.push(bot);
      const av = buildOperatorAvatar(team, { isBot: true, botIndex: assignedIndex });
      av.root.position.set(bot.x, bot.y, bot.z);
      av.root.rotation.y = bot.yaw;
      this.scene.add(av.root);
      this.botAvatars.set(bot.id, av);
    };

    for (let i = 0; i < alphaBots; i++) spawnTeamBot('alpha');
    for (let i = 0; i < bravoBots; i++) spawnTeamBot('bravo');

    this.enginePhase = 'playing';
    this.matchStartTimestamp = performance.now();
    this.weaponHolder.visible = true;
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.adsToggled = false;
    this.sprintToggled = false;
    this.dragAimActive = false;
    this.lastMouseX = null;
    this.lastMouseY = null;
    this.playerPitch = 0;
    this.smoothCamYaw = this.playerYaw;
    this.smoothCamPitch = 0;
    this.smoothEyeHeight = 1.58;
    this.showAnnouncement(`${this.layout.preset.name.toUpperCase()} · ${this.modeId.toUpperCase()}`);
    soundEngine.playAnnouncerCallout(this.modeId);
    this.updateZoneVisuals();

    // Immediately snap camera & weapon viewmodel to spawned first-person pose and render frame 0
    this.camera.position.set(this.playerPos.x, this.playerPos.y + 1.58, this.playerPos.z);
    this.camera.rotation.set(0, this.playerYaw, 0);
    this.weaponHolder.position.set(0.22, -0.19, -0.4);
    this.weaponHolder.rotation.set(0, 0, 0);
    this.renderer.render(this.scene, this.camera);

    this.publishHudSnapshot();
  }

  public notifyLevelUp(level: number, prestige: number): void {
    this.localLevel = level;
    this.localPrestige = prestige;
    this.levelUpToast = { level, prestige, timestamp: performance.now() };
    this.publishHudSnapshot();
  }

  public setMatchXpSummary(summary: MatchXpBreakdown | null): void {
    this.matchXpSummary = summary;
    if (this.enginePhase === 'gameover') {
      this.publishHudSnapshot();
    }
  }

  public setLocalCareerMeta(level: number, prestige: number): void {
    this.localLevel = level;
    this.localPrestige = prestige;
  }

  public startCampaignMission(opts: CampaignStartOptions): void {
    this.sightSandboxMode = false;
    const mission = opts.mission;
    soundEngine.unlock();
    this.clearDynamicEntities();

    if (this.layout.preset.id !== mission.mapId) {
      this.loadMap(mission.mapId);
    }

    // Build assigned mission loadout unless operator opted into Custom Loadout
    let activeLoadout: LoadoutSlot = opts.loadout;
    if (!opts.useCustomLoadout) {
      const primaryDef = WEAPON_BY_ID[mission.assignedPrimaryId];
      const baseAtt = {
        ...DEFAULT_ATTACHMENTS,
        optic: primaryDef?.weaponClass === 'Sniper' ? ('sniper_8x' as const) : ('red_dot' as const),
        ...(mission.assignedAttachments ?? {}),
      };
      activeLoadout = {
        ...opts.loadout,
        name: `${mission.code} Assigned`,
        primaryId: mission.assignedPrimaryId,
        primaryAttachments: baseAtt,
        secondaryId: mission.assignedSecondaryId,
        secondaryAttachments: { ...DEFAULT_SECONDARY_ATTACHMENTS },
      };
    }

    this.campaignMission = mission;
    const underlyingMode: GameModeId =
      mission.objectiveType === 'defuse'
        ? 'snd'
        : mission.objectiveType === 'hardpoint'
        ? 'hardpoint'
        : 'tdm';

    this.modeId = underlyingMode;
    this.botDifficulty = mission.botDifficulty;
    this.maxHealthSetting = 100;
    this.headshotsOnly = false;
    this.localTeam = 'alpha';
    this.localName = opts.localName;
    if (typeof opts.localPrestige === 'number') this.localPrestige = opts.localPrestige;
    if (typeof opts.localLevel === 'number') this.localLevel = opts.localLevel;
    this.localLoadout = activeLoadout;
    this.caches=this.layout.colliders.filter(c=>c.id?.startsWith('cache_')).map((c,kit)=>({x:c.x,z:c.z,readyAt:0,kit,visited:false}));
    void preloadMatchVisualAssets(
      [sanitizeOperatorId(activeLoadout.operatorId ?? DEFAULT_OPERATOR_ID)],
      [activeLoadout.primaryId, activeLoadout.secondaryId],
    );
    this.modeState = createInitialModeState(this.modeId, this.layout.zones);
    this.modeState.scoreLimit = 9999;
    this.modeState.timeRemainingSec = mission.timeLimitSec;
    this.matchElapsed = 0;
    this.sndIntermissionTimer = 0;
    this.sndIntermissionBanner = '';
    this.killFeed = [];
    this.xpFeed = [];
    this.xpItemAgg.clear();
    this.matchLiveXpEarned = 0;
    this.levelUpToast = null;
    this.matchXpSummary = null;
    this.localKills = 0;
    this.localDeaths = 0;
    this.localAssists = 0;
    this.localHeadshots = 0;
    this.localScore = 0;
    this.localStreak = 0;
    this.localBestStreak = 0;
    this.lastKillerId = null;
    this.uavReady = false;
    this.counterUavReady = false;
    this.airstrikeReady = false;
    this.uavActiveTimer = 0;
    this.counterUavActiveTimer = 0;
    this.airstrikeIncomingTimer = 0;
    this.deathCam = null;
    this.deathCamKillerPos = null;
    this.medals = [];
    this.floatingDamage = [];
    this.inspectTimer = 0;
    this.dpadLeftHoldTimer = 0;
    this.touchInput = { moveX: 0, moveY: 0, sprint: false, fire: false, ads: false };
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.localPlants = 0;
    this.localDefuses = 0;
    this.localCaptures = 0;
    this.localDoubleKills = 0;
    this.localMultiKills = 0;
    this.weaponKills = {};
    this.localDamageOnBots.clear();
    this.recentKillTimestamps = [];
    this.activeSlot = 0;
    this.flashAlpha = 0;
    this.hitMarker = 'none';
    this.damageIndicatorAlpha = 0;
    this.bombMesh.visible = false;
    this.bombLight.visible = false;
    this.bombLight.intensity = 0;
    this.explosionLight.visible = false;
    this.explosionLight.intensity = 0;
    this.explosionLightIntensity = 0;
    this.pauseDebounceUntil = performance.now() + 200;

    this.respawnLocalPlayer(true);
    this.equipCurrentWeapon(true);

    // Initialize Campaign mission runtime
    const initialQuota =
      mission.objectiveType === 'waves'
        ? mission.waveCounts?.[0] ?? 5
        : mission.objectiveType === 'hvt'
        ? Math.max(0, mission.targetKills - 1) // 8 guards + 1 HVT boss
        : mission.objectiveType === 'hardpoint'
        ? 999
        : mission.targetKills;

    this.campaignRuntime = {
      kills: 0,
      waveIndex: 0,
      pendingSpawns: initialQuota,
      spawnCounter: 0,
      stage: 1,
      hardpointSec: 0,
      timerSec: mission.timeLimitSec,
      bossBotId: null,
      bossEliminated: false,
      headshotBonusXpEarned: 0,
      radioBannerText: mission.radioIntro,
      radioBannerTimer: 3.6,
      status: 'active',
      starsEarned: 0,
      xpAwarded: 0,
      clearTimeSec: 0,
      defuseHoldProgress: 0,
    };

    // Setup mission-specific world objectives & initial enemies
    if (mission.objectiveType === 'defuse') {
      this.armCampaignWarhead(mission.timeLimitSec);
    } else if (mission.objectiveType === 'hardpoint') {
      // Activate center Hardpoint zone
      this.modeState.zones.forEach((z, idx) => {
        z.active = idx === 0;
        z.owner = 'neutral';
      });
    }

    // Spawn initial active enemy squad (cap simultaneous enemies to 4-5 for crisp pacing)
    const initialBatch = Math.min(mission.objectiveType === 'waves' ? 5 : 4, this.campaignRuntime.pendingSpawns);
    for (let i = 0; i < initialBatch; i++) {
      this.spawnCampaignEnemy(mission);
      this.campaignRuntime.pendingSpawns = Math.max(0, this.campaignRuntime.pendingSpawns - 1);
    }

    // For M07 (HVT Commander), spawn the 300 HP HVT Commander immediately with escort
    if (mission.objectiveType === 'hvt' && mission.boss) {
      this.spawnCampaignBoss(mission.boss);
    }

    this.enginePhase = 'playing';
    this.matchStartTimestamp = performance.now();
    this.weaponHolder.visible = true;
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.adsToggled = false;
    this.sprintToggled = false;
    this.dragAimActive = false;
    this.lastMouseX = null;
    this.lastMouseY = null;
    this.playerPitch = 0;
    this.smoothCamYaw = this.playerYaw;
    this.smoothCamPitch = 0;
    this.smoothEyeHeight = 1.58;
    this.showAnnouncement(`${mission.code} · ${mission.title.toUpperCase()}`);
    soundEngine.playAnnouncerStinger('start');
    this.updateZoneVisuals();

    this.camera.position.set(this.playerPos.x, this.playerPos.y + 1.58, this.playerPos.z);
    this.camera.rotation.set(0, this.playerYaw, 0);
    this.weaponHolder.position.set(0.22, -0.19, -0.4);
    this.weaponHolder.rotation.set(0, 0, 0);
    this.renderer.render(this.scene, this.camera);

    this.publishHudSnapshot();
  }

  private armCampaignWarhead(timerSec: number): void {
    const siteA = this.layout.zones.find((z) => z.id === 'A') ?? this.layout.zones[0];
    const px = siteA?.x ?? 0;
    const pz = siteA?.z ?? 0;
    this.modeState.zones = [
      {
        id: 'A',
        label: 'WARHEAD',
        owner: 'bravo',
        capturingTeam: null,
        progress: 0,
        contested: false,
        x: px,
        z: pz,
        active: true,
      },
    ];
    this.modeState.bomb = {
      status: 'planted',
      site: 'A',
      timer: timerSec,
      actionProgress: 0,
      carrierId: null,
      plantPos: { x: px, y: 0, z: pz },
    };
    this.bombBlinkPulse = 1.0;
    this.bombBeepAccum = 0;
    this.updateZoneVisuals();
  }

  private spawnCampaignEnemy(mission: CampaignMissionDef): void {
    if (!this.campaignRuntime) return;
    const idx = this.campaignRuntime.spawnCounter++;
    const sp = selectBestSpawn(
      this.layout.spawns,
      'bravo',
      true,
      [{ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z }],
      false,
      this.layout.colliders,
    );
    const pool = mission.enemyWeaponPool && mission.enemyWeaponPool.length > 0 ? mission.enemyWeaponPool : undefined;
    const weaponId = pool ? pool[idx % pool.length] : undefined;
    const bot = createBotEntity(
      idx,
      'bravo',
      {
        x: sp.x + (Math.random() - 0.5) * 2.2,
        y: 0,
        z: sp.z + (Math.random() - 0.5) * 2.2,
        yaw: sp.yaw,
      },
      100,
      { weaponId },
    );
    this.bots.push(bot);
    const av = buildOperatorAvatar('bravo', { isBot: true, botIndex: idx });
    av.root.position.set(bot.x, bot.y, bot.z);
    av.root.rotation.y = bot.yaw;
    this.scene.add(av.root);
    this.botAvatars.set(bot.id, av);
  }

  private spawnCampaignBoss(boss: NonNullable<CampaignMissionDef['boss']>): void {
    if (!this.campaignRuntime) return;
    const idx = this.campaignRuntime.spawnCounter++;
    const sp = selectBestSpawn(
      this.layout.spawns,
      'bravo',
      true,
      [{ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z }],
      false,
      this.layout.colliders,
    );
    const bot = createBotEntity(
      idx,
      'bravo',
      {
        x: sp.x,
        y: 0,
        z: sp.z,
        yaw: sp.yaw,
      },
      boss.maxHealth,
      {
        name: boss.name,
        weaponId: boss.weaponId,
        archetype: 'anchor',
        isBoss: boss.kind,
        bossLabel: boss.name,
      },
    );
    this.bots.push(bot);
    this.campaignRuntime.bossBotId = bot.id;

    const av = buildOperatorAvatar('bravo', {
      isBot: true,
      botSkinId: boss.kind === 'juggernaut' ? 'bot_ironclad' : 'bot_shadow',
    });
    const bossScale = boss.kind === 'juggernaut' ? 1.22 : 1.12;
    av.root.scale.setScalar(bossScale);

    // Overhead diamond HVT / Juggernaut target beacon (no primitive box visor on hyper-realistic soldier!)
    const beaconGeo = new THREE.OctahedronGeometry(0.13, 0);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: boss.kind === 'juggernaut' ? 0xdc4437 : 0xe5a93c,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, 2.04, 0);
    av.bodyGroup.add(beacon);

    av.root.position.set(bot.x, bot.y, bot.z);
    av.root.rotation.y = bot.yaw;
    this.scene.add(av.root);
    this.botAvatars.set(bot.id, av);
  }

  private completeCampaignMission(): void {
    if (!this.campaignMission || !this.campaignRuntime || this.campaignRuntime.status !== 'active') return;
    const mission = this.campaignMission;
    const clearTimeSec = Math.max(1, Math.round(this.matchElapsed));
    const accuracyPct =
      this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 35;
    const stars = computeCampaignStars(mission, clearTimeSec, accuracyPct, this.localDeaths);
    const xpAwarded = mission.xpReward + this.campaignRuntime.headshotBonusXpEarned;

    this.campaignRuntime.status = 'accomplished';
    this.campaignRuntime.starsEarned = stars;
    this.campaignRuntime.xpAwarded = xpAwarded;
    this.campaignRuntime.clearTimeSec = clearTimeSec;
    this.modeState.matchOver = true;
    this.modeState.winner = this.localTeam;
    this.enginePhase = 'gameover';
    this.exitPointerLock();

    soundEngine.playAnnouncerCallout('match_won');
    this.onCampaignComplete?.({
      mission,
      stars,
      xpAwarded,
      clearTimeSec,
      accuracyPct,
      kills: this.localKills,
      headshots: this.localHeadshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      weaponKills: { ...this.weaponKills },
    });

    const finalSnap = this.buildHudSnapshot();
    this.onHudUpdate(finalSnap);
    this.onMatchOver(finalSnap);
  }

  private failCampaignMission(reason: string): void {
    if (!this.campaignMission || !this.campaignRuntime || this.campaignRuntime.status !== 'active') return;
    this.campaignRuntime.status = 'failed';
    this.campaignRuntime.failReason = reason;
    this.campaignRuntime.clearTimeSec = Math.max(1, Math.round(this.matchElapsed));
    this.modeState.matchOver = true;
    this.modeState.winner = 'bravo';
    this.enginePhase = 'gameover';
    this.exitPointerLock();

    soundEngine.playAnnouncerCallout('match_lost');
    const finalSnap = this.buildHudSnapshot();
    this.onHudUpdate(finalSnap);
    this.onMatchOver(finalSnap);
  }

  /**
   * Launches a completely silent, lightweight Sight Alignment Sandbox:
   * - Zero bots (bypasses MIN_ENEMY_BOTS match clamp)
   * - Zero match timer countdown / objective simulation
   * - Zero damage / death / announcer audio or HUD banners
   */
  public startSightSandbox(opts: {
    mapId: string;
    loadout: LoadoutSlot;
    localName: string;
    weaponId: string;
    opticId: OpticId;
  }): void {
    this.sightSandboxMode = true;
    this.campaignMission = null;
    this.campaignRuntime = null;
    this.clearDynamicEntities();

    if (this.layout.preset.id !== opts.mapId) {
      this.loadMap(opts.mapId);
    }

    this.modeId = 'tdm';
    this.maxHealthSetting = 100;
    this.headshotsOnly = false;
    this.localTeam = 'alpha';
    this.localName = opts.localName;
    this.activeSlot = 0;
    this.localLoadout = {
      ...opts.loadout,
      primaryId: WEAPON_BY_ID[opts.weaponId] ? opts.weaponId : opts.loadout.primaryId,
      primaryAttachments: {
        ...opts.loadout.primaryAttachments,
        optic: opts.opticId,
      },
    };
    this.modeState = createInitialModeState('tdm', this.layout.zones);
    this.matchElapsed = 0;
    this.announcement = null;
    this.announcementTimer = 0;
    this.killFeed = [];
    this.xpFeed = [];
    this.medals = [];
    this.floatingDamage = [];
    this.deathCam = null;
    this.flashAlpha = 0;
    this.hitMarker = 'none';
    this.damageIndicatorAlpha = 0;
    this.bombMesh.visible = false;
    this.bombLight.visible = false;
    this.bombLight.intensity = 0;
    this.explosionLight.visible = false;
    this.explosionLight.intensity = 0;
    this.explosionLightIntensity = 0;
    this.bots = [];

    this.respawnLocalPlayer(true);
    this.equipCurrentWeapon(true);

    this.enginePhase = 'playing';
    this.matchStartTimestamp = performance.now();
    this.weaponHolder.visible = true;
    this.exitPointerLock();
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.adsToggled = false;
    this.sprintToggled = false;
    this.dragAimActive = false;
    this.lastMouseX = null;
    this.lastMouseY = null;
    this.playerPitch = 0;
    this.smoothCamYaw = this.playerYaw;
    this.smoothCamPitch = 0;
    this.smoothEyeHeight = 1.58;
    this.debugAdsLock = true;
    this.debugFreezeSway = true;
    this.syncDebugWeaponPoseImmediate();
    this.publishHudSnapshot();
  }

  /** Cleanly exits Sight Alignment Sandbox and disposes all viewmodel geometries, materials, and transient FX. */
  public exitSightSandbox(): void {
    this.sightSandboxMode = false;
    this.debugAdsLock = null;
    this.debugFreezeSway = false;
    this.debugTuning = null;
    this.debugReticleTuning = null;
    if (this.camera.fov !== this.settings.fov) {
      this.camera.fov = this.settings.fov;
      this.camera.updateProjectionMatrix();
    }
    this.setTourMode();
  }

  public isSightSandbox(): boolean {
    return this.sightSandboxMode;
  }

  private disposeCurrentViewModel(): void {
    if (this.viewModel) {
      this.weaponHolder.remove(this.viewModel.root);
      this.viewModel.dispose();
      this.viewModel = null;
    }
  }

  public setTourMode(): void {
    this.sightSandboxMode = false;
    this.campaignMission = null;
    this.campaignRuntime = null;
    this.exitPointerLock();
    this.clearDynamicEntities();
    this.disposeCurrentViewModel();
    this.enginePhase = 'tour';
    this.weaponHolder.visible = false;
    this.bombMesh.visible = false;
    this.bombLight.visible = false;
    this.bombLight.intensity = 0;
    this.explosionLight.visible = false;
    this.explosionLight.intensity = 0;
    this.explosionLightIntensity = 0;
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.adsToggled = false;
    this.sprintToggled = false;
  }

  public setPaused(paused: boolean): void {
    if (paused && this.enginePhase === 'playing') {
      this.enginePhase = 'paused';
      this.exitPointerLock();
      this.keys.clear();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.adsToggled = false;
      this.sprintToggled = false;
      this.dragAimActive = false;
      this.lastMouseX = null;
      this.lastMouseY = null;
      this.pauseDebounceUntil = performance.now() + 220;
    } else if (!paused && this.enginePhase === 'paused') {
      this.enginePhase = 'playing';
      this.matchStartTimestamp = performance.now();
      this.lastTime = performance.now();
      this.pauseDebounceUntil = performance.now() + 220;
    }
  }

  public requestPointerLock(): void {
    if (this.enginePhase !== 'playing') return;
    try {
      this.renderer.domElement.requestPointerLock?.()?.catch(()=>{});
    } catch {
      // Headless or sandboxed iframes may reject pointer lock; keyboard/mouse fallback still works
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        this.exitingLockProgrammatically = true;
        document.exitPointerLock?.();
        window.setTimeout(() => {
          this.exitingLockProgrammatically = false;
        }, 60);
      }
    } catch {
      this.exitingLockProgrammatically = false;
    }
  }

  public switchLoadout(loadout: LoadoutSlot): void {
    this.localLoadout = loadout;
    if (this.enginePhase === 'playing' || this.enginePhase === 'paused') {
      this.equipCurrentWeapon(true);
    }
  }

  /** Sight Alignment Editor hook: swap active primary weapon & optic without altering gameplay rules. */
  public setDebugGunWeapon(
    weaponId: string,
    opticId: OpticId = 'iron',
    tuning?: GunDebugTuning | null,
    reticleTuning?: ReticleTuning | null,
  ): void {
    if (!WEAPON_BY_ID[weaponId]) return;
    if (tuning !== undefined) {
      this.debugTuning = tuning;
    } else if (this.localLoadout.primaryId !== weaponId) {
      this.debugTuning = null;
    }
    if (reticleTuning !== undefined) {
      this.debugReticleTuning = reticleTuning;
    } else if (
      this.localLoadout.primaryId !== weaponId ||
      this.localLoadout.primaryAttachments.optic !== opticId
    ) {
      this.debugReticleTuning = null;
    }
    this.activeSlot = 0;
    this.localLoadout = {
      ...this.localLoadout,
      primaryId: weaponId,
      primaryAttachments: {
        ...this.localLoadout.primaryAttachments,
        optic: opticId,
      },
    };
    if (this.enginePhase === 'playing' || this.enginePhase === 'paused') {
      this.equipCurrentWeapon(true);
      this.syncDebugWeaponPoseImmediate();
      this.onHudUpdate(this.buildHudSnapshot());
    }
  }

  /** Sight Alignment Editor hook: immediately apply weaponHolder transform and camera FOV without waiting for next physics step. */
  private syncDebugWeaponPoseImmediate(): void {
    if (!this.viewModel) return;
    if (this.enginePhase !== 'playing' && this.enginePhase !== 'paused') return;
    const { weapon, attachments, stats } = this.getCurrentWeaponAndAttachments();
    if (this.debugAdsLock !== null) {
      this.adsFactor = this.debugAdsLock ? 1 : 0;
      this.adsToggled = this.debugAdsLock;
      this.weaponHolder.visible = true;
    }
    const effectiveAdsZoomFov =
      typeof this.viewModel.adsZoomFov === 'number' && Number.isFinite(this.viewModel.adsZoomFov)
        ? this.viewModel.adsZoomFov
        : stats.adsZoomFov;
    const targetFov = THREE.MathUtils.lerp(this.settings.fov, effectiveAdsZoomFov, this.adsFactor);
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    const hipX = this.viewModel.hipOffset?.[0] ?? 0.172;
    const hipY = this.viewModel.hipOffset?.[1] ?? -0.162;
    const hipZ = this.viewModel.hipOffset?.[2] ?? -0.42;
    const hipRotX = this.viewModel.hipRotation?.[0] ?? 0.0;
    const hipRotY = this.viewModel.hipRotation?.[1] ?? 0.0;
    const hipRotZ = this.viewModel.hipRotation?.[2] ?? 0.0;

    const adsX = this.viewModel.adsOffsetX ?? 0.0;
    const fallbackAdsY =
      attachments.optic === 'iron'
        ? -(weapon.geometry.bodyHeight * 0.5 + 0.028)
        : -(weapon.geometry.bodyHeight * 0.5 + 0.044);
    const adsY = this.viewModel.adsOffsetY !== undefined ? this.viewModel.adsOffsetY : fallbackAdsY;
    const adsZ =
      this.viewModel.adsOffsetZ !== undefined
        ? this.viewModel.adsOffsetZ
        : attachments.optic === 'iron'
        ? -0.34
        : -0.32;
    const adsRotX = this.viewModel.adsRotation?.[0] ?? 0.0;
    const adsRotY = this.viewModel.adsRotation?.[1] ?? 0.0;
    const adsRotZ = this.viewModel.adsRotation?.[2] ?? 0.0;

    this.weaponHolder.position.set(
      THREE.MathUtils.lerp(hipX, adsX, this.adsFactor),
      THREE.MathUtils.lerp(hipY, adsY, this.adsFactor),
      THREE.MathUtils.lerp(hipZ, adsZ, this.adsFactor),
    );
    this.weaponHolder.rotation.set(
      THREE.MathUtils.lerp(hipRotX, adsRotX, this.adsFactor),
      THREE.MathUtils.lerp(hipRotY, adsRotY, this.adsFactor),
      THREE.MathUtils.lerp(hipRotZ, adsRotZ, this.adsFactor),
    );
  }

  /** ?debug=gun calibration hook: lock camera into Hipfire (false), ADS (true), or normal live input (null). */
  public setDebugGunAdsLock(locked: boolean | null): void {
    this.debugAdsLock = locked;
    if (locked !== null) {
      this.adsFactor = locked ? 1 : 0;
      this.adsToggled = locked;
      this.syncDebugWeaponPoseImmediate();
    }
  }

  /** Sight Alignment Editor hook: freeze idle sway, breathing, bob, and camera shake for pixel-accurate alignment. */
  public setDebugFreezeSway(freeze: boolean): void {
    this.debugFreezeSway = freeze;
    if (freeze) {
      this.weaponSwayX = 0;
      this.weaponSwayY = 0;
      this.weaponStrafeRoll = 0;
      this.recoilKickPos = 0;
      this.recoilKickPitch = 0;
      this.cameraTrauma = 0;
      this.syncDebugWeaponPoseImmediate();
    }
  }

  /** Sight Alignment Editor hook: return currently equipped primary weapon ID & optic. */
  public getDebugGunSelection(): { weaponId: string; opticId: OpticId } {
    const activeWeaponId =
      this.activeSlot === 0 ? this.localLoadout.primaryId : this.localLoadout.secondaryId;
    const activeOptic =
      this.activeSlot === 0
        ? this.localLoadout.primaryAttachments.optic
        : this.localLoadout.secondaryAttachments.optic;
    return { weaponId: activeWeaponId, opticId: activeOptic };
  }

  /** Sight Alignment Editor hook: live-update viewmodel scale, position, rotation, zoom FOV, and hand grip anchors. */
  public applyDebugGunTuning(tuning: GunDebugTuning | null): void {
    this.debugTuning = tuning;
    if (tuning && this.viewModel?.applyDebugTuning) {
      this.viewModel.applyDebugTuning(tuning);
      this.syncDebugWeaponPoseImmediate();
    }
  }

  /** Sight Alignment Editor hook: live-update active optic reticle placement, scale, hex color, glow, and style at 60 FPS. */
  public applyDebugReticleTuning(tuning: ReticleTuning | null): void {
    this.debugReticleTuning = tuning;
    if (tuning && this.viewModel?.applyReticleTuning) {
      this.viewModel.applyReticleTuning(tuning);
    }
  }

  public setTouchInput(patch: Partial<TouchControlState>): void {
    if (this.enginePhase !== 'playing') return;
    Object.assign(this.touchInput, patch);
    if (patch.fire === false) {
      this.semiLocked = false;
    }
  }

  public applyTouchLookDelta(dx: number, dy: number): void {
    if (this.enginePhase !== 'playing' || !this.playerAlive) return;
    const { stats } = this.getCurrentWeaponAndAttachments();
    const isHighZoom = stats.adsZoomFov < 42;
    const adsZoomMult = isHighZoom
      ? (this.settings.adsSensHighZoom ?? this.settings.adsSensitivity ?? 0.55)
      : (this.settings.adsSensLowZoom ?? this.settings.adsSensitivity ?? 0.72);
    const zoomScale = THREE.MathUtils.lerp(1, adsZoomMult, this.adsFactor);
    const sensX = 0.0042 * (this.settings.mouseSensX ?? this.settings.mouseSensitivity ?? 1.0) * zoomScale;
    const sensY = 0.0036 * (this.settings.mouseSensY ?? this.settings.mouseSensitivity ?? 1.0) * zoomScale;
    const inv = this.settings.invertY ? -1 : 1;

    this.playerYaw -= dx * sensX;
    this.playerPitch = Math.max(
      -Math.PI * 0.47,
      Math.min(Math.PI * 0.47, this.playerPitch - dy * sensY * inv),
    );
  }

  public triggerTouchAction(
    action: 'jump' | 'crouch' | 'reload' | 'swap' | 'killstreak' | 'inspect' | 'melee' | 'lethal' | 'tactical',
  ): void {
    if (this.enginePhase !== 'playing' || !this.playerAlive) return;
    soundEngine.unlock();
    if (action === 'jump') {
      this.jumpBufferTimer = 0.14;
      this.slideTimer = 0;
    } else if (action === 'crouch') {
      this.triggerCrouchOrSlide(this.wasSprintingLastFrame || this.touchInput.sprint);
    } else if (action === 'reload') {
      this.startReload();
    } else if (action === 'swap') {
      this.activeSlot = this.activeSlot === 0 ? 1 : 0;
      this.adsToggled = false;
      this.inspectTimer = 0;
      this.equipCurrentWeapon(false);
      soundEngine.playReload('bolt');
    } else if (action === 'killstreak') {
      this.triggerKillstreak();
    } else if (action === 'inspect') {
      this.startWeaponInspect();
    } else if (action === 'melee') {
      this.performQuickMelee();
    } else if (action === 'lethal') {
      this.useLethal();
    } else if (action === 'tactical') {
      this.useTactical();
    }
  }

  public startWeaponInspect(): void {
    if (this.enginePhase !== 'playing' || !this.playerAlive) return;
    if (this.isReloading || this.meleeTimer > 0 || this.adsFactor > 0.25 || this.slideTimer > 0) return;
    this.inspectTimer = this.inspectDuration;
    soundEngine.playReload('release');
  }

  public triggerKillstreak(): boolean {
    if (this.enginePhase !== 'playing' || !this.playerAlive) return false;
    const nextReady: KillstreakId | null = this.airstrikeReady
      ? 'airstrike'
      : this.counterUavReady
      ? 'counter_uav'
      : this.uavReady
      ? 'uav'
      : null;

    if (!nextReady) return false;

    if (nextReady === 'uav') {
      this.uavReady = false;
      this.uavActiveTimer = 20;
      this.showAnnouncement('UAV ONLINE · ENEMIES REVEALED (20S)');
      soundEngine.playKillstreakActivated('uav');
      return true;
    }

    if (nextReady === 'counter_uav') {
      this.counterUavReady = false;
      this.counterUavActiveTimer = 20;
      this.showAnnouncement('COUNTER-UAV & SPEED BOOST ACTIVE');
      soundEngine.playKillstreakActivated('counter_uav');
      return true;
    }

    // 7-Kill Precision Airstrike targeting highest enemy cluster
    this.airstrikeReady = false;
    this.airstrikeIncomingTimer = 2.4;
    const enemies = this.bots.filter((b) => b.alive && (this.modeId === 'ffa' || b.team !== this.localTeam));
    let targetX = this.playerPos.x - Math.sin(this.playerYaw) * 14;
    let targetZ = this.playerPos.z - Math.cos(this.playerYaw) * 14;

    if (enemies.length > 0) {
      let bestScore = -1;
      for (const candidate of enemies) {
        let clusterCount = 0;
        let sumX = 0;
        let sumZ = 0;
        for (const other of enemies) {
          if (Math.hypot(other.x - candidate.x, other.z - candidate.z) <= 11) {
            clusterCount += 1;
            sumX += other.x;
            sumZ += other.z;
          }
        }
        if (clusterCount > bestScore) {
          bestScore = clusterCount;
          targetX = sumX / clusterCount;
          targetZ = sumZ / clusterCount;
        }
      }
    }

    const bounds = this.layout.preset.bounds;
    const clampX = (x: number) => Math.max(bounds.minX + 3, Math.min(bounds.maxX - 3, x));
    const clampZ = (z: number) => Math.max(bounds.minZ + 3, Math.min(bounds.maxZ - 3, z));

    const offsets = [
      { dx: -3.2, dz: -2.2, delay: 1.05 },
      { dx: 0, dz: 0, delay: 1.48 },
      { dx: 3.4, dz: 2.4, delay: 1.92 },
    ];
    for (const off of offsets) {
      const sx = clampX(targetX + off.dx);
      const sz = clampZ(targetZ + off.dz);
      const flareMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 2.2, 20),
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.7,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      flareMesh.rotation.x = -Math.PI / 2;
      flareMesh.position.set(sx, 0.08, sz);
      this.scene.add(flareMesh);
      this.pendingAirstrikes.push({ x: sx, z: sz, timer: off.delay, flareMesh });
    }

    this.showAnnouncement('PRECISION AIRSTRIKE INBOUND');
    soundEngine.playKillstreakActivated('airstrike');
    return true;
  }

  public handleRemoteSnapshot(snap: RemotePlayerSnapshot): void {
    if (this.enginePhase !== 'playing') return;
    const snapOpId = sanitizeOperatorId(snap.operatorId ?? DEFAULT_OPERATOR_ID);
    let peer = this.remotePeers.get(snap.id);
    if (!peer) {
      const av = buildOperatorAvatar(snap.team, { isBot: false, operatorId: snapOpId });
      av.root.position.set(snap.x, snap.y, snap.z);
      this.scene.add(av.root);
      peer = {
        id: snap.id,
        name: snap.name,
        team: snap.team,
        operatorId: snapOpId,
        avatar: av,
        currentPos: new THREE.Vector3(snap.x, snap.y, snap.z),
        targetPos: new THREE.Vector3(snap.x, snap.y, snap.z),
        currentYaw: snap.yaw,
        targetYaw: snap.yaw,
        crouching: Boolean(snap.crouching),
        alive: snap.alive,
        health: snap.health,
        firingTimer: 0,
        weaponId: snap.weaponId,
        kills: 0,
        deaths: 0,
        score: 0,
        lastUpdate: performance.now(),
      };
      this.remotePeers.set(snap.id, peer);
    } else if (peer.operatorId !== snapOpId || peer.team !== snap.team) {
      // Rebuild remote peer avatar cleanly if they swapped operators or teams mid-match
      this.scene.remove(peer.avatar.root);
      peer.avatar.dispose();
      const nextAv = buildOperatorAvatar(snap.team, { isBot: false, operatorId: snapOpId });
      nextAv.root.position.copy(peer.currentPos);
      this.scene.add(nextAv.root);
      peer.avatar = nextAv;
      peer.operatorId = snapOpId;
      peer.team = snap.team;
    }
    peer.targetPos.set(snap.x, snap.y, snap.z);
    peer.targetYaw = snap.yaw;
    peer.crouching = Boolean(snap.crouching);
    peer.alive = snap.alive;
    peer.health = snap.health;
    peer.weaponId = snap.weaponId;
    if (snap.firing) {
      peer.firingTimer = 0.08;
      const dist = Math.hypot(snap.x - this.playerPos.x, snap.z - this.playerPos.z);
      const w = WEAPON_BY_ID[snap.weaponId];
      if (w) soundEngine.playGunshot(w.weaponClass, false, dist, w.id,this.panFor(snap));
    }
    peer.lastUpdate = performance.now();
  }

  private panFor(source:{x:number;z:number}){
    const dx=source.x-this.playerPos.x,dz=source.z-this.playerPos.z;
    return .9*(dx*Math.cos(this.playerYaw)-dz*Math.sin(this.playerYaw))/Math.max(.01,Math.hypot(dx,dz));
  }

  public handleRemoteHitEvent(ev: {
    targetId: string;
    attackerId: string;
    damage: number;
    headshot: boolean;
    weaponName: string;
  }): void {
    if (this.enginePhase !== 'playing') return;
    if (ev.targetId === multiplayerNet.getLocalId() && this.playerAlive) {
      const attackerPeer = this.remotePeers.get(ev.attackerId);
      this.damageLocalPlayer(
        ev.damage,
        attackerPeer?.name ?? 'ENEMY',
        attackerPeer?.team ?? (this.localTeam === 'alpha' ? 'bravo' : 'alpha'),
        ev.weaponName,
        ev.headshot,
        attackerPeer ? { x: attackerPeer.currentPos.x, y: 1.5, z: attackerPeer.currentPos.z } : undefined,
      );
    }
  }

  private clearDynamicEntities(): void {
    this.botAvatars.forEach((av) => {
      this.scene.remove(av.root);
      av.dispose();
    });
    this.botAvatars.clear();
    this.bots = [];

    this.remotePeers.forEach((p) => {
      this.scene.remove(p.avatar.root);
      p.avatar.dispose();
    });
    this.remotePeers.clear();

    this.projectiles.forEach((pr) => {
      this.scene.remove(pr.mesh);
      pr.mesh.geometry.dispose();
      (pr.mesh.material as THREE.Material).dispose();
    });
    this.projectiles = [];

    this.caches=[];this.completedOrders.clear();this.fieldKills.clear();
    this.cachePrompt=null;this.cacheHold=0;this.fires=[];this.stunLeft=0;
    this.smokeClouds = [];

    this.tracerLines.forEach((t) => {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
      (t.mesh.material as THREE.Material).dispose();
    });
    this.tracerLines = [];
    this.pendingAirstrikes.forEach((a) => {
      this.scene.remove(a.flareMesh);
      a.flareMesh.geometry.dispose();
      (a.flareMesh.material as THREE.Material).dispose();
    });
    this.pendingAirstrikes = [];
    this.resetCombatPools();
  }

  private resetCombatPools(): void {
    for (let i = 0; i < this.decalPool.length; i++) {
      this.decalPool[i].visible = false;
    }
    this.decalCursor = 0;
    for (let i = 0; i < this.puffPool.length; i++) {
      const puff = this.puffPool[i];
      puff.active = false;
      puff.sprite.visible = false;
    }
    for (let i = 0; i < this.shellPool.length; i++) {
      this.shellPool[i].active = false;
      this.dummyPos.set(0, -100, 0);
      this.dummyScale.setScalar(0.001);
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.shellInstanced.setMatrixAt(i, this.dummyMatrix);
    }
    this.shellInstanced.instanceMatrix.needsUpdate = true;
    this.explosionLightIntensity = 0;
    this.explosionLight.intensity = 0;
    this.explosionLight.visible = false;
    this.bombLight.intensity = 0;
    this.bombLight.visible = false;
    this.bombMesh.visible = false;
  }

  private getCurrentWeaponAndAttachments() {
    const isPrimary = this.activeSlot === 0;
    const weaponId = isPrimary ? this.localLoadout.primaryId : this.localLoadout.secondaryId;
    const attachments = isPrimary
      ? this.localLoadout.primaryAttachments
      : this.localLoadout.secondaryAttachments;
    const weapon = WEAPON_BY_ID[weaponId] ?? Object.values(WEAPON_BY_ID)[0];
    const stats = computeEffectiveWeaponStats(weapon, attachments, this.settings.fov);
    return { weapon, attachments, stats };
  }

  private equipCurrentWeapon(refillAmmo = false): void {
    if (this.viewModel) {
      this.weaponHolder.remove(this.viewModel.root);
      this.viewModel.dispose();
      this.viewModel = null;
    }

    const { weapon, attachments } = this.getCurrentWeaponAndAttachments();
    const pendingTuning = this.debugTuning;
    const pendingReticle = this.debugReticleTuning;
    this.viewModel = buildWeaponViewmodel(weapon, attachments, {
      showArms: true,
      operatorId: this.localLoadout.operatorId,
      onGlbMounted: () => {
        if (this.debugTuning && this.viewModel?.applyDebugTuning) {
          this.viewModel.applyDebugTuning(this.debugTuning);
        }
        if (this.debugReticleTuning && this.viewModel?.applyReticleTuning) {
          this.viewModel.applyReticleTuning(this.debugReticleTuning);
        }
        if (this.debugAdsLock !== null) {
          this.syncDebugWeaponPoseImmediate();
        }
      },
    });
    if (pendingTuning && this.viewModel.applyDebugTuning) {
      this.viewModel.applyDebugTuning(pendingTuning);
    }
    if (pendingReticle && this.viewModel.applyReticleTuning) {
      this.viewModel.applyReticleTuning(pendingReticle);
    }
    this.weaponHolder.add(this.viewModel.root);

    if (refillAmmo) {
      const primW = WEAPON_BY_ID[this.localLoadout.primaryId] ?? weapon;
      const primStats = computeEffectiveWeaponStats(primW, this.localLoadout.primaryAttachments, this.settings.fov);
      const secW = WEAPON_BY_ID[this.localLoadout.secondaryId] ?? weapon;
      const secStats = computeEffectiveWeaponStats(secW, this.localLoadout.secondaryAttachments, this.settings.fov);
      const extraMags = this.localLoadout.perk1 === 'scavenger' ? 2 : 0;

      this.slotAmmo = [primStats.magSize, secStats.magSize];
      this.slotReserve = [
        primStats.magSize * (primW.reserveMags + extraMags),
        secStats.magSize * (secW.reserveMags + extraMags),
      ];
      this.lethalCount = 1;
      this.tacticalCount = 1;
    }

    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.16;
  }

  private respawnLocalPlayer(strictTeamHome = false): void {
    const enemyPositions: Vec3[] = strictTeamHome
      ? []
      : this.bots
          .filter((b) => b.alive && (this.modeId === 'ffa' || b.team !== this.localTeam))
          .map((b) => ({ x: b.x, y: b.y, z: b.z }));

    const sp = selectBestSpawn(
      this.layout.spawns,
      this.localTeam,
      this.modeId !== 'ffa',
      enemyPositions,
      strictTeamHome,
      this.layout.colliders,
    );
    this.playerPos = { x: sp.x, y: 0, z: sp.z };
    this.playerVel = { x: 0, y: 0, z: 0 };
    this.playerYaw = sp.yaw;
    this.playerPitch = 0;
    this.smoothCamYaw = sp.yaw;
    this.smoothCamPitch = 0;
    this.smoothEyeHeight = 1.58;
    this.playerHealth = this.maxHealthSetting;
    this.playerAlive = true;
    this.respawnTimer = 0;
    this.deathCam = null;
    this.deathCamKillerPos = null;
    this.inspectTimer = 0;
    this.crouching = false;
    this.slideTimer = 0;
    this.mantling = false;
    this.adsToggled = false;
    this.sprintToggled = false;
    this.meleeTimer = 0;
    this.meleeCooldown = 0;
    this.burstShotIndex = 0;
    this.pendingRecoilPitch = 0;
    this.pendingRecoilYaw = 0;
    this.stunLeft=0;
    this.flashAlpha = 0;
    this.equipCurrentWeapon(true);
  }

  private showAnnouncement(text: string): void {
    this.announcement = text;
    this.announcementTimer = 2.6;
  }

  private onResize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.postfx.setSize(width, height, this.renderer.getPixelRatio());
    this.postfx.render();
  }

  private triggerCrouchOrSlide(isCurrentlySprinting: boolean): void {
    const vx = this.playerVel.x;
    const vz = this.playerVel.z;
    const horizSpeed = Math.hypot(vx, vz);
    const fastRun = horizSpeed > 4.6;
    if (!this.crouching && this.grounded && (isCurrentlySprinting || fastRun) && this.slideTimer <= 0) {
      this.crouching = true;
      this.slideTimer = 0.62;
      this.sprintToggled = false;
      this.adsToggled = false;
      if (horizSpeed > 0.5) {
        this.slideDirX = vx / horizSpeed;
        this.slideDirZ = vz / horizSpeed;
      } else {
        this.slideDirX = -Math.sin(this.playerYaw);
        this.slideDirZ = -Math.cos(this.playerYaw);
      }
      this.cameraTrauma = Math.min(0.35, this.cameraTrauma + 0.03);
      soundEngine.playSlide();
      gamepadManager.rumble(this.settings.controllerVibration, 0.28, 0.42, 160);
      // Kick up initial dust burst at feet when initiating slide
      for (let i = 0; i < 4; i++) {
        this.spawnSmokePuff(
          this.playerPos.x + (Math.random() - 0.5) * 0.4,
          this.playerPos.y + 0.12,
          this.playerPos.z + (Math.random() - 0.5) * 0.4,
          -this.slideDirX * (1.2 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.6,
          0.45 + Math.random() * 0.35,
          -this.slideDirZ * (1.2 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.6,
          0.48,
          0.22,
          0.62,
          0.32,
          0xc8beae,
        );
      }
    } else {
      this.crouching = !this.crouching;
      if (!this.crouching) {
        this.slideTimer = 0;
      }
    }
  }

  private performQuickMelee(): void {
    if (!this.playerAlive || this.meleeCooldown > 0) return;
    this.isReloading = false;
    this.adsToggled = false;
    this.sprintToggled = false;
    this.meleeTimer = 0.36;
    this.meleeCooldown = 0.55;

    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    if (this.grounded) {
      this.playerVel.x += fwdX * 5.6;
      this.playerVel.z += fwdZ * 5.6;
    }

    const eyeY = this.playerPos.y + (this.crouching ? 1.15 : 1.56);
    const eyePos: Vec3 = { x: this.playerPos.x, y: eyeY, z: this.playerPos.z };
    const meleeRange = 2.65;

    let bestBot: BotEntity | null = null;
    let bestPeer: RemotePeerActor | null = null;
    let bestDist = meleeRange;

    for (const bot of this.bots) {
      if (!bot.alive) continue;
      if (this.modeId !== 'ffa' && bot.team === this.localTeam) continue;
      const dx = bot.x - this.playerPos.x;
      const dz = bot.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d > bestDist || d < 0.01) continue;
      const dot = (dx * fwdX + dz * fwdZ) / d;
      if (dot < 0.48) continue;
      if (!hasLineOfSight(eyePos, { x: bot.x, y: bot.y + 1.15, z: bot.z }, this.layout.colliders)) continue;
      bestDist = d;
      bestBot = bot;
      bestPeer = null;
    }

    for (const peer of this.remotePeers.values()) {
      if (!peer.alive) continue;
      if (this.modeId !== 'ffa' && peer.team === this.localTeam) continue;
      const dx = peer.currentPos.x - this.playerPos.x;
      const dz = peer.currentPos.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d > bestDist || d < 0.01) continue;
      const dot = (dx * fwdX + dz * fwdZ) / d;
      if (dot < 0.48) continue;
      if (
        !hasLineOfSight(
          eyePos,
          { x: peer.currentPos.x, y: peer.currentPos.y + 1.15, z: peer.currentPos.z },
          this.layout.colliders,
        )
      ) {
        continue;
      }
      bestDist = d;
      bestPeer = peer;
      bestBot = null;
    }

    if (bestBot) {
      const dx = bestBot.x - this.playerPos.x;
      const dz = bestBot.z - this.playerPos.z;
      const invD = 1 / Math.max(0.01, Math.hypot(dx, dz));
      const targetFwdX = -Math.sin(bestBot.yaw);
      const targetFwdZ = -Math.cos(bestBot.yaw);
      const fromBehind = dx * invD * targetFwdX + dz * invD * targetFwdZ > 0.35;
      const dmg = fromBehind ? 100 : 75;

      const killed = this.damageBot(
        bestBot,
        dmg,
        this.localName,
        this.localTeam,
        fromBehind ? 'Takedown Blade' : 'Tactical Knife',
        false,
        true,
        'melee',
      );
      soundEngine.playMeleeSwing(true);
      this.hitMarker = killed ? 'kill' : 'hit';
      this.hitMarkerTime = performance.now();
      soundEngine.playHitMarker(this.hitMarker);
      if (killed) this.hitstopTimer = 0.04;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.22);
      gamepadManager.rumble(this.settings.controllerVibration, 0.78, 0.42, 135);
      for (let s = 0; s < 7; s++) {
        this.spawnSpark(
          bestBot.x,
          bestBot.y + 1.15,
          bestBot.z,
          (Math.random() - 0.5) * 4.5,
          1.4 + Math.random() * 2.5,
          (Math.random() - 0.5) * 4.5,
          0.26,
          1.2,
        );
      }
    } else if (bestPeer) {
      const dx = bestPeer.currentPos.x - this.playerPos.x;
      const dz = bestPeer.currentPos.z - this.playerPos.z;
      const invD = 1 / Math.max(0.01, Math.hypot(dx, dz));
      const targetFwdX = -Math.sin(bestPeer.currentYaw);
      const targetFwdZ = -Math.cos(bestPeer.currentYaw);
      const fromBehind = dx * invD * targetFwdX + dz * invD * targetFwdZ > 0.35;
      const dmg = fromBehind ? 100 : 75;

      multiplayerNet.sendHitEvent({
        targetId: bestPeer.id,
        attackerId: multiplayerNet.getLocalId(),
        damage: dmg,
        headshot: false,
        weaponName: fromBehind ? 'Takedown Blade' : 'Tactical Knife',
      });
      soundEngine.playMeleeSwing(true);
      this.hitMarker = 'hit';
      this.hitMarkerTime = performance.now();
      soundEngine.playHitMarker('hit');
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.2);
      gamepadManager.rumble(this.settings.controllerVibration, 0.75, 0.4, 130);
    } else {
      soundEngine.playMeleeSwing(false);
      gamepadManager.rumble(this.settings.controllerVibration, 0.18, 0.14, 65);
    }
  }

  private getKeybinds() {
    return this.settings.keybinds ?? DEFAULT_KEYBINDS;
  }

  private isKeyBoundToAny(code: string, exclude?: KeybindAction): boolean {
    const kb = this.getKeybinds();
    for (const action of Object.keys(DEFAULT_KEYBINDS) as KeybindAction[]) {
      if (action !== exclude && kb[action] === code) return true;
    }
    return false;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.enginePhase !== 'playing' || this.sightSandboxMode) return;
    this.activeInputDevice = 'kbm';
    const kb = this.getKeybinds();

    if (e.code === 'Escape' || (e.code === 'KeyP' && !this.isKeyBoundToAny('KeyP'))) {
      e.preventDefault();
      if (performance.now() >= this.pauseDebounceUntil) {
        this.pauseDebounceUntil = performance.now() + 220;
        this.exitPointerLock();
        this.onPauseRequested();
      }
      return;
    }
    if (e.code === kb.scoreboard || e.code === 'Tab') {
      e.preventDefault();
    }

    const wasHeld = this.keys.has(e.code);
    this.keys.add(e.code);

    const isCrouchKey =
      e.code === kb.crouchSlide ||
      (kb.crouchSlide === 'KeyC' && e.code === 'ControlLeft' && !this.isKeyBoundToAny('ControlLeft'));
    const isSprintKey =
      e.code === kb.sprint ||
      (kb.sprint === 'ShiftLeft' && e.code === 'ShiftRight' && !this.isKeyBoundToAny('ShiftRight'));

    if (!wasHeld) {
      if (e.code === kb.jump) {
        this.jumpBufferTimer = 0.14;
        this.slideTimer = 0;
      } else if (e.code === kb.reload) {
        this.startReload();
      } else if (e.code === kb.swapWeapon) {
        this.activeSlot = this.activeSlot === 0 ? 1 : 0;
        this.adsToggled = false;
        this.inspectTimer = 0;
        this.equipCurrentWeapon(false);
        soundEngine.playReload('bolt');
      } else if (e.code === 'Digit1' && !this.isKeyBoundToAny('Digit1') && this.activeSlot !== 0) {
        this.activeSlot = 0;
        this.adsToggled = false;
        this.inspectTimer = 0;
        this.equipCurrentWeapon(false);
        soundEngine.playReload('bolt');
      } else if (e.code === 'Digit2' && !this.isKeyBoundToAny('Digit2') && this.activeSlot !== 1) {
        this.activeSlot = 1;
        this.adsToggled = false;
        this.inspectTimer = 0;
        this.equipCurrentWeapon(false);
        soundEngine.playReload('bolt');
      } else if (e.code === kb.killstreak) {
        this.triggerKillstreak();
      } else if (e.code === kb.inspect) {
        this.startWeaponInspect();
      } else if (e.code === kb.lethal) {
        this.useLethal();
      } else if (e.code === kb.tactical) {
        this.useTactical();
      } else if (e.code === kb.melee) {
        this.performQuickMelee();
      } else if (isSprintKey && this.settings.sprintMode === 'toggle') {
        this.sprintToggled = !this.sprintToggled;
      } else if (isCrouchKey) {
        const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (this.settings.crouchMode === 'hold') {
          if ((this.wasSprintingLastFrame || horizSpeed > 4.6) && this.grounded && this.slideTimer <= 0) {
            this.triggerCrouchOrSlide(true);
          } else {
            this.crouching = true;
          }
        } else {
          this.triggerCrouchOrSlide(this.wasSprintingLastFrame);
        }
      }
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    const kb = this.getKeybinds();
    if (e.code === kb.jump && this.playerVel.y > 2.2) {
      // Variable jump cut
      this.playerVel.y *= 0.55;
    }
    const isCrouchKey =
      e.code === kb.crouchSlide ||
      (kb.crouchSlide === 'KeyC' && e.code === 'ControlLeft' && !this.isKeyBoundToAny('ControlLeft'));
    if (isCrouchKey && this.settings.crouchMode === 'hold') {
      if (this.slideTimer <= 0) {
        this.crouching = false;
      }
    }
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.enginePhase !== 'playing' || !this.playerAlive) return;
    if (performance.now() - this.matchStartTimestamp < 120) return;

    let dx = 0;
    let dy = 0;

    if (this.pointerLocked) {
      dx = Math.max(-80, Math.min(80, e.movementX));
      dy = Math.max(-80, Math.min(80, e.movementY));
    } else if (this.dragAimActive && (this.sightSandboxMode || this.mouseDownLeft || this.mouseDownRight)) {
      if (this.lastMouseX !== null && this.lastMouseY !== null) {
        dx = Math.max(-55, Math.min(55, e.clientX - this.lastMouseX));
        dy = Math.max(-55, Math.min(55, e.clientY - this.lastMouseY));
      }
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    } else {
      return;
    }

    if (dx !== 0 || dy !== 0) {
      this.activeInputDevice = 'kbm';
    }

    const { stats } = this.getCurrentWeaponAndAttachments();
    const isHighZoom = stats.adsZoomFov < 42;
    const adsZoomMult = isHighZoom
      ? (this.settings.adsSensHighZoom ?? this.settings.adsSensitivity ?? 0.55)
      : (this.settings.adsSensLowZoom ?? this.settings.adsSensitivity ?? 0.72);
    const zoomScale = THREE.MathUtils.lerp(1, adsZoomMult, this.adsFactor);

    const sensX = 0.0021 * (this.settings.mouseSensX ?? this.settings.mouseSensitivity ?? 1.0) * zoomScale;
    const sensY = 0.0021 * (this.settings.mouseSensY ?? this.settings.mouseSensitivity ?? 1.0) * zoomScale;
    const inv = this.settings.invertY ? -1 : 1;

    const dPitch = dy * sensY * inv;
    this.playerYaw -= dx * sensX;
    this.playerPitch = Math.max(
      -Math.PI * 0.47,
      Math.min(Math.PI * 0.47, this.playerPitch - dPitch),
    );

    // Pulling down manually compensates pending auto recoil recovery smoothly
    if (dPitch > 0 && this.pendingRecoilPitch > 0) {
      this.pendingRecoilPitch = Math.max(0, this.pendingRecoilPitch - dPitch);
    }

    // Subtle inertial weapon sway lagging behind look rotation
    const swayMult = 1 - this.adsFactor * 0.72;
    this.weaponSwayX = THREE.MathUtils.clamp(this.weaponSwayX - dx * 0.00028 * swayMult, -0.022, 0.022);
    this.weaponSwayY = THREE.MathUtils.clamp(this.weaponSwayY + dy * 0.00022 * swayMult, -0.016, 0.016);
  }

  private onMouseDown(e: MouseEvent): void {
    if (this.enginePhase !== 'playing') return;
    if (performance.now() - this.matchStartTimestamp < 120) return;
    // Ignore clicks on interactive HUD / Sight Alignment Editor controls
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, input, select, textarea, label, [data-testid="gun-debug-panel"]')) {
      return;
    }
    if (this.sightSandboxMode) {
      // Silent sandbox: allow quiet drag-panning on canvas without pointer lock, gunfire, or audio
      if (e.target === this.renderer.domElement) {
        this.dragAimActive = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
      return;
    }
    this.activeInputDevice = 'kbm';
    soundEngine.unlock();
    if (e.target === this.renderer.domElement) {
      if (!this.pointerLocked) {
        this.requestPointerLock();
      }
      this.dragAimActive = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.semiLocked = false;
    } else if (e.button === 2) {
      this.mouseDownRight = true;
      if (this.settings.adsMode === 'toggle') {
        this.adsToggled = !this.adsToggled;
      }
    }
  }

  private onMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.semiLocked = false;
    } else if (e.button === 2) {
      this.mouseDownRight = false;
    }
    if (!this.mouseDownLeft && !this.mouseDownRight) {
      this.dragAimActive = false;
      this.lastMouseX = null;
      this.lastMouseY = null;
    }
  }

  private startReload(): void {
    if (!this.playerAlive || this.isReloading) return;
    const { stats } = this.getCurrentWeaponAndAttachments();
    if (this.slotAmmo[this.activeSlot] >= stats.magSize) return;
    if (this.slotReserve[this.activeSlot] <= 0) return;

    const sleightMult = this.localLoadout.perk2 === 'sleight_of_hand' ? 0.75 : 1.0;
    this.isReloading = true;
    this.adsToggled = false;
    this.inspectTimer = 0;
    this.reloadDuration = Math.max(0.7, stats.reloadTime * sleightMult);
    this.reloadTimer = this.reloadDuration;
    this.reloadStageFlags = [false, false, false];
    soundEngine.playReload('release');
  }

  private useLethal(): void {
    if (!this.playerAlive) return;
    const remote=this.projectiles.find(pr=>pr.kind==='c4');
    if(remote){remote.life=0;return;}
    if(this.lethalCount<=0)return;
    const kind=this.localLoadout.lethal;
    const charge=charges[kind];
    this.lethalCount -= 1;
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.playerPitch, this.playerYaw, 0, 'YXZ'));
    const eyeY = this.playerPos.y + (this.crouching ? 1.15 : 1.56);
    const mesh = new THREE.Mesh(
      kind==='c4'?new THREE.BoxGeometry(.29,.11,.2):kind==='thermite'?new THREE.CylinderGeometry(.065,.065,.32,10):new THREE.SphereGeometry(.11,12,8),
      new THREE.MeshStandardMaterial({ color: charge.color, roughness: 0.6, metalness: 0.4 }),
    );
    mesh.position.set(this.playerPos.x, eyeY, this.playerPos.z);
    this.scene.add(mesh);

    const lethalDef = LETHAL_OPTIONS.find((l) => l.id === this.localLoadout.lethal);
    this.projectiles.push({
      mesh,
      x: mesh.position.x,
      y: mesh.position.y,
      z: mesh.position.z,
      vx: dir.x * charge.speed,
      vy: dir.y * charge.speed + 4.2,
      vz: dir.z * charge.speed,
      life: charge.fuse,
      kind,
      ownerId: multiplayerNet.getLocalId(),
      ownerTeam: this.localTeam,
      ownerName: this.localName,
      damage: charge.damage,
      blastRadius: charge.radius,
      weaponName: lethalDef?.name ?? 'Frag Grenade',
      weaponId: this.localLoadout.lethal,
    });
    soundEngine.playReload('bolt');
  }

  private useTactical(): void {
    if (!this.playerAlive || this.tacticalCount <= 0) return;
    this.tacticalCount -= 1;

    if (this.localLoadout.tactical === 'stim') {
      this.playerHealth = Math.min(this.maxHealthSetting, this.playerHealth + Math.round(this.maxHealthSetting * 0.55));
      soundEngine.playAnnouncerStinger('capture');
      this.stunLeft=0;
      this.showAnnouncement('COMBAT STIM APPLIED');
      return;
    }

    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.playerPitch, this.playerYaw, 0, 'YXZ'));
    const eyeY = this.playerPos.y + (this.crouching ? 1.15 : 1.56);
    const isSmoke = this.localLoadout.tactical === 'smoke';
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: isSmoke ? 0x64748b : 0x38bdf8, roughness: 0.5 }),
    );
    mesh.position.set(this.playerPos.x, eyeY, this.playerPos.z);
    this.scene.add(mesh);

    const tacDef = TACTICAL_OPTIONS.find((t) => t.id === this.localLoadout.tactical);
    this.projectiles.push({
      mesh,
      x: mesh.position.x,
      y: mesh.position.y,
      z: mesh.position.z,
      vx: dir.x * 17,
      vy: dir.y * 17 + 3.8,
      vz: dir.z * 17,
      life: 1.1,
      kind: isSmoke ? 'smoke' : this.localLoadout.tactical==='stun'?'stun':'flash',
      ownerId: multiplayerNet.getLocalId(),
      ownerTeam: this.localTeam,
      ownerName: this.localName,
      damage: 10,
      blastRadius: 8.5,
      weaponName: tacDef?.name ?? 'Flashbang',
    });
    soundEngine.playReload('bolt');
  }

  private fireLocalWeapon(): void {
    const { weapon, attachments, stats } = this.getCurrentWeaponAndAttachments();
    if (this.slotAmmo[this.activeSlot] <= 0) {
      this.startReload();
      return;
    }

    if (weapon.fireMode !== 'auto') {
      this.semiLocked = true;
    }

    this.shotsFired += 1;
    this.slotAmmo[this.activeSlot] -= 1;
    this.fireCooldown = 60 / weapon.rpm;
    this.muzzleFlashTimer = 0.025;
    const hideMuzzleFlash = stats.suppressed || attachments.muzzle === 'flash_hider';
    if (this.settings.dynamicLighting && !hideMuzzleFlash) {
      this.muzzleLight.visible = true;
      this.muzzleLight.intensity = 2.4;
    } else if (this.settings.dynamicLighting && stats.suppressed) {
      this.muzzleLight.visible = true;
      this.muzzleLight.intensity = 1.2;
    } else {
      this.muzzleLight.visible = false;
      this.muzzleLight.intensity = 0;
    }

    // Apply balanced per-shot recoilPattern scaled by attachment vertical & horizontal recoil multipliers
    if (this.timeSinceLastShot > 0.28) {
      this.burstShotIndex = 0;
    }
    const bipodActive = attachments.grip === 'bipod' && this.crouching;
    const bipodRecoilMult = bipodActive ? 0.65 : 1.0;
    const isHeavyKick = weapon.weaponClass === 'Sniper' || weapon.weaponClass === 'Shotgun' || weapon.weaponClass === 'Launcher';
    const adsStabilityMult = this.adsFactor > 0.5 ? 0.78 : 1.0;

    // Stabilized, predictable slight upward recoil pattern for all weapons (gentle vertical climb, near-zero horizontal wander)
    const rawVert = Math.max(0.2, stats.recoilVertical * (stats.recoilVerticalMult || 1));
    const clampedVertDeg = isHeavyKick
      ? THREE.MathUtils.clamp(rawVert * 0.48, 0.75, 1.35)
      : THREE.MathUtils.clamp(rawVert * 0.28, 0.22, 0.52);

    // Subtle progressive vertical taper during sustained fire so sprays stay controllable and smooth
    const sustainedScale = this.burstShotIndex < 4 ? 1.0 : 0.78;
    const stepPitchDeg = clampedVertDeg * sustainedScale * bipodRecoilMult * adsStabilityMult;
    // Minimal stabilized horizontal micro-drift (at most +/- 0.04 deg, never jerky side-to-side snapping)
    const stepYawDeg =
      ((Math.random() - 0.5) * Math.min(0.08, stats.recoilHorizontal * 0.05)) *
      bipodRecoilMult *
      adsStabilityMult;

    this.burstShotIndex += 1;
    this.timeSinceLastShot = 0;

    const pitchKickRad = THREE.MathUtils.degToRad(stepPitchDeg * 0.55);
    const yawKickRad = THREE.MathUtils.degToRad(stepYawDeg * 0.35);

    this.recoilKickPos = Math.min(0.062, this.recoilKickPos + (isHeavyKick ? 0.042 : 0.022));
    this.recoilKickPitch = Math.min(0.068, this.recoilKickPitch + THREE.MathUtils.degToRad(stepPitchDeg * 0.38));
    this.playerPitch = Math.min(Math.PI * 0.47, this.playerPitch + pitchKickRad);
    this.playerYaw += yawKickRad;
    this.pendingRecoilPitch = Math.min(0.14, this.pendingRecoilPitch + pitchKickRad);
    this.pendingRecoilYaw = THREE.MathUtils.clamp(this.pendingRecoilYaw + yawKickRad, -0.04, 0.04);

    // Subtle, non-jittery camera impulse (snipers/shotguns only feel a tiny thump; autos stay rock steady)
    this.cameraTrauma = Math.min(
      0.35,
      this.cameraTrauma + (isHeavyKick ? 0.14 : 0.022),
    );

    soundEngine.playGunshot(weapon.weaponClass, stats.suppressed, 0, weapon.id);

    // Controller vibration pulse matched to weapon recoil weight
    if (this.settings.controllerVibration && this.controllerConnected) {
      if (
        weapon.weaponClass === 'Sniper' ||
        weapon.weaponClass === 'Shotgun' ||
        weapon.weaponClass === 'Launcher'
      ) {
        gamepadManager.rumble(true, 0.72, 0.45, 110);
      } else if (weapon.weaponClass === 'SMG' || weapon.weaponClass === 'Handgun') {
        gamepadManager.rumble(true, 0.2, 0.14, 42);
      } else {
        gamepadManager.rumble(true, 0.34, 0.22, 58);
      }
    }

    // Eject spinning brass casing + subtle floating muzzle smoke puff
    if (this.viewModel && weapon.weaponClass !== 'Launcher') {
      this.viewModel.root.updateWorldMatrix(true, false);
      const worldEject = this.viewModel.ejectionPoint.clone().applyMatrix4(this.viewModel.root.matrixWorld);
      const rightX = Math.cos(this.playerYaw);
      const rightZ = -Math.sin(this.playerYaw);
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      const sideSpeed = 1.65 + Math.random() * 0.9;
      this.spawnShell(
        worldEject.x,
        worldEject.y,
        worldEject.z,
        this.playerVel.x * 0.35 + rightX * sideSpeed - fwdX * 0.35,
        1.55 + Math.random() * 0.65,
        this.playerVel.z * 0.35 + rightZ * sideSpeed - fwdZ * 0.35,
      );

      const worldMuzzle = this.viewModel.muzzlePoint.clone().applyMatrix4(this.viewModel.root.matrixWorld);
      this.spawnSmokePuff(
        worldMuzzle.x,
        worldMuzzle.y,
        worldMuzzle.z,
        fwdX * 0.55 + (Math.random() - 0.5) * 0.18,
        0.48 + Math.random() * 0.25,
        fwdZ * 0.55 + (Math.random() - 0.5) * 0.18,
        0.55,
        0.13,
        0.44,
        hideMuzzleFlash ? 0.18 : 0.34,
        0xe2e6ea,
      );
    }

    const eyeY = this.playerPos.y + (this.crouching ? 1.15 : 1.58);
    const origin: Vec3 = { x: this.playerPos.x, y: eyeY, z: this.playerPos.z };

    // True explosive launchers shoot physical rockets; directed-energy plasma guns use pinpoint hitscan bolts
    if (isExplosiveLauncherWeapon(weapon)) {
      const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.playerPitch, this.playerYaw, 0, 'YXZ'));
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8),
        new THREE.MeshBasicMaterial({ color: 0xf97316 }),
      );
      mesh.position.set(origin.x, origin.y, origin.z);
      this.scene.add(mesh);
      const velocityMult = stats.muzzleVelocity / Math.max(1, weapon.muzzleVelocity);
      const rocketSpeed = stats.muzzleVelocity * Math.max(0.75, Math.min(1.5, velocityMult));
      this.projectiles.push({
        mesh,
        x: mesh.position.x,
        y: mesh.position.y,
        z: mesh.position.z,
        vx: dir.x * rocketSpeed,
        vy: dir.y * rocketSpeed,
        vz: dir.z * rocketSpeed,
        life: 3.5,
        kind: 'rocket',
        ownerId: multiplayerNet.getLocalId(),
        ownerTeam: this.localTeam,
        ownerName: this.localName,
        damage: weapon.damage,
        blastRadius: weapon.blastRadius ?? 5.0,
        weaponName: weapon.name,
        weaponId: weapon.id,
      });
      return;
    }

    // Hitscan pellets (1 for normal guns, 6-8 for shotguns)
    const steadyMult = this.localLoadout.perk3 === 'steady_aim' ? 0.75 : 1.0;
    const bipodSpreadMult = bipodActive ? 0.75 : 1.0;
    const spreadDeg = THREE.MathUtils.lerp(
      stats.hipSpread * steadyMult * bipodSpreadMult,
      stats.adsSpread * bipodSpreadMult,
      this.adsFactor,
    );
    const spreadRad = THREE.MathUtils.degToRad(spreadDeg);
    const velocityBonus = Math.max(0.9, Math.min(1.25, stats.muzzleVelocity / Math.max(1, weapon.muzzleVelocity)));
    const rangeMult = (stats.rangeFalloffStart / Math.max(1, weapon.rangeFalloffStart)) * velocityBonus;

    let bestMarker: 'none' | 'hit' | 'headshot' | 'kill' = 'none';

    for (let p = 0; p < weapon.pellets; p++) {
      const yawJitter = (Math.random() - 0.5) * spreadRad;
      const pitchJitter = (Math.random() - 0.5) * spreadRad;
      const vDir = new THREE.Vector3(0, 0, -1).applyEuler(
        new THREE.Euler(this.playerPitch + pitchJitter, this.playerYaw + yawJitter, 0, 'YXZ'),
      );
      const dir: Vec3 = { x: vDir.x, y: vDir.y, z: vDir.z };

      // Find nearest wall or ground hit with surface normal & material for surface-matched VFX
      let closestWall = 160;
      let wallNormal: Vec3 | null = null;
      let hitMaterial: MapBoxCollider['material'] | null = null;
      for (const box of this.layout.colliders) {
        if (box.collidable === false) continue;
        const hitWall = rayIntersectsBoxWithNormal(origin, dir, box, closestWall);
        if (hitWall && hitWall.dist < closestWall) {
          closestWall = hitWall.dist;
          wallNormal = hitWall.normal;
          hitMaterial = box.material;
        }
      }
      if (dir.y < -0.005) {
        const groundT = -origin.y / dir.y;
        if (groundT > 0.1 && groundT < closestWall) {
          closestWall = groundT;
          wallNormal = { x: 0, y: 1, z: 0 };
          hitMaterial = this.layout.preset.groundMaterial;
        }
      }

      // Check bots & remote peers
      let hitBot: BotEntity | null = null;
      let hitPeer: RemotePeerActor | null = null;
      let hitDist = closestWall;
      let isHead = false;

      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (this.modeId !== 'ffa' && bot.team === this.localTeam) continue;
        const hit = rayHitActor(origin, dir, { x: bot.x, y: bot.y, z: bot.z }, hitDist, false);
        if (hit && hit.dist < hitDist) {
          hitDist = hit.dist;
          hitBot = bot;
          hitPeer = null;
          isHead = hit.headshot;
        }
      }

      for (const peer of this.remotePeers.values()) {
        if (!peer.alive) continue;
        if (this.modeId !== 'ffa' && peer.team === this.localTeam) continue;
        const hit = rayHitActor(
          origin,
          dir,
          { x: peer.currentPos.x, y: peer.currentPos.y, z: peer.currentPos.z },
          hitDist,
          false,
        );
        if (hit && hit.dist < hitDist) {
          hitDist = hit.dist;
          hitPeer = peer;
          hitBot = null;
          isHead = hit.headshot;
        }
      }

      const endPoint = {
        x: origin.x + dir.x * hitDist,
        y: origin.y + dir.y * hitDist,
        z: origin.z + dir.z * hitDist,
      };

      // Spawn sleek tapered bullet tracer (or high-energy cyan plasma bolt for Vanguard X-9 Plasma)
      const isPlasma = isPlasmaWeapon(weapon);
      if (p === 0 || p % 2 === 0) {
        this.spawnTracer(
          { x: origin.x + dir.x * 0.7, y: origin.y - 0.08 + dir.y * 0.7, z: origin.z + dir.z * 0.7 },
          endPoint,
          isPlasma ? 0x38bdf8 : weapon.weaponClass === 'Sniper' ? 0xfff3c4 : 0xffdf8e,
          p === 0,
        );
      }

      // Surface-matched bullet hole decal, dust puffs & sparks/splinters
      const nX = wallNormal ? wallNormal.x : -dir.x;
      const nY = wallNormal ? wallNormal.y : -dir.y;
      const nZ = wallNormal ? wallNormal.z : -dir.z;
      const isMetalHit =
        hitMaterial === 'metal' ||
        hitMaterial === 'container_red' ||
        hitMaterial === 'container_blue' ||
        hitMaterial === 'container_olive' ||
        hitMaterial === 'container_yellow';
      const isWoodHit = hitMaterial === 'wood' || hitMaterial === 'crate';

      if (!hitBot && !hitPeer && wallNormal && hitDist < 140) {
        if (p === 0 || p % 2 === 0) {
          this.spawnBulletDecal(endPoint, wallNormal);
        }
        if (p === 0 || p === 2) {
          const puffColor = isPlasma ? 0x7dd3fc : isMetalHit ? 0xdbe4ee : isWoodHit ? 0xc8a477 : hitMaterial === 'snow' ? 0xf1f5f9 : 0xd4cdc0;
          const puffEnd = isMetalHit ? 0.42 : isWoodHit ? 0.56 : 0.72;
          const puffOpacity = isMetalHit ? 0.3 : isWoodHit ? 0.42 : 0.54;
          this.spawnSmokePuff(
            endPoint.x + wallNormal.x * 0.08,
            endPoint.y + wallNormal.y * 0.08,
            endPoint.z + wallNormal.z * 0.08,
            wallNormal.x * 0.9 + (Math.random() - 0.5) * 0.45,
            wallNormal.y * 0.65 + 0.52 + Math.random() * 0.35,
            wallNormal.z * 0.9 + (Math.random() - 0.5) * 0.45,
            isMetalHit ? 0.38 : 0.62,
            0.16,
            puffEnd,
            puffOpacity,
            puffColor,
          );
        }
      }

      // Surface-matched impact burst particles
      const sparkCount = isPlasma ? 7 : hitBot || hitPeer ? 5 : isMetalHit ? 8 : isWoodHit ? 6 : 5;
      for (let s = 0; s < sparkCount; s++) {
        let sparkColor = 0xffd068;
        let speedMult = 1.0;
        let sparkScale = 0.9;
        if (isPlasma) {
          sparkColor = hitBot || hitPeer ? (isHead ? 0xff4d4d : 0x38bdf8) : s % 2 === 0 ? 0x38bdf8 : 0xbae6fd;
          speedMult = 1.25;
          sparkScale = 1.2;
        } else if (hitBot || hitPeer) {
          sparkColor = isHead ? 0xff4d4d : 0xffb347;
          sparkScale = 1.25;
        } else if (isMetalHit) {
          sparkColor = s % 2 === 0 ? 0xff9f2e : 0xffe27a;
          speedMult = 1.38;
          sparkScale = 1.05;
        } else if (isWoodHit) {
          sparkColor = s % 2 === 0 ? 0xb8763c : 0x8f5624;
          speedMult = 0.88;
          sparkScale = 1.1;
        } else {
          sparkColor = s % 2 === 0 ? 0xcbd5e1 : 0x94a3b8;
          speedMult = 0.78;
          sparkScale = 0.85;
        }
        this.spawnSpark(
          endPoint.x + nX * 0.03,
          endPoint.y + nY * 0.03,
          endPoint.z + nZ * 0.03,
          (nX * 2.4 + (Math.random() - 0.5) * 4.4) * speedMult,
          (nY * 1.9 + Math.random() * 3.1 + 0.5) * speedMult,
          (nZ * 2.4 + (Math.random() - 0.5) * 4.4) * speedMult,
          isMetalHit ? 0.34 : 0.26,
          sparkScale,
          sparkColor,
        );
      }

      if (hitBot) {
        const dmg = computeCustomShotDamage(weapon, hitDist, isHead, rangeMult, this.headshotsOnly);
        if (dmg > 0) {
          const prevHp = hitBot.health;
          const killed = this.damageBot(
            hitBot,
            dmg,
            this.localName,
            this.localTeam,
            weapon.name,
            isHead,
            true,
            weapon.id,
            hitDist,
            prevHp >= hitBot.maxHealth,
          );
          if (p === 0 || killed) {
            this.pushFloatingDamage(dmg, isHead, killed);
          }
          if (killed) bestMarker = 'kill';
          else if (isHead && bestMarker !== 'kill') bestMarker = 'headshot';
          else if (bestMarker === 'none') bestMarker = 'hit';
        }
      } else if (hitPeer) {
        const dmg = computeCustomShotDamage(weapon, hitDist, isHead, rangeMult, this.headshotsOnly);
        if (dmg > 0) {
          multiplayerNet.sendHitEvent({
            targetId: hitPeer.id,
            attackerId: multiplayerNet.getLocalId(),
            damage: dmg,
            headshot: isHead,
            weaponName: weapon.name,
          });
          if (p === 0) {
            this.pushFloatingDamage(dmg, isHead, false);
          }
          if (isHead && bestMarker !== 'kill') bestMarker = 'headshot';
          else if (bestMarker === 'none') bestMarker = 'hit';
        }
      }
    }

    if (bestMarker !== 'none') {
      this.shotsHit += 1;
      this.hitMarker = bestMarker;
      this.hitMarkerTime = performance.now();
      soundEngine.playHitMarker(bestMarker);
      if (bestMarker === 'kill') {
        this.hitstopTimer = 0.035;
      }
    }

    if (this.slotAmmo[this.activeSlot] <= 0 && this.slotReserve[this.activeSlot] > 0) {
      this.startReload();
    }
  }

  private pushMedal(medal: MedalId, title: string, subtitle: string, xpBonus: number): void {
    const nowMs = performance.now();
    this.medals.unshift({
      id: `mdl-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      medal,
      title,
      subtitle,
      xpBonus,
      timestamp: nowMs,
    });
    if (this.medals.length > 4) {
      this.medals.pop();
    }
    soundEngine.playMedalStinger(medal);
  }

  private pushFloatingDamage(amount: number, headshot: boolean, kill: boolean): void {
    const nowMs = performance.now();
    this.floatingDamage.push({
      id: `fd-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      amount: Math.round(amount),
      headshot,
      kill,
      offsetX: (Math.random() - 0.5) * 44,
      offsetY: -10 - Math.random() * 18,
      timestamp: nowMs,
    });
    if (this.floatingDamage.length > 6) {
      this.floatingDamage.shift();
    }
  }

  private damageBot(
    bot: BotEntity,
    damage: number,
    attackerName: string,
    attackerTeam: TeamId,
    weaponName: string,
    headshot: boolean,
    isLocalAttacker: boolean,
    weaponId?: string,
    killDistanceM?: number,
    wasFullHealth = false,
  ): boolean {
    if (!bot.alive) return false;
    bot.health -= damage;
    bot.hitFlashTimer = 0.06;

    const nowMs = performance.now();
    if (isLocalAttacker) {
      this.localDamageOnBots.set(bot.id, nowMs);
    }

    if (bot.health <= 0) {
      bot.health = 0;
      bot.alive = false;
      bot.deaths += 1;
      bot.currentStreak = 0;
      bot.koTimer = 0.42;
      bot.respawnTimer = this.modeId === 'snd' ? 9999 : 3.2;

      if (isLocalAttacker) {
        this.localDamageOnBots.delete(bot.id);
        const prevStreak = this.localStreak;
        this.localKills += 1;
        this.localStreak += 1;
        this.localBestStreak = Math.max(this.localBestStreak, this.localStreak);
        this.localScore += headshot ? 150 : 100;

        if (weaponId) {
          if(WEAPON_BY_ID[weaponId])this.fieldKills.add(weaponId);
          this.weaponKills[weaponId] = (this.weaponKills[weaponId] ?? 0) + 1;
        }

        this.awardCareerEvent('kill', XP_REWARDS.kill, 'ELIMINATION', 'amber', { weaponId, headshot });

        // 3-Tier Killstreak Reward Unlocks (3 UAV / 5 Counter-UAV+Boost / 7 Airstrike)
        const unlockedStreaks = evaluateKillstreakUnlocks(prevStreak, this.localStreak);
        const ksKey = formatKeyCode(this.getKeybinds().killstreak);
        for (const ks of unlockedStreaks) {
          if (ks === 'uav') {
            this.uavReady = true;
            this.showAnnouncement(`3-KILLSTREAK · UAV READY [${ksKey}]`);
          } else if (ks === 'counter_uav') {
            this.counterUavReady = true;
            this.showAnnouncement(`5-KILLSTREAK · COUNTER-UAV & SPEED BOOST READY [${ksKey}]`);
          } else if (ks === 'airstrike') {
            this.airstrikeReady = true;
            this.showAnnouncement(`7-KILLSTREAK · PRECISION AIRSTRIKE READY [${ksKey}]`);
          }
          soundEngine.playAnnouncerStinger('capture');
        }

        if (headshot) {
          this.localHeadshots += 1;
          this.awardCareerEvent('headshot_kill', XP_REWARDS.headshotBonus, 'HEADSHOT', 'rose', {
            weaponId,
            headshot: true,
          });
          this.pushMedal('headshot', 'HEADSHOT', 'Precision Critical', XP_REWARDS.headshotBonus);
          soundEngine.playAnnouncerCallout('headshot');
        }

        if (wasFullHealth && weaponId !== 'melee' && weaponId !== 'airstrike') {
          this.pushMedal('one_shot', 'ONE SHOT ONE KILL', 'Instant Elimination', 50);
        }

        if (typeof killDistanceM === 'number' && killDistanceM >= 24) {
          this.pushMedal('longshot', 'LONGSHOT', `${Math.round(killDistanceM)}m Elimination`, 75);
        }

        if (this.lastKillerId && this.lastKillerId === bot.id) {
          this.lastKillerId = null;
          this.pushMedal('revenge', 'REVENGE', `Eliminated ${bot.name}`, 75);
        }

        if (this.localStreak === 5) {
          this.pushMedal('bloodthirsty', 'BLOODTHIRSTY', '5 Kills Without Dying', 150);
        }

        // Rapid Double-Kill / Triple-Kill / Multi-Kill streak window (4.5 seconds)
        this.recentKillTimestamps = this.recentKillTimestamps.filter((ts) => nowMs - ts <= 4500);
        this.recentKillTimestamps.push(nowMs);
        if (this.recentKillTimestamps.length === 2) {
          this.localDoubleKills += 1;
          this.localScore += 100;
          this.showAnnouncement('DOUBLE KILL');
          this.awardCareerEvent('double_kill', XP_REWARDS.doubleKill, 'DOUBLE KILL', 'sky');
          this.pushMedal('double_kill', 'DOUBLE KILL', '2 Rapid Eliminations', XP_REWARDS.doubleKill);
          soundEngine.playAnnouncerCallout('double_kill');
        } else if (this.recentKillTimestamps.length === 3) {
          this.localMultiKills += 1;
          this.localScore += 200;
          this.showAnnouncement('TRIPLE KILL');
          this.awardCareerEvent('multi_kill', XP_REWARDS.multiKill, 'TRIPLE KILL', 'rose');
          this.pushMedal('triple_kill', 'TRIPLE KILL', '3 Rapid Eliminations', XP_REWARDS.multiKill);
          soundEngine.playAnnouncerCallout('multi_kill');
        } else if (this.recentKillTimestamps.length >= 4) {
          this.localMultiKills += 1;
          this.localScore += 250;
          this.showAnnouncement(`${this.recentKillTimestamps.length}x MULTI-KILL`);
          this.awardCareerEvent('multi_kill', XP_REWARDS.multiKill, 'MULTI-KILL', 'rose');
          this.pushMedal('triple_kill', `${this.recentKillTimestamps.length}x MULTI-KILL`, 'Unstoppable Fury', XP_REWARDS.multiKill);
          soundEngine.playAnnouncerCallout('multi_kill');
        }

        if (this.localLoadout.perk1 === 'scavenger') {
          const { stats } = this.getCurrentWeaponAndAttachments();
          this.slotReserve[this.activeSlot] += stats.magSize;
        }
      } else if (this.modeId !== 'ffa' && attackerTeam === this.localTeam) {
        // Award Assist if local player damaged this bot within the last 5 seconds
        const lastHitMs = this.localDamageOnBots.get(bot.id);
        if (lastHitMs !== undefined && nowMs - lastHitMs <= 5000) {
          this.localDamageOnBots.delete(bot.id);
          this.localAssists += 1;
          this.localScore += 50;
          this.awardCareerEvent('assist', XP_REWARDS.assist, 'ASSIST', 'sky');
        }
      }

      if (this.modeId === 'tdm') {
        if (attackerTeam === 'alpha') this.modeState.alphaScore += 1;
        else this.modeState.bravoScore += 1;
      } else if (this.modeId === 'ffa' && isLocalAttacker) {
        this.modeState.alphaScore = this.localKills;
      }

      if (this.campaignMission && this.campaignRuntime && this.campaignRuntime.status === 'active') {
        bot.respawnTimer = 9999; // Campaign enemies never auto-respawn on old slot
        if (isLocalAttacker) {
          this.campaignRuntime.kills += 1;
          if (bot.isBoss) {
            this.campaignRuntime.bossEliminated = true;
            this.showAnnouncement(`${bot.bossLabel ?? 'TARGET'} ELIMINATED`);
            soundEngine.playAnnouncerStinger('capture');
          }
          if (
            headshot &&
            this.campaignMission.objectiveType === 'sniper' &&
            this.campaignMission.headshotBonusSec
          ) {
            this.campaignRuntime.timerSec += this.campaignMission.headshotBonusSec;
            const bXp = this.campaignMission.headshotBonusXp ?? 50;
            this.campaignRuntime.headshotBonusXpEarned += bXp;
            this.showAnnouncement(`HEADSHOT BONUS · +${this.campaignMission.headshotBonusSec}s / +${bXp} XP`);
          }
        }
      }

      this.pushKillFeed(
        attackerName,
        attackerTeam,
        bot.name,
        bot.team,
        weaponName,
        headshot,
        isLocalAttacker ? this.localPrestige : undefined,
      );
      return true;
    }
    return false;
  }

  private damageLocalPlayer(
    damage: number,
    attackerName: string,
    attackerTeam: TeamId,
    weaponName: string,
    headshot: boolean,
    attackerPos?: Vec3,
    attackerMeta?: { id: string; health: number; maxHealth: number },
  ): void {
    if (!this.playerAlive) return;
    if (this.sightSandboxMode) return;
    if (this.debugAdsLock !== null && this.debugFreezeSway) return;
    this.playerHealth -= damage;
    this.regenDelay = this.localLoadout.perk3 === 'tracker' ? 2.8 : 4.2;
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);
    gamepadManager.rumble(this.settings.controllerVibration, 0.52, 0.36, 115);

    if (attackerPos) {
      const dx = attackerPos.x - this.playerPos.x;
      const dz = attackerPos.z - this.playerPos.z;
      const worldAngle = Math.atan2(-dx, -dz);
      this.damageIndicatorAngle = worldAngle - this.playerYaw;
      this.damageIndicatorAlpha = 1.0;
    }

    if (this.playerHealth <= 0) {
      this.playerHealth = 0;
      this.playerAlive = false;
      this.localDeaths += 1;
      this.localStreak = 0;
      this.respawnTimer = this.modeId === 'snd' ? 9999 : 3.2;
      this.isReloading = false;
      this.inspectTimer = 0;
      this.adsToggled = false;
      this.sprintToggled = false;
      this.slideTimer = 0;
      this.mantling = false;

      const distM = attackerPos
        ? Math.round(Math.hypot(attackerPos.x - this.playerPos.x, attackerPos.z - this.playerPos.z))
        : 12;
      this.lastKillerId = attackerMeta?.id ?? null;
      this.deathCamKillerPos = attackerPos ? { ...attackerPos } : null;
      this.deathCam = {
        killerId: attackerMeta?.id ?? attackerName,
        killerName: attackerName,
        killerTeam: attackerTeam,
        weaponName,
        headshot,
        killerHealth: Math.max(0, Math.round(attackerMeta?.health ?? this.maxHealthSetting)),
        killerMaxHealth: attackerMeta?.maxHealth ?? this.maxHealthSetting,
        distanceM: distM,
      };

      if (this.modeId === 'tdm') {
        if (attackerTeam === 'alpha') this.modeState.alphaScore += 1;
        else this.modeState.bravoScore += 1;
      }

      this.pushKillFeed(attackerName, attackerTeam, this.localName, this.localTeam, weaponName, headshot);

      // In Story Campaign, operator death immediately triggers Mission Failed (instant Retry)
      if (this.campaignMission && this.campaignRuntime && this.campaignRuntime.status === 'active') {
        this.failCampaignMission(`Operator KIA — Eliminated by ${attackerName} (${weaponName})`);
      }
    }
  }

  private pushKillFeed(
    killerName: string,
    killerTeam: TeamId,
    victimName: string,
    victimTeam: TeamId,
    weaponName: string,
    headshot: boolean,
    killerPrestige?: number,
  ): void {
    this.killFeed.unshift({
      id: `${Date.now()}-${Math.random()}`,
      killerName,
      killerTeam,
      killerPrestige,
      victimName,
      victimTeam,
      weaponName,
      headshot,
      timestamp: performance.now(),
    });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  private awardCareerEvent(
    kind: CareerMatchEventKind,
    xp: number,
    label: string,
    accent: 'amber' | 'sky' | 'emerald' | 'rose',
    extra?: { weaponId?: string; headshot?: boolean },
  ): void {
    const nowMs = performance.now();
    this.xpFeed.unshift({
      id: `xp-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
      label,
      amount: xp,
      accent,
      timestamp: nowMs,
    });
    if (this.xpFeed.length > 6) {
      this.xpFeed.pop();
    }

    const aggKey = kind === 'zone_capture' ? 'Zone Captures' : label;
    const prev = this.xpItemAgg.get(aggKey);
    if (prev) {
      prev.count += 1;
      prev.xp += xp;
    } else {
      this.xpItemAgg.set(aggKey, { label: aggKey, count: 1, xp });
    }
    this.matchLiveXpEarned += xp;

    this.onCareerEvent?.({
      kind,
      xp,
      label,
      accent,
      weaponId: extra?.weaponId,
      headshot: extra?.headshot,
    });
  }

  private spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    scale: number,
    colorHex = 0xffd068,
  ): void {
    for (let i = 0; i < this.sparkPool.length; i++) {
      const p = this.sparkPool[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.life = maxLife;
        p.maxLife = maxLife;
        p.scale = scale;
        this.tempColor.setHex(colorHex);
        this.sparkInstanced.setColorAt(i, this.tempColor);
        if (this.sparkInstanced.instanceColor) {
          this.sparkInstanced.instanceColor.needsUpdate = true;
        }
        return;
      }
    }
  }

  private spawnTracer(start: Vec3, end: Vec3, colorHex: number, withSmoke = false): void {
    if (this.tracerLines.length > 18) {
      const oldest = this.tracerLines.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        oldest.mesh.geometry.dispose();
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }

    const p0 = new THREE.Vector3(start.x, start.y, start.z);
    const p1 = new THREE.Vector3(end.x, end.y, end.z);
    const delta = new THREE.Vector3().subVectors(p1, p0);
    const fullLen = delta.length();
    if (fullLen < 0.35) return;

    const dir = delta.clone().normalize();
    const streakLen = Math.min(fullLen, 22);
    const streakStart = p1.clone().addScaledVector(dir, -streakLen);
    const mid = streakStart.clone().add(p1).multiplyScalar(0.5);

    // Tapered glowing bullet streak (thin tail -> brighter hotter tip)
    const geo = new THREE.CylinderGeometry(0.015, 0.004, streakLen, 5, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.scene.add(mesh);
    this.tracerLines.push({ mesh, life: 0.095, maxLife: 0.095 });

    // Brief subtle vapor/smoke trail mid-flight
    if (withSmoke && fullLen > 5) {
      const tPos = p0.clone().lerp(p1, 0.45);
      this.spawnSmokePuff(
        tPos.x,
        tPos.y,
        tPos.z,
        (Math.random() - 0.5) * 0.15,
        0.18 + Math.random() * 0.12,
        (Math.random() - 0.5) * 0.15,
        0.28,
        0.08,
        0.24,
        0.16,
        0xe2e8f0,
      );
    }
  }

  private spawnShell(x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    let slot = this.shellPool.find((s) => !s.active);
    if (!slot) slot = this.shellPool[0];
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.rx = Math.random() * Math.PI;
    slot.ry = Math.random() * Math.PI;
    slot.rz = Math.random() * Math.PI;
    slot.vrx = 12 + Math.random() * 14;
    slot.vry = (Math.random() - 0.5) * 18;
    slot.vrz = 10 + Math.random() * 12;
    slot.life = 1.6;
    slot.bounces = 0;
  }

  private spawnSmokePuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    startScale: number,
    endScale: number,
    baseOpacity: number,
    colorHex: number,
  ): void {
    let slot = this.puffPool.find((p) => !p.active);
    if (!slot) slot = this.puffPool[0];
    slot.active = true;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.baseOpacity = baseOpacity;
    slot.sprite.position.set(x, y, z);
    slot.sprite.scale.setScalar(startScale);
    slot.sprite.visible = true;
    const mat = slot.sprite.material as THREE.SpriteMaterial;
    mat.color.setHex(colorHex);
    mat.opacity = baseOpacity;
    mat.rotation = Math.random() * Math.PI * 2;
  }

  private spawnBulletDecal(pos: Vec3, normal: Vec3): void {
    const decal = this.decalPool[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % this.decalPool.length;
    decal.position.set(
      pos.x + normal.x * 0.016,
      pos.y + normal.y * 0.016,
      pos.z + normal.z * 0.016,
    );
    decal.lookAt(pos.x + normal.x * 2, pos.y + normal.y * 2, pos.z + normal.z * 2);
    decal.rotateZ(Math.random() * Math.PI * 2);
    const s = 0.85 + Math.random() * 0.4;
    decal.scale.set(s, s, 1);
    decal.visible = true;
  }

  private detonateProjectile(pr: ActiveProjectile): void {
    const distToLocal = Math.hypot(pr.x - this.playerPos.x, pr.z - this.playerPos.z);

    const clear=(v:Vec3)=>hasLineOfSight(pr,{x:v.x,y:v.y+1,z:v.z},this.layout.colliders);
    if(pr.kind==='smoke'){
      this.smokeClouds.push({x:pr.x,z:pr.z,y:pr.y+1.3,life:9});
      soundEngine.playFieldEffect('smoke',distToLocal);
      return;
    }
    if(pr.kind==='flash'||pr.kind==='stun'){
      const stun=pr.kind==='stun';
      soundEngine.playFieldEffect(stun?'stun':'flash',distToLocal);
      if(distToLocal<pr.blastRadius&&clear(this.playerPos)){
        const strength=(1-distToLocal/pr.blastRadius)*(this.localLoadout.perk3==='tac_mask'?.35:1);
        this.flashAlpha=Math.max(this.flashAlpha,strength*(stun?.22:.96));
        if(stun){this.stunLeft=3.8*strength;this.cameraTrauma+=.32*strength}
      }
      for(const b of this.bots){
        if(!b.alive||(this.modeId!=='ffa'&&b.team===pr.ownerTeam))continue;
        if(Math.hypot(b.x-pr.x,b.z-pr.z)<pr.blastRadius&&clear(b)){
          if(stun){b.stunTimer=4;b.fireCooldown=Math.max(b.fireCooldown,1.25)}
          else b.flashBlindTimer=3.2;
        }
      }
      return;
    }
    if(pr.kind==='thermite'){
      this.fires.push({source:pr,life:4.5,tick:0});
      soundEngine.playFieldEffect('thermite',distToLocal);
      return;
    }
    for(let i=0;i<13;i++){
      const a=i*2.4;
      this.spawnSmokePuff(pr.x+Math.cos(a)*.8,pr.y+.35,pr.z+Math.sin(a)*.8,Math.cos(a)*4,1+Math.random()*3,Math.sin(a)*4,i<6?.4:1.9,.65,i<6?3:5,.92,i<6?0xff9032:0x514941);
    }
    // Explosive detonation (Frag / Rocket)
    soundEngine.playExplosion(distToLocal);
    if (this.settings.dynamicLighting) {
      this.explosionLight.position.set(pr.x, Math.max(0.5, pr.y + 0.65), pr.z);
      this.explosionLightIntensity = pr.kind === 'rocket' ? 85 : 68;
      this.explosionLight.intensity = this.explosionLightIntensity;
      this.explosionLight.visible = true;
    }
    if (distToLocal < 14) {
      const prox = 1 - distToLocal / 14;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55 * prox);
      gamepadManager.rumble(this.settings.controllerVibration, 0.85 * prox, 0.55 * prox, 240);
    }

    for (let i = 0; i < 18; i++) {
      this.spawnSpark(
        pr.x,
        pr.y + 0.3,
        pr.z,
        (Math.random() - 0.5) * 11,
        Math.random() * 7 + 1,
        (Math.random() - 0.5) * 11,
        0.55,
        1.8,
      );
    }

    this.splash(pr);
  }

  private splash(pr:ActiveProjectile){
    if (this.headshotsOnly) return;
    const distToLocal=Math.hypot(pr.x-this.playerPos.x,pr.z-this.playerPos.z,pr.y-this.playerPos.y-.8);
    const clear=(v:Vec3)=>hasLineOfSight(pr,{x:v.x,y:v.y+.9,z:v.z},this.layout.colliders);
    // Damage nearby bots
    let scoredLocalSplashHit = false;
    for (const b of this.bots) {
      if (!b.alive) continue;
      if (this.modeId !== 'ffa' && b.team === pr.ownerTeam && pr.ownerId !== b.id) continue;
      const d = Math.hypot(b.x - pr.x, b.z - pr.z,b.y+.8-pr.y);
      if (d < pr.blastRadius && clear(b)) {
        const dmg = Math.round(pr.damage * (1 - d / pr.blastRadius));
        const isLocalOwner = pr.ownerId === multiplayerNet.getLocalId();
        const killed = this.damageBot(
          b,
          dmg,
          pr.ownerName,
          pr.ownerTeam,
          pr.weaponName,
          false,
          isLocalOwner,
          pr.weaponId,
        );
        if (isLocalOwner) {
          if (!scoredLocalSplashHit) {
            scoredLocalSplashHit = true;
            if (pr.kind === 'rocket') this.shotsHit += 1;
          }
          this.hitMarker = killed ? 'kill' : 'hit';
          this.hitMarkerTime = performance.now();
          soundEngine.playHitMarker(killed ? 'kill' : 'hit');
        }
      }
    }

    if (pr.ownerId === multiplayerNet.getLocalId()) {
      for (const peer of this.remotePeers.values()) {
        if (!peer.alive || (this.modeId !== 'ffa' && peer.team === pr.ownerTeam)) continue;
        const pos = peer.currentPos;
        const d = Math.hypot(pos.x - pr.x, pos.y + 0.8 - pr.y, pos.z - pr.z);
        if (d >= pr.blastRadius || !clear(pos)) continue;
        const damage = Math.round(pr.damage * (1 - d / pr.blastRadius));
        if (damage <= 0) continue;
        multiplayerNet.sendHitEvent({
          targetId: peer.id, attackerId: pr.ownerId, damage, headshot: false, weaponName: pr.weaponName,
        });
        if (pr.kind === 'rocket' && !scoredLocalSplashHit) this.shotsHit += 1;
        scoredLocalSplashHit = true;
        this.hitMarker = 'hit';
        this.hitMarkerTime = performance.now();
      }
    }

    // Damage local player if close
    if (distToLocal < pr.blastRadius && this.playerAlive && clear(this.playerPos)) {
      const flakMult = this.localLoadout.perk1 === 'flak_jacket' ? 0.6 : 1.0;
      const dmg = Math.round(pr.damage * (1 - distToLocal / pr.blastRadius) * flakMult);
      if (dmg > 4) {
        this.damageLocalPlayer(dmg, pr.ownerName, pr.ownerTeam, pr.weaponName, false, {
          x: pr.x,
          y: pr.y,
          z: pr.z,
        });
      }
    }
  }

  private updateZoneVisuals(): void {
    if (!this.builtMap) return;
    for (const zv of this.builtMap.zoneVisuals) {
      const st = this.modeState.zones.find((z) => z.id === zv.id);
      if (!st || !st.active) {
        zv.ringMesh.visible = false;
        zv.beaconMesh.visible = false;
        continue;
      }
      zv.ringMesh.visible = true;
      zv.beaconMesh.visible = true;
      const hex = st.contested
        ? 0xf59e0b
        : st.owner === 'alpha'
        ? 0x38bdf8
        : st.owner === 'bravo'
        ? 0xf97316
        : 0xe2e8f0;
      zv.material.color.setHex(hex);
      (zv.beaconMesh.material as THREE.MeshBasicMaterial).color.setHex(hex);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.033, Math.max(0.001, rawDt));

    // The full-bleed deployment screen completely covers the 3D tour.
    if (this.enginePhase === 'tour' && document.querySelector('.deploy')) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }

    // FPS counter + Auto-Adaptive 60 FPS Governor (works on phones, Android/DeX desktop mode, and laptops)
    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;

      if (this.enginePhase === 'playing' && !this.isSoftwareGl && this.perfTier < 2) {
        if (this.currentFps < 46) {
          this.lowFpsStrikes += 1;
          if (this.lowFpsStrikes >= 3) {
            this.lowFpsStrikes = 0;
            this.perfTier += 1;
            this.postfx.setEnabled(false);
            this.applyPixelRatio();
            const w = this.container.clientWidth || window.innerWidth;
            const h = this.container.clientHeight || window.innerHeight;
            this.renderer.setSize(w, h, false);
            this.postfx.setSize(w, h, this.renderer.getPixelRatio());
            this.applyShadowSettings();
          }
        } else {
          this.lowFpsStrikes = Math.max(0, this.lowFpsStrikes - 1);
        }
      }
    }

    if (this.enginePhase === 'tour') {
      this.updateTourCamera(dt);
    } else if (this.enginePhase === 'playing') {
      this.updateGameplay(dt, now);
    } else if (this.enginePhase === 'paused') {
      const gp = gamepadManager.poll(this.settings);
      if (gp.pausePressed && performance.now() >= this.pauseDebounceUntil) {
        this.pauseDebounceUntil = performance.now() + 260;
        this.onResumeRequested?.();
      }
    }

    // Advance slow CoD-style cosmic swirl on Dark Matter & Dark Aether mastery camos
    updateAnimatedCamos(dt);

    this.postfx.render({
      timeSec: now * 0.001,
      adsFactor: this.enginePhase === 'playing' ? this.adsFactor : 0,
      cameraTrauma: this.enginePhase === 'playing' ? this.cameraTrauma : 0,
      isSprinting: this.enginePhase === 'playing' && this.sprintBlend > 0.45,
    });

    // Software WebGL loop pacing via afterDraw(tick), GPU via rAF (with optional FPS cap)
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else if (this.settings.fpsCap > 0) {
      const targetMs = 1000 / this.settings.fpsCap;
      const elapsed = performance.now() - now;
      if (elapsed < targetMs - 2) {
        this.frameId = window.setTimeout(() => {
          if (!this.disposed) this.frameId = requestAnimationFrame(this.tick);
        }, targetMs - elapsed);
      } else {
        this.frameId = requestAnimationFrame(this.tick);
      }
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateTourCamera(dt: number): void {
    this.tourAngle += dt * 0.14;
    const spanX = this.layout.preset.bounds.maxX - this.layout.preset.bounds.minX;
    const radius = Math.min(28, spanX * 0.56);
    const height = this.layout.preset.biome === 'warehouse' ? 6.5 : 11.5;
    this.camera.position.set(
      Math.cos(this.tourAngle) * radius,
      height + Math.sin(this.tourAngle * 2) * 1.2,
      Math.sin(this.tourAngle) * radius,
    );
    this.camera.lookAt(0, 2.0, 0);
    this.builtMap?.updateAtmosphere(dt, this.settings.fogParticles, this.settings.dynamicLighting);
  }

  private updateGameplay(dt: number, nowMs: number): void {
    // Poll HTML5 Gamepad API once per frame
    const gp = gamepadManager.poll(this.settings);
    this.controllerConnected = gp.connected;
    if (gamepadManager.hasActiveInput(gp)) {
      this.activeInputDevice = gp.deviceKind;
    }
    this.gamepadScoreboardHeld = gp.scoreboardHeld;
    this.gamepadInteractHeld = gp.reloadHeld;

    if (gp.pausePressed && performance.now() >= this.pauseDebounceUntil) {
      this.pauseDebounceUntil = performance.now() + 260;
      this.onPauseRequested();
      return;
    }

    // Hitstop ticks visual juice while briefly pausing simulation physics
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }
    const simDt = this.hitstopTimer > 0 ? dt * 0.12 : dt;
    if (!this.sightSandboxMode) {
      this.matchElapsed += simDt;
    }

    if (this.announcementTimer > 0) {
      this.announcementTimer -= dt;
      if (this.announcementTimer <= 0) this.announcement = null;
    }
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.45);
    if (this.damageIndicatorAlpha > 0) this.damageIndicatorAlpha = Math.max(0, this.damageIndicatorAlpha - dt * 1.4);
    if (this.cameraTrauma > 0) this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 2.2);

    // 0. Animate biome dust/snow/ash particles & dynamic fixture lights
    this.builtMap?.updateAtmosphere(dt, this.settings.fogParticles, this.settings.dynamicLighting);

    // 1. Update Local Player Movement, Gamepad, Aim Assist & Weapons
    this.updateLocalPlayer(simDt, dt, gp);
    this.updateField(simDt);
    soundEngine.stepForest(this.layout.preset.id,simDt);

    // Silent Sight Alignment Sandbox skips bots, match timer/rules, and network broadcast
    if (!this.sightSandboxMode) {
      // 2. Update Bots & Remote Peers
      this.updateBots(simDt, nowMs / 1000);
      this.updateRemotePeers(dt);

      // 3. Update Projectiles, Sparks, Tracers, Smoke, Explosion Flash
      this.updateEffects(simDt);

      // 4. Step Game Mode Rules (TDM, Domination, Hardpoint, S&D, FFA)
      this.updateModeRules(simDt);

      // 5. Network sync broadcast (~20Hz)
      if (multiplayerNet.isConnected()) {
        this.netSyncAccum += dt;
        if (this.netSyncAccum >= 0.05) {
          this.netSyncAccum = 0;
          const { weapon } = this.getCurrentWeaponAndAttachments();
          multiplayerNet.sendLocalState({
            id: multiplayerNet.getLocalId(),
            name: this.localName,
            team: this.localTeam,
            x: this.playerPos.x,
            y: this.playerPos.y,
            z: this.playerPos.z,
            yaw: this.playerYaw,
            pitch: this.playerPitch,
            crouching: this.crouching,
            alive: this.playerAlive,
            health: this.playerHealth,
            weaponId: weapon.id,
            operatorId: sanitizeOperatorId(this.localLoadout.operatorId ?? DEFAULT_OPERATOR_ID),
            firing: this.muzzleFlashTimer > 0,
            timestamp: nowMs,
          });
        }
      }
    }

    // 6. Publish throttled HUD snapshot (~12Hz)
    this.hudPublishAccum += dt;
    if (this.hudPublishAccum >= 0.08) {
      this.hudPublishAccum = 0;
      this.publishHudSnapshot();
    }
  }

  private updateLocalPlayer(simDt: number, realDt: number, gp: GamepadActionState): void {
    const { weapon, attachments, stats } = this.getCurrentWeaponAndAttachments();

    // Tick active killstreak timers
    if (this.uavActiveTimer > 0) this.uavActiveTimer = Math.max(0, this.uavActiveTimer - simDt);
    if (this.counterUavActiveTimer > 0) this.counterUavActiveTimer = Math.max(0, this.counterUavActiveTimer - simDt);
    if (this.airstrikeIncomingTimer > 0) this.airstrikeIncomingTimer = Math.max(0, this.airstrikeIncomingTimer - simDt);

    if (!this.playerAlive) {
      if (this.modeId !== 'snd') {
        this.respawnTimer -= simDt;
        if (this.respawnTimer <= 0) {
          this.respawnLocalPlayer();
        }
      }
      // Killcam / Death Cam: smoothly track live killer position with subtle dramatic zoom
      let lookTarget = this.deathCamKillerPos;
      if (this.deathCam) {
        const killerBot = this.bots.find((b) => b.id === this.deathCam?.killerId && b.alive);
        if (killerBot) {
          lookTarget = { x: killerBot.x, y: killerBot.y + 1.38, z: killerBot.z };
          this.deathCam.killerHealth = Math.round(killerBot.health);
        } else {
          const killerPeer = this.remotePeers.get(this.deathCam.killerId);
          if (killerPeer && killerPeer.alive) {
            lookTarget = {
              x: killerPeer.currentPos.x,
              y: killerPeer.currentPos.y + 1.38,
              z: killerPeer.currentPos.z,
            };
            this.deathCam.killerHealth = Math.round(killerPeer.health);
          }
        }
      }
      const camX = this.playerPos.x;
      const camY = this.playerPos.y + 0.78;
      const camZ = this.playerPos.z;
      this.camera.position.set(camX, camY, camZ);
      if (lookTarget) {
        const dx = lookTarget.x - camX;
        const dy = lookTarget.y - camY;
        const dz = lookTarget.z - camZ;
        const horiz = Math.max(0.01, Math.hypot(dx, dz));
        const targetYaw = Math.atan2(-dx, -dz);
        const targetPitch = THREE.MathUtils.clamp(Math.atan2(dy, horiz), -0.6, 0.6);
        let yawDiff = ((targetYaw - this.smoothCamYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        this.smoothCamYaw += yawDiff * Math.min(1, realDt * 6.5);
        this.smoothCamPitch = THREE.MathUtils.damp(this.smoothCamPitch, targetPitch, 6.5, realDt);
        this.camera.rotation.set(this.smoothCamPitch, this.smoothCamYaw, 0.14);
        const deathFov = Math.max(46, this.settings.fov - 16);
        if (Math.abs(this.camera.fov - deathFov) > 0.1) {
          this.camera.fov = THREE.MathUtils.damp(this.camera.fov, deathFov, 4.5, realDt);
          this.camera.updateProjectionMatrix();
        }
      } else {
        this.camera.rotation.set(-0.25, this.playerYaw, 0.35);
      }
      this.weaponHolder.visible = false;
      this.muzzleLight.intensity = 0;
      return;
    }

    this.weaponHolder.visible = true;
    this.timeSinceLastShot += realDt;
    if (this.meleeTimer > 0) this.meleeTimer = Math.max(0, this.meleeTimer - realDt);
    if (this.meleeCooldown > 0) this.meleeCooldown = Math.max(0, this.meleeCooldown - realDt);

    // Health regeneration after delay (scales to custom HealthPreset)
    if (this.playerHealth < this.maxHealthSetting) {
      this.regenDelay -= simDt;
      if (this.regenDelay <= 0) {
        this.playerHealth = Math.min(
          this.maxHealthSetting,
          this.playerHealth + simDt * Math.max(12, this.maxHealthSetting * 0.24),
        );
      }
    }

    // Gamepad edge-triggered combat & movement actions
    if (gp.connected) {
      if (gp.jumpPressed) {
        this.jumpBufferTimer = 0.14;
        this.slideTimer = 0;
      }
      if (this.prevGamepadJumpHeld && !gp.jumpHeld && this.playerVel.y > 2.2) {
        this.playerVel.y *= 0.55;
      }
      this.prevGamepadJumpHeld = gp.jumpHeld;

      if (gp.crouchPressed) {
        this.triggerCrouchOrSlide(this.wasSprintingLastFrame);
      }
      if (gp.sprintPressed) {
        this.sprintToggled = !this.sprintToggled;
      }
      if (gp.swapPressed) {
        this.activeSlot = this.activeSlot === 0 ? 1 : 0;
        this.adsToggled = false;
        this.inspectTimer = 0;
        this.equipCurrentWeapon(false);
        soundEngine.playReload('bolt');
      }
      if (gp.tacticalPressed) {
        this.useTactical();
      }
      if (gp.lethalPressed) {
        this.useLethal();
      }
      if (gp.meleePressed) {
        this.performQuickMelee();
      }
      if (gp.dpadRightPressed) {
        this.triggerKillstreak();
      }
      if (gp.dpadLeftHeld) {
        this.dpadLeftHoldTimer += realDt;
        if (this.dpadLeftHoldTimer >= 0.32 && this.inspectTimer <= 0) {
          this.startWeaponInspect();
          this.dpadLeftHoldTimer = -2.0; // prevent retrigger while held
        }
      } else {
        this.dpadLeftHoldTimer = 0;
      }
      if (gp.reloadPressed) {
        const nearBombSite =
          this.modeId === 'snd' &&
          this.modeState.zones.some((z) => Math.hypot(this.playerPos.x - z.x, this.playerPos.z - z.z) <= 3.8);
        if (!nearBombSite) {
          this.startReload();
        }
      }
    } else {
      this.prevGamepadJumpHeld = false;
      this.dpadLeftHoldTimer = 0;
    }

    // Keyboard turning fallback (ArrowLeft / ArrowRight) for accessibility & non-pointerlock testing
    const keyTurnSpeed = 2.2;
    if (this.keys.has('ArrowLeft')) this.playerYaw += keyTurnSpeed * simDt;
    if (this.keys.has('ArrowRight')) this.playerYaw -= keyTurnSpeed * simDt;

    // Combined KBM + Left-Stick + Touch Joystick Movement Input
    const kb = this.getKeybinds();
    let kbForward = 0;
    let kbRight = 0;
    if (this.keys.has(kb.moveForward) || (this.keys.has('ArrowUp') && !this.isKeyBoundToAny('ArrowUp'))) kbForward += 1;
    if (this.keys.has(kb.moveBack) || (this.keys.has('ArrowDown') && !this.isKeyBoundToAny('ArrowDown'))) kbForward -= 1;
    if (this.keys.has(kb.moveRight)) kbRight += 1;
    if (this.keys.has(kb.moveLeft)) kbRight -= 1;

    const inputForward = THREE.MathUtils.clamp(kbForward - gp.moveY + this.touchInput.moveY, -1, 1);
    const inputRight = THREE.MathUtils.clamp(kbRight + gp.moveX + this.touchInput.moveX, -1, 1);
    const moveMag = Math.min(1, Math.hypot(inputForward, inputRight));
    const isMoving = moveMag > 0.08;

    // ADS & Fire desire (Mouse, Gamepad LT/RT, or Touch Controls)
    const kbAds = this.settings.adsMode === 'toggle' ? this.adsToggled : this.mouseDownRight;
    const wantsAds = (kbAds || gp.ads || this.touchInput.ads) && !this.isReloading && this.meleeTimer <= 0;
    const wantsFire = this.mouseDownLeft || gp.fire || this.touchInput.fire;

    // Sprint desire (Hold or Toggle on keyboard, L3 on controller, or Touch joystick push)
    if (inputForward <= 0.25 || wantsAds || wantsFire || this.crouching || this.isReloading || this.meleeTimer > 0) {
      this.sprintToggled = false;
    }
    const kbSprintHeld =
      this.keys.has(kb.sprint) ||
      (kb.sprint === 'ShiftLeft' && this.keys.has('ShiftRight') && !this.isKeyBoundToAny('ShiftRight'));
    const wantsSprint =
      this.settings.sprintMode === 'toggle'
        ? this.sprintToggled || gp.sprintHeld || this.touchInput.sprint
        : kbSprintHeld || this.sprintToggled || gp.sprintHeld || this.touchInput.sprint;
    const isSprinting =
      wantsSprint &&
      inputForward > 0.25 &&
      !this.crouching &&
      !wantsAds &&
      !wantsFire &&
      !this.isReloading &&
      this.meleeTimer <= 0 &&
      this.slideTimer <= 0;
    this.wasSprintingLastFrame = isSprinting;

    // Cancel Weapon Inspect immediately on combat/movement interrupt
    if (this.inspectTimer > 0) {
      if (wantsFire || wantsAds || isSprinting || this.isReloading || this.meleeTimer > 0 || this.slideTimer > 0) {
        this.inspectTimer = 0;
      } else {
        this.inspectTimer = Math.max(0, this.inspectTimer - realDt);
      }
    }

    // Sprint-to-fire transition window (drains rapidly when firing)
    if (isSprinting) {
      const stfSec = Math.max(0.05, (stats.sprintToFireMs || 160) / 1000) * 0.55;
      this.sprintToFireTimer = Math.max(this.sprintToFireTimer, stfSec);
    } else if (this.sprintToFireTimer > 0) {
      this.sprintToFireTimer = Math.max(0, this.sprintToFireTimer - simDt * (wantsFire ? 2.2 : 1.0));
    }

    // Controller-Only Rotational + Slowdown Aim Assist & Right-Stick Look
    let aimAssistSlowdown = 1.0;
    const hasStickLook = Math.abs(gp.lookX) > 0.001 || Math.abs(gp.lookY) > 0.001;
    const hasStickMove = Math.hypot(gp.moveX, gp.moveY) > 0.08;
    if (gp.connected && (hasStickLook || hasStickMove || gp.fire || gp.ads)) {
      this.activeInputDevice = gp.deviceKind;
    }
    if (gp.connected && (hasStickLook || this.activeInputDevice !== 'kbm')) {
      const eyeHeightNow = THREE.MathUtils.lerp(1.58, 1.12, this.crouchLerp);
      const eyePos: Vec3 = {
        x: this.playerPos.x,
        y: this.playerPos.y + eyeHeightNow,
        z: this.playerPos.z,
      };

      if (this.settings.controllerAimAssist) {
        const aaTargets: AimAssistTarget[] = [];
        for (let i = 0; i < this.bots.length; i++) {
          const b = this.bots[i];
          if (!b.alive) continue;
          if (this.modeId !== 'ffa' && b.team === this.localTeam) continue;
          const targetPt = { x: b.x, y: b.y + 1.15, z: b.z };
          if (hasLineOfSight(eyePos, targetPt, this.layout.colliders)) {
            aaTargets.push(targetPt);
          }
        }
        this.remotePeers.forEach((p) => {
          if (!p.alive) return;
          if (this.modeId !== 'ffa' && p.team === this.localTeam) return;
          const targetPt = { x: p.currentPos.x, y: p.currentPos.y + 1.15, z: p.currentPos.z };
          if (hasLineOfSight(eyePos, targetPt, this.layout.colliders)) {
            aaTargets.push(targetPt);
          }
        });

        const isMovingOrAiming = hasStickMove || hasStickLook;
        const aa = gamepadManager.computeAimAssistDelta({
          eyePos,
          playerYaw: this.playerYaw,
          playerPitch: this.playerPitch,
          targets: aaTargets,
          isAds: this.adsFactor > 0.35,
          isMovingOrAiming,
          strength: this.settings.controllerAimAssistStrength ?? 0.75,
          dt: realDt,
        });
        this.playerYaw += aa.yawDelta;
        this.playerPitch = Math.max(
          -Math.PI * 0.47,
          Math.min(Math.PI * 0.47, this.playerPitch + aa.pitchDelta),
        );
        aimAssistSlowdown = aa.slowdownFactor;
      }

      if (hasStickLook) {
        const gpSensX = 2.65 * (this.settings.controllerSensX ?? 1.5);
        const gpSensY = 2.15 * (this.settings.controllerSensY ?? 1.3);
        const gpAdsScale = THREE.MathUtils.lerp(1, this.settings.controllerAdsMult ?? 0.65, this.adsFactor);
        const gpInv = this.settings.controllerInvertY ? -1 : 1;

        const dYaw = gp.lookX * gpSensX * gpAdsScale * aimAssistSlowdown * realDt;
        const dPitch = gp.lookY * gpSensY * gpAdsScale * aimAssistSlowdown * gpInv * realDt;
        this.playerYaw -= dYaw;
        this.playerPitch = Math.max(
          -Math.PI * 0.47,
          Math.min(Math.PI * 0.47, this.playerPitch - dPitch),
        );

        // Manual pull-down cancels pending auto recoil recovery cleanly
        if (dPitch > 0 && this.pendingRecoilPitch > 0) {
          this.pendingRecoilPitch = Math.max(0, this.pendingRecoilPitch - dPitch);
        }

        const swayMult = 1 - this.adsFactor * 0.72;
        this.weaponSwayX = THREE.MathUtils.clamp(this.weaponSwayX - gp.lookX * 0.009 * swayMult, -0.022, 0.022);
        this.weaponSwayY = THREE.MathUtils.clamp(this.weaponSwayY + gp.lookY * 0.007 * swayMult, -0.016, 0.016);
      }
    }

    // Balanced Recoil Recovery (snaps smoothly back after burst pause)
    if (this.timeSinceLastShot > 0.28) {
      this.burstShotIndex = 0;
    }
    if (
      this.timeSinceLastShot > 0.1 &&
      (Math.abs(this.pendingRecoilPitch) > 0.0004 || Math.abs(this.pendingRecoilYaw) > 0.0004)
    ) {
      const nextPitch = THREE.MathUtils.damp(this.pendingRecoilPitch, 0, 11, realDt);
      const nextYaw = THREE.MathUtils.damp(this.pendingRecoilYaw, 0, 11, realDt);
      const deltaP = this.pendingRecoilPitch - nextPitch;
      const deltaY = this.pendingRecoilYaw - nextYaw;
      this.playerPitch = Math.max(
        -Math.PI * 0.47,
        Math.min(Math.PI * 0.47, this.playerPitch - deltaP * 0.72),
      );
      this.playerYaw -= deltaY * 0.72;
      this.pendingRecoilPitch = nextPitch;
      this.pendingRecoilYaw = nextYaw;
    }

    // Movement Velocity (with Tactical Forward Slide Impulse & 5-Kill Counter-UAV Speed Boost)
    const perkSpeedMult =
      (this.localLoadout.perk1 === 'lightweight' ? 1.07 : 1.0) *
      (isSprinting && this.localLoadout.perk1 === 'double_time' ? 1.1 : 1.0) *
      (this.counterUavActiveTimer > 0 ? 1.18 : 1.0);
    const adsSlow = this.adsFactor > 0.3 ? 0.72 : 1.0;
    const crouchSlow = this.crouching ? 0.58 : 1.0;
    const sprintMult = isSprinting ? 1.42 : 1.0;
    const baseMoveSpeed = stats.movementSpeedMs > 0 ? stats.movementSpeedMs : 5.4 * weapon.mobility;
    const moveSpeed = (this.stunLeft>0?.36:1) * baseMoveSpeed * perkSpeedMult * sprintMult * adsSlow * crouchSlow;

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - simDt);
      const slideFrac = this.slideTimer / 0.62;
      const slideSpeed = THREE.MathUtils.lerp(3.6, 11.2, slideFrac) * (baseMoveSpeed / 5.4);
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, this.slideDirX * slideSpeed, 14, simDt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, this.slideDirZ * slideSpeed, 14, simDt);
      this.leanLerp = THREE.MathUtils.damp(this.leanLerp, -0.85, 10, realDt);
      if (Math.random() < simDt * 18) {
        this.spawnSmokePuff(
          this.playerPos.x + (Math.random() - 0.5) * 0.32,
          this.playerPos.y + 0.1,
          this.playerPos.z + (Math.random() - 0.5) * 0.32,
          -this.slideDirX * 0.8 + (Math.random() - 0.5) * 0.4,
          0.35 + Math.random() * 0.2,
          -this.slideDirZ * 0.8 + (Math.random() - 0.5) * 0.4,
          0.4,
          0.18,
          0.52,
          0.26,
          0xc8beae,
        );
      }
      if (this.slideTimer <= 0) {
        const holdingCrouch =
          this.settings.crouchMode === 'hold' &&
          (this.keys.has(kb.crouchSlide) ||
            (kb.crouchSlide === 'KeyC' && this.keys.has('ControlLeft') && !this.isKeyBoundToAny('ControlLeft')));
        if (!holdingCrouch && inputForward > 0.25 && !wantsAds && !wantsFire) {
          // Seamless slide -> sprint flow (maintains sprint momentum out of slide!)
          this.crouching = false;
          this.sprintToggled = true;
        } else if (!holdingCrouch && this.settings.crouchMode === 'hold') {
          this.crouching = false;
        }
      }
    } else {
      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      let wishX = -sinY * inputForward + cosY * inputRight;
      let wishZ = -cosY * inputForward - sinY * inputRight;
      const wishLen = Math.hypot(wishX, wishZ);
      if (wishLen > 1) {
        wishX /= wishLen;
        wishZ /= wishLen;
      }

      // Crisp arcade acceleration
      const accel = this.grounded ? 18 : 6;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, wishX * moveSpeed, accel, simDt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, wishZ * moveSpeed, accel, simDt);
      this.leanLerp = THREE.MathUtils.damp(this.leanLerp, 0, 10, realDt);
    }

    // Coyote time & jump buffer
    if (this.grounded) this.coyoteTimer = 0.1;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - simDt);

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - simDt);

    // CoD-style Mantling / Climbing onto solid crates, barriers, walls, containers, and upper levels
    if (!this.mantling && this.jumpBufferTimer > 0) {
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      const probeX = this.playerPos.x + fwdX * 0.92;
      const probeZ = this.playerPos.z + fwdZ * 0.92;
      const bounds = this.layout.preset.bounds;
      let bestTopY = Infinity;
      let bestTarget: Vec3 | null = null;

      for (const box of this.layout.colliders) {
        if (box.collidable === false) continue;
        const halfW = box.w * 0.5;
        const halfD = box.d * 0.5;
        const topY = box.y + box.h;
        const deltaH = topY - this.playerPos.y;
        // Climbable height band: 0.45m (waist-high crate) up to 2.45m (direct climb or mid-air grab onto 3m containers!)
        if (deltaH < 0.45 || deltaH > 2.45) continue;

        if (
          probeX >= box.x - halfW - 0.36 &&
          probeX <= box.x + halfW + 0.36 &&
          probeZ >= box.z - halfD - 0.36 &&
          probeZ <= box.z + halfD + 0.36
        ) {
          // Compute landing point stepped safely onto the top surface inside map bounds
          const tx = THREE.MathUtils.clamp(
            THREE.MathUtils.clamp(this.playerPos.x + fwdX * 1.05, box.x - halfW + 0.32, box.x + halfW - 0.32),
            bounds.minX + 0.65,
            bounds.maxX - 0.65,
          );
          const tz = THREE.MathUtils.clamp(
            THREE.MathUtils.clamp(this.playerPos.z + fwdZ * 1.05, box.z - halfD + 0.32, box.z + halfD - 0.32),
            bounds.minZ + 0.65,
            bounds.maxZ - 0.65,
          );

          // Verify clear standing headroom (1.5m) above the ledge so we never clip into stacked upper containers
          let blocked = false;
          for (const other of this.layout.colliders) {
            if (other === box || other.collidable === false) continue;
            const oHalfW = other.w * 0.5 + 0.32;
            const oHalfD = other.d * 0.5 + 0.32;
            if (
              tx >= other.x - oHalfW &&
              tx <= other.x + oHalfW &&
              tz >= other.z - oHalfD &&
              tz <= other.z + oHalfD &&
              other.y < topY + 1.5 &&
              other.y + other.h > topY + 0.15
            ) {
              blocked = true;
              break;
            }
          }

          if (!blocked && topY < bestTopY) {
            bestTopY = topY;
            bestTarget = { x: tx, y: topY + 0.02, z: tz };
          }
        }
      }

      if (bestTarget) {
        this.mantling = true;
        this.mantleElapsed = 0;
        this.mantleDuration = THREE.MathUtils.clamp(0.24 + (bestTarget.y - this.playerPos.y) * 0.09, 0.26, 0.44);
        this.mantleStart = { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z };
        this.mantleTarget = bestTarget;
        this.playerVel.x = 0;
        this.playerVel.y = 0;
        this.playerVel.z = 0;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.crouching = false;
        this.slideTimer = 0;
        this.adsToggled = false;
        this.recoilKickPitch = Math.min(0.18, this.recoilKickPitch + 0.12);
        soundEngine.playFootstep('concrete', true, 0);
      }
    }

    if (this.mantling) {
      this.mantleElapsed += simDt;
      const t = Math.min(1, this.mantleElapsed / this.mantleDuration);
      // Fast vertical lift first, smooth horizontal step-onto-ledge curve
      const liftEase = 1 - Math.pow(1 - t, 2.5);
      const horizEase = t * t * (3 - 2 * t);
      this.playerPos.x = THREE.MathUtils.lerp(this.mantleStart.x, this.mantleTarget.x, horizEase);
      this.playerPos.y = THREE.MathUtils.lerp(this.mantleStart.y, this.mantleTarget.y, liftEase);
      this.playerPos.z = THREE.MathUtils.lerp(this.mantleStart.z, this.mantleTarget.z, horizEase);
      this.playerVel.x = 0;
      this.playerVel.y = 0;
      this.playerVel.z = 0;
      if (t >= 1) {
        this.mantling = false;
        this.grounded = true;
        soundEngine.playFootstep('metal', false, 0);
      }
    } else {
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.playerVel.y = this.localLoadout.perk1 === 'lightweight' ? 7.4 : 6.8;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.crouching = false;
        this.slideTimer = 0;
      }

      // Gravity
      this.playerVel.y -= 19.5 * simDt;

      const resolved = resolveCylinderCollisions(
        {
          x: this.playerPos.x + this.playerVel.x * simDt,
          y: this.playerPos.y + this.playerVel.y * simDt,
          z: this.playerPos.z + this.playerVel.z * simDt,
        },
        0.45,
        this.crouching ? 1.25 : 1.72,
        this.layout.colliders,
        this.layout.preset.bounds,
      );

      this.playerPos.x = resolved.x;
      this.playerPos.y = resolved.y;
      this.playerPos.z = resolved.z;
      this.grounded = resolved.grounded;
      if (this.grounded && this.playerVel.y < 0) this.playerVel.y = 0;
    }

    // Footstep synth synced to horizontal distance traveled
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.grounded && horizSpeed > 1.2 && this.slideTimer <= 0) {
      const distStep = horizSpeed * simDt;
      this.footstepAccum += distStep;
      this.weaponBobPhase += distStep * 2.1;
      const stepStride = isSprinting ? 2.2 : 1.75;
      if (this.footstepAccum >= stepStride) {
        this.footstepAccum = 0;
        const surf =
          this.layout.preset.groundMaterial === 'metal'
            ? 'metal'
            : this.layout.preset.groundMaterial === 'sandstone'
            ? 'dirt'
            : 'concrete';
        if (this.localLoadout.perk3 !== 'dead_silence' || isSprinting) {
          soundEngine.playFootstep(surf, isSprinting);
        }
      }
    }

    // Multi-stage realistic Reload Foley tick (release -> out -> slap in -> bolt rack)
    if (this.isReloading) {
      this.reloadTimer -= simDt;
      const frac = 1 - Math.max(0, this.reloadTimer) / Math.max(0.1, this.reloadDuration);
      if (frac >= 0.18 && !this.reloadStageFlags[0]) {
        this.reloadStageFlags[0] = true;
        soundEngine.playReload('out');
      }
      if (frac >= 0.64 && !this.reloadStageFlags[1]) {
        this.reloadStageFlags[1] = true;
        soundEngine.playReload('in');
      }
      if (frac >= 0.85 && !this.reloadStageFlags[2]) {
        this.reloadStageFlags[2] = true;
        soundEngine.playReload('bolt');
      }
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const need = stats.magSize - this.slotAmmo[this.activeSlot];
        const take = Math.min(need, this.slotReserve[this.activeSlot]);
        this.slotAmmo[this.activeSlot] += take;
        this.slotReserve[this.activeSlot] -= take;
        if (!this.reloadStageFlags[2]) {
          soundEngine.playReload('bolt');
        }
      }
    }

    // Fire weapon (Mouse LMB or Gamepad RT)
    if (!wantsFire) {
      this.semiLocked = false;
    }
    if (this.fireCooldown > 0) this.fireCooldown -= simDt;
    if (
      wantsFire &&
      !this.isReloading &&
      this.fireCooldown <= 0 &&
      !this.semiLocked &&
      this.meleeTimer <= 0
    ) {
      this.sprintToggled = false;
      if (this.sprintToFireTimer <= 0.01) {
        this.fireLocalWeapon();
      }
    }

    // Smooth ADS & FOV zoom interpolation
    const quickdrawMult = this.localLoadout.perk2 === 'quickdraw' ? 1.28 : 1.0;
    const adsTarget = this.debugAdsLock !== null ? (this.debugAdsLock ? 1 : 0) : wantsAds ? 1 : 0;
    const adsRate = (1 / Math.max(0.08, stats.adsTime)) * 1.7 * quickdrawMult;
    this.adsFactor =
      this.debugAdsLock !== null && this.debugFreezeSway
        ? adsTarget
        : THREE.MathUtils.damp(this.adsFactor, adsTarget, adsRate, realDt);

    const effectiveAdsZoomFov =
      typeof this.viewModel?.adsZoomFov === 'number' && Number.isFinite(this.viewModel.adsZoomFov)
        ? this.viewModel.adsZoomFov
        : stats.adsZoomFov;
    const targetFov = THREE.MathUtils.lerp(
      this.settings.fov + (this.debugFreezeSway ? 0 : isSprinting ? 5 : this.slideTimer > 0 ? 8 : 0),
      effectiveAdsZoomFov,
      this.adsFactor,
    );
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov =
        this.debugAdsLock !== null && this.debugFreezeSway
          ? targetFov
          : THREE.MathUtils.damp(this.camera.fov, targetFov, 16, realDt);
      this.camera.updateProjectionMatrix();
    }

    // Fluid Crouch / Slide / Stand eye-height damping (zero sudden pops on slide exit)
    this.crouchLerp = THREE.MathUtils.damp(this.crouchLerp, this.crouching ? 1 : 0, 12, realDt);
    const targetEyeHeight = this.slideTimer > 0 ? 0.88 : this.crouching ? 1.12 : 1.58;
    this.smoothEyeHeight = THREE.MathUtils.damp(this.smoothEyeHeight, targetEyeHeight, 11, realDt);

    // Fluid head-turn micro-smoothing (ultra-responsive 38Hz damping removes mouse/stick/frame micro-jitter without lag)
    this.smoothCamYaw = THREE.MathUtils.damp(this.smoothCamYaw, this.playerYaw, 38, realDt);
    this.smoothCamPitch = THREE.MathUtils.damp(this.smoothCamPitch, this.playerPitch, 38, realDt);

    // Continuous smooth camera impulse (replaces jittery per-frame Math.random() noise; suppressed while ADS or calibrating)
    this.shakePhase += realDt * 32;
    const motionFreezeMult = this.debugFreezeSway ? 0 : 1;
    const shakeScale = Math.max(0, Math.min(1, this.settings.screenShakeScale ?? 1)) * motionFreezeMult;
    const adsSteady = 1 - this.adsFactor * 0.8;
    const shake = this.cameraTrauma * this.cameraTrauma * 0.011 * shakeScale * adsSteady;
    const shakeX = Math.sin(this.shakePhase) * shake;
    const shakeY = Math.cos(this.shakePhase * 0.73) * shake * 0.55;

    // Gentle fluid stride & strafe horizon roll so running, turning, and sliding flow naturally
    const moveFlowRoll =
      THREE.MathUtils.clamp(-inputRight * 0.012 * (1 - this.adsFactor), -0.014, 0.014) * motionFreezeMult;
    const strideBobY =
      isMoving && this.grounded && this.slideTimer <= 0
        ? Math.sin(this.weaponBobPhase * 2) * (isSprinting ? 0.018 : 0.009) * (1 - this.adsFactor * 0.9) * shakeScale
        : 0;

    this.camera.position.set(this.playerPos.x, this.playerPos.y + this.smoothEyeHeight + strideBobY, this.playerPos.z);
    this.camera.rotation.set(
      this.smoothCamPitch + shakeX,
      this.smoothCamYaw + shakeY,
      this.leanLerp * 0.055 * motionFreezeMult + moveFlowRoll,
    );

    // Viewmodel positioning: Hip -> ADS optic center alignment + walk bob + strafe tilt + mouse sway + sprint cant + melee lunge
    this.recoilKickPos = THREE.MathUtils.damp(this.recoilKickPos, 0, 16, realDt);
    this.recoilKickPitch = THREE.MathUtils.damp(this.recoilKickPitch, 0, 14, realDt);
    this.weaponStrafeRoll = THREE.MathUtils.damp(
      this.weaponStrafeRoll,
      -inputRight * 0.055 * (1 - this.adsFactor * 0.7),
      10,
      realDt,
    );
    this.weaponSwayX = THREE.MathUtils.damp(this.weaponSwayX, 0, 11, realDt);
    this.weaponSwayY = THREE.MathUtils.damp(this.weaponSwayY, 0, 11, realDt);
    this.sprintBlend = THREE.MathUtils.damp(this.sprintBlend, isSprinting && !this.isReloading ? 1 : 0, 9, realDt);
    this.slideBlend = THREE.MathUtils.damp(this.slideBlend, this.slideTimer > 0 && !this.isReloading ? 1 : 0, 11, realDt);

    const activeOptic = attachments.optic;
    const isMagnifiedScope = activeOptic === 'acog' || activeOptic === 'sniper_8x' || activeOptic === 'thermal';
    const upgradedVisual = getUpgradedWeaponVisual(weapon.id);
    const useUpgradedAdsOverlay =
      upgradedVisual !== null &&
      !upgradedVisual.glbUrl &&
      (activeOptic === 'iron' || (upgradedVisual.hasIntegratedHoloAds && activeOptic === 'holo'));
    // Hide 3D viewmodel when looking fully through magnified scope or hyper-realistic ADS POV sight frame
    // (always keep 3D weapon visible while calibrating sight alignment)
    this.weaponHolder.visible =
      this.debugAdsLock !== null
        ? true
        : !(isMagnifiedScope && this.adsFactor > 0.72) && !(useUpgradedAdsOverlay && this.adsFactor > 0.62);

    const hipX = this.viewModel?.hipOffset?.[0] ?? 0.172;
    const hipY = this.viewModel?.hipOffset?.[1] ?? -0.162;
    const hipZ = this.viewModel?.hipOffset?.[2] ?? -0.42;
    const hipRotX = this.viewModel?.hipRotation?.[0] ?? 0.0;
    const hipRotY = this.viewModel?.hipRotation?.[1] ?? 0.0;
    const hipRotZ = this.viewModel?.hipRotation?.[2] ?? 0.0;

    const adsX = this.viewModel?.adsOffsetX ?? 0.0;
    const fallbackAdsY =
      activeOptic === 'iron'
        ? -(weapon.geometry.bodyHeight * 0.5 + 0.028)
        : -(weapon.geometry.bodyHeight * 0.5 + 0.044);
    const adsY =
      this.viewModel?.adsOffsetY !== undefined
        ? this.viewModel.adsOffsetY
        : fallbackAdsY;
    const adsZ =
      this.viewModel?.adsOffsetZ !== undefined
        ? this.viewModel.adsOffsetZ
        : activeOptic === 'iron'
        ? -0.34
        : -0.32;
    const adsRotX = this.viewModel?.adsRotation?.[0] ?? 0.0;
    const adsRotY = this.viewModel?.adsRotation?.[1] ?? 0.0;
    const adsRotZ = this.viewModel?.adsRotation?.[2] ?? 0.0;

    const bobScale =
      (1 - this.adsFactor * 0.85) * (isMoving && this.grounded && this.slideTimer <= 0 ? 1 : 0.12) * shakeScale;
    const sprintSwayX = Math.sin(this.weaponBobPhase * 0.85) * 0.022 * this.sprintBlend * shakeScale;
    const sprintSwayY = Math.abs(Math.cos(this.weaponBobPhase * 0.85)) * 0.016 * this.sprintBlend * shakeScale;
    const bobX = Math.cos(this.weaponBobPhase) * 0.01 * bobScale * (1 - this.sprintBlend * 0.6) + sprintSwayX;
    const bobY = Math.abs(Math.sin(this.weaponBobPhase)) * 0.013 * bobScale * (1 - this.sprintBlend * 0.5) + sprintSwayY;

    // Smooth tactical reload animation (cant inward, tilt barrel up, subtle mag-seat pulse)
    let reloadShiftX = 0;
    let reloadDip = 0;
    let reloadPitch = 0;
    let reloadYaw = 0;
    let reloadRoll = 0;
    if (this.isReloading && this.reloadDuration > 0) {
      const rFrac = Math.max(0, Math.min(1, 1 - this.reloadTimer / this.reloadDuration));
      const env = Math.sin(rFrac * Math.PI);
      const seatPulse = Math.exp(-Math.pow((rFrac - 0.66) / 0.08, 2)) * 0.025;
      reloadShiftX = -env * 0.045;
      reloadDip = -env * 0.13 + seatPulse;
      reloadPitch = env * 0.24 + seatPulse * 2.2;
      reloadYaw = env * 0.16;
      reloadRoll = env * 0.42;
    }

    // Quick melee slash & forward lunge animation
    let meleeX = 0;
    let meleeY = 0;
    let meleeZ = 0;
    let meleeRotX = 0;
    let meleeRotY = 0;
    let meleeRotZ = 0;
    if (this.meleeTimer > 0) {
      const mFrac = 1 - this.meleeTimer / 0.36;
      const swing = Math.sin(mFrac * Math.PI);
      meleeX = -swing * 0.18;
      meleeY = swing * 0.05;
      meleeZ = -swing * 0.24;
      meleeRotX = -swing * 0.42;
      meleeRotY = swing * 0.92;
      meleeRotZ = swing * 0.58;
    }

    // Smooth 2.4s CoD-style Interactive Weapon Inspect Animation (showcases left & right camo/attachments)
    let inspX = 0;
    let inspY = 0;
    let inspZ = 0;
    let inspRotX = 0;
    let inspRotY = 0;
    let inspRotZ = 0;
    if (this.inspectTimer > 0) {
      const p = 1 - this.inspectTimer / this.inspectDuration; // 0..1
      const env = Math.sin(Math.min(1, p / 0.16) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - p) / 0.18) * (Math.PI / 2));
      // Phase 1 (0..0.48): tilt left receiver toward viewer; Phase 2 (0.48..0.85): roll over to showcase right side
      const flip = THREE.MathUtils.smoothstep(p, 0.36, 0.64);
      inspX = env * (-0.115 + flip * 0.035);
      inspY = env * (0.048 + Math.sin(p * Math.PI * 2) * 0.012);
      inspZ = env * 0.065;
      inspRotX = env * (0.24 - flip * 0.14);
      inspRotY = env * THREE.MathUtils.lerp(0.68, -0.58, flip);
      inspRotZ = env * THREE.MathUtils.lerp(-0.52, 0.62, flip);
    }

    const slideCant = this.slideBlend * 0.34;
    const slideTuckX = -this.slideBlend * 0.038;
    const slideTuckY = -this.slideBlend * 0.045;
    const slideTuckZ = this.slideBlend * 0.028;

    const swayMult = this.debugFreezeSway ? 0 : 1;
    this.weaponHolder.position.set(
      THREE.MathUtils.lerp(hipX, adsX, this.adsFactor) + (bobX + this.weaponSwayX + reloadShiftX - this.sprintBlend * 0.058 + slideTuckX + meleeX + inspX) * swayMult,
      THREE.MathUtils.lerp(hipY, adsY, this.adsFactor) + (-bobY + reloadDip + this.weaponSwayY - this.sprintBlend * 0.048 + slideTuckY + meleeY + inspY) * swayMult,
      THREE.MathUtils.lerp(hipZ, adsZ, this.adsFactor) + (this.recoilKickPos + this.sprintBlend * 0.032 + slideTuckZ + meleeZ + inspZ) * swayMult,
    );
    const baseRotX = THREE.MathUtils.lerp(hipRotX, adsRotX, this.adsFactor);
    const baseRotY = THREE.MathUtils.lerp(hipRotY, adsRotY, this.adsFactor);
    const baseRotZ = THREE.MathUtils.lerp(hipRotZ, adsRotZ, this.adsFactor);
    this.weaponHolder.rotation.set(
      baseRotX + (this.recoilKickPitch + reloadPitch - this.sprintBlend * 0.11 - this.slideBlend * 0.07 + meleeRotX + inspRotX) * swayMult,
      baseRotY + (reloadYaw + this.sprintBlend * 0.42 + this.slideBlend * 0.16 + this.weaponSwayX * 1.4 + meleeRotY + inspRotY) * swayMult,
      baseRotZ + (this.weaponStrafeRoll + reloadRoll + this.sprintBlend * 0.24 + slideCant + meleeRotZ + inspRotZ) * swayMult,
    );

    // Muzzle flash star sprite & dynamic light fade (compact flash damped 60% in ADS, respects suppressor & flash_hider)
    const hideMuzzleFlash = stats.suppressed || attachments.muzzle === 'flash_hider';
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= realDt;
      const adsFlashMult = THREE.MathUtils.lerp(1.0, 0.40, this.adsFactor);
      if (this.viewModel) {
        this.viewModel.muzzleFlashMesh.visible = !hideMuzzleFlash && this.weaponHolder.visible;
        this.viewModel.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
        const flashScale = (0.72 + Math.random() * 0.24) * 0.68 * adsFlashMult;
        this.viewModel.muzzleFlashMesh.scale.setScalar(flashScale);
      }
      if (this.settings.dynamicLighting && !hideMuzzleFlash) {
        this.muzzleLight.visible = true;
        this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity * Math.exp(-realDt * 24) * adsFlashMult);
      } else {
        this.muzzleLight.visible = false;
        this.muzzleLight.intensity = 0;
      }
    } else {
      this.muzzleLight.intensity = 0;
      this.muzzleLight.visible = false;
      if (this.viewModel) this.viewModel.muzzleFlashMesh.visible = false;
    }
  }

  private updateBots(simDt: number, nowSec: number): void {
    const targets: CombatTarget[] = [
      {
        id: multiplayerNet.getLocalId(),
        team: this.localTeam,
        x: this.playerPos.x,
        y: this.playerPos.y,
        z: this.playerPos.z,
        alive: this.playerAlive,
      },
      ...this.bots.map((b) => ({ id: b.id, team: b.team, x: b.x, y: b.y, z: b.z, alive: b.alive })),
    ];

    // 2.5s opening grace period so player survives first moments without instant spawn damage
    const graceActive = this.matchElapsed < 2.5;

    for (const bot of this.bots) {
      const avatar = this.botAvatars.get(bot.id);

      if (!bot.alive) {
        if (this.modeId !== 'snd' && !this.campaignMission) {
          bot.respawnTimer -= simDt;
          if (bot.respawnTimer <= 0) {
            const enemyPos = targets
              .filter((t) => t.alive && (this.modeId === 'ffa' || t.team !== bot.team))
              .map((t) => ({ x: t.x, y: t.y, z: t.z }));
            const sp = selectBestSpawn(
              this.layout.spawns,
              bot.team,
              this.modeId !== 'ffa',
              enemyPos,
              false,
              this.layout.colliders,
            );
            bot.x = sp.x + (Math.random() - 0.5) * 2;
            bot.y = 0;
            bot.z = sp.z + (Math.random() - 0.5) * 2;
            bot.yaw = sp.yaw;
            bot.health = this.maxHealthSetting;
            bot.maxHealth = this.maxHealthSetting;
            bot.route=undefined;bot.targetWaypoint=null;bot.flashBlindTimer=0;bot.stunTimer=0;
            bot.alive = true;
            bot.koTimer = 0;
          }
        }
        if (avatar) {
          if (bot.koTimer > 0) {
            bot.koTimer = Math.max(0, bot.koTimer - simDt);
            const t = 1 - bot.koTimer / 0.42;
            avatar.bodyGroup.rotation.x = t * (Math.PI * 0.48);
            avatar.root.visible = true;
          } else {
            avatar.root.visible = false;
          }
        }
        continue;
      }

      const prevBotX = bot.x;
      const prevBotZ = bot.z;
      const isEnemyBot = this.modeId === 'ffa' || bot.team !== this.localTeam;
      const shot = stepBotAI(
        bot,
        simDt,
        this.layout,
        this.modeId,
        this.modeState,
        targets,
        nowSec,
        graceActive,
        this.botDifficulty,
        isEnemyBot && this.counterUavActiveTimer > 0,
        this.smokeClouds,
      );

      const { attachments: localAttachments } = this.getCurrentWeaponAndAttachments();
      const thermalActive = localAttachments.optic === 'thermal' && this.adsFactor > 0.72;

      if (avatar) {
        avatar.root.visible = true;
        avatar.bodyGroup.rotation.x = 0;
        avatar.root.position.set(bot.x, bot.y, bot.z);
        avatar.root.rotation.y = bot.yaw;
        const botSpeed = Math.hypot(bot.x - prevBotX, bot.z - prevBotZ) / Math.max(0.001, simDt);
        avatar.updateAnimation(simDt, botSpeed, this.camera.position, false);
        avatar.muzzleFlash.visible = nowSec - bot.lastFireTime < 0.06;
        avatar.setHighlightState(bot.hitFlashTimer > 0, thermalActive && isEnemyBot);
      }

      // Distance-attenuated 3D enemy/teammate footsteps (louder up close, fades silently beyond 20m)
      const botDist = Math.hypot(bot.x - this.playerPos.x, bot.z - this.playerPos.z);
      if (bot.alive && botDist < 20 && Math.hypot(bot.vx, bot.vz) > 1.2 && Math.random() < simDt * 2.2) {
        const surf: 'concrete' | 'metal' | 'dirt' =
          this.layout.preset.groundMaterial === 'metal'
            ? 'metal'
            : this.layout.preset.groundMaterial === 'sandstone'
            ? 'dirt'
            : 'concrete';
        soundEngine.playFootstep(surf, Math.hypot(bot.vx, bot.vz) > 3.5, botDist);
      }

      if (shot) {
        const distToPlayer = botDist;
        if (distToPlayer < 65) {
          soundEngine.playGunshot(shot.weapon.weaponClass, false, distToPlayer, shot.weapon.id,this.panFor(bot));
        }

        // Resolve bot bullet hitscan
        let wallDist = 90;
        for (const box of this.layout.colliders) {
          if (box.collidable === false) continue;
          const t = rayIntersectsBox(shot.origin, shot.dir, box, wallDist);
          if (t !== null && t < wallDist) wallDist = t;
        }

        // Check local player hit
        let hitSomething = false;
        if (this.playerAlive && (this.modeId === 'ffa' || bot.team !== this.localTeam)) {
          const pHit = rayHitActor(shot.origin, shot.dir, this.playerPos, wallDist, this.crouching);
          if (pHit) {
            wallDist = pHit.dist;
            hitSomething = true;
            const rawBotDmg = computeCustomShotDamage(shot.weapon, pHit.dist, pHit.headshot, 1.0, this.headshotsOnly);
            if (rawBotDmg > 0) {
              bot.shotsHit += 1;
              if (pHit.headshot) bot.headshots += 1;
              const diffProfile = getBotDifficultyProfile(this.botDifficulty);
              const dmg = Math.max(5, Math.round(rawBotDmg * 0.58 * diffProfile.damageMult));
              const wasAlive = this.playerAlive;
              this.damageLocalPlayer(
                dmg,
                bot.name,
                bot.team,
                shot.weapon.name,
                pHit.headshot,
                { x: bot.x, y: bot.y + 1.5, z: bot.z },
                { id: bot.id, health: bot.health, maxHealth: bot.maxHealth },
              );
              if (wasAlive && !this.playerAlive) {
                bot.kills += 1;
                bot.currentStreak += 1;
                bot.bestStreak = Math.max(bot.bestStreak, bot.currentStreak);
                bot.score += pHit.headshot ? 150 : 100;
              }
            }
          }
        }

        // Check bot-vs-bot hit
        if (!hitSomething) {
          for (const other of this.bots) {
            if (!other.alive || other.id === bot.id) continue;
            if (this.modeId !== 'ffa' && other.team === bot.team) continue;
            const bHit = rayHitActor(shot.origin, shot.dir, { x: other.x, y: other.y, z: other.z }, wallDist, false);
            if (bHit) {
              wallDist = bHit.dist;
              const rawDmg = computeCustomShotDamage(shot.weapon, bHit.dist, bHit.headshot, 1.0, this.headshotsOnly);
              if (rawDmg > 0) {
                bot.shotsHit += 1;
                if (bHit.headshot) bot.headshots += 1;
                const dmg = Math.round(rawDmg * 0.72);
                const killed = this.damageBot(other, dmg, bot.name, bot.team, shot.weapon.name, bHit.headshot, false);
                if (killed) {
                  bot.kills += 1;
                  bot.currentStreak += 1;
                  bot.bestStreak = Math.max(bot.bestStreak, bot.currentStreak);
                  bot.score += bHit.headshot ? 150 : 100;
                }
              }
              break;
            }
          }
        }

        if (distToPlayer < 45) {
          this.spawnTracer(
            shot.origin,
            {
              x: shot.origin.x + shot.dir.x * wallDist,
              y: shot.origin.y + shot.dir.y * wallDist,
              z: shot.origin.z + shot.dir.z * wallDist,
            },
            bot.team === 'alpha' ? 0x7dd3fc : 0xfdba74,
            false,
          );
        }
      }
    }
  }

  private updateRemotePeers(dt: number): void {
    const { attachments: localAttachments } = this.getCurrentWeaponAndAttachments();
    const thermalActive = localAttachments.optic === 'thermal' && this.adsFactor > 0.72;
    this.remotePeers.forEach((peer) => {
      const prevX = peer.currentPos.x;
      const prevZ = peer.currentPos.z;
      peer.currentPos.lerp(peer.targetPos, Math.min(1, dt * 14));
      let diff = ((peer.targetYaw - peer.currentYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      peer.currentYaw += diff * Math.min(1, dt * 14);

      peer.avatar.root.visible = peer.alive;
      peer.avatar.root.position.copy(peer.currentPos);
      peer.avatar.root.rotation.y = peer.currentYaw;
      const peerSpeed = Math.hypot(peer.currentPos.x - prevX, peer.currentPos.z - prevZ) / Math.max(0.001, dt);
      peer.avatar.updateAnimation(dt, peerSpeed, this.camera.position, peer.crouching);
      const isEnemyPeer = this.modeId === 'ffa' || peer.team !== this.localTeam;
      peer.avatar.setHighlightState(false, thermalActive && isEnemyPeer);
      if (peer.firingTimer > 0) {
        peer.firingTimer -= dt;
        peer.avatar.muzzleFlash.visible = true;
      } else {
        peer.avatar.muzzleFlash.visible = false;
      }
    });
  }

  private updateEffects(simDt: number): void {
    // Sparks pool
    let sparksDirty = false;
    for (let i = 0; i < this.sparkPool.length; i++) {
      const p = this.sparkPool[i];
      if (!p.active) continue;
      sparksDirty = true;
      p.life -= simDt;
      if (p.life <= 0) {
        p.active = false;
        this.dummyPos.set(0, -100, 0);
        this.dummyScale.setScalar(0.001);
      } else {
        p.vy -= 14 * simDt;
        p.x += p.vx * simDt;
        p.y = Math.max(0.04, p.y + p.vy * simDt);
        p.z += p.vz * simDt;
        this.dummyPos.set(p.x, p.y, p.z);
        this.dummyScale.setScalar(p.scale * (p.life / p.maxLife));
      }
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.sparkInstanced.setMatrixAt(i, this.dummyMatrix);
    }
    if (sparksDirty) this.sparkInstanced.instanceMatrix.needsUpdate = true;

    // Spinning brass shells pool
    let shellsDirty = false;
    for (let i = 0; i < this.shellPool.length; i++) {
      const sh = this.shellPool[i];
      if (!sh.active) continue;
      shellsDirty = true;
      sh.life -= simDt;
      if (sh.life <= 0) {
        sh.active = false;
        this.dummyPos.set(0, -100, 0);
        this.dummyScale.setScalar(0.001);
        this.dummyQuat.identity();
      } else {
        sh.vy -= 12.5 * simDt;
        sh.x += sh.vx * simDt;
        sh.y += sh.vy * simDt;
        sh.z += sh.vz * simDt;
        if (sh.y <= 0.015) {
          sh.y = 0.015;
          if (sh.bounces < 2 && Math.abs(sh.vy) > 0.6) {
            sh.vy = Math.abs(sh.vy) * 0.36;
            sh.vx *= 0.55;
            sh.vz *= 0.55;
            sh.vrx *= 0.6;
            sh.vry *= 0.6;
            sh.vrz *= 0.6;
            sh.bounces += 1;
            const groundSurf =
              this.layout.preset.groundMaterial === 'metal'
                ? 'metal'
                : this.layout.preset.groundMaterial === 'sandstone'
                ? 'dirt'
                : 'concrete';
            const distSh = Math.hypot(sh.x - this.playerPos.x, sh.z - this.playerPos.z);
            if (distSh < 8) {
              soundEngine.playShellBounce(groundSurf, distSh);
            }
          } else {
            sh.vy = 0;
            sh.vx *= 0.85;
            sh.vz *= 0.85;
            sh.vrx *= 0.7;
            sh.vry *= 0.7;
            sh.vrz *= 0.7;
          }
        }
        sh.rx += sh.vrx * simDt;
        sh.ry += sh.vry * simDt;
        sh.rz += sh.vrz * simDt;
        this.dummyPos.set(sh.x, sh.y, sh.z);
        this.dummyEuler.set(sh.rx, sh.ry, sh.rz);
        this.dummyQuat.setFromEuler(this.dummyEuler);
        const fadeScale = sh.life < 0.25 ? sh.life / 0.25 : 1;
        this.dummyScale.setScalar(Math.max(0.001, fadeScale));
      }
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.shellInstanced.setMatrixAt(i, this.dummyMatrix);
    }
    if (shellsDirty) this.shellInstanced.instanceMatrix.needsUpdate = true;

    // Floating muzzle smoke & wall impact dust puffs
    for (let i = 0; i < this.puffPool.length; i++) {
      const puff = this.puffPool[i];
      if (!puff.active) continue;
      puff.life -= simDt;
      if (puff.life <= 0) {
        puff.active = false;
        puff.sprite.visible = false;
      } else {
        const t = 1 - puff.life / puff.maxLife;
        puff.sprite.position.x += puff.vx * simDt;
        puff.sprite.position.y += puff.vy * simDt;
        puff.sprite.position.z += puff.vz * simDt;
        puff.vx *= 0.94;
        puff.vz *= 0.94;
        const sc = THREE.MathUtils.lerp(puff.startScale, puff.endScale, t);
        puff.sprite.scale.setScalar(sc);
        const mat = puff.sprite.material as THREE.SpriteMaterial;
        mat.opacity = puff.baseOpacity * (1 - t) * (1 - t);
      }
    }

    // Tapered glowing tracers fade
    for (let i = this.tracerLines.length - 1; i >= 0; i--) {
      const t = this.tracerLines[i];
      t.life -= simDt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.tracerLines.splice(i, 1);
      } else {
        const mat = t.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.88 * (t.life / Math.max(0.01, t.maxLife));
      }
    }

    // Pending 7-Kill Precision Airstrike 3-ordnance barrage
    for (let i = this.pendingAirstrikes.length - 1; i >= 0; i--) {
      const strike = this.pendingAirstrikes[i];
      strike.timer -= simDt;
      const pulse = 1 + Math.sin(performance.now() * 0.018) * 0.16;
      strike.flareMesh.scale.setScalar(pulse);
      if (strike.timer <= 0) {
        this.scene.remove(strike.flareMesh);
        strike.flareMesh.geometry.dispose();
        (strike.flareMesh.material as THREE.Material).dispose();
        this.pendingAirstrikes.splice(i, 1);

        // Detonate high-yield airstrike ordnance
        const dummyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
        this.detonateProjectile({
          mesh: dummyMesh,
          x: strike.x,
          y: 0.4,
          z: strike.z,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 0,
          kind: 'rocket',
          ownerId: multiplayerNet.getLocalId(),
          ownerTeam: this.localTeam,
          ownerName: this.localName,
          damage: 175,
          blastRadius: 8.8,
          weaponName: 'Precision Airstrike',
          weaponId: 'airstrike',
        });
        dummyMesh.geometry.dispose();
        (dummyMesh.material as THREE.Material).dispose();
        for (let k = 0; k < 5; k++) {
          this.spawnSmokePuff(
            strike.x + (Math.random() - 0.5) * 3.2,
            0.8 + Math.random() * 1.6,
            strike.z + (Math.random() - 0.5) * 3.2,
            (Math.random() - 0.5) * 2.2,
            1.6 + Math.random() * 1.4,
            (Math.random() - 0.5) * 2.2,
            1.4,
            1.2,
            3.8,
            0.62,
            k % 2 === 0 ? 0x475569 : 0xf97316,
          );
        }
      }
    }

    // Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= simDt;
      let impacted=false;
      if(!pr.stuck&&pr.life>0){
        if(pr.kind!=='rocket')pr.vy-=16*simDt;
        const velocity={x:pr.vx,y:pr.vy,z:pr.vz};
        const targets:Vec3[]=[];
        if (pr.kind==='rocket') {
          for (const b of this.bots) {
            if (b.alive && (this.modeId==='ffa'||b.team!==pr.ownerTeam)) targets.push(b);
          }
          for (const peer of this.remotePeers.values()) {
            if (peer.alive && (this.modeId==='ffa'||peer.team!==pr.ownerTeam)) targets.push(peer.currentPos);
          }
        }
        const hit=projectileImpact(pr,velocity,simDt,this.layout.colliders,targets);
        if(hit){
          pr.x=hit.x;pr.y=hit.y;pr.z=hit.z;
          if(pr.kind==='rocket'||pr.kind==='thermite') impacted=true;
          else if(pr.kind==='c4'||pr.kind==='semtex'){
            pr.stuck=true;
            soundEngine.playShellBounce('metal',2);
          }else{
            const n=hit.normal;
            const v=pr.vx*n.x+pr.vy*n.y+pr.vz*n.z;
            pr.vx=pr.vx*.68-v*n.x;pr.vy=pr.vy*.68-v*n.y;pr.vz=pr.vz*.68-v*n.z;
            if(n.y>0&&Math.abs(v)<1)pr.stuck=true;
            if(Math.abs(v)>2)soundEngine.playShellBounce('metal',3);
          }
        }else{
          pr.x+=pr.vx*simDt;pr.y+=pr.vy*simDt;pr.z+=pr.vz*simDt;
        }
        if(pr.kind==='rocket'){
          pr.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(pr.vx,pr.vy,pr.vz).normalize());
          this.spawnSmokePuff(pr.x,pr.y,pr.z,0,.38,0,.48,.16,.88,.51,0xc0b69f);
        }else if(!pr.stuck)pr.mesh.rotation.x+=simDt*9;
      }
      if(pr.kind==='c4'||pr.kind==='semtex'){
        (pr.mesh.material as THREE.MeshStandardMaterial).emissive.setHex(pr.life%0.5<.14?0xff2300:0x420a00);
      }
      pr.mesh.position.set(pr.x, pr.y, pr.z);

      if (impacted || pr.life <= 0) {
        this.detonateProjectile(pr);
        this.scene.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    for(let i=this.smokeClouds.length-1;i>=0;i--){
      const s=this.smokeClouds[i],prev=s.life;
      s.life-=simDt;
      if(s.life<=0){this.smokeClouds.splice(i,1);continue}
      if(Math.floor(s.life*5)!==Math.floor(prev*5)){
        for(let k=0;k<6;k++){
          const a=k*Math.PI/3+s.life;
          this.spawnSmokePuff(s.x+Math.cos(a)*1.6,s.y-.7+Math.random(),s.z+Math.sin(a)*1.6,0,.48,0,1.6,4.1,7.8,Math.min(.94,s.life),0xa8b2b3);
        }
      }
    }
    for(let i=this.fires.length-1;i>=0;i--){
      const fire=this.fires[i],p=fire.source;
      fire.life-=simDt;fire.tick-=simDt;
      if(fire.life<=0){this.fires.splice(i,1);continue}
      if(fire.tick<=0){fire.tick+=.35;this.splash(p)}
      const a=fire.life*32,r=Math.random()*2.6,x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r;
      this.spawnSpark(x,p.y,z,Math.sin(a),2+Math.random()*5,Math.cos(a),.6,1.25,0xff6317);
      this.spawnSmokePuff(x,p.y+.12,z,0,2.2,0,.42,.7,1.4,.82,0xff9518);
    }
    // Pooled explosion flash PointLight smooth decay
    if (this.explosionLightIntensity > 0) {
      this.explosionLightIntensity *= Math.exp(-simDt * 9.5);
      if (!this.settings.dynamicLighting || this.explosionLightIntensity < 0.18) {
        this.explosionLightIntensity = 0;
        this.explosionLight.intensity = 0;
        this.explosionLight.visible = false;
      } else {
        this.explosionLight.visible = true;
        this.explosionLight.intensity = this.explosionLightIntensity;
      }
    } else if (this.explosionLight.visible) {
      this.explosionLight.intensity = 0;
      this.explosionLight.visible = false;
    }
  }

  private beginSndIntermission(banner: string): void {
    if (this.modeState.matchOver) return;
    this.sndIntermissionTimer = 4.0;
    this.sndIntermissionBanner = banner;
    this.showAnnouncement(`${banner} · NEXT ROUND IN 4s`);
  }

  private updateCampaignRules(simDt: number): void {
    const mission = this.campaignMission;
    const rt = this.campaignRuntime;
    if (!mission || !rt || rt.status !== 'active') return;

    if (rt.radioBannerTimer > 0) {
      rt.radioBannerTimer = Math.max(0, rt.radioBannerTimer - simDt);
      if (rt.radioBannerTimer <= 0) rt.radioBannerText = null;
    }

    // Countdown timer
    rt.timerSec = Math.max(0, rt.timerSec - simDt);
    this.modeState.timeRemainingSec = rt.timerSec;
    if (rt.timerSec <= 0) {
      if (mission.objectiveType === 'defuse' || (mission.objectiveType === 'finale' && rt.stage === 2)) {
        soundEngine.playExplosion(0);
        this.failCampaignMission('Warhead detonated before defusal.');
      } else {
        this.failCampaignMission('Mission clock expired before objective completion.');
      }
      return;
    }

    const aliveEnemies = this.bots.filter((b) => b.alive).length;

    // Reinforcement spawning (maintain 4 active enemies on field while pendingSpawns > 0)
    const maxConcurrent = mission.objectiveType === 'waves' ? 5 : 4;
    if (rt.pendingSpawns > 0 && aliveEnemies < maxConcurrent) {
      this.spawnCampaignEnemy(mission);
      rt.pendingSpawns = Math.max(0, rt.pendingSpawns - 1);
    }

    // Objective-specific progression
    if (mission.objectiveType === 'eliminate' || mission.objectiveType === 'sniper') {
      if (rt.kills >= mission.targetKills) {
        this.completeCampaignMission();
        return;
      }
    } else if (mission.objectiveType === 'waves') {
      const waves = mission.waveCounts ?? [5, 5];
      if (rt.pendingSpawns <= 0 && aliveEnemies === 0) {
        if (rt.waveIndex + 1 < waves.length) {
          rt.waveIndex += 1;
          const nextCount = waves[rt.waveIndex];
          rt.pendingSpawns = nextCount;
          rt.radioBannerText = `OVERLORD // WAVE ${rt.waveIndex + 1} BREACHING — ${nextCount} HOSTILES INBOUND!`;
          rt.radioBannerTimer = 3.2;
          this.showAnnouncement(`WAVE ${rt.waveIndex + 1} INBOUND`);
          soundEngine.playAnnouncerStinger('capture');
          const batch = Math.min(5, rt.pendingSpawns);
          for (let i = 0; i < batch; i++) {
            this.spawnCampaignEnemy(mission);
            rt.pendingSpawns = Math.max(0, rt.pendingSpawns - 1);
          }
        } else {
          this.completeCampaignMission();
          return;
        }
      }
    } else if (mission.objectiveType === 'hvt') {
      if (rt.bossEliminated && rt.pendingSpawns <= 0 && aliveEnemies === 0) {
        this.completeCampaignMission();
        return;
      }
    } else if (mission.objectiveType === 'hardpoint') {
      const zone = this.modeState.zones.find((z) => z.active);
      if (zone && this.playerAlive) {
        const zoneDef = this.layout.zones.find((zd) => zd.id === zone.id);
        const zoneRadius = zoneDef?.radius ?? 5.5;
        const dist = Math.hypot(this.playerPos.x - zone.x, this.playerPos.z - zone.z);
        const goal = mission.hardpointGoalSec ?? 60;
        if (dist <= zoneRadius + 1.2) {
          rt.hardpointSec = Math.min(goal, rt.hardpointSec + simDt);
          zone.owner = 'alpha';
          zone.progress = rt.hardpointSec / goal;
        } else {
          zone.owner = 'neutral';
        }
        if (rt.hardpointSec >= goal) {
          this.completeCampaignMission();
          return;
        }
      }
      // Keep steady enemy pressure in Hardpoint
      if (rt.pendingSpawns < 4) rt.pendingSpawns = 8;
    } else if (mission.objectiveType === 'defuse') {
      this.stepCampaignWarheadDefuse(simDt, () => {
        this.completeCampaignMission();
      });
    } else if (mission.objectiveType === 'finale') {
      if (rt.stage === 1) {
        if (rt.kills >= mission.targetKills) {
          rt.stage = 2;
          rt.timerSec = 60;
          rt.pendingSpawns = 3;
          this.armCampaignWarhead(60);
          rt.radioBannerText = 'OVERLORD // STAGE 2: REACH SITE A AND DEFUSE THE FINAL WARHEAD — 60 SECONDS!';
          rt.radioBannerTimer = 3.6;
          this.showAnnouncement('STAGE 2 · DEFUSE WARHEAD AT SITE A');
          soundEngine.playAnnouncerCallout('bomb_planted');
        }
      } else if (rt.stage === 2) {
        this.stepCampaignWarheadDefuse(simDt, () => {
          rt.stage = 3;
          rt.timerSec = 150;
          this.modeState.bomb.status = 'defused';
          this.bombMesh.visible = false;
          this.bombLight.visible = false;
          this.bombLight.intensity = 0;
          if (mission.boss) {
            this.spawnCampaignBoss(mission.boss);
          }
          rt.radioBannerText = 'OVERLORD // WARHEAD DISARMED! STAGE 3: HEAVY JUGGERNAUT (450 HP) DEPLOYED — FINISH HIM!';
          rt.radioBannerTimer = 3.8;
          this.showAnnouncement('STAGE 3 · ELIMINATE HEAVY JUGGERNAUT');
          soundEngine.playAnnouncerCallout('bomb_defused');
        });
      } else if (rt.stage === 3) {
        if (rt.bossEliminated) {
          this.completeCampaignMission();
          return;
        }
      }
    }

    this.updateZoneVisuals();
  }

  private stepCampaignWarheadDefuse(simDt: number, onDefused: () => void): void {
    const rt = this.campaignRuntime;
    if (!rt) return;

    // Blinking bomb visual & beep
    const bx = this.modeState.bomb.plantPos?.x ?? 0;
    const bz = this.modeState.bomb.plantPos?.z ?? 0;
    this.modeState.bomb.timer = rt.timerSec;
    this.bombMesh.visible = true;
    this.bombMesh.position.set(bx, 0.14, bz);
    this.bombBlinkPulse = Math.max(0, this.bombBlinkPulse - simDt * 5.0);
    this.bombLedMat.emissiveIntensity = 0.55 + this.bombBlinkPulse * 4.0;
    if (this.settings.dynamicLighting) {
      this.bombLight.visible = true;
      this.bombLight.position.set(bx, 0.52, bz);
      this.bombLight.intensity = 2.5 + this.bombBlinkPulse * 24;
    }

    const interval = rt.timerSec < 12 ? 0.38 : 0.95;
    this.bombBeepAccum += simDt;
    if (this.bombBeepAccum >= interval) {
      this.bombBeepAccum = 0;
      this.bombBlinkPulse = 1.0;
      soundEngine.playBombBeep(rt.timerSec < 12);
    }

    // Check interact hold (bound interact key or Gamepad Reload/Interact) within 4.4m of Site A
    const dist = Math.hypot(this.playerPos.x - bx, this.playerPos.z - bz);
    const interactKey = this.getKeybinds().interact;
    const holdingDefuse = this.keys.has(interactKey) || this.gamepadInteractHeld || this.touchInput.interact;
    if (this.playerAlive && dist <= 4.4 && holdingDefuse) {
      rt.defuseHoldProgress = Math.min(1, rt.defuseHoldProgress + simDt * 0.36);
      this.modeState.bomb.actionProgress = rt.defuseHoldProgress;
      if (rt.defuseHoldProgress >= 1) {
        rt.defuseHoldProgress = 0;
        this.modeState.bomb.actionProgress = 0;
        this.localDefuses += 1;
        soundEngine.playAnnouncerCallout('bomb_defused');
        onDefused();
      }
    } else {
      rt.defuseHoldProgress = Math.max(0, rt.defuseHoldProgress - simDt * 0.9);
      this.modeState.bomb.actionProgress = rt.defuseHoldProgress;
    }
  }

  private updateModeRules(simDt: number): void {
    if (this.campaignMission && this.campaignRuntime) {
      this.updateCampaignRules(simDt);
      return;
    }
    // Search & Destroy 4-second mid-round intermission countdown (prevents instant jarring reset)
    if (this.modeId === 'snd' && this.sndIntermissionTimer > 0) {
      this.sndIntermissionTimer = Math.max(0, this.sndIntermissionTimer - simDt);
      const secLeft = Math.max(1, Math.ceil(this.sndIntermissionTimer));
      this.announcement = `${this.sndIntermissionBanner} · NEXT ROUND IN ${secLeft}s`;
      this.announcementTimer = 0.5;
      this.updateZoneVisuals();
      if (this.sndIntermissionTimer <= 0) {
        this.advanceSndRoundOrFinish();
      }
      return;
    }

    // Handle Search & Destroy interactive bomb plant/defuse (Hold interact key or Gamepad X/Square)
    if (this.modeId === 'snd' && this.playerAlive) {
      const nearSite = this.modeState.zones.find(
        (z) => Math.hypot(this.playerPos.x - z.x, this.playerPos.z - z.z) <= 3.8,
      );
      const holdingInteract = this.keys.has(this.getKeybinds().interact) || this.gamepadInteractHeld || this.touchInput.interact;
      const speedMult = this.localLoadout.perk2 === 'hardline' ? 1.25 : 1.0;

      if (
        this.localTeam === 'alpha' &&
        this.modeState.bomb.status === 'unplanted' &&
        nearSite &&
        holdingInteract
      ) {
        this.bombHoldProgress += simDt * 0.35 * speedMult;
        this.modeState.bomb.actionProgress = Math.min(1, this.bombHoldProgress);
        if (this.bombHoldProgress >= 1) {
          this.modeState.bomb.status = 'planted';
          this.modeState.bomb.site = nearSite.id as 'A' | 'B';
          this.modeState.bomb.timer = 40;
          this.modeState.bomb.actionProgress = 0;
          this.modeState.bomb.plantPos = { x: nearSite.x, y: 0, z: nearSite.z };
          this.bombHoldProgress = 0;
          this.bombBlinkPulse = 1.0;
          this.localPlants += 1;
          this.localScore += 250;
          this.showAnnouncement(`BOMB PLANTED AT SITE ${nearSite.id}`);
          soundEngine.playBombBeep(true);
          soundEngine.playAnnouncerCallout('bomb_planted');
          this.awardCareerEvent('bomb_plant', XP_REWARDS.bombPlant, 'BOMB PLANTED', 'emerald');
        }
      } else if (
        this.localTeam === 'bravo' &&
        this.modeState.bomb.status === 'planted' &&
        nearSite &&
        nearSite.id === this.modeState.bomb.site &&
        holdingInteract
      ) {
        this.bombHoldProgress += simDt * 0.32 * speedMult;
        this.modeState.bomb.actionProgress = Math.min(1, this.bombHoldProgress);
        if (this.bombHoldProgress >= 1) {
          this.modeState.bomb.status = 'defused';
          this.modeState.bomb.actionProgress = 0;
          this.bombHoldProgress = 0;
          this.localDefuses += 1;
          this.localScore += 250;
          this.modeState.bravoRounds += 1;
          this.modeState.bravoScore = this.modeState.bravoRounds;
          soundEngine.playAnnouncerCallout('bomb_defused');
          this.awardCareerEvent('bomb_defuse', XP_REWARDS.bombDefuse, 'BOMB DEFUSED', 'emerald');
          if (this.modeState.bravoRounds >= 6) {
            this.modeState.matchOver = true;
            this.modeState.winner = 'bravo';
          } else {
            this.beginSndIntermission('BOMB DEFUSED · BRAVO WINS ROUND');
          }
        }
      } else {
        this.bombHoldProgress = Math.max(0, this.bombHoldProgress - simDt * 0.8);
        this.modeState.bomb.actionProgress = this.bombHoldProgress;
      }

      if (this.modeState.bomb.status === 'planted') {
        const interval = this.modeState.bomb.timer < 10 ? 0.35 : 0.95;
        this.bombBeepAccum += simDt;
        if (this.bombBeepAccum >= interval) {
          this.bombBeepAccum = 0;
          this.bombBlinkPulse = 1.0;
          soundEngine.playBombBeep(this.modeState.bomb.timer < 10);
        }
      }
    }

    // Update planted S&D bomb visual & blinking red dynamic PointLight
    const bombActive =
      this.modeId === 'snd' &&
      (this.modeState.bomb.status === 'planted' || this.modeState.bomb.status === 'defusing');
    if (bombActive) {
      const siteZone = this.modeState.zones.find((z) => z.id === this.modeState.bomb.site);
      const bx = this.modeState.bomb.plantPos?.x ?? siteZone?.x ?? 0;
      const bz = this.modeState.bomb.plantPos?.z ?? siteZone?.z ?? 0;
      this.bombMesh.visible = true;
      this.bombMesh.position.set(bx, 0.14, bz);
      this.bombBlinkPulse = Math.max(0, this.bombBlinkPulse - simDt * 5.0);
      this.bombLedMat.emissiveIntensity = 0.45 + this.bombBlinkPulse * 3.8;
      if (this.settings.dynamicLighting) {
        this.bombLight.visible = true;
        this.bombLight.position.set(bx, 0.52, bz);
        this.bombLight.intensity = 2.5 + this.bombBlinkPulse * 24;
      } else {
        this.bombLight.visible = false;
        this.bombLight.intensity = 0;
      }
    } else {
      if (this.bombMesh.visible) this.bombMesh.visible = false;
      if (this.bombLight.visible) {
        this.bombLight.visible = false;
        this.bombLight.intensity = 0;
      }
    }

    const actors: ActorOccupancy[] = [
      {
        id: multiplayerNet.getLocalId(),
        team: this.localTeam,
        x: this.playerPos.x,
        z: this.playerPos.z,
        alive: this.playerAlive,
        score: this.localKills,
        name: this.localName,
        captureSpeedMult: this.localLoadout.perk2 === 'hardline' ? 1.25 : 1.0,
      },
      ...this.bots.map((b) => ({
        id: b.id,
        team: b.team,
        x: b.x,
        z: b.z,
        alive: b.alive,
        score: b.kills,
        name: b.name,
      })),
    ];

    const res = stepMatchModeState(this.modeState, simDt, actors, this.layout.zones);

    if (res.zoneCaptured && res.zoneCaptured.team === this.localTeam && this.playerAlive) {
      const capZone = this.layout.zones.find((z) => z.id === res.zoneCaptured!.zoneId);
      if (capZone && Math.hypot(this.playerPos.x - capZone.x, this.playerPos.z - capZone.z) <= capZone.radius + 1.5) {
        this.localCaptures += 1;
        this.localScore += 150;
        this.awardCareerEvent(
          'zone_capture',
          XP_REWARDS.zoneCapture,
          `CAPTURED ${res.zoneCaptured.zoneId}`,
          'emerald',
        );
      }
    }

    if (res.announcement) {
      this.showAnnouncement(res.announcement);
      soundEngine.playAnnouncerStinger('capture');
    }

    if (res.bombEvent === 'exploded') {
      soundEngine.playExplosion(0);
      const siteZone = this.modeState.zones.find((z) => z.id === this.modeState.bomb.site);
      const ex = this.modeState.bomb.plantPos?.x ?? siteZone?.x ?? 0;
      const ez = this.modeState.bomb.plantPos?.z ?? siteZone?.z ?? 0;
      if (this.settings.dynamicLighting) {
        this.explosionLight.position.set(ex, 1.8, ez);
        this.explosionLightIntensity = 95;
        this.explosionLight.intensity = 95;
        this.explosionLight.visible = true;
      }
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.75);
      gamepadManager.rumble(this.settings.controllerVibration, 0.9, 0.6, 320);
    }

    if (res.roundEnded && !this.modeState.matchOver) {
      this.beginSndIntermission(`${res.roundEnded.winner.toUpperCase()} ROUND WIN · ${res.roundEnded.reason}`);
    }

    this.updateZoneVisuals();

    if (this.modeState.matchOver && this.enginePhase === 'playing') {
      this.enginePhase = 'gameover';
      this.exitPointerLock();
      const won =
        this.modeState.winner === this.localTeam || this.modeState.winner === this.localName;
      const draw = this.modeState.winner === 'draw';
      soundEngine.playAnnouncerCallout(won ? 'match_won' : 'match_lost');

      const matchBonusXp = XP_REWARDS.matchComplete + (won ? XP_REWARDS.matchWin : 0);
      const xpItems = Array.from(this.xpItemAgg.values()).map((it) => ({ ...it }));
      xpItems.push({ label: 'Match Complete', count: 1, xp: XP_REWARDS.matchComplete });
      if (won) {
        xpItems.push({ label: 'Match Victory', count: 1, xp: XP_REWARDS.matchWin });
      }

      const summary: MatchCareerDelta = {
        won,
        draw,
        kills: this.localKills,
        deaths: this.localDeaths,
        assists: this.localAssists,
        headshots: this.localHeadshots,
        shotsFired: this.shotsFired,
        shotsHit: this.shotsHit,
        plants: this.localPlants,
        defuses: this.localDefuses,
        captures: this.localCaptures,
        doubleKills: this.localDoubleKills,
        multiKills: this.localMultiKills,
        timePlayedSec: Math.max(1, Math.round(this.matchElapsed)),
        weaponKills: { ...this.weaponKills },
        matchBonusXp,
        totalXpEarnedInMatch: this.matchLiveXpEarned + matchBonusXp,
        xpItems,
      };
      this.onMatchSummary?.(summary);

      const finalSnap = this.buildHudSnapshot();
      this.onHudUpdate(finalSnap);
      this.onMatchOver(finalSnap);
    }
  }

  private advanceSndRoundOrFinish(): void {
    if (this.modeState.matchOver) return;
    resetSndRound(this.modeState);
    this.bombMesh.visible = false;
    this.bombLight.visible = false;
    this.bombLight.intensity = 0;
    this.respawnLocalPlayer(true);
    this.bots.forEach((b) => {
      const sp = selectBestSpawn(this.layout.spawns, b.team, true, [], true);
      b.x = sp.x + (Math.random() - 0.5) * 2.5;
      b.z = sp.z + (Math.random() - 0.5) * 2.5;
      b.yaw = sp.yaw;
      b.health = this.maxHealthSetting;
      b.maxHealth = this.maxHealthSetting;
      b.alive = true;
      b.koTimer = 0;
    });
    this.showAnnouncement(`ROUND ${this.modeState.roundNumber} · LIVE`);
  }

  private buildHudSnapshot(): HudSnapshot {
    const { weapon, attachments, stats } = this.getCurrentWeaponAndAttachments();
    const lethalDef = LETHAL_OPTIONS.find((l) => l.id === this.localLoadout.lethal);
    const tacDef = TACTICAL_OPTIONS.find((t) => t.id === this.localLoadout.tactical);
    const nowMs = performance.now();

    const scoreboard: LobbyPlayer[] = [
      {
        id: multiplayerNet.getLocalId(),
        name: this.localName,
        team: this.localTeam,
        isHost: multiplayerNet.getIsHost(),
        isBot: false,
        ping: multiplayerNet.getPing(),
        ready: true,
        weaponId: weapon.id,
        kills: this.localKills,
        deaths: this.localDeaths,
        assists: this.localAssists,
        score: this.localScore,
        alive: this.playerAlive,
        prestige: this.localPrestige,
        level: this.localLevel,
        headshots: this.localHeadshots,
        bestStreak: this.localBestStreak,
        shotsFired: this.shotsFired,
        shotsHit: this.shotsHit,
      },
      ...this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        team: b.team,
        isHost: false,
        isBot: true,
        ping: 0,
        ready: true,
        weaponId: b.weaponId,
        kills: b.kills,
        deaths: b.deaths,
        assists: b.assists,
        score: b.score,
        alive: b.alive,
        headshots: b.headshots,
        bestStreak: b.bestStreak,
        shotsFired: b.shotsFired,
        shotsHit: b.shotsHit,
      })),
    ];

    this.remotePeers.forEach((p) => {
      scoreboard.push({
        id: p.id,
        name: p.name,
        team: p.team,
        isHost: false,
        isBot: false,
        ping: multiplayerNet.getPing(),
        ready: true,
        weaponId: p.weaponId,
        kills: p.kills,
        deaths: p.deaths,
        assists: 0,
        score: p.score,
        alive: p.alive,
      });
    });

    const nowSec = nowMs / 1000;
    const uavActive = this.uavActiveTimer > 0;
    const minimapBlips: MinimapBlip[] = [
      {
        id: multiplayerNet.getLocalId(),
        x: this.playerPos.x,
        z: this.playerPos.z,
        yaw: this.playerYaw,
        team: this.localTeam,
        isLocal: true,
        isFiring: this.muzzleFlashTimer > 0 && !stats.suppressed,
        alive: this.playerAlive,
      },
      ...this.bots.map((b) => ({
        id: b.id,
        x: b.x,
        z: b.z,
        yaw: b.yaw,
        team: b.team,
        isLocal: false,
        isFiring: nowSec - b.lastFireTime < 1.35 || uavActive || Boolean(b.isBoss),
        alive: b.alive,
        isBoss: b.isBoss,
      })),
    ];

    let interactPrompt: string | null = this.cachePrompt;
    if (
      this.campaignMission &&
      this.campaignRuntime &&
      this.playerAlive &&
      (this.campaignMission.objectiveType === 'defuse' ||
        (this.campaignMission.objectiveType === 'finale' && this.campaignRuntime.stage === 2))
    ) {
      const bx = this.modeState.bomb.plantPos?.x ?? 0;
      const bz = this.modeState.bomb.plantPos?.z ?? 0;
      if (Math.hypot(this.playerPos.x - bx, this.playerPos.z - bz) <= 4.4) {
        const interactKey =
          this.activeInputDevice === 'kbm'
            ? 'F'
            : gamepadManager.getActionGlyph('reload', this.activeInputDevice, this.settings.controllerLayout);
        interactPrompt = `Hold [${interactKey}] to Defuse Warhead at Site A`;
      }
    } else if (this.modeId === 'snd' && this.playerAlive) {
      const nearSite = this.modeState.zones.find(
        (z) => Math.hypot(this.playerPos.x - z.x, this.playerPos.z - z.z) <= 3.8,
      );
      const interactKey =
        this.activeInputDevice === 'kbm'
          ? 'F'
          : gamepadManager.getActionGlyph('reload', this.activeInputDevice, this.settings.controllerLayout);
      if (nearSite && this.localTeam === 'alpha' && this.modeState.bomb.status === 'unplanted') {
        interactPrompt = `Hold [${interactKey}] to Plant Bomb at Site ${nearSite.id}`;
      } else if (
        nearSite &&
        this.localTeam === 'bravo' &&
        this.modeState.bomb.status === 'planted' &&
        this.modeState.bomb.site === nearSite.id
      ) {
        interactPrompt = `Hold [${interactKey}] to Defuse Bomb at Site ${nearSite.id}`;
      }
    }

    const hitAge = nowMs - this.hitMarkerTime;
    const activeHitMarker = hitAge < 190 ? this.hitMarker : 'none';
    const spreadPx = Math.round(
      THREE.MathUtils.lerp(stats.hipSpread * 9 + this.recoilKickPos * 120, 4, this.adsFactor),
    );

    // Prune expired XP feed items, medals, floating damage, and level-up toast
    this.xpFeed = this.xpFeed.filter((item) => nowMs - item.timestamp <= 4200);
    this.medals = this.medals.filter((m) => nowMs - m.timestamp <= 2700);
    this.floatingDamage = this.floatingDamage.filter((d) => nowMs - d.timestamp <= 680);
    if (this.levelUpToast && nowMs - this.levelUpToast.timestamp > 4000) {
      this.levelUpToast = null;
    }

    const nextReadyId: KillstreakId | null = this.airstrikeReady
      ? 'airstrike'
      : this.counterUavReady
      ? 'counter_uav'
      : this.uavReady
      ? 'uav'
      : null;

    return {
      health: Math.round(this.playerHealth),
      maxHealth: this.maxHealthSetting,
      alive: this.playerAlive,
      respawnTimer: Math.max(0, this.respawnTimer),
      weaponId: weapon.id,
      weaponName: weapon.name,
      weaponClass: weapon.weaponClass,
      slotIndex: this.activeSlot,
      ammoInMag: this.slotAmmo[this.activeSlot],
      magSize: stats.magSize,
      reserveAmmo: this.slotReserve[this.activeSlot],
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? 1 - this.reloadTimer / Math.max(0.1, this.reloadDuration) : 0,
      isAds: this.adsFactor > 0.5,
      adsFactor: this.adsFactor,
      adsZoomFov: stats.adsZoomFov,
      activeOptic: attachments.optic,
      isSliding: this.slideTimer > 0,
      isCrouching: this.crouching,
      crosshairSpread: spreadPx,
      lethalCount: this.lethalCount,
      lethalName: lethalDef?.name ?? 'Frag',
      tacticalCount: this.tacticalCount,
      tacticalName: tacDef?.name ?? 'Flash',
      flashAlpha: this.flashAlpha,
      modeId: this.modeId,
      mapId: this.layout.preset.id,
      mapName: this.layout.preset.name,
      healthPreset: this.maxHealthSetting,
      headshotsOnly: this.headshotsOnly,
      alphaScore: this.modeState.alphaScore,
      bravoScore: this.modeState.bravoScore,
      scoreLimit: this.modeState.scoreLimit,
      timeRemainingSec: Math.ceil(this.modeState.timeRemainingSec),
      roundNumber: this.modeState.roundNumber,
      alphaRounds: this.modeState.alphaRounds,
      bravoRounds: this.modeState.bravoRounds,
      localTeam: this.localTeam,
      localKills: this.localKills,
      localDeaths: this.localDeaths,
      localAssists: this.localAssists,
      localHeadshots: this.localHeadshots,
      localStreak: this.localStreak,
      localBestStreak: this.localBestStreak,
      localAccuracyPct: this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 0,
      hitMarker: activeHitMarker,
      hitMarkerTimestamp: this.hitMarkerTime,
      damageIndicatorAngle: this.damageIndicatorAngle,
      damageIndicatorAlpha: this.damageIndicatorAlpha,
      announcement: this.announcement,
      interactPrompt,
      remoteReady:this.projectiles.some(p=>p.kind==='c4'),
      fieldOrder:this.caches.length?this.fieldOrders().find(t=>t.count<t.target):undefined,
      supplyCases:this.caches.map(c=>({x:c.x,z:c.z,ready:c.readyAt<=this.matchElapsed})),
      xpFeed: [...this.xpFeed],
      levelUpToast: this.levelUpToast ? { ...this.levelUpToast } : null,
      medals: [...this.medals],
      floatingDamage: [...this.floatingDamage],
      killstreaks: {
        uavReady: this.uavReady,
        counterUavReady: this.counterUavReady,
        airstrikeReady: this.airstrikeReady,
        nextReadyId,
        uavActiveTimer: this.uavActiveTimer,
        counterUavActiveTimer: this.counterUavActiveTimer,
        airstrikeIncomingTimer: this.airstrikeIncomingTimer,
      },
      deathCam: !this.playerAlive && this.deathCam ? { ...this.deathCam } : null,
      isInspecting: this.inspectTimer > 0,
      inputDevice: this.activeInputDevice,
      controllerConnected: this.controllerConnected,
      controllerLayout: this.settings.controllerLayout,
      scoreboardToggleFromGamepad: this.gamepadScoreboardHeld,
      pointerLocked: this.pointerLocked,
      fps: this.currentFps,
      ping: multiplayerNet.getPing(),
      zones: this.modeState.zones.map((z) => ({ ...z })),
      bomb: { ...this.modeState.bomb },
      killFeed: [...this.killFeed],
      scoreboard,
      minimapBlips,
      mapColliders: this.minimapColliders,
      mapBounds: this.layout.preset.bounds,
      matchOver: this.modeState.matchOver,
      winner: this.modeState.winner,
      matchXpSummary: this.matchXpSummary,
      campaign: this.buildCampaignHudState(),
      isSandbox: this.sightSandboxMode,
    };
  }

  private buildCampaignHudState(): CampaignHudState | null {
    const m = this.campaignMission;
    const rt = this.campaignRuntime;
    if (!m || !rt) return null;

    const bossBot = rt.bossBotId ? this.bots.find((b) => b.id === rt.bossBotId) ?? null : null;
    let stageLabel = m.code;
    let objectiveText = m.objectiveSummary;
    let currentCount = rt.kills;
    let targetCount = m.targetKills;
    let timerSec: number | null = Math.ceil(rt.timerSec);

    if (m.objectiveType === 'eliminate') {
      objectiveText = `ELIMINATE HOSTILES (${Math.min(rt.kills, m.targetKills)} / ${m.targetKills})`;
    } else if (m.objectiveType === 'waves') {
      const totalWaves = m.waveCounts?.length ?? 2;
      stageLabel = `WAVE ${rt.waveIndex + 1} / ${totalWaves}`;
      objectiveText = `SURVIVE AMBUSH WAVES (${Math.min(rt.kills, m.targetKills)} / ${m.targetKills})`;
    } else if (m.objectiveType === 'defuse') {
      stageLabel = 'EOD DEFUSAL';
      const mins = Math.floor(Math.ceil(rt.timerSec) / 60);
      const secs = Math.ceil(rt.timerSec) % 60;
      objectiveText = `DEFUSE CHARGE AT SITE A — ${mins}:${secs.toString().padStart(2, '0')}`;
      currentCount = Math.round(rt.defuseHoldProgress * 100);
      targetCount = 100;
    } else if (m.objectiveType === 'hvt') {
      stageLabel = rt.bossEliminated ? 'CLEAR ESCORT' : 'HVT ACTIVE';
      objectiveText = rt.bossEliminated
        ? `CLEAR REMAINING BODYGUARDS (${Math.min(rt.kills, m.targetKills)} / ${m.targetKills})`
        : `ELIMINATE HVT COMMANDER + ESCORT (${Math.min(rt.kills, m.targetKills)} / ${m.targetKills})`;
    } else if (m.objectiveType === 'hardpoint') {
      const goal = m.hardpointGoalSec ?? 60;
      stageLabel = 'HARDPOINT UPLINK';
      currentCount = Math.floor(rt.hardpointSec);
      targetCount = goal;
      objectiveText = `DEFEND HARDPOINT (${currentCount}s / ${goal}s)`;
    } else if (m.objectiveType === 'sniper') {
      stageLabel = 'OVERWATCH';
      objectiveText = `ELIMINATE TARGETS (${Math.min(rt.kills, m.targetKills)} / ${m.targetKills}) · HS +5s`;
    } else if (m.objectiveType === 'finale') {
      if (rt.stage === 1) {
        stageLabel = 'STAGE 1 / 3';
        objectiveText = `ELIMINATE ELITE GUARDS (${Math.min(rt.kills, m.targetKills)} / ${m.targetKills})`;
      } else if (rt.stage === 2) {
        stageLabel = 'STAGE 2 / 3';
        const secs = Math.ceil(rt.timerSec);
        objectiveText = `DEFUSE FINAL WARHEAD AT SITE A — 0:${secs.toString().padStart(2, '0')}`;
        currentCount = Math.round(rt.defuseHoldProgress * 100);
        targetCount = 100;
      } else {
        stageLabel = 'STAGE 3 / 3 · BOSS';
        const hp = bossBot ? Math.max(0, Math.round(bossBot.health)) : 0;
        const maxHp = bossBot?.maxHealth ?? m.boss?.maxHealth ?? 450;
        objectiveText = `DESTROY HEAVY JUGGERNAUT (${hp} / ${maxHp} HP)`;
        currentCount = maxHp - hp;
        targetCount = maxHp;
      }
    }

    const accuracyPct =
      this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 0;

    return {
      missionId: m.id,
      missionNumber: m.number,
      missionCode: m.code,
      missionTitle: m.title,
      stageLabel,
      objectiveText,
      currentCount,
      targetCount,
      timerSec,
      bossName: bossBot && bossBot.alive ? bossBot.bossLabel ?? bossBot.name : null,
      bossKind: bossBot && bossBot.alive ? bossBot.isBoss ?? null : null,
      bossHp: bossBot ? Math.max(0, Math.round(bossBot.health)) : 0,
      bossMaxHp: bossBot?.maxHealth ?? 0,
      radioBannerText: rt.radioBannerText,
      radioBannerAlpha: rt.radioBannerTimer > 0 ? Math.min(1, rt.radioBannerTimer * 1.4) : 0,
      status: rt.status,
      starsEarned: rt.starsEarned,
      xpAwarded: rt.xpAwarded,
      clearTimeSec: rt.clearTimeSec,
      accuracyPct,
      deaths: this.localDeaths,
      hasNextMission: m.number < CAMPAIGN_MISSIONS.length,
      failReason: rt.failReason,
    };
  }

  private publishHudSnapshot(): void {
    this.onHudUpdate(this.buildHudSnapshot());
  }

  /** One short line on where the player is, for notes taken while testing (see public/playlot-link.js). */
  public describePlace(): string {
    const { x, z } = this.playerPos;
    const near = this.layout.zones
      .filter((zone) => zone.label.length > 2 || zone.id.length === 1)
      .map((zone) => ({ label: zone.label.length > 2 ? zone.label : `point ${zone.id}`, d: Math.hypot(zone.x - x, zone.z - z) }))
      .sort((a, b) => a.d - b.d)[0];
    const spot = near ? (near.d < 5 ? `at ${near.label}` : `${Math.round(near.d)} m from ${near.label}`) : '';
    const turn = ((Math.round((this.playerYaw * 180) / Math.PI) % 360) + 360) % 360;
    const mission = this.campaignMission;
    const wave = mission?.waveCounts && this.campaignRuntime ? `wave ${this.campaignRuntime.waveIndex + 1}` : '';
    return [
      mission ? `Mission ${mission.number}, ${mission.title}` : this.modeState.modeId.toUpperCase(),
      wave,
      this.layout.preset.name,
      spot,
      `position x ${x.toFixed(1)} z ${z.toFixed(1)}, facing ${turn} degrees`,
    ]
      .filter(Boolean)
      .join(', ');
  }

  public get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.exitPointerLock();

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('mousemove', this.handleMouseMoveBound);
    window.removeEventListener('mousedown', this.handleMouseDownBound);
    window.removeEventListener('mouseup', this.handleMouseUpBound);
    window.removeEventListener('contextmenu', this.handleContextMenuBound);
    document.removeEventListener('pointerlockchange', this.handlePointerLockBound);
    window.removeEventListener('blur', this.handleBlurBound);

    this.clearDynamicEntities();
    if (this.builtMap) {
      this.scene.remove(this.builtMap.group);
      this.builtMap.dispose();
    }
    if (this.viewModel) {
      this.weaponHolder.remove(this.viewModel.root);
      this.viewModel.dispose();
    }
    if (this.envTexture) {
      this.envTexture.dispose();
    }
    this.bombMesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.sparkInstanced.geometry.dispose();
    (this.sparkInstanced.material as THREE.Material).dispose();
    this.shellInstanced.geometry.dispose();
    (this.shellInstanced.material as THREE.Material).dispose();
    this.decalGeo.dispose();
    this.decalMat.dispose();
    this.puffPool.forEach((p) => {
      (p.sprite.material as THREE.Material).dispose();
    });
    this.postfx.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
