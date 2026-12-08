/*
 * klik-run.js — שליפת התשובות של ההרצה הנוכחית של משחק.
 * נטען במסכי המשחק (פילוחים, שאלות, לוח מובילים) לפני הקוד של הדף.
 *
 * למה: מספר המשחק קבוע לכל משחק, וכל חזרה כותבת תשובות לאותו מספר. לכן:
 *  1. סופרים רק תשובות מאז "מתחילים!" בלובי של ההרצה הזו (localStorage klik_run_start:<מספר משחק>),
 *     עם מרווח של 90 שניות לפער שעונים בין המחשב לשרת, ולכל היותר 6 שעות אחורה (כמו קודם).
 *  2. Supabase מחזיר עד 1000 שורות בבקשה — שולפים בעמודים עד שנגמר.
 */
(function () {
  function runSinceISO(gameNumber) {
    const floor = Date.now() - 6 * 60 * 60 * 1000;
    let t = 0;
    try { t = Number(localStorage.getItem('klik_run_start:' + gameNumber)) || 0; } catch (e) {}
    return new Date(Math.max(floor, t ? t - 90 * 1000 : 0)).toISOString();
  }

  /* client: לקוח supabase של הדף. refine(q): הוספת סינון (למשל in על question_number). זורק שגיאה אם השליפה נכשלה. */
  async function fetchRunAnswers(client, gameNumber, refine) {
    const since = runSinceISO(gameNumber);
    const out = [];
    for (let from = 0; from < 100000; from += 1000) {
      let q = client.from('game_answers').select('*')
        .eq('game_number', gameNumber).gte('answered_at', since)
        .order('answered_at', { ascending: true }).order('id', { ascending: true })
        .range(from, from + 999);
      if (refine) q = refine(q);
      const { data, error } = await q;
      if (error) throw error;
      out.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    return out;
  }

  /* כמו fetchRunAnswers, עם עד 3 ניסיונות כשהרשת נופלת לרגע. מחזיר [] רק אם כל הניסיונות נכשלו. */
  async function fetchRunAnswersRetry(client, gameNumber, refine) {
    for (let i = 0; i < 3; i++) {
      try { return await fetchRunAnswers(client, gameNumber, refine); }
      catch (e) { console.warn('klik-run: שליפת תשובות נכשלה, מנסה שוב', e); await new Promise(r => setTimeout(r, 800 * (i + 1))); }
    }
    return [];
  }

  /* התשובה האחרונה של כל טלפון (rows ממוינות לפי זמן). מי שמשנה תשובה — נספרת האחרונה, בכל המסכים. */
  function latestPerPhone(rows) {
    const m = new Map();
    rows.forEach(r => m.set(r.phone_number || ('anon_' + r.id), r));
    return [...m.values()].sort((a, b) => new Date(a.answered_at) - new Date(b.answered_at));
  }

  window.KlikRun = { runSinceISO, fetchRunAnswers, fetchRunAnswersRetry, latestPerPhone };
})();
