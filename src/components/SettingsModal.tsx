import React, { useState } from 'react';
import { Sliders, Volume2, Monitor, Crosshair, X } from 'lucide-react';
import { GameSettings } from '../types/game';
import { DEFAULT_SETTINGS } from '../utils/storage';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose }) => {
  const [tab, setTab] = useState<'graphics' | 'audio' | 'controls'>('graphics');

  const patch = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game Settings"
    >
      <div className="w-full max-w-2xl bg-[#11151e] border border-white/12 rounded-md overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-2xl font-bold tracking-wider uppercase text-white">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-2 px-6 pt-4 pb-3 border-b border-white/10 bg-[#0d1017]">
          <button
            type="button"
            onClick={() => setTab('graphics')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
              tab === 'graphics' ? 'bg-amber-500 text-[#0b0d10]' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Graphics
          </button>
          <button
            type="button"
            onClick={() => setTab('audio')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
              tab === 'audio' ? 'bg-amber-500 text-[#0b0d10]' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            Audio
          </button>
          <button
            type="button"
            onClick={() => setTab('controls')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
              tab === 'controls' ? 'bg-amber-500 text-[#0b0d10]' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            Controls
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[60vh] overflow-y-auto">
          {tab === 'graphics' && (
            <>
              <SliderRow
                id="set-fov"
                label="Field of View (FOV)"
                valueText={`${settings.fov}°`}
                min={70}
                max={110}
                step={1}
                value={settings.fov}
                onChange={(v) => patch('fov', v)}
              />
              <SliderRow
                id="set-res"
                label="Resolution Scale"
                valueText={`${Math.round(settings.resolutionScale * 100)}%`}
                min={0.5}
                max={1.5}
                step={0.1}
                value={settings.resolutionScale}
                onChange={(v) => patch('resolutionScale', v)}
              />
              <div className="flex items-center justify-between">
                <div>
                  <label htmlFor="set-shadows" className="text-sm font-medium text-slate-200">
                    Dynamic Shadows
                  </label>
                  <p className="text-xs text-slate-400">Real-time directional sun shadows on structures.</p>
                </div>
                <input
                  id="set-shadows"
                  type="checkbox"
                  checked={settings.shadows}
                  onChange={(e) => patch('shadows', e.target.checked)}
                  className="w-5 h-5 accent-amber-500 cursor-pointer"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <label htmlFor="set-aa" className="text-sm font-medium text-slate-200">
                    Anti-Aliasing
                  </label>
                  <p className="text-xs text-slate-400">Smooths geometric edges (applies on GPU renderers).</p>
                </div>
                <input
                  id="set-aa"
                  type="checkbox"
                  checked={settings.antialias}
                  onChange={(e) => patch('antialias', e.target.checked)}
                  className="w-5 h-5 accent-amber-500 cursor-pointer"
                />
              </div>
              <div className="flex items-center justify-between">
                <label htmlFor="set-fps" className="text-sm font-medium text-slate-200">
                  Frame Rate Cap
                </label>
                <select
                  id="set-fps"
                  value={settings.fpsCap}
                  onChange={(e) => patch('fpsCap', Number(e.target.value))}
                  className="bg-[#181e2a] border border-white/15 rounded px-3 py-1.5 text-sm font-mono-num text-white focus:outline-none focus:border-amber-400"
                >
                  <option value={0}>Uncapped</option>
                  <option value={30}>30 FPS</option>
                  <option value={60}>60 FPS</option>
                  <option value={120}>120 FPS</option>
                  <option value={144}>144 FPS</option>
                </select>
              </div>
            </>
          )}

          {tab === 'audio' && (
            <>
              <SliderRow
                id="set-master"
                label="Master Volume"
                valueText={`${Math.round(settings.masterVolume * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume}
                onChange={(v) => patch('masterVolume', v)}
              />
              <SliderRow
                id="set-sfx"
                label="Weapon & Combat SFX"
                valueText={`${Math.round(settings.sfxVolume * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(v) => patch('sfxVolume', v)}
              />
              <SliderRow
                id="set-announcer"
                label="Announcer & UI Audio"
                valueText={`${Math.round(settings.announcerVolume * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.announcerVolume}
                onChange={(v) => patch('announcerVolume', v)}
              />
              <SliderRow
                id="set-footsteps"
                label="Footsteps Volume"
                valueText={`${Math.round(settings.footstepsVolume * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.footstepsVolume}
                onChange={(v) => patch('footstepsVolume', v)}
              />
            </>
          )}

          {tab === 'controls' && (
            <>
              <SliderRow
                id="set-sens"
                label="Mouse Sensitivity"
                valueText={settings.mouseSensitivity.toFixed(2)}
                min={0.2}
                max={3.0}
                step={0.05}
                value={settings.mouseSensitivity}
                onChange={(v) => patch('mouseSensitivity', v)}
              />
              <SliderRow
                id="set-ads-sens"
                label="ADS Sensitivity Multiplier"
                valueText={settings.adsSensitivity.toFixed(2)}
                min={0.2}
                max={1.5}
                step={0.05}
                value={settings.adsSensitivity}
                onChange={(v) => patch('adsSensitivity', v)}
              />
              <div className="flex items-center justify-between">
                <label htmlFor="set-invert" className="text-sm font-medium text-slate-200">
                  Invert Vertical Look (Y-Axis)
                </label>
                <input
                  id="set-invert"
                  type="checkbox"
                  checked={settings.invertY}
                  onChange={(e) => patch('invertY', e.target.checked)}
                  className="w-5 h-5 accent-amber-500 cursor-pointer"
                />
              </div>
              <div className="pt-3 border-t border-white/10 grid grid-cols-2 gap-y-2 text-xs text-slate-400">
                <span>Move: WASD</span>
                <span>Sprint: Left Shift</span>
                <span>Jump: Space</span>
                <span>Crouch: C / Left Ctrl</span>
                <span>Fire / ADS: Left / Right Click</span>
                <span>Reload: R</span>
                <span>Lethal / Tactical: Q / E</span>
                <span>Swap Weapons: 1 / 2</span>
                <span>Plant / Defuse (S&D): Hold F</span>
                <span>Scoreboard / Pause: Tab / Esc</span>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/10 bg-[#0d1017]">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_SETTINGS })}
            className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white border border-white/15 rounded transition-colors cursor-pointer"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 text-xs font-bold uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-[#0b0d10] rounded transition-colors cursor-pointer"
          >
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
};

interface SliderRowProps {
  id: string;
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  id,
  label,
  valueText,
  min,
  max,
  step,
  value,
  onChange,
}) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-center justify-between">
      <label htmlFor={id} className="text-sm font-medium text-slate-200">
        {label}
      </label>
      <span className="text-xs font-mono-num text-amber-400">{valueText}</span>
    </div>
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full cursor-pointer"
    />
  </div>
);
