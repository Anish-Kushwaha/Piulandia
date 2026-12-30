import * as THREE from 'three';
import type { BoxCollider, CircleCollider, RealmId } from '../core/types';
import type { TextureLibrary } from '../core/textures';
import {
  buildRealisticCottage,
  buildRealisticTree,
  createLeafClusterTexture,
  type AssetSwapManager,
} from './asset-swap';
import type { FlatPad } from './terrain';

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface HamletAnchor {
  x: number;
  z: number;
}

export interface WorldPopulationResult {
  hamlets: HamletAnchor[];
  updaters: Array<(t: number, dt: number) => void>;
}

/** Deterministic hamlet cottage coordinates shared between Terrain flat-pads & population. */
export const HOUSE_LAYOUT: Array<{ x: number; z: number; rot: number; scale: number }> = [
  { x: -32, z: 18, rot: 1.4, scale: 1.05 },
  { x: -42, z: 10, rot: 0.5, scale: 0.95 },
  { x: -36, z: -2, rot: -0.9, scale: 1.15 },
  { x: 32, z: 16, rot: -1.5, scale: 1.0 },
  { x: 43, z: 6, rot: -0.4, scale: 1.1 },
  { x: 35, z: -6, rot: 2.2, scale: 0.92 },
  { x: -38, z: -32, rot: 0.8, scale: 1.0 },
  { x: -26, z: -42, rot: 0.2, scale: 1.18 },
  { x: -48, z: -24, rot: 1.9, scale: 0.9 },
  { x: 36, z: -34, rot: -0.7, scale: 1.08 },
  { x: 28, z: -44, rot: -0.1, scale: 0.96 },
  { x: 48, z: -22, rot: -1.8, scale: 1.04 },
];

export function getHamletFlatPads(): FlatPad[] {
  return HOUSE_LAYOUT.map((h) => ({ x: h.x, z: h.z, radius: 5.5, feather: 8.0 }));
}

