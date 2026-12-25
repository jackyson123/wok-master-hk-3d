/**
 * Web Audio synthesised sound for Wok Master HK 3D — everything is generated at runtime
 * (oscillators + filtered noise), no audio files. Includes the roaring gas burner bed whose
 * gain follows the heat bar, the metallic "鏘" wok toss, ingredient sizzle, fever chimes and
 * the burn hiss. Mute toggle supported.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private burnerGain: GainNode | null = null;
  private burnerFilter: BiquadFilterNode | null = null;
  private sizzleGain: GainNode | null = null;
  private sizzleFilter: BiquadFilterNode | null = null;

  private mutedFlag = false;
  private heatTarget = 0.3;
  private heatLevel = 0.3;
  private started = false;

  get muted(): boolean {
    return this.mutedFlag;
  }

  /** Must be called from a user gesture (click / key / touch). Safe to call repeatedly. */
  unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.mutedFlag ? 0 : 0.85;
      this.master.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 1.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this.startBurnerBed();
    }
    if (this.ctx.state === "suspended") {
      try {
        void this.ctx.resume().catch(() => {
          // headless / no audio device — stay silent without throwing
        });
      } catch {
        // ignore
      }
    }
  }

  private startBurnerBed(): void {
    if (!this.ctx || !this.master || !this.noiseBuf || this.burnerGain) return;
    // roaring gas flare: looping noise through a resonant low-pass with a slow flicker LFO
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;

    const lfo = this.ctx.createOscillator();
    lfo.type = "sawtooth";
    lfo.frequency.value = 13;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);

    // deep gas rumble
    const rumble = this.ctx.createOscillator();
    rumble.type = "sine";
    rumble.frequency.value = 58;
    const rumbleGain = this.ctx.createGain();
    rumbleGain.gain.value = 0.035;
    rumble.connect(rumbleGain);
    rumbleGain.connect(gain);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
    lfo.start();
    rumble.start();

    this.burnerGain = gain;
    this.burnerFilter = filter;

    // sizzle layer: high-passed noise that gets louder as the wok heats up
    const sizzle = this.ctx.createBufferSource();
    sizzle.buffer = this.noiseBuf;
    sizzle.loop = true;
    const sfilter = this.ctx.createBiquadFilter();
    sfilter.type = "bandpass";
    sfilter.frequency.value = 3200;
    sfilter.Q.value = 0.7;
    const sgain = this.ctx.createGain();
    sgain.gain.value = 0.012;
    sizzle.connect(sfilter);
    sfilter.connect(sgain);
    sgain.connect(this.master);
    sizzle.start();
    this.sizzleGain = sgain;
    this.sizzleFilter = sfilter;
    this.started = true;
  }

  setMuted(muted: boolean): void {
    this.mutedFlag = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.03);
    }
  }

  /** Called every frame: the burner bed follows the heat bar. */
  setHeat(heat: number, fever = false): void {
    this.heatTarget = Math.max(0, Math.min(1, heat));
    if (!this.ctx || !this.burnerGain || !this.burnerFilter || !this.sizzleGain || !this.sizzleFilter) return;
    this.heatLevel += (this.heatTarget - this.heatLevel) * 0.08;
    const h = this.heatLevel;
    const t = this.ctx.currentTime;
    this.burnerGain.gain.setTargetAtTime(0.03 + h * 0.09 + (fever ? 0.03 : 0), t, 0.08);
    this.burnerFilter.frequency.setTargetAtTime(260 + h * 900 + (fever ? 350 : 0), t, 0.08);
    this.sizzleGain.gain.setTargetAtTime(0.006 + h * 0.03 + (fever ? 0.01 : 0), t, 0.08);
    this.sizzleFilter.frequency.setTargetAtTime(2400 + h * 2600, t, 0.1);
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    slideTo?: number,
    delay = 0,
    attack = 0.005,
  ): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  private noise(
    dur: number,
    filterFreq: number,
    gain: number,
    delay = 0,
    filterType: BiquadFilterType = "bandpass",
    q = 0.8,
  ): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /* ------------------------------------------------------------------ game sounds */

  /** 鏘 — the cast-iron wok flick, with a brighter chime for a golden-zone toss. */
  toss(zone: "early" | "golden" | "over" | "empty"): void {
    const base = zone === "golden" ? 560 : 430;
    this.tone(base, 0.16, "triangle", 0.16, base * 0.92);
    this.tone(base * 1.52, 0.22, "sine", 0.11);
    this.tone(base * 2.41, 0.3, "sine", 0.07);
    this.noise(0.12, 3400, 0.08, 0, "bandpass", 1.1);
    if (zone === "golden") {
      this.tone(880, 0.14, "sine", 0.07, undefined, 0.03);
      this.tone(1320, 0.2, "sine", 0.07, undefined, 0.09);
      this.tone(1760, 0.26, "sine", 0.05, undefined, 0.15);
    } else if (zone === "over") {
      this.tone(220, 0.16, "sawtooth", 0.04, 180);
    }
  }

  /** 滋滋 — an ingredient landing in the hot oil. */
  catch(combo: number): void {
    this.noise(0.09, 3600 + Math.min(combo, 30) * 40, 0.06, 0, "bandpass", 0.9);
    const f = 150 + Math.min(combo, 20) * 8;
    this.tone(f, 0.07, "sine", 0.06, f * 0.7);
    if (combo > 0 && combo % 8 === 0) {
      this.tone(660 + Math.min(combo, 40) * 6, 0.14, "triangle", 0.07);
    }
  }

  miss(): void {
    this.tone(420, 0.18, "sine", 0.06, 180);
    this.noise(0.1, 900, 0.04, 0, "lowpass", 0.6);
  }

  /** 🔥 鑊氣爆發 — bright bell arpeggio + shimmer. */
  fever(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0];
    notes.forEach((f, i) => {
      this.tone(f, 0.34, "sine", 0.1, undefined, i * 0.055);
      this.tone(f * 2, 0.24, "triangle", 0.035, undefined, i * 0.055);
    });
    this.noise(0.5, 5200, 0.06, 0.05, "highpass", 0.5);
  }

  feverEnd(): void {
    this.tone(880, 0.18, "sine", 0.07, 660);
    this.tone(660, 0.3, "sine", 0.06, 440, 0.12);
  }

  /** 燶底 — angry hiss + low buzzer. */
  burn(): void {
    this.noise(0.42, 5200, 0.09, 0, "highpass", 0.5);
    this.tone(98, 0.32, "sawtooth", 0.09, 70);
    this.tone(147, 0.24, "square", 0.04, 110, 0.04);
  }

  plate(): void {
    this.tone(659.25, 0.2, "triangle", 0.1);
    this.tone(987.77, 0.28, "sine", 0.09, undefined, 0.08);
    this.noise(0.08, 4200, 0.05);
  }

  combo(mult: number): void {
    this.tone(440 + mult * 110, 0.16, "triangle", 0.08);
    this.tone(660 + mult * 110, 0.2, "sine", 0.06, undefined, 0.06);
  }

  start(): void {
    this.tone(196, 0.4, "triangle", 0.12, 180);
    this.tone(294, 0.4, "sine", 0.08, undefined, 0.03);
    this.noise(0.2, 3000, 0.06);
  }

  clear(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.tone(f, 0.32, "triangle", 0.1, undefined, i * 0.1));
  }

  gameover(): void {
    const notes = [392, 329.63, 261.63, 196];
    notes.forEach((f, i) => this.tone(f, 0.34, "triangle", 0.09, undefined, i * 0.13));
  }

  ui(): void {
    this.tone(640, 0.05, "sine", 0.05);
  }

  dispose(): void {
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // ignore
      }
    }
    this.ctx = null;
    this.master = null;
    this.burnerGain = null;
    this.sizzleGain = null;
    this.started = false;
  }

  get running(): boolean {
    return this.started;
  }
}
