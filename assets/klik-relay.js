/* הקליק המנצח — מסך תצוגה במחשב אחר.
   חלון המפעיל ומסך התצוגה מדברים דרך localStorage (אירועי storage), וזה עובד רק באותו מחשב.
   הקובץ הזה מעביר את אותן הודעות דרך השרת (/api/live/<קוד המשחק>), כך שאף דף משחק לא צריך להשתנות:
   - בחלון המפעיל (game-live / operator-lobby / poll-screen / leaderboard, לא במצב projection):
     כל כתיבה ל-localStorage נשלחת לשרת, אבל רק כשמסך מרוחק מחובר (הוא שולח __hello ודופק כל 10 שניות).
     כשמסך מתחבר נשלחת תמונת מצב של כל המפתחות (שמות, ניקוד, תודות, המשחק הנוכחי...).
     הודעות שהמסך מחזיר (מצב וידאו, מקשים) נכתבות ל-localStorage של המפעיל עם אירוע storage, כאילו הגיעו מחלון הקרנה רגיל.
   - במסך המרוחק (projection.html?remote=<קוד>): המעטפת מושכת הודעות וכותבת אותן ל-localStorage.
     הדף שבתוך ה-iframe מקבל אירוע storage רגיל, ומה שהוא כותב מגיע למעטפת כאירוע storage ונשלח למפעיל.
   שני הצדדים מחוברים לאותו חשבון (בעל המשחק). */