export function populateExpandedWorld(
  parent: THREE.Group,
  realmId: RealmId,
  healed: boolean,
  circles: CircleCollider[],
  boxes: BoxCollider[],
  textures: TextureLibrary,
  sampleHeight: (x: number, z: number) => number,
  assetSwap: AssetSwapManager
): WorldPopulationResult {
  const rand = makeRand(realmId.length * 919 + 421);
  const hamlets: HamletAnchor[] = [];
  const updaters: Array<(t: number, dt: number) => void> = [];

  if (realmId === 'throne_hollow' && !healed) {
    return { hamlets: [{ x: -16, z: 8 }, { x: 16, z: 8 }], updaters };
  }

  const palette: Record<
    RealmId,
    { wall: string; roof: string; trunk: string; leaf: string; grass: string; lit: string }
  > = {
    last_road: { wall: '#46454e', roof: '#22242d', trunk: '#342c27', leaf: '#2f453b', grass: '#36443d', lit: '#ffcb78' },
    ashfall_wastes: { wall: '#544942', roof: '#292220', trunk: '#2e2622', leaf: '#4b3b34', grass: '#4a403a', lit: '#ff9650' },
    hollow_marsh: { wall: '#334240', roof: '#182424', trunk: '#222e2b', leaf: '#254a42', grass: '#29453e', lit: '#f5cc78' },
    bramblewood: { wall: '#393148', roof: '#1b1629', trunk: '#292030', leaf: '#353160', grass: '#2c3d3f', lit: '#6fd8c6' },
    veil_of_sorrows: { wall: '#6e7480', roof: '#343840', trunk: '#4f535c', leaf: '#828996', grass: '#686e78', lit: '#f7dfa0' },
    bone_orchard: { wall: '#c4baa8', roof: '#423e38', trunk: '#d8cfbe', leaf: '#948b7c', grass: '#6e685e', lit: '#e8c882' },
    forgotten_piulandia: { wall: '#ece2cc', roof: '#7a5c3c', trunk: '#524032', leaf: '#5c8a56', grass: '#5b7a50', lit: '#ffe29c' },
    throne_hollow: { wall: '#ece2cc', roof: '#85653e', trunk: '#544234', leaf: '#628f5a', grass: '#5e8052', lit: '#ffe5a3' },
  };

  const p = palette[realmId];
  const wallColor = healed ? '#efe4ce' : p.wall;
  const roofColor = healed ? '#6b4c32' : p.roof;
  const trunkColor = healed ? '#543f30' : p.trunk;
  const leafColor = healed ? '#4f8248' : p.leaf;
  const grassColor = healed ? '#527848' : p.grass;

  const stonePbr = textures.getStone(`house_${realmId}`, wallColor, '#1f1e22', 2, 2, false);
  const wallMat = new THREE.MeshStandardMaterial({
    map: stonePbr.map,
    normalMap: stonePbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: stonePbr.roughnessMap,
    roughness: 0.8,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(roofColor), roughness: 0.72, metalness: 0.14 });
  const timberPbr = textures.getWood(healed ? '#5c432f' : '#2d241e', 2, 2);
  const timberMat = new THREE.MeshStandardMaterial({
    map: timberPbr.map,
    normalMap: timberPbr.normalMap,
    roughness: 0.88,
  });
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(healed ? '#ffe49e' : p.lit) });

  hamlets.push(
    { x: -36, z: 10 },
    { x: 36, z: 8 },
    { x: -34, z: -34 },
    { x: 34, z: -34 },
    { x: -18, z: 24 },
    { x: 18, z: 24 }
  );

  // 1. Place 12 swapped realistic cottages (or user-uploaded GLB 'house' override!) flush on heightmap
  for (const h of HOUSE_LAYOUT) {
    const custom = assetSwap.cloneCustom('house');
    const g = custom || buildRealisticCottage(wallMat, roofMat, timberMat, winMat);
    const y = sampleHeight(h.x, h.z);
    g.position.set(h.x, y, h.z);
    g.rotation.y = h.rot;
    g.scale.setScalar(h.scale);
    parent.add(g);

    const colRad = 3.2 * h.scale;
    boxes.push({
      minX: h.x - colRad,
      maxX: h.x + colRad,
      minZ: h.z - colRad,
      maxZ: h.z + colRad,
    });
  }

  // 2. Hamlet warm street lanterns seated on real terrain height
  const postMat = new THREE.MeshStandardMaterial({ color: 0x262226, roughness: 0.55, metalness: 0.72 });
  const lampOrbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(healed ? '#ffe6a3' : p.lit) });
  hamlets.forEach((hm, idx) => {
    const y = sampleHeight(hm.x, hm.z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 3.6, 8), postMat);
    post.position.set(hm.x, y + 1.8, hm.z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.08), postMat);
    arm.position.set(hm.x + 0.3, y + 3.45, hm.z);
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), lampOrbMat);
    bulb.position.set(hm.x + 0.55, y + 3.2, hm.z);
    parent.add(post, arm, bulb);
    if (idx < 4) {
      const lgt = new THREE.PointLight(healed ? 0xffdfa0 : new THREE.Color(p.lit), 8.5, 24, 1.48);
      lgt.position.set(hm.x + 0.55, y + 3.2, hm.z);
      parent.add(lgt);
    }
    circles.push({ x: hm.x, z: hm.z, r: 0.35 });
  });

  // 3. Swapped Realistic Branching Trees with alpha-cutout foliage clusters (or custom GLB 'tree'!)
  const barkPbr = textures.getWood(trunkColor, 1, 3);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkPbr.map,
    normalMap: barkPbr.normalMap,
    roughness: 0.92,
  });
  const leafTex = createLeafClusterTexture(leafColor);
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.78,
  });

  const treeCoords: Array<{ x: number; z: number; s: number }> = [];
  for (let i = 0; i < 64; i++) {
    const x = (rand() - 0.5) * 138;
    const z = (rand() - 0.5) * 146;
    if (Math.abs(x) < 13 && Math.abs(z) < 38) continue;
    if (Math.abs(x) < 8) continue;
    if (HOUSE_LAYOUT.some((h) => Math.hypot(x - h.x, z - h.z) < 7.2)) continue;
    treeCoords.push({ x, z, s: 0.85 + rand() * 0.8 });
  }

  treeCoords.forEach((tc, i) => {
    const custom = assetSwap.cloneCustom('tree');
    const tree = custom || buildRealisticTree(trunkMat, leafMat, i * 1.37);
    const y = sampleHeight(tc.x, tc.z);
    tree.position.set(tc.x, y - 0.15, tc.z);
    tree.scale.setScalar(tc.s);
    tree.rotation.y = rand() * Math.PI * 2;
    parent.add(tree);

    if (Math.abs(tc.x) < 70 && Math.abs(tc.z) < 76) {
      circles.push({ x: tc.x, z: tc.z, r: 0.52 * tc.s });
    }
  });

  // 4. Instanced tall grass / reed tufts flush on the height map
  const tuftCount = 420;
  const tuftGeo = new THREE.ConeGeometry(0.16, 0.95, 4);
  const tuftMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(grassColor), roughness: 0.88 });
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < tuftCount; i++) {
    const x = (rand() - 0.5) * 138;
    const z = (rand() - 0.5) * 146;
    if (Math.abs(x) < 4.5) continue;
    const s = 0.65 + rand() * 1.15;
    const y = sampleHeight(x, z);
    dummy.position.set(x, y + 0.35 * s, z);
    dummy.scale.set(s, s, s);
    dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI, (rand() - 0.5) * 0.2);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
  }
  parent.add(tufts);

  // 5. Wildflower beds in Forgotten Piulandia & Healed Piukistan
  if (realmId === 'forgotten_piulandia' || healed) {
    const fCount = 240;
    const fGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const fMat = new THREE.MeshStandardMaterial({
      color: 0xffd6e0,
      emissive: 0x45222c,
      emissiveIntensity: 0.18,
      roughness: 0.65,
    });
    const flowers = new THREE.InstancedMesh(fGeo, fMat, fCount);
    for (let i = 0; i < fCount; i++) {
      const x = (rand() - 0.5) * 116;
      const z = (rand() - 0.5) * 124;
      if (Math.abs(x) < 4.2) continue;
      dummy.position.set(x, sampleHeight(x, z) + 0.16, z);
      dummy.scale.setScalar(0.7 + rand() * 1.0);
      dummy.updateMatrix();
      flowers.setMatrixAt(i, dummy.matrix);
    }
    parent.add(flowers);
  }

  return { hamlets, updaters };
}
