import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Gamepad2,
  Keyboard,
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
  KeybindAction,
  ResponseCurve,
  ShadowQuality,
} from '../types/game';
import {
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_CONTROLLER_SETTINGS,
  DEFAULT_GAMEPLAY_SETTINGS,
  DEFAULT_GRAPHICS_SETTINGS,
  DEFAULT_KEYBINDS,
  DEFAULT_MOUSE_SETTINGS,
  DEFAULT_SETTINGS,
  formatKeyCode,
  KEYBIND_ACTION_META,
  rebindKeyAction,
} from '../utils/storage';

type SettingsTabId = 'mouse' | 'keybinds' | 'controller' | 'audio' | 'graphics' | 'gameplay';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
  onOpenSightAlignment?: () => void;
}

const TABS: {
  id: SettingsTabId;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'mouse', label: 'Mouse / Aim', shortLabel: 'Mouse', icon: Crosshair },
  { id: 'keybinds', label: 'Keybinds', shortLabel: 'Keybinds', icon: Keyboard },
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

const KEYBIND_CATEGORIES: ('Movement' | 'Combat' | 'Equipment & Tactical')[] = [
  'Movement',
  'Combat',
  'Equipment & Tactical',
];

const KEYBIND_LABEL_BY_ACTION: Record<KeybindAction, string> = KEYBIND_ACTION_META.reduce(
  (acc, item) => {
    acc[item.action] = item.label;
    return acc;
  },
  {} as Record<KeybindAction, string>,
);

