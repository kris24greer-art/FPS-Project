import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Gamepad2,
  Monitor,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Volume2,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  ControllerConnectionStatus,
  gamepadManager,
  getControllerLayoutBindings,
} from '../game/gamepad';
import {
  AudioMixPreset,
  ControllerLayout,
  GameSettings,
  InputToggleMode,
  ResponseCurve,
  ShadowQuality,
} from '../types/game';
import {
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_CONTROLLER_SETTINGS,
  DEFAULT_GAMEPLAY_SETTINGS,
  DEFAULT_GRAPHICS_SETTINGS,
  DEFAULT_MOUSE_SETTINGS,
  DEFAULT_SETTINGS,
} from '../utils/storage';

type SettingsTabId = 'mouse' | 'controller' | 'audio' | 'graphics' | 'gameplay';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

const TABS: {
  id: SettingsTabId;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'mouse', label: 'Mouse / Aim', shortLabel: 'Mouse', icon: Crosshair },
  { id: 'controller', label: 'Controller', shortLabel: 'Controller', icon: Gamepad2 },
  { id: 'audio', label: 'Audio', shortLabel: 'Audio', icon: Volume2 },
  { id: 'graphics', label: 'Graphics', shortLabel: 'Graphics', icon: Monitor },
  { id: 'gameplay', label: 'Gameplay', shortLabel: 'Gameplay', icon: Shield },
];

const AUDIO_MIX_OPTIONS: { value: AudioMixPreset; label: string; desc: string }[] = [
  { value: 'headphones', label: 'Headphones', desc: 'Balanced stereo punch with crisp directional imaging.' },
  { value: 'studio', label: 'Studio Reference', desc: 'Flat neutral curve with light peak protection.' },
  { value: 'boost_high', label: 'Boost High / Footsteps', desc: '+6 dB high shelf & trimmed sub-bass for footsteps & reloads.' },
  { value: 'midnight', label: 'Midnight Mode', desc: 'Heavy dynamic compression for quiet late-night sessions.' },
];

const CURVE_OPTIONS: { value: ResponseCurve; label: string; desc: string }[] = [
  { value: 'linear', label: 'Linear', desc: 'Raw 1:1 stick input to turn rate.' },
  { value: 'standard', label: 'Standard', desc: 'Smooth precision near center with fast outer turns.' },
  { value: 'dynamic', label: 'Dynamic', desc: 'Reverse S-curve for snappy micro-adjustments.' },
];

const LAYOUT_OPTIONS: { value: ControllerLayout; label: string; desc: string }[] = [
  { value: 'default', label: 'Default', desc: 'Classic FPS mapping' },
  { value: 'tactical', label: 'Tactical', desc: 'Swaps Crouch (RS/R3) & Melee (B/○)' },
  { value: 'bumper_jumper', label: 'Bumper Jumper', desc: 'Swaps Jump (LB/L1) & Tactical (A/✕)' },
];

const SHADOW_OPTIONS: { value: ShadowQuality; label: string; detail: string }[] = [
  { value: 'off', label: 'Off', detail: 'Max FPS' },
  { value: 'medium', label: 'Medium', detail: '1024px' },
  { value: 'high', label: 'High', detail: '2048px' },
  { value: 'ultra', label: 'Ultra', detail: '4096px' },
];

