import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';

const BASE = 'https://mostawa.vercel.app';
const OUT = '/downloads/mostawa-live';
const DB = process.env.DB_URL;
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
const psql = (sql) => execFileSync('psql', [DB, '-tAc', sql], { encoding: 'utf8' }).trim();

const ts = Date.now();
const email = `tim.${ts}@std.asu.edu.eg`;
const T = await post('/api/auth/login', { email: 'mosad@std.asu.edu.eg', password: 'mostawa2026', role: 'teacher' });
const reg = await post('/api/auth/register', { name: 'سارة فتحي', email, password: 'mostawa2026', studentNo: String(77000 + (ts % 999)), phone: '01000000011' });
const sid = reg.j.id;
const st = (await (await fetch(BASE + '/api/bootstrap', { headers: { cookie: T.cookie } })).json()).state;
const en = st.enrollments.find((e) => e.studentId === sid);
await post('/api/enrollments/decide', { enrollmentId: en.id, action: 'approve' }, T.cookie);
const quizId = 'q1';

try {
    // 1. teacher changes the duration
    let r = await post('/api/quizzes/time', { quizId, timeLimitMin: 3, opensAt: null, closesAt: null }, T.cookie);
    ok('teacher sets the duration to 3 minutes', r.s === 200 && r.j.timeLimitMin === 3, `${r.s} ${JSON.stringify(r.j).slice(0, 80)}`);
    const st2 = (await (await fetch(BASE + '/api/bootstrap', { headers: { cookie: T.cookie } })).json()).state;
    ok('the new duration reaches the catalogue', st2.quizzes.find((q) => q.id === quizId).timeLimitMin === 3, String(st2.quizzes.find((q) => q.id === quizId).timeLimitMin));

    // 2. a bad duration is refused
    r = await post('/api/quizzes/time', { quizId, timeLimitMin: 500, opensAt: null, closesAt: null }, T.cookie);
    ok('an out-of-range duration is refused', r.s === 422, `${r.s}`);
    r = await post('/api/quizzes/time', { quizId, timeLimitMin: 5, opensAt: '2026-12-20T10:00:00Z', closesAt: '2026-12-20T09:00:00Z' }, T.cookie);
    ok('a closing time before the opening is refused', r.s === 422, `${r.s}`);

    // 3. student sees the new timer and the offline deadline matches it
    const S = await post('/api/auth/login', { email, password: 'mostawa2026', role: 'student' });
    const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
    await sleep(2400);
    await page.type('input[type=email]', email, { delay: 2 });
    await page.type('input[type=password]', 'mostawa2026', { delay: 2 });
    await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => /دخول/.test(y.innerText) && !y.innerText.includes('إنشاء')); x.click(); });
    await sleep(4600);
    await page.goto(BASE + '/student/quizzes', { waitUntil: 'domcontentloaded' });
    await sleep(1800);
    await page.evaluate(() => { const a = [...document.querySelectorAll('a')].find((x) => x.getAttribute('href') === '/quiz'); if (a) a.click(); });
    await sleep(3000);
    const timer = await page.evaluate(() => { const el = document.querySelector('.ms-pill--timer'); return el ? el.innerText.trim() : null; });
    ok('the student timer starts from 3 minutes', /^0?3:0\d|^2:5\d/.test((timer || '').replace(/\s/g, '')) || /٣:٠/.test(timer || ''), String(timer));
    await page.screenshot({ path: `${OUT}/310-timer-3min-1280.png` });

    // offline package deadline should be ~3 minutes + 2 minutes grace
    const pack = await post('/api/offline/download', { quizId, deviceId: 'timing-device-1' }, S.cookie);
    const mins = pack.s === 200 ? Math.round((new Date(pack.j.deadlineAt).getTime() - Date.now()) / 60000) : -1;
    ok('the offline deadline uses the new duration', pack.s === 200 && mins >= 4 && mins <= 6, `${pack.s} ${mins} min`);

    // 4. the server marks a result that arrives after that deadline as late
    psql(`update attempts set deadline_at = now() - interval '1 minute' where offline_token = '${pack.j.token}'`);
    const sync = await post('/api/offline/sync', { token: pack.j.token, answers: [{ questionId: 'q1-q1', optionId: 'q1-q1-o4' }], clientDurationSec: 170 }, S.cookie);
    ok('a late result is flagged with the new timing', sync.s === 200 && sync.j.late === true, `${sync.s} late=${sync.j.late}`);
    const dupe = await post('/api/offline/sync', { token: pack.j.token, answers: [], clientDurationSec: 10 }, S.cookie);
    ok('a duplicate is still refused', dupe.s === 200 && dupe.j.alreadySynced === true, `${dupe.s}`);

    // 5. the window blocks a start before it opens
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await post('/api/quizzes/time', { quizId, timeLimitMin: 3, opensAt: future, closesAt: null }, T.cookie);
    const early = await post('/api/attempts/start', { quizId }, S.cookie);
    ok('starting before the window is refused', early.s === 409 && /مفتحش/.test(early.j.error || ''), `${early.s} ${early.j.error || ''}`);
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    await post('/api/quizzes/time', { quizId, timeLimitMin: 3, opensAt: null, closesAt: past }, T.cookie);
    const late = await post('/api/attempts/start', { quizId }, S.cookie);
    ok('starting after the window closed is refused', late.s === 409 && /خلص/.test(late.j.error || ''), `${late.s} ${late.j.error || ''}`);
    await page.screenshot({ path: `${OUT}/311-window-1280.png` });
    await browser.close();
} catch (e) {
    console.log('ABORT', String(e));
} finally {
    // put the demo exam back exactly as it was
    await post('/api/quizzes/time', { quizId, timeLimitMin: 10, opensAt: null, closesAt: null }, T.cookie);
    const after = (await (await fetch(BASE + '/api/bootstrap', { headers: { cookie: T.cookie } })).json()).state;
    const q1 = after.quizzes.find((q) => q.id === quizId);
    console.log('RESTORED', JSON.stringify({ timeLimitMin: q1.timeLimitMin, opensAt: q1.opensAt || null, closesAt: q1.closesAt || null }));
    console.log('CLEANUP', sid, email);
}
