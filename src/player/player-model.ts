import * as THREE from 'three';

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group; // pelvis/hips pivot
  torsoGroup: THREE.Group; // upper spine counter-twist pivot
  headGroup: THREE.Group;
  cloak: THREE.Mesh;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  swordPivot: THREE.Group;
  swordGlow: THREE.Mesh;
  lanternLight: THREE.PointLight;
  lanternBulb: THREE.Mesh;
  shieldAura: THREE.Mesh;
  pulseRing: THREE.Mesh;
  customSlotGroup: THREE.Group;
}

/**
 * Full two-segment articulated bipedal skeleton for realistic walk, sprint, crouch,
 * double-jump tuck, heel-strike contact, spine counter-twist, and weighty slashes.
 */
export function createPlayerModel(): PlayerRig {
  const root = new THREE.Group();
  const customSlotGroup = new THREE.Group();
  customSlotGroup.visible = false;
  root.add(customSlotGroup);

  const body = new THREE.Group(); // pelvis pivot @ y=0.84
  body.position.y = 0.84;
  root.add(body);

  const torsoGroup = new THREE.Group();
  body.add(torsoGroup);

  const cloakMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d2028,
    roughness: 0.88,
    metalness: 0.05,
    sheen: 0.58,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0x3e495c),
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.68, metalness: 0.14 });
  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0xaeb8c7,
    roughness: 0.22,
    metalness: 0.92,
    clearcoat: 0.48,
    clearcoatRoughness: 0.16,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4ad5e, roughness: 0.24, metalness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xcba993, roughness: 0.62 });

  // Helper: articulated thigh -> knee -> shin greave -> boot
  const buildLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.175, -0.02, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.26, 6, 12), leatherMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), steelMat);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.076, 0.34, 12), steelMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.27), leatherMat);
    boot.position.set(0, -0.37, -0.055);
    boot.castShadow = true;
    knee.add(kneeCap, shin, boot);
    hip.add(knee);
    return { hip, knee };
  };

  const L = buildLeg(-1);
  const R = buildLeg(1);
  body.add(L.hip, R.hip);

  // Pelvis / leather tassets
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.22, 14), leatherMat);
  pelvis.position.y = 0.02;
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.04, 8, 22), brassMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.08;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.06), brassMat);
  buckle.position.set(0, 0.08, -0.31);
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.11), leatherMat);
  pouch.position.set(-0.3, 0.02, 0.06);
  torsoGroup.add(pelvis, belt, buckle, pouch);

  // Upper cuirass torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.26, 0.56, 14), leatherMat);
  torso.position.y = 0.38;
  torso.castShadow = true;
  const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.255, 0.42, 14), steelMat);
  chestPlate.position.set(0, 0.42, -0.015);
  chestPlate.castShadow = true;
  torsoGroup.add(torso, chestPlate);

  // Mantle & layered pauldrons
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.49, 0.26, 16), cloakMat);
  mantle.position.y = 0.63;
  mantle.castShadow = true;
  torsoGroup.add(mantle);

  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.195, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      steelMat
    );
    pauldron.position.set(side * 0.36, 0.62, 0);
    pauldron.rotation.z = side * -0.46;
    pauldron.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.018, 6, 14), brassMat);
    rim.position.set(side * 0.39, 0.56, 0);
    rim.rotation.set(Math.PI / 2, 0, side * -0.46);
    torsoGroup.add(pauldron, rim);
  }

  // Flowing heavy wool cloak
  const cloak = new THREE.Mesh(
    new THREE.ConeGeometry(0.58, 1.38, 18, 2, true),
    new THREE.MeshPhysicalMaterial({
      color: 0x1a1e26,
      roughness: 0.92,
      sheen: 0.65,
      sheenColor: new THREE.Color(0x465268),
      side: THREE.DoubleSide,
    })
  );
  cloak.position.set(0, 0.02, 0.16);
  cloak.rotation.x = 0.2;
  cloak.castShadow = true;
  torsoGroup.add(cloak);

  // Head & sculpted hooded cowl
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.88, -0.02);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.215, 18, 16), skinMat);
  head.castShadow = true;
  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.72),
    cloakMat
  );
  hood.position.set(0, 0.04, 0.055);
  hood.rotation.x = -0.34;
  hood.castShadow = true;
  const scarf = new THREE.Mesh(
    new THREE.BoxGeometry(0.17, 0.075, 0.48),
    new THREE.MeshPhysicalMaterial({ color: 0x762d2a, roughness: 0.85, sheen: 0.6 })
  );
  scarf.position.set(0, -0.18, 0.22);
  scarf.rotation.x = 0.42;
  headGroup.add(head, hood, scarf);
  torsoGroup.add(headGroup);

  // Articulated Left Arm + Elbow + Caged Brass Lantern
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.39, 0.58, 0);
  const upperL = new THREE.Mesh(new THREE.CapsuleGeometry(0.076, 0.24, 6, 10), cloakMat);
  upperL.position.y = -0.14;
  upperL.castShadow = true;
  leftArm.add(upperL);

  const leftForearm = new THREE.Group();
  leftForearm.position.set(0, -0.3, 0);
  const foreL = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 6, 10), steelMat);
  foreL.position.y = -0.12;
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(-0.04, -0.3, -0.16);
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
  const lanternLight = new THREE.PointLight(0xffcf7e, 7.5, 21, 1.38);
  lanternGroup.add(lanternCap, lanternBase, lanternBulb, lanternLight);
  leftForearm.add(foreL, lanternGroup);
  leftArm.add(leftForearm);
  torsoGroup.add(leftArm);

  // Articulated Right Arm + Elbow + Relic Longsword
  const rightArm = new THREE.Group();
  rightArm.position.set(0.39, 0.58, 0);
  const upperR = new THREE.Mesh(new THREE.CapsuleGeometry(0.076, 0.24, 6, 10), cloakMat);
  upperR.position.y = -0.14;
  upperR.castShadow = true;
  rightArm.add(upperR);

  const rightForearm = new THREE.Group();
  rightForearm.position.set(0, -0.3, 0);
  const foreR = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 6, 10), steelMat);
  foreR.position.y = -0.12;

  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.04, -0.24, -0.12);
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
  rightForearm.add(foreR, swordPivot);
  rightArm.add(rightForearm);
  torsoGroup.add(rightArm);

  const shieldAura = new THREE.Mesh(
    new THREE.SphereGeometry(1.08, 22, 16),
    new THREE.MeshBasicMaterial({ color: 0xf4cf84, transparent: true, opacity: 0, wireframe: true })
  );
  shieldAura.position.y = 1.08;
  root.add(shieldAura);

  const pulseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 1.0, 48),
    new THREE.MeshBasicMaterial({
      color: 0xffe49e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.position.y = 0.16;
  root.add(pulseRing);

  return {
    root,
    body,
    torsoGroup,
    headGroup,
    cloak,
    leftArm,
    leftForearm,
    rightArm,
    rightForearm,
    leftLeg: L.hip,
    leftKnee: L.knee,
    rightLeg: R.hip,
    rightKnee: R.knee,
    swordPivot,
    swordGlow,
    lanternLight,
    lanternBulb,
    shieldAura,
    pulseRing,
    customSlotGroup,
  };
}