const KEYBIND_REFERENCE: { action: string; key: string }[] = [
  { action: 'Move', key: 'W A S D' },
  { action: 'Sprint', key: 'Left Shift' },
  { action: 'Jump', key: 'Space' },
  { action: 'Crouch / Slide', key: 'C / Left Ctrl' },
  { action: 'Fire / ADS', key: 'LMB / RMB' },
  { action: 'Reload', key: 'R' },
  { action: 'Lethal / Tactical', key: 'Q / E' },
  { action: 'Quick Melee', key: 'V' },
  { action: 'Swap Weapons', key: '1 / 2' },
  { action: 'Plant / Defuse (S&D)', key: 'Hold F' },
  { action: 'Scoreboard', key: 'Tab' },
  { action: 'Pause / Settings', key: 'Esc' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose }) => {
  const [tab, setTab] = useState<SettingsTabId>('mouse');
  const [testingAudio, setTestingAudio] = useState(false);
  const [controllerStatus, setControllerStatus] = useState<ControllerConnectionStatus>(() =>
    gamepadManager.getConnectionStatus(),
  );
  const [controllerDiag, setControllerDiag] = useState(() => gamepadManager.getRawDiagnostics());
  const [audioDevices, setAudioDevices] = useState<{ deviceId: string; label: string }[]>([]);

  const refreshAudioDevices = () => {
    void soundEngine.listAudioOutputDevices().then((list) => setAudioDevices(list));
  };

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const tabButtonRefs = useRef<Partial<Record<SettingsTabId, HTMLButtonElement | null>>>({});
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const titleId = useId();
  const tabIdPrefix = useId();

  // Open native modal dialog in top layer and wire close / Escape + Safari closedby fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) {
      try {
        dialog.showModal();
      } catch {
        // Guard against already-open or detached DOM node in strict mode
      }
    }

    const handleClose = () => {
      onCloseRef.current();
    };

    const handleCancel = (e: Event) => {
      // Allow native Esc dismissal cleanly while preventing bubbling into game pause listeners
      e.stopPropagation();
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);

    // Fallback for browsers without native closedby="any" support (e.g., Safari)
    let cleanupFallback: (() => void) | undefined;
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      cleanupFallback?.();
      if (dialog.open) {
        dialog.close();
      }
    };
  }, []);

  // Poll live controller connection & raw diagnostics while modal is open
  useEffect(() => {
    const refresh = () => {
      setControllerStatus(gamepadManager.getConnectionStatus());
      setControllerDiag(gamepadManager.getRawDiagnostics());
    };
    refresh();
    window.addEventListener('gamepadconnected', refresh);
    window.addEventListener('gamepaddisconnected', refresh);
    const interval = window.setInterval(refresh, 120);
    return () => {
      window.removeEventListener('gamepadconnected', refresh);
      window.removeEventListener('gamepaddisconnected', refresh);
      window.clearInterval(interval);
    };
  }, []);

  const patch = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    const next: GameSettings = { ...settings, [key]: val };
    if (key === 'shadowQuality') {
      next.shadows = val !== 'off';
    } else if (key === 'mouseSensX' || key === 'mouseSensY') {
      next.mouseSensitivity = Number(((next.mouseSensX + next.mouseSensY) / 2).toFixed(2));
    } else if (key === 'adsSensLowZoom') {
      next.adsSensitivity = next.adsSensLowZoom;
    }
    onChange(next);
  };

  const resetCurrentTab = () => {
    soundEngine.playUiClick();
    if (tab === 'mouse') {
      onChange({
        ...settings,
        ...DEFAULT_MOUSE_SETTINGS,
        fov: DEFAULT_GRAPHICS_SETTINGS.fov,
      });
    } else if (tab === 'controller') {
      onChange({ ...settings, ...DEFAULT_CONTROLLER_SETTINGS });
    } else if (tab === 'audio') {
      onChange({ ...settings, ...DEFAULT_AUDIO_SETTINGS });
    } else if (tab === 'graphics') {
      onChange({
        ...settings,
        ...DEFAULT_GRAPHICS_SETTINGS,
        fov: settings.fov,
      });
    } else if (tab === 'gameplay') {
      onChange({ ...settings, ...DEFAULT_GAMEPLAY_SETTINGS });
    }
  };

  const resetAllSettings = () => {
    soundEngine.playUiClick();
    onChange({ ...DEFAULT_SETTINGS });
  };

  const handleTestSound = () => {
    soundEngine.unlock();
    soundEngine.updateSettings(settings);
    soundEngine.playTestSound();
    setTestingAudio(true);
    window.setTimeout(() => setTestingAudio(false), 950);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = TABS.findIndex((t) => t.id === tab);
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TABS.length - 1;
    else return;

    e.preventDefault();
    const nextTab = TABS[nextIdx].id;
    setTab(nextTab);
    tabButtonRefs.current[nextTab]?.focus();
  };

  const requestClose = () => {
    soundEngine.playUiClick();
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    } else {
      onClose();
    }
  };

  const activeTabMeta = TABS.find((t) => t.id === tab) ?? TABS[0];

  const controllerBindings = useMemo(
    () =>
      getControllerLayoutBindings(
        settings.controllerLayout,
        controllerStatus.connected ? controllerStatus.deviceKind : 'xbox',
      ),
    [settings.controllerLayout, controllerStatus.connected, controllerStatus.deviceKind],
  );

  const controllerBadgeText = controllerStatus.connected
    ? controllerStatus.deviceKind === 'playstation'
      ? 'PlayStation Connected'
      : controllerStatus.deviceKind === 'xbox'
      ? 'Xbox Controller Connected'
      : 'Gamepad Connected'
    : 'Not Connected';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="tac-dialog-enter w-[min(52rem,calc(100vw-2rem))]"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="tac-panel w-full rounded-md overflow-hidden flex flex-col max-h-[min(86dvh,780px)] text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0b0f17]/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-amber-500/15 border border-amber-400/35 flex items-center justify-center">
              <Sliders className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h1
                id={titleId}
                className="font-display text-2xl font-bold tracking-wider uppercase text-white leading-none"
              >
                Tactical Settings
              </h1>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Changes apply live and save automatically
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close Settings"
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 5-Tab Bar (single non-wrapping row with keyboard arrow navigation) */}
        <div
          role="tablist"
          aria-label="Settings Categories"
          onKeyDown={handleTabKeyDown}
          className="flex items-center gap-1 px-4 pt-2 border-b border-white/10 bg-[#0a0d14]/90 overflow-x-auto flex-nowrap shrink-0"
        >
          {TABS.map((t) => {
            const Icon = t.icon;
            const selected = tab === t.id;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabButtonRefs.current[t.id] = el;
                }}
                id={`${tabIdPrefix}-${t.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => {
                  soundEngine.playUiClick();
                  setTab(t.id);
                }}
                className={`tac-tab flex-none flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap rounded-t ${
                  selected
                    ? 'text-amber-300 bg-white/[0.04]'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.03]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${selected ? 'text-amber-400' : 'text-slate-500'}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Tab Panel Body */}
        <div
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-${tab}`}
          className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-5"
        >
          {/* TAB 1: MOUSE / AIM */}
          {tab === 'mouse' && (
            <>
              <SectionHeading title="Look & ADS Sensitivity" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SliderRow
                  id="set-mouse-x"
                  label="Horizontal Look Sensitivity"
                  valueText={settings.mouseSensX.toFixed(2)}
                  min={0.2}
                  max={4.0}
                  step={0.05}
                  value={settings.mouseSensX}
                  onChange={(v) => patch('mouseSensX', v)}
                />
                <SliderRow
                  id="set-mouse-y"
                  label="Vertical Look Sensitivity"
                  valueText={settings.mouseSensY.toFixed(2)}
                  min={0.2}
                  max={4.0}
                  step={0.05}
                  value={settings.mouseSensY}
                  onChange={(v) => patch('mouseSensY', v)}
                />
                <SliderRow
                  id="set-ads-low"
                  label="ADS Low-Zoom Multiplier"
                  hint="Iron, Red Dot, Holo"
                  valueText={`${settings.adsSensLowZoom.toFixed(2)}×`}
                  min={0.2}
                  max={2.0}
                  step={0.05}
                  value={settings.adsSensLowZoom}
                  onChange={(v) => patch('adsSensLowZoom', v)}
                />
                <SliderRow
                  id="set-ads-high"
                  label="ADS High-Zoom Multiplier"
                  hint="ACOG, 8× Sniper, Thermal"
                  valueText={`${settings.adsSensHighZoom.toFixed(2)}×`}
                  min={0.2}
                  max={2.0}
                  step={0.05}
                  value={settings.adsSensHighZoom}
                  onChange={(v) => patch('adsSensHighZoom', v)}
                />
              </div>

              <div className="pt-2 border-t border-white/10 space-y-4">
                <SliderRow
                  id="set-fov"
                  label="Field of View (FOV)"
                  hint="Horizontal tactical camera angle"
                  valueText={`${settings.fov}°`}
                  min={70}
                  max={110}
                  step={1}
                  value={settings.fov}
                  onChange={(v) => patch('fov', v)}
                />

                <ToggleRow
                  id="set-mouse-invert-y"
                  label="Invert Vertical Look (Y-Axis)"
                  desc="Flips vertical mouse pitch direction."
                  checked={settings.invertY}
                  onChange={(v) => patch('invertY', v)}
                />
              </div>

              <div className="pt-2 border-t border-white/10 space-y-3">
                <SectionHeading title="Input Activation Behavior" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <SegmentedModeRow
                    label="Aim Down Sights"
                    value={settings.adsMode}
                    onChange={(v) => patch('adsMode', v)}
                  />
                  <SegmentedModeRow
                    label="Sprint"
                    value={settings.sprintMode}
                    onChange={(v) => patch('sprintMode', v)}
                  />
                  <SegmentedModeRow
                    label="Crouch / Slide"
                    value={settings.crouchMode}
                    onChange={(v) => patch('crouchMode', v)}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <SectionHeading title="Keyboard & Mouse Reference" />
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {KEYBIND_REFERENCE.map((kb) => (
                    <div
                      key={kb.action}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded bg-[#0c1018] border border-white/8 text-xs"
                    >
                      <span className="text-slate-400 truncate">{kb.action}</span>
                      <kbd className="font-mono-num text-[11px] font-bold text-amber-300 bg-white/[0.06] border border-white/12 px-1.5 py-0.5 rounded shrink-0">
                        {kb.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: CONTROLLER */}
          {tab === 'controller' && (
            <>
              {/* Live Controller Detection Pill */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded bg-[#0c1018] border border-white/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      controllerStatus.connected
                        ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.75)]'
                        : 'bg-slate-600'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                      <span>{controllerBadgeText}</span>
                      {controllerStatus.connected && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono-num rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                          LIVE
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {controllerStatus.connected
                        ? controllerStatus.controllerName
                        : 'Connect an Xbox or PlayStation controller and press any button to activate.'}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono-num text-slate-400 uppercase">
                  HTML5 Gamepad API
                </span>
              </div>

              {controllerDiag.connected && (
                <div className="px-3.5 py-2.5 rounded bg-[#0a0f17] border border-emerald-400/20 font-mono-num text-[11px] text-slate-300 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-emerald-300 font-bold uppercase tracking-wider">Live Input Tester</span>
                    <span className="text-slate-400">
                      Mapping: <strong className="text-white">{controllerDiag.mapping}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-400">
                    <span>
                      LT/L2: <strong className="text-amber-300">{controllerDiag.ltValue.toFixed(2)}</strong>
                    </span>
                    <span>
                      RT/R2: <strong className="text-amber-300">{controllerDiag.rtValue.toFixed(2)}</strong>
                    </span>
                    <span>
                      Buttons:{' '}
                      <strong className="text-sky-300">
                        {controllerDiag.pressedButtons.length > 0 ? controllerDiag.pressedButtons.join(', ') : 'none'}
                      </strong>
                    </span>
                  </div>
                  <div className="text-slate-500 truncate">
                    Axes: [{controllerDiag.axes.join(', ')}]
                  </div>
                </div>
              )}

              {/* Look & ADS Sliders */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SliderRow
                  id="set-ctrl-sens-x"
                  label="Horizontal Look Sensitivity"
                  valueText={settings.controllerSensX.toFixed(2)}
                  min={0.2}
                  max={4.0}
                  step={0.05}
                  value={settings.controllerSensX}
                  onChange={(v) => patch('controllerSensX', v)}
                />
                <SliderRow
                  id="set-ctrl-sens-y"
                  label="Vertical Look Sensitivity"
                  valueText={settings.controllerSensY.toFixed(2)}
                  min={0.2}
                  max={4.0}
                  step={0.05}
                  value={settings.controllerSensY}
                  onChange={(v) => patch('controllerSensY', v)}
                />
                <SliderRow
                  id="set-ctrl-ads"
                  label="ADS Sensitivity Multiplier"
                  valueText={`${settings.controllerAdsMult.toFixed(2)}×`}
                  min={0.2}
                  max={1.5}
                  step={0.05}
                  value={settings.controllerAdsMult}
                  onChange={(v) => patch('controllerAdsMult', v)}
                />
                <ToggleRow
                  id="set-ctrl-invert"
                  label="Invert Controller Y-Axis"
                  desc="Flips vertical right-stick pitch."
                  checked={settings.controllerInvertY}
                  onChange={(v) => patch('controllerInvertY', v)}
                />
              </div>

              {/* Response Curve */}
              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <SectionHeading title="Aim Response Curve" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {CURVE_OPTIONS.map((c) => {
                    const active = settings.controllerCurve === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          patch('controllerCurve', c.value);
                        }}
                        className={`text-left px-3.5 py-2.5 rounded border transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/15 border-amber-400 text-white'
                            : 'bg-[#0d121b] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-bold uppercase tracking-wider flex items-center justify-between">
                          <span>{c.label}</span>
                          {active && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 leading-snug">{c.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Deadzones & Aim Assist & Vibration */}
              <div className="pt-2 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-4">
                <SliderRow
                  id="set-ctrl-dz-left"
                  label="Left Stick Deadzone (Move)"
                  valueText={`${Math.round(settings.controllerDeadzoneLeft * 100)}%`}
                  min={0.02}
                  max={0.35}
                  step={0.01}
                  value={settings.controllerDeadzoneLeft}
                  onChange={(v) => patch('controllerDeadzoneLeft', v)}
                />
                <SliderRow
                  id="set-ctrl-dz-right"
                  label="Right Stick Deadzone (Aim)"
                  valueText={`${Math.round(settings.controllerDeadzoneRight * 100)}%`}
                  min={0.02}
                  max={0.35}
                  step={0.01}
                  value={settings.controllerDeadzoneRight}
                  onChange={(v) => patch('controllerDeadzoneRight', v)}
                />
              </div>

              <div className="pt-2 border-t border-white/10 space-y-3.5">
                <ToggleRow
                  id="set-ctrl-aa"
                  label="Target Aim Assist (Controller Only)"
                  desc="Rotational pull and reticle slowdown when tracking targets with sticks."
                  checked={settings.controllerAimAssist}
                  onChange={(v) => patch('controllerAimAssist', v)}
                />
                <SliderRow
                  id="set-ctrl-aa-str"
                  label="Aim Assist Strength"
                  valueText={`${Math.round(settings.controllerAimAssistStrength * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.controllerAimAssistStrength}
                  disabled={!settings.controllerAimAssist}
                  onChange={(v) => patch('controllerAimAssistStrength', v)}
                />
                <ToggleRow
                  id="set-ctrl-vibe"
                  label="Controller Vibration / Rumble"
                  desc="Haptic dual-rumble feedback on gunfire, explosions, melee, and damage."
                  checked={settings.controllerVibration}
                  onChange={(v) => {
                    patch('controllerVibration', v);
                    if (v) gamepadManager.rumble(true, 0.35, 0.25, 110);
                  }}
                />
              </div>

              {/* Button Layout Preset + Live Map Summary */}
              <div className="pt-2 border-t border-white/10 space-y-3">
                <SectionHeading title="Button Layout Preset" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {LAYOUT_OPTIONS.map((opt) => {
                    const active = settings.controllerLayout === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          patch('controllerLayout', opt.value);
                        }}
                        className={`text-left px-3.5 py-2.5 rounded border transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/15 border-amber-400 text-white'
                            : 'bg-[#0d121b] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-bold uppercase tracking-wider">{opt.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Live Button Map Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  {controllerBindings.map((b) => (
                    <div
                      key={b.action}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded bg-[#0c1018] border border-white/8 text-xs"
                    >
                      <span className="text-slate-400 truncate">{b.label}</span>
                      <span className="font-mono-num text-[11px] font-bold text-sky-300 bg-sky-500/12 border border-sky-400/25 px-2 py-0.5 rounded shrink-0">
                        {b.glyph}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 3: AUDIO */}
          {tab === 'audio' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded bg-[#0c1018] border border-white/10">
                <div>
                  <div className="text-sm font-semibold text-white">Audio Calibration Check</div>
                  <p className="text-xs text-slate-400">
                    Plays a brief footstep, rifle crack, hitmarker ping, and radio chime through your active mix.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTestSound}
                  className={`flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider rounded transition-colors cursor-pointer shrink-0 ${
                    testingAudio
                      ? 'bg-emerald-500 text-[#0b0d10]'
                      : 'bg-amber-500 hover:bg-amber-400 text-[#0b0d10]'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {testingAudio ? 'Playing Test...' : 'Play Test Sound'}
                </button>
              </div>

              <div className="px-4 py-3 rounded bg-[#0c1018] border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label htmlFor="set-audio-output" className="text-xs font-bold uppercase tracking-wider text-white">
                      Audio Output Device
                    </label>
                    <p className="text-[11px] text-slate-400">
                      Select Bluetooth headphones, wired headset, or device speakers (Chrome / Edge / ChromeOS).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      refreshAudioDevices();
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/30 rounded cursor-pointer shrink-0"
                  >
                    Scan Devices
                  </button>
                </div>
                <select
                  id="set-audio-output"
                  value={settings.audioOutputDeviceId ?? ''}
                  onFocus={refreshAudioDevices}
                  onChange={(e) => {
                    const id = e.target.value;
                    patch('audioOutputDeviceId', id);
                    void soundEngine.setOutputDevice(id);
                  }}
                  className="w-full px-3 py-2 text-xs bg-[#111723] border border-white/15 rounded text-slate-100 focus:outline-none focus:border-amber-400"
                >
                  <option value="">System Default (Auto BT / Wired / Speakers)</option>
                  {audioDevices
                    .filter((d) => d.deviceId && d.deviceId !== 'default')
                    .map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                </select>
              </div>

              <ToggleRow
                id="set-audio-mute"
                label="Mute All Audio"
                desc="Silences all Web Audio buses immediately."
                checked={settings.muteAll}
                onChange={(v) => patch('muteAll', v)}
              />

              <div className="pt-2 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-4">
                <SliderRow
                  id="set-master"
                  label="Master Volume"
                  valueText={`${Math.round(settings.masterVolume * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  disabled={settings.muteAll}
                  onChange={(v) => patch('masterVolume', v)}
                />
                <SliderRow
                  id="set-sfx"
                  label="Gunfire & Combat SFX"
                  valueText={`${Math.round(settings.sfxVolume * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  disabled={settings.muteAll}
                  onChange={(v) => patch('sfxVolume', v)}
                />
                <SliderRow
                  id="set-footsteps"
                  label="Footsteps & Movement"
                  valueText={`${Math.round(settings.footstepsVolume * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.footstepsVolume}
                  disabled={settings.muteAll}
                  onChange={(v) => patch('footstepsVolume', v)}
                />
                <SliderRow
                  id="set-announcer"
                  label="Announcer & Dialogue"
                  valueText={`${Math.round(settings.announcerVolume * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.announcerVolume}
                  disabled={settings.muteAll}
                  onChange={(v) => patch('announcerVolume', v)}
                />
                <SliderRow
                  id="set-ui-audio"
                  label="Hit Marker & UI Audio"
                  valueText={`${Math.round(settings.uiVolume * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.uiVolume}
                  disabled={settings.muteAll}
                  onChange={(v) => patch('uiVolume', v)}
                />
                <SliderRow
                  id="set-music"
                  label="Menu Music"
                  valueText={`${Math.round(settings.musicVolume * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  disabled={settings.muteAll}
                  onChange={(v) => patch('musicVolume', v)}
                />
              </div>

              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <SectionHeading title="Audio Mix Preset" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {AUDIO_MIX_OPTIONS.map((mix) => {
                    const active = settings.audioMixPreset === mix.value;
                    return (
                      <button
                        key={mix.value}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          patch('audioMixPreset', mix.value);
                        }}
                        className={`text-left px-3.5 py-2.5 rounded border transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/15 border-amber-400 text-white'
                            : 'bg-[#0d121b] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-bold uppercase tracking-wider flex items-center justify-between">
                          <span>{mix.label}</span>
                          {active && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{mix.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* TAB 4: GRAPHICS */}
          {tab === 'graphics' && (
            <>
              <SliderRow
                id="set-res-scale"
                label="Resolution Scale (HiDPI / 4K)"
                hint={
                  settings.resolutionScale >= 1.5
                    ? 'Ultra-crisp supersampling enabled (higher GPU load)'
                    : 'Scales WebGL render resolution cleanly'
                }
                valueText={`${Math.round(settings.resolutionScale * 100)}%`}
                min={0.5}
                max={2.0}
                step={0.1}
                value={settings.resolutionScale}
                onChange={(v) => patch('resolutionScale', v)}
              />

              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <SectionHeading title="Shadow Map Quality" />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SHADOW_OPTIONS.map((opt) => {
                    const active = settings.shadowQuality === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          patch('shadowQuality', opt.value);
                        }}
                        className={`px-3 py-2.5 rounded border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/15 border-amber-400 text-white'
                            : 'bg-[#0d121b] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-bold uppercase tracking-wider">{opt.label}</div>
                        <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">{opt.detail}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 space-y-3.5">
                <ToggleRow
                  id="set-dyn-light"
                  label="Dynamic Lighting"
                  desc="Real-time muzzle flashes, explosion light bursts, map fixtures, and bomb beacon."
                  checked={settings.dynamicLighting}
                  onChange={(v) => patch('dynamicLighting', v)}
                />
                <ToggleRow
                  id="set-fog-particles"
                  label="Atmospheric Fog & Particles"
                  desc="Biome distance haze, drifting dust motes, snow flurries, and embers."
                  checked={settings.fogParticles}
                  onChange={(v) => patch('fogParticles', v)}
                />
                <ToggleRow
                  id="set-aa"
                  label="Anti-Aliasing"
                  desc="Smooths geometric edges across structures and weapon silhouettes."
                  checked={settings.antialias}
                  onChange={(v) => patch('antialias', v)}
                />

                <div className="flex items-center justify-between gap-4 pt-1">
                  <div>
                    <label htmlFor="set-fps-cap" className="text-sm font-medium text-slate-200">
                      Frame Rate Cap
                    </label>
                    <p className="text-xs text-slate-400">Limit maximum render framerate to save power or match refresh rate.</p>
                  </div>
                  <select
                    id="set-fps-cap"
                    value={settings.fpsCap}
                    onChange={(e) => patch('fpsCap', Number(e.target.value))}
                    className="bg-[#151c29] border border-white/15 rounded px-3 py-2 text-xs font-mono-num text-white focus:outline-none focus:border-amber-400 cursor-pointer"
                  >
                    <option value={0}>Uncapped</option>
                    <option value={30}>30 FPS</option>
                    <option value={60}>60 FPS</option>
                    <option value={120}>120 FPS</option>
                    <option value={144}>144 FPS</option>
                    <option value={240}>240 FPS</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* TAB 5: GAMEPLAY */}
          {tab === 'gameplay' && (
            <>
              <div className="space-y-3.5">
                <ToggleRow
                  id="set-hitmarkers"
                  label="Hit Markers"
                  desc="Display crisp visual hit, headshot, and kill confirmations at reticle center."
                  checked={settings.showHitMarkers}
                  onChange={(v) => patch('showHitMarkers', v)}
                />
                <ToggleRow
                  id="set-killfeed"
                  label="Kill Feed"
                  desc="Show live elimination ticker in the upper-right HUD."
                  checked={settings.showKillFeed}
                  onChange={(v) => patch('showKillFeed', v)}
                />
                <ToggleRow
                  id="set-dyn-crosshair"
                  label="Dynamic Crosshair"
                  desc="Expand hipfire crosshair dynamically with movement and sustained recoil."
                  checked={settings.dynamicCrosshair}
                  onChange={(v) => patch('dynamicCrosshair', v)}
                />
                <ToggleRow
                  id="set-show-prestige"
                  label="Show Prestige Icon"
                  desc="Display your Rank & Prestige crest in Lobby, Scoreboard, and Kill Feed."
                  checked={settings.showPrestigeBadge}
                  onChange={(v) => patch('showPrestigeBadge', v)}
                />
              </div>

              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <SectionHeading title="AI Bot Difficulty" />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'recruit', label: 'Recruit', detail: 'Easy' },
                      { id: 'regular', label: 'Regular', detail: 'Balanced' },
                      { id: 'hardened', label: 'Hardened', detail: 'Tough' },
                      { id: 'veteran', label: 'Veteran', detail: 'Lethal' },
                    ] as const
                  ).map((opt) => {
                    const active = (settings.botDifficulty ?? 'regular') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          patch('botDifficulty', opt.id);
                        }}
                        className={`px-3 py-2.5 rounded border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/15 border-amber-400 text-white'
                            : 'bg-[#0d121b] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-bold uppercase tracking-wider">{opt.label}</div>
                        <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">{opt.detail}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-white/10">
                <SliderRow
                  id="set-screen-shake"
                  label="Screen Shake & Weapon Bob"
                  hint="Set to 0% for minimum camera motion comfort"
                  valueText={`${Math.round(settings.screenShakeScale * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.screenShakeScale}
                  onChange={(v) => patch('screenShakeScale', v)}
                />
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-t border-white/10 bg-[#0a0d14]/90 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetCurrentTab}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-[#151b27] hover:bg-[#1e2637] border border-white/12 rounded transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              Reset {activeTabMeta.shortLabel} Defaults
            </button>
            <button
              type="button"
              onClick={resetAllSettings}
              className="px-3.5 py-2 text-xs font-semibold text-slate-400 hover:text-red-300 border border-white/10 hover:border-red-400/35 rounded transition-colors cursor-pointer"
            >
              Reset All
            </button>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="px-6 py-2 text-xs font-bold uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-[#0b0d10] rounded transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
};

const SectionHeading: React.FC<{ title: string }> = ({ title }) => (
  <h2 className="font-display text-sm font-bold uppercase tracking-widest text-amber-400/90">
    {title}
  </h2>
);

interface SliderRowProps {
  id: string;
  label: string;
  hint?: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled?: boolean;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  id,
  label,
  hint,
  valueText,
  min,
  max,
  step,
  value,
  disabled,
  onChange,
}) => {
  const sliderStyle = {
    '--attr-min': String(min),
    '--attr-max': String(max),
    '--control-value': String(value),
  } as React.CSSProperties;

  return (
    <div className={`flex flex-col gap-1 ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <label htmlFor={id} className="text-sm font-medium text-slate-200 block">
            {label}
          </label>
          {hint && <span className="text-[11px] text-slate-400 block">{hint}</span>}
        </div>
        <span className="text-xs font-mono-num font-bold text-amber-400 shrink-0">{valueText}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={valueText}
        style={sliderStyle}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
};

interface ToggleRowProps {
  id: string;
  label: string;
  desc: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ id, label, desc, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4">
    <div className="min-w-0">
      <label htmlFor={id} className="text-sm font-medium text-slate-200 block cursor-pointer">
        {label}
      </label>
      <p className="text-xs text-slate-400">{desc}</p>
    </div>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        soundEngine.playUiClick();
        onChange(!checked);
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
        checked
          ? 'bg-amber-500 border-amber-400'
          : 'bg-[#1a2130] border-white/15'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

interface SegmentedModeRowProps {
  label: string;
  value: InputToggleMode;
  onChange: (next: InputToggleMode) => void;
}

const SegmentedModeRow: React.FC<SegmentedModeRowProps> = ({ label, value, onChange }) => (
  <div className="flex flex-col gap-1.5 p-3 rounded bg-[#0c1018] border border-white/10">
    <span className="text-xs font-semibold text-slate-200">{label}</span>
    <div className="grid grid-cols-2 gap-1 bg-[#141a26] p-0.5 rounded border border-white/10">
      {(['hold', 'toggle'] as const).map((mode) => {
        const active = value === mode;
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={active}
            onClick={() => {
              soundEngine.playUiClick();
              onChange(mode);
            }}
            className={`py-1.5 text-[11px] font-bold uppercase tracking-wider rounded transition-colors cursor-pointer ${
              active
                ? 'bg-amber-500 text-[#0b0d10]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {mode}
          </button>
        );
      })}
    </div>
  </div>
);
