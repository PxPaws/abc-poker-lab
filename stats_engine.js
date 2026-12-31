// In-Browser PokerStars Hand History Parser & Stage-1 Leak Analyzer
// Zero external dependencies - mirrors tools/hh_analyzer.py for offline / GitHub Pages use.

window.POKER_STATS = (function () {
  const HEADER_RE = /^PokerStars (?:Ontario )?(Zoom )?Hand #(\d+):\s*(.*)$/;
  const TABLE_RE = /^Table '([^']+)' (\d+)-max Seat #(\d+) is the button/;
  const SEAT_RE = /^Seat (\d+): (.+?) \(([^)]+) in chips\)/;
  const DEALT_RE = /^Dealt to (.+?) \[([^\]]+)\]/;
  const UNCALLED_RE = /^Uncalled bet \(([^)]+)\) returned to (.+?)\s*$/;
  const COLLECTED_RE = /^(.+?) collected ([^\s]+) from (?:main |side )?pot/;
  const CASH_STAKES_RE = /\(([^\s/]+)\/([^\s)]+)(?:\s+([A-Z]{3}))?\)/;
  const DATE_RE = /(\d{4}\/\d{2}\/\d{2} \d{1,2}:\d{2}:\d{2})/;

  function parseAmount(raw) {
    const cleaned = String(raw || "").replace(/[^0-9.]/g, "");
    return cleaned ? parseFloat(cleaned) : 0;
  }

  function assignPositions(seatsInOrder, btnSeat) {
    const n = seatsInOrder.length;
    if (n < 2) {
      const m = {};
      seatsInOrder.forEach((s) => (m[s] = "S" + s));
      return m;
    }
    let ordered;
    if (seatsInOrder.includes(btnSeat)) {
      const idx = seatsInOrder.indexOf(btnSeat);
      ordered = seatsInOrder.slice(idx).concat(seatsInOrder.slice(0, idx));
    } else {
      const after = seatsInOrder.filter((s) => s > btnSeat);
      const before = seatsInOrder.filter((s) => s < btnSeat);
      const cw = after.concat(before);
      ordered = [cw[cw.length - 1]].concat(cw.slice(0, -1));
    }
    let labels;
    if (n === 2) labels = ["BTN/SB", "BB"];
    else if (n === 3) labels = ["BTN", "SB", "BB"];
    else if (n === 4) labels = ["BTN", "SB", "BB", "CO"];
    else if (n === 5) labels = ["BTN", "SB", "BB", "HJ", "CO"];
    else if (n === 6) labels = ["BTN", "SB", "BB", "LJ", "HJ", "CO"];
    else if (n === 7) labels = ["BTN", "SB", "BB", "UTG", "LJ", "HJ", "CO"];
    else if (n === 8) labels = ["BTN", "SB", "BB", "UTG", "UTG+1", "LJ", "HJ", "CO"];
    else labels = ["BTN", "SB", "BB", "UTG", "UTG+1", "UTG+2", "LJ", "HJ", "CO"];

    const map = {};
    ordered.forEach((s, i) => (map[s] = labels[i] || "EP"));
    return map;
  }

  function parseHandBlock(block, targetHero = null) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length < 5) return null;

    const hm = HEADER_RE.exec(lines[0]);
    if (!hm) return null;
    const handId = hm[2];
    const rest = hm[3];
    if (!rest.includes("Hold'em No Limit") || rest.includes("Tournament #") || rest.includes("Play Money")) {
      return null;
    }

    const sm = CASH_STAKES_RE.exec(rest);
    if (!sm) return null;
    const sb = parseAmount(sm[1]);
    const bb = parseAmount(sm[2]);
    if (bb <= 0) return null;
    const stakeLabel = `${Math.round(bb * 100)}NL`;

    const dm = DATE_RE.exec(rest);
    const timestamp = dm ? dm[1] : "";

    const tm = TABLE_RE.exec(lines[1]);
    if (!tm) return null;
    const tableMax = parseInt(tm[2], 10);
    const btnSeat = parseInt(tm[3], 10);

    const seats = {};
    const playerToSeat = {};
    for (let i = 2; i < lines.length; i++) {
      if (lines[i].startsWith("*** HOLE CARDS ***")) break;
      const m = SEAT_RE.exec(lines[i]);
      if (m && !lines[i].includes("is sitting out")) {
        const snum = parseInt(m[1], 10);
        const pname = m[2].trim();
        seats[snum] = { name: pname, chips: parseAmount(m[3]) };
        playerToSeat[pname] = snum;
      }
    }

    let hero = targetHero;
    let heroCards = "";
    for (const ln of lines) {
      const m = DEALT_RE.exec(ln);
      if (m) {
        const dealtP = m[1].trim();
        if (!targetHero || dealtP === targetHero) {
          hero = dealtP;
          heroCards = m[2].trim();
        }
        break;
      }
    }
    if (!hero || !(hero in playerToSeat)) return null;

    const sortedSeats = Object.keys(seats)
      .map((x) => parseInt(x, 10))
      .sort((a, b) => a - b);
    const posMap = assignPositions(sortedSeats, btnSeat);
    const heroPos = posMap[playerToSeat[hero]] || "UNK";

    let street = "BLINDS";
    const invested = {};
    const streetLive = {};
    const collected = {};
    const addMap = (obj, k, v) => (obj[k] = (obj[k] || 0) + v);

    let vpip = false, pfr = false, limpOpp = false, limp = false;
    let rfiOpp = false, rfi = false, threebetOpp = false, threebet = false;
    let faced3b = false, folded3b = false;
    let preflopRaises = 0, preflopLimps = 0;
    let pfa = null, heroOpened = false, heroActedPF = false, heroFolded = false;
    let sawFlop = false, reachedSD = false;
    let cbetFOpp = false, cbetF = false, facedCbetF = false, foldedCbetF = false;
    let flopBetHappened = false, flopCbetMade = false, heroCbetF = false;
    let cbetTOpp = false, cbetT = false, turnBetHappened = false;
    let pfBR = 0, pfC = 0, pfF = 0;
    let boardCards = [];

    for (const ln of lines) {
      if (ln.startsWith("*** HOLE CARDS ***")) {
        street = "PREFLOP";
        continue;
      }
      if (ln.startsWith("*** FLOP ***")) {
        street = "FLOP";
        Object.keys(streetLive).forEach((k) => delete streetLive[k]);
        if (!heroFolded) sawFlop = true;
        const m = ln.match(/\[([^\]]+)\]/);
        if (m) boardCards = m[1].split(/\s+/);
        continue;
      }
      if (ln.startsWith("*** TURN ***")) {
        street = "TURN";
        Object.keys(streetLive).forEach((k) => delete streetLive[k]);
        const ms = [...ln.matchAll(/\[([^\]]+)\]/g)];
        if (ms.length >= 2) boardCards.push(...ms[1][1].split(/\s+/));
        continue;
      }
      if (ln.startsWith("*** RIVER ***")) {
        street = "RIVER";
        Object.keys(streetLive).forEach((k) => delete streetLive[k]);
        const ms = [...ln.matchAll(/\[([^\]]+)\]/g)];
        if (ms.length >= 2) boardCards.push(...ms[1][1].split(/\s+/));
        continue;
      }
      if (ln.startsWith("*** SHOW DOWN ***")) {
        street = "SHOWDOWN";
        if (!heroFolded) reachedSD = true;
        continue;
      }
      if (ln.startsWith("*** SUMMARY ***")) break;

      const um = UNCALLED_RE.exec(ln);
      if (um) {
        const amt = parseAmount(um[1]);
        const pl = um[2].trim();
        addMap(invested, pl, -amt);
        streetLive[pl] = Math.max(0, (streetLive[pl] || 0) - amt);
        continue;
      }
      const cm = COLLECTED_RE.exec(ln);
      if (cm) {
        addMap(collected, cm[1].trim(), parseAmount(cm[2]));
        continue;
      }

      const sep = ln.indexOf(": ");
      if (sep < 0) continue;
      const actor = ln.slice(0, sep).trim();
      const action = ln.slice(sep + 2);
      if (!(actor in playerToSeat)) continue;

      if (action.startsWith("posts small blind ") || action.startsWith("posts big blind ")) {
        const amt = parseAmount(action);
        addMap(invested, actor, amt);
        addMap(streetLive, actor, amt);
        continue;
      }
      if (action.startsWith("posts small & big blinds ")) {
        const amt = parseAmount(action);
        addMap(invested, actor, amt);
        addMap(streetLive, actor, bb);
        continue;
      }
      if (action.startsWith("posts the ante ")) {
        addMap(invested, actor, parseAmount(action));
        continue;
      }

      const isHero = actor === hero;
      if (street === "PREFLOP") {
        if (action.startsWith("folds")) {
          if (isHero) {
            if (!heroActedPF) {
              if (preflopRaises === 0 && preflopLimps === 0 && heroPos !== "BB") {
                rfiOpp = true;
                limpOpp = true;
              } else if (preflopRaises === 0 && preflopLimps > 0 && heroPos !== "BB") {
                limpOpp = true;
              } else if (preflopRaises === 1) {
                threebetOpp = true;
              }
            }
            if (heroOpened && preflopRaises >= 2 && !faced3b) {
              faced3b = true;
              folded3b = true;
            }
            heroActedPF = true;
            heroFolded = true;
          }
        } else if (action.startsWith("checks")) {
          if (isHero) heroActedPF = true;
        } else if (action.startsWith("calls ")) {
          const amt = parseAmount(action);
          addMap(invested, actor, amt);
          addMap(streetLive, actor, amt);
          if (preflopRaises === 0) preflopLimps++;
          if (isHero) {
            vpip = true;
            if (!heroActedPF) {
              if (preflopRaises === 0 && preflopLimps === 1 && heroPos !== "BB") {
                rfiOpp = true;
                limpOpp = true;
                limp = true;
              } else if (preflopRaises === 0 && preflopLimps > 1 && heroPos !== "BB") {
                limpOpp = true;
                limp = true;
              } else if (preflopRaises === 1) {
                threebetOpp = true;
              }
            }
            if (heroOpened && preflopRaises >= 2 && !faced3b) faced3b = true;
            heroActedPF = true;
          }
        } else if (action.startsWith("raises ")) {
          const parts = action.split(" to ");
          const toAmt = parts.length > 1 ? parseAmount(parts[1]) : parseAmount(action);
          const delta = Math.max(0, toAmt - (streetLive[actor] || 0));
          addMap(invested, actor, delta);
          streetLive[actor] = toAmt;
          preflopRaises++;
          pfa = actor;
          if (isHero) {
            vpip = true;
            pfr = true;
            if (!heroActedPF) {
              if (preflopRaises === 1 && preflopLimps === 0 && heroPos !== "BB") {
                rfiOpp = true;
                rfi = true;
                limpOpp = true;
                heroOpened = true;
              } else if (preflopRaises === 1 && preflopLimps > 0 && heroPos !== "BB") {
                limpOpp = true;
                heroOpened = true;
              } else if (preflopRaises === 2) {
                threebetOpp = true;
                threebet = true;
              }
            }
            if (heroOpened && preflopRaises >= 3 && !faced3b) faced3b = true;
            heroActedPF = true;
          }
        }
      } else if (street === "FLOP" || street === "TURN" || street === "RIVER") {
        if (action.startsWith("folds")) {
          if (isHero) {
            pfF++;
            heroFolded = true;
            if (street === "FLOP" && flopCbetMade && !facedCbetF) {
              facedCbetF = true;
              foldedCbetF = true;
            }
          }
        } else if (action.startsWith("checks")) {
          if (isHero) {
            if (street === "FLOP" && pfa === hero && !flopBetHappened) cbetFOpp = true;
            if (street === "TURN" && heroCbetF && !turnBetHappened) cbetTOpp = true;
          }
        } else if (action.startsWith("calls ")) {
          const amt = parseAmount(action);
          addMap(invested, actor, amt);
          addMap(streetLive, actor, amt);
          if (isHero) {
            pfC++;
            if (street === "FLOP" && flopCbetMade && !facedCbetF) facedCbetF = true;
          }
        } else if (action.startsWith("bets ")) {
          const amt = parseAmount(action);
          addMap(invested, actor, amt);
          addMap(streetLive, actor, amt);
          if (street === "FLOP") {
            if (!flopBetHappened && actor === pfa) {
              flopCbetMade = true;
              if (isHero) {
                cbetFOpp = true;
                cbetF = true;
                heroCbetF = true;
              }
            }
            flopBetHappened = true;
          } else if (street === "TURN") {
            if (!turnBetHappened && isHero && heroCbetF) {
              cbetTOpp = true;
              cbetT = true;
            }
            turnBetHappened = true;
          }
          if (isHero) pfBR++;
        } else if (action.startsWith("raises ")) {
          const parts = action.split(" to ");
          const toAmt = parts.length > 1 ? parseAmount(parts[1]) : parseAmount(action);
          const delta = Math.max(0, toAmt - (streetLive[actor] || 0));
          addMap(invested, actor, delta);
          streetLive[actor] = toAmt;
          if (isHero) {
            pfBR++;
            if (street === "FLOP" && flopCbetMade && !facedCbetF) facedCbetF = true;
          }
        }
      }
    }

    const heroCollected = collected[hero] || 0;
    const heroInvested = invested[hero] || 0;
    const walk = heroPos === "BB" && !heroActedPF && !sawFlop && heroCollected > 0;
    const net = heroCollected - heroInvested;
    const netBB = net / bb;

    return {
      handId,
      timestamp,
      stakeLabel,
      tableMax,
      hero,
      heroCards,
      heroPos,
      net,
      netBB,
      reachedSD,
      wonAtSD: reachedSD && heroCollected > 0,
      sawFlop,
      wonWhenSawFlop: sawFlop && heroCollected > 0,
      vpip,
      pfr,
      walk,
      limpOpp,
      limp,
      rfiOpp,
      rfi,
      threebetOpp,
      threebet,
      faced3b,
      folded3b,
      cbetFOpp,
      cbetF,
      facedCbetF,
      foldedCbetF,
      cbetTOpp,
      cbetT,
      pfBR,
      pfC,
      pfF,
      board: boardCards.join(" "),
      rawText: block.trim(),
    };
  }

  function parseHandTexts(rawBlocks) {
    const seen = new Set();
    const out = [];
    for (const chunk of rawBlocks) {
      if (!chunk) continue;
      const parts = String(chunk)
        .trim()
        .split(/\r?\n\s*\r?\n+(?=PokerStars )/);
      for (const blk of parts) {
        const rec = parseHandBlock(blk);
        if (!rec || seen.has(rec.handId)) continue;
        seen.add(rec.handId);
        out.push(rec);
      }
    }
    out.sort((a, b) => (a.timestamp + a.handId).localeCompare(b.timestamp + b.handId));
    return out;
  }

  function pct(a, b) {
    return b > 0 ? (100 * a) / b : 0;
  }

  function summarize(hands) {
    const n = hands.length;
    if (!n) return { hands: 0 };

    const nw = hands.filter((h) => !h.walk);
    const net = hands.reduce((s, h) => s + h.net, 0);
    const netBB = hands.reduce((s, h) => s + h.netBB, 0);
    const sdBB = hands.filter((h) => h.reachedSD).reduce((s, h) => s + h.netBB, 0);
    const nosdBB = hands.filter((h) => !h.reachedSD).reduce((s, h) => s + h.netBB, 0);

    const vpipN = nw.filter((h) => h.vpip).length;
    const pfrN = nw.filter((h) => h.pfr).length;
    const limpOpp = hands.filter((h) => h.limpOpp).length;
    const limpN = hands.filter((h) => h.limp).length;
    const rfiOpp = hands.filter((h) => h.rfiOpp).length;
    const rfiN = hands.filter((h) => h.rfi).length;
    const tbOpp = hands.filter((h) => h.threebetOpp).length;
    const tbN = hands.filter((h) => h.threebet).length;
    const f3bOpp = hands.filter((h) => h.faced3b).length;
    const f3bN = hands.filter((h) => h.folded3b).length;
    const sawFlop = hands.filter((h) => h.sawFlop).length;
    const wwsf = hands.filter((h) => h.wonWhenSawFlop).length;
    const wtsd = hands.filter((h) => h.reachedSD).length;
    const wssd = hands.filter((h) => h.wonAtSD).length;
    const cbfOpp = hands.filter((h) => h.cbetFOpp).length;
    const cbfN = hands.filter((h) => h.cbetF).length;
    const fcbfOpp = hands.filter((h) => h.facedCbetF).length;
    const fcbfN = hands.filter((h) => h.foldedCbetF).length;
    const cbtOpp = hands.filter((h) => h.cbetTOpp).length;
    const cbtN = hands.filter((h) => h.cbetT).length;
    const pfBR = hands.reduce((s, h) => s + h.pfBR, 0);
    const pfC = hands.reduce((s, h) => s + h.pfC, 0);

    const byPos = {};
    hands.forEach((h) => {
      if (!byPos[h.heroPos]) byPos[h.heroPos] = [];
      byPos[h.heroPos].push(h);
    });
    const order = ["UTG", "UTG+1", "UTG+2", "LJ", "HJ", "CO", "BTN", "SB", "BB"];
    const positions = [];
    for (const p of order) {
      const arr = byPos[p];
      if (!arr || !arr.length) continue;
      const pnw = arr.filter((x) => !x.walk);
      const pRfiOpp = arr.filter((x) => x.rfiOpp).length;
      const pRfiN = arr.filter((x) => x.rfi).length;
      const pNetBB = arr.reduce((s, x) => s + x.netBB, 0);
      positions.push({
        pos: p,
        hands: arr.length,
        bb100: (100 * pNetBB) / arr.length,
        netBB: pNetBB,
        vpip: pct(pnw.filter((x) => x.vpip).length, pnw.length),
        pfr: pct(pnw.filter((x) => x.pfr).length, pnw.length),
        rfi: pRfiOpp ? pct(pRfiN, pRfiOpp) : null,
      });
    }

    const vpip = pct(vpipN, nw.length);
    const pfr = pct(pfrN, nw.length);
    const gap = vpip - pfr;
    const stats = {
      hands: n,
      net,
      netBB,
      bb100: (100 * netBB) / n,
      sdBB100: (100 * sdBB) / n,
      nosdBB100: (100 * nosdBB) / n,
      vpip,
      pfr,
      gap,
      limp: pct(limpN, limpOpp),
      limpOpp,
      rfi: pct(rfiN, rfiOpp),
      rfiOpp,
      threebet: pct(tbN, tbOpp),
      threebetOpp: tbOpp,
      fold3b: pct(f3bN, f3bOpp),
      fold3bOpp: f3bOpp,
      cbetF: pct(cbfN, cbfOpp),
      cbetFOpp: cbfOpp,
      foldCbetF: pct(fcbfN, fcbfOpp),
      foldCbetFOpp: fcbfOpp,
      cbetT: pct(cbtN, cbtOpp),
      cbetTOpp: cbtOpp,
      wwsf: pct(wwsf, sawFlop),
      wtsd: pct(wtsd, sawFlop),
      wssd: pct(wssd, wtsd),
      sawFlop,
      af: pfC > 0 ? pfBR / pfC : pfBR > 0 ? 9.9 : 0,
      positions,
      biggestLosers: [...hands].sort((a, b) => a.netBB - b.netBB).slice(0, 10),
      biggestWinners: [...hands].sort((a, b) => b.netBB - a.netBB).slice(0, 6),
    };
    stats.leaks = detectLeaks(stats);
    return stats;
  }

  function detectLeaks(s) {
    const out = [];
    if (s.hands < 15) {
      out.push({ level: "info", text: `Small sample (${s.hands} hands) - play 50+ hands for clearer stat trends.` });
      return out;
    }
    if (s.vpip > 27) out.push({ level: "warn", text: `VPIP too loose (${s.vpip.toFixed(1)}% vs 21-25% target): tighten early opens and cold-calls.` });
    else if (s.vpip < 18) out.push({ level: "warn", text: `VPIP too tight (${s.vpip.toFixed(1)}% vs 21-25% target): open wider on CO/BTN.` });

    if (s.gap > 6.5) out.push({ level: "warn", text: `VPIP-PFR gap too wide (${s.gap.toFixed(1)} pts): cut down limping and cold-calling.` });
    if (s.limpOpp >= 15 && s.limp > 2.5) out.push({ level: "bad", text: `Limping too often (${s.limp.toFixed(1)}%): default to raise-or-fold preflop at micro cash.` });

    if (s.threebetOpp >= 10) {
      if (s.threebet > 13) out.push({ level: "bad", text: `3-Betting too wide (${s.threebet.toFixed(1)}% vs 7-10% target): cut dominated offsuit 3-bets like A8o/ATo/QJo.` });
      else if (s.threebet < 5) out.push({ level: "warn", text: `3-Betting too rarely (${s.threebet.toFixed(1)}% vs 7-10% target): 3-bet premiums & blockers vs late opens.` });
    }

    if (s.cbetFOpp >= 10) {
      if (s.cbetF > 74) out.push({ level: "warn", text: `High Flop C-Bet (${s.cbetF.toFixed(1)}% vs 58-68% target): check back more missed hands on wet/multiway flops.` });
      else if (s.cbetF < 46) out.push({ level: "warn", text: `Low Flop C-Bet (${s.cbetF.toFixed(1)}%): c-bet dry high flops small (33%) more frequently.` });
    }

    if (s.sawFlop >= 15 && s.wtsd > 34 && s.wssd < 50) {
      out.push({ level: "bad", text: `Calling station flag (WTSD ${s.wtsd.toFixed(1)}%, W$SD ${s.wssd.toFixed(1)}%): fold one-pair hands to passive turn/river raises.` });
    }

    if (s.sawFlop >= 15 && s.af > 0 && s.af < 1.9) {
      out.push({ level: "warn", text: `Low Postflop Aggression (${s.af.toFixed(2)} vs 2.3-3.5): bet/raise strong hands for value instead of calling.` });
    }

    if (!out.length) {
      out.push({ level: "ok", text: "Clean Stage-1 profile! Your core stats are right inside target ranges." });
    }
    return out;
  }

  return { parseHandBlock, parseHandTexts, summarize };
})();
