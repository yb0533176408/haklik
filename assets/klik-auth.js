/* הקליק המנצח — התחברות בצד השרת.
   נטען בכל דף מיד אחרי assets/vendor/supabase.js.
   - שומר את אסימון ההתחברות (שהשרת נותן בכניסה/בהרשמה) ב-localStorage.
   - עוטף את supabase.createClient כך שכל בקשה למסד נושאת את האסימון בכותרת x-klik-token.
     השרת מזהה את המשתמש לפי האסימון בלבד (klik_uid), ולא לפי ת.ז. ששמורה בדפדפן. */
(function () {
  var URL = 'https://lpvmlngykdjxtmtngxes.supabase.co';
  var KEY = 'sb_publishable_a6LtvIii9oUxELsUWqk_gw_LjWRhcwL';
  var TOKEN = 'klik_token';

  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }

  function rpc(name, body) {
    var h = { 'apikey': KEY, 'Content-Type': 'application/json' };
    var t = get(TOKEN);
    if (t) h['x-klik-token'] = t;
    return fetch(URL + '/rest/v1/rpc/' + name, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)); });
  }

  var KlikAuth = {
    token: function () { return get(TOKEN); },
    userId: function () { return (function () { try { return sessionStorage.getItem('user_id_number'); } catch (e) { return null; } })() || get('user_id'); },
    /* אחרי כניסה/הרשמה מוצלחת */
    set: function (token, id, name) {
      try {
        localStorage.setItem(TOKEN, token);
        localStorage.setItem('user_id', id);
        if (name != null) localStorage.setItem('user_name', name);
        sessionStorage.setItem('user_id_number', id);
      } catch (e) {}
    },
    /* מנקה רק את פרטי ההתחברות — לא את רשימות השמות, הגדרות הניקוד ומסכי התודות שבמחשב */
    clear: function () {
      try {
        localStorage.removeItem(TOKEN); localStorage.removeItem('user_id'); localStorage.removeItem('user_name');
        sessionStorage.removeItem('user_id_number'); sessionStorage.removeItem('user_id');
      } catch (e) {}
    },
    logout: function (to) {
      var done = function () { KlikAuth.clear(); location.href = to || 'login.html'; };
      if (!get(TOKEN)) return done();
      rpc('klik_logout').then(done, done);
    },
    /* בדיקה מול השרת שהאסימון עדיין בתוקף. בלי רשת — לא מנתקים (המשחק חייב להמשיך לרוץ). */
    verify: function () {
      if (!get(TOKEN)) return Promise.resolve(null);
      return rpc('klik_whoami').then(function (me) {
        if (!me) return null;
        try {
          localStorage.setItem('user_id', me.id_number);
          localStorage.setItem('user_name', me.user_name);
          sessionStorage.setItem('user_id_number', me.id_number);
        } catch (e) {}
        return me;
      }, function () { return undefined; });   // undefined = לא ידוע (תקלת רשת)
    },
    rpc: rpc,
    /* שאלה בלי "חור" באמצע (תשובה 3 ריקה ו-4 מלאה): מצופפים את התשובות ומעדכנים את מספר הנכונה.
       אחרת המספור על המסך ובטלפון לא תאם את התשובה הנכונה השמורה. משנה את האובייקט ומחזיר אותו. */
    packAnswers: function (q) {
      if (!q) return q;
      var keys = ['ans1', 'ans2', 'ans3', 'ans4', 'ans5', 'ans6'];
      if (!keys.some(function (k) { return k in q; })) return q;
      var vals = keys.map(function (k) { var v = q[k]; return (v == null || String(v).trim() === '') ? null : v; });
      var packed = vals.filter(function (v) { return v !== null; });
      var ca = parseInt(q.correct_answer, 10);
      if (!isNaN(ca) && ca >= 1 && ca <= 6 && vals[ca - 1] !== null) {
        q.correct_answer = vals.slice(0, ca).filter(function (v) { return v !== null; }).length;
      }
      keys.forEach(function (k, i) { q[k] = i < packed.length ? packed[i] : null; });
      return q;
    }
  };
  window.KlikAuth = KlikAuth;

  // כל חיבור למסד נושא את האסימון (נקרא מחדש בכל בקשה, כך שכניסה/יציאה תופסות מיד)
  var sb = window.supabase;
  if (sb && sb.createClient && !sb.__klikWrapped) {
    var orig = sb.createClient;
    sb.createClient = function (url, key, opts) {
      opts = opts || {};
      opts.global = opts.global || {};
      var baseFetch = opts.global.fetch || function (i, n) { return window.fetch(i, n); };
      opts.global.fetch = function (input, init) {
        var t = get(TOKEN);
        if (t) {
          init = init || {};
          var h = new Headers(init.headers || (input && input.headers) || undefined);
          h.set('x-klik-token', t);
          init.headers = h;
        }
        return baseFetch(input, init);
      };
      return orig.call(this, url, key, opts);
    };
    sb.__klikWrapped = true;
  }
})();
