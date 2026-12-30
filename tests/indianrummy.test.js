const test = require('node:test');
const assert = require('node:assert/strict');
const rummy = require('../games/indianrummy');
const botMod = require('../bots/indianrummy');

test('indianrummy: initializes 2, 6, and 10 players with 1, 2, and 3 decks', () => {
  for (const [n, expectedDecks, expectedTotal] of [[2, 1, 54], [6, 2, 108], [10, 3, 162]]) {
    const s = rummy.createState();
    rummy.initGame(s, n);
    assert.equal(s.hands.length, n);
    assert.equal(s.numDecks, expectedDecks);
    for (let i = 0; i < n; i++) {
      assert.equal(s.hands[i].length, 13);
    }
    const total = s.hands.reduce((a, h) => a + h.length, 0) + s.deck.length + s.discard.length + 1;
    assert.equal(total, expectedTotal);
  }
});

test('indianrummy: playerView hides opponent hands and deck', () => {
  const s = rummy.createState();
  rummy.initGame(s, 10);
  const view = rummy.playerView(s, 3);
  assert.deepEqual(view.hands[3], s.hands[3]);
  for (let i = 0; i < 10; i++) {
    if (i === 3) continue;
    assert.equal(view.hands[i].length, 13);
    assert.ok(view.hands[i].every(c => c === null));
  }
  assert.ok(view.deck.every(c => c === null));
  s.winner = 0;
  assert.equal(rummy.playerView(s, 3), s);
});

test('indianrummy: classifyMeld handles pure seq, impure seq, sets, and duplicate suits', () => {
  assert.equal(rummy.classifyMeld([
    { id: '1', suit: 's', rank: 'A' },
    { id: '2', suit: 's', rank: '2' },
    { id: '3', suit: 's', rank: '3' },
  ], '7'), 'pure');

  assert.equal(rummy.classifyMeld([
    { id: '1', suit: 'h', rank: 'Q' },
    { id: '2', suit: 'h', rank: 'K' },
    { id: '3', suit: 'h', rank: 'A' },
  ], 'Q'), 'pure'); // natural wild-rank in pure sequence

  assert.equal(rummy.classifyMeld([
    { id: '1', suit: 'c', rank: '4' },
    { id: '2', suit: 'joker', rank: 'BJ' },
    { id: '3', suit: 'c', rank: '6' },
  ], '9'), 'impure');

  assert.equal(rummy.classifyMeld([
    { id: '1', suit: 's', rank: 'K' },
    { id: '2', suit: 'h', rank: 'K' },
    { id: '3', suit: 'd', rank: 'K' },
  ], '9'), 'set');

  assert.equal(rummy.classifyMeld([
    { id: '1', suit: 's', rank: 'K' },
    { id: '2', suit: 's', rank: 'K' },
    { id: '3', suit: 'd', rank: 'K' },
  ], '9'), 'invalid'); // duplicate suit in set
});

test('indianrummy: draw, discard restriction, and valid declare', () => {
  const s = rummy.createState();
  rummy.initGame(s, 2);
  s.wildRank = '9';
  s.hands[0] = [
    { id: 'a1', suit: 's', rank: 'A' }, { id: 'a2', suit: 's', rank: '2' }, { id: 'a3', suit: 's', rank: '3' }, // pure
    { id: 'b1', suit: 'h', rank: '5' }, { id: 'b2', suit: 'joker', rank: 'BJ' }, { id: 'b3', suit: 'h', rank: '7' }, // impure
    { id: 'c1', suit: 'd', rank: 'J' }, { id: 'c2', suit: 'c', rank: 'J' }, { id: 'c3', suit: 's', rank: 'J' }, // set
    { id: 'd1', suit: 'd', rank: '4' }, { id: 'd2', suit: 'c', rank: '4' }, { id: 'd3', suit: 'h', rank: '4' }, { id: 'd4', suit: 's', rank: '4' }, // set of 4
  ];
  s.discard = [{ id: 'x1', suit: 'c', rank: '10' }];

  // Draw from discard and try to discard the same card -> rejected
  assert.equal(rummy.handleMove({ action: 'draw_discard' }, s, 0), null);
  assert.ok(rummy.handleMove({ action: 'discard', cardId: 'x1' }, s, 0));

  // Declare by discarding x1 -> enters 45s arrange phase for player 1
  assert.equal(rummy.handleMove({ action: 'declare', discardCardId: 'x1' }, s, 0), null);
  assert.equal(s.phase, 'arrange');
  assert.equal(s.winner, null);
  assert.equal(s.declarer, 0);
  assert.ok(rummy.getPhaseDeadline(s) > Date.now());
  assert.deepEqual(rummy.getPendingActors(s), [1]);

  // Player 1 submits melds -> round finishes and player 0 wins
  assert.equal(rummy.handleMove({ action: 'submit_melds' }, s, 1), null);
  assert.equal(s.winner, 0);
  assert.equal(s.phase, 'over');
  assert.equal(s.scores[0], 0);
  assert.ok(s.playerMelds[0] && s.playerMelds[1]);
});

