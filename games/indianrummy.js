// games/indianrummy.js
// Indian Rummy (13-card Paplu) — 2 to 10 players, 1/2/3 decks, Wild Joker + Printed Jokers

const SUITS = ['s', 'h', 'c', 'd'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

exports.name = 'indianrummy';
exports.maxPlayers = 10;
exports.minPlayers = 2;

function deckCountForPlayers(playerCount) {
  if (playerCount <= 2) return 1;
  if (playerCount <= 6) return 2;
  return 3;
}

function createDeck(numDecks) {
  const deck = [];
  for (let d = 0; d < numDecks; d++) {
    for (const s of SUITS) {
      for (const r of RANKS) {
        deck.push({ id: `d${d}-${s}-${r}`, suit: s, rank: r });
      }
    }
    deck.push({ id: `d${d}-PJ-0`, suit: 'joker', rank: 'BJ' });
    deck.push({ id: `d${d}-PJ-1`, suit: 'joker', rank: 'SJ' });
  }
  return deck;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function rankValLow(rank) {
  return RANKS.indexOf(rank) + 1; // A=1 .. K=13
}

function rankValHigh(rank) {
  if (rank === 'A') return 14;
  return RANKS.indexOf(rank) + 1; // 2=2 .. K=13, A=14
}

function isWild(card, wildRank) {
  if (!card) return false;
  return card.suit === 'joker' || card.rank === wildRank;
}

function cardPoints(card, wildRank) {
  if (!card || isWild(card, wildRank)) return 0;
  if (card.rank === 'A' || card.rank === 'K' || card.rank === 'Q' || card.rank === 'J' || card.rank === '10') {
    return 10;
  }
  return parseInt(card.rank, 10) || 0;
}

function isConsecutiveValues(vals) {
  const sorted = vals.slice().sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] !== sorted[i - 1] + 1) return false;
  }
  return true;
}

function isPureSequence(cards) {
  if (!Array.isArray(cards) || cards.length < 3 || cards.length > 13) return false;
  const suit = cards[0].suit;
  if (suit === 'joker') return false;
  for (const c of cards) {
    if (c.suit !== suit) return false;
  }
  const lowVals = cards.map(c => rankValLow(c.rank));
  if (isConsecutiveValues(lowVals)) return true;
  const highVals = cards.map(c => rankValHigh(c.rank));
  return isConsecutiveValues(highVals);
}

function canFormSequenceWithWilds(nonWildRanks, totalLen, useHighAce) {
  const vals = nonWildRanks.map(r => (useHighAce ? rankValHigh(r) : rankValLow(r)));
  const unique = new Set(vals);
  if (unique.size !== vals.length) return false; // duplicate rank in sequence
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = maxV - minV + 1;
  if (span > totalLen) return false;
  const minBound = useHighAce ? 2 : 1;
  const maxBound = useHighAce ? 14 : 13;
  // Check if a window of length totalLen covering [minV, maxV] fits within [minBound, maxBound]
  const earliestStart = Math.max(minBound, maxV - totalLen + 1);
  const latestStart = Math.min(minV, maxBound - totalLen + 1);
  return earliestStart <= latestStart;
}

function isImpureSequence(cards, wildRank) {
  if (!Array.isArray(cards) || cards.length < 3 || cards.length > 13) return false;
  if (isPureSequence(cards)) return false; // classified as pure
  const nonWilds = cards.filter(c => !isWild(c, wildRank));
  if (nonWilds.length === 0) return true;
  const suit = nonWilds[0].suit;
  for (const c of nonWilds) {
    if (c.suit !== suit) return false;
  }
  const ranks = nonWilds.map(c => c.rank);
  return canFormSequenceWithWilds(ranks, cards.length, false) ||
         canFormSequenceWithWilds(ranks, cards.length, true);
}

function isSet(cards, wildRank) {
  if (!Array.isArray(cards) || cards.length < 3 || cards.length > 4) return false;
  const nonWilds = cards.filter(c => !isWild(c, wildRank));
  if (nonWilds.length === 0) return true;
  const rank = nonWilds[0].rank;
  const suits = new Set();
  for (const c of nonWilds) {
    if (c.rank !== rank) return false;
    if (suits.has(c.suit)) return false; // duplicate suit not allowed in a set
    suits.add(c.suit);
  }
  return true;
}

function classifyMeld(cards, wildRank) {
  if (isPureSequence(cards)) return 'pure';
  if (isImpureSequence(cards, wildRank)) return 'impure';
  if (isSet(cards, wildRank)) return 'set';
  return 'invalid';
}

