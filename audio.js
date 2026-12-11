/* Block Blast! Upbeat Chill Puzzle Groove + Crisp Snap & Ascending Blast Combo SFX */

const BB_MUSIC_KEY = 'block_blast_music_on_v1';
const BB_SFX_KEY = 'block_blast_sfx_on_v1';

function bbHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

class BlastAudio {
  constructor() {
    this.ctx = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.sfxGain = null;

    this.musicEnabled = localStorage.getItem(BB_MUSIC_KEY) !== '0';
    this.sfxEnabled = localStorage.getItem(BB_SFX_KEY) !== '0';
    this.unlocked = false;
    this.playing = false;
    this.timerId = null;
    this.nextTime = 0;
    this.step = 0;
    this.isHidden = false;

    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    document.addEventListener('visibilitychange', () => {
      this.isHidden = document.hidden;
      if (this.isHidden) {
        this.stopScheduler();
        if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
      } else {
        if (this.ctx && (this.musicEnabled || this.sfxEnabled)) this.ctx.resume().catch(() => {});
        if (this.musicEnabled && this.playing) this.startScheduler();
      }
    });
  }

  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 2800;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.3 : 0;
      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 1 : 0;
      this.sfxGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended' && !this.isHidden) ctx.resume().catch(() => {});
    if (!this.unlocked) {
      try {
        const b = ctx.createBuffer(1, 1, 22050);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
        this.unlocked = true;
      } catch (_) {}
    }
    if (this.musicEnabled && !this.playing && !this.isHidden) {
      this.playing = true;
      this.startScheduler();
    }
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    try { localStorage.setItem(BB_MUSIC_KEY, this.musicEnabled ? '1' : '0'); } catch (_) {}
    const ctx = this.ensureCtx();
    if (ctx && this.musicGain) {
      const now = ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.3 : 0, now, 0.05);
    }
    if (this.musicEnabled) {
      this.playing = true;
      this.unlock();
      this.startScheduler();
    } else {
      this.stopScheduler();
    }
    return this.musicEnabled;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    try { localStorage.setItem(BB_SFX_KEY, this.sfxEnabled ? '1' : '0'); } catch (_) {}
    const ctx = this.ensureCtx();
    if (ctx && this.sfxGain) {
      this.sfxGain.gain.setValueAtTime(this.sfxEnabled ? 1 : 0, ctx.currentTime);
    }
    if (this.sfxEnabled) {
      this.unlock();
      this.pick();
    }
    return this.sfxEnabled;
  }

  startScheduler() {
    if (this.timerId || !this.ctx || !this.musicEnabled || this.isHidden) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.nextTime = this.ctx.currentTime + 0.05;
    this.timerId = setInterval(() => this.tick(), 40);
  }

  stopScheduler() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  tick() {
    if (!this.ctx || !this.musicEnabled || this.isHidden) return;
    while (this.nextTime < this.ctx.currentTime + 0.16) {
      this.scheduleGroove(this.step, this.nextTime);
      this.nextTime += 60 / 98 / 2;
      this.step = (this.step + 1) % 32;
    }
  }

  mNote(freq, t, dur, vol = 0.085, type = 'sine', attack = 0.015) {
    if (!this.ctx || !this.musicFilter) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.musicFilter);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  scheduleGroove(step, t) {
    const bar = Math.floor(step / 8);
    const b = step % 8;
    const bars = [
      { bass: 45, pad: [57, 60, 64, 67], mel: [76, 0, 79, 81, 0, 79, 76, 72] },
      { bass: 41, pad: [53, 57, 60, 64], mel: [72, 0, 76, 79, 0, 76, 72, 69] },
      { bass: 48, pad: [60, 64, 67, 71], mel: [79, 0, 83, 84, 0, 83, 79, 76] },
      { bass: 43, pad: [55, 59, 62, 67], mel: [74, 0, 79, 81, 0, 79, 74, 71] }
    ];
    const br = bars[bar];
    if (b === 0) {
      for (const n of br.pad) this.mNote(bbHz(n), t, 2.1, 0.045, 'sine', 0.14);
    }
    if (b === 0 || b === 3 || b === 6) {
      this.mNote(bbHz(br.bass), t, 0.36, 0.11, 'triangle', 0.018);
    }
    const m = br.mel[b];
    if (m > 0) this.mNote(bbHz(m), t, 0.3, 0.08, 'sine', 0.01);
  }

  /* SFX */
  sfx({ freq = 440, freqEnd = null, type = 'sine', dur = 0.1, vol = 0.1, delay = 0 }) {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) o.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  pick() {
    this.sfx({ freq: 440, freqEnd: 580, type: 'sine', dur: 0.055, vol: 0.085 });
  }

  place() {
    this.sfx({ freq: 290, freqEnd: 185, type: 'triangle', dur: 0.07, vol: 0.11 });
  }

  blast(lines, combo) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const root = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this.sfx({ freq: root, type: 'triangle', dur: 0.2, vol: 0.12 });
    this.sfx({ freq: root * 1.25, type: 'sine', dur: 0.22, vol: 0.095, delay: 0.04 });
    if (lines >= 2) {
      this.sfx({ freq: root * 1.5, type: 'sine', dur: 0.26, vol: 0.095, delay: 0.08 });
      this.sfx({ freq: root * 2, type: 'triangle', dur: 0.28, vol: 0.08, delay: 0.13 });
    }
  }

  allClear() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
      this.sfx({ freq: f, type: 'triangle', dur: 0.26, vol: 0.11, delay: i * 0.06 });
    });
  }

  gameOver() {
    [392, 349.23, 311.13, 261.63].forEach((f, i) => {
      this.sfx({ freq: f, type: 'triangle', dur: 0.22, vol: 0.095, delay: i * 0.12 });
    });
  }
}

window.BlastAudio = BlastAudio;
