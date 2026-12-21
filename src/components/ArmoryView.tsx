import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Crosshair,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Unlock,
} from 'lucide-react';
import {
  BARREL_OPTIONS,
  CAMO_OPTIONS,
  DEFAULT_ATTACHMENTS,
  DEFAULT_SECONDARY_ATTACHMENTS,
  GRIP_OPTIONS,
  LETHAL_OPTIONS,
  MAG_OPTIONS,
  MUZZLE_OPTIONS,
  OPTIC_OPTIONS,
  PERK1_OPTIONS,
  PERK2_OPTIONS,
  PERK3_OPTIONS,
  REAR_GRIP_OPTIONS,
  TACTICAL_OPTIONS,
  WEAPON_BY_ID,
  WEAPON_CLASSES,
  WEAPON_REGISTRY,
} from '../data/weapons';
import {
  AttachmentSlotKey,
  analyzeBuildStacking,
  getSlotOptions,
} from '../game/gunsmith';
import { isAttachmentUnlocked, isWeaponUnlocked } from '../game/progression';
import {
  CareerProfile,
  LoadoutSlot,
  WeaponAttachments,
  WeaponClass,
} from '../types/game';
import {
  AttachmentSlotPanel,
  GunsmithTelemetry,
  WeaponCompareModal,
} from './GunsmithTelemetry';
import { PrestigeBadge } from './PrestigeEmblem';
import { VanguardEmblem } from './TitleEmblem';
import { WeaponPreview3D } from './WeaponPreview3D';

export interface ArmoryViewProps {
  loadouts: LoadoutSlot[];
  activeIndex: number;
  profile: CareerProfile;
  unlockAllPrivate: boolean;
  onSelectIndex: (idx: number) => void;
  onUpdateLoadout: (idx: number, updated: LoadoutSlot) => void;
  onAddLoadoutSlot: () => void;
  onBack: () => void;
}

type FunctionalSlotKey = Exclude<AttachmentSlotKey, 'camo'>;

const GUNSMITH_SLOTS: { key: FunctionalSlotKey; label: string; shortLabel: string }[] = [
  { key: 'optic', label: 'Optic', shortLabel: 'Optic' },
  { key: 'barrel', label: 'Barrel', shortLabel: 'Barrel' },
  { key: 'muzzle', label: 'Muzzle', shortLabel: 'Muzzle' },
  { key: 'grip', label: 'Underbarrel', shortLabel: 'Underbarrel' },
  { key: 'mag', label: 'Magazine', shortLabel: 'Magazine' },
  { key: 'rearGrip', label: 'Rear Grip', shortLabel: 'Rear Grip' },
];

function getOptionName(slot: AttachmentSlotKey, id: string): string {
  const list = getSlotOptions(slot);
  return list.find((o) => o.id === id)?.name ?? id;
}

function getNormalizedAttachments(att: WeaponAttachments, isSecondary: boolean): WeaponAttachments {
  const fallback = isSecondary ? DEFAULT_SECONDARY_ATTACHMENTS : DEFAULT_ATTACHMENTS;
  return {
    optic: att.optic ?? fallback.optic,
    barrel: att.barrel ?? 'standard',
    muzzle: att.muzzle ?? 'standard',
    grip: att.grip ?? fallback.grip,
    mag: att.mag ?? 'standard',
    rearGrip: att.rearGrip ?? 'standard',
    camo: att.camo ?? 'factory',
  };
}

