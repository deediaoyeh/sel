// Web Audio API 音效合成引擎 (零外部音檔依賴)
window.SELAudio = {
  enabled: true,
  ctx: null,
  getCtx() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  },
  tone(freq, duration, type = 'sine', delay = 0, vol = 0.08) {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      gain.gain.setValueAtTime(vol, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + duration);
    } catch (_) {}
  },
  playSpin() {
    [300, 390, 340, 440, 520].forEach((f, i) => this.tone(f, 0.08, 'triangle', i * 0.1, 0.07));
  },
  playOpen() {
    this.tone(523.25, 0.14, 'sine', 0, 0.09);
    this.tone(659.25, 0.14, 'sine', 0.09, 0.09);
    this.tone(783.99, 0.25, 'sine', 0.18, 0.1);
    this.tone(1046.5, 0.35, 'sine', 0.28, 0.08);
  },
  playCheer() {
    this.tone(587.33, 0.12, 'sine', 0, 0.07);
    this.tone(880, 0.22, 'sine', 0.1, 0.08);
  },
  playLike() {
    this.tone(740, 0.08, 'sine', 0, 0.06);
    this.tone(987.77, 0.15, 'sine', 0.07, 0.07);
  },
  playJackpot() {
    // 人品爆發連續上行琶音 Fanfare
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, idx) => this.tone(f, 0.16, 'triangle', idx * 0.08, 0.1));
    this.tone(1567.98, 0.42, 'sine', 0.48, 0.11);
  }
};
