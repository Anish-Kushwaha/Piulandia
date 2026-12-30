import type { RealmConfig, RealmId } from '../core/types';
import realmsData from '../../data/realms.json';
import { ICONS } from './icons';

const REALMS = realmsData.realms as RealmConfig[];

export interface SiteCallbacks {
  hasSave: boolean;
  onPlay: (isNew: boolean) => void;
  onPreviewRealm: (realmId: RealmId) => void;
  onOpenMemories: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
}

export function renderCompanionWebsite(container: HTMLElement, cb: SiteCallbacks): void {
  const site = document.createElement('div');
  site.className = 'site-shell';

  site.innerHTML = `
    <header class="site-nav">
      <div class="site-brand">
        <span class="site-brand-icon">${ICONS.crest}</span>
        <span class="site-brand-text">PIUKISTAN</span>
      </div>
      <nav class="site-links" aria-label="Primary">
        <a href="#sec-story">The Story</a>
        <a href="#sec-realms">The Realms</a>
        <a href="#sec-controls">Controls</a>
        <button id="nav-memories" class="site-link-btn">Archive</button>
        <button id="nav-settings" class="site-link-btn">Settings</button>
        <button id="nav-play" class="site-cta-sm">${cb.hasSave ? 'Continue' : 'Play Now'}</button>
      </nav>
    </header>

    <section class="site-hero">
      <div class="site-hero-inner">
        <div class="title-crest">${ICONS.crest}</div>
        <h1 class="title-heading">PIUKISTAN</h1>
        <div class="title-sub">The Truth of Piuu</div>
        <p class="site-tagline">
          Cross eight cursed realms in a photorealistic 3D mystery adventure.
          They called her the Demon Sovereign—uncover what was buried beneath the legend.
        </p>
        <div class="site-hero-actions">
          <button id="hero-primary" class="menu-btn primary">${cb.hasSave ? 'Continue Journey' : 'Play 3D Game'}</button>
          ${cb.hasSave ? `<button id="hero-new" class="menu-btn">New Journey</button>` : ''}
          <a href="#sec-realms" class="menu-btn site-ghost-link">Preview 8 Realms</a>
        </div>
        <div class="site-scroll-hint">Scroll to explore the world</div>
      </div>
    </section>

    <section id="sec-story" class="site-section">
      <div class="site-section-inner">
        <div class="site-kicker">Official Web Game &amp; Chronicle</div>
        <h2 class="site-h2">Beyond the Outer Boundary</h2>
        <p class="site-lead">
          Throughout the cosmos, surviving records warn never to enter Piukistan.
          Every legend points to one figure upon the Bone Throne: <strong>Piuu</strong>.
          Yet the deeper you travel, the more the records contradict each other—revealing
          echoes of ordinary families, whispered pleas, and a forgotten kingdom named
          <strong>Piulandia</strong>.
        </p>
        <div class="site-pillars">
          <div class="site-pillar">
            <h3>Find Piuu</h3>
            <p>Traverse wet gothic flagstones, ash-choked villages, marshland reflections, and moonlit forests.</p>
          </div>
          <div class="site-pillar">
            <h3>Reconstruct Truth</h3>
            <p>Recover 15 memory fragments across 7 categories inside a living, self-revising antique field journal.</p>
          </div>
          <div class="site-pillar">
            <h3>Break the Throne</h3>
            <p>Gather the seven Restoration Seals and confront the four-phase Release Ritual in Throne Hollow.</p>
          </div>
        </div>
      </div>
    </section>

    <section id="sec-realms" class="site-section">
      <div class="site-section-inner">
        <div class="site-kicker">Interactive Live 3D Preview</div>
        <h2 class="site-h2">Eight Realms of Piukistan</h2>
        <p class="site-lead">Select any realm below to shift the live 3D world behind this page in real time.</p>
        <div class="site-realm-grid">
          ${REALMS.map(
            (r) => `
            <button class="realm-card" data-realm="${r.id}" style="--accent:${r.theme.accentColor}">
              <span class="realm-card-roman">Level ${r.index} &middot; ${r.difficulty?.tier || 'Standard'}</span>
              <span class="realm-card-name">${r.name}</span>
              <span class="realm-card-sub">${r.subtitle}</span>
            </button>`
          ).join('')}
        </div>
      </div>
    </section>

    <section id="sec-controls" class="site-section">
      <div class="site-section-inner">
        <div class="site-kicker">Desktop &amp; Mobile Ready</div>
        <h2 class="site-h2">Controls &amp; Graphics</h2>
        <div class="site-controls-grid">
          <div class="site-pillar">
            <h3>Desktop</h3>
            <ul class="site-list">
              <li><strong>WASD / Arrows</strong> — Move &amp; Strafe</li>
              <li><strong>Mouse Drag / Wheel</strong> — Look &amp; Zoom</li>
              <li><strong>F / Click &middot; R</strong> — Light / Heavy Strike</li>
              <li><strong>C / Alt &middot; Q</strong> — Dodge Roll &amp; Guard</li>
              <li><strong>V &middot; E &middot; J</strong> — Relic Pulse, Interact &amp; Journal</li>
            </ul>
          </div>
          <div class="site-pillar">
            <h3>Real-Time 3D Engine</h3>
            <ul class="site-list">
              <li><strong>HDR IBL Reflections</strong> — PMREM room environment</li>
              <li><strong>Normal-Mapped PBR</strong> — 512px Sobel maps &amp; wet stone</li>
              <li><strong>Selective Bloom</strong> — Soft cinematic glow on fire &amp; runes</li>
              <li><strong>Touch Controls</strong> — Virtual joystick &amp; look zone</li>
              <li><strong>Self-Contained</strong> — Zero external runtime downloads</li>
            </ul>
          </div>
        </div>
        <div class="site-bottom-cta">
          <button id="bottom-play" class="menu-btn primary">${cb.hasSave ? 'Resume Your Journey' : 'Enter Piukistan'}</button>
          <button id="bottom-credits" class="menu-btn">Credits &amp; Licenses</button>
        </div>
      </div>
    </section>

    <footer class="site-footer">
      <span>PIUKISTAN: The Truth of Piuu</span>
      <span>Anish-Kushwaha &middot; Piulandia</span>
    </footer>
  `;

  container.appendChild(site);

  site.querySelector('#nav-play')?.addEventListener('click', () => cb.onPlay(!cb.hasSave));
  site.querySelector('#hero-primary')?.addEventListener('click', () => cb.onPlay(!cb.hasSave));
  site.querySelector('#hero-new')?.addEventListener('click', () => cb.onPlay(true));
  site.querySelector('#bottom-play')?.addEventListener('click', () => cb.onPlay(!cb.hasSave));
  site.querySelector('#nav-memories')?.addEventListener('click', cb.onOpenMemories);
  site.querySelector('#nav-settings')?.addEventListener('click', cb.onOpenSettings);
  site.querySelector('#bottom-credits')?.addEventListener('click', cb.onOpenCredits);

  site.querySelectorAll<HTMLButtonElement>('.realm-card').forEach((card) => {
    card.addEventListener('click', () => {
      const rId = card.dataset.realm as RealmId | undefined;
      if (!rId) return;
      site.querySelectorAll('.realm-card').forEach((c) => c.classList.remove('active'));
      card.classList.add('active');
      cb.onPreviewRealm(rId);
      site.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Smooth scroll inside the site shell for hash links
  site.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const targetId = a.getAttribute('href')?.slice(1);
      if (!targetId) return;
      const el = site.querySelector(`#${targetId}`);
      if (el) {
        e.preventDefault();
        el.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });
}
