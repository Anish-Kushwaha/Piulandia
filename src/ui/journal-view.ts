import type { GameSettings, ItemDef, MemoryCategory, MemoryDef, RealmConfig } from '../core/types';
import type { GameState } from '../core/game-state';
import memoriesData from '../../data/memories.json';
import itemsData from '../../data/items.json';
import realmsData from '../../data/realms.json';
import creditsData from '../../data/credits.json';
import { ICONS } from './icons';

const MEMORIES = memoriesData.memories as MemoryDef[];
const ITEMS = itemsData.items as ItemDef[];
const REALMS = realmsData.realms as RealmConfig[];
const CATEGORIES: MemoryCategory[] = [
  'Childhood',
  'Piulandia',
  'The Disaster',
  'The Curse',
  'Transformation',
  'Piukistan',
  'The Truth',
];

import { ASSET_SLOTS, type AssetSlotId, type AssetSwapManager } from '../world/asset-swap';

export interface JournalCallbacks {
  onClose: () => void;
  onTravel: (realmId: RealmConfig['id']) => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  assetSwap?: AssetSwapManager;
  onAssetChanged?: (slot: AssetSlotId, msg: string) => void;
}

export function renderJournalModal(
  container: HTMLElement,
  state: GameState,
  activeTab: 'journal' | 'memories' | 'relics' | 'map' | 'assets' | 'settings' | 'credits',
  cb: JournalCallbacks
): void {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const book = document.createElement('div');
  book.className = 'journal-book';

  const header = document.createElement('div');
  header.className = 'journal-header';
  header.innerHTML = `<div class="journal-title">Field Journal &amp; Memory Archive</div>`;
  const closeBtn = document.createElement('button');
  closeBtn.className = 'tab-btn active';
  closeBtn.textContent = 'Close';
  closeBtn.onclick = cb.onClose;
  header.appendChild(closeBtn);

  const tabs = document.createElement('div');
  tabs.className = 'journal-tabs';
  const tabDefs: Array<[typeof activeTab, string]> = [
    ['journal', 'Chronicle'],
    ['memories', `Memories (${state.data.memories.length}/${MEMORIES.length})`],
    ['relics', `Relics (${state.data.seals.length}/7)`],
    ['map', 'Realm Map'],
    ['assets', 'Asset Swap'],
    ['settings', 'Settings'],
    ['credits', 'Credits'],
  ];

  const body = document.createElement('div');
  body.className = 'journal-body';

  const paintTab = (tab: typeof activeTab) => {
    tabs.querySelectorAll('button').forEach((b, i) => {
      b.classList.toggle('active', tabDefs[i][0] === tab);
    });
    body.innerHTML = '';

    if (tab === 'journal') {
      const mythRevised = state.data.memories.includes('mem_smiling_children');
      const entries = [
        {
          meta: 'Objective',
          title: state.data.healedMode
            ? 'Piukistan Healed — Optional Exploration'
            : state.data.objective === 'FREE_PIUU'
              ? 'FREE PIUU'
              : 'FIND PIUU',
          text: state.data.healedMode
            ? 'The Bone Throne lies shattered. Piuu has returned to the Palace of Piulandia. You may freely revisit any healed realm.'
            : state.data.objective === 'FREE_PIUU'
              ? 'Piuu was never a demon. Enter Throne Hollow, shatter the bindings upon the Bone Throne, and bring her home.'
              : 'Cross the cursed realms of Piukistan, uncover contradictory records, and restore the seven seals.',
          struck: false,
        },
        {
          meta: 'Early Hypothesis — Last Road',
          title: 'The Demon Sovereign',
          text: 'Outer-world records swear Piuu is the ultimate evil who chose to sit upon the Bone Throne.',
          struck: mythRevised,
        },
        ...(mythRevised
          ? [
              {
                meta: 'Revised Entry',
                title: 'A Contradiction in Stone',
                text: 'A golden vision showed young Piuu smiling beside ordinary children. The legend is hiding what came before the throne.',
                struck: false,
              },
            ]
          : []),
        ...(state.data.memories.includes('mem_name_piulandia')
          ? [
              {
                meta: 'Hollow Marsh Discovery',
                title: 'Her Kingdom: Piulandia',
                text: 'Piuu was not born in Piukistan. She was the beloved Princess of Piulandia.',
                struck: false,
              },
            ]
          : []),
        ...(state.data.memories.includes('mem_begging_for_help')
          ? [
              {
                meta: 'Veil of Sorrows Discovery',
                title: 'The Imposed Crown',
                text: 'The curse overwhelmed her as she tried to save her people. She begged not to become the Sovereign.',
                struck: false,
              },
            ]
          : []),
        ...(state.data.memories.includes('mem_throne_anchor')
          ? [
              {
                meta: 'Bone Orchard Discovery',
                title: 'The Lock Beneath the Throne',
                text: 'Her imprisonment was rewritten as sovereignty. Breaking the Bone Throne bindings is the only way to free her.',
                struck: false,
              },
            ]
          : []),
      ];

      entries.forEach((e) => {
        const card = document.createElement('div');
        card.className = 'entry-card';
        card.innerHTML = `<div class="entry-meta">${e.meta}</div>
          <div class="entry-title">${e.title}</div>
          <div class="entry-text ${e.struck ? 'struck' : ''}">${e.text}</div>`;
        body.appendChild(card);
      });
    } else if (tab === 'memories') {
      CATEGORIES.forEach((cat) => {
        const list = MEMORIES.filter((m) => m.category === cat);
        if (!list.length) return;
        const h = document.createElement('h3');
        h.style.fontFamily = 'var(--font-display)';
        h.style.margin = '0.9rem 0 0.45rem';
        h.style.color = '#4a341b';
        h.textContent = cat;
        body.appendChild(h);

        list.forEach((m) => {
          const unlocked = state.data.memories.includes(m.id) || state.data.healedMode;
          const card = document.createElement('div');
          card.className = `entry-card ${unlocked ? '' : 'locked'}`;
          card.innerHTML = `<div class="entry-meta">${cat}</div>
            <div class="entry-title">${unlocked ? m.title : 'Unrecovered Memory'}</div>
            <div class="entry-text">${unlocked ? m.excerpt : 'Explore deeper to uncover this fragment.'}</div>`;
          body.appendChild(card);
        });
      });
    } else if (tab === 'relics') {
      const grid = document.createElement('div');
      grid.className = 'items-grid';
      ITEMS.forEach((item) => {
        const owned =
          state.data.items.includes(item.id) ||
          state.data.seals.includes(item.id) ||
          (state.data.healedMode && item.kind === 'seal');
        const card = document.createElement('div');
        card.className = `entry-card ${owned ? '' : 'locked'}`;
        card.innerHTML = `<div class="entry-meta">${item.kind === 'seal' ? 'Restoration Seal' : 'Story Artifact'}</div>
          <div class="entry-title" style="display:flex;align-items:center;gap:0.35rem;">
            <span style="color:${owned ? item.color : '#8a8275'}">${ICONS.seal}</span>
            ${owned ? item.name : 'Undiscovered'}
          </div>
          <div class="entry-text">${owned ? item.description : 'Hidden within the realms of Piukistan.'}</div>`;
        grid.appendChild(card);
      });
      body.appendChild(grid);
    } else if (tab === 'map') {
      const info = document.createElement('p');
      info.style.marginBottom = '0.75rem';
      info.style.fontSize = '0.92rem';
      info.textContent = 'Select any unlocked realm to travel immediately.';
      body.appendChild(info);

      const map = document.createElement('div');
      map.className = 'map-canvas';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 100 100');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;';
      for (let i = 0; i < REALMS.length - 1; i++) {
        const a = REALMS[i];
        const b = REALMS[i + 1];
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', String(a.mapPos[0]));
        line.setAttribute('y1', String(a.mapPos[1]));
        line.setAttribute('x2', String(b.mapPos[0]));
        line.setAttribute('y2', String(b.mapPos[1]));
        line.setAttribute('stroke', '#7a5c32');
        line.setAttribute('stroke-width', '0.4');
        line.setAttribute('stroke-dasharray', '1.6 1.2');
        svg.appendChild(line);
      }
      map.appendChild(svg);

      REALMS.forEach((r) => {
        const unlocked = state.data.unlockedRealms.includes(r.id) || state.data.healedMode;
        const btn = document.createElement('button');
        btn.className = `map-node ${r.id === state.data.currentRealm ? 'current' : ''} ${unlocked ? '' : 'locked'}`;
        btn.style.left = `${r.mapPos[0]}%`;
        btn.style.top = `${r.mapPos[1]}%`;
        btn.textContent = `L${r.index}: ${r.name}`;
        btn.title = `Level ${r.index} (${r.difficulty?.tier || 'Standard'})`;
        btn.disabled = !unlocked;
        if (unlocked) {
          btn.onclick = () => {
            cb.onClose();
            cb.onTravel(r.id);
          };
        }
        map.appendChild(btn);
      });
      body.appendChild(map);
    } else if (tab === 'assets') {
      const intro = document.createElement('p');
      intro.style.marginBottom = '0.9rem';
      intro.style.fontSize = '0.92rem';
      intro.textContent =
        'Hot-swap any 3D world slot with your own .glb / .gltf model (e.g. Quaternius, Kenney, Mixamo, or Blender). Scale and ground alignment are normalized automatically.';
      body.appendChild(intro);

      ASSET_SLOTS.forEach((slot) => {
        const customName = cb.assetSwap?.getCustomName(slot.id);
        const card = document.createElement('div');
        card.className = 'entry-card';
        card.style.display = 'flex';
        card.style.justifyContent = 'space-between';
        card.style.alignItems = 'center';
        card.style.gap = '0.75rem';
        card.style.flexWrap = 'wrap';

        const left = document.createElement('div');
        left.innerHTML = `<div class="entry-meta">${slot.category} &middot; Target Height ${slot.targetHeight}m</div>
          <div class="entry-title">${slot.label}</div>
          <div class="entry-text">${
            customName
              ? `Active Custom GLB: <strong>${customName}</strong>`
              : `Active: Built-in Realistic PBR (${slot.defaultSource.replace('procedural://', '')})`
          }</div>`;

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '0.45rem';
        actions.style.alignItems = 'center';

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.glb,.gltf';
        fileInput.style.display = 'none';
        fileInput.onchange = async () => {
          const f = fileInput.files?.[0];
          if (!f || !cb.assetSwap) return;
          const res = await cb.assetSwap.swapFromFile(slot.id, f);
          if (res.ok) {
            cb.onAssetChanged?.(slot.id, `Swapped "${slot.label}" with ${f.name}`);
            paintTab('assets');
          } else {
            cb.onAssetChanged?.(slot.id, `Swap failed: ${res.error}`);
          }
        };

        const uploadBtn = document.createElement('button');
        uploadBtn.className = 'tab-btn active';
        uploadBtn.textContent = 'Swap .GLB';
        uploadBtn.onclick = () => fileInput.click();
        actions.append(fileInput, uploadBtn);

        if (customName && cb.assetSwap) {
          const resetBtn = document.createElement('button');
          resetBtn.className = 'tab-btn';
          resetBtn.style.borderColor = '#8c6a38';
          resetBtn.textContent = 'Reset';
          resetBtn.onclick = () => {
            cb.assetSwap?.clearSlot(slot.id);
            cb.onAssetChanged?.(slot.id, `Restored built-in "${slot.label}".`);
            paintTab('assets');
          };
          actions.appendChild(resetBtn);
        }

        card.append(left, actions);
        body.appendChild(card);
      });
    } else if (tab === 'settings') {
      const s = state.data.settings;
      const addSelect = (label: string, options: string[], val: string, onChange: (v: string) => void) => {
        const row = document.createElement('div');
        row.className = 'setting-row';
        row.innerHTML = `<span>${label}</span>`;
        const sel = document.createElement('select');
        sel.style.cssText = 'padding:0.25rem 0.45rem;border:1px solid #7c5c2e;background:#f5ebd6;color:#1f160d;';
        options.forEach((opt) => {
          const o = document.createElement('option');
          o.value = opt;
          o.textContent = opt.toUpperCase();
          o.selected = opt === val;
          sel.appendChild(o);
        });
        sel.onchange = () => onChange(sel.value);
        row.appendChild(sel);
        body.appendChild(row);
      };
      const addSlider = (label: string, min: number, max: number, step: number, val: number, onChange: (v: number) => void) => {
        const row = document.createElement('div');
        row.className = 'setting-row';
        row.innerHTML = `<span>${label}</span>`;
        const inp = document.createElement('input');
        inp.type = 'range';
        inp.min = String(min);
        inp.max = String(max);
        inp.step = String(step);
        inp.value = String(val);
        inp.oninput = () => onChange(parseFloat(inp.value));
        row.appendChild(inp);
        body.appendChild(row);
      };
      const addCheck = (label: string, val: boolean, onChange: (v: boolean) => void) => {
        const row = document.createElement('div');
        row.className = 'setting-row';
        row.innerHTML = `<span>${label}</span>`;
        const inp = document.createElement('input');
        inp.type = 'checkbox';
        inp.checked = val;
        inp.onchange = () => onChange(inp.checked);
        row.appendChild(inp);
        body.appendChild(row);
      };

      addSelect('Difficulty / Toughness', ['story', 'normal', 'hard', 'nightmare'], s.difficulty, (v) =>
        cb.onUpdateSettings({ difficulty: v as GameSettings['difficulty'] })
      );
      addSelect('Graphics Quality', ['low', 'medium', 'high', 'ultra'], s.quality, (v) =>
        cb.onUpdateSettings({ quality: v as GameSettings['quality'] })
      );
      addSelect('Font Scale (Readability)', ['normal', 'large', 'xlarge'], s.fontScale, (v) =>
        cb.onUpdateSettings({ fontScale: v as GameSettings['fontScale'] })
      );
      addSelect('Keybind Preset', ['standard', 'arrows'], s.keybindPreset, (v) =>
        cb.onUpdateSettings({ keybindPreset: v as GameSettings['keybindPreset'] })
      );
      addSelect('Touch Controls', ['auto', 'always', 'off'], s.touchMode, (v) =>
        cb.onUpdateSettings({ touchMode: v as GameSettings['touchMode'] })
      );
      addSlider('Master Volume', 0, 1, 0.05, s.masterVolume, (v) => cb.onUpdateSettings({ masterVolume: v }));
      addSlider('Music Volume', 0, 1, 0.05, s.musicVolume, (v) => cb.onUpdateSettings({ musicVolume: v }));
      addSlider('SFX Volume', 0, 1, 0.05, s.sfxVolume, (v) => cb.onUpdateSettings({ sfxVolume: v }));
      addSlider('Camera Sensitivity', 0.4, 2.0, 0.1, s.cameraSensitivity, (v) => cb.onUpdateSettings({ cameraSensitivity: v }));
      addSlider('Brightness / Gamma', 0.2, 1.0, 0.05, s.brightness, (v) => cb.onUpdateSettings({ brightness: v }));
      addCheck('Realm Ground Hazards', s.hazardsEnabled, (v) => cb.onUpdateSettings({ hazardsEnabled: v }));
      addCheck('Lock-On Assist', s.lockOnAssist, (v) => cb.onUpdateSettings({ lockOnAssist: v }));
      addCheck('Camera Screen Shake', s.screenShake, (v) => cb.onUpdateSettings({ screenShake: v }));
      addCheck('High-Contrast HUD', s.highContrast, (v) => cb.onUpdateSettings({ highContrast: v }));
      addCheck('Combat Assist (Lower Damage)', s.combatAssist, (v) => cb.onUpdateSettings({ combatAssist: v }));
      addCheck('Subtitles', s.subtitles, (v) => cb.onUpdateSettings({ subtitles: v }));
      addCheck('Reduced Motion', s.reducedMotion, (v) => cb.onUpdateSettings({ reducedMotion: v }));
      addCheck('Invert Camera Y', s.invertY, (v) => cb.onUpdateSettings({ invertY: v }));
      addCheck('Mute Audio', s.muted, (v) => cb.onUpdateSettings({ muted: v }));
    } else if (tab === 'credits') {
      creditsData.assets.forEach((a) => {
        const card = document.createElement('div');
        card.className = 'entry-card';
        card.innerHTML = `<div class="entry-meta">${a.category} — ${a.license}</div>
          <div class="entry-title">${a.source}</div>
          <div class="entry-text">${a.notes}</div>`;
        body.appendChild(card);
      });
      const note = document.createElement('p');
      note.style.marginTop = '1rem';
      note.style.fontSize = '0.88rem';
      note.textContent = 'PIUKISTAN: THE TRUTH OF PIUU — Built with Three.js (MIT), Vite, and TypeScript. Zero external runtime assets required.';
      body.appendChild(note);
    }
  };

  tabDefs.forEach(([key, label]) => {
    const b = document.createElement('button');
    b.className = 'tab-btn';
    b.textContent = label;
    b.onclick = () => paintTab(key);
    tabs.appendChild(b);
  });

  book.append(header, tabs, body);
  backdrop.appendChild(book);
  backdrop.onclick = (e) => {
    if (e.target === backdrop) cb.onClose();
  };
  container.appendChild(backdrop);
  paintTab(activeTab);
}
