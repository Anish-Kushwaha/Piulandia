import * as THREE from 'three';
import type { BoxCollider, CircleCollider, Interactable, PuzzleDef, RealmConfig } from '../core/types';
import type { TextureLibrary } from '../core/textures';
import { createRealmPortal, type PortalRig } from './portals';
import { createCheckpointBrazier, type CheckpointRig } from './checkpoints';
import { getHamletFlatPads, populateExpandedWorld, type HamletAnchor } from './world-population';
import { createHeightMapTerrain, type HeightMapTerrain } from './terrain';
import { buildGothicArch, type AssetSwapManager } from './asset-swap';
import {
  createBoneThrone,
  createCurseEntity,
  createPalaceOfPiulandia,
  createPiuuPrincess,
  createPiuuSovereign,
  createSealOrb,
  type BoneThroneRig,
  type PalaceRig,
  type PrincessRig,
  type SovereignRig,
} from './hero-assets';

export interface RealmCallbacks {
  onPuzzleStep: (puzzleId: string, stepId: string, ordered: boolean, totalSteps: number) => void;
  onClaimSeal: (sealId: string, realmId: RealmConfig['id']) => void;
  onDialogue: (dialogueId: string, after?: () => void) => void;
  onMemory: (memoryId: string) => void;
  onItem: (itemId: string) => void;
  onCheckpoint: (realmId: RealmConfig['id']) => void;
  onPortalEnter: (nextRealmId: RealmConfig['id']) => void;
  onThroneAnchor: (anchorIndex: number) => void;
  onThroneFracture: () => void;
  onNotify: (msg: string) => void;
}

export interface BuiltRealm {
  group: THREE.Group;
  terrain: HeightMapTerrain;
  circles: CircleCollider[];
  boxes: BoxCollider[];
  interactables: Interactable[];
  hamlets: HamletAnchor[];
  portal: PortalRig | null;
  checkpoint: CheckpointRig;
  sealOrb: THREE.Group | null;
  guideTarget: () => THREE.Vector3 | null;
  updaters: Array<(t: number, dt: number) => void>;
  // Throne Hollow references for the 4-phase final encounter & ending
  throne?: {
    boneThrone: BoneThroneRig;
    sovereign: SovereignRig;
    princess: PrincessRig;
    curseEntity: THREE.Group;
    palace: PalaceRig;
    anchors: Array<{ mesh: THREE.Group; light: THREE.PointLight; interact: Interactable; lit: boolean }>;
    fractureInteract: Interactable;
    candleFlames: THREE.InstancedMesh;
    darkBackdrop: THREE.Mesh;
  };
  unlockSealPedestal?: () => void;
  markPuzzleStepLit?: (stepId: string, lit: boolean) => void;
}

function addPillar(
  parent: THREE.Group,
  circles: CircleCollider[],
  x: number,
  z: number,
  radius: number,
  height: number,
  mat: THREE.Material
): THREE.Mesh {
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.45, 0.55, radius * 2.45), mat);
  plinth.position.set(x, 0.275, z);
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.86, radius, height, 14), mat);
  m.position.set(x, height / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;

  const capital = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.35, 0.45, radius * 2.35), mat);
  capital.position.set(x, height - 0.12, z);
  capital.castShadow = true;

  parent.add(plinth, m, capital);
  circles.push({ x, z, r: radius * 1.1 });
  return m;
}

function addVolumetricShaft(
  parent: THREE.Group,
  x: number,
  z: number,
  colorHex: string,
  height = 18,
  radiusBottom = 4.2,
  opacity = 0.065
): THREE.Mesh {
  const shaft = new THREE.Mesh(
    new THREE.ConeGeometry(radiusBottom, height, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
  shaft.position.set(x, height * 0.46, z);
  shaft.rotation.z = 0.24;
  shaft.rotation.x = -0.1;
  parent.add(shaft);
  return shaft;
}

function addWall(
  parent: THREE.Group,
  boxes: BoxCollider[],
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  boxes.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  return m;
}

function addMemoryWisp(
  parent: THREE.Group,
  interactables: Interactable[],
  id: string,
  label: string,
  x: number,
  z: number,
  colorHex: string,
  collected: boolean,
  onTrigger: () => void,
  updaters: Array<(t: number, dt: number) => void>
): void {
  const group = new THREE.Group();
  group.position.set(x, 1.35, z);
  const col = new THREE.Color(colorHex);
  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 1),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: collected ? 0.25 : 0.95 })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.032, 8, 28),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: collected ? 0.1 : 0.72 })
  );
  const light = new THREE.PointLight(col, collected ? 0.5 : 5.5, 10, 1.5);
  group.add(orb, ring, light);
  parent.add(group);

  const interact: Interactable = {
    id,
    label,
    verb: 'Witness',
    position: { x, y: 1.3, z },
    radius: 2.6,
    kind: 'memory',
    active: !collected,
    completed: collected,
    onInteract: () => {
      interact.active = false;
      interact.completed = true;
      (orb.material as THREE.MeshBasicMaterial).opacity = 0.22;
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.08;
      light.intensity = 0.4;
      onTrigger();
    },
  };
  interactables.push(interact);
  updaters.push((t) => {
    group.position.y = 1.35 + Math.sin(t * 2.2 + x) * 0.18;
    orb.rotation.y = t * 1.4;
    ring.rotation.x = t * 0.9;
  });
}

