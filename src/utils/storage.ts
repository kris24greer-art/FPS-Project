import {CAMPAIGN_MISSIONS} from '../data/campaign';
import { DEFAULT_OPERATOR_ID, sanitizeOperatorId } from '../assets/visualRegistry';
import { DEFAULT_LOADOUTS, WEAPON_BY_ID } from '../data/weapons';
import {
  AudioMixPreset,
  AudioSettings,
  BarrelId,
  CamoId,
  CampaignSaveData,
  CareerProfile,
  CareerStats,
  ControllerLayout,
  ControllerSettings,
  GameplaySettings,
  GameSettings,
  GraphicsSettings,
  GripId,
  InputToggleMode,
  KeybindAction,
  KeybindMap,
  LethalId,
  LoadoutSlot,
  MagId,
  MouseSettings,
  MuzzleId,
  OpticId,
  Perk1Id,
  Perk2Id,
  Perk3Id,
  RearGripId,
  ResponseCurve,
  ShadowQuality,
  TacticalId,
  WeaponAttachments,
} from '../types/game';

const LOADOUTS_KEY = 'vanguard_zero_loadouts_v1';
const ACTIVE_LOADOUT_KEY = 'vanguard_zero_active_loadout_v1';
const SETTINGS_KEY = 'vanguard_zero_settings_v1';
const CALLSIGN_KEY = 'vanguard_zero_callsign_v1';
const CAREER_PROFILE_KEY = 'vanguard_zero_career_v1';
const UNLOCK_ALL_PRIVATE_KEY = 'vanguard_zero_unlock_all_private_v1';

export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettings = {
  resolutionScale: 1.0,
  shadows: true,
  shadowQuality: 'high',
  dynamicLighting: true,
  fogParticles: true,
  fov: 90,
  antialias: true,
  fpsCap: 0,
};

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  masterVolume: 0.75,
  sfxVolume: 0.85,
  footstepsVolume: 0.8,
  announcerVolume: 0.8,
  uiVolume: 0.75,
  musicVolume: 0.35,
  audioMixPreset: 'headphones',
  muteAll: false,
  audioOutputDeviceId: '',
};

export const DEFAULT_MOUSE_SETTINGS: MouseSettings = {
  mouseSensitivity: 1.0,
  mouseSensX: 1.0,
  mouseSensY: 1.0,
  adsSensitivity: 0.65,
  adsSensLowZoom: 0.75,
  adsSensHighZoom: 0.5,
  invertY: false,
  adsMode: 'hold',
  sprintMode: 'hold',
  crouchMode: 'toggle',
};

export const DEFAULT_CONTROLLER_SETTINGS: ControllerSettings = {
  controllerSensX: 1.0,
  controllerSensY: 0.85,
  controllerAdsMult: 0.65,
  controllerCurve: 'standard',
  controllerDeadzoneLeft: 0.12,
  controllerDeadzoneRight: 0.1,
  controllerAimAssist: true,
  controllerAimAssistStrength: 0.7,
  controllerVibration: true,
  controllerLayout: 'default',
  controllerInvertY: false,
};

export const DEFAULT_GAMEPLAY_SETTINGS: GameplaySettings = {
  showHitMarkers: true,
  showKillFeed: true,
  dynamicCrosshair: true,
  screenShakeScale: 1.0,
  showPrestigeBadge: true,
  botDifficulty: 'regular',
};

export const DEFAULT_KEYBINDS: KeybindMap = {
  moveForward: 'KeyW',
  moveBack: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'Space',
  crouchSlide: 'KeyC',
  sprint: 'ShiftLeft',
  reload: 'KeyR',
  swapWeapon: 'KeyQ',
  melee: 'KeyV',
  lethal: 'KeyG',
  tactical: 'KeyE',
  killstreak: 'Digit4',
  inspect: 'KeyI',
  interact: 'KeyF',
  scoreboard: 'Tab',
};

