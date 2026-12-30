import { AudioMixPreset, GameSettings, KillstreakId, MedalId, WeaponClass } from '../types/game';
import { getAudioAssetUrls, hasAudioAsset } from '../utils/assetManifest';

export type AnnouncerCalloutKey =
  | 'tdm'
  | 'snd'
  | 'domination'
  | 'hardpoint'
  | 'ffa'
  | 'bomb_planted'
  | 'bomb_defused'
  | 'match_won'
  | 'match_lost'
  | 'headshot'
  | 'double_kill'
  | 'multi_kill'
  | 'level_up'
  | 'prestige';

interface AudioEngineConfig {
  masterVolume: number;
  sfxVolume: number;
  footstepsVolume: number;
  announcerVolume: number;
  uiVolume: number;
  musicVolume: number;
  audioMixPreset: AudioMixPreset;
  muteAll: boolean;
}

interface MenuMusicRig {
  gain: GainNode;
  filter: BiquadFilterNode;
  oscillators: OscillatorNode[];
  pulseInterval: ReturnType<typeof setInterval> | null;
}

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

/**
 * Multi-bus Web Audio API Tactical Sound Engine with dynamic EQ/compressor mix presets,
 * manifest-gated Colab announcer playback (zero 404s), procedural radio stingers,
 * and subtle atmospheric menu synthesizer.
 */
