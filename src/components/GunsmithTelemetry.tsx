import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Crosshair,
  Lock,
  Sparkles,
  TrendingDown,
  TrendingUp,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AttachmentOption,
  DEFAULT_ATTACHMENTS,
  DEFAULT_SECONDARY_ATTACHMENTS,
  computeEffectiveWeaponStats,
} from '../data/weapons';
import {
  AttachmentDeltaItem,
  AttachmentSlotKey,
  ImpactSeverity,
  analyzeAttachmentCandidate,
  analyzeBuildStacking,
  compareWeaponBuilds,
  computeScaledRecoilPattern,
  computeTtkCurve,
  getSlotOptions,
} from '../game/gunsmith';
import {
  EffectiveWeaponStats,
  RecoilPoint,
  TtkPoint,
  WeaponAttachments,
  WeaponClass,
  WeaponDef,
} from '../types/game';

// ============================================================================
// Shared Helpers
// ============================================================================

function attachmentsEqual(a: WeaponAttachments, b: WeaponAttachments): boolean {
  return (
    a.optic === b.optic &&
    a.barrel === b.barrel &&
    a.muzzle === b.muzzle &&
    a.grip === b.grip &&
    a.mag === b.mag &&
    a.rearGrip === b.rearGrip &&
    a.camo === b.camo
  );
}

function getStockAttachmentsForWeapon(weapon: WeaponDef): WeaponAttachments {
  const isSec = weapon.weaponClass === 'Handgun' || weapon.weaponClass === 'Launcher';
  return isSec
    ? { ...DEFAULT_SECONDARY_ATTACHMENTS }
    : {
        ...DEFAULT_ATTACHMENTS,
        optic: weapon.weaponClass === 'Sniper' ? 'sniper_8x' : 'iron',
        grip: 'none',
      };
}

function severityBadgeClass(sev: ImpactSeverity, isPro: boolean): string {
  if (sev === 'Major') {
    return isPro
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
      : 'bg-rose-500/20 text-rose-300 border-rose-400/40';
  }
  if (sev === 'Moderate') {
    return isPro
      ? 'bg-teal-500/15 text-teal-300 border-teal-400/35'
      : 'bg-amber-500/20 text-amber-300 border-amber-400/40';
  }
  return 'bg-slate-500/15 text-slate-300 border-white/15';
}

// ============================================================================
// Interactive TTK-over-Distance Chart (SVG, 0m–80m)
// ============================================================================

interface TtkDistanceChartProps {
  primaryCurve: TtkPoint[];
  overlayCurve?: TtkPoint[] | null;
  primaryLabel?: string;
  overlayLabel?: string;
  overlayDashed?: boolean;
  height?: number;
}

