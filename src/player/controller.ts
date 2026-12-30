import * as THREE from 'three';
import type { BoxCollider, CircleCollider } from '../core/types';
import type { PlayerRig } from './player-model';
import type { GameState } from '../core/game-state';
import type { AudioManager } from '../core/audio-manager';

export interface RealmBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class PlayerController {
  public pos = new THREE.Vector3(0, 0, 26);
  public velX = 0;
  public velY = 0;
  public velZ = 0;
  public facingYaw = Math.PI;
  public onGround = true;
  public jumpsRemaining = 2; // Double Jump / Air Vault
  public coyoteTimer = 0;
  public crouching = false;
  public attacking = 0;
  public attackHeavy = false;
  public comboStep = 0;
  public dodgeTimer = 0;
  public dodgeCooldown = 0;
  public dashStrikeTimer = 0;
  public dashStrikeCooldown = 0;
  public blocking = false;
  public invulnTimer = 0;
  public pulseTimer = 0;
  public stepTimer = 0;
  public lockedTarget = false;
  private crouchLerp = 0;
  private dodgeDir = new THREE.Vector3();
  private keys = new Set<string>();
  private queuedAttack = false;
  private queuedHeavy = false;
  private queuedDodge = false;
  private queuedDashStrike = false;
  private queuedJump = false;
  private queuedPulse = false;
  private queuedInteract = false;
  private queuedHeal = false;
  private queuedLock = false;

  public mobileMove = { x: 0, y: 0 };
  public mobileSprint = false;
  public mobileBlock = false;
  public mobileCrouch = false;

  public rig: PlayerRig;
  private state: GameState;
  private audio: AudioManager;
  private onAttackHit: (heavy: boolean, range: number, damage: number, stealthBonus: boolean) => void;
  private onPulseWave: (center: THREE.Vector3, radius: number) => void;
  private onInteract: () => void;
  private onHeal: () => void;
  private onToggleLock: () => void;

  constructor(
    rig: PlayerRig,
    state: GameState,
    audio: AudioManager,
    callbacks: {
      onAttackHit: (heavy: boolean, range: number, damage: number, stealthBonus: boolean) => void;
      onPulseWave: (center: THREE.Vector3, radius: number) => void;
      onInteract: () => void;
      onHeal: () => void;
      onToggleLock: () => void;
    }
  ) {
    this.rig = rig;
    this.state = state;
    this.audio = audio;
    this.onAttackHit = callbacks.onAttackHit;
    this.onPulseWave = callbacks.onPulseWave;
    this.onInteract = callbacks.onInteract;
    this.onHeal = callbacks.onHeal;
    this.onToggleLock = callbacks.onToggleLock;
  }

