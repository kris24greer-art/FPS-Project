import * as THREE from 'three';
import {
  DEFAULT_OPERATOR_ID,
  getBotSkinForIndex,
  loadBotSkinTextures,
  loadOperatorTextures,
  sanitizeOperatorId,
} from '../assets/visualRegistry';
import { MapLayoutData } from '../data/maps';
import { BotSkinId, MapBoxCollider, OperatorId, TeamId } from '../types/game';
import {
  createFittedPropInstance,
  createRiggedSoldierInstance,
  loadMapEnvironmentModel,
  loadPropTemplate,
  preloadOperatorSoldierTemplate,
  RiggedSoldierController,
} from './realAssets';
import { createProceduralMaterials, getSharedCombatTextures, MaterialBundle } from './textures';

export interface ZoneVisual {
  id: string;
  ringMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
}

export interface BuiltMapScene {
  group: THREE.Group;
  skyDomeMesh?: THREE.Mesh;
  zoneVisuals: ZoneVisual[];
  dustPoints?: THREE.Points;
  fixtureLights: THREE.PointLight[];
  updateAtmosphere: (dt: number, fogParticles: boolean, dynamicLighting: boolean) => void;
  dispose: () => void;
}

// Deterministic hash PRNG for consistent prop placement per map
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

/**
 * Creates a realistic procedural atmospheric sky dome with Rayleigh/Mie horizon scattering,
 * dual-layer sunlit wispy & cumulus cloud banks, directional solar halo/disc,
 * and distant 360° mountain/city horizon ridge silhouettes blending smoothly into fog.
 */
function buildGradientSkyDome(
  skyHex: string,
  fogHex: string,
  sunHex: string,
  sunDir: THREE.Vector3,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  biome: string = 'industrial',
): THREE.Mesh {
  const zenithColor = new THREE.Color(skyHex).multiplyScalar(0.84);
  const midSkyColor = new THREE.Color(skyHex).lerp(new THREE.Color(fogHex), 0.34);
  const horizonColor = new THREE.Color(fogHex);
  const sunColor = new THREE.Color(sunHex);
  const isUrbanSkyline = biome === 'urban' || biome === 'industrial' || biome === 'coastal' ? 1.0 : 0.0;

  const skyGeo = trackGeo(new THREE.SphereGeometry(290, 36, 22));
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: zenithColor },
        uMidSky: { value: midSkyColor },
        uHorizon: { value: horizonColor },
        uSunColor: { value: sunColor },
        uSunDir: { value: sunDir.clone().normalize() },
        uUrbanSkyline: { value: isUrbanSkyline },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uUrbanSkyline;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = rot * p * 2.04 + vec2(1.7, 9.2);
            a *= 0.48;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          float sunDot = max(dot(dir, uSunDir), 0.0);

          // Rayleigh vertical atmospheric gradient + warm horizon scattering band
          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.22, h));
          col = mix(col, uZenith, smoothstep(0.16, 0.84, h));

          float rayleighHorizon = pow(1.0 - h, 4.2);
          vec3 scatterTint = mix(uHorizon, uSunColor, 0.34);
          col = mix(col, scatterTint, rayleighHorizon * (0.26 + 0.36 * pow(sunDot, 2.5)));

          // Mie atmospheric sun halo & crisp solar disc
          col += uSunColor * pow(sunDot, 6.0) * 0.16;
          col += uSunColor * pow(sunDot, 28.0) * 0.28;
          col += uSunColor * smoothstep(0.9965, 0.9994, sunDot) * 1.15;

          // Dual-layer procedural clouds (high wispy cirrus + mid sunlit cumulus)
          if (dir.y > 0.03) {
            float horizonFade = smoothstep(0.03, 0.20, dir.y) * (1.0 - smoothstep(0.72, 0.97, dir.y));

            // Layer 1: High-altitude wind-streaked cirrus
            vec2 cirrusUv = dir.xz / (dir.y + 0.36) * vec2(1.15, 2.35);
            float cirrusN = fbm(cirrusUv * 1.6 + vec2(2.4, -1.1));
            float cirrusMask = smoothstep(0.56, 0.82, cirrusN) * horizonFade * 0.26;
            vec3 cirrusCol = mix(uHorizon, vec3(0.98, 0.96, 0.92), 0.62);
            col = mix(col, cirrusCol, cirrusMask);

            // Layer 2: Sunlit mid-altitude cumulus banks with directional self-shadowing
            vec2 cumUv = dir.xz / (dir.y + 0.22) * 1.25;
            float baseC = fbm(cumUv * 1.9 + vec2(4.2, 2.7));
            float litSample = fbm((cumUv + uSunDir.xz * 0.08) * 1.9 + vec2(4.2, 2.7));
            float cumMask = smoothstep(0.50, 0.78, baseC) * horizonFade;
            float shade = clamp((baseC - litSample) * 2.8 + 0.58, 0.0, 1.0);
            vec3 cloudShadow = mix(uHorizon * 0.72, uMidSky * 0.82, 0.45);
            vec3 cloudLit = mix(vec3(0.98, 0.95, 0.89), uSunColor, 0.35 + 0.35 * pow(sunDot, 3.0));
            vec3 cumCol = mix(cloudShadow, cloudLit, shade);
            // Silver lining near sun
            cumCol += uSunColor * pow(sunDot, 10.0) * (1.0 - shade) * 0.32;
            col = mix(col, cumCol, cumMask * 0.56);
          }

          // Distant 360-degree horizon mountain ridge & optional urban skyline silhouettes
          if (dir.y > -0.04 && dir.y < 0.16) {
            float ang = atan(dir.z, dir.x);
            float ridgeFar = 0.028 + 0.042 * noise(vec2(ang * 3.4 + 1.2, 0.5))
                           + 0.020 * noise(vec2(ang * 8.6, 2.1));
            float ridgeNear = 0.012 + 0.024 * noise(vec2(ang * 5.2 + 7.1, 3.3))
                            + 0.011 * noise(vec2(ang * 14.0, 4.7));

            // Stepped distant city towers / industrial stacks for urban & coastal biomes
            float blockBucket = floor((ang + 3.14159) * 22.0);
            float bHash = hash(vec2(blockBucket, 9.4));
            float cityStep = step(0.52, bHash) * (0.014 + 0.034 * fract(bHash * 17.3));
            float ridgeHeightFar = mix(ridgeFar, max(ridgeFar * 0.55, cityStep + 0.012), uUrbanSkyline);
            float ridgeHeightNear = mix(ridgeNear, max(ridgeNear * 0.55, cityStep * 0.65 + 0.008), uUrbanSkyline);

            float farMask = 1.0 - smoothstep(ridgeHeightFar - 0.004, ridgeHeightFar + 0.004, dir.y);
            float nearMask = 1.0 - smoothstep(ridgeHeightNear - 0.003, ridgeHeightNear + 0.003, dir.y);

            vec3 farCol = mix(uHorizon * 0.78, uMidSky * 0.65, 0.28);
            vec3 nearCol = mix(uHorizon * 0.58, uHorizon * 0.72, 0.35);
            // Blend bottom edge gently into horizon haze so it never leaves a harsh seam
            float mistBlend = smoothstep(-0.01, 0.045, dir.y);
            col = mix(col, mix(uHorizon, farCol, mistBlend), farMask * 0.72);
            col = mix(col, mix(uHorizon, nearCol, mistBlend), nearMask * 0.85);
          }

          // Ground hemisphere blends smoothly into horizon fog
          if (dir.y < 0.0) {
            col = mix(uHorizon, uHorizon * 0.62, clamp(-dir.y * 4.2, 0.0, 1.0));
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Builds a true trapezoidal Concrete Jersey Barrier via ExtrudeGeometry (never a bare cube).
 */
function buildJerseyBarrier(
  box: MapBoxCollider,
  concreteMat: THREE.Material,
  reflectorMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  enableShadows: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(box.x, box.y, box.z);

  const alongX = box.w >= box.d;
  const length = alongX ? box.w : box.d;
  const width = alongX ? box.d : box.w;
  const height = box.h;

  // Classic New Jersey barrier cross-section (wide flared base, angled waist, narrow beveled top)
  const hw = width * 0.5;
  const topW = Math.min(hw * 0.38, 0.16);
  const waistW = hw * 0.58;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height * 0.14);
  shape.lineTo(waistW, height * 0.32);
  shape.lineTo(topW, height);
  shape.lineTo(-topW, height);
  shape.lineTo(-waistW, height * 0.32);
  shape.lineTo(-hw, height * 0.14);
  shape.closePath();

  const geo = trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.2, length - 0.04),
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    }),
  );
  geo.translate(0, 0, -(length - 0.04) * 0.5);
  if (alongX) {
    geo.rotateY(Math.PI / 2);
  }

  const mesh = new THREE.Mesh(geo, concreteMat);
  mesh.castShadow = enableShadows;
  mesh.receiveShadow = enableShadows;
  g.add(mesh);

  // Reflective amber highway markers mounted along crest
  const markerGeo = trackGeo(new THREE.BoxGeometry(alongX ? 0.24 : 0.06, 0.08, alongX ? 0.06 : 0.24));
  const markerOffsets = length > 2.4 ? [-length * 0.32, length * 0.32] : [0];
  for (const off of markerOffsets) {
    const m = new THREE.Mesh(markerGeo, reflectorMat);
    m.position.set(alongX ? off : 0, height + 0.03, alongX ? 0 : off);
    g.add(m);
  }

  return g;
}

/**
 * Constructs a richly detailed 3D tactical map from a MapLayoutData definition:
 * - Procedural atmospheric gradient sky dome & horizon-matched fog
 * - High-res PBR textured ground + extended outer terrain apron + lane markings + curbs
 * - Detailed shipping containers (corrugated ribs, corner castings, double doors, locking rods, forklift pockets)
 * - Architectural buildings (baseboards, parapets, cornices, recessed glass windows with sills, AC units)
 * - Trapezoidal concrete Jersey barriers, palletized crates, sandbag stacks, oil drums, chain-link fences, cables & debris
 */
