import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, Pause, Play, RotateCw } from 'lucide-react';
import {
  getOperatorDef,
  loadOperatorTextures,
  setVisualRegistryAnisotropy,
} from '../assets/visualRegistry';
import {
  createRiggedSoldierInstance,
  preloadOperatorSoldierTemplate,
  RiggedSoldierController,
} from '../game/realAssets';
import { OperatorId } from '../types/game';

interface OperatorPreview3DProps {
  operatorId: OperatorId;
  className?: string;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|software|mesa offscreen|angle.*swiftshader/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export const OperatorPreview3D: React.FC<OperatorPreview3DProps> = ({
  operatorId,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [viewSide, setViewSide] = useState<'front' | 'rear'>('front');
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [webglFailed, setWebglFailed] = useState<boolean>(false);

  const operator = getOperatorDef(operatorId);

  const stateRef = useRef({
    yaw: 0,
    targetYaw: 0,
    autoRotate: false,
    dragging: false,
    lastX: 0,
    requestRender: () => {},
  });

  useEffect(() => {
    stateRef.current.autoRotate = autoRotate;
    stateRef.current.requestRender();
  }, [autoRotate]);

  const setAnglePreset = (side: 'front' | 'rear') => {
    setViewSide(side);
    setAutoRotate(false);
    stateRef.current.targetYaw = side === 'front' ? 0 : Math.PI;
    stateRef.current.requestRender();
  };

  // Mount WebGL studio turntable once
  const sceneObjsRef = useRef<{
    frontMesh: THREE.Mesh;
    rearMesh: THREE.Mesh;
    frontMat: THREE.MeshStandardMaterial;
    rearMat: THREE.MeshStandardMaterial;
    rimLight: THREE.SpotLight;
    ringMat: THREE.MeshBasicMaterial;
    renderNow: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSw = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSw,
        alpha: true,
        powerPreference: isSw ? 'low-power' : 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(isSw ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    setVisualRegistryAnisotropy(renderer.capabilities.getMaxAnisotropy());

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0, 1.02, 3.25);
    camera.lookAt(0, 0.92, 0);

    // Tactical 3-Point Studio Lighting + Rim Light
    const hemi = new THREE.HemisphereLight(0xd9e1e8, 0x1b1e1b, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dd, 1.85);
    keyLight.position.set(2.2, 3.4, 2.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x9fb5c8, 0.72);
    fillLight.position.set(-2.5, 1.8, 1.5);
    scene.add(fillLight);

    const rimLight = new THREE.SpotLight(0xd8c394, 2.6, 12, Math.PI / 3.2, 0.65, 1.2);
    rimLight.position.set(0.3, 2.6, -2.5);
    rimLight.target.position.set(0, 1.0, 0);
    scene.add(rimLight);
    scene.add(rimLight.target);

    // Grounded Tactical Turntable Plinth + Soft Radial Floor Contact Shadow
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const plinthGeo = new THREE.CylinderGeometry(0.86, 0.96, 0.08, 48);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x171a19,
      roughness: 0.78,
      metalness: 0.25,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.04;
    stageGroup.add(plinth);

    const ringGeo = new THREE.RingGeometry(0.83, 0.855, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc98a2c,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.004;
    stageGroup.add(ring);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.CircleGeometry(0.68, 32);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = 0.008;
    stageGroup.add(contactShadow);

    // Dual-Sided Operator Assembly (Front + Rear Cutouts separated by 12mm to eliminate z-fighting)
    const pivot = new THREE.Group();
    scene.add(pivot);

    const soldierH = 1.78;
    const soldierW = 1.26;
    const planeGeo = new THREE.PlaneGeometry(soldierW, soldierH);

    const frontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.06,
      transparent: true,
      alphaTest: 0.06,
      side: THREE.FrontSide,
    });
    const rearMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.06,
      transparent: true,
      alphaTest: 0.06,
      side: THREE.FrontSide,
    });

    const frontMesh = new THREE.Mesh(planeGeo, frontMat);
    frontMesh.position.set(0, soldierH * 0.5, 0.006);
    frontMesh.visible = false;
    pivot.add(frontMesh);

    const rearMesh = new THREE.Mesh(planeGeo, rearMat);
    rearMesh.position.set(0, soldierH * 0.5, -0.006);
    rearMesh.rotation.y = Math.PI;
    rearMesh.visible = false;
    pivot.add(rearMesh);

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTs = performance.now();

