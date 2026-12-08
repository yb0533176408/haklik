/* הקליק המנצח — חיבור הדפים לשרת ב-Cloudflare (במקום ספריית Supabase).
   חושף window.supabase.createClient עם אותו ממשק שהדפים כבר משתמשים בו:
   from(...).select/insert/update/upsert/delete + eq/neq/gt/gte/lt/lte/like/ilike/in/is + order/limit/range/single/maybeSingle,
   rpc(name, args), storage.from(...).upload/getPublicUrl, ו-channel (ריק — הדפים מתעדכנים בבדיקה מחזורית).
   כל בקשה נושאת את אסימון ההתחברות (localStorage klik_token) בכותרת x-klik-token. */
(function () {
  var h = location.hostname;
  var API = (location.protocol.indexOf('http') === 0 && (/\.pages\.dev$/.test(h) || h === 'localhost' || h === '127.0.0.1'))
    ? location.origin + '/api' : 'https://haklik.pages.dev/api';

  function token() { try { return localStorage.getItem('klik_token') || ''; } catch (e) { return ''; } }
  function headers(type) {
    var x = { 'Content-Type': type || 'application/json' };
    var t = token();
    if (t) x['x-klik-token'] = t;
    return x;
  }
  function call(path, body, type) {
    return fetch(API + path, { method: 'POST', headers: headers(type), body: body })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (j) {
          if (j && typeof j === 'object' && ('data' in j || 'error' in j)) return { data: j.data === undefined ? null : j.data, error: j.error || null };
          return { data: null, error: { message: 'HTTP ' + r.status, code: String(r.status) } };
        });
      }, function (e) { return { data: null, error: { message: String(e && e.message || e), code: 'network' } }; });
  }

  function Query(table) {
    this.q = { table: table, op: 'select', columns: '*', filters: [], order: [] };
    this.one = null;      // 'single' | 'maybe'
    this.p = null;
  }
  var P = Query.prototype;
  P.select = function (cols) { if (this.q.op === 'select') this.q.columns = cols || '*'; return this; };
  P.insert = function (v) { this.q.op = 'insert'; this.q.values = v; return this; };
  P.upsert = function (v, o) { this.q.op = 'upsert'; this.q.values = v; if (o && o.onConflict) this.q.onConflict = o.onConflict; return this; };
  P.update = function (v) { this.q.op = 'update'; this.q.values = v; return this; };
  P['delete'] = function () { this.q.op = 'delete'; return this; };
  ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in'].forEach(function (op) {
    P[op] = function (col, val) { this.q.filters.push([col, op, val]); return this; };
  });
  P.order = function (col, o) {
    o = o || {};
    this.q.order.push([col, o.ascending !== false, o.nullsFirst === undefined ? null : !!o.nullsFirst]);
    return this;
  };
  P.limit = function (n) { this.q.limit = n; return this; };
  P.range = function (a, b) { this.q.offset = a; this.q.limit = b - a + 1; return this; };
  P.single = function () { this.one = 'single'; return this; };
  P.maybeSingle = function () { this.one = 'maybe'; return this; };
  P.run = function () {
    if (this.p) return this.p;
    var one = this.one;
    this.p = call('/db', JSON.stringify(this.q)).then(function (r) {
      if (r.error || !one) return r;
      var rows = Array.isArray(r.data) ? r.data : [];
      if (rows.length === 1) return { data: rows[0], error: null };
      if (!rows.length && one === 'maybe') return { data: null, error: null };
      return { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } };
    });
    return this.p;
  };
  P.then = function (ok, bad) { return this.run().then(ok, bad); };
  P['catch'] = function (bad) { return this.run()['catch'](bad); };
  P['finally'] = function (f) { return this.run()['finally'](f); };

  function Channel() {}
  Channel.prototype.on = function () { return this; };
  Channel.prototype.subscribe = function () { return this; };
  Channel.prototype.unsubscribe = function () { return Promise.resolve('ok'); };

  var client = {
    from: function (t) { return new Query(t); },
    rpc: function (name, args) { return call('/rpc/' + encodeURIComponent(name), JSON.stringify(args || {})); },
    storage: {
      from: function () {
        return {
          upload: function (name, blob) {
            return call('/media/' + encodeURIComponent(name), blob, (blob && blob.type) || 'image/jpeg');
          },
          getPublicUrl: function (name) { return { data: { publicUrl: 'https://haklik.pages.dev/api/media/' + encodeURIComponent(name) } }; }
        };
      }
    },
    channel: function () { return new Channel(); },
    removeChannel: function () { return Promise.resolve('ok'); }
  };

  window.KLIK_API = API;
  window.supabase = { createClient: function () { return client; } };
})();