export function buildMap3D(
  layout: MapLayoutData,
  maxAnisotropy: number,
  enableShadows: boolean,
  dynamicLighting = true,
  fogParticles = true,
): BuiltMapScene {
  const group = new THREE.Group();
  const matBundle: MaterialBundle = createProceduralMaterials(maxAnisotropy);
  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];
  const rand = mulberry32(layout.preset.seed * 131 + 7);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    extraMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    extraTextures.push(t);
    return t;
  };

  const { preset, colliders, zones, landmarks } = layout;
  const spanX = preset.bounds.maxX - preset.bounds.minX;
  const spanZ = preset.bounds.maxZ - preset.bounds.minZ;

  // Shared architectural accent materials
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22262e,
      roughness: 0.44,
      metalness: 0.72,
      envMapIntensity: 1.25,
    }),
  );
  const galvSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b95a3,
      roughness: 0.32,
      metalness: 0.85,
      envMapIntensity: 1.4,
    }),
  );
  const darkRecessMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x101318,
      roughness: 0.92,
      metalness: 0.1,
    }),
  );
  const sillConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9fa5ac,
      roughness: 0.86,
      metalness: 0.05,
    }),
  );
  const reflectorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.5,
      roughness: 0.22,
      metalness: 0.4,
    }),
  );
  const accentTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(preset.accentColor),
      roughness: 0.44,
      metalness: 0.58,
      envMapIntensity: 1.15,
    }),
  );

  // 0. Atmospheric Gradient Sky Dome (outdoor maps — automatically hidden once real photographic HDRI loads)
  let skyDomeMesh: THREE.Mesh | undefined;
  if (preset.biome !== 'warehouse') {
    skyDomeMesh = buildGradientSkyDome(
      preset.skyColor,
      preset.fogColor,
      preset.sunColor,
      new THREE.Vector3(28, 36, 22),
      trackGeo,
      trackMat,
      preset.biome,
    );
    group.add(skyDomeMesh);
  }

  // Soft Ground Contact Ambient Occlusion (AO) texture grounded under every cover piece & structure
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 128;
  aoCanvas.height = 128;
  const aoCtx = aoCanvas.getContext('2d');
  if (aoCtx) {
    aoCtx.clearRect(0, 0, 128, 128);
    // Soft feathered dark contact shadow rectangle
    for (let ring = 24; ring >= 0; ring -= 3) {
      const alpha = 0.042 * (1 - ring / 26);
      aoCtx.fillStyle = `rgba(4,6,10,${alpha.toFixed(3)})`;
      aoCtx.fillRect(ring, ring, 128 - ring * 2, 128 - ring * 2);
    }
  }
  const aoTex = trackTex(new THREE.CanvasTexture(aoCanvas));
  aoTex.needsUpdate = true;
  const contactAoMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const contactAoGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  contactAoGeo.rotateX(-Math.PI / 2);

  const addContactAoSkirt = (x: number, z: number, w: number, d: number, pad = 0.72) => {
    const skirt = new THREE.Mesh(contactAoGeo, contactAoMat);
    skirt.position.set(x, 0.011, z);
    skirt.scale.set(w + pad, 1, d + pad);
    group.add(skirt);
  };

  // 1. Extended outer apron ground so outdoor maps blend smoothly into horizon haze
  const outerGroundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(preset.hemiGround).lerp(new THREE.Color(preset.fogColor), 0.25),
      roughness: 0.96,
      metalness: 0.02,
    }),
  );
  const outerGround = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(380, 380)), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.05;
  outerGround.receiveShadow = enableShadows;
  group.add(outerGround);

  // 2. Playable arena ground slab (offset +0.05 above apron to prevent Z-fighting)
  const groundMatKey =
    preset.groundMaterial === 'sandstone'
      ? 'sandstone_ground'
      : preset.groundMaterial === 'snow'
      ? 'snow'
      : preset.groundMaterial === 'concrete'
      ? 'concrete_ground'
      : preset.groundMaterial === 'metal'
      ? 'metal'
      : 'asphalt';

  const arenaGround = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(spanX + 4, spanZ + 4)),
    matBundle.materials[groundMatKey] ?? matBundle.materials.asphalt,
  );
  arenaGround.rotation.x = -Math.PI / 2;
  arenaGround.position.y = 0;
  arenaGround.receiveShadow = enableShadows;
  group.add(arenaGround);

  // Ground road curbs, faded tactical lane markings & storm drain grates
  const stripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc99c3c,
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const dashGeo = trackGeo(new THREE.PlaneGeometry(0.22, 2.2));
  for (const laneX of [-spanX * 0.26, spanX * 0.26]) {
    for (let z = -spanZ * 0.36; z <= spanZ * 0.36; z += 4.2) {
      const dash = new THREE.Mesh(dashGeo, stripeMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(laneX, 0.018, z);
      group.add(dash);
    }
  }

  // Ground Perimeter Concrete Curbs
  const curbH = 0.16;
  const curbW = 0.35;
  const curbNSGeo = trackGeo(new THREE.BoxGeometry(spanX + 2, curbH, curbW));
  const curbEWGeo = trackGeo(new THREE.BoxGeometry(curbW, curbH, spanZ + 2));
  for (const sz of [-1, 1]) {
    const curb = new THREE.Mesh(curbNSGeo, sillConcreteMat);
    curb.position.set(0, curbH * 0.5, sz * (spanZ * 0.5 + 0.1));
    curb.receiveShadow = enableShadows;
    group.add(curb);
  }
  for (const sx of [-1, 1]) {
    const curb = new THREE.Mesh(curbEWGeo, sillConcreteMat);
    curb.position.set(sx * (spanX * 0.5 + 0.1), curbH * 0.5, 0);
    curb.receiveShadow = enableShadows;
    group.add(curb);
  }

  // Storm drain grates embedded on ground lanes
  const grateGeo = trackGeo(new THREE.BoxGeometry(0.9, 0.025, 0.9));
  for (const gx of [-spanX * 0.18, spanX * 0.18]) {
    for (const gz of [-spanZ * 0.18, spanZ * 0.18]) {
      const grate = new THREE.Mesh(grateGeo, darkSteelMat);
      grate.position.set(gx, 0.012, gz);
      group.add(grate);
    }
  }

  // Puddle-wet cracked asphalt reflective patches for Ironbox ("Shipment") coastal shipping yard
  if (preset.id === 'ironbox') {
    const puddleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161e28,
        roughness: 0.06,
        metalness: 0.25,
        envMapIntensity: 2.35,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    const puddleSpecs = [
      { x: 0.0, z: 0.0, rx: 2.4, rz: 1.85, rot: 0.35 },
      { x: -6.1, z: -6.1, rx: 1.7, rz: 1.3, rot: -0.4 },
      { x: 6.1, z: 6.1, rx: 1.9, rz: 1.4, rot: 0.55 },
      { x: -6.1, z: 6.1, rx: 1.6, rz: 1.25, rot: 0.2 },
      { x: 6.1, z: -6.1, rx: 1.8, rz: 1.35, rot: -0.25 },
      { x: -11.5, z: -1.8, rx: 1.5, rz: 2.1, rot: 0.15 },
      { x: 11.5, z: 1.8, rx: 1.5, rz: 2.0, rot: -0.3 },
      { x: 0.0, z: -9.5, rx: 2.1, rz: 1.2, rot: 0.08 },
      { x: 0.0, z: 9.5, rx: 2.0, rz: 1.25, rot: -0.12 },
    ];
    const puddleGeo = trackGeo(new THREE.CircleGeometry(1, 20));
    for (const p of puddleSpecs) {
      const puddle = new THREE.Mesh(puddleGeo, puddleMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.rotation.z = p.rot;
      puddle.scale.set(p.rx, p.rz, 1);
      puddle.position.set(p.x, 0.014, p.z);
      puddle.receiveShadow = enableShadows;
      group.add(puddle);
    }
  }

  // Collect container rib transforms so ALL shipping container 3D steel ribs render in ONE InstancedMesh!
  const containerRibTransforms: { x: number; y: number; z: number; sx: number; sy: number; sz: number; color: number }[] = [];
  const barrierSlots: { box: MapBoxCollider; fallback: THREE.Object3D }[] = [];
  const crateSlots: { box: MapBoxCollider; fallback: THREE.Object3D }[] = [];

  // 3. Build Detailed Composite Structures from Colliders (Zero Bare Primitives)
  for (const box of colliders) {
    // Ground contact AO skirt under every ground-anchored structure/cover piece
    if (box.y < 0.15 && box.h >= 0.7 && box.w < spanX * 0.85 && box.d < spanZ * 0.85) {
      addContactAoSkirt(box.x, box.z, box.w, box.d, box.h > 2.2 ? 1.15 : 0.65);
    }

    // Low/narrow concrete barriers -> true Trapezoidal Jersey Barriers (upgraded to scanned GLB!)
    const isJerseyBarrier =
      box.material === 'concrete' &&
      box.y < 0.2 &&
      box.h >= 0.8 &&
      box.h <= 1.55 &&
      Math.min(box.w, box.d) <= 1.65 &&
      Math.max(box.w, box.d) <= 10;

    if (isJerseyBarrier) {
      const jb = buildJerseyBarrier(box, matBundle.materials.concrete, reflectorMat, trackGeo, enableShadows);
      group.add(jb);
      barrierSlots.push({ box, fallback: jb });
      continue;
    }

    // Shipping Containers -> full composite steel container with corner castings, locking bars, forklift pockets & 3D ribs
    if (box.material.startsWith('container_') && box.h >= 2.2) {
      buildDetailedContainer(
        group,
        box,
        matBundle.materials[box.material] ?? matBundle.materials.container_red,
        darkSteelMat,
        galvSteelMat,
        darkRecessMat,
        trackGeo,
        enableShadows,
        containerRibTransforms,
      );
      continue;
    }

    // Wooden Crates -> palletized crate (upgraded to scanned military crate GLB!)
    if (box.material === 'crate') {
      const crateFallback = new THREE.Group();
      buildDetailedCrate(
        crateFallback,
        box,
        matBundle.materials.crate,
        matBundle.materials.wood,
        darkSteelMat,
        trackGeo,
        enableShadows,
      );
      group.add(crateFallback);
      crateSlots.push({ box, fallback: crateFallback });
      continue;
    }

    // Base mesh for buildings, perimeter walls, arches, pillars, wooden fences
    const mat = matBundle.materials[box.material] ?? matBundle.materials.concrete;
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w, box.h, box.d)), mat);
    mesh.position.set(box.x, box.y + box.h * 0.5, box.z);
    mesh.castShadow = enableShadows && (box.castShadow ?? true);
    mesh.receiveShadow = enableShadows;
    group.add(mesh);

    // Rich Architectural Dressing for Buildings, Tall Masonry, Perimeter & Cover Walls (zero plain walls)
    if (
      (box.material === 'stucco' || box.material === 'sandstone' || box.material === 'concrete') &&
      box.h >= 3.4 &&
      Math.max(box.w, box.d) >= 4.5 &&
      Math.min(box.w, box.d) >= 2.2
    ) {
      addBuildingArchitecture(
        group,
        box,
        darkSteelMat,
        galvSteelMat,
        sillConcreteMat,
        darkRecessMat,
        matBundle.materials.glass,
        matBundle.materials.hazard_stripe,
        preset.biome,
        trackGeo,
        enableShadows,
      );
    } else if (box.material === 'wood' && box.h >= 1.6 && Math.min(box.w, box.d) <= 1.0) {
      // Wooden fence posts & top cap rail
      addWoodenFenceDetail(group, box, darkSteelMat, matBundle.materials.wood, trackGeo);
    } else if (
      (box.material === 'concrete' || box.material === 'stucco' || box.material === 'sandstone') &&
      box.h >= 1.8 &&
      Math.min(box.w, box.d) <= 1.4
    ) {
      // Perimeter & dividing wall coping cap, foundation plinth, vents, conduit & hazard bands
      addPerimeterWallDetail(
        group,
        box,
        sillConcreteMat,
        darkSteelMat,
        galvSteelMat,
        darkRecessMat,
        matBundle.materials.hazard_stripe,
        preset.biome,
        trackGeo,
      );
    } else if (box.material === 'metal' && box.h >= 2.0) {
      // Steel frame flanges & cross-brace collar on industrial beams/pillars
      const flangeTop = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(box.w + 0.14, 0.14, box.d + 0.14)),
        darkSteelMat,
      );
      flangeTop.position.set(box.x, box.y + box.h - 0.07, box.z);
      group.add(flangeTop);
      const flangeMid = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(box.w + 0.12, 0.1, box.d + 0.12)),
        galvSteelMat,
      );
      flangeMid.position.set(box.x, box.y + box.h * 0.5, box.z);
      group.add(flangeMid);
      const flangeBot = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(box.w + 0.16, 0.16, box.d + 0.16)),
        darkSteelMat,
      );
      flangeBot.position.set(box.x, box.y + 0.08, box.z);
      group.add(flangeBot);
    } else if (
      (box.material === 'concrete' || box.material === 'stucco' || box.material === 'sandstone') &&
      box.h >= 1.0 &&
      Math.max(box.w, box.d) >= 1.6
    ) {
      // Medium/low cover wall coping cap & base skirting plinth so no wall block looks bare
      const plinth = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(box.w + 0.14, 0.22, box.d + 0.14)),
        sillConcreteMat,
      );
      plinth.position.set(box.x, box.y + 0.11, box.z);
      group.add(plinth);
      const cap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(box.w + 0.12, 0.12, box.d + 0.12)),
        sillConcreteMat,
      );
      cap.position.set(box.x, box.y + box.h + 0.05, box.z);
      group.add(cap);
    }
  }

  // Instantiate all 3D corrugated steel ribs across shipping containers in ONE draw call!
  if (containerRibTransforms.length > 0) {
    const ribGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const ribMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.56,
        metalness: 0.58,
        envMapIntensity: 1.15,
      }),
    );
    const ribInst = new THREE.InstancedMesh(ribGeo, ribMat, containerRibTransforms.length);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < containerRibTransforms.length; i++) {
      const r = containerRibTransforms[i];
      dummy.position.set(r.x, r.y, r.z);
      dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix();
      ribInst.setMatrixAt(i, dummy.matrix);
      col.setHex(r.color);
      ribInst.setColorAt(i, col);
    }
    ribInst.instanceMatrix.needsUpdate = true;
    if (ribInst.instanceColor) ribInst.instanceColor.needsUpdate = true;
    ribInst.computeBoundingSphere();
    group.add(ribInst);
  }

  // 4. Tactical Micro-Props Dressing (Sandbag Stacks, Oil Drums, Pallets, Cable Reels, Debris, Perimeter Chain-Link Fence)
  addTacticalMicroProps(
    group,
    layout,
    matBundle.materials,
    darkSteelMat,
    galvSteelMat,
    sillConcreteMat,
    trackGeo,
    trackMat,
    enableShadows,
    rand,
  );

  // 4b. Lightweight Instanced Biome Ground Dressing (Grass Tufts, Wall-Base Moss, Rocks/Pebbles & Subtle Wildflowers)
  addBiomeGroundDressing(
    group,
    layout,
    trackGeo,
    trackMat,
    rand,
  );

  // 5. Indoor Warehouse Roof Ceiling, Steel I-Beam Trusses & Overhead Industrial Light Fixtures
  if (preset.biome === 'warehouse') {
    const roofMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(spanX + 4, spanZ + 4)),
      matBundle.materials.roof,
    );
    roofMesh.rotation.x = Math.PI / 2;
    roofMesh.position.y = 9.5;
    group.add(roofMesh);

    const lampMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf4f8ff }));
    for (let z = -14; z <= 14; z += 14) {
      // Overhead steel ceiling truss spanning warehouse
      const truss = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanX + 2, 0.36, 0.28)), darkSteelMat);
      truss.position.set(0, 9.28, z);
      group.add(truss);

      for (let x = -16; x <= 16; x += 16) {
        const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.22, 0.85)), darkSteelMat);
        housing.position.set(x, 9.25, z);
        group.add(housing);
        const fixture = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.0, 0.08, 0.62)), lampMat);
        fixture.position.set(x, 9.12, z);
        group.add(fixture);
      }
    }
  } else {
    // Outdoor perimeter floodlight poles + sagging overhead power cables!
    addOutdoorLightPolesAndCables(group, spanX, spanZ, darkSteelMat, galvSteelMat, trackGeo, trackMat);
  }

  // 6. Tall Silhouette Landmarks & Outer Scenic Perimeter
  for (const lm of landmarks) {
    buildLandmark(group, lm, matBundle.materials, darkSteelMat, accentTrimMat, galvSteelMat, trackGeo, enableShadows);
  }

  // Bespoke AAA Set-Pieces for Canyon Killhouse (Red-Rock Canyon Cliffs, Rooftop Helicopter, Overhead Catwalks, Wrecked Vehicles, Bullseyes)
  if (preset.id === 'canyon_killhouse') {
    buildCanyonKillhouseSetPieces(
      group,
      matBundle.materials,
      darkSteelMat,
      galvSteelMat,
      trackGeo,
      trackMat,
      trackTex,
      enableShadows,
      rand,
    );
  }

  // Distant multi-tiered skyline silhouettes blending into horizon fog (skip on canyon_killhouse which has red-rock cliffs)
  if (preset.biome !== 'warehouse' && preset.id !== 'canyon_killhouse') {
    const bgBuildingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(preset.fogColor).multiplyScalar(0.74),
        roughness: 0.92,
        metalness: 0.08,
      }),
    );
    const ringRadius = Math.max(spanX, spanZ) * 0.88 + 28;
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + 0.15;
      const dist = ringRadius + (i % 3) * 16;
      const bw = 11 + (i % 4) * 5;
      const bh = 9 + (i % 5) * 6;
      const bd = 10 + ((i + 1) % 3) * 6;
      const px = Math.cos(angle) * dist;
      const pz = Math.sin(angle) * dist;
      const bgMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, bh, bd)), bgBuildingMat);
      bgMesh.position.set(px, bh * 0.5 - 0.1, pz);
      bgMesh.rotation.y = angle;
      group.add(bgMesh);
      // Stepped roof penthouse silhouette
      if (i % 2 === 0) {
        const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw * 0.55, bh * 0.25, bd * 0.55)), bgBuildingMat);
        cap.position.set(px, bh + bh * 0.12, pz);
        cap.rotation.y = angle;
        group.add(cap);
      }
    }
  }

  // 7. Objective Zone Rings (Domination A/B/C, Hardpoint HP1-3, S&D Sites)
  const zoneVisuals: ZoneVisual[] = [];
  for (const z of zones) {
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ringGeo = trackGeo(new THREE.RingGeometry(z.radius - 0.25, z.radius, 36));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, mat);
    ringMesh.position.set(z.x, 0.04, z.z);
    ringMesh.visible = false;
    group.add(ringMesh);

    const beaconGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 4.5, 10));
    const beaconMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    beaconMesh.position.set(z.x, 2.25, z.z);
    beaconMesh.visible = false;
    group.add(beaconMesh);

    zoneVisuals.push({ id: z.id, ringMesh, beaconMesh, material: mat });
  }

  // 8. Strategic Biome-Matched Dynamic Fixture PointLights + Emissive Light Housings (4-6 per map)
  const fixtureResult = buildBiomeFixtureLights(
    group,
    layout,
    darkSteelMat,
    galvSteelMat,
    trackGeo,
    trackMat,
    dynamicLighting,
  );

  // 9. Biome-Tuned Atmospheric Dust Motes / Snow Flurries / Ash Particles (THREE.Points)
  const atmosphereResult = buildAtmosphericParticles(
    layout,
    trackGeo,
    trackMat,
    trackTex,
    rand,
    fogParticles,
  );
  group.add(atmosphereResult.dustPoints);

  // 10. Async CC0 Photogrammetry 3D Prop Swaps & Battlefield Dressing (zero layout shift, safe on fast map switch)
  let disposed = false;
  const realPropsGroup = new THREE.Group();
  group.add(realPropsGroup);

  if (typeof window !== 'undefined') {
    // Replace procedural Jersey barriers with real scanned concrete_road_barrier.glb
    if (barrierSlots.length > 0) {
      void loadPropTemplate('concrete_road_barrier').then((tpl) => {
        if (disposed || !tpl) return;
        for (const slot of barrierSlots) {
          const { box, fallback } = slot;
          const alongX = box.w >= box.d;
          const len = alongX ? box.w : box.d;
          const thick = alongX ? box.d : box.w;
          const inst = createFittedPropInstance(tpl, len, box.h, thick, enableShadows, false);
          inst.position.set(box.x, box.y, box.z);
          if (!alongX) inst.rotation.y = Math.PI / 2;
          realPropsGroup.add(inst);
          fallback.visible = false;
        }
      });
    }

    // Replace procedural wooden crates with real scanned wooden_military_crate.glb
    if (crateSlots.length > 0) {
      void loadPropTemplate('wooden_military_crate').then((tpl) => {
        if (disposed || !tpl) return;
        for (const slot of crateSlots) {
          const { box, fallback } = slot;
          const inst = createFittedPropInstance(tpl, box.w, box.h, box.d, enableShadows, false);
          inst.position.set(box.x, box.y, box.z);
          realPropsGroup.add(inst);
          fallback.visible = false;
        }
      });
    }

    // Scatter authentic scanned tactical props (oil drums, ammo boxes, generators, tires) cleanly around cover corners
    const propAnchors: { x: number; z: number; yaw: number; idx: number }[] = [];
    for (let i = 0; i < colliders.length && propAnchors.length < 12; i++) {
      const c = colliders[i];
      if (c.y > 0.1 || c.h < 2.2) continue;
      if (Math.abs(c.x) > preset.bounds.maxX - 1.8 || Math.abs(c.z) > preset.bounds.maxZ - 1.8) continue;
      const sx = c.x >= 0 ? -1 : 1;
      const sz = c.z >= 0 ? -1 : 1;
      const px = c.x + sx * (c.w * 0.5 + 0.65);
      const pz = c.z - sz * (c.d * 0.5 - 0.8);
      if (Math.abs(px) > preset.bounds.maxX - 2.2 || Math.abs(pz) > preset.bounds.maxZ - 2.2) continue;
      propAnchors.push({ x: px, z: pz, yaw: (i * 1.13) % (Math.PI * 2), idx: propAnchors.length });
    }

    if (propAnchors.length > 0) {
      void Promise.all([
        loadPropTemplate('barrel_03'),
        loadPropTemplate('ammo_box'),
        loadPropTemplate('portable_generator'),
        loadPropTemplate('old_tyre'),
      ]).then(([barrelTpl, ammoTpl, genTpl, tyreTpl]) => {
        if (disposed) return;
        for (const a of propAnchors) {
          const pick = a.idx % 4;
          if (pick === 0 && barrelTpl) {
            const b1 = createFittedPropInstance(barrelTpl, 0.65, 0.96, 0.65, enableShadows, true);
            b1.position.set(a.x, 0, a.z);
            b1.rotation.y = a.yaw;
            realPropsGroup.add(b1);
          } else if (pick === 1 && ammoTpl) {
            const am = createFittedPropInstance(ammoTpl, 0.72, 0.42, 0.44, enableShadows, true);
            am.position.set(a.x, 0, a.z);
            am.rotation.y = a.yaw;
            realPropsGroup.add(am);
          } else if (pick === 2 && genTpl) {
            const gen = createFittedPropInstance(genTpl, 0.95, 0.76, 0.68, enableShadows, true);
            gen.position.set(a.x, 0, a.z);
            gen.rotation.y = a.yaw;
            realPropsGroup.add(gen);
          } else if (tyreTpl) {
            const ty = createFittedPropInstance(tyreTpl, 0.78, 0.34, 0.78, enableShadows, true);
            ty.position.set(a.x, 0, a.z);
            ty.rotation.y = a.yaw;
            realPropsGroup.add(ty);
          }
        }
      });
    }

    // Asynchronously mount full 3D environment GLB (UE5 Test map & Resoforge Arena render all exported meshes; Canyon Killhouse keeps scenic cliffs/floor)
    const isFullGlbMap = preset.id === 'test_map' || preset.id === 'resoforge_tdm';
    void loadMapEnvironmentModel(preset.id, isFullGlbMap ? enableShadows : false).then((envGroup) => {
      if (disposed || !envGroup) return;
      if (isFullGlbMap) {
        envGroup.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const n = obj.name || '';
            if (n === 'Brush0') {
              obj.visible = false;
              return;
            }
            obj.visible = true;
            obj.receiveShadow = enableShadows;
            obj.castShadow = enableShadows && !n.includes('Floor') && !n.includes('Plane');
          }
        });
        // Lift exported map floor slightly (+0.025m) so it renders cleanly over the fallback ground plane without z-fighting
        envGroup.position.y = 0.025;
      } else {
        envGroup.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const n = obj.name || '';
            const isScenic = n.startsWith('RedRockCliff') || n.startsWith('CanyonFloor');
            obj.castShadow = false;
            if (!isScenic) {
              obj.visible = false;
            } else if (n.startsWith('CanyonFloor')) {
              // Sit slightly below flat playable floor so outer sculpted canyon hills rise seamlessly with zero z-fighting
              obj.position.y -= 0.08;
            }
          }
        });
      }
      envGroup.name = `BlenderEnv_${preset.id}`;
      group.add(envGroup);
    });
  }

  let atmosphereClock = 0;
  const updateAtmosphere = (dt: number, showFogParticles: boolean, useDynamicLighting: boolean) => {
    atmosphereClock += dt;
    atmosphereResult.step(dt, atmosphereClock, showFogParticles);
    fixtureResult.updateLights(atmosphereClock, useDynamicLighting);
  };

  return {
    group,
    skyDomeMesh,
    zoneVisuals,
    dustPoints: atmosphereResult.dustPoints,
    fixtureLights: fixtureResult.fixtureLights,
    updateAtmosphere,
    dispose: () => {
      disposed = true;
      geometries.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
      extraTextures.forEach((t) => t.dispose());
      matBundle.dispose();
    },
  };
}

