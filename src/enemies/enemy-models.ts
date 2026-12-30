import * as THREE from 'three';
import type { EnemyDef } from '../core/types';

export interface ActiveEnemy {
  def: EnemyDef;
  group: THREE.Group;
  body: THREE.Mesh;
  core: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  pos: THREE.Vector3;
  homePos: THREE.Vector3;
  hp: number;
  maxHp: number;
  attackCooldown: number;
  hitFlash: number;
  stunTimer: number;
  dead: boolean;
  fadeOpacity: number;
}

export function createEnemyMesh(def: EnemyDef): Pick<ActiveEnemy, 'group' | 'body' | 'core' | 'hpBarBg' | 'hpBarFill'> {
  const group = new THREE.Group();
  const baseCol = new THREE.Color(def.color);
  const accCol = new THREE.Color(def.accent);

  const mat = new THREE.MeshStandardMaterial({
    color: baseCol,
    roughness: 0.65,
    metalness: 0.2,
    transparent: true,
    opacity: 0.94,
  });

  const isHeavy = def.id.includes('guardian') || def.id.includes('knight');
  const isBeast = def.id.includes('beast');
  const scale = isHeavy ? 1.45 : isBeast ? 1.1 : 1.0;

  let body: THREE.Mesh;
  if (isBeast) {
    body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.72, 1.5), mat);
    body.position.y = 0.65;
  } else if (def.id.includes('spirit') || def.id.includes('wraith') || def.id.includes('eater')) {
    body = new THREE.Mesh(new THREE.ConeGeometry(0.62 * scale, 2.0 * scale, 8), mat);
    body.position.y = 1.18 * scale;
  } else {
    body = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * scale, 0.56 * scale, 1.85 * scale, 8), mat);
    body.position.y = 0.98 * scale;
  }
  body.castShadow = true;
  group.add(body);

  // Head / hood
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.28 * scale, 10, 10),
    new THREE.MeshStandardMaterial({ color: baseCol.clone().multiplyScalar(0.8), roughness: 0.55 })
  );
  head.position.set(0, (isBeast ? 0.9 : 1.98) * scale, isBeast ? -0.65 : 0);
  head.castShadow = true;
  group.add(head);

  // Glowing spectral eyes / core
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16 * scale, 0),
    new THREE.MeshBasicMaterial({ color: accCol, transparent: true, opacity: 0.9 })
  );
  core.position.set(0, (isBeast ? 0.85 : 1.65) * scale, isBeast ? -0.9 : -0.32 * scale);
  group.add(core);

  // Subtle weapon or horns for heavy/bone types
  if (isHeavy || def.id.includes('bone')) {
    const hornGeo = new THREE.ConeGeometry(0.08 * scale, 0.55 * scale, 5);
    const hL = new THREE.Mesh(hornGeo, new THREE.MeshStandardMaterial({ color: accCol, roughness: 0.4 }));
    hL.position.set(-0.22 * scale, 2.25 * scale, 0);
    hL.rotation.z = 0.45;
    const hR = hL.clone();
    hR.position.x = 0.22 * scale;
    hR.rotation.z = -0.45;
    group.add(hL, hR);
  }

  // Minimal floating HP bar (only shown when damaged)
  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x0b090b, side: THREE.DoubleSide, transparent: true, opacity: 0 })
  );
  hpBarBg.position.y = (isBeast ? 1.55 : 2.55) * scale;

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 0.06),
    new THREE.MeshBasicMaterial({ color: accCol, side: THREE.DoubleSide, transparent: true, opacity: 0 })
  );
  hpBarFill.position.y = (isBeast ? 1.55 : 2.55) * scale;
  hpBarFill.position.z = 0.01;
  group.add(hpBarBg, hpBarFill);

  return { group, body, core, hpBarBg, hpBarFill };
}
