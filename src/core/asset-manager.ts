import * as THREE from 'three';

/**
 * Tracks realm-scoped Three.js resources so every realm cleanly frees GPU memory
 * when transitioning to the next realm (Game Bible Section 26 / 38).
 */
export function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => materials.add(m));
      } else {
        materials.add(mesh.material);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => {
    // Only dispose textures owned directly by temporary materials, not shared TextureLibrary maps.
    m.dispose();
  });
}
