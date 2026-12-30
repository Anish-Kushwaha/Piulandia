import * as THREE from 'three';

export interface CheckpointRig {
  group: THREE.Group;
  setLit: (lit: boolean) => void;
  update: (t: number) => void;
}

export function createCheckpointBrazier(initialLit: boolean): CheckpointRig {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x454246, roughness: 0.78 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a282c, roughness: 0.48, metalness: 0.65 });

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 1.05, 8), stoneMat);
  ped.position.y = 0.52;
  ped.castShadow = true;
  ped.receiveShadow = true;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.35, 0.32, 8), ironMat);
  bowl.position.y = 1.15;
  bowl.castShadow = true;

  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd07a, transparent: true, opacity: initialLit ? 0.92 : 0 });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 7), flameMat);
  flame.position.y = 1.65;

  const light = new THREE.PointLight(0xffb860, initialLit ? 7.5 : 0, 14, 1.5);
  light.position.y = 2.0;

  group.add(ped, bowl, flame, light);

  let lit = initialLit;
  const setLit = (v: boolean) => {
    lit = v;
    flameMat.opacity = v ? 0.92 : 0;
    light.intensity = v ? 7.5 : 0;
  };
  const update = (t: number) => {
    if (!lit) return;
    flame.scale.set(1 + Math.sin(t * 9) * 0.08, 1 + Math.cos(t * 11) * 0.12, 1);
    light.intensity = 7.0 + Math.sin(t * 7.5) * 1.1;
  };
  return { group, setLit, update };
}