function addPuzzleNode(
  parent: THREE.Group,
  circles: CircleCollider[],
  interactables: Interactable[],
  stepId: string,
  label: string,
  clue: string,
  x: number,
  z: number,
  accentHex: string,
  isLit: boolean,
  onActivate: () => void,
  nodeMap: Map<string, { flame: THREE.Mesh; light: THREE.PointLight; crystal: THREE.Mesh }>,
  updaters: Array<(t: number, dt: number) => void>
): void {
  const col = new THREE.Color(accentHex);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x454249, roughness: 0.7, metalness: 0.12 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.74, 1.25, 10), stoneMat);
  base.position.set(x, 0.62, z);
  base.castShadow = true;
  base.receiveShadow = true;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.06, 8, 18), stoneMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(x, 1.24, z);
  parent.add(base, collar);
  circles.push({ x, z, r: 0.75 });

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 1),
    new THREE.MeshPhysicalMaterial({
      color: isLit ? col : 0x5c5861,
      emissive: isLit ? col : 0x111115,
      emissiveIntensity: isLit ? 1.8 : 0.16,
      roughness: 0.15,
      metalness: 0.35,
      clearcoat: 1.0,
    })
  );
  crystal.position.set(x, 1.74, z);
  parent.add(crystal);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.26, 0.82, 8),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: isLit ? 0.92 : 0 })
  );
  flame.position.set(x, 2.24, z);
  parent.add(flame);

  const light = new THREE.PointLight(col, isLit ? 8.2 : 0.45, 12, 1.4);
  light.position.set(x, 2.15, z);
  parent.add(light);

  nodeMap.set(stepId, { flame, light, crystal });

  const interact: Interactable = {
    id: `puzzle_node_${stepId}`,
    label: `${label} [${clue}]`,
    verb: 'Activate',
    position: { x, y: 1.5, z },
    radius: 2.9,
    kind: 'puzzle',
    active: !isLit,
    completed: isLit,
    onInteract: onActivate,
  };
  interactables.push(interact);
  updaters.push((t) => {
    crystal.rotation.y = t * 1.1 + x;
    crystal.position.y = 1.74 + Math.sin(t * 2.5 + z) * 0.08;
    if ((flame.material as THREE.MeshBasicMaterial).opacity > 0.1) {
      flame.scale.y = 0.9 + Math.sin(t * 9 + x) * 0.16;
    }
  });
}

function addDistantVistaMountains(parent: THREE.Group, colorHex: string, healed: boolean): void {
  // Multi-octave continuous mountain horizon ring framing the expanded 144x156 territory
  const geo = new THREE.CylinderGeometry(156, 176, 54, 112, 6, true);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    if (y > 0) {
      const ridge =
        Math.sin(ang * 5) * 9.5 +
        Math.cos(ang * 11 + 1.4) * 5.2 +
        Math.sin(ang * 23 + 0.7) * 2.6 +
        Math.cos(ang * 37) * 1.4;
      pos.setY(i, y + ridge);
      const pull = 1 + Math.sin(ang * 7) * 0.08;
      pos.setX(i, x * pull);
      pos.setZ(i, z * pull);
    }
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: healed ? 0x5c7560 : new THREE.Color(colorHex).multiplyScalar(0.75),
    roughness: 0.94,
    metalness: 0.05,
    side: THREE.BackSide,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.position.y = 9;
  parent.add(ring);
}

function addWeatheredRubble(parent: THREE.Group, colorHex: string): void {
  const geo = new THREE.DodecahedronGeometry(0.45, 1);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex).multiplyScalar(0.85),
    roughness: 0.86,
    metalness: 0.08,
  });
  const count = 64;
  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.castShadow = true;
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (4.1 + (i % 7) * 2.4 + Math.sin(i * 3.1) * 0.8);
    const z = -26 + (i * 0.88) % 54;
    const s = 0.35 + ((i * 19) % 10) * 0.095;
    dummy.position.set(x, s * 0.25, z);
    dummy.scale.set(s * 1.35, s * 0.65, s);
    dummy.rotation.set(i * 0.4, i * 1.1, i * 0.3);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  parent.add(inst);
}

function addHealedBlossoms(parent: THREE.Group): void {
  const count = 90;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.9 });
  const blossomMat = new THREE.MeshStandardMaterial({ color: 0xffe4ea, emissive: 0x553038, emissiveIntensity: 0.15, roughness: 0.7 });
  const flowerGeo = new THREE.DodecahedronGeometry(0.28, 0);
  const inst = new THREE.InstancedMesh(flowerGeo, blossomMat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (4 + Math.random() * 17);
    const z = (Math.random() - 0.5) * 52;
    dummy.position.set(x, 0.22, z);
    dummy.scale.setScalar(0.6 + Math.random() * 0.9);
    dummy.rotation.y = Math.random() * Math.PI;
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  parent.add(inst);

  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * 14;
    const z = -18 + i * 7;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 3.6, 6), trunkMat);
    trunk.position.set(x, 1.8, z);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.0, 1), blossomMat);
    crown.position.set(x, 4.4, z);
    parent.add(trunk, crown);
  }
}

