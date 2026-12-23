import * as THREE from 'three';
import { getTextureAssetUrls, hasTextureAsset, onAssetManifestLoaded } from '../utils/assetManifest';

export interface MaterialBundle {
  materials: Record<string, THREE.MeshStandardMaterial>;
  textures: THREE.Texture[];
  dispose: () => void;
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

// Deterministic fast PRNG so procedural textures & prop layouts are rich and consistent
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

/**
 * Fast tileable 3x3 Sobel height-to-tangent-space normal map generator.
 * Converts grayscale height/bump canvases into true OpenGL tangent-space RGB normal maps
 * so every procedural PBR surface responds crisply to directional and dynamic point lights.
 */
export function bumpCanvasToNormalCanvas(
  bumpCanvas: HTMLCanvasElement,
  strength = 2.4,
): HTMLCanvasElement {
  const w = bumpCanvas.width;
  const h = bumpCanvas.height;
  const bCtx = bumpCanvas.getContext('2d')!;
  const src = bCtx.getImageData(0, 0, w, h).data;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const dstImg = oCtx.createImageData(w, h);
  const dst = dstImg.data;

  const inv255 = 1 / 255;
  for (let y = 0; y < h; y++) {
    const ym1 = (y - 1 + h) % h;
    const yp1 = (y + 1) % h;
    const rowYm1 = ym1 * w;
    const rowY = y * w;
    const rowYp1 = yp1 * w;

    for (let x = 0; x < w; x++) {
      const xm1 = (x - 1 + w) % w;
      const xp1 = (x + 1) % w;

      const tl = src[(rowYm1 + xm1) * 4] * inv255;
      const t = src[(rowYm1 + x) * 4] * inv255;
      const tr = src[(rowYm1 + xp1) * 4] * inv255;
      const l = src[(rowY + xm1) * 4] * inv255;
      const r = src[(rowY + xp1) * 4] * inv255;
      const bl = src[(rowYp1 + xm1) * 4] * inv255;
      const b = src[(rowYp1 + x) * 4] * inv255;
      const br = src[(rowYp1 + xp1) * 4] * inv255;

      const gx = tr + 2 * r + br - (tl + 2 * l + bl);
      const gy = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -gx * strength;
      let ny = gy * strength;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (rowY + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  oCtx.putImageData(dstImg, 0, 0);
  return out;
}

function makeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makePbrSet(
  colorCanvas: HTMLCanvasElement,
  bumpCanvas: HTMLCanvasElement,
  roughCanvas: HTMLCanvasElement,
  aniso: number,
  repeatX = 1,
  repeatY = 1,
  normalStrength = 2.4,
): PbrTextureSet {
  const normalCanvas = bumpCanvasToNormalCanvas(bumpCanvas, normalStrength);
  return {
    map: makeTexture(colorCanvas, aniso, true, repeatX, repeatY),
    bump: makeTexture(bumpCanvas, aniso, false, repeatX, repeatY),
    normal: makeTexture(normalCanvas, aniso, false, repeatX, repeatY),
    roughness: makeTexture(roughCanvas, aniso, false, repeatX, repeatY),
  };
}

function addSpeckleNoise(
  ctx: CanvasRenderingContext2D,
  size: number,
  count: number,
  rand: () => number,
  alpha = 0.08,
  maxRadius = 3.5,
) {
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * maxRadius;
    const h = 1 + rand() * maxRadius;
    const shade = rand() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${alpha * rand()})`;
    ctx.fillRect(x, y, w, h);
  }
}

function addGrimeBlotches(
  ctx: CanvasRenderingContext2D,
  size: number,
  count: number,
  rand: () => number,
  colorRgb: string,
  maxAlpha: number,
  minR = 14,
  maxR = 68,
) {
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = minR + rand() * (maxR - minR);
    const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    grad.addColorStop(0, `rgba(${colorRgb},${maxAlpha * (0.4 + rand() * 0.6)})`);
    grad.addColorStop(1, `rgba(${colorRgb},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBranchingCrack(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  steps: number,
  rand: () => number,
  strokeStyle: string,
  lineWidth = 1.4,
) {
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  let x = startX;
  let y = startY;
  let angle = rand() * Math.PI * 2;
  ctx.moveTo(x, y);
  for (let i = 0; i < steps; i++) {
    angle += (rand() - 0.5) * 0.9;
    x += Math.cos(angle) * (8 + rand() * 14);
    y += Math.sin(angle) * (8 + rand() * 14);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function generateConcrete(aniso: number, repeat = 1): PbrTextureSet {
  const size = 512;
  const rand = mulberry32(101 + repeat * 17);
  const [c, ctx] = createCanvas(size);
  const [b, bctx] = createCanvas(size);
  const [r, rctx] = createCanvas(size);

  // Base poured concrete
  ctx.fillStyle = '#7e848a';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, size, size);

  // Subtle multi-tone blotches for realistic moisture & mineral patches
  addGrimeBlotches(ctx, size, 28, rand, '54,58,64', 0.22, 24, 95);
  addGrimeBlotches(ctx, size, 22, rand, '200,204,208', 0.14, 18, 70);
  addGrimeBlotches(rctx, size, 26, rand, '140,140,140', 0.35, 20, 80);

  // Formwork panel seams (2x2 architectural slab grid)
  const drawSeams = (target: CanvasRenderingContext2D, color: string, width: number) => {
    target.strokeStyle = color;
    target.lineWidth = width;
    target.strokeRect(2, 2, size - 4, size / 2 - 3);
    target.strokeRect(2, size / 2 + 1, size - 4, size / 2 - 3);
    target.beginPath();
    target.moveTo(size / 2, 0);
    target.lineTo(size / 2, size);
    target.stroke();
  };
  drawSeams(ctx, 'rgba(30,34,39,0.52)', 3);
  drawSeams(bctx, '#282828', 4);
  drawSeams(rctx, '#f5f5f5', 4);

  // Highlight lip beside seams
  ctx.strokeStyle = 'rgba(225,230,235,0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, size / 2 + 4);
  ctx.lineTo(size, size / 2 + 4);
  ctx.moveTo(size / 2 + 3, 0);
  ctx.lineTo(size / 2 + 3, size);
  ctx.stroke();

  // Form-tie holes + rust/grime vertical water drips
  for (const x of [64, 192, 320, 448]) {
    for (const y of [64, 192, 320, 448]) {
      // Drip streak below hole
      const dripLen = 20 + rand() * 44;
      const grad = ctx.createLinearGradient(x, y, x, y + dripLen);
      grad.addColorStop(0, 'rgba(58,46,38,0.42)');
      grad.addColorStop(1, 'rgba(58,46,38,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - 3, y, 6, dripLen);

      ctx.fillStyle = 'rgba(22,25,30,0.65)';
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      bctx.fillStyle = '#181818';
      bctx.beginPath();
      bctx.arc(x, y, 5, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  // Hairline concrete cracks
  for (let i = 0; i < 6; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const rSeed = mulberry32(400 + i * 31);
    drawBranchingCrack(ctx, sx, sy, 10, rSeed, 'rgba(28,31,36,0.42)', 1.3);
    const rSeed2 = mulberry32(400 + i * 31);
    drawBranchingCrack(bctx, sx, sy, 10, rSeed2, '#222222', 2.0);
  }

  // Bottom splash dirt & damp moss-grime skirting band
  const bottomGrad = ctx.createLinearGradient(0, size - 92, 0, size);
  bottomGrad.addColorStop(0, 'rgba(38,40,32,0)');
  bottomGrad.addColorStop(0.55, 'rgba(40,42,33,0.22)');
  bottomGrad.addColorStop(1, 'rgba(28,32,25,0.48)');
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, size - 92, size, 92);

  // Subtle oxidized rust streaks near upper seam
  for (let i = 0; i < 10; i++) {
    const rx = rand() * size;
    const rh = 34 + rand() * 72;
    const rGrad = ctx.createLinearGradient(rx, 0, rx, rh);
    rGrad.addColorStop(0, 'rgba(116,58,32,0.34)');
    rGrad.addColorStop(1, 'rgba(116,58,32,0)');
    ctx.fillStyle = rGrad;
    ctx.fillRect(rx - 2, 0, 4 + rand() * 4, rh);
    rctx.fillStyle = 'rgba(235,235,235,0.45)';
    rctx.fillRect(rx - 2, 0, 5, rh * 0.7);
  }

  addSpeckleNoise(ctx, size, 6500, rand, 0.12, 2.5);
  addSpeckleNoise(bctx, size, 7200, rand, 0.25, 2.5);
  addSpeckleNoise(rctx, size, 4200, rand, 0.22, 3.0);

  return makePbrSet(c, b, r, aniso, repeat, repeat, 2.75);
}

function generateAsphalt(aniso: number, repeat = 12): PbrTextureSet {
  const size = 512;
  const rand = mulberry32(202);
  const [c, ctx] = createCanvas(size);
  const [b, bctx] = createCanvas(size);
  const [r, rctx] = createCanvas(size);

  ctx.fillStyle = '#383d44';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#dcdcdc';
  rctx.fillRect(0, 0, size, size);

  // Weathered aggregate tonal patches & darker oil-slick specular patches
  addGrimeBlotches(ctx, size, 24, rand, '22,25,30', 0.32, 28, 90);
  addGrimeBlotches(ctx, size, 16, rand, '118,124,132', 0.16, 20, 75);
  // Subtle damp/oil sheen patches in roughness map (darker = glossier reflection!)
  for (let i = 0; i < 8; i++) {
    const ox = rand() * size;
    const oy = rand() * size;
    const or = 22 + rand() * 52;
    const rGrad = rctx.createRadialGradient(ox, oy, 4, ox, oy, or);
    rGrad.addColorStop(0, 'rgba(65,65,65,0.75)');
    rGrad.addColorStop(1, 'rgba(65,65,65,0)');
    rctx.fillStyle = rGrad;
    rctx.beginPath();
    rctx.arc(ox, oy, or, 0, Math.PI * 2);
    rctx.fill();

    const cGrad = ctx.createRadialGradient(ox, oy, 4, ox, oy, or);
    cGrad.addColorStop(0, 'rgba(18,20,24,0.28)');
    cGrad.addColorStop(1, 'rgba(18,20,24,0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(ox, oy, or, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine mineral gravel aggregate
  for (let i = 0; i < 12000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2.2;
    const v = 30 + Math.floor(rand() * 95);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.25 + rand() * 0.35})`;
    ctx.fillRect(x, y, s, s);
  }
  addSpeckleNoise(bctx, size, 12000, rand, 0.32, 2.2);

  // Tar-sealed asphalt cracks (glossy dark tar in roughness map!)
  for (let i = 0; i < 5; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    drawBranchingCrack(ctx, sx, sy, 14, mulberry32(900 + i * 19), 'rgba(16,18,22,0.72)', 2.2);
    drawBranchingCrack(bctx, sx, sy, 14, mulberry32(900 + i * 19), '#202020', 2.4);
    drawBranchingCrack(rctx, sx, sy, 14, mulberry32(900 + i * 19), '#505050', 3.0);
  }

  return makePbrSet(c, b, r, aniso, repeat, repeat, 2.6);
}

function generateCorrugatedSteel(
  baseHex: string,
  rustHex: string,
  stencilCode: string,
  seed: number,
  aniso: number,
): PbrTextureSet {
  const size = 512;
  const rand = mulberry32(seed);
  const [c, ctx] = createCanvas(size);
  const [b, bctx] = createCanvas(size);
  const [r, rctx] = createCanvas(size);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#969696'; // semi-matte industrial marine paint
  rctx.fillRect(0, 0, size, size);

  // Deep trapezoidal corrugated vertical steel ribs (every 24px)
  const ribPitch = 24;
  for (let x = 0; x < size; x += ribPitch) {
    // Left bevel catch-light
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x, 0, 3, size);
    // Raised crown
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 3, 0, 7, size);
    // Right bevel shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(x + 10, 0, 4, size);
    // Recessed valley ambient occlusion
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + 14, 0, 10, size);

    // Bump profile
    bctx.fillStyle = '#e0e0e0';
    bctx.fillRect(x + 2, 0, 9, size);
    bctx.fillStyle = '#b0b0b0';
    bctx.fillRect(x, 0, 2, size);
    bctx.fillRect(x + 11, 0, 2, size);
    bctx.fillStyle = '#2c2c2c';
    bctx.fillRect(x + 13, 0, 11, size);

    // Valley grime increases roughness
    rctx.fillStyle = '#b8b8b8';
    rctx.fillRect(x + 13, 0, 11, size);
  }

  // Structural top & bottom steel channel beams
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(0, 0, size, 28);
  ctx.fillRect(0, size - 32, size, 32);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 28, size, 3);
  ctx.fillRect(0, size - 34, size, 2);

  bctx.fillStyle = '#d4d4d4';
  bctx.fillRect(0, 0, size, 26);
  bctx.fillRect(0, size - 30, size, 30);

  // Forklift pocket visual cutouts along bottom rail
  for (const fx of [136, 336]) {
    ctx.fillStyle = '#12151a';
    ctx.fillRect(fx, size - 24, 42, 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(fx, size - 24, 42, 16);
    bctx.fillStyle = '#101010';
    bctx.fillRect(fx, size - 24, 42, 16);
  }

  // Vertical rain-streak grime & rust patches
  for (let i = 0; i < 36; i++) {
    const rx = rand() * (size - 32);
    const ry = rand() * (size - 40);
    const rw = 8 + rand() * 36;
    const rh = 10 + rand() * 48;
    const grad = ctx.createLinearGradient(rx, ry, rx, ry + rh);
    grad.addColorStop(0, rustHex);
    grad.addColorStop(1, 'rgba(70,34,18,0)');
    ctx.globalAlpha = 0.25 + rand() * 0.35;
    ctx.fillStyle = grad;
    ctx.fillRect(rx, ry, rw, rh);

    // Rust is rough
    rctx.globalAlpha = 0.7;
    rctx.fillStyle = '#f2f2f2';
    rctx.fillRect(rx, ry, rw, rh);
  }
  ctx.globalAlpha = 1;
  rctx.globalAlpha = 1;

  // Bare metal scuff scratches (shiny low-roughness streaks!)
  for (let i = 0; i < 24; i++) {
    const sx = rand() * size;
    const sy = 36 + rand() * (size - 76);
    const sl = 14 + rand() * 44;
    ctx.strokeStyle = 'rgba(205,212,220,0.34)';
    ctx.lineWidth = 1 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + sl, sy + (rand() - 0.5) * 10);
    ctx.stroke();

    rctx.strokeStyle = '#383838';
    rctx.lineWidth = 2;
    rctx.beginPath();
    rctx.moveTo(sx, sy);
    rctx.lineTo(sx + sl, sy + (rand() - 0.5) * 10);
    rctx.stroke();
  }

  // Crisp painted shipping container stencils & ISO numbers
  ctx.save();
  ctx.fillStyle = 'rgba(242,245,248,0.78)';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(stencilCode, 336, 62);
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = 'rgba(242,245,248,0.58)';
  ctx.fillText('MAX GROSS 30,480 KG', 336, 82);
  ctx.fillText('TARE      2,240 KG', 336, 98);
  // Cargo logo stripe on left
  ctx.fillStyle = 'rgba(245,247,250,0.68)';
  ctx.fillRect(36, 52, 84, 10);
  ctx.fillRect(36, 68, 56, 6);
  // Subtle hazard warning diamond
  ctx.save();
  ctx.translate(64, 118);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(234,179,8,0.75)';
  ctx.fillRect(-10, -10, 20, 20);
  ctx.strokeStyle = 'rgba(18,20,24,0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-10, -10, 20, 20);
  ctx.restore();
  ctx.restore();

  addSpeckleNoise(ctx, size, 3200, rand, 0.08, 2.5);
  addSpeckleNoise(bctx, size, 3200, rand, 0.14, 2.5);

  return makePbrSet(c, b, r, aniso, 1, 1, 3.2);
}

function generateWood(aniso: number, isCrate = false): PbrTextureSet {
  const size = 512;
  const rand = mulberry32(isCrate ? 309 : 303);
  const [c, ctx] = createCanvas(size);
  const [b, bctx] = createCanvas(size);
  const [r, rctx] = createCanvas(size);

  ctx.fillStyle = isCrate ? '#8b6842' : '#7b5938';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, size, size);

  // Horizontal planks with individual tone shifts & directional wood grain fibers
  const plankH = 64;
  for (let y = 0; y < size; y += plankH) {
    const tint = (rand() - 0.5) * 24;
    ctx.fillStyle = `rgba(${tint > 0 ? 255 : 0},${tint > 0 ? 235 : 0},${tint > 0 ? 200 : 0},${Math.abs(tint) / 255})`;
    ctx.fillRect(0, y, size, plankH - 3);

    // Fine wood grain fibers
    for (let f = 0; f < 42; f++) {
      const fy = y + rand() * (plankH - 4);
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(42,24,10,0.22)' : 'rgba(218,185,140,0.12)';
      ctx.lineWidth = 1 + rand() * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.bezierCurveTo(
        size * 0.33,
        fy + (rand() - 0.5) * 7,
        size * 0.66,
        fy + (rand() - 0.5) * 7,
        size,
        fy,
      );
      ctx.stroke();

      bctx.strokeStyle = 'rgba(55,55,55,0.28)';
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(0, fy);
      bctx.lineTo(size, fy);
      bctx.stroke();
    }

    // Plank seam gap
    ctx.fillStyle = 'rgba(24,14,6,0.65)';
    ctx.fillRect(0, y + plankH - 3, size, 3);
    bctx.fillStyle = '#181818';
    bctx.fillRect(0, y + plankH - 3, size, 4);
    rctx.fillStyle = '#f8f8f8';
    rctx.fillRect(0, y + plankH - 3, size, 4);
  }

  if (isCrate) {
    // Raised timber crate frame + diagonal structural brace
    const frameW = 36;
    ctx.fillStyle = '#6c4d2d';
    ctx.fillRect(0, 0, size, frameW);
    ctx.fillRect(0, size - frameW, size, frameW);
    ctx.fillRect(0, 0, frameW, size);
    ctx.fillRect(size - frameW, 0, frameW, size);

    ctx.strokeStyle = 'rgba(28,16,6,0.6)';
    ctx.lineWidth = 3;
    ctx.strokeRect(frameW, frameW, size - frameW * 2, size - frameW * 2);

    // Diagonal wood brace
    ctx.strokeStyle = '#684a2a';
    ctx.lineWidth = 32;
    ctx.beginPath();
    ctx.moveTo(frameW, frameW);
    ctx.lineTo(size - frameW, size - frameW);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(25,15,5,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(frameW + 16, frameW);
    ctx.lineTo(size - frameW, size - frameW - 16);
    ctx.moveTo(frameW, frameW + 16);
    ctx.lineTo(size - frameW - 16, size - frameW);
    ctx.stroke();

    // Bump raised frame
    bctx.fillStyle = '#d4d4d4';
    bctx.fillRect(0, 0, size, frameW);
    bctx.fillRect(0, size - frameW, size, frameW);
    bctx.fillRect(0, 0, frameW, size);
    bctx.fillRect(size - frameW, 0, frameW, size);

    // Metal nails at corners
    ctx.fillStyle = '#24272c';
    for (const nx of [18, size - 18]) {
      for (const ny of [18, size - 18, 128, 384]) {
        ctx.beginPath();
        ctx.arc(nx, ny, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Military crate stencil
    ctx.fillStyle = 'rgba(24,22,18,0.68)';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('VZG-ORDNANCE', 175, 108);
    ctx.font = 'bold 14px monospace';
    ctx.fillText('7.62MM NATO · LOT 04B', 175, 132);
  }

  addGrimeBlotches(ctx, size, 18, rand, '32,20,10', 0.24, 24, 72);
  addSpeckleNoise(ctx, size, 3400, rand, 0.08, 2.2);

  return makePbrSet(c, b, r, aniso, 1, 1, isCrate ? 2.6 : 2.2);
}

function generateSandstone(aniso: number, repeat = 1): PbrTextureSet {
  const size = 512;
  const rand = mulberry32(411 + repeat * 13);
  const [c, ctx] = createCanvas(size);
  const [b, bctx] = createCanvas(size);
  const [r, rctx] = createCanvas(size);

  ctx.fillStyle = '#bfa074';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#e0e0e0';
  rctx.fillRect(0, 0, size, size);

  // Ashlar weathered stone courses with mortar joints
  const rowH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * rowH;
    const offset = (row % 2) * 64;
    for (let x = -64; x < size; x += 128) {
      const shadeR = 186 + Math.floor(rand() * 34);
      const shadeG = 152 + Math.floor(rand() * 28);
      const shadeB = 108 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${shadeR},${shadeG},${shadeB})`;
      ctx.fillRect(x + offset + 3, y + 3, 122, rowH - 6);

      ctx.strokeStyle = 'rgba(92,68,42,0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(x + offset + 2, y + 2, 124, rowH - 4);

      bctx.fillStyle = `rgb(${135 + Math.floor(rand() * 35)},${135 + Math.floor(rand() * 35)},${135 + Math.floor(rand() * 35)})`;
      bctx.fillRect(x + offset + 4, y + 4, 120, rowH - 8);
      bctx.strokeStyle = '#252525';
      bctx.lineWidth = 5;
      bctx.strokeRect(x + offset + 2, y + 2, 124, rowH - 4);
    }
  }

  // Sand/dust weathering & erosion pits
  addGrimeBlotches(ctx, size, 26, rand, '124,94,60', 0.25, 22, 85);
  addSpeckleNoise(ctx, size, 7000, rand, 0.13, 2.5);
  addSpeckleNoise(bctx, size, 7000, rand, 0.24, 2.5);

  return makePbrSet(c, b, r, aniso, repeat, repeat, 2.8);
}

function generateStucco(aniso: number): PbrTextureSet {
  const size = 512;
  const rand = mulberry32(512);
  const [c, ctx] = createCanvas(size);
  const [b, bctx] = createCanvas(size);
  const [r, rctx] = createCanvas(size);

  ctx.fillStyle = '#d5cab6';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#dcdcdc';
  rctx.fillRect(0, 0, size, size);

  addGrimeBlotches(ctx, size, 30, rand, '145,132,112', 0.22, 28, 92);
  addGrimeBlotches(ctx, size, 18, rand, '245,240,228', 0.16, 20, 72);

  // Chipped plaster spalling patches revealing weathered dark masonry underneath
  for (let i = 0; i < 7; i++) {
    const px = 30 + rand() * (size - 60);
    const py = 40 + rand() * (size - 80);
    const pw = 18 + rand() * 34;
    const ph = 14 + rand() * 24;
    ctx.fillStyle = 'rgba(104,78,62,0.52)';
    ctx.beginPath();
    ctx.ellipse(px, py, pw * 0.5, ph * 0.5, (rand() - 0.5) * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244,238,226,0.36)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    bctx.fillStyle = '#383838';
    bctx.beginPath();
    bctx.ellipse(px, py, pw * 0.48, ph * 0.48, 0, 0, Math.PI * 2);
    bctx.fill();

    rctx.fillStyle = '#f4f4f4';
    rctx.beginPath();
    rctx.ellipse(px, py, pw * 0.5, ph * 0.5, 0, 0, Math.PI * 2);
    rctx.fill();
  }

  // Subtle grime & rain-wash gradient near bottom baseboard
  const baseGrad = ctx.createLinearGradient(0, size - 95, 0, size);
  baseGrad.addColorStop(0, 'rgba(62,56,46,0)');
  baseGrad.addColorStop(1, 'rgba(54,48,38,0.44)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, size - 95, size, 95);

  // Hairline plaster cracks
  for (let i = 0; i < 6; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    drawBranchingCrack(ctx, sx, sy, 9, mulberry32(550 + i * 23), 'rgba(70,62,52,0.38)', 1.25);
    drawBranchingCrack(bctx, sx, sy, 9, mulberry32(550 + i * 23), '#2b2b2b', 1.9);
  }

  addSpeckleNoise(ctx, size, 8000, rand, 0.1, 2.4);
  addSpeckleNoise(bctx, size, 9000, rand, 0.28, 2.4);
  addSpeckleNoise(rctx, size, 4000, rand, 0.22, 3.0);

  return makePbrSet(c, b, r, aniso, 1, 1, 2.35);
}

function generateSnow(aniso: number): PbrTextureSet {
  const size = 512;
  const rand = mulberry32(607);
  const [c, ctx] = createCanvas(size);
  const [b, bctx] = createCanvas(size);
  const [r, rctx] = createCanvas(size);

  ctx.fillStyle = '#d3dfe9';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#c4c4c4';
  rctx.fillRect(0, 0, size, size);

  addGrimeBlotches(ctx, size, 24, rand, '165,186,204', 0.26, 30, 110);
  addGrimeBlotches(rctx, size, 20, rand, '70,70,70', 0.4, 24, 80); // icy specular patches
  addSpeckleNoise(ctx, size, 5500, rand, 0.08, 2.2);
  addSpeckleNoise(bctx, size, 6500, rand, 0.2, 2.8);

  return makePbrSet(c, b, r, aniso, 10, 10, 1.8);
}

function generateIndustrialMetal(aniso: number): PbrTextureSet {
  const size = 512;
  const rand = mulberry32(709);
  const [c, ctx] = createCanvas(size);
  const [b, bctx] = createCanvas(size);
  const [r, rctx] = createCanvas(size);

  ctx.fillStyle = '#4c545f';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#787878';
  rctx.fillRect(0, 0, size, size);

  // Subtle brushed metal horizontal grain
  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(0, y, size, 1);
  }

  // Steel panel border & rivets
  ctx.strokeStyle = 'rgba(18,22,28,0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.strokeRect(4, size / 2, size - 8, size / 2 - 4);
  bctx.strokeStyle = '#202020';
  bctx.lineWidth = 5;
  bctx.strokeRect(4, 4, size - 8, size - 8);

  for (let i = 24; i < size; i += 44) {
    for (const ry of [16, size / 2 - 14, size / 2 + 14, size - 16]) {
      ctx.fillStyle = 'rgba(200,210,224,0.45)';
      ctx.beginPath();
      ctx.arc(i, ry, 3.2, 0, Math.PI * 2);
      ctx.fill();
      bctx.fillStyle = '#e0e0e0';
      bctx.beginPath();
      bctx.arc(i, ry, 3.5, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  // Caution hazard chevron stripe along lower edge
  const bandY = size - 84;
  const bandH = 34;
  ctx.fillStyle = '#d49a24';
  ctx.fillRect(0, bandY, size, bandH);
  ctx.fillStyle = '#181a1f';
  for (let x = -40; x < size + 40; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, bandY);
    ctx.lineTo(x + 24, bandY);
    ctx.lineTo(x + 6, bandY + bandH);
    ctx.lineTo(x - 18, bandY + bandH);
    ctx.closePath();
    ctx.fill();
  }
  rctx.fillStyle = '#b4b4b4';
  rctx.fillRect(0, bandY, size, bandH);

  addGrimeBlotches(ctx, size, 20, rand, '28,24,20', 0.28, 18, 70);
  addGrimeBlotches(rctx, size, 22, rand, '220,220,220', 0.42, 16, 65);
  addSpeckleNoise(ctx, size, 3600, rand, 0.08, 2.2);

  return makePbrSet(c, b, r, aniso, 1, 1, 2.4);
}

function generateSandbagBurlap(aniso: number): PbrTextureSet {
  const size = 256;
  const rand = mulberry32(811);
  const [c, ctx] = createCanvas(size);
  const [b, bctx] = createCanvas(size);
  const [r, rctx] = createCanvas(size);

  ctx.fillStyle = '#9c8c6c';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#f0f0f0';
  rctx.fillRect(0, 0, size, size);

  // Woven burlap crosshatch fibers
  for (let i = 0; i < size; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? 'rgba(65,54,36,0.22)' : 'rgba(220,205,175,0.12)';
    ctx.fillRect(i, 0, 2, size);
    ctx.fillRect(0, i, size, 2);
    bctx.fillStyle = i % 8 === 0 ? '#505050' : '#b2b2b2';
    bctx.fillRect(i, 0, 2, size);
    bctx.fillRect(0, i, size, 2);
  }
  addGrimeBlotches(ctx, size, 14, rand, '66,54,36', 0.25, 16, 48);
  addSpeckleNoise(ctx, size, 1800, rand, 0.1, 2);

  return makePbrSet(c, b, r, aniso, 2, 2, 2.8);
}

function generateChainLinkFence(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = createCanvas(size);
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = '#9ea7b2';
  ctx.lineWidth = 3.2;
  const step = 32;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
    ctx.stroke();
  }
  // Metallic specular highlight on wire intersections
  ctx.strokeStyle = 'rgba(235,242,250,0.45)';
  ctx.lineWidth = 1;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i + 1, 0);
    ctx.lineTo(i + size + 1, size);
    ctx.stroke();
  }

  return makeTexture(c, aniso, true, 6, 2);
}

function generateHazardStripe(aniso: number): PbrTextureSet {
  const size = 256;
  const rand = mulberry32(857);
  const [c, ctx] = createCanvas(size);
  const [b, bctx] = createCanvas(size);
  const [r, rctx] = createCanvas(size);

  ctx.fillStyle = '#c48f24';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#848484';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#a8a8a8';
  rctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#181a1d';
  for (let x = -size; x < size * 2; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 32 - size, size);
    ctx.lineTo(x - size, size);
    ctx.closePath();
    ctx.fill();
  }

  // Scuffs & grime over paint
  addGrimeBlotches(ctx, size, 16, rand, '28,24,20', 0.34, 10, 42);
  addSpeckleNoise(ctx, size, 2200, rand, 0.12, 2.0);
  addSpeckleNoise(bctx, size, 2200, rand, 0.2, 2.0);
  addSpeckleNoise(rctx, size, 2000, rand, 0.24, 2.5);

  return makePbrSet(c, b, r, aniso, 4, 1, 2.0);
}

/**
 * Shared cached micro-grain textures for weapon viewmodels (brushed gunmetal & stippled polymer).
 */
let cachedWeaponTex: {
  brushedBump: THREE.CanvasTexture;
  brushedNormal: THREE.CanvasTexture;
  brushedRough: THREE.CanvasTexture;
  polymerBump: THREE.CanvasTexture;
  polymerNormal: THREE.CanvasTexture;
  polymerRough: THREE.CanvasTexture;
  muzzleStar: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  bulletDecal: THREE.CanvasTexture;
} | null = null;

export function getSharedCombatTextures() {
  if (cachedWeaponTex) return cachedWeaponTex;

  const rand = mulberry32(9911);

  // 1. High-detail CNC brushed anodized gunmetal bump, Sobel normal & edge-wear roughness
  const [mb, mbCtx] = createCanvas(256);
  const [mr, mrCtx] = createCanvas(256);
  mbCtx.fillStyle = '#808080';
  mbCtx.fillRect(0, 0, 256, 256);
  mrCtx.fillStyle = '#626262';
  mrCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 104 + Math.floor(rand() * 48);
    mbCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    mbCtx.fillRect(0, y, 256, 1);
    const rShade = 52 + Math.floor(rand() * 62);
    mrCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    mrCtx.fillRect(0, y, 256, 1);
  }
  // Subtle machined edge-wear bands (glossy bright metal ridges in roughness map)
  for (const edgeY of [8, 126, 246]) {
    mrCtx.fillStyle = 'rgba(30,30,30,0.62)';
    mrCtx.fillRect(0, edgeY, 256, 4);
    mbCtx.fillStyle = 'rgba(182,182,182,0.45)';
    mbCtx.fillRect(0, edgeY, 256, 3);
  }
  // Fine field-use micro-scratches & oil-rub sheen patches
  for (let i = 0; i < 72; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const len = 8 + rand() * 30;
    const dy = (rand() - 0.5) * 4;
    mrCtx.strokeStyle = i % 3 === 0 ? '#181818' : '#2a2a2a';
    mrCtx.lineWidth = 1;
    mrCtx.beginPath();
    mrCtx.moveTo(x, y);
    mrCtx.lineTo(x + len, y + dy);
    mrCtx.stroke();

    mbCtx.strokeStyle = i % 2 === 0 ? '#505050' : '#a6a6a6';
    mbCtx.lineWidth = 1;
    mbCtx.beginPath();
    mbCtx.moveTo(x, y);
    mbCtx.lineTo(x + len, y + dy);
    mbCtx.stroke();
  }
  const brushedBump = makeTexture(mb, 4, false, 2, 2);
  const brushedNormal = makeTexture(bumpCanvasToNormalCanvas(mb, 1.35), 4, false, 2, 2);
  const brushedRough = makeTexture(mr, 4, false, 2, 2);

  // 2. Subtle diamond-checkered & stippled matte tactical polymer bump, Sobel normal & roughness
  const [pb, pbCtx] = createCanvas(256);
  const [pr, prCtx] = createCanvas(256);
  pbCtx.fillStyle = '#808080';
  pbCtx.fillRect(0, 0, 256, 256);
  prCtx.fillStyle = '#d4d4d4'; // satin matte rubberized/polymer grip
  prCtx.fillRect(0, 0, 256, 256);

  // Micro diamond-stipple grid for clean tactile grip texture without shimmer
  const cell = 12;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const cx = x + cell * 0.5;
      const cy = y + cell * 0.5;
      pbCtx.fillStyle = '#9a9a9a';
      pbCtx.beginPath();
      pbCtx.moveTo(cx, y + 1.5);
      pbCtx.lineTo(x + cell - 1.5, cy);
      pbCtx.lineTo(cx, y + cell - 1.5);
      pbCtx.lineTo(x + 1.5, cy);
      pbCtx.closePath();
      pbCtx.fill();

      prCtx.fillStyle = '#c4c4c4';
      prCtx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
    }
  }
  addSpeckleNoise(pbCtx, 256, 4500, rand, 0.16, 1.8);
  addSpeckleNoise(prCtx, 256, 2800, rand, 0.08, 2.0);
  const polymerBump = makeTexture(pb, 4, false, 2, 2);
  const polymerNormal = makeTexture(bumpCanvasToNormalCanvas(pb, 1.4), 4, false, 2, 2);
  const polymerRough = makeTexture(pr, 4, false, 2, 2);

  // 3. Sharp multi-ray tactical muzzle flash star sprite
  const [mf, mfCtx] = createCanvas(256);
  mfCtx.clearRect(0, 0, 256, 256);
  const cx = 128;
  const cy = 128;
  // Crisp hot white-gold radial core glow
  const coreGrad = mfCtx.createRadialGradient(cx, cy, 2, cx, cy, 108);
  coreGrad.addColorStop(0, 'rgba(255,255,255,1)');
  coreGrad.addColorStop(0.18, 'rgba(255,238,165,0.96)');
  coreGrad.addColorStop(0.48, 'rgba(255,152,38,0.48)');
  coreGrad.addColorStop(1, 'rgba(255,90,0,0)');
  mfCtx.fillStyle = coreGrad;
  mfCtx.fillRect(0, 0, 256, 256);

  // Sharp 6-point primary + 6 secondary tactical compensator flash spikes
  const spikes = 6;
  for (let i = 0; i < spikes; i++) {
    const angle = (i / spikes) * Math.PI * 2 + 0.15;
    mfCtx.save();
    mfCtx.translate(cx, cy);
    mfCtx.rotate(angle);
    const spGrad = mfCtx.createLinearGradient(0, 0, 125, 0);
    spGrad.addColorStop(0, 'rgba(255,255,248,1)');
    spGrad.addColorStop(0.36, 'rgba(255,204,88,0.82)');
    spGrad.addColorStop(1, 'rgba(255,110,15,0)');
    mfCtx.fillStyle = spGrad;
    mfCtx.beginPath();
    mfCtx.moveTo(0, -11);
    mfCtx.lineTo(125, 0);
    mfCtx.lineTo(0, 11);
    mfCtx.closePath();
    mfCtx.fill();
    mfCtx.restore();

    // Secondary thinner off-axis spike
    mfCtx.save();
    mfCtx.translate(cx, cy);
    mfCtx.rotate(angle + Math.PI / spikes);
    const subGrad = mfCtx.createLinearGradient(0, 0, 78, 0);
    subGrad.addColorStop(0, 'rgba(255,250,220,0.92)');
    subGrad.addColorStop(0.5, 'rgba(255,172,56,0.52)');
    subGrad.addColorStop(1, 'rgba(255,90,0,0)');
    mfCtx.fillStyle = subGrad;
    mfCtx.beginPath();
    mfCtx.moveTo(0, -6);
    mfCtx.lineTo(78, 0);
    mfCtx.lineTo(0, 6);
    mfCtx.closePath();
    mfCtx.fill();
    mfCtx.restore();
  }
  const muzzleStar = new THREE.CanvasTexture(mf);
  muzzleStar.colorSpace = THREE.SRGBColorSpace;
  muzzleStar.needsUpdate = true;

  // 4. Soft volumetric smoke / dust puff sprite
  const [sm, smCtx] = createCanvas(128);
  smCtx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 6; i++) {
    const ox = 64 + (rand() - 0.5) * 28;
    const oy = 64 + (rand() - 0.5) * 28;
    const rr = 26 + rand() * 24;
    const g = smCtx.createRadialGradient(ox, oy, 2, ox, oy, rr);
    g.addColorStop(0, 'rgba(225,230,235,0.45)');
    g.addColorStop(0.55, 'rgba(185,192,200,0.22)');
    g.addColorStop(1, 'rgba(150,156,164,0)');
    smCtx.fillStyle = g;
    smCtx.beginPath();
    smCtx.arc(ox, oy, rr, 0, Math.PI * 2);
    smCtx.fill();
  }
  const smokePuff = new THREE.CanvasTexture(sm);
  smokePuff.colorSpace = THREE.SRGBColorSpace;
  smokePuff.needsUpdate = true;

  // 5. Bullet impact hole decal (crater + scorch ring + fracture chips)
  const [bd, bdCtx] = createCanvas(128);
  bdCtx.clearRect(0, 0, 128, 128);
  const scorch = bdCtx.createRadialGradient(64, 64, 8, 64, 64, 52);
  scorch.addColorStop(0, 'rgba(10,10,12,0.95)');
  scorch.addColorStop(0.32, 'rgba(28,28,32,0.72)');
  scorch.addColorStop(0.62, 'rgba(82,78,72,0.34)');
  scorch.addColorStop(1, 'rgba(60,58,54,0)');
  bdCtx.fillStyle = scorch;
  bdCtx.beginPath();
  bdCtx.arc(64, 64, 52, 0, Math.PI * 2);
  bdCtx.fill();

  // Radial chip fractures
  bdCtx.strokeStyle = 'rgba(22,22,24,0.75)';
  bdCtx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.4;
    const len = 18 + rand() * 30;
    bdCtx.beginPath();
    bdCtx.moveTo(64 + Math.cos(a) * 6, 64 + Math.sin(a) * 6);
    bdCtx.lineTo(64 + Math.cos(a + 0.1) * (len * 0.55), 64 + Math.sin(a + 0.1) * (len * 0.55));
    bdCtx.lineTo(64 + Math.cos(a) * len, 64 + Math.sin(a) * len);
    bdCtx.stroke();
  }
  // Dark center pit
  bdCtx.fillStyle = '#07080a';
  bdCtx.beginPath();
  bdCtx.arc(64, 64, 11, 0, Math.PI * 2);
  bdCtx.fill();
  // Bright chipped rim highlight
  bdCtx.strokeStyle = 'rgba(210,205,196,0.45)';
  bdCtx.lineWidth = 1.6;
  bdCtx.beginPath();
  bdCtx.arc(64, 64, 13, 0.2, Math.PI * 1.4);
  bdCtx.stroke();

  const bulletDecal = new THREE.CanvasTexture(bd);
  bulletDecal.colorSpace = THREE.SRGBColorSpace;
  bulletDecal.needsUpdate = true;

  cachedWeaponTex = {
    brushedBump,
    brushedNormal,
    brushedRough,
    polymerBump,
    polymerNormal,
    polymerRough,
    muzzleStar,
    smokePuff,
    bulletDecal,
  };
  return cachedWeaponTex;
}

interface ExternalPbrBinding {
  assetKey: string;
  targets: {
    matKey: string;
    repeatX: number;
    repeatY: number;
    tintHex?: number;
  }[];
}

const EXTERNAL_PBR_BINDINGS: ExternalPbrBinding[] = [
  {
    assetKey: 'container_rust',
    targets: [
      { matKey: 'container_red', repeatX: 1, repeatY: 1, tintHex: 0xd97468 },
      { matKey: 'container_blue', repeatX: 1, repeatY: 1, tintHex: 0x6ea2d1 },
      { matKey: 'container_olive', repeatX: 1, repeatY: 1, tintHex: 0x92a882 },
      { matKey: 'container_yellow', repeatX: 1, repeatY: 1, tintHex: 0xe3ba6c },
    ],
  },
  {
    assetKey: 'asphalt_cracked',
    targets: [
      { matKey: 'asphalt', repeatX: 12, repeatY: 12 },
      { matKey: 'sandstone_ground', repeatX: 14, repeatY: 14, tintHex: 0xd4b48c },
    ],
  },
  {
    assetKey: 'concrete_wall',
    targets: [
      { matKey: 'concrete', repeatX: 2, repeatY: 1 },
      { matKey: 'concrete_ground', repeatX: 10, repeatY: 10 },
      { matKey: 'stucco', repeatX: 2, repeatY: 1, tintHex: 0xe2d3ba },
      { matKey: 'sandstone', repeatX: 2, repeatY: 1, tintHex: 0xd8bfa0 },
    ],
  },
  {
    assetKey: 'wood_crate',
    targets: [
      { matKey: 'wood', repeatX: 1, repeatY: 1 },
      { matKey: 'crate', repeatX: 1, repeatY: 1 },
    ],
  },
  {
    assetKey: 'steel_grating',
    targets: [{ matKey: 'metal', repeatX: 2, repeatY: 2 }],
  },
];

export function createProceduralMaterials(maxAnisotropy: number): MaterialBundle {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const textures: THREE.Texture[] = [];
  const register = (set: PbrTextureSet) => {
    textures.push(set.map, set.bump, set.normal, set.roughness);
    return set;
  };

  const concrete = register(generateConcrete(aniso, 1));
  const concreteGround = register(generateConcrete(aniso, 10));
  const asphalt = register(generateAsphalt(aniso, 12));
  const contRed = register(generateCorrugatedSteel('#96342a', '#592314', 'VGZ-4092', 311, aniso));
  const contBlue = register(generateCorrugatedSteel('#28527a', '#523820', 'MSC-8814', 317, aniso));
  const contOlive = register(generateCorrugatedSteel('#47583b', '#563c22', 'TAC-1107', 331, aniso));
  const contYellow = register(generateCorrugatedSteel('#bc8b2e', '#69441d', 'NSP-7731', 347, aniso));
  const wood = register(generateWood(aniso, false));
  const crate = register(generateWood(aniso, true));
  const sandstone = register(generateSandstone(aniso, 1));
  const sandGround = register(generateSandstone(aniso, 12));
  const stucco = register(generateStucco(aniso));
  const snow = register(generateSnow(aniso));
  const metal = register(generateIndustrialMetal(aniso));
  const sandbag = register(generateSandbagBurlap(aniso));
  const hazardStripe = register(generateHazardStripe(aniso));
  const chainLink = generateChainLinkFence(aniso);
  textures.push(chainLink);

  // Keep material.color = 0xffffff whenever albedo map is bound so texture isn't darkened.
  // Every PBR surface uses true tangent-space normalMap + roughnessMap + albedo map.
  const materials: Record<string, THREE.MeshStandardMaterial> = {
    hazard_stripe: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hazardStripe.map,
      normalMap: hazardStripe.normal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: hazardStripe.roughness,
      roughness: 0.78,
      metalness: 0.22,
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: concrete.map,
      normalMap: concrete.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: concrete.roughness,
      roughness: 0.92,
      metalness: 0.05,
    }),
    concrete_ground: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: concreteGround.map,
      normalMap: concreteGround.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: concreteGround.roughness,
      roughness: 0.92,
      metalness: 0.05,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: asphalt.map,
      normalMap: asphalt.normal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: asphalt.roughness,
      roughness: 0.95,
      metalness: 0.06,
    }),
    container_red: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: contRed.map,
      normalMap: contRed.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: contRed.roughness,
      roughness: 0.72,
      metalness: 0.56,
      envMapIntensity: 1.15,
    }),
    container_blue: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: contBlue.map,
      normalMap: contBlue.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: contBlue.roughness,
      roughness: 0.7,
      metalness: 0.58,
      envMapIntensity: 1.15,
    }),
    container_olive: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: contOlive.map,
      normalMap: contOlive.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: contOlive.roughness,
      roughness: 0.76,
      metalness: 0.48,
      envMapIntensity: 1.05,
    }),
    container_yellow: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: contYellow.map,
      normalMap: contYellow.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: contYellow.roughness,
      roughness: 0.72,
      metalness: 0.52,
      envMapIntensity: 1.1,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: wood.map,
      normalMap: wood.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: wood.roughness,
      roughness: 0.88,
      metalness: 0.04,
    }),
    crate: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: crate.map,
      normalMap: crate.normal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: crate.roughness,
      roughness: 0.86,
      metalness: 0.06,
    }),
    sandstone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sandstone.map,
      normalMap: sandstone.normal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: sandstone.roughness,
      roughness: 0.92,
      metalness: 0.03,
    }),
    sandstone_ground: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sandGround.map,
      normalMap: sandGround.normal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: sandGround.roughness,
      roughness: 0.94,
      metalness: 0.02,
    }),
    stucco: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: stucco.map,
      normalMap: stucco.normal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: stucco.roughness,
      roughness: 0.9,
      metalness: 0.03,
    }),
    metal: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: metal.map,
      normalMap: metal.normal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: metal.roughness,
      roughness: 0.65,
      metalness: 0.76,
      envMapIntensity: 1.25,
    }),
    roof: new THREE.MeshStandardMaterial({
      color: 0x353b44,
      normalMap: concrete.normal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.82,
      metalness: 0.22,
    }),
    foliage: new THREE.MeshStandardMaterial({
      color: 0x365534,
      normalMap: sandbag.normal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.88,
      metalness: 0.02,
    }),
    snow: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: snow.map,
      normalMap: snow.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: snow.roughness,
      roughness: 0.8,
      metalness: 0.04,
    }),
    sandbag: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sandbag.map,
      normalMap: sandbag.normal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: sandbag.roughness,
      roughness: 0.94,
      metalness: 0.02,
    }),
    chainlink: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: chainLink,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.4,
      metalness: 0.75,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x5c89a8,
      roughness: 0.08,
      metalness: 0.82,
      envMapIntensity: 1.6,
      transparent: true,
      opacity: 0.58,
    }),
  };

  // Optional Colab WebP PBR texture upgrade (ONLY invokes TextureLoader if manifest confirms asset exists -> ZERO 404s!)
  let isDisposed = false;
  let loader: THREE.TextureLoader | null = null;
  const loadedAssetKeys = new Set<string>();

  const configureExternalTex = (
    base: THREE.Texture,
    isColor: boolean,
    repeatX: number,
    repeatY: number,
    clone: boolean,
  ): THREE.Texture => {
    const tex = clone ? base.clone() : base;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, Math.max(1, aniso));
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    textures.push(tex);
    return tex;
  };

  const applyAvailableExternalPbr = () => {
    if (isDisposed) return;
    for (const binding of EXTERNAL_PBR_BINDINGS) {
      if (loadedAssetKeys.has(binding.assetKey)) continue;
      if (!hasTextureAsset(binding.assetKey)) continue;

      loadedAssetKeys.add(binding.assetKey);
      if (!loader) loader = new THREE.TextureLoader();
      const urls = getTextureAssetUrls(binding.assetKey);

      const loadChannel = (
        url: string,
        slot: 'map' | 'normalMap' | 'roughnessMap',
        isColor: boolean,
      ) => {
        loader!.load(
          url,
          (loadedTex) => {
            if (isDisposed) {
              loadedTex.dispose();
              return;
            }
            binding.targets.forEach((target, idx) => {
              const mat = materials[target.matKey];
              if (!mat) return;
              const appliedTex = configureExternalTex(
                loadedTex,
                isColor,
                target.repeatX,
                target.repeatY,
                idx > 0,
              );
              mat[slot] = appliedTex;
              if (slot === 'map' && target.tintHex !== undefined) {
                mat.color.setHex(target.tintHex);
              }
              mat.needsUpdate = true;
            });
          },
          undefined,
          () => {
            // Keep procedural PBR fallback untouched on unexpected load failure
          },
        );
      };

      loadChannel(urls.albedo, 'map', true);
      loadChannel(urls.normal, 'normalMap', false);
      loadChannel(urls.roughness, 'roughnessMap', false);
    }
  };

  applyAvailableExternalPbr();
  const unsubscribeManifest = onAssetManifestLoaded(() => {
    applyAvailableExternalPbr();
  });

  return {
    materials,
    textures,
    dispose: () => {
      isDisposed = true;
      unsubscribeManifest();
      Object.values(materials).forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
