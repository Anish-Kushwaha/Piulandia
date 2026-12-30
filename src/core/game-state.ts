import type { RealmId, SaveData } from './types';
import { createFreshSave, loadSave, persistSave } from './save-manager';

type StateListener = (state: SaveData) => void;

export class GameState {
  public data: SaveData;
  public stamina = 100;
  public maxStamina = 100;
  public pulseCooldown = 0;
  public pulseMaxCooldown = 5.0;
  public paused = false;
  public inTitle = true;
  public inCinematic = false;
  public journalOpen = false;
  public activeDialogue = false;
  private listeners = new Set<StateListener>();

  constructor() {
    this.data = loadSave();
  }

  subscribe(fn: StateListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(): void {
    for (const fn of this.listeners) fn(this.data);
  }

  save(): void {
    persistSave(this.data);
  }

  resetJourney(): void {
    const keepSettings = { ...this.data.settings };
    this.data = createFreshSave(keepSettings);
    this.stamina = this.maxStamina;
    this.pulseCooldown = 0;
    this.save();
    this.emit();
  }

  unlockRealm(realmId: RealmId): void {
    if (!this.data.unlockedRealms.includes(realmId)) {
      this.data.unlockedRealms.push(realmId);
    }
    this.save();
    this.emit();
  }

  completeRealm(realmId: RealmId): void {
    if (!this.data.completedRealms.includes(realmId)) {
      this.data.completedRealms.push(realmId);
    }
    this.save();
    this.emit();
  }

  addMemory(id: string): boolean {
    if (this.data.memories.includes(id)) return false;
    this.data.memories.push(id);
    this.save();
    this.emit();
    return true;
  }

  addItem(id: string, isSeal = false): boolean {
    let changed = false;
    if (!this.data.items.includes(id)) {
      this.data.items.push(id);
      changed = true;
    }
    if (isSeal && !this.data.seals.includes(id)) {
      this.data.seals.push(id);
      changed = true;
    }
    if (changed) {
      this.save();
      this.emit();
    }
    return changed;
  }

  setFlag(key: string, value = true): void {
    this.data.storyFlags[key] = value;
    this.save();
    this.emit();
  }

  hasFlag(key: string): boolean {
    return Boolean(this.data.storyFlags[key]);
  }
}
