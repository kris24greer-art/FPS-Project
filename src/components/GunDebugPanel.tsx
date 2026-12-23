import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Crosshair, Play, RotateCcw, Sliders } from 'lucide-react';
import { WEAPON_REGISTRY } from '../data/weapons';
import {
  computeAutoWeaponOverride,
  GunDebugTuning,
  WEAPON_MODEL_OVERRIDES,
  WeaponModelOverride,
} from '../game/viewmodel';
import { OpticId } from '../types/game';

interface GunDebugPanelProps {
  inMatch: boolean;
  onDeployTestRange: (weaponId: string, opticId: OpticId) => void;
  onSelectWeapon: (weaponId: string, opticId: OpticId) => void;
  onSetAdsLock: (locked: boolean | null) => void;
  onApplyTuning: (tuning: GunDebugTuning) => void;
}

const DEBUG_OPTICS: { id: OpticId; label: string }[] = [
  { id: 'iron', label: 'Iron Sights' },
  { id: 'red_dot_sight', label: 'Red Dot Sight (.glb)' },
  { id: 'crimson_trace_cts-1550_red_dot_sight', label: 'Crimson Trace CTS-1550 (.glb)' },
];

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

function roundNum(value: number, decimals = 4): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function getBaseOverride(weaponId: string): WeaponModelOverride {
  const existing = WEAPON_MODEL_OVERRIDES[weaponId];
  if (existing) return existing;
  const def = WEAPON_REGISTRY.find((w) => w.id === weaponId);
  return computeAutoWeaponOverride(def?.weaponClass ?? 'AR');
}

function buildInitialTuning(weaponId: string): GunDebugTuning {
  const base = getBaseOverride(weaponId);
  return {
    scale: 1.0,
    rotationDeg: [
      roundNum(base.adsRotation[0] * RAD_TO_DEG, 1),
      roundNum(base.adsRotation[1] * RAD_TO_DEG, 1),
      roundNum(base.adsRotation[2] * RAD_TO_DEG, 1),
    ],
    adsOffset: [base.adsOffset[0], base.adsOffset[1], base.adsOffset[2]],
    rightHandOffset: [base.rightHandOffset[0], base.rightHandOffset[1], base.rightHandOffset[2]],
    leftHandOffset: [base.leftHandOffset[0], base.leftHandOffset[1], base.leftHandOffset[2]],
    hasForegrip: base.hasForegrip,
  };
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  decimals?: number;
  onChange: (next: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  decimals = 3,
  onChange,
}) => (
  <div className="flex items-center gap-2 text-[11px]">
    <span className="w-7 shrink-0 font-mono text-[#a7a194]">{label}</span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="h-1.5 flex-1 cursor-pointer accent-[#c98a2c]"
    />
    <span className="w-14 shrink-0 text-right font-mono text-[#e8e4da]">
      {value.toFixed(decimals)}
      {unit}
    </span>
  </div>
);

