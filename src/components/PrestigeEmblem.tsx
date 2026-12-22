import React, { useId } from 'react';
import { GamepadActionKey, getActionGlyph } from '../game/gamepad';
import { getPrestigeTier, getRankTitle, MAX_LEVEL, MAX_PRESTIGE } from '../game/progression';
import { ControllerLayout, InputDeviceKind, KeybindAction, KeybindMap } from '../types/game';
import { formatKeyCode } from '../utils/storage';

export type PrestigeBadgeSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface PrestigeBadgeProps {
  prestige: number;
  level?: number;
  size?: PrestigeBadgeSize;
  showLabel?: boolean;
  locked?: boolean;
  className?: string;
}

const SIZE_PX: Record<PrestigeBadgeSize, string> = {
  xs: 'w-4 h-4',
  sm: 'w-6 h-6',
  md: 'w-9 h-9',
  lg: 'w-14 h-14',
  xl: 'w-20 h-20',
};

const LABEL_TEXT_SIZE: Record<PrestigeBadgeSize, string> = {
  xs: 'text-[10px]',
  sm: 'text-[11px]',
  md: 'text-xs',
  lg: 'text-sm',
  xl: 'text-base',
};

/**
 * Renders crisp military rank insignia SVG for Level 1–55 when prestige === 0.
 */
