import * as THREE from 'three';
import { BotSkinId, OperatorId, UpgradedWeaponId } from '../types/game';

export interface OperatorAssetDef {
  id: OperatorId;
  code: string;
  callsign: string;
  role: string;
  faction: string;
  bio: string;
  frontUrl: string;
  rearUrl: string;
  /** Optional future rigged .glb/.gltf mesh path — drop in with zero rewrite. */
  glbUrl?: string;
  /** Portrait crop focal Y percentage for Create-a-Class cards. */
  portraitFocusY: number;
  accentHex: string;
}

export interface BotSkinAssetDef {
  id: BotSkinId;
  code: string;
  callsign: string;
  role: string;
  frontUrl: string;
  /** Native bot rear image when provided; null if awaiting rear-angle asset. */
  rearUrl: string | null;
  /** Matching operator rear texture tinted into dark tactical bot gear until native rear bot image is supplied. */
  rearFallbackUrl: string;
  /** Optional future rigged .glb/.gltf mesh path — drop in with zero rewrite. */
  glbUrl?: string;
  missingAngles: ('front' | 'rear')[];
}

export interface UpgradedWeaponVisualDef {
  weaponId: UpgradedWeaponId;
  referenceName: string;
  inGameName: string;
  sideUrl: string;
  topUrl: string;
  adsUrl: string;
  /** Optional future high-poly .glb/.gltf mesh path — drop in with zero rewrite. */
  glbUrl?: string;
  /** True when the ADS reference features an integrated reflex/holo reticle window. */
  hasIntegratedHoloAds: boolean;
  /** True when the weapon has a studio FDE/tan receiver finish. */
  receiverBaseHex: string;
  accentHex: string;
  /** Physical 3D viewmodel dimensions (meters). */
  length: number;
  height: number;
  width: number;
  /** Normalized barrel height (0 = bottom, 1 = top of cropped side image). */
  barrelHeightFrac: number;
  /** Normalized top rail height (0 = bottom, 1 = top of cropped side image). */
  railHeightFrac: number;
  /** Normalized pistol grip Z offset from center (+Z is toward camera). */
  gripZFrac: number;
  /** Normalized support hand Z offset from center (-Z is toward muzzle). */
  supportZFrac: number;
  /** Exact ADS overlay center calibration (0..1 screen-relative alignment of the sight center in the ADS image). */
  adsSightNormX: number;
  adsSightNormY: number;
  adsDisplayScale: number;
}

export interface SquadBannerAssets {
  updated: string;
  original: string;
  bots: string;
}

export const SQUAD_BANNERS: SquadBannerAssets = {
  updated: '/assets/aistudio/Squad_Lineup_Updated_f4e3742b.jpg',
  original: '/assets/aistudio/Squad_Lineup_Original_ef487a89.jpg',
  bots: '/assets/aistudio/Squad_Lineup_Bots_a565a542.jpg',
};

export const DEFAULT_OPERATOR_ID: OperatorId = 'vanguard_breacher';

export const OPERATORS: OperatorAssetDef[] = [
  {
    id: 'spector_recon',
    code: '01',
    callsign: 'Spector',
    role: 'Recon',
    faction: 'Task Force Vanguard',
    bio: 'Long-range marksman equipped with scrim camouflage helmet, suppressed DMR rig, and tactical comms pack.',
    frontUrl: '/assets/aistudio/01_Spector_Recon_Front_e288055a.jpg',
    rearUrl: '/assets/aistudio/01_Spector_Recon_Rear_8f9e2a60.jpg',
    portraitFocusY: 14,
    accentHex: '#8ca478',
  },
  {
    id: 'vanguard_breacher',
    code: '02',
    callsign: 'Vanguard',
    role: 'Breacher',
    faction: 'Task Force Vanguard',
    bio: 'Point-man assault specialist outfitted with dual-tube NVGs, heavy plate carrier, and rear breaching bar.',
    frontUrl: '/assets/aistudio/02_Vanguard_Breacher_Front_9a439d99.jpg',
    rearUrl: '/assets/aistudio/02_Vanguard_Breacher_Rear_d104e6e0.jpg',
    portraitFocusY: 14,
    accentHex: '#c98a2c',
  },
  {
    id: 'ironclad_heavy',
    code: '03',
    callsign: 'Ironclad',
    role: 'Heavy',
    faction: 'Task Force Vanguard',
    bio: 'Ballistic armor anchor wearing full mandible face shield, belt-fed ammo rig, and reinforced knee plates.',
    frontUrl: '/assets/aistudio/03_Ironclad_Heavy_Front_bfc79838.jpg',
    rearUrl: '/assets/aistudio/03_Ironclad_Heavy_Rear_ced59096.jpg',
    portraitFocusY: 14,
    accentHex: '#c8b58a',
  },
  {
    id: 'shadow_infiltrator',
    code: '04',
    callsign: 'Shadow',
    role: 'Infiltrator',
    faction: 'Night Ops Unit',
    bio: 'Stealth CQB operator clad in multicam black, quad-lens panoramic NVGs, wrist GPS, and slung breacher shotgun.',
    frontUrl: '/assets/aistudio/04_Shadow_Infiltrator_Front_55554869.jpg',
    rearUrl: '/assets/aistudio/04_Shadow_Infiltrator_Rear_e390aa06.jpg',
    portraitFocusY: 14,
    accentHex: '#7d8a96',
  },
  {
    id: 'stitch_medic',
    code: '05',
    callsign: 'Stitch',
    role: 'Medic',
    faction: 'Task Force Vanguard',
    bio: 'Field trauma combatant carrying IFAK trauma pack, tactical shears, suppressed carbine, and active comms.',
    frontUrl: '/assets/aistudio/05_Stitch_Medic_Front_4071267c.jpg',
    rearUrl: '/assets/aistudio/05_Stitch_Medic_Rear_47dbacf0.jpg',
    portraitFocusY: 14,
    accentHex: '#b83a2d',
  },
];

