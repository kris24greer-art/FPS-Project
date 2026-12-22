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
              ? 'bg-[#c98a2c]/15 text-[#e8e4da]'
              : 'text-[#c8b58a] hover:bg-[#e8e4da]/[0.03]'
          }
        >
          <td className="px-3 py-1.5 font-sans font-medium">
            <div className="flex items-center gap-2 min-w-0">
              {showPrestige && !p.isBot && (
                <PrestigeBadge prestige={pPrestige} level={pLevel} size="xs" />
              )}
              <span className="truncate text-[#e8e4da]">
                {p.name} {p.isBot ? <span className="text-[#8e948f] text-[10px]">BOT</span> : null}
              </span>
            </div>
          </td>
          <td className="px-2.5 py-1.5 text-[11px] text-[#8e948f] font-sans hidden sm:table-cell truncate max-w-[120px]">
            {weaponName}
          </td>
          <td className="px-2.5 py-1.5 text-right font-semibold text-[#e8e4da]">{p.kills}</td>
          <td className="px-2.5 py-1.5 text-right text-[#8e948f]">{p.deaths}</td>
          <td className="px-2.5 py-1.5 text-right text-[#8e948f]">{p.assists}</td>
          <td className="px-2.5 py-1.5 text-right text-[#c8b58a]">
            {formatKd(p.kills, p.deaths)}
          </td>
          <td className="px-3 py-1.5 text-right font-bold text-[#c98a2c]">{p.score}</td>
        </tr>
      );
    });

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b0d0e]/88 p-3 sm:p-5 pointer-events-auto overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Match Complete"
      data-testid="gameover-modal"
    >
      <div className="tac-panel w-full max-w-4xl rounded-sm p-5 sm:p-6 flex flex-col gap-4 my-auto max-h-[94dvh] overflow-y-auto">
        {/* Outcome Banner + Local Headline Stats */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[rgba(214,205,184,0.14)] pb-3.5">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2
                className={`font-display text-4xl sm:text-5xl font-bold uppercase tracking-wider leading-none ${
                  isVictory
                    ? 'text-[#c98a2c]'
                    : isDraw
                    ? 'text-[#c8b58a]'
                    : 'text-[#d46255]'
                }`}
              >
                {isVictory ? 'Victory' : isDraw ? 'Match Draw' : 'Defeat'}
              </h2>
              {(hud.healthPreset !== 100 || hud.headshotsOnly) && (
                <span className="text-[11px] font-mono-num uppercase tracking-wider text-[#c8b58a]">
                  {hud.healthPreset === 30 ? '30 HP Hardcore' : hud.healthPreset === 150 ? '150 HP Tactical' : ''}
                  {hud.healthPreset !== 100 && hud.headshotsOnly ? ' · ' : ''}
                  {hud.headshotsOnly ? 'Headshots Only' : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-[#8e948f] mt-1 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#c98a2c]" />
              <span>
                {hud.mapName} · {modeDef?.name} · Final Score{' '}
                <span className="font-mono-num text-[#8ca478] font-semibold">{hud.alphaScore}</span>
                {' – '}
                <span className="font-mono-num text-[#d46255] font-semibold">{hud.bravoScore}</span>
              </span>
            </p>
          </div>

          <div className="flex flex-wrap gap-4 sm:gap-5 font-mono-num text-right">
            <div>
              <div className="text-[10px] text-[#8e948f]">K / D / A</div>
              <div className="text-xl font-bold text-[#e8e4da]">
                {hud.localKills}
                <span className="text-[#8e948f]">/</span>
                {hud.localDeaths}
                <span className="text-[#8e948f]">/</span>
                {hud.localAssists}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8e948f]">HS</div>
              <div className="text-xl font-bold text-[#c98a2c]">{hud.localHeadshots}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#8e948f]">STREAK</div>
              <div className="text-xl font-bold text-[#8ca478]">{hud.localBestStreak}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#8e948f]">ACC</div>
              <div className="text-xl font-bold text-[#c8b58a]">{hud.localAccuracyPct}%</div>
            </div>
          </div>
        </div>

        {/* MVP SHOWCASE */}
        <div
          className="bg-[#141716] border border-[rgba(214,205,184,0.16)] rounded-sm p-3.5 flex flex-col gap-2.5"
          data-testid="mvp-showcase"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#c98a2c]" />
              <span className="font-display text-base font-bold uppercase tracking-widest text-[#e8e4da]">
                After-Action MVP Showcase
              </span>
            </div>
            <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#8e948f]">
              Combat Honors
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <MvpAwardCard
              title="Top Killer"
              icon={<Crosshair className="w-4 h-4 text-[#c98a2c]" />}
              accent="brass"
              highlight={mvp.topKiller}
              showPrestige={showPrestige}
            />
            <MvpAwardCard
              title="Highest Accuracy"
              icon={<Target className="w-4 h-4 text-[#c8b58a]" />}
              accent="sand"
              highlight={mvp.highestAccuracy}
              showPrestige={showPrestige}
            />
            <MvpAwardCard
              title="Longest Killstreak"
              icon={<Flame className="w-4 h-4 text-[#8ca478]" />}
              accent="olive"
              highlight={mvp.longestStreak}
              showPrestige={showPrestige}
            />
          </div>
        </div>

        {/* POST-MATCH XP SUMMARY */}
        <PostMatchXpCard
          summary={hud.matchXpSummary}
          profile={profile}
          onOpenBarracks={onOpenBarracks}
        />

        {/* FULL TEAM SCOREBOARD */}
        {isTeamMode ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-[#141716] border border-[#5a6b4c]/55 rounded-sm overflow-hidden">
              <div className="px-3 py-2 bg-[#5a6b4c]/20 border-b border-[rgba(214,205,184,0.14)] flex items-center justify-between">
                <span className="font-display text-sm font-bold uppercase tracking-wider text-[#8ca478]">
                  Alpha Squad
                </span>
                <span className="font-mono-num text-sm font-bold text-[#e8e4da]">{hud.alphaScore}</span>
              </div>
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] uppercase text-[#8e948f] border-b border-[rgba(214,205,184,0.12)]">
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
                  <tbody className="divide-y divide-[rgba(214,205,184,0.08)] font-mono-num">
                    {renderTeamRows(alphaTeam)}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-[#141716] border border-[#b83a2d]/55 rounded-sm overflow-hidden">
              <div className="px-3 py-2 bg-[#b83a2d]/18 border-b border-[rgba(214,205,184,0.14)] flex items-center justify-between">
                <span className="font-display text-sm font-bold uppercase tracking-wider text-[#d46255]">
                  Bravo Squad
                </span>
                <span className="font-mono-num text-sm font-bold text-[#e8e4da]">{hud.bravoScore}</span>
              </div>
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] uppercase text-[#8e948f] border-b border-[rgba(214,205,184,0.12)]">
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
                  <tbody className="divide-y divide-[rgba(214,205,184,0.08)] font-mono-num">
                    {renderTeamRows(bravoTeam)}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#141716] border border-[rgba(214,205,184,0.14)] rounded-sm overflow-hidden">
            <div className="px-3.5 py-2 bg-[#0b0d0e] border-b border-[rgba(214,205,184,0.12)] flex items-center justify-between">
              <span className="font-display text-sm font-bold uppercase tracking-wider text-[#e8e4da]">
                Free-For-All Standings
              </span>
              <span className="font-mono-num text-xs text-[#8e948f]">
                {ffaSorted.length} Combatants
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase text-[#8e948f] border-b border-[rgba(214,205,184,0.12)]">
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
                <tbody className="divide-y divide-[rgba(214,205,184,0.08)] font-mono-num">
                  {renderTeamRows(ffaSorted)}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ACTION BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onExitToMenu}
            className="px-4 py-2.5 bg-[#1a1e1b] hover:bg-[#242a25] border border-[rgba(214,205,184,0.16)] text-[#e8e4da] text-xs font-semibold rounded-sm transition-colors cursor-pointer"
          >
            Main Menu
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onNextMap}
              data-testid="gameover-next-map"
              className="px-4 py-2.5 bg-[#1a1e1b] hover:bg-[#242a25] border border-[#c8b58a]/40 text-[#c8b58a] text-xs font-bold uppercase tracking-wider rounded-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4 text-[#c8b58a]" />
              Next Map · {nextMapName}
            </button>
            <button
              type="button"
              data-start="true"
              data-testid="gameover-rematch"
              onClick={onRematch}
              className="px-5 py-2.5 bg-[#c98a2c] hover:bg-[#d89b3c] text-[#0b0d0e] font-display text-xl font-bold uppercase tracking-wider rounded-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Rematch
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
  accent: 'brass' | 'sand' | 'olive';
  highlight: MvpHighlight | null;
  showPrestige: boolean;
}> = ({ title, icon, accent, highlight, showPrestige }) => {
  const borderCls =
    accent === 'brass'
      ? 'border-[#c98a2c]/40 bg-[#1a1e1b]'
      : accent === 'sand'
      ? 'border-[rgba(200,181,138,0.28)] bg-[#1a1e1b]'
      : 'border-[#5a6b4c]/55 bg-[#1a1e1b]';

  const valCls =
    accent === 'brass'
      ? 'text-[#c98a2c]'
      : accent === 'sand'
      ? 'text-[#c8b58a]'
      : 'text-[#8ca478]';

  return (
    <div className={`rounded-sm border p-3 flex flex-col gap-1.5 ${borderCls}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-[#c8b58a] flex items-center gap-1.5">
          {icon}
          {title}
        </span>
        {highlight && (
          <span
            className={`text-[10px] font-bold uppercase ${
              highlight.team === 'alpha' ? 'text-[#8ca478]' : 'text-[#d46255]'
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
            <span className="font-display text-lg font-bold uppercase tracking-wide text-[#e8e4da] truncate">
              {highlight.playerName}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 font-mono-num">
            <span className={`text-sm font-bold ${valCls}`}>{highlight.valueLabel}</span>
            <span className="text-[10px] text-[#8e948f] truncate">{highlight.detail}</span>
          </div>
        </>
      ) : (
        <div className="text-xs text-[#8e948f] py-1">No data recorded</div>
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
    <div className="bg-[#141716] border border-[rgba(214,205,184,0.14)] rounded-sm p-3.5 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <PrestigeBadge prestige={profile.prestige} level={endLevel} size="md" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold uppercase tracking-wider text-[#e8e4da]">
                Level {endLevel} · {rankTitle}
              </span>
              {summary?.leveledUp && (
                <span className="text-[11px] font-mono-num font-bold uppercase text-[#c98a2c]">
                  · Rank Up
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#8e948f]">
              {prestigeTier ? `Prestige ${profile.prestige} · ${prestigeTier.name}` : 'Career Progression'}
            </div>
          </div>
        </div>
        <div className="text-right font-mono-num">
          <div className="text-[10px] uppercase text-[#8e948f]">Match XP Earned</div>
          <div className="text-xl font-bold text-[#c98a2c]">
            +{(summary?.totalXpEarned ?? 0).toLocaleString()} XP
          </div>
        </div>
      </div>

      <div>
        <div className="relative h-2 bg-[#0b0d0e] border border-[rgba(214,205,184,0.14)] overflow-hidden">
          <div
            className="relative h-full bg-[#c98a2c] transition-all duration-700 ease-out overflow-hidden"
            style={{ width: `${barWidth}%` }}
          >
            <div className="xp-bar-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#e8e4da]/35 to-transparent" />
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono-num text-[#8e948f] mt-1">
          <span>
            {endXp.toLocaleString()} / {xpNeeded.toLocaleString()} XP
          </span>
          <span>{Math.round(endPct)}% to Next Rank</span>
        </div>
      </div>

      {summary && summary.items.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1 border-t border-[rgba(214,205,184,0.1)]">
          {summary.items.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.08)] text-[11px]"
            >
              <span className="text-[#c8b58a] truncate">
                {item.label}
                {item.count > 1 ? ` ×${item.count}` : ''}
              </span>
              <span className="font-mono-num font-bold text-[#c98a2c] shrink-0">
                +{item.xp}
              </span>
            </div>
          ))}
        </div>
      )}

      {prestigeReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-sm bg-[#c98a2c]/15 border border-[#c98a2c]/60">
          <div className="flex items-center gap-2 text-[#e8e4da]">
            <Award className="w-4 h-4 text-[#c98a2c] shrink-0" />
            <div>
              <div className="font-display text-sm font-bold uppercase tracking-wider text-[#c98a2c]">
                Prestige Ready — Level 55 Max XP Reached
              </div>
              <div className="text-[11px] text-[#c8b58a]">
                Enter Prestige {profile.prestige + 1} in Barracks to unlock your next Prestige Emblem.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBarracks}
            className="px-3.5 py-1.5 bg-[#c98a2c] hover:bg-[#d89b3c] text-[#0b0d0e] text-xs font-bold uppercase tracking-wider rounded-sm transition-colors cursor-pointer shrink-0"
          >
            Open Barracks
          </button>
        </div>
      )}
    </div>
  );
};
