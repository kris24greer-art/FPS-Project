export interface AssetManifest {
  textures: string[];
  maps: string[];
  audio: string[];
  hdris: string[];
  models: string[];
  weaponModels: string[];
  optics?: string[];
  mapEnvs?: string[];
}

const EMPTY_MANIFEST: AssetManifest = {
  textures: [],
  maps: [],
  audio: [],
  hdris: [],
  models: [],
  weaponModels: [],
  mapEnvs: [],
};

const textureSet = new Set<string>();
const mapSet = new Set<string>();
const audioSet = new Set<string>();
const hdriSet = new Set<string>();
const modelSet = new Set<string>();
const weaponModelSet = new Set<string>();
const opticModelSet = new Set<string>();
const mapEnvSet = new Set<string>();

let cachedManifest: AssetManifest = {
  textures: [],
  maps: [],
  audio: [],
  hdris: [],
  models: [],
  weaponModels: [],
  optics: [],
  mapEnvs: [],
};
let manifestLoaded = false;
let loadPromise: Promise<AssetManifest> | null = null;
const listeners = new Set<(manifest: AssetManifest) => void>();

function normalizeEntry(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const results = [trimmed];
  const base = trimmed.split('/').pop() ?? trimmed;
  if (base !== trimmed) results.push(base);
  const stem = base.replace(/\.(webp|png|jpg|jpeg|mp3|ogg|wav|hdr|glb|gltf)$/i, '');
  if (stem && stem !== base) results.push(stem);
  // Also strip common PBR suffix if a filename like "container_rust_albedo.webp" was listed
  const texStem = stem.replace(/_(albedo|normal|roughness)$/i, '');
  if (texStem && texStem !== stem) results.push(texStem);
  return results;
}

function populateSet(target: Set<string>, entries: unknown): string[] {
  target.clear();
  if (!Array.isArray(entries)) return [];
  const clean: string[] = [];
  for (const item of entries) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    clean.push(trimmed);
    for (const key of normalizeEntry(trimmed)) {
      target.add(key);
    }
  }
  return clean;
}

function applyManifestData(data: unknown): AssetManifest {
  const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const textures = populateSet(textureSet, obj.textures);
  const maps = populateSet(mapSet, obj.maps);
  const audio = populateSet(audioSet, obj.audio);
  const hdris = populateSet(hdriSet, obj.hdris);
  const models = populateSet(modelSet, obj.models);
  const weaponModels = populateSet(weaponModelSet, obj.weaponModels);
  const optics = populateSet(opticModelSet, obj.optics);
  const mapEnvs = populateSet(mapEnvSet, obj.mapEnvs);
  cachedManifest = { textures, maps, audio, hdris, models, weaponModels, optics, mapEnvs };
  manifestLoaded = true;
  listeners.forEach((cb) => {
    try {
      cb(cachedManifest);
    } catch {
      // keep listener errors isolated
    }
  });
  return cachedManifest;
}

/**
 * Fetches `/assets/manifest.json` once and populates the synchronous lookup cache.
 * Safe to call repeatedly and in headless/Node test environments.
 */
export async function loadAssetManifest(forceReload = false): Promise<AssetManifest> {
  if (manifestLoaded && !forceReload) {
    return cachedManifest;
  }
  if (loadPromise && !forceReload) {
    return loadPromise;
  }
  if (typeof fetch !== 'function' || typeof window === 'undefined') {
    manifestLoaded = true;
    cachedManifest = { ...EMPTY_MANIFEST };
    return cachedManifest;
  }

  loadPromise = (async () => {
    try {
      const res = await fetch('/assets/manifest.json', { cache: 'no-cache' });
      if (!res.ok) {
        return applyManifestData(EMPTY_MANIFEST);
      }
      const json: unknown = await res.json();
      return applyManifestData(json);
    } catch {
      return applyManifestData(EMPTY_MANIFEST);
    } finally {
      loadPromise = null;
    }
  })();

  return loadPromise;
}

export function isAssetManifestLoaded(): boolean {
  return manifestLoaded;
}

