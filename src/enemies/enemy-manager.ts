import * as THREE from 'three';
import type { DifficultyMode, EnemyDef, RealmConfig, RealmId } from '../core/types';
import enemiesData from '../../data/enemies.json';
import { createEnemyMesh, type ActiveEnemy } from './enemy-models';
import type { AudioManager } from '../core/audio-manager';

const ENEMY_MAP = new Map<string, EnemyDef>(
  (enemiesData.enemies as EnemyDef[]).map((e) => [e.id, e])
);

const DIFF_MULT: Record<DifficultyMode, number> = {
  story: 0.65,
  normal: 1.0,
  hard: 1.35,
  nightmare: 1.75,
};

export class EnemyManager {
  public enemies: ActiveEnemy[] = [];
  private container: THREE.Group;
  private audio: AudioManager;
  private currentDmgMult = 1;
  private currentSpdMult = 1;

  constructor(container: THREE.Group, audio: AudioManager) {
    this.container = container;
    this.audio = audio;
  }

  clear(): void {
    for (const e of this.enemies) {
      this.container.remove(e.group);
    }
    this.enemies = [];
  }

  spawn(enemyId: string, x: number, z: number, hpMult = 1): ActiveEnemy | null {
    const def = ENEMY_MAP.get(enemyId);
    if (!def) return null;
    const mesh = createEnemyMesh(def);
    mesh.group.position.set(x, 0, z);
    this.container.add(mesh.group);

    const maxHp = Math.max(20, Math.round(def.hp * hpMult));
    const active: ActiveEnemy = {
      def,
      ...mesh,
      pos: new THREE.Vector3(x, 0, z),
      homePos: new THREE.Vector3(x, 0, z),
      hp: maxHp,
      maxHp,
      attackCooldown: 0.8 + Math.random() * 0.55,
      hitFlash: 0,
      stunTimer: 0,
      dead: false,
      fadeOpacity: 1,
    };
    this.enemies.push(active);
    return active;
  }

  spawnForRealm(realm: RealmConfig, healedMode: boolean, userDiff: DifficultyMode): void {
    this.clear();
    if (healedMode) return;

    const dm = DIFF_MULT[userDiff] ?? 1.0;
    const rd = realm.difficulty;
    const hpMult = (rd?.enemyHpMult ?? 1.0) * dm;
    this.currentDmgMult = (rd?.enemyDamageMult ?? 1.0) * dm;
    this.currentSpdMult = (rd?.enemySpeedMult ?? 1.0) * (userDiff === 'nightmare' ? 1.15 : 1.0);

    // Escalating wave sizes across the expanded 144x156 territory!
    const spawns: Record<RealmId, Array<[string, number, number]>> = {
      last_road: [
        ['shadow_spirit', -7, 12],
        ['shadow_spirit', 8, 4],
        ['cursed_wanderer', -5, -6],
        ['cursed_wanderer', 7, -14],
        ['shadow_spirit', -24, 6],
      ],
      ashfall_wastes: [
        ['ash_wraith', -9, 10],
        ['cinder_beast', 9, 2],
        ['ash_wraith', -6, -8],
        ['ash_guardian', 0, -15],
        ['cinder_beast', -26, -2],
        ['ash_wraith', 24, 4],
      ],
      hollow_marsh: [
        ['the_drowned', -8, 8],
        ['marsh_wraith', 8, -2],
        ['the_drowned', 6, -12],
        ['marsh_wraith', -8, -14],
        ['the_drowned', -26, 8],
        ['marsh_wraith', 26, -10],
      ],
      bramblewood: [
        ['bramble_spirit', -8, 10],
        ['cursed_knight', 7, 1],
        ['bramble_spirit', -7, -10],
        ['cursed_knight', 0, -16],
        ['bramble_spirit', -28, -4],
        ['cursed_knight', 26, 8],
      ],
      veil_of_sorrows: [
        ['memory_eater', -8, 9],
        ['the_faceless', 8, 2],
        ['memory_eater', 0, -9],
        ['the_faceless', -7, -17],
        ['memory_eater', -26, 10],
        ['the_faceless', 26, -12],
        ['memory_eater', 18, -26],
      ],
      bone_orchard: [
        ['bone_walker', -8, 11],
        ['bone_walker', 9, 3],
        ['memory_eater', -6, -8],
        ['skeletal_guardian', 0, -17],
        ['bone_walker', -28, -12],
        ['skeletal_guardian', 26, -6],
        ['bone_walker', 22, 16],
      ],
      forgotten_piulandia: [
        ['echo_guardian', -8, 8],
        ['echo_guardian', 8, -4],
        ['echo_guardian', -22, -10],
        ['echo_guardian', 22, -12],
        ['echo_guardian', 0, -24],
      ],
      throne_hollow: [],
    };

    for (const [id, x, z] of spawns[realm.id] || []) {
      this.spawn(id, x, z, hpMult);
    }
  }