export interface KeybindActionMeta {
  action: KeybindAction;
  label: string;
  category: 'Movement' | 'Combat' | 'Equipment & Tactical';
}

export const KEYBIND_ACTION_META: KeybindActionMeta[] = [
  { action: 'moveForward', label: 'Move Forward', category: 'Movement' },
  { action: 'moveBack', label: 'Move Backward', category: 'Movement' },
  { action: 'moveLeft', label: 'Strafe Left', category: 'Movement' },
  { action: 'moveRight', label: 'Strafe Right', category: 'Movement' },
  { action: 'jump', label: 'Jump', category: 'Movement' },
  { action: 'crouchSlide', label: 'Crouch / Tactical Slide', category: 'Movement' },
  { action: 'sprint', label: 'Sprint', category: 'Movement' },
  { action: 'reload', label: 'Reload Weapon', category: 'Combat' },
  { action: 'swapWeapon', label: 'Swap Weapon', category: 'Combat' },
  { action: 'melee', label: 'Quick Melee', category: 'Combat' },
  { action: 'inspect', label: 'Inspect Weapon', category: 'Combat' },
  { action: 'lethal', label: 'Lethal Equipment', category: 'Equipment & Tactical' },
  { action: 'tactical', label: 'Tactical Equipment', category: 'Equipment & Tactical' },
  { action: 'killstreak', label: 'Call Killstreak', category: 'Equipment & Tactical' },
  { action: 'interact', label: 'Interact / Plant / Defuse', category: 'Equipment & Tactical' },
  { action: 'scoreboard', label: 'Scoreboard', category: 'Equipment & Tactical' },
];

const SPECIAL_KEY_LABELS: Record<string, string> = {
  Space: 'SPACE',
  ShiftLeft: 'L-SHIFT',
  ShiftRight: 'R-SHIFT',
  ControlLeft: 'L-CTRL',
  ControlRight: 'R-CTRL',
  AltLeft: 'L-ALT',
  AltRight: 'R-ALT',
  Tab: 'TAB',
  CapsLock: 'CAPS',
  Enter: 'ENTER',
  Backspace: 'BKSP',
  Escape: 'ESC',
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Insert: 'INS',
  Delete: 'DEL',
  Home: 'HOME',
  End: 'END',
  PageUp: 'PGUP',
  PageDown: 'PGDN',
};

export function formatKeyCode(code: string): string {
  if (!code) return '---';
  if (SPECIAL_KEY_LABELS[code]) return SPECIAL_KEY_LABELS[code];
  if (code.startsWith('Key') && code.length === 4) return code.slice(3).toUpperCase();
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) return `NUM ${code.slice(6).toUpperCase()}`;
  if (/^F\d{1,2}$/.test(code)) return code.toUpperCase();
  return code.toUpperCase();
}

export function rebindKeyAction(
  current: KeybindMap,
  action: KeybindAction,
  newCode: string,
): { keybinds: KeybindMap; swappedWith: KeybindAction | null } {
  const cleaned = typeof newCode === 'string' ? newCode.trim() : '';
  if (!cleaned || cleaned === 'Escape') {
    return { keybinds: { ...current }, swappedWith: null };
  }

  const next: KeybindMap = { ...current };
  if (next[action] === cleaned) {
    return { keybinds: next, swappedWith: null };
  }

  let swappedWith: KeybindAction | null = null;
  for (const key of Object.keys(DEFAULT_KEYBINDS) as KeybindAction[]) {
    if (key !== action && next[key] === cleaned) {
      swappedWith = key;
      next[key] = current[action];
      break;
    }
  }
  next[action] = cleaned;
  return { keybinds: next, swappedWith };
}

