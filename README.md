# PIUKISTAN: The Truth of Piuu

A story-first, self-contained **3D dark-fantasy mystery adventure** built with **Three.js**, **TypeScript**, and **Vite** for desktop and mobile browsers.

## Canon
- **Piuu** is the central character and the same individual in all forms.
- **Piulandia** is her original kingdom *(never her personal name)*.
- **Piukistan** is the cursed realm she became sovereign of after the curse.
- Objective progression: **`FIND PIUU`** → **`FREE PIUU`** → **Healed Piukistan** (optional post-credit exploration).

## Eight Hand-Authored 3D Realms
1. **The Last Road** — Threshold ruins, Shadow Spirits, Waystone Braziers puzzle, *Seal of Memory*.
2. **Ashfall Wastes** — Ruined civilization, Ancient Mural, Civilization Plinths puzzle, *Seal of Compassion*.
3. **Hollow Marsh** — Reflective black water, the Ferryman, True Memory Beacons sequence, *Seal of Kingdom*.
4. **Bramblewood** — Twisted violet canopy, Bramble Coven Elder, Ritual Circle sequence, *Seal of Courage*.
5. **Veil of Sorrows** — Surreal floating monochrome ruins, Fractured Memories puzzle, *Seal of Identity*.
6. **Bone Orchard** — Skeletal archive, Voice-Bearing Bones timeline puzzle, *Seal of Truth*.
7. **Forgotten Piulandia** — Preserved golden palace gardens, Memory Walk sequence, *Seal of Freedom*.
8. **Throne Hollow** — Underground cathedral of the Bone Throne, **4-phase Release Ritual encounter**, **The Return** ending cinematic, and **Healed Piukistan** exploration mode.

## Controls
- **Desktop**: `WASD` / Arrows move · Mouse drag (or pointer lock) look · `Shift` sprint · `Space` jump · `F` / Click strike · `R` heavy strike · `Q` guard · `C` dodge · `V` Relic Pulse · `E` interact · `J` / `Tab` Field Journal · `M` Realm Map · `Esc` / `P` pause.
- **Mobile**: Virtual left joystick, right look touch zone, and large readable buttons for `STRIKE`, `DODGE`, `USE`, and `PULSE`.

## Local Development & Build
```bash
npm install
npm run validate
npm run build
npm run dev
```

## GitHub Pages Deployment
Built with `base: './'` so it serves cleanly from any subpath. A GitHub Actions workflow in `.github/workflows/deploy.yml` automatically validates, builds, and deploys `dist/` to GitHub Pages on push to `main`.

## Credits & Zero External Dependencies
All 3D hero models, environments, PBR canvas textures, SVG crests, and Web Audio API soundscapes are original procedural works authored in-repo. See `data/credits.json` and `docs/ASSET_LICENSES.md`.
