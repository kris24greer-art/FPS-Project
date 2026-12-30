import {fieldWeapons} from '../data/fieldWeapons';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CamoId, MapBiome, TeamId } from '../types/game';
import {
  getHdriAssetUrl,
  getMapEnvAssetUrl,
  getModelAssetUrl,
  getOpticModelAssetUrl,
  getWeaponModelAssetUrl,
  hasHdriAsset,
  hasMapEnvAsset,
  hasModelAsset,
  hasOpticModelAsset,
  loadAssetManifest,
} from '../utils/assetManifest';
import {
  DEFAULT_RETICLE_TUNING,
  normalizeHexColor,
  type ReticleStyle,
  type ReticleTuning,
} from '../utils/sightAlignmentStorage';

export interface WeaponMaterialGrade {
  /** Subtle multiplicative tonal grade applied on factory finish to prevent daylight blowout. */
  tintHex?: number;
  /** Minimum matte roughness floor so composite polymer/anodized receivers stay realistic. */
  minRoughness?: number;
  /** Optional metalness ceiling for matte composite polymer/FDE chassis. */
  maxMetalness?: number;
  /** Balanced PMREM environment reflection intensity (0.85 - 1.15). */
  envMapIntensity?: number;
}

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
  updateLocomotion: (dt: number, horizontalSpeed: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export interface BotLocomotionBlend {
  state: 'idle' | 'walk' | 'run';
  timeScale: number;
}

/**
 * Pure velocity-to-locomotion helper linking horizontal ground velocity (units/sec)
 * to walk/run clip selection and stride-matched AnimationAction.timeScale.
 */
export function computeBotLocomotionState(
  horizontalSpeed: number,
  currentState: 'idle' | 'walk' | 'run' = 'idle',
): BotLocomotionBlend {
  const speed = Number.isFinite(horizontalSpeed) ? Math.max(0, horizontalSpeed) : 0;
  // Hysteresis bands prevent rapid walk<->idle or walk<->run flickering at threshold speeds
  const idleExit = 0.34;
  const idleEnter = 0.22;
  const runEnter = 4.15;
  const runExit = 3.55;

  let nextState: 'idle' | 'walk' | 'run' = currentState;
  if (currentState === 'idle') {
    if (speed >= runEnter) nextState = 'run';
    else if (speed >= idleExit) nextState = 'walk';
  } else if (currentState === 'walk') {
    if (speed < idleEnter) nextState = 'idle';
    else if (speed >= runEnter) nextState = 'run';
  } else {
    if (speed < idleEnter) nextState = 'idle';
    else if (speed < runExit) nextState = 'walk';
  }

  if (nextState === 'idle') {
    return { state: 'idle', timeScale: 1.0 };
  }
  if (nextState === 'walk') {
    // Combine Soldier walk cycle covers ~2.45 world units/sec at timeScale 1.0
    const ts = Math.min(1.85, Math.max(0.45, speed / 2.45));
    return { state: 'walk', timeScale: ts };
  }
  // Combine Soldier run cycle covers ~5.25 world units/sec at timeScale 1.0
  const ts = Math.min(1.75, Math.max(0.65, speed / 5.25));
  return { state: 'run', timeScale: ts };
}

/**
 * Authored Combine/operator soldier GLBs (stitch_medic.glb, shadow_infiltrator.glb, etc.)
 * are exported facing +Z, whereas Vanguard Zero actors & botAI orient forward along -Z.
 */
export const SOLDIER_FORWARD_YAW_OFFSET = Math.PI;

let realAssetsMaxAnisotropy = 8;

/** Configures texture anisotropy for all loaded GLB assets, strictly capped at 8x. */
export function setRealAssetsMaxAnisotropy(maxAnisotropy: number): void {
  if (Number.isFinite(maxAnisotropy) && maxAnisotropy >= 1) {
    realAssetsMaxAnisotropy = Math.min(8, Math.max(1, Math.floor(maxAnisotropy)));
  }
}

export function getRealAssetsMaxAnisotropy(): number {
  return realAssetsMaxAnisotropy;
}

/**
 * Enforces correct GPU color spaces, mipmaps, and capped anisotropy (<= 8) on any GLB material:
 * - SRGBColorSpace on albedo (map) and emissiveMap
 * - NoColorSpace (linear) on normalMap, roughnessMap, metalnessMap, aoMap, bumpMap, alphaMap
 */
export function optimizeGlbMaterialTextures(mat: THREE.Material): void {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return;
  const aniso = Math.min(8, realAssetsMaxAnisotropy);
  const configure = (tex: THREE.Texture | null | undefined, isColor: boolean) => {
    if (!tex) return;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
  };
  configure(mat.map, true);
  configure(mat.emissiveMap, true);
  configure(mat.normalMap, false);
  configure(mat.roughnessMap, false);
  configure(mat.metalnessMap, false);
  configure(mat.aoMap, false);
  configure(mat.bumpMap, false);
  configure(mat.alphaMap, false);
}

const gltfLoader = new GLTFLoader();
const rgbeLoader = new HDRLoader();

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
  const orientPivot = new THREE.Group();
  // Rotate +Z-authored soldier rigs by PI so chest, head, and weapon face -Z (Three.js forward)
  orientPivot.rotation.y = SOLDIER_FORWARD_YAW_OFFSET;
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
        optimizeGlbMaterialTextures(mat);
        if (mat instanceof THREE.MeshStandardMaterial) {
          if (mesh.name.toLowerCase().includes('visor')) {
            mat.color.copy(visorTint);
            mat.emissive.copy(visorEmissive);
            mat.emissiveIntensity = 0.9;
            mat.roughness = 0.14;
            mat.metalness = 0.9;
            mat.envMapIntensity = 1.65;
          } else if (mat.map) {
            // Preserve authored photorealistic PBR textures from custom soldier GLBs
            mat.envMapIntensity = 1.3;
          } else {
            mat.color.multiply(armorTint);
            mat.envMapIntensity = 1.25;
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
  orientPivot.add(cloned);
  group.add(orientPivot);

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
  let smoothedSpeed = 0;
  if (actions.idle) {
    actions.idle.play();
  } else if (actions.run) {
    actions.run.play();
    currentState = 'run';
  }

  const applyStateTransition = (next: 'idle' | 'walk' | 'run', timeScale: number) => {
    const nextAction = actions[next] ?? actions.walk ?? actions.idle;
    if (!nextAction) return;
    if (next !== currentState) {
      const prevAction = actions[currentState];
      nextAction.reset();
      nextAction.setEffectiveTimeScale(timeScale);
      nextAction.setEffectiveWeight(1);
      nextAction.play();
      if (prevAction && prevAction !== nextAction) {
        prevAction.crossFadeTo(nextAction, next === 'idle' ? 0.22 : 0.16, true);
      }
      currentState = next;
    } else {
      nextAction.setEffectiveTimeScale(timeScale);
    }
  };

  const setState = (next: 'idle' | 'walk' | 'run') => {
    applyStateTransition(next, next === 'run' ? 1.05 : 1.0);
  };

  const updateLocomotion = (dt: number, horizontalSpeed: number) => {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    smoothedSpeed = THREE.MathUtils.damp(smoothedSpeed, Math.max(0, horizontalSpeed), 12, safeDt);
    const blend = computeBotLocomotionState(smoothedSpeed, currentState);
    applyStateTransition(blend.state, blend.timeScale);
    mixer.update(safeDt);
  };

  return {
    group,
    mixer,
    setState,
    updateLocomotion,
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
        optimizeGlbMaterialTextures(mat);
        mat.envMapIntensity = Math.max(mat.envMapIntensity, 1.15);
      }
    }
  });

  wrapper.add(clone);
  return wrapper;
}

