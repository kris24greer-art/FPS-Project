import * as THREE from 'three';

export interface MaterialBundle {
  materials: Record<string, THREE.MeshStandardMaterial>;
  textures: THREE.Texture[];
  dispose: () => void;
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

// Deterministic fast PRNG so procedural textures are rich and consistent
function mulberry32(seed: number): () => number {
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
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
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

  // Bottom splash dirt band
  const bottomGrad = ctx.createLinearGradient(0, size - 70, 0, size);
  bottomGrad.addColorStop(0, 'rgba(42,39,34,0)');
  bottomGrad.addColorStop(1, 'rgba(42,39,34,0.34)');
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, size - 70, size, 70);

  addSpeckleNoise(ctx, size, 6000, rand, 0.11, 2.5);
  addSpeckleNoise(bctx, size, 6500, rand, 0.22, 2.5);
  addSpeckleNoise(rctx, size, 3500, rand, 0.18, 3.0);

  return {
    map: makeTexture(c, aniso, true, repeat, repeat),
    bump: makeTexture(b, aniso, false, repeat, repeat),
    roughness: makeTexture(r, aniso, false, repeat, repeat),
  };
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

  return {
    map: makeTexture(c, aniso, true, repeat, repeat),
    bump: makeTexture(b, aniso, false, repeat, repeat),
    roughness: makeTexture(r, aniso, false, repeat, repeat),
  };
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

  return {
    map: makeTexture(c, aniso, true, 1, 1),
    bump: makeTexture(b, aniso, false, 1, 1),
    roughness: makeTexture(r, aniso, false, 1, 1),
  };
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

  return {
    map: makeTexture(c, aniso, true, 1, 1),
    bump: makeTexture(b, aniso, false, 1, 1),
    roughness: makeTexture(r, aniso, false, 1, 1),
  };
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

  return {
    map: makeTexture(c, aniso, true, repeat, repeat),
    bump: makeTexture(b, aniso, false, repeat, repeat),
    roughness: makeTexture(r, aniso, false, repeat, repeat),
  };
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