export const TtkDistanceChart: React.FC<TtkDistanceChartProps> = ({
  primaryCurve,
  overlayCurve = null,
  primaryLabel = 'Equipped',
  overlayLabel = 'Preview',
  overlayDashed = true,
  height = 168,
}) => {
  const uid = useId().replace(/:/g, '');
  const [hitZone, setHitZone] = useState<'body' | 'head'>('body');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 440;
  const H = 172;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const getMs = (pt: TtkPoint) => (hitZone === 'body' ? pt.bodyMs : pt.headMs);
  const getDmg = (pt: TtkPoint) => (hitZone === 'body' ? pt.bodyDmg : pt.headDmg);

  const maxMs = useMemo(() => {
    let peak = 250;
    for (const pt of primaryCurve) peak = Math.max(peak, getMs(pt));
    if (overlayCurve) {
      for (const pt of overlayCurve) peak = Math.max(peak, getMs(pt));
    }
    // Round up cleanly to nearest 100ms step
    const stepped = Math.ceil((peak * 1.12) / 100) * 100;
    return Math.max(300, Math.min(2600, stepped));
  }, [primaryCurve, overlayCurve, hitZone]);

  const xForDist = (dist: number) => padL + (Math.max(0, Math.min(80, dist)) / 80) * plotW;
  const yForMs = (ms: number) => padT + plotH - (Math.max(0, Math.min(maxMs, ms)) / maxMs) * plotH;

  const buildPolyline = (pts: TtkPoint[]) =>
    pts.map((pt) => `${xForDist(pt.dist).toFixed(1)},${yForMs(getMs(pt)).toFixed(1)}`).join(' ');

  const primaryLine = buildPolyline(primaryCurve);
  const primaryArea =
    primaryCurve.length > 0
      ? `${xForDist(primaryCurve[0].dist).toFixed(1)},${(padT + plotH).toFixed(1)} ${primaryLine} ${xForDist(
          primaryCurve[primaryCurve.length - 1].dist,
        ).toFixed(1)},${(padT + plotH).toFixed(1)}`
      : '';
  const overlayLine = overlayCurve ? buildPolyline(overlayCurve) : '';

  const yTicks = [0, Math.round(maxMs * 0.25), Math.round(maxMs * 0.5), Math.round(maxMs * 0.75), maxMs];
  const xTicks = [0, 20, 40, 60, 80];

  const activePt = hoverIdx !== null ? primaryCurve[hoverIdx] : null;
  const activeOverlayPt = hoverIdx !== null && overlayCurve ? overlayCurve[hoverIdx] : null;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const clampedDist = Math.max(0, Math.min(80, ((relX - padL) / plotW) * 80));
    const nearestIdx = Math.max(
      0,
      Math.min(primaryCurve.length - 1, Math.round(clampedDist / 5)),
    );
    setHoverIdx(nearestIdx);
  };

  const areaGradId = `ttk-area-${uid}`;

  return (
    <div className="flex flex-col gap-2 bg-[#0d1119]/92 border border-white/12 rounded-md p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200">
            TTK vs Distance
          </span>
          <span className="text-[10px] font-mono-num text-slate-400">0m–80m</span>
        </div>

        <div className="flex items-center gap-2">
          {/* Legend */}
          <div className="hidden sm:flex items-center gap-2.5 text-[10px] font-mono-num text-slate-400 mr-1">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
              {primaryLabel}
            </span>
            {overlayCurve && (
              <span className="flex items-center gap-1 text-sky-300">
                <span
                  className={`w-2.5 h-0.5 inline-block ${
                    overlayDashed ? 'border-t border-dashed border-sky-400' : 'bg-sky-400'
                  }`}
                />
                {overlayLabel}
              </span>
            )}
          </div>

          {/* Body / Headshot Toggle Pill */}
          <div
            role="group"
            aria-label="TTK hit zone"
            className="inline-flex items-center bg-[#090d14] border border-white/12 rounded p-0.5"
          >
            <button
              type="button"
              onClick={() => setHitZone('body')}
              className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded transition-colors cursor-pointer ${
                hitZone === 'body'
                  ? 'bg-amber-500 text-[#090d14]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Body
            </button>
            <button
              type="button"
              onClick={() => setHitZone('head')}
              className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded transition-colors cursor-pointer ${
                hitZone === 'head'
                  ? 'bg-amber-500 text-[#090d14]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Headshot
            </button>
          </div>
        </div>
      </div>

      {/* Interactive SVG Plot */}
      <div className="relative w-full" style={{ height }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-full block select-none cursor-crosshair"
          preserveAspectRatio="none"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverIdx(null)}
          role="img"
          aria-label={`Time to kill chart from 0 to 80 meters (${hitZone})`}
        >
          <defs>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid + Y Axis Labels */}
          {yTicks.map((tick) => {
            const y = yForMs(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="0.75"
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                  fontSize="8.5"
                  fill="rgba(148,163,184,0.85)"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Vertical Grid + X Axis Labels */}
          {xTicks.map((dist) => {
            const x = xForDist(dist);
            return (
              <g key={dist}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke="rgba(255,255,255,0.07)"
                  strokeWidth="0.75"
                />
                <text
                  x={x}
                  y={H - 8}
                  textAnchor="middle"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                  fontSize="8.5"
                  fill="rgba(148,163,184,0.85)"
                >
                  {dist}m
                </text>
              </g>
            );
          })}

          {/* Area Fill Under Primary Curve */}
          {primaryArea && <polygon points={primaryArea} fill={`url(#${areaGradId})`} />}

          {/* Primary Curve */}
          {primaryLine && (
            <polyline
              points={primaryLine}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2.1"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Overlay Curve (Hover Preview or Compare Weapon B) */}
          {overlayLine && (
            <polyline
              points={overlayLine}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2"
              strokeDasharray={overlayDashed ? '5 3' : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Hover Vertical Crosshair + Active Nodes */}
          {activePt && (
            <g>
              <line
                x1={xForDist(activePt.dist)}
                y1={padT}
                x2={xForDist(activePt.dist)}
                y2={padT + plotH}
                stroke="rgba(248,250,252,0.35)"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <circle
                cx={xForDist(activePt.dist)}
                cy={yForMs(getMs(activePt))}
                r="3.8"
                fill="#f59e0b"
                stroke="#090d14"
                strokeWidth="1.5"
              />
              {activeOverlayPt && (
                <circle
                  cx={xForDist(activeOverlayPt.dist)}
                  cy={yForMs(getMs(activeOverlayPt))}
                  r="3.5"
                  fill="#38bdf8"
                  stroke="#090d14"
                  strokeWidth="1.5"
                />
              )}
            </g>
          )}
        </svg>

        {/* Crisp Floating Hover Tooltip */}
        {activePt && (
          <div
            className="absolute top-1.5 pointer-events-none z-10 px-2.5 py-1.5 rounded bg-[#080c14]/95 border border-white/15 backdrop-blur-md text-[11px] font-mono-num shadow-lg"
            style={{
              left: activePt.dist > 50 ? '12%' : 'auto',
              right: activePt.dist > 50 ? 'auto' : '4%',
            }}
          >
            <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-0.5">
              Range {activePt.dist}m · {hitZone === 'body' ? 'Chest' : 'Head'}
            </div>
            <div className="flex items-center justify-between gap-3 text-amber-300">
              <span>{primaryLabel}</span>
              <span className="font-semibold">
                {getMs(activePt)}ms ({getDmg(activePt)} dmg)
              </span>
            </div>
            {activeOverlayPt && (
              <div className="flex items-center justify-between gap-3 text-sky-300 mt-0.5">
                <span>{overlayLabel}</span>
                <span className="font-semibold">
                  {getMs(activeOverlayPt)}ms{' '}
                  {getMs(activeOverlayPt) !== getMs(activePt) && (
                    <span
                      className={
                        getMs(activeOverlayPt) < getMs(activePt) ? 'text-emerald-400' : 'text-rose-400'
                      }
                    >
                      ({getMs(activeOverlayPt) - getMs(activePt) > 0 ? '+' : ''}
                      {getMs(activeOverlayPt) - getMs(activePt)}ms)
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Interactive 2D Recoil Plot Preview (SVG, Shots 1–20)
// ============================================================================

interface RecoilPlotChartProps {
  primaryPattern: RecoilPoint[];
  overlayPattern?: RecoilPoint[] | null;
  primaryStats?: { vert: number; horiz: number };
  overlayStats?: { vert: number; horiz: number } | null;
  primaryLabel?: string;
  overlayLabel?: string;
  height?: number;
}

export const RecoilPlotChart: React.FC<RecoilPlotChartProps> = ({
  primaryPattern,
  overlayPattern = null,
  primaryStats,
  overlayStats = null,
  primaryLabel = 'Equipped',
  overlayLabel = 'Preview',
  height = 168,
}) => {
  const [hoveredShot, setHoveredShot] = useState<RecoilPoint | null>(null);

  const W = 220;
  const H = 172;
  const padX = 24;
  const padTop = 18;
  const padBot = 24;

  const bounds = useMemo(() => {
    let maxAbsX = 2.2;
    let maxY = 5.5;
    const scan = (pts: RecoilPoint[]) => {
      for (const p of pts) {
        maxAbsX = Math.max(maxAbsX, Math.abs(p.x));
        maxY = Math.max(maxY, p.y);
      }
    };
    scan(primaryPattern);
    if (overlayPattern) scan(overlayPattern);
    return {
      maxAbsX: maxAbsX * 1.24,
      maxY: maxY * 1.15,
    };
  }, [primaryPattern, overlayPattern]);

  const toSvgX = (x: number) => W * 0.5 + (x / bounds.maxAbsX) * ((W - padX * 2) * 0.5);
  const toSvgY = (y: number) => H - padBot - (Math.max(0, y) / bounds.maxY) * (H - padTop - padBot);

  const primaryLine = primaryPattern
    .map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.y).toFixed(1)}`)
    .join(' ');
  const overlayLine = overlayPattern
    ? overlayPattern.map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.y).toFixed(1)}`).join(' ')
    : '';

  const originX = toSvgX(0);
  const originY = toSvgY(0);

  return (
    <div className="flex flex-col gap-2 bg-[#0d1119]/92 border border-white/12 rounded-md p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200">
          2D Recoil Plot
        </span>
        {primaryStats ? (
          <div className="flex items-center gap-2 text-[10px] font-mono-num text-slate-400">
            <span>
              V {primaryStats.vert.toFixed(2)}°
              {overlayStats && Math.abs(overlayStats.vert - primaryStats.vert) >= 0.01 && (
                <span
                  className={
                    overlayStats.vert < primaryStats.vert ? 'text-emerald-400 ml-0.5' : 'text-rose-400 ml-0.5'
                  }
                >
                  →{overlayStats.vert.toFixed(2)}°
                </span>
              )}
            </span>
            <span>·</span>
            <span>
              H {primaryStats.horiz.toFixed(2)}°
              {overlayStats && Math.abs(overlayStats.horiz - primaryStats.horiz) >= 0.01 && (
                <span
                  className={
                    overlayStats.horiz < primaryStats.horiz ? 'text-emerald-400 ml-0.5' : 'text-rose-400 ml-0.5'
                  }
                >
                  →{overlayStats.horiz.toFixed(2)}°
                </span>
              )}
            </span>
          </div>
        ) : (
          <span className="text-[10px] font-mono-num text-slate-400">Shots 1–20</span>
        )}
      </div>

      <div className="relative w-full" style={{ height }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-full block select-none"
          role="img"
          aria-label="2D vertical and horizontal shot-by-shot recoil pattern plot"
        >
          {/* Center vertical axis + horizontal reference bands */}
          <line
            x1={originX}
            y1={padTop}
            x2={originX}
            y2={H - padBot + 6}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="0.85"
            strokeDasharray="2 3"
          />
          {[0.25, 0.5, 0.75, 1].map((frac) => {
            const gy = toSvgY(bounds.maxY * frac);
            return (
              <line
                key={frac}
                x1={padX}
                y1={gy}
                x2={W - padX}
                y2={gy}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="0.7"
              />
            );
          })}
          {/* Baseline */}
          <line
            x1={padX}
            y1={originY}
            x2={W - padX}
            y2={originY}
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="0.9"
          />

          {/* Shot #1 Anchor Crosshair */}
          <g stroke="rgba(245,158,11,0.55)" strokeWidth="0.9">
            <line x1={originX - 7} y1={originY} x2={originX + 7} y2={originY} />
            <line x1={originX} y1={originY - 7} x2={originX} y2={originY + 7} />
          </g>

          {/* Ghost Hover Preview / Compare Weapon B Recoil Overlay */}
          {overlayPattern && overlayLine && (
            <g opacity="0.88">
              <polyline
                points={overlayLine}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.5"
                strokeDasharray="4 2.5"
              />
              {overlayPattern.map((pt) => (
                <circle
                  key={`ov-${pt.shot}`}
                  cx={toSvgX(pt.x)}
                  cy={toSvgY(pt.y)}
                  r={pt.shot === 1 ? 2.8 : 2.1}
                  fill="#38bdf8"
                  fillOpacity="0.65"
                />
              ))}
            </g>
          )}

          {/* Primary Recoil Polyline */}
          {primaryLine && (
            <polyline
              points={primaryLine}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="1.75"
              strokeOpacity="0.85"
            />
          )}

          {/* Primary Shot Dots (1–20) */}
          {primaryPattern.map((pt, idx) => {
            const cx = toSvgX(pt.x);
            const cy = toSvgY(pt.y);
            const t = idx / Math.max(1, primaryPattern.length - 1);
            const fill = pt.shot === 1 ? '#fef08a' : t > 0.65 ? '#f97316' : '#f59e0b';
            const showNum = pt.shot === 1 || pt.shot === 5 || pt.shot === 10 || pt.shot === 15 || pt.shot === 20;
            const isHovered = hoveredShot?.shot === pt.shot;
            return (
              <g
                key={pt.shot}
                onPointerEnter={() => setHoveredShot(pt)}
                onPointerLeave={() => setHoveredShot(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 4.4 : pt.shot === 1 ? 3.4 : 2.4}
                  fill={fill}
                  stroke="#090d14"
                  strokeWidth="0.9"
                />
                {showNum && (
                  <text
                    x={cx + (pt.x >= 0 ? 5.5 : -5.5)}
                    y={cy + 2.5}
                    textAnchor={pt.x >= 0 ? 'start' : 'end'}
                    fontFamily="JetBrains Mono, ui-monospace, monospace"
                    fontSize="7"
                    fill="rgba(226,232,240,0.72)"
                  >
                    {pt.shot}
                  </text>
                )}
              </g>
            );
          })}

          <text
            x={originX}
            y={H - 6}
            textAnchor="middle"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
            fontSize="7.5"
            fill="rgba(148,163,184,0.75)"
          >
            SHOT #1 ANCHOR · {primaryLabel.toUpperCase()}
            {overlayPattern ? ` vs ${overlayLabel.toUpperCase()}` : ''}
          </text>
        </svg>

        {hoveredShot && (
          <div className="absolute top-1.5 right-2 pointer-events-none px-2 py-1 rounded bg-[#080c14]/95 border border-white/15 text-[10px] font-mono-num text-amber-300">
            Shot #{hoveredShot.shot} · X {hoveredShot.x >= 0 ? '+' : ''}
            {hoveredShot.x.toFixed(2)}° · Y +{hoveredShot.y.toFixed(2)}°
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Gunsmith Telemetry Panel (10-Spec Grid + TTK Curve + 2D Recoil Plot)
// ============================================================================

export interface GunsmithTelemetryProps {
  weapon: WeaponDef;
  attachments: WeaponAttachments;
  previewAttachments: WeaponAttachments;
  allWeapons: WeaponDef[];
  onOpenCompare: () => void;
}

interface SpecCardDef {
  label: string;
  valueText: string;
  deltaText: string | null;
  deltaGood: boolean;
  subText?: string;
}

function buildTenSpecs(
  base: EffectiveWeaponStats,
  preview: EffectiveWeaponStats,
  hasPreview: boolean,
): SpecCardDef[] {
  const fmtDelta = (
    diff: number,
    higherIsBetter: boolean,
    format: (d: number) => string,
    eps = 0.005,
  ): { deltaText: string | null; deltaGood: boolean } => {
    if (!hasPreview || Math.abs(diff) < eps) return { deltaText: null, deltaGood: true };
    return {
      deltaText: format(diff),
      deltaGood: higherIsBetter ? diff > 0 : diff < 0,
    };
  };

  const adsBaseMs = Math.round(base.adsTime * 1000);
  const adsPrevMs = Math.round(preview.adsTime * 1000);

  return [
    {
      label: 'Damage (C / M / L)',
      valueText: `${base.damageClose} / ${base.damageMid} / ${base.damageLong}`,
      subText: base.pellets > 1 ? `${base.damage}×${base.pellets} pellets` : `${base.headshotMult.toFixed(2)}× HS`,
      deltaText: null,
      deltaGood: true,
    },
    {
      label: 'Fire Rate',
      valueText: `${base.rpm} RPM`,
      subText: `TTK ${base.ttkMs === 0 ? '1-Shot' : `${base.ttkMs}ms`}`,
      deltaText: null,
      deltaGood: true,
    },
    {
      label: 'Mag Size',
      valueText: `${base.magSize} rds`,
      ...fmtDelta(preview.magSize - base.magSize, true, (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`, 0.5),
    },
    {
      label: 'Reserve Ammo',
      valueText: `${base.reserveAmmo} rds`,
      ...fmtDelta(preview.reserveAmmo - base.reserveAmmo, true, (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`, 0.5),
    },
    {
      label: 'Reload Time',
      valueText: `${base.reloadTime.toFixed(2)} s`,
      ...fmtDelta(preview.reloadTime - base.reloadTime, false, (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}s`, 0.01),
    },
    {
      label: 'ADS Time',
      valueText: `${adsBaseMs} ms`,
      ...fmtDelta(adsPrevMs - adsBaseMs, false, (d) => `${d > 0 ? '+' : ''}${Math.round(d)}ms`, 1),
    },
    {
      label: 'Sprint-to-Fire',
      valueText: `${base.sprintToFireMs} ms`,
      ...fmtDelta(
        preview.sprintToFireMs - base.sprintToFireMs,
        false,
        (d) => `${d > 0 ? '+' : ''}${Math.round(d)}ms`,
        1,
      ),
    },
    {
      label: 'Move Speed',
      valueText: `${base.movementSpeedMs.toFixed(2)} m/s`,
      ...fmtDelta(
        preview.movementSpeedMs - base.movementSpeedMs,
        true,
        (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)}`,
        0.01,
      ),
    },
    {
      label: 'Muzzle Velocity',
      valueText: `${base.muzzleVelocity} m/s`,
      ...fmtDelta(
        preview.muzzleVelocity - base.muzzleVelocity,
        true,
        (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
        1,
      ),
    },
    {
      label: 'Effective Range',
      valueText: `${base.effectiveRangeM.toFixed(1)} m`,
      ...fmtDelta(
        preview.effectiveRangeM - base.effectiveRangeM,
        true,
        (d) => `${d > 0 ? '+' : ''}${d.toFixed(1)}m`,
        0.1,
      ),
    },
  ];
}

export const GunsmithTelemetry: React.FC<GunsmithTelemetryProps> = ({
  weapon,
  attachments,
  previewAttachments,
  allWeapons,
  onOpenCompare,
}) => {
  const isPreviewing = !attachmentsEqual(attachments, previewAttachments);

  const baseStats = useMemo(
    () => computeEffectiveWeaponStats(weapon, attachments),
    [weapon, attachments],
  );
  const previewStats = useMemo(
    () => (isPreviewing ? computeEffectiveWeaponStats(weapon, previewAttachments) : baseStats),
    [weapon, previewAttachments, isPreviewing, baseStats],
  );

  const primaryTtk = useMemo(() => computeTtkCurve(weapon, attachments), [weapon, attachments]);
  const previewTtk = useMemo(
    () => (isPreviewing ? computeTtkCurve(weapon, previewAttachments) : null),
    [weapon, previewAttachments, isPreviewing],
  );

  const primaryRecoil = useMemo(
    () => computeScaledRecoilPattern(weapon, attachments),
    [weapon, attachments],
  );
  const previewRecoil = useMemo(
    () => (isPreviewing ? computeScaledRecoilPattern(weapon, previewAttachments) : null),
    [weapon, previewAttachments, isPreviewing],
  );

  const buildStackingWarning = useMemo(
    () => analyzeBuildStacking(weapon, isPreviewing ? previewAttachments : attachments),
    [weapon, attachments, previewAttachments, isPreviewing],
  );

  const specs = useMemo(
    () => buildTenSpecs(baseStats, previewStats, isPreviewing),
    [baseStats, previewStats, isPreviewing],
  );

  return (
    <div className="flex flex-col gap-3">
      {/* Telemetry Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-300 flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5 text-amber-400" />
            Ballistic Telemetry
          </span>
          {(isPreviewing ? previewStats.suppressed : baseStats.suppressed) && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 text-[10px] font-mono-num uppercase text-sky-300">
              <VolumeX className="w-3 h-3" />
              Suppressed
            </span>
          )}
          {buildStackingWarning && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/45 text-[10px] font-mono-num font-semibold text-amber-300">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              {buildStackingWarning}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenCompare}
          disabled={allWeapons.length < 2}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#141b28] hover:bg-[#1c2638] border border-sky-400/35 hover:border-sky-400/70 text-[11px] font-semibold text-sky-200 transition-colors cursor-pointer disabled:opacity-40"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
          Compare Weapon
        </button>
      </div>

      {/* Exact 10-Spec Numeric Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {specs.map((spec) => (
          <div
            key={spec.label}
            className="flex flex-col justify-between bg-[#0d1119]/92 border border-white/10 rounded px-2.5 py-2"
          >
            <span className="text-[10px] uppercase tracking-wider text-slate-400 truncate">
              {spec.label}
            </span>
            <div className="mt-1 flex items-baseline justify-between gap-1">
              <span className="font-mono-num text-xs font-semibold text-slate-100 whitespace-nowrap">
                {spec.valueText}
              </span>
              {spec.deltaText && (
                <span
                  className={`font-mono-num text-[10px] font-bold whitespace-nowrap ${
                    spec.deltaGood ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {spec.deltaText}
                </span>
              )}
            </div>
            {spec.subText && !spec.deltaText && (
              <span className="font-mono-num text-[9px] text-slate-500 truncate mt-0.5">
                {spec.subText}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Interactive TTK Chart + 2D Recoil Plot */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-7">
          <TtkDistanceChart
            primaryCurve={primaryTtk}
            overlayCurve={previewTtk}
            primaryLabel="Equipped"
            overlayLabel="Preview"
            overlayDashed
            height={162}
          />
        </div>
        <div className="xl:col-span-5">
          <RecoilPlotChart
            primaryPattern={primaryRecoil}
            overlayPattern={previewRecoil}
            primaryStats={{ vert: baseStats.recoilVertical, horiz: baseStats.recoilHorizontal }}
            overlayStats={
              isPreviewing
                ? { vert: previewStats.recoilVertical, horiz: previewStats.recoilHorizontal }
                : null
            }
            primaryLabel="Equipped"
            overlayLabel="Preview"
            height={162}
          />
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Smart Attachment Pros/Cons + Verdict Card
// ============================================================================

export interface SmartAttachmentCardProps {
  weapon: WeaponDef;
  attachments: WeaponAttachments;
  slot: AttachmentSlotKey;
  candidateId: string;
  optionName: string;
  optionDesc?: string;
  isEquipped?: boolean;
  isLocked?: boolean;
  unlockLevel?: number;
}

export const SmartAttachmentCard: React.FC<SmartAttachmentCardProps> = ({
  weapon,
  attachments,
  slot,
  candidateId,
  optionName,
  optionDesc,
  isEquipped = false,
  isLocked = false,
  unlockLevel,
}) => {
  const analysis = useMemo(
    () => analyzeAttachmentCandidate(weapon, attachments, slot, candidateId),
    [weapon, attachments, slot, candidateId],
  );

  const renderDeltaRow = (item: AttachmentDeltaItem) => (
    <div
      key={`${item.statKey}-${item.isPro ? 'p' : 'c'}`}
      className="flex items-center justify-between gap-2 text-[11px] py-0.5"
    >
      <div className="flex items-center gap-1.5 min-w-0">
        {item.isPro ? (
          <TrendingUp className="w-3 h-3 text-emerald-400 shrink-0" />
        ) : (
          <TrendingDown className="w-3 h-3 text-rose-400 shrink-0" />
        )}
        <span className={item.isPro ? 'text-emerald-200 truncate' : 'text-rose-200 truncate'}>
          <span className="font-mono-num font-semibold">{item.pctText}</span> {item.label}{' '}
          <span className="font-mono-num text-slate-400">({item.rawText})</span>
        </span>
      </div>
      <span
        className={`px-1.5 py-0.5 rounded border text-[9px] font-mono-num uppercase tracking-wider shrink-0 ${severityBadgeClass(
          item.severity,
          item.isPro,
        )}`}
      >
        {item.severity}
      </span>
    </div>
  );

  return (
    <div className="bg-[#0d1119]/95 border border-white/14 rounded-md p-3 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white truncate">{optionName}</span>
            {isEquipped && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[9px] font-mono-num uppercase text-amber-300">
                Equipped
              </span>
            )}
            {isLocked && unlockLevel && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/35 text-[9px] font-mono-num uppercase text-rose-300">
                <Lock className="w-2.5 h-2.5" />
                LVL {unlockLevel}
              </span>
            )}
          </div>
          {optionDesc && <p className="text-[11px] text-slate-400 mt-0.5">{optionDesc}</p>}
        </div>

        {analysis.stackingWarning && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-[10px] font-mono-num font-semibold text-amber-300">
            <AlertTriangle className="w-3 h-3 shrink-0" />
            {analysis.stackingWarning}
          </span>
        )}
      </div>

      {/* Pros / Cons Columns */}
      {(analysis.pros.length > 0 || analysis.cons.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-white/8">
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] font-mono-num uppercase tracking-wider text-emerald-400/90 mb-0.5">
              Pros
            </span>
            {analysis.pros.length > 0 ? (
              analysis.pros.map(renderDeltaRow)
            ) : (
              <span className="text-[11px] text-slate-500 italic">No stat gains</span>
            )}
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] font-mono-num uppercase tracking-wider text-rose-400/90 mb-0.5">
              Cons
            </span>
            {analysis.cons.length > 0 ? (
              analysis.cons.map(renderDeltaRow)
            ) : (
              <span className="text-[11px] text-slate-500 italic">No stat penalties</span>
            )}
          </div>
        </div>
      )}

      {/* One-Line Smart Verdict */}
      <div className="flex items-start gap-2 px-2.5 py-1.5 rounded bg-[#131926] border-l-2 border-amber-400 text-[11px] text-slate-200">
        <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
        <span>
          <strong className="text-amber-300 font-semibold">Verdict:</strong> {analysis.verdict}
        </span>
      </div>
    </div>
  );
};

// ============================================================================
// Attachment Slot Panel (Interactive Candidate List + Live Hover Preview)
// ============================================================================

export interface AttachmentSlotPanelProps {
  slot: Exclude<AttachmentSlotKey, 'camo'>;
  slotLabel: string;
  weapon: WeaponDef;
  equippedId: string;
  hoveredId: string | null;
  attachments: WeaponAttachments;
  isOptionUnlocked: (unlockLevel?: number) => boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

export const AttachmentSlotPanel: React.FC<AttachmentSlotPanelProps> = ({
  slot,
  slotLabel,
  weapon,
  equippedId,
  hoveredId,
  attachments,
  isOptionUnlocked,
  onSelect,
  onHover,
}) => {
  const options = getSlotOptions(slot) as AttachmentOption<string>[];
  const inspectedId = hoveredId ?? equippedId;
  const inspectedOption = options.find((o) => o.id === inspectedId) ?? options[0];
  const inspectedUnlocked = isOptionUnlocked(inspectedOption?.unlockLevel);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
          {slotLabel} Options
        </span>
        <span className="text-[10px] font-mono-num text-slate-400">
          Hover any module for live 3D &amp; ballistic delta
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {options.map((opt) => {
          const isEquipped = opt.id === equippedId;
          const isHovered = opt.id === hoveredId;
          const unlocked = isOptionUnlocked(opt.unlockLevel);

          return (
            <button
              key={opt.id}
              type="button"
              onMouseEnter={() => onHover(opt.id)}
              onFocus={() => onHover(opt.id)}
              onMouseLeave={() => onHover(null)}
              onClick={() => {
                if (unlocked) onSelect(opt.id);
              }}
              aria-disabled={!unlocked}
              className={`text-left px-3 py-2.5 rounded border transition-all flex flex-col justify-between gap-1 ${
                isEquipped
                  ? 'bg-[#1a2233] border-amber-400 text-white shadow-[0_0_12px_rgba(245,158,11,0.14)]'
                  : isHovered
                  ? 'bg-[#161e2e] border-sky-400/70 text-white'
                  : unlocked
                  ? 'bg-[#0f141e] border-white/10 text-slate-200 hover:border-white/25'
                  : 'bg-[#0b0f17] border-white/8 text-slate-400 opacity-75'
              } ${unlocked ? 'cursor-pointer' : 'cursor-not-allowed'}`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-semibold truncate">{opt.name}</span>
                {isEquipped ? (
                  <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : !unlocked && opt.unlockLevel ? (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/30 text-[9px] font-mono-num text-rose-300 shrink-0">
                    <Lock className="w-2.5 h-2.5" />
                    LVL {opt.unlockLevel}
                  </span>
                ) : null}
              </div>
              <span className="text-[10px] text-slate-400 line-clamp-2 leading-snug">
                {opt.desc}
              </span>
            </button>
          );
        })}
      </div>

      {inspectedOption && (
        <SmartAttachmentCard
          weapon={weapon}
          attachments={attachments}
          slot={slot}
          candidateId={inspectedOption.id}
          optionName={inspectedOption.name}
          optionDesc={inspectedOption.desc}
          isEquipped={inspectedOption.id === equippedId}
          isLocked={!inspectedUnlocked}
          unlockLevel={inspectedOption.unlockLevel}
        />
      )}
    </div>
  );
};

// ============================================================================
// Weapon Compare Modal (Native <dialog> per Modern Web Guidance)
// ============================================================================

export interface WeaponCompareModalProps {
  open: boolean;
  weaponA: WeaponDef;
  attachmentsA: WeaponAttachments;
  allWeapons: WeaponDef[];
  onClose: () => void;
}

export const WeaponCompareModal: React.FC<WeaponCompareModalProps> = ({
  open,
  weaponA,
  attachmentsA,
  allWeapons,
  onClose,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [classFilter, setClassFilter] = useState<WeaponClass | 'ALL'>('ALL');

  const defaultRivalId = useMemo(() => {
    const sameClass = allWeapons.find(
      (w) => w.weaponClass === weaponA.weaponClass && w.id !== weaponA.id,
    );
    if (sameClass) return sameClass.id;
    return allWeapons.find((w) => w.id !== weaponA.id)?.id ?? weaponA.id;
  }, [allWeapons, weaponA.id, weaponA.weaponClass]);

  const [weaponBId, setWeaponBId] = useState<string>(defaultRivalId);

  useEffect(() => {
    if (open) {
      setWeaponBId((prev) =>
        allWeapons.some((w) => w.id === prev && w.id !== weaponA.id) ? prev : defaultRivalId,
      );
    }
  }, [open, weaponA.id, defaultRivalId, allWeapons]);

  // Open / close native modal dialog cleanly via showModal()
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (open) {
      if (!dlg.open) {
        dlg.showModal();
      }
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open]);

  // Progressive fallback for browsers lacking native `closedby="any"` light dismiss
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    const handleClose = () => {
      dlg.returnValue = '';
      onClose();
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
  }, [onClose]);

  const weaponB = useMemo(
    () => allWeapons.find((w) => w.id === weaponBId) ?? allWeapons[0] ?? weaponA,
    [allWeapons, weaponBId, weaponA],
  );

  const filteredRivals = useMemo(() => {
    if (classFilter === 'ALL') return allWeapons;
    return allWeapons.filter((w) => w.weaponClass === classFilter);
  }, [allWeapons, classFilter]);

  const attachmentsB = useMemo(() => getStockAttachmentsForWeapon(weaponB), [weaponB]);

  const comparison = useMemo(
    () => compareWeaponBuilds(weaponA, attachmentsA, weaponB, attachmentsB),
    [weaponA, attachmentsA, weaponB, attachmentsB],
  );

  const classes: (WeaponClass | 'ALL')[] = [
    'ALL',
    'AR',
    'SMG',
    'Shotgun',
    'LMG',
    'Sniper',
    'Marksman',
    'Handgun',
    'Launcher',
  ];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto w-[min(96vw,1120px)] max-h-[92vh] bg-[#0b0f17] text-slate-100 border border-white/15 rounded-lg p-0 shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm open:flex open:flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-white/12 bg-[#090d14] shrink-0">
        <div>
          <h1
            id={titleId}
            className="font-display text-2xl font-bold tracking-[0.1em] uppercase text-white leading-none"
          >
            Weapon Ballistic Comparison
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Side-by-side comparison · Your custom <span className="text-amber-300 font-semibold">{weaponA.name}</span>{' '}
            vs any weapon in the 40-gun roster
          </p>
        </div>

        <button
          type="button"
          autoFocus
          onClick={() => dialogRef.current?.close()}
          aria-label="Close weapon comparison dialog"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#151c29] hover:bg-[#1e283b] border border-white/15 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
          Close
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4">
        {/* Opponent Picker Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#101622] border border-white/12 rounded-md p-3.5">
          <div className="flex items-center gap-4">
            <div className="flex flex-col">
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-amber-400">
                Build A · Custom
              </span>
              <span className="font-display text-xl font-bold uppercase text-white leading-tight">
                {weaponA.name}
              </span>
              <span className="text-[11px] text-slate-400">
                {weaponA.weaponClass} · {comparison.winsA} stat wins
              </span>
            </div>

            <span className="font-display text-lg font-bold text-slate-500 uppercase px-2">VS</span>

            <div className="flex flex-col">
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-sky-400">
                Build B · Comparison
              </span>
              <span className="font-display text-xl font-bold uppercase text-white leading-tight">
                {weaponB.name}
              </span>
              <span className="text-[11px] text-slate-400">
                {weaponB.weaponClass} · {comparison.winsB} stat wins
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1">
              {classes.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => {
                    setClassFilter(cls);
                    if (cls !== 'ALL' && weaponB.weaponClass !== cls) {
                      const nextInClass =
                        allWeapons.find((w) => w.weaponClass === cls && w.id !== weaponA.id) ??
                        allWeapons.find((w) => w.weaponClass === cls);
                      if (nextInClass) setWeaponBId(nextInClass.id);
                    }
                  }}
                  className={`px-2 py-1 text-[10px] font-semibold rounded border transition-colors cursor-pointer ${
                    classFilter === cls
                      ? 'bg-sky-500 text-[#090d14] border-sky-400'
                      : 'bg-[#0b0f17] text-slate-300 border-white/10 hover:border-white/25'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>

            <select
              aria-label="Select weapon to compare against"
              value={weaponB.id}
              onChange={(e) => setWeaponBId(e.target.value)}
              className="bg-[#0b0f17] border border-sky-400/40 rounded px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-400 cursor-pointer min-w-48"
            >
              {filteredRivals.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.weaponClass})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Overlaid TTK Curves + Overlaid 2D Recoil Plots */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7">
            <TtkDistanceChart
              primaryCurve={comparison.ttkA}
              overlayCurve={comparison.ttkB}
              primaryLabel={weaponA.name}
              overlayLabel={weaponB.name}
              overlayDashed={false}
              height={180}
            />
          </div>
          <div className="lg:col-span-5">
            <RecoilPlotChart
              primaryPattern={comparison.recoilA}
              overlayPattern={comparison.recoilB}
              primaryStats={{
                vert: comparison.statsA.recoilVertical,
                horiz: comparison.statsA.recoilHorizontal,
              }}
              overlayStats={{
                vert: comparison.statsB.recoilVertical,
                horiz: comparison.statsB.recoilHorizontal,
              }}
              primaryLabel={weaponA.name}
              overlayLabel={weaponB.name}
              height={180}
            />
          </div>
        </div>

        {/* Exact Numeric Spec Comparison Table */}
        <div className="bg-[#0d1119]/95 border border-white/12 rounded-md overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-[#121825] text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                <th className="py-2.5 px-3.5">Metric</th>
                <th className="py-2.5 px-3.5 text-right text-amber-300">{weaponA.name}</th>
                <th className="py-2.5 px-3.5 text-center">Delta (A vs B)</th>
                <th className="py-2.5 px-3.5 text-right text-sky-300">{weaponB.name}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6 font-mono-num">
              {comparison.rows.map((row) => (
                <tr key={row.statKey} className="hover:bg-white/[0.025]">
                  <td className="py-2 px-3.5 font-sans text-slate-300 font-medium">{row.label}</td>
                  <td
                    className={`py-2 px-3.5 text-right font-semibold ${
                      row.winner === 'A' ? 'text-emerald-400 bg-emerald-500/[0.06]' : 'text-slate-200'
                    }`}
                  >
                    {row.displayA}
                  </td>
                  <td
                    className={`py-2 px-3.5 text-center text-[11px] ${
                      row.winner === 'A'
                        ? 'text-emerald-400'
                        : row.winner === 'B'
                        ? 'text-rose-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {row.deltaText}
                  </td>
                  <td
                    className={`py-2 px-3.5 text-right font-semibold ${
                      row.winner === 'B' ? 'text-sky-300 bg-sky-500/[0.06]' : 'text-slate-300'
                    }`}
                  >
                    {row.displayB}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </dialog>
  );
};
