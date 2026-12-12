import puppeteer from 'puppeteer-core';

const BASE = 'https://mostawa.vercel.app';
const OUT = '/downloads/mostawa-live';
const W = Number(process.env.W || 1280);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ck = (r) => {
    try { const a = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (a.length) return a.map((c) => c.split(';')[0]).join('; '); } catch { /* ignore */ }
    return (r.headers.get('set-cookie') || '').split(';')[0];
};
const post = async (p, b, c) => {
    const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(c ? { cookie: c } : {}) }, body: JSON.stringify(b) });
    let j = {}; try { j = await r.json(); } catch { /* ignore */ }
    return { s: r.status, j, cookie: ck(r) };
};
const log = (n, pass, x = '') => console.log(`${pass ? 'PASS' : 'FAIL'} ${n}${x ? '  [' + x + ']' : ''}`);

const ts = Date.now();
const email = `final.${ts}@std.asu.edu.eg`;
const editNo = String(50000 + (ts % 9999));
const T = await post('/api/auth/login', { email: 'mosad@std.asu.edu.eg', password: 'mostawa2026', role: 'teacher' });
const reg = await post('/api/auth/register', { name: 'طالب الفحص النهائي', email, password: 'mostawa2026', studentNo: String(76000 + (ts % 999)), phone: '01000000009' });
const sid = reg.j.id;
log('register lands pending', reg.s === 200, `${reg.s}`);

const boot = await (await fetch(BASE + '/api/bootstrap', { headers: { cookie: T.cookie } })).json();
const st = boot.state || boot;
const en = (st.enrollments || []).find((e) => e.studentId === sid);
const decided = await post('/api/enrollments/decide', { enrollmentId: en.id, action: 'approve' }, T.cookie);
log('teacher approves the request', decided.s === 200, `${decided.s}`);

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(`${page.url()} :: ${m.text().slice(0, 140)}`); });
page.on('pageerror', (e) => errors.push(`${page.url()} :: PAGEERROR ${String(e).slice(0, 140)}`));

const shot = async (name) => { await page.screenshot({ path: `${OUT}/300-${name}-${W}.png` }); };
const check = async (name, path) => {
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    await sleep(1800);
    const info = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        empty: [...document.querySelectorAll('.ms-card,.ms-report')].filter((c) => !c.innerText.trim()).length,
        text: document.body.innerText.replace(/\n+/g, ' | ').slice(0, 90),
        buttons: document.querySelectorAll('button').length,
    }));
    log(`route ${path}`, info.overflow === 0 && info.empty === 0, `ovf=${info.overflow} empty=${info.empty} btns=${info.buttons}`);
    await shot(name);
    return info;
};

