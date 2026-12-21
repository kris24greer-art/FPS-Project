import React, { useEffect, useId, useState } from 'react';
import { MapPreset } from '../types/game';
import { hasMapCardAsset, onAssetManifestLoaded } from '../utils/assetManifest';

/**
 * Ultra-crisp layered UHD tactical crest & title lockup for VANGUARD ZERO.
 * Uses per-instance SVG gradient IDs so multiple lockups never collide.
 */
export const VanguardEmblem: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const uid = useId().replace(/:/g, '');
  const gradGold = `vz-gold-${uid}`;
  const gradMetal = `vz-metal-${uid}`;
  const gradGlow = `vz-glow-${uid}`;

  if (compact) {
    return (
      <div className="flex items-center gap-3 select-none">
        <svg viewBox="0 0 40 40" className="w-8 h-8 shrink-0 drop-shadow-[0_0_8px_rgba(245,158,11,0.28)]" aria-hidden="true">
          <defs>
            <linearGradient id={gradGold} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="48%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id={gradMetal} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e2636" />
              <stop offset="100%" stopColor="#0a0e16" />
            </linearGradient>
          </defs>
          {/* Outer armored hexagonal crest */}
          <polygon
            points="20,2 37,10.5 32,34 20,38.5 8,34 3,10.5"
            fill={`url(#${gradMetal})`}
            stroke={`url(#${gradGold})`}
            strokeWidth="1.6"
            strokeLinejoin="miter"
          />
          {/* Inner hairline tactical bevel */}
          <polygon
            points="20,5.5 33,12 29,31.2 20,35 11,31.2 7,12"
            fill="none"
            stroke="rgba(148,163,184,0.25)"
            strokeWidth="0.75"
          />
          {/* Winged Vanguard chevron */}
          <polygon points="20,9 30,15.2 20,32 10,15.2" fill={`url(#${gradGold})`} />
          {/* Precision Zero inner aperture */}
          <polygon points="20,13.8 24.4,16.8 20,25.2 15.6,16.8" fill="#090d14" />
          {/* Sky telemetry ticks */}
          <line x1="6" y1="20" x2="10.5" y2="20" stroke="#38bdf8" strokeWidth="1.2" />
          <line x1="29.5" y1="20" x2="34" y2="20" stroke="#38bdf8" strokeWidth="1.2" />
        </svg>
        <span className="font-display text-2xl font-bold tracking-[0.15em] text-[#f4f7fb] uppercase whitespace-nowrap">
          Vanguard <span className="text-amber-400">Zero</span>
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4 select-none">
      <svg
        viewBox="0 0 72 72"
        className="w-14 h-14 md:w-16 md:h-16 shrink-0 drop-shadow-[0_0_16px_rgba(245,158,11,0.28)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradGold} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="45%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          <linearGradient id={gradMetal} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1c2434" />
            <stop offset="55%" stopColor="#101520" />
            <stop offset="100%" stopColor="#080b11" />
          </linearGradient>
          <radialGradient id={gradGlow} cx="50%" cy="35%" r="55%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Outer metallic crest */}
        <polygon
          points="36,3 66,18.5 57.5,58 36,68.5 14.5,58 6,18.5"
          fill={`url(#${gradMetal})`}
          stroke={`url(#${gradGold})`}
          strokeWidth="2.1"
        />
        <polygon points="36,3 66,18.5 57.5,58 36,68.5 14.5,58 6,18.5" fill={`url(#${gradGlow})`} />

        {/* Secondary machined armor plate */}
        <polygon
          points="36,9 59.5,21.5 52.5,53.5 36,62 19.5,53.5 12.5,21.5"
          fill="none"
          stroke="rgba(226,232,240,0.2)"
          strokeWidth="1"
        />

        {/* Upper precision tactical wing notches */}
        <polyline
          points="16,20 26,15 36,19 46,15 56,20"
          fill="none"
          stroke="rgba(56,189,248,0.55)"
          strokeWidth="1.1"
        />

        {/* Primary V-Chevron Emblem */}
        <polygon points="36,15.5 52,25.5 36,55 20,25.5" fill={`url(#${gradGold})`} />
        {/* Machined dark inner bevel */}
        <polygon points="36,21.5 45,27 36,46.5 27,27" fill="#0b0f17" />
        {/* Inner amber diamond reticle */}
        <polygon points="36,26.5 40,29.5 36,38.5 32,29.5" fill={`url(#${gradGold})`} opacity="0.92" />

        {/* Lateral telemetry crosshair ticks */}
        <line x1="10" y1="36" x2="19.5" y2="36" stroke="#38bdf8" strokeWidth="1.5" />
        <line x1="52.5" y1="36" x2="62" y2="36" stroke="#38bdf8" strokeWidth="1.5" />
        <circle cx="19.5" cy="36" r="1.4" fill="#38bdf8" />
        <circle cx="52.5" cy="36" r="1.4" fill="#38bdf8" />

        {/* Corner micro-rivets */}
        <circle cx="36" cy="11.5" r="1.2" fill="#fde68a" />
        <circle cx="36" cy="59.5" r="1.2" fill="#f59e0b" />
      </svg>

      <div>
        <h1 className="font-display text-5xl md:text-6xl font-bold tracking-[0.13em] leading-none text-[#f6f8fc] uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
          Vanguard <span className="text-amber-400">Zero</span>
        </h1>
        <div className="mt-1.5 flex items-center gap-2.5">
          <span className="h-[1px] w-6 bg-amber-400/70" aria-hidden="true" />
          <p className="text-xs md:text-sm text-slate-300 tracking-[0.16em] uppercase font-medium">
            Tactical Multiplayer Arena
          </p>
        </div>
      </div>
    </div>
  );
};

