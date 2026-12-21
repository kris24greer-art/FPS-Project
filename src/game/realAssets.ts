import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MapBiome, TeamId } from '../types/game';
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
 * Clones the rigged Soldier.glb with independent skeleton & AnimationMixer (Idle/Walk/Run),
 * normalized to 1.74m tall, grounded at y = 0, facing -Z with tactical Alpha/Bravo IFF styling.
 */
export function createRiggedSoldierInstance(
  gltf: GLTF,
  team: TeamId,
  enableShadows: boolean,
): RiggedSoldierController {
  const group = new THREE.Group();
  const cloned = SkeletonUtils.clone(gltf.scene);
  const ownedMaterials: THREE.Material[] = [];

  const isAlpha = team === 'alpha';
  const armorTint = new THREE.Color(isAlpha ? 0x9ec5eb : 0xe3b89a);
  const visorTint = new THREE.Color(isAlpha ? 0x38bdf8 : 0xf97316);
  const visorEmissive = new THREE.Color(isAlpha ? 0x0c4a6e : 0x7c2d12);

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
            mat.emissiveIntensity = 0.85;
            mat.roughness = 0.14;
            mat.metalness = 0.9;
            mat.envMapIntensity = 1.8;
          } else {
            // Preserve photorealistic PBR maps while subtly tinting armor for clear team readability
            mat.color.multiply(armorTint);
            mat.envMapIntensity = 1.25;
          }
        }
        mesh.material = mat;
        ownedMaterials.push(mat);
      }
    }
  });

  // Measure height and normalize cleanly to 1.74m tall, grounded at y = 0
  cloned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  box.getSize(size);
  const targetHeight = 1.74;
  const scale = size.y > 0.01 ? targetHeight / size.y : 1;
  cloned.scale.multiplyScalar(scale);
  cloned.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(cloned);
  cloned.position.y -= scaledBox.min.y;
  // Soldier.glb faces -Z naturally in Three.js; ensure exact forward alignment
  group.add(cloned);

  // Add compact tactical shoulder IFF beacon so allies/enemies read cleanly at long range
  const beaconGeo = new THREE.BoxGeometry(0.11, 0.045, 0.11);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: visorTint,
    emissive: visorTint,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.4,
  });
  ownedMaterials.push(beaconMat);
  const leftBeacon = new THREE.Mesh(beaconGeo, beaconMat);
  leftBeacon.position.set(-0.24, 1.38, 0.0);
  const rightBeacon = new THREE.Mesh(beaconGeo, beaconMat);
  rightBeacon.position.set(0.24, 1.38, 0.0);
  group.add(leftBeacon, rightBeacon);

  const mixer = new THREE.AnimationMixer(cloned);
  const findClip = (name: string) =>
    gltf.animations.find((c) => c.name.toLowerCase() === name.toLowerCase()) ?? null;

  const idleClip = findClip('Idle');
  const walkClip = findClip('Walk');
  const runClip = findClip('Run');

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
      beaconGeo.dispose();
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

/**
 * Instantiates a sculpted 3D weapon GLB normalized to targetLength along -Z (camera forward),
 * centered cleanly for first-person viewmodel & Armory turntable display.
 */
export function createFittedWeaponModelInstance(
  tpl: LoadedPropTemplate,
  targetLength: number,
  camoHex?: string,
): { group: THREE.Group; dispose: () => void } {
  const wrapper = new THREE.Group();
  const orientPivot = new THREE.Group();
  const clone = tpl.scene.clone(true);
  const ownedMaterials: THREE.Material[] = [];

  const maxSpan = Math.max(tpl.size.x, tpl.size.y, tpl.size.z, 0.001);
  const s = targetLength / maxSpan;
  clone.scale.setScalar(s);
  clone.position.set(-tpl.center.x * s, -tpl.center.y * s, -tpl.center.z * s);
  orientPivot.add(clone);

  // TripoSR exports weapon length along +Y (pointing straight up) and top rail along +Z.
  // Rotate -90 deg around X so barrel points straight forward (-Z), top rail points up (+Y), and grip points down (-Y).
  if (tpl.size.y > tpl.size.z * 1.35 && tpl.size.y > tpl.size.x * 1.35) {
    orientPivot.rotation.x = -Math.PI / 2;
  } else if (tpl.size.x > tpl.size.z * 1.35 && tpl.size.x > tpl.size.y * 1.35) {
    orientPivot.rotation.y = Math.PI / 2;
  }
  // Nudge slightly forward so receiver & grip seat naturally in operator's hands
  orientPivot.position.set(0, 0.015, -targetLength * 0.08);

  const tintColor = camoHex ? new THREE.Color(camoHex) : null;
  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      const srcMat = mesh.material;
      if (srcMat && !Array.isArray(srcMat)) {
        const mat = srcMat.clone();
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.envMapIntensity = Math.max(mat.envMapIntensity, 1.75);
          mat.roughness = Math.min(mat.roughness, 0.44);
          mat.metalness = Math.max(mat.metalness, 0.42);
          if (tintColor) {
            mat.color.lerp(tintColor, 0.42);
          }
        }
        mesh.material = mat;
        ownedMaterials.push(mat);
      }
    }
  });

  wrapper.add(orientPivot);
  return {
    group: wrapper,
    dispose: () => {
      ownedMaterials.forEach((m) => m.dispose());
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
