import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CamoId, MapBiome, TeamId } from '../types/game';
import {
  getHdriAssetUrl,
  getMapEnvAssetUrl,
  getModelAssetUrl,
  getWeaponModelAssetUrl,
  hasHdriAsset,
  hasMapEnvAsset,
  hasModelAsset,
  hasWeaponModelAsset,
  loadAssetManifest,
} from '../utils/assetManifest';
import { getSharedCombatTextures } from './textures';

export interface LoadedHdriBundle {
  slug: string;
  envMap: THREE.Texture;
  background: THREE.Texture;
  backgroundIntensity: number;
  backgroundBlurriness: number;
}

export interface LoadedPropTemplate {
  slug: string;
  scene: THREE.Group;
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

export interface RiggedSoldierController {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  setState: (state: 'idle' | 'walk' | 'run') => void;
  update: (dt: number) => void;
  dispose: () => void;
}

const gltfLoader = new GLTFLoader();
const rgbeLoader = new RGBELoader();

const hdriCache = new Map<string, Promise<LoadedHdriBundle | null>>();
const propCache = new Map<string, Promise<LoadedPropTemplate | null>>();
let soldierTemplatePromise: Promise<GLTF | null> | null = null;

/** Maps every map/biome to its photographic 1K CC0 Poly Haven HDRI skybox & IBL reflections. */
export function getBiomeHdriConfig(
  mapId: string,
  biome: MapBiome,
): { slug: string; bgIntensity: number; bgBlur: number } {
  if (mapId === 'ironbox' || biome === 'coastal') {
    return { slug: 'docklands_01', bgIntensity: 0.92, bgBlur: 0.04 };
  }
  if (mapId === 'neon_terminal') {
    return { slug: 'shanghai_bund', bgIntensity: 0.85, bgBlur: 0.03 };
  }
  if (biome === 'warehouse') {
    return { slug: 'industrial_workshop_foundry', bgIntensity: 0.72, bgBlur: 0.08 };
  }
  if (biome === 'desert') {
    return { slug: 'goegap_road', bgIntensity: 1.0, bgBlur: 0.03 };
  }
  if (biome === 'arctic') {
    return { slug: 'snowy_park_01', bgIntensity: 0.95, bgBlur: 0.04 };
  }
  return { slug: 'kloofendal_48d_partly_cloudy_puresky', bgIntensity: 1.0, bgBlur: 0.02 };
}

/**
 * Loads & caches a real 1K photographic HDRI skybox and builds a PMREM reflection envMap.
 * Manifest-gated so zero 404s occur if HDRIs aren't present.
 */
export function loadBiomeHdri(
  mapId: string,
  biome: MapBiome,
  renderer: THREE.WebGLRenderer,
): Promise<LoadedHdriBundle | null> {
  const cfg = getBiomeHdriConfig(mapId, biome);
  const existing = hdriCache.get(cfg.slug);
  if (existing) return existing;

  const promise = (async (): Promise<LoadedHdriBundle | null> => {
    await loadAssetManifest();
    if (!hasHdriAsset(cfg.slug)) return null;
    try {
      const equirect = await rgbeLoader.loadAsync(getHdriAssetUrl(cfg.slug));
      equirect.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envRT = pmrem.fromEquirectangular(equirect);
      pmrem.dispose();
      return {
        slug: cfg.slug,
        envMap: envRT.texture,
        background: equirect,
        backgroundIntensity: cfg.bgIntensity,
        backgroundBlurriness: cfg.bgBlur,
      };
    } catch {
      return null;
    }
  })();

  hdriCache.set(cfg.slug, promise);
  return promise;
}

const OPERATOR_SOLDIER_GLB_MAP: Record<string, string> = {
  spector_recon: '/assets/models/soldiers/spector_recon.glb',
  vanguard_breacher: '/assets/models/soldiers/vanguard_breacher.glb',
  ironclad_heavy: '/assets/models/soldiers/ironclad_heavy.glb',
  shadow_infiltrator: '/assets/models/soldiers/shadow_infiltrator.glb',
  stitch_medic: '/assets/models/soldiers/stitch_medic.glb',
  // All bots use the animated 3D Combine Soldier (full CombatIdle / Walk / Run skeletal animations)
  bot_spector: '/assets/models/soldiers/stitch_medic.glb',
  bot_vanguard: '/assets/models/soldiers/stitch_medic.glb',
  bot_ironclad: '/assets/models/soldiers/stitch_medic.glb',
  bot_shadow: '/assets/models/soldiers/stitch_medic.glb',
  bot_stitch: '/assets/models/soldiers/stitch_medic.glb',
};
const operatorSoldierCache = new Map<string, Promise<GLTF | null>>();

/** Preloads and caches any of the 5 custom 3D operator/bot soldier GLB models. */
export function preloadOperatorSoldierTemplate(skinKey: string): Promise<GLTF | null> {
  const url = OPERATOR_SOLDIER_GLB_MAP[skinKey] ?? '/assets/models/soldiers/stitch_medic.glb';
  const existing = operatorSoldierCache.get(url);
  if (existing) return existing;
  const p = (async () => {
    try {
      return await gltfLoader.loadAsync(url);
    } catch {
      return await preloadSoldierTemplate();
    }
  })();
  operatorSoldierCache.set(url, p);
  return p;
}

/** Preloads and caches the rigged Soldier.glb template once. */
export function preloadSoldierTemplate(): Promise<GLTF | null> {
  if (soldierTemplatePromise) return soldierTemplatePromise;
  soldierTemplatePromise = (async () => {
    await loadAssetManifest();
    if (!hasModelAsset('soldier')) return null;
    try {
      return await gltfLoader.loadAsync(getModelAssetUrl('soldier'));
    } catch {
      return null;
    }
  })();
  return soldierTemplatePromise;
}

/**
 * Clones a 3D soldier GLB with independent skeleton & AnimationMixer (Idle/Walk/Run),
 * normalized to 1.76m tall, centered on X/Z, grounded at y = 0, facing -Z.
 */
const SOLDIER_SKIN_PALETTES: Record<
  string,
  { armor: number; visor: number; visorEmissive: number; scaleMult?: number }
> = {
  spector_recon: { armor: 0x8da67a, visor: 0x86efac, visorEmissive: 0x166534 },
  bot_spector: { armor: 0x8da67a, visor: 0x86efac, visorEmissive: 0x166534 },
  vanguard_breacher: { armor: 0xd4a66a, visor: 0xf59e0b, visorEmissive: 0x92400e },
  bot_vanguard: { armor: 0xd4a66a, visor: 0xf59e0b, visorEmissive: 0x92400e },
  ironclad_heavy: { armor: 0xb8ad96, visor: 0xfbbf24, visorEmissive: 0x78350f, scaleMult: 1.05 },
  bot_ironclad: { armor: 0xb8ad96, visor: 0xfbbf24, visorEmissive: 0x78350f, scaleMult: 1.05 },
  shadow_infiltrator: { armor: 0x4b5563, visor: 0x38bdf8, visorEmissive: 0x0c4a6e },
  bot_shadow: { armor: 0x4b5563, visor: 0x38bdf8, visorEmissive: 0x0c4a6e },
  stitch_medic: { armor: 0xa64d47, visor: 0xf87171, visorEmissive: 0x7f1d1d },
  bot_stitch: { armor: 0xa64d47, visor: 0xf87171, visorEmissive: 0x7f1d1d },
};

export function createRiggedSoldierInstance(
  gltf: GLTF,
  team: TeamId,
  enableShadows: boolean,
  skinId?: string,
): RiggedSoldierController {
  const group = new THREE.Group();
  const cloned = SkeletonUtils.clone(gltf.scene);
  const ownedMaterials: THREE.Material[] = [];

  const isAlpha = team === 'alpha';
  const skinPal = skinId ? SOLDIER_SKIN_PALETTES[skinId] : undefined;
  const armorTint = new THREE.Color(skinPal ? skinPal.armor : isAlpha ? 0x9ec5eb : 0xe3b89a);
  const visorTint = new THREE.Color(skinPal ? skinPal.visor : isAlpha ? 0x38bdf8 : 0xf97316);
  const visorEmissive = new THREE.Color(skinPal ? skinPal.visorEmissive : isAlpha ? 0x0c4a6e : 0x7c2d12);
  if (skinPal?.scaleMult) {
    group.scale.setScalar(skinPal.scaleMult);
  }

  cloned.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = enableShadows;
      mesh.frustumCulled = false;

      const srcMat = mesh.material;
      if (srcMat && !Array.isArray(srcMat)) {
        const mat = srcMat.clone();
        if (mat instanceof THREE.MeshStandardMaterial) {
          if (mesh.name.toLowerCase().includes('visor')) {
            mat.color.copy(visorTint);
            mat.emissive.copy(visorEmissive);
            mat.emissiveIntensity = 0.9;
            mat.roughness = 0.14;
            mat.metalness = 0.9;
            mat.envMapIntensity = 1.8;
          } else if (mat.map) {
            // Preserve authored photorealistic PBR textures from custom soldier GLBs
            mat.envMapIntensity = 1.35;
          } else {
            mat.color.multiply(armorTint);
            mat.envMapIntensity = 1.3;
          }
        }
        mesh.material = mat;
        ownedMaterials.push(mat);
      }
    }
  });

  // Measure height and normalize cleanly to 1.76m tall, centered on X/Z, grounded at y = 0
  cloned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  box.getSize(size);
  const targetHeight = 1.76;
  const scale = size.y > 0.01 ? targetHeight / size.y : 1;
  cloned.scale.multiplyScalar(scale);
  cloned.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(cloned);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  cloned.position.x -= scaledCenter.x;
  cloned.position.z -= scaledCenter.z;
  cloned.position.y -= scaledBox.min.y;
  group.add(cloned);

  const mixer = new THREE.AnimationMixer(cloned);
  const findClip = (patterns: string[]) => {
    for (const pat of patterns) {
      const exact = gltf.animations.find((c) => c.name.toLowerCase() === pat);
      if (exact) return exact;
    }
    for (const pat of patterns) {
      const partial = gltf.animations.find((c) => c.name.toLowerCase().includes(pat));
      if (partial) return partial;
    }
    return null;
  };

  const idleClip = findClip(['combatidle', 'idle']) ?? gltf.animations[0] ?? null;
  const walkClip = findClip(['a_walkn', 'walk']) ?? idleClip;
  const runClip = findClip(['a_runn', 'run']) ?? walkClip;

  const actions: Partial<Record<'idle' | 'walk' | 'run', THREE.AnimationAction>> = {};
  if (idleClip) actions.idle = mixer.clipAction(idleClip);
  if (walkClip) actions.walk = mixer.clipAction(walkClip);
  if (runClip) actions.run = mixer.clipAction(runClip);

  let currentState: 'idle' | 'walk' | 'run' = 'idle';
  if (actions.idle) {
    actions.idle.play();
  } else if (actions.run) {
    actions.run.play();
    currentState = 'run';
  }

  const setState = (next: 'idle' | 'walk' | 'run') => {
    if (next === currentState) return;
    const prevAction = actions[currentState];
    const nextAction = actions[next] ?? actions.walk ?? actions.idle;
    if (!nextAction) return;
    nextAction.reset();
    nextAction.setEffectiveTimeScale(next === 'run' ? 1.15 : 1.0);
    nextAction.setEffectiveWeight(1);
    nextAction.play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, 0.18, true);
    }
    currentState = next;
  };

  return {
    group,
    mixer,
    setState,
    update: (dt: number) => mixer.update(dt),
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(cloned);
      ownedMaterials.forEach((m) => m.dispose());
    },
  };
}