export function sanitizeKeybinds(raw: unknown): KeybindMap {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const result: KeybindMap = { ...DEFAULT_KEYBINDS };
  for (const action of Object.keys(DEFAULT_KEYBINDS) as KeybindAction[]) {
    const val = src[action];
    if (typeof val === 'string' && val.trim().length > 0 && val.length <= 24 && val !== 'Escape') {
      result[action] = val.trim();
    }
  }
  return result;
}

export const DEFAULT_SETTINGS: GameSettings = {
  ...DEFAULT_GRAPHICS_SETTINGS,
  ...DEFAULT_AUDIO_SETTINGS,
  ...DEFAULT_MOUSE_SETTINGS,
  ...DEFAULT_CONTROLLER_SETTINGS,
  ...DEFAULT_GAMEPLAY_SETTINGS,
  keybinds: { ...DEFAULT_KEYBINDS },
};

export const DEFAULT_CAREER_STATS: CareerStats = {
  kills: 0,
  deaths: 0,
  assists: 0,
  headshots: 0,
  wins: 0,
  losses: 0,
  matchesPlayed: 0,
  shotsFired: 0,
  shotsHit: 0,
  timePlayedSec: 0,
  weaponKills: {},
  plants: 0,
  defuses: 0,
  captures: 0,
  multiKills: 0,
};

export const DEFAULT_CAREER_PROFILE: CareerProfile = {
  level: 1,
  xp: 0,
  totalXp: 0,
  prestige: 0,
  showPrestigeBadge: true,
  stats: { ...DEFAULT_CAREER_STATS, weaponKills: {} },
};

const VALID_OPTICS = new Set<OpticId>([
  'iron',
  'red_dot',
  'red_dot_2',
  'red_dot_3',
  'red_dot_4',
  'red_dot_5',
  'red_dot_6',
  'holo_1',
  'holo',
  'holo_3',
  'acog',
  'sniper_8x',
  'thermal',
]);
const VALID_BARRELS = new Set<BarrelId>(['standard', 'long_heavy', 'short_cqb', 'fluted_match']);
const VALID_MUZZLES = new Set<MuzzleId>(['standard', 'suppressor', 'compensator', 'flash_hider', 'heavy_brake']);
const VALID_GRIPS = new Set<GripId>(['none', 'angled', 'vertical', 'stubby', 'bipod']);
const VALID_MAGS = new Set<MagId>(['standard', 'extended', 'fast_mag', 'drum']);
const VALID_REAR_GRIPS = new Set<RearGripId>(['standard', 'stippled', 'rubberized', 'skeleton']);
const VALID_CAMOS = new Set<CamoId>([
  'factory',
  'bo1_gold',
  'dark_matter',
  'diamond_mastery',
  'dark_aether',
  'matte_obsidian',
  'desert_tan',
  'olive_drab',
  'arctic_slate',
  'crimson_tiger',
  'cobalt_hex',
  'gilded_brass',
]);
const VALID_PERK1 = new Set<Perk1Id>(['double_time', 'flak_jacket', 'scavenger', 'lightweight']);
const VALID_PERK2 = new Set<Perk2Id>(['sleight_of_hand', 'ghost', 'quickdraw', 'hardline']);
const VALID_PERK3 = new Set<Perk3Id>(['dead_silence', 'tac_mask', 'tracker', 'steady_aim']);
const VALID_LETHALS = new Set<LethalId>(['frag', 'semtex', 'thermite', 'c4']);
const VALID_TACTICALS = new Set<TacticalId>(['flashbang', 'stun', 'smoke', 'stim']);

const VALID_SHADOW_QUALITIES = new Set<ShadowQuality>(['off', 'medium', 'high', 'ultra']);
const VALID_AUDIO_MIX_PRESETS = new Set<AudioMixPreset>(['headphones', 'studio', 'boost_high', 'midnight']);
const VALID_RESPONSE_CURVES = new Set<ResponseCurve>(['linear', 'standard', 'dynamic']);
const VALID_CONTROLLER_LAYOUTS = new Set<ControllerLayout>(['default', 'tactical', 'bumper_jumper']);
const VALID_TOGGLE_MODES = new Set<InputToggleMode>(['hold', 'toggle']);