export function buildRealmScene(
  realm: RealmConfig,
  puzzle: PuzzleDef | null,
  textures: TextureLibrary,
  assetSwap: AssetSwapManager,
  savedState: {
    healedMode: boolean;
    solvedPuzzles: string[];
    puzzleProgress: string[];
    seals: string[];
    memories: string[];
    items: string[];
    checkpointLit: boolean;
    unlockedNext: boolean;
  },
  cb: RealmCallbacks
): BuiltRealm {
  const group = new THREE.Group();
  const circles: CircleCollider[] = [];
  const boxes: BoxCollider[] = [];
  const interactables: Interactable[] = [];
  const updaters: Array<(t: number, dt: number) => void> = [];
  const nodeMap = new Map<string, { flame: THREE.Mesh; light: THREE.PointLight; crystal: THREE.Mesh }>();

  const healed = savedState.healedMode;
  const activeGroundHex = healed ? realm.healedTheme.groundColor : realm.theme.groundColor;
  const activeAccentHex = healed ? realm.healedTheme.accentColor : realm.theme.accentColor;

  // Sky dome gradient
  const skyTex = textures.getSkyDomeTexture(
    healed ? realm.healedTheme.skyTop : realm.theme.skyTop,
    healed ? realm.healedTheme.skyBottom : realm.theme.skyBottom,
    !healed && realm.id !== 'throne_hollow'
  );
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(220, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  group.add(skyDome);

  // Real subdivided multi-octave FBM HeightMap terrain with live vertex deformation!
  const groundPbr = textures.getGround(realm.id, activeGroundHex, activeAccentHex, 28, 28);
  const terrain = createHeightMapTerrain(
    realm.id,
    groundPbr,
    activeGroundHex,
    activeAccentHex,
    healed,
    realm.id === 'throne_hollow' && !healed ? [] : getHamletFlatPads()
  );
  group.add(terrain.mesh);

  const stonePbr = textures.getStone(realm.id, healed ? '#d1c4ad' : '#404049', healed ? '#8c806c' : '#1b1a20', 3, 3, false);
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stonePbr.map,
    normalMap: stonePbr.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: stonePbr.roughnessMap,
    roughness: 0.78,
    metalness: 0.12,
  });

  // Central wet cobblestone roadway reflecting moonlight, HDR sky IBL, and lantern light
  const roadPbr = textures.getStone(`${realm.id}_road`, healed ? '#d8cab2' : '#484952', '#1c1d22', 2, 10, !healed);
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 64),
    new THREE.MeshPhysicalMaterial({
      map: roadPbr.map,
      normalMap: roadPbr.normalMap,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughnessMap: roadPbr.roughnessMap,
      roughness: healed ? 0.74 : 0.56,
      metalness: healed ? 0.05 : 0.12,
      clearcoat: healed ? 0.05 : 0.28,
      clearcoatRoughness: 0.34,
    })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.035, 0);
  road.receiveShadow = true;
  group.add(road);

  // Raised bevelled stone curbs flanking the main sightline path
  const curbGeo = new THREE.BoxGeometry(0.45, 0.22, 62);
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(curbGeo, stoneMat);
    curb.position.set(side * 3.45, 0.1, 0);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);
  }

  // Distant continuous ridged mountain horizon, volumetric light shafts, houses, trees, & nature
  const population = populateExpandedWorld(
    group,
    realm.id,
    healed,
    circles,
    boxes,
    textures,
    terrain.sampleHeight,
    assetSwap
  );
  updaters.push(...population.updaters);

  if (realm.id !== 'throne_hollow') {
    addDistantVistaMountains(group, realm.theme.fogColor, healed);
    addWeatheredRubble(group, activeGroundHex);
    addVolumetricShaft(group, -6, 6, healed ? '#ffe6ad' : realm.theme.sunColor, 20, 4.6, healed ? 0.055 : 0.05);
    addVolumetricShaft(group, 5, -14, healed ? '#ffe6ad' : realm.theme.accentColor, 22, 5.2, healed ? 0.06 : 0.055);
  } else {
    addVolumetricShaft(group, 0, -10, healed ? '#ffe6a8' : '#e05252', 26, 7.5, healed ? 0.08 : 0.06);
  }
  if (healed) {
    addHealedBlossoms(group);
  }

  // Checkpoint brazier near spawn
  const checkpoint = createCheckpointBrazier(savedState.checkpointLit);
  checkpoint.group.position.set(realm.checkpoint[0] + 4.5, 0, realm.checkpoint[2]);
  group.add(checkpoint.group);
  interactables.push({
    id: `cp_${realm.id}`,
    label: 'Checkpoint Brazier',
    verb: 'Rest & Save',
    position: { x: realm.checkpoint[0] + 4.5, y: 1.2, z: realm.checkpoint[2] },
    radius: 3.1,
    kind: 'checkpoint',
    active: true,
    onInteract: () => {
      checkpoint.setLit(true);
      cb.onCheckpoint(realm.id);
    },
  });
  updaters.push((t) => checkpoint.update(t));

  // Seal state
  const puzzleSolved = puzzle ? savedState.solvedPuzzles.includes(puzzle.id) || healed : true;
  const sealAlreadyClaimed = realm.sealId ? savedState.seals.includes(realm.sealId) || healed : true;
  let sealOrb: THREE.Group | null = null;
  let portal: PortalRig | null = null;

  // Exit Portal (Realms I-VII)
  if (realm.nextRealmId) {
    const portalOpen = sealAlreadyClaimed || savedState.unlockedNext || healed;
    portal = createRealmPortal(activeAccentHex, portalOpen);
    portal.group.position.set(realm.portalPos[0], 0, realm.portalPos[2]);
    group.add(portal.group);
    const pInteract: Interactable = {
      id: `portal_${realm.id}`,
      label: portalOpen ? 'Passage Deeper' : 'Sealed Passage',
      verb: portalOpen ? 'Enter' : 'Locked',
      position: { x: realm.portalPos[0], y: 1.8, z: realm.portalPos[2] },
      radius: 3.8,
      kind: 'portal',
      active: true,
      onInteract: () => {
        if (portalOpen || (realm.sealId && savedState.seals.includes(realm.sealId)) || (sealOrb && !sealOrb.visible)) {
          cb.onPortalEnter(realm.nextRealmId!);
        } else {
          cb.onNotify('Complete the realm ritual and claim the Restoration Seal to open this gate.');
        }
      },
    };
    interactables.push(pInteract);
    updaters.push((t) => portal?.update(t));
  }

  // Seal Pedestal (Realms I-VII)
  const sealPos = { x: 0, z: -21 };
  let unlockSealPedestal: (() => void) | undefined;
  let sealInteractRef: Interactable | null = null;

  if (realm.sealId) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 1.1, 8), stoneMat);
    ped.position.set(sealPos.x, 0.55, sealPos.z);
    ped.castShadow = true;
    ped.receiveShadow = true;
    group.add(ped);
    circles.push({ x: sealPos.x, z: sealPos.z, r: 1.05 });

    sealOrb = createSealOrb(activeAccentHex);
    sealOrb.position.set(sealPos.x, 2.05, sealPos.z);
    sealOrb.visible = puzzleSolved && !sealAlreadyClaimed;
    group.add(sealOrb);

    const sInteract: Interactable = {
      id: `seal_${realm.sealId}`,
      label: 'Restoration Seal',
      verb: 'Claim',
      position: { x: sealPos.x, y: 1.8, z: sealPos.z },
      radius: 3.4,
      kind: 'item',
      active: puzzleSolved && !sealAlreadyClaimed,
      completed: sealAlreadyClaimed,
      onInteract: () => {
        if (!sInteract.active) return;
        sInteract.active = false;
        sInteract.completed = true;
        if (sealOrb) sealOrb.visible = false;
        portal?.setUnlocked(true);
        cb.onClaimSeal(realm.sealId!, realm.id);
      },
    };
    sealInteractRef = sInteract;
    interactables.push(sInteract);

    unlockSealPedestal = () => {
      if (!sealAlreadyClaimed && sealOrb) {
        sealOrb.visible = true;
        sInteract.active = true;
      }
    };

    updaters.push((t) => {
      if (sealOrb && sealOrb.visible) {
        sealOrb.position.y = 2.05 + Math.sin(t * 2.4) * 0.22;
        sealOrb.rotation.y = t * 1.15;
      }
    });
  }

  // Helper to mark puzzle nodes visually
  const markPuzzleStepLit = (stepId: string, lit: boolean) => {
    const entry = nodeMap.get(stepId);
    if (!entry) return;
    (entry.flame.material as THREE.MeshBasicMaterial).opacity = lit ? 0.88 : 0;
    entry.light.intensity = lit ? 6.5 : 0.4;
    const cm = entry.crystal.material as THREE.MeshStandardMaterial;
    cm.emissiveIntensity = lit ? 1.5 : 0.15;
    if (lit) cm.color.set(activeAccentHex);
    const inter = interactables.find((i) => i.id === `puzzle_node_${stepId}`);
    if (inter) {
      inter.active = !lit;
      inter.completed = lit;
    }
  };

  // === BESPOKE REALM ARCHITECTURE & STORY PROPS ===
  let throneRefs: BuiltRealm['throne'];

  if (realm.id === 'last_road') {
    // Swapped Gothic buttressed arches with keystone reliefs flanking the road
    for (let z = -12; z <= 16; z += 14) {
      const arch = assetSwap.cloneCustom('arch') || buildGothicArch(stoneMat);
      arch.position.set(0, 0, z);
      group.add(arch);
      circles.push({ x: -5.5, z, r: 0.9 }, { x: 5.5, z, r: 0.9 });
    }
    // Scattered ruined boundary walls
    addWall(group, boxes, -14, 4, 4, 2.8, 1.0, stoneMat);
    addWall(group, boxes, 13, -8, 4.5, 3.2, 1.0, stoneMat);

    // Monument depicting the Bone Throne myth
    const mon = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.4, 1.4), stoneMat);
    mon.position.set(9.5, 2.2, -16);
    mon.castShadow = true;
    group.add(mon);
    boxes.push({ minX: 7.8, maxX: 11.2, minZ: -16.8, maxZ: -15.2 });
    interactables.push({
      id: 'dlg_monument',
      label: 'Ruined Monument',
      verb: 'Read',
      position: { x: 9.5, y: 1.5, z: -14.2 },
      radius: 3.3,
      kind: 'dialogue',
      active: true,
      onInteract: () => {
        cb.onMemory('mem_myth_sovereign');
        cb.onDialogue('last_road_monument');
      },
    });

    // First Contradiction Memory: smiling young Piuu among children
    addMemoryWisp(
      group,
      interactables,
      'mem_wisp_children',
      'Faint Golden Vision',
      -9.5,
      -15,
      '#ffd98a',
      savedState.memories.includes('mem_smiling_children'),
      () => cb.onMemory('mem_smiling_children'),
      updaters
    );

    if (puzzle) {
      const coords: Array<[number, number]> = [[-8.5, 11], [8.5, 1], [-8, -6]];
      puzzle.steps.forEach((step, idx) => {
        const [px, pz] = coords[idx];
        addPuzzleNode(
          group, circles, interactables, step.id, step.label, step.clue, px, pz, '#9cc0f0',
          puzzleSolved || savedState.puzzleProgress.includes(step.id),
          () => cb.onPuzzleStep(puzzle.id, step.id, puzzle.ordered, puzzle.steps.length),
          nodeMap, updaters
        );
      });
    }
  } else if (realm.id === 'ashfall_wastes') {
    const woodPbr = textures.getWood('#3a2e28', 2, 2);
    const woodMat = new THREE.MeshStandardMaterial({ map: woodPbr.map, normalMap: woodPbr.normalMap, roughnessMap: woodPbr.roughnessMap, roughness: 0.88 });
    // Ruined village homes / schoolhouse shells
    addWall(group, boxes, -12, 12, 6, 3.6, 0.8, stoneMat);
    addWall(group, boxes, -14.6, 8.5, 0.8, 3.2, 6.5, stoneMat);
    addWall(group, boxes, 12, 6, 6, 3.4, 0.8, stoneMat);
    addWall(group, boxes, 14.6, 2.5, 0.8, 2.6, 6.5, stoneMat);
    // Charred fallen roof beams
    const beam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 0.45), woodMat);
    beam.position.set(-10.5, 1.5, 9);
    beam.rotation.z = -0.35;
    group.add(beam);

    // Optional Artifact: Charred Wooden Horse
    if (!savedState.items.includes('art_wooden_horse')) {
      const toy = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.65), new THREE.MeshStandardMaterial({ color: 0xb0845c, roughness: 0.85 }));
      toy.position.set(-10.5, 0.25, 10.5);
      group.add(toy);
      const tInteract: Interactable = {
        id: 'item_horse',
        label: "Child's Wooden Horse",
        verb: 'Inspect',
        position: { x: -10.5, y: 0.5, z: 10.5 },
        radius: 2.8,
        kind: 'item',
        active: true,
        onInteract: () => {
          tInteract.active = false;
          toy.visible = false;
          cb.onItem('art_wooden_horse');
          cb.onMemory('mem_ash_toys');
        },
      };
      interactables.push(tInteract);
    }

    // Centerpiece: Ancient Mural showing young Piuu among citizens
    const muralFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.2, 0.6), stoneMat);
    muralFrame.position.set(11.5, 2.6, -15);
    muralFrame.rotation.y = -0.4;
    const muralArt = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 4.6),
      new THREE.MeshStandardMaterial({ map: textures.getMuralTexture(), roughness: 0.72 })
    );
    muralArt.position.set(11.35, 2.6, -14.66);
    muralArt.rotation.y = -0.4;
    group.add(muralFrame, muralArt);
    const muralLight = new THREE.PointLight(0xffcb80, 4.5, 10, 1.5);
    muralLight.position.set(10.5, 3.0, -13);
    group.add(muralLight);
    interactables.push({
      id: 'dlg_mural',
      label: 'Ancient Mural of Piuu',
      verb: 'Examine',
      position: { x: 10.5, y: 1.5, z: -13 },
      radius: 3.8,
      kind: 'dialogue',
      active: true,
      onInteract: () => {
        cb.onMemory('mem_mural_princess');
        cb.onDialogue('ashfall_mural');
      },
    });

    if (puzzle) {
      const coords: Array<[number, number]> = [[-9.5, 1], [9.5, -2], [-8, -13]];
      puzzle.steps.forEach((step, idx) => {
        addPuzzleNode(
          group, circles, interactables, step.id, step.label, step.clue, coords[idx][0], coords[idx][1], '#f0a462',
          puzzleSolved || savedState.puzzleProgress.includes(step.id),
          () => cb.onPuzzleStep(puzzle.id, step.id, puzzle.ordered, puzzle.steps.length),
          nodeMap, updaters
        );
      });
    }
  } else if (realm.id === 'hollow_marsh') {
    // Reflective rippling black water plane surrounding wooden boardwalk
    const waterNormal = textures.getWaterNormal(14, 14);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshPhysicalMaterial({
        color: healed ? 0x2c6d7e : 0x051215,
        normalMap: waterNormal,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughness: 0.08,
        metalness: 0.85,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.08;
    group.add(water);
    updaters.push((t) => {
      waterNormal.offset.set(t * 0.025, t * 0.015);
    });
    // Raise boardwalk road slightly above water
    road.position.y = 0.08;

    // Twisted marsh cypress trees
    const barkMat = new THREE.MeshStandardMaterial({ color: healed ? 0x4b5c49 : 0x1d2624, roughness: 0.92 });
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (9 + (i % 4) * 4);
      const z = -22 + i * 3.1;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.72, 7.5, 7), barkMat);
      trunk.position.set(x, 3.6, z);
      trunk.rotation.z = side * 0.12;
      trunk.castShadow = true;
      group.add(trunk);
      circles.push({ x, z, r: 0.72 });
    }

    // The Ferryman NPC on lantern skiff
    const skiff = new THREE.Group();
    skiff.position.set(-7.5, 0.15, 14);
    const boat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.45, 4.2), new THREE.MeshStandardMaterial({ color: 0x3b2e23, roughness: 0.85 }));
    const ferryBody = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 7), new THREE.MeshStandardMaterial({ color: 0x1c2529, roughness: 0.8 }));
    ferryBody.position.set(0, 1.3, 0);
    const ferryLantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd07a }));
    ferryLantern.position.set(0.65, 1.7, -1.2);
    const fLight = new THREE.PointLight(0xffcb78, 5.5, 12, 1.4);
    fLight.position.set(0.65, 1.9, -1.2);
    skiff.add(boat, ferryBody, ferryLantern, fLight);
    group.add(skiff);
    interactables.push({
      id: 'npc_ferryman',
      label: 'The Ferryman',
      verb: 'Speak',
      position: { x: -7.5, y: 1.5, z: 14 },
      radius: 4.0,
      kind: 'dialogue',
      active: true,
      onInteract: () => {
        cb.onItem('art_ferry_token');
        cb.onMemory('mem_drowned_whisper');
        cb.onDialogue('ferryman');
      },
    });
    updaters.push((t) => {
      skiff.position.y = 0.15 + Math.sin(t * 1.4) * 0.08;
    });

    addMemoryWisp(
      group, interactables, 'mem_wisp_piulandia_name', 'Memory on Black Water', 9, -14, '#7fd4d0',
      savedState.memories.includes('mem_name_piulandia'),
      () => cb.onMemory('mem_name_piulandia'),
      updaters
    );

    if (puzzle) {
      const coords: Array<[number, number]> = [[-8.5, 2], [9.0, -4], [-8.5, -13]];
      puzzle.steps.forEach((step, idx) => {
        addPuzzleNode(
          group, circles, interactables, step.id, step.label, step.clue, coords[idx][0], coords[idx][1], '#f0c274',
          puzzleSolved || savedState.puzzleProgress.includes(step.id),
          () => cb.onPuzzleStep(puzzle.id, step.id, puzzle.ordered, puzzle.steps.length),
          nodeMap, updaters
        );
      });
    }
  } else if (realm.id === 'bramblewood') {
    const barkMat = new THREE.MeshStandardMaterial({ color: healed ? 0x52463a : 0x201c2e, roughness: 0.92 });
    const shroomMat = new THREE.MeshStandardMaterial({ color: 0x6fd8c6, emissive: 0x3ea896, emissiveIntensity: 0.85, roughness: 0.4 });
    // Towering gnarled forest canopy trunks + bioluminescent mushrooms
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const dist = 14 + (i % 3) * 4.5;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist - 2;
      const t = addPillar(group, circles, x, z, 0.95 + (i % 2) * 0.35, 11 + (i % 3) * 3, barkMat);
      t.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
      // Glowing cap mushroom at base
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), shroomMat);
      cap.position.set(x * 0.86, 0.35, z * 0.86);
      group.add(cap);
    }

    // Elder of the Bramble Coven NPC
    const witch = new THREE.Group();
    witch.position.set(8.5, 0, 12);
    const wRobe = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.3, 8), new THREE.MeshStandardMaterial({ color: 0x241838, roughness: 0.82 }));
    wRobe.position.y = 1.15;
    const wHat = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.0, 6), new THREE.MeshStandardMaterial({ color: 0x160f24, roughness: 0.78 }));
    wHat.position.y = 2.65;
    const wEye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0x6fd8c6 }));
    wEye.position.set(0, 2.15, -0.35);
    witch.add(wRobe, wHat, wEye);
    group.add(witch);
    interactables.push({
      id: 'npc_coven',
      label: 'Elder of the Bramble Coven',
      verb: 'Speak',
      position: { x: 8.5, y: 1.6, z: 12 },
      radius: 4.0,
      kind: 'dialogue',
      active: true,
      onInteract: () => {
        cb.onMemory('mem_coven_warning');
        cb.onMemory('mem_ancient_affliction');
        cb.onDialogue('coven_witch');
      },
    });

    if (puzzle) {
      const coords: Array<[number, number]> = [[-8.5, 4], [8.5, 4], [-8.5, -10], [8.5, -10]];
      puzzle.steps.forEach((step, idx) => {
        addPuzzleNode(
          group, circles, interactables, step.id, step.label, step.clue, coords[idx][0], coords[idx][1], '#889cff',
          puzzleSolved || savedState.puzzleProgress.includes(step.id),
          () => cb.onPuzzleStep(puzzle.id, step.id, puzzle.ordered, puzzle.steps.length),
          nodeMap, updaters
        );
      });
    }
  } else if (realm.id === 'veil_of_sorrows') {
    const paleMat = new THREE.MeshStandardMaterial({ color: healed ? 0xe6dcc8 : 0x767b85, roughness: 0.45, metalness: 0.25 });
    // Impossible floating architectural slabs & tilted arches
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.5, 1.1), paleMat);
      const y = 3.5 + (i % 4) * 2.1;
      slab.position.set(side * (9 + (i % 3) * 3.5), y, -20 + i * 3.6);
      slab.rotation.z = side * (0.18 + (i % 3) * 0.12);
      slab.rotation.x = 0.08 * (i % 2 === 0 ? 1 : -1);
      group.add(slab);
      updaters.push((t) => {
        slab.position.y = y + Math.sin(t * 0.8 + i) * 0.45;
      });
    }

    addMemoryWisp(
      group, interactables, 'mem_wisp_vault', 'Corrupted Echo of Piuu', 0, 12, '#f5d98a',
      savedState.memories.includes('mem_day_it_changed'),
      () => {
        cb.onMemory('mem_day_it_changed');
        cb.onMemory('mem_begging_for_help');
        cb.onDialogue('veil_whisper');
      },
      updaters
    );

    if (puzzle) {
      const coords: Array<[number, number]> = [[-8.5, 3], [0, -5], [8.5, -13]];
      puzzle.steps.forEach((step, idx) => {
        addPuzzleNode(
          group, circles, interactables, step.id, step.label, step.clue, coords[idx][0], coords[idx][1], '#f0d38c',
          puzzleSolved || savedState.puzzleProgress.includes(step.id),
          () => cb.onPuzzleStep(puzzle.id, step.id, puzzle.ordered, puzzle.steps.length),
          nodeMap, updaters
        );
      });
    }
  } else if (realm.id === 'bone_orchard') {
    const boneMat = new THREE.MeshStandardMaterial({ color: healed ? 0xe8dfc8 : 0xd8d0be, roughness: 0.62 });
    // Towering skeletal ribcage trees flanking the archive road
    for (let z = -18; z <= 16; z += 8.5) {
      for (const side of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.42, 6, 18, Math.PI * 0.68), boneMat);
        rib.position.set(side * 12, 1.5, z);
        rib.rotation.y = side * Math.PI * 0.5;
        rib.rotation.z = side * 0.25;
        rib.castShadow = true;
        group.add(rib);
        circles.push({ x: side * 12, z, r: 0.9 });
      }
    }

    // The Archivist NPC
    const arch = new THREE.Group();
    arch.position.set(-9, 0, 14);
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.72, 2.5, 8), new THREE.MeshStandardMaterial({ color: 0x3b362e, roughness: 0.8 }));
    robe.position.y = 1.25;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), boneMat);
    skull.position.y = 2.75;
    arch.add(robe, skull);
    group.add(arch);
    interactables.push({
      id: 'npc_archivist',
      label: 'The Archivist',
      verb: 'Listen',
      position: { x: -9, y: 1.6, z: 14 },
      radius: 4.0,
      kind: 'dialogue',
      active: true,
      onInteract: () => {
        cb.onMemory('mem_erased_history');
        cb.onMemory('mem_throne_anchor');
        cb.onDialogue('archivist');
      },
    });

    if (puzzle) {
      const coords: Array<[number, number]> = [[-8.5, 6], [8.5, 1], [-8.5, -6], [8.5, -13]];
      puzzle.steps.forEach((step, idx) => {
        addPuzzleNode(
          group, circles, interactables, step.id, step.label, step.clue, coords[idx][0], coords[idx][1], '#e8c882',
          puzzleSolved || savedState.puzzleProgress.includes(step.id),
          () => cb.onPuzzleStep(puzzle.id, step.id, puzzle.ordered, puzzle.steps.length),
          nodeMap, updaters
        );
      });
    }
  } else if (realm.id === 'forgotten_piulandia') {
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xe9dfc9, roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xdfb458, roughness: 0.3, metalness: 0.75 });
    // Graceful ivory colonnade
    for (let z = -14; z <= 18; z += 8) {
      addPillar(group, circles, -7.2, z, 0.52, 6.2, marbleMat);
      addPillar(group, circles, 7.2, z, 0.52, 6.2, marbleMat);
    }
    // Central courtyard fountain
    const fountainBase = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.75, 16), marbleMat);
    fountainBase.position.set(0, 0.38, 4);
    const waterDisc = new THREE.Mesh(
      new THREE.CircleGeometry(2.25, 20),
      new THREE.MeshStandardMaterial({ color: 0x6ba8ba, roughness: 0.15, metalness: 0.65 })
    );
    waterDisc.rotation.x = -Math.PI / 2;
    waterDisc.position.set(0, 0.78, 4);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.2, 10), goldMat);
    spout.position.set(0, 1.3, 4);
    group.add(fountainBase, waterDisc, spout);
    circles.push({ x: 0, z: 4, r: 2.9 });

    // Distant Palace silhouette overlooking the garden
    const distantPalace = createPalaceOfPiulandia();
    distantPalace.group.position.set(0, 0, -44);
    distantPalace.group.scale.setScalar(1.1);
    group.add(distantPalace.group);

    // Optional Royal Ribbon artifact
    if (!savedState.items.includes('art_palace_ribbon')) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 6, 16), goldMat);
      rib.position.set(10.5, 0.6, 8);
      group.add(rib);
      const rInteract: Interactable = {
        id: 'item_ribbon',
        label: 'Faded Royal Ribbon',
        verb: 'Take',
        position: { x: 10.5, y: 0.8, z: 8 },
        radius: 2.8,
        kind: 'item',
        active: true,
        onInteract: () => {
          rInteract.active = false;
          rib.visible = false;
          cb.onItem('art_palace_ribbon');
          cb.onMemory('mem_palace_childhood');
        },
      };
      interactables.push(rInteract);
    }

    if (puzzle) {
      const coords: Array<[number, number]> = [[-11, 14], [11, 2], [-11, -6], [11, -14]];
      puzzle.steps.forEach((step, idx) => {
        addPuzzleNode(
          group, circles, interactables, step.id, step.label, step.clue, coords[idx][0], coords[idx][1], '#ffd566',
          puzzleSolved || savedState.puzzleProgress.includes(step.id),
          () => {
            if (step.id === 'echo_curse') cb.onMemory('mem_final_resistance');
            cb.onPuzzleStep(puzzle.id, step.id, puzzle.ordered, puzzle.steps.length);
          },
          nodeMap, updaters
        );
      });
    }
  } else if (realm.id === 'throne_hollow') {
    // Colossal Cathedral Pillars
    const obMat = new THREE.MeshStandardMaterial({ color: healed ? 0xd9cfb8 : 0x1a1518, roughness: 0.55, metalness: 0.35 });
    for (let z = -20; z <= 16; z += 9) {
      addPillar(group, circles, -12, z, 1.15, 18, obMat);
      addPillar(group, circles, 12, z, 1.15, 18, obMat);
    }

    // Instanced flickering candles lining the cathedral nave
    const candleCount = 48;
    const candleWax = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.65, 6),
      new THREE.MeshStandardMaterial({ color: 0xeae0cb, roughness: 0.75 }),
      candleCount
    );
    const candleFlames = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.08, 0.28, 5),
      new THREE.MeshBasicMaterial({ color: 0xffd07a }),
      candleCount
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < candleCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (4.6 + (i % 4) * 1.15);
      const z = -12 + Math.floor(i / 2) * 1.6;
      const h = 0.5 + (i % 3) * 0.25;
      dummy.position.set(x, h * 0.5, z);
      dummy.scale.set(1, h / 0.65, 1);
      dummy.updateMatrix();
      candleWax.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, h + 0.15, z);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      candleFlames.setMatrixAt(i, dummy.matrix);
    }
    group.add(candleWax, candleFlames);

    // Bone Throne centerpiece (supports custom GLB Asset Swap)
    const boneThrone = createBoneThrone();
    const customThrone = assetSwap.cloneCustom('bone_throne');
    if (customThrone) {
      boneThrone.shards.forEach((s) => (s.visible = false));
      boneThrone.group.add(customThrone);
    }
    boneThrone.group.position.set(0, 0, -10);
    group.add(boneThrone.group);
    circles.push({ x: 0, z: -10, r: 4.1 });

    // Piuu (Cursed Sovereign Form — supports custom GLB Asset Swap)
    const sovereign = createPiuuSovereign();
    const customSov = assetSwap.cloneCustom('sovereign');
    if (customSov) {
      sovereign.body.visible = false;
      sovereign.group.add(customSov);
    }
    sovereign.group.position.set(0, 2.55, -10.2);
    group.add(sovereign.group);

    // Piuu (Original Princess Form — supports custom GLB Asset Swap)
    const princess = createPiuuPrincess();
    const customPri = assetSwap.cloneCustom('princess');
    if (customPri) {
      princess.body.visible = false;
      princess.group.add(customPri);
    }
    princess.group.position.set(0, 0, -4.5);
    princess.group.visible = healed;
    group.add(princess.group);

    // Curse Entity (emerges in Phase 3)
    const curseEntity = createCurseEntity();
    curseEntity.position.set(0, 4.2, -3.5);
    curseEntity.visible = false;
    group.add(curseEntity);

    // Surviving Palace of Piulandia (supports custom GLB Asset Swap)
    const palace = createPalaceOfPiulandia();
    const customPal = assetSwap.cloneCustom('palace');
    if (customPal) {
      palace.group.add(customPal);
    }
    palace.group.position.set(0, 0, -34);
    palace.group.visible = healed;
    group.add(palace.group);

    // Dark cavern veil behind throne before healing
    const darkBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 40),
      new THREE.MeshBasicMaterial({ color: 0x050305, transparent: true, opacity: healed ? 0 : 1 })
    );
    darkBackdrop.position.set(0, 14, -22);
    group.add(darkBackdrop);

    // 4 Memory Ritual Anchors around the arena (used in Phase 2)
    const anchorCoords: Array<[number, number]> = [[-8.5, -2], [8.5, -2], [-8.5, 8], [8.5, 8]];
    const anchors: NonNullable<BuiltRealm['throne']>['anchors'] = [];
    anchorCoords.forEach(([ax, az], idx) => {
      const m = createSealOrb('#f2c86b');
      m.position.set(ax, 1.85, az);
      m.visible = false;
      group.add(m);
      const light = new THREE.PointLight(0xffd070, 0, 12, 1.4);
      light.position.set(ax, 2.2, az);
      group.add(light);
      const inter: Interactable = {
        id: `throne_anchor_${idx}`,
        label: `Memory Anchor ${idx + 1}`,
        verb: 'Channel',
        position: { x: ax, y: 1.6, z: az },
        radius: 3.4,
        kind: 'anchor',
        active: false,
        onInteract: () => cb.onThroneAnchor(idx),
      };
      interactables.push(inter);
      anchors.push({ mesh: m, light, interact: inter, lit: false });
      updaters.push((t) => {
        if (m.visible) {
          m.rotation.y = t * 1.4;
          m.position.y = 1.85 + Math.sin(t * 2.5 + idx) * 0.2;
        }
      });
    });

    const fractureInteract: Interactable = {
      id: 'throne_fracture',
      label: 'Binding Fracture Crystal',
      verb: 'Shatter',
      position: { x: 0, y: 1.8, z: -6.5 },
      radius: 4.5,
      kind: 'fracture',
      active: false,
      onInteract: () => cb.onThroneFracture(),
    };
    interactables.push(fractureInteract);

    throneRefs = {
      boneThrone,
      sovereign,
      princess,
      curseEntity,
      palace,
      anchors,
      fractureInteract,
      candleFlames,
      darkBackdrop,
    };

    if (healed) {
      boneThrone.group.visible = false;
      sovereign.group.visible = false;
      palace.leftGate.rotation.y = -Math.PI * 0.45;
      palace.rightGate.rotation.y = Math.PI * 0.45;
    }
  }

  // Guiding lantern wisp target
  const guideTarget = (): THREE.Vector3 | null => {
    if (realm.id === 'throne_hollow') {
      if (healed) return new THREE.Vector3(0, 2.2, -30);
      const activeAnchor = throneRefs?.anchors.find((a) => a.interact.active);
      if (activeAnchor) return activeAnchor.mesh.position.clone();
      if (throneRefs?.curseEntity.visible) return throneRefs.curseEntity.position.clone();
      if (throneRefs?.fractureInteract.active) return new THREE.Vector3(0, 2.2, -7.8);
      return new THREE.Vector3(0, 3.2, -10);
    }
    const nextNode = interactables.find((i) => i.kind === 'puzzle' && i.active);
    if (nextNode) return new THREE.Vector3(nextNode.position.x, 2.2, nextNode.position.z);
    if (sealInteractRef?.active) return new THREE.Vector3(sealPos.x, 2.2, sealPos.z);
    if (portal) return new THREE.Vector3(realm.portalPos[0], 3.0, realm.portalPos[2]);
    return null;
  };

  return {
    group,
    terrain,
    circles,
    boxes,
    interactables,
    hamlets: population.hamlets,
    portal,
    checkpoint,
    sealOrb,
    guideTarget,
    updaters,
    throne: throneRefs,
    unlockSealPedestal,
    markPuzzleStepLit,
  };
}
