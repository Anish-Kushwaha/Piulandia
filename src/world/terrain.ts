import * as THREE from 'three';
import type { RealmId } from '../core/types';
import type { PBRSet } from '../core/textures';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Fast deterministic trigonometric multi-octave FBM heightfield
function fbm(x: number, z: number, seed: number): number {
  const s1 = seed * 0.71;
  const s2 = seed * 1.37;
  let v = 0;
  v += Math.sin(x * 0.042 + s1) * Math.cos(z * 0.038 + s2) * 1.0;
  v += Math.sin((x * 0.085 - z * 0.064) + s2 * 1.9) * 0.48;
  v += Math.cos((x * 0.16 + z * 0.15) - s1 * 1.3) * 0.24;
  v += Math.sin((x * 0.31 - z * 0.28) + seed * 2.4) * 0.11;
  return v;
}

export interface FlatPad {
  x: number;
  z: number;
  radius: number;
  feather: number;
}

export interface HeightMapTerrain {
  mesh: THREE.Mesh;
  geometry: THREE.PlaneGeometry;
  sampleHeight: (x: number, z: number) => number;
  deform: (x: number, z: number, radius: number, depth: number, rimBoost?: number) => boolean;
  deformCount: () => number;
  dispose: () => void;
}

/**
 * Generates a realistic subdivided Height Map terrain with:
 * - Multi-octave FBM rolling hills, embankments, ditches, and valley contours
 * - Smoothstep-flattened road corridor, portal terrace, checkpoint pad, and hamlet cottage pads
 * - Elevation & slope-based PBR vertex color blending
 * - Real-time vertex-level Terrain Deformation (footprints, dodge trenches, slam craters, hazard blasts)
 */
