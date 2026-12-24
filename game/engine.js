// BotArena engine — deterministic sealed-bid delivery duels at a night harbour.
// Bot interface: a bot is { id, name, version, role, bid(state) } where bid
// returns an integer bid or null (pass). state shows only what that bot may
// see: { seed, leg, orderIndex, ordersLeft, size, ceiling, capacity, score, seat }.
// Rules: 30 orders, size 1-5, ceiling 8-28, capacity 24 per leg, cost 3/unit.
// A bid is valid only above cost, at or under the ceiling, with capacity left.
// Lowest valid bid wins; equal bids go to seat 0 (fixed seat priority).
// The same 30 orders are played twice with seats swapped; totals decide.
(function (global) {
  'use strict';
  var COST_PER_UNIT = 3;
  var START_CAPACITY = 24;
  var ORDERS_PER_DUEL = 30;
  var TIE_SEAT = 0;

  function hashSeed(text) {
    var h = 2166136261 >>> 0;
    text = String(text);
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function seededRng(seedText) {
    var a = hashSeed(seedText) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function ordersForSeed(seed) {
    var next = seededRng('botarena-orders:' + String(seed));
    var orders = [];
    for (var i = 0; i < ORDERS_PER_DUEL; i++) {
      orders.push({
        index: i,
        size: 1 + Math.floor(next() * 5),
        ceiling: 8 + Math.floor(next() * 21)
      });
    }
    return orders;
  }

  function bidFloor(size) { return COST_PER_UNIT * size + 1; }

  function isValidBid(bid, size, ceiling, capacity) {
    return Number.isInteger(bid) && bid > COST_PER_UNIT * size &&
      bid <= ceiling && capacity >= size;
  }

  function clampToValidBid(intended, state) {
    var floor = bidFloor(state.size);
    if (state.capacity < state.size || floor > state.ceiling) return null;
    var bid = Math.round(intended);
    if (bid < floor) bid = floor;
    if (bid > state.ceiling) bid = state.ceiling;
    return bid;
  }

  function marginRoom(state) { return state.ceiling - COST_PER_UNIT * state.size; }

  // Taktik prices its remaining capacity against the orders still to come:
  // the scarcer capacity gets, the lower the share of the ceiling it bids.
  // v2 adds the lesson v1 taught: capacity is the real budget, so it passes
  // thin-margin orders outright and guards what is left for fat ceilings.
  function adaptiveBid(state, tuning) {
    var floor = bidFloor(state.size);
    if (state.capacity < state.size || floor > state.ceiling) return null;
    var room = marginRoom(state);
    var capacityPerOrder = state.capacity / Math.max(1, state.ordersLeft);
    if (room < tuning.passThinRoom && state.ordersLeft > 8) return null;
    if (capacityPerOrder < 0.45 && room < tuning.passScarceRoom &&
        state.ordersLeft > 6) return null;
    var share = 0.24 + Math.min(0.45, capacityPerOrder * tuning.guard);
    if (state.ordersLeft <= 4) share = tuning.lateShare;
    return clampToValidBid(floor + Math.round((state.ceiling - floor) * share), state);
  }
  var TAKTIK_V1 = { guard: 0.42, passThinRoom: 0, passScarceRoom: 6, lateShare: 0.12 };
  var TAKTIK_V2 = { guard: 0.40, passThinRoom: 6, passScarceRoom: 9, lateShare: 0.14 };

  var BOTS = [
    {
      id: 'sprint', name: 'Sprint',
      role: 'Volume crane — bids a hair over cost to win almost every load it can carry.',
      bid: function (state) {
        if (marginRoom(state) < 4 && state.ordersLeft > 5) return null;
        return clampToValidBid(
          COST_PER_UNIT * state.size + 2 + Math.round(marginRoom(state) * 0.34), state);
      }
    },
    {
      id: 'marge', name: 'Marge',
      role: 'Margin crane — only lifts when the ceiling leaves real profit per unit.',
      bid: function (state) {
        var target = Math.ceil(state.ceiling * 0.70);
        if (target - COST_PER_UNIT * state.size < 5) return null;
        return clampToValidBid(target, state);
      }
    },
    {
      id: 'taktik', name: 'Taktik', version: 'v1',
      role: 'Adaptive dispatcher — prices remaining capacity against orders still to come.',
      bid: function (state) { return adaptiveBid(state, TAKTIK_V1); }
    },
    {
      id: 'taktik2', name: 'Taktik', version: 'v2',
      role: 'Taktik retuned — passes thin-margin orders, guards capacity for fat ceilings, spends it late.',
      bid: function (state) { return adaptiveBid(state, TAKTIK_V2); }
    },
    {
      id: 'zufall', name: 'Dicey',
      role: 'Seeded pseudo-random — the dice decide the bid, the seed fixes the dice: same seed, same bids, every replay.',
      bid: function (state) {
        var roll = seededRng(
          'zufall:' + state.seed + ':' + state.leg + ':' + state.orderIndex)();
        if (roll < 0.10) return null;
        if (marginRoom(state) < 6 && state.ordersLeft > 6) return null;
        var floor = bidFloor(state.size);
        return clampToValidBid(
          floor + (0.05 + roll * 0.55) * Math.max(1, state.ceiling - floor), state);
      }
    },
    {
      id: 'kapten', name: 'Kapten',
      role: 'Harbour captain — steady mid bids, never chases a thin ceiling.',
      bid: function (state) {
        if (marginRoom(state) < 5 && state.ordersLeft > 4) return null;
        return clampToValidBid(
          COST_PER_UNIT * state.size +
            Math.max(2, Math.round(marginRoom(state) * 0.48)), state);
      }
    }
  ];

  function botById(id) {
    for (var i = 0; i < BOTS.length; i++) if (BOTS[i].id === id) return BOTS[i];
    return null;
  }

  function botLabel(bot) { return bot.version ? bot.name + ' ' + bot.version : bot.name; }

  function playLeg(seed, orders, seatBots, leg) {
    var capacity = [START_CAPACITY, START_CAPACITY];
    var score = [0, 0];
    var rows = orders.map(function (order) {
      var bids = seatBots.map(function (bot, seat) {
        var state = {
          seed: seed, leg: leg, orderIndex: order.index,
          ordersLeft: ORDERS_PER_DUEL - order.index,
          size: order.size, ceiling: order.ceiling,
          capacity: capacity[seat], score: score[seat], seat: seat
        };
        var bid = bot.bid(state);
        return bid === undefined ? null : bid;
      });
      var valid = bids.map(function (bid, seat) {
        return isValidBid(bid, order.size, order.ceiling, capacity[seat]);
      });
      var winnerSeat = -1;
      var reason;
      if (valid[0] && valid[1]) {
        if (bids[0] < bids[1]) { winnerSeat = 0; reason = 'lower sealed bid'; }
        else if (bids[1] < bids[0]) { winnerSeat = 1; reason = 'lower sealed bid'; }
        else { winnerSeat = TIE_SEAT; reason = 'equal bids — seat 0 priority'; }
      } else if (valid[0] || valid[1]) {
        winnerSeat = valid[0] ? 0 : 1;
        reason = bids[1 - winnerSeat] === null ? 'opponent passed' : 'opponent bid invalid';
      } else {
        reason = (bids[0] === null && bids[1] === null)
          ? 'both passed — order unfilled' : 'no valid bid — order unfilled';
      }
      var profit = 0;
      if (winnerSeat >= 0) {
        profit = bids[winnerSeat] - COST_PER_UNIT * order.size;
        capacity[winnerSeat] -= order.size;
        score[winnerSeat] += profit;
      }
      return {
        leg: leg, index: order.index, size: order.size, ceiling: order.ceiling,
        bids: bids, valid: valid, winnerSeat: winnerSeat,
        winner: winnerSeat >= 0 ? seatBots[winnerSeat].id : null,
        profit: profit, reason: reason,
        capacityAfter: capacity.slice(), scoreAfter: score.slice()
      };
    });
    return { rows: rows, score: score, capacityLeft: capacity };
  }

  function shortHashOfLog(log) {
    var core = JSON.stringify([
      log.seed, log.botA, log.botB,
      log.legs[0].rows, log.legs[1].rows, log.totalA, log.totalB
    ]);
    var first = ('0000000' + hashSeed(core).toString(16)).slice(-8);
    var second = ('0000' + hashSeed(core + '#harbour').toString(16)).slice(-4);
    return first + second;
  }

  // A developer bot from a pasted config: {name, margin, minProfit}.
  // margin = points bid above cost (3/unit); it passes below minProfit.
  // Config only, never evaluated code, so a pasted bot cannot run scripts.
  function botFromConfig(config) {
    if (!config || typeof config !== 'object') throw new Error('bot config must be an object');
    var name = String(config.name || 'My Bot').slice(0, 24) || 'My Bot';
    var margin = Math.max(1, Math.min(20, Math.round(Number(config.margin) || 2)));
    var minProfit = Math.max(1, Math.min(25, Math.round(Number(config.minProfit) || 1)));
    return {
      id: 'custom', name: name, role: 'Developer bot from a pasted config.',
      bid: function (state) {
        if (state.capacity < state.size) return null;
        var bid = COST_PER_UNIT * state.size + margin;
        if (bid > state.ceiling) bid = state.ceiling;
        if (bid - COST_PER_UNIT * state.size < minProfit) return null;
        return bid;
      }
    };
  }

  function runDuel(seed, botAId, botBId) {
    seed = String(seed);
    var botA = botById(botAId);
    var botB = botById(botBId);
    if (!botA || !botB) throw new Error('Unknown bot: ' + (!botA ? botAId : botBId));
    var orders = ordersForSeed(seed);
    var leg1 = playLeg(seed, orders, [botA, botB], 1);
    var leg2 = playLeg(seed, orders, [botB, botA], 2);
    var totalA = leg1.score[0] + leg2.score[1];
    var totalB = leg1.score[1] + leg2.score[0];
    var log = {
      app: 'BotArena', version: 1, seed: seed, botA: botA.id, botB: botB.id,
      orders: orders, legs: [leg1, leg2], totalA: totalA, totalB: totalB,
      winner: totalA > totalB ? botA.id : totalB > totalA ? botB.id : 'draw'
    };
    log.hash = shortHashOfLog(log);
    return log;
  }

  function runLeaderboard(seeds) {
    seeds = seeds || ['harbour-1', 'harbour-2', 'harbour-3', 'harbour-4',
      'harbour-5', 'harbour-6', 'harbour-7', 'harbour-8'];
    var table = {};
    BOTS.forEach(function (bot) {
      table[bot.id] = {
        id: bot.id, name: botLabel(bot), wins: 0, draws: 0, losses: 0,
        points: 0, totalScore: 0, duels: 0
      };
    });
    for (var i = 0; i < BOTS.length; i++) {
      for (var j = i + 1; j < BOTS.length; j++) {
        seeds.forEach(function (seed) {
          var log = runDuel(seed, BOTS[i].id, BOTS[j].id);
          var rowA = table[BOTS[i].id];
          var rowB = table[BOTS[j].id];
          rowA.duels++; rowB.duels++;
          rowA.totalScore += log.totalA;
          rowB.totalScore += log.totalB;
          if (log.winner === rowA.id) {
            rowA.wins++; rowB.losses++; rowA.points += 3;
          } else if (log.winner === rowB.id) {
            rowB.wins++; rowA.losses++; rowB.points += 3;
          } else {
            rowA.draws++; rowB.draws++; rowA.points++; rowB.points++;
          }
        });
      }
    }
    return Object.keys(table).map(function (id) {
      var row = table[id];
      row.averageScore = row.totalScore / row.duels;
      return row;
    }).sort(function (a, b) {
      return b.points - a.points || b.averageScore - a.averageScore ||
        (a.id < b.id ? -1 : 1);
    });
  }

  // Exhibition league for a developer bot: it faces every built-in bot on
  // every seed (each duel already plays both seat orders). The built-in
  // league table above is untouched.
  function runExhibition(customBot, seeds) {
    seeds = seeds || ['harbour-1', 'harbour-2', 'harbour-3', 'harbour-4',
      'harbour-5', 'harbour-6', 'harbour-7', 'harbour-8'];
    var row = { id: customBot.id, name: customBot.name, wins: 0, draws: 0,
      losses: 0, points: 0, totalScore: 0, duels: 0, perOpponent: [] };
    BOTS.forEach(function (bot) {
      var sub = { opponent: bot.id, wins: 0, draws: 0, losses: 0, points: 0 };
      seeds.forEach(function (seed) {
        var orders = ordersForSeed(seed);
        var leg1 = playLeg(seed, orders, [customBot, bot], 1);
        var leg2 = playLeg(seed, orders, [bot, customBot], 2);
        var mine = leg1.score[0] + leg2.score[1];
        var theirs = leg1.score[1] + leg2.score[0];
        row.duels++; row.totalScore += mine;
        if (mine > theirs) { row.wins++; sub.wins++; row.points += 3; sub.points += 3; }
        else if (mine === theirs) { row.draws++; sub.draws++; row.points++; sub.points++; }
        else { row.losses++; sub.losses++; }
      });
      row.perOpponent.push(sub);
    });
    row.averageScore = row.totalScore / row.duels;
    return row;
  }

  function runVersionComparison(botXId, botYId, opponentIds, seeds) {
    opponentIds = opponentIds || ['sprint', 'marge', 'kapten'];
    seeds = seeds || ['harbour-1', 'harbour-2', 'harbour-3', 'harbour-4'];
    var rows = [];
    var changedOrders = [];
    var totalX = 0;
    var totalY = 0;
    opponentIds.forEach(function (opponentId) {
      seeds.forEach(function (seed) {
        var runX = runDuel(seed, botXId, opponentId);
        var runY = runDuel(seed, botYId, opponentId);
        totalX += runX.totalA;
        totalY += runY.totalA;
        rows.push({
          opponent: opponentId, seed: seed,
          xScore: runX.totalA, yScore: runY.totalA,
          xResult: runX.totalA > runX.totalB ? 'W' : runX.totalA === runX.totalB ? 'D' : 'L',
          yResult: runY.totalA > runY.totalB ? 'W' : runY.totalA === runY.totalB ? 'D' : 'L',
          diff: runY.totalA - runX.totalA
        });
        for (var leg = 0; leg < 2; leg++) {
          for (var k = 0; k < ORDERS_PER_DUEL; k++) {
            var rowX = runX.legs[leg].rows[k];
            var rowY = runY.legs[leg].rows[k];
            // X/Y sit in seat 0 in leg 1 and seat 1 in leg 2 (seats swap);
            // judge by seat, not bot id, so X or Y may also be the opponent.
            var versionSeat = leg === 0 ? 0 : 1;
            var xWon = rowX.winnerSeat === versionSeat;
            var yWon = rowY.winnerSeat === versionSeat;
            if (xWon !== yWon || (xWon && rowX.profit !== rowY.profit)) {
              changedOrders.push({
                opponent: opponentId, seed: seed, leg: leg + 1, index: k,
                size: rowX.size, ceiling: rowX.ceiling,
                xBid: rowX.bids[versionSeat],
                yBid: rowY.bids[versionSeat],
                xProfit: xWon ? rowX.profit : 0,
                yProfit: yWon ? rowY.profit : 0
              });
            }
          }
        }
      });
    });
    return {
      botX: botXId, botY: botYId, rows: rows, changedOrders: changedOrders,
      totalX: totalX, totalY: totalY, diff: totalY - totalX
    };
  }

  function exportDuelLogJSON(log) {
    return JSON.stringify(log, null, 2);
  }

  function importDuelLogJSON(text) {
    var log;
    try { log = JSON.parse(text); } catch (err) {
      throw new Error('Not valid JSON: ' + err.message);
    }
    function fail(message) { throw new Error('Invalid duel log: ' + message); }
    if (!log || typeof log !== 'object') fail('top level must be an object');
    if (log.app !== 'BotArena') fail('app must be "BotArena"');
    if (log.version !== 1) fail('version must be 1');
    if (typeof log.seed !== 'string' || log.seed.length === 0) fail('seed missing');
    if (!botById(log.botA)) fail('unknown botA "' + log.botA + '"');
    if (!botById(log.botB)) fail('unknown botB "' + log.botB + '"');
    if (!Array.isArray(log.orders) || log.orders.length !== ORDERS_PER_DUEL) {
      fail('orders must list exactly ' + ORDERS_PER_DUEL + ' orders');
    }
    log.orders.forEach(function (order, i) {
      if (!order || order.index !== i ||
          !(order.size >= 1 && order.size <= 5) ||
          !(order.ceiling >= 8 && order.ceiling <= 28)) {
        fail('order ' + i + ' out of range');
      }
    });
    if (!Array.isArray(log.legs) || log.legs.length !== 2) fail('legs must list 2 legs');
    log.legs.forEach(function (leg, legIndex) {
      if (!leg || !Array.isArray(leg.rows) || leg.rows.length !== ORDERS_PER_DUEL) {
        fail('leg ' + (legIndex + 1) + ' must list ' + ORDERS_PER_DUEL + ' rows');
      }
    });
    var expected = runDuel(log.seed, log.botA, log.botB);
    if (JSON.stringify(log.orders) !== JSON.stringify(expected.orders)) {
      fail('orders do not match a replay of seed + bots');
    }
    if (log.winner !== expected.winner) {
      fail('winner does not match a replay of seed + bots');
    }
    if (log.totalA !== expected.totalA || log.totalB !== expected.totalB) {
      fail('totals do not match a replay of seed + bots');
    }
    if (log.hash !== expected.hash) fail('hash does not match a replay of seed + bots');
    if (JSON.stringify(log.legs) !== JSON.stringify(expected.legs)) {
      fail('rows do not match a replay of seed + bots');
    }
    return expected;
  }

  var api = {
    COST_PER_UNIT: COST_PER_UNIT,
    START_CAPACITY: START_CAPACITY,
    ORDERS_PER_DUEL: ORDERS_PER_DUEL,
    TIE_SEAT: TIE_SEAT,
    BOTS: BOTS,
    botById: botById,
    botLabel: botLabel,
    ordersForSeed: ordersForSeed,
    isValidBid: isValidBid,
    runDuel: runDuel,
    runLeaderboard: runLeaderboard,
    botFromConfig: botFromConfig,
    runExhibition: runExhibition,
    runVersionComparison: runVersionComparison,
    exportDuelLogJSON: exportDuelLogJSON,
    importDuelLogJSON: importDuelLogJSON,
    shortHashOfLog: shortHashOfLog
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.BotArena = api;
})(typeof window !== 'undefined' ? window : globalThis);
