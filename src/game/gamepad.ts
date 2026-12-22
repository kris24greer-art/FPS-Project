import { ControllerLayout, GameSettings, InputDeviceKind, ResponseCurve, Vec3 } from '../types/game';

export type GamepadActionKey =
  | 'fire'
  | 'ads'
  | 'jump'
  | 'crouch'
  | 'reload'
  | 'swap'
  | 'tactical'
  | 'lethal'
  | 'sprint'
  | 'melee'
  | 'pause'
  | 'scoreboard';

export interface GamepadActionState {
  connected: boolean;
  deviceKind: InputDeviceKind;
  controllerName: string;
  moveX: number;
  moveY: number;
  lookX: number;
  lookY: number;
  fire: boolean;
  ads: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  crouchPressed: boolean;
  reloadHeld: boolean;
  reloadPressed: boolean;
  swapPressed: boolean;
  tacticalPressed: boolean;
  lethalPressed: boolean;
  sprintPressed: boolean;
  sprintHeld: boolean;
  meleePressed: boolean;
  pausePressed: boolean;
  scoreboardHeld: boolean;
  dpadLeftHeld: boolean;
  dpadRightPressed: boolean;
}

export interface AimAssistTarget {
  x: number;
  y: number; // torso center Y (e.g., actor.y + 1.15)
  z: number;
}

export interface AimAssistParams {
  eyePos: Vec3;
  playerYaw: number;
  playerPitch: number;
  targets: AimAssistTarget[];
  isAds: boolean;
  isMovingOrAiming: boolean;
  strength: number; // 0..1
  dt: number;
  maxRange?: number;
  coneRad?: number;
}

export interface AimAssistResult {
  yawDelta: number;
  pitchDelta: number;
  slowdownFactor: number; // 0.45..1.0 multiplier applied to look sensitivity
  locked: boolean;
}

export interface ControllerConnectionStatus {
  connected: boolean;
  deviceKind: InputDeviceKind;
  controllerName: string;
}

export interface ControllerBindingSummary {
  action: GamepadActionKey;
  label: string;
  glyph: string;
}

interface ButtonIndexMap {
  fire: number;
  ads: number;
  jump: number;
  crouch: number;
  reload: number;
  swap: number;
  tactical: number;
  lethal: number;
  sprint: number;
  melee: number;
  pause: number;
  scoreboard: number;
}

const DEFAULT_BUTTON_MAP: ButtonIndexMap = {
  fire: 7, // RT / R2
  ads: 6, // LT / L2
  jump: 0, // A / Cross
  crouch: 1, // B / Circle
  reload: 2, // X / Square
  swap: 3, // Y / Triangle
  tactical: 4, // LB / L1
  lethal: 5, // RB / R1
  sprint: 10, // L3
  melee: 11, // R3
  pause: 9, // Menu / Options
  scoreboard: 8, // View / Share
};

const TACTICAL_BUTTON_MAP: ButtonIndexMap = {
  ...DEFAULT_BUTTON_MAP,
  crouch: 11, // R3
  melee: 1, // B / Circle
};

const BUMPER_JUMPER_BUTTON_MAP: ButtonIndexMap = {
  ...DEFAULT_BUTTON_MAP,
  jump: 4, // LB / L1
  tactical: 0, // A / Cross
};

function getButtonMap(layout: ControllerLayout): ButtonIndexMap {
  if (layout === 'tactical') return TACTICAL_BUTTON_MAP;
  if (layout === 'bumper_jumper') return BUMPER_JUMPER_BUTTON_MAP;
  return DEFAULT_BUTTON_MAP;
}

export function detectGamepadKind(id: string): InputDeviceKind {
  if (/playstation|dualsense|dualshock|sony|054c/i.test(id)) {
    return 'playstation';
  }
  if (/xbox|xinput|microsoft|045e|02ea|028e|0b12/i.test(id)) {
    return 'xbox';
  }
  // DualShock 4 / DualSense over Bluetooth sometimes reports only "Wireless Controller"
  if (/^\s*wireless controller\b/i.test(id)) {
    return 'playstation';
  }
  return 'generic';
}