const weaponModelCache = new Map<string, Promise<LoadedPropTemplate | null>>();

/**
 * Per-weapon default yaw orientation corrections (in radians around Y) applied after
 * aligning the weapon's longest axis along Z so every barrel faces straight downrange (-Z).
 */
export const WEAPON_GLB_YAW_OVERRIDES: Record<string, number> = {
  honey_badger: Math.PI,
};

/**
 * Computes tight physical bounds of actual visible weapon meshes, discarding empty helper nodes
 * and detached distant outlier meshes (e.g. stray studio floor/camera/prop artifacts in Sketchfab
 * GLBs) that would otherwise shrink the normalized weapon scale far below real-world size.
 */
export function computeWeaponMeshBounds(root: THREE.Object3D): {
  box: THREE.Box3;
  size: THREE.Vector3;
  center: THREE.Vector3;
} {
  root.updateMatrixWorld(true);
  const meshBoxes: { box: THREE.Box3; maxDim: number; center: THREE.Vector3 }[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (!mesh.visible) return;
      const b = new THREE.Box3().setFromObject(mesh);
      if (b.isEmpty()) return;
      const sz = new THREE.Vector3();
      const ct = new THREE.Vector3();
      b.getSize(sz);
      b.getCenter(ct);
      const maxDim = Math.max(sz.x, sz.y, sz.z);
      if (Number.isFinite(maxDim) && maxDim > 1e-6) {
        meshBoxes.push({ box: b, maxDim, center: ct });
      }
    }
  });

  if (meshBoxes.length === 0) {
    const fallbackBox = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    fallbackBox.getSize(size);
    fallbackBox.getCenter(center);
    return { box: fallbackBox, size, center };
  }

  // Anchor around the primary weapon assembly (largest mesh by span) and filter detached outliers
  meshBoxes.sort((a, b) => b.maxDim - a.maxDim);
  const primary = meshBoxes[0];
  const fullBox = new THREE.Box3();
  const clusterBox = primary.box.clone();
  const clusterRadius = Math.max(primary.maxDim * 1.45, 0.05);

  for (const entry of meshBoxes) {
    fullBox.union(entry.box);
    if (entry.center.distanceTo(primary.center) <= clusterRadius) {
      clusterBox.union(entry.box);
    }
  }

  const fullSize = new THREE.Vector3();
  const clusterSize = new THREE.Vector3();
  fullBox.getSize(fullSize);
  clusterBox.getSize(clusterSize);
  const fullSpan = Math.max(fullSize.x, fullSize.y, fullSize.z, 1e-6);
  const clusterSpan = Math.max(clusterSize.x, clusterSize.y, clusterSize.z, 1e-6);

  const chosenBox = fullSpan > clusterSpan * 1.55 ? clusterBox : fullBox;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  chosenBox.getSize(size);
  chosenBox.getCenter(center);
  return { box: chosenBox, size, center };
}

/**
 * Loads and caches a sculpted 3D weapon GLB from `/assets/models/weapons/<weaponId>.glb`.
 * Manifest-gated via `hasWeaponModelAsset` so zero 404s occur before Colab 3D weapon assets exist.
 */
