import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Crosshair, Plus, Search } from 'lucide-react';
import {
  CAMO_OPTIONS,
  computeEffectiveWeaponStats,
  GRIP_OPTIONS,
  LETHAL_OPTIONS,
  MAG_OPTIONS,
  MUZZLE_OPTIONS,
  OPTIC_OPTIONS,
  PERK1_OPTIONS,
  PERK2_OPTIONS,
  PERK3_OPTIONS,
  TACTICAL_OPTIONS,
  WEAPON_BY_ID,
  WEAPON_CLASSES,
  WEAPON_REGISTRY,
} from '../data/weapons';
import {
  LoadoutSlot,
  WeaponAttachments,
  WeaponClass,
} from '../types/game';
import { VanguardEmblem } from './TitleEmblem';
import { WeaponPreview3D } from './WeaponPreview3D';

interface ArmoryViewProps {
  loadouts: LoadoutSlot[];
  activeIndex: number;
  onSelectIndex: (idx: number) => void;
  onUpdateLoadout: (idx: number, updated: LoadoutSlot) => void;
  onAddLoadoutSlot: () => void;
  onBack: () => void;
}

export const ArmoryView: React.FC<ArmoryViewProps> = ({
  loadouts,
  activeIndex,
  onSelectIndex,
  onUpdateLoadout,
  onAddLoadoutSlot,
  onBack,
}) => {
  const [editingSlot, setEditingSlot] = useState<'primary' | 'secondary' | 'perks'>('primary');
  const [selectedClass, setSelectedClass] = useState<WeaponClass | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const loadout = loadouts[activeIndex] ?? loadouts[0];
  const isSecondary = editingSlot === 'secondary';

  const currentWeaponId = isSecondary ? loadout.secondaryId : loadout.primaryId;
  const currentAttachments = isSecondary ? loadout.secondaryAttachments : loadout.primaryAttachments;
  const currentWeapon = WEAPON_BY_ID[currentWeaponId] ?? WEAPON_REGISTRY[0];

  const stats = useMemo(
    () => computeEffectiveWeaponStats(currentWeapon, currentAttachments),
    [currentWeapon, currentAttachments],
  );

  const visibleClasses = useMemo(
    () =>
      WEAPON_CLASSES.filter((c) =>
        isSecondary ? c.slotType === 'secondary' : c.slotType === 'primary',
      ),
    [isSecondary],
  );

  const filteredWeapons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return WEAPON_REGISTRY.filter((w) => {
      const matchesSlot = isSecondary
        ? w.weaponClass === 'Handgun' || w.weaponClass === 'Launcher'
        : w.weaponClass !== 'Handgun' && w.weaponClass !== 'Launcher';
      if (!matchesSlot) return false;
      if (selectedClass !== 'ALL' && w.weaponClass !== selectedClass) return false;
      if (q && !w.name.toLowerCase().includes(q) && !w.weaponClass.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [isSecondary, selectedClass, searchQuery]);

  const updateField = (patch: Partial<LoadoutSlot>) => {
    onUpdateLoadout(activeIndex, { ...loadout, ...patch });
  };

  const updateAttachment = <K extends keyof WeaponAttachments>(key: K, value: WeaponAttachments[K]) => {
    const nextAtt: WeaponAttachments = { ...currentAttachments, [key]: value };
    if (isSecondary) {
      updateField({ secondaryAttachments: nextAtt });
    } else {
      updateField({ primaryAttachments: nextAtt });
    }
  };

  const selectWeapon = (weaponId: string) => {
    if (isSecondary) {
      updateField({ secondaryId: weaponId });
    } else {
      updateField({ primaryId: weaponId });
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#0c0f15]/95 text-slate-100 overflow-hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4 px-6 py-3 border-b border-white/10 bg-[#0a0d12] shrink-0">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#161b26] hover:bg-[#1e2534] border border-white/10 rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <VanguardEmblem compact />
        </div>
        <div className="text-xs text-slate-400 hidden sm:block">
          Create-a-Class Armory · {WEAPON_REGISTRY.length} Original Weapons · Auto-Saved
        </div>
      </div>

      {/* Loadout Slots Strip */}
      <div className="flex items-center gap-2 px-6 py-2.5 border-b border-white/10 bg-[#0e121a] overflow-x-auto shrink-0">
        {loadouts.map((slot, idx) => (
          <button
            key={slot.id}
            type="button"
            onClick={() => onSelectIndex(idx)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
              idx === activeIndex
                ? 'bg-amber-500 text-[#0b0d10] border-amber-400'
                : 'bg-[#151a24] text-slate-300 border-white/10 hover:border-white/25'
            }`}
          >
            {idx + 1}. {slot.name}
          </button>
        ))}
        {loadouts.length < 8 && (
          <button
            type="button"
            onClick={onAddLoadoutSlot}
            aria-label="Add Custom Loadout Slot"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-amber-400 border border-dashed border-white/20 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Slot
          </button>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 overflow-y-auto lg:overflow-hidden">
        {/* Left Column: Slot Editor & 100-Weapon Browser (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-3.5 min-h-0">
          {/* Loadout Name + Category Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-1 bg-[#131822] p-1 rounded border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setEditingSlot('primary');
                  setSelectedClass('ALL');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  editingSlot === 'primary' ? 'bg-amber-500 text-[#0b0d10]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Primary
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingSlot('secondary');
                  setSelectedClass('ALL');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  editingSlot === 'secondary' ? 'bg-amber-500 text-[#0b0d10]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Secondary
              </button>
              <button
                type="button"
                onClick={() => setEditingSlot('perks')}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  editingSlot === 'perks' ? 'bg-amber-500 text-[#0b0d10]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Perks & Gear
              </button>
            </div>

            <input
              type="text"
              aria-label="Loadout Name"
              value={loadout.name}
              maxLength={22}
              onChange={(e) => updateField({ name: e.target.value })}
              className="bg-[#131822] border border-white/15 rounded px-3 py-1.5 text-xs font-semibold text-white w-44 focus:outline-none focus:border-amber-400"
            />
          </div>

          {editingSlot === 'perks' ? (
            <div className="flex-1 min-h-0 space-y-4 overflow-y-auto pr-1">
              <SelectorSection
                title="Perk 1 · Mobility & Survival"
                options={PERK1_OPTIONS}
                selectedId={loadout.perk1}
                onSelect={(id) => updateField({ perk1: id })}
              />
              <SelectorSection
                title="Perk 2 · Weapon Handling & Stealth"
                options={PERK2_OPTIONS}
                selectedId={loadout.perk2}
                onSelect={(id) => updateField({ perk2: id })}
              />
              <SelectorSection
                title="Perk 3 · Tactical Awareness"
                options={PERK3_OPTIONS}
                selectedId={loadout.perk3}
                onSelect={(id) => updateField({ perk3: id })}
              />
              <SelectorSection
                title="Lethal Equipment [Q]"
                options={LETHAL_OPTIONS}
                selectedId={loadout.lethal}
                onSelect={(id) => updateField({ lethal: id })}
              />
              <SelectorSection
                title="Tactical Equipment [E]"
                options={TACTICAL_OPTIONS}
                selectedId={loadout.tactical}
                onSelect={(id) => updateField({ tactical: id })}
              />
            </div>
          ) : (
            <>
              {/* Weapon Class Filter + Search */}
              <div className="flex flex-col gap-2 shrink-0">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedClass('ALL')}
                    className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                      selectedClass === 'ALL'
                        ? 'bg-white text-[#0b0d10] border-white'
                        : 'bg-[#141923] text-slate-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    All ({isSecondary ? 20 : 80})
                  </button>
                  {visibleClasses.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => setSelectedClass(cls.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedClass === cls.id
                          ? 'bg-white text-[#0b0d10] border-white'
                          : 'bg-[#141923] text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {cls.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Search weapons"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search 100 weapons by name or class..."
                    className="w-full bg-[#121720] border border-white/12 rounded pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Scrollable Weapon List */}
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
                {filteredWeapons.map((w) => {
                  const selected = w.id === currentWeapon.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => selectWeapon(w.id)}
                      className={`w-full text-left px-3.5 py-2 rounded border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        selected
                          ? 'bg-[#1c2230] border-amber-400 text-white'
                          : 'bg-[#11151f] border-white/8 text-slate-200 hover:bg-[#171d2a]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm truncate">{w.name}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {w.weaponClass} · {w.fireMode.toUpperCase()} · {w.rpm} RPM · {w.magSize} Rd
                        </div>
                      </div>
                      <span className="font-mono-num text-xs text-amber-300 shrink-0">
                        DMG {w.pellets > 1 ? `${w.damage}×${w.pellets}` : w.damage}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Right Column: Live 3D Weapon Preview, Stats & Gunsmith Attachments (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-3.5 min-h-0 lg:overflow-y-auto pr-0.5">
          {/* Weapon Title + 3D Turntable */}
          <div className="flex flex-col gap-2.5 shrink-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-display text-3xl font-bold tracking-wider uppercase text-white leading-none">
                  {currentWeapon.name}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {currentWeapon.weaponClass} · {currentWeapon.fireMode.toUpperCase()} · {currentWeapon.description}
                </p>
              </div>
              <div className="flex items-center gap-3.5 text-xs font-mono-num text-slate-300">
                <span>TTK {stats.ttkMs}ms</span>
                <span>·</span>
                <span>{stats.rpm} RPM</span>
                <span>·</span>
                <span>MAG {stats.magSize}</span>
                <span>·</span>
                <span>ADS {Math.round(stats.adsTime * 1000)}ms</span>
              </div>
            </div>

            <WeaponPreview3D weapon={currentWeapon} attachments={currentAttachments} />
          </div>

          {/* Live Stat Bars */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-2.5 bg-[#10141d] border border-white/10 rounded p-3.5 shrink-0">
            <StatBar
              label="Damage"
              value={Math.min(
                100,
                Math.round(
                  28 +
                    (currentWeapon.pellets > 1
                      ? currentWeapon.damage * currentWeapon.pellets * 0.45
                      : currentWeapon.damage * 0.62),
                ),
              )}
            />
            <StatBar label="Range" value={stats.range} />
            <StatBar label="Accuracy" value={stats.accuracy} />
            <StatBar label="Recoil Control" value={stats.control} />
            <StatBar label="Mobility" value={stats.mobility} />
            <StatBar label="Handling" value={stats.handling} />
          </div>

          {/* Gunsmith Attachments Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
            <AttachmentSelect
              label="Optic"
              value={currentAttachments.optic}
              options={OPTIC_OPTIONS}
              onChange={(v) => updateAttachment('optic', v)}
            />
            <AttachmentSelect
              label="Muzzle"
              value={currentAttachments.muzzle}
              options={MUZZLE_OPTIONS}
              onChange={(v) => updateAttachment('muzzle', v)}
            />
            <AttachmentSelect
              label="Underbarrel Grip"
              value={currentAttachments.grip}
              options={GRIP_OPTIONS}
              onChange={(v) => updateAttachment('grip', v)}
            />
            <AttachmentSelect
              label="Magazine"
              value={currentAttachments.mag}
              options={MAG_OPTIONS}
              onChange={(v) => updateAttachment('mag', v)}
            />
          </div>

          {/* Camo Finish Swatches */}
          <div className="flex flex-col gap-2 shrink-0">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-amber-400" />
              Weapon Camo Finish
            </span>
            <div className="flex flex-wrap gap-2">
              {CAMO_OPTIONS.map((camo) => {
                const active = currentAttachments.camo === camo.id;
                return (
                  <button
                    key={camo.id}
                    type="button"
                    onClick={() => updateAttachment('camo', camo.id)}
                    className={`flex items-center gap-2 px-3 py-1.5 text-xs rounded border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1c2330] border-amber-400 text-white'
                        : 'bg-[#11151f] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-sm border border-white/20 shrink-0"
                      style={{ backgroundColor: camo.colorHex || currentWeapon.geometry.primaryColor }}
                    />
                    {camo.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const StatBar: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="flex flex-col gap-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-400">{label}</span>
      <span className="font-mono-num text-slate-200">{value}</span>
    </div>
    <div className="h-1.5 bg-white/10 rounded-sm overflow-hidden">
      <div
        className="h-full bg-amber-400 transition-all duration-150"
        style={{ width: `${Math.max(4, Math.min(100, value))}%` }}
      />
    </div>
  </div>
);

function AttachmentSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; name: string; desc: string }[];
  onChange: (val: T) => void;
}) {
  const active = options.find((o) => o.id === value);
  return (
    <div className="flex flex-col gap-1 bg-[#10141d] border border-white/10 rounded p-2.5">
      <label className="text-xs font-semibold text-slate-300">{label}</label>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="bg-[#171d29] border border-white/15 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400 cursor-pointer"
      >
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.name}
          </option>
        ))}
      </select>
      {active && <span className="text-[11px] text-slate-400">{active.desc}</span>}
    </div>
  );
}

function SelectorSection<T extends string>({
  title,
  options,
  selectedId,
  onSelect,
}: {
  title: string;
  options: { id: T; name: string; desc: string }[];
  selectedId: T;
  onSelect: (id: T) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold text-slate-300">{title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((opt) => {
          const active = opt.id === selectedId;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelect(opt.id)}
              className={`text-left p-2.5 rounded border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1c2330] border-amber-400 text-white'
                  : 'bg-[#11151f] border-white/10 text-slate-300 hover:bg-[#171d2a]'
              }`}
            >
              <div className="text-xs font-semibold">{opt.name}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
