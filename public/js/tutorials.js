// public/js/tutorials.js — Game rules overlay (English)
(function() {
  var TUTORIALS_EN = {
    indianrummy: {
      sections: [
        { h: 'Objective', p: '13-card Indian Rummy supports 2 to 10 players (1 deck for 2 players, 2 decks for 3–6, 3 decks for 7–10). Each player is dealt 13 cards. Be the first to arrange all 13 cards into valid sequences and sets and Declare.' },
        { h: 'Wild & Printed Jokers', p: 'At the start of each deal, one Wild Joker card is revealed. All cards of that rank (plus Printed Jokers) are wild (0 points) and can substitute for any card in impure sequences or sets.' },
        { h: 'Valid Melds & Declaration', p: 'Pure Sequence: 3+ consecutive cards of the same suit with no jokers (A-2-3 and Q-K-A are both valid). Impure Sequence: 3+ consecutive same-suit cards using jokers. Set: 3 or 4 cards of the same rank and different suits. To Declare, all 13 cards must be melded with at least 2 sequences, including at least 1 Pure Sequence.' },
        { h: 'Turn Flow & Drop', p: 'On your turn, draw 1 card from the Closed Deck or Open Discard pile, then select 1 card to Discard (you cannot discard the exact card just picked from Open Discard) or select 1 finish card and click Declare. Before drawing, you may Drop (20 pts on first turn, 40 pts later).' },
      ]
    }
  };

  function showTutorial(gameId) {
    var t = TUTORIALS_EN[gameId];
    if (!t) return;
    var existing = document.getElementById('tutorialOverlay');
    if (existing) existing.remove();

    var overlay = document.createElement('div');
    overlay.id = 'tutorialOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:100;display:flex;align-items:center;justify-content:center;padding:16px;';

    var title = (window.gameCatalog && window.gameCatalog.byId(gameId) ? window.gameCatalog.byId(gameId).name : gameId);
    var html = '<div style="background:var(--surface);border-radius:16px;padding:24px 20px;max-width:440px;width:100%;max-height:80vh;overflow-y:auto;box-shadow:0 12px 40px rgba(0,0,0,0.2);position:relative;">';
    html += '<div onclick="document.getElementById(\'tutorialOverlay\').style.display=\'none\'" style="position:absolute;top:10px;right:12px;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:17px;line-height:1;color:var(--text-muted);background:var(--surface);box-shadow:0 1px 4px rgba(0,0,0,.2);">✕</div>';
    html += '<div style="font-size:24px;font-weight:700;margin-bottom:4px;">📖 ' + _tf('tutorial_title', title) + '</div>';
    html += '<div style="width:36px;height:2px;background:var(--accent);margin-bottom:16px;"></div>';

    for (var i = 0; i < t.sections.length; i++) {
      var s = t.sections[i];
      html += '<div style="margin-bottom:14px;">';
      html += '<div style="font-size:15px;font-weight:700;margin-bottom:4px;">' + s.h + '</div>';
      html += '<div style="font-size:14px;color:var(--text-muted);line-height:1.6;">' + s.p + '</div>';
      html += '</div>';
    }

    html += '<button class="btn btn-primary" onclick="document.getElementById(\'tutorialOverlay\').style.display=\'none\'" style="margin-top:8px;">' + (typeof _t === 'function' ? _t('got_it') : 'Got it') + '</button>';
    html += '</div>';

    overlay.innerHTML = html;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', function(e) {
      if (e.target === overlay) overlay.style.display = 'none';
    });
  }

  window.showGameTutorial = showTutorial;
})();