  // Subtle grime gradient near bottom baseboard
  const baseGrad = ctx.createLinearGradient(0, size - 85, 0, size);
  baseGrad.addColorStop(0, 'rgba(65,58,48,0)');
  baseGrad.addColorStop(1, 'rgba(65,58,48,0.34)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, size - 85, size, 85);

  // Hairline plaster cracks
  for (let i = 0; i < 4; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    drawBranchingCrack(ctx, sx, sy, 8, mulberry32(550 + i * 23), 'rgba(72,64,54,0.34)', 1.2);
    drawBranchingCrack(bctx, sx, sy, 8, mulberry32(550 + i * 23), '#303030', 1.8);
  }

  addSpeckleNoise(ctx, size, 7500, rand, 0.09, 2.4);
  addSpeckleNoise(bctx, size, 8500, rand, 0.26, 2.4);

  return {
    map: makeTexture(c, aniso, true, 1, 1),
    bump: makeTexture(b, aniso, false, 1, 1),
    roughness: makeTexture(r, aniso, false, 1, 1),
  };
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

  return {
    map: makeTexture(c, aniso, true, 10, 10),
    bump: makeTexture(b, aniso, false, 10, 10),
    roughness: makeTexture(r, aniso, false, 10, 10),
  };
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

  return {
    map: makeTexture(c, aniso, true, 1, 1),
    bump: makeTexture(b, aniso, false, 1, 1),
    roughness: makeTexture(r, aniso, false, 1, 1),
  };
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

  return {
    map: makeTexture(c, aniso, true, 2, 2),
    bump: makeTexture(b, aniso, false, 2, 2),
    roughness: makeTexture(r, aniso, false, 2, 2),
  };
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

/**
 * Shared cached micro-grain textures for weapon viewmodels (brushed gunmetal & stippled polymer).
 */
let cachedWeaponTex: {
  brushedBump: THREE.CanvasTexture;
  brushedRough: THREE.CanvasTexture;
  polymerBump: THREE.CanvasTexture;
  muzzleStar: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  bulletDecal: THREE.CanvasTexture;
} | null = null;

export function getSharedCombatTextures() {
  if (cachedWeaponTex) return cachedWeaponTex;

  const rand = mulberry32(9911);

  // 1. Brushed anodized gunmetal bump & roughness
  const [mb, mbCtx] = createCanvas(256);
  const [mr, mrCtx] = createCanvas(256);
  mbCtx.fillStyle = '#808080';
  mbCtx.fillRect(0, 0, 256, 256);
  mrCtx.fillStyle = '#585858';
  mrCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 112 + Math.floor(rand() * 34);
    mbCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    mbCtx.fillRect(0, y, 256, 1);
    const rShade = 64 + Math.floor(rand() * 44);
    mrCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    mrCtx.fillRect(0, y, 256, 1);
  }
  // Fine edge wear scratches
  for (let i = 0; i < 40; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    mrCtx.strokeStyle = '#262626';
    mrCtx.lineWidth = 1;
    mrCtx.beginPath();
    mrCtx.moveTo(x, y);
    mrCtx.lineTo(x + 8 + rand() * 22, y + (rand() - 0.5) * 3);
    mrCtx.stroke();
  }
  const brushedBump = makeTexture(mb, 4, false, 2, 2);
  const brushedRough = makeTexture(mr, 4, false, 2, 2);

  // 2. Stippled tactical polymer bump
  const [pb, pbCtx] = createCanvas(256);
  pbCtx.fillStyle = '#7e7e7e';
  pbCtx.fillRect(0, 0, 256, 256);
  addSpeckleNoise(pbCtx, 256, 9000, rand, 0.35, 2.0);
  const polymerBump = makeTexture(pb, 4, false, 3, 3);

  // 3. Multi-ray tactical muzzle flash star sprite
  const [mf, mfCtx] = createCanvas(256);
  mfCtx.clearRect(0, 0, 256, 256);
  const cx = 128;
  const cy = 128;
  // Warm radial core glow
  const coreGrad = mfCtx.createRadialGradient(cx, cy, 4, cx, cy, 110);
  coreGrad.addColorStop(0, 'rgba(255,255,245,1)');
  coreGrad.addColorStop(0.22, 'rgba(255,222,125,0.92)');
  coreGrad.addColorStop(0.55, 'rgba(255,145,36,0.45)');
  coreGrad.addColorStop(1, 'rgba(255,90,0,0)');
  mfCtx.fillStyle = coreGrad;
  mfCtx.fillRect(0, 0, 256, 256);

  // Sharp 6-point tactical compensator flash spikes
  const spikes = 6;
  for (let i = 0; i < spikes; i++) {
    const angle = (i / spikes) * Math.PI * 2 + 0.15;
    mfCtx.save();
    mfCtx.translate(cx, cy);
    mfCtx.rotate(angle);
    const spGrad = mfCtx.createLinearGradient(0, 0, 122, 0);
    spGrad.addColorStop(0, 'rgba(255,255,235,0.98)');
    spGrad.addColorStop(0.4, 'rgba(255,196,78,0.75)');
    spGrad.addColorStop(1, 'rgba(255,110,15,0)');
    mfCtx.fillStyle = spGrad;
    mfCtx.beginPath();
    mfCtx.moveTo(0, -14);
    mfCtx.lineTo(122, 0);
    mfCtx.lineTo(0, 14);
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
    brushedRough,
    polymerBump,
    muzzleStar,
    smokePuff,
    bulletDecal,
  };
  return cachedWeaponTex;
}

export function createProceduralMaterials(maxAnisotropy: number): MaterialBundle {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const textures: THREE.Texture[] = [];
  const register = (set: PbrTextureSet) => {
    textures.push(set.map, set.bump, set.roughness);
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
  const chainLink = generateChainLinkFence(aniso);
  textures.push(chainLink);

  // Keep material.color = 0xffffff whenever albedo map is bound so texture isn't darkened
  const materials: Record<string, THREE.MeshStandardMaterial> = {
    concrete: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: concrete.map,
      bumpMap: concrete.bump,
      bumpScale: 0.055,
      roughnessMap: concrete.roughness,
      roughness: 0.92,
      metalness: 0.05,
    }),
    concrete_ground: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: concreteGround.map,
      bumpMap: concreteGround.bump,
      bumpScale: 0.05,
      roughnessMap: concreteGround.roughness,
      roughness: 0.92,
      metalness: 0.05,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: asphalt.map,
      bumpMap: asphalt.bump,
      bumpScale: 0.06,
      roughnessMap: asphalt.roughness,
      roughness: 0.95,
      metalness: 0.06,
    }),
    container_red: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: contRed.map,
      bumpMap: contRed.bump,
      bumpScale: 0.11,
      roughnessMap: contRed.roughness,
      roughness: 0.72,
      metalness: 0.56,
      envMapIntensity: 1.15,
    }),
    container_blue: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: contBlue.map,
      bumpMap: contBlue.bump,
      bumpScale: 0.11,
      roughnessMap: contBlue.roughness,
      roughness: 0.7,
      metalness: 0.58,
      envMapIntensity: 1.15,
    }),
    container_olive: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: contOlive.map,
      bumpMap: contOlive.bump,
      bumpScale: 0.11,
      roughnessMap: contOlive.roughness,
      roughness: 0.76,
      metalness: 0.48,
      envMapIntensity: 1.05,
    }),
    container_yellow: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: contYellow.map,
      bumpMap: contYellow.bump,
      bumpScale: 0.11,
      roughnessMap: contYellow.roughness,
      roughness: 0.72,
      metalness: 0.52,
      envMapIntensity: 1.1,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: wood.map,
      bumpMap: wood.bump,
      bumpScale: 0.06,
      roughnessMap: wood.roughness,
      roughness: 0.88,
      metalness: 0.04,
    }),
    crate: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: crate.map,
      bumpMap: crate.bump,
      bumpScale: 0.07,
      roughnessMap: crate.roughness,
      roughness: 0.86,
      metalness: 0.06,
    }),
    sandstone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sandstone.map,
      bumpMap: sandstone.bump,
      bumpScale: 0.075,
      roughnessMap: sandstone.roughness,
      roughness: 0.92,
      metalness: 0.03,
    }),
    sandstone_ground: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sandGround.map,
      bumpMap: sandGround.bump,
      bumpScale: 0.065,
      roughnessMap: sandGround.roughness,
      roughness: 0.94,
      metalness: 0.02,
    }),
    stucco: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: stucco.map,
      bumpMap: stucco.bump,
      bumpScale: 0.045,
      roughnessMap: stucco.roughness,
      roughness: 0.9,
      metalness: 0.03,
    }),
    metal: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: metal.map,
      bumpMap: metal.bump,
      bumpScale: 0.06,
      roughnessMap: metal.roughness,
      roughness: 0.65,
      metalness: 0.76,
      envMapIntensity: 1.25,
    }),
    roof: new THREE.MeshStandardMaterial({
      color: 0x353b44,
      bumpMap: concrete.bump,
      bumpScale: 0.045,
      roughness: 0.82,
      metalness: 0.22,
    }),
    foliage: new THREE.MeshStandardMaterial({
      color: 0x365534,
      bumpMap: sandbag.bump,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.02,
    }),
    snow: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: snow.map,
      bumpMap: snow.bump,
      bumpScale: 0.05,
      roughnessMap: snow.roughness,
      roughness: 0.8,
      metalness: 0.04,
    }),
    sandbag: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sandbag.map,
      bumpMap: sandbag.bump,
      bumpScale: 0.08,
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

  return {
    materials,
    textures,
    dispose: () => {
      Object.values(materials).forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
