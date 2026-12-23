// BotArena app — five screens over the deterministic engine in engine.js:
// Arena (live duel), Replay (seed + log hash + why each order was won),
// Leaderboard (round-robin), Version comparison (same opponents/seeds,
// changed orders listed), Developer (bot interface bid(state), JSON
// exportDuelLogJSON / importDuelLogJSON with replay verification).
// The harbour scene is drawn from the duel log itself: deck slots fill with
// containers as capacity is spent, and the two sealed envelopes at the
// control tower open together on every order.
(function () {
  'use strict';
  var BA = window.BotArena;
  var CONTAINER_COLORS = ['#e4572e', '#f2a03d', '#2a9d8f', '#4361ee', '#e63946', '#ffd166', '#7b5ea7', '#4cc9f0'];

  function $(id) { return document.getElementById(id); }
  function esc(text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function botName(id) {
    var bot = BA.botById(id);
    return bot ? BA.botLabel(bot) : id;
  }
  function fillBotSelect(select, selectedId) {
    select.innerHTML = BA.BOTS.map(function (bot) {
      return '<option value="' + bot.id + '"' +
        (bot.id === selectedId ? ' selected' : '') + '>' +
        esc(BA.botLabel(bot)) + '</option>';
    }).join('');
  }

  // ---- harbour scene -----------------------------------------------------
  function stars() {
    var out = '';
    var seed = 1234567;
    for (var i = 0; i < 90; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      var x = seed % 1244;
      seed = (seed * 1103515245 + 12345) % 2147483648;
      var y = seed % 190;
      var r = (seed % 3) * 0.6 + 0.8;
      out += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#cfe6f2" opacity="0.55"/>';
    }
    return out;
  }

  function deckSlots(x, y, used, highlightLast) {
    var out = '';
    for (var row = 0; row < 3; row++) {
      for (var col = 0; col < 8; col++) {
        var slot = row * 8 + col;
        var sx = x + col * 42;
        var sy = y + (2 - row) * 28;
        if (slot < used) {
          var color = CONTAINER_COLORS[slot % CONTAINER_COLORS.length];
          var glow = highlightLast && slot === used - 1
            ? ' stroke="#ffe9bd" stroke-width="3"' : ' stroke="rgba(0,0,0,.35)" stroke-width="1"';
          out += '<g><rect x="' + sx + '" y="' + sy + '" width="38" height="24" rx="3" fill="' + color + '"' + glow + '/>' +
            '<path d="M' + (sx + 8) + ' ' + sy + 'v24M' + (sx + 19) + ' ' + sy + 'v24M' + (sx + 30) + ' ' + sy + 'v24" stroke="rgba(0,0,0,.28)" stroke-width="2"/></g>';
        } else {
          out += '<rect x="' + sx + '" y="' + sy + '" width="38" height="24" rx="3" fill="rgba(20,52,78,.55)" stroke="#35607f" stroke-dasharray="4 3"/>';
        }
      }
    }
    return out;
  }

  function ship(side, botId, seat, score, capacity, wonLast) {
    var left = side === 0;
    var hullX = left ? 36 : 788;
    var deckX = left ? 66 : 848;
    var nameX = left ? 66 : 1178;
    var anchor = left ? 'start' : 'end';
    var used = BA.START_CAPACITY - capacity;
    var hull = left
      ? 'M36 336 L420 336 L386 392 L86 392 Z'
      : 'M824 336 L1208 336 L1158 392 L858 392 Z';
    var portholes = '';
    for (var i = 0; i < 7; i++) {
      var px = hullX + 70 + i * 44;
      portholes += '<circle cx="' + px + '" cy="368" r="5" fill="#ffd166" opacity="0.85"/>' +
        '<rect x="' + (px - 9) + '" y="402" width="18" height="4" rx="2" fill="#ffb340" opacity="0.28"/>';
    }
    var reflection = '';
    for (var j = 0; j < Math.min(used, 12); j++) {
      var rx = deckX + (j % 8) * 42;
      reflection += '<rect x="' + rx + '" y="' + (400 + Math.floor(j / 8) * 13) +
        '" width="34" height="5" rx="2" fill="' +
        CONTAINER_COLORS[j % CONTAINER_COLORS.length] + '" opacity="0.20"/>';
    }
    return '<g>' +
      '<text x="' + nameX + '" y="196" text-anchor="' + anchor + '" font-size="30" font-weight="700" fill="#fff7e0">' +
        esc(botName(botId)) + '</text>' +
      '<text x="' + nameX + '" y="222" text-anchor="' + anchor + '" font-size="17" fill="#9fc3d8">' +
        'seat ' + seat + (seat === 0 ? ' \u00b7 wins equal bids' : '') + '</text>' +
      deckSlots(deckX, 238, used, wonLast) +
      '<path d="' + hull + '" fill="url(#hull)" stroke="#4a7ea3" stroke-width="2"/>' +
      '<path d="M' + (hullX + 18) + ' 344 L' + (hullX + 366) + ' 344" stroke="#ffb340" stroke-width="3" opacity="0.75"/>' +
      '<rect x="' + (hullX + 30) + '" y="382" width="330" height="7" rx="3" fill="#c98a2d" opacity="0.9"/>' +
      portholes + reflection +
      '<text x="' + nameX + '" y="428" text-anchor="' + anchor + '" font-size="24" font-weight="700" fill="#ffd166">' +
        'leg score ' + score + '</text>' +
      '<text x="' + nameX + '" y="452" text-anchor="' + anchor + '" font-size="17" fill="#cfe6f2">' +
        'capacity left ' + capacity + ' / 24 \u00b7 deck ' + used + ' filled</text>' +
      '</g>';
  }

  function crane(side) {
    var left = side === 0;
    var mastX = left ? 150 : 1094;
    var jibEndX = left ? 520 : 724;
    var dir = left ? 1 : -1;
    var topY = 92;
    var jibY = 128;
    // truss diagonals along the jib
    var truss = '';
    for (var i = 0; i < 6; i++) {
      var x1 = mastX + dir * (30 + i * 56);
      var x2 = mastX + dir * (86 + i * 56);
      var y1 = topY + 4 + i * 5;
      var y2 = topY + 22 + i * 5;
      truss += '<path d="M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 +
        'M' + x1 + ' ' + y2 + ' L' + x2 + ' ' + y1 + '" stroke="#35607f" stroke-width="3" fill="none"/>';
    }
    // trolley + cable + hook above the deck
    var trolleyX = mastX + dir * 250;
    var trolleyY = topY + 24;
    return '<g>' +
      // dock lamp glow behind the crane foot
      '<circle cx="' + (mastX - dir * 58) + '" cy="300" r="34" fill="#ffb340" opacity="0.13"/>' +
      '<path d="M' + (mastX - dir * 58) + ' 336 L' + (mastX - dir * 58) + ' 292" stroke="#27506e" stroke-width="5"/>' +
      '<circle cx="' + (mastX - dir * 58) + '" cy="286" r="8" fill="#ffd166"/>' +
      // A-frame legs with cross braces
      '<g stroke="#2c5a7c" stroke-width="11" stroke-linecap="round" fill="none">' +
      '<path d="M' + (mastX - 40) + ' 336 L' + mastX + ' ' + topY + '"/>' +
      '<path d="M' + (mastX + 40) + ' 336 L' + mastX + ' ' + topY + '"/></g>' +
      '<g stroke="#35607f" stroke-width="4" fill="none">' +
      '<path d="M' + (mastX - 30) + ' 272 L' + (mastX + 30) + ' 272"/>' +
      '<path d="M' + (mastX - 30) + ' 272 L' + (mastX + 20) + ' 208"/>' +
      '<path d="M' + (mastX + 30) + ' 272 L' + (mastX - 20) + ' 208"/>' +
      '<path d="M' + (mastX - 20) + ' 208 L' + (mastX + 20) + ' 208"/></g>' +
      // jib: two chords + truss, counter-jib + counterweight
      '<g stroke="#2c5a7c" stroke-width="9" stroke-linecap="round" fill="none">' +
      '<path d="M' + mastX + ' ' + topY + ' L' + jibEndX + ' ' + jibY + '"/>' +
      '<path d="M' + mastX + ' ' + topY + ' L' + (mastX - dir * 92) + ' 138"/></g>' +
      '<path d="M' + mastX + ' ' + (topY + 20) + ' L' + jibEndX + ' ' + (jibY + 16) +
        '" stroke="#27506e" stroke-width="6" fill="none"/>' + truss +
      '<path d="M' + (mastX - dir * 92) + ' 136 L' + (mastX - dir * 92) + ' 146" stroke="#35607f" stroke-width="4"/>' +
      '<rect x="' + (mastX - dir * 92 - 11) + '" y="146" width="22" height="32" rx="4" fill="#123653" stroke="#35607f"/>' +
      '<path d="M' + mastX + ' ' + (topY + 6) + ' L' + jibEndX + ' ' + (jibY + 4) +
        '" stroke="#ffb340" stroke-width="2" opacity="0.65" fill="none"/>' +
      // operator cabin with lit window
      '<rect x="' + (mastX + dir * 6 - (dir < 0 ? 34 : 0)) + '" y="104" width="34" height="30" rx="4" fill="#0d2a42" stroke="#ffb340" stroke-width="2"/>' +
      '<rect x="' + (mastX + dir * 12 - (dir < 0 ? 34 : 0)) + '" y="110" width="22" height="13" rx="2" fill="#ffd166"/>' +
      // trolley, cable, hook
      '<rect x="' + (trolleyX - 11) + '" y="' + trolleyY + '" width="22" height="13" rx="3" fill="#c98a2d"/>' +
      '<path d="M' + trolleyX + ' ' + (trolleyY + 13) + ' L' + trolleyX + ' 196" stroke="#9fc3d8" stroke-width="2.5"/>' +
      '<path d="M' + (trolleyX - 16) + ' 196 L' + (trolleyX + 16) + ' 196" stroke="#ffd166" stroke-width="4" stroke-linecap="round"/>' +
      '<circle cx="' + mastX + '" cy="86" r="7" fill="#ffb340"/>' +
      '<circle cx="' + jibEndX + '" cy="' + jibY + '" r="5" fill="#ffd166"/>' +
      '</g>';
  }

  function envelope(x, bid, isWinner, revealed, label) {
    var stroke = isWinner ? '#7bf1a8' : '#c98a2d';
    var width = isWinner ? 5 : 2;
    var face = revealed
      ? (bid === null ? 'PASS' : String(bid))
      : '?';
    var sub = revealed ? (bid === null ? 'no bid' : 'sealed bid') : 'sealed';
    return '<g>' +
      '<rect x="' + x + '" y="186" width="132" height="88" rx="10" fill="#f4ecd9" stroke="' + stroke + '" stroke-width="' + width + '"/>' +
      '<path d="M' + x + ' 196 L' + (x + 66) + ' 238 L' + (x + 132) + ' 196" fill="none" stroke="#c98a2d" stroke-width="3"/>' +
      '<text x="' + (x + 66) + '" y="240" text-anchor="middle" font-size="42" font-weight="800" fill="#231303">' + face + '</text>' +
      '<text x="' + (x + 66) + '" y="264" text-anchor="middle" font-size="14" fill="#6b5320">' + sub + '</text>' +
      '<text x="' + (x + 66) + '" y="178" text-anchor="middle" font-size="16" font-weight="700" fill="#ffd166">' + esc(label) + '</text>' +
      '</g>';
  }

  // Two short lines: the pill lives in the centre lane between the hulls,
  // so it never covers a deck, the order label or a score.
  function reasonLines(log, st, cursor) {
    if (cursor >= 60) {
      return log.winner === 'draw'
        ? ['Duel drawn \u2014 equal totals', log.totalA + '\u2013' + log.totalB]
        : [botName(log.winner) + ' wins the duel',
           Math.max(log.totalA, log.totalB) + '\u2013' + Math.min(log.totalA, log.totalB)];
    }
    var row = st.row;
    if (!row) return ['Envelopes sealed', 'both bids open together'];
    var seatBots = row.leg === 1 ? [log.botA, log.botB] : [log.botB, log.botA];
    if (row.winnerSeat < 0) return ['No valid bid \u2014 order unfilled', 'nobody pays'];
    var winner = botName(seatBots[row.winnerSeat]);
    var loser = botName(seatBots[1 - row.winnerSeat]);
    if (row.bids[0] !== null && row.bids[0] === row.bids[1]) {
      return ['Equal bids ' + row.bids[0] + '\u2013' + row.bids[1] +
        ' \u2014 seat 0 wins the tie', winner + ' \u00b7 profit +' + row.profit];
    }
    if (row.bids[1 - row.winnerSeat] === null) {
      return [loser + ' passed \u2014 ' + winner + ' wins',
        'unopposed \u00b7 profit +' + row.profit];
    }
    if (!row.valid[1 - row.winnerSeat]) {
      return [loser + ' bid invalid \u2014 ' + winner + ' wins',
        'profit +' + row.profit];
    }
    return ['Lower bid wins \u2014 ' + row.bids[row.winnerSeat] +
      ' beats ' + row.bids[1 - row.winnerSeat],
      winner + ' \u00b7 profit +' + row.profit];
  }

  function reasonPill(log, st, cursor) {
    var lines = reasonLines(log, st, cursor);
    var longest = Math.max(lines[0].length, lines[1].length);
    var font = Math.min(18, Math.floor(372 / (longest * 0.56)));
    return '<rect x="424" y="360" width="396" height="52" rx="16" ' +
      'fill="rgba(4,20,14,0.92)" stroke="#2a9d8f" stroke-width="1.5"/>' +
      '<text x="622" y="383" text-anchor="middle" font-size="' + font +
      '" font-weight="800" fill="#7bf1a8">' + esc(lines[0]) + '</text>' +
      '<text x="622" y="404" text-anchor="middle" font-size="15" ' +
      'font-weight="700" fill="#b8f4cf">' + esc(lines[1]) + '</text>';
  }

  function sceneState(log, cursor) {
    var legIndex = cursor > 30 ? 1 : 0;
    var seatBots = legIndex === 0 ? [log.botA, log.botB] : [log.botB, log.botA];
    var row = cursor > 0 ? log.legs[Math.floor((cursor - 1) / 30)].rows[(cursor - 1) % 30] : null;
    var capacity = [BA.START_CAPACITY, BA.START_CAPACITY];
    var score = [0, 0];
    if (row && row.leg === legIndex + 1) {
      capacity = row.capacityAfter.slice();
      score = row.scoreAfter.slice();
    } else if (cursor === 30) {
      capacity = log.legs[0].capacityLeft.slice();
      score = log.legs[0].score.slice();
    }
    var nextOrder = cursor < 60
      ? log.orders[cursor % 30] : null;
    var totals = { A: 0, B: 0 };
    for (var step = 0; step < cursor; step++) {
      var r = log.legs[Math.floor(step / 30)].rows[step % 30];
      // Accumulate by seat, not bot id: leg 1 seats are [A, B], leg 2 [B, A].
      // Id-based totals double-count every profit in a mirror match (A == B).
      if (r.winnerSeat >= 0) {
        var winnerIsA = (r.leg === 1) === (r.winnerSeat === 0);
        if (winnerIsA) totals.A += r.profit; else totals.B += r.profit;
      }
    }
    return {
      leg: legIndex + 1, seatBots: seatBots, row: row,
      capacity: capacity, score: score, nextOrder: nextOrder, totals: totals
    };
  }

  function renderScene(container, log, cursor) {
    var st = sceneState(log, cursor);
    var row = st.row;
    var order = row || st.nextOrder;
    var orderBlocks = '';
    if (order) {
      var blocksX = 622 - (order.size * 16 - 2) / 2;
      for (var i = 0; i < order.size; i++) {
        orderBlocks += '<rect x="' + (blocksX + i * 16) + '" y="284" width="14" height="22" rx="2" fill="' +
          CONTAINER_COLORS[(order.index + i) % CONTAINER_COLORS.length] + '" stroke="rgba(0,0,0,.35)"/>';
      }
    }
    var finished = cursor >= 60;
    var orderLabel = finished
      ? 'DUEL COMPLETE'
      : (row ? 'ORDER ' + (row.index + 1) + ' / 30 · LEG ' + row.leg
             : 'NEXT ORDER 1 / 30 · LEG 1');
    var orderDetail = finished
      ? botName(log.botA) + ' ' + log.totalA + ' — ' + log.totalB + ' ' + botName(log.botB)
      : 'size ' + order.size + ' · ceiling ' + order.ceiling + ' pts · cost ' + (3 * order.size);
    var seedClass = log.seed.length > 22 ? 'value seed-tiny'
      : log.seed.length > 13 ? 'value seed-long' : 'value';
    var board =
      '<div class="seed-board">' +
        '<div class="seed-cell"><div class="label">SEED</div><div class="' + seedClass +
          '" title="' + esc(log.seed) + '">' + esc(log.seed) + '</div></div>' +
        '<div class="hash-cell"><div class="label">LOG HASH</div><div class="value">' + esc(log.hash) + '</div></div>' +
        '<div class="meta">Leg <strong>' + st.leg + ' / 2</strong> · order <strong>' +
          Math.min(cursor, 60) + ' / 60</strong><br>duel total: ' +
          esc(botName(log.botA)) + ' <strong>' + st.totals.A + '</strong> — <strong>' +
          st.totals.B + '</strong> ' + esc(botName(log.botB)) + '</div>' +
      '</div>';
    var svg = board +
    '<div class="scene-wrap"><svg viewBox="0 0 1244 470" role="img" ' +
      'aria-label="Night harbour duel scene">' +
      '<defs>' +
        '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#04101d"/><stop offset="0.65" stop-color="#0a2438"/>' +
          '<stop offset="1" stop-color="#123a55"/></linearGradient>' +
        '<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#0d2f47"/><stop offset="1" stop-color="#051524"/></linearGradient>' +
        '<linearGradient id="hull" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#1b425f"/><stop offset="0.55" stop-color="#10283e"/>' +
          '<stop offset="1" stop-color="#081a2c"/></linearGradient>' +
      '</defs>' +
      '<rect width="1244" height="470" fill="url(#sky)"/>' + stars() +
      '<circle cx="1130" cy="62" r="30" fill="#f4ecd9"/><circle cx="1118" cy="54" r="26" fill="#0a2438" opacity="0.35"/>' +
      '<path d="M0 300 L90 300 L90 238 L150 238 L150 300 L250 300 L250 262 L330 262 L330 300 ' +
        'L920 300 L920 252 L1000 252 L1000 300 L1090 300 L1090 228 L1160 228 L1160 300 L1244 300 L1244 470 L0 470 Z" fill="#07182a" opacity="0.75"/>' +
      '<rect y="392" width="1244" height="78" fill="url(#sea)"/>' +
      '<g stroke="#ffb340" stroke-width="3" opacity="0.35" stroke-linecap="round">' +
        '<path d="M120 414 h90M180 436 h60M980 414 h110M1040 438 h70M560 424 h120"/></g>' +
      '<g stroke="#4cc9f0" stroke-width="2" opacity="0.3" stroke-linecap="round">' +
        '<path d="M300 424 h80M860 428 h90M420 448 h70M700 450 h80"/></g>' +
      crane(0) + crane(1) +
      // control tower
      '<g><rect x="592" y="150" width="60" height="186" fill="#0d2a42" stroke="#27506e"/>' +
      '<rect x="566" y="92" width="112" height="62" rx="8" fill="#123653" stroke="#ffb340" stroke-width="2"/>' +
      '<rect x="578" y="104" width="88" height="30" rx="4" fill="#ffd166" opacity="0.9"/>' +
      '<path d="M622 92 L622 58" stroke="#35607f" stroke-width="4"/>' +
      '<circle cx="622" cy="54" r="6" fill="#e63946"/>' +
      '<text x="622" y="84" text-anchor="middle" font-size="15" font-weight="700" fill="#ffd166">CONTROL</text></g>' +
      ship(0, st.seatBots[0], 0, st.score[0], st.capacity[0],
        !!(row && row.winnerSeat === 0 && row.leg === st.leg)) +
      ship(1, st.seatBots[1], 1, st.score[1], st.capacity[1],
        !!(row && row.winnerSeat === 1 && row.leg === st.leg)) +
      envelope(452, row ? row.bids[0] : null,
        !!(row && row.winnerSeat === 0), !!row, botName(st.seatBots[0])) +
      envelope(660, row ? row.bids[1] : null,
        !!(row && row.winnerSeat === 1), !!row, botName(st.seatBots[1])) +
      // hanging order container, then the centre stack in its own lane:
      // order label, container blocks, size/ceiling detail, reason pill
      '<g><path d="M622 154 L622 266" stroke="#9fc3d8" stroke-width="2" stroke-dasharray="5 4"/>' +
      '<path d="M600 282 L622 268 L644 282" stroke="#ffd166" stroke-width="3" fill="none"/>' +
      orderBlocks +
      '<text x="622" y="328" text-anchor="middle" font-size="21" font-weight="800" fill="#fff7e0">' + esc(orderLabel) + '</text>' +
      '<text x="622" y="350" text-anchor="middle" font-size="17" fill="#cfe6f2">' + esc(orderDetail) + '</text>' +
      reasonPill(log, st, cursor) + '</g>' +
      '</svg></div>';
    container.innerHTML = svg;
    return st;
  }

  function statusFor(log, cursor) {
    if (cursor === 0) {
      return 'Envelopes sealed. Press <strong>Step</strong> or <strong>Play</strong> — both bids open together at the tower.';
    }
    var row = log.legs[Math.floor((cursor - 1) / 30)].rows[(cursor - 1) % 30];
    var seatBots = row.leg === 1 ? [log.botA, log.botB] : [log.botB, log.botA];
    function bidText(seat) {
      return row.bids[seat] === null ? 'passed' : 'bid ' + row.bids[seat];
    }
    var text = 'Leg ' + row.leg + ', order ' + (row.index + 1) +
      ' (size ' + row.size + ', ceiling ' + row.ceiling + '): ' +
      '<strong>' + esc(botName(seatBots[0])) + '</strong> ' + bidText(0) + ', ' +
      '<strong>' + esc(botName(seatBots[1])) + '</strong> ' + bidText(1) + '. ';
    if (row.winner) {
      text += '<strong>' + esc(botName(row.winner)) + '</strong> wins (' + esc(row.reason) +
        '), profit +' + row.profit + ', capacity now ' +
        row.capacityAfter[row.winnerSeat] + '.';
    } else {
      text += 'Nobody wins — ' + esc(row.reason) + '.';
    }
    if (cursor === 30) text += ' Leg 1 done — seats swap, capacity resets to 24.';
    if (cursor >= 60) {
      text += ' Duel over: <strong>' + esc(botName(log.botA)) + ' ' + log.totalA +
        ' — ' + log.totalB + ' ' + esc(botName(log.botB)) + '</strong>' +
        (log.winner === 'draw' ? ', a draw.' : ', ' + esc(botName(log.winner)) + ' takes the harbour.');
    }
    return text;
  }

  // ---- duel controller (arena + replay share it) -------------------------
  function makeController(prefix, onRender) {
    var ctl = { log: null, cursor: 0, timer: null };
    function render() {
      renderScene($(prefix + '-scene'), ctl.log, ctl.cursor);
      $(prefix + '-status').innerHTML = statusFor(ctl.log, ctl.cursor);
      $(prefix + '-back').disabled = ctl.cursor <= 0;
      $(prefix + '-step').disabled = ctl.cursor >= 60;
      $(prefix + '-end').disabled = ctl.cursor >= 60;
      $(prefix + '-play').textContent = ctl.timer ? '⏸ Pause' : '▶ Play';
      if (onRender) onRender(ctl);
    }
    function stop() {
      if (ctl.timer) { clearInterval(ctl.timer); ctl.timer = null; }
    }
    ctl.load = function (seed, botA, botB, cursor) {
      stop();
      ctl.log = BA.runDuel(seed, botA, botB);
      ctl.cursor = Math.max(0, Math.min(60, cursor || 0));
      render();
    };
    ctl.setLog = function (log, cursor) {
      stop();
      ctl.log = log;
      ctl.cursor = Math.max(0, Math.min(60, cursor || 0));
      render();
    };
    ctl.goTo = function (cursor) {
      stop();
      ctl.cursor = Math.max(0, Math.min(60, cursor));
      render();
    };
    $(prefix + '-step').addEventListener('click', function () {
      stop(); ctl.cursor = Math.min(60, ctl.cursor + 1); render();
    });
    $(prefix + '-back').addEventListener('click', function () {
      stop(); ctl.cursor = Math.max(0, ctl.cursor - 1); render();
    });
    $(prefix + '-end').addEventListener('click', function () {
      stop(); ctl.cursor = 60; render();
    });
    $(prefix + '-play').addEventListener('click', function () {
      if (ctl.timer) { stop(); render(); return; }
      if (ctl.cursor >= 60) ctl.cursor = 0;
      ctl.timer = setInterval(function () {
        ctl.cursor++;
        if (ctl.cursor >= 60) stop();
        render();
      }, 900);
      render();
    });
    ctl.render = render;
    return ctl;
  }

  // ---- screens ------------------------------------------------------------
  var params = new URLSearchParams(window.location.search);
  var arena = makeController('arena', null);
  var replay = makeController('replay', renderReplayTable);

  function renderReplayTable(ctl) {
    var tbody = document.querySelector('#replay-table tbody');
    var html = '';
    ctl.log.legs.forEach(function (leg, legIndex) {
      var seatBots = legIndex === 0
        ? [ctl.log.botA, ctl.log.botB] : [ctl.log.botB, ctl.log.botA];
      leg.rows.forEach(function (row) {
        var step = legIndex * 30 + row.index + 1;
        var cls = step === ctl.cursor ? 'is-current'
          : step > ctl.cursor ? 'is-future' : '';
        html += '<tr class="' + cls + '" data-step="' + step + '">' +
          '<td><strong>L' + row.leg + ' #' + (row.index + 1) + '</strong></td>' +
          '<td>' + row.size + 'u · ' + row.ceiling + '</td>' +
          '<td>' + (row.bids[0] === null ? 'pass' : row.bids[0]) + ' · ' +
            (row.bids[1] === null ? 'pass' : row.bids[1]) + '</td>' +
          '<td>' + (row.winner
            ? '<span class="win">' + esc(botName(row.winner)) + '</span> +' + row.profit
            : '—') + '</td>' +
          '<td>' + esc(row.reason
            .replace('both passed — order unfilled', 'both passed')
            .replace('equal bids — seat 0 priority', 'tie · seat 0')
            .replace('lower sealed bid', 'lower bid')
            .replace('opponent passed', 'opp. passed')) + '</td></tr>';
      });
    });
    tbody.innerHTML = html;
    Array.prototype.forEach.call(tbody.querySelectorAll('tr'), function (tr) {
      tr.addEventListener('click', function () {
        replay.goTo(Number(tr.getAttribute('data-step')));
      });
    });
    // Scrubber + position label mirror the cursor; the log panel scrolls so
    // the active row sits mid-panel with its neighbours visible around it.
    var scrubber = $('replay-scrubber');
    if (scrubber) scrubber.value = ctl.cursor;
    var position = $('replay-position');
    if (position) {
      position.textContent = ctl.cursor === 0
        ? 'sealed · order 0 / 60'
        : 'leg ' + (ctl.cursor > 30 ? 2 : 1) + ' · order ' + ctl.cursor + ' / 60';
    }
    var scroller = document.querySelector('.replay-scroll');
    var current = tbody.querySelector('tr.is-current');
    if (scroller && current) {
      scroller.scrollTop = Math.max(0,
        current.offsetTop - scroller.clientHeight / 2 + current.offsetHeight / 2);
    } else if (scroller) {
      scroller.scrollTop = 0;
    }
  }

  function renderLeaderboard() {
    var seeds = ['harbour-1', 'harbour-2', 'harbour-3', 'harbour-4',
      'harbour-5', 'harbour-6', 'harbour-7', 'harbour-8'];
    var table = BA.runLeaderboard(seeds);
    $('leaderboard-note').textContent =
      table.length + ' bots · ' + seeds.length + ' seeds (' + seeds.join(', ') +
      ') · ' + (table.length * (table.length - 1) / 2 * seeds.length) + ' duels, both seat orders each.';
    var maxPoints = Math.max.apply(null, table.map(function (r) { return r.points; }));
    document.querySelector('#leaderboard-table tbody').innerHTML =
      table.map(function (row, i) {
        return '<tr><td>' + (i + 1) + '</td><td><strong>' + esc(row.name) + '</strong></td>' +
          '<td>' + row.duels + '</td><td class="win">' + row.wins + '</td>' +
          '<td>' + row.draws + '</td><td class="lose">' + row.losses + '</td>' +
          '<td><strong>' + row.points + '</strong></td>' +
          '<td>' + row.averageScore.toFixed(1) + '</td>' +
          '<td><div class="bar"><div style="width:' +
            Math.round(row.points / maxPoints * 100) + '%"></div></div></td></tr>';
      }).join('');
    $('leaderboard-bots').innerHTML = BA.BOTS.map(function (bot) {
      return '<div class="bot-card"><h3>' + esc(BA.botLabel(bot)) + '</h3><p>' +
        esc(bot.role) + '</p></div>';
    }).join('');
  }

  function versionOpponents(botX, botY) {
    // Three opponents neither version is, so no duel is a bot against itself
    // unless X == Y (then the diff is honestly zero).
    var preference = ['sprint', 'marge', 'kapten', 'zufall', 'taktik', 'taktik2'];
    return preference.filter(function (id) {
      return id !== botX && id !== botY;
    }).slice(0, 3);
  }

  function renderVersion() {
    var botX = $('version-x').value;
    var botY = $('version-y').value;
    var opponents = versionOpponents(botX, botY);
    var result = BA.runVersionComparison(botX, botY, opponents);
    $('version-hint').textContent =
      'Same three opponents (' + opponents.map(botName).join(', ') +
      '), same four seeds; changed orders beside the summary — scroll for the full list.';
    var diffClass = result.diff > 0 ? 'diff-positive'
      : result.diff < 0 ? 'diff-negative' : '';
    $('version-summary').innerHTML =
      '<div class="version-hero">' +
      '<div class="card"><div class="label">VERSION X · ' + esc(botName(botX)) + '</div>' +
        '<div class="big">' + result.totalX + '</div><p class="hint">total score, 12 duels</p></div>' +
      '<div class="card"><div class="label">DIFFERENCE (Y − X)</div>' +
        '<div class="big ' + diffClass + '">' + (result.diff > 0 ? '+' : '') + result.diff + '</div>' +
        '<p class="hint">' + result.changedOrders.length + ' orders changed result</p></div>' +
      '<div class="card"><div class="label">VERSION Y · ' + esc(botName(botY)) + '</div>' +
        '<div class="big">' + result.totalY + '</div><p class="hint">total score, 12 duels</p></div>' +
      '</div>';
    document.querySelector('#version-table tbody').innerHTML =
      result.rows.map(function (row) {
        return '<tr><td>' + esc(botName(row.opponent)) + '</td><td>' + esc(row.seed) + '</td>' +
          '<td>' + row.xScore + '</td><td>' + row.xResult + '</td>' +
          '<td>' + row.yScore + '</td><td>' + row.yResult + '</td>' +
          '<td class="' + (row.diff > 0 ? 'win' : row.diff < 0 ? 'lose' : '') + '">' +
            (row.diff > 0 ? '+' : '') + row.diff + '</td></tr>';
      }).join('');
    document.querySelector('#version-changed tbody').innerHTML =
      result.changedOrders.length
        ? result.changedOrders.map(function (row) {
            return '<tr><td>' + esc(botName(row.opponent)) + '</td>' +
              '<td>' + esc(row.seed) + ' · L' + row.leg + ' #' + (row.index + 1) + '</td>' +
              '<td>' + row.size + 'u · ceil ' + row.ceiling + '</td>' +
              '<td>' + (row.xBid === null ? 'pass' : row.xBid) + ' → +' + row.xProfit + '</td>' +
              '<td>' + (row.yBid === null ? 'pass' : row.yBid) + ' → +' + row.yProfit + '</td></tr>';
          }).join('')
        : '<tr><td colspan="5">No order changed — the versions play identically here.</td></tr>';
  }

  function renderDeveloper() {
    $('developer-bots').innerHTML = BA.BOTS.map(function (bot) {
      return '<div class="dev-bot"><strong>' + esc(BA.botLabel(bot)) +
        '</strong> <code>' + esc(bot.id) + '</code><br><span>' + esc(bot.role) + '</span></div>';
    }).join('');
    refreshExport();
  }

  function refreshExport() {
    $('export-text').value = BA.exportDuelLogJSON(arena.log);
  }

  function showScreen(name) {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
      tab.classList.toggle('is-active', tab.getAttribute('data-screen') === name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.screen'), function (screen) {
      screen.classList.toggle('is-active', screen.id === 'screen-' + name);
    });
    if (name === 'developer') refreshExport();
  }

  // ---- wiring -------------------------------------------------------------
  var defaultSeed = params.get('seed') || 'harbour-7';
  var defaultA = BA.botById(params.get('a')) ? params.get('a') : 'taktik';
  var defaultB = BA.botById(params.get('b')) ? params.get('b') : 'sprint';
  var defaultStep = Math.max(0, Math.min(60, Number(params.get('step')) || 0));

  fillBotSelect($('arena-bot-a'), defaultA);
  fillBotSelect($('arena-bot-b'), defaultB);
  fillBotSelect($('replay-bot-a'), defaultA);
  fillBotSelect($('replay-bot-b'), defaultB);
  fillBotSelect($('version-x'),
    BA.botById(params.get('x')) ? params.get('x') : 'taktik');
  fillBotSelect($('version-y'),
    BA.botById(params.get('y')) ? params.get('y') : 'taktik2');
  $('arena-seed').value = defaultSeed;
  $('replay-seed').value = defaultSeed;

  arena.load(defaultSeed, defaultA, defaultB, defaultStep);
  replay.load(defaultSeed, defaultA, defaultB, defaultStep);
  renderLeaderboard();
  renderVersion();
  renderDeveloper();

  $('arena-new').addEventListener('click', function () {
    arena.load($('arena-seed').value.trim() || 'harbour-7',
      $('arena-bot-a').value, $('arena-bot-b').value, 0);
  });
  $('replay-load').addEventListener('click', function () {
    replay.load($('replay-seed').value.trim() || 'harbour-7',
      $('replay-bot-a').value, $('replay-bot-b').value, 0);
  });
  $('replay-scrubber').addEventListener('input', function () {
    replay.goTo(Number(this.value));
  });
  $('version-run').addEventListener('click', renderVersion);
  $('version-x').addEventListener('change', renderVersion);
  $('version-y').addEventListener('change', renderVersion);

  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
    tab.addEventListener('click', function () {
      showScreen(tab.getAttribute('data-screen'));
    });
  });

  $('export-refresh').addEventListener('click', refreshExport);
  function exportStatus(text, ok) {
    var el = $('export-status');
    el.className = 'import-status ' + (ok ? 'ok' : 'error');
    el.textContent = text;
  }
  $('export-copy').addEventListener('click', function () {
    var text = $('export-text').value;
    $('export-text').select();
    function fallbackCopy() {
      var copied = false;
      try { copied = document.execCommand('copy'); } catch (err) { copied = false; }
      exportStatus(copied ? 'Copied the duel log JSON.'
        : 'Copy blocked here — the JSON is selected, press Ctrl+C.', copied);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        exportStatus('Copied the duel log JSON.', true);
      }, fallbackCopy);
    } else {
      fallbackCopy();
    }
  });
  $('export-download').addEventListener('click', function () {
    var blob = new Blob([$('export-text').value], { type: 'application/json' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    var safeSeed = arena.log.seed.replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '').slice(0, 40) || 'seed';
    link.download = 'botarena-' + safeSeed + '-' + arena.log.hash + '.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  });

  function runImport(text) {
    var status = $('import-status');
    try {
      var log = BA.importDuelLogJSON(text);
      $('replay-seed').value = log.seed;
      $('replay-bot-a').value = log.botA;
      $('replay-bot-b').value = log.botB;
      replay.setLog(log, 60);
      status.className = 'import-status ok';
      status.textContent = 'Imported and verified: seed ' + log.seed + ', hash ' +
        log.hash + ', ' + botName(log.botA) + ' ' + log.totalA + ' — ' +
        log.totalB + ' ' + botName(log.botB) + '. Opening replay…';
      showScreen('replay');
    } catch (err) {
      status.className = 'import-status error';
      status.textContent = 'Import rejected: ' + err.message;
    }
  }
  $('import-run').addEventListener('click', function () {
    runImport($('import-text').value);
  });
  $('import-file').addEventListener('change', function (event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      $('import-text').value = String(reader.result);
      runImport(String(reader.result));
    };
    reader.readAsText(file);
  });

  var startScreen = params.get('screen');
  if (['arena', 'replay', 'leaderboard', 'version', 'developer'].indexOf(startScreen) >= 0) {
    showScreen(startScreen);
  }
})();
