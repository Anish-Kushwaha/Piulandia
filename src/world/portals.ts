import * as THREE from 'three';

export interface PortalRig {
  group: THREE.Group;
  ring: THREE.Mesh;
  innerVeil: THREE.Mesh;
  light: THREE.PointLight;
  setUnlocked: (unlocked: boolean) => void;
  update: (t: number) => void;
}

export function createRealmPortal(accentHex: string, unlockedInitial: boolean): PortalRig {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x35353c, roughness: 0.76, metalness: 0.12 });
  const accentCol = new THREE.Color(accentHex);

  // Twin carved obelisks
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 6.2, 0.95), stoneMat);
    pillar.position.set(side * 2.55, 3.1, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.35, 4), stoneMat);
    cap.position.set(side * 2.55, 6.85, 0);
    cap.rotation.y = Math.PI / 4;
    group.add(pillar, cap);
  }

  // Arch lintel
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.85, 1.25), stoneMat);
  lintel.position.set(0, 6.2, 0);
  lintel.castShadow = true;
  group.add(lintel);

  // Floating rune ring
  const ringMat = new THREE.MeshStandardMaterial({
    color: accentCol,
    emissive: accentCol,
    emissiveIntensity: unlockedInitial ? 1.4 : 0.12,
    roughness: 0.25,
    metalness: 0.6,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.12, 8, 32), ringMat);
  ring.position.set(0, 3.0, 0);
  group.add(ring);

  // Shimmering portal veil
  const veilMat = new THREE.MeshBasicMaterial({
    color: accentCol,
    transparent: true,
    opacity: unlockedInitial ? 0.42 : 0.06,
    side: THREE.DoubleSide,
  });
  const innerVeil = new THREE.Mesh(new THREE.CircleGeometry(1.9, 28), veilMat);
  innerVeil.position.set(0, 3.0, 0);
  group.add(innerVeil);

  const light = new THREE.PointLight(accentCol, unlockedInitial ? 9 : 0.8, 16, 1.5);
  light.position.set(0, 3.1, 1.4);
  group.add(light);

  let unlocked = unlockedInitial;
  const setUnlocked = (u: boolean) => {
    unlocked = u;
    ringMat.emissiveIntensity = u ? 1.5 : 0.12;
    veilMat.opacity = u ? 0.44 : 0.05;
    light.intensity = u ? 9.5 : 0.8;
  };

  const update = (t: number) => {
    if (unlocked) {
      ring.rotation.z = t * 0.45;
      veilMat.opacity = 0.34 + Math.sin(t * 2.5) * 0.1;
      light.intensity = 8.5 + Math.sin(t * 3.1) * 1.6;
    } else {
      ring.rotation.z = t * 0.06;
    }
  };

  return { group, ring, innerVeil, light, setUnlocked, update };
}
