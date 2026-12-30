import * as THREE from 'three';

/**
 * High-Detail Category-3 Hero Assets using PBR MeshPhysicalMaterial (clearcoat,
 * sheen, metallic reflections via HDR IBL).
 */

export interface SovereignRig {
  group: THREE.Group;
  body: THREE.Group;
  wings: THREE.Group;
  crown: THREE.Group;
  core: THREE.Mesh;
  chains: THREE.Mesh[];
}

export function createPiuuSovereign(): SovereignRig {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: 0x151015,
    roughness: 0.22,
    metalness: 0.78,
    clearcoat: 0.7,
    clearcoatRoughness: 0.15,
  });
  const mantleMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c1116,
    roughness: 0.86,
    metalness: 0.12,
    sheen: 0.8,
    sheenColor: new THREE.Color(0x6e2b33),
    side: THREE.DoubleSide,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xdfd5c2,
    roughness: 0.56,
    metalness: 0.06,
  });
  const crimsonGlow = new THREE.MeshBasicMaterial({ color: 0xff5252 });

  const gown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 1.12, 2.4, 24), mantleMat);
  gown.position.y = 1.2;
  gown.castShadow = true;
  body.add(gown);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.92, 16), obsidianMat);
  torso.position.y = 2.08;
  torso.castShadow = true;
  body.add(torso);

  const pauldronGeo = new THREE.ConeGeometry(0.32, 0.72, 8);
  const pL = new THREE.Mesh(pauldronGeo, boneMat);
  pL.position.set(-0.58, 2.52, 0);
  pL.rotation.z = 0.65;
  const pR = pL.clone();
  pR.position.x = 0.58;
  pR.rotation.z = -0.65;
  body.add(pL, pR);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 2), crimsonGlow);
  core.position.set(0, 2.12, -0.35);
  body.add(core);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 20, 18),
    new THREE.MeshPhysicalMaterial({ color: 0xcabec5, roughness: 0.45, clearcoat: 0.12 })
  );
  head.position.y = 2.88;
  head.castShadow = true;
  body.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.036, 10, 10);
  const eyeL = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ color: 0xffdede }));
  eyeL.position.set(-0.1, 2.9, -0.27);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  body.add(eyeL, eyeR);

  const crown = new THREE.Group();
  crown.position.y = 3.07;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.048, 8, 24), obsidianMat);
  band.rotation.x = Math.PI / 2;
  crown.add(band);

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const h = i % 2 === 0 ? 1.05 : 0.58;
    const horn = new THREE.Mesh(
      new THREE.ConeGeometry(0.056, h, 8),
      i % 2 === 0 ? boneMat : obsidianMat
    );
    horn.position.set(Math.cos(ang) * 0.27, h * 0.46, Math.sin(ang) * 0.27);
    horn.rotation.z = -Math.cos(ang) * 0.34;
    horn.rotation.x = Math.sin(ang) * 0.24;
    crown.add(horn);
  }
  body.add(crown);

  const wings = new THREE.Group();
  wings.position.set(0, 2.32, 0.26);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(
      new THREE.ConeGeometry(1.05, 3.0, 6),
      new THREE.MeshStandardMaterial({ color: 0x1a0d12, roughness: 0.9, transparent: true, opacity: 0.86 })
    );
    wing.position.set(side * 1.25, 0.22, 0.22);
    wing.rotation.z = side * -1.12;
    wing.rotation.x = 0.25;
    wings.add(wing);
  }
  body.add(wings);

  const chains: THREE.Mesh[] = [];
  const chainMat = new THREE.MeshStandardMaterial({
    color: 0xd93d3d,
    emissive: 0x7c1212,
    emissiveIntensity: 1.1,
    roughness: 0.3,
    metalness: 0.82,
  });
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const high = i < 2 ? 1 : -1;
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 3.7, 10), chainMat);
    chain.position.set(side * 1.15, 2.2 + high * 0.65, 1.35);
    chain.rotation.z = side * (high > 0 ? 0.55 : -0.4);
    chain.rotation.x = 0.8;
    group.add(chain);
    chains.push(chain);
  }

  return { group, body, wings, crown, core, chains };
}

export interface PrincessRig {
  group: THREE.Group;
  body: THREE.Group;
  halo: THREE.Mesh;
}