export function createHeightMapTerrain(
  realmId: RealmId,
  groundPbr: PBRSet,
  baseHex: string,
  ridgeHex: string,
  healed: boolean,
  flatPads: FlatPad[]
): HeightMapTerrain {
  const size = 340;
  const segs = 112; // 112x112 = 25,088 tris — crisp height contours + fast real-time deformation
  const geometry = new THREE.PlaneGeometry(size, size, segs, segs);
  geometry.rotateX(-Math.PI / 2);

  const seed = realmId.split('').reduce((acc, ch, idx) => acc + ch.charCodeAt(0) * (idx + 3), 17);
  const amplitude =
    realmId === 'throne_hollow'
      ? healed
        ? 3.8
        : 0.7
      : realmId === 'hollow_marsh'
        ? 1.5
        : realmId === 'veil_of_sorrows'
          ? 5.2
          : realmId === 'ashfall_wastes'
            ? 4.4
            : 3.8;

  const baseHeights = new Float32Array((segs + 1) * (segs + 1));
  const deformOffsets = new Float32Array((segs + 1) * (segs + 1));

  // Analytical base height (always flattened cleanly along the central road, portal, & hamlet pads)
  const computeBaseHeight = (x: number, z: number): number => {
    // Central paved road corridor stays level so stone flagstones & arches never tilt/clip
    const roadMask = smoothstep(4.2, 14.0, Math.abs(x));
    const centerPlaza = smoothstep(6.0, 18.0, Math.hypot(x, z - 24));
    const portalMask = smoothstep(6.0, 16.0, Math.hypot(x, z + 29));
    let mask = Math.min(1, roadMask, centerPlaza, portalMask);
    if (realmId === 'throne_hollow') {
      mask *= smoothstep(14.0, 34.0, Math.hypot(x, z + 6));
    }

    for (const pad of flatPads) {
      const d = Math.hypot(x - pad.x, z - pad.z);
      if (d < pad.radius + pad.feather) {
        mask *= smoothstep(pad.radius, pad.radius + pad.feather, d);
      }
    }

    // Gentle distant perimeter rise into foothills before the horizon mountain ring
    const dist = Math.hypot(x, z);
    const rimRise = smoothstep(55, 145, dist) * (healed ? 9.5 : 13.0);

    const raw = fbm(x, z, seed) * amplitude + rimRise;
    // Keep Hollow Marsh slightly lower outside the boardwalk so reflective black water pools naturally
    if (realmId === 'hollow_marsh' && !healed) {
      return raw * mask * 0.55 - 0.12 * mask;
    }
    return raw * mask;
  };

  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const colLow = new THREE.Color(baseHex).multiplyScalar(0.86);
  const colMid = new THREE.Color(baseHex).multiplyScalar(1.06);
  const colSlope = new THREE.Color(healed ? '#7a7568' : '#36353d');
  const colRidge = new THREE.Color(ridgeHex).lerp(new THREE.Color(healed ? '#a8b08a' : '#808896'), 0.45);
  const colors = new Float32Array(posAttr.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = computeBaseHeight(x, z);
    baseHeights[i] = h;
    posAttr.setY(i, h);
  }
  geometry.computeVertexNormals();

  // Elevation + slope vertex color blend
  const normAttr = geometry.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const h = posAttr.getY(i);
    const ny = normAttr.getY(i);
    const slope = 1 - Math.max(0, Math.min(1, ny));
    const elevT = smoothstep(-0.8, 10.5, h);

    tmpColor.copy(colLow).lerp(colMid, smoothstep(-0.5, 2.2, h));
    tmpColor.lerp(colRidge, elevT * 0.65);
    tmpColor.lerp(colSlope, smoothstep(0.08, 0.34, slope) * 0.85);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.MeshStandardMaterial({
    map: groundPbr.map,
    normalMap: groundPbr.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: groundPbr.roughnessMap,
    roughness: 0.9,
    metalness: 0.05,
    vertexColors: true,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;

  const colAttr = geometry.attributes.color as THREE.BufferAttribute;
  const half = size / 2;
  const step = size / segs;
  const stride = segs + 1;
  let totalDeforms = 0;

  // Bilinear height sample including LIVE runtime deformation offsets!
  const sampleHeight = (x: number, z: number): number => {
    const gx = Math.max(0, Math.min(segs - 0.001, (x + half) / step));
    const gz = Math.max(0, Math.min(segs - 0.001, (z + half) / step));
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;

    const i00 = iz * stride + ix;
    const i10 = i00 + 1;
    const i01 = i00 + stride;
    const i11 = i01 + 1;

    const h00 = posAttr.getY(i00);
    const h10 = posAttr.getY(i10);
    const h01 = posAttr.getY(i01);
    const h11 = posAttr.getY(i11);

    const hx0 = h00 + (h10 - h00) * fx;
    const hx1 = h01 + (h11 - h01) * fx;
    return hx0 + (hx1 - hx0) * fz;
  };

  /**
   * Deforms the real 3D heightmap mesh in real time (footprints, slam craters,
   * Relic Pulse waves, dodge ruts, curse hazard detonations).
   * Returns true if vertices were modified.
   */
  const deform = (x: number, z: number, radius: number, depth: number, rimBoost = 0.25): boolean => {
    // Keep paved central cobblestone road undeformed so flagstones don't Z-fight
    if (Math.abs(x) < 3.6 && Math.abs(z) < 32) return false;

    const minX = Math.max(0, Math.floor((x - radius + half) / step));
    const maxX = Math.min(segs, Math.ceil((x + radius + half) / step));
    const minZ = Math.max(0, Math.floor((z - radius + half) / step));
    const maxZ = Math.min(segs, Math.ceil((z + radius + half) / step));

    let changed = false;
    for (let iz = minZ; iz <= maxZ; iz++) {
      for (let ix = minX; ix <= maxX; ix++) {
        const idx = iz * stride + ix;
        const vx = posAttr.getX(idx);
        const vz = posAttr.getZ(idx);
        const d = Math.hypot(vx - x, vz - z);
        if (d > radius) continue;

        const t = d / radius;
        // Center depresses downward; outer ring pushes a subtle raised earth/ash rim!
        let delta = 0;
        if (t < 0.72) {
          delta = -depth * Math.cos((t / 0.72) * (Math.PI / 2));
        } else {
          delta = depth * rimBoost * Math.sin(((t - 0.72) / 0.28) * Math.PI);
        }

        const nextOffset = Math.max(-1.65, Math.min(0.65, deformOffsets[idx] + delta));
        if (Math.abs(nextOffset - deformOffsets[idx]) > 0.002) {
          deformOffsets[idx] = nextOffset;
          posAttr.setY(idx, baseHeights[idx] + nextOffset);

          // Darken disturbed earth/ash so footprints & craters stay sharply readable
          const darken = t < 0.72 ? 0.84 : 1.06;
          colAttr.setXYZ(
            idx,
            Math.max(0.02, Math.min(1, colAttr.getX(idx) * darken)),
            Math.max(0.02, Math.min(1, colAttr.getY(idx) * darken)),
            Math.max(0.02, Math.min(1, colAttr.getZ(idx) * darken))
          );
          changed = true;
        }
      }
    }

    if (changed) {
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      geometry.computeVertexNormals();
      totalDeforms++;
    }
    return changed;
  };

  return {
    mesh,
    geometry,
    sampleHeight,
    deform,
    deformCount: () => totalDeforms,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
