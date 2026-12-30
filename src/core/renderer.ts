import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { QualityPreset } from './types';

export interface RendererInfo {
  backend: 'WebGL2' | 'WebGL1';
  webGpuAvailable: boolean;
}

export interface RenderPipeline {
  renderer: THREE.WebGLRenderer;
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  envTarget: THREE.WebGLRenderTarget;
  info: RendererInfo;
  useComposer: boolean;
  render: (scene: THREE.Scene, camera: THREE.Camera) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

/**
 * Creates a realistic PBR WebGL2 rendering pipeline with:
 * - Procedural HDR Image-Based Lighting (PMREMGenerator + RoomEnvironment)
 * - Soft PCF shadows & ACES Filmic tone mapping
 * - Selective UnrealBloomPass post-processing for flames, runes, and golden dawn halos
 */
export function createGameRenderer(
  canvas: HTMLCanvasElement,
  scene: THREE.Scene,
  camera: THREE.Camera
): RenderPipeline {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  // Real-time HDR environment reflections for metals, wet stone, armor, marble & gold
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  // Detect software WebGL (e.g. SwiftShader) to avoid multi-pass bloom stalling compositor
  let isSoftwareGpu = false;
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const rStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      isSoftwareGpu = /swiftshader|llvmpipe|software/i.test(rStr);
    }
  } catch {
    isSoftwareGpu = false;
  }

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  // Half-resolution bloom yields the same soft cinematic glow at ~4x lower GPU cost
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth / 2)), Math.max(1, Math.floor(window.innerHeight / 2))),
    0.28,
    0.58,
    0.85
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  const pipeline: RenderPipeline = {
    renderer,
    composer,
    bloomPass,
    envTarget,
    info: {
      backend: renderer.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL1',
      webGpuAvailable: typeof navigator !== 'undefined' && 'gpu' in navigator,
    },
    useComposer: !isSoftwareGpu,
    render: (sc, cam) => {
      if (pipeline.useComposer) {
        composer.render();
      } else {
        renderer.render(sc, cam);
      }
    },
    resize: (width, height) => {
      renderer.setSize(width, height, false);
      composer.setSize(width, height);
      bloomPass.resolution.set(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2)));
    },
    dispose: () => {
      envTarget.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };

  return pipeline;
}

export function applyQualitySettings(
  pipeline: RenderPipeline,
  quality: QualityPreset,
  brightness: number
): { particleScale: number; shadowSize: number; fogMultiplier: number } {
  const { renderer, bloomPass } = pipeline;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  let isSoftwareGpu = false;
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      isSoftwareGpu = /swiftshader|llvmpipe|software/i.test(String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ''));
    }
  } catch {
    isSoftwareGpu = false;
  }

  let pixelRatio = dpr;
  let shadows = true;
  let particleScale = 1;
  let shadowSize = 1024;
  let fogMultiplier = 1;
  let useComposer = !isSoftwareGpu;
  let bloomStrength = 0.28;

  switch (quality) {
    case 'low':
      pixelRatio = Math.max(0.75, Math.min(dpr, 1));
      shadows = false;
      particleScale = 0.45;
      shadowSize = 512;
      fogMultiplier = 1.08;
      useComposer = false;
      bloomStrength = 0;
      break;
    case 'medium':
      pixelRatio = Math.min(dpr, 1.25);
      shadows = true;
      particleScale = 0.75;
      shadowSize = 1024;
      fogMultiplier = 1.0;
      useComposer = !isSoftwareGpu;
      bloomStrength = 0.22;
      break;
    case 'high':
      pixelRatio = Math.min(dpr, 1.5);
      shadows = true;
      particleScale = 1.05;
      shadowSize = 1024;
      fogMultiplier = 0.96;
      useComposer = !isSoftwareGpu;
      bloomStrength = 0.28;
      break;
    case 'ultra':
      pixelRatio = dpr;
      shadows = true;
      particleScale = 1.4;
      shadowSize = 2048;
      fogMultiplier = 0.9;
      useComposer = !isSoftwareGpu;
      bloomStrength = 0.34;
      break;
  }

  pipeline.useComposer = useComposer;
  bloomPass.strength = bloomStrength;
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = shadows;
  renderer.toneMappingExposure = 0.74 + brightness * 0.88;
  pipeline.resize(window.innerWidth, window.innerHeight);

  return { particleScale, shadowSize, fogMultiplier };
}