function validateDeclarationGroups(groups, wildRank) {
  if (!Array.isArray(groups) || groups.length === 0) {
    return { valid: false, reason: 'No meld groups provided.' };
  }
  let totalCards = 0;
  let pureCount = 0;
  let seqCount = 0;
  for (const g of groups) {
    if (!Array.isArray(g) || g.length < 3) {
      return { valid: false, reason: 'Every group must have at least 3 cards.' };
    }
    const kind = classifyMeld(g, wildRank);
    if (kind === 'invalid') {
      return { valid: false, reason: 'One or more groups are not valid sequences or sets.' };
    }
    if (kind === 'pure') {
      pureCount++;
      seqCount++;
    } else if (kind === 'impure') {
      seqCount++;
    }
    totalCards += g.length;
  }
  if (totalCards !== 13) {
    return { valid: false, reason: 'All 13 cards must be included in valid groups.' };
  }
  if (pureCount < 1) {
    return { valid: false, reason: 'Need at least 1 Pure Sequence (no jokers).' };
  }
  if (seqCount < 2) {
    return { valid: false, reason: 'Need at least 2 Sequences (including 1 Pure Sequence).' };
  }
  return { valid: true };
}

// Generate all valid candidate melds from a hand (up to 14 cards) for optimal solver / auto-group
function generateCandidateMelds(hand, wildRank) {
  const n = hand.length;
  const candidates = [];
  const seenMasks = new Set();

  function addCandidate(indices, kind) {
    let mask = 0;
    let pts = 0;
    for (const idx of indices) {
      mask |= (1 << idx);
      pts += cardPoints(hand[idx], wildRank);
    }
    const key = mask + ':' + kind;
    if (seenMasks.has(key)) return;
    seenMasks.add(key);
    candidates.push({ mask, indices, kind, pts });
  }

  const wildIndices = [];
  const bySuit = { s: [], h: [], c: [], d: [] };
  const byRank = {};

  for (let i = 0; i < n; i++) {
    const c = hand[i];
    if (isWild(c, wildRank)) {
      wildIndices.push(i);
    }
    if (c.suit !== 'joker') {
      bySuit[c.suit].push(i);
      if (!byRank[c.rank]) byRank[c.rank] = [];
      byRank[c.rank].push(i);
    }
  }

  function expandChoices(lists) {
    let res = [[]];
    for (const list of lists) {
      const next = [];
      for (const prefix of res) {
        for (const item of list) {
          next.push(prefix.concat([item]));
        }
      }
      res = next;
    }
    return res;
  }

  // 1. Pure sequences (all cards of same suit, including natural wild-rank cards)
  for (const s of SUITS) {
    const idxs = bySuit[s];
    if (idxs.length < 3) continue;
    for (const useHigh of [false, true]) {
      const rankMap = new Map();
      for (const idx of idxs) {
        const v = useHigh ? rankValHigh(hand[idx].rank) : rankValLow(hand[idx].rank);
        if (!rankMap.has(v)) rankMap.set(v, []);
        rankMap.get(v).push(idx);
      }
      const vals = Array.from(rankMap.keys()).sort((a, b) => a - b);
      for (let i = 0; i < vals.length; i++) {
        const runLists = [rankMap.get(vals[i])];
        for (let j = i + 1; j < vals.length; j++) {
          if (vals[j] === vals[j - 1] + 1) {
            runLists.push(rankMap.get(vals[j]));
            if (runLists.length >= 3) {
              for (const seq of expandChoices(runLists)) {
                addCandidate(seq, 'pure');
              }
            }
          } else {
            break;
          }
        }
      }
    }
  }

  function wildCombos(k) {
    const pool = wildIndices.slice(0, 6);
    const res = [];
    function rec(start, cur) {
      if (cur.length === k) { res.push(cur.slice()); return; }
      for (let i = start; i < pool.length; i++) {
        cur.push(pool[i]);
        rec(i + 1, cur);
        cur.pop();
      }
    }
    if (k > 0 && k <= pool.length) rec(0, []);
    return res;
  }

  // 2. Impure sequences (using non-wild cards of a suit + 1..3 wilds)
  if (wildIndices.length > 0) {
    for (const s of SUITS) {
      const nonWilds = bySuit[s].filter(idx => !isWild(hand[idx], wildRank));
      if (nonWilds.length === 0) continue;
      for (const useHigh of [false, true]) {
        const rankMap = new Map();
        for (const idx of nonWilds) {
          const v = useHigh ? rankValHigh(hand[idx].rank) : rankValLow(hand[idx].rank);
          if (!rankMap.has(v)) rankMap.set(v, []);
          rankMap.get(v).push(idx);
        }
        const uniqueVals = Array.from(rankMap.keys());
        // Enumerate non-empty subsets of uniqueVals of size 1..5 that can form a seq of len 3..6
        const m = uniqueVals.length;
        for (let sub = 1; sub < (1 << m); sub++) {
          const chosenLists = [];
          const vals = [];
          for (let b = 0; b < m; b++) {
            if (sub & (1 << b)) {
              const v = uniqueVals[b];
              chosenLists.push(rankMap.get(v));
              vals.push(v);
            }
          }
          if (chosenLists.length > 5) continue;
          const minV = Math.min(...vals);
          const maxV = Math.max(...vals);
          const span = maxV - minV + 1;
          if (span > 6) continue;
          const gaps = span - chosenLists.length;
          for (let extraWilds = 0; extraWilds <= Math.min(2, wildIndices.length - gaps); extraWilds++) {
            const needWilds = gaps + extraWilds;
            if (needWilds <= 0 || needWilds > wildIndices.length) continue;
            const totalLen = chosenLists.length + needWilds;
            if (totalLen < 3 || totalLen > 6) continue;
            const minBound = useHigh ? 2 : 1;
            const maxBound = useHigh ? 14 : 13;
            if (maxV - totalLen + 1 > minV || minV + totalLen - 1 > maxBound && maxV - totalLen + 1 < minBound) continue;
            const earliestStart = Math.max(minBound, maxV - totalLen + 1);
            const latestStart = Math.min(minV, maxBound - totalLen + 1);
            if (earliestStart <= latestStart) {
              for (const chosen of expandChoices(chosenLists)) {
                for (const wc of wildCombos(needWilds)) {
                  addCandidate(chosen.concat(wc), 'impure');
                }
              }
            }
          }
        }
      }
    }
  }

  // 3. Sets (3 or 4 cards of same rank, distinct suits, + optional wilds)
  for (const r of RANKS) {
    if (r === wildRank) continue;
    const idxs = byRank[r] || [];
    const bySuitList = {};
    for (const idx of idxs) {
      const s = hand[idx].suit;
      if (!bySuitList[s]) bySuitList[s] = [];
      bySuitList[s].push(idx);
    }
    const suitLists = Object.values(bySuitList);
    const m = suitLists.length;
    for (let sub = 1; sub < (1 << m); sub++) {
      const chosenSuitLists = [];
      for (let b = 0; b < m; b++) {
        if (sub & (1 << b)) chosenSuitLists.push(suitLists[b]);
      }
      for (const chosen of expandChoices(chosenSuitLists)) {
        if (chosen.length >= 3 && chosen.length <= 4) {
          addCandidate(chosen, 'set');
        }
        for (let w = 1; w <= wildIndices.length; w++) {
          const total = chosen.length + w;
          if (total >= 3 && total <= 4) {
            for (const wc of wildCombos(w)) {
              addCandidate(chosen.concat(wc), 'set');
            }
          }
        }
      }
    }
  }

  // Sort candidates: pure first, then impure, then higher points saved
  candidates.sort((a, b) => {
    const order = { pure: 0, impure: 1, set: 2 };
    if (order[a.kind] !== order[b.kind]) return order[a.kind] - order[b.kind];
    return b.pts - a.pts;
  });

  return candidates;
}