  attachKeyboard(): () => void {
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (this.state.inTitle || this.state.paused || this.state.journalOpen || this.state.inCinematic) return;
      if (e.repeat) return;

      const k = (e.key || '').toLowerCase();
      if (e.code === 'Space') this.queuedJump = true;
      if (e.code === 'KeyF' || (this.state.data.settings.keybindPreset === 'arrows' && k === 'z')) this.queuedAttack = true;
      if (e.code === 'KeyR' || (this.state.data.settings.keybindPreset === 'arrows' && k === 'x')) this.queuedHeavy = true;
      if (e.code === 'KeyG') this.queuedDashStrike = true;
      if (e.code === 'KeyC' || e.code === 'AltLeft') this.queuedDodge = true;
      if (e.code === 'KeyV') this.queuedPulse = true;
      if (e.code === 'KeyE' || k === 'e') this.queuedInteract = true;
      if (e.code === 'KeyX' || k === 'h') this.queuedHeal = true;
      if (e.code === 'KeyT' || k === 't') this.queuedLock = true;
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
  triggerDashStrike(): void { this.queuedDashStrike = true; }
  triggerDodge(): void { this.queuedDodge = true; }
  triggerJump(): void { this.queuedJump = true; }
  triggerPulse(): void { this.queuedPulse = true; }
  triggerInteract(): void { this.queuedInteract = true; }
  triggerHeal(): void { this.queuedHeal = true; }
  triggerLock(): void { this.queuedLock = true; }
  toggleCrouch(): void { this.mobileCrouch = !this.mobileCrouch; }

  spawnAt(x: number, y: number, z: number): void {
    this.pos.set(x, y, z);
    this.velX = 0;
    this.velY = 0;
    this.velZ = 0;
    this.facingYaw = Math.PI;
    this.onGround = true;
    this.jumpsRemaining = 2;
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.facingYaw;
  }

  takeDamage(amount: number): boolean {
    if (this.invulnTimer > 0 || this.dodgeTimer > 0 || this.dashStrikeTimer > 0) return false;
    const assistMult = this.state.data.settings.combatAssist ? 0.45 : 1.0;
    const blockMult = this.blocking ? 0.25 : 1.0;
    const finalDmg = Math.max(1, Math.round(amount * assistMult * blockMult));
    this.state.data.health = Math.max(0, this.state.data.health - finalDmg);
    this.invulnTimer = this.state.data.settings.combatAssist ? 0.78 : 0.46;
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
    time: number,
    lockTargetPos: THREE.Vector3 | null
  ): void {
    if (this.queuedInteract) {
      this.queuedInteract = false;
      this.onInteract();
    }
    if (this.queuedHeal) {
      this.queuedHeal = false;
      this.onHeal();
    }
    if (this.queuedLock) {
      this.queuedLock = false;
      this.onToggleLock();
    }

    if (this.state.pulseCooldown > 0) this.state.pulseCooldown = Math.max(0, this.state.pulseCooldown - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.dashStrikeCooldown > 0) this.dashStrikeCooldown = Math.max(0, this.dashStrikeCooldown - dt);

    const canAct =
      !this.state.inTitle &&
      !this.state.paused &&
      !this.state.journalOpen &&
      !this.state.activeDialogue &&
      !this.state.inCinematic;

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

    this.crouching =
      canAct &&
      (this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyZ') || this.mobileCrouch);

    const sprint =
      canAct &&
      !this.crouching &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileSprint) &&
      inputLen > 0.1 &&
      this.state.stamina > 8;

    this.blocking =
      canAct &&
      (this.keys.has('KeyQ') || this.mobileBlock) &&
      this.attacking <= 0 &&
      this.dodgeTimer <= 0 &&
      this.dashStrikeTimer <= 0;

    // Direction relative to camera yaw
    const sinY = Math.sin(camYaw);
    const cosY = Math.cos(camYaw);
    const moveX = -sinY * fwd + cosY * right;
    const moveZ = -cosY * fwd - sinY * right;

    // Dash Strike / Lunge (G)
    if (canAct && this.queuedDashStrike && this.dashStrikeCooldown <= 0 && this.state.stamina >= 22) {
      this.queuedDashStrike = false;
      this.dashStrikeTimer = 0.28;
      this.dashStrikeCooldown = 1.4;
      this.attacking = 0.34;
      this.attackHeavy = true;
      this.state.stamina = Math.max(0, this.state.stamina - 22);
      if (inputLen > 0.1) {
        this.dodgeDir.set(moveX, 0, moveZ).normalize();
      } else {
        this.dodgeDir.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
      }
      this.facingYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
      this.audio.playSwing(true);
      const sealBonus = this.state.data.seals.length * 4;
      this.onAttackHit(true, 4.4, 38 + sealBonus, this.crouching);
    } else {
      this.queuedDashStrike = false;
    }

    // Dodge Roll
    if (canAct && this.queuedDodge && this.dodgeCooldown <= 0 && this.state.stamina >= 16) {
      this.queuedDodge = false;
      this.dodgeTimer = 0.32;
      this.dodgeCooldown = 0.62;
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

    // Light / Heavy Combo Attack (stealth crouch grants 1.5x ambush!)
    if (canAct && (this.queuedAttack || this.queuedHeavy) && this.attacking <= 0 && this.dodgeTimer <= 0) {
      const heavy = this.queuedHeavy;
      this.queuedAttack = false;
      this.queuedHeavy = false;
      this.attackHeavy = heavy;
      this.attacking = heavy ? 0.48 : 0.3;
      this.comboStep = (this.comboStep + 1) % 3;
      this.audio.playSwing(heavy);
      const sealBonus = this.state.data.seals.length * 4;
      const baseDmg = (heavy ? 36 : 22) + sealBonus;
      this.onAttackHit(heavy, heavy ? 3.6 : 3.0, baseDmg, this.crouching);
    } else {
      this.queuedAttack = false;
      this.queuedHeavy = false;
    }

    // Relic Pulse (V)
    if (canAct && this.queuedPulse && this.state.pulseCooldown <= 0) {
      this.queuedPulse = false;
      this.state.pulseCooldown = this.state.pulseMaxCooldown;
      this.pulseTimer = 0.65;
      this.audio.playPulse();
      this.onPulseWave(this.pos.clone(), 9.0);
    } else {
      this.queuedPulse = false;
    }

    // Smooth exponential locomotion velocity (eliminates jerky start/stop snapping!)
    const maxSpeed = sprint ? 10.6 : this.crouching ? 3.4 : this.blocking ? 3.6 : 6.6;
    const targetSpeed = this.attacking > 0 ? maxSpeed * 0.35 : maxSpeed;
    const desiredVX = canAct && inputLen > 0.04 ? moveX * targetSpeed : 0;
    const desiredVZ = canAct && inputLen > 0.04 ? moveZ * targetSpeed : 0;

    if (this.dashStrikeTimer > 0) {
      this.dashStrikeTimer = Math.max(0, this.dashStrikeTimer - dt);
      this.velX = this.dodgeDir.x * 16.5;
      this.velZ = this.dodgeDir.z * 16.5;
    } else if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      this.velX = this.dodgeDir.x * 13.8;
      this.velZ = this.dodgeDir.z * 13.8;
    } else {
      const accel = inputLen > 0.04 ? 12.5 : 10.5;
      const blend = 1 - Math.exp(-accel * dt);
      this.velX += (desiredVX - this.velX) * blend;
      this.velZ += (desiredVZ - this.velZ) * blend;
    }

    this.pos.x += this.velX * dt;
    this.pos.z += this.velZ * dt;

    // Smooth facing rotation (faces lock-on target when locked!)
    if (lockTargetPos && canAct && this.dashStrikeTimer <= 0) {
      const targetYaw = Math.atan2(lockTargetPos.x - this.pos.x, lockTargetPos.z - this.pos.z);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 14);
    } else if (inputLen > 0.06 && canAct && this.dashStrikeTimer <= 0) {
      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 12);
    }