const MilitaryRankSvg: React.FC<{ level: number; uid: string; className: string }> = ({
  level,
  uid,
  className,
}) => {
  const lvl = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level || 1)));
  const gMetal = `rk-metal-${uid}`;
  const gAccent = `rk-accent-${uid}`;

  // Determine military tier palette & motif
  let topColor = '#cbd5e1';
  let midColor = '#94a3b8';
  let botColor = '#475569';
  let strokeColor = '#94a3b8';

  if (lvl <= 12) {
    // Enlisted bronze/khaki
    topColor = '#e6c28b';
    midColor = '#b58449';
    botColor = '#6b4721';
    strokeColor = '#d4a36a';
  } else if (lvl <= 30) {
    // NCO brushed gunmetal silver
    topColor = '#f1f5f9';
    midColor = '#94a3b8';
    botColor = '#475569';
    strokeColor = '#cbd5e1';
  } else if (lvl <= 42) {
    // Officer tactical olive-sand
    topColor = '#dfd1b1';
    midColor = '#8ca478';
    botColor = '#46553a';
    strokeColor = '#c8b58a';
  } else if (lvl <= 51) {
    // Field Officer burnished brass
    topColor = '#e8d8b0';
    midColor = '#c98a2c';
    botColor = '#7a5219';
    strokeColor = '#c98a2c';
  } else {
    // Flag Officer sovereign gold + command brass
    topColor = '#f4e6c1';
    midColor = '#d69938';
    botColor = '#8a5d1c';
    strokeColor = '#e0b35e';
  }

  const starPath = (cx: number, cy: number, rOuter: number, rInner: number): string => {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? rOuter : rInner;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
    }
    return pts.join(' ');
  };

  return (
    <svg viewBox="0 0 64 64" className={`${className} shrink-0`} aria-hidden="true">
      <defs>
        <linearGradient id={gMetal} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#232824" />
          <stop offset="100%" stopColor="#0b0d0e" />
        </linearGradient>
        <linearGradient id={gAccent} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={topColor} />
          <stop offset="50%" stopColor={midColor} />
          <stop offset="100%" stopColor={botColor} />
        </linearGradient>
      </defs>

      {/* Base tactical shield patch */}
      <polygon
        points="32,4 56,14 52,46 32,60 12,46 8,14"
        fill={`url(#${gMetal})`}
        stroke={strokeColor}
        strokeWidth="2.2"
      />
      <polygon
        points="32,8.5 51.5,16.8 48.2,43.5 32,54.8 15.8,43.5 12.5,16.8"
        fill="none"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1"
      />

      {/* Enlisted (1-12): 1-3 Chevrons */}
      {lvl <= 12 && (
        <g fill="none" stroke={`url(#${gAccent})`} strokeWidth="4.2" strokeLinecap="square" strokeLinejoin="miter">
          <polyline points="19,35 32,22 45,35" />
          {lvl >= 4 && <polyline points="19,43 32,30 45,43" />}
          {lvl >= 10 && <polyline points="22,49 32,39 42,49" />}
          {lvl >= 7 && lvl < 10 && <circle cx="32" cy="44" r="3" fill={`url(#${gAccent})`} stroke="none" />}
        </g>
      )}

      {/* NCO (13-30): 3 Chevrons + Rockers + Star/Diamond */}
      {lvl >= 13 && lvl <= 30 && (
        <g>
          <g fill="none" stroke={`url(#${gAccent})`} strokeWidth="3.4" strokeLinecap="square">
            <polyline points="18,26 32,14 46,26" />
            <polyline points="18,33 32,21 46,33" />
            <polyline points="18,40 32,28 46,40" />
          </g>
          {lvl >= 16 && (
            <path d="M19,43 Q32,52 45,43" fill="none" stroke={`url(#${gAccent})`} strokeWidth="3" />
          )}
          {lvl >= 22 && (
            <path d="M21,48 Q32,56 43,48" fill="none" stroke={`url(#${gAccent})`} strokeWidth="2.6" />
          )}
          {lvl >= 25 && (
            <polygon points={starPath(32, 37.5, 4.6, 2.1)} fill={`url(#${gAccent})`} />
          )}
        </g>
      )}

      {/* Officer (31-42): Tactical Officer Bars inside Diamond */}
      {lvl >= 31 && lvl <= 42 && (
        <g>
          <polygon
            points="32,14 48,32 32,50 16,32"
            fill="rgba(90,107,76,0.22)"
            stroke={`url(#${gAccent})`}
            strokeWidth="1.8"
          />
          {lvl <= 33 && (
            <rect x="27" y="21" width="10" height="22" rx="1" fill={`url(#${gAccent})`} />
          )}
          {lvl >= 34 && lvl <= 39 && (
            <g fill={`url(#${gAccent})`}>
              <rect x="29" y="19" width="6" height="26" rx="1" />
              {lvl >= 37 && <circle cx="32" cy="14.5" r="2.5" />}
            </g>
          )}
          {lvl >= 40 && (
            <g fill={`url(#${gAccent})`}>
              <rect x="22.5" y="20" width="6.5" height="24" rx="1" />
              <rect x="35" y="20" width="6.5" height="24" rx="1" />
              <rect x="29" y="29" width="6" height="6" />
            </g>
          )}
        </g>
      )}

      {/* Field Officer (43-51): Command Crest / Winged Eagle / Star */}
      {lvl >= 43 && lvl <= 51 && (
        <g>
          <polygon
            points="14,24 26,30 32,18 38,30 50,24 44,41 32,48 20,41"
            fill={`url(#${gAccent})`}
            fillOpacity="0.92"
          />
          <polygon points="32,24 38,33 32,42 26,33" fill="#0b0f17" />
          {lvl >= 49 && <polygon points={starPath(32, 33, 5.2, 2.2)} fill="#fef08a" />}
        </g>
      )}

      {/* Flag Officer (52-55): 2 to 5 Sovereign Command Stars */}
      {lvl >= 52 && (
        <g>
          <circle cx="32" cy="32" r="18" fill="rgba(245,158,11,0.14)" stroke={`url(#${gAccent})`} strokeWidth="1.8" />
          {lvl === 52 && (
            <>
              <polygon points={starPath(24, 32, 6.2, 2.7)} fill={`url(#${gAccent})`} />
              <polygon points={starPath(40, 32, 6.2, 2.7)} fill={`url(#${gAccent})`} />
            </>
          )}
          {lvl === 53 && (
            <>
              <polygon points={starPath(32, 22, 5.6, 2.4)} fill={`url(#${gAccent})`} />
              <polygon points={starPath(23, 37, 5.6, 2.4)} fill={`url(#${gAccent})`} />
              <polygon points={starPath(41, 37, 5.6, 2.4)} fill={`url(#${gAccent})`} />
            </>
          )}
          {lvl === 54 && (
            <>
              <polygon points={starPath(32, 20, 5.2, 2.2)} fill={`url(#${gAccent})`} />
              <polygon points={starPath(20, 32, 5.2, 2.2)} fill={`url(#${gAccent})`} />
              <polygon points={starPath(44, 32, 5.2, 2.2)} fill={`url(#${gAccent})`} />
              <polygon points={starPath(32, 44, 5.2, 2.2)} fill={`url(#${gAccent})`} />
            </>
          )}
          {lvl >= 55 && (
            <>
              <polygon points={starPath(32, 18.5, 4.9, 2.1)} fill={`url(#${gAccent})`} />
              <polygon points={starPath(44.5, 27.5, 4.9, 2.1)} fill={`url(#${gAccent})`} />
              <polygon points={starPath(39.8, 42, 4.9, 2.1)} fill={`url(#${gAccent})`} />
              <polygon points={starPath(24.2, 42, 4.9, 2.1)} fill={`url(#${gAccent})`} />
              <polygon points={starPath(19.5, 27.5, 4.9, 2.1)} fill={`url(#${gAccent})`} />
              <circle cx="32" cy="32" r="3.4" fill="#fef08a" />
            </>
          )}
        </g>
      )}
    </svg>
  );
};

