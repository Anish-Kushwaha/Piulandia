import * as THREE from 'three';

export interface ActiveHazard {
  ring: THREE.Mesh;
  core: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  timer: number;
  telegraphDuration: number;
  damage: number;
  detonated: boolean;
}

/**
 * Telegraphed realm-wise ground curse-eruption hazards.
 * Players can dodge, jump/double-jump, dash-strike, or disable them via Accessibility Settings.
 */
export class HazardManager {
  private container: THREE.Group;
  private hazards: ActiveHazard[] = [];
  private spawnTimer = 2.5;

  constructor(container: THREE.Group) {
    this.container = container;
  }

  clear(): void {
    for (const h of this.hazards) {
      this.container.remove(h.ring, h.core);
      h.ring.geometry.dispose();
      (h.ring.material as THREE.Material).dispose();
      h.core.geometry.dispose();
      (h.core.material as THREE.Material).dispose();
    }
    this.hazards = [];
    this.spawnTimer = 2.5;
  }

  update(
    dt: number,
    enabled: boolean,
    interval: number,
    damage: number,
    radius: number,
    accentHex: string,
    playerPos: THREE.Vector3,
    onHitPlayer: (dmg: number) => void,
    onDetonate?: (x: number, z: number, radius: number) => void
  ): void {
    if (!enabled || interval <= 0) {
      if (this.hazards.length > 0) this.clear();
      return;
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = interval;
      const ox = (Math.random() - 0.5) * 3.5;
      const oz = (Math.random() - 0.5) * 3.5;
      this.spawnHazard(playerPos.x + ox, playerPos.z + oz, radius, damage, accentHex, playerPos.y);
    }

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.timer += dt;
      const p = Math.min(1, h.timer / h.telegraphDuration);

      if (!h.detonated) {
        h.core.scale.setScalar(0.15 + p * 0.85);
        (h.core.material as THREE.MeshBasicMaterial).opacity = 0.14 + p * 0.42;
        (h.ring.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(h.timer * 18) * 0.25;

        if (h.timer >= h.telegraphDuration) {
          h.detonated = true;
          h.timer = 0;
          (h.core.material as THREE.MeshBasicMaterial).opacity = 0.92;
          onDetonate?.(h.x, h.z, h.radius);
          const dist = Math.hypot(playerPos.x - h.x, playerPos.z - h.z);
          if (dist <= h.radius && playerPos.y - h.ring.position.y < 1.25) {
            onHitPlayer(h.damage);
          }
        }
      } else {
        const fade = Math.max(0, 1 - h.timer / 0.35);
        (h.core.material as THREE.MeshBasicMaterial).opacity = fade * 0.9;
        (h.ring.material as THREE.MeshBasicMaterial).opacity = fade * 0.8;
        if (fade <= 0) {
          this.container.remove(h.ring, h.core);
          h.ring.geometry.dispose();
          (h.ring.material as THREE.Material).dispose();
          h.core.geometry.dispose();
          (h.core.material as THREE.Material).dispose();
          this.hazards.splice(i, 1);
        }
      }
    }
  }

  private spawnHazard(x: number, z: number, radius: number, damage: number, accentHex: string, groundY = 0): void {
    const col = new THREE.Color(accentHex);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.22, radius, 36),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, groundY + 0.08, z);

    const core = new THREE.Mesh(
      new THREE.CircleGeometry(radius - 0.22, 32),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    core.rotation.x = -Math.PI / 2;
    core.position.set(x, groundY + 0.07, z);
    core.scale.setScalar(0.15);

    this.container.add(ring, core);
    this.hazards.push({
      ring,
      core,
      x,
      z,
      radius,
      timer: 0,
      telegraphDuration: 1.55,
      damage,
      detonated: false,
    });
  }
}
