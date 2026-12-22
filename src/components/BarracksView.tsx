import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  Clock,
  Crosshair,
  Flame,
  Lock,
  Shield,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { WEAPON_BY_ID } from '../data/weapons';
import {
  MAX_LEVEL,
  MAX_PRESTIGE,
  PRESTIGE_TIERS,
  canEnterPrestige,
  computeCareerDerivedStats,
  getPrestigeTier,
  getRankTitle,
  xpRequiredForLevel,
} from '../game/progression';
import { CareerProfile } from '../types/game';
import { PrestigeBadge } from './PrestigeEmblem';
import { VanguardEmblem } from './TitleEmblem';

export interface BarracksViewProps {
  callsign: string;
  profile: CareerProfile;
  onEnterPrestige: () => void;
  onToggleShowPrestige: (show: boolean) => void;
  onBack: () => void;
}

export const BarracksView: React.FC<BarracksViewProps> = ({
  callsign,
  profile,
  onEnterPrestige,
  onToggleShowPrestige,
  onBack,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmDialogRef = useRef<HTMLDialogElement | null>(null);
  const confirmTitleId = useId();

  const xpNeeded = xpRequiredForLevel(profile.level);
  const xpPct = Math.max(0, Math.min(100, (profile.xp / Math.max(1, xpNeeded)) * 100));
  const rankTitle = getRankTitle(profile.level);
  const currentTier = getPrestigeTier(profile.prestige);
  const nextTier = profile.prestige < MAX_PRESTIGE ? getPrestigeTier(profile.prestige + 1) : null;
  const prestigeReady = canEnterPrestige(profile);
  const isMaxPrestige = profile.prestige >= MAX_PRESTIGE;

  const derived = useMemo(() => computeCareerDerivedStats(profile.stats), [profile.stats]);
  const favoriteWeapon = derived.favoriteWeaponId ? WEAPON_BY_ID[derived.favoriteWeaponId] : null;
  const favoriteWeaponKills = derived.favoriteWeaponId
    ? profile.stats.weaponKills[derived.favoriteWeaponId] ?? 0
    : 0;

  useEffect(() => {
    const dlg = confirmDialogRef.current;
    if (!dlg) return;
    if (confirmOpen) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [confirmOpen]);

  useEffect(() => {
    const dlg = confirmDialogRef.current;
    if (!dlg) return;

    const handleClose = () => {
      dlg.returnValue = '';
      setConfirmOpen(false);
    };
    dlg.addEventListener('close', handleClose);

    let cleanupFallback: (() => void) | null = null;
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e) && dlg.open) {
          dlg.close();
        }
        pressedOutside = false;
      };
      dlg.addEventListener('pointerdown', onPointerDown);
      dlg.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dlg.removeEventListener('pointerdown', onPointerDown);
        dlg.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dlg.removeEventListener('close', handleClose);
      cleanupFallback?.();
    };
  }, []);

  const handleConfirmPrestige = () => {
    onEnterPrestige();
    confirmDialogRef.current?.close();
    setConfirmOpen(false);
  };

  const statCards: { label: string; value: string; sub?: string; accent?: string }[] = [
    { label: 'Total Kills', value: profile.stats.kills.toLocaleString(), accent: 'text-[#c98a2c]' },
    { label: 'Total Deaths', value: profile.stats.deaths.toLocaleString() },
    { label: 'K/D Ratio', value: derived.kd, accent: 'text-[#c8b58a]' },
    { label: 'Wins', value: profile.stats.wins.toLocaleString(), accent: 'text-[#8ca478]' },
    { label: 'Losses', value: profile.stats.losses.toLocaleString() },
    { label: 'Win %', value: derived.winRate, sub: `${profile.stats.matchesPlayed} matches` },
    {
      label: 'Accuracy %',
      value: derived.accuracyPct,
      sub: `${profile.stats.shotsHit.toLocaleString()} / ${profile.stats.shotsFired.toLocaleString()} hits`,
    },
    {
      label: 'Headshot %',
      value: derived.headshotPct,
      sub: `${profile.stats.headshots.toLocaleString()} headshots`,
    },
    {
      label: 'Favorite Weapon',
      value: favoriteWeapon ? favoriteWeapon.name : '—',
      sub: favoriteWeapon ? `${favoriteWeaponKills.toLocaleString()} eliminations` : 'No kills recorded yet',
      accent: 'text-[#c98a2c]',
    },
    { label: 'Time Played', value: derived.formattedTime, sub: `${profile.stats.assists} assists` },
    {
      label: 'Bomb Plants / Defuses',
      value: `${profile.stats.plants} / ${profile.stats.defuses}`,
      sub: 'Search & Destroy',
    },
    { label: 'Zone Captures', value: profile.stats.captures.toLocaleString(), sub: 'Domination & Hardpoint' },
    { label: 'Multi-Kills', value: profile.stats.multiKills.toLocaleString(), accent: 'text-[#d46255]' },
  ];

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
        <div className="flex items-center gap-3 text-xs font-mono-num text-[#8e948f]">
          <span className="hidden sm:inline uppercase tracking-wider">Service Record &amp; Prestige</span>
          <span className="text-[#c98a2c] font-semibold">
            {profile.totalXp.toLocaleString()} TOTAL XP
          </span>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 md:px-8 py-5">
        <div className="max-w-7xl mx-auto flex flex-col gap-5">
          {/* Top Hero Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Career Rank & XP */}
            <div className="lg:col-span-7 tac-panel-subtle rounded-sm p-5 flex flex-col justify-between gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="p-2.5 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.14)] self-start">
                  <PrestigeBadge prestige={profile.prestige} level={profile.level} size="xl" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#c98a2c]">
                      {currentTier ? `Prestige ${currentTier.tier} · ${currentTier.name}` : 'Active Duty Progression'}
                    </span>
                    {prestigeReady && (
                      <span className="text-[10px] font-mono-num font-bold uppercase text-[#c8b58a]">
                        · Prestige Ready
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-3xl md:text-4xl font-bold tracking-[0.08em] uppercase text-[#e8e4da] leading-tight mt-0.5 truncate">
                    {callsign || 'OPERATOR'}
                  </h2>
                  <p className="text-xs text-[#c8b58a] mt-1 flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#e8e4da]">{rankTitle}</span>
                    <span className="text-[#8e948f]">·</span>
                    <span className="font-mono-num text-[#c98a2c]">
                      Level {profile.level} / {MAX_LEVEL}
                    </span>
                    {currentTier && (
                      <>
                        <span className="text-[#8e948f]">·</span>
                        <span className="text-[#8e948f]">{currentTier.subtitle}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-mono-num">
                  <span className="text-[#c8b58a] font-medium">
                    {profile.level >= MAX_LEVEL
                      ? 'Prestige Cap Progress (LVL 55)'
                      : `Progress to Level ${profile.level + 1}`}
                  </span>
                  <span className="text-[#c98a2c] font-semibold">
                    {profile.xp.toLocaleString()} / {xpNeeded.toLocaleString()} XP ({Math.round(xpPct)}%)
                  </span>
                </div>
                <div className="h-2.5 w-full bg-[#0b0d0e] border border-[rgba(214,205,184,0.14)] overflow-hidden">
                  <div
                    className="h-full bg-[#c98a2c] transition-all duration-300"
                    style={{ width: `${Math.max(2, xpPct)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 border-t border-[rgba(214,205,184,0.12)]">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#e8e4da]">
                    Show Prestige Insignia in Lobby, Scoreboard &amp; Kill Feed
                  </div>
                  <div className="text-[11px] text-[#8e948f]">
                    Display your Rank &amp; Prestige emblem beside your callsign across menus and matches.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.showPrestigeBadge}
                  onClick={() => onToggleShowPrestige(!profile.showPrestigeBadge)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    profile.showPrestigeBadge
                      ? 'bg-[#c98a2c] border-[#c8b58a]'
                      : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.2)]'
                  }`}
                >
                  <span className="sr-only">Toggle Show Prestige Icon</span>
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-[#e8e4da] shadow transition-transform ${
                      profile.showPrestigeBadge ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Enter Prestige Action Card */}
            <div
              className={`lg:col-span-5 tac-panel-subtle rounded-sm p-5 flex flex-col justify-between gap-4 ${
                prestigeReady ? 'border-[#c98a2c]' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#c98a2c] flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" />
                    {isMaxPrestige ? 'Maximum Prestige Reached' : 'Prestige Command'}
                  </span>
                  <h3 className="font-display text-2xl font-bold uppercase tracking-wider text-[#e8e4da] mt-1">
                    {isMaxPrestige
                      ? 'Prestige Master'
                      : `Next: Prestige ${nextTier?.tier ?? 1} · ${nextTier?.name ?? ''}`}
                  </h3>
                  <p className="text-xs text-[#8e948f] mt-1">
                    {isMaxPrestige
                      ? 'You have unlocked every Prestige emblem in Vanguard Zero.'
                      : 'Reach Level 55 max XP to ascend while keeping camos, settings, and career records.'}
                  </p>
                </div>

                {nextTier ? (
                  <div className="p-2 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.14)] shrink-0">
                    <PrestigeBadge prestige={nextTier.tier} level={1} size="lg" />
                  </div>
                ) : (
                  <div className="p-2 rounded-sm bg-[#0b0d0e] border border-[#c98a2c]/50 shrink-0">
                    <PrestigeBadge prestige={MAX_PRESTIGE} level={profile.level} size="lg" />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {isMaxPrestige ? (
                  <div className="flex items-center justify-center gap-2 px-4 py-3 rounded-sm bg-[#c98a2c]/15 border border-[#c98a2c]/50 text-xs font-mono-num font-bold uppercase tracking-wider text-[#c98a2c]">
                    <Trophy className="w-4 h-4" />
                    Prestige 10 Master Achieved
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={!prestigeReady}
                      onClick={() => setConfirmOpen(true)}
                      className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-sm font-display text-lg font-bold tracking-[0.12em] uppercase transition-all ${
                        prestigeReady
                          ? 'bg-[#c98a2c] hover:bg-[#d89b3c] text-[#0b0d0e] cursor-pointer'
                          : 'bg-[#141716] border border-[rgba(214,205,184,0.14)] text-[#8e948f] cursor-not-allowed'
                      }`}
                    >
                      {prestigeReady ? (
                        <>
                          <Sparkles className="w-4 h-4" />
                          Enter Prestige {profile.prestige + 1}
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4" />
                          Unlocks at Level {MAX_LEVEL} Max XP
                        </>
                      )}
                    </button>
                    {!prestigeReady && (
                      <p className="text-[11px] font-mono-num text-center text-[#8e948f]">
                        {profile.level < MAX_LEVEL
                          ? `${MAX_LEVEL - profile.level} levels remaining before Prestige ${profile.prestige + 1}`
                          : `${Math.max(0, xpNeeded - profile.xp).toLocaleString()} XP needed to cap Level 55`}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 10-Tier Prestige Emblem Gallery */}
          <section className="tac-panel-subtle rounded-sm p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#c98a2c]" />
                <h3 className="font-display text-xl font-bold uppercase tracking-wider text-[#e8e4da]">
                  10-Tier Prestige Emblem Gallery
                </h3>
              </div>
              <span className="text-xs font-mono-num text-[#8e948f]">
                Unlocked: <span className="text-[#c98a2c] font-semibold">{profile.prestige}</span> / {MAX_PRESTIGE}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {PRESTIGE_TIERS.map((tier) => {
                const isCurrent = profile.prestige === tier.tier;
                const isUnlocked = profile.prestige >= tier.tier;
                return (
                  <div
                    key={tier.tier}
                    className={`relative rounded-sm border p-3.5 flex flex-col items-center text-center gap-2 transition-colors ${
                      isCurrent
                        ? 'bg-[#1a1e1b] border-[#c98a2c]'
                        : isUnlocked
                        ? 'bg-[#141716] border-[#5a6b4c]/60'
                        : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.1)]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[10px] font-mono-num">
                      <span className={isUnlocked ? 'text-[#c8b58a] font-semibold' : 'text-[#8e948f]/60'}>
                        P{tier.tier}
                      </span>
                      {isCurrent ? (
                        <span className="text-[9px] font-bold uppercase text-[#c98a2c]">
                          Active
                        </span>
                      ) : isUnlocked ? (
                        <Check className="w-3.5 h-3.5 text-[#8ca478]" />
                      ) : (
                        <Lock className="w-3 h-3 text-[#8e948f]/50" />
                      )}
                    </div>

                    <PrestigeBadge prestige={tier.tier} level={MAX_LEVEL} size="lg" locked={!isUnlocked} />

                    <div>
                      <div
                        className={`text-xs font-bold leading-tight ${
                          isUnlocked ? 'text-[#e8e4da]' : 'text-[#8e948f]'
                        }`}
                        style={isUnlocked ? { color: tier.accentColor } : undefined}
                      >
                        {tier.name}
                      </div>
                      <div className="text-[10px] text-[#8e948f] mt-0.5">{tier.subtitle}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Career Service Record */}
          <section className="tac-panel-subtle rounded-sm p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-[#c8b58a]" />
                <h3 className="font-display text-xl font-bold uppercase tracking-wider text-[#e8e4da]">
                  Career Service Record
                </h3>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-mono-num text-[#8e948f]">
                <span className="flex items-center gap-1">
                  <Crosshair className="w-3.5 h-3.5 text-[#c98a2c]" />
                  K/D {derived.kd}
                </span>
                <span className="flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-[#d46255]" />
                  {profile.stats.multiKills} Multi-Kills
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#c8b58a]" />
                  {derived.formattedTime}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {statCards.map((stat) => (
                <div
                  key={stat.label}
                  className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] rounded-sm px-3.5 py-3 flex flex-col justify-between gap-1"
                >
                  <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#8e948f]">
                    {stat.label}
                  </span>
                  <span
                    className={`font-mono-num text-lg font-bold leading-snug truncate ${
                      stat.accent ?? 'text-[#e8e4da]'
                    }`}
                  >
                    {stat.value}
                  </span>
                  {stat.sub && <span className="text-[10px] text-[#8e948f] truncate">{stat.sub}</span>}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Native <dialog> Prestige Confirmation */}
      <dialog
        ref={confirmDialogRef}
        aria-labelledby={confirmTitleId}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="m-auto w-[min(94vw,520px)] bg-[#141716] text-[#e8e4da] border border-[#c98a2c]/60 rounded-sm p-0 shadow-2xl open:flex open:flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[rgba(214,205,184,0.14)] bg-[#0b0d0e]">
          <h1
            id={confirmTitleId}
            className="font-display text-2xl font-bold uppercase tracking-wider text-[#c98a2c] leading-none"
          >
            Confirm Prestige {profile.prestige + 1}
          </h1>
          <button
            type="button"
            onClick={() => confirmDialogRef.current?.close()}
            aria-label="Close Prestige confirmation"
            className="p-1.5 rounded-sm text-[#8e948f] hover:text-[#e8e4da] hover:bg-[#1a1e1b] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <div className="flex items-center justify-center gap-6 py-3 px-4 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)]">
            <div className="flex flex-col items-center gap-1.5">
              <PrestigeBadge prestige={profile.prestige} level={profile.level} size="lg" />
              <span className="text-[10px] font-mono-num uppercase text-[#8e948f]">
                {profile.prestige > 0 ? `Prestige ${profile.prestige}` : `Level ${profile.level}`}
              </span>
            </div>

            <span className="font-display text-2xl font-bold text-[#c98a2c]">→</span>

            {nextTier && (
              <div className="flex flex-col items-center gap-1.5">
                <PrestigeBadge prestige={nextTier.tier} level={1} size="lg" />
                <span
                  className="text-[10px] font-mono-num font-bold uppercase"
                  style={{ color: nextTier.accentColor }}
                >
                  P{nextTier.tier} · {nextTier.name}
                </span>
              </div>
            )}
          </div>

          <div className="rounded-sm bg-[#1a1e1b] border border-[#c98a2c]/40 px-4 py-3 text-xs text-[#e8e4da] leading-relaxed">
            <p className="font-semibold text-[#c98a2c]">
              Resets Level to 1 · Keeps all unlocked camos, settings, and Career Stats.
            </p>
            <p className="text-[#c8b58a] mt-1">
              Your permanent Prestige emblem upgrades immediately across Lobby, Scoreboard, and Kill Feed.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              autoFocus
              onClick={() => confirmDialogRef.current?.close()}
              className="px-4 py-2 rounded-sm bg-[#1a1e1b] hover:bg-[#242a25] border border-[rgba(214,205,184,0.16)] text-xs font-semibold text-[#e8e4da] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!prestigeReady}
              onClick={handleConfirmPrestige}
              className="px-5 py-2 rounded-sm bg-[#c98a2c] hover:bg-[#d89b3c] text-[#0b0d0e] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40"
            >
              Enter Prestige {profile.prestige + 1}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
};