function clampNum(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function nonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function sanitizeAttachments(raw: unknown, isSecondary: boolean): WeaponAttachments {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    optic: VALID_OPTICS.has(src.optic as OpticId) ? (src.optic as OpticId) : isSecondary ? 'iron' : 'red_dot',
    barrel: VALID_BARRELS.has(src.barrel as BarrelId) ? (src.barrel as BarrelId) : 'standard',
    muzzle: VALID_MUZZLES.has(src.muzzle as MuzzleId) ? (src.muzzle as MuzzleId) : 'standard',
    grip: VALID_GRIPS.has(src.grip as GripId) ? (src.grip as GripId) : 'none',
    mag: VALID_MAGS.has(src.mag as MagId) ? (src.mag as MagId) : 'standard',
    rearGrip: VALID_REAR_GRIPS.has(src.rearGrip as RearGripId) ? (src.rearGrip as RearGripId) : 'standard',
    camo: VALID_CAMOS.has(src.camo as CamoId) ? (src.camo as CamoId) : 'factory',
  };
}

function sanitizeLoadout(raw: unknown, index: number): LoadoutSlot {
  const fallback = DEFAULT_LOADOUTS[index % DEFAULT_LOADOUTS.length] ?? DEFAULT_LOADOUTS[0];
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  const rawPrimaryId = typeof src.primaryId === 'string' ? src.primaryId : fallback.primaryId;
  const primaryId = WEAPON_BY_ID[rawPrimaryId] ? rawPrimaryId : 'ar_vx4';

  const rawSecondaryId = typeof src.secondaryId === 'string' ? src.secondaryId : fallback.secondaryId;
  const secondaryId = WEAPON_BY_ID[rawSecondaryId] ? rawSecondaryId : 'hg_jw3_combat';

  return {
    id: typeof src.id === 'string' && src.id.trim() ? src.id : `slot-${index + 1}`,
    name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 24) : fallback.name,
    operatorId: sanitizeOperatorId(src.operatorId ?? fallback.operatorId ?? DEFAULT_OPERATOR_ID),
    primaryId,
    primaryAttachments: sanitizeAttachments(src.primaryAttachments ?? fallback.primaryAttachments, false),
    secondaryId,
    secondaryAttachments: sanitizeAttachments(src.secondaryAttachments ?? fallback.secondaryAttachments, true),
    perk1: VALID_PERK1.has(src.perk1 as Perk1Id) ? (src.perk1 as Perk1Id) : fallback.perk1,
    perk2: VALID_PERK2.has(src.perk2 as Perk2Id) ? (src.perk2 as Perk2Id) : fallback.perk2,
    perk3: VALID_PERK3.has(src.perk3 as Perk3Id) ? (src.perk3 as Perk3Id) : fallback.perk3,
    lethal: VALID_LETHALS.has(src.lethal as LethalId) ? (src.lethal as LethalId) : fallback.lethal,
    tactical: VALID_TACTICALS.has(src.tactical as TacticalId) ? (src.tactical as TacticalId) : fallback.tactical,
  };
}

function cloneDefaultLoadouts(): LoadoutSlot[] {
  return DEFAULT_LOADOUTS.map((slot, idx) => sanitizeLoadout(slot, idx));
}

export function loadLoadouts(): LoadoutSlot[] {
  try {
    const raw = localStorage.getItem(LOADOUTS_KEY);
    if (!raw) return cloneDefaultLoadouts();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length >= 5) {
      return parsed.slice(0, 10).map((slot, idx) => sanitizeLoadout(slot, idx));
    }
  } catch {
    // ignore corrupted local storage
  }
  return cloneDefaultLoadouts();
}