const IGNORED_REBIND_CODES = new Set(['MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'ContextMenu', 'Unidentified']);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
  onOpenSightAlignment,
}) => {
  const [tab, setTab] = useState<SettingsTabId>('mouse');
  const [testingAudio, setTestingAudio] = useState(false);
  const [listeningAction, setListeningAction] = useState<KeybindAction | null>(null);
  const [rebindNotice, setRebindNotice] = useState<{ text: string; swapped: boolean } | null>(null);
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
  const listeningActionRef = useRef<KeybindAction | null>(null);
  listeningActionRef.current = listeningAction;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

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
      // If actively listening for a keybind press, cancel rebinding instead of dismissing Settings
      if (listeningActionRef.current !== null) {
        e.preventDefault();
        e.stopPropagation();
        setListeningAction(null);
        return;
      }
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

  // Capture key presses while actively rebinding an action
  useEffect(() => {
    if (!listeningAction) return;

    const handleCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        setListeningAction(null);
        setRebindNotice({ text: 'Keybind capture cancelled.', swapped: false });
        return;
      }
      if (!e.code || IGNORED_REBIND_CODES.has(e.code)) return;

      const cur = settingsRef.current;
      const currentMap = cur.keybinds ?? DEFAULT_KEYBINDS;
      const result = rebindKeyAction(currentMap, listeningAction, e.code);
      soundEngine.playUiClick();
      onChangeRef.current({
        ...cur,
        keybinds: result.keybinds,
      });

      const actionLabel = KEYBIND_LABEL_BY_ACTION[listeningAction];
      const newKeyLabel = formatKeyCode(e.code);
      if (result.swappedWith) {
        const swappedLabel = KEYBIND_LABEL_BY_ACTION[result.swappedWith];
        const swappedKeyLabel = formatKeyCode(result.keybinds[result.swappedWith]);
        setRebindNotice({
          text: `Duplicate key swapped: ${actionLabel} → ${newKeyLabel} (${swappedLabel} moved to ${swappedKeyLabel})`,
          swapped: true,
        });
      } else {
        setRebindNotice({
          text: `${actionLabel} bound to ${newKeyLabel}.`,
          swapped: false,
        });
      }
      setListeningAction(null);
    };

    window.addEventListener('keydown', handleCaptureKey, true);
    return () => {
      window.removeEventListener('keydown', handleCaptureKey, true);
    };
  }, [listeningAction]);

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

  const resetKeybinds = () => {
    soundEngine.playUiClick();
    setListeningAction(null);
    onChange({
      ...settings,
      keybinds: { ...DEFAULT_KEYBINDS },
    });
    setRebindNotice({ text: 'All keybinds restored to tactical defaults.', swapped: false });
  };

  const resetCurrentTab = () => {
    soundEngine.playUiClick();
    if (tab === 'mouse') {
      onChange({
        ...settings,
        ...DEFAULT_MOUSE_SETTINGS,
        fov: DEFAULT_GRAPHICS_SETTINGS.fov,
      });
    } else if (tab === 'keybinds') {
      setListeningAction(null);
      onChange({
        ...settings,
        keybinds: { ...DEFAULT_KEYBINDS },
      });
      setRebindNotice({ text: 'All keybinds restored to tactical defaults.', swapped: false });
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
    setListeningAction(null);
    setRebindNotice(null);
    onChange({ ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_KEYBINDS } });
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
      <div className="tac-panel w-full rounded-sm overflow-hidden flex flex-col max-h-[min(86dvh,780px)] text-[#e8e4da]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[rgba(214,205,184,0.14)] bg-[#141716] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-sm bg-[#1a1e1b] border border-[#c98a2c]/45 flex items-center justify-center">
              <Sliders className="w-4 h-4 text-[#c98a2c]" />
            </div>
            <div>
              <h1
                id={titleId}
                className="font-display text-2xl font-bold tracking-wider uppercase text-[#e8e4da] leading-none"
              >
                Tactical Settings
              </h1>
              <p className="text-[11px] text-[#8e948f] mt-0.5">
                Changes apply live and save automatically
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onOpenSightAlignment && (
              <button
                type="button"
                data-testid="settings-edit-sight-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenSightAlignment();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider bg-[#c98a2c]/20 hover:bg-[#c98a2c]/32 border border-[#c98a2c]/70 text-[#f4d79e] rounded-sm transition-colors cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5 text-[#c98a2c]" />
                Edit Sight Alignment
              </button>
            )}
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close Settings"
              className="p-2 text-[#8e948f] hover:text-[#e8e4da] hover:bg-[#1a1e1b] rounded-sm transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Settings Categories"
          onKeyDown={handleTabKeyDown}
          className="flex items-center gap-1 px-4 pt-2 border-b border-[rgba(214,205,184,0.14)] bg-[#0b0d0e] overflow-x-auto flex-nowrap shrink-0"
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
                  setListeningAction(null);
                  setTab(t.id);
                }}
                data-testid={`settings-tab-${t.id}`}
                className={`tac-tab flex-none flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap rounded-t-sm ${
                  selected
                    ? 'text-[#c98a2c] bg-[#141716]'
                    : 'text-[#8e948f] hover:text-[#e8e4da] hover:bg-[#141716]/60'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${selected ? 'text-[#c98a2c]' : 'text-[#8e948f]'}`} />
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

              <div className="pt-2 border-t border-[rgba(214,205,184,0.12)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <SectionHeading title="Active Keybind Summary" />
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setTab('keybinds');
                    }}
                    className="text-[11px] font-bold uppercase tracking-wider text-[#c98a2c] hover:text-[#e8e4da] transition-colors cursor-pointer"
                  >
                    Customize Keybinds →
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    {
                      action: 'Move',
                      key: `${formatKeyCode(settings.keybinds.moveForward)} ${formatKeyCode(settings.keybinds.moveLeft)} ${formatKeyCode(settings.keybinds.moveBack)} ${formatKeyCode(settings.keybinds.moveRight)}`,
                    },
                    { action: 'Sprint', key: formatKeyCode(settings.keybinds.sprint) },
                    { action: 'Jump', key: formatKeyCode(settings.keybinds.jump) },
                    { action: 'Crouch / Slide', key: formatKeyCode(settings.keybinds.crouchSlide) },
                    { action: 'Fire / ADS', key: 'LMB / RMB' },
                    { action: 'Reload', key: formatKeyCode(settings.keybinds.reload) },
                    { action: 'Swap Weapon', key: formatKeyCode(settings.keybinds.swapWeapon) },
                    {
                      action: 'Lethal / Tactical',
                      key: `${formatKeyCode(settings.keybinds.lethal)} / ${formatKeyCode(settings.keybinds.tactical)}`,
                    },
                    { action: 'Quick Melee', key: formatKeyCode(settings.keybinds.melee) },
                    { action: 'Killstreak', key: formatKeyCode(settings.keybinds.killstreak) },
                    { action: 'Interact / Defuse', key: formatKeyCode(settings.keybinds.interact) },
                    { action: 'Scoreboard', key: formatKeyCode(settings.keybinds.scoreboard) },
                  ].map((kb) => (
                    <div
                      key={kb.action}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] text-xs"
                    >
                      <span className="text-[#8e948f] truncate">{kb.action}</span>
                      <kbd className="font-mono-num text-[11px] font-bold text-[#c98a2c] bg-[#141716] border border-[rgba(214,205,184,0.16)] px-1.5 py-0.5 rounded-sm shrink-0">
                        {kb.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: KEYBINDS */}
          {tab === 'keybinds' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.14)]">
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#e8e4da]">
                    Keyboard Controls Remapping
                  </div>
                  <p className="text-[11px] text-[#8e948f] mt-0.5">
                    Click any key badge to rebind. Press <span className="text-[#c8b58a] font-mono-num">ESC</span> to cancel. Duplicate keys swap automatically.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="reset-keybinds-btn"
                  onClick={resetKeybinds}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#e8e4da] bg-[#1a1e1b] hover:bg-[#242a25] border border-[rgba(214,205,184,0.2)] rounded-sm transition-colors cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#c98a2c]" />
                  Reset Keybinds
                </button>
              </div>

              {listeningAction && (
                <div
                  data-testid="keybind-listening-banner"
                  className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-sm bg-[#c98a2c]/15 border border-[#c98a2c]/60 text-xs text-[#e8e4da]"
                >
                  <span>
                    Listening for <strong className="text-[#c98a2c]">{KEYBIND_LABEL_BY_ACTION[listeningAction]}</strong> — press any key…
                  </span>
                  <button
                    type="button"
                    onClick={() => setListeningAction(null)}
                    className="text-[11px] font-mono-num uppercase text-[#c8b58a] hover:text-[#e8e4da] underline cursor-pointer"
                  >
                    Cancel (Esc)
                  </button>
                </div>
              )}

              {!listeningAction && rebindNotice && (
                <div
                  data-testid="keybind-notice"
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-sm border text-xs ${
                    rebindNotice.swapped
                      ? 'bg-[#c98a2c]/12 border-[#c98a2c]/45 text-[#e8e4da]'
                      : 'bg-[#1a1e1b] border-[#5a6b4c]/55 text-[#c8b58a]'
                  }`}
                >
                  {rebindNotice.swapped && <AlertTriangle className="w-3.5 h-3.5 text-[#c98a2c] shrink-0" />}
                  <span>{rebindNotice.text}</span>
                </div>
              )}

              <div className="space-y-4">
                {KEYBIND_CATEGORIES.map((category) => {
                  const items = KEYBIND_ACTION_META.filter((m) => m.category === category);
                  return (
                    <div key={category} className="space-y-2">
                      <SectionHeading title={category} />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {items.map((item) => {
                          const isListening = listeningAction === item.action;
                          const boundCode = (settings.keybinds ?? DEFAULT_KEYBINDS)[item.action];
                          const isCustom = boundCode !== DEFAULT_KEYBINDS[item.action];
                          return (
                            <div
                              key={item.action}
                              className={`flex items-center justify-between gap-3 px-3.5 py-2 rounded-sm border transition-colors ${
                                isListening
                                  ? 'bg-[#1a1e1b] border-[#c98a2c]'
                                  : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] hover:border-[rgba(214,205,184,0.25)]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-[#e8e4da] truncate">
                                  {item.label}
                                </div>
                                {isCustom && !isListening && (
                                  <div className="text-[10px] font-mono-num text-[#8e948f]">
                                    Default: {formatKeyCode(DEFAULT_KEYBINDS[item.action])}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                data-testid={`keybind-btn-${item.action}`}
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  setRebindNotice(null);
                                  setListeningAction((prev) => (prev === item.action ? null : item.action));
                                }}
                                className={`min-w-[84px] px-2.5 py-1.5 rounded-sm border font-mono-num text-[11px] font-bold uppercase tracking-wider text-center transition-colors cursor-pointer shrink-0 ${
                                  isListening
                                    ? 'bg-[#c98a2c] border-[#e8e4da] text-[#0b0d0e] animate-pulse'
                                    : isCustom
                                    ? 'bg-[#1a1e1b] border-[#c98a2c]/70 text-[#c98a2c] hover:bg-[#232824]'
                                    : 'bg-[#141716] border-[rgba(214,205,184,0.2)] text-[#e8e4da] hover:border-[#c98a2c]/60 hover:text-[#c98a2c]'
                                }`}
                              >
                                {isListening ? 'Press any key…' : formatKeyCode(boundCode)}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* TAB 2: CONTROLLER */}
          {tab === 'controller' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.14)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      controllerStatus.connected ? 'bg-[#8ca478]' : 'bg-[#8e948f]/40'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#e8e4da] flex items-center gap-2">
                      <span>{controllerBadgeText}</span>
                      {controllerStatus.connected && (
                        <span className="text-[10px] font-mono-num text-[#8ca478]">· LIVE</span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#8e948f] truncate">
                      {controllerStatus.connected
                        ? controllerStatus.controllerName
                        : 'Connect an Xbox or PlayStation controller and press any button to activate.'}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono-num text-[#8e948f] uppercase">
                  HTML5 Gamepad API
                </span>
              </div>

              {controllerDiag.connected && (
                <div className="px-3.5 py-2.5 rounded-sm bg-[#0b0d0e] border border-[#5a6b4c]/50 font-mono-num text-[11px] text-[#c8b58a] space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#8ca478] font-bold uppercase tracking-wider">Live Input Tester</span>
                    <span className="text-[#8e948f]">
                      Mapping: <strong className="text-[#e8e4da]">{controllerDiag.mapping}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[#8e948f]">
                    <span>
                      LT/L2: <strong className="text-[#c98a2c]">{controllerDiag.ltValue.toFixed(2)}</strong>
                    </span>
                    <span>
                      RT/R2: <strong className="text-[#c98a2c]">{controllerDiag.rtValue.toFixed(2)}</strong>
                    </span>
                    <span>
                      Buttons:{' '}
                      <strong className="text-[#e8e4da]">
                        {controllerDiag.pressedButtons.length > 0 ? controllerDiag.pressedButtons.join(', ') : 'none'}
                      </strong>
                    </span>
                  </div>
                  <div className="text-[#8e948f] truncate">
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
                        className={`text-left px-3.5 py-2.5 rounded-sm border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                            : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#c8b58a] hover:border-[rgba(214,205,184,0.28)]'
                        }`}
                      >
                        <div className="text-xs font-bold uppercase tracking-wider flex items-center justify-between">
                          <span>{c.label}</span>
                          {active && <span className="w-1.5 h-1.5 rounded-full bg-[#c98a2c]" />}
                        </div>
                        <p className="text-[11px] text-[#8e948f] mt-1 leading-snug">{c.desc}</p>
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
                        className={`text-left px-3.5 py-2.5 rounded-sm border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                            : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#c8b58a] hover:border-[rgba(214,205,184,0.28)]'
                        }`}
                      >
                        <div className="text-xs font-bold uppercase tracking-wider">{opt.label}</div>
                        <div className="text-[11px] text-[#8e948f] mt-0.5">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  {controllerBindings.map((b) => (
                    <div
                      key={b.action}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] text-xs"
                    >
                      <span className="text-[#8e948f] truncate">{b.label}</span>
                      <span className="font-mono-num text-[11px] font-bold text-[#c98a2c] bg-[#141716] border border-[rgba(214,205,184,0.16)] px-2 py-0.5 rounded-sm shrink-0">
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
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.14)]">
                <div>
                  <div className="text-sm font-semibold text-[#e8e4da]">Audio Calibration Check</div>
                  <p className="text-xs text-[#8e948f]">
                    Plays a brief footstep, rifle crack, hitmarker ping, and radio chime through your active mix.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTestSound}
                  className={`flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-sm transition-colors cursor-pointer shrink-0 ${
                    testingAudio
                      ? 'bg-[#5a6b4c] text-[#e8e4da]'
                      : 'bg-[#c98a2c] hover:bg-[#d89b3c] text-[#0b0d0e]'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {testingAudio ? 'Playing Test...' : 'Play Test Sound'}
                </button>
              </div>

              <div className="px-4 py-3 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.14)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label htmlFor="set-audio-output" className="text-xs font-bold uppercase tracking-wider text-[#e8e4da]">
                      Audio Output Device
                    </label>
                    <p className="text-[11px] text-[#8e948f]">
                      Select Bluetooth headphones, wired headset, or device speakers (Chrome / Edge / ChromeOS).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      refreshAudioDevices();
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-[#c98a2c] bg-[#141716] hover:bg-[#1a1e1b] border border-[#c98a2c]/40 rounded-sm cursor-pointer shrink-0"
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
                  className="w-full px-3 py-2 text-xs bg-[#141716] border border-[rgba(214,205,184,0.16)] rounded-sm text-[#e8e4da] focus:outline-none focus:border-[#c98a2c]"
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
                        className={`text-left px-3.5 py-2.5 rounded-sm border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                            : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#c8b58a] hover:border-[rgba(214,205,184,0.28)]'
                        }`}
                      >
                        <div className="text-xs font-bold uppercase tracking-wider flex items-center justify-between">
                          <span>{mix.label}</span>
                          {active && <span className="w-1.5 h-1.5 rounded-full bg-[#c98a2c]" />}
                        </div>
                        <p className="text-[11px] text-[#8e948f] mt-0.5 leading-snug">{mix.desc}</p>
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
                        className={`px-3 py-2.5 rounded-sm border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                            : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#c8b58a] hover:border-[rgba(214,205,184,0.28)]'
                        }`}
                      >
                        <div className="text-xs font-bold uppercase tracking-wider">{opt.label}</div>
                        <div className="text-[10px] font-mono-num text-[#8e948f] mt-0.5">{opt.detail}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-[rgba(214,205,184,0.12)] space-y-3.5">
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
                    <label htmlFor="set-fps-cap" className="text-sm font-medium text-[#e8e4da]">
                      Frame Rate Cap
                    </label>
                    <p className="text-xs text-[#8e948f]">Limit maximum render framerate to save power or match refresh rate.</p>
                  </div>
                  <select
                    id="set-fps-cap"
                    value={settings.fpsCap}
                    onChange={(e) => patch('fpsCap', Number(e.target.value))}
                    className="bg-[#141716] border border-[rgba(214,205,184,0.18)] rounded-sm px-3 py-2 text-xs font-mono-num text-[#e8e4da] focus:outline-none focus:border-[#c98a2c] cursor-pointer"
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
                        className={`px-3 py-2.5 rounded-sm border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                            : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#c8b58a] hover:border-[rgba(214,205,184,0.28)]'
                        }`}
                      >
                        <div className="text-xs font-bold uppercase tracking-wider">{opt.label}</div>
                        <div className="text-[10px] font-mono-num text-[#8e948f] mt-0.5">{opt.detail}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[rgba(214,205,184,0.12)]">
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
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-t border-[rgba(214,205,184,0.14)] bg-[#141716] shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetCurrentTab}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#e8e4da] bg-[#1a1e1b] hover:bg-[#242a25] border border-[rgba(214,205,184,0.16)] rounded-sm transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#c98a2c]" />
              Reset {activeTabMeta.shortLabel} Defaults
            </button>
            <button
              type="button"
              onClick={resetAllSettings}
              className="px-3.5 py-2 text-xs font-semibold text-[#8e948f] hover:text-[#d46255] border border-[rgba(214,205,184,0.14)] hover:border-[#b83a2d]/50 rounded-sm transition-colors cursor-pointer"
            >
              Reset All
            </button>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="px-6 py-2 text-xs font-bold uppercase tracking-wider bg-[#c98a2c] hover:bg-[#d89b3c] text-[#0b0d0e] rounded-sm transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
};

const SectionHeading: React.FC<{ title: string }> = ({ title }) => (
  <h2 className="font-display text-sm font-bold uppercase tracking-widest text-[#c98a2c]">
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
          <label htmlFor={id} className="text-sm font-medium text-[#e8e4da] block">
            {label}
          </label>
          {hint && <span className="text-[11px] text-[#8e948f] block">{hint}</span>}
        </div>
        <span className="text-xs font-mono-num font-bold text-[#c98a2c] shrink-0">{valueText}</span>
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
      <label htmlFor={id} className="text-sm font-medium text-[#e8e4da] block cursor-pointer">
        {label}
      </label>
      <p className="text-xs text-[#8e948f]">{desc}</p>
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
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c98a2c] ${
        checked
          ? 'bg-[#c98a2c] border-[#c8b58a]'
          : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.2)]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-[#e8e4da] shadow transition-transform ${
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
  <div className="flex flex-col gap-1.5 p-3 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)]">
    <span className="text-xs font-semibold text-[#e8e4da]">{label}</span>
    <div className="grid grid-cols-2 gap-1 bg-[#141716] p-0.5 rounded-sm border border-[rgba(214,205,184,0.12)]">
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
            className={`py-1.5 text-[11px] font-bold uppercase tracking-wider rounded-sm transition-colors cursor-pointer ${
              active
                ? 'bg-[#c98a2c] text-[#0b0d0e]'
                : 'text-[#8e948f] hover:text-[#e8e4da]'
            }`}
          >
            {mode}
          </button>
        );
      })}
    </div>
  </div>
);