export const GunDebugPanel: React.FC<GunDebugPanelProps> = ({
  inMatch,
  onDeployTestRange,
  onSelectWeapon,
  onSetAdsLock,
  onApplyTuning,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [showCenterCrosshair, setShowCenterCrosshair] = useState(true);
  const [weaponId, setWeaponId] = useState<string>(WEAPON_REGISTRY[0]?.id ?? 'ar_vx4');
  const [opticId, setOpticId] = useState<OpticId>('iron');
  const [cameraMode, setCameraMode] = useState<'hipfire' | 'ads' | 'free'>('hipfire');
  const [tuning, setTuning] = useState<GunDebugTuning>(() =>
    buildInitialTuning(WEAPON_REGISTRY[0]?.id ?? 'ar_vx4'),
  );
  const [copied, setCopied] = useState(false);
  const [showJsonPreview, setShowJsonPreview] = useState(false);

  // Sync camera lock whenever mode or match state changes
  useEffect(() => {
    if (!inMatch) return;
    onSetAdsLock(cameraMode === 'free' ? null : cameraMode === 'ads');
  }, [inMatch, cameraMode, onSetAdsLock]);

  // Push live tuning whenever values change while in match
  useEffect(() => {
    if (!inMatch) return;
    onApplyTuning(tuning);
  }, [inMatch, tuning, onApplyTuning]);

  const handleWeaponChange = useCallback(
    (nextWeaponId: string) => {
      const nextTuning = buildInitialTuning(nextWeaponId);
      setWeaponId(nextWeaponId);
      setTuning(nextTuning);
      if (inMatch) {
        onSelectWeapon(nextWeaponId, opticId);
        onApplyTuning(nextTuning);
      }
    },
    [inMatch, opticId, onApplyTuning, onSelectWeapon],
  );

  const handleOpticChange = useCallback(
    (nextOptic: OpticId) => {
      setOpticId(nextOptic);
      if (inMatch) {
        onSelectWeapon(weaponId, nextOptic);
        onApplyTuning(tuning);
      }
    },
    [inMatch, onApplyTuning, onSelectWeapon, tuning, weaponId],
  );

  const handleReset = useCallback(() => {
    const reset = buildInitialTuning(weaponId);
    setTuning(reset);
    if (inMatch) {
      onApplyTuning(reset);
    }
  }, [inMatch, onApplyTuning, weaponId]);

  const exportedJson = useMemo(() => {
    const base = getBaseOverride(weaponId);
    const calibratedEntry: WeaponModelOverride = {
      ...base,
      targetLength: roundNum(base.targetLength * tuning.scale, 3),
      adsOffset: [
        roundNum(tuning.adsOffset[0], 4),
        roundNum(tuning.adsOffset[1], 4),
        roundNum(tuning.adsOffset[2], 4),
      ],
      adsRotation: [
        roundNum(tuning.rotationDeg[0] * DEG_TO_RAD, 4),
        roundNum(tuning.rotationDeg[1] * DEG_TO_RAD, 4),
        roundNum(tuning.rotationDeg[2] * DEG_TO_RAD, 4),
      ],
      rightHandOffset: [
        roundNum(tuning.rightHandOffset[0], 4),
        roundNum(tuning.rightHandOffset[1], 4),
        roundNum(tuning.rightHandOffset[2], 4),
      ],
      gripOffset: [
        roundNum(tuning.rightHandOffset[0], 4),
        roundNum(tuning.rightHandOffset[1], 4),
        roundNum(tuning.rightHandOffset[2], 4),
      ],
      leftHandOffset: [
        roundNum(tuning.leftHandOffset[0], 4),
        roundNum(tuning.leftHandOffset[1], 4),
        roundNum(tuning.leftHandOffset[2], 4),
      ],
      hasForegrip: tuning.hasForegrip,
    };
    return JSON.stringify({ [weaponId]: calibratedEntry }, null, 2);
  }, [weaponId, tuning]);

  const handleCopyJson = useCallback(async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(exportedJson);
      } else {
        const ta = document.createElement('textarea');
        ta.value = exportedJson;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {
      // Fallback: open preview box so user can copy manually even in restricted iframes
      setShowJsonPreview(true);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }, [exportedJson]);

  const updateVec3 = (
    field: 'rotationDeg' | 'adsOffset' | 'rightHandOffset' | 'leftHandOffset',
    index: 0 | 1 | 2,
    val: number,
  ) => {
    setTuning((prev) => {
      const nextTuple: [number, number, number] = [...prev[field]] as [number, number, number];
      nextTuple[index] = val;
      return { ...prev, [field]: nextTuple };
    });
  };

  return (
    <>
      {/* Exact Screen Center (0, 0) Sight Alignment Hairline */}
      {inMatch && showCenterCrosshair && (
        <div
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center"
          aria-hidden="true"
        >
          <div className="relative h-9 w-9">
            <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-cyan-400/75" />
            <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-cyan-400/75" />
            <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-300 bg-red-500/80" />
          </div>
        </div>
      )}

      {/* Compact Top-Right Calibration Panel */}
      <div
        data-testid="gun-debug-panel"
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        className="pointer-events-auto fixed right-3 top-3 z-50 w-[312px] max-h-[calc(100vh-24px)] overflow-y-auto border border-[#d6cdb8]/25 bg-[#0e1110]/94 text-[#e8e4da] shadow-2xl backdrop-blur-md"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d6cdb8]/15 bg-[#151917] px-3 py-2">
          <div className="flex items-center gap-2">
            <Sliders className="h-3.5 w-3.5 text-[#c98a2c]" />
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#e8e4da]">
              Gun Alignment Debug
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowCenterCrosshair((v) => !v)}
              title="Toggle (0,0) Center Hairline"
              className={`border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition ${
                showCenterCrosshair
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                  : 'border-[#d6cdb8]/20 bg-[#1a1e1b] text-[#9b9689]'
              }`}
            >
              <Crosshair className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="border border-[#d6cdb8]/20 bg-[#1a1e1b] p-0.5 text-[#c8b58a] hover:bg-[#252b26]"
            >
              {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {!collapsed && (
          <div className="space-y-1.5 p-2.5 pb-0">
            {!inMatch && (
              <button
                type="button"
                data-testid="gun-debug-deploy"
                onClick={() => {
                  onDeployTestRange(weaponId, opticId);
                }}
                className="flex w-full items-center justify-center gap-2 border border-[#c98a2c] bg-[#c98a2c]/20 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#f4d79e] transition hover:bg-[#c98a2c]/30"
              >
                <Play className="h-3.5 w-3.5" />
                Deploy Ironbox Range
              </button>
            )}

            {/* Weapon & Optic Selectors */}
            <div className="grid grid-cols-1 gap-1.5">
              <div>
                <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.15em] text-[#c8b58a]">
                  Weapon ({WEAPON_REGISTRY.length} GLBs)
                </label>
                <select
                  data-testid="gun-debug-weapon-select"
                  value={weaponId}
                  onChange={(e) => handleWeaponChange(e.target.value)}
                  className="w-full border border-[#d6cdb8]/20 bg-[#141716] px-2 py-1 text-xs font-medium text-[#e8e4da] focus:border-[#c98a2c] focus:outline-none"
                >
                  {WEAPON_REGISTRY.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.15em] text-[#c8b58a]">
                  Optic Mount
                </label>
                <select
                  data-testid="gun-debug-optic-select"
                  value={opticId}
                  onChange={(e) => handleOpticChange(e.target.value as OpticId)}
                  className="w-full border border-[#d6cdb8]/20 bg-[#141716] px-2 py-1 text-xs font-medium text-[#e8e4da] focus:border-[#c98a2c] focus:outline-none"
                >
                  {DEBUG_OPTICS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Hipfire / ADS Camera Lock Toggle */}
            <div>
              <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.15em] text-[#c8b58a]">
                Camera Lock
              </label>
              <div className="grid grid-cols-3 gap-1">
                {(['hipfire', 'ads', 'free'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    data-testid={`gun-debug-cam-${mode}`}
                    onClick={() => setCameraMode(mode)}
                    className={`border py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                      cameraMode === mode
                        ? 'border-[#c98a2c] bg-[#c98a2c]/25 text-[#f4d79e]'
                        : 'border-[#d6cdb8]/15 bg-[#151917] text-[#9b9689] hover:text-[#e8e4da]'
                    }`}
                  >
                    {mode === 'hipfire' ? 'Hipfire' : mode === 'ads' ? 'ADS Lock' : 'Live'}
                  </button>
                ))}
              </div>
            </div>

            {/* Scale */}
            <div className="space-y-0.5 border-t border-[#d6cdb8]/10 pt-1.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c8b58a]">
                Scale
              </div>
              <SliderRow
                label="SCL"
                value={tuning.scale}
                min={0.5}
                max={1.5}
                step={0.01}
                unit="x"
                decimals={2}
                onChange={(v) => setTuning((p) => ({ ...p, scale: v }))}
              />
            </div>

            {/* Rotation (deg) */}
            <div className="space-y-0.5 border-t border-[#d6cdb8]/10 pt-1.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c8b58a]">
                rotationDeg (ADS)
              </div>
              <SliderRow
                label="RX"
                value={tuning.rotationDeg[0]}
                min={-15}
                max={15}
                step={0.1}
                unit="°"
                decimals={1}
                onChange={(v) => updateVec3('rotationDeg', 0, v)}
              />
              <SliderRow
                label="RY"
                value={tuning.rotationDeg[1]}
                min={-15}
                max={15}
                step={0.1}
                unit="°"
                decimals={1}
                onChange={(v) => updateVec3('rotationDeg', 1, v)}
              />
              <SliderRow
                label="RZ"
                value={tuning.rotationDeg[2]}
                min={-15}
                max={15}
                step={0.1}
                unit="°"
                decimals={1}
                onChange={(v) => updateVec3('rotationDeg', 2, v)}
              />
            </div>

            {/* adsOffset */}
            <div className="space-y-0.5 border-t border-[#d6cdb8]/10 pt-1.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c8b58a]">
                adsOffset
              </div>
              <SliderRow
                label="X"
                value={tuning.adsOffset[0]}
                min={-0.08}
                max={0.08}
                step={0.0005}
                decimals={4}
                onChange={(v) => updateVec3('adsOffset', 0, v)}
              />
              <SliderRow
                label="Y"
                value={tuning.adsOffset[1]}
                min={-0.08}
                max={0.08}
                step={0.0005}
                decimals={4}
                onChange={(v) => updateVec3('adsOffset', 1, v)}
              />
              <SliderRow
                label="Z"
                value={tuning.adsOffset[2]}
                min={-0.55}
                max={-0.1}
                step={0.005}
                decimals={3}
                onChange={(v) => updateVec3('adsOffset', 2, v)}
              />
            </div>

            {/* rightHandOffset */}
            <div className="space-y-0.5 border-t border-[#d6cdb8]/10 pt-1.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c8b58a]">
                rightHandOffset
              </div>
              <SliderRow
                label="X"
                value={tuning.rightHandOffset[0]}
                min={-0.08}
                max={0.08}
                step={0.001}
                decimals={3}
                onChange={(v) => updateVec3('rightHandOffset', 0, v)}
              />
              <SliderRow
                label="Y"
                value={tuning.rightHandOffset[1]}
                min={-0.08}
                max={0.08}
                step={0.001}
                decimals={3}
                onChange={(v) => updateVec3('rightHandOffset', 1, v)}
              />
              <SliderRow
                label="Z"
                value={tuning.rightHandOffset[2]}
                min={-0.08}
                max={0.08}
                step={0.001}
                decimals={3}
                onChange={(v) => updateVec3('rightHandOffset', 2, v)}
              />
            </div>

            {/* leftHandOffset + hasForegrip */}
            <div className="space-y-0.5 border-t border-[#d6cdb8]/10 pt-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c8b58a]">
                  leftHandOffset
                </span>
                <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#e8e4da]">
                  <input
                    type="checkbox"
                    data-testid="gun-debug-foregrip-toggle"
                    checked={tuning.hasForegrip}
                    onChange={(e) => setTuning((p) => ({ ...p, hasForegrip: e.target.checked }))}
                    className="h-3.5 w-3.5 accent-[#c98a2c]"
                  />
                  hasForegrip
                </label>
              </div>
              <SliderRow
                label="X"
                value={tuning.leftHandOffset[0]}
                min={-0.08}
                max={0.08}
                step={0.001}
                decimals={3}
                onChange={(v) => updateVec3('leftHandOffset', 0, v)}
              />
              <SliderRow
                label="Y"
                value={tuning.leftHandOffset[1]}
                min={-0.08}
                max={0.08}
                step={0.001}
                decimals={3}
                onChange={(v) => updateVec3('leftHandOffset', 1, v)}
              />
              <SliderRow
                label="Z"
                value={tuning.leftHandOffset[2]}
                min={-0.08}
                max={0.08}
                step={0.001}
                decimals={3}
                onChange={(v) => updateVec3('leftHandOffset', 2, v)}
              />
            </div>

            {showJsonPreview && (
              <textarea
                data-testid="gun-debug-json-output"
                readOnly
                value={exportedJson}
                rows={7}
                className="w-full border border-[#d6cdb8]/15 bg-[#090b0a] p-2 font-mono text-[10px] text-[#c8b58a] focus:outline-none"
              />
            )}

            {/* Sticky Action Footer: Reset + Copy JSON */}
            <div className="sticky bottom-0 -mx-2.5 flex gap-1.5 border-t border-[#d6cdb8]/20 bg-[#0e1110]/98 px-2.5 py-2">
              <button
                type="button"
                data-testid="gun-debug-reset"
                onClick={handleReset}
                className="flex items-center justify-center gap-1 border border-[#d6cdb8]/20 bg-[#171b18] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#c8b58a] transition hover:bg-[#232824]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
              <button
                type="button"
                data-testid="gun-debug-copy-json"
                onClick={handleCopyJson}
                className="flex flex-1 items-center justify-center gap-1.5 border border-[#c98a2c] bg-[#c98a2c]/20 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#f4d79e] transition hover:bg-[#c98a2c]/30"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied JSON' : 'Copy JSON'}
              </button>
              <button
                type="button"
                onClick={() => setShowJsonPreview((v) => !v)}
                className="border border-[#d6cdb8]/20 bg-[#171b18] px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#a7a194] hover:text-[#e8e4da]"
              >
                {showJsonPreview ? 'Hide' : 'JSON'}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