export function loadWeaponModelTemplate(weaponId: string): Promise<LoadedPropTemplate | null> {
  if(fieldWeapons.some(w=>w.id===weaponId)) return Promise.resolve(null);
  const existing = weaponModelCache.get(weaponId);
  if (existing) return existing;

  const promise = (async (): Promise<LoadedPropTemplate | null> => {
    try {
      const gltf = await gltfLoader.loadAsync(`${getWeaponModelAssetUrl(weaponId)}?v=glb11`);
      const root = gltf.scene;
      const { box, size, center } = computeWeaponMeshBounds(root);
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

/** Applies HD BO1 Gold, animated Dark Matter, HD Diamond, animated Dark Aether, or realistic UHD factory PBR finish. */
export function applyCamoFinishToMaterial(
  mat: THREE.MeshStandardMaterial,
  camoId?: CamoId,
  camoHex?: string,
  isGlbMesh = false,
  materialGrade?: WeaponMaterialGrade,
): void {
  if (camoId === 'bo1_gold') {
    const tex = getMasteryCamoTexture('bo1_gold');
    mat.vertexColors = false;
    mat.map = tex;
    mat.color.setHex(0xffd459);
    mat.metalness = 0.96;
    mat.roughness = 0.13;
    mat.envMapIntensity = 2.2;
    mat.emissive.setHex(0x3a2504);
    mat.emissiveIntensity = 0.35;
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
    mat.envMapIntensity = 1.85;
    mat.emissive.setHex(0xffffff);
    mat.emissiveIntensity = 1.15;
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
    mat.envMapIntensity = 2.25;
    mat.emissive.setHex(0x1e293b);
    mat.emissiveIntensity = 0.3;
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
    mat.envMapIntensity = 1.75;
    mat.emissive.setHex(0xc4b5fd);
    mat.emissiveIntensity = 1.05;
    mat.needsUpdate = true;
    animatedCamoMaterials.add({ mat, kind: 'dark_aether' });
    return;
  }

  // Standard tactical camo or authentic UHD factory PBR finish (zero forced procedural brushed-normal overrides)
  if (isGlbMesh) {
    mat.vertexColors = false;
    optimizeGlbMaterialTextures(mat);
    const balancedEnv = Math.min(1.15, Math.max(0.85, materialGrade?.envMapIntensity ?? 1.0));
    const hasNativePbrMaps = Boolean(mat.map || mat.normalMap || mat.roughnessMap || mat.metalnessMap);
    if (hasNativePbrMaps) {
      mat.envMapIntensity = balancedEnv;
      if (mat.normalMap && mat.normalScale) {
        mat.normalScale.set(
          Math.min(1.0, Math.max(-1.0, mat.normalScale.x)),
          Math.min(1.0, Math.max(-1.0, mat.normalScale.y)),
        );
      }
      if (!mat.roughnessMap) {
        mat.roughness = Math.max(mat.roughness, materialGrade?.minRoughness ?? 0.36);
      } else if (materialGrade?.minRoughness) {
        mat.roughness = Math.max(mat.roughness, materialGrade.minRoughness);
      }
      if (materialGrade?.maxMetalness !== undefined) {
        mat.metalness = Math.min(mat.metalness, materialGrade.maxMetalness);
      }
      if (camoHex && camoId && camoId !== 'factory') {
        mat.color.set(camoHex);
      } else if (materialGrade?.tintHex !== undefined) {
        mat.color.setHex(materialGrade.tintHex);
      }
      mat.needsUpdate = true;
      return;
    }
    // Unmapped GLB sub-material (e.g. machined barrels/cylinders/screws): clean anodized gunmetal
    mat.envMapIntensity = balancedEnv;
    mat.roughness = Math.max(mat.roughness, materialGrade?.minRoughness ?? 0.38);
    mat.metalness = Math.min(materialGrade?.maxMetalness ?? 0.82, Math.max(mat.metalness, 0.58));
    if (camoHex && camoId && camoId !== 'factory') {
      mat.color.set(camoHex);
    } else if (materialGrade?.tintHex !== undefined) {
      mat.color.setHex(materialGrade.tintHex);
    } else if (mat.color.r < 0.03 && mat.color.g < 0.03 && mat.color.b < 0.03) {
      mat.color.setHex(0x282d33);
    }
    mat.needsUpdate = true;
  } else if (camoHex && camoId && camoId !== 'factory') {
    mat.color.set(camoHex);
    mat.needsUpdate = true;
  }
}

export interface WeaponGlbSockets {
  muzzle?: THREE.Vector3;
  eject?: THREE.Vector3;
  sightRail?: THREE.Vector3;
  rightHandIK?: THREE.Vector3;
  leftHandIK?: THREE.Vector3;
  /** Exact local-space center of a built-in optic sightline (preserved red dot or cleared holographic lens). */
  opticCenter?: THREE.Vector3;
  clearedOpticMeshes?: string[];
  preservedOpticMeshes?: string[];
}

/**
 * Matches built-in optic glass/lens meshes (by mesh name OR material name) that should render
 * as crystal-clear transparent glass while keeping optic housings, slides, and translucent mags opaque/untouched.
 */
export function isBuiltInOpticLensMesh(meshName: string, matName?: string): boolean {
  const meshLower = meshName.toLowerCase();
  const matLower = (matName ?? '').toLowerCase();
  const combined = `${meshLower} ${matLower}`;

  // Never treat translucent magazine bodies, ammo, or dedicated glowing reticle meshes as lens panes
  if (
    combined.includes('glass_body') ||
    combined.includes('mag') ||
    combined.includes('bullet') ||
    combined.includes('shell') ||
    combined.includes('casing') ||
    isBuiltInOpticReticleMesh(meshLower)
  ) {
    return false;
  }

  // Explicit compound lens/glass identifiers (e.g. AR-15 EOTech/magnifier, P90 Glass3, FN 502 RMR/Holosun/RedDot lens)
  const explicitLensPattern =
    /(glass_?scope|eotech_?sight_?glass|glass3_?glass|optic_?glass|scope_?glass|sight_?glass|reflex_?glass|reflex_?lens|scope_?lens|optic_?lens|sight_?lens|red_?dot_?glass|red_?dot_?lens|rmr_?glass|rmr_?lens|holosun_?glass|holosun_?lens|glass_?lens|lens_?glass|front_?glass|rear_?glass|glass_?front|glass_?rear|optic_?window|sight_?window|lense)/i;
  if (explicitLensPattern.test(meshLower) || explicitLensPattern.test(matLower)) {
    return true;
  }

  // Standalone glass/lens/window tokens on either mesh or material name (excluding non-lens hardware words)
  const hardwareExcludePattern =
    /(housing|frame|body|slide|barrel|grip|mount|rail|base|cap|turret|screw|battery|button|switch|cover|hood|shroud|suppressor|silencer|stock|receiver)/i;
  const standaloneLensToken = /(^|[^a-z])(glass|lens|lense|window|crystal)([^a-z]|$)/i;
  if (
    (standaloneLensToken.test(meshLower) || standaloneLensToken.test(matLower)) &&
    !hardwareExcludePattern.test(meshLower) &&
    !hardwareExcludePattern.test(matLower)
  ) {
    return true;
  }

  return false;
}

/** Creates a crystal-clear transparent PBR optic lens glass material (zero gray/dark opaque fill). */
export function createBuiltInOpticGlassMaterial(opacity = 0.08): THREE.MeshStandardMaterial {
  const safeOpacity = THREE.MathUtils.clamp(opacity, 0.06, 0.12);
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: safeOpacity,
    depthWrite: false,
    roughness: 0.05,
    metalness: 0.0,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });
}

/** Matches built-in illuminated reticle/red-dot meshes that must be preserved untouched (e.g. P90 Red_dot_Accs1_0). */
export function isBuiltInOpticReticleMesh(meshName: string): boolean {
  const n = meshName.toLowerCase();
  if (
    /(glass|lens|lense|window|housing|frame|body|mount|rail|base|hood|shroud|cover|cap|turret|screw|battery|button|switch|slide)/i.test(
      n,
    )
  ) {
    return false;
  }
  return n.includes('red_dot') || n.includes('reddot') || n.includes('reticle');
}

export interface ReticleController {
  group: THREE.Group;
  basePosition: THREE.Vector3;
  applyTuning: (tuning: ReticleTuning) => void;
  dispose: () => void;
}

/**
 * Creates a crisp, unlit 3D holographic reticle group (Dot, Circle + Dot, Crosshair Dot, or Chevron)
 * that supports 60 FPS live updates to placement (offset X/Y/Z), size/scale, hex color, glow intensity,
 * and reticle pattern without ever tinting or modifying surrounding clear optic glass.
 */
export function createAdjustableReticle(
  basePosition: THREE.Vector3,
  initialTuning: ReticleTuning = DEFAULT_RETICLE_TUNING,
  baseScale = 1.0,
  groupName = '__adjustable_optic_reticle__',
): ReticleController {
  const group = new THREE.Group();
  group.name = groupName;
  const anchor = basePosition.clone();

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xff2218,
    transparent: true,
    opacity: 1.0,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff2218,
    transparent: true,
    opacity: 0.78,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });

  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xff3528,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });

  let activeGeometries: THREE.BufferGeometry[] = [];
  let haloMeshes: THREE.Mesh[] = [];
  let currentStyle: ReticleStyle | null = null;

  const clearPattern = () => {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    for (const g of activeGeometries) g.dispose();
    activeGeometries = [];
    haloMeshes = [];
  };

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    activeGeometries.push(g);
    return g;
  };

  const buildPattern = (style: ReticleStyle) => {
    clearPattern();
    currentStyle = style;

    if (style === 'dot') {
      const dot = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.00115, 18)), coreMat);
      dot.renderOrder = 7;
      group.add(dot);

      const halo = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.00235, 18)), haloMat);
      halo.position.z = -0.00018;
      halo.renderOrder = 6;
      group.add(halo);
      haloMeshes.push(halo);
      return;
    }

    if (style === 'circle_dot') {
      const dot = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.00105, 16)), coreMat);
      dot.renderOrder = 7;
      group.add(dot);

      const dotHalo = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.002, 16)), haloMat);
      dotHalo.position.z = -0.00018;
      dotHalo.renderOrder = 6;
      group.add(dotHalo);
      haloMeshes.push(dotHalo);

      const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.0046, 0.00525, 32)), ringMat);
      ring.renderOrder = 7;
      group.add(ring);

      const ringHalo = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.00425, 0.00565, 32)), haloMat);
      ringHalo.position.z = -0.00018;
      ringHalo.renderOrder = 6;
      group.add(ringHalo);
      haloMeshes.push(ringHalo);

      const tickGeo = trackGeo(new THREE.PlaneGeometry(0.00055, 0.0017));
      const tickOffsets: [number, number, number][] = [
        [0, 0.0056, 0],
        [0, -0.0056, 0],
        [0.0056, 0, Math.PI / 2],
        [-0.0056, 0, Math.PI / 2],
      ];
      for (const [tx, ty, rotZ] of tickOffsets) {
        const tick = new THREE.Mesh(tickGeo, ringMat);
        tick.position.set(tx, ty, 0);
        tick.rotation.z = rotZ;
        tick.renderOrder = 7;
        group.add(tick);
      }
      return;
    }

    if (style === 'crosshair_dot') {
      const dot = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.00095, 16)), coreMat);
      dot.renderOrder = 7;
      group.add(dot);

      const dotHalo = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.0019, 16)), haloMat);
      dotHalo.position.z = -0.00018;
      dotHalo.renderOrder = 6;
      group.add(dotHalo);
      haloMeshes.push(dotHalo);

      const barGeo = trackGeo(new THREE.PlaneGeometry(0.00046, 0.0036));
      const barHaloGeo = trackGeo(new THREE.PlaneGeometry(0.00095, 0.004));
      const barPositions: [number, number, number][] = [
        [0, 0.0038, 0],
        [0, -0.0038, 0],
        [0.0038, 0, Math.PI / 2],
        [-0.0038, 0, Math.PI / 2],
      ];
      for (const [bx, by, rotZ] of barPositions) {
        const bar = new THREE.Mesh(barGeo, ringMat);
        bar.position.set(bx, by, 0);
        bar.rotation.z = rotZ;
        bar.renderOrder = 7;
        group.add(bar);

        const barHalo = new THREE.Mesh(barHaloGeo, haloMat);
        barHalo.position.set(bx, by, -0.00018);
        barHalo.rotation.z = rotZ;
        barHalo.renderOrder = 6;
        group.add(barHalo);
        haloMeshes.push(barHalo);
      }
      return;
    }

    // Chevron (^ apex centered precisely at (0, 0) for dead-center zeroing)
    const armLen = 0.0052;
    const armThick = 0.00068;
    const angle = Math.PI * 0.25; // 45° tactical chevron legs
    const armGeo = trackGeo(new THREE.PlaneGeometry(armThick, armLen));
    const armHaloGeo = trackGeo(new THREE.PlaneGeometry(armThick * 2.1, armLen * 1.08));
    for (const side of [-1, 1] as const) {
      const dx = side * Math.sin(angle) * (armLen * 0.5);
      const dy = -Math.cos(angle) * (armLen * 0.5);
      const arm = new THREE.Mesh(armGeo, coreMat);
      arm.position.set(dx, dy, 0);
      arm.rotation.z = side * angle;
      arm.renderOrder = 7;
      group.add(arm);

      const armHalo = new THREE.Mesh(armHaloGeo, haloMat);
      armHalo.position.set(dx, dy, -0.00018);
      armHalo.rotation.z = side * angle;
      armHalo.renderOrder = 6;
      group.add(armHalo);
      haloMeshes.push(armHalo);
    }

    const apexDot = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.00062, 12)), coreMat);
    apexDot.renderOrder = 8;
    group.add(apexDot);
  };

  const applyTuning = (tuning: ReticleTuning) => {
    const safeStyle: ReticleStyle =
      tuning.style === 'dot' ||
      tuning.style === 'circle_dot' ||
      tuning.style === 'crosshair_dot' ||
      tuning.style === 'chevron'
        ? tuning.style
        : 'dot';
    if (safeStyle !== currentStyle) {
      buildPattern(safeStyle);
    }

    const ox = Number.isFinite(tuning.offset[0]) ? THREE.MathUtils.clamp(tuning.offset[0], -0.08, 0.08) : 0;
    const oy = Number.isFinite(tuning.offset[1]) ? THREE.MathUtils.clamp(tuning.offset[1], -0.08, 0.08) : 0;
    const oz = Number.isFinite(tuning.offset[2]) ? THREE.MathUtils.clamp(tuning.offset[2], -0.08, 0.08) : 0;
    group.position.set(anchor.x + ox, anchor.y + oy, anchor.z + oz);

    const safeScale = THREE.MathUtils.clamp(
      Number.isFinite(tuning.scale) ? tuning.scale : 1.0,
      0.2,
      3.0,
    );
    group.scale.setScalar(safeScale * baseScale);

    const hex = normalizeHexColor(tuning.color, '#ff2218');
    const glow = THREE.MathUtils.clamp(
      Number.isFinite(tuning.glowIntensity) ? tuning.glowIntensity : 1.4,
      0.5,
      3.0,
    );
    const glowNorm = (glow - 0.5) / 2.5; // 0..1
    const coreColor = new THREE.Color(hex).multiplyScalar(THREE.MathUtils.lerp(0.65, 1.85, glowNorm));
    const ringColor = new THREE.Color(hex).multiplyScalar(THREE.MathUtils.lerp(0.58, 1.55, glowNorm));
    const haloColor = new THREE.Color(hex).multiplyScalar(THREE.MathUtils.lerp(0.55, 1.45, glowNorm));

    coreMat.color.copy(coreColor);
    coreMat.opacity = THREE.MathUtils.clamp(0.58 + glowNorm * 0.42, 0.55, 1.0);
    ringMat.color.copy(ringColor);
    ringMat.opacity = THREE.MathUtils.clamp(0.42 + glowNorm * 0.52, 0.4, 0.96);
    haloMat.color.copy(haloColor);
    haloMat.opacity = THREE.MathUtils.clamp(0.1 + glowNorm * 0.58, 0.08, 0.7);

    const haloScale = THREE.MathUtils.lerp(0.86, 1.32, glowNorm);
    for (const hm of haloMeshes) {
      hm.scale.setScalar(haloScale);
    }
  };

  applyTuning(initialTuning);

  return {
    group,
    basePosition: anchor,
    applyTuning,
    dispose: () => {
      clearPattern();
      coreMat.dispose();
      ringMat.dispose();
      haloMat.dispose();
    },
  };
}