// Finds best partition of hand into melds + deadwood.
// Returns { validDeclare, deadwood, groups, ungrouped }
function findBestMelds(hand, wildRank) {
  const n = hand.length;
  const totalPoints = hand.reduce((acc, c) => acc + cardPoints(c, wildRank), 0);
  const candidates = generateCandidateMelds(hand, wildRank);

  let bestValid = null;
  let bestScore = {
    validDeclare: false,
    hasPure: false,
    deadwood: totalPoints,
    chosen: [],
    usedMask: 0,
  };

  function evaluate(chosen, usedMask) {
    let pureCount = 0;
    let seqCount = 0;
    let savedPts = 0;
    let meldedCount = 0;
    for (const c of chosen) {
      if (c.kind === 'pure') { pureCount++; seqCount++; }
      else if (c.kind === 'impure') { seqCount++; }
      savedPts += c.pts;
      meldedCount += c.indices.length;
    }
    const hasPure = pureCount >= 1;
    const validDeclare = (n === 13 && meldedCount === 13 && pureCount >= 1 && seqCount >= 2);
    const deadwood = hasPure ? Math.min(80, totalPoints - savedPts) : Math.min(80, totalPoints);

    if (validDeclare && !bestScore.validDeclare) {
      bestValid = { validDeclare: true, hasPure, deadwood: 0, chosen: chosen.slice(), usedMask };
      bestScore = bestValid;
      return;
    }
    if (bestScore.validDeclare) return;

    // Prefer hasPure, then lower deadwood, then more sequences
    const better =
      (hasPure && !bestScore.hasPure) ||
      (hasPure === bestScore.hasPure && deadwood < bestScore.deadwood) ||
      (hasPure === bestScore.hasPure && deadwood === bestScore.deadwood && seqCount > 0 && chosen.length > bestScore.chosen.length);

    if (better) {
      bestScore = { validDeclare: false, hasPure, deadwood, chosen: chosen.slice(), usedMask };
    }
  }

  function dfs(startIdx, usedMask, chosen) {
    if (bestValid) return;
    evaluate(chosen, usedMask);
    for (let i = startIdx; i < candidates.length; i++) {
      const cand = candidates[i];
      if ((usedMask & cand.mask) !== 0) continue;
      chosen.push(cand);
      dfs(i + 1, usedMask | cand.mask, chosen);
      chosen.pop();
      if (bestValid) return;
    }
  }

  dfs(0, 0, []);

  const groups = bestScore.chosen.map(c => c.indices.map(idx => hand[idx]));
  const ungrouped = [];
  for (let i = 0; i < n; i++) {
    if ((bestScore.usedMask & (1 << i)) === 0) {
      ungrouped.push(hand[i]);
    }
  }

  return {
    validDeclare: bestScore.validDeclare,
    hasPure: bestScore.hasPure,
    deadwood: bestScore.deadwood,
    groups,
    ungrouped,
  };
}

