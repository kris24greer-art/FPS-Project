import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const TacticalFilmicShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.24 },
    uChromatic: { value: 0.0006 },
    uGrain: { value: 0.018 },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.06 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uChromatic;
    uniform float uGrain;
    uniform float uContrast;
    uniform float uSaturation;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist2 = dot(centered, centered);

      // Subtle radial chromatic aberration (amplified slightly on sprint / explosions)
      vec2 caOffset = centered * (uChromatic * (0.5 + dist2 * 2.2));
      float r = texture2D(tDiffuse, vUv + caOffset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - caOffset).b;
      vec3 col = vec3(r, g, b);

      // Crisp tactical contrast & subtle saturation lift
      col = (col - 0.5) * uContrast + 0.5;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Photographic lens vignette (deepens slightly during ADS / trauma)
      float vig = 1.0 - smoothstep(0.18, 0.92, dist2 * (1.55 + uVignette * 1.4));
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Ultra-fine photographic sensor grain to eliminate flat wall banding
      float grain = (rand(vUv * vec2(1280.0, 720.0) + fract(uTime * 17.3)) - 0.5) * uGrain;
      col += grain;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

/**
 * AAA Cinematic Post-Processing Pipeline:
 * RenderPass -> Subtle HDR UnrealBloomPass -> OutputPass (ACES Filmic + sRGB) ->
 * TacticalFilmicPass (micro-contrast, lens vignette, dynamic chromatic aberration, fine film grain) ->
 * Optional SMAAPass on hardware GPU.
 * Automatically falls back to direct renderer.render() on software WebGL for fast headless/CI frames.
 */
export class TacticalPostProcessor {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private filmicPass: ShaderPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private enabled: boolean;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    isSoftwareGl: boolean,
    enableAntialias: boolean,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = !isSoftwareGl;

    if (!this.enabled) return;

    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // High-threshold subtle bloom: makes muzzle flashes, optic reticles, neon pylons, and explosions glow cleanly
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
      0.22, // strength
      0.42, // radius
      0.88, // threshold (only emissive / HDR highlights bloom)
    );
    composer.addPass(bloomPass);

    // ACES Filmic tone mapping + linear->sRGB output conversion
    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    // Tactical filmic finish (contrast, lens vignette, subtle chromatic aberration, fine sensor grain)
    const filmicPass = new ShaderPass(TacticalFilmicShader);
    composer.addPass(filmicPass);

    // Crisp post-process SMAA anti-aliasing
    const smaaPass = new SMAAPass();
    smaaPass.enabled = enableAntialias;
    composer.addPass(smaaPass);

    this.composer = composer;
    this.bloomPass = bloomPass;
    this.filmicPass = filmicPass;
    this.smaaPass = smaaPass;
  }

  public setSize(width: number, height: number, pixelRatio: number): void {
    if (!this.composer) return;
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, width), Math.max(1, height));
    }
  }

  public setQuality(dynamicLighting: boolean, antialias: boolean): void {
    if (this.bloomPass) {
      this.bloomPass.enabled = dynamicLighting;
    }
    if (this.smaaPass) {
      this.smaaPass.enabled = antialias;
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled && this.composer !== null;
  }

  public render(params?: {
    timeSec?: number;
    adsFactor?: number;
    cameraTrauma?: number;
    isSprinting?: boolean;
  }): void {
    if (!this.enabled || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.filmicPass) {
      const ads = params?.adsFactor ?? 0;
      const trauma = params?.cameraTrauma ?? 0;
      const sprint = params?.isSprinting ? 1 : 0;
      this.filmicPass.uniforms.uTime.value = params?.timeSec ?? 0;
      this.filmicPass.uniforms.uVignette.value = 0.22 + ads * 0.16 + trauma * 0.18;
      this.filmicPass.uniforms.uChromatic.value = 0.0005 + sprint * 0.0008 + trauma * 0.0032;
    }
    this.composer.render();
  }

  public dispose(): void {
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.filmicPass = null;
    this.smaaPass = null;
  }
}
