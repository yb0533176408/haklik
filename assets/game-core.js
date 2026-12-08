/*
 * game-core.js — הליבה המשותפת של מערכת הקליקרים
 * ------------------------------------------------------------------
 * מרכז במקום אחד: חיבור ל-Supabase, לוגיקת ניקוד (סגנון Kahoot),
 * וכלי עזר לניהול שאלה פעילה. כל מסך משחק טוען את הקובץ הזה.
 *
 * דורש שנטען לפניו: <script src="https://unpkg.com/@supabase/supabase-js@2"></script>
 */

/* ===== חיבור ===== */
const SB_URL = 'https://lpvmlngykdjxtmtngxes.supabase.co';
const SB_KEY = 'sb_publishable_a6LtvIii9oUxELsUWqk_gw_LjWRhcwL';
const sb = window.supabase.createClient(SB_URL, SB_KEY);

/* ברירת המחדל של מנוע הכללים (RULES) — נקודות לתשובה נכונה + מדרגות בונוס מהירות. */
const DEFAULT_SCORING_CONFIG = {
  correctPoints: 10,
  speedTiers: [
    { withinSeconds: 5, bonus: 3 },
    { withinSeconds: 10, bonus: 2 },
    { withinSeconds: 15, bonus: 1 },
  ],
};

/*
 * טוען את הגדרות הניקוד מ-localStorage שאותן כותב scoring-settings.html.
 * מפתח: 'scoring:' + gameName, ואם אין — 'scoring:__default__', ואם אין — ברירת המחדל הקשיחה.
 * עטוף ב-try/catch כדי לתמוך בסביבה ללא localStorage (למשל Node) — במקרה כזה מוחזרת ברירת המחדל.
 */
function loadScoringConfig(gameName) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return DEFAULT_SCORING_CONFIG;
    const raw = (gameName != null && localStorage.getItem('scoring:' + gameName))
      || localStorage.getItem('scoring:__default__');
    if (!raw) return DEFAULT_SCORING_CONFIG;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SCORING_CONFIG;
    // מנרמלים את הצורה כדי שכל צרכן יקבל אותו מבנה (כמו הכותב scoring-settings): correctPoints מספרי,
    // speedTiers כמערך. מערך ריק נשמר בכוונה (=ללא בונוס מהירות), רק חוסר-מערך נופל לברירת המחדל.
    return {
      correctPoints: Number(parsed.correctPoints) || DEFAULT_SCORING_CONFIG.correctPoints,
      speedTiers: Array.isArray(parsed.speedTiers) ? parsed.speedTiers : DEFAULT_SCORING_CONFIG.speedTiers,
    };
  } catch (e) {
    return DEFAULT_SCORING_CONFIG;
  }
}

/*
 * מחשב את הניקוד לתשובה נכונה בודדת לפי ההגדרות:
 *   correctPoints + בונוס המדרגה הראשונה (במיון עולה לפי withinSeconds) ש-withinSeconds >= elapsedSeconds.
 * אם אף מדרגה לא מתאימה — הבונוס הוא 0. המיון נעשה כאן כדי שסדר המדרגות בהגדרות לא ישנה.
 */
function scoreAnswer(config, elapsedSeconds) {
  const cfg = config || DEFAULT_SCORING_CONFIG;
  const base = Number(cfg.correctPoints) || 0;
  const tiers = Array.isArray(cfg.speedTiers) ? cfg.speedTiers.slice() : [];
  tiers.sort((a, b) => a.withinSeconds - b.withinSeconds);
  let bonus = 0;
  for (const t of tiers) {
    if (t.withinSeconds >= elapsedSeconds) { bonus = Number(t.bonus) || 0; break; }
  }
  return base + bonus;
}

/* סוגי שאלות: 1=רגילה, 2=סקר, 3=תמונה, 4=וידאו, 5=פילוח.
   רק 1/3/4 נכללות בניקוד (יש להן תשובה נכונה). */
function isScoreable(qType) {
  return qType === 1 || qType === 3 || qType === 4;
}

/* ניקוי ערך תשובה שמגיע מימות: "2\n" -> 2, רווחים, ערכים לא-מספריים -> null */
function cleanAnswer(raw) {
  if (raw === null || raw === undefined) return null;
  const n = parseInt(String(raw).trim(), 10);
  return Number.isNaN(n) ? null : n;
}

