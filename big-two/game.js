(() => {
  'use strict';

  const STORAGE_KEY = 'big_two_pwa_v1';

  const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
  const SUITS = ['♦', '♣', '♥', '♠'];
  const SUIT_NAMES = ['方塊', '梅花', '紅心', '黑桃'];

  const HAND_LABELS = {
    SINGLE: '單張',
    PAIR: '對子',
    STRAIGHT: '順子',
    FULL_HOUSE: '葫蘆',
    FOUR_OF_A_KIND: '鐵支',
    STRAIGHT_FLUSH: '同花順',
  };

  // Web Audio sound effects
  let audioCtx = null;
  function playTone(freq, duration = 0.07, type = 'triangle', gainVal = 0.08) {
    if (!state.soundEnabled) return;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {}
  }

  function sfxSelect() { playTone(540, 0.045, 'sine', 0.05); }
  function sfxPlay() { playTone(380, 0.08, 'triangle', 0.09); setTimeout(() => playTone(520, 0.07, 'triangle', 0.07), 35); }
  function sfxPass() { playTone(230, 0.09, 'sine', 0.06); }
  function sfxWin() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => playTone(f, 0.14, 'triangle', 0.09), idx * 90);
    });
  }

  // Card helpers
  function makeCard(rank, suit) {
    return {
      id: `${rank}-${suit}`,
      rank,
      suit,
      power: rank * 4 + suit,
      label: `${SUITS[suit]}${RANKS[rank]}`,
      isRed: suit === 0 || suit === 2,
    };
  }

  function isClub3(card) {
    return card.rank === 0 && card.suit === 1;
  }

  function createDeck() {
    const deck = [];
    for (let r = 0; r < 13; r++) {
      for (let s = 0; s < 4; s++) {
        deck.push(makeCard(r, s));
      }
    }
    return deck;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function sortCards(cards, mode = 'rank') {
    return cards.slice().sort((a, b) => {
      if (mode === 'suit') {
        return a.suit !== b.suit ? a.suit - b.suit : a.rank - b.rank;
      }
      return a.power - b.power;
    });
  }

  // Evaluate 1, 2, or 5 cards into a Big Two hand object (or null if invalid)
  function evaluateHand(cards) {
    if (!cards || cards.length === 0) return null;
    const sorted = sortCards(cards, 'rank');
    const n = sorted.length;

    if (n === 1) {
      return {
        type: 'SINGLE',
        cards: sorted,
        power: sorted[0].power,
        desc: `單張 ${sorted[0].label}`,
      };
    }

    if (n === 2) {
      if (sorted[0].rank === sorted[1].rank) {
        return {
          type: 'PAIR',
          cards: sorted,
          power: sorted[1].power,
          desc: `對子 ${RANKS[sorted[0].rank]}`,
        };
      }
      return null;
    }

    if (n !== 5) return null;

    // Count ranks
    const counts = new Map();
    for (const c of sorted) {
      counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
    }

    const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0]);

    // Four of a kind (4 + 1)
    if (entries.length === 2 && entries[0][1] === 4) {
      const quadRank = entries[0][0];
      return {
        type: 'FOUR_OF_A_KIND',
        cards: sorted,
        power: quadRank,
        desc: `鐵支 ${RANKS[quadRank]}`,
      };
    }

    // Full house (3 + 2)
    if (entries.length === 2 && entries[0][1] === 3 && entries[1][1] === 2) {
      const tripleRank = entries[0][0];
      return {
        type: 'FULL_HOUSE',
        cards: sorted,
        power: tripleRank,
        desc: `葫蘆 ${RANKS[tripleRank]} 帶 ${RANKS[entries[1][0]]}`,
      };
    }

    // Straight / Straight Flush (5 distinct ranks)
    if (entries.length === 5) {
      const ranks = sorted.map((c) => c.rank);
      let straightLevel = -1;
      let tieSuit = sorted[4].suit;
      let straightName = '';

      // A-2-3-4-5 -> ranks [0, 1, 2, 11, 12]
      if (ranks[0] === 0 && ranks[1] === 1 && ranks[2] === 2 && ranks[3] === 11 && ranks[4] === 12) {
        straightLevel = 0;
        // Tie-breaker: suit of '5' (index 2)
        tieSuit = sorted[2].suit;
        straightName = 'A2345';
      }
      // 2-3-4-5-6 -> ranks [0, 1, 2, 3, 12] (biggest straight in TW Big Two)
      else if (ranks[0] === 0 && ranks[1] === 1 && ranks[2] === 2 && ranks[3] === 3 && ranks[4] === 12) {
        straightLevel = 9;
        // Tie-breaker: suit of '2' (index 4)
        tieSuit = sorted[4].suit;
        straightName = '23456';
      }
      // Normal consecutive: 34567 (0..4) up to 10JQKA (7..11)
      else if (ranks[4] <= 11 && ranks[4] - ranks[0] === 4) {
        straightLevel = ranks[0] + 1; // 1..8
        tieSuit = sorted[4].suit;
        straightName = `${RANKS[ranks[0]]}~${RANKS[ranks[4]]}`;
      }

      if (straightLevel >= 0) {
        const isFlush = sorted.every((c) => c.suit === sorted[0].suit);
        const power = straightLevel * 4 + tieSuit;
        return {
          type: isFlush ? 'STRAIGHT_FLUSH' : 'STRAIGHT',
          cards: sorted,
          power,
          desc: `${isFlush ? '同花順' : '順子'} ${straightName}`,
        };
      }
    }

    return null;
  }

  function canBeat(candidate, tablePlay) {
    if (!candidate) return false;
    if (!tablePlay) return true;

    if (candidate.type === 'STRAIGHT_FLUSH') {
      if (tablePlay.type !== 'STRAIGHT_FLUSH') return true;
      return candidate.power > tablePlay.power;
    }

    if (candidate.type === 'FOUR_OF_A_KIND') {
      if (tablePlay.type === 'STRAIGHT_FLUSH') return false;
      if (tablePlay.type !== 'FOUR_OF_A_KIND') return true;
      return candidate.power > tablePlay.power;
    }

    if (candidate.type !== tablePlay.type) return false;
    return candidate.power > tablePlay.power;
  }

  // Generate all valid playable hands from a hand (for AI & Hint)
  function getAllValidHands(hand) {
    const sorted = sortCards(hand, 'rank');
    const results = [];

    // 1. Singles
    for (const c of sorted) {
      results.push(evaluateHand([c]));
    }

    // Group by rank
    const byRank = new Map();
    for (const c of sorted) {
      if (!byRank.has(c.rank)) byRank.set(c.rank, []);
      byRank.get(c.rank).push(c);
    }

    // 2. Pairs
    for (const [, group] of byRank) {
      if (group.length >= 2) {
        for (let i = 0; i < group.length; i++) {
          for (let j = i + 1; j < group.length; j++) {
            results.push(evaluateHand([group[i], group[j]]));
          }
        }
      }
    }

    // 3. Straights & Straight Flushes
    const straightTemplates = [
      [0, 1, 2, 11, 12], // A2345
      [0, 1, 2, 3, 4],
      [1, 2, 3, 4, 5],
      [2, 3, 4, 5, 6],
      [3, 4, 5, 6, 7],
      [4, 5, 6, 7, 8],
      [5, 6, 7, 8, 9],
      [6, 7, 8, 9, 10],
      [7, 8, 9, 10, 11],
      [0, 1, 2, 3, 12], // 23456
    ];

    for (const tpl of straightTemplates) {
      const lists = tpl.map((r) => byRank.get(r) || []);
      if (lists.some((l) => l.length === 0)) continue;
      // Pick combinations (limit to avoid explosion, pick lowest-suit and same-suit)
      for (const a of lists[0]) {
        for (const b of lists[1]) {
          for (const c of lists[2]) {
            for (const d of lists[3]) {
              for (const e of lists[4]) {
                const ev = evaluateHand([a, b, c, d, e]);
                if (ev) results.push(ev);
              }
            }
          }
        }
      }
    }

    // 4. Full Houses (3 + 2)
    const triples = [];
    const pairs = [];
    for (const [r, group] of byRank) {
      if (group.length >= 3) {
        triples.push([r, group.slice(0, 3)]);
      }
      if (group.length >= 2) {
        pairs.push([r, group.slice(0, 2)]);
      }
    }
    for (const [tr, tCards] of triples) {
      for (const [pr, pCards] of pairs) {
        if (tr !== pr) {
          const ev = evaluateHand([...tCards, ...pCards]);
          if (ev) results.push(ev);
        }
      }
    }

    // 5. Four of a kind (4 + 1)
    for (const [qr, group] of byRank) {
      if (group.length === 4) {
        // Kicker: smallest non-2 card if possible
        const kickers = sorted.filter((c) => c.rank !== qr);
        if (kickers.length > 0) {
          const ev = evaluateHand([...group, kickers[0]]);
          if (ev) results.push(ev);
        }
      }
    }

    return results;
  }

  function isMonsterType(type) {
    return type === 'FOUR_OF_A_KIND' || type === 'STRAIGHT_FLUSH';
  }

  // Choose best AI play
  function chooseAIPlay(hand, tablePlay, mustIncludeClub3, minOppCards) {
    const all = getAllValidHands(hand).filter((h) => {
      if (mustIncludeClub3 && !h.cards.some(isClub3)) return false;
      return canBeat(h, tablePlay);
    });

    if (all.length === 0) return null;

    // Score each candidate (lower cost = preferred)
    const scored = all.map((h) => {
      let cost = h.power;
      const hasTwo = h.cards.some((c) => c.rank === 12);

      if (!tablePlay) {
        // Leading: prefer dumping 5-card combos first (except monsters), then pairs, then singles
        if (h.cards.length === 5 && !isMonsterType(h.type)) cost -= 200;
        else if (h.type === 'PAIR') cost -= 60;
        else if (isMonsterType(h.type)) cost += 400;
      } else {
        // Following: save monsters unless urgent or winning
        if (isMonsterType(h.type) && !isMonsterType(tablePlay.type)) {
          cost += minOppCards <= 2 || hand.length <= 6 ? 120 : 600;
        }
      }

      if (hasTwo && hand.length > 3) cost += 120;
      // If this play empties AI's hand, always take it immediately!
      if (h.cards.length === hand.length) cost -= 9999;

      return { h, cost };
    });

    scored.sort((a, b) => a.cost - b.cost);
    return scored[0].h;
  }

  // Game State
  let state = {
    playerCount: 4, // 3 or 4
    totalScore: 0,
    gamesPlayed: 0,
    wins: 0,
    soundEnabled: true,
    sortMode: 'rank',
    players: [],
    currentTurn: 0,
    tablePlay: null,
    lastPlayerIndex: -1,
    passCount: 0,
    mustIncludeClub3: true,
    roundOver: false,
    roundSummary: null,
    playHistory: [],
  };

  let selectedIds = new Set();
  let hintCycleIndex = 0;
  let lastQuickType = null;
  let quickTypeIndex = 0;
  let aiTimer = null;

  // DOM Refs
  const elMode3 = document.getElementById('btn-mode-3');
  const elMode4 = document.getElementById('btn-mode-4');
  const elTotalScore = document.getElementById('player-total-score');
  const elOpponentsGrid = document.getElementById('opponents-grid');
  const elTurnBanner = document.getElementById('turn-banner');
  const elTableCards = document.getElementById('table-cards');
  const elTableHandInfo = document.getElementById('table-hand-info');
  const elSelectionBadge = document.getElementById('selection-badge');
  const elPlayerHand = document.getElementById('player-hand');
  const elQuickTypeBar = document.getElementById('quick-type-bar');
  const elBtnHistory = document.getElementById('btn-history');
  const elModalHistory = document.getElementById('modal-history');
  const elBtnCloseHistory = document.getElementById('btn-close-history');
  const elHistorySummary = document.getElementById('history-summary');
  const elHistoryList = document.getElementById('history-list');
  const elBtnSort = document.getElementById('btn-sort');
  const elBtnPass = document.getElementById('btn-pass');
  const elBtnHint = document.getElementById('btn-hint');
  const elBtnClear = document.getElementById('btn-clear');
  const elBtnPlay = document.getElementById('btn-play');
  const elBtnRestart = document.getElementById('btn-restart');
  const elBtnSound = document.getElementById('btn-sound');
  const elIconSoundOn = document.getElementById('icon-sound-on');
  const elIconSoundOff = document.getElementById('icon-sound-off');
  const elBtnHelp = document.getElementById('btn-help');
  const elModalHelp = document.getElementById('modal-help');
  const elBtnCloseHelp = document.getElementById('btn-close-help');
  const elModalRound = document.getElementById('modal-round');
  const elRoundTitle = document.getElementById('round-title');
  const elRoundSubtitle = document.getElementById('round-subtitle');
  const elRoundScores = document.getElementById('round-scores');
  const elBtnNextRound = document.getElementById('btn-next-round');

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.players) || parsed.players.length < 3) return false;
      state = { ...state, ...parsed };
      return true;
    } catch (_) {
      return false;
    }
  }

  function startNewRound(playerCount = state.playerCount) {
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    state.playerCount = playerCount;
    selectedIds.clear();
    hintCycleIndex = 0;

    let deck = shuffle(createDeck());
    const cardsPerPlayer = playerCount === 3 ? 17 : 13;

    if (playerCount === 3) {
      // Remove 1 random card that is NOT Club 3 so everyone gets 17 cards & Club 3 is always in play
      const removeIdx = deck.findIndex((c) => !isClub3(c));
      if (removeIdx >= 0) deck.splice(removeIdx, 1);
    }

    const names = playerCount === 3
      ? ['你', '下家 (電腦)', '上家 (電腦)']
      : ['你', '下家 (電腦)', '對家 (電腦)', '上家 (電腦)'];

    state.players = names.map((name, idx) => ({
      id: idx,
      name,
      isHuman: idx === 0,
      hand: sortCards(deck.slice(idx * cardsPerPlayer, (idx + 1) * cardsPerPlayer), state.sortMode),
      status: '',
      isPass: false,
    }));

    const starter = state.players.findIndex((p) => p.hand.some(isClub3));
    state.currentTurn = starter >= 0 ? starter : 0;
    state.tablePlay = null;
    state.lastPlayerIndex = -1;
    state.passCount = 0;
    state.mustIncludeClub3 = true;
    state.roundOver = false;
    state.roundSummary = null;
    state.playHistory = [];

    elModalRound.hidden = true;
    elModalHistory.hidden = true;
    saveState();
    render();
    scheduleAITurnIfNeeded();
  }

  function executePlay(playerIdx, handEval) {
    const player = state.players[playerIdx];
    const wasNewLead = state.tablePlay === null;
    const playedIds = new Set(handEval.cards.map((c) => c.id));
    player.hand = player.hand.filter((c) => !playedIds.has(c.id));

    state.players.forEach((p) => {
      p.isPass = false;
      if (p.id !== playerIdx) p.status = '';
    });
    player.status = `出了 ${handEval.desc}`;

    if (!Array.isArray(state.playHistory)) state.playHistory = [];
    state.playHistory.push({
      step: state.playHistory.length + 1,
      playerIdx,
      playerName: player.name.replace(' (電腦)', ''),
      desc: handEval.desc,
      cards: handEval.cards,
      isNewLead: wasNewLead,
    });

    state.tablePlay = {
      ...handEval,
      playerIdx,
      playerName: player.name,
    };
    state.lastPlayerIndex = playerIdx;
    state.passCount = 0;
    state.mustIncludeClub3 = false;

    if (playerIdx === 0) {
      selectedIds.clear();
      hintCycleIndex = 0;
    }

    sfxPlay();

    // Check win
    if (player.hand.length === 0) {
      finishRound(playerIdx);
      return;
    }

    advanceTurn();
  }

  function executePass(playerIdx) {
    const player = state.players[playerIdx];
    player.isPass = true;
    player.status = 'PASS (不要)';
    state.passCount += 1;
    sfxPass();

    if (state.passCount >= state.playerCount - 1) {
      // Everyone else passed -> lastPlayerIndex leads freely
      const leaderIdx = state.lastPlayerIndex;
      state.tablePlay = null;
      state.passCount = 0;
      state.players.forEach((p) => {
        p.isPass = false;
        p.status = '';
      });
      state.currentTurn = leaderIdx;
      saveState();
      render();
      scheduleAITurnIfNeeded();
      return;
    }

    advanceTurn();
  }

  function advanceTurn() {
    state.currentTurn = (state.currentTurn + 1) % state.playerCount;
    saveState();
    render();
    scheduleAITurnIfNeeded();
  }

  function finishRound(winnerIdx) {
    state.roundOver = true;
    state.gamesPlayed += 1;
    if (winnerIdx === 0) state.wins += 1;

    let winnerGain = 0;
    const rows = state.players.map((p) => {
      if (p.id === winnerIdx) {
        return { id: p.id, name: p.name, remaining: 0, detail: '率先出完！', delta: 0, isWinner: true };
      }
      const rem = p.hand.length;
      const twos = p.hand.filter((c) => c.rank === 12).length;
      let mult = 1;
      const tags = [`剩 ${rem} 張`];
      if (twos > 0) {
        mult *= Math.pow(2, twos);
        tags.push(`含 ${twos} 張2 (×${Math.pow(2, twos)})`);
      }
      if (rem >= 10) {
        mult *= 2;
        tags.push('≥10張炒底 (×2)');
      }
      const penalty = rem * mult;
      winnerGain += penalty;
      return {
        id: p.id,
        name: p.name,
        remaining: rem,
        detail: tags.join('・'),
        delta: -penalty,
        isWinner: false,
      };
    });

    const winRow = rows.find((r) => r.isWinner);
    if (winRow) winRow.delta = winnerGain;

    const humanRow = rows.find((r) => r.id === 0);
    if (humanRow) state.totalScore += humanRow.delta;

    state.roundSummary = { winnerIdx, winnerName: state.players[winnerIdx].name, rows };
    saveState();
    render();
    if (winnerIdx === 0) sfxWin();
  }

  function scheduleAITurnIfNeeded() {
    if (state.roundOver) return;
    const current = state.players[state.currentTurn];
    if (!current || current.isHuman) return;

    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (state.roundOver) return;
      const ai = state.players[state.currentTurn];
      if (!ai || ai.isHuman) return;

      const minOppCards = Math.min(
        ...state.players.filter((p) => p.id !== ai.id).map((p) => p.hand.length)
      );
      const chosen = chooseAIPlay(ai.hand, state.tablePlay, state.mustIncludeClub3, minOppCards);
      if (chosen) {
        executePlay(ai.id, chosen);
      } else {
        executePass(ai.id);
      }
    }, 650);
  }

  // Human Interactions
  function getSelectedCards() {
    const human = state.players[0];
    if (!human) return [];
    return human.hand.filter((c) => selectedIds.has(c.id));
  }

  function toggleCardSelection(cardId) {
    if (state.roundOver) return;
    if (selectedIds.has(cardId)) selectedIds.delete(cardId);
    else selectedIds.add(cardId);
    sfxSelect();
    renderHandAndControls();
  }

  function handleHumanPlay() {
    if (state.roundOver || state.currentTurn !== 0) return;
    const selected = getSelectedCards();
    const evalHand = evaluateHand(selected);
    if (!evalHand) return;
    if (state.mustIncludeClub3 && !evalHand.cards.some(isClub3)) return;
    if (!canBeat(evalHand, state.tablePlay)) return;
    executePlay(0, evalHand);
  }

  function handleHumanPass() {
    if (state.roundOver || state.currentTurn !== 0 || !state.tablePlay) return;
    selectedIds.clear();
    executePass(0);
  }

  function handleHint() {
    if (state.roundOver || state.currentTurn !== 0) return;
    const human = state.players[0];
    const valid = getAllValidHands(human.hand).filter((h) => {
      if (state.mustIncludeClub3 && !h.cards.some(isClub3)) return false;
      return canBeat(h, state.tablePlay);
    });

    if (valid.length === 0) {
      // No legal play -> hint pass
      selectedIds.clear();
      renderHandAndControls();
      elSelectionBadge.textContent = '無牌可壓，請按「不要 (Pass)」';
      elSelectionBadge.className = 'selection-badge is-invalid';
      return;
    }

    // Sort hints: non-monsters ascending by card count / power, monsters last
    valid.sort((a, b) => {
      const am = isMonsterType(a.type) ? 1 : 0;
      const bm = isMonsterType(b.type) ? 1 : 0;
      if (am !== bm) return am - bm;
      return a.power - b.power;
    });

    const pick = valid[hintCycleIndex % valid.length];
    hintCycleIndex += 1;
    selectedIds = new Set(pick.cards.map((c) => c.id));
    sfxSelect();
    renderHandAndControls();
  }

  function getQuickTypeCandidates(hand, type) {
    const all = getAllValidHands(hand).filter((h) => {
      if (type === 'STRAIGHT') return h.type === 'STRAIGHT' || h.type === 'STRAIGHT_FLUSH';
      return h.type === type;
    });
    if (all.length === 0) return [];

    // Sort ascending by power
    all.sort((a, b) => a.power - b.power);

    // Deduplicate by primary level so repeated clicks advance e.g. 兩張3 -> 兩張4
    const seen = new Set();
    const deduped = [];
    for (const h of all) {
      let key = '';
      if (type === 'SINGLE') {
        key = h.cards[0].id;
      } else if (type === 'PAIR') {
        key = `pair-${h.cards[0].rank}`;
      } else if (type === 'STRAIGHT') {
        key = `str-${Math.floor(h.power / 4)}`;
      } else if (type === 'FULL_HOUSE') {
        key = `fh-${h.power}`;
      } else if (type === 'FOUR_OF_A_KIND') {
        key = `quad-${h.power}`;
      } else {
        key = `sf-${h.power}`;
      }
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(h);
      }
    }
    return deduped;
  }

  function handleQuickType(type) {
    if (state.roundOver) return;
    const human = state.players[0];
    if (!human) return;

    const candidates = getQuickTypeCandidates(human.hand, type);
    if (candidates.length === 0) return;

    if (lastQuickType === type) {
      quickTypeIndex = (quickTypeIndex + 1) % candidates.length;
    } else {
      lastQuickType = type;
      quickTypeIndex = 0;
    }

    const pick = candidates[quickTypeIndex];
    selectedIds = new Set(pick.cards.map((c) => c.id));
    sfxSelect();
    renderHandAndControls();
  }

  function createCardElement(card, interactive = false) {
    const el = document.createElement(interactive ? 'button' : 'div');
    if (interactive) el.type = 'button';
    el.className = `p-card ${card.isRed ? 'is-red' : 'is-black'}`;
    if (interactive && isClub3(card)) el.classList.add('is-club3');
    if (interactive && selectedIds.has(card.id)) el.classList.add('is-selected');
    el.setAttribute('aria-label', `${SUIT_NAMES[card.suit]} ${RANKS[card.rank]}`);

    const corner = document.createElement('div');
    corner.className = 'p-card-corner';
    const rankEl = document.createElement('span');
    rankEl.className = 'p-card-rank';
    rankEl.textContent = RANKS[card.rank];
    const suitEl = document.createElement('span');
    suitEl.className = 'p-card-suit';
    suitEl.textContent = SUITS[card.suit];
    corner.append(rankEl, suitEl);

    const centerEl = document.createElement('span');
    centerEl.className = 'p-card-center';
    centerEl.textContent = SUITS[card.suit];

    el.append(corner, centerEl);

    if (interactive) {
      el.addEventListener('click', () => toggleCardSelection(card.id));
    }
    return el;
  }

  function render() {
    // Mode buttons & score
    elMode3.classList.toggle('is-active', state.playerCount === 3);
    elMode4.classList.toggle('is-active', state.playerCount === 4);
    elTotalScore.textContent = state.totalScore.toLocaleString('en-US');

    // Sound icons
    elIconSoundOn.hidden = !state.soundEnabled;
    elIconSoundOff.hidden = state.soundEnabled;

    // Opponents
    elOpponentsGrid.className = `opponents-grid mode-${state.playerCount}`;
    elOpponentsGrid.innerHTML = '';
    for (let i = 1; i < state.players.length; i++) {
      const opp = state.players[i];
      const card = document.createElement('div');
      card.className = `opponent-card ${!state.roundOver && state.currentTurn === opp.id ? 'is-turn' : ''}`;

      const top = document.createElement('div');
      top.className = 'opp-top';
      const name = document.createElement('span');
      name.className = 'opp-name';
      name.textContent = opp.name.replace(' (電腦)', '');
      const count = document.createElement('span');
      count.className = `opp-count ${opp.hand.length <= 3 ? 'is-low' : ''}`;
      count.textContent = `${opp.hand.length}張`;
      top.append(name, count);

      const status = document.createElement('div');
      status.className = `opp-status ${opp.isPass ? 'is-pass' : ''}`;
      status.textContent = !state.roundOver && state.currentTurn === opp.id
        ? '思考中…'
        : (opp.status || '等待中');

      card.append(top, status);
      elOpponentsGrid.appendChild(card);
    }

    // Turn banner
    if (state.roundOver) {
      elTurnBanner.textContent = `${state.roundSummary.winnerName} 獲勝！`;
      elTurnBanner.className = 'turn-banner is-your-turn';
    } else if (state.currentTurn === 0) {
      elTurnBanner.textContent = state.mustIncludeClub3
        ? '輪到你！請出含 ♣3 的牌'
        : state.tablePlay
          ? '輪到你出牌（或按 Pass）'
          : '你取得領牌權，請自由出牌';
      elTurnBanner.className = 'turn-banner is-your-turn';
    } else {
      const active = state.players[state.currentTurn];
      elTurnBanner.textContent = `輪到 ${active ? active.name : '電腦'}…`;
      elTurnBanner.className = 'turn-banner';
    }

    // Table cards
    elTableCards.innerHTML = '';
    if (state.tablePlay) {
      for (const c of state.tablePlay.cards) {
        elTableCards.appendChild(createCardElement(c, false));
      }
      elTableHandInfo.textContent = `${state.tablePlay.playerName}：${state.tablePlay.desc}`;
    } else {
      const hint = document.createElement('span');
      hint.className = 'table-empty-hint';
      hint.textContent = state.mustIncludeClub3 ? '首局由 ♣3 先攻' : '新的一輪・請自由領牌';
      elTableCards.appendChild(hint);
      elTableHandInfo.textContent = '';
    }

    renderHandAndControls();

    // Round Over Modal
    if (state.roundOver && state.roundSummary) {
      elRoundTitle.textContent = state.roundSummary.winnerIdx === 0 ? '你贏了這局！' : '本局結束';
      elRoundSubtitle.textContent = `${state.roundSummary.winnerName} 率先出完手牌`;
      elRoundScores.innerHTML = '';
      for (const r of state.roundSummary.rows) {
        const row = document.createElement('div');
        row.className = `score-row ${r.isWinner ? 'is-winner' : ''}`;
        row.innerHTML = `
          <div class="score-row-left">
            <span class="score-row-name">${r.name}</span>
            <span class="score-row-detail">${r.detail}</span>
          </div>
          <span class="score-row-delta ${r.delta >= 0 ? 'is-plus' : 'is-minus'}">
            ${r.delta >= 0 ? `+${r.delta}` : r.delta} 分
          </span>
        `;
        elRoundScores.appendChild(row);
      }
      elModalRound.hidden = false;
    } else {
      elModalRound.hidden = true;
    }
  }

  function renderHandAndControls() {
    const human = state.players[0];
    if (!human) return;

    const hand = sortCards(human.hand, state.sortMode);
    human.hand = hand;

    // Render hand in 1 or 2 large rows
    elPlayerHand.innerHTML = '';
    if (hand.length > 9) {
      const splitIdx = Math.ceil(hand.length / 2);
      const topRow = document.createElement('div');
      topRow.className = `hand-row ${splitIdx >= 8 ? 'is-compact' : ''}`;
      const botRow = document.createElement('div');
      botRow.className = `hand-row ${hand.length - splitIdx >= 8 ? 'is-compact' : ''}`;

      hand.slice(0, splitIdx).forEach((c) => topRow.appendChild(createCardElement(c, true)));
      hand.slice(splitIdx).forEach((c) => botRow.appendChild(createCardElement(c, true)));
      elPlayerHand.append(topRow, botRow);
    } else {
      const singleRow = document.createElement('div');
      singleRow.className = 'hand-row is-single';
      hand.forEach((c) => singleRow.appendChild(createCardElement(c, true)));
      elPlayerHand.appendChild(singleRow);
    }

    // Evaluate selection
    const selected = getSelectedCards();
    const isMyTurn = !state.roundOver && state.currentTurn === 0;
    let canPlayNow = false;

    if (selected.length === 0) {
      elSelectionBadge.textContent = isMyTurn ? '請點選要出的牌' : '等待其他玩家…';
      elSelectionBadge.className = 'selection-badge';
    } else {
      const evalHand = evaluateHand(selected);
      if (!evalHand) {
        elSelectionBadge.textContent = `已選 ${selected.length} 張：非合法牌型`;
        elSelectionBadge.className = 'selection-badge is-invalid';
      } else if (state.mustIncludeClub3 && !evalHand.cards.some(isClub3)) {
        elSelectionBadge.textContent = `${evalHand.desc}（第一手須含 ♣3）`;
        elSelectionBadge.className = 'selection-badge is-invalid';
      } else if (!canBeat(evalHand, state.tablePlay)) {
        elSelectionBadge.textContent = `${evalHand.desc}（壓不過桌面牌）`;
        elSelectionBadge.className = 'selection-badge is-invalid';
      } else {
        elSelectionBadge.textContent = `可出牌：${evalHand.desc}`;
        elSelectionBadge.className = 'selection-badge is-valid';
        canPlayNow = isMyTurn;
      }
    }

    const selectedEval = selected.length > 0 ? evaluateHand(selected) : null;
    if (elQuickTypeBar) {
      elQuickTypeBar.querySelectorAll('.qtype-btn').forEach((btn) => {
        const type = btn.dataset.type;
        const hasAny = getQuickTypeCandidates(hand, type).length > 0;
        btn.disabled = state.roundOver || !hasAny;
        const isCurrent = selectedEval && (
          selectedEval.type === type ||
          (type === 'STRAIGHT' && selectedEval.type === 'STRAIGHT_FLUSH')
        );
        btn.classList.toggle('is-active', Boolean(isCurrent));
      });
    }

    const historyLen = Array.isArray(state.playHistory) ? state.playHistory.length : 0;
    elBtnHistory.textContent = `牌序 (${historyLen})`;
    elBtnSort.textContent = state.sortMode === 'rank' ? '理牌：點數' : '理牌：花色';
    elBtnPass.disabled = !isMyTurn || !state.tablePlay;
    elBtnHint.disabled = !isMyTurn;
    elBtnClear.disabled = selected.length === 0;
    elBtnPlay.disabled = !canPlayNow;
  }

  function renderHistoryModal() {
    const history = Array.isArray(state.playHistory) ? state.playHistory : [];
    const totalCardsPlayed = history.reduce((sum, item) => sum + item.cards.length, 0);
    const totalDeck = state.playerCount === 3 ? 51 : 52;
    elHistorySummary.textContent = `共 ${history.length} 手・已出 ${totalCardsPlayed} 張 / 剩餘未出 ${totalDeck - totalCardsPlayed} 張`;

    elHistoryList.innerHTML = '';
    if (history.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'history-empty';
      empty.textContent = '本場尚未有人出牌';
      elHistoryList.appendChild(empty);
      return;
    }

    history.forEach((item, idx) => {
      if (idx > 0 && item.isNewLead) {
        const div = document.createElement('div');
        div.className = 'history-lead-divider';
        div.innerHTML = '<span>新一輪領牌</span>';
        elHistoryList.appendChild(div);
      }

      const row = document.createElement('div');
      row.className = `history-item ${item.playerIdx === 0 ? 'is-me' : ''}`;

      const meta = document.createElement('div');
      meta.className = 'history-meta';
      meta.innerHTML = `
        <div class="history-who"><span class="history-step">#${item.step}</span>${item.playerName}</div>
        <div class="history-desc">${item.desc}</div>
      `;

      const cardsWrap = document.createElement('div');
      cardsWrap.className = 'history-cards';
      for (const c of item.cards) {
        const mc = document.createElement('span');
        mc.className = `mini-card ${c.isRed ? 'is-red' : 'is-black'}`;
        mc.textContent = `${SUITS[c.suit]}${RANKS[c.rank]}`;
        cardsWrap.appendChild(mc);
      }

      row.append(meta, cardsWrap);
      elHistoryList.appendChild(row);
    });

    requestAnimationFrame(() => {
      elHistoryList.scrollTop = elHistoryList.scrollHeight;
    });
  }

  // Event Listeners
  elMode3.addEventListener('click', () => {
    if (state.playerCount === 3) return;
    startNewRound(3);
  });

  elMode4.addEventListener('click', () => {
    if (state.playerCount === 4) return;
    startNewRound(4);
  });

  elBtnSort.addEventListener('click', () => {
    state.sortMode = state.sortMode === 'rank' ? 'suit' : 'rank';
    sfxSelect();
    saveState();
    renderHandAndControls();
  });

  if (elQuickTypeBar) {
    elQuickTypeBar.addEventListener('click', (e) => {
      const btn = e.target.closest('.qtype-btn');
      if (!btn || btn.disabled) return;
      handleQuickType(btn.dataset.type);
    });
  }

  elBtnPass.addEventListener('click', handleHumanPass);
  elBtnHint.addEventListener('click', handleHint);
  elBtnClear.addEventListener('click', () => {
    selectedIds.clear();
    lastQuickType = null;
    quickTypeIndex = 0;
    sfxSelect();
    renderHandAndControls();
  });
  elBtnPlay.addEventListener('click', handleHumanPlay);

  elBtnRestart.addEventListener('click', () => startNewRound(state.playerCount));
  elBtnNextRound.addEventListener('click', () => startNewRound(state.playerCount));

  elBtnSound.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    saveState();
    render();
  });

  elBtnHelp.addEventListener('click', () => { elModalHelp.hidden = false; });
  elBtnCloseHelp.addEventListener('click', () => { elModalHelp.hidden = true; });
  elModalHelp.addEventListener('click', (e) => {
    if (e.target === elModalHelp) elModalHelp.hidden = true;
  });

  elBtnHistory.addEventListener('click', () => {
    renderHistoryModal();
    elModalHistory.hidden = false;
  });
  elBtnCloseHistory.addEventListener('click', () => { elModalHistory.hidden = true; });
  elModalHistory.addEventListener('click', (e) => {
    if (e.target === elModalHistory) elModalHistory.hidden = true;
  });

  // Init
  if (loadState()) {
    render();
    scheduleAITurnIfNeeded();
  } else {
    startNewRound(4);
  }
})();
