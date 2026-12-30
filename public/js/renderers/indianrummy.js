// public/js/renderers/indianrummy.js
// Indian Rummy (13-card Paplu) — 2 to 10 players, rounded-rect felt table, turn notifications & multi-round scores
(function() {
  window.gameRenderers = window.gameRenderers || new Map();

  function t(key) { return typeof _t === 'function' ? _t(key) : key; }
  function tf(key) {
    var args = Array.prototype.slice.call(arguments, 1);
    if (typeof _tf === 'function') return _tf.apply(null, [key].concat(args));
    return String(key);
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var SUITS = ['s', 'h', 'c', 'd'];
  var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  function rankValLow(rank) { return RANKS.indexOf(rank) + 1; }
  function rankValHigh(rank) { return rank === 'A' ? 14 : RANKS.indexOf(rank) + 1; }
  function isWild(card, wildRank) { return !!card && (card.suit === 'joker' || card.rank === wildRank); }
  function cardPoints(card, wildRank) {
    if (!card || isWild(card, wildRank)) return 0;
    if (card.rank === 'A' || card.rank === 'K' || card.rank === 'Q' || card.rank === 'J' || card.rank === '10') return 10;
    return parseInt(card.rank, 10) || 0;
  }

  function isConsecutive(vals) {
    var s = vals.slice().sort(function(a, b) { return a - b; });
    for (var i = 1; i < s.length; i++) if (s[i] !== s[i - 1] + 1) return false;
    return true;
  }

  function isPureSeq(cards) {
    if (!cards || cards.length < 3 || cards.length > 13) return false;
    var suit = cards[0].suit;
    if (suit === 'joker') return false;
    for (var i = 0; i < cards.length; i++) if (cards[i].suit !== suit) return false;
    return isConsecutive(cards.map(function(c) { return rankValLow(c.rank); })) ||
           isConsecutive(cards.map(function(c) { return rankValHigh(c.rank); }));
  }

  function canSeqWild(nonWildRanks, totalLen, useHigh) {
    var vals = nonWildRanks.map(function(r) { return useHigh ? rankValHigh(r) : rankValLow(r); });
    var seen = {};
    for (var i = 0; i < vals.length; i++) {
      if (seen[vals[i]]) return false;
      seen[vals[i]] = true;
    }
    var minV = Math.min.apply(null, vals);
    var maxV = Math.max.apply(null, vals);
    if (maxV - minV + 1 > totalLen) return false;
    var minB = useHigh ? 2 : 1;
    var maxB = useHigh ? 14 : 13;
    return Math.max(minB, maxV - totalLen + 1) <= Math.min(minV, maxB - totalLen + 1);
  }

  function isImpureSeq(cards, wildRank) {
    if (!cards || cards.length < 3 || cards.length > 13) return false;
    if (isPureSeq(cards)) return false;
    var nonWilds = cards.filter(function(c) { return !isWild(c, wildRank); });
    if (nonWilds.length === 0) return true;
    var suit = nonWilds[0].suit;
    for (var i = 0; i < nonWilds.length; i++) if (nonWilds[i].suit !== suit) return false;
    var ranks = nonWilds.map(function(c) { return c.rank; });
    return canSeqWild(ranks, cards.length, false) || canSeqWild(ranks, cards.length, true);
  }

  function isSet(cards, wildRank) {
    if (!cards || cards.length < 3 || cards.length > 4) return false;
    var nonWilds = cards.filter(function(c) { return !isWild(c, wildRank); });
    if (nonWilds.length === 0) return true;
    var rank = nonWilds[0].rank;
    var suits = {};
    for (var i = 0; i < nonWilds.length; i++) {
      if (nonWilds[i].rank !== rank) return false;
      if (suits[nonWilds[i].suit]) return false;
      suits[nonWilds[i].suit] = true;
    }
    return true;
  }

  function classifyGroup(cards, wildRank) {
    if (isPureSeq(cards)) return 'pure';
    if (isImpureSeq(cards, wildRank)) return 'impure';
    if (isSet(cards, wildRank)) return 'set';
    return 'invalid';
  }

  function sortCardsBySuit(cards) {
    var suitOrder = { s: 0, h: 1, c: 2, d: 3, joker: 4 };
    return cards.slice().sort(function(a, b) {
      var sa = suitOrder[a.suit] != null ? suitOrder[a.suit] : 9;
      var sb = suitOrder[b.suit] != null ? suitOrder[b.suit] : 9;
      if (sa !== sb) return sa - sb;
      return rankValLow(a.rank) - rankValLow(b.rank);
    });
  }

  function autoGroupHand(hand, wildRank) {
    var remaining = sortCardsBySuit(hand);
    var groups = [];
    var nonJokers = remaining.filter(function(c) { return c.suit !== 'joker'; });
    var usedPureIds = {};

    for (var s = 0; s < SUITS.length; s++) {
      var suit = SUITS[s];
      var suited = nonJokers.filter(function(c) { return c.suit === suit; })
        .sort(function(a, b) { return rankValLow(a.rank) - rankValLow(b.rank); });
      for (var i = 0; i < suited.length; i++) {
        if (usedPureIds[suited[i].id]) continue;
        var run = [suited[i]];
        var lastV = rankValLow(suited[i].rank);
        for (var j = i + 1; j < suited.length; j++) {
          if (usedPureIds[suited[j].id]) continue;
          var v = rankValLow(suited[j].rank);
          if (v === lastV + 1) {
            run.push(suited[j]);
            lastV = v;
          }
        }
        if (run.length >= 3) {
          groups.push(run);
          run.forEach(function(c) { usedPureIds[c.id] = true; });
        }
      }
    }

    var rest = remaining.filter(function(c) { return !usedPureIds[c.id]; });
    var wilds = rest.filter(function(c) { return isWild(c, wildRank); });
    var normals = rest.filter(function(c) { return !isWild(c, wildRank); });

    var byRank = {};
    normals.forEach(function(c) {
      if (!byRank[c.rank]) byRank[c.rank] = [];
      byRank[c.rank].push(c);
    });
    var usedSetIds = {};
    Object.keys(byRank).forEach(function(r) {
      var list = byRank[r];
      var unique = [];
      var seenSuit = {};
      list.forEach(function(c) {
        if (!seenSuit[c.suit]) { seenSuit[c.suit] = true; unique.push(c); }
      });
      if (unique.length >= 3) {
        groups.push(unique.slice(0, 4));
        unique.slice(0, 4).forEach(function(c) { usedSetIds[c.id] = true; });
      }
    });
    normals = normals.filter(function(c) { return !usedSetIds[c.id]; });

    for (var s2 = 0; s2 < SUITS.length && wilds.length > 0; s2++) {
      var suit2 = SUITS[s2];
      var suited2 = normals.filter(function(c) { return c.suit === suit2; })
        .sort(function(a, b) { return rankValLow(a.rank) - rankValLow(b.rank); });
      var usedImp = {};
      for (var k = 0; k < suited2.length - 1 && wilds.length > 0; k++) {
        if (usedImp[suited2[k].id] || usedImp[suited2[k + 1].id]) continue;
        var diff = rankValLow(suited2[k + 1].rank) - rankValLow(suited2[k].rank);
        if (diff === 1 || diff === 2) {
          var w = wilds.shift();
          groups.push([suited2[k], suited2[k + 1], w]);
          usedImp[suited2[k].id] = true;
          usedImp[suited2[k + 1].id] = true;
        }
      }
      normals = normals.filter(function(c) { return !usedImp[c.id]; });
    }

    if (wilds.length > 0) {
      var byR2 = {};
      normals.forEach(function(c) {
        if (!byR2[c.rank]) byR2[c.rank] = [];
        byR2[c.rank].push(c);
      });
      var usedS2 = {};
      Object.keys(byR2).forEach(function(r) {
        if (wilds.length === 0) return;
        var list = byR2[r];
        if (list.length >= 2 && list[0].suit !== list[1].suit) {
          var w = wilds.shift();
          groups.push([list[0], list[1], w]);
          usedS2[list[0].id] = true;
          usedS2[list[1].id] = true;
        }
      });
      normals = normals.filter(function(c) { return !usedS2[c.id]; });
    }

    var leftover = normals.concat(wilds);
    if (leftover.length > 0) groups.push(leftover);
    return groups.map(function(g) { return g.map(function(c) { return c.id; }); });
  }

  // ---- Sound & Notification Helpers ----
  var audioCtx = null;
  function isSoundMuted() {
    var btn = document.getElementById('muteBtn');
    if (btn) {
      var pressed = btn.getAttribute('aria-pressed');
      if (pressed === 'true') return true;
      if (pressed === 'false') return false;
    }
    try {
      var raw = localStorage.getItem('gn_muted');
      return raw === null ? true : (raw === '1');
    } catch (e) { return true; }
  }
  function isReducedMotion() {
    if (window.Motion && typeof window.Motion.reduced === 'function' && window.Motion.reduced()) return true;
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }
  function isAnimsHidden() {
    try { return localStorage.getItem('ir_hide_anims') === '1'; } catch (e) { return false; }
  }
  function getAudioCtx() {
    if (audioCtx) return audioCtx;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
    return audioCtx;
  }
  function playTone(ctx, freqStart, freqEnd, dur, vol, type, delay) {
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    }
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + Math.min(0.02, dur * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
  function playReactionSound(emojiId) {
    if (isSoundMuted()) return;
    try {
      var ctx = getAudioCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      if (emojiId === 'laugh' || emojiId === 'party' || emojiId === 'clap' || emojiId === 'love') {
        playTone(ctx, 520, 780, 0.11, 0.08, 'sine', 0);
        playTone(ctx, 680, 960, 0.12, 0.07, 'triangle', 0.08);
      } else if (emojiId === 'angry' || emojiId === 'fire') {
        playTone(ctx, 240, 140, 0.14, 0.09, 'sawtooth', 0);
      } else if (emojiId === 'cry' || emojiId === 'sleepy' || emojiId === 'facepalm') {
        playTone(ctx, 420, 260, 0.18, 0.07, 'sine', 0);
      } else {
        playTone(ctx, 480, 660, 0.1, 0.07, 'triangle', 0);
      }
    } catch (e) {}
  }
  function playThrowableSound(throwableId, isHit) {
    if (isSoundMuted()) return;
    try {
      var ctx = getAudioCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      if (!isHit) {
        playTone(ctx, 320, 640, 0.16, 0.06, 'sine', 0);
      } else if (throwableId === 'bomb') {
        playTone(ctx, 130, 48, 0.24, 0.13, 'sawtooth', 0);
      } else if (throwableId === 'egg' || throwableId === 'tomato' || throwableId === 'poop') {
        playTone(ctx, 200, 90, 0.15, 0.1, 'triangle', 0);
      } else if (throwableId === 'chai' || throwableId === 'crown' || throwableId === 'flower' || throwableId === 'bouquet') {
        playTone(ctx, 740, 980, 0.12, 0.08, 'triangle', 0);
      } else {
        playTone(ctx, 520, 680, 0.12, 0.07, 'sine', 0);
      }
    } catch (e) {}
  }
  function playWinnerFireworksSound() {
    if (isSoundMuted()) return;
    try {
      var ctx = getAudioCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      playTone(ctx, 523.25, 659.25, 0.12, 0.08, 'triangle', 0);
      playTone(ctx, 659.25, 783.99, 0.13, 0.08, 'triangle', 0.11);
      playTone(ctx, 783.99, 1046.5, 0.22, 0.09, 'sine', 0.23);
    } catch (e) {}
  }
  function playTurnChime() {
    if (isSoundMuted()) return;
    try {
      var ctx = getAudioCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      var now = ctx.currentTime;
      [523.25, 659.25].forEach(function(freq, idx) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.09);
        gain.gain.setValueAtTime(0.001, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.2);
      });
    } catch (e) {}
  }
  function playUrgentTick() {
    if (isSoundMuted()) return;
    try {
      var ctx = getAudioCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } catch (e) {}
  }

  var baseTitle = document.title;
  var titleFlashTimer = null;
  function stopTitleFlash() {
    if (titleFlashTimer) {
      clearInterval(titleFlashTimer);
      titleFlashTimer = null;
    }
    if (document.title !== baseTitle) document.title = baseTitle;
  }
  function startTitleFlash() {
    if (titleFlashTimer) return;
    var on = false;
    titleFlashTimer = setInterval(function() {
      if (!document.hidden) { stopTitleFlash(); return; }
      on = !on;
      document.title = on ? 'Your turn - Indian Rummy' : baseTitle;
    }, 900);
  }

  var visBound = false;
  function bindVisibilityListener() {
    if (visBound) return;
    visBound = true;
    document.addEventListener('visibilitychange', function() {
      if (!document.hidden) stopTitleFlash();
    });
  }

  function requestNotifPermissionOnce() {
    if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
    try {
      if (sessionStorage.getItem('ir_notif_asked') === '1') return;
      sessionStorage.setItem('ir_notif_asked', '1');
      Notification.requestPermission().catch(function() {});
    } catch (e) {}
  }

  function sendBackgroundTurnNotification() {
    startTitleFlash();
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification('Your turn - Indian Rummy', {
          body: 'Draw a card from the closed deck or open discard pile.',
          tag: 'indianrummy-turn',
        });
      } catch (e) {}
    }
  }

  var STYLES = '' +
    'body.ir-dark{background:#0b0b0d !important;color:#DFE3E6;}' +
    'body.ir-dark .game-page-shell{padding:14px 12px 6px !important;overflow:visible !important;}' +
    'body.ir-dark .game-topbar{background:rgba(17,20,23,.92) !important;border:1px solid rgba(63,73,67,.45) !important;color:#DFE3E6;padding:8px 16px !important;margin-bottom:4px !important;min-height:46px !important;overflow:visible !important;border-radius:12px;}' +
    'body.ir-dark #activeGameName{color:#FFFFFF !important;font-size:16px !important;}' +
    'body.ir-dark #activeGameSubtitle{color:#BFC9C1 !important;}' +
    'body.ir-dark .game-topbar .back-btn,body.ir-dark .game-topbar .mute-btn{color:#F1F5F9 !important;background:#1B2022 !important;border:1px solid #3F4943 !important;}' +
    'body.ir-dark .game-topbar .room-id-badge{color:#F0BF5C !important;background:#262B2D !important;border:1px solid rgba(240,191,92,.4) !important;}' +
    'body.ir-dark #gameStage,body.ir-dark .game-stage-panel,body.ir-dark .stage-board{background:transparent !important;border:none !important;box-shadow:none !important;padding:0 !important;overflow:visible !important;}' +
    'body.ir-dark .game-stage-header,body.ir-dark #status,body.ir-dark #gameActions{display:none !important;}' +
    '#gameStage.ir-active #playerBar{display:none !important;}' +
    '@keyframes irBannerIn{0%{opacity:0;transform:translateY(-6px);}100%{opacity:1;transform:translateY(0);}}' +
    '@keyframes irPulseGold{0%,100%{box-shadow:0 0 0 3px rgba(250,204,21,.65),0 0 12px rgba(250,204,21,.45);}50%{box-shadow:0 0 0 6px rgba(250,204,21,.95),0 0 22px rgba(250,204,21,.85);}}' +
    '@keyframes irPilePulse{0%,100%{box-shadow:0 0 0 2px #FACC15,0 6px 14px rgba(0,0,0,.5);}50%{box-shadow:0 0 0 5px #FACC15,0 0 20px rgba(250,204,21,.75);}}' +
    '@keyframes irEmojiLife{0%{opacity:0;transform:translate(-50%,-8px) scale(.55);}14%{opacity:1;transform:translate(-50%,-34px) scale(1.12);}24%{transform:translate(-50%,-32px) scale(1);}82%{opacity:1;transform:translate(-50%,-40px) scale(1);}100%{opacity:0;transform:translate(-50%,-52px) scale(.85);}}' +
    '@keyframes irEmoWobble{0%,100%{transform:rotate(-7deg) scale(1);}50%{transform:rotate(7deg) scale(1.08);}}' +
    '@keyframes irEmoPulse{0%,100%{transform:scale(1);}50%{transform:scale(1.16);}}' +
    '@keyframes irEmoShake{0%,100%{transform:translateX(0);}25%{transform:translateX(-3px) rotate(-4deg);}75%{transform:translateX(3px) rotate(4deg);}}' +
    '@keyframes irEmoFloat{0%,100%{transform:translateY(0);}50%{transform:translateY(-4px);}}' +
    '@keyframes irSplashPop{0%{opacity:1;transform:translate(-50%,-50%) scale(.4);}45%{opacity:1;transform:translate(-50%,-50%) scale(1.18);}100%{opacity:0;transform:translate(-50%,-50%) scale(1.45);}}' +
    '@keyframes irWinnerGlow{0%,100%{box-shadow:0 0 0 1px rgba(250,204,21,.55),0 6px 20px rgba(250,204,21,.22);}50%{box-shadow:0 0 0 2px rgba(250,204,21,.95),0 8px 28px rgba(250,204,21,.45);}}' +
    '@keyframes irFwBurst{0%{opacity:0;transform:translate(-50%,-50%) scale(.2) rotate(0deg);}25%{opacity:1;transform:translate(-50%,-50%) scale(1.05) rotate(18deg);}75%{opacity:.95;transform:translate(-50%,-50%) scale(1.22) rotate(36deg);}100%{opacity:0;transform:translate(-50%,-50%) scale(1.4) rotate(50deg);}}' +
    '@keyframes irFwTwinkle{0%,100%{transform:scale(.9) rotate(-6deg);opacity:.85;}50%{transform:scale(1.14) rotate(8deg);opacity:1;}}' +
    '.ir-shell-wrap{position:relative;}' +
    '.ir-table-stage{position:relative;display:flex;flex-direction:column;gap:4px;}' +
    '.ir-fx-layer{position:absolute;top:0;left:0;right:0;pointer-events:none;z-index:25;overflow:hidden;}' +
    '.ir-fx-emoji{position:absolute;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:1px;animation:irEmojiLife 3s ease-out forwards;will-change:transform,opacity;}' +
    '.ir-fx-emoji-badge{background:rgba(15,20,22,.9);border:1.5px solid #FACC15;border-radius:14px;padding:3px 6px;box-shadow:0 6px 16px rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;}' +
    '.ir-fx-emoji svg{width:30px;height:30px;display:block;}' +
    '.ir-fx-emoji.a-wobble svg{animation:irEmoWobble .45s ease-in-out infinite;}' +
    '.ir-fx-emoji.a-pulse svg{animation:irEmoPulse .55s ease-in-out infinite;}' +
    '.ir-fx-emoji.a-shake svg{animation:irEmoShake .24s ease-in-out infinite;}' +
    '.ir-fx-emoji.a-float svg{animation:irEmoFloat .8s ease-in-out infinite;}' +
    '.ir-fx-throw{position:absolute;left:0;top:0;width:34px;height:34px;pointer-events:none;will-change:transform,opacity;z-index:26;display:flex;align-items:center;justify-content:center;font-size:26px;line-height:1;}' +
    '.ir-fx-splash{position:absolute;pointer-events:none;min-width:56px;min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;animation:irSplashPop .72s ease-out forwards;z-index:27;}' +
    '.ir-fx-route{position:absolute;pointer-events:none;transform:translate(-50%,-100%);padding:2px 8px;border-radius:999px;background:rgba(15,20,22,.92);border:1px solid #FACC15;color:#FEF08A;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,.6);z-index:29;animation:irRouteBadge 1.35s ease-out forwards;}' +
    '.ir-fx-yum{margin-top:-4px;padding:1px 7px;border-radius:999px;background:#FACC15;color:#1F1600;font-size:10px;font-weight:900;box-shadow:0 2px 6px rgba(0,0,0,.45);}' +
    '@keyframes irRouteBadge{0%{opacity:0;transform:translate(-50%,-70%) scale(.85);}16%{opacity:1;transform:translate(-50%,-105%) scale(1);}80%{opacity:1;transform:translate(-50%,-112%) scale(1);}100%{opacity:0;transform:translate(-50%,-130%) scale(.94);}}' +
    '@keyframes irFoodBounce{0%{transform:translate(-50%,-50%) scale(.5);}35%{transform:translate(-50%,-68%) scale(1.22);}60%{transform:translate(-50%,-48%) scale(.95);}80%{transform:translate(-50%,-58%) scale(1.06);}100%{opacity:0;transform:translate(-50%,-76%) scale(.9);}}' +
    '@keyframes irBombSmoke{0%{opacity:.95;transform:translate(-50%,-50%) scale(.4);}45%{opacity:1;transform:translate(-50%,-56%) scale(1.35);}100%{opacity:0;transform:translate(-50%,-74%) scale(1.7);}}' +
    '@keyframes irEggDrip{0%{opacity:0;transform:translate(-50%,-58%) scale(.6);}20%{opacity:1;transform:translate(-50%,-50%) scale(1.1);}75%{opacity:1;transform:translate(-50%,-42%) scale(1.05);}100%{opacity:0;transform:translate(-50%,-30%) scale(.95);}}' +
    '@keyframes irPetalScatter{0%{opacity:1;transform:translate(-50%,-50%) scale(.5) rotate(0deg);}60%{opacity:1;transform:translate(-50%,-56%) scale(1.3) rotate(35deg);}100%{opacity:0;transform:translate(-50%,-70%) scale(1.55) rotate(65deg);}}' +
    '.ir-fx-splash.fx-food{animation:irFoodBounce .9s ease-out forwards;}' +
    '.ir-fx-splash.fx-bomb{animation:irBombSmoke .9s ease-out forwards;}' +
    '.ir-fx-splash.fx-egg{animation:irEggDrip .95s ease-out forwards;}' +
    '.ir-fx-splash.fx-flower{animation:irPetalScatter .85s ease-out forwards;}' +
    '.ir-sky-canvas{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:28;}' +
    '.ir-fx-firework{position:absolute;pointer-events:none;width:88px;height:88px;animation:irFwBurst 1.45s ease-out forwards;z-index:26;}' +
    '@media(prefers-reduced-motion:reduce){' +
      '.ir-fx-emoji,.ir-fx-emoji svg,.ir-fx-splash,.ir-fx-route,.ir-fx-firework,.ir-fw-crest,.ir-winner-banner,.ir-banner-pill.is-mine,.ir-seat.is-me.active-turn .ir-avatar,.ir-seat.is-winner-seat .ir-avatar,.ir-pile-btn.can-draw{animation:none !important;}' +
    '}' +
    '.ir-wrap{display:flex;flex-direction:column;gap:5px;width:100%;max-width:1160px;margin:0 auto;user-select:none;}' +
    '.ir-turn-bar{display:flex;justify-content:center;align-items:center;min-height:32px;}' +
    '.ir-banner-pill{display:inline-flex;align-items:center;gap:8px;padding:4px 16px;border-radius:10px;font-size:13px;font-weight:800;}' +
    '.ir-banner-pill.is-mine{background:#FACC15;color:#1F1600;box-shadow:0 4px 14px rgba(250,204,21,.35);animation:irBannerIn .2s ease-out;}' +
    '.ir-banner-pill.is-urgent{background:#ef4444;color:#ffffff;box-shadow:0 4px 16px rgba(239,68,68,.5);}' +
    '.ir-banner-pill.is-wait{background:#1B2022;border:1px solid #3F4943;color:#BFC9C1;font-weight:600;font-size:12px;}' +
    '.ir-winner-banner{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:8px;width:min(400px,90vw);box-sizing:border-box;padding:6px 14px;border-radius:12px;background:linear-gradient(135deg,#133d28 0%,#1f2937 52%,#3b2606 100%);border:1.5px solid #FACC15;color:#FEF9C3;animation:irBannerIn .25s ease-out,irWinnerGlow 1.9s ease-in-out infinite;overflow:hidden;pointer-events:auto;cursor:pointer;}' +
    '.ir-winner-banner.is-me-win{background:linear-gradient(135deg,#422006 0%,#78350f 48%,#14532d 100%);border-color:#FDE047;color:#FFFFFF;}' +
    '.ir-fw-crest{width:22px;height:22px;flex-shrink:0;animation:irFwTwinkle 1.3s ease-in-out infinite;}' +
    '.ir-winner-copy{display:flex;flex-direction:column;align-items:center;gap:1px;line-height:1.2;text-align:center;}' +
    '.ir-winner-av{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#0F1416;border:1.5px solid #FACC15;font-size:13px;}' +
    '.ir-winner-title{font-size:13px;font-weight:800;color:#FACC15;}' +
    '.ir-winner-sub{font-size:10px;font-weight:700;color:#BFC9C1;}' +
    '.ir-modal-festive-bar{display:flex;align-items:center;justify-content:center;gap:10px;padding:10px 14px;border-radius:12px;background:linear-gradient(135deg,rgba(20,83,45,.55) 0%,rgba(23,28,30,.95) 50%,rgba(120,53,15,.45) 100%);border:1px solid rgba(250,204,21,.55);}' +
    '.ir-banner-dot{width:8px;height:8px;border-radius:50%;background:currentColor;}' +
    '.ir-table-rect{position:relative;width:min(85vw,1000px);height:auto;min-height:clamp(228px,42vh,276px);margin:2px auto;background:radial-gradient(ellipse at center,#1c7645 0%,#17643a 70%,#11512e 100%);border-radius:28px;border:5px solid #0e4727;box-shadow:inset 0 0 36px rgba(0,0,0,.45),0 14px 36px rgba(0,0,0,.72);display:flex;flex-direction:column;justify-content:space-between;gap:6px;padding:8px 14px;box-sizing:border-box;overflow:hidden;}' +
    '.ir-row-top{display:flex;justify-content:space-evenly;align-items:flex-start;flex-wrap:nowrap;gap:6px;width:100%;min-height:52px;flex-shrink:0;position:relative;z-index:2;}' +
    '.ir-row-mid{display:flex;align-items:center;justify-content:space-between;width:100%;flex:1 0 auto;min-height:104px;gap:8px;position:relative;z-index:1;}' +
    '.ir-side-col{display:flex;flex-direction:column;justify-content:space-evenly;gap:6px;min-width:74px;flex-shrink:0;}' +
    '.ir-side-col.left{align-items:flex-start;}' +
    '.ir-side-col.right{align-items:flex-end;}' +
    '.ir-row-bot{display:flex;justify-content:center;align-items:flex-end;width:100%;min-height:52px;flex-shrink:0;position:relative;z-index:2;}' +
    '.ir-table-center{display:flex;align-items:center;justify-content:center;gap:22px;margin:0 auto;color:#DFE3E6;flex-shrink:0;}' +
    '.ir-seat{display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:auto;flex-shrink:0;position:relative;}' +
    '.ir-seat.is-clickable{cursor:pointer;}' +
    '.ir-seat.is-clickable:hover .ir-avatar{transform:scale(1.07);border-color:#FACC15;}' +
    '.ir-seat-mute{font-size:10px;line-height:1;opacity:.85;}' +
    '.ir-actions-wrap{position:relative;display:flex;flex-direction:column;align-items:center;}' +
    '.ir-react-tray{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);margin-bottom:6px;background:#171C1E;border:1px solid #3F4943;border-radius:12px;padding:8px;box-shadow:0 12px 30px rgba(0,0,0,.78);display:grid;grid-template-columns:repeat(4,minmax(64px,1fr));gap:6px;z-index:35;width:min(320px,92vw);}' +
    '.ir-react-item{display:flex;flex-direction:column;align-items:center;gap:2px;padding:5px 4px;border-radius:8px;border:1px solid #2B3337;background:#0F1416;color:#DFE3E6;font-size:10px;font-weight:700;cursor:pointer;}' +
    '.ir-react-item:hover{border-color:#FACC15;background:#222A2E;}' +
    '.ir-react-item svg{width:24px;height:24px;}' +
    '.ir-seat-pop-backdrop{position:fixed;inset:0;z-index:55;background:rgba(0,0,0,.48);display:flex;align-items:center;justify-content:center;padding:12px;}' +
    '.ir-seat-pop{width:min(380px,96vw);max-height:82vh;background:#171C1E;border:1px solid #3F4943;border-radius:14px;padding:12px;color:#DFE3E6;box-shadow:0 18px 46px rgba(0,0,0,.78);display:flex;flex-direction:column;gap:8px;}' +
    '.ir-seat-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-shrink:0;}' +
    '.ir-seat-pop-body{overflow-y:auto;flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;padding-right:2px;}' +
    '.ir-seat-pop-foot{flex-shrink:0;display:flex;flex-direction:column;gap:6px;}' +
    '.ir-throw-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;flex-shrink:0;}' +
    '.ir-throw-tab{padding:5px 4px;border-radius:8px;border:1px solid #3F4943;background:#0F1416;color:#BFC9C1;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '.ir-throw-tab.is-active{background:#222A2E;border-color:#FACC15;color:#FACC15;}' +
    '.ir-throw-recent{display:flex;flex-direction:column;gap:4px;}' +
    '.ir-throw-recent-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;}' +
    '.ir-throw-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;}' +
    '.ir-throw-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:6px 4px;border-radius:10px;border:1px solid #3F4943;background:#0F1416;color:#DFE3E6;font-size:10px;font-weight:700;cursor:pointer;text-align:center;}' +
    '.ir-throw-btn:hover{border-color:#FACC15;background:#222A2E;}' +
    '.ir-throw-ico{font-size:20px;line-height:1.1;}' +
    '.ir-throw-btn svg{width:22px;height:22px;flex-shrink:0;}' +
    '.ir-seat.is-winner-seat .ir-avatar{border-color:#FDE047;box-shadow:0 0 18px rgba(250,204,21,.95);animation:irPulseGold 1.15s ease-in-out infinite;}' +
    '.ir-seat.is-winner-seat .ir-seat-tag{background:#FACC15;border-color:#FDE047;color:#1F1600;}' +
    '.ir-avatar-row{display:flex;align-items:center;gap:4px;}' +
    '.ir-avatar-box{position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center;}' +
    '.ir-timer-svg{position:absolute;inset:0;width:36px;height:36px;transform:rotate(-90deg);pointer-events:none;}' +
    '.ir-timer-bg{fill:none;stroke:rgba(255,255,255,.15);stroke-width:3;}' +
    '.ir-timer-fg{fill:none;stroke:#FACC15;stroke-width:3.2;stroke-linecap:round;transition:stroke-dashoffset .22s linear,stroke .2s;}' +
    '.ir-timer-fg.is-urgent{stroke:#ef4444;}' +
    '.ir-avatar{width:28px;height:28px;border-radius:50%;background:#171C1E;border:2px solid #3F4943;box-shadow:0 2px 8px rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font-size:15px;line-height:1;}' +
    '.ir-seat.is-me .ir-avatar{border-color:#8AD6B1;}' +
    '.ir-seat.active-turn .ir-avatar{border-color:#FACC15;box-shadow:0 0 10px rgba(250,204,21,.55);}' +
    '.ir-seat.is-me.active-turn .ir-avatar{animation:irPulseGold 1.4s ease-in-out infinite;}' +
    '.ir-seat.is-dropped{opacity:.52;}' +
    '.ir-timer-num{background:#FACC15;color:#1F1600;font-size:10px;font-weight:800;padding:1px 5px;border-radius:6px;line-height:1.25;box-shadow:0 1px 3px rgba(0,0,0,.5);font-variant-numeric:tabular-nums;}' +
    '.ir-timer-num.is-urgent{background:#ef4444;color:#fff;}' +
    '.ir-seat-tag{display:inline-flex;align-items:center;gap:4px;padding:1px 6px;border-radius:6px;background:#171C1E;border:1px solid #3F4943;color:#DFE3E6;box-shadow:0 2px 5px rgba(0,0,0,.45);max-width:110px;}' +
    '.ir-seat.active-turn .ir-seat-tag{background:#FACC15;border-color:#FACC15;color:#1F1600;}' +
    '.ir-seat-name{font-size:10px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:68px;}' +
    '.ir-name-short{display:none;}' +
    '.ir-seat-meta{font-size:9px;font-weight:800;padding:0 4px;border-radius:4px;background:rgba(0,0,0,.28);color:inherit;font-variant-numeric:tabular-nums;}' +
    '.ir-seat-meta.is-drop{background:#93000A;color:#FFDAD6;}' +
    '.ir-seat-meta.is-win{background:#2E9E6B;color:#0A0F11;}' +
    '.ir-pile{display:flex;flex-direction:column;align-items:center;gap:2px;}' +
    '.ir-pile-label{font-size:10px;font-weight:700;color:#9CE9C3;text-transform:uppercase;letter-spacing:.4px;}' +
    '.ir-pile-btn{cursor:pointer;position:relative;transition:transform .16s cubic-bezier(.2,0,0,1);border-radius:8px;}' +
    '.ir-pile-btn.can-draw{animation:irPilePulse 1.3s ease-in-out infinite;}' +
    '.ir-pile-btn.can-draw:hover{transform:translateY(-3px);}' +
    '.ir-deck-back{width:52px;height:74px;border-radius:8px;background-color:#193446;background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.07) 0px,rgba(255,255,255,.07) 2px,transparent 2px,transparent 7px);border:2px solid rgba(250,248,243,.85);box-shadow:0 5px 12px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;color:#9CE9C3;font-size:18px;}' +
    '.ir-table-center .pc-card{width:52px;height:74px;background:#FAF8F3 !important;}' +
    '.ir-wild-badge{background:#FACC15;color:#1F1600;font-size:9px;font-weight:800;padding:1px 6px;border-radius:6px;}' +
    '.ir-summary{display:flex;flex-wrap:nowrap;justify-content:center;gap:6px;font-size:11px;font-weight:700;overflow-x:auto;}' +
    '.ir-pill{padding:2px 10px;border-radius:8px;background:#171C1E;border:1px solid #3F4943;color:#DFE3E6;white-space:nowrap;}' +
    '.ir-pill.ok{background:rgba(27,107,77,.45);border-color:#2E9E6B;color:#8AD6B1;}' +
    '.ir-pill.warn{background:rgba(138,100,0,.3);border-color:#FACC15;color:#FACC15;}' +
    '.ir-groups{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:2px;}' +
    '.ir-group{display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 8px;border-radius:10px;background:#171C1E;border:2px solid #4B5563;max-width:100%;}' +
    '.ir-group.g-pure{border-color:#2E9E6B;}' +
    '.ir-group.g-impure{border-color:#4B8DF8;}' +
    '.ir-group.g-set{border-color:#14B8A6;}' +
    '.ir-group-head{display:flex;align-items:center;gap:6px;font-size:10px;font-weight:700;}' +
    '.ir-gbadge{padding:1px 7px;border-radius:6px;font-size:10px;color:#E2E8F0;background:#303638;}' +
    '.ir-gbadge.pure{background:#2E9E6B;color:#0A0F11;}' +
    '.ir-gbadge.impure{background:#4B8DF8;color:#0A0F11;}' +
    '.ir-gbadge.set{background:#14B8A6;color:#0A0F11;}' +
    '.ir-g-cards{display:flex;flex-wrap:wrap;gap:4px;justify-content:center;max-width:100%;}' +
    '.ir-g-cards .pc-card{width:56px;height:80px;background:#FAF8F3 !important;box-shadow:0 6px 14px rgba(0,0,0,.42),0 1px 3px rgba(0,0,0,.3);}' +
    '.ir-card-wrap{position:relative;cursor:pointer;transition:transform .16s cubic-bezier(.2,0,0,1);}' +
    '.ir-card-wrap.is-sel{transform:translateY(-14px);outline:2px solid #FACC15;outline-offset:2px;border-radius:6px;}' +
    '.ir-wild-dot{position:absolute;top:2px;right:2px;width:15px;height:15px;border-radius:50%;background:#FACC15;color:#1F1600;font-size:9px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,.4);pointer-events:none;}' +
    '.ir-actions{position:sticky;bottom:0;z-index:10;display:flex;flex-wrap:wrap;gap:6px;justify-content:center;padding:6px 10px;margin-top:2px;background:rgba(11,11,13,.95);border-top:1px solid rgba(63,73,67,.45);border-radius:10px;}' +
    '.ir-btn{padding:6px 13px;border-radius:9px;border:1px solid #4B5563;background:#2B313A;color:#F8FAFC;font-size:12px;font-weight:700;cursor:pointer;min-height:34px;transition:background .1s,opacity .15s;}' +
    '.ir-btn:hover:not(:disabled){background:#374151;}' +
    '.ir-btn:disabled{opacity:.26;filter:grayscale(.75);cursor:not-allowed;}' +
    '.ir-btn.primary{background:#2563EB;color:#FFFFFF;border-color:#3B82F6;}' +
    '.ir-btn.danger{background:#DC2626;color:#FFFFFF;border-color:#EF4444;}' +
    '.ir-btn.success{background:#16A34A;color:#FFFFFF;border-color:#22C55E;}' +
    '.ir-move-btn{font-size:10px;padding:1px 6px;border-radius:6px;border:1px solid #4B5563;background:#2B313A;color:#F8FAFC;cursor:pointer;}' +
    '.ir-modal-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.68);display:flex;align-items:center;justify-content:center;z-index:60;padding:16px;}' +
    '.ir-modal{width:min(720px,100%);max-height:88vh;overflow-y:auto;background:#171C1E;border:1px solid #3F4943;border-radius:14px;padding:18px;color:#DFE3E6;box-shadow:0 24px 60px rgba(0,0,0,.75);display:flex;flex-direction:column;gap:12px;}' +
    '.ir-modal.ir-confirm-modal{width:min(360px,100%);}' +
    '.ir-modal-head{display:flex;align-items:center;justify-content:space-between;gap:8px;}' +
    '.ir-modal-title{font-size:18px;font-weight:700;color:#FACC15;}' +
    '.ir-reveal-list{display:flex;flex-direction:column;gap:8px;}' +
    '.ir-reveal-card{background:#0F1416;border:1px solid #262B2D;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;}' +
    '.ir-reveal-card.is-win{border-color:#2E9E6B;}' +
    '.ir-reveal-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:13px;}' +
    '.ir-reveal-melds{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}' +
    '.ir-reveal-grp{display:flex;gap:2px;padding:3px 5px;border-radius:6px;background:#171C1E;border:1px solid #3F4943;}' +
    '.ir-reveal-grp.pure{border-color:#2E9E6B;}' +
    '.ir-reveal-grp.impure{border-color:#4B8DF8;}' +
    '.ir-reveal-grp.set{border-color:#14B8A6;}' +
    '.ir-reveal-grp .pc-card{width:34px;height:48px;background:#FAF8F3 !important;font-size:10px;}' +
    '.ir-table-scores{width:100%;border-collapse:collapse;font-size:13px;}' +
    '.ir-table-scores th,.ir-table-scores td{padding:7px 8px;border-bottom:1px solid #262B2D;text-align:left;}' +
    '.ir-table-scores th{color:#BFC9C1;font-size:11px;text-transform:uppercase;letter-spacing:.3px;}' +
    '.ir-table-scores tr.is-lead td{color:#8AD6B1;font-weight:700;}' +
    '@media(max-height:640px){' +
      '.ir-table-rect{min-height:208px;padding:6px 12px;gap:4px;}' +
      '.ir-row-top,.ir-row-bot{min-height:46px;}' +
      '.ir-row-mid{min-height:84px;}' +
      '.ir-deck-back,.ir-table-center .pc-card{width:44px;height:62px;}' +
      '.ir-g-cards .pc-card{width:50px;height:72px;}' +
    '}' +
    '@media(max-width:600px){' +
      '.ir-table-rect{width:96vw;min-height:202px;padding:6px 6px;border-radius:20px;border-width:4px;gap:4px;}' +
      '.ir-row-top,.ir-row-bot{min-height:42px;gap:3px;}' +
      '.ir-row-mid{min-height:82px;gap:4px;}' +
      '.ir-side-col{min-width:46px;}' +
      '.ir-table-center{gap:8px;}' +
      '.ir-deck-back,.ir-table-center .pc-card{width:38px;height:54px;}' +
      '.ir-avatar-box{width:28px;height:28px;}' +
      '.ir-timer-svg{width:28px;height:28px;}' +
      '.ir-avatar{width:22px;height:22px;font-size:12px;}' +
      '.ir-name-full{display:none;}' +
      '.ir-name-short{display:inline;}' +
      '.ir-seat-name{font-size:9px;max-width:40px;}' +
      '.ir-seat-meta{font-size:8px;padding:0 3px;}' +
      '.ir-g-cards .pc-card{width:46px;height:66px;}' +
      '.ir-throw-grid{grid-template-columns:repeat(3,minmax(0,1fr));}' +
    '}';

  var styleInjected = false;
  function ensureStyles() {
    if (styleInjected) return;
    styleInjected = true;
    var st = document.createElement('style');
    st.textContent = STYLES;
    document.head.appendChild(st);
  }

  var REACTIONS = [
    { id: 'laugh', key: 'ir_react_laugh', anim: 'a-wobble' },
    { id: 'cry', key: 'ir_react_cry', anim: 'a-wobble' },
    { id: 'angry', key: 'ir_react_angry', anim: 'a-shake' },
    { id: 'shocked', key: 'ir_react_shocked', anim: 'a-pulse' },
    { id: 'cool', key: 'ir_react_cool', anim: 'a-float' },
    { id: 'love', key: 'ir_react_love', anim: 'a-pulse' },
    { id: 'clap', key: 'ir_react_clap', anim: 'a-wobble' },
    { id: 'fire', key: 'ir_react_fire', anim: 'a-pulse' },
    { id: 'sleepy', key: 'ir_react_sleepy', anim: 'a-float' },
    { id: 'thinking', key: 'ir_react_thinking', anim: 'a-wobble' },
    { id: 'party', key: 'ir_react_party', anim: 'a-pulse' },
    { id: 'facepalm', key: 'ir_react_facepalm', anim: 'a-shake' },
  ];
  var THROWABLE_TABS = [
    { id: 'food', key: 'ir_tab_food' },
    { id: 'drinks_sweets', key: 'ir_tab_drinks_sweets' },
    { id: 'fun', key: 'ir_tab_fun' },
  ];
  var THROWABLES = [
    // Food
    { id: 'egg', tab: 'food', icon: '🥚', key: 'ir_throw_egg', fx: 'egg' },
    { id: 'chicken', tab: 'food', icon: '🍗', key: 'ir_throw_chicken', fx: 'food' },
    { id: 'mutton', tab: 'food', icon: '🍖', key: 'ir_throw_mutton', fx: 'food' },
    { id: 'biryani', tab: 'food', icon: '🍛', key: 'ir_throw_biryani', fx: 'food' },
    { id: 'fish_fry', tab: 'food', icon: '🐟', key: 'ir_throw_fish_fry', fx: 'food' },
    { id: 'parotta', tab: 'food', icon: '🫓', key: 'ir_throw_parotta', fx: 'food' },
    { id: 'samosa', tab: 'food', icon: '🥟', key: 'ir_throw_samosa', fx: 'food' },
    { id: 'pizza', tab: 'food', icon: '🍕', key: 'ir_throw_pizza', fx: 'food' },
    // Drinks and sweets
    { id: 'chai', tab: 'drinks_sweets', icon: '☕', key: 'ir_throw_chai', fx: 'food' },
    { id: 'juice', tab: 'drinks_sweets', icon: '🥤', key: 'ir_throw_juice', fx: 'food' },
    { id: 'ice_cream', tab: 'drinks_sweets', icon: '🍦', key: 'ir_throw_ice_cream', fx: 'food' },
    { id: 'cake', tab: 'drinks_sweets', icon: '🎂', key: 'ir_throw_cake', fx: 'food' },
    { id: 'chocolate', tab: 'drinks_sweets', icon: '🍫', key: 'ir_throw_chocolate', fx: 'food' },
    { id: 'sweet', tab: 'drinks_sweets', icon: '🍬', key: 'ir_throw_sweet', fx: 'food' },
    // Fun
    { id: 'tomato', tab: 'fun', icon: '🍅', key: 'ir_throw_tomato', fx: 'tomato' },
    { id: 'flower', tab: 'fun', icon: '🌸', key: 'ir_throw_flower', fx: 'flower' },
    { id: 'paper_plane', tab: 'fun', icon: '✈️', key: 'ir_throw_paper_plane', fx: 'plane' },
    { id: 'slipper', tab: 'fun', icon: '🩴', key: 'ir_throw_slipper', fx: 'thwack' },
    { id: 'bomb', tab: 'fun', icon: '💣', key: 'ir_throw_bomb', fx: 'bomb' },
    { id: 'bouquet', tab: 'fun', icon: '💐', key: 'ir_throw_bouquet', fx: 'flower' },
    { id: 'crown', tab: 'fun', icon: '👑', key: 'ir_throw_crown', fx: 'crown' },
    { id: 'poop', tab: 'fun', icon: '💩', key: 'ir_throw_poop', fx: 'poop' },
  ];
  var THROWABLE_MAP = {};
  THROWABLES.forEach(function(item) { THROWABLE_MAP[item.id] = item; });

  function loadRecentThrowables() {
    try {
      var raw = localStorage.getItem('ir_recent_throwables');
      var arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      return arr.filter(function(id) { return !!THROWABLE_MAP[id]; }).slice(0, 4);
    } catch (e) { return []; }
  }
  function pushRecentThrowable(id) {
    if (!THROWABLE_MAP[id]) return;
    var next = [id].concat(loadRecentThrowables().filter(function(x) { return x !== id; })).slice(0, 4);
    uiState.recentThrowables = next;
    try { localStorage.setItem('ir_recent_throwables', JSON.stringify(next)); } catch (e) {}
  }

  function loadMutedPlayers() {
    try {
      var raw = localStorage.getItem('ir_muted_players');
      var parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) { return {}; }
  }
  function saveMutedPlayers(map) {
    try { localStorage.setItem('ir_muted_players', JSON.stringify(map || {})); } catch (e) {}
  }

  function renderReactionSvg(id) {
    var inner = '';
    switch (id) {
      case 'laugh':
        inner = '<circle cx="16" cy="16" r="13" fill="#FACC15"/><path d="M9 13q2-3 4 0M19 13q2-3 4 0" stroke="#1F1600" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M9 18q7 8 14 0Z" fill="#7C2D12"/><path d="M11 19.5q5 3 10 0" stroke="#FFF" stroke-width="1.6" fill="none"/>';
        break;
      case 'cry':
        inner = '<circle cx="16" cy="16" r="13" fill="#FACC15"/><path d="M10 13q2 2 4 0M18 13q2 2 4 0" stroke="#1F1600" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M11 22q5-4 10 0" stroke="#1F1600" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M9 16c-2 3-1 6 1 6s2-3-1-6ZM23 16c2 3 1 6-1 6s-2-3 1-6Z" fill="#38BDF8"/>';
        break;
      case 'angry':
        inner = '<circle cx="16" cy="16" r="13" fill="#EF4444"/><path d="M9 11l5 3M23 11l-5 3" stroke="#1F1600" stroke-width="2.2" stroke-linecap="round"/><circle cx="11.5" cy="15" r="1.6" fill="#1F1600"/><circle cx="20.5" cy="15" r="1.6" fill="#1F1600"/><path d="M11 22q5-4 10 0" stroke="#1F1600" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
        break;
      case 'shocked':
        inner = '<circle cx="16" cy="16" r="13" fill="#FACC15"/><circle cx="11.5" cy="13.5" r="2.8" fill="#FFF"/><circle cx="20.5" cy="13.5" r="2.8" fill="#FFF"/><circle cx="11.5" cy="13.5" r="1.2" fill="#111"/><circle cx="20.5" cy="13.5" r="1.2" fill="#111"/><ellipse cx="16" cy="21.5" rx="3" ry="4" fill="#7C2D12"/>';
        break;
      case 'cool':
        inner = '<circle cx="16" cy="16" r="13" fill="#FACC15"/><rect x="6.5" y="10.5" width="8.5" height="5" rx="1.8" fill="#0F172A"/><rect x="17" y="10.5" width="8.5" height="5" rx="1.8" fill="#0F172A"/><path d="M15 12h2" stroke="#0F172A" stroke-width="2"/><path d="M11 20q5 4 10 0" stroke="#1F1600" stroke-width="2" fill="none" stroke-linecap="round"/>';
        break;
      case 'love':
        inner = '<circle cx="16" cy="16" r="13" fill="#FACC15"/><path d="M11.5 16l-2.5-2.5a1.8 1.8 0 0 1 2.5-2.5 1.8 1.8 0 0 1 2.5 2.5Z" fill="#EC4899"/><path d="M20.5 16l-2.5-2.5a1.8 1.8 0 0 1 2.5-2.5 1.8 1.8 0 0 1 2.5 2.5Z" fill="#EC4899"/><path d="M11 20q5 4.5 10 0" stroke="#1F1600" stroke-width="2" fill="none" stroke-linecap="round"/>';
        break;
      case 'clap':
        inner = '<path d="M11 26l-4-8 3-2 4 6 5-10 3 2-5 11Z" fill="#FDE047" stroke="#A16207" stroke-width="1.4"/><path d="M20 26l5-9-3-2-5 9Z" fill="#FACC15" stroke="#A16207" stroke-width="1.4"/><path d="M8 7l2 3M16 4v4M24 7l-2 3" stroke="#FACC15" stroke-width="2" stroke-linecap="round"/>';
        break;
      case 'fire':
        inner = '<path d="M16 3c2 5 7 7 7 14a7 7 0 1 1-14 0c0-4 2.5-7.5 4-9 0 3 1.5 4 2.5 4 1.5-2.5.5-6 .5-9Z" fill="#F97316"/><path d="M16 11c1.5 3 4 4.5 4 8a4 4 0 1 1-8 0c0-2.5 1.5-4 2.5-5 0 1.5 1 2 1.5 2Z" fill="#FACC15"/>';
        break;
      case 'sleepy':
        inner = '<circle cx="16" cy="17" r="12" fill="#FACC15"/><path d="M9.5 16q2 2 4 0M18.5 16q2 2 4 0" stroke="#1F1600" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="16" cy="22" r="2" fill="#7C2D12"/><path d="M21 5h6l-6 6h6" stroke="#93C5FD" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
        break;
      case 'thinking':
        inner = '<circle cx="16" cy="16" r="13" fill="#FACC15"/><path d="M9 11q2.5-2 5 0" stroke="#1F1600" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="11.5" cy="14" r="1.5" fill="#1F1600"/><circle cx="20.5" cy="13.5" r="1.5" fill="#1F1600"/><path d="M12 20h7" stroke="#1F1600" stroke-width="2" stroke-linecap="round"/><path d="M9 27l3-6 2.5 1.5-2.5 5.5Z" fill="#F59E0B" stroke="#78350F" stroke-width="1.2"/>';
        break;
      case 'party':
        inner = '<path d="M6 26l6-14 8 8Z" fill="#A855F7" stroke="#FACC15" stroke-width="1.5"/><circle cx="18" cy="8" r="2" fill="#22C55E"/><circle cx="25" cy="12" r="2" fill="#FACC15"/><circle cx="22" cy="18" r="1.8" fill="#38BDF8"/><path d="M15 11l4-5M21 14l5-2" stroke="#F472B6" stroke-width="2" stroke-linecap="round"/>';
        break;
      default: // facepalm
        inner = '<circle cx="16" cy="16" r="13" fill="#FACC15"/><circle cx="20.5" cy="14" r="1.6" fill="#1F1600"/><path d="M13 21q3-2 7 0" stroke="#1F1600" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="8" y="10" width="7" height="14" rx="3.2" fill="#F59E0B" stroke="#78350F" stroke-width="1.3"/>';
        break;
    }
    return '<svg viewBox="0 0 32 32" aria-hidden="true">' + inner + '</svg>';
  }

  function renderThrowableSvg(id) {
    var item = THROWABLE_MAP[id];
    if (item && item.icon) return '<span class="ir-throw-ico" aria-hidden="true">' + item.icon + '</span>';
    return '<span class="ir-throw-ico" aria-hidden="true">🍅</span>';
  }

  function renderSplashSvg(id) {
    var item = THROWABLE_MAP[id] || { icon: '🍅', fx: 'tomato' };
    if (item.fx === 'egg') {
      return '<svg viewBox="0 0 56 56" width="54" height="54"><path d="M12 20l8-6 6 5 8-5 9 7-5 7H16Z" fill="#FEF3C7" stroke="#D97706" stroke-width="1.6"/><circle cx="28" cy="30" r="8" fill="#FACC15"/><path d="M24 34v13c0 2 3 2 3 0v-9M31 35v10c0 2 3 2 3 0v-8" stroke="#F59E0B" stroke-width="3" stroke-linecap="round"/></svg>';
    }
    if (item.fx === 'tomato') {
      return '<svg viewBox="0 0 56 56" width="54" height="54"><circle cx="28" cy="28" r="12" fill="#EF4444"/><circle cx="13" cy="18" r="4.5" fill="#DC2626"/><circle cx="43" cy="17" r="4" fill="#EF4444"/><circle cx="16" cy="42" r="4" fill="#EF4444"/><circle cx="41" cy="41" r="5" fill="#DC2626"/><circle cx="28" cy="11" r="3.5" fill="#22C55E"/></svg>';
    }
    if (item.fx === 'bomb') {
      return '<svg viewBox="0 0 56 56" width="58" height="58"><circle cx="28" cy="30" r="14" fill="#475569" opacity=".88"/><circle cx="17" cy="22" r="9" fill="#64748B" opacity=".85"/><circle cx="38" cy="23" r="9.5" fill="#94A3B8" opacity=".85"/><circle cx="28" cy="17" r="8" fill="#CBD5E1" opacity=".8"/><path d="M28 16l4 7 7 2-6 5 1 7-6-4-6 4 1-7-6-5 7-2Z" fill="#F97316"/></svg>';
    }
    if (item.fx === 'flower') {
      return '<svg viewBox="0 0 56 56" width="54" height="54"><ellipse cx="14" cy="16" rx="6" ry="3" transform="rotate(-30 14 16)" fill="#F472B6"/><ellipse cx="42" cy="17" rx="6" ry="3" transform="rotate(30 42 17)" fill="#FB7185"/><ellipse cx="16" cy="41" rx="6" ry="3" transform="rotate(25 16 41)" fill="#FB7185"/><ellipse cx="41" cy="41" rx="6" ry="3" transform="rotate(-25 41 41)" fill="#F472B6"/><ellipse cx="28" cy="11" rx="5.5" ry="2.8" fill="#F9A8D4"/><circle cx="28" cy="28" r="6" fill="#FACC15"/></svg>';
    }
    if (item.fx === 'food') {
      return '<span style="font-size:28px;line-height:1;">' + item.icon + '</span><span class="ir-fx-yum">' + esc(t('ir_throw_yum')) + '</span>';
    }
    if (item.fx === 'crown') {
      return '<span style="font-size:30px;line-height:1;filter:drop-shadow(0 0 10px #FACC15);">👑</span><svg viewBox="0 0 48 16" width="44" height="14"><circle cx="10" cy="8" r="2.2" fill="#FDE047"/><circle cx="24" cy="5" r="2.5" fill="#FFF"/><circle cx="38" cy="8" r="2.2" fill="#FDE047"/></svg>';
    }
    if (item.fx === 'poop') {
      return '<span style="font-size:28px;line-height:1;">💩</span><svg viewBox="0 0 48 18" width="44" height="16"><path d="M12 14q3-5 0-10M24 13q3-5 0-10M36 14q3-5 0-10" stroke="#84CC16" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>';
    }
    if (item.fx === 'thwack') {
      return '<span style="font-size:28px;line-height:1;">' + item.icon + '</span><svg viewBox="0 0 48 48" width="44" height="44" style="position:absolute;inset:4px;opacity:.8;"><path d="M24 4l4 11 11-2-6 9 9 7-11 2 1 11-8-8-8 8 1-11-11-2 9-7-6-9 11 2Z" fill="none" stroke="#FACC15" stroke-width="2.2"/></svg>';
    }
    return '<svg viewBox="0 0 48 48" width="50" height="50"><path d="M24 8l3 9 9 3-9 3-3 9-3-9-9-3 9-3Z" fill="#7DD3FC"/><circle cx="13" cy="13" r="2.5" fill="#E0F2FE"/><circle cx="36" cy="34" r="2.5" fill="#38BDF8"/></svg>';
  }

  function renderFireworkSvg(paletteIdx) {
    var palettes = [
      ['#FACC15', '#FB7185', '#38BDF8'],
      ['#4ADE80', '#FDE047', '#F472B6'],
      ['#38BDF8', '#A78BFA', '#FACC15'],
    ];
    var p = palettes[paletteIdx % palettes.length];
    return '<svg viewBox="0 0 64 64" aria-hidden="true">' +
      '<circle cx="32" cy="32" r="3.5" fill="' + p[0] + '"/>' +
      '<path d="M32 6v14M32 44v14M6 32h14M44 32h14" stroke="' + p[0] + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M13 13l10 10M41 41l10 10M51 13L41 23M23 41L13 51" stroke="' + p[1] + '" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="32" cy="5" r="2.6" fill="' + p[2] + '"/><circle cx="32" cy="59" r="2.6" fill="' + p[2] + '"/>' +
      '<circle cx="5" cy="32" r="2.6" fill="' + p[1] + '"/><circle cx="59" cy="32" r="2.6" fill="' + p[1] + '"/>' +
      '<circle cx="12" cy="12" r="2.2" fill="' + p[0] + '"/><circle cx="52" cy="52" r="2.2" fill="' + p[0] + '"/>' +
      '<circle cx="52" cy="12" r="2.2" fill="' + p[2] + '"/><circle cx="12" cy="52" r="2.2" fill="' + p[2] + '"/>' +
    '</svg>';
  }

  var uiState = {
    selectedIds: {},
    groups: [],
    lastHandKey: '',
    showScoresModal: false,
    resultDismissedForRound: null,
    syncedEndRound: null,
    timerInterval: null,
    lastState: null,
    lastMyIdx: 0,
    wasMyTurn: false,
    lastTickSec: null,
    confirmAction: null,
    lastWrongShowKey: null,
    lastWinnerFxKey: null,
    celebrationKey: null,
    celebrationDone: false,
    celebrationTimer: null,
    openTray: false,
    seatPopoverIdx: null,
    throwTab: 'food',
    recentThrowables: loadRecentThrowables(),
    mutedPlayers: loadMutedPlayers(),
    lastReactSentAt: 0,
  };

  function syncGroupsWithHand(hand) {
    var byId = {};
    hand.forEach(function(c) { byId[c.id] = c; });
    var newGroups = [];
    var seen = {};
    uiState.groups.forEach(function(g) {
      var filtered = g.filter(function(id) {
        if (byId[id] && !seen[id]) { seen[id] = true; return true; }
        return false;
      });
      if (filtered.length > 0) newGroups.push(filtered);
    });
    var added = [];
    hand.forEach(function(c) { if (!seen[c.id]) added.push(c.id); });
    if (added.length > 0) {
      if (newGroups.length === 0) newGroups.push(added);
      else newGroups[newGroups.length - 1] = newGroups[newGroups.length - 1].concat(added);
    }
    uiState.groups = newGroups;
    Object.keys(uiState.selectedIds).forEach(function(id) { if (!byId[id]) delete uiState.selectedIds[id]; });
  }

  function renderCard(card, wildRank, selected, size) {
    var html = window.CardUI
      ? window.CardUI.render(card, { size: size || 'md', selected: selected })
      : '<div class="pc-card">' + esc(card ? card.rank + card.suit : '') + '</div>';
    if (card && isWild(card, wildRank)) {
      return '<div class="ir-card-wrap' + (selected ? ' is-sel' : '') + '" data-cid="' + esc(card.id) + '">' +
        html + '<span class="ir-wild-dot" title="Wild Joker">J</span></div>';
    }
    return '<div class="ir-card-wrap' + (selected ? ' is-sel' : '') + '" data-cid="' + esc(card ? card.id : '') + '">' + html + '</div>';
  }

  function playerName(i) {
    return typeof window.getPlayerName === 'function' ? window.getPlayerName(i) : ('P' + (i + 1));
  }

  function playerInfo(i) {
    if (Array.isArray(window.gamePlayers)) {
      for (var k = 0; k < window.gamePlayers.length; k++) {
        var p = window.gamePlayers[k];
        if (p && p.index === i) return p;
      }
    }
    return null;
  }

  function playerAvatar(i) {
    var p = playerInfo(i);
    if (p) return p.avatar || (p.isBot ? '🤖' : '😊');
    return '😊';
  }

  function isLocalHost(myIdx) {
    if (Array.isArray(window.gamePlayers)) {
      for (var k = 0; k < window.gamePlayers.length; k++) {
        var p = window.gamePlayers[k];
        if (p && p.index === myIdx && !p.isBot) return !!p.isHost;
      }
    }
    return false;
  }

  var stageObserverBound = false;
  function applyDarkShell() {
    var stage = document.getElementById('gameStage');
    var pb = document.getElementById('playerBar');
    if (pb) pb.style.display = 'none';
    if (stage) {
      stage.classList.add('ir-active');
      document.body.classList.toggle('ir-dark', stage.style.display !== 'none');
      if (!stageObserverBound && window.MutationObserver) {
        stageObserverBound = true;
        new MutationObserver(function() {
          var isIr = stage.classList.contains('ir-active') && stage.style.display !== 'none' && !!stage.querySelector('.ir-wrap');
          document.body.classList.toggle('ir-dark', isIr);
          if (!isIr) stopTitleFlash();
        }).observe(stage, { attributes: true, attributeFilter: ['style'], childList: true });
      }
    }
  }

  function updateCountdownDOM(state, myIdx) {
    if (!state || state.winner !== null || !state.turnDeadline || !state.turnDuration) return;
    var remMs = Math.max(0, state.turnDeadline - Date.now());
    var remSec = Math.ceil(remMs / 1000);
    var frac = Math.max(0, Math.min(1, remMs / (state.turnDuration * 1000)));
    var circ = 2 * Math.PI * 15;
    var offset = circ * (1 - frac);
    var urgent = remSec <= 10;
    var isMyTurn = state.currentPlayer === myIdx && !(state.dropped && state.dropped[myIdx]);

    var fg = document.getElementById('irTimerRingFg');
    if (fg) {
      fg.style.strokeDashoffset = offset.toFixed(2);
      fg.classList.toggle('is-urgent', urgent);
    }
    var num = document.getElementById('irTimerNum');
    if (num) {
      num.textContent = remSec + 's';
      num.classList.toggle('is-urgent', urgent);
    }

    var pill = document.getElementById('irTurnPill');
    if (pill) {
      if (state.phase === 'arrange') {
        var submitted = !!(state.submitted && state.submitted[myIdx]) || !!(state.dropped && state.dropped[myIdx]);
        var arrSpan = document.getElementById('irTurnText');
        if (arrSpan) {
          arrSpan.textContent = submitted
            ? tf('ir_arrange_submitted', remSec)
            : tf('ir_arrange_banner', playerName(state.declarer), remSec);
        }
        pill.classList.toggle('is-urgent', !submitted && urgent);
      } else if (isMyTurn) {
        pill.classList.toggle('is-urgent', urgent);
      } else {
        var waitSpan = document.getElementById('irTurnText');
        if (waitSpan) waitSpan.textContent = 'Waiting for ' + playerName(state.currentPlayer) + '... (' + remSec + 's)';
      }
    }

    if (isMyTurn && urgent && remSec > 0 && uiState.lastTickSec !== remSec) {
      uiState.lastTickSec = remSec;
      playUrgentTick();
    }
  }

  function init(containerEl) {
    ensureStyles();
    applyDarkShell();
    bindVisibilityListener();
    requestNotifPermissionOnce();
    uiState.selectedIds = {};
    uiState.groups = [];
    uiState.lastHandKey = '';
    uiState.showScoresModal = false;
    uiState.resultDismissedForRound = null;
    uiState.syncedEndRound = null;
    uiState.wasMyTurn = false;
    uiState.lastTickSec = null;
    uiState.confirmAction = null;
    uiState.lastWrongShowKey = null;
    uiState.lastWinnerFxKey = null;
    uiState.celebrationKey = null;
    uiState.celebrationDone = false;
    if (uiState.celebrationTimer) { clearTimeout(uiState.celebrationTimer); uiState.celebrationTimer = null; }
    stopSkyCelebration();
    uiState.openTray = false;
    uiState.seatPopoverIdx = null;
    uiState.recentThrowables = loadRecentThrowables();
    uiState.mutedPlayers = loadMutedPlayers();
    stopTitleFlash();
    if (uiState.timerInterval) clearInterval(uiState.timerInterval);
    uiState.timerInterval = setInterval(function() {
      if (uiState.lastState) updateCountdownDOM(uiState.lastState, uiState.lastMyIdx);
    }, 250);
  }

  var skyAnimRaf = null;
  function stopSkyCelebration() {
    if (skyAnimRaf) { cancelAnimationFrame(skyAnimRaf); skyAnimRaf = null; }
    var c = document.getElementById('irSkyFxCanvas');
    if (c && c.parentNode) c.parentNode.removeChild(c);
  }

  function startSkyCelebration(durationMs, withConfetti) {
    stopSkyCelebration();
    if (isAnimsHidden() || isReducedMotion()) return;
    if (typeof document.createElement !== 'function') return;
    playWinnerFireworksSound();

    var canvas = document.createElement('canvas');
    canvas.id = 'irSkyFxCanvas';
    canvas.className = 'ir-sky-canvas';
    document.body.appendChild(canvas);
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;

    var colors = ['#FACC15', '#FB7185', '#38BDF8', '#4ADE80', '#C084FC', '#FB923C', '#FDE047'];
    var rockets = [];
    var sparks = [];
    var confetti = [];
    var startTs = Date.now();
    var lastSpawn = 0;

    function computeZones() {
      var W = window.innerWidth || 1000;
      var H = window.innerHeight || 600;
      var tbl = document.querySelector('#boardArea .ir-table-rect');
      var tr = tbl ? tbl.getBoundingClientRect() : { left: W * 0.15, right: W * 0.85, top: 100, bottom: 360 };
      var leftGap = tr.left;
      var rightGap = W - tr.right;
      if (W > 640 && leftGap >= 64 && rightGap >= 64) {
        return [
          { x0: 12, x1: leftGap - 12, yTop: 48, yBot: Math.min(H - 20, tr.bottom + 40), launchY: Math.min(H - 16, tr.bottom + 30) },
          { x0: tr.right + 12, x1: W - 12, yTop: 48, yBot: Math.min(H - 20, tr.bottom + 40), launchY: Math.min(H - 16, tr.bottom + 30) },
        ];
      }
      var zones = [];
      if (tr.top >= 46) {
        zones.push({ x0: 14, x1: W - 14, yTop: 8, yBot: Math.max(36, tr.top - 8), launchY: Math.max(40, tr.top - 6) });
      }
      var act = document.querySelector('#boardArea .ir-actions');
      var actRect = act ? act.getBoundingClientRect() : null;
      var grp = document.querySelector('#boardArea .ir-groups');
      var grpRect = grp ? grp.getBoundingClientRect() : null;
      var botStart = actRect ? Math.min(H - 8, actRect.bottom + 6) : Math.min(H - 8, tr.bottom + 6);
      if (H - botStart >= 36) {
        zones.push({ x0: 14, x1: W - 14, yTop: botStart, yBot: H - 8, launchY: H - 8 });
      } else if (grpRect && grpRect.top - tr.bottom >= 28) {
        zones.push({ x0: 14, x1: W - 14, yTop: tr.bottom + 4, yBot: grpRect.top - 4, launchY: grpRect.top - 4 });
      }
      return zones.length > 0 ? zones : [{ x0: 14, x1: W - 14, yTop: 8, yBot: Math.max(48, tr.top - 4), launchY: Math.max(44, tr.top - 2) }];
    }

    function spawnRocket(zones) {
      var z = zones[Math.floor(Math.random() * zones.length)];
      if (!z || z.x1 <= z.x0 + 10) return;
      var tx = z.x0 + 10 + Math.random() * (z.x1 - z.x0 - 20);
      var ty = z.yTop + Math.random() * Math.max(18, (z.yBot - z.yTop) * 0.48);
      var sy = z.launchY;
      var col = colors[Math.floor(Math.random() * colors.length)];
      rockets.push({ x: tx, y: sy, vx: (Math.random() - 0.5) * 0.8, vy: -Math.max(4.5, (sy - ty) / 22), targetY: ty, col: col, trail: [], zone: z });
    }

    function burstRocket(rk) {
      var count = 26;
      for (var i = 0; i < count; i++) {
        var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
        var spd = 1.6 + Math.random() * 2.8;
        var col = Math.random() < 0.35 ? colors[Math.floor(Math.random() * colors.length)] : rk.col;
        sparks.push({ x: rk.x, y: rk.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1, decay: 0.018 + Math.random() * 0.015, col: col, zone: rk.zone });
      }
    }

    function spawnConfettiBatch(zones) {
      zones.forEach(function(z) {
        if (!z || z.x1 <= z.x0 + 10) return;
        for (var i = 0; i < 3; i++) {
          confetti.push({
            x: z.x0 + Math.random() * (z.x1 - z.x0),
            y: z.yTop - 6,
            vx: (Math.random() - 0.5) * 1.6,
            vy: 1.4 + Math.random() * 1.8,
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.2,
            w: 6 + Math.random() * 4,
            h: 4 + Math.random() * 3,
            col: colors[Math.floor(Math.random() * colors.length)],
            zone: z,
          });
        }
      });
    }

    function step() {
      if (!document.body.contains(canvas)) return;
      var W = window.innerWidth || 1000;
      var H = window.innerHeight || 600;
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      ctx.clearRect(0, 0, W, H);

      var now = Date.now();
      var elapsed = now - startTs;
      var zones = computeZones();

      if (elapsed < durationMs - 650 && now - lastSpawn > 360) {
        lastSpawn = now;
        spawnRocket(zones);
        if (withConfetti) spawnConfettiBatch(zones);
      }

      for (var r = rockets.length - 1; r >= 0; r--) {
        var rk = rockets[r];
        rk.trail.push({ x: rk.x, y: rk.y });
        if (rk.trail.length > 8) rk.trail.shift();
        rk.x += rk.vx;
        rk.y += rk.vy;
        rk.vy *= 0.96;
        for (var tIdx = 0; tIdx < rk.trail.length; tIdx++) {
          var tp = rk.trail[tIdx];
          ctx.globalAlpha = (tIdx + 1) / rk.trail.length * 0.7;
          ctx.fillStyle = rk.col;
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(rk.x, rk.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
        if (rk.y <= rk.targetY || rk.vy > -0.7) {
          burstRocket(rk);
          rockets.splice(r, 1);
        }
      }

      for (var s = sparks.length - 1; s >= 0; s--) {
        var sp = sparks[s];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.055;
        sp.vx *= 0.985;
        sp.life -= sp.decay;
        if (sp.life <= 0) { sparks.splice(s, 1); continue; }
        if (sp.x < sp.zone.x0 - 8 || sp.x > sp.zone.x1 + 8 || sp.y < 0 || sp.y > H) continue;
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.fillStyle = sp.col;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      for (var c = confetti.length - 1; c >= 0; c--) {
        var cf = confetti[c];
        cf.x += cf.vx;
        cf.y += cf.vy;
        cf.rot += cf.vr;
        if (cf.y > cf.zone.yBot + 20 || cf.x < cf.zone.x0 - 10 || cf.x > cf.zone.x1 + 10) {
          confetti.splice(c, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.translate(cf.x, cf.y);
        ctx.rotate(cf.rot);
        ctx.fillStyle = cf.col;
        ctx.fillRect(-cf.w / 2, -cf.h / 2, cf.w, cf.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      if (elapsed < durationMs + 1400 || rockets.length > 0 || sparks.length > 0 || confetti.length > 0) {
        skyAnimRaf = requestAnimationFrame(step);
      } else {
        stopSkyCelebration();
      }
    }
    skyAnimRaf = requestAnimationFrame(step);
  }

  function spawnReactionFx(fromIndex, emojiId) {
    if (isAnimsHidden()) return;
    if (uiState.mutedPlayers && uiState.mutedPlayers[fromIndex]) return;
    var fxLayer = document.getElementById('irFxLayer');
    var rootEl = document.getElementById('irTableStage');
    if (!fxLayer) return;
    var seatAvatar = document.querySelector('#boardArea .ir-seat[data-seat-idx="' + fromIndex + '"] .ir-avatar');
    if (!seatAvatar) return;
    var fxRect = fxLayer.getBoundingClientRect();
    var avRect = seatAvatar.getBoundingClientRect();
    if (fxRect.width === 0 || avRect.width === 0) return;

    var rx = avRect.left - fxRect.left + avRect.width / 2;
    var ry = Math.max(40, avRect.top - fxRect.top + 4);
    var meta = REACTIONS.filter(function(r) { return r.id === emojiId; })[0] || REACTIONS[0];

    var node = document.createElement('div');
    node.className = 'ir-fx-emoji ' + (isReducedMotion() ? '' : meta.anim);
    node.style.left = rx + 'px';
    node.style.top = ry + 'px';
    node.innerHTML = '<div class="ir-fx-emoji-badge">' + renderReactionSvg(emojiId) + '</div>';
    fxLayer.appendChild(node);
    playReactionSound(emojiId);
    setTimeout(function() { if (node.parentNode) node.parentNode.removeChild(node); }, isReducedMotion() ? 1500 : 3000);
  }

  function spawnThrowableFx(fromIndex, targetIndex, throwableId) {
    if (isAnimsHidden()) return;
    if (uiState.mutedPlayers && uiState.mutedPlayers[fromIndex]) return;
    var fxLayer = document.getElementById('irFxLayer');
    if (!fxLayer) return;
    var fromAv = document.querySelector('#boardArea .ir-seat[data-seat-idx="' + fromIndex + '"] .ir-avatar');
    var toAv = document.querySelector('#boardArea .ir-seat[data-seat-idx="' + targetIndex + '"] .ir-avatar');
    if (!fromAv || !toAv) return;
    var fxRect = fxLayer.getBoundingClientRect();
    var fRect = fromAv.getBoundingClientRect();
    var tRect = toAv.getBoundingClientRect();
    if (fxRect.width === 0 || fRect.width === 0 || tRect.width === 0) return;

    var sx = fRect.left - fxRect.left + fRect.width / 2;
    var sy = fRect.top - fxRect.top + fRect.height / 2;
    var tx = tRect.left - fxRect.left + tRect.width / 2;
    var ty = tRect.top - fxRect.top + tRect.height / 2;

    var reduced = isReducedMotion();
    var itemMeta = THROWABLE_MAP[throwableId] || { icon: '🍅', fx: 'tomato' };
    var fromShort = playerName(fromIndex).trim().split(/\s+/)[0] || playerName(fromIndex);
    var toShort = playerName(targetIndex).trim().split(/\s+/)[0] || playerName(targetIndex);

    function showRouteBadge() {
      var rb = document.createElement('div');
      rb.className = 'ir-fx-route';
      rb.style.left = Math.max(54, Math.min(fxRect.width - 54, tx)) + 'px';
      rb.style.top = Math.max(24, ty - 14) + 'px';
      rb.textContent = tf('ir_throw_route', fromShort, toShort);
      fxLayer.appendChild(rb);
      setTimeout(function() { if (rb.parentNode) rb.parentNode.removeChild(rb); }, 1350);
    }

    if (reduced) {
      showRouteBadge();
      return;
    }

    playThrowableSound(throwableId, false);

    function showSplash() {
      playThrowableSound(throwableId, true);
      showRouteBadge();
      var sp = document.createElement('div');
      sp.className = 'ir-fx-splash fx-' + (itemMeta.fx || 'tomato');
      sp.style.left = tx + 'px';
      sp.style.top = ty + 'px';
      sp.innerHTML = renderSplashSvg(throwableId);
      fxLayer.appendChild(sp);
      setTimeout(function() { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 950);
    }

    var fly = document.createElement('div');
    fly.className = 'ir-fx-throw';
    fly.innerHTML = renderThrowableSvg(throwableId);
    fxLayer.appendChild(fly);

    var mx = (sx + tx) / 2;
    var my = Math.min(sy, ty) - 42;
    var angle = throwableId === 'paper_plane'
      ? Math.round(Math.atan2(ty - sy, tx - sx) * 180 / Math.PI)
      : 360;
    var startAngle = throwableId === 'paper_plane' ? angle : 0;

    if (typeof fly.animate === 'function') {
      var anim = fly.animate([
        { transform: 'translate(' + (sx - 17) + 'px,' + (sy - 17) + 'px) scale(.78) rotate(' + startAngle + 'deg)' },
        { transform: 'translate(' + (mx - 17) + 'px,' + (my - 17) + 'px) scale(1.22) rotate(' + (throwableId === 'paper_plane' ? startAngle : 180) + 'deg)', offset: 0.5 },
        { transform: 'translate(' + (tx - 17) + 'px,' + (ty - 17) + 'px) scale(1) rotate(' + angle + 'deg)' }
      ], { duration: 480, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'forwards' });
      anim.onfinish = function() {
        if (fly.parentNode) fly.parentNode.removeChild(fly);
        showSplash();
      };
    } else {
      fly.style.transform = 'translate(' + (sx - 17) + 'px,' + (sy - 17) + 'px)';
      fly.style.transition = 'transform .46s ease-out';
      void fly.offsetWidth;
      fly.style.transform = 'translate(' + (tx - 17) + 'px,' + (ty - 17) + 'px)';
      setTimeout(function() {
        if (fly.parentNode) fly.parentNode.removeChild(fly);
        showSplash();
      }, 480);
    }
  }

  window._onRummySocialEvent = function(msg) {
    if (!msg) return;
    if (msg.type === 'room_reaction') {
      spawnReactionFx(msg.fromIndex, msg.emojiId);
    } else if (msg.type === 'room_throwable') {
      spawnThrowableFx(msg.fromIndex, msg.targetIndex, msg.throwableId);
    } else if (msg.type === 'room_social_settings') {
      if (uiState.lastState) {
        var container = document.getElementById('boardArea');
        if (container) render(uiState.lastState, container, uiState.lastMyIdx, uiState.lastState.winner);
      }
    }
  };

  window._onRummyHideAnimsChange = function(hidden) {
    if (hidden) {
      var fx = document.getElementById('irFxLayer');
      if (fx) fx.innerHTML = '';
      stopSkyCelebration();
    }
  };

  function buildSeatHtml(seatIdx, state, myIdx, hasTimer, remSec, frac, isUrgent, circ) {
    var pInfo = playerInfo(seatIdx);
    var fullName = (pInfo && pInfo.awayBot) ? t('ir_bot_away') : playerName(seatIdx);
    var shortName = fullName.trim().split(/\s+/)[0] || fullName;
    var av = playerAvatar(seatIdx);
    var active = state.winner === null && state.currentPlayer === seatIdx;
    var isWinnerSeat = state.winner !== null && state.winner === seatIdx;
    var dropped = state.dropped && state.dropped[seatIdx];
    var isOffline = !!(pInfo && pInfo.offline && !pInfo.awayBot);
    var isMuted = !!(uiState.mutedPlayers && uiState.mutedPlayers[seatIdx]);
    var isMe = seatIdx === myIdx;
    var cnt = state.hands[seatIdx] ? state.hands[seatIdx].length : 0;
    var cls = 'ir-seat' + (active ? ' active-turn' : '') + (isWinnerSeat ? ' is-winner-seat' : '') + (isMe ? ' is-me' : '') + (!isMe ? ' is-clickable' : '') + (dropped ? ' is-dropped' : '');

    var metaCls = 'ir-seat-meta';
    var metaText = String(cnt);
    if (state.winner !== null) {
      var sc = state.scores ? (state.scores[seatIdx] || 0) : 0;
      metaText = (seatIdx === state.winner ? '🏆 ' : '') + sc + 'p';
      if (seatIdx === state.winner) metaCls += ' is-win';
      else if (dropped) metaCls += ' is-drop';
    } else if (state.wrongShow && state.wrongShow[seatIdx]) {
      metaText = 'WRONG (+80)';
      metaCls += ' is-drop';
    } else if (dropped) {
      metaText = 'DROP';
      metaCls += ' is-drop';
    } else if (isOffline) {
      metaText = cnt + ' · ' + t('ir_offline_tag');
    }

    var timerSvg = '';
    var timerBadge = '';
    if (active && hasTimer) {
      timerSvg = '<svg class="ir-timer-svg" viewBox="0 0 36 36">' +
        '<circle class="ir-timer-bg" cx="18" cy="18" r="15"></circle>' +
        '<circle id="irTimerRingFg" class="ir-timer-fg' + (isUrgent ? ' is-urgent' : '') + '" cx="18" cy="18" r="15" stroke-dasharray="' + circ.toFixed(2) + '" stroke-dashoffset="' + (circ * (1 - frac)).toFixed(2) + '"></circle>' +
      '</svg>';
      timerBadge = '<span id="irTimerNum" class="ir-timer-num' + (isUrgent ? ' is-urgent' : '') + '">' + remSec + 's</span>';
    }

    return '<div class="' + cls + '" data-seat-idx="' + seatIdx + '"' + (!isMe ? ' role="button" tabindex="0"' : '') + '>' +
      '<div class="ir-avatar-row">' +
        '<div class="ir-avatar-box">' + timerSvg + '<div class="ir-avatar">' + esc(av) + '</div></div>' +
        timerBadge +
      '</div>' +
      '<div class="ir-seat-tag">' +
        (isMuted ? '<span class="ir-seat-mute" title="Muted">🔇</span>' : '') +
        '<span class="ir-seat-name"><span class="ir-name-full">' + esc(fullName) + '</span><span class="ir-name-short">' + esc(shortName) + '</span></span>' +
        '<span class="' + metaCls + '">' + esc(metaText) + '</span>' +
      '</div>' +
    '</div>';
  }

  function render(state, container, myIdx, winner) {
    ensureStyles();
    applyDarkShell();
    bindVisibilityListener();
    uiState.lastState = state;
    uiState.lastMyIdx = myIdx;

    var isSpectator = myIdx < 0 || !state.hands || !state.hands[myIdx];
    var anchorIdx = isSpectator ? 0 : myIdx;
    var myHand = isSpectator ? [] : state.hands[myIdx];
    var handKey = myHand.map(function(c) { return c.id; }).join(',');
    if (uiState.groups.length === 0 && myHand.length > 0) {
      uiState.groups = autoGroupHand(myHand, state.wildRank);
    } else if (handKey !== uiState.lastHandKey) {
      syncGroupsWithHand(myHand);
    }
    uiState.lastHandKey = handKey;

    if (state.winner === null) {
      uiState.resultDismissedForRound = null;
      uiState.syncedEndRound = null;
      uiState.lastWinnerFxKey = null;
      uiState.celebrationKey = null;
      uiState.celebrationDone = false;
      if (uiState.celebrationTimer) { clearTimeout(uiState.celebrationTimer); uiState.celebrationTimer = null; }
      stopSkyCelebration();
    } else if (uiState.syncedEndRound !== (state.roundNumber || 1) && state.playerMelds && state.playerMelds[myIdx] && !state.playerMelds[myIdx].dropped) {
      uiState.syncedEndRound = state.roundNumber || 1;
      var pm = state.playerMelds[myIdx];
      var scoredGroups = (pm.groups || []).map(function(g) { return g.map(function(c) { return c.id; }); });
      if (pm.ungrouped && pm.ungrouped.length > 0) {
        scoredGroups.push(pm.ungrouped.map(function(c) { return c.id; }));
      }
      if (scoredGroups.length > 0) uiState.groups = scoredGroups;
    }

    var byId = {};
    myHand.forEach(function(c) { byId[c.id] = c; });

    if (state.lastAction && state.lastAction.type === 'wrong_show') {
      var wsKey = (state.roundNumber || 1) + ':' + state.lastAction.player + ':' + (state.turnCounts ? state.turnCounts[state.lastAction.player] : 0);
      if (uiState.lastWrongShowKey !== wsKey) {
        uiState.lastWrongShowKey = wsKey;
        if (typeof window.showToast === 'function') {
          window.showToast(tf('ir_wrong_show_msg', playerName(state.lastAction.player)));
        }
      }
    }

    var isMyTurn = !isSpectator && state.winner === null && state.phase !== 'arrange' && state.currentPlayer === myIdx && !state.dropped[myIdx];
    var isArrangePhase = state.winner === null && state.phase === 'arrange';
    var myArrangePending = !isSpectator && isArrangePhase && !(state.dropped && state.dropped[myIdx]) && !(state.submitted && state.submitted[myIdx]);
    var canDraw = isMyTurn && state.phase === 'draw';
    var canDiscard = isMyTurn && state.phase === 'discard';
    var numPlayers = state.hands ? state.hands.length : 0;
    var hostUser = isLocalHost(myIdx);

    if (isMyTurn && !uiState.wasMyTurn) {
      uiState.wasMyTurn = true;
      uiState.lastTickSec = null;
      playTurnChime();
      if (navigator && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate([80, 40, 80]); } catch (e) {}
      }
      if (document.hidden) {
        sendBackgroundTurnNotification();
      }
    } else if (!isMyTurn) {
      uiState.wasMyTurn = false;
      uiState.lastTickSec = null;
      stopTitleFlash();
    }

    var hasTimer = state.winner === null && state.turnDeadline > 0 && state.turnDuration > 0;
    var remSec = hasTimer ? Math.ceil(Math.max(0, state.turnDeadline - Date.now()) / 1000) : 0;
    var frac = hasTimer ? Math.max(0, Math.min(1, (state.turnDeadline - Date.now()) / (state.turnDuration * 1000))) : 1;
    var isUrgent = hasTimer && remSec <= 10;

    // 1. Single Status Banner / Winner Banner Above Table
    var isMatchWin = state.winner !== null && state.matchWinner != null;
    var celebKey = state.winner !== null ? ((state.roundNumber || 1) + ':' + state.winner + ':' + (isMatchWin ? state.matchWinner : '')) : null;
    var triggerCelebration = false;
    if (state.winner !== null && uiState.celebrationKey !== celebKey) {
      uiState.celebrationKey = celebKey;
      uiState.celebrationDone = false;
      if (uiState.celebrationTimer) clearTimeout(uiState.celebrationTimer);
      triggerCelebration = true;
      var celebMs = isMatchWin ? 8000 : 5000;
      uiState.celebrationTimer = setTimeout(function() {
        uiState.celebrationDone = true;
        uiState.celebrationTimer = null;
        stopSkyCelebration();
        if (uiState.lastState && uiState.lastState.winner !== null) {
          render(uiState.lastState, container, uiState.lastMyIdx, uiState.lastState.winner);
        }
      }, celebMs);
    }

    var turnText = '';
    var pillCls = 'ir-banner-pill ';
    var bannerHtml = '';
    if (state.winner !== null) {
      var wIdx = isMatchWin ? state.matchWinner : state.winner;
      var wName = playerName(wIdx);
      var wAv = playerAvatar(wIdx);
      var meWon = wIdx === myIdx;
      var wHeadline = isMatchWin
        ? ('👑 ' + tf('ir_win_match_banner', wName))
        : ('🏆 ' + tf('ir_win_round_banner', wName));
      bannerHtml = '<div class="ir-turn-bar">' +
        '<div id="irWinnerBanner" class="ir-winner-banner' + (meWon ? ' is-me-win' : '') + '">' +
          '<div class="ir-fw-crest">' + renderFireworkSvg(0) + '</div>' +
          '<div class="ir-winner-copy">' +
            '<span class="ir-winner-title">' + esc(wHeadline) + '</span>' +
            (!uiState.celebrationDone ? '<span class="ir-winner-sub">' + esc(t('ir_win_tap_skip')) + '</span>' : '') +
          '</div>' +
          '<div class="ir-fw-crest">' + renderFireworkSvg(1) + '</div>' +
        '</div>' +
      '</div>';
    } else {
      if (isSpectator) {
        turnText = t('ir_spectator_banner');
        pillCls += 'is-wait';
      } else if (isArrangePhase) {
        turnText = myArrangePending
          ? tf('ir_arrange_banner', playerName(state.declarer), remSec)
          : tf('ir_arrange_submitted', remSec);
        pillCls += myArrangePending ? (isUrgent ? 'is-mine is-urgent' : 'is-mine') : 'is-wait';
      } else if (state.dropped && state.dropped[myIdx]) {
        turnText = ((state.wrongShow && state.wrongShow[myIdx]) ? t('ir_wrong_show_badge') : 'Dropped (' + (state.scores[myIdx] || 20) + ' pts)') + ' — Waiting for ' + playerName(state.currentPlayer) + '...';
        pillCls += 'is-wait';
      } else if (isMyTurn) {
        turnText = canDraw ? 'Your turn - draw a card' : 'Your turn - discard or declare';
        pillCls += isUrgent ? 'is-mine is-urgent' : 'is-mine';
      } else {
        turnText = 'Waiting for ' + playerName(state.currentPlayer) + '...' + (hasTimer ? ' (' + remSec + 's)' : '');
        pillCls += 'is-wait';
      }
      bannerHtml = '<div class="ir-turn-bar">' +
        '<div id="irTurnPill" class="' + pillCls + '">' +
          '<span class="ir-banner-dot"></span><span id="irTurnText">' + esc(turnText) + '</span>' +
        '</div>' +
      '</div>';
    }

    // 2. Seats distributed cleanly inside the rounded rectangle
    var circ = 2 * Math.PI * 15;
    var oppSeats = [];
    for (var k = 1; k < numPlayers; k++) {
      oppSeats.push((anchorIdx + k) % numPlayers);
    }

    var leftSeats = [];
    var topSeats = [];
    var rightSeats = [];
    if (numPlayers <= 5) {
      topSeats = oppSeats.slice();
    } else {
      var sideCount = numPlayers >= 8 ? 2 : 1;
      leftSeats = oppSeats.slice(0, sideCount).reverse();
      topSeats = oppSeats.slice(sideCount, oppSeats.length - sideCount);
      rightSeats = oppSeats.slice(oppSeats.length - sideCount);
    }

    var topHtml = '<div class="ir-row-top">' +
      topSeats.map(function(idx) { return buildSeatHtml(idx, state, myIdx, hasTimer, remSec, frac, isUrgent, circ); }).join('') +
    '</div>';

    var leftHtml = '<div class="ir-side-col left">' +
      leftSeats.map(function(idx) { return buildSeatHtml(idx, state, myIdx, hasTimer, remSec, frac, isUrgent, circ); }).join('') +
    '</div>';

    var rightHtml = '<div class="ir-side-col right">' +
      rightSeats.map(function(idx) { return buildSeatHtml(idx, state, myIdx, hasTimer, remSec, frac, isUrgent, circ); }).join('') +
    '</div>';

    var botHtml = '<div class="ir-row-bot">' +
      (numPlayers > 0 ? buildSeatHtml(anchorIdx, state, myIdx, hasTimer, remSec, frac, isUrgent, circ) : '') +
    '</div>';

    // 3. Center Table Piles (Wild, Deck, Open Discard)
    var topDiscard = (state.discard && state.discard.length > 0) ? state.discard[state.discard.length - 1] : null;
    var deckCount = state.deck ? state.deck.length : 0;

    var wildHtml = '<div class="ir-pile">' +
      '<div class="ir-pile-label">Wild</div>' +
      '<div>' + renderCard(state.wildCard, state.wildRank, false, 'md') + '</div>' +
      '<span class="ir-wild-badge">' + esc(state.wildRank) + '</span>' +
    '</div>';

    var deckHtml = '<div class="ir-pile">' +
      '<div class="ir-pile-label">Deck (' + deckCount + ')</div>' +
      '<div class="ir-pile-btn' + (canDraw ? ' can-draw' : '') + '" id="irDrawDeck">' +
        '<div class="ir-deck-back">🃏</div>' +
      '</div>' +
    '</div>';

    var discardHtml = '<div class="ir-pile">' +
      '<div class="ir-pile-label">Discard (' + (state.discard ? state.discard.length : 0) + ')</div>' +
      '<div class="ir-pile-btn' + (canDraw && topDiscard ? ' can-draw' : '') + '" id="irDrawDiscard">' +
        (topDiscard ? renderCard(topDiscard, state.wildRank, false, 'md') : '<div class="pc-card pc-md" style="opacity:.3;border:2px dashed #fff;">Empty</div>') +
      '</div>' +
    '</div>';

    var centerHtml = '<div class="ir-table-center">' + wildHtml + deckHtml + discardHtml + '</div>';
    var midHtml = '<div class="ir-row-mid">' +
      (leftSeats.length > 0 ? leftHtml : '') +
      centerHtml +
      (rightSeats.length > 0 ? rightHtml : '') +
    '</div>';

    var tableHtml = '<div class="ir-table-rect">' + topHtml + midHtml + botHtml + '</div>';
    var stageHtml = '<div class="ir-table-stage" id="irTableStage">' + bannerHtml + tableHtml + '</div>';

    // 4. Hand & Groups
    var pureCount = 0;
    var seqCount = 0;
    var totalDeadwood = 0;
    var selectedArr = Object.keys(uiState.selectedIds);
    var groupsHtml = '<div class="ir-groups">';

    uiState.groups.forEach(function(gIds, gIdx) {
      var cards = gIds.map(function(id) { return byId[id]; }).filter(Boolean);
      var kind = classifyGroup(cards, state.wildRank);
      if (kind === 'pure') { pureCount++; seqCount++; }
      else if (kind === 'impure') { seqCount++; }

      var gPts = 0;
      cards.forEach(function(c) { gPts += cardPoints(c, state.wildRank); });
      if (kind === 'invalid') totalDeadwood += gPts;

      var badgeLabel = kind === 'pure' ? 'Pure Seq ✓' : (kind === 'impure' ? 'Impure Seq ✓' : (kind === 'set' ? 'Set ✓' : gPts + ' pts'));
      groupsHtml += '<div class="ir-group g-' + kind + '">' +
        '<div class="ir-group-head">' +
          '<span class="ir-gbadge ' + kind + '">' + badgeLabel + '</span>' +
          (selectedArr.length > 0 ? '<button class="ir-move-btn" data-move-to="' + gIdx + '">+ Move Here</button>' : '') +
        '</div>' +
        '<div class="ir-g-cards">';
      cards.forEach(function(c) {
        groupsHtml += renderCard(c, state.wildRank, !!uiState.selectedIds[c.id], 'md');
      });
      groupsHtml += '</div></div>';
    });
    groupsHtml += '</div>';

    if (pureCount === 0) {
      totalDeadwood = 0;
      myHand.forEach(function(c) { totalDeadwood += cardPoints(c, state.wildRank); });
    }
    totalDeadwood = Math.min(80, totalDeadwood);
    var displayDeadwood = (state.winner !== null && state.scores && typeof state.scores[myIdx] === 'number')
      ? state.scores[myIdx]
      : totalDeadwood;

    var summaryHtml = '<div class="ir-summary">' +
      '<span class="ir-pill ' + (pureCount >= 1 ? 'ok' : 'warn') + '">Pure Seq: ' + (pureCount >= 1 ? '✓' : 'Need 1') + '</span>' +
      '<span class="ir-pill ' + (seqCount >= 2 ? 'ok' : 'warn') + '">Sequences: ' + seqCount + '/2</span>' +
      '<span class="ir-pill">Deadwood: ' + displayDeadwood + ' pts</span>' +
    '</div>';

    // 5. Bottom Action Bar & Reaction Tray
    var reactionsEnabled = !(window._rummySocialSettings && window._rummySocialSettings.reactionsEnabled === false);
    var canDiscardOne = canDiscard && selectedArr.length === 1;
    var canDeclareNow = canDiscard && selectedArr.length === 1;
    var myTurns = (state.turnCounts && typeof state.turnCounts[myIdx] === 'number') ? state.turnCounts[myIdx] : 0;
    var dropPenalty = myTurns === 0 ? 20 : (myTurns === 1 ? 40 : 80);
    var trayHtml = (!isSpectator && uiState.openTray && reactionsEnabled)
      ? '<div class="ir-react-tray" id="irReactTray">' +
          REACTIONS.map(function(r) {
            return '<button type="button" class="ir-react-item" data-react-id="' + r.id + '">' +
              renderReactionSvg(r.id) +
              '<span>' + esc(t(r.key)) + '</span>' +
            '</button>';
          }).join('') +
        '</div>'
      : '';
    var reactBtnHtml = isSpectator
      ? ''
      : '<button class="ir-btn" id="irReactBtn"' + (reactionsEnabled ? '' : ' disabled title="' + esc(t('ir_react_disabled')) + '"') + '>😀 ' + esc(t('ir_react_btn')) + '</button>';

    var actionsHtml = '<div class="ir-actions-wrap">' + trayHtml + (isSpectator
      ? '<div class="ir-actions"><button class="ir-btn" id="irScoresBtn">Scores</button></div>'
      : '<div class="ir-actions">' +
      '<button class="ir-btn" id="irSortBtn">Sort Suit</button>' +
      '<button class="ir-btn" id="irAutoGroupBtn">Auto-Group</button>' +
      (selectedArr.length >= 1 ? '<button class="ir-btn" id="irNewGroupBtn">New Group (' + selectedArr.length + ')</button>' : '') +
      '<button class="ir-btn primary" id="irDiscardBtn"' + (canDiscardOne ? '' : ' disabled') + '>Discard</button>' +
      '<button class="ir-btn success" id="irDeclareBtn"' + (canDeclareNow ? '' : ' disabled') + '>Declare (Show)</button>' +
      '<button class="ir-btn danger" id="irDropBtn"' + (canDraw ? '' : ' disabled') + '>Drop (-' + dropPenalty + ')</button>' +
      reactBtnHtml +
      (myArrangePending ? '<button class="ir-btn success" id="irSubmitMeldsBtn">' + esc(t('ir_submit_melds')) + '</button>' : '') +
      '<button class="ir-btn" id="irScoresBtn">Scores</button>' +
      (state.winner !== null && hostUser ? '<button class="ir-btn success" id="irNextRoundBarBtn">' + esc(t('ir_next_round')) + '</button>' : '') +
    '</div>') + '</div>';

    // 6. Unified Result Reveal + Scores Modal & Confirmation Dialog
    var modalHtml = '';
    var showUnifiedModal = uiState.showScoresModal || (state.winner !== null && uiState.celebrationDone && uiState.resultDismissedForRound !== (state.roundNumber || 1));
    if (uiState.confirmAction) {
      var isDropConf = uiState.confirmAction.type === 'drop';
      var confTitle = isDropConf ? t('ir_confirm_drop_title') : t('ir_confirm_declare_title');
      var confMsg = isDropConf ? tf('ir_confirm_drop_msg', uiState.confirmAction.penalty) : t('ir_confirm_declare_msg');
      modalHtml = '<div class="ir-modal-backdrop" id="irConfirmModal">' +
        '<div class="ir-modal ir-confirm-modal">' +
          '<div class="ir-modal-head"><span class="ir-modal-title">' + esc(confTitle) + '</span></div>' +
          '<div style="font-size:14px;color:#DFE3E6;">' + esc(confMsg) + '</div>' +
          '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
            '<button class="ir-btn primary" id="irConfirmCancelBtn">' + esc(t('ir_confirm_cancel')) + '</button>' +
            '<button class="ir-btn ' + (isDropConf ? 'danger' : 'success') + '" id="irConfirmOkBtn">' + esc(t('ir_confirm_ok')) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    } else if (showUnifiedModal) {
      var order = [];
      for (var p = 0; p < numPlayers; p++) order.push(p);
      var cum = state.cumulativeScore || Array(numPlayers).fill(0);
      order.sort(function(a, b) { return (cum[a] || 0) - (cum[b] || 0); });

      var revealHtml = '';
      if (state.winner !== null) {
        revealHtml = '<div class="ir-reveal-list">' + order.map(function(pi) {
          var pm2 = state.playerMelds && state.playerMelds[pi];
          var rPts = state.scores ? (state.scores[pi] || 0) : 0;
          var tPts = cum[pi] || 0;
          var tag = '';
          if (pi === state.winner) tag = '🏆 ' + t('ir_winner_badge');
          else if (pm2 && pm2.wrongShow) tag = t('ir_wrong_show_badge');
          else if (pm2 && pm2.dropped) tag = t('ir_dropped_badge');
          var meldsHtml = '<div class="ir-reveal-melds">';
          if (pm2 && Array.isArray(pm2.groups)) {
            pm2.groups.forEach(function(g) {
              var gk = classifyGroup(g, state.wildRank);
              meldsHtml += '<div class="ir-reveal-grp ' + gk + '">' + g.map(function(c) { return renderCard(c, state.wildRank, false, 'sm'); }).join('') + '</div>';
            });
          }
          if (pm2 && Array.isArray(pm2.ungrouped) && pm2.ungrouped.length > 0) {
            meldsHtml += '<div class="ir-reveal-grp">' + pm2.ungrouped.map(function(c) { return renderCard(c, state.wildRank, false, 'sm'); }).join('') + '</div>';
          }
          meldsHtml += '</div>';
          return '<div class="ir-reveal-card' + (pi === state.winner ? ' is-win' : '') + '">' +
            '<div class="ir-reveal-top"><span><strong>' + esc(playerName(pi)) + '</strong>' + (tag ? ' · ' + esc(tag) : '') + '</span><span>+' + rPts + ' pts · <strong>Total: ' + tPts + '</strong></span></div>' +
            meldsHtml +
          '</div>';
        }).join('') + '</div>';
      }

      var hist = state.roundHistory || [];
      var minCum = Math.min.apply(null, cum);
      var ths = '<th>' + esc(t('ir_round_col')) + '</th>';
      for (var p2 = 0; p2 < numPlayers; p2++) ths += '<th>' + esc(playerName(p2)) + '</th>';
      var bodyRows = hist.map(function(h) {
        var cells = '<td>#' + h.round + '</td>';
        for (var i = 0; i < numPlayers; i++) {
          cells += '<td>' + (h.scores[i] || 0) + (h.winner === i ? ' 🏆' : '') + '</td>';
        }
        return '<tr>' + cells + '</tr>';
      }).join('');
      if (!bodyRows) bodyRows = '<tr><td colspan="' + (numPlayers + 1) + '" style="text-align:center;color:#BFC9C1;">' + esc(t('ir_no_rounds_yet')) + '</td></tr>';
      var totalCells = '<td><strong>' + esc(t('ir_total_col')) + '</strong></td>';
      for (var p3 = 0; p3 < numPlayers; p3++) {
        var isLeader = (cum[p3] || 0) === minCum && hist.length > 0;
        totalCells += '<td' + (isLeader ? ' style="color:#8AD6B1;font-weight:800;"' : '') + '>' + (cum[p3] || 0) + '</td>';
      }

      var modalTitle = state.winner !== null
        ? ('🏆 ' + esc(playerName(state.winner)) + ' Won Round ' + (state.roundNumber || 1))
        : esc(t('ir_total_col'));
      var modalFestiveHtml = state.winner !== null
        ? '<div class="ir-modal-festive-bar" id="irModalFestiveBanner">' +
            '<div class="ir-fw-crest">' + renderFireworkSvg(0) + '</div>' +
            '<div class="ir-winner-copy">' +
              '<span class="ir-winner-av">' + esc(playerAvatar(state.winner)) + '</span>' +
              '<span class="ir-winner-title">' + esc(state.winner === myIdx ? tf('ir_winner_banner_you', state.roundNumber || 1) : tf('ir_winner_banner_title', playerName(state.winner), state.roundNumber || 1)) + '</span>' +
              '<span class="ir-winner-sub">' + esc(state.winner === myIdx ? t('ir_winner_banner_sub_you') : t('ir_winner_banner_sub')) + '</span>' +
            '</div>' +
            '<div class="ir-fw-crest">' + renderFireworkSvg(2) + '</div>' +
          '</div>'
        : '';

      modalHtml = '<div class="ir-modal-backdrop" id="irResultModal">' +
        '<div class="ir-modal">' +
          '<div class="ir-modal-head"><span class="ir-modal-title">' + modalTitle + '</span><button class="ir-btn" id="irCloseModalBtn">' + esc(state.winner !== null ? t('ir_view_table') : t('ir_close')) + '</button></div>' +
          modalFestiveHtml +
          revealHtml +
          '<div style="font-size:12px;font-weight:700;color:#BFC9C1;">' + esc(t('ir_round_history')) + '</div>' +
          '<div style="overflow-x:auto;"><table class="ir-table-scores"><thead><tr>' + ths + '</tr></thead><tbody>' + bodyRows + '<tr>' + totalCells + '</tr></tbody></table></div>' +
          '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">' +
            (hostUser ? '<button class="ir-btn danger" id="irResetScoresBtn">' + esc(t('ir_reset_scores')) + '</button>' : '') +
            (state.winner !== null && hostUser ? '<button class="ir-btn success" id="irNextRoundBtn">' + esc(t('ir_next_round')) + '</button>' : (state.winner !== null ? '<span style="font-size:12px;color:#BFC9C1;align-self:center;">' + esc(t('ir_waiting_host')) + '</span>' : '')) +
          '</div>' +
        '</div>' +
      '</div>';
    }

    var seatPopHtml = '';
    if (uiState.seatPopoverIdx !== null && uiState.seatPopoverIdx !== myIdx && uiState.seatPopoverIdx >= 0 && uiState.seatPopoverIdx < numPlayers) {
      var targetIdx = uiState.seatPopoverIdx;
      var targetName = playerName(targetIdx);
      var targetAv = playerAvatar(targetIdx);
      var targetMuted = !!(uiState.mutedPlayers && uiState.mutedPlayers[targetIdx]);
      var activeTab = uiState.throwTab || 'food';
      var recentIds = (uiState.recentThrowables || []).filter(function(id) { return !!THROWABLE_MAP[id]; }).slice(0, 4);
      var tabItems = THROWABLES.filter(function(tw) { return tw.tab === activeTab; });

      var recentHtml = recentIds.length > 0
        ? '<div class="ir-throw-recent">' +
            '<div style="font-size:10px;color:#BFC9C1;font-weight:700;text-transform:uppercase;letter-spacing:.3px;">' + esc(t('ir_throw_recent')) + '</div>' +
            '<div class="ir-throw-recent-grid">' +
              recentIds.map(function(id) {
                var tw = THROWABLE_MAP[id];
                return '<button type="button" class="ir-throw-btn" data-throw-id="' + tw.id + '">' +
                  renderThrowableSvg(tw.id) +
                  '<span>' + esc(t(tw.key)) + '</span>' +
                '</button>';
              }).join('') +
            '</div>' +
          '</div>'
        : '';

      var tabsHtml = '<div class="ir-throw-tabs">' +
        THROWABLE_TABS.map(function(tb) {
          return '<button type="button" class="ir-throw-tab' + (activeTab === tb.id ? ' is-active' : '') + '" data-throw-tab="' + tb.id + '">' + esc(t(tb.key)) + '</button>';
        }).join('') +
      '</div>';

      var gridHtml = '<div class="ir-throw-grid">' +
        tabItems.map(function(tw) {
          return '<button type="button" class="ir-throw-btn" data-throw-id="' + tw.id + '">' +
            renderThrowableSvg(tw.id) +
            '<span>' + esc(t(tw.key)) + '</span>' +
          '</button>';
        }).join('') +
      '</div>';

      seatPopHtml = '<div class="ir-seat-pop-backdrop" id="irSeatPopBackdrop">' +
        '<div class="ir-seat-pop">' +
          '<div class="ir-seat-pop-head">' +
            '<span style="font-size:15px;font-weight:700;">' + esc(targetAv) + ' ' + esc(tf('ir_throw_to', targetName)) + '</span>' +
            '<button type="button" class="ir-btn" id="irSeatPopClose" style="min-height:30px;padding:2px 10px;">✕</button>' +
          '</div>' +
          (!isSpectator && reactionsEnabled ? tabsHtml : '') +
          '<div class="ir-seat-pop-body">' +
            (!isSpectator && reactionsEnabled
              ? recentHtml + gridHtml
              : (!isSpectator ? '<div style="font-size:12px;color:#BFC9C1;">' + esc(t('ir_react_disabled')) + '</div>' : '')
            ) +
          '</div>' +
          '<div class="ir-seat-pop-foot">' +
            '<button type="button" class="ir-btn' + (targetMuted ? ' primary' : '') + '" id="irMuteTargetBtn">' +
              esc(tf(targetMuted ? 'ir_unmute_player' : 'ir_mute_player', targetName)) +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    var shellWrap = container.querySelector('.ir-shell-wrap');
    var gameRoot = container.querySelector('.ir-game-root');
    var fxLayer = container.querySelector('.ir-fx-layer');
    if (!shellWrap || !gameRoot || !fxLayer) {
      container.innerHTML = '<div class="ir-wrap ir-shell-wrap"><div class="ir-game-root"></div><div class="ir-fx-layer" id="irFxLayer" aria-hidden="true"></div></div>';
      gameRoot = container.querySelector('.ir-game-root');
      fxLayer = container.querySelector('.ir-fx-layer');
    }

    gameRoot.innerHTML = '<div class="ir-wrap">' +
      stageHtml +
      summaryHtml +
      groupsHtml +
      actionsHtml +
      seatPopHtml +
      modalHtml +
    '</div>';

    var stageNode = document.getElementById('irTableStage');
    if (stageNode && fxLayer) {
      fxLayer.style.height = (stageNode.offsetTop + stageNode.offsetHeight) + 'px';
    }

    if (triggerCelebration) {
      startSkyCelebration(isMatchWin ? 8000 : 5000, isMatchWin);
    }

    if (state.winner !== null && !uiState.celebrationDone && !uiState.showScoresModal && uiState.resultDismissedForRound !== (state.roundNumber || 1)) {
      gameRoot.onclick = function(e) {
        if (e && e.target && e.target.closest && e.target.closest('#irResultModal, #irSeatPopBackdrop, #irReactTray, #irScoresBtn')) return;
        uiState.celebrationDone = true;
        if (uiState.celebrationTimer) { clearTimeout(uiState.celebrationTimer); uiState.celebrationTimer = null; }
        stopSkyCelebration();
        gameRoot.onclick = null;
        render(state, container, myIdx, winner);
      };
    } else {
      gameRoot.onclick = null;
    }

    // Wire interactions
    var drawDeckEl = document.getElementById('irDrawDeck');
    if (drawDeckEl && canDraw) drawDeckEl.onclick = function() { window.makeGameMove({ action: 'draw_deck' }); };

    var drawDiscardEl = document.getElementById('irDrawDiscard');
    if (drawDiscardEl && canDraw && topDiscard) drawDiscardEl.onclick = function() { window.makeGameMove({ action: 'draw_discard' }); };

    container.querySelectorAll('.ir-card-wrap[data-cid]').forEach(function(el) {
      el.onclick = function() {
        var cid = el.getAttribute('data-cid');
        if (!cid) return;
        if (uiState.selectedIds[cid]) delete uiState.selectedIds[cid];
        else uiState.selectedIds[cid] = true;
        render(state, container, myIdx, winner);
      };
    });

    container.querySelectorAll('[data-move-to]').forEach(function(btn) {
      btn.onclick = function() {
        var targetIdx = parseInt(btn.getAttribute('data-move-to'), 10);
        var sel = Object.keys(uiState.selectedIds);
        if (sel.length === 0) return;
        var selSet = {};
        sel.forEach(function(id) { selSet[id] = true; });
        uiState.groups = uiState.groups.map(function(g, idx) {
          var kept = g.filter(function(id) { return !selSet[id]; });
          if (idx === targetIdx) kept = kept.concat(sel);
          return kept;
        }).filter(function(g) { return g.length > 0; });
        uiState.selectedIds = {};
        render(state, container, myIdx, winner);
      };
    });

    var sortBtn = document.getElementById('irSortBtn');
    if (sortBtn) sortBtn.onclick = function() {
      uiState.groups = [sortCardsBySuit(myHand).map(function(c) { return c.id; })];
      uiState.selectedIds = {};
      render(state, container, myIdx, winner);
    };

    var autoBtn = document.getElementById('irAutoGroupBtn');
    if (autoBtn) autoBtn.onclick = function() {
      uiState.groups = autoGroupHand(myHand, state.wildRank);
      uiState.selectedIds = {};
      render(state, container, myIdx, winner);
    };

    var newGrpBtn = document.getElementById('irNewGroupBtn');
    if (newGrpBtn) newGrpBtn.onclick = function() {
      var sel = Object.keys(uiState.selectedIds);
      if (sel.length === 0) return;
      var selSet = {};
      sel.forEach(function(id) { selSet[id] = true; });
      uiState.groups = uiState.groups.map(function(g) { return g.filter(function(id) { return !selSet[id]; }); }).filter(function(g) { return g.length > 0; });
      uiState.groups.push(sel);
      uiState.selectedIds = {};
      render(state, container, myIdx, winner);
    };

    var discardBtn = document.getElementById('irDiscardBtn');
    if (discardBtn && canDiscardOne) discardBtn.onclick = function() {
      var cid = selectedArr[0];
      uiState.selectedIds = {};
      window.makeGameMove({ action: 'discard', cardId: cid });
    };

    var declareBtn = document.getElementById('irDeclareBtn');
    if (declareBtn && canDeclareNow) declareBtn.onclick = function() {
      uiState.confirmAction = { type: 'declare', cardId: selectedArr[0] };
      render(state, container, myIdx, winner);
    };

    var dropBtn = document.getElementById('irDropBtn');
    if (dropBtn && canDraw) dropBtn.onclick = function() {
      uiState.confirmAction = { type: 'drop', penalty: dropPenalty };
      render(state, container, myIdx, winner);
    };

    var submitMeldsBtn = document.getElementById('irSubmitMeldsBtn');
    if (submitMeldsBtn && myArrangePending) submitMeldsBtn.onclick = function() {
      window.makeGameMove({ action: 'submit_melds', groups: uiState.groups });
    };

    var confirmCancelBtn = document.getElementById('irConfirmCancelBtn');
    if (confirmCancelBtn) {
      confirmCancelBtn.focus();
      confirmCancelBtn.onclick = function() {
        uiState.confirmAction = null;
        render(state, container, myIdx, winner);
      };
    }

    var confirmOkBtn = document.getElementById('irConfirmOkBtn');
    if (confirmOkBtn && uiState.confirmAction) confirmOkBtn.onclick = function() {
      var act = uiState.confirmAction;
      uiState.confirmAction = null;
      if (act.type === 'drop') {
        window.makeGameMove({ action: 'drop' });
      } else if (act.type === 'declare') {
        var finishId = act.cardId;
        var remGroups = uiState.groups.map(function(g) { return g.filter(function(id) { return id !== finishId; }); }).filter(function(g) { return g.length > 0; });
        uiState.selectedIds = {};
        var sendGroups = (remGroups.length >= 2 && remGroups.every(function(g) { return g.length >= 3; })) ? remGroups : undefined;
        window.makeGameMove({ action: 'declare', discardCardId: finishId, groups: sendGroups });
      }
    };

    var scoresBtn = document.getElementById('irScoresBtn');
    if (scoresBtn) scoresBtn.onclick = function() {
      uiState.showScoresModal = true;
      render(state, container, myIdx, winner);
    };

    var closeModalBtn = document.getElementById('irCloseModalBtn');
    if (closeModalBtn) closeModalBtn.onclick = function() {
      uiState.showScoresModal = false;
      if (state.winner !== null) uiState.resultDismissedForRound = state.roundNumber || 1;
      render(state, container, myIdx, winner);
    };

    var nextRoundBtn = document.getElementById('irNextRoundBtn');
    if (nextRoundBtn && typeof window.doNextRound === 'function') {
      nextRoundBtn.onclick = function() { window.doNextRound(); };
    }
    var nextRoundBarBtn = document.getElementById('irNextRoundBarBtn');
    if (nextRoundBarBtn && typeof window.doNextRound === 'function') {
      nextRoundBarBtn.onclick = function() { window.doNextRound(); };
    }

    var resetScoresBtn = document.getElementById('irResetScoresBtn');
    if (resetScoresBtn && typeof window.resetRummyScores === 'function') {
      resetScoresBtn.onclick = function() {
        if (confirm('Reset all round scores to 0?')) {
          window.resetRummyScores();
        }
      };
    }

    // Phase 1 Social interactions: Reaction tray & Seat popover (throwables + mute)
    var reactBtn = document.getElementById('irReactBtn');
    if (reactBtn && reactionsEnabled) {
      reactBtn.onclick = function(e) {
        e.stopPropagation();
        uiState.openTray = !uiState.openTray;
        uiState.seatPopoverIdx = null;
        render(state, container, myIdx, winner);
      };
    }
    container.querySelectorAll('[data-react-id]').forEach(function(btn) {
      btn.onclick = function() {
        var rid = btn.getAttribute('data-react-id');
        uiState.openTray = false;
        render(state, container, myIdx, winner);
        if (rid && typeof window.sendRummyReaction === 'function') window.sendRummyReaction(rid);
      };
    });
    container.querySelectorAll('.ir-seat[data-seat-idx]').forEach(function(seatEl) {
      var sIdx = parseInt(seatEl.getAttribute('data-seat-idx'), 10);
      if (Number.isNaN(sIdx) || sIdx === myIdx) return;
      function openSeatPop() {
        uiState.openTray = false;
        uiState.seatPopoverIdx = sIdx;
        render(state, container, myIdx, winner);
      }
      seatEl.onclick = function() { openSeatPop(); };
      seatEl.onkeydown = function(e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSeatPop(); }
      };
    });
    var popBackdrop = document.getElementById('irSeatPopBackdrop');
    if (popBackdrop) {
      popBackdrop.onclick = function(e) {
        if (e.target === popBackdrop) {
          uiState.seatPopoverIdx = null;
          render(state, container, myIdx, winner);
        }
      };
    }
    var popClose = document.getElementById('irSeatPopClose');
    if (popClose) {
      popClose.onclick = function() {
        uiState.seatPopoverIdx = null;
        render(state, container, myIdx, winner);
      };
    }
    container.querySelectorAll('[data-throw-tab]').forEach(function(tabBtn) {
      tabBtn.onclick = function(e) {
        e.stopPropagation();
        uiState.throwTab = tabBtn.getAttribute('data-throw-tab') || 'food';
        render(state, container, myIdx, winner);
      };
    });
    container.querySelectorAll('[data-throw-id]').forEach(function(btn) {
      btn.onclick = function() {
        var tid = btn.getAttribute('data-throw-id');
        var target = uiState.seatPopoverIdx;
        if (tid) pushRecentThrowable(tid);
        uiState.seatPopoverIdx = null;
        render(state, container, myIdx, winner);
        if (tid && target !== null && typeof window.sendRummyThrowable === 'function') {
          window.sendRummyThrowable(target, tid);
        }
      };
    });
    var muteTargetBtn = document.getElementById('irMuteTargetBtn');
    if (muteTargetBtn && uiState.seatPopoverIdx !== null) {
      muteTargetBtn.onclick = function() {
        var idx = uiState.seatPopoverIdx;
        if (uiState.mutedPlayers[idx]) delete uiState.mutedPlayers[idx];
        else uiState.mutedPlayers[idx] = true;
        saveMutedPlayers(uiState.mutedPlayers);
        uiState.seatPopoverIdx = null;
        render(state, container, myIdx, winner);
      };
    }
  }

  window.gameRenderers.set('indianrummy', {
    init: init,
    render: render,
  });
})();
