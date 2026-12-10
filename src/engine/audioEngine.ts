/**
 * Complete Procedural Web Audio API sound engine for Clear the Forest.
 * Covers ambient wind, 2-stroke chainsaw (idle/rev/load/overheat),
 * Harvester diesel & track clatter, axe chops, log pickup/offload, jump/land,
 * drone cuts, tree falls, coins, upgrades, and subtle UI alerts.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  // Continuous Harvester diesel + track clatter
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private trackOsc: OscillatorNode | null = null;
  private trackGain: GainNode | null = null;

  // Continuous 2-stroke Chainsaw engine (idle -> rev -> loaded cut)
  private sawOsc: OscillatorNode | null = null;
  private sawFilter: BiquadFilterNode | null = null;
  private sawGain: GainNode | null = null;

  // Continuous liquid fuel pouring / pump flow
  private fuelNoiseFilter: BiquadFilterNode | null = null;
  private fuelNoiseGain: GainNode | null = null;
  private pumpHumOsc: OscillatorNode | null = null;
  private pumpHumGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.65;
  private muted = false;
  private unlocked = false;

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(ctx.destination);
      this.masterGain = master;

      // 2-second reusable brown-tinted noise buffer
      const length = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        data[i] = last * 3.2;
      }
      this.noiseBuffer = buf;

      // 1. Ambient forest wind loop
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 320;
      windFilter.Q.value = 0.85;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.085;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();

      this.windFilter = windFilter;
      this.windGain = windGain;

      // 2. Harvester diesel engine + caterpillar track clatter
      const engOsc = ctx.createOscillator();
      engOsc.type = 'sawtooth';
      engOsc.frequency.value = 44;

      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 140;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0001;

      engOsc.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);
      engOsc.start();

      this.engineOsc = engOsc;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      const trackOsc = ctx.createOscillator();
      trackOsc.type = 'square';
      trackOsc.frequency.value = 24;

      const trackFilter = ctx.createBiquadFilter();
      trackFilter.type = 'bandpass';
      trackFilter.frequency.value = 180;
      trackFilter.Q.value = 2.0;

      const trackGain = ctx.createGain();
      trackGain.gain.value = 0.0001;

      trackOsc.connect(trackFilter);
      trackFilter.connect(trackGain);
      trackGain.connect(master);
      trackOsc.start();

      this.trackOsc = trackOsc;
      this.trackGain = trackGain;

      // 3. Continuous 2-stroke Chainsaw engine (idle -> rev -> loaded)
      const sawOsc = ctx.createOscillator();
      sawOsc.type = 'sawtooth';
      sawOsc.frequency.value = 54;

      const sawFilter = ctx.createBiquadFilter();
      sawFilter.type = 'bandpass';
      sawFilter.frequency.value = 420;
      sawFilter.Q.value = 1.4;

      const sawGain = ctx.createGain();
      sawGain.gain.value = 0.0001;

      sawOsc.connect(sawFilter);
      sawFilter.connect(sawGain);
      sawGain.connect(master);
      sawOsc.start();

      this.sawOsc = sawOsc;
      this.sawFilter = sawFilter;
      this.sawGain = sawGain;

      // 4. Continuous fuel pour / station pump flow
      const fuelSrc = ctx.createBufferSource();
      fuelSrc.buffer = buf;
      fuelSrc.loop = true;

      const fuelFilter = ctx.createBiquadFilter();
      fuelFilter.type = 'bandpass';
      fuelFilter.frequency.value = 680;
      fuelFilter.Q.value = 2.6;

      const fuelGain = ctx.createGain();
      fuelGain.gain.value = 0.0001;

      fuelSrc.connect(fuelFilter);
      fuelFilter.connect(fuelGain);
      fuelGain.connect(master);
      fuelSrc.start();

      this.fuelNoiseFilter = fuelFilter;
      this.fuelNoiseGain = fuelGain;

      const pumpOsc = ctx.createOscillator();
      pumpOsc.type = 'triangle';
      pumpOsc.frequency.value = 92;

      const pumpGain = ctx.createGain();
      pumpGain.gain.value = 0.0001;

      pumpOsc.connect(pumpGain);
      pumpGain.connect(master);
      pumpOsc.start();

      this.pumpHumOsc = pumpOsc;
      this.pumpHumGain = pumpGain;

      this.unlocked = true;
    } catch {
      // AudioContext unavailable or blocked
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.03
      );
    }
  }

  public updateWind(elapsedTime: number): void {
    if (!this.windFilter || !this.windGain || !this.ctx) return;
    const freq = 270 + Math.sin(elapsedTime * 0.35) * 90 + Math.cos(elapsedTime * 0.17) * 40;
    this.windFilter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.2);
  }

  public updateChainsawAudio(
    equipped: boolean,
    revving: boolean,
    loaded: boolean,
    overheated: boolean,
    tier: number
  ): void {
    if (!this.ctx || !this.sawOsc || !this.sawFilter || !this.sawGain) return;
    const now = this.ctx.currentTime;

    if (!equipped || this.muted || overheated) {
      this.sawGain.gain.setTargetAtTime(0.0001, now, 0.06);
      return;
    }

    const tierOffset = (tier - 3) * 14;
    if (revving) {
      const targetFreq = (loaded ? 96 : 126) + tierOffset;
      const targetFilter = (loaded ? 620 : 880) + tierOffset * 8;
      const targetGain = loaded ? 0.11 : 0.075;
      this.sawOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
      this.sawFilter.frequency.setTargetAtTime(targetFilter, now, 0.05);
      this.sawGain.gain.setTargetAtTime(targetGain, now, 0.04);
    } else {
      // Quiet 2-stroke idle purr when chainsaw is held at rest
      this.sawOsc.frequency.setTargetAtTime(48 + tierOffset * 0.4, now, 0.08);
      this.sawFilter.frequency.setTargetAtTime(260, now, 0.08);
      this.sawGain.gain.setTargetAtTime(0.018, now, 0.08);
    }
  }

  public updateHarvesterEngine(active: boolean, throttle: number, turning = false): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.trackGain) this.trackGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }
    const clamped = Math.max(0, Math.min(1.5, throttle));
    this.engineGain.gain.setTargetAtTime(0.095 + clamped * 0.055, now, 0.08);
    this.engineOsc.frequency.setTargetAtTime(40 + clamped * 36, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(125 + clamped * 125, now, 0.08);

    if (this.trackGain && this.trackOsc) {
      const moving = clamped > 0.08 || turning;
      this.trackGain.gain.setTargetAtTime(moving ? 0.042 + clamped * 0.025 : 0.0001, now, 0.06);
      this.trackOsc.frequency.setTargetAtTime(18 + clamped * 18 + (turning ? 5 : 0), now, 0.06);
    }
  }

  public playAxeChop(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.09);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 1.4;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.18, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.masterGain);
      src.start(now, Math.random() * 1.2, 0.07);
    }
  }

  public playChainsawCut(tier: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    const baseFreq = tier >= 5 ? 115 : tier === 4 ? 96 : 82;
    osc.frequency.setValueAtTime(baseFreq + Math.random() * 14, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 1.15, now + 0.1);

    filter.type = 'bandpass';
    filter.frequency.value = 540 + tier * 65;
    filter.Q.value = 1.3;

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playHarvesterCut(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.15);

    filter.type = 'lowpass';
    filter.frequency.value = 620;

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playOverheatHiss(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1600;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.8, 0.45);
  }

  public playLogPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.065);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playLogOffload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.07);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playJump(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(245, now + 0.09);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playLand(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.08);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playDroneCutPulse(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.08);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playWarningBeep(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.setValueAtTime(349.23, now + 0.08);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playTreeFallThud(heavy = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 82 : 108, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + (heavy ? 0.34 : 0.22));

    gain.gain.setValueAtTime(heavy ? 0.42 : 0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.38 : 0.25));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 780;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.16, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.masterGain);
      src.start(now, Math.random(), 0.3);
    }
  }

  public playCoinChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(987.77, now);
    osc.frequency.setValueAtTime(1318.51, now + 0.055);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playUpgradeChime(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.07);
    osc.frequency.setValueAtTime(783.99, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.15, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public updateFuelPourAudio(active: boolean, mode: 'jerrycan' | 'pump', elapsedTime = 0): void {
    if (!this.ctx || !this.fuelNoiseGain || !this.fuelNoiseFilter) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.fuelNoiseGain.gain.setTargetAtTime(0.0001, now, 0.06);
      if (this.pumpHumGain) this.pumpHumGain.gain.setTargetAtTime(0.0001, now, 0.06);
      return;
    }

    if (mode === 'jerrycan') {
      // Gentle rhythmic glugging filter sweep
      const glug = 520 + Math.sin(elapsedTime * 16) * 180 + Math.cos(elapsedTime * 9) * 75;
      this.fuelNoiseFilter.frequency.setTargetAtTime(glug, now, 0.04);
      this.fuelNoiseGain.gain.setTargetAtTime(0.16, now, 0.05);
      if (this.pumpHumGain) this.pumpHumGain.gain.setTargetAtTime(0.0001, now, 0.06);
    } else {
      // Pressurized dispenser flow + low electric pump hum
      const rush = 840 + Math.sin(elapsedTime * 11) * 90;
      this.fuelNoiseFilter.frequency.setTargetAtTime(rush, now, 0.05);
      this.fuelNoiseGain.gain.setTargetAtTime(0.14, now, 0.05);
      if (this.pumpHumGain && this.pumpHumOsc) {
        this.pumpHumOsc.frequency.setTargetAtTime(98 + Math.sin(elapsedTime * 5) * 3, now, 0.05);
        this.pumpHumGain.gain.setTargetAtTime(0.045, now, 0.05);
      }
    }
  }

  public playNozzleClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.045);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playTeaSip(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.25);
    filter.Q.value = 3.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.45);
  }
}

export const audioEngine = new AudioEngine();