/**
 * Maps a raw stick axis [-1, 1] through a deadzone and response curve while
 * preserving sign and guaranteeing strict monotonicity and [-1, 1] bounds.
 * - 'linear': t
 * - 'standard': t^1.8 (precision near center, fast turn at outer rim)
 * - 'dynamic': reverse S-curve (snappy micro-adjust, controlled mid, rapid edge turn)
 */
export function applyResponseCurve(raw: number, deadzone: number, curve: ResponseCurve): number {
  if (!Number.isFinite(raw)) return 0;
  const clampedRaw = Math.max(-1, Math.min(1, raw));
  const dz = Math.max(0, Math.min(0.95, Number.isFinite(deadzone) ? deadzone : 0.1));
  const sign = clampedRaw < 0 ? -1 : 1;
  const mag = Math.abs(clampedRaw);

  if (mag <= dz) return 0;

  const t = Math.max(0, Math.min(1, (mag - dz) / (1 - dz)));
  let shaped: number;

  switch (curve) {
    case 'standard':
      shaped = Math.pow(t, 1.8);
      break;
    case 'dynamic':
      // Smooth C^inf strictly monotonic reverse S-curve:
      // f'(t) = 1 + 0.65 * cos(2*pi*t) >= 0.35 > 0 everywhere on [0, 1],
      // f(0) = 0, f(0.5) = 0.5, f(1) = 1.
      shaped = t + (0.65 * Math.sin(2 * Math.PI * t)) / (2 * Math.PI);
      break;
    case 'linear':
    default:
      shaped = t;
      break;
  }

  return sign * Math.max(0, Math.min(1, shaped));
}

function applyRadialStick(
  rawX: number,
  rawY: number,
  deadzone: number,
  curve: ResponseCurve,
): { x: number; y: number } {
  const mag = Math.hypot(rawX, rawY);
  if (mag <= 1e-6) return { x: 0, y: 0 };
  const clampedMag = Math.min(1, mag);
  const curvedMag = applyResponseCurve(clampedMag, deadzone, curve);
  if (curvedMag <= 0) return { x: 0, y: 0 };
  const scale = curvedMag / mag;
  return {
    x: Math.max(-1, Math.min(1, rawX * scale)),
    y: Math.max(-1, Math.min(1, rawY * scale)),
  };
}

function wrapAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const KBM_GLYPHS: Record<GamepadActionKey, string> = {
  fire: 'LMB',
  ads: 'RMB',
  jump: 'SPACE',
  crouch: 'C',
  reload: 'R',
  swap: '1/2',
  tactical: 'E',
  lethal: 'Q',
  sprint: 'SHIFT',
  melee: 'V',
  pause: 'ESC',
  scoreboard: 'TAB',
};

const XBOX_BASE_GLYPHS: Record<GamepadActionKey, string> = {
  fire: 'RT',
  ads: 'LT',
  jump: 'A',
  crouch: 'B',
  reload: 'X',
  swap: 'Y',
  tactical: 'LB',
  lethal: 'RB',
  sprint: 'LS',
  melee: 'RS',
  pause: 'MENU',
  scoreboard: 'VIEW',
};

const PS_BASE_GLYPHS: Record<GamepadActionKey, string> = {
  fire: 'R2',
  ads: 'L2',
  jump: '✕',
  crouch: '○',
  reload: '□',
  swap: '△',
  tactical: 'L1',
  lethal: 'R1',
  sprint: 'L3',
  melee: 'R3',
  pause: 'OPTIONS',
  scoreboard: 'SHARE',
};

export function getActionGlyph(
  action: GamepadActionKey,
  device: InputDeviceKind,
  layout: ControllerLayout,
): string {
  if (device === 'kbm') {
    return KBM_GLYPHS[action];
  }

  const base = device === 'playstation' ? PS_BASE_GLYPHS : XBOX_BASE_GLYPHS;
  if (layout === 'tactical') {
    if (action === 'crouch') return base.melee;
    if (action === 'melee') return base.crouch;
  } else if (layout === 'bumper_jumper') {
    if (action === 'jump') return base.tactical;
    if (action === 'tactical') return base.jump;
  }

  return base[action];
}

