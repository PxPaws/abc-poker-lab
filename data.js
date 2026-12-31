// ABC Poker Lab - Data, Ranges, Mnemonics, Math Tables & Practice Scenarios
// 100% aligned with coaching/PREFLOP_ABC.md & coaching/LEAKS.md

window.POKER_DATA = (function () {
  const RANKS = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"];
  const RANK_IDX = Object.fromEntries(RANKS.map((r, i) => [r, i]));

  function expandRange(spec) {
    const out = new Set();
    if (!spec) return out;
    for (const raw of spec.split(",")) {
      const token = raw.trim();
      if (!token) continue;
      if (token.includes("-") && !token.endsWith("+")) {
        const [aStr, bStr] = token.split("-").map((s) => s.trim());
        if (aStr.length === 2 && aStr[0] === aStr[1]) {
          const a = RANK_IDX[aStr[0]];
          const b = RANK_IDX[bStr[0]];
          for (let k = Math.min(a, b); k <= Math.max(a, b); k++) {
            out.add(RANKS[k] + RANKS[k]);
          }
        } else {
          const suited = aStr[2];
          const r1a = RANK_IDX[aStr[0]], r2a = RANK_IDX[aStr[1]];
          const r1b = RANK_IDX[bStr[0]], r2b = RANK_IDX[bStr[1]];
          if (r1a === r1b) {
            for (let k = Math.min(r2a, r2b); k <= Math.max(r2a, r2b); k++) {
              if (k !== r1a) out.add(RANKS[r1a] + RANKS[k] + suited);
            }
          } else if (r2a - r1a === r2b - r1b) {
            const gap = r2a - r1a;
            for (let k = Math.min(r1a, r1b); k <= Math.max(r1a, r1b); k++) {
              if (k + gap < RANKS.length) out.add(RANKS[k] + RANKS[k + gap] + suited);
            }
          }
        }
      } else if (token.endsWith("+")) {
        const base = token.slice(0, -1);
        if (base.length === 2 && base[0] === base[1]) {
          const idx = RANK_IDX[base[0]];
          for (let k = 0; k <= idx; k++) out.add(RANKS[k] + RANKS[k]);
        } else {
          const r1 = base[0], r2 = base[1], suited = base[2];
          const i1 = RANK_IDX[r1], i2 = RANK_IDX[r2];
          for (let k = i1 + 1; k <= i2; k++) out.add(r1 + RANKS[k] + suited);
        }
      } else {
        out.add(token);
      }
    }
    return out;
  }

  function handCombos(hand) {
    if (hand.length === 2) return 6;
    return hand.endsWith("s") ? 4 : 12;
  }

  function rangePct(set) {
    let c = 0;
    set.forEach((h) => (c += handCombos(h)));
    return (100 * c) / 1326;
  }

  function buildChart({ id, group, format, title, subtitle, sizing, actions, mnemonics, borderHands }) {
    const sets = {};
    for (const [act, spec] of Object.entries(actions)) {
      sets[act] = expandRange(spec);
    }
    return {
      id,
      group,
      format, // "6max", "9max", "both"
      title,
      subtitle,
      sizing,
      actions: sets,
      mnemonics,
      borderHands: expandRange(borderHands || ""),
    };
  }

  const CHARTS = [
    // --- RFI ---
    buildChart({
      id: "rfi_utg",
      group: "RFI",
      format: "9max",
      title: "UTG Open (Full-Ring)",
      subtitle: "First to act at a 9-max table - 8 players behind you",
      sizing: "Raise 2.5bb (never limp)",
      actions: { raise: "77+, ATs+, A5s, KTs+, QTs+, JTs, T9s, AJo+, KQo" },
      mnemonics: [
        "Pairs: 77+ (fold 22–66 OOP against 8 players)",
        "Suited: Broadways (ATs+, KTs+, QTs+, JTs) + A5s & T9s",
        "Offsuit: Only big aces AJo+ and KQo - fold ATo, KJo, QJo!",
      ],
      borderHands: "66, 77, A9s, ATs, A5s, K9s, KTs, T9s, 98s, ATo, AJo, KJo, KQo",
    }),
    buildChart({
      id: "rfi_utg1",
      group: "RFI",
      format: "9max",
      title: "UTG+1 / UTG+2 Open (FR)",
      subtitle: "Early-middle seats at Full-Ring - slightly wider than UTG",
      sizing: "Raise 2.5bb (never limp)",
      actions: { raise: "66+, A9s+, A5s-A4s, KTs+, QTs+, JTs, T9s, 98s, AJo+, KQo" },
      mnemonics: [
        "Pairs: Drop one notch to 66+",
        "Suited: Add A9s, A4s, and 98s to UTG range",
        "Offsuit: Still disciplined - AJo+ and KQo only",
      ],
      borderHands: "55, 66, A8s, A9s, A4s, A3s, K9s, 98s, 87s, ATo, KJo",
    }),
    buildChart({
      id: "rfi_lj",
      group: "RFI",
      format: "both",
      title: "LJ Open (UTG in 6-Max)",
      subtitle: "Anchor seat where 6-Max begins (~17.5% of hands)",
      sizing: "Raise 2.5bb (never limp)",
      actions: { raise: "55+, A2s+, K9s+, QTs+, JTs, T9s, 98s, 87s, ATo+, KJo+, QJo" },
      mnemonics: [
        "Pairs: 55+ (fold 22–44 unless table is super passive)",
        "Suited: ALL suited aces (A2s+), K9s+, QTs+, JTs, connectors 87s+",
        "Offsuit: Broadways ATo+, KJo+, QJo - fold KTo, QTo, JTo, A9o",
      ],
      borderHands: "44, 55, K8s, K9s, Q9s, QTs, 87s, 76s, A9o, ATo, KTo, KJo, QJo, JTo",
    }),
    buildChart({
      id: "rfi_hj",
      group: "RFI",
      format: "both",
      title: "HJ Open (MP in 6-Max)",
      subtitle: "4 players left behind (~19.2% of hands)",
      sizing: "Raise 2.5bb (never limp)",
      actions: { raise: "44+, A2s+, K9s+, Q9s+, J9s+, T9s-65s, ATo+, KJo+, QJo" },
      mnemonics: [
        "Pairs: 44+",
        "Suited: ALL A2s+, K9s+/Q9s+/J9s+ (all suited 9+ broadways), connectors down to 65s",
        "Offsuit: Same clean core - ATo+, KJo+, QJo",
      ],
      borderHands: "33, 44, K8s, Q9s, J9s, T8s, 65s, 54s, A9o, KTo, QTo",
    }),
    buildChart({
      id: "rfi_co",
      group: "RFI",
      format: "both",
      title: "CO Open (Cutoff)",
      subtitle: "Late position steal seat (~25.5% of hands)",
      sizing: "Raise 2.5bb (never limp)",
      actions: { raise: "22+, A2s+, K7s+, Q8s+, J8s+, T8s+, 98s-54s, A9o+, KTo+, QTo+, JTo" },
      mnemonics: [
        "Pairs: ALL pocket pairs 22+",
        "Suited: A2s+, K7s+, Q8s+/J8s+/T8s+, connectors down to 54s",
        "Offsuit: All offsuit broadways (KTo+, QTo+, JTo) + A9o+",
      ],
      borderHands: "22, K6s, K7s, Q7s, Q8s, J7s, J8s, T8s, 54s, A8o, A9o, K9o, KTo, JTo, T9o",
    }),
    buildChart({
      id: "rfi_btn",
      group: "RFI",
      format: "both",
      title: "BTN Open (Button)",
      subtitle: "Best seat at the table - guaranteed position postflop (~37% of hands)",
      sizing: "Raise 2.5bb (3bb if blinds call way too wide)",
      actions: { raise: "22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 97s+, 86s+, 75s+, 98s-43s, A5o+, K9o+, Q9o+, J9o+, T9o" },
      mnemonics: [
        "Pairs & Suited K/A: ALL pairs (22+), ALL suited Aces (A2s+), ALL suited Kings (K2s+)",
        "Other Suited: Q5s+, J7s+/T7s+/97s+, gappers 86s/75s, connectors 43s+",
        "Offsuit: A5o+, K9o+, Q9o+, J9o+, T9o (still fold junk like K7o, Q7o, J8o)",
      ],
      borderHands: "Q4s, Q5s, J6s, J7s, T6s, T7s, 86s, 75s, 64s, A4o, A5o, K8o, K9o, Q8o, J8o, T9o, 98o",
    }),
    buildChart({
      id: "rfi_sb",
      group: "RFI",
      format: "both",
      title: "SB Open (Blind vs Blind)",
      subtitle: "High-rake micro rule: Raise 3bb or Fold - no SB open-limping (~30.6%)",
      sizing: "Raise 3.0bb (never open-limp at micros)",
      actions: { raise: "22+, A2s+, K4s+, Q7s+, J8s+, T8s+, 97s+, 87s-54s, A7o+, K9o+, Q9o+, JTo" },
      mnemonics: [
        "Pairs & Aces: ALL pairs 22+, ALL suited aces A2s+, offsuit A7o+",
        "Suited: K4s+, Q7s+, J8s+/T8s+, 97s+, connectors 54s+",
        "Offsuit: K9o+, Q9o+, JTo - slightly tighter than BTN because you are OOP!",
      ],
      borderHands: "K3s, K4s, Q6s, Q7s, J7s, J8s, T7s, T8s, 97s, 54s, A6o, A7o, K8o, Q8o, J9o, JTo, T9o",
    }),

    // --- FACING OPEN ---
    buildChart({
      id: "vs_open_sb_btn",
      group: "VS_OPEN",
      format: "both",
      title: "SB vs BTN Open (3-Bet or Fold!)",
      subtitle: "High-rake micro rule - ZERO flatting OOP",
      sizing: "3-Bet to 10bb (4x) or Fold",
      actions: { threebet: "TT+, AJs+, A5s-A4s, KJs+, QJs, AQo+" },
      mnemonics: [
        "Strict 3-Bet or Fold: High micro rake + OOP crushes flat calls from SB",
        "Value 3-Bets: TT+, AJs+, KJs+, QJs, AQo+",
        "Bluff/Wheel 3-Bets: A5s, A4s (blockers + nut flush & straight playability)",
      ],
      borderHands: "99, TT, ATs, AJs, A5s, A4s, A3s, KTs, KJs, QJs, JTs, AJo, AQo, KQo",
    }),
    buildChart({
      id: "vs_open_co_lj",
      group: "VS_OPEN",
      format: "both",
      title: "CO vs LJ Open (3-Bet or Fold)",
      subtitle: "Tight linear range vs early open - avoid dominated offsuit traps",
      sizing: "3-Bet to 7.5bb (3x IP) or Fold",
      actions: { threebet: "JJ+, AQs+, AKo, KQs, A5s" },
      mnemonics: [
        "Pure Value Core: JJ+, AQs+, AKo, KQs",
        "Single Light 3-Bet: A5s (Ace blocker + playability IP)",
        "Fold dominated trash: AJo, KQo, KJo, QJo, ATo all bleed money here!",
      ],
      borderHands: "TT, JJ, AJs, AQs, A5s, KJs, KQs, AQo, AKo, KQo",
    }),
    buildChart({
      id: "vs_open_btn_co",
      group: "VS_OPEN",
      format: "both",
      title: "BTN vs CO Open (IP)",
      subtitle: "In position - mix 3-bets for value/pressure with playable flat calls",
      sizing: "3-Bet to 7.5bb (3x) | Call 2.5bb IP",
      actions: {
        threebet: "JJ+, AJs+, AKo, KJs+, A5s-A4s, 98s",
        call: "22-TT, A9s-ATs, KTs, QTs+, JTs, T9s, 87s, AQo",
      },
      mnemonics: [
        "3-Bet: JJ+, AJs+, AKo, KJs+ plus suited blockers A5s/A4s & 98s",
        "Call IP: Pocket pairs 22–TT, suited broadways/connectors (ATs, A9s, KTs, QTs+, JTs, T9s, 87s), AQo",
        "Fold: Weak offsuit broadways (KJo, QJo, KTo, ATo, A9o) - easily dominated!",
      ],
      borderHands: "TT, JJ, A9s, ATs, AJs, A5s, KTs, KJs, 87s, 76s, AJo, AQo, KQo, KJo",
    }),
    buildChart({
      id: "vs_open_bb_lj",
      group: "VS_OPEN",
      format: "both",
      title: "BB vs LJ Open (Closing Action)",
      subtitle: "Good pot odds closing action, but respect a tight LJ opening range",
      sizing: "3-Bet to 10bb (4x OOP) | Call 1.5bb more",
      actions: {
        threebet: "JJ+, AQs+, AKo",
        call: "22-TT, A2s-AJs, KTs+, QTs+, JTs, T9s-65s, AJo-AQo, KQo",
      },
      mnemonics: [
        "3-Bet: Tight value core - JJ+, AQs+, AKo (no need to get fancy OOP vs LJ)",
        "Call: All pairs 22–TT, all suited aces A2s+, suited broadways (KTs+/QTs+/JTs), connectors 65s+, AJo/AQo/KQo",
        "Fold: Weak offsuit hands (KJo, QJo, ATo, K9o) - reverse implied odds OOP!",
      ],
      borderHands: "TT, JJ, AJs, AQs, K9s, KTs, Q9s, QTs, 65s, 54s, ATo, AJo, KJo, KQo",
    }),
    buildChart({
      id: "vs_open_bb_btn",
      group: "VS_OPEN",
      format: "both",
      title: "BB vs BTN 2.5bb Open",
      subtitle: "Wide defense closing action against a 37% BTN steal range",
      sizing: "3-Bet to 10bb (4x) | Call 1.5bb more",
      actions: {
        threebet: "TT+, AJs+, AQo+, KQs, A5s-A2s, K9s, Q9s, 76s, 65s",
        call: "22-99, A6s-ATs, K2s-K8s, KTs-KJs, Q4s-Q8s, QTs-QJs, J6s+, T7s+, 97s+, 86s+, 75s+, 64s+, 54s, A7o-AJo, K9o+, Q9o+, J9o+, T9o",
      },
      mnemonics: [
        "3-Bet Value + Polar Bluffs: TT+, AJs+, AQo+, KQs + blockers/board coverage A5s–A2s, K9s, Q9s, 76s, 65s",
        "Call Wide: All pairs, almost all suited hands (K2s+, Q4s+, J6s+, T7s+, suited gappers), offsuit A7o+, K9o+, Q9o+, J9o+, T9o",
        "Still Fold: Offsuit trash like K7o, Q7o, J8o, A5o, 97o - they bleed OOP!",
      ],
      borderHands: "99, TT, A6s, A5s, K9s, K8s, Q4s, Q3s, J6s, J5s, A7o, A6o, K9o, K8o, Q9o, T9o, 98o",
    }),

    // --- FACING 3-BET ---
    buildChart({
      id: "vs_3bet_ip",
      group: "VS_3BET",
      format: "both",
      title: "CO Open vs SB 3-Bet (IP)",
      subtitle: "Micro 3-bets are value-heavy (~TT+, AQ+), but position helps you realize equity",
      sizing: "4-Bet to 22bb | Call IP | Fold",
      actions: {
        fourbet: "QQ+, AKs, AKo",
        call: "77-JJ, ATs-AQs, KJs+, QJs, JTs, T9s",
      },
      mnemonics: [
        "4-Bet Pure Value: QQ+, AKs, AKo (at 2NL–10NL you don't need 4-bet bluffs yet)",
        "Call IP: Medium-strong pairs 77–JJ, suited broadways ATs+, KJs+, QJs, JTs, T9s",
        "Fold: Small pairs 22–66, weak suited aces A2s–A9s, offsuit broadways AQo/AJo/KQo vs tight 3-bettors",
      ],
      borderHands: "66, 77, JJ, QQ, A9s, ATs, KTs, KJs, QTs, QJs, T9s, 98s, AQo, AKo, KQo",
    }),
    buildChart({
      id: "vs_3bet_oop",
      group: "VS_3BET",
      format: "both",
      title: "LJ Open vs BTN 3-Bet (OOP)",
      subtitle: "Tight OOP defense vs value-heavy micro 3-bets - tighten hard out of position!",
      sizing: "4-Bet to 22bb | Call OOP | Fold",
      actions: {
        fourbet: "QQ+, AKs, AKo",
        call: "88-JJ, AJs-AQs, KQs",
      },
      mnemonics: [
        "4-Bet Pure Value: QQ+, AKs, AKo",
        "Tight OOP Calls Only: 88–JJ, AQs, AJs, KQs (hands that play cleanly OOP)",
        "Disciplined Folds: Fold AQo, AJo, KQo, 55–77, ATs, KJs, QJs OOP against micro 3-bets!",
      ],
      borderHands: "77, 88, JJ, QQ, ATs, AJs, KJs, KQs, QJs, AQo, AKo, KQo",
    }),
  ];

  // Essential Pot Odds & MDF Reference
  const POT_ODDS_TABLE = [
    { sizeLabel: "25% Pot (1/4)", betFrac: 0.25, ratio: "5 : 1", reqEq: 16.7, bluffFE: 20.0, mdf: 80.0, tip: "Small range c-bet on dry boards (A72r, K83r)" },
    { sizeLabel: "33% Pot (1/3)", betFrac: 0.333, ratio: "4 : 1", reqEq: 20.0, bluffFE: 25.0, mdf: 75.0, tip: "Standard Stage-1 IP flop c-bet size" },
    { sizeLabel: "50% Pot (1/2)", betFrac: 0.5, ratio: "3 : 1", reqEq: 25.0, bluffFE: 33.3, mdf: 66.7, tip: "Clean value/protection bet on neutral boards" },
    { sizeLabel: "66% Pot (2/3)", betFrac: 0.667, ratio: "2.5 : 1", reqEq: 28.6, bluffFE: 40.0, mdf: 60.0, tip: "Standard micro value bet vs calling stations" },
    { sizeLabel: "75% Pot (3/4)", betFrac: 0.75, ratio: "2.33 : 1", reqEq: 30.0, bluffFE: 42.9, mdf: 57.1, tip: "Heavy value/turn barrel on wet boards" },
    { sizeLabel: "100% Pot (1x)", betFrac: 1.0, ratio: "2 : 1", reqEq: 33.3, bluffFE: 50.0, mdf: 50.0, tip: "Polarized river value / nutted hands vs fish" },
    { sizeLabel: "150% Pot (1.5x)", betFrac: 1.5, ratio: "1.67 : 1", reqEq: 37.5, bluffFE: 60.0, mdf: 40.0, tip: "Overbet for max value with nuts vs capped range" },
  ];

  const DRAWS_TABLE = [
    { name: "Gutshot Straight Draw", example: "JT on Q-8-2", outs: 4, turnPct: 8.5, riverPct: 16.5, rule24: "8% / 16%", note: "Needs ~5:1 (or implied odds / backdoors) to call directly." },
    { name: "Two Overcards", example: "AK on 9-6-2", outs: 6, turnPct: 12.8, riverPct: 24.1, rule24: "12% / 24%", note: "Often has showdown value vs air too; great float IP vs 1/3 c-bet." },
    { name: "Open-Ended Straight (OESD)", example: "JT on Q-9-2", outs: 8, turnPct: 17.0, riverPct: 31.5, rule24: "16% / 32%", note: "Profitable call vs up to ~66% pot on flop (with implied odds)." },
    { name: "Flush Draw (FD)", example: "A♥ 9♥ on K♥ 6♥ 2♣", outs: 9, turnPct: 19.1, riverPct: 35.0, rule24: "18% / 36%", note: "Nut flush draw can call or semi-bluff raise aggressively!" },
    { name: "Flush Draw + Gutshot", example: "A♥ J♥ on K♥ T♥ 4♣", outs: 12, turnPct: 25.5, riverPct: 45.0, rule24: "24% / 45%", note: "Coin-flip vs top pair! Great semi-bluff raise / barrel hand." },
    { name: "Monster Combo (FD + OESD)", example: "J♥ T♥ on Q♥ 9♥ 3♣", outs: 15, turnPct: 31.9, riverPct: 54.1, rule24: "30% / 54%", note: "Actually a FAVORITE vs an overpair (AA)! Happy to get stacks in." },
    { name: "Pocket Pair -> Set on Flop", example: "77 preflop -> 7xx", outs: 2, turnPct: 11.8, riverPct: 11.8, rule24: "11.8% (7.5:1)", note: "Set-mining rule: need ~15x the call in effective stacks!" },
  ];

  const COMBO_PRESETS = [
    {
      name: "Dry Ace-High Flop (A♠ 7♦ 2♣)",
      board: ["As", "7d", "2c"],
      hero: ["Kd", "Qd"],
      range: ["AA", "77", "22", "AK", "AQ", "AJ", "A7s", "KK", "QQ"],
      insight: "Notice how ONE Ace on the board cuts AA from 6 -> 3 combos, and cuts AK/AQ/AJ from 16 -> 12 combos each (and your Kd Qd blocks AK & AQ further!).",
    },
    {
      name: "Monotone Flush Board (K♥ 9♥ 4♥)",
      board: ["Kh", "9h", "4h"],
      hero: ["Ah", "Qd"],
      range: ["KK", "99", "44", "AK", "KQ", "A5s", "QJs", "JTs", "T8s"],
      insight: "Holding the A♥ removes EVERY Ace-high nut flush combo from villain's range (A5♥, AQ♥, AJ♥, AT♥ are all impossible!). That's a classic blocker.",
    },
    {
      name: "Connected Mid Flop (8♠ 7♠ 6♦)",
      board: ["8s", "7s", "6d"],
      hero: ["Ac", "Kh"],
      range: ["88", "77", "66", "T9s", "95s", "87s", "76s", "AA", "KK"],
      insight: "BB's calling range smashes 876ss with sets (9 combos), two pairs (87s/76s), and straights (T9s = 4 combos). Don't autopilot c-bet AK here!",
    },
  ];

  const BENCHMARKS = [
    { stat: "VPIP / PFR", s6: "21–25% / 17–21%", s9: "15–19% / 12–16%", why: "Keep VPIP–PFR gap <= 5 pts (minimal cold-calling/limping)." },
    { stat: "Limp %", s6: "< 2%", s9: "< 2%", why: "Raise-or-fold beats high micro rake & multiway traps." },
    { stat: "3-Bet %", s6: "7–9%", s9: "5.5–7.5%", why: "Punishes wide opens & builds pots with premiums." },
    { stat: "Fold to 3-Bet", s6: "50–60%", s9: "52–62%", why: "Micro 3-bets are value-heavy - fold dominated offsuit OOP." },
    { stat: "Flop C-Bet", s6: "58–68%", s9: "58–68%", why: "High IP on dry boards; check back low/wet & multiway flops." },
    { stat: "Fold to Flop C-Bet", s6: "42–52%", s9: "42–52%", why: "Defend pairs & draws IP; release air OOP." },
    { stat: "WTSD / W$SD", s6: "25–29% / 52–56%", s9: "24–28% / 53–57%", why: "Value-bet relentlessly; fold one-pair to passive river raises." },
    { stat: "SPR (Stack-to-Pot)", s6: "<3 = Stack off | 4–7 = 3BP | 10+ = SRP", s9: "Same", why: "Low SPR = top pair commits. High SPR (10+) = need two pair+ to play for 100bb." },
  ];

  // --- ZERO-RISK MULTI-STREET PRACTICE SCENARIOS (5NL PokerStars Ontario) ---
  // Each scenario has 1-3 realistic decision nodes with instant grading & coaching
  const SCENARIOS = [
    {
      id: "sc_sb_a8o_watchlist",
      tag: "Watchlist",
      format: "6-Max 5NL",
      title: "Watchlist #3: SB vs BTN Open with A8o",
      heroPos: "SB",
      heroCards: ["As", "8d"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "BTN", hud: "26/21 Regular (100bb)", style: "Opens BTN wide (~40%)" },
      bbVillain: { pos: "BB", hud: "44/9 Loose Passive (85bb)" },
      steps: [
        {
          street: "PREFLOP",
          pot: "4.0bb ($0.20)",
          board: [],
          actionLog: "LJ, HJ, CO fold. BTN raises to 2.5bb ($0.12). Action is on you in the SB.",
          prompt: "You hold A♠ 8♦ in the Small Blind. What is the ABC Stage-1 play?",
          options: [
            { id: "fold", label: "Fold", grade: "optimal", feedback: "Spot on! Core micro rule: SB flatting vs BTN opens loses big at high-rake micros, especially with a loose BB behind who will squeeze or make it 3-way OOP. A8o is too weak to 3-bet for value and too dominated to flat." },
            { id: "call", label: "Call 2.0bb", grade: "leak", feedback: "Leak! This exact play (SB flatting A8o vs BTN) bleeds bb/100 at high-rake micros. Calling invites the 44/9 BB in 3-way, puts you OOP with an easily dominated Ace, and bleeds money to micro rake." },
            { id: "3bet", label: "3-Bet to 10bb", grade: "ok", feedback: "Better than calling, and A8o has an Ace blocker - but at 5NL micros, A5s/A4s make much better SB 3-bet bluffs because they have flush + straight playability. Stick to Folding A8o here." },
          ],
        },
      ],
    },
    {
      id: "sc_river_raise_watchlist",
      tag: "Watchlist",
      format: "6-Max 5NL",
      title: "Watchlist #2: Passive Villain Raises Your Turn Barrel",
      heroPos: "BTN",
      heroCards: ["Ah", "Qd"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "BB", hud: "46/8 Loose Passive (98bb)", style: "Calls wide preflop, rarely raises postflop (AF 0.9)" },
      steps: [
        {
          street: "FLOP",
          pot: "5.5bb ($0.27)",
          board: ["As", "9c", "4d"],
          actionLog: "Preflop: Hero opens BTN 2.5bb, BB calls. Flop A♠ 9♣ 4♦. BB checks to you.",
          prompt: "You flopped Top Pair Good Kicker on a dry Ace-high board. What's your flop action?",
          options: [
            { id: "bet66", label: "Bet 66% Pot (3.6bb)", grade: "optimal", feedback: "Great exploit! Normally we c-bet 33% on A94r vs regs, but against a 46/8 Loose Passive fish, size up to 60–66% immediately - they'll call any Ax, 9x, and gutshots regardless of size." },
            { id: "bet33", label: "Bet 33% Pot (1.8bb)", grade: "ok", feedback: "Completely solid standard c-bet! Against a 46/8 station, though, betting 60–66% prints more value immediately since they rarely fold pairs." },
            { id: "check", label: "Check back", grade: "leak", feedback: "Missed value! Never slowplay TPGK against a passive 46/8 player - you want to build the pot over 3 streets against worse Aces and 9x." },
          ],
        },
        {
          street: "TURN",
          pot: "12.7bb ($0.64)",
          board: ["As", "9c", "4d", "7s"],
          actionLog: "BB called flop. Turn is 7♠. BB checks. Hero bets 8.5bb (66% pot). BB MIN-RAISES to 17bb (only 8.5bb more to call into 38.2bb pot).",
          prompt: "A passive 46/8 (AF 0.9) just check-min-raised your turn barrel on A947r. What do you do?",
          options: [
            { id: "fold", label: "Fold", grade: "optimal", feedback: "Elite micro discipline! Even though pot odds look tempting (8.5bb to win 38.2bb = 22%), passive micro fish (AF < 1) have ZERO bluffs when check-raising turns on rainbow boards. This is almost always A9, A7, A4, 97, 99, 77, or 44 - saving you a 60bb river stack-off!" },
            { id: "call", label: "Call 8.5bb (Good pot odds)", grade: "leak", feedback: "Classic 'good pot odds' trap (Watchlist #2)! You're paying 8.5bb now only to face a 35bb river jam on a board where a passive AF 0.9 villain virtually always has two pair or a set (you have ~3–5 outs = 6–10% equity, well below the 22% required)." },
            { id: "raise", label: "3-Bet Jam", grade: "leak", feedback: "Burning 80bb! Only hands that crush AQ (two pair, sets) call a turn 3-bet jam." },
          ],
        },
      ],
    },
    {
      id: "sc_multiway_cbet_watchlist",
      tag: "Watchlist",
      format: "6-Max 5NL",
      title: "Watchlist #1: Stop Autopilot C-Betting Multiway!",
      heroPos: "CO",
      heroCards: ["Kc", "Qd"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "BTN & BB", hud: "BTN 34/14 | BB 30/18", style: "3-way pot, low connected flop" },
      steps: [
        {
          street: "FLOP",
          pot: "8.0bb ($0.40)",
          board: ["8h", "7h", "5c"],
          actionLog: "Preflop: Hero opens CO 2.5bb. BTN calls, BB calls (3-way pot). Flop 8♥ 7♥ 5♣. BB checks to you.",
          prompt: "You missed completely with K♣ Q♦ in a 3-way pot on 8♥ 7♥ 5♣. What do you do?",
          options: [
            { id: "check", label: "Check", grade: "optimal", feedback: "Textbook! Watchlist #1 directly fixed. Two callers' ranges crush 875 two-tone (sets, two pairs, 96/64 straights, pair+straight draws, flush draws). You have zero equity/backdoors and two players to bluff through - easy check-fold!" },
            { id: "bet33", label: "C-Bet 33% Pot (2.6bb)", grade: "leak", feedback: "Autopilot c-bet leak! Autopilot flop c-betting burns money in 3-way cash pots on low connected flops. You rarely get BOTH players to fold, and when called you have almost zero clean outs." },
            { id: "bet66", label: "C-Bet 66% Pot (5.3bb)", grade: "leak", feedback: "Spew! Bloating a multiway pot OOP vs BTN with K-high on 875hh sets money on fire." },
          ],
        },
      ],
    },
    {
      id: "sc_3street_value",
      tag: "Value",
      format: "6-Max 5NL",
      title: "Thin 3-Street Value vs Calling Station",
      heroPos: "CO",
      heroCards: ["Kd", "Js"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "BB", hud: "54/6 Whale (112bb)", style: "Calls almost anything with any pair or draw" },
      steps: [
        {
          street: "FLOP",
          pot: "5.5bb ($0.27)",
          board: ["Kc", "8d", "3s"],
          actionLog: "Preflop: Hero opens CO 2.5bb, BB calls. Flop K♣ 8♦ 3♠. BB checks.",
          prompt: "Top pair Jack kicker on K83r vs a 54/6 whale. Sizing?",
          options: [
            { id: "bet66", label: "Bet 66% Pot (3.6bb)", grade: "optimal", feedback: "Print money! Against a 54/6 whale who calls any Kx, 8x, 3x, 55–77, and random backdoors, bigger sizing extracts max value right away." },
            { id: "bet33", label: "Bet 33% Pot (1.8bb)", grade: "ok", feedback: "Fine default vs regs, but leaves money on the table against a 54/6 calling station." },
            { id: "check", label: "Check back for pot control", grade: "leak", feedback: "Way too passive! KJ is a monster on K83r against a 54% BB calling range." },
          ],
        },
        {
          street: "TURN",
          pot: "12.7bb ($0.64)",
          board: ["Kc", "8d", "3s", "4h"],
          actionLog: "BB called flop. Turn is 4♥ (total brick). BB checks.",
          prompt: "Brick turn 4♥. What's the plan?",
          options: [
            { id: "bet66", label: "Bet 66–75% Pot (9bb)", grade: "optimal", feedback: "Keep hammering! Worse Kings (KT–K2), 8x, pocket pairs, and gutshots (65, 75, 52) all call another big street." },
            { id: "check", label: "Check back turn to bet river", grade: "leak", feedback: "Giving up a whole street of value! Never check back strong top pair on a brick against a 54/6 fish." },
          ],
        },
        {
          street: "RIVER",
          pot: "30.7bb ($1.54)",
          board: ["Kc", "8d", "3s", "4h", "2c"],
          actionLog: "BB called turn. River is 2♣ (only 65 gets there; total brick otherwise). BB checks.",
          prompt: "River 2♣. BB checks a third time. Value bet or check back?",
          options: [
            { id: "bet60", label: "Value Bet ~60% Pot (18bb)", grade: "optimal", feedback: "ABC cash mastery! Micro stations look you up with K9, K7, K6, A8, Q8, 99, 77 all day. If they magically check-raise river, you have an easy fold. Bet/fold prints bb/100 at 5NL!" },
            { id: "check", label: "Check back (scared of KQ/AK/65)", grade: "leak", feedback: "Huge missed value! A 54/6 villain would have 3-bet AK/KQ often, and has 5x more worse Kings and 8x than 65s. Missing thin value bets is a silent 5NL winrate killer." },
          ],
        },
      ],
    },
    {
      id: "sc_iso_limper",
      tag: "Value",
      format: "6-Max 5NL",
      title: "Isolating a Limper in Position",
      heroPos: "BTN",
      heroCards: ["As", "Ts"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "HJ", hud: "58/4 Limp-Fish (74bb)", style: "Open-limps 45% of hands, folds to flop c-bets 60%" },
      steps: [
        {
          street: "PREFLOP",
          pot: "2.5bb ($0.12)",
          board: [],
          actionLog: "LJ folds. HJ (58/4 fish) LIMPS 1bb. CO folds. Action is on you on the BTN with A♠ T♠.",
          prompt: "What is the proper ABC sizing and action?",
          options: [
            { id: "iso4", label: "Iso-Raise to 4bb ($0.20)", grade: "optimal", feedback: "Textbook! Rule: 3bb + 1bb per limper = 4bb IP. You get heads-up in position against a weak, capped limping range with a strong suited Ace." },
            { id: "overlimp", label: "Over-limp 1bb", grade: "leak", feedback: "Leak! Never over-limp strong hands behind fish - you invite SB/BB in for free, lose initiative, and shrink the pot when you have a massive range + position edge." },
            { id: "minraise", label: "Raise to 2.5bb", grade: "leak", feedback: "Too small! A 2.5bb raise over a limper gives HJ, SB, and BB crazy pot odds to call, turning your isolation into a messy 4-way pot." },
          ],
        },
      ],
    },
    {
      id: "sc_oop_vs_3bet_aqo",
      tag: "Watchlist",
      format: "6-Max 5NL",
      title: "Watchlist #2: Facing a 3-Bet OOP with AQo",
      heroPos: "LJ",
      heroCards: ["Ad", "Qc"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "BTN", hud: "19/15 Tight Reg (100bb) - 3-Bet 4.5%", style: "Only 3-bets JJ+, AK, AQs" },
      steps: [
        {
          street: "PREFLOP",
          pot: "11.5bb ($0.57)",
          board: [],
          actionLog: "Hero opens LJ 2.5bb with A♦ Q♣. HJ, CO fold. Tight BTN (4.5% 3-Bet!) 3-bets to 7.5bb. Blinds fold.",
          prompt: "You are OOP with AQo against a 4.5% 3-bettor. What do you do?",
          options: [
            { id: "fold", label: "Fold", grade: "optimal", feedback: "Sharp exploitative fold! Against a 4.5% 3-bet range (JJ+, AK, AQs), AQo has ~30% equity, is dominated by AA/QQ/AK/AQs, and plays miserably OOP at 100bb. Save your chips!" },
            { id: "call", label: "Call 5bb", grade: "leak", feedback: "Watchlist #2 trap! Against a 4.5% micro 3-bettor, calling AQo OOP loses big every time you flop an Ace (vs AK) or Queen (vs AA/KK/QQ) and get stacked for 100bb." },
            { id: "4bet", label: "4-Bet to 21bb", grade: "leak", feedback: "Spew! Turning AQo into a 4-bet bluff against a 4.5% 3-bettor only gets called/jammed on by hands that crush you (AA, KK, QQ, AK)." },
          ],
        },
      ],
    },
    {
      id: "sc_combo_draw_math",
      tag: "Math",
      format: "6-Max 5NL",
      title: "Monster Combo Draw - Math & Semi-Bluffing",
      heroPos: "BTN",
      heroCards: ["Js", "Ts"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "CO", hud: "23/19 Reg (100bb)", style: "Standard c-bettor" },
      steps: [
        {
          street: "FLOP",
          pot: "6.5bb ($0.32)",
          board: ["Qs", "9s", "3d"],
          actionLog: "Preflop: CO opens 2.5bb, Hero calls BTN with J♠ T♠. Flop Q♠ 9♠ 3♦. CO c-bets 4.5bb (70% pot).",
          prompt: "You have Open-Ended Straight + Flush Draw (15 clean outs = 54% equity!). Best play?",
          options: [
            { id: "raise", label: "Raise to 14bb (Semi-Bluff)", grade: "optimal", feedback: "Crushing play! With 15 outs (54% equity vs AA/AQ!), you have fold equity against CO's missed hands/weak pairs AND you are actually a slight favorite if villain stacks off with top pair or an overpair!" },
            { id: "call", label: "Call 4.5bb", grade: "ok", feedback: "Profitable (you need ~29% equity and have 54%!), so calling is never bad - but raising builds the pot while you're a favorite and folds out CO's equity when they missed." },
            { id: "fold", label: "Fold (only Jack high)", grade: "leak", feedback: "Huge math error! 15 outs on the flop = ~54% equity to the river (Rule of 4). You're a favorite over Pocket Aces!" },
          ],
        },
      ],
    },
    {
      id: "sc_set_mine_math",
      tag: "Math",
      format: "Full-Ring 5NL",
      title: "Full-Ring: Set-Mining Math vs Short Stack",
      heroPos: "BTN",
      heroCards: ["4h", "4c"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "UTG", hud: "18/14 Tight Reg (38bb short stack)", style: "Tight UTG range, only 38bb effective" },
      steps: [
        {
          street: "PREFLOP",
          pot: "4.5bb ($0.22)",
          board: [],
          actionLog: "Full-Ring (9-Max). UTG (only 38bb effective!) opens to 3bb ($0.15). Everyone folds to you on BTN with 4♥ 4♣.",
          prompt: "Should you call 3bb to set-mine against a 38bb UTG stack?",
          options: [
            { id: "fold", label: "Fold", grade: "optimal", feedback: "Great math! You flop a set only 11.8% of the time (7.5:1 against), so you need at least 15x the call (15 x 3bb = 45bb+ effective) to profitably set-mine. Against a 38bb stack you don't have the implied odds!" },
            { id: "call", label: "Call 3bb to set-mine", grade: "leak", feedback: "Implied-odds leak! Calling 3bb to win at most 35bb more when you only hit a set 1 in 8.5 times (and don't even stack villain every time you hit) is -EV." },
            { id: "3bet", label: "3-Bet to 9bb", grade: "leak", feedback: "No! 3-betting 44 against a tight 38bb UTG open gets jammed on constantly." },
          ],
        },
      ],
    },
    {
      id: "sc_fr_utg_kjo",
      tag: "Full-Ring",
      format: "Full-Ring 5NL",
      title: "Full-Ring UTG Discipline with KJo",
      heroPos: "UTG",
      heroCards: ["Ks", "Jd"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "Table", hud: "8 players behind (100bb)", style: "Standard 9-max table" },
      steps: [
        {
          street: "PREFLOP",
          pot: "1.5bb ($0.07)",
          board: [],
          actionLog: "Full-Ring (9-Max). You are first to act UTG with K♠ J♦.",
          prompt: "Open raise, limp, or fold?",
          options: [
            { id: "fold", label: "Fold", grade: "optimal", feedback: "Pure Full-Ring ABC! With 8 players behind, KJo is heavily dominated by AK, KQ, AJ, KK, JJ and plays terribly OOP in multiway pots. Only open KJs (suited) from UTG - fold KJo until LJ!" },
            { id: "raise", label: "Raise 2.5bb", grade: "leak", feedback: "Too loose for 9-max UTG! In 6-Max (LJ), KJo is a clear open, but with 3 extra players behind in Full-Ring it becomes a reverse-implied-odds trap." },
            { id: "limp", label: "Limp 1bb", grade: "leak", feedback: "Never open-limp at micro cash! Either a hand is strong enough to open-raise or it's a fold." },
          ],
        },
      ],
    },
    {
      id: "sc_gutshot_pot_odds",
      tag: "Math",
      format: "6-Max 5NL",
      title: "Turn Pot Odds Check: Calling a Gutshot",
      heroPos: "BB",
      heroCards: ["Jc", "Td"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "BTN", hud: "24/20 Reg (100bb)", style: "Double-barreling a dry turn" },
      steps: [
        {
          street: "TURN",
          pot: "12.0bb ($0.60)",
          board: ["Qh", "8s", "3c", "2d"],
          actionLog: "Preflop: BTN opened 2.5bb, Hero called BB. Flop Q83r: check, BTN bet 33% (2bb), Hero called with gutshot + backdoor. Turn 2♦: Hero checks, BTN bets 9bb (75% pot).",
          prompt: "You have a pure gutshot (4 outs = ~8.5% equity) facing a 75% pot turn bet (need 30% equity!). Action?",
          options: [
            { id: "fold", label: "Fold", grade: "optimal", feedback: "Clean math! You need 30% equity to call a 75% pot bet, and your 4-out gutshot only hits 8.5% on the river. Even with implied odds, you'd need to win an extra ~26bb EVERY time you hit a 9 - not happening reliably OOP." },
            { id: "call", label: "Call 9bb (chase the 9)", grade: "leak", feedback: "Classic micro bleed! Paying 30% pot odds for an 8.5% draw burns money fast. Flop call vs 33% was fine; turn fold vs 75% is mandatory." },
            { id: "raise", label: "Check-Raise Bluff to 26bb", grade: "leak", feedback: "Unnecessary spew at 5NL! Don't bluff-raise dry turns OOP with 8% equity into micro pools that over-call Qx." },
          ],
        },
      ],
    },
    {
      id: "sc_fastplay_set",
      tag: "Value",
      format: "6-Max 5NL",
      title: "Don't Slowplay Sets on Wet Boards!",
      heroPos: "BTN",
      heroCards: ["7s", "7c"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "CO", hud: "35/22 Loose Reg (100bb)", style: "C-bets frequently, hates folding overpairs/TPTK" },
      steps: [
        {
          street: "FLOP",
          pot: "6.5bb ($0.32)",
          board: ["Js", "9s", "7d"],
          actionLog: "Preflop: CO opens 2.5bb, Hero calls BTN with 7♠ 7♣. Flop J♠ 9♠ 7♦ (super wet!). CO c-bets 4.5bb.",
          prompt: "You flopped bottom set on J♠ 9♠ 7♦. Fast-play raise or slowplay call?",
          options: [
            { id: "raise", label: "Raise to 15bb", grade: "optimal", feedback: "Textbook ABC! On J97 two-tone, half the deck kills your action or beats you (any spade, T, 8, Q, 6). Raise NOW to charge AJ/KJ/QQ+/flush draws/straight draws while they're happy to put money in!" },
            { id: "call", label: "Slowplay Call 4.5bb (trap)", grade: "leak", feedback: "Costly slowplay! Micro players love calling flop raises with top pair, overpairs, and draws - if you just call and a spade or 8/T hits the turn, you either get outdrawn or kill all your value." },
          ],
        },
      ],
    },
    {
      id: "sc_3bet_pot_spr",
      tag: "Math",
      format: "6-Max 5NL",
      title: "3-Bet Pot SPR: Overpair Commitment",
      heroPos: "BTN",
      heroCards: ["Qc", "Qd"],
      heroStack: "100bb ($5.00)",
      villain: { pos: "CO", hud: "28/22 Active Reg (100bb)", style: "Calls 3-bets wide OOP (JJ-77, AQs, KQs, JTs)" },
      steps: [
        {
          street: "FLOP",
          pot: "16.5bb ($0.82)",
          board: ["Th", "6c", "2s"],
          actionLog: "Preflop: CO opens 2.5bb, Hero 3-bets BTN to 7.5bb with Q♣ Q♦, CO calls. Pot is 16.5bb, remaining stack is 92.5bb (SPR = 5.6). Flop T♥ 6♣ 2♠. CO checks.",
          prompt: "SPR is 5.6 in a 3-bet pot on a dry T-high flop. Best flop sizing?",
          options: [
            { id: "bet33", label: "Bet 33% Pot (5.5bb)", grade: "optimal", feedback: "Clean 3-bet pot geometry! On dry T62r with SPR ~5.6, a 33% flop bet sets up a ~55% turn bet and a clean river jam - keeping CO's JJ, AT, KT, 99, 88, and floats trapped all the way." },
            { id: "bet75", label: "Bet 75% Pot (12.5bb)", grade: "ok", feedback: "Playable against a fish who never folds Tx, though against a 28/22 reg 33%–50% keeps more dominated hands in and still easily gets stacks in by the river." },
            { id: "check", label: "Check back", grade: "leak", feedback: "Too tricky! You have an overpair in a 3-bet pot - start building the pot immediately on flop." },
          ],
        },
        {
          street: "TURN",
          pot: "27.5bb ($1.37)",
          board: ["Th", "6c", "2s", "4d"],
          actionLog: "CO called flop. Turn is 4♦ (brick). CO checks. Remaining stack: 87bb.",
          prompt: "Brick turn 4♦. What's the sizing?",
          options: [
            { id: "bet65", label: "Bet ~65% Pot (18bb)", grade: "optimal", feedback: "Perfect! Pot grows to ~63.5bb with ~69bb left (1.1x pot river jam). CO's ATs, KTs, QTs, JJ, 99, 88 are still calling and paying you off!" },
            { id: "check", label: "Check back turn", grade: "leak", feedback: "Missed value! On a total brick in a 3-bet pot, QQ wants to barrel for value and set up a clean river jam." },
          ],
        },
      ],
    },
  ];

  return {
    RANKS,
    RANK_IDX,
    CHARTS,
    POT_ODDS_TABLE,
    DRAWS_TABLE,
    COMBO_PRESETS,
    BENCHMARKS,
    SCENARIOS,
    expandRange,
    handCombos,
    rangePct,
  };
})();
