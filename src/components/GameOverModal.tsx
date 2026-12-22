import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Crosshair,
  Flame,
  MapPin,
  RotateCcw,
  SkipForward,
  Target,
  Trophy,
} from 'lucide-react';
import { MAP_REGISTRY } from '../data/maps';
import { GAME_MODE_MAP, WEAPON_BY_ID } from '../data/weapons';
import {
  canEnterPrestige,
  getPrestigeTier,
  getRankTitle,
  xpRequiredForLevel,
} from '../game/progression';
import { computeMatchMvp } from '../game/rules';
import {
  CareerProfile,
  HudSnapshot,
  LobbyPlayer,
  MatchXpBreakdown,
  MvpHighlight,
} from '../types/game';
import { PrestigeBadge } from './PrestigeEmblem';

export interface GameOverModalProps {
  hud: HudSnapshot;
  profile: CareerProfile;
  callsign: string;
  showPrestige: boolean;
  onRematch: () => void;
  onNextMap: () => void;
  onOpenBarracks: () => void;
  onExitToMenu: () => void;
}

function formatKd(kills: number, deaths: number): string {
  if (deaths <= 0) return kills.toFixed(2);
  return (kills / deaths).toFixed(2);
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  hud,
  profile,
  callsign,
  showPrestige,
  onRematch,
  onNextMap,
  onOpenBarracks,
  onExitToMenu,
}) => {
  const modeDef = GAME_MODE_MAP[hud.modeId];
  const isVictory = hud.winner === hud.localTeam || hud.winner === callsign;
  const isDraw = hud.winner === 'draw';

  const mvp = useMemo(() => computeMatchMvp(hud.scoreboard), [hud.scoreboard]);

  const nextMapName = useMemo(() => {
    const idx = MAP_REGISTRY.findIndex((m) => m.id === hud.mapId);
    const next = MAP_REGISTRY[(idx >= 0 ? idx + 1 : 1) % MAP_REGISTRY.length];
    return next?.name ?? 'Next Map';
  }, [hud.mapId]);

  const alphaTeam = useMemo(
    () =>
      hud.scoreboard
        .filter((p) => p.team === 'alpha')
        .sort((a, b) => b.score - a.score || b.kills - a.kills),
    [hud.scoreboard],
  );
  const bravoTeam = useMemo(
    () =>
      hud.scoreboard
        .filter((p) => p.team === 'bravo')
        .sort((a, b) => b.score - a.score || b.kills - a.kills),
    [hud.scoreboard],
  );
  const ffaSorted = useMemo(
    () => [...hud.scoreboard].sort((a, b) => b.kills - a.kills || b.score - a.score),
    [hud.scoreboard],
  );

  const isTeamMode = hud.modeId !== 'ffa';

  const renderTeamRows = (rows: LobbyPlayer[]) =>
    rows.map((p) => {
      const isLocal = !p.isBot && p.name === callsign;
      const pPrestige = isLocal ? profile.prestige : p.prestige ?? 0;
      const pLevel = isLocal ? profile.level : p.level ?? 1;
      const weaponName = WEAPON_BY_ID[p.weaponId]?.name ?? p.weaponId;
      return (
        <tr
          key={p.id}
          className={
            isLocal
              ? 'bg-amber-500/12 text-white'
              : 'text-slate-200 hover:bg-white/[0.02]'
          }
        >
          <td className="px-3 py-1.5 font-sans font-medium">
            <div className="flex items-center gap-2 min-w-0">
              {showPrestige && !p.isBot && (
                <PrestigeBadge prestige={pPrestige} level={pLevel} size="xs" />
              )}
              <span className="truncate">
                {p.name} {p.isBot ? <span className="text-slate-500 text-[10px]">BOT</span> : null}
              </span>
            </div>
          </td>
          <td className="px-2.5 py-1.5 text-[11px] text-slate-400 font-sans hidden sm:table-cell truncate max-w-[120px]">
            {weaponName}
          </td>
          <td className="px-2.5 py-1.5 text-right font-semibold text-white">{p.kills}</td>
          <td className="px-2.5 py-1.5 text-right text-slate-300">{p.deaths}</td>
          <td className="px-2.5 py-1.5 text-right text-slate-400">{p.assists}</td>
          <td className="px-2.5 py-1.5 text-right text-slate-300">
            {formatKd(p.kills, p.deaths)}
          </td>
          <td className="px-3 py-1.5 text-right font-bold text-amber-300">{p.score}</td>
        </tr>
      );
    });

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/84 p-3 sm:p-5 pointer-events-auto overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Match Complete"
      data-testid="gameover-modal"
    >
      <div className="tac-panel w-full max-w-4xl rounded-md p-5 sm:p-6 flex flex-col gap-4 my-auto max-h-[94dvh] overflow-y-auto">
        {/* Outcome Banner + Local Headline Stats */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3.5">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2
                className={`font-display text-4xl sm:text-5xl font-bold uppercase tracking-wider leading-none ${
                  isVictory
                    ? 'text-amber-400'
                    : isDraw
                    ? 'text-sky-300'
                    : 'text-red-400'
                }`}
              >
                {isVictory ? 'Victory' : isDraw ? 'Match Draw' : 'Defeat'}
              </h2>
              {hud.healthPreset !== 100 && (
                <span className="px-2 py-0.5 text-[10px] font-mono-num font-bold uppercase tracking-wider rounded bg-red-500/20 text-red-300 border border-red-400/40">
                  {hud.healthPreset === 30 ? '30 HP Hardcore' : '150 HP Tactical'}
                </span>
              )}
              {hud.headshotsOnly && (
                <span className="px-2 py-0.5 text-[10px] font-mono-num font-bold uppercase tracking-wider rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">
                  Headshots Only
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {hud.mapName} · {modeDef?.name} · Final Score{' '}
                <span className="font-mono-num text-sky-300 font-semibold">{hud.alphaScore}</span>
                {' – '}
                <span className="font-mono-num text-orange-300 font-semibold">{hud.bravoScore}</span>
              </span>
            </p>
          </div>

          <div className="flex flex-wrap gap-4 sm:gap-5 font-mono-num text-right">
            <div>
              <div className="text-[10px] text-slate-400">K / D / A</div>
              <div className="text-xl font-bold text-white">
                {hud.localKills}
                <span className="text-slate-500">/</span>
                {hud.localDeaths}
                <span className="text-slate-500">/</span>
                {hud.localAssists}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">HS</div>
              <div className="text-xl font-bold text-amber-300">{hud.localHeadshots}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">STREAK</div>
              <div className="text-xl font-bold text-emerald-300">{hud.localBestStreak}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">ACC</div>
              <div className="text-xl font-bold text-sky-300">{hud.localAccuracyPct}%</div>
            </div>
          </div>
        </div>

        {/* PLAY OF THE GAME / MVP SHOWCASE CARD */}
        <div
          className="bg-[#0b0f18] border border-amber-400/25 rounded-md p-3.5 flex flex-col gap-2.5"
          data-testid="mvp-showcase"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span className="font-display text-base font-bold uppercase tracking-widest text-amber-300">
                Match MVP Showcase
              </span>
            </div>
            <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
              After-Action Highlights
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <MvpAwardCard
              title="Top Killer"
              icon={<Crosshair className="w-4 h-4 text-amber-400" />}
              accent="amber"
              highlight={mvp.topKiller}
              showPrestige={showPrestige}
            />
            <MvpAwardCard
              title="Highest Accuracy"
              icon={<Target className="w-4 h-4 text-sky-400" />}
              accent="sky"
              highlight={mvp.highestAccuracy}
              showPrestige={showPrestige}
            />
            <MvpAwardCard
              title="Longest Killstreak"
              icon={<Flame className="w-4 h-4 text-emerald-400" />}
              accent="emerald"
              highlight={mvp.longestStreak}
              showPrestige={showPrestige}
            />
          </div>
        </div>

        {/* POST-MATCH XP SUMMARY BAR */}
        <PostMatchXpCard
          summary={hud.matchXpSummary}
          profile={profile}
          onOpenBarracks={onOpenBarracks}
        />

        {/* FULL TEAM K/D/A/SCORE SCOREBOARD */}
        {isTeamMode ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-[#0e131d] border border-sky-400/25 rounded overflow-hidden">
              <div className="px-3 py-2 bg-sky-500/10 border-b border-sky-400/20 flex items-center justify-between">
                <span className="font-display text-sm font-bold uppercase tracking-wider text-sky-300">
                  Alpha Squad
                </span>
                <span className="font-mono-num text-sm font-bold text-white">{hud.alphaScore}</span>
              </div>
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] uppercase text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="px-3 py-1.5">Operator</th>
                      <th className="px-2.5 py-1.5 hidden sm:table-cell">Weapon</th>
                      <th className="px-2.5 py-1.5 text-right">K</th>
                      <th className="px-2.5 py-1.5 text-right">D</th>
                      <th className="px-2.5 py-1.5 text-right">A</th>
                      <th className="px-2.5 py-1.5 text-right">K/D</th>
                      <th className="px-3 py-1.5 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-mono-num">
                    {renderTeamRows(alphaTeam)}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-[#0e131d] border border-orange-400/25 rounded overflow-hidden">
              <div className="px-3 py-2 bg-orange-500/10 border-b border-orange-400/20 flex items-center justify-between">
                <span className="font-display text-sm font-bold uppercase tracking-wider text-orange-300">
                  Bravo Squad
                </span>
                <span className="font-mono-num text-sm font-bold text-white">{hud.bravoScore}</span>
              </div>
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] uppercase text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="px-3 py-1.5">Operator</th>
                      <th className="px-2.5 py-1.5 hidden sm:table-cell">Weapon</th>
                      <th className="px-2.5 py-1.5 text-right">K</th>
                      <th className="px-2.5 py-1.5 text-right">D</th>
                      <th className="px-2.5 py-1.5 text-right">A</th>
                      <th className="px-2.5 py-1.5 text-right">K/D</th>
                      <th className="px-3 py-1.5 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-mono-num">
                    {renderTeamRows(bravoTeam)}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#0e131d] border border-white/12 rounded overflow-hidden">
            <div className="px-3.5 py-2 bg-[#0b0e15] border-b border-white/10 flex items-center justify-between">
              <span className="font-display text-sm font-bold uppercase tracking-wider text-white">
                Free-For-All Standings
              </span>
              <span className="font-mono-num text-xs text-slate-400">
                {ffaSorted.length} Combatants
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="px-3 py-1.5">Operator</th>
                    <th className="px-2.5 py-1.5 hidden sm:table-cell">Weapon</th>
                    <th className="px-2.5 py-1.5 text-right">K</th>
                    <th className="px-2.5 py-1.5 text-right">D</th>
                    <th className="px-2.5 py-1.5 text-right">A</th>
                    <th className="px-2.5 py-1.5 text-right">K/D</th>
                    <th className="px-3 py-1.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono-num">
                  {renderTeamRows(ffaSorted)}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ACTION BAR: Main Menu · Next Map · Rematch (Same Rules) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onExitToMenu}
            className="px-4 py-2.5 bg-[#171d29] hover:bg-[#222b3d] border border-white/12 text-slate-200 text-xs font-semibold rounded transition-colors cursor-pointer"
          >
            Main Menu
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onNextMap}
              data-testid="gameover-next-map"
              className="px-4 py-2.5 bg-[#162235] hover:bg-[#1e2f47] border border-sky-400/40 text-sky-200 text-xs font-bold uppercase tracking-wider rounded flex items-center gap-2 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4 text-sky-400" />
              Next Map · {nextMapName}
            </button>
            <button
              type="button"
              data-start="true"
              data-testid="gameover-rematch"
              onClick={onRematch}
              className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-[#0b0d10] font-display text-xl font-bold uppercase tracking-wider rounded flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Rematch (Same Rules)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const MvpAwardCard: React.FC<{
  title: string;
  icon: React.ReactNode;
  accent: 'amber' | 'sky' | 'emerald';
  highlight: MvpHighlight | null;
  showPrestige: boolean;
}> = ({ title, icon, accent, highlight, showPrestige }) => {
  const borderCls =
    accent === 'amber'
      ? 'border-amber-400/35 bg-amber-500/[0.06]'
      : accent === 'sky'
      ? 'border-sky-400/35 bg-sky-500/[0.06]'
      : 'border-emerald-400/35 bg-emerald-500/[0.06]';

  const valCls =
    accent === 'amber'
      ? 'text-amber-300'
      : accent === 'sky'
      ? 'text-sky-300'
      : 'text-emerald-300';

  return (
    <div className={`rounded border p-3 flex flex-col gap-1.5 ${borderCls}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          {icon}
          {title}
        </span>
        {highlight && (
          <span
            className={`text-[10px] font-bold uppercase ${
              highlight.team === 'alpha' ? 'text-sky-400' : 'text-orange-400'
            }`}
          >
            {highlight.team}
          </span>
        )}
      </div>

      {highlight ? (
        <>
          <div className="flex items-center gap-2 min-w-0">
            {showPrestige && highlight.prestige !== undefined && (
              <PrestigeBadge
                prestige={highlight.prestige}
                level={highlight.level ?? 1}
                size="xs"
              />
            )}
            <span className="font-display text-lg font-bold uppercase tracking-wide text-white truncate">
              {highlight.playerName}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 font-mono-num">
            <span className={`text-sm font-bold ${valCls}`}>{highlight.valueLabel}</span>
            <span className="text-[10px] text-slate-400 truncate">{highlight.detail}</span>
          </div>
        </>
      ) : (
        <div className="text-xs text-slate-500 py-1">No data recorded</div>
      )}
    </div>
  );
};

const PostMatchXpCard: React.FC<{
  summary: MatchXpBreakdown | null;
  profile: CareerProfile;
  onOpenBarracks: () => void;
}> = ({ summary, profile, onOpenBarracks }) => {
  const endLevel = summary?.endLevel ?? profile.level;
  const endXp = summary?.endXp ?? profile.xp;
  const xpNeeded = xpRequiredForLevel(endLevel);
  const startPct =
    summary && summary.startLevel === endLevel
      ? Math.max(0, Math.min(100, (summary.startXp / Math.max(1, xpNeeded)) * 100))
      : 0;
  const endPct = Math.max(0, Math.min(100, (endXp / Math.max(1, xpNeeded)) * 100));

  const [barWidth, setBarWidth] = useState(startPct);

  useEffect(() => {
    setBarWidth(startPct);
    const frame = window.requestAnimationFrame(() => {
      window.setTimeout(() => setBarWidth(endPct), 80);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [startPct, endPct]);

  const prestigeReady = canEnterPrestige(profile);
  const prestigeTier = getPrestigeTier(profile.prestige);
  const rankTitle = getRankTitle(endLevel);

  return (
    <div className="bg-[#0c1018] border border-white/10 rounded p-3.5 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <PrestigeBadge prestige={profile.prestige} level={endLevel} size="md" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold uppercase tracking-wider text-white">
                Level {endLevel} · {rankTitle}
              </span>
              {summary?.leveledUp && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold uppercase rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">
                  Leveled Up!
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400">
              {prestigeTier ? `Prestige ${profile.prestige} · ${prestigeTier.name}` : 'Career Progression'}
            </div>
          </div>
        </div>
        <div className="text-right font-mono-num">
          <div className="text-[10px] uppercase text-slate-400">Match XP Earned</div>
          <div className="text-xl font-bold text-amber-400">
            +{(summary?.totalXpEarned ?? 0).toLocaleString()} XP
          </div>
        </div>
      </div>

      <div>
        <div className="relative h-2.5 bg-white/10 rounded-full overflow-hidden border border-white/10">
          <div
            className="relative h-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300 rounded-full transition-all duration-700 ease-out overflow-hidden"
            style={{ width: `${barWidth}%` }}
          >
            <div className="xp-bar-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400 mt-1">
          <span>
            {endXp.toLocaleString()} / {xpNeeded.toLocaleString()} XP
          </span>
          <span>{Math.round(endPct)}% to Next Rank</span>
        </div>
      </div>

      {summary && summary.items.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1 border-t border-white/8">
          {summary.items.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-2 px-2.5 py-1 rounded bg-white/[0.03] border border-white/6 text-[11px]"
            >
              <span className="text-slate-300 truncate">
                {item.label}
                {item.count > 1 ? ` ×${item.count}` : ''}
              </span>
              <span className="font-mono-num font-bold text-amber-300 shrink-0">
                +{item.xp}
              </span>
            </div>
          ))}
        </div>
      )}

      {prestigeReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/20 border border-amber-400/60">
          <div className="flex items-center gap-2 text-amber-200">
            <Award className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                Prestige Ready — Level 55 Max XP Reached
              </div>
              <div className="text-[11px] text-amber-100/80">
                Enter Prestige {profile.prestige + 1} in Barracks to unlock your next Prestige Emblem!
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBarracks}
            className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-[#0b0d10] text-xs font-bold uppercase tracking-wider rounded transition-colors cursor-pointer shrink-0"
          >
            Open Barracks
          </button>
        </div>
      )}
    </div>
  );
};
