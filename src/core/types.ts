export type RealmId =
  | 'last_road'
  | 'ashfall_wastes'
  | 'hollow_marsh'
  | 'bramblewood'
  | 'veil_of_sorrows'
  | 'bone_orchard'
  | 'forgotten_piulandia'
  | 'throne_hollow';

export type QualityPreset = 'low' | 'medium' | 'high' | 'ultra';
export type TouchMode = 'auto' | 'always' | 'off';
export type ObjectiveStage = 'FIND_PIUU' | 'FREE_PIUU' | 'HEALED';
export type DifficultyMode = 'story' | 'normal' | 'hard' | 'nightmare';
export type FontScale = 'normal' | 'large' | 'xlarge';
export type KeybindPreset = 'standard' | 'arrows';

export type MemoryCategory =
  | 'Childhood'
  | 'Piulandia'
  | 'The Disaster'
  | 'The Curse'
  | 'Transformation'
  | 'Piukistan'
  | 'The Truth';

export interface RealmTheme {
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  ambientColor: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  groundColor: string;
  accentColor: string;
  particleType: 'mist' | 'ash' | 'firefly' | 'spores' | 'shards' | 'dust' | 'petals' | 'embers';
  musicMood: string;
}

export interface HealedTheme {
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  ambientColor: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
  groundColor: string;
  accentColor: string;
}

export interface RealmDifficulty {
  tier: string;
  enemyHpMult: number;
  enemyDamageMult: number;
  enemySpeedMult: number;
  hazardInterval: number; // 0 = no ground hazard
  hazardDamage: number;
  hazardRadius: number;
}

export interface RealmConfig {
  id: RealmId;
  index: number;
  roman: string;
  name: string;
  subtitle: string;
  objectiveHint: string;
  difficulty?: RealmDifficulty;
  nextRealmId: RealmId | null;
  sealId: string | null;
  theme: RealmTheme;
  healedTheme: HealedTheme;
  spawn: [number, number, number];
  checkpoint: [number, number, number];
  portalPos: [number, number, number];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  mapPos: [number, number];
}

export interface EnemyDef {
  id: string;
  name: string;
  realm: RealmId;
  hp: number;
  damage: number;
  speed: number;
  aggroRange: number;
  attackRange: number;
  color: string;
  accent: string;
  description: string;
}

export interface MemoryDef {
  id: string;
  title: string;
  category: MemoryCategory;
  realmId: RealmId;
  excerpt: string;
  revisionOf: string | null;
}

export interface DialogueDef {
  speaker: string;
  lines: string[];
}

export interface ItemDef {
  id: string;
  name: string;
  kind: 'seal' | 'artifact';
  realmId: RealmId;
  symbol: string;
  color: string;
  description: string;
}

export interface PuzzleStep {
  id: string;
  label: string;
  clue: string;
}

export interface PuzzleDef {
  id: string;
  realmId: RealmId;
  type: string;
  title: string;
  hint: string;
  ordered: boolean;
  steps: PuzzleStep[];
}

export interface GameSettings {
  quality: QualityPreset;
  difficulty: DifficultyMode;
  hazardsEnabled: boolean;
  screenShake: boolean;
  lockOnAssist: boolean;
  highContrast: boolean;
  fontScale: FontScale;
  keybindPreset: KeybindPreset;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  cameraSensitivity: number;
  invertY: boolean;
  subtitles: boolean;
  reducedMotion: boolean;
  brightness: number;
  combatAssist: boolean;
  touchMode: TouchMode;
}

export interface SaveData {
  version: number;
  timestamp: number;
  currentRealm: RealmId;
  unlockedRealms: RealmId[];
  completedRealms: RealmId[];
  objective: ObjectiveStage;
  health: number;
  maxHealth: number;
  vials: number;
  maxVials: number;
  enemiesDefeated: number;
  memories: string[];
  items: string[];
  seals: string[];
  puzzleStates: Record<string, string[]>;
  solvedPuzzles: string[];
  storyFlags: Record<string, boolean>;
  checkpointActivated: Record<string, boolean>;
  endingReached: boolean;
  healedMode: boolean;
  settings: GameSettings;
}

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
  tag?: string;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY?: number;
  tag?: string;
}

export interface Interactable {
  id: string;
  label: string;
  verb: string;
  position: { x: number; y: number; z: number };
  radius: number;
  kind: 'memory' | 'puzzle' | 'dialogue' | 'checkpoint' | 'portal' | 'item' | 'anchor' | 'fracture';
  active: boolean;
  completed?: boolean;
  onInteract: () => void;
  updateVisual?: (t: number) => void;
}