/**
 * Detailed Shipping Container: recessed steel core, heavy ISO corner castings, top/bottom channel rails,
 * forklift pockets, recessed double cargo doors with 4 vertical galvanized locking rods, and queued 3D steel ribs.
 */
function buildDetailedContainer(
  group: THREE.Group,
  box: MapBoxCollider,
  containerMat: THREE.Material,
  darkSteelMat: THREE.Material,
  galvSteelMat: THREE.Material,
  darkRecessMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  enableShadows: boolean,
  ribQueue: { x: number; y: number; z: number; sx: number; sy: number; sz: number; color: number }[],
) {
  // Slightly inset main hull so corner posts & structural frame rails step proudly outward
  const hullW = Math.max(0.4, box.w - 0.12);
  const hullH = Math.max(0.4, box.h - 0.12);
  const hullD = Math.max(0.4, box.d - 0.12);
  const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(hullW, hullH, hullD)), containerMat);
  hull.position.set(box.x, box.y + box.h * 0.5, box.z);
  hull.castShadow = enableShadows;
  hull.receiveShadow = enableShadows;
  group.add(hull);

  // 4 Heavy Vertical Corner Posts + 8 ISO Corner Castings
  const postGeo = trackGeo(new THREE.BoxGeometry(0.18, box.h, 0.18));
  const castGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.24));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = box.x + sx * (box.w * 0.5 - 0.08);
      const pz = box.z + sz * (box.d * 0.5 - 0.08);
      const post = new THREE.Mesh(postGeo, darkSteelMat);
      post.position.set(px, box.y + box.h * 0.5, pz);
      group.add(post);

      for (const cy of [box.y + 0.12, box.y + box.h - 0.12]) {
        const cast = new THREE.Mesh(castGeo, darkSteelMat);
        cast.position.set(px, cy, pz);
        group.add(cast);
      }
    }
  }

  // Top & Bottom Perimeter Steel Channel Beams + Painted Corrugated Roof Panel
  const topBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.04, 0.16, box.d + 0.04)), darkSteelMat);
  topBeam.position.set(box.x, box.y + box.h - 0.07, box.z);
  group.add(topBeam);

  const roofPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(Math.max(0.3, box.w - 0.22), 0.04, Math.max(0.3, box.d - 0.22))),
    containerMat,
  );
  roofPanel.position.set(box.x, box.y + box.h + 0.015, box.z);
  roofPanel.receiveShadow = enableShadows;
  group.add(roofPanel);

  const botBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.04, 0.22, box.d + 0.04)), darkSteelMat);
  botBeam.position.set(box.x, box.y + 0.11, box.z);
  group.add(botBeam);

  // Determine long side vs short door side
  const alongX = box.w >= box.d;
  const longLen = alongX ? box.w : box.d;
  const shortLen = alongX ? box.d : box.w;

  // Color tint for instanced 3D corrugated ribs matching container paint
  const ribColor =
    box.material === 'container_red'
      ? 0x8a3228
      : box.material === 'container_blue'
      ? 0x2a547a
      : box.material === 'container_olive'
      ? 0x4b5c3e
      : 0xb6862e;

  // Queue real 3D vertical ribs along both long faces (batched into 1 InstancedMesh!)
  const ribStep = 0.52;
  const usableLen = longLen - 0.8;
  const count = Math.max(2, Math.floor(usableLen / ribStep));
  for (const side of [-1, 1]) {
    for (let i = 0; i <= count; i++) {
      const offset = -usableLen * 0.5 + (i / count) * usableLen;
      if (alongX) {
        ribQueue.push({
          x: box.x + offset,
          y: box.y + box.h * 0.5,
          z: box.z + side * (box.d * 0.5 - 0.025),
          sx: 0.16,
          sy: box.h - 0.42,
          sz: 0.08,
          color: ribColor,
        });
      } else {
        ribQueue.push({
          x: box.x + side * (box.w * 0.5 - 0.025),
          y: box.y + box.h * 0.5,
          z: box.z + offset,
          sx: 0.08,
          sy: box.h - 0.42,
          sz: 0.16,
          color: ribColor,
        });
      }
    }

    // Forklift Pocket Recessed Slots in Bottom Rail on both long sides
    const pocketGeo = trackGeo(new THREE.BoxGeometry(alongX ? 0.52 : 0.08, 0.14, alongX ? 0.08 : 0.52));
    for (const fOff of [-longLen * 0.18, longLen * 0.18]) {
      const pocket = new THREE.Mesh(pocketGeo, darkRecessMat);
      pocket.position.set(
        alongX ? box.x + fOff : box.x + side * (box.w * 0.5 + 0.01),
        box.y + 0.11,
        alongX ? box.z + side * (box.d * 0.5 + 0.01) : box.z + fOff,
      );
      group.add(pocket);
    }
  }

  // Recessed Double Cargo Doors with 4 Vertical Galvanized Locking Bars on Short Ends
  const rodGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, box.h - 0.34, 8));
  const seamGeo = trackGeo(new THREE.BoxGeometry(alongX ? 0.05 : 0.06, box.h - 0.3, alongX ? 0.06 : 0.05));
  for (const endSign of [-1, 1]) {
    // Center vertical door split rubber gasket seam
    const seam = new THREE.Mesh(seamGeo, darkRecessMat);
    seam.position.set(
      alongX ? box.x + endSign * (box.w * 0.5 - 0.03) : box.x,
      box.y + box.h * 0.5,
      alongX ? box.z : box.z + endSign * (box.d * 0.5 - 0.03),
    );
    group.add(seam);

    // 4 vertical locking cam rods (2 per door leaf)
    for (const rFrac of [-0.32, -0.14, 0.14, 0.32]) {
      const rod = new THREE.Mesh(rodGeo, galvSteelMat);
      rod.position.set(
        alongX ? box.x + endSign * (box.w * 0.5 + 0.01) : box.x + rFrac * shortLen,
        box.y + box.h * 0.5,
        alongX ? box.z + rFrac * shortLen : box.z + endSign * (box.d * 0.5 + 0.01),
      );
      group.add(rod);
    }
  }
}

/**
 * Detailed Palletized Military Crate: timber base pallet with runner skids, framed crate body & steel corner straps.
 */
function buildDetailedCrate(
  group: THREE.Group,
  box: MapBoxCollider,
  crateMat: THREE.Material,
  woodMat: THREE.Material,
  darkSteelMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  enableShadows: boolean,
) {
  const palletH = Math.min(0.16, box.h * 0.18);
  const bodyH = box.h - palletH;

  // Slatted Wooden Base Pallet (3 runner skids + deck slab)
  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.08, 0.045, box.d + 0.08)), woodMat);
  deck.position.set(box.x, box.y + palletH - 0.022, box.z);
  group.add(deck);

  const skidGeo = trackGeo(new THREE.BoxGeometry(0.12, palletH - 0.04, box.d + 0.06));
  for (const sx of [-1, 0, 1]) {
    const skid = new THREE.Mesh(skidGeo, woodMat);
    skid.position.set(box.x + sx * (box.w * 0.44), box.y + (palletH - 0.04) * 0.5, box.z);
    group.add(skid);
  }

  // Main Crate Core
  const crateMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w, bodyH, box.d)), crateMat);
  crateMesh.position.set(box.x, box.y + palletH + bodyH * 0.5, box.z);
  crateMesh.castShadow = enableShadows;
  crateMesh.receiveShadow = enableShadows;
  group.add(crateMesh);

  // Raised 4-Sided Perimeter Steel Top Rim (keeps wooden crate lid cleanly visible with zero Z-fighting)
  const rimH = 0.055;
  const rimT = 0.06;
  const rimY = box.y + box.h + 0.008;
  const rimXGeo = trackGeo(new THREE.BoxGeometry(box.w + 0.06, rimH, rimT));
  const rimZGeo = trackGeo(new THREE.BoxGeometry(rimT, rimH, box.d + 0.06));
  for (const s of [-1, 1]) {
    const rx = new THREE.Mesh(rimXGeo, darkSteelMat);
    rx.position.set(box.x, rimY, box.z + s * (box.d * 0.5));
    group.add(rx);
    const rz = new THREE.Mesh(rimZGeo, darkSteelMat);
    rz.position.set(box.x + s * (box.w * 0.5), rimY, box.z);
    group.add(rz);
  }

  const strapGeo = trackGeo(new THREE.BoxGeometry(0.08, bodyH, 0.08));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const strap = new THREE.Mesh(strapGeo, darkSteelMat);
      strap.position.set(
        box.x + sx * (box.w * 0.5 - 0.02),
        box.y + palletH + bodyH * 0.5,
        box.z + sz * (box.d * 0.5 - 0.02),
      );
      group.add(strap);
    }
  }
}

/**
 * Architectural Building Detail: foundation baseboard plinth, mid-height trim ledge,
 * overhanging roof parapet coping, corner pilasters, multi-bay recessed glass windows,
 * louvered exhaust vents, vertical galvanized conduit pipes, doorway & rooftop HVAC.
 */
function addBuildingArchitecture(
  group: THREE.Group,
  box: MapBoxCollider,
  darkSteelMat: THREE.Material,
  galvSteelMat: THREE.Material,
  sillMat: THREE.Material,
  darkRecessMat: THREE.Material,
  glassMat: THREE.Material,
  hazardMat: THREE.Material | undefined,
  biome: string,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  enableShadows: boolean,
) {
  // 1. Stone/Concrete Foundation Baseboard Plinth
  const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.18, 0.48, box.d + 0.18)), sillMat);
  plinth.position.set(box.x, box.y + 0.24, box.z);
  plinth.receiveShadow = enableShadows;
  group.add(plinth);

  // 1b. Horizontal Architectural Belt-Course Trim Ledge on taller facades
  if (box.h >= 4.2) {
    const beltLedge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.2, 0.14, box.d + 0.2)), sillMat);
    beltLedge.position.set(box.x, box.y + box.h * 0.44, box.z);
    group.add(beltLedge);
  }

  // 2. Layered Roof Cornice & Parapet Coping Trim
  const cornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.34, 0.22, box.d + 0.34)), sillMat);
  cornice.position.set(box.x, box.y + box.h - 0.08, box.z);
  group.add(cornice);

  const parapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.22, 0.32, box.d + 0.22)), darkSteelMat);
  parapet.position.set(box.x, box.y + box.h + 0.16, box.z);
  group.add(parapet);

  // 3. Corner Architectural Pilasters
  const pilasterGeo = trackGeo(new THREE.BoxGeometry(0.28, box.h, 0.28));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(pilasterGeo, sillMat);
      p.position.set(box.x + sx * (box.w * 0.5 - 0.05), box.y + box.h * 0.5, box.z + sz * (box.d * 0.5 - 0.05));
      group.add(p);
    }
  }

  // 4. Recessed Multi-Pane Windows with Sills & Dark Backing on Long Facades
  const alongX = box.w >= box.d;
  const longLen = alongX ? box.w : box.d;
  const winCount = longLen >= 10 ? 3 : longLen >= 6.5 ? 2 : 1;
  const winY = box.y + box.h * 0.64;

  const frameGeo = trackGeo(new THREE.BoxGeometry(alongX ? 1.56 : 0.14, 1.38, alongX ? 0.14 : 1.56));
  const backingGeo = trackGeo(new THREE.BoxGeometry(alongX ? 1.38 : 0.16, 1.2, alongX ? 0.16 : 1.38));
  const paneGeo = trackGeo(new THREE.BoxGeometry(alongX ? 1.34 : 0.19, 1.16, alongX ? 0.19 : 1.34));
  const sillGeo = trackGeo(new THREE.BoxGeometry(alongX ? 1.72 : 0.28, 0.12, alongX ? 0.28 : 1.72));
  const mullionGeo = trackGeo(new THREE.BoxGeometry(alongX ? 0.07 : 0.21, 1.22, alongX ? 0.21 : 0.07));

  for (const side of [-1, 1]) {
    for (let i = 0; i < winCount; i++) {
      const frac = winCount === 1 ? 0 : (i / (winCount - 1) - 0.5) * 0.58;
      const offset = frac * longLen;
      const wx = alongX ? box.x + offset : box.x + side * (box.w * 0.5 + 0.02);
      const wz = alongX ? box.z + side * (box.d * 0.5 + 0.02) : box.z + offset;

      const frame = new THREE.Mesh(frameGeo, darkSteelMat);
      frame.position.set(wx, winY, wz);
      group.add(frame);

      const back = new THREE.Mesh(backingGeo, darkRecessMat);
      back.position.set(wx, winY, wz);
      group.add(back);

      const glass = new THREE.Mesh(paneGeo, glassMat);
      glass.position.set(wx, winY, wz);
      group.add(glass);

      const mullion = new THREE.Mesh(mullionGeo, darkSteelMat);
      mullion.position.set(wx, winY, wz);
      group.add(mullion);

      const sill = new THREE.Mesh(sillGeo, sillMat);
      sill.position.set(wx, winY - 0.72, wz);
      group.add(sill);
    }

    // 4b. Galvanized Vertical Electrical Conduit Pipe & Clamp Collars on Facade Corner
    const conduitGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, box.h - 0.4, 8));
    const clampGeo = trackGeo(new THREE.BoxGeometry(0.13, 0.06, 0.13));
    const cOff = longLen * 0.36;
    const cx = alongX ? box.x + side * cOff : box.x + side * (box.w * 0.5 + 0.065);
    const cz = alongX ? box.z + side * (box.d * 0.5 + 0.065) : box.z + side * cOff;
    const conduit = new THREE.Mesh(conduitGeo, galvSteelMat);
    conduit.position.set(cx, box.y + box.h * 0.5, cz);
    group.add(conduit);
    for (const cy of [0.22, 0.52, 0.82]) {
      const clamp = new THREE.Mesh(clampGeo, darkSteelMat);
      clamp.position.set(cx, box.y + box.h * cy, cz);
      group.add(clamp);
    }

    // 4c. Louvered Wall Exhaust Vent Box on Lower-Mid Wall
    const ventFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(alongX ? 0.96 : 0.14, 0.58, alongX ? 0.14 : 0.96)),
      darkSteelMat,
    );
    const ventRecess = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(alongX ? 0.82 : 0.16, 0.44, alongX ? 0.16 : 0.82)),
      darkRecessMat,
    );
    const vOff = -side * longLen * 0.3;
    const vx = alongX ? box.x + vOff : box.x + side * (box.w * 0.5 + 0.03);
    const vz = alongX ? box.z + side * (box.d * 0.5 + 0.03) : box.z + vOff;
    const vy = box.y + Math.min(2.15, box.h * 0.38);
    ventFrame.position.set(vx, vy, vz);
    ventRecess.position.set(vx, vy, vz);
    group.add(ventFrame, ventRecess);
    const slatGeo = trackGeo(new THREE.BoxGeometry(alongX ? 0.8 : 0.18, 0.04, alongX ? 0.18 : 0.8));
    for (let s = -1; s <= 1; s++) {
      const slat = new THREE.Mesh(slatGeo, galvSteelMat);
      slat.position.set(vx, vy + s * 0.12, vz);
      group.add(slat);
    }
  }

  // 5. Recessed Tactical Steel Doorway on Ground Floor (+ Industrial Hazard Strip where appropriate)
  if (box.h >= 4.2 && box.y < 0.2) {
    const doorSide = box.z >= 0 ? -1 : 1;
    const doorFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(alongX ? 1.45 : 0.18, 2.38, alongX ? 0.18 : 1.45)),
      sillMat,
    );
    const dx = alongX ? box.x : box.x + doorSide * (box.w * 0.5 + 0.02);
    const dz = alongX ? box.z + doorSide * (box.d * 0.5 + 0.02) : box.z;
    doorFrame.position.set(dx, box.y + 1.19, dz);
    group.add(doorFrame);

    const doorLeaf = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(alongX ? 1.2 : 0.22, 2.22, alongX ? 0.22 : 1.2)),
      darkSteelMat,
    );
    doorLeaf.position.set(dx, box.y + 1.11, dz);
    group.add(doorLeaf);

    const isIndustrialBiome = biome === 'industrial' || biome === 'warehouse' || biome === 'urban' || biome === 'coastal';
    if (isIndustrialBiome && hazardMat) {
      const hazardBand = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(alongX ? 1.66 : 0.24, 0.16, alongX ? 0.24 : 1.66)),
        hazardMat,
      );
      hazardBand.position.set(dx, box.y + 2.46, dz);
      group.add(hazardBand);
    }
  }

  // 6. Rooftop HVAC Unit & Vent Stack
  if (box.h >= 4.5 && box.w >= 5 && box.d >= 5) {
    const hvac = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.9, 1.3)), sillMat);
    hvac.position.set(box.x + box.w * 0.18, box.y + box.h + 0.75, box.z - box.d * 0.15);
    hvac.castShadow = enableShadows;
    group.add(hvac);
    const fanGrill = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 12)), darkSteelMat);
    fanGrill.position.set(box.x + box.w * 0.18, box.y + box.h + 1.22, box.z - box.d * 0.15);
    group.add(fanGrill);
  }
}

