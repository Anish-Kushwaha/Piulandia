import * as THREE from 'three';
import type { Interactable, RealmId } from '../core/types';
import type { HamletAnchor } from './world-population';

interface ActiveBot {
  group: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  name: string;
  line: string;
  pos: THREE.Vector3;
  waypoints: HamletAnchor[];
  targetIdx: number;
  speed: number;
  waitTimer: number;
  interact: Interactable;
}

const BOT_LINES: Record<RealmId, Array<{ name: string; line: string }>> = {
  last_road: [
    { name: 'Weary Pilgrim', line: 'Keep your lantern high. The shadows recoil from golden light.' },
    { name: 'Road Warden', line: 'Three braziers guard the gate ahead. They say the Sovereign watches from beyond.' },
    { name: 'Old Cartographer', line: 'These ruins were carved before the dark skies fell. Something here does not match the songs.' },
    { name: 'Hooded Traveler', line: 'I crouch through the weeds when the wanderers roam. They rarely see a quiet step.' },
  ],
  ashfall_wastes: [
    { name: 'Ash Scavenger', line: 'Children played in those cottages once. No demon built a wooden horse.' },
    { name: 'Village Mourner', line: 'Look at the mural past the market—she stood among us like a sister.' },
    { name: 'Blacksmith Shade', line: 'Beware the ash eruptions beneath your feet! Leap or dash clear before they burst.' },
    { name: 'Hearth Keeper', line: 'We kept one warm candle alive for the princess who vanished.' },
  ],
  hollow_marsh: [
    { name: 'Reed Fisher', line: 'Speak to the Ferryman by the black water. He remembers the true order of lanterns.' },
    { name: 'Marsh Wanderer', line: 'Have you heard the name? Piulandia... it hums beneath every ripple.' },
    { name: 'Lantern Bearer', line: 'Three beacons: Hearth, then Hand, then Kingdom. Light them wrong and the mist resets.' },
    { name: 'Quiet Witness', line: 'The Drowned are not angry at her. They are waiting for someone to rescue her.' },
  ],
  bramblewood: [
    { name: 'Forest Herbalist', line: 'Take Memory Vials whenever your strength fades—the braziers refill them all.' },
    { name: 'Coven Acolyte', line: 'Protect. Remember. Endure. Awaken. The circle obeys truth alone.' },
    { name: 'Root Watcher', line: 'The curse tore into her the night she tried to seal it away.' },
    { name: 'Mossy Scholar', line: 'Even the trees lean toward the moonlight, remembering her kindness.' },
  ],
  veil_of_sorrows: [
    { name: 'Mirror Keeper', line: 'Do not trust the loud myths. Trust what you witnessed with your own eyes.' },
    { name: 'Drifting Echo', line: 'She begged not to change. Every stone here remembers her voice.' },
    { name: 'Lost Chronicler', line: 'Hold guard or dash-strike when the Faceless close in—their reach is cruel.' },
    { name: 'Pale Sentinel', line: 'You are close now. Beyond the Bone Orchard lies her living memory.' },
  ],
  bone_orchard: [
    { name: 'Grave Scribe', line: 'Read the bones in order: Princess, Curse, Exile, then Myth.' },
    { name: 'Hollow Monk', line: 'They rewrote her prison as a throne so no one would ever come to free her.' },
    { name: 'Dust Gatherer', line: 'The Archivist knows where the chains anchor her. Listen carefully.' },
    { name: 'Ossuary Guide', line: 'Steel your blade for Throne Hollow—the curse will fight hard to keep her.' },
  ],
  forgotten_piulandia: [
    { name: 'Palace Gardener', line: 'The flowers still remember her footsteps. Walk through all four glowing arches.' },
    { name: 'Royal Attendant', line: 'Princess Piuu always chose the courtyard beside her people over the high balcony.' },
    { name: 'Library Keeper', line: 'Her real story lives here—uncorrupted by centuries of fear.' },
    { name: 'Sunlight Echo', line: 'Go to Throne Hollow after this. Bring our princess home.' },
  ],
  throne_hollow: [
    { name: 'Freed Spirit', line: 'The sky is clearing! She has returned to the Palace of Piulandia.' },
    { name: 'Returning Villager', line: 'Thank you, traveler. You heard the truth beneath the legend.' },
    { name: 'Garden Echo', line: 'Wander anywhere you wish—Piukistan is healing.' },
    { name: 'Dawn Pilgrim', line: 'Her name was Piuu. Her kingdom was Piulandia. We will never forget again.' },
  ],
};

/**
 * Spawns autonomous roaming NPC bots walking between hamlets, cottages, and lanterns.
 * Players can walk up and press E to talk with each bot for authentic world life & lore!
 */
export class NpcBotManager {
  private container: THREE.Group;
  private bots: ActiveBot[] = [];

  constructor(container: THREE.Group) {
    this.container = container;
  }

  clear(): void {
    for (const b of this.bots) {
      this.container.remove(b.group);
    }
    this.bots = [];
  }

