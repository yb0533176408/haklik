/* הקליק המנצח — התחברות בצד השרת.
   נטען בכל דף מיד אחרי assets/klik-db.js.
   - שומר את אסימון ההתחברות (שהשרת נותן בכניסה/בהרשמה) ב-localStorage; klik-db.js שולח אותו בכל בקשה.
     השרת מזהה את המשתמש לפי האסימון בלבד, ולא לפי ת.ז. ששמורה בדפדפן. */
(function () {
  var TOKEN = 'klik_token';

  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }

  /* מחזיר את תוצאת הפונקציה עצמה; תקלה (רשת/שרת) = Promise שנדחה */
  function rpc(name, body) {
    return window.supabase.createClient().rpc(name, body || {}).then(function (r) {
      if (r.error) throw new Error(r.error.message || 'rpc error');
      return r.data;
    });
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
})();
