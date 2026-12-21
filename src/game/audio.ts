import { GameSettings, WeaponClass } from '../types/game';

/**
 * 100% Procedural Web Audio API Tactical Sound Engine.
 * Zero external MP3s: synthesizes unique gunshot punch per weapon class, distant echoes,
 * surface-aware footsteps, reloads, hitmarkers, headshot dings, announcer stingers, and bomb beeps.
 */
class TacticalAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private settings: GameSettings = {
    resolutionScale: 1,
    shadows: true,
    fov: 90,
    antialias: true,
    fpsCap: 0,
    masterVolume: 0.75,
    sfxVolume: 0.85,
    announcerVolume: 0.8,
    footstepsVolume: 0.75,
    mouseSensitivity: 1,
    adsSensitivity: 0.65,
    invertY: false,
  };
  private muted = false;

  public updateSettings(s: GameSettings): void {
    this.settings = { ...s };
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.settings.masterVolume <= 0.001) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer) {
      const sr = this.ctx.sampleRate;
      const len = sr * 1.2;
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private getGain(channel: 'sfx' | 'announcer' | 'footsteps'): number {
    if (this.muted) return 0;
    const ch =
      channel === 'sfx'
        ? this.settings.sfxVolume
        : channel === 'announcer'
        ? this.settings.announcerVolume
        : this.settings.footstepsVolume;
    return Math.max(0, Math.min(1, this.settings.masterVolume * ch));
  }

  public playGunshot(weaponClass: WeaponClass, suppressed = false, distance = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const baseVol = this.getGain('sfx');
    if (baseVol <= 0.001) return;

    const distAtten = distance <= 1 ? 1 : Math.max(0.06, 1 / (1 + distance * 0.085));
    const vol = baseVol * distAtten * (suppressed ? 0.55 : 1.0);
    const now = ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    // Class-specific acoustic profile
    const profiles: Record<WeaponClass, { freq: number; bodyHz: number; decay: number; crackHz: number; tail: number }> = {
      AR: { freq: 1150, bodyHz: 155, decay: 0.14, crackHz: 2600, tail: 0.28 },
      SMG: { freq: 1550, bodyHz: 210, decay: 0.09, crackHz: 3200, tail: 0.18 },
      Shotgun: { freq: 680, bodyHz: 95, decay: 0.24, crackHz: 1650, tail: 0.42 },
      LMG: { freq: 920, bodyHz: 135, decay: 0.16, crackHz: 2200, tail: 0.34 },
      Sniper: { freq: 760, bodyHz: 88, decay: 0.32, crackHz: 2400, tail: 0.55 },
      Marksman: { freq: 980, bodyHz: 120, decay: 0.22, crackHz: 2500, tail: 0.38 },
      Handgun: { freq: 1750, bodyHz: 230, decay: 0.085, crackHz: 3400, tail: 0.15 },
      Launcher: { freq: 380, bodyHz: 68, decay: 0.45, crackHz: 900, tail: 0.55 },
    };

    const p = profiles[weaponClass];

    // 1. High-energy noise transient (crack)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = suppressed ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime((suppressed ? p.freq * 1.4 : p.crackHz) * pitchJitter, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + p.decay);
    if (suppressed) filter.Q.value = 1.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(vol * (suppressed ? 0.48 : 0.72), now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? p.decay * 0.65 : p.decay));

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + p.decay + 0.05);

    // 2. Low-end chest thump (oscillator punch)
    const osc = ctx.createOscillator();
    osc.type = weaponClass === 'Launcher' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(p.bodyHz * pitchJitter * (suppressed ? 1.25 : 1), now);
    osc.frequency.exponentialRampToValueAtTime(36, now + p.decay * 0.85);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(vol * (suppressed ? 0.32 : 0.65), now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + p.decay * 0.85);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + p.decay);

    // 3. Distant tactical echo tail (skip if suppressed)
    if (!suppressed && distance < 25) {
      const tail = ctx.createBufferSource();
      tail.buffer = this.noiseBuffer;
      const tailFilter = ctx.createBiquadFilter();
      tailFilter.type = 'bandpass';
      tailFilter.frequency.setValueAtTime(520, now + 0.05);
      tailFilter.Q.value = 0.7;

      const tailGain = ctx.createGain();
      tailGain.gain.setValueAtTime(0.001, now);
      tailGain.gain.linearRampToValueAtTime(vol * 0.16, now + 0.06);
      tailGain.gain.exponentialRampToValueAtTime(0.001, now + p.tail);

      tail.connect(tailFilter);
      tailFilter.connect(tailGain);
      tailGain.connect(ctx.destination);
      tail.start(now + 0.03);
      tail.stop(now + p.tail + 0.04);
    }
  }

  public playHitMarker(type: 'hit' | 'headshot' | 'kill'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = this.getGain('sfx');
    if (vol <= 0.001) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    if (type === 'headshot') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1950, now);
      osc.frequency.exponentialRampToValueAtTime(2850, now + 0.06);
      g.gain.setValueAtTime(vol * 0.42, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'kill') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.setValueAtTime(1580, now + 0.045);
      g.gain.setValueAtTime(vol * 0.36, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.032);
      g.gain.setValueAtTime(vol * 0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    }
  }

  public playFootstep(surface: 'concrete' | 'metal' | 'dirt', sprinting = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const vol = this.getGain('footsteps') * (sprinting ? 0.36 : 0.22);
    if (vol <= 0.001) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseHz = surface === 'metal' ? 980 : surface === 'dirt' ? 420 : 620;
    filter.frequency.setValueAtTime(baseHz * (0.9 + Math.random() * 0.2), now);
    filter.Q.value = surface === 'metal' ? 3.5 : 1.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.08);
  }

  public playReload(stage: 'out' | 'in' | 'bolt'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = this.getGain('sfx') * 0.32;
    if (vol <= 0.001) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const startHz = stage === 'out' ? 520 : stage === 'in' ? 380 : 940;
    const endHz = stage === 'out' ? 280 : stage === 'in' ? 680 : 480;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.065);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playExplosion(distance = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const atten = distance <= 2 ? 1 : Math.max(0.1, 1 / (1 + distance * 0.06));
    const vol = this.getGain('sfx') * atten * 0.9;
    if (vol <= 0.001) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + 0.85);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

    src.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.95);
  }

  public playBombBeep(urgent = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = this.getGain('announcer') * 0.28;
    if (vol <= 0.001) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(urgent ? 2400 : 1800, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playAnnouncerStinger(kind: 'start' | 'capture' | 'victory' | 'defeat'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = this.getGain('announcer') * 0.34;
    if (vol <= 0.001) return;
    const now = ctx.currentTime;

    const notes =
      kind === 'victory'
        ? [440, 554.37, 659.25, 880]
        : kind === 'defeat'
        ? [392, 349.23, 311.13]
        : kind === 'capture'
        ? [523.25, 783.99]
        : [330, 440, 523.25];

    notes.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const t0 = now + idx * 0.11;
      osc.frequency.setValueAtTime(hz, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  }

  public playUiClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = this.getGain('announcer') * 0.18;
    if (vol <= 0.001) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.03);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }
}

export const soundEngine = new TacticalAudioEngine();
