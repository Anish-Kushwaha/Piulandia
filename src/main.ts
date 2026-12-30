import './styles/main.css';
import * as THREE from 'three';
import realmsData from '../data/realms.json';
import dialogueData from '../data/dialogue.json';
import puzzlesData from '../data/puzzles.json';
import memoriesData from '../data/memories.json';
import itemsData from '../data/items.json';
import type {
  DialogueDef,
  GameSettings,
  Interactable,
  ItemDef,
  MemoryDef,
  PuzzleDef,
  RealmConfig,
  RealmId,
} from './core/types';
import { createGameRenderer, applyQualitySettings, type RenderPipeline } from './core/renderer';
import { TextureLibrary } from './core/textures';
import { disposeObjectTree } from './core/asset-manager';
import { AudioManager } from './core/audio-manager';
import { GameState } from './core/game-state';
import { hasSavedGame } from './core/save-manager';
import { validateRuntimeData } from './core/validation';
import { createPlayerModel } from './player/player-model';
import { ThirdPersonCamera } from './player/camera';
import { PlayerController } from './player/controller';
import { EnemyManager } from './enemies/enemy-manager';
import { buildRealmScene, type BuiltRealm } from './world/realm-builders';
import { createAmbientParticles, type AmbientParticles } from './world/vfx';
import { HazardManager } from './world/hazards';
import { NpcBotManager } from './world/npc-bots';
import { AssetSwapManager } from './world/asset-swap';
import { ICONS } from './ui/icons';
import { renderJournalModal } from './ui/journal-view';
import { createMobileControls, shouldShowTouchControls } from './ui/mobile-controls';
import { renderCompanionWebsite } from './ui/site-view';

const REALMS = realmsData.realms as RealmConfig[];
const REALM_MAP = new Map<RealmId, RealmConfig>(REALMS.map((r) => [r.id, r]));
const PUZZLES = puzzlesData.puzzles as PuzzleDef[];
const PUZZLE_BY_REALM = new Map<RealmId, PuzzleDef>(PUZZLES.map((p) => [p.realmId, p]));
const DIALOGUES = dialogueData.dialogues as Record<string, DialogueDef>;
const MEMORY_MAP = new Map<string, MemoryDef>((memoriesData.memories as MemoryDef[]).map((m) => [m.id, m]));
const ITEM_MAP = new Map<string, ItemDef>((itemsData.items as ItemDef[]).map((i) => [i.id, i]));

class PiukistanGame {
  private canvas: HTMLCanvasElement;
  private uiLayer: HTMLElement;
  private pipeline!: RenderPipeline;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private textures = new TextureLibrary();
  private state = new GameState();
  private audio: AudioManager;
  private camRig = new ThirdPersonCamera();
  private playerRig = createPlayerModel();
  private player: PlayerController;
  private enemyRoot = new THREE.Group();
  private enemyManager: EnemyManager;
  private hazardRoot = new THREE.Group();
  private hazardManager: HazardManager;
  private botRoot = new THREE.Group();
  private botManager: NpcBotManager;
  private assetSwap = new AssetSwapManager();
  private lockOnEnabled = false;
  private levelKills = 0;

  // Lighting (key + hemisphere + ambient + cool rim light for cinematic 3D depth)
  private ambientLight = new THREE.AmbientLight(0x3a4a66, 0.9);
  private hemiLight = new THREE.HemisphereLight(0x7c90b8, 0x1a1618, 0.65);
  private sunLight = new THREE.DirectionalLight(0xc8daf0, 1.65);
  private rimLight = new THREE.DirectionalLight(0x9ab8e8, 0.65);

  // Guiding lantern wisp
  private guideWisp: THREE.Mesh;

  // Current Realm state
  private currentRealmConfig: RealmConfig = REALMS[0];
  private builtRealm: BuiltRealm | null = null;
  private particles: AmbientParticles | null = null;
  private qualityInfo = { particleScale: 1, shadowSize: 1024, fogMultiplier: 1 };

  // Throne Hollow 4-Phase Final Encounter
  private thronePhase: 0 | 1 | 2 | 3 | 4 | 5 = 0; // 1=Survive, 2=Anchors, 3=CurseEntity, 4=Fracture, 5=Done
  private curseHp = 260;
  private curseMaxHp = 260;
  private throneWaveTimer = 0;
  private anchorsLitCount = 0;
  private returnAnimTime = -1;

  // Loop & UI state
  private lastTime = 0;
  private elapsed = 0;
  private toastMsg = '';
  private toastTimer = 0;
  private bannerInfo: { kicker: string; title: string; timer: number } | null = null;
  private dialogueQueue: { speaker: string; lines: string[]; idx: number; after?: () => void } | null = null;
  private nearestInteract: Interactable | null = null;

  // DOM refs for lightweight per-frame HUD updates
  private hudHpFill: HTMLElement | null = null;
  private hudStaminaFill: HTMLElement | null = null;
  private hudVials: HTMLElement | null = null;
  private hudStealth: HTMLElement | null = null;
  private hudPrompt: HTMLElement | null = null;
  private hudToast: HTMLElement | null = null;
  private hudThroneFill: HTMLElement | null = null;
  private hudThroneLabel: HTMLElement | null = null;
  private hudBanner: HTMLElement | null = null;
  private mobileEl: HTMLElement | null = null;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.uiLayer = document.getElementById('ui-layer') as HTMLElement;
    this.audio = new AudioManager(this.state.data.settings);