  spawnForRealm(
    realmId: RealmId,
    hamlets: HamletAnchor[],
    healed: boolean,
    interactables: Interactable[],
    onSpeak: (name: string, line: string) => void
  ): void {
    this.clear();
    if (hamlets.length < 2) return;
    if (realmId === 'throne_hollow' && !healed) return;

    const lines = BOT_LINES[realmId] || BOT_LINES.last_road;
    const robeColors = healed
      ? [0xd9c7a4, 0x6b8c6e, 0x738ba6, 0xc29e70]
      : [0x3b353c, 0x2c3c42, 0x47362e, 0x323348];

    const count = Math.min(8, Math.max(4, hamlets.length));
    for (let i = 0; i < count; i++) {
      const start = hamlets[i % hamlets.length];
      const def = lines[i % lines.length];
      const g = new THREE.Group();
      const body = new THREE.Group();
      g.add(body);

      const robeMat = new THREE.MeshStandardMaterial({ color: robeColors[i % robeColors.length], roughness: 0.85 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xcab09c, roughness: 0.65 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x241f1c, roughness: 0.9 });

      const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.34, 4, 8), darkMat);
      leftLeg.position.set(-0.14, 0.34, 0);
      const rightLeg = leftLeg.clone();
      rightLeg.position.x = 0.14;

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 0.98, 10), robeMat);
      torso.position.y = 0.98;
      torso.castShadow = true;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), skinMat);
      head.position.y = 1.66;
      head.castShadow = true;

      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.26, 8), robeMat);
      hat.position.y = 1.82;

      // Small handheld lantern or staff for silhouette authenticity
      if (i % 2 === 0) {
        const lamp = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.09, 0),
          new THREE.MeshBasicMaterial({ color: healed ? 0xffe49e : 0xffcb78 })
        );
        lamp.position.set(-0.34, 1.05, -0.2);
        body.add(lamp);
      }

      body.add(leftLeg, rightLeg, torso, head, hat);
      const spawnX = start.x + (i % 2 === 0 ? 2.5 : -2.5);
      const spawnZ = start.z + ((i % 3) - 1) * 2.2;
      g.position.set(spawnX, 0, spawnZ);
      this.container.add(g);

      // Build wandering loop through nearby hamlets
      const wp: HamletAnchor[] = [
        { x: spawnX, z: spawnZ },
        { x: hamlets[(i + 1) % hamlets.length].x + 2, z: hamlets[(i + 1) % hamlets.length].z - 2 },
        { x: hamlets[(i + 2) % hamlets.length].x - 2, z: hamlets[(i + 2) % hamlets.length].z + 2 },
      ];

      const inter: Interactable = {
        id: `bot_${realmId}_${i}`,
        label: def.name,
        verb: 'Talk',
        position: { x: spawnX, y: 1.5, z: spawnZ },
        radius: 3.1,
        kind: 'dialogue',
        active: true,
        onInteract: () => onSpeak(def.name, def.line),
      };
      interactables.push(inter);

      this.bots.push({
        group: g,
        body,
        leftLeg,
        rightLeg,
        name: def.name,
        line: def.line,
        pos: new THREE.Vector3(spawnX, 0, spawnZ),
        waypoints: wp,
        targetIdx: 1,
        speed: 1.5 + (i % 3) * 0.45,
        waitTimer: (i % 4) * 1.2,
        interact: inter,
      });
    }
  }

  update(dt: number, time: number, playerPos: THREE.Vector3, sampleHeight?: (x: number, z: number) => number): void {
    for (const b of this.bots) {
      const distPlayer = Math.hypot(playerPos.x - b.pos.x, playerPos.z - b.pos.z);

      // Pause and turn respectfully toward the player when close
      if (distPlayer < 4.5) {
        b.group.rotation.y = Math.atan2(playerPos.x - b.pos.x, playerPos.z - b.pos.z);
        b.leftLeg.rotation.x = 0;
        b.rightLeg.rotation.x = 0;
        b.body.position.y = Math.sin(time * 2.0) * 0.02;
      } else if (b.waitTimer > 0) {
        b.waitTimer -= dt;
        b.leftLeg.rotation.x = 0;
        b.rightLeg.rotation.x = 0;
      } else {
        const tgt = b.waypoints[b.targetIdx];
        const dx = tgt.x - b.pos.x;
        const dz = tgt.z - b.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.2) {
          b.targetIdx = (b.targetIdx + 1) % b.waypoints.length;
          b.waitTimer = 2.0 + Math.random() * 2.5;
        } else {
          const step = b.speed * dt;
          b.pos.x += (dx / d) * step;
          b.pos.z += (dz / d) * step;
          b.group.rotation.y = Math.atan2(dx, dz);
          const swing = Math.sin(time * 6.5 + b.targetIdx);
          b.leftLeg.rotation.x = swing * 0.42;
          b.rightLeg.rotation.x = -swing * 0.42;
          b.body.position.y = Math.abs(Math.cos(time * 6.5)) * 0.04;
        }
      }

      const gy = sampleHeight ? sampleHeight(b.pos.x, b.pos.z) : 0;
      b.pos.y = gy;
      b.group.position.copy(b.pos);
      b.interact.position.x = b.pos.x;
      b.interact.position.y = gy + 1.5;
      b.interact.position.z = b.pos.z;
    }
  }
}