export function createPiuuPrincess(): PrincessRig {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const gownMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6edd8,
    roughness: 0.55,
    sheen: 0.85,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(0xfff5dc),
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6be63,
    roughness: 0.2,
    metalness: 0.92,
    clearcoat: 0.55,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c1f17,
    roughness: 0.52,
    sheen: 0.4,
    sheenColor: new THREE.Color(0x6b4f39),
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0d2bc, roughness: 0.55 });

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.92, 1.56, 28), gownMat);
  skirt.position.y = 0.78;
  skirt.castShadow = true;
  body.add(skirt);

  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 10, 24), goldMat);
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 1.48;
  body.add(sash);

  const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.24, 0.62, 18), gownMat);
  bodice.position.y = 1.75;
  bodice.castShadow = true;
  body.add(bodice);

  const sleeveGeo = new THREE.CapsuleGeometry(0.08, 0.42, 6, 12);
  const sL = new THREE.Mesh(sleeveGeo, gownMat);
  sL.position.set(-0.34, 1.72, 0);
  sL.rotation.z = 0.28;
  const sR = sL.clone();
  sR.position.x = 0.34;
  sR.rotation.z = -0.28;
  body.add(sL, sR);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 22, 20), skinMat);
  head.position.y = 2.28;
  head.castShadow = true;
  body.add(head);

  const hairBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.78, 8, 14), hairMat);
  hairBack.position.set(0, 1.98, 0.16);
  body.add(hairBack);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.position.set(0, 2.31, 0.02);
  body.add(hairCap);

  const tiara = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.026, 8, 24), goldMat);
  tiara.rotation.x = Math.PI / 2 - 0.2;
  tiara.position.set(0, 2.48, -0.02);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 1), new THREE.MeshBasicMaterial({ color: 0xfff3c2 }));
  gem.position.set(0, 2.55, -0.2);
  body.add(tiara, gem);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.7, 42),
    new THREE.MeshBasicMaterial({ color: 0xffe5a4, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  halo.position.set(0, 2.28, 0.35);
  body.add(halo);

  return { group, body, halo };
}

export interface BoneThroneRig {
  group: THREE.Group;
  fractureCrystal: THREE.Mesh;
  shards: THREE.Mesh[];
  glowLight: THREE.PointLight;
}

export function createBoneThrone(): BoneThroneRig {
  const group = new THREE.Group();
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xded4c0, roughness: 0.58, metalness: 0.06 });
  const darkBoneMat = new THREE.MeshStandardMaterial({ color: 0x8d8373, roughness: 0.68, metalness: 0.12 });
  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: 0x161316,
    roughness: 0.24,
    metalness: 0.7,
    clearcoat: 0.8,
  });

  for (let i = 0; i < 3; i++) {
    const r = 6.2 - i * 1.1;
    const step = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.32, r, 0.45, 12), obsidianMat);
    step.position.y = 0.22 + i * 0.42;
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }

  const seat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.38, 2.8), obsidianMat);
  seat.position.set(0, 1.9, -0.2);
  seat.castShadow = true;
  group.add(seat);

  const shards: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const t = (i - 4) / 4;
    const h = 9.0 - Math.abs(t) * 3.1;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.42, h, 8), i % 2 === 0 ? boneMat : darkBoneMat);
    spire.position.set(t * 2.75, 2.4 + h * 0.42, -1.65 - (1 - Math.abs(t)) * 0.7);
    spire.rotation.z = -t * 0.38;
    spire.rotation.x = -0.14;
    spire.castShadow = true;
    group.add(spire);
    shards.push(spire);
  }

  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(2.15 + j * 0.56, 0.17, 10, 22, Math.PI * 0.72), boneMat);
      rib.position.set(side * 1.5, 3.2 + j * 1.35, -0.8);
      rib.rotation.y = side * -Math.PI * 0.35;
      rib.rotation.z = side * 0.35;
      rib.castShadow = true;
      group.add(rib);
      shards.push(rib);
    }
  }

  const fractureCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.76, 1),
    new THREE.MeshPhysicalMaterial({
      color: 0xff5a5a,
      emissive: 0xd62c2c,
      emissiveIntensity: 1.8,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
    })
  );
  fractureCrystal.position.set(0, 2.1, 2.2);
  group.add(fractureCrystal);

  const glowLight = new THREE.PointLight(0xe03a3a, 14, 28, 1.35);
  glowLight.position.set(0, 4.2, 2.4);
  group.add(glowLight);

  return { group, fractureCrystal, shards, glowLight };
}

