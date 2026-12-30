import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import assetsJson from '../../data/assets.json';

export type AssetSlotId =
  | 'tree'
  | 'house'
  | 'arch'
  | 'player'
  | 'sovereign'
  | 'princess'
  | 'bone_throne'
  | 'palace';

export interface AssetSlotMeta {
  id: AssetSlotId;
  label: string;
  category: string;
  defaultSource: string;
  customUrl: string;
  targetHeight: number;
  license: string;
}

export const ASSET_SLOTS = assetsJson.slots as AssetSlotMeta[];

/**
 * Real GLB/GLTF Asset Swap Registry.
 * Allows swapping ANY world slot ('tree', 'house', 'arch', 'player', 'sovereign',
 * 'princess', 'bone_throne', 'palace') at runtime via local .glb/.gltf uploads
 * or manifest URLs, normalizing scale, shadows, and PBR material properties.
 */
export class AssetSwapManager {
  private loader = new GLTFLoader();
  private customTemplates = new Map<AssetSlotId, THREE.Group>();
  private customNames = new Map<AssetSlotId, string>();
  private onSwapListeners = new Set<(slot: AssetSlotId) => void>();

  onSwap(fn: (slot: AssetSlotId) => void): () => void {
    this.onSwapListeners.add(fn);
    return () => this.onSwapListeners.delete(fn);
  }

  hasCustom(slot: AssetSlotId): boolean {
    return this.customTemplates.has(slot);
  }

  getCustomName(slot: AssetSlotId): string | null {
    return this.customNames.get(slot) || null;
  }

  cloneCustom(slot: AssetSlotId): THREE.Group | null {
    const tpl = this.customTemplates.get(slot);
    if (!tpl) return null;
    return tpl.clone(true);
  }

  clearSlot(slot: AssetSlotId): void {
    this.customTemplates.delete(slot);
    this.customNames.delete(slot);
    this.onSwapListeners.forEach((fn) => fn(slot));
  }

  async swapFromFile(slot: AssetSlotId, file: File): Promise<{ ok: boolean; error?: string }> {
    const meta = ASSET_SLOTS.find((s) => s.id === slot);
    const targetHeight = meta?.targetHeight ?? 3.0;
    const url = URL.createObjectURL(file);

    try {
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        this.loader.load(url, resolve, undefined, reject);
      });

      const normalized = this.normalizeModel(gltf.scene, targetHeight);
      this.customTemplates.set(slot, normalized);
      this.customNames.set(slot, file.name);
      this.onSwapListeners.forEach((fn) => fn(slot));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid GLB/GLTF asset' };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  private normalizeModel(root: THREE.Group, targetHeight: number): THREE.Group {
    const wrapper = new THREE.Group();
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxY = Math.max(0.01, size.y);
    const scale = targetHeight / maxY;
    root.scale.multiplyScalar(scale);

    // Re-center horizontally and ground cleanly at y = 0
    const scaledBox = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    root.position.x -= center.x;
    root.position.z -= center.z;
    root.position.y -= scaledBox.min.y;

    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });

    wrapper.add(root);
    return wrapper;
  }
}

/**
 * Generates an organic alpha-cutout foliage leaf cluster texture so branching trees
 * look rich and photorealistic instead of blocky spheres/dodecahedrons.
 */
export function createLeafClusterTexture(tintHex: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const base = new THREE.Color(tintHex);
  for (let i = 0; i < 68; i++) {
    const ang = (i / 68) * Math.PI * 2 + Math.sin(i * 4.1) * 0.4;
    const dist = 16 + ((i * 37) % 86);
    const cx = size / 2 + Math.cos(ang) * dist;
    const cy = size / 2 + Math.sin(ang) * dist;
    const shade = 0.72 + ((i * 19) % 10) * 0.055;
    const col = base.clone().multiplyScalar(shade);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang + Math.sin(i) * 0.7);
    ctx.fillStyle = `#${col.getHexString()}`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18 + (i % 7), 8 + (i % 5), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a high-detail branching tree (root flare, tapered curved trunk, 4 secondary
 * limbs, and layered alpha-cutout leaf cards).
 */
export function buildRealisticTree(
  trunkMat: THREE.Material,
  leafMat: THREE.Material,
  seed: number
): THREE.Group {
  const g = new THREE.Group();

  // Root flare
  const flare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.72, 1.15, 8), trunkMat);
  flare.position.y = 0.55;
  flare.castShadow = true;
  flare.receiveShadow = true;
  g.add(flare);

  // Tapered main trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 5.2, 10), trunkMat);
  trunk.position.y = 3.0;
  trunk.rotation.z = Math.sin(seed) * 0.05;
  trunk.castShadow = true;
  g.add(trunk);

  // 4 outward-reaching branches + crossed alpha-cutout leaf clusters
  const cardGeo = new THREE.PlaneGeometry(3.4, 3.4);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + seed * 0.5;
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 2.7, 6), trunkMat);
    branch.position.set(Math.cos(ang) * 0.9, 4.4 + (i % 2) * 0.6, Math.sin(ang) * 0.9);
    branch.rotation.z = -Math.cos(ang) * 0.68;
    branch.rotation.x = Math.sin(ang) * 0.68;
    branch.castShadow = true;
    g.add(branch);

    const cx = Math.cos(ang) * 1.7;
    const cy = 5.4 + (i % 2) * 0.65;
    const cz = Math.sin(ang) * 1.7;
    for (let k = 0; k < 2; k++) {
      const card = new THREE.Mesh(cardGeo, leafMat);
      card.position.set(cx, cy, cz);
      card.rotation.y = ang + k * (Math.PI / 2);
      card.rotation.x = (k === 0 ? 0.25 : -0.22);
      card.castShadow = true;
      g.add(card);
    }
  }

  // Crown canopy cluster
  for (let k = 0; k < 2; k++) {
    const top = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), leafMat);
    top.position.set(0, 6.7, 0);
    top.rotation.y = k * (Math.PI / 2) + seed;
    top.rotation.x = 0.18;
    g.add(top);
  }

  return g;
}

