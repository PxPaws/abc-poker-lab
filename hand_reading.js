// ABC Poker Lab - Hand Reading Lab (13x13 Interactive Range Funnel)
// Teaches street-by-street range narrowing: Preflop -> Flop -> Turn -> River Combo Math.

window.POKER_HAND_READING = (function () {
  const D = window.POKER_DATA;

  function expand(spec) {
    return D.expandRange(spec || "");
  }

  function countDeadAwareCombos(handClass, deadSet) {
    const suits = ["s", "h", "d", "c"];
    let cnt = 0;
    if (handClass.length === 2) {
      const r = handClass[0];
      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          if (!deadSet.has(r + suits[i]) && !deadSet.has(r + suits[j])) cnt++;
        }
      }
    } else if (handClass.endsWith("s")) {
      const r1 = handClass[0], r2 = handClass[1];
      for (const s of suits) {
        if (!deadSet.has(r1 + s) && !deadSet.has(r2 + s)) cnt++;
      }
    } else {
      const r1 = handClass[0], r2 = handClass[1];
      for (const s1 of suits) {
        for (const s2 of suits) {
          if (s1 === s2) continue;
          if (!deadSet.has(r1 + s1) && !deadSet.has(r2 + s2)) cnt++;
        }
      }
    }
    return cnt;
  }

  function buildStage({ street, board, pot, betInfo, actionText, prompt, options, ranges, deadCards, takeaway }) {
    const valSet = expand(ranges.value);
    const medSet = expand(ranges.medium);
    const blfSet = expand(ranges.bluff);

    const dead = new Set([...(board || []), ...(deadCards || [])]);
    let valC = 0, medC = 0, blfC = 0;
    valSet.forEach((h) => (valC += countDeadAwareCombos(h, dead)));
    medSet.forEach((h) => {
      if (!valSet.has(h)) medC += countDeadAwareCombos(h, dead);
    });
    blfSet.forEach((h) => {
      if (!valSet.has(h) && !medSet.has(h)) blfC += countDeadAwareCombos(h, dead);
    });

    return {
      street,
      board: board || [],
      pot,
      betInfo: betInfo || "",
      actionText,
      prompt,
      options,
      valueSet: valSet,
      mediumSet: medSet,
      bluffSet: blfSet,
      combos: {
        value: valC,
        medium: medC,
        bluff: blfC,
        total: valC + medC + blfC,
      },
      takeaway,
    };
  }

  const LESSONS = [
    {
      id: "hr_passive_turn_xr",
      tag: "Value-Heavy",
      title: "Passive Fish Check-Raises the Turn (48/9)",
      villain: "CallStation48 (48/9 - Loose Passive, AF 0.9)",
      heroPos: "BTN",
      heroCards: ["Ah", "Qd"],
      concept: "When a passive micro player wakes up with a turn check-raise, almost all one-pair and bluff combos vanish.",
      stages: [
        buildStage({
          street: "PREFLOP",
          board: [],
          pot: "5.5bb",
          actionText: "Hero opens BTN 2.5bb with Ah Qd. CallStation48 (48/9) calls from BB.",
          prompt: "Step 1 (Preflop Funnel): What does a 48/9 BB calling range look like?",
          options: [
            { id: "wide", label: "Very Wide & Capped (~45%: pairs, suited junk, weak Ax/Kx, almost no QQ+/AK)", correct: true, fb: "Exact! Loose passive players flat nearly half the deck in BB, but they usually 3-bet AA/KK/QQ/AK." },
            { id: "tight", label: "Tight Linear (~15%: only broadways and 77+)", correct: false, fb: "Too tight - a 48/9 VPIP calls way wider than 15% from the Big Blind!" },
            { id: "polar", label: "Polarized (~10% monsters + 10% bluffs)", correct: false, fb: "Calling ranges are merged/capped, not polarized." },
          ],
          ranges: {
            value: "JJ, TT, AQs, AJs, KQs, AQo",
            medium: "99-22, ATs-A2s, KJs-K2s, QJs-Q4s, JTs-J6s, T9s-T7s, 98s-54s, AJo-A5o, KQo-K8o, QJo-Q9o, JTo-J9o, T9o",
            bluff: "97s, 86s, 75s, 64s, 98o, 87o",
          },
          deadCards: ["Ah", "Qd"],
          takeaway: "Start wide (~500+ combos), capped below QQ+/AK. Now watch the funnel shrink postflop.",
        }),
        buildStage({
          street: "FLOP",
          board: ["As", "9c", "4d"],
          pot: "12.7bb",
          actionText: "Flop As 9c 4d. BB checks, Hero bets 66% pot (3.6bb), BB calls.",
          prompt: "Step 2 (Flop Funnel): Which hands survive BB's flop call on dry A94 rainbow?",
          options: [
            { id: "pairs", label: "Any Ace, any 9, 44/99, two pairs (A9/A4), plus stubborn 55-88 & gutshots", correct: true, fb: "Spot on! Pure misses (K7o, Q8o, J6s) fold, leaving mostly pairs (Ax, 9x) and a handful of sets/two-pairs." },
            { id: "only_sets", label: "Only sets (99, 44) and A9 two pair", correct: false, fb: "Way too narrow for a flop call! A 48/9 calls every single Ax, 9x, and pocket pair on the flop." },
          ],
          ranges: {
            value: "99, 44, A9s, A4s, A9o, A4o, AJs, ATs, AJo, ATo",
            medium: "A8s-A2s, A8o-A5o, K9s, Q9s, J9s, T9s, 98s, K9o, Q9o, J9o, T9o, 88-55",
            bluff: "53s, 52s, 65s",
          },
          deadCards: ["Ah", "Qd"],
          takeaway: "Range shrank by more than half - mostly one-pair Ax/9x right now, so Hero's AQ is crushing!",
        }),
        buildStage({
          street: "TURN",
          board: ["As", "9c", "4d", "7s"],
          pot: "38.2bb",
          betInfo: "Facing Turn Check-Min-Raise (Need 22% equity to call)",
          actionText: "Turn 7s. BB checks, Hero barrels 8.5bb. CallStation48 (AF 0.9) CHECK-RAISES to 17bb!",
          prompt: "Step 3 (Turn Funnel): Look at the narrowed combos below. What is Villain's range shape and your play?",
          options: [
            { id: "fold", label: "Value-Heavy (>85% Two Pair/Sets) -> FOLD Ah Qd", correct: true, fb: "Nailed it! Passive AF 0.9 villains do NOT check-raise turns with A6 or bluffs. You face ~90% Two Pair+ (A9, A7, A4, 97, 99, 77, 44) where AQ has ~8% equity vs 22% needed." },
            { id: "call", label: "Balanced / Draws -> CALL (only 22% pot odds!)", correct: false, fb: "Pot-odds trap! Against a passive AF 0.9 check-raise on a rainbow turn, there are almost zero draws or bluffs. Calling bleeds another 50bb on the river." },
          ],
          ranges: {
            value: "99, 77, 44, A9s, A7s, A4s, A9o, A7o, A4o, 97s",
            medium: "AJs",
            bluff: "65s",
          },
          deadCards: ["Ah", "Qd"],
          takeaway: "Range Funnel complete: ~500 combos -> ~200 combos -> ~45 combos (~90% Value, ~5% Bluff). Easy fold!",
        }),
      ],
    },

    {
      id: "hr_aggro_missed_fd",
      tag: "Polarized",
      title: "Aggro Rec Fires River When Flush Misses (38/26)",
      villain: "BluffMoose38 (38/26 - Aggro Rec, High Bluff %)",
      heroPos: "BB",
      heroCards: ["Kd", "Qc"],
      concept: "Against an aggressive player when draws brick the river, count missed-draw bluff combos against pot odds!",
      stages: [
        buildStage({
          street: "PREFLOP",
          board: [],
          pot: "5.5bb",
          actionText: "BluffMoose38 (38/26) opens CO 2.5bb. Hero calls BB with Kd Qc.",
          prompt: "Step 1 (Preflop): How wide is an Aggro Rec (38/26) opening from the Cutoff?",
          options: [
            { id: "wide_co", label: "Wide (~35-40%: all pairs, all suited Ax/Kx, suited gappers, broadways)", correct: true, fb: "Correct! A 38/26 opens CO much wider than a tight reg, packing his range with suited connectors and draws." },
            { id: "nit_co", label: "Tight (~14%: only pairs 77+ and big broadways)", correct: false, fb: "That's a Nit range, not a 38/26 Aggro Rec in the Cutoff!" },
          ],
          ranges: {
            value: "AA-TT, AKs-ATs, KQs-KTs, QJs, AKo-AJo, KQo",
            medium: "99-22, A9s-A2s, K9s-K2s, QTs-Q6s, JTs-J7s, T9s-T7s, ATo-A7o, KJo-K9o, QJo-Q9o, JTo",
            bluff: "98s-54s, 97s, 86s, 75s, T9o",
          },
          deadCards: ["Kd", "Qc"],
          takeaway: "Wide CO opening range includes tons of spades and straight-draw combos.",
        }),
        buildStage({
          street: "RIVER",
          board: ["Qs", "9s", "4d", "2c", "7h"],
          pot: "34.0bb",
          betInfo: "Villain bets 66% pot (22bb) on brick river - Need 29% equity to call",
          actionText: "Flop Qs 9s 4d (bet/call), Turn 2c (bet/call), River 7h (all spades & JT/T8 missed!). Villain bets 66% pot.",
          prompt: "Step 2 (River Combo Count): Spades and JT/T8 all bricked. Is Villain Value-Heavy or Polarized (with enough bluffs)?",
          options: [
            { id: "call", label: "Polarized (~40%+ missed-draw bluffs > 29% needed) -> CALL Kd Qc!", correct: true, fb: "Crushing read! Your KQ blocks AA/KK/QQ/AQ slightly AND every spade draw (AsJs, KsJs, JsTs, Ts8s, As8s-As5s) plus JT/T8 bricked. Against a 38/26 Aggro Rec, bluffs easily exceed the 29% you need!" },
            { id: "fold", label: "Pure Value (only QQ/99/AQ) -> FOLD Top Pair", correct: false, fb: "Too nitty vs a 38/26! When every draw bricks against an aggro villain, folding TPGK (KQ) gets exploited badly." },
          ],
          ranges: {
            value: "AA, KK, QQ, 99, 44, AQs, AQo, Q9s",
            medium: "KQs",
            bluff: "JTs, T8s, JTo, AJs, ATs, A8s-A5s, KJs, KTs, 87s, 76s, 65s",
          },
          deadCards: ["Kd", "Qc"],
          takeaway: "Compare ratios: ~32 value combos vs ~35+ missed-draw bluff combos (>45% bluffs vs 29% pot odds) = clear CALL!",
        }),
      ],
    },

    {
      id: "hr_passive_3bet_shock",
      tag: "Value-Heavy",
      title: "The 52/7 Fish Suddenly 3-Bets You!",
      villain: "MapleFish52 (52/7 - Loose Passive, 2% 3-Bet)",
      heroPos: "CO",
      heroCards: ["As", "8s"],
      concept: "High VPIP does NOT mean wide 3-bets! A 52/7 player with 2% 3-Bet has the tightest 3-bet range at the table.",
      stages: [
        buildStage({
          street: "PREFLOP",
          board: [],
          pot: "16.5bb",
          betInfo: "Facing 3-Bet OOP from a 2% 3-Bettor",
          actionText: "HJ limps. Hero iso-raises CO to 4bb with As 8s. MapleFish52 (52/7, 2% 3-Bet) 3-BETS to 12bb from BTN!",
          prompt: "Put MapleFish52 on a 3-bet range right now. What does he have?",
          options: [
            { id: "nuts", label: "Ultra-Narrow Value (~2.5%: QQ+, AK) -> FOLD As 8s OOP!", correct: true, fb: "Huge bankroll saver! Loose passive players call 50% of hands and ONLY 3-bet the absolute top (~34 combos: AA, KK, QQ, AK). Calling A8s OOP is walking straight into an Ace-high cooler." },
            { id: "loose_3b", label: "He plays 52% of hands so he's 3-betting random junk -> CALL or 4-BET", correct: false, fb: "Classic micro mistake! Confusing high VPIP (52%) with high aggression (7% PFR / 2% 3-Bet) costs full 100bb stacks." },
          ],
          ranges: {
            value: "AA, KK, QQ, AKs, AKo",
            medium: "JJ",
            bluff: "",
          },
          deadCards: ["As", "8s"],
          takeaway: "Always separate VPIP from PFR/3-Bet! 52/7 3-bet = ~30 combos of pure monsters (0% bluffs).",
        }),
      ],
    },

    {
      id: "hr_reg_capped_turn",
      tag: "Capped",
      title: "TAG Reg Checks Back the Turn (Capped Range!)",
      villain: "ONT_Reg22 (22/18 - TAG Reg)",
      heroPos: "BB",
      heroCards: ["Jd", "Td"],
      concept: "When an aggressive reg checks back a dry turn after c-betting flop, strong hands leave their range - their range is CAPPED.",
      stages: [
        buildStage({
          street: "FLOP",
          board: ["Kd", "7c", "2s"],
          pot: "10.0bb",
          actionText: "ONT_Reg22 opens BTN 2.5bb, Hero calls BB with Jd Td. Flop Kd 7c 2s. Hero checks, Reg c-bets 33%, Hero floats IP? (OOP float with backdoors).",
          prompt: "Step 1 (Flop): Reg c-bets 33% on dry K72r. How wide is his flop c-bet range?",
          options: [
            { id: "range_bet", label: "Almost his entire BTN range (~75-85%): strong Kx, sets, medium pairs, AND lots of air", correct: true, fb: "Right! On dry K72r, TAG regs range-bet small (33%) with nearly everything." },
            { id: "only_kx", label: "Only Kx and sets (he checks back everything else)", correct: false, fb: "Regs c-bet dry King-high flops at high frequency with air and medium pairs too." },
          ],
          ranges: {
            value: "AA, KK, 77, 22, AKs-KTs, AKo-KJo",
            medium: "QQ-88, K9s-K2s, A7s, 87s, 76s, AQo-ATo",
            bluff: "QJs-Q8s, JTs-J8s, T9s-54s, QJo, JTo",
          },
          deadCards: ["Jd", "Td"],
          takeaway: "Flop 33% bet keeps villain's range very wide and uncapped.",
        }),
        buildStage({
          street: "TURN",
          board: ["Kd", "7c", "2s", "4h"],
          pot: "10.0bb",
          actionText: "Turn 4h (brick). Hero checks. ONT_Reg22 CHECKS BACK!",
          prompt: "Step 2 (Turn Check-Back): What just happened to ONT_Reg22's range when he checked back the 4h turn?",
          options: [
            { id: "capped", label: "CAPPED! AK/KQ/AA/KK/77/22 barrel turn - mostly 88-QQ, weak Kx, 7x, A-high left", correct: true, fb: "Brilliant! Checking back removes almost all monsters from a TAG reg's range. If you improve to a Jack or Ten on the river (or fire a polarized bluff on scare cards), his capped medium pairs hate facing big bets!" },
            { id: "trapping", label: "Always slowplaying KK or AA", correct: false, fb: "Regs rarely slowplay two streets on K724r - the vast majority of check-backs are medium showdown value (QQ-88, 7x, weak Kx, A-high)." },
          ],
          ranges: {
            value: "K9s, K8s",
            medium: "QQ-88, K7s-K2s, A7s, 87s, 76s, AQo-ATo, A9s-A5s",
            bluff: "QJs, QTs, J9s, T9s, 98s",
          },
          deadCards: ["Jd", "Td"],
          takeaway: "Recognizing a CAPPED range lets you value-bet thinner on the river and pick profitable bluff spots later as you climb!",
        }),
      ],
    },

    {
      id: "hr_monotone_blockers",
      tag: "Blockers",
      title: "Monotone Flop + The Ace-of-Hearts Blocker",
      villain: "ONT_Reg22 (22/18 - TAG Reg)",
      heroPos: "BTN",
      heroCards: ["Ah", "Qd"],
      concept: "Card removal is half of hand reading: holding the Ah deletes EVERY Ace-high nut flush from villain's range!",
      stages: [
        buildStage({
          street: "FLOP",
          board: ["Kh", "9h", "4h"],
          pot: "16.5bb",
          actionText: "CO (22/18) opens, Hero 3-bets BTN with Ah Qd, CO calls. Flop Kh 9h 4h. CO checks to you.",
          prompt: "You hold the Ah on Kh 9h 4h. How many Ace-high nut flush combos can CO possibly hold?",
          options: [
            { id: "zero", label: "ZERO! Holding Ah blocks 100% of CO's nut flushes (only QJs/JTs/T8s flushes remain)", correct: true, fb: "Exact! Only 3-5 suited heart combos (QhJh, QhTh, JhTh, Th8h) can even have a flush, while CO has dozens of one-pair Kx/JJ/TT/QQ hands that hate facing pressure." },
            { id: "many", label: "10+ nut flush combos (A5h, A4h, A3h, A2h, AQh, AJh, ATh)", correct: false, fb: "Look at your left card: YOU hold the Ace of Hearts! Nobody else can have an Ace-high heart flush." },
          ],
          ranges: {
            value: "99, 44, QJs, QTs, JTs, T8s",
            medium: "KQs, KJs, KTs, QQ, JJ, TT, AQs, AJs",
            bluff: "88, 77",
          },
          deadCards: ["Ah", "Qd"],
          takeaway: "With the Ah blocker, CO has only ~4 flush combos total. You have the nut flush draw + huge fold equity!",
        }),
      ],
    },

    {
      id: "hr_nit_utg_double_barrel",
      tag: "Value-Heavy",
      title: "Tight Nit Double-Barrels Dry King-High (14/11)",
      villain: "TimbitNit14 (14/11 - Tight Nit)",
      heroPos: "BB",
      heroCards: ["Ks", "9s"],
      concept: "A Nit's preflop range is so tight that by the turn on K-high boards, almost every combo beats K9!",
      stages: [
        buildStage({
          street: "PREFLOP",
          board: [],
          pot: "5.5bb",
          actionText: "TimbitNit14 (14/11) opens LJ 2.5bb. Hero defends BB with Ks 9s.",
          prompt: "Step 1 (Preflop): How tight is a 14/11 Nit opening from Early Position?",
          options: [
            { id: "nit_ep", label: "Super tight (~11%: 77+, ATs+, KTs+, QTs+, JTs, AJo+, KQo)", correct: true, fb: "Spot on! Notice he has ZERO K8-K2 and almost no weak bluffs." },
            { id: "wide_ep", label: "Wide (~25%: all suited kings and suited connectors)", correct: false, fb: "A 14/11 Nit never opens 25% from early position." },
          ],
          ranges: {
            value: "AA-JJ, AKs-AQs, KQs, AKo",
            medium: "TT-77, AJs-ATs, KJs-KTs, QJs-QTs, JTs, AQo-AJo, KQo",
            bluff: "A5s, T9s",
          },
          deadCards: ["Ks", "9s"],
          takeaway: "Every single King in a Nit's range (AK, KQ, KJ, KT) dominates your K9!",
        }),
        buildStage({
          street: "TURN",
          board: ["Kd", "8c", "3h", "2d"],
          pot: "25.0bb",
          betInfo: "Facing 75% Turn Barrel (Need 30% equity)",
          actionText: "Flop Kd 8c 3h: Nit c-bets 50%, Hero calls. Turn 2d: Nit fires a SECOND big 75% pot barrel.",
          prompt: "Step 2 (Turn Funnel): Look at the surviving combos when a 14/11 Nit fires 2 streets on K832. Action?",
          options: [
            { id: "fold", label: "Value-Heavy (AA, KK, 88, AK, KQ, KJ - almost zero bluffs) -> FOLD Ks 9s", correct: true, fb: "Textbook range reading! Against a 14/11 Nit double-barreling K832, every King in his range out-kicks K9 and AA/KK/88 crush you. Easy turn fold!" },
            { id: "call", label: "Top pair is too strong to fold -> CALL down", correct: false, fb: "Relative hand strength matters! K9 beats BTN's 40% range, but gets crushed by a 14/11 Nit's double-barrel range." },
          ],
          ranges: {
            value: "AA, KK, 88, AKs, AKo, KQs, KQo, KJs",
            medium: "KTs",
            bluff: "A5s",
          },
          deadCards: ["Ks", "9s"],
          takeaway: "Same hand (Top Pair K9) = easy call vs Aggro BTN, easy fold vs Nit EP double-barrel. Always read the range!",
        }),
      ],
    },

    {
      id: "hr_limper_wet_board",
      tag: "Board Fit",
      title: "Why a Fish's Limp Range Crushes 8♥ 7♥ 5♣",
      villain: "MapleFish52 (52/7 - Loose Passive)",
      heroPos: "CO",
      heroCards: ["Ac", "Kd"],
      concept: "High cards (AK) own A-K-Q flops, but a 52/7 limper's garbage range owns low connected boards!",
      stages: [
        buildStage({
          street: "FLOP",
          board: ["8h", "7h", "5c"],
          pot: "9.5bb",
          actionText: "MapleFish52 (52/7) limps HJ, Hero iso-raises CO to 4bb with Ac Kd, Fish calls. Flop 8h 7h 5c. Fish checks.",
          prompt: "Compare ranges on 8h 7h 5c. Why is autopilot c-betting Ac Kd a leak here?",
          options: [
            { id: "check", label: "Fish's limp-call range is packed with 96/64 straights, 87/75/85 two pairs, sets, and heart draws -> CHECK BACK!", correct: true, fb: "Exact! Look at the crimson/amber cells on the grid: over 120+ combos in a 52/7 limp range hit pair+, two pair, straight, or strong draw on 875hh. Check back AK and take a free turn!" },
            { id: "cbet", label: "You have range advantage as the preflop raiser -> C-BET 66% pot", correct: false, fb: "Preflop raisers do NOT have the nut advantage on 875 two-tone against a 52% limper - he has way more straights and two pairs than you!" },
          ],
          ranges: {
            value: "88, 77, 55, 96s, 64s, 87s, 75s, 85s, 96o, 87o",
            medium: "A8s-98s, A7s-97s, A5s, 99, 66, 44, K8o, Q8o, J8o, T8o, 98o, 97o",
            bluff: "T9s, J9s, 95s, 76s, 65s, 54s, A4s-A2s, K9s, Q9s",
          },
          deadCards: ["Ac", "Kd"],
          takeaway: "Range advantage depends on the BOARD, not just who raised preflop! Skip autopilot c-bets on low wet flops.",
        }),
      ],
    },

    {
      id: "hr_station_paired_donk",
      tag: "Value-Heavy",
      title: "Calling Station Donk-Leads When the Turn Pairs (48/9)",
      villain: "CallStation48 (48/9 - Calling Station)",
      heroPos: "BTN",
      heroCards: ["Ad", "7c"],
      concept: "Passive stations check-call draws and weak pairs; when they suddenly LEAD BIG on a board-pairing turn, believe them!",
      stages: [
        buildStage({
          street: "TURN",
          board: ["2s", "Ah", "8d", "8s"],
          pot: "25.0bb",
          betInfo: "Station donk-bets 60% pot (Need 27% equity)",
          actionText: "Flop 2s Ah 8d: Station checked and called your c-bet. Turn 8s pairs the 8. CallStation48 suddenly DONK-BETS 60% pot!",
          prompt: "Why did a passive 48/9 suddenly switch from check-calling to leading big on the 8s?",
          options: [
            { id: "trips", label: "Value-Heavy (8x trips: A8, K8, Q8, J8, T8, 98, 87, 86, 22) -> Respect & FOLD weak A7o!", correct: true, fb: "Sharp exploit! Calling stations almost never turn missed hands into donk-bluffs on paired turns - they get excited when they turn trips (8x) and bet immediately so you don't check back!" },
            { id: "bluff", label: "Scared of the 8 so he's bluffing with 33-77 -> RAISE!", correct: false, fb: "Passive 48/9 players check-call 33-77; they don't donk-bluff them into the preflop raiser on an Ace-high board." },
          ],
          ranges: {
            value: "22, A8s, A8o, K8s, Q8s, J8s, T8s, 98s, 87s, 86s, K8o, Q8o, J8o, T8o, 98o",
            medium: "ATo, A9o, A9s",
            bluff: "76s",
          },
          deadCards: ["Ad", "7c"],
          takeaway: "Notice how a 48% calling range holds ~50+ combos of 8x trips! Passive donk-lead on a paired card = trips until proven otherwise.",
        }),
      ],
    },
  ];

  return { LESSONS };
})();
