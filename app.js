// ABC Poker Lab - Interactive UI Engine
(function () {
  const D = window.POKER_DATA;
  const HR = window.POKER_HAND_READING;
  const STATS = window.POKER_STATS;
  const STORAGE_KEY = "abc_poker_lab_state_v1";

  const ACTION_META = {
    raise: { label: "Raise (Open)", short: "R", cls: "act-raise", color: "#16a34a" },
    threebet: { label: "3-Bet", short: "3", cls: "act-threebet", color: "#e11d48" },
    fourbet: { label: "4-Bet", short: "4", cls: "act-fourbet", color: "#d97706" },
    call: { label: "Call", short: "C", cls: "act-call", color: "#0284c7" },
    fold: { label: "Fold", short: "F", cls: "", color: "#334155" },
  };

  const SUIT_SYM = { s: "♠", h: "♥", d: "♦", c: "♣" };

  // Persisted progress
  function loadSaved() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  }
  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          playerName: state.playerName,
          onboarded: state.onboarded,
          fourColor: state.fourColor,
          fcCorrect: state.fcCorrect,
          fcTotal: state.fcTotal,
          fcStreak: state.fcStreak,
          mqCorrect: state.mqCorrect,
          mqTotal: state.mqTotal,
          mqStreak: state.mqStreak,
          scResults: state.scResults,
          hrDone: state.hrDone,
        })
      );
    } catch {
      /* ignore storage errors */
    }
  }

  const saved = loadSaved();

  const state = {
    tab: "ranges",
    playerName: saved.playerName || "Hero",
    onboarded: Boolean(saved.onboarded || saved.playerName),
    fourColor: saved.fourColor !== false,
    format: "6max",
    rangeMode: "explore", // explore | paint | flashcard
    chartId: "rfi_lj",
    exploreFilter: "all",
    paintBrush: "raise",
    painted: {}, // hand -> action
    paintGraded: false,
    isDraggingPaint: false,

    // Flashcard
    fcScope: "all",
    fcCurrent: null,
    fcAnswered: false,
    fcCorrect: saved.fcCorrect || 0,
    fcTotal: saved.fcTotal || 0,
    fcStreak: saved.fcStreak || 0,
    fcMisses: [],

    // Math
    mathSub: "potodds",
    comboPresetIdx: 0,
    mqCurrent: null,
    mqAnswered: false,
    mqCorrect: saved.mqCorrect || 0,
    mqTotal: saved.mqTotal || 0,
    mqStreak: saved.mqStreak || 0,

    // Scenarios, Hand Reading & Live Sim
    practiceMode: "live", // live | reading | scripted
    hrLessonId: HR && HR.LESSONS.length ? HR.LESSONS[0].id : null,
    hrStageIdx: 0,
    hrAnswered: false,
    hrDone: saved.hrDone || {},
    vrCorrect: 0,
    vrTotal: 0,
    vrGuessKey: null,
    vrLastGuess: null,
    scFilter: "All",
    scId: D.SCENARIOS[0].id,
    scStepIdx: 0,
    scStepAnswered: false,
    scResults: saved.scResults || {}, // scId -> "optimal" | "ok" | "leak"
  };

  // --- Helpers ---
  function $(id) {
    return document.getElementById(id);
  }

  function cardEl(code, size = "") {
    const rank = code[0];
    const suit = code[1].toLowerCase();
    const cls = size === true ? "sm" : size || "";
    return `<div class="playing-card ${cls} suit-${suit}">
      <span class="c-rank">${rank}</span>
      <span class="c-suit">${SUIT_SYM[suit] || suit}</span>
    </div>`;
  }

  function handToRandomCards(hand) {
    const suits = ["s", "h", "d", "c"];
    const r1 = hand[0], r2 = hand[1];
    if (hand.length === 2) {
      const s1 = suits[Math.floor(Math.random() * 4)];
      const rem = suits.filter((s) => s !== s1);
      const s2 = rem[Math.floor(Math.random() * rem.length)];
      return [r1 + s1, r2 + s2];
    }
    if (hand.endsWith("s")) {
      const s = suits[Math.floor(Math.random() * 4)];
      return [r1 + s, r2 + s];
    }
    const s1 = suits[Math.floor(Math.random() * 4)];
    const rem = suits.filter((s) => s !== s1);
    const s2 = rem[Math.floor(Math.random() * rem.length)];
    return [r1 + s1, r2 + s2];
  }

  function getVisibleCharts() {
    return D.CHARTS.filter((c) => c.format === "both" || c.format === state.format);
  }

  function getCurrentChart() {
    const visible = getVisibleCharts();
    let c = visible.find((x) => x.id === state.chartId);
    if (!c) {
      c = visible[0];
      state.chartId = c.id;
    }
    return c;
  }

  function getChartActionForHand(chart, hand) {
    for (const [act, set] of Object.entries(chart.actions)) {
      if (set.has(hand)) return act;
    }
    return "fold";
  }

  function matchesExploreFilter(chart, hand, filter) {
    if (filter === "all") return true;
    if (filter === "border") return chart.borderHands.has(hand);
    if (filter === "pairs") return hand.length === 2;
    if (filter === "suited_aces") return hand.startsWith("A") && hand.endsWith("s");
    if (filter === "broadways") {
      const bw = "AKQJT";
      return bw.includes(hand[0]) && bw.includes(hand[1]);
    }
    if (filter === "connectors") {
      if (!hand.endsWith("s")) return false;
      return Math.abs(D.RANK_IDX[hand[0]] - D.RANK_IDX[hand[1]]) === 1;
    }
    return true;
  }

  // --- Deck Color Toggle ---
  function applyDeckTheme() {
    document.body.classList.toggle("four-color", state.fourColor);
    $("deckToggle").textContent = `4-Color: ${state.fourColor ? "ON" : "OFF"}`;
  }

  $("deckToggle").addEventListener("click", () => {
    state.fourColor = !state.fourColor;
    applyDeckTheme();
    saveState();
  });

  // --- Main Tab Navigation ---
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tab = btn.dataset.tab;
      document.querySelectorAll(".nav-btn").forEach((b) => {
        const on = b.dataset.tab === state.tab;
        b.classList.toggle("active", on);
        b.setAttribute("aria-selected", on ? "true" : "false");
      });
      document.querySelectorAll(".tab-panel").forEach((p) => {
        p.classList.toggle("active", p.id === `tab-${state.tab}`);
      });
      if (state.tab === "math" && state.mathSub === "quiz" && !state.mqCurrent) {
        nextMathQuestion();
      }
      if (state.tab === "preflight") {
        renderStatsDashboard();
      }
    });
  });

  // --- Player Name Profile & First-Visit Welcome Modal ---
  function applyPlayerName() {
    $("playerNameLabel").textContent = state.playerName;
  }

  function setPlayerNameClean(rawName) {
    const clean = String(rawName || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 20) || "Hero";
    state.playerName = clean;
    state.onboarded = true;
    simTable.setHeroName(clean);
    applyPlayerName();
    saveState();
    renderLiveSim();
    if (simAutoSaveEnabled) pullServerHandsAndMerge();
    else renderStatsDashboard();
  }

  function maybeShowWelcome(suggestedName) {
    if (state.onboarded) return;
    if (suggestedName) $("welcomeNameInput").value = suggestedName;
    $("welcomeModal").classList.remove("hidden");
  }

  $("welcomeSaveBtn").addEventListener("click", () => {
    $("welcomeModal").classList.add("hidden");
    setPlayerNameClean($("welcomeNameInput").value);
  });

  $("welcomeSkipBtn").addEventListener("click", () => {
    $("welcomeModal").classList.add("hidden");
    setPlayerNameClean("Hero");
  });

  $("welcomeNameInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      $("welcomeModal").classList.add("hidden");
      setPlayerNameClean($("welcomeNameInput").value);
    }
  });

  $("playerNameBtn").addEventListener("click", () => {
    const entered = prompt("Enter your Player Name (used on the Practice Table and .txt hand exports):", state.playerName);
    if (entered === null) return;
    setPlayerNameClean(entered);
  });

  // ==================== TAB 1: RANGE STUDIO ====================
  function renderSpotStrip() {
    const visible = getVisibleCharts();
    const cur = getCurrentChart();
    const grpLabel = { RFI: "RFI", VS_OPEN: "vs Open", VS_3BET: "vs 3B" };
    $("spotSelector").innerHTML = visible
      .map(
        (c) =>
          `<button class="spot-pill ${c.id === cur.id ? "active" : ""}" data-chart="${c.id}">
            <span class="spot-grp">${grpLabel[c.group] || c.group}</span>${c.title.replace(" (Full-Ring)", "").replace(" (FR)", "")}
          </button>`
      )
      .join("");

    $("spotSelector").querySelectorAll(".spot-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.chartId = btn.dataset.chart;
        state.painted = {};
        state.paintGraded = false;
        const chart = getCurrentChart();
        state.paintBrush = Object.keys(chart.actions)[0] || "raise";
        renderRangeStudio();
        if (state.rangeMode === "flashcard") nextFlashcard();
      });
    });
  }

  function renderPaintBrushes(chart) {
    const acts = [...Object.keys(chart.actions), "fold"];
    if (!acts.includes(state.paintBrush)) state.paintBrush = acts[0];
    $("paintBrushes").innerHTML = acts
      .map((a) => {
        const m = ACTION_META[a];
        return `<button class="brush-btn ${state.paintBrush === a ? "active" : ""}" data-brush="${a}" style="border-color:${m.color}">
          <span class="legend-dot" style="background:${m.color}"></span> ${m.label}
        </button>`;
      })
      .join("");

    $("paintBrushes").querySelectorAll(".brush-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.paintBrush = btn.dataset.brush;
        renderPaintBrushes(chart);
      });
    });
  }

  function inspectHand(chart, hand) {
    const act = getChartActionForHand(chart, hand);
    const meta = ACTION_META[act];
    const combos = D.handCombos(hand);
    const type = hand.length === 2 ? "Pocket Pair" : hand.endsWith("s") ? "Suited" : "Offsuit";
    const isBorder = chart.borderHands.has(hand);
    $("cellInspector").innerHTML = `
      <div class="inspector-head">
        <span class="inspector-hand">${hand}</span>
        <span class="stat-pill ${act}">${meta.label}</span>
      </div>
      <p><strong>${type}</strong> · <strong>${combos} combos</strong> (${((100 * combos) / 1326).toFixed(2)}% of deck)</p>
      <p class="muted small-note">${
        isBorder
          ? "<strong>Borderline Focus Hand!</strong> This is right on the cutoff edge - make sure you know why it's a " + meta.label + "."
          : act === "fold"
          ? "Clear fold in Stage 1 ABC - avoiding dominated/low-equity spots protects your micro winrate."
          : "Core part of this range. " + chart.sizing + "."
      }</p>
    `;
  }

  function renderMatrix() {
    const chart = getCurrentChart();
    $("chartTitle").textContent = chart.title;
    $("chartSubtitle").textContent = chart.subtitle;
    $("sizingBanner").textContent = chart.sizing;
    $("mnemonicList").innerHTML = chart.mnemonics.map((m) => `<li>${m}</li>`).join("");

    // Pills
    const pills = [];
    for (const [act, set] of Object.entries(chart.actions)) {
      pills.push(`<span class="stat-pill ${act}">${ACTION_META[act].label}: ${D.rangePct(set).toFixed(1)}%</span>`);
    }
    $("chartStatsPills").innerHTML = pills.join("");

    // Legend
    const legendItems = Object.keys(chart.actions).map(
      (a) => `<span class="legend-item"><span class="legend-dot" style="background:${ACTION_META[a].color}"></span>${ACTION_META[a].label}</span>`
    );
    legendItems.push(`<span class="legend-item"><span class="legend-dot" style="background:#334155"></span>Fold</span>`);
    if (state.rangeMode === "explore" && state.exploreFilter === "border") {
      legendItems.push(`<span class="legend-item"><span class="legend-dot" style="background:#facc15"></span>Borderline Focus</span>`);
    }
    if (state.rangeMode === "paint" && state.paintGraded) {
      legendItems.push(`<span class="legend-item"><span class="legend-dot" style="background:#e879f9"></span>Missed Play</span>`);
      legendItems.push(`<span class="legend-item"><span class="legend-dot" style="background:#f87171"></span>Wrong Action</span>`);
    }
    $("matrixLegend").innerHTML = legendItems.join("");

    const isPaint = state.rangeMode === "paint";
    $("paintToolbar").classList.toggle("hidden", !isPaint);
    $("exploreFilters").classList.toggle("hidden", isPaint);
    if (isPaint) renderPaintBrushes(chart);
    else $("paintResultBox").classList.add("hidden");

    const grid = $("matrixGrid");
    const cellsHtml = [];

    for (let r = 0; r < 13; r++) {
      for (let c = 0; c < 13; c++) {
        let hand;
        if (r === c) hand = D.RANKS[r] + D.RANKS[c];
        else if (r < c) hand = D.RANKS[r] + D.RANKS[c] + "s";
        else hand = D.RANKS[c] + D.RANKS[r] + "o";

        const trueAct = getChartActionForHand(chart, hand);
        let displayAct = isPaint ? state.painted[hand] || "fold" : trueAct;
        const classes = ["m-cell"];
        if (r === c) classes.push("is-pair");
        if (displayAct !== "fold") classes.push(ACTION_META[displayAct].cls);

        if (!isPaint) {
          if (!matchesExploreFilter(chart, hand, state.exploreFilter)) classes.push("dimmed");
          if (state.exploreFilter === "border" && chart.borderHands.has(hand)) classes.push("border-ring");
        } else if (state.paintGraded) {
          if (displayAct === trueAct && trueAct !== "fold") classes.push("grade-hit");
          else if (displayAct === "fold" && trueAct !== "fold") classes.push("grade-miss");
          else if (displayAct !== trueAct) classes.push("grade-wrong");
        }

        cellsHtml.push(`<button class="${classes.join(" ")}" data-hand="${hand}" type="button">${hand}</button>`);
      }
    }
    grid.innerHTML = cellsHtml.join("");

    grid.querySelectorAll(".m-cell").forEach((cell) => {
      const hand = cell.dataset.hand;
      cell.addEventListener("mouseenter", () => {
        if (!isPaint) inspectHand(chart, hand);
        if (isPaint && state.isDraggingPaint) applyPaintCell(hand, cell);
      });
      cell.addEventListener("mousedown", (e) => {
        if (!isPaint) {
          inspectHand(chart, hand);
          return;
        }
        e.preventDefault();
        state.isDraggingPaint = true;
        applyPaintCell(hand, cell);
      });
      cell.addEventListener("click", () => {
        if (!isPaint) inspectHand(chart, hand);
      });
    });
  }

  document.addEventListener("mouseup", () => {
    state.isDraggingPaint = false;
  });

  function applyPaintCell(hand, cellEl) {
    state.paintGraded = false;
    $("paintResultBox").classList.add("hidden");
    const nextAct = state.paintBrush;
    if (nextAct === "fold") delete state.painted[hand];
    else state.painted[hand] = nextAct;

    cellEl.classList.remove("act-raise", "act-threebet", "act-fourbet", "act-call", "grade-hit", "grade-miss", "grade-wrong");
    if (nextAct !== "fold") cellEl.classList.add(ACTION_META[nextAct].cls);
  }

  $("btnClearPaint").addEventListener("click", () => {
    state.painted = {};
    state.paintGraded = false;
    $("paintResultBox").classList.add("hidden");
    renderMatrix();
  });

  $("btnRevealPaint").addEventListener("click", () => {
    const chart = getCurrentChart();
    state.painted = {};
    for (const [act, set] of Object.entries(chart.actions)) {
      set.forEach((h) => (state.painted[h] = act));
    }
    state.paintGraded = false;
    $("paintResultBox").classList.add("hidden");
    renderMatrix();
  });

  $("btnGradePaint").addEventListener("click", () => {
    const chart = getCurrentChart();
    let totalPlayable = 0, hits = 0, missed = 0, wrong = 0;
    const missedList = [], wrongList = [];

    for (let r = 0; r < 13; r++) {
      for (let c = 0; c < 13; c++) {
        const hand = r === c ? D.RANKS[r] + D.RANKS[c] : r < c ? D.RANKS[r] + D.RANKS[c] + "s" : D.RANKS[c] + D.RANKS[r] + "o";
        const trueAct = getChartActionForHand(chart, hand);
        const userAct = state.painted[hand] || "fold";
        if (trueAct !== "fold") totalPlayable++;
        if (userAct === trueAct) {
          if (trueAct !== "fold") hits++;
        } else if (userAct === "fold" && trueAct !== "fold") {
          missed++;
          if (missedList.length < 10) missedList.push(hand);
        } else {
          wrong++;
          if (wrongList.length < 10) wrongList.push(hand);
        }
      }
    }

    const totalErrors = missed + wrong;
    const score = Math.max(0, Math.round(100 * (1 - totalErrors / Math.max(1, totalPlayable))));
    state.paintGraded = true;
    renderMatrix();

    const box = $("paintResultBox");
    box.classList.remove("hidden");
    box.innerHTML = `
      <strong>Chart Recall Score: ${score}%</strong> (${hits}/${totalPlayable} playable hands hit · ${missed} missed · ${wrong} over-played/wrong action)
      ${missedList.length ? `<div class="small-note"><strong>Missed (purple):</strong> ${missedList.join(", ")}${missed > 10 ? "…" : ""}</div>` : ""}
      ${wrongList.length ? `<div class="small-note"><strong>Wrong/Over-played (red):</strong> ${wrongList.join(", ")}${wrong > 10 ? "…" : ""}</div>` : ""}
    `;
  });

  function renderRangeStudio() {
    renderSpotStrip();
    const isFlash = state.rangeMode === "flashcard";
    $("rangeMatrixWorkspace").classList.toggle("hidden", isFlash);
    $("flashcardWorkspace").classList.toggle("hidden", !isFlash);
    if (!isFlash) {
      renderMatrix();
    } else {
      updateFcScoreUI();
      if (!state.fcCurrent) nextFlashcard();
    }
  }

  // Format & mode toggles
  $("formatToggle").querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.format = btn.dataset.format;
      $("formatToggle").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      state.painted = {};
      state.paintGraded = false;
      state.fcCurrent = null;
      renderRangeStudio();
    });
  });

  $("rangeModeToggle").querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.rangeMode = btn.dataset.mode;
      $("rangeModeToggle").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      state.paintGraded = false;
      renderRangeStudio();
    });
  });

  $("exploreFilters").querySelectorAll(".pill-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.exploreFilter = btn.dataset.filter;
      $("exploreFilters").querySelectorAll(".pill-filter").forEach((b) => b.classList.toggle("active", b === btn));
      renderMatrix();
    });
  });

  // --- Flashcard Engine ---
  $("fcScopeBtns").querySelectorAll(".pill-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.fcScope = btn.dataset.scope;
      $("fcScopeBtns").querySelectorAll(".pill-filter").forEach((b) => b.classList.toggle("active", b === btn));
      nextFlashcard();
    });
  });

  $("fcResetScore").addEventListener("click", () => {
    state.fcCorrect = 0;
    state.fcTotal = 0;
    state.fcStreak = 0;
    state.fcMisses = [];
    saveState();
    updateFcScoreUI();
    renderFcMisses();
  });

  function updateFcScoreUI() {
    const pct = state.fcTotal ? ` (${Math.round((100 * state.fcCorrect) / state.fcTotal)}%)` : "";
    $("fcScore").textContent = `${state.fcCorrect} / ${state.fcTotal}${pct}`;
    $("fcStreak").textContent = String(state.fcStreak);
  }

  function renderFcMisses() {
    if (!state.fcMisses.length) {
      $("fcMissesList").innerHTML = `<li class="muted">No misses yet - let's keep it clean!</li>`;
      return;
    }
    $("fcMissesList").innerHTML = state.fcMisses
      .slice(0, 6)
      .map((m) => `<li><strong>${m.hand}</strong> in ${m.chart}: picked <em>${m.picked}</em> → <strong>${m.correct}</strong></li>`)
      .join("");
  }

  function nextFlashcard() {
    const visible = getVisibleCharts();
    let pool = visible;
    if (state.fcScope === "current") pool = [getCurrentChart()];
    else if (state.fcScope !== "all") pool = visible.filter((c) => c.group === state.fcScope);
    if (!pool.length) pool = visible;

    const chart = pool[Math.floor(Math.random() * pool.length)];

    // Pick hand: 80% borderline/playable, 20% random
    let handPool = [];
    if (Math.random() < 0.8) {
      const s = new Set([...chart.borderHands]);
      Object.values(chart.actions).forEach((set) => set.forEach((h) => s.add(h)));
      handPool = [...s];
    } else {
      for (let r = 0; r < 13; r++) {
        for (let c = 0; c < 13; c++) {
          handPool.push(r === c ? D.RANKS[r] + D.RANKS[c] : r < c ? D.RANKS[r] + D.RANKS[c] + "s" : D.RANKS[c] + D.RANKS[r] + "o");
        }
      }
    }
    const hand = handPool[Math.floor(Math.random() * handPool.length)];
    const correct = getChartActionForHand(chart, hand);
    const actions = [...Object.keys(chart.actions), "fold"];

    state.fcCurrent = { chart, hand, correct, actions, cards: handToRandomCards(hand) };
    state.fcAnswered = false;

    $("fcSpotBadge").textContent = chart.group.replace("_", " ");
    $("fcFormatLabel").textContent = `${state.format.toUpperCase()} · 100bb`;
    $("fcSituation").textContent = chart.title;
    $("fcCards").innerHTML = state.fcCurrent.cards.map((c) => cardEl(c)).join("");
    $("fcHandLabel").textContent = `${hand} (${D.handCombos(hand)} combos)`;
    $("fcFeedback").classList.add("hidden");

    const btnCls = { raise: "btn-primary", threebet: "btn-danger", fourbet: "btn-amber", call: "btn-info", fold: "btn-ghost" };
    $("fcButtons").innerHTML = actions
      .map((a) => `<button class="btn ${btnCls[a] || "btn-ghost"}" data-fc-act="${a}">${ACTION_META[a].label} (${ACTION_META[a].short})</button>`)
      .join("");

    $("fcButtons").querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => answerFlashcard(b.dataset.fcAct));
    });
  }

  function answerFlashcard(act) {
    if (!state.fcCurrent || state.fcAnswered) return;
    state.fcAnswered = true;
    state.fcTotal++;
    const { chart, hand, correct } = state.fcCurrent;
    const ok = act === correct;
    if (ok) {
      state.fcCorrect++;
      state.fcStreak++;
    } else {
      state.fcStreak = 0;
      state.fcMisses.unshift({
        hand,
        chart: chart.title,
        picked: ACTION_META[act].label,
        correct: ACTION_META[correct].label,
      });
      renderFcMisses();
    }
    saveState();
    updateFcScoreUI();

    const fb = $("fcFeedback");
    fb.className = `feedback-box ${ok ? "ok" : "bad"}`;
    fb.innerHTML = `
      <div><strong>${ok ? "Correct!" : "Miss!"}</strong> ABC play with <strong>${hand}</strong> in <em>${chart.title}</em> is <strong>${ACTION_META[correct].label}</strong>.</div>
      <div class="small-note">${chart.sizing} · ${chart.mnemonics[0]}</div>
      <div style="margin-top:10px;"><button id="fcNextBtn" class="btn btn-primary">Next Hand →</button></div>
    `;
    $("fcNextBtn").addEventListener("click", nextFlashcard);
  }

  // Hotkeys for Flashcards
  document.addEventListener("keydown", (e) => {
    if (state.tab !== "ranges" || state.rangeMode !== "flashcard" || !state.fcCurrent) return;
    if (e.target.tagName === "INPUT") return;
    const k = e.key.toUpperCase();
    if (k === " " && state.fcAnswered) {
      e.preventDefault();
      nextFlashcard();
      return;
    }
    const map = { R: "raise", "3": "threebet", "4": "fourbet", C: "call", F: "fold" };
    if (map[k] && state.fcCurrent.actions.includes(map[k])) {
      answerFlashcard(map[k]);
    }
  });

  // ==================== TAB 2: MATH & COMBOS ====================
  $("mathSubToggle").querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.mathSub = btn.dataset.sub;
      $("mathSubToggle").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".math-sub").forEach((el) => el.classList.toggle("active", el.id === `math-${state.mathSub}`));
      if (state.mathSub === "quiz" && !state.mqCurrent) nextMathQuestion();
    });
  });

  function updatePotOddsCalc() {
    const pot = Math.max(0.1, parseFloat($("calcPot").value) || 10);
    const bet = Math.max(0.1, parseFloat($("calcBet").value) || 5);
    const reqEq = (100 * bet) / (pot + 2 * bet);
    const ratio = (pot + bet) / bet;
    const bluffFE = (100 * bet) / (pot + bet);
    const mdf = 100 - bluffFE;

    $("resReqEq").textContent = `${reqEq.toFixed(1)}%`;
    $("resRatio").textContent = `Pot Odds ${ratio.toFixed(2)} : 1 (call ${bet} to win ${(pot + bet).toFixed(1)})`;
    $("resBluffFE").textContent = `${bluffFE.toFixed(1)}%`;
    $("resMdf").textContent = `${mdf.toFixed(1)}%`;
  }

  $("calcPot").addEventListener("input", updatePotOddsCalc);
  $("calcBet").addEventListener("input", updatePotOddsCalc);
  $("betPresets").querySelectorAll(".pill-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pot = Math.max(1, parseFloat($("calcPot").value) || 10);
      const frac = parseFloat(btn.dataset.frac);
      $("calcBet").value = (pot * frac).toFixed(1);
      $("betPresets").querySelectorAll(".pill-filter").forEach((b) => b.classList.toggle("active", b === btn));
      updatePotOddsCalc();
    });
  });

  function renderMathTables() {
    $("potOddsTbody").innerHTML = D.POT_ODDS_TABLE.map(
      (r) => `<tr>
        <td><strong>${r.sizeLabel}</strong></td>
        <td>${r.ratio}</td>
        <td><strong>${r.reqEq.toFixed(1)}%</strong></td>
        <td>${r.bluffFE.toFixed(1)}%</td>
        <td>${r.mdf.toFixed(1)}%</td>
      </tr>`
    ).join("");

    $("drawsTbody").innerHTML = D.DRAWS_TABLE.map(
      (r) => `<tr>
        <td><strong>${r.name}</strong></td>
        <td><code>${r.example}</code></td>
        <td><strong>${r.outs}</strong></td>
        <td>${r.turnPct.toFixed(1)}%</td>
        <td><strong>${r.riverPct.toFixed(1)}%</strong></td>
        <td>${r.note}</td>
      </tr>`
    ).join("");

    $("benchmarksTbody").innerHTML = D.BENCHMARKS.map(
      (b) => `<tr>
        <td><strong>${b.stat}</strong></td>
        <td>${b.s6}</td>
        <td>${b.s9}</td>
        <td>${b.why}</td>
      </tr>`
    ).join("");
  }

  // Exact combo counting with dead cards
  function countRemainingCombos(handClass, deadCards) {
    const deadSet = new Set(deadCards.map((c) => c[0].toUpperCase() + c[1].toLowerCase()));
    const suits = ["s", "h", "d", "c"];
    let base = 0, rem = 0;

    if (handClass.length === 2 && handClass[0] === handClass[1]) {
      // Pocket pair
      const r = handClass[0];
      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          base++;
          if (!deadSet.has(r + suits[i]) && !deadSet.has(r + suits[j])) rem++;
        }
      }
    } else if (handClass.length === 3 && handClass.endsWith("s")) {
      const r1 = handClass[0], r2 = handClass[1];
      for (const s of suits) {
        base++;
        if (!deadSet.has(r1 + s) && !deadSet.has(r2 + s)) rem++;
      }
    } else if (handClass.length === 3 && handClass.endsWith("o")) {
      const r1 = handClass[0], r2 = handClass[1];
      for (const s1 of suits) {
        for (const s2 of suits) {
          if (s1 === s2) continue;
          base++;
          if (!deadSet.has(r1 + s1) && !deadSet.has(r2 + s2)) rem++;
        }
      }
    } else {
      // Both suited & offsuit (e.g. "AK")
      const r1 = handClass[0], r2 = handClass[1];
      for (const s1 of suits) {
        for (const s2 of suits) {
          base++;
          if (!deadSet.has(r1 + s1) && !deadSet.has(r2 + s2)) rem++;
        }
      }
    }
    return { base, rem };
  }

  function renderComboLab() {
    $("comboPresetBtns").innerHTML = D.COMBO_PRESETS.map(
      (p, i) => `<button class="pill-filter ${i === state.comboPresetIdx ? "active" : ""}" data-cp="${i}">${p.name}</button>`
    ).join("");

    $("comboPresetBtns").querySelectorAll(".pill-filter").forEach((b) => {
      b.addEventListener("click", () => {
        state.comboPresetIdx = parseInt(b.dataset.cp, 10);
        renderComboLab();
      });
    });

    const preset = D.COMBO_PRESETS[state.comboPresetIdx];
    const includeHero = $("includeHeroBlockers").checked;
    const dead = includeHero ? [...preset.board, ...preset.hero] : [...preset.board];

    $("comboBoardCards").innerHTML = preset.board.map((c) => cardEl(c, true)).join("");
    $("comboHeroCards").innerHTML = preset.hero.map((c) => cardEl(c, true)).join("");
    $("comboInsight").textContent = preset.insight;

    $("comboTbody").innerHTML = preset.range
      .map((hc) => {
        const { base, rem } = countRemainingCombos(hc, dead);
        const pct = Math.round((100 * rem) / base);
        return `<tr>
          <td><strong>${hc}</strong></td>
          <td>${base}</td>
          <td><strong>${rem}</strong></td>
          <td>-${base - rem}</td>
          <td><span class="combo-bar"><span class="combo-bar-fill" style="width:${pct}%"></span></span> ${pct}%</td>
        </tr>`;
      })
      .join("");
  }

  $("includeHeroBlockers").addEventListener("change", renderComboLab);

  // --- Rapid Math Quiz Generator ---
  function buildMathQuestion() {
    const type = Math.floor(Math.random() * 4);
    if (type === 0) {
      const row = D.POT_ODDS_TABLE[Math.floor(Math.random() * D.POT_ODDS_TABLE.length)];
      const pot = [6, 10, 12, 18, 20][Math.floor(Math.random() * 5)];
      const bet = +(pot * row.betFrac).toFixed(1);
      const ans = `${row.reqEq.toFixed(1)}%`;
      const distractors = D.POT_ODDS_TABLE.filter((r) => r.sizeLabel !== row.sizeLabel)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3)
        .map((r) => `${r.reqEq.toFixed(1)}%`);
      return {
        badge: "POT ODDS",
        q: `Pot is ${pot}bb and villain bets ${bet}bb (${row.sizeLabel}). What minimum equity % do you need to call?`,
        options: [ans, ...distractors].sort(() => Math.random() - 0.5),
        answer: ans,
        explain: `Formula: Call / (Pot + Bet + Call) = ${bet} / (${pot} + ${bet} + ${bet}) = ${row.reqEq.toFixed(1)}% (${row.ratio} pot odds).`,
      };
    }
    if (type === 1) {
      const row = D.DRAWS_TABLE[Math.floor(Math.random() * 6)];
      const ans = `${row.outs} outs (~${row.riverPct.toFixed(0)}%)`;
      const distractors = D.DRAWS_TABLE.slice(0, 6)
        .filter((r) => r.name !== row.name)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3)
        .map((r) => `${r.outs} outs (~${r.riverPct.toFixed(0)}%)`);
      return {
        badge: "RULE OF 2 & 4",
        q: `On the flop you hold a ${row.name} (e.g., ${row.example}). How many outs and roughly what flop-to-river equity?`,
        options: [ans, ...distractors].sort(() => Math.random() - 0.5),
        answer: ans,
        explain: `${row.name} = ${row.outs} outs. Rule of 4: ${row.outs} × 4 ≈ ${row.outs * 4}% (exact: ${row.riverPct.toFixed(1)}%). ${row.note}`,
      };
    }
    if (type === 2) {
      const bank = [
        { q: "The flop is K♠ 8♦ 3♣ (you hold Q♥ J♥). How many combos of Pocket Kings (KK) can villain have?", a: "3 combos", opts: ["3 combos", "6 combos", "4 combos", "1 combo"], exp: "Pocket pairs have 6 base combos. One King on the flop leaves C(3,2) = 3 combos of KK!" },
        { q: "How many total combos of AK (both suited and offsuit) exist preflop?", a: "16 combos (4s + 12o)", opts: ["16 combos (4s + 12o)", "12 combos (4s + 8o)", "8 combos (4s + 4o)", "20 combos (4s + 16o)"], exp: "Every unpaired hand has 4 suited combos + 12 offsuit combos = 16 total combos." },
        { q: "Board is A♠ 9♦ 4♣ and you hold K♠ Q♦. How many combos of Ace-King (AK) can villain have?", a: "9 combos", opts: ["9 combos", "12 combos", "16 combos", "6 combos"], exp: "3 remaining Aces × 3 remaining Kings = 9 combos of AK (down from 16!)." },
        { q: "You hold A♥ Q♣ on K♥ 8♥ 3♥. How many Ace-high nut flush combos can villain have?", a: "0 combos", opts: ["0 combos", "3 combos", "4 combos", "1 combo"], exp: "You hold the A♥! That single blocker eliminates 100% of villain's Ace-high flush combos." },
      ];
      const item = bank[Math.floor(Math.random() * bank.length)];
      return { badge: "COMBOS & BLOCKERS", q: item.q, options: item.opts.sort(() => Math.random() - 0.5), answer: item.a, explain: item.exp };
    }
    // MDF / Bluff FE
    const row = D.POT_ODDS_TABLE[Math.floor(Math.random() * D.POT_ODDS_TABLE.length)];
    const ans = `${row.bluffFE.toFixed(1)}%`;
    const distractors = D.POT_ODDS_TABLE.filter((r) => r.sizeLabel !== row.sizeLabel)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3)
      .map((r) => `${r.bluffFE.toFixed(1)}%`);
    return {
      badge: "BLUFF MATH",
      q: `You fire a pure bluff of ${row.sizeLabel}. How often must villain fold for your bluff to show an immediate profit?`,
      options: [ans, ...distractors].sort(() => Math.random() - 0.5),
      answer: ans,
      explain: `Auto-profit Bluff Fold Equity = Bet / (Pot + Bet) = ${row.bluffFE.toFixed(1)}%. (Villain's MDF to prevent auto-profit is ${row.mdf.toFixed(1)}%.)`,
    };
  }

  function nextMathQuestion() {
    state.mqCurrent = buildMathQuestion();
    state.mqAnswered = false;
    $("mqBadge").textContent = state.mqCurrent.badge;
    $("mqQuestion").textContent = state.mqCurrent.q;
    $("mqFeedback").classList.add("hidden");
    $("mqNext").classList.add("hidden");
    updateMqScoreUI();

    $("mqOptions").innerHTML = state.mqCurrent.options
      .map((opt) => `<button class="quiz-opt-btn" data-opt="${opt}">${opt}</button>`)
      .join("");

    $("mqOptions").querySelectorAll(".quiz-opt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.mqAnswered) return;
        state.mqAnswered = true;
        state.mqTotal++;
        const ok = btn.dataset.opt === state.mqCurrent.answer;
        if (ok) {
          state.mqCorrect++;
          state.mqStreak++;
        } else {
          state.mqStreak = 0;
        }
        saveState();
        updateMqScoreUI();

        $("mqOptions").querySelectorAll(".quiz-opt-btn").forEach((b) => {
          b.disabled = true;
          if (b.dataset.opt === state.mqCurrent.answer) b.classList.add("correct");
          else if (b === btn && !ok) b.classList.add("wrong");
        });

        const fb = $("mqFeedback");
        fb.className = `feedback-box ${ok ? "ok" : "bad"}`;
        fb.innerHTML = `<strong>${ok ? "Nailed it!" : "Not quite."}</strong> ${state.mqCurrent.explain}`;
        $("mqNext").classList.remove("hidden");
      });
    });
  }

  function updateMqScoreUI() {
    $("mqScore").textContent = `${state.mqCorrect} / ${state.mqTotal}`;
    $("mqStreak").textContent = String(state.mqStreak);
  }

  $("mqNext").addEventListener("click", nextMathQuestion);

  // ==================== TAB 3: LIVE 6-MAX SIMULATOR & SCRIPTED TABLE ====================
  const SIM = window.POKER_SIM;
  const SIM_STORAGE_KEY = "abc_poker_sim_hh_v1";
  const simTable = SIM.createTable(state.playerName);
  let simAutoSaveEnabled = false;
  let lastSavedHandId = null;

  // Restore any unsaved sim session HH from localStorage
  try {
    const prevHH = JSON.parse(localStorage.getItem(SIM_STORAGE_KEY) || "[]");
    if (Array.isArray(prevHH)) simTable.historyHH = prevHH;
  } catch {
    /* ignore */
  }

  // Detect optional local auto-save server (tools/start_trainer.py) and run 2-way sync (PC <-> Phone)
  function pullServerHandsAndMerge() {
    if (!simAutoSaveEnabled) return;
    fetch(`/api/load-hands?player=${encodeURIComponent(state.playerName)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d || !d.ok || !Array.isArray(d.hands)) return;
        const existingParsed = STATS.parseHandTexts(simTable.historyHH);
        const seen = new Set(existingParsed.map((h) => h.handId));
        const serverParsed = STATS.parseHandTexts(d.hands);
        let merged = 0;
        for (const h of serverParsed) {
          if (seen.has(h.handId)) continue;
          seen.add(h.handId);
          simTable.historyHH.push(h.rawText);
          merged++;
        }
        if (merged > 0) {
          saveSimHistoryLocal();
        }
        const totalAll = seen.size;
        $("simSavedCount").textContent = String(totalAll);
        const badge = $("simAutoSaveBadge");
        badge.classList.remove("hidden");
        badge.textContent = `2-Way Synced (${totalAll} hands)`;
        renderStatsDashboard();
      })
      .catch(() => {});
  }

  function syncLocalHandsToServer() {
    if (!simAutoSaveEnabled) return;
    if (!simTable.historyHH.length) {
      pullServerHandsAndMerge();
      return;
    }
    fetch("/api/sync-hands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ player: state.playerName, hands: simTable.historyHH }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(() => {
        pullServerHandsAndMerge();
      })
      .catch(() => {});
  }

  if (location.protocol.startsWith("http")) {
    fetch("/api/ping")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.ok) {
          simAutoSaveEnabled = true;
          const badge = $("simAutoSaveBadge");
          badge.classList.remove("hidden");
          badge.textContent = `Syncing with sim_hands/ (${d.disk_hands ?? 0} total)`;
          if (!state.onboarded && d.default_player) {
            maybeShowWelcome(d.default_player);
          }
          syncLocalHandsToServer();
        } else {
          maybeShowWelcome();
        }
      })
      .catch(() => {
        maybeShowWelcome();
      });
  } else {
    maybeShowWelcome();
  }

  function saveSimHistoryLocal() {
    try {
      localStorage.setItem(SIM_STORAGE_KEY, JSON.stringify(simTable.historyHH.slice(-1500)));
    } catch {
      /* ignore quota errors */
    }
  }

  function persistSimHandIfFinished() {
    const hand = simTable.hand;
    if (!hand || !hand.finished || hand.handId === lastSavedHandId) return;
    lastSavedHandId = hand.handId;
    saveSimHistoryLocal();
    if (simAutoSaveEnabled && hand.rawHH) {
      fetch("/api/save-hand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ player: state.playerName, hand_id: hand.handId, raw_hh: hand.rawHH }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && d.ok) {
            $("simAutoSaveBadge").textContent = `Auto-saving to sim_hands/ (${d.total_disk} total)`;
          }
        })
        .catch(() => {
          $("simAutoSaveBadge").textContent = "Server offline - saved in browser";
        });
    }
  }

  $("practiceModeToggle").querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.practiceMode = btn.dataset.pmode;
      $("practiceModeToggle").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      const isLive = state.practiceMode === "live";
      const isReading = state.practiceMode === "reading";
      $("liveSimWorkspace").classList.toggle("hidden", !isLive);
      $("simTopActions").classList.toggle("hidden", !isLive);
      $("handReadingWorkspace").classList.toggle("hidden", !isReading);
      $("scriptedWorkspace").classList.toggle("hidden", state.practiceMode !== "scripted");
      if (isReading) renderHandReading();
    });
  });

  $("simDrillFilters").querySelectorAll(".pill-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      simTable.drillMode = btn.dataset.drill;
      $("simDrillFilters").querySelectorAll(".pill-filter").forEach((b) => b.classList.toggle("active", b === btn));
      simTable.newHand();
      renderLiveSim();
    });
  });

  $("btnSimNextHand").addEventListener("click", () => {
    simTable.newHand();
    renderLiveSim();
  });

  $("btnResetSim").addEventListener("click", () => {
    simTable.historyHH = [];
    simTable.sessionStats = { hands: 0, netBB: 0, optimal: 0, ok: 0, leaks: 0 };
    try {
      localStorage.removeItem(SIM_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    simTable.newHand();
    renderLiveSim();
  });

  function downloadSimHandsTxt() {
    if (!simTable.historyHH.length) {
      alert("Play at least 1 complete hand (or import a .txt file) first.");
      return;
    }
    const content = simTable.historyHH.join("\n\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
    a.href = url;
    a.download = `HH_ABCLab_${state.playerName}_${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  $("btnExportSimHH").addEventListener("click", downloadSimHandsTxt);

  // Space hotkey for Next Hand in Live Sim
  document.addEventListener("keydown", (e) => {
    if (state.tab !== "scenarios" || state.practiceMode !== "live") return;
    if (e.target.tagName === "INPUT") return;
    if (e.key === " " && simTable.hand && simTable.hand.finished) {
      e.preventDefault();
      simTable.newHand();
      renderLiveSim();
    }
  });

  function renderSimSeat(p, hand) {
    const isTurn = !hand.finished && hand.players[hand.actorIdx] === p;
    const isBtn = p.seat === hand.btnSeat;
    const classes = ["sim-seat"];
    if (p.isHero) classes.push("hero-sim-seat");
    if (p.folded) classes.push("is-folded");
    if (isTurn) classes.push("is-turn");
    if (hand.finished && p.wonAmount > 0) classes.push("is-winner");

    let cardsHtml = "";
    if (p.isHero) {
      cardsHtml = `<div class="sim-mini-cards">${p.cards.map((c) => cardEl(c, "sm")).join("")}</div>`;
    } else if (hand.finished && !p.folded && hand.reachedShowdown) {
      cardsHtml = `<div class="sim-mini-cards">${p.cards.map((c) => cardEl(c, "xs")).join("")}</div>`;
    } else if (!p.folded) {
      cardsHtml = `<div class="sim-mini-cards"><span class="card-back"></span><span class="card-back"></span></div>`;
    }

    const betPill = p.streetBet > 0 ? `<div class="sim-bet-chip">Bet ${SIM.fmtBB(p.streetBet)}</div>` : "";
    const statusNote = p.folded ? "Folded" : p.allIn ? "ALL-IN" : p.isHero ? "Hero" : `${p.hud} · ${p.tag}`;

    const el = $(`simSeat${p.seat}`);
    el.className = classes.join(" ");
    el.innerHTML = `
      <div class="sim-seat-head">
        <span class="sim-seat-name">${p.name}</span>
        <span class="sim-seat-badges">
          ${isBtn ? `<span class="btn-dealer" title="Button">D</span>` : ""}
          <span class="sim-pos-tag ${p.isHero ? "hero" : ""}">${p.pos}</span>
        </span>
      </div>
      <div class="sim-seat-sub">
        <span>${statusNote}</span>
        <strong>${SIM.fmtBB(p.stack)}</strong>
      </div>
      ${betPill}
      ${cardsHtml}
    `;
  }

  function renderLiveSim() {
    if (!simTable.hand) simTable.newHand();
    const hand = simTable.hand;
    persistSimHandIfFinished();

    // Session stats
    const st = simTable.sessionStats;
    $("simHandsCount").textContent = String(st.hands);
    $("simSavedCount").textContent = String(simTable.historyHH.length);
    $("simNetBB").textContent = `${st.netBB >= 0 ? "+" : ""}${st.netBB.toFixed(1)} bb`;
    const totalDec = st.optimal + st.ok + st.leaks;
    $("simGradePct").textContent = totalDec ? `${Math.round((100 * (st.optimal + 0.6 * st.ok)) / totalDec)}%` : "-";

    // Seats
    hand.players.forEach((p) => renderSimSeat(p, hand));

    // Board & Pot
    $("simStreetBadge").textContent = hand.finished ? "HAND OVER" : hand.street;
    $("simPotDisplay").textContent = `${SIM.fmtBB(hand.pot)} (${SIM.fmtMoney(hand.pot)})`;
    $("simBoardCards").innerHTML = hand.board.length
      ? hand.board.map((c) => cardEl(c, "sm")).join("")
      : `<span class="muted" style="font-size:0.82rem;">Preflop</span>`;

    // Result Banner
    const resEl = $("simResultBanner");
    if (hand.finished) {
      resEl.classList.remove("hidden");
      resEl.classList.toggle("loss", hand.heroNetBB < 0);
      resEl.textContent = `Hand Complete: Hero ${hand.heroNetBB >= 0 ? "+" : ""}${hand.heroNetBB.toFixed(1)} bb (${SIM.fmtMoney(hand.heroNetBB * SIM.BB)})`;
    } else {
      resEl.classList.add("hidden");
    }

    // Action Controls & Helper Strip
    const hero = hand.players.find((p) => p.isHero);
    const toCall = Math.round(Math.max(0, hand.currentBet - hero.streetBet) * 100) / 100;
    const isHeroTurn = !hand.finished && hand.players[hand.actorIdx] === hero;

    // Live helper strip (hand class / made hand + pot odds)
    const hc = SIM.cardsToHandClass(hero.cards[0], hero.cards[1]);
    let helperLeft = `<strong>${hero.pos}</strong> · Hand: <strong>${hc}</strong>`;
    if (hand.board.length >= 3) {
      const pf = SIM.analyzePostflop(hero.cards, hand.board);
      const drawTxt = pf.drawType !== "none" ? ` + ${pf.drawType.replace("_", " ")} (${pf.outs} outs)` : "";
      helperLeft += ` · <strong>${pf.ev.name}</strong>${drawTxt}`;
    }
    const reqEq = !hand.finished && toCall > 0 ? ((100 * toCall) / (hand.pot + toCall)).toFixed(1) : null;
    const helperRight = hand.finished
      ? `Hand Complete: <strong>${hand.heroNetBB >= 0 ? "+" : ""}${hand.heroNetBB.toFixed(1)} bb</strong>`
      : reqEq
      ? `To Call: <strong>${SIM.fmtBB(toCall)}</strong> (Need <strong>${reqEq}%</strong> equity)`
      : `SPR: <strong>${(hero.stack / Math.max(0.05, hand.pot)).toFixed(1)}</strong>`;
    $("simHelperStrip").innerHTML = `<span>${helperLeft}</span><span>${helperRight}</span>`;

    const btnWrap = $("simActionButtons");
    $("simNextHandWrap").classList.toggle("hidden", !hand.finished);

    if (!isHeroTurn) {
      btnWrap.innerHTML = "";
    } else {
      const btns = [];
      if (toCall > 0) {
        btns.push({ act: "fold", label: "Fold", cls: "btn-ghost" });
        const callPay = Math.min(hero.stack, toCall);
        btns.push({ act: "call", label: `Call ${SIM.fmtBB(callPay)}`, cls: "btn-info" });
      } else {
        btns.push({ act: "check", label: "Check", cls: "btn-ghost" });
      }

      const maxTo = Math.round((hero.streetBet + hero.stack) * 100) / 100;
      const minRaiseTo = Math.round(Math.min(maxTo, hand.currentBet + hand.minRaise) * 100) / 100;

      if (hero.stack > toCall) {
        if (hand.street === "PREFLOP") {
          if (hand.preflopRaises === 0) {
            const iso = (3 + hand.preflopLimps + (hero.pos === "SB" ? 1 : 0)) * SIM.BB;
            const open1 = hand.preflopLimps > 0 ? iso : (hero.pos === "SB" ? 3.0 : 2.5) * SIM.BB;
            btns.push({ act: "raise", to: Math.min(maxTo, Math.max(minRaiseTo, open1)), label: `${hand.preflopLimps > 0 ? "Iso" : "Raise"} ${SIM.fmtBB(open1)}`, cls: "btn-primary" });
            if (hand.preflopLimps === 0) {
              btns.push({ act: "raise", to: Math.min(maxTo, 3.0 * SIM.BB), label: "Raise 3bb", cls: "btn-primary" });
            }
          } else if (hand.preflopRaises === 1) {
            const mult = hero.pos === "SB" || hero.pos === "BB" ? 4.0 : 3.0;
            const sz = Math.min(maxTo, Math.max(minRaiseTo, Math.round(hand.currentBet * mult * 100) / 100));
            btns.push({ act: "raise", to: sz, label: `3-Bet ${SIM.fmtBB(sz)}`, cls: "btn-danger" });
          } else {
            const sz = Math.min(maxTo, Math.max(minRaiseTo, Math.round(hand.currentBet * 2.3 * 100) / 100));
            btns.push({ act: "raise", to: sz, label: `4-Bet ${SIM.fmtBB(sz)}`, cls: "btn-amber" });
          }
        } else {
          // Postflop sizings (deduplicate against All-In when stack < pot)
          if (toCall === 0) {
            const seenAmts = new Set();
            for (const [lbl, frac] of [["Bet 33%", 0.33], ["Bet 66%", 0.66], ["Bet Pot", 1.0]]) {
              const amt = Math.min(hero.stack, Math.max(SIM.BB, Math.round(hand.pot * frac * 100) / 100));
              if (amt >= hero.stack - 0.001 || seenAmts.has(amt)) continue;
              seenAmts.add(amt);
              btns.push({ act: "bet", to: amt, label: `${lbl} (${SIM.fmtBB(amt)})`, cls: "btn-primary" });
            }
          } else {
            const sz = Math.min(maxTo, Math.max(minRaiseTo, Math.round(hand.currentBet * 2.8 * 100) / 100));
            if (sz < maxTo - 0.001) {
              btns.push({ act: "raise", to: sz, label: `Raise ${SIM.fmtBB(sz)}`, cls: "btn-danger" });
            }
          }
        }
        if (maxTo >= minRaiseTo - 0.001) {
          btns.push({ act: toCall === 0 ? "bet" : "raise", to: maxTo, label: `All-In (${SIM.fmtBB(maxTo)})`, cls: "btn-amber" });
        }
      }

      btnWrap.innerHTML = btns
        .map((b, i) => `<button class="btn ${b.cls}" data-sim-btn="${i}">${b.label}</button>`)
        .join("");

      btnWrap.querySelectorAll("button").forEach((el) => {
        el.addEventListener("click", () => {
          const b = btns[parseInt(el.dataset.simBtn, 10)];
          simTable.heroAct(b.act, b.to || 0);
          renderLiveSim();
        });
      });
    }

    // Coach Feed
    if (!hand.coachLogs.length) {
      $("simCoachFeed").innerHTML = `<p class="muted">Make your decision - instant ABC grading and Watchlist leak checks will appear here street by street.</p>`;
    } else {
      const badgeTxt = { optimal: "OPTIMAL", ok: "CLOSE", leak: "LEAK" };
      $("simCoachFeed").innerHTML = [...hand.coachLogs]
        .reverse()
        .map(
          (g) => `<div class="coach-entry ${g.grade}">
            <div class="coach-entry-head">
              <span>${g.street} · ${g.action}</span>
              <span>${badgeTxt[g.grade]}</span>
            </div>
            <div><strong>${g.title}</strong></div>
            <div class="muted" style="margin-top:2px;">${g.detail}</div>
          </div>`
        )
        .join("");
    }

    // Action Log
    $("simActionLog").innerHTML = hand.uiLog
      .slice(-14)
      .map((ln) => `<div>${ln}</div>`)
      .join("");
    $("simActionLog").scrollTop = $("simActionLog").scrollHeight;

    // Live Villain Range Read Panel
    renderVillainReadPanel(hand);
  }

  const VR_LABELS = {
    value: "Value-Heavy",
    polar: "Polar (Val+Bluff)",
    capped: "Capped / Medium",
    wide: "Wide / Splashy",
  };

  function renderVillainReadPanel(hand) {
    const est = SIM.estimateVillainRange(hand);
    const key = est ? `${hand.handId}_${hand.street}_${est.villainName}_${est.shape}` : null;
    if (key !== state.vrGuessKey) {
      state.vrGuessKey = key;
      state.vrLastGuess = null;
    }

    $("vrScoreLabel").textContent = `Reads: ${state.vrCorrect}/${state.vrTotal}`;

    if (!est) {
      $("vrTargetInfo").innerHTML = `<span class="muted">Waiting for an active villain in the pot...</span>`;
      $("vrGuessButtons").classList.add("hidden");
      $("vrRevealBox").classList.add("hidden");
      return;
    }

    $("vrTargetInfo").innerHTML = `<strong>${est.villainName}</strong> (${est.villainPos} · ${est.villainHud} ${est.villainTag}) - guess their range shape right now:`;
    $("vrGuessButtons").classList.remove("hidden");

    const btns = $("vrGuessButtons").querySelectorAll("button");
    btns.forEach((b) => {
      b.disabled = Boolean(state.vrLastGuess);
      b.classList.toggle("active", state.vrLastGuess === b.dataset.vr);
    });

    const box = $("vrRevealBox");
    if (!state.vrLastGuess && !hand.finished) {
      box.classList.add("hidden");
    } else {
      const ok = state.vrLastGuess === est.shape;
      box.className = `vr-reveal-box ${state.vrLastGuess ? (ok ? "good" : "warn") : ""}`;
      const header = state.vrLastGuess
        ? `<strong>${ok ? "Spot On!" : "Close / Adjust:"}</strong> Read is <strong>${VR_LABELS[est.shape]}</strong>`
        : `<strong>Range Read: ${VR_LABELS[est.shape]}</strong>`;
      box.innerHTML = `
        <div>${header} · Width: <strong>${est.rangePct}</strong> · Est. Bluffs: <strong>~${est.bluffPct}%</strong></div>
        <div>${est.summary}</div>
        <div><strong>Likely Holdings:</strong> ${est.holdings}</div>
        <div class="muted"><strong>Plan:</strong> ${est.plan}</div>
      `;
    }
  }

  $("vrGuessButtons").querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const hand = simTable.hand;
      const est = SIM.estimateVillainRange(hand);
      if (!est || state.vrLastGuess) return;
      state.vrLastGuess = btn.dataset.vr;
      state.vrTotal++;
      if (state.vrLastGuess === est.shape) state.vrCorrect++;
      renderVillainReadPanel(hand);
    });
  });

  // ==================== HAND READING LAB (13x13 RANGE FUNNEL) ====================
  function renderHandReading() {
    if (!HR || !HR.LESSONS.length) return;
    const lessons = HR.LESSONS;
    const doneCount = Object.keys(state.hrDone).length;
    $("hrCompleted").textContent = `${doneCount} / ${lessons.length}`;

    let lesson = lessons.find((l) => l.id === state.hrLessonId) || lessons[0];
    state.hrLessonId = lesson.id;
    const stage = lesson.stages[state.hrStageIdx] || lesson.stages[0];

    $("hrLessonList").innerHTML = lessons
      .map((l) => {
        const done = state.hrDone[l.id] ? `<span class="sc-done-dot">★ Done</span>` : "";
        return `<button class="sc-item ${l.id === lesson.id ? "active" : ""}" data-hr="${l.id}">
          <div class="sc-item-top"><span>${l.tag} · ${l.stages.length} street${l.stages.length > 1 ? "s" : ""}</span>${done}</div>
          <div class="sc-item-title">${l.title}</div>
        </button>`;
      })
      .join("");

    $("hrLessonList").querySelectorAll(".sc-item").forEach((b) => {
      b.addEventListener("click", () => {
        state.hrLessonId = b.dataset.hr;
        state.hrStageIdx = 0;
        state.hrAnswered = false;
        renderHandReading();
      });
    });

    $("hrTagBadge").textContent = lesson.tag;
    $("hrVillainLabel").textContent = lesson.villain;
    $("hrTitle").textContent = lesson.title;
    $("hrStagePill").textContent = `${stage.street} (${state.hrStageIdx + 1}/${lesson.stages.length})`;
    $("hrConcept").textContent = lesson.concept;

    $("hrHeroPos").textContent = lesson.heroPos;
    $("hrHeroCards").innerHTML = lesson.heroCards.map((c) => cardEl(c, "sm")).join("");
    $("hrPot").textContent = stage.pot;
    $("hrBoardCards").innerHTML = stage.board.length
      ? stage.board.map((c) => cardEl(c, "sm")).join("")
      : `<span class="muted" style="font-size:0.82rem;">Preflop</span>`;

    const betPill = $("hrBetInfo");
    if (stage.betInfo) {
      betPill.textContent = stage.betInfo;
      betPill.classList.remove("hidden");
    } else {
      betPill.classList.add("hidden");
    }

    $("hrActionText").textContent = stage.actionText;
    $("hrPrompt").textContent = stage.prompt;
    $("hrFeedback").classList.add("hidden");
    $("hrNextBtn").classList.add("hidden");
    $("hrTakeaway").classList.add("hidden");

    $("hrOptions").innerHTML = stage.options
      .map((o) => `<button class="hr-opt-btn" data-hr-opt="${o.id}">${o.label}</button>`)
      .join("");

    // Render 13x13 Funnel Matrix (masked until answered so user thinks first!)
    renderHrMatrix(stage, state.hrAnswered);

    $("hrOptions").querySelectorAll(".hr-opt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.hrAnswered) return;
        state.hrAnswered = true;
        const chosen = stage.options.find((o) => o.id === btn.dataset.hrOpt);
        $("hrOptions").querySelectorAll(".hr-opt-btn").forEach((b) => {
          b.disabled = true;
          const opt = stage.options.find((o) => o.id === b.dataset.hrOpt);
          if (opt.correct) b.classList.add("correct");
          else if (b === btn && !opt.correct) b.classList.add("wrong");
        });

        const fb = $("hrFeedback");
        fb.className = `feedback-box ${chosen.correct ? "ok" : "bad"}`;
        fb.innerHTML = `<strong>${chosen.correct ? "Sharp Range Read!" : "Adjust Your Funnel:"}</strong> ${chosen.fb}`;

        renderHrMatrix(stage, true);
        $("hrTakeaway").textContent = stage.takeaway;
        $("hrTakeaway").classList.remove("hidden");

        const hasNext = state.hrStageIdx < lesson.stages.length - 1;
        if (!hasNext) {
          state.hrDone[lesson.id] = true;
          saveState();
          $("hrCompleted").textContent = `${Object.keys(state.hrDone).length} / ${lessons.length}`;
        }
        $("hrNextBtn").textContent = hasNext ? "Narrow Next Street ->" : "Next Lesson ->";
        $("hrNextBtn").classList.remove("hidden");
      });
    });
  }

  function renderHrMatrix(stage, revealed) {
    const c = stage.combos;
    const tot = Math.max(1, c.total);
    const vPct = Math.round((100 * c.value) / tot);
    const mPct = Math.round((100 * c.medium) / tot);
    const bPct = Math.max(0, 100 - vPct - mPct);

    if (!revealed) {
      $("hrComboMeter").innerHTML = `<span class="muted">Answer the prompt on the left to reveal Villain's narrowed 13x13 range &amp; combo breakdown.</span>`;
      $("hrRatioBar").innerHTML = "";
    } else {
      $("hrComboMeter").innerHTML = `
        <span>Total: <strong>${c.total} combos</strong></span>
        <span style="color:#fda4af;">Value: <strong>${c.value} (${vPct}%)</strong></span>
        <span style="color:#7dd3fc;">Med: <strong>${c.medium} (${mPct}%)</strong></span>
        <span style="color:#fcd34d;">Bluff/Draw: <strong>${c.bluff} (${bPct}%)</strong></span>
      `;
      $("hrRatioBar").innerHTML = `
        <div class="hr-bar-val" style="width:${vPct}%"></div>
        <div class="hr-bar-med" style="width:${mPct}%"></div>
        <div class="hr-bar-blf" style="width:${bPct}%"></div>
      `;
    }

    const cells = [];
    for (let r = 0; r < 13; r++) {
      for (let col = 0; col < 13; col++) {
        const hand = r === col ? D.RANKS[r] + D.RANKS[col] : r < col ? D.RANKS[r] + D.RANKS[col] + "s" : D.RANKS[col] + D.RANKS[r] + "o";
        const cls = ["m-cell"];
        if (!revealed) {
          cls.push("hr-masked");
        } else if (stage.valueSet.has(hand)) {
          cls.push("act-threebet");
        } else if (stage.mediumSet.has(hand)) {
          cls.push("act-call");
        } else if (stage.bluffSet.has(hand)) {
          cls.push("act-fourbet");
        }
        cells.push(`<div class="${cls.join(" ")}">${hand}</div>`);
      }
    }
    $("hrMatrixGrid").innerHTML = cells.join("");
  }

  $("hrNextBtn").addEventListener("click", () => {
    const lessons = HR.LESSONS;
    const lesson = lessons.find((l) => l.id === state.hrLessonId) || lessons[0];
    if (state.hrStageIdx < lesson.stages.length - 1) {
      state.hrStageIdx++;
      state.hrAnswered = false;
      renderHandReading();
    } else {
      const idx = lessons.findIndex((l) => l.id === lesson.id);
      state.hrLessonId = lessons[(idx + 1) % lessons.length].id;
      state.hrStageIdx = 0;
      state.hrAnswered = false;
      renderHandReading();
    }
  });

  // ==================== SCRIPTED SCENARIOS ====================
  function getFilteredScenarios() {
    if (state.scFilter === "All") return D.SCENARIOS;
    return D.SCENARIOS.filter((s) => s.tag === state.scFilter);
  }

  function updateScenarioStats() {
    const total = D.SCENARIOS.length;
    const doneKeys = Object.keys(state.scResults);
    const optimal = doneKeys.filter((k) => state.scResults[k] === "optimal").length;
    $("scCompleted").textContent = `${doneKeys.length} / ${total}`;
    $("scOptimalRate").textContent = doneKeys.length ? `${Math.round((100 * optimal) / doneKeys.length)}%` : "0%";
  }

  function renderScenarioList() {
    const list = getFilteredScenarios();
    if (!list.find((s) => s.id === state.scId) && list.length) {
      state.scId = list[0].id;
      state.scStepIdx = 0;
      state.scStepAnswered = false;
    }

    $("scenarioList").innerHTML = list
      .map((s) => {
        const res = state.scResults[s.id];
        const status = res === "optimal" ? `<span class="sc-done-dot">★ Optimal</span>` : res ? `<span>✓ Done</span>` : "";
        return `<button class="sc-item ${s.id === state.scId ? "active" : ""}" data-sc="${s.id}">
          <div class="sc-item-top"><span>${s.tag} · ${s.format}</span>${status}</div>
          <div class="sc-item-title">${s.title}</div>
        </button>`;
      })
      .join("");

    $("scenarioList").querySelectorAll(".sc-item").forEach((b) => {
      b.addEventListener("click", () => {
        state.scId = b.dataset.sc;
        state.scStepIdx = 0;
        state.scStepAnswered = false;
        renderScenarioList();
        renderScenarioTable();
      });
    });
  }

  function renderScenarioTable() {
    const sc = D.SCENARIOS.find((s) => s.id === state.scId) || D.SCENARIOS[0];
    const step = sc.steps[state.scStepIdx];

    $("scTagBadge").textContent = sc.tag;
    $("scFormatBadge").textContent = sc.format;
    $("scTitle").textContent = sc.title;
    $("scStreetPill").textContent = `${step.street} (${state.scStepIdx + 1}/${sc.steps.length})`;

    $("scVillainPos").textContent = sc.villain.pos;
    $("scVillainHud").textContent = sc.villain.hud;
    $("scVillainStyle").textContent = sc.villain.style || "";

    $("scPot").textContent = step.pot;
    $("scBoard").innerHTML = step.board.length
      ? step.board.map((c) => cardEl(c, true)).join("")
      : `<span class="muted" style="font-size:0.84rem;">Preflop - no board cards yet</span>`;

    $("scHeroPos").textContent = `Hero (${sc.heroPos})`;
    $("scHeroStack").textContent = sc.heroStack;
    $("scHeroCards").innerHTML = sc.heroCards.map((c) => cardEl(c, true)).join("");

    $("scActionLog").textContent = step.actionLog;
    $("scPrompt").textContent = step.prompt;
    $("scFeedback").classList.add("hidden");
    $("scRetryBtn").classList.add("hidden");
    $("scNextBtn").classList.add("hidden");
    state.scStepAnswered = false;

    $("scOptions").innerHTML = step.options
      .map((o) => `<button class="btn btn-ghost" data-opt-id="${o.id}">${o.label}</button>`)
      .join("");

    $("scOptions").querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.scStepAnswered) return;
        state.scStepAnswered = true;
        const chosen = step.options.find((o) => o.id === btn.dataset.optId);
        const clsMap = { optimal: "ok", ok: "warn", leak: "bad" };
        const labelMap = { optimal: "OPTIMAL ABC PLAY", ok: "ACCEPTABLE", leak: "LEAK - REVIEW THIS" };

        $("scOptions").querySelectorAll("button").forEach((b) => {
          b.disabled = true;
          const opt = step.options.find((o) => o.id === b.dataset.optId);
          if (opt.grade === "optimal") b.classList.add("btn-primary");
          else if (b === btn && opt.grade === "leak") b.classList.add("btn-danger");
        });

        const fb = $("scFeedback");
        fb.className = `feedback-box ${clsMap[chosen.grade]}`;
        fb.innerHTML = `<strong>${labelMap[chosen.grade]}:</strong> ${chosen.feedback}`;

        const hasNextStreet = state.scStepIdx < sc.steps.length - 1;
        if (!hasNextStreet) {
          // Record scenario result (only downgrade if not already optimal? Always store latest run)
          state.scResults[sc.id] = chosen.grade;
          saveState();
          updateScenarioStats();
          renderScenarioList();
        }

        $("scRetryBtn").classList.remove("hidden");
        $("scNextBtn").classList.remove("hidden");
        $("scNextBtn").textContent = hasNextStreet ? "Next Street →" : "Next Scenario →";
      });
    });
  }

  $("scRetryBtn").addEventListener("click", () => {
    state.scStepIdx = 0;
    renderScenarioTable();
  });

  $("scNextBtn").addEventListener("click", () => {
    const sc = D.SCENARIOS.find((s) => s.id === state.scId) || D.SCENARIOS[0];
    if (state.scStepIdx < sc.steps.length - 1) {
      state.scStepIdx++;
      renderScenarioTable();
    } else {
      const list = getFilteredScenarios();
      const idx = list.findIndex((s) => s.id === state.scId);
      const next = list[(idx + 1) % list.length];
      state.scId = next.id;
      state.scStepIdx = 0;
      renderScenarioList();
      renderScenarioTable();
    }
  });

  $("scenarioFilters").querySelectorAll(".pill-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.scFilter = btn.dataset.tag;
      $("scenarioFilters").querySelectorAll(".pill-filter").forEach((b) => b.classList.toggle("active", b === btn));
      renderScenarioList();
      renderScenarioTable();
    });
  });

  // ==================== TAB 4: IN-BROWSER STATS & LEAKS DASHBOARD ====================
  function statusClass(val, lo, hi, warnMargin = 4) {
    if (val >= lo && val <= hi) return "good";
    if (val >= lo - warnMargin && val <= hi + warnMargin) return "warn";
    return "bad";
  }

  function renderStatsDashboard() {
    if (!STATS) return;
    const parsed = STATS.parseHandTexts(simTable.historyHH);
    const hasData = parsed.length > 0;
    $("statsEmptyState").classList.toggle("hidden", hasData);
    $("statsDashboard").classList.toggle("hidden", !hasData);
    if (!hasData) return;

    const s = STATS.summarize(parsed);
    $("statsHeadlineGrid").innerHTML = `
      <div class="metric-tile">
        <div class="metric-label">Recorded Hands (${state.playerName})</div>
        <div class="metric-val">${s.hands.toLocaleString()}</div>
        <div class="metric-sub">Stored privately in your browser</div>
      </div>
      <div class="metric-tile ${s.netBB >= 0 ? "accent-green" : ""}">
        <div class="metric-label">Net Profit / Winrate</div>
        <div class="metric-val">${s.netBB >= 0 ? "+" : ""}${s.netBB.toFixed(1)} bb</div>
        <div class="metric-sub">${s.bb100 >= 0 ? "+" : ""}${s.bb100.toFixed(1)} bb/100 ($${s.net.toFixed(2)})</div>
      </div>
      <div class="metric-tile accent-blue">
        <div class="metric-label">Blueline (Showdown)</div>
        <div class="metric-val">${s.sdBB100 >= 0 ? "+" : ""}${s.sdBB100.toFixed(1)}</div>
        <div class="metric-sub">bb/100 at showdown</div>
      </div>
      <div class="metric-tile accent-amber">
        <div class="metric-label">Redline (Non-Showdown)</div>
        <div class="metric-val">${s.nosdBB100 >= 0 ? "+" : ""}${s.nosdBB100.toFixed(1)}</div>
        <div class="metric-sub">bb/100 before showdown</div>
      </div>
    `;

    const chips = [
      { name: "VPIP", val: `${s.vpip.toFixed(1)}%`, target: "Target 21-25%", cls: statusClass(s.vpip, 20, 26, 4) },
      { name: "PFR", val: `${s.pfr.toFixed(1)}%`, target: "Target 17-21%", cls: statusClass(s.pfr, 16, 22, 4) },
      { name: "VPIP-PFR Gap", val: `${s.gap.toFixed(1)} pts`, target: "Target <= 5 pts", cls: s.gap <= 5 ? "good" : s.gap <= 7.5 ? "warn" : "bad" },
      { name: "Limp %", val: `${s.limp.toFixed(1)}%`, target: "Target < 2%", cls: s.limp <= 2 ? "good" : s.limp <= 4 ? "warn" : "bad" },
      { name: "3-Bet %", val: s.threebetOpp ? `${s.threebet.toFixed(1)}%` : "-", target: "Target 7-10%", cls: s.threebetOpp < 5 ? "" : statusClass(s.threebet, 6.5, 11, 4) },
      { name: "Flop C-Bet", val: s.cbetFOpp ? `${s.cbetF.toFixed(1)}%` : "-", target: "Target 58-68%", cls: s.cbetFOpp < 5 ? "" : statusClass(s.cbetF, 56, 70, 8) },
      { name: "WTSD / W$SD", val: s.sawFlop ? `${s.wtsd.toFixed(0)}% / ${s.wssd.toFixed(0)}%` : "-", target: "25-29% / 52-56%", cls: s.sawFlop < 5 ? "" : s.wssd >= 50 ? "good" : "warn" },
      { name: "Postflop AF", val: s.af ? s.af.toFixed(2) : "-", target: "Target 2.3-3.5", cls: !s.af ? "" : statusClass(s.af, 2.1, 3.8, 0.5) },
    ];
    $("statsCoreGrid").innerHTML = chips
      .map(
        (c) => `<div class="stat-chip ${c.cls}">
          <div>
            <div class="stat-chip-name">${c.name}</div>
            <div class="stat-chip-target">${c.target}</div>
          </div>
          <div class="stat-chip-val">${c.val}</div>
        </div>`
      )
      .join("");

    $("statsLeaksList").innerHTML = s.leaks
      .map((l) => `<div class="leak-item ${l.level}">${l.text}</div>`)
      .join("");

    $("statsPosTbody").innerHTML = s.positions
      .map(
        (p) => `<tr>
          <td><strong>${p.pos}</strong></td>
          <td>${p.hands}</td>
          <td><strong>${p.bb100 >= 0 ? "+" : ""}${p.bb100.toFixed(1)}</strong></td>
          <td>${p.netBB >= 0 ? "+" : ""}${p.netBB.toFixed(1)} bb</td>
          <td>${p.vpip.toFixed(1)}%</td>
          <td>${p.pfr.toFixed(1)}%</td>
          <td>${p.rfi !== null ? p.rfi.toFixed(1) + "%" : "-"}</td>
        </tr>`
      )
      .join("");

    $("statsLosersTbody").innerHTML = s.biggestLosers
      .map(
        (h, i) => `<tr data-loser-idx="${i}">
          <td><code>#${h.handId.slice(-6)}</code></td>
          <td><strong>${h.heroPos}</strong></td>
          <td><code>${h.heroCards}</code></td>
          <td><code>${h.board || "(Preflop)"}</code></td>
          <td><strong>${h.netBB >= 0 ? "+" : ""}${h.netBB.toFixed(1)} bb</strong></td>
        </tr>`
      )
      .join("");

    $("statsLosersTbody").querySelectorAll("tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        const h = s.biggestLosers[parseInt(tr.dataset.loserIdx, 10)];
        if (!h) return;
        $("statsHandViewerTitle").textContent = `Hand #${h.handId} (${h.heroPos} [${h.heroCards}] · ${h.netBB >= 0 ? "+" : ""}${h.netBB.toFixed(1)} bb)`;
        $("statsHandViewerPre").textContent = h.rawText;
        $("statsHandViewer").classList.remove("hidden");
      });
    });
  }

  $("btnCloseHandViewer").addEventListener("click", () => {
    $("statsHandViewer").classList.add("hidden");
  });

  $("btnStatsExport").addEventListener("click", downloadSimHandsTxt);

  $("btnStatsClear").addEventListener("click", () => {
    if (!simTable.historyHH.length) return;
    if (!confirm(`Clear all ${simTable.historyHH.length} simulated hands from this browser? (Tip: Save .txt Backup first!)`)) return;
    simTable.historyHH = [];
    simTable.sessionStats = { hands: 0, netBB: 0, optimal: 0, ok: 0, leaks: 0 };
    try {
      localStorage.removeItem(SIM_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    $("statsHandViewer").classList.add("hidden");
    renderLiveSim();
    renderStatsDashboard();
  });

  $("statsImportInput").addEventListener("change", async (e) => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    const chunks = [];
    for (const f of files) {
      try {
        chunks.push(await f.text());
      } catch {
        /* ignore unreadable */
      }
    }
    const existingParsed = STATS.parseHandTexts(simTable.historyHH);
    const seen = new Set(existingParsed.map((h) => h.handId));
    const newlyParsed = STATS.parseHandTexts(chunks);
    let added = 0;
    for (const h of newlyParsed) {
      if (seen.has(h.handId)) continue;
      seen.add(h.handId);
      simTable.historyHH.push(h.rawText);
      added++;
    }
    saveSimHistoryLocal();
    renderLiveSim();
    renderStatsDashboard();
    e.target.value = "";
    alert(`Imported ${added} new hand(s) (${newlyParsed.length - added} duplicates skipped).`);
  });

  // ==================== INIT ====================
  applyPlayerName();
  applyDeckTheme();
  renderRangeStudio();
  renderMathTables();
  updatePotOddsCalc();
  renderComboLab();
  simTable.newHand();
  renderLiveSim();
  renderStatsDashboard();
  updateScenarioStats();
  renderScenarioList();
  renderScenarioTable();
})();