/**
 * 10 unique, intricate, multi-layered high-res vector SVG emblems for Prestige 1–10,
 * colored via metallic linearGradients matching `PRESTIGE_TIERS`.
 */
const PrestigeTierSvg: React.FC<{ tier: number; uid: string; className: string; locked?: boolean }> = ({
  tier,
  uid,
  className,
  locked = false,
}) => {
  const clamped = Math.max(1, Math.min(MAX_PRESTIGE, Math.floor(tier)));
  const def = getPrestigeTier(clamped)!;
  const gMain = `pr-main-${clamped}-${uid}`;
  const gDark = `pr-dark-${clamped}-${uid}`;
  const gGlow = `pr-glow-${clamped}-${uid}`;

  const starPts = (cx: number, cy: number, ro: number, ri: number, n = 5): string => {
    const pts: string[] = [];
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const r = i % 2 === 0 ? ro : ri;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
    }
    return pts.join(' ');
  };

  return (
    <svg
      viewBox="0 0 80 80"
      className={`${className} shrink-0 ${locked ? 'grayscale opacity-35' : ''}`}
      style={!locked ? { filter: `drop-shadow(0 0 8px ${def.glowColor})` } : undefined}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gMain} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={def.accentColor} />
          <stop offset="52%" stopColor={def.primaryColor} />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>
        <linearGradient id={gDark} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e2636" />
          <stop offset="55%" stopColor="#101520" />
          <stop offset="100%" stopColor="#070a10" />
        </linearGradient>
        <radialGradient id={gGlow} cx="50%" cy="42%" r="54%">
          <stop offset="0%" stopColor={def.accentColor} stopOpacity="0.4" />
          <stop offset="100%" stopColor={def.primaryColor} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* P1: Iron Vanguard — Armored Hex Shield, Twin Blades & Triple Vanguard Spearhead */}
      {clamped === 1 && (
        <g>
          <polygon points="15,12 24,20 19,52 13,58" fill={`url(#${gMain})`} opacity="0.72" />
          <polygon points="65,12 56,20 61,52 67,58" fill={`url(#${gMain})`} opacity="0.72" />
          <polygon points="40,5 68,20 61,58 40,74 19,58 12,20" fill={`url(#${gDark})`} stroke={`url(#${gMain})`} strokeWidth="2.8" />
          <polygon points="40,12 61,24 55.5,54 40,66.5 24.5,54 19,24" fill={`url(#${gGlow})`} stroke="rgba(226,232,240,0.28)" strokeWidth="1.2" />
          <polygon points="40,17 55,29 40,60 25,29" fill={`url(#${gMain})`} />
          <polygon points="40,24 47.5,31 40,49 32.5,31" fill="#090d14" />
          <polyline points="26,39 40,51 54,39" fill="none" stroke={def.accentColor} strokeWidth="2.4" />
          <circle cx="40" cy="31" r="2.8" fill={def.accentColor} />
        </g>
      )}

      {/* P2: Ghost Recon — Emerald Stealth Diamond, Serrated Wings & Tri-Optic Visor */}
      {clamped === 2 && (
        <g>
          <polygon points="6,28 24,22 28,36 12,44" fill={`url(#${gMain})`} />
          <polygon points="74,28 56,22 52,36 68,44" fill={`url(#${gMain})`} />
          <polygon points="10,47 26,41 30,52 17,58" fill={def.primaryColor} opacity="0.75" />
          <polygon points="70,47 54,41 50,52 63,58" fill={def.primaryColor} opacity="0.75" />
          <polygon points="40,6 64,40 40,74 16,40" fill={`url(#${gDark})`} stroke={`url(#${gMain})`} strokeWidth="2.8" />
          <polygon points="40,14 57,40 40,66 23,40" fill={`url(#${gGlow})`} stroke={def.accentColor} strokeOpacity="0.45" strokeWidth="1.1" />
          {/* Tri-Optic NVG Recon Lenses */}
          <circle cx="40" cy="32" r="5.5" fill="#090d14" stroke={def.accentColor} strokeWidth="2" />
          <circle cx="31" cy="43" r="4.8" fill="#090d14" stroke={def.accentColor} strokeWidth="1.9" />
          <circle cx="49" cy="43" r="4.8" fill="#090d14" stroke={def.accentColor} strokeWidth="1.9" />
          <circle cx="40" cy="32" r="2.2" fill={def.accentColor} />
          <circle cx="31" cy="43" r="1.9" fill={def.accentColor} />
          <circle cx="49" cy="43" r="1.9" fill={def.accentColor} />
          <line x1="40" y1="52" x2="40" y2="62" stroke={def.accentColor} strokeWidth="1.8" />
        </g>
      )}

      {/* P3: Crimson Reaper — Gothic Shield, Crossed Twin Scythes & Tactical Visor Skull */}
      {clamped === 3 && (
        <g>
          {/* Twin Swept Scythe Blades */}
          <path d="M12,14 Q40,6 68,26 L61,32 Q40,16 18,22 Z" fill={`url(#${gMain})`} />
          <path d="M68,14 Q40,6 12,26 L19,32 Q40,16 62,22 Z" fill={`url(#${gMain})`} opacity="0.85" />
          {/* Serrated Shield */}
          <polygon points="40,11 63,23 58,56 40,73 22,56 17,23" fill={`url(#${gDark})`} stroke={`url(#${gMain})`} strokeWidth="2.8" />
          <polygon points="40,16 57,26 53,53 40,66 27,53 23,26" fill={`url(#${gGlow})`} />
          {/* Stylized Geometric Tactical Skull Visor */}
          <polygon points="40,22 52,30 50,45 45,54 35,54 30,45 28,30" fill={`url(#${gMain})`} />
          <polygon points="32,34 38.5,37 33,40" fill="#090d14" />
          <polygon points="48,34 41.5,37 47,40" fill="#090d14" />
          <polygon points="40,41 42.5,45.5 37.5,45.5" fill="#090d14" />
          <line x1="36" y1="49" x2="36" y2="54" stroke="#090d14" strokeWidth="1.6" />
          <line x1="40" y1="49" x2="40" y2="54" stroke="#090d14" strokeWidth="1.6" />
          <line x1="44" y1="49" x2="44" y2="54" stroke="#090d14" strokeWidth="1.6" />
        </g>
      )}

      {/* P4: Cobalt Sentinel — Octagonal Aegis Fortress, Radar Rings & Crossed Halberds */}
      {clamped === 4 && (
        <g>
          <line x1="12" y1="12" x2="68" y2="68" stroke={`url(#${gMain})`} strokeWidth="4" />
          <line x1="68" y1="12" x2="12" y2="68" stroke={`url(#${gMain})`} strokeWidth="4" />
          <polygon points="28,8 52,8 70,26 70,50 52,70 28,70 10,50 10,26" fill={`url(#${gDark})`} stroke={`url(#${gMain})`} strokeWidth="2.8" />
          <circle cx="40" cy="39" r="21" fill={`url(#${gGlow})`} stroke={def.accentColor} strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="5 3" />
          {/* Bastion Tower & Diamond Core */}
          <polygon points="40,17 55,39 40,61 25,39" fill={`url(#${gMain})`} />
          <polygon points="40,25 48,39 40,53 32,39" fill="#090d14" />
          <polygon points="40,31 44.5,39 40,47 35.5,39" fill={def.accentColor} />
          <line x1="16" y1="39" x2="25" y2="39" stroke={def.accentColor} strokeWidth="2" />
          <line x1="55" y1="39" x2="64" y2="39" stroke={def.accentColor} strokeWidth="2" />
        </g>
      )}

      {/* P5: Obsidian Hawk — Multi-Feathered Raptor Wings, Pentagon Medallion & Star Crest */}
      {clamped === 5 && (
        <g>
          {/* Swept Layered Raptor Wings */}
          <polygon points="4,18 32,27 28,36 8,30" fill={`url(#${gMain})`} />
          <polygon points="7,34 30,38 28,46 12,43" fill={def.primaryColor} />
          <polygon points="13,48 31,48 30,55 18,56" fill={def.primaryColor} opacity="0.78" />
          <polygon points="76,18 48,27 52,36 72,30" fill={`url(#${gMain})`} />
          <polygon points="73,34 50,38 52,46 68,43" fill={def.primaryColor} />
          <polygon points="67,48 49,48 50,55 62,56" fill={def.primaryColor} opacity="0.78" />
          {/* Central Obsidian Pentagon */}
          <polygon points="40,10 60,26 53,62 40,72 27,62 20,26" fill={`url(#${gDark})`} stroke={`url(#${gMain})`} strokeWidth="2.6" />
          <polygon points="40,18 52,29 47,55 40,63 33,55 28,29" fill={`url(#${gGlow})`} />
          {/* Hawk Peak & Indigo Star */}
          <polygon points="40,21 49,34 40,45 31,34" fill={`url(#${gMain})`} />
          <polygon points={starPts(40, 34, 5.2, 2.3)} fill="#090d14" />
          <polyline points="30,50 40,58 50,50" fill="none" stroke={def.accentColor} strokeWidth="2.4" />
        </g>
      )}

      {/* P6: Solar Valkyrie — 8-Ray Sunburst, Gilded Valkyrie Wings & Radiant Helm Core */}
      {clamped === 6 && (
        <g>
          <polygon points={starPts(40, 40, 36, 21, 8)} fill={`url(#${gMain})`} opacity="0.88" />
          <circle cx="40" cy="40" r="23" fill={`url(#${gDark})`} stroke={def.accentColor} strokeWidth="2.4" />
          <circle cx="40" cy="40" r="18" fill={`url(#${gGlow})`} stroke={def.primaryColor} strokeOpacity="0.6" strokeWidth="1" />
          {/* Valkyrie Winged Crest */}
          <polygon points="18,28 33,34 31,45 20,41" fill={def.accentColor} />
          <polygon points="62,28 47,34 49,45 60,41" fill={def.accentColor} />
          <polygon points="40,19 48,36 40,60 32,36" fill={`url(#${gMain})`} stroke="#090d14" strokeWidth="1.2" />
          <polygon points={starPts(40, 38, 6.2, 2.7, 4)} fill="#fef9c3" />
        </g>
      )}

      {/* P7: Phantom Warlord — Spiked Amethyst Crown, Twin War-Blades & Faceted Gem */}
      {clamped === 7 && (
        <g>
          <polygon points="40,3 48,18 65,11 58,28 75,38 58,48 64,66 47,59 40,76 33,59 16,66 22,48 5,38 22,28 15,11 32,18" fill={`url(#${gMain})`} opacity="0.82" />
          <polygon points="40,12 61,27 56,56 40,68 24,56 19,27" fill={`url(#${gDark})`} stroke={def.accentColor} strokeWidth="2.2" />
          <polygon points="40,19 54,30 50,51 40,60 30,51 26,30" fill={`url(#${gGlow})`} />
          {/* Warlord Crown + Faceted Amethyst */}
          <polygon points="29,28 34,21 40,26 46,21 51,28 48,34 32,34" fill={def.accentColor} />
          <polygon points="40,36 50,45 40,57 30,45" fill={`url(#${gMain})`} stroke={def.accentColor} strokeWidth="1.2" />
          <polygon points="40,40 44.5,45.5 40,52 35.5,45.5" fill="#faf5ff" />
        </g>
      )}

      {/* P8: Titanium Sovereign — Machined Octagon, Laurel Wreath & Cyan Reactor Trident */}
      {clamped === 8 && (
        <g>
          {/* Outer Titanium Laurel Arcs */}
          <path d="M18,60 A28,28 0 0,1 18,20" fill="none" stroke={`url(#${gMain})`} strokeWidth="4.2" strokeDasharray="6 3" strokeLinecap="round" />
          <path d="M62,20 A28,28 0 0,1 62,60" fill="none" stroke={`url(#${gMain})`} strokeWidth="4.2" strokeDasharray="6 3" strokeLinecap="round" />
          {/* Machined Octagon Shield */}
          <polygon points="30,10 50,10 66,26 66,52 50,70 30,70 14,52 14,26" fill={`url(#${gDark})`} stroke={`url(#${gMain})`} strokeWidth="2.8" />
          <polygon points="32,16 48,16 60,28 60,50 48,63 32,63 20,50 20,28" fill={`url(#${gGlow})`} stroke="rgba(165,243,252,0.35)" strokeWidth="1" />
          {/* Sovereign Trident */}
          <polygon points="40,18 45,28 42.5,58 37.5,58 35,28" fill={`url(#${gMain})`} />
          <polyline points="27,26 27,39 53,39 53,26" fill="none" stroke={def.accentColor} strokeWidth="3.2" strokeLinejoin="miter" />
          <polygon points="40,32 45,39 40,46 35,39" fill="#ecfeff" />
        </g>
      )}

      {/* P9: Apex Overlord — Double-Winged Phoenix Crest, Jagged Crown & Crimson Star */}
      {clamped === 9 && (
        <g>
          {/* Twin Swept Overlord Pinions */}
          <polygon points="4,14 26,24 22,38 6,32" fill={`url(#${gMain})`} />
          <polygon points="76,14 54,24 58,38 74,32" fill={`url(#${gMain})`} />
          <polygon points="8,42 26,44 28,57 14,60" fill={def.primaryColor} />
          <polygon points="72,42 54,44 52,57 66,60" fill={def.primaryColor} />
          {/* Jagged Apex Crest */}
          <polygon points="40,5 52,18 62,15 58,56 40,75 22,56 18,15 28,18" fill={`url(#${gDark})`} stroke={`url(#${gMain})`} strokeWidth="2.8" />
          <polygon points="40,13 54,24 51,52 40,66 29,52 26,24" fill={`url(#${gGlow})`} />
          {/* Overlord 6-Point Star + Twin Chevrons */}
          <polygon points={starPts(40, 35, 13, 5.8, 6)} fill={`url(#${gMain})`} stroke={def.accentColor} strokeWidth="1" />
          <circle cx="40" cy="35" r="4.2" fill="#090d14" stroke={def.accentColor} strokeWidth="1.5" />
          <polyline points="29,54 40,62 51,54" fill="none" stroke={def.accentColor} strokeWidth="2.6" />
        </g>
      )}

      {/* P10: Prestige Master — Imperial Laurel Wreath, 12-Ray Gold Starburst, Crown & Diamond Core */}
      {clamped === 10 && (
        <g>
          {/* 12-Point Celestial Starburst */}
          <polygon points={starPts(40, 40, 38, 25, 12)} fill={`url(#${gMain})`} opacity="0.92" />
          {/* Braided Sovereign Laurel Ring */}
          <circle cx="40" cy="40" r="28" fill={`url(#${gDark})`} stroke={def.accentColor} strokeWidth="2.6" />
          <circle cx="40" cy="40" r="24" fill={`url(#${gGlow})`} stroke={def.primaryColor} strokeWidth="1.6" strokeDasharray="4 2" />
          {/* Twin Master Wings */}
          <polygon points="15,30 30,36 28,48 16,44" fill={def.accentColor} />
          <polygon points="65,30 50,36 52,48 64,44" fill={def.accentColor} />
          {/* Imperial Crown Peak */}
          <polygon points="27,25 32,16 40,22 48,16 53,25 50,30 30,30" fill="#fef08a" stroke="#b45309" strokeWidth="1" />
          {/* Central Vanguard Zero Master Diamond */}
          <polygon points="40,29 51,41 40,61 29,41" fill={`url(#${gMain})`} stroke="#fef9c3" strokeWidth="1.4" />
          <polygon points="40,35 45.5,41.5 40,53 34.5,41.5" fill="#090d14" />
          <polygon points={starPts(40, 42, 4.4, 2, 4)} fill="#fef9c3" />
          {/* Triple Crown Gems */}
          <circle cx="32.5" cy="24" r="1.4" fill="#f59e0b" />
          <circle cx="40" cy="24" r="1.7" fill="#fbbf24" />
          <circle cx="47.5" cy="24" r="1.4" fill="#f59e0b" />
        </g>
      )}
    </svg>
  );
};