    const horizSpeed = Math.hypot(this.velX, this.velZ);
    if (sprint) {
      this.state.stamina = Math.max(0, this.state.stamina - 16 * dt);
    } else {
      this.state.stamina = Math.min(this.state.maxStamina, this.state.stamina + 28 * dt);
    }

    if (this.onGround && horizSpeed > 1.0 && canAct) {
      this.stepTimer += dt * (sprint ? 1.55 : this.crouching ? 0.65 : 1.0);
      if (this.stepTimer > 0.44) {
        this.stepTimer = 0;
        this.audio.playStep();
      }
    }

    // Coyote time + Double Jump / Air Vault
    if (this.onGround) {
      this.coyoteTimer = 0.12;
      this.jumpsRemaining = 2;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (canAct && this.queuedJump) {
      this.queuedJump = false;
      if (this.coyoteTimer > 0) {
        this.velY = 8.2;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpsRemaining = 1;
        this.audio.playDodge();
      } else if (this.jumpsRemaining > 0) {
        this.velY = 7.6;
        this.jumpsRemaining--;
        this.audio.playDodge();
      }
    } else {
      this.queuedJump = false;
    }

    this.velY -= 21.0 * dt;
    this.pos.y += this.velY * dt;
    if (this.pos.y <= 0) {
      this.pos.y = 0;
      this.velY = 0;
      this.onGround = true;
    }

    // Clamp to expanded world bounds
    this.pos.x = Math.max(bounds.minX + 1.0, Math.min(bounds.maxX - 1.0, this.pos.x));
    this.pos.z = Math.max(bounds.minZ + 1.0, Math.min(bounds.maxZ - 1.0, this.pos.z));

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

    // Smoothly animate character rig with crouch lerp & fluid stride
    this.crouchLerp += ((this.crouching ? 1 : 0) - this.crouchLerp) * Math.min(1, dt * 10);
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.facingYaw;
    this.rig.body.scale.y = 1 - this.crouchLerp * 0.24;

    const moving = horizSpeed > 0.35;
    const walkFreq = sprint ? 12.0 : this.crouching ? 5.6 : 8.4;
    const amp = Math.min(1, horizSpeed / 5.5);
    const swing = moving && this.onGround ? Math.sin(time * walkFreq) * amp : 0;

    this.rig.leftLeg.rotation.x = swing * 0.56;
    this.rig.rightLeg.rotation.x = -swing * 0.56;
    this.rig.leftArm.rotation.x = -0.35 + swing * 0.14;
    this.rig.cloak.rotation.x = 0.16 + Math.min(0.45, horizSpeed * 0.04) + Math.sin(time * 2.4) * 0.04;
    this.rig.body.position.y =
      (moving && this.onGround ? Math.abs(Math.cos(time * walkFreq)) * 0.06 * amp : Math.sin(time * 2.1) * 0.024) -
      this.crouchLerp * 0.16;

    if (this.attacking > 0) {
      this.attacking = Math.max(0, this.attacking - dt);
      const dur = this.attackHeavy ? 0.48 : 0.3;
      const p = 1 - this.attacking / dur;
      this.rig.rightArm.rotation.x = -1.6 + p * 2.4;
      this.rig.rightArm.rotation.y = (this.comboStep % 2 === 0 ? 1 : -1) * (0.9 - p * 1.8);
      (this.rig.swordGlow.material as THREE.MeshBasicMaterial).opacity = 0.72;
    } else if (this.blocking) {
      this.rig.rightArm.rotation.x = -1.1;
      this.rig.rightArm.rotation.y = 0.55;
      (this.rig.swordGlow.material as THREE.MeshBasicMaterial).opacity = 0.38;
    } else {
      this.rig.rightArm.rotation.x = -swing * 0.32;
      this.rig.rightArm.rotation.y = 0;
      (this.rig.swordGlow.material as THREE.MeshBasicMaterial).opacity = 0.14 + this.state.data.seals.length * 0.05;
    }

    (this.rig.shieldAura.material as THREE.MeshBasicMaterial).opacity = this.blocking
      ? 0.3 + Math.sin(time * 8) * 0.06
      : 0;

    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt);
      const p = 1 - this.pulseTimer / 0.65;
      const s = 0.8 + p * 10.2;
      this.rig.pulseRing.scale.set(s, s, 1);
      (this.rig.pulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.78;
    } else {
      (this.rig.pulseRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    const warmth = this.state.data.healedMode ? 1 : this.state.data.seals.length / 7;
    this.rig.lanternLight.intensity = 6.2 + warmth * 3.0 + Math.sin(time * 5.2) * 0.38;
    this.rig.lanternLight.color.setHex(warmth > 0.5 ? 0xffe28f : 0xffcb80);
  }
}
