import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WeaponAttachments, WeaponDef } from '../types/game';
import { buildWeaponViewmodel, BuiltWeaponModel } from '../game/viewmodel';

interface WeaponPreview3DProps {
  weapon: WeaponDef;
  attachments: WeaponAttachments;
}

/**
 * Interactive 3D Weapon Turntable Preview for Create-a-Class Armory.
 * Uses on-demand rendering (drag to inspect + instant update on weapon/attachment change)
 * so it stays fast and never competes with the background WebGL context on software WebGL.
 */
export const WeaponPreview3D: React.FC<WeaponPreview3DProps> = ({ weapon, attachments }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    holder: THREE.Group;
    model: BuiltWeaponModel | null;
    rotY: number;
    rotX: number;
    renderOnce: () => void;
  } | null>(null);

  // Mount WebGL canvas once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    const w = el.clientWidth || 420;
    const h = el.clientHeight || 240;
    renderer.setSize(w, h);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(32, w / h, 0.05, 20);
    camera.position.set(0, 0.13, 1.08);
    camera.lookAt(0, 0.01, 0);

    const hemi = new THREE.HemisphereLight(0xd0e4ff, 0x262b35, 1.15);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff0d4, 2.5);
    key.position.set(2.8, 3.4, 2.6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x68b0ff, 1.45);
    rim.position.set(-2.6, 1.8, -2.4);
    scene.add(rim);

    // Subtle matte turntable pedestal disc with chamfered metallic rim
    const discGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.024, 36);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x161b24,
      roughness: 0.52,
      metalness: 0.48,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.22;
    scene.add(disc);

    const holder = new THREE.Group();
    holder.rotation.y = Math.PI * 0.42;
    scene.add(holder);

    const renderOnce = () => {
      renderer.render(scene, camera);
    };

    sceneRef.current = {
      renderer,
      scene,
      camera,
      holder,
      model: null,
      rotY: Math.PI * 0.42,
      rotX: 0.06,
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
      sceneRef.current.rotX = Math.max(-0.45, Math.min(0.45, sceneRef.current.rotX + dy * 0.008));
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
      const nw = el.clientWidth || 420;
      const nh = el.clientHeight || 240;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      renderOnce();
    });
    ro.observe(el);

    return () => {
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
      envTex.dispose();
      renderer.dispose();
      if (dom.parentNode === el) el.removeChild(dom);
      sceneRef.current = null;
    };
  }, []);

  // Swap 3D weapon model whenever weapon or attachments change
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    if (ctx.model) {
      ctx.holder.remove(ctx.model.root);
      ctx.model.dispose();
      ctx.model = null;
    }

    const built = buildWeaponViewmodel(weapon, attachments);
    // Center & scale weapon cleanly inside preview frame
    const scale = weapon.weaponClass === 'Handgun' ? 1.85 : weapon.weaponClass === 'Sniper' ? 0.92 : 1.18;
    built.root.scale.setScalar(scale);
    built.root.position.set(0, 0.02, weapon.geometry.barrelLength * 0.35 * scale);
    ctx.holder.add(built.root);
    ctx.holder.rotation.y = ctx.rotY;
    ctx.holder.rotation.x = ctx.rotX;
    ctx.model = built;
    ctx.renderOnce();
  }, [weapon, attachments]);

  return (
    <div className="relative w-full h-48 bg-[#0c1017] border border-white/10 rounded overflow-hidden">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" data-testid="armory-weapon-preview" />
      <span className="absolute bottom-2 right-3 text-[11px] text-slate-400 pointer-events-none select-none">
        Drag to rotate 3D viewmodel
      </span>
    </div>
  );
};
