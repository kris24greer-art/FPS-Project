import React from 'react';
import { MapPreset } from '../types/game';

/**
 * Bespoke inline SVG title lockup & tactical crest for VANGUARD ZERO.
 */
export const VanguardEmblem: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="flex items-center gap-3 select-none">
        <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <polygon points="18,2 34,10 29,32 18,35 7,32 2,10" fill="#141820" stroke="#f59e0b" strokeWidth="1.6" />
          <polygon points="18,7 27,13 18,29 9,13" fill="#f59e0b" />
          <polygon points="18,12 22,15 18,23 14,15" fill="#0b0d10" />
        </svg>
        <span className="font-display text-2xl font-bold tracking-[0.14em] text-[#f3f5f8] uppercase whitespace-nowrap">
          Vanguard <span className="text-amber-400">Zero</span>
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4 select-none">
      <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
        <polygon
          points="32,3 59,17 51,54 32,61 13,54 5,17"
          fill="#12161d"
          stroke="#f59e0b"
          strokeWidth="2.2"
        />
        <polygon points="32,10 50,20 44,48 32,53 20,48 14,20" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />
        <polygon points="32,14 46,23 32,49 18,23" fill="#f59e0b" />
        <polygon points="32,21 38,26 32,39 26,26" fill="#0b0d10" />
        <line x1="12" y1="32" x2="20" y2="32" stroke="#f59e0b" strokeWidth="1.6" />
        <line x1="44" y1="32" x2="52" y2="32" stroke="#f59e0b" strokeWidth="1.6" />
      </svg>
      <div>
        <h1 className="font-display text-5xl md:text-6xl font-bold tracking-[0.12em] leading-none text-[#f5f7fa] uppercase">
          Vanguard <span className="text-amber-400">Zero</span>
        </h1>
        <p className="mt-1.5 text-sm text-slate-300 tracking-wide">
          Tactical Online Multiplayer Arena
        </p>
      </div>
    </div>
  );
};

/**
 * Deterministic tactical map thumbnail visual rendered as crisp inline SVG
 * so all 25 map presets have distinctive, zero-404 visual map cards.
 */
export const MapThumbnailSvg: React.FC<{ map: MapPreset; className?: string }> = ({
  map,
  className = 'w-full h-24',
}) => {
  const s = map.seed;
  // Deterministic geometry blocks for tactical blueprint + atmospheric horizon
  const blocks = [0, 1, 2, 3, 4, 5].map((i) => {
    const hash = Math.sin(s * 12.9898 + i * 78.233) * 43758.5453;
    const f = hash - Math.floor(hash);
    const hash2 = Math.sin(s * 41.12 + i * 19.77) * 29111.12;
    const f2 = hash2 - Math.floor(hash2);
    return {
      x: 24 + f * 150,
      y: 26 + f2 * 56,
      w: 16 + ((i * 7 + s) % 24),
      h: 10 + ((i * 5 + s) % 16),
    };
  });

  return (
    <svg viewBox="0 0 220 104" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`bg-${map.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={map.skyColor} stopOpacity="0.85" />
          <stop offset="55%" stopColor={map.fogColor} stopOpacity="0.65" />
          <stop offset="100%" stopColor="#0f131a" stopOpacity="0.96" />
        </linearGradient>
      </defs>
      <rect width="220" height="104" fill={`url(#bg-${map.id})`} />
      {/* Tactical grid lines */}
      <g stroke="rgba(255,255,255,0.09)" strokeWidth="0.6">
        <line x1="0" y1="26" x2="220" y2="26" />
        <line x1="0" y1="52" x2="220" y2="52" />
        <line x1="0" y1="78" x2="220" y2="78" />
        <line x1="55" y1="0" x2="55" y2="104" />
        <line x1="110" y1="0" x2="110" y2="104" />
        <line x1="165" y1="0" x2="165" y2="104" />
      </g>
      {/* Horizon silhouette */}
      <path
        d={
          map.biome === 'desert'
            ? 'M0,58 L35,44 L75,54 L120,36 L175,50 L220,42 L220,104 L0,104 Z'
            : map.biome === 'arctic'
            ? 'M0,56 L45,32 L92,50 L145,26 L195,48 L220,38 L220,104 L0,104 Z'
            : 'M0,52 L28,52 L28,38 L52,38 L52,54 L88,54 L88,30 L118,30 L118,52 L162,52 L162,36 L192,36 L192,54 L220,54 L220,104 L0,104 Z'
        }
        fill="rgba(11,14,19,0.58)"
      />
      {/* Architectural cover plan overlay */}
      {map.id === 'ironbox' ? (
        <g>
          <rect x="64" y="24" width="22" height="36" fill="#96352d" stroke="#181c22" strokeWidth="1.2" />
          <rect x="128" y="24" width="38" height="20" fill="#2a557c" stroke="#181c22" strokeWidth="1.2" />
          <rect x="54" y="64" width="38" height="20" fill="#bd8e33" stroke="#181c22" strokeWidth="1.2" />
          <rect x="134" y="48" width="22" height="36" fill="#4c5c40" stroke="#181c22" strokeWidth="1.2" />
          <rect x="103" y="45" width="14" height="14" fill="#8f6b44" stroke="#f59e0b" strokeWidth="1" />
        </g>
      ) : (
        <g>
          {blocks.map((b, idx) => (
            <rect
              key={idx}
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              fill={idx % 2 === 0 ? 'rgba(20,25,34,0.82)' : map.accentColor}
              fillOpacity={idx % 2 === 0 ? 0.85 : 0.45}
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="0.8"
            />
          ))}
        </g>
      )}
      {/* Objective markers A / B / C */}
      <g fontFamily="monospace" fontSize="8" fontWeight="700" textAnchor="middle">
        <circle cx="44" cy="52" r="7" fill="rgba(14,165,233,0.85)" />
        <text x="44" y="55" fill="#0b0d10">A</text>
        <circle cx="110" cy="52" r="7" fill="rgba(245,158,11,0.9)" />
        <text x="110" y="55" fill="#0b0d10">B</text>
        <circle cx="176" cy="52" r="7" fill="rgba(249,115,22,0.85)" />
        <text x="176" y="55" fill="#0b0d10">C</text>
      </g>
    </svg>
  );
};