test('indianrummy: arrange timeout auto-groups with lowest points', () => {
  const s = rummy.createState();
  rummy.initGame(s, 3);
  s.wildRank = '9';
  s.hands[0] = [
    { id: 'a1', suit: 's', rank: 'A' }, { id: 'a2', suit: 's', rank: '2' }, { id: 'a3', suit: 's', rank: '3' },
    { id: 'b1', suit: 'h', rank: '5' }, { id: 'b2', suit: 'joker', rank: 'BJ' }, { id: 'b3', suit: 'h', rank: '7' },
    { id: 'c1', suit: 'd', rank: 'J' }, { id: 'c2', suit: 'c', rank: 'J' }, { id: 'c3', suit: 's', rank: 'J' },
    { id: 'd1', suit: 'd', rank: '4' }, { id: 'd2', suit: 'c', rank: '4' }, { id: 'd3', suit: 'h', rank: '4' }, { id: 'd4', suit: 's', rank: '4' },
  ];
  assert.equal(rummy.handleMove({ action: 'draw_deck' }, s, 0), null);
  const finId = s.hands[0][13].id;
  assert.equal(rummy.handleMove({ action: 'declare', discardCardId: finId }, s, 0), null);
  assert.equal(s.phase, 'arrange');
  assert.deepEqual(rummy.getPendingActors(s), [1, 2]);
  rummy.onTimeout(s);
  assert.equal(s.winner, 0);
  assert.equal(s.phase, 'over');
  assert.equal(s.scores[0], 0);
});

test('indianrummy: wrong declare gives 80-point penalty and continues for others', () => {
  const s = rummy.createState();
  rummy.initGame(s, 3);
  s.wildRank = '9';
  s.hands[0] = [
    { id: 'w1', suit: 's', rank: '2' }, { id: 'w2', suit: 'h', rank: '5' }, { id: 'w3', suit: 'd', rank: '8' },
    { id: 'w4', suit: 'c', rank: '10' }, { id: 'w5', suit: 's', rank: 'K' }, { id: 'w6', suit: 'h', rank: '3' },
    { id: 'w7', suit: 'd', rank: '6' }, { id: 'w8', suit: 'c', rank: 'A' }, { id: 'w9', suit: 's', rank: '7' },
    { id: 'w10', suit: 'h', rank: 'Q' }, { id: 'w11', suit: 'd', rank: '4' }, { id: 'w12', suit: 'c', rank: 'J' },
    { id: 'w13', suit: 's', rank: '10' },
  ];
  assert.equal(rummy.handleMove({ action: 'draw_deck' }, s, 0), null);
  const finId = s.hands[0][13].id;
  assert.equal(rummy.handleMove({ action: 'declare', discardCardId: finId }, s, 0), null);
  assert.equal(s.winner, null);
  assert.equal(s.dropped[0], true);
  assert.equal(s.wrongShow[0], true);
  assert.equal(s.scores[0], 80);
  assert.equal(s.lastAction.type, 'wrong_show');
  assert.equal(s.currentPlayer, 1);
  assert.equal(s.phase, 'draw');
});

