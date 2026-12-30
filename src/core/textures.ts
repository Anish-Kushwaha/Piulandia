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
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a true tangent-space normal map from a grayscale height canvas using
 * a wrap-around 3x3 Sobel filter so PBR lighting catches stone edges, cracks,
 * bark ridges, and wet puddles realistically.
 */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const size = heightCanvas.width;
  const hctx = heightCanvas.getContext('2d')!;
  const src = hctx.getImageData(0, 0, size, size).data;

  const [nCanvas, nctx] = createCanvas(size);
  const out = nctx.createImageData(size, size);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return src[(wy * size + wx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const i = (y * size + x) * 4;
      dst[i] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  nctx.putImageData(out, 0, 0);
  return nCanvas;
}

export interface PBRSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export class TextureLibrary {
  private cache = new Map<string, PBRSet>();
  private singleCache = new Map<string, THREE.CanvasTexture>();

  getStone(
    key: string,
    baseHex: string,
    mortarHex: string,
    repeatX = 4,
    repeatY = 4,
    wetPuddles = false
  ): PBRSet {
    const id = `stone:${key}:${baseHex}:${repeatX}:${repeatY}:${wetPuddles}`;
    const existing = this.cache.get(id);
    if (existing) return existing;

    const size = 512;
    const rand = makeSeededRandom(101 + key.length * 41);
    const [cMap, ctx] = createCanvas(size);
    const [cHeight, hctx] = createCanvas(size);
    const [cRough, rctx] = createCanvas(size);

    ctx.fillStyle = mortarHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#222222';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#e8e8e8';
    rctx.fillRect(0, 0, size, size);

    const base = new THREE.Color(baseHex);
    const rows = 8;
    const cols = 4;
    const rowH = size / rows;
    const colW = size / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const w = colW - 6;
        const h = rowH - 6;
        const x = c * colW + offset + 3;
        const y = r * rowH + 3;

        const shade = 0.78 + rand() * 0.36;
        const col = base.clone().multiplyScalar(shade);
        // Subtle bevel shading per stone block
        const grad = ctx.createLinearGradient(x, y, x + w, y + h);
        grad.addColorStop(0, `#${col.clone().multiplyScalar(1.12).getHexString()}`);
        grad.addColorStop(0.5, `#${col.getHexString()}`);
        grad.addColorStop(1, `#${col.clone().multiplyScalar(0.8).getHexString()}`);
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        // Chiseled edge height bevel
        const bv = Math.floor(175 + rand() * 55);
        hctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        hctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        hctx.strokeStyle = `rgb(${Math.floor(bv * 0.6)},${Math.floor(bv * 0.6)},${Math.floor(bv * 0.6)})`;
        hctx.lineWidth = 4;
        hctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

        const rv = Math.floor((wetPuddles ? 105 : 155) + rand() * 68);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(x, y, w, h);

        // Mineral pitting, veins, and weathered moss/soot speckles
        for (let i = 0; i < 42; i++) {
          const gx = x + rand() * w;
          const gy = y + rand() * h;
          const gs = 1 + rand() * 8;
          ctx.fillStyle = rand() > 0.45 ? 'rgba(0,0,0,0.11)' : 'rgba(255,255,255,0.065)';
          ctx.fillRect(gx, gy, gs, gs * (0.4 + rand() * 0.8));

          const hv = rand() > 0.5 ? Math.floor(bv - 38) : Math.floor(Math.min(255, bv + 18));
          hctx.fillStyle = `rgba(${hv},${hv},${hv},0.35)`;
          hctx.fillRect(gx, gy, gs * 0.7, gs * 0.7);
        }

        // Hairline stone fractures
        if (rand() > 0.55) {
          const sx = x + rand() * w;
          const sy = y + rand() * h;
          const ex = x + rand() * w;
          const ey = y + rand() * h;
          ctx.strokeStyle = 'rgba(0,0,0,0.34)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo((sx + ex) / 2 + (rand() - 0.5) * 18, (sy + ey) / 2 + (rand() - 0.5) * 12);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          hctx.strokeStyle = 'rgba(25,25,25,0.75)';
          hctx.lineWidth = 1.6;
          hctx.beginPath();
          hctx.moveTo(sx, sy);
          hctx.lineTo(ex, ey);
          hctx.stroke();
        }
      }
    }

    // Damp mirror-like rain puddles along road stones for dramatic moon/lantern reflections
    if (wetPuddles) {
      for (let i = 0; i < 12; i++) {
        const px = rand() * size;
        const py = rand() * size;
        const pr = 26 + rand() * 68;
        const rg = rctx.createRadialGradient(px, py, 2, px, py, pr);
        rg.addColorStop(0, 'rgba(18,18,18,0.92)');
        rg.addColorStop(0.65, 'rgba(38,38,38,0.7)');
        rg.addColorStop(1, 'rgba(150,150,150,0)');
        rctx.fillStyle = rg;
        rctx.beginPath();
        rctx.arc(px, py, pr, 0, Math.PI * 2);
        rctx.fill();

        const cg = ctx.createRadialGradient(px, py, 2, px, py, pr);
        cg.addColorStop(0, 'rgba(10,14,22,0.38)');
        cg.addColorStop(1, 'rgba(10,14,22,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();

        const hg = hctx.createRadialGradient(px, py, 2, px, py, pr);
        hg.addColorStop(0, 'rgba(150,150,150,0.45)');
        hg.addColorStop(1, 'rgba(150,150,150,0)');
        hctx.fillStyle = hg;
        hctx.beginPath();
        hctx.arc(px, py, pr, 0, Math.PI * 2);
        hctx.fill();
      }
    }

    const nCanvas = heightToNormalCanvas(cHeight, wetPuddles ? 3.1 : 3.5);
    const set: PBRSet = {
      map: finalizeTexture(cMap, repeatX, repeatY, true),
      normalMap: finalizeTexture(nCanvas, repeatX, repeatY, false),
      roughnessMap: finalizeTexture(cRough, repeatX, repeatY, false),
    };
    this.cache.set(id, set);
    return set;
  }

  getGround(key: string, baseHex: string, tintHex: string, repeatX = 12, repeatY = 12): PBRSet {
    const id = `ground:${key}:${baseHex}:${tintHex}:${repeatX}:${repeatY}`;
    const existing = this.cache.get(id);
    if (existing) return existing;

    const size = 512;
    const rand = makeSeededRandom(313 + key.length * 29);
    const [cMap, ctx] = createCanvas(size);
    const [cHeight, hctx] = createCanvas(size);
    const [cRough, rctx] = createCanvas(size);

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#d4d4d4';
    rctx.fillRect(0, 0, size, size);

    const base = new THREE.Color(baseHex);
    const tint = new THREE.Color(tintHex);

    // Multi-octave organic soil/moss/ash strata
    for (let i = 0; i < 680; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rad = 10 + rand() * 44;
      const mix = base.clone().lerp(tint, rand() * 0.42).multiplyScalar(0.75 + rand() * 0.42);
      const rg = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const rr = Math.floor(mix.r * 255);
      const gg = Math.floor(mix.g * 255);
      const bb = Math.floor(mix.b * 255);
      rg.addColorStop(0, `rgba(${rr},${gg},${bb},0.22)`);
      rg.addColorStop(1, `rgba(${rr},${gg},${bb},0)`);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();

      const hv = Math.floor(65 + rand() * 135);
      const hg = hctx.createRadialGradient(x, y, 0, x, y, rad * 0.75);
      hg.addColorStop(0, `rgba(${hv},${hv},${hv},0.24)`);
      hg.addColorStop(1, `rgba(${hv},${hv},${hv},0)`);
      hctx.fillStyle = hg;
      hctx.beginPath();
      hctx.arc(x, y, rad * 0.75, 0, Math.PI * 2);
      hctx.fill();
    }

    // Fine grit, pebbles, and damp pockets
    for (let i = 0; i < 1800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const gs = 1 + rand() * 3.5;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, y, gs, gs);
      const hv = rand() > 0.5 ? 210 : 50;
      hctx.fillStyle = `rgba(${hv},${hv},${hv},0.35)`;
      hctx.fillRect(x, y, gs, gs);
      const rv = rand() > 0.85 ? 85 : 225;
      rctx.fillStyle = `rgba(${rv},${rv},${rv},0.25)`;
      rctx.fillRect(x, y, gs * 2, gs * 2);
    }

    const nCanvas = heightToNormalCanvas(cHeight, 2.8);
    const set: PBRSet = {
      map: finalizeTexture(cMap, repeatX, repeatY, true),
      normalMap: finalizeTexture(nCanvas, repeatX, repeatY, false),
      roughnessMap: finalizeTexture(cRough, repeatX, repeatY, false),
    };
    this.cache.set(id, set);
    return set;
  }

  getWood(baseHex = '#463529', repeatX = 2, repeatY = 2): PBRSet {
    const id = `wood:${baseHex}:${repeatX}:${repeatY}`;
    const existing = this.cache.get(id);
    if (existing) return existing;

    const size = 256;
    const rand = makeSeededRandom(551);
    const [cMap, ctx] = createCanvas(size);
    const [cHeight, hctx] = createCanvas(size);
    const [cRough, rctx] = createCanvas(size);

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#d4d4d4';
    rctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      const wave = Math.sin(y * 0.14) * 14 + Math.cos(y * 0.05) * 8;
      const shade = rand() > 0.45 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.16)';
      ctx.fillStyle = shade;
      ctx.fillRect(0, y, size, 1.5);
      const bv = Math.floor(110 + wave * 1.4 + rand() * 35);
      hctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      hctx.fillRect(0, y, size, 2);
      const rv = Math.floor(185 + rand() * 55);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(0, y, size, 2);
    }

    const nCanvas = heightToNormalCanvas(cHeight, 3.0);
    const set: PBRSet = {
      map: finalizeTexture(cMap, repeatX, repeatY, true),
      normalMap: finalizeTexture(nCanvas, repeatX, repeatY, false),
      roughnessMap: finalizeTexture(cRough, repeatX, repeatY, false),
    };
    this.cache.set(id, set);
    return set;
  }

  getWaterNormal(repeatX = 12, repeatY = 12): THREE.CanvasTexture {
    const id = `waterN:${repeatX}:${repeatY}`;
    const existing = this.singleCache.get(id);
    if (existing) return existing;

    const size = 256;
    const rand = makeSeededRandom(821);
    const [cHeight, hctx] = createCanvas(size);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 160; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = 10 + rand() * 28;
      const ry = 3 + rand() * 10;
      const g = hctx.createRadialGradient(x, y, 0, x, y, rx);
      const v = rand() > 0.5 ? 225 : 40;
      g.addColorStop(0, `rgba(${v},${v},${v},0.3)`);
      g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      hctx.save();
      hctx.translate(x, y);
      hctx.scale(1, ry / rx);
      hctx.fillStyle = g;
      hctx.beginPath();
      hctx.arc(0, 0, rx, 0, Math.PI * 2);
      hctx.fill();
      hctx.restore();
    }

    const tex = finalizeTexture(heightToNormalCanvas(cHeight, 1.8), repeatX, repeatY, false);
    this.singleCache.set(id, tex);
    return tex;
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
    ctx.fillStyle = '#4e463e';
    ctx.fillRect(0, 0, 512, 512);
    const grad = ctx.createRadialGradient(256, 200, 30, 256, 256, 270);
    grad.addColorStop(0, '#c2a173');
    grad.addColorStop(0.65, '#6a5b4d');
    grad.addColorStop(1, '#312b26');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = '#e5c175';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(256, 240, 175, Math.PI, 0, false);
    ctx.lineTo(431, 445);
    ctx.lineTo(81, 445);
    ctx.closePath();
    ctx.stroke();

    const halo = ctx.createRadialGradient(256, 172, 10, 256, 172, 78);
    halo.addColorStop(0, 'rgba(255,236,178,0.92)');
    halo.addColorStop(1, 'rgba(255,236,178,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(256, 172, 78, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f2e4c9';
    ctx.beginPath();
    ctx.arc(256, 168, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5cc6c';
    ctx.beginPath();
    ctx.moveTo(234, 148);
    ctx.lineTo(246, 132);
    ctx.lineTo(256, 144);
    ctx.lineTo(266, 128);
    ctx.lineTo(278, 148);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ead9b6';
    ctx.beginPath();
    ctx.moveTo(230, 200);
    ctx.lineTo(282, 200);
    ctx.lineTo(318, 378);
    ctx.lineTo(194, 378);
    ctx.closePath();
    ctx.fill();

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

    ctx.fillStyle = '#f5e1b8';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PIUU', 256, 418);
    ctx.font = 'italic 18px Georgia, serif';
    ctx.fillText('Before the throne, there was a princess.', 256, 444);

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

  getSkyDomeTexture(topHex: string, bottomHex: string, stars = true, moonColor = '#dfeaff'): THREE.CanvasTexture {
    const id = `sky:${topHex}:${bottomHex}:${stars}:${moonColor}`;
    const existing = this.singleCache.get(id);
    if (existing) return existing;

    const [c, ctx] = createCanvas(1024);
    const grad = ctx.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, topHex);
    grad.addColorStop(0.42, bottomHex);
    grad.addColorStop(0.62, bottomHex);
    grad.addColorStop(1, topHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 1024);

    const rand = makeSeededRandom(777);
    // Realistic wispy cloud bands across the horizon
    for (let i = 0; i < 64; i++) {
      const cx = rand() * 1024;
      const cy = 220 + rand() * 340;
      const rw = 120 + rand() * 260;
      const rh = 18 + rand() * 48;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, rh / rw);
      const cg = ctx.createRadialGradient(0, 0, 10, 0, 0, rw);
      cg.addColorStop(0, 'rgba(210,220,235,0.08)');
      cg.addColorStop(1, 'rgba(210,220,235,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, rw, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (stars) {
      for (let i = 0; i < 320; i++) {
        const x = rand() * 1024;
        const y = rand() * 440;
        const r = 0.5 + rand() * 1.5;
        ctx.fillStyle = `rgba(255,248,232,${0.2 + rand() * 0.7})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle glowing moon / sun disc painted into the sky
      const mx = 680;
      const my = 250;
      const mg = ctx.createRadialGradient(mx, my, 12, mx, my, 150);
      mg.addColorStop(0, '#ffffff');
      mg.addColorStop(0.16, moonColor);
      mg.addColorStop(0.42, 'rgba(180,205,235,0.22)');
      mg.addColorStop(1, 'rgba(180,205,235,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, 150, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.singleCache.set(id, tex);
    return tex;
  }

  dispose(): void {
    for (const set of this.cache.values()) {
      set.map.dispose();
      set.normalMap.dispose();
      set.roughnessMap.dispose();
    }
    this.cache.clear();
    for (const tex of this.singleCache.values()) {
      tex.dispose();
    }
    this.singleCache.clear();
  }
}