export type RealPropSlug =
  | 'concrete_road_barrier'
  | 'wooden_military_crate'
  | 'barrel_03'
  | 'ammo_box'
  | 'portable_generator'
  | 'old_tyre';

/** Loads and caches a CC0 Poly Haven photogrammetry GLB prop with precomputed bounding box. */
export function loadPropTemplate(slug: RealPropSlug): Promise<LoadedPropTemplate | null> {
  const existing = propCache.get(slug);
  if (existing) return existing;

  const promise = (async (): Promise<LoadedPropTemplate | null> => {
    await loadAssetManifest();
    if (!hasModelAsset(slug)) return null;
    try {
      const gltf = await gltfLoader.loadAsync(getModelAssetUrl(slug));
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      return {
        slug,
        scene: root,
        size,
        center,
        minY: box.min.y,
      };
    } catch {
      return null;
    }
  })();

  propCache.set(slug, promise);
  return promise;
}

/**
 * Instantiates a cloned photogrammetry prop fitted cleanly to a target footprint (w, h, d)
 * and grounded flush at y = 0.
 */
export function createFittedPropInstance(
  tpl: LoadedPropTemplate,
  targetW: number,
  targetH: number,
  targetD: number,
  enableShadows: boolean,
  uniformScale = false,
): THREE.Group {
  const wrapper = new THREE.Group();
  const clone = tpl.scene.clone(true);

  const sx = tpl.size.x > 0.001 ? targetW / tpl.size.x : 1;
  const sy = tpl.size.y > 0.001 ? targetH / tpl.size.y : 1;
  const sz = tpl.size.z > 0.001 ? targetD / tpl.size.z : 1;

  if (uniformScale) {
    const u = Math.min(sx, sy, sz);
    clone.scale.set(u, u, u);
    clone.position.set(-tpl.center.x * u, -tpl.minY * u, -tpl.center.z * u);
  } else {
    clone.scale.set(sx, sy, sz);
    clone.position.set(-tpl.center.x * sx, -tpl.minY * sy, -tpl.center.z * sz);
  }

  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = enableShadows;
      const mat = mesh.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.envMapIntensity = Math.max(mat.envMapIntensity, 1.15);
      }
    }
  });

  wrapper.add(clone);
  return wrapper;
}

