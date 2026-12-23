import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Crosshair, RotateCcw, Sparkles } from 'lucide-react';
import {
  getUpgradedWeaponVisual,
  loadWeaponAdsCutout,
  loadWeaponAngleTexture,
  ProcessedAdsCutout,
  setVisualRegistryAnisotropy,
} from '../assets/visualRegistry';
import { WeaponAttachments, WeaponDef } from '../types/game';
import { updateAnimatedCamos } from '../game/realAssets';
import { buildWeaponViewmodel, BuiltWeaponModel } from '../game/viewmodel';

type PreviewAngleMode = '3d' | 'side' | 'top' | 'ads';

export interface WeaponPreview3DProps {
  weapon: WeaponDef;
  attachments: WeaponAttachments;
  isPreviewing?: boolean;
  previewLabel?: string;
  className?: string;
}

const DEFAULT_ROT_Y = Math.PI * 0.42;
const DEFAULT_ROT_X = 0.06;

/**
 * Interactive UHD 3D Weapon Turntable Preview for Create-a-Class Armory.
 * - Mounts a single WebGL context once (never torn down during hover previews).
 * - Renders at crisp HiDPI pixel ratio `Math.min(window.devicePixelRatio || 1, 2)`.
 * - Coalesces rapid hover-preview attachment swaps on animation frames and disposes
 *   previous geometry cleanly with zero flicker.
 */