/**
 * Instantiates a sculpted 3D weapon GLB normalized to targetLength along -Z (camera forward),
 * upright (top rail +Y, magazine/grip -Y), with welded smooth normals, Mastery camo support,
 * clear built-in optic glass, preserved built-in red dots, and exact embedded glTF sockets.
 */
export function createFittedWeaponModelInstance(
  tpl: LoadedPropTemplate,
  targetLength: number,
  camoHex?: string,
  camoId?: CamoId,
  materialGrade?: WeaponMaterialGrade,
  initialReticleTuning?: ReticleTuning,
  baseYawOffset?: number,
): {
  group: THREE.Group;
  sockets: WeaponGlbSockets;
  reticleController?: ReticleController;
  dispose: () => void;
} {
  const wrapper = new THREE.Group();
  const uprightPivot = new THREE.Group();
  const orientPivot = new THREE.Group();
  const clone = tpl.scene.clone(true);
  const ownedMaterials: THREE.Material[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];

  // Re-evaluate mesh-only cluster bounds if template has non-zero outlier spans
  const measured = computeWeaponMeshBounds(clone);
  const effectiveSize =
    measured.size.lengthSq() > 1e-8 ? measured.size : tpl.size;
  const effectiveCenter =
    measured.size.lengthSq() > 1e-8 ? measured.center : tpl.center;

  const maxSpan = Math.max(effectiveSize.x, effectiveSize.y, effectiveSize.z, 0.001);
  const s = targetLength / maxSpan;
  clone.scale.setScalar(s);
  clone.position.set(-effectiveCenter.x * s, -effectiveCenter.y * s, -effectiveCenter.z * s);
  orientPivot.add(clone);

  // Orient every weapon barrel strictly straight forward (-Z forward, +Y up)
  if (effectiveSize.y > effectiveSize.z * 1.35 && effectiveSize.y > effectiveSize.x * 1.35) {
    orientPivot.rotation.x = -Math.PI / 2;
    uprightPivot.rotation.z = Math.PI;
  } else if (effectiveSize.x > effectiveSize.z * 1.35 && effectiveSize.x > effectiveSize.y * 1.35) {
    orientPivot.rotation.y = Math.PI / 2;
  }

  // Apply per-weapon horizontal yaw correction (e.g. honey_badger 180° flip so barrel points -Z downrange)
  const resolvedYawOffset =
    typeof baseYawOffset === 'number' && Number.isFinite(baseYawOffset)
      ? baseYawOffset
      : WEAPON_GLB_YAW_OVERRIDES[tpl.slug] ?? 0;
  if (resolvedYawOffset !== 0) {
    uprightPivot.rotation.y += resolvedYawOffset;
  }

  uprightPivot.add(orientPivot);
  uprightPivot.position.set(0, 0.01, -targetLength * 0.06);
  wrapper.add(uprightPivot);
  wrapper.updateMatrixWorld(true);

  const orientedWeaponBox = new THREE.Box3().setFromObject(uprightPivot);
  const orientedWeaponSize = new THREE.Vector3();
  orientedWeaponBox.getSize(orientedWeaponSize);
  const upperOpticMinY = orientedWeaponBox.min.y + orientedWeaponSize.y * 0.68;

  const opticLensMeshes: THREE.Mesh[] = [];
  const preservedReticleMeshes: THREE.Mesh[] = [];
  const clearedOpticMeshes: string[] = [];
  const preservedOpticMeshes: string[] = [];

  const getPrimaryMat = (mesh: THREE.Mesh): THREE.Material | null =>
    Array.isArray(mesh.material) ? mesh.material[0] ?? null : mesh.material ?? null;

  const isAuthoredTransparentOpticGlass = (mesh: THREE.Mesh, mat: THREE.Material | null): boolean => {
    if (!mat) return false;
    const matLower = (mat.name ?? '').toLowerCase();
    const meshLower = mesh.name.toLowerCase();
    if (meshLower.includes('mag') || matLower.includes('mag') || meshLower.includes('glass_body')) {
      return false;
    }
    const std = mat as THREE.MeshPhysicalMaterial;
    const hasGlassAlpha =
      mat.transparent === true ||
      (typeof mat.opacity === 'number' && mat.opacity < 0.98) ||
      (typeof std.transmission === 'number' && std.transmission > 0.05);
    if (!hasGlassAlpha) return false;
    const mBox = new THREE.Box3().setFromObject(mesh);
    const mCenter = new THREE.Vector3();
    mBox.getCenter(mCenter);
    return mCenter.y >= upperOpticMinY;
  };

  // Pre-collect optic lens meshes (by mesh name, material name, or authored glass transparency in upper optic zone)
  const detectedLensSet = new Set<THREE.Mesh>();
  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const srcMat = getPrimaryMat(mesh);
      if (
        isBuiltInOpticLensMesh(mesh.name, srcMat?.name) ||
        isAuthoredTransparentOpticGlass(mesh, srcMat)
      ) {
        detectedLensSet.add(mesh);
      }
    }
  });

  // Geometric fallback specifically for FN 502 Tactical if its optic lens uses an unnamed opaque material:
  // locate only a thin, centered pane sitting inside the top reflex sight window (keeping optic housing opaque).
  if (detectedLensSet.size === 0 && tpl.slug === 'fn_502_tactical_.22_lr') {
    const candidates: { mesh: THREE.Mesh; volume: number }[] = [];
    clone.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      if (isBuiltInOpticReticleMesh(mesh.name)) return;
      const mBox = new THREE.Box3().setFromObject(mesh);
      if (mBox.isEmpty()) return;
      const mSize = new THREE.Vector3();
      const mCenter = new THREE.Vector3();
      mBox.getSize(mSize);
      mBox.getCenter(mCenter);
      const inUpperSightZone = mCenter.y >= orientedWeaponBox.min.y + orientedWeaponSize.y * 0.72;
      const centeredOnBore = Math.abs(mCenter.x) <= Math.max(0.012, orientedWeaponSize.x * 0.25);
      const isThinLensPane =
        mSize.z <= Math.max(0.008, mSize.x * 0.45) &&
        mSize.x >= 0.006 &&
        mSize.x <= 0.045 &&
        mSize.y >= 0.006 &&
        mSize.y <= 0.04;
      if (inUpperSightZone && centeredOnBore && isThinLensPane) {
        candidates.push({ mesh, volume: mSize.x * mSize.y * Math.max(mSize.z, 0.0005) });
      }
    });
    if (candidates.length > 0) {
      candidates.sort((a, b) => a.volume - b.volume);
      detectedLensSet.add(candidates[0].mesh);
    }
  }

  // Multi-pane optics (e.g. AR-15 magnifier + EOTech = 4 panes) use 0.06 opacity; single panes use 0.08
  const clearGlassOpacity = detectedLensSet.size >= 3 ? 0.06 : 0.08;

  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = false;
      mesh.receiveShadow = false;

      // Preserve native GLB normals and embedded PBR UVs — zero mergeVertices/Laplacian smoothing!
      if (!mesh.geometry.getAttribute('normal')) {
        const clonedGeo = mesh.geometry.clone();
        clonedGeo.computeVertexNormals();
        mesh.geometry = clonedGeo;
        ownedGeometries.push(clonedGeo);
      }

      // 1. Preserve existing built-in red dot / reflex accessory mesh untouched (e.g. P90 Red_dot_Accs1_0)
      if (isBuiltInOpticReticleMesh(mesh.name)) {
        const srcMat = mesh.material;
        if (srcMat && !Array.isArray(srcMat)) {
          const clonedReticleMat = srcMat.clone();
          optimizeGlbMaterialTextures(clonedReticleMat);
          mesh.material = clonedReticleMat;
          ownedMaterials.push(clonedReticleMat);
        }
        preservedReticleMeshes.push(mesh);
        preservedOpticMeshes.push(mesh.name);
        return;
      }

      // 2. Convert opaque/hazy built-in optic lenses to crystal-clear transparent glass (zero gray/dark fill)
      if (detectedLensSet.has(mesh)) {
        const clearLensMat = createBuiltInOpticGlassMaterial(clearGlassOpacity);
        mesh.material = clearLensMat;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.renderOrder = 4;
        ownedMaterials.push(clearLensMat);
        opticLensMeshes.push(mesh);
        clearedOpticMeshes.push(mesh.name);
        return;
      }

      const srcMat = mesh.material;
      const mat =
        srcMat && !Array.isArray(srcMat) && srcMat instanceof THREE.MeshStandardMaterial
          ? srcMat.clone()
          : new THREE.MeshStandardMaterial({ color: 0x3a424e, metalness: 0.65, roughness: 0.38 });
      applyCamoFinishToMaterial(mat, camoId, camoHex, true, materialGrade);
      mesh.material = mat;
      ownedMaterials.push(mat);
    }
  });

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
  if (clearedOpticMeshes.length > 0) sockets.clearedOpticMeshes = clearedOpticMeshes;
  if (preservedOpticMeshes.length > 0) sockets.preservedOpticMeshes = preservedOpticMeshes;

  const computeMeshesLocalCenter = (meshes: THREE.Mesh[]): THREE.Vector3 | undefined => {
    if (meshes.length === 0) return undefined;
    const accBox = new THREE.Box3();
    for (const m of meshes) {
      accBox.expandByObject(m);
    }
    if (accBox.isEmpty()) return undefined;
    const center = new THREE.Vector3();
    accBox.getCenter(center);
    return wrapper.worldToLocal(center);
  };

  let reticleController: ReticleController | undefined;

  if (opticLensMeshes.length > 0) {
    // Built-in optic lenses cleared to crystal-clear glass:
    // - Multi-pane EOTech + magnifier (ar_vx4): mount adjustable EOTech holographic ring + 1-MOA center dot
    // - Single-pane reflex sight (smg_p90_pdw Glass3_glass_0): preserve housing + project crisp adjustable dot dead-center
    const eotechLenses = opticLensMeshes.filter((m) => m.name.toLowerCase().includes('eotech'));
    const isHoloEotech = eotechLenses.length > 0;
    const reticleAnchorMeshes = isHoloEotech ? eotechLenses : opticLensMeshes;
    const lensCenter = computeMeshesLocalCenter(opticLensMeshes);
    const reticleCenter = computeMeshesLocalCenter(reticleAnchorMeshes) ?? lensCenter;

    if (lensCenter && reticleCenter) {
      // Keep X/Y coaxial with the full optic tube/lens center, placed at the glass Z plane
      const sightPoint = new THREE.Vector3(lensCenter.x, lensCenter.y, reticleCenter.z);
      sockets.opticCenter = sightPoint.clone();

      const defaultBuiltIn: ReticleTuning = initialReticleTuning ?? {
        offset: [0, 0, 0],
        scale: 1.0,
        color: '#ff2218',
        glowIntensity: isHoloEotech ? 1.45 : 1.4,
        style: isHoloEotech ? 'circle_dot' : 'dot',
      };
      reticleController = createAdjustableReticle(
        sightPoint,
        defaultBuiltIn,
        1.0,
        '__builtin_optic_reticle__',
      );
      wrapper.add(reticleController.group);
    }
  } else if (preservedReticleMeshes.length > 0) {
    sockets.opticCenter = computeMeshesLocalCenter(preservedReticleMeshes);
  }

  return {
    group: wrapper,
    sockets,
    reticleController,
    dispose: () => {
      reticleController?.dispose();
      ownedMaterials.forEach((m) => m.dispose());
      ownedGeometries.forEach((g) => g.dispose());
    },
  };
}