    const renderFrame = (ts: number) => {
      rafId = 0;
      timerId = 0;
      if (disposed) return;

      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const st = stateRef.current;
      let needsAnother = false;

      if (st.autoRotate && !st.dragging) {
        st.targetYaw = (st.targetYaw + dt * 0.65) % (Math.PI * 2);
        st.yaw = st.targetYaw;
        needsAnother = true;
      } else if (!st.dragging) {
        // Shortest-arc damp toward targetYaw
        let diff = ((st.targetYaw - st.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > 0.004) {
          st.yaw += diff * (1 - Math.exp(-10 * dt));
          needsAnother = true;
        } else {
          st.yaw = st.targetYaw;
        }
      }

      // Tick 3D soldier skeletal animation live on the turntable when present
      const activeCtrl = (pivot as THREE.Group & { __activeSoldierCtrl?: RiggedSoldierController }).__activeSoldierCtrl;
      if (activeCtrl) {
        activeCtrl.update(dt);
        needsAnother = true;
      }

      // Subtle breathing idle sway on the preview
      pivot.rotation.y = st.yaw;
      pivot.position.y = Math.sin(ts * 0.0018) * 0.006;

      // Sync side badge indicator based on visible face (never force 2D placeholder planes visible!)
      const cosA = Math.cos(st.yaw);
      const showingFront = cosA >= 0;
      if (st.autoRotate) {
        setViewSide(showingFront ? 'front' : 'rear');
      }

      renderer.render(scene, camera);

      if (needsAnother) {
        if (isSw) {
          timerId = window.setTimeout(() => {
            if (!disposed) rafId = requestAnimationFrame(renderFrame);
          }, 42);
        } else {
          rafId = requestAnimationFrame(renderFrame);
        }
      }
    };

    const requestRender = () => {
      if (disposed || rafId !== 0 || timerId !== 0) return;
      lastTs = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    };
    stateRef.current.requestRender = requestRender;

    sceneObjsRef.current = {
      frontMesh,
      rearMesh,
      frontMat,
      rearMat,
      rimLight,
      ringMat,
      renderNow: requestRender,
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const ro = new ResizeObserver(() => {
      resize();
      requestRender();
    });
    ro.observe(container);

    requestRender();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      sceneObjsRef.current = null;
      plinthGeo.dispose();
      plinthMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      planeGeo.dispose();
      frontMat.dispose();
      rearMat.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, []);

  // Swap real 3D soldier GLB cleanly without rebuilding WebGL context
  useEffect(() => {
    let cancelled = false;
    let mountedCtrl: RiggedSoldierController | null = null;
    setLoading(true);
    const def = getOperatorDef(operatorId);
    const objs = sceneObjsRef.current;
    if (objs) {
      objs.ringMat.color.set(def.accentHex);
    }

    void preloadOperatorSoldierTemplate(operatorId).then((gltf) => {
      if (cancelled || !sceneObjsRef.current) return;
      const cur = sceneObjsRef.current;
      const turntable = cur.frontMesh.parent;
      if (gltf && turntable) {
        // Remove any previously mounted 3D operator model
        const prev = turntable.getObjectByName('__operator_glb__');
        if (prev) turntable.remove(prev);

        const ctrl = createRiggedSoldierInstance(gltf, 'alpha', false, operatorId);
        ctrl.group.name = '__operator_glb__';
        ctrl.group.position.set(0, 0.02, 0);
        mountedCtrl = ctrl;
        (turntable as THREE.Group & { __activeSoldierCtrl?: RiggedSoldierController }).__activeSoldierCtrl = ctrl;
        cur.frontMesh.visible = false;
        cur.rearMesh.visible = false;
        turntable.add(ctrl.group);
        setLoading(false);
        cur.renderNow();
        return;
      }
      // Graceful fallback to 2D textures only if GLB fails to load
      void loadOperatorTextures(operatorId).then((bundle) => {
        if (cancelled || !bundle || !sceneObjsRef.current) return;
        cur.frontMesh.visible = true;
        cur.rearMesh.visible = true;
        cur.frontMat.map = bundle.front;
        cur.frontMat.needsUpdate = true;
        cur.rearMat.map = bundle.rear;
        cur.rearMat.needsUpdate = true;
        const scaleX = Math.max(0.75, Math.min(1.25, bundle.aspect / (1.26 / 1.78)));
        cur.frontMesh.scale.x = scaleX;
        cur.rearMesh.scale.x = scaleX;
        setLoading(false);
        cur.renderNow();
      });
    });

    return () => {
      cancelled = true;
      if (mountedCtrl) {
        const parent = mountedCtrl.group.parent as (THREE.Group & { __activeSoldierCtrl?: RiggedSoldierController }) | null;
        if (parent && parent.__activeSoldierCtrl === mountedCtrl) {
          parent.__activeSoldierCtrl = undefined;
        }
        mountedCtrl.group.parent?.remove(mountedCtrl.group);
        mountedCtrl.dispose();
      }
    };
  }, [operatorId]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    stateRef.current.dragging = true;
    stateRef.current.lastX = e.clientX;
    if (autoRotate) setAutoRotate(false);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stateRef.current.dragging) return;
    const dx = e.clientX - stateRef.current.lastX;
    stateRef.current.lastX = e.clientX;
    stateRef.current.yaw += dx * 0.012;
    stateRef.current.targetYaw = stateRef.current.yaw;
    setViewSide(Math.cos(stateRef.current.yaw) >= 0 ? 'front' : 'rear');
    stateRef.current.requestRender();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stateRef.current.dragging) {
      stateRef.current.dragging = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  return (
    <div
      className={`relative rounded-sm border border-[rgba(214,205,184,0.16)] overflow-hidden select-none ${className}`}
      style={{
        background:
          'radial-gradient(ellipse at 50% 34%, rgba(62,68,59,0.52) 0%, rgba(20,23,22,0.96) 62%, rgba(11,13,14,1) 100%)',
      }}
    >
      {webglFailed ? (
        <div className="w-full h-full flex items-center justify-center p-4">
          <img
            src={viewSide === 'front' ? operator.frontUrl : operator.rearUrl}
            alt={`${operator.callsign} ${viewSide} view`}
            referrerPolicy="no-referrer"
            className="h-full max-h-[340px] object-contain rounded-sm"
          />
        </div>
      ) : (
        <div
          ref={mountRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          data-testid="operator-preview-3d"
        />
      )}

      {/* Loading indicator */}
      {loading && !webglFailed && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-xs font-mono-num uppercase tracking-widest text-[#c8b58a]">
            Loading Operator...
          </span>
        </div>
      )}

      {/* Top-Left Angle Label */}
      <div className="absolute top-3 left-3 pointer-events-none flex items-center gap-2 text-[11px] font-mono-num text-[#c8b58a]">
        <Eye className="w-3.5 h-3.5 text-[#c98a2c]" />
        <span className="uppercase tracking-wider">
          {viewSide === 'front' ? 'Front View' : 'Rear View'}
        </span>
      </div>

      {/* Bottom Interactive Inspect Controls */}
      <div className="absolute bottom-3 inset-x-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#0b0d0e]/92 p-1 rounded-sm border border-[rgba(214,205,184,0.18)]">
          <button
            type="button"
            onClick={() => setAnglePreset('front')}
            data-testid="operator-view-front"
            className={`px-3 py-1 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
              viewSide === 'front' && !autoRotate
                ? 'bg-[#c98a2c] text-[#0b0d0e]'
                : 'text-[#c8b58a] hover:text-[#e8e4da]'
            }`}
          >
            Front
          </button>
          <button
            type="button"
            onClick={() => setAnglePreset('rear')}
            data-testid="operator-view-rear"
            className={`px-3 py-1 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
              viewSide === 'rear' && !autoRotate
                ? 'bg-[#c98a2c] text-[#0b0d0e]'
                : 'text-[#c8b58a] hover:text-[#e8e4da]'
            }`}
          >
            Rear
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            data-testid="operator-view-rotate"
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
              autoRotate
                ? 'bg-[#e8e4da] text-[#0b0d0e]'
                : 'text-[#c8b58a] hover:text-[#e8e4da]'
            }`}
          >
            {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            Turntable
          </button>
        </div>

        <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono-num text-[#8e948f] bg-[#0b0d0e]/85 px-2.5 py-1 rounded-sm border border-[rgba(214,205,184,0.12)]">
          <RotateCw className="w-3 h-3 text-[#c8b58a]" />
          Drag to orbit 360°
        </span>
      </div>
    </div>
  );
};
