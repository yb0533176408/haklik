// מסך הסיום: כותרת, ומתחתיה כרטיסי התודות שנכתבו בניהול (לשונית "הגדרות").
// בטקסט: שורה ריקה מפרידה בין כרטיסים, והשורה הראשונה בכל כרטיס היא הכותרת שלו (למי).
// אם הכרטיסים לא נכנסים למסך, הם עולים לאט ובלולאה.
(() => {
  const style = document.createElement("style");
  style.textContent = `
  .th { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; padding: 3vh 3vw 2vh; overflow: hidden; text-align: center; background: radial-gradient(ellipse at 50% 40%, #12307acc 0%, #060f38e6 55%, #02041af2 100%); animation: thFade 1s both; }
  .th-title { flex: none; max-width: 56vw; font-size: 13vh; font-weight: 900; line-height: 1.15; padding: 0 1vw; background: linear-gradient(180deg, #fffbe6 12%, #ffd867 50%, #c98f1a 66%, #ffe9a3 92%); -webkit-background-clip: text; background-clip: text; color: transparent; animation: thIn 1s cubic-bezier(.2,1.3,.4,1) both; }
  .th-rule { flex: none; width: 52vw; height: .5vh; margin: 1.2vh 0 2vh; background: linear-gradient(90deg, transparent, #ffd867, transparent); animation: thLine 1.2s .4s ease-out both; }
  .th-view { flex: 1; min-height: 0; width: 100%; overflow: hidden; display: flex; flex-direction: column; justify-content: center; }
  .th-list { display: flex; flex-wrap: wrap; justify-content: center; align-items: stretch; gap: 2.6vh 1.8vw; }
  .th-card { box-sizing: border-box; flex: 0 1 29vw; min-width: 24vw; background: #040a2ed9; border: .3vh solid #ffd86788; border-radius: 3vh; padding: 1.8vh 1.4vw 2.2vh; animation: thUp .8s var(--d) cubic-bezier(.2,1,.4,1) both; }
  .th-card h3 { margin: 0; font-size: 5vh; font-weight: 900; line-height: 1.2; color: #ffe489; }
  .th-card h3 + div { margin-top: 1vh; padding-top: 1vh; border-top: .25vh solid #ffd86744; }
  .th-card div div { font-size: 3.8vh; font-weight: 700; line-height: 1.45; color: #fff; }
  .th-foot { flex: none; margin-top: 1.6vh; font-size: 3vh; font-weight: 700; color: #8cc4ff; animation: thFade 1s 1.5s both; }
  /* גלילה: הרשימה מופיעה פעמיים, כך שהלולאה רציפה */
  .th-view.roll { justify-content: flex-start; -webkit-mask-image: linear-gradient(transparent, #000 9%, #000 91%, transparent); mask-image: linear-gradient(transparent, #000 9%, #000 91%, transparent); }
  .th-view.roll .th-track { animation: thRoll var(--time) 4s linear infinite; will-change: transform; }
  .th-view.roll .th-list { padding-bottom: 2.6vh; align-content: flex-start; }
  .th-view.roll .th-list:first-child { padding-top: 7vh; }
  .th-view.roll .th-list + .th-list .th-card { animation: none; }
  body.lite .th-card { animation: none; }
  @keyframes thFade { from { opacity: 0; } }
  @keyframes thIn { from { opacity: 0; transform: scale(.6); } }
  @keyframes thLine { from { transform: scaleX(0); } }
  @keyframes thUp { from { opacity: 0; transform: translateY(5vh); } }
  @keyframes thRoll { to { transform: translateY(var(--run)); } }`;
  document.head.appendChild(style);

  // הטקסט שנכתב בניהול ← כרטיסים של [כותרת, שמות...]
  const blocks = (text) => String(text || "").split(/\r?\n\s*\r?\n/).map((b) => b.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)).filter((b) => b.length);

  // data: { title, text }
  function thanks(host, data, esc, foot) {
    const cards = blocks(data?.text);
    const list = cards.map(([head, ...names], i) =>
      `<div class="th-card" style="--d:${(0.7 + Math.min(i, 8) * 0.35).toFixed(2)}s"><h3>${esc(head)}</h3>${names.length ? `<div>${names.map((n) => `<div>${esc(n)}</div>`).join("")}</div>` : ""}</div>`).join("");
    host.innerHTML = `<div class="th"><div class="th-title">${esc(data?.title || "תודה רבה!")}</div><div class="th-rule"></div>
      <div class="th-view"><div class="th-track"><div class="th-list">${list}</div></div></div>
      ${foot ? `<div class="th-foot">${esc(foot)}</div>` : ""}</div>`;
    const wrap = host.firstElementChild, view = wrap.querySelector(".th-view"), track = wrap.querySelector(".th-track");
    if (window.Show) Show.holdCorners(wrap);
    // לא נכנס למסך: מכפילים את הרשימה ומגלגלים
    if (track.offsetHeight > view.clientHeight + 4) {
      view.classList.add("roll");
      const first = track.firstElementChild;
      track.appendChild(first.cloneNode(true));
      const run = track.lastElementChild.offsetTop - first.offsetTop;
      track.style.setProperty("--run", -run + "px");
      track.style.setProperty("--time", Math.round(run / (innerHeight * 0.06)) + "s"); // בערך 6% מגובה המסך בשנייה
    }
  }

  window.Thanks = { show: thanks, blocks };
})();