test('indianrummy: drop penalty (-20 turn 1, -40 turn 2, -80 turn 3+) and last standing wins', () => {
  const s = rummy.createState();
  rummy.initGame(s, 3);
  assert.equal(rummy.handleMove({ action: 'drop' }, s, 0), null);
  assert.equal(s.winner, null);
  assert.equal(s.scores[0], 20);

  // Player 1 plays 1 turn (draw + discard) -> turnCounts[1] = 1 -> middle drop -40
  assert.equal(rummy.handleMove({ action: 'draw_deck' }, s, 1), null);
  assert.equal(rummy.handleMove({ action: 'discard', cardId: s.hands[1][0].id }, s, 1), null);
  assert.equal(rummy.handleMove({ action: 'draw_deck' }, s, 2), null);
  assert.equal(rummy.handleMove({ action: 'discard', cardId: s.hands[2][0].id }, s, 2), null);
  assert.equal(s.currentPlayer, 1);

  // Check turn 2 middle drop (-40) without consuming turn yet using a copy
  const sMid = JSON.parse(JSON.stringify(s));
  assert.equal(rummy.handleMove({ action: 'drop' }, sMid, 1), null);
  assert.equal(sMid.scores[1], 40);

  // Player 1 plays 2nd turn -> turnCounts[1] = 2 -> turn 3+ drop is -80
  assert.equal(rummy.handleMove({ action: 'draw_deck' }, s, 1), null);
  assert.equal(rummy.handleMove({ action: 'discard', cardId: s.hands[1][0].id }, s, 1), null);
  assert.equal(rummy.handleMove({ action: 'draw_deck' }, s, 2), null);
  assert.equal(rummy.handleMove({ action: 'discard', cardId: s.hands[2][0].id }, s, 2), null);
  assert.equal(s.currentPlayer, 1);
  assert.equal(s.turnCounts[1], 2);

  assert.equal(rummy.handleMove({ action: 'drop' }, s, 1), null);
  assert.equal(s.scores[1], 80);
  assert.equal(s.winner, 2);
});

for (const count of [2, 6, 10]) {
  test(`indianrummy: ${count}-player bot game completes cleanly`, () => {
    const s = rummy.createState();
    s._options = { difficulty: 'normal' };
    rummy.initGame(s, count);
    const bots = Array.from({ length: count }, (_, i) => botMod.createBot(i));

    let steps = 0;
    while (s.winner === null && steps < 2000) {
      const actors = rummy.getPendingActors(s);
      const p = actors[0];
      const move = bots[p].getMove(rummy.playerView(s, p));
      assert.ok(move, 'bot should return a move');
      const err = rummy.handleMove(move, s, p);
      assert.equal(err, null, 'bot move should be valid: ' + err);
      steps++;
    }
    assert.ok(s.winner !== null, `${count}-player bot game should finish within 2000 steps`);
    assert.equal(s.roundHistory.length, 1);
    assert.equal(s.cumulativeScore.length, count);
    assert.equal(s.cumulativeScore[s.winner], 0);
  });
}

test('indianrummy: turn timer and onTimeout in draw and discard phases', () => {
  const off = rummy.createState();
  off._options = { turnTimer: 0 };
  rummy.initGame(off, 2);
  assert.equal(rummy.getPhaseDeadline(off), 0);

  const s = rummy.createState();
  s._options = { turnTimer: 30 };
  rummy.initGame(s, 2);
  assert.ok(rummy.getPhaseDeadline(s) > Date.now());
  assert.equal(s.turnDuration, 30);

  // Timeout during draw phase: draws from closed deck and discards that card, advances turn
  const deckBefore = s.deck.length;
  const topCardBefore = s.deck[s.deck.length - 1];
  rummy.onTimeout(s);
  assert.equal(s.deck.length, deckBefore - 1);
  assert.equal(s.discard[s.discard.length - 1].id, topCardBefore.id);
  assert.equal(s.hands[0].length, 13);
  assert.equal(s.currentPlayer, 1);
  assert.equal(s.phase, 'draw');

  // Timeout during discard phase: discards the drawn card
  assert.equal(rummy.handleMove({ action: 'draw_deck' }, s, 1), null);
  const drawnId = s.lastDrawnCardId;
  assert.ok(drawnId);
  rummy.onTimeout(s);
  assert.equal(s.discard[s.discard.length - 1].id, drawnId);
  assert.equal(s.hands[1].length, 13);
  assert.equal(s.currentPlayer, 0);
  assert.equal(s.phase, 'draw');
});