const opticModelCache = new Map<string, Promise<LoadedPropTemplate | null>>();

/** Maps a Gunsmith optic attachment ID + weapon class to a real 3D optic GLB slug in manifest.json. */
export function resolveOpticGlbId(
  opticId: string,
  weaponClass: string,
): 'red_dot_sight' | 'crimson_trace_cts-1550_red_dot_sight' | null {
  if (opticId === 'red_dot_sight') return 'red_dot_sight';
  if (opticId === 'crimson_trace_cts-1550_red_dot_sight') {
    return 'crimson_trace_cts-1550_red_dot_sight';
  }
  if (
    opticId === 'red_dot' ||
    opticId === 'red_dot_2' ||
    opticId === 'red_dot_3' ||
    opticId === 'red_dot_4' ||
    opticId === 'red_dot_5' ||
    opticId === 'red_dot_6'
  ) {
    return weaponClass === 'Handgun'
      ? 'crimson_trace_cts-1550_red_dot_sight'
      : 'red_dot_sight';
  }
  return null;
}

/** Matches glass/lens meshes inside standalone optic .glb files (e.g. red_dot_sight, crimson_trace_cts-1550). */
export function isStandaloneOpticGlassMesh(meshName: string, matName?: string): boolean {
  const n = `${meshName} ${matName ?? ''}`.toLowerCase();
  if (n.includes('body') && !n.includes('glass') && !n.includes('lens')) return false;
  return (
    n.includes('glass') ||
    n.includes('lens') ||
    n.includes('window') ||
    n.includes('mirror') ||
    n.includes('pane') ||
    n.includes('crystal') ||
    n.includes('optic_lens')
  );
}

