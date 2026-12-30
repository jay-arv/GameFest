(function() {
  const catalog = {
    indianrummy: {
      name: 'Indian Rummy',
      icon: '🃏',
      subtitle: '13-card sequences & sets for 2–10 players',
      description: 'Classic 13-card Indian Rummy (Paplu) supporting 2 to 10 players with 1–3 decks, printed & wild jokers, pure/impure sequences, and instant AI bots.',
      players: '2-10 Players',
      duration: '~15 min',
      category: 'Cards & Tiles',
      tags: ['Rummy', '2-10 Players', 'Cards'],
      featured: true,
      supportsAI: true,
      maxPlayers: 10,
      cover: '/assets/game-covers/indianrummy.svg',
    },
  };

  const order = ['indianrummy'];

  function getLangPack() {
    return window.__LANG && window.__LANG.en && window.__LANG.en.catalog;
  }

  function withId(id) {
    var entry = catalog[id];
    if (!entry) return null;
    var lp = getLangPack();
    if (lp && lp[id]) {
      return Object.assign({ id }, entry, lp[id]);
    }
    return Object.assign({ id }, entry);
  }

  window.SOLO_GAMES = [];

  window.gameCatalog = {
    byId: function(id) {
      return withId(id);
    },
    list: function() {
      return order.map(withId).filter(Boolean);
    },
    featured: function() {
      return order.map(withId).filter(function(item) {
        return item && item.featured;
      });
    },
    categories: function() {
      var seen = {};
      var result = [];
      order.forEach(function(id) {
        var item = catalog[id];
        if (!item) return;
        var cat = item.category;
        var lp = getLangPack();
        if (lp && lp[id] && lp[id].category) cat = lp[id].category;
        if (seen[cat]) return;
        seen[cat] = true;
        result.push(cat);
      });
      return result;
    },
  };
})();
