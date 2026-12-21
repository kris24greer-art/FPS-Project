import React, { useEffect, useState } from 'react';
import { Pause, RotateCcw, Settings, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot, LoadoutSlot } from '../types/game';
import { GAME_MODE_MAP } from '../data/weapons';

interface GameHUDProps {
  hud: HudSnapshot;
  isPaused: boolean;
  isMuted: boolean;
  loadouts: LoadoutSlot[];
  activeLoadoutIndex: number;
  onToggleMute: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onSwitchLoadout: (idx: number) => void;
  onExitToMenu: () => void;
  onRequestLock: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  isPaused,
  isMuted,
  loadouts,
  activeLoadoutIndex,
  onToggleMute,
  onPause,
  onResume,
  onRestart,
  onOpenSettings,
  onSwitchLoadout,
  onExitToMenu,
  onRequestLock,
}) => {
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [ghostHealth, setGhostHealth] = useState(hud.health);

  // Delayed trailing damage ghost bar
  useEffect(() => {
    if (hud.health >= ghostHealth) {
      setGhostHealth(hud.health);
      return;
    }
    const timer = window.setTimeout(() => setGhostHealth(hud.health), 420);
    return () => window.clearTimeout(timer);
  }, [hud.health, ghostHealth]);

  // Tab scoreboard hold listener
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowScoreboard(true);
      } else if (e.code === 'KeyM' && !isPaused) {
        onToggleMute();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Tab') setShowScoreboard(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [isPaused, onToggleMute]);

  const modeDef = GAME_MODE_MAP[hud.modeId];
  const isCriticalHp = hud.alive && hud.health <= 32;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Critical low-HP peripheral vignette */}
      {isCriticalHp && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, transparent 52%, rgba(185, 28, 28, 0.48) 100%)',
          }}
        />
      )}

      {/* Flashbang whiteout */}
      {hud.flashAlpha > 0.02 && (
        <div
          className="fixed inset-0 bg-white pointer-events-none"
          style={{ opacity: Math.min(0.95, hud.flashAlpha) }}
        />
      )}

      {/* Center Crosshair, Hitmarker & Directional Damage Arc */}
      {hud.alive && !isPaused && !hud.matchOver && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          {/* Dynamic Crosshair (fades cleanly during ADS for optic view) */}
          {hud.adsFactor < 0.72 && (
            <div style={{ opacity: 1 - hud.adsFactor * 1.15 }}>
              <div
                className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-white shadow"
                style={{ bottom: `${hud.crosshairSpread}px` }}
              />
              <div
                className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-white shadow"
                style={{ top: `${hud.crosshairSpread}px` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-white shadow"
                style={{ right: `${hud.crosshairSpread}px` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-white shadow"
                style={{ left: `${hud.crosshairSpread}px` }}
              />
              <div className="w-1 h-1 rounded-full bg-amber-400" />
            </div>
          )}

          {/* Sniper Scope Vignette when ADS with sniper */}
          {hud.adsFactor > 0.78 && hud.weaponClass === 'Sniper' && (
            <svg viewBox="0 0 240 240" className="w-[340px] h-[340px] -translate-x-1/2 -translate-y-1/2 fixed left-1/2 top-1/2">
              <circle cx="120" cy="120" r="110" fill="none" stroke="rgba(0,0,0,0.92)" strokeWidth="20" />
              <line x1="15" y1="120" x2="225" y2="120" stroke="rgba(20,20,20,0.85)" strokeWidth="1" />
              <line x1="120" y1="15" x2="120" y2="225" stroke="rgba(20,20,20,0.85)" strokeWidth="1" />
              <circle cx="120" cy="120" r="2.2" fill="#ef4444" />
            </svg>
          )}

          {/* Hitmarker X with crisp scale-in pop (normal = white, headshot = amber, kill = red) */}
          {hud.hitMarker !== 'none' && (
            <svg
              key={hud.hitMarkerTimestamp}
              viewBox="0 0 40 40"
              className="w-10 h-10 fixed left-1/2 top-1/2 hitmarker-pop"
            >
              {(hud.hitMarker === 'kill' || hud.hitMarker === 'headshot') && (
                <circle
                  cx="20"
                  cy="20"
                  r="14"
                  fill="none"
                  stroke={hud.hitMarker === 'kill' ? '#ef4444' : '#f59e0b'}
                  strokeWidth="1.2"
                  strokeOpacity="0.55"
                />
              )}
              <g
                stroke={
                  hud.hitMarker === 'kill'
                    ? '#ef4444'
                    : hud.hitMarker === 'headshot'
                    ? '#f59e0b'
                    : '#ffffff'
                }
                strokeWidth={hud.hitMarker === 'kill' ? '2.8' : '2.2'}
                strokeLinecap="round"
              >
                <line x1="8" y1="8" x2="15.5" y2="15.5" />
                <line x1="32" y1="8" x2="24.5" y2="15.5" />
                <line x1="8" y1="32" x2="15.5" y2="24.5" />
                <line x1="32" y1="32" x2="24.5" y2="24.5" />
              </g>
            </svg>
          )}

          {/* Directional Damage Arc */}
          {hud.damageIndicatorAlpha > 0.05 && hud.damageIndicatorAngle !== null && (
            <div
              className="fixed left-1/2 top-1/2 w-28 h-28 -translate-x-1/2 -translate-y-1/2"
              style={{
                opacity: hud.damageIndicatorAlpha,
                transform: `translate(-50%, -50%) rotate(${-hud.damageIndicatorAngle}rad)`,
              }}
            >
              <svg viewBox="0 0 100 100" className="w-full h-full">
                <path
                  d="M 32 10 A 44 44 0 0 1 68 10"
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          )}
        </div>
      )}

      {/* TOP-LEFT: Tactical Radar Minimap */}
      <div className="fixed top-4 left-4 flex flex-col gap-2">
        <div className="w-36 h-36 bg-[#0b0e14]/88 border border-white/15 rounded relative overflow-hidden">
          <svg viewBox="0 0 120 120" className="w-full h-full">
            <g stroke="rgba(255,255,255,0.08)" strokeWidth="0.6">
              <line x1="0" y1="40" x2="120" y2="40" />
              <line x1="0" y1="80" x2="120" y2="80" />
              <line x1="40" y1="0" x2="40" y2="120" />
              <line x1="80" y1="0" x2="80" y2="120" />
            </g>
            {/* Objective zones on minimap */}
            {hud.zones
              .filter((z) => z.active)
              .map((z) => {
                const nx =
                  ((z.x - hud.mapBounds.minX) /
                    Math.max(1, hud.mapBounds.maxX - hud.mapBounds.minX)) *
                    104 +
                  8;
                const nz =
                  ((z.z - hud.mapBounds.minZ) /
                    Math.max(1, hud.mapBounds.maxZ - hud.mapBounds.minZ)) *
                    104 +
                  8;
                const color =
                  z.owner === 'alpha' ? '#38bdf8' : z.owner === 'bravo' ? '#f97316' : '#f59e0b';
                return (
                  <g key={z.id}>
                    <circle cx={nx} cy={nz} r="6.5" fill={color} fillOpacity="0.24" stroke={color} strokeWidth="1" />
                    <text x={nx} y={nz + 3} fontSize="7" fontWeight="700" fill="#ffffff" textAnchor="middle">
                      {z.id.replace('HP', '')}
                    </text>
                  </g>
                );
              })}

            {/* Operator blips */}
            {hud.minimapBlips.map((b) => {
              if (!b.alive) return null;
              // Show friendly teammates always, enemies when firing or nearby
              if (!b.isLocal && b.team !== hud.localTeam && !b.isFiring) return null;
              const nx =
                ((b.x - hud.mapBounds.minX) /
                  Math.max(1, hud.mapBounds.maxX - hud.mapBounds.minX)) *
                  104 +
                8;
              const nz =
                ((b.z - hud.mapBounds.minZ) /
                  Math.max(1, hud.mapBounds.maxZ - hud.mapBounds.minZ)) *
                  104 +
                8;
              if (b.isLocal) {
                return (
                  <g key={b.id} transform={`translate(${nx}, ${nz}) rotate(${(-b.yaw * 180) / Math.PI})`}>
                    <polygon points="0,-5 3.8,4 0,2 -3.8,4" fill="#fbbf24" />
                  </g>
                );
              }
              return (
                <circle
                  key={b.id}
                  cx={nx}
                  cy={nz}
                  r="3"
                  fill={b.team === hud.localTeam ? '#38bdf8' : '#ef4444'}
                />
              );
            })}
          </svg>
          <span className="absolute bottom-1 left-2 text-[10px] font-mono-num text-slate-400">
            {hud.mapName}
          </span>
        </div>
      </div>

      {/* TOP-CENTER: Scoreboard Strip, Timer & Objective Zones */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-4 px-5 py-2 bg-[#0b0e14]/90 border border-white/12 rounded">
          <div className="flex items-baseline gap-2">
            <span className="text-[11px] font-bold text-sky-400 uppercase">Alpha</span>
            <span className="font-mono-num text-2xl font-bold text-white" data-testid="hud-alpha-score">
              {hud.alphaScore}
            </span>
          </div>

          <div className="flex flex-col items-center px-3 border-x border-white/12">
            <span className="text-[10px] font-bold tracking-wider uppercase text-amber-400">
              {modeDef?.shortName}
              {hud.modeId === 'snd' ? ` · R${hud.roundNumber}` : ''}
            </span>
            <span className="font-mono-num text-base font-bold text-slate-100">
              {hud.modeId === 'snd' && hud.bomb.status === 'planted'
                ? `BOMB ${Math.ceil(hud.bomb.timer)}s`
                : formatClock(hud.timeRemainingSec)}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-bold text-white" data-testid="hud-bravo-score">
              {hud.bravoScore}
            </span>
            <span className="text-[11px] font-bold text-orange-400 uppercase">Bravo</span>
          </div>
        </div>

        {/* Zone status strip for Domination / Hardpoint / S&D */}
        {hud.zones.length > 0 && (
          <div className="flex items-center gap-2">
            {hud.zones
              .filter((z) => z.active)
              .map((z) => (
                <div
                  key={z.id}
                  className="flex items-center gap-1.5 px-2.5 py-0.5 bg-[#0b0e14]/88 border border-white/12 rounded text-[11px] font-mono-num"
                >
                  <span
                    className={`font-bold ${
                      z.contested
                        ? 'text-amber-400'
                        : z.owner === 'alpha'
                        ? 'text-sky-400'
                        : z.owner === 'bravo'
                        ? 'text-orange-400'
                        : 'text-slate-300'
                    }`}
                  >
                    {z.id}
                  </span>
                  {z.progress > 0.02 && (
                    <span className="text-slate-300">{Math.round(z.progress * 100)}%</span>
                  )}
                </div>
              ))}
          </div>
        )}

        {/* Announcement Banner */}
        {hud.announcement && (
          <div className="mt-1 px-4 py-1.5 bg-[#0b0e14]/92 border border-amber-400/50 rounded text-xs font-display font-bold tracking-widest uppercase text-amber-300">
            {hud.announcement}
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Compact Utility Controls + Floating Kill Feed */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
            className="p-2 bg-[#0b0e14]/88 hover:bg-[#19202e] border border-white/12 rounded text-slate-200 transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Match"
            className="p-2 bg-[#0b0e14]/88 hover:bg-[#19202e] border border-white/12 rounded text-slate-200 transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* Kill Feed */}
        <div className="flex flex-col items-end gap-1 mt-1">
          {hud.killFeed.map((kf) => (
            <div
              key={kf.id}
              className="px-2.5 py-1 bg-[#0b0e14]/82 border border-white/10 rounded text-[11px] flex items-center gap-1.5"
            >
              <span className={kf.killerTeam === 'alpha' ? 'text-sky-400 font-semibold' : 'text-orange-400 font-semibold'}>
                {kf.killerName}
              </span>
              <span className="text-slate-400">
                [{kf.weaponName}{kf.headshot ? ' HS' : ''}]
              </span>
              <span className={kf.victimTeam === 'alpha' ? 'text-sky-300' : 'text-orange-300'}>
                {kf.victimName}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* CENTER-LOWER: Interactive Prompts (Pointer Lock click hint / S&D Bomb Hold / Respawn / Reload) */}
      <div className="fixed bottom-28 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
        {!hud.alive && !hud.matchOver && (
          <div className="px-5 py-2.5 bg-[#0b0e14]/92 border border-red-500/40 rounded text-center">
            <div className="font-display text-xl font-bold uppercase tracking-wider text-red-400">
              Eliminated
            </div>
            <div className="text-xs text-slate-300 font-mono-num">
              {hud.modeId === 'snd'
                ? 'Spectating until next round'
                : `Respawning in ${hud.respawnTimer.toFixed(1)}s`}
            </div>
          </div>
        )}

        {hud.interactPrompt && (
          <div className="px-4 py-2 bg-[#0b0e14]/92 border border-amber-400/50 rounded text-xs font-semibold text-amber-300">
            {hud.interactPrompt}
            {hud.bomb.actionProgress > 0.02 && (
              <div className="w-44 h-1.5 bg-white/15 rounded mt-1.5 overflow-hidden">
                <div
                  className="h-full bg-amber-400"
                  style={{ width: `${Math.round(hud.bomb.actionProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}

        {hud.isReloading && (
          <div className="px-4 py-1.5 bg-[#0b0e14]/90 border border-white/15 rounded flex flex-col items-center gap-1">
            <span className="text-[11px] font-mono-num uppercase tracking-wider text-slate-200">
              Reloading
            </span>
            <div className="w-32 h-1 bg-white/15 rounded overflow-hidden">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {!hud.pointerLocked && hud.alive && !isPaused && !hud.matchOver && (
          <button
            type="button"
            onClick={onRequestLock}
            className="pointer-events-auto px-4 py-1.5 bg-[#0b0e14]/90 hover:bg-[#171d2a] border border-amber-400/40 rounded text-xs text-amber-200 cursor-pointer"
          >
            Click arena to lock mouse aim · Esc Pause
          </button>
        )}
      </div>

      {/* BOTTOM-LEFT: Health Bar with Trailing Damage Ghost & Personal K/D */}
      <div className="fixed bottom-5 left-5 flex flex-col gap-1.5 min-w-[210px]">
        <div className="flex items-baseline justify-between px-1">
          <div className="flex items-baseline gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">HP</span>
            <span
              className={`font-mono-num text-3xl font-bold leading-none ${
                isCriticalHp ? 'text-red-400' : 'text-white'
              }`}
              data-testid="hud-health"
            >
              {hud.health}
            </span>
          </div>
          <span className="text-xs font-mono-num text-slate-400">
            {hud.localKills}K / {hud.localDeaths}D
          </span>
        </div>
        <div className="relative h-2.5 bg-[#0b0e14]/90 border border-white/15 rounded-sm overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-red-500/75 transition-all duration-300"
            style={{ width: `${Math.max(0, Math.min(100, ghostHealth))}%` }}
          />
          <div
            className={`absolute inset-y-0 left-0 transition-all duration-75 ${
              isCriticalHp ? 'bg-red-400' : 'bg-emerald-400'
            }`}
            style={{ width: `${Math.max(0, Math.min(100, hud.health))}%` }}
          />
        </div>
      </div>

      {/* BOTTOM-RIGHT: Weapon, Ammo Counter & Lethal/Tactical Equipment */}
      <div className="fixed bottom-5 right-5 flex flex-col items-end gap-1.5 bg-[#0b0e14]/88 border border-white/12 rounded px-4 py-3">
        <div className="flex items-baseline gap-2">
          <span
            className={`font-mono-num text-3xl font-bold leading-none ${
              hud.ammoInMag <= Math.ceil(hud.magSize * 0.25) ? 'text-amber-400' : 'text-white'
            }`}
            data-testid="hud-ammo"
          >
            {hud.ammoInMag}
          </span>
          <span className="font-mono-num text-sm text-slate-400">/ {hud.reserveAmmo}</span>
        </div>
        <div className="text-xs font-semibold text-slate-200">
          [{hud.slotIndex + 1}] {hud.weaponName}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-400 pt-1 border-t border-white/10">
          <span className={hud.lethalCount > 0 ? 'text-slate-200' : 'text-slate-500'}>
            [Q] {hud.lethalName} ×{hud.lethalCount}
          </span>
          <span>·</span>
          <span className={hud.tacticalCount > 0 ? 'text-slate-200' : 'text-slate-500'}>
            [E] {hud.tacticalName} ×{hud.tacticalCount}
          </span>
        </div>
      </div>

      {/* TAB SCOREBOARD OVERLAY */}
      {showScoreboard && !isPaused && !hud.matchOver && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-6">
          <ScoreboardTable hud={hud} />
        </div>
      )}

      {/* PAUSE MODAL */}
      {isPaused && !hud.matchOver && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Match Paused"
        >
          <div className="w-full max-w-md bg-[#11151f] border border-white/12 rounded-md p-6 flex flex-col gap-4 shadow-2xl">
            <div>
              <h2 className="font-display text-3xl font-bold uppercase tracking-wider text-white">
                Match Paused
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {hud.mapName} · {modeDef?.name}
              </p>
            </div>

            {/* Quick Loadout Switch */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pause-loadout" className="text-xs font-semibold text-slate-300">
                Active Loadout
              </label>
              <select
                id="pause-loadout"
                value={activeLoadoutIndex}
                onChange={(e) => onSwitchLoadout(Number(e.target.value))}
                className="bg-[#181f2c] border border-white/15 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                {loadouts.map((l, i) => (
                  <option key={l.id} value={i}>
                    {i + 1}. {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-[#0b0d10] font-display text-xl font-bold uppercase tracking-wider rounded transition-colors cursor-pointer"
              >
                Resume Match
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full py-2.5 bg-[#171d29] hover:bg-[#202838] border border-white/12 text-slate-100 text-xs font-semibold rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Settings
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full py-2.5 bg-[#171d29] hover:bg-[#202838] border border-white/12 text-slate-100 text-xs font-semibold rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restart Match
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-2.5 bg-transparent hover:bg-red-500/15 border border-red-500/35 text-red-300 text-xs font-semibold rounded transition-colors cursor-pointer"
              >
                Leave to Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MATCH COMPLETE / GAME OVER MODAL */}
      {hud.matchOver && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Match Complete"
        >
          <div className="w-full max-w-2xl bg-[#11151f] border border-white/12 rounded-md p-6 flex flex-col gap-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-4xl font-bold uppercase tracking-wider text-amber-400">
                  {hud.winner === hud.localTeam || hud.winner === hud.scoreboard[0]?.name
                    ? 'Victory'
                    : hud.winner === 'draw'
                    ? 'Match Draw'
                    : 'Defeat'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {hud.mapName} · {modeDef?.name} · Final Score {hud.alphaScore} – {hud.bravoScore}
                </p>
              </div>
              <div className="flex gap-5 font-mono-num text-right">
                <div>
                  <div className="text-[11px] text-slate-400">KILLS</div>
                  <div className="text-2xl font-bold text-white">{hud.localKills}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">DEATHS</div>
                  <div className="text-2xl font-bold text-white">{hud.localDeaths}</div>
                </div>
              </div>
            </div>

            <ScoreboardTable hud={hud} compact />

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onExitToMenu}
                className="px-5 py-2.5 bg-[#171d29] hover:bg-[#222b3d] border border-white/12 text-slate-200 text-xs font-semibold rounded transition-colors cursor-pointer"
              >
                Main Menu
              </button>
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-[#0b0d10] font-display text-xl font-bold uppercase tracking-wider rounded transition-colors cursor-pointer"
              >
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const ScoreboardTable: React.FC<{ hud: HudSnapshot; compact?: boolean }> = ({ hud, compact }) => {
  const sorted = [...hud.scoreboard].sort((a, b) => b.kills - a.kills || b.score - a.score);
  return (
    <div className={`w-full ${compact ? '' : 'max-w-2xl'} bg-[#10141d] border border-white/12 rounded overflow-hidden`}>
      <div className="px-4 py-2.5 bg-[#0c0f16] border-b border-white/10 flex items-center justify-between text-xs">
        <span className="font-display text-base font-bold uppercase tracking-wider text-white">
          Scoreboard · {hud.mapName}
        </span>
        <span className="font-mono-num text-slate-400">
          Alpha {hud.alphaScore} — Bravo {hud.bravoScore}
        </span>
      </div>
      <div className="max-h-64 overflow-y-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-[11px] text-slate-400 border-b border-white/10">
            <tr>
              <th className="px-4 py-2">Operator</th>
              <th className="px-3 py-2">Squad</th>
              <th className="px-3 py-2 text-right">K</th>
              <th className="px-3 py-2 text-right">D</th>
              <th className="px-4 py-2 text-right">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 font-mono-num">
            {sorted.map((p) => (
              <tr key={p.id} className="text-slate-200">
                <td className="px-4 py-2 font-sans font-medium">
                  {p.name} {p.isBot ? '(BOT)' : ''}
                </td>
                <td className={`px-3 py-2 font-bold uppercase ${p.team === 'alpha' ? 'text-sky-400' : 'text-orange-400'}`}>
                  {p.team}
                </td>
                <td className="px-3 py-2 text-right">{p.kills}</td>
                <td className="px-3 py-2 text-right">{p.deaths}</td>
                <td className="px-4 py-2 text-right text-amber-300">{p.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
