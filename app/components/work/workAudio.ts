/**
 * Procedural Web Audio synthesizer for the /work orbital showcase.
 * Zero external audio files — every sound is synthesized on demand via
 * Web Audio API, gated behind the explicit SOUND OFF / SOUND ON toggle.
 */

class WorkAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private enabled = false;
  private lastTickAt = 0;
  private lastHoverAt = 0;

  isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuf && this.ctx) {
      const length = Math.floor(this.ctx.sampleRate * 0.036);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.14));
      }
      this.noiseBuf = buffer;
    }
    return this.ctx;
  }

  setEnabled(next: boolean): boolean {
    if (next) {
      this.enabled = true;
      const ctx = this.ensureContext();
      if (ctx) this.playToggleChime(ctx, true);
    } else {
      const ctx = this.ctx;
      if (ctx && this.enabled) this.playToggleChime(ctx, false);
      this.enabled = false;
    }
    return this.enabled;
  }

  toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  private playToggleChime(ctx: AudioContext, on: boolean): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(on ? 480 : 390, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 720 : 240, now + 0.07);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  /**
   * Subtle, dry mechanical detent tick when scrolling or dragging past a project slot.
   */
  playTick(intensity = 0.5): void {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTickAt < 42) return;
    this.lastTickAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuf) return;

    const t = ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, intensity));

    // Layer 1: Warm filtered transient click
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650 + clamped * 700, t);
    filter.Q.setValueAtTime(3.6, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.038 * (0.55 + clamped * 0.45), t);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.026);

    // Layer 2: Soft low-wood body tap
    const body = ctx.createOscillator();
    const bGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(260 + clamped * 80, t);
    body.frequency.exponentialRampToValueAtTime(105, t + 0.018);

    bGain.gain.setValueAtTime(0.016 * clamped, t);
    bGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);

    body.connect(bGain);
    bGain.connect(ctx.destination);
    body.start(t);
    body.stop(t + 0.022);
  }

  /**
   * Delicate airy tap as a hovered card smoothly flattens face-on.
   */
  playHover(): void {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHoverAt < 65) return;
    this.lastHoverAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.04);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.02, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  /**
   * Gentle two-tone confirmation when opening a project case study.
   */
  playSelect(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const freqs = [440, 660];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const offset = idx * 0.024;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + offset);
      gain.gain.setValueAtTime(0.0001, t + offset);
      gain.gain.linearRampToValueAtTime(0.028, t + offset + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + offset);
      osc.stop(t + offset + 0.13);
    });
  }

  /**
   * Soft pulse as each thumbnail enters the preloader orbit (when sound is already ON).
   */
  playPreloaderStep(step: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 390 + step * 48;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.1, t + 0.035);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.016, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.065);
  }
}

export const workAudio = new WorkAudioEngine();
