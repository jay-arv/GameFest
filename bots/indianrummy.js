// bots/indianrummy.js — Indian Rummy AI (2-10 players, difficulty-aware)
const { botName } = require('./lib/bot-name');
const { getDifficulty } = require('./lib/difficulty');
const { findBestMelds, isWild, cardPoints } = require('../games/indianrummy');

exports.name = 'indianrummy';

exports.createBot = (playerIndex) => ({
  name: botName(playerIndex, 'en'),
  getMove(state) {
    const diff = getDifficulty(state);
    const hand = state.hands[playerIndex];
    if (!hand || hand.length === 0) return null;

    if (state.phase === 'arrange') {
      return { action: 'submit_melds' };
    }

    if (state.phase === 'draw') {
      const topDiscard = state.discard && state.discard.length > 0
        ? state.discard[state.discard.length - 1]
        : null;

      if (topDiscard && diff !== 'easy') {
        const cur = findBestMelds(hand, state.wildRank);
        const withTop = hand.concat([topDiscard]);
        // Check if picking topDiscard lets us declare immediately
        for (let i = 0; i < withTop.length; i++) {
          if (withTop[i].id === topDiscard.id) continue;
          const rem = withTop.filter((_, idx) => idx !== i);
          if (findBestMelds(rem, state.wildRank).validDeclare) {
            return { action: 'draw_discard' };
          }
        }
        // Or if it's a wild card or lowers deadwood significantly
        if (isWild(topDiscard, state.wildRank)) {
          return { action: 'draw_discard' };
        }
        let bestAfterDiscard = Infinity;
        for (let i = 0; i < withTop.length; i++) {
          if (withTop[i].id === topDiscard.id) continue;
          const rem = withTop.filter((_, idx) => idx !== i);
          const res = findBestMelds(rem, state.wildRank);
          if (res.deadwood < bestAfterDiscard) bestAfterDiscard = res.deadwood;
        }
        if (bestAfterDiscard <= cur.deadwood - 4) {
          return { action: 'draw_discard' };
        }
      }

      if (topDiscard && diff === 'easy' && Math.random() < 0.2) {
        return { action: 'draw_discard' };
      }

      return { action: 'draw_deck' };
    }

    if (state.phase === 'discard') {
      // 1. Check if we can declare right now
      for (let i = 0; i < hand.length; i++) {
        const rem = hand.filter((_, idx) => idx !== i);
        const res = findBestMelds(rem, state.wildRank);
        if (res.validDeclare) {
          return { action: 'declare', discardCardId: hand[i].id };
        }
      }

      // 2. Choose best card to discard
      const legal = hand.filter(c => !(hand.length > 1 && c.id === state.lastDrawnFromDiscardId));
      const pool = legal.length > 0 ? legal : hand;

      if (diff === 'easy' && Math.random() < 0.45) {
        const nonWild = pool.filter(c => !isWild(c, state.wildRank));
        const pickFrom = nonWild.length > 0 ? nonWild : pool;
        const chosen = pickFrom[Math.floor(Math.random() * pickFrom.length)];
        return { action: 'discard', cardId: chosen.id };
      }

      let bestCard = pool[0];
      let bestScore = Infinity;

      for (const cand of pool) {
        const rem = hand.filter(c => c.id !== cand.id);
        const res = findBestMelds(rem, state.wildRank);
        // Penalize discarding wild cards heavily
        const wildPenalty = isWild(cand, state.wildRank) ? 1000 : 0;
        // Slightly prefer discarding higher point deadwood cards on tie
        const tieBreak = -cardPoints(cand, state.wildRank) * 0.01;
        const score = res.deadwood + wildPenalty + tieBreak - (res.hasPure ? 5 : 0);
        if (score < bestScore) {
          bestScore = score;
          bestCard = cand;
        }
      }

      return { action: 'discard', cardId: bestCard.id };
    }

    return null;
  },
});
