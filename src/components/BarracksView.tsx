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

  // Sync native <dialog> modal open state via showModal()
  useEffect(() => {
    const dlg = confirmDialogRef.current;
    if (!dlg) return;
    if (confirmOpen) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [confirmOpen]);

  // Native close listener + progressive fallback for browsers lacking closedby="any"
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
    { label: 'Total Kills', value: profile.stats.kills.toLocaleString(), accent: 'text-amber-300' },
    { label: 'Total Deaths', value: profile.stats.deaths.toLocaleString() },
    { label: 'K/D Ratio', value: derived.kd, accent: 'text-sky-300' },
    { label: 'Wins', value: profile.stats.wins.toLocaleString(), accent: 'text-emerald-300' },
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
      accent: 'text-amber-300',
    },
    { label: 'Time Played', value: derived.formattedTime, sub: `${profile.stats.assists} assists` },
    {
      label: 'Bomb Plants / Defuses',
      value: `${profile.stats.plants} / ${profile.stats.defuses}`,
      sub: 'Search & Destroy',
    },
    { label: 'Zone Captures', value: profile.stats.captures.toLocaleString(), sub: 'Domination & Hardpoint' },
    { label: 'Multi-Kills', value: profile.stats.multiKills.toLocaleString(), accent: 'text-orange-300' },
  ];

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#0a0d14]/96 text-slate-100 overflow-hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4 px-6 py-3 border-b border-white/12 bg-[#080b11] shrink-0">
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
        <div className="flex items-center gap-3 text-xs font-mono-num text-slate-400">
          <span className="hidden sm:inline">CAREER BARRACKS &amp; PRESTIGE DOSSIER</span>
          <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300 font-semibold">
            {profile.totalXp.toLocaleString()} TOTAL XP
          </span>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 md:px-8 py-6">
        <div className="max-w-7xl mx-auto flex flex-col gap-6">
          {/* Top Hero Row: Career Profile Header + Enter Prestige Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Career Rank & XP Progress Header (7 cols) */}
            <div className="lg:col-span-7 bg-[#0d1119]/92 backdrop-blur-md border border-white/12 rounded-lg p-5 flex flex-col justify-between gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="p-2.5 rounded-lg bg-[#080b11] border border-white/10 self-start">
                  <PrestigeBadge prestige={profile.prestige} level={profile.level} size="xl" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono-num uppercase tracking-[0.16em] text-amber-400">
                      {currentTier ? `Prestige ${currentTier.tier} · ${currentTier.name}` : 'Active Duty Progression'}
                    </span>
                    {prestigeReady && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/60 text-[10px] font-mono-num font-bold uppercase text-amber-300 animate-pulse">
                        Prestige Ready
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-3xl md:text-4xl font-bold tracking-[0.08em] uppercase text-white leading-tight mt-0.5 truncate">
                    {callsign || 'OPERATOR'}
                  </h2>
                  <p className="text-xs text-slate-300 mt-1 flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">{rankTitle}</span>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono-num text-sky-300">
                      Level {profile.level} / {MAX_LEVEL}
                    </span>
                    {currentTier && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-400">{currentTier.subtitle}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              {/* Level XP Progress Bar */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-mono-num">
                  <span className="text-slate-300 font-medium">
                    {profile.level >= MAX_LEVEL
                      ? 'Prestige Cap Progress (LVL 55)'
                      : `Progress to Level ${profile.level + 1}`}
                  </span>
                  <span className="text-amber-300 font-semibold">
                    {profile.xp.toLocaleString()} / {xpNeeded.toLocaleString()} XP ({Math.round(xpPct)}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-sm bg-[#070a10] border border-white/10 overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${Math.max(2, xpPct)}%`,
                      background: prestigeReady
                        ? 'linear-gradient(90deg, #f59e0b 0%, #fef08a 55%, #f59e0b 100%)'
                        : 'linear-gradient(90deg, #0284c7 0%, #38bdf8 50%, #f59e0b 100%)',
                    }}
                  />
                </div>
              </div>

              {/* Prestige Icon Visibility Toggle */}
              <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/10">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100">
                    Show Prestige Icon in Lobby, Scoreboard &amp; Kill Feed
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Display your Prestige &amp; Rank insignia beside your callsign across menus and matches.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.showPrestigeBadge}
                  onClick={() => onToggleShowPrestige(!profile.showPrestigeBadge)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    profile.showPrestigeBadge
                      ? 'bg-amber-500 border-amber-300'
                      : 'bg-[#161c28] border-white/20'
                  }`}
                >
                  <span className="sr-only">Toggle Show Prestige Icon</span>
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      profile.showPrestigeBadge ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Enter Prestige Action Card (5 cols) */}
            <div
              className={`lg:col-span-5 bg-[#0d1119]/92 backdrop-blur-md border rounded-lg p-5 flex flex-col justify-between gap-4 ${
                prestigeReady
                  ? 'border-amber-400/70 shadow-[0_0_28px_rgba(245,158,11,0.16)]'
                  : 'border-white/12'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-amber-400 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" />
                    {isMaxPrestige ? 'Maximum Prestige Reached' : 'Prestige Command'}
                  </span>
                  <h3 className="font-display text-2xl font-bold uppercase tracking-wider text-white mt-1">
                    {isMaxPrestige
                      ? 'Prestige Master'
                      : `Next: Prestige ${nextTier?.tier ?? 1} · ${nextTier?.name ?? ''}`}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {isMaxPrestige
                      ? 'You have unlocked every Prestige emblem in Vanguard Zero.'
                      : 'Reach Level 55 max XP to ascend to the next Prestige emblem while keeping camos, settings, and career records.'}
                  </p>
                </div>

                {nextTier ? (
                  <div className="p-2 rounded-lg bg-[#080b11] border border-white/12 shrink-0">
                    <PrestigeBadge prestige={nextTier.tier} level={1} size="lg" />
                  </div>
                ) : (
                  <div className="p-2 rounded-lg bg-[#080b11] border border-amber-400/40 shrink-0">
                    <PrestigeBadge prestige={MAX_PRESTIGE} level={profile.level} size="lg" />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {isMaxPrestige ? (
                  <div className="flex items-center justify-center gap-2 px-4 py-3 rounded bg-amber-500/15 border border-amber-400/40 text-xs font-mono-num font-bold uppercase tracking-wider text-amber-300">
                    <Trophy className="w-4 h-4" />
                    Prestige 10 Master Achieved
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={!prestigeReady}
                      onClick={() => setConfirmOpen(true)}
                      className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded font-display text-lg font-bold tracking-[0.12em] uppercase transition-all ${
                        prestigeReady
                          ? 'bg-amber-500 hover:bg-amber-400 text-[#090d14] shadow-[0_0_20px_rgba(245,158,11,0.3)] cursor-pointer'
                          : 'bg-[#151b27] border border-white/10 text-slate-500 cursor-not-allowed'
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
                      <p className="text-[11px] font-mono-num text-center text-slate-400">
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
          <section className="bg-[#0d1119]/92 backdrop-blur-md border border-white/12 rounded-lg p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-amber-400" />
                <h3 className="font-display text-xl font-bold uppercase tracking-wider text-white">
                  10-Tier Prestige Emblem Gallery
                </h3>
              </div>
              <span className="text-xs font-mono-num text-slate-400">
                Unlocked: <span className="text-amber-300 font-semibold">{profile.prestige}</span> / {MAX_PRESTIGE}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {PRESTIGE_TIERS.map((tier) => {
                const isCurrent = profile.prestige === tier.tier;
                const isUnlocked = profile.prestige >= tier.tier;
                return (
                  <div
                    key={tier.tier}
                    className={`relative rounded-md border p-3.5 flex flex-col items-center text-center gap-2 transition-colors ${
                      isCurrent
                        ? 'bg-[#151d2e] border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.18)]'
                        : isUnlocked
                        ? 'bg-[#101622] border-emerald-400/35'
                        : 'bg-[#090d14] border-white/8'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[10px] font-mono-num">
                      <span className={isUnlocked ? 'text-slate-300 font-semibold' : 'text-slate-600'}>
                        P{tier.tier}
                      </span>
                      {isCurrent ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[9px] font-bold uppercase text-amber-300">
                          Active
                        </span>
                      ) : isUnlocked ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Lock className="w-3 h-3 text-slate-600" />
                      )}
                    </div>

                    <PrestigeBadge prestige={tier.tier} level={MAX_LEVEL} size="lg" locked={!isUnlocked} />

                    <div>
                      <div
                        className={`text-xs font-bold leading-tight ${
                          isUnlocked ? 'text-white' : 'text-slate-500'
                        }`}
                        style={isUnlocked ? { color: tier.accentColor } : undefined}
                      >
                        {tier.name}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{tier.subtitle}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Career Service Record Stat Grid */}
          <section className="bg-[#0d1119]/92 backdrop-blur-md border border-white/12 rounded-lg p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-sky-400" />
                <h3 className="font-display text-xl font-bold uppercase tracking-wider text-white">
                  Career Service Record
                </h3>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-mono-num text-slate-400">
                <span className="flex items-center gap-1">
                  <Crosshair className="w-3.5 h-3.5 text-amber-400" />
                  K/D {derived.kd}
                </span>
                <span className="flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  {profile.stats.multiKills} Multi-Kills
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  {derived.formattedTime}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {statCards.map((stat) => (
                <div
                  key={stat.label}
                  className="bg-[#0a0e16] border border-white/10 rounded-md px-3.5 py-3 flex flex-col justify-between gap-1"
                >
                  <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                    {stat.label}
                  </span>
                  <span
                    className={`font-mono-num text-lg font-bold leading-snug truncate ${
                      stat.accent ?? 'text-slate-100'
                    }`}
                  >
                    {stat.value}
                  </span>
                  {stat.sub && <span className="text-[10px] text-slate-500 truncate">{stat.sub}</span>}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Native <dialog> Prestige Confirmation Modal (Modern Web Guidance) */}
      <dialog
        ref={confirmDialogRef}
        aria-labelledby={confirmTitleId}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="m-auto w-[min(94vw,520px)] bg-[#0b0f17] text-slate-100 border border-amber-400/45 rounded-lg p-0 shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm open:flex open:flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/12 bg-[#090d14]">
          <h1
            id={confirmTitleId}
            className="font-display text-2xl font-bold uppercase tracking-wider text-amber-300 leading-none"
          >
            Confirm Prestige {profile.prestige + 1}
          </h1>
          <button
            type="button"
            onClick={() => confirmDialogRef.current?.close()}
            aria-label="Close Prestige confirmation"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          {/* Crest Upgrade Preview */}
          <div className="flex items-center justify-center gap-6 py-3 px-4 rounded-md bg-[#0f1522] border border-white/10">
            <div className="flex flex-col items-center gap-1.5">
              <PrestigeBadge prestige={profile.prestige} level={profile.level} size="lg" />
              <span className="text-[10px] font-mono-num uppercase text-slate-400">
                {profile.prestige > 0 ? `Prestige ${profile.prestige}` : `Level ${profile.level}`}
              </span>
            </div>

            <span className="font-display text-2xl font-bold text-amber-400">→</span>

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

          {/* Exact Reset / Keep Guarantee */}
          <div className="rounded-md bg-amber-500/10 border border-amber-400/35 px-4 py-3 text-xs text-slate-200 leading-relaxed">
            <p className="font-semibold text-amber-300">
              Resets Level to 1 · Keeps all unlocked camos, settings, and Career Stats!
            </p>
            <p className="text-slate-300 mt-1">
              Your permanent Prestige emblem upgrades immediately across the Lobby, Scoreboard, and Kill Feed.
              Level-gated weapons re-lock as you climb back to Level 55 (unless Private Match Unlock All is enabled).
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {/* Safe action receives initial autofocus per Modern Web Guidance */}
            <button
              type="button"
              autoFocus
              onClick={() => confirmDialogRef.current?.close()}
              className="px-4 py-2 rounded bg-[#161d2b] hover:bg-[#1f293d] border border-white/15 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!prestigeReady}
              onClick={handleConfirmPrestige}
              className="px-5 py-2 rounded bg-amber-500 hover:bg-amber-400 text-[#090d14] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40"
            >
              Enter Prestige {profile.prestige + 1}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
};