  findNearestLiving(pos: THREE.Vector3, maxRange = 28): ActiveEnemy | null {
    let best: ActiveEnemy | null = null;
    let bestD = maxRange;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  applyPlayerAttack(
    playerPos: THREE.Vector3,
    playerYaw: number,
    range: number,
    damage: number,
    heavy: boolean,
    stealthBonus: boolean
  ): { hits: number; kills: number } {
    let hits = 0;
    let kills = 0;
    const fwdX = Math.sin(playerYaw);
    const fwdZ = Math.cos(playerYaw);
    const finalDmg = stealthBonus ? Math.round(damage * 1.5) : damage;

    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.pos.x - playerPos.x;
      const dz = e.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= range + 0.95) {
        const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
        if (dot > -0.25 || dist < 1.9) {
          e.hp -= finalDmg;
          e.hitFlash = 0.22;
          e.stunTimer = heavy ? 0.58 : 0.28;
          if (dist > 0.01) {
            e.pos.x += (dx / dist) * (heavy ? 1.65 : 0.72);
            e.pos.z += (dz / dist) * (heavy ? 1.65 : 0.72);
          }
          hits++;
          if (e.hp <= 0) {
            e.dead = true;
            e.hp = 0;
            kills++;
          }
        }
      }
    }
    if (hits > 0) this.audio.playHit(heavy);
    return { hits, kills };
  }

  applyPulse(center: THREE.Vector3, radius: number): { affected: number; kills: number } {
    let affected = 0;
    let kills = 0;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.pos.x - center.x;
      const dz = e.pos.z - center.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius) {
        const dmg = e.def.id === 'shadow_spirit' ? 46 : 20;
        e.hp -= dmg;
        e.hitFlash = 0.3;
        e.stunTimer = 1.75;
        if (dist > 0.01) {
          e.pos.x += (dx / dist) * 2.4;
          e.pos.z += (dz / dist) * 2.4;
        }
        if (e.hp <= 0) {
          e.dead = true;
          kills++;
        }
        affected++;
      }
    }
    return { affected, kills };
  }

  aliveCount(): number {
    return this.enemies.filter((e) => !e.dead).length;
  }

  update(
    dt: number,
    time: number,
    playerPos: THREE.Vector3,
    playerCrouching: boolean,
    cameraPos: THREE.Vector3,
    onHitPlayer: (damage: number) => void,
    combatActive: boolean,
    sampleHeight?: (x: number, z: number) => number
  ): number {
    let closestThreat = 0;

    for (const e of this.enemies) {
      if (e.dead) {
        e.fadeOpacity = Math.max(0, e.fadeOpacity - dt * 1.9);
        e.group.scale.setScalar(0.5 + e.fadeOpacity * 0.5);
        e.group.position.y -= dt * 0.8;
        (e.body.material as THREE.MeshStandardMaterial).opacity = e.fadeOpacity;
        (e.core.material as THREE.MeshBasicMaterial).opacity = e.fadeOpacity;
        (e.hpBarBg.material as THREE.MeshBasicMaterial).opacity = 0;
        (e.hpBarFill.material as THREE.MeshBasicMaterial).opacity = 0;
        if (e.fadeOpacity <= 0.02) e.group.visible = false;
        continue;
      }

      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        (e.body.material as THREE.MeshStandardMaterial).emissive.setHex(e.hitFlash > 0 ? 0xffffff : 0x000000);
        (e.body.material as THREE.MeshStandardMaterial).emissiveIntensity = e.hitFlash > 0 ? 0.8 : 0;
      }
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);

      const dx = playerPos.x - e.pos.x;
      const dz = playerPos.z - e.pos.z;
      const dist = Math.hypot(dx, dz);
      // Crouching cuts enemy detection radius by 55% for true stealth play!
      const effectiveAggro = playerCrouching ? e.def.aggroRange * 0.45 : e.def.aggroRange;

      if (combatActive && dist < effectiveAggro && e.stunTimer <= 0) {
        closestThreat = Math.max(closestThreat, 1 - dist / Math.max(1, effectiveAggro));
        e.group.rotation.y = Math.atan2(dx, dz);

        if (dist > e.def.attackRange) {
          const step = e.def.speed * this.currentSpdMult * dt;
          e.pos.x += (dx / dist) * step;
          e.pos.z += (dz / dist) * step;
        } else {
          e.attackCooldown -= dt;
          if (e.attackCooldown <= 0) {
            e.attackCooldown = Math.max(0.75, 1.32 / this.currentSpdMult) + Math.random() * 0.35;
            onHitPlayer(Math.round(e.def.damage * this.currentDmgMult));
          }
        }
      } else {
        e.pos.x += Math.sin(time * 0.65 + e.homePos.x) * 0.4 * dt;
      }

      const gy = sampleHeight ? sampleHeight(e.pos.x, e.pos.z) : 0;
      e.pos.y = gy;
      e.group.position.set(e.pos.x, gy + Math.sin(time * 2.5 + e.homePos.z) * 0.08, e.pos.z);

      const damaged = e.hp < e.maxHp;
      const ratio = Math.max(0, e.hp / e.maxHp);
      (e.hpBarBg.material as THREE.MeshBasicMaterial).opacity = damaged ? 0.78 : 0;
      (e.hpBarFill.material as THREE.MeshBasicMaterial).opacity = damaged ? 0.96 : 0;
      e.hpBarFill.scale.x = Math.max(0.01, ratio);
      e.hpBarFill.position.x = -(1 - ratio) * 0.51;
      e.hpBarBg.lookAt(cameraPos);
      e.hpBarFill.lookAt(cameraPos);
    }

    return closestThreat;
  }
}
