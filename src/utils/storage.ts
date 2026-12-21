import { DEFAULT_LOADOUTS } from '../data/weapons';
import { GameSettings, LoadoutSlot } from '../types/game';

const LOADOUTS_KEY = 'vanguard_zero_loadouts_v1';
const ACTIVE_LOADOUT_KEY = 'vanguard_zero_active_loadout_v1';
const SETTINGS_KEY = 'vanguard_zero_settings_v1';
const CALLSIGN_KEY = 'vanguard_zero_callsign_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  resolutionScale: 1.0,
  shadows: true,
  fov: 90,
  antialias: true,
  fpsCap: 0,
  masterVolume: 0.75,
  sfxVolume: 0.85,
  announcerVolume: 0.8,
  footstepsVolume: 0.75,
  mouseSensitivity: 1.0,
  adsSensitivity: 0.65,
  invertY: false,
};

export function loadLoadouts(): LoadoutSlot[] {
  try {
    const raw = localStorage.getItem(LOADOUTS_KEY);
    if (!raw) return DEFAULT_LOADOUTS.map((l) => ({ ...l }));
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length >= 5) {
      return parsed;
    }
  } catch {
    // ignore corrupted local storage
  }
  return DEFAULT_LOADOUTS.map((l) => ({ ...l }));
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
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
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
