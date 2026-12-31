// Live 6-Max 5NL Cash Game Simulator Engine, Micro-Pool Bot AI,
// Instant Street-by-Street ABC Coach, and PokerStars .txt Hand History Exporter.
// Pure client-side JS - zero dependencies.

window.POKER_SIM = (function () {
  const D = window.POKER_DATA;
  const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"];
  const SUITS = ["s", "h", "d", "c"];
  const RANK_VAL = Object.fromEntries(RANKS.map((r, i) => [r, i + 2])); // 2..14

  const SB = 0.02;
  const BB = 0.05;
  const START_STACK = 5.0; // 100bb at 5NL CAD

  const BOT_PROFILES = [
    {
      seat: 1,
      name: "Hero",
      isHero: true,
      hud: "Hero",
      style: "You",
    },
    {
      seat: 2,
      name: "MapleFish52",
      isHero: false,
      hud: "52/7",
      tag: "Loose Passive",
      vpip: 0.52,
      pfr: 0.08,
      limpFreq: 0.42,
      threeBet: 0.02,
      cbet: 0.48,
      foldToCbet: 0.34,
      aggression: 0.16,
      bluffFreq: 0.06,
      passive: true,
    },
    {
      seat: 3,
      name: "ONT_Reg22",
      isHero: false,
      hud: "22/18",
      tag: "TAG Reg",
      vpip: 0.23,
      pfr: 0.19,
      limpFreq: 0.0,
      threeBet: 0.08,
      cbet: 0.65,
      foldToCbet: 0.45,
      aggression: 0.35,
      bluffFreq: 0.22,
      passive: false,
    },
    {
      seat: 4,
      name: "BluffMoose38",
      isHero: false,
      hud: "38/26",
      tag: "Aggro Rec",
      vpip: 0.38,
      pfr: 0.26,
      limpFreq: 0.08,
      threeBet: 0.11,
      cbet: 0.78,
      foldToCbet: 0.38,
      aggression: 0.48,
      bluffFreq: 0.34,
      passive: false,
    },
    {
      seat: 5,
      name: "TimbitNit14",
      isHero: false,
      hud: "14/11",
      tag: "Tight Nit",
      vpip: 0.14,
      pfr: 0.11,
      limpFreq: 0.02,
      threeBet: 0.035,
      cbet: 0.62,
      foldToCbet: 0.56,
      aggression: 0.22,
      bluffFreq: 0.08,
      passive: true,
    },
    {
      seat: 6,
      name: "CallStation48",
      isHero: false,
      hud: "48/9",
      tag: "Calling Station",
      vpip: 0.48,
      pfr: 0.09,
      limpFreq: 0.32,
      threeBet: 0.025,
      cbet: 0.45,
      foldToCbet: 0.26,
      aggression: 0.14,
      bluffFreq: 0.05,
      passive: true,
    },
  ];

  // --- Utilities ---
  function r2(x) {
    return Math.round(x * 100) / 100;
  }

  function fmtMoney(x) {
    return "$" + r2(x).toFixed(2);
  }

  function fmtBB(x) {
    return (x / BB).toFixed(1).replace(/\.0$/, "") + "bb";
  }

  function makeDeck() {
    const d = [];
    for (const r of RANKS) for (const s of SUITS) d.push(r + s);
    for (let i = d.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
  }

  function cardsToHandClass(c1, c2) {
    const v1 = RANK_VAL[c1[0]], v2 = RANK_VAL[c2[0]];
    const s1 = c1[1], s2 = c2[1];
    if (v1 === v2) return c1[0] + c2[0];
    const hi = v1 > v2 ? c1[0] : c2[0];
    const lo = v1 > v2 ? c2[0] : c1[0];
    return hi + lo + (s1 === s2 ? "s" : "o");
  }

  // Approximate preflop percentile (0 = AA best, 1 = 72o worst) for fast bot decisions
  function preflopStrength(c1, c2) {
    const v1 = RANK_VAL[c1[0]], v2 = RANK_VAL[c2[0]];
    const hi = Math.max(v1, v2), lo = Math.min(v1, v2);
    const suited = c1[1] === c2[1];
    if (hi === lo) {
      // Pairs: AA=0.005, 22=0.38
      return Math.max(0.004, (14 - hi) * 0.028 + 0.005);
    }
    let score = (14 - hi) * 0.052 + (14 - lo) * 0.036;
    const gap = hi - lo;
    if (suited) score -= 0.095;
    if (gap === 1 && lo >= 4) score -= 0.045;
    else if (gap === 2 && lo >= 5) score -= 0.02;
    if (hi === 14 && suited) score -= 0.06;
    if (hi >= 12 && lo >= 10) score -= 0.06;
    return Math.min(0.99, Math.max(0.015, score));
  }

  // --- Exact 5-to-7 Card Hand Evaluator ---
  function eval5(cards) {
    const vals = cards.map((c) => RANK_VAL[c[0]]).sort((a, b) => b - a);
    const suits = cards.map((c) => c[1]);
    const isFlush = suits.every((s) => s === suits[0]);

    const counts = {};
    for (const v of vals) counts[v] = (counts[v] || 0) + 1;
    const groups = Object.entries(counts)
      .map(([v, cnt]) => ({ v: parseInt(v, 10), cnt }))
      .sort((a, b) => b.cnt - a.cnt || b.v - a.v);

    let isStraight = false;
    let straightHi = 0;
    if (groups.length === 5) {
      if (vals[0] - vals[4] === 4) {
        isStraight = true;
        straightHi = vals[0];
      } else if (vals[0] === 14 && vals[1] === 5 && vals[2] === 4 && vals[3] === 3 && vals[4] === 2) {
        isStraight = true;
        straightHi = 5;
      }
    }

    let cat = 0;
    let kickers = [];
    let name = "High Card";

    if (isStraight && isFlush) {
      cat = 8;
      kickers = [straightHi];
      name = straightHi === 14 ? "Royal Flush" : "Straight Flush";
    } else if (groups[0].cnt === 4) {
      cat = 7;
      kickers = [groups[0].v, groups[1].v];
      name = "Four of a Kind";
    } else if (groups[0].cnt === 3 && groups[1].cnt === 2) {
      cat = 6;
      kickers = [groups[0].v, groups[1].v];
      name = "Full House";
    } else if (isFlush) {
      cat = 5;
      kickers = vals;
      name = "Flush";
    } else if (isStraight) {
      cat = 4;
      kickers = [straightHi];
      name = "Straight";
    } else if (groups[0].cnt === 3) {
      cat = 3;
      kickers = [groups[0].v, groups[1].v, groups[2].v];
      name = "Three of a Kind";
    } else if (groups[0].cnt === 2 && groups[1].cnt === 2) {
      cat = 2;
      kickers = [groups[0].v, groups[1].v, groups[2].v];
      name = "Two Pair";
    } else if (groups[0].cnt === 2) {
      cat = 1;
      kickers = [groups[0].v, groups[1].v, groups[2].v, groups[3].v];
      name = "Pair";
    } else {
      cat = 0;
      kickers = vals;
      name = "High Card";
    }

    let score = cat * 1e10;
    for (let i = 0; i < kickers.length; i++) {
      score += kickers[i] * Math.pow(16, 4 - i);
    }
    return { cat, score, name, kickers };
  }

  function evaluateBest(cards) {
    if (cards.length < 5) return { cat: 0, score: 0, name: "High Card", kickers: [] };
    if (cards.length === 5) return eval5(cards);
    let best = null;
    const n = cards.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        for (let k = j + 1; k < n; k++) {
          for (let l = k + 1; l < n; l++) {
            for (let m = l + 1; m < n; m++) {
              const r = eval5([cards[i], cards[j], cards[k], cards[l], cards[m]]);
              if (!best || r.score > best.score) best = r;
            }
          }
        }
      }
    }
    return best;
  }

  // Classify postflop made hand + draws + board texture for bot AI and ABC coach
  function analyzePostflop(hole, board) {
    const all = [...hole, ...board];
    const ev = evaluateBest(all);
    const hv = hole.map((c) => RANK_VAL[c[0]]).sort((a, b) => b - a);
    const bv = board.map((c) => RANK_VAL[c[0]]).sort((a, b) => b - a);
    const bUnique = [...new Set(bv)].sort((a, b) => b - a);
    const topBoard = bUnique[0];
    const secondBoard = bUnique[1] || 0;

    // Board texture
    const bSuits = {};
    for (const c of board) bSuits[c[1]] = (bSuits[c[1]] || 0) + 1;
    const maxBoardSuit = Math.max(...Object.values(bSuits));
    const bPaired = bUnique.length < bv.length;
    let connected = false;
    if (bUnique.length >= 3) {
      for (let i = 0; i <= bUnique.length - 3; i++) {
        if (bUnique[i] - bUnique[i + 2] <= 4) connected = true;
      }
    }
    const isLowBoard = topBoard <= 10;
    const isWet = maxBoardSuit >= 3 || (maxBoardSuit === 2 && connected) || (connected && isLowBoard);
    const isDryHigh = topBoard >= 12 && !connected && maxBoardSuit <= 2;

    // Made hand tier (0 = air .. 6 = monster)
    let madeClass = "air";
    let strength = 0.15;

    const isPocket = hv[0] === hv[1];
    if (ev.cat >= 4) {
      madeClass = "monster";
      strength = 0.96;
    } else if (ev.cat === 3) {
      madeClass = isPocket ? "set" : "trips";
      strength = 0.91;
    } else if (ev.cat === 2) {
      const heroPairs = hole.filter((c) => bv.includes(RANK_VAL[c[0]])).length;
      if (heroPairs >= 2 || (isPocket && bPaired && hv[0] > topBoard)) {
        madeClass = "two_pair";
        strength = 0.85;
      } else if (bPaired && heroPairs === 1) {
        if (hv.includes(topBoard)) {
          const kicker = hv[0] === topBoard ? hv[1] : hv[0];
          if (kicker >= 11) {
            madeClass = "tptk";
            strength = 0.73;
          } else {
            madeClass = "top_pair_weak";
            strength = 0.6;
          }
        } else {
          madeClass = "second_pair";
          strength = 0.46;
        }
      } else {
        madeClass = "underpair";
        strength = 0.35;
      }
    } else if (ev.cat === 1) {
      if (isPocket && hv[0] > topBoard) {
        madeClass = "overpair";
        strength = 0.82;
      } else if (hv.includes(topBoard)) {
        const kicker = hv[0] === topBoard ? hv[1] : hv[0];
        if (kicker >= 11) {
          madeClass = "tptk";
          strength = 0.75;
        } else {
          madeClass = "top_pair_weak";
          strength = 0.62;
        }
      } else if (hv.includes(secondBoard) || (isPocket && hv[0] > secondBoard)) {
        madeClass = "second_pair";
        strength = 0.46;
      } else if (!bPaired) {
        madeClass = "weak_pair";
        strength = 0.34;
      } else {
        madeClass = "air";
        strength = 0.2;
      }
    } else {
      if (hv[0] > topBoard && hv[1] > topBoard) {
        madeClass = "overcards";
        strength = 0.28;
      } else if (hv[0] === 14) {
        madeClass = "ace_high";
        strength = 0.26;
      }
    }

    // Exact non-overlapping outs on flop/turn (flush + straight + pair-to-two-pair/trips)
    let flushOuts = 0;
    let straightOuts = 0;
    let pairOuts = 0;
    let hasFD = false;
    let hasOESD = false;
    let hasGutshot = false;
    if (board.length < 5) {
      const seen = new Set(all);
      const suitCounts = {};
      for (const c of all) suitCounts[c[1]] = (suitCounts[c[1]] || 0) + 1;
      let fdSuit = null;
      for (const [s, cnt] of Object.entries(suitCounts)) {
        if (cnt === 4 && hole.some((c) => c[1] === s)) {
          hasFD = true;
          fdSuit = s;
        }
      }

      // Ranks that complete a straight
      const presentRanks = new Set(all.map((c) => RANK_VAL[c[0]]));
      if (presentRanks.has(14)) presentRanks.add(1);
      const straightRankSet = new Set();
      if (ev.cat < 4) {
        for (let r = 2; r <= 14; r++) {
          if (presentRanks.has(r)) continue;
          const test = new Set(presentRanks);
          test.add(r);
          if (r === 14) test.add(1);
          for (let hi = 5; hi <= 14; hi++) {
            let ok = true;
            for (let k = 0; k < 5; k++) if (!test.has(hi - k)) ok = false;
            if (ok) {
              straightRankSet.add(r);
              break;
            }
          }
        }
        if (straightRankSet.size >= 2) hasOESD = true;
        else if (straightRankSet.size === 1) hasGutshot = true;
      }

      // If hero holds a real made pair (not just board pair) + draw, count non-overlapping two-pair/trips outs
      const hasRealPair = ev.cat === 1 && !bPaired;
      const holeRankSet = new Set(hv);

      for (const r of RANKS) {
        const rv = RANK_VAL[r];
        for (const s of SUITS) {
          const card = r + s;
          if (seen.has(card)) continue;
          if (hasFD && s === fdSuit) {
            flushOuts++;
          } else if (straightRankSet.has(rv)) {
            straightOuts++;
          } else if (hasRealPair && (hasFD || hasOESD || hasGutshot) && holeRankSet.has(rv)) {
            pairOuts++;
          }
        }
      }
    }

    const outs = flushOuts + straightOuts + pairOuts;
    const baseDraw =
      hasFD && hasOESD
        ? "combo_draw"
        : hasFD && hasGutshot
        ? "combo_draw"
        : hasFD
        ? "flush_draw"
        : hasOESD
        ? "oesd"
        : hasGutshot
        ? "gutshot"
        : "none";
    const drawType =
      baseDraw !== "none" && pairOuts > 0
        ? `pair + ${baseDraw.replace("_", " ")}`
        : baseDraw;

    // Exact 1-card (turn) or 2-card (flop) hit probability
    const remCards = 52 - all.length;
    let drawEq = 0;
    if (outs > 0 && board.length === 4) {
      drawEq = Math.round((100 * outs) / remCards);
    } else if (outs > 0 && board.length === 3) {
      const miss2 = ((remCards - outs) / remCards) * ((remCards - 1 - outs) / (remCards - 1));
      drawEq = Math.round(100 * (1 - miss2));
    }

    return {
      ev,
      madeClass,
      strength,
      outs,
      outBreakdown: { flushOuts, straightOuts, pairOuts },
      drawType,
      drawEq,
      boardInfo: { topBoard, isLowBoard, isWet, isDryHigh, bPaired, maxBoardSuit },
    };
  }

  // --- Position Helpers (6-Max) ---
  function assignPositions6Max(activeSeatNums, btnSeat) {
    const idx = activeSeatNums.indexOf(btnSeat);
    const ordered = activeSeatNums.slice(idx).concat(activeSeatNums.slice(0, idx));
    const labels = ["BTN", "SB", "BB", "LJ", "HJ", "CO"];
    const map = {};
    ordered.forEach((s, i) => (map[s] = labels[i]));
    return map;
  }

  // --- ABC Coach Grader ---
  function getChartById(id) {
    return D.CHARTS.find((c) => c.id === id);
  }

  function chartAction(chartId, handClass) {
    const c = getChartById(chartId);
    if (!c) return "fold";
    for (const [act, set] of Object.entries(c.actions)) {
      if (set.has(handClass)) return act;
    }
    return "fold";
  }

  function gradeHeroDecision(hand, actionType, amountTo) {
    const hero = hand.players.find((p) => p.isHero);
    const hc = cardsToHandClass(hero.cards[0], hero.cards[1]);
    const pos = hero.pos;
    const toCall = r2(Math.max(0, hand.currentBet - hero.streetBet));
    const pot = hand.pot;

    // --- PREFLOP GRADING ---
    if (hand.street === "PREFLOP") {
      // Case 1: RFI (folded to hero, no limps, no raises)
      if (hand.preflopRaises === 0 && hand.preflopLimps === 0 && pos !== "BB") {
        const chartMap = { LJ: "rfi_lj", HJ: "rfi_hj", CO: "rfi_co", BTN: "rfi_btn", SB: "rfi_sb" };
        const rec = chartAction(chartMap[pos], hc); // raise or fold
        if (actionType === "call") {
          return {
            street: "PREFLOP",
            action: "Limp",
            grade: "leak",
            title: "Never Open-Limp at Micro Cash",
            detail: `With ${hc} in ${pos}, either open-raise (2.5-3bb) or fold. Open-limping loses money to high micro rake and multiway pots.`,
          };
        }
        if (rec === "raise" && actionType === "raise") {
          const szBB = amountTo / BB;
          if (szBB >= 2.0 && szBB <= 3.5) {
            return {
              street: "PREFLOP",
              action: `Raise ${fmtBB(amountTo)}`,
              grade: "optimal",
              title: "Clean ABC Open",
              detail: `${hc} is a standard ${pos} open-raise (${fmtBB(amountTo)}).`,
            };
          }
          return {
            street: "PREFLOP",
            action: `Raise ${fmtBB(amountTo)}`,
            grade: "ok",
            title: "Right Hand, Off-Standard Size",
            detail: `${hc} is a good ${pos} open, but default to 2.5bb (or 3bb from SB) instead of ${fmtBB(amountTo)}.`,
          };
        }
        if (rec === "fold" && actionType === "fold") {
          return {
            street: "PREFLOP",
            action: "Fold",
            grade: "optimal",
            title: "Disciplined Preflop Fold",
            detail: `${hc} is outside the Stage 1 ${pos} opening chart.`,
          };
        }
        if (rec === "raise" && actionType === "fold") {
          return {
            street: "PREFLOP",
            action: "Fold",
            grade: "leak",
            title: `Missed Open in ${pos}`,
            detail: `${hc} is a profitable open-raise from ${pos} in 6-Max ABC charts.`,
          };
        }
        return {
          street: "PREFLOP",
          action: `Raise ${fmtBB(amountTo)}`,
          grade: "leak",
          title: `Too Loose in ${pos}`,
          detail: `${hc} is a fold from ${pos} in Stage 1 ABC ranges - opening too wide early/OOP bleeds to micro rake.`,
        };
      }

      // Case 2: Facing Limper(s), no raises yet
      if (hand.preflopRaises === 0 && hand.preflopLimps > 0) {
        const ipSeat = pos === "BTN" || pos === "CO";
        const strongIso = ipSeat
          ? D.expandRange("66+, A2s+, K9s+, Q9s+, J9s+, T9s, A9o+, KTo+, QTo+, JTo")
          : D.expandRange("77+, A9s+, A5s, KTs+, QTs+, JTs, ATo+, KJo+, QJo");
        const isStrong = strongIso.has(hc);
        if (pos === "BB" && toCall === 0) {
          if (isStrong && actionType === "raise") {
            return { street: "PREFLOP", action: `Iso ${fmtBB(amountTo)}`, grade: "optimal", title: "Good BB Isolation", detail: `Isolating weak limpers with ${hc} builds the pot with a big range advantage.` };
          }
          if (!isStrong && actionType === "check") {
            return { street: "PREFLOP", action: "Check", grade: "optimal", title: "Free Flop in BB", detail: `Taking a free flop with ${hc} vs limpers is clean ABC poker.` };
          }
          if (isStrong && actionType === "check") {
            return { street: "PREFLOP", action: "Check", grade: "ok", title: "Missed Value Iso", detail: `${hc} is strong enough to iso-raise limpers from BB for value (4-5bb).` };
          }
          return { street: "PREFLOP", action: `Raise ${fmtBB(amountTo)}`, grade: "ok", title: "Loose BB Iso OOP", detail: `Be careful bloating pots OOP with ${hc} against sticky limpers.` };
        }
        if (isStrong && actionType === "raise") {
          const targetBB = 3 + hand.preflopLimps + (pos === "SB" ? 1 : 0);
          const szBB = amountTo / BB;
          return {
            street: "PREFLOP",
            action: `Iso ${fmtBB(amountTo)}`,
            grade: szBB >= targetBB - 0.5 ? "optimal" : "ok",
            title: szBB >= targetBB - 0.5 ? "Textbook Limper Isolation" : "Iso Size Slightly Small",
            detail: `Rule: 3bb + 1bb per limper (+1bb OOP) = ~${targetBB}bb. Great job isolating fish with ${hc}!`,
          };
        }
        if (isStrong && actionType === "call") {
          return { street: "PREFLOP", action: "Over-limp", grade: "leak", title: "Don't Over-Limp Strong Hands", detail: `Raise ${hc} to ${3 + hand.preflopLimps}bb+ to isolate the fish heads-up instead of inviting the blinds in cheaply.` };
        }
        if (!isStrong && actionType === "fold") {
          return { street: "PREFLOP", action: "Fold", grade: "optimal", title: "Clean Fold vs Limper", detail: `Folding weak hands like ${hc} avoids high-rake multiway traps.` };
        }
        if (actionType === "call" && pos === "SB") {
          return { street: "PREFLOP", action: "SB Over-limp", grade: "leak", title: "Watchlist #3: SB Bleed", detail: `SB over-limping bleeds money OOP to high micro rake. Iso-raise strong hands or fold.` };
        }
        return { street: "PREFLOP", action: actionType, grade: "ok", title: "Marginal Limp Spot", detail: `With ${hc} vs limpers, prefer isolating strong hands IP and folding dominated offsuit trash.` };
      }

      // Case 3: Facing Single Open Raise (2-Bet)
      if (hand.preflopRaises === 1) {
        let chartId = "vs_open_co_lj";
        if (pos === "SB") chartId = "vs_open_sb_btn";
        else if (pos === "BTN") chartId = "vs_open_btn_co";
        else if (pos === "BB") {
          const opener = hand.players.find((p) => p.name === hand.lastPreflopRaiser);
          chartId = opener && (opener.pos === "BTN" || opener.pos === "SB" || opener.pos === "CO") ? "vs_open_bb_btn" : "vs_open_bb_lj";
        }
        const rec = chartAction(chartId, hc); // threebet, call, or fold
        const userAct = actionType === "raise" ? "threebet" : actionType;
        if (pos === "SB" && userAct === "call") {
          return {
            street: "PREFLOP",
            action: "SB Flat Call",
            grade: "leak",
            title: "Watchlist #3: Never Flat in SB!",
            detail: `SB flatting vs opens is poison at high-rake micros (invites BB squeezes and OOP multiway traps). Play strict 3-Bet or Fold from SB with ${hc}.`,
          };
        }
        if (userAct === rec) {
          return {
            street: "PREFLOP",
            action: userAct === "threebet" ? `3-Bet ${fmtBB(amountTo)}` : userAct === "call" ? "Call" : "Fold",
            grade: "optimal",
            title: "Exact Stage-1 Chart Play",
            detail: `${hc} in ${pos} vs open is a standard ${rec === "threebet" ? "3-Bet" : rec}.`,
          };
        }
        if (rec === "threebet" && userAct === "call") {
          return { street: "PREFLOP", action: "Call", grade: "ok", title: "Passive vs Open (Missed 3-Bet)", detail: `${hc} is strong enough to 3-bet for value/initiative here instead of flatting.` };
        }
        return {
          street: "PREFLOP",
          action: userAct === "threebet" ? `3-Bet ${fmtBB(amountTo)}` : userAct,
          grade: "leak",
          title: `Off-Chart vs Open (${pos})`,
          detail: `In Stage 1 ABC, ${hc} in ${pos} facing an open should be a ${rec === "threebet" ? "3-Bet" : rec.toUpperCase()}.`,
        };
      }

      // Case 4: Facing 3-Bet+
      if (hand.preflopRaises >= 2) {
        const postOrder = ["SB", "BB", "LJ", "HJ", "CO", "BTN"];
        const threeBettor = hand.players.find((p) => p.name === hand.lastPreflopRaiser);
        const inPos = threeBettor
          ? postOrder.indexOf(pos) > postOrder.indexOf(threeBettor.pos)
          : pos === "BTN";
        const chartId = inPos ? "vs_3bet_ip" : "vs_3bet_oop";
        const rec = chartAction(chartId, hc); // fourbet, call, fold
        const userAct = actionType === "raise" ? "fourbet" : actionType;
        if (userAct === rec) {
          return {
            street: "PREFLOP",
            action: userAct === "fourbet" ? `4-Bet ${fmtBB(amountTo)}` : userAct,
            grade: "optimal",
            title: "Disciplined vs 3-Bet",
            detail: `Right call ${inPos ? "IP" : "OOP"} against micro 3-bets with ${hc} (${rec}).`,
          };
        }
        if (rec === "fold" && userAct === "call") {
          return {
            street: "PREFLOP",
            action: "Call 3-Bet",
            grade: "leak",
            title: "Watchlist #2: Over-Calling 3-Bets",
            detail: `Micro 3-bets are value-heavy. Calling ${hc} ${inPos ? "IP" : "OOP"} here bleeds money to dominated pairs and big kickers.`,
          };
        }
        return {
          street: "PREFLOP",
          action: userAct,
          grade: rec === "fourbet" && userAct === "call" ? "ok" : "leak",
          title: `Suboptimal vs 3-Bet`,
          detail: `Stage 1 chart play with ${hc} ${inPos ? "IP" : "OOP"} facing a 3-bet is ${rec.toUpperCase()}.`,
        };
      }
    }

    // --- POSTFLOP GRADING ---
    const pf = analyzePostflop(hero.cards, hand.board);
    const activeVillains = hand.players.filter((p) => !p.isHero && !p.folded);
    const multiway = activeVillains.length >= 2;
    const facingPassiveRaise =
      hand.streetRaises >= 2 &&
      hand.lastStreetAggressor &&
      BOT_PROFILES.find((b) => b.name === hand.lastStreetAggressor)?.passive;
    const vsStation = activeVillains.some((v) => v.passive);
    const reqEq = toCall > 0 ? (100 * toCall) / (pot + toCall) : 0;

    // 1. Facing a bet or raise
    if (toCall > 0) {
      // Watchlist #2: Passive villain turn/river raise vs one pair
      if (facingPassiveRaise && (hand.street === "TURN" || hand.street === "RIVER") && pf.strength < 0.83) {
        if (actionType === "fold") {
          return {
            street: hand.street,
            action: "Fold",
            grade: "optimal",
            title: "Watchlist #2 Mastered! Great Fold",
            detail: `Passive villain (${hand.lastStreetAggressor}) raised on the ${hand.street.toLowerCase()}. Folding one-pair (${pf.ev.name}) here saves huge stacks at 5NL.`,
          };
        }
        return {
          street: hand.street,
          action: actionType === "call" ? "Call" : "Raise",
          grade: "leak",
          title: "Watchlist #2: Paying Off Passive Raise",
          detail: `Passive micro villains almost always hold Two Pair+ when raising turns/rivers. Continuing with ${pf.ev.name} burns bb/100.`,
        };
      }

      // Monster / Two Pair+ facing bet
      if (pf.strength >= 0.84) {
        if (actionType === "fold") {
          return { street: hand.street, action: "Fold", grade: "leak", title: "Never Fold a Monster!", detail: `You have ${pf.ev.name} - folding here throws away a huge pot.` };
        }
        if (actionType === "raise" && pf.boardInfo.isWet && hand.street === "FLOP") {
          return { street: hand.street, action: `Raise ${fmtBB(amountTo)}`, grade: "optimal", title: "Fast-Play Strong Hand on Wet Board", detail: `Great raise with ${pf.ev.name} on a wet board - charge draws and top pair now!` };
        }
        return { street: hand.street, action: actionType === "raise" ? `Raise ${fmtBB(amountTo)}` : "Call", grade: "optimal", title: "Strong Continue with Value", detail: `Continuing with ${pf.ev.name} is clear value.` };
      }

      // Strong Top Pair / Overpair facing single bet
      if (pf.strength >= 0.68) {
        if (actionType === "fold") {
          return { street: hand.street, action: "Fold", grade: "leak", title: "Over-Folding Strong Top Pair", detail: `Folding ${pf.ev.name} to a single bet (${reqEq.toFixed(0)}% pot odds) is too nitty.` };
        }
        return { street: hand.street, action: actionType === "call" ? "Call" : `Raise ${fmtBB(amountTo)}`, grade: "optimal", title: "Solid Value Continue", detail: `${pf.ev.name} is well ahead of villain's betting range here.` };
      }

      // Weak Top Pair facing a passive villain donk-lead on a paired board
      if (pf.madeClass === "top_pair_weak" && pf.boardInfo.bPaired && vsStation && hand.street !== "FLOP") {
        if (actionType === "fold") {
          return { street: hand.street, action: "Fold", grade: "optimal", title: "Respectful Fold vs Passive Lead", detail: `Good discipline! A passive villain leading big on a paired ${hand.street.toLowerCase()} often has trips or a better kicker.` };
        }
        if (actionType === "call") {
          return { street: hand.street, action: "Call", grade: "ok", title: "Cautious Call on Paired Board", detail: `Acceptable bluff-catch with weak top pair, but be ready to fold if passive villain barrels again.` };
        }
      }

      // Draws & Pot Odds check
      if (pf.drawType !== "none" && hand.street !== "RIVER") {
        const ob = pf.outBreakdown || {};
        const outDetail = ob.pairOuts > 0
          ? `${pf.outs} outs (${ob.flushOuts + ob.straightOuts} draw + ${ob.pairOuts} two-pair/trips)`
          : `${pf.outs} outs`;
        if (pf.drawType === "combo_draw" || pf.outs >= 12) {
          if (actionType === "fold") {
            return { street: hand.street, action: "Fold", grade: "leak", title: "Math Error: Folded Big Draw", detail: `You have ${pf.drawType.replace("_", " ")} with ${outDetail} (~${pf.drawEq}% equity) vs ${reqEq.toFixed(0)}% needed - never fold this!` };
          }
          return { street: hand.street, action: actionType === "raise" ? "Semi-Bluff Raise" : "Call", grade: "optimal", title: "Strong Draw / Pair+Draw Continue", detail: `With ${pf.drawType.replace("_", " ")} (${outDetail}, ~${pf.drawEq}% equity vs ${reqEq.toFixed(0)}% needed), continuing prints EV.` };
        }
        if (pf.drawEq + 4 >= reqEq) {
          if (actionType === "call" || actionType === "raise") {
            return { street: hand.street, action: actionType === "call" ? "Call" : "Semi-Bluff Raise", grade: "optimal", title: "Profitable Draw Pot Odds", detail: `Your ${pf.drawType.replace("_", " ")} (${outDetail}, ~${pf.drawEq}% equity) beats the ${reqEq.toFixed(0)}% required pot odds.` };
          }
          return { street: hand.street, action: "Fold", grade: "ok", title: "Tight Draw Fold", detail: `You had ~${pf.drawEq}% equity (${outDetail}) against ${reqEq.toFixed(0)}% pot odds - calling was slightly +EV.` };
        } else {
          if (actionType === "fold") {
            return { street: hand.street, action: "Fold", grade: "optimal", title: "Clean Pot-Odds Fold", detail: `Good math! You needed ${reqEq.toFixed(0)}% equity to call, and your ${pf.drawType.replace("_", " ")} (${outDetail}) only has ~${pf.drawEq}%.` };
          }
          return { street: hand.street, action: "Call", grade: "leak", title: "Chasing Without Pot Odds", detail: `You needed ${reqEq.toFixed(0)}% equity to call, but ${outDetail} only gives ~${pf.drawEq}% on this street.` };
        }
      }

      // Medium or weak pair vs single bet
      if (pf.strength >= 0.44) {
        if (actionType === "call" && reqEq <= 30) {
          return { street: hand.street, action: "Call", grade: "optimal", title: "Standard Bluff-Catch", detail: `Calling with ${pf.ev.name} vs a reasonable bet (${reqEq.toFixed(0)}% odds) is solid.` };
        }
        if (actionType === "fold" && reqEq >= 28) {
          return { street: hand.street, action: "Fold", grade: "optimal", title: "Disciplined Fold vs Heavy Bet", detail: `Releasing a medium pair vs a big ${reqEq.toFixed(0)}%-odds bet avoids paying off stronger hands.` };
        }
        return { street: hand.street, action: actionType, grade: "ok", title: "Close Bluff-Catch Spot", detail: `Marginal spot with ${pf.ev.name} facing ${reqEq.toFixed(0)}% pot odds.` };
      }

      // Weak pair / underpair facing bet
      if (pf.madeClass === "weak_pair" || pf.madeClass === "underpair") {
        if (actionType === "fold") {
          return { street: hand.street, action: "Fold", grade: "optimal", title: "Disciplined Fold (Weak Pair)", detail: `Good fold! A weak pair (${pf.ev.name}) rarely holds up against a ${reqEq.toFixed(0)}%-odds bet at 5NL.` };
        }
        return { street: hand.street, action: actionType, grade: reqEq <= 22 ? "ok" : "leak", title: reqEq <= 22 ? "Thin Bluff-Catch (Weak Pair)" : "Over-Calling Weak Pair", detail: `Calling ${reqEq.toFixed(0)}% pot odds with a weak pair (${pf.ev.name}) loses long-term against value-heavy micro bets.` };
      }

      // Pure air facing bet
      if (actionType === "fold") {
        return { street: hand.street, action: "Fold", grade: "optimal", title: "Clean Fold with Air", detail: `No pair, no draw facing a bet (${reqEq.toFixed(0)}% odds) - easy fold.` };
      }
      return { street: hand.street, action: actionType, grade: "leak", title: "Spewing / Floating Pure Air", detail: `Continuing with ${pf.ev.name} and no draw against a micro bet burns chips.` };
    }

    // 2. Checked to Hero (toCall === 0)
    const isPFA = hand.lastPreflopRaiser === hero.name;

    // Strong value (TPGK+, Overpair, Two Pair, Set, Monster) -> BET!
    if (pf.strength >= 0.7) {
      if (actionType === "bet") {
        const isAllIn =
          amountTo >= hero.stack - 0.001 ||
          activeVillains.every((v) => v.stack <= amountTo + 0.001);
        if (isAllIn) {
          return {
            street: hand.street,
            action: `All-In (${fmtBB(amountTo)})`,
            grade: "optimal",
            title: "Clean Value Jam (All-In)",
            detail: `Getting the rest of the stack in with ${pf.ev.name} (${fmtBB(amountTo)} into ${fmtBB(pot)}) extracts maximum value!`,
          };
        }
        const frac = amountTo / Math.max(0.01, pot);
        if (vsStation && frac < 0.45) {
          return { street: hand.street, action: `Bet ${Math.round(frac * 100)}%`, grade: "ok", title: "Good Value, Size Bigger vs Fish", detail: `Betting ${pf.ev.name} is right, but against calling stations size up to 60-75% pot to print max value!` };
        }
        return { street: hand.street, action: `Bet ${Math.round(frac * 100)}%`, grade: "optimal", title: "Relentless ABC Value Bet", detail: `Extracting clear value with ${pf.ev.name} (${fmtBB(amountTo)} into ${fmtBB(pot)}).` };
      }
      return { street: hand.street, action: "Check", grade: "leak", title: "Missed Value Bet!", detail: `Don't slowplay ${pf.ev.name} at 5NL - bet 50-70% pot to get paid by worse pairs and draws.` };
    }

    // Medium showdown value (weak top pair, second pair)
    if (pf.strength >= 0.44) {
      if (actionType === "check") {
        return { street: hand.street, action: "Check", grade: "optimal", title: "Good Pot Control", detail: `Checking ${pf.ev.name} protects your check-back range and keeps the pot manageable.` };
      }
      return { street: hand.street, action: `Bet ${fmtBB(amountTo)}`, grade: "ok", title: "Thin Value / Protection Bet", detail: `Thin bet with ${pf.ev.name} - fine vs passive fish, just be ready to fold to raises.` };
    }

    // Draws checked to hero (including pair + draw)
    if (pf.drawType !== "none" && hand.street !== "RIVER" && (pf.outs >= 8 || pf.drawType.includes("flush") || pf.drawType.includes("oesd"))) {
      return {
        street: hand.street,
        action: actionType === "bet" ? `Semi-Bluff ${fmtBB(amountTo)}` : "Check",
        grade: "optimal",
        title: actionType === "bet" ? "Strong Semi-Bluff" : "Free Card Taken",
        detail: `${actionType === "bet" ? "Semi-bluffing" : "Taking a free card with"} your ${pf.drawType.replace("_", " ")} (${pf.outs} outs, ~${pf.drawEq}% equity) is solid ABC poker.`,
      };
    }

    // Weak pair / third pair checked to hero
    if (pf.madeClass === "weak_pair" || pf.madeClass === "underpair") {
      if (actionType === "check") {
        return { street: hand.street, action: "Check", grade: "optimal", title: "Good Showdown Check (Weak Pair)", detail: `Checking a weak pair (${pf.ev.name}) keeps the pot small and lets you reach showdown cheaply instead of turning your pair into a bluff.` };
      }
      return { street: hand.street, action: `Bet ${fmtBB(amountTo)}`, grade: "ok", title: "Thin Bet with Weak Pair", detail: `Betting a weak pair (${pf.ev.name}) rarely gets called by worse - checking to showdown is cleaner ABC.` };
    }

    // Air checked to hero -> Watchlist #1 check!
    if (isPFA && hand.street === "FLOP") {
      if (multiway || pf.boardInfo.isWet) {
        if (actionType === "check") {
          return {
            street: "FLOP",
            action: "Check",
            grade: "optimal",
            title: "Watchlist #1 Fixed! Good Check-Back",
            detail: `Great discipline skipping an autopilot c-bet ${multiway ? "in a multiway pot" : "on a wet/connected flop"} with ${pf.ev.name}.`,
          };
        }
        return {
          street: "FLOP",
          action: `C-Bet ${fmtBB(amountTo)}`,
          grade: "leak",
          title: "Watchlist #1: Autopilot Flop C-Bet!",
          detail: `Don't c-bet pure air ${multiway ? "multiway (3+ players)" : "on a low/wet connected board"}! Check back and give up.`,
        };
      }
      if (pf.boardInfo.isDryHigh && !multiway) {
        if (actionType === "bet" && amountTo / pot <= 0.45) {
          return { street: "FLOP", action: `C-Bet ${Math.round((100 * amountTo) / pot)}%`, grade: "optimal", title: "Textbook Range C-Bet", detail: `Small ~33% c-bet heads-up on a dry high board prints easy folds.` };
        }
        if (actionType === "check") {
          return { street: "FLOP", action: "Check", grade: "ok", title: "Safe Check (Dry Flop)", detail: `Checking air is never terrible, though a small 33% range c-bet works great HU on dry high boards.` };
        }
        return { street: "FLOP", action: `C-Bet ${Math.round((100 * amountTo) / pot)}%`, grade: "ok", title: "C-Bet Slightly Large for Air", detail: `On dry high boards heads-up, prefer a smaller 33% pot c-bet with bluffs.` };
      }
    }

    if (actionType === "check") {
      return { street: hand.street, action: "Check", grade: "optimal", title: "Disciplined Give-Up", detail: `No need to fire bluffs with pure air at 5NL - checking keeps variance low.` };
    }
    return {
      street: hand.street,
      action: `Bluff ${fmtBB(amountTo)}`,
      grade: vsStation ? "leak" : "ok",
      title: vsStation ? "Don't Bluff Calling Stations!" : "Aggressive Bluff",
      detail: vsStation
        ? "Trying to bluff a 48-52 VPIP calling station with air burns money at 5NL."
        : "Watch bluff frequency at micros - most profit comes from blueline value.",
    };
  }

  // --- Bot AI Decision Engine ---
  function decideBotAction(hand, bot) {
    const toCall = r2(Math.max(0, hand.currentBet - bot.streetBet));
    const maxPut = bot.stack;
    const pot = hand.pot;

    if (hand.street === "PREFLOP") {
      const str = preflopStrength(bot.cards[0], bot.cards[1]); // 0 best .. 1 worst
      const rnd = Math.random();

      // Forced limper mode hook: if bot is designated limper and no raise yet
      if (hand.forceLimpSeat === bot.seat && hand.preflopRaises === 0 && toCall <= BB) {
        hand.forceLimpSeat = null;
        return { type: "call" };
      }

      if (hand.preflopRaises === 0) {
        if (str <= bot.pfr * (bot.pos === "BTN" || bot.pos === "CO" ? 1.4 : bot.pos === "SB" ? 1.25 : 0.85)) {
          const openSize = r2(Math.min(bot.streetBet + bot.stack, (2.5 + hand.preflopLimps) * BB));
          if (openSize > hand.currentBet) return { type: "raise", to: openSize };
        }
        if (toCall === 0) return { type: "check" };
        if (str <= bot.vpip && rnd < bot.limpFreq + (bot.pos === "SB" ? 0.25 : 0)) {
          return { type: "call" };
        }
        return { type: "fold" };
      }

      // Facing 1 raise
      if (hand.preflopRaises === 1) {
        if (str <= bot.threeBet * (bot.pos === "BTN" ? 1.2 : 1.0)) {
          const mult = bot.pos === "SB" || bot.pos === "BB" ? 3.8 : 3.0;
          const sz = r2(Math.min(bot.streetBet + bot.stack, Math.max(hand.currentBet + hand.minRaise, hand.currentBet * mult)));
          if (sz > hand.currentBet) return { type: "raise", to: sz };
        }
        const callThresh = bot.vpip * (bot.pos === "BB" ? 1.15 : 0.72);
        if (str <= callThresh && toCall <= 6 * BB) return { type: "call" };
        return { type: "fold" };
      }

      // Facing 3-bet+ (4-bet QQ+, AKs, AKo)
      if (str <= 0.065) {
        const sz = r2(Math.min(bot.streetBet + bot.stack, hand.currentBet * 2.4));
        if (sz > hand.currentBet && hand.preflopRaises === 2) return { type: "raise", to: sz };
        return { type: "call" };
      }
      if (str <= (bot.passive ? 0.14 : 0.1) && toCall <= 12 * BB) return { type: "call" };
      return { type: "fold" };
    }

    // Postflop Bot AI
    const pf = analyzePostflop(bot.cards, hand.board);
    const rnd = Math.random();
    const isPFA = hand.lastPreflopRaiser === bot.name;

    if (toCall === 0) {
      // Betting for value
      if (pf.strength >= 0.68 || (pf.strength >= 0.58 && !bot.passive)) {
        const frac = bot.passive ? 0.55 : pf.boardInfo.isWet ? 0.66 : 0.45;
        const amt = r2(Math.max(BB, Math.min(maxPut, pot * frac)));
        return { type: "bet", to: amt };
      }
      // C-bet or semi-bluff
      if (isPFA && hand.street === "FLOP" && rnd < bot.cbet) {
        const amt = r2(Math.max(BB, Math.min(maxPut, pot * (pf.boardInfo.isDryHigh ? 0.33 : 0.55))));
        return { type: "bet", to: amt };
      }
      if ((pf.drawType === "flush_draw" || pf.drawType === "oesd" || pf.drawType === "combo_draw") && rnd < bot.aggression + 0.25) {
        const amt = r2(Math.max(BB, Math.min(maxPut, pot * 0.55)));
        return { type: "bet", to: amt };
      }
      if (rnd < bot.bluffFreq * 0.55) {
        const amt = r2(Math.max(BB, Math.min(maxPut, pot * 0.5)));
        return { type: "bet", to: amt };
      }
      return { type: "check" };
    }

    // Facing a bet/raise postflop
    const potOdds = (100 * toCall) / (pot + toCall);
    // Passive villains only raise with Two Pair+!
    if (pf.strength >= 0.84 && hand.streetRaises < 3 && (rnd < (bot.passive ? 0.65 : 0.55))) {
      const raiseTo = r2(Math.min(bot.streetBet + bot.stack, Math.max(hand.currentBet + hand.minRaise, hand.currentBet * (bot.passive ? 2.2 : 2.8))));
      if (raiseTo > hand.currentBet) return { type: "raise", to: raiseTo };
    }
    if (pf.strength >= 0.65) return { type: "call" };
    if (pf.drawType !== "none" && hand.street !== "RIVER" && (pf.drawEq + (bot.passive ? 10 : 5) >= potOdds)) {
      if (pf.drawType === "combo_draw" && !bot.passive && rnd < 0.45 && hand.streetRaises < 2) {
        const raiseTo = r2(Math.min(bot.streetBet + bot.stack, hand.currentBet * 2.8));
        if (raiseTo > hand.currentBet) return { type: "raise", to: raiseTo };
      }
      return { type: "call" };
    }
    if (pf.strength >= 0.42 && (toCall <= pot * 0.85 || bot.passive) && rnd > bot.foldToCbet * 0.6) {
      return { type: "call" };
    }
    if (pf.strength >= 0.3 && bot.passive && toCall <= pot * 0.6 && rnd > bot.foldToCbet) {
      return { type: "call" };
    }
    if (!bot.passive && hand.streetRaises === 1 && rnd < bot.bluffFreq * 0.28 && bot.stack > toCall * 3) {
      const raiseTo = r2(Math.min(bot.streetBet + bot.stack, hand.currentBet * 2.6));
      if (raiseTo > hand.currentBet) return { type: "raise", to: raiseTo };
    }
    return { type: "fold" };
  }

  // --- PokerStars Ontario .txt Hand History Formatter ---
  function formatPokerStarsTimestamp(d) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ET`;
  }

  function formatPokerStarsHand(hand) {
    const lines = [];
    lines.push(
      `PokerStars Hand #${hand.handId}:  Hold'em No Limit ($0.02/$0.05 CAD) - ${hand.timestamp}`
    );
    lines.push(`Table 'SimLab 6-Max #1' 6-max Seat #${hand.btnSeat} is the button`);
    for (const p of hand.players) {
      lines.push(`Seat ${p.seat}: ${p.name} (${fmtMoney(p.startStack)} in chips) `);
    }
    for (const ln of hand.hhLines) {
      lines.push(ln);
    }
    lines.push("*** SUMMARY ***");
    lines.push(`Total pot ${fmtMoney(hand.summaryTotalPot)} | Rake ${fmtMoney(hand.rake)} `);
    if (hand.board.length) {
      lines.push(`Board [${hand.board.join(" ")}]`);
    }
    for (const p of hand.players) {
      const posNote = p.seat === hand.btnSeat ? " (button)" : p.pos === "SB" ? " (small blind)" : p.pos === "BB" ? " (big blind)" : "";
      if (p.wonAmount > 0) {
        if (hand.reachedShowdown && !p.folded) {
          lines.push(`Seat ${p.seat}: ${p.name}${posNote} showed [${p.cards.join(" ")}] and won (${fmtMoney(p.wonAmount)}) with ${p.finalHandName}`);
        } else {
          lines.push(`Seat ${p.seat}: ${p.name}${posNote} collected (${fmtMoney(p.wonAmount)})`);
        }
      } else if (hand.reachedShowdown && !p.folded) {
        lines.push(`Seat ${p.seat}: ${p.name}${posNote} showed [${p.cards.join(" ")}] and lost with ${p.finalHandName}`);
      } else if (p.foldedStreet === "PREFLOP") {
        lines.push(`Seat ${p.seat}: ${p.name}${posNote} folded before Flop${p.invested === 0 ? " (didn't bet)" : ""}`);
      } else {
        lines.push(`Seat ${p.seat}: ${p.name}${posNote} folded on the ${p.foldedStreet ? p.foldedStreet[0] + p.foldedStreet.slice(1).toLowerCase() : "Flop"}`);
      }
    }
    return lines.join("\n") + "\n";
  }

  // --- Table Session Manager ---
  function createTable(heroName = "Hero") {
    let handCounter = 990000000000 + Math.floor(Date.now() % 100000000);
    const stacks = {};
    BOT_PROFILES.forEach((b) => (stacks[b.seat] = START_STACK));

    return {
      heroName: (heroName || "Hero").trim() || "Hero",
      btnSeat: 3, // Starts Hero on LJ/CO/BTN cleanly
      autoTopUp: true,
      drillMode: "ring", // ring | action | limpers | sb | threebet
      stacks,
      hand: null,
      historyHH: [],
      sessionStats: { hands: 0, netBB: 0, optimal: 0, ok: 0, leaks: 0 },

      setHeroName(name) {
        const clean = String(name || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 20) || "Hero";
        this.heroName = clean;
        if (this.hand) {
          const hp = this.hand.players.find((p) => p.isHero);
          if (hp) hp.name = clean;
        }
        return clean;
      },

      newHand() {
        handCounter++;
        // Rotate button unless drill mode locks Hero's seat
        if (this.drillMode === "sb") {
          this.btnSeat = 6; // Seat 1 (Hero) becomes SB
        } else if (this.drillMode === "limpers") {
          this.btnSeat = 1; // Hero on BTN facing limpers
        } else {
          this.btnSeat = (this.btnSeat % 6) + 1;
        }

        // Top up stacks
        BOT_PROFILES.forEach((b) => {
          if (this.autoTopUp || stacks[b.seat] < 2.0) stacks[b.seat] = START_STACK;
        });

        // Deal cards (if drill mode = action / sb / threebet, re-deal until Hero has a playable/borderline hand)
        let deck, dealt;
        for (let attempt = 0; attempt < 25; attempt++) {
          deck = makeDeck();
          dealt = {};
          BOT_PROFILES.forEach((b) => (dealt[b.seat] = [deck.pop(), deck.pop()]));
          const hc = cardsToHandClass(dealt[1][0], dealt[1][1]);
          if (this.drillMode === "ring") break;
          const str = preflopStrength(dealt[1][0], dealt[1][1]);
          if (this.drillMode === "action" && str <= 0.42) break;
          if (this.drillMode === "limpers" && str <= 0.36) break;
          if (this.drillMode === "sb" && str <= 0.38) break;
          if (this.drillMode === "threebet" && str <= 0.22) break;
        }

        const seatNums = BOT_PROFILES.map((b) => b.seat);
        const posMap = assignPositions6Max(seatNums, this.btnSeat);

        const players = BOT_PROFILES.map((b) => ({
          ...b,
          name: b.isHero ? this.heroName : b.name,
          pos: posMap[b.seat],
          startStack: r2(stacks[b.seat]),
          stack: r2(stacks[b.seat]),
          cards: dealt[b.seat],
          streetBet: 0,
          invested: 0,
          folded: false,
          foldedStreet: null,
          allIn: false,
          actedThisStreet: false,
          wonAmount: 0,
          finalHandName: "",
        }));

        const hand = {
          handId: String(handCounter),
          timestamp: formatPokerStarsTimestamp(new Date()),
          btnSeat: this.btnSeat,
          players,
          deck,
          board: [],
          street: "PREFLOP",
          pot: 0,
          currentBet: BB,
          minRaise: BB,
          preflopRaises: 0,
          preflopLimps: 0,
          streetRaises: 0,
          lastPreflopRaiser: null,
          lastStreetAggressor: null,
          forceLimpSeat: null,
          hhLines: [],
          uiLog: [],
          coachLogs: [],
          finished: false,
          reachedShowdown: false,
          rake: 0,
          summaryTotalPot: 0,
          actorIdx: 0,
          heroNetBB: 0,
          rawHH: "",
        };

        // Pick a fish to limp in "limpers" drill mode
        if (this.drillMode === "limpers") {
          const early = players.find((p) => !p.isHero && (p.pos === "LJ" || p.pos === "HJ" || p.pos === "CO"));
          if (early) hand.forceLimpSeat = early.seat;
        }

        // Post blinds
        const sbP = players.find((p) => p.pos === "SB");
        const bbP = players.find((p) => p.pos === "BB");
        postBlind(hand, sbP, SB, "small");
        postBlind(hand, bbP, BB, "big");

        const hero = players.find((p) => p.isHero);
        hand.hhLines.push("*** HOLE CARDS ***");
        hand.hhLines.push(`Dealt to ${hero.name} [${hero.cards.join(" ")}]`);
        hand.uiLog.push(`New 5NL Hand (#${hand.handId.slice(-5)}) - You are ${hero.pos} with ${hero.cards.join(" ")}.`);

        // First to act preflop: LJ
        hand.actorIdx = players.findIndex((p) => p.pos === "LJ");
        this.hand = hand;

        // Run bots until Hero's turn (or hand ends)
        this.advanceUntilHero();
        return hand;
      },

      heroAct(actionType, amountTo = 0) {
        const hand = this.hand;
        if (!hand || hand.finished) return;
        const actor = hand.players[hand.actorIdx];
        if (!actor || !actor.isHero) return;

        // Grade Hero decision BEFORE mutating state
        const grade = gradeHeroDecision(hand, actionType, amountTo);
        if (grade) {
          hand.coachLogs.push(grade);
          if (grade.grade === "optimal") this.sessionStats.optimal++;
          else if (grade.grade === "ok") this.sessionStats.ok++;
          else this.sessionStats.leaks++;
        }

        applyAction(hand, actor, actionType, amountTo);
        this.advanceUntilHero();
      },

      advanceUntilHero() {
        const hand = this.hand;
        let guard = 0;
        while (hand && !hand.finished && guard++ < 80) {
          // Check if only 1 non-folded player remains
          const alive = hand.players.filter((p) => !p.folded);
          if (alive.length === 1) {
            finishByFold(this, hand, alive[0]);
            return;
          }

          // Check if betting round is complete
          if (isStreetComplete(hand)) {
            if (hand.street === "RIVER" || countAbleToAct(hand) <= 1) {
              // Run out remaining board cards if all-in
              while (hand.board.length < 5) {
                dealNextStreet(hand, true);
              }
              finishShowdown(this, hand);
              return;
            }
            dealNextStreet(hand, false);
            continue;
          }

          const actor = hand.players[hand.actorIdx];
          if (actor.folded || actor.allIn) {
            hand.actorIdx = (hand.actorIdx + 1) % hand.players.length;
            continue;
          }

          if (actor.isHero) {
            return; // Pause for user input
          }

          const decision = decideBotAction(hand, actor);
          applyAction(hand, actor, decision.type, decision.to || 0);
        }
      },
    };
  }

  function postBlind(hand, p, amt, kind) {
    const pay = r2(Math.min(p.stack, amt));
    p.stack = r2(p.stack - pay);
    p.streetBet = r2(p.streetBet + pay);
    p.invested = r2(p.invested + pay);
    hand.pot = r2(hand.pot + pay);
    if (p.stack === 0) p.allIn = true;
    hand.hhLines.push(`${p.name}: posts ${kind} blind ${fmtMoney(pay)}`);
  }

  function applyAction(hand, p, type, amountTo) {
    const toCall = r2(Math.max(0, hand.currentBet - p.streetBet));

    if (type === "fold") {
      p.folded = true;
      p.foldedStreet = hand.street;
      p.actedThisStreet = true;
      hand.hhLines.push(`${p.name}: folds `);
      hand.uiLog.push(`${p.pos} (${p.name}) folds`);
    } else if (type === "check" || (type === "call" && toCall === 0)) {
      p.actedThisStreet = true;
      hand.hhLines.push(`${p.name}: checks `);
      hand.uiLog.push(`${p.pos} (${p.name}) checks`);
    } else if (type === "call") {
      const pay = r2(Math.min(p.stack, toCall));
      p.stack = r2(p.stack - pay);
      p.streetBet = r2(p.streetBet + pay);
      p.invested = r2(p.invested + pay);
      hand.pot = r2(hand.pot + pay);
      p.actedThisStreet = true;
      if (p.stack === 0) p.allIn = true;
      if (hand.street === "PREFLOP" && hand.preflopRaises === 0) hand.preflopLimps++;
      hand.hhLines.push(`${p.name}: calls ${fmtMoney(pay)}${p.allIn ? " and is all-in" : ""}`);
      hand.uiLog.push(`${p.pos} (${p.name}) calls ${fmtBB(pay)}`);
    } else if (type === "bet") {
      const pay = r2(Math.min(p.stack, Math.max(BB, amountTo)));
      p.stack = r2(p.stack - pay);
      p.streetBet = r2(p.streetBet + pay);
      p.invested = r2(p.invested + pay);
      hand.pot = r2(hand.pot + pay);
      hand.currentBet = p.streetBet;
      hand.minRaise = pay;
      hand.streetRaises++;
      hand.lastStreetAggressor = p.name;
      if (p.stack === 0) p.allIn = true;
      hand.players.forEach((o) => {
        if (!o.folded && !o.allIn) o.actedThisStreet = false;
      });
      p.actedThisStreet = true;
      hand.hhLines.push(`${p.name}: bets ${fmtMoney(pay)}${p.allIn ? " and is all-in" : ""}`);
      hand.uiLog.push(`${p.pos} (${p.name}) bets ${fmtBB(pay)}`);
    } else if (type === "raise") {
      const maxTo = r2(p.streetBet + p.stack);
      const minTo = r2(Math.min(maxTo, hand.currentBet + hand.minRaise));
      const finalTo = r2(Math.min(maxTo, Math.max(minTo, amountTo)));
      const pay = r2(finalTo - p.streetBet);
      const raiseDelta = r2(finalTo - hand.currentBet);
      p.stack = r2(p.stack - pay);
      p.streetBet = finalTo;
      p.invested = r2(p.invested + pay);
      hand.pot = r2(hand.pot + pay);
      if (raiseDelta > hand.minRaise) hand.minRaise = raiseDelta;
      hand.currentBet = finalTo;
      hand.streetRaises++;
      hand.lastStreetAggressor = p.name;
      if (hand.street === "PREFLOP") {
        hand.preflopRaises++;
        hand.lastPreflopRaiser = p.name;
      }
      if (p.stack === 0) p.allIn = true;
      hand.players.forEach((o) => {
        if (!o.folded && !o.allIn) o.actedThisStreet = false;
      });
      p.actedThisStreet = true;
      hand.hhLines.push(`${p.name}: raises ${fmtMoney(raiseDelta)} to ${fmtMoney(finalTo)}${p.allIn ? " and is all-in" : ""}`);
      hand.uiLog.push(`${p.pos} (${p.name}) raises to ${fmtBB(finalTo)}`);
    }

    hand.actorIdx = (hand.actorIdx + 1) % hand.players.length;
  }

  function countAbleToAct(hand) {
    return hand.players.filter((p) => !p.folded && !p.allIn).length;
  }

  function isStreetComplete(hand) {
    const alive = hand.players.filter((p) => !p.folded);
    if (alive.length <= 1) return true;
    for (const p of alive) {
      if (p.allIn) continue;
      if (!p.actedThisStreet) return false;
      if (r2(hand.currentBet - p.streetBet) > 0.001) return false;
    }
    return true;
  }

  function dealNextStreet(hand, runoutOnly) {
    hand.players.forEach((p) => {
      p.streetBet = 0;
      p.actedThisStreet = false;
    });
    hand.currentBet = 0;
    hand.minRaise = BB;
    hand.streetRaises = 0;
    hand.lastStreetAggressor = null;

    if (hand.street === "PREFLOP") {
      hand.street = "FLOP";
      const flop = [hand.deck.pop(), hand.deck.pop(), hand.deck.pop()];
      hand.board.push(...flop);
      hand.hhLines.push(`*** FLOP *** [${flop.join(" ")}]`);
      hand.uiLog.push(`--- FLOP: ${flop.join(" ")} (Pot ${fmtBB(hand.pot)}) ---`);
    } else if (hand.street === "FLOP") {
      hand.street = "TURN";
      const turn = hand.deck.pop();
      hand.board.push(turn);
      hand.hhLines.push(`*** TURN *** [${hand.board.slice(0, 3).join(" ")}] [${turn}]`);
      hand.uiLog.push(`--- TURN: ${turn} (Pot ${fmtBB(hand.pot)}) ---`);
    } else if (hand.street === "TURN") {
      hand.street = "RIVER";
      const river = hand.deck.pop();
      hand.board.push(river);
      hand.hhLines.push(`*** RIVER *** [${hand.board.slice(0, 4).join(" ")}] [${river}]`);
      hand.uiLog.push(`--- RIVER: ${river} (Pot ${fmtBB(hand.pot)}) ---`);
    }

    if (!runoutOnly) {
      // First alive seat clockwise after BTN (SB -> BB -> LJ -> HJ -> CO -> BTN)
      const order = ["SB", "BB", "LJ", "HJ", "CO", "BTN"];
      for (const pos of order) {
        const idx = hand.players.findIndex((p) => p.pos === pos && !p.folded && !p.allIn);
        if (idx >= 0) {
          hand.actorIdx = idx;
          break;
        }
      }
    }
  }

  function finishByFold(table, hand, winner) {
    // Return uncalled portion of winner's current street bet if any
    const maxOtherStreet = Math.max(0, ...hand.players.filter((p) => p !== winner).map((p) => p.streetBet));
    const uncalled = r2(Math.max(0, winner.streetBet - maxOtherStreet));
    if (uncalled > 0) {
      winner.stack = r2(winner.stack + uncalled);
      winner.invested = r2(winner.invested - uncalled);
      hand.pot = r2(hand.pot - uncalled);
      hand.hhLines.push(`Uncalled bet (${fmtMoney(uncalled)}) returned to ${winner.name}`);
    }

    // No flop no drop rake (realistic Stars 5NL: 5% capped at $0.30)
    const rake = hand.board.length >= 3 ? r2(Math.min(0.3, hand.pot * 0.05)) : 0;
    const award = r2(hand.pot - rake);
    winner.stack = r2(winner.stack + award);
    winner.wonAmount = award;
    hand.rake = rake;
    hand.summaryTotalPot = hand.pot;

    hand.hhLines.push(`${winner.name} collected ${fmtMoney(award)} from pot`);
    hand.hhLines.push(`${winner.name}: doesn't show hand `);
    hand.uiLog.push(`${winner.name} wins ${fmtBB(award)} (everyone folded).`);

    finalizeHand(table, hand);
  }

  function finishShowdown(table, hand) {
    hand.reachedShowdown = true;
    hand.hhLines.push("*** SHOW DOWN ***");

    const alive = hand.players.filter((p) => !p.folded);
    // Return any excess uncalled investment (if one player went deeper all-in)
    const sortedInv = [...hand.players].sort((a, b) => b.invested - a.invested);
    if (sortedInv.length >= 2 && sortedInv[0].invested > sortedInv[1].invested) {
      const top = sortedInv[0];
      const uncalled = r2(top.invested - sortedInv[1].invested);
      top.stack = r2(top.stack + uncalled);
      top.invested = r2(top.invested - uncalled);
      hand.pot = r2(hand.pot - uncalled);
      hand.hhLines.push(`Uncalled bet (${fmtMoney(uncalled)}) returned to ${top.name}`);
    }

    alive.forEach((p) => {
      const ev = evaluateBest([...p.cards, ...hand.board]);
      p._ev = ev;
      p.finalHandName = ev.name;
      hand.hhLines.push(`${p.name}: shows [${p.cards.join(" ")}] (${ev.name})`);
    });

    const rake = r2(Math.min(0.3, hand.pot * 0.05));
    const distributable = r2(hand.pot - rake);
    hand.rake = rake;
    hand.summaryTotalPot = hand.pot;

    const bestScore = Math.max(...alive.map((p) => p._ev.score));
    const winners = alive.filter((p) => p._ev.score === bestScore);
    const share = r2(distributable / winners.length);
    winners.forEach((w) => {
      w.stack = r2(w.stack + share);
      w.wonAmount = share;
      hand.hhLines.push(`${w.name} collected ${fmtMoney(share)} from pot`);
    });

    hand.uiLog.push(
      `SHOWDOWN: ${winners.map((w) => `${w.name} (${w.finalHandName})`).join(" & ")} wins ${fmtBB(distributable)}!`
    );

    finalizeHand(table, hand);
  }

  function finalizeHand(table, hand) {
    hand.finished = true;
    const hero = hand.players.find((p) => p.isHero);
    hand.players.forEach((p) => (table.stacks[p.seat] = p.stack));
    hand.heroNetBB = r2((hero.wonAmount - hero.invested) / BB);

    table.sessionStats.hands++;
    table.sessionStats.netBB = r2(table.sessionStats.netBB + hand.heroNetBB);

    hand.rawHH = formatPokerStarsHand(hand);
    table.historyHH.push(hand.rawHH);
  }

  // --- Dynamic Live Villain Range Estimator (for "Read Villain" panel on Live 6-Max Table) ---
  function estimateVillainRange(hand) {
    if (!hand) return null;
    const hero = hand.players.find((p) => p.isHero);
    const activeVillains = hand.players.filter((p) => !p.isHero && !p.folded);
    if (!activeVillains.length) return null;

    // Pick the primary villain: last aggressor on current street, or last preflop raiser, or highest bettor
    let v =
      activeVillains.find((p) => p.name === hand.lastStreetAggressor) ||
      activeVillains.find((p) => p.name === hand.lastPreflopRaiser) ||
      [...activeVillains].sort((a, b) => b.streetBet - a.streetBet || b.invested - a.invested)[0];
    if (!v) return null;

    const toCall = r2(Math.max(0, hand.currentBet - hero.streetBet));
    const pot = hand.pot;
    const reqEq = toCall > 0 ? Math.round((100 * toCall) / (pot + toCall)) : 0;

    // Determine range shape: "value" | "polar" | "capped" | "wide"
    let shape = "wide";
    let rangePct = `${Math.round(v.vpip * 100)}%`;
    let bluffPct = Math.round(v.bluffFreq * 100);
    let summary = "";
    let holdings = "";
    let plan = "";

    if (hand.street === "PREFLOP") {
      if (hand.preflopRaises >= 2 && hand.lastPreflopRaiser === v.name) {
        shape = "value";
        rangePct = v.passive ? "2-4%" : "6-10%";
        bluffPct = v.passive ? 5 : 22;
        summary = `${v.name} (${v.hud}) 3-bet/4-bet preflop - strongly weighted to premium value.`;
        holdings = v.passive ? "QQ+, AK (almost zero bluffs)" : "JJ+, AQs+, AK, occasional A5s/suited blockers";
        plan = v.passive ? "Fold dominated hands (A8s, AQo OOP); continue only with premiums." : "4-bet QQ+/AK; defend tighter OOP, wider IP.";
      } else if (hand.preflopRaises === 1 && hand.lastPreflopRaiser === v.name) {
        if (v.pfr <= 0.12) {
          shape = "value";
          rangePct = "8-12%";
          bluffPct = 8;
          summary = `${v.name} (${v.hud}) rarely raises preflop - opening range is tight and strong.`;
          holdings = "77+, ATs+, KTs+, QTs+, JTs, AJo+, KQo";
          plan = "Respect this open! Avoid light 3-bets with weak offsuit hands (AJo, K9s, ATo).";
        } else {
          shape = "wide";
          rangePct = `${Math.round(v.pfr * 125)}%`;
          bluffPct = 28;
          summary = `${v.name} (${v.hud}) opened from ${v.pos} with a standard-to-wide raising range.`;
          holdings = "Pairs, suited aces/broadways, suited connectors, offsuit broadways";
          plan = "Use your Stage 1 vs-Open chart; 3-bet premiums & punish wide late opens.";
        }
      } else if (hand.preflopLimps > 0 && v.invested > 0) {
        shape = "capped";
        rangePct = `${Math.round(v.vpip * 90)}%`;
        bluffPct = 10;
        summary = `${v.name} (${v.hud}) limped preflop - wide and CAPPED (almost never QQ+/AK).`;
        holdings = "Small/mid pairs, suited junk, weak offsuit Ax/Kx, connectors";
        plan = "Iso-raise strong hands (3bb + 1bb/limper) to play heads-up in position.";
      } else {
        shape = "wide";
        rangePct = `${Math.round(v.vpip * 100)}%`;
        bluffPct = Math.round(v.bluffFreq * 100);
        summary = `${v.name} (${v.hud}, ${v.tag}) is in the blinds/waiting to act.`;
        holdings = v.passive ? "Calls wide preflop, rarely 3-bets" : "Active reg/rec who defends and 3-bets";
        plan = "Stick to standard positional open sizing (2.5bb; 3bb from SB).";
      }
    } else {
      // Postflop
      const bSuits = {};
      for (const c of hand.board) bSuits[c[1]] = (bSuits[c[1]] || 0) + 1;
      const maxSuit = Math.max(...Object.values(bSuits));
      const bVals = hand.board.map((c) => RANK_VAL[c[0]]);
      const bPaired = new Set(bVals).size < bVals.length;
      const wet = maxSuit >= 2;

      if (hand.streetRaises >= 2 && hand.lastStreetAggressor === v.name) {
        shape = v.passive ? "value" : "polar";
        rangePct = v.passive ? "Top 5-8%" : "Top 12-18%";
        bluffPct = v.passive ? 8 : 30;
        summary = v.passive
          ? `${v.name} (${v.hud}, passive) RAISED on the ${hand.street.toLowerCase()} - alarm bells!`
          : `${v.name} (${v.hud}, active) raised ${hand.street.toLowerCase()} - polarized between big hands and strong draws.`;
        holdings = v.passive ? "Two Pair, Sets, Straights/Flushes (almost zero bluffs)" : "Sets, Two Pair, Overpairs + Combo/Flush draws";
        plan = v.passive ? "Fold one-pair hands cleanly! Only continue with Two Pair+ or monster draws." : "Evaluate pot odds and blockers; don't over-fold TPTK on wet flops, tighten up on rivers.";
      } else if (toCall > 0 && hand.lastStreetAggressor === v.name) {
        if (v.passive && (hand.street === "TURN" || hand.street === "RIVER")) {
          shape = "value";
          rangePct = "Top 12-20%";
          bluffPct = bPaired ? 8 : 14;
          summary = `${v.name} (${v.hud}, passive) is betting the ${hand.street.toLowerCase()}${bPaired ? " on a paired board" : ""}.`;
          holdings = bPaired ? "Trips, Two Pair, strong Top Pair" : "Top Pair+, Two Pair, Sets (very few pure bluffs)";
          plan = `You need ${reqEq}% equity vs ~${bluffPct}% estimated bluffs - fold weak pairs, call/raise strong value.`;
        } else {
          shape = "polar";
          rangePct = hand.street === "FLOP" ? "35-55%" : "18-30%";
          bluffPct = Math.min(48, Math.round(v.bluffFreq * 115 + (wet ? 10 : 0)));
          summary = `${v.name} (${v.hud}) bet ${hand.street.toLowerCase()} - mix of value hands and ${wet ? "draws/semi-bluffs" : "bluffs/c-bets"}.`;
          holdings = wet ? "Top Pair+, Two Pair/Sets + Flush/Straight draws & air" : "Top Pair+, Overpairs + C-bet bluffs/overcards";
          plan = `Compare pot odds (${reqEq}% needed) against ~${bluffPct}% bluffs - continue with good pairs and profitable draws.`;
        }
      } else {
        shape = "capped";
        rangePct = "Medium / Weak 30-50%";
        bluffPct = 15;
        summary = `${v.name} (${v.hud}) checked/called passively - range looks CAPPED (weak-to-medium strength).`;
        holdings = "Middle/bottom pairs, weak top pairs, missed floats, passive draws";
        plan = v.passive ? "Value-bet TPGK+ aggressively (60-75% pot); do NOT bluff air into calling stations." : "Value-bet thin with strong pairs; check back medium showdown value.";
      }
    }

    return {
      villainName: v.name,
      villainPos: v.pos,
      villainHud: v.hud,
      villainTag: v.tag,
      shape, // value | polar | capped | wide
      rangePct,
      bluffPct,
      reqEq,
      summary,
      holdings,
      plan,
    };
  }

  return {
    SB,
    BB,
    START_STACK,
    BOT_PROFILES,
    createTable,
    fmtMoney,
    fmtBB,
    cardsToHandClass,
    evaluateBest,
    analyzePostflop,
    estimateVillainRange,
  };
})();