/**
 * Loads and caches a realistic 3D optic GLB from `/assets/models/optics/<opticId>.glb`
 * when listed in manifest.json (`optics`).
 */
export function loadOpticModelTemplate(opticId: string): Promise<LoadedPropTemplate | null> {
  const existing = opticModelCache.get(opticId);
  if (existing) return existing;

  const promise = (async (): Promise<LoadedPropTemplate | null> => {
    await loadAssetManifest();
    if (!hasOpticModelAsset(opticId)) return null;
    try {
      const gltf = await gltfLoader.loadAsync(getOpticModelAssetUrl(opticId));
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      return { slug: opticId, scene: root, size, center, minY: box.min.y };
    } catch {
      return null;
    }
  })();

  opticModelCache.set(opticId, promise);
  return promise;
}

export interface FittedOpticInstance {
  group: THREE.Group;
  /** Local-space center of the illuminated reticle inside the optic window. */
  reticleCenter: THREE.Vector3;
  /** Live 60 FPS controller for reticle placement, scale, color, glow intensity, and style. */
  reticleController: ReticleController;
  dispose: () => void;
}

/**
 * Normalizes a loaded standalone optic .glb to rest flush on a rail at y = 0, facing -Z forward.
 * Preserves native normals & embedded PBR textures (zero mergeVertices, zero brushedNormal),
 * replaces lens meshes with crystal-clear glass (opacity 0.08, depthWrite: false, castShadow: false),
 * and centers a glowing unlit adjustable reticle dead-on the sight axis.
 */