export const OPERATOR_BY_ID: Record<OperatorId, OperatorAssetDef> = Object.fromEntries(
  OPERATORS.map((op) => [op.id, op]),
) as Record<OperatorId, OperatorAssetDef>;

export const VALID_OPERATOR_IDS = new Set<OperatorId>(OPERATORS.map((op) => op.id));

export const BOT_SKINS: BotSkinAssetDef[] = [
  {
    id: 'bot_spector',
    code: '01',
    callsign: 'Spector',
    role: 'Recon Bot',
    frontUrl: '/assets/aistudio/01_Spector_Recon_Bot_c223a3e4.jpg',
    rearUrl: null,
    rearFallbackUrl: '/assets/aistudio/01_Spector_Recon_Rear_8f9e2a60.jpg',
    missingAngles: ['rear'],
  },
  {
    id: 'bot_vanguard',
    code: '02',
    callsign: 'Vanguard',
    role: 'Breacher Bot',
    frontUrl: '/assets/aistudio/02_Vanguard_Breacher_Bot_50d823e7.jpg',
    rearUrl: null,
    rearFallbackUrl: '/assets/aistudio/02_Vanguard_Breacher_Rear_d104e6e0.jpg',
    missingAngles: ['rear'],
  },
  {
    id: 'bot_ironclad',
    code: '03',
    callsign: 'Ironclad',
    role: 'Heavy Bot',
    frontUrl: '/assets/aistudio/03_Ironclad_Heavy_Bot_d072db0a.jpg',
    rearUrl: null,
    rearFallbackUrl: '/assets/aistudio/03_Ironclad_Heavy_Rear_ced59096.jpg',
    missingAngles: ['rear'],
  },
  {
    id: 'bot_shadow',
    code: '04',
    callsign: 'Shadow',
    role: 'Infiltrator Bot',
    frontUrl: '/assets/aistudio/04_Shadow_Infiltrator_Bot_1a43a8c1.jpg',
    rearUrl: null,
    rearFallbackUrl: '/assets/aistudio/04_Shadow_Infiltrator_Rear_e390aa06.jpg',
    missingAngles: ['rear'],
  },
  {
    id: 'bot_stitch',
    code: '05',
    callsign: 'Stitch',
    role: 'Medic Bot',
    frontUrl: '/assets/aistudio/05_Stitch_Medic_Bot_eae07774.jpg',
    rearUrl: null,
    rearFallbackUrl: '/assets/aistudio/05_Stitch_Medic_Rear_47dbacf0.jpg',
    missingAngles: ['rear'],
  },
];

export const BOT_SKIN_BY_ID: Record<BotSkinId, BotSkinAssetDef> = Object.fromEntries(
  BOT_SKINS.map((b) => [b.id, b]),
) as Record<BotSkinId, BotSkinAssetDef>;

export const UPGRADED_WEAPONS: UpgradedWeaponVisualDef[] = [
  {
    weaponId: 'smg_vector_k',
    referenceName: 'KRISS Vector G2',
    inGameName: 'Fennec-45',
    sideUrl: '/assets/aistudio/SMG_2_-_KRISS_Vector_G2_79970d74.jpg',
    topUrl: '/assets/aistudio/KRISS_VECTOR_SMG_-_Top_7461c0af.webp',
    adsUrl: '/assets/aistudio/KRISS_VECTOR_SMG_-_ADS_3dc9b741.webp',
    glbUrl: '/assets/models/weapons/smg_vector_k.glb',
    hasIntegratedHoloAds: true,
    receiverBaseHex: '#b89f78',
    accentHex: '#202429',
    length: 0.64,
    height: 0.24,
    width: 0.052,
    barrelHeightFrac: 0.66,
    railHeightFrac: 0.88,
    gripZFrac: 0.22,
    supportZFrac: -0.18,
    adsSightNormX: 0.5,
    adsSightNormY: 0.405,
    adsDisplayScale: 1.0,
  },
  {
    weaponId: 'smg_ump45',
    referenceName: 'HK UMP-9',
    inGameName: 'Bison-45',
    sideUrl: '/assets/aistudio/SMG_3_-_HK_UMP-9_a4668b4a.jpg',
    topUrl: '/assets/aistudio/HK_UMP_SMG_-_Top_922136b0.webp',
    adsUrl: '/assets/aistudio/HK_UMP_SMG_-_ADS_b8c79fe6.webp',
    glbUrl: '/assets/models/weapons/smg_ump45.glb',
    hasIntegratedHoloAds: false,
    receiverBaseHex: '#23272d',
    accentHex: '#15181c',
    length: 0.66,
    height: 0.25,
    width: 0.05,
    barrelHeightFrac: 0.72,
    railHeightFrac: 0.88,
    gripZFrac: 0.14,
    supportZFrac: -0.22,
    adsSightNormX: 0.5,
    adsSightNormY: 0.495,
    adsDisplayScale: 1.0,
  },
  {
    weaponId: 'smg_p90_pdw',
    referenceName: 'FN P90 Tactical',
    inGameName: 'Trident-90',
    sideUrl: '/assets/aistudio/SMG_5_-_QCW-05_daa6254d.jpg',
    topUrl: '/assets/aistudio/QCW_SMG_-_Top_4b511566.webp',
    adsUrl: '/assets/aistudio/QCW_SMG_-_ADS_1d7c8b15.webp',
    glbUrl: '/assets/models/weapons/smg_p90_pdw.glb',
    hasIntegratedHoloAds: false,
    receiverBaseHex: '#25282c',
    accentHex: '#17191c',
    length: 0.58,
    height: 0.24,
    width: 0.05,
    barrelHeightFrac: 0.68,
    railHeightFrac: 0.9,
    gripZFrac: -0.02,
    supportZFrac: -0.22,
    adsSightNormX: 0.5,
    adsSightNormY: 0.495,
    adsDisplayScale: 1.0,
  },
];

