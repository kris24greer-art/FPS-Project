import React, { useEffect, useState } from 'react';
import {
  Award,
  Pause,
  RotateCcw,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GAME_MODE_MAP } from '../data/weapons';
import {
  canEnterPrestige,
  getPrestigeTier,
  getRankTitle,
  xpRequiredForLevel,
} from '../game/progression';
import {
  CareerProfile,
  GameSettings,
  HudSnapshot,
  LoadoutSlot,
  MatchXpBreakdown,
} from '../types/game';
import { InputGlyph, PrestigeBadge } from './PrestigeEmblem';

interface GameHUDProps {
  hud: HudSnapshot;
  isPaused: boolean;
  isMuted: boolean;
  settings: GameSettings;
  profile: CareerProfile;
  callsign: string;
  loadouts: LoadoutSlot[];
  activeLoadoutIndex: number;
  onToggleMute: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenBarracks: () => void;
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
  settings,
  profile,
  callsign,
  loadouts,
  activeLoadoutIndex,
  onToggleMute,
  onPause,
  onResume,
  onRestart,
  onOpenSettings,
  onOpenBarracks,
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

  // Tab scoreboard hold listener + quick mute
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
  const effectiveSpread = settings.dynamicCrosshair ? hud.crosshairSpread : 8;
  const scoreboardVisible = (showScoreboard || hud.scoreboardToggleFromGamepad) && !isPaused && !hud.matchOver;
  const showPrestige = settings.showPrestigeBadge && profile.showPrestigeBadge;
  const lowAmmo = hud.ammoInMag <= Math.ceil(hud.magSize * 0.25);
  const device = hud.inputDevice ?? 'kbm';
  const layout = hud.controllerLayout ?? settings.controllerLayout;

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
          {/* Dynamic or Static Crosshair (fades cleanly during ADS for optic view) */}
          {hud.adsFactor < 0.72 && (
            <div style={{ opacity: 1 - hud.adsFactor * 1.15 }}>
              <div
                className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-white shadow"
                style={{ bottom: `${effectiveSpread}px` }}
              />
              <div
                className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-white shadow"
                style={{ top: `${effectiveSpread}px` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-white shadow"
                style={{ right: `${effectiveSpread}px` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-white shadow"
                style={{ left: `${effectiveSpread}px` }}
              />
              <div className="w-1 h-1 rounded-full bg-amber-400" />
            </div>
          )}

          {/* Clear Functional Optic Overlays (Iron Sights use the real 3D sights on the gun) */}
          {hud.adsFactor > 0.72 &&
            (hud.activeOptic === 'red_dot' ||
              hud.activeOptic === 'red_dot_2' ||
              hud.activeOptic === 'red_dot_3' ||
              hud.activeOptic === 'red_dot_4' ||
              hud.activeOptic === 'red_dot_5' ||
              hud.activeOptic === 'red_dot_6') && (
              <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500 shadow-[0_0_8px_#ef4444]" />
              </div>
            )}

          {hud.adsFactor > 0.72 &&
            (hud.activeOptic === 'holo' || hud.activeOptic === 'holo_1' || hud.activeOptic === 'holo_3') && (
              <svg
                viewBox="0 0 64 64"
                className="w-14 h-14 fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              >
                <circle
                  cx="32"
                  cy="32"
                  r={hud.activeOptic === 'holo_1' ? '13' : '16'}
                  fill="none"
                  stroke={hud.activeOptic === 'holo_1' ? '#34d399' : '#ef4444'}
                  strokeWidth="1.4"
                  strokeDasharray={hud.activeOptic === 'holo_1' ? undefined : '6 3'}
                  opacity="0.92"
                />
                <line
                  x1="32"
                  y1="11"
                  x2="32"
                  y2="17"
                  stroke={hud.activeOptic === 'holo_1' ? '#34d399' : '#ef4444'}
                  strokeWidth="1.4"
                />
                <line
                  x1="32"
                  y1="47"
                  x2="32"
                  y2="53"
                  stroke={hud.activeOptic === 'holo_1' ? '#34d399' : '#ef4444'}
                  strokeWidth="1.4"
                />
                <line
                  x1="11"
                  y1="32"
                  x2="17"
                  y2="32"
                  stroke={hud.activeOptic === 'holo_1' ? '#34d399' : '#ef4444'}
                  strokeWidth="1.4"
                />
                <line
                  x1="47"
                  y1="32"
                  x2="53"
                  y2="32"
                  stroke={hud.activeOptic === 'holo_1' ? '#34d399' : '#ef4444'}
                  strokeWidth="1.4"
                />
                <circle cx="32" cy="32" r="1.6" fill={hud.activeOptic === 'holo_1' ? '#34d399' : '#ef4444'} />
              </svg>
            )}

          {hud.adsFactor > 0.72 && hud.activeOptic === 'acog' && (
            <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
              <div
                className="w-full h-full flex items-center justify-center"
                style={{
                  background:
                    'radial-gradient(circle at center, transparent 0%, transparent 33%, rgba(5,8,12,0.78) 37%, rgba(3,5,8,0.92) 55%)',
                }}
              >
                <svg viewBox="0 0 400 400" className="w-[min(76vh,76vw)] h-[min(76vh,76vw)]">
                  <circle cx="200" cy="200" r="186" fill="none" stroke="rgba(12,16,22,0.96)" strokeWidth="18" />
                  <circle cx="200" cy="200" r="176" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="1" />
                  {/* Horizontal stadia */}
                  <line x1="46" y1="200" x2="176" y2="200" stroke="rgba(15,23,42,0.85)" strokeWidth="1.5" />
                  <line x1="224" y1="200" x2="354" y2="200" stroke="rgba(15,23,42,0.85)" strokeWidth="1.5" />
                  {/* BDC Drop Post */}
                  <line x1="200" y1="210" x2="200" y2="335" stroke="rgba(15,23,42,0.85)" strokeWidth="1.5" />
                  <line x1="189" y1="230" x2="211" y2="230" stroke="rgba(15,23,42,0.85)" strokeWidth="1.2" />
                  <line x1="192" y1="252" x2="208" y2="252" stroke="rgba(15,23,42,0.85)" strokeWidth="1.2" />
                  <line x1="194" y1="276" x2="206" y2="276" stroke="rgba(15,23,42,0.85)" strokeWidth="1.2" />
                  {/* Glowing Tactical Chevron */}
                  <polyline
                    points="192,208 200,198 208,208"
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <text x="315" y="216" fill="rgba(226,232,240,0.45)" fontSize="9" fontFamily="monospace">
                    3.5x ACOG
                  </text>
                </svg>
              </div>
            </div>
          )}

          {hud.adsFactor > 0.72 && hud.activeOptic === 'sniper_8x' && (
            <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
              <div
                className="w-full h-full flex items-center justify-center"
                style={{
                  background:
                    'radial-gradient(circle at center, transparent 0%, transparent 36%, rgba(0,0,0,0.96) 39%, rgba(0,0,0,0.99) 52%)',
                }}
              >
                <svg viewBox="0 0 400 400" className="w-[min(82vh,82vw)] h-[min(82vh,82vw)]">
                  <circle cx="200" cy="200" r="190" fill="none" stroke="#020305" strokeWidth="18" />
                  <circle cx="200" cy="200" r="180" fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
                  {/* Precision Hairlines */}
                  <line x1="20" y1="200" x2="115" y2="200" stroke="#05070a" strokeWidth="3.2" />
                  <line x1="285" y1="200" x2="380" y2="200" stroke="#05070a" strokeWidth="3.2" />
                  <line x1="115" y1="200" x2="285" y2="200" stroke="rgba(10,14,20,0.9)" strokeWidth="1" />
                  <line x1="200" y1="20" x2="200" y2="115" stroke="#05070a" strokeWidth="3.2" />
                  <line x1="200" y1="285" x2="200" y2="380" stroke="#05070a" strokeWidth="3.2" />
                  <line x1="200" y1="115" x2="200" y2="285" stroke="rgba(10,14,20,0.9)" strokeWidth="1" />
                  {/* Barrett .50 BMG BDC Stadia Ladder vs. AWM Precision Mil-Dot */}
                  {hud.weaponName.toLowerCase().includes('barrett') || hud.weaponName.toLowerCase().includes('50') ? (
                    <>
                      {[218, 236, 256, 278, 302].map((y, idx) => {
                        const halfW = 14 + idx * 7;
                        return (
                          <line
                            key={y}
                            x1={200 - halfW}
                            y1={y}
                            x2={200 + halfW}
                            y2={y}
                            stroke="rgba(10,14,20,0.92)"
                            strokeWidth="1.2"
                          />
                        );
                      })}
                      {[140, 160, 180, 220, 240, 260].map((x) => (
                        <line key={x} x1={x} y1="196" x2={x} y2="204" stroke="rgba(10,14,20,0.9)" strokeWidth="1.2" />
                      ))}
                      <text x="288" y="218" fill="rgba(226,232,240,0.5)" fontSize="9" fontFamily="monospace">
                        .50 BDC
                      </text>
                    </>
                  ) : (
                    <>
                      {[135, 155, 175, 225, 245, 265].map((pos) => (
                        <g key={pos}>
                          <line x1={pos} y1="196" x2={pos} y2="204" stroke="rgba(10,14,20,0.9)" strokeWidth="1.2" />
                          <line x1="196" y1={pos} x2="204" y2={pos} stroke="rgba(10,14,20,0.9)" strokeWidth="1.2" />
                        </g>
                      ))}
                      <text x="292" y="218" fill="rgba(226,232,240,0.5)" fontSize="9" fontFamily="monospace">
                        8.0x MIL
                      </text>
                    </>
                  )}
                  <circle cx="200" cy="200" r="2.0" fill="#ef4444" />
                </svg>
              </div>
            </div>
          )}

          {hud.adsFactor > 0.72 && hud.activeOptic === 'thermal' && (
            <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
              <div
                className="w-full h-full flex items-center justify-center"
                style={{
                  background:
                    'radial-gradient(circle at center, rgba(6,40,62,0.16) 0%, rgba(4,24,42,0.28) 35%, rgba(2,8,16,0.94) 40%, rgba(1,4,10,0.98) 54%)',
                  backdropFilter: 'contrast(1.25) saturate(1.35)',
                }}
              >
                <svg viewBox="0 0 400 400" className="w-[min(80vh,80vw)] h-[min(80vh,80vw)]">
                  <circle cx="200" cy="200" r="188" fill="none" stroke="#020617" strokeWidth="18" />
                  <circle cx="200" cy="200" r="178" fill="none" stroke="rgba(56,189,248,0.4)" strokeWidth="1.2" />
                  {/* FLIR Brackets */}
                  <path d="M 132 162 L 132 132 L 162 132" fill="none" stroke="rgba(56,189,248,0.75)" strokeWidth="1.6" />
                  <path d="M 238 132 L 268 132 L 268 162" fill="none" stroke="rgba(56,189,248,0.75)" strokeWidth="1.6" />
                  <path d="M 132 238 L 132 268 L 162 268" fill="none" stroke="rgba(56,189,248,0.75)" strokeWidth="1.6" />
                  <path d="M 238 268 L 268 268 L 268 238" fill="none" stroke="rgba(56,189,248,0.75)" strokeWidth="1.6" />
                  {/* Center Cross */}
                  <line x1="150" y1="200" x2="188" y2="200" stroke="#38bdf8" strokeWidth="1.4" />
                  <line x1="212" y1="200" x2="250" y2="200" stroke="#38bdf8" strokeWidth="1.4" />
                  <line x1="200" y1="150" x2="200" y2="188" stroke="#38bdf8" strokeWidth="1.4" />
                  <line x1="200" y1="212" x2="200" y2="250" stroke="#38bdf8" strokeWidth="1.4" />
                  <circle cx="200" cy="200" r="2.4" fill="#fb923c" />
                  <text x="110" y="92" fill="rgba(56,189,248,0.85)" fontSize="10" fontFamily="monospace">
                    FLIR // WHITE-HOT
                  </text>
                  <text x="242" y="92" fill="rgba(251,146,60,0.85)" fontSize="10" fontFamily="monospace">
                    THERMAL 4.0x
                  </text>
                </svg>
              </div>
            </div>
          )}

          {/* Sprint-Slide Posture Indicator */}
          {hud.isSliding && (
            <div className="fixed bottom-24 left-1/2 -translate-x-1/2 pointer-events-none">
              <div className="px-3 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 font-display text-[11px] font-bold tracking-[0.22em] uppercase shadow-lg">
                SLIDING
              </div>
            </div>
          )}

          {/* Hitmarker X (respects settings.showHitMarkers) */}
          {settings.showHitMarkers && hud.hitMarker !== 'none' && (
            <svg
              key={hud.hitMarkerTimestamp}
              viewBox="0 0 40 40"
              style={{ transform: 'translate(-50%, -50%)' }}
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
              className="fixed left-1/2 top-1/2 w-28 h-28"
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

      {/* LIVE XP FEED (Center-Right tactical popups: +100 KILL, +50 HEADSHOT, +150 CAPTURE) */}
      {!isPaused && !hud.matchOver && hud.xpFeed && hud.xpFeed.length > 0 && (
        <div
          aria-live="polite"
          className="fixed left-[58%] top-[44%] flex flex-col items-start gap-1.5 pointer-events-none"
        >
          {hud.xpFeed.slice(-5).map((item) => {
            const accentClass =
              item.accent === 'emerald'
                ? 'text-emerald-300 border-emerald-400/40'
                : item.accent === 'sky'
                ? 'text-sky-300 border-sky-400/40'
                : item.accent === 'rose'
                ? 'text-rose-300 border-rose-400/40'
                : 'text-amber-300 border-amber-400/40';
            return (
              <div
                key={item.id}
                className={`xp-pop-in flex items-center gap-2 px-2.5 py-1 rounded bg-[#0a0d14]/82 border-l-2 ${accentClass} shadow-md`}
              >
                <span className="font-mono-num text-xs font-bold">+{item.amount}</span>
                <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-100">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* TOP-LEFT: Tactical Radar Minimap */}
      <div className="fixed top-4 left-4 flex flex-col gap-2">
        <div className="w-36 h-36 tac-hud-plate rounded relative overflow-hidden">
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
                    <circle
                      cx={nx}
                      cy={nz}
                      r="6.5"
                      fill={color}
                      fillOpacity="0.24"
                      stroke={color}
                      strokeWidth="1"
                    />
                    <text x={nx} y={nz + 3} fontSize="7" fontWeight="700" fill="#ffffff" textAnchor="middle">
                      {z.id.replace('HP', '')}
                    </text>
                  </g>
                );
              })}

            {/* Operator blips */}
            {hud.minimapBlips.map((b) => {
              if (!b.alive) return null;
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

      {/* TOP-CENTER: Scoreboard Strip, Timer, Objectives, Announcement & In-Match Level Up Toast */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div className="tac-hud-plate flex items-center gap-4 px-5 py-2 rounded">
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
                  className="tac-hud-plate flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-mono-num"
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
          <div className="mt-1 px-4 py-1.5 bg-[#0b0e14]/92 border border-amber-400/50 rounded text-xs font-display font-bold tracking-widest uppercase text-amber-300 shadow-lg">
            {hud.announcement}
          </div>
        )}

        {/* IN-MATCH LEVEL UP TOAST */}
        {hud.levelUpToast && !hud.matchOver && (
          <div
            key={hud.levelUpToast.timestamp}
            className="levelup-toast-in mt-2 px-5 py-2.5 rounded-md bg-gradient-to-r from-[#141a28]/95 via-[#1f2433]/95 to-[#141a28]/95 border border-amber-400/75 shadow-[0_12px_36px_-8px_rgba(245,158,11,0.5)] flex items-center gap-3.5"
          >
            <PrestigeBadge
              prestige={hud.levelUpToast.prestige}
              level={hud.levelUpToast.level}
              size="md"
            />
            <div className="flex flex-col">
              <span className="text-[10px] font-mono-num font-bold uppercase tracking-[0.2em] text-amber-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Rank Up Promoted
              </span>
              <span className="font-display text-2xl font-bold uppercase tracking-wider text-white leading-tight">
                Level {hud.levelUpToast.level} · {getRankTitle(hud.levelUpToast.level)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Compact Utility Controls + Floating Kill Feed */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 tac-hud-plate rounded text-[10px] font-mono-num text-slate-400">
            <InputGlyph action="scoreboard" device={device} layout={layout} />
            <span>Scores</span>
          </div>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
            className="p-2 tac-hud-plate hover:bg-[#19202e] rounded text-slate-200 transition-colors cursor-pointer"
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
            className="flex items-center gap-1.5 px-2.5 py-1.5 tac-hud-plate hover:bg-[#19202e] rounded text-slate-200 transition-colors cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
            <InputGlyph action="pause" device={device} layout={layout} />
          </button>
        </div>

        {/* Kill Feed (respects settings.showKillFeed) */}
        {settings.showKillFeed && (
          <div className="flex flex-col items-end gap-1 mt-1">
            {hud.killFeed.map((kf) => {
              const isLocalKiller = kf.killerName === callsign;
              const killerPrestige = isLocalKiller ? profile.prestige : kf.killerPrestige;
              const showKillerBadge =
                showPrestige && (isLocalKiller || (killerPrestige !== undefined && killerPrestige > 0));

              return (
                <div
                  key={kf.id}
                  className="px-2.5 py-1 bg-[#0b0e14]/84 border border-white/10 rounded text-[11px] flex items-center gap-1.5 shadow"
                >
                  {showKillerBadge && (
                    <PrestigeBadge
                      prestige={killerPrestige ?? 0}
                      level={isLocalKiller ? profile.level : undefined}
                      size="xs"
                    />
                  )}
                  <span
                    className={
                      kf.killerTeam === 'alpha' ? 'text-sky-400 font-semibold' : 'text-orange-400 font-semibold'
                    }
                  >
                    {kf.killerName}
                  </span>
                  <span className="text-slate-400">
                    [{kf.weaponName}
                    {kf.headshot ? ' HS' : ''}]
                  </span>
                  <span className={kf.victimTeam === 'alpha' ? 'text-sky-300' : 'text-orange-300'}>
                    {kf.victimName}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CENTER-LOWER: Interactive Prompts (Pointer Lock / S&D Bomb Hold / Respawn / Reload) */}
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
          <div className="px-4 py-2 bg-[#0b0e14]/92 border border-amber-400/50 rounded text-xs font-semibold text-amber-300 flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-2">
              <InputGlyph action="reload" device={device} layout={layout} />
              <span>{hud.interactPrompt}</span>
            </div>
            {hud.bomb.actionProgress > 0.02 && (
              <div className="w-44 h-1.5 bg-white/15 rounded overflow-hidden">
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

        {!hud.isReloading && lowAmmo && hud.alive && hud.reserveAmmo > 0 && !isPaused && !hud.matchOver && (
          <div className="px-3 py-1 bg-[#0b0e14]/86 border border-amber-400/45 rounded flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
            <InputGlyph action="reload" device={device} layout={layout} />
            <span>Reload</span>
          </div>
        )}

        {!hud.pointerLocked && hud.alive && !isPaused && !hud.matchOver && device === 'kbm' && (
          <button
            type="button"
            onClick={onRequestLock}
            className="pointer-events-auto px-4 py-1.5 bg-[#0b0e14]/90 hover:bg-[#171d2a] border border-amber-400/40 rounded text-xs text-amber-200 cursor-pointer flex items-center gap-2"
          >
            <span>Click arena to lock mouse aim</span>
            <span className="text-slate-500">·</span>
            <InputGlyph action="pause" device={device} layout={layout} />
            <span>Pause</span>
          </button>
        )}
      </div>

      {/* BOTTOM-LEFT: Health Bar with Trailing Damage Ghost & Personal K/D */}
      <div className="fixed bottom-5 left-5 flex flex-col gap-1.5 min-w-[224px] tac-hud-plate rounded px-3.5 py-2.5">
        <div className="flex items-baseline justify-between">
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
            {hud.localAssists > 0 ? ` / ${hud.localAssists}A` : ''}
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

      {/* BOTTOM-RIGHT: Weapon, Ammo Counter & Lethal/Tactical Equipment (with auto InputGlyphs) */}
      <div className="fixed bottom-5 right-5 flex flex-col items-end gap-1.5 tac-hud-plate rounded px-4 py-3">
        <div className="flex items-baseline gap-2">
          <span
            className={`font-mono-num text-3xl font-bold leading-none ${
              lowAmmo ? 'text-amber-400' : 'text-white'
            }`}
            data-testid="hud-ammo"
          >
            {hud.ammoInMag}
          </span>
          <span className="font-mono-num text-sm text-slate-400">/ {hud.reserveAmmo}</span>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <InputGlyph action="swap" device={device} layout={layout} />
          <span>{hud.weaponName}</span>
          <span className="text-[10px] font-mono-num text-slate-400">
            ({hud.slotIndex === 0 ? 'PRI' : 'SEC'})
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-400 pt-1.5 border-t border-white/10">
          <span
            className={`inline-flex items-center gap-1.5 ${
              hud.lethalCount > 0 ? 'text-slate-200' : 'text-slate-500'
            }`}
          >
            <InputGlyph action="lethal" device={device} layout={layout} />
            <span>
              {hud.lethalName} ×{hud.lethalCount}
            </span>
          </span>
          <span className="text-slate-600">·</span>
          <span
            className={`inline-flex items-center gap-1.5 ${
              hud.tacticalCount > 0 ? 'text-slate-200' : 'text-slate-500'
            }`}
          >
            <InputGlyph action="tactical" device={device} layout={layout} />
            <span>
              {hud.tacticalName} ×{hud.tacticalCount}
            </span>
          </span>
        </div>
      </div>

      {/* TAB / GAMEPAD VIEW SCOREBOARD OVERLAY */}
      {scoreboardVisible && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-6">
          <ScoreboardTable
            hud={hud}
            profile={profile}
            callsign={callsign}
            showPrestige={showPrestige}
          />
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
          <div className="tac-panel w-full max-w-md rounded-md p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-3xl font-bold uppercase tracking-wider text-white">
                  Match Paused
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {hud.mapName} · {modeDef?.name}
                </p>
              </div>
              <InputGlyph action="pause" device={device} layout={layout} />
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
                className="bg-[#151c29] border border-white/15 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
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
                <Settings className="w-3.5 h-3.5 text-amber-400" />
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
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4 pointer-events-auto overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Match Complete"
        >
          <div className="tac-panel w-full max-w-2xl rounded-md p-6 flex flex-col gap-4 my-auto max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-4xl font-bold uppercase tracking-wider text-amber-400 leading-none">
                  {hud.winner === hud.localTeam || hud.winner === callsign
                    ? 'Victory'
                    : hud.winner === 'draw'
                    ? 'Match Draw'
                    : 'Defeat'}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {hud.mapName} · {modeDef?.name} · Final Score {hud.alphaScore} – {hud.bravoScore}
                </p>
              </div>
              <div className="flex gap-5 font-mono-num text-right">
                <div>
                  <div className="text-[10px] text-slate-400">KILLS</div>
                  <div className="text-2xl font-bold text-white">{hud.localKills}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">DEATHS</div>
                  <div className="text-2xl font-bold text-white">{hud.localDeaths}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">HS</div>
                  <div className="text-2xl font-bold text-amber-300">{hud.localHeadshots}</div>
                </div>
              </div>
            </div>

            {/* POST-MATCH XP SUMMARY BAR */}
            <PostMatchXpCard
              summary={hud.matchXpSummary}
              profile={profile}
              onOpenBarracks={onOpenBarracks}
            />

            <ScoreboardTable
              hud={hud}
              profile={profile}
              callsign={callsign}
              showPrestige={showPrestige}
              compact
            />

            <div className="flex items-center justify-end gap-3 pt-1">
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
    <div className="bg-[#0c1018] border border-white/10 rounded p-4 flex flex-col gap-3">
      {/* Header row: Emblem, Level & Rank, Total XP earned */}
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

      {/* Animated Level XP Fill Bar */}
      <div>
        <div className="relative h-3 bg-white/10 rounded-full overflow-hidden border border-white/10">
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

      {/* XP Breakdown Chips */}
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

      {/* Prestige Ready Banner */}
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

const ScoreboardTable: React.FC<{
  hud: HudSnapshot;
  profile: CareerProfile;
  callsign: string;
  showPrestige: boolean;
  compact?: boolean;
}> = ({ hud, profile, callsign, showPrestige, compact }) => {
  const sorted = [...hud.scoreboard].sort((a, b) => b.kills - a.kills || b.score - a.score);
  return (
    <div
      className={`w-full ${compact ? '' : 'max-w-2xl'} bg-[#0f141e] border border-white/12 rounded overflow-hidden`}
    >
      <div className="px-4 py-2.5 bg-[#0b0e15] border-b border-white/10 flex items-center justify-between text-xs">
        <span className="font-display text-base font-bold uppercase tracking-wider text-white">
          Scoreboard · {hud.mapName}
        </span>
        <span className="font-mono-num text-slate-400">
          Alpha {hud.alphaScore} — Bravo {hud.bravoScore}
        </span>
      </div>
      <div className="max-h-56 overflow-y-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-[11px] text-slate-400 border-b border-white/10">
            <tr>
              <th className="px-4 py-2">Operator</th>
              <th className="px-3 py-2">Squad</th>
              <th className="px-3 py-2 text-right">K</th>
              <th className="px-3 py-2 text-right">A</th>
              <th className="px-3 py-2 text-right">D</th>
              <th className="px-4 py-2 text-right">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 font-mono-num">
            {sorted.map((p) => {
              const isLocal = !p.isBot && p.name === callsign;
              const pPrestige = isLocal ? profile.prestige : p.prestige ?? 0;
              const pLevel = isLocal ? profile.level : p.level ?? 1;
              return (
                <tr key={p.id} className={isLocal ? 'bg-amber-500/8 text-white' : 'text-slate-200'}>
                  <td className="px-4 py-2 font-sans font-medium">
                    <div className="flex items-center gap-2">
                      {showPrestige && !p.isBot && (
                        <PrestigeBadge prestige={pPrestige} level={pLevel} size="xs" />
                      )}
                      <span>
                        {p.name} {p.isBot ? '(BOT)' : ''}
                      </span>
                    </div>
                  </td>
                  <td
                    className={`px-3 py-2 font-bold uppercase ${
                      p.team === 'alpha' ? 'text-sky-400' : 'text-orange-400'
                    }`}
                  >
                    {p.team}
                  </td>
                  <td className="px-3 py-2 text-right">{p.kills}</td>
                  <td className="px-3 py-2 text-right text-slate-400">{p.assists}</td>
                  <td className="px-3 py-2 text-right">{p.deaths}</td>
                  <td className="px-4 py-2 text-right text-amber-300">{p.score}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
