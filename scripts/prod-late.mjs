import puppeteer from 'puppeteer-core';

const BASE = 'https://mostawa.vercel.app';
const OUT = '/downloads/mostawa-live';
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
const ok = (n, pass, x = '') => console.log(`${pass ? 'PASS' : 'FAIL'} ${n}${x ? '  [' + x + ']' : ''}`);

const email = process.env.STUDENT_EMAIL;
const S = await post('/api/auth/login', { email, password: 'mostawa2026', role: 'student' });
const quizId = process.env.QUIZ_ID;

// two devices with an attempt actually open
const devA = await post('/api/offline/download', { quizId, deviceId: 'device-alpha-1111' }, S.cookie);
const devB = await post('/api/offline/download', { quizId, deviceId: 'device-beta-2222' }, S.cookie);
ok('device A opens the quiz', devA.s === 200, `${devA.s}`);
ok('device B is refused while A holds it open', devB.s === 409, `${devB.s} ${JSON.stringify(devB.j).slice(0, 110)}`);
const devA2 = await post('/api/offline/download', { quizId, deviceId: 'device-alpha-1111' }, S.cookie);
ok('device A asking again gets its own attempt back', devA2.s === 200 && devA2.j.attemptId === devA.j.attemptId, `${devA2.s} ${devA2.j.attemptId === devA.j.attemptId}`);

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.createBrowserContext();
const t = await ctx.newPage();
try {
    await t.setViewport({ width: 1280, height: 1000 });
    await t.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
    await sleep(2400);
    await t.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => y.innerText.trim() === 'معلم'); x && x.click(); });
    await sleep(400);
    await t.type('input[type=email]', 'mosad@std.asu.edu.eg', { delay: 2 });
    await t.type('input[type=password]', 'mostawa2026', { delay: 2 });
    await t.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => /دخول/.test(y.innerText) && !y.innerText.includes('إنشاء')); x.click(); });
    await sleep(4500);
    await t.goto(BASE + '/teacher/students', { waitUntil: 'domcontentloaded' });
    await sleep(2200);
    await t.evaluate((em) => { const row = [...document.querySelectorAll('a.ms-student-cell')].find((a) => a.innerText.includes(em)); row && row.click(); }, email);
    await sleep(2600);
    const badge = await t.evaluate(() => {
        const el = [...document.querySelectorAll('.ms-attempt__late')].map((n) => n.innerText.trim());
        return { count: el.length, text: el[0] || null, offlineNote: document.body.innerText.includes('محلولة بدون اتصال') };
    });
    ok('the teacher sees the late badge', badge.count > 0, JSON.stringify(badge));
    await t.screenshot({ path: `${OUT}/262-teacher-late-1280.png` });
    await t.setViewport({ width: 360, height: 844 });
    await sleep(900);
    await t.screenshot({ path: `${OUT}/263-teacher-late-360.png` });
} catch (e) {
    console.log('ABORT', String(e));
} finally {
    await browser.close();
}