function addWoodenFenceDetail(
  group: THREE.Group,
  box: MapBoxCollider,
  darkSteelMat: THREE.Material,
  woodMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
) {
  const alongX = box.w >= box.d;
  const len = alongX ? box.w : box.d;
  // Top wooden cap rail & weathered lower kickboard
  const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.08, 0.1, box.d + 0.08)), woodMat);
  cap.position.set(box.x, box.y + box.h + 0.04, box.z);
  group.add(cap);
  const kick = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.08, 0.18, box.d + 0.08)), darkSteelMat);
  kick.position.set(box.x, box.y + 0.09, box.z);
  group.add(kick);

  // Fence vertical posts every 3.2m
  const postGeo = trackGeo(new THREE.BoxGeometry(0.16, box.h + 0.16, 0.16));
  const steps = Math.max(2, Math.floor(len / 3.2));
  for (let i = 0; i <= steps; i++) {
    const off = -len * 0.5 + (i / steps) * len;
    const post = new THREE.Mesh(postGeo, darkSteelMat);
    post.position.set(
      alongX ? box.x + off : box.x,
      box.y + (box.h + 0.16) * 0.5,
      alongX ? box.z : box.z + off,
    );
    group.add(post);
  }
}

function addPerimeterWallDetail(
  group: THREE.Group,
  box: MapBoxCollider,
  sillMat: THREE.Material,
  darkSteelMat: THREE.Material,
  galvSteelMat: THREE.Material,
  darkRecessMat: THREE.Material,
  hazardMat: THREE.Material | undefined,
  biome: string,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
) {
  const alongX = box.w >= box.d;
  const len = alongX ? box.w : box.d;

  // 1. Concrete foundation skirting plinth
  const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.22, 0.34, box.d + 0.22)), sillMat);
  plinth.position.set(box.x, box.y + 0.17, box.z);
  group.add(plinth);

  // 2. Concrete coping cap
  const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(box.w + 0.2, 0.18, box.d + 0.2)), sillMat);
  cap.position.set(box.x, box.y + box.h + 0.09, box.z);
  group.add(cap);

  // 3. Structural buttress pillars along walls
  const pilGeo = trackGeo(new THREE.BoxGeometry(alongX ? 0.45 : box.w + 0.24, box.h, alongX ? box.d + 0.24 : 0.45));
  const steps = Math.max(2, Math.floor(len / 7.5));
  for (let i = 0; i <= steps; i++) {
    const off = -len * 0.5 + (i / steps) * len;
    const pil = new THREE.Mesh(pilGeo, darkSteelMat);
    pil.position.set(
      alongX ? box.x + off : box.x,
      box.y + box.h * 0.5,
      alongX ? box.z : box.z + off,
    );
    group.add(pil);
  }

  // 4. Horizontal galvanized conduit pipe run + periodic wall intake vents (breaks up long flat spans)
  if (len >= 5.0) {
    const pipeLen = Math.max(2.0, len - 0.8);
    const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, pipeLen, 6));
    if (alongX) pipeGeo.rotateZ(Math.PI / 2);
    else pipeGeo.rotateX(Math.PI / 2);

    const inwardSide = alongX ? (box.z >= 0 ? -1 : 1) : (box.x >= 0 ? -1 : 1);
    const px = alongX ? box.x : box.x + inwardSide * (box.w * 0.5 + 0.06);
    const pz = alongX ? box.z + inwardSide * (box.d * 0.5 + 0.06) : box.z;
    const pipeY = box.y + Math.min(box.h - 0.42, 2.25);

    const pipe = new THREE.Mesh(pipeGeo, galvSteelMat);
    pipe.position.set(px, pipeY, pz);
    group.add(pipe);

    // Louvered wall intake vents between buttresses
    const ventCount = Math.min(4, Math.max(1, Math.floor(len / 10.5)));
    const ventFrameGeo = trackGeo(new THREE.BoxGeometry(alongX ? 1.05 : 0.14, 0.48, alongX ? 0.14 : 1.05));
    const ventBackGeo = trackGeo(new THREE.BoxGeometry(alongX ? 0.88 : 0.16, 0.34, alongX ? 0.16 : 0.88));
    const ventY = box.y + Math.min(box.h * 0.54, 1.55);
    for (let v = 0; v < ventCount; v++) {
      const frac = ventCount === 1 ? 0 : (v / (ventCount - 1) - 0.5) * 0.68;
      const off = frac * len;
      const vx = alongX ? box.x + off : box.x + inwardSide * (box.w * 0.5 + 0.03);
      const vz = alongX ? box.z + inwardSide * (box.d * 0.5 + 0.03) : box.z + off;
      const vf = new THREE.Mesh(ventFrameGeo, darkSteelMat);
      vf.position.set(vx, ventY, vz);
      const vb = new THREE.Mesh(ventBackGeo, darkRecessMat);
      vb.position.set(vx, ventY, vz);
      group.add(vf, vb);
    }

    // Industrial/urban weathered hazard warning stripe along lower wall band
    const isIndustrialBiome = biome === 'industrial' || biome === 'warehouse' || biome === 'urban' || biome === 'coastal';
    if (isIndustrialBiome && hazardMat && len >= 7.0) {
      const bandLen = Math.min(len * 0.42, 5.2);
      const band = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(alongX ? bandLen : 0.05, 0.17, alongX ? 0.05 : bandLen)),
        hazardMat,
      );
      band.position.set(
        alongX ? box.x : box.x + inwardSide * (box.w * 0.5 + 0.035),
        box.y + 0.58,
        alongX ? box.z + inwardSide * (box.d * 0.5 + 0.035) : box.z,
      );
      group.add(band);
    }
  }
}

/**
 * Adds grounded tactical micro-props: sandbag fortifications, ribbed oil drums, stacked pallets,
 * industrial cable reels, instanced concrete rubble/debris chunks, and perimeter chain-link fencing.
 */
function addTacticalMicroProps(
  group: THREE.Group,
  layout: MapLayoutData,
  mats: Record<string, THREE.MeshStandardMaterial>,
  darkSteelMat: THREE.Material,
  galvSteelMat: THREE.Material,
  sillMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  enableShadows: boolean,
  rand: () => number,
) {
  const { preset, colliders } = layout;
  const minX = preset.bounds.minX;
  const maxX = preset.bounds.maxX;
  const minZ = preset.bounds.minZ;
  const maxZ = preset.bounds.maxZ;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  // 1. Chain-link security fence topping perimeter walls on outdoor industrial/urban/desert maps
  if (preset.biome !== 'warehouse') {
    const fenceH = 2.0;
    const fenceY = 3.2;
    const fencePanelNS = trackGeo(new THREE.PlaneGeometry(spanX, fenceH));
    const fencePanelEW = trackGeo(new THREE.PlaneGeometry(spanZ, fenceH));
    const railNS = trackGeo(new THREE.CylinderGeometry(0.035, 0.035, spanX, 6));
    railNS.rotateZ(Math.PI / 2);
    const railEW = trackGeo(new THREE.CylinderGeometry(0.035, 0.035, spanZ, 6));
    railEW.rotateX(Math.PI / 2);

    for (const sz of [-1, 1]) {
      const fz = sz * (spanZ * 0.5 + 0.15);
      const panel = new THREE.Mesh(fencePanelNS, mats.chainlink);
      panel.position.set(0, fenceY + fenceH * 0.5, fz);
      group.add(panel);
      const topRail = new THREE.Mesh(railNS, galvSteelMat);
      topRail.position.set(0, fenceY + fenceH, fz);
      group.add(topRail);
    }
    for (const sx of [-1, 1]) {
      const fx = sx * (spanX * 0.5 + 0.15);
      const panel = new THREE.Mesh(fencePanelEW, mats.chainlink);
      panel.rotation.y = Math.PI / 2;
      panel.position.set(fx, fenceY + fenceH * 0.5, 0);
      group.add(panel);
      const topRail = new THREE.Mesh(railEW, galvSteelMat);
      topRail.position.set(fx, fenceY + fenceH, 0);
      group.add(topRail);
    }
  }

  // 2. Ribbed 55-Gallon Oil Drums (clustered beside containers & walls, zero collision blockage)
  const drumMatRed = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8f2d24, roughness: 0.48, metalness: 0.62, envMapIntensity: 1.2 }),
  );
  const drumMatBlue = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x264c73, roughness: 0.48, metalness: 0.64, envMapIntensity: 1.2 }),
  );
  const drumMatRust = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x564b3e, roughness: 0.72, metalness: 0.42 }),
  );
  const drumMats = [drumMatRed, drumMatBlue, drumMatRust];

  const drumBodyGeo = trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.92, 14));
  const drumHoopGeo = trackGeo(new THREE.TorusGeometry(0.315, 0.022, 6, 16));
  drumHoopGeo.rotateX(Math.PI / 2);

  const addOilDrum = (x: number, z: number, matIdx: number) => {
    const dg = new THREE.Group();
    dg.position.set(x, 0, z);
    const body = new THREE.Mesh(drumBodyGeo, drumMats[matIdx % drumMats.length]);
    body.position.y = 0.46;
    body.castShadow = enableShadows;
    body.receiveShadow = enableShadows;
    dg.add(body);
    for (const hy of [0.28, 0.64, 0.91]) {
      const hoop = new THREE.Mesh(drumHoopGeo, darkSteelMat);
      hoop.position.y = hy;
      dg.add(hoop);
    }
    group.add(dg);
  };

  // 2b. Stacked Wooden Shipping Pallets & Industrial Cable Reels (fill perimeter/corner gaps)
  const palletStringerGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.09, 0.09));
  const palletSlatGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.026, 0.96));
  const addPalletStack = (x: number, z: number, yaw: number, layers: number) => {
    const pg = new THREE.Group();
    pg.position.set(x, 0, z);
    pg.rotation.y = yaw;
    for (let l = 0; l < layers; l++) {
      const ly = l * 0.145;
      const rotOff = l % 2 === 1 ? 0.06 : 0;
      const layerGroup = new THREE.Group();
      layerGroup.position.y = ly;
      layerGroup.rotation.y = rotOff;
      for (const sz of [-0.42, 0, 0.42]) {
        const str = new THREE.Mesh(palletStringerGeo, mats.wood);
        str.position.set(0, 0.045, sz);
        layerGroup.add(str);
      }
      for (let s = -2; s <= 2; s++) {
        const slat = new THREE.Mesh(palletSlatGeo, mats.wood);
        slat.position.set(s * 0.24, 0.103, 0);
        slat.receiveShadow = enableShadows;
        layerGroup.add(slat);
      }
      pg.add(layerGroup);
    }
    group.add(pg);
  };

  const reelFlangeGeo = trackGeo(new THREE.CylinderGeometry(0.52, 0.52, 0.065, 16));
  reelFlangeGeo.rotateZ(Math.PI / 2);
  const reelCoreGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.54, 14));
  reelCoreGeo.rotateZ(Math.PI / 2);
  const cableCoilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x222628, roughness: 0.68, metalness: 0.24 }),
  );
  const addCableReel = (x: number, z: number, yaw: number) => {
    const rg = new THREE.Group();
    rg.position.set(x, 0.52, z);
    rg.rotation.y = yaw;
    const f1 = new THREE.Mesh(reelFlangeGeo, mats.wood);
    f1.position.x = -0.28;
    f1.castShadow = enableShadows;
    const f2 = new THREE.Mesh(reelFlangeGeo, mats.wood);
    f2.position.x = 0.28;
    f2.castShadow = enableShadows;
    const core = new THREE.Mesh(reelCoreGeo, cableCoilMat);
    const axle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.68, 8)).rotateZ(Math.PI / 2), galvSteelMat);
    rg.add(f1, f2, core, axle);
    group.add(rg);
  };

  // 3. Pillowy Stacked Sandbags (instanced bag capsules grouped in tactical clusters!)
  const bagGeo = trackGeo(new THREE.CapsuleGeometry(0.14, 0.36, 4, 8));
  bagGeo.rotateZ(Math.PI / 2);
  bagGeo.scale(1, 0.65, 1.1);
  const bagTransforms: { x: number; y: number; z: number; ry: number }[] = [];

  const queueSandbagWall = (cx: number, cz: number, yaw: number) => {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    for (let row = 0; row < 3; row++) {
      const count = row === 2 ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const localX = (i - (count - 1) * 0.5) * 0.58 + (row % 2) * 0.08;
        const bx = cx + localX * cos;
        const bz = cz + localX * sin;
        bagTransforms.push({ x: bx, y: 0.1 + row * 0.19, z: bz, ry: yaw + (rand() - 0.5) * 0.12 });
      }
    }
  };

  // Place oil drum clusters, stacked pallets, cable reels & sandbag walls snugly against cover corners
  let propClusters = 0;
  for (let i = 0; i < colliders.length && propClusters < 12; i++) {
    const c = colliders[i];
    if (c.y > 0.1 || c.h < 2.2) continue;
    // Skip perimeter walls right at map boundary
    if (Math.abs(c.x) > maxX - 1.5 || Math.abs(c.z) > maxZ - 1.5) continue;

    const cornerSignX = c.x >= 0 ? -1 : 1;
    const cornerSignZ = c.z >= 0 ? -1 : 1;
    const px = c.x + cornerSignX * (c.w * 0.5 + 0.45);
    const pz = c.z + cornerSignZ * (c.d * 0.5 - 0.55);

    // Keep clear of map edge
    if (Math.abs(px) > maxX - 2.2 || Math.abs(pz) > maxZ - 2.2) continue;

    const variant = propClusters % 4;
    if (variant === 0) {
      addOilDrum(px, pz, propClusters);
      addOilDrum(px, pz - cornerSignZ * 0.68, propClusters + 1);
    } else if (variant === 1) {
      queueSandbagWall(px, pz, Math.PI / 2);
    } else if (variant === 2) {
      addPalletStack(px, pz, (rand() - 0.5) * 0.35, 2 + (propClusters % 2));
    } else {
      addCableReel(px, pz, rand() * Math.PI);
    }
    propClusters++;
  }

  // Add corner sandbag emplacements, pallet stacks & cable reels near perimeter walls so corners feel grounded
  queueSandbagWall(minX + 3.2, 0, Math.PI / 2);
  queueSandbagWall(maxX - 3.2, 0, Math.PI / 2);
  addPalletStack(minX + 2.6, minZ + 2.6, 0.22, 3);
  addCableReel(maxX - 2.7, maxZ - 2.7, 0.65);
  addPalletStack(maxX - 2.8, minZ + 2.7, -0.18, 2);
  addOilDrum(minX + 2.5, maxZ - 2.5, 0);
  addOilDrum(minX + 3.2, maxZ - 2.6, 2);

  if (bagTransforms.length > 0) {
    const bagInst = new THREE.InstancedMesh(bagGeo, mats.sandbag, bagTransforms.length);
    bagInst.castShadow = enableShadows;
    bagInst.receiveShadow = enableShadows;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < bagTransforms.length; i++) {
      const b = bagTransforms[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.ry, 0);
      dummy.updateMatrix();
      bagInst.setMatrixAt(i, dummy.matrix);
    }
    bagInst.instanceMatrix.needsUpdate = true;
    bagInst.computeBoundingSphere();
    group.add(bagInst);
  }

  // 4. Instanced Concrete Rubble & Ground Debris Chunks scattered near walls & cover bases (1 draw call)
  const debrisCount = 52;
  const debrisGeo = trackGeo(new THREE.DodecahedronGeometry(0.14, 0));
  const debrisInst = new THREE.InstancedMesh(debrisGeo, sillMat, debrisCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < debrisCount; i++) {
    const edgeBias = rand() > 0.38;
    const rx = edgeBias
      ? (rand() > 0.5 ? 1 : -1) * (spanX * 0.34 + rand() * spanX * 0.14)
      : (rand() - 0.5) * spanX * 0.85;
    const rz = (rand() - 0.5) * spanZ * 0.86;
    const sx = 0.6 + rand() * 1.4;
    const sy = 0.3 + rand() * 0.5;
    const sz = 0.6 + rand() * 1.3;
    dummy.position.set(rx, sy * 0.08, rz);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    debrisInst.setMatrixAt(i, dummy.matrix);
  }
  debrisInst.instanceMatrix.needsUpdate = true;
  debrisInst.computeBoundingSphere();
  group.add(debrisInst);
}

