import * as THREE from 'three';
import type { BoxCollider, CircleCollider } from '../core/types';
import type { PlayerRig } from './player-model';
import type { GameState } from '../core/game-state';
import type { AudioManager } from '../core/audio-manager';

export interface PlayerInputState {
  forward: number;
  right: number;
  sprint: boolean;
  jump: boolean;
  dodge: boolean;
  attack: boolean;
  heavyAttack: boolean;
  block: boolean;
  pulse: boolean;
  interact: boolean;
}

export interface RealmBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class PlayerController {
  public pos = new THREE.Vector3(0, 0, 26);
  public velY = 0;
  public facingYaw = Math.PI;
  public onGround = true;
  public attacking = 0;
  public attackHeavy = false;
  public comboStep = 0;
  public dodgeTimer = 0;
  public dodgeCooldown = 0;
  public blocking = false;
  public invulnTimer = 0;
  public pulseTimer = 0;
  public stepTimer = 0;
  private dodgeDir = new THREE.Vector3();
  private keys = new Set<string>();
  private queuedAttack = false;
  private queuedHeavy = false;
  private queuedDodge = false;
  private queuedJump = false;
  private queuedPulse = false;
  private queuedInteract = false;

  public mobileMove = { x: 0, y: 0 };
  public mobileSprint = false;
  public mobileBlock = false;

  public rig: PlayerRig;
  private state: GameState;
  private audio: AudioManager;
  private onAttackHit: (heavy: boolean, range: number, damage: number) => void;
  private onPulseWave: (center: THREE.Vector3, radius: number) => void;
  private onInteract: () => void;

  constructor(
    rig: PlayerRig,
    state: GameState,
    audio: AudioManager,
    callbacks: {
      onAttackHit: (heavy: boolean, range: number, damage: number) => void;
      onPulseWave: (center: THREE.Vector3, radius: number) => void;
      onInteract: () => void;
    }
  ) {
    this.rig = rig;
    this.state = state;
    this.audio = audio;
    this.onAttackHit = callbacks.onAttackHit;
    this.onPulseWave = callbacks.onPulseWave;
    this.onInteract = callbacks.onInteract;
  }