/* מיסוך טלפון לתצוגה ציבורית על המסך המוקרן: 0533161397 -> ****1397 */
function maskPhone(phone) {
  const s = String(phone || '').replace(/\D/g, '');
  if (s.length <= 4) return s || '—';
  return '****' + s.slice(-4);
}

/* ===== שליפות בסיס ===== */
/* נפילת רשת לרגע לא אמורה להיראות כמו "אין משחק" / "אין שאלות" (אז המערכת הייתה מדלגת על שלב שלם):
   עד 3 ניסיונות כשחוזרת שגיאה, ורק אחר כך מוותרים. */
async function withRetry(run) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { const r = await run(); if (!r.error) return r; last = r; } catch (e) { last = { data: null, error: e }; }
    await new Promise(res => setTimeout(res, 700 * (i + 1)));
  }
  console.warn('game-core: שליפה נכשלה 3 פעמים', last && last.error);
  return last || { data: null };
}

async function getGameByNumber(gameNumber) {
  const { data } = await withRetry(() => sb.from('active_games').select('*').eq('game_number', gameNumber).limit(1));
  return data && data[0] ? data[0] : null;
}

async function getQuestions(gameName, creatorId) {
  const { data } = await withRetry(() => {
    let q = sb.from('game_questions').select('*').eq('game_name', gameName);
    if (creatorId) q = q.eq('creator_id', creatorId);
    return q.order('order_index', { ascending: true });
  });
  return data || [];
}

/*
 * הפעלת שאלה ע"י המפעיל — התיקון המרכזי.
 * מגדיר current_question ל-id האמיתי (ולא 100 קבוע), וקובע expires_at
 * לפי טיימר השאלה כדי לאפשר חישוב בונוס מהירות. ימות מעתיקה את
 * current_question ל-game_answers.question_number, ולכן מכאן והלאה
 * כל תשובה מתויגת לשאלה הנכונה.
 */
/* שעון השרת: זמן התשובה נרשם לפי השרת (now()), לכן גם זמן ההתחלה של השאלה צריך להיות לפי השרת.
   אחרת מחשב ששעונו מקדים היה שולל את בונוס המהירות מהעונים הראשונים. */
let serverClockOffset = 0;
(async () => {
  try {
    const t0 = Date.now();
    const { data } = await sb.rpc('klik_now');
    const t1 = Date.now();
    const off = data ? new Date(data).getTime() - (t0 + t1) / 2 : NaN;
    if (Number.isFinite(off) && Math.abs(off) < 6 * 3600 * 1000) serverClockOffset = off;
  } catch (e) {}
})();
function serverNow() { return Date.now() + serverClockOffset; }

/* רשימת התשובות לטלפון (בלי ריקות; השמירה ב-create-game כבר לא מאפשרת "חור" באמצע) */
function optionsKeepingPositions(question) {
  return [question.ans1, question.ans2, question.ans3, question.ans4, question.ans5, question.ans6]
    .filter(a => a != null && String(a).trim() !== '');
}

async function activateQuestion(gameNumber, question) {
  const now = serverNow();
  const expiresAt = new Date(now + (question.timer_seconds || 30) * 1000).toISOString();
  // כותבים את תוכן השאלה ישירות ל-active_games (דה-נורמליזציה) כדי שגשר הטלפוניה (Cloudflare→ימות)
  // יקרא הכל בשליפה אחת: q_seq משתנה בכל הפעלה (זיהוי "שאלה חדשה"), accept_answers=true = ההצבעה פתוחה.
  // שתי הכתיבות במקביל: ברשת איטית ההמתנה לראשונה הייתה "אוכלת" שניות מבונוס המהירות.
  const options = optionsKeepingPositions(question);
  const qWrite = sb.from('game_questions').update({ expires_at: expiresAt }).eq('id', question.id);
  const gWrite = sb.from('active_games').update({
    current_question: question.id,
    is_active: true,
    q_seq: now,
    q_text: question.question_text || '',
    q_options: options,
    q_type: question.question_type,
    q_timer: question.timer_seconds || 30,
    q_started_at: new Date(now).toISOString(),
    q_expires_at: expiresAt,
    accept_answers: true
  }).eq('game_number', gameNumber);
  await Promise.all([qWrite, gWrite]);
  return expiresAt;
}

