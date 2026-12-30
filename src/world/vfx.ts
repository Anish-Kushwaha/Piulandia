import * as THREE from 'three';
import type { RealmTheme } from '../core/types';
import type { TextureLibrary } from '../core/textures';

export interface AmbientParticles {
  points: THREE.Points;
  update: (dt: number, t: number) => void;
}

export function createAmbientParticles(
  type: RealmTheme['particleType'],
  healed: boolean,
  scale: number,
  textures: TextureLibrary
): AmbientParticles {
  const effectiveType = healed ? 'petals' : type;
  const count = Math.max(80, Math.floor((effectiveType === 'ash' || effectiveType === 'petals' ? 280 : 190) * scale));
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 62;
    positions[i * 3 + 1] = Math.random() * 18 + 0.3;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 68;
    speeds[i] = 0.4 + Math.random() * 1.1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const colorMap: Record<RealmTheme['particleType'], string> = {
    mist: '#a8bed8',
    ash: '#cfc4be',
    firefly: '#ffe08a',
    spores: '#86e3cf',
    shards: '#f5dfa0',
    dust: '#e6deca',
    petals: '#fff0e6',
    embers: '#ff6c42',
  };

  const sizeMap: Record<RealmTheme['particleType'], number> = {
    mist: 0.9,
    ash: 0.28,
    firefly: 0.38,
    spores: 0.32,
    shards: 0.36,
    dust: 0.28,
    petals: 0.42,
    embers: 0.35,
  };

  const mat = new THREE.PointsMaterial({
    map: textures.getGlowSprite(colorMap[effectiveType]),
    color: colorMap[effectiveType],
    size: sizeMap[effectiveType],
    transparent: true,
    opacity: effectiveType === 'mist' ? 0.35 : 0.78,
    depthWrite: false,
    blending: effectiveType === 'firefly' || effectiveType === 'embers' || effectiveType === 'shards'
      ? THREE.AdditiveBlending
      : THREE.NormalBlending,
  });

  const points = new THREE.Points(geo, mat);

  const update = (dt: number, t: number) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const sp = speeds[i];

      if (effectiveType === 'embers' || effectiveType === 'spores') {
        y += sp * 1.15 * dt;
        x += Math.sin(t * 0.9 + i) * 0.35 * dt;
        if (y > 19) y = 0.2;
      } else if (effectiveType === 'ash' || effectiveType === 'petals' || effectiveType === 'dust') {
        y -= sp * (effectiveType === 'petals' ? 0.85 : 1.05) * dt;
        x += Math.sin(t * 0.7 + i * 0.5) * 0.75 * dt;
        z += Math.cos(t * 0.5 + i * 0.3) * 0.35 * dt;
        if (y < 0.15) y = 18;
      } else {
        y += Math.sin(t * 1.4 + i) * 0.28 * dt;
        x += Math.cos(t * 0.55 + i) * 0.32 * dt;
      }

      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  };

  return { points, update };
}
