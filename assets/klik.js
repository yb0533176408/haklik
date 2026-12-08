/*
 * klik.js — העיצוב והנוחות של "הקליק המנצח":
 * לוגו, רקע תלת־ממדי, פתיחה, מסך מנצח, מסך תודות וכפתור "הצעד הבא".
 * נטען אחרי tunnel.js ו-thanks.js.
 */
(() => {
  "use strict";

  /* ===== כאן מחליפים את השם ===== */
  const BRAND = { name: "הקליק המנצח", phone: "073-351-5989" };

  const SCRIPT = '"Guttman Mantova-Decor", "Guttman Mantova", "FrankRuehl", "David", serif';
  const PROJECTION = window.self !== window.top ||
    new URLSearchParams(location.search).get("mode") === "projection" || location.hash === "#projection";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const make = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const fontReady = document.fonts
    ? Promise.race([document.fonts.load('100px "Guttman Mantova-Decor"', "אבג").catch(() => {}), new Promise((r) => setTimeout(r, 1500))])
    : Promise.resolve();

  document.documentElement.classList.add("klik");

  /* ---------- הלוגו: כפתור לחיצה זוהר ---------- */
  // press: 0..1 עד כמה הכפתור לחוץ; wave: 0..1 התקדמות גל האור (או -1)
  function drawButton(g, cx, cy, r, press = 0, wave = -1) {
    g.save();
    g.translate(cx, cy);
    if (wave >= 0 && wave <= 1) {
      for (let i = 0; i < 3; i++) {
        const p = wave - i * 0.16;
        if (p <= 0) continue;
        g.beginPath(); g.arc(0, 0, r * (1.15 + p * 1.1), 0, Math.PI * 2);
        g.lineWidth = r * 0.07 * (1 - p); g.strokeStyle = `rgba(${i % 2 ? "140,200,255" : "255,216,103"},${(1 - p) * 0.9})`; g.stroke();
      }
    }
    // קשתות "לחיצה" משני הצדדים
    g.lineCap = "round";
    for (const side of [0, Math.PI]) {
      for (let i = 0; i < 2; i++) {
        g.beginPath(); g.arc(0, 0, r * (1.28 + i * 0.22), side - 0.55 + i * 0.07, side + 0.55 - i * 0.07);
        g.lineWidth = r * (0.075 - i * 0.025); g.strokeStyle = i ? "#8cc4ffaa" : "#ffe489"; g.stroke();
      }
    }
    const glow = g.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 1.7);
    glow.addColorStop(0, "rgba(70,150,255,.55)"); glow.addColorStop(1, "rgba(70,150,255,0)");
    g.fillStyle = glow; g.beginPath(); g.arc(0, 0, r * 1.7, 0, Math.PI * 2); g.fill();
    // טבעת זהב
    const gold = g.createLinearGradient(-r, -r, r, r);
    gold.addColorStop(0, "#fff6cf"); gold.addColorStop(0.35, "#ffd867"); gold.addColorStop(0.65, "#a9761a"); gold.addColorStop(1, "#ffe9a3");
    g.fillStyle = gold; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#06103a"; g.beginPath(); g.arc(0, 0, r * 0.84, 0, Math.PI * 2); g.fill();
    // הכפתור עצמו: כשלוחצים הוא שוקע ומתבהר
    const down = press * r * 0.07;
    const dome = g.createRadialGradient(-r * 0.25, -r * 0.35 + down, r * 0.05, 0, down, r * 0.78);
    dome.addColorStop(0, press > 0.5 ? "#e8f6ff" : "#a9dcff"); dome.addColorStop(0.35, "#2f8bff"); dome.addColorStop(1, "#0a2472");
    g.fillStyle = dome; g.beginPath(); g.arc(0, down, r * (0.76 - press * 0.03), 0, Math.PI * 2); g.fill();
    // ברק (מהירות)
    g.translate(0, down); g.scale(r / 100, r / 100);
    g.beginPath(); g.moveTo(12, -52); g.lineTo(-26, 8); g.lineTo(-3, 8); g.lineTo(-13, 52); g.lineTo(28, -12); g.lineTo(3, -12); g.closePath();
    g.shadowColor = "rgba(255,255,255,.9)"; g.shadowBlur = 18; g.fillStyle = "#fffdf0"; g.fill();
    g.restore();
  }

  function goldText(g, text, x, y, size, maxWidth) {
    g.save();
    g.direction = "rtl"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.font = `${size}px ${SCRIPT}`;
    const wide = g.measureText(text).width;
    if (wide > maxWidth) { size = Math.floor((size * maxWidth) / wide); g.font = `${size}px ${SCRIPT}`; }
    g.shadowColor = "rgba(0,0,30,.9)"; g.shadowBlur = size * 0.12;
    g.lineWidth = size * 0.1; g.strokeStyle = "#06103a"; g.strokeText(text, x, y);
    g.shadowBlur = 0;
    const gold = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    gold.addColorStop(0, "#fffdf0"); gold.addColorStop(0.5, "#ffe489"); gold.addColorStop(0.8, "#e8ab2a"); gold.addColorStop(1, "#fff0b8");
    g.fillStyle = gold; g.fillText(text, x, y);
    g.restore();
  }

  let logoData = null;
  function logoURL() {
    if (logoData) return logoData;
    const c = make(1000, 900), g = c.getContext("2d");
    drawButton(g, 500, 335, 205, 0, -1);
    goldText(g, BRAND.name, 500, 730, 190, 960);
    return (logoData = c.toDataURL("image/png"));
  }

  /* ---------- כרטיסים שרצים בתוך המנהרה (בלי תמונות של אנשים) ---------- */
  function frameCard(i, lines, picture) {
    const c = make(1280, 720), g = c.getContext("2d");
    const [a, b] = [["#1d4fc4", "#06103a"], ["#0f6f9e", "#041a3c"], ["#3a2f9e", "#0a0a38"]][i % 3];
    const back = g.createLinearGradient(0, 0, 1280, 720);
    back.addColorStop(0, a); back.addColorStop(1, b);
    g.fillStyle = back; g.fillRect(0, 0, 1280, 720);
    if (picture === "logo") {
      drawButton(g, 640, 260, 150, 0, -1);
      goldText(g, BRAND.name, 640, 590, 160, 1160);
    } else if (picture === "mark") {
      goldText(g, "?", 640, 370, 520, 1100);
    } else {
      goldText(g, lines[0] || "", 640, lines[1] ? 270 : 360, 170, 1160);
      if (lines[1]) goldText(g, lines[1], 640, 500, 150, 1160);
    }
    return c;
  }
  function frames(info) {
    const texts = [
      ["מי הראשון?"], ["התקשרו עכשיו", BRAND.phone], ["חושבים", "ולוחצים"],
      info.game ? [info.game] : ["בהצלחה!"], info.code ? ["קוד משחק", String(info.code)] : ["מוכנים?"], ["כל שנייה", "קובעת"],
    ];
    const list = [];
    texts.forEach((t, i) => {
      list.push(frameCard(i, t));
      list.push(frameCard(i + 1, [], i % 2 ? "mark" : "logo"));
    });
    return list;
  }

  /* ---------- הרקע ---------- */
  const FACTORS = [1, 0.8, 0.64, 0.5, 0.4, 0.32];
  const quality = { level: Math.min(FACTORS.length - 1, Math.max(0, Number(localStorage.getItem("klikLevel")) || 0)), bad: 0, good: 0, failed: -1 };
  function dims(level) {
    const k = Math.min(window.devicePixelRatio || 1, 2);
    const fit = Math.max((innerWidth * k) / 16, (innerHeight * k) / 9);
    const unit = Math.max(20, Math.round(Math.min(fit, 120) * FACTORS[level]));   // תקרה 1920x1080
    return [unit * 16, unit * 9];
  }

  let backgroundStarted = false;
  /* opts: dim (0..1) כמה להכהות, paused() = true עוצר את הציור (למשל בזמן סרטון), info {game, code}
     התלת־ממד רץ רק בחלון ההקרנה; בחלון המפעיל נשאר רקע כחול קבוע כדי לא להכביד על המחשב. */
  async function background(opts = {}) {
    if (backgroundStarted) return;
    backgroundStarted = true;
    const host = document.createElement("div");
    host.id = "klik-bg";
    host.innerHTML = `<div class="kb-shade" style="opacity:${opts.dim ?? 0.35}"></div>`;
    document.body.prepend(host);
    if (!(PROJECTION || opts.always) || !window.makeTunnel) return;
    let tunnel;
    try {
      await fontReady;
      window.VOTE_LOGO = logoURL();
      tunnel = window.makeTunnel();
      await tunnel.ready;
      tunnel.setLabels([BRAND.name, "מי יודע?", "ראשונים", "בהצלחה", "חידון", "ריכוז"]);
      tunnel.setImages(frames(opts.info || {}));
      // קוד המשחק מגיע מהמפעיל אחרי שהרקע כבר נבנה (ובהתחלה עלול להיות של המשחק הקודם): מעדכנים את הכרטיסים
      const info = Object.assign({}, opts.info);
      window.addEventListener("storage", (e) => {
        if (e.key !== "asd_code" || !e.newValue) return;
        try { const c = JSON.parse(e.newValue).code; if (c && String(c) !== String(info.code)) { info.code = c; tunnel.setImages(frames(info)); } } catch (_) {}
      });
    } catch (e) { console.warn("klik: אין תלת־ממד", e); return; }   // נשאר הרקע הכחול
    const canvas = tunnel.canvas;
    canvas.className = "kb-canvas";
    host.prepend(canvas);

    let last = 0, from = 0, n = 0, paused = false, checked = 0;
    const start = performance.now();
    const frame = (now) => {
      requestAnimationFrame(frame);
      if (now - checked > 400) { checked = now; paused = !!(opts.paused && opts.paused()); }
      if (paused || now - last < 30) return;      // 30 תמונות בשנייה
      const gap = now - last;
      last = now;
      tunnel.size(...dims(quality.level));
      tunnel.draw((now - start) / 1000, 0, 0, false);
      if (!from || gap > 700) { from = now + 1500; n = 0; return; }
      if (now < from) return;
      n++;
      if (now - from < 2000) return;
      const fps = (n * 1000) / (now - from);
      from = now; n = 0;
      if (fps < 25) {
        quality.good = 0;
        if (++quality.bad >= 2 && quality.level < FACTORS.length - 1) { quality.failed = quality.level; quality.level++; quality.bad = 0; }
      } else {
        quality.bad = 0;
        if (fps > 29 && ++quality.good >= 3 && quality.level > 0 && quality.level - 1 > quality.failed) { quality.level--; quality.good = 0; }
      }
      localStorage.setItem("klikLevel", quality.level);
    };
    requestAnimationFrame(frame);
  }

  /* ---------- שם שנכתב אות אחרי אות, עם קו זהב סביב כל אות ---------- */
  function ink(canvas, name, { size, maxWidth, delay = 0 }) {
    const g = canvas.getContext("2d"), chars = [...name];
    const rtl = /[֐-׿]/.test(name);       // מספר טלפון נכתב משמאל לימין
    const setup = (ctx) => {
      ctx.direction = rtl ? "rtl" : "ltr"; ctx.textAlign = rtl ? "right" : "left"; ctx.textBaseline = "alphabetic";
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.font = `${size}px ${SCRIPT}`;
      ctx.letterSpacing = size * 0.07 + "px";
    };
    setup(g);
    const wide = g.measureText(name).width;
    if (wide > maxWidth) { size = Math.floor((size * maxWidth) / wide); setup(g); }
    const box = g.measureText(name), pad = Math.round(size * 0.24);
    const W = Math.ceil(box.width + pad * 2), H = Math.ceil(box.actualBoundingBoxAscent + box.actualBoundingBoxDescent + pad * 2);
    const ratio = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    setup(g);
    const base = pad + box.actualBoundingBoxAscent;
    const before = chars.map((_, i) => g.measureText(chars.slice(0, i).join("")).width);
    const edge = Math.round(size * 0.22);

    const sprite = (w, draw) => {
      const c = make(Math.round(w * ratio), canvas.height), s = c.getContext("2d");
      s.setTransform(ratio, 0, 0, ratio, 0, 0);
      setup(s);
      draw(s, rtl ? w - edge : edge);
      return c;
    };
    const letters = chars.map((ch, i) => {
      if (ch === " ") return null;
      const cw = g.measureText(ch).width, w = cw + edge * 2;
      const ring = sprite(w, (s, x) => {
        const line = (width, color) => { s.lineWidth = width; s.strokeStyle = color; s.strokeText(ch, x, base); };
        line(size * 0.2, "#2f7bff29"); line(size * 0.15, "#ffb92e33"); line(size * 0.115, "#ffe489");
        s.globalCompositeOperation = "destination-out";
        line(size * 0.07, "#000"); s.fillStyle = "#000"; s.fillText(ch, x, base);
        s.globalCompositeOperation = "source-over";
        line(size * 0.07, "#06103acc");
      });
      const body = sprite(w, (s, x) => {
        const gold = s.createLinearGradient(0, pad, 0, H - pad);
        gold.addColorStop(0, "#fffdf0"); gold.addColorStop(0.45, "#ffe489"); gold.addColorStop(0.75, "#e8ab2a"); gold.addColorStop(1, "#fff0b8");
        s.fillStyle = gold; s.fillText(ch, x, base);
        s.lineWidth = Math.max(1, size * 0.008); s.strokeStyle = "#fffbe6"; s.strokeText(ch, x, base);
      });
      const left = rtl ? W - pad - before[i] - cw - edge : pad + before[i] - edge;
      return { ring, body, w, x: left, cx: left + edge + cw / 2, cy: base - size * 0.3 };
    });

    const STEP = Math.min(0.17, 2.4 / chars.length), TRACE = 0.9, END = STEP * chars.length + TRACE;
    const paint = (t) => {
      g.clearRect(0, 0, W, H);
      letters.forEach((l, i) => {
        const p = clamp01((t - i * STEP) / TRACE);
        if (!l || !p) return;
        g.save();
        if (p < 1) { g.beginPath(); g.moveTo(l.cx, l.cy); g.arc(l.cx, l.cy, size * 1.4, -Math.PI / 2, -Math.PI / 2 - p * Math.PI * 2, true); g.closePath(); g.clip(); }
        g.drawImage(l.ring, l.x, 0, l.w, H);
        g.restore();
        g.globalAlpha = 0.12 + 0.88 * clamp01((p - 0.45) / 0.55);
        g.drawImage(l.body, l.x, 0, l.w, H);
        g.globalAlpha = 1;
      });
    };
    const start = performance.now() + delay * 1000;
    const frame = (now) => {
      if (!canvas.isConnected) return;
      const t = (now - start) / 1000;
      paint(Math.max(0, Math.min(t, END)));
      if (t < END) requestAnimationFrame(frame);
    };
    paint(0);
    requestAnimationFrame(frame);
    // רשת ביטחון: חלון ברקע עוצר אנימציות — השם יופיע בכל מקרה
    setTimeout(() => { if (canvas.isConnected) paint(END); }, (delay + END) * 1000 + 300);
  }

  /* ---------- פתיחה: הכפתור נוחת, נלחץ, והשם נכתב ---------- */
  function logoIntro(host) {
    host.innerHTML = `<div class="kl-logo"><canvas class="kl-btn"></canvas><canvas class="kl-ink" role="img" aria-label="${esc(BRAND.name)}"></canvas></div>`;
    const btn = host.querySelector(".kl-btn"), name = host.querySelector(".kl-ink"), g = btn.getContext("2d");
    const presses = [];   // לחיצות יזומות (pulse)
    const start = performance.now();
    let last = 0;
    const frame = (now) => {
      if (!btn.isConnected) return;
      requestAnimationFrame(frame);
      if (now - last < 30) return;
      last = now;
      const side = Math.round(Math.min(innerHeight * 0.44, innerWidth * 0.5)) || 400;
      if (btn.width !== side) { btn.width = btn.height = side; }
      const t = (now - start) / 1000;
      const land = clamp01(t / 0.9), ease = 1 - Math.pow(1 - land, 3);
      // לחיצה בשנייה 1.2 ואז כל 3.2 שניות
      let since = t < 1.2 ? -1 : (t - 1.2) % 3.2;
      for (const p of presses) { const d = (now - p) / 1000; if (d >= 0 && d < 1.4) since = d; }
      const press = since >= 0 && since < 0.35 ? Math.sin((since / 0.35) * Math.PI) : 0;
      const wave = since >= 0.12 && since < 1.4 ? (since - 0.12) / 1.28 : -1;
      g.clearRect(0, 0, side, side);
      g.save();
      g.globalAlpha = ease;
      g.translate(side / 2, side / 2);
      g.scale(2.2 - 1.2 * ease, 2.2 - 1.2 * ease);
      drawButton(g, 0, 0, side * 0.23, press, wave);
      g.restore();
    };
    requestAnimationFrame(frame);
    fontReady.then(() => ink(name, BRAND.name, { size: Math.round(innerHeight * 0.17) || 120, maxWidth: innerWidth * 0.86, delay: 1.35 }));
    return { pulse() { presses.push(performance.now()); } };
  }

  /* ---------- קרני אור ---------- */
  function beams() {
    const res = 768;
    const layer = ([many, width, color, alpha, reach]) => {
      const c = make(res, res), g = c.getContext("2d"), r = res / 2;
      g.translate(r, r);
      for (let i = 0; i < many; i++) {
        const a = (i / many) * Math.PI * 2 + Math.sin(i * 7.3) * 0.08, long = r * reach * (0.72 + 0.28 * Math.abs(Math.sin(i * 3.1)));
        const fade = g.createRadialGradient(0, 0, 0, 0, 0, long);
        fade.addColorStop(0, `rgba(${color},0)`); fade.addColorStop(0.16, `rgba(${color},${alpha})`); fade.addColorStop(0.5, `rgba(${color},${alpha * 0.55})`); fade.addColorStop(1, `rgba(${color},0)`);
        g.fillStyle = fade;
        const wide = width * (0.5 + Math.abs(Math.sin(i * 5.7)));
        for (const k of [1, 0.6, 0.25]) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, long, a - wide * k, a + wide * k); g.closePath(); g.fill(); }
      }
      return c;
    };
    return [layer([16, 0.075, "255,214,110", 0.3, 1]), layer([30, 0.022, "200,230,255", 0.34, 0.85])];
  }

  /* ---------- מסך המנצח ----------
     data: { name, lines: [..] }. קודם השם לבדו במרכז עם קרני אור, ואחר כך הפרטים. */
  function winner(data) {
    closeScreen();
    const wrap = document.createElement("div");
    wrap.id = "klik-screen";
    wrap.className = "kw";
    const lines = (data.lines || []).filter(Boolean);
    wrap.innerHTML = `<div class="kw-flash"></div>
      <div class="kw-lift"><div class="kw-crown"><canvas class="kw-ink" role="img" aria-label="${esc(data.name)}"></canvas></div>
      <div class="kw-info">${lines.map((l, i) => `<div style="--d:${(6.2 + i * 0.6).toFixed(1)}s">${esc(l)}</div>`).join("")}</div>
      <div class="kw-star" style="--d:${(6.8 + lines.length * 0.6).toFixed(1)}s">★ ${esc(BRAND.name)} ★</div></div>`;
    document.body.appendChild(wrap);
    document.documentElement.classList.add("kw-open");
    const crown = wrap.querySelector(".kw-crown"), canvas = wrap.querySelector(".kw-ink");
    const layers = beams();
    fontReady.then(() => {
      if (!wrap.isConnected) return;
      ink(canvas, data.name, { size: Math.round(innerHeight * 0.21), maxWidth: innerWidth * 0.84, delay: 0.6 });
      // לפני שהפרטים מופיעים, השם עומד באמצע המסך
      const lift = wrap.querySelector(".kw-lift");
      lift.style.setProperty("--lift", Math.max(0, (lift.offsetHeight - crown.offsetHeight) / 2) + "px");
      const side = Math.round(Math.max(innerWidth, innerHeight) * 1.15);
      const box = document.createElement("div");
      box.className = "kw-rays";
      box.style.cssText = `width:${side}px;height:${side}px;margin:${-side / 2}px 0 0 ${-side / 2}px`;
      box.append(...layers);
      crown.prepend(box);
      const W = canvas.offsetWidth, H = canvas.offsetHeight;
      crown.insertAdjacentHTML("beforeend", Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2 + Math.sin(i * 4.2) * 0.2, far = 0.75 + 0.45 * Math.abs(Math.sin(i * 2.7));
        return `<span class="kw-fly" style="--x:${Math.round(Math.cos(a) * W * 0.6 * far)}px;--y:${Math.round(Math.sin(a) * H * 1.7 * far)}px;--d:${(3.4 + (i % 5) * 0.12).toFixed(2)}s">✦</span>`;
      }).join(""));
    });
  }

  /* ---------- מסך התודות ---------- */
  const thanksKey = (game) => "thanks:" + (game || "__default__");
  function thanksData(game) {
    try { return JSON.parse(localStorage.getItem(thanksKey(game)) || localStorage.getItem(thanksKey()) || "null") || {}; }
    catch (e) { return {}; }
  }
  function thanks(game) {
    closeScreen();
    const wrap = document.createElement("div");
    wrap.id = "klik-screen";
    document.body.appendChild(wrap);
    document.documentElement.classList.add("kw-open");
    window.Thanks.show(wrap, thanksData(game), esc, BRAND.name);
  }
  function closeScreen() {
    const old = document.getElementById("klik-screen");
    if (old) old.remove();
    document.documentElement.classList.remove("kw-open");
  }

  function editThanks(game) {
    if (document.getElementById("klik-edit")) return;
    const data = thanksData(game);
    const box = document.createElement("div");
    box.id = "klik-edit";
    box.innerHTML = `<div class="ke-card"><h2>מסך התודות</h2>
      <label>כותרת<input id="ke-title" maxlength="60" placeholder="תודה רבה!"></label>
      <label>למי להודות<textarea id="ke-text" rows="10" placeholder="לרב המשגיח&#10;שם התורם&#10;&#10;לצוות המארגן&#10;שם ראשון&#10;שם שני"></textarea></label>
      <p>השורה הראשונה בכל קבוצה היא הכותרת שלה. שורה ריקה מתחילה כרטיס חדש.</p>
      <div class="ke-row"><button type="button" id="ke-save">שמור</button><button type="button" id="ke-cancel">ביטול</button></div></div>`;
    document.body.appendChild(box);
    const title = box.querySelector("#ke-title"), text = box.querySelector("#ke-text");
    title.value = data.title || ""; text.value = data.text || "";
    // ההקלדה כאן לא תפעיל את מקשי המשחק (Enter, 1, 2...)
    box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") box.remove(); });
    box.querySelector("#ke-cancel").onclick = () => box.remove();
    box.querySelector("#ke-save").onclick = () => {
      localStorage.setItem(thanksKey(game), JSON.stringify({ title: title.value.trim(), text: text.value }));
      box.remove();
    };
    text.focus();
  }

  /* ---------- כפתור "הצעד הבא" (חלון המפעיל בלבד) ----------
     state() מחזיר { label, run } או null כשאין מה לעשות כרגע. */
  function nextStep(state, opts = {}) {
    if (PROJECTION) return;
    const bar = document.createElement("div");
    bar.id = "klik-next";
    bar.innerHTML = `<button type="button" class="kn-main" tabindex="-1"><small>הצעד הבא</small><span></span></button>
      <button type="button" class="kn-side" tabindex="-1" title="עריכת מסך התודות">✎ תודות</button>
      <button type="button" class="kn-side kn-proj" tabindex="-1" title="פותח מחדש את חלון ההקרנה, על המסך שבו המשחק נמצא עכשיו">🖥 פתח הקרנה</button>
      <button type="button" class="kn-side kn-remote" tabindex="-1" title="קישור למסך התצוגה במחשב אחר">📡 מסך במחשב אחר</button>`;
    document.body.appendChild(bar);
    // איפה ההקרנה צריכה להיות עכשיו: אם חלון ההקרנה נסגר או נטען מחדש, הוא חוזר לדף הנוכחי ולא ללובי
    // באתר (Cloudflare Pages) הכתובת היא בלי ‎.html (game-live במקום game-live.html) — משלימים, כדי שההקרנה תזהה את הדף
    let projPage = location.pathname.split("/").pop() || "index.html";
    if (!/\.html$/.test(projPage)) projPage += ".html";
    const projUrl = projPage + (location.search ? location.search + "&" : "?") + "mode=projection";
    const beat = () => { try { localStorage.setItem("klik_proj_page", JSON.stringify({ url: projUrl, ts: Date.now() })); } catch (e) {} };
    beat(); setInterval(beat, 10000);
    bar.querySelector(".kn-proj").addEventListener("click", () => {
      let w = null;
      try { w = window.open("", "projection_window", "width=" + screen.width + ",height=" + screen.height + ",left=0,top=0"); } catch (e) {}
      if (!w) return;
      let alive = false;
      try { alive = /\/projection(\.html)?([?#]|$)/.test(w.location.href); } catch (e) {}
      if (alive) w.focus(); else w.location.href = "projection.html";
    });
    const main = bar.querySelector(".kn-main"), label = main.querySelector("span");
    let soon = 0, held = null, until = 0;
    const busy = (s) => Date.now() < soon || (s.label === held && Date.now() < until);
    const refresh = () => {
      let s = null;
      try { s = state(); } catch (e) {}
      const text = s ? s.label : "רגע…";
      // כשהשלב מתחלף מעצמו (למשל סרטון שנגמר), נועלים לרגע כדי שלחיצה שכוונה לשלב הקודם לא תבצע את החדש
      if (label.textContent !== text) { label.textContent = text; soon = Math.max(soon, Date.now() + 700); }
      main.disabled = !s || busy(s);
    };
    // בלי פוקוס על הכפתור: אחרת Enter במקלדת היה לוחץ עליו שוב (פעמיים באותה הקשה)
    bar.addEventListener("mousedown", (e) => e.preventDefault());
    main.addEventListener("click", () => {
      let s = null;
      try { s = state(); } catch (e) {}
      if (!s || busy(s)) return;
      // המצב השתנה בין התצוגה ללחיצה (הכפתור עוד הראה את השלב הקודם): לא מבצעים, רק מעדכנים את הכיתוב
      if (s.label !== label.textContent) { refresh(); return; }
      // לחיצה כפולה לא מדלגת שני שלבים: נעול עד שהמצב משתנה (ולכל היותר 5 שניות)
      soon = Date.now() + 900; held = s.label; until = Date.now() + 5000;
      main.disabled = true;
      s.run();
    });
    bar.querySelector(".kn-side:not(.kn-proj):not(.kn-remote)").addEventListener("click", () => editThanks(typeof opts.game === "function" ? opts.game() : opts.game));
    bar.querySelector(".kn-remote").addEventListener("click", remoteDialog);
    refresh();
    setInterval(refresh, 250);
  }
  /* ---------- מסך תצוגה במחשב אחר (assets/klik-relay.js) ---------- */
  function remoteDialog() {
    if (document.getElementById("klik-edit")) return;
    let code = "";
    try { code = sessionStorage.getItem("current_game_number") || localStorage.getItem("current_game_number") || ""; } catch (e) {}
    const link = "https://haklik.pages.dev/projection?remote=" + code;
    const box = document.createElement("div");
    box.id = "klik-edit";
    box.innerHTML = `<div class="ke-card"><h2>📡 מסך תצוגה במחשב אחר</h2>
      ${code ? `<p style="font-size:15px;color:#fff">במחשב השני פותחים בדפדפן את הקישור, ומתחברים עם החשבון הזה:</p>
      <label>הקישור<input id="ke-link" readonly dir="ltr" style="direction:ltr;text-align:left"></label>
      <p>או נכנסים ל-<b dir="ltr">haklik.pages.dev/remote</b> ומקלידים את קוד המשחק: <b style="font-size:18px;color:#ffe489">${esc(code)}</b></p>
      <p id="ke-status"></p>
      <p>חלון המפעיל הזה ממשיך לנהל את המשחק. סרטונים מקבצים במחשב הזה לא יוצגו במחשב השני (סרטונים מגוגל דרייב כן).</p>
      <div class="ke-row"><button type="button" id="ke-save">העתק קישור</button><button type="button" id="ke-cancel">סגור</button></div>`
      : `<p style="font-size:15px;color:#fff">עדיין אין קוד משחק. פותחים את המשחק מהלובי, ואז הקישור יופיע כאן.</p>
      <div class="ke-row"><button type="button" id="ke-cancel">סגור</button></div>`}</div>`;
    document.body.appendChild(box);
    box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") close(); });
    let tick = null;
    const close = () => { clearInterval(tick); box.remove(); };
    box.querySelector("#ke-cancel").onclick = close;
    if (!code) return;
    const input = box.querySelector("#ke-link"), status = box.querySelector("#ke-status");
    input.value = link;
    input.addEventListener("focus", () => input.select());
    box.querySelector("#ke-save").onclick = () => {
      const done = () => { box.querySelector("#ke-save").textContent = "✓ הועתק"; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, () => { input.select(); document.execCommand("copy"); done(); });
      else { input.select(); document.execCommand("copy"); done(); }
    };
    const show = () => {
      const on = window.KlikRelay && KlikRelay.op && KlikRelay.op.connected();
      status.innerHTML = on ? '<b style="color:#5ee08a">● מסך במחשב אחר מחובר</b>' : '<span style="color:#a9c4ff">○ עוד לא התחבר מסך במחשב אחר</span>';
    };
    show(); tick = setInterval(show, 1000);
  }

  const pressEnter = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

  // מספר הקו מופיע בכמה מסכים: מקור אחד בלבד (BRAND.phone)
  const fillPhone = () => document.querySelectorAll("[data-klik-phone]").forEach(el => { el.textContent = BRAND.phone; });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fillPhone); else fillPhone();

  window.Klik = { BRAND, PROJECTION, background, logoIntro, logoURL, winner, thanks, closeScreen, editThanks, thanksData, nextStep, pressEnter, fontReady };
})();