const weaponModelCache = new Map<string, Promise<LoadedPropTemplate | null>>();

/**
 * Loads and caches a sculpted 3D weapon GLB from `/assets/models/weapons/<weaponId>.glb`.
 * Manifest-gated via `hasWeaponModelAsset` so zero 404s occur before Colab 3D weapon assets exist.
 */
export function loadWeaponModelTemplate(weaponId: string): Promise<LoadedPropTemplate | null> {
  const existing = weaponModelCache.get(weaponId);
  if (existing) return existing;

  const promise = (async (): Promise<LoadedPropTemplate | null> => {
    await loadAssetManifest();
    if (!hasWeaponModelAsset(weaponId)) return null;
    try {
      const gltf = await gltfLoader.loadAsync(getWeaponModelAssetUrl(weaponId));
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      return {
        slug: weaponId,
        scene: root,
        size,
        center,
        minY: box.min.y,
      };
    } catch {
      return null;
    }
  })();

  weaponModelCache.set(weaponId, promise);
  return promise;
}

const camoTextureCache = new Map<string, THREE.CanvasTexture>();
const animatedCamoMaterials = new Set<{ mat: THREE.MeshStandardMaterial; kind: 'dark_matter' | 'dark_aether' }>();
let camoAnimTime = 0;

/** Advances slow CoD-style cosmic plasma & dimensional swirl on Dark Matter and Dark Aether camos. */
export function updateAnimatedCamos(dt: number): void {
  camoAnimTime += dt;
  const dmTex = camoTextureCache.get('dark_matter');
  if (dmTex) {
    dmTex.offset.x = (camoAnimTime * 0.045 + Math.sin(camoAnimTime * 0.42) * 0.035) % 1;
    dmTex.offset.y = (camoAnimTime * 0.032 + Math.cos(camoAnimTime * 0.36) * 0.03) % 1;
  }
  const daTex = camoTextureCache.get('dark_aether');
  if (daTex) {
    daTex.offset.x = (-camoAnimTime * 0.038 + Math.cos(camoAnimTime * 0.5) * 0.028) % 1;
    daTex.offset.y = (camoAnimTime * 0.048 + Math.sin(camoAnimTime * 0.38) * 0.025) % 1;
  }
  if (animatedCamoMaterials.size > 0) {
    const dmPulse = 1.18 + Math.sin(camoAnimTime * 2.1) * 0.24;
    const daPulse = 1.05 + Math.cos(camoAnimTime * 2.4) * 0.22;
    for (const entry of animatedCamoMaterials) {
      entry.mat.emissiveIntensity = entry.kind === 'dark_matter' ? dmPulse : daPulse;
    }
  }
}

