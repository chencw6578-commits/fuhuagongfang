class WebAudioEngine {
  private ctx: AudioContext | null = null;
  private userMuted = false;
  private adMuted = false;

  private ensureContext(): AudioContext | null {
    if (this.userMuted || this.adMuted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setUserMuted(muted: boolean): void {
    this.userMuted = muted;
  }

  isUserMuted(): boolean {
    return this.userMuted;
  }

  muteAll(adMuted: boolean): void {
    this.adMuted = adMuted;
    if (this.ctx && adMuted && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (this.ctx && !adMuted && !this.userMuted && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPickup(): void {
    this.tone(420, 0.06, 'triangle', 0.08, 0, 560);
  }

  playPlace(): void {
    this.tone(175, 0.08, 'sine', 0.14, 0, 110);
    this.tone(330, 0.05, 'triangle', 0.06, 0.01, 440);
  }

  playInvalid(): void {
    this.tone(150, 0.11, 'sawtooth', 0.05, 0, 110);
  }

  playClear(combo: number, linesCleared: number): void {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const baseIdx = Math.min(scale.length - 3, Math.max(0, combo - 1));
    const notes = Math.min(4, linesCleared + 1);
    for (let i = 0; i < notes; i += 1) {
      const freq = scale[Math.min(scale.length - 1, baseIdx + i)];
      this.tone(freq, 0.18, 'triangle', 0.12, i * 0.055);
    }
    if (combo >= 2) {
      this.tone(scale[Math.min(scale.length - 1, baseIdx + 2)] * 1.5, 0.24, 'sine', 0.08, notes * 0.055);
    }
  }

  playRelic(): void {
    this.tone(880, 0.12, 'sine', 0.09, 0, 1174);
  }

  playRelicStep(stepIndex: number, isFinal = false): void {
    const scale = [587.33, 659.25, 783.99, 880.0, 987.77, 1174.66, 1318.51];
    const freq = scale[Math.min(scale.length - 1, stepIndex)];
    if (isFinal) {
      this.tone(freq, 0.24, 'triangle', 0.14);
      this.tone(freq * 1.5, 0.26, 'sine', 0.1, 0.03);
    } else {
      this.tone(freq, 0.11, 'triangle', 0.1, 0, freq * 1.08);
    }
  }

  playHold(): void {
    this.tone(360, 0.07, 'sine', 0.09, 0, 520);
  }

  playCoin(): void {
    this.tone(987.77, 0.07, 'sine', 0.08, 0);
    this.tone(1318.51, 0.14, 'sine', 0.09, 0.06);
  }

  playExplosion(): void {
    this.tone(120, 0.28, 'sawtooth', 0.15, 0, 38);
    this.tone(85, 0.34, 'triangle', 0.18, 0.02, 28);
  }

  playRamCrush(isCrush: boolean): void {
    this.tone(180, 0.12, 'triangle', 0.13, 0, 95);
    if (isCrush) {
      this.tone(110, 0.22, 'sawtooth', 0.12, 0.03, 52);
    }
  }

  playStageClear(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, 0.22, 'triangle', 0.11, idx * 0.075);
    });
  }

  playBossEffect(): void {
    this.tone(240, 0.14, 'triangle', 0.1, 0, 145);
    this.tone(180, 0.16, 'sine', 0.09, 0.06, 120);
  }

  playGameOver(): void {
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((n, idx) => {
      this.tone(n, 0.24, 'sine', 0.1, idx * 0.11);
    });
  }
}

export const AudioManager = new WebAudioEngine();
