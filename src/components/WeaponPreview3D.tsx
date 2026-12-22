import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw, Sparkles } from 'lucide-react';
import { WeaponAttachments, WeaponDef } from '../types/game';
import { updateAnimatedCamos } from '../game/realAssets';
import { buildWeaponViewmodel, BuiltWeaponModel } from '../game/viewmodel';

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

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x202633, 1.2);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d6, 2.7);
    key.position.set(2.8, 3.5, 2.6);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.65);
    rim.position.set(-2.7, 1.9, -2.5);
    scene.add(rim);

    const warmUnder = new THREE.DirectionalLight(0xf59e0b, 0.55);
    warmUnder.position.set(0.4, -1.6, 1.2);
    scene.add(warmUnder);

    // Sleek matte studio turntable pedestal with machined metallic rim ring
    const discGeo = new THREE.CylinderGeometry(0.47, 0.52, 0.022, 48);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x121722,
      roughness: 0.46,
      metalness: 0.58,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.215;
    scene.add(disc);

    const ringGeo = new THREE.RingGeometry(0.41, 0.432, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.34,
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
          built.root.position.set(0, 0.012, 0.04);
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
      const scale =
        weapon.weaponClass === 'Handgun'
          ? 1.85
          : weapon.weaponClass === 'Sniper'
          ? 0.9
          : weapon.weaponClass === 'LMG'
          ? 1.04
          : 1.16;

      built.root.scale.setScalar(scale);
      built.root.position.set(0, 0.018, weapon.geometry.barrelLength * barrelMult * 0.34 * scale);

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

  return (
    <div
      className={`relative w-full ${className} bg-[#0b0f18] border ${
        isPreviewing ? 'border-amber-400/60 shadow-[inset_0_0_24px_rgba(245,158,11,0.12)]' : 'border-white/12'
      } rounded-md overflow-hidden transition-colors`}
    >
      {/* Subtle tactical studio radial vignette + corner brackets */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(56,189,248,0.08) 0%, rgba(11,15,24,0.2) 55%, rgba(6,8,14,0.75) 100%)',
        }}
      />
      <div
        ref={mountRef}
        className="relative w-full h-full cursor-grab active:cursor-grabbing"
        data-testid="armory-weapon-preview"
      />

      {isPreviewing && (
        <div className="absolute top-2.5 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/20 border border-amber-400/50 backdrop-blur-sm text-[11px] font-mono-num font-semibold text-amber-300 pointer-events-none select-none">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
          PREVIEW{previewLabel ? `: ${previewLabel}` : ''}
        </div>
      )}

      {isAnimatedCamo && (
        <div
          data-testid="armory-live-camo-badge"
          className="absolute top-2.5 right-3 flex items-center gap-1.5 px-2 py-0.5 rounded bg-fuchsia-500/20 border border-fuchsia-400/50 text-[10px] font-mono-num font-bold uppercase tracking-wider text-fuchsia-200 pointer-events-none select-none"
        >
          <Sparkles className="w-3 h-3 text-fuchsia-300" />
          Live Camo · 30 FPS
        </div>
      )}

      <button
        type="button"
        onClick={handleResetView}
        aria-label="Reset 3D camera angle"
        title="Reset camera angle"
        className="absolute bottom-2 left-2.5 flex items-center gap-1 px-2 py-1 rounded bg-[#0d1119]/85 hover:bg-[#171f2e] border border-white/12 text-[10px] font-mono-num uppercase tracking-wider text-slate-300 hover:text-white transition-colors cursor-pointer"
      >
        <RotateCcw className="w-3 h-3" />
        Reset
      </button>

      <span className="absolute bottom-2 right-3 text-[10px] font-mono-num tracking-wider uppercase text-slate-400/90 pointer-events-none select-none">
        Drag to Orbit · HiDPI 3D
      </span>
    </div>
  );
};