export function saveLoadouts(loadouts: LoadoutSlot[]): void {
  try {
    localStorage.setItem(LOADOUTS_KEY, JSON.stringify(loadouts));
  } catch {
    // ignore quota errors
  }
}

export function loadActiveLoadoutIndex(): number {
  try {
    const raw = localStorage.getItem(ACTIVE_LOADOUT_KEY);
    const num = Number(raw);
    if (Number.isInteger(num) && num >= 0 && num < 10) return num;
  } catch {
    // ignore
  }
  return 0;
}

export function saveActiveLoadoutIndex(idx: number): void {
  try {
    localStorage.setItem(ACTIVE_LOADOUT_KEY, String(idx));
  } catch {
    // ignore
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_KEYBINDS } };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_KEYBINDS } };
    }

    const shadowQuality: ShadowQuality = VALID_SHADOW_QUALITIES.has(parsed.shadowQuality as ShadowQuality)
      ? (parsed.shadowQuality as ShadowQuality)
      : parsed.shadows === false
      ? 'off'
      : DEFAULT_GRAPHICS_SETTINGS.shadowQuality;

    const legacyMouse = clampNum(parsed.mouseSensitivity, DEFAULT_MOUSE_SETTINGS.mouseSensitivity, 0.2, 4.0);
    const mouseSensX = clampNum(parsed.mouseSensX, legacyMouse, 0.2, 4.0);
    const mouseSensY = clampNum(parsed.mouseSensY, legacyMouse, 0.2, 4.0);

    const legacyAds = clampNum(parsed.adsSensitivity, DEFAULT_MOUSE_SETTINGS.adsSensitivity, 0.2, 2.0);
    const adsSensLowZoom = clampNum(
      parsed.adsSensLowZoom,
      typeof parsed.adsSensitivity === 'number' ? legacyAds : DEFAULT_MOUSE_SETTINGS.adsSensLowZoom,
      0.2,
      2.0,
    );
    const adsSensHighZoom = clampNum(parsed.adsSensHighZoom, DEFAULT_MOUSE_SETTINGS.adsSensHighZoom, 0.2, 2.0);

    return {
      // Graphics
      resolutionScale: clampNum(parsed.resolutionScale, DEFAULT_GRAPHICS_SETTINGS.resolutionScale, 0.5, 2.0),
      shadowQuality,
      shadows: shadowQuality !== 'off',
      dynamicLighting: typeof parsed.dynamicLighting === 'boolean' ? parsed.dynamicLighting : DEFAULT_GRAPHICS_SETTINGS.dynamicLighting,
      fogParticles: typeof parsed.fogParticles === 'boolean' ? parsed.fogParticles : DEFAULT_GRAPHICS_SETTINGS.fogParticles,
      fov: Math.round(clampNum(parsed.fov, DEFAULT_GRAPHICS_SETTINGS.fov, 70, 110)),
      antialias: typeof parsed.antialias === 'boolean' ? parsed.antialias : DEFAULT_GRAPHICS_SETTINGS.antialias,
      fpsCap: nonNegInt(parsed.fpsCap, DEFAULT_GRAPHICS_SETTINGS.fpsCap),
      // Audio
      masterVolume: clampNum(parsed.masterVolume, DEFAULT_AUDIO_SETTINGS.masterVolume, 0, 1),
      sfxVolume: clampNum(parsed.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume, 0, 1),
      footstepsVolume: clampNum(parsed.footstepsVolume, DEFAULT_AUDIO_SETTINGS.footstepsVolume, 0, 1),
      announcerVolume: clampNum(parsed.announcerVolume, DEFAULT_AUDIO_SETTINGS.announcerVolume, 0, 1),
      uiVolume: clampNum(parsed.uiVolume, DEFAULT_AUDIO_SETTINGS.uiVolume, 0, 1),
      musicVolume: clampNum(parsed.musicVolume, DEFAULT_AUDIO_SETTINGS.musicVolume, 0, 1),
      audioMixPreset: VALID_AUDIO_MIX_PRESETS.has(parsed.audioMixPreset as AudioMixPreset)
        ? (parsed.audioMixPreset as AudioMixPreset)
        : DEFAULT_AUDIO_SETTINGS.audioMixPreset,
      muteAll: typeof parsed.muteAll === 'boolean' ? parsed.muteAll : DEFAULT_AUDIO_SETTINGS.muteAll,
      audioOutputDeviceId:
        typeof parsed.audioOutputDeviceId === 'string' ? parsed.audioOutputDeviceId : '',
      // Mouse / Aim
      mouseSensitivity: legacyMouse,
      mouseSensX,
      mouseSensY,
      adsSensitivity: legacyAds,
      adsSensLowZoom,
      adsSensHighZoom,
      invertY: typeof parsed.invertY === 'boolean' ? parsed.invertY : DEFAULT_MOUSE_SETTINGS.invertY,
      adsMode: VALID_TOGGLE_MODES.has(parsed.adsMode as InputToggleMode)
        ? (parsed.adsMode as InputToggleMode)
        : DEFAULT_MOUSE_SETTINGS.adsMode,
      sprintMode: VALID_TOGGLE_MODES.has(parsed.sprintMode as InputToggleMode)
        ? (parsed.sprintMode as InputToggleMode)
        : DEFAULT_MOUSE_SETTINGS.sprintMode,
      crouchMode: VALID_TOGGLE_MODES.has(parsed.crouchMode as InputToggleMode)
        ? (parsed.crouchMode as InputToggleMode)
        : DEFAULT_MOUSE_SETTINGS.crouchMode,
      // Controller
      controllerSensX: clampNum(parsed.controllerSensX, DEFAULT_CONTROLLER_SETTINGS.controllerSensX, 0.2, 4.0),
      controllerSensY: clampNum(parsed.controllerSensY, DEFAULT_CONTROLLER_SETTINGS.controllerSensY, 0.2, 4.0),
      controllerAdsMult: clampNum(parsed.controllerAdsMult, DEFAULT_CONTROLLER_SETTINGS.controllerAdsMult, 0.2, 1.5),
      controllerCurve: VALID_RESPONSE_CURVES.has(parsed.controllerCurve as ResponseCurve)
        ? (parsed.controllerCurve as ResponseCurve)
        : DEFAULT_CONTROLLER_SETTINGS.controllerCurve,
      controllerDeadzoneLeft: clampNum(parsed.controllerDeadzoneLeft, DEFAULT_CONTROLLER_SETTINGS.controllerDeadzoneLeft, 0.02, 0.35),
      controllerDeadzoneRight: clampNum(parsed.controllerDeadzoneRight, DEFAULT_CONTROLLER_SETTINGS.controllerDeadzoneRight, 0.02, 0.35),
      controllerAimAssist:
        typeof parsed.controllerAimAssist === 'boolean' ? parsed.controllerAimAssist : DEFAULT_CONTROLLER_SETTINGS.controllerAimAssist,
      controllerAimAssistStrength: clampNum(
        parsed.controllerAimAssistStrength,
        DEFAULT_CONTROLLER_SETTINGS.controllerAimAssistStrength,
        0,
        1,
      ),
      controllerVibration:
        typeof parsed.controllerVibration === 'boolean' ? parsed.controllerVibration : DEFAULT_CONTROLLER_SETTINGS.controllerVibration,
      controllerLayout: VALID_CONTROLLER_LAYOUTS.has(parsed.controllerLayout as ControllerLayout)
        ? (parsed.controllerLayout as ControllerLayout)
        : DEFAULT_CONTROLLER_SETTINGS.controllerLayout,
      controllerInvertY:
        typeof parsed.controllerInvertY === 'boolean' ? parsed.controllerInvertY : DEFAULT_CONTROLLER_SETTINGS.controllerInvertY,
      // Gameplay
      showHitMarkers: typeof parsed.showHitMarkers === 'boolean' ? parsed.showHitMarkers : DEFAULT_GAMEPLAY_SETTINGS.showHitMarkers,
      showKillFeed: typeof parsed.showKillFeed === 'boolean' ? parsed.showKillFeed : DEFAULT_GAMEPLAY_SETTINGS.showKillFeed,
      dynamicCrosshair: typeof parsed.dynamicCrosshair === 'boolean' ? parsed.dynamicCrosshair : DEFAULT_GAMEPLAY_SETTINGS.dynamicCrosshair,
      screenShakeScale: clampNum(parsed.screenShakeScale, DEFAULT_GAMEPLAY_SETTINGS.screenShakeScale, 0, 1),
      showPrestigeBadge:
        typeof parsed.showPrestigeBadge === 'boolean' ? parsed.showPrestigeBadge : DEFAULT_GAMEPLAY_SETTINGS.showPrestigeBadge,
      botDifficulty:
        parsed.botDifficulty === 'recruit' ||
        parsed.botDifficulty === 'regular' ||
        parsed.botDifficulty === 'hardened' ||
        parsed.botDifficulty === 'veteran'
          ? parsed.botDifficulty
          : DEFAULT_GAMEPLAY_SETTINGS.botDifficulty,
      keybinds: sanitizeKeybinds(parsed.keybinds),
    };
  } catch {
    return { ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_KEYBINDS } };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    const normalized: GameSettings = {
      ...settings,
      shadows: settings.shadowQuality !== 'off',
      keybinds: sanitizeKeybinds(settings.keybinds),
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalized));
  } catch {
    // ignore
  }
}

