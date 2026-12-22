import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  Pause,
  Plane,
  Radio,
  RotateCcw,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { GAME_MODE_MAP } from '../data/weapons';
import { getRankTitle } from '../game/progression';
import {
  CareerProfile,
  GameSettings,
  HudSnapshot,
  LoadoutSlot,
  MedalId,
  TouchControlState,
} from '../types/game';
import { GameOverModal } from './GameOverModal';
import { InputGlyph, PrestigeBadge } from './PrestigeEmblem';

export type TouchActionName =
  | 'jump'
  | 'crouch'
  | 'reload'
  | 'swap'
  | 'killstreak'
  | 'inspect'
  | 'melee'
  | 'lethal'
  | 'tactical';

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
  onNextMap: () => void;
  onOpenSettings: () => void;
  onOpenBarracks: () => void;
  onSwitchLoadout: (idx: number) => void;
  onExitToMenu: () => void;
  onRequestLock: () => void;
  onTriggerKillstreak?: () => void;
  onInspectWeapon?: () => void;
  onTouchInput?: (patch: Partial<TouchControlState>) => void;
  onTouchLook?: (dx: number, dy: number) => void;
  onTouchAction?: (action: TouchActionName) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints > 0 : false;
  return coarse || touchPoints || 'ontouchstart' in window;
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
  onNextMap,
  onOpenSettings,
  onOpenBarracks,
  onSwitchLoadout,
  onExitToMenu,
  onRequestLock,
  onTriggerKillstreak,
  onInspectWeapon,
  onTouchInput,
  onTouchLook,
  onTouchAction,
}) => {
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [ghostHealth, setGhostHealth] = useState(hud.health);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => detectTouchDevice());

  // Track coarse pointer media query changes (e.g. tablet docking or responsive emulation)
  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    const update = () => setIsTouchDevice(detectTouchDevice());
    update();
    mq?.addEventListener?.('change', update);
    return () => mq?.removeEventListener?.('change', update);
  }, []);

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
  const maxHp = Math.max(1, hud.maxHealth || 100);
  const hpPct = Math.max(0, Math.min(100, (hud.health / maxHp) * 100));
  const ghostHpPct = Math.max(0, Math.min(100, (ghostHealth / maxHp) * 100));
  const isCriticalHp = hud.alive && hpPct <= 32;
  const effectiveSpread = settings.dynamicCrosshair ? hud.crosshairSpread : 8;
  const scoreboardVisible =
    (showScoreboard || hud.scoreboardToggleFromGamepad) && !isPaused && !hud.matchOver;
  const showPrestige = settings.showPrestigeBadge && profile.showPrestigeBadge;
  const lowAmmo = hud.ammoInMag <= Math.ceil(hud.magSize * 0.25);
  const device = hud.inputDevice ?? 'kbm';
  const layout = hud.controllerLayout ?? settings.controllerLayout;
  const showTouchControls =
    isTouchDevice && !hud.controllerConnected && hud.alive && !isPaused && !hud.matchOver;

  const ks = hud.killstreaks;
  const activeMedal = hud.medals && hud.medals.length > 0 ? hud.medals[0] : null;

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

      {/* Center Crosshair, Hitmarker, Floating Damage & Directional Damage Arc */}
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

          {/* Clear Functional Optic Overlays */}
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
                  <line x1="46" y1="200" x2="176" y2="200" stroke="rgba(15,23,42,0.85)" strokeWidth="1.5" />
                  <line x1="224" y1="200" x2="354" y2="200" stroke="rgba(15,23,42,0.85)" strokeWidth="1.5" />
                  <line x1="200" y1="210" x2="200" y2="335" stroke="rgba(15,23,42,0.85)" strokeWidth="1.5" />
                  <line x1="189" y1="230" x2="211" y2="230" stroke="rgba(15,23,42,0.85)" strokeWidth="1.2" />
                  <line x1="192" y1="252" x2="208" y2="252" stroke="rgba(15,23,42,0.85)" strokeWidth="1.2" />
                  <line x1="194" y1="276" x2="206" y2="276" stroke="rgba(15,23,42,0.85)" strokeWidth="1.2" />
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
                  <line x1="20" y1="200" x2="115" y2="200" stroke="#05070a" strokeWidth="3.2" />
                  <line x1="285" y1="200" x2="380" y2="200" stroke="#05070a" strokeWidth="3.2" />
                  <line x1="115" y1="200" x2="285" y2="200" stroke="rgba(10,14,20,0.9)" strokeWidth="1" />
                  <line x1="200" y1="20" x2="200" y2="115" stroke="#05070a" strokeWidth="3.2" />
                  <line x1="200" y1="285" x2="200" y2="380" stroke="#05070a" strokeWidth="3.2" />
                  <line x1="200" y1="115" x2="200" y2="285" stroke="rgba(10,14,20,0.9)" strokeWidth="1" />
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
                }}
              >
                <svg viewBox="0 0 400 400" className="w-[min(80vh,80vw)] h-[min(80vh,80vw)]">
                  <circle cx="200" cy="200" r="188" fill="none" stroke="#020617" strokeWidth="18" />
                  <circle cx="200" cy="200" r="178" fill="none" stroke="rgba(56,189,248,0.4)" strokeWidth="1.2" />
                  <path d="M 132 162 L 132 132 L 162 132" fill="none" stroke="rgba(56,189,248,0.75)" strokeWidth="1.6" />
                  <path d="M 238 132 L 268 132 L 268 162" fill="none" stroke="rgba(56,189,248,0.75)" strokeWidth="1.6" />
                  <path d="M 132 238 L 132 268 L 162 268" fill="none" stroke="rgba(56,189,248,0.75)" strokeWidth="1.6" />
                  <path d="M 238 268 L 268 268 L 268 238" fill="none" stroke="rgba(56,189,248,0.75)" strokeWidth="1.6" />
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
              <div className="px-3 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-amber-200 font-display text-[11px] font-bold tracking-[0.22em] uppercase shadow-lg">
                SLIDING
              </div>
            </div>
          )}

          {/* Hitmarker X */}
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
                  strokeOpacity="0.6"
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

          {/* Floating Damage Numbers */}
          {settings.showHitMarkers &&
            hud.floatingDamage &&
            hud.floatingDamage.map((dmg) => (
              <div
                key={dmg.id}
                className={`float-dmg-up fixed pointer-events-none font-mono-num font-extrabold drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
                  dmg.kill
                    ? 'text-base text-red-400'
                    : dmg.headshot
                    ? 'text-sm text-amber-300'
                    : 'text-xs text-yellow-100'
                }`}
                style={{
                  left: `calc(50% + ${dmg.offsetX}px)`,
                  top: `calc(50% + ${dmg.offsetY}px)`,
                }}
              >
                {dmg.amount}
                {dmg.headshot ? '!' : ''}
              </div>
            ))}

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

      {/* LIVE XP FEED (Center-Right tactical popups) */}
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
                className={`xp-pop-in flex items-center gap-2 px-2.5 py-1 rounded bg-[#0a0d14]/88 border-l-2 ${accentClass} shadow-md`}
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

      {/* TOP-LEFT: Tactical Radar Minimap Canvas with Map Geometry, FOV Cone & Objective Icons */}
      <div className="fixed top-3 left-3 sm:top-4 sm:left-4 flex flex-col gap-1.5">
        <TacticalMinimap hud={hud} />
      </div>

      {/* TOP-CENTER: Scoreboard Strip, Objectives, Active Medals, Announcement & Level-Up Toast */}
      <div className="fixed top-2.5 sm:top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 sm:gap-1.5">
        <div className="bg-[#0b0f17]/92 border border-white/12 shadow-lg flex items-center gap-2 sm:gap-4 px-2.5 sm:px-5 py-1 sm:py-2 rounded">
          <div className="flex items-baseline gap-1 sm:gap-2">
            <span className="text-[10px] sm:text-[11px] font-bold text-sky-400 uppercase">
              <span className="sm:hidden">A</span>
              <span className="hidden sm:inline">Alpha</span>
            </span>
            <span className="font-mono-num text-lg sm:text-2xl font-bold text-white" data-testid="hud-alpha-score">
              {hud.alphaScore}
            </span>
          </div>

          <div className="flex flex-col items-center px-2 sm:px-3 border-x border-white/12">
            <span className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-amber-400 whitespace-nowrap">
              {modeDef?.shortName}
              {hud.modeId === 'snd' ? ` · R${hud.roundNumber}` : ''}
            </span>
            <span className="font-mono-num text-xs sm:text-base font-bold text-slate-100">
              {hud.modeId === 'snd' && hud.bomb.status === 'planted'
                ? `BOMB ${Math.ceil(hud.bomb.timer)}s`
                : formatClock(hud.timeRemainingSec)}
            </span>
          </div>

          <div className="flex items-baseline gap-1 sm:gap-2">
            <span className="font-mono-num text-lg sm:text-2xl font-bold text-white" data-testid="hud-bravo-score">
              {hud.bravoScore}
            </span>
            <span className="text-[10px] sm:text-[11px] font-bold text-orange-400 uppercase">
              <span className="sm:hidden">B</span>
              <span className="hidden sm:inline">Bravo</span>
            </span>
          </div>
        </div>

        {/* Custom Match Rule Chips (Hardcore / Tactical / Headshots Only) */}
        {(hud.healthPreset !== 100 || hud.headshotsOnly) && (
          <div className="flex items-center gap-1 sm:gap-1.5">
            {hud.healthPreset !== 100 && (
              <span className="whitespace-nowrap px-1.5 sm:px-2 py-0.5 rounded bg-[#0c1018]/92 border border-red-400/40 text-[9px] sm:text-[10px] font-mono-num font-bold uppercase tracking-wider text-red-300">
                {hud.healthPreset === 30 ? 'HC 30 HP' : 'TAC 150 HP'}
              </span>
            )}
            {hud.headshotsOnly && (
              <span className="whitespace-nowrap px-1.5 sm:px-2 py-0.5 rounded bg-[#0c1018]/92 border border-amber-400/45 text-[9px] sm:text-[10px] font-mono-num font-bold uppercase tracking-wider text-amber-300">
                <span className="sm:hidden">HS ONLY</span>
                <span className="hidden sm:inline">HEADSHOTS ONLY</span>
              </span>
            )}
          </div>
        )}

        {/* Zone status strip */}
        {hud.zones.length > 0 && (
          <div className="flex items-center gap-2">
            {hud.zones
              .filter((z) => z.active)
              .map((z) => (
                <div
                  key={z.id}
                  className="bg-[#0b0f17]/90 border border-white/12 flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-mono-num"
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

        {/* CoD-Style Top-Center Animated Medal Popup */}
        {activeMedal && !isPaused && !hud.matchOver && (
          <div
            key={activeMedal.id}
            data-testid="hud-medal-popup"
            className="medal-pop-in mt-1 px-4 py-2 rounded bg-[#0a0e16]/94 border border-amber-400/60 shadow-[0_10px_28px_-6px_rgba(245,158,11,0.45)] flex items-center gap-3"
          >
            <MedalEmblemSvg medal={activeMedal.medal} />
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="font-display text-xl font-bold uppercase tracking-wider text-amber-300 leading-none">
                  {activeMedal.title}
                </span>
                {activeMedal.xpBonus > 0 && (
                  <span className="font-mono-num text-[11px] font-bold text-emerald-300">
                    +{activeMedal.xpBonus} XP
                  </span>
                )}
              </div>
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-300">
                {activeMedal.subtitle}
              </span>
            </div>
          </div>
        )}

        {/* Announcement Banner */}
        {hud.announcement && (
          <div className="mt-1 px-4 py-1.5 bg-[#0b0e14]/94 border border-amber-400/50 rounded text-xs font-display font-bold tracking-widest uppercase text-amber-300 shadow-lg">
            {hud.announcement}
          </div>
        )}

        {/* IN-MATCH LEVEL UP TOAST */}
        {hud.levelUpToast && !hud.matchOver && (
          <div
            key={hud.levelUpToast.timestamp}
            className="levelup-toast-in mt-1 px-5 py-2 rounded-md bg-[#131926]/95 border border-amber-400/75 shadow-[0_12px_36px_-8px_rgba(245,158,11,0.5)] flex items-center gap-3.5"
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
      <div className="fixed top-3 right-3 sm:top-4 sm:right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#0b0f17]/90 border border-white/12 rounded text-[10px] font-mono-num text-slate-400">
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
            className="p-2 bg-[#0b0f17]/90 hover:bg-[#19202e] border border-white/12 rounded text-slate-200 transition-colors cursor-pointer"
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
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-2 sm:py-1.5 bg-[#0b0f17]/90 hover:bg-[#19202e] border border-white/12 rounded text-slate-200 transition-colors cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
            <span className="hidden sm:inline-flex">
              <InputGlyph action="pause" device={device} layout={layout} />
            </span>
          </button>
        </div>

        {/* Kill Feed */}
        {settings.showKillFeed && (
          <div className="flex flex-col items-end gap-1 mt-0.5">
            {hud.killFeed.map((kf) => {
              const isLocalKiller = kf.killerName === callsign;
              const killerPrestige = isLocalKiller ? profile.prestige : kf.killerPrestige;
              const showKillerBadge =
                showPrestige && (isLocalKiller || (killerPrestige !== undefined && killerPrestige > 0));

              return (
                <div
                  key={kf.id}
                  className="px-2.5 py-1 bg-[#0b0e14]/88 border border-white/10 rounded text-[11px] flex items-center gap-1.5 shadow"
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

      {/* RIGHT-MID: 3-Tier Killstreak Rewards Strip (3 UAV / 5 C-UAV+Boost / 7 Airstrike) */}
      {!isPaused && !hud.matchOver && ks && (
        <div
          className={`fixed right-3 sm:right-5 ${
            showTouchControls ? 'bottom-52' : 'bottom-24 sm:bottom-36'
          } flex flex-col items-end gap-1.5 pointer-events-auto`}
          data-testid="hud-killstreaks"
        >
          {/* Active Killstreak Timers */}
          {(ks.uavActiveTimer > 0 || ks.counterUavActiveTimer > 0 || ks.airstrikeIncomingTimer > 0) && (
            <div className="flex flex-col items-end gap-1 mb-0.5 pointer-events-none">
              {ks.uavActiveTimer > 0 && (
                <div className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-mono-num font-bold text-emerald-300 flex items-center gap-1.5">
                  <Radio className="w-3 h-3 animate-pulse" />
                  UAV ACTIVE · {Math.ceil(ks.uavActiveTimer)}s
                </div>
              )}
              {ks.counterUavActiveTimer > 0 && (
                <div className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-[10px] font-mono-num font-bold text-sky-300 flex items-center gap-1.5">
                  <Zap className="w-3 h-3" />
                  C-UAV + SPEED · {Math.ceil(ks.counterUavActiveTimer)}s
                </div>
              )}
              {ks.airstrikeIncomingTimer > 0 && (
                <div className="px-2 py-0.5 rounded bg-red-500/25 border border-red-400/60 text-[10px] font-mono-num font-bold text-red-200 flex items-center gap-1.5">
                  <Plane className="w-3 h-3" />
                  AIRSTRIKE INBOUND · {Math.ceil(ks.airstrikeIncomingTimer)}s
                </div>
              )}
            </div>
          )}

          {/* 3-Tier Killstreak Stack */}
          <div className="flex flex-col gap-1 bg-[#0b0f17]/90 border border-white/12 rounded p-1.5 min-w-[144px]">
            {[
              {
                id: 'airstrike' as const,
                kills: 7,
                label: 'Airstrike',
                ready: ks.airstrikeReady,
                active: ks.airstrikeIncomingTimer > 0,
                icon: <Plane className="w-3 h-3" />,
              },
              {
                id: 'counter_uav' as const,
                kills: 5,
                label: 'C-UAV Boost',
                ready: ks.counterUavReady,
                active: ks.counterUavActiveTimer > 0,
                icon: <Zap className="w-3 h-3" />,
              },
              {
                id: 'uav' as const,
                kills: 3,
                label: 'UAV Recon',
                ready: ks.uavReady,
                active: ks.uavActiveTimer > 0,
                icon: <Radio className="w-3 h-3" />,
              },
            ].map((tier) => {
              const progressPct = tier.ready
                ? 100
                : Math.max(0, Math.min(100, (hud.localStreak / tier.kills) * 100));
              const isNext = ks.nextReadyId === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  tabIndex={-1}
                  disabled={!tier.ready}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (tier.ready) onTriggerKillstreak?.();
                  }}
                  className={`relative overflow-hidden rounded px-2 py-1 text-left border transition-colors ${
                    isNext
                      ? 'bg-amber-500/22 border-amber-400 text-amber-200 cursor-pointer'
                      : tier.ready
                      ? 'bg-amber-500/12 border-amber-400/50 text-amber-200 cursor-pointer'
                      : tier.active
                      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 cursor-default'
                      : 'bg-[#101520]/85 border-white/8 text-slate-400 cursor-default'
                  }`}
                >
                  <div
                    className={`absolute inset-y-0 left-0 pointer-events-none ${
                      tier.ready ? 'bg-amber-400/20' : 'bg-white/[0.06]'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                  <div className="relative flex items-center justify-between gap-2 text-[10px] font-mono-num">
                    <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider">
                      {tier.icon}
                      {tier.label}
                    </span>
                    <span className={tier.ready ? 'text-amber-300 font-extrabold' : 'text-slate-500'}>
                      {tier.ready ? 'READY' : `${Math.min(hud.localStreak, tier.kills)}/${tier.kills}`}
                    </span>
                  </div>
                </button>
              );
            })}

            <div className="flex items-center justify-between px-1 pt-0.5 text-[9px] font-mono-num text-slate-400">
              <span>STREAK: {hud.localStreak}</span>
              <span className={ks.nextReadyId ? 'text-amber-300 font-bold' : ''}>
                {device === 'kbm' ? '[4] CALL' : 'D-PAD →'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* KILLCAM / DEATH CAM OVERLAY */}
      {!hud.alive && !hud.matchOver && (
        <>
          {hud.deathCam ? (
            <div className="fixed inset-0 pointer-events-none flex flex-col justify-between" data-testid="hud-killcam">
              {/* Top letterbox bar */}
              <div className="w-full h-14 bg-[#06080d]/92 border-b border-red-500/35 flex items-center justify-between px-6">
                <div className="flex items-center gap-3">
                  <span className="px-2 py-0.5 rounded bg-red-600 text-white font-display text-xs font-bold uppercase tracking-[0.2em]">
                    KILLCAM
                  </span>
                  <span className="text-xs font-mono-num text-slate-300">
                    Tracking Eliminator · {hud.deathCam.distanceM}m
                  </span>
                </div>
                <div className="font-mono-num text-xs text-amber-300 font-bold">
                  {hud.modeId === 'snd'
                    ? 'Spectating until next round'
                    : `RESPAWN IN ${hud.respawnTimer.toFixed(1)}s`}
                </div>
              </div>

              {/* Bottom killer card bar */}
              <div className="w-full bg-[#06080d]/94 border-t border-red-500/35 px-6 py-3.5 flex flex-wrap items-center justify-center gap-6">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-1.5 h-10 rounded-sm ${
                      hud.deathCam.killerTeam === 'alpha' ? 'bg-sky-400' : 'bg-orange-400'
                    }`}
                  />
                  <div>
                    <div className="text-[10px] font-mono-num uppercase tracking-widest text-slate-400">
                      Eliminated By
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-display text-2xl font-bold uppercase tracking-wider leading-none ${
                          hud.deathCam.killerTeam === 'alpha' ? 'text-sky-300' : 'text-orange-300'
                        }`}
                      >
                        {hud.deathCam.killerName}
                      </span>
                      {hud.deathCam.headshot && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-mono-num font-bold text-amber-300">
                          HEADSHOT
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="h-8 w-px bg-white/10 hidden sm:block" />

                <div className="font-mono-num">
                  <div className="text-[10px] uppercase text-slate-400">Weapon</div>
                  <div className="text-sm font-bold text-white">{hud.deathCam.weaponName}</div>
                </div>

                <div className="h-8 w-px bg-white/10 hidden sm:block" />

                <div className="min-w-[140px]">
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400 mb-1">
                    <span>KILLER HP</span>
                    <span className="text-white font-bold">
                      {hud.deathCam.killerHealth} / {hud.deathCam.killerMaxHealth}
                    </span>
                  </div>
                  <div className="h-2 bg-white/10 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-red-400"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(
                            100,
                            (hud.deathCam.killerHealth / Math.max(1, hud.deathCam.killerMaxHealth)) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="fixed bottom-28 left-1/2 -translate-x-1/2 px-5 py-2.5 bg-[#0b0e14]/92 border border-red-500/40 rounded text-center">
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
        </>
      )}

      {/* CENTER-LOWER: Interactive Prompts (Pointer Lock / S&D Bomb Hold / Inspect / Reload) */}
      <div className="fixed bottom-28 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
        {hud.isInspecting && hud.alive && !isPaused && !hud.matchOver && (
          <div
            data-testid="hud-inspect-badge"
            className="px-3.5 py-1 bg-[#0b0f17]/92 border border-amber-400/45 rounded flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-wider text-amber-200"
          >
            <Eye className="w-3.5 h-3.5 text-amber-400" />
            <span>Inspecting {hud.weaponName}</span>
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
          <div className="px-4 py-1.5 bg-[#0b0e14]/92 border border-white/15 rounded flex flex-col items-center gap-1">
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
          <div className="px-3 py-1 bg-[#0b0e14]/88 border border-amber-400/45 rounded flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
            <InputGlyph action="reload" device={device} layout={layout} />
            <span>Reload</span>
          </div>
        )}

        {!hud.pointerLocked &&
          hud.alive &&
          !isPaused &&
          !hud.matchOver &&
          device === 'kbm' &&
          !showTouchControls && (
            <button
              type="button"
              onClick={onRequestLock}
              className="hidden sm:flex pointer-events-auto px-4 py-1.5 bg-[#0b0e14]/92 hover:bg-[#171d2a] border border-amber-400/40 rounded text-xs text-amber-200 cursor-pointer items-center gap-2"
            >
              <span>Click arena to lock mouse aim</span>
              <span className="text-slate-500">·</span>
              <InputGlyph action="pause" device={device} layout={layout} />
              <span>Pause</span>
            </button>
          )}
      </div>

      {/* BOTTOM-LEFT: Health Bar with Trailing Damage Ghost & Personal K/D (scaled to maxHealth) */}
      <div
        className={`fixed ${
          showTouchControls
            ? 'bottom-3 left-1/2 -translate-x-1/2 scale-90 origin-bottom'
            : 'bottom-3 left-3 sm:bottom-5 sm:left-5'
        } flex flex-col gap-1 sm:gap-1.5 min-w-[146px] sm:min-w-[224px] bg-[#0b0f17]/92 border border-white/12 shadow-lg rounded px-2.5 sm:px-3.5 py-2 sm:py-2.5`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-1 sm:gap-1.5">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400">HP</span>
            <span
              className={`font-mono-num text-2xl sm:text-3xl font-bold leading-none ${
                isCriticalHp ? 'text-red-400' : 'text-white'
              }`}
              data-testid="hud-health"
            >
              {hud.health}
            </span>
            {maxHp !== 100 && (
              <span className="font-mono-num text-xs text-slate-400">/{maxHp}</span>
            )}
          </div>
          <span className="text-[11px] sm:text-xs font-mono-num text-slate-400">
            {hud.localKills}K / {hud.localDeaths}D
            {hud.localAssists > 0 ? ` / ${hud.localAssists}A` : ''}
          </span>
        </div>
        <div className="relative h-2 sm:h-2.5 bg-[#070a10] border border-white/15 rounded-sm overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-red-500/75 transition-all duration-300"
            style={{ width: `${ghostHpPct}%` }}
          />
          <div
            className={`absolute inset-y-0 left-0 transition-all duration-75 ${
              isCriticalHp ? 'bg-red-400' : 'bg-emerald-400'
            }`}
            style={{ width: `${hpPct}%` }}
          />
        </div>
      </div>

      {/* BOTTOM-RIGHT: Weapon, Ammo Counter & Lethal/Tactical Equipment */}
      {!showTouchControls && (
        <div className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 flex flex-col items-end gap-1 sm:gap-1.5 bg-[#0b0f17]/92 border border-white/12 shadow-lg rounded px-3 sm:px-4 py-2 sm:py-3">
          <div className="flex items-baseline gap-1.5 sm:gap-2">
            <span
              className={`font-mono-num text-2xl sm:text-3xl font-bold leading-none ${
                lowAmmo ? 'text-amber-400' : 'text-white'
              }`}
              data-testid="hud-ammo"
            >
              {hud.ammoInMag}
            </span>
            <span className="font-mono-num text-xs sm:text-sm text-slate-400">/ {hud.reserveAmmo}</span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold text-slate-200">
            <span className="hidden sm:inline-flex">
              <InputGlyph action="swap" device={device} layout={layout} />
            </span>
            <span className="truncate max-w-[120px] sm:max-w-none">{hud.weaponName}</span>
            <span className="hidden sm:inline text-[10px] font-mono-num text-slate-400">
              ({hud.slotIndex === 0 ? 'PRI' : 'SEC'})
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-400 pt-1.5 border-t border-white/10">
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
      )}

      {/* MOBILE / TOUCH ON-SCREEN DUAL-THUMB FPS CONTROLS */}
      {showTouchControls && onTouchInput && onTouchLook && onTouchAction && (
        <TouchControlsOverlay
          hud={hud}
          onTouchInput={onTouchInput}
          onTouchLook={onTouchLook}
          onTouchAction={onTouchAction}
        />
      )}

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

            {/* Quick Tactical Keybinds Reminder */}
            <div className="px-3 py-2 rounded bg-[#0c1018] border border-white/8 text-[11px] font-mono-num text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>[I] / Hold D-Pad ← Inspect</span>
              <span>[4] / D-Pad → Killstreak</span>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-[#0b0d10] font-display text-xl font-bold uppercase tracking-wider rounded transition-colors cursor-pointer"
              >
                Resume Match
              </button>
              {onInspectWeapon && (
                <button
                  type="button"
                  onClick={() => {
                    onResume();
                    window.setTimeout(() => onInspectWeapon(), 80);
                  }}
                  className="w-full py-2 bg-[#171d29] hover:bg-[#202838] border border-white/12 text-slate-200 text-xs font-semibold rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
                  Inspect Weapon
                </button>
              )}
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

      {/* POST-MATCH PLAY OF THE GAME / MVP LEADERBOARD MODAL */}
      {hud.matchOver && (
        <GameOverModal
          hud={hud}
          profile={profile}
          callsign={callsign}
          showPrestige={showPrestige}
          onRematch={onRestart}
          onNextMap={onNextMap}
          onOpenBarracks={onOpenBarracks}
          onExitToMenu={onExitToMenu}
        />
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Tactical Mini-Map Canvas (Map Colliders, FOV Cone, Flags, UAV Sweep)      */
/* -------------------------------------------------------------------------- */
const TacticalMinimap: React.FC<{ hud: HudSnapshot }> = ({ hud }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 160;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Dark tactical radar backdrop
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, size, size);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = 0.75;
    for (let g = 32; g < size; g += 32) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, size);
      ctx.moveTo(0, g);
      ctx.lineTo(size, g);
      ctx.stroke();
    }

    // Preserve aspect ratio cleanly for both square (Ironbox/Shipment) and rectangular maps
    const pad = 10;
    const avail = size - pad * 2;
    const spanX = Math.max(1, hud.mapBounds.maxX - hud.mapBounds.minX);
    const spanZ = Math.max(1, hud.mapBounds.maxZ - hud.mapBounds.minZ);
    const scale = avail / Math.max(spanX, spanZ);
    const drawW = spanX * scale;
    const drawH = spanZ * scale;
    const offX = pad + (avail - drawW) * 0.5;
    const offZ = pad + (avail - drawH) * 0.5;

    const toX = (wx: number) => offX + (wx - hud.mapBounds.minX) * scale;
    const toY = (wz: number) => offZ + (wz - hud.mapBounds.minZ) * scale;

    // Playable arena perimeter box
    ctx.fillStyle = 'rgba(20, 29, 44, 0.55)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    ctx.fillRect(offX, offZ, drawW, drawH);
    ctx.strokeRect(offX, offZ, drawW, drawH);

    // Render actual map container / building / wall footprints from layout.colliders
    if (hud.mapColliders && hud.mapColliders.length > 0) {
      for (const c of hud.mapColliders) {
        const cx = toX(c.x);
        const cy = toY(c.z);
        const rw = Math.max(2, c.w * scale);
        const rd = Math.max(2, c.d * scale);

        let fill = 'rgba(100, 116, 139, 0.56)';
        let stroke = 'rgba(203, 213, 225, 0.34)';
        if (c.material === 'container_red') {
          fill = 'rgba(185, 58, 42, 0.58)';
          stroke = 'rgba(248, 113, 113, 0.45)';
        } else if (c.material === 'container_blue') {
          fill = 'rgba(37, 99, 175, 0.58)';
          stroke = 'rgba(96, 165, 250, 0.45)';
        } else if (c.material === 'container_olive') {
          fill = 'rgba(77, 108, 62, 0.58)';
          stroke = 'rgba(163, 210, 132, 0.42)';
        } else if (c.material === 'container_yellow') {
          fill = 'rgba(180, 122, 18, 0.58)';
          stroke = 'rgba(251, 191, 36, 0.48)';
        } else if (c.material === 'wood' || c.material === 'crate') {
          fill = 'rgba(146, 108, 62, 0.5)';
          stroke = 'rgba(214, 180, 130, 0.34)';
        } else if (c.material === 'metal') {
          fill = 'rgba(71, 85, 105, 0.64)';
          stroke = 'rgba(148, 163, 184, 0.44)';
        } else if (c.material === 'sandstone' || c.material === 'stucco') {
          fill = 'rgba(161, 132, 88, 0.48)';
          stroke = 'rgba(217, 194, 145, 0.32)';
        } else if (c.material === 'snow') {
          fill = 'rgba(186, 206, 224, 0.45)';
          stroke = 'rgba(226, 232, 240, 0.35)';
        }

        ctx.save();
        ctx.translate(cx, cy);
        if (c.rotY) ctx.rotate(-c.rotY);
        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.75;
        ctx.fillRect(-rw * 0.5, -rd * 0.5, rw, rd);
        ctx.strokeRect(-rw * 0.5, -rd * 0.5, rw, rd);
        ctx.restore();
      }
    }

    // Active UAV radar sweep pulse
    const uavActive = (hud.killstreaks?.uavActiveTimer ?? 0) > 0;
    if (uavActive) {
      const now = performance.now() * 0.001;
      const sweepPhase = (now * 0.55) % 1;
      const sweepX = offX + sweepPhase * drawW;
      const grad = ctx.createLinearGradient(sweepX - 24, 0, sweepX, 0);
      grad.addColorStop(0, 'rgba(52, 211, 153, 0)');
      grad.addColorStop(1, 'rgba(52, 211, 153, 0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(Math.max(offX, sweepX - 24), offZ, Math.min(24, sweepX - offX), drawH);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sweepX, offZ);
      ctx.lineTo(sweepX, offZ + drawH);
      ctx.stroke();
    }

    // Objective Icons: Domination A/B/C Flags, Hardpoint Zones, S&D Bomb Sites
    for (const z of hud.zones) {
      if (!z.active) continue;
      const zx = toX(z.x);
      const zy = toY(z.z);
      const col =
        z.owner === 'alpha' ? '#38bdf8' : z.owner === 'bravo' ? '#fb923c' : '#f59e0b';

      // Zone ring
      ctx.beginPath();
      ctx.arc(zx, zy, 8, 0, Math.PI * 2);
      ctx.fillStyle =
        z.owner === 'alpha'
          ? 'rgba(56, 189, 248, 0.24)'
          : z.owner === 'bravo'
          ? 'rgba(251, 146, 60, 0.24)'
          : 'rgba(245, 158, 11, 0.24)';
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Flag / Objective Label
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(z.id.replace('HP', ''), zx, zy + 0.5);
    }

    // S&D planted bomb marker
    if (hud.modeId === 'snd' && hud.bomb.status === 'planted' && hud.bomb.plantPos) {
      const bx = toX(hud.bomb.plantPos.x);
      const by = toY(hud.bomb.plantPos.z);
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Player FOV cone (drawn beneath blips)
    const localBlip = hud.minimapBlips.find((b) => b.isLocal && b.alive);
    if (localBlip) {
      const lx = toX(localBlip.x);
      const ly = toY(localBlip.z);
      // Camera yaw = 0 faces -Z (up on radar = -Math.PI/2 in canvas coords); yaw+ turns left (CCW)
      const lookAngle = -Math.PI / 2 - localBlip.yaw;
      const halfCone = 0.54; // ~62 deg total cone
      const coneLen = 28;
      const coneGrad = ctx.createRadialGradient(lx, ly, 2, lx, ly, coneLen);
      coneGrad.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
      coneGrad.addColorStop(1, 'rgba(251, 191, 36, 0.02)');
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.arc(lx, ly, coneLen, lookAngle - halfCone, lookAngle + halfCone);
      ctx.closePath();
      ctx.fillStyle = coneGrad;
      ctx.fill();
    }

    // Operator blips (teammates, live-firing / UAV-revealed enemies, and local player arrow)
    for (const b of hud.minimapBlips) {
      if (!b.alive) continue;
      const bx = toX(b.x);
      const by = toY(b.z);

      if (b.isLocal) {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-b.yaw);
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4.5, 4.5);
        ctx.lineTo(0, 2);
        ctx.lineTo(-4.5, 4.5);
        ctx.closePath();
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
        ctx.strokeStyle = '#090d14';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const isFriendly = b.team === hud.localTeam;
      if (!isFriendly && !b.isFiring && !uavActive) continue;

      if (!isFriendly && b.isFiring) {
        ctx.beginPath();
        ctx.arc(bx, by, 6.2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(bx, by, isFriendly ? 3.2 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isFriendly ? '#38bdf8' : '#ef4444';
      ctx.fill();
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    ctx.restore();
  }, [hud]);

  const uavActive = (hud.killstreaks?.uavActiveTimer ?? 0) > 0;

  return (
    <div
      className={`w-24 h-24 sm:w-40 sm:h-40 bg-[#090d14]/92 rounded border ${
        uavActive ? 'border-emerald-400/60' : 'border-white/14'
      } shadow-lg relative overflow-hidden`}
      data-testid="hud-minimap"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="absolute bottom-1 inset-x-1 sm:inset-x-1.5 flex items-center justify-between text-[8px] sm:text-[9px] font-mono-num pointer-events-none">
        <span className="text-slate-300 bg-[#090d14]/80 px-1 rounded truncate max-w-[74px] sm:max-w-[104px]">
          {hud.mapName}
        </span>
        {uavActive && (
          <span className="text-emerald-300 font-bold bg-[#090d14]/85 px-1 rounded">UAV</span>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Bespoke SVG Medal Emblems                                                 */
/* -------------------------------------------------------------------------- */
const MedalEmblemSvg: React.FC<{ medal: MedalId }> = ({ medal }) => {
  const palette: Record<MedalId, { outer: string; inner: string; accent: string }> = {
    headshot: { outer: '#f59e0b', inner: '#78350f', accent: '#fef08a' },
    double_kill: { outer: '#38bdf8', inner: '#0c4a6e', accent: '#bae6fd' },
    triple_kill: { outer: '#a855f7', inner: '#4c1d95', accent: '#e9d5ff' },
    bloodthirsty: { outer: '#ef4444', inner: '#7f1d1d', accent: '#fecaca' },
    one_shot: { outer: '#f97316', inner: '#7c2d12', accent: '#fed7aa' },
    longshot: { outer: '#10b981', inner: '#064e3b', accent: '#a7f3d0' },
    revenge: { outer: '#f43f5e', inner: '#881337', accent: '#fecdd3' },
  };
  const c = palette[medal];

  return (
    <svg viewBox="0 0 44 44" className="w-10 h-10 shrink-0" aria-hidden="true">
      {/* Hexagonal tactical medal frame */}
      <polygon
        points="22,2 40,12 40,32 22,42 4,32 4,12"
        fill={c.inner}
        stroke={c.outer}
        strokeWidth="2.2"
      />
      <polygon
        points="22,6 36,14 36,30 22,38 8,30 8,14"
        fill="none"
        stroke={c.accent}
        strokeWidth="0.9"
        strokeOpacity="0.6"
      />
      {medal === 'headshot' && (
        <g stroke={c.accent} strokeWidth="1.8" fill="none">
          <circle cx="22" cy="22" r="8" />
          <line x1="22" y1="10" x2="22" y2="16" />
          <line x1="22" y1="28" x2="22" y2="34" />
          <line x1="10" y1="22" x2="16" y2="22" />
          <line x1="28" y1="22" x2="34" y2="22" />
          <circle cx="22" cy="22" r="2.2" fill={c.outer} stroke="none" />
        </g>
      )}
      {medal === 'double_kill' && (
        <text x="22" y="27" textAnchor="middle" fill={c.accent} fontSize="14" fontWeight="900" fontFamily="monospace">
          2×
        </text>
      )}
      {medal === 'triple_kill' && (
        <text x="22" y="27" textAnchor="middle" fill={c.accent} fontSize="14" fontWeight="900" fontFamily="monospace">
          3×
        </text>
      )}
      {medal === 'bloodthirsty' && (
        <g fill={c.accent}>
          <path d="M22 11 C26 17 29 20 29 25 A7 7 0 0 1 15 25 C15 20 18 17 22 11 Z" />
          <text x="22" y="28" textAnchor="middle" fill={c.inner} fontSize="9" fontWeight="900" fontFamily="monospace">
            5
          </text>
        </g>
      )}
      {medal === 'one_shot' && (
        <g fill="none" stroke={c.accent} strokeWidth="2">
          <path d="M13 28 L31 16" strokeLinecap="round" />
          <circle cx="22" cy="22" r="4" fill={c.outer} stroke="none" />
        </g>
      )}
      {medal === 'longshot' && (
        <g stroke={c.accent} strokeWidth="1.8" fill="none">
          <line x1="11" y1="22" x2="33" y2="22" />
          <line x1="22" y1="14" x2="22" y2="30" />
          <polyline points="15,18 11,22 15,26" />
          <polyline points="29,18 33,22 29,26" />
        </g>
      )}
      {medal === 'revenge' && (
        <g stroke={c.accent} strokeWidth="2.1" fill="none" strokeLinecap="round">
          <path d="M14 15 L30 29" />
          <path d="M30 15 L14 29" />
          <circle cx="22" cy="22" r="9.5" strokeWidth="1.3" strokeOpacity="0.65" />
        </g>
      )}
    </svg>
  );
};

/* -------------------------------------------------------------------------- */
/*  Mobile / Touch Dual-Thumb FPS Controls                                    */
/* -------------------------------------------------------------------------- */
const TouchControlsOverlay: React.FC<{
  hud: HudSnapshot;
  onTouchInput: (patch: Partial<TouchControlState>) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchAction: (action: TouchActionName) => void;
}> = ({ hud, onTouchInput, onTouchLook, onTouchAction }) => {
  const [stickOffset, setStickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [adsActive, setAdsActive] = useState(false);
  const [fireActive, setFireActive] = useState(false);

  const stickPtrId = useRef<number | null>(null);
  const stickOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPtrId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    return () => {
      onTouchInput({ moveX: 0, moveY: 0, sprint: false, fire: false, ads: false });
    };
  }, [onTouchInput]);

  const maxRadius = 46;

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPtrId.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    stickPtrId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    stickOrigin.current = {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
    };
    updateStick(e.clientX, e.clientY);
  };

  const updateStick = (cx: number, cy: number) => {
    let dx = cx - stickOrigin.current.x;
    let dy = cy - stickOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setStickOffset({ x: dx, y: dy });
    const nx = dx / maxRadius;
    const ny = -dy / maxRadius; // upward = forward (+1)
    const sprint = ny > 0.82 && Math.abs(nx) < 0.55;
    onTouchInput({ moveX: nx, moveY: ny, sprint });
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPtrId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPtrId.current !== e.pointerId) return;
    e.stopPropagation();
    stickPtrId.current = null;
    setStickOffset({ x: 0, y: 0 });
    onTouchInput({ moveX: 0, moveY: 0, sprint: false });
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPtrId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPtrId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPtrId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    onTouchLook(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPtrId.current !== e.pointerId) return;
    lookPtrId.current = null;
  };

  const ksReady = Boolean(hud.killstreaks?.nextReadyId);

  return (
    <div
      className="fixed inset-0 pointer-events-none select-none touch-none"
      data-testid="touch-fps-controls"
    >
      {/* Right-half invisible smooth look drag pad */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="fixed top-20 bottom-4 left-[44%] right-0 pointer-events-auto touch-none"
        aria-label="Look Area"
      />

      {/* Left Virtual Movement Joystick */}
      <div
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="fixed bottom-8 left-6 w-32 h-32 rounded-full bg-white/[0.08] border-2 border-white/25 pointer-events-auto touch-none flex items-center justify-center"
        aria-label="Move Joystick"
      >
        <div
          className="w-12 h-12 rounded-full bg-amber-400/75 border-2 border-white/80 shadow-lg"
          style={{
            transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
          }}
        />
        <span className="absolute -top-5 text-[9px] font-mono-num uppercase tracking-wider text-white/60">
          Move / Push Up Sprint
        </span>
      </div>

      {/* Right-side Dedicated Action Buttons */}
      <div className="fixed bottom-6 right-5 flex flex-col items-end gap-2.5 pointer-events-none">
        {/* Compact ammo readout above touch buttons */}
        <div className="px-2.5 py-1 rounded bg-[#0b0f17]/88 border border-white/15 font-mono-num text-xs text-white flex items-center gap-2">
          <span className="font-bold text-amber-300">{hud.ammoInMag}</span>
          <span className="text-slate-400">/ {hud.reserveAmmo}</span>
          <span className="text-[10px] text-slate-300 truncate max-w-[90px]">{hud.weaponName}</span>
        </div>

        {/* Upper Utility Row: Killstreak, Swap, Reload */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {ksReady && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchAction('killstreak');
              }}
              className="w-12 h-12 rounded-full bg-amber-500/85 border-2 border-amber-200 text-[#0b0d10] font-display text-[10px] font-extrabold uppercase flex items-center justify-center shadow-lg"
            >
              STREAK
            </button>
          )}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchAction('swap');
            }}
            className="w-12 h-12 rounded-full bg-[#0d121c]/80 border border-white/25 text-slate-100 font-mono-num text-[10px] font-bold uppercase flex items-center justify-center"
          >
            SWAP
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchAction('reload');
            }}
            className="w-12 h-12 rounded-full bg-[#0d121c]/80 border border-white/25 text-amber-300 font-mono-num text-[10px] font-bold uppercase flex items-center justify-center"
          >
            RLD
          </button>
        </div>

        {/* Lower Combat Cluster: ADS, Crouch/Slide, Jump, FIRE */}
        <div className="flex items-end gap-2.5 pointer-events-auto">
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                const next = !adsActive;
                setAdsActive(next);
                onTouchInput({ ads: next });
              }}
              className={`w-14 h-14 rounded-full border-2 font-mono-num text-[11px] font-bold uppercase flex flex-col items-center justify-center ${
                adsActive
                  ? 'bg-amber-500/45 border-amber-300 text-amber-100'
                  : 'bg-[#0d121c]/78 border-white/25 text-white'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              <span className="text-[9px]">ADS</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchAction('crouch');
              }}
              className="w-14 h-12 rounded-full bg-[#0d121c]/78 border border-white/25 text-slate-100 font-mono-num text-[10px] font-bold uppercase flex items-center justify-center"
            >
              SLIDE
            </button>
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchAction('jump');
              }}
              className="w-14 h-12 rounded-full bg-[#0d121c]/78 border border-white/25 text-slate-100 font-mono-num text-[10px] font-bold uppercase flex items-center justify-center"
            >
              JUMP
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setFireActive(true);
                onTouchInput({ fire: true });
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                setFireActive(false);
                onTouchInput({ fire: false });
              }}
              onPointerCancel={() => {
                setFireActive(false);
                onTouchInput({ fire: false });
              }}
              className={`w-20 h-20 rounded-full border-2 font-display text-lg font-extrabold uppercase tracking-wider flex items-center justify-center shadow-xl ${
                fireActive
                  ? 'bg-red-500/90 border-red-200 text-white scale-95'
                  : 'bg-amber-500/75 border-amber-200/90 text-[#0b0d10]'
              }`}
            >
              FIRE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Live Tab / Gamepad Scoreboard Table                                       */
/* -------------------------------------------------------------------------- */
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