function getMasteryCamoTexture(kind: 'bo1_gold' | 'dark_matter' | 'diamond_mastery' | 'dark_aether'): THREE.CanvasTexture | null {
  const existing = camoTextureCache.get(kind);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const S = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Helper to paint seamless wrapped radial nebula clouds so swirling UV animation has ZERO seams
  const paintWrappedGlow = (cx: number, cy: number, r: number, innerCol: string, midCol: string, outerCol: string) => {
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const gx = cx + ox;
        const gy = cy + oy;
        if (gx + r < 0 || gx - r > S || gy + r < 0 || gy - r > S) continue;
        const g = ctx.createRadialGradient(gx, gy, r * 0.06, gx, gy, r);
        g.addColorStop(0, innerCol);
        g.addColorStop(0.5, midCol);
        g.addColorStop(1, outerCol);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
      }
    }
  };

  if (kind === 'bo1_gold') {
    // 1024x1024 HD Classic Black Ops 1 24K Mirror-Polished Gold with silky micro-brushed satin luster
    const grad = ctx.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0, '#ffe07d');
    grad.addColorStop(0.25, '#f2b728');
    grad.addColorStop(0.5, '#ffea9c');
    grad.addColorStop(0.75, '#d18f10');
    grad.addColorStop(1, '#ffe07d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 2) {
      const a = 0.025 + ((y * 37) % 10) * 0.005;
      ctx.fillStyle = y % 4 === 0 ? `rgba(255,252,225,${a})` : `rgba(115,72,6,${a})`;
      ctx.fillRect(0, y, S, 1);
    }
  } else if (kind === 'dark_matter') {
    // 1024x1024 HD Seamless Animated BO3 Dark Matter: obsidian-violet cosmos + glowing magenta/violet/cyan plasma currents
    ctx.fillStyle = '#070211';
    ctx.fillRect(0, 0, S, S);
    const clouds = [
      [210, 240, 340, 'rgba(168,85,247,0.88)', 'rgba(107,33,168,0.34)'],
      [700, 340, 360, 'rgba(236,72,153,0.82)', 'rgba(131,24,67,0.30)'],
      [480, 740, 380, 'rgba(139,92,246,0.88)', 'rgba(88,28,135,0.34)'],
      [850, 820, 300, 'rgba(56,189,248,0.68)', 'rgba(14,116,144,0.24)'],
      [160, 790, 310, 'rgba(219,39,119,0.78)', 'rgba(112,26,117,0.28)'],
      [560, 170, 290, 'rgba(56,189,248,0.58)', 'rgba(76,29,149,0.24)'],
    ] as const;
    for (const [x, y, r, c0, c1] of clouds) {
      paintWrappedGlow(x, y, r, c0, c1, 'rgba(7,2,17,0)');
    }
    // Smooth glowing plasma ribbons
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 40; i++) {
      const startX = (i * 197) % S;
      const startY = (i * 109) % S;
      for (const ox of [-S, 0, S]) {
        for (const oy of [-S, 0, S]) {
          ctx.beginPath();
          let px = startX + ox;
          let py = startY + oy;
          ctx.moveTo(px, py);
          for (let s = 0; s < 8; s++) {
            px += Math.sin(i * 1.7 + s * 0.95) * 58;
            py += Math.cos(i * 1.3 + s * 0.85) * 58;
            ctx.lineTo(px, py);
          }
          ctx.strokeStyle =
            i % 3 === 0 ? 'rgba(244,114,182,0.75)' : i % 3 === 1 ? 'rgba(192,132,252,0.78)' : 'rgba(56,189,248,0.72)';
          ctx.lineWidth = 3.2;
          ctx.stroke();
        }
      }
    }
    // High-density crisp starfield
    for (let i = 0; i < 420; i++) {
      const sx = (i * 389 + 41) % S;
      const sy = (i * 257 + 89) % S;
      const sr = i % 5 === 0 ? 2.2 : 1.1;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(186,230,253,0.95)' : 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'diamond_mastery') {
    // 1024x1024 HD Fine Micro-Pavé Cut Diamond Platinum Finish (16px crisp facets instead of chunky blocks!)
    ctx.fillStyle = '#dde5f0';
    ctx.fillRect(0, 0, S, S);
    const cell = 16;
    for (let y = 0; y < S; y += cell) {
      for (let x = 0; x < S; x += cell) {
        const hash = ((x * 73 + y * 139 + ((x ^ y) * 17)) % 100) / 100;
        const bright = Math.round(202 + hash * 53);
        ctx.fillStyle = `rgb(${bright},${bright + (hash > 0.65 ? 4 : 0)},255)`;
        ctx.beginPath();
        ctx.moveTo(x + cell * 0.5, y + 1);
        ctx.lineTo(x + cell - 1, y + cell * 0.5);
        ctx.lineTo(x + cell * 0.5, y + cell - 1);
        ctx.lineTo(x + 1, y + cell * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.82)';
        ctx.lineWidth = 0.75;
        ctx.stroke();
        if (hash > 0.86) {
          ctx.fillStyle = 'rgba(255,255,255,0.98)';
          ctx.fillRect(x + cell * 0.42, y + cell * 0.42, 2.5, 2.5);
        }
      }
    }
  } else {
    // 1024x1024 HD Seamless Animated Dark Aether: rich ultraviolet crystalline energy currents & teal rift glow
    ctx.fillStyle = '#0c031c';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 48; i++) {
      const x = (i * 227) % S;
      const y = (i * 157) % S;
      const r = 135 + (i % 4) * 42;
      paintWrappedGlow(
        x,
        y,
        r,
        i % 3 === 0 ? 'rgba(139,92,246,0.88)' : i % 3 === 1 ? 'rgba(192,132,252,0.75)' : 'rgba(34,211,238,0.68)',
        'rgba(76,29,149,0.28)',
        'rgba(12,3,28,0)',
      );
    }
    // Crystalline dimensional energy veins
    ctx.lineCap = 'round';
    for (let i = 0; i < 32; i++) {
      const sx = (i * 173) % S;
      const sy = (i * 131) % S;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(i) * 140, sy + Math.sin(i * 1.4) * 140);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(196,181,253,0.72)' : 'rgba(103,232,249,0.65)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.repeat.set(kind === 'diamond_mastery' ? 3.2 : 1.8, kind === 'diamond_mastery' ? 3.2 : 1.8);
  tex.needsUpdate = true;
  camoTextureCache.set(kind, tex);
  return tex;
}