export function getAssetManifest(): AssetManifest {
  return {
    textures: [...cachedManifest.textures],
    maps: [...cachedManifest.maps],
    audio: [...cachedManifest.audio],
    hdris: [...cachedManifest.hdris],
    models: [...cachedManifest.models],
    weaponModels: [...cachedManifest.weaponModels],
    optics: [...(cachedManifest.optics ?? [])],
    mapEnvs: [...(cachedManifest.mapEnvs ?? [])],
  };
}

export function onAssetManifestLoaded(cb: (manifest: AssetManifest) => void): () => void {
  listeners.add(cb);
  if (manifestLoaded) {
    try {
      cb(cachedManifest);
    } catch {
      // ignore
    }
  }
  return () => {
    listeners.delete(cb);
  };
}

/** Synchronous check: returns true only when Colab PBR texture set `<name>` is listed in manifest.json. */
export function hasTextureAsset(name: string): boolean {
  return textureSet.has(name);
}

/** Synchronous check: returns true only when Colab map-select card `<id>.webp` is listed in manifest.json. */
export function hasMapCardAsset(id: string): boolean {
  return mapSet.has(id);
}

/** Synchronous check: returns true only when Colab announcer clip `<key>` is listed in manifest.json. */
export function hasAudioAsset(key: string): boolean {
  return audioSet.has(key);
}

/** Synchronous check: returns true only when CC0 photographic HDRI `<slug>.hdr` is listed in manifest.json. */
export function hasHdriAsset(slug: string): boolean {
  return hdriSet.has(slug);
}

/** Synchronous check: returns true only when 3D GLB model `<slug>.glb` is listed in manifest.json. */
export function hasModelAsset(slug: string): boolean {
  return modelSet.has(slug);
}

/** Synchronous check: returns true only when 3D weapon GLB `<weaponId>.glb` is listed in manifest.json. */
export function hasWeaponModelAsset(weaponId: string): boolean {
  return weaponModelSet.has(weaponId);
}

export function getTextureAssetUrls(name: string): { albedo: string; normal: string; roughness: string } {
  return {
    albedo: `/assets/textures/${name}_albedo.webp`,
    normal: `/assets/textures/${name}_normal.webp`,
    roughness: `/assets/textures/${name}_roughness.webp`,
  };
}

export function getMapCardAssetUrl(id: string): string {
  return `/assets/maps/${id}.webp`;
}

export function getAudioAssetUrls(key: string): { mp3: string; ogg: string } {
  return {
    mp3: `/assets/audio/announcer/${key}.mp3`,
    ogg: `/assets/audio/announcer/${key}.ogg`,
  };
}

export function getHdriAssetUrl(slug: string): string {
  return `/assets/hdri/${slug}.hdr`;
}

export function getModelAssetUrl(slug: string): string {
  return `/assets/models/${slug}.glb`;
}

export function getWeaponModelAssetUrl(weaponId: string): string {
  return `/assets/models/weapons/${encodeURIComponent(weaponId)}.glb`;
}

/** Synchronous check: returns true only when 3D optic GLB `<opticId>.glb` is listed in manifest.json. */
export function hasOpticModelAsset(opticId: string): boolean {
  return opticModelSet.has(opticId);
}

export function getOpticModelAssetUrl(opticId: string): string {
  return `/assets/models/optics/${encodeURIComponent(opticId)}.glb`;
}

/** Synchronous check: returns true only when Blender 3D map GLB `<mapId>_env.glb` is listed in manifest.json. */
export function hasMapEnvAsset(mapId: string): boolean {
  return mapEnvSet.has(`${mapId}_env`) || mapEnvSet.has(mapId);
}

export function getMapEnvAssetUrl(mapId: string): string {
  if (mapEnvSet.has(mapId) && !mapEnvSet.has(`${mapId}_env`)) {
    return `/assets/models/maps/${mapId}.glb`;
  }
  return `/assets/models/maps/${mapId}_env.glb`;
}

// Eagerly begin loading manifest in browser environments so sync checks become ready quickly.
if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof fetch === 'function') {
  void loadAssetManifest();
}
