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

const camoTextureCache = new Map<string, THREE.CanvasTexture>();

function getMasteryCamoTexture(kind: 'bo1_gold' | 'dark_matter' | 'diamond_mastery' | 'dark_aether'): THREE.CanvasTexture | null {
  const existing = camoTextureCache.get(kind);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (kind === 'bo1_gold') {
    // Classic Black Ops 1 24K Mirror-Polished Gold with fine brushed grain & rich specular highlights
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#ffd86b');
    grad.addColorStop(0.28, '#f5b82e');
    grad.addColorStop(0.55, '#ffe285');
    grad.addColorStop(0.8, '#d49415');
    grad.addColorStop(1, '#ffd55e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    // Subtle micro-brushed horizontal metallic luster
    for (let y = 0; y < 512; y += 2) {
      const a = 0.03 + ((y * 37) % 10) * 0.008;
      ctx.fillStyle = y % 4 === 0 ? `rgba(255,250,210,${a})` : `rgba(120,76,8,${a})`;
      ctx.fillRect(0, y, 512, 1);
    }
  } else if (kind === 'dark_matter') {
    // Iconic BO3 Dark Matter: deep cosmic obsidian-violet base with glowing purple/magenta/cyan plasma nebula veins
    ctx.fillStyle = '#090314';
    ctx.fillRect(0, 0, 512, 512);
    const blobs = [
      [110, 130, 175, 'rgba(147,51,234,0.85)'],
      [350, 180, 190, 'rgba(236,72,153,0.75)'],
      [240, 360, 200, 'rgba(124,58,237,0.85)'],
      [420, 410, 150, 'rgba(56,189,248,0.58)'],
      [85, 390, 155, 'rgba(219,39,119,0.72)'],
      [270, 90, 140, 'rgba(56,189,248,0.45)'],
    ] as const;
    for (const [x, y, r, col] of blobs) {
      const g = ctx.createRadialGradient(x, y, 8, x, y, r);
      g.addColorStop(0, col);
      g.addColorStop(0.55, 'rgba(88,28,135,0.32)');
      g.addColorStop(1, 'rgba(9,3,20,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
    // Glowing plasma energy veins
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      let px = (i * 97) % 512;
      let py = (i * 53) % 512;
      ctx.moveTo(px, py);
      for (let s = 0; s < 6; s++) {
        px += Math.sin(i * 1.7 + s * 1.1) * 44;
        py += Math.cos(i * 1.3 + s * 0.9) * 44;
        ctx.lineTo(px, py);
      }
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(244,114,182,0.85)' : i % 3 === 1 ? 'rgba(192,132,252,0.85)' : 'rgba(56,189,248,0.75)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    // Crisp starfield flecks
    for (let i = 0; i < 160; i++) {
      const sx = (i * 193 + 41) % 512;
      const sy = (i * 127 + 89) % 512;
      const sr = (i % 3 === 0) ? 1.8 : 1.0;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(186,230,253,0.95)' : 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'diamond_mastery') {
    // Sparkling cut-diamond platinum mosaic
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 512, 512);
    const cell = 32;
    for (let y = 0; y < 512; y += cell) {
      for (let x = 0; x < 512; x += cell) {
        const hash = ((x * 73 + y * 139) % 100) / 100;
        const bright = Math.round(195 + hash * 60);
        ctx.fillStyle = `rgb(${bright},${bright + (hash > 0.7 ? 5 : 0)},255)`;
        ctx.beginPath();
        ctx.moveTo(x + cell / 2, y + 2);
        ctx.lineTo(x + cell - 2, y + cell / 2);
        ctx.lineTo(x + cell / 2, y + cell - 2);
        ctx.lineTo(x + 2, y + cell / 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  } else {
    // Dark Aether: deep ultraviolet crystalline shimmer
    ctx.fillStyle = '#120524';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 42; i++) {
      const x = (i * 113) % 512;
      const y = (i * 79) % 512;
      const g = ctx.createRadialGradient(x, y, 4, x, y, 90);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(139,92,246,0.9)' : 'rgba(34,211,238,0.65)');
      g.addColorStop(1, 'rgba(18,5,36,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  tex.needsUpdate = true;
  camoTextureCache.set(kind, tex);
  return tex;
}

/** Applies BO1 Gold, Dark Matter, Diamond, Dark Aether, or tactical anodized finish to any PBR material. */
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
    mat.roughness = 0.14;
    mat.envMapIntensity = 2.75;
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
    mat.metalness = 0.82;
    mat.roughness = 0.22;
    mat.envMapIntensity = 2.15;
    mat.emissive.setHex(0xffffff);
    mat.emissiveIntensity = 1.35;
    mat.needsUpdate = true;
    return;
  }
  if (camoId === 'diamond_mastery') {
    const tex = getMasteryCamoTexture('diamond_mastery');
    mat.vertexColors = false;
    mat.map = tex;
    mat.color.setHex(0xf1f5f9);
    mat.metalness = 0.95;
    mat.roughness = 0.12;
    mat.envMapIntensity = 2.7;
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
    mat.metalness = 0.8;
    mat.roughness = 0.24;
    mat.envMapIntensity = 2.0;
    mat.emissive.setHex(0xc4b5fd);
    mat.emissiveIntensity = 1.15;
    mat.needsUpdate = true;
    return;
  }

  // Standard tactical camo or sleek dark anodized factory gunmetal
  if (isGlbMesh) {
    mat.vertexColors = false;
    mat.envMapIntensity = 2.05;
    mat.roughness = 0.28;
    mat.metalness = 0.72;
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

/**
 * Instantiates a sculpted 3D weapon GLB normalized to targetLength along -Z (camera forward),
 * upright (top rail +Y, magazine/grip -Y), with welded smooth normals & Mastery camo support.
 */
export function createFittedWeaponModelInstance(
  tpl: LoadedPropTemplate,
  targetLength: number,
  camoHex?: string,
  camoId?: CamoId,
): { group: THREE.Group; dispose: () => void } {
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

  // TripoSR exports weapon length along +Y and magazine/grip along +Z.
  // 1) Inner orientPivot: rotX(-90 deg) points barrel straight forward along -Z.
  // 2) Outer uprightPivot: rotZ(180 deg) flips magazine & pistol grip straight DOWN (-Y) and top rail UP (+Y)!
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
      const smoothGeom = ensureTriplanarUvsAndSmoothNormals(mesh.geometry);
      mesh.geometry = smoothGeom;
      ownedGeometries.push(smoothGeom);

      const srcMat = mesh.material;
      const mat =
        srcMat && !Array.isArray(srcMat) && srcMat instanceof THREE.MeshStandardMaterial
          ? srcMat.clone()
          : new THREE.MeshStandardMaterial({ color: 0x3a424e, metalness: 0.68, roughness: 0.34 });
      applyCamoFinishToMaterial(mat, camoId, camoHex, true);
      mesh.material = mat;
      ownedMaterials.push(mat);
    }
  });

  wrapper.add(uprightPivot);
  return {
    group: wrapper,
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