const ACTION_LABELS: { action: GamepadActionKey; label: string }[] = [
  { action: 'fire', label: 'Fire' },
  { action: 'ads', label: 'Aim Down Sights' },
  { action: 'jump', label: 'Jump' },
  { action: 'crouch', label: 'Crouch / Slide' },
  { action: 'reload', label: 'Reload / Interact' },
  { action: 'swap', label: 'Swap Weapon' },
  { action: 'tactical', label: 'Tactical' },
  { action: 'lethal', label: 'Lethal' },
  { action: 'sprint', label: 'Sprint' },
  { action: 'melee', label: 'Quick Melee' },
  { action: 'pause', label: 'Pause Menu' },
  { action: 'scoreboard', label: 'Scoreboard' },
];

export function getControllerLayoutBindings(
  layout: ControllerLayout,
  device: InputDeviceKind = 'xbox',
): ControllerBindingSummary[] {
  const effectiveDevice: InputDeviceKind = device === 'kbm' ? 'xbox' : device;
  return ACTION_LABELS.map(({ action, label }) => ({
    action,
    label,
    glyph: getActionGlyph(action, effectiveDevice, layout),
  }));
}

/**
 * Pure controller-only aim assist helper matching Vanguard Zero's YXZ Three.js camera convention:
 * forward vector = (-sin(yaw)*cos(pitch), sin(pitch), -cos(yaw)*cos(pitch)).
 * Returns per-frame rotational pull deltas and reticle slowdown multiplier.
 */
export function computeAimAssistDelta(params: AimAssistParams): AimAssistResult {
  const strength = Math.max(0, Math.min(1, params.strength));
  if (strength <= 0.001 || params.targets.length === 0 || params.dt <= 0) {
    return { yawDelta: 0, pitchDelta: 0, slowdownFactor: 1, locked: false };
  }

  const maxRange = params.maxRange ?? 55;
  const baseCone = params.coneRad ?? (params.isAds ? 0.27 : 0.22);

  let bestYawErr = 0;
  let bestPitchErr = 0;
  let bestAngDist = Infinity;
  let bestRangeDist = Infinity;

  for (let i = 0; i < params.targets.length; i++) {
    const t = params.targets[i];
    const dx = t.x - params.eyePos.x;
    const dy = t.y - params.eyePos.y;
    const dz = t.z - params.eyePos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.75 || dist > maxRange) continue;

    const horiz = Math.hypot(dx, dz);
    if (horiz < 1e-4) continue;

    const targetYaw = Math.atan2(-dx, -dz);
    const targetPitch = Math.atan2(dy, horiz);

    const yawErr = wrapAngleRad(targetYaw - params.playerYaw);
    const pitchErr = targetPitch - params.playerPitch;
    const angDist = Math.hypot(yawErr, pitchErr);

    if (angDist <= baseCone && angDist < bestAngDist) {
      bestAngDist = angDist;
      bestYawErr = yawErr;
      bestPitchErr = pitchErr;
      bestRangeDist = dist;
    }
  }

  if (!Number.isFinite(bestAngDist)) {
    return { yawDelta: 0, pitchDelta: 0, slowdownFactor: 1, locked: false };
  }

  const closeness = Math.max(0, 1 - bestAngDist / baseCone);
  const rangeWeight = Math.max(0.35, 1 - Math.max(0, bestRangeDist - 12) / Math.max(1, maxRange));

  // Strong reticle slowdown smoothly reduces stick turn speed near targets
  const maxSlowdown = params.isAds ? 0.58 : 0.45;
  const slowdownFactor = Math.max(0.32, 1 - maxSlowdown * strength * (0.35 + 0.65 * closeness) * rangeWeight);

  // Rotational aim assist engages when moving, aiming, or holding ADS
  if (!params.isMovingOrAiming && !params.isAds) {
    return { yawDelta: 0, pitchDelta: 0, slowdownFactor, locked: true };
  }

  const pullRate = (params.isAds ? 7.6 : 5.4) * strength * (0.45 + 0.55 * closeness) * rangeWeight;
  const stepFrac = Math.min(0.42, pullRate * Math.min(params.dt, 0.05));

  return {
    yawDelta: bestYawErr * stepFrac,
    pitchDelta: bestPitchErr * stepFrac * 0.85,
    slowdownFactor,
    locked: true,
  };
}