    const issues = validateRuntimeData();
    if (issues.length > 0) {
      console.warn('Runtime data validation warnings:', issues);
    }

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 320);
    try {
      this.pipeline = createGameRenderer(this.canvas, this.scene, this.camera);
    } catch (err) {
      this.showFatalError('WebGL could not initialize on this device or browser.', err);
      throw err;
    }

    this.rimLight.position.set(-28, 22, 36);
    this.scene.add(this.ambientLight, this.hemiLight, this.sunLight, this.rimLight);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    const d = 46;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;

    this.scene.add(this.playerRig.root);
    this.scene.add(this.enemyRoot, this.hazardRoot, this.botRoot);
    this.enemyManager = new EnemyManager(this.enemyRoot, this.audio);
    this.hazardManager = new HazardManager(this.hazardRoot);
    this.botManager = new NpcBotManager(this.botRoot);

    this.guideWisp = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe49c, transparent: true, opacity: 0.78 })
    );
    this.scene.add(this.guideWisp);

    this.player = new PlayerController(this.playerRig, this.state, this.audio, {
      onAttackHit: (heavy, range, damage, stealthBonus) =>
        this.handlePlayerAttack(heavy, range, damage, stealthBonus),
      onPulseWave: (center, radius) => this.handlePulseWave(center, radius),
      onInteract: () => this.handleInteract(),
      onHeal: () => this.handleUseVial(),
      onToggleLock: () => this.handleToggleLock(),
      onTerrainDeform: (x, z, r, d, rim) => {
        this.builtRealm?.terrain.deform(x, z, r, d, rim);
      },
    });

    // Live Asset Swap handler: immediately swaps player GLB or rebuilds realm props!
    this.assetSwap.onSwap((slot) => {
      if (slot === 'player') {
        this.playerRig.customSlotGroup.clear();
        const custom = this.assetSwap.cloneCustom('player');
        if (custom) {
          this.playerRig.body.visible = false;
          this.playerRig.customSlotGroup.add(custom);
          this.playerRig.customSlotGroup.visible = true;
        } else {
          this.playerRig.customSlotGroup.visible = false;
          this.playerRig.body.visible = true;
        }
      } else {
        const keepPos = this.player.pos.clone();
        this.loadRealm(this.currentRealmConfig.id, true);
        this.player.spawnAt(keepPos.x, this.builtRealm?.terrain.sampleHeight(keepPos.x, keepPos.z) || 0, keepPos.z);
      }
    });

    this.player.attachKeyboard();
    this.camRig.attach(this.canvas);
    this.camRig.configure(this.state.data.settings.cameraSensitivity, this.state.data.settings.invertY);

    this.attachGlobalShortcuts();
    window.addEventListener('resize', () => this.onResize());

    this.applySettings(this.state.data.settings);

    // Render the companion site before generating the 3D realm. This lets the
    // browser paint a usable page even if WebGL/world construction is slow or fails.
    this.renderTitleScreen();
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        try {
          this.loadRealm(this.state.data.currentRealm || 'last_road', true);
        } catch (err) {
          console.error('Piukistan world startup failed:', err);
          this.showStartupWarning('The website is available, but the 3D world could not finish loading. Try reloading or using a WebGL-enabled browser.');
        }
      });
    });

    // Expose read-only debug/QA handle for automated verification without cheating gameplay
    (window as unknown as Record<string, unknown>).__PIUKISTAN_QA__ = {
      getState: () => ({
        realm: this.currentRealmConfig.id,
        objective: this.state.data.objective,
        hp: this.state.data.health,
        memories: this.state.data.memories.length,
        seals: this.state.data.seals.length,
        healed: this.state.data.healedMode,
        inTitle: this.state.inTitle,
        thronePhase: this.thronePhase,
        playerPos: this.player.pos.toArray(),
      }),
    };

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private showFatalError(message: string, err: unknown): void {
    console.error(message, err);
    this.uiLayer.innerHTML = `<div class="loading-screen">
      <div class="loading-title">PIUKISTAN</div>
      <div class="loading-sub">${message}</div>
    </div>`;
  }

  private showStartupWarning(message: string): void {
    const notice = document.createElement('div');
    notice.className = 'startup-warning';
    notice.setAttribute('role', 'status');
    notice.textContent = message;
    this.uiLayer.appendChild(notice);
  }

  private attachGlobalShortcuts(): void {
    window.addEventListener('keydown', (e) => {
      if (this.state.inTitle || this.state.inCinematic) return;
      const key = (e.key || '').toLowerCase();
      if (this.dialogueQueue && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE' || key === 'e' || key === ' ')) {
        e.preventDefault();
        this.advanceDialogue();
        return;
      }
      if (e.code === 'KeyJ' || e.code === 'Tab' || key === 'j') {
        e.preventDefault();
        this.toggleJournal('journal');
      } else if (e.code === 'KeyM' || key === 'm') {
        e.preventDefault();
        this.toggleJournal('map');
      } else if (e.code === 'Escape' || e.code === 'KeyP' || key === 'p' || key === 'escape') {
        e.preventDefault();
        if (this.state.journalOpen) {
          this.state.journalOpen = false;
          this.renderHUD();
        } else {
          this.togglePause();
        }
      }
    });
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    applyQualitySettings(this.pipeline, this.state.data.settings.quality, this.state.data.settings.brightness);
  }

  private applySettings(settings: Partial<GameSettings>): void {
    this.state.data.settings = { ...this.state.data.settings, ...settings };
    this.state.save();
    this.qualityInfo = applyQualitySettings(this.pipeline, this.state.data.settings.quality, this.state.data.settings.brightness);
    this.sunLight.shadow.mapSize.set(this.qualityInfo.shadowSize, this.qualityInfo.shadowSize);
    this.audio.applySettings(this.state.data.settings);
    this.camRig.configure(this.state.data.settings.cameraSensitivity, this.state.data.settings.invertY);
    document.body.classList.toggle('font-large', this.state.data.settings.fontScale === 'large');
    document.body.classList.toggle('font-xlarge', this.state.data.settings.fontScale === 'xlarge');
    document.body.classList.toggle('high-contrast', this.state.data.settings.highContrast);
    this.syncMobileControls();
  }

  private addSafeShake(amount: number): void {
    if (this.state.data.settings.screenShake && !this.state.data.settings.reducedMotion) {
      this.camRig.addShake(amount);
    }
  }

  private syncMobileControls(): void {
    const show = !this.state.inTitle && !this.state.paused && !this.state.journalOpen && !this.state.inCinematic && !this.state.activeDialogue && shouldShowTouchControls(this.state.data.settings.touchMode);
    if (show && !this.mobileEl) {
      this.mobileEl = createMobileControls({
        onMove: (x, y) => { this.player.mobileMove.x = x; this.player.mobileMove.y = y; },
        onLook: (dx, dy) => this.camRig.applyDelta(dx, dy),
        onAttack: () => this.player.triggerAttack(false),
        onDashStrike: () => this.player.triggerDashStrike(),
        onDodge: () => this.player.triggerDodge(),
        onJump: () => this.player.triggerJump(),
        onCrouch: () => this.player.toggleCrouch(),
        onInteract: () => this.player.triggerInteract(),
        onPulse: () => this.player.triggerPulse(),
        onHeal: () => this.player.triggerHeal(),
        onLock: () => this.player.triggerLock(),
      });
      this.uiLayer.appendChild(this.mobileEl);
    } else if (!show && this.mobileEl) {
      this.mobileEl.remove();
      this.mobileEl = null;
    }
  }

  private notify(msg: string, duration = 3.6): void {
    this.toastMsg = msg;
    this.toastTimer = duration;
    if (this.hudToast) {
      this.hudToast.textContent = msg;
      this.hudToast.style.display = 'block';
    }
  }

  private showBanner(kicker: string, title: string, duration = 3.4): void {
    this.bannerInfo = { kicker, title, timer: duration };
    if (this.hudBanner) {
      this.hudBanner.innerHTML = `<div class="rb-kicker">${kicker}</div><div class="rb-title">${title}</div>`;
      this.hudBanner.style.display = 'block';
    }
  }

  private getDynamicAdvice(realm: RealmConfig): string {
    if (this.state.data.healedMode) {
      return 'Piukistan is free. Wander among the cottages, blossoms, and lanterns—or revisit any healed realm from your Map.';
    }
    if (realm.id === 'throne_hollow') {
      if (this.thronePhase === 1) return 'Clear the Curse Thralls guarding the sanctum ring first.';
      if (this.thronePhase === 2) return `Channel all four golden Memory Anchors (${this.anchorsLitCount}/4 lit) to weaken the curse.`;
      if (this.thronePhase === 3) return 'The Curse Entity is exposed! Strike it or trigger Relic Pulse (V). Press T to lock on.';
      return 'Shatter the glowing crimson Fracture Crystal at the base of the Bone Throne!';
    }
    const puzzle = PUZZLE_BY_REALM.get(realm.id);
    if (puzzle && !this.state.data.solvedPuzzles.includes(puzzle.id)) {
      const done = (this.state.data.puzzleStates[puzzle.id] || []).length;
      return `Next Step (${done}/${puzzle.steps.length}): ${puzzle.hint}`;
    }
    if (realm.sealId && !this.state.data.seals.includes(realm.sealId)) {
      return 'The realm ritual is complete! Follow the golden wisp to claim the Restoration Seal ahead.';
    }
    return `The passage deeper is open! Head north through the glowing Portal Gate to reach Level ${realm.index + 1}.`;
  }

  private renderLevelCompleteModal(nextId: RealmId): void {
    const cur = this.currentRealmConfig;
    const nxt = REALM_MAP.get(nextId);
    if (!nxt) {
      this.loadRealm(nextId, false);
      return;
    }
    this.state.paused = true;
    this.syncMobileControls();
    const bd = document.createElement('div');
    bd.className = 'modal-backdrop';
    bd.innerHTML = `<div class="dark-modal">
      <div style="text-align:center;color:var(--brass);font-family:var(--font-display);font-size:0.78rem;letter-spacing:0.24em;">LEVEL ${cur.index} COMPLETE</div>
      <h2 style="margin-top:0.25rem;">${cur.name}</h2>
      <div class="level-complete-stats">
        <div class="lc-stat"><div class="lc-val">${this.levelKills}</div><div class="lc-lbl">Banished</div></div>
        <div class="lc-stat"><div class="lc-val">${this.state.data.seals.length}/7</div><div class="lc-lbl">Seals</div></div>
        <div class="lc-stat"><div class="lc-val">${this.state.data.memories.length}/15</div><div class="lc-lbl">Memories</div></div>
      </div>
      <p style="text-align:center;font-size:0.92rem;color:var(--muted);margin-bottom:1.1rem;">
        Next: <strong style="color:var(--ivory);">Level ${nxt.index} &mdash; ${nxt.name}</strong><br/>
        Difficulty Tier: <strong style="color:var(--brass-bright);">${nxt.difficulty?.tier || 'Rising'}</strong>
      </p>
      <div class="title-actions" style="width:100%;">
        <button id="lc-proceed" class="menu-btn primary">Enter Level ${nxt.index}</button>
        <button id="lc-stay" class="menu-btn">Keep Exploring</button>
      </div>
    </div>`;
    this.uiLayer.appendChild(bd);
    bd.querySelector('#lc-proceed')?.addEventListener('click', () => {
      bd.remove();
      this.state.paused = false;
      this.state.data.vials = this.state.data.maxVials;
      this.loadRealm(nextId, false);
    });
    bd.querySelector('#lc-stay')?.addEventListener('click', () => {
      bd.remove();
      this.state.paused = false;
      this.syncMobileControls();
    });
  }

  private loadRealm(realmId: RealmId, silent = false): void {
    const cfg = REALM_MAP.get(realmId) || REALMS[0];
    this.currentRealmConfig = cfg;
    this.state.data.currentRealm = cfg.id;
    this.state.unlockRealm(cfg.id);
    this.levelKills = 0;
    this.lockOnEnabled = false;
    this.hazardManager.clear();

    if (this.builtRealm) {
      this.scene.remove(this.builtRealm.group);
      this.builtRealm.terrain.dispose();
      disposeObjectTree(this.builtRealm.group);
      this.builtRealm = null;
    }
    if (this.particles) {
      this.scene.remove(this.particles.points);
      this.particles.points.geometry.dispose();
      (this.particles.points.material as THREE.Material).dispose();
      this.particles = null;
    }

    const healed = this.state.data.healedMode;
    const t = cfg.theme;
    const ht = cfg.healedTheme;

    this.scene.fog = new THREE.FogExp2(
      healed ? ht.fogColor : t.fogColor,
      (healed ? ht.fogDensity : t.fogDensity) * this.qualityInfo.fogMultiplier
    );
    this.ambientLight.color.set(healed ? ht.ambientColor : t.ambientColor);
    this.ambientLight.intensity = healed ? ht.ambientIntensity : t.ambientIntensity;
    this.sunLight.color.set(healed ? ht.sunColor : t.sunColor);
    this.sunLight.intensity = healed ? ht.sunIntensity : t.sunIntensity;
    this.sunLight.position.set(t.sunPos[0], t.sunPos[1], t.sunPos[2]);
    this.rimLight.color.set(healed ? '#ffe5ad' : t.accentColor);
    this.rimLight.intensity = healed ? 0.55 : 0.72;
    this.hemiLight.color.set(healed ? ht.skyTop : t.sunColor);
    this.hemiLight.groundColor.set(healed ? ht.groundColor : t.groundColor);

    const puzzle = PUZZLE_BY_REALM.get(cfg.id) || null;
    const savedProgress = puzzle ? this.state.data.puzzleStates[puzzle.id] || [] : [];

    this.builtRealm = buildRealmScene(
      cfg,
      puzzle,
      this.textures,
      this.assetSwap,
      {
        healedMode: healed,
        solvedPuzzles: this.state.data.solvedPuzzles,
        puzzleProgress: savedProgress,
        seals: this.state.data.seals,
        memories: this.state.data.memories,
        items: this.state.data.items,
        checkpointLit: Boolean(this.state.data.checkpointActivated[cfg.id]),
        unlockedNext: cfg.nextRealmId ? this.state.data.unlockedRealms.includes(cfg.nextRealmId) : false,
      },
      {
        onPuzzleStep: (pid, stepId, ordered, total) => this.handlePuzzleStep(pid, stepId, ordered, total),
        onClaimSeal: (sealId, rId) => this.handleClaimSeal(sealId, rId),
        onDialogue: (dId, after) => this.startDialogue(dId, after),
        onMemory: (mId) => this.handleMemoryFound(mId),
        onItem: (iId) => this.handleItemFound(iId),
        onCheckpoint: (rId) => {
          this.state.data.checkpointActivated[rId] = true;
          this.state.data.health = this.state.data.maxHealth;
          this.state.data.vials = this.state.data.maxVials;
          this.state.save();
          this.audio.playInteract();
          this.notify('Brazier rekindled. Health & Memory Vials restored.');
        },
        onPortalEnter: (nextId) => {
          this.audio.playInteract();
          if (!silent && !healed) {
            this.renderLevelCompleteModal(nextId);
          } else {
            this.loadRealm(nextId, false);
          }
        },
        onThroneAnchor: (idx) => this.handleThroneAnchor(idx),
        onThroneFracture: () => this.handleThroneFracture(),
        onNotify: (msg) => this.notify(msg),
      }
    );

    this.scene.add(this.builtRealm.group);

    // Populate living autonomous NPC bots who roam between cottages and offer live advice!
    this.botManager.spawnForRealm(
      cfg.id,
      this.builtRealm.hamlets,
      healed,
      this.builtRealm.interactables,
      (botName, botLine) => {
        const advice = this.getDynamicAdvice(cfg);
        this.dialogueQueue = {
          speaker: botName,
          lines: [botLine, advice],
          idx: 0,
        };
        this.state.activeDialogue = true;
        this.renderDialogue();
      }
    );

    this.particles = createAmbientParticles(t.particleType, healed, this.qualityInfo.particleScale, this.textures);
    this.scene.add(this.particles.points);

    this.player.spawnAt(cfg.spawn[0], cfg.spawn[1], cfg.spawn[2]);
    this.camRig.snapBehind(this.player.pos, 0);

    this.enemyManager.spawnForRealm(cfg, healed, this.state.data.settings.difficulty);
    this.audio.setMood(t.musicMood, healed);

    this.returnAnimTime = -1;
    if (cfg.id === 'throne_hollow' && !healed) {
      this.startThroneEncounter();
    } else {
      this.thronePhase = 0;
    }

    if (!silent) {
      this.renderHUD();
      this.showBanner(`Level ${cfg.index} · ${cfg.difficulty?.tier || ''}`, cfg.name);
      this.notify(cfg.objectiveHint, 4.8);
    }
  }

  private handlePuzzleStep(puzzleId: string, stepId: string, ordered: boolean, totalSteps: number): void {
    const puzzle = PUZZLES.find((p) => p.id === puzzleId);
    if (!puzzle || this.state.data.solvedPuzzles.includes(puzzleId)) return;

    const progress = this.state.data.puzzleStates[puzzleId] || [];
    if (progress.includes(stepId)) return;

    if (ordered) {
      const expectedStep = puzzle.steps[progress.length];
      if (!expectedStep || expectedStep.id !== stepId) {
        // Reset-safe!
        this.audio.playPuzzleStep(false);
        progress.forEach((id) => this.builtRealm?.markPuzzleStepLit?.(id, false));
        this.state.data.puzzleStates[puzzleId] = [];
        this.state.save();
        this.notify(`Wrong order — sequence reset. Hint: ${puzzle.hint}`, 4.5);
        return;
      }
    }

    progress.push(stepId);
    this.state.data.puzzleStates[puzzleId] = progress;
    this.builtRealm?.markPuzzleStepLit?.(stepId, true);
    this.audio.playPuzzleStep(true);

    if (progress.length >= totalSteps) {
      this.state.data.solvedPuzzles.push(puzzleId);
      this.builtRealm?.unlockSealPedestal?.();
      this.notify('The realm seal has awakened! Claim the Restoration Seal ahead.', 4.6);
    } else {
      this.notify(`Activated (${progress.length}/${totalSteps}).`);
    }
    this.state.save();
  }

  private handleMemoryFound(memoryId: string): void {
    const added = this.state.addMemory(memoryId);
    if (!added) return;
    const def = MEMORY_MAP.get(memoryId);
    this.audio.playInteract();
    if (def) {
      this.notify(`Memory Recovered: ${def.title} (${def.category})`, 4.4);
    }
  }

  private handleItemFound(itemId: string): void {
    const def = ITEM_MAP.get(itemId);
    if (!def) return;
    if (this.state.addItem(itemId, def.kind === 'seal')) {
      this.audio.playInteract();
      this.notify(`Recovered: ${def.name}`, 3.8);
    }
  }

  private handleClaimSeal(sealId: string, realmId: RealmId): void {
    const def = ITEM_MAP.get(sealId);
    this.state.addItem(sealId, true);
    this.state.completeRealm(realmId);
    this.audio.playSealClaimed();
    this.camRig.addShake(0.28);

    const cfg = REALM_MAP.get(realmId);
    if (cfg?.nextRealmId) {
      this.state.unlockRealm(cfg.nextRealmId);
    }

    if (realmId === 'forgotten_piulandia' && this.state.data.objective === 'FIND_PIUU') {
      // Midpoint Objective Transition: FIND PIUU -> FREE PIUU
      this.state.data.objective = 'FREE_PIUU';
      this.state.save();
      this.startDialogue('midpoint_transition', () => {
        this.showBanner('Objective Updated', 'FREE PIUU', 4.5);
        this.renderHUD();
      });
      return;
    }

    this.notify(`${def ? def.name : 'Restoration Seal'} claimed! The passage ahead is now open.`, 4.6);
    this.renderHUD();
  }

  // === THRONE HOLLOW 4-PHASE FINAL ENCOUNTER ===
  private startThroneEncounter(): void {
    this.thronePhase = 1;
    this.anchorsLitCount = 0;
    this.curseHp = this.curseMaxHp;
    this.throneWaveTimer = 0;

    // Spawn Phase 1 Thrall wave
    this.enemyManager.spawn('curse_thrall', -7, 4);
    this.enemyManager.spawn('curse_thrall', 7, 4);
    this.enemyManager.spawn('curse_thrall', 0, -1);
    this.startDialogue('throne_arrival');
  }

  private advanceThronePhase(): void {
    const tr = this.builtRealm?.throne;
    if (!tr) return;

    if (this.thronePhase === 1) {
      this.thronePhase = 2;
      tr.anchors.forEach((a) => {
        a.mesh.visible = true;
        a.light.intensity = 6.5;
        a.interact.active = true;
      });
      this.showBanner('Phase II', 'Invoke the Seven Memories', 3.4);
      this.notify('Channel the four glowing Memory Anchors around the sanctum.');
    } else if (this.thronePhase === 2) {
      this.thronePhase = 3;
      tr.curseEntity.visible = true;
      this.showBanner('Phase III', 'The Curse Revealed', 3.4);
      this.notify('Strike the Curse Entity with blade or Relic Pulse (V)!', 4.8);
    } else if (this.thronePhase === 3) {
      this.thronePhase = 4;
      tr.curseEntity.visible = false;
      tr.fractureInteract.active = true;
      this.showBanner('Phase IV', 'The Release Ritual', 3.6);
      this.notify('Shatter the Binding Fracture Crystal at the base of the Bone Throne!');
    }
    this.renderHUD();
  }

  private handleThroneAnchor(idx: number): void {
    const tr = this.builtRealm?.throne;
    if (!tr || this.thronePhase !== 2) return;
    const anchor = tr.anchors[idx];
    if (!anchor || anchor.lit) return;
    anchor.lit = true;
    anchor.interact.active = false;
    anchor.mesh.scale.setScalar(1.35);
    anchor.light.intensity = 12;
    this.anchorsLitCount++;
    this.audio.playPuzzleStep(true);
    this.camRig.addShake(0.2);
    this.notify(`Memory Anchor channeled (${this.anchorsLitCount}/4).`);
    if (this.anchorsLitCount >= 4) {
      this.advanceThronePhase();
    }
  }

  private handleThroneFracture(): void {
    const tr = this.builtRealm?.throne;
    if (!tr || this.thronePhase !== 4) return;
    tr.fractureInteract.active = false;
    this.thronePhase = 5;
    this.enemyManager.clear();
    this.audio.playThroneShatter();
    this.camRig.addShake(0.75);

    this.state.addMemory('mem_the_truth_complete');
    this.state.data.endingReached = true;
    this.state.data.healedMode = true;
    this.state.data.objective = 'HEALED';
    REALMS.forEach((r) => this.state.unlockRealm(r.id));
    this.state.save();

    // Begin The Return Cinematic
    this.state.inCinematic = true;
    this.returnAnimTime = 0;
    this.audio.setMood('piulandia', true);
    this.renderHUD();
  }

  private handleUseVial(): void {
    if (this.state.data.vials <= 0) {
      this.notify('No Memory Vials remaining — rest at a Checkpoint Brazier.');
      return;
    }
    if (this.state.data.health >= this.state.data.maxHealth) {
      this.notify('Health is already full.');
      return;
    }
    this.state.data.vials--;
    this.state.data.health = Math.min(this.state.data.maxHealth, this.state.data.health + 45);
    this.state.save();
    this.audio.playInteract();
    this.notify(`Memory Vial used (+45 HP). ${this.state.data.vials} remaining.`);
  }

  private handleToggleLock(): void {
    if (!this.state.data.settings.lockOnAssist) {
      this.lockOnEnabled = false;
      this.notify('Lock-On Assist is turned off in Settings.');
      return;
    }
    this.lockOnEnabled = !this.lockOnEnabled;
    const tgt = this.enemyManager.findNearestLiving(this.player.pos, 32);
    if (this.lockOnEnabled && !tgt && !(this.thronePhase === 3 && this.builtRealm?.throne?.curseEntity.visible)) {
      this.lockOnEnabled = false;
      this.notify('No target in range.');
    } else {
      this.notify(this.lockOnEnabled ? 'Target Locked' : 'Lock Released', 1.4);
    }
  }

  private handlePlayerAttack(heavy: boolean, range: number, damage: number, stealthBonus = false): void {
    const res = this.enemyManager.applyPlayerAttack(
      this.player.pos,
      this.player.facingYaw,
      range,
      damage,
      heavy,
      stealthBonus
    );
    if (res.hits > 0) {
      this.addSafeShake(heavy ? 0.25 : 0.12);
      if (stealthBonus) this.notify('Stealth Ambush! (1.5× Damage)', 1.6);
    }
    if (res.kills > 0) {
      this.levelKills += res.kills;
      this.state.data.enemiesDefeated += res.kills;
      this.state.save();
    }

    if (this.thronePhase === 3 && this.builtRealm?.throne?.curseEntity.visible) {
      const ce = this.builtRealm.throne.curseEntity;
      const dist = Math.hypot(ce.position.x - this.player.pos.x, ce.position.z - this.player.pos.z);
      if (dist <= range + 3.2) {
        this.curseHp = Math.max(0, this.curseHp - damage * 1.15);
        this.audio.playHit(heavy);
        this.addSafeShake(0.24);
        if (this.curseHp <= 0) this.advanceThronePhase();
      }
    }
    if (this.thronePhase === 4 && this.builtRealm?.throne) {
      const dist = Math.hypot(0 - this.player.pos.x, -7.8 - this.player.pos.z);
      if (dist <= range + 2.8) {
        this.handleThroneFracture();
      }
    }
  }

  private handlePulseWave(center: THREE.Vector3, radius: number): void {
    const res = this.enemyManager.applyPulse(center, radius);
    if (res.affected > 0) this.addSafeShake(0.18);
    if (res.kills > 0) {
      this.levelKills += res.kills;
      this.state.data.enemiesDefeated += res.kills;
      this.state.save();
    }
    if (this.thronePhase === 3 && this.builtRealm?.throne?.curseEntity.visible) {
      const ce = this.builtRealm.throne.curseEntity;
      if (Math.hypot(ce.position.x - center.x, ce.position.z - center.z) <= radius + 2.5) {
        this.curseHp = Math.max(0, this.curseHp - 45);
        this.addSafeShake(0.28);
        if (this.curseHp <= 0) this.advanceThronePhase();
      }
    }
  }

  private handleInteract(): void {
    if (this.dialogueQueue) {
      this.advanceDialogue();
      return;
    }
    if (this.nearestInteract && this.nearestInteract.active) {
      this.nearestInteract.onInteract();
    }
  }

  private startDialogue(dialogueId: string, after?: () => void): void {
    const def = DIALOGUES[dialogueId];
    if (!def) {
      after?.();
      return;
    }
    this.dialogueQueue = { speaker: def.speaker, lines: def.lines, idx: 0, after };
    this.state.activeDialogue = true;
    this.renderDialogue();
  }

  private advanceDialogue(): void {
    if (!this.dialogueQueue) return;
    this.dialogueQueue.idx++;
    if (this.dialogueQueue.idx >= this.dialogueQueue.lines.length) {
      const doneCb = this.dialogueQueue.after;
      this.dialogueQueue = null;
      this.state.activeDialogue = false;
      this.renderHUD();
      doneCb?.();
    } else {
      this.renderDialogue();
    }
  }

  private renderDialogue(): void {
    if (!this.dialogueQueue) return;
    const old = this.uiLayer.querySelector('.dialogue-box');
    if (old) old.remove();
    const box = document.createElement('div');
    box.className = 'dialogue-box';
    box.innerHTML = `${this.dialogueQueue.speaker ? `<div class="dialogue-speaker">${this.dialogueQueue.speaker}</div>` : ''}
      <div class="dialogue-text">${this.dialogueQueue.lines[this.dialogueQueue.idx]}</div>
      <div class="dialogue-next">Click or Press E / Space to continue</div>`;
    box.onclick = () => this.advanceDialogue();
    this.uiLayer.appendChild(box);
  }

  private togglePause(): void {
    this.state.paused = !this.state.paused;
    if (this.state.paused) {
      this.renderPauseMenu();
    } else {
      this.renderHUD();
    }
    this.syncMobileControls();
  }

  private toggleJournal(tab: 'journal' | 'memories' | 'relics' | 'map' | 'assets' | 'settings' | 'credits'): void {
    this.audio.playJournal();
    this.state.journalOpen = !this.state.journalOpen;
    if (this.state.journalOpen) {
      renderJournalModal(this.uiLayer, this.state, tab, {
        onClose: () => {
          this.state.journalOpen = false;
          this.renderHUD();
        },
        onTravel: (rId) => this.loadRealm(rId, false),
        onUpdateSettings: (partial) => this.applySettings(partial),
        assetSwap: this.assetSwap,
        onAssetChanged: (_slot, msg) => this.notify(msg, 3.8),
      });
    } else {
      this.renderHUD();
    }
    this.syncMobileControls();
  }

  private renderTitleScreen(): void {
    this.state.inTitle = true;
    this.state.paused = false;
    this.state.journalOpen = false;
    this.uiLayer.innerHTML = '';

    const saved = hasSavedGame();
    const savedRealmBackup = this.state.data.currentRealm;
    const startGame = (isNew: boolean) => {
      this.audio.unlock();
      if (isNew) {
        this.state.resetJourney();
        this.loadRealm('last_road', true);
      } else {
        this.loadRealm(savedRealmBackup || 'last_road', true);
      }
      this.state.inTitle = false;
      this.renderHUD();
      if (isNew) {
        this.startDialogue('prologue', () => {
          this.showBanner('Realm I', 'The Last Road', 3.4);
          this.notify(REALM_MAP.get('last_road')!.objectiveHint, 4.8);
        });
      } else {
        this.showBanner(`Realm ${this.currentRealmConfig.roman}`, this.currentRealmConfig.name);
      }
    };

    renderCompanionWebsite(this.uiLayer, {
      hasSave: saved,
      onPlay: (isNew) => startGame(isNew),
      onPreviewRealm: (rId) => {
        const backupUnlocked = [...this.state.data.unlockedRealms];
        this.loadRealm(rId, true);
        this.state.data.currentRealm = savedRealmBackup;
        this.state.data.unlockedRealms = backupUnlocked;
        this.state.save();
      },
      onOpenMemories: () => {
        renderJournalModal(this.uiLayer, this.state, 'memories', {
          onClose: () => this.renderTitleScreen(),
          onTravel: (rId) => { this.state.inTitle = false; this.loadRealm(rId, false); },
          onUpdateSettings: (p) => this.applySettings(p),
          assetSwap: this.assetSwap,
          onAssetChanged: (_slot, msg) => this.notify(msg, 3.8),
        });
      },
      onOpenSettings: () => {
        renderJournalModal(this.uiLayer, this.state, 'settings', {
          onClose: () => this.renderTitleScreen(),
          onTravel: () => {},
          onUpdateSettings: (p) => this.applySettings(p),
          assetSwap: this.assetSwap,
          onAssetChanged: (_slot, msg) => this.notify(msg, 3.8),
        });
      },
      onOpenCredits: () => {
        renderJournalModal(this.uiLayer, this.state, 'credits', {
          onClose: () => this.renderTitleScreen(),
          onTravel: () => {},
          onUpdateSettings: (p) => this.applySettings(p),
          assetSwap: this.assetSwap,
          onAssetChanged: (_slot, msg) => this.notify(msg, 3.8),
        });
      },
    });
    this.syncMobileControls();
  }

  private renderPauseMenu(): void {
    const old = this.uiLayer.querySelector('.modal-backdrop');
    if (old) old.remove();
    const bd = document.createElement('div');
    bd.className = 'modal-backdrop';
    bd.innerHTML = `<div class="dark-modal">
      <h2>Paused</h2>
      <div class="title-actions" style="width:100%;">
        <button id="p-resume" class="menu-btn primary">Resume</button>
        <button id="p-journal" class="menu-btn">Journal &amp; Memories</button>
        <button id="p-map" class="menu-btn">Realm Map</button>
        <button id="p-settings" class="menu-btn">Settings</button>
        <button id="p-title" class="menu-btn">Return to Title</button>
      </div>
    </div>`;
    this.uiLayer.appendChild(bd);

    bd.querySelector('#p-resume')?.addEventListener('click', () => this.togglePause());
    bd.querySelector('#p-journal')?.addEventListener('click', () => {
      this.state.paused = false;
      this.state.journalOpen = false;
      this.toggleJournal('journal');
    });
    bd.querySelector('#p-map')?.addEventListener('click', () => {
      this.state.paused = false;
      this.state.journalOpen = false;
      this.toggleJournal('map');
    });
    bd.querySelector('#p-settings')?.addEventListener('click', () => {
      this.state.paused = false;
      this.state.journalOpen = false;
      this.toggleJournal('settings');
    });
    bd.querySelector('#p-title')?.addEventListener('click', () => this.renderTitleScreen());
  }

  private renderEpilogueOverlay(): void {
    this.uiLayer.innerHTML = '';
    const ep = DIALOGUES.ending_epilogue;
    const ov = document.createElement('div');
    ov.className = 'epilogue-overlay';
    ov.innerHTML = `<div class="epilogue-lines">
      ${ep.lines.map((l, i) => `<div class="${i >= 6 ? 'highlight' : ''}">${l}</div>`).join('')}
    </div>
    <div class="title-actions">
      <button id="ep-explore" class="menu-btn primary">Explore Healed Piukistan</button>
      <button id="ep-new" class="menu-btn">New Journey</button>
    </div>`;
    this.uiLayer.appendChild(ov);

    ov.querySelector('#ep-explore')?.addEventListener('click', () => {
      this.state.inCinematic = false;
      this.loadRealm('forgotten_piulandia', false);
      this.renderHUD();
    });
    ov.querySelector('#ep-new')?.addEventListener('click', () => {
      this.state.inCinematic = false;
      this.state.resetJourney();
      this.loadRealm('last_road', true);
      this.renderHUD();
      this.startDialogue('prologue');
    });
  }

  private renderHUD(): void {
    this.uiLayer.innerHTML = '';
    this.mobileEl = null;

    const hud = document.createElement('div');
    hud.className = 'hud';
    const objText = this.state.data.healedMode
      ? 'PIUKISTAN HEALED'
      : this.state.data.objective === 'FREE_PIUU'
        ? 'OBJECTIVE: FREE PIUU'
        : 'OBJECTIVE: FIND PIUU';

    hud.innerHTML = `<div class="hud-top">
      <div class="hud-vitals">
        <div class="bar-wrap"><div id="hud-hp" class="bar-fill hp" style="width:${(this.state.data.health / this.state.data.maxHealth) * 100}%"></div></div>
        <div class="bar-wrap slim"><div id="hud-stamina" class="bar-fill stamina" style="width:${this.state.stamina}%"></div></div>
        <div class="hud-objective">${objText}<span id="hud-stealth" class="hud-stealth-badge"></span></div>
      </div>
      <div class="hud-realm-chip">
        <div class="hud-realm-name">Level ${this.currentRealmConfig.index}: ${this.currentRealmConfig.name}</div>
        <div class="hud-realm-sub">${this.currentRealmConfig.difficulty?.tier || 'Standard'} &middot; ${this.currentRealmConfig.subtitle}</div>
      </div>
      <div class="hud-top-actions">
        <span id="hud-vials" class="hud-vials" title="Memory Vials (X)">Vial ${this.state.data.vials}/${this.state.data.maxVials}</span>
        <span class="hud-seal-count" title="Restoration Seals">${ICONS.seal} ${this.state.data.seals.length}/7</span>
        <button id="hud-journal-btn" class="icon-btn" title="Journal (J)">${ICONS.journal}</button>
        <button id="hud-mute-btn" class="icon-btn" title="Toggle Audio">${ICONS.soundOn}</button>
        <button id="hud-pause-btn" class="icon-btn" title="Pause (Esc)">${ICONS.pause}</button>
      </div>
    </div>
    ${this.currentRealmConfig.id === 'throne_hollow' && this.thronePhase >= 1 && this.thronePhase <= 4
      ? `<div class="throne-hud">
           <div id="hud-throne-label" class="throne-phase-label"></div>
           <div class="bar-wrap"><div id="hud-throne-fill" class="bar-fill hp" style="width:100%"></div></div>
         </div>`
      : ''}
    <div id="hud-toast" class="toast" style="display:${this.toastTimer > 0 ? 'block' : 'none'}">${this.toastMsg}</div>
    <div id="hud-banner" class="realm-banner" style="display:${this.bannerInfo ? 'block' : 'none'}"></div>
    <button id="hud-prompt" class="interact-prompt" style="display:none"></button>
    <div class="hud-controls-hint">WASD Move &middot; Space×2 Jump &middot; Z/Ctrl Sneak &middot; F Strike &middot; G Dash &middot; R Heavy &middot; C Dodge &middot; X Heal &middot; T Lock &middot; V Pulse &middot; E Talk/Use &middot; J Journal</div>`;

    this.uiLayer.appendChild(hud);
    this.hudHpFill = hud.querySelector('#hud-hp');
    this.hudStaminaFill = hud.querySelector('#hud-stamina');
    this.hudVials = hud.querySelector('#hud-vials');
    this.hudStealth = hud.querySelector('#hud-stealth');
    this.hudPrompt = hud.querySelector('#hud-prompt');
    this.hudToast = hud.querySelector('#hud-toast');
    this.hudThroneFill = hud.querySelector('#hud-throne-fill');
    this.hudThroneLabel = hud.querySelector('#hud-throne-label');
    this.hudBanner = hud.querySelector('#hud-banner');

    this.hudPrompt?.addEventListener('click', () => this.handleInteract());
    hud.querySelector('#hud-journal-btn')?.addEventListener('click', () => this.toggleJournal('journal'));
    hud.querySelector('#hud-mute-btn')?.addEventListener('click', () => {
      this.applySettings({ muted: !this.state.data.settings.muted });
    });
    hud.querySelector('#hud-pause-btn')?.addEventListener('click', () => this.togglePause());

    this.syncMobileControls();
  }

  private loop = (now: number): void => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // Gentle orbit camera while on Title screen
    if (this.state.inTitle) {
      const ang = this.elapsed * 0.14;
      this.camera.position.set(Math.sin(ang) * 18, 8.5, 4 + Math.cos(ang) * 18);
      this.camera.lookAt(0, 2.5, -14);
      this.builtRealm?.updaters.forEach((fn) => fn(this.elapsed, dt));
      this.particles?.update(dt, this.elapsed);
      this.pipeline.render(this.scene, this.camera);
      return;
    }

    // Ending "The Return" in-engine cinematic
    if (this.returnAnimTime >= 0 && this.builtRealm?.throne) {
      this.returnAnimTime += dt;
      const tr = this.builtRealm.throne;
      const p = Math.min(1, this.returnAnimTime / 11.5);

      // Fracture & dissolve Bone Throne + Sovereign form -> dawn floods in
      tr.boneThrone.group.visible = this.returnAnimTime < 1.2;
      tr.sovereign.group.visible = this.returnAnimTime < 1.2;
      tr.princess.group.visible = true;
      tr.palace.group.visible = true;

      const dawnColor = new THREE.Color('#14090c').lerp(new THREE.Color('#ebd9c2'), Math.min(1, p * 1.4));
      (this.scene.fog as THREE.FogExp2).color.copy(dawnColor);
      (this.scene.fog as THREE.FogExp2).density = THREE.MathUtils.lerp(0.018, 0.006, Math.min(1, p * 1.3));
      this.ambientLight.color.set('#fff5e0');
      this.ambientLight.intensity = THREE.MathUtils.lerp(0.8, 1.45, Math.min(1, p * 1.4));
      this.sunLight.color.set('#ffe4a8');
      this.sunLight.intensity = THREE.MathUtils.lerp(1.4, 2.6, Math.min(1, p * 1.4));
      (tr.darkBackdrop.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - p * 2.2);

      // Piuu walks peacefully toward the surviving Palace of Piulandia
      const walkT = Math.max(0, Math.min(1, (this.returnAnimTime - 2.0) / 7.5));
      tr.princess.group.position.z = THREE.MathUtils.lerp(-4.5, -34.2, walkT);
      tr.princess.body.position.y = Math.sin(this.elapsed * 5.2) * 0.04;

      // Golden gates swing open, then close behind her
      const gateOpen = walkT > 0.45 && walkT < 0.96 ? Math.min(1, (walkT - 0.45) * 3.5) : walkT >= 0.96 ? Math.max(0, 1 - (walkT - 0.96) * 18) : 0;
      tr.palace.leftGate.rotation.y = -gateOpen * Math.PI * 0.48;
      tr.palace.rightGate.rotation.y = gateOpen * Math.PI * 0.48;

      this.camera.position.set(Math.sin(p * 0.6) * 4.5, 4.4 + p * 2.2, 6 - walkT * 10);
      this.camera.lookAt(0, 3.8, -28);
      this.particles?.update(dt, this.elapsed);
      this.pipeline.render(this.scene, this.camera);

      if (this.returnAnimTime >= 11.5) {
        this.returnAnimTime = -1;
        this.renderEpilogueOverlay();
      }
      return;
    }

    // Active Gameplay Update
    if (!this.state.paused && !this.state.journalOpen && this.builtRealm) {
      let lockTargetPos: THREE.Vector3 | null = null;
      if (this.lockOnEnabled && this.state.data.settings.lockOnAssist) {
        if (this.thronePhase === 3 && this.builtRealm.throne?.curseEntity.visible) {
          lockTargetPos = this.builtRealm.throne.curseEntity.position;
        } else {
          const near = this.enemyManager.findNearestLiving(this.player.pos, 32);
          if (near) lockTargetPos = near.pos;
          else this.lockOnEnabled = false;
        }
      }

      this.player.update(
        dt,
        this.camRig.yaw,
        this.currentRealmConfig.bounds,
        this.builtRealm.circles,
        this.builtRealm.boxes,
        this.elapsed,
        lockTargetPos,
        this.builtRealm.terrain.sampleHeight
      );
      this.camRig.update(this.camera, this.player.pos, dt, this.state.data.settings.reducedMotion);

      const handleDamage = (dmg: number) => {
        if (this.player.takeDamage(dmg)) {
          this.addSafeShake(0.28);
          if (this.state.data.health <= 0) {
            this.state.data.health = this.state.data.maxHealth;
            this.state.data.vials = this.state.data.maxVials;
            this.player.spawnAt(
              this.currentRealmConfig.checkpoint[0],
              this.currentRealmConfig.checkpoint[1],
              this.currentRealmConfig.checkpoint[2]
            );
            this.notify('You fall back to the last safe brazier. Health & Vials restored.');
          }
        }
      };

      const threat = this.enemyManager.update(
        dt,
        this.elapsed,
        this.player.pos,
        this.player.crouching,
        this.camera.position,
        handleDamage,
        !this.state.activeDialogue && !this.state.inCinematic,
        this.builtRealm.terrain.sampleHeight
      );
      this.audio.setCombatHeat(threat);

      // Roaming NPC bots strolling over hills and pausing to advise the player
      this.botManager.update(dt, this.elapsed, this.player.pos, this.builtRealm.terrain.sampleHeight);

      // Telegraphed level-scaled ground curse-eruption hazards that blast real terrain craters!
      const rd = this.currentRealmConfig.difficulty;
      const diffScale =
        this.state.data.settings.difficulty === 'story'
          ? 0.65
          : this.state.data.settings.difficulty === 'hard'
            ? 1.35
            : this.state.data.settings.difficulty === 'nightmare'
              ? 1.75
              : 1.0;
      this.hazardManager.update(
        dt,
        this.state.data.settings.hazardsEnabled &&
          !this.state.data.healedMode &&
          !this.state.activeDialogue &&
          !this.state.inCinematic,
        rd?.hazardInterval ? rd.hazardInterval / (diffScale > 1.2 ? 1.2 : 1) : 0,
        Math.round((rd?.hazardDamage || 0) * diffScale),
        rd?.hazardRadius || 3.5,
        this.currentRealmConfig.theme.accentColor,
        this.player.pos,
        handleDamage,
        (hx, hz, hr) => {
          this.builtRealm?.terrain.deform(hx, hz, hr * 0.9, 0.42, 0.45);
          this.addSafeShake(0.22);
        }
      );

      if (this.hudVials) {
        this.hudVials.textContent = `Vial ${this.state.data.vials}/${this.state.data.maxVials}`;
      }
      if (this.hudStealth) {
        this.hudStealth.textContent = this.player.crouching ? '· STEALTH' : this.lockOnEnabled ? '· LOCKED' : '';
      }

      // Throne Hollow encounter update
      if (this.currentRealmConfig.id === 'throne_hollow' && this.builtRealm.throne) {
        const tr = this.builtRealm.throne;
        tr.sovereign.wings.rotation.y = Math.sin(this.elapsed * 1.4) * 0.1;
        tr.boneThrone.fractureCrystal.rotation.y = this.elapsed * 1.5;

        if (this.thronePhase === 1 && this.enemyManager.aliveCount() === 0) {
          this.advanceThronePhase();
        }
        if (this.thronePhase === 2) {
          this.throneWaveTimer += dt;
          if (this.throneWaveTimer > 9 && this.enemyManager.aliveCount() < 2) {
            this.throneWaveTimer = 0;
            this.enemyManager.spawn('curse_thrall', Math.random() > 0.5 ? -9 : 9, 4);
          }
        }
        if (this.thronePhase === 3 && tr.curseEntity.visible) {
          tr.curseEntity.rotation.y = this.elapsed * 1.6;
          tr.curseEntity.position.x = Math.sin(this.elapsed * 0.9) * 5.2;
          tr.curseEntity.position.z = -2 + Math.cos(this.elapsed * 0.7) * 3.5;
          tr.curseEntity.position.y = 3.2 + Math.sin(this.elapsed * 2.2) * 0.6;
        }
      }

      // Find nearest interactable
      let best: Interactable | null = null;
      let bestDist = Infinity;
      for (const inter of this.builtRealm.interactables) {
        if (!inter.active) continue;
        const dist = Math.hypot(inter.position.x - this.player.pos.x, inter.position.z - this.player.pos.z);
        if (dist <= inter.radius && dist < bestDist) {
          bestDist = dist;
          best = inter;
        }
      }
      this.nearestInteract = best;

      // Update guiding lantern wisp
      const target = this.builtRealm.guideTarget();
      if (target) {
        const dir = target.clone().sub(this.player.pos);
        dir.y = 0;
        const len = dir.length();
        if (len > 2.5) {
          dir.normalize();
          this.guideWisp.visible = true;
          this.guideWisp.position.set(
            this.player.pos.x + dir.x * 2.6,
            1.75 + Math.sin(this.elapsed * 3.5) * 0.16,
            this.player.pos.z + dir.z * 2.6
          );
          this.guideWisp.rotation.y = this.elapsed * 2.1;
        } else {
          this.guideWisp.visible = false;
        }
      } else {
        this.guideWisp.visible = false;
      }

      this.builtRealm.updaters.forEach((fn) => fn(this.elapsed, dt));
      this.particles?.update(dt, this.elapsed);
    }

    // Update lightweight HUD bars & prompts
    if (this.hudHpFill) this.hudHpFill.style.width = `${(this.state.data.health / this.state.data.maxHealth) * 100}%`;
    if (this.hudStaminaFill) this.hudStaminaFill.style.width = `${(this.state.stamina / this.state.maxStamina) * 100}%`;
    if (this.hudPrompt) {
      if (this.nearestInteract && !this.state.activeDialogue && !this.state.journalOpen && !this.state.paused) {
        this.hudPrompt.style.display = 'block';
        this.hudPrompt.innerHTML = `<span class="interact-key">E</span>${this.nearestInteract.verb} ${this.nearestInteract.label}`;
      } else {
        this.hudPrompt.style.display = 'none';
      }
    }
    if (this.hudThroneLabel && this.hudThroneFill) {
      const labels: Record<number, string> = {
        1: 'Phase I — Defend the Sanctum',
        2: `Phase II — Channel Memory Anchors (${this.anchorsLitCount}/4)`,
        3: 'Phase III — Break the Curse Entity',
        4: 'Phase IV — Shatter the Fracture Crystal',
      };
      this.hudThroneLabel.textContent = labels[this.thronePhase] || '';
      const pct =
        this.thronePhase === 2
          ? ((4 - this.anchorsLitCount) / 4) * 100
          : this.thronePhase === 3
            ? (this.curseHp / this.curseMaxHp) * 100
            : 100;
      this.hudThroneFill.style.width = `${Math.max(0, pct)}%`;
    }
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer === 0 && this.hudToast) this.hudToast.style.display = 'none';
    }
    if (this.bannerInfo) {
      this.bannerInfo.timer -= dt;
      if (this.bannerInfo.timer <= 0) {
        this.bannerInfo = null;
        if (this.hudBanner) this.hudBanner.style.display = 'none';
      }
    }

    this.pipeline.render(this.scene, this.camera);
  };
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    new PiukistanGame();
  } catch (err) {
    console.error('Piukistan failed to start:', err);
    const layer = document.getElementById('ui-layer');
    if (layer) {
      layer.innerHTML = `
        <div class="loading-screen" role="alert">
          <div class="loading-title">PIUKISTAN</div>
          <div class="loading-sub">The 3D experience could not start in this browser. Please enable WebGL and reload the page.</div>
        </div>`;
    }
  }
});