/** Applies HD BO1 Gold, animated Dark Matter, HD Diamond, animated Dark Aether, or tactical anodized finish to any PBR material. */
export function applyCamoFinishToMaterial(
  mat: THREE.MeshStandardMaterial,
  camoId?: CamoId,
  camoHex?: string,
  isGlbMesh = false,
): void {
  if (camoId === 'bo1_gold') {
    const tex = getMasteryCamoTexture('bo1_gold');
    mat.vertexColors = false;
    mat.map = tex;
    mat.color.setHex(0xffd459);
    mat.metalness = 0.96;
    mat.roughness = 0.13;
    mat.envMapIntensity = 2.8;
    mat.emissive.setHex(0x3a2504);
    mat.emissiveIntensity = 0.45;
    mat.needsUpdate = true;
    return;
  }
  if (camoId === 'dark_matter') {
    const tex = getMasteryCamoTexture('dark_matter');
    mat.vertexColors = false;
    mat.map = tex;
    mat.emissiveMap = tex;
    mat.color.setHex(0x2a1448);
    mat.metalness = 0.84;
    mat.roughness = 0.18;
    mat.envMapIntensity = 2.25;
    mat.emissive.setHex(0xffffff);
    mat.emissiveIntensity = 1.25;
    mat.needsUpdate = true;
    animatedCamoMaterials.add({ mat, kind: 'dark_matter' });
    return;
  }
  if (camoId === 'diamond_mastery') {
    const tex = getMasteryCamoTexture('diamond_mastery');
    mat.vertexColors = false;
    mat.map = tex;
    mat.color.setHex(0xf8fafc);
    mat.metalness = 0.96;
    mat.roughness = 0.1;
    mat.envMapIntensity = 2.85;
    mat.emissive.setHex(0x1e293b);
    mat.emissiveIntensity = 0.35;
    mat.needsUpdate = true;
    return;
  }
  if (camoId === 'dark_aether') {
    const tex = getMasteryCamoTexture('dark_aether');
    mat.vertexColors = false;
    mat.map = tex;
    mat.emissiveMap = tex;
    mat.color.setHex(0x1e1038);
    mat.metalness = 0.82;
    mat.roughness = 0.2;
    mat.envMapIntensity = 2.1;
    mat.emissive.setHex(0xc4b5fd);
    mat.emissiveIntensity = 1.1;
    mat.needsUpdate = true;
    animatedCamoMaterials.add({ mat, kind: 'dark_aether' });
    return;
  }

  // Standard tactical camo or sleek dark anodized factory gunmetal with CNC brushed micro-detail
  if (isGlbMesh) {
    const hasNativePbrMaps = Boolean(mat.map || mat.normalMap || mat.roughnessMap);
    if (hasNativePbrMaps) {
      mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1.0, 1.5);
      if (camoHex && camoId && camoId !== 'factory') {
        mat.color.set(camoHex);
      }
      mat.needsUpdate = true;
      return;
    }
    const combatTex = getSharedCombatTextures();
    mat.vertexColors = false;
    mat.normalMap = combatTex.brushedNormal;
    mat.normalScale.set(0.38, 0.38);
    mat.roughnessMap = combatTex.brushedRough;
    mat.envMapIntensity = 2.05;
    mat.roughness = 0.34;
    mat.metalness = 0.74;
    if (camoHex && camoId && camoId !== 'factory') {
      mat.color.set(camoHex);
    } else {
      mat.color.setHex(0x3a4350);
    }
    mat.needsUpdate = true;
  } else if (camoHex && camoId && camoId !== 'factory') {
    mat.color.set(camoHex);
    mat.needsUpdate = true;
  }
}

