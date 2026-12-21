import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getMapLayout, MapLayoutData } from '../data/maps';
import {
  computeEffectiveWeaponStats,
  LETHAL_OPTIONS,
  TACTICAL_OPTIONS,
  WEAPON_BY_ID,
} from '../data/weapons';
import {
  GameModeId,
  GameSettings,
  HudSnapshot,
  KillFeedItem,
  LoadoutSlot,
  LobbyPlayer,
  MinimapBlip,
  TeamId,
  Vec3,
} from '../types/game';
import { soundEngine } from './audio';
import { BotEntity, CombatTarget, createBotEntity, stepBotAI } from './botAI';
import { buildMap3D, buildOperatorAvatar, BuiltMapScene } from './mapBuilder';
import { multiplayerNet, RemotePlayerSnapshot } from './network';
import {
  ActorOccupancy,
  computeShotDamage,
  createInitialModeState,
  MatchModeState,
  rayHitActor,
  rayIntersectsBox,
  rayIntersectsBoxWithNormal,
  resetSndRound,
  resolveCylinderCollisions,
  selectBestSpawn,
  stepMatchModeState,
} from './rules';
import { getSharedCombatTextures } from './textures';
import { buildWeaponViewmodel, BuiltWeaponModel } from './viewmodel';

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
  kind: 'rocket' | 'frag' | 'flash' | 'smoke';
  ownerId: string;
  ownerTeam: TeamId;
  ownerName: string;
  damage: number;
  blastRadius: number;
  weaponName: string;
}

interface RemotePeerActor {
  id: string;
  name: string;
  team: TeamId;
  avatar: ReturnType<typeof buildOperatorAvatar>;
  currentPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  currentYaw: number;
  targetYaw: number;
  alive: boolean;
  health: number;
  firingTimer: number;
  weaponId: string;
  kills: number;
  deaths: number;
  score: number;
  lastUpdate: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface MatchStartOptions {
  mapId: string;
  modeId: GameModeId;
  botCount: number;
  localTeam: TeamId;
  localName: string;
  loadout: LoadoutSlot;
  remotePlayers?: LobbyPlayer[];
}

export class VanguardFPSEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTexture: THREE.Texture | null = null;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private muzzleLight: THREE.PointLight;

  // Map & World
  private layout: MapLayoutData;
  private builtMap: BuiltMapScene | null = null;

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
  private tracerLines: { line: THREE.Line; life: number }[] = [];
  private projectiles: ActiveProjectile[] = [];
  private smokeClouds: { mesh: THREE.Mesh; life: number }[] = [];

  // Mode & Match State
  private enginePhase: 'tour' | 'playing' | 'paused' | 'gameover' = 'tour';
  private tourAngle = 0;
  private modeId: GameModeId = 'tdm';
  private modeState: MatchModeState;
  private matchElapsed = 0;
  private localName = 'OPERATOR';
  private localTeam: TeamId = 'alpha';
  private localLoadout!: LoadoutSlot;
  private settings: GameSettings;

  // Local Player Physics & Combat State
  private playerPos: Vec3 = { x: -16, y: 0, z: -16 };
  private playerVel: Vec3 = { x: 0, y: 0, z: 0 };
  private playerYaw = 0;
  private playerPitch = 0;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private crouching = false;
  private crouchLerp = 0;
  private leanLerp = 0;
  private playerHealth = 100;
  private playerAlive = true;
  private respawnTimer = 0;
  private regenDelay = 0;
  private localKills = 0;
  private localDeaths = 0;
  private localScore = 0;
  private localStreak = 0;
  private footstepAccum = 0;
  private weaponBobPhase = 0;

  // Weapon slot state
  private activeSlot: 0 | 1 = 0;
  private slotAmmo: [number, number] = [30, 12];
  private slotReserve: [number, number] = [120, 48];
  private fireCooldown = 0;
  private semiLocked = false;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadDuration = 2.0;
  private adsFactor = 0;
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

  // Feedback & HUD
  private hitMarker: 'none' | 'hit' | 'headshot' | 'kill' = 'none';
  private hitMarkerTime = 0;
  private damageIndicatorAngle: number | null = null;
  private damageIndicatorAlpha = 0;
  private announcement: string | null = null;
  private announcementTimer = 0;
  private killFeed: KillFeedItem[] = [];
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onPauseRequested: () => void;
  private onMatchOver: (hud: HudSnapshot) => void;