export class TacticalAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Web Audio bus graph:
  // [sfxBus | footstepsBus | announcerBus | uiBus | musicBus]
  //   -> masterBus -> mixEqLow -> mixEqHigh -> compressor -> ctx.destination
  private masterBus: GainNode | null = null;
  private mixEqLow: BiquadFilterNode | null = null;
  private mixEqHigh: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxBus: GainNode | null = null;
  private footstepsBus: GainNode | null = null;
  private announcerBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private musicBus: GainNode | null = null;

  private config: AudioEngineConfig = {
    masterVolume: 0.75,
    sfxVolume: 0.85,
    footstepsVolume: 0.8,
    announcerVolume: 0.8,
    uiVolume: 0.75,
    musicVolume: 0.35,
    audioMixPreset: 'headphones',
    muteAll: false,
  };
  private muted = false;

  // Announcer decoded AudioBuffer cache
  private announcerCache = new Map<AnnouncerCalloutKey, AudioBuffer>();
  private announcerLoading = new Map<AnnouncerCalloutKey, Promise<AudioBuffer | null>>();

  // Atmospheric menu music state
  private menuMusicDesired = false;
  private menuMusicRig: MenuMusicRig | null = null;
  private menuPulseStep = 0;

  private outputDeviceId = '';
  private lastShellBounceMs = 0;

  public async listAudioOutputDevices(): Promise<{ deviceId: string; label: string }[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((d) => d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label:
            d.label ||
            (d.deviceId === 'default'
              ? 'System Default Output'
              : d.deviceId === 'communications'
              ? 'Communications Headset'
              : `Audio Output Device ${idx + 1}`),
        }));
    } catch {
      return [];
    }
  }

  public async setOutputDevice(deviceId: string): Promise<boolean> {
    this.outputDeviceId = deviceId || '';
    const ctx = this.ensureGraph(true);
    if (!ctx) return false;
    const sinkCtx = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    if (typeof sinkCtx.setSinkId !== 'function') return false;
    try {
      await sinkCtx.setSinkId(this.outputDeviceId);
      return true;
    } catch {
      return false;
    }
  }

  public updateSettings(s: GameSettings): void {
    this.config = {
      masterVolume: clamp01(s.masterVolume, this.config.masterVolume),
      sfxVolume: clamp01(s.sfxVolume, this.config.sfxVolume),
      footstepsVolume: clamp01(s.footstepsVolume, this.config.footstepsVolume),
      announcerVolume: clamp01(s.announcerVolume, this.config.announcerVolume),
      uiVolume: clamp01(s.uiVolume, this.config.uiVolume),
      musicVolume: clamp01(s.musicVolume, this.config.musicVolume),
      audioMixPreset: s.audioMixPreset ?? this.config.audioMixPreset,
      muteAll: typeof s.muteAll === 'boolean' ? s.muteAll : this.config.muteAll,
    };
    if (typeof s.audioOutputDeviceId === 'string' && s.audioOutputDeviceId !== this.outputDeviceId) {
      void this.setOutputDevice(s.audioOutputDeviceId);
    }
    this.applyMixAndVolumes();
    if (this.menuMusicDesired && this.ctx && !this.menuMusicRig && !this.isMuted() && this.config.musicVolume > 0.001) {
      this.startMenuMusicLoop();
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    this.applyMixAndVolumes();
  }

  public isMuted(): boolean {
    return this.muted || this.config.muteAll;
  }

  public unlock(): void {
    try {
      const ctx = this.ensureGraph(true);
      if (ctx && ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(() => {
            this.applyMixAndVolumes();
            if (
              this.menuMusicDesired &&
              !this.menuMusicRig &&
              !this.isMuted() &&
              this.config.musicVolume > 0.001 &&
              this.ctx?.state === 'running'
            ) {
              this.startMenuMusicLoop();
            }
          })
          .catch(() => {});
      } else if (
        ctx &&
        ctx.state === 'running' &&
        this.menuMusicDesired &&
        !this.menuMusicRig &&
        !this.isMuted() &&
        this.config.musicVolume > 0.001
      ) {
        this.startMenuMusicLoop();
      }
    } catch {
      // Never throw on restricted AudioContext environments
    }
  }

  private ensureGraph(forceCreate = false): AudioContext | null {
    if (!forceCreate && (this.isMuted() || this.config.masterVolume <= 0.001)) {
      return null;
    }
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.noiseBuffer = null;
      this.masterBus = null;
    }
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.buildBusGraph(this.ctx);
      } catch {
        this.ctx = null;
        return null;
      }
    }
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      try {
        this.ctx
          .resume()
          .then(() => {
            this.applyMixAndVolumes();
            if (
              this.menuMusicDesired &&
              !this.menuMusicRig &&
              !this.isMuted() &&
              this.config.musicVolume > 0.001 &&
              this.ctx?.state === 'running'
            ) {
              this.startMenuMusicLoop();
            }
          })
          .catch(() => {});
      } catch {
        // ignore suspended resume rejections before user gesture
      }
      // If not explicitly unlocking, avoid queuing silent/stale bursts on a suspended context
      if (!forceCreate) return null;
    }
    if (!this.noiseBuffer) {
      try {
        const sr = this.ctx.sampleRate;
        const len = Math.floor(sr * 1.4);
        const buf = this.ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      } catch {
        return null;
      }
    }
    if (
      this.ctx.state === 'running' &&
      this.menuMusicDesired &&
      !this.menuMusicRig &&
      !this.isMuted() &&
      this.config.musicVolume > 0.001
    ) {
      this.startMenuMusicLoop();
    }
    return this.ctx;
  }

  private buildBusGraph(ctx: AudioContext): void {
    this.masterBus = ctx.createGain();
    this.mixEqLow = ctx.createBiquadFilter();
    this.mixEqLow.type = 'lowshelf';

    this.mixEqHigh = ctx.createBiquadFilter();
    this.mixEqHigh.type = 'highshelf';

    this.compressor = ctx.createDynamicsCompressor();

    this.masterBus.connect(this.mixEqLow);
    this.mixEqLow.connect(this.mixEqHigh);
    this.mixEqHigh.connect(this.compressor);
    this.compressor.connect(ctx.destination);

    this.sfxBus = ctx.createGain();
    this.footstepsBus = ctx.createGain();
    this.announcerBus = ctx.createGain();
    this.uiBus = ctx.createGain();
    this.musicBus = ctx.createGain();

    this.sfxBus.connect(this.masterBus);
    this.footstepsBus.connect(this.masterBus);
    this.announcerBus.connect(this.masterBus);
    this.uiBus.connect(this.masterBus);
    this.musicBus.connect(this.masterBus);

    this.applyMixAndVolumes();
  }

  private setParamSmooth(param: AudioParam, value: number, timeConstant = 0.015): void {
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') {
      param.value = value;
      return;
    }
    const now = this.ctx.currentTime;
    try {
      param.setTargetAtTime(value, now, timeConstant);
    } catch {
      param.value = value;
    }
  }

  private applyMixAndVolumes(): void {
    if (!this.ctx || !this.masterBus || !this.mixEqLow || !this.mixEqHigh || !this.compressor) {
      return;
    }

    const masterGain = this.isMuted() ? 0 : this.config.masterVolume;
    this.setParamSmooth(this.masterBus.gain, masterGain);
    if (this.sfxBus) this.setParamSmooth(this.sfxBus.gain, this.config.sfxVolume);
    if (this.footstepsBus) this.setParamSmooth(this.footstepsBus.gain, this.config.footstepsVolume);
    if (this.announcerBus) this.setParamSmooth(this.announcerBus.gain, this.config.announcerVolume);
    if (this.uiBus) this.setParamSmooth(this.uiBus.gain, this.config.uiVolume);
    if (this.musicBus) this.setParamSmooth(this.musicBus.gain, this.config.musicVolume);

    // Apply AudioMixPreset EQ + DynamicsCompressor curve
    switch (this.config.audioMixPreset) {
      case 'studio':
        this.setParamSmooth(this.mixEqLow.frequency, 100);
        this.setParamSmooth(this.mixEqLow.gain, 0);
        this.setParamSmooth(this.mixEqHigh.frequency, 3000);
        this.setParamSmooth(this.mixEqHigh.gain, 0);
        this.setParamSmooth(this.compressor.threshold, -6);
        this.setParamSmooth(this.compressor.knee, 6);
        this.setParamSmooth(this.compressor.ratio, 2);
        this.setParamSmooth(this.compressor.attack, 0.003);
        this.setParamSmooth(this.compressor.release, 0.12);
        break;
      case 'boost_high':
        // +6dB high-shelf around 2.8kHz & -3dB sub-bass so footsteps & reloads cut through
        this.setParamSmooth(this.mixEqLow.frequency, 120);
        this.setParamSmooth(this.mixEqLow.gain, -3.0);
        this.setParamSmooth(this.mixEqHigh.frequency, 2800);
        this.setParamSmooth(this.mixEqHigh.gain, 6.0);
        this.setParamSmooth(this.compressor.threshold, -16);
        this.setParamSmooth(this.compressor.knee, 16);
        this.setParamSmooth(this.compressor.ratio, 3.5);
        this.setParamSmooth(this.compressor.attack, 0.004);
        this.setParamSmooth(this.compressor.release, 0.15);
        break;
      case 'midnight':
        // Strong dynamic range compression (ratio 8, threshold -24dB) for quiet late-night play
        this.setParamSmooth(this.mixEqLow.frequency, 110);
        this.setParamSmooth(this.mixEqLow.gain, -2.5);
        this.setParamSmooth(this.mixEqHigh.frequency, 3200);
        this.setParamSmooth(this.mixEqHigh.gain, 1.5);
        this.setParamSmooth(this.compressor.threshold, -24);
        this.setParamSmooth(this.compressor.knee, 12);
        this.setParamSmooth(this.compressor.ratio, 8);
        this.setParamSmooth(this.compressor.attack, 0.002);
        this.setParamSmooth(this.compressor.release, 0.22);
        break;
      case 'headphones':
      default:
        // Balanced stereo punch with gentle tactical compression
        this.setParamSmooth(this.mixEqLow.frequency, 110);
        this.setParamSmooth(this.mixEqLow.gain, 2.0);
        this.setParamSmooth(this.mixEqHigh.frequency, 3400);
        this.setParamSmooth(this.mixEqHigh.gain, 1.5);
        this.setParamSmooth(this.compressor.threshold, -14);
        this.setParamSmooth(this.compressor.knee, 18);
        this.setParamSmooth(this.compressor.ratio, 3);
        this.setParamSmooth(this.compressor.attack, 0.005);
        this.setParamSmooth(this.compressor.release, 0.16);
        break;
    }
  }

  private hasAudibleBus(bus: 'sfx' | 'footsteps' | 'announcer' | 'ui' | 'music'): boolean {
    if (this.isMuted() || this.config.masterVolume <= 0.001) return false;
    switch (bus) {
      case 'sfx':
        return this.config.sfxVolume > 0.001;
      case 'footsteps':
        return this.config.footstepsVolume > 0.001;
      case 'announcer':
        return this.config.announcerVolume > 0.001;
      case 'ui':
        return this.config.uiVolume > 0.001;
      case 'music':
        return this.config.musicVolume > 0.001;
    }
  }

  // ---------------------------------------------------------------------------
  // Atmospheric Tactical Menu Music (musicBus)
  // ---------------------------------------------------------------------------
  public setMenuMusicActive(active: boolean): void {
    this.menuMusicDesired = active;
    if (!active) {
      this.stopMenuMusicLoop();
      return;
    }
    if (this.ctx && this.ctx.state === 'running' && !this.menuMusicRig && !this.isMuted() && this.config.musicVolume > 0.001) {
      this.startMenuMusicLoop();
    }
  }

  private startMenuMusicLoop(): void {
    if (this.menuMusicRig || !this.ctx || !this.musicBus || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const rigGain = ctx.createGain();
    rigGain.gain.setValueAtTime(0.0001, now);
    rigGain.gain.linearRampToValueAtTime(0.2, now + 1.4);
    rigGain.connect(this.musicBus);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    filter.Q.value = 1.3;
    filter.connect(rigGain);

    // Subtle dark D-minor tactical drone: D2 + A2 + soft D3 harmonic
    const droneSpecs: { freq: number; type: OscillatorType; level: number; detune: number }[] = [
      { freq: 73.42, type: 'triangle', level: 0.42, detune: -4 },
      { freq: 110.0, type: 'sine', level: 0.28, detune: 3 },
      { freq: 146.83, type: 'sine', level: 0.14, detune: -2 },
    ];

    const oscillators: OscillatorNode[] = [];
    for (const spec of droneSpecs) {
      const osc = ctx.createOscillator();
      osc.type = spec.type;
      osc.frequency.setValueAtTime(spec.freq, now);
      osc.detune.setValueAtTime(spec.detune, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(spec.level, now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      oscillators.push(osc);
    }

    // Slow breathing LFO modulating lowpass cutoff
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.085, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(125, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);
    oscillators.push(lfo);

    // Occasional distant tactical synth pulse
    const motifHz = [293.66, 349.23, 329.63, 261.63, 220.0, 293.66]; // D4 F4 E4 C4 A3 D4
    const pulseInterval = setInterval(() => {
      if (!this.menuMusicRig || !this.ctx || this.ctx.state !== 'running' || !this.hasAudibleBus('music')) {
        return;
      }
      const t = this.ctx.currentTime;
      const hz = motifHz[this.menuPulseStep % motifHz.length];
      this.menuPulseStep += 1;

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'lowpass';
      bp.frequency.setValueAtTime(780, t);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.11, t + 0.18);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);

      osc.connect(bp);
      bp.connect(env);
      env.connect(rigGain);
      osc.start(t);
      osc.stop(t + 2.2);
    }, 3400);

    this.menuMusicRig = {
      gain: rigGain,
      filter,
      oscillators,
      pulseInterval,
    };
  }

  private stopMenuMusicLoop(): void {
    const rig = this.menuMusicRig;
    if (!rig) return;
    this.menuMusicRig = null;

    if (rig.pulseInterval !== null) {
      clearInterval(rig.pulseInterval);
      rig.pulseInterval = null;
    }

    if (this.ctx) {
      const now = this.ctx.currentTime;
      try {
        rig.gain.gain.cancelScheduledValues(now);
        rig.gain.gain.setValueAtTime(Math.max(0.0001, rig.gain.gain.value), now);
        rig.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      } catch {
        // ignore if already shutting down
      }
      const stopAt = now + 0.36;
      for (const osc of rig.oscillators) {
        try {
          osc.stop(stopAt);
        } catch {
          // ignore already stopped
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Combat SFX Bus (sfxBus)
  // ---------------------------------------------------------------------------
  private landscape='';
  private gustCooldown=0;

  // Short envelopes use simulation time to schedule gusts, so pausing stops new sounds.
  public stepForest(map:string,dt:number):void{
    this.landscape=map==='pinefall'||map==='ember_shrine'?map:'';
    if(!this.landscape)return;
    this.gustCooldown-=dt;
    if(this.gustCooldown>0)return;
    this.gustCooldown=2+Math.random()*2;
    this.playFieldEffect(this.landscape==='pinefall'?'wind':'leaves',0);
  }

  public playFieldEffect(kind:'smoke'|'flash'|'stun'|'thermite'|'wind'|'leaves',distance:number){
    if(!this.hasAudibleBus('sfx'))return;
    const ctx=this.ensureGraph();
    if(!ctx||!this.noiseBuffer||!this.sfxBus)return;
    const ambient=kind==='wind'||kind==='leaves';
    const [hz,seconds,level]={
      smoke:[2400,2.1,.23],flash:[4200,.52,.34],stun:[210,.83,.65],
      thermite:[3500,4,.28],wind:[530,4.6,.087],leaves:[1680,3.5,.045]
    }[kind];
    const now=ctx.currentTime,stop=now+seconds;
    const noise=ctx.createBufferSource();noise.buffer=this.noiseBuffer;noise.loop=true;
    noise.playbackRate.value=.75+Math.random()*.45;
    const eq=ctx.createBiquadFilter();eq.type='bandpass';
    eq.frequency.setValueAtTime(hz,now);eq.frequency.exponentialRampToValueAtTime(hz*.32,stop);
    eq.Q.value=kind==='flash'?5:.68;
    const env=ctx.createGain(),pan=ctx.createStereoPanner();
    pan.pan.value=ambient?Math.random()-.5:0;
    env.gain.setValueAtTime(0,now);
    env.gain.linearRampToValueAtTime(level/(1+distance*.12),now+(ambient?seconds*.4:.012));
    env.gain.exponentialRampToValueAtTime(.0001,stop);
    noise.connect(eq).connect(env).connect(pan).connect(this.sfxBus);
    noise.start(now);noise.stop(stop);
    if(kind==='stun'||kind==='flash')this.playExplosion(distance+5);
    if(kind==='thermite'){
      for(let i=0;i<25;i++){
        const click=ctx.createBufferSource();
        click.buffer=this.noiseBuffer;
        click.connect(env);click.start(now+i*.15+Math.random()*.12,Math.random(),.014);
      }
    }
  }

  public playGunshot(
    weaponClass: WeaponClass,
    suppressed = false,
    distance = 0,
    weaponId?: string,
    pan=0,
  ): void {
    if (!this.hasAudibleBus('sfx')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.noiseBuffer || !this.sfxBus) return;

    // Realistic inverse-distance volume & atmospheric air-absorption lowpass (farther = quieter & warmer/muffled)
    const maxRange = weaponClass === 'Sniper' || weaponClass === 'Launcher' ? 75 : 52;
    if (distance > maxRange) return;
    const refDist = weaponClass === 'Sniper' || weaponClass === 'Launcher' ? 6.5 : 4.2;
    const distAtten = distance <= 1.2 ? 1.0 : Math.max(0.03, 1 / Math.pow(1 + (distance - 1.2) / refDist, 1.35));
    const airLowpassHz = distance <= 2 ? 18000 : Math.max(950, 14000 / Math.pow(1 + distance * 0.14, 1.15));
    const vol = distAtten * (suppressed ? 0.48 : 0.92);
    const now = ctx.currentTime;
    const pitchJitter = 0.96 + Math.random() * 0.08;

    // Deterministic multi-parameter acoustic fingerprint so all weapons sound distinctly unique
    let idHash = 2166136261;
    if (weaponId) {
      for (let i = 0; i < weaponId.length; i++) {
        idHash ^= weaponId.charCodeAt(i);
        idHash = Math.imul(idHash, 16777619) >>> 0;
      }
    }
    const h1 = (idHash & 0xff) / 255;
    const h2 = ((idHash >>> 8) & 0xff) / 255;
    const h3 = ((idHash >>> 16) & 0xff) / 255;
    const h4 = ((idHash >>> 24) & 0xff) / 255;

    const classProfiles: Record<
      WeaponClass,
      {
        crackHz: number;
        blastHz: number;
        bodyHz: number;
        subHz: number;
        decay: number;
        tail: number;
        mechHz: number;
        drive: number;
        actionDelay?: number;
      }
    > = {
      AR: { crackHz: 2800, blastHz: 960, bodyHz: 155, subHz: 75, decay: 0.125, tail: 0.30, mechHz: 2600, drive: 2.1 },
      SMG: { crackHz: 3300, blastHz: 1280, bodyHz: 210, subHz: 105, decay: 0.075, tail: 0.18, mechHz: 3100, drive: 1.7 },
      Shotgun: { crackHz: 1850, blastHz: 560, bodyHz: 95, subHz: 52, decay: 0.24, tail: 0.45, mechHz: 1800, drive: 3.0, actionDelay: 0.22 },
      LMG: { crackHz: 2450, blastHz: 820, bodyHz: 135, subHz: 68, decay: 0.15, tail: 0.36, mechHz: 2250, drive: 2.5 },
      Sniper: { crackHz: 3100, blastHz: 680, bodyHz: 85, subHz: 46, decay: 0.30, tail: 0.62, mechHz: 2100, drive: 3.4, actionDelay: 0.32 },
      Marksman: { crackHz: 2900, blastHz: 860, bodyHz: 120, subHz: 60, decay: 0.19, tail: 0.40, mechHz: 2400, drive: 2.6 },
      Handgun: { crackHz: 3500, blastHz: 1450, bodyHz: 225, subHz: 115, decay: 0.072, tail: 0.16, mechHz: 3300, drive: 1.8 },
      Launcher: { crackHz: 850, blastHz: 300, bodyHz: 70, subHz: 40, decay: 0.44, tail: 0.58, mechHz: 900, drive: 3.6 },
    };

    const base = { ...classProfiles[weaponClass] };
    if (weaponId) {
      base.crackHz *= 0.85 + h1 * 0.32;
      base.blastHz *= 0.84 + h2 * 0.34;
      base.bodyHz *= 0.86 + (1 - h2) * 0.28;
      base.mechHz *= 0.84 + h3 * 0.34;
      base.decay *= 0.90 + h4 * 0.22;
      base.tail *= 0.88 + h4 * 0.24;
    }

    // Caliber-specific realism tuning for the 16 sculpted flagship weapons
    if (weaponId === 'ar_vx4' || weaponId === 'ar_m16_legacy' || weaponId === 'ar_acr_vanguard') {
      base.crackHz = weaponId === 'ar_m16_legacy' ? 3200 : 2950;
      base.blastHz = 1040;
      base.drive = 2.2;
    } else if (weaponId === 'ar_kestrel47' || weaponId === 'ar_scarab_h' || weaponId === 'ar_fal_osw') {
      base.bodyHz = weaponId === 'ar_kestrel47' ? 120 : 108;
      base.blastHz = weaponId === 'ar_kestrel47' ? 780 : 720;
      base.decay *= 1.15;
      base.tail *= 1.12;
      base.drive = 2.8;
    } else if (weaponId === 'ar_valkyrie_b') {
      base.crackHz = 3150;
      base.blastHz = 1120;
    } else if (weaponId === 'ar_honey_s' || weaponId === 'mr_vss') {
      base.crackHz *= 0.65;
      base.bodyHz *= 0.82;
      base.drive = 1.6;
    } else if (weaponId === 'smg_mp5_k') {
      base.bodyHz = 190;
      base.blastHz = 1180;
    } else if (weaponId === 'smg_vector_k' || weaponId === 'smg_ump45') {
      base.bodyHz = weaponId === 'smg_ump45' ? 150 : 200;
      base.decay = weaponId === 'smg_ump45' ? 0.105 : 0.062;
      base.blastHz = weaponId === 'smg_ump45' ? 920 : 1260;
    } else if (weaponId === 'smg_p90_pdw' || weaponId === 'smg_mp7_pdw') {
      base.crackHz = 3650;
      base.blastHz = 1420;
      base.decay = 0.068;
    } else if (weaponId === 'sr_barrett' || weaponId === 'sr_ax50') {
      base.bodyHz = 62;
      base.subHz = 38;
      base.blastHz = 520;
      base.decay = 0.40;
      base.tail = 0.78;
      base.drive = 3.8;
      base.actionDelay = weaponId === 'sr_barrett' ? undefined : 0.36;
    } else if (weaponId === 'sr_inter' || weaponId === 'sr_l96') {
      base.crackHz = weaponId === 'sr_inter' ? 3400 : 3100;
      base.bodyHz = 78;
      base.drive = 3.3;
      base.actionDelay = 0.34;
    } else if (weaponId === 'sg_aa12'||weaponId==='sg_hail') {
      base.actionDelay = undefined;
      base.bodyHz = 96;
    } else if (weaponId === 'hg_deagle' || weaponId === 'hg_revolver') {
      base.bodyHz = 118;
      base.blastHz = 880;
      base.decay = 0.18;
      base.tail = 0.36;
      base.drive = 2.9;
    }

    const crackHz = base.crackHz * pitchJitter;
    const blastHz = base.blastHz * pitchJitter;

    // Master distance air-absorption filter + warm soft-clipping saturator (zero metallic/laser buzz!)
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.setValueAtTime(airLowpassHz, now);
    airFilter.Q.value = 0.6;
    const stereo=ctx.createStereoPanner();
    stereo.pan.value=Math.max(-1,Math.min(1,pan));
    airFilter.connect(stereo).connect(this.sfxBus);
    if(this.landscape&&!suppressed&&distance<18){
      // A shorter first reflection in the courtyard, longer across the open lake.
      const echo=ctx.createDelay(.4);
      echo.delayTime.value=this.landscape==='pinefall'?.192:.087;
      const tail=ctx.createBiquadFilter();tail.frequency.value=1300;
      const gain=ctx.createGain();gain.gain.value=.135;
      airFilter.connect(echo).connect(tail).connect(gain).connect(this.sfxBus);
    }

    const shaper = ctx.createWaveShaper();
    const drive = suppressed ? Math.max(1.1, base.drive * 0.45) : base.drive;
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 255 - 1;
      curve[i] = Math.tanh(x * drive);
    }
    shaper.curve = curve;
    shaper.connect(airFilter);

    // 1. Dry Supersonic Ballistic Crack (pure broadband high-passed gunpowder snap — zero oscillator!)
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = suppressed ? 'bandpass' : 'bandpass';
    crackFilter.frequency.setValueAtTime(suppressed ? crackHz * 0.55 : crackHz, now);
    crackFilter.Q.value = suppressed ? 1.8 : 0.75;

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(vol * (suppressed ? 0.32 : 0.85), now);
    crackGain.gain.exponentialRampToValueAtTime(0.0008, now + (suppressed ? 0.024 : 0.032));
    crack.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(shaper);
    crack.start(now, Math.random() * 0.4);
    crack.stop(now + 0.042);

    // 2. Muzzle Blast Broadband Powder Body (warm explosive gas expansion, no synth pitch drop)
    const blast = ctx.createBufferSource();
    blast.buffer = this.noiseBuffer;
    const blastFilter = ctx.createBiquadFilter();
    blastFilter.type = 'lowpass';
    blastFilter.frequency.setValueAtTime(suppressed ? blastHz * 0.85 : blastHz * 1.85, now);
    blastFilter.frequency.exponentialRampToValueAtTime(suppressed ? 280 : 170, now + base.decay);
    blastFilter.Q.value = 0.8;

    const blastGain = ctx.createGain();
    blastGain.gain.setValueAtTime(vol * (suppressed ? 0.38 : 0.96), now);
    blastGain.gain.exponentialRampToValueAtTime(0.0008, now + (suppressed ? base.decay * 0.52 : base.decay));
    blast.connect(blastFilter);
    blastFilter.connect(blastGain);
    blastGain.connect(shaper);
    blast.start(now, Math.random() * 0.5);
    blast.stop(now + base.decay + 0.04);

    // 3. Chest-Punch Sub-Bass Air Pressure (pure low-passed noise burst — feels like real recoil thump, zero laser pew!)
    const punch = ctx.createBufferSource();
    punch.buffer = this.noiseBuffer;
    const punchLp = ctx.createBiquadFilter();
    punchLp.type = 'lowpass';
    punchLp.frequency.setValueAtTime(base.bodyHz * 1.15, now);
    punchLp.Q.value = 0.9;

    const punchGain = ctx.createGain();
    punchGain.gain.setValueAtTime(vol * (suppressed ? 0.28 : 1.05), now);
    punchGain.gain.exponentialRampToValueAtTime(0.0008, now + Math.min(0.11, base.decay * 0.65));
    punch.connect(punchLp);
    punchLp.connect(punchGain);
    punchGain.connect(shaper);
    punch.start(now, Math.random() * 0.3);
    punch.stop(now + 0.13);

    // 4. Dry Mechanical Bolt / Receiver Action Clack (pure bandpass noise burst — zero robotic square wave!)
    if (distance < 6) {
      const mech = ctx.createBufferSource();
      mech.buffer = this.noiseBuffer;
      const mechT = now + 0.012;
      const mechFilter = ctx.createBiquadFilter();
      mechFilter.type = 'bandpass';
      mechFilter.frequency.setValueAtTime(base.mechHz * pitchJitter, mechT);
      mechFilter.Q.value = 3.2;

      const mechGain = ctx.createGain();
      mechGain.gain.setValueAtTime(vol * (suppressed ? 0.32 : 0.18), mechT);
      mechGain.gain.exponentialRampToValueAtTime(0.0008, mechT + 0.016);

      mech.connect(mechFilter);
      mechFilter.connect(mechGain);
      mechGain.connect(this.sfxBus);
      mech.start(mechT, Math.random() * 0.5);
      mech.stop(mechT + 0.022);
    }

    // 5. Realistic Outdoor Acoustic Reflection Tail (scales smoothly with distance)
    if (!suppressed) {
      const tail = ctx.createBufferSource();
      tail.buffer = this.noiseBuffer;
      const tailFilter = ctx.createBiquadFilter();
      tailFilter.type = 'bandpass';
      tailFilter.frequency.setValueAtTime(Math.min(airLowpassHz * 0.6, Math.max(300, blastHz * 0.46)), now + 0.035);
      tailFilter.frequency.exponentialRampToValueAtTime(175, now + base.tail);
      tailFilter.Q.value = 0.75;

      const tailGain = ctx.createGain();
      tailGain.gain.setValueAtTime(0.0008, now);
      tailGain.gain.linearRampToValueAtTime(vol * (distance > 10 ? 0.34 : 0.22), now + 0.045);
      tailGain.gain.exponentialRampToValueAtTime(0.0008, now + base.tail);

      tail.connect(tailFilter);
      tailFilter.connect(tailGain);
      tailGain.connect(airFilter);
      tail.start(now + 0.02, Math.random() * 0.5);
      tail.stop(now + base.tail + 0.04);
    }

    // 6. Crisp Mechanical Shotgun Pump-Rack or Bolt-Action Sniper Rechamber (filtered noise, zero synth blip!)
    if (base.actionDelay && distance < 5) {
      const tRack = now + base.actionDelay;
      for (let step = 0; step < 2; step++) {
        const ts = tRack + step * 0.085;
        const rack = ctx.createBufferSource();
        rack.buffer = this.noiseBuffer;
        const rf = ctx.createBiquadFilter();
        rf.type = 'bandpass';
        rf.frequency.setValueAtTime(step === 0 ? 1650 : 2350, ts);
        rf.Q.value = 2.6;
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(vol * 0.24, ts);
        cg.gain.exponentialRampToValueAtTime(0.0008, ts + 0.038);
        rack.connect(rf);
        rf.connect(cg);
        cg.connect(this.sfxBus);
        rack.start(ts, Math.random() * 0.5);
        rack.stop(ts + 0.048);
      }
    }
  }

  public playReload(stage: 'release' | 'out' | 'in' | 'bolt'): void {
    if (!this.hasAudibleBus('sfx')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;

    const addClick = (at: number, f0: number, f1: number, dur: number, vol: number, wave: OscillatorType = 'triangle') => {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(f0, at);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
      osc.connect(g);
      g.connect(this.sfxBus!);
      osc.start(at);
      osc.stop(at + dur + 0.01);
    };

    const addFriction = (at: number, f0: number, f1: number, dur: number, vol: number, q = 2.4) => {
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f0, at);
      bp.frequency.exponentialRampToValueAtTime(Math.max(120, f1), at + dur);
      bp.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, at);
      g.gain.linearRampToValueAtTime(vol, at + Math.min(0.015, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus!);
      src.start(at);
      src.stop(at + dur + 0.015);
    };

    if (stage === 'release') {
      // Crisp mag-release button click + spring latch tick
      addClick(now, 2400, 1150, 0.028, 0.28, 'square');
      addFriction(now + 0.005, 3200, 1800, 0.032, 0.16, 4.0);
    } else if (stage === 'out') {
      // Hollow magazine slide out of receiver well
      addFriction(now, 1450, 620, 0.11, 0.28, 2.2);
      addClick(now + 0.012, 540, 290, 0.065, 0.24, 'triangle');
      addClick(now + 0.075, 920, 480, 0.03, 0.16, 'sine');
    } else if (stage === 'in') {
      // Magazine slide in + firm palm slap thud + crisp locking click
      addFriction(now, 720, 1650, 0.085, 0.25, 2.0);
      addClick(now + 0.048, 210, 72, 0.075, 0.42, 'triangle');
      addClick(now + 0.056, 1750, 880, 0.034, 0.3, 'square');
      addFriction(now + 0.05, 2600, 1400, 0.04, 0.2, 3.0);
    } else {
      // Bolt / slide rack: metallic pull back then crisp forward lock
      addFriction(now, 2100, 3100, 0.068, 0.28, 2.8);
      addClick(now + 0.015, 1320, 740, 0.042, 0.24, 'sawtooth');
      addFriction(now + 0.092, 3400, 1500, 0.06, 0.32, 2.6);
      addClick(now + 0.1, 1850, 620, 0.048, 0.34, 'triangle');
      addClick(now + 0.105, 340, 120, 0.055, 0.28, 'triangle');
    }
  }

  public playShellBounce(surface: 'concrete' | 'metal' | 'dirt' = 'concrete', distance = 1.2): void {
    if (!this.hasAudibleBus('sfx')) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastShellBounceMs < 34) return;
    this.lastShellBounceMs = nowMs;

    const ctx = this.ensureGraph();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;

    const atten = Math.max(0.15, 1 / (1 + distance * 0.25));
    const surfaceMult = surface === 'metal' ? 1.18 : surface === 'dirt' ? 0.55 : 0.95;
    const baseGain = 0.072 * atten * surfaceMult;

    // Realistic brass casing metallic partials (inharmonic ring)
    const jitter = 0.92 + Math.random() * 0.18;
    const partials =
      surface === 'metal'
        ? [4600, 7150, 9850]
        : surface === 'dirt'
        ? [2850, 4420]
        : [3950, 6320, 8640];

    partials.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f = freq * jitter;
      const decay = idx === 0 ? 0.052 : idx === 1 ? 0.036 : 0.022;
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + decay);

      const g = ctx.createGain();
      const partialVol = baseGain * (idx === 0 ? 1.0 : idx === 1 ? 0.62 : 0.34);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(partialVol, now + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0004, now + decay);

      osc.connect(g);
      g.connect(this.sfxBus!);
      osc.start(now);
      osc.stop(now + decay + 0.008);
    });
  }

  public playJetFlyover(): void {
    if (!this.hasAudibleBus('sfx')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.noiseBuffer || !this.sfxBus) return;
    const now = ctx.currentTime;
    const dur = 2.35;

    // 1. Afterburner jet roar with Doppler bandpass sweep
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(360, now);
    bp.frequency.exponentialRampToValueAtTime(1650, now + 1.05);
    bp.frequency.exponentialRampToValueAtTime(240, now + dur);
    bp.Q.value = 1.15;

    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.001, now);
    roarGain.gain.exponentialRampToValueAtTime(0.68, now + 0.95);
    roarGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(roarGain);
    roarGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + dur + 0.05);

    // 2. Low supersonic rumble body
    const sub = ctx.createOscillator();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(92, now);
    sub.frequency.exponentialRampToValueAtTime(132, now + 1.0);
    sub.frequency.exponentialRampToValueAtTime(52, now + dur);

    const subLp = ctx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.setValueAtTime(220, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.28, now + 0.95);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    sub.connect(subLp);
    subLp.connect(subGain);
    subGain.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + dur + 0.05);

    // 3. High turbine compressor whine Doppler pitch-drop
    const whine = ctx.createOscillator();
    whine.type = 'sine';
    whine.frequency.setValueAtTime(1850, now);
    whine.frequency.exponentialRampToValueAtTime(2280, now + 0.92);
    whine.frequency.exponentialRampToValueAtTime(760, now + dur);

    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.001, now);
    wg.gain.linearRampToValueAtTime(0.09, now + 0.92);
    wg.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    whine.connect(wg);
    wg.connect(this.sfxBus);
    whine.start(now);
    whine.stop(now + dur + 0.05);
  }

  public playKillstreakActivated(kind: KillstreakId): void {
    if (!this.hasAudibleBus('announcer')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.announcerBus) return;
    const now = ctx.currentTime;
    const bus = this.announcerBus;

    this.playRadioSquelch(ctx, bus, now, 0.14);

    const notes =
      kind === 'uav'
        ? [880, 1318.5, 1760]
        : kind === 'counter_uav'
        ? [660, 523.25, 987.77]
        : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((hz, idx) => {
      const t0 = now + 0.03 + idx * 0.065;
      const osc = ctx.createOscillator();
      osc.type = kind === 'counter_uav' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(hz, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.24, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);

      osc.connect(g);
      g.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });

    if (kind === 'airstrike') {
      this.playJetFlyover();
    }
  }

  public playMedalStinger(medal: MedalId): void {
    if (!this.hasAudibleBus('ui')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const bus = this.uiBus;

    const patterns: Record<MedalId, number[]> = {
      headshot: [1318.5, 1975.5],
      double_kill: [659.25, 880, 1174.66],
      triple_kill: [659.25, 880, 1174.66, 1567.98],
      bloodthirsty: [587.33, 880, 1174.66, 1760],
      one_shot: [1046.5, 1567.98],
      longshot: [783.99, 1174.66, 1567.98],
      revenge: [523.25, 783.99, 1046.5],
    };

    const notes = patterns[medal] ?? [880, 1318.5];
    notes.forEach((hz, idx) => {
      const t0 = now + idx * 0.048;
      const osc = ctx.createOscillator();
      osc.type = medal === 'bloodthirsty' || medal === 'triple_kill' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(hz, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.18);

      osc.connect(g);
      g.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.2);
    });
  }

  public playMeleeSwing(hit = false): void {
    if (!this.hasAudibleBus('sfx')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.noiseBuffer || !this.sfxBus) return;
    const now = ctx.currentTime;

    // Air slash whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.13);
    bp.Q.value = 1.4;

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.45, now + 0.025);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.15);

    // Low kinetic lunge thump (stronger if melee connects)
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hit ? 190 : 140, now + 0.015);
    osc.frequency.exponentialRampToValueAtTime(42, now + (hit ? 0.13 : 0.09));

    const og = ctx.createGain();
    og.gain.setValueAtTime(hit ? 0.65 : 0.24, now + 0.015);
    og.gain.exponentialRampToValueAtTime(0.001, now + (hit ? 0.14 : 0.1));

    osc.connect(og);
    og.connect(this.sfxBus);
    osc.start(now + 0.015);
    osc.stop(now + (hit ? 0.15 : 0.11));
  }

  public playExplosion(distance = 0): void {
    if (!this.hasAudibleBus('sfx')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.noiseBuffer || !this.sfxBus) return;
    if (distance > 85) return;
    const atten = distance <= 2 ? 1 : Math.max(0.05, 1 / Math.pow(1 + (distance - 2) / 7.5, 1.3));
    const airLpHz = distance <= 3 ? 18000 : Math.max(650, 11000 / Math.pow(1 + distance * 0.12, 1.15));
    const vol = atten * 0.95;
    const now = ctx.currentTime;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.setValueAtTime(airLpHz, now);
    airFilter.connect(this.sfxBus);

    // 1. Supersonic initial detonation crack (high-impact transient burst)
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const crackHp = ctx.createBiquadFilter();
    crackHp.type = 'bandpass';
    crackHp.frequency.setValueAtTime(1450, now);
    crackHp.Q.value = 0.7;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(vol * 0.9, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    crack.connect(crackHp);
    crackHp.connect(crackGain);
    crackGain.connect(airFilter);
    crack.start(now);
    crack.stop(now + 0.16);

    // 2. Rolling low-pass concussion boom & tail
    const boom = ctx.createBufferSource();
    boom.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(680, now);
    lp.frequency.exponentialRampToValueAtTime(48, now + 1.25);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(vol * 1.05, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    boom.connect(lp);
    lp.connect(bg);
    bg.connect(airFilter);
    boom.start(now);
    boom.stop(now + 1.4);

    // 3. Chest-rattling sub-bass air-pressure shockwave (pure low-passed noise — zero synthetic oscillator tone)
    const subNoise = ctx.createBufferSource();
    subNoise.buffer = this.noiseBuffer;
    const subLp = ctx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.setValueAtTime(115, now);
    subLp.frequency.exponentialRampToValueAtTime(28, now + 0.58);
    subLp.Q.value = 1.1;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(vol * 1.15, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
    subNoise.connect(subLp);
    subLp.connect(sg);
    sg.connect(airFilter);
    subNoise.start(now, Math.random() * 0.35);
    subNoise.stop(now + 0.68);

    // 4. Scattered shrapnel / gravel debris crackles after blast (only audible within 24m)
    if (distance < 24) {
      for (let i = 0; i < 4; i++) {
        const delay = 0.09 + i * 0.11 + Math.random() * 0.05;
        const deb = ctx.createBufferSource();
        deb.buffer = this.noiseBuffer;
        const df = ctx.createBiquadFilter();
        df.type = 'bandpass';
        df.frequency.setValueAtTime(900 + Math.random() * 1600, now + delay);
        df.Q.value = 1.6;
        const dg = ctx.createGain();
        dg.gain.setValueAtTime(vol * (0.22 - i * 0.035), now + delay);
        dg.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.12);
        deb.connect(df);
        df.connect(dg);
        dg.connect(airFilter);
        deb.start(now + delay);
        deb.stop(now + delay + 0.14);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Footsteps & Movement Bus (footstepsBus) — Distance-Aware 3D Attenuation
  // ---------------------------------------------------------------------------
  public playFootstep(surface: 'concrete' | 'metal' | 'dirt', sprinting = false, distance = 0): void {
    if (!this.hasAudibleBus('footsteps')) return;
    if (distance > 24) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.noiseBuffer || !this.footstepsBus) return;
    const distAtten = distance <= 1 ? 1.0 : Math.max(0.04, 1 / Math.pow(1 + (distance - 1) / 3.8, 1.45));
    const vol = (sprinting ? 0.38 : 0.24) * distAtten;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const distMuffle = distance <= 2 ? 1.0 : Math.max(0.45, 1 / (1 + distance * 0.04));
    const baseHz = (surface === 'metal' ? 980 : surface === 'dirt' ? 420 : 620) * distMuffle;
    filter.frequency.setValueAtTime(baseHz * (0.9 + Math.random() * 0.2), now);
    filter.Q.value = surface === 'metal' ? 3.5 : 1.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.footstepsBus);
    src.start(now);
    src.stop(now + 0.08);
  }

  public playSlide(): void {
    if (!this.hasAudibleBus('footsteps')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.noiseBuffer || !this.footstepsBus) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.32);
    filter.Q.value = 0.9;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.footstepsBus);
    src.start(now);
    src.stop(now + 0.36);
  }

  // ---------------------------------------------------------------------------
  // UI / Hitmarkers / Progression Fanfare Bus (uiBus)
  // ---------------------------------------------------------------------------
  public playHitMarker(type: 'hit' | 'headshot' | 'kill'): void {
    if (!this.hasAudibleBus('ui')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    if (type === 'headshot') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1950, now);
      osc.frequency.exponentialRampToValueAtTime(2850, now + 0.06);
      g.gain.setValueAtTime(0.42, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(this.uiBus);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'kill') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.setValueAtTime(1580, now + 0.045);
      g.gain.setValueAtTime(0.36, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(this.uiBus);
      osc.start(now);
      osc.stop(now + 0.17);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.032);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(g);
      g.connect(this.uiBus);
      osc.start(now);
      osc.stop(now + 0.045);
    }
  }

  public playUiClick(): void {
    if (!this.hasAudibleBus('ui')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.03);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(g);
    g.connect(this.uiBus);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playLevelUpStinger(): void {
    if (!this.hasAudibleBus('ui')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    // Crisp ascending tactical promotion arpeggio (D5 -> F#5 -> A5 -> D6)
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((hz, idx) => {
      const t0 = now + idx * 0.075;
      const osc = ctx.createOscillator();
      osc.type = idx === notes.length - 1 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(hz, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.34 : 0.24, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + (idx === notes.length - 1 ? 0.55 : 0.24));

      osc.connect(g);
      g.connect(this.uiBus!);
      osc.start(t0);
      osc.stop(t0 + 0.58);
    });
  }

  public playPrestigeFanfare(): void {
    if (!this.hasAudibleBus('ui')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    // Grand multi-voice tactical brass-synth chord progression (D -> A -> D major octave)
    const chords: { delay: number; dur: number; freqs: number[] }[] = [
      { delay: 0.0, dur: 0.32, freqs: [293.66, 440.0, 587.33] },
      { delay: 0.22, dur: 0.34, freqs: [329.63, 493.88, 659.25] },
      { delay: 0.44, dur: 0.95, freqs: [293.66, 440.0, 587.33, 739.99, 1174.66] },
    ];

    for (const chord of chords) {
      const t0 = now + chord.delay;
      for (const hz of chord.freqs) {
        const osc = ctx.createOscillator();
        osc.type = hz < 400 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(hz, t0);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2200, t0);
        lp.frequency.exponentialRampToValueAtTime(950, t0 + chord.dur);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.14, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + chord.dur);

        osc.connect(lp);
        lp.connect(g);
        g.connect(this.uiBus);
        osc.start(t0);
        osc.stop(t0 + chord.dur + 0.04);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Announcer, Radio Callouts & Bomb Beeps Bus (announcerBus)
  // ---------------------------------------------------------------------------
  public playBombBeep(urgent = false): void {
    if (!this.hasAudibleBus('announcer')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.announcerBus) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(urgent ? 2400 : 1800, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.announcerBus);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playAnnouncerStinger(kind: 'start' | 'capture' | 'victory' | 'defeat'): void {
    if (!this.hasAudibleBus('announcer')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.announcerBus) return;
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
      g.gain.linearRampToValueAtTime(0.32, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(g);
      g.connect(this.announcerBus!);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  }

  public playAnnouncerCallout(key: AnnouncerCalloutKey): void {
    if (!this.hasAudibleBus('announcer')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.announcerBus) return;

    // Manifest-gated fetch: NEVER request /assets/audio/announcer/*.mp3 unless listed in manifest.json
    if (hasAudioAsset(key)) {
      const cached = this.announcerCache.get(key);
      if (cached) {
        this.playBufferOnBus(ctx, cached, this.announcerBus, 0.92);
        return;
      }
      void this.loadAnnouncerBuffer(ctx, key).then((buffer) => {
        if (!this.hasAudibleBus('announcer') || !this.ctx || !this.announcerBus) return;
        if (buffer) {
          this.playBufferOnBus(this.ctx, buffer, this.announcerBus, 0.92);
        } else {
          this.playProceduralCalloutStinger(key);
        }
      });
      return;
    }

    this.playProceduralCalloutStinger(key);
  }

  private async loadAnnouncerBuffer(ctx: AudioContext, key: AnnouncerCalloutKey): Promise<AudioBuffer | null> {
    const existing = this.announcerLoading.get(key);
    if (existing) return existing;

    const promise = (async () => {
      const urls = getAudioAssetUrls(key);
      for (const url of [urls.mp3, urls.ogg]) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const arrayBuf = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
          this.announcerCache.set(key, decoded);
          return decoded;
        } catch {
          // Try next codec or fall back to procedural stinger
        }
      }
      return null;
    })().finally(() => {
      this.announcerLoading.delete(key);
    });

    this.announcerLoading.set(key, promise);
    return promise;
  }

  private playBufferOnBus(ctx: AudioContext, buffer: AudioBuffer, bus: GainNode, gainLevel: number): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainLevel, ctx.currentTime);
    src.connect(g);
    g.connect(bus);
    src.start(ctx.currentTime);
  }

  private playRadioSquelch(ctx: AudioContext, bus: GainNode, atTime: number, level = 0.14): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, atTime);
    bp.Q.value = 3.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, atTime);
    g.gain.linearRampToValueAtTime(level, atTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, atTime + 0.048);

    src.connect(bp);
    bp.connect(g);
    g.connect(bus);
    src.start(atTime);
    src.stop(atTime + 0.055);
  }

  private playProceduralCalloutStinger(key: AnnouncerCalloutKey): void {
    if (!this.hasAudibleBus('announcer')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.announcerBus) return;
    const now = ctx.currentTime;
    const bus = this.announcerBus;

    this.playRadioSquelch(ctx, bus, now, 0.12);

    const scheduleNotes = (
      notes: number[],
      spacing: number,
      duration: number,
      wave: OscillatorType = 'triangle',
      gainVal = 0.26,
      startOffset = 0.035,
    ) => {
      notes.forEach((hz, idx) => {
        const t0 = now + startOffset + idx * spacing;
        const osc = ctx.createOscillator();
        osc.type = wave;
        osc.frequency.setValueAtTime(hz, t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(gainVal, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

        osc.connect(g);
        g.connect(bus);
        osc.start(t0);
        osc.stop(t0 + duration + 0.03);
      });
    };

    switch (key) {
      case 'match_won':
        scheduleNotes([440, 554.37, 659.25, 880], 0.1, 0.34, 'triangle', 0.3);
        break;
      case 'match_lost':
        scheduleNotes([392, 349.23, 311.13, 261.63], 0.12, 0.34, 'triangle', 0.28);
        break;
      case 'bomb_planted':
        scheduleNotes([1180, 1560, 1180, 1560], 0.085, 0.12, 'sawtooth', 0.22);
        break;
      case 'bomb_defused':
        scheduleNotes([659.25, 587.33, 783.99, 1046.5], 0.08, 0.26, 'sine', 0.26);
        break;
      case 'headshot':
        scheduleNotes([1480, 2217.46], 0.055, 0.16, 'sine', 0.22);
        break;
      case 'double_kill':
        scheduleNotes([740, 987.77], 0.07, 0.2, 'triangle', 0.26);
        break;
      case 'multi_kill':
        scheduleNotes([740, 987.77, 1318.51, 1480], 0.065, 0.24, 'triangle', 0.28);
        break;
      case 'level_up':
        scheduleNotes([880, 1174.66], 0.09, 0.26, 'sine', 0.22);
        break;
      case 'prestige':
        scheduleNotes([587.33, 880, 1174.66, 1479.98], 0.09, 0.38, 'triangle', 0.26);
        break;
      case 'snd':
        scheduleNotes([293.66, 349.23, 440], 0.11, 0.26, 'triangle', 0.26);
        break;
      case 'domination':
        scheduleNotes([329.63, 440, 659.25], 0.1, 0.26, 'triangle', 0.26);
        break;
      case 'hardpoint':
        scheduleNotes([349.23, 440, 523.25], 0.1, 0.26, 'triangle', 0.26);
        break;
      case 'ffa':
        scheduleNotes([392, 493.88, 587.33], 0.095, 0.24, 'triangle', 0.26);
        break;
      case 'tdm':
      default:
        scheduleNotes([330, 440, 523.25], 0.1, 0.26, 'triangle', 0.26);
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // Audio Settings Calibration Test Sequence (all primary buses)
  // ---------------------------------------------------------------------------
  public playTestSound(): void {
    this.unlock();
    if (this.isMuted() || this.config.masterVolume <= 0.001) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;

    // 1. Subtle tactical boot step (footstepsBus)
    this.playFootstep('concrete', true);

    // 2. Crisp rifle crack (sfxBus)
    setTimeout(() => {
      this.playGunshot('AR', false, 6);
    }, 180);

    // 3. Crisp hitmarker ping (uiBus)
    setTimeout(() => {
      this.playHitMarker('headshot');
    }, 410);

    // 4. Clean tactical radio confirmation chime (announcerBus)
    setTimeout(() => {
      this.playAnnouncerStinger('capture');
    }, 580);
  }
}

export const soundEngine = new TacticalAudioEngine();