/* סוגר את קבלת התשובות (בזמן הצגת תוצאות / סיום) — הטלפוניה תשמיע "המתן לשאלה הבאה". */
async function closeLiveAnswers(gameNumber, alsoClearQuestion) {
  const patch = { accept_answers: false, is_active: false };
  if (alsoClearQuestion) patch.current_question = null;
  try { await sb.from('active_games').update(patch).eq('game_number', gameNumber); } catch (e) {}
}

/* כותב את מצב השאלה/פילוח הפעיל ל-active_games (דה-נורמליזציה לטלפוניה). משמש את מסך הפילוחים
   (מסך החידון משתמש ב-activateQuestion שכולל גם עדכון expires_at ב-game_questions). */
async function writeLiveQuestionState(gameNumber, question) {
  if (!question) return;
  const now = serverNow();
  const options = optionsKeepingPositions(question);
  const expiresAt = question.expires_at
    || (question.timer_seconds ? new Date(now + question.timer_seconds * 1000).toISOString() : null);
  try {
    await sb.from('active_games').update({
      current_question: question.id, is_active: true, q_seq: now,
      q_text: question.question_text || '', q_options: options,
      q_type: question.question_type, q_timer: question.timer_seconds || 30,
      q_started_at: new Date(now).toISOString(), q_expires_at: expiresAt, accept_answers: true
    }).eq('game_number', gameNumber);
  } catch (e) {}
}

/*
 * חישוב לוח המובילים למשחק.
 * מצרף game_answers -> game_questions (לפי question_number == question.id),
 * מנקה תשובות, מזהה נכונות, ומחשב ניקוד = בסיס + בונוס מהירות.
 * מונע כפילויות: לכל (טלפון, שאלה) נלקחת התשובה האחרונה ביותר.
 * מחזיר { game, questions, rows } כשה-rows ממוינות לפי ניקוד יורד.
 */
async function computeLeaderboard(gameNumber) {
  const game = await getGameByNumber(gameNumber);
  if (!game) return { game: null, questions: [], rows: [] };

  const questions = await getQuestions(game.game_name, game.creator_id);
  const qById = {};
  questions.forEach(q => { qById[q.id] = q; });

  // הגדרות ניקוד (RULES) — נטענות פעם אחת מ-localStorage לפי שם המשחק.
  const cfg = loadScoringConfig(game.game_name);

  // רק תשובות ההרצה הנוכחית, בכל הכמות (klik-run.js); בלי הקובץ — כמו פעם (6 שעות, עד 1000)
  let answers;
  if (window.KlikRun) answers = await KlikRun.fetchRunAnswersRetry(sb, gameNumber);
  else {
    const { data: answersRaw } = await sb.from('game_answers').select('*').eq('game_number', gameNumber).gt("answered_at", new Date(Date.now()-6*60*60*1000).toISOString());
    answers = answersRaw || [];
  }

  // דה-דופ: תשובה אחרונה בלבד לכל (טלפון, מספר-שאלה) — משחזור שאלה ניקוד לפי התשובה העדכנית ביותר
  const latestAnswer = {};
  answers.forEach(a => {
    const key = a.phone_number + '|' + a.question_number;
    const prev = latestAnswer[key];
    if (!prev || new Date(a.answered_at) > new Date(prev.answered_at)) latestAnswer[key] = a;
  });

  const players = {}; // phone -> { score, correct, answered }
  Object.values(latestAnswer).forEach(a => {
    const q = qById[a.question_number];
    if (!q || !isScoreable(q.question_type) || q.correct_answer == null) return;

    const p = players[a.phone_number] || (players[a.phone_number] = { score: 0, correct: 0, answered: 0, time: 0 });
    p.answered++;

    if (cleanAnswer(a.answer_chosen) === cleanAnswer(q.correct_answer)) {
      p.correct++;
      if (q.expires_at && a.answered_at) {
        // התחלת השאלה = expires_at פחות משך הטיימר; elapsed = הזמן מההתחלה עד התשובה (בשניות).
        const start = new Date(q.expires_at).getTime() - (q.timer_seconds || 30) * 1000;
        let rawElapsed = (new Date(a.answered_at).getTime() - start) / 1000;
        if (rawElapsed < 0 && rawElapsed > -3) rawElapsed = 0;   // הפרש שעונים קטן — לא "תשובה מהפעלה קודמת"
        if (rawElapsed >= 0) p.time += rawElapsed;   // לשבירת שוויון: מי שענה נכון מהר יותר
        if (rawElapsed < 0) {
          // התשובה קדמה להפעלה הנוכחית (השאלה הופעלה מחדש והוגדר expires_at חדש) —
          // מונעים בונוס מהירות שגוי; מעניקים נקודות תשובה נכונה בלבד.
          p.score += (Number(cfg.correctPoints) || 0);
        } else {
          p.score += scoreAnswer(cfg, rawElapsed);
        }
      } else {
        // ללא expires_at — מעניקים נקודות תשובה נכונה בלבד, ללא בונוס מהירות.
        p.score += (Number(cfg.correctPoints) || 0);
      }
    }
  });

  const rows = Object.entries(players)
    .map(([phone, p]) => ({ phone, ...p }))
    // שוויון: קודם מי שענה נכון מהר יותר, ואז לפי מספר הטלפון — כך שני החלונות תמיד מכתירים את אותו מנצח
    .sort((a, b) => b.score - a.score || b.correct - a.correct || a.time - b.time || String(a.phone).localeCompare(String(b.phone)));

  return { game, questions, rows };
}