export const ArmoryView: React.FC<ArmoryViewProps> = ({
  loadouts,
  activeIndex,
  profile,
  unlockAllPrivate,
  onSelectIndex,
  onUpdateLoadout,
  onAddLoadoutSlot,
  onBack,
}) => {
  const [editingSlot, setEditingSlot] = useState<'primary' | 'secondary' | 'perks'>('primary');
  const [selectedClass, setSelectedClass] = useState<WeaponClass | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGunsmithSlot, setActiveGunsmithSlot] = useState<FunctionalSlotKey>('optic');
  const [inspectedWeaponId, setInspectedWeaponId] = useState<string | null>(null);
  const [hoverCandidate, setHoverCandidate] = useState<{ slot: AttachmentSlotKey; id: string } | null>(
    null,
  );
  const [compareOpen, setCompareOpen] = useState(false);

  const loadout = loadouts[activeIndex] ?? loadouts[0];
  const isSecondary = editingSlot === 'secondary';

  const equippedWeaponId = isSecondary ? loadout.secondaryId : loadout.primaryId;
  const equippedAttachments = useMemo(
    () =>
      getNormalizedAttachments(
        isSecondary ? loadout.secondaryAttachments : loadout.primaryAttachments,
        isSecondary,
      ),
    [isSecondary, loadout.primaryAttachments, loadout.secondaryAttachments],
  );

  // Clear temporary locked-weapon inspection & hover preview when switching loadout or primary/secondary
  useEffect(() => {
    setInspectedWeaponId(null);
    setHoverCandidate(null);
  }, [activeIndex, editingSlot]);

  const activeWeapon = useMemo(() => {
    if (inspectedWeaponId && WEAPON_BY_ID[inspectedWeaponId]) {
      return WEAPON_BY_ID[inspectedWeaponId];
    }
    return WEAPON_BY_ID[equippedWeaponId] ?? WEAPON_REGISTRY[0];
  }, [inspectedWeaponId, equippedWeaponId]);

  const isInspectingLocked =
    inspectedWeaponId !== null &&
    inspectedWeaponId !== equippedWeaponId &&
    !isWeaponUnlocked(activeWeapon, profile, unlockAllPrivate);

  const baseAttachmentsForView = useMemo<WeaponAttachments>(() => {
    if (isInspectingLocked) {
      return isSecondary
        ? { ...DEFAULT_SECONDARY_ATTACHMENTS }
        : {
            ...DEFAULT_ATTACHMENTS,
            optic: activeWeapon.weaponClass === 'Sniper' ? 'sniper_8x' : 'iron',
            grip: 'none',
          };
    }
    return equippedAttachments;
  }, [isInspectingLocked, isSecondary, activeWeapon.weaponClass, equippedAttachments]);

  const previewAttachments = useMemo<WeaponAttachments>(() => {
    if (!hoverCandidate) return baseAttachmentsForView;
    return {
      ...baseAttachmentsForView,
      [hoverCandidate.slot]: hoverCandidate.id,
    } as WeaponAttachments;
  }, [baseAttachmentsForView, hoverCandidate]);

  const isPreviewingAttachment =
    hoverCandidate !== null && baseAttachmentsForView[hoverCandidate.slot] !== hoverCandidate.id;

  const previewLabel = useMemo(() => {
    if (!hoverCandidate || !isPreviewingAttachment) return undefined;
    return getOptionName(hoverCandidate.slot, hoverCandidate.id);
  }, [hoverCandidate, isPreviewingAttachment]);

  const buildStackingWarning = useMemo(
    () => analyzeBuildStacking(activeWeapon, baseAttachmentsForView),
    [activeWeapon, baseAttachmentsForView],
  );

  const primaryCount = useMemo(
    () => WEAPON_REGISTRY.filter((w) => w.weaponClass !== 'Handgun' && w.weaponClass !== 'Launcher').length,
    [],
  );
  const secondaryCount = WEAPON_REGISTRY.length - primaryCount;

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

  const updateAttachment = <K extends keyof WeaponAttachments>(
    key: K,
    value: WeaponAttachments[K],
  ) => {
    if (isInspectingLocked) return;
    const nextAtt: WeaponAttachments = { ...equippedAttachments, [key]: value };
    if (isSecondary) {
      updateField({ secondaryAttachments: nextAtt });
    } else {
      updateField({ primaryAttachments: nextAtt });
    }
  };

  const handleWeaponClick = (weaponId: string) => {
    const target = WEAPON_BY_ID[weaponId];
    if (!target) return;
    const unlocked = isWeaponUnlocked(target, profile, unlockAllPrivate);
    setHoverCandidate(null);

    if (unlocked) {
      setInspectedWeaponId(null);
      if (isSecondary) {
        updateField({ secondaryId: weaponId });
      } else {
        updateField({ primaryId: weaponId });
      }
    } else {
      // Allow inspecting telemetry & 3D viewmodel of locked weapons without equipping
      setInspectedWeaponId(weaponId);
    }
  };

  const handleResetStockBuild = () => {
    if (isInspectingLocked) return;
    const stock: WeaponAttachments = {
      optic: activeWeapon.weaponClass === 'Sniper' ? 'sniper_8x' : 'iron',
      barrel: 'standard',
      muzzle: 'standard',
      grip: 'none',
      mag: 'standard',
      rearGrip: 'standard',
      camo: equippedAttachments.camo,
    };
    if (isSecondary) {
      updateField({ secondaryAttachments: stock });
    } else {
      updateField({ primaryAttachments: stock });
    }
  };

  const checkAttachmentUnlocked = (unlockLevel?: number) =>
    !isInspectingLocked && isAttachmentUnlocked(unlockLevel, profile, unlockAllPrivate);

  // Reference all option arrays so total catalog summary is always accurate
  const totalAttachmentModules =
    OPTIC_OPTIONS.length +
    BARREL_OPTIONS.length +
    MUZZLE_OPTIONS.length +
    GRIP_OPTIONS.length +
    MAG_OPTIONS.length +
    REAR_GRIP_OPTIONS.length;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#0a0d14]/96 text-slate-100 overflow-hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4 px-5 md:px-6 py-3 border-b border-white/12 bg-[#080b11] shrink-0">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#151b27] hover:bg-[#1e2638] border border-white/12 rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <VanguardEmblem compact />
        </div>

        <div className="flex items-center gap-3">
          {unlockAllPrivate && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-sky-500/15 border border-sky-400/40 text-[11px] font-mono-num font-semibold text-sky-300">
              <Unlock className="w-3.5 h-3.5" />
              UNLOCK ALL (PRIVATE MATCH)
            </span>
          )}
          <div className="hidden lg:block text-xs font-mono-num text-slate-400">
            {WEAPON_REGISTRY.length} Weapons · {totalAttachmentModules} Modules · 6-Slot Gunsmith
          </div>
          <div className="flex items-center gap-2 px-2.5 py-1 rounded bg-[#101521] border border-white/10">
            <PrestigeBadge prestige={profile.prestige} level={profile.level} size="sm" />
            <span className="font-mono-num text-xs font-semibold text-amber-300">
              LVL {profile.level}
            </span>
          </div>
        </div>
      </div>

      {/* Loadout Slots Strip */}
      <div className="flex items-center gap-2 px-5 md:px-6 py-2.5 border-b border-white/10 bg-[#0d1119] overflow-x-auto shrink-0">
        {loadouts.map((slot, idx) => (
          <button
            key={slot.id}
            type="button"
            onClick={() => onSelectIndex(idx)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
              idx === activeIndex
                ? 'bg-amber-500 text-[#090d14] border-amber-300'
                : 'bg-[#141a26] text-slate-300 border-white/10 hover:border-white/25'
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
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 md:p-5 overflow-y-auto lg:overflow-hidden">
        {/* Left Column: Slot Editor & 40-Weapon Browser (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-3 min-h-0">
          {/* Loadout Name + Category Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1 bg-[#111622] p-1 rounded border border-white/12">
              <button
                type="button"
                onClick={() => {
                  setEditingSlot('primary');
                  setSelectedClass('ALL');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  editingSlot === 'primary' ? 'bg-amber-500 text-[#090d14]' : 'text-slate-300 hover:text-white'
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
                  editingSlot === 'secondary' ? 'bg-amber-500 text-[#090d14]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Secondary
              </button>
              <button
                type="button"
                onClick={() => setEditingSlot('perks')}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  editingSlot === 'perks' ? 'bg-amber-500 text-[#090d14]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Perks &amp; Gear
              </button>
            </div>

            <input
              type="text"
              aria-label="Loadout Name"
              value={loadout.name}
              maxLength={22}
              onChange={(e) => updateField({ name: e.target.value })}
              className="bg-[#111622] border border-white/15 rounded px-3 py-1.5 text-xs font-semibold text-white w-40 focus:outline-none focus:border-amber-400"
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
                title="Lethal Equipment"
                options={LETHAL_OPTIONS}
                selectedId={loadout.lethal}
                onSelect={(id) => updateField({ lethal: id })}
              />
              <SelectorSection
                title="Tactical Equipment"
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
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
                      selectedClass === 'ALL'
                        ? 'bg-white text-[#090d14] border-white'
                        : 'bg-[#121722] text-slate-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    All ({isSecondary ? secondaryCount : primaryCount})
                  </button>
                  {visibleClasses.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => setSelectedClass(cls.id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedClass === cls.id
                          ? 'bg-white text-[#090d14] border-white'
                          : 'bg-[#121722] text-slate-300 border-white/10 hover:border-white/25'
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
                    placeholder={`Search ${WEAPON_REGISTRY.length} balanced weapons...`}
                    className="w-full bg-[#101520] border border-white/12 rounded pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Scrollable Curated Weapon List */}
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
                {filteredWeapons.map((w) => {
                  const isEquipped = w.id === equippedWeaponId;
                  const isInspected = w.id === activeWeapon.id;
                  const unlocked = isWeaponUnlocked(w, profile, unlockAllPrivate);
                  const closeTtk = w.ttkByDistance[0]?.bodyMs ?? 0;

                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleWeaponClick(w.id)}
                      className={`w-full text-left px-3 py-2.5 rounded border transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                        isEquipped
                          ? 'bg-[#1b2334] border-amber-400 text-white shadow-[0_0_12px_rgba(245,158,11,0.12)]'
                          : isInspected
                          ? 'bg-[#171d2d] border-sky-400/75 text-white'
                          : unlocked
                          ? 'bg-[#0f141f] border-white/8 text-slate-200 hover:bg-[#161d2c] hover:border-white/20'
                          : 'bg-[#0b0f17] border-white/6 text-slate-400 hover:bg-[#121724] hover:border-white/15'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`font-semibold text-sm truncate ${unlocked ? '' : 'text-slate-300'}`}>
                            {w.name}
                          </span>
                          {w.featured && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-[9px] font-mono-num font-bold uppercase text-amber-300 shrink-0">
                              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                              Featured
                            </span>
                          )}
                          {isEquipped && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5 font-mono-num">
                          {w.weaponClass} · {w.fireMode.toUpperCase()} · {w.rpm} RPM · {w.magSize} Rd
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {!unlocked ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/35 text-[10px] font-mono-num font-semibold text-rose-300">
                            <Lock className="w-2.5 h-2.5" />
                            LVL {w.unlockLevel}
                          </span>
                        ) : (
                          <span className="font-mono-num text-xs font-semibold text-amber-300">
                            {w.pellets > 1 ? `${w.damage}×${w.pellets}` : `${w.damage} DMG`}
                          </span>
                        )}
                        <span className="font-mono-num text-[10px] text-slate-500">
                          {closeTtk === 0 ? '1-Shot' : `${closeTtk}ms TTK`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Right Column: Live 3D Turntable, Telemetry, 6-Slot Gunsmith & Camo (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-3.5 min-h-0 lg:overflow-y-auto pr-1">
          {/* Locked Inspection Notice Banner */}
          {isInspectingLocked && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-md bg-rose-500/12 border border-rose-400/45 text-xs">
              <div className="flex items-center gap-2 text-rose-200">
                <Lock className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  Inspecting locked weapon <strong className="text-white">{activeWeapon.name}</strong> · Unlocks at{' '}
                  <strong className="font-mono-num text-amber-300">Level {activeWeapon.unlockLevel}</strong> (or toggle{' '}
                  <span className="text-sky-300 font-semibold">Unlock All</span> inside Custom Lobby).
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectedWeaponId(null)}
                className="px-2.5 py-1 rounded bg-[#151c2a] hover:bg-[#1e273a] border border-white/15 text-[11px] font-semibold text-slate-100 cursor-pointer whitespace-nowrap"
              >
                Return to Equipped
              </button>
            </div>
          )}

          {/* Weapon Header + Build Warning + Actions */}
          <div className="flex flex-col gap-2.5 shrink-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-3xl font-bold tracking-wider uppercase text-white leading-none">
                    {activeWeapon.name}
                  </h2>
                  {activeWeapon.featured && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-mono-num font-bold uppercase text-amber-300">
                      <Sparkles className="w-3 h-3" />
                      Hero Showcase
                    </span>
                  )}
                  {isInspectingLocked && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/45 text-[10px] font-mono-num font-bold uppercase text-rose-300">
                      <Lock className="w-3 h-3" />
                      Equip Locked · LVL {activeWeapon.unlockLevel}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {activeWeapon.weaponClass} · {activeWeapon.fireMode.toUpperCase()} · {activeWeapon.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {buildStackingWarning && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/18 border border-amber-400/50 text-[11px] font-mono-num font-semibold text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {buildStackingWarning}
                  </span>
                )}
                {!isInspectingLocked && (
                  <button
                    type="button"
                    onClick={handleResetStockBuild}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#131926] hover:bg-[#1b2334] border border-white/12 text-[11px] font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Stock
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCompareOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-[11px] font-semibold text-sky-200 transition-colors cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
                  Compare
                </button>
              </div>
            </div>

            {/* Live HiDPI 3D Weapon Preview (reflects hover preview attachments without WebGL teardown) */}
            <WeaponPreview3D
              weapon={activeWeapon}
              attachments={previewAttachments}
              isPreviewing={isPreviewingAttachment}
              previewLabel={previewLabel}
              className="h-48 sm:h-52"
            />
          </div>

          {/* Mastery & Tactical Weapon Camos (BO1 24K Gold, Dark Matter, Diamond, Dark Aether + Tactical) */}
          <div className="bg-[#0d1119]/92 border border-amber-400/20 rounded-lg p-3.5 flex flex-col gap-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-300 flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-amber-400" />
                Mastery &amp; Tactical Camos
              </span>
              <span className="text-[10px] font-mono-num text-slate-400">
                Hover for live 3D preview · Kept across Prestiges
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {CAMO_OPTIONS.map((camo) => {
                const active = baseAttachmentsForView.camo === camo.id;
                const isMastery =
                  camo.id === 'bo1_gold' ||
                  camo.id === 'dark_matter' ||
                  camo.id === 'diamond_mastery' ||
                  camo.id === 'dark_aether';
                const swatchBg =
                  camo.id === 'bo1_gold'
                    ? 'linear-gradient(135deg, #fff1a8 0%, #f5c542 45%, #a16207 100%)'
                    : camo.id === 'dark_matter'
                    ? 'linear-gradient(135deg, #1e0838 0%, #9333ea 48%, #ec4899 78%, #38bdf8 100%)'
                    : camo.id === 'diamond_mastery'
                    ? 'linear-gradient(135deg, #ffffff 0%, #cbd5e1 45%, #38bdf8 100%)'
                    : camo.id === 'dark_aether'
                    ? 'linear-gradient(135deg, #1a0736 0%, #7c3aed 55%, #22d3ee 100%)'
                    : camo.colorHex || activeWeapon.geometry.primaryColor;
                return (
                  <button
                    key={camo.id}
                    type="button"
                    disabled={isInspectingLocked}
                    title={camo.desc}
                    onMouseEnter={() => setHoverCandidate({ slot: 'camo', id: camo.id })}
                    onMouseLeave={() => setHoverCandidate(null)}
                    onClick={() => updateAttachment('camo', camo.id)}
                    className={`flex items-center gap-2 px-3 py-1.5 text-xs rounded border transition-colors ${
                      active
                        ? 'bg-[#1c2435] border-amber-400 text-white shadow-[0_0_12px_rgba(245,158,11,0.28)]'
                        : isMastery
                        ? 'bg-[#131826] border-purple-400/35 text-slate-100 hover:border-amber-300/60'
                        : 'bg-[#0b0f17] border-white/10 text-slate-300 hover:border-white/25'
                    } ${isInspectingLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <span
                      className="w-4 h-4 rounded-sm border border-white/30 shrink-0"
                      style={{ background: swatchBg }}
                    />
                    <span className={isMastery ? 'font-semibold' : ''}>{camo.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Gunsmith Telemetry: 10-Spec Grid + TTK Curve + 2D Recoil Plot */}
          <GunsmithTelemetry
            weapon={activeWeapon}
            attachments={baseAttachmentsForView}
            previewAttachments={previewAttachments}
            allWeapons={WEAPON_REGISTRY}
            onOpenCompare={() => setCompareOpen(true)}
          />

          {/* Interactive 6-Slot Gunsmith Workbench */}
          <div className="bg-[#0d1119]/92 backdrop-blur-md border border-white/12 rounded-lg p-4 flex flex-col gap-3.5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-300">
                6-Slot Gunsmith Workbench
              </span>
              <span className="text-[11px] font-mono-num text-slate-400">
                {isInspectingLocked ? 'Inspection Preview Only' : 'Click any slot to customize'}
              </span>
            </div>

            {/* 6 Interactive Slot Selector Cards */}
            <div
              role="tablist"
              aria-label="Gunsmith attachment slots"
              className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2"
            >
              {GUNSMITH_SLOTS.map((slot) => {
                const isSelected = activeGunsmithSlot === slot.key;
                const equippedId = baseAttachmentsForView[slot.key];
                const equippedName = getOptionName(slot.key, equippedId);
                const isModified =
                  equippedId !== 'standard' && equippedId !== 'none' && equippedId !== 'iron';

                return (
                  <button
                    key={slot.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setActiveGunsmithSlot(slot.key);
                      setHoverCandidate(null);
                    }}
                    className={`text-left px-2.5 py-2 rounded border transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                      isSelected
                        ? 'bg-[#1a2335] border-amber-400 text-white shadow-[0_0_12px_rgba(245,158,11,0.16)]'
                        : 'bg-[#0a0e16] border-white/10 text-slate-300 hover:bg-[#131926] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                        {slot.shortLabel}
                      </span>
                      {isModified && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                      )}
                    </div>
                    <span className="text-[11px] font-semibold truncate text-slate-100">
                      {equippedName}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Slot Candidates + Smart Pros/Cons/Verdict Panel */}
            <AttachmentSlotPanel
              slot={activeGunsmithSlot}
              slotLabel={
                GUNSMITH_SLOTS.find((s) => s.key === activeGunsmithSlot)?.label ?? activeGunsmithSlot
              }
              weapon={activeWeapon}
              equippedId={baseAttachmentsForView[activeGunsmithSlot]}
              hoveredId={
                hoverCandidate?.slot === activeGunsmithSlot ? hoverCandidate.id : null
              }
              attachments={baseAttachmentsForView}
              isOptionUnlocked={checkAttachmentUnlocked}
              onHover={(id) =>
                setHoverCandidate(id ? { slot: activeGunsmithSlot, id } : null)
              }
              onSelect={(id) => {
                updateAttachment(
                  activeGunsmithSlot,
                  id as WeaponAttachments[typeof activeGunsmithSlot],
                );
              }}
            />
          </div>
        </div>
      </div>

      {/* Native <dialog> Side-by-Side Weapon Comparison Modal */}
      <WeaponCompareModal
        open={compareOpen}
        weaponA={activeWeapon}
        attachmentsA={baseAttachmentsForView}
        allWeapons={WEAPON_REGISTRY}
        onClose={() => setCompareOpen(false)}
      />
    </div>
  );
};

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
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">{title}</h3>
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
                  ? 'bg-[#1c2435] border-amber-400 text-white'
                  : 'bg-[#0f141e] border-white/10 text-slate-300 hover:bg-[#161e2e]'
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