export const UPGRADED_WEAPON_BY_ID: Record<UpgradedWeaponId, UpgradedWeaponVisualDef> =
  Object.fromEntries(UPGRADED_WEAPONS.map((w) => [w.weaponId, w])) as Record<
    UpgradedWeaponId,
    UpgradedWeaponVisualDef
  >;

export function sanitizeOperatorId(raw: unknown): OperatorId {
  if (typeof raw === 'string' && VALID_OPERATOR_IDS.has(raw as OperatorId)) {
    return raw as OperatorId;
  }
  return DEFAULT_OPERATOR_ID;
}

export function getOperatorDef(id?: string | null): OperatorAssetDef {
  if (id && VALID_OPERATOR_IDS.has(id as OperatorId)) {
    return OPERATOR_BY_ID[id as OperatorId];
  }
  return OPERATOR_BY_ID[DEFAULT_OPERATOR_ID];
}

export function getBotSkinForIndex(index: number): BotSkinAssetDef {
  const safe = ((Math.floor(index) % BOT_SKINS.length) + BOT_SKINS.length) % BOT_SKINS.length;
  return BOT_SKINS[safe];
}

export function getBotSkinDef(id?: BotSkinId | null, fallbackIndex = 0): BotSkinAssetDef {
  if (id && BOT_SKIN_BY_ID[id]) return BOT_SKIN_BY_ID[id];
  return getBotSkinForIndex(fallbackIndex);
}

export function getUpgradedWeaponVisual(weaponId: string): UpgradedWeaponVisualDef | null {
  return (UPGRADED_WEAPON_BY_ID as Record<string, UpgradedWeaponVisualDef | undefined>)[weaponId] ?? null;
}

export function isUpgradedWeapon(weaponId: string): weaponId is UpgradedWeaponId {
  return weaponId in UPGRADED_WEAPON_BY_ID;
}

export interface MissingAssetEntry {
  category: 'operator' | 'bot' | 'weapon';
  id: string;
  label: string;
  missingAngles: string[];
}

export function getMissingAssetReport(): MissingAssetEntry[] {
  const missing: MissingAssetEntry[] = [];
  for (const bot of BOT_SKINS) {
    if (bot.missingAngles.length > 0) {
      missing.push({
        category: 'bot',
        id: bot.id,
        label: `${bot.code} // ${bot.callsign} (${bot.role})`,
        missingAngles: [...bot.missingAngles],
      });
    }
  }
  return missing;
}

// ============================================================================
// HIGH-RES TEXTURE PROCESSOR & CACHE (SRGB, Anisotropy, Alpha-Edge Cleanup)
// ============================================================================

export interface ProcessedWeaponTextureBundle {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aspect: number;
  dataUrl: string;
}

export interface ProcessedAdsCutout {
  texture: THREE.CanvasTexture;
  dataUrl: string;
  aspect: number;
  sightNormX: number;
  sightNormY: number;
}

export interface ProcessedCharacterTextures {
  front: THREE.CanvasTexture;
  rear: THREE.CanvasTexture;
  aspect: number;
}

let configuredMaxAnisotropy = 8;

/** Call once when a WebGLRenderer initializes so registry textures use optimal GPU anisotropy. */
export function setVisualRegistryAnisotropy(maxAnisotropy: number): void {
  if (Number.isFinite(maxAnisotropy) && maxAnisotropy >= 1) {
    configuredMaxAnisotropy = Math.min(16, Math.max(4, Math.floor(maxAnisotropy)));
  }
}

const rawImageCache = new Map<string, Promise<HTMLImageElement | null>>();
const weaponTexCache = new Map<string, Promise<ProcessedWeaponTextureBundle | null>>();
const weaponAdsCache = new Map<string, Promise<ProcessedAdsCutout | null>>();
const charCutoutTexCache = new Map<string, Promise<THREE.CanvasTexture | null>>();

function loadHtmlImage(url: string): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }
  const existing = rawImageCache.get(url);
  if (existing) return existing;

  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  rawImageCache.set(url, p);
  return p;
}

function configureColorTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = configuredMaxAnisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = configuredMaxAnisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Flood-fills uniform bright/studio backdrop from outer border + enclosed white holes,
 * decontaminates border halo fringe, auto-crops tightly to the weapon silhouette,
 * and synthesizes paired bump & roughness maps for realistic PBR gunmetal response.
 */
function processWeaponStudioImage(
  img: HTMLImageElement,
  maxDim: number,
  isTopView: boolean,
): ProcessedWeaponTextureBundle {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(16, Math.round((img.naturalWidth || 512) * scale));
  const h = Math.max(16, Math.round((img.naturalHeight || 512) * scale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Sample average studio background color from 4 corners
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const idx of corners) {
    bgR += d[idx * 4];
    bgG += d[idx * 4 + 1];
    bgB += d[idx * 4 + 2];
  }
  bgR /= corners.length;
  bgG /= corners.length;
  bgB /= corners.length;

  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const matchesStudioBg = (px: number, tol: number): boolean => {
    const o = px * 4;
    const r = d[o];
    const g = d[o + 1];
    const b = d[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    return dist <= tol && sat <= 34;
  };

  const enqueue = (px: number) => {
    if (visited[px]) return;
    visited[px] = 1;
    if (matchesStudioBg(px, 110)) {
      isBg[px] = 1;
      queue[qTail++] = px;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x);
    enqueue((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    enqueue(y * w);
    enqueue(y * w + (w - 1));
  }

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    if (cx > 0) enqueue(cur - 1);
    if (cx < w - 1) enqueue(cur + 1);
    if (cy > 0) enqueue(cur - w);
    if (cy < h - 1) enqueue(cur + w);
  }

  // Also clear pure enclosed studio white gaps (trigger guard interior, folding stock loop)
  for (let i = 0; i < total; i++) {
    if (isBg[i]) continue;
    const o = i * 4;
    const r = d[o];
    const g = d[o + 1];
    const b = d[o + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    if (minC > 224 && maxC - minC < 16 && Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB) < 62) {
      isBg[i] = 1;
    }
  }

  // Apply alpha + soft 1px fringe decontamination
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const o = idx * 4;
      if (isBg[idx]) {
        d[o + 3] = 0;
        continue;
      }
      // Count background neighbors for edge smoothing & white-fringe cleanup
      let bgNeighbors = 0;
      if (x > 0 && isBg[idx - 1]) bgNeighbors++;
      if (x < w - 1 && isBg[idx + 1]) bgNeighbors++;
      if (y > 0 && isBg[idx - w]) bgNeighbors++;
      if (y < h - 1 && isBg[idx + w]) bgNeighbors++;

      if (bgNeighbors > 0) {
        const r = d[o];
        const g = d[o + 1];
        const b = d[o + 2];
        const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        if (dist < 160) {
          const alphaFrac = Math.max(0.18, Math.min(1, (dist - 40) / 120));
          d[o + 3] = Math.round(alphaFrac * 255);
          // Decontaminate white halo toward dark gunmetal
          const pull = 1 - alphaFrac;
          d[o] = Math.max(0, Math.round(r - bgR * pull * 0.45));
          d[o + 1] = Math.max(0, Math.round(g - bgG * pull * 0.45));
          d[o + 2] = Math.max(0, Math.round(b - bgB * pull * 0.45));
        }
      }

      if (d[o + 3] > 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Tightly crop to bounding box (+2px padding) so UVs fit 1:1 with zero dead space
  if (maxX <= minX || maxY <= minY) {
    minX = 0;
    minY = 0;
    maxX = w - 1;
    maxY = h - 1;
  }
  const pad = 2;
  const cx0 = Math.max(0, minX - pad);
  const cy0 = Math.max(0, minY - pad);
  const cw = Math.min(w - cx0, maxX - minX + 1 + pad * 2);
  const ch = Math.min(h - cy0, maxY - minY + 1 + pad * 2);

  // Ensure Top-Down images are consistently oriented vertically (muzzle toward top -Z) or horizontally cleanly
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cw;
  outCanvas.height = ch;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true })!;
  outCtx.drawImage(srcCanvas, cx0, cy0, cw, ch, 0, 0, cw, ch);

  // Derive grayscale bump & roughness maps from cropped weapon albedo
  const croppedData = outCtx.getImageData(0, 0, cw, ch);
  const cd = croppedData.data;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = cw;
  bumpCanvas.height = ch;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bumpCtx.createImageData(cw, ch);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = cw;
  roughCanvas.height = ch;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(cw, ch);

  for (let i = 0; i < cw * ch; i++) {
    const o = i * 4;
    const a = cd[o + 3];
    const luma = Math.round(cd[o] * 0.299 + cd[o + 1] * 0.587 + cd[o + 2] * 0.114);
    // High-contrast bump relief for Picatinny grooves, screws, and milled ribs
    const bumpV = a < 20 ? 128 : Math.min(255, Math.max(0, Math.round((luma - 90) * 1.65 + 128)));
    bumpImg.data[o] = bumpV;
    bumpImg.data[o + 1] = bumpV;
    bumpImg.data[o + 2] = bumpV;
    bumpImg.data[o + 3] = 255;

    // Darker polymer regions stay matte (~0.78 roughness), brighter machined edges get glossier (~0.28)
    const roughV = a < 20
      ? 180
      : Math.min(242, Math.max(66, Math.round((isTopView ? 210 : 220) - luma * 0.62)));
    roughImg.data[o] = roughV;
    roughImg.data[o + 1] = roughV;
    roughImg.data[o + 2] = roughV;
    roughImg.data[o + 3] = 255;
  }
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  return {
    colorMap: configureColorTexture(outCanvas),
    bumpMap: configureDataTexture(bumpCanvas),
    roughnessMap: configureDataTexture(roughCanvas),
    aspect: cw / Math.max(1, ch),
    dataUrl: outCanvas.toDataURL('image/png'),
  };
}

/**
 * Processes an ADS POV studio image into a razor-sharp alpha cutout:
 * strips the neutral grey studio background BOTH outside the weapon AND inside the
 * iron-sight aperture / holo reflex lens while preserving metallic housing and glowing red reticles!
 */
function processWeaponAdsImage(
  img: HTMLImageElement,
  def: UpgradedWeaponVisualDef,
  maxDim = 1024,
): ProcessedAdsCutout {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(32, Math.round((img.naturalWidth || 512) * scale));
  const h = Math.max(32, Math.round((img.naturalHeight || 512) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Sample neutral grey studio backdrop from top-left and top-right corners
  const sampleCoords = [
    [4, 4],
    [w - 5, 4],
    [4, Math.floor(h * 0.2)],
    [w - 5, Math.floor(h * 0.2)],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [sx, sy] of sampleCoords) {
    const o = (sy * w + sx) * 4;
    bgR += d[o];
    bgG += d[o + 1];
    bgB += d[o + 2];
  }
  bgR /= sampleCoords.length;
  bgG /= sampleCoords.length;
  bgB /= sampleCoords.length;

  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const isNeutralStudioGrey = (px: number, tol: number): boolean => {
    const o = px * 4;
    const r = d[o];
    const g = d[o + 1];
    const b = d[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    // Never cut out red reticle glow or warm tan/FDE weapon receiver!
    if (r - g > 22 && r > 110) return false;
    if (sat > 24) return false;
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    return dist <= tol;
  };

  const enqueue = (px: number, tol = 96) => {
    if (visited[px]) return;
    visited[px] = 1;
    if (isNeutralStudioGrey(px, tol)) {
      isBg[px] = 1;
      queue[qTail++] = px;
    }
  };

  // Seed flood-fill from top, left, and right edges (leave bottom intact so receiver stays solid)
  for (let x = 0; x < w; x++) enqueue(x, 108);
  for (let y = 0; y < Math.floor(h * 0.85); y++) {
    enqueue(y * w, 108);
    enqueue(y * w + (w - 1), 108);
  }

  // Also seed interior sight aperture / holo glass window & carry-handle openings near center
  const cxMid = Math.round(w * def.adsSightNormX);
  const cyMid = Math.round(h * def.adsSightNormY);
  const seedNorms: [number, number][] = def.hasIntegratedHoloAds
    ? [
        // Inside KRISS Vector wide holographic lens (avoiding center red dot)
        [0.44, 0.38],
        [0.56, 0.38],
        [0.45, 0.44],
        [0.55, 0.44],
        [0.5, 0.35],
      ]
    : def.weaponId === 'smg_ump45'
    ? [
        // Inside HK UMP-9 inner diopter ring & outer hood ring gap
        [0.488, 0.48],
        [0.512, 0.48],
        [0.5, 0.465],
        [0.47, 0.49],
        [0.53, 0.49],
        [0.5, 0.432],
      ]
    : [
        // Inside QCW-05 hooded carry-handle peep ring + twin lower carry-handle bridge cutouts
        [0.485, 0.48],
        [0.515, 0.48],
        [0.5, 0.455],
        [0.47, 0.495],
        [0.53, 0.495],
        [0.435, 0.69],
        [0.565, 0.69],
      ];
  for (const [nx, ny] of seedNorms) {
    const sx = Math.max(1, Math.min(w - 2, Math.round(w * nx)));
    const sy = Math.max(1, Math.min(h - 2, Math.round(h * ny)));
    enqueue(sy * w + sx, 122);
  }
  // Additional tight offset seeds around calibrated sight center
  for (const [dx, dy] of [
    [-14, -10],
    [14, -10],
    [0, -18],
  ]) {
    const sx = Math.max(1, Math.min(w - 2, cxMid + dx));
    const sy = Math.max(1, Math.min(h - 2, cyMid + dy));
    enqueue(sy * w + sx, 118);
  }

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    // Slightly tighter tolerance inside the lower receiver area so gunmetal highlights aren't eaten
    const localTol = cy < h * 0.68 ? 105 : 82;
    if (cx > 0) enqueue(cur - 1, localTol);
    if (cx < w - 1) enqueue(cur + 1, localTol);
    if (cy > 0) enqueue(cur - w, localTol);
    if (cy < h - 1) enqueue(cur + w, localTol);
  }

  // Clean alpha edges & boost glowing red holo reticle crispness for KRISS Vector
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const o = idx * 4;
      if (isBg[idx]) {
        d[o + 3] = 0;
        continue;
      }
      const r = d[o];
      const g = d[o + 1];
      const b = d[o + 2];

      // Crisp red reticle enhancement inside holo glass
      if (def.hasIntegratedHoloAds && r - g > 28 && r - b > 28 && y < h * 0.65) {
        d[o] = Math.min(255, Math.round(r * 1.18));
        d[o + 1] = Math.round(g * 0.55);
        d[o + 2] = Math.round(b * 0.55);
        d[o + 3] = 255;
        continue;
      }

      // Smooth 1px boundary feathering to eliminate grey fringe around sight posts
      let bgN = 0;
      if (x > 0 && isBg[idx - 1]) bgN++;
      if (x < w - 1 && isBg[idx + 1]) bgN++;
      if (y > 0 && isBg[idx - w]) bgN++;
      if (y < h - 1 && isBg[idx + w]) bgN++;
      if (bgN > 0) {
        const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        if (dist < 135) {
          const af = Math.max(0.22, Math.min(1, (dist - 30) / 105));
          d[o + 3] = Math.round(af * 255);
        }
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  return {
    texture: configureColorTexture(canvas),
    dataUrl: canvas.toDataURL('image/png'),
    aspect: w / Math.max(1, h),
    sightNormX: def.adsSightNormX,
    sightNormY: def.adsSightNormY,
  };
}

/**
 * Processes an operator or bot full-body tactical portrait into a clean, grounded
 * foreground cutout with bottom caption removed, sky/perimeter background peeled away,
 * and smooth anti-aliased edge feathering so soldiers stand naturally in 3D space
 * with ZERO floating rectangular photo frame borders.
 */
function processCharacterCutout(
  img: HTMLImageElement,
  tintDarkBotRear: boolean,
  maxHeight = 768,
): THREE.CanvasTexture {
  const natW = img.naturalWidth || 768;
  const natH = img.naturalHeight || 1024;
  // Crop out the bottom 6.5% caption bar ("01 // SPECTOR — RECON") so boots sit flush at y=0
  const cropH = Math.floor(natH * 0.935);
  const scale = Math.min(1, maxHeight / cropH);
  const w = Math.max(64, Math.round(natW * scale));
  const h = Math.max(64, Math.round(cropH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, natW, cropH, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const total = w * h;

  // Build per-row left & right border color references to peel overcast sky & flat concrete/walls
  const isBg = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  // Sample top sky reference across upper border
  let skyR = 0;
  let skyG = 0;
  let skyB = 0;
  const skySamples = 16;
  for (let i = 0; i < skySamples; i++) {
    const sx = Math.floor(((i + 0.5) / skySamples) * w);
    const o = sx * 4;
    skyR += d[o];
    skyG += d[o + 1];
    skyB += d[o + 2];
  }
  skyR /= skySamples;
  skyG /= skySamples;
  skyB /= skySamples;

  // Smooth piecewise-linear anatomical half-width of the soldier silhouette (nx in 0..1)
  const sampleAnatomicalHalfW = (ny: number): number => {
    const stops: [number, number][] = [
      [0.03, 0.09],
      [0.08, 0.16], // helmet dome
      [0.16, 0.17], // head / headset
      [0.21, 0.15], // neck
      [0.26, 0.34], // shoulders
      [0.42, 0.39], // arms / weapon / pack
      [0.54, 0.36], // waist / pouches
      [0.72, 0.32], // thighs / knee pads
      [0.88, 0.31], // calves
      [0.97, 0.34], // boots stance
      [1.0, 0.34],
    ];
    for (let i = 0; i < stops.length - 1; i++) {
      const [y0, w0] = stops[i];
      const [y1, w1] = stops[i + 1];
      if (ny <= y1) {
        const t = Math.max(0, Math.min(1, (ny - y0) / Math.max(0.001, y1 - y0)));
        return w0 + (w1 - w0) * t;
      }
    }
    return 0.34;
  };

  // True operator pixels are dark/camo/skin-toned; bright low-saturation sky is NEVER protected!
  const isProtectedForeground = (x: number, y: number): boolean => {
    const nx = Math.abs((x / w - 0.5) * 2);
    const ny = y / h;
    if (ny < 0.068) return false;
    const o = (y * w + x) * 4;
    const r = d[o];
    const g = d[o + 1];
    const b = d[o + 2];
    const luma = r * 0.299 + g * 0.587 + b * 0.114;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const skyDiff = Math.abs(r - skyR) + Math.abs(g - skyG) + Math.abs(b - skyB);

    // Never protect overcast sky / bright pale backdrop even right beside helmet or shoulders
    if (ny < 0.62 && luma > 162 && sat < 28 && skyDiff < 110) return false;
    if (ny < 0.48 && luma > 186 && sat < 24) return false;

    // Protect warm face skin tones inside head region
    if (ny >= 0.09 && ny <= 0.23 && nx < 0.13 && r > g + 8 && luma > 75) return true;

    const halfW = sampleAnatomicalHalfW(ny);
    // Inside inner core, protect tactical gear/camo/uniform pixels (darker or earthy-saturated)
    return nx < halfW * 0.82 && (luma < 156 || sat >= 24);
  };

  // Perimeter flood-fill using local neighbor continuity + overcast sky & outer backdrop peeling
  const enqueueBorder = (px: number) => {
    if (visited[px]) return;
    visited[px] = 1;
    isBg[px] = 1;
    queue[qTail++] = px;
  };

  for (let x = 0; x < w; x++) {
    enqueueBorder(x);
  }
  for (let y = 1; y < h; y++) {
    enqueueBorder(y * w);
    enqueueBorder(y * w + (w - 1));
  }

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const co = cur * 4;
    const cr = d[co];
    const cg = d[co + 1];
    const cb = d[co + 2];

    const tryStep = (nx: number, ny: number) => {
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) return;
      const nIdx = ny * w + nx;
      if (visited[nIdx]) return;
      if (isProtectedForeground(nx, ny)) return;

      const no = nIdx * 4;
      const nr = d[no];
      const ng = d[no + 1];
      const nb = d[no + 2];

      const stepDiff = Math.abs(nr - cr) + Math.abs(ng - cg) + Math.abs(nb - cb);
      const skyDiff = Math.abs(nr - skyR) + Math.abs(ng - skyG) + Math.abs(nb - skyB);
      const luma = nr * 0.299 + ng * 0.587 + nb * 0.114;
      const sat = Math.max(nr, ng, nb) - Math.min(nr, ng, nb);

      const normX = Math.abs((nx / w - 0.5) * 2);
      const normY = ny / h;
      const halfW = sampleAnatomicalHalfW(normY);

      // 1. Overcast sky & bright wall backdrop peel all the way up to helmet/NVG/shoulder contour
      const skyMatch =
        normY < 0.64 &&
        ((skyDiff < 112 && luma > 132 && sat < 36) || (luma > 176 && sat < 26));
      // 2. Smooth contiguous outer walls/debris outside the soldier's silhouette width
      const outerWallMatch = normX > halfW * 0.94 && (stepDiff < 54 || (normY < 0.78 && stepDiff < 72));
      // 3. Mild smooth background step right up to edge of silhouette
      const nearSilhouetteStep = stepDiff < 24 && (normY < 0.58 || normX > halfW * 0.85);

      if (skyMatch || outerWallMatch || nearSilhouetteStep) {
        visited[nIdx] = 1;
        isBg[nIdx] = 1;
        queue[qTail++] = nIdx;
      }
    };

    tryStep(cx - 1, cy);
    tryStep(cx + 1, cy);
    tryStep(cx, cy - 1);
    tryStep(cx, cy + 1);
  }

  // Peel enclosed bright sky pockets between legs/arms/headset in upper & mid frame
  for (let y = 0; y < Math.floor(h * 0.62); y++) {
    const ny = y / h;
    const halfW = sampleAnatomicalHalfW(ny);
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (isBg[idx]) continue;
      const normX = Math.abs((x / w - 0.5) * 2);
      const o = idx * 4;
      const r = d[o];
      const g = d[o + 1];
      const b = d[o + 2];
      const luma = r * 0.299 + g * 0.587 + b * 0.114;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const skyDiff = Math.abs(r - skyR) + Math.abs(g - skyG) + Math.abs(b - skyB);
      if (normX > halfW * 0.42 && luma > 178 && sat < 22 && skyDiff < 82) {
        isBg[idx] = 1;
      }
    }
  }

  // Also peel the bright/neutral dirt & concrete triangle between the operator's legs near the bottom (ny 0.62..0.98)
  for (let y = Math.floor(h * 0.62); y < h; y++) {
    const ny = y / h;
    const maxGapHalfW = ny < 0.72 ? 0.07 : ny < 0.85 ? 0.12 : 0.15;
    const x0 = Math.floor(w * (0.5 - maxGapHalfW));
    const x1 = Math.ceil(w * (0.5 + maxGapHalfW));
    for (let x = x0; x < x1; x++) {
      const idx = y * w + x;
      if (isBg[idx]) continue;
      const o = idx * 4;
      const r = d[o];
      const g = d[o + 1];
      const b = d[o + 2];
      const luma = r * 0.299 + g * 0.587 + b * 0.114;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      // Neutral concrete/dirt floor gap between legs & boots
      if (luma > 106 && sat < 28) {
        isBg[idx] = 1;
      }
    }
  }

  // Build smooth alpha mask combining flood-fill background peel + smooth anatomical contour feather
  const alphaMask = new Float32Array(total);
  for (let y = 0; y < h; y++) {
    const ny = y / h;
    const halfW = sampleAnatomicalHalfW(ny);
    const featherSpan = ny < 0.24 ? 0.11 : 0.15;

    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (isBg[idx] || ny < 0.062) {
        alphaMask[idx] = 0;
        continue;
      }
      const normX = Math.abs((x / w - 0.5) * 2);
      let envAlpha = 1;
      if (normX > halfW) {
        const t = Math.max(0, Math.min(1, (normX - halfW) / featherSpan));
        envAlpha = 1 - t * t * (3 - 2 * t);
      }
      // Subtle top & bottom fade so boots blend seamlessly into the contact shadow on ground
      if (ny < 0.082) envAlpha *= (ny - 0.062) / 0.02;
      if (ny > 0.965) envAlpha *= (1 - ny) / 0.035;
      alphaMask[idx] = envAlpha;
    }
  }

  // 2-pass anti-aliased edge smoothing + light fringe decontamination
  let srcMask = alphaMask;
  let dstMask = new Float32Array(total);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        dstMask[idx] =
          (srcMask[idx] * 4 +
            srcMask[idx - 1] +
            srcMask[idx + 1] +
            srcMask[idx - w] +
            srcMask[idx + w]) /
          8;
      }
    }
    const tmp = srcMask;
    srcMask = dstMask;
    dstMask = tmp;
  }

  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const a = srcMask[i];
    if (a > 0.02 && a < 0.85) {
      // Gently decontaminate bright sky halo on soft silhouette edges
      const pull = (1 - a) * 0.35;
      d[o] = Math.max(0, Math.round(d[o] * (1 - pull)));
      d[o + 1] = Math.max(0, Math.round(d[o + 1] * (1 - pull)));
      d[o + 2] = Math.max(0, Math.round(d[o + 2] * (1 - pull)));
    }
    if (tintDarkBotRear) {
      // Shift fallback rear operator texture into dark tactical bot gunmetal/slate finish
      d[o] = Math.min(255, Math.round(d[o] * 0.72));
      d[o + 1] = Math.min(255, Math.round(d[o + 1] * 0.75));
      d[o + 2] = Math.min(255, Math.round(d[o + 2] * 0.8));
    }
    d[o + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
  }

  ctx.putImageData(imgData, 0, 0);
  return configureColorTexture(canvas);
}