function ensureTriplanarUvsAndSmoothNormals(srcGeom: THREE.BufferGeometry): THREE.BufferGeometry {
  let geom = srcGeom.clone();
  try {
    // Strip per-corner color/normal attributes so mergeVertices welds 100% of shared triangle edges!
    const nonIndexed = geom.index ? geom.toNonIndexed() : geom;
    if (nonIndexed.getAttribute('color')) nonIndexed.deleteAttribute('color');
    if (nonIndexed.getAttribute('normal')) nonIndexed.deleteAttribute('normal');
    geom = BufferGeometryUtils.mergeVertices(nonIndexed, 2e-3);
    if (nonIndexed !== srcGeom) nonIndexed.dispose();

    // 2 passes of light Laplacian smoothing removes jagged marching-cubes stairsteps for sleek curved metal
    const posAttr = geom.getAttribute('position');
    const idxAttr = geom.index;
    if (posAttr && idxAttr && posAttr.count > 0 && posAttr.count < 120000) {
      const vCount = posAttr.count;
      const adj: number[][] = Array.from({ length: vCount }, () => []);
      const idxArr = idxAttr.array;
      for (let i = 0; i < idxArr.length; i += 3) {
        const a = idxArr[i];
        const b = idxArr[i + 1];
        const c = idxArr[i + 2];
        adj[a].push(b, c);
        adj[b].push(a, c);
        adj[c].push(a, b);
      }
      const nextPos = new Float32Array(vCount * 3);
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < vCount; i++) {
          const nbrs = adj[i];
          const px = posAttr.getX(i);
          const py = posAttr.getY(i);
          const pz = posAttr.getZ(i);
          if (nbrs.length === 0) {
            nextPos[i * 3] = px;
            nextPos[i * 3 + 1] = py;
            nextPos[i * 3 + 2] = pz;
            continue;
          }
          let sx = 0;
          let sy = 0;
          let sz = 0;
          for (let j = 0; j < nbrs.length; j++) {
            const n = nbrs[j];
            sx += posAttr.getX(n);
            sy += posAttr.getY(n);
            sz += posAttr.getZ(n);
          }
          const inv = 1 / nbrs.length;
          const lam = 0.36;
          nextPos[i * 3] = px + (sx * inv - px) * lam;
          nextPos[i * 3 + 1] = py + (sy * inv - py) * lam;
          nextPos[i * 3 + 2] = pz + (sz * inv - pz) * lam;
        }
        for (let i = 0; i < vCount; i++) {
          posAttr.setXYZ(i, nextPos[i * 3], nextPos[i * 3 + 1], nextPos[i * 3 + 2]);
        }
      }
      posAttr.needsUpdate = true;
    }
  } catch {
    // Keep original clone if welding fails
  }
  geom.computeVertexNormals();

  if (!geom.getAttribute('uv')) {
    const pos = geom.getAttribute('position');
    const norm = geom.getAttribute('normal');
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const nz = Math.abs(norm.getZ(i));
      if (nx >= ny && nx >= nz) {
        uvs[i * 2] = y * 3.0;
        uvs[i * 2 + 1] = z * 3.0;
      } else if (ny >= nx && ny >= nz) {
        uvs[i * 2] = x * 3.0;
        uvs[i * 2 + 1] = z * 3.0;
      } else {
        uvs[i * 2] = x * 3.0;
        uvs[i * 2 + 1] = y * 3.0;
      }
    }
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  return geom;
}

