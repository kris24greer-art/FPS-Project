import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Crosshair,
  Eye,
  FileText,
  Pause,
  Plane,
  Radio,
  RotateCcw,
  Settings,
  ShieldAlert,
  Skull,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  getUpgradedWeaponVisual,
  loadWeaponAdsCutout,
  ProcessedAdsCutout,
} from '../assets/visualRegistry';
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
import { DEFAULT_KEYBINDS, formatKeyCode } from '../utils/storage';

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
  onRetryCampaign?: () => void;
  onNextCampaignMission?: () => void;
  onOpenCampaignDossier?: () => void;
  onOpenSettings: () => void;
  onOpenSightAlignment?: () => void;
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
  onRetryCampaign,
  onNextCampaignMission,
  onOpenCampaignDossier,
  onOpenSettings,
  onOpenSightAlignment,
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
  const [adsCutoutState, setAdsCutoutState] = useState<{
    weaponId: string;
    cutout: ProcessedAdsCutout;
  } | null>(null);

  const upgradedWeaponDef = getUpgradedWeaponVisual(hud.weaponId);

  useEffect(() => {
    if (!upgradedWeaponDef || upgradedWeaponDef.glbUrl) {
      setAdsCutoutState(null);
      return;
    }
    let cancelled = false;
    void loadWeaponAdsCutout(upgradedWeaponDef.weaponId).then((cutout) => {
      if (cancelled || !cutout) return;
      setAdsCutoutState({ weaponId: upgradedWeaponDef.weaponId, cutout });
    });
    return () => {
      cancelled = true;
    };
  }, [upgradedWeaponDef]);

  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    const update = () => setIsTouchDevice(detectTouchDevice());
    update();
    mq?.addEventListener?.('change', update);
    return () => mq?.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    if (hud.health >= ghostHealth) {
      setGhostHealth(hud.health);
      return;
    }
    const timer = window.setTimeout(() => setGhostHealth(hud.health), 420);
    return () => window.clearTimeout(timer);
  }, [hud.health, ghostHealth]);

  const keybinds = settings.keybinds ?? DEFAULT_KEYBINDS;

  useEffect(() => {
    const scoreCode = keybinds.scoreboard || 'Tab';
    const down = (e: KeyboardEvent) => {
      if (e.code === scoreCode) {
        e.preventDefault();
        setShowScoreboard(true);
      } else if (e.code === 'KeyM' && !isPaused && scoreCode !== 'KeyM') {
        onToggleMute();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === scoreCode) setShowScoreboard(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [isPaused, onToggleMute, keybinds.scoreboard]);

  const modeDef = GAME_MODE_MAP[hud.modeId];
  const campaign = hud.campaign;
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
  const campaignProgressPct =
    campaign && campaign.targetCount > 0
      ? Math.max(0, Math.min(100, (campaign.currentCount / campaign.targetCount) * 100))
      : 0;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Critical low-HP peripheral vignette */}
      {isCriticalHp && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, transparent 52%, rgba(184, 58, 45, 0.5) 100%)',
          }}
        />
      )}

      {/* Flashbang whiteout */}
      {hud.flashAlpha > 0.02 && (
        <div
          className="fixed inset-0 bg-[#e8e4da] pointer-events-none"
          style={{ opacity: Math.min(0.95, hud.flashAlpha) }}
        />
      )}

      {/* Hyper-realistic ADS POV cutout for the 3 upgraded SMGs (KRISS Vector G2, HK UMP-9, QCW-05) */}
      {hud.alive &&
        !isPaused &&
        !hud.matchOver &&
        upgradedWeaponDef &&
        (hud.activeOptic === 'iron' ||
          (upgradedWeaponDef.hasIntegratedHoloAds && hud.activeOptic === 'holo')) &&
        hud.adsFactor > 0.14 &&
        adsCutoutState &&
        adsCutoutState.weaponId === upgradedWeaponDef.weaponId && (() => {
          const t = Math.max(0, Math.min(1, (hud.adsFactor - 0.14) / 0.62));
          const ease = t * t * (3 - 2 * t);
          const shiftY = (0.5 - adsCutoutState.cutout.sightNormY) * 100;
          const slideX = (1 - ease) * 6;
          const slideY = (1 - ease) * 10;
          const scale = (0.94 + ease * 0.14) * upgradedWeaponDef.adsDisplayScale;
          return (
            <div
              data-testid="upgraded-ads-overlay"
              className="fixed inset-0 pointer-events-none flex items-center justify-center overflow-hidden"
              style={{ opacity: ease }}
            >
              {/* Subtle edge focus vignette without backdrop-filter */}
              <div
                className="fixed inset-0 pointer-events-none"
                style={{
                  background:
                    'radial-gradient(circle at 50% 50%, transparent 48%, rgba(6, 8, 7, 0.42) 100%)',
                }}
              />
              <img
                src={adsCutoutState.cutout.dataUrl}
                alt={`${upgradedWeaponDef.referenceName} ADS`}
                className="w-full h-full object-contain pointer-events-none select-none will-change-transform"
                style={{
                  transform: `translate3d(${slideX}vw, calc(${shiftY}% + ${slideY}vh), 0) scale(${scale})`,
                }}
              />
            </div>
          );
        })()}

      {/* Center Crosshair, Hitmarker, Floating Damage & Directional Damage Arc */}
      {hud.alive && !isPaused && !hud.matchOver && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          {/* Dynamic or Static Hip Crosshair — hides cleanly before ADS completes so iron sights & all 9 optics stay strictly single-dot */}
          {hud.adsFactor < 0.35 && (
            <div style={{ opacity: Math.max(0, 1 - hud.adsFactor * 3.0) }}>
              <div
                className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-[#e8e4da] shadow"
                style={{ bottom: `${effectiveSpread}px` }}
              />
              <div
                className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-[#e8e4da] shadow"
                style={{ top: `${effectiveSpread}px` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-[#e8e4da] shadow"
                style={{ right: `${effectiveSpread}px` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-[#e8e4da] shadow"
                style={{ left: `${effectiveSpread}px` }}
              />
              <div className="w-1 h-1 rounded-full bg-[#ff913f]" />
            </div>
          )}

          {/* Red Dot 1-6 and Holo 1-3 use their single crisp 3D reticle inside the rail-mounted optic window (zero duplicate 2D overlay) */}

          {hud.adsFactor > 0.72 && hud.activeOptic === 'acog' && (
            <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
              <div
                className="w-full h-full flex items-center justify-center"
                style={{
                  background:
                    'radial-gradient(circle at center, transparent 0%, transparent 33%, rgba(6,8,7,0.82) 37%, rgba(4,5,5,0.95) 55%)',
                }}
              >
                <svg viewBox="0 0 400 400" className="w-[min(76vh,76vw)] h-[min(76vh,76vw)]">
                  <circle cx="200" cy="200" r="186" fill="none" stroke="rgba(11,13,14,0.96)" strokeWidth="18" />
                  <circle cx="200" cy="200" r="176" fill="none" stroke="rgba(200,181,138,0.22)" strokeWidth="1" />
                  <line x1="46" y1="200" x2="176" y2="200" stroke="rgba(14,16,15,0.88)" strokeWidth="1.5" />
                  <line x1="224" y1="200" x2="354" y2="200" stroke="rgba(14,16,15,0.88)" strokeWidth="1.5" />
                  <line x1="200" y1="210" x2="200" y2="335" stroke="rgba(14,16,15,0.88)" strokeWidth="1.5" />
                  <line x1="189" y1="230" x2="211" y2="230" stroke="rgba(14,16,15,0.88)" strokeWidth="1.2" />
                  <line x1="192" y1="252" x2="208" y2="252" stroke="rgba(14,16,15,0.88)" strokeWidth="1.2" />
                  <line x1="194" y1="276" x2="206" y2="276" stroke="rgba(14,16,15,0.88)" strokeWidth="1.2" />
                  <polyline
                    points="192,208 200,198 208,208"
                    fill="none"
                    stroke="#b83a2d"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <text x="315" y="216" fill="rgba(200,181,138,0.5)" fontSize="9" fontFamily="monospace">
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
                  <circle cx="200" cy="200" r="190" fill="none" stroke="#050606" strokeWidth="18" />
                  <circle cx="200" cy="200" r="180" fill="none" stroke="rgba(200,181,138,0.18)" strokeWidth="1" />
                  <line x1="20" y1="200" x2="115" y2="200" stroke="#050706" strokeWidth="3.2" />
                  <line x1="285" y1="200" x2="380" y2="200" stroke="#050706" strokeWidth="3.2" />
                  <line x1="115" y1="200" x2="285" y2="200" stroke="rgba(10,12,11,0.9)" strokeWidth="1" />
                  <line x1="200" y1="20" x2="200" y2="115" stroke="#050706" strokeWidth="3.2" />
                  <line x1="200" y1="285" x2="200" y2="380" stroke="#050706" strokeWidth="3.2" />
                  <line x1="200" y1="115" x2="200" y2="285" stroke="rgba(10,12,11,0.9)" strokeWidth="1" />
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
                            stroke="rgba(10,12,11,0.92)"
                            strokeWidth="1.2"
                          />
                        );
                      })}
                      {[140, 160, 180, 220, 240, 260].map((x) => (
                        <line key={x} x1={x} y1="196" x2={x} y2="204" stroke="rgba(10,12,11,0.9)" strokeWidth="1.2" />
                      ))}
                      <text x="288" y="218" fill="rgba(200,181,138,0.5)" fontSize="9" fontFamily="monospace">
                        .50 BDC
                      </text>
                    </>
                  ) : (
                    <>
                      {[135, 155, 175, 225, 245, 265].map((pos) => (
                        <g key={pos}>
                          <line x1={pos} y1="196" x2={pos} y2="204" stroke="rgba(10,12,11,0.9)" strokeWidth="1.2" />
                          <line x1="196" y1={pos} x2="204" y2={pos} stroke="rgba(10,12,11,0.9)" strokeWidth="1.2" />
                        </g>
                      ))}
                      <text x="292" y="218" fill="rgba(200,181,138,0.5)" fontSize="9" fontFamily="monospace">
                        8.0x MIL
                      </text>
                    </>
                  )}
                  <circle cx="200" cy="200" r="2.0" fill="#b83a2d" />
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
                    'radial-gradient(circle at center, rgba(32,42,30,0.18) 0%, rgba(18,24,18,0.34) 35%, rgba(8,10,9,0.95) 40%, rgba(5,6,6,0.98) 54%)',
                }}
              >
                <svg viewBox="0 0 400 400" className="w-[min(80vh,80vw)] h-[min(80vh,80vw)]">
                  <circle cx="200" cy="200" r="188" fill="none" stroke="#080a09" strokeWidth="18" />
                  <circle cx="200" cy="200" r="178" fill="none" stroke="rgba(140,164,120,0.45)" strokeWidth="1.2" />
                  <path d="M 132 162 L 132 132 L 162 132" fill="none" stroke="rgba(200,181,138,0.75)" strokeWidth="1.6" />
                  <path d="M 238 132 L 268 132 L 268 162" fill="none" stroke="rgba(200,181,138,0.75)" strokeWidth="1.6" />
                  <path d="M 132 238 L 132 268 L 162 268" fill="none" stroke="rgba(200,181,138,0.75)" strokeWidth="1.6" />
                  <path d="M 238 268 L 268 268 L 268 238" fill="none" stroke="rgba(200,181,138,0.75)" strokeWidth="1.6" />
                  <line x1="150" y1="200" x2="188" y2="200" stroke="#6cdcc4" strokeWidth="1.4" />
                  <line x1="212" y1="200" x2="250" y2="200" stroke="#6cdcc4" strokeWidth="1.4" />
                  <line x1="200" y1="150" x2="200" y2="188" stroke="#6cdcc4" strokeWidth="1.4" />
                  <line x1="200" y1="212" x2="200" y2="250" stroke="#6cdcc4" strokeWidth="1.4" />
                  <circle cx="200" cy="200" r="2.4" fill="#ff913f" />
                  <text x="110" y="92" fill="rgba(140,164,120,0.85)" fontSize="10" fontFamily="monospace">
                    FLIR // WHITE-HOT
                  </text>
                  <text x="242" y="92" fill="rgba(201,138,44,0.85)" fontSize="10" fontFamily="monospace">
                    THERMAL 4.0x
                  </text>
                </svg>
              </div>
            </div>
          )}

          {/* Sprint-Slide Posture Indicator */}
          {hud.isSliding && (
            <div className="fixed bottom-24 left-1/2 -translate-x-1/2 pointer-events-none">
              <div className="px-3 py-0.5 rounded bg-[#141716]/90 border border-[#ff913f]/55 text-[#c8b58a] font-display text-[11px] font-bold tracking-[0.22em] uppercase shadow-lg">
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
                  stroke={hud.hitMarker === 'kill' ? '#b83a2d' : '#ff913f'}
                  strokeWidth="1.2"
                  strokeOpacity="0.7"
                />
              )}
              <g
                stroke={
                  hud.hitMarker === 'kill'
                    ? '#d46255'
                    : hud.hitMarker === 'headshot'
                    ? '#ff913f'
                    : '#e8e4da'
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
                    ? 'text-base text-[#d46255]'
                    : dmg.headshot
                    ? 'text-sm text-[#ff913f]'
                    : 'text-xs text-[#e8e4da]'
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
                  stroke="#b83a2d"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          )}
        </div>
      )}

      {/* LIVE XP FEED */}
      {!isPaused && !hud.matchOver && hud.xpFeed && hud.xpFeed.length > 0 && (
        <div
          aria-live="polite"
          className="fixed left-[58%] top-[44%] flex flex-col items-start gap-1.5 pointer-events-none"
        >
          {hud.xpFeed.slice(-5).map((item) => {
            const accentClass =
              item.accent === 'emerald'
                ? 'text-[#6cdcc4] border-[#5a6b4c]'
                : item.accent === 'sky'
                ? 'text-[#c8b58a] border-[#c8b58a]/60'
                : item.accent === 'rose'
                ? 'text-[#d46255] border-[#b83a2d]'
                : 'text-[#ff913f] border-[#ff913f]';
            return (
              <div
                key={item.id}
                className={`xp-pop-in flex items-center gap-2 px-2.5 py-1 rounded bg-[#0b0d0e]/92 border-l-2 ${accentClass} shadow-md`}
              >
                <span className="font-mono-num text-xs font-bold">+{item.amount}</span>
                <span className="font-display text-xs font-bold uppercase tracking-wider text-[#e8e4da]">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* TOP-LEFT: Tactical Radar Minimap + Campaign Mission Objective Tracker */}
      <div className="fixed top-3 left-3 sm:top-4 sm:left-4 flex flex-col gap-2 max-w-[230px] sm:max-w-[264px]">
        <TacticalMinimap hud={hud} />
        {hud.fieldOrder&&!showTouchControls&&<div className="order-strip">
          <strong>FIELD ORDER <span>+{hud.fieldOrder.xp} XP</span></strong>
          {hud.fieldOrder.label} · {hud.fieldOrder.count}/{hud.fieldOrder.target}
          <progress value={hud.fieldOrder.count} max={hud.fieldOrder.target}/>
        </div>}

        {/* Campaign Mission Objective Tracker & Boss HP Bar */}
        {campaign && !hud.matchOver && (
          <div
            data-testid="hud-campaign-tracker"
            className="bg-[#0b0d0e]/92 border border-[rgba(214,205,184,0.18)] border-l-2 border-l-[#ff913f] rounded px-3 py-2 shadow-lg flex flex-col gap-1.5"
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num uppercase">
              <span className="font-bold text-[#ff913f] tracking-wider">
                {campaign.stageLabel === campaign.missionCode
                  ? `MISSION ${campaign.missionCode}`
                  : `${campaign.missionCode} · ${campaign.stageLabel}`}
              </span>
              {campaign.timerSec !== null && (
                <span
                  className={`font-bold ${
                    campaign.timerSec <= 20 ? 'text-[#d46255]' : 'text-[#c8b58a]'
                  }`}
                >
                  {formatClock(campaign.timerSec)}
                </span>
              )}
            </div>

            <div className="text-xs font-semibold text-[#e8e4da] leading-snug">
              {campaign.objectiveText}
            </div>

            {campaign.targetCount > 0 && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[10px] font-mono-num text-[#8e948f]">
                  <span>PROGRESS</span>
                  <span className="text-[#e8e4da] font-bold">
                    {campaign.currentCount} / {campaign.targetCount}
                  </span>
                </div>
                <div className="h-1.5 bg-[#1a1e1b] border border-[rgba(214,205,184,0.12)] rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-[#ff913f] transition-all duration-150"
                    style={{ width: `${campaignProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Boss Health Bar (M07 HVT Commander / M10 Heavy Juggernaut) */}
            {campaign.bossName && campaign.bossMaxHp > 0 && (
              <div
                data-testid="hud-boss-bar"
                className="pt-1.5 mt-0.5 border-t border-[rgba(214,205,184,0.12)] flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
                  <span className="font-bold uppercase text-[#d46255] flex items-center gap-1 truncate">
                    <Skull className="w-3 h-3 shrink-0" />
                    {campaign.bossName}
                  </span>
                  <span className="text-[#e8e4da] font-bold shrink-0">
                    {Math.max(0, Math.ceil(campaign.bossHp))}/{campaign.bossMaxHp}
                  </span>
                </div>
                <div className="h-2 bg-[#141716] border border-[#b83a2d]/50 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-[#b83a2d] transition-all duration-100"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (campaign.bossHp / campaign.bossMaxHp) * 100),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* TOP-CENTER: Scoreboard Strip / Campaign Header, Radio Briefing Banner, Medals & Toasts */}
      <div className="fixed top-2.5 sm:top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 sm:gap-1.5 max-w-[92vw]">
        {campaign ? (
          <div className="bg-[#0b0d0e]/92 border border-[rgba(214,205,184,0.16)] shadow-lg flex items-center gap-3 px-4 py-1.5 rounded">
            <span className="font-mono-num text-[11px] font-bold uppercase tracking-widest text-[#ff913f]">
              {campaign.missionCode}
            </span>
            <span className="font-display text-sm sm:text-base font-bold uppercase tracking-wider text-[#e8e4da] truncate max-w-[180px] sm:max-w-none">
              {campaign.missionTitle}
            </span>
            <span className="text-[rgba(214,205,184,0.2)]">|</span>
            <span className="font-mono-num text-xs sm:text-sm font-bold text-[#c8b58a]">
              {formatClock(campaign.timerSec ?? hud.timeRemainingSec)}
            </span>
          </div>
        ) : (
          <div className="score-strip bg-[#0b0d0e]/92 border border-[rgba(214,205,184,0.16)] shadow-lg flex items-center gap-2 sm:gap-4 px-2.5 sm:px-5 py-1 sm:py-2 rounded">
            <div className="flex items-baseline gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-[11px] font-bold text-[#6cdcc4] uppercase">
                <span className="sm:hidden">A</span>
                <span className="hidden sm:inline">Alpha</span>
              </span>
              <span
                className="font-mono-num text-lg sm:text-2xl font-bold text-[#e8e4da]"
                data-testid="hud-alpha-score"
              >
                {hud.alphaScore}
              </span>
            </div>

            <div className="flex flex-col items-center px-2 sm:px-3 border-x border-[rgba(214,205,184,0.14)]">
              <span className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-[#ff913f] whitespace-nowrap">
                {modeDef?.shortName}
                {hud.modeId === 'snd' ? ` · R${hud.roundNumber}` : ''}
              </span>
              <span className="font-mono-num text-xs sm:text-base font-bold text-[#e8e4da]">
                {hud.modeId === 'snd' && hud.bomb.status === 'planted'
                  ? `BOMB ${Math.ceil(hud.bomb.timer)}s`
                  : formatClock(hud.timeRemainingSec)}
              </span>
            </div>

            <div className="flex items-baseline gap-1 sm:gap-2">
              <span
                className="font-mono-num text-lg sm:text-2xl font-bold text-[#e8e4da]"
                data-testid="hud-bravo-score"
              >
                {hud.bravoScore}
              </span>
              <span className="text-[10px] sm:text-[11px] font-bold text-[#d46255] uppercase">
                <span className="sm:hidden">B</span>
                <span className="hidden sm:inline">Bravo</span>
              </span>
            </div>
          </div>
        )}

        {/* Custom Match Rule Chips (Hardcore / Tactical / Headshots Only) */}
        {!campaign && (hud.healthPreset !== 100 || hud.headshotsOnly) && (
          <div className="flex items-center gap-1 sm:gap-1.5">
            {hud.healthPreset !== 100 && (
              <span className="whitespace-nowrap px-1.5 sm:px-2 py-0.5 rounded bg-[#0b0d0e]/92 border border-[#b83a2d]/50 text-[9px] sm:text-[10px] font-mono-num font-bold uppercase tracking-wider text-[#d46255]">
                {hud.healthPreset === 30 ? 'HC 30 HP' : 'TAC 150 HP'}
              </span>
            )}
            {hud.headshotsOnly && (
              <span className="whitespace-nowrap px-1.5 sm:px-2 py-0.5 rounded bg-[#0b0d0e]/92 border border-[#ff913f]/50 text-[9px] sm:text-[10px] font-mono-num font-bold uppercase tracking-wider text-[#c8b58a]">
                <span className="sm:hidden">HS ONLY</span>
                <span className="hidden sm:inline">HEADSHOTS ONLY</span>
              </span>
            )}
          </div>
        )}

        {/* 3-Second Campaign Radio Briefing Banner */}
        {campaign && campaign.radioBannerText && campaign.radioBannerAlpha > 0.02 && !hud.matchOver && (
          <div
            data-testid="hud-radio-banner"
            style={{ opacity: Math.min(1, campaign.radioBannerAlpha) }}
            className="mt-1 px-4 py-2 rounded bg-[#0b0d0e]/95 border border-[#c8b58a]/45 border-l-2 border-l-[#ff913f] shadow-lg flex items-center gap-2.5 max-w-xl"
          >
            <Radio className="w-4 h-4 text-[#ff913f] shrink-0 animate-pulse" />
            <span className="font-mono-num text-[11px] sm:text-xs text-[#e8e4da] leading-snug">
              {campaign.radioBannerText}
            </span>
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
                  className="bg-[#0b0d0e]/92 border border-[rgba(214,205,184,0.16)] flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-mono-num"
                >
                  <span
                    className={`font-bold ${
                      z.contested
                        ? 'text-[#ff913f]'
                        : z.owner === 'alpha'
                        ? 'text-[#6cdcc4]'
                        : z.owner === 'bravo'
                        ? 'text-[#d46255]'
                        : 'text-[#c8b58a]'
                    }`}
                  >
                    {z.id}
                  </span>
                  {z.progress > 0.02 && (
                    <span className="text-[#c8b58a]">{Math.round(z.progress * 100)}%</span>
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
            className="medal-pop-in mt-1 px-4 py-2 rounded bg-[#0b0d0e]/95 border border-[#ff913f]/65 shadow-[0_10px_28px_-6px_rgba(201,138,44,0.35)] flex items-center gap-3"
          >
            <MedalEmblemSvg medal={activeMedal.medal} />
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="font-display text-xl font-bold uppercase tracking-wider text-[#ff913f] leading-none">
                  {activeMedal.title}
                </span>
                {activeMedal.xpBonus > 0 && (
                  <span className="font-mono-num text-[11px] font-bold text-[#6cdcc4]">
                    +{activeMedal.xpBonus} XP
                  </span>
                )}
              </div>
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#c8b58a]">
                {activeMedal.subtitle}
              </span>
            </div>
          </div>
        )}

        {/* Announcement Banner (deduplicated against Campaign Radio Briefing Banner) */}
        {hud.announcement &&
          !(campaign && campaign.radioBannerText && campaign.radioBannerAlpha > 0.02) && (
            <div className="mt-1 px-4 py-1.5 bg-[#0b0d0e]/95 border border-[#ff913f]/55 rounded text-xs font-display font-bold tracking-widest uppercase text-[#c8b58a] shadow-lg">
              {hud.announcement}
            </div>
          )}

        {/* IN-MATCH LEVEL UP TOAST */}
        {hud.levelUpToast && !hud.matchOver && (
          <div
            key={hud.levelUpToast.timestamp}
            className="levelup-toast-in mt-1 px-5 py-2 rounded bg-[#141716]/96 border border-[#ff913f]/75 shadow-[0_12px_36px_-8px_rgba(201,138,44,0.4)] flex items-center gap-3.5"
          >
            <PrestigeBadge
              prestige={hud.levelUpToast.prestige}
              level={hud.levelUpToast.level}
              size="md"
            />
            <div className="flex flex-col">
              <span className="text-[10px] font-mono-num font-bold uppercase tracking-[0.2em] text-[#ff913f] flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Rank Up Promoted
              </span>
              <span className="font-display text-2xl font-bold uppercase tracking-wider text-[#e8e4da] leading-tight">
                Level {hud.levelUpToast.level} · {getRankTitle(hud.levelUpToast.level)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Compact Utility Controls + Floating Kill Feed */}
      <div className="fixed top-3 right-3 sm:top-4 sm:right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {!campaign && (
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#0b0d0e]/92 border border-[rgba(214,205,184,0.16)] rounded text-[10px] font-mono-num text-[#8e948f]">
              <InputGlyph action="scoreboard" device={device} layout={layout} keybinds={keybinds} />
              <span>Scores</span>
            </div>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
            className="p-2 bg-[#0b0d0e]/92 hover:bg-[#1a1e1b] border border-[rgba(214,205,184,0.16)] rounded text-[#e8e4da] transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-[#d46255]" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-pause-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Match"
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-2 sm:py-1.5 bg-[#0b0d0e]/92 hover:bg-[#1a1e1b] border border-[rgba(214,205,184,0.16)] rounded text-[#e8e4da] transition-colors cursor-pointer"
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
                  className="px-2.5 py-1 bg-[#0b0d0e]/90 border border-[rgba(214,205,184,0.12)] rounded text-[11px] flex items-center gap-1.5 shadow"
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
                      kf.killerTeam === 'alpha'
                        ? 'text-[#6cdcc4] font-semibold'
                        : 'text-[#d46255] font-semibold'
                    }
                  >
                    {kf.killerName}
                  </span>
                  <span className="text-[#8e948f]">
                    [{kf.weaponName}
                    {kf.headshot ? ' HS' : ''}]
                  </span>
                  <span className={kf.victimTeam === 'alpha' ? 'text-[#c8b58a]' : 'text-[#d46255]/85'}>
                    {kf.victimName}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* RIGHT-MID: 3-Tier Killstreak Rewards Strip */}
      {!isPaused && !hud.matchOver && ks && (
        <div
          className={`fixed right-3 sm:right-5 ${
            showTouchControls ? 'bottom-52' : 'bottom-32 sm:bottom-40'
          } flex flex-col items-end gap-1.5 pointer-events-auto`}
          data-testid="hud-killstreaks"
        >
          {(ks.uavActiveTimer > 0 || ks.counterUavActiveTimer > 0 || ks.airstrikeIncomingTimer > 0) && (
            <div className="flex flex-col items-end gap-1 mb-0.5 pointer-events-none">
              {ks.uavActiveTimer > 0 && (
                <div className="px-2 py-0.5 rounded bg-[#5a6b4c]/30 border border-[#6cdcc4]/60 text-[10px] font-mono-num font-bold text-[#c8b58a] flex items-center gap-1.5">
                  <Radio className="w-3 h-3 animate-pulse text-[#6cdcc4]" />
                  UAV ACTIVE · {Math.ceil(ks.uavActiveTimer)}s
                </div>
              )}
              {ks.counterUavActiveTimer > 0 && (
                <div className="px-2 py-0.5 rounded bg-[#ff913f]/20 border border-[#ff913f]/55 text-[10px] font-mono-num font-bold text-[#e8e4da] flex items-center gap-1.5">
                  <Zap className="w-3 h-3 text-[#ff913f]" />
                  C-UAV + SPEED · {Math.ceil(ks.counterUavActiveTimer)}s
                </div>
              )}
              {ks.airstrikeIncomingTimer > 0 && (
                <div className="px-2 py-0.5 rounded bg-[#b83a2d]/30 border border-[#b83a2d]/65 text-[10px] font-mono-num font-bold text-[#e8e4da] flex items-center gap-1.5">
                  <Plane className="w-3 h-3 text-[#d46255]" />
                  AIRSTRIKE INBOUND · {Math.ceil(ks.airstrikeIncomingTimer)}s
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1 bg-[#0b0d0e]/92 border border-[rgba(214,205,184,0.16)] rounded p-1.5 min-w-[144px]">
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
                      ? 'bg-[#ff913f]/22 border-[#ff913f] text-[#e8e4da] cursor-pointer'
                      : tier.ready
                      ? 'bg-[#ff913f]/12 border-[#ff913f]/55 text-[#c8b58a] cursor-pointer'
                      : tier.active
                      ? 'bg-[#5a6b4c]/25 border-[#6cdcc4]/50 text-[#e8e4da] cursor-default'
                      : 'bg-[#141716] border-[rgba(214,205,184,0.08)] text-[#8e948f] cursor-default'
                  }`}
                >
                  <div
                    className={`absolute inset-y-0 left-0 pointer-events-none ${
                      tier.ready ? 'bg-[#ff913f]/22' : 'bg-[rgba(214,205,184,0.07)]'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                  <div className="relative flex items-center justify-between gap-2 text-[10px] font-mono-num">
                    <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider">
                      {tier.icon}
                      {tier.label}
                    </span>
                    <span className={tier.ready ? 'text-[#ff913f] font-extrabold' : 'text-[#8e948f]'}>
                      {tier.ready ? 'READY' : `${Math.min(hud.localStreak, tier.kills)}/${tier.kills}`}
                    </span>
                  </div>
                </button>
              );
            })}

            <div className="flex items-center justify-between px-1 pt-0.5 text-[9px] font-mono-num text-[#8e948f]">
              <span>STREAK: {hud.localStreak}</span>
              <span className={ks.nextReadyId ? 'text-[#ff913f] font-bold' : ''}>
                {device === 'kbm' ? `[${formatKeyCode(keybinds.killstreak)}] CALL` : 'D-PAD →'}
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
              <div className="w-full h-14 bg-[#0b0d0e]/94 border-b border-[#b83a2d]/45 flex items-center justify-between px-6">
                <div className="flex items-center gap-3">
                  <span className="px-2 py-0.5 rounded bg-[#b83a2d] text-[#e8e4da] font-display text-xs font-bold uppercase tracking-[0.2em]">
                    KILLCAM
                  </span>
                  <span className="text-xs font-mono-num text-[#c8b58a]">
                    Tracking Eliminator · {hud.deathCam.distanceM}m
                  </span>
                </div>
                <div className="font-mono-num text-xs text-[#ff913f] font-bold">
                  {hud.modeId === 'snd'
                    ? 'Spectating until next round'
                    : `RESPAWN IN ${hud.respawnTimer.toFixed(1)}s`}
                </div>
              </div>

              <div className="w-full bg-[#0b0d0e]/95 border-t border-[#b83a2d]/45 px-6 py-3.5 flex flex-wrap items-center justify-center gap-6">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-1.5 h-10 rounded-sm ${
                      hud.deathCam.killerTeam === 'alpha' ? 'bg-[#6cdcc4]' : 'bg-[#b83a2d]'
                    }`}
                  />
                  <div>
                    <div className="text-[10px] font-mono-num uppercase tracking-widest text-[#8e948f]">
                      Eliminated By
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-display text-2xl font-bold uppercase tracking-wider leading-none ${
                          hud.deathCam.killerTeam === 'alpha' ? 'text-[#6cdcc4]' : 'text-[#d46255]'
                        }`}
                      >
                        {hud.deathCam.killerName}
                      </span>
                      {hud.deathCam.headshot && (
                        <span className="px-1.5 py-0.5 rounded bg-[#ff913f]/20 border border-[#ff913f]/55 text-[10px] font-mono-num font-bold text-[#ff913f]">
                          HEADSHOT
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="h-8 w-px bg-[rgba(214,205,184,0.14)] hidden sm:block" />

                <div className="font-mono-num">
                  <div className="text-[10px] uppercase text-[#8e948f]">Weapon</div>
                  <div className="text-sm font-bold text-[#e8e4da]">{hud.deathCam.weaponName}</div>
                </div>

                <div className="h-8 w-px bg-[rgba(214,205,184,0.14)] hidden sm:block" />

                <div className="min-w-[140px]">
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-[#8e948f] mb-1">
                    <span>KILLER HP</span>
                    <span className="text-[#e8e4da] font-bold">
                      {hud.deathCam.killerHealth} / {hud.deathCam.killerMaxHealth}
                    </span>
                  </div>
                  <div className="h-2 bg-[#1a1e1b] rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#b83a2d]"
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
            <div className="fixed bottom-28 left-1/2 -translate-x-1/2 px-5 py-2.5 bg-[#0b0d0e]/94 border border-[#b83a2d]/50 rounded text-center">
              <div className="font-display text-xl font-bold uppercase tracking-wider text-[#d46255]">
                Eliminated
              </div>
              <div className="text-xs text-[#c8b58a] font-mono-num">
                {hud.modeId === 'snd'
                  ? 'Spectating until next round'
                  : `Respawning in ${hud.respawnTimer.toFixed(1)}s`}
              </div>
            </div>
          )}
        </>
      )}

      {/* CENTER-LOWER: Interactive Prompts */}
      <div className="fixed bottom-28 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
        {hud.isInspecting && hud.alive && !isPaused && !hud.matchOver && (
          <div
            data-testid="hud-inspect-badge"
            className="px-3.5 py-1 bg-[#0b0d0e]/94 border border-[#ff913f]/50 rounded flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-wider text-[#c8b58a]"
          >
            <Eye className="w-3.5 h-3.5 text-[#ff913f]" />
            <span>Inspecting {hud.weaponName}</span>
          </div>
        )}

        {hud.interactPrompt && (
          <div className="px-4 py-2 bg-[#0b0d0e]/94 border border-[#ff913f]/55 rounded text-xs font-semibold text-[#c8b58a] flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-2">
              <InputGlyph action="reload" device={device} layout={layout} keybinds={keybinds} />
              <span>{hud.interactPrompt}</span>
            </div>
            {hud.bomb.actionProgress > 0.02 && (
              <div className="w-44 h-1.5 bg-[#1a1e1b] rounded overflow-hidden">
                <div
                  className="h-full bg-[#ff913f]"
                  style={{ width: `${Math.round(hud.bomb.actionProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}

        {hud.isReloading && (
          <div className="px-4 py-1.5 bg-[#0b0d0e]/94 border border-[rgba(214,205,184,0.18)] rounded flex flex-col items-center gap-1">
            <span className="text-[11px] font-mono-num uppercase tracking-wider text-[#e8e4da]">
              Reloading
            </span>
            <div className="w-32 h-1 bg-[#1a1e1b] rounded overflow-hidden">
              <div
                className="h-full bg-[#ff913f]"
                style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {!hud.isReloading && lowAmmo && hud.alive && hud.reserveAmmo > 0 && !isPaused && !hud.matchOver && (
          <div className="px-3 py-1 bg-[#0b0d0e]/92 border border-[#ff913f]/50 rounded flex items-center gap-1.5 text-[11px] font-semibold text-[#ff913f]">
            <InputGlyph action="reload" device={device} layout={layout} keybinds={keybinds} />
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
              className="hidden sm:flex pointer-events-auto px-4 py-1.5 bg-[#0b0d0e]/94 hover:bg-[#1a1e1b] border border-[#ff913f]/45 rounded text-xs text-[#c8b58a] cursor-pointer items-center gap-2"
            >
              <span>Click arena to lock mouse aim</span>
              <span className="text-[#8e948f]">·</span>
              <InputGlyph action="pause" device={device} layout={layout} />
              <span>Pause</span>
            </button>
          )}
      </div>

      {/* BOTTOM-LEFT: Health Bar with Trailing Damage Ghost & Personal K/D */}
      <div
        className={`vitals-strip fixed ${
          showTouchControls
            ? 'bottom-3 left-1/2 -translate-x-1/2 scale-90 origin-bottom'
            : 'bottom-3 left-3 sm:bottom-5 sm:left-5'
        } flex flex-col gap-1 sm:gap-1.5 min-w-[146px] sm:min-w-[224px] bg-[#0b0d0e]/92 border border-[rgba(214,205,184,0.16)] shadow-lg rounded px-2.5 sm:px-3.5 py-2 sm:py-2.5`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-1 sm:gap-1.5">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#8e948f]">
              HP
            </span>
            <span
              className={`font-mono-num text-2xl sm:text-3xl font-bold leading-none ${
                isCriticalHp ? 'text-[#d46255]' : 'text-[#e8e4da]'
              }`}
              data-testid="hud-health"
            >
              {hud.health}
            </span>
            {maxHp !== 100 && (
              <span className="font-mono-num text-xs text-[#8e948f]">/{maxHp}</span>
            )}
          </div>
          <span className="text-[11px] sm:text-xs font-mono-num text-[#8e948f]">
            {hud.localKills}K / {hud.localDeaths}D
            {hud.localAssists > 0 ? ` / ${hud.localAssists}A` : ''}
          </span>
        </div>
        <div className="relative h-2 sm:h-2.5 bg-[#141716] border border-[rgba(214,205,184,0.16)] rounded-sm overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-[#b83a2d]/75 transition-all duration-300"
            style={{ width: `${ghostHpPct}%` }}
          />
          <div
            className={`absolute inset-y-0 left-0 transition-all duration-75 ${
              isCriticalHp ? 'bg-[#d46255]' : 'bg-[#6cdcc4]'
            }`}
            style={{ width: `${hpPct}%` }}
          />
        </div>
      </div>

      {/* BOTTOM-RIGHT: Weapon, Ammo Counter & Lethal/Tactical Equipment */}
      {!showTouchControls && (
        <div className="weapon-strip fixed bottom-3 right-3 sm:bottom-5 sm:right-5 flex flex-col items-end gap-1 sm:gap-1.5 bg-[#0b0d0e]/92 border border-[rgba(214,205,184,0.16)] shadow-lg rounded px-3 sm:px-4 py-2 sm:py-3">
          <div className="flex items-baseline gap-1.5 sm:gap-2">
            <span
              className={`font-mono-num text-2xl sm:text-3xl font-bold leading-none ${
                lowAmmo ? 'text-[#ff913f]' : 'text-[#e8e4da]'
              }`}
              data-testid="hud-ammo"
            >
              {hud.ammoInMag}
            </span>
            <div className="ammo-meter" style={{'--rounds':(100*hud.ammoInMag/Math.max(1,hud.magSize))+'%'} as React.CSSProperties}/>
            <span className="font-mono-num text-xs sm:text-sm text-[#8e948f]">/ {hud.reserveAmmo}</span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold text-[#e8e4da]">
            <span className="hidden sm:inline-flex">
              <InputGlyph action="swap" device={device} layout={layout} keybinds={keybinds} />
            </span>
            <span className="truncate max-w-[120px] sm:max-w-none">{hud.weaponName}</span>
            <span className="hidden sm:inline text-[10px] font-mono-num text-[#8e948f]">
              ({hud.slotIndex === 0 ? 'PRI' : 'SEC'})
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-[#8e948f] pt-1.5 border-t border-[rgba(214,205,184,0.12)]">
            <span
              className={`inline-flex items-center gap-1.5 ${
                hud.remoteReady||hud.lethalCount > 0 ? 'text-[#c8b58a]' : 'text-[#8e948f]/50'
              }`}
            >
              <InputGlyph action="lethal" device={device} layout={layout} keybinds={keybinds} />
              <span>
                {hud.remoteReady?'DETONATE C4':hud.lethalName+' ×'+hud.lethalCount}
              </span>
            </span>
            <span className="text-[rgba(214,205,184,0.2)]">·</span>
            <span
              className={`inline-flex items-center gap-1.5 ${
                hud.tacticalCount > 0 ? 'text-[#c8b58a]' : 'text-[#8e948f]/50'
              }`}
            >
              <InputGlyph action="tactical" device={device} layout={layout} keybinds={keybinds} />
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
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-6">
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
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Match Paused"
          data-testid="pause-modal"
        >
          <div className="tac-panel w-full max-w-md rounded p-6 flex flex-col gap-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-3xl font-bold uppercase tracking-wider text-[#e8e4da]">
                  {campaign ? 'Mission Paused' : 'Match Paused'}
                </h2>
                <p className="text-xs text-[#8e948f] mt-0.5 font-mono-num">
                  {campaign
                    ? `${campaign.missionCode} · ${campaign.missionTitle} (${hud.mapName})`
                    : `${hud.mapName} · ${modeDef?.name}`}
                </p>
              </div>
              <InputGlyph action="pause" device={device} layout={layout} />
            </div>

            {/* Quick Loadout Switch (Multiplayer / Private Match) */}
            {!campaign && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pause-loadout" className="text-xs font-semibold text-[#c8b58a]">
                  Active Loadout
                </label>
                <select
                  id="pause-loadout"
                  value={activeLoadoutIndex}
                  onChange={(e) => onSwitchLoadout(Number(e.target.value))}
                  className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.18)] rounded px-3 py-2 text-xs text-[#e8e4da] focus:outline-none focus:border-[#ff913f]"
                >
                  {loadouts.map((l, i) => (
                    <option key={l.id} value={i}>
                      {i + 1}. {l.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="px-3 py-2 rounded bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] text-[11px] font-mono-num text-[#8e948f] flex flex-wrap items-center justify-between gap-2">
              <span>[{formatKeyCode(keybinds.inspect)}] / Hold D-Pad ← Inspect</span>
              <span>[{formatKeyCode(keybinds.killstreak)}] / D-Pad → Killstreak</span>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                data-testid="pause-resume-btn"
                onClick={onResume}
                className="w-full py-3 bg-[#ff913f] hover:bg-[#d89b3c] text-[#0b0d0e] font-display text-xl font-bold uppercase tracking-wider rounded transition-colors cursor-pointer"
              >
                {campaign ? 'Resume Mission' : 'Resume Match'}
              </button>
              {onInspectWeapon && (
                <button
                  type="button"
                  onClick={() => {
                    onResume();
                    window.setTimeout(() => onInspectWeapon(), 80);
                  }}
                  className="w-full py-2 bg-[#1a1e1b] hover:bg-[#232924] border border-[rgba(214,205,184,0.16)] text-[#e8e4da] text-xs font-semibold rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-[#ff913f]" />
                  Inspect Weapon
                </button>
              )}
              {onOpenSightAlignment && (
                <button
                  type="button"
                  data-testid="pause-edit-sight-btn"
                  onClick={onOpenSightAlignment}
                  className="w-full py-2.5 bg-[#ff913f]/18 hover:bg-[#ff913f]/28 border border-[#ff913f]/65 text-[#f4d79e] text-xs font-bold uppercase tracking-wider rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5 text-[#ff913f]" />
                  Edit Sight Alignment
                </button>
              )}
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full py-2.5 bg-[#1a1e1b] hover:bg-[#232924] border border-[rgba(214,205,184,0.16)] text-[#e8e4da] text-xs font-semibold rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[#ff913f]" />
                Settings
              </button>
              <button
                type="button"
                onClick={campaign && onRetryCampaign ? onRetryCampaign : onRestart}
                className="w-full py-2.5 bg-[#1a1e1b] hover:bg-[#232924] border border-[rgba(214,205,184,0.16)] text-[#e8e4da] text-xs font-semibold rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#c8b58a]" />
                {campaign ? 'Restart Mission' : 'Restart Match'}
              </button>
              {campaign && onOpenCampaignDossier && (
                <button
                  type="button"
                  onClick={onOpenCampaignDossier}
                  className="w-full py-2.5 bg-[#141716] hover:bg-[#1a1e1b] border border-[rgba(214,205,184,0.16)] text-[#c8b58a] text-xs font-semibold rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Campaign Dossier
                </button>
              )}
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-2.5 bg-transparent hover:bg-[#b83a2d]/15 border border-[#b83a2d]/45 text-[#d46255] text-xs font-semibold rounded transition-colors cursor-pointer"
              >
                Leave to Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CAMPAIGN MISSION ACCOMPLISHED OVERLAY */}
      {hud.matchOver && campaign && campaign.status === 'accomplished' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          data-testid="campaign-accomplished-modal"
        >
          <div className="tac-panel w-full max-w-lg rounded p-6 flex flex-col gap-5 max-h-[92vh] overflow-y-auto">
            <div className="flex flex-col items-center text-center gap-1.5 border-b border-[rgba(214,205,184,0.14)] pb-4">
              <span className="text-[11px] font-mono-num uppercase tracking-[0.22em] text-[#6cdcc4] font-bold">
                {campaign.missionCode} · Objective Complete
              </span>
              <h2 className="font-display text-4xl font-bold uppercase tracking-wider text-[#e8e4da]">
                Mission Accomplished
              </h2>
              <div className="text-xs font-mono-num text-[#c8b58a]">{campaign.missionTitle}</div>

              {/* 1–3 Star Rating */}
              <div className="flex items-center gap-2 mt-2">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`w-7 h-7 ${
                      campaign.starsEarned >= s
                        ? 'text-[#ff913f] fill-[#ff913f]'
                        : 'text-[#8e948f]/30'
                    }`}
                  />
                ))}
              </div>
              <div className="font-mono-num text-sm font-bold text-[#ff913f] mt-1">
                +{campaign.xpAwarded} Career XP Awarded
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] rounded p-3">
                <div className="text-[10px] font-mono-num uppercase text-[#8e948f]">Clear Time</div>
                <div className="font-mono-num text-lg font-bold text-[#e8e4da] mt-0.5">
                  {formatClock(campaign.clearTimeSec)}
                </div>
              </div>
              <div className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] rounded p-3">
                <div className="text-[10px] font-mono-num uppercase text-[#8e948f]">Accuracy</div>
                <div className="font-mono-num text-lg font-bold text-[#c8b58a] mt-0.5">
                  {campaign.accuracyPct}%
                </div>
              </div>
              <div className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] rounded p-3">
                <div className="text-[10px] font-mono-num uppercase text-[#8e948f]">Deaths</div>
                <div className="font-mono-num text-lg font-bold text-[#e8e4da] mt-0.5">
                  {campaign.deaths}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {campaign.hasNextMission && onNextCampaignMission && (
                <button
                  type="button"
                  data-testid="campaign-next-btn"
                  onClick={onNextCampaignMission}
                  className="w-full py-3 bg-[#ff913f] hover:bg-[#d89b3c] text-[#0b0d0e] font-display text-xl font-bold uppercase tracking-wider rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Next Mission</span>
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRetryCampaign ?? onRestart}
                  className="py-2.5 bg-[#1a1e1b] hover:bg-[#232924] border border-[rgba(214,205,184,0.16)] text-[#e8e4da] text-xs font-semibold rounded flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#c8b58a]" />
                  Replay Mission
                </button>
                <button
                  type="button"
                  onClick={onOpenCampaignDossier ?? onExitToMenu}
                  className="py-2.5 bg-[#1a1e1b] hover:bg-[#232924] border border-[rgba(214,205,184,0.16)] text-[#c8b58a] text-xs font-semibold rounded flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Campaign Dossier
                </button>
              </div>
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-2 text-xs font-semibold text-[#8e948f] hover:text-[#e8e4da] transition-colors cursor-pointer"
              >
                Return to Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CAMPAIGN MISSION FAILED OVERLAY */}
      {hud.matchOver && campaign && campaign.status === 'failed' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          data-testid="campaign-failed-modal"
        >
          <div className="tac-panel w-full max-w-md rounded p-6 flex flex-col gap-5 border-[#b83a2d]/50">
            <div className="flex flex-col items-center text-center gap-2 border-b border-[rgba(214,205,184,0.14)] pb-4">
              <ShieldAlert className="w-9 h-9 text-[#d46255]" />
              <span className="text-[11px] font-mono-num uppercase tracking-[0.22em] text-[#d46255] font-bold">
                {campaign.missionCode} · {campaign.missionTitle}
              </span>
              <h2 className="font-display text-4xl font-bold uppercase tracking-wider text-[#e8e4da]">
                Mission Failed
              </h2>
              <p className="text-xs text-[#c8b58a]">
                {campaign.failReason || 'Objective was not completed in time.'}
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-testid="campaign-retry-btn"
                onClick={onRetryCampaign ?? onRestart}
                className="w-full py-3 bg-[#ff913f] hover:bg-[#d89b3c] text-[#0b0d0e] font-display text-xl font-bold uppercase tracking-wider rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Retry Mission
              </button>
              <button
                type="button"
                onClick={onOpenCampaignDossier ?? onExitToMenu}
                className="w-full py-2.5 bg-[#1a1e1b] hover:bg-[#232924] border border-[rgba(214,205,184,0.16)] text-[#c8b58a] text-xs font-semibold rounded transition-colors cursor-pointer"
              >
                Campaign Dossier
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-2 text-xs font-semibold text-[#8e948f] hover:text-[#e8e4da] transition-colors cursor-pointer"
              >
                Leave to Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POST-MATCH PLAY OF THE GAME / MVP LEADERBOARD MODAL (Multiplayer / Private) */}
      {hud.matchOver && !campaign && (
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
/*  Tactical Mini-Map Canvas (Map Colliders, FOV Cone, Flags, Bosses, UAV)    */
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

    // Matte gunmetal radar backdrop
    ctx.fillStyle = '#0c1b21';
    ctx.fillRect(0, 0, size, size);

    // Tactical sand radar grid
    ctx.strokeStyle = 'rgba(200, 181, 138, 0.11)';
    ctx.lineWidth = 0.75;
    for (let g = 32; g < size; g += 32) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, size);
      ctx.moveTo(0, g);
      ctx.lineTo(size, g);
      ctx.stroke();
    }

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

    // Playable arena perimeter
    ctx.fillStyle = 'rgba(26, 30, 27, 0.65)';
    ctx.strokeStyle = 'rgba(200, 181, 138, 0.28)';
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

        let fill = 'rgba(110, 114, 108, 0.52)';
        let stroke = 'rgba(200, 181, 138, 0.3)';
        if (c.material === 'container_red') {
          fill = 'rgba(154, 52, 42, 0.58)';
          stroke = 'rgba(212, 98, 85, 0.42)';
        } else if (c.material === 'container_blue') {
          fill = 'rgba(72, 86, 94, 0.58)';
          stroke = 'rgba(154, 170, 178, 0.38)';
        } else if (c.material === 'container_olive') {
          fill = 'rgba(90, 107, 76, 0.62)';
          stroke = 'rgba(140, 164, 120, 0.42)';
        } else if (c.material === 'container_yellow') {
          fill = 'rgba(164, 122, 46, 0.56)';
          stroke = 'rgba(201, 138, 44, 0.45)';
        } else if (c.material === 'wood' || c.material === 'crate') {
          fill = 'rgba(130, 102, 66, 0.5)';
          stroke = 'rgba(200, 181, 138, 0.32)';
        } else if (c.material === 'metal') {
          fill = 'rgba(78, 84, 80, 0.64)';
          stroke = 'rgba(152, 160, 154, 0.4)';
        } else if (c.material === 'sandstone' || c.material === 'stucco') {
          fill = 'rgba(152, 130, 94, 0.48)';
          stroke = 'rgba(200, 181, 138, 0.32)';
        } else if (c.material === 'snow') {
          fill = 'rgba(176, 182, 178, 0.45)';
          stroke = 'rgba(232, 228, 218, 0.34)';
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
      grad.addColorStop(0, 'rgba(140, 164, 120, 0)');
      grad.addColorStop(1, 'rgba(140, 164, 120, 0.24)');
      ctx.fillStyle = grad;
      ctx.fillRect(Math.max(offX, sweepX - 24), offZ, Math.min(24, sweepX - offX), drawH);
      ctx.strokeStyle = 'rgba(140, 164, 120, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sweepX, offZ);
      ctx.lineTo(sweepX, offZ + drawH);
      ctx.stroke();
    }

    // Objective Icons: Domination Flags, Hardpoint Zones, S&D Bomb Sites
    for (const z of hud.zones) {
      if (!z.active) continue;
      const zx = toX(z.x);
      const zy = toY(z.z);
      const col =
        z.owner === 'alpha' ? '#6cdcc4' : z.owner === 'bravo' ? '#d46255' : '#ff913f';

      ctx.beginPath();
      ctx.arc(zx, zy, 8, 0, Math.PI * 2);
      ctx.fillStyle =
        z.owner === 'alpha'
          ? 'rgba(90, 107, 76, 0.35)'
          : z.owner === 'bravo'
          ? 'rgba(184, 58, 45, 0.35)'
          : 'rgba(201, 138, 44, 0.28)';
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.fillStyle = '#e8e4da';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(z.id.replace('HP', ''), zx, zy + 0.5);
    }

    // Planted bomb / campaign warhead marker
    if (hud.bomb.status === 'planted' && hud.bomb.plantPos) {
      const bx = toX(hud.bomb.plantPos.x);
      const by = toY(hud.bomb.plantPos.z);
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(184, 58, 45, 0.9)';
      ctx.fill();
      ctx.strokeStyle = '#c8b58a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Player FOV cone
    for(const item of hud.supplyCases??[]){
      ctx.fillStyle=item.ready?'#65ffdc':'#748c92';
      const x=toX(item.x),y=toY(item.z);
      ctx.fillRect(x-3.5,y-1,7,2);ctx.fillRect(x-1,y-3.5,2,7);
    }

    const localBlip = hud.minimapBlips.find((b) => b.isLocal && b.alive);
    if (localBlip) {
      const lx = toX(localBlip.x);
      const ly = toY(localBlip.z);
      const lookAngle = -Math.PI / 2 - localBlip.yaw;
      const halfCone = 0.54;
      const coneLen = 28;
      const coneGrad = ctx.createRadialGradient(lx, ly, 2, lx, ly, coneLen);
      coneGrad.addColorStop(0, 'rgba(201, 138, 44, 0.34)');
      coneGrad.addColorStop(1, 'rgba(201, 138, 44, 0.02)');
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.arc(lx, ly, coneLen, lookAngle - halfCone, lookAngle + halfCone);
      ctx.closePath();
      ctx.fillStyle = coneGrad;
      ctx.fill();
    }

    // Operator & Boss blips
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
        ctx.fillStyle = '#ff913f';
        ctx.fill();
        ctx.strokeStyle = '#0b0d0e';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (b.isBoss) {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(Math.PI / 4);
        const s = b.isBoss === 'juggernaut' ? 5.5 : 4.6;
        ctx.fillStyle = '#b83a2d';
        ctx.strokeStyle = '#ff913f';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.strokeRect(-s, -s, s * 2, s * 2);
        ctx.restore();
        continue;
      }

      const isFriendly = b.team === hud.localTeam;
      if (!isFriendly && !b.isFiring && !uavActive) continue;

      if (!isFriendly && b.isFiring) {
        ctx.beginPath();
        ctx.arc(bx, by, 6.2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(184, 58, 45, 0.6)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(bx, by, isFriendly ? 3.2 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isFriendly ? '#6cdcc4' : '#b83a2d';
      ctx.fill();
      ctx.strokeStyle = '#0b0d0e';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    ctx.restore();
  }, [hud]);

  const uavActive = (hud.killstreaks?.uavActiveTimer ?? 0) > 0;

  return (
    <div
      className={`w-24 h-24 sm:w-40 sm:h-40 bg-[#0b0d0e]/94 rounded border ${
        uavActive ? 'border-[#6cdcc4]/65' : 'border-[rgba(214,205,184,0.18)]'
      } shadow-lg relative overflow-hidden`}
      data-testid="hud-minimap"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="absolute bottom-1 inset-x-1 sm:inset-x-1.5 flex items-center justify-between text-[8px] sm:text-[9px] font-mono-num pointer-events-none">
        <span className="text-[#c8b58a] bg-[#0b0d0e]/85 px-1 rounded truncate max-w-[74px] sm:max-w-[104px]">
          {hud.mapName}
        </span>
        {uavActive && (
          <span className="text-[#6cdcc4] font-bold bg-[#0b0d0e]/90 px-1 rounded">UAV</span>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Bespoke SVG Medal Emblems (Military Brass / Olive / Crimson Palette)      */
/* -------------------------------------------------------------------------- */
const MedalEmblemSvg: React.FC<{ medal: MedalId }> = ({ medal }) => {
  const palette: Record<MedalId, { outer: string; inner: string; accent: string }> = {
    headshot: { outer: '#ff913f', inner: '#3d2a0f', accent: '#e8e4da' },
    double_kill: { outer: '#c8b58a', inner: '#2c2920', accent: '#e8e4da' },
    triple_kill: { outer: '#ff913f', inner: '#3a2210', accent: '#c8b58a' },
    bloodthirsty: { outer: '#b83a2d', inner: '#3f1512', accent: '#e8e4da' },
    one_shot: { outer: '#ff913f', inner: '#362312', accent: '#e8e4da' },
    longshot: { outer: '#6cdcc4', inner: '#212b1b', accent: '#e8e4da' },
    revenge: { outer: '#d46255', inner: '#3e1714', accent: '#e8e4da' },
  };
  const c = palette[medal];

  return (
    <svg viewBox="0 0 44 44" className="w-10 h-10 shrink-0" aria-hidden="true">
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
        strokeOpacity="0.55"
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
    const ny = -dy / maxRadius;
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
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="fixed top-20 bottom-4 left-[44%] right-0 pointer-events-auto touch-none"
        aria-label="Look Area"
      />

      <div
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="fixed bottom-8 left-6 w-32 h-32 rounded-full bg-[#0b0d0e]/45 border-2 border-[rgba(214,205,184,0.28)] pointer-events-auto touch-none flex items-center justify-center"
        aria-label="Move Joystick"
      >
        <div
          className="w-12 h-12 rounded-full bg-[#ff913f]/75 border-2 border-[#e8e4da]/80 shadow-lg"
          style={{
            transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
          }}
        />
        <span className="absolute -top-5 text-[9px] font-mono-num uppercase tracking-wider text-[#c8b58a]/80">
          Move / Push Up Sprint
        </span>
      </div>

      <div className="fixed bottom-6 right-5 flex flex-col items-end gap-2.5 pointer-events-none">
        <div className="px-2.5 py-1 rounded bg-[#0b0d0e]/90 border border-[rgba(214,205,184,0.18)] font-mono-num text-xs text-[#e8e4da] flex items-center gap-2">
          <span className="font-bold text-[#ff913f]">{hud.ammoInMag}</span>
          <span className="text-[#8e948f]">/ {hud.reserveAmmo}</span>
          <span className="text-[10px] text-[#c8b58a] truncate max-w-[90px]">{hud.weaponName}</span>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          {hud.interactPrompt&&<button className="touch-kit" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);onTouchInput({interact:true})}} onLostPointerCapture={()=>onTouchInput({interact:false})}>USE</button>}
          <button className="touch-kit" onPointerDown={()=>onTouchAction('lethal')}>{hud.remoteReady?'C4!':'G ×'+hud.lethalCount}</button>
          <button className="touch-kit" onPointerDown={()=>onTouchAction('tactical')}>T ×{hud.tacticalCount}</button>
          {ksReady && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchAction('killstreak');
              }}
              className="w-12 h-12 rounded-full bg-[#ff913f]/90 border-2 border-[#e8e4da] text-[#0b0d0e] font-display text-[10px] font-extrabold uppercase flex items-center justify-center shadow-lg"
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
            className="w-12 h-12 rounded-full bg-[#141716]/85 border border-[rgba(214,205,184,0.28)] text-[#e8e4da] font-mono-num text-[10px] font-bold uppercase flex items-center justify-center"
          >
            SWAP
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchAction('reload');
            }}
            className="w-12 h-12 rounded-full bg-[#141716]/85 border border-[rgba(214,205,184,0.28)] text-[#ff913f] font-mono-num text-[10px] font-bold uppercase flex items-center justify-center"
          >
            RLD
          </button>
        </div>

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
                  ? 'bg-[#ff913f]/45 border-[#ff913f] text-[#e8e4da]'
                  : 'bg-[#141716]/85 border-[rgba(214,205,184,0.28)] text-[#e8e4da]'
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
              className="w-14 h-12 rounded-full bg-[#141716]/85 border border-[rgba(214,205,184,0.28)] text-[#e8e4da] font-mono-num text-[10px] font-bold uppercase flex items-center justify-center"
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
              className="w-14 h-12 rounded-full bg-[#141716]/85 border border-[rgba(214,205,184,0.28)] text-[#e8e4da] font-mono-num text-[10px] font-bold uppercase flex items-center justify-center"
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
                  ? 'bg-[#b83a2d] border-[#e8e4da] text-[#e8e4da] scale-95'
                  : 'bg-[#ff913f]/85 border-[#e8e4da]/90 text-[#0b0d0e]'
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
      className={`w-full ${compact ? '' : 'max-w-2xl'} bg-[#141716] border border-[rgba(214,205,184,0.16)] rounded overflow-hidden`}
    >
      <div className="px-4 py-2.5 bg-[#0b0d0e] border-b border-[rgba(214,205,184,0.14)] flex items-center justify-between text-xs">
        <span className="font-display text-base font-bold uppercase tracking-wider text-[#e8e4da]">
          Scoreboard · {hud.mapName}
        </span>
        <span className="font-mono-num text-[#c8b58a]">
          Alpha {hud.alphaScore} — Bravo {hud.bravoScore}
        </span>
      </div>
      <div className="max-h-[65vh] overflow-y-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-[11px] text-[#8e948f] border-b border-[rgba(214,205,184,0.12)]">
            <tr>
              <th className="px-4 py-2">Operator</th>
              <th className="px-3 py-2">Squad</th>
              <th className="px-3 py-2 text-right">K</th>
              <th className="px-3 py-2 text-right">A</th>
              <th className="px-3 py-2 text-right">D</th>
              <th className="px-4 py-2 text-right">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgba(214,205,184,0.06)] font-mono-num">
            {sorted.map((p) => {
              const isLocal = !p.isBot && p.name === callsign;
              const pPrestige = isLocal ? profile.prestige : p.prestige ?? 0;
              const pLevel = isLocal ? profile.level : p.level ?? 1;
              return (
                <tr key={p.id} className={isLocal ? 'bg-[#ff913f]/12 text-[#e8e4da]' : 'text-[#e8e4da]/90'}>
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
                      p.team === 'alpha' ? 'text-[#6cdcc4]' : 'text-[#d46255]'
                    }`}
                  >
                    {p.team}
                  </td>
                  <td className="px-3 py-2 text-right">{p.kills}</td>
                  <td className="px-3 py-2 text-right text-[#8e948f]">{p.assists}</td>
                  <td className="px-3 py-2 text-right">{p.deaths}</td>
                  <td className="px-4 py-2 text-right text-[#ff913f]">{p.score}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
