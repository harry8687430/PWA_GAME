/* ============================================================
   糰糰元素戰 — Lightweight Elemental Tactics Engine (PWA)
   5x6 Grid | 3 Animal-Element Heroes | Vaporize / Melt / Freeze
   ============================================================ */

(() => {
  'use strict';

  const COLS = 5;
  const ROWS = 6;
  const STORAGE_KEY = 'tuan_tactics_state_v1';

  /* ---------------- Audio Engine (Cute Procedural Synth) ---------------- */
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    tone(freq, endFreq, dur = 0.1, type = 'triangle', gain = 0.07, delay = 0) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const vol = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      vol.gain.setValueAtTime(0.0001, now);
      vol.gain.linearRampToValueAtTime(gain, now + 0.01);
      vol.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(vol);
      vol.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    tap()    { this.tone(420, 520, 0.05, 'sine', 0.045); }
    move()   { this.tone(300, 440, 0.08, 'triangle', 0.06); }
    hit()    { this.tone(240, 120, 0.11, 'triangle', 0.085); }
    vapor()  { this.tone(520, 880, 0.14, 'sine', 0.08); this.tone(760, 1120, 0.12, 'triangle', 0.06, 0.05); }
    melt()   { this.tone(440, 880, 0.16, 'triangle', 0.09); this.tone(660, 1320, 0.18, 'sine', 0.075, 0.06); }
    freeze() { this.tone(980, 1480, 0.15, 'sine', 0.075); this.tone(1320, 1760, 0.14, 'sine', 0.055, 0.06); }
    hurt()   { this.tone(190, 95, 0.16, 'sawtooth', 0.055); }
    win()    { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f * 1.02, 0.22, 'triangle', 0.08, i * 0.08)); }
    lose()   { [350, 294, 220].forEach((f, i) => this.tone(f, f * 0.96, 0.22, 'sine', 0.065, i * 0.1)); }
  }

  const sfx = new SoundFX();

  /* ---------------- Element Helpers ---------------- */
  const ELEMENT_META = {
    fire:  { icon: '🔥', name: '火', color: '#E86F51' },
    water: { icon: '💧', name: '水', color: '#4A9FD8' },
    ice:   { icon: '❄️', name: '冰', color: '#4AB6A8' }
  };

  function calcReaction(existingAura, incomingElement) {
    if (!existingAura || !incomingElement || existingAura === incomingElement) {
      return { type: null, bonus: 0, freeze: false, label: null };
    }
    const pair = [existingAura, incomingElement].sort().join('+');
    if (pair === 'fire+water') {
      return { type: 'vapor', bonus: 1, freeze: false, label: '蒸發 +1' };
    }
    if (pair === 'fire+ice') {
      return { type: 'melt', bonus: 2, freeze: false, label: '融化 +2' };
    }
    if (pair === 'ice+water') {
      return { type: 'freeze', bonus: 0, freeze: true, label: '凍結！' };
    }
    return { type: null, bonus: 0, freeze: false, label: null };
  }

  /* ---------------- Chiikawa-Style Minimalist Animal SVGs ---------------- */
  function getUnitSVG(kind) {
    switch (kind) {
      /* 🔥 焰刺蝟 (Fire Hedgehog) */
      case 'hero_fire':
        return `<svg class="unit-svg" viewBox="0 0 64 64" fill="none">
          <!-- Flame-like soft spikes -->
          <path d="M16 30 L11 21 L21 22 L23 11 L31 19 L36 9 L41 19 L50 15 L47 25 L54 27 L49 34" fill="#F28568" stroke="#44372E" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- Round chubby body -->
          <ellipse cx="32" cy="39" rx="19" ry="16" fill="#FDE4D8" stroke="#44372E" stroke-width="2.8"/>
          <!-- Cute little ears -->
          <circle cx="19" cy="28" r="4" fill="#FDE4D8" stroke="#44372E" stroke-width="2.5"/>
          <circle cx="45" cy="28" r="4" fill="#FDE4D8" stroke="#44372E" stroke-width="2.5"/>
          <!-- Rosy cheeks -->
          <ellipse cx="20" cy="41" rx="3.4" ry="2" fill="#F49A8E" opacity="0.8"/>
          <ellipse cx="44" cy="41" rx="3.4" ry="2" fill="#F49A8E" opacity="0.8"/>
          <!-- Dot eyes & tiny nose -->
          <circle cx="25" cy="37" r="2.3" fill="#44372E"/>
          <circle cx="39" cy="37" r="2.3" fill="#44372E"/>
          <circle cx="32" cy="40" r="1.8" fill="#44372E"/>
          <path d="M29.5 43 Q32 45.5 34.5 43" stroke="#44372E" stroke-width="2" stroke-linecap="round"/>
          <!-- Tiny paws -->
          <path d="M22 53 Q24 56 26 53 M38 53 Q40 56 42 53" stroke="#44372E" stroke-width="2.5" stroke-linecap="round"/>
        </svg>`;

      /* 💧 露蠑螈 (Water Axolotl / 六角恐龍) */
      case 'hero_water':
        return `<svg class="unit-svg" viewBox="0 0 64 64" fill="none">
          <!-- Frilly cute gills (left & right) -->
          <path d="M15 31 L7 25 M14 36 L5 36 M15 41 L8 46" stroke="#5AAAE0" stroke-width="4.2" stroke-linecap="round"/>
          <path d="M15 31 L7 25 M14 36 L5 36 M15 41 L8 46" stroke="#44372E" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M49 31 L57 25 M50 36 L59 36 M49 41 L56 46" stroke="#5AAAE0" stroke-width="4.2" stroke-linecap="round"/>
          <path d="M49 31 L57 25 M50 36 L59 36 M49 41 L56 46" stroke="#44372E" stroke-width="1.6" stroke-linecap="round"/>
          <!-- Round soft droplet head/body -->
          <path d="M32 16 C45 16 51 26 51 39 C51 50 43 55 32 55 C21 55 13 50 13 39 C13 26 19 16 32 16 Z" fill="#D5EEFC" stroke="#44372E" stroke-width="2.8"/>
          <!-- Forehead highlight -->
          <ellipse cx="26" cy="24" rx="4" ry="2.2" transform="rotate(-20 26 24)" fill="#FFFFFF" opacity="0.85"/>
          <!-- Cheeks -->
          <ellipse cx="20" cy="40" rx="3.2" ry="2" fill="#F4A5AE" opacity="0.75"/>
          <ellipse cx="44" cy="40" rx="3.2" ry="2" fill="#F4A5AE" opacity="0.75"/>
          <!-- Dot eyes & wide happy axolotl smile -->
          <circle cx="24.5" cy="36" r="2.3" fill="#44372E"/>
          <circle cx="39.5" cy="36" r="2.3" fill="#44372E"/>
          <path d="M27 41 Q32 45 37 41" stroke="#44372E" stroke-width="2.2" stroke-linecap="round"/>
        </svg>`;

      /* ❄️ 霜海豹 (Ice Seal / 小海豹) */
      case 'hero_ice':
        return `<svg class="unit-svg" viewBox="0 0 64 64" fill="none">
          <!-- Cute tail/side flippers -->
          <ellipse cx="14" cy="44" rx="6" ry="3.5" transform="rotate(-22 14 44)" fill="#BCECE5" stroke="#44372E" stroke-width="2.5"/>
          <ellipse cx="50" cy="44" rx="6" ry="3.5" transform="rotate(22 50 44)" fill="#BCECE5" stroke="#44372E" stroke-width="2.5"/>
          <!-- Chubby white-mint seal body -->
          <path d="M32 17 C44 17 50 26 50 40 C50 51 43 55 32 55 C21 55 14 51 14 40 C14 26 20 17 32 17 Z" fill="#E8FAF7" stroke="#44372E" stroke-width="2.8"/>
          <!-- Tiny ice crystal tuft -->
          <polygon points="32,10 35,16 32,20 29,16" fill="#7AD4CA" stroke="#44372E" stroke-width="2" stroke-linejoin="round"/>
          <!-- Cheeks -->
          <ellipse cx="20" cy="40" rx="3.3" ry="2" fill="#F6AAB2" opacity="0.75"/>
          <ellipse cx="44" cy="40" rx="3.3" ry="2" fill="#F6AAB2" opacity="0.75"/>
          <!-- Eyes & seal w-mouth + tiny whiskers -->
          <circle cx="24.5" cy="35" r="2.3" fill="#44372E"/>
          <circle cx="39.5" cy="35" r="2.3" fill="#44372E"/>
          <path d="M28 40 Q30 43 32 40 Q34 43 36 40" stroke="#44372E" stroke-width="2.1" stroke-linecap="round"/>
          <path d="M17 38 L21 38.5 M47 38 L43 38.5" stroke="#44372E" stroke-width="1.6" stroke-linecap="round"/>
        </svg>`;

      /* Enemy: 泥泥怪 (Mud Blob) */
      case 'enemy_mud':
        return `<svg class="unit-svg" viewBox="0 0 64 64" fill="none">
          <path d="M14 46 C14 26 22 19 32 19 C42 19 50 26 50 46 C50 53 42 55 32 55 C22 55 14 53 14 46 Z" fill="#C9B39B" stroke="#44372E" stroke-width="2.8"/>
          <path d="M22 33 L27 36 M42 33 L37 36" stroke="#44372E" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="25" cy="39" r="2.2" fill="#44372E"/>
          <circle cx="39" cy="39" r="2.2" fill="#44372E"/>
          <path d="M28 46 Q32 43.5 36 46" stroke="#44372E" stroke-width="2.2" stroke-linecap="round"/>
        </svg>`;

      /* Enemy: 岩岩龜 (Stone Shell Critter) */
      case 'enemy_rock':
        return `<svg class="unit-svg" viewBox="0 0 64 64" fill="none">
          <path d="M13 44 C13 24 21 17 32 17 C43 17 51 24 51 44 L48 53 L16 53 Z" fill="#B5AA9C" stroke="#44372E" stroke-width="2.8" stroke-linejoin="round"/>
          <path d="M20 26 L32 22 L44 26" stroke="#44372E" stroke-width="2" stroke-linecap="round" opacity="0.5"/>
          <rect x="21" y="34" width="6" height="4" rx="1.5" fill="#44372E"/>
          <rect x="37" y="34" width="6" height="4" rx="1.5" fill="#44372E"/>
          <path d="M27 45 L37 45" stroke="#44372E" stroke-width="2.4" stroke-linecap="round"/>
        </svg>`;

      /* Enemy: 炭炭怪 (Ember Critter) */
      case 'enemy_ember':
        return `<svg class="unit-svg" viewBox="0 0 64 64" fill="none">
          <path d="M32 12 C39 18 49 25 49 40 C49 50 42 54 32 54 C22 54 15 50 15 40 C15 25 25 18 32 12 Z" fill="#D97A64" stroke="#44372E" stroke-width="2.8"/>
          <path d="M22 34 L27 37 M42 34 L37 37" stroke="#44372E" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="25" cy="40" r="2.2" fill="#FFFDF8"/>
          <circle cx="39" cy="40" r="2.2" fill="#FFFDF8"/>
          <path d="M28 46 Q32 43 36 46" stroke="#44372E" stroke-width="2.2" stroke-linecap="round"/>
        </svg>`;

      /* Enemy: 霜角怪 (Frost Horn Critter) */
      case 'enemy_frost':
        return `<svg class="unit-svg" viewBox="0 0 64 64" fill="none">
          <polygon points="18,24 14,12 25,19" fill="#9FD6E0" stroke="#44372E" stroke-width="2.4" stroke-linejoin="round"/>
          <polygon points="46,24 50,12 39,19" fill="#9FD6E0" stroke="#44372E" stroke-width="2.4" stroke-linejoin="round"/>
          <ellipse cx="32" cy="39" rx="18" ry="15" fill="#B6E1E8" stroke="#44372E" stroke-width="2.8"/>
          <circle cx="25" cy="37" r="2.4" fill="#44372E"/>
          <circle cx="39" cy="37" r="2.4" fill="#44372E"/>
          <path d="M27 45 L32 42 L37 45" stroke="#44372E" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`;

      /* Boss: 焦糖大糰王 */
      case 'enemy_boss':
        return `<svg class="unit-svg" viewBox="0 0 64 64" fill="none">
          <!-- Cute mini crown -->
          <polygon points="22,19 25,10 32,16 39,10 42,19" fill="#F5C75D" stroke="#44372E" stroke-width="2.4" stroke-linejoin="round"/>
          <path d="M11 43 C11 24 20 18 32 18 C44 18 53 24 53 43 C53 53 44 56 32 56 C20 56 11 53 11 43 Z" fill="#C98A5B" stroke="#44372E" stroke-width="3"/>
          <path d="M20 33 L27 36 M44 33 L37 36" stroke="#44372E" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="24" cy="39" r="2.6" fill="#44372E"/>
          <circle cx="40" cy="39" r="2.6" fill="#44372E"/>
          <ellipse cx="18" cy="43" rx="3" ry="1.8" fill="#E87D75" opacity="0.7"/>
          <ellipse cx="46" cy="43" rx="3" ry="1.8" fill="#E87D75" opacity="0.7"/>
          <path d="M26 47 Q32 43 38 47" stroke="#44372E" stroke-width="2.5" stroke-linecap="round"/>
        </svg>`;

      default:
        return '';
    }
  }

  function getTerrainSVG(type) {
    if (type === 'water') {
      return `<svg width="36" height="20" viewBox="0 0 36 20" fill="none">
        <path d="M4 9 Q9 5 14 9 T24 9 T32 9" stroke="#64B2E3" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M8 15 Q13 11 18 15 T28 15" stroke="#64B2E3" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
      </svg>`;
    }
    if (type === 'rock') {
      return `<svg width="42" height="36" viewBox="0 0 42 36" fill="none">
        <path d="M8 28 C6 19 11 10 21 9 C31 8 36 17 35 28 C35 31 28 32 21 32 C14 32 9 31 8 28 Z" fill="#C7BCA9" stroke="#6E6155" stroke-width="2.4"/>
        <path d="M15 16 Q21 13 26 16" stroke="#EDE6D8" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    }
    return '';
  }

  /* ---------------- 5 Hand-Crafted Stages (15–25 min Chapter) ---------------- */
  const HERO_TEMPLATES = [
    { id: 'h_fire',  kind: 'hero_fire',  name: '焰刺蝟', team: 'ally', element: 'fire',  maxHp: 5, atk: 2, move: 2, rangeMin: 1, rangeMax: 1 },
    { id: 'h_water', kind: 'hero_water', name: '露蠑螈', team: 'ally', element: 'water', maxHp: 4, atk: 1, move: 2, rangeMin: 1, rangeMax: 2 },
    { id: 'h_ice',   kind: 'hero_ice',   name: '霜海豹', team: 'ally', element: 'ice',   maxHp: 4, atk: 1, move: 2, rangeMin: 1, rangeMax: 2 }
  ];

  const STAGES = [
    {
      id: 1,
      name: '小水窪初遇',
      desc: '試著利用水窪或露蠑螈上水，再讓焰刺蝟觸發蒸發，或讓霜海豹凍結敵人！',
      water: [[2, 1], [2, 3], [3, 2]],
      rock:  [[1, 2]],
      allies: [[5, 1], [5, 2], [5, 3]],
      enemies: [
        { id: 'e1', kind: 'enemy_mud',  name: '泥泥怪', maxHp: 4, atk: 2, move: 1, r: 1, c: 1, aura: 'water' },
        { id: 'e2', kind: 'enemy_mud',  name: '泥泥怪', maxHp: 4, atk: 2, move: 1, r: 1, c: 3, aura: null }
      ]
    },
    {
      id: 2,
      name: '雙岩隘口',
      desc: '石頭會擋住走位，但遠程小夥伴可以直接隔石攻擊！',
      water: [[3, 0], [3, 4]],
      rock:  [[2, 1], [2, 3]],
      allies: [[5, 0], [5, 2], [5, 4]],
      enemies: [
        { id: 'e1', kind: 'enemy_rock', name: '岩岩龜', maxHp: 6, atk: 2, move: 1, r: 1, c: 2, aura: null },
        { id: 'e2', kind: 'enemy_mud',  name: '泥泥怪', maxHp: 4, atk: 2, move: 1, r: 0, c: 0, aura: 'ice' },
        { id: 'e3', kind: 'enemy_mud',  name: '泥泥怪', maxHp: 4, atk: 2, move: 1, r: 0, c: 4, aura: 'water' }
      ]
    },
    {
      id: 3,
      name: '冰火泥沼',
      desc: '敵人身上已經附著了元素！先看準「融化 +2」的高爆發收掉危險目標。',
      water: [[2, 2], [3, 1], [3, 3]],
      rock:  [[1, 0], [1, 4]],
      allies: [[5, 1], [5, 2], [5, 3]],
      enemies: [
        { id: 'e1', kind: 'enemy_frost', name: '霜角怪', maxHp: 5, atk: 2, move: 1, r: 1, c: 1, aura: 'ice' },
        { id: 'e2', kind: 'enemy_ember', name: '炭炭怪', maxHp: 5, atk: 2, move: 1, r: 1, c: 3, aura: 'fire' },
        { id: 'e3', kind: 'enemy_rock',  name: '岩岩龜', maxHp: 6, atk: 2, move: 1, r: 0, c: 2, aura: null }
      ]
    },
    {
      id: 4,
      name: '三面夾擊',
      desc: '四隻小怪同時逼近！善用「水＋冰＝凍結」取消敵人的攻擊預告。',
      water: [[2, 0], [2, 4], [4, 2]],
      rock:  [[2, 2], [3, 2]],
      allies: [[5, 1], [4, 2], [5, 3]],
      enemies: [
        { id: 'e1', kind: 'enemy_ember', name: '炭炭怪', maxHp: 5, atk: 2, move: 1, r: 1, c: 0, aura: 'fire' },
        { id: 'e2', kind: 'enemy_frost', name: '霜角怪', maxHp: 5, atk: 2, move: 1, r: 1, c: 4, aura: 'ice' },
        { id: 'e3', kind: 'enemy_mud',   name: '泥泥怪', maxHp: 4, atk: 2, move: 1, r: 0, c: 1, aura: 'water' },
        { id: 'e4', kind: 'enemy_rock',  name: '岩岩龜', maxHp: 6, atk: 3, move: 1, r: 0, c: 3, aura: null }
      ]
    },
    {
      id: 5,
      name: '焦糖大糰王',
      desc: '最終決戰！大糰王火力驚人，交替使用「凍結」保命與「融化／蒸發」輸出吧！',
      water: [[2, 1], [2, 3], [4, 0], [4, 4]],
      rock:  [[3, 1], [3, 3]],
      allies: [[5, 1], [5, 2], [5, 3]],
      enemies: [
        { id: 'boss', kind: 'enemy_boss',  name: '焦糖大糰王', maxHp: 12, atk: 3, move: 1, r: 0, c: 2, aura: null, isBoss: true },
        { id: 'e1',   kind: 'enemy_frost', name: '霜角怪',     maxHp: 5,  atk: 2, move: 1, r: 1, c: 0, aura: 'ice' },
        { id: 'e2',   kind: 'enemy_ember', name: '炭炭怪',     maxHp: 5,  atk: 2, move: 1, r: 1, c: 4, aura: 'fire' }
      ]
    }
  ];

  /* ---------------- DOM References ---------------- */
  const el = {
    stagePill: document.getElementById('stage-pill'),
    stageName: document.getElementById('stage-name'),
    turnBadge: document.getElementById('turn-badge'),
    board: document.getElementById('board'),
    fxLayer: document.getElementById('fx-layer'),
    contextCard: document.getElementById('context-card'),
    contextTitle: document.getElementById('context-title'),
    contextSub: document.getElementById('context-sub'),
    btnConfirmAtk: document.getElementById('btn-confirm-attack'),
    btnResetTurn: document.getElementById('btn-reset-turn'),
    btnWait: document.getElementById('btn-wait'),
    btnEndTurn: document.getElementById('btn-end-turn'),
    btnSound: document.getElementById('btn-sound'),
    iconSoundOn: document.getElementById('icon-sound-on'),
    iconSoundOff: document.getElementById('icon-sound-off'),
    btnHelp: document.getElementById('btn-help'),
    btnStages: document.getElementById('btn-stages'),
    btnDanger: document.getElementById('btn-danger'),
    resultModal: document.getElementById('result-modal'),
    resultBadge: document.getElementById('result-badge'),
    resultTitle: document.getElementById('result-title'),
    resultDesc: document.getElementById('result-desc'),
    statTurns: document.getElementById('stat-turns'),
    statReactions: document.getElementById('stat-reactions'),
    statAlive: document.getElementById('stat-alive'),
    btnResultSecondary: document.getElementById('btn-result-secondary'),
    btnResultPrimary: document.getElementById('btn-result-primary'),
    stagesModal: document.getElementById('stages-modal'),
    stageList: document.getElementById('stage-list'),
    btnStagesClose: document.getElementById('btn-stages-close'),
    helpModal: document.getElementById('help-modal'),
    btnHelpClose: document.getElementById('btn-help-close')
  };

  /* ---------------- Game State ---------------- */
  let state = {
    stageIndex: 0,
    clearedStages: [],
    turn: 1,
    reactionsCount: 0,
    phase: 'player', // 'player' | 'enemy' | 'won' | 'lost'
    muted: false,
    terrain: [],     // ROWS x COLS of 'plain' | 'water' | 'rock'
    units: [],       // active allies & enemies
    turnSnapshot: null
  };

  let selectedId = null;
  let previewTargetId = null;
  let inspectedEnemyId = null;
  let showDangerArea = true;

  /* ---------------- Persistence ---------------- */
  function saveState() {
    try {
      const payload = {
        stageIndex: state.stageIndex,
        clearedStages: state.clearedStages,
        turn: state.turn,
        reactionsCount: state.reactionsCount,
        phase: state.phase === 'enemy' ? 'player' : state.phase,
        muted: state.muted,
        terrain: state.terrain,
        units: state.units,
        turnSnapshot: state.turnSnapshot
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.units) || !Array.isArray(saved.terrain)) return false;
      state.stageIndex = Math.max(0, Math.min(STAGES.length - 1, Number(saved.stageIndex) || 0));
      state.clearedStages = Array.isArray(saved.clearedStages) ? saved.clearedStages : [];
      state.turn = Number(saved.turn) || 1;
      state.reactionsCount = Number(saved.reactionsCount) || 0;
      state.phase = saved.phase || 'player';
      state.muted = Boolean(saved.muted);
      state.terrain = saved.terrain;
      state.units = saved.units;
      state.turnSnapshot = saved.turnSnapshot || null;
      return true;
    } catch (_) {
      return false;
    }
  }

  /* ---------------- Grid & Pathfinding Helpers ---------------- */
  function inBounds(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
  }

  function dist(r1, c1, r2, c2) {
    return Math.abs(r1 - r2) + Math.abs(c1 - c2);
  }

  function unitAt(r, c) {
    return state.units.find(u => u.hp > 0 && u.r === r && u.c === c) || null;
  }

  function getUnitById(id) {
    return state.units.find(u => u.id === id && u.hp > 0) || null;
  }

  function getReachableCells(unit) {
    if (!unit || unit.moved || unit.acted) return [];
    const visited = new Map();
    const queue = [{ r: unit.r, c: unit.c, d: 0 }];
    visited.set(`${unit.r},${unit.c}`, 0);
    const result = [];

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.d >= unit.move) continue;
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (const [dr, dc] of dirs) {
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        if (!inBounds(nr, nc)) continue;
        if (state.terrain[nr][nc] === 'rock') continue;
        const occupant = unitAt(nr, nc);
        // Allies can walk through other allies, cannot stop on them; cannot pass enemies
        if (occupant && occupant.team !== unit.team) continue;
        const key = `${nr},${nc}`;
        if (visited.has(key)) continue;
        visited.set(key, cur.d + 1);
        queue.push({ r: nr, c: nc, d: cur.d + 1 });
        if (!occupant) {
          result.push({ r: nr, c: nc });
        }
      }
    }
    return result;
  }

  function getAttackableEnemies(ally) {
    if (!ally || ally.acted) return [];
    return state.units.filter(u => {
      if (u.team !== 'enemy' || u.hp <= 0) return false;
      const d = dist(ally.r, ally.c, u.r, u.c);
      return d >= ally.rangeMin && d <= ally.rangeMax;
    });
  }

  function getEnemyThreatCells(enemy) {
    const threatened = new Set();
    if (!enemy || enemy.hp <= 0 || enemy.frozen) return threatened;

    // BFS reachable standing positions for enemy (move steps, blocked by rocks & other units)
    const visited = new Set([`${enemy.r},${enemy.c}`]);
    const queue = [{ r: enemy.r, c: enemy.c, d: 0 }];
    const standSpots = [{ r: enemy.r, c: enemy.c }];
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.d >= (enemy.move || 1)) continue;
      for (const [dr, dc] of dirs) {
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        if (!inBounds(nr, nc)) continue;
        if (state.terrain[nr][nc] === 'rock') continue;
        const occ = unitAt(nr, nc);
        if (occ && occ.id !== enemy.id) continue;
        const k = `${nr},${nc}`;
        if (visited.has(k)) continue;
        visited.add(k);
        standSpots.push({ r: nr, c: nc });
        queue.push({ r: nr, c: nc, d: cur.d + 1 });
      }
    }

    // From each standing spot, mark adjacent attackable tiles (range 1)
    for (const spot of standSpots) {
      for (const [dr, dc] of dirs) {
        const ar = spot.r + dr;
        const ac = spot.c + dc;
        if (!inBounds(ar, ac)) continue;
        if (state.terrain[ar][ac] === 'rock') continue;
        threatened.add(`${ar},${ac}`);
      }
    }
    return threatened;
  }

  /* ---------------- Enemy Intent / Telegraph ---------------- */
  function computeEnemyIntents() {
    const allies = state.units.filter(u => u.team === 'ally' && u.hp > 0);
    for (const enemy of state.units) {
      if (enemy.team !== 'enemy' || enemy.hp <= 0) continue;
      if (enemy.frozen) {
        enemy.intent = null;
        continue;
      }
      if (allies.length === 0) {
        enemy.intent = null;
        continue;
      }

      // Check if an ally is already adjacent -> telegraph attack on that cell!
      const adjAllies = allies
        .filter(a => dist(enemy.r, enemy.c, a.r, a.c) === 1)
        .sort((a, b) => a.hp - b.hp);

      if (adjAllies.length > 0) {
        const t = adjAllies[0];
        enemy.intent = { type: 'attack', r: t.r, c: t.c, dmg: enemy.atk };
        continue;
      }

      // Otherwise predict 1 step toward nearest ally; if adjacent after step, telegraph that strike!
      const nearest = [...allies].sort((a, b) => dist(enemy.r, enemy.c, a.r, a.c) - dist(enemy.r, enemy.c, b.r, b.c))[0];
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      let bestStep = null;
      let bestScore = dist(enemy.r, enemy.c, nearest.r, nearest.c);

      for (const [dr, dc] of dirs) {
        const nr = enemy.r + dr;
        const nc = enemy.c + dc;
        if (!inBounds(nr, nc)) continue;
        if (state.terrain[nr][nc] === 'rock') continue;
        if (unitAt(nr, nc)) continue;
        const d = dist(nr, nc, nearest.r, nearest.c);
        if (d < bestScore) {
          bestScore = d;
          bestStep = { r: nr, c: nc };
        }
      }

      if (bestStep && dist(bestStep.r, bestStep.c, nearest.r, nearest.c) === 1) {
        enemy.intent = { type: 'move_attack', moveR: bestStep.r, moveC: bestStep.c, r: nearest.r, c: nearest.c, dmg: enemy.atk };
      } else if (bestStep) {
        enemy.intent = { type: 'move', moveR: bestStep.r, moveC: bestStep.c };
      } else {
        enemy.intent = null;
      }
    }
  }

  function applyWaterTileAura(unit) {
    if (state.terrain[unit.r][unit.c] === 'water') {
      unit.aura = 'water';
    }
  }

  /* ---------------- Stage Loading ---------------- */
  function loadStage(index) {
    const stage = STAGES[index];
    state.stageIndex = index;
    state.turn = 1;
    state.reactionsCount = 0;
    state.phase = 'player';
    selectedId = null;
    previewTargetId = null;

    // Build terrain
    state.terrain = Array.from({ length: ROWS }, () => Array(COLS).fill('plain'));
    for (const [r, c] of stage.water) state.terrain[r][c] = 'water';
    for (const [r, c] of stage.rock) state.terrain[r][c] = 'rock';

    // Build units
    const allies = HERO_TEMPLATES.map((tpl, idx) => {
      const [r, c] = stage.allies[idx];
      const u = {
        ...tpl,
        hp: tpl.maxHp,
        r,
        c,
        aura: null,
        frozen: false,
        moved: false,
        acted: false
      };
      applyWaterTileAura(u);
      return u;
    });

    const enemies = stage.enemies.map(e => {
      const u = {
        ...e,
        team: 'enemy',
        hp: e.maxHp,
        frozen: false,
        intent: null
      };
      if (!u.aura) applyWaterTileAura(u);
      return u;
    });

    state.units = [...allies, ...enemies];
    computeEnemyIntents();
    captureTurnSnapshot();
    el.resultModal.hidden = true;
    saveState();
    render();
    setDefaultContext(stage.desc);
  }

  function captureTurnSnapshot() {
    state.turnSnapshot = {
      turn: state.turn,
      reactionsCount: state.reactionsCount,
      units: JSON.parse(JSON.stringify(state.units))
    };
  }

  function resetCurrentTurn() {
    if (!state.turnSnapshot || state.phase !== 'player') return;
    sfx.tap();
    state.turn = state.turnSnapshot.turn;
    state.reactionsCount = state.turnSnapshot.reactionsCount;
    state.units = JSON.parse(JSON.stringify(state.turnSnapshot.units));
    selectedId = null;
    previewTargetId = null;
    computeEnemyIntents();
    saveState();
    render();
    setDefaultContext('已免費重置本回合，重新擺放走位吧！');
  }

  /* ---------------- Combat FX ---------------- */
  function spawnFloatingText(r, c, text, variant = 'dmg') {
    const cellW = el.fxLayer.clientWidth / COLS;
    const cellH = el.fxLayer.clientHeight / ROWS;
    const node = document.createElement('div');
    node.className = `fx-float fx-${variant}`;
    node.textContent = text;
    node.style.left = `${(c + 0.5) * cellW}px`;
    node.style.top = `${(r + 0.4) * cellH}px`;
    el.fxLayer.appendChild(node);
    setTimeout(() => node.remove(), 920);
  }

  /* ---------------- Player Actions ---------------- */
  function executeAttack(ally, target) {
    const rx = calcReaction(target.aura, ally.element);
    const totalDmg = ally.atk + rx.bonus;

    target.hp = Math.max(0, target.hp - totalDmg);

    if (rx.type) {
      state.reactionsCount += 1;
      target.aura = null;
      if (rx.freeze && target.hp > 0) {
        target.frozen = true;
        target.intent = null;
        sfx.freeze();
        spawnFloatingText(target.r, target.c, `❄️ 凍結！-${totalDmg}`, 'freeze');
      } else if (rx.type === 'melt') {
        sfx.melt();
        spawnFloatingText(target.r, target.c, `🔥 融化！-${totalDmg}`, 'melt');
      } else if (rx.type === 'vapor') {
        sfx.vapor();
        spawnFloatingText(target.r, target.c, `💨 蒸發！-${totalDmg}`, 'vapor');
      }
    } else {
      target.aura = ally.element;
      sfx.hit();
      spawnFloatingText(target.r, target.c, `${ELEMENT_META[ally.element].icon} -${totalDmg}`, 'dmg');
    }

    ally.moved = true;
    ally.acted = true;
    selectedId = null;
    previewTargetId = null;

    if (target.hp <= 0) {
      state.units = state.units.filter(u => u.hp > 0);
    }

    computeEnemyIntents();
    checkBattleOutcome();
    saveState();
    render();
  }

  function handleWait() {
    if (state.phase !== 'player' || !selectedId) return;
    const ally = getUnitById(selectedId);
    if (!ally || ally.team !== 'ally' || ally.acted) return;
    sfx.tap();
    ally.moved = true;
    ally.acted = true;
    selectedId = null;
    previewTargetId = null;
    saveState();
    render();
    setDefaultContext(`${ally.name} 已待機。`);
  }

  function handleCellClick(r, c) {
    sfx.unlock();
    if (state.phase !== 'player') return;

    const clickedUnit = unitAt(r, c);
    const selectedAlly = selectedId ? getUnitById(selectedId) : null;

    // 1. Clicking an attackable enemy while an ally is selected
    if (selectedAlly && clickedUnit && clickedUnit.team === 'enemy') {
      const attackable = getAttackableEnemies(selectedAlly);
      if (attackable.some(e => e.id === clickedUnit.id)) {
        if (previewTargetId === clickedUnit.id) {
          // Second tap confirms immediately!
          executeAttack(selectedAlly, clickedUnit);
        } else {
          // First tap shows deterministic preview
          sfx.tap();
          previewTargetId = clickedUnit.id;
          render();
          showAttackPreview(selectedAlly, clickedUnit);
        }
        return;
      }
    }

    // 2. Clicking a reachable empty cell while an ally is selected
    if (selectedAlly && !clickedUnit) {
      const reachable = getReachableCells(selectedAlly);
      if (reachable.some(cell => cell.r === r && cell.c === c)) {
        sfx.move();
        selectedAlly.r = r;
        selectedAlly.c = c;
        selectedAlly.moved = true;
        applyWaterTileAura(selectedAlly);
        previewTargetId = null;
        computeEnemyIntents();

        const targetsNow = getAttackableEnemies(selectedAlly);
        if (targetsNow.length === 0) {
          // Auto-finish if no targets in range after moving? Let player still see position, or keep selected to click Wait
          setContext(`${selectedAlly.name} 已移動`, '附近沒有可攻擊的敵人，可按「待機」或點選其他小夥伴');
        } else {
          setContext(`${selectedAlly.name} 已就位！`, `點擊紅框敵人預覽傷害，或按「待機」結束行動`);
        }
        saveState();
        render();
        return;
      }
    }

    // 3. Clicking an ally to select/deselect
    if (clickedUnit && clickedUnit.team === 'ally') {
      previewTargetId = null;
      inspectedEnemyId = null;
      if (clickedUnit.acted) {
        sfx.tap();
        selectedId = null;
        render();
        setContext(`${clickedUnit.name} 本回合已行動完成`, '可點選其他還在跳動的小夥伴，或按「結束回合」');
        return;
      }
      sfx.tap();
      selectedId = selectedId === clickedUnit.id ? null : clickedUnit.id;
      render();
      if (selectedId) {
        const rangeText = clickedUnit.rangeMax === 1 ? '貼身 1 格' : `射程 1～${clickedUnit.rangeMax} 格`;
        setContext(
          `${ELEMENT_META[clickedUnit.element].icon} ${clickedUnit.name}（傷害 ${clickedUnit.atk}・${rangeText}）`,
          clickedUnit.moved ? '點擊紅框敵人攻擊，或按「待機」' : '藍格可移動（紅斜線為敵人攻擊範圍）'
        );
      } else {
        setDefaultContext();
      }
      return;
    }

    // 4. Clicking an enemy to inspect its full attack range & telegraph
    if (clickedUnit && clickedUnit.team === 'enemy') {
      sfx.tap();
      selectedId = null;
      previewTargetId = null;
      inspectedEnemyId = inspectedEnemyId === clickedUnit.id ? null : clickedUnit.id;
      render();
      if (!inspectedEnemyId) {
        setDefaultContext();
        return;
      }
      const auraTxt = clickedUnit.aura ? `目前附著 ${ELEMENT_META[clickedUnit.aura].icon}${ELEMENT_META[clickedUnit.aura].name}` : '無元素附著';
      const intentTxt = clickedUnit.frozen
        ? '已凍結！下回合無法移動與攻擊（危險範圍已消失）'
        : `攻擊力 ${clickedUnit.atk}・紅虛線區為牠下回合的攻擊範圍（再點一次取消）`;
      setContext(`${clickedUnit.name}（HP ${clickedUnit.hp}/${clickedUnit.maxHp}・${auraTxt}）`, intentTxt);
      return;
    }

    // 5. Clicking empty non-reachable cell clears selection
    selectedId = null;
    previewTargetId = null;
    inspectedEnemyId = null;
    render();
    setDefaultContext();
  }

  /* ---------------- Enemy Turn Resolution ---------------- */
  async function endPlayerTurn() {
    sfx.unlock();
    if (state.phase !== 'player') return;
    state.phase = 'enemy';
    selectedId = null;
    previewTargetId = null;
    inspectedEnemyId = null;
    render();
    setContext('敵方行動中…', '觀察敵人的移動與反擊');

    const enemies = state.units.filter(u => u.team === 'enemy' && u.hp > 0);
    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue;
      await sleep(220);

      if (enemy.frozen) {
        enemy.frozen = false;
        spawnFloatingText(enemy.r, enemy.c, '❄️ 解凍', 'freeze');
        render();
        continue;
      }

      const intent = enemy.intent;
      if (!intent) continue;

      // Move if planned and destination is still free
      if ((intent.type === 'move' || intent.type === 'move_attack') && !unitAt(intent.moveR, intent.moveC)) {
        enemy.r = intent.moveR;
        enemy.c = intent.moveC;
        applyWaterTileAura(enemy);
        sfx.move();
        render();
        await sleep(180);
      }

      // Attack if planned AND target cell still has an ally (if player dodged, it misses!)
      if (intent.type === 'attack' || intent.type === 'move_attack') {
        const victim = unitAt(intent.r, intent.c);
        if (victim && victim.team === 'ally') {
          victim.hp = Math.max(0, victim.hp - intent.dmg);
          sfx.hurt();
          spawnFloatingText(victim.r, victim.c, `-${intent.dmg}`, 'melt');
          if (victim.hp <= 0) {
            state.units = state.units.filter(u => u.hp > 0);
          }
          render();
          await sleep(220);
        } else {
          spawnFloatingText(intent.r, intent.c, '閃過！', 'dmg');
          await sleep(160);
        }
      }
    }

    if (checkBattleOutcome()) {
      saveState();
      render();
      return;
    }

    // Start next player turn
    state.turn += 1;
    state.phase = 'player';
    for (const u of state.units) {
      if (u.team === 'ally') {
        u.moved = false;
        u.acted = false;
      }
    }
    computeEnemyIntents();
    captureTurnSnapshot();
    saveState();
    render();
    setDefaultContext(`第 ${state.turn} 回合開始！所有小夥伴皆可行動。`);
  }

  function checkBattleOutcome() {
    const enemiesAlive = state.units.filter(u => u.team === 'enemy' && u.hp > 0).length;
    const alliesAlive = state.units.filter(u => u.team === 'ally' && u.hp > 0).length;

    if (enemiesAlive === 0) {
      state.phase = 'won';
      if (!state.clearedStages.includes(state.stageIndex)) {
        state.clearedStages.push(state.stageIndex);
      }
      sfx.win();
      showResultModal(true, alliesAlive);
      return true;
    }
    if (alliesAlive === 0) {
      state.phase = 'lost';
      sfx.lose();
      showResultModal(false, 0);
      return true;
    }
    return false;
  }

  /* ---------------- Context & Modals ---------------- */
  function setContext(title, sub, isPreview = false) {
    el.contextTitle.textContent = title;
    el.contextSub.textContent = sub;
    el.contextCard.classList.toggle('is-preview', isPreview);
    el.btnConfirmAtk.hidden = !isPreview;
  }

  function setDefaultContext(customSub) {
    setContext(
      '點擊一隻我方小夥伴開始行動',
      customSub || '紅框為敵人下回合攻擊位置・水窪會附著水元素',
      false
    );
  }

  function showAttackPreview(ally, enemy) {
    const rx = calcReaction(enemy.aura, ally.element);
    const totalDmg = ally.atk + rx.bonus;
    const killNote = enemy.hp - totalDmg <= 0 ? '（擊倒！）' : `（剩餘 HP ${enemy.hp - totalDmg}）`;

    if (rx.type) {
      const rxDetail = rx.freeze
        ? `${ELEMENT_META[enemy.aura].icon}+${ELEMENT_META[ally.element].icon} 凍結！取消敵人攻擊並造成 ${totalDmg} 傷 ${killNote}`
        : `${ELEMENT_META[enemy.aura].icon}+${ELEMENT_META[ally.element].icon} ${rx.label}！總傷害 ${totalDmg} ${killNote}`;
      setContext(`${ally.name} → ${enemy.name}`, rxDetail, true);
    } else {
      setContext(
        `${ally.name} → ${enemy.name}（造成 ${totalDmg} 傷害 ${killNote}）`,
        `將附著 ${ELEMENT_META[ally.element].icon}${ELEMENT_META[ally.element].name}元素（再點敵人或按右側按鈕確認）`,
        true
      );
    }
  }

  function showResultModal(won, alliesAlive) {
    const stage = STAGES[state.stageIndex];
    const isFinal = state.stageIndex === STAGES.length - 1;
    el.statTurns.textContent = String(state.turn);
    el.statReactions.textContent = String(state.reactionsCount);
    el.statAlive.textContent = `${alliesAlive} / 3`;

    if (won) {
      el.resultBadge.textContent = isFinal ? '全章制霸！' : '關卡過關！';
      el.resultTitle.textContent = isFinal ? '恭喜通關《糰糰元素戰》' : `第 ${stage.id} 關「${stage.name}」完成`;
      el.resultDesc.textContent = isFinal
        ? '焰刺蝟、露蠑螈與霜海豹齊心協力打敗了焦糖大糰王！你可以隨時重玩任何一關挑戰更少回合。'
        : '配合得太精彩了！隨時可以接著下一關，或先收手機晚點再回來繼續。';
      el.btnResultSecondary.textContent = '重玩本關';
      el.btnResultPrimary.textContent = isFinal ? '從第 1 關重玩' : '前往下一關';
    } else {
      el.resultBadge.textContent = '全軍覆沒';
      el.resultTitle.textContent = '差一點點！';
      el.resultDesc.textContent = '別擔心，試著多利用「凍結」取消大傷害，或用「融化」搶先收掉敵人吧！';
      el.btnResultSecondary.textContent = '重置上回合';
      el.btnResultPrimary.textContent = '重玩本關';
    }
    el.resultModal.hidden = false;
  }

  function openStagesModal() {
    el.stageList.innerHTML = '';
    STAGES.forEach((st, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stage-item';
      if (idx === state.stageIndex) btn.classList.add('is-current');
      const cleared = state.clearedStages.includes(idx);
      btn.innerHTML = `
        <span>第 ${st.id} 關・${st.name}</span>
        <span class="stage-item-tag">${cleared ? '✓ 已通關' : (idx === state.stageIndex ? '進行中' : '點擊遊玩')}</span>
      `;
      btn.addEventListener('click', () => {
        sfx.tap();
        el.stagesModal.hidden = true;
        loadStage(idx);
      });
      el.stageList.appendChild(btn);
    });
    el.stagesModal.hidden = false;
  }

  /* ---------------- Rendering ---------------- */
  function render() {
    const stage = STAGES[state.stageIndex];
    el.stagePill.textContent = `第 ${stage.id} / ${STAGES.length} 關`;
    el.stageName.textContent = stage.name;
    el.turnBadge.textContent = `第 ${state.turn} 回合`;

    const selectedAlly = selectedId ? getUnitById(selectedId) : null;
    const reachableSet = new Set(
      selectedAlly ? getReachableCells(selectedAlly).map(c => `${c.r},${c.c}`) : []
    );
    const attackableSet = new Set(
      selectedAlly ? getAttackableEnemies(selectedAlly).map(e => e.id) : []
    );

    // Map telegraphed danger cells -> max dmg, plus global & focused enemy threat ranges
    const dangerMap = new Map();
    const globalThreatSet = new Set();
    let focusedThreatSet = new Set();

    const inspectedEnemy = inspectedEnemyId ? getUnitById(inspectedEnemyId) : null;
    if (!inspectedEnemy) inspectedEnemyId = null;

    for (const u of state.units) {
      if (u.team === 'enemy' && u.hp > 0 && !u.frozen) {
        if (u.intent && (u.intent.type === 'attack' || u.intent.type === 'move_attack')) {
          const key = `${u.intent.r},${u.intent.c}`;
          dangerMap.set(key, (dangerMap.get(key) || 0) + u.intent.dmg);
        }
        if (showDangerArea || u.id === inspectedEnemyId) {
          const cells = getEnemyThreatCells(u);
          if (showDangerArea) {
            cells.forEach(k => globalThreatSet.add(k));
          }
          if (u.id === inspectedEnemyId) {
            focusedThreatSet = cells;
          }
        }
      }
    }

    if (el.btnDanger) {
      el.btnDanger.classList.toggle('is-danger-on', showDangerArea);
      el.btnDanger.setAttribute('aria-pressed', String(showDangerArea));
    }

    el.board.innerHTML = '';

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = document.createElement('div');
        const t = state.terrain[r][c];
        cell.className = `cell terrain-${t}`;
        cell.dataset.r = String(r);
        cell.dataset.c = String(c);

        if (t !== 'plain') {
          const doodle = document.createElement('div');
          doodle.className = 'terrain-doodle';
          doodle.innerHTML = getTerrainSVG(t);
          cell.appendChild(doodle);
        }

        const key = `${r},${c}`;
        if (globalThreatSet.has(key)) cell.classList.add('is-threat');
        if (focusedThreatSet.has(key)) cell.classList.add('is-enemy-focus');
        if (reachableSet.has(key)) cell.classList.add('is-reachable');

        const dangerDmg = dangerMap.get(key);
        if (dangerDmg) {
          cell.classList.add('is-danger');
          const tag = document.createElement('span');
          tag.className = 'danger-tag';
          tag.textContent = `⚔${dangerDmg}`;
          cell.appendChild(tag);
        }

        const u = unitAt(r, c);
        if (u) {
          if (selectedAlly && u.id === selectedAlly.id) cell.classList.add('is-selected');
          if (inspectedEnemyId && u.id === inspectedEnemyId) cell.classList.add('is-inspected-unit');
          if (attackableSet.has(u.id)) cell.classList.add('is-attackable');
          if (previewTargetId === u.id) cell.classList.add('is-preview-target');

          const uWrap = document.createElement('div');
          uWrap.className = 'unit';
          if (u.team === 'ally') {
            uWrap.classList.add(u.acted ? 'is-acted' : 'is-ready');
          }

          uWrap.innerHTML = getUnitSVG(u.kind);

          // HP display (pips for <=6, numeric badge for Boss)
          const hpBar = document.createElement('div');
          hpBar.className = 'unit-hp';
          if (u.maxHp > 6) {
            const num = document.createElement('span');
            num.className = 'hp-num-badge';
            num.textContent = `♥${u.hp}`;
            hpBar.appendChild(num);
          } else {
            for (let i = 0; i < u.maxHp; i++) {
              const pip = document.createElement('span');
              pip.className = `hp-pip ${u.team === 'ally' ? 'is-ally' : 'is-enemy'} ${i < u.hp ? 'is-filled' : ''}`;
              hpBar.appendChild(pip);
            }
          }
          uWrap.appendChild(hpBar);

          // Aura badge
          if (u.aura && ELEMENT_META[u.aura]) {
            const ab = document.createElement('span');
            ab.className = 'aura-badge';
            ab.textContent = ELEMENT_META[u.aura].icon;
            uWrap.appendChild(ab);
          }

          // Acted checkmark for allies
          if (u.team === 'ally' && u.acted) {
            const dot = document.createElement('span');
            dot.className = 'acted-dot';
            dot.textContent = '✓';
            uWrap.appendChild(dot);
          }

          // Frozen overlay
          if (u.frozen) {
            const cube = document.createElement('div');
            cube.className = 'frozen-cube';
            cube.innerHTML = '<span class="frozen-tag">❄️停</span>';
            uWrap.appendChild(cube);
          } else if (u.team === 'enemy' && u.intent) {
            // Subtle aim direction arrow on enemy
            const targetR = u.intent.type === 'attack' ? u.intent.r : u.intent.moveR;
            const targetC = u.intent.type === 'attack' ? u.intent.c : u.intent.moveC;
            if (typeof targetR === 'number') {
              const arrow = document.createElement('span');
              if (targetR < u.r)      { arrow.className = 'aim-arrow aim-up'; arrow.textContent = '▲'; }
              else if (targetR > u.r) { arrow.className = 'aim-arrow aim-down'; arrow.textContent = '▼'; }
              else if (targetC < u.c) { arrow.className = 'aim-arrow aim-left'; arrow.textContent = '◀'; }
              else if (targetC > u.c) { arrow.className = 'aim-arrow aim-right'; arrow.textContent = '▶'; }
              if (arrow.textContent) uWrap.appendChild(arrow);
            }
          }

          cell.appendChild(uWrap);
        }

        cell.addEventListener('click', () => handleCellClick(r, c));
        el.board.appendChild(cell);
      }
    }

    // Update bottom controls
    const allActed = state.units
      .filter(u => u.team === 'ally' && u.hp > 0)
      .every(u => u.acted);

    el.btnWait.disabled = !(state.phase === 'player' && selectedAlly && !selectedAlly.acted);
    el.btnResetTurn.disabled = state.phase !== 'player' || !state.turnSnapshot;
    el.btnEndTurn.disabled = state.phase !== 'player';
    el.btnEndTurn.classList.toggle('is-pulse', state.phase === 'player' && allActed);
  }

  function applySoundUI() {
    sfx.muted = state.muted;
    el.iconSoundOn.hidden = state.muted;
    el.iconSoundOff.hidden = !state.muted;
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /* ---------------- Event Bindings ---------------- */
  function bindEvents() {
    el.btnConfirmAtk.addEventListener('click', () => {
      const ally = selectedId ? getUnitById(selectedId) : null;
      const enemy = previewTargetId ? getUnitById(previewTargetId) : null;
      if (ally && enemy) executeAttack(ally, enemy);
    });

    el.btnResetTurn.addEventListener('click', resetCurrentTurn);
    el.btnWait.addEventListener('click', handleWait);
    el.btnEndTurn.addEventListener('click', endPlayerTurn);

    el.btnSound.addEventListener('click', () => {
      state.muted = !state.muted;
      applySoundUI();
      if (!state.muted) sfx.unlock();
      saveState();
    });

    el.btnHelp.addEventListener('click', () => {
      sfx.tap();
      el.helpModal.hidden = false;
    });
    el.btnHelpClose.addEventListener('click', () => {
      sfx.tap();
      el.helpModal.hidden = true;
    });

    el.btnStages.addEventListener('click', () => {
      sfx.tap();
      openStagesModal();
    });
    el.btnStagesClose.addEventListener('click', () => {
      sfx.tap();
      el.stagesModal.hidden = true;
    });

    if (el.btnDanger) {
      el.btnDanger.addEventListener('click', () => {
        sfx.tap();
        showDangerArea = !showDangerArea;
        render();
        setDefaultContext(
          showDangerArea
            ? '已開啟敵人攻擊範圍（紅斜線格・點敵人可看單體範圍）'
            : '已隱藏全體危險範圍（點擊敵人仍可查看單體攻擊範圍）'
        );
      });
    }

    el.btnResultPrimary.addEventListener('click', () => {
      sfx.tap();
      el.resultModal.hidden = true;
      if (state.phase === 'won') {
        const nextIdx = (state.stageIndex + 1) % STAGES.length;
        loadStage(nextIdx);
      } else {
        loadStage(state.stageIndex);
      }
    });

    el.btnResultSecondary.addEventListener('click', () => {
      sfx.tap();
      el.resultModal.hidden = true;
      if (state.phase === 'lost' && state.turnSnapshot) {
        state.phase = 'player';
        resetCurrentTurn();
      } else {
        loadStage(state.stageIndex);
      }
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
    applySoundUI();

    if (loaded && state.units.length > 0 && state.terrain.length === ROWS) {
      if (state.phase === 'won' || state.phase === 'lost') {
        const alive = state.units.filter(u => u.team === 'ally' && u.hp > 0).length;
        render();
        showResultModal(state.phase === 'won', alive);
      } else {
        state.phase = 'player';
        computeEnemyIntents();
        render();
        setDefaultContext(`歡迎回來！已為你保留第 ${state.stageIndex + 1} 關進度。`);
      }
    } else {
      loadStage(0);
    }
  }

  init();
})();