/**
 * Lightweight InstancedMesh natural ground dressing tuned per map biome (4 draw calls max):
 * - Wall-base moss / weathered grime patches hugging structures & curbs
 * - Scattered faceted rocks & pebbles along wall bases & perimeter edges
 * - Biome-tinted grass tufts (outdoor maps only; skipped in indoor warehouse)
 * - Subtle muted biome wildflowers (suburb, forest, coastal & sparse desert blooms)
 */
function addBiomeGroundDressing(
  group: THREE.Group,
  layout: MapLayoutData,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  rand: () => number,
) {
  const { preset, colliders } = layout;
  const minX = preset.bounds.minX;
  const maxX = preset.bounds.maxX;
  const minZ = preset.bounds.minZ;
  const maxZ = preset.bounds.maxZ;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  // Quick helper to ensure ground dressing never embeds inside solid ground-level colliders
  const isInsideCollider = (x: number, z: number, pad = 0.18): boolean => {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.y > 0.25) continue;
      if (
        x >= c.x - c.w * 0.5 - pad &&
        x <= c.x + c.w * 0.5 + pad &&
        z >= c.z - c.d * 0.5 - pad &&
        z <= c.z + c.d * 0.5 + pad
      ) {
        return true;
      }
    }
    return false;
  };

  // Pick a grounded point hugging either a ground-level structure edge or perimeter curb
  const sampleEdgePoint = (hugCoverBias: number): { x: number; z: number } | null => {
    for (let attempt = 0; attempt < 8; attempt++) {
      let x = 0;
      let z = 0;
      if (rand() < hugCoverBias && colliders.length > 0) {
        const c = colliders[Math.floor(rand() * colliders.length)];
        if (c.y > 0.25) continue;
        const side = Math.floor(rand() * 4);
        const jitter = 0.25 + rand() * 0.95;
        if (side === 0) {
          x = c.x + (rand() - 0.5) * (c.w + 0.5);
          z = c.z + c.d * 0.5 + jitter;
        } else if (side === 1) {
          x = c.x + (rand() - 0.5) * (c.w + 0.5);
          z = c.z - c.d * 0.5 - jitter;
        } else if (side === 2) {
          x = c.x + c.w * 0.5 + jitter;
          z = c.z + (rand() - 0.5) * (c.d + 0.5);
        } else {
          x = c.x - c.w * 0.5 - jitter;
          z = c.z + (rand() - 0.5) * (c.d + 0.5);
        }
      } else {
        // Perimeter edge zone (outer 22% ring so central fire lanes stay crisp)
        const onXEdge = rand() > 0.5;
        if (onXEdge) {
          x = (rand() > 0.5 ? 1 : -1) * (spanX * 0.36 + rand() * (spanX * 0.11));
          z = (rand() - 0.5) * (spanZ - 3.2);
        } else {
          x = (rand() - 0.5) * (spanX - 3.2);
          z = (rand() > 0.5 ? 1 : -1) * (spanZ * 0.36 + rand() * (spanZ * 0.11));
        }
      }

      if (x < minX + 1.1 || x > maxX - 1.1 || z < minZ + 1.1 || z > maxZ - 1.1) continue;
      if (!isInsideCollider(x, z, 0.12)) {
        return { x, z };
      }
    }
    return null;
  };

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // 1. Wall-Base Moss / Weathered Grime Patches (1 draw call)
  const mossColorHex =
    preset.biome === 'warehouse'
      ? 0x262925
      : preset.biome === 'desert'
        ? 0x76694d
        : preset.biome === 'industrial' || preset.biome === 'urban'
          ? 0x3b4731
          : 0x435733;
  const mossGeo = trackGeo(new THREE.CircleGeometry(0.55, 7));
  mossGeo.rotateX(-Math.PI / 2);
  const mossMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: preset.biome === 'warehouse' ? 0.32 : 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const mossPoints: { x: number; z: number }[] = [];
  for (let i = 0; i < 68; i++) {
    const pt = sampleEdgePoint(0.78);
    if (pt) mossPoints.push(pt);
  }
  if (mossPoints.length > 0) {
    const mossInst = new THREE.InstancedMesh(mossGeo, mossMat, mossPoints.length);
    for (let i = 0; i < mossPoints.length; i++) {
      const p = mossPoints[i];
      dummy.position.set(p.x, 0.014, p.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(0.65 + rand() * 1.35, 1, 0.55 + rand() * 1.15);
      dummy.updateMatrix();
      mossInst.setMatrixAt(i, dummy.matrix);
      col.setHex(mossColorHex).offsetHSL((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.08);
      mossInst.setColorAt(i, col);
    }
    mossInst.instanceMatrix.needsUpdate = true;
    if (mossInst.instanceColor) mossInst.instanceColor.needsUpdate = true;
    mossInst.computeBoundingSphere();
    group.add(mossInst);
  }

  // 2. Scattered Faceted Rocks & Pebbles (1 draw call)
  const rockBaseHex =
    preset.biome === 'desert'
      ? 0x876749
      : preset.biome === 'forest'
        ? 0x565a54
        : preset.biome === 'coastal'
          ? 0x676d6e
          : 0x5d605e;
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(0.1, 0));
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    }),
  );
  const rockPoints: { x: number; z: number }[] = [];
  const rockTarget = preset.biome === 'warehouse' ? 40 : 92;
  for (let i = 0; i < rockTarget; i++) {
    const pt = sampleEdgePoint(0.66);
    if (pt) rockPoints.push(pt);
  }
  if (rockPoints.length > 0) {
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPoints.length);
    for (let i = 0; i < rockPoints.length; i++) {
      const p = rockPoints[i];
      const sx = 0.5 + rand() * 1.45;
      const sy = 0.22 + rand() * 0.44;
      const sz = 0.5 + rand() * 1.4;
      dummy.position.set(p.x, sy * 0.045, p.z);
      dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
      col.setHex(rockBaseHex).offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.1);
      rockInst.setColorAt(i, col);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    group.add(rockInst);
  }

  // 3. Biome-Tuned Slender Multi-Blade Grass & Scrub Tufts (outdoor maps only — 1 draw call)
  if (preset.biome !== 'warehouse') {
    // Build a natural 6-blade radiating tuft with thin organic blades leaning gently outward
    const bladePositions: number[] = [];
    const bladeNormals: number[] = [];
    const bladeSpecs = [
      { ang: 0.0, ox: 0.02, oz: 0.0, h: 0.24, lean: 0.09, hw: 0.026 },
      { ang: 1.05, ox: -0.02, oz: 0.03, h: 0.29, lean: 0.11, hw: 0.024 },
      { ang: 2.1, ox: 0.03, oz: -0.02, h: 0.21, lean: 0.08, hw: 0.025 },
      { ang: 3.18, ox: -0.03, oz: -0.02, h: 0.27, lean: 0.1, hw: 0.024 },
      { ang: 4.25, ox: 0.01, oz: 0.03, h: 0.18, lean: 0.07, hw: 0.022 },
      { ang: 5.32, ox: -0.01, oz: -0.03, h: 0.25, lean: 0.1, hw: 0.023 },
    ];
    for (const b of bladeSpecs) {
      const c = Math.cos(b.ang);
      const s = Math.sin(b.ang);
      const px = -s;
      const pz = c;
      bladePositions.push(
        b.ox - b.hw * px, 0, b.oz - b.hw * pz,
        b.ox + b.hw * px, 0, b.oz + b.hw * pz,
        b.ox + b.lean * c, b.h, b.oz + b.lean * s,
      );
      bladeNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const grassGeo = trackGeo(new THREE.BufferGeometry());
    grassGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladePositions, 3));
    grassGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bladeNormals, 3));

    const grassBaseHex =
      preset.biome === 'desert'
        ? 0x9c8256
        : preset.biome === 'urban' || preset.biome === 'industrial'
          ? 0x526140
          : preset.biome === 'coastal'
            ? 0x5c7149
            : 0x4f693c;
    const grassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    );

    const grassTarget =
      preset.biome === 'suburb' || preset.biome === 'forest'
        ? 156
        : preset.biome === 'coastal'
          ? 124
          : 92;
    const grassPoints: { x: number; z: number }[] = [];
    for (let i = 0; i < grassTarget; i++) {
      const pt = sampleEdgePoint(0.68);
      if (pt) grassPoints.push(pt);
    }

    if (grassPoints.length > 0) {
      const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassPoints.length);
      for (let i = 0; i < grassPoints.length; i++) {
        const p = grassPoints[i];
        const scaleXZ = 0.72 + rand() * 0.95;
        const scaleY = 0.65 + rand() * 1.15;
        dummy.position.set(p.x, 0.0, p.z);
        dummy.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI * 2, (rand() - 0.5) * 0.18);
        dummy.scale.set(scaleXZ, scaleY, scaleXZ);
        dummy.updateMatrix();
        grassInst.setMatrixAt(i, dummy.matrix);
        col.setHex(grassBaseHex).offsetHSL((rand() - 0.5) * 0.04, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.1);
        grassInst.setColorAt(i, col);
      }
      grassInst.instanceMatrix.needsUpdate = true;
      if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
      grassInst.computeBoundingSphere();
      group.add(grassInst);

      // 4. Subtle Biome Wildflowers (muted realistic tones nestled among grass tufts — 1 draw call)
      if (preset.biome === 'suburb' || preset.biome === 'forest' || preset.biome === 'coastal' || preset.biome === 'desert') {
        const flowerPalette =
          preset.biome === 'desert'
            ? [0xc49c4e, 0xb8764a, 0xd4be82]
            : [0xd9ccb0, 0xc9a84f, 0xa87464, 0x8fa3b0];
        const flowerGeo = trackGeo(new THREE.OctahedronGeometry(0.048, 0));
        const flowerMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.78,
            metalness: 0.0,
          }),
        );
        const flowerCount = Math.min(preset.biome === 'desert' ? 24 : 44, grassPoints.length);
        const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
        for (let i = 0; i < flowerCount; i++) {
          const gp = grassPoints[Math.floor((i * grassPoints.length) / flowerCount)];
          dummy.position.set(gp.x + (rand() - 0.5) * 0.18, 0.22 + rand() * 0.14, gp.z + (rand() - 0.5) * 0.18);
          dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, 0);
          const s = 0.75 + rand() * 0.65;
          dummy.scale.set(s, s * 0.72, s);
          dummy.updateMatrix();
          flowerInst.setMatrixAt(i, dummy.matrix);
          col.setHex(flowerPalette[i % flowerPalette.length]);
          flowerInst.setColorAt(i, col);
        }
        flowerInst.instanceMatrix.needsUpdate = true;
        if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
        flowerInst.computeBoundingSphere();
        group.add(flowerInst);
      }
    }
  }
}

/**
 * Adds corner industrial floodlight poles and sagging catenary power cables overhead across outdoor yards.
 */
function addOutdoorLightPolesAndCables(
  group: THREE.Group,
  spanX: number,
  spanZ: number,
  darkSteelMat: THREE.Material,
  galvSteelMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
) {
  const poleH = 11.5;
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.18, poleH, 10));
  const crossArmGeo = trackGeo(new THREE.BoxGeometry(2.0, 0.14, 0.14));
  const lampFaceMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff6dd }));
  const lampFaceGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.28, 0.12));

  const corners: [number, number][] = [
    [-spanX * 0.48, -spanZ * 0.48],
    [spanX * 0.48, -spanZ * 0.48],
    [spanX * 0.48, spanZ * 0.48],
    [-spanX * 0.48, spanZ * 0.48],
  ];

  for (const [px, pz] of corners) {
    const pole = new THREE.Mesh(poleGeo, galvSteelMat);
    pole.position.set(px, poleH * 0.5, pz);
    group.add(pole);

    const arm = new THREE.Mesh(crossArmGeo, darkSteelMat);
    arm.position.set(px, poleH - 0.4, pz);
    arm.rotation.y = Math.atan2(-px, -pz);
    group.add(arm);

    for (const off of [-0.55, 0.55]) {
      const lamp = new THREE.Mesh(lampFaceGeo, lampFaceMat);
      const yaw = Math.atan2(-px, -pz);
      lamp.position.set(px + Math.cos(yaw) * off, poleH - 0.5, pz - Math.sin(yaw) * off);
      lamp.rotation.y = yaw;
      group.add(lamp);
    }
  }

  // Overhead sagging catenary cables connecting poles across the arena sky
  const cableMat = trackMat(new THREE.LineBasicMaterial({ color: 0x1b1f26, transparent: true, opacity: 0.72 }));
  const cablePairs: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [0, 2],
  ];
  for (const [aIdx, bIdx] of cablePairs) {
    const [ax, az] = corners[aIdx];
    const [bx, bz] = corners[bIdx];
    const pts: THREE.Vector3[] = [];
    const segs = 14;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const sag = Math.sin(t * Math.PI) * 1.9;
      pts.push(new THREE.Vector3(THREE.MathUtils.lerp(ax, bx, t), poleH - 0.65 - sag, THREE.MathUtils.lerp(az, bz, t)));
    }
    const lineGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
    group.add(new THREE.Line(lineGeo, cableMat));
  }
}

function buildLandmark(
  group: THREE.Group,
  lm: { type: 'crane' | 'tower' | 'minaret' | 'truss' | 'radar' | 'tree'; x: number; z: number; scale?: number },
  mats: Record<string, THREE.MeshStandardMaterial>,
  trimMat: THREE.Material,
  accentMat: THREE.Material,
  galvMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  enableShadows: boolean,
) {
  const s = lm.scale ?? 1;
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  g.scale.setScalar(s);

  if (lm.type === 'crane') {
    // Detailed Port Gantry Crane with angled A-frame legs, cross-braces, operator cab & hanging spreader hook
    for (const sx of [-4.2, 4.2]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 22, 1.05)), accentMat);
      leg.position.set(sx, 11, 0);
      leg.castShadow = enableShadows;
      g.add(leg);
      // Horizontal tie-beams
      const brace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.4, 0.55, 0.55)), trimMat);
      brace.position.set(0, 12.5, 0);
      g.add(brace);
    }
    const boom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 1.5, 1.6)), accentMat);
    boom.position.set(4, 21.5, 0);
    g.add(boom);
    // Suspension stay cables from crane mast top to boom tips
    for (const bx of [-8, 16]) {
      const stayLen = Math.hypot(bx, 5);
      const stay = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, stayLen, 6)), trimMat);
      stay.position.set(bx * 0.5, 24.5, 0);
      stay.rotation.z = Math.atan2(bx, 5);
      g.add(stay);
    }
    const mast = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 6, 0.9)), trimMat);
    mast.position.set(0, 24.5, 0);
    g.add(mast);
    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 2.8, 2.8)), trimMat);
    cab.position.set(0, 18.2, 0);
    g.add(cab);
    const cabGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.5, 1.2, 2.2)), mats.glass);
    cabGlass.position.set(0, 18.5, 0);
    g.add(cabGlass);
  } else if (lm.type === 'minaret') {
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.5, 14, 4.5)), mats.sandstone);
    base.position.y = 7;
    g.add(base);
    const balcony = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.6, 2.2, 1.1, 12)), trimMat);
    balcony.position.y = 14.3;
    g.add(balcony);
    const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 2.0, 7.5, 12)), mats.stucco);
    spire.position.y = 18.2;
    g.add(spire);
    const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.5, 14, 12)), accentMat);
    dome.position.y = 22.4;
    g.add(dome);
  } else if (lm.type === 'radar') {
    const ped = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 4.2, 8, 12)), mats.concrete);
    ped.position.y = 4;
    g.add(ped);
    const ring = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.2, 4.2, 0.6, 14)), trimMat);
    ring.position.y = 8.2;
    g.add(ring);
    const dome = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(4.6, 2)), mats.snow);
    dome.position.y = 11.4;
    g.add(dome);
  } else if (lm.type === 'tree') {
    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.72, 5.2, 8)), mats.wood);
    trunk.position.y = 2.6;
    g.add(trunk);
    for (let tier = 0; tier < 4; tier++) {
      const cone = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(3.4 - tier * 0.62, 3.8, 10)),
        mats.foliage,
      );
      cone.position.y = 4.8 + tier * 2.1;
      cone.rotation.y = tier * 0.7;
      g.add(cone);
    }
  } else if (lm.type === 'truss') {
    const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(62, 0.55, 0.65)), trimMat);
    beam.position.y = 8.9;
    g.add(beam);
  } else {
    // Detailed Steel & Concrete Watchtower with Guard Railings & Comms Mast
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.5, 17.5, 3.5)), mats.concrete);
    body.position.y = 8.75;
    g.add(body);
    // Steel corner framing on watchtower shaft
    for (const sx of [-1.75, 1.75]) {
      for (const sz of [-1.75, 1.75]) {
        const strut = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 17.6, 0.28)), trimMat);
        strut.position.set(sx, 8.8, sz);
        g.add(strut);
      }
    }
    const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.8, 0.5, 5.8)), trimMat);
    deck.position.y = 17.75;
    g.add(deck);
    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.6, 2.2, 4.6)), mats.glass);
    cab.position.y = 19.1;
    g.add(cab);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.0, 0.45, 6.0)), trimMat);
    roof.position.y = 20.4;
    g.add(roof);
    const antenna = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.2, 8.5, 8)), galvMat);
    antenna.position.y = 24.8;
    g.add(antenna);
  }

  group.add(g);
}