export function createFittedOpticModelInstance(
  tpl: LoadedPropTemplate,
  targetLength: number,
  initialReticleTuning?: ReticleTuning,
): FittedOpticInstance {
  const wrapper = new THREE.Group();
  wrapper.name = `OpticGLB_${tpl.slug}`;

  const clone = tpl.scene.clone(true);
  const ownedMaterials: THREE.Material[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const glassMeshes: THREE.Mesh[] = [];

  // Orient longest horizontal axis along -Z forward, resting flush on y = 0
  const rawLen = Math.max(tpl.size.x, tpl.size.z, 0.001);
  const scale = targetLength / rawLen;
  clone.scale.setScalar(scale);

  const pivot = new THREE.Group();
  if (tpl.size.x > tpl.size.z * 1.08) {
    pivot.rotation.y = Math.PI / 2;
  }
  pivot.add(clone);
  pivot.updateMatrixWorld(true);

  const orientedBox = new THREE.Box3().setFromObject(pivot);
  const orientedCenter = new THREE.Vector3();
  orientedBox.getCenter(orientedCenter);
  clone.position.set(
    -orientedCenter.x,
    -orientedBox.min.y,
    -orientedCenter.z,
  );
  // Apply center offset cleanly in wrapper space
  pivot.position.set(0, 0, 0);
  pivot.updateMatrixWorld(true);
  const postBox = new THREE.Box3().setFromObject(pivot);
  const postCenter = new THREE.Vector3();
  postBox.getCenter(postCenter);
  pivot.position.set(-postCenter.x, -postBox.min.y, -postCenter.z);

  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = false;
      mesh.receiveShadow = false;

      if (!mesh.geometry.getAttribute('normal')) {
        const clonedGeo = mesh.geometry.clone();
        clonedGeo.computeVertexNormals();
        mesh.geometry = clonedGeo;
        ownedGeometries.push(clonedGeo);
      }

      const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const matName = srcMat?.name ?? '';
      if (isStandaloneOpticGlassMesh(mesh.name, matName)) {
        const clearLensMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.08,
          depthWrite: false,
          toneMapped: false,
          side: THREE.DoubleSide,
        });
        mesh.material = clearLensMat;
        mesh.renderOrder = 4;
        ownedMaterials.push(clearLensMat);
        glassMeshes.push(mesh);
        return;
      }

      if (srcMat && srcMat instanceof THREE.MeshStandardMaterial) {
        const mat = srcMat.clone();
        optimizeGlbMaterialTextures(mat);
        mat.vertexColors = false;
        mat.roughness = Math.max(mat.roughness, 0.42);
        mat.envMapIntensity = THREE.MathUtils.clamp(mat.envMapIntensity || 1.0, 0.85, 1.12);
        mesh.material = mat;
        ownedMaterials.push(mat);
      }
    }
  });

  wrapper.add(pivot);
  wrapper.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(wrapper);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);

  let reticleCenter = new THREE.Vector3(0, finalSize.y * 0.62, 0);
  if (glassMeshes.length > 0) {
    const glassBox = new THREE.Box3();
    for (const gm of glassMeshes) glassBox.expandByObject(gm);
    if (!glassBox.isEmpty()) {
      const worldCenter = new THREE.Vector3();
      glassBox.getCenter(worldCenter);
      reticleCenter = wrapper.worldToLocal(worldCenter);
    }
  }

  // Mount live-adjustable glowing unlit reticle dead-center on the optic sight axis
  const reticleController = createAdjustableReticle(
    reticleCenter,
    initialReticleTuning ?? DEFAULT_RETICLE_TUNING,
    1.0,
    '__optic_glb_reticle__',
  );
  wrapper.add(reticleController.group);

  return {
    group: wrapper,
    reticleCenter,
    reticleController,
    dispose: () => {
      reticleController.dispose();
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
            optimizeGlbMaterialTextures(m);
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