export interface WeaponGlbSockets {
  muzzle?: THREE.Vector3;
  eject?: THREE.Vector3;
  sightRail?: THREE.Vector3;
  rightHandIK?: THREE.Vector3;
  leftHandIK?: THREE.Vector3;
}

/**
 * Instantiates a sculpted 3D weapon GLB normalized to targetLength along -Z (camera forward),
 * upright (top rail +Y, magazine/grip -Y), with welded smooth normals, Mastery camo support,
 * and exact embedded glTF attachment sockets (MuzzleSocket, EjectSocket, SightRailSocket,
 * RightHandIK, LeftHandIK) when present.
 */
export function createFittedWeaponModelInstance(
  tpl: LoadedPropTemplate,
  targetLength: number,
  camoHex?: string,
  camoId?: CamoId,
): { group: THREE.Group; sockets: WeaponGlbSockets; dispose: () => void } {
  const wrapper = new THREE.Group();
  const uprightPivot = new THREE.Group();
  const orientPivot = new THREE.Group();
  const clone = tpl.scene.clone(true);
  const ownedMaterials: THREE.Material[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];

  const maxSpan = Math.max(tpl.size.x, tpl.size.y, tpl.size.z, 0.001);
  const s = targetLength / maxSpan;
  clone.scale.setScalar(s);
  clone.position.set(-tpl.center.x * s, -tpl.center.y * s, -tpl.center.z * s);
  orientPivot.add(clone);

  // Legacy TripoSR GLBs export weapon length along +Y and magazine/grip along +Z.
  // Upgraded AAA GLBs are pre-oriented along -Z forward / +Y up, so neither branch triggers.
  if (tpl.size.y > tpl.size.z * 1.35 && tpl.size.y > tpl.size.x * 1.35) {
    orientPivot.rotation.x = -Math.PI / 2;
    uprightPivot.rotation.z = Math.PI;
  } else if (tpl.size.x > tpl.size.z * 1.35 && tpl.size.x > tpl.size.y * 1.35) {
    orientPivot.rotation.y = Math.PI / 2;
  }
  uprightPivot.add(orientPivot);
  // Nudge cleanly into operator's hands
  uprightPivot.position.set(0, 0.01, -targetLength * 0.06);

  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = false;
      mesh.receiveShadow = false;

      // Reuse pre-baked welded smooth normals & triplanar UVs when present for instant 60 FPS mounting
      const hasBakedNormals = Boolean(mesh.geometry.getAttribute('normal'));
      const hasBakedUvs = Boolean(mesh.geometry.getAttribute('uv'));
      const hasRawVertexColors = Boolean(mesh.geometry.getAttribute('color'));
      if (!hasBakedNormals || !hasBakedUvs || hasRawVertexColors) {
        const smoothGeom = ensureTriplanarUvsAndSmoothNormals(mesh.geometry);
        mesh.geometry = smoothGeom;
        ownedGeometries.push(smoothGeom);
      }

      const srcMat = mesh.material;
      const mat =
        srcMat && !Array.isArray(srcMat) && srcMat instanceof THREE.MeshStandardMaterial
          ? srcMat.clone()
          : new THREE.MeshStandardMaterial({ color: 0x3a424e, metalness: 0.72, roughness: 0.28 });
      applyCamoFinishToMaterial(mat, camoId, camoHex, true);
      mesh.material = mat;
      ownedMaterials.push(mat);
    }
  });

  wrapper.add(uprightPivot);
  wrapper.updateMatrixWorld(true);

  const sockets: WeaponGlbSockets = {};
  const extractSocket = (nodeName: string): THREE.Vector3 | undefined => {
    const node = clone.getObjectByName(nodeName);
    if (!node) return undefined;
    const worldPos = new THREE.Vector3();
    node.getWorldPosition(worldPos);
    return wrapper.worldToLocal(worldPos);
  };
  sockets.muzzle = extractSocket('MuzzleSocket');
  sockets.eject = extractSocket('EjectSocket');
  sockets.sightRail = extractSocket('SightRailSocket');
  sockets.rightHandIK = extractSocket('RightHandIK');
  sockets.leftHandIK = extractSocket('LeftHandIK');

  return {
    group: wrapper,
    sockets,
    dispose: () => {
      ownedMaterials.forEach((m) => m.dispose());
      ownedGeometries.forEach((g) => g.dispose());
    },
  };
}

const mapEnvCache = new Map<string, Promise<THREE.Group | null>>();

/** Loads and caches a full Blender-built 3D map environment GLB if listed in manifest.json (`mapEnvs`). */
export function loadMapEnvironmentModel(mapId: string, enableShadows = true): Promise<THREE.Group | null> {
  const existing = mapEnvCache.get(mapId);
  if (existing) {
    return existing.then((scene) => (scene ? scene.clone(true) : null));
  }

  const promise = (async (): Promise<THREE.Group | null> => {
    await loadAssetManifest();
    if (!hasMapEnvAsset(mapId)) return null;
    try {
      const gltf = await gltfLoader.loadAsync(getMapEnvAssetUrl(mapId));
      const root = gltf.scene;
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = enableShadows;
          mesh.receiveShadow = enableShadows;
          const m = mesh.material;
          if (m instanceof THREE.MeshStandardMaterial) {
            m.envMapIntensity = Math.max(m.envMapIntensity, 1.15);
          }
        }
      });
      return root;
    } catch {
      return null;
    }
  })();

  mapEnvCache.set(mapId, promise);
  return promise.then((scene) => (scene ? scene.clone(true) : null));
}