exports.createState = () => ({
  deck: [],
  discard: [],
  hands: [],
  wildCard: null,
  wildRank: 'A',
  currentPlayer: 0,
  phase: 'draw', // 'draw' | 'discard' | 'arrange' | 'over'
  winner: null,
  declarer: null,
  dropped: [],
  wrongShow: [],
  submitted: [],
  submittedMelds: null,
  arrangeDeadline: 0,
  turnCounts: [],
  scores: [],
  cumulativeScore: [],
  roundHistory: [],
  roundNumber: 1,
  winningGroups: null,
  finishCard: null,
  playerMelds: null,
  lastDrawnFromDiscardId: null,
  lastDrawnCardId: null,
  turnDeadline: 0,
  turnDuration: 45,
  lastAction: null,
  numDecks: 1,
});

function getTurnSeconds(state) {
  const v = state && state._options ? state._options.turnTimer : undefined;
  if (v === undefined || v === null || v === '') return 45;
  const n = Number(v);
  return [0, 30, 45, 60, 90].includes(n) ? n : 45;
}

function refreshTurnDeadline(state) {
  if (!state || state.winner !== null || state.phase === 'over') {
    state.turnDeadline = 0;
    state.turnDuration = 0;
    return;
  }
  const sec = getTurnSeconds(state);
  state.turnDuration = sec;
  state.turnDeadline = sec > 0 ? Date.now() + sec * 1000 : 0;
}

function initGame(state, playerCount) {
  const count = Math.max(2, Math.min(10, playerCount || 2));
  const numDecks = deckCountForPlayers(count);
  const deck = shuffle(createDeck(numDecks));

  state.numDecks = numDecks;
  state.hands = [];
  for (let i = 0; i < count; i++) {
    state.hands.push(deck.splice(0, 13));
  }

  const wildCard = deck.pop();
  state.wildCard = wildCard;
  state.wildRank = wildCard.suit === 'joker' ? 'A' : wildCard.rank;

  state.discard = [deck.pop()];
  state.deck = deck;
  state.phase = 'draw';
  state.winner = null;
  state.declarer = null;
  state.dropped = Array(count).fill(false);
  state.wrongShow = Array(count).fill(false);
  state.submitted = Array(count).fill(false);
  state.submittedMelds = null;
  state.arrangeDeadline = 0;
  state.turnCounts = Array(count).fill(0);
  state.consecutiveTimeouts = Array(count).fill(0);
  if (!Array.isArray(state.timeoutRounds) || state.timeoutRounds.length !== count) {
    state.timeoutRounds = Array(count).fill(0);
  }
  state.handToBotPlayer = null;
  state.scores = Array(count).fill(0);
  if (!Array.isArray(state.cumulativeScore) || state.cumulativeScore.length !== count) {
    state.cumulativeScore = Array(count).fill(0);
  }
  if (!Array.isArray(state.roundHistory)) {
    state.roundHistory = [];
  }
  if (!state.roundNumber || state.roundNumber < 1) {
    state.roundNumber = 1;
  }
  state.currentPlayer = (state.roundNumber - 1) % count;
  state.winningGroups = null;
  state.finishCard = null;
  state.playerMelds = null;
  state.lastDrawnFromDiscardId = null;
  state.lastDrawnCardId = null;
  state.lastAction = null;
  refreshTurnDeadline(state);
}
exports.initGame = initGame;

