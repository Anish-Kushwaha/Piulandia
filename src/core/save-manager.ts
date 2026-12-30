import type { GameSettings, SaveData } from './types';

export const SAVE_KEY = 'piukistan_truth_of_piuu_save_v1';
export const SAVE_VERSION = 2;

export function createDefaultSettings(): GameSettings {
  return {
    quality: 'high',
    difficulty: 'normal',
    hazardsEnabled: true,
    screenShake: true,
    lockOnAssist: true,
    highContrast: false,
    fontScale: 'normal',
    keybindPreset: 'standard',
    masterVolume: 0.8,
    musicVolume: 0.72,
    sfxVolume: 0.85,
    muted: false,
    cameraSensitivity: 1.0,
    invertY: false,
    subtitles: true,
    reducedMotion: false,
    brightness: 0.55,
    combatAssist: false,
    touchMode: 'auto',
  };
}

export function createFreshSave(preserveSettings?: GameSettings): SaveData {
  return {
    version: SAVE_VERSION,
    timestamp: Date.now(),
    currentRealm: 'last_road',
    unlockedRealms: ['last_road'],
    completedRealms: [],
    objective: 'FIND_PIUU',
    health: 100,
    maxHealth: 100,
    vials: 3,
    maxVials: 3,
    enemiesDefeated: 0,
    memories: [],
    items: [],
    seals: [],
    puzzleStates: {},
    solvedPuzzles: [],
    storyFlags: {},
    checkpointActivated: {},
    endingReached: false,
    healedMode: false,
    settings: preserveSettings ? { ...preserveSettings } : createDefaultSettings(),
  };
}

export function hasSavedGame(): boolean {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return typeof parsed === 'object' && parsed !== null && typeof parsed.currentRealm === 'string';
  } catch {
    return false;
  }
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return createFreshSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return migrateSave(parsed);
  } catch {
    return createFreshSave();
  }
}

export function migrateSave(raw: Partial<SaveData>): SaveData {
  const fresh = createFreshSave();
  const settings: GameSettings = {
    ...createDefaultSettings(),
    ...(raw.settings || {}),
  };

  return {
    version: SAVE_VERSION,
    timestamp: typeof raw.timestamp === 'number' ? raw.timestamp : Date.now(),
    currentRealm: typeof raw.currentRealm === 'string' ? raw.currentRealm : fresh.currentRealm,
    unlockedRealms:
      Array.isArray(raw.unlockedRealms) && raw.unlockedRealms.length > 0
        ? raw.unlockedRealms
        : fresh.unlockedRealms,
    completedRealms: Array.isArray(raw.completedRealms) ? raw.completedRealms : [],
    objective: raw.objective === 'FREE_PIUU' || raw.objective === 'HEALED' ? raw.objective : 'FIND_PIUU',
    health: typeof raw.health === 'number' ? Math.max(1, Math.min(raw.health, 100)) : 100,
    maxHealth: 100,
    vials: typeof raw.vials === 'number' ? Math.max(0, Math.min(raw.vials, 3)) : 3,
    maxVials: 3,
    enemiesDefeated: typeof raw.enemiesDefeated === 'number' ? Math.max(0, raw.enemiesDefeated) : 0,
    memories: Array.isArray(raw.memories) ? raw.memories : [],
    items: Array.isArray(raw.items) ? raw.items : [],
    seals: Array.isArray(raw.seals) ? raw.seals : [],
    puzzleStates: raw.puzzleStates && typeof raw.puzzleStates === 'object' ? raw.puzzleStates : {},
    solvedPuzzles: Array.isArray(raw.solvedPuzzles) ? raw.solvedPuzzles : [],
    storyFlags: raw.storyFlags && typeof raw.storyFlags === 'object' ? raw.storyFlags : {},
    checkpointActivated:
      raw.checkpointActivated && typeof raw.checkpointActivated === 'object' ? raw.checkpointActivated : {},
    endingReached: Boolean(raw.endingReached),
    healedMode: Boolean(raw.healedMode),
    settings,
  };
}

export function persistSave(data: SaveData): void {
  try {
    data.timestamp = Date.now();
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Storage quota or private mode: fail safely without crashing gameplay.
  }
}

export function clearSave(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors safely.
  }
}