/**
 * Bespoke high-detail 3D set-pieces for Canyon Killhouse matching Kris's 5 reference views:
 * - Terraced terracotta red-rock desert canyon cliffs encircling the compound
 * - Crashed olive-drab military helicopter perched on rooftop steel scaffolding + red command stripe
 * - Overhead wooden & steel catwalk bridges draped with camo netting across Center Lane
 * - Rusted burned-out vehicles (sedan, pickup, van, tactical jeep) in Junkyard, Mid & Courtyard
 * - Painted shooting-range bullseye target boards
 */
function buildCanyonKillhouseSetPieces(
  group: THREE.Group,
  mats: Record<string, THREE.MeshStandardMaterial>,
  darkSteelMat: THREE.Material,
  galvSteelMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T,
  enableShadows: boolean,
  rand: () => number,
) {
  // 1. Terraced Red-Rock Desert Canyon Cliffs encircling the compound
  const cliffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb96a48,
      map: mats.sandstone.map,
      normalMap: mats.sandstone.normalMap,
      roughnessMap: mats.sandstone.roughnessMap,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const cliffDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8e4c32,
      map: mats.sandstone.map,
      normalMap: mats.sandstone.normalMap,
      roughness: 0.96,
      metalness: 0.02,
    }),
  );

  const cliffCount = 26;
  for (let i = 0; i < cliffCount; i++) {
    const angle = (i / cliffCount) * Math.PI * 2;
    const radX = 46 + (i % 3) * 8 + rand() * 5;
    const radZ = 40 + ((i + 1) % 3) * 7 + rand() * 5;
    const cx = Math.cos(angle) * radX;
    const cz = Math.sin(angle) * radZ;
    const baseW = 14 + rand() * 12;
    const baseH = 14 + rand() * 14;
    const baseD = 12 + rand() * 8;

    const mesa = new THREE.Group();
    mesa.position.set(cx, 0, cz);
    mesa.rotation.y = angle + (rand() - 0.5) * 0.4;

    const tier1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(baseW, baseH, baseD)), cliffMat);
    tier1.position.y = baseH * 0.5 - 0.5;
    mesa.add(tier1);

    const tier2 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(baseW * 0.72, baseH * 0.55, baseD * 0.74)),
      cliffDarkMat,
    );
    tier2.position.set((rand() - 0.5) * 2.5, baseH + baseH * 0.22, (rand() - 0.5) * 2.0);
    mesa.add(tier2);

    const cap = new THREE.Mesh(
      trackGeo(new THREE.DodecahedronGeometry(Math.min(baseW, baseD) * 0.34, 1)),
      cliffMat,
    );
    cap.scale.set(1.5, 0.7, 1.2);
    cap.position.set(0, baseH * 1.45, 0);
    mesa.add(cap);

    group.add(mesa);
  }

  // 2. Iconic Red Horizontal Command Stripe around East Command Building (x=15.5, z=-2.0, w=10.5, d=13.5)
  const redStripeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa62a21, roughness: 0.76, metalness: 0.08 }),
  );
  const stripeGeo = trackGeo(new THREE.BoxGeometry(10.66, 0.36, 13.66));
  const stripe = new THREE.Mesh(stripeGeo, redStripeMat);
  stripe.position.set(15.5, 3.05, -2.0);
  group.add(stripe);

  // 3. Crashed Military Helicopter perched on Rooftop Steel Scaffolding (x=15.5, y=6.4, z=-2.0)
  const heli = new THREE.Group();
  heli.position.set(15.5, 6.4, -2.0);
  heli.rotation.y = -0.58;

  const heliOliveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x353b30,
      roughness: 0.56,
      metalness: 0.42,
      envMapIntensity: 1.2,
    }),
  );
  const heliGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a2630,
      roughness: 0.14,
      metalness: 0.85,
      envMapIntensity: 1.6,
    }),
  );

  // Rooftop scaffolding support frame
  for (const sx of [-2.4, 2.4]) {
    for (const sz of [-3.2, 3.2]) {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 8)), galvSteelMat);
      post.position.set(sx, 0.65, sz);
      heli.add(post);
    }
  }
  // Landing skids
  for (const sx of [-1.15, 1.15]) {
    const skid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 4.6, 8)), darkSteelMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, 0.18, 0.2);
    heli.add(skid);
    for (const sz of [-1.1, 1.3]) {
      const strut = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 6)), darkSteelMat);
      strut.position.set(sx * 0.82, 0.55, sz);
      strut.rotation.z = sx > 0 ? 0.32 : -0.32;
      heli.add(strut);
    }
  }
  // Main cabin fuselage + nose + cockpit canopy
  const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 1.85, 5.2)), heliOliveMat);
  cabin.position.set(0, 1.75, 0.2);
  cabin.castShadow = enableShadows;
  heli.add(cabin);

  const nose = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.05, 1.35, 1.9)), heliOliveMat);
  nose.position.set(0, 1.48, -3.1);
  nose.rotation.x = 0.2;
  nose.castShadow = enableShadows;
  heli.add(nose);

  const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.82, 1.25)), heliGlassMat);
  windshield.position.set(0, 2.08, -2.55);
  windshield.rotation.x = -0.45;
  heli.add(windshield);

  // Tail boom + vertical tail fin + tail rotor
  const tailBoom = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.56, 5.6, 10)), heliOliveMat);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 2.05, 5.2);
  tailBoom.castShadow = enableShadows;
  heli.add(tailBoom);

  const tailFin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 1.85, 1.15)), heliOliveMat);
  tailFin.position.set(0, 2.85, 7.65);
  tailFin.rotation.x = -0.25;
  heli.add(tailFin);

  const tailRotor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 1.7, 0.16)), darkSteelMat);
  tailRotor.position.set(0.24, 3.25, 7.85);
  tailRotor.rotation.x = 0.4;
  heli.add(tailRotor);

  // Main rotor mast + two long rotor blades
  const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.85, 10)), darkSteelMat);
  mast.position.set(0, 3.05, 0.1);
  heli.add(mast);

  const mainBlade1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.6, 0.06, 0.36)), darkSteelMat);
  mainBlade1.position.set(0, 3.46, 0.1);
  mainBlade1.rotation.y = 0.38;
  mainBlade1.castShadow = enableShadows;
  heli.add(mainBlade1);

  const mainBlade2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.06, 9.6)), darkSteelMat);
  mainBlade2.position.set(0, 3.49, 0.1);
  mainBlade2.rotation.y = 0.38;
  heli.add(mainBlade2);

  group.add(heli);

  // 4. Overhead Wooden & Steel Catwalk Bridges draped with Camo Netting across Center Lane
  const camoNetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x454a36,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.84,
    }),
  );

  const addCatwalkBridge = (x: number, y: number, z: number, spanW: number, depth: number) => {
    const bridge = new THREE.Group();
    bridge.position.set(x, y, z);

    const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanW, 0.24, depth)), mats.wood);
    deck.castShadow = enableShadows;
    deck.receiveShadow = enableShadows;
    bridge.add(deck);

    // Side safety handrails
    for (const sz of [-depth * 0.48, depth * 0.48]) {
      const topRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanW, 0.1, 0.1)), mats.wood);
      topRail.position.set(0, 1.05, sz);
      bridge.add(topRail);
      const midRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanW, 0.08, 0.08)), mats.wood);
      midRail.position.set(0, 0.55, sz);
      bridge.add(midRail);
      for (let px = -spanW * 0.46; px <= spanW * 0.46 + 0.01; px += spanW / 6) {
        const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 1.15, 0.1)), darkSteelMat);
        post.position.set(px, 0.55, sz);
        bridge.add(post);
      }
    }

    // Draped olive camo netting curtain hanging under the bridge
    const netGeo = trackGeo(new THREE.PlaneGeometry(spanW * 0.88, 0.85, 8, 2));
    const pos = netGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const nx = pos.getX(i);
      const ny = pos.getY(i);
      if (ny < 0) {
        const sag = Math.abs(Math.sin((nx / (spanW * 0.44)) * Math.PI)) * 0.45;
        pos.setY(i, ny - sag);
      }
    }
    netGeo.computeVertexNormals();
    const netFront = new THREE.Mesh(netGeo, camoNetMat);
    netFront.position.set(0, -0.52, depth * 0.42);
    const netBack = new THREE.Mesh(netGeo, camoNetMat);
    netBack.position.set(0, -0.52, -depth * 0.42);
    bridge.add(netFront, netBack);

    group.add(bridge);
  };

  // Bridge spanning the twin Center Lane containers + longer overpass connecting Command Bldg to West Shanty
  addCatwalkBridge(0.0, 3.35, 3.5, 8.6, 2.2);
  addCatwalkBridge(0.5, 4.15, -4.8, 20.5, 2.1);

  // 5. Rusted Burned-Out Tactical Vehicles (Junkyard Lane, Mid Lane, Helicopter Courtyard, Shanty Flank)
  const rustCarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c4234,
      map: mats.container_red.map,
      normalMap: mats.container_red.normalMap,
      roughness: 0.88,
      metalness: 0.35,
    }),
  );
  const burntVanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b4c4e,
      normalMap: mats.concrete.normalMap,
      roughness: 0.9,
      metalness: 0.3,
    }),
  );
  const wheelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.92, metalness: 0.08 }),
  );

  const addWreckedVehicle = (x: number, z: number, yaw: number, kind: 'sedan' | 'van' | 'jeep') => {
    const v = new THREE.Group();
    v.position.set(x, 0, z);
    v.rotation.y = yaw;

    const bodyW = kind === 'van' ? 2.05 : 1.85;
    const bodyL = kind === 'van' ? 4.4 : kind === 'jeep' ? 3.5 : 4.2;
    const bodyH = kind === 'van' ? 1.55 : 0.72;
    const mat = kind === 'van' ? burntVanMat : rustCarMat;

    const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bodyW, bodyH, bodyL)), mat);
    lower.position.y = 0.34 + bodyH * 0.5;
    lower.castShadow = enableShadows;
    lower.receiveShadow = enableShadows;
    v.add(lower);

    if (kind !== 'van') {
      const cab = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(bodyW * 0.88, 0.62, bodyL * 0.48)),
        mat,
      );
      cab.position.set(0, 0.34 + bodyH + 0.3, kind === 'jeep' ? 0.15 : 0.1);
      cab.castShadow = enableShadows;
      v.add(cab);
    }

    const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12));
    wheelGeo.rotateZ(Math.PI / 2);
    for (const wx of [-bodyW * 0.48, bodyW * 0.48]) {
      for (const wz of [-bodyL * 0.32, bodyL * 0.32]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.34, wz);
        v.add(w);
      }
    }
    group.add(v);
  };

  // Junkyard Lane wrecked cars (Map 2)
  addWreckedVehicle(-25.5, 11.5, 0.22, 'sedan');
  addWreckedVehicle(-25.8, -1.5, -0.18, 'jeep');
  addWreckedVehicle(-24.8, -11.8, 0.45, 'sedan');
  // Helicopter Courtyard burned van & truck (Map 4)
  addWreckedVehicle(24.5, 10.2, -0.42, 'van');
  addWreckedVehicle(25.2, -4.5, 0.35, 'jeep');

  // 6. Painted Shooting-Range Bullseye Targets (Canvas texture mounted on plywood boards)
  const tCanvas = document.createElement('canvas');
  tCanvas.width = 128;
  tCanvas.height = 128;
  const tCtx = tCanvas.getContext('2d');
  if (tCtx) {
    tCtx.fillStyle = '#c8b698';
    tCtx.fillRect(0, 0, 128, 128);
    const rings: [number, string][] = [
      [48, '#a83226'],
      [36, '#e5dec9'],
      [24, '#a83226'],
      [12, '#e5dec9'],
      [5, '#8c2218'],
    ];
    for (const [r, col] of rings) {
      tCtx.fillStyle = col;
      tCtx.beginPath();
      tCtx.arc(64, 64, r, 0, Math.PI * 2);
      tCtx.fill();
    }
  }
  const bullseyeTex = trackTex(new THREE.CanvasTexture(tCanvas));
  bullseyeTex.colorSpace = THREE.SRGBColorSpace;
  const bullseyeMat = trackMat(
    new THREE.MeshStandardMaterial({ map: bullseyeTex, roughness: 0.9, metalness: 0.02 }),
  );
  const targetGeo = trackGeo(new THREE.PlaneGeometry(1.15, 1.15));
  const targetSpots: [number, number, number, number][] = [
    [-10.5, 1.35, 16.08, Math.PI],
    [9.5, 1.35, 16.08, Math.PI],
    [10.2, 1.4, -2.0, -Math.PI / 2],
    [-13.35, 1.4, 2.5, Math.PI / 2],
    [20.82, 1.4, -2.0, Math.PI / 2],
  ];
  for (const [tx, ty, tz, ry] of targetSpots) {
    const tMesh = new THREE.Mesh(targetGeo, bullseyeMat);
    tMesh.position.set(tx, ty, tz);
    tMesh.rotation.y = ry;
    group.add(tMesh);
  }
}

interface FixtureSpec {
  x: number;
  z: number;
  height: number;
  color: number;
  intensity: number;
  distance: number;
  decay: number;
  style: 'floodlight' | 'porch' | 'brazier' | 'warehouse_bay' | 'neon_pylon' | 'beacon';
  flickerAmp?: number;
  flickerSpeed?: number;
}

function findFixtureMountBase(
  x: number,
  z: number,
  colliders: MapBoxCollider[],
): { baseY: number; isRoofMount: boolean } {
  let highestTop = 0;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.h < 1.2) continue;
    const hw = c.w * 0.5 + 0.35;
    const hd = c.d * 0.5 + 0.35;
    if (x >= c.x - hw && x <= c.x + hw && z >= c.z - hd && z <= c.z + hd) {
      const top = c.y + c.h;
      if (top > highestTop) highestTop = top;
    }
  }
  return { baseY: highestTop, isRoofMount: highestTop > 0.1 };
}

/**
 * Places 4-6 strategic biome-tuned dynamic PointLights with matching emissive architectural
 * light-housing geometry (dockyard floodlights, porch lamps, bazaar braziers, industrial bay lights,
 * concourse neons, arctic/coastal beacons) that toggle cleanly via settings.dynamicLighting.
 */
