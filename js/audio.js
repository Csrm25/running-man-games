// Running Man Games — Multi-Bus Web Audio Synthesizer, 6-Game Sound Identities,
// Procedural BGM Scheduler, iOS/Desktop Autoplay Unlock & LocalStorage Preferences

const AUDIO_PREFS_KEY = 'rm_audio_prefs_v1';

const DEFAULT_PREFS = {
  muted: false,
  bgmOn: true,
  sfxOn: true,
  voiceOn: true,
  bgmVolume: 55,
  sfxVolume: 80
};

function clampInt(v, min, max, fallback) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function jitter(val, pct = 0.05) {
  return val * (1 + (Math.random() * 2 - 1) * pct);
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class SoundEngine {
  constructor() {
    this.prefs = { ...DEFAULT_PREFS };
    this.listeners = new Set();

    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;

    this.whiteNoiseBuf = null;
    this.unlocked = false;
    this.cooldowns = new Map();

    // BGM scheduler state
    this.currentTheme = 'mouse';
    this.pirateTension = 0.05;
    this.tugIntensity = 0.25;
    this.bgmStep = 0;
    this.nextNoteTime = 0;
    this.bgmTimerId = null;
    this.hiddenPaused = false;

    this._loadPrefs();
    this._bindLifecycle();
  }

  // Compatibility properties for any legacy references
  get sfxOn() {
    return this.prefs.sfxOn && !this.prefs.muted;
  }
  set sfxOn(val) {
    this.setSfxOn(Boolean(val));
  }
  get voiceOn() {
    return this.prefs.voiceOn && !this.prefs.muted;
  }
  set voiceOn(val) {
    this.setVoiceOn(Boolean(val));
  }

  _loadPrefs() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(AUDIO_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      this.prefs = {
        muted: Boolean(parsed.muted),
        bgmOn: parsed.bgmOn !== undefined ? Boolean(parsed.bgmOn) : true,
        sfxOn: parsed.sfxOn !== undefined ? Boolean(parsed.sfxOn) : true,
        voiceOn: parsed.voiceOn !== undefined ? Boolean(parsed.voiceOn) : true,
        bgmVolume: clampInt(parsed.bgmVolume, 0, 100, DEFAULT_PREFS.bgmVolume),
        sfxVolume: clampInt(parsed.sfxVolume, 0, 100, DEFAULT_PREFS.sfxVolume)
      };
    } catch {
      this.prefs = { ...DEFAULT_PREFS };
    }
  }

  savePrefs() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(this.prefs));
    } catch {
      // Ignore storage quota / private-mode restrictions
    }
  }

  getPrefs() {
    return { ...this.prefs };
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    const snap = this.getPrefs();
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // Keep subscribers isolated
      }
    }
  }

  setMuted(val) {
    this.prefs.muted = Boolean(val);
    if (this.prefs.muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    this.savePrefs();
    this._syncBusGains();
    this._syncBgmState();
    this._notify();
  }

  toggleMute() {
    this.setMuted(!this.prefs.muted);
    return this.prefs.muted;
  }

  setBgmOn(val) {
    this.prefs.bgmOn = Boolean(val);
    this.savePrefs();
    this._syncBusGains();
    this._syncBgmState();
    this._notify();
  }

  setSfxOn(val) {
    this.prefs.sfxOn = Boolean(val);
    this.savePrefs();
    this._syncBusGains();
    this._notify();
  }

  setVoiceOn(val) {
    this.prefs.voiceOn = Boolean(val);
    if (!this.prefs.voiceOn && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    this.savePrefs();
    this._notify();
  }

  setBgmVolume(val) {
    this.prefs.bgmVolume = clampInt(val, 0, 100, this.prefs.bgmVolume);
    this.savePrefs();
    this._syncBusGains();
    this._syncBgmState();
    this._notify();
  }

  setSfxVolume(val) {
    this.prefs.sfxVolume = clampInt(val, 0, 100, this.prefs.sfxVolume);
    this.savePrefs();
    this._syncBusGains();
    this._notify();
  }

  _bindLifecycle() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const onGesture = () => {
      this.unlockAudio();
    };

    ['pointerdown', 'touchstart', 'mousedown', 'keydown'].forEach((evt) => {
      window.addEventListener(evt, onGesture, { capture: true, passive: true });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.hiddenPaused = true;
        this._stopScheduler();
        if (this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      } else {
        this.hiddenPaused = false;
        if (this.unlocked && this.ctx && this.ctx.state !== 'running') {
          this.ctx.resume().catch(() => {});
        }
        this._syncBgmState();
      }
    });
  }

  _initGraph() {
    if (this.ctx || typeof window === 'undefined') return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;
    comp.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.value = this.prefs.muted ? 0 : 1;
    master.connect(comp);

    const sfx = ctx.createGain();
    sfx.gain.value = this._targetSfxGain();
    sfx.connect(master);

    const bgm = ctx.createGain();
    bgm.gain.value = this._targetBgmGain();
    bgm.connect(master);

    // Pre-generate reusable 1.5s white noise buffer
    const len = Math.floor(ctx.sampleRate * 1.5);
    const nBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = nBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.ctx = ctx;
    this.compressor = comp;
    this.masterGain = master;
    this.sfxGain = sfx;
    this.bgmGain = bgm;
    this.whiteNoiseBuf = nBuf;
    return ctx;
  }

  _targetSfxGain() {
    if (this.prefs.muted || !this.prefs.sfxOn) return 0;
    return (this.prefs.sfxVolume / 100) * 0.92;
  }

  _targetBgmGain() {
    if (this.prefs.muted || !this.prefs.bgmOn) return 0;
    return (this.prefs.bgmVolume / 100) * 0.28;
  }

  _syncBusGains() {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.prefs.muted ? 0 : 1, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this._targetSfxGain(), now, 0.02);
    this.bgmGain.gain.setTargetAtTime(this._targetBgmGain(), now, 0.03);
  }

  unlockAudio() {
    const ctx = this._initGraph();
    if (!ctx) return null;

    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().then(() => {
        this._syncBgmState();
      }).catch(() => {});
    }

    if (!this.unlocked) {
      try {
        // Silent 1-sample buffer wakes iOS/iPadOS Safari audio hardware
        const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
      } catch {}
      this.unlocked = true;
      this._syncBgmState();
    }
    return ctx;
  }

  ensure() {
    const ctx = this._initGraph();
    if (!ctx) return null;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().catch(() => {});
    }
    if (this.prefs.muted || !this.prefs.sfxOn || this.prefs.sfxVolume <= 0) {
      return null;
    }
    return ctx;
  }

  getSharedContext() {
    return this.ensure();
  }

  _canTrigger(key, minMs) {
    const now = performance.now();
    const prev = this.cooldowns.get(key) || 0;
    if (now - prev < minMs) return false;
    this.cooldowns.set(key, now);
    return true;
  }

  // ==================== Speech Announcer ====================
  speak(text, lang = 'ko-KR', rate = 1.18, pitch = 1.1) {
    if (this.prefs.muted || !this.prefs.voiceOn) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.rate = rate;
      u.pitch = pitch;
      u.volume = Math.max(0.15, (this.prefs.sfxVolume / 100) * 0.9);
      window.speechSynthesis.speak(u);
    } catch {}
  }

  // ==================== Low-level Synth Helpers ====================
  _playTone(bus, { type = 'sine', freq = 440, endFreq = null, startTime, duration = 0.12, gain = 0.2, attack = 0.005 }) {
    if (!this.ctx || !bus) return;
    const t = startTime ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration * 0.9);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(bus);
    osc.onended = () => {
      try { osc.disconnect(); } catch {}
      try { g.disconnect(); } catch {}
    };
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  _playFilteredNoise(bus, { filterType = 'bandpass', freq = 1000, endFreq = null, q = 1.5, startTime, duration = 0.1, gain = 0.2, attack = 0.004 }) {
    if (!this.ctx || !bus || !this.whiteNoiseBuf) return;
    const t = startTime ?? this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;
    src.playbackRate.setValueAtTime(jitter(1.0, 0.06), t);

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freq), t);
    if (endFreq !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);
    }
    filter.Q.setValueAtTime(q, t);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(bus);
    src.onended = () => {
      try { src.disconnect(); } catch {}
      try { filter.disconnect(); } catch {}
      try { g.disconnect(); } catch {}
    };
    src.start(t, Math.random() * 0.4, duration + 0.02);
    src.stop(t + duration + 0.03);
  }

  // ==================== BGM Procedural Scheduler (6 Unique Themes) ====================
  setBgmTheme(gameId) {
    if (!gameId || this.currentTheme === gameId) return;
    this.currentTheme = gameId;
    this.bgmStep = 0;
    if (this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }
    this._syncBgmState();
  }

  setPirateTension(ratio) {
    this.pirateTension = Math.max(0, Math.min(1, Number(ratio) || 0));
  }

  setTugIntensity(ratio) {
    this.tugIntensity = Math.max(0, Math.min(1, Number(ratio) || 0));
  }

  _syncBgmState() {
    const shouldPlay =
      this.unlocked &&
      !this.hiddenPaused &&
      !this.prefs.muted &&
      this.prefs.bgmOn &&
      this.prefs.bgmVolume > 0 &&
      this.ctx &&
      this.ctx.state === 'running';

    if (shouldPlay) {
      this._startScheduler();
    } else {
      this._stopScheduler();
    }
  }

  _startScheduler() {
    if (this.bgmTimerId !== null || !this.ctx) return;
    if (this.nextNoteTime < this.ctx.currentTime) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }
    this.bgmTimerId = setInterval(() => this._schedulerTick(), 55);
  }

  _stopScheduler() {
    if (this.bgmTimerId !== null) {
      clearInterval(this.bgmTimerId);
      this.bgmTimerId = null;
    }
  }

  _getStepDurationSec() {
    switch (this.currentTheme) {
      case 'mouse':
        return 60 / 116 / 2; // eighth note @ 116 BPM
      case 'pirate': {
        const bpm = 88 + this.pirateTension * 28;
        return 60 / bpm / 2;
      }
      case 'nametag':
        return 60 / 124 / 2;
      case 'ddakji':
        return 60 / 120 / 2;
      case 'bokbulbok':
        return 60 / 96 / 2;
      case 'tugofwar': {
        const bpm = 108 + this.tugIntensity * 22;
        return 60 / bpm / 2;
      }
      default:
        return 60 / 112 / 2;
    }
  }

  _schedulerTick() {
    if (!this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
    const lookahead = 0.14;
    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      this._scheduleThemeStep(this.currentTheme, this.bgmStep, this.nextNoteTime);
      this.nextNoteTime += this._getStepDurationSec();
      this.bgmStep = (this.bgmStep + 1) % 32;
    }
  }

  _scheduleThemeStep(theme, step, t) {
    const bus = this.bgmGain;
    if (!bus) return;

    if (theme === 'mouse') {
      // 116 BPM Playful F Major Variety Show Bounce
      const melody = [65, 0, 69, 72, 74, 0, 72, 69, 65, 67, 69, 0, 72, 0, 77, 74, 72, 0, 69, 67, 65, 0, 69, 72, 74, 72, 69, 67, 65, 0, 60, 0];
      const bass = [41, 0, 48, 0, 41, 0, 48, 0, 46, 0, 53, 0, 48, 0, 43, 0];
      const bNote = bass[step % bass.length];
      if (bNote) {
        this._playTone(bus, { type: 'triangle', freq: midiToHz(bNote), startTime: t, duration: 0.2, gain: 0.26 });
      }
      const mNote = melody[step % melody.length];
      if (mNote) {
        this._playTone(bus, { type: 'sine', freq: midiToHz(mNote), startTime: t, duration: 0.17, gain: 0.22 });
        this._playTone(bus, { type: 'triangle', freq: midiToHz(mNote + 12), startTime: t, duration: 0.08, gain: 0.07 });
      }
      if (step % 4 === 2) {
        this._playTone(bus, { type: 'sine', freq: 1180, endFreq: 860, startTime: t, duration: 0.035, gain: 0.09, attack: 0.002 });
      }
    } else if (theme === 'pirate') {
      // Adaptive D Minor Tavern Suspense + Heartbeat
      const arp = [50, 53, 57, 60, 58, 57, 53, 52, 50, 53, 57, 62, 60, 57, 55, 52];
      const n = arp[step % arp.length];
      if (step % 4 === 0) {
        // Low timpani heartbeat
        this._playTone(bus, { type: 'sine', freq: 78, endFreq: 42, startTime: t, duration: 0.24, gain: 0.34 + this.pirateTension * 0.14 });
      }
      if (step % 2 === 1 && this.pirateTension > 0.35) {
        this._playTone(bus, { type: 'sine', freq: 68, endFreq: 40, startTime: t, duration: 0.14, gain: 0.2 });
      }
      if (n) {
        this._playTone(bus, { type: 'triangle', freq: midiToHz(n), startTime: t, duration: 0.22, gain: 0.16 });
      }
      if (step % 8 === 6) {
        this._playFilteredNoise(bus, { filterType: 'bandpass', freq: 3400, q: 3, startTime: t, duration: 0.04, gain: 0.07 });
      }
    } else if (theme === 'nametag') {
      // 124 BPM E Minor Stealth Spy Espionage Pulse
      const bassLine = [40, 40, 47, 40, 43, 40, 45, 43, 40, 40, 47, 40, 48, 47, 45, 43];
      const b = bassLine[step % bassLine.length];
      this._playTone(bus, { type: 'sawtooth', freq: midiToHz(b), startTime: t, duration: 0.13, gain: 0.13 });
      this._playTone(bus, { type: 'sine', freq: midiToHz(b), startTime: t, duration: 0.16, gain: 0.2 });

      // Crisp stealth shaker hi-hat
      if (step % 2 === 1) {
        this._playFilteredNoise(bus, { filterType: 'highpass', freq: 5200, q: 1.4, startTime: t, duration: 0.035, gain: 0.08 });
      }
      // Spy motif stab every 8 steps
      if (step === 4 || step === 12 || step === 20 || step === 26) {
        const chord = step === 26 ? [60, 64, 67] : [64, 67, 71];
        chord.forEach((m) => {
          this._playTone(bus, { type: 'triangle', freq: midiToHz(m), startTime: t, duration: 0.19, gain: 0.09 });
        });
      }
    } else if (theme === 'ddakji') {
      // 120 BPM Korean Traditional Folk-Arcade Percussion Groove (G Pentatonic)
      const lead = [67, 0, 69, 71, 74, 0, 71, 69, 67, 0, 64, 62, 64, 0, 67, 0];
      const l = lead[step % lead.length];
      if (l) {
        this._playTone(bus, { type: 'triangle', freq: midiToHz(l), startTime: t, duration: 0.19, gain: 0.18 });
      }
      // Janggu low thump (덩)
      if (step % 8 === 0 || step % 8 === 3 || step % 8 === 6) {
        this._playTone(bus, { type: 'sine', freq: 112, endFreq: 54, startTime: t, duration: 0.16, gain: 0.3 });
      }
      // Sharp bamboo rim tap (기덕)
      if (step % 8 === 2 || step % 8 === 5 || step % 8 === 7) {
        this._playFilteredNoise(bus, { filterType: 'bandpass', freq: 2100, q: 3.5, startTime: t, duration: 0.045, gain: 0.13 });
      }
    } else if (theme === 'bokbulbok') {
      // 96 BPM 3/4 Game-Show Suspense Waltz (cycle mod 12 steps = 2 bars of 6 eighth notes)
      const waltzStep = step % 12;
      const rootBass = waltzStep < 6 ? 48 : 43; // C3 -> G2
      if (waltzStep % 6 === 0) {
        this._playTone(bus, { type: 'triangle', freq: midiToHz(rootBass), startTime: t, duration: 0.28, gain: 0.25 });
      } else if (waltzStep % 6 === 2 || waltzStep % 6 === 4) {
        [60, 64, 67].forEach((m) => {
          this._playTone(bus, { type: 'sine', freq: midiToHz(m), startTime: t, duration: 0.12, gain: 0.07 });
        });
      }
      const celesta = [72, 0, 76, 0, 75, 76, 79, 0, 74, 0, 71, 72];
      const cNote = celesta[waltzStep];
      if (cNote) {
        this._playTone(bus, { type: 'sine', freq: midiToHz(cNote), startTime: t, duration: 0.24, gain: 0.16 });
      }
    } else if (theme === 'tugofwar') {
      // Adaptive 108..130 BPM Stadium War-Drum & Brass Cadence
      const beat = step % 8;
      if (beat === 0 || beat === 2 || beat === 3) {
        this._playTone(bus, { type: 'sine', freq: 96, endFreq: 44, startTime: t, duration: 0.18, gain: 0.34 });
      }
      if (beat === 4 || (this.tugIntensity > 0.5 && beat === 7)) {
        // Crowd stomp / clap
        this._playFilteredNoise(bus, { filterType: 'bandpass', freq: 1350, q: 1.4, startTime: t, duration: 0.09, gain: 0.16 });
      }
      if (step % 8 === 0 || step % 8 === 6) {
        const root = step % 16 < 8 ? 48 : 46; // C3 / Bb2
        this._playTone(bus, { type: 'sawtooth', freq: midiToHz(root), startTime: t, duration: 0.24, gain: 0.1 });
        this._playTone(bus, { type: 'sawtooth', freq: midiToHz(root + 7), startTime: t, duration: 0.24, gain: 0.08 });
      }
    }
  }

  // ==================== Generic Studio UI Tick ====================
  playTick() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playTone(this.sfxGain, { type: 'triangle', freq: jitter(880, 0.04), endFreq: 340, startTime: now, duration: 0.032, gain: 0.14 });
  }

  // ==================== 1. MOUSE-CATCHING SOUND SUITE ====================
  playClap(accent = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: jitter(accent ? 1520 : 1180, 0.06),
      q: 2.0,
      startTime: now,
      duration: 0.085,
      gain: accent ? 0.34 : 0.24
    });
    this._playTone(this.sfxGain, { type: 'sine', freq: accent ? 220 : 185, endFreq: 90, startTime: now, duration: 0.055, gain: accent ? 0.2 : 0.14 });
  }

  playMouseScurry() {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('mouse_scurry', 140)) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const off = i * 0.042;
      this._playFilteredNoise(this.sfxGain, {
        filterType: 'highpass',
        freq: 2600 + i * 350,
        q: 1.5,
        startTime: now + off,
        duration: 0.03,
        gain: 0.09
      });
      this._playTone(this.sfxGain, {
        type: 'sine',
        freq: jitter(1550 + i * 220, 0.08),
        endFreq: 2150,
        startTime: now + off,
        duration: 0.035,
        gain: 0.07
      });
    }
  }

  playSqueak(variant = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = variant === 1 ? 1420 : 1180;
    [0, 0.085].forEach((offset, idx) => {
      this._playTone(this.sfxGain, {
        type: 'triangle',
        freq: jitter(base + idx * 210, 0.07),
        endFreq: 2050 + idx * 180,
        startTime: now + offset,
        duration: 0.07,
        gain: 0.19
      });
    });
  }

  playCatch(combo = 1) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchBoost = Math.min(6, Math.max(0, combo - 1)) * 45;
    this._playTone(this.sfxGain, { type: 'sine', freq: 340 + pitchBoost, endFreq: 740 + pitchBoost * 1.4, startTime: now, duration: 0.1, gain: 0.25 });
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 1400, q: 2.5, startTime: now, duration: 0.045, gain: 0.14 });
  }

  playMouseCountdown(urgent = false) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('mouse_cd', 280)) return;
    const now = ctx.currentTime;
    this._playTone(this.sfxGain, {
      type: 'triangle',
      freq: urgent ? 1046 : 784,
      endFreq: urgent ? 880 : 659,
      startTime: now,
      duration: 0.06,
      gain: urgent ? 0.18 : 0.12
    });
  }

  playMouseCombo(streak = 1) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const topIdx = Math.min(scale.length - 1, Math.max(1, streak));
    for (let i = 0; i <= Math.min(3, topIdx); i++) {
      const f = scale[Math.min(scale.length - 1, i + Math.max(0, streak - 2))];
      this._playTone(this.sfxGain, { type: 'triangle', freq: f, startTime: now + i * 0.045, duration: 0.14, gain: 0.15 });
    }
  }

  playMiss() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playTone(this.sfxGain, { type: 'triangle', freq: 440, endFreq: 195, startTime: now, duration: 0.14, gain: 0.22 });
  }

  playManse() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this._playTone(this.sfxGain, { type: 'triangle', freq, startTime: now + i * 0.035, duration: 0.36, gain: 0.17 });
    });
  }

  playToyHammer() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Foam air-hammer thump + signature RM rubber squeak!
    this._playTone(this.sfxGain, { type: 'sine', freq: 180, endFreq: 58, startTime: now, duration: 0.12, gain: 0.32 });
    this._playTone(this.sfxGain, { type: 'sine', freq: 960, endFreq: 340, startTime: now + 0.01, duration: 0.08, gain: 0.26 });
    this._playTone(this.sfxGain, { type: 'triangle', freq: 520, endFreq: 1240, startTime: now + 0.09, duration: 0.12, gain: 0.22 });
  }

  playFail() {
    this.playMiss();
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playTone(this.sfxGain, { type: 'sawtooth', freq: 190, endFreq: 95, startTime: now + 0.06, duration: 0.22, gain: 0.12 });
  }

  playVictory() {
    this.playMouseCombo(4);
  }

  // ==================== 2. PIRATE BARREL SOUND SUITE ====================
  playSwordHover() {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('sword_hover', 110)) return;
    const now = ctx.currentTime;
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 3800, endFreq: 5200, q: 5.0, startTime: now, duration: 0.05, gain: 0.07 });
    this._playTone(this.sfxGain, { type: 'sine', freq: jitter(2400, 0.05), startTime: now, duration: 0.055, gain: 0.04 });
  }

  playSwordInsert(tensionRatio = 0.1) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchScale = 1 + tensionRatio * 0.35;
    // Blade slide + wooden barrel thud
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 2400 * pitchScale, q: 3.0, startTime: now, duration: 0.055, gain: 0.14 });
    this._playTone(this.sfxGain, { type: 'square', freq: jitter(280 * pitchScale, 0.05), endFreq: 105, startTime: now + 0.02, duration: 0.075, gain: 0.18 });
    this._playTone(this.sfxGain, { type: 'sine', freq: 140, endFreq: 68, startTime: now + 0.03, duration: 0.09, gain: 0.2 });
  }

  playMetallicImpact() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Inharmonic iron barrel hoop & lock click resonance
    [890, 1340, 2190].forEach((f, i) => {
      this._playTone(this.sfxGain, {
        type: 'sine',
        freq: jitter(f, 0.04),
        startTime: now + 0.03,
        duration: 0.16 - i * 0.03,
        gain: 0.12 - i * 0.03
      });
    });
  }

  playPirateSwordInsert(tension = 0.2) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('pirate-sword-insert', 60)) return;
    const now = ctx.currentTime;
    const t = Math.max(0, Math.min(1, Number(tension) || 0.2));
    // Metallic blade slide ring + hollow wooden barrel thud
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: 2200 + t * 900,
      endFreq: 1400,
      q: 3.2,
      startTime: now,
      duration: 0.08,
      gain: 0.14 + t * 0.08
    });
    this._playTone(this.sfxGain, {
      type: 'triangle',
      freq: 185 + t * 35,
      endFreq: 72,
      startTime: now + 0.025,
      duration: 0.09,
      gain: 0.18 + t * 0.08
    });
    this._playTone(this.sfxGain, {
      type: 'sine',
      freq: 1180 + t * 240,
      endFreq: 980,
      startTime: now + 0.01,
      duration: 0.07,
      gain: 0.06
    });
  }

  playPirateSuspense() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Coiling spring ratchet ticks accelerating for 300ms
    [0, 0.08, 0.15, 0.21, 0.26].forEach((off, idx) => {
      this._playTone(this.sfxGain, { type: 'sawtooth', freq: 220 + idx * 55, endFreq: 180 + idx * 40, startTime: now + off, duration: 0.045, gain: 0.16 });
    });
    this._playFilteredNoise(this.sfxGain, { filterType: 'lowpass', freq: 380, endFreq: 900, q: 1.5, startTime: now, duration: 0.3, gain: 0.2 });
  }

  playPiratePop() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Explosive spring boing + barrel burst boom
    this._playTone(this.sfxGain, { type: 'sawtooth', freq: 135, endFreq: 860, startTime: now, duration: 0.42, gain: 0.28 });
    this._playTone(this.sfxGain, { type: 'sine', freq: 160, endFreq: 42, startTime: now, duration: 0.25, gain: 0.32 });
    this._playFilteredNoise(this.sfxGain, { filterType: 'lowpass', freq: 2400, endFreq: 450, q: 0.9, startTime: now, duration: 0.28, gain: 0.34 });
  }

  playPirateSurprise(isWin = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (isWin) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this._playTone(this.sfxGain, { type: 'triangle', freq: f, startTime: now + 0.08 + i * 0.05, duration: 0.32, gain: 0.18 });
      });
    } else {
      // Dramatic comic shock brass stab
      [311.13, 369.99, 466.16].forEach((f) => {
        this._playTone(this.sfxGain, { type: 'sawtooth', freq: f, endFreq: f * 0.94, startTime: now + 0.06, duration: 0.42, gain: 0.11 });
      });
    }
  }

  // ==================== 3. NAME TAG BATTLE SOUND SUITE ====================
  playFootstep(sprinting = false) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('nt_step', sprinting ? 125 : 185)) return;
    const now = ctx.currentTime;
    this._playTone(this.sfxGain, {
      type: 'sine',
      freq: jitter(sprinting ? 115 : 95, 0.08),
      endFreq: 46,
      startTime: now,
      duration: 0.06,
      gain: sprinting ? 0.16 : 0.1
    });
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: jitter(sprinting ? 1600 : 1200, 0.08),
      q: 1.8,
      startTime: now,
      duration: 0.04,
      gain: sprinting ? 0.09 : 0.055
    });
  }

  playMovementWhoosh() {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('nt_whoosh', 260)) return;
    const now = ctx.currentTime;
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: 520,
      endFreq: 1950,
      q: 1.4,
      startTime: now,
      duration: 0.15,
      gain: 0.16
    });
  }

  playCollisionThud() {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('nt_collision', 220)) return;
    const now = ctx.currentTime;
    this._playTone(this.sfxGain, { type: 'sine', freq: 130, endFreq: 48, startTime: now, duration: 0.11, gain: 0.24 });
    this._playFilteredNoise(this.sfxGain, { filterType: 'lowpass', freq: 650, q: 1.0, startTime: now, duration: 0.08, gain: 0.15 });
  }

  playHunterBell(intensity = 0.5) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('nt_bell', 340)) return;
    const now = ctx.currentTime;
    const amp = 0.06 + Math.max(0, Math.min(1, intensity)) * 0.1;
    [2280, 3140].forEach((f, idx) => {
      this._playTone(this.sfxGain, { type: 'sine', freq: jitter(f, 0.02), startTime: now + idx * 0.02, duration: 0.22, gain: amp });
    });
  }

  playVelcroGrain(progress = 0.5) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('nt_velcro', 40)) return;
    const now = ctx.currentTime;
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'highpass',
      freq: 1450 + progress * 1350,
      q: 1.6,
      startTime: now,
      duration: 0.045,
      gain: 0.22
    });
  }

  playTagTearComplete() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Long ripping snap + stadium OUT horn
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 2100, endFreq: 3800, q: 1.4, startTime: now, duration: 0.2, gain: 0.28 });
    [440, 554.37, 659.25].forEach((f, i) => {
      this._playTone(this.sfxGain, { type: 'triangle', freq: f, startTime: now + 0.08 + i * 0.04, duration: 0.26, gain: 0.14 });
    });
  }

  playPeelCountdown() {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('nt_peel_cd', 260)) return;
    const now = ctx.currentTime;
    this._playTone(this.sfxGain, { type: 'square', freq: 880, startTime: now, duration: 0.055, gain: 0.1 });
  }

  playNametagVictory() {
    this.playManse();
  }

  playNametagDefeat() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Heavy elimination gong + Velcro rip
    this._playFilteredNoise(this.sfxGain, { filterType: 'highpass', freq: 1800, startTime: now, duration: 0.16, gain: 0.24 });
    this._playTone(this.sfxGain, { type: 'sawtooth', freq: 196, endFreq: 98, startTime: now + 0.06, duration: 0.45, gain: 0.22 });
  }

  // ==================== 4. DDAKJI SOUND SUITE ====================
  playDdakjiCharge(pct = 0.5) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('ddakji_charge', 75)) return;
    const now = ctx.currentTime;
    const f = 220 + Math.max(0, Math.min(1, pct)) * 520;
    this._playTone(this.sfxGain, { type: 'sine', freq: f, endFreq: f * 1.08, startTime: now, duration: 0.065, gain: 0.07 });
  }

  playDdakjiWhoosh(power = 0.7) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: 950 + power * 650,
      endFreq: 280,
      q: 1.5,
      startTime: now,
      duration: 0.13,
      gain: 0.18 + power * 0.1
    });
  }

  playDdakjiSmack(power = 0.8, isSweetEdge = false, flatness = 0.85) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const p = Math.max(0.15, Math.min(1.0, Number(power) || 0.8));
    const flat = Math.max(0.35, Math.min(1.0, Number(flatness) || 0.85));

    // Layered hardwood gym sub-thump + heavy folded paper crack + air-pocket boom scaled by angle flatness
    this._playTone(this.sfxGain, {
      type: 'sine',
      freq: 145 + flat * 25,
      endFreq: 44,
      startTime: now,
      duration: 0.14,
      gain: 0.20 + p * 0.18 * flat
    });
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'lowpass',
      freq: 950 + p * 1750 * flat + (isSweetEdge ? 650 : 0),
      q: 1.1,
      startTime: now,
      duration: 0.13,
      gain: 0.18 + p * 0.24 * flat
    });
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: 1900 + p * 1200 * flat,
      endFreq: 950,
      q: 1.8,
      startTime: now,
      duration: 0.055,
      gain: 0.14 + p * 0.16 * flat
    });
    if (isSweetEdge) {
      // Crisp 2.5ms delayed layered paper-snap transient on rim air-wedge catch
      this._playFilteredNoise(this.sfxGain, {
        filterType: 'bandpass',
        freq: 2600 + p * 1400,
        q: 2.3,
        startTime: now + 0.0025,
        duration: 0.085,
        gain: 0.18 * flat
      });
    }
  }

  playDdakjiFlip(fullFlip = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 650, endFreq: 1650, q: 2.0, startTime: now, duration: 0.18, gain: 0.14 });
    if (fullFlip) {
      // Crisp cardboard settle clack when flipped tile lands upside down
      this._playTone(this.sfxGain, { type: 'triangle', freq: 420, endFreq: 180, startTime: now + 0.36, duration: 0.06, gain: 0.2 });
    }
  }

  playDdakjiTileHit(speed = 10, edgeRatio = 0.5) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('ddakji-tile-hit', 55)) return;
    const now = ctx.currentTime;
    const s = Math.max(0.15, Math.min(1.0, (Number(speed) || 8) / 22));
    const edge = Math.max(0, Math.min(1, Number(edgeRatio) || 0.5));
    // Double-cardboard collision clap + short wood-coupled body thump
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: 1400 + edge * 1300 + s * 350,
      q: 1.9,
      startTime: now,
      duration: 0.055,
      gain: 0.10 + s * 0.18
    });
    this._playTone(this.sfxGain, {
      type: 'triangle',
      freq: 240 - edge * 45,
      endFreq: 78,
      startTime: now,
      duration: 0.05,
      gain: 0.09 + s * 0.12
    });
  }

  playDdakjiBounce(speed = 4) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('ddakji-bounce', 45)) return;
    const now = ctx.currentTime;
    const s = Math.max(0.12, Math.min(1.0, (Number(speed) || 4) / 12));
    // Dry folded-paper corner tap on hardwood floor
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: 850 + s * 750,
      q: 2.1,
      startTime: now,
      duration: 0.04,
      gain: 0.05 + s * 0.11
    });
    this._playTone(this.sfxGain, {
      type: 'triangle',
      freq: 220 + s * 60,
      endFreq: 90,
      startTime: now,
      duration: 0.045,
      gain: 0.06 + s * 0.10
    });
  }

  playDdakjiSlide(speed = 3) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('ddakji-slide', 90)) return;
    const now = ctx.currentTime;
    const s = Math.max(0.15, Math.min(1.0, (Number(speed) || 3) / 10));
    // Short matte paper-on-wood friction brush
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: 950 + s * 1150,
      endFreq: 700,
      q: 1.4,
      startTime: now,
      duration: 0.075,
      gain: 0.04 + s * 0.07
    });
  }

  playDdakjiVictory() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      this._playTone(this.sfxGain, { type: 'triangle', freq: f, startTime: now + i * 0.04, duration: 0.32, gain: 0.17 });
    });
  }

  playDdakjiDefeat() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playTone(this.sfxGain, { type: 'triangle', freq: 260, endFreq: 130, startTime: now, duration: 0.24, gain: 0.2 });
    this._playTone(this.sfxGain, { type: 'sine', freq: 180, endFreq: 95, startTime: now + 0.14, duration: 0.28, gain: 0.22 });
  }

  // ==================== 5. EGG GAME / BOKBULBOK SOUND SUITE ====================
  playEggSelect() {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('egg_select', 100)) return;
    const now = ctx.currentTime;
    // Delicate hollow eggshell tap
    this._playTone(this.sfxGain, { type: 'sine', freq: jitter(1480, 0.06), endFreq: 1120, startTime: now, duration: 0.04, gain: 0.11 });
  }

  playEggSuspenseCountdown() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 3 quick rising drum-ticks during the 220ms wind-up
    [0, 0.065, 0.13].forEach((off, idx) => {
      this._playTone(this.sfxGain, { type: 'triangle', freq: 480 + idx * 140, startTime: now + off, duration: 0.055, gain: 0.14 });
    });
  }

  playEggCrack(isRaw) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp shell fracture crunch
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 2600, q: 2.2, startTime: now, duration: 0.055, gain: 0.24 });
    this._playTone(this.sfxGain, { type: 'square', freq: 320, endFreq: 140, startTime: now, duration: 0.05, gain: 0.15 });

    if (isRaw) {
      // Dramatic wet egg splat + comedic wah-wah defeat trombone!
      this._playFilteredNoise(this.sfxGain, { filterType: 'lowpass', freq: 950, endFreq: 320, q: 1.4, startTime: now + 0.04, duration: 0.24, gain: 0.28 });
      [349.23, 329.63, 311.13, 293.66].forEach((f, i) => {
        this._playTone(this.sfxGain, {
          type: 'sawtooth',
          freq: f,
          endFreq: i === 3 ? f * 0.88 : f * 0.97,
          startTime: now + 0.12 + i * 0.12,
          duration: i === 3 ? 0.34 : 0.11,
          gain: 0.13
        });
      });
    } else {
      // Solid boiled egg knock + relief bell chime
      this._playTone(this.sfxGain, { type: 'sine', freq: 290, endFreq: 220, startTime: now + 0.03, duration: 0.08, gain: 0.2 });
      [659.25, 987.77].forEach((f, i) => {
        this._playTone(this.sfxGain, { type: 'sine', freq: f, startTime: now + 0.08 + i * 0.06, duration: 0.22, gain: 0.14 });
      });
    }
  }

  playWheelPeg(speed = 0.3) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchBoost = Math.min(1, Math.max(0, speed * 2)) * 280;
    this._playTone(this.sfxGain, { type: 'triangle', freq: jitter(780 + pitchBoost, 0.05), endFreq: 310, startTime: now, duration: 0.028, gain: 0.15 });
  }

  playWheelResult(isSafe = false) {
    if (isSafe) {
      this.playManse();
    } else {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [277.18, 246.94, 207.65].forEach((f, i) => {
        this._playTone(this.sfxGain, { type: 'sawtooth', freq: f, startTime: now + i * 0.12, duration: 0.24, gain: 0.13 });
      });
    }
  }

  // ==================== 6. TUG OF WAR SOUND SUITE ====================
  playTugCountdown(isGo = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (isGo) {
      // Piercing referee pea-whistle "삐—!"
      this._playTone(this.sfxGain, { type: 'sine', freq: 2780, endFreq: 2920, startTime: now, duration: 0.28, gain: 0.22 });
      this._playTone(this.sfxGain, { type: 'sine', freq: 2855, startTime: now + 0.04, duration: 0.24, gain: 0.14 });
    } else {
      this._playTone(this.sfxGain, { type: 'triangle', freq: 587.33, startTime: now, duration: 0.12, gain: 0.2 });
    }
  }

  playRopePull(isPerfect = false) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('tug_pull', 65)) return;
    const now = ctx.currentTime;
    // Heavy team haul thump + hemp fiber tighten
    this._playTone(this.sfxGain, { type: 'sine', freq: isPerfect ? 165 : 135, endFreq: 55, startTime: now, duration: 0.11, gain: isPerfect ? 0.28 : 0.2 });
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: jitter(isPerfect ? 1150 : 880, 0.07),
      q: 2.2,
      startTime: now,
      duration: 0.08,
      gain: isPerfect ? 0.22 : 0.15
    });
    if (isPerfect) {
      this._playTone(this.sfxGain, { type: 'triangle', freq: 659.25, startTime: now + 0.02, duration: 0.09, gain: 0.14 });
    }
  }

  playTugFootstep() {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('tug_step', 135)) return;
    const now = ctx.currentTime;
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: jitter(950, 0.1), q: 1.5, startTime: now, duration: 0.055, gain: 0.11 });
    this._playTone(this.sfxGain, { type: 'sine', freq: jitter(105, 0.08), endFreq: 50, startTime: now, duration: 0.06, gain: 0.14 });
  }

  playRopeTension(stress = 0.6) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('tug_tension', 210)) return;
    const now = ctx.currentTime;
    // Creaking hemp rope groan under extreme stress
    const baseF = 180 + Math.max(0, Math.min(1, stress)) * 160;
    this._playTone(this.sfxGain, { type: 'sawtooth', freq: jitter(baseF, 0.08), endFreq: baseF * 1.18, startTime: now, duration: 0.14, gain: 0.08 });
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 680, q: 4.5, startTime: now, duration: 0.12, gain: 0.09 });
  }

  playCrowdCheer(intensity = 0.7) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('tug_cheer', 550)) return;
    const now = ctx.currentTime;
    const dur = 0.45 + intensity * 0.35;
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 920, endFreq: 1380, q: 1.1, startTime: now, duration: dur, gain: 0.14 + intensity * 0.12, attack: 0.08 });
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 2200, endFreq: 2600, q: 1.4, startTime: now + 0.04, duration: dur * 0.9, gain: 0.08 + intensity * 0.06, attack: 0.09 });
  }

  playTugVictory() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Stadium brass fanfare + crowd eruption!
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._playTone(this.sfxGain, { type: 'sawtooth', freq: f, startTime: now + i * 0.06, duration: 0.48, gain: 0.12 });
      this._playTone(this.sfxGain, { type: 'triangle', freq: f, startTime: now + i * 0.06, duration: 0.52, gain: 0.14 });
    });
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 1200, endFreq: 1850, q: 0.9, startTime: now + 0.05, duration: 0.85, gain: 0.24, attack: 0.06 });
  }

  playTugDefeat() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Mud/water pit fall splash + descending defeat brass
    this._playFilteredNoise(this.sfxGain, { filterType: 'lowpass', freq: 1400, endFreq: 350, q: 1.2, startTime: now, duration: 0.32, gain: 0.28 });
    [349.23, 311.13, 261.63, 196.0].forEach((f, i) => {
      this._playTone(this.sfxGain, { type: 'sawtooth', freq: f, startTime: now + 0.08 + i * 0.1, duration: 0.28, gain: 0.14 });
    });
  }

  // ==================== 7. WATER GUN CHALLENGE SOUND SUITE ====================
  playWaterGunShoot() {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('water-shoot', 65)) return;
    const now = ctx.currentTime;
    // Pressurized water jet squirt + pump pop
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'bandpass',
      freq: 2200,
      endFreq: 950,
      q: 1.6,
      startTime: now,
      duration: 0.11,
      gain: 0.18
    });
    this._playTone(this.sfxGain, {
      type: 'sine',
      freq: 460,
      endFreq: 210,
      startTime: now,
      duration: 0.08,
      gain: 0.12
    });
  }

  playWaterSplashHit(isPlayerHit = false) {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('water-hit', 70)) return;
    const now = ctx.currentTime;
    this._playFilteredNoise(this.sfxGain, {
      filterType: 'lowpass',
      freq: isPlayerHit ? 1400 : 2100,
      endFreq: 420,
      q: 1.1,
      startTime: now,
      duration: 0.16,
      gain: 0.24
    });
    this._playTone(this.sfxGain, {
      type: 'triangle',
      freq: isPlayerHit ? 190 : 520,
      endFreq: isPlayerHit ? 95 : 780,
      startTime: now,
      duration: 0.09,
      gain: 0.14
    });
  }

  playWaterCountdown(step = 3) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freq = step === 0 ? 880 : 520;
    this._playTone(this.sfxGain, {
      type: 'triangle',
      freq,
      endFreq: step === 0 ? 1046.5 : freq,
      startTime: now,
      duration: step === 0 ? 0.24 : 0.12,
      gain: 0.2
    });
  }

  playWaterVictory() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._playTone(this.sfxGain, { type: 'triangle', freq: f, startTime: now + i * 0.07, duration: 0.34, gain: 0.18 });
    });
  }

  playWaterDefeat() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playFilteredNoise(this.sfxGain, { filterType: 'lowpass', freq: 1200, endFreq: 300, q: 1.0, startTime: now, duration: 0.35, gain: 0.22 });
    [329.63, 293.66, 246.94, 196.0].forEach((f, i) => {
      this._playTone(this.sfxGain, { type: 'sawtooth', freq: f, startTime: now + 0.08 + i * 0.1, duration: 0.26, gain: 0.12 });
    });
  }

  // ==================== 8. DART CHALLENGE SOUND SUITE ====================
  playDartThrow() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playFilteredNoise(this.sfxGain, { filterType: 'bandpass', freq: 1800, endFreq: 750, q: 1.5, startTime: now, duration: 0.12, gain: 0.16 });
    this._playTone(this.sfxGain, { type: 'sine', freq: 380, endFreq: 190, startTime: now, duration: 0.09, gain: 0.1 });
  }

  playDartHit(points = 20) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isHigh = points >= 50;
    this._playTone(this.sfxGain, { type: 'triangle', freq: 150, endFreq: 58, startTime: now, duration: 0.1, gain: 0.24 });
    this._playFilteredNoise(this.sfxGain, { filterType: 'lowpass', freq: 1100, q: 1.2, startTime: now, duration: 0.06, gain: 0.18 });
    if (isHigh) {
      this._playTone(this.sfxGain, { type: 'sine', freq: 880, endFreq: 1174.66, startTime: now + 0.03, duration: 0.16, gain: 0.14 });
    }
  }

  playDartWheelTick() {
    const ctx = this.ensure();
    if (!ctx || !this._canTrigger('dart-tick', 75)) return;
    const now = ctx.currentTime;
    this._playTone(this.sfxGain, { type: 'triangle', freq: 620, endFreq: 380, startTime: now, duration: 0.025, gain: 0.05 });
  }

  playDartVictory() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._playTone(this.sfxGain, { type: 'triangle', freq: f, startTime: now + i * 0.07, duration: 0.34, gain: 0.18 });
    });
  }

  playDartDefeat() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [329.63, 293.66, 246.94, 196.0].forEach((f, i) => {
      this._playTone(this.sfxGain, { type: 'sawtooth', freq: f, startTime: now + 0.06 + i * 0.1, duration: 0.24, gain: 0.12 });
    });
  }
}

export const sound = new SoundEngine();
