import type { GameSettings } from './types';

/**
 * Self-contained procedural Web Audio synthesizer.
 * Features Piuu's recurring 6-note motif, realm ambient drones, threat layers,
 * and crisp tactile SFX—with zero external audio downloads required.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private droneGain: GainNode | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private motifTimer: number | null = null;
  private mood = 'piukistan';
  private healed = false;
  private combatHeat = 0;
  private stepIdx = 0;
  private settings: GameSettings;

  constructor(settings: GameSettings) {
    this.settings = settings;
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applySettings(this.settings);
    this.startBeds();
    this.startMotifLoop();
  }

  applySettings(settings: GameSettings): void {
    this.settings = settings;
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(settings.muted ? 0 : settings.masterVolume, now, 0.08);
    this.musicGain.gain.setTargetAtTime(settings.musicVolume * 0.55, now, 0.12);
    this.sfxGain.gain.setTargetAtTime(settings.sfxVolume * 0.75, now, 0.08);
  }

  setMood(mood: string, healed = false): void {
    this.mood = mood;
    this.healed = healed;
    if (!this.ctx || !this.droneOscs.length || !this.noiseFilter) return;

    const now = this.ctx.currentTime;
    const freqs = this.getDroneFreqs();
    this.droneOscs[0]?.frequency.setTargetAtTime(freqs[0], now, 1.2);
    this.droneOscs[1]?.frequency.setTargetAtTime(freqs[1], now, 1.2);
    this.noiseFilter.frequency.setTargetAtTime(healed ? 420 : mood === 'ashfall' ? 700 : mood === 'marsh' ? 280 : 360, now, 1.0);
  }

  setCombatHeat(level: number): void {
    this.combatHeat = Math.max(0, Math.min(1, level));
  }

  private getDroneFreqs(): [number, number] {
    if (this.healed) return [146.83, 220.0]; // Warm D3 + A3
    switch (this.mood) {
      case 'ashfall':
        return [65.41, 98.0]; // C2 + G2
      case 'marsh':
        return [69.3, 103.83]; // Db2 + Ab2
      case 'bramble':
        return [77.78, 116.54]; // Eb2 + Bb2
      case 'veil':
        return [82.41, 123.47]; // E2 + B2
      case 'orchard':
        return [61.74, 92.5]; // B1 + F#2
      case 'piulandia':
        return [110.0, 164.81]; // A2 + E3 warm
      case 'throne':
        return [55.0, 77.78]; // A1 + Eb2 ominous
      default:
        return [73.42, 110.0]; // D2 + A2
    }
  }

  private startBeds(): void {
    if (!this.ctx || !this.musicGain) return;

    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.08;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    droneGain.connect(lp);
    lp.connect(this.musicGain);
    this.droneGain = droneGain;

    const [f1, f2] = this.getDroneFreqs();
    for (const [idx, freq] of [f1, f2].entries()) {
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = freq;
      osc.connect(droneGain);
      osc.start();
      this.droneOscs.push(osc);
    }

    // Soft filtered atmospheric wind/mist noise bed
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.25;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.6;

    const ng = this.ctx.createGain();
    ng.gain.value = 0.07;

    noise.connect(filter);
    filter.connect(ng);
    ng.connect(this.musicGain);
    noise.start();
    this.noiseNode = noise;
    this.noiseFilter = filter;
  }

  private startMotifLoop(): void {
    if (this.motifTimer !== null) return;
    // Piuu's musical motif (D minor -> warm D major lift when healed)
    const minorMotif = [293.66, 349.23, 440.0, 392.0, 349.23, 329.63, 293.66, 220.0];
    const majorMotif = [293.66, 369.99, 440.0, 587.33, 493.88, 440.0, 369.99, 293.66];

    this.motifTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      if (this.settings.muted) return;

      const isWarm = this.healed || this.mood === 'piulandia';
      const chance = isWarm ? 0.85 : this.combatHeat > 0.2 ? 0.65 : 0.45;
      if (Math.random() > chance) return;

      const scale = isWarm ? majorMotif : minorMotif;
      const freq = scale[this.stepIdx % scale.length];
      this.stepIdx++;

      this.playPianoNote(freq, isWarm ? 0.14 : 0.085, isWarm ? 2.6 : 1.9, isWarm ? 0 : this.combatHeat * -6);
      if (isWarm && this.stepIdx % 2 === 0) {
        this.playPianoNote(freq * 1.5, 0.06, 2.8, 0);
      }
      if (this.droneGain) {
        this.droneGain.gain.setTargetAtTime(this.healed ? 0.05 : 0.08 + this.combatHeat * 0.06, this.ctx.currentTime, 0.3);
      }
    }, 1650);
  }

  private playPianoNote(freq: number, peak: number, duration: number, detuneCents = 0): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);
    osc.detune.value = detuneCents;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.16;

    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.musicGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  playStep(): void {
    this.playTone(95 + Math.random() * 25, 45, 0.07, 'triangle', 0.07);
  }

  playSwing(heavy = false): void {
    this.playTone(heavy ? 180 : 280, heavy ? 55 : 95, heavy ? 0.24 : 0.14, 'sawtooth', heavy ? 0.14 : 0.09);
  }

  playHit(heavy = false): void {
    this.playTone(heavy ? 150 : 210, 40, heavy ? 0.2 : 0.12, 'square', heavy ? 0.18 : 0.12);
  }

  playPlayerHurt(): void {
    this.playTone(170, 52, 0.28, 'sawtooth', 0.22);
  }

  playDodge(): void {
    this.playTone(320, 110, 0.16, 'triangle', 0.1);
  }

  playPulse(): void {
    this.playTone(220, 660, 0.45, 'sine', 0.16);
    this.playTone(330, 880, 0.55, 'triangle', 0.1);
  }

  playInteract(): void {
    this.playTone(523.25, 659.25, 0.22, 'sine', 0.14);
  }

  playPuzzleStep(correct = true): void {
    if (correct) {
      this.playTone(440, 660, 0.32, 'sine', 0.16);
    } else {
      this.playTone(190, 110, 0.38, 'sawtooth', 0.15);
    }
  }

  playSealClaimed(): void {
    const notes = [293.66, 369.99, 440, 587.33];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playPianoNote(n, 0.2, 2.4, 0), i * 130);
    });
  }

  playThroneShatter(): void {
    this.playTone(130, 28, 1.4, 'sawtooth', 0.26);
    const notes = [293.66, 369.99, 440, 587.33, 739.99];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playPianoNote(n, 0.22, 3.6, 0), 300 + i * 210);
    });
  }

  playJournal(): void {
    this.playTone(390, 240, 0.09, 'triangle', 0.08);
  }

  dispose(): void {
    if (this.motifTimer !== null) {
      window.clearInterval(this.motifTimer);
      this.motifTimer = null;
    }
    this.droneOscs.forEach((o) => {
      try {
        o.stop();
      } catch {}
    });
    try {
      this.noiseNode?.stop();
    } catch {}
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
