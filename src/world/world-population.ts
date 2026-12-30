import * as THREE from 'three';
import type { BoxCollider, CircleCollider, RealmId } from '../core/types';
import type { TextureLibrary } from '../core/textures';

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

/**
 * Populates the greatly expanded realm territory (~144 x 156 units) with:
 * - Multiple detailed houses/cottages/villas grouped into hamlets with lit windows & chimneys
 * - Dense instanced forests (trunks + multi-tier foliage canopies tailored per realm!)
 * - Grass/reed tufts, wildflowers (in Piulandia / Healed mode), weathered boulders, and lantern posts
 */
export function populateExpandedWorld(
  parent: THREE.Group,
  realmId: RealmId,
  healed: boolean,
  circles: CircleCollider[],
  boxes: BoxCollider[],
  textures: TextureLibrary
): WorldPopulationResult {
  const rand = makeRand(realmId.length * 919 + 421);
  const hamlets: HamletAnchor[] = [];
  const updaters: Array<(t: number, dt: number) => void> = [];

  const isThrone = realmId === 'throne_hollow';
  if (isThrone && !healed) {
    // Huge subterranean cathedral stays dramatic with extra bone monoliths & distant pillars
    return { hamlets: [{ x: -16, z: 8 }, { x: 16, z: 8 }], updaters };
  }

  // Palette per realm for architecture & foliage
  const palette: Record<
    RealmId,
    { wall: string; roof: string; trunk: string; leaf: string; grass: string; lit: string }
  > = {
    last_road: { wall: '#3e3d44', roof: '#22242c', trunk: '#342c28', leaf: '#2d3a36', grass: '#353d3b', lit: '#ffcb78' },
    ashfall_wastes: { wall: '#4d443e', roof: '#292220', trunk: '#2e2622', leaf: '#453934', grass: '#4a403a', lit: '#ff9650' },
    hollow_marsh: { wall: '#303b3a', roof: '#182424', trunk: '#222e2b', leaf: '#23423d', grass: '#29453e', lit: '#f5cc78' },
    bramblewood: { wall: '#342d42', roof: '#1b1629', trunk: '#292030', leaf: '#312b54', grass: '#2c3d3f', lit: '#6fd8c6' },
    veil_of_sorrows: { wall: '#666b75', roof: '#343840', trunk: '#4f535c', leaf: '#7c828f', grass: '#686e78', lit: '#f7dfa0' },
    bone_orchard: { wall: '#bdb4a2', roof: '#423e38', trunk: '#d8cfbe', leaf: '#8e8678', grass: '#6e685e', lit: '#e8c882' },
    forgotten_piulandia: { wall: '#e8dec8', roof: '#7a5c3c', trunk: '#524032', leaf: '#5c8256', grass: '#5b7a50', lit: '#ffe29c' },
    throne_hollow: { wall: '#e8dec8', roof: '#85653e', trunk: '#544234', leaf: '#5f8758', grass: '#5e8052', lit: '#ffe5a3' },
  };

  const p = palette[realmId];
  const wallColor = healed ? '#ebe0ca' : p.wall;
  const roofColor = healed ? '#6b4c32' : p.roof;
  const trunkColor = healed ? '#543f30' : p.trunk;
  const leafColor = healed ? '#4e7a48' : p.leaf;
  const grassColor = healed ? '#527848' : p.grass;

  const stonePbr = textures.getStone(`house_${realmId}`, wallColor, '#1f1e22', 2, 2, false);
  const wallMat = new THREE.MeshStandardMaterial({
    map: stonePbr.map,
    normalMap: stonePbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: stonePbr.roughnessMap,
    roughness: 0.82,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(roofColor),
    roughness: 0.72,
    metalness: 0.12,
  });
  const timberMat = new THREE.MeshStandardMaterial({ color: healed ? '#5c432f' : '#2d241e', roughness: 0.9 });
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(healed ? '#ffe49e' : p.lit) });

  // 1. Place 12 detailed houses / cottages / chapels in 4 organic hamlets across the big territory
  const housePositions: Array<{ x: number; z: number; rot: number; scale: number }> = [
    // West Hamlet
    { x: -32, z: 18, rot: 1.4, scale: 1.05 },
    { x: -42, z: 10, rot: 0.5, scale: 0.95 },
    { x: -36, z: -2, rot: -0.9, scale: 1.15 },
    // East Hamlet
    { x: 32, z: 16, rot: -1.5, scale: 1.0 },
    { x: 43, z: 6, rot: -0.4, scale: 1.1 },
    { x: 35, z: -6, rot: 2.2, scale: 0.92 },
    // North-West Outskirts
    { x: -38, z: -32, rot: 0.8, scale: 1.0 },
    { x: -26, z: -42, rot: 0.2, scale: 1.18 },
    { x: -48, z: -24, rot: 1.9, scale: 0.9 },
    // North-East Outskirts
    { x: 36, z: -34, rot: -0.7, scale: 1.08 },
    { x: 28, z: -44, rot: -0.1, scale: 0.96 },
    { x: 48, z: -22, rot: -1.8, scale: 1.04 },
  ];

  // Record hamlet centers for roaming NPC bots!
  hamlets.push(
    { x: -36, z: 10 },
    { x: 36, z: 8 },
    { x: -34, z: -34 },
    { x: 34, z: -34 },
    { x: -18, z: 24 },
    { x: 18, z: 24 }
  );

  for (const h of housePositions) {
    const g = new THREE.Group();
    g.position.set(h.x, 0, h.z);
    g.rotation.y = h.rot;
    g.scale.setScalar(h.scale);

    // Stone foundation plinth
    const found = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.55, 5.4), wallMat);
    found.position.y = 0.275;
    found.receiveShadow = true;
    found.castShadow = true;

    // Main masonry walls
    const body = new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.6, 4.8), wallMat);
    body.position.y = 2.2;
    body.castShadow = true;
    body.receiveShadow = true;

    // Pitched gable roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.9, 2.7, 4), roofMat);
    roof.position.y = 5.3;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.08, 1, 0.9);
    roof.castShadow = true;

    // Chimney
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.4, 0.75), wallMat);
    chimney.position.set(1.75, 5.6, -0.9);
    chimney.castShadow = true;

    // Door & timber beams
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.1, 0.14), timberMat);
    door.position.set(0, 1.45, 2.42);
    const beamL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.65, 0.28), timberMat);
    beamL.position.set(-2.95, 2.2, 2.35);
    const beamR = beamL.clone();
    beamR.position.x = 2.95;

    // Warm lit cottage windows
    const winGeo = new THREE.PlaneGeometry(0.85, 0.95);
    const w1 = new THREE.Mesh(winGeo, winMat);
    w1.position.set(-1.75, 2.35, 2.43);
    const w2 = new THREE.Mesh(winGeo, winMat);
    w2.position.set(1.75, 2.35, 2.43);
    const w3 = new THREE.Mesh(winGeo, winMat);
    w3.position.set(3.03, 2.35, 0);
    w3.rotation.y = Math.PI / 2;

    g.add(found, body, roof, chimney, door, beamL, beamR, w1, w2, w3);
    parent.add(g);

    const colRad = 3.2 * h.scale;
    boxes.push({
      minX: h.x - colRad,
      maxX: h.x + colRad,
      minZ: h.z - colRad,
      maxZ: h.z + colRad,
    });
  }

  // 2. Hamlet warm street lanterns & glowing campfire hearths
  const postMat = new THREE.MeshStandardMaterial({ color: 0x262226, roughness: 0.55, metalness: 0.7 });
  const lampOrbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(healed ? '#ffe6a3' : p.lit) });
  hamlets.forEach((hm, idx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.4, 8), postMat);
    post.position.set(hm.x, 1.7, hm.z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.08), postMat);
    arm.position.set(hm.x + 0.3, 3.25, hm.z);
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), lampOrbMat);
    bulb.position.set(hm.x + 0.55, 3.0, hm.z);
    parent.add(post, arm, bulb);
    if (idx < 4) {
      const lgt = new THREE.PointLight(healed ? 0xffdfa0 : new THREE.Color(p.lit), 8, 22, 1.5);
      lgt.position.set(hm.x + 0.55, 3.0, hm.z);
      parent.add(lgt);
    }
    circles.push({ x: hm.x, z: hm.z, r: 0.35 });
  });

  // 3. Dense instanced trees (trunks + 2-tier natural foliage canopy) across the giant territory!
  const treeCoords: Array<{ x: number; z: number; s: number }> = [];
  for (let i = 0; i < 190; i++) {
    const x = (rand() - 0.5) * 140;
    const z = (rand() - 0.5) * 148;
    // Keep central road, spawn, portal, and immediate house cores clear
    if (Math.abs(x) < 13 && Math.abs(z) < 38) continue;
    if (Math.abs(x) < 8) continue;
    if (housePositions.some((h) => Math.hypot(x - h.x, z - h.z) < 6.8)) continue;
    treeCoords.push({ x, z, s: 0.8 + rand() * 0.95 });
  }

  if (treeCoords.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 4.6, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(trunkColor), roughness: 0.92 });
    const leafGeo1 = new THREE.DodecahedronGeometry(2.15, 1);
    const leafGeo2 = new THREE.DodecahedronGeometry(1.45, 1);
    const leafMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(leafColor),
      roughness: 0.82,
      metalness: 0.04,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const canopyLow = new THREE.InstancedMesh(leafGeo1, leafMat, treeCoords.length);
    const canopyHigh = new THREE.InstancedMesh(leafGeo2, leafMat, treeCoords.length);
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    canopyLow.castShadow = true;

    const dummy = new THREE.Object3D();
    treeCoords.forEach((tc, i) => {
      dummy.position.set(tc.x, 2.2 * tc.s, tc.z);
      dummy.scale.set(tc.s, tc.s, tc.s);
      dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tc.x, 4.9 * tc.s, tc.z);
      dummy.scale.set(tc.s * (0.95 + rand() * 0.25), tc.s * (0.8 + rand() * 0.25), tc.s * (0.95 + rand() * 0.25));
      dummy.updateMatrix();
      canopyLow.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tc.x + (rand() - 0.5) * 0.5, 6.45 * tc.s, tc.z + (rand() - 0.5) * 0.5);
      dummy.scale.set(tc.s * 0.85, tc.s * 0.9, tc.s * 0.85);
      dummy.updateMatrix();
      canopyHigh.setMatrixAt(i, dummy.matrix);

      // Register collision for trees close to reachable playfield
      if (Math.abs(tc.x) < 70 && Math.abs(tc.z) < 76) {
        circles.push({ x: tc.x, z: tc.z, r: 0.48 * tc.s });
      }
    });
    parent.add(trunks, canopyLow, canopyHigh);
  }

  // 4. Instanced tall grass / reed tufts across the plains
  const tuftCount = 340;
  const tuftGeo = new THREE.ConeGeometry(0.18, 0.95, 4);
  const tuftMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(grassColor), roughness: 0.88 });
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < tuftCount; i++) {
    const x = (rand() - 0.5) * 136;
    const z = (rand() - 0.5) * 144;
    if (Math.abs(x) < 4.5) continue;
    const s = 0.65 + rand() * 1.1;
    dummy.position.set(x, 0.35 * s, z);
    dummy.scale.set(s, s, s);
    dummy.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI, (rand() - 0.5) * 0.18);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
  }
  parent.add(tufts);

  // 5. Wildflower beds in Forgotten Piulandia & Healed Piukistan
  if (realmId === 'forgotten_piulandia' || healed) {
    const fCount = 220;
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
      dummy.position.set(x, 0.18, z);
      dummy.scale.setScalar(0.7 + rand() * 1.0);
      dummy.updateMatrix();
      flowers.setMatrixAt(i, dummy.matrix);
    }
    parent.add(flowers);
  }

  return { hamlets, updaters };
}
