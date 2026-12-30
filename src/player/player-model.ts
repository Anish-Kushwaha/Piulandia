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

  // Realistic PBR materials with sheen (cloth), metalness/clearcoat (armor & steel)
  const cloakMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d2028,
    roughness: 0.88,
    metalness: 0.05,
    sheen: 0.55,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0x3a4354),
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a1e,
    roughness: 0.68,
    metalness: 0.14,
  });
  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0xaab4c2,
    roughness: 0.24,
    metalness: 0.92,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd0a85b,
    roughness: 0.26,
    metalness: 0.88,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xcba993,
    roughness: 0.62,
  });

  // Armored Greaves & Boots
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.74, 0);
  const thighL = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.24, 6, 12), leatherMat);
  thighL.position.y = -0.18;
  const shinL = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.36, 12), steelMat);
  shinL.position.y = -0.46;
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.27), leatherMat);
  bootL.position.set(0, -0.66, -0.04);
  thighL.castShadow = shinL.castShadow = bootL.castShadow = true;
  leftLeg.add(thighL, shinL, bootL);

  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.18;
  body.add(leftLeg, rightLeg);

  // Layered cuirass torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.76, 14), leatherMat);
  torso.position.y = 1.09;
  torso.castShadow = true;
  body.add(torso);

  const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.26, 0.44, 12), steelMat);
  chestPlate.position.set(0, 1.24, -0.015);
  chestPlate.castShadow = true;
  body.add(chestPlate);

  // Brass filigree belt & satchel pouch
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.04, 8, 22), brassMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.88;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.06), brassMat);
  buckle.position.set(0, 0.88, -0.32);
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.11), leatherMat);
  pouch.position.set(-0.31, 0.86, 0.06);
  body.add(belt, buckle, pouch);

  // Sculpted shoulder mantle & layered steel pauldrons
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.5, 0.28, 16), cloakMat);
  mantle.position.y = 1.44;
  mantle.castShadow = true;
  body.add(mantle);

  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      steelMat
    );
    pauldron.position.set(side * 0.36, 1.44, 0);
    pauldron.rotation.z = side * -0.45;
    pauldron.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 6, 14), brassMat);
    rim.position.set(side * 0.39, 1.38, 0);
    rim.rotation.set(Math.PI / 2, 0, side * -0.45);
    body.add(pauldron, rim);
  }

  // Flowing heavy wool traveler cloak
  const cloak = new THREE.Mesh(
    new THREE.ConeGeometry(0.6, 1.38, 18, 2, true),
    new THREE.MeshPhysicalMaterial({
      color: 0x1a1e26,
      roughness: 0.92,
      sheen: 0.65,
      sheenColor: new THREE.Color(0x465268),
      side: THREE.DoubleSide,
    })
  );
  cloak.position.set(0, 0.84, 0.15);
  cloak.rotation.x = 0.2;
  cloak.castShadow = true;
  body.add(cloak);

  // Head & sculpted hooded cowl
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 16), skinMat);
  head.position.set(0, 1.7, -0.02);
  head.castShadow = true;
  body.add(head);

  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.285, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.72),
    cloakMat
  );
  hood.position.set(0, 1.73, 0.04);
  hood.rotation.x = -0.34;
  hood.castShadow = true;
  body.add(hood);

  // Crimson-burgundy scarf catching warm lantern light
  const scarf = new THREE.Mesh(
    new THREE.BoxGeometry(0.17, 0.075, 0.48),
    new THREE.MeshPhysicalMaterial({ color: 0x762d2a, roughness: 0.85, sheen: 0.6 })
  );
  scarf.position.set(0, 1.5, 0.22);
  scarf.rotation.x = 0.42;
  body.add(scarf);

  // Left arm carrying detailed caged brass lantern
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.4, 1.4, 0);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.42, 6, 10), cloakMat);
  armL.position.y = -0.26;
  armL.castShadow = true;
  leftArm.add(armL);

  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(-0.04, -0.58, -0.24);
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 6), brassMat);
  lanternCap.position.y = 0.15;
  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.05, 6), brassMat);
  lanternBase.position.y = -0.12;
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 4), brassMat);
    bar.position.set(Math.cos(ang) * 0.095, 0.01, Math.sin(ang) * 0.095);
    lanternGroup.add(bar);
  }
  const lanternBulb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.075, 2),
    new THREE.MeshBasicMaterial({ color: 0xffe8b0 })
  );
  const lanternLight = new THREE.PointLight(0xffcf7e, 7.5, 19, 1.4);
  lanternGroup.add(lanternCap, lanternBase, lanternBulb, lanternLight);
  leftArm.add(lanternGroup);
  body.add(leftArm);

  // Right arm holding forged Relic Longsword
  const rightArm = new THREE.Group();
  rightArm.position.set(0.4, 1.4, 0);
  const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.42, 6, 10), cloakMat);
  armR.position.y = -0.26;
  armR.castShadow = true;
  rightArm.add(armR);

  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.04, -0.5, -0.14);
  swordPivot.rotation.x = -Math.PI * 0.35;

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 1), brassMat);
  pommel.position.y = -0.16;
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.3, 10), leatherMat);
  const crossguard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.052, 0.075), brassMat);
  crossguard.position.y = 0.14;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.24, 0.022), steelMat);
  blade.position.y = 0.77;
  blade.castShadow = true;
  const fuller = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.92, 0.026),
    new THREE.MeshBasicMaterial({ color: 0xffdf96, transparent: true, opacity: 0.42 })
  );
  fuller.position.y = 0.68;

  const swordGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.105, 1.2, 0.034),
    new THREE.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.16 })
  );
  swordGlow.position.y = 0.77;

  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.2, 4), steelMat);
  bladeTip.position.y = 1.48;
  bladeTip.rotation.y = Math.PI / 4;

  swordPivot.add(pommel, hilt, crossguard, blade, fuller, swordGlow, bladeTip);
  rightArm.add(swordPivot);
  body.add(rightArm);

  const shieldAura = new THREE.Mesh(
    new THREE.SphereGeometry(1.08, 22, 16),
    new THREE.MeshBasicMaterial({ color: 0xf4cf84, transparent: true, opacity: 0, wireframe: true })
  );
  shieldAura.position.y = 1.08;
  root.add(shieldAura);

  const pulseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 1.0, 42),
    new THREE.MeshBasicMaterial({
      color: 0xffe4a0,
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