export interface MapThumbnailProps {
  map: MapPreset;
  className?: string;
}

/**
 * High-detail tactical map card preview.
 * Checks `hasMapCardAsset(map.id)` from `src/utils/assetManifest.ts` first:
 * - If the Colab-generated `/assets/maps/<id>.webp` exists in manifest.json, renders it with
 *   graceful fallback to the UHD vector blueprint SVG on load error (zero 404 console errors).
 * - Otherwise renders an upgraded, biome-tailored high-detail tactical blueprint SVG.
 */
export const MapThumbnailSvg: React.FC<MapThumbnailProps> = ({
  map,
  className = 'w-full h-24',
}) => {
  const uid = useId().replace(/:/g, '');
  const [manifestVersion, setManifestVersion] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [map.id]);

  useEffect(() => {
    return onAssetManifestLoaded(() => {
      setManifestVersion((v) => v + 1);
    });
  }, []);

  // Re-evaluated whenever manifest loads or map.id changes
  const useWebpAsset = manifestVersion >= 0 && hasMapCardAsset(map.id) && !imgFailed;

  if (useWebpAsset) {
    return (
      <div className={`relative overflow-hidden bg-[#0c1018] ${className}`}>
        <img
          src={`/assets/maps/${map.id}.webp`}
          alt={`${map.name} tactical preview`}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,11,17,0.12) 0%, rgba(8,11,17,0.06) 55%, rgba(8,11,17,0.72) 100%)',
          }}
        />
        <span className="absolute top-1.5 right-2 font-mono-num text-[9px] tracking-widest uppercase text-slate-200/80 bg-[#0b0f17]/75 px-1.5 py-0.5 rounded border border-white/10 pointer-events-none">
          SAT // {map.seed}
        </span>
      </div>
    );
  }

  const s = map.seed;
  const blocks = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const hash = Math.sin(s * 12.9898 + i * 78.233) * 43758.5453;
    const f = hash - Math.floor(hash);
    const hash2 = Math.sin(s * 41.12 + i * 19.77) * 29111.12;
    const f2 = hash2 - Math.floor(hash2);
    return {
      x: 24 + f * 156,
      y: 24 + f2 * 52,
      w: 15 + ((i * 7 + s) % 24),
      h: 9 + ((i * 5 + s) % 15),
    };
  });

  const bgId = `map-bg-${map.id}-${uid}`;
  const glowId = `map-glow-${map.id}-${uid}`;

  const renderSkyline = () => {
    switch (map.biome) {
      case 'desert':
        return 'M0,58 L28,46 L52,52 L84,36 L112,48 L142,32 L176,47 L220,39 L220,104 L0,104 Z';
      case 'arctic':
        return 'M0,56 L36,34 L68,48 L108,24 L148,44 L184,28 L220,42 L220,104 L0,104 Z';
      case 'suburb':
        return 'M0,58 L18,58 L28,44 L38,58 L64,58 L64,48 L80,36 L96,48 L96,58 L128,58 L142,40 L156,58 L182,58 L194,45 L206,58 L220,58 L220,104 L0,104 Z';
      case 'coastal':
        return 'M0,54 L26,54 L26,28 L31,28 L52,42 L52,54 L94,54 L94,44 L132,44 L132,54 L168,54 L168,26 L173,26 L196,40 L196,54 L220,54 L220,104 L0,104 Z';
      default:
        return 'M0,54 L24,54 L24,38 L46,38 L46,54 L76,54 L76,28 L104,28 L104,50 L132,50 L132,34 L162,34 L162,52 L188,52 L188,36 L208,36 L208,54 L220,54 L220,104 L0,104 Z';
    }
  };

  const renderPlanOverlay = () => {
    if (map.id === 'ironbox') {
      return (
        <g>
          <rect x="58" y="23" width="24" height="36" fill="#9e362e" stroke="#f8fafc" strokeOpacity="0.28" strokeWidth="0.9" />
          <rect x="128" y="22" width="40" height="20" fill="#2a5a85" stroke="#f8fafc" strokeOpacity="0.28" strokeWidth="0.9" />
          <rect x="52" y="64" width="40" height="20" fill="#c49433" stroke="#f8fafc" strokeOpacity="0.28" strokeWidth="0.9" />
          <rect x="136" y="48" width="24" height="36" fill="#4f6342" stroke="#f8fafc" strokeOpacity="0.28" strokeWidth="0.9" />
          <rect x="102" y="44" width="16" height="16" fill="#8f6b44" stroke="#f59e0b" strokeWidth="1.1" />
        </g>
      );
    }
    if (map.id === 'culdesac') {
      return (
        <g>
          <rect x="30" y="34" width="32" height="36" fill="#3b4d63" stroke="#e2e8f0" strokeOpacity="0.32" strokeWidth="0.9" />
          <rect x="158" y="34" width="32" height="36" fill="#63513b" stroke="#e2e8f0" strokeOpacity="0.32" strokeWidth="0.9" />
          <ellipse cx="110" cy="52" rx="28" ry="18" fill="none" stroke="rgba(245,158,11,0.45)" strokeWidth="1.1" strokeDasharray="3 2" />
          <rect x="98" y="46" width="24" height="12" rx="2" fill="#d97706" fillOpacity="0.65" stroke="#fde68a" strokeWidth="0.8" />
        </g>
      );
    }
    if (map.id === 'bazaar') {
      return (
        <g>
          <rect x="36" y="24" width="36" height="16" fill="#8f6a44" stroke="#fde68a" strokeOpacity="0.3" strokeWidth="0.8" />
          <rect x="148" y="24" width="36" height="16" fill="#8f6a44" stroke="#fde68a" strokeOpacity="0.3" strokeWidth="0.8" />
          <rect x="36" y="66" width="36" height="16" fill="#7a5837" stroke="#fde68a" strokeOpacity="0.3" strokeWidth="0.8" />
          <rect x="148" y="66" width="36" height="16" fill="#7a5837" stroke="#fde68a" strokeOpacity="0.3" strokeWidth="0.8" />
          <circle cx="110" cy="52" r="13" fill="rgba(56,189,248,0.22)" stroke="#f59e0b" strokeWidth="1" />
        </g>
      );
    }
    if (map.id === 'freight') {
      return (
        <g>
          {[32, 68, 134, 170].map((x) => (
            <rect
              key={x}
              x={x}
              y="24"
              width="16"
              height="56"
              fill="rgba(30,41,59,0.88)"
              stroke="#38bdf8"
              strokeOpacity="0.38"
              strokeWidth="0.85"
            />
          ))}
          <line x1="20" y1="52" x2="200" y2="52" stroke="#f59e0b" strokeOpacity="0.4" strokeWidth="1.2" strokeDasharray="5 3" />
        </g>
      );
    }
    if (map.id === 'neon_terminal') {
      return (
        <g>
          <polygon points="56,30 164,30 176,52 164,74 56,74 44,52" fill="rgba(15,23,42,0.75)" stroke="#38bdf8" strokeOpacity="0.55" strokeWidth="1" />
          <line x1="20" y1="30" x2="56" y2="30" stroke="#38bdf8" strokeWidth="2" strokeOpacity="0.65" />
          <line x1="164" y1="74" x2="200" y2="74" stroke="#f59e0b" strokeWidth="2" strokeOpacity="0.65" />
          <rect x="96" y="42" width="28" height="20" fill="rgba(56,189,248,0.2)" stroke="#7dd3fc" strokeWidth="0.9" />
        </g>
      );
    }

    return (
      <g>
        {blocks.map((b, idx) => (
          <rect
            key={idx}
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h}
            fill={idx % 2 === 0 ? 'rgba(18,24,36,0.85)' : map.accentColor}
            fillOpacity={idx % 2 === 0 ? 0.88 : 0.42}
            stroke="rgba(226,232,240,0.26)"
            strokeWidth="0.75"
          />
        ))}
      </g>
    );
  };

  return (
    <div className={`relative overflow-hidden bg-[#0c1018] ${className}`}>
      <svg
        viewBox="0 0 220 104"
        className="w-full h-full block"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={map.skyColor} stopOpacity="0.82" />
            <stop offset="52%" stopColor={map.fogColor} stopOpacity="0.58" />
            <stop offset="100%" stopColor="#0b0f17" stopOpacity="0.98" />
          </linearGradient>
          <radialGradient id={glowId} cx="50%" cy="50%" r="52%">
            <stop offset="0%" stopColor={map.accentColor} stopOpacity="0.24" />
            <stop offset="100%" stopColor={map.accentColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="220" height="104" fill={`url(#${bgId})`} />
        <rect width="220" height="104" fill={`url(#${glowId})`} />

        {/* Tactical coordinate grid */}
        <g stroke="rgba(255,255,255,0.08)" strokeWidth="0.55">
          <line x1="0" y1="26" x2="220" y2="26" />
          <line x1="0" y1="52" x2="220" y2="52" />
          <line x1="0" y1="78" x2="220" y2="78" />
          <line x1="44" y1="0" x2="44" y2="104" />
          <line x1="88" y1="0" x2="88" y2="104" />
          <line x1="110" y1="0" x2="110" y2="104" strokeDasharray="2 3" stroke="rgba(255,255,255,0.14)" />
          <line x1="132" y1="0" x2="132" y2="104" />
          <line x1="176" y1="0" x2="176" y2="104" />
        </g>

        {/* Biome horizon silhouette */}
        <path d={renderSkyline()} fill="rgba(9,13,20,0.62)" />

        {/* Tactical lane vector line */}
        <path
          d="M44,52 Q77,32 110,52 T176,52"
          fill="none"
          stroke="rgba(226,232,240,0.2)"
          strokeWidth="0.85"
          strokeDasharray="3 3"
        />

        {/* Map-specific tactical blueprint geometry */}
        {renderPlanOverlay()}

        {/* Objective markers A / B / C */}
        <g fontFamily="JetBrains Mono, ui-monospace, monospace" fontSize="7.5" fontWeight="700" textAnchor="middle">
          <circle cx="44" cy="52" r="9.5" fill="none" stroke="rgba(56,189,248,0.45)" strokeWidth="0.8" />
          <circle cx="44" cy="52" r="6.8" fill="#0ea5e9" fillOpacity="0.92" />
          <text x="44" y="54.8" fill="#080c12">A</text>

          <circle cx="110" cy="52" r="10.2" fill="none" stroke="rgba(245,158,11,0.5)" strokeWidth="0.85" />
          <circle cx="110" cy="52" r="7.2" fill="#f59e0b" fillOpacity="0.95" />
          <text x="110" y="54.8" fill="#080c12">B</text>

          <circle cx="176" cy="52" r="9.5" fill="none" stroke="rgba(249,115,22,0.45)" strokeWidth="0.8" />
          <circle cx="176" cy="52" r="6.8" fill="#f97316" fillOpacity="0.92" />
          <text x="176" y="54.8" fill="#080c12">C</text>
        </g>

        {/* Corner framing brackets + telemetry label */}
        <g stroke="rgba(248,250,252,0.35)" strokeWidth="0.9" fill="none">
          <polyline points="5,13 5,5 13,5" />
          <polyline points="207,5 215,5 215,13" />
          <polyline points="5,91 5,99 13,99" />
          <polyline points="207,99 215,99 215,91" />
        </g>
        <text
          x="10"
          y="14"
          fontFamily="JetBrains Mono, ui-monospace, monospace"
          fontSize="5.8"
          fill="rgba(226,232,240,0.62)"
          letterSpacing="0.8"
        >
          {map.biome.toUpperCase()} // {map.size.toUpperCase()}
        </text>
        <text
          x="210"
          y="14"
          textAnchor="end"
          fontFamily="JetBrains Mono, ui-monospace, monospace"
          fontSize="5.8"
          fill="rgba(251,191,36,0.72)"
          letterSpacing="0.7"
        >
          SEC-{map.seed}
        </text>
      </svg>
    </div>
  );
};

/** Alias export for callers preferring `MapThumbnailCard`. */
export const MapThumbnailCard = MapThumbnailSvg;
