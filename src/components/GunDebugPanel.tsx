import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Hand,
  Lock,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { WEAPON_REGISTRY } from '../data/weapons';
import {
  computeAutoWeaponOverride,
  WEAPON_MODEL_OVERRIDES,
  WeaponModelOverride,
} from '../game/viewmodel';
import { OpticId } from '../types/game';
import {
  buildTuningFromOverride,
  clampAlignmentNumber,
  computeNudgedValue,
  formatAllWeaponOverridesJson,
  formatSingleWeaponOverrideJson,
  getDefaultReticleTuning,
  loadAllSavedAlignments,
  loadAllSavedReticles,
  loadEffectiveReticleTuning,
  loadSavedAlignment,
  makeWeaponOpticReticleKey,
  normalizeHexColor,
  OPTIC_RETICLE_CATALOG,
  resetReticleTuning,
  resetSavedAlignment,
  resolveActiveReticleKey,
  RETICLE_COLOR_PRESETS,
  RETICLE_STYLE_OPTIONS,
  ReticleStyle,
  ReticleTuning,
  roundAlignmentNumber,
  saveReticleTuning,
  saveWeaponAlignment,
  SightAlignmentTuning,
  Vec3Tuple,
} from '../utils/sightAlignmentStorage';

export interface GunDebugPanelProps {
  inMatch: boolean;
  initialWeaponId?: string;
  initialOpticId?: OpticId;
  onDeployTestRange: (weaponId: string, opticId: OpticId) => void;
  onSelectWeapon: (
    weaponId: string,
    opticId: OpticId,
    tuning?: SightAlignmentTuning,
    reticleTuning?: ReticleTuning | null,
  ) => void;
  onSetAdsLock: (locked: boolean | null) => void;
  onSetFreezeSway: (freeze: boolean) => void;
  onApplyTuning: (tuning: SightAlignmentTuning) => void;
  onApplyReticleTuning?: (tuning: ReticleTuning | null) => void;
  onClose?: () => void;
}

const BUILTIN_OPTIC_ENTRIES = OPTIC_RETICLE_CATALOG.filter((o) => o.group === 'builtin');
const GLB_OPTIC_ENTRIES = OPTIC_RETICLE_CATALOG.filter((o) => o.group === 'glb');
const RAIL_OPTIC_ENTRIES = OPTIC_RETICLE_CATALOG.filter((o) => o.group === 'rail');

function getWeaponDefaultFov(weaponId: string): number {
  const def = WEAPON_REGISTRY.find((w) => w.id === weaponId);
  return def?.adsZoomFov ?? 55;
}

function getBaseOverride(weaponId: string): WeaponModelOverride {
  const existing = WEAPON_MODEL_OVERRIDES[weaponId];
  if (existing) return existing;
  const def = WEAPON_REGISTRY.find((w) => w.id === weaponId);
  return computeAutoWeaponOverride(def?.weaponClass ?? 'AR');
}

function loadWeaponInitialTuning(weaponId: string): SightAlignmentTuning {
  const base = getBaseOverride(weaponId);
  const fallback = buildTuningFromOverride(base, getWeaponDefaultFov(weaponId));
  const saved = loadSavedAlignment(weaponId, fallback);
  return saved ? { ...saved, showHands: true } : fallback;
}

interface PrecisionControlRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  decimals?: number;
  onChange: (next: number) => void;
}

const PrecisionControlRow: React.FC<PrecisionControlRowProps> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  unit = '',
  decimals = 3,
  onChange,
}) => {
  const [draft, setDraft] = useState<string>(value.toFixed(decimals));
  const [isEditingText, setIsEditingText] = useState(false);

  useEffect(() => {
    if (!isEditingText) {
      setDraft(value.toFixed(decimals));
    }
  }, [value, decimals, isEditingText]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const next = computeNudgedValue(value, 1, step, min, max, e.shiftKey, decimals);
      onChange(next);
      setDraft(next.toFixed(decimals));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      const next = computeNudgedValue(value, -1, step, min, max, e.shiftKey, decimals);
      onChange(next);
      setDraft(next.toFixed(decimals));
    } else {
      e.stopPropagation();
    }
  };

  const commitDraft = (raw: string) => {
    const parsed = parseFloat(raw);
    if (Number.isFinite(parsed)) {
      const clamped = roundAlignmentNumber(clampAlignmentNumber(parsed, min, max), decimals);
      onChange(clamped);
      setDraft(clamped.toFixed(decimals));
    } else {
      setDraft(value.toFixed(decimals));
    }
  };

  return (
    <div className="flex items-center gap-1.5 text-[11px]">
      <label
        htmlFor={`${id}-range`}
        className="w-12 shrink-0 font-mono text-[10px] uppercase text-[#a7a194] truncate"
        title={label}
      >
        {label}
      </label>
      <input
        id={`${id}-range`}
        data-testid={`${id}-slider`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={clampAlignmentNumber(value, min, max)}
        onChange={(e) => onChange(roundAlignmentNumber(parseFloat(e.target.value), decimals))}
        onKeyDown={handleKeyDown}
        className="h-1.5 flex-1 cursor-pointer accent-[#c98a2c]"
      />
      <div className="relative flex items-center shrink-0">
        <input
          id={`${id}-num`}
          data-testid={`${id}-input`}
          type="text"
          inputMode="decimal"
          value={draft}
          onFocus={(e) => {
            setIsEditingText(true);
            e.target.select();
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const parsed = parseFloat(raw);
            if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
              onChange(roundAlignmentNumber(parsed, decimals));
            }
          }}
          onBlur={() => {
            setIsEditingText(false);
            commitDraft(draft);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft(draft);
              (e.target as HTMLInputElement).blur();
              return;
            }
            handleKeyDown(e);
          }}
          className="w-[62px] border border-[#d6cdb8]/20 bg-[#111513] px-1.5 py-0.5 text-right font-mono text-[10px] text-[#e8e4da] focus:border-[#c98a2c] focus:outline-none"
        />
        {unit && (
          <span className="ml-0.5 w-2.5 text-[9px] font-mono text-[#8e948f]">{unit}</span>
        )}
      </div>
    </div>
  );
};