export const WeaponPreview3D: React.FC<WeaponPreview3DProps> = ({
  weapon,
  attachments,
  isPreviewing = false,
  previewLabel,
  className = 'h-52',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const lastModelKeyRef = useRef<string>('');
  const pendingRafRef = useRef<number | null>(null);
  const upgradedVisual = getUpgradedWeaponVisual(weapon.id);
  const [angleMode, setAngleMode] = useState<PreviewAngleMode>('3d');
  const [anglePreviews, setAnglePreviews] = useState<{
    weaponId: string;
    sideUrl: string | null;
    topUrl: string | null;
    ads: ProcessedAdsCutout | null;
  }>({ weaponId: '', sideUrl: null, topUrl: null, ads: null });
  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    holder: THREE.Group;
    model: BuiltWeaponModel | null;
    rotY: number;
    rotX: number;
    isSoftwareWebGL: boolean;
    renderOnce: () => void;
  } | null>(null);

  // Reset angle switcher when changing to a non-upgraded weapon, and preload multi-angle cutouts for upgraded SMGs
  useEffect(() => {
    if (!upgradedVisual) {
      setAngleMode('3d');
      return;
    }
    let cancelled = false;
    void Promise.all([
      loadWeaponAngleTexture(upgradedVisual.weaponId, 'side'),
      loadWeaponAngleTexture(upgradedVisual.weaponId, 'top'),
      loadWeaponAdsCutout(upgradedVisual.weaponId),
    ]).then(([sideB, topB, adsCut]) => {
      if (cancelled) return;
      setAnglePreviews({
        weaponId: upgradedVisual.weaponId,
        sideUrl: sideB?.dataUrl ?? upgradedVisual.sideUrl,
        topUrl: topB?.dataUrl ?? upgradedVisual.topUrl,
        ads: adsCut,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [upgradedVisual]);

  // Mount WebGL canvas once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    setVisualRegistryAnisotropy(renderer.capabilities.getMaxAnisotropy());

    const w = el.clientWidth || 480;
    const h = el.clientHeight || 220;
    renderer.setSize(w, h);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(31, w / h, 0.05, 20);
    camera.position.set(0, 0.12, 1.06);
    camera.lookAt(0, 0.01, 0);

    const hemi = new THREE.HemisphereLight(0xe8e4da, 0x1a1e1b, 1.2);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d6, 2.7);
    key.position.set(2.8, 3.5, 2.6);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xc8b58a, 1.4);
    rim.position.set(-2.7, 1.9, -2.5);
    scene.add(rim);

    const warmUnder = new THREE.DirectionalLight(0xc98a2c, 0.55);
    warmUnder.position.set(0.4, -1.6, 1.2);
    scene.add(warmUnder);

    // Matte gunmetal studio turntable pedestal with weathered brass rim ring
    const discGeo = new THREE.CylinderGeometry(0.47, 0.52, 0.022, 48);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x141716,
      roughness: 0.52,
      metalness: 0.52,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.215;
    scene.add(disc);

    const ringGeo = new THREE.RingGeometry(0.41, 0.432, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc98a2c,
      transparent: true,
      opacity: 0.36,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = -0.202;
    scene.add(ring);

    const holder = new THREE.Group();
    holder.rotation.y = DEFAULT_ROT_Y;
    holder.rotation.x = DEFAULT_ROT_X;
    scene.add(holder);

    const renderOnce = () => {
      renderer.render(scene, camera);
    };

    let isSoftwareWebGL = false;
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      isSoftwareWebGL = /swiftshader|llvmpipe|software/i.test(rStr);
    } catch {
      isSoftwareWebGL = false;
    }

    sceneRef.current = {
      renderer,
      scene,
      camera,
      holder,
      model: null,
      rotY: DEFAULT_ROT_Y,
      rotX: DEFAULT_ROT_X,
      isSoftwareWebGL,
      renderOnce,
    };

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging || !sceneRef.current) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      sceneRef.current.rotY += dx * 0.012;
      sceneRef.current.rotX = Math.max(-0.48, Math.min(0.48, sceneRef.current.rotX + dy * 0.008));
      sceneRef.current.holder.rotation.y = sceneRef.current.rotY;
      sceneRef.current.holder.rotation.x = sceneRef.current.rotX;
      sceneRef.current.renderOnce();
    };
    const onPointerUp = () => {
      dragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      if (!el) return;
      const nw = el.clientWidth || 480;
      const nh = el.clientHeight || 220;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      renderOnce();
    });
    ro.observe(el);

    return () => {
      if (pendingRafRef.current !== null) {
        cancelAnimationFrame(pendingRafRef.current);
        pendingRafRef.current = null;
      }
      ro.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      if (sceneRef.current?.model) {
        sceneRef.current.holder.remove(sceneRef.current.model.root);
        sceneRef.current.model.dispose();
      }
      discGeo.dispose();
      discMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (dom.parentNode === el) el.removeChild(dom);
      sceneRef.current = null;
      lastModelKeyRef.current = '';
    };
  }, []);

  // Swap 3D weapon model smoothly whenever weapon or any attachment changes (including live hover previews)
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const modelKey = [
      weapon.id,
      attachments.optic,
      attachments.barrel,
      attachments.muzzle,
      attachments.grip,
      attachments.mag,
      attachments.rearGrip,
      attachments.camo,
    ].join('|');

    if (modelKey === lastModelKeyRef.current && ctx.model) {
      return;
    }

    if (pendingRafRef.current !== null) {
      cancelAnimationFrame(pendingRafRef.current);
    }

    pendingRafRef.current = requestAnimationFrame(() => {
      pendingRafRef.current = null;
      const activeCtx = sceneRef.current;
      if (!activeCtx) return;

      const built = buildWeaponViewmodel(weapon, attachments, {
        showArms: false,
        onGlbMounted: () => {
          const cur = sceneRef.current;
          if (!cur || cur.model !== built) return;
          built.root.position.set(0, upgradedVisual ? 0.0 : 0.012, upgradedVisual ? 0.0 : 0.04);
          cur.renderOnce();
        },
      });

      // Center & scale weapon cleanly inside preview frame, accounting for barrel length mods
      const barrelMult =
        attachments.barrel === 'long_heavy'
          ? 1.18
          : attachments.barrel === 'short_cqb'
          ? 0.84
          : attachments.barrel === 'fluted_match'
          ? 1.07
          : 1.0;
      const scale = upgradedVisual
        ? 1.28
        : weapon.weaponClass === 'Handgun'
        ? 1.85
        : weapon.weaponClass === 'Sniper'
        ? 0.9
        : weapon.weaponClass === 'LMG'
        ? 1.04
        : 1.16;

      built.root.scale.setScalar(scale);
      built.root.position.set(
        0,
        upgradedVisual ? 0.0 : 0.018,
        upgradedVisual ? 0.0 : weapon.geometry.barrelLength * barrelMult * 0.34 * scale,
      );

      const previousModel = activeCtx.model;
      activeCtx.holder.add(built.root);
      activeCtx.holder.rotation.y = activeCtx.rotY;
      activeCtx.holder.rotation.x = activeCtx.rotX;
      activeCtx.model = built;

      if (previousModel) {
        activeCtx.holder.remove(previousModel.root);
        previousModel.dispose();
      }

      lastModelKeyRef.current = modelKey;
      activeCtx.renderOnce();
    });
  }, [
    weapon,
    attachments.optic,
    attachments.barrel,
    attachments.muzzle,
    attachments.grip,
    attachments.mag,
    attachments.rearGrip,
    attachments.camo,
  ]);

  // Live 30 FPS animated camo turntable loop when dark_matter or dark_aether is active
  const isAnimatedCamo =
    attachments.camo === 'dark_matter' || attachments.camo === 'dark_aether';

  useEffect(() => {
    if (!isAnimatedCamo) return;
    let rafId = 0;
    let lastRenderTs = performance.now();
    let cancelled = false;

    const tick = (now: number) => {
      if (cancelled) return;
      rafId = requestAnimationFrame(tick);
      const ctx = sceneRef.current;
      if (!ctx || !ctx.model) return;
      const minIntervalMs = ctx.isSoftwareWebGL ? 120 : 33.3; // 30 FPS hardware, gentle pacing on software GL
      const elapsedMs = now - lastRenderTs;
      if (elapsedMs < minIntervalMs) return;
      const dt = Math.min(0.1, elapsedMs * 0.001);
      lastRenderTs = now;
      updateAnimatedCamos(dt);
      ctx.renderOnce();
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [isAnimatedCamo]);

  const handleResetView = () => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    ctx.rotY = DEFAULT_ROT_Y;
    ctx.rotX = DEFAULT_ROT_X;
    ctx.holder.rotation.y = DEFAULT_ROT_Y;
    ctx.holder.rotation.x = DEFAULT_ROT_X;
    ctx.renderOnce();
  };

  const activeAnglePreviews =
    upgradedVisual && anglePreviews.weaponId === upgradedVisual.weaponId ? anglePreviews : null;

  return (
    <div
      className={`relative w-full ${className} bg-[#0b0d0e] border ${
        isPreviewing ? 'border-[#c98a2c]/70' : 'border-[rgba(214,205,184,0.14)]'
      } rounded-sm overflow-hidden transition-colors`}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(200,181,138,0.08) 0%, rgba(20,23,22,0.22) 55%, rgba(11,13,14,0.82) 100%)',
        }}
      />
      <div
        ref={mountRef}
        className={`relative w-full h-full cursor-grab active:cursor-grabbing ${
          angleMode === '3d' ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        data-testid="armory-weapon-preview"
      />

      {/* Multi-Angle Studio Inspection Views (Side Profile, Top-Down, ADS Sight) for the 3 Upgraded SMGs */}
      {upgradedVisual && angleMode !== '3d' && (
        <div
          data-testid={`armory-weapon-angle-${angleMode}`}
          className="absolute inset-0 flex items-center justify-center overflow-hidden"
          style={{
            background:
              angleMode === 'ads'
                ? 'radial-gradient(circle at 50% 50%, #1d2220 0%, #111413 62%, #090b0c 100%)'
                : 'radial-gradient(ellipse at 50% 48%, rgba(214,205,184,0.13) 0%, rgba(20,23,22,0.65) 58%, rgba(11,13,14,0.96) 100%)',
          }}
        >
          {angleMode === 'ads' && (
            <>
              {/* Subtle range-target alignment reticle behind the transparent ADS cutout */}
              <div className="absolute inset-0 pointer-events-none opacity-25 flex items-center justify-center">
                <div className="w-full h-px bg-[#c8b58a]/40" />
              </div>
              <div className="absolute inset-0 pointer-events-none opacity-25 flex items-center justify-center">
                <div className="h-full w-px bg-[#c8b58a]/40" />
              </div>
              <div className="absolute w-12 h-12 rounded-full border border-[#c8b58a]/25 pointer-events-none" />
              <img
                src={activeAnglePreviews?.ads?.dataUrl ?? upgradedVisual.adsUrl}
                alt={`${upgradedVisual.referenceName} ADS Sight Picture`}
                className="relative w-full h-full object-contain pointer-events-none select-none"
                style={{
                  transform: `translate3d(0, ${(0.5 - (activeAnglePreviews?.ads?.sightNormY ?? upgradedVisual.adsSightNormY)) * 100}%, 0) scale(1.12)`,
                }}
              />
            </>
          )}
          {angleMode === 'side' && (
            <img
              src={activeAnglePreviews?.sideUrl ?? upgradedVisual.sideUrl}
              alt={`${upgradedVisual.referenceName} Side Profile`}
              className="max-w-[88%] max-h-[78%] object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.85)] pointer-events-none select-none"
            />
          )}
          {angleMode === 'top' && (
            <img
              src={activeAnglePreviews?.topUrl ?? upgradedVisual.topUrl}
              alt={`${upgradedVisual.referenceName} Top-Down View`}
              className="max-w-[90%] max-h-[68%] object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.85)] pointer-events-none select-none"
            />
          )}
        </div>
      )}

      {/* Multi-Angle Inspect Switcher for Upgraded Weapons */}
      {upgradedVisual && (
        <div
          data-testid="armory-weapon-angle-bar"
          className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1 p-0.5 rounded-sm bg-[#0b0d0e]/92 border border-[rgba(214,205,184,0.18)]"
        >
          {(
            [
              ['3d', '3D Orbit'],
              ['side', 'Side'],
              ['top', 'Top'],
              ['ads', 'ADS'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              data-testid={`weapon-angle-btn-${mode}`}
              onClick={() => setAngleMode(mode)}
              className={`px-2 py-0.5 rounded-sm text-[10px] font-mono-num uppercase tracking-wider font-semibold transition-colors cursor-pointer ${
                angleMode === mode
                  ? 'bg-[#c98a2c] text-[#0b0d0e]'
                  : 'text-[#c8b58a] hover:text-[#e8e4da] hover:bg-[#1a1e1b]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {isPreviewing && (
        <div
          className={`absolute ${
            upgradedVisual ? 'top-10' : 'top-2.5'
          } left-3 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-[#1a1e1b]/95 border border-[#c98a2c]/60 text-[11px] font-mono-num font-semibold text-[#c98a2c] pointer-events-none select-none`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#c98a2c]" />
          PREVIEW{previewLabel ? `: ${previewLabel}` : ''}
        </div>
      )}

      {isAnimatedCamo && (
        <div
          data-testid="armory-live-camo-badge"
          className="absolute top-2.5 right-3 z-10 flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-[#1a1e1b]/95 border border-[#c98a2c]/50 text-[10px] font-mono-num font-bold uppercase tracking-wider text-[#c8b58a] pointer-events-none select-none"
        >
          <Sparkles className="w-3 h-3 text-[#c98a2c]" />
          Live Camo
        </div>
      )}

      {upgradedVisual && !isAnimatedCamo && (
        <div className="absolute top-2.5 right-3 z-10 flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-[#141716]/92 border border-[rgba(214,205,184,0.16)] text-[10px] font-mono-num uppercase tracking-wider text-[#c8b58a] pointer-events-none select-none">
          <Crosshair className="w-3 h-3 text-[#c98a2c]" />
          {upgradedVisual.referenceName}
        </div>
      )}

      {angleMode === '3d' ? (
        <>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset 3D camera angle"
            title="Reset camera angle"
            className="absolute bottom-2 left-2.5 z-10 flex items-center gap-1 px-2 py-1 rounded-sm bg-[#141716]/90 hover:bg-[#1a1e1b] border border-[rgba(214,205,184,0.16)] text-[10px] font-mono-num uppercase tracking-wider text-[#c8b58a] hover:text-[#e8e4da] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>

          <span className="absolute bottom-2 right-3 z-10 text-[10px] font-mono-num tracking-wider uppercase text-[#8e948f] pointer-events-none select-none">
            Drag to Orbit
          </span>
        </>
      ) : (
        <span className="absolute bottom-2 right-3 z-10 text-[10px] font-mono-num tracking-wider uppercase text-[#8e948f] pointer-events-none select-none">
          {angleMode === 'ads'
            ? upgradedVisual?.hasIntegratedHoloAds
              ? 'Holo ADS Sight Picture'
              : 'Iron Sight ADS Picture'
            : angleMode === 'top'
            ? 'Top-Down Rail Profile'
            : 'High-Res Side Profile'}
        </span>
      )}
    </div>
  );
};