function nextActivePlayer(state, fromIdx) {
  const n = state.hands.length;
  for (let step = 1; step <= n; step++) {
    const idx = (fromIdx + step) % n;
    if (!state.dropped[idx]) return idx;
  }
  return fromIdx;
}

function activePlayerIndices(state) {
  const res = [];
  for (let i = 0; i < state.hands.length; i++) {
    if (!state.dropped[i]) res.push(i);
  }
  return res;
}

function scoreSubmittedGroups(rawGroups, hand, wildRank) {
  if (!Array.isArray(rawGroups) || rawGroups.length === 0) return null;
  const byId = new Map(hand.map(c => [c.id, c]));
  const used = new Set();
  const validGroups = [];
  const ungrouped = [];
  let pureCount = 0;

  for (const g of rawGroups) {
    if (!Array.isArray(g)) return null;
    const resolved = [];
    for (const id of g) {
      const card = byId.get(id);
      if (!card || used.has(id)) return null;
      used.add(id);
      resolved.push(card);
    }
    if (resolved.length === 0) continue;
    const kind = classifyMeld(resolved, wildRank);
    if (kind === 'pure') {
      pureCount++;
      validGroups.push(resolved);
    } else if (kind === 'impure' || kind === 'set') {
      validGroups.push(resolved);
    } else {
      for (const c of resolved) ungrouped.push(c);
    }
  }
  for (const c of hand) {
    if (!used.has(c.id)) ungrouped.push(c);
  }

  let deadwood = 0;
  if (pureCount === 0) {
    for (const c of hand) deadwood += cardPoints(c, wildRank);
    return {
      groups: validGroups,
      ungrouped,
      deadwood: Math.min(80, deadwood),
    };
  }
  for (const c of ungrouped) deadwood += cardPoints(c, wildRank);
  return {
    groups: validGroups,
    ungrouped,
    deadwood: Math.min(80, deadwood),
  };
}

function finalizeScores(state, winnerIdx) {
  const n = state.hands.length;
  const scores = Array(n).fill(0);
  const melds = Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (i === winnerIdx) {
      scores[i] = 0;
      melds[i] = { groups: state.winningGroups || [], ungrouped: [], deadwood: 0 };
    } else if (state.dropped[i]) {
      const isWrong = !!(state.wrongShow && state.wrongShow[i]);
      scores[i] = state.scores[i] || (isWrong ? 80 : 20);
      const res = findBestMelds(state.hands[i], state.wildRank);
      melds[i] = { dropped: true, wrongShow: isWrong, groups: res.groups, ungrouped: res.ungrouped, deadwood: scores[i] };
    } else if (state.submittedMelds && state.submittedMelds[i]) {
      const sm = state.submittedMelds[i];
      scores[i] = sm.deadwood;
      melds[i] = { groups: sm.groups, ungrouped: sm.ungrouped, deadwood: sm.deadwood };
    } else {
      const res = findBestMelds(state.hands[i], state.wildRank);
      scores[i] = res.deadwood;
      melds[i] = { groups: res.groups, ungrouped: res.ungrouped, deadwood: res.deadwood };
    }
  }
  state.scores = scores;
  state.playerMelds = melds;
  if (!Array.isArray(state.cumulativeScore) || state.cumulativeScore.length !== n) {
    state.cumulativeScore = Array(n).fill(0);
  }
  for (let i = 0; i < n; i++) {
    state.cumulativeScore[i] = (state.cumulativeScore[i] || 0) + scores[i];
  }
  if (!Array.isArray(state.roundHistory)) state.roundHistory = [];
  state.roundHistory.push({
    round: state.roundNumber || (state.roundHistory.length + 1),
    winner: winnerIdx,
    scores: scores.slice(),
    dropped: state.dropped.slice(),
    wrongShow: Array.isArray(state.wrongShow) ? state.wrongShow.slice() : Array(n).fill(false),
  });
  state.turnDeadline = 0;
  state.arrangeDeadline = 0;
}