export const GunDebugPanel: React.FC<GunDebugPanelProps> = ({
  inMatch,
  initialWeaponId,
  initialOpticId,
  onDeployTestRange,
  onSelectWeapon,
  onSetAdsLock,
  onSetFreezeSway,
  onApplyTuning,
  onApplyReticleTuning,
  onClose,
}) => {
  const startWeaponId =
    initialWeaponId && WEAPON_REGISTRY.some((w) => w.id === initialWeaponId)
      ? initialWeaponId
      : WEAPON_REGISTRY[0]?.id ?? 'ar_vx4';
  const startOpticId: OpticId = initialOpticId ?? 'iron';
  const startReticleKey = resolveActiveReticleKey(startWeaponId, startOpticId);
  const startReticleLoaded = startReticleKey
    ? loadEffectiveReticleTuning(startReticleKey, startWeaponId)
    : null;

  const [weaponId, setWeaponId] = useState<string>(startWeaponId);
  const [opticId, setOpticId] = useState<OpticId>(startOpticId);
  const [viewMode, setViewMode] = useState<'ads' | 'hipfire'>('ads');
  const [freezeSway, setFreezeSway] = useState<boolean>(true);
  const [showCenterCrosshair, setShowCenterCrosshair] = useState<boolean>(true);
  const [handTab, setHandTab] = useState<'right' | 'left'>('right');
  const [tuning, setTuning] = useState<SightAlignmentTuning>(() =>
    loadWeaponInitialTuning(startWeaponId),
  );
  const [savedIds, setSavedIds] = useState<Record<string, SightAlignmentTuning>>(() =>
    loadAllSavedAlignments(),
  );

  // Per-optic reticle state (placement, size, color, glow intensity, style + optional per-weapon override)
  const [savedReticles, setSavedReticles] = useState<Record<string, ReticleTuning>>(() =>
    loadAllSavedReticles(),
  );
  const [reticleScope, setReticleScope] = useState<'global' | 'weapon'>(
    startReticleLoaded?.source === 'weapon_override' ? 'weapon' : 'global',
  );
  const [reticleTuning, setReticleTuning] = useState<ReticleTuning>(() =>
    startReticleLoaded?.tuning ?? getDefaultReticleTuning(startReticleKey ?? 'red_dot_sight'),
  );
  const [hexDraft, setHexDraft] = useState<string>(
    (startReticleLoaded?.tuning.color ?? '#ff2218').toUpperCase(),
  );

  const [copyFeedback, setCopyFeedback] = useState<'none' | 'single' | 'all'>('none');
  const [exportPreview, setExportPreview] = useState<{ mode: 'single' | 'all'; text: string } | null>(
    null,
  );

  const onSelectWeaponRef = useRef(onSelectWeapon);
  const onSetAdsLockRef = useRef(onSetAdsLock);
  const onSetFreezeSwayRef = useRef(onSetFreezeSway);
  const onApplyTuningRef = useRef(onApplyTuning);
  const onApplyReticleTuningRef = useRef(onApplyReticleTuning);
  onSelectWeaponRef.current = onSelectWeapon;
  onSetAdsLockRef.current = onSetAdsLock;
  onSetFreezeSwayRef.current = onSetFreezeSway;
  onApplyTuningRef.current = onApplyTuning;
  onApplyReticleTuningRef.current = onApplyReticleTuning;

  const tuningRef = useRef<SightAlignmentTuning>(tuning);
  tuningRef.current = tuning;
  const reticleTuningRef = useRef<ReticleTuning>(reticleTuning);
  reticleTuningRef.current = reticleTuning;

  const activeReticleKey = resolveActiveReticleKey(weaponId, opticId);
  const isBuiltInOptic = Boolean(activeReticleKey && activeReticleKey.startsWith('builtin_'));
  const activeReticleStorageKey = activeReticleKey
    ? reticleScope === 'weapon' && !isBuiltInOptic
      ? makeWeaponOpticReticleKey(weaponId, activeReticleKey)
      : activeReticleKey
    : null;

  // Keep hex text box synced whenever active reticle changes
  useEffect(() => {
    setHexDraft(reticleTuning.color.toUpperCase());
  }, [reticleTuning.color]);

  // Lock camera view mode (Hipfire / ADS) & Freeze Sway while editor is active
  useEffect(() => {
    if (!inMatch) return;
    onSetAdsLockRef.current(viewMode === 'ads');
    onSetFreezeSwayRef.current(freezeSway);
  }, [inMatch, viewMode, freezeSway]);

  // Restore clean live camera & sway ONLY on actual unmount
  useEffect(() => {
    return () => {
      onSetAdsLockRef.current(null);
      onSetFreezeSwayRef.current(false);
    };
  }, []);

  // Apply weapon alignment tuning live whenever weapon enters match or tuning updates
  useEffect(() => {
    if (!inMatch) return;
    onApplyTuningRef.current(tuning);
  }, [inMatch, tuning]);

  // Apply active optic reticle tuning live at 60 FPS
  useEffect(() => {
    if (!inMatch || !activeReticleKey) return;
    onApplyReticleTuningRef.current?.(reticleTuning);
  }, [inMatch, activeReticleKey, reticleTuning]);

  // Update gun tuning + auto-save immediately to localStorage (except editor-only showHands toggle)
  const commitTuning = useCallback(
    (updater: (prev: SightAlignmentTuning) => SightAlignmentTuning, persist = true) => {
      const next = updater(tuningRef.current);
      tuningRef.current = next;
      setTuning(next);
      if (persist) {
        const updatedMap = saveWeaponAlignment(weaponId, next);
        setSavedIds(updatedMap);
      }
      if (inMatch) {
        onApplyTuningRef.current(next);
      }
    },
    [inMatch, weaponId],
  );

  // Update active optic reticle + auto-save immediately to localStorage
  const commitReticleTuning = useCallback(
    (updater: (prev: ReticleTuning) => ReticleTuning) => {
      if (!activeReticleKey || !activeReticleStorageKey) return;
      const next = updater(reticleTuningRef.current);
      reticleTuningRef.current = next;
      setReticleTuning(next);
      const updatedMap = saveReticleTuning(activeReticleStorageKey, next);
      setSavedReticles(updatedMap);
      if (inMatch) {
        onApplyReticleTuningRef.current?.(next);
      }
    },
    [activeReticleKey, activeReticleStorageKey, inMatch],
  );

  const syncReticleStateForSelection = useCallback(
    (nextWeaponId: string, nextOpticId: OpticId): ReticleTuning | null => {
      const nextKey = resolveActiveReticleKey(nextWeaponId, nextOpticId);
      if (!nextKey) return null;
      const loaded = loadEffectiveReticleTuning(nextKey, nextWeaponId);
      const builtIn = nextKey.startsWith('builtin_');
      setReticleScope(!builtIn && loaded.source === 'weapon_override' ? 'weapon' : 'global');
      reticleTuningRef.current = loaded.tuning;
      setReticleTuning(loaded.tuning);
      return loaded.tuning;
    },
    [],
  );

  const handleWeaponChange = useCallback(
    (nextWeaponId: string) => {
      const nextTuning = loadWeaponInitialTuning(nextWeaponId);
      const nextReticle = syncReticleStateForSelection(nextWeaponId, opticId);
      tuningRef.current = nextTuning;
      setWeaponId(nextWeaponId);
      setTuning(nextTuning);
      setExportPreview(null);
      if (inMatch) {
        onSelectWeaponRef.current(nextWeaponId, opticId, nextTuning, nextReticle);
        onApplyTuningRef.current(nextTuning);
        if (nextReticle) onApplyReticleTuningRef.current?.(nextReticle);
      }
    },
    [inMatch, opticId, syncReticleStateForSelection],
  );

  // Unified Optic / Sight selector handler (supports built-in weapon optics, 3D GLB optics, rail optics, and iron sights)
  const handleOpticSelectorChange = useCallback(
    (selectedValue: string) => {
      setExportPreview(null);

      // 1. Selecting a Built-in Weapon Optic jumps straight to that weapon's built-in sight
      const builtInEntry = BUILTIN_OPTIC_ENTRIES.find((entry) => entry.id === selectedValue);
      if (builtInEntry && builtInEntry.weaponId) {
        const targetWeapon = builtInEntry.weaponId;
        const targetOptic: OpticId = 'iron';
        const nextTuning = loadWeaponInitialTuning(targetWeapon);
        const nextReticle = syncReticleStateForSelection(targetWeapon, targetOptic);
        tuningRef.current = nextTuning;
        setWeaponId(targetWeapon);
        setOpticId(targetOptic);
        setTuning(nextTuning);
        if (inMatch) {
          onSelectWeaponRef.current(targetWeapon, targetOptic, nextTuning, nextReticle);
          onApplyTuningRef.current(nextTuning);
          if (nextReticle) onApplyReticleTuningRef.current?.(nextReticle);
        }
        return;
      }

      // 2. Selecting a standalone GLB / Rail optic or Iron Sights
      const nextOptic = selectedValue as OpticId;
      // If currently on a permanent built-in optic rifle (AR-15 / P90), switch to a rail-compatible rifle so the chosen optic mounts cleanly
      const needsRailWeapon =
        nextOptic !== 'iron' && (weaponId === 'ar_vx4' || weaponId === 'smg_p90_pdw');
      const targetWeapon = needsRailWeapon ? 'ar_an94' : weaponId;
      const nextTuning = needsRailWeapon ? loadWeaponInitialTuning(targetWeapon) : tuningRef.current;
      const nextReticle = syncReticleStateForSelection(targetWeapon, nextOptic);

      if (needsRailWeapon) {
        tuningRef.current = nextTuning;
        setWeaponId(targetWeapon);
        setTuning(nextTuning);
      }
      setOpticId(nextOptic);

      if (inMatch) {
        onSelectWeaponRef.current(targetWeapon, nextOptic, nextTuning, nextReticle);
        onApplyTuningRef.current(nextTuning);
        onApplyReticleTuningRef.current?.(nextReticle);
      }
    },
    [inMatch, syncReticleStateForSelection, weaponId],
  );

  const handleReticleScopeChange = useCallback(
    (nextScope: 'global' | 'weapon') => {
      if (!activeReticleKey || isBuiltInOptic) return;
      setReticleScope(nextScope);
      const all = loadAllSavedReticles();
      const scopedKey = makeWeaponOpticReticleKey(weaponId, activeReticleKey);
      const fallback = getDefaultReticleTuning(activeReticleKey);
      const loaded =
        nextScope === 'weapon'
          ? all[scopedKey] ?? all[activeReticleKey] ?? fallback
          : all[activeReticleKey] ?? fallback;
      reticleTuningRef.current = loaded;
      setReticleTuning(loaded);
      if (inMatch) {
        onApplyReticleTuningRef.current?.(loaded);
      }
    },
    [activeReticleKey, inMatch, isBuiltInOptic, weaponId],
  );

  const handleResetThisOptic = useCallback(() => {
    if (!activeReticleKey || !activeReticleStorageKey) return;
    const updatedMap = resetReticleTuning(activeReticleStorageKey);
    setSavedReticles(updatedMap);
    // If resetting a per-weapon override, fall back cleanly to global optic setting or default
    const freshLoaded = loadEffectiveReticleTuning(activeReticleKey, weaponId);
    if (reticleScope === 'weapon' && freshLoaded.source !== 'weapon_override') {
      setReticleScope('global');
    }
    reticleTuningRef.current = freshLoaded.tuning;
    setReticleTuning(freshLoaded.tuning);
    setExportPreview(null);
    if (inMatch) {
      onApplyReticleTuningRef.current?.(freshLoaded.tuning);
    }
  }, [activeReticleKey, activeReticleStorageKey, inMatch, reticleScope, weaponId]);

  const handleResetThisGun = useCallback(() => {
    const updatedMap = resetSavedAlignment(weaponId);
    setSavedIds(updatedMap);
    const base = getBaseOverride(weaponId);
    const fresh = buildTuningFromOverride(base, getWeaponDefaultFov(weaponId));
    tuningRef.current = fresh;
    setTuning(fresh);
    setExportPreview(null);
    if (inMatch) {
      onApplyTuningRef.current(fresh);
    }
  }, [inMatch, weaponId]);

  const singleWeaponJson = useMemo(() => {
    const activeReticleExport =
      activeReticleStorageKey && savedReticles[activeReticleStorageKey]
        ? { key: activeReticleStorageKey, tuning: reticleTuning }
        : activeReticleKey
        ? { key: activeReticleStorageKey ?? activeReticleKey, tuning: reticleTuning }
        : null;
    return formatSingleWeaponOverrideJson(
      weaponId,
      getBaseOverride(weaponId),
      tuning,
      activeReticleExport,
    );
  }, [weaponId, tuning, activeReticleKey, activeReticleStorageKey, savedReticles, reticleTuning]);

  const allWeaponsJson = useMemo(() => {
    const mergedMap: Record<string, SightAlignmentTuning> = {
      ...savedIds,
      [weaponId]: { ...tuning, showHands: true },
    };
    const mergedReticles: Record<string, ReticleTuning> = { ...savedReticles };
    if (activeReticleStorageKey && savedReticles[activeReticleStorageKey]) {
      mergedReticles[activeReticleStorageKey] = reticleTuning;
    }
    return formatAllWeaponOverridesJson(
      WEAPON_REGISTRY.map((w) => w.id),
      getBaseOverride,
      getWeaponDefaultFov,
      mergedMap,
      mergedReticles,
    );
  }, [savedIds, weaponId, tuning, savedReticles, activeReticleStorageKey, reticleTuning]);

  const copyToClipboard = useCallback(async (text: string, kind: 'single' | 'all') => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {
      // Fallback: show export preview textarea so user can copy directly
    }
    setExportPreview({ mode: kind, text });
    setCopyFeedback(kind);
    window.setTimeout(() => setCopyFeedback('none'), 2000);
  }, []);

  const handleClose = useCallback(() => {
    // Ensure hands are restored before closing if user hid them during alignment
    if (tuningRef.current.showHands === false && inMatch) {
      onApplyTuningRef.current({ ...tuningRef.current, showHands: true });
    }
    onSetAdsLockRef.current(null);
    onSetFreezeSwayRef.current(false);
    onClose?.();
  }, [inMatch, onClose]);

  const activePosField: 'adsOffset' | 'hipOffset' = viewMode === 'ads' ? 'adsOffset' : 'hipOffset';
  const activeRotField: 'adsRotationDeg' | 'hipRotationDeg' =
    viewMode === 'ads' ? 'adsRotationDeg' : 'hipRotationDeg';
  const activePos = tuning[activePosField];
  const activeRot = tuning[activeRotField];

  const activeHandPosField: 'rightHandOffset' | 'leftHandOffset' =
    handTab === 'right' ? 'rightHandOffset' : 'leftHandOffset';
  const activeHandRotField: 'rightHandRotationDeg' | 'leftHandRotationDeg' =
    handTab === 'right' ? 'rightHandRotationDeg' : 'leftHandRotationDeg';
  const activeHandPos = tuning[activeHandPosField];
  const activeHandRot = tuning[activeHandRotField];

  const updateVec3Field = (
    field:
      | 'hipOffset'
      | 'hipRotationDeg'
      | 'adsOffset'
      | 'adsRotationDeg'
      | 'rightHandOffset'
      | 'rightHandRotationDeg'
      | 'leftHandOffset'
      | 'leftHandRotationDeg',
    index: 0 | 1 | 2,
    val: number,
  ) => {
    commitTuning((prev) => {
      const nextTuple: Vec3Tuple = [...prev[field]] as Vec3Tuple;
      nextTuple[index] = val;
      return { ...prev, [field]: nextTuple };
    });
  };

  const updateReticleOffsetAxis = (index: 0 | 1 | 2, val: number) => {
    commitReticleTuning((prev) => {
      const nextOffset: Vec3Tuple = [...prev.offset] as Vec3Tuple;
      nextOffset[index] = val;
      return { ...prev, offset: nextOffset };
    });
  };

  const isCurrentGunSaved = Boolean(savedIds[weaponId]);
  const isCurrentOpticSaved = Boolean(activeReticleStorageKey && savedReticles[activeReticleStorageKey]);
  const savedCount = Object.keys(savedIds).length;
  const savedReticleCount = Object.keys(savedReticles).length;
  const activeFovValue = tuning.adsZoomFov ?? getWeaponDefaultFov(weaponId);
  const opticSelectValue = activeReticleKey && activeReticleKey.startsWith('builtin_')
    ? activeReticleKey
    : opticId;
  const activeOpticCatalogEntry = activeReticleKey
    ? OPTIC_RETICLE_CATALOG.find((e) => e.id === activeReticleKey)
    : null;

  return (
    <>
      {/* Razor-sharp 1px Screen-Center (0, 0) Crosshair + Glowing Center Dot */}
      {inMatch && showCenterCrosshair && (
        <div
          data-testid="sight-center-crosshair"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center"
          aria-hidden="true"
        >
          <div className="relative h-12 w-12">
            <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-cyan-300/70" />
            <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-cyan-300/70" />
            <div
              className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff2a1f]"
              style={{ boxShadow: '0 0 6px 1px rgba(255,42,31,0.95), 0 0 2px #ffffff' }}
            />
          </div>
        </div>
      )}

      {/* Clean Semi-Transparent Right-Docked Sight Alignment Editor */}
      <aside
        data-testid="gun-debug-panel"
        aria-label="Sight Alignment Editor"
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        className="pointer-events-auto fixed right-2.5 top-2.5 z-50 flex w-[344px] max-h-[calc(100vh-20px)] flex-col border border-[#d6cdb8]/22 bg-[#0b0e0d]/84 text-[#e8e4da] shadow-2xl backdrop-blur-md"
      >
        {/* Top Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#d6cdb8]/16 bg-[#131715]/92 px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sliders className="h-3.5 w-3.5 shrink-0 text-[#c98a2c]" />
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#e8e4da] leading-tight truncate">
                Sight Alignment Editor
              </div>
              <div className="flex items-center gap-1.5 text-[9px] font-mono text-[#8e948f]">
                <span>{isCurrentGunSaved || isCurrentOpticSaved ? 'Auto-Saved' : 'Default'}</span>
                <span>·</span>
                <span>{savedCount} guns</span>
                <span>·</span>
                <span>{savedReticleCount} optics</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="sight-toggle-crosshair"
              onClick={() => setShowCenterCrosshair((v) => !v)}
              title="Toggle (0,0) Center Hairline & Dot"
              className={`border p-1 transition cursor-pointer ${
                showCenterCrosshair
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                  : 'border-[#d6cdb8]/20 bg-[#1a1e1b] text-[#8e948f]'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
            {onClose && (
              <button
                type="button"
                data-testid="sight-close-btn"
                onClick={handleClose}
                title="Close & Return"
                className="border border-[#d6cdb8]/20 bg-[#1a1e1b] p-1 text-[#c8b58a] hover:bg-[#262d28] hover:text-[#e8e4da] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Controls Body */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2.5">
          {!inMatch && (
            <button
              type="button"
              data-testid="gun-debug-deploy"
              onClick={() => onDeployTestRange(weaponId, opticId)}
              className="flex w-full items-center justify-center gap-2 border border-[#c98a2c] bg-[#c98a2c]/22 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#f4d79e] transition hover:bg-[#c98a2c]/32 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              Deploy Live Viewport
            </button>
          )}

          {/* Weapon & Optic / Sight Selectors */}
          <div className="grid grid-cols-1 gap-1.5">
            <div>
              <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#c8b58a]">
                Weapon ({WEAPON_REGISTRY.length} Models)
              </label>
              <select
                data-testid="gun-debug-weapon-select"
                aria-label="Select Weapon Model"
                value={weaponId}
                onChange={(e) => handleWeaponChange(e.target.value)}
                className="w-full border border-[#d6cdb8]/20 bg-[#121614] px-2 py-1 text-xs font-medium text-[#e8e4da] focus:border-[#c98a2c] focus:outline-none cursor-pointer"
              >
                {WEAPON_REGISTRY.map((w) => (
                  <option key={w.id} value={w.id}>
                    {savedIds[w.id] ? '★ ' : ''}
                    {w.name} ({w.id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#c8b58a]">
                Optic / Sight ({OPTIC_RETICLE_CATALOG.length} Reticles)
              </label>
              <select
                data-testid="gun-debug-optic-select"
                aria-label="Select Optic or Built-in Sight"
                value={opticSelectValue}
                onChange={(e) => handleOpticSelectorChange(e.target.value)}
                className="w-full border border-[#d6cdb8]/20 bg-[#121614] px-2 py-1 text-xs font-medium text-[#e8e4da] focus:border-[#c98a2c] focus:outline-none cursor-pointer"
              >
                <optgroup label="Built-in Weapon Optics">
                  {BUILTIN_OPTIC_ENTRIES.map((o) => (
                    <option key={o.id} value={o.id}>
                      {savedReticles[o.id] ? '★ ' : ''}
                      {o.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="3D GLB Optics">
                  {GLB_OPTIC_ENTRIES.map((o) => (
                    <option key={o.id} value={o.id}>
                      {savedReticles[o.id] || savedReticles[makeWeaponOpticReticleKey(weaponId, o.id)]
                        ? '★ '
                        : ''}
                      {o.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Reflex & Holographic Sights">
                  {RAIL_OPTIC_ENTRIES.map((o) => (
                    <option key={o.id} value={o.id}>
                      {savedReticles[o.id] || savedReticles[makeWeaponOpticReticleKey(weaponId, o.id)]
                        ? '★ '
                        : ''}
                      {o.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Factory Sights">
                  <option value="iron">Iron Sights (No Optic)</option>
                </optgroup>
              </select>
            </div>
          </div>

          {/* View Mode (Hipfire / ADS) + Freeze Sway & Breathing */}
          <div className="flex items-center gap-1.5">
            <div className="grid flex-1 grid-cols-2 gap-1">
              <button
                type="button"
                data-testid="gun-debug-cam-hipfire"
                onClick={() => setViewMode('hipfire')}
                className={`border py-1 text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                  viewMode === 'hipfire'
                    ? 'border-[#c98a2c] bg-[#c98a2c]/25 text-[#f4d79e]'
                    : 'border-[#d6cdb8]/16 bg-[#141816] text-[#9b9689] hover:text-[#e8e4da]'
                }`}
              >
                Hipfire
              </button>
              <button
                type="button"
                data-testid="gun-debug-cam-ads"
                onClick={() => setViewMode('ads')}
                className={`border py-1 text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                  viewMode === 'ads'
                    ? 'border-[#c98a2c] bg-[#c98a2c]/25 text-[#f4d79e]'
                    : 'border-[#d6cdb8]/16 bg-[#141816] text-[#9b9689] hover:text-[#e8e4da]'
                }`}
              >
                ADS
              </button>
            </div>
            <button
              type="button"
              data-testid="sight-freeze-sway-toggle"
              onClick={() => setFreezeSway((v) => !v)}
              title="Freeze Sway, Breathing & Bob"
              className={`flex items-center gap-1 border px-2 py-1 text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                freezeSway
                  ? 'border-[#5a6b4c] bg-[#5a6b4c]/30 text-[#d4e2c5]'
                  : 'border-[#d6cdb8]/16 bg-[#141816] text-[#9b9689] hover:text-[#e8e4da]'
              }`}
            >
              {freezeSway ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              Freeze Sway
            </button>
          </div>

          {/* Gun Transform & Sight Alignment (Active View Mode: Hipfire or ADS) */}
          <div className="space-y-1.5 border-t border-[#d6cdb8]/12 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c98a2c]">
                {viewMode === 'ads' ? 'ADS Position & Sight Align' : 'Hipfire Position'}
              </span>
              <span className="font-mono text-[9px] text-[#8e948f]">step 0.001</span>
            </div>
            <PrecisionControlRow
              id="gun-pos-x"
              label="X (L/R)"
              value={activePos[0]}
              min={viewMode === 'ads' ? -0.2 : -0.45}
              max={viewMode === 'ads' ? 0.2 : 0.45}
              step={0.001}
              decimals={3}
              onChange={(v) => updateVec3Field(activePosField, 0, v)}
            />
            <PrecisionControlRow
              id="gun-pos-y"
              label="Y (U/D)"
              value={activePos[1]}
              min={viewMode === 'ads' ? -0.2 : -0.45}
              max={viewMode === 'ads' ? 0.2 : 0.45}
              step={0.001}
              decimals={3}
              onChange={(v) => updateVec3Field(activePosField, 1, v)}
            />
            <PrecisionControlRow
              id="gun-pos-z"
              label="Z (F/B)"
              value={activePos[2]}
              min={-0.75}
              max={0.1}
              step={0.001}
              decimals={3}
              onChange={(v) => updateVec3Field(activePosField, 2, v)}
            />
          </div>

          {/* Rotation & Tilt */}
          <div className="space-y-1.5 border-t border-[#d6cdb8]/12 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c8b58a]">
                {viewMode === 'ads' ? 'ADS Rotation & Tilt' : 'Hipfire Rotation & Tilt'}
              </span>
              <span className="font-mono text-[9px] text-[#8e948f]">step 0.1°</span>
            </div>
            <PrecisionControlRow
              id="gun-rot-x"
              label="Pitch X"
              value={activeRot[0]}
              min={-35}
              max={35}
              step={0.1}
              unit="°"
              decimals={1}
              onChange={(v) => updateVec3Field(activeRotField, 0, v)}
            />
            <PrecisionControlRow
              id="gun-rot-y"
              label="Yaw Y"
              value={activeRot[1]}
              min={-35}
              max={35}
              step={0.1}
              unit="°"
              decimals={1}
              onChange={(v) => updateVec3Field(activeRotField, 1, v)}
            />
            <PrecisionControlRow
              id="gun-rot-z"
              label="Roll Z"
              value={activeRot[2]}
              min={-45}
              max={45}
              step={0.1}
              unit="°"
              decimals={1}
              onChange={(v) => updateVec3Field(activeRotField, 2, v)}
            />
          </div>

          {/* Scale / Size & ADS Zoom / FOV */}
          <div className="space-y-1.5 border-t border-[#d6cdb8]/12 pt-2">
            <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#c8b58a]">
              Scale & ADS Zoom
            </span>
            <PrecisionControlRow
              id="gun-scale"
              label="Scale"
              value={tuning.scale}
              min={0.2}
              max={3.0}
              step={0.01}
              unit="x"
              decimals={2}
              onChange={(v) => commitTuning((prev) => ({ ...prev, scale: v }))}
            />
            <PrecisionControlRow
              id="gun-ads-fov"
              label="ADS FOV"
              value={activeFovValue}
              min={25}
              max={85}
              step={0.5}
              unit="°"
              decimals={1}
              onChange={(v) => commitTuning((prev) => ({ ...prev, adsZoomFov: v }))}
            />
          </div>

          {/* Per-Optic Reticle Tuning (Placement, Size, Color, Glow Intensity, Style) */}
          <div
            data-testid="reticle-tuning-section"
            className="space-y-1.5 border-t border-[#d6cdb8]/16 pt-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#c98a2c]" />
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c98a2c] truncate">
                  Optic Reticle
                </span>
              </div>
              {activeReticleKey && (
                <button
                  type="button"
                  data-testid="reticle-reset-btn"
                  onClick={handleResetThisOptic}
                  className="flex items-center gap-1 border border-[#b83a2d]/45 bg-[#b83a2d]/12 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#e2857a] transition hover:bg-[#b83a2d]/24 cursor-pointer shrink-0"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset This Optic
                </button>
              )}
            </div>

            {!activeReticleKey ? (
              <p className="border border-[#d6cdb8]/12 bg-[#121614]/80 px-2 py-1.5 text-[10px] text-[#9b9689]">
                Iron sights active — choose an optic or built-in sight above to tune reticle placement, size, color, and glow.
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between gap-1 text-[9px] font-mono text-[#a7a194]">
                  <span className="truncate" title={activeOpticCatalogEntry?.label ?? activeReticleKey}>
                    {activeOpticCatalogEntry?.label ?? activeReticleKey}
                  </span>
                  <span className={isCurrentOpticSaved ? 'text-[#c98a2c] shrink-0' : 'shrink-0'}>
                    {isCurrentOpticSaved ? 'Saved' : 'Default'}
                  </span>
                </div>

                {/* Global vs Per-Weapon Override scope toggle for mountable optics */}
                {!isBuiltInOptic && (
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      data-testid="reticle-scope-global"
                      onClick={() => handleReticleScopeChange('global')}
                      className={`border py-0.5 text-[9px] font-bold uppercase tracking-wider transition cursor-pointer ${
                        reticleScope === 'global'
                          ? 'border-[#c98a2c] bg-[#c98a2c]/22 text-[#f4d79e]'
                          : 'border-[#d6cdb8]/16 bg-[#141816] text-[#9b9689] hover:text-[#e8e4da]'
                      }`}
                    >
                      Global Optic
                    </button>
                    <button
                      type="button"
                      data-testid="reticle-scope-weapon"
                      onClick={() => handleReticleScopeChange('weapon')}
                      className={`border py-0.5 text-[9px] font-bold uppercase tracking-wider transition cursor-pointer truncate px-1 ${
                        reticleScope === 'weapon'
                          ? 'border-[#c98a2c] bg-[#c98a2c]/22 text-[#f4d79e]'
                          : 'border-[#d6cdb8]/16 bg-[#141816] text-[#9b9689] hover:text-[#e8e4da]'
                      }`}
                    >
                      Only {weaponId}
                    </button>
                  </div>
                )}

                {/* Reticle Placement (Offset X/Y/Z) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[9px] font-mono text-[#8e948f]">
                    <span className="uppercase text-[#c8b58a]">Reticle Placement</span>
                    <span>step 0.0005</span>
                  </div>
                  <PrecisionControlRow
                    id="reticle-pos-x"
                    label="X (L/R)"
                    value={reticleTuning.offset[0]}
                    min={-0.03}
                    max={0.03}
                    step={0.0005}
                    decimals={4}
                    onChange={(v) => updateReticleOffsetAxis(0, v)}
                  />
                  <PrecisionControlRow
                    id="reticle-pos-y"
                    label="Y (U/D)"
                    value={reticleTuning.offset[1]}
                    min={-0.03}
                    max={0.03}
                    step={0.0005}
                    decimals={4}
                    onChange={(v) => updateReticleOffsetAxis(1, v)}
                  />
                  <PrecisionControlRow
                    id="reticle-pos-z"
                    label="Z (Dep)"
                    value={reticleTuning.offset[2]}
                    min={-0.05}
                    max={0.05}
                    step={0.0005}
                    decimals={4}
                    onChange={(v) => updateReticleOffsetAxis(2, v)}
                  />
                </div>

                {/* Reticle Size / Scale & Brightness / Glow Intensity */}
                <div className="space-y-1 pt-0.5">
                  <PrecisionControlRow
                    id="reticle-scale"
                    label="Size"
                    value={reticleTuning.scale}
                    min={0.2}
                    max={3.0}
                    step={0.05}
                    unit="x"
                    decimals={2}
                    onChange={(v) => commitReticleTuning((prev) => ({ ...prev, scale: v }))}
                  />
                  <PrecisionControlRow
                    id="reticle-glow"
                    label="Glow"
                    value={reticleTuning.glowIntensity}
                    min={0.5}
                    max={3.0}
                    step={0.05}
                    decimals={2}
                    onChange={(v) => commitReticleTuning((prev) => ({ ...prev, glowIntensity: v }))}
                  />
                </div>

                {/* Reticle Style Dropdown */}
                <div className="flex items-center gap-1.5 text-[11px]">
                  <label
                    htmlFor="reticle-style-sel"
                    className="w-12 shrink-0 font-mono text-[10px] uppercase text-[#a7a194]"
                  >
                    Style
                  </label>
                  <select
                    id="reticle-style-sel"
                    data-testid="reticle-style-select"
                    aria-label="Reticle Style"
                    value={reticleTuning.style}
                    onChange={(e) =>
                      commitReticleTuning((prev) => ({
                        ...prev,
                        style: e.target.value as ReticleStyle,
                      }))
                    }
                    className="flex-1 border border-[#d6cdb8]/20 bg-[#121614] px-2 py-0.5 text-[11px] font-medium text-[#e8e4da] focus:border-[#c98a2c] focus:outline-none cursor-pointer"
                  >
                    {RETICLE_STYLE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Reticle Color Swatches + Custom Hex Picker */}
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-mono text-[10px] uppercase text-[#a7a194]">Color</span>
                    <div className="flex items-center gap-1">
                      {RETICLE_COLOR_PRESETS.map((preset) => {
                        const active = reticleTuning.color.toLowerCase() === preset.hex.toLowerCase();
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            data-testid={`reticle-swatch-${preset.name.toLowerCase()}`}
                            aria-label={`Reticle color ${preset.name}`}
                            title={`${preset.name} (${preset.hex})`}
                            onClick={() =>
                              commitReticleTuning((prev) => ({ ...prev, color: preset.hex }))
                            }
                            className={`h-4 w-4 border transition cursor-pointer ${
                              active
                                ? 'border-white ring-1 ring-[#c98a2c] scale-110'
                                : 'border-[#d6cdb8]/30 hover:scale-105'
                            }`}
                            style={{ backgroundColor: preset.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      data-testid="reticle-color-picker"
                      aria-label="Custom Reticle Hex Color Picker"
                      value={normalizeHexColor(reticleTuning.color, '#ff2218')}
                      onChange={(e) =>
                        commitReticleTuning((prev) => ({
                          ...prev,
                          color: normalizeHexColor(e.target.value, prev.color),
                        }))
                      }
                      className="h-6 w-8 shrink-0 cursor-pointer border border-[#d6cdb8]/25 bg-[#111513] p-0.5"
                    />
                    <input
                      type="text"
                      data-testid="reticle-color-hex"
                      aria-label="Custom Reticle Hex Code"
                      value={hexDraft}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setHexDraft(raw);
                        if (/^#?[0-9a-fA-F]{6}$/.test(raw.trim())) {
                          commitReticleTuning((prev) => ({
                            ...prev,
                            color: normalizeHexColor(raw, prev.color),
                          }));
                        }
                      }}
                      onBlur={() => {
                        const norm = normalizeHexColor(hexDraft, reticleTuning.color);
                        setHexDraft(norm.toUpperCase());
                        if (norm !== reticleTuning.color) {
                          commitReticleTuning((prev) => ({ ...prev, color: norm }));
                        }
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          const norm = normalizeHexColor(hexDraft, reticleTuning.color);
                          setHexDraft(norm.toUpperCase());
                          commitReticleTuning((prev) => ({ ...prev, color: norm }));
                        }
                      }}
                      className="flex-1 border border-[#d6cdb8]/20 bg-[#111513] px-2 py-0.5 font-mono text-[10px] uppercase text-[#e8e4da] focus:border-[#c98a2c] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Operator Hand Placement (Right Hand & Left Hand Separately) */}
          <div className="space-y-1.5 border-t border-[#d6cdb8]/16 pt-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Hand className="h-3.5 w-3.5 text-[#c98a2c]" />
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c8b58a]">
                  Operator Hands
                </span>
              </div>
              <button
                type="button"
                data-testid="sight-toggle-hands"
                onClick={() =>
                  commitTuning((prev) => ({ ...prev, showHands: prev.showHands === false }), false)
                }
                className={`flex items-center gap-1 border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                  tuning.showHands !== false
                    ? 'border-[#d6cdb8]/20 bg-[#171b18] text-[#e8e4da]'
                    : 'border-[#c98a2c]/60 bg-[#c98a2c]/20 text-[#f4d79e]'
                }`}
              >
                {tuning.showHands !== false ? (
                  <>
                    <Eye className="h-3 w-3" />
                    Hide Hands
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3 w-3" />
                    Show Hands
                  </>
                )}
              </button>
            </div>

            {/* Right / Left Hand Tabs */}
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                data-testid="hand-tab-right"
                onClick={() => setHandTab('right')}
                className={`border py-1 text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                  handTab === 'right'
                    ? 'border-[#c98a2c] bg-[#c98a2c]/22 text-[#f4d79e]'
                    : 'border-[#d6cdb8]/16 bg-[#141816] text-[#9b9689] hover:text-[#e8e4da]'
                }`}
              >
                Right Hand (Rear)
              </button>
              <button
                type="button"
                data-testid="hand-tab-left"
                onClick={() => setHandTab('left')}
                className={`border py-1 text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                  handTab === 'left'
                    ? 'border-[#c98a2c] bg-[#c98a2c]/22 text-[#f4d79e]'
                    : 'border-[#d6cdb8]/16 bg-[#141816] text-[#9b9689] hover:text-[#e8e4da]'
                }`}
              >
                Left Hand (Front)
              </button>
            </div>

            {handTab === 'left' && (
              <label className="flex items-center justify-between border border-[#d6cdb8]/12 bg-[#121614]/80 px-2 py-1 text-[10px] font-semibold text-[#e8e4da] cursor-pointer">
                <span>
                  hasForegrip{' '}
                  <span className="text-[#8e948f]">
                    ({tuning.hasForegrip ? 'Vertical/Angled Grip' : 'Cup Underbarrel'})
                  </span>
                </span>
                <input
                  type="checkbox"
                  data-testid="gun-debug-foregrip-toggle"
                  checked={tuning.hasForegrip}
                  onChange={(e) =>
                    commitTuning((prev) => ({ ...prev, hasForegrip: e.target.checked }))
                  }
                  className="h-3.5 w-3.5 accent-[#c98a2c]"
                />
              </label>
            )}

            <div className="space-y-1">
              <PrecisionControlRow
                id={`hand-${handTab}-x`}
                label="Pos X"
                value={activeHandPos[0]}
                min={-0.2}
                max={0.2}
                step={0.001}
                decimals={3}
                onChange={(v) => updateVec3Field(activeHandPosField, 0, v)}
              />
              <PrecisionControlRow
                id={`hand-${handTab}-y`}
                label="Pos Y"
                value={activeHandPos[1]}
                min={-0.2}
                max={0.2}
                step={0.001}
                decimals={3}
                onChange={(v) => updateVec3Field(activeHandPosField, 1, v)}
              />
              <PrecisionControlRow
                id={`hand-${handTab}-z`}
                label="Pos Z"
                value={activeHandPos[2]}
                min={-0.2}
                max={0.2}
                step={0.001}
                decimals={3}
                onChange={(v) => updateVec3Field(activeHandPosField, 2, v)}
              />
              <PrecisionControlRow
                id={`hand-${handTab}-rx`}
                label="Pitch X"
                value={activeHandRot[0]}
                min={-90}
                max={90}
                step={0.5}
                unit="°"
                decimals={1}
                onChange={(v) => updateVec3Field(activeHandRotField, 0, v)}
              />
              <PrecisionControlRow
                id={`hand-${handTab}-ry`}
                label="Yaw Y"
                value={activeHandRot[1]}
                min={-90}
                max={90}
                step={0.5}
                unit="°"
                decimals={1}
                onChange={(v) => updateVec3Field(activeHandRotField, 1, v)}
              />
              <PrecisionControlRow
                id={`hand-${handTab}-rz`}
                label="Roll Z"
                value={activeHandRot[2]}
                min={-90}
                max={90}
                step={0.5}
                unit="°"
                decimals={1}
                onChange={(v) => updateVec3Field(activeHandRotField, 2, v)}
              />
            </div>
          </div>

          {/* Exported JSON Preview Drawer */}
          {exportPreview && (
            <div className="space-y-1 border-t border-[#d6cdb8]/16 pt-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold uppercase tracking-wider text-[#c98a2c]">
                  {exportPreview.mode === 'all'
                    ? `All ${WEAPON_REGISTRY.length} Guns (WEAPON_MODEL_OVERRIDES)`
                    : `${weaponId} Override JSON`}
                </span>
                <button
                  type="button"
                  onClick={() => setExportPreview(null)}
                  className="text-[#8e948f] hover:text-[#e8e4da] cursor-pointer"
                >
                  Hide
                </button>
              </div>
              <textarea
                data-testid="gun-debug-json-output"
                readOnly
                value={exportPreview.text}
                rows={7}
                onFocus={(e) => e.target.select()}
                className="w-full border border-[#d6cdb8]/20 bg-[#080a09] p-2 font-mono text-[10px] text-[#c8b58a] focus:border-[#c98a2c] focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Sticky Footer: Reset, Copy This Gun, Export All, Close & Return */}
        <div className="shrink-0 space-y-1.5 border-t border-[#d6cdb8]/18 bg-[#101412]/96 px-3 py-2">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="gun-debug-copy-json"
              onClick={() => void copyToClipboard(singleWeaponJson, 'single')}
              className="flex items-center justify-center gap-1 border border-[#c98a2c] bg-[#c98a2c]/20 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#f4d79e] transition hover:bg-[#c98a2c]/32 cursor-pointer"
            >
              {copyFeedback === 'single' ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copyFeedback === 'single' ? 'Copied Gun' : 'Copy This Gun'}
            </button>
            <button
              type="button"
              data-testid="gun-debug-export-all"
              onClick={() => void copyToClipboard(allWeaponsJson, 'all')}
              className="flex items-center justify-center gap-1 border border-[#d6cdb8]/22 bg-[#171c19] px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#e8e4da] transition hover:bg-[#222824] cursor-pointer"
            >
              {copyFeedback === 'all' ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Download className="h-3 w-3 text-[#c8b58a]" />
              )}
              {copyFeedback === 'all' ? 'Copied All' : 'Export All JSON'}
            </button>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              data-testid="gun-debug-reset"
              onClick={handleResetThisGun}
              className="flex items-center justify-center gap-1 border border-[#b83a2d]/45 bg-[#b83a2d]/12 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#e2857a] transition hover:bg-[#b83a2d]/22 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset This Gun
            </button>
            {onClose && (
              <button
                type="button"
                data-testid="sight-close-return-btn"
                onClick={handleClose}
                className="flex flex-1 items-center justify-center gap-1 border border-[#d6cdb8]/20 bg-[#1a1f1c] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#e8e4da] transition hover:bg-[#262d28] cursor-pointer"
              >
                Close &amp; Return
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
