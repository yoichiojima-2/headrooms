/* Headroom: the page. Reads the month from data.js, draws with field.js. */
(function () {
  "use strict";

  var H = window.Headroom;
  var STORE = "headroom:v1";
  var $ = function (id) { return document.getElementById(id); };

  var COLORS = {
    paper: "var(--paper)",
    well: "var(--well)",
    ink: "var(--ink)",
    muted: "var(--muted)",
    warm: "var(--warm)",
    deep: "var(--deep)",
    bands: ["var(--b1)", "var(--b2)", "var(--b3)", "var(--b4)", "var(--b5)", "var(--b6)"]
  };

  var state = { budget: 12000, budgets: {}, groupBy: "service", live: false, cur: "JPY", liveCur: "", project: "", client: "" };
  var PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
  var CLIENT_ID = /^[0-9]{6,}-[0-9a-z]{8,}\.apps\.googleusercontent\.com$/;
  var SAMPLE_BUDGET = 12000;
  var askedProject = false;
  var month = H.sampleMonth(new Date());
  var summary = null;
  var slot = 10;
  var firstDraw = true;
  var readoutTimer = null;

  var monthName, monthShort, lastShort, symbol, decimals;

  /* Names and money format follow whichever month is on screen. */
  function setMonth(next) {
    month = next;
    monthName = new Date(month.year, month.monthIndex, 1).toLocaleDateString("en-US", { month: "long" });
    monthShort = new Date(month.year, month.monthIndex, 1).toLocaleDateString("en-US", { month: "short" });
    lastShort = new Date(month.year, month.monthIndex - 1, 1).toLocaleDateString("en-US", { month: "short" });
    symbol = "\u00a5";
    decimals = 0;
    try {
      var fmt = new Intl.NumberFormat("en-US", { style: "currency", currency: month.currency, currencyDisplay: "narrowSymbol" });
      fmt.formatToParts(0).forEach(function (p) { if (p.type === "currency") symbol = p.value; });
      decimals = fmt.resolvedOptions().maximumFractionDigits || 0;
    } catch (e) { /* keep the defaults */ }
  }
  setMonth(month);

  /* Currencies with cents show them while the amount is small. */
  function num(n) {
    var places = decimals > 0 && Math.abs(n) < 1000 ? 2 : 0;
    return Number(n).toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places });
  }
  function money(n) { return symbol + num(n); }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* private mode: fine */ }
  }
  function restore(fromHot) {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { saved = null; }
    [saved, fromHot].forEach(function (s) {
      if (!s) return;
      if (typeof s.budget === "number" && s.budget > 0 && s.budget < 1e9) state.budget = s.budget;
      if (s.live === true) state.live = true;
      if (typeof s.cur === "string" && /^[A-Z]{3}$/.test(s.cur)) state.cur = s.cur;
      if (typeof s.liveCur === "string" && /^[A-Z]{3}$/.test(s.liveCur)) state.liveCur = s.liveCur;
      if (typeof s.project === "string" && PROJECT_ID.test(s.project)) state.project = s.project;
      if (typeof s.client === "string" && CLIENT_ID.test(s.client)) state.client = s.client;
      if (s.budgets && typeof s.budgets === "object") {
        Object.keys(s.budgets).forEach(function (cur) {
          var b = s.budgets[cur];
          if (/^[A-Z]{3}$/.test(cur) && typeof b === "number" && b > 0 && b < 1e9) state.budgets[cur] = b;
        });
      }
      if (s.groupBy === "service" || s.groupBy === "project") state.groupBy = s.groupBy;
    });
  }

  /* Append plain text, or text inside a tag, to an element. */
  function put(el, text, tag, cls) {
    var node = tag ? document.createElement(tag) : document.createTextNode(text);
    if (tag) { node.textContent = text; if (cls) node.className = cls; }
    el.appendChild(node);
  }

  /* ---------- hero ---------- */
  function fitFigure() {
    var el = $("figure");
    el.style.fontSize = "";
    var room = el.parentElement.clientWidth;
    var base = parseFloat(getComputedStyle(el).fontSize);
    var wide = el.scrollWidth;
    if (wide > room && wide > 0 && base > 0) el.style.fontSize = Math.floor(base * room / wide) + "px";
  }

  var counting = 0;
  function countUp(target) {
    var el = $("figure-num");
    var mine = ++counting;
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.textContent = num(target);
    fitFigure();
    if (still || !window.requestAnimationFrame) return;
    var t0 = null, span = 1100;
    function step(t) {
      if (mine !== counting) return;
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / span);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = num(target * (0.6 + 0.4 * eased));
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = num(target);
    }
    requestAnimationFrame(step);
  }

  function drawHero() {
    var s = summary;
    $("period").textContent = monthName + " · day " + month.today + " of " + month.daysInMonth;
    $("figure-cur").textContent = symbol;
    if (!firstDraw) { counting++; $("figure-num").textContent = num(s.spent); fitFigure(); }
    $("budget-label").textContent = money(s.budget);
    $("state").setAttribute("data-state", s.state);
    $("state-label").textContent = { calm: "On pace", hot: "Trending over", over: "Over budget" }[s.state];
    $("v-avg").textContent = money(s.recentDaily);
    $("v-safe").textContent = money(s.safeDaily);
    $("pace-note").textContent = "The dotted line is " + money(s.budget / month.daysInMonth) + " a day, the pace that lands exactly on budget.";
  }

  function drawCaption() {
    var s = summary, el = $("caption");
    el.textContent = "";
    if (s.daysLeft === 0) {
      put(el, monthName + " closed at ");
      put(el, money(s.spent), "b");
      put(el, s.headroom >= 0 ? ", " + money(s.headroom) + " under budget." : ", " + money(-s.headroom) + " over budget.");
      return;
    }
    var days = s.daysLeft + (s.daysLeft === 1 ? " day" : " days");
    put(el, "At this pace " + monthName + " closes at ");
    put(el, money(s.forecast), "b");
    var gap = s.budget - s.forecast;
    if (s.state === "over") {
      put(el, ". The budget is already used, with " + days + " to go.");
    } else if (gap >= 0) {
      put(el, ", " + money(gap) + " under budget.");
    } else {
      put(el, ", ");
      put(el, money(-gap) + " over", "b", "warmword");
      put(el, ". The budget runs out around " + monthShort + " " + s.crossing + ".");
    }
  }

  /* ---------- the field ---------- */
  function drawField() {
    var box = $("field-svg");
    var width = Math.max(260, Math.round(box.clientWidth || 350));
    var height = Math.round(Math.min(330, Math.max(260, width * 0.83)));
    var s = summary;
    box.style.minHeight = height + "px";
    /* built only from numbers and escaped labels */
    box.innerHTML = H.field({
      width: width,
      height: height,
      summary: s,
      colors: COLORS,
      labels: {
        amounts: s.groups.map(function (g) { return money(g.total); }),
        leftOf: "Left of " + money(s.budget),
        left: money(Math.max(0, s.headroom)),
        budget: "Budget " + money(s.budget),
        forecast: "Month end " + money(s.forecast),
        forecastOver: "Month end " + money(s.forecast),
        aria: money(s.spent) + " spent of a " + money(s.budget) + " budget. " +
          s.groups.map(function (g) { return g.name + " " + money(g.total); }).join(", ") + "."
      }
    });
  }

  /* ---------- days ---------- */
  function showDay(day) {
    var el = $("readout");
    el.textContent = "";
    put(el, day === month.today ? "Today" : monthShort + " " + day, "b");
    put(el, " · " + money(summary.daily[day - 1] || 0));
    var bars = document.querySelectorAll(".dx-bar");
    for (var i = 0; i < bars.length; i++) {
      bars[i].classList.toggle("on", bars[i].id === "dx-" + day);
    }
  }

  function drawDays() {
    var box = $("days-svg");
    var width = Math.max(260, Math.round(box.clientWidth || 350));
    var result = H.days({
      width: width,
      height: 104,
      month: month,
      summary: summary,
      colors: COLORS,
      aria: "Spend for each day of " + monthName + " so far."
    });
    box.innerHTML = result.svg; /* numbers only */
    slot = result.slot;
    showDay(month.today);
  }

  function wireDays() {
    var box = $("days-svg");
    var down = false;
    function at(e) {
      var px = e.clientX - box.getBoundingClientRect().left;
      var day = Math.max(1, Math.min(month.today, Math.ceil(px / slot)));
      clearTimeout(readoutTimer);
      showDay(day);
    }
    box.addEventListener("pointerdown", function (e) { down = true; at(e); });
    box.addEventListener("pointermove", function (e) { if (e.pointerType === "mouse" || down) at(e); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (name) {
      box.addEventListener(name, function () {
        down = false;
        clearTimeout(readoutTimer);
        readoutTimer = setTimeout(function () { showDay(month.today); }, 1800);
      });
    });
  }

  /* ---------- breakdown ---------- */
  function drawRows() {
    var list = $("rows");
    list.textContent = "";
    summary.groups.forEach(function (g, i) {
      var li = document.createElement("li");
      li.className = "row";

      var chip = document.createElement("span");
      chip.className = "chip";
      chip.style.background = COLORS.bands[i % COLORS.bands.length];
      chip.setAttribute("aria-hidden", "true");

      var mid = document.createElement("div");
      put(mid, g.name, "p", "name");
      var share = Math.round(g.share * 100) + "% of spend";
      var sub = share;
      if (g.change !== null && g.change !== undefined && Math.abs(g.change) >= 0.005) {
        sub = share + " · " + (g.change > 0 ? "up " : "down ") + Math.round(Math.abs(g.change) * 100) + "% on " + lastShort;
      }
      put(mid, sub, "p", "sub");

      li.appendChild(chip);
      li.appendChild(mid);
      put(li, money(g.total), "p", "amt");
      list.appendChild(li);
    });
    $("by-service").setAttribute("aria-pressed", String(state.groupBy === "service"));
    $("by-project").setAttribute("aria-pressed", String(state.groupBy === "project"));
  }

  /* ---------- budget slider: a range that suits the size of the account ---------- */
  function tuneSlider() {
    var spent = 0;
    month.rows.forEach(function (r) { spent += r.cost; });
    var top = Math.max(state.budget * 1.5, spent * 2.5, decimals > 0 ? 20 : 2000);
    var mag = Math.pow(10, Math.floor(Math.log(top) / Math.LN10 + 1e-9));
    var max = Math.ceil(top / mag - 1e-9) * mag;
    var step = max / 40;
    var el = $("budget");
    el.max = String(max);
    el.step = String(step);
    el.min = String(step);
    el.value = String(state.budget);
    $("budget-num").value = String(state.budget);
  }

  /* A round starting budget for an account seen for the first time in a new currency. */
  function roundUp(x) {
    if (!(x > 0)) return decimals > 0 ? 20 : 2000;
    var mag = Math.pow(10, Math.floor(Math.log(x) / Math.LN10 + 1e-9));
    return Math.ceil(x / (mag / 2) - 1e-9) * (mag / 2);
  }

  /* One budget per currency: the sample month is in yen, a real account may not be.
     Call after the month on screen changes. */
  function switchBudget() {
    if (state.cur === month.currency) return;
    state.budgets[state.cur] = state.budget;
    state.cur = month.currency;
    state.budget = state.budgets[state.cur] ||
      (month.sample ? SAMPLE_BUDGET : roundUp(H.summarize(month, "service", 1).forecast * 1.25));
  }

  /* ---------- real spend ---------- */
  var LIVE_COPY = {
    not_set_up: "Real spend isn't set up for this page yet.",
    no_connector: "Real spend can't load in this view of the page.",
    no_dataset: "BigQuery couldn't find the billing export data set in that project. Check the project ID, and that the export is switched on in Google Cloud.",
    no_table: "The data set is there, but the export hasn't written its table yet. Google says the first data can take a few hours.",
    slow: "BigQuery is still working on it. Try again in a moment.",
    unreadable: "BigQuery answered in a form this page couldn't read.",
    signed_out: "Google has signed this page out. Press the button to sign in again.",
    scope: "Google didn't give this page permission to read BigQuery. Sign in again and allow it.",
    api_off: "The BigQuery API is switched off in that project. Enable it in Google Cloud, then try again.",
    no_billing: "That project has no billing account linked, so BigQuery won't run queries in it.",
    denied: "That Google account isn't allowed to read the billing export in this project. Check that you picked the right account, and that it can run BigQuery queries there.",
    busy: "BigQuery is busy just now. Try again in a moment.",
    rejected: "BigQuery didn't accept the request.",
    network: "Google couldn't be reached. Check the connection and try again."
  };
  var SIGN_IN_COPY = {
    library: "Google's sign-in couldn't load. Check the connection or any content blocker, then try again.",
    popup_blocked: "The browser blocked Google's sign-in window. Press the button again, or allow pop-ups for this site.",
    popup_closed: "The Google window closed before sign-in finished. If it showed an error, check the client ID and that this site's address is listed as an authorised origin for it.",
    refused: "Sign-in was cancelled, so nothing was read.",
    unticked: "You're signed in, but the box that lets this page read BigQuery wasn't ticked. Sign in again and tick it.",
    google: "Google didn't complete the sign-in. Try again."
  };
  var CONNECTOR_COPY = {
    needs_reauth: "The BigQuery connection has signed out. Reconnect Google Cloud BigQuery in Claude's settings, then try again.",
    server_not_connected: "Google Cloud BigQuery isn't connected for this account. Connect it in Claude's settings, then try again.",
    selection_required: "More than one BigQuery connection is available. Choose one when Claude asks, then try again.",
    not_in_manifest: "This page isn't allowed to use BigQuery in this view. Allow it when Claude asks, then try again.",
    approval_required: "Reading your spend needs your approval. Tap again and allow it when Claude asks.",
    consent_required: "Reading your spend needs your approval. Tap again and allow it when Claude asks.",
    blocked_by_policy: "BigQuery isn't available to this page for your account.",
    not_granted: "Real spend can't load in this view. Open the page inside Claude, signed in as yourself.",
    capability_disabled: "Real spend can't load in this view. Open the page inside Claude, signed in as yourself.",
    held_export: "Real spend can't load in this view.",
    server_unavailable: "BigQuery didn't answer just now. Try again in a moment.",
    response_too_large: "The answer from BigQuery was too large for this page."
  };

  /* The project that holds the export: typed once in the page, or set in config.js. */
  function projectId() {
    return state.project || (H.config && H.config.projectId) || "";
  }

  /* Inside Claude, real spend comes through the viewer's BigQuery connection.
     Anywhere else (the public site), the viewer signs in to Google instead. */
  function canLive() {
    return !!(window.claude && typeof window.claude.use === "function");
  }

  function setSourceUi() {
    var live = !month.sample;
    var web = !canLive();
    var known = projectId() || (web && state.client);
    var setup = !live && (askedProject || !!known);
    $("project-row").hidden = !setup;
    $("client-row").hidden = !setup || !web;
    $("signout-btn").hidden = !(web && live);
    if (!$("project-id").value && projectId()) $("project-id").value = projectId();
    if (!$("client-id").value && state.client) $("client-id").value = state.client;
    if (H.config.setupUrl) $("setup-link").href = H.config.setupUrl;
    $("source-tag").textContent = live ? "Live" : "Sample data";
    $("source-tag").setAttribute("data-live", String(live));
    $("live-btn").textContent = live ? "Refresh" : web ? "Sign in to Google Cloud" : "Load real spend";
    var foot = $("foot-source");
    if (live) {
      var at = new Date(month.loadedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
      foot.textContent = "Read from your billing export at " + at + ", net of credits. Days follow Google's billing clock (US Pacific), and the newest costs can lag by a day.";
    } else if (web) {
      foot.textContent = "These numbers are made up. Sign in to see your own spend, read from your billing export. Your numbers go from Google to this browser and nowhere else.";
    } else {
      foot.textContent = "These numbers are made up for the preview. Real spend replaces them once a billing export is connected.";
    }
  }

  /* With a token: BigQuery's own API (the public site). Without: the connector in Claude. */
  function loadLive(quiet, token) {
    var btn = $("live-btn"), msg = $("live-msg");
    btn.disabled = true;
    msg.textContent = quiet ? "" : "Reading your billing export\u2026";
    var cfg = { projectId: projectId(), datasetId: H.config.datasetId, server: H.config.server };
    var job = token ? H.live.loadWithToken(cfg, token) : H.live.load(cfg);
    return job.then(function (next) {
      /* An export with no rows yet names no currency. Keep the one last seen
         (or the one on screen), so a saved budget is never replaced by a guess. */
      if (next.currency) state.liveCur = next.currency;
      else next.currency = state.liveCur || state.cur;
      setMonth(next);
      state.live = true;
      switchBudget();
      save();
      tuneSlider();
      draw();
      setSourceUi();
      msg.textContent = next.empty ? "Connected. The export has no costs for this month yet." : "";
    }).catch(function (err) {
      if (err && err.kind === "signed_out") H.google.forget();
      var text = LIVE_COPY[err && err.kind] || CONNECTOR_COPY[err && err.code] || "BigQuery couldn't be read just now. Try again in a moment.";
      msg.textContent = quiet && month.sample ? "Showing sample data. " + text : text;
      setSourceUi();
    }).then(function () { btn.disabled = false; });
  }

  /* The button under the page: load, refresh, or sign in first. */
  function pressLive() {
    var web = !canLive();
    var msg = $("live-msg");
    var typed = $("project-id").value.trim();
    if (typed) {
      if (!PROJECT_ID.test(typed)) {
        msg.textContent = "That doesn't look like a project ID. It is the lowercase ID with hyphens, not the project's display name.";
        return;
      }
      state.project = typed;
      save();
    }
    var client = web ? $("client-id").value.trim() : "";
    if (client) {
      if (!CLIENT_ID.test(client)) {
        msg.textContent = "That doesn't look like an OAuth client ID. It ends in .apps.googleusercontent.com.";
        return;
      }
      state.client = client;
      save();
    }
    if (!projectId() || (web && !state.client)) {
      askedProject = true;
      setSourceUi();
      (projectId() ? $("client-id") : $("project-id")).focus();
      msg.textContent = web
        ? "Enter the project that holds your billing export and the client ID made for this site, then press the button again."
        : "Enter the ID of the project that holds your billing export, then press the button again.";
      if (web) H.google.prepare().catch(function () {});
      return;
    }
    if (!web) { loadLive(false); return; }
    if (!H.google.signedIn()) msg.textContent = "Finish signing in in the Google window.";
    H.google.signIn(state.client, H.config.scope).then(function (token) {
      return loadLive(false, token);
    }, function (err) {
      if (err && err.kind === "replaced") return;
      msg.textContent = SIGN_IN_COPY[err && err.kind] || SIGN_IN_COPY.google;
    });
  }

  function signOut() {
    H.google.signOut();
    state.live = false;
    setMonth(H.sampleMonth(new Date()));
    switchBudget();
    save();
    tuneSlider();
    draw();
    setSourceUi();
    $("live-msg").textContent = "Signed out. Back on sample data.";
  }

  /* On opening: pick real spend back up where that is possible without a press. */
  function resume() {
    setSourceUi();
    if (canLive()) {
      if (state.live && month.sample) loadLive(true);
      return;
    }
    if (state.client) H.google.prepare().catch(function () {});
    if (state.live && month.sample && !$("live-msg").textContent) {
      $("live-msg").textContent = "Showing sample data. Sign in to load your spend again.";
    }
  }

  /* ---------- everything ---------- */
  function draw() {
    summary = H.summarize(month, state.groupBy, state.budget);
    drawHero();
    drawField();
    drawCaption();
    drawDays();
    drawRows();
  }

  function start(fromHot) {
    restore(fromHot);
    switchBudget();
    tuneSlider();
    setSourceUi();
    $("field").classList.add("first");
    draw();
    countUp(summary.spent);
    firstDraw = false;
    setTimeout(function () { $("field").classList.remove("first"); }, 1900);

    $("budget-btn").addEventListener("click", function () {
      var panel = $("budget-panel");
      var open = panel.hidden;
      panel.hidden = !open;
      this.setAttribute("aria-expanded", String(open));
      if (open) $("budget").focus();
    });
    $("budget").addEventListener("input", function () {
      state.budget = Number(this.value);
      $("budget-num").value = this.value;
      draw();
      save();
    });
    $("budget-num").addEventListener("change", function () {
      var v = Number(this.value);
      if (!(v > 0) || v >= 1e9) { this.value = String(state.budget); return; }
      state.budget = v;
      tuneSlider();
      draw();
      save();
    });
    $("by-service").addEventListener("click", function () { state.groupBy = "service"; draw(); save(); });
    $("by-project").addEventListener("click", function () { state.groupBy = "project"; draw(); save(); });
    wireDays();
    $("live-btn").addEventListener("click", pressLive);
    $("signout-btn").addEventListener("click", signOut);
    $("client-id").addEventListener("input", function () {
      if (!canLive() && CLIENT_ID.test(this.value.trim())) H.google.prepare().catch(function () {});
    });
    /* The Claude runtime can arrive a moment after this script, so real spend
       is picked up after a beat, once it is clear which way in applies. */
    if (canLive()) resume();
    else { setTimeout(resume, 1500); setTimeout(setSourceUi, 6000); }

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { drawField(); drawDays(); fitFigure(); }, 120);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitFigure);

    if (window.claude && window.claude.hot && window.claude.hot.snapshot) {
      window.claude.hot.snapshot(function () { return state; });
    }
  }

  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start);
  else start((window.claude && window.claude.hot && window.claude.hot.data) || {});
})();