(function () {
  if (window.KlikRelay) return;

  // מפתחות שלא עוברים: התחברות, הגדרות של המחשב הזה, הסימולטורים
  var DENY = /^(klik_token|user_id|user_name|user_id_number|klikLevel|glLevel\w*|game_volume|sim_\w*|simx_\w*|klik_relay\w*|sb-.*)$/;
  var allowed = function (k) { return typeof k === "string" && k !== "" && k.indexOf("__") !== 0 && !DENY.test(k); };
  var api = function () { return window.KLIK_API || "https://haklik.pages.dev/api"; };
  var token = function () { try { return localStorage.getItem("klik_token") || ""; } catch (e) { return ""; } };
  var rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;

  function request(method, code, query, body, keepalive) {
    var opts = { method: method, cache: "no-store", headers: { "x-klik-token": token() } };
    if (body) {
      opts.headers["content-type"] = "application/json";
      opts.body = JSON.stringify(body);
      if (keepalive && opts.body.length < 60000) opts.keepalive = true;
    }
    return fetch(api() + "/live/" + encodeURIComponent(code) + (query || ""), opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || ("http " + r.status)); e.status = r.status; throw e; }
        return j;
      });
    });
  }
  var post = function (code, side, msgs, keepalive) { return request("POST", code, "", { side: side, msgs: msgs }, keepalive); };
  // since=null: התחלה (רק המונה הנוכחי, בלי היסטוריה)
  var pull = function (code, side, since) { return request("GET", code, "?side=" + side + (since == null ? "" : "&since=" + since)); };

  /* ---------- חלון המפעיל ---------- */
  /* הקוד נקרא בכל סבב: בלובי הוא נקבע רק אחרי שהדף נטען, ומשחק אחר = מתחילים מחדש */
  function currentCode() {
    var c = "";
    try { c = sessionStorage.getItem("current_game_number") || localStorage.getItem("current_game_number") || ""; } catch (e) {}
    return /^\d+$/.test(c) ? c : "";
  }
  function operator() {
    var KEY = "klik_relay";
    var code = "", st = { code: "", since: null, active: 0 };
    try { st = JSON.parse(sessionStorage.getItem(KEY) || "null") || st; } catch (e) {}
    var save = function () { try { rawSet.call(sessionStorage, KEY, JSON.stringify(st)); } catch (e) {} };
    var connected = function () { return Date.now() < st.active; };
    var queue = [], timer = null, stopped = false;

    function flush(keepalive) {
      timer = null;
      if (!queue.length) return;
      post(code, "op", queue.splice(0, queue.length), keepalive).catch(function () {});
    }
    function enqueue(k, v) {
      if (stopped || !connected() || !allowed(k)) return;
      queue.push({ k: k, v: v });
      if (!timer) timer = setTimeout(flush, 50);
    }
    Storage.prototype.setItem = function (k, v) {
      rawSet.call(this, k, v);
      if (this === window.localStorage) enqueue(String(k), String(v));
    };
    Storage.prototype.removeItem = function (k) {
      rawRemove.call(this, k);
      if (this === window.localStorage) enqueue(String(k), null);
    };
    // מעבר דף (למשל מהשאלות ללוח המובילים): מה שנכתב רגע לפני כן חייב לצאת
    window.addEventListener("pagehide", function () { flush(true); });

    /* הודעה שהגיעה מהמסך: כותבים ומפעילים אירוע storage בחלון הזה (חלונות אחרים במחשב מקבלים אירוע רגיל) */
    function apply(k, v) {
      var old = localStorage.getItem(k);
      if (old === v) return;
      if (v == null) rawRemove.call(localStorage, k); else rawSet.call(localStorage, k, v);
      try { window.dispatchEvent(new StorageEvent("storage", { key: k, oldValue: old, newValue: v, storageArea: localStorage, url: location.href })); } catch (e) {}
    }
    function snapshot() {
      var msgs = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!allowed(k)) continue;
        var v = localStorage.getItem(k);
        if (v != null && v.length <= 100000) msgs.push({ k: k, v: v });
      }
      var chunks = [];
      while (msgs.length) chunks.push(msgs.splice(0, 200));
      chunks.push([{ k: "__snap", v: String(Date.now()) }]);   // סימן למסך שתמונת המצב הושלמה
      return chunks.reduce(function (p, c) { return p.then(function () { return post(code, "op", c); }); }, Promise.resolve());
    }

    function poll() {
      if (stopped) return;
      code = currentCode();
      if (!code) { setTimeout(poll, 2000); return; }
      if (st.code !== code) { st = { code: code, since: null, active: 0 }; queue = []; }
      pull(code, "op", st.since).then(function (j) {
        var first = st.since == null;
        st.since = j.last || 0;
        var hello = false;
        (j.msgs || []).forEach(function (m) {
          if (m.k === "__hello" || m.k === "__hb") { st.active = Date.now() + 35000; if (m.k === "__hello") hello = true; }
          else if (allowed(m.k)) apply(m.k, m.v);
        });
        save();
        if (first) return;
        if (hello) return snapshot();
      }).then(function () {
        setTimeout(poll, connected() ? 700 : 3000);
      }, function (e) {
        // לא מחובר / המשחק לא שלך (או עוד לא נוצר): מנסים שוב לאט
        setTimeout(poll, e && (e.status === 401 || e.status === 403) ? 20000 : 3000);
      });
    }
    poll();
    return { connected: connected };
  }

  /* ---------- המסך המרוחק (המעטפת של projection.html) ---------- */
  function screen(code, handlers) {
    handlers = handlers || {};
    var since = null, ready = false, stopped = false, applied = {};
    var queue = [], timer = null, lastVid = 0, vidPending = null;

    function flush() {
      timer = null;
      if (queue.length) post(code, "scr", queue.splice(0, queue.length)).catch(function () {});
    }
    function send(k, v) {
      queue.push({ k: k, v: v });
      if (!timer) timer = setTimeout(flush, 50);
    }
    // מה שהדף שבתוך ה-iframe כותב מגיע לכאן כאירוע storage, ונשלח למפעיל
    window.addEventListener("storage", function (e) {
      if (!ready || e.storageArea !== localStorage || !allowed(e.key)) return;
      if (e.key in applied && applied[e.key] === e.newValue) return;   // זה מה שהגיע מהמפעיל, לא מחזירים
      if (/vid_status/.test(e.key)) {   // מצב הווידאו נשלח כמה פעמים בשנייה: מספיק פעם בשנייה
        vidPending = { k: e.key, v: e.newValue };
        var wait = 1000 - (Date.now() - lastVid);
        if (wait <= 0) { lastVid = Date.now(); send(vidPending.k, vidPending.v); vidPending = null; }
        else setTimeout(function () { if (vidPending) { lastVid = Date.now(); send(vidPending.k, vidPending.v); vidPending = null; } }, wait);
        return;
      }
      send(e.key, e.newValue);
    });

    function apply(m) {
      if (m.k === "__snap") { if (!ready) { ready = true; if (handlers.ready) handlers.ready(); } return; }
      if (!allowed(m.k)) return;
      applied[m.k] = m.v;
      try { if (m.v == null) rawRemove.call(localStorage, m.k); else rawSet.call(localStorage, m.k, m.v); } catch (e) {}
    }
    function fail(e) {
      stopped = true;
      if (handlers.error) handlers.error(e && e.status === 401 ? "not_logged_in" : e && e.status === 403 ? "not_owner" : "error");
    }
    var hello = function () { return post(code, "scr", [{ k: "__hello", v: String(Date.now()) }]); };

    function poll() {
      if (stopped) return;
      pull(code, "scr", since).then(function (j) {
        since = j.last || since || 0;
        (j.msgs || []).forEach(apply);
        if (handlers.alive) handlers.alive();
      }).catch(function (e) {
        if (e && (e.status === 401 || e.status === 403)) return fail(e);
        if (handlers.offline) handlers.offline();
      }).then(function () { if (!stopped) setTimeout(poll, 400); });
    }

    // שאריות ממשחק קודם במחשב הזה (שאלה, טקס, דף ההקרנה) לא יבלבלו: תמונת המצב של המפעיל תביא את הנוכחיות
    try {
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (/^(zxc_|asd_|qwe_|klik_final|klik_key|klik_proj_page)/.test(k)) rawRemove.call(localStorage, k);
      }
    } catch (e) {}
    pull(code, "scr", null).then(function (j) {
      since = j.last || 0;
      return hello();
    }).then(function () {
      poll();
      // המפעיל בודק אם יש מסך רק כל 3 שניות; אם תמונת המצב לא הגיעה, שולחים שוב
      var retry = setInterval(function () { if (ready || stopped) clearInterval(retry); else hello().catch(function () {}); }, 8000);
      setInterval(function () { if (!stopped) post(code, "scr", [{ k: "__hb", v: String(Date.now()) }]).catch(function () {}); }, 10000);
    }).catch(function (e) {
      if (e && (e.status === 401 || e.status === 403)) fail(e);
      else if (handlers.error) handlers.error("error");
    });
  }

  window.KlikRelay = { operator: operator, screen: screen, allowed: allowed };

  // חלון מפעיל: מפעילים מעצמנו. במצב הקרנה (חלון הקרנה רגיל או iframe של המסך המרוחק) לא.
  var projection = /[?&]mode=projection(&|$)/.test(location.search) || location.hash === "#projection" || window.self !== window.top;
  if (!projection && !/projection(\.html)?$/.test(location.pathname) && token()) window.KlikRelay.op = operator();
})();
