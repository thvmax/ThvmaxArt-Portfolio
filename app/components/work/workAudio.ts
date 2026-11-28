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
      // Short crisp white-noise buffer reused across mechanical detent ticks
      const length = Math.floor(this.ctx.sampleRate * 0.04);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        // Exponentially shaped micro-impulse for a dry camera-lens click
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.16));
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
    osc.frequency.setValueAtTime(on ? 520 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 780 : 250, now + 0.065);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /**
   * Precision mechanical detent tick when rotating past a dial notch / project slot.
   * `intensity` (0..1) subtly scales brightness and volume with scroll speed.
   */
  playTick(intensity = 0.5): void {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTickAt < 26) return;
    this.lastTickAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuf) return;

    const t = ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, intensity));

    // Layer 1: High-Q bandpass filtered transient impulse (dry Leica-like click)
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900 + clamped * 900, t);
    filter.Q.setValueAtTime(3.2, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.055 * (0.6 + clamped * 0.5), t);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.024);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.028);

    // Layer 2: Subtle woody resonant body tap
    const body = ctx.createOscillator();
    const bGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(310 + clamped * 110, t);
    body.frequency.exponentialRampToValueAtTime(115, t + 0.016);

    bGain.gain.setValueAtTime(0.022 * clamped, t);
    bGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);

    body.connect(bGain);
    bGain.connect(ctx.destination);
    body.start(t);
    body.stop(t + 0.02);
  }

  /**
   * Soft, airy tactile hover confirmation as a card flattens toward the camera.
   */
  playHover(): void {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHoverAt < 55) return;
    this.lastHoverAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, t);
    osc.frequency.exponentialRampToValueAtTime(720, t + 0.035);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.026, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.052);
  }

  /**
   * Crisp two-tone confirmation when opening a project case study.
   */
  playSelect(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const freqs = [480, 720];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const offset = idx * 0.022;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + offset);
      gain.gain.setValueAtTime(0.0001, t + offset);
      gain.gain.linearRampToValueAtTime(0.035, t + offset + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + offset);
      osc.stop(t + offset + 0.12);
    });
  }

  /**
   * Delicate pulse as each thumbnail enters the preloader orbit (only fires
   * if the user has already enabled sound earlier in the session).
   */
  playPreloaderStep(step: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 420 + step * 55;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.12, t + 0.03);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.02, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }
}

export const workAudio = new WorkAudioEngine();