// ============================================================================
// PUBLIC ASYNC LOADERS & PREWARM
// ============================================================================

export function loadWeaponAngleTexture(
  weaponId: UpgradedWeaponId,
  angle: 'side' | 'top',
): Promise<ProcessedWeaponTextureBundle | null> {
  const key = `${weaponId}:${angle}`;
  const existing = weaponTexCache.get(key);
  if (existing) return existing;

  const def = UPGRADED_WEAPON_BY_ID[weaponId];
  if (!def) return Promise.resolve(null);

  const url = angle === 'side' ? def.sideUrl : def.topUrl;
  const p = loadHtmlImage(url).then((img) => {
    if (!img) return null;
    return processWeaponStudioImage(img, 1024, angle === 'top');
  });
  weaponTexCache.set(key, p);
  return p;
}

export function loadWeaponAdsCutout(
  weaponId: UpgradedWeaponId,
): Promise<ProcessedAdsCutout | null> {
  const existing = weaponAdsCache.get(weaponId);
  if (existing) return existing;

  const def = UPGRADED_WEAPON_BY_ID[weaponId];
  if (!def) return Promise.resolve(null);

  const p = loadHtmlImage(def.adsUrl).then((img) => {
    if (!img) return null;
    return processWeaponAdsImage(img, def, 1024);
  });
  weaponAdsCache.set(weaponId, p);
  return p;
}

