import * as THREE from 'three';

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  cloak: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  swordPivot: THREE.Group;
  swordGlow: THREE.Mesh;
  lanternLight: THREE.PointLight;
  lanternBulb: THREE.Mesh;
  shieldAura: THREE.Mesh;
  pulseRing: THREE.Mesh;
}

export function createPlayerModel(): PlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cloakMat = new THREE.MeshStandardMaterial({
    color: 0x262932,
    roughness: 0.85,
    metalness: 0.08,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x4b3526,
    roughness: 0.78,
    metalness: 0.12,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a156,
    roughness: 0.35,
    metalness: 0.78,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xcab09c,
    roughness: 0.65,
  });

  // Boots / Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.72, 0);
  const legGeo = new THREE.CapsuleGeometry(0.11, 0.42, 4, 8);
  const legMeshL = new THREE.Mesh(legGeo, leatherMat);
  legMeshL.position.y = -0.34;
  legMeshL.castShadow = true;
  leftLeg.add(legMeshL);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.72, 0);
  const legMeshR = new THREE.Mesh(legGeo, leatherMat);
  legMeshR.position.y = -0.34;
  legMeshR.castShadow = true;
  rightLeg.add(legMeshR);

  body.add(leftLeg, rightLeg);

  // Torso tunic
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.78, 10), leatherMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  body.add(torso);

  // Belt & brass buckle
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 16), brassMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.86;
  body.add(belt);

  // Shoulder mantle
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.28, 12), cloakMat);
  mantle.position.y = 1.42;
  mantle.castShadow = true;
  body.add(mantle);

  // Flowing cloak
  const cloak = new THREE.Mesh(
    new THREE.ConeGeometry(0.56, 1.32, 10, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x20242c,
      roughness: 0.9,
      side: THREE.DoubleSide,
    })
  );
  cloak.position.set(0, 0.86, 0.14);
  cloak.rotation.x = 0.18;
  cloak.castShadow = true;
  body.add(cloak);

  // Head & traveler hood
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), skinMat);
  head.position.set(0, 1.69, -0.02);
  head.castShadow = true;
  body.add(head);

  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.72), cloakMat);
  hood.position.set(0, 1.72, 0.04);
  hood.rotation.x = -0.35;
  hood.castShadow = true;
  body.add(hood);

  // Subtle scarf tail
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.42), new THREE.MeshStandardMaterial({ color: 0x7c463c, roughness: 0.9 }));
  scarf.position.set(0, 1.5, 0.18);
  scarf.rotation.x = 0.35;
  body.add(scarf);

  // Left arm carrying warm brass investigator lantern
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.39, 1.4, 0);
  const armGeo = new THREE.CapsuleGeometry(0.085, 0.42, 4, 8);
  const armL = new THREE.Mesh(armGeo, cloakMat);
  armL.position.y = -0.26;
  armL.castShadow = true;
  leftArm.add(armL);

  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(-0.04, -0.58, -0.22);
  const lanternCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.07, 6), brassMat);
  lanternCap.position.y = 0.11;
  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.05, 6), brassMat);
  lanternBase.position.y = -0.11;
  const lanternBulb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.095, 1),
    new THREE.MeshBasicMaterial({ color: 0xffe09c })
  );
  const lanternLight = new THREE.PointLight(0xffcf82, 5.5, 15, 1.5);
  lanternLight.position.y = 0;
  lanternGroup.add(lanternCap, lanternBase, lanternBulb, lanternLight);
  leftArm.add(lanternGroup);
  body.add(leftArm);

  // Right arm holding Relic Blade
  const rightArm = new THREE.Group();
  rightArm.position.set(0.39, 1.4, 0);
  const armR = new THREE.Mesh(armGeo, cloakMat);
  armR.position.y = -0.26;
  armR.castShadow = true;
  rightArm.add(armR);

  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.04, -0.5, -0.12);
  swordPivot.rotation.x = -Math.PI * 0.35;

  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.3, 8), leatherMat);
  const crossguard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.07), brassMat);
  crossguard.position.y = 0.14;
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 1.15, 0.025),
    new THREE.MeshStandardMaterial({ color: 0xdce4f0, roughness: 0.2, metalness: 0.9 })
  );
  blade.position.y = 0.72;
  blade.castShadow = true;

  const swordGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.095, 1.12, 0.032),
    new THREE.MeshBasicMaterial({ color: 0xffe094, transparent: true, opacity: 0.18 })
  );
  swordGlow.position.y = 0.72;

  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.18, 4), new THREE.MeshStandardMaterial({ color: 0xe6edf5, metalness: 0.9, roughness: 0.18 }));
  bladeTip.position.y = 1.38;
  bladeTip.rotation.y = Math.PI / 4;

  swordPivot.add(hilt, crossguard, blade, swordGlow, bladeTip);
  rightArm.add(swordPivot);
  body.add(rightArm);

  // Guard / Shield aura sphere (subtle)
  const shieldAura = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0xf4cf84,
      transparent: true,
      opacity: 0,
      wireframe: true,
    })
  );
  shieldAura.position.y = 1.08;
  root.add(shieldAura);

  // Relic Pulse shockwave ring
  const pulseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 1.0, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffe29a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.position.y = 0.14;
  root.add(pulseRing);

  return {
    root,
    body,
    cloak,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    swordPivot,
    swordGlow,
    lanternLight,
    lanternBulb,
    shieldAura,
    pulseRing,
  };
}
