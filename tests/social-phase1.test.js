const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');

const PORT = 3195;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function withServer(fn) {
  const srv = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let err = '';
  srv.stderr.on('data', (d) => { err += d; });
  try {
    await new Promise((res, rej) => {
      const t = setInterval(() => {
        const w = new WebSocket(`ws://127.0.0.1:${PORT}`);
        w.on('open', () => { w.close(); clearInterval(t); res(); });
        w.on('error', () => {});
      }, 150);
      setTimeout(() => rej(new Error('server not listening: ' + err.slice(-200))), 8000);
    });
    await fn();
  } finally {
    srv.kill();
  }
}

async function connectClient() {
  const msgs = [];
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
  ws.on('message', (raw) => msgs.push(JSON.parse(raw.toString())));
  await new Promise((r) => ws.on('open', r));
  return { ws, msgs, send: (o) => ws.send(JSON.stringify(o)) };
}

test('Phase 1 server social: reactions, throwables, 2s rate-limit, host toggle, spectator blocking, 2/6/10 seats', async () => {
  await withServer(async () => {
    const host = await connectClient();
    const p2 = await connectClient();
    try {
      host.send({ type: 'create_room', data: { game: 'indianrummy', lang: 'en', playerId: 'p1' } });
      await delay(150);
      const created = host.msgs.find((m) => m.type === 'room_created');
      assert.ok(created, 'room_created missing');
      assert.deepEqual(created.socialSettings, { reactionsEnabled: true, chatEnabled: true });

      const roomId = created.roomId;
      p2.send({ type: 'join_room', data: { roomId, playerId: 'p2', lang: 'en' } });
      await delay(150);
      const p2Joined = p2.msgs.find((m) => m.type === 'room_joined');
      assert.ok(p2Joined, 'p2 room_joined missing');
      assert.deepEqual(p2Joined.socialSettings, { reactionsEnabled: true, chatEnabled: true });

      // Add bots to make 6 players, start game, verify reactions/throwables broadcast
      for (let b = 0; b < 4; b++) host.send({ type: 'add_bot' });
      await delay(120);
      host.send({ type: 'start_game' });
      await delay(200);

      // Spectator joins mid-game (should receive social broadcasts but cannot send)
      const spec = await connectClient();
      spec.send({ type: 'join_room', data: { roomId, playerId: 'spec1', lang: 'en' } });
      await delay(150);
      const specJoined = spec.msgs.find((m) => m.type === 'room_joined');
      assert.equal(specJoined.isSpectator, true);

      // Host sends valid reaction
      host.send({ type: 'send_reaction', data: { emojiId: 'laugh' } });
      await delay(120);
      for (const c of [host, p2, spec]) {
        const r = c.msgs.find((m) => m.type === 'room_reaction' && m.fromIndex === 0 && m.emojiId === 'laugh');
        assert.ok(r, 'room_reaction should broadcast to all players and spectators');
      }

      // Rate-limit: immediate throwable within 2s is rejected for host
      host.send({ type: 'send_throwable', data: { targetIndex: 1, throwableId: 'tomato' } });
      await delay(100);
      assert.ok(host.msgs.some((m) => m.type === 'error' && m.code === 'soc_rate_limit'));

      // Meanwhile p2 can immediately send a throwable to seat 5 (bot in 6-player table)
      p2.send({ type: 'send_throwable', data: { targetIndex: 5, throwableId: 'chai' } });
      await delay(120);
      for (const c of [host, p2, spec]) {
        const tw = c.msgs.find((m) => m.type === 'room_throwable' && m.fromIndex === 1 && m.targetIndex === 5 && m.throwableId === 'chai');
        assert.ok(tw, 'room_throwable should broadcast to everyone');
      }

      // Spectator blocked from reacting
      spec.send({ type: 'send_reaction', data: { emojiId: 'clap' } });
      await delay(100);
      assert.ok(spec.msgs.some((m) => m.type === 'error' && m.code === 'soc_spectator_blocked'));

      // Non-host cannot toggle room reactions
      p2.send({ type: 'set_social_setting', data: { key: 'reactionsEnabled', enabled: false } });
      await delay(100);
      assert.ok(p2.msgs.some((m) => m.type === 'error' && m.code === 'soc_host_only'));

      // Host disables reactions
      host.send({ type: 'set_social_setting', data: { key: 'reactionsEnabled', enabled: false } });
      await delay(120);
      assert.ok(p2.msgs.some((m) => m.type === 'room_social_settings' && m.reactionsEnabled === false));

      await delay(2050);
      // Blocked while disabled
      host.send({ type: 'send_reaction', data: { emojiId: 'fire' } });
      await delay(100);
      assert.ok(host.msgs.some((m) => m.type === 'error' && m.code === 'soc_reactions_disabled'));

      // Host re-enables and verifies 10-player capacity in a new room
      host.send({ type: 'set_social_setting', data: { key: 'reactionsEnabled', enabled: true } });
      await delay(100);
      host.send({ type: 'send_throwable', data: { targetIndex: 1, throwableId: 'paper_plane' } });
      await delay(120);
      assert.ok(host.msgs.some((m) => m.type === 'room_throwable' && m.throwableId === 'paper_plane'));

      // Verify all new food / drinks / fun throwables work cleanly & unknown IDs reject
      await delay(2050);
      host.send({ type: 'send_throwable', data: { targetIndex: 1, throwableId: 'biryani' } });
      await delay(100);
      assert.ok(host.msgs.some((m) => m.type === 'room_throwable' && m.throwableId === 'biryani'));

      await delay(2050);
      host.send({ type: 'send_reaction', data: { emojiId: 'not_real' } });
      await delay(80);
      assert.ok(host.msgs.some((m) => m.type === 'error' && m.code === 'soc_invalid_reaction'));
      host.send({ type: 'send_throwable', data: { targetIndex: 0, throwableId: 'tomato' } }); // self-target
      await delay(80);
      assert.ok(host.msgs.some((m) => m.type === 'error' && m.code === 'soc_invalid_throwable'));
      host.send({ type: 'send_throwable', data: { targetIndex: 1, throwableId: 'unknown_item' } });
      await delay(80);
      assert.ok(host.msgs.filter((m) => m.type === 'error' && m.code === 'soc_invalid_throwable').length >= 2);

      // 10-player setup check
      const h10 = await connectClient();
      h10.send({ type: 'create_room', data: { game: 'indianrummy', lang: 'en', playerId: 'h10' } });
      await delay(120);
      for (let b = 0; b < 9; b++) h10.send({ type: 'add_bot' });
      await delay(150);
      h10.send({ type: 'start_game' });
      await delay(200);
      h10.send({ type: 'send_throwable', data: { targetIndex: 9, throwableId: 'flower' } });
      await delay(120);
      assert.ok(h10.msgs.some((m) => m.type === 'room_throwable' && m.fromIndex === 0 && m.targetIndex === 9 && m.throwableId === 'flower'));

      h10.ws.close();
      spec.ws.close();
    } finally {
      host.ws.close();
      p2.ws.close();
    }
  });
});

