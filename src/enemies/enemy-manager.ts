import * as THREE from 'three';
import type { EnemyDef, RealmId } from '../core/types';
import enemiesData from '../../data/enemies.json';
import { createEnemyMesh, type ActiveEnemy } from './enemy-models';
import type { AudioManager } from '../core/audio-manager';

const ENEMY_MAP = new Map<string, EnemyDef>(
  (enemiesData.enemies as EnemyDef[]).map((e) => [e.id, e])
);

export class EnemyManager {
  public enemies: ActiveEnemy[] = [];
  private container: THREE.Group;
  private audio: AudioManager;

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

  spawn(enemyId: string, x: number, z: number): ActiveEnemy | null {
    const def = ENEMY_MAP.get(enemyId);
    if (!def) return null;
    const mesh = createEnemyMesh(def);
    mesh.group.position.set(x, 0, z);
    this.container.add(mesh.group);

    const active: ActiveEnemy = {
      def,
      ...mesh,
      pos: new THREE.Vector3(x, 0, z),
      homePos: new THREE.Vector3(x, 0, z),
      hp: def.hp,
      maxHp: def.hp,
      attackCooldown: 0.8 + Math.random() * 0.6,
      hitFlash: 0,
      stunTimer: 0,
      dead: false,
      fadeOpacity: 1,
    };
    this.enemies.push(active);
    return active;
  }

  spawnForRealm(realmId: RealmId, healedMode: boolean): void {
    this.clear();
    if (healedMode) return; // Peaceful Healed Piukistan has no hostile spirits

    const spawns: Record<RealmId, Array<[string, number, number]>> = {
      last_road: [
        ['shadow_spirit', -6, 12],
        ['shadow_spirit', 7, 4],
        ['cursed_wanderer', -4, -6],
        ['cursed_wanderer', 6, -12],
      ],
      ashfall_wastes: [
        ['ash_wraith', -9, 10],
        ['cinder_beast', 8, 2],
        ['ash_wraith', -5, -7],
        ['ash_guardian', 0, -14],
      ],
      hollow_marsh: [
        ['the_drowned', -7, 8],
        ['marsh_wraith', 8, -2],
        ['the_drowned', 5, -12],
        ['marsh_wraith', -8, -14],
      ],
      bramblewood: [
        ['bramble_spirit', -8, 10],
        ['cursed_knight', 6, 1],
        ['bramble_spirit', -6, -10],
        ['cursed_knight', 0, -16],
      ],
      veil_of_sorrows: [
        ['memory_eater', -7, 9],
        ['the_faceless', 7, 2],
        ['memory_eater', 0, -9],
        ['the_faceless', -6, -17],
      ],
      bone_orchard: [
        ['bone_walker', -8, 11],
        ['bone_walker', 8, 3],
        ['memory_eater', -5, -8],
        ['skeletal_guardian', 0, -17],
      ],
      forgotten_piulandia: [
        ['echo_guardian', -7, 8],
        ['echo_guardian', 7, -4],
      ],
      throne_hollow: [], // Managed by ThroneEncounter
    };

    for (const [id, x, z] of spawns[realmId] || []) {
      this.spawn(id, x, z);
    }
  }

  applyPlayerAttack(playerPos: THREE.Vector3, playerYaw: number, range: number, damage: number, heavy: boolean): number {
    let hits = 0;
    const fwdX = Math.sin(playerYaw);
    const fwdZ = Math.cos(playerYaw);

    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.pos.x - playerPos.x;
      const dz = e.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= range + 0.9) {
        const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
        if (dot > -0.25 || dist < 1.8) {
          e.hp -= damage;
          e.hitFlash = 0.22;
          e.stunTimer = heavy ? 0.55 : 0.28;
          // Knockback
          if (dist > 0.01) {
            e.pos.x += (dx / dist) * (heavy ? 1.5 : 0.7);
            e.pos.z += (dz / dist) * (heavy ? 1.5 : 0.7);
          }
          hits++;
          if (e.hp <= 0) {
            e.dead = true;
            e.hp = 0;
          }
        }
      }
    }
    if (hits > 0) this.audio.playHit(heavy);
    return hits;
  }

  applyPulse(center: THREE.Vector3, radius: number): number {
    let affected = 0;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.pos.x - center.x;
      const dz = e.pos.z - center.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius) {
        // Shadow Spirits are especially banished by light!
        const dmg = e.def.id === 'shadow_spirit' ? 40 : 18;
        e.hp -= dmg;
        e.hitFlash = 0.3;
        e.stunTimer = 1.6;
        if (dist > 0.01) {
          e.pos.x += (dx / dist) * 2.2;
          e.pos.z += (dz / dist) * 2.2;
        }
        if (e.hp <= 0) e.dead = true;
        affected++;
      }
    }
    return affected;
  }

  aliveCount(): number {
    return this.enemies.filter((e) => !e.dead).length;
  }

  update(
    dt: number,
    time: number,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    onHitPlayer: (damage: number) => void,
    combatActive: boolean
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

      if (combatActive && dist < e.def.aggroRange && e.stunTimer <= 0) {
        closestThreat = Math.max(closestThreat, 1 - dist / e.def.aggroRange);
        e.group.rotation.y = Math.atan2(dx, dz);

        if (dist > e.def.attackRange) {
          const step = e.def.speed * dt;
          e.pos.x += (dx / dist) * step;
          e.pos.z += (dz / dist) * step;
        } else {
          e.attackCooldown -= dt;
          if (e.attackCooldown <= 0) {
            e.attackCooldown = 1.25 + Math.random() * 0.4;
            onHitPlayer(e.def.damage);
          }
        }
      } else {
        // Gentle idle bob around home position
        e.pos.x += Math.sin(time * 0.7 + e.homePos.x) * 0.35 * dt;
      }

      e.group.position.set(e.pos.x, Math.sin(time * 2.5 + e.homePos.z) * 0.08, e.pos.z);

      // Show HP bar only when damaged
      const damaged = e.hp < e.maxHp;
      const ratio = Math.max(0, e.hp / e.maxHp);
      (e.hpBarBg.material as THREE.MeshBasicMaterial).opacity = damaged ? 0.75 : 0;
      (e.hpBarFill.material as THREE.MeshBasicMaterial).opacity = damaged ? 0.95 : 0;
      e.hpBarFill.scale.x = Math.max(0.01, ratio);
      e.hpBarFill.position.x = -(1 - ratio) * 0.51;
      e.hpBarBg.lookAt(cameraPos);
      e.hpBarFill.lookAt(cameraPos);
    }

    return closestThreat;
  }
}