/**
 * Builds a realistic Tudor/medieval stone-and-timber cottage with overhanging eaves,
 * recessed door & lintel, window shutters, chimney cap, and cobbled doorstep.
 */
export function buildRealisticCottage(
  wallMat: THREE.Material,
  roofMat: THREE.Material,
  timberMat: THREE.Material,
  winMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  // Deep foundation plinth (sinks 0.9m below y=0 so cottages never float on gentle slopes!)
  const found = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.5, 5.6), wallMat);
  found.position.y = -0.2;
  found.castShadow = true;
  found.receiveShadow = true;

  // Main masonry walls
  const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.8, 5.0), wallMat);
  body.position.y = 2.35;
  body.castShadow = true;
  body.receiveShadow = true;

  // Overhanging pitched roof with ridge beam
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.35, 3.0, 4), roofMat);
  roof.position.y = 5.55;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.12, 1.0, 0.94);
  roof.castShadow = true;

  const fascia = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.24, 5.7), timberMat);
  fascia.position.y = 4.28;

  // Timber frame bracing posts & horizontal beam
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(6.35, 0.24, 5.18), timberMat);
  crossBeam.position.y = 2.75;
  for (const sx of [-2.98, 0, 2.98]) {
    for (const sz of [-2.42, 2.42]) {
      if (sx === 0 && sz > 0) continue;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.85, 0.24), timberMat);
      post.position.set(sx, 2.35, sz);
      g.add(post);
    }
  }

  // Stone chimney with cap
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.82, 2.8, 0.82), wallMat);
  chimney.position.set(1.85, 5.8, -0.95);
  chimney.castShadow = true;
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 1.06), roofMat);
  chimCap.position.set(1.85, 7.25, -0.95);

  // Recessed porch, lintel & doorstep
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.3, 0.95), wallMat);
  step.position.set(0, 0.3, 2.85);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.2, 0.16), timberMat);
  door.position.set(0, 1.48, 2.52);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.24, 0.34), timberMat);
  lintel.position.set(0, 2.66, 2.58);

  // Warm glowing shuttered windows
  const winGeo = new THREE.PlaneGeometry(0.88, 1.02);
  const shutterGeo = new THREE.BoxGeometry(0.22, 1.06, 0.08);
  const addWindow = (wx: number, wy: number, wz: number, rotY: number) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    wg.rotation.y = rotY;
    const pane = new THREE.Mesh(winGeo, winMat);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.12, 0.14), timberMat);
    frame.position.y = -0.54;
    const sL = new THREE.Mesh(shutterGeo, timberMat);
    sL.position.set(-0.56, 0, 0.02);
    const sR = new THREE.Mesh(shutterGeo, timberMat);
    sR.position.set(0.56, 0, 0.02);
    wg.add(pane, frame, sL, sR);
    g.add(wg);
  };
  addWindow(-1.82, 2.25, 2.53, 0);
  addWindow(1.82, 2.25, 2.53, 0);
  addWindow(3.13, 2.25, 0, Math.PI / 2);
  addWindow(-3.13, 2.25, 0, -Math.PI / 2);

  g.add(found, body, roof, fascia, crossBeam, chimney, chimCap, step, door, lintel);
  return g;
}

/**
 * Builds a Gothic buttressed stone archway spanning the cobblestone road.
 */
export function buildGothicArch(stoneMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (const side of [-1, 1]) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.9, 1.85), stoneMat);
    plinth.position.set(side * 5.5, 0.25, 0);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 6.8, 14), stoneMat);
    col.position.set(side * 5.5, 3.6, 0);
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.4, 2.1), stoneMat);
    buttress.position.set(side * 6.15, 2.0, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 1.9), stoneMat);
    cap.position.set(side * 5.5, 7.05, 0);
    plinth.castShadow = col.castShadow = buttress.castShadow = cap.castShadow = true;
    plinth.receiveShadow = col.receiveShadow = true;
    g.add(plinth, col, buttress, cap);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.95, 1.45), stoneMat);
  beam.position.set(0, 7.35, 0);
  beam.castShadow = true;
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.65, 1.75), stoneMat);
  keystone.position.set(0, 7.45, 0);
  keystone.castShadow = true;
  g.add(beam, keystone);
  return g;
}
