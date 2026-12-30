import * as THREE from 'three';

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface PBRSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export class TextureLibrary {
  private cache = new Map<string, PBRSet>();
  private singleCache = new Map<string, THREE.CanvasTexture>();

  getStone(key: string, baseHex: string, mortarHex: string, repeatX = 4, repeatY = 4): PBRSet {
    const id = `stone:${key}:${baseHex}:${repeatX}:${repeatY}`;
    const existing = this.cache.get(id);
    if (existing) return existing;

    const size = 256;
    const rand = makeSeededRandom(101 + key.length * 37);
    const [cMap, ctx] = createCanvas(size);
    const [cBump, bctx] = createCanvas(size);
    const [cRough, rctx] = createCanvas(size);

    ctx.fillStyle = mortarHex;
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#303030';
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#d8d8d8';
    rctx.fillRect(0, 0, size, size);

    const base = new THREE.Color(baseHex);
    const rows = 6;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 4;
      const offset = (r % 2) * (size / cols) * 0.5;
      for (let c = -1; c <= cols; c++) {
        const w = size / cols - 4;
        const h = rowH - 4;
        const x = c * (size / cols) + offset + 2;
        const y = r * rowH + 2;
        const shade = 0.84 + rand() * 0.3;
        const col = base.clone().multiplyScalar(shade);
        ctx.fillStyle = `#${col.getHexString()}`;
        ctx.fillRect(x, y, w, h);

        // Subtle weathering grain
        for (let i = 0; i < 16; i++) {
          const gx = x + rand() * w;
          const gy = y + rand() * h;
          const gs = 1 + rand() * 5;
          ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
          ctx.fillRect(gx, gy, gs, gs);
        }

        const bv = Math.floor(155 + rand() * 75);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(x, y, w, h);

        const rv = Math.floor(145 + rand() * 65);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(x, y, w, h);
      }
    }

    const set: PBRSet = {
      map: finalizeTexture(cMap, repeatX, repeatY, true),
      bumpMap: finalizeTexture(cBump, repeatX, repeatY, false),
      roughnessMap: finalizeTexture(cRough, repeatX, repeatY, false),
    };
    this.cache.set(id, set);
    return set;
  }

  getGround(key: string, baseHex: string, tintHex: string, repeatX = 12, repeatY = 12): PBRSet {
    const id = `ground:${key}:${baseHex}:${tintHex}:${repeatX}:${repeatY}`;
    const existing = this.cache.get(id);
    if (existing) return existing;

    const size = 256;
    const rand = makeSeededRandom(313 + key.length * 19);
    const [cMap, ctx] = createCanvas(size);
    const [cBump, bctx] = createCanvas(size);
    const [cRough, rctx] = createCanvas(size);

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#c8c8c8';
    rctx.fillRect(0, 0, size, size);

    const base = new THREE.Color(baseHex);
    const tint = new THREE.Color(tintHex);

    for (let i = 0; i < 520; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rad = 8 + rand() * 26;
      const mix = base.clone().lerp(tint, rand() * 0.45).multiplyScalar(0.84 + rand() * 0.28);
      const rg = ctx.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0, `rgba(${Math.floor(mix.r * 255)},${Math.floor(mix.g * 255)},${Math.floor(mix.b * 255)},0.22)`);
      rg.addColorStop(1, `rgba(${Math.floor(mix.r * 255)},${Math.floor(mix.g * 255)},${Math.floor(mix.b * 255)},0)`);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();

      const bv = Math.floor(105 + rand() * 80);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.globalAlpha = 0.18;
      bctx.beginPath();
      bctx.arc(x, y, rad * 0.55, 0, Math.PI * 2);
      bctx.fill();

      const rv = Math.floor(175 + rand() * 65);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.globalAlpha = 0.22;
      rctx.fillRect(x, y, rad * 0.6, rad * 0.6);
    }
    ctx.globalAlpha = 1;
    bctx.globalAlpha = 1;
    rctx.globalAlpha = 1;

    // Fine pebble / crack speckles
    for (let i = 0; i < 240; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y, 2, 2);
    }

    const set: PBRSet = {
      map: finalizeTexture(cMap, repeatX, repeatY, true),
      bumpMap: finalizeTexture(cBump, repeatX, repeatY, false),
      roughnessMap: finalizeTexture(cRough, repeatX, repeatY, false),
    };
    this.cache.set(id, set);
    return set;
  }

  getWood(baseHex = '#4a3a2d', repeatX = 2, repeatY = 2): PBRSet {
    const id = `wood:${baseHex}:${repeatX}:${repeatY}`;
    const existing = this.cache.get(id);
    if (existing) return existing;

    const size = 128;
    const rand = makeSeededRandom(551);
    const [cMap, ctx] = createCanvas(size);
    const [cBump, bctx] = createCanvas(size);
    const [cRough, rctx] = createCanvas(size);

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#888888';
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#cfcfcf';
    rctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 2) {
      const shade = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.14)';
      ctx.fillStyle = shade;
      ctx.fillRect(0, y, size, 1 + (rand() > 0.6 ? 1 : 0));
      const bv = Math.floor(110 + rand() * 70);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(0, y, size, 2);
    }

    const set: PBRSet = {
      map: finalizeTexture(cMap, repeatX, repeatY, true),
      bumpMap: finalizeTexture(cBump, repeatX, repeatY, false),
      roughnessMap: finalizeTexture(cRough, repeatX, repeatY, false),
    };
    this.cache.set(id, set);
    return set;
  }

  getGlowSprite(hexColor: string): THREE.CanvasTexture {
    const id = `glow:${hexColor}`;
    const existing = this.singleCache.get(id);
    if (existing) return existing;

    const size = 64;
    const [c, ctx] = createCanvas(size);
    const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, hexColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.singleCache.set(id, tex);
    return tex;
  }

  getMuralTexture(): THREE.CanvasTexture {
    const id = 'mural:piuu_princess';
    const existing = this.singleCache.get(id);
    if (existing) return existing;

    const [c, ctx] = createCanvas(512);
    // Warm faded fresco stone
    ctx.fillStyle = '#4e463e';
    ctx.fillRect(0, 0, 512, 512);
    const grad = ctx.createRadialGradient(256, 200, 30, 256, 256, 270);
    grad.addColorStop(0, '#a68b67');
    grad.addColorStop(0.65, '#6a5b4d');
    grad.addColorStop(1, '#3b342f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Ornate golden arch
    ctx.strokeStyle = '#d9b570';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(256, 240, 175, Math.PI, 0, false);
    ctx.lineTo(431, 445);
    ctx.lineTo(81, 445);
    ctx.closePath();
    ctx.stroke();

    // Soft halo behind young Piuu
    const halo = ctx.createRadialGradient(256, 172, 10, 256, 172, 72);
    halo.addColorStop(0, 'rgba(255,232,168,0.85)');
    halo.addColorStop(1, 'rgba(255,232,168,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(256, 172, 72, 0, Math.PI * 2);
    ctx.fill();

    // Princess silhouette in ivory-gold gown
    ctx.fillStyle = '#f2e4c9';
    ctx.beginPath();
    ctx.arc(256, 168, 28, 0, Math.PI * 2);
    ctx.fill();
    // Tiara
    ctx.fillStyle = '#f5cc6c';
    ctx.beginPath();
    ctx.moveTo(234, 148);
    ctx.lineTo(246, 132);
    ctx.lineTo(256, 144);
    ctx.lineTo(266, 128);
    ctx.lineTo(278, 148);
    ctx.closePath();
    ctx.fill();
    // Gown
    ctx.fillStyle = '#e8d6b2';
    ctx.beginPath();
    ctx.moveTo(230, 200);
    ctx.lineTo(282, 200);
    ctx.lineTo(318, 378);
    ctx.lineTo(194, 378);
    ctx.closePath();
    ctx.fill();

    // Smaller villagers / children beside her holding hands
    const folk = [
      { x: 152, y: 270, s: 0.78 },
      { x: 196, y: 298, s: 0.62 },
      { x: 316, y: 296, s: 0.64 },
      { x: 362, y: 268, s: 0.8 },
    ];
    ctx.fillStyle = '#2d2825';
    for (const f of folk) {
      ctx.beginPath();
      ctx.arc(f.x, f.y, 18 * f.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(f.x - 16 * f.s, f.y + 20 * f.s);
      ctx.lineTo(f.x + 16 * f.s, f.y + 20 * f.s);
      ctx.lineTo(f.x + 26 * f.s, 378);
      ctx.lineTo(f.x - 26 * f.s, 378);
      ctx.closePath();
      ctx.fill();
    }

    // Inscription
    ctx.fillStyle = '#f3dcb0';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PIUU', 256, 418);
    ctx.font = 'italic 18px Georgia, serif';
    ctx.fillText('Before the throne, there was a princess.', 256, 444);

    // Subtle soot/crack scratches
    const rand = makeSeededRandom(999);
    ctx.strokeStyle = 'rgba(20,16,14,0.45)';
    for (let i = 0; i < 16; i++) {
      ctx.lineWidth = 1 + rand() * 2;
      ctx.beginPath();
      const sx = rand() * 512;
      const sy = rand() * 512;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rand() - 0.5) * 90, sy + (rand() - 0.5) * 90);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.singleCache.set(id, tex);
    return tex;
  }

  getSkyDomeTexture(topHex: string, bottomHex: string, stars = true): THREE.CanvasTexture {
    const id = `sky:${topHex}:${bottomHex}:${stars}`;
    const existing = this.singleCache.get(id);
    if (existing) return existing;

    const [c, ctx] = createCanvas(512);
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, topHex);
    grad.addColorStop(0.56, bottomHex);
    grad.addColorStop(1, bottomHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    if (stars) {
      const rand = makeSeededRandom(777);
      for (let i = 0; i < 140; i++) {
        const x = rand() * 512;
        const y = rand() * 220;
        const r = 0.6 + rand() * 1.4;
        ctx.fillStyle = `rgba(255,248,230,${0.25 + rand() * 0.65})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.singleCache.set(id, tex);
    return tex;
  }

  dispose(): void {
    for (const set of this.cache.values()) {
      set.map.dispose();
      set.bumpMap.dispose();
      set.roughnessMap.dispose();
    }
    this.cache.clear();
    for (const tex of this.singleCache.values()) {
      tex.dispose();
    }
    this.singleCache.clear();
  }
}