export interface PalaceRig {
  group: THREE.Group;
  leftGate: THREE.Group;
  rightGate: THREE.Group;
  windowGlow: THREE.Mesh;
}

export function createPalaceOfPiulandia(): PalaceRig {
  const group = new THREE.Group();
  const marbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1e7d1,
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.38,
  });
  const warmStoneMat = new THREE.MeshStandardMaterial({ color: 0xd7c5a4, roughness: 0.5 });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6be62,
    roughness: 0.2,
    metalness: 0.94,
    clearcoat: 0.5,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffeab8,
    emissive: 0xffcf70,
    emissiveIntensity: 1.35,
    roughness: 0.14,
  });

  const baseWall = new THREE.Mesh(new THREE.BoxGeometry(22, 10, 4), marbleMat);
  baseWall.position.set(0, 5, -2);
  baseWall.castShadow = true;
  baseWall.receiveShadow = true;
  group.add(baseWall);

  // Fluted marble facade pilasters
  for (let x = -9; x <= 9; x += 3) {
    if (Math.abs(x) < 2.5) continue;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 9.6, 14), marbleMat);
    col.position.set(x, 4.8, 0.18);
    col.castShadow = true;
    group.add(col);
  }

  const keep = new THREE.Mesh(new THREE.BoxGeometry(10, 18, 6), marbleMat);
  keep.position.set(0, 9, -4.5);
  keep.castShadow = true;
  group.add(keep);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(4.45, 28, 20, 0, Math.PI * 2, 0, Math.PI / 2), goldMat);
  dome.position.set(0, 18, -4.5);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.42, 4.8, 12), goldMat);
  spire.position.set(0, 24.5, -4.5);
  group.add(dome, spire);

  for (const side of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.55, 16, 18), warmStoneMat);
    tower.position.set(side * 10.5, 8, -2.5);
    tower.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.65, 5.8, 16), goldMat);
    roof.position.set(side * 10.5, 18.8, -2.5);
    group.add(tower, roof);
  }

  const windowGlow = new THREE.Mesh(new THREE.CircleGeometry(2.25, 32), glassMat);
  windowGlow.position.set(0, 13.5, -1.4);
  group.add(windowGlow);

  const recess = new THREE.Mesh(new THREE.BoxGeometry(5.6, 6.8, 1.5), new THREE.MeshBasicMaterial({ color: 0xffefc9 }));
  recess.position.set(0, 3.4, -0.35);
  group.add(recess);

  const leftGate = new THREE.Group();
  leftGate.position.set(-2.7, 0, 0.25);
  const gateLeafL = new THREE.Mesh(new THREE.BoxGeometry(2.65, 6.5, 0.28), goldMat);
  gateLeafL.position.set(1.32, 3.25, 0);
  leftGate.add(gateLeafL);

  const rightGate = new THREE.Group();
  rightGate.position.set(2.7, 0, 0.25);
  const gateLeafR = new THREE.Mesh(new THREE.BoxGeometry(2.65, 6.5, 0.28), goldMat);
  gateLeafR.position.set(-1.32, 3.25, 0);
  rightGate.add(gateLeafR);

  group.add(leftGate, rightGate);

  return { group, leftGate, rightGate, windowGlow };
}

export function createSealOrb(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const col = new THREE.Color(colorHex);
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 1),
    new THREE.MeshPhysicalMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.75,
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 1.0,
    })
  );
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.045, 10, 32),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 })
  );
  const ring2 = ring1.clone();
  ring2.rotation.y = Math.PI / 2;
  const light = new THREE.PointLight(col, 7.5, 14, 1.4);
  g.add(core, ring1, ring2, light);
  return g;
}

export function createCurseEntity(): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.5, 2),
    new THREE.MeshPhysicalMaterial({
      color: 0x160406,
      emissive: 0xc92626,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.6,
      clearcoat: 0.85,
    })
  );
  const outer = new THREE.Mesh(
    new THREE.TorusKnotGeometry(1.9, 0.14, 64, 12),
    new THREE.MeshBasicMaterial({ color: 0xff4848, transparent: true, opacity: 0.8 })
  );
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(2.65, 0.07, 10, 42),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })
  );
  const light = new THREE.PointLight(0xff3838, 18, 30, 1.35);
  g.add(core, outer, halo, light);
  return g;
}