export function loadCharacterCutoutTexture(
  url: string,
  tintDarkBotRear = false,
): Promise<THREE.CanvasTexture | null> {
  const key = `${url}|dark:${tintDarkBotRear ? 1 : 0}`;
  const existing = charCutoutTexCache.get(key);
  if (existing) return existing;

  const p = loadHtmlImage(url).then((img) => {
    if (!img) return null;
    return processCharacterCutout(img, tintDarkBotRear, 768);
  });
  charCutoutTexCache.set(key, p);
  return p;
}

export async function loadOperatorTextures(
  operatorId: OperatorId,
): Promise<ProcessedCharacterTextures | null> {
  const def = getOperatorDef(operatorId);
  const [front, rear] = await Promise.all([
    loadCharacterCutoutTexture(def.frontUrl, false),
    loadCharacterCutoutTexture(def.rearUrl, false),
  ]);
  if (!front || !rear) return null;
  const img = front.image as HTMLCanvasElement | undefined;
  const aspect = img && img.height > 0 ? img.width / img.height : 0.72;
  return { front, rear, aspect };
}

export async function loadBotSkinTextures(
  botSkinId: BotSkinId,
): Promise<ProcessedCharacterTextures | null> {
  const def = getBotSkinDef(botSkinId);
  const rearUrl = def.rearUrl ?? def.rearFallbackUrl;
  const tintFallback = def.rearUrl === null;
  const [front, rear] = await Promise.all([
    loadCharacterCutoutTexture(def.frontUrl, false),
    loadCharacterCutoutTexture(rearUrl, tintFallback),
  ]);
  if (!front || !rear) return null;
  const img = front.image as HTMLCanvasElement | undefined;
  const aspect = img && img.height > 0 ? img.width / img.height : 0.72;
  return { front, rear, aspect };
}

/**
 * Preloads the active operator, all bot skins, and any upgraded weapons in the loadout
 * during match load so zero hitches occur on first sightline or ADS snap.
 */
export function preloadMatchVisualAssets(
  operatorIds: OperatorId[],
  weaponIds: string[],
): Promise<void> {
  const tasks: Promise<unknown>[] = [];
  const uniqueOps = new Set<OperatorId>(operatorIds.length > 0 ? operatorIds : [DEFAULT_OPERATOR_ID]);
  uniqueOps.forEach((opId) => {
    tasks.push(loadOperatorTextures(opId));
  });
  for (const bot of BOT_SKINS) {
    tasks.push(loadBotSkinTextures(bot.id));
  }
  for (const wid of weaponIds) {
    if (isUpgradedWeapon(wid)) {
      tasks.push(loadWeaponAngleTexture(wid, 'side'));
      tasks.push(loadWeaponAngleTexture(wid, 'top'));
      tasks.push(loadWeaponAdsCutout(wid));
    }
  }
  return Promise.all(tasks).then(() => undefined);
}
