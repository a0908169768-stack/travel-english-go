/* Travel English GO — mobile UI. */
(function () {
  "use strict";

  var E = window.TEG_ENGINE;
  var KEY = "teg-progress-v1";
  var VERSION = "1.0.0";
  var POS_ZH = { n: "名詞", v: "動詞", adj: "形容詞", adv: "副詞", prep: "介系詞", phr: "片語", excl: "感嘆詞", conj: "連接詞" };
  var TOPIC_ZH = {
    airport: "機場與證件",
    flight: "航班與機艙",
    hotel: "飯店",
    food: "餐廳與食物",
    cafe: "咖啡與飲料",
    shop: "購物",
    money: "金錢與付款",
    transport: "交通",
    direction: "方向",
    sight: "觀光",
    emergency: "緊急",
    health: "健康",
    connect: "通訊與網路",
    people: "人與閒聊",
    time: "時間與天氣",
    core: "核心動詞與形容詞"
  };
  var MODE_ZH = { listening: "聽力", talk: "對話", speaking: "口說" };
  var SHADOW = [
    "先看一遍，不暫停，只抓他們在做什麼。",
    "打開英文字幕，圈出你聽得懂的句子。",
    "暫停，逐句跟讀。音量跟影片差不多，嘴巴要動。",
    "關掉字幕再跟一次。跟不上就回到上一步。",
    "用今天情境的一句英文自己說出來，到口說練習評分。"
  ];
  var ROOTS = { home: 1, scenarios: 1, practice: 1, cards: 1, more: 1 };

  var state = null;
  var session = null;
  var bag = {};
  var recog = null;
  var deferredPrompt = null;
  var toastTimer = null;
  var notifyTimer = null;
  var ui = { key: "", scroll: {}, qSc: "", qWord: "", qPat: "", resetArmed: false, topic: "all" };

  var SCENARIOS = window.TEG_SCENARIOS || [];
  var VOCAB = window.TEG_VOCAB || [];
  var PATTERNS = window.TEG_PATTERNS || [];
  var VIDEOS = window.TEG_VIDEOS || [];
  var BY_ID = {};
  var BY_SC = {};
  var ITEMS = [];

  function bootData() {
    SCENARIOS.forEach(function (sc) {
      BY_SC[sc.id] = sc;
      sc.items.forEach(function (it) {
        it.scenarioId = sc.id;
        BY_ID[it.id] = it;
        ITEMS.push(it);
      });
    });
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function svg(inner) {
    return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
  }

  var ICON = {
    home: svg('<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"/>'),
    map: svg('<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.2"/>'),
    practice: svg('<path d="M12 14a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v4a3 3 0 0 0 3 3z"/><path d="M7 11a5 5 0 0 0 10 0M12 16v3"/>'),
    cards: svg('<rect x="4" y="6" width="12" height="14" rx="2"/><path d="M8 4h10a2 2 0 0 1 2 2v12"/>'),
    more: svg('<circle cx="6" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.3" fill="currentColor" stroke="none"/>'),
    back: svg('<path d="M15 5 8 12l7 7"/>'),
    sun: svg('<circle cx="12" cy="12" r="3.5"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>'),
    moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>'),
    speaker: svg('<path d="M4 10h3l4-3v10l-4-3H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/>')
  };

  var LOGO = '<svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><path fill="#fff" d="M3 18.5 29 6l-12 22-3.2-9.5z"/></svg>';

  function today() { return E.todayStr(); }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      state = E.ensureToday(E.normalizeState(raw ? JSON.parse(raw) : null), today());
    } catch (err) {
      state = E.ensureToday(E.defaultState(), today());
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      toast("無法儲存，瀏覽器空間可能不夠");
    }
  }

  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el || !msg) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 1700);
  }

  function resolvedDark() {
    if (state.settings.theme === "dark") return true;
    if (state.settings.theme === "light") return false;
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function applyTheme() {
    var theme = state.settings.theme || "system";
    document.documentElement.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", resolvedDark() ? "#12171c" : "#efe6d4");
  }

  function parseRoute() {
    var raw = (location.hash || "#/home").replace(/^#/, "");
    var parts = raw.split("?")[0].split("/").filter(Boolean);
    return { name: parts[0] || "home", id: parts[1] || "", extra: parts[2] || "", parts: parts };
  }

  function go(path) {
    var next = path.charAt(0) === "/" ? path : "/" + path;
    if (location.hash === "#" + next) render();
    else location.hash = next;
  }

  function back() {
    var name = parseRoute().name;
    var map = {
      s: "/scenarios",
      listen: "/practice",
      talk: "/practice",
      speak: "/practice",
      words: "/cards",
      wrong: "/more",
      patterns: "/more",
      videos: "/more",
      plan: "/more",
      settings: "/more"
    };
    go(map[name] || "/home");
  }

  function tabOf(name) {
    if (name === "home") return "home";
    if (name === "scenarios" || name === "s") return "scenarios";
    if (name === "practice" || name === "listen" || name === "talk" || name === "speak") return "practice";
    if (name === "cards" || name === "words") return "cards";
    return "more";
  }

  function levelOk(level) {
    var f = state.settings.level;
    return f === "all" || f === level;
  }

  function scenarioById(id) { return BY_SC[id] || null; }

  function visibleItems(sc) {
    return sc.items.filter(function (it) { return levelOk(it.level); });
  }

  function visibleScenarios() {
    return SCENARIOS.filter(function (sc) { return visibleItems(sc).length; });
  }

  function poolFor(key) {
    if (!key || key === "mix") return ITEMS.filter(function (it) { return levelOk(it.level); });
    var sc = scenarioById(key);
    return sc ? visibleItems(sc) : [];
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function hashDay(list) {
    var s = today();
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
    return list.length ? list[h % list.length] : null;
  }

  function lv(level) {
    var inter = level === "intermediate";
    return '<span class="lv' + (inter ? " intermediate" : "") + '">' + (inter ? "進階" : "入門") + "</span>";
  }

  function bar(p) {
    var n = Math.max(0, Math.min(100, Math.round(p)));
    return '<div class="bar" aria-hidden="true"><i style="width:' + n + '%"></i></div>';
  }

  function accOf(id) { return E.accuracy(state.scenarioStats[id]); }

  function putSession(next) {
    if (session && session.kind) bag[session.kind] = session;
    session = next;
    if (next && next.kind) bag[next.kind] = next;
  }

  function activate(kind) {
    if (session && session.kind) bag[session.kind] = session;
    session = bag[kind] || null;
    return session;
  }

  function stopAudio() {
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (err) { /* ignore */ }
    if (recog) {
      try { recog.onend = null; recog.abort(); } catch (err2) { /* ignore */ }
      recog = null;
    }
    if (session) session.recording = false;
  }

  function canSpeak() { return !!(window.speechSynthesis && window.SpeechSynthesisUtterance); }
  function canRecog() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }

  function pickVoice(voices) {
    var uri = state.settings.voiceURI;
    if (uri) {
      for (var i = 0; i < voices.length; i++) if (voices[i].voiceURI === uri) return voices[i];
    }
    var accent = String(state.settings.accent || "en-US").toLowerCase();
    var exact = voices.filter(function (v) {
      return String(v.lang || "").toLowerCase().replace("_", "-").indexOf(accent) === 0;
    });
    if (exact.length) return exact[0];
    for (var j = 0; j < voices.length; j++) if (/^en/i.test(voices[j].lang || "")) return voices[j];
    return null;
  }

  function speak(text) {
    if (!text || !canSpeak()) return;
    try {
      var u = new SpeechSynthesisUtterance(text);
      u.lang = state.settings.accent;
      u.rate = E.clampRate(state.settings.rate);
      var voices = speechSynthesis.getVoices() || [];
      var voice = pickVoice(voices);
      if (voice) u.voice = voice;
      speechSynthesis.cancel();
      setTimeout(function () {
        try { speechSynthesis.resume(); speechSynthesis.speak(u); } catch (err) { /* ignore */ }
      }, 30);
    } catch (err2) { /* ignore */ }
  }

  function studied() { return E.markStudied(state, today()); }

  function maybeBonus() {
    var snap = E.taskSnapshot(state);
    if (snap.allDone && !state.daily.goalBonus) {
      state.daily.goalBonus = true;
      state.xp += 30;
      toast("今日三項都完成 +30 XP");
    }
  }

  function recordAnswer(scenarioId, correct) {
    var st = state.scenarioStats[scenarioId] || { correct: 0, attempts: 0 };
    st.attempts += 1;
    if (correct) st.correct += 1;
    state.scenarioStats[scenarioId] = st;
    state.daily.answers += 1;
    state.daily.attempts += 1;
    if (correct) state.daily.correct += 1;
    studied();
    maybeBonus();
  }

  function addWrong(item, mode) {
    state.wrongBook = state.wrongBook.filter(function (w) {
      return !(w.itemId === item.id && w.mode === mode);
    });
    state.wrongBook.unshift({ itemId: item.id, scenarioId: item.scenarioId, mode: mode, at: Date.now() });
    if (state.wrongBook.length > 200) state.wrongBook.length = 200;
  }

  function clearWrong(itemId) {
    state.wrongBook = state.wrongBook.filter(function (w) { return w.itemId !== itemId; });
  }

  function headerHtml(route) {
    var dark = resolvedDark();
    var themeBtn = '<button type="button" class="icon-btn" data-act="theme-quick" aria-label="' + (dark ? "切換淺色" : "切換深色") + '">' + (dark ? ICON.sun : ICON.moon) + "</button>";
    if (ROOTS[route.name]) {
      if (route.name === "home") {
        return '<div class="brand"><span class="brand-mark">' + LOGO + '</span><div class="brand-name">Travel English GO<small>TRAVEL ENGLISH</small></div></div><div class="spacer"></div><span class="streak-pill">' + streakText() + "</span>" + themeBtn;
      }
      var titles = { scenarios: "情境學習", practice: "練習", cards: "單字卡", more: "更多" };
      return "<div class=\"top-title\">" + titles[route.name] + "</div><div class=\"spacer\"></div>" + themeBtn;
    }
    var title = subTitle(route);
    return '<button type="button" class="back-btn" data-act="back" aria-label="返回">' + ICON.back + "返回</button><div class=\"top-title\">" + esc(title) + "</div><div class=\"spacer\"></div>" + themeBtn;
  }

  function subTitle(route) {
    if (route.name === "s") {
      var sc = scenarioById(route.id);
      return sc ? sc.title : "情境";
    }
    var map = {
      listen: "聽力測驗",
      talk: "情境對話",
      speak: "口說練習",
      words: "單字表",
      wrong: "錯題本",
      patterns: "句型手冊",
      videos: "影集學習",
      plan: "學習計畫",
      settings: "設定"
    };
    return map[route.name] || "Travel English GO";
  }

  function streakText() {
    var n = E.streak(state.studiedDates, today());
    return n ? "連續 " + n + " 天" : "今天開始";
  }

  function tabHtml(route) {
    var cur = tabOf(route.name);
    var tabs = [
      ["home", "/home", "今日", ICON.home],
      ["scenarios", "/scenarios", "情境", ICON.map],
      ["practice", "/practice", "練習", ICON.practice],
      ["cards", "/cards", "單字", ICON.cards],
      ["more", "/more", "更多", ICON.more]
    ];
    return tabs.map(function (t) {
      var on = t[0] === cur;
      return '<button type="button" class="tab" data-go="' + t[1] + '" aria-current="' + (on ? "page" : "false") + '">' + t[3] + "<span>" + t[2] + "</span></button>";
    }).join("");
  }

  function levelChips() {
    var cur = state.settings.level;
    return '<div class="chips" role="group" aria-label="程度">' +
      [["all", "全部"], ["beginner", "入門"], ["intermediate", "進階"]].map(function (o) {
        return '<button type="button" class="chip' + (cur === o[0] ? " on" : "") + '" data-act="level" data-level="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + "</button>";
      }).join("") + "</div>";
  }

  function zhSwitch() {
    return '<label class="switch"><span>顯示中文</span><input type="checkbox" data-act="show-zh" ' + (state.settings.showZh ? "checked" : "") + "></label>";
  }

  function greeting() {
    var h = new Date().getHours();
    if (h < 5) return "夜深了";
    if (h < 11) return "早安";
    if (h < 17) return "午安";
    return "晚安";
  }

  function dateLabel() {
    try {
      return new Intl.DateTimeFormat("zh-TW", { month: "long", day: "numeric", weekday: "short" }).format(new Date());
    } catch (err) {
      return today();
    }
  }

  function suggested() {
    var plan = E.buildPlan(visibleScenarios(), state.plan, today());
    if (plan.status === "ok" && plan.today && plan.today.length) return plan.today[0];
    var priority = SCENARIOS.filter(function (sc) { return E.PRIORITY[sc.id] && visibleItems(sc).length; });
    var list = priority.length ? priority : visibleScenarios();
    if (!list.length) return SCENARIOS[0];
    var n = Number(today().slice(-2));
    return list[n % list.length];
  }

  function viewHome() {
    var snap = E.taskSnapshot(state);
    var gAcc = E.globalAccuracy(state);
    var rk = E.rank(state.xp);
    var sc = suggested();
    var word = hashDay(VOCAB.filter(function (w) { return levelOk(w.level); }));
    var pat = hashDay(PATTERNS.filter(function (p) { return levelOk(p.level); }));
    var goal = state.settings.dailyGoal;
    var cardGoal = state.settings.cardGoal;
    var ansP = Math.min(100, (state.daily.answers / goal) * 100);
    var cardP = Math.min(100, (state.daily.cards / cardGoal) * 100);
    var html = "";
    if (!state.settings.introDone) {
      html += '<section class="banner"><strong>先看這三步</strong><p>選一個情境聽懂句子，再用聽力、對話、口說練今天的題，最後用單字卡記住。進度只在這台裝置，記得到設定匯出備份。</p><button type="button" class="btn btn-sm" data-act="dismiss-intro">知道了</button></section>';
    }
    if (isIOS() && !isStandalone()) {
      html += '<section class="banner">iPhone 想離線用：點 Safari 的分享鈕，選「加入主畫面」。</section>';
    }
    html += '<section class="hero"><p class="eyebrow">' + esc(dateLabel()) + " · " + esc(rk.name) + "</p><h1>" + greeting() + "，把英文說出口。</h1><p class=\"lede\">" + (sc ? "今天先練「" + esc(sc.title) + "」。聽得懂，還要說得出來。" : "從一個旅行情境開始。") + "</p></section>";
    html += '<div class="grid-3">' +
      stat(String(E.streak(state.studiedDates, today())), "連續天數") +
      stat(String(state.xp), "XP") +
      stat(gAcc == null ? "—" : gAcc + "%", "正確率") +
      "</div>";
    html += '<section class="section card"><div class="row between"><h2>今日任務</h2><span class="muted">' + snap.doneCount + "/3</span></div>" +
      taskRow(snap.answersDone, "完成練習 " + state.daily.answers + "/" + goal, ansP) +
      taskRow(snap.cardsDone, "複習單字卡 " + state.daily.cards + "/" + cardGoal, cardP) +
      taskRow(snap.shadowAll, "影集跟讀 " + snap.shadowDone + "/5", snap.shadowDone * 20) +
      "</section>";
    if (sc) {
      html += '<section class="section"><div class="section-h"><h2>今天就練這個</h2></div>' + scenarioButton(sc) +
        '<div class="btn-row" style="margin-top:8px"><button type="button" class="btn btn-primary" data-act="open-sc" data-id="' + esc(sc.id) + '">進入情境</button><button type="button" class="btn btn-soft" data-act="start-listen" data-key="' + esc(sc.id) + '">聽力</button></div>' +
        '<div class="btn-row" style="margin-top:8px"><button type="button" class="btn btn-ghost" data-act="start-talk" data-key="' + esc(sc.id) + '">情境對話</button><button type="button" class="btn btn-ghost" data-act="start-speak" data-key="' + esc(sc.id) + '">口說</button></div></section>';
    }
    if (state.lastScenarioId && scenarioById(state.lastScenarioId) && (!sc || state.lastScenarioId !== sc.id)) {
      var last = scenarioById(state.lastScenarioId);
      html += '<section class="section"><div class="section-h"><h2>接著上次</h2></div>' + scenarioButton(last) + "</section>";
    }
    html += '<section class="section grid-2">';
    if (word) {
      html += '<article class="card"><p class="faint">今日單字</p><p class="en" lang="en">' + esc(word.word) + '</p><p>' + esc(word.zh) + '</p><button type="button" class="btn btn-sm btn-soft" data-act="say" data-text="' + esc(word.word) + '">聽發音</button></article>';
    }
    if (pat) {
      html += '<article class="card"><p class="faint">今日句型</p><p class="en" lang="en">' + esc(pat.pattern) + '</p><p>' + esc(pat.zh) + "</p></article>";
    }
    html += "</section>";
    var days = state.plan.depart ? E.diffDays(today(), state.plan.depart) : null;
    html += '<section class="card"><div class="row between"><h2>學習計畫</h2><button type="button" class="btn btn-sm btn-ghost" data-go="/plan">調整</button></div><p class="muted" style="margin-top:6px">' +
      (days == null ? "選一個出發日，會幫你把情境排進每天。" : days < 0 ? "出發日已過。可以改期，或繼續複習。" : days === 0 ? "就是今天出發。先把緊急、問路、點餐過一遍。" : "距離出發還有 " + days + " 天。") +
      "</p></section>";
    return html;
  }

  function stat(n, label) {
    return '<article class="stat"><b>' + esc(n) + "</b><span>" + esc(label) + "</span></article>";
  }

  function taskRow(done, label, p) {
    return '<div class="task' + (done ? " done" : "") + '"><span class="check">' + (done ? "✓" : "") + "</span><div><div>" + esc(label) + "</div>" + bar(p) + "</div><span></span></div>";
  }

  function scenarioButton(sc) {
    var items = visibleItems(sc);
    var acc = accOf(sc.id);
    var heard = state.scenarioStats[sc.id] && state.scenarioStats[sc.id].attempts ? Math.min(100, Math.round(100 * state.scenarioStats[sc.id].attempts / sc.items.length)) : 0;
    return '<button type="button" class="sc-row" data-act="open-sc" data-id="' + esc(sc.id) + '"><span class="sc-ico">' + esc(sc.icon) + '</span><span><strong>' + esc(sc.title) + "</strong><small>" + esc(sc.titleEn) + " · " + items.length + " 句</small>" + bar(heard) + "</span>" + (acc == null ? '<span class="faint">新</span>' : '<span class="acc">' + acc + "%</span>") + "</button>";
  }

  function viewScenarios() {
    var html = "<h1>旅行會遇到的場面</h1><p class=\"lede\">先聽對方怎麼說，再練你要回的那一句。點進去可以遮住中文。</p>" + levelChips();
    html += '<input class="search" data-act="q-sc" placeholder="搜尋情境或句子" value="' + esc(ui.qSc) + '" aria-label="搜尋情境">';
    html += '<div id="sc-list" class="stack" style="margin-top:10px">' + scenarioListHtml() + "</div>";
    return html;
  }

  function scenarioListHtml() {
    var q = ui.qSc.trim();
    var list = visibleScenarios().filter(function (sc) {
      if (!q) return true;
      var blob = (sc.title + " " + sc.titleEn + " " + sc.blurb).toLowerCase();
      if (blob.indexOf(q.toLowerCase()) >= 0 || sc.title.indexOf(q) >= 0) return true;
      return sc.items.some(function (it) {
        return it.you.toLowerCase().indexOf(q.toLowerCase()) >= 0 || it.youZh.indexOf(q) >= 0 || it.otherZh.indexOf(q) >= 0;
      });
    });
    if (!list.length) return '<div class="empty"><strong>找不到</strong>換個關鍵字，或把程度上方改成全部。</div>';
    return list.map(scenarioButton).join("");
  }

  function viewScenario(route) {
    var sc = scenarioById(route.id);
    if (!sc) return '<div class="empty"><strong>找不到這個情境</strong><button type="button" class="btn" data-go="/scenarios">回情境列表</button></div>';
    var items = visibleItems(sc);
    var show = state.settings.showZh;
    var html = '<div class="row" style="margin-bottom:10px"><span class="sc-ico lg">' + esc(sc.icon) + '</span><div><h1>' + esc(sc.title) + '</h1><p class="en" lang="en">' + esc(sc.titleEn) + '</p><p class="faint">' + esc(sc.role) + " · " + items.length + " 句</p></div></div>";
    html += "<p>" + esc(sc.intro) + "</p>";
    if (sc.tips && sc.tips.length) {
      html += "<ul class=\"tips\">" + sc.tips.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>";
    }
    html += levelChips() + zhSwitch();
    html += '<div class="btn-row" style="margin:10px 0"><button type="button" class="btn btn-primary" data-act="start-listen" data-key="' + esc(sc.id) + '">聽力</button><button type="button" class="btn btn-soft" data-act="start-talk" data-key="' + esc(sc.id) + '">對話</button><button type="button" class="btn btn-ghost" data-act="start-speak" data-key="' + esc(sc.id) + '">口說</button></div>';
    html += items.map(function (it) {
      return '<article class="card line-card"><div class="who">你可以這樣說 ' + lv(it.level) + '</div><p class="en" lang="en">' + esc(it.you) + "</p>" +
        (show ? '<p class="zh">' + esc(it.youZh) + "</p>" : "") +
        '<div class="line-actions"><button type="button" class="btn btn-sm btn-soft" data-act="say-id" data-id="' + esc(it.id) + '" data-part="you">' + ICON.speaker + "聽這句</button><button type=\"button\" class=\"btn btn-sm btn-ghost\" data-act=\"practice-item\" data-id=\"" + esc(it.id) + "\">練口說</button></div>" +
        '<div class="who" style="margin-top:12px">對方可能說</div><p class="en" lang="en">' + esc(it.other) + "</p>" +
        (show ? '<p class="zh">' + esc(it.otherZh) + "</p>" : "") +
        '<div class="line-actions"><button type="button" class="btn btn-sm btn-ghost" data-act="say-id" data-id="' + esc(it.id) + '" data-part="other">' + ICON.speaker + "聽對方</button></div></article>";
    }).join("");
    if (!items.length) html += '<div class="empty"><strong>這個程度沒有句子</strong>把程度改成全部。</div>';
    return html;
  }

  function viewPractice() {
    return "<h1>三種練法</h1><p class=\"lede\">聽力練懂，對話練反應，口說練說出口。每輪預設 " + state.settings.sessionSize + " 題，可在設定改。</p>" + levelChips() +
      '<article class="card"><h2>聽力測驗</h2><p class="muted">聽一句英文，選出意思。先不要看文字。</p><div class="btn-row" style="margin-top:10px"><button type="button" class="btn btn-primary" data-act="start-listen" data-key="mix">混合開始</button></div></article>' +
      '<article class="card"><h2>情境對話</h2><p class="muted">對方先開口。你選一句回應，或直接說。</p><div class="btn-row" style="margin-top:10px"><button type="button" class="btn btn-primary" data-act="start-talk" data-key="mix">混合開始</button></div></article>' +
      '<article class="card"><h2>口說練習</h2><p class="muted">看中文，說出英文。沒有語音辨識就打字，一樣計分。</p><div class="btn-row" style="margin-top:10px"><button type="button" class="btn btn-primary" data-act="start-speak" data-key="mix">混合開始</button></div></article>' +
      '<div class="section-h"><h2>或選一個情境</h2></div><div class="stack">' + visibleScenarios().map(function (sc) {
        return '<div class="card"><div class="row"><span class="sc-ico">' + esc(sc.icon) + '</span><div><strong>' + esc(sc.title) + '</strong><div class="faint">' + esc(sc.titleEn) + '</div></div></div><div class="btn-row" style="margin-top:8px"><button type="button" class="btn btn-sm btn-soft" data-act="start-listen" data-key="' + esc(sc.id) + '">聽力</button><button type="button" class="btn btn-sm btn-ghost" data-act="start-talk" data-key="' + esc(sc.id) + '">對話</button><button type="button" class="btn btn-sm btn-ghost" data-act="start-speak" data-key="' + esc(sc.id) + '">口說</button></div></div>';
      }).join("") + "</div>";
  }

  function progressHead(index, total) {
    var p = total ? (index / total) * 100 : 0;
    return '<p class="faint">第 ' + (index + 1) + " / " + total + " 題</p>" + bar(p);
  }

  function prepareListen() {
    var item = session.queue[session.index];
    var useYou = Math.random() < 0.55;
    var spoken = useYou ? item.you : item.other;
    var meaning = useYou ? item.youZh : item.otherZh;
    var seen = {};
    seen[meaning] = 1;
    var wrongs = [];
    var same = ITEMS.filter(function (c) { return c.scenarioId === item.scenarioId; });
    same.concat(shuffle(ITEMS)).some(function (c) {
      [c.youZh, c.otherZh].some(function (text) {
        if (!seen[text]) { seen[text] = 1; wrongs.push(text); }
        return wrongs.length >= 3;
      });
      return wrongs.length >= 3;
    });
    session.line = { spoken: spoken, meaning: meaning, item: item };
    session.options = shuffle([meaning].concat(wrongs));
    session.pick = null;
  }

  function startListen(key) {
    var pool = poolFor(key);
    if (!pool.length) { toast("這個範圍沒有題目"); return false; }
    putSession({
      kind: "listen",
      key: key || "mix",
      queue: shuffle(pool).slice(0, state.settings.sessionSize),
      index: 0,
      phase: "ask",
      correctCount: 0,
      answered: 0
    });
    prepareListen();
    return true;
  }

  function viewListen() {
    activate("listen");
    if (!session || session.kind !== "listen") {
      return "<h1>聽力測驗</h1><p class=\"lede\">回到練習頁選混合或單一情境。聽完再選，不要急。</p><button type=\"button\" class=\"btn btn-primary\" data-act=\"start-listen\" data-key=\"mix\">開始混合聽力</button>";
    }
    if (session.phase === "done") return doneCard("聽力", session, "start-listen");
    var item = session.line.item;
    var sc = scenarioById(item.scenarioId);
    var html = progressHead(session.index, session.queue.length);
    html += '<p class="faint" style="margin-top:8px">' + esc(sc ? sc.title : "") + "</p>";
    html += '<button type="button" class="btn btn-primary play-big" data-act="replay-line">播放英文</button>';
    html += '<p class="muted" style="margin:8px 0">選出這句話的意思。</p><div class="stack">';
    session.options.forEach(function (opt, i) {
      var cls = "choice";
      if (session.pick != null) {
        if (opt === session.line.meaning) cls += " correct";
        else if (i === session.pick) cls += " wrong";
        else cls += " dim";
      }
      html += '<button type="button" class="' + cls + '" data-act="pick-listen" data-i="' + i + '">' + esc(opt) + "</button>";
    });
    html += "</div>";
    if (session.pick != null) {
      var ok = session.options[session.pick] === session.line.meaning;
      html += '<div class="feedback ' + (ok ? "good" : "bad") + '" style="margin-top:10px"><strong>' + (ok ? "答對了" : "這次不對") + "</strong><p class=\"en\" lang=\"en\" style=\"margin-top:6px\">" + esc(session.line.spoken) + "</p><p class=\"zh\">" + esc(session.line.meaning) + '</p><button type="button" class="btn btn-primary" style="margin-top:10px" data-act="next-listen">' + (session.index + 1 >= session.queue.length ? "看結果" : "下一題") + "</button></div>";
    }
    html += '<button type="button" class="btn btn-ghost btn-sm" style="margin-top:8px" data-act="end-session">結束本輪</button>';
    return html;
  }

  function prepareTalk() {
    var item = session.queue[session.index];
    var sc = scenarioById(item.scenarioId);
    var opts = [{ you: item.you, youZh: item.youZh, correct: true }];
    shuffle(sc.items.filter(function (x) { return x.id !== item.id; })).some(function (o) {
      if (!opts.some(function (x) { return x.you === o.you; })) opts.push({ you: o.you, youZh: o.youZh, correct: false });
      return opts.length >= 3;
    });
    session.options = shuffle(opts);
    session.pick = null;
    session.speech = null;
    session.draft = "";
  }

  function startTalk(key) {
    var pool = poolFor(key);
    if (!pool.length) { toast("這個範圍沒有題目"); return false; }
    putSession({
      kind: "talk",
      key: key || "mix",
      queue: shuffle(pool).slice(0, state.settings.sessionSize),
      index: 0,
      phase: "ask",
      correctCount: 0,
      answered: 0,
      draft: ""
    });
    prepareTalk();
    return true;
  }

  function viewTalk() {
    activate("talk");
    if (!session || session.kind !== "talk") {
      return "<h1>情境對話</h1><p class=\"lede\">對方先說一句，你決定怎麼回。</p><button type=\"button\" class=\"btn btn-primary\" data-act=\"start-talk\" data-key=\"mix\">開始混合對話</button>";
    }
    if (session.phase === "done") return doneCard("對話", session, "start-talk");
    var item = session.queue[session.index];
    var sc = scenarioById(item.scenarioId);
    var locked = session.pick != null || session.speech;
    var staffFirst = /\?\s*$/.test(item.other) && !/\?\s*$/.test(item.you);
    var html = progressHead(session.index, session.queue.length);
    html += '<p class="faint" style="margin-top:8px">' + esc(sc.role) + " · " + esc(sc.title) + "</p>";
    if (staffFirst) {
      html += '<div class="bubble other"><p class="en" lang="en">' + esc(item.other) + "</p>" + (state.settings.showZh ? '<p class="zh">' + esc(item.otherZh) + "</p>" : "") +
        '<button type="button" class="btn btn-sm btn-ghost" data-act="say" data-text="' + esc(item.other) + '">聽對方</button></div>';
      html += '<p style="margin:10px 0 6px;font-weight:750">你會怎麼回？</p>';
    } else {
      html += '<div class="card"><p class="faint">你想表達</p><p style="font-size:22px;font-weight:800">' + esc(item.youZh) + "</p></div>";
      html += '<p style="margin:10px 0 6px;font-weight:750">哪一句英文最接近？</p>';
    }
    html += '<div class="stack">';
    session.options.forEach(function (opt, i) {
      var cls = "choice";
      if (locked) {
        if (opt.correct) cls += " correct";
        else if (i === session.pick) cls += " wrong";
        else cls += " dim";
      }
      var showSub = staffFirst && state.settings.showZh;
      html += '<button type="button" class="' + cls + '" data-act="pick-talk" data-i="' + i + '">' + esc(opt.you) + (showSub ? '<span class="sub">' + esc(opt.youZh) + "</span>" : "") + "</button>";
    });
    html += "</div>";
    if (!locked) {
      html += '<p class="faint" style="margin:10px 0 6px">或直接說出你的回答</p>' + speakBox();
    }
    if (locked) {
      var ok = session.speech ? session.speech.score >= 75 : session.options[session.pick].correct;
      html += '<div class="feedback ' + (ok ? "good" : "bad") + '" style="margin-top:10px"><strong>' + (ok ? "可以這樣回" : "換一句會更貼") + "</strong>";
      if (session.speech) html += "<p>相似度 " + session.speech.score + " 分</p>" + kwHtml(session.speech);
      html += '<p class="en" lang="en" style="margin-top:6px">' + esc(item.you) + "</p>" + (state.settings.showZh ? '<p class="zh">' + esc(item.youZh) + "</p>" : "") +
        (staffFirst ? "" : '<p class="faint" style="margin-top:8px">對方可能接著說</p><p class="en" lang="en">' + esc(item.other) + "</p>" + (state.settings.showZh ? '<p class="zh">' + esc(item.otherZh) + "</p>" : "")) +
        '<button type="button" class="btn btn-sm btn-soft" data-act="say" data-text="' + esc(item.you) + '">聽示範</button>' +
        '<button type="button" class="btn btn-primary" style="margin-top:8px" data-act="next-talk">' + (session.index + 1 >= session.queue.length ? "看結果" : "下一句") + "</button></div>";
    }
    html += '<button type="button" class="btn btn-ghost btn-sm" style="margin-top:8px" data-act="end-session">結束本輪</button>';
    return html;
  }

  function startSpeak(key) {
    var pool = poolFor(key);
    if (!pool.length) { toast("這個範圍沒有題目"); return false; }
    var wrongIds = {};
    state.wrongBook.forEach(function (w) { wrongIds[w.itemId] = 1; });
    var first = pool.filter(function (it) { return wrongIds[it.id]; });
    var rest = shuffle(pool.filter(function (it) { return !wrongIds[it.id]; }));
    putSession({
      kind: "speak",
      key: key || "mix",
      queue: first.concat(rest).slice(0, state.settings.sessionSize),
      index: 0,
      phase: "ask",
      draft: "",
      result: null,
      correctCount: 0,
      answered: 0,
      recording: false,
      recError: ""
    });
    return true;
  }

  function speakBox() {
    var html = "";
    if (!canRecog()) {
      html += '<div class="banner">這台瀏覽器沒有語音辨識（iPhone 的 Safari 常常如此）。打字也算練習，分數一樣算。</div>';
    } else {
      html += '<button type="button" class="btn ' + (session && session.recording ? "btn-coral" : "btn-soft") + '" id="mic" data-act="mic">' + (session && session.recording ? "停止" : "用語音說") + "</button>";
      html += '<p id="live" class="faint" style="margin:6px 0">' + esc(session && session.recError ? session.recError : "") + "</p>";
    }
    html += '<label class="faint" for="said">或在這裡打英文</label><textarea id="said" class="said" data-act="draft" autocomplete="off" autocapitalize="sentences">' + esc(session && session.draft ? session.draft : "") + "</textarea>";
    html += '<button type="button" class="btn btn-primary" style="margin-top:8px" data-act="submit-speech">送出評分</button>';
    return html;
  }

  function kwHtml(result) {
    if (!result) return "";
    var html = '<div style="margin-top:6px">';
    result.hits.forEach(function (k) { html += '<span class="kw hit">' + esc(k) + "</span>"; });
    result.missing.forEach(function (k) { html += '<span class="kw miss">漏了 ' + esc(k) + "</span>"; });
    html += "</div>";
    return html;
  }

  function bandCopy(band) {
    if (band === "great") return "很穩，可以帶去櫃檯用。";
    if (band === "good") return "意思到了。把漏掉的字補上會更像。";
    if (band === "mid") return "有抓到方向。先聽示範，再講一次。";
    if (band === "empty") return "還沒收到內容。";
    return "先聽示範，跟著說一次，再自己講。";
  }

  function viewSpeak() {
    activate("speak");
    if (!session || session.kind !== "speak") {
      return "<h1>口說練習</h1><p class=\"lede\">看中文，說出你可以在現場用的英文。</p><button type=\"button\" class=\"btn btn-primary\" data-act=\"start-speak\" data-key=\"mix\">開始混合口說</button>";
    }
    if (session.phase === "done") return doneCard("口說", session, "start-speak");
    var item = session.queue[session.index];
    var sc = scenarioById(item.scenarioId);
    var html = progressHead(session.index, session.queue.length);
    html += '<p class="faint" style="margin-top:8px">' + esc(sc.title) + " " + lv(item.level) + "</p>";
    html += '<div class="card" style="margin-top:8px"><p class="faint">請說出這句英文</p><p style="font-size:22px;font-weight:800;letter-spacing:-0.03em;margin-top:4px">' + esc(item.youZh) + "</p>";
    html += '<p class="faint" style="margin-top:8px">對方剛說</p><p class="en" lang="en">' + esc(item.other) + "</p>";
    if (state.settings.showZh) html += '<p class="zh">' + esc(item.otherZh) + "</p>";
    html += '<button type="button" class="btn btn-sm btn-ghost" data-act="say" data-text="' + esc(item.you) + '">先聽示範</button></div>';
    if (!session.result) html += '<div style="margin-top:10px">' + speakBox() + "</div>";
    else {
      var ok = session.result.score >= 75;
      html += '<div class="feedback ' + (ok ? "good" : "bad") + '" style="margin-top:10px"><div class="score-num">' + session.result.score + '</div><p>' + bandCopy(session.result.band) + "</p>" + kwHtml(session.result) +
        '<p class="en" lang="en" style="margin-top:8px">' + esc(item.you) + "</p><p class=\"zh\">" + esc(item.youZh) + '</p><button type="button" class="btn btn-sm btn-soft" data-act="say" data-text="' + esc(item.you) + '">再聽示範</button>' +
        '<div class="btn-row" style="margin-top:8px"><button type="button" class="btn btn-ghost" data-act="retry-speak">再試一次</button><button type="button" class="btn btn-primary" data-act="next-speak">' + (session.index + 1 >= session.queue.length ? "看結果" : "下一句") + "</button></div></div>";
    }
    html += '<button type="button" class="btn btn-ghost btn-sm" style="margin-top:8px" data-act="end-session">結束本輪</button>';
    return html;
  }

  function doneCard(label, sess, restart) {
    var total = sess.answered || sess.queue.length;
    var correct = sess.correctCount;
    var rate = total ? Math.round(100 * correct / total) : 0;
    return '<div class="card" style="text-align:center;padding:22px"><p class="eyebrow">' + esc(label) + '這一輪</p><div class="score-num">' + rate + '%</div><p>' + correct + " / " + total + ' 題答對</p><p class="muted">錯的已經放進錯題本。</p></div>' +
      '<div class="stack" style="margin-top:12px"><button type="button" class="btn btn-primary" data-act="' + restart + '" data-key="' + esc(sess.key || "mix") + '">再來一輪</button><button type="button" class="btn btn-soft" data-go="/wrong">看錯題本</button><button type="button" class="btn btn-ghost" data-go="/home">回今日任務</button></div>';
  }

  function deckCards() {
    var deck = state.settings.deck;
    var out = [];
    if (deck === "vocab" || deck === "both") {
      VOCAB.forEach(function (w) {
        if (!levelOk(w.level)) return;
        out.push({
          id: "v:" + w.id, kind: "vocab", level: w.level, topic: w.topic,
          en: w.word, zh: w.zh, pos: w.pos, posZh: POS_ZH[w.pos] || w.pos,
          example: w.example, exampleZh: w.exampleZh, speak: w.example
        });
      });
    }
    if (deck === "sentence" || deck === "both") {
      ITEMS.forEach(function (it) {
        if (!levelOk(it.level)) return;
        out.push({
          id: "s:" + it.id, kind: "sentence", level: it.level, topic: it.scenarioId,
          en: it.you, zh: it.youZh, pos: "sent", posZh: "句子",
          example: it.other, exampleZh: it.otherZh, speak: it.you
        });
      });
    }
    return out;
  }

  function deckKey() {
    return state.settings.deck + "|" + state.settings.level + "|" + state.settings.cardDir;
  }

  function makeCardSession() {
    var cards = deckCards();
    var slots = Math.max(0, state.settings.newLimit - state.daily.newIntroduced);
    var built = E.buildQueue(cards, state.srs, Date.now(), slots);
    return {
      kind: "cards",
      deckKey: deckKey(),
      queue: built.queue,
      index: 0,
      flipped: false,
      phase: built.queue.length ? "ask" : "empty",
      reviewed: 0,
      dueCount: built.dueCount,
      newAvailable: built.newAvailable,
      all: cards
    };
  }

  function ensureCards() {
    activate("cards");
    var same = session && session.kind === "cards" && session.deckKey === deckKey();
    if (!same) putSession(makeCardSession());
  }

  function viewCards() {
    ensureCards();
    var dir = state.settings.cardDir === "zh-en" ? "看中文，回想英文" : "看英文，回想中文";
    var html = "<h1>單字卡</h1><p class=\"lede\">" + dir + "。翻開後再按記得程度，間隔會依 SM-2 拉開。</p>";
    html += '<div class="chips">';
    [["vocab", "單字"], ["sentence", "句子"], ["both", "兩者"]].forEach(function (o) {
      html += '<button type="button" class="chip' + (state.settings.deck === o[0] ? " on" : "") + '" data-act="deck" data-v="' + o[0] + '" aria-pressed="' + (state.settings.deck === o[0]) + '">' + o[1] + "</button>";
    });
    html += "</div>" + levelChips();
    html += '<div class="row between"><span class="faint">到期 ' + session.dueCount + " · 新卡還有 " + Math.max(0, state.settings.newLimit - state.daily.newIntroduced) + " 個名額</span><button type=\"button\" class=\"btn btn-sm btn-ghost\" data-act=\"flip-dir\">" + (state.settings.cardDir === "zh-en" ? "改成英→中" : "改成中→英") + "</button></div>";
    if (session.phase === "empty") {
      var next = E.nextDue(session.all || [], state.srs, Date.now());
      html += '<div class="empty card"><strong>現在沒有要複習的卡</strong><p>' + (next ? "下一張大約在 " + esc(new Date(next).toLocaleString("zh-TW", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })) + "。" : "這個範圍的卡片都在間隔中。") + '</p><button type="button" class="btn btn-primary" data-act="more-new">再學 5 張新的</button><button type="button" class="btn btn-ghost" data-go="/words">瀏覽字表</button></div>';
      return html;
    }
    if (session.phase === "done") {
      html += '<div class="card" style="text-align:center"><div class="score-num">' + session.reviewed + '</div><p>張複習完了</p></div><div class="stack" style="margin-top:10px"><button type="button" class="btn btn-primary" data-act="more-new">再學 5 張新的</button><button type="button" class="btn btn-ghost" data-go="/home">回今日任務</button></div>';
      return html;
    }
    var card = session.queue[session.index];
    var frontEn = state.settings.cardDir !== "zh-en";
    var m = E.mastery(state.srs[card.id]);
    html += '<p class="faint" style="margin-top:8px">第 ' + (session.index + 1) + " / " + session.queue.length + " · " + esc(TOPIC_ZH[card.topic] || card.posZh) + "</p>";
    html += '<button type="button" class="card flip" data-act="flip"><div class="row" style="justify-content:center;gap:6px">' + lv(card.level) + '<span class="lv ' + m.key + '">' + m.label + "</span></div>";
    if (!session.flipped) {
      html += frontEn
        ? '<div class="word" lang="en">' + esc(card.en) + '</div><p class="faint">' + esc(card.posZh) + " · 點一下看答案</p>"
        : '<div class="meaning">' + esc(card.zh) + '</div><p class="faint">點一下看英文</p>';
    } else if (frontEn) {
      html += '<div class="meaning">' + esc(card.zh) + '</div><p class="faint">' + esc(card.posZh) + '</p><p class="en" lang="en">' + esc(card.example) + '</p><p class="zh">' + esc(card.exampleZh) + "</p>";
    } else {
      html += '<div class="word" lang="en">' + esc(card.en) + '</div><p class="faint">' + esc(card.posZh) + '</p><p class="en" lang="en">' + esc(card.example) + '</p><p class="zh">' + esc(card.exampleZh) + "</p>";
    }
    html += "</button>";
    if (session.flipped) {
      var prev = E.previewIntervals(state.srs[card.id]);
      html += '<div class="grid-2" style="margin-top:10px">' +
        gradeBtn("again", "再看", prev.again) + gradeBtn("hard", "勉強", prev.hard) +
        gradeBtn("good", "記得", prev.good) + gradeBtn("easy", "簡單", prev.easy) +
        "</div>";
      html += '<button type="button" class="btn btn-ghost btn-sm" data-act="say" data-text="' + esc(card.kind === "vocab" ? card.en : card.speak) + '">聽英文</button>';
    } else {
      html += '<p class="faint" style="text-align:center">先想答案，再翻面</p>';
    }
    return html;
  }

  function gradeBtn(rating, label, when) {
    return '<button type="button" class="btn ' + (rating === "good" || rating === "easy" ? "btn-primary" : "btn-ghost") + '" data-act="grade" data-rating="' + rating + '">' + label + '<span class="faint" style="font-weight:650"> ' + esc(when) + "</span></button>";
  }

  function viewWords() {
    var topics = ["all"].concat(Object.keys(TOPIC_ZH));
    var html = "<h1>單字表</h1><p class=\"lede\">" + VOCAB.length + " 個旅行單字，含詞性與例句。點列可以聽。</p>";
    html += '<input class="search" data-act="q-word" placeholder="搜尋英文或中文" value="' + esc(ui.qWord) + '" aria-label="搜尋單字">';
    html += '<div class="chips" id="topic-chips">';
    topics.forEach(function (id) {
      var lab = id === "all" ? "全部" : TOPIC_ZH[id];
      html += '<button type="button" class="chip' + (ui.topic === id ? " on" : "") + '" data-act="topic" data-v="' + id + '">' + lab + "</button>";
    });
    html += "</div>";
    html += '<div id="word-list">' + wordListHtml() + "</div>";
    return html;
  }

  function wordListHtml() {
    var q = ui.qWord.trim().toLowerCase();
    var list = VOCAB.filter(function (w) {
      if (!levelOk(w.level)) return false;
      if (ui.topic !== "all" && w.topic !== ui.topic) return false;
      if (!q) return true;
      return w.word.toLowerCase().indexOf(q) >= 0 || w.zh.indexOf(ui.qWord.trim()) >= 0 || w.example.toLowerCase().indexOf(q) >= 0;
    });
    var html = '<p class="faint">' + list.length + " 個</p><div class=\"stack\">";
    if (!list.length) html += '<div class="empty"><strong>沒有符合的單字</strong></div>';
    list.slice(0, 80).forEach(function (w) {
      var m = E.mastery(state.srs["v:" + w.id]);
      html += '<button type="button" class="word-row" data-act="say" data-text="' + esc(w.word) + '"><span class="sc-ico" style="font-size:14px;font-weight:800">' + esc(w.pos) + '</span><span><strong lang="en">' + esc(w.word) + "</strong><small>" + esc(w.zh) + " · " + esc(w.example) + "</small></span><span class=\"lv " + m.key + "\">" + m.label + "</span></button>";
    });
    if (list.length > 80) html += '<p class="faint">還有 ' + (list.length - 80) + " 個。搜尋或換主題就能看到。</p>";
    return html + "</div>";
  }

  function viewWrong() {
    var rows = state.wrongBook.filter(function (w) { return BY_ID[w.itemId]; });
    var html = "<h1>錯題本</h1><p class=\"lede\">聽力、對話、口說沒過的句子會在這裡。答對之後會自動移出。</p>";
    if (!rows.length) return html + '<div class="empty card"><strong>目前沒有錯題</strong><p>繼續練，答錯的會出現在這裡。</p></div>';
    html += '<div class="stack">' + rows.map(function (w) {
      var item = BY_ID[w.itemId];
      var sc = scenarioById(item.scenarioId);
      return '<article class="card"><div class="row between"><span class="faint">' + esc(sc ? sc.title : "") + " · " + (MODE_ZH[w.mode] || "") + "</span>" + lv(item.level) + "</div><p class=\"en\" lang=\"en\">" + esc(item.you) + "</p><p class=\"zh\">" + esc(item.youZh) + '</p><div class="btn-row" style="margin-top:8px"><button type="button" class="btn btn-sm btn-soft" data-act="say-id" data-id="' + esc(item.id) + '" data-part="you">聽</button><button type="button" class="btn btn-sm btn-primary" data-act="practice-item" data-id="' + esc(item.id) + '">再練</button><button type="button" class="btn btn-sm btn-ghost" data-act="drop-wrong" data-id="' + esc(item.id) + '" data-mode="' + esc(w.mode) + '">移出</button></div></article>';
    }).join("") + "</div>";
    return html;
  }

  function patternListHtml() {
    var q = ui.qPat.trim();
    var groups = [];
    var map = {};
    var html = "";
    PATTERNS.forEach(function (p) {
      if (!levelOk(p.level)) return;
      if (q) {
        var blob = p.pattern + " " + p.zh + " " + p.note + " " + p.examples.map(function (ex) { return ex.en + ex.zh; }).join(" ");
        if (blob.toLowerCase().indexOf(q.toLowerCase()) < 0 && blob.indexOf(q) < 0) return;
      }
      if (!map[p.group]) { map[p.group] = []; groups.push(p.group); }
      map[p.group].push(p);
    });
    if (!groups.length) return '<div class="empty"><strong>沒有符合的句型</strong></div>';
    groups.forEach(function (g) {
      html += '<h2 style="margin:14px 0 8px">' + esc(g) + "</h2>";
      map[g].forEach(function (p) {
        html += '<article class="card pattern"><div class="row between">' + lv(p.level) + '<button type="button" class="btn btn-sm btn-soft" data-act="say" data-text="' + esc(p.examples[0].en) + '">聽例句</button></div><p class="pat" lang="en">' + esc(p.pattern) + "</p><p>" + esc(p.zh) + "</p><p class=\"faint\">" + esc(p.note) + "</p>";
        p.examples.forEach(function (ex) {
          html += '<p class="en" lang="en" style="margin-top:8px">' + esc(ex.en) + '</p><p class="zh">' + esc(ex.zh) + "</p>";
        });
        html += "</article>";
      });
    });
    return html;
  }

  function viewPatterns() {
    return "<h1>句型手冊</h1><p class=\"lede\">把空格換成你的目的地、食物或問題，同一句可以重複用。</p>" + levelChips() +
      '<input class="search" data-act="q-pat" placeholder="搜尋句型" value="' + esc(ui.qPat) + '" aria-label="搜尋句型">' +
      '<div id="pat-list">' + patternListHtml() + "</div>";
  }

  function viewVideos() {
    var snap = state.daily.shadow;
    var html = "<h1>影集學習</h1><p class=\"lede\">免費資源拿來練耳朵。離線時，用下面五步驟跟讀 App 裡的句子也算完成今日任務。</p>";
    html += '<article class="card"><h2>五步驟跟讀</h2>';
    SHADOW.forEach(function (step, i) {
      html += '<button type="button" class="checkline' + (snap[i] ? " on" : "") + '" data-act="shadow" data-i="' + i + '"><span class="box"></span><span>' + (i + 1) + ". " + esc(step) + "</span></button>";
    });
    html += "</article>";
    var line = suggested();
    if (line && line.items && line.items.length) {
      var sample = line.items[0];
      html += '<article class="card"><p class="faint">今天可以先跟這句</p><p class="en" lang="en">' + esc(sample.you) + '</p><p class="zh">' + esc(sample.youZh) + '</p><div class="btn-row"><button type="button" class="btn btn-soft" data-act="say" data-text="' + esc(sample.you) + '">播放</button><button type="button" class="btn btn-ghost" data-act="practice-item" data-id="' + esc(sample.id) + '">去評分</button></div></article>';
    }
    VIDEOS.forEach(function (v) {
      html += '<article class="card video-card"><p class="faint">' + esc(v.level) + "</p><h3 lang=\"en\">" + esc(v.title) + "</h3><p>" + esc(v.titleZh) + "</p><p class=\"muted\">" + esc(v.why) + "</p><p class=\"faint\">" + esc(v.source) + '</p><a class="btn btn-primary" style="margin-top:8px" href="' + esc(v.url) + '" target="_blank" rel="noopener noreferrer">打開免費資源</a></article>';
    });
    html += '<p class="faint">影片在外部網站，需要網路。請看合法公開的集數，不要尋找盜版。</p>';
    return html;
  }

  function viewPlan() {
    var plan = E.buildPlan(SCENARIOS, state.plan, today());
    var html = "<h1>學習計畫</h1><p class=\"lede\">選出發日。剩下的天數會決定每天排幾個情境。這不是行事曆 App，真正的提醒請下載日曆檔。</p>";
    html += '<label class="faint" for="depart">出發日</label><input id="depart" class="field" type="date" data-act="depart" value="' + esc(state.plan.depart || "") + '">';
    html += '<p class="faint" style="margin-top:10px">每天大概想練多久</p><div class="chips">';
    [10, 20, 40].forEach(function (m) {
      html += '<button type="button" class="chip' + (state.plan.minutes === m ? " on" : "") + '" data-act="minutes" data-v="' + m + '">' + m + " 分鐘</button>";
    });
    html += "</div>";
    if (plan.status === "empty") {
      html += '<div class="empty card"><strong>還沒有出發日</strong><p>選了之後，首頁的「今天就練這個」會跟著計畫走。</p></div>';
    } else if (plan.status === "past") {
      html += '<div class="card"><strong>這個日期已經過了</strong><p class="muted">可以改一個新的出發日，或把現在當成複習週。</p></div>';
    } else {
      html += '<article class="card"><p class="eyebrow">還有 ' + plan.days + ' 天</p><p>' + esc(plan.note) + "</p><p class=\"faint\">每天約 " + plan.minutes + " 分鐘 · 今日目標 " + state.settings.dailyGoal + " 題、單字卡 " + state.settings.cardGoal + " 張</p></article>";
      html += '<h2 style="margin:14px 0 8px">接下來</h2><div class="day-list">';
      plan.upcoming.forEach(function (day) {
        html += '<article class="day"><b>' + esc(day.date.slice(5)) + "</b>" + day.scenarios.map(function (sc) {
          return '<div>' + esc(sc.icon) + " " + esc(sc.title) + "</div>";
        }).join("") + "</article>";
      });
      html += "</div>";
    }
    html += '<button type="button" class="btn btn-primary" style="margin-top:12px" data-act="ics">下載每日提醒（日曆）</button>';
    html += '<p class="faint">日曆會在你選的時間响。靜態網頁沒辦法在 iPhone 背景推播，這是比較穩的做法。</p>';
    return html;
  }

  function viewSettings() {
    var voices = [];
    try { voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; } catch (err) { voices = []; }
    var enVoices = voices.filter(function (v) { return /^en/i.test(v.lang || ""); });
    var c = counts();
    var html = "<h1>設定</h1>";
    html += '<section class="card stack"><h2>外觀</h2><div class="chips">' + seg("theme", [["system", "跟系統"], ["light", "淺色"], ["dark", "深色"]], state.settings.theme) + "</div></section>";
    html += '<section class="card stack"><h2>發音</h2><div class="chips">' + seg("accent", [["en-US", "美式"], ["en-GB", "英式"], ["en-AU", "澳式"]], state.settings.accent) + "</div>";
    html += '<label class="row between" for="rate"><span>語速 <b id="rate-lab">' + Number(state.settings.rate).toFixed(2) + '×</b></span></label>';
    html += '<input id="rate" type="range" min="0.65" max="1.2" step="0.05" value="' + esc(state.settings.rate) + '" data-act="rate" aria-valuemin="0.65" aria-valuemax="1.2">';
    html += '<label class="faint" for="voice">語音</label><select id="voice" class="field" data-act="voice"><option value="">自動（依口音）</option>';
    enVoices.forEach(function (v) {
      html += '<option value="' + esc(v.voiceURI) + '"' + (state.settings.voiceURI === v.voiceURI ? " selected" : "") + ">" + esc(v.name) + " · " + esc(v.lang) + "</option>";
    });
    html += "</select>";
    if (!enVoices.length) html += '<p class="faint">這台裝置還沒列出英文語音。仍可播放，系統會用預設聲音。iPhone 有時會忽略語速。</p>';
    html += '<button type="button" class="btn btn-soft" data-act="say" data-text="Could I have a window seat, please?">試聽：Could I have a window seat, please?</button></section>';
    html += '<section class="card stack"><h2>每日份量</h2>' + selectField("daily-goal", "練習題數", [5, 10, 15, 20], state.settings.dailyGoal) + selectField("card-goal", "單字卡張數", [5, 10, 15, 20], state.settings.cardGoal) + selectField("new-limit", "每天新卡上限", [5, 10, 15, 20], state.settings.newLimit);
    html += '<p class="faint">每輪題數</p><div class="chips">' + seg("session", [["5", "5"], ["10", "10"], ["15", "15"]], String(state.settings.sessionSize)) + "</div>";
    html += '<p class="faint">單字卡方向</p><div class="chips">' + seg("card-dir", [["en-zh", "英→中"], ["zh-en", "中→英"]], state.settings.cardDir) + "</div>";
    html += zhSwitch() + "</section>";
    html += '<section class="card stack"><h2>提醒</h2><div class="grid-2">' + hourSelect() + minSelect() + "</div>";
    html += '<button type="button" class="btn btn-primary" data-act="ics">下載每日提醒（.ics）</button>';
    html += '<button type="button" class="btn btn-soft" data-act="notify">' + (state.settings.notify ? "通知已開（僅頁面開著時）" : "頁面開著時通知我") + "</button>";
    html += '<p class="faint">iPhone 對網頁通知很嚴格。加入主畫面後也不保證能在背景提醒，請用日曆。</p>';
    if (deferredPrompt) html += '<button type="button" class="btn btn-ghost" id="install-btn" data-act="install">安裝到主畫面</button>';
    else html += '<p class="faint">Android Chrome 可安裝這個 App。iPhone 請用分享 → 加入主畫面。</p></section>';
    html += '<section class="card stack"><h2>進度備份</h2><button type="button" class="btn btn-soft" data-act="export">匯出 JSON</button><label class="btn btn-ghost">匯入 JSON<input id="import-file" type="file" accept="application/json" data-act="import" hidden></label>';
    html += '<button type="button" class="btn btn-danger" data-act="reset">' + (ui.resetArmed ? "再按一次，確認清除" : "清除學習進度") + "</button>";
    html += '<p class="faint">清除會拿掉 XP、連續天數、錯題和單字記憶。口音與外觀會留下。</p></section>';
    html += '<p class="faint">Travel English GO ' + VERSION + " · 情境 " + c.scenarios + " · 問答 " + c.items + " · 單字 " + c.vocab + " · 句型 " + c.patterns + "</p>";
    return html;
  }

  function seg(act, options, current) {
    return options.map(function (o) {
      var on = String(current) === String(o[0]);
      return '<button type="button" class="chip' + (on ? " on" : "") + '" data-act="' + act + '" data-v="' + esc(o[0]) + '" aria-pressed="' + on + '">' + esc(o[1]) + "</button>";
    }).join("");
  }

  function selectField(act, label, values, current) {
    var html = '<label class="faint">' + label + '<select class="field" data-act="' + act + '">';
    values.forEach(function (v) {
      html += '<option value="' + v + '"' + (Number(current) === Number(v) ? " selected" : "") + ">" + v + "</option>";
    });
    html += "</select></label>";
    return html;
  }

  function hourSelect() {
    var html = '<label class="faint">時<select class="field" data-act="hour">';
    for (var h = 0; h < 24; h++) html += '<option value="' + h + '"' + (state.settings.reminderHour === h ? " selected" : "") + ">" + h + "</option>";
    return html + "</select></label>";
  }

  function minSelect() {
    var html = '<label class="faint">分<select class="field" data-act="minute">';
    [0, 15, 30, 45].forEach(function (m) {
      html += '<option value="' + m + '"' + (state.settings.reminderMinute === m ? " selected" : "") + ">" + (m < 10 ? "0" : "") + m + "</option>";
    });
    return html + "</select></label>";
  }

  function viewMore() {
    var wrongN = state.wrongBook.filter(function (w) { return BY_ID[w.itemId]; }).length;
    var links = [
      ["/wrong", "錯題本", wrongN ? wrongN + " 題待複習" : "目前是空的"],
      ["/patterns", "句型手冊", PATTERNS.length + " 個可替換句型"],
      ["/videos", "影集學習", "跟讀五步驟與免費連結"],
      ["/plan", "學習計畫", state.plan.depart ? "出發 " + state.plan.depart : "尚未選出發日"],
      ["/words", "單字表", VOCAB.length + " 個單字"],
      ["/settings", "設定", "口音、語速、備份"]
    ];
    return "<h1>工具</h1><p class=\"lede\">錯題、句型、跟讀和出發倒數都在這裡。</p><div class=\"stack\">" + links.map(function (l) {
      return '<button type="button" class="link-row" data-go="' + l[0] + '"><span class="sc-ico">›</span><span><strong>' + l[1] + "</strong><small>" + esc(l[2]) + "</small></span><span class=\"faint\">›</span></button>";
    }).join("") + "</div>";
  }

  function viewHtml(route) {
    if (!SCENARIOS.length || !VOCAB.length || !PATTERNS.length) {
      return '<div class="empty"><strong>內容沒有載入</strong><p>請確認 index.html 和 js 資料檔在同一個資料夾。</p></div>';
    }
    switch (route.name) {
      case "home": return viewHome();
      case "scenarios": return viewScenarios();
      case "s": return viewScenario(route);
      case "practice": return viewPractice();
      case "listen": return viewListen();
      case "talk": return viewTalk();
      case "speak": return viewSpeak();
      case "cards": return viewCards();
      case "words": return viewWords();
      case "wrong": return viewWrong();
      case "patterns": return viewPatterns();
      case "videos": return viewVideos();
      case "plan": return viewPlan();
      case "settings": return viewSettings();
      case "more": return viewMore();
      default: return viewHome();
    }
  }

  function render() {
    var key = location.hash || "#/home";
    if (ui.key && ui.key !== key) stopAudio();
    var main = document.getElementById("view");
    if (ui.key && main) ui.scroll[ui.key] = main.scrollTop;
    var route = parseRoute();
    ui.key = key;
    document.getElementById("top").innerHTML = headerHtml(route);
    document.getElementById("tabbar").innerHTML = tabHtml(route);
    main.innerHTML = viewHtml(route);
    main.scrollTop = ui.scroll[key] || 0;
    var net = document.getElementById("net");
    if (net) net.hidden = navigator.onLine;
    applyTheme();
  }

  function currentSaid() {
    var box = document.getElementById("said");
    return (box && box.value ? box.value : (session && session.draft) || "").trim();
  }

  function finishGraded(item, ok, mode, lowScore) {
    recordAnswer(item.scenarioId, ok);
    if (ok) clearWrong(item.id);
    else if (mode !== "speaking" || lowScore) addWrong(item, mode);
  }

  function act(name, el) {
    var id = el.dataset.id;
    var key = el.dataset.key || "mix";
    if (name === "back") return back();
    if (name === "theme-quick") {
      state.settings.theme = resolvedDark() ? "light" : "dark";
      save(); applyTheme(); render(); return;
    }
    if (name === "dismiss-intro") { state.settings.introDone = true; save(); render(); return; }
    if (name === "level") { state.settings.level = el.dataset.level; save(); render(); return; }
    if (name === "open-sc") { state.lastScenarioId = id; save(); go("/s/" + id); return; }
    if (name === "say") { speak(el.dataset.text); return; }
    if (name === "say-id") {
      var item = BY_ID[id];
      if (item) speak(el.dataset.part === "other" ? item.other : item.you);
      return;
    }
    if (name === "start-listen") { if (startListen(key)) go("/listen"); return; }
    if (name === "start-talk") { if (startTalk(key)) go("/talk"); return; }
    if (name === "start-speak") { if (startSpeak(key)) go("/speak"); return; }
    if (name === "replay-line" && session && session.line) { speak(session.line.spoken); return; }
    if (name === "pick-listen") return pickListen(Number(el.dataset.i));
    if (name === "next-listen") return nextStep("listen");
    if (name === "pick-talk") return pickTalk(Number(el.dataset.i));
    if (name === "next-talk") return nextStep("talk");
    if (name === "submit-speech") return submitSpeech();
    if (name === "mic") return toggleRec();
    if (name === "retry-speak") { if (session) { session.result = null; session.draft = ""; render(); } return; }
    if (name === "next-speak") return nextStep("speak");
    if (name === "end-session") { if (session) session.phase = "done"; render(); return; }
    if (name === "flip") { if (session && session.kind === "cards") { session.flipped = !session.flipped; render(); } return; }
    if (name === "grade") return grade(el.dataset.rating);
    if (name === "deck") { state.settings.deck = el.dataset.v; save(); session = null; render(); return; }
    if (name === "flip-dir") {
      state.settings.cardDir = state.settings.cardDir === "zh-en" ? "en-zh" : "zh-en";
      save(); if (session && session.kind === "cards") session.deckKey = ""; render(); return;
    }
    if (name === "more-new") return moreNew();
    if (name === "topic") { ui.topic = el.dataset.v; render(); return; }
    if (name === "practice-item") return practiceItem(id);
    if (name === "drop-wrong") {
      state.wrongBook = state.wrongBook.filter(function (w) { return !(w.itemId === id && w.mode === el.dataset.mode); });
      save(); render(); return;
    }
    if (name === "shadow") return toggleShadow(Number(el.dataset.i));
    if (name === "minutes") return setMinutes(Number(el.dataset.v));
    if (name === "ics") return downloadIcs();
    if (name === "theme" || name === "accent" || name === "session" || name === "card-dir") return setSeg(name, el.dataset.v);
    if (name === "notify") return enableNotify();
    if (name === "install") return doInstall();
    if (name === "export") return exportJson();
    if (name === "reset") return resetProgress();
  }

  function pickListen(i) {
    if (!session || session.kind !== "listen" || session.pick != null) return;
    stopAudio();
    session.pick = i;
    var ok = session.options[i] === session.line.meaning;
    session.answered += 1;
    if (ok) session.correctCount += 1;
    state.xp += ok ? 10 : 2;
    finishGraded(session.line.item, ok, "listening");
    save();
    render();
  }

  function pickTalk(i) {
    if (!session || session.kind !== "talk" || session.pick != null || session.speech) return;
    stopAudio();
    session.pick = i;
    var ok = !!session.options[i].correct;
    session.answered += 1;
    if (ok) session.correctCount += 1;
    state.xp += ok ? 12 : 2;
    finishGraded(session.queue[session.index], ok, "talk");
    save();
    render();
  }

  function submitSpeech() {
    if (!session) return;
    var said = currentSaid();
    if (!E.norm(said)) { toast("先說一句，或打英文"); return; }
    stopAudio();
    if (session.kind === "talk") {
      if (session.pick != null || session.speech) return;
      var item = session.queue[session.index];
      var result = E.scoreSpeech(said, item.you, item.keywords);
      session.speech = result;
      session.draft = said;
      var ok = result.score >= 75;
      session.answered += 1;
      if (ok) session.correctCount += 1;
      state.xp += E.xpForSpeech(result.score);
      finishGraded(item, ok, "speaking", !ok);
      save(); render(); return;
    }
    if (session.kind === "speak") {
      if (session.result) return;
      var it = session.queue[session.index];
      var scored = E.scoreSpeech(said, it.you, it.keywords);
      session.result = scored;
      session.draft = said;
      var good = scored.score >= 75;
      session.answered += 1;
      if (good) session.correctCount += 1;
      state.xp += E.xpForSpeech(scored.score);
      if (!state.bestSpeak[it.id] || scored.score > state.bestSpeak[it.id]) state.bestSpeak[it.id] = scored.score;
      finishGraded(it, good, "speaking", !good);
      save(); render();
    }
  }

  function nextStep(kind) {
    if (!session || session.kind !== kind) return;
    if (session.index + 1 >= session.queue.length) session.phase = "done";
    else {
      session.index += 1;
      if (kind === "listen") prepareListen();
      if (kind === "talk") prepareTalk();
      if (kind === "speak") { session.result = null; session.draft = ""; session.recError = ""; }
    }
    render();
  }

  function toggleRec() {
    if (!session || !canRecog()) return;
    if (session.recording) { stopAudio(); render(); return; }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    try {
      recog = new SR();
      recog.lang = state.settings.accent;
      recog.interimResults = true;
      recog.maxAlternatives = 1;
      session.recording = true;
      session.recError = "";
      render();
      recog.onresult = function (ev) {
        var text = "";
        for (var i = 0; i < ev.results.length; i++) text += ev.results[i][0].transcript;
        session.draft = text.trim();
        var box = document.getElementById("said");
        if (box) box.value = session.draft;
      };
      recog.onerror = function (ev) {
        session.recording = false;
        var map = {
          "not-allowed": "麥克風被拒絕，請改用打字。",
          "service-not-allowed": "這台裝置不允許語音辨識，請改用打字。",
          network: "語音辨識需要網路。沒有網路時請打字。",
          "no-speech": "沒聽到聲音。再試一次，或直接打字。"
        };
        session.recError = map[ev.error] || "";
        recog = null;
        render();
      };
      recog.onend = function () {
        session.recording = false;
        recog = null;
        var btn = document.getElementById("mic");
        if (btn) btn.textContent = "用語音再錄一次";
        var live = document.getElementById("live");
        if (live) live.textContent = session.recError || (session.draft ? "已收到，可以送出。" : "");
      };
      recog.start();
    } catch (err) {
      session.recording = false;
      session.recError = "無法啟動語音辨識，請改用打字。";
      render();
    }
  }

  function grade(rating) {
    if (!session || session.kind !== "cards" || !session.flipped) return;
    var card = session.queue[session.index];
    if (!card) return;
    var prev = state.srs[card.id];
    var wasNew = E.isNewCard(prev);
    state.srs[card.id] = E.gradeCard(prev, rating, Date.now());
    if (wasNew) state.daily.newIntroduced += 1;
    state.daily.cards += 1;
    var xp = { again: 2, hard: 6, good: 10, easy: 14 }[rating] || 0;
    state.xp += xp;
    studied();
    session.reviewed += 1;
    if (rating === "again") session.queue.push(card);
    session.index += 1;
    session.flipped = false;
    if (session.index >= session.queue.length) session.phase = "done";
    maybeBonus();
    save();
    toast("+" + xp + " XP");
    render();
  }

  function moreNew() {
    activate("cards");
    if (!session || session.kind !== "cards") putSession(makeCardSession());
    var have = {};
    session.queue.forEach(function (c) { have[c.id] = 1; });
    var fresh = deckCards().filter(function (c) { return E.isNewCard(state.srs[c.id]) && !have[c.id]; }).slice(0, 5);
    if (!fresh.length) { toast("沒有更多新卡片了"); return; }
    var start = session.queue.length;
    session.queue = session.queue.concat(fresh);
    if (session.phase !== "ask") {
      session.phase = "ask";
      session.index = start;
      session.flipped = false;
    }
    render();
  }

  function practiceItem(id) {
    var item = BY_ID[id];
    if (!item) return;
    putSession({
      kind: "speak",
      key: "one:" + id,
      queue: [item],
      index: 0,
      phase: "ask",
      draft: "",
      result: null,
      correctCount: 0,
      answered: 0,
      recording: false,
      recError: ""
    });
    go("/speak");
  }

  function toggleShadow(i) {
    if (i < 0 || i > 4) return;
    state.daily.shadow[i] = !state.daily.shadow[i];
    var all = state.daily.shadow.every(Boolean);
    if (all && !state.daily.shadowBonus) {
      state.daily.shadowBonus = true;
      state.xp += 10;
      studied();
      toast("跟讀完成 +10 XP");
    }
    maybeBonus();
    save();
    render();
  }

  function setMinutes(min) {
    state.plan.minutes = min;
    if (min === 10) { state.settings.dailyGoal = 5; state.settings.cardGoal = 5; }
    if (min === 20) { state.settings.dailyGoal = 10; state.settings.cardGoal = 10; }
    if (min === 40) { state.settings.dailyGoal = 20; state.settings.cardGoal = 15; }
    save(); render();
  }

  function setSeg(name, value) {
    if (name === "theme") state.settings.theme = value;
    if (name === "accent") state.settings.accent = value;
    if (name === "session") state.settings.sessionSize = Number(value);
    if (name === "card-dir") state.settings.cardDir = value;
    save(); applyTheme(); render();
  }

  function downloadIcs() {
    var hour = state.settings.reminderHour;
    var minute = state.settings.reminderMinute;
    var start = E.icsStart(today(), hour, minute, new Date());
    var count = 30;
    if (state.plan.depart && /^\d{4}-\d{2}-\d{2}$/.test(state.plan.depart)) {
      var days = E.diffDays(start, state.plan.depart);
      if (days > 0) count = Math.min(90, Math.max(7, days + 1));
    }
    var text = E.buildIcs({ hour: hour, minute: minute, startISO: start, count: count });
    var blob = new Blob([text], { type: "text/calendar" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "travel-english-go-reminder.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
    toast("已下載日曆提醒");
  }

  function scheduleNotify() {
    clearTimeout(notifyTimer);
    if (!state.settings.notify || !("Notification" in window) || Notification.permission !== "granted") return;
    var now = new Date();
    var target = new Date();
    target.setHours(state.settings.reminderHour, state.settings.reminderMinute, 0, 0);
    var delay = target.getTime() - now.getTime();
    if (delay < 1000) delay += 86400000;
    notifyTimer = setTimeout(function () {
      try {
        new Notification("Travel English GO", { body: "該練今天的旅行英文了。十分鐘就好。", lang: "zh-Hant" });
      } catch (err) { /* ignore */ }
      scheduleNotify();
    }, delay);
  }

  function enableNotify() {
    if (!("Notification" in window)) { toast("這台瀏覽器不支援通知，請改用日曆"); return; }
    Notification.requestPermission().then(function (perm) {
      state.settings.notify = perm === "granted";
      save();
      if (perm === "granted") { scheduleNotify(); toast("已開啟。頁面關了就不會響"); }
      else toast("沒有通知權限，請改下載日曆");
      render();
    }).catch(function () { toast("無法要求通知權限"); });
  }

  function doInstall() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () { deferredPrompt = null; render(); });
  }

  function exportJson() {
    var payload = { app: "travel-english-go", version: VERSION, exportedAt: new Date().toISOString(), data: state };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "travel-english-go-" + today() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
    toast("已匯出進度");
  }

  function importText(text) {
    var parsed = JSON.parse(text);
    var data = parsed && parsed.data && typeof parsed.data === "object" ? parsed.data : parsed;
    if (!data || typeof data !== "object" || !data.settings) throw new Error("bad");
    state = E.ensureToday(E.normalizeState(data), today());
    save();
    applyTheme();
    toast("已匯入進度");
    render();
  }

  function resetProgress() {
    if (!ui.resetArmed) {
      ui.resetArmed = true;
      render();
      setTimeout(function () { ui.resetArmed = false; if (parseRoute().name === "settings") render(); }, 4000);
      return;
    }
    var settings = state.settings;
    state = E.defaultState();
    state.settings = settings;
    state = E.ensureToday(state, today());
    ui.resetArmed = false;
    session = null;
    save();
    toast("學習進度已清除");
    render();
  }

  function onClick(e) {
    var el = e.target.closest("[data-act], [data-go]");
    if (!el || !document.getElementById("app").contains(el)) return;
    if (el.dataset.go && !el.dataset.act) { go(el.dataset.go); return; }
    if (el.dataset.act) act(el.dataset.act, el);
  }

  function onInput(e) {
    var t = e.target;
    if (!t.dataset) return;
    if (t.dataset.act === "q-sc") {
      ui.qSc = t.value;
      var scBox = document.getElementById("sc-list");
      if (scBox) scBox.innerHTML = scenarioListHtml();
      return;
    }
    if (t.dataset.act === "q-word") {
      ui.qWord = t.value;
      var wordBox = document.getElementById("word-list");
      if (wordBox) wordBox.innerHTML = wordListHtml();
      return;
    }
    if (t.dataset.act === "q-pat") {
      ui.qPat = t.value;
      var patBox = document.getElementById("pat-list");
      if (patBox) patBox.innerHTML = patternListHtml();
      return;
    }
    if (t.dataset.act === "rate") {
      state.settings.rate = E.clampRate(t.value);
      var lab = document.getElementById("rate-lab");
      if (lab) lab.textContent = Number(state.settings.rate).toFixed(2) + "×";
      save();
      return;
    }
    if (t.dataset.act === "draft") { if (session) session.draft = t.value; }
  }

  function onChange(e) {
    var t = e.target;
    if (!t.dataset) return;
    var actName = t.dataset.act;
    if (actName === "show-zh") { state.settings.showZh = !!t.checked; save(); render(); return; }
    if (actName === "depart") {
      state.plan.depart = t.value;
      if (!state.plan.start) state.plan.start = today();
      save(); render(); return;
    }
    if (actName === "voice") { state.settings.voiceURI = t.value; save(); return; }
    if (actName === "daily-goal") { state.settings.dailyGoal = Number(t.value); save(); return; }
    if (actName === "card-goal") { state.settings.cardGoal = Number(t.value); save(); return; }
    if (actName === "new-limit") { state.settings.newLimit = Number(t.value); save(); return; }
    if (actName === "hour") { state.settings.reminderHour = Number(t.value); save(); scheduleNotify(); return; }
    if (actName === "minute") { state.settings.reminderMinute = Number(t.value); save(); scheduleNotify(); return; }
    if (actName === "import" && t.files && t.files[0]) {
      var file = t.files[0];
      if (file.size > 2000000) { toast("檔案太大"); return; }
      var reader = new FileReader();
      reader.onload = function () {
        try { importText(String(reader.result || "")); }
        catch (err) { toast("這個檔案不是本 App 的進度"); }
      };
      reader.readAsText(file);
    }
  }

  function counts() {
    return { scenarios: SCENARIOS.length, items: ITEMS.length, vocab: VOCAB.length, patterns: PATTERNS.length };
  }

  function isIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function isStandalone() {
    return window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
  }

  function updateNet() {
    var net = document.getElementById("net");
    if (net) net.hidden = navigator.onLine;
  }

  bootData();
  load();
  applyTheme();
  var app = document.getElementById("app");
  app.addEventListener("click", onClick);
  app.addEventListener("input", onInput);
  app.addEventListener("change", onChange);
  window.addEventListener("hashchange", render);
  window.addEventListener("online", updateNet);
  window.addEventListener("offline", updateNet);
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
  });
  if (window.speechSynthesis) {
    speechSynthesis.addEventListener("voiceschanged", function () {
      if (parseRoute().name === "settings") render();
    });
  }
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
    if (state.settings.theme === "system") applyTheme();
  });
  if (!location.hash || location.hash === "#") history.replaceState(null, "", "#/home");
  render();
  scheduleNotify();
  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(function () { /* offline shell optional */ });
  }

  window.TEG_APP = {
    version: VERSION,
    counts: counts,
    getState: function () { return state; },
    getSession: function () { return session; }
  };
})();