function buildBiomeFixtureLights(
  group: THREE.Group,
  layout: MapLayoutData,
  darkSteelMat: THREE.Material,
  galvSteelMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  initialEnabled: boolean,
): {
  fixtureLights: THREE.PointLight[];
  updateLights: (timeSec: number, enabled: boolean) => void;
} {
  const { preset, colliders } = layout;
  const spanX = preset.bounds.maxX - preset.bounds.minX;
  const spanZ = preset.bounds.maxZ - preset.bounds.minZ;

  const specs: FixtureSpec[] = [];

  if (preset.id === 'ironbox') {
    // North Sea Port dockyard warm sodium floodlights + cool deck safety worklights
    const qx = spanX * 0.35;
    const qz = spanZ * 0.35;
    specs.push(
      { x: -qx, z: -qz, height: 6.8, color: 0xffb85c, intensity: 28, distance: 28, decay: 1.55, style: 'floodlight' },
      { x: qx, z: -qz, height: 6.8, color: 0xffb85c, intensity: 28, distance: 28, decay: 1.55, style: 'floodlight' },
      { x: qx, z: qz, height: 6.8, color: 0xffb85c, intensity: 28, distance: 28, decay: 1.55, style: 'floodlight' },
      { x: -qx, z: qz, height: 6.8, color: 0xffb85c, intensity: 28, distance: 28, decay: 1.55, style: 'floodlight' },
      { x: -spanX * 0.42, z: 0, height: 5.2, color: 0x7dd3fc, intensity: 16, distance: 20, decay: 1.6, style: 'beacon' },
      { x: spanX * 0.42, z: 0, height: 5.2, color: 0x7dd3fc, intensity: 16, distance: 20, decay: 1.6, style: 'beacon' },
    );
  } else if (preset.id === 'culdesac') {
    // Suburban street & warm residential porch lamps
    const sx = spanX * 0.28;
    const sz = spanZ * 0.32;
    specs.push(
      { x: -sx, z: -sz, height: 4.5, color: 0xffd088, intensity: 22, distance: 24, decay: 1.6, style: 'porch' },
      { x: 0, z: -spanZ * 0.36, height: 5.0, color: 0xffd89c, intensity: 24, distance: 25, decay: 1.6, style: 'porch' },
      { x: sx, z: -sz, height: 4.5, color: 0xffd088, intensity: 22, distance: 24, decay: 1.6, style: 'porch' },
      { x: -sx, z: sz, height: 4.5, color: 0xffd088, intensity: 22, distance: 24, decay: 1.6, style: 'porch' },
      { x: 0, z: spanZ * 0.36, height: 5.0, color: 0xffd89c, intensity: 24, distance: 25, decay: 1.6, style: 'porch' },
      { x: sx, z: sz, height: 4.5, color: 0xffd088, intensity: 22, distance: 24, decay: 1.6, style: 'porch' },
    );
  } else if (preset.id === 'bazaar') {
    // Glowing desert brass lantern braziers with warm firelight flicker
    specs.push(
      { x: -11, z: -10, height: 3.1, color: 0xff9a3c, intensity: 26, distance: 24, decay: 1.55, style: 'brazier', flickerAmp: 0.16, flickerSpeed: 6.4 },
      { x: 11, z: -10, height: 3.1, color: 0xff9a3c, intensity: 26, distance: 24, decay: 1.55, style: 'brazier', flickerAmp: 0.14, flickerSpeed: 7.2 },
      { x: -11, z: 10, height: 3.1, color: 0xff9a3c, intensity: 26, distance: 24, decay: 1.55, style: 'brazier', flickerAmp: 0.15, flickerSpeed: 5.8 },
      { x: 11, z: 10, height: 3.1, color: 0xff9a3c, intensity: 26, distance: 24, decay: 1.55, style: 'brazier', flickerAmp: 0.17, flickerSpeed: 6.9 },
      { x: 0, z: -18, height: 3.6, color: 0xffb35c, intensity: 24, distance: 24, decay: 1.55, style: 'brazier', flickerAmp: 0.12, flickerSpeed: 5.2 },
      { x: 0, z: 18, height: 3.6, color: 0xffb35c, intensity: 24, distance: 24, decay: 1.55, style: 'brazier', flickerAmp: 0.12, flickerSpeed: 5.6 },
    );
  } else if (preset.biome === 'warehouse') {
    // Overhead industrial high-bay fluorescent & sodium loading-bay lights
    specs.push(
      { x: -16, z: -14, height: 8.5, color: 0xdbeafe, intensity: 34, distance: 34, decay: 1.5, style: 'warehouse_bay' },
      { x: 0, z: -14, height: 8.5, color: 0xffcc7a, intensity: 32, distance: 32, decay: 1.5, style: 'warehouse_bay' },
      { x: 16, z: -14, height: 8.5, color: 0xdbeafe, intensity: 34, distance: 34, decay: 1.5, style: 'warehouse_bay', flickerAmp: 0.08, flickerSpeed: 19.0 },
      { x: -16, z: 14, height: 8.5, color: 0xdbeafe, intensity: 34, distance: 34, decay: 1.5, style: 'warehouse_bay' },
      { x: 0, z: 14, height: 8.5, color: 0xffcc7a, intensity: 32, distance: 32, decay: 1.5, style: 'warehouse_bay' },
      { x: 16, z: 14, height: 8.5, color: 0xdbeafe, intensity: 34, distance: 34, decay: 1.5, style: 'warehouse_bay' },
    );
  } else if (preset.id === 'neon_terminal') {
    // Cyber-tactical Tokyo concourse neon light pylons (cyan + amber accents)
    const nx = spanX * 0.3;
    const nz = spanZ * 0.28;
    specs.push(
      { x: -nx, z: -nz, height: 4.4, color: 0x38bdf8, intensity: 32, distance: 28, decay: 1.5, style: 'neon_pylon' },
      { x: 0, z: -spanZ * 0.34, height: 4.8, color: 0xf59e0b, intensity: 28, distance: 26, decay: 1.5, style: 'neon_pylon' },
      { x: nx, z: -nz, height: 4.4, color: 0x38bdf8, intensity: 32, distance: 28, decay: 1.5, style: 'neon_pylon' },
      { x: -nx, z: nz, height: 4.4, color: 0x38bdf8, intensity: 32, distance: 28, decay: 1.5, style: 'neon_pylon' },
      { x: 0, z: spanZ * 0.34, height: 4.8, color: 0xf59e0b, intensity: 28, distance: 26, decay: 1.5, style: 'neon_pylon' },
      { x: nx, z: nz, height: 4.4, color: 0x38bdf8, intensity: 32, distance: 28, decay: 1.5, style: 'neon_pylon' },
    );
  } else if (preset.biome === 'arctic') {
    // Svalbard listening post cool ice floodlights + warm shelter beacons
    const ax = spanX * 0.3;
    const az = spanZ * 0.3;
    specs.push(
      { x: -ax, z: -az, height: 6.2, color: 0x7dd3fc, intensity: 24, distance: 26, decay: 1.55, style: 'floodlight' },
      { x: ax, z: -az, height: 6.2, color: 0xffaa4c, intensity: 24, distance: 25, decay: 1.55, style: 'beacon' },
      { x: ax, z: az, height: 6.2, color: 0x7dd3fc, intensity: 24, distance: 26, decay: 1.55, style: 'floodlight' },
      { x: -ax, z: az, height: 6.2, color: 0xffaa4c, intensity: 24, distance: 25, decay: 1.55, style: 'beacon' },
      { x: 0, z: 0, height: 5.5, color: 0xbae6fd, intensity: 20, distance: 24, decay: 1.6, style: 'beacon' },
    );
  } else if (preset.biome === 'desert') {
    // Desert derrick / outpost warm worklights & flare glow
    const dx = spanX * 0.32;
    const dz = spanZ * 0.32;
    specs.push(
      { x: -dx, z: -dz, height: 5.4, color: 0xffa43c, intensity: 26, distance: 26, decay: 1.55, style: 'floodlight', flickerAmp: 0.09, flickerSpeed: 5.5 },
      { x: dx, z: -dz, height: 5.4, color: 0xffb85c, intensity: 26, distance: 26, decay: 1.55, style: 'floodlight' },
      { x: dx, z: dz, height: 5.4, color: 0xffa43c, intensity: 26, distance: 26, decay: 1.55, style: 'floodlight', flickerAmp: 0.09, flickerSpeed: 6.1 },
      { x: -dx, z: dz, height: 5.4, color: 0xffb85c, intensity: 26, distance: 26, decay: 1.55, style: 'floodlight' },
      { x: 0, z: 0, height: 6.5, color: 0xff8c2b, intensity: 24, distance: 26, decay: 1.55, style: 'beacon', flickerAmp: 0.14, flickerSpeed: 7.4 },
    );
  } else if (preset.biome === 'coastal') {
    // Maritime harbor pier sodium lamps + cyan navigation beacon
    const cx = spanX * 0.32;
    const cz = spanZ * 0.3;
    specs.push(
      { x: -cx, z: -cz, height: 6.4, color: 0xffc06a, intensity: 26, distance: 28, decay: 1.55, style: 'floodlight' },
      { x: cx, z: -cz, height: 6.4, color: 0xffc06a, intensity: 26, distance: 28, decay: 1.55, style: 'floodlight' },
      { x: cx, z: cz, height: 6.4, color: 0xffc06a, intensity: 26, distance: 28, decay: 1.55, style: 'floodlight' },
      { x: -cx, z: cz, height: 6.4, color: 0xffc06a, intensity: 26, distance: 28, decay: 1.55, style: 'floodlight' },
      { x: 0, z: 0, height: 5.8, color: 0x38bdf8, intensity: 20, distance: 24, decay: 1.6, style: 'beacon' },
    );
  } else {
    // Urban rooftop / forest proving grounds tactical worklights & amber beacons
    const ux = spanX * 0.32;
    const uz = spanZ * 0.3;
    const isUrban = preset.biome === 'urban';
    specs.push(
      { x: -ux, z: -uz, height: 5.8, color: isUrban ? 0x93c5fd : 0xffe2a8, intensity: 24, distance: 26, decay: 1.55, style: 'floodlight' },
      { x: ux, z: -uz, height: 5.8, color: isUrban ? 0xf59e0b : 0xffe2a8, intensity: 24, distance: 26, decay: 1.55, style: isUrban ? 'beacon' : 'floodlight' },
      { x: ux, z: uz, height: 5.8, color: isUrban ? 0x93c5fd : 0xffe2a8, intensity: 24, distance: 26, decay: 1.55, style: 'floodlight' },
      { x: -ux, z: uz, height: 5.8, color: isUrban ? 0xf59e0b : 0xffe2a8, intensity: 24, distance: 26, decay: 1.55, style: isUrban ? 'beacon' : 'floodlight' },
      { x: 0, z: 0, height: 6.2, color: isUrban ? 0xf59e0b : 0xffd27d, intensity: 20, distance: 24, decay: 1.6, style: 'beacon', flickerAmp: isUrban ? 0.25 : 0, flickerSpeed: 2.2 },
    );
  }

  // Shared light-housing geometries
  const poleSlimGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.085, 1, 8));
  const hoodBoxGeo = trackGeo(new THREE.BoxGeometry(0.74, 0.24, 0.42));
  const lensBoxGeo = trackGeo(new THREE.BoxGeometry(0.64, 0.09, 0.34));
  const lanternGlobeGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.12, 0.34, 8));
  const lanternCapGeo = trackGeo(new THREE.ConeGeometry(0.24, 0.16, 8));
  const brazierBowlGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.18, 0.28, 10));
  const emberCoreGeo = trackGeo(new THREE.DodecahedronGeometry(0.22, 0));
  const pylonFrameGeo = trackGeo(new THREE.BoxGeometry(0.34, 2.6, 0.22));
  const pylonStripGeo = trackGeo(new THREE.BoxGeometry(0.14, 2.25, 0.26));
  const beaconCageGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.32, 10));

  const fixtureLights: THREE.PointLight[] = [];
  const animatedFixtures: {
    light: THREE.PointLight;
    baseIntensity: number;
    flickerAmp: number;
    flickerSpeed: number;
    phase: number;
    emissiveMat: THREE.MeshStandardMaterial;
  }[] = [];

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const emissiveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: sp.color,
        emissive: sp.color,
        emissiveIntensity: initialEnabled ? 1.9 : 0.45,
        roughness: 0.2,
        metalness: 0.1,
      }),
    );

    let lightY = sp.height;

    if (sp.style === 'warehouse_bay') {
      // Suspended industrial bay reflector below warehouse ceiling truss
      const shade = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.62, 0.32, 12)), darkSteelMat);
      shade.position.set(sp.x, sp.height + 0.35, sp.z);
      group.add(shade);

      const emitter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 12)), emissiveMat);
      emitter.position.set(sp.x, sp.height + 0.18, sp.z);
      group.add(emitter);
      lightY = sp.height - 0.15;
    } else {
      const mount = findFixtureMountBase(sp.x, sp.z, colliders);
      const targetTopY = mount.isRoofMount
        ? mount.baseY + (sp.style === 'neon_pylon' ? 2.7 : 1.45)
        : sp.height;
      const shaftH = Math.max(0.6, targetTopY - mount.baseY);

      if (sp.style === 'neon_pylon') {
        const pylonY = mount.baseY + Math.min(shaftH * 0.5, 1.8) + (mount.isRoofMount ? 0.1 : 0.6);
        const frame = new THREE.Mesh(pylonFrameGeo, galvSteelMat);
        frame.position.set(sp.x, pylonY, sp.z);
        frame.rotation.y = Math.atan2(-sp.x, -sp.z);
        group.add(frame);

        const strip = new THREE.Mesh(pylonStripGeo, emissiveMat);
        strip.position.set(sp.x, pylonY, sp.z);
        strip.rotation.y = frame.rotation.y;
        group.add(strip);
        lightY = pylonY + 0.35;
      } else if (sp.style === 'brazier') {
        const post = new THREE.Mesh(poleSlimGeo, darkSteelMat);
        post.scale.set(1.1, shaftH, 1.1);
        post.position.set(sp.x, mount.baseY + shaftH * 0.5, sp.z);
        group.add(post);

        const bowl = new THREE.Mesh(brazierBowlGeo, darkSteelMat);
        bowl.position.set(sp.x, targetTopY, sp.z);
        group.add(bowl);

        const ember = new THREE.Mesh(emberCoreGeo, emissiveMat);
        ember.position.set(sp.x, targetTopY + 0.18, sp.z);
        group.add(ember);
        lightY = targetTopY + 0.55;
      } else if (sp.style === 'porch') {
        const post = new THREE.Mesh(poleSlimGeo, darkSteelMat);
        post.scale.set(0.95, shaftH, 0.95);
        post.position.set(sp.x, mount.baseY + shaftH * 0.5, sp.z);
        group.add(post);

        const globe = new THREE.Mesh(lanternGlobeGeo, emissiveMat);
        globe.position.set(sp.x, targetTopY + 0.12, sp.z);
        group.add(globe);

        const cap = new THREE.Mesh(lanternCapGeo, darkSteelMat);
        cap.position.set(sp.x, targetTopY + 0.35, sp.z);
        group.add(cap);
        lightY = targetTopY + 0.05;
      } else if (sp.style === 'beacon') {
        const post = new THREE.Mesh(poleSlimGeo, galvSteelMat);
        post.scale.set(1.0, shaftH, 1.0);
        post.position.set(sp.x, mount.baseY + shaftH * 0.5, sp.z);
        group.add(post);

        const bulb = new THREE.Mesh(beaconCageGeo, emissiveMat);
        bulb.position.set(sp.x, targetTopY + 0.14, sp.z);
        group.add(bulb);

        const topCap = new THREE.Mesh(lanternCapGeo, darkSteelMat);
        topCap.position.set(sp.x, targetTopY + 0.34, sp.z);
        group.add(topCap);
        lightY = targetTopY + 0.1;
      } else {
        // Industrial dockyard / tactical floodlight mast
        const post = new THREE.Mesh(poleSlimGeo, galvSteelMat);
        post.scale.set(1.2, shaftH, 1.2);
        post.position.set(sp.x, mount.baseY + shaftH * 0.5, sp.z);
        group.add(post);

        const yawToCenter = Math.atan2(-sp.x, -sp.z);
        const hood = new THREE.Mesh(hoodBoxGeo, darkSteelMat);
        hood.position.set(sp.x, targetTopY + 0.08, sp.z);
        hood.rotation.set(0.28, yawToCenter, 0);
        group.add(hood);

        const lens = new THREE.Mesh(lensBoxGeo, emissiveMat);
        lens.position.set(sp.x, targetTopY - 0.04, sp.z);
        lens.rotation.set(0.28, yawToCenter, 0);
        group.add(lens);
        lightY = targetTopY - 0.32;
      }
    }

    const ptLight = new THREE.PointLight(sp.color, initialEnabled ? sp.intensity : 0, sp.distance, sp.decay);
    ptLight.position.set(sp.x, lightY, sp.z);
    ptLight.visible = initialEnabled;
    group.add(ptLight);
    fixtureLights.push(ptLight);

    animatedFixtures.push({
      light: ptLight,
      baseIntensity: sp.intensity,
      flickerAmp: sp.flickerAmp ?? 0,
      flickerSpeed: sp.flickerSpeed ?? 0,
      phase: i * 1.73,
      emissiveMat,
    });
  }

  let lastEnabled = initialEnabled;
  const updateLights = (timeSec: number, enabled: boolean) => {
    const toggled = enabled !== lastEnabled;
    lastEnabled = enabled;
    for (let i = 0; i < animatedFixtures.length; i++) {
      const f = animatedFixtures[i];
      if (!enabled) {
        if (toggled || f.light.visible) {
          f.light.visible = false;
          f.light.intensity = 0;
          f.emissiveMat.emissiveIntensity = 0.42;
        }
        continue;
      }
      if (!f.light.visible) {
        f.light.visible = true;
      }
      if (f.flickerAmp > 0) {
        const wave =
          Math.sin(timeSec * f.flickerSpeed + f.phase) * 0.65 +
          Math.sin(timeSec * (f.flickerSpeed * 1.93) + f.phase * 2.1) * 0.35;
        const mult = 1 + wave * f.flickerAmp;
        f.light.intensity = f.baseIntensity * mult;
        f.emissiveMat.emissiveIntensity = 1.85 * mult;
      } else if (toggled || f.light.intensity !== f.baseIntensity) {
        f.light.intensity = f.baseIntensity;
        f.emissiveMat.emissiveIntensity = 1.9;
      }
    }
  };

  return { fixtureLights, updateLights };
}