function reshuffleDiscardIfNeeded(state) {
  if (state.deck.length > 0) return true;
  if (state.discard.length <= 1) return false;
  const top = state.discard.pop();
  state.deck = shuffle(state.discard);
  state.discard = [top];
  return state.deck.length > 0;
}

exports.handleMove = (move, state, playerIndex) => {
  if (state.winner !== null || state.phase === 'over') return 'Game is already over';
  if (state.dropped[playerIndex]) return 'You have already dropped';
  if (!move || typeof move !== 'object') return 'Invalid move';

  const hand = state.hands[playerIndex];

  if (move.action === 'submit_melds') {
    if (state.phase !== 'arrange') return 'Not in arranging phase';
    if (state.submitted && state.submitted[playerIndex]) return 'Already submitted';
    const best = findBestMelds(hand, state.wildRank);
    const custom = scoreSubmittedGroups(move.groups, hand, state.wildRank);
    const chosen = custom || best;
    if (!Array.isArray(state.submitted)) state.submitted = Array(state.hands.length).fill(false);
    if (!Array.isArray(state.submittedMelds)) state.submittedMelds = Array(state.hands.length).fill(null);
    state.submitted[playerIndex] = true;
    state.submittedMelds[playerIndex] = { groups: chosen.groups, ungrouped: chosen.ungrouped, deadwood: chosen.deadwood };

    const allSubmitted = activePlayerIndices(state).every(i => state.submitted[i]);
    if (allSubmitted) {
      state.winner = state.declarer;
      state.phase = 'over';
      finalizeScores(state, state.declarer);
    }
    return null;
  }

  if (playerIndex !== state.currentPlayer) return 'Not your turn';
  if (Array.isArray(state.consecutiveTimeouts)) state.consecutiveTimeouts[playerIndex] = 0;

  if (move.action === 'draw_deck') {
    if (state.phase !== 'draw') return 'You must discard or declare now';
    if (!reshuffleDiscardIfNeeded(state)) {
      // Stalemate: no cards left to draw — lowest deadwood wins
      const active = activePlayerIndices(state);
      let bestP = active[0];
      let bestPts = Infinity;
      for (const p of active) {
        const pts = findBestMelds(state.hands[p], state.wildRank).deadwood;
        if (pts < bestPts) { bestPts = pts; bestP = p; }
      }
      state.winner = bestP;
      state.phase = 'over';
      finalizeScores(state, bestP);
      return null;
    }
    const card = state.deck.pop();
    hand.push(card);
    state.phase = 'discard';
    state.lastDrawnFromDiscardId = null;
    state.lastDrawnCardId = card.id;
    state.lastAction = { player: playerIndex, type: 'draw_deck' };
    return null;
  }

  if (move.action === 'draw_discard') {
    if (state.phase !== 'draw') return 'You must discard or declare now';
    if (state.discard.length === 0) return 'Discard pile is empty';
    const card = state.discard.pop();
    hand.push(card);
    state.phase = 'discard';
    state.lastDrawnFromDiscardId = card.id;
    state.lastDrawnCardId = card.id;
    state.lastAction = { player: playerIndex, type: 'draw_discard', card };
    return null;
  }

  if (move.action === 'discard') {
    if (state.phase !== 'discard') return 'Draw a card first';
    const idx = hand.findIndex(c => c.id === move.cardId);
    if (idx === -1) return 'Card not in your hand';
    if (move.cardId === state.lastDrawnFromDiscardId && hand.length > 1) {
      return 'Cannot discard the exact card you just picked from the open discard pile';
    }
    const [card] = hand.splice(idx, 1);
    state.discard.push(card);
    state.turnCounts[playerIndex] = (state.turnCounts[playerIndex] || 0) + 1;
    state.lastDrawnFromDiscardId = null;
    state.lastDrawnCardId = null;
    state.lastAction = { player: playerIndex, type: 'discard', card };
    state.currentPlayer = nextActivePlayer(state, playerIndex);
    state.phase = 'draw';
    refreshTurnDeadline(state);
    return null;
  }

  if (move.action === 'declare') {
    if (state.phase !== 'discard') return 'Draw a card before declaring';
    if (hand.length !== 14) return 'Must hold 14 cards to discard 1 and declare';
    const finishIdx = hand.findIndex(c => c.id === move.discardCardId);
    if (finishIdx === -1) return 'Finish card not in your hand';

    const remaining = hand.filter((_, i) => i !== finishIdx);
    let groupsToCheck = null;
    let isValidDeclare = false;

    if (Array.isArray(move.groups) && move.groups.length > 0) {
      const byId = new Map(remaining.map(c => [c.id, c]));
      const used = new Set();
      groupsToCheck = [];
      let formatOk = true;
      for (const g of move.groups) {
        if (!Array.isArray(g)) { formatOk = false; break; }
        const resolved = [];
        for (const id of g) {
          const card = byId.get(id);
          if (!card || used.has(id)) { formatOk = false; break; }
          used.add(id);
          resolved.push(card);
        }
        if (!formatOk) break;
        groupsToCheck.push(resolved);
      }
      if (formatOk && used.size === 13) {
        isValidDeclare = validateDeclarationGroups(groupsToCheck, state.wildRank).valid;
      }
    } else {
      const best = findBestMelds(remaining, state.wildRank);
      if (best.validDeclare) {
        isValidDeclare = true;
        groupsToCheck = best.groups;
      }
    }

    if (!isValidDeclare) {
      // Wrong declare: 80-point penalty, remove player from round, continue for others
      if (!Array.isArray(state.wrongShow)) state.wrongShow = Array(state.hands.length).fill(false);
      state.dropped[playerIndex] = true;
      state.wrongShow[playerIndex] = true;
      state.scores[playerIndex] = 80;
      state.lastDrawnFromDiscardId = null;
      state.lastDrawnCardId = null;
      state.lastAction = { player: playerIndex, type: 'wrong_show', penalty: 80 };

      const active = activePlayerIndices(state);
      if (active.length === 1) {
        state.winner = active[0];
        state.phase = 'over';
        finalizeScores(state, active[0]);
        return null;
      }
      state.currentPlayer = nextActivePlayer(state, playerIndex);
      state.phase = 'draw';
      refreshTurnDeadline(state);
      return null;
    }

    const [finishCard] = hand.splice(finishIdx, 1);
    state.finishCard = finishCard;
    state.winningGroups = groupsToCheck;
    state.declarer = playerIndex;
    state.submitted = state.hands.map((_, i) => i === playerIndex || !!state.dropped[i]);
    state.submittedMelds = Array(state.hands.length).fill(null);
    state.submittedMelds[playerIndex] = { groups: groupsToCheck, ungrouped: [], deadwood: 0 };

    const pendingOthers = activePlayerIndices(state).some(i => !state.submitted[i]);
    if (pendingOthers) {
      state.phase = 'arrange';
      state.arrangeDeadline = Date.now() + 45000;
      state.turnDeadline = state.arrangeDeadline;
      state.turnDuration = 45;
      state.lastAction = { player: playerIndex, type: 'declare_pending', card: finishCard };
      return null;
    }

    state.winner = playerIndex;
    state.phase = 'over';
    state.lastAction = { player: playerIndex, type: 'declare', card: finishCard };
    finalizeScores(state, playerIndex);
    return null;
  }

  if (move.action === 'drop') {
    if (state.phase !== 'draw') return 'You can only drop at the start of your turn before drawing';
    const tc = state.turnCounts[playerIndex] || 0;
    const penalty = tc === 0 ? 20 : (tc === 1 ? 40 : 80);
    state.dropped[playerIndex] = true;
    state.scores[playerIndex] = penalty;
    state.lastAction = { player: playerIndex, type: 'drop', penalty };

    const active = activePlayerIndices(state);
    if (active.length === 1) {
      state.winner = active[0];
      state.phase = 'over';
      finalizeScores(state, active[0]);
      return null;
    }
    state.currentPlayer = nextActivePlayer(state, playerIndex);
    state.phase = 'draw';
    state.lastDrawnCardId = null;
    refreshTurnDeadline(state);
    return null;
  }

  return 'Unknown action';
};