/* מאזין בזמן אמת לשינויים בתשובות/מצב המשחק, ומריץ callback על כל שינוי.
   מחזיר את הערוץ כדי שאפשר יהיה לבטל אותו (channel.unsubscribe()). */
function subscribeToGame(gameNumber, onChange) {
  return sb.channel('game-' + gameNumber)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_answers', filter: 'game_number=eq.' + gameNumber }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'active_games', filter: 'game_number=eq.' + gameNumber }, onChange)
    .subscribe();
}

/*
 * feed חי של תשובות חדשות — גישה היברידית:
 *   1) מנסה Supabase Realtime (דחיפה מיידית).
 *   2) במקביל מריץ polling כגיבוי — כך שגם אם realtime כבוי בפרויקט, התשובות עדיין מגיעות.
 * דה-דופ לפי id, כך שאין בועה כפולה כשגם realtime וגם polling רואים את אותה שורה.
 *
 * opts = {
 *   getQuestionId : () => מזהה השאלה הפעילה (רק תשובות לשאלה הזו יעברו הלאה), או null לכולן
 *   onAnswer      : (row) => מופעל על כל תשובה חדשה
 *   pollMs        : מרווח ה-polling (ברירת מחדל 1000ms)
 * }
 * מחזיר { stop(), reset(ts) } — reset מנקה את ה-seen וקובע נקודת זמן חדשה (בכל מעבר שאלה).
 */
function liveAnswers(gameNumber, opts) {
  const seen = new Set();
  // 20 שניות אחורה: שעון המחשב עלול להקדים את שעון השרת, ואז היו נבלעות התשובות הראשונות (seen מונע כפילות)
  let lastChecked = new Date(Date.now() - 20000).toISOString();

  function handle(row) {
    if (!row || seen.has(row.id)) return;
    const qid = opts.getQuestionId ? opts.getQuestionId() : null;
    if (qid != null && String(row.question_number) !== String(qid)) return;
    seen.add(row.id);
    opts.onAnswer(row);
  }

  // (1) Realtime — best effort. אם כבוי, פשוט לא נקבל אירועים וה-polling יכסה.
  let channel = null;
  try {
    channel = sb.channel('ans-' + gameNumber + '-' + Math.floor(Math.random() * 1e6))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'game_answers', filter: 'game_number=eq.' + gameNumber }, p => handle(p.new))
      .subscribe();
  } catch (e) {}

  // (2) Polling fallback
  let inFlight = false;   // ברשת איטית: לא שולחים בקשה חדשה כשהקודמת עוד בדרך (אחרת הן נערמות)
  const poll = setInterval(async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      const { data } = await sb.from('game_answers').select('*')
        .eq('game_number', gameNumber).gt('answered_at', lastChecked)
        .order('answered_at', { ascending: true });
      if (data && data.length) {
        lastChecked = data[data.length - 1].answered_at;
        data.forEach(handle);
      }
    } catch (e) {} finally { inFlight = false; }
  }, opts.pollMs || 1000);

  return {
    stop() { clearInterval(poll); if (channel) { try { sb.removeChannel(channel); } catch (e) {} } },
    reset(ts) { seen.clear(); lastChecked = ts || new Date(Date.now() - 20000).toISOString(); }
  };
}