function createDisconnectedState(): GamepadActionState {
  return {
    connected: false,
    deviceKind: 'kbm',
    controllerName: '',
    moveX: 0,
    moveY: 0,
    lookX: 0,
    lookY: 0,
    fire: false,
    ads: false,
    jumpPressed: false,
    jumpHeld: false,
    crouchPressed: false,
    reloadHeld: false,
    reloadPressed: false,
    swapPressed: false,
    tacticalPressed: false,
    lethalPressed: false,
    sprintPressed: false,
    sprintHeld: false,
    meleePressed: false,
    pausePressed: false,
    scoreboardHeld: false,
    dpadLeftHeld: false,
    dpadRightPressed: false,
  };
}

export class GamepadManager {
  private prevButtons: boolean[] = new Array(20).fill(false);
  private activeGamepadIndex: number | null = null;

  constructor() {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('gamepadconnected', (e: Event) => {
        const gpEvent = e as GamepadEvent;
        if (gpEvent.gamepad && gpEvent.gamepad.buttons.length >= 8) {
          this.activeGamepadIndex = gpEvent.gamepad.index;
        }
      });
      window.addEventListener('gamepaddisconnected', (e: Event) => {
        const gpEvent = e as GamepadEvent;
        if (gpEvent.gamepad && this.activeGamepadIndex === gpEvent.gamepad.index) {
          this.activeGamepadIndex = null;
          this.prevButtons.fill(false);
        }
      });
    }
  }

  private hasRawActivity(gp: Gamepad): boolean {
    for (let i = 0; i < Math.min(4, gp.axes.length); i++) {
      if (Math.abs(gp.axes[i] ?? 0) > 0.18) return true;
    }
    for (let i = 0; i < Math.min(18, gp.buttons.length); i++) {
      const b = gp.buttons[i];
      if (b && (b.pressed || b.value > 0.2)) return true;
    }
    return false;
  }

  private getActiveGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return null;
    }
    let pads: (Gamepad | null)[];
    try {
      pads = Array.from(navigator.getGamepads() ?? []);
    } catch {
      return null;
    }

    // 1. Always prefer whichever connected gamepad currently has real stick/button activity
    //    (prevents locking onto a phantom HID / gyro / virtual device sitting in slot 0!)
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (gp && gp.connected && gp.buttons.length >= 6 && this.hasRawActivity(gp)) {
        if (this.activeGamepadIndex !== i) {
          this.activeGamepadIndex = i;
          this.prevButtons.fill(false);
        }
        return gp;
      }
    }

    // 2. Keep current active pad if still connected
    if (this.activeGamepadIndex !== null) {
      const current = pads[this.activeGamepadIndex];
      if (current && current.connected) {
        return current;
      }
      this.activeGamepadIndex = null;
    }

    // 3. Prefer a 'standard' mapped controller with >= 10 buttons
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (gp && gp.connected && gp.mapping === 'standard' && gp.buttons.length >= 10) {
        this.activeGamepadIndex = i;
        return gp;
      }
    }

    // 4. Fallback to any connected gamepad with buttons
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (gp && gp.connected && gp.buttons.length >= 4) {
        this.activeGamepadIndex = i;
        return gp;
      }
    }
    return null;
  }

  private readButton(gp: Gamepad, index: number, analogThreshold = 0.25): boolean {
    const btn = gp.buttons[index];
    if (!btn) return false;
    return btn.pressed || btn.value >= analogThreshold;
  }

  public getConnectionStatus(): ControllerConnectionStatus {
    const gp = this.getActiveGamepad();
    if (!gp) {
      return { connected: false, deviceKind: 'kbm', controllerName: '' };
    }
    return {
      connected: true,
      deviceKind: detectGamepadKind(gp.id || ''),
      controllerName: gp.id || 'Controller',
    };
  }

  public getRawDiagnostics(): {
    connected: boolean;
    id: string;
    mapping: string;
    axes: number[];
    pressedButtons: number[];
    ltValue: number;
    rtValue: number;
  } {
    const gp = this.getActiveGamepad();
    if (!gp) {
      return { connected: false, id: '', mapping: '', axes: [], pressedButtons: [], ltValue: 0, rtValue: 0 };
    }
    const pressedButtons: number[] = [];
    for (let i = 0; i < gp.buttons.length; i++) {
      const b = gp.buttons[i];
      if (b && (b.pressed || b.value > 0.12)) pressedButtons.push(i);
    }
    return {
      connected: true,
      id: gp.id || 'Controller',
      mapping: gp.mapping || 'non-standard',
      axes: Array.from(gp.axes).map((a) => Number((a ?? 0).toFixed(2))),
      pressedButtons,
      ltValue: Number((gp.buttons[6]?.value ?? 0).toFixed(2)),
      rtValue: Number((gp.buttons[7]?.value ?? 0).toFixed(2)),
    };
  }

  public poll(settings?: Partial<GameSettings>): GamepadActionState {
    const gp = this.getActiveGamepad();
    if (!gp) {
      this.prevButtons.fill(false);
      return createDisconnectedState();
    }

    const deviceKind = detectGamepadKind(gp.id || '');
    const layout: ControllerLayout = settings?.controllerLayout ?? 'default';
    const curve: ResponseCurve = settings?.controllerCurve ?? 'standard';
    const dzLeft = settings?.controllerDeadzoneLeft ?? 0.12;
    const dzRight = settings?.controllerDeadzoneRight ?? 0.1;

    const leftStick = applyRadialStick(gp.axes[0] ?? 0, gp.axes[1] ?? 0, dzLeft, 'linear');

    // Standard right stick is axes[2], axes[3].
    // Non-standard DualSense/DS4 over Bluetooth on macOS/Linux often maps right stick to axes[2], axes[5]
    // while axes[3]/axes[4] are L2/R2 resting near -1.0.
    let rx = gp.axes[2] ?? 0;
    let ry = gp.axes[3] ?? 0;
    let nonStdLtAxis: number | null = null;
    let nonStdRtAxis: number | null = null;

    if (gp.mapping !== 'standard' && gp.axes.length >= 6) {
      const a3 = gp.axes[3] ?? 0;
      const a4 = gp.axes[4] ?? 0;
      const a5 = gp.axes[5] ?? 0;
      // DualSense/DS4 non-standard: a3 & a4 are triggers (often resting at -1), a2 & a5 are right stick
      if (deviceKind === 'playstation' && (a3 < -0.75 || a4 < -0.75) && Math.abs(a5) < 0.75) {
        ry = a5;
        nonStdLtAxis = a3;
        nonStdRtAxis = a4;
      } else {
        // Generic / Xbox non-standard: a4 & a5 are triggers (resting at -1)
        if (a4 < -0.5 || a4 > 0.25) nonStdLtAxis = a4;
        if (a5 < -0.5 || a5 > 0.25) nonStdRtAxis = a5;
      }
    }

    const rightStick = applyRadialStick(rx, ry, dzRight, curve);

    const map = getButtonMap(layout);
    const currButtons: boolean[] = new Array(20).fill(false);
    for (let i = 0; i < Math.min(20, gp.buttons.length); i++) {
      const isTrigger = i === 6 || i === 7;
      currButtons[i] = this.readButton(gp, i, isTrigger ? 0.1 : 0.4);
    }

    // Apply non-standard analog trigger axes only when clearly pulled past -0.45 (and not stuck at 0 resting)
    if (nonStdLtAxis !== null && nonStdLtAxis > -0.45 && Math.abs(nonStdLtAxis) > 0.05) {
      currButtons[6] = true;
    }
    if (nonStdRtAxis !== null && nonStdRtAxis > -0.45 && Math.abs(nonStdRtAxis) > 0.05) {
      currButtons[7] = true;
    }

    const isHeld = (idx: number) => Boolean(currButtons[idx]);
    const isPressed = (idx: number) => Boolean(currButtons[idx] && !this.prevButtons[idx]);

    const state: GamepadActionState = {
      connected: true,
      deviceKind,
      controllerName: gp.id || 'Controller',
      moveX: leftStick.x,
      moveY: leftStick.y,
      lookX: rightStick.x,
      lookY: rightStick.y,
      fire: isHeld(map.fire),
      ads: isHeld(map.ads),
      jumpPressed: isPressed(map.jump),
      jumpHeld: isHeld(map.jump),
      crouchPressed: isPressed(map.crouch),
      reloadHeld: isHeld(map.reload),
      reloadPressed: isPressed(map.reload),
      swapPressed: isPressed(map.swap),
      tacticalPressed: isPressed(map.tactical),
      lethalPressed: isPressed(map.lethal),
      sprintPressed: isPressed(map.sprint),
      sprintHeld: isHeld(map.sprint),
      meleePressed: isPressed(map.melee),
      pausePressed: isPressed(map.pause),
      scoreboardHeld: isHeld(map.scoreboard),
      dpadLeftHeld: isHeld(14),
      dpadRightPressed: isPressed(15),
    };

    for (let i = 0; i < this.prevButtons.length; i++) {
      this.prevButtons[i] = currButtons[i];
    }

    return state;
  }

  public hasActiveInput(state: GamepadActionState): boolean {
    if (!state.connected) return false;
    return (
      Math.abs(state.moveX) > 0.05 ||
      Math.abs(state.moveY) > 0.05 ||
      Math.abs(state.lookX) > 0.05 ||
      Math.abs(state.lookY) > 0.05 ||
      state.fire ||
      state.ads ||
      state.jumpPressed ||
      state.jumpHeld ||
      state.crouchPressed ||
      state.reloadHeld ||
      state.reloadPressed ||
      state.swapPressed ||
      state.tacticalPressed ||
      state.lethalPressed ||
      state.sprintPressed ||
      state.sprintHeld ||
      state.meleePressed ||
      state.pausePressed ||
      state.scoreboardHeld ||
      state.dpadLeftHeld ||
      state.dpadRightPressed
    );
  }

  public rumble(enabled: boolean, strong: number, weak: number, durationMs: number): void {
    if (!enabled) return;
    const gp = this.getActiveGamepad();
    if (!gp) return;

    const clampedStrong = Math.max(0, Math.min(1, strong));
    const clampedWeak = Math.max(0, Math.min(1, weak));
    const clampedDuration = Math.max(10, Math.min(2000, Math.round(durationMs)));

    try {
      const actuator = (gp as Gamepad & {
        vibrationActuator?: {
          playEffect?: (
            type: string,
            params: {
              startDelay?: number;
              duration: number;
              weakMagnitude: number;
              strongMagnitude: number;
            },
          ) => Promise<string> | void;
        };
      }).vibrationActuator;

      if (actuator && typeof actuator.playEffect === 'function') {
        const res = actuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration: clampedDuration,
          weakMagnitude: clampedWeak,
          strongMagnitude: clampedStrong,
        });
        if (res && typeof (res as Promise<string>).catch === 'function') {
          (res as Promise<string>).catch(() => {});
        }
      }
    } catch {
      // Safely ignore unsupported browsers / headless environments
    }
  }

  public computeAimAssistDelta(params: AimAssistParams): AimAssistResult {
    return computeAimAssistDelta(params);
  }

  public getActionGlyph(
    action: GamepadActionKey,
    device: InputDeviceKind,
    layout: ControllerLayout,
  ): string {
    return getActionGlyph(action, device, layout);
  }
}

export const gamepadManager = new GamepadManager();