export function loadCallsign(): string {
  try {
    const saved = localStorage.getItem(CALLSIGN_KEY);
    if (saved && saved.trim().length > 0) return saved.trim().slice(0, 16);
  } catch {
    // ignore
  }
  return `OP-${Math.floor(100 + Math.random() * 900)}`;
}

export function saveCallsign(name: string): void {
  try {
    localStorage.setItem(CALLSIGN_KEY, name.trim().slice(0, 16));
  } catch {
    // ignore
  }
}

function cloneDefaultCareerProfile(): CareerProfile {
  return {
    ...DEFAULT_CAREER_PROFILE,
    stats: { ...DEFAULT_CAREER_STATS, weaponKills: {} },
  };
}

export function loadCareerProfile(): CareerProfile {
  try {
    const raw = localStorage.getItem(CAREER_PROFILE_KEY);
    if (!raw) return cloneDefaultCareerProfile();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return cloneDefaultCareerProfile();

    const rawStats = parsed.stats && typeof parsed.stats === 'object' ? (parsed.stats as Record<string, unknown>) : {};
    const weaponKills: Record<string, number> = {};
    if (rawStats.weaponKills && typeof rawStats.weaponKills === 'object') {
      for (const [k, v] of Object.entries(rawStats.weaponKills as Record<string, unknown>)) {
        const count = nonNegInt(v, 0);
        if (count > 0) weaponKills[k] = count;
      }
    }

    return {
      level: Math.max(1, Math.min(55, nonNegInt(parsed.level, 1))),
      xp: nonNegInt(parsed.xp, 0),
      totalXp: nonNegInt(parsed.totalXp, 0),
      prestige: Math.max(0, Math.min(10, nonNegInt(parsed.prestige, 0))),
      showPrestigeBadge: typeof parsed.showPrestigeBadge === 'boolean' ? parsed.showPrestigeBadge : true,
      stats: {
        kills: nonNegInt(rawStats.kills, 0),
        deaths: nonNegInt(rawStats.deaths, 0),
        assists: nonNegInt(rawStats.assists, 0),
        headshots: nonNegInt(rawStats.headshots, 0),
        wins: nonNegInt(rawStats.wins, 0),
        losses: nonNegInt(rawStats.losses, 0),
        matchesPlayed: nonNegInt(rawStats.matchesPlayed, 0),
        shotsFired: nonNegInt(rawStats.shotsFired, 0),
        shotsHit: nonNegInt(rawStats.shotsHit, 0),
        timePlayedSec: nonNegInt(rawStats.timePlayedSec, 0),
        weaponKills,
        plants: nonNegInt(rawStats.plants, 0),
        defuses: nonNegInt(rawStats.defuses, 0),
        captures: nonNegInt(rawStats.captures, 0),
        multiKills: nonNegInt(rawStats.multiKills, 0),
      },
    };
  } catch {
    return cloneDefaultCareerProfile();
  }
}