test('indianrummy: findBestMelds combines natural wild-rank pure seq with other wilds in impure seqs', () => {
  const hand = [
    { id: 'dK', suit: 'd', rank: 'K' }, // wild rank K, used naturally in Jd-Qd-Kd pure seq
    { id: 'cK', suit: 'c', rank: 'K' }, // wild
    { id: 'pj', suit: 'joker', rank: 'SJ' }, // printed joker
    { id: 's4', suit: 's', rank: '4' },
    { id: 's6', suit: 's', rank: '6' },
    { id: 's7', suit: 's', rank: '7' },
    { id: 'hA', suit: 'h', rank: 'A' },
    { id: 'h3', suit: 'h', rank: '3' },
    { id: 'hJ', suit: 'h', rank: 'J' },
    { id: 'hQ', suit: 'h', rank: 'Q' },
    { id: 'd9', suit: 'd', rank: '9' },
    { id: 'dJ', suit: 'd', rank: 'J' },
    { id: 'dQ', suit: 'd', rank: 'Q' },
  ];
  const res = rummy.findBestMelds(hand, 'K');
  assert.equal(res.hasPure, true);
  // Jd-Qd-Kd pure (20) + Jh-Qh-Ah-pj impure (30) + 4s-6s-7s-cK impure (17) => 79 - 67 = 12 deadwood
  assert.equal(res.deadwood, 12);
});

test('indianrummy: starting player rotates each round', () => {
  for (const r of [1, 2, 3, 4]) {
    const s = rummy.createState();
    s.roundNumber = r;
    rummy.initGame(s, 3);
    assert.equal(s.currentPlayer, (r - 1) % 3);
  }
});

test('indianrummy: duplicate cards across decks can be used in separate melds', () => {
  const hand = [
    { id: '1', suit: 'h', rank: '10' },
    { id: '2', suit: 'h', rank: 'J' },
    { id: '3', suit: 'h', rank: 'Q' },
    { id: '4', suit: 's', rank: '10' },
    { id: '5', suit: 'h', rank: '10' }, // second 10h from 2nd deck
    { id: '6', suit: 'd', rank: '10' },
    { id: '7', suit: 'h', rank: '3' },
    { id: '8', suit: 'd', rank: '5' },
    { id: '9', suit: 'h', rank: '5' },
    { id: '10', suit: 'c', rank: '4' },
    { id: '11', suit: 'c', rank: '6' },
    { id: '12', suit: 'c', rank: '7' },
    { id: '13', suit: 'd', rank: 'J' },
  ];
  const res = rummy.findBestMelds(hand, 'J');
  assert.equal(res.hasPure, true);
  assert.equal(res.deadwood, 13);
});

test('indianrummy: repeated timeouts auto-drop after 2 in a row and hand to bot in next round', () => {
  const s = rummy.createState();
  s._options = { turnTimer: 30 };
  rummy.initGame(s, 3);

  // 2 consecutive timeouts for player 0 in round 1 -> auto-drop
  rummy.onTimeout(s); // player 0 timeout 1 -> turn moves to 1
  assert.equal(s.dropped[0], false);
  assert.equal(rummy.handleMove({ action: 'draw_deck' }, s, 1), null);
  assert.equal(rummy.handleMove({ action: 'discard', cardId: s.hands[1][0].id }, s, 1), null);
  assert.equal(rummy.handleMove({ action: 'draw_deck' }, s, 2), null);
  assert.equal(rummy.handleMove({ action: 'discard', cardId: s.hands[2][0].id }, s, 2), null);
  assert.equal(s.currentPlayer, 0);

  rummy.onTimeout(s); // player 0 timeout 2 -> auto-dropped
  assert.equal(s.dropped[0], true);
  assert.equal(s.timeoutRounds[0], 1);
  assert.equal(s.handToBotPlayer, null);

  // Simulate round 2 with carried-over timeoutRounds
  const s2 = rummy.createState();
  s2._options = { turnTimer: 30 };
  s2.roundNumber = 2;
  s2.timeoutRounds = s.timeoutRounds.slice();
  rummy.initGame(s2, 3);
  s2.currentPlayer = 0;
  rummy.onTimeout(s2);
  // Cycle back to player 0
  s2.currentPlayer = 0;
  s2.phase = 'draw';
  rummy.onTimeout(s2);
  assert.equal(s2.dropped[0], true);
  assert.equal(s2.timeoutRounds[0], 2);
  assert.equal(s2.handToBotPlayer, 0);
});

test('indianrummy: spectator playerView(-1) hides all hands and deck', () => {
  const s = rummy.createState();
  rummy.initGame(s, 3);
  const specView = rummy.playerView(s, -1);
  assert.ok(specView.deck.every(c => c === null));
  for (const h of specView.hands) {
    assert.ok(h.every(c => c === null));
  }
});
