import * as THREE from 'three';

/**
 * Bespoke Category-3 Hero Assets (Game Bible Section 15):
 * - Piuu (Cursed Sovereign Form)
 * - Piuu (Original Princess Form)
 * - The Bone Throne with binding chains & fracture crystal
 * - The Surviving Palace of Piulandia with swinging golden gates
 * - The Curse Entity
 * - Relic Seals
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

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x161116,
    roughness: 0.35,
    metalness: 0.65,
  });
  const mantleMat = new THREE.MeshStandardMaterial({
    color: 0x1e1318,
    roughness: 0.85,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xd8ceba,
    roughness: 0.6,
    metalness: 0.08,
  });
  const crimsonGlow = new THREE.MeshBasicMaterial({ color: 0xe64848 });

  // Flowing dark sovereign gown
  const gown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 1.05, 2.35, 14), mantleMat);
  gown.position.y = 1.18;
  gown.castShadow = true;
  body.add(gown);

  // Armored shoulders / corsage
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.9, 10), obsidianMat);
  torso.position.y = 2.05;
  torso.castShadow = true;
  body.add(torso);

  const pauldronGeo = new THREE.ConeGeometry(0.3, 0.65, 6);
  const pL = new THREE.Mesh(pauldronGeo, boneMat);
  pL.position.set(-0.55, 2.48, 0);
  pL.rotation.z = 0.65;
  const pR = new THREE.Mesh(pauldronGeo, boneMat);
  pR.position.set(0.55, 2.48, 0);
  pR.rotation.z = -0.65;
  body.add(pL, pR);

  // Bound sorrowful glowing heart core
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), crimsonGlow);
  core.position.set(0, 2.1, -0.34);
  body.add(core);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), new THREE.MeshStandardMaterial({ color: 0xc2b6be, roughness: 0.5 }));
  head.position.y = 2.86;
  head.castShadow = true;
  body.add(head);

  // Pale sorrowful eyes
  const eyeGeo = new THREE.SphereGeometry(0.036, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ color: 0xffd0d0 }));
  eyeL.position.set(-0.1, 2.88, -0.26);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  body.add(eyeL, eyeR);

  // Tall horned obsidian & bone crown
  const crown = new THREE.Group();
  crown.position.y = 3.05;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 6, 16), obsidianMat);
  band.rotation.x = Math.PI / 2;
  crown.add(band);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const h = i % 2 === 0 ? 0.95 : 0.52;
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, h, 5), i % 2 === 0 ? boneMat : obsidianMat);
    horn.position.set(Math.cos(ang) * 0.27, h * 0.45, Math.sin(ang) * 0.27);
    horn.rotation.z = -Math.cos(ang) * 0.35;
    horn.rotation.x = Math.sin(ang) * 0.25;
    crown.add(horn);
  }
  body.add(crown);

  // Spectral tattered shadow wings
  const wings = new THREE.Group();
  wings.position.set(0, 2.3, 0.25);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 2.8, 4),
      new THREE.MeshStandardMaterial({ color: 0x1a0e12, roughness: 0.9, transparent: true, opacity: 0.85 })
    );
    wing.position.set(side * 1.15, 0.2, 0.2);
    wing.rotation.z = side * -1.1;
    wing.rotation.x = 0.25;
    wings.add(wing);
  }
  body.add(wings);

  // Binding curse chains extending back to the Bone Throne
  const chains: THREE.Mesh[] = [];
  const chainMat = new THREE.MeshStandardMaterial({
    color: 0xc93b3b,
    emissive: 0x6b1010,
    emissiveIntensity: 0.8,
    roughness: 0.35,
    metalness: 0.7,
  });
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const high = i < 2 ? 1 : -1;
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.6, 8), chainMat);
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

  const gownMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead2,
    roughness: 0.52,
    metalness: 0.08,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6be63,
    roughness: 0.28,
    metalness: 0.82,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x2c2019,
    roughness: 0.68,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf0d2bc,
    roughness: 0.55,
  });

  // Ivory & gold royal gown
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.88, 1.55, 16), gownMat);
  skirt.position.y = 0.78;
  skirt.castShadow = true;
  body.add(skirt);

  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 8, 18), goldMat);
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 1.48;
  body.add(sash);

  const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.24, 0.62, 12), gownMat);
  bodice.position.y = 1.75;
  bodice.castShadow = true;
  body.add(bodice);

  // Delicate sleeves
  const sleeveGeo = new THREE.CapsuleGeometry(0.08, 0.42, 4, 8);
  const sL = new THREE.Mesh(sleeveGeo, gownMat);
  sL.position.set(-0.34, 1.72, 0);
  sL.rotation.z = 0.28;
  const sR = sL.clone();
  sR.position.x = 0.34;
  sR.rotation.z = -0.28;
  body.add(sL, sR);

  // Head & flowing hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), skinMat);
  head.position.y = 2.28;
  head.castShadow = true;
  body.add(head);

  const hairBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.75, 6, 10), hairMat);
  hairBack.position.set(0, 1.98, 0.16);
  body.add(hairBack);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairCap.position.set(0, 2.31, 0.02);
  body.add(hairCap);

  // Golden blossom tiara
  const tiara = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 6, 16), goldMat);
  tiara.rotation.x = Math.PI / 2 - 0.2;
  tiara.position.set(0, 2.48, -0.02);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0xfff1b5 }));
  gem.position.set(0, 2.55, -0.2);
  body.add(tiara, gem);

  // Gentle golden dawn aura behind her
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.68, 32),
    new THREE.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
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
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xd8ceb8, roughness: 0.64, metalness: 0.06 });
  const darkBoneMat = new THREE.MeshStandardMaterial({ color: 0x8a8172, roughness: 0.72, metalness: 0.1 });
  const obsidianMat = new THREE.MeshStandardMaterial({ color: 0x191519, roughness: 0.38, metalness: 0.55 });

  // Stepped dais
  for (let i = 0; i < 3; i++) {
    const r = 6.2 - i * 1.1;
    const step = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.35, r, 0.45, 8), obsidianMat);
    step.position.y = 0.22 + i * 0.42;
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }

  // Throne seat block
  const seat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 2.8), obsidianMat);
  seat.position.set(0, 1.9, -0.2);
  seat.castShadow = true;
  group.add(seat);

  const shards: THREE.Mesh[] = [];
  // Towering skeletal backrest rib arches
  for (let i = 0; i < 7; i++) {
    const t = (i - 3) / 3;
    const h = 8.4 - Math.abs(t) * 2.8;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.42, h, 6), i % 2 === 0 ? boneMat : darkBoneMat);
    spire.position.set(t * 2.6, 2.4 + h * 0.42, -1.65 - (1 - Math.abs(t)) * 0.6);
    spire.rotation.z = -t * 0.36;
    spire.rotation.x = -0.14;
    spire.castShadow = true;
    group.add(spire);
    shards.push(spire);
  }

  // Sweeping side rib arms
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(2.1 + j * 0.55, 0.16, 6, 16, Math.PI * 0.72), boneMat);
      rib.position.set(side * 1.5, 3.2 + j * 1.35, -0.8);
      rib.rotation.y = side * -Math.PI * 0.35;
      rib.rotation.z = side * 0.35;
      rib.castShadow = true;
      group.add(rib);
      shards.push(rib);
    }
  }

  // Fracture Crystal at front base of the throne
  const fractureCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.75, 0),
    new THREE.MeshStandardMaterial({
      color: 0xff5a5a,
      emissive: 0xc92a2a,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.3,
    })
  );
  fractureCrystal.position.set(0, 2.1, 2.2);
  group.add(fractureCrystal);

  const glowLight = new THREE.PointLight(0xd93838, 12, 26, 1.4);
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
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xefe5cf, roughness: 0.42, metalness: 0.08 });
  const warmStoneMat = new THREE.MeshStandardMaterial({ color: 0xd4c3a3, roughness: 0.58 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe2b85c, roughness: 0.28, metalness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffe8b0,
    emissive: 0xffcf70,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  // Grand courtyard facade wall
  const baseWall = new THREE.Mesh(new THREE.BoxGeometry(22, 10, 4), marbleMat);
  baseWall.position.set(0, 5, -2);
  baseWall.castShadow = true;
  baseWall.receiveShadow = true;
  group.add(baseWall);

  // Central high keep
  const keep = new THREE.Mesh(new THREE.BoxGeometry(10, 18, 6), marbleMat);
  keep.position.set(0, 9, -4.5);
  keep.castShadow = true;
  group.add(keep);

  // Golden central dome
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4.4, 20, 16, 0, Math.PI * 2, 0, Math.PI / 2), goldMat);
  dome.position.set(0, 18, -4.5);
  group.add(dome);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.4, 4.5, 8), goldMat);
  spire.position.set(0, 24.4, -4.5);
  group.add(spire);

  // Flanking slender towers
  for (const side of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 16, 12), warmStoneMat);
    tower.position.set(side * 10.5, 8, -2.5);
    tower.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.5, 12), goldMat);
    roof.position.set(side * 10.5, 18.6, -2.5);
    group.add(tower, roof);
  }

  // Luminous rose window
  const windowGlow = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), glassMat);
  windowGlow.position.set(0, 13.5, -1.4);
  group.add(windowGlow);

  // Arch recess behind gates
  const recess = new THREE.Mesh(new THREE.BoxGeometry(5.6, 6.8, 1.5), new THREE.MeshBasicMaterial({ color: 0xffebc2 }));
  recess.position.set(0, 3.4, -0.35);
  group.add(recess);

  // Swinging double golden gates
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
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.4,
      roughness: 0.15,
      metalness: 0.4,
    })
  );
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.045, 8, 24),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })
  );
  const ring2 = ring1.clone();
  ring2.rotation.y = Math.PI / 2;
  const light = new THREE.PointLight(col, 6, 12, 1.5);
  g.add(core, ring1, ring2, light);
  return g;
}

export function createCurseEntity(): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.5, 1),
    new THREE.MeshStandardMaterial({
      color: 0x180507,
      emissive: 0xb82424,
      emissiveIntensity: 1.25,
      roughness: 0.25,
      metalness: 0.5,
      wireframe: false,
    })
  );
  const outer = new THREE.Mesh(
    new THREE.TorusKnotGeometry(1.9, 0.14, 48, 8),
    new THREE.MeshBasicMaterial({ color: 0xee4444, transparent: true, opacity: 0.72 })
  );
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.07, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })
  );
  const light = new THREE.PointLight(0xff3838, 16, 28, 1.4);
  g.add(core, outer, halo, light);
  return g;
}