test('Phase 1 client files: office muted default, 12 reactions, 4 throwables, mute & non-blocking fx layer', () => {
  const enSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'lang', 'en.js'), 'utf8');
  const rcSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'room-client.js'), 'utf8');
  const irSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'renderers', 'indianrummy.js'), 'utf8');

  // Office default sound off
  assert.match(rcSrc, /let muted = true;\s*try \{\s*var rawMute = localStorage\.getItem\('gn_muted'\);\s*muted = \(rawMute === null\) \? true : \(rawMute === '1'\);/);
  assert.match(irSrc, /return raw === null \? true : \(raw === '1'\)/);

  // All 12 reactions & 4 throwables present in language pack and renderer
  for (const id of ['laugh', 'cry', 'angry', 'shocked', 'cool', 'love', 'clap', 'fire', 'sleepy', 'thinking', 'party', 'facepalm']) {
    assert.ok(enSrc.includes(`'ir_react_${id}'`), `missing en key ir_react_${id}`);
    assert.ok(irSrc.includes(`id: '${id}'`), `missing renderer reaction ${id}`);
  }
  const allThrowables = [
    'egg', 'chicken', 'mutton', 'biryani', 'fish_fry', 'parotta', 'samosa', 'pizza',
    'chai', 'juice', 'ice_cream', 'cake', 'chocolate', 'sweet',
    'tomato', 'flower', 'paper_plane', 'slipper', 'bomb', 'bouquet', 'crown', 'poop',
  ];
  for (const tid of allThrowables) {
    assert.ok(enSrc.includes(`'ir_throw_${tid}'`), `missing en key ir_throw_${tid}`);
    assert.ok(irSrc.includes(`id: '${tid}'`), `missing renderer throwable ${tid}`);
  }
  assert.ok(rcSrc.includes("window.confirm(_t('ir_confirm_lobby'))"), 'lobby confirmation missing in room-client.js');

  // Non-blocking FX layer, winner banner sizing & reduced-motion rule
  assert.ok(irSrc.includes('.ir-fx-layer{position:absolute;top:0;left:0;right:0;pointer-events:none;z-index:25;overflow:hidden;}'));
  assert.ok(irSrc.includes('width:min(400px,90vw)'));
  assert.ok(irSrc.includes('@media(prefers-reduced-motion:reduce)'));

  // Quick syntax/load sanity via node vm for renderer + en pack
  const renderersMap = new Map();
  let lastTimerMs = null;
  let lastTimerCb = null;
  const sandbox = {
    window: { gameRenderers: renderersMap, __LANG: {}, innerWidth: 1200, innerHeight: 700 },
    document: {
      title: 'GameNest',
      hidden: false,
      head: { appendChild: () => {} },
      body: { classList: { add: () => {}, remove: () => {} }, appendChild: () => {}, contains: () => false },
      createElement: () => ({ style: {}, classList: { add: () => {}, remove: () => {} }, setAttribute: () => {}, getContext: () => null }),
      addEventListener: () => {},
      getElementById: () => null,
      querySelector: () => null,
    },
    localStorage: { getItem: () => null, setItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    navigator: {},
    setTimeout: (fn, ms) => { lastTimerCb = fn; lastTimerMs = ms; return 1; },
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    console,
  };
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(enSrc, sandbox);
  sandbox._t = sandbox.window._t;
  sandbox._tf = sandbox.window._tf;
  assert.equal(sandbox.window._t('ir_react_btn'), 'React');
  assert.equal(sandbox.window._t('ir_throw_paper_plane'), 'Paper Plane');
  assert.equal(sandbox.window._t('ir_throw_biryani'), 'Biryani');
  vm.runInNewContext(irSrc, sandbox);
  assert.ok(renderersMap.has('indianrummy'));

  // Verify festive fireworks winner banner, gold seat glow, 5s round timer & 8s match timer
  assert.ok(irSrc.includes('ir-winner-banner'));
  assert.ok(irSrc.includes('is-winner-seat'));
  assert.ok(irSrc.includes('ir-sky-canvas'));

  sandbox.window.CardUI = { render: () => '<div class="pc-card pc-md">A</div>' };
  sandbox.window._players = [
    { index: 0, name: 'Aravind', avatar: '😎', isHost: true },
    { index: 1, name: 'Bot', avatar: '🤖', isBot: true },
  ];
  sandbox.window.getPlayerName = (idx) => (sandbox.window._players[idx] && sandbox.window._players[idx].name) || ('P' + (idx + 1));
  sandbox.window.getPlayerAvatar = (idx) => (sandbox.window._players[idx] && sandbox.window._players[idx].avatar) || '😊';
  const gameRoot = { innerHTML: '', onclick: null };
  const fxLayer = { style: {}, innerHTML: '', appendChild: () => {}, getBoundingClientRect: () => ({ width: 800, height: 300, top: 0, left: 0 }) };
  const container = {
    querySelector: (sel) => (sel === '.ir-shell-wrap' ? container : (sel === '.ir-game-root' ? gameRoot : (sel === '.ir-fx-layer' ? fxLayer : null))),
    querySelectorAll: () => [],
  };
  const winState = {
    winner: 0,
    roundNumber: 2,
    wildRank: '7',
    wildCard: { id: 'w1', suit: 's', rank: '7' },
    deck: [],
    discard: [{ id: 'd1', suit: 'h', rank: 'A' }],
    hands: [[], [{ id: 'c2', suit: 'c', rank: 'K' }]],
    scores: [0, 10],
    cumulativeScore: [0, 10],
    dropped: [false, false],
    wrongShow: [false, false],
    turnCounts: [3, 1],
    playerMelds: [
      { groups: [[{ id: 'm1', suit: 's', rank: 'A' }, { id: 'm2', suit: 's', rank: '2' }, { id: 'm3', suit: 's', rank: '3' }]], ungrouped: [] },
      { groups: [], ungrouped: [{ id: 'c2', suit: 'c', rank: 'K' }] },
    ],
    roundHistory: [{ round: 1, winner: 0, scores: [0, 5] }, { round: 2, winner: 0, scores: [0, 10] }],
  };
  renderersMap.get('indianrummy').render(winState, container, 0, 0);
  assert.ok(gameRoot.innerHTML.includes('id="irWinnerBanner"'), 'round winner banner missing');
  assert.ok(gameRoot.innerHTML.includes('🏆 Aravind wins!'), 'round winner text missing');
  assert.ok(gameRoot.innerHTML.includes('is-winner-seat'), 'winner seat gold glow class missing');
  assert.ok(gameRoot.innerHTML.includes('id="irDropBtn"'), 'Drop button should stay visible on turn 3+');
  assert.ok(gameRoot.innerHTML.includes('Drop (-80)'), 'Drop penalty should be -80 when turnCounts >= 2');
  assert.ok(!gameRoot.innerHTML.includes('id="irResultModal"'), 'Result modal should wait 5s celebration before opening');
  assert.equal(lastTimerMs, 5000);

  // Tapping skips immediately to result popup
  assert.equal(typeof gameRoot.onclick, 'function');
  gameRoot.onclick({});
  assert.ok(gameRoot.innerHTML.includes('id="irResultModal"'), 'Tapping during celebration should open result modal');

  // Match winner uses 8s timer and match crown banner
  winState.roundNumber = 3;
  winState.matchWinner = 1;
  renderersMap.get('indianrummy').render(winState, container, 0, 0);
  assert.ok(gameRoot.innerHTML.includes('👑 Bot wins the match!'), 'match winner text missing');
  assert.equal(lastTimerMs, 8000);
});