/**
 * Generates a soft radial alpha sprite texture for atmospheric dust motes, snow flurries, and ash.
 */
function createAtmosphericParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.38, 'rgba(255,255,255,0.52)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.14)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a single-draw-call THREE.Points atmospheric particle field tuned per map biome:
 * - arctic: crisp drifting snow flurries
 * - desert: sunlit drifting sand & dust motes
 * - warehouse: suspended industrial air dust
 * - industrial / coastal / urban: drifting dockyard haze / neon mist / ash embers
 * - suburb / forest: warm sunlit dust/pollen motes
 */
function buildAtmosphericParticles(
  layout: MapLayoutData,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T,
  rand: () => number,
  initialVisible: boolean,
): {
  dustPoints: THREE.Points;
  step: (dt: number, timeSec: number, visible: boolean) => void;
} {
  const { preset } = layout;
  const minX = preset.bounds.minX - 4;
  const maxX = preset.bounds.maxX + 4;
  const minZ = preset.bounds.minZ - 4;
  const maxZ = preset.bounds.maxZ + 4;
  const maxY = preset.biome === 'warehouse' ? 8.6 : 13.5;

  let count = 180;
  let colorHex = 0xdbe5f0;
  let size = 0.16;
  let opacity = 0.42;
  let fallSpeed = 0.14;
  let driftX = 0.35;
  let driftZ = 0.22;
  let swayAmp = 0.28;

  if (preset.biome === 'arctic') {
    count = 260;
    colorHex = 0xf0f8ff;
    size = 0.22;
    opacity = 0.78;
    fallSpeed = 1.45;
    driftX = 0.95;
    driftZ = 0.55;
    swayAmp = 0.52;
  } else if (preset.biome === 'desert') {
    count = 220;
    colorHex = 0xf2d3a2;
    size = 0.18;
    opacity = 0.48;
    fallSpeed = 0.08;
    driftX = 1.25;
    driftZ = 0.45;
    swayAmp = 0.35;
  } else if (preset.biome === 'warehouse') {
    count = 160;
    colorHex = 0xcbd8e6;
    size = 0.13;
    opacity = 0.35;
    fallSpeed = 0.06;
    driftX = 0.16;
    driftZ = 0.12;
    swayAmp = 0.2;
  } else if (preset.id === 'neon_terminal') {
    count = 190;
    colorHex = 0x8cd8ff;
    size = 0.15;
    opacity = 0.42;
    fallSpeed = 0.28;
    driftX = 0.32;
    driftZ = -0.25;
    swayAmp = 0.25;
  } else if (preset.biome === 'suburb' || preset.biome === 'forest') {
    count = 170;
    colorHex = 0xfdf2d4;
    size = 0.14;
    opacity = 0.38;
    fallSpeed = 0.1;
    driftX = 0.38;
    driftZ = 0.24;
    swayAmp = 0.32;
  }

  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);

  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  for (let i = 0; i < count; i++) {
    positions[i * 3] = minX + rand() * spanX;
    positions[i * 3 + 1] = 0.35 + rand() * (maxY - 0.35);
    positions[i * 3 + 2] = minZ + rand() * spanZ;
    phases[i] = rand() * Math.PI * 2;
    speeds[i] = 0.65 + rand() * 0.7;
  }

  const geo = trackGeo(new THREE.BufferGeometry());
  const posAttr = new THREE.BufferAttribute(positions, 3);
  geo.setAttribute('position', posAttr);

  const spriteTex = trackTex(createAtmosphericParticleTexture());
  const mat = trackMat(
    new THREE.PointsMaterial({
      color: colorHex,
      map: spriteTex,
      size,
      transparent: true,
      opacity,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );

  const dustPoints = new THREE.Points(geo, mat);
  dustPoints.frustumCulled = false;
  dustPoints.visible = initialVisible;

  const step = (dt: number, timeSec: number, visible: boolean) => {
    dustPoints.visible = visible;
    if (!visible) return;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const spd = speeds[i];
      const ph = phases[i];

      let x = arr[idx] + (driftX * spd + Math.sin(timeSec * 0.9 + ph) * swayAmp) * dt;
      let y = arr[idx + 1] - fallSpeed * spd * dt + Math.cos(timeSec * 0.7 + ph) * 0.08 * dt;
      let z = arr[idx + 2] + (driftZ * spd + Math.cos(timeSec * 0.8 + ph) * swayAmp) * dt;

      if (x > maxX) x -= spanX;
      else if (x < minX) x += spanX;
      if (z > maxZ) z -= spanZ;
      else if (z < minZ) z += spanZ;
      if (y < 0.25) y = maxY - 0.1;
      else if (y > maxY) y = 0.35;

      arr[idx] = x;
      arr[idx + 1] = y;
      arr[idx + 2] = z;
    }
    posAttr.needsUpdate = true;
  };

  return { dustPoints, step };
}

let sharedContactShadowTex: THREE.CanvasTexture | null = null;
function getAvatarContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (sharedContactShadowTex) return sharedContactShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  sharedContactShadowTex = new THREE.CanvasTexture(c);
  sharedContactShadowTex.needsUpdate = true;
  return sharedContactShadowTex;
}

export interface OperatorAvatarOptions {
  isBot?: boolean;
  operatorId?: OperatorId;
  botSkinId?: BotSkinId;
  botIndex?: number;
  enableShadows?: boolean;
}

/**
 * Builds a hyper-realistic, grounded directional soldier avatar (for AI bots & remote players)
 * powered by visualRegistry.ts multi-angle reference textures. Zero primitive box/capsule limbs.
 * Pivoted strictly at bottom-center (y = 0) with radial ground contact shadow, subtle faction
 * readability accent, camera-aware front/rear texture switching, walk/strafe sway, crouch
 * compression, hit-flash, and thermal FLIR signature support.
 */
export function buildOperatorAvatar(
  team: TeamId,
  optionsOrShadows: boolean | OperatorAvatarOptions = true,
): {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headMesh: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  operatorId?: OperatorId;
  botSkinId?: BotSkinId;
  setHighlightState: (hitFlash: boolean, thermalEnemy: boolean) => void;
  updateAnimation: (
    dt: number,
    moveSpeed: number,
    cameraPos?: THREE.Vector3,
    crouched?: boolean,
  ) => void;
  dispose: () => void;
} {
  const opts: OperatorAvatarOptions =
    typeof optionsOrShadows === 'boolean'
      ? { enableShadows: optionsOrShadows }
      : optionsOrShadows;

  const isBot = opts.isBot !== false;
  const resolvedOperatorId = sanitizeOperatorId(opts.operatorId ?? DEFAULT_OPERATOR_ID);
  const resolvedBotSkin = opts.botSkinId ?? getBotSkinForIndex(opts.botIndex ?? 0).id;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const billboardGroup = new THREE.Group();
  bodyGroup.add(billboardGroup);
  root.add(bodyGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const tm = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const isAlpha = team === 'alpha';
  const skinKey = isBot ? resolvedBotSkin : resolvedOperatorId;
  const skinColors: Record<string, { uniform: number; vest: number; accent: number; visor: number }> = {
    spector_recon: { uniform: 0x384635, vest: 0x222920, accent: 0x8ca478, visor: 0x86efac },
    bot_spector: { uniform: 0x384635, vest: 0x222920, accent: 0x8ca478, visor: 0x86efac },
    vanguard_breacher: { uniform: 0x6e583f, vest: 0x3c3024, accent: 0xc98a2c, visor: 0xf59e0b },
    bot_vanguard: { uniform: 0x6e583f, vest: 0x3c3024, accent: 0xc98a2c, visor: 0xf59e0b },
    ironclad_heavy: { uniform: 0x58554c, vest: 0x2f2e2a, accent: 0xc8b58a, visor: 0xfbbf24 },
    bot_ironclad: { uniform: 0x58554c, vest: 0x2f2e2a, accent: 0xc8b58a, visor: 0xfbbf24 },
    shadow_infiltrator: { uniform: 0x1e242c, vest: 0x12161c, accent: 0x7d8a96, visor: 0x38bdf8 },
    bot_shadow: { uniform: 0x1e242c, vest: 0x12161c, accent: 0x7d8a96, visor: 0x38bdf8 },
    stitch_medic: { uniform: 0x452427, vest: 0x241618, accent: 0xb83a2d, visor: 0xf87171 },
    bot_stitch: { uniform: 0x452427, vest: 0x241618, accent: 0xb83a2d, visor: 0xf87171 },
  };
  const pal = skinColors[skinKey] ?? (isAlpha ? skinColors.spector_recon : skinColors.stitch_medic);
  const factionHex = isAlpha ? 0x8ca478 : 0xd46255;

  const contactTex = getAvatarContactShadowTexture();
  const shadowDisc = new THREE.Mesh(
    tg(new THREE.CircleGeometry(0.5, 24)),
    tm(
      new THREE.MeshBasicMaterial({
        map: contactTex ?? undefined,
        color: contactTex ? 0xffffff : 0x000000,
        transparent: true,
        opacity: contactTex ? 0.65 : 0.4,
        depthWrite: false,
      }),
    ),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  const factionRing = new THREE.Mesh(
    tg(new THREE.RingGeometry(0.39, 0.43, 28)),
    tm(
      new THREE.MeshBasicMaterial({
        color: factionHex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
  );
  factionRing.rotation.x = -Math.PI / 2;
  factionRing.position.y = 0.019;
  root.add(factionRing);

  // Articulated 3D walking operator fallback (active while rigged Soldier.glb loads)
  const uniformMat = tm(new THREE.MeshStandardMaterial({ color: pal.uniform, roughness: 0.8, metalness: 0.12 }));
  const vestMat = tm(new THREE.MeshStandardMaterial({ color: pal.vest, roughness: 0.66, metalness: 0.24 }));
  const accentMat = tm(
    new THREE.MeshStandardMaterial({
      color: pal.accent,
      roughness: 0.36,
      metalness: 0.5,
      emissive: pal.accent,
      emissiveIntensity: 0.35,
    }),
  );
  const helmetMat = tm(new THREE.MeshStandardMaterial({ color: 0x232832, roughness: 0.46, metalness: 0.45 }));
  const visorMat = tm(
    new THREE.MeshStandardMaterial({
      color: pal.visor,
      roughness: 0.14,
      metalness: 0.88,
      emissive: pal.visor,
      emissiveIntensity: 0.45,
    }),
  );
  const gunMat = tm(new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.38, metalness: 0.8 }));

  const torso = new THREE.Mesh(tg(new THREE.BoxGeometry(0.42, 0.56, 0.24)), uniformMat);
  torso.position.set(0, 1.06, 0);
  const vest = new THREE.Mesh(tg(new THREE.BoxGeometry(0.46, 0.42, 0.29)), vestMat);
  vest.position.set(0, 1.09, 0);
  const collarBadge = new THREE.Mesh(tg(new THREE.BoxGeometry(0.18, 0.06, 0.31)), accentMat);
  collarBadge.position.set(0, 1.24, 0);
  const headMesh = new THREE.Mesh(tg(new THREE.SphereGeometry(0.145, 14, 12)), helmetMat);
  headMesh.position.set(0, 1.54, 0);
  const visor = new THREE.Mesh(tg(new THREE.BoxGeometry(0.22, 0.07, 0.14)), visorMat);
  visor.position.set(0, 1.54, -0.09);

  const legGeo = tg(new THREE.CapsuleGeometry(0.085, 0.56, 6, 10));
  const leftLeg = new THREE.Mesh(legGeo, uniformMat);
  leftLeg.position.set(-0.12, 0.39, 0);
  const rightLeg = new THREE.Mesh(legGeo, uniformMat);
  rightLeg.position.set(0.12, 0.39, 0);

  const armGeo = tg(new THREE.CapsuleGeometry(0.068, 0.42, 6, 10));
  const leftArm = new THREE.Mesh(armGeo, uniformMat);
  leftArm.position.set(-0.29, 1.05, -0.1);
  leftArm.rotation.x = 0.65;
  const rightArm = new THREE.Mesh(armGeo, uniformMat);
  rightArm.position.set(0.29, 1.05, -0.1);
  rightArm.rotation.x = 0.65;

  const rifle = new THREE.Mesh(tg(new THREE.BoxGeometry(0.06, 0.09, 0.62)), gunMat);
  rifle.position.set(0.16, 1.12, -0.34);

  billboardGroup.add(torso, vest, collarBadge, headMesh, visor, leftLeg, rightLeg, leftArm, rightArm, rifle);

  const sharedTex = getSharedCombatTextures();
  const muzzleFlash = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(0.32, 0.32)),
    tm(
      new THREE.MeshBasicMaterial({
        map: sharedTex.muzzleStar,
        color: 0xffd27d,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
  );
  muzzleFlash.position.set(0.16, 1.15, -0.72);
  muzzleFlash.visible = false;
  bodyGroup.add(muzzleFlash);

  // Mount real 3D soldier GLB matching the chosen operator or animated 3D Combine bot model
  let disposed = false;
  let riggedCtrl: RiggedSoldierController | null = null;
  if (typeof window !== 'undefined') {
    void preloadOperatorSoldierTemplate(skinKey).then((gltf) => {
      if (disposed || !gltf) return;
      const ctrl = createRiggedSoldierInstance(gltf, team, opts.enableShadows !== false, skinKey);
      riggedCtrl = ctrl;
      billboardGroup.visible = false;
      bodyGroup.add(ctrl.group);
    });
  }

  let walkPhase = Math.random() * Math.PI * 2;
  let crouchBlend = 0;
  const thermalColor = new THREE.Color(0xff7b1a);
  const whiteColor = new THREE.Color(0xffffff);
  const zeroColor = new THREE.Color(0x000000);

  const setHighlightState = (hitFlash: boolean, thermalEnemy: boolean) => {
    const applyToMat = (m: THREE.Material) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) return;
      if (hitFlash) {
        m.emissive.copy(whiteColor);
        m.emissiveIntensity = 0.65;
      } else if (thermalEnemy) {
        m.emissive.copy(thermalColor);
        m.emissiveIntensity = 0.95;
      } else if (m !== accentMat && m !== visorMat) {
        m.emissive.copy(zeroColor);
        m.emissiveIntensity = 0;
      }
    };
    if (riggedCtrl) {
      riggedCtrl.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const mat = (o as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach(applyToMat);
          else if (mat) applyToMat(mat);
        }
      });
    } else {
      applyToMat(uniformMat);
      applyToMat(vestMat);
      applyToMat(helmetMat);
    }
  };

  const updateAnimation = (
    dt: number,
    moveSpeed: number,
    _cameraPos?: THREE.Vector3,
    crouched = false,
  ) => {
    if (riggedCtrl) {
      riggedCtrl.setState(moveSpeed > 4.2 ? 'run' : moveSpeed > 0.35 ? 'walk' : 'idle');
      riggedCtrl.update(dt);
    } else if (moveSpeed > 0.35) {
      walkPhase += dt * Math.min(13, Math.max(5.5, moveSpeed * 2.2));
      const swing = Math.sin(walkPhase) * 0.55;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      billboardGroup.position.y = Math.abs(Math.sin(walkPhase)) * 0.04;
    } else {
      leftLeg.rotation.x *= Math.exp(-dt * 10);
      rightLeg.rotation.x *= Math.exp(-dt * 10);
      billboardGroup.position.y *= Math.exp(-dt * 10);
    }

    const targetCrouch = crouched ? 1 : 0;
    crouchBlend += (targetCrouch - crouchBlend) * Math.min(1, dt * 12);
    bodyGroup.scale.y = 1 - crouchBlend * 0.25;

    if (muzzleFlash.visible) {
      muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    }
  };

  return {
    root,
    bodyGroup,
    headMesh,
    leftLeg,
    rightLeg,
    muzzleFlash,
    operatorId: isBot ? undefined : resolvedOperatorId,
    botSkinId: isBot ? resolvedBotSkin : undefined,
    setHighlightState,
    updateAnimation,
    dispose: () => {
      disposed = true;
      riggedCtrl?.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
