/* ============================================================
   搖擺回聲彈 ECHO POP — Turn-Based Swaying Bubble Shooter
   - 4 Colors | Drop 1 row every 5 shots (0 real-time pressure)
   - 4+ Match spawns an upward Echo Ball for chain reactions
   - All-Clear or every 1,200 pts triggers 3-Reel Progressive Slot
   ============================================================ */

(() => {
  'use strict';

  const W = 380;
  const H = 500;
  const R = 16;
  const DIAM = R * 2;
  const ROW_H = 28;
  const TOP_Y = 24;
  const GRID_LEFT = (W - 10 * DIAM) / 2; // 30px
  const DANGER_Y = 418;
  const LAUNCH_X = W / 2;
  const LAUNCH_Y = 466;
  const DROP_EVERY = 5;
  const SLOT_SCORE_STEP = 2000;
  const STORAGE_KEY = 'echo_pop_pwa_v2';

  function getSlotStepForScore(score) {
    if (score >= 150000) return 5000;
    if (score >= 60000) return 3500;
    if (score >= 30000) return 2500;
    return 2000;
  }

  const COLORS = [
    { id: 0, fill: '#FF5E4D', light: '#FFB3A7', dark: '#A62119', name: '熔岩星' },
    { id: 1, fill: '#47B5FF', light: '#B8E5FF', dark: '#135D9E', name: '冰晶星' },
    { id: 2, fill: '#FFD147', light: '#FFF0A8', dark: '#B37A09', name: '金環星' },
    { id: 3, fill: '#38E5A2', light: '#B2FBE0', dark: '#0D8A5A', name: '星雲球' }
  ];

  const SLOT_SYMBOLS = [
    {
      id: 'aim',
      name: '鎖定',
      desc: '雷射鎖定 +1',
      megaDesc: '超級大獎！雷射鎖定 +3',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="#38BDF8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>'
    },
    {
      id: 'undo',
      name: '回溯',
      desc: '時空回溯 +1',
      megaDesc: '超級大獎！時空回溯 +3',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="#A78BFA" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h10a6 6 0 1 1 0 12H9"/><path d="m7 6-4 4 4 4"/></svg>'
    },
    {
      id: 'wild',
      name: '超新星',
      desc: '超新星百搭 +1',
      megaDesc: '超級大獎！超新星 +3',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="5" fill="#FFD147"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M19.1 4.9l-2.8 2.8M7.7 16.3l-2.8 2.8" stroke="#38E5A2"/></svg>'
    },
    {
      id: 'bomb',
      name: '隕石',
      desc: '熔岩隕石 +1',
      megaDesc: '超級大獎！熔岩隕石 +3',
      svg: '<svg viewBox="0 0 24 24" fill="none"><polygon points="12,3 19,6 21,13 16,20 8,21 3,15 5,7" fill="#5A392E" stroke="#FF7A45" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 9l4 3-1 5M12 12l5-2" stroke="#FFB347" stroke-width="1.6" stroke-linecap="round"/></svg>'
    },
    {
      id: 'shield',
      name: '力場',
      desc: '軌道力場 3 發',
      megaDesc: '超級大獎！軌道力場 8 發',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="#38BDF8" stroke-width="2" stroke-linejoin="round"><path d="M12 3 4 6.5v5.5c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6.5L12 3Z" fill="rgba(56,189,248,0.2)"/></svg>'
    },
    {
      id: 'score',
      name: '星核',
      desc: '能量分數 +180',
      megaDesc: '超級大獎！全道具 +1 ＆ +600 分',
      svg: '<svg viewBox="0 0 24 24" fill="none"><polygon points="12,2 20,9 12,22 4,9" fill="#C084FC" stroke="#F5D0FE" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 9h16M12 2v20" stroke="#F5D0FE" stroke-width="1.2"/></svg>'
    }
  ];

  /* ---------------- Audio (Space Ambient BGM + Juicy SFX) ---------------- */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfxGain = null;
      this.bgmGain = null;
      this.bgmFilter = null;
      this.echoDelay = null;
      this.noiseBuffer = null;

      this.bgmEnabled = true;
      this.sfxEnabled = true;
      this.bgmRunning = false;
      this.bgmTimer = null;
      this.shimmerTimer = null;
      this.chordStep = 0;
    }

    initContext() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();

      // Master compressor so big chains & explosions stay warm and never clip
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.15;
      comp.connect(this.ctx.destination);
      this.master = comp;

      // SFX bus
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 1.0 : 0.0;
      this.sfxGain.connect(this.master);

      // BGM bus (subtle space ambient)
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.0;
      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = 520;
      this.bgmFilter.Q.value = 0.7;
      this.bgmFilter.connect(this.bgmGain);
      this.bgmGain.connect(this.master);

      // Soft space delay for shimmer & echo ball
      this.echoDelay = this.ctx.createDelay(1.0);
      this.echoDelay.delayTime.value = 0.34;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.28;
      const echoLp = this.ctx.createBiquadFilter();
      echoLp.type = 'lowpass';
      echoLp.frequency.value = 1400;
      this.echoDelay.connect(echoLp);
      echoLp.connect(fb);
      fb.connect(this.echoDelay);
      echoLp.connect(this.bgmGain);

      // Pre-bake 0.5s white noise buffer for bomb whoosh
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Recover cleanly if iOS interrupts/resumes the AudioContext
      this.ctx.onstatechange = () => {
        if (!this.ctx) return;
        if (this.ctx.state === 'running') {
          if (this.bgmEnabled && this.bgmGain) {
            this.bgmGain.gain.setTargetAtTime(0.048, this.ctx.currentTime, 0.3);
            if (!this.bgmRunning) this.startBGM();
          }
        } else {
          this.stopBGM();
        }
      };

      return true;
    }

    wakeIOSAudio() {
      if (!this.ctx) return;
      try {
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch (_) {}
    }

    unlock() {
      if (!this.bgmEnabled && !this.sfxEnabled) return;
      if (!this.initContext()) return;
      if (this.ctx.state !== 'running') {
        this.wakeIOSAudio();
        this.ctx.resume().then(() => {
          if (this.bgmEnabled) {
            if (this.bgmGain) {
              this.bgmGain.gain.setTargetAtTime(0.048, this.ctx.currentTime, 0.3);
            }
            if (!this.bgmRunning) this.startBGM();
          }
        }).catch(() => {});
      } else if (this.bgmEnabled) {
        if (this.bgmGain) {
          this.bgmGain.gain.setTargetAtTime(0.048, this.ctx.currentTime, 0.3);
        }
        if (!this.bgmRunning) this.startBGM();
      }
    }

    setSettings(bgmEnabled, sfxEnabled) {
      this.bgmEnabled = bgmEnabled;
      this.sfxEnabled = sfxEnabled;
      if (this.ctx) {
        const now = this.ctx.currentTime;
        if (this.sfxGain) {
          this.sfxGain.gain.setTargetAtTime(sfxEnabled ? 1.0 : 0.0, now, 0.02);
        }
        if (this.bgmGain) {
          this.bgmGain.gain.setTargetAtTime(bgmEnabled ? 0.048 : 0.0, now, 0.25);
        }
      }
      if (bgmEnabled) {
        if (this.ctx && this.ctx.state === 'running') this.startBGM();
      } else {
        this.stopBGM();
      }
    }

    pauseBGMForBackground() {
      this.stopBGM();
    }

    resumeBGMFromBackground() {
      if (!this.ctx || !this.bgmGain) return;
      if (this.bgmEnabled) {
        if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
        if (this.ctx.state === 'running') {
          this.bgmGain.gain.setTargetAtTime(0.048, this.ctx.currentTime, 0.4);
          if (!this.bgmRunning) this.startBGM();
        }
      }
    }

    startBGM() {
      if (!this.ctx || !this.bgmEnabled || this.bgmRunning) return;
      this.bgmRunning = true;
      const now = this.ctx.currentTime;
      this.bgmGain.gain.setTargetAtTime(0.048, now, 0.8);

      const chords = [
        [130.81, 196.00, 246.94, 293.66], // Cmaj9
        [110.00, 164.81, 246.94, 293.66], // Am9
        [174.61, 261.63, 329.63, 392.00], // Fmaj9
        [196.00, 261.63, 293.66, 329.63]  // G6sus4
      ];

      const playPadChord = () => {
        if (!this.bgmRunning || !this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const chord = chords[this.chordStep % chords.length];
        this.chordStep += 1;
        const t = this.ctx.currentTime;
        const dur = 6.6;

        chord.forEach((freq, idx) => {
          const osc1 = this.ctx.createOscillator();
          const osc2 = this.ctx.createOscillator();
          const vGain = this.ctx.createGain();
          osc1.type = 'sine';
          osc2.type = 'triangle';
          osc1.frequency.setValueAtTime(freq, t);
          osc2.frequency.setValueAtTime(freq * 1.003, t); // gentle cosmic detune

          const peak = idx === 0 ? 0.24 : 0.14;
          vGain.gain.setValueAtTime(0.0001, t);
          vGain.gain.linearRampToValueAtTime(peak, t + 2.0);
          vGain.gain.setValueAtTime(peak, t + dur - 2.4);
          vGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

          osc1.connect(vGain);
          osc2.connect(vGain);
          vGain.connect(this.bgmFilter);
          osc1.start(t);
          osc2.start(t);
          osc1.stop(t + dur + 0.1);
          osc2.stop(t + dur + 0.1);
        });
      };

      const playStarShimmer = () => {
        if (!this.bgmRunning || !this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const notes = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1318.51];
        const freq = notes[Math.floor(Math.random() * notes.length)];
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
        osc.connect(g);
        g.connect(this.bgmGain);
        g.connect(this.echoDelay);
        osc.start(t);
        osc.stop(t + 2.5);
      };

      playPadChord();
      this.bgmTimer = setInterval(playPadChord, 5400);
      this.shimmerTimer = setInterval(() => {
        if (Math.random() < 0.72) playStarShimmer();
      }, 2800);
    }

    stopBGM() {
      this.bgmRunning = false;
      clearInterval(this.bgmTimer);
      clearInterval(this.shimmerTimer);
      this.bgmTimer = null;
      this.shimmerTimer = null;
      if (this.ctx && this.bgmGain) {
        this.bgmGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.18);
      }
    }

    tone(f1, f2, dur = 0.09, type = 'triangle', gain = 0.08, delay = 0) {
      if (!this.sfxEnabled || !this.ctx || !this.sfxGain) return;
      const now = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f1, now);
      if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(35, f2), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gain, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g);
      g.connect(this.sfxGain);
      o.start(now);
      o.stop(now + dur + 0.02);
    }

    shoot() {
      // Crisp bouncy thwip + soft sub punch
      this.tone(250, 560, 0.085, 'triangle', 0.09);
      this.tone(140, 62, 0.065, 'sine', 0.08);
    }

    bounce() {
      // Glassy water-drop wall tap
      const jitter = (Math.random() - 0.5) * 36;
      this.tone(480 + jitter, 350 + jitter, 0.05, 'sine', 0.055);
      this.tone(960 + jitter, 720, 0.035, 'sine', 0.022);
    }

    stick() {
      // Cushioned soft plop
      this.tone(240, 150, 0.07, 'sine', 0.065);
    }

    pop(count = 3, chain = 1) {
      // Ascending major pentatonic chime cascade (soothing & super rewarding!)
      const scale = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66, 1318.51, 1567.98];
      const baseIdx = Math.min(scale.length - 3, Math.max(0, (chain - 1) * 2));
      const notes = Math.min(6, Math.max(2, count));
      for (let i = 0; i < notes; i++) {
        const freq = scale[Math.min(scale.length - 1, baseIdx + i)];
        const d = i * 0.034;
        // Bubble pop + crystal chime harmonic
        this.tone(freq * 0.85, freq * 1.15, 0.09, 'sine', 0.08, d);
        this.tone(freq, freq * 1.01, 0.17, 'triangle', 0.06, d + 0.008);
      }
    }

    dropFloating(count = 1) {
      // Cascading marimba raindrop tumble
      const scale = [783.99, 659.25, 587.33, 523.25, 659.25, 783.99, 1046.50];
      const n = Math.min(7, Math.max(1, count));
      for (let i = 0; i < n; i++) {
        const freq = scale[i % scale.length];
        this.tone(freq, freq * 1.12, 0.11, 'sine', 0.06, i * 0.038);
      }
    }

    echo() {
      // Joyful twin-bell cosmic burst
      this.tone(523.25, 1046.5, 0.18, 'sine', 0.09);
      this.tone(783.99, 1567.98, 0.2, 'triangle', 0.065, 0.045);
      this.tone(1046.5, 1318.5, 0.18, 'sine', 0.045, 0.11);
    }

    bomb() {
      if (!this.sfxEnabled || !this.ctx || !this.sfxGain) return;
      // Punchy warm sub-boom + filtered noise whoosh + sparkle
      this.tone(155, 38, 0.26, 'sine', 0.16);
      this.tone(110, 46, 0.2, 'triangle', 0.1);
      if (this.noiseBuffer) {
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1100, now);
        lp.frequency.exponentialRampToValueAtTime(110, now + 0.28);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.14, now);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        src.connect(lp);
        lp.connect(ng);
        ng.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.3);
      }
      this.tone(880, 1320, 0.14, 'sine', 0.045, 0.08);
    }

    wild() {
      [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) => {
        this.tone(f, f * 1.02, 0.14, 'sine', 0.065, i * 0.032);
      });
    }

    aim() {
      this.tone(880, 880, 0.08, 'sine', 0.07);
      this.tone(1318.5, 1318.5, 0.14, 'sine', 0.075, 0.055);
    }

    bombArm() {
      this.tone(220, 330, 0.1, 'triangle', 0.08);
      this.tone(440, 520, 0.08, 'sine', 0.05, 0.04);
    }

    swap() {
      this.tone(392, 523.25, 0.07, 'triangle', 0.065);
    }

    undo() {
      this.tone(523.25, 349.23, 0.09, 'triangle', 0.065);
    }

    rowDrop() {
      this.tone(165, 92, 0.14, 'triangle', 0.07);
    }

    blackhole() {
      this.tone(150, 42, 0.34, 'sine', 0.11);
      this.tone(240, 75, 0.28, 'triangle', 0.06, 0.04);
    }

    slotTick(reelIdx = 0) {
      const base = 520 + reelIdx * 115;
      this.tone(base, base * 1.06, 0.028, 'sine', 0.04);
    }

    slotStop(reelIdx = 0) {
      const notes = [523.25, 659.25, 783.99];
      const f = notes[reelIdx % 3];
      this.tone(f * 0.75, f, 0.09, 'triangle', 0.095);
      this.tone(f * 2, f * 2, 0.14, 'sine', 0.045, 0.02);
    }

    win() {
      [523.25, 659.25, 783.99, 1046.50].forEach((f, i) => {
        this.tone(f, f * 1.02, 0.22, 'triangle', 0.085, i * 0.075);
      });
    }

    megaWin() {
      [523.25, 659.25, 783.99, 987.77, 1046.50, 1318.51, 1567.98].forEach((f, i) => {
        this.tone(f, f * 1.02, 0.26, 'sine', 0.085, i * 0.06);
        this.tone(f, f, 0.22, 'triangle', 0.045, i * 0.06);
      });
    }

    lose() {
      [329.63, 293.66, 261.63, 220.00].forEach((f, i) => {
        this.tone(f, f * 0.96, 0.24, 'sine', 0.065, i * 0.11);
      });
    }
  }
  const sfx = new SoundEngine();

  /* ---------------- DOM ---------------- */
  const el = {
    canvas: document.getElementById('game-canvas'),
    streakPill: document.getElementById('streak-pill'),
    toast: document.getElementById('toast-banner'),
    scoreVal: document.getElementById('score-val'),
    bestVal: document.getElementById('best-val'),
    slotGoalVal: document.getElementById('slot-goal-val'),
    dropCard: document.getElementById('drop-card'),
    dropLabel: document.getElementById('drop-label'),
    dropVal: document.getElementById('drop-val'),
    btnSwap: document.getElementById('btn-swap-ball'),
    nextDot: document.getElementById('next-ball-dot'),
    itemAim: document.getElementById('item-aim'),
    itemUndo: document.getElementById('item-undo'),
    itemWild: document.getElementById('item-wild'),
    itemBomb: document.getElementById('item-bomb'),
    cntAim: document.getElementById('cnt-aim'),
    cntUndo: document.getElementById('cnt-undo'),
    cntWild: document.getElementById('cnt-wild'),
    cntBomb: document.getElementById('cnt-bomb'),
    btnSettings: document.getElementById('btn-settings'),
    settingsModal: document.getElementById('settings-modal'),
    toggleBgm: document.getElementById('toggle-bgm'),
    toggleSfx: document.getElementById('toggle-sfx'),
    btnSettingsClose: document.getElementById('btn-settings-close'),
    btnHelp: document.getElementById('btn-help'),
    btnRestart: document.getElementById('btn-restart'),
    slotModal: document.getElementById('slot-modal'),
    slotReason: document.getElementById('slot-reason'),
    slotSubtitle: document.getElementById('slot-subtitle'),
    slotResultBox: document.getElementById('slot-result-box'),
    slotResultTitle: document.getElementById('slot-result-title'),
    slotResultDesc: document.getElementById('slot-result-desc'),
    btnSlotStop: document.getElementById('btn-slot-stop'),
    overModal: document.getElementById('over-modal'),
    overScore: document.getElementById('over-score'),
    overChain: document.getElementById('over-chain'),
    overBest: document.getElementById('over-best'),
    btnOverRestart: document.getElementById('btn-over-restart'),
    helpModal: document.getElementById('help-modal'),
    btnHelpClose: document.getElementById('btn-help-close')
  };

  const ctx = el.canvas.getContext('2d');

  /* ---------------- State ---------------- */
  let state = {
    rows: [],         // array of { offset: 0|1, cells: (null | { color, kind })[] }
    currentBall: { color: 0, kind: 'normal' },
    nextBall: { color: 1, kind: 'normal' },
    score: 0,
    bestScore: 0,
    bestChain: 0,
    streak: 0,
    pendingBlackHole: false,
    clutchCooldownShots: 0,
    nextSlotAt: SLOT_SCORE_STEP,
    slotCount: 0,
    shotsLeftToDrop: DROP_EVERY,
    shieldLeft: 0,
    aimArmed: false,
    items: { aim: 1, undo: 1, wild: 0, bomb: 0 },
    bgmEnabled: true,
    sfxEnabled: true,
    isGameOver: false,
    history: []
  };

  let aimTime = 0;
  let lastFrame = performance.now();
  let projectiles = []; // active flying balls: { x, y, vx, vy, color, kind, bounces }
  let particles = [];
  let floatingTexts = [];
  let rings = [];
  let suckingBalls = [];
  let fallingBalls = [];
  let shootingStars = [];
  let nextShootingStarIn = 5;
  let shakeTime = 0;
  let shakeMag = 0;
  let launcherPop = 1;
  let toastTimer = null;
  let isResolving = false;

  /* ---------------- Persistence ---------------- */
  function saveState() {
    try {
      const payload = {
        rows: state.rows,
        currentBall: state.currentBall,
        nextBall: state.nextBall,
        score: state.score,
        bestScore: state.bestScore,
        bestChain: state.bestChain,
        streak: state.streak,
        pendingBlackHole: state.pendingBlackHole,
        clutchCooldownShots: state.clutchCooldownShots,
        nextSlotAt: state.nextSlotAt,
        slotCount: state.slotCount,
        shotsLeftToDrop: state.shotsLeftToDrop,
        shieldLeft: state.shieldLeft,
        items: state.items,
        bgmEnabled: state.bgmEnabled,
        sfxEnabled: state.sfxEnabled,
        isGameOver: state.isGameOver
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (!s || !Array.isArray(s.rows)) return false;
      state.rows = s.rows;
      state.currentBall = s.currentBall || { color: 0, kind: 'normal' };
      state.nextBall = s.nextBall || { color: 1, kind: 'normal' };
      state.score = Number(s.score) || 0;
      state.bestScore = Number(s.bestScore) || 0;
      state.bestChain = Number(s.bestChain) || 0;
      state.streak = Number(s.streak) || 0;
      state.pendingBlackHole = Boolean(s.pendingBlackHole);
      state.clutchCooldownShots = Number(s.clutchCooldownShots) || 0;
      state.nextSlotAt = Number(s.nextSlotAt) || SLOT_SCORE_STEP;
      state.slotCount = Number(s.slotCount) || 0;
      state.shotsLeftToDrop = typeof s.shotsLeftToDrop === 'number' ? s.shotsLeftToDrop : DROP_EVERY;
      state.shieldLeft = Number(s.shieldLeft) || 0;
      if (s.items) state.items = { ...state.items, ...s.items };
      if (typeof s.bgmEnabled === 'boolean') state.bgmEnabled = s.bgmEnabled;
      else if (typeof s.muted === 'boolean') state.bgmEnabled = !s.muted;
      if (typeof s.sfxEnabled === 'boolean') state.sfxEnabled = s.sfxEnabled;
      else if (typeof s.muted === 'boolean') state.sfxEnabled = !s.muted;
      state.isGameOver = Boolean(s.isGameOver);
      state.history = [];
      return true;
    } catch (_) {
      return false;
    }
  }

  /* ---------------- Grid Geometry ---------------- */
  function colsInRow(r) {
    return state.rows[r] && state.rows[r].offset === 1 ? 9 : 10;
  }

  function cellPos(r, c) {
    const offset = state.rows[r] ? state.rows[r].offset : (r % 2);
    const x = GRID_LEFT + R + c * DIAM + (offset === 1 ? R : 0);
    const y = TOP_Y + r * ROW_H;
    return { x, y };
  }

  function getNeighbors(r, c) {
    const off = state.rows[r].offset;
    const dirs = [
      [r, c - 1],
      [r, c + 1],
      [r - 1, c - (off === 0 ? 1 : 0)],
      [r - 1, c + (off === 0 ? 0 : 1)],
      [r + 1, c - (off === 0 ? 1 : 0)],
      [r + 1, c + (off === 0 ? 0 : 1)]
    ];
    return dirs.filter(([nr, nc]) =>
      nr >= 0 && nr < state.rows.length && nc >= 0 && nc < colsInRow(nr)
    );
  }

  function makeRow(offset) {
    const count = offset === 1 ? 9 : 10;
    const cells = [];
    const clusterChance = state.score >= 100000 ? 0 : (state.score >= 50000 ? 0.05 : 0.12);
    const disperseChance = state.score >= 100000 ? 0.45 : 0;

    for (let c = 0; c < count; c++) {
      let color = Math.floor(Math.random() * COLORS.length);
      if (c > 0) {
        if (clusterChance > 0 && Math.random() < clusterChance) {
          color = cells[c - 1].color;
        } else if (disperseChance > 0 && color === cells[c - 1].color && Math.random() < disperseChance) {
          color = (color + 1 + Math.floor(Math.random() * (COLORS.length - 1))) % COLORS.length;
        }
      }
      cells.push({ color, kind: 'normal' });
    }
    return { offset, cells };
  }

  function trimEmptyBottomRows() {
    while (state.rows.length > 0) {
      const last = state.rows[state.rows.length - 1];
      if (last.cells.every(cell => cell === null)) {
        state.rows.pop();
      } else {
        break;
      }
    }
  }

  function countBubbles() {
    let n = 0;
    for (const row of state.rows) {
      for (const cell of row.cells) if (cell) n++;
    }
    return n;
  }

  function randomActiveColor() {
    const present = new Set();
    for (const row of state.rows) {
      for (const cell of row.cells) {
        if (cell && cell.kind === 'normal') present.add(cell.color);
      }
    }
    if (present.size > 0) {
      const arr = [...present];
      return arr[Math.floor(Math.random() * arr.length)];
    }
    return Math.floor(Math.random() * COLORS.length);
  }

  /* ---------------- Toast & Floating Text ---------------- */
  function showToast(text, ms = 1900) {
    clearTimeout(toastTimer);
    el.toast.textContent = text;
    el.toast.hidden = false;
    toastTimer = setTimeout(() => { el.toast.hidden = true; }, ms);
  }

  function addFloatingText(x, y, text, color = '#F8FAFC') {
    floatingTexts.push({ x, y, text, color, life: 1.0 });
  }

  function spawnBurst(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const sp = 1.4 + Math.random() * 2.6;
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.8,
        r: 3 + Math.random() * 3,
        color,
        life: 1.0,
        noGravity: false
      });
    }
  }

  function spawnImplosion(fromX, fromY, toX, toY, color, count = 4) {
    for (let i = 0; i < count; i++) {
      const dx = toX - fromX;
      const dy = toY - fromY;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const sp = dist / 14;
      particles.push({
        x: fromX + (Math.random() - 0.5) * 10,
        y: fromY + (Math.random() - 0.5) * 10,
        vx: (dx / dist) * sp,
        vy: (dy / dist) * sp,
        r: 2.5 + Math.random() * 2.5,
        color,
        life: 0.75,
        noGravity: true
      });
    }
  }

  function placeBlackHoleInRow(r) {
    if (!state.rows[r]) return;
    const cols = colsInRow(r);
    const minC = Math.min(2, cols - 1);
    const maxC = Math.max(minC, cols - 3);
    const c = minC + Math.floor(Math.random() * (maxC - minC + 1));
    state.rows[r].cells[c] = { color: -1, kind: 'blackhole' };
  }

  /* ---------------- New Game & Undo ---------------- */
  function startNewGame() {
    state.rows = [];
    for (let r = 0; r < 5; r++) {
      state.rows.push(makeRow(r % 2));
    }
    // Guarantee 1 black hole on the initial board
    placeBlackHoleInRow(2 + Math.floor(Math.random() * 2));

    state.currentBall = { color: randomActiveColor(), kind: 'normal' };
    state.nextBall = { color: randomActiveColor(), kind: 'normal' };
    state.score = 0;
    state.bestChain = 0;
    state.streak = 0;
    state.pendingBlackHole = false;
    state.clutchCooldownShots = 0;
    state.nextSlotAt = SLOT_SCORE_STEP;
    state.slotCount = 0;
    state.shotsLeftToDrop = DROP_EVERY;
    state.shieldLeft = 0;
    state.aimArmed = false;
    state.items = { aim: 1, undo: 1, wild: 0, bomb: 0 };
    state.isGameOver = false;
    state.history = [];
    projectiles = [];
    isResolving = false;
    slotState.active = false;
    slotState.spinning = [false, false, false];
    el.overModal.hidden = true;
    el.slotModal.hidden = true;
    updateHUD();
    saveState();
  }

  function pushUndo() {
    state.history.push({
      rows: JSON.parse(JSON.stringify(state.rows)),
      currentBall: { ...state.currentBall },
      nextBall: { ...state.nextBall },
      score: state.score,
      bestChain: state.bestChain,
      streak: state.streak,
      pendingBlackHole: state.pendingBlackHole,
      clutchCooldownShots: state.clutchCooldownShots,
      nextSlotAt: state.nextSlotAt,
      shotsLeftToDrop: state.shotsLeftToDrop,
      shieldLeft: state.shieldLeft
    });
    if (state.history.length > 6) state.history.shift();
  }

  function handleUndo() {
    sfx.unlock();
    if (isResolving || state.isGameOver || state.items.undo <= 0 || state.history.length === 0) return;
    const snap = state.history.pop();
    state.rows = snap.rows;
    state.currentBall = snap.currentBall;
    state.nextBall = snap.nextBall;
    state.score = snap.score;
    state.bestChain = snap.bestChain ?? state.bestChain;
    state.streak = snap.streak ?? 0;
    state.pendingBlackHole = Boolean(snap.pendingBlackHole);
    state.clutchCooldownShots = snap.clutchCooldownShots ?? 0;
    state.nextSlotAt = snap.nextSlotAt;
    state.shotsLeftToDrop = snap.shotsLeftToDrop;
    state.shieldLeft = snap.shieldLeft;
    state.items.undo -= 1;
    state.aimArmed = false;
    sfx.undo();
    showToast('已撤回上一發');
    updateHUD();
    saveState();
  }

  /* ---------------- Swaying Aim Calculation ---------------- */
  function getAimAngle() {
    // Rhythmic sway between -58 deg and +58 deg around straight up (-PI/2)
    const speed = state.aimArmed ? 0.55 : 2.05;
    const maxAngle = 1.01;
    return -Math.PI / 2 + Math.sin(aimTime * speed) * maxAngle;
  }

  function computeAimRay(angle, maxBounces = 2) {
    const pts = [{ x: LAUNCH_X, y: LAUNCH_Y }];
    let x = LAUNCH_X;
    let y = LAUNCH_Y;
    let dx = Math.cos(angle);
    let dy = Math.sin(angle);
    let bounces = 0;

    for (let step = 0; step < 260; step++) {
      x += dx * 4;
      y += dy * 4;
      if (x <= R + 4) {
        x = R + 4;
        dx = Math.abs(dx);
        pts.push({ x, y });
        if (++bounces > maxBounces) break;
      } else if (x >= W - R - 4) {
        x = W - R - 4;
        dx = -Math.abs(dx);
        pts.push({ x, y });
        if (++bounces > maxBounces) break;
      }
      if (y <= TOP_Y) {
        pts.push({ x, y: TOP_Y });
        break;
      }
      let hit = false;
      for (let r = 0; r < state.rows.length; r++) {
        for (let c = 0; c < colsInRow(r); c++) {
          if (!state.rows[r].cells[c]) continue;
          const p = cellPos(r, c);
          if (Math.hypot(x - p.x, y - p.y) <= DIAM - 3) {
            pts.push({ x, y });
            hit = true;
            break;
          }
        }
        if (hit) break;
      }
      if (hit) break;
    }
    if (pts.length === 1) pts.push({ x, y });
    return pts;
  }

  /* ---------------- Shooting & Snapping ---------------- */
  function fireShot() {
    if (isResolving || state.isGameOver || !el.slotModal.hidden || !el.helpModal.hidden || !el.settingsModal.hidden) return;
    const angle = getAimAngle();
    sfx.unlock();
    pushUndo();
    const speed = 15;
    const ball = { ...state.currentBall };
    const wasAimArmed = state.aimArmed;
    state.aimArmed = false;

    // Refill launcher
    state.currentBall = { ...state.nextBall };
    state.nextBall = { color: randomActiveColor(), kind: 'normal' };

    isResolving = true;
    launcherPop = 0.62;
    sfx.shoot();

    rings.push({
      x: LAUNCH_X,
      y: LAUNCH_Y,
      r: R * 0.65,
      maxR: R * 2.25,
      color: ball.kind === 'bomb' ? '#FF7A45' : '#38BDF8',
      life: 1.0,
      lineWidth: 2.5,
      inward: false
    });

    projectiles.push({
      x: LAUNCH_X,
      y: LAUNCH_Y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color: ball.color,
      kind: ball.kind,
      bounces: 0,
      trailTick: 0,
      precision: wasAimArmed
    });

    updateHUD();
  }

  function findBestSnapCell(px, py) {
    // Ensure at least one empty row below the bottom-most row so balls can snap naturally
    const neededRows = Math.max(state.rows.length + 1, 1);
    while (state.rows.length < neededRows) {
      const prevOffset = state.rows.length > 0 ? state.rows[state.rows.length - 1].offset : 1;
      state.rows.push({ offset: prevOffset === 0 ? 1 : 0, cells: Array(prevOffset === 0 ? 9 : 10).fill(null) });
    }

    let best = null;
    let bestDist = Infinity;

    for (let r = 0; r < state.rows.length; r++) {
      for (let c = 0; c < colsInRow(r); c++) {
        if (state.rows[r].cells[c] !== null) continue;
        // Must touch ceiling (r === 0) or at least one existing bubble
        const hasSupport = r === 0 || getNeighbors(r, c).some(([nr, nc]) => state.rows[nr].cells[nc] !== null);
        if (!hasSupport) continue;

        const p = cellPos(r, c);
        const d = Math.hypot(px - p.x, py - p.y);
        if (d < bestDist) {
          bestDist = d;
          best = { r, c };
        }
      }
    }
    return best;
  }

  function isNearDangerZone() {
    for (let r = 0; r < state.rows.length; r++) {
      const y = TOP_Y + r * ROW_H;
      if (y + R >= DANGER_Y - ROW_H * 2 && state.rows[r].cells.some(c => c !== null)) {
        return true;
      }
    }
    return false;
  }

  /* ---------------- Black Hole 2-Ring + Boundary Same-Color Devour ---------------- */
  function triggerAdjacentBlackHoles(clearedSet) {
    const bhQueue = [];
    const triggeredBHs = new Set();

    for (const k of clearedSet) {
      const [cr, cc] = k.split(',').map(Number);
      for (const [nr, nc] of getNeighbors(cr, cc)) {
        const nbr = state.rows[nr] && state.rows[nr].cells[nc];
        if (nbr && nbr.kind === 'blackhole') {
          const bk = `${nr},${nc}`;
          if (!triggeredBHs.has(bk)) bhQueue.push([nr, nc]);
        }
      }
    }

    let devouredCount = 0;
    while (bhQueue.length > 0) {
      const [bhR, bhC] = bhQueue.shift();
      const bk = `${bhR},${bhC}`;
      if (triggeredBHs.has(bk)) continue;
      triggeredBHs.add(bk);

      const bhPos = cellPos(bhR, bhC);
      const distMap = new Map([[bk, 0]]);
      const bfsQueue = [[bhR, bhC, 0]];

      while (bfsQueue.length > 0) {
        const [cr, cc, d] = bfsQueue.shift();
        if (d >= 2) continue;
        for (const [nr, nc] of getNeighbors(cr, cc)) {
          const nk = `${nr},${nc}`;
          if (!distMap.has(nk) || distMap.get(nk) > d + 1) {
            distMap.set(nk, d + 1);
            bfsQueue.push([nr, nc, d + 1]);
          }
        }
      }

      const localDevoured = new Set();
      for (const [k, d] of distMap.entries()) {
        const [kr, kc] = k.split(',').map(Number);
        const cell = state.rows[kr] && state.rows[kr].cells[kc];
        if (!cell) continue;
        localDevoured.add(k);

        if (cell.kind === 'blackhole' && !triggeredBHs.has(k)) {
          bhQueue.push([kr, kc]);
        }

        // Outer boundary (ring 2): devour adjacent same-color balls
        if (d === 2 && cell.kind !== 'blackhole') {
          for (const [nr, nc] of getNeighbors(kr, kc)) {
            const nk = `${nr},${nc}`;
            if (distMap.has(nk)) continue;
            const nbrCell = state.rows[nr] && state.rows[nr].cells[nc];
            if (!nbrCell || nbrCell.kind === 'blackhole') continue;
            const sameColor =
              (cell.kind === 'normal' && (nbrCell.color === cell.color || nbrCell.kind === 'wild')) ||
              (cell.kind === 'wild' && nbrCell.kind === 'normal');
            if (sameColor) {
              localDevoured.add(nk);
            }
          }
        }
      }

      for (const dk of localDevoured) {
        if (!clearedSet.has(dk)) devouredCount++;
        clearedSet.add(dk);
        const [dr, dc] = dk.split(',').map(Number);
        const dCell = state.rows[dr] && state.rows[dr].cells[dc];
        if (dCell) {
          const dPos = cellPos(dr, dc);
          const col = COLORS[dCell.color] ? COLORS[dCell.color].fill : '#C084FC';
          spawnImplosion(dPos.x, dPos.y, bhPos.x, bhPos.y, col, 3);
          if (dCell.kind !== 'blackhole') {
            suckingBalls.push({
              x: dPos.x,
              y: dPos.y,
              fromX: dPos.x,
              fromY: dPos.y,
              toX: bhPos.x,
              toY: bhPos.y,
              color: dCell.color,
              kind: dCell.kind,
              life: 1.0
            });
          }
        }
      }

      rings.push({
        x: bhPos.x,
        y: bhPos.y,
        r: R * 4.4,
        maxR: 4,
        color: '#C084FC',
        life: 1.0,
        lineWidth: 3.2,
        inward: true
      });
      spawnBurst(bhPos.x, bhPos.y, '#A855F7', 12);
      addFloatingText(bhPos.x, bhPos.y - 10, '黑洞吞噬！', '#E879F9');
    }

    if (triggeredBHs.size > 0) {
      sfx.blackhole();
      shakeTime = 0.22;
      shakeMag = 3;
    }
    return { triggered: triggeredBHs.size > 0, devouredCount };
  }

  /* ---------------- Match-3+, Floating Drop & Skill Bonuses ---------------- */
  function resolveSnap(r, c, ball) {
    const wasNearDanger = isNearDangerZone();
    state.rows[r].cells[c] = { color: ball.color, kind: ball.kind };
    const snapPos = cellPos(r, c);
    sfx.stick();

    let clearedSet = new Set();

    if (ball.kind === 'bomb') {
      // Meteor clears hit cell + neighbors + 1 random extra direction
      clearedSet.add(`${r},${c}`);
      for (const [nr, nc] of getNeighbors(r, c)) {
        if (state.rows[nr].cells[nc]) clearedSet.add(`${nr},${nc}`);
      }
      const nbrs = getNeighbors(r, c);
      if (nbrs.length > 0) {
        const [rr, rc] = nbrs[Math.floor(Math.random() * nbrs.length)];
        for (const [nr2, nc2] of getNeighbors(rr, rc)) {
          if (state.rows[nr2].cells[nc2]) clearedSet.add(`${nr2},${nc2}`);
        }
      }
      sfx.bomb();
      shakeTime = 0.16;
      shakeMag = 2.5;
      rings.push(
        { x: snapPos.x, y: snapPos.y, r: R * 0.5, maxR: R * 3.5, color: '#FF7A45', life: 1.0, lineWidth: 3, inward: false },
        { x: snapPos.x, y: snapPos.y, r: R * 0.3, maxR: R * 2.4, color: '#FFD147', life: 0.9, lineWidth: 2.2, inward: false }
      );
      addFloatingText(snapPos.x, snapPos.y, '隕石衝擊！', '#FF7A45');
    } else {
      // Normal or Wildcard match (blackhole cannot match by color)
      const targetColors = ball.kind === 'wild'
        ? [0, 1, 2, 3]
        : [ball.color];

      const bestGroup = new Set();
      for (const tryColor of targetColors) {
        const visited = new Set([`${r},${c}`]);
        const queue = [[r, c]];
        while (queue.length > 0) {
          const [cr, cc] = queue.shift();
          for (const [nr, nc] of getNeighbors(cr, cc)) {
            const cell = state.rows[nr].cells[nc];
            if (!cell || cell.kind === 'blackhole') continue;
            if (cell.color === tryColor || cell.kind === 'wild') {
              const k = `${nr},${nc}`;
              if (!visited.has(k)) {
                visited.add(k);
                queue.push([nr, nc]);
              }
            }
          }
        }
        if (visited.size >= 3) {
          visited.forEach(k => bestGroup.add(k));
        }
      }

      if (bestGroup.size >= 3) {
        clearedSet = bestGroup;
      }
    }

    let skipDropTick = false;

    if (clearedSet.size > 0) {
      const bhRes = triggerAdjacentBlackHoles(clearedSet);
      const clearedCells = [...clearedSet].map(k => k.split(',').map(Number));

      state.streak += 1;
      state.bestChain = Math.max(state.bestChain, state.streak);

      let sumX = 0;
      let sumY = 0;
      for (const [cr, cc] of clearedCells) {
        const cell = state.rows[cr] && state.rows[cr].cells[cc];
        if (!cell) continue;
        const p = cellPos(cr, cc);
        sumX += p.x;
        sumY += p.y;
        spawnBurst(p.x, p.y, COLORS[cell.color] ? COLORS[cell.color].fill : '#C084FC', 7);
        state.rows[cr].cells[cc] = null;
      }

      // Drop disconnected floating bubbles with falling animation
      const floating = findFloatingCells();
      for (const [fr, fc] of floating) {
        const cell = state.rows[fr].cells[fc];
        const p = cellPos(fr, fc);
        fallingBalls.push({
          x: p.x,
          y: p.y,
          vx: (Math.random() - 0.5) * 1.4,
          vy: -0.6 - Math.random() * 0.8,
          color: cell.color,
          kind: cell.kind,
          life: 1.0
        });
        state.rows[fr].cells[fc] = null;
      }

      trimEmptyBottomRows();

      const isBankShot = (ball.bounces || 0) >= 1;
      const bankMult = isBankShot ? 1.5 : 1;
      const streakMult = Math.min(2.0, 1.0 + (state.streak - 1) * 0.2);
      const isAvalanche = floating.length >= 3;
      if (isAvalanche) skipDropTick = true;

      const totalPopped = clearedCells.length + floating.length;
      const floatBonus = floating.length * (isAvalanche ? 25 : 15);
      let pts = Math.round((totalPopped * 25 + floatBonus) * bankMult * streakMult);

      const isClutchSave = state.clutchCooldownShots <= 0 && wasNearDanger && !isNearDangerZone();
      if (isClutchSave) {
        pts += 100;
        state.shieldLeft += 2;
        state.clutchCooldownShots = 8;
      }

      addScore(pts);
      sfx.pop(clearedCells.length, Math.min(state.streak, 5));
      if (floating.length > 0) {
        setTimeout(() => sfx.dropFloating(floating.length), 110);
      }
      const cx = sumX / clearedCells.length;
      const cy = sumY / clearedCells.length;

      if (ball.kind !== 'bomb' && !bhRes.triggered) {
        const ringColor = COLORS[ball.color] ? COLORS[ball.color].fill : '#38BDF8';
        rings.push({ x: cx, y: cy, r: R * 0.7, maxR: R * 2.8, color: ringColor, life: 0.9, lineWidth: 2.2, inward: false });
      }
      const tags = [];
      if (isBankShot) tags.push('彈壁 ×1.5');
      if (state.streak >= 2) tags.push(`${state.streak} 連擊 ×${streakMult.toFixed(1)}`);
      if (isAvalanche) tags.push(`雪崩 ${floating.length} 顆`);
      if (isClutchSave) tags.push('絕境救場');

      addFloatingText(cx, cy, tags.length > 0 ? `${tags[0]} +${pts}` : `+${pts}`, '#FFD147');

      // 8-hit streak queues a Black Hole for the next ceiling drop; every 4 hits grants Aim or Undo
      let streakRewardMsg = '';
      if (state.streak > 0 && state.streak % 8 === 0) {
        state.pendingBlackHole = true;
        streakRewardMsg = '8 連擊達成！下次軌道下沉將出現黑洞！';
        sfx.echo();
      } else if (state.streak % 4 === 0) {
        if (Math.random() < 0.5) {
          state.items.aim += 1;
          streakRewardMsg = '4 連擊！獲得 雷射鎖定 +1';
        } else {
          state.items.undo += 1;
          streakRewardMsg = '4 連擊！獲得 時空回溯 +1';
        }
        sfx.echo();
      }

      if (bhRes.triggered) {
        showToast(`黑洞啟動！吞噬了 ${bhRes.devouredCount} 顆周邊星體！`, 2100);
      } else if (isClutchSave) {
        sfx.echo();
        showToast('絕境救場！緊急凍結 2 發 ＋100 分！', 2200);
      } else if (streakRewardMsg) {
        showToast(streakRewardMsg, 2100);
      } else if (isAvalanche) {
        showToast(`切根雪崩！掉落 ${floating.length} 顆，本發不扣下沉！`, 1900);
      } else if (isBankShot) {
        showToast(`彈壁神射！得分 ×1.5（+${pts}）`, 1600);
      }
    } else {
      state.streak = 0;
      trimEmptyBottomRows();
    }

    if (projectiles.length === 0) {
      finishTurn({ skipDropTick });
    }
  }

  function findFloatingCells() {
    const connected = new Set();
    const queue = [];
    if (state.rows.length > 0) {
      for (let c = 0; c < colsInRow(0); c++) {
        if (state.rows[0].cells[c]) {
          connected.add(`0,${c}`);
          queue.push([0, c]);
        }
      }
    }
    while (queue.length > 0) {
      const [r, c] = queue.shift();
      for (const [nr, nc] of getNeighbors(r, c)) {
        if (!state.rows[nr].cells[nc]) continue;
        const k = `${nr},${nc}`;
        if (!connected.has(k)) {
          connected.add(k);
          queue.push([nr, nc]);
        }
      }
    }

    const floating = [];
    for (let r = 0; r < state.rows.length; r++) {
      for (let c = 0; c < colsInRow(r); c++) {
        if (state.rows[r].cells[c] && !connected.has(`${r},${c}`)) {
          floating.push([r, c]);
        }
      }
    }
    return floating;
  }

  function addScore(pts) {
    state.score += pts;
    if (state.score > state.bestScore) state.bestScore = state.score;
  }

  function checkDangerLineGameOver() {
    for (let r = 0; r < state.rows.length; r++) {
      const y = TOP_Y + r * ROW_H;
      if (y + R >= DANGER_Y && state.rows[r].cells.some(c => c !== null)) {
        state.isGameOver = true;
        sfx.lose();
        showGameOver();
        return true;
      }
    }
    return false;
  }

  function finishTurn(turnMeta = {}) {
    isResolving = false;
    trimEmptyBottomRows();
    if (state.clutchCooldownShots > 0) state.clutchCooldownShots -= 1;

    // 1. Check All-Clear -> Trigger Slot Machine!
    if (countBubbles() === 0) {
      addScore(300);
      // Refill 3 fresh rows right behind the slot modal so game continues smoothly
      for (let r = 0; r < 3; r++) state.rows.push(makeRow(r % 2));
      placeBlackHoleInRow(1);
      state.shotsLeftToDrop = DROP_EVERY;
      updateHUD();
      saveState();
      openSlotMachine('星域全清！');
      return;
    }

    // 2. Check Danger Line Game Over after shot settles
    if (checkDangerLineGameOver()) {
      updateHUD();
      saveState();
      return;
    }

    // 3. Check Score Milestone -> Trigger Slot Machine!
    if (state.score >= state.nextSlotAt) {
      const hitThreshold = state.nextSlotAt;
      state.nextSlotAt += getSlotStepForScore(hitThreshold);
      updateHUD();
      saveState();
      openSlotMachine(`突破 ${hitThreshold.toLocaleString('en-US')} 分！`);
      return;
    }

    // 4. Handle Ceiling Drop / Freeze (skip if Avalanche triggered)
    if (!turnMeta.skipDropTick) {
      if (state.shieldLeft > 0) {
        state.shieldLeft -= 1;
      } else {
        state.shotsLeftToDrop -= 1;
        if (state.shotsLeftToDrop <= 0) {
          state.shotsLeftToDrop = DROP_EVERY;
          dropNewTopRow();
        }
      }
    }

    // 5. Check Danger Line Game Over after ceiling drop
    checkDangerLineGameOver();

    updateHUD();
    saveState();
  }

  function dropNewTopRow() {
    const firstOffset = state.rows.length > 0 ? state.rows[0].offset : 0;
    const newOffset = firstOffset === 0 ? 1 : 0;
    state.rows.unshift(makeRow(newOffset));
    if (state.pendingBlackHole) {
      placeBlackHoleInRow(0);
      state.pendingBlackHole = false;
      showToast('黑洞隨軌道下沉出現了！', 1800);
    } else {
      showToast('上方降下 1 排新星體！', 1400);
    }
    trimEmptyBottomRows();
    sfx.rowDrop();
  }

  /* ---------------- 3-Reel Progressive Slot Machine ---------------- */
  const SLOT_SLOW_MS = 460;       // Original reel 1 speed
  const SLOT_MED_MS = 240;        // Original reel 2 speed
  const SLOT_FAST_MS = 115;       // Original reel 3 speed (human-limit fast)
  const SLOT_SPEED_STEP_MS = 55;  // 460 -> 405 -> 350 -> 295 -> 240
  const REEL_WIN_H = 92;
  const REEL_ITEM_H = 56;
  const REEL_ORDERS = [
    [0, 1, 2, 3, 4, 5],
    [2, 5, 0, 4, 1, 3],
    [4, 2, 5, 3, 0, 1]
  ];

  let reelStripsBuilt = false;
  let slotState = {
    active: false,
    currentReel: 0,
    indices: [0, 0, 0],
    pos: [0, 0, 0],
    speedsMs: [SLOT_SLOW_MS, SLOT_SLOW_MS, SLOT_FAST_MS],
    speedLabels: ['慢', '慢', '極限'],
    spinning: [false, false, false],
    snapping: [false, false, false],
    snapFrom: [0, 0, 0],
    snapTo: [0, 0, 0],
    snapT: [0, 0, 0]
  };

  function getReelSymbol(reelIdx, posIdx = slotState.indices[reelIdx]) {
    const order = REEL_ORDERS[reelIdx] || REEL_ORDERS[0];
    const N = order.length;
    const symIdx = order[((posIdx % N) + N) % N];
    return SLOT_SYMBOLS[symIdx];
  }

  function ensureReelStrips() {
    if (reelStripsBuilt) return;
    reelStripsBuilt = true;
    for (let i = 0; i < 3; i++) {
      const strip = document.getElementById(`reel-strip-${i}`);
      if (!strip) continue;
      const order = REEL_ORDERS[i] || REEL_ORDERS[0];
      const syms = order.map(idx => SLOT_SYMBOLS[idx]);
      const N = syms.length;
      const seq = [syms[N - 1], ...syms, syms[0], syms[1]];
      strip.innerHTML = seq.map(sym =>
        `<div class="reel-item"><span class="reel-ico">${sym.svg}</span><span class="reel-name">${sym.name}</span></div>`
      ).join('');
    }
  }

  function renderReelStrip(reelIdx, pos) {
    const strip = document.getElementById(`reel-strip-${reelIdx}`);
    if (!strip) return;
    const y = REEL_WIN_H / 2 - (pos + 1.5) * REEL_ITEM_H;
    strip.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
  }

  function getFrontSpeedLabel(frontMs) {
    if (frontMs >= 440) return '慢';
    if (frontMs >= 380) return '稍慢';
    if (frontMs >= 320) return '漸快';
    if (frontMs > SLOT_MED_MS) return '較快';
    return '中';
  }

  function openSlotMachine(reasonText) {
    ensureReelStrips();

    const count = state.slotCount || 0;
    const frontMs = Math.max(SLOT_MED_MS, SLOT_SLOW_MS - count * SLOT_SPEED_STEP_MS);
    state.slotCount = count + 1;
    saveState();

    const frontLabel = getFrontSpeedLabel(frontMs);
    const start0 = Math.floor(Math.random() * SLOT_SYMBOLS.length);
    const start1 = Math.floor(Math.random() * SLOT_SYMBOLS.length);
    const start2 = Math.floor(Math.random() * SLOT_SYMBOLS.length);
    slotState.active = true;
    slotState.currentReel = 0;
    slotState.indices = [start0, start1, start2];
    slotState.pos = [start0, start1, start2];
    slotState.speedsMs = [frontMs, frontMs, SLOT_FAST_MS];
    slotState.speedLabels = [frontLabel, frontLabel, '極限'];
    slotState.spinning = [true, true, true];
    slotState.snapping = [false, false, false];

    el.slotReason.textContent = reasonText;
    el.slotResultBox.hidden = true;
    if (frontMs <= SLOT_MED_MS) {
      el.slotSubtitle.textContent = '第 1、2 軸同步中速 → 第 3 軸極限反應！';
    } else if (count === 0) {
      el.slotSubtitle.textContent = '第 1、2 軸同步慢速 → 第 3 軸極限反應！';
    } else {
      el.slotSubtitle.textContent = `第 1、2 軸同步加速中（${frontLabel}）→ 第 3 軸極限反應！`;
    }
    el.btnSlotStop.textContent = `停下第 1 軸！（${frontLabel}）`;

    for (let i = 0; i < 3; i++) {
      const box = document.getElementById(`reel-${i}`);
      box.classList.remove('is-locked');
      box.classList.toggle('is-spinning', i === 0);
      const speedEl = document.getElementById(`reel-speed-${i}`);
      if (speedEl) speedEl.textContent = slotState.speedLabels[i];
      renderReelStrip(i, slotState.pos[i]);
    }

    el.slotModal.hidden = false;
  }

  function updateSlotReels(dt) {
    if (!slotState.active) return;
    const N = SLOT_SYMBOLS.length;
    for (let i = 0; i < 3; i++) {
      if (slotState.spinning[i]) {
        const prevStep = Math.floor(slotState.pos[i]);
        slotState.pos[i] += (1000 / slotState.speedsMs[i]) * dt;
        const nextStep = Math.floor(slotState.pos[i]);
        if (nextStep !== prevStep && i === slotState.currentReel) {
          sfx.slotTick(i);
        }
        if (slotState.pos[i] >= N) {
          slotState.pos[i] %= N;
        }
        renderReelStrip(i, slotState.pos[i]);
      } else if (slotState.snapping[i]) {
        slotState.snapT[i] = Math.min(1, slotState.snapT[i] + dt / 0.11);
        const t = slotState.snapT[i];
        const ease = 1 - (1 - t) * (1 - t);
        const cur = slotState.snapFrom[i] + (slotState.snapTo[i] - slotState.snapFrom[i]) * ease;
        renderReelStrip(i, cur);
        if (t >= 1) {
          slotState.snapping[i] = false;
          slotState.pos[i] = slotState.indices[i];
          renderReelStrip(i, slotState.pos[i]);
        }
      }
    }
  }

  function handleSlotStop() {
    sfx.unlock();
    if (!slotState.active) return;

    // If all 3 already stopped, close modal
    if (slotState.currentReel >= 3) {
      el.slotModal.hidden = true;
      slotState.active = false;
      updateHUD();
      saveState();
      return;
    }

    const r = slotState.currentReel;
    const N = SLOT_SYMBOLS.length;
    const nearest = Math.round(slotState.pos[r]);
    slotState.indices[r] = ((nearest % N) + N) % N;
    slotState.spinning[r] = false;
    slotState.snapping[r] = true;
    slotState.snapFrom[r] = slotState.pos[r];
    slotState.snapTo[r] = nearest;
    slotState.snapT[r] = 0;
    sfx.slotStop(r);

    const box = document.getElementById(`reel-${r}`);
    box.classList.remove('is-spinning');
    box.classList.add('is-locked');

    slotState.currentReel += 1;
    if (slotState.currentReel < 3) {
      const next = slotState.currentReel;
      document.getElementById(`reel-${next}`).classList.add('is-spinning');
      el.btnSlotStop.textContent = `停下第 ${next + 1} 軸！（${slotState.speedLabels[next]}）`;
    } else {
      evaluateSlotPayout();
    }
  }

  function grantReward(symId, isMega) {
    const mult = isMega ? 3 : 1;
    if (symId === 'aim') state.items.aim += mult;
    else if (symId === 'undo') state.items.undo += mult;
    else if (symId === 'wild') state.items.wild += mult;
    else if (symId === 'bomb') state.items.bomb += mult;
    else if (symId === 'shield') state.shieldLeft += isMega ? 8 : 3;
    else if (symId === 'score') {
      if (isMega) {
        state.items.aim += 1;
        state.items.undo += 1;
        state.items.wild += 1;
        state.items.bomb += 1;
        addScore(600);
      } else {
        addScore(180);
      }
    }
  }

  function evaluateSlotPayout() {
    const s0 = getReelSymbol(0);
    const s1 = getReelSymbol(1);
    const s2 = getReelSymbol(2);
    const slotCard = el.slotModal.querySelector('.slot-card');

    el.slotResultBox.hidden = false;
    el.btnSlotStop.textContent = '收下補給繼續航行！';
    if (slotCard) slotCard.classList.remove('is-mega-win');

    if (s0.id === s1.id && s1.id === s2.id) {
      // 3-of-a-kind!
      grantReward(s0.id, true);
      sfx.megaWin();
      if (slotCard) slotCard.classList.add('is-mega-win');
      el.slotResultTitle.textContent = `三個「${s0.name}」量子共振！`;
      el.slotResultDesc.textContent = s0.megaDesc;
    } else if (s0.id === s1.id || s0.id === s2.id || s1.id === s2.id) {
      // 2-of-a-kind!
      const match = s0.id === s1.id || s0.id === s2.id ? s0 : s1;
      grantReward(match.id, false);
      sfx.win();
      el.slotResultTitle.textContent = `兩個「${match.name}」補給成功！`;
      el.slotResultDesc.textContent = `獲得：${match.desc}`;
    } else {
      // All different -> small consolation score
      addScore(120);
      sfx.pop(2, 1);
      el.slotResultTitle.textContent = '能量未同步！三個不同';
      el.slotResultDesc.textContent = '星塵補給 +120 分（累積達標可再抽補給艙）';
    }
    updateHUD();
    saveState();
  }

  /* ---------------- Game Over ---------------- */
  function showGameOver() {
    el.overScore.textContent = state.score.toLocaleString('en-US');
    el.overChain.textContent = `×${state.bestChain}`;
    el.overBest.textContent = state.bestScore.toLocaleString('en-US');
    el.overModal.hidden = false;
  }

  /* ---------------- HUD & Items ---------------- */
  function updateHUD() {
    el.scoreVal.textContent = state.score.toLocaleString('en-US');
    el.bestVal.textContent = state.bestScore.toLocaleString('en-US');
    const remainScore = Math.max(0, state.nextSlotAt - state.score);
    el.slotGoalVal.textContent = remainScore.toLocaleString('en-US');

    if (state.shieldLeft > 0) {
      el.dropCard.classList.add('is-shield');
      el.dropCard.classList.remove('is-urgent');
      el.dropLabel.textContent = '凍結下沉';
      el.dropVal.textContent = `${state.shieldLeft} 發`;
    } else {
      el.dropCard.classList.remove('is-shield');
      el.dropCard.classList.toggle('is-urgent', state.shotsLeftToDrop <= 2);
      el.dropLabel.textContent = '軌道下沉';
      el.dropVal.textContent = `${state.shotsLeftToDrop} 發`;
    }

    // Hit streak pill for next Black Hole
    if (state.pendingBlackHole) {
      el.streakPill.hidden = false;
      el.streakPill.classList.add('is-ready');
      el.streakPill.classList.remove('is-almost');
      el.streakPill.textContent = '黑洞就緒・下次下沉登場';
    } else if (state.streak > 0) {
      const mod = state.streak % 8;
      el.streakPill.hidden = false;
      el.streakPill.classList.remove('is-ready');
      el.streakPill.classList.toggle('is-almost', mod === 7);
      el.streakPill.textContent = `連擊 ${mod}/8`;
    } else {
      el.streakPill.hidden = true;
      el.streakPill.classList.remove('is-almost');
    }

    // Next ball preview dot
    if (state.nextBall.kind === 'wild') {
      el.nextDot.style.background = 'conic-gradient(#FF5E4D, #FFD147, #38E5A2, #47B5FF, #FF5E4D)';
    } else if (state.nextBall.kind === 'bomb') {
      el.nextDot.style.background = 'radial-gradient(circle at 35% 35%, #FF7A45, #4B2E24)';
    } else {
      el.nextDot.style.background = COLORS[state.nextBall.color].fill;
    }

    el.cntAim.textContent = String(state.items.aim);
    el.cntUndo.textContent = String(state.items.undo);
    el.cntWild.textContent = String(state.items.wild);
    el.cntBomb.textContent = String(state.items.bomb);

    el.itemAim.disabled = state.items.aim <= 0 || state.aimArmed || state.isGameOver;
    el.itemAim.classList.toggle('is-armed', state.aimArmed);
    el.itemUndo.disabled = state.items.undo <= 0 || state.history.length === 0 || state.isGameOver;
    el.itemWild.disabled = state.items.wild <= 0 || state.currentBall.kind === 'wild' || state.isGameOver;
    el.itemBomb.disabled = state.items.bomb <= 0 || state.currentBall.kind === 'bomb' || state.isGameOver;

    sfx.setSettings(state.bgmEnabled, state.sfxEnabled);
    el.toggleBgm.checked = state.bgmEnabled;
    el.toggleSfx.checked = state.sfxEnabled;
    el.btnSettings.classList.toggle('is-all-muted', !state.bgmEnabled && !state.sfxEnabled);
  }

  /* ---------------- Canvas Drawing ---------------- */
  const STARS = Array.from({ length: 48 }, (_, i) => ({
    x: ((i * 73 + 19) % 370) + 5,
    y: ((i * 137 + 31) % 480) + 10,
    r: (i % 3 === 0 ? 1.5 : 0.9),
    phase: i * 0.7
  }));

  function drawCosmicBall(x, y, colorIdx, kind = 'normal', radius = R, nowSec = 0) {
    ctx.save();

    if (kind === 'blackhole') {
      // Rotating purple/cyan accretion disk
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(nowSec * 1.4);
      const diskGrad = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, radius * 1.15);
      diskGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      diskGrad.addColorStop(0.55, 'rgba(139, 92, 246, 0.85)');
      diskGrad.addColorStop(0.85, 'rgba(56, 189, 248, 0.45)');
      diskGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = diskGrad;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(216, 180, 254, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.05, radius * 0.36, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Pure black event horizon core
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = '#03040B';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#C084FC';
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (kind === 'bomb') {
      // Jagged Meteor rock with glowing magma cracks
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      const pts = 7;
      for (let i = 0; i < pts; i++) {
        const a = (Math.PI * 2 * i) / pts - 0.3;
        const rr = radius * (i % 2 === 0 ? 0.96 : 0.78);
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const rockGrad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, 2, 0, 0, radius);
      rockGrad.addColorStop(0, '#785040');
      rockGrad.addColorStop(1, '#36211A');
      ctx.fillStyle = rockGrad;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#FF7A45';
      ctx.stroke();

      ctx.strokeStyle = '#FFB347';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-radius * 0.35, -radius * 0.25);
      ctx.lineTo(0, radius * 0.05);
      ctx.lineTo(-radius * 0.15, radius * 0.45);
      ctx.moveTo(0, radius * 0.05);
      ctx.lineTo(radius * 0.4, -radius * 0.15);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    if (kind === 'wild') {
      // Supernova / Rainbow Nebula
      const grad = ctx.createRadialGradient(x - radius * 0.2, y - radius * 0.2, 2, x, y, radius);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.35, '#FFD147');
      grad.addColorStop(0.7, '#38E5A2');
      grad.addColorStop(1, '#6366F1');
      ctx.beginPath();
      ctx.arc(x, y, radius - 1, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#E0F2FE';
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      const s = radius * 0.52;
      ctx.moveTo(x, y - s);
      ctx.quadraticCurveTo(x, y, x + s, y);
      ctx.quadraticCurveTo(x, y, x, y + s);
      ctx.quadraticCurveTo(x, y, x - s, y);
      ctx.quadraticCurveTo(x, y, x, y - s);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 4 Distinct Cosmic Planets (No faces — distinct color + surface texture/shape)
    const col = COLORS[colorIdx] || COLORS[0];
    const grad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.32, radius * 0.12, x, y, radius);
    grad.addColorStop(0, col.light);
    grad.addColorStop(0.55, col.fill);
    grad.addColorStop(1, col.dark);

    ctx.beginPath();
    ctx.arc(x, y, radius - 1.2, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius - 1.5, 0, Math.PI * 2);
    ctx.clip();

    if (colorIdx === 0) {
      // 0: Lava Planet — glowing magma fissures
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - radius * 0.55, y - radius * 0.1);
      ctx.lineTo(x - radius * 0.1, y + radius * 0.18);
      ctx.lineTo(x + radius * 0.45, y - radius * 0.25);
      ctx.moveTo(x - radius * 0.1, y + radius * 0.18);
      ctx.lineTo(x + radius * 0.15, y + radius * 0.55);
      ctx.stroke();
    } else if (colorIdx === 1) {
      // 1: Ice Crystal Planet — diagonal frost bands
      ctx.strokeStyle = 'rgba(224, 247, 255, 0.65)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x - radius * 0.7, y - radius * 0.3);
      ctx.lineTo(x + radius * 0.35, y - radius * 0.75);
      ctx.moveTo(x - radius * 0.55, y + radius * 0.45);
      ctx.lineTo(x + radius * 0.65, y - radius * 0.2);
      ctx.stroke();
    } else if (colorIdx === 2) {
      // 2: Gold Saturn — equatorial band
      ctx.fillStyle = 'rgba(180, 115, 10, 0.32)';
      ctx.fillRect(x - radius, y - radius * 0.14, radius * 2, radius * 0.28);
    } else {
      // 3: Emerald Nebula — swirling gas spiral
      ctx.strokeStyle = 'rgba(209, 250, 229, 0.68)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.42, 0.2, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.68, Math.PI * 0.9, Math.PI * 1.95);
      ctx.stroke();
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(x, y, radius - 1.2, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.stroke();

    // Tilted Saturn Ring for Gold Planet (colorIdx === 2)
    if (colorIdx === 2) {
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.24, radius * 0.32, -0.42, -0.15, Math.PI + 0.15);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#FFF3B0';
      ctx.stroke();
    }

    ctx.restore();
  }

  function spawnWallSpark(x, y, dirX) {
    for (let i = 0; i < 6; i++) {
      const a = (dirX > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.4;
      const sp = 1.6 + Math.random() * 2.4;
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 2.2 + Math.random() * 1.6,
        color: i % 2 === 0 ? '#E0F2FE' : '#38BDF8',
        life: 0.55,
        noGravity: true
      });
    }
  }

  function stepPhysics(dt) {
    const frameScale = dt * 60;
    const subSteps = 2;
    const stepScale = frameScale / subSteps;

    // Smooth launcher bounce recovery & screen shake decay
    if (launcherPop < 1) launcherPop = Math.min(1, launcherPop + dt * 4.5);
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    // Background shooting stars
    nextShootingStarIn -= dt;
    if (nextShootingStarIn <= 0) {
      nextShootingStarIn = 6 + Math.random() * 5;
      shootingStars.push({
        x: 40 + Math.random() * 260,
        y: 12 + Math.random() * 90,
        vx: 5.5 + Math.random() * 2.5,
        vy: 2.2 + Math.random() * 1.4,
        life: 1.0
      });
    }
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const ss = shootingStars[i];
      ss.x += ss.vx * frameScale;
      ss.y += ss.vy * frameScale;
      ss.life -= dt * 1.5;
      if (ss.life <= 0) shootingStars.splice(i, 1);
    }

    // Update projectiles + trails + wall sparks
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.trailTick = (p.trailTick || 0) + dt * 60;
      if (p.trailTick >= 1.2) {
        p.trailTick = 0;
        const trailCol = p.kind === 'bomb'
          ? (Math.random() < 0.5 ? '#FF7A45' : '#FFD147')
          : p.kind === 'wild'
            ? COLORS[Math.floor(Math.random() * COLORS.length)].fill
            : (COLORS[p.color] ? COLORS[p.color].light : '#BAE6FD');
        particles.push({
          x: p.x + (Math.random() - 0.5) * 6,
          y: p.y + (Math.random() - 0.5) * 6,
          vx: -p.vx * 0.08 + (Math.random() - 0.5) * 0.6,
          vy: -p.vy * 0.08 + (Math.random() - 0.5) * 0.6,
          r: p.kind === 'bomb' ? 3.2 : 2.3,
          color: trailCol,
          life: p.kind === 'bomb' ? 0.65 : 0.45,
          noGravity: true
        });
      }

      let hitDone = false;
      for (let s = 0; s < subSteps; s++) {
        p.x += p.vx * stepScale;
        p.y += p.vy * stepScale;

        if (p.x <= R + 4) {
          p.x = R + 4;
          p.vx = Math.abs(p.vx);
          p.bounces = (p.bounces || 0) + 1;
          spawnWallSpark(4, p.y, 1);
          sfx.bounce();
        } else if (p.x >= W - R - 4) {
          p.x = W - R - 4;
          p.vx = -Math.abs(p.vx);
          p.bounces = (p.bounces || 0) + 1;
          spawnWallSpark(W - 4, p.y, -1);
          sfx.bounce();
        }

        let collided = p.y <= TOP_Y;
        if (!collided) {
          outer: for (let r = 0; r < state.rows.length; r++) {
            for (let c = 0; c < colsInRow(r); c++) {
              if (!state.rows[r].cells[c]) continue;
              const pos = cellPos(r, c);
              if (Math.hypot(p.x - pos.x, p.y - pos.y) <= DIAM - 4) {
                collided = true;
                break outer;
              }
            }
          }
        }

        if (collided) {
          projectiles.splice(i, 1);
          const snap = findBestSnapCell(p.x, p.y);
          if (snap) {
            resolveSnap(snap.r, snap.c, { color: p.color, kind: p.kind, bounces: p.bounces || 0 });
          } else {
            showToast('無安全落點，已安全回收！');
            finishTurn();
          }
          hitDone = true;
          break;
        }
      }
      if (hitDone) continue;
    }

    // Update shockwave / collapse rings
    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.life -= dt * (rg.inward ? 3.2 : 2.8);
      if (rg.life <= 0) rings.splice(i, 1);
    }

    // Update Black Hole sucking balls
    for (let i = suckingBalls.length - 1; i >= 0; i--) {
      const sb = suckingBalls[i];
      sb.life -= dt * 3.4;
      const t = 1 - Math.max(0, sb.life);
      sb.x = sb.fromX + (sb.toX - sb.fromX) * t * t;
      sb.y = sb.fromY + (sb.toY - sb.fromY) * t * t;
      if (sb.life <= 0) suckingBalls.splice(i, 1);
    }

    // Update falling avalanche balls
    for (let i = fallingBalls.length - 1; i >= 0; i--) {
      const fb = fallingBalls[i];
      fb.x += fb.vx * frameScale;
      fb.y += fb.vy * frameScale;
      fb.vy += 0.28 * frameScale;
      fb.life -= dt * 1.6;
      if (fb.life <= 0 || fb.y > H + R) fallingBalls.splice(i, 1);
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      if (!pt.noGravity) pt.vy += 0.12;
      pt.life -= dt * 2.2;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Update floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 0.7;
      ft.life -= dt * 1.15;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  function renderFrame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    const nowSec = now / 1000;

    if (!isResolving && !state.isGameOver && el.slotModal.hidden && el.helpModal.hidden && el.settingsModal.hidden) {
      aimTime += dt;
    }

    stepPhysics(dt);
    updateSlotReels(dt);

    ctx.save();
    if (shakeTime > 0) {
      const sx = (Math.random() - 0.5) * shakeMag * 2;
      const sy = (Math.random() - 0.5) * shakeMag * 2;
      ctx.translate(sx, sy);
    }

    // Deep space background
    ctx.clearRect(-10, -10, W + 20, H + 20);
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#070B1E');
    bgGrad.addColorStop(0.55, '#0D1433');
    bgGrad.addColorStop(1, '#121A40');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-10, -10, W + 20, H + 20);

    // Twinkling stars
    for (const st of STARS) {
      const alpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(nowSec * 1.8 + st.phase));
      ctx.fillStyle = `rgba(224, 231, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Background shooting stars
    for (const ss of shootingStars) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ss.life) * 0.55;
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ss.x, ss.y);
      ctx.lineTo(ss.x - ss.vx * 4, ss.y - ss.vy * 4);
      ctx.stroke();
      ctx.restore();
    }

    // Gravity threshold line (breathing glow when near danger)
    const dangerPulse = isNearDangerZone() ? (0.55 + 0.45 * Math.sin(nowSec * 5)) : 0.72;
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = isNearDangerZone() ? 2.6 : 2;
    ctx.strokeStyle = `rgba(255, 94, 108, ${dangerPulse.toFixed(2)})`;
    if (isNearDangerZone()) {
      ctx.shadowColor = '#FF5E6C';
      ctx.shadowBlur = 10;
    }
    ctx.beginPath();
    ctx.moveTo(12, DANGER_Y);
    ctx.lineTo(W - 12, DANGER_Y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = `rgba(255, 138, 149, ${Math.min(1, dangerPulse + 0.15).toFixed(2)})`;
    ctx.font = 'bold 11px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('重力防線', 14, DANGER_Y - 7);
    ctx.restore();

    // Draw grid cosmic balls
    for (let r = 0; r < state.rows.length; r++) {
      for (let c = 0; c < colsInRow(r); c++) {
        const cell = state.rows[r].cells[c];
        if (!cell) continue;
        const p = cellPos(r, c);
        drawCosmicBall(p.x, p.y, cell.color, cell.kind, R, nowSec);
      }
    }

    // Draw Black Hole sucking balls
    for (const sb of suckingBalls) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sb.life);
      const scaleR = R * Math.max(0.2, sb.life);
      drawCosmicBall(sb.x, sb.y, sb.color, sb.kind, scaleR, nowSec);
      ctx.restore();
    }

    // Draw falling avalanche balls
    for (const fb of fallingBalls) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, fb.life);
      drawCosmicBall(fb.x, fb.y, fb.color, fb.kind, R * 0.92, nowSec);
      ctx.restore();
    }

    // Draw shockwave & collapse rings
    for (const rg of rings) {
      const progress = 1 - Math.max(0, rg.life);
      const curR = rg.inward
        ? rg.r + (rg.maxR - rg.r) * progress
        : rg.r + (rg.maxR - rg.r) * progress;
      ctx.save();
      ctx.globalAlpha = Math.max(0, rg.life) * 0.85;
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = rg.lineWidth;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, Math.max(1, curR), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Orbital Pulse Cannon base
    ctx.save();
    ctx.beginPath();
    ctx.arc(LAUNCH_X, LAUNCH_Y, R + 7, Math.PI, 0);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Draw swaying laser aim ray when ready
    if (!isResolving && !state.isGameOver) {
      const angle = getAimAngle();
      const ray = state.aimArmed ? computeAimRay(angle, 2, 260) : computeAimRay(angle, 0, 26);
      ctx.save();
      ctx.setLineDash(state.aimArmed ? [6, 4] : [5, 7]);
      ctx.lineWidth = state.aimArmed ? 3 : 2.2;
      ctx.strokeStyle = state.aimArmed ? '#38BDF8' : 'rgba(186, 230, 253, 0.55)';
      ctx.beginPath();
      ctx.moveTo(ray[0].x, ray[0].y);
      for (let i = 1; i < ray.length; i++) ctx.lineTo(ray[i].x, ray[i].y);
      ctx.stroke();

      const tip = ray[ray.length - 1];
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, state.aimArmed ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = state.aimArmed ? '#38BDF8' : '#FF7A45';
      ctx.fill();
      ctx.restore();

      // Launcher ball with elastic pop scale
      const popScale = launcherPop < 1 ? (0.85 + Math.sin(launcherPop * Math.PI) * 0.25) : 1;
      drawCosmicBall(LAUNCH_X, LAUNCH_Y, state.currentBall.color, state.currentBall.kind, R * popScale, nowSec);
    }

    // Flying projectiles
    for (const p of projectiles) {
      if (p.kind === 'bomb') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, R * 1.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 122, 69, 0.32)';
        ctx.fill();
        ctx.restore();
      }
      drawCosmicBall(p.x, p.y, p.color, p.kind, R, nowSec);
    }

    // Particles
    for (const pt of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating texts
    for (const ft of floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = '900 15px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#070B1E';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
    requestAnimationFrame(renderFrame);
  }

  /* ---------------- Event Bindings ---------------- */
  function bindEvents() {
    el.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      fireShot();
    });

    el.btnSwap.addEventListener('click', () => {
      sfx.unlock();
      if (isResolving || state.isGameOver) return;
      const tmp = { ...state.currentBall };
      state.currentBall = { ...state.nextBall };
      state.nextBall = tmp;
      launcherPop = 0.62;
      sfx.swap();
      updateHUD();
      saveState();
    });

    el.itemAim.addEventListener('click', () => {
      sfx.unlock();
      if (isResolving || state.isGameOver || state.items.aim <= 0 || state.aimArmed) return;
      state.items.aim -= 1;
      state.aimArmed = true;
      sfx.aim();
      showToast('已啟動雷射軌道鎖定！');
      updateHUD();
      saveState();
    });

    el.itemUndo.addEventListener('click', handleUndo);

    el.itemWild.addEventListener('click', () => {
      sfx.unlock();
      if (isResolving || state.isGameOver || state.items.wild <= 0 || state.currentBall.kind === 'wild') return;
      state.items.wild -= 1;
      state.currentBall.kind = 'wild';
      launcherPop = 0.62;
      sfx.wild();
      showToast('已裝填超新星百搭球！');
      updateHUD();
      saveState();
    });

    el.itemBomb.addEventListener('click', () => {
      sfx.unlock();
      if (isResolving || state.isGameOver || state.items.bomb <= 0 || state.currentBall.kind === 'bomb') return;
      state.items.bomb -= 1;
      state.currentBall.kind = 'bomb';
      launcherPop = 0.62;
      sfx.aim();
      showToast('已裝填熔岩隕石！');
      updateHUD();
      saveState();
    });

    el.btnSlotStop.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handleSlotStop();
    });

    el.btnSettings.addEventListener('click', () => {
      sfx.unlock();
      el.settingsModal.hidden = false;
    });
    el.btnSettingsClose.addEventListener('click', () => {
      el.settingsModal.hidden = true;
    });
    el.settingsModal.addEventListener('click', (e) => {
      if (e.target === el.settingsModal) el.settingsModal.hidden = true;
    });

    el.toggleBgm.addEventListener('change', () => {
      state.bgmEnabled = el.toggleBgm.checked;
      updateHUD();
      if (state.bgmEnabled) sfx.unlock();
      saveState();
    });

    el.toggleSfx.addEventListener('change', () => {
      state.sfxEnabled = el.toggleSfx.checked;
      updateHUD();
      if (state.sfxEnabled) {
        sfx.unlock();
        sfx.swap();
      }
      saveState();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        sfx.pauseBGMForBackground();
      } else {
        sfx.resumeBGMFromBackground();
      }
    });

    // iOS Safari / PWA requires touchend or click (not just pointerdown) to resume interrupted AudioContext
    const unlockOnGesture = () => { sfx.unlock(); };
    document.addEventListener('touchstart', unlockOnGesture, { passive: true });
    document.addEventListener('touchend', unlockOnGesture, { passive: true });
    document.addEventListener('click', unlockOnGesture, { passive: true });
    window.addEventListener('pageshow', () => { sfx.resumeBGMFromBackground(); });

    el.btnHelp.addEventListener('click', () => {
      sfx.unlock();
      el.helpModal.hidden = false;
    });
    el.btnHelpClose.addEventListener('click', () => {
      el.helpModal.hidden = true;
    });

    el.btnRestart.addEventListener('click', () => {
      sfx.unlock();
      startNewGame();
    });
    el.btnOverRestart.addEventListener('click', () => {
      sfx.unlock();
      startNewGame();
    });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('../sw.js').catch(() => {});
      });
    }
  }

  /* ---------------- Init ---------------- */
  function init() {
    bindEvents();
    const loaded = loadState();
    if (!loaded || state.rows.length === 0) {
      startNewGame();
    } else {
      updateHUD();
      if (state.isGameOver) showGameOver();
    }
    requestAnimationFrame(renderFrame);
  }

  init();
})();
