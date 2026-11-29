/* Travel English GO — pure helpers (no DOM). */
(function (root) {
  "use strict";

  var STOP = {
    a: 1, an: 1, the: 1, please: 1, to: 1, of: 1, and: 1, or: 1,
    is: 1, are: 1, was: 1, were: 1, in: 1, on: 1, at: 1, for: 1,
    my: 1, your: 1, me: 1, you: 1, i: 1, it: 1, this: 1, that: 1
  };

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function todayStr(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function addDays(iso, n) {
    var p = iso.split("-").map(Number);
    var dt = new Date(p[0], p[1] - 1, p[2]);
    dt.setDate(dt.getDate() + n);
    return todayStr(dt);
  }

  function diffDays(fromIso, toIso) {
    var a = fromIso.split("-").map(Number);
    var b = toIso.split("-").map(Number);
    var da = new Date(a[0], a[1] - 1, a[2]);
    var db = new Date(b[0], b[1] - 1, b[2]);
    return Math.round((db.getTime() - da.getTime()) / 86400000);
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function emptyDaily(today) {
    return {
      date: today,
      answers: 0,
      cards: 0,
      newIntroduced: 0,
      shadow: [false, false, false, false, false],
      shadowBonus: false,
      goalBonus: false,
      correct: 0,
      attempts: 0
    };
  }

  function defaultSettings() {
    return {
      theme: "system",
      accent: "en-US",
      rate: 0.9,
      voiceURI: "",
      dailyGoal: 10,
      cardGoal: 10,
      newLimit: 10,
      sessionSize: 5,
      cardDir: "en-zh",
      deck: "vocab",
      showZh: true,
      level: "all",
      reminderHour: 20,
      reminderMinute: 0,
      notify: false,
      introDone: false
    };
  }

  function defaultState() {
    var today = todayStr();
    return {
      version: 1,
      xp: 0,
      studiedDates: [],
      lastStudyDate: "",
      settings: defaultSettings(),
      daily: emptyDaily(today),
      scenarioStats: {},
      wrongBook: [],
      srs: {},
      plan: { depart: "", start: "", minutes: 20 },
      bestSpeak: {}
    };
  }

  function normalizeState(raw) {
    var base = defaultState();
    if (!raw || typeof raw !== "object") return base;
    var s = raw;
    base.xp = Number.isFinite(Number(s.xp)) ? Math.max(0, Math.round(Number(s.xp))) : 0;
    base.studiedDates = Array.isArray(s.studiedDates) ? s.studiedDates.filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }) : [];
    base.lastStudyDate = typeof s.lastStudyDate === "string" ? s.lastStudyDate : "";
    if (s.settings && typeof s.settings === "object") {
      Object.keys(base.settings).forEach(function (k) {
        if (s.settings[k] !== undefined) base.settings[k] = s.settings[k];
      });
    }
    base.settings.rate = clampRate(base.settings.rate);
    base.settings.dailyGoal = clamp(Number(base.settings.dailyGoal) || 10, 5, 30);
    base.settings.cardGoal = clamp(Number(base.settings.cardGoal) || 10, 5, 40);
    base.settings.newLimit = clamp(Number(base.settings.newLimit) || 10, 0, 30);
    base.settings.sessionSize = [5, 10, 15].indexOf(Number(base.settings.sessionSize)) >= 0 ? Number(base.settings.sessionSize) : 5;
    if (["en-US", "en-GB", "en-AU"].indexOf(base.settings.accent) < 0) base.settings.accent = "en-US";
    if (["system", "light", "dark"].indexOf(base.settings.theme) < 0) base.settings.theme = "system";
    if (["en-zh", "zh-en"].indexOf(base.settings.cardDir) < 0) base.settings.cardDir = "en-zh";
    if (["vocab", "sentence", "both"].indexOf(base.settings.deck) < 0) base.settings.deck = "vocab";
    if (["all", "beginner", "intermediate"].indexOf(base.settings.level) < 0) base.settings.level = "all";
    base.settings.reminderHour = clamp(Number(base.settings.reminderHour) || 0, 0, 23);
    base.settings.reminderMinute = clamp(Number(base.settings.reminderMinute) || 0, 0, 59);
    base.settings.showZh = !!base.settings.showZh;
    base.settings.notify = !!base.settings.notify;
    base.settings.introDone = !!base.settings.introDone;
    if (s.daily && typeof s.daily === "object" && s.daily.date) {
      base.daily = emptyDaily(s.daily.date);
      base.daily.answers = Math.max(0, Number(s.daily.answers) || 0);
      base.daily.cards = Math.max(0, Number(s.daily.cards) || 0);
      base.daily.newIntroduced = Math.max(0, Number(s.daily.newIntroduced) || 0);
      base.daily.correct = Math.max(0, Number(s.daily.correct) || 0);
      base.daily.attempts = Math.max(0, Number(s.daily.attempts) || 0);
      base.daily.shadowBonus = !!s.daily.shadowBonus;
      base.daily.goalBonus = !!s.daily.goalBonus;
      if (Array.isArray(s.daily.shadow) && s.daily.shadow.length === 5) {
        base.daily.shadow = s.daily.shadow.map(function (v) { return !!v; });
      }
    }
    base.scenarioStats = s.scenarioStats && typeof s.scenarioStats === "object" ? s.scenarioStats : {};
    base.wrongBook = Array.isArray(s.wrongBook) ? s.wrongBook.slice(0, 200) : [];
    base.srs = s.srs && typeof s.srs === "object" ? s.srs : {};
    if (s.plan && typeof s.plan === "object") {
      base.plan.depart = typeof s.plan.depart === "string" ? s.plan.depart : "";
      base.plan.start = typeof s.plan.start === "string" ? s.plan.start : "";
      base.plan.minutes = [10, 20, 40].indexOf(Number(s.plan.minutes)) >= 0 ? Number(s.plan.minutes) : 20;
    }
    base.bestSpeak = s.bestSpeak && typeof s.bestSpeak === "object" ? s.bestSpeak : {};
    return base;
  }

  function ensureToday(state, today) {
    var s = normalizeState(state);
    if (s.daily.date !== today) s.daily = emptyDaily(today);
    return s;
  }

  function streak(studiedDates, today) {
    var set = {};
    (studiedDates || []).forEach(function (d) { set[d] = 1; });
    var cursor = today;
    if (!set[cursor]) {
      cursor = addDays(today, -1);
      if (!set[cursor]) return 0;
    }
    var n = 0;
    while (set[cursor]) {
      n += 1;
      cursor = addDays(cursor, -1);
      if (n > 5000) break;
    }
    return n;
  }

  function markStudied(state, today) {
    if (state.studiedDates.indexOf(today) < 0) state.studiedDates.push(today);
    if (state.studiedDates.length > 500) state.studiedDates = state.studiedDates.slice(-500);
    state.lastStudyDate = today;
    return streak(state.studiedDates, today);
  }

  function rank(xp) {
    var table = [
      [0, "準備出國"],
      [40, "會打招呼"],
      [120, "會辦報到"],
      [280, "會點餐"],
      [480, "會問路"],
      [760, "會處理狀況"],
      [1100, "旅行英語上手"]
    ];
    var name = table[0][1];
    var next = null;
    for (var i = 0; i < table.length; i++) {
      if (xp >= table[i][0]) name = table[i][1];
      else { next = table[i]; break; }
    }
    return { name: name, next: next };
  }

  function clampRate(n) {
    var x = Math.round(Number(n) * 20) / 20;
    if (!isFinite(x)) return 0.9;
    return clamp(x, 0.65, 1.2);
  }

  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/[^a-z0-9'\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var prev = new Array(b.length + 1);
    var cur = new Array(b.length + 1);
    for (var j = 0; j <= b.length; j++) prev[j] = j;
    for (var i = 1; i <= a.length; i++) {
      cur[0] = i;
      var ca = a.charCodeAt(i - 1);
      for (var k = 1; k <= b.length; k++) {
        var cost = ca === b.charCodeAt(k - 1) ? 0 : 1;
        var del = prev[k] + 1;
        var ins = cur[k - 1] + 1;
        var sub = prev[k - 1] + cost;
        cur[k] = del < ins ? (del < sub ? del : sub) : (ins < sub ? ins : sub);
      }
      var swap = prev;
      prev = cur;
      cur = swap;
    }
    return prev[b.length];
  }

  function hasKw(text, kw) {
    var n = norm(text);
    var k = norm(kw);
    if (!k) return false;
    if (k.indexOf(" ") >= 0) return n.indexOf(k) >= 0;
    return n.split(" ").indexOf(k) >= 0;
  }

  function scoreSpeech(spoken, target, keywords) {
    var keys = keywords || [];
    var a = norm(spoken);
    var b = norm(target);
    if (!a) {
      return { score: 0, missing: keys.slice(), hits: [], band: "empty" };
    }
    if (a === b) {
      return { score: 100, missing: [], hits: keys.slice(), band: "great" };
    }
    var dist = levenshtein(a, b);
    var ratio = 1 - dist / Math.max(a.length, b.length);
    var as = {};
    a.split(" ").forEach(function (w) { if (w) as[w] = 1; });
    var bs = b.split(" ").filter(function (w) { return w && !STOP[w]; });
    var overlap = bs.length ? bs.filter(function (w) { return as[w]; }).length / bs.length : 1;
    var hits = [];
    var missing = [];
    keys.forEach(function (k) {
      if (hasKw(a, k)) hits.push(k);
      else missing.push(k);
    });
    var kw = keys.length ? hits.length / keys.length : 1;
    var score = Math.round(100 * (0.5 * ratio + 0.3 * overlap + 0.2 * kw));
    if (kw === 1 && overlap >= 0.8) score = Math.max(score, 86);
    if (!missing.length && ratio >= 0.9) score = Math.max(score, 94);
    score = clamp(score, 0, 100);
    var band = score >= 90 ? "great" : score >= 75 ? "good" : score >= 50 ? "mid" : "low";
    return { score: score, missing: missing, hits: hits, band: band };
  }

  function blankCard() {
    return { ease: 2.5, interval: 0, reps: 0, lapses: 0, due: 0, last: null };
  }

  function dueMorning(now, days) {
    var d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(4, 0, 0, 0);
    return d.getTime();
  }

  function gradeCard(prev, rating, now) {
    var card = blankCard();
    if (prev) {
      card.ease = Number(prev.ease) || 2.5;
      card.interval = Number(prev.interval) || 0;
      card.reps = Number(prev.reps) || 0;
      card.lapses = Number(prev.lapses) || 0;
    }
    var ease = card.ease;
    var interval = card.interval;
    var reps = card.reps;
    var lapses = card.lapses;
    if (rating === "again") {
      reps = 0;
      interval = 0;
      lapses += 1;
      ease = Math.max(1.3, ease - 0.2);
      card.due = now + 10 * 60 * 1000;
    } else if (rating === "hard") {
      ease = Math.max(1.3, ease - 0.15);
      interval = reps <= 0 ? 1 : Math.max(1, Math.round(interval * 1.2));
      if (reps <= 0) reps = 1;
      card.due = dueMorning(now, interval);
    } else if (rating === "good") {
      if (reps <= 0) interval = 1;
      else if (reps === 1) interval = 3;
      else interval = Math.max(interval + 1, Math.round(interval * ease));
      reps += 1;
      ease = clamp(ease + 0.02, 1.3, 2.8);
      card.due = dueMorning(now, interval);
    } else if (rating === "easy") {
      if (reps <= 0) interval = 4;
      else interval = Math.max(interval + 1, Math.round(interval * ease * 1.3));
      reps += 1;
      ease = clamp(ease + 0.15, 1.3, 3);
      card.due = dueMorning(now, interval);
    } else {
      throw new Error("unknown rating");
    }
    card.ease = round2(ease);
    card.interval = interval;
    card.reps = reps;
    card.lapses = lapses;
    card.last = now;
    return card;
  }

  function previewIntervals(prev) {
    var now = Date.UTC(2026, 0, 1);
    return {
      again: "10 分鐘",
      hard: intervalLabel(gradeCard(prev, "hard", now).interval),
      good: intervalLabel(gradeCard(prev, "good", now).interval),
      easy: intervalLabel(gradeCard(prev, "easy", now).interval)
    };
  }

  function intervalLabel(days) {
    if (!days) return "10 分鐘";
    if (days === 1) return "1 天";
    return days + " 天";
  }

  function isNewCard(srs) {
    return !srs || srs.last == null;
  }

  function buildQueue(cards, srsMap, now, newSlots) {
    var due = [];
    var fresh = [];
    cards.forEach(function (card) {
      var s = srsMap[card.id];
      if (isNewCard(s)) fresh.push(card);
      else if ((s.due || 0) <= now) due.push(card);
    });
    due.sort(function (a, b) {
      return (srsMap[a.id].due || 0) - (srsMap[b.id].due || 0);
    });
    var slots = Math.max(0, newSlots | 0);
    return {
      dueCount: due.length,
      newAvailable: fresh.length,
      queue: due.concat(fresh.slice(0, slots))
    };
  }

  function nextDue(cards, srsMap, now) {
    var best = null;
    cards.forEach(function (card) {
      var s = srsMap[card.id];
      if (!s || s.last == null) return;
      if ((s.due || 0) > now && (best == null || s.due < best)) best = s.due;
    });
    return best;
  }

  function accuracy(stat) {
    if (!stat || !stat.attempts) return null;
    return Math.round((100 * (stat.correct || 0)) / stat.attempts);
  }

  function globalAccuracy(state) {
    var c = 0;
    var a = 0;
    var stats = state.scenarioStats || {};
    Object.keys(stats).forEach(function (k) {
      c += Number(stats[k].correct) || 0;
      a += Number(stats[k].attempts) || 0;
    });
    if (!a) return null;
    return Math.round((100 * c) / a);
  }

  var PRIORITY = {
    checkin: 1, security: 1, immigration: 1, customs: 1,
    "hotel-in": 1, restaurant: 1, directions: 1, taxi: 1,
    payment: 1, emergency: 1, health: 1, connect: 1
  };

  function buildPlan(scenarios, plan, today) {
    if (!plan || !plan.depart || !/^\d{4}-\d{2}-\d{2}$/.test(plan.depart)) {
      return { status: "empty" };
    }
    var days = diffDays(today, plan.depart);
    if (days < 0) {
      return { status: "past", days: days };
    }
    var start = plan.start && /^\d{4}-\d{2}-\d{2}$/.test(plan.start) ? plan.start : today;
    var offset = Math.max(0, diffDays(start, today));
    var list = scenarios.slice();
    var perDay;
    var note = "";
    if (days <= 2) {
      list = scenarios.filter(function (sc) { return PRIORITY[sc.id]; });
      if (!list.length) list = scenarios.slice(0, 12);
      perDay = Math.min(4, list.length);
      note = "出發很近，先練最常開口的情境。";
    } else {
      perDay = Math.max(1, Math.min(4, Math.ceil(scenarios.length / Math.max(days, 1))));
      if (perDay === 1) note = "一天一個主情境，加上聽力、口說和單字卡。";
      else note = "每天排 " + perDay + " 個情境，再加上聽力、口說和單字卡。";
    }
    var todayList = [];
    for (var i = 0; i < perDay; i++) {
      todayList.push(list[(offset * perDay + i) % list.length]);
    }
    var upcoming = [];
    for (var d = 0; d < Math.min(7, Math.max(days, 1)); d++) {
      var slice = [];
      for (var j = 0; j < perDay; j++) {
        slice.push(list[((offset + d) * perDay + j) % list.length]);
      }
      upcoming.push({ date: addDays(today, d), scenarios: slice });
    }
    return {
      status: "ok",
      days: days,
      perDay: perDay,
      note: note,
      today: todayList,
      upcoming: upcoming,
      minutes: plan.minutes || 20
    };
  }

  function icsStamp(date) {
    var d = date || new Date();
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + "T" +
      pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + "Z";
  }

  function buildIcs(opts) {
    var hour = clamp(Number(opts.hour) || 20, 0, 23);
    var minute = clamp(Number(opts.minute) || 0, 0, 59);
    var count = clamp(Number(opts.count) || 30, 1, 90);
    var start = opts.startISO;
    var dt = start.replace(/-/g, "") + "T" + pad(hour) + pad(minute) + "00";
    var uid = "teg-daily-" + start.replace(/-/g, "") + "-" + pad(hour) + pad(minute) + "@travel-english-go";
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Travel English GO//Study//ZH-Hant",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:" + uid,
      "DTSTAMP:" + icsStamp(new Date()),
      "DTSTART:" + dt,
      "DURATION:PT20M",
      "RRULE:FREQ=DAILY;COUNT:" + count,
      "SUMMARY:Travel English GO 每日練習",
      "DESCRIPTION:打開 Travel English GO，完成今天的聽力、單字卡和跟讀。進度存在你的裝置裡。",
      "BEGIN:VALARM",
      "TRIGGER:PT0M",
      "ACTION:DISPLAY",
      "DESCRIPTION:該練旅行英文了",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR"
    ];
    return lines.join("\r\n") + "\r\n";
  }

  function icsStart(today, hour, minute, now) {
    var start = today;
    var t = now || new Date();
    if (todayStr(t) === today && (t.getHours() > hour || (t.getHours() === hour && t.getMinutes() >= minute))) {
      start = addDays(today, 1);
    }
    return start;
  }

  function taskSnapshot(state) {
    var shadowDone = (state.daily.shadow || []).filter(Boolean).length;
    var answersDone = state.daily.answers >= state.settings.dailyGoal;
    var cardsDone = state.daily.cards >= state.settings.cardGoal;
    var shadowAll = shadowDone >= 5;
    var doneCount = (answersDone ? 1 : 0) + (cardsDone ? 1 : 0) + (shadowAll ? 1 : 0);
    return {
      shadowDone: shadowDone,
      answersDone: answersDone,
      cardsDone: cardsDone,
      shadowAll: shadowAll,
      doneCount: doneCount,
      allDone: doneCount === 3
    };
  }

  function xpForSpeech(score) {
    if (score >= 75) return 15;
    if (score >= 50) return 8;
    return 4;
  }

  function mastery(srs) {
    if (!srs || srs.last == null) return { key: "new", label: "新" };
    if ((srs.reps || 0) === 0) return { key: "again", label: "重來" };
    if ((srs.interval || 0) >= 21) return { key: "solid", label: "熟練" };
    if ((srs.interval || 0) >= 7) return { key: "familiar", label: "熟悉" };
    return { key: "learning", label: "學習中" };
  }

  root.TEG_ENGINE = {
    todayStr: todayStr,
    addDays: addDays,
    diffDays: diffDays,
    emptyDaily: emptyDaily,
    defaultState: defaultState,
    normalizeState: normalizeState,
    ensureToday: ensureToday,
    streak: streak,
    markStudied: markStudied,
    rank: rank,
    clampRate: clampRate,
    norm: norm,
    scoreSpeech: scoreSpeech,
    hasKw: hasKw,
    blankCard: blankCard,
    gradeCard: gradeCard,
    previewIntervals: previewIntervals,
    intervalLabel: intervalLabel,
    isNewCard: isNewCard,
    buildQueue: buildQueue,
    nextDue: nextDue,
    accuracy: accuracy,
    globalAccuracy: globalAccuracy,
    buildPlan: buildPlan,
    buildIcs: buildIcs,
    icsStart: icsStart,
    taskSnapshot: taskSnapshot,
    xpForSpeech: xpForSpeech,
    mastery: mastery,
    PRIORITY: PRIORITY
  };
})(typeof window !== "undefined" ? window : globalThis);