export const PrestigeBadge: React.FC<PrestigeBadgeProps> = ({
  prestige,
  level = 1,
  size = 'md',
  showLabel = false,
  locked = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const sizeClass = SIZE_PX[size];
  const isPrestiged = prestige > 0;
  const tierDef = isPrestiged ? getPrestigeTier(prestige) : null;
  const rankTitle = getRankTitle(level);

  const ariaLabel = isPrestiged && tierDef
    ? `Prestige ${tierDef.tier} ${tierDef.name}, Level ${level}`
    : `Level ${level} ${rankTitle}`;

  return (
    <span
      className={`inline-flex items-center gap-2 select-none ${className}`}
      title={ariaLabel}
      aria-label={ariaLabel}
    >
      {isPrestiged && tierDef ? (
        <PrestigeTierSvg tier={tierDef.tier} uid={uid} className={sizeClass} locked={locked} />
      ) : (
        <MilitaryRankSvg level={level} uid={uid} className={sizeClass} />
      )}

      {showLabel && (
        <span className={`flex flex-col leading-tight ${LABEL_TEXT_SIZE[size]}`}>
          {isPrestiged && tierDef ? (
            <>
              <span className="font-semibold text-white whitespace-nowrap" style={{ color: tierDef.accentColor }}>
                {tierDef.name}
              </span>
              <span className="font-mono-num text-[10px] text-slate-400 uppercase tracking-wider whitespace-nowrap">
                Prestige {tierDef.tier} · LVL {level}
              </span>
            </>
          ) : (
            <>
              <span className="font-semibold text-slate-100 whitespace-nowrap">{rankTitle}</span>
              <span className="font-mono-num text-[10px] text-slate-400 uppercase tracking-wider whitespace-nowrap">
                Level {level}
              </span>
            </>
          )}
        </span>
      )}
    </span>
  );
};

// ============================================================================
// InputGlyph — Automatic KBM Keycap / Xbox Badge / PlayStation Vector Symbol
// ============================================================================

export interface InputGlyphProps {
  action: GamepadActionKey;
  device: InputDeviceKind;
  layout?: ControllerLayout;
  className?: string;
}

const PsFaceSymbol: React.FC<{ symbol: '□' | '△' | '○' | '✕' }> = ({ symbol }) => {
  if (symbol === '□') {
    return (
      <svg viewBox="0 0 16 16" className="w-3 h-3" aria-hidden="true">
        <rect x="3.2" y="3.2" width="9.6" height="9.6" rx="0.8" fill="none" stroke="#f472b6" strokeWidth="2" />
      </svg>
    );
  }
  if (symbol === '△') {
    return (
      <svg viewBox="0 0 16 16" className="w-3 h-3" aria-hidden="true">
        <polygon points="8,2.6 13.4,12.6 2.6,12.6" fill="none" stroke="#34d399" strokeWidth="1.9" strokeLinejoin="round" />
      </svg>
    );
  }
  if (symbol === '○') {
    return (
      <svg viewBox="0 0 16 16" className="w-3 h-3" aria-hidden="true">
        <circle cx="8" cy="8" r="4.9" fill="none" stroke="#fb7185" strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" className="w-3 h-3" aria-hidden="true">
      <path d="M3.6,3.6 L12.4,12.4 M12.4,3.6 L3.6,12.4" stroke="#60a5fa" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
};

const HUD_ACTION_TO_KEYBIND: Partial<Record<GamepadActionKey, KeybindAction>> = {
  jump: 'jump',
  crouch: 'crouchSlide',
  sprint: 'sprint',
  reload: 'reload',
  swap: 'swapWeapon',
  melee: 'melee',
  lethal: 'lethal',
  tactical: 'tactical',
  scoreboard: 'scoreboard',
};

export const InputGlyph: React.FC<InputGlyphProps & { keybinds?: KeybindMap }> = ({
  action,
  device,
  layout = 'default',
  className = '',
  keybinds,
}) => {
  const mappedKb = device === 'kbm' && keybinds ? HUD_ACTION_TO_KEYBIND[action] : undefined;
  const glyph = mappedKb && keybinds?.[mappedKb] ? formatKeyCode(keybinds[mappedKb]) : getActionGlyph(action, device, layout);

  // PlayStation Face & Shoulder/Trigger Badges
  if (device === 'playstation') {
    if (glyph === '□' || glyph === '△' || glyph === '○' || glyph === '✕') {
      return (
        <span
          className={`inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#111622] border border-white/25 shadow-[inset_0_1px_1px_rgba(255,255,255,0.18)] shrink-0 ${className}`}
          aria-label={glyph}
        >
          <PsFaceSymbol symbol={glyph} />
        </span>
      );
    }

    const isTrigger = glyph === 'L2' || glyph === 'R2';
    const isBumper = glyph === 'L1' || glyph === 'R1';
    return (
      <span
        className={`inline-flex items-center justify-center font-mono-num font-bold text-[10px] leading-none px-1.5 py-1 bg-[#141a28] text-slate-100 border border-slate-400/40 shrink-0 ${
          isTrigger ? 'rounded-t-md rounded-b-sm' : isBumper ? 'rounded-full px-2' : 'rounded'
        } ${className}`}
      >
        {glyph}
      </span>
    );
  }

  // Xbox & Generic Controller Badges
  if (device === 'xbox' || device === 'generic') {
    const faceStyles: Record<string, string> = {
      A: 'bg-emerald-500/20 border-emerald-400/75 text-emerald-300',
      B: 'bg-rose-500/20 border-rose-400/75 text-rose-300',
      X: 'bg-sky-500/20 border-sky-400/75 text-sky-300',
      Y: 'bg-amber-400/20 border-amber-300/80 text-amber-200',
    };

    if (glyph in faceStyles) {
      return (
        <span
          className={`inline-flex items-center justify-center w-5 h-5 rounded-full font-mono-num font-bold text-[10px] leading-none border shrink-0 ${faceStyles[glyph]} ${className}`}
        >
          {glyph}
        </span>
      );
    }

    if (glyph === 'MENU') {
      return (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#151c2a] border border-white/25 text-[9px] font-mono-num font-bold text-slate-200 shrink-0 ${className}`}
        >
          <svg viewBox="0 0 12 10" className="w-2.5 h-2.5" aria-hidden="true">
            <line x1="1" y1="2" x2="11" y2="2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="1" y1="5" x2="11" y2="5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="1" y1="8" x2="11" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          MENU
        </span>
      );
    }

    if (glyph === 'VIEW') {
      return (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#151c2a] border border-white/25 text-[9px] font-mono-num font-bold text-slate-200 shrink-0 ${className}`}
        >
          <svg viewBox="0 0 12 10" className="w-2.5 h-2.5" aria-hidden="true">
            <rect x="1" y="1" width="6" height="5" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <rect x="4.5" y="3.5" width="6.5" height="5.5" fill="#151c2a" stroke="currentColor" strokeWidth="1.3" />
          </svg>
          VIEW
        </span>
      );
    }

    const isBumper = glyph === 'LB' || glyph === 'RB';
    const isTrigger = glyph === 'LT' || glyph === 'RT';
    return (
      <span
        className={`inline-flex items-center justify-center font-mono-num font-bold text-[10px] leading-none px-1.5 py-1 bg-[#141b29] text-slate-100 border border-white/30 shrink-0 ${
          isBumper ? 'rounded-t-lg rounded-b-sm px-2' : isTrigger ? 'rounded-b-md rounded-t-sm' : 'rounded-full px-1.5'
        } ${className}`}
      >
        {glyph}
      </span>
    );
  }

  // Keyboard & Mouse Crisp Keycap
  return (
    <kbd
      className={`inline-flex items-center justify-center min-w-[22px] px-1.5 py-0.5 rounded-sm bg-[#141716] border border-[rgba(214,205,184,0.22)] border-b-2 border-b-[rgba(214,205,184,0.34)] text-[10px] font-mono-num font-bold tracking-wide text-[#e8e4da] leading-tight shrink-0 ${className}`}
    >
      {glyph}
    </kbd>
  );
};
