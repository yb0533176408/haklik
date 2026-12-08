/*
 * site-common.js — קוד משותף לכל דפי הניהול/הזדהות של האתר.
 * מרכז את פרטי החיבור ל-Supabase ואת אנימציית בועות הרקע, במקום עותק בכל דף.
 *
 * אזהרה: לא לטעון יחד עם assets/game-core.js (מסכי המשחק) — שניהם מגדירים SB_URL/SB_KEY.
 */

const SB_URL = 'https://lpvmlngykdjxtmtngxes.supabase.co';
const SB_KEY = 'sb_publishable_a6LtvIii9oUxELsUWqk_gw_LjWRhcwL';

/* טקסט של משתמש (שאלה, שם משחק) לפני שמכניסים אותו ל-HTML: "<" או מירכאות לא ישברו את הדף ולא יריצו קוד */
function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* דפים שדורשים התחברות: בלי משתמש מחובר — לדף הכניסה (אחרת נוצרים משחקים ושאלות בלי בעלים) */
function requireLogin() {
    const id = sessionStorage.getItem('user_id_number') || localStorage.getItem('user_id');
    const hasToken = !!(window.KlikAuth && KlikAuth.token());
    if (!id || !hasToken) { if (window.KlikAuth) KlikAuth.clear(); window.location.replace('login.html'); return null; }
    // בדיקה מול השרת שההתחברות עדיין בתוקף (פג תוקף / הוחלפה סיסמה → חזרה לכניסה). בלי רשת לא מנתקים.
    KlikAuth.verify().then(me => { if (me === null) { KlikAuth.clear(); window.location.replace('login.html'); } });
    return id;
}

/* אנימציית בועות הרקע האחידה של האתר (מצפה ל-<div id="bubbles-container">) */
function createBubbles() {
    const container = document.getElementById('bubbles-container');
    if (!container) return;
    for (let i = 0; i < 15; i++) {
        const b = document.createElement('div');
        b.className = 'bubble';
        b.style.left = Math.random() * 100 + '%';
        b.style.width = b.style.height = Math.random() * 60 + 20 + 'px';
        b.style.animationDuration = Math.random() * 10 + 10 + 's';
        b.style.animationDelay = Math.random() * 5 + 's';
        container.appendChild(b);
    }
}