try {
    await page.setViewport({ width: W, height: W >= 1000 ? 900 : 844 });
    // ---- student, fresh account
    await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
    await sleep(2200);
    await page.type('input[type=email]', email, { delay: 2 });
    await page.type('input[type=password]', 'mostawa2026', { delay: 2 });
    await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => /دخول/.test(y.innerText) && !y.innerText.includes('إنشاء')); x.click(); });
    await sleep(4500);
    log('student signs in and lands on the dashboard', page.url().endsWith('/student'), page.url());
    await check('student-dashboard', '/student');
    await check('student-quizzes', '/student/quizzes');
    await check('student-attempts', '/student/attempts');
    await check('student-report', '/student/report');
    await check('student-profile', '/profile');

    // take the first quiz for real
    await page.goto(BASE + '/student/quizzes', { waitUntil: 'domcontentloaded' });
    await sleep(1600);
    await page.evaluate(() => { const a = [...document.querySelectorAll('a')].find((x) => /ابدأ/.test(x.innerText)); if (a) a.click(); });
    await sleep(2600);
    await shot('student-exam');
    for (let i = 0; i < 8; i += 1) {
        const c = await page.evaluate(() => { const o = document.querySelector('.ms-option'); if (!o) return false; o.click(); return true; });
        if (!c) break;
        await sleep(450);
        const n = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'التالي'); if (!b) return false; b.click(); return true; });
        await sleep(700);
        if (!n) break;
    }
    const subm = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /تسليم الاختبار/.test(x.innerText)); if (!b) return false; b.click(); return true; });
    await sleep(900);
    const conf = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /تأكيد التسليم/.test(x.innerText)); if (!b) return false; b.click(); return true; });
    await sleep(2600);
    const resultText = await page.evaluate(() => document.body.innerText.replace(/\n+/g, ' | '));
    log('quiz submitted and the result screen shows', subm && conf && /نتيجة/.test(resultText), resultText.slice(0, 120));
    await shot('student-result');
    await check('student-attempts-after', '/student/attempts');
    await check('student-dashboard-after', '/student');

    // logout
    await page.evaluate(() => { const b = document.querySelector('.ms-logout') || [...document.querySelectorAll('button')].find((x) => /خروج/.test(x.innerText)); if (b) b.click(); });
    await sleep(2500);
    const afterLogout = await page.evaluate(() => document.body.innerText.includes('تسجيل الدخول'));
    log('logout returns to a signed-out screen', afterLogout, '');

    // ---- teacher
    await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
    await sleep(2200);
    await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => y.innerText.trim() === 'معلم'); x && x.click(); });
    await sleep(400);
    await page.type('input[type=email]', 'mosad@std.asu.edu.eg', { delay: 2 });
    await page.type('input[type=password]', 'mostawa2026', { delay: 2 });
    await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => /دخول/.test(y.innerText) && !y.innerText.includes('إنشاء')); x.click(); });
    await sleep(4500);
    log('teacher signs in', page.url().endsWith('/teacher'), page.url());
    await check('teacher-dashboard', '/teacher');
    await check('teacher-students', '/teacher/students');
    await check('teacher-quizzes', '/teacher/quizzes');
    await check('teacher-report', '/teacher/report');
    await check('teacher-requests', '/teacher/students/requests');
    await check('teacher-profile', '/profile');

    // academic number edit on the fresh student
    await page.goto(BASE + '/teacher/students', { waitUntil: 'domcontentloaded' });
    await sleep(1800);
    await page.evaluate((em) => { const row = [...document.querySelectorAll('a.ms-student-cell')].find((a) => a.innerText.includes(em)); row && row.click(); }, email);
    await sleep(2400);
    await check('teacher-student-detail', '/teacher/student');
    const badSave = await page.evaluate(() => {
        const i = document.querySelector('.ms-noedit__input');
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        set.call(i, '123'); i.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
    });
    await sleep(700);
    await page.evaluate(() => { const bt = [...document.querySelectorAll('.ms-noedit button')].find((x) => /حفظ/.test(x.innerText)); if (bt) bt.click(); });
    await sleep(1800);
    const badMsg = await page.evaluate(() => { const m = document.querySelector('.ms-noedit__msg'); return m ? m.innerText : null; });
    log('a bad academic number is refused with the Arabic message', badSave && /٥ إلى ٦/.test(badMsg || ''), String(badMsg));
    const goodSave = await page.evaluate((EDIT_NO) => {
        const i = document.querySelector('.ms-noedit__input');
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        set.call(i, EDIT_NO); i.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
    }, editNo);
    await sleep(700);
    await page.evaluate(() => { const bt = [...document.querySelectorAll('.ms-noedit button')].find((x) => /حفظ/.test(x.innerText)); if (bt) bt.click(); });
    await sleep(2400);
    const goodMsg = await page.evaluate(() => { const m = document.querySelector('.ms-noedit__msg'); return m ? m.innerText : null; });
    log('a valid academic number saves', goodSave && /تم حفظ/.test(goodMsg || ''), String(goodMsg));
    await shot('teacher-number-saved');

    // The invalid academic number above is meant to fail, so its 400 is expected.
    const unexpected = errors.filter((line) => !/status of 400/.test(line));
    log('no unexpected console errors', unexpected.length === 0, `expected-400s=${errors.length - unexpected.length} ${unexpected.slice(0, 2).join(' ;; ')}`);
    console.log('CLEANUP', sid, email);
} catch (e) {
    console.log('ABORT', String(e));
} finally {
    await browser.close();
}