  // Input tracking
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private pointerLocked = false;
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
    callbacks: {
      onHudUpdate: (hud: HudSnapshot) => void;
      onPauseRequested: () => void;
      onMatchOver: (hud: HudSnapshot) => void;
    },
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.localLoadout = initialLoadout;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onPauseRequested = callbacks.onPauseRequested;
    this.onMatchOver = callbacks.onMatchOver;

    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, width / height, 0.05, 380);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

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
    this.keyLight.castShadow = !this.isSoftwareGl && this.settings.shadows;
    this.keyLight.shadow.mapSize.set(2048, 2048);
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
    this.camera.add(this.muzzleLight);

    // Pooled Spark / Impact InstancedMesh (64 slots, zero GC)
    const sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.095);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd068 });
    this.sparkInstanced = new THREE.InstancedMesh(sparkGeo, sparkMat, 64);
    this.sparkInstanced.frustumCulled = false;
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
    }
    this.sparkInstanced.instanceMatrix.needsUpdate = true;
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

    // Pooled muzzle smoke & wall impact dust sprites (36 slots)
    const combatTex = getSharedCombatTextures();
    for (let i = 0; i < 36; i++) {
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
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    };
    this.handleBlurBound = () => {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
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
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
    } else {
      const scaled = Math.min(2, Math.max(0.5, window.devicePixelRatio * this.settings.resolutionScale));
      this.renderer.setPixelRatio(scaled);
    }
  }

  public applySettings(newSettings: GameSettings): void {
    this.settings = { ...newSettings };
    soundEngine.updateSettings(this.settings);
    this.applyPixelRatio();
    const shadowsOn = !this.isSoftwareGl && this.settings.shadows;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.keyLight.castShadow = shadowsOn;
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

    this.scene.background = new THREE.Color(preset.skyColor);
    this.scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);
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
    this.builtMap = buildMap3D(this.layout, maxAniso, !this.isSoftwareGl && this.settings.shadows);
    this.scene.add(this.builtMap.group);
  }

  public startMatch(opts: MatchStartOptions): void {
    soundEngine.unlock();
    this.clearDynamicEntities();

    if (this.layout.preset.id !== opts.mapId) {
      this.loadMap(opts.mapId);
    }

    this.modeId = opts.modeId;
    this.localTeam = opts.localTeam;
    this.localName = opts.localName;
    this.localLoadout = opts.loadout;
    this.modeState = createInitialModeState(this.modeId, this.layout.zones);
    this.matchElapsed = 0;
    this.killFeed = [];
    this.localKills = 0;
    this.localDeaths = 0;
    this.localScore = 0;
    this.localStreak = 0;
    this.activeSlot = 0;
    this.flashAlpha = 0;
    this.hitMarker = 'none';
    this.damageIndicatorAlpha = 0;

    // Spawn local player at team spawn facing open arena
    this.respawnLocalPlayer();
    this.equipCurrentWeapon(true);

    // Spawn smart AI bots balancing Alpha & Bravo
    const totalBots = Math.max(0, Math.min(12, opts.botCount));
    let alphaBots = this.modeId === 'ffa' ? totalBots : Math.floor(totalBots / 2);
    let bravoBots = this.modeId === 'ffa' ? 0 : totalBots - alphaBots;
    if (this.modeId !== 'ffa' && this.localTeam === 'alpha' && totalBots > 0) {
      // Ensure at least 1 enemy bot on Bravo
      if (bravoBots === 0) {
        bravoBots = 1;
        alphaBots = Math.max(0, totalBots - 1);
      }
    } else if (this.modeId !== 'ffa' && this.localTeam === 'bravo' && totalBots > 0) {
      if (alphaBots === 0) {
        alphaBots = 1;
        bravoBots = Math.max(0, totalBots - 1);
      }
    }

    let botIndex = 0;
    const spawnTeamBot = (team: TeamId) => {
      const sp = selectBestSpawn(this.layout.spawns, team, this.modeId !== 'ffa', [this.playerPos]);
      const jitterX = (Math.random() - 0.5) * 2.2;
      const jitterZ = (Math.random() - 0.5) * 2.2;
      const bot = createBotEntity(botIndex++, team, {
        x: sp.x + jitterX,
        y: 0,
        z: sp.z + jitterZ,
        yaw: sp.yaw,
      });
      this.bots.push(bot);
      const av = buildOperatorAvatar(team);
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
    this.dragAimActive = false;
    this.lastMouseX = null;
    this.lastMouseY = null;
    this.playerPitch = 0;
    this.showAnnouncement(`${this.layout.preset.name.toUpperCase()} · ${this.modeId.toUpperCase()}`);
    soundEngine.playAnnouncerStinger('start');
    this.updateZoneVisuals();

    // Immediately snap camera & weapon viewmodel to spawned first-person pose and render frame 0
    this.camera.position.set(this.playerPos.x, this.playerPos.y + 1.58, this.playerPos.z);
    this.camera.rotation.set(0, this.playerYaw, 0);
    this.weaponHolder.position.set(0.22, -0.19, -0.4);
    this.weaponHolder.rotation.set(0, 0, 0);
    this.renderer.render(this.scene, this.camera);

    this.publishHudSnapshot();
  }

  public setTourMode(): void {
    this.exitPointerLock();
    this.clearDynamicEntities();
    this.enginePhase = 'tour';
    this.weaponHolder.visible = false;
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
  }

  public setPaused(paused: boolean): void {
    if (paused && this.enginePhase === 'playing') {
      this.enginePhase = 'paused';
      this.exitPointerLock();
      this.keys.clear();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.dragAimActive = false;
      this.lastMouseX = null;
      this.lastMouseY = null;
    } else if (!paused && this.enginePhase === 'paused') {
      this.enginePhase = 'playing';
      this.matchStartTimestamp = performance.now();
      this.lastTime = performance.now();
    }
  }

  public requestPointerLock(): void {
    if (this.enginePhase !== 'playing') return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Headless or sandboxed iframes may reject pointer lock; keyboard/mouse fallback still works
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  public switchLoadout(loadout: LoadoutSlot): void {
    this.localLoadout = loadout;
    if (this.enginePhase === 'playing' || this.enginePhase === 'paused') {
      this.equipCurrentWeapon(true);
    }
  }

  public handleRemoteSnapshot(snap: RemotePlayerSnapshot): void {
    if (this.enginePhase !== 'playing') return;
    let peer = this.remotePeers.get(snap.id);
    if (!peer) {
      const av = buildOperatorAvatar(snap.team);
      av.root.position.set(snap.x, snap.y, snap.z);
      this.scene.add(av.root);
      peer = {
        id: snap.id,
        name: snap.name,
        team: snap.team,
        avatar: av,
        currentPos: new THREE.Vector3(snap.x, snap.y, snap.z),
        targetPos: new THREE.Vector3(snap.x, snap.y, snap.z),
        currentYaw: snap.yaw,
        targetYaw: snap.yaw,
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
    }
    peer.targetPos.set(snap.x, snap.y, snap.z);
    peer.targetYaw = snap.yaw;
    peer.alive = snap.alive;
    peer.health = snap.health;
    peer.weaponId = snap.weaponId;
    if (snap.firing) {
      peer.firingTimer = 0.08;
      const dist = Math.hypot(snap.x - this.playerPos.x, snap.z - this.playerPos.z);
      const w = WEAPON_BY_ID[snap.weaponId];
      if (w) soundEngine.playGunshot(w.weaponClass, false, dist);
    }
    peer.lastUpdate = performance.now();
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

    this.smokeClouds.forEach((s) => {
      this.scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      (s.mesh.material as THREE.Material).dispose();
    });
    this.smokeClouds = [];

    this.tracerLines.forEach((t) => {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
      (t.line.material as THREE.Material).dispose();
    });
    this.tracerLines = [];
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

    const { weapon, attachments, stats } = this.getCurrentWeaponAndAttachments();
    this.viewModel = buildWeaponViewmodel(weapon, attachments, { showArms: true });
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

  private respawnLocalPlayer(): void {
    const enemyPositions: Vec3[] = this.bots
      .filter((b) => b.alive && (this.modeId === 'ffa' || b.team !== this.localTeam))
      .map((b) => ({ x: b.x, y: b.y, z: b.z }));

    const sp = selectBestSpawn(this.layout.spawns, this.localTeam, this.modeId !== 'ffa', enemyPositions);
    this.playerPos = { x: sp.x, y: 0, z: sp.z };
    this.playerVel = { x: 0, y: 0, z: 0 };
    this.playerYaw = sp.yaw;
    this.playerPitch = 0;
    this.playerHealth = 100;
    this.playerAlive = true;
    this.respawnTimer = 0;
    this.crouching = false;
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
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.enginePhase !== 'playing') return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      this.onPauseRequested();
      return;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
    }

    const wasHeld = this.keys.has(e.code);
    this.keys.add(e.code);

    if (!wasHeld) {
      if (e.code === 'Space') {
        this.jumpBufferTimer = 0.14;
      } else if (e.code === 'KeyR') {
        this.startReload();
      } else if (e.code === 'Digit1' && this.activeSlot !== 0) {
        this.activeSlot = 0;
        this.equipCurrentWeapon(false);
        soundEngine.playReload('bolt');
      } else if (e.code === 'Digit2' && this.activeSlot !== 1) {
        this.activeSlot = 1;
        this.equipCurrentWeapon(false);
        soundEngine.playReload('bolt');
      } else if (e.code === 'KeyQ') {
        this.useLethal();
      } else if (e.code === 'KeyE') {
        this.useTactical();
      } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        this.crouching = !this.crouching;
      }
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    if (e.code === 'Space' && this.playerVel.y > 2.2) {
      // Variable jump cut
      this.playerVel.y *= 0.55;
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
    } else if (this.dragAimActive && (this.mouseDownLeft || this.mouseDownRight)) {
      if (this.lastMouseX !== null && this.lastMouseY !== null) {
        dx = Math.max(-55, Math.min(55, e.clientX - this.lastMouseX));
        dy = Math.max(-55, Math.min(55, e.clientY - this.lastMouseY));
      }
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    } else {
      return;
    }

    const sensBase = 0.0021 * this.settings.mouseSensitivity;
    const sens = this.adsFactor > 0.4 ? sensBase * this.settings.adsSensitivity : sensBase;
    const inv = this.settings.invertY ? -1 : 1;

    this.playerYaw -= dx * sens;
    this.playerPitch = Math.max(
      -Math.PI * 0.47,
      Math.min(Math.PI * 0.47, this.playerPitch - dy * sens * inv),
    );
    // Subtle inertial weapon sway lagging behind look rotation
    const swayMult = 1 - this.adsFactor * 0.72;
    this.weaponSwayX = THREE.MathUtils.clamp(this.weaponSwayX - dx * 0.00028 * swayMult, -0.022, 0.022);
    this.weaponSwayY = THREE.MathUtils.clamp(this.weaponSwayY + dy * 0.00022 * swayMult, -0.016, 0.016);
  }

  private onMouseDown(e: MouseEvent): void {
    if (this.enginePhase !== 'playing') return;
    if (performance.now() - this.matchStartTimestamp < 120) return;
    // Ignore clicks on interactive HUD buttons
    if ((e.target as HTMLElement)?.closest('button')) return;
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
    this.reloadDuration = Math.max(0.7, stats.reloadTime * sleightMult);
    this.reloadTimer = this.reloadDuration;
    soundEngine.playReload('out');
  }

  private useLethal(): void {
    if (!this.playerAlive || this.lethalCount <= 0) return;
    this.lethalCount -= 1;
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.playerPitch, this.playerYaw, 0, 'YXZ'));
    const eyeY = this.playerPos.y + (this.crouching ? 1.15 : 1.56);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x3f4d36, roughness: 0.6, metalness: 0.4 }),
    );
    mesh.position.set(this.playerPos.x + dir.x * 0.6, eyeY, this.playerPos.z + dir.z * 0.6);
    this.scene.add(mesh);

    const lethalDef = LETHAL_OPTIONS.find((l) => l.id === this.localLoadout.lethal);
    this.projectiles.push({
      mesh,
      x: mesh.position.x,
      y: mesh.position.y,
      z: mesh.position.z,
      vx: dir.x * 16,
      vy: dir.y * 16 + 4.2,
      vz: dir.z * 16,
      life: 1.65,
      kind: 'frag',
      ownerId: multiplayerNet.getLocalId(),
      ownerTeam: this.localTeam,
      ownerName: this.localName,
      damage: 125,
      blastRadius: 6.2,
      weaponName: lethalDef?.name ?? 'Frag Grenade',
    });
    soundEngine.playReload('bolt');
  }

  private useTactical(): void {
    if (!this.playerAlive || this.tacticalCount <= 0) return;
    this.tacticalCount -= 1;

    if (this.localLoadout.tactical === 'stim') {
      this.playerHealth = Math.min(100, this.playerHealth + 55);
      soundEngine.playAnnouncerStinger('capture');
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
    mesh.position.set(this.playerPos.x + dir.x * 0.6, eyeY, this.playerPos.z + dir.z * 0.6);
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
      kind: isSmoke ? 'smoke' : 'flash',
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
    const { weapon, stats } = this.getCurrentWeaponAndAttachments();
    if (this.slotAmmo[this.activeSlot] <= 0) {
      this.startReload();
      return;
    }

    if (weapon.fireMode !== 'auto') {
      this.semiLocked = true;
    }

    this.slotAmmo[this.activeSlot] -= 1;
    this.fireCooldown = 60 / weapon.rpm;
    this.muzzleFlashTimer = 0.052;
    this.muzzleLight.intensity = stats.suppressed ? 1.8 : 7.5;
    this.recoilKickPos = Math.min(0.115, this.recoilKickPos + 0.048);
    this.recoilKickPitch += THREE.MathUtils.degToRad(stats.recoilVertical * 0.52);
    this.playerPitch = Math.min(
      Math.PI * 0.47,
      this.playerPitch + THREE.MathUtils.degToRad(stats.recoilVertical * 0.35),
    );
    this.playerYaw += THREE.MathUtils.degToRad((Math.random() - 0.5) * stats.recoilHorizontal);
    this.cameraTrauma = Math.min(1, this.cameraTrauma + (weapon.weaponClass === 'Sniper' || weapon.weaponClass === 'Shotgun' ? 0.32 : 0.1));

    soundEngine.playGunshot(weapon.weaponClass, stats.suppressed, 0);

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
        stats.suppressed ? 0.2 : 0.34,
        0xe2e6ea,
      );
    }

    const eyeY = this.playerPos.y + (this.crouching ? 1.15 : 1.58);
    const origin: Vec3 = { x: this.playerPos.x, y: eyeY, z: this.playerPos.z };

    // Launcher shoots physical explosive rocket
    if (weapon.weaponClass === 'Launcher') {
      const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.playerPitch, this.playerYaw, 0, 'YXZ'));
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8),
        new THREE.MeshBasicMaterial({ color: 0xf97316 }),
      );
      mesh.position.set(origin.x + dir.x * 0.8, origin.y + dir.y * 0.8, origin.z + dir.z * 0.8);
      this.scene.add(mesh);
      this.projectiles.push({
        mesh,
        x: mesh.position.x,
        y: mesh.position.y,
        z: mesh.position.z,
        vx: dir.x * weapon.muzzleVelocity,
        vy: dir.y * weapon.muzzleVelocity,
        vz: dir.z * weapon.muzzleVelocity,
        life: 3.5,
        kind: 'rocket',
        ownerId: multiplayerNet.getLocalId(),
        ownerTeam: this.localTeam,
        ownerName: this.localName,
        damage: weapon.damage,
        blastRadius: weapon.blastRadius ?? 5.0,
        weaponName: weapon.name,
      });
      return;
    }

    // Hitscan pellets (1 for normal guns, 6-8 for shotguns)
    const steadyMult = this.localLoadout.perk3 === 'steady_aim' ? 0.75 : 1.0;
    const spreadDeg = THREE.MathUtils.lerp(stats.hipSpread * steadyMult, stats.adsSpread, this.adsFactor);
    const spreadRad = THREE.MathUtils.degToRad(spreadDeg);

    let bestMarker: 'none' | 'hit' | 'headshot' | 'kill' = 'none';

    for (let p = 0; p < weapon.pellets; p++) {
      const yawJitter = (Math.random() - 0.5) * spreadRad;
      const pitchJitter = (Math.random() - 0.5) * spreadRad;
      const vDir = new THREE.Vector3(0, 0, -1).applyEuler(
        new THREE.Euler(this.playerPitch + pitchJitter, this.playerYaw + yawJitter, 0, 'YXZ'),
      );
      const dir: Vec3 = { x: vDir.x, y: vDir.y, z: vDir.z };

      // Find nearest wall or ground hit with surface normal for decals & dust bursts
      let closestWall = 160;
      let wallNormal: Vec3 | null = null;
      for (const box of this.layout.colliders) {
        if (box.collidable === false) continue;
        const hitWall = rayIntersectsBoxWithNormal(origin, dir, box, closestWall);
        if (hitWall && hitWall.dist < closestWall) {
          closestWall = hitWall.dist;
          wallNormal = hitWall.normal;
        }
      }
      if (dir.y < -0.005) {
        const groundT = -origin.y / dir.y;
        if (groundT > 0.1 && groundT < closestWall) {
          closestWall = groundT;
          wallNormal = { x: 0, y: 1, z: 0 };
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

      // Spawn tracer on first pellet or every 2nd shotgun pellet
      if (p === 0 || p % 2 === 0) {
        this.spawnTracer(
          { x: origin.x + dir.x * 0.7, y: origin.y - 0.08 + dir.y * 0.7, z: origin.z + dir.z * 0.7 },
          endPoint,
          0xffdf8e,
        );
      }

      // Surface bullet hole decal & dust burst on architecture/ground hits
      const nX = wallNormal ? wallNormal.x : -dir.x;
      const nY = wallNormal ? wallNormal.y : -dir.y;
      const nZ = wallNormal ? wallNormal.z : -dir.z;
      if (!hitBot && !hitPeer && wallNormal && hitDist < 140) {
        if (p === 0 || p % 2 === 0) {
          this.spawnBulletDecal(endPoint, wallNormal);
        }
        if (p === 0 || p === 2) {
          this.spawnSmokePuff(
            endPoint.x + wallNormal.x * 0.08,
            endPoint.y + wallNormal.y * 0.08,
            endPoint.z + wallNormal.z * 0.08,
            wallNormal.x * 0.85 + (Math.random() - 0.5) * 0.45,
            wallNormal.y * 0.65 + 0.5 + Math.random() * 0.35,
            wallNormal.z * 0.85 + (Math.random() - 0.5) * 0.45,
            0.55,
            0.16,
            0.58,
            0.44,
            0xc8c0b4,
          );
        }
      }

      // Impact sparks biased outward along surface normal
      for (let s = 0; s < 5; s++) {
        this.spawnSpark(
          endPoint.x + nX * 0.03,
          endPoint.y + nY * 0.03,
          endPoint.z + nZ * 0.03,
          nX * 2.2 + (Math.random() - 0.5) * 4.4,
          nY * 1.8 + Math.random() * 3.0 + 0.5,
          nZ * 2.2 + (Math.random() - 0.5) * 4.4,
          0.26,
          hitBot || hitPeer ? 1.3 : 0.9,
        );
      }

      if (hitBot) {
        const dmg = computeShotDamage(weapon, hitDist, isHead);
        const killed = this.damageBot(hitBot, dmg, this.localName, this.localTeam, weapon.name, isHead, true);
        if (killed) bestMarker = 'kill';
        else if (isHead && bestMarker !== 'kill') bestMarker = 'headshot';
        else if (bestMarker === 'none') bestMarker = 'hit';
      } else if (hitPeer) {
        const dmg = computeShotDamage(weapon, hitDist, isHead);
        multiplayerNet.sendHitEvent({
          targetId: hitPeer.id,
          attackerId: multiplayerNet.getLocalId(),
          damage: dmg,
          headshot: isHead,
          weaponName: weapon.name,
        });
        if (isHead && bestMarker !== 'kill') bestMarker = 'headshot';
        else if (bestMarker === 'none') bestMarker = 'hit';
      }
    }

    if (bestMarker !== 'none') {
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

  private damageBot(
    bot: BotEntity,
    damage: number,
    attackerName: string,
    attackerTeam: TeamId,
    weaponName: string,
    headshot: boolean,
    isLocalAttacker: boolean,
  ): boolean {
    if (!bot.alive) return false;
    bot.health -= damage;
    bot.hitFlashTimer = 0.06;

    if (bot.health <= 0) {
      bot.health = 0;
      bot.alive = false;
      bot.deaths += 1;
      bot.koTimer = 0.42;
      bot.respawnTimer = this.modeId === 'snd' ? 9999 : 3.2;

      if (isLocalAttacker) {
        this.localKills += 1;
        this.localStreak += 1;
        this.localScore += headshot ? 125 : 100;
        if (this.localLoadout.perk1 === 'scavenger') {
          const { stats } = this.getCurrentWeaponAndAttachments();
          this.slotReserve[this.activeSlot] += stats.magSize;
        }
      }

      if (this.modeId === 'tdm') {
        if (attackerTeam === 'alpha') this.modeState.alphaScore += 1;
        else this.modeState.bravoScore += 1;
      } else if (this.modeId === 'ffa' && isLocalAttacker) {
        this.modeState.alphaScore = this.localKills;
      }

      this.pushKillFeed(attackerName, attackerTeam, bot.name, bot.team, weaponName, headshot);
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
  ): void {
    if (!this.playerAlive) return;
    this.playerHealth -= damage;
    this.regenDelay = this.localLoadout.perk3 === 'tracker' ? 2.8 : 4.2;
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);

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
      this.respawnTimer = this.modeId === 'snd' ? 9999 : 3.0;
      this.isReloading = false;

      if (this.modeId === 'tdm') {
        if (attackerTeam === 'alpha') this.modeState.alphaScore += 1;
        else this.modeState.bravoScore += 1;
      }

      this.pushKillFeed(attackerName, attackerTeam, this.localName, this.localTeam, weaponName, headshot);
    }
  }

  private pushKillFeed(
    killerName: string,
    killerTeam: TeamId,
    victimName: string,
    victimTeam: TeamId,
    weaponName: string,
    headshot: boolean,
  ): void {
    this.killFeed.unshift({
      id: `${Date.now()}-${Math.random()}`,
      killerName,
      killerTeam,
      victimName,
      victimTeam,
      weaponName,
      headshot,
      timestamp: performance.now(),
    });
    if (this.killFeed.length > 5) this.killFeed.pop();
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
        return;
      }
    }
  }

  private spawnTracer(start: Vec3, end: Vec3, colorHex: number): void {
    if (this.tracerLines.length > 18) {
      const oldest = this.tracerLines.shift();
      if (oldest) {
        this.scene.remove(oldest.line);
        oldest.line.geometry.dispose();
        (oldest.line.material as THREE.Material).dispose();
      }
    }
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(start.x, start.y, start.z),
      new THREE.Vector3(end.x, end.y, end.z),
    ]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracerLines.push({ line, life: 0.08 });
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

    if (pr.kind === 'smoke') {
      const cloud = new THREE.Mesh(
        new THREE.DodecahedronGeometry(3.6, 1),
        new THREE.MeshStandardMaterial({
          color: 0xb8c2cc,
          transparent: true,
          opacity: 0.82,
          roughness: 1,
          depthWrite: false,
        }),
      );
      cloud.position.set(pr.x, 1.8, pr.z);
      this.scene.add(cloud);
      this.smokeClouds.push({ mesh: cloud, life: 9.0 });
      soundEngine.playExplosion(distToLocal + 15);
      return;
    }

    if (pr.kind === 'flash') {
      soundEngine.playExplosion(distToLocal);
      if (distToLocal < pr.blastRadius) {
        const mult = this.localLoadout.perk3 === 'tac_mask' ? 0.35 : 0.95;
        this.flashAlpha = Math.max(this.flashAlpha, mult * (1 - distToLocal / pr.blastRadius));
      }
      for (const b of this.bots) {
        if (!b.alive) continue;
        if (Math.hypot(b.x - pr.x, b.z - pr.z) < pr.blastRadius) {
          b.flashBlindTimer = 3.2;
        }
      }
      return;
    }

    // Explosive detonation (Frag / Rocket)
    soundEngine.playExplosion(distToLocal);
    if (distToLocal < 12) {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55 * (1 - distToLocal / 12));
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

    // Damage nearby bots
    for (const b of this.bots) {
      if (!b.alive) continue;
      if (this.modeId !== 'ffa' && b.team === pr.ownerTeam && pr.ownerId !== b.id) continue;
      const d = Math.hypot(b.x - pr.x, b.z - pr.z);
      if (d < pr.blastRadius) {
        const dmg = Math.round(pr.damage * (1 - d / pr.blastRadius));
        const killed = this.damageBot(
          b,
          dmg,
          pr.ownerName,
          pr.ownerTeam,
          pr.weaponName,
          false,
          pr.ownerId === multiplayerNet.getLocalId(),
        );
        if (pr.ownerId === multiplayerNet.getLocalId()) {
          this.hitMarker = killed ? 'kill' : 'hit';
          this.hitMarkerTime = performance.now();
          soundEngine.playHitMarker(killed ? 'kill' : 'hit');
        }
      }
    }

    // Damage local player if close
    if (distToLocal < pr.blastRadius && this.playerAlive) {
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
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    // FPS counter
    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (this.enginePhase === 'tour') {
      this.updateTourCamera(dt);
    } else if (this.enginePhase === 'playing') {
      this.updateGameplay(dt, now);
    }

    this.renderer.render(this.scene, this.camera);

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
  }

  private updateGameplay(dt: number, nowMs: number): void {
    // Hitstop ticks visual juice while briefly pausing simulation physics
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }
    const simDt = this.hitstopTimer > 0 ? dt * 0.12 : dt;
    this.matchElapsed += simDt;

    if (this.announcementTimer > 0) {
      this.announcementTimer -= dt;
      if (this.announcementTimer <= 0) this.announcement = null;
    }
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.45);
    if (this.damageIndicatorAlpha > 0) this.damageIndicatorAlpha = Math.max(0, this.damageIndicatorAlpha - dt * 1.4);
    if (this.cameraTrauma > 0) this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 2.2);

    // 1. Update Local Player Movement & Weapons
    this.updateLocalPlayer(simDt, dt);

    // 2. Update Bots & Remote Peers
    this.updateBots(simDt, nowMs / 1000);
    this.updateRemotePeers(dt);

    // 3. Update Projectiles, Sparks, Tracers, Smoke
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
          firing: this.muzzleFlashTimer > 0,
          timestamp: nowMs,
        });
      }
    }

    // 6. Publish throttled HUD snapshot (~12Hz)
    this.hudPublishAccum += dt;
    if (this.hudPublishAccum >= 0.08) {
      this.hudPublishAccum = 0;
      this.publishHudSnapshot();
    }
  }

  private updateLocalPlayer(simDt: number, realDt: number): void {
    const { weapon, stats } = this.getCurrentWeaponAndAttachments();

    if (!this.playerAlive) {
      if (this.modeId !== 'snd') {
        this.respawnTimer -= simDt;
        if (this.respawnTimer <= 0) {
          this.respawnLocalPlayer();
        }
      }
      // Subtle death camera tilt
      this.camera.position.set(this.playerPos.x, this.playerPos.y + 0.55, this.playerPos.z);
      this.camera.rotation.set(-0.25, this.playerYaw, 0.35);
      this.weaponHolder.visible = false;
      return;
    }

    this.weaponHolder.visible = true;

    // Health regeneration after delay
    if (this.playerHealth < 100) {
      this.regenDelay -= simDt;
      if (this.regenDelay <= 0) {
        this.playerHealth = Math.min(100, this.playerHealth + simDt * 24);
      }
    }

    // Keyboard turning fallback (ArrowLeft / ArrowRight) for accessibility & non-pointerlock testing
    const keyTurnSpeed = 2.2;
    if (this.keys.has('ArrowLeft')) this.playerYaw += keyTurnSpeed * simDt;
    if (this.keys.has('ArrowRight')) this.playerYaw -= keyTurnSpeed * simDt;

    // Movement input
    let inputForward = 0;
    let inputRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
    if (this.keys.has('KeyD')) inputRight += 1;
    if (this.keys.has('KeyA')) inputRight -= 1;

    const isMoving = inputForward !== 0 || inputRight !== 0;
    const isSprinting =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      inputForward > 0 &&
      !this.crouching &&
      !this.mouseDownRight;

    const perkSpeedMult =
      (this.localLoadout.perk1 === 'lightweight' ? 1.07 : 1.0) *
      (isSprinting && this.localLoadout.perk1 === 'double_time' ? 1.1 : 1.0);
    const adsSlow = this.adsFactor > 0.3 ? 0.72 : 1.0;
    const crouchSlow = this.crouching ? 0.58 : 1.0;
    const sprintMult = isSprinting ? 1.42 : 1.0;
    const moveSpeed = 5.4 * weapon.mobility * perkSpeedMult * sprintMult * adsSlow * crouchSlow;

    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    let wishX = -sinY * inputForward + cosY * inputRight;
    let wishZ = -cosY * inputForward - sinY * inputRight;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0.001) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    // Crisp arcade acceleration
    const accel = this.grounded ? 18 : 6;
    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, wishX * moveSpeed, accel, simDt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, wishZ * moveSpeed, accel, simDt);

    // Coyote time & jump buffer
    if (this.grounded) this.coyoteTimer = 0.1;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - simDt);

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - simDt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.playerVel.y = this.localLoadout.perk1 === 'lightweight' ? 7.4 : 6.8;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.crouching = false;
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

    // Footstep synth synced to horizontal distance traveled
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.grounded && horizSpeed > 1.2) {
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

    // Reload tick
    if (this.isReloading) {
      this.reloadTimer -= simDt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const need = stats.magSize - this.slotAmmo[this.activeSlot];
        const take = Math.min(need, this.slotReserve[this.activeSlot]);
        this.slotAmmo[this.activeSlot] += take;
        this.slotReserve[this.activeSlot] -= take;
        soundEngine.playReload('in');
      }
    }

    // Fire weapon
    if (this.fireCooldown > 0) this.fireCooldown -= simDt;
    if (this.mouseDownLeft && !this.isReloading && this.fireCooldown <= 0 && !this.semiLocked) {
      this.fireLocalWeapon();
    }

    // Smooth ADS & FOV zoom interpolation
    const quickdrawMult = this.localLoadout.perk2 === 'quickdraw' ? 1.28 : 1.0;
    const adsTarget = this.mouseDownRight && !this.isReloading ? 1 : 0;
    const adsRate = (1 / Math.max(0.08, stats.adsTime)) * 1.7 * quickdrawMult;
    this.adsFactor = THREE.MathUtils.damp(this.adsFactor, adsTarget, adsRate, realDt);

    const targetFov = THREE.MathUtils.lerp(
      this.settings.fov + (isSprinting ? 5 : 0),
      stats.adsZoomFov,
      this.adsFactor,
    );
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 16, realDt);
      this.camera.updateProjectionMatrix();
    }

    // Crouch eye height & lean interpolation
    this.crouchLerp = THREE.MathUtils.damp(this.crouchLerp, this.crouching ? 1 : 0, 14, realDt);
    const eyeHeight = THREE.MathUtils.lerp(1.58, 1.12, this.crouchLerp);

    // Camera trauma shake
    const shake = this.cameraTrauma * this.cameraTrauma * 0.028;
    const shakeX = (Math.random() - 0.5) * shake;
    const shakeY = (Math.random() - 0.5) * shake;

    this.camera.position.set(this.playerPos.x, this.playerPos.y + eyeHeight, this.playerPos.z);
    this.camera.rotation.set(this.playerPitch + shakeX, this.playerYaw + shakeY, this.leanLerp * 0.06);

    // Viewmodel positioning: Hip -> ADS optic center alignment + walk bob + strafe tilt + mouse sway + sprint cant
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
    this.sprintBlend = THREE.MathUtils.damp(this.sprintBlend, isSprinting && !this.isReloading ? 1 : 0, 10, realDt);

    const hipX = 0.22;
    const hipY = -0.19;
    const hipZ = -0.40;
    const adsX = 0.0;
    const adsY = -(weapon.geometry.bodyHeight * 0.5 + 0.042);
    const adsZ = -0.28;

    const bobScale = (1 - this.adsFactor * 0.8) * (isMoving && this.grounded ? 1 : 0.12);
    const bobX = Math.cos(this.weaponBobPhase) * 0.011 * bobScale;
    const bobY = Math.abs(Math.sin(this.weaponBobPhase)) * 0.014 * bobScale;
    const reloadDip = this.isReloading ? Math.sin((1 - this.reloadTimer / this.reloadDuration) * Math.PI) * -0.18 : 0;

    this.weaponHolder.position.set(
      THREE.MathUtils.lerp(hipX, adsX, this.adsFactor) + bobX + this.weaponSwayX - this.sprintBlend * 0.05,
      THREE.MathUtils.lerp(hipY, adsY, this.adsFactor) - bobY + reloadDip + this.weaponSwayY - this.sprintBlend * 0.045,
      THREE.MathUtils.lerp(hipZ, adsZ, this.adsFactor) + this.recoilKickPos + this.sprintBlend * 0.03,
    );
    this.weaponHolder.rotation.set(
      this.recoilKickPitch + (this.isReloading ? -0.35 : 0) - this.sprintBlend * 0.18,
      this.sprintBlend * 0.34 + this.weaponSwayX * 1.4,
      this.weaponStrafeRoll + this.sprintBlend * 0.22,
    );

    // Muzzle flash star sprite & dynamic light fade
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= realDt;
      if (this.viewModel) {
        this.viewModel.muzzleFlashMesh.visible = !stats.suppressed;
        this.viewModel.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
        const flashScale = 0.85 + Math.random() * 0.45;
        this.viewModel.muzzleFlashMesh.scale.setScalar(flashScale);
      }
      this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity * Math.exp(-realDt * 24));
    } else {
      this.muzzleLight.intensity = 0;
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
        if (this.modeId !== 'snd') {
          bot.respawnTimer -= simDt;
          if (bot.respawnTimer <= 0) {
            const enemyPos = targets
              .filter((t) => t.alive && (this.modeId === 'ffa' || t.team !== bot.team))
              .map((t) => ({ x: t.x, y: t.y, z: t.z }));
            const sp = selectBestSpawn(this.layout.spawns, bot.team, this.modeId !== 'ffa', enemyPos);
            bot.x = sp.x + (Math.random() - 0.5) * 2;
            bot.y = 0;
            bot.z = sp.z + (Math.random() - 0.5) * 2;
            bot.yaw = sp.yaw;
            bot.health = 100;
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

      const shot = stepBotAI(
        bot,
        simDt,
        this.layout,
        this.modeId,
        this.modeState,
        targets,
        nowSec,
        graceActive,
      );

      if (avatar) {
        avatar.root.visible = true;
        avatar.bodyGroup.rotation.x = 0;
        avatar.root.position.set(bot.x, bot.y, bot.z);
        avatar.root.rotation.y = bot.yaw;
        const swing = Math.sin(bot.walkPhase) * 0.42;
        avatar.leftLeg.rotation.x = swing;
        avatar.rightLeg.rotation.x = -swing;
        avatar.muzzleFlash.visible = nowSec - bot.lastFireTime < 0.06;
        // Brief emissive hit flash on head/body
        (avatar.headMesh.material as THREE.MeshStandardMaterial).emissive.setHex(
          bot.hitFlashTimer > 0 ? 0xffffff : 0x000000,
        );
      }

      if (shot) {
        const distToPlayer = Math.hypot(bot.x - this.playerPos.x, bot.z - this.playerPos.z);
        if (distToPlayer < 48) {
          soundEngine.playGunshot(shot.weapon.weaponClass, false, distToPlayer);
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
            // Balanced bot damage (0.58x arcade scaling so player has tactical response window)
            const dmg = Math.max(6, Math.round(computeShotDamage(shot.weapon, pHit.dist, false) * 0.58));
            this.damageLocalPlayer(dmg, bot.name, bot.team, shot.weapon.name, pHit.headshot, {
              x: bot.x,
              y: bot.y + 1.5,
              z: bot.z,
            });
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
              const dmg = Math.round(computeShotDamage(shot.weapon, bHit.dist, bHit.headshot) * 0.72);
              const killed = this.damageBot(other, dmg, bot.name, bot.team, shot.weapon.name, bHit.headshot, false);
              if (killed) {
                bot.kills += 1;
                bot.score += 100;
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
          );
        }
      }
    }
  }

  private updateRemotePeers(dt: number): void {
    this.remotePeers.forEach((peer) => {
      peer.currentPos.lerp(peer.targetPos, Math.min(1, dt * 14));
      let diff = ((peer.targetYaw - peer.currentYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      peer.currentYaw += diff * Math.min(1, dt * 14);

      peer.avatar.root.visible = peer.alive;
      peer.avatar.root.position.copy(peer.currentPos);
      peer.avatar.root.rotation.y = peer.currentYaw;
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

    // Tracers
    for (let i = this.tracerLines.length - 1; i >= 0; i--) {
      const t = this.tracerLines[i];
      t.life -= simDt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracerLines.splice(i, 1);
      }
    }

    // Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= simDt;
      if (pr.kind !== 'rocket') {
        pr.vy -= 16 * simDt;
      }
      const nextX = pr.x + pr.vx * simDt;
      const nextY = pr.y + pr.vy * simDt;
      const nextZ = pr.z + pr.vz * simDt;

      let impacted = nextY <= 0.08 || pr.life <= 0;
      if (!impacted) {
        for (const c of this.layout.colliders) {
          if (c.collidable === false) continue;
          if (
            nextX >= c.x - c.w * 0.5 &&
            nextX <= c.x + c.w * 0.5 &&
            nextY >= c.y &&
            nextY <= c.y + c.h &&
            nextZ >= c.z - c.d * 0.5 &&
            nextZ <= c.z + c.d * 0.5
          ) {
            if (pr.kind === 'rocket') {
              impacted = true;
            } else {
              // Bounce grenade softly
              pr.vx *= -0.4;
              pr.vz *= -0.4;
              pr.vy *= 0.5;
            }
            break;
          }
        }
      }

      if (nextY <= 0.08 && pr.kind !== 'rocket' && pr.life > 0) {
        pr.y = 0.08;
        pr.vy = Math.abs(pr.vy) * 0.35;
        pr.vx *= 0.65;
        pr.vz *= 0.65;
        impacted = false;
      } else {
        pr.x = nextX;
        pr.y = nextY;
        pr.z = nextZ;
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

    // Smoke clouds
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const s = this.smokeClouds[i];
      s.life -= simDt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
        this.smokeClouds.splice(i, 1);
      } else if (s.life < 2) {
        (s.mesh.material as THREE.MeshStandardMaterial).opacity = (s.life / 2) * 0.82;
      }
    }
  }

  private updateModeRules(simDt: number): void {
    // Handle Search & Destroy interactive bomb plant/defuse (Hold F)
    if (this.modeId === 'snd' && this.playerAlive) {
      const nearSite = this.modeState.zones.find(
        (z) => Math.hypot(this.playerPos.x - z.x, this.playerPos.z - z.z) <= 3.8,
      );
      const holdingF = this.keys.has('KeyF');
      const speedMult = this.localLoadout.perk2 === 'hardline' ? 1.25 : 1.0;

      if (
        this.localTeam === 'alpha' &&
        this.modeState.bomb.status === 'unplanted' &&
        nearSite &&
        holdingF
      ) {
        this.bombHoldProgress += simDt * 0.35 * speedMult;
        this.modeState.bomb.actionProgress = Math.min(1, this.bombHoldProgress);
        if (this.bombHoldProgress >= 1) {
          this.modeState.bomb.status = 'planted';
          this.modeState.bomb.site = nearSite.id as 'A' | 'B';
          this.modeState.bomb.timer = 40;
          this.modeState.bomb.actionProgress = 0;
          this.bombHoldProgress = 0;
          this.showAnnouncement(`BOMB PLANTED AT SITE ${nearSite.id}`);
          soundEngine.playBombBeep(true);
        }
      } else if (
        this.localTeam === 'bravo' &&
        this.modeState.bomb.status === 'planted' &&
        nearSite &&
        nearSite.id === this.modeState.bomb.site &&
        holdingF
      ) {
        this.bombHoldProgress += simDt * 0.32 * speedMult;
        this.modeState.bomb.actionProgress = Math.min(1, this.bombHoldProgress);
        if (this.bombHoldProgress >= 1) {
          this.modeState.bomb.status = 'defused';
          this.modeState.bomb.actionProgress = 0;
          this.bombHoldProgress = 0;
          this.modeState.bravoRounds += 1;
          this.modeState.bravoScore = this.modeState.bravoRounds;
          this.showAnnouncement('BOMB DEFUSED · BRAVO WINS ROUND');
          soundEngine.playAnnouncerStinger('capture');
          this.advanceSndRoundOrFinish();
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
          soundEngine.playBombBeep(this.modeState.bomb.timer < 10);
        }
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

    if (res.announcement) {
      this.showAnnouncement(res.announcement);
      soundEngine.playAnnouncerStinger('capture');
    }

    if (res.bombEvent === 'exploded') {
      soundEngine.playExplosion(0);
    }

    if (res.roundEnded && !this.modeState.matchOver) {
      this.showAnnouncement(`${res.roundEnded.winner.toUpperCase()} ROUND WIN · ${res.roundEnded.reason}`);
      this.advanceSndRoundOrFinish();
    }

    this.updateZoneVisuals();

    if (this.modeState.matchOver && this.enginePhase === 'playing') {
      this.enginePhase = 'gameover';
      this.exitPointerLock();
      const won =
        this.modeState.winner === this.localTeam || this.modeState.winner === this.localName;
      soundEngine.playAnnouncerStinger(won ? 'victory' : 'defeat');
      const finalSnap = this.buildHudSnapshot();
      this.onHudUpdate(finalSnap);
      this.onMatchOver(finalSnap);
    }
  }

  private advanceSndRoundOrFinish(): void {
    if (this.modeState.matchOver) return;
    resetSndRound(this.modeState);
    this.respawnLocalPlayer();
    this.bots.forEach((b) => {
      const sp = selectBestSpawn(this.layout.spawns, b.team, true, []);
      b.x = sp.x + (Math.random() - 0.5) * 2.5;
      b.z = sp.z + (Math.random() - 0.5) * 2.5;
      b.health = 100;
      b.alive = true;
      b.koTimer = 0;
    });
  }

  private buildHudSnapshot(): HudSnapshot {
    const { weapon, stats } = this.getCurrentWeaponAndAttachments();
    const lethalDef = LETHAL_OPTIONS.find((l) => l.id === this.localLoadout.lethal);
    const tacDef = TACTICAL_OPTIONS.find((t) => t.id === this.localLoadout.tactical);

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
        assists: 0,
        score: this.localScore,
        alive: this.playerAlive,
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

    const nowSec = performance.now() / 1000;
    const minimapBlips: MinimapBlip[] = [
      {
        id: multiplayerNet.getLocalId(),
        x: this.playerPos.x,
        z: this.playerPos.z,
        yaw: this.playerYaw,
        team: this.localTeam,
        isLocal: true,
        isFiring: this.muzzleFlashTimer > 0,
        alive: this.playerAlive,
      },
      ...this.bots.map((b) => ({
        id: b.id,
        x: b.x,
        z: b.z,
        yaw: b.yaw,
        team: b.team,
        isLocal: false,
        isFiring: nowSec - b.lastFireTime < 1.2,
        alive: b.alive,
      })),
    ];

    let interactPrompt: string | null = null;
    if (this.modeId === 'snd' && this.playerAlive) {
      const nearSite = this.modeState.zones.find(
        (z) => Math.hypot(this.playerPos.x - z.x, this.playerPos.z - z.z) <= 3.8,
      );
      if (nearSite && this.localTeam === 'alpha' && this.modeState.bomb.status === 'unplanted') {
        interactPrompt = `Hold [F] to Plant Bomb at Site ${nearSite.id}`;
      } else if (
        nearSite &&
        this.localTeam === 'bravo' &&
        this.modeState.bomb.status === 'planted' &&
        this.modeState.bomb.site === nearSite.id
      ) {
        interactPrompt = `Hold [F] to Defuse Bomb at Site ${nearSite.id}`;
      }
    }

    const hitAge = performance.now() - this.hitMarkerTime;
    const activeHitMarker = hitAge < 190 ? this.hitMarker : 'none';
    const spreadPx = Math.round(
      THREE.MathUtils.lerp(stats.hipSpread * 9 + this.recoilKickPos * 120, 4, this.adsFactor),
    );

    return {
      health: Math.round(this.playerHealth),
      maxHealth: 100,
      alive: this.playerAlive,
      respawnTimer: Math.max(0, this.respawnTimer),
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
      crosshairSpread: spreadPx,
      lethalCount: this.lethalCount,
      lethalName: lethalDef?.name ?? 'Frag',
      tacticalCount: this.tacticalCount,
      tacticalName: tacDef?.name ?? 'Flash',
      flashAlpha: this.flashAlpha,
      modeId: this.modeId,
      mapName: this.layout.preset.name,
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
      localStreak: this.localStreak,
      hitMarker: activeHitMarker,
      hitMarkerTimestamp: this.hitMarkerTime,
      damageIndicatorAngle: this.damageIndicatorAngle,
      damageIndicatorAlpha: this.damageIndicatorAlpha,
      announcement: this.announcement,
      interactPrompt,
      pointerLocked: this.pointerLocked,
      fps: this.currentFps,
      ping: multiplayerNet.getPing(),
      zones: this.modeState.zones.map((z) => ({ ...z })),
      bomb: { ...this.modeState.bomb },
      killFeed: [...this.killFeed],
      scoreboard,
      minimapBlips,
      mapBounds: this.layout.preset.bounds,
      matchOver: this.modeState.matchOver,
      winner: this.modeState.winner,
    };
  }

  private publishHudSnapshot(): void {
    this.onHudUpdate(this.buildHudSnapshot());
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
    this.sparkInstanced.geometry.dispose();
    (this.sparkInstanced.material as THREE.Material).dispose();
    this.shellInstanced.geometry.dispose();
    (this.shellInstanced.material as THREE.Material).dispose();
    this.decalGeo.dispose();
    this.decalMat.dispose();
    this.puffPool.forEach((p) => {
      (p.sprite.material as THREE.Material).dispose();
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