exports.getPendingActors = (state) => {
  if (!state || state.winner !== null || state.phase === 'over') return [];
  if (state.phase === 'arrange') {
    const res = [];
    for (let i = 0; i < state.hands.length; i++) {
      if (!state.dropped[i] && !(state.submitted && state.submitted[i])) res.push(i);
    }
    return res;
  }
  return [state.currentPlayer];
};

exports.getPhaseDeadline = (state) => {
  if (!state || state.winner !== null || state.phase === 'over') return 0;
  if (state.phase === 'arrange') return state.arrangeDeadline || 0;
  return state.turnDeadline || 0;
};

exports.onTimeout = (state) => {
  if (!state || state.winner !== null || state.phase === 'over') return;
  if (state.phase === 'arrange') {
    if (!Array.isArray(state.submitted)) state.submitted = Array(state.hands.length).fill(false);
    if (!Array.isArray(state.submittedMelds)) state.submittedMelds = Array(state.hands.length).fill(null);
    for (let i = 0; i < state.hands.length; i++) {
      if (!state.dropped[i] && !state.submitted[i]) {
        const best = findBestMelds(state.hands[i], state.wildRank);
        state.submitted[i] = true;
        state.submittedMelds[i] = { groups: best.groups, ungrouped: best.ungrouped, deadwood: best.deadwood };
      }
    }
    state.winner = state.declarer;
    state.phase = 'over';
    finalizeScores(state, state.declarer);
    return;
  }
  const p = state.currentPlayer;
  const hand = state.hands && state.hands[p];
  if (!hand) return;

  if (state.phase === 'draw') {
    if (!reshuffleDiscardIfNeeded(state)) {
      const active = activePlayerIndices(state);
      let bestP = active[0];
      let bestPts = Infinity;
      for (const ap of active) {
        const pts = findBestMelds(state.hands[ap], state.wildRank).deadwood;
        if (pts < bestPts) { bestPts = pts; bestP = ap; }
      }
      state.winner = bestP;
      state.phase = 'over';
      finalizeScores(state, bestP);
      return;
    }
    const card = state.deck.pop();
    state.discard.push(card);
    state.turnCounts[p] = (state.turnCounts[p] || 0) + 1;
    state.lastDrawnFromDiscardId = null;
    state.lastDrawnCardId = null;
    state.lastAction = { player: p, type: 'timeout_auto', card };
  } else if (state.phase === 'discard') {
    let idx = state.lastDrawnCardId ? hand.findIndex(c => c.id === state.lastDrawnCardId) : -1;
    if (idx === -1) idx = hand.length - 1;
    if (idx >= 0) {
      const [card] = hand.splice(idx, 1);
      state.discard.push(card);
      state.lastAction = { player: p, type: 'timeout_discard', card };
    }
    state.turnCounts[p] = (state.turnCounts[p] || 0) + 1;
    state.lastDrawnFromDiscardId = null;
    state.lastDrawnCardId = null;
  }

  if (!Array.isArray(state.consecutiveTimeouts)) state.consecutiveTimeouts = Array(state.hands.length).fill(0);
  if (!Array.isArray(state.timeoutRounds)) state.timeoutRounds = Array(state.hands.length).fill(0);
  state.consecutiveTimeouts[p] = (state.consecutiveTimeouts[p] || 0) + 1;

  if (state.consecutiveTimeouts[p] >= 2) {
    const tcAfter = state.turnCounts[p] || 0;
    const penalty = tcAfter <= 1 ? 20 : (tcAfter === 2 ? 40 : 80);
    state.dropped[p] = true;
    state.scores[p] = penalty;
    state.lastAction = { player: p, type: 'timeout_drop', penalty };
    state.timeoutRounds[p] = (state.timeoutRounds[p] || 0) + 1;
    if (state.timeoutRounds[p] >= 2) {
      state.handToBotPlayer = p;
    }
    const active = activePlayerIndices(state);
    if (active.length === 1) {
      state.winner = active[0];
      state.phase = 'over';
      finalizeScores(state, active[0]);
      return;
    }
  }

  state.currentPlayer = nextActivePlayer(state, p);
  state.phase = 'draw';
  refreshTurnDeadline(state);
};

exports.playerView = (state, playerIndex) => {
  if (state.winner !== null) return state;
  return {
    ...state,
    deck: state.deck.map(() => null),
    hands: state.hands.map((h, i) => (i === playerIndex ? h : h.map(() => null))),
  };
};

// Export helpers for bot and tests
exports.isWild = isWild;
exports.cardPoints = cardPoints;
exports.classifyMeld = classifyMeld;
exports.validateDeclarationGroups = validateDeclarationGroups;
exports.findBestMelds = findBestMelds;
