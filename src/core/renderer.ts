import * as THREE from 'three';
import type { QualityPreset } from './types';

export interface RendererInfo {
  backend: 'WebGL2' | 'WebGL1';
  webGpuAvailable: boolean;
}

/**
 * Creates the Three.js renderer.
 * Technical note: We probe WebGPU availability for diagnostics, while defaulting
 * to WebGL2 with ACES Filmic tone mapping so custom PBR materials, soft shadows,
 * fog, and sprites render reliably across desktop, mobile Safari/Android, and
 * software WebGL environments without blank-shader fallbacks.
 */
export function createGameRenderer(canvas: HTMLCanvasElement): {
  renderer: THREE.WebGLRenderer;
  info: RendererInfo;
} {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const isWebGL2 = renderer.capabilities.isWebGL2;
  const webGpuAvailable = typeof navigator !== 'undefined' && 'gpu' in navigator;

  return {
    renderer,
    info: {
      backend: isWebGL2 ? 'WebGL2' : 'WebGL1',
      webGpuAvailable,
    },
  };
}

export function applyQualitySettings(
  renderer: THREE.WebGLRenderer,
  quality: QualityPreset,
  brightness: number
): { particleScale: number; shadowSize: number; fogMultiplier: number } {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  let pixelRatio = dpr;
  let shadows = true;
  let particleScale = 1;
  let shadowSize = 1024;
  let fogMultiplier = 1;

  switch (quality) {
    case 'low':
      pixelRatio = Math.max(0.75, Math.min(dpr, 1));
      shadows = false;
      particleScale = 0.4;
      shadowSize = 512;
      fogMultiplier = 1.1;
      break;
    case 'medium':
      pixelRatio = Math.min(dpr, 1.25);
      shadows = true;
      particleScale = 0.7;
      shadowSize = 1024;
      fogMultiplier = 1.0;
      break;
    case 'high':
      pixelRatio = Math.min(dpr, 1.75);
      shadows = true;
      particleScale = 1.0;
      shadowSize = 1024;
      fogMultiplier = 1.0;
      break;
    case 'ultra':
      pixelRatio = dpr;
      shadows = true;
      particleScale = 1.35;
      shadowSize = 2048;
      fogMultiplier = 0.92;
      break;
  }

  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = shadows;
  renderer.toneMappingExposure = 0.7 + brightness * 0.85;
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  return { particleScale, shadowSize, fogMultiplier };
}