  attachKeyboard(): () => void {
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (this.state.inTitle || this.state.paused || this.state.journalOpen || this.state.inCinematic) return;
      if (e.repeat) return;

      if (e.code === 'Space') this.queuedJump = true;
      if (e.code === 'KeyF') this.queuedAttack = true;
      if (e.code === 'KeyR') this.queuedHeavy = true;
      if (e.code === 'KeyC' || e.code === 'AltLeft') this.queuedDodge = true;
      if (e.code === 'KeyV') this.queuedPulse = true;
      if (e.code === 'KeyE') this.queuedInteract = true;
    };
    const onUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }

  triggerAttack(heavy = false): void {
    if (heavy) this.queuedHeavy = true;
    else this.queuedAttack = true;
  }
  triggerDodge(): void { this.queuedDodge = true; }
  triggerJump(): void { this.queuedJump = true; }
  triggerPulse(): void { this.queuedPulse = true; }
  triggerInteract(): void { this.queuedInteract = true; }

  spawnAt(x: number, y: number, z: number): void {
    this.pos.set(x, y, z);
    this.velY = 0;
    this.facingYaw = Math.PI;
    this.onGround = true;
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.facingYaw;
  }

  takeDamage(amount: number): boolean {
    if (this.invulnTimer > 0 || this.dodgeTimer > 0) return false;
    const assistMult = this.state.data.settings.combatAssist ? 0.45 : 1.0;
    const blockMult = this.blocking ? 0.25 : 1.0;
    const finalDmg = Math.max(1, Math.round(amount * assistMult * blockMult));
    this.state.data.health = Math.max(0, this.state.data.health - finalDmg);
    this.invulnTimer = this.state.data.settings.combatAssist ? 0.75 : 0.45;
    this.audio.playPlayerHurt();
    this.state.emit();
    return true;
  }

  update(
    dt: number,
    camYaw: number,
    bounds: RealmBounds,
    circles: CircleCollider[],
    boxes: BoxCollider[],
    time: number
  ): void {
    // Handle interact queue even before blocking movement
    if (this.queuedInteract) {
      this.queuedInteract = false;
      this.onInteract();
    }

    if (this.state.pulseCooldown > 0) {
      this.state.pulseCooldown = Math.max(0, this.state.pulseCooldown - dt);
    }
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);

    const canAct = !this.state.inTitle && !this.state.paused && !this.state.journalOpen && !this.state.activeDialogue && !this.state.inCinematic;

    let fwd = 0;
    let right = 0;
    if (canAct) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
      fwd += this.mobileMove.y;
      right += this.mobileMove.x;
    }

    const inputLen = Math.hypot(fwd, right);
    if (inputLen > 1) {
      fwd /= inputLen;
      right /= inputLen;
    }

    const sprint = canAct && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileSprint) && inputLen > 0.1 && this.state.stamina > 8;
    this.blocking = canAct && (this.keys.has('KeyQ') || this.mobileBlock) && this.attacking <= 0 && this.dodgeTimer <= 0;

    // Direction relative to camera yaw
    const sinY = Math.sin(camYaw);
    const cosY = Math.cos(camYaw);
    const moveX = -sinY * fwd + cosY * right;
    const moveZ = -cosY * fwd - sinY * right;

    // Actions
    if (canAct && this.queuedDodge && this.dodgeCooldown <= 0 && this.state.stamina >= 16) {
      this.queuedDodge = false;
      this.dodgeTimer = 0.34;
      this.dodgeCooldown = 0.65;
      this.state.stamina = Math.max(0, this.state.stamina - 16);
      if (inputLen > 0.1) {
        this.dodgeDir.set(moveX, 0, moveZ).normalize();
      } else {
        this.dodgeDir.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
      }
      this.audio.playDodge();
    } else {
      this.queuedDodge = false;
    }

    if (canAct && (this.queuedAttack || this.queuedHeavy) && this.attacking <= 0 && this.dodgeTimer <= 0) {
      const heavy = this.queuedHeavy;
      this.queuedAttack = false;
      this.queuedHeavy = false;
      this.attackHeavy = heavy;
      this.attacking = heavy ? 0.5 : 0.32;
      this.comboStep = (this.comboStep + 1) % 3;
      this.audio.playSwing(heavy);
      // Base sword power grows slightly with Restoration Seals gathered!
      const sealBonus = this.state.data.seals.length * 4;
      this.onAttackHit(heavy, heavy ? 3.5 : 2.9, (heavy ? 36 : 22) + sealBonus);
    } else {
      this.queuedAttack = false;
      this.queuedHeavy = false;
    }

    if (canAct && this.queuedPulse && this.state.pulseCooldown <= 0) {
      this.queuedPulse = false;
      this.state.pulseCooldown = this.state.pulseMaxCooldown;
      this.pulseTimer = 0.65;
      this.audio.playPulse();
      this.onPulseWave(this.pos.clone(), 8.5);
    } else {
      this.queuedPulse = false;
    }

    // Movement integration
    let speed = sprint ? 9.4 : this.blocking ? 3.2 : 5.8;
    if (this.attacking > 0) speed *= 0.35;

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      this.pos.x += this.dodgeDir.x * 13.5 * dt;
      this.pos.z += this.dodgeDir.z * 13.5 * dt;
    } else if (inputLen > 0.05 && canAct) {
      this.pos.x += moveX * speed * dt;
      this.pos.z += moveZ * speed * dt;
      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 11);

      if (sprint) {
        this.state.stamina = Math.max(0, this.state.stamina - 18 * dt);
      }
      if (this.onGround) {
        this.stepTimer += dt * (sprint ? 1.65 : 1.0);
        if (this.stepTimer > 0.44) {
          this.stepTimer = 0;
          this.audio.playStep();
        }
      }
    }

    if (!sprint) {
      this.state.stamina = Math.min(this.state.maxStamina, this.state.stamina + 26 * dt);
    }

    // Jump & gravity
    if (canAct && this.queuedJump && this.onGround) {
      this.queuedJump = false;
      this.velY = 7.4;
      this.onGround = false;
    } else {
      this.queuedJump = false;
    }

    this.velY -= 20.5 * dt;
    this.pos.y += this.velY * dt;
    if (this.pos.y <= 0) {
      this.pos.y = 0;
      this.velY = 0;
      this.onGround = true;
    }

    // World bounds clamp
    this.pos.x = Math.max(bounds.minX + 0.8, Math.min(bounds.maxX - 0.8, this.pos.x));
    this.pos.z = Math.max(bounds.minZ + 0.8, Math.min(bounds.maxZ - 0.8, this.pos.z));

    // Circle colliders (pillars, braziers, trees, stones)
    const pRad = 0.55;
    for (const c of circles) {
      const dx = this.pos.x - c.x;
      const dz = this.pos.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minD = pRad + c.r;
      if (dist < minD) {
        if (dist > 0.0001) {
          const push = minD - dist;
          this.pos.x += (dx / dist) * push;
          this.pos.z += (dz / dist) * push;
        } else {
          this.pos.z += minD;
        }
      }
    }

    // Box colliders (walls, ruins)
    for (const b of boxes) {
      const closestX = Math.max(b.minX, Math.min(this.pos.x, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(this.pos.z, b.maxZ));
      const dx = this.pos.x - closestX;
      const dz = this.pos.z - closestZ;
      const d2 = dx * dx + dz * dz;
      if (d2 < pRad * pRad) {
        const d = Math.sqrt(d2);
        if (d > 0.0001) {
          const push = pRad - d;
          this.pos.x += (dx / d) * push;
          this.pos.z += (dz / d) * push;
        } else {
          this.pos.z = b.maxZ + pRad;
        }
      }
    }

    // Animate character rig
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.facingYaw;

    const moving = inputLen > 0.08 && canAct;
    const walkFreq = sprint ? 12.5 : 8.2;
    const swing = moving && this.onGround ? Math.sin(time * walkFreq) : 0;

    this.rig.leftLeg.rotation.x = swing * 0.55;
    this.rig.rightLeg.rotation.x = -swing * 0.55;
    this.rig.leftArm.rotation.x = -0.35 + swing * 0.14;
    this.rig.cloak.rotation.x = 0.16 + (moving ? (sprint ? 0.42 : 0.24) : 0) + Math.sin(time * 2.4) * 0.04;
    this.rig.body.position.y = moving && this.onGround ? Math.abs(Math.cos(time * walkFreq)) * 0.06 : Math.sin(time * 2.1) * 0.025;

    if (this.attacking > 0) {
      this.attacking = Math.max(0, this.attacking - dt);
      const dur = this.attackHeavy ? 0.5 : 0.32;
      const p = 1 - this.attacking / dur;
      this.rig.rightArm.rotation.x = -1.6 + p * 2.4;
      this.rig.rightArm.rotation.y = (this.comboStep % 2 === 0 ? 1 : -1) * (0.9 - p * 1.8);
      (this.rig.swordGlow.material as THREE.MeshBasicMaterial).opacity = 0.65;
    } else if (this.blocking) {
      this.rig.rightArm.rotation.x = -1.1;
      this.rig.rightArm.rotation.y = 0.55;
      (this.rig.swordGlow.material as THREE.MeshBasicMaterial).opacity = 0.35;
    } else {
      this.rig.rightArm.rotation.x = -swing * 0.35;
      this.rig.rightArm.rotation.y = 0;
      (this.rig.swordGlow.material as THREE.MeshBasicMaterial).opacity = 0.12 + this.state.data.seals.length * 0.05;
    }

    // Subtle guard aura
    const shieldMat = this.rig.shieldAura.material as THREE.MeshBasicMaterial;
    shieldMat.opacity = this.blocking ? 0.28 + Math.sin(time * 8) * 0.05 : 0;

    // Relic pulse wave visual
    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt);
      const p = 1 - this.pulseTimer / 0.65;
      const s = 0.8 + p * 9.5;
      this.rig.pulseRing.scale.set(s, s, 1);
      (this.rig.pulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.75;
    } else {
      (this.rig.pulseRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Lantern warms as player collects Restoration Seals or heals Piukistan
    const warmth = this.state.data.healedMode ? 1 : this.state.data.seals.length / 7;
    this.rig.lanternLight.intensity = 5.2 + warmth * 3.0 + Math.sin(time * 5.2) * 0.35;
    this.rig.lanternLight.color.setHex(warmth > 0.5 ? 0xffe08a : 0xffcb80);
  }
}
