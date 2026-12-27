/* ============================================================
   數曜 SUYAO — Tile Merge Puzzle Engine (Offline PWA)
   ============================================================ */

(() => {
  'use strict';

  const GRID_SIZE = 4;
  const BLITZ_SECONDS = 120;
  const STORAGE_KEY = 'suyao_pwa_state_v1';
  const MAX_UNDO_HISTORY = 8;
  const MAX_BOOSTER_COUNT = 6;
  const TILE_GAP = 10;

  /* ---------------- Audio Engine (Web Audio API) ---------------- */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setMuted(flag) {
      this.muted = Boolean(flag);
    }

    playTone({ freq, type = 'sine', duration = 0.12, gain = 0.08, endFreq = null, delay = 0 }) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const vol = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      vol.gain.setValueAtTime(0.0001, now);
      vol.gain.linearRampToValueAtTime(gain, now + 0.012);
      vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(vol);
      vol.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    slide() {
      this.playTone({ freq: 185, endFreq: 115, type: 'triangle', duration: 0.055, gain: 0.05 });
    }

    noMove() {
      this.playTone({ freq: 130, endFreq: 95, type: 'sine', duration: 0.08, gain: 0.045 });
    }

    merge(maxValue, combo) {
      // Warm pentatonic scale (C5, D5, E5, G5, A5, C6, D6, E6)
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
      const tier = Math.max(0, Math.min(scale.length - 1, Math.log2(maxValue) - 2));
      const pitchBoost = Math.min(combo - 1, 3) * 0.04;
      const freq = scale[tier] * (1 + pitchBoost);
      this.playTone({ freq, type: 'triangle', duration: 0.16, gain: 0.095 });
      this.playTone({ freq: freq * 1.5, type: 'sine', duration: 0.12, gain: 0.032, delay: 0.025 });
    }

    hammer() {
      this.playTone({ freq: 260, endFreq: 70, type: 'sawtooth', duration: 0.11, gain: 0.07 });
      this.playTone({ freq: 420, endFreq: 140, type: 'triangle', duration: 0.09, gain: 0.05, delay: 0.02 });
    }

    swap() {
      this.playTone({ freq: 340, endFreq: 510, type: 'sine', duration: 0.09, gain: 0.06 });
      this.playTone({ freq: 510, endFreq: 380, type: 'sine', duration: 0.09, gain: 0.05, delay: 0.07 });
    }

    undo() {
      this.playTone({ freq: 460, endFreq: 320, type: 'triangle', duration: 0.1, gain: 0.055 });
    }

    win() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.playTone({ freq: f, type: 'triangle', duration: 0.28, gain: 0.085, delay: i * 0.08 });
      });
    }

    gameOver() {
      [392.0, 329.63, 261.63].forEach((f, i) => {
        this.playTone({ freq: f, type: 'sine', duration: 0.22, gain: 0.065, delay: i * 0.1 });
      });
    }
  }

  /* ---------------- DOM References ---------------- */
  const el = {
    metaTheme: document.getElementById('meta-theme-color'),
    btnInstall: document.getElementById('btn-install'),
    btnSound: document.getElementById('btn-sound'),
    iconSoundOn: document.getElementById('icon-sound-on'),
    iconSoundOff: document.getElementById('icon-sound-off'),
    btnTheme: document.getElementById('btn-theme'),
    iconMoon: document.getElementById('icon-moon'),
    iconSun: document.getElementById('icon-sun'),
    btnRestart: document.getElementById('btn-restart'),
    modeClassic: document.getElementById('mode-classic'),
    modeBlitz: document.getElementById('mode-blitz'),
    modeShift: document.getElementById('mode-shift'),
    scoreValue: document.getElementById('score-value'),
    bestValue: document.getElementById('best-value'),
    scoreDeltaLayer: document.getElementById('score-delta-layer'),
    blitzBar: document.getElementById('blitz-bar'),
    blitzTime: document.getElementById('blitz-time'),
    blitzFill: document.getElementById('blitz-fill'),
    shiftBar: document.getElementById('shift-bar'),
    shiftStoneChip: document.getElementById('shift-stone-chip'),
    shiftLockChip: document.getElementById('shift-lock-chip'),
    statusHint: document.getElementById('status-hint'),
    hintText: document.getElementById('hint-text'),
    comboBadge: document.getElementById('combo-badge'),
    boardFrame: document.getElementById('board-frame'),
    tilesLayer: document.getElementById('tiles-layer'),
    effectsLayer: document.getElementById('effects-layer'),
    boosterUndo: document.getElementById('booster-undo'),
    boosterHammer: document.getElementById('booster-hammer'),
    boosterSwap: document.getElementById('booster-swap'),
    countUndo: document.getElementById('count-undo'),
    countHammer: document.getElementById('count-hammer'),
    countSwap: document.getElementById('count-swap'),
    overlayModal: document.getElementById('overlay-modal'),
    modalEmblem: document.getElementById('modal-emblem'),
    modalTitle: document.getElementById('modal-title'),
    modalDesc: document.getElementById('modal-desc'),
    modalScore: document.getElementById('modal-score'),
    modalMaxTile: document.getElementById('modal-max-tile'),
    modalBest: document.getElementById('modal-best'),
    btnModalSecondary: document.getElementById('btn-modal-secondary'),
    btnModalPrimary: document.getElementById('btn-modal-primary'),
    iosModal: document.getElementById('ios-modal'),
    btnIosClose: document.getElementById('btn-ios-close')
  };

  const sound = new SoundEngine();

  /* ---------------- Game State ---------------- */
  const STONE_MOVE_INTERVAL = 15;
  const LOCK_DIR_INTERVAL = 12;
  const LOCK_DIR_DURATION = 3;
  const DIR_LABELS = { up: '上', down: '下', left: '左', right: '右' };

  let state = {
    mode: 'classic', // 'classic' | 'blitz' | 'shift'
    theme: 'light',
    muted: false,
    tiles: [], // { id, value, row, col }
    nextId: 1,
    score: 0,
    bestClassic: 0,
    bestBlitz: 0,
    bestShift: 0,
    combo: 0,
    hasWon: false,
    keepPlaying: false,
    isGameOver: false,
    blitzRemaining: BLITZ_SECONDS,
    // Shift mode fields
    stone: null, // { row, col } | null
    shiftMoves: 0,
    lockedDir: null,
    lockedSteps: 0,
    recentDirs: [],
    boosters: { undo: 3, hammer: 2, swap: 2 },
    history: []
  };

  let activeTool = null; // null | 'hammer' | 'swap'
  let swapFirstId = null;
  let isAnimating = false;
  let blitzTimer = null;
  let hintTimer = null;
  let cellSize = 72;
  let deferredInstallPrompt = null;
  let stoneNode = null;
  const tileNodes = new Map(); // tileId -> HTMLElement

  /* ---------------- Layout Metrics ---------------- */
  function measureBoard() {
    const rect = el.tilesLayer.getBoundingClientRect();
    if (rect.width > 0) {
      cellSize = (rect.width - TILE_GAP * (GRID_SIZE - 1)) / GRID_SIZE;
    }
    syncAllTilePositions();
  }

  function tilePosition(row, col) {
    const x = col * (cellSize + TILE_GAP);
    const y = row * (cellSize + TILE_GAP);
    return { x, y };
  }

  function getTileClass(value) {
    if (value > 2048) return 'tile-v-super';
    return `tile-v-${value}`;
  }

  function getTileParticleColor(value) {
    const map = {
      2: '#EFE3CE',
      4: '#D9E2C8',
      8: '#E9C790',
      16: '#E39D68',
      32: '#CF6B45',
      64: '#B8472F',
      128: '#D96C4A',
      256: '#4F7D73',
      512: '#335C6D',
      1024: '#2D3E52',
      2048: '#D9A441'
    };
    return map[value] || '#D9A441';
  }

  /* ---------------- Persistence ---------------- */
  function saveState() {
    try {
      const payload = {
        mode: state.mode,
        theme: state.theme,
        muted: state.muted,
        tiles: state.tiles.map(t => ({ id: t.id, value: t.value, row: t.row, col: t.col })),
        nextId: state.nextId,
        score: state.score,
        bestClassic: state.bestClassic,
        bestBlitz: state.bestBlitz,
        bestShift: state.bestShift,
        hasWon: state.hasWon,
        keepPlaying: state.keepPlaying,
        isGameOver: state.isGameOver,
        blitzRemaining: state.blitzRemaining,
        stone: state.stone,
        shiftMoves: state.shiftMoves,
        lockedDir: state.lockedDir,
        lockedSteps: state.lockedSteps,
        recentDirs: state.recentDirs,
        boosters: state.boosters
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.tiles)) return false;

      state.mode = ['classic', 'blitz', 'shift'].includes(saved.mode) ? saved.mode : 'classic';
      state.theme = saved.theme === 'dark' ? 'dark' : 'light';
      state.muted = Boolean(saved.muted);
      state.tiles = saved.tiles.map(t => ({
        id: Number(t.id),
        value: Number(t.value),
        row: Number(t.row),
        col: Number(t.col)
      }));
      state.nextId = Number(saved.nextId) || (Math.max(0, ...state.tiles.map(t => t.id)) + 1);
      state.score = Number(saved.score) || 0;
      state.bestClassic = Number(saved.bestClassic) || 0;
      state.bestBlitz = Number(saved.bestBlitz) || 0;
      state.bestShift = Number(saved.bestShift) || 0;
      state.hasWon = Boolean(saved.hasWon);
      state.keepPlaying = Boolean(saved.keepPlaying);
      state.isGameOver = Boolean(saved.isGameOver);
      state.blitzRemaining = typeof saved.blitzRemaining === 'number' ? saved.blitzRemaining : BLITZ_SECONDS;
      state.stone = saved.stone && typeof saved.stone.row === 'number' ? saved.stone : null;
      state.shiftMoves = Number(saved.shiftMoves) || 0;
      state.lockedDir = saved.lockedDir || null;
      state.lockedSteps = Number(saved.lockedSteps) || 0;
      state.recentDirs = Array.isArray(saved.recentDirs) ? saved.recentDirs.slice(-10) : [];
      if (saved.boosters) {
        state.boosters = {
          undo: Math.max(0, Math.min(MAX_BOOSTER_COUNT, Number(saved.boosters.undo) || 0)),
          hammer: Math.max(0, Math.min(MAX_BOOSTER_COUNT, Number(saved.boosters.hammer) || 0)),
          swap: Math.max(0, Math.min(MAX_BOOSTER_COUNT, Number(saved.boosters.swap) || 0))
        };
      }
      state.history = [];
      return true;
    } catch (_) {
      return false;
    }
  }

  /* ---------------- Haptics ---------------- */
  function vibrate(pattern) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(pattern); } catch (_) {}
    }
  }

  /* ---------------- Theme & Sound UI ---------------- */
  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    el.iconMoon.hidden = state.theme === 'dark';
    el.iconSun.hidden = state.theme !== 'dark';
    el.metaTheme.setAttribute('content', state.theme === 'dark' ? '#1B1815' : '#F3ECE0');
  }

  function applySoundUI() {
    sound.setMuted(state.muted);
    el.iconSoundOn.hidden = state.muted;
    el.iconSoundOff.hidden = !state.muted;
  }

  /* ---------------- DOM Tile Management ---------------- */
  function createTileElement(tile, isNew = false, isMerged = false) {
    const wrap = document.createElement('div');
    wrap.className = 'tile-wrap';
    wrap.dataset.id = String(tile.id);
    wrap.style.width = `${cellSize}px`;
    wrap.style.height = `${cellSize}px`;
    const { x, y } = tilePosition(tile.row, tile.col);
    wrap.style.transform = `translate3d(${x}px, ${y}px, 0)`;

    const inner = document.createElement('div');
    inner.className = `tile-inner ${getTileClass(tile.value)}`;
    inner.textContent = String(tile.value);
    wrap.appendChild(inner);

    if (isNew) wrap.classList.add('is-new');
    if (isMerged) wrap.classList.add('is-merged');

    wrap.addEventListener('click', (e) => {
      if (!activeTool) return;
      e.stopPropagation();
      handleTileToolClick(tile.id);
    });

    el.tilesLayer.appendChild(wrap);
    tileNodes.set(tile.id, wrap);
    return wrap;
  }

  function syncStonePosition(hop = false) {
    if (state.mode !== 'shift' || !state.stone) {
      if (stoneNode) {
        stoneNode.remove();
        stoneNode = null;
      }
      return;
    }
    if (!stoneNode) {
      stoneNode = document.createElement('div');
      stoneNode.className = 'stone-tile';
      stoneNode.setAttribute('aria-hidden', 'true');
      stoneNode.textContent = '石';
      el.tilesLayer.appendChild(stoneNode);
    }
    stoneNode.style.width = `${cellSize}px`;
    stoneNode.style.height = `${cellSize}px`;
    const { x, y } = tilePosition(state.stone.row, state.stone.col);
    stoneNode.style.setProperty('--sx', `${x}px`);
    stoneNode.style.setProperty('--sy', `${y}px`);
    stoneNode.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (hop) {
      stoneNode.classList.remove('is-hop');
      void stoneNode.offsetWidth;
      stoneNode.classList.add('is-hop');
    }
  }

  function syncAllTilePositions() {
    for (const tile of state.tiles) {
      let node = tileNodes.get(tile.id);
      if (!node) {
        node = createTileElement(tile, false, false);
      }
      node.style.width = `${cellSize}px`;
      node.style.height = `${cellSize}px`;
      const { x, y } = tilePosition(tile.row, tile.col);
      node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      node.classList.toggle('is-selected', tile.id === swapFirstId);
      const inner = node.firstElementChild;
      if (inner) {
        inner.className = `tile-inner ${getTileClass(tile.value)}`;
        inner.textContent = String(tile.value);
      }
    }
    syncStonePosition(false);
  }

  function clearTileDOM() {
    el.tilesLayer.innerHTML = '';
    tileNodes.clear();
    stoneNode = null;
  }

  /* ---------------- Visual FX ---------------- */
  function spawnParticles(row, col, color, count = 10) {
    const cx = col * (cellSize + TILE_GAP) + cellSize / 2;
    const cy = row * (cellSize + TILE_GAP) + cellSize / 2;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'particle';
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = cellSize * (0.45 + Math.random() * 0.55);
      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      p.style.background = color;
      p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
      p.style.setProperty('--rot', `${(Math.random() - 0.5) * 260}deg`);
      el.effectsLayer.appendChild(p);
      setTimeout(() => p.remove(), 540);
    }
  }

  function showScoreDelta(amount) {
    if (amount <= 0) return;
    const node = document.createElement('span');
    node.className = 'score-delta';
    node.textContent = `+${amount}`;
    el.scoreDeltaLayer.appendChild(node);
    setTimeout(() => node.remove(), 750);
  }

  function getDefaultHintText() {
    if (state.mode === 'blitz') return '限時搶分中！連擊可獲得額外加成';
    if (state.mode === 'shift') return '變局中：窯石會搬家，偶爾封印一個方向 3 步';
    return '滑動或使用方向鍵合併相同數字';
  }

  function setHintMessage(text, isTemp = false, duration = 2200) {
    clearTimeout(hintTimer);
    el.hintText.textContent = text;
    if (isTemp) {
      hintTimer = setTimeout(() => {
        if (!activeTool) {
          el.hintText.textContent = getDefaultHintText();
        }
      }, duration);
    }
  }

  /* ---------------- HUD Update ---------------- */
  function getBestScore() {
    if (state.mode === 'blitz') return state.bestBlitz;
    if (state.mode === 'shift') return state.bestShift;
    return state.bestClassic;
  }

  function updateHUD() {
    el.scoreValue.textContent = state.score.toLocaleString('en-US');
    const best = getBestScore();
    if (state.score > best) {
      if (state.mode === 'blitz') state.bestBlitz = state.score;
      else if (state.mode === 'shift') state.bestShift = state.score;
      else state.bestClassic = state.score;
    }
    el.bestValue.textContent = getBestScore().toLocaleString('en-US');

    el.modeClassic.classList.toggle('is-active', state.mode === 'classic');
    el.modeClassic.setAttribute('aria-selected', String(state.mode === 'classic'));
    el.modeBlitz.classList.toggle('is-active', state.mode === 'blitz');
    el.modeBlitz.setAttribute('aria-selected', String(state.mode === 'blitz'));
    if (el.modeShift) {
      el.modeShift.classList.toggle('is-active', state.mode === 'shift');
      el.modeShift.setAttribute('aria-selected', String(state.mode === 'shift'));
    }

    el.blitzBar.hidden = state.mode !== 'blitz';
    if (state.mode === 'blitz') updateBlitzUI();

    if (el.shiftBar) {
      el.shiftBar.hidden = state.mode !== 'shift';
      if (state.mode === 'shift') {
        const rem = STONE_MOVE_INTERVAL - (state.shiftMoves % STONE_MOVE_INTERVAL);
        el.shiftStoneChip.textContent = `窯石搬家：剩 ${rem} 步`;
        if (state.lockedDir && state.lockedSteps > 0) {
          el.shiftLockChip.textContent = `🔒 禁滑「${DIR_LABELS[state.lockedDir]}」剩 ${state.lockedSteps} 步`;
          el.shiftLockChip.classList.add('is-locked');
          el.shiftLockChip.classList.remove('is-safe');
        } else {
          const lockRem = LOCK_DIR_INTERVAL - (state.shiftMoves % LOCK_DIR_INTERVAL);
          el.shiftLockChip.textContent = `四向暢通（${lockRem} 步後變局）`;
          el.shiftLockChip.classList.remove('is-locked');
          el.shiftLockChip.classList.add('is-safe');
        }
      }
    }

    el.countUndo.textContent = String(state.boosters.undo);
    el.countHammer.textContent = String(state.boosters.hammer);
    el.countSwap.textContent = String(state.boosters.swap);

    el.boosterUndo.disabled = state.boosters.undo <= 0 || state.history.length === 0 || state.isGameOver;
    el.boosterHammer.disabled = state.boosters.hammer <= 0 || state.tiles.length <= 1 || state.isGameOver;
    el.boosterSwap.disabled = state.boosters.swap <= 0 || state.tiles.length < 2 || state.isGameOver;

    el.boosterHammer.classList.toggle('is-active', activeTool === 'hammer');
    el.boosterSwap.classList.toggle('is-active', activeTool === 'swap');
    el.boardFrame.classList.toggle('is-tool-mode', Boolean(activeTool));
    el.statusHint.classList.toggle('is-tool-active', Boolean(activeTool));

    if (state.combo >= 2) {
      el.comboBadge.hidden = false;
      el.comboBadge.textContent = `連擊 ×${state.combo}`;
    } else {
      el.comboBadge.hidden = true;
    }
  }

  /* ---------------- Blitz Timer ---------------- */
  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function updateBlitzUI() {
    el.blitzTime.textContent = formatTime(state.blitzRemaining);
    const ratio = Math.max(0, Math.min(1, state.blitzRemaining / BLITZ_SECONDS));
    el.blitzFill.style.width = `${ratio * 100}%`;
    el.blitzBar.classList.toggle('is-urgent', state.blitzRemaining <= 15);
  }

  function stopBlitzTimer() {
    if (blitzTimer) {
      clearInterval(blitzTimer);
      blitzTimer = null;
    }
  }

  function startBlitzTimer() {
    stopBlitzTimer();
    if (state.mode !== 'blitz' || state.isGameOver) return;
    blitzTimer = setInterval(() => {
      if (state.isGameOver || state.mode !== 'blitz') {
        stopBlitzTimer();
        return;
      }
      state.blitzRemaining = Math.max(0, state.blitzRemaining - 0.25);
      updateBlitzUI();
      if (state.blitzRemaining <= 0) {
        stopBlitzTimer();
        state.isGameOver = true;
        saveState();
        updateHUD();
        sound.gameOver();
        showModal('timeout');
      }
    }, 250);
  }

  /* ---------------- Board Helpers ---------------- */
  function buildGrid() {
    const grid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
    for (const t of state.tiles) {
      grid[t.row][t.col] = t;
    }
    return grid;
  }

  function isStoneAt(r, c) {
    return state.mode === 'shift' && state.stone && state.stone.row === r && state.stone.col === c;
  }

  function getEmptyCells() {
    const grid = buildGrid();
    const empty = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (!grid[r][c] && !isStoneAt(r, c)) empty.push({ row: r, col: c });
      }
    }
    return empty;
  }

  function relocateStone(excludeCurrent = true) {
    const grid = buildGrid();
    const candidates = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (grid[r][c]) continue;
        if (excludeCurrent && state.stone && state.stone.row === r && state.stone.col === c) continue;
        candidates.push({ row: r, col: c });
      }
    }
    if (candidates.length === 0) return false;
    const spot = candidates[Math.floor(Math.random() * candidates.length)];
    state.stone = spot;
    syncStonePosition(true);
    return true;
  }

  function pickLockDirection() {
    const counts = { up: 0, down: 0, left: 0, right: 0 };
    for (const d of state.recentDirs) {
      if (counts[d] !== undefined) counts[d] += 1;
    }
    const sorted = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const pool = counts[sorted[0]] > 0 ? sorted.slice(0, 2) : sorted;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function spawnRandomTile() {
    const empty = getEmptyCells();
    if (empty.length === 0) return null;
    const spot = empty[Math.floor(Math.random() * empty.length)];
    const value = Math.random() < 0.88 ? 2 : 4;
    const tile = { id: state.nextId++, value, row: spot.row, col: spot.col };
    state.tiles.push(tile);
    return tile;
  }

  function getMaxTile() {
    return state.tiles.reduce((m, t) => Math.max(m, t.value), 0);
  }

  function canMove() {
    const usable = GRID_SIZE * GRID_SIZE - (state.mode === 'shift' && state.stone ? 1 : 0);
    if (state.tiles.length < usable) return true;
    const grid = buildGrid();
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (isStoneAt(r, c)) continue;
        const cur = grid[r][c];
        if (!cur) return true;
        if (r + 1 < GRID_SIZE && !isStoneAt(r + 1, c) && grid[r + 1][c] && grid[r + 1][c].value === cur.value) return true;
        if (c + 1 < GRID_SIZE && !isStoneAt(r, c + 1) && grid[r][c + 1] && grid[r][c + 1].value === cur.value) return true;
      }
    }
    return false;
  }

  function pushUndoSnapshot() {
    state.history.push({
      tiles: state.tiles.map(t => ({ id: t.id, value: t.value, row: t.row, col: t.col })),
      score: state.score,
      combo: state.combo,
      stone: state.stone ? { ...state.stone } : null,
      shiftMoves: state.shiftMoves,
      lockedDir: state.lockedDir,
      lockedSteps: state.lockedSteps
    });
    if (state.history.length > MAX_UNDO_HISTORY) {
      state.history.shift();
    }
  }

  /* ---------------- Booster Logic ---------------- */
  function cancelTool() {
    activeTool = null;
    swapFirstId = null;
    setHintMessage(getDefaultHintText());
    syncAllTilePositions();
    updateHUD();
  }

  function grantRandomBooster() {
    const keys = ['undo', 'hammer', 'swap'].filter(k => state.boosters[k] < MAX_BOOSTER_COUNT);
    if (keys.length === 0) return null;
    const picked = keys[Math.floor(Math.random() * keys.length)];
    state.boosters[picked] += 1;
    const labels = { undo: '復原', hammer: '敲碎', swap: '換位' };
    return labels[picked];
  }

  function handleUndo() {
    sound.unlock();
    if (state.boosters.undo <= 0 || state.history.length === 0 || state.isGameOver || isAnimating) return;
    cancelTool();
    const snap = state.history.pop();
    state.tiles = snap.tiles.map(t => ({ ...t }));
    state.score = snap.score;
    state.combo = snap.combo;
    state.stone = snap.stone ? { ...snap.stone } : null;
    state.shiftMoves = snap.shiftMoves || 0;
    state.lockedDir = snap.lockedDir || null;
    state.lockedSteps = snap.lockedSteps || 0;
    state.boosters.undo -= 1;
    clearTileDOM();
    syncAllTilePositions();
    sound.undo();
    vibrate(12);
    setHintMessage('已復原上一步', true, 1600);
    updateHUD();
    saveState();
  }

  function toggleTool(tool) {
    sound.unlock();
    if (state.isGameOver || isAnimating) return;
    if (activeTool === tool) {
      cancelTool();
      return;
    }
    if (state.boosters[tool] <= 0) return;
    if (tool === 'hammer' && state.tiles.length <= 1) return;
    if (tool === 'swap' && state.tiles.length < 2) return;

    activeTool = tool;
    swapFirstId = null;
    setHintMessage(
      tool === 'hammer'
        ? '請點擊要敲碎的陶磚（再按一次取消）'
        : '請依序點擊兩塊要互換位置的陶磚'
    );
    updateHUD();
  }

  function handleTileToolClick(tileId) {
    if (!activeTool || isAnimating || state.isGameOver) return;
    const tile = state.tiles.find(t => t.id === tileId);
    if (!tile) return;

    if (activeTool === 'hammer') {
      pushUndoSnapshot();
      spawnParticles(tile.row, tile.col, getTileParticleColor(tile.value), 14);
      state.tiles = state.tiles.filter(t => t.id !== tileId);
      const node = tileNodes.get(tileId);
      if (node) {
        node.remove();
        tileNodes.delete(tileId);
      }
      state.boosters.hammer -= 1;
      sound.hammer();
      vibrate([18, 25, 18]);
      cancelTool();
      setHintMessage(`已敲碎 ${tile.value} 陶磚`, true, 1800);
      saveState();
      return;
    }

    if (activeTool === 'swap') {
      if (swapFirstId === null) {
        swapFirstId = tileId;
        sound.slide();
        vibrate(10);
        syncAllTilePositions();
        setHintMessage('再點選另一塊陶磚完成換位');
        return;
      }
      if (swapFirstId === tileId) {
        swapFirstId = null;
        syncAllTilePositions();
        setHintMessage('請依序點擊兩塊要互換位置的陶磚');
        return;
      }
      const first = state.tiles.find(t => t.id === swapFirstId);
      if (!first) {
        swapFirstId = null;
        return;
      }
      pushUndoSnapshot();
      const tmpR = first.row;
      const tmpC = first.col;
      first.row = tile.row;
      first.col = tile.col;
      tile.row = tmpR;
      tile.col = tmpC;
      state.boosters.swap -= 1;
      sound.swap();
      vibrate(15);
      cancelTool();
      setHintMessage('已完成陶磚換位', true, 1800);
      saveState();
    }
  }

  /* ---------------- Move Engine ---------------- */
  const VECTORS = {
    up: { dr: -1, dc: 0 },
    down: { dr: 1, dc: 0 },
    left: { dr: 0, dc: -1 },
    right: { dr: 0, dc: 1 }
  };

  function move(direction) {
    sound.unlock();
    if (isAnimating || state.isGameOver) return;
    if (activeTool) cancelTool();

    // Respect locked direction in Shift mode
    if (state.mode === 'shift' && state.lockedDir === direction && state.lockedSteps > 0) {
      sound.noMove();
      vibrate(15);
      el.boardFrame.classList.remove('is-shake');
      void el.boardFrame.offsetWidth;
      el.boardFrame.classList.add('is-shake');
      setHintMessage(`「${DIR_LABELS[direction]}」暫時封印中（剩 ${state.lockedSteps} 步）`, true, 1500);
      return;
    }

    const vec = VECTORS[direction];
    if (!vec) return;

    const snapshotTiles = state.tiles.map(t => ({ ...t }));
    const snapshotScore = state.score;
    const snapshotCombo = state.combo;
    const snapshotStone = state.stone ? { ...state.stone } : null;
    const snapshotShiftMoves = state.shiftMoves;
    const snapshotLockedDir = state.lockedDir;
    const snapshotLockedSteps = state.lockedSteps;

    const rows = [0, 1, 2, 3];
    const cols = [0, 1, 2, 3];
    if (vec.dr === 1) rows.reverse();
    if (vec.dc === 1) cols.reverse();

    const grid = buildGrid();
    const mergedIds = new Set();
    const absorbed = []; // { removedId, targetRow, targetCol }
    let moved = false;
    let gainedScore = 0;
    let highestMerge = 0;
    let grantedLabel = null;

    for (const r of rows) {
      for (const c of cols) {
        const tile = grid[r][c];
        if (!tile) continue;

        let curR = r;
        let curC = c;
        let nextR = curR + vec.dr;
        let nextC = curC + vec.dc;

        while (
          nextR >= 0 && nextR < GRID_SIZE &&
          nextC >= 0 && nextC < GRID_SIZE &&
          !grid[nextR][nextC] &&
          !isStoneAt(nextR, nextC)
        ) {
          curR = nextR;
          curC = nextC;
          nextR += vec.dr;
          nextC += vec.dc;
        }

        const obstacle = (
          nextR >= 0 && nextR < GRID_SIZE &&
          nextC >= 0 && nextC < GRID_SIZE &&
          !isStoneAt(nextR, nextC)
        ) ? grid[nextR][nextC] : null;

        if (obstacle && obstacle.value === tile.value && !mergedIds.has(obstacle.id)) {
          // Merge tile into obstacle
          moved = true;
          grid[r][c] = null;
          obstacle.value *= 2;
          mergedIds.add(obstacle.id);
          gainedScore += obstacle.value;
          highestMerge = Math.max(highestMerge, obstacle.value);

          absorbed.push({ id: tile.id, row: nextR, col: nextC });
          state.tiles = state.tiles.filter(t => t.id !== tile.id);
        } else if (curR !== r || curC !== c) {
          moved = true;
          grid[r][c] = null;
          grid[curR][curC] = tile;
          tile.row = curR;
          tile.col = curC;
        }
      }
    }

    if (!moved) {
      sound.noMove();
      el.boardFrame.classList.remove('is-shake');
      void el.boardFrame.offsetWidth;
      el.boardFrame.classList.add('is-shake');
      return;
    }

    // Save undo snapshot of pre-move state
    state.history.push({
      tiles: snapshotTiles,
      score: snapshotScore,
      combo: snapshotCombo,
      stone: snapshotStone,
      shiftMoves: snapshotShiftMoves,
      lockedDir: snapshotLockedDir,
      lockedSteps: snapshotLockedSteps
    });
    if (state.history.length > MAX_UNDO_HISTORY) state.history.shift();

    isAnimating = true;

    // Update combo & score
    if (gainedScore > 0) {
      state.combo = Math.min(8, state.combo + 1);
      const comboBonus = state.combo >= 2 ? Math.round(gainedScore * (state.combo - 1) * 0.15) : 0;
      const totalGain = gainedScore + comboBonus;
      state.score += totalGain;
      showScoreDelta(totalGain);
      sound.merge(highestMerge, state.combo);
      vibrate(highestMerge >= 128 ? [15, 20, 15] : 10);

      if (highestMerge >= 128) {
        grantedLabel = grantRandomBooster();
      }
    } else {
      state.combo = 0;
      sound.slide();
    }

    // Slide absorbed tiles to their merge target then remove them
    for (const item of absorbed) {
      const node = tileNodes.get(item.id);
      if (node) {
        const { x, y } = tilePosition(item.row, item.col);
        node.style.zIndex = '1';
        node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        setTimeout(() => {
          node.remove();
          tileNodes.delete(item.id);
        }, 135);
      }
    }

    // Slide surviving tiles
    syncAllTilePositions();

    // Trigger merge pop & particles after short slide delay
    setTimeout(() => {
      for (const id of mergedIds) {
        const t = state.tiles.find(tile => tile.id === id);
        const node = tileNodes.get(id);
        if (t && node) {
          node.classList.remove('is-merged');
          void node.offsetWidth;
          node.classList.add('is-merged');
          if (t.value >= 64) {
            spawnParticles(t.row, t.col, getTileParticleColor(t.value), t.value >= 256 ? 14 : 9);
          }
        }
      }

      const spawned = spawnRandomTile();
      if (spawned) {
        createTileElement(spawned, true, false);
      }

      let shiftToast = null;
      if (state.mode === 'shift') {
        state.shiftMoves += 1;
        state.recentDirs.push(direction);
        if (state.recentDirs.length > 10) state.recentDirs.shift();

        if (state.lockedDir && state.lockedSteps > 0) {
          state.lockedSteps -= 1;
          if (state.lockedSteps <= 0) {
            state.lockedDir = null;
            shiftToast = '方向解封，四向暢通！';
          }
        }

        if (state.shiftMoves > 0 && state.shiftMoves % STONE_MOVE_INTERVAL === 0) {
          if (relocateStone(true)) {
            shiftToast = '窯石搬家囉！順勢換個角度滑吧';
          }
        } else if (state.shiftMoves > 0 && state.shiftMoves % LOCK_DIR_INTERVAL === 0 && !state.lockedDir) {
          state.lockedDir = pickLockDirection();
          state.lockedSteps = LOCK_DIR_DURATION;
          shiftToast = `變局！接下來 ${LOCK_DIR_DURATION} 步禁滑「${DIR_LABELS[state.lockedDir]}」`;
        }
      }

      if (grantedLabel) {
        setHintMessage(`合出 ${highestMerge}！獲得「${grantedLabel}」道具 +1`, true, 2400);
      } else if (shiftToast) {
        setHintMessage(shiftToast, true, 2300);
      }

      isAnimating = false;
      updateHUD();
      saveState();

      // Check win milestone (Classic & Blitz)
      if (!state.hasWon && !state.keepPlaying && getMaxTile() >= 2048) {
        state.hasWon = true;
        saveState();
        sound.win();
        showModal('win');
        return;
      }

      // Check game over
      if (!canMove()) {
        state.isGameOver = true;
        stopBlitzTimer();
        saveState();
        updateHUD();
        sound.gameOver();
        showModal('gameover');
      }
    }, 125);
  }

  /* ---------------- Modals ---------------- */
  function showModal(kind) {
    el.modalScore.textContent = state.score.toLocaleString('en-US');
    el.modalMaxTile.textContent = String(getMaxTile());
    el.modalBest.textContent = getBestScore().toLocaleString('en-US');

    if (kind === 'win') {
      el.modalEmblem.textContent = '2048';
      el.modalTitle.textContent = '曜石成就達成';
      el.modalDesc.textContent = '你成功合出了 2048 陶磚！要繼續挑戰更高分嗎？';
      el.btnModalSecondary.hidden = false;
      el.btnModalSecondary.textContent = '繼續挑戰';
      el.btnModalPrimary.textContent = '再來一局';
    } else if (kind === 'timeout') {
      el.modalEmblem.textContent = '時間到';
      el.modalTitle.textContent = '限時挑戰結束';
      el.modalDesc.textContent = '時間到了！看看你這局創造的精彩成績。';
      el.btnModalSecondary.hidden = true;
      el.btnModalPrimary.textContent = '再次挑戰';
    } else {
      el.modalEmblem.textContent = String(getMaxTile());
      el.modalTitle.textContent = '棋盤已滿';
      el.modalDesc.textContent = '沒有可合併的相鄰數字了，換個策略再試一次吧！';
      el.btnModalSecondary.hidden = state.boosters.hammer <= 0 && state.boosters.undo <= 0;
      el.btnModalSecondary.textContent = '返回用道具';
      el.btnModalPrimary.textContent = '再來一局';
    }

    el.overlayModal.hidden = false;
  }

  function hideModal() {
    el.overlayModal.hidden = true;
  }

  /* ---------------- New Game / Mode Switch ---------------- */
  function startNewGame(mode = state.mode) {
    stopBlitzTimer();
    hideModal();
    cancelTool();

    state.mode = mode;
    state.tiles = [];
    state.nextId = 1;
    state.score = 0;
    state.combo = 0;
    state.hasWon = false;
    state.keepPlaying = false;
    state.isGameOver = false;
    state.blitzRemaining = BLITZ_SECONDS;
    state.stone = null;
    state.shiftMoves = 0;
    state.lockedDir = null;
    state.lockedSteps = 0;
    state.recentDirs = [];
    state.boosters = { undo: 3, hammer: 2, swap: 2 };
    state.history = [];

    clearTileDOM();
    const t1 = spawnRandomTile();
    const t2 = spawnRandomTile();
    if (t1) createTileElement(t1, true, false);
    if (t2) createTileElement(t2, true, false);

    if (mode === 'shift') {
      relocateStone(false);
    }

    setHintMessage(getDefaultHintText());
    updateHUD();
    saveState();

    if (mode === 'blitz') {
      startBlitzTimer();
    }
  }

  /* ---------------- Input Handlers ---------------- */
  function setupInput() {
    // Keyboard
    window.addEventListener('keydown', (e) => {
      const keyMap = {
        ArrowUp: 'up', w: 'up', W: 'up',
        ArrowDown: 'down', s: 'down', S: 'down',
        ArrowLeft: 'left', a: 'left', A: 'left',
        ArrowRight: 'right', d: 'right', D: 'right'
      };
      const dir = keyMap[e.key];
      if (dir) {
        e.preventDefault();
        move(dir);
      } else if (e.key === 'z' || e.key === 'Z') {
        handleUndo();
      } else if (e.key === 'Escape' && activeTool) {
        cancelTool();
      }
    });

    // Pointer / Touch Swipe
    let startX = 0;
    let startY = 0;
    let tracking = false;
    const SWIPE_THRESHOLD = 26;

    el.boardFrame.addEventListener('pointerdown', (e) => {
      if (activeTool || !el.overlayModal.hidden) return;
      sound.unlock();
      tracking = true;
      startX = e.clientX;
      startY = e.clientY;
    }, { passive: true });

    el.boardFrame.addEventListener('pointermove', (e) => {
      if (!tracking || activeTool) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return;
      tracking = false;
      if (Math.abs(dx) > Math.abs(dy)) {
        move(dx > 0 ? 'right' : 'left');
      } else {
        move(dy > 0 ? 'down' : 'up');
      }
    }, { passive: true });

    const endTrack = () => { tracking = false; };
    el.boardFrame.addEventListener('pointerup', endTrack, { passive: true });
    el.boardFrame.addEventListener('pointercancel', endTrack, { passive: true });
    el.boardFrame.addEventListener('pointerleave', endTrack, { passive: true });
  }

  /* ---------------- PWA Install & Service Worker ---------------- */
  function setupPWA() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('../sw.js').catch(() => {});
      });
    }

    const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (!isStandalone) {
        el.btnInstall.hidden = false;
      }
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      el.btnInstall.hidden = true;
      setHintMessage('已安裝「數曜」至桌面', true, 2400);
    });

    if (isIOS && !isStandalone) {
      el.btnInstall.hidden = false;
    }

    el.btnInstall.addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        el.btnInstall.hidden = true;
      } else if (isIOS && !isStandalone) {
        el.iosModal.hidden = false;
      }
    });

    el.btnIosClose.addEventListener('click', () => {
      el.iosModal.hidden = true;
    });
  }

  /* ---------------- Button Bindings ---------------- */
  function bindControls() {
    el.btnSound.addEventListener('click', () => {
      state.muted = !state.muted;
      applySoundUI();
      if (!state.muted) sound.unlock();
      saveState();
    });

    el.btnTheme.addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      saveState();
    });

    el.btnRestart.addEventListener('click', () => {
      sound.unlock();
      startNewGame(state.mode);
    });

    el.modeClassic.addEventListener('click', () => {
      if (state.mode !== 'classic') startNewGame('classic');
    });

    el.modeBlitz.addEventListener('click', () => {
      if (state.mode !== 'blitz') startNewGame('blitz');
    });

    if (el.modeShift) {
      el.modeShift.addEventListener('click', () => {
        if (state.mode !== 'shift') startNewGame('shift');
      });
    }

    el.boosterUndo.addEventListener('click', handleUndo);
    el.boosterHammer.addEventListener('click', () => toggleTool('hammer'));
    el.boosterSwap.addEventListener('click', () => toggleTool('swap'));

    el.btnModalPrimary.addEventListener('click', () => {
      startNewGame(state.mode);
    });

    el.btnModalSecondary.addEventListener('click', () => {
      hideModal();
      if (state.hasWon && !state.isGameOver) {
        state.keepPlaying = true;
        saveState();
      } else if (state.isGameOver && (state.boosters.hammer > 0 || state.boosters.undo > 0)) {
        state.isGameOver = false;
        saveState();
        updateHUD();
        setHintMessage('可使用下方道具解除危機', true, 2400);
      }
    });

    // ResizeObserver for crisp tile alignment on rotate / resize
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => measureBoard());
      ro.observe(el.tilesLayer);
    } else {
      window.addEventListener('resize', measureBoard);
    }
  }

  /* ---------------- Init ---------------- */
  function init() {
    const loaded = loadState();
    applyTheme(state.theme);
    applySoundUI();
    bindControls();
    setupInput();
    setupPWA();
    measureBoard();

    if (loaded && state.tiles.length > 0) {
      if (state.mode === 'shift' && !state.stone) {
        relocateStone(false);
      }
      clearTileDOM();
      syncAllTilePositions();
      updateHUD();
      if (state.mode === 'blitz' && !state.isGameOver) {
        startBlitzTimer();
      }
      if (state.isGameOver) {
        showModal(state.mode === 'blitz' && state.blitzRemaining <= 0 ? 'timeout' : 'gameover');
      }
    } else {
      startNewGame('classic');
    }
  }

  init();
})();