export function saveCareerProfile(profile: CareerProfile): void {
  try {
    localStorage.setItem(CAREER_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadUnlockAllPrivate(): boolean {
  try {
    return localStorage.getItem(UNLOCK_ALL_PRIVATE_KEY) === 'true';
  } catch {
    return false;
  }
}

const CAMPAIGN_KEY = 'vanguard_zero_campaign_v1';

export function saveUnlockAllPrivate(v: boolean): void {
  try {
    localStorage.setItem(UNLOCK_ALL_PRIVATE_KEY, v ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function createDefaultCampaignSave(): CampaignSaveData {
  return {
    unlockedMissionIndex: 0,
    unlockAllMissions: false,
    missions: {},
  };
}

export function loadCampaignProgress(): CampaignSaveData {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return createDefaultCampaignSave();
    const parsed = JSON.parse(raw) as Partial<CampaignSaveData>;
    const missions: CampaignSaveData['missions'] = {};
    if (parsed.missions && typeof parsed.missions === 'object') {
      for (const [id, entry] of Object.entries(parsed.missions)) {
        if (!entry || typeof entry !== 'object') continue;
        const starsRaw = Math.floor(Number(entry.stars) || 0);
        const stars = Math.max(0, Math.min(3, starsRaw)) as 0 | 1 | 2 | 3;
        missions[id] = {
          completed: Boolean(entry.completed),
          stars,
          bestTimeSec:
            typeof entry.bestTimeSec === 'number' && Number.isFinite(entry.bestTimeSec) && entry.bestTimeSec > 0
              ? entry.bestTimeSec
              : null,
        };
      }
    }
    return {
      unlockedMissionIndex: Math.max(
        0,
        Math.min(CAMPAIGN_MISSIONS.length-1, Math.floor(Number(parsed.unlockedMissionIndex) || 0)),
        missions.m10_iron_veil_finale?.completed ? 10 : 0,
      ),
      unlockAllMissions: Boolean(parsed.unlockAllMissions),
      missions,
    };
  } catch {
    return createDefaultCampaignSave();
  }
}

export function saveCampaignProgress(data: CampaignSaveData): void {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function recordCampaignMissionComplete(
  prev: CampaignSaveData,
  missionId: string,
  missionNumber: number,
  stars: 1 | 2 | 3,
  clearTimeSec: number,
): CampaignSaveData {
  const existing = prev.missions[missionId];
  const bestStars = Math.max(existing?.stars ?? 0, stars) as 0 | 1 | 2 | 3;
  const bestTimeSec =
    existing?.bestTimeSec != null
      ? Math.min(existing.bestTimeSec, clearTimeSec)
      : clearTimeSec;
  const nextUnlocked = Math.min(CAMPAIGN_MISSIONS.length-1, Math.max(prev.unlockedMissionIndex, missionNumber));
  const next: CampaignSaveData = {
    ...prev,
    unlockedMissionIndex: nextUnlocked,
    missions: {
      ...prev.missions,
      [missionId]: {
        completed: true,
        stars: bestStars,
        bestTimeSec,
      },
    },
  };
  saveCampaignProgress(next);
  return next;
}
