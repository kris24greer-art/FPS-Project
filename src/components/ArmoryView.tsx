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
  Unlock,
  UserCheck,
} from 'lucide-react';
import {
  DEFAULT_OPERATOR_ID,
  OPERATORS,
  SQUAD_BANNERS,
  getOperatorDef,
  isUpgradedWeapon,
} from '../assets/visualRegistry';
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
import { OperatorPreview3D } from './OperatorPreview3D';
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
  onOpenSightAlignment?: (weaponId: string, opticId: WeaponAttachments['optic']) => void;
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
  onOpenSightAlignment,
  onBack,
}) => {
  const [editingSlot, setEditingSlot] = useState<'primary' | 'secondary' | 'operator' | 'perks'>('primary');
  const [squadBannerVariant, setSquadBannerVariant] = useState<'updated' | 'original'>('updated');
  const [selectedClass, setSelectedClass] = useState<WeaponClass | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGunsmithSlot, setActiveGunsmithSlot] = useState<FunctionalSlotKey>('optic');
  const [inspectedWeaponId, setInspectedWeaponId] = useState<string | null>(null);
  const [hoverCandidate, setHoverCandidate] = useState<{ slot: AttachmentSlotKey; id: string } | null>(
    null,
  );
  const [compareOpen, setCompareOpen] = useState(false);

  const loadout = loadouts[activeIndex] ?? loadouts[0];
  const selectedOperator = getOperatorDef(loadout.operatorId ?? DEFAULT_OPERATOR_ID);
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

  const totalAttachmentModules =
    OPTIC_OPTIONS.length +
    BARREL_OPTIONS.length +
    MUZZLE_OPTIONS.length +
    GRIP_OPTIONS.length +
    MAG_OPTIONS.length +
    REAR_GRIP_OPTIONS.length;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#0b0d0e]/98 text-[#e8e4da] overflow-hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4 px-5 py-2.5 border-b border-[rgba(214,205,184,0.14)] bg-[#141716] shrink-0">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#e8e4da] bg-[#1a1e1b] hover:bg-[#242a25] border border-[rgba(214,205,184,0.16)] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <VanguardEmblem compact />
        </div>

        <div className="flex items-center gap-3">
          {unlockAllPrivate && (
            <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-mono-num font-semibold text-[#8ca478]">
              <Unlock className="w-3.5 h-3.5" />
              PRIVATE UNLOCK ALL
            </span>
          )}
          <div className="hidden lg:block text-xs font-mono-num text-[#8e948f]">
            {WEAPON_REGISTRY.length} Weapons · {totalAttachmentModules} Modules
          </div>
          {onOpenSightAlignment && (
            <button
              type="button"
              data-testid="armory-edit-sight-btn"
              onClick={() => onOpenSightAlignment(activeWeapon.id, equippedAttachments.optic)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider bg-[#c98a2c]/20 hover:bg-[#c98a2c]/32 border border-[#c98a2c]/65 text-[#f4d79e] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5 text-[#c98a2c]" />
              Edit Sight Alignment
            </button>
          )}
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.14)]">
            <PrestigeBadge prestige={profile.prestige} level={profile.level} size="sm" />
            <span className="font-mono-num text-xs font-semibold text-[#c98a2c]">
              LVL {profile.level}
            </span>
          </div>
        </div>
      </div>

      {/* Loadout Slots Strip */}
      <div className="flex items-center gap-2 px-5 py-2 border-b border-[rgba(214,205,184,0.12)] bg-[#0b0d0e] overflow-x-auto shrink-0">
        {loadouts.map((slot, idx) => (
          <button
            key={slot.id}
            type="button"
            onClick={() => onSelectIndex(idx)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
              idx === activeIndex
                ? 'bg-[#c98a2c] text-[#0b0d0e] border-[#c98a2c]'
                : 'bg-[#141716] text-[#c8b58a] border-[rgba(214,205,184,0.14)] hover:border-[rgba(214,205,184,0.3)]'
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
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#c8b58a] hover:text-[#c98a2c] border border-dashed border-[rgba(214,205,184,0.22)] rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Slot
          </button>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5 overflow-y-auto lg:overflow-hidden">
        {/* Left Column: 40-Weapon Browser (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-3 min-h-0">
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1 bg-[#141716] p-1 rounded-sm border border-[rgba(214,205,184,0.14)]">
              <button
                type="button"
                onClick={() => {
                  setEditingSlot('primary');
                  setSelectedClass('ALL');
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                  editingSlot === 'primary' ? 'bg-[#c98a2c] text-[#0b0d0e]' : 'text-[#c8b58a] hover:text-[#e8e4da]'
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
                className={`px-2.5 py-1 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                  editingSlot === 'secondary' ? 'bg-[#c98a2c] text-[#0b0d0e]' : 'text-[#c8b58a] hover:text-[#e8e4da]'
                }`}
              >
                Secondary
              </button>
              <button
                type="button"
                data-testid="armory-tab-operator"
                onClick={() => setEditingSlot('operator')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                  editingSlot === 'operator' ? 'bg-[#c98a2c] text-[#0b0d0e]' : 'text-[#c8b58a] hover:text-[#e8e4da]'
                }`}
              >
                Operator
              </button>
              <button
                type="button"
                onClick={() => setEditingSlot('perks')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                  editingSlot === 'perks' ? 'bg-[#c98a2c] text-[#0b0d0e]' : 'text-[#c8b58a] hover:text-[#e8e4da]'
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
              className="bg-[#141716] border border-[rgba(214,205,184,0.16)] rounded-sm px-2.5 py-1.5 text-xs font-semibold text-[#e8e4da] w-32 focus:outline-none focus:border-[#c98a2c]"
            />
          </div>

          {/* Compact Active Operator Quick Bar (visible on Weapon/Perks tabs so operator is always 1 click away) */}
          {editingSlot !== 'operator' && (
            <button
              type="button"
              onClick={() => setEditingSlot('operator')}
              data-testid="armory-operator-quick-card"
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-sm bg-[#141716] hover:bg-[#1a1e1b] border border-[rgba(214,205,184,0.14)] transition-colors cursor-pointer shrink-0 text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={selectedOperator.frontUrl}
                  alt={selectedOperator.callsign}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-sm object-cover border border-[rgba(214,205,184,0.2)] shrink-0"
                  style={{ objectPosition: `50% ${selectedOperator.portraitFocusY}%` }}
                />
                <div className="min-w-0">
                  <div className="text-[11px] text-[#8e948f]">Active Operator</div>
                  <div className="text-xs font-semibold text-[#e8e4da] truncate">
                    {selectedOperator.callsign} · {selectedOperator.role}
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#c98a2c] whitespace-nowrap shrink-0">
                Change
              </span>
            </button>
          )}

          {editingSlot === 'operator' ? (
            <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto pr-1">
              {/* Squad Group Overview Banner */}
              <div className="rounded-sm border border-[rgba(214,205,184,0.16)] bg-[#141716] overflow-hidden shrink-0">
                <div className="relative aspect-[16/9] w-full bg-[#0b0d0e]">
                  <img
                    src={squadBannerVariant === 'updated' ? SQUAD_BANNERS.updated : SQUAD_BANNERS.original}
                    alt="Task Force Vanguard Squad Lineup"
                    referrerPolicy="no-referrer"
                    data-testid="operator-squad-banner"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0b0d0e]/90 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-2.5 inset-x-3 flex items-end justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-mono-num text-[#c8b58a]">Task Force Vanguard</div>
                      <div className="font-display text-sm font-bold tracking-wider uppercase text-[#e8e4da]">
                        Playable Squad Roster
                      </div>
                    </div>
                    <div className="flex items-center gap-1 bg-[#0b0d0e]/90 p-0.5 rounded-sm border border-[rgba(214,205,184,0.18)]">
                      <button
                        type="button"
                        onClick={() => setSquadBannerVariant('updated')}
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-sm cursor-pointer ${
                          squadBannerVariant === 'updated'
                            ? 'bg-[#c98a2c] text-[#0b0d0e]'
                            : 'text-[#c8b58a] hover:text-[#e8e4da]'
                        }`}
                      >
                        Field
                      </button>
                      <button
                        type="button"
                        onClick={() => setSquadBannerVariant('original')}
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-sm cursor-pointer ${
                          squadBannerVariant === 'original'
                            ? 'bg-[#c98a2c] text-[#0b0d0e]'
                            : 'text-[#c8b58a] hover:text-[#e8e4da]'
                        }`}
                      >
                        Hangar
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Selectable Operator Cards with Cropped Front Portraits */}
              <div className="grid grid-cols-1 gap-2" data-testid="operator-card-list">
                {OPERATORS.map((op) => {
                  const isActive = op.id === selectedOperator.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      data-testid={`operator-card-${op.id}`}
                      onClick={() => updateField({ operatorId: op.id })}
                      className={`w-full text-left p-2 rounded-sm border transition-all cursor-pointer flex items-center gap-3 ${
                        isActive
                          ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                          : 'bg-[#141716] border-[rgba(214,205,184,0.12)] text-[#e8e4da] hover:bg-[#1a1e1b] hover:border-[rgba(214,205,184,0.26)]'
                      }`}
                    >
                      <div className="w-14 h-16 rounded-sm overflow-hidden border border-[rgba(214,205,184,0.18)] bg-[#0b0d0e] shrink-0">
                        <img
                          src={op.frontUrl}
                          alt={`${op.callsign} — ${op.role}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                          style={{ objectPosition: `50% ${op.portraitFocusY}%` }}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-base font-bold tracking-wide uppercase text-[#e8e4da] truncate">
                            {op.callsign}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c98a2c] shrink-0">
                              <UserCheck className="w-3.5 h-3.5" />
                              Equipped
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#c8b58a] mt-0.5">
                          {op.code}. {op.role} · {op.faction}
                        </div>
                        <p className="text-[11px] text-[#8e948f] mt-1 line-clamp-2 leading-snug">
                          {op.bio}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : editingSlot === 'perks' ? (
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
              <div className="flex flex-col gap-2 shrink-0">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedClass('ALL')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-sm border transition-colors cursor-pointer ${
                      selectedClass === 'ALL'
                        ? 'bg-[#e8e4da] text-[#0b0d0e] border-[#e8e4da]'
                        : 'bg-[#141716] text-[#c8b58a] border-[rgba(214,205,184,0.14)] hover:border-[rgba(214,205,184,0.3)]'
                    }`}
                  >
                    All ({isSecondary ? secondaryCount : primaryCount})
                  </button>
                  {visibleClasses.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => setSelectedClass(cls.id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedClass === cls.id
                          ? 'bg-[#e8e4da] text-[#0b0d0e] border-[#e8e4da]'
                          : 'bg-[#141716] text-[#c8b58a] border-[rgba(214,205,184,0.14)] hover:border-[rgba(214,205,184,0.3)]'
                      }`}
                    >
                      {cls.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8e948f] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Search weapons"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${WEAPON_REGISTRY.length} weapons...`}
                    className="w-full bg-[#141716] border border-[rgba(214,205,184,0.14)] rounded-sm pl-8 pr-3 py-1.5 text-xs text-[#e8e4da] focus:outline-none focus:border-[#c98a2c]"
                  />
                </div>
              </div>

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
                      className={`w-full text-left px-3 py-2 rounded-sm border transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                        isEquipped
                          ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                          : isInspected
                          ? 'bg-[#1a1e1b] border-[#c8b58a] text-[#e8e4da]'
                          : unlocked
                          ? 'bg-[#141716] border-[rgba(214,205,184,0.12)] text-[#e8e4da] hover:bg-[#1a1e1b] hover:border-[rgba(214,205,184,0.24)]'
                          : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.08)] text-[#8e948f] hover:bg-[#141716]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-semibold text-sm truncate ${unlocked ? 'text-[#e8e4da]' : 'text-[#8e948f]'}`}>
                            {w.name}
                          </span>
                          {isUpgradedWeapon(w.id) && (
                            <span className="text-[10px] font-mono-num font-semibold text-[#8ca478] shrink-0">
                              HD 3-Angle
                            </span>
                          )}
                          {isEquipped && <Check className="w-3.5 h-3.5 text-[#c98a2c] shrink-0" />}
                        </div>
                        <div className="text-[11px] text-[#8e948f] truncate mt-0.5 font-mono-num">
                          {w.weaponClass} · {w.fireMode.toUpperCase()} · {w.rpm} RPM · {w.magSize} Rd
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-0.5 shrink-0">
                        {!unlocked ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono-num font-semibold text-[#d46255]">
                            <Lock className="w-2.5 h-2.5" />
                            LVL {w.unlockLevel}
                          </span>
                        ) : (
                          <span className="font-mono-num text-xs font-semibold text-[#c98a2c]">
                            {w.pellets > 1 ? `${w.damage}×${w.pellets}` : `${w.damage} DMG`}
                          </span>
                        )}
                        <span className="font-mono-num text-[10px] text-[#8e948f]">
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

        {/* Right Column: Operator Live 3D Inspect OR Weapon 3D Turntable + Gunsmith (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-3 min-h-0 lg:overflow-y-auto pr-1">
          {editingSlot === 'operator' ? (
            <div className="flex-1 min-h-0 flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="text-xs font-mono-num text-[#c8b58a]">
                    Operator {selectedOperator.code} · {selectedOperator.faction}
                  </div>
                  <h2 className="font-display text-3xl font-bold tracking-wider uppercase text-[#e8e4da] leading-tight mt-0.5">
                    {selectedOperator.callsign} — {selectedOperator.role}
                  </h2>
                  <p className="text-xs text-[#8e948f] mt-1 max-w-2xl">
                    {selectedOperator.bio}
                  </p>
                </div>
                <div className="text-right text-xs text-[#8e948f] shrink-0">
                  <div>Saved to Loadout #{activeIndex + 1}</div>
                  <div className="text-[#8ca478] font-medium mt-0.5">Synced to Party &amp; Match</div>
                </div>
              </div>

              <OperatorPreview3D
                operatorId={selectedOperator.id}
                className="flex-1 min-h-[340px] sm:min-h-[420px]"
              />

              {/* Front & Rear High-Res Reference Cards */}
              <div className="grid grid-cols-2 gap-3 shrink-0">
                <div className="bg-[#141716] border border-[rgba(214,205,184,0.14)] rounded-sm p-2.5 flex items-center gap-3">
                  <img
                    src={selectedOperator.frontUrl}
                    alt={`${selectedOperator.callsign} Front`}
                    referrerPolicy="no-referrer"
                    className="w-16 h-20 object-cover object-top rounded-sm border border-[rgba(214,205,184,0.18)] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#e8e4da]">Front Profile</div>
                    <div className="text-[11px] text-[#8e948f] mt-0.5">
                      Primary combat silhouette, chest rig, optics, and weapon stance.
                    </div>
                  </div>
                </div>
                <div className="bg-[#141716] border border-[rgba(214,205,184,0.14)] rounded-sm p-2.5 flex items-center gap-3">
                  <img
                    src={selectedOperator.rearUrl}
                    alt={`${selectedOperator.callsign} Rear`}
                    referrerPolicy="no-referrer"
                    className="w-16 h-20 object-cover object-top rounded-sm border border-[rgba(214,205,184,0.18)] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#e8e4da]">Rear Profile</div>
                    <div className="text-[11px] text-[#8e948f] mt-0.5">
                      Back pack, breach gear, comms harness, and directional rear visibility.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
          {isInspectingLocked && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-sm bg-[#b83a2d]/15 border border-[#b83a2d]/50 text-xs">
              <div className="flex items-center gap-2 text-[#e8e4da]">
                <Lock className="w-4 h-4 text-[#d46255] shrink-0" />
                <span>
                  Inspecting locked weapon <strong>{activeWeapon.name}</strong> · Unlocks at{' '}
                  <strong className="font-mono-num text-[#c98a2c]">Level {activeWeapon.unlockLevel}</strong>.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectedWeaponId(null)}
                className="px-2.5 py-1 rounded-sm bg-[#1a1e1b] hover:bg-[#242a25] border border-[rgba(214,205,184,0.18)] text-[11px] font-semibold text-[#e8e4da] cursor-pointer whitespace-nowrap"
              >
                Return to Equipped
              </button>
            </div>
          )}

          {/* Weapon Header + Actions */}
          <div className="flex flex-col gap-2.5 shrink-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-3xl font-bold tracking-wider uppercase text-[#e8e4da] leading-none">
                    {activeWeapon.name}
                  </h2>
                  {isInspectingLocked && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono-num font-bold uppercase text-[#d46255]">
                      <Lock className="w-3 h-3" />
                      Locked · LVL {activeWeapon.unlockLevel}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#8e948f] mt-1">
                  {activeWeapon.weaponClass} · {activeWeapon.fireMode.toUpperCase()} · {activeWeapon.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {buildStackingWarning && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-[#c98a2c]/15 border border-[#c98a2c]/45 text-[11px] font-mono-num font-semibold text-[#c98a2c]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {buildStackingWarning}
                  </span>
                )}
                {!isInspectingLocked && (
                  <button
                    type="button"
                    onClick={handleResetStockBuild}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#141716] hover:bg-[#1a1e1b] border border-[rgba(214,205,184,0.16)] text-[11px] font-semibold text-[#c8b58a] hover:text-[#e8e4da] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Stock
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCompareOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#1a1e1b] hover:bg-[#242a25] border border-[#c8b58a]/40 text-[11px] font-semibold text-[#c8b58a] transition-colors cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#c98a2c]" />
                  Compare
                </button>
              </div>
            </div>

            <WeaponPreview3D
              weapon={activeWeapon}
              attachments={previewAttachments}
              isPreviewing={isPreviewingAttachment}
              previewLabel={previewLabel}
              className="h-44 sm:h-50"
            />
          </div>

          {/* Camos */}
          <div className="bg-[#141716] border border-[rgba(214,205,184,0.14)] rounded-sm p-3.5 flex flex-col gap-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#c8b58a] flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-[#c98a2c]" />
                Weapon Camos
              </span>
              <span className="text-[10px] font-mono-num text-[#8e948f]">
                Hover for live 3D preview
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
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
                    ? 'linear-gradient(135deg, #ffffff 0%, #cbd5e1 45%, #94a3b8 100%)'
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
                    className={`flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-sm border transition-colors ${
                      active
                        ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                        : isMastery
                        ? 'bg-[#1a1e1b]/70 border-[#c8b58a]/30 text-[#e8e4da] hover:border-[#c98a2c]/60'
                        : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#c8b58a] hover:border-[rgba(214,205,184,0.28)]'
                    } ${isInspectingLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-xs border border-[rgba(214,205,184,0.3)] shrink-0"
                      style={{ background: swatchBg }}
                    />
                    <span className={isMastery ? 'font-semibold' : ''}>{camo.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Telemetry */}
          <GunsmithTelemetry
            weapon={activeWeapon}
            attachments={baseAttachmentsForView}
            previewAttachments={previewAttachments}
            allWeapons={WEAPON_REGISTRY}
            onOpenCompare={() => setCompareOpen(true)}
          />

          {/* 6-Slot Gunsmith Workbench */}
          <div className="bg-[#141716] border border-[rgba(214,205,184,0.14)] rounded-sm p-4 flex flex-col gap-3 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#c8b58a]">
                6-Slot Gunsmith
              </span>
              <span className="text-[11px] font-mono-num text-[#8e948f]">
                {isInspectingLocked ? 'Inspection Preview Only' : 'Select slot to customize'}
              </span>
            </div>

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
                    className={`text-left px-2.5 py-2 rounded-sm border transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                      isSelected
                        ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                        : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#c8b58a] hover:bg-[#1a1e1b] hover:border-[rgba(214,205,184,0.25)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#8e948f]">
                        {slot.shortLabel}
                      </span>
                      {isModified && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#c98a2c] shrink-0" />
                      )}
                    </div>
                    <span className="text-[11px] font-semibold truncate text-[#e8e4da]">
                      {equippedName}
                    </span>
                  </button>
                );
              })}
            </div>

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
            </>
          )}
        </div>
      </div>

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
      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#c8b58a]">{title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((opt) => {
          const active = opt.id === selectedId;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelect(opt.id)}
              className={`text-left p-2.5 rounded-sm border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                  : 'bg-[#141716] border-[rgba(214,205,184,0.12)] text-[#c8b58a] hover:bg-[#1a1e1b]'
              }`}
            >
              <div className="text-xs font-semibold text-[#e8e4da]">{opt.name}</div>
              <div className="text-[11px] text-[#8e948f] mt-0.5">{opt.desc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
