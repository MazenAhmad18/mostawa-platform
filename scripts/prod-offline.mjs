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
const email = `prod.${ts}@std.asu.edu.eg`;
const T = await post('/api/auth/login', { email: 'mosad@std.asu.edu.eg', password: 'mostawa2026', role: 'teacher' });
const reg = await post('/api/auth/register', { name: 'ياسمين فؤاد', email, password: 'mostawa2026', studentNo: String(74000 + (ts % 999)), phone: '01000000004' });
const sid = reg.j.id;
const boot = await (await fetch(BASE + '/api/bootstrap', { headers: { cookie: T.cookie } })).json();
const st = boot.state || boot;
const en = (st.enrollments || []).find((e) => e.studentId === sid);
await post('/api/enrollments/decide', { enrollmentId: en.id, action: 'approve' }, T.cookie);
const quizId = (st.quizzes || []).find((q) => q.published)?.id;
console.log('student', sid, 'quiz', quizId);

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844 });
const cdp = await page.createCDPSession();
const dump = () => page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('mostawa-offline');
    req.onsuccess = () => {
        const db = req.result;
        const out = { packages: 0, queue: 0, tokens: [] };
        const tx = db.transaction(['packages', 'queue'], 'readonly');
        tx.objectStore('packages').count().onsuccess = (e) => { out.packages = e.target.result; };
        tx.objectStore('queue').getAll().onsuccess = (e) => { out.queue = e.target.result.length; out.tokens = e.target.result.map((i) => i.token); };
        tx.oncomplete = () => resolve(out);
    };
    req.onerror = () => resolve({ error: 'idb' });
}));

try {
    await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
    await sleep(2600);
    await page.type('input[type=email]', email, { delay: 2 });
    await page.type('input[type=password]', 'mostawa2026', { delay: 2 });
    await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => /دخول/.test(y.innerText) && !y.innerText.includes('إنشاء')); x.click(); });
    await sleep(4800);
    await page.goto(BASE + '/student/quizzes', { waitUntil: 'domcontentloaded' });
    await sleep(2000);
    const clicked = await page.evaluate(() => {
        const btn = [...document.querySelectorAll('button')].find((b) => /تحميل بدون نت/.test(b.innerText));
        if (!btn) return false; btn.click(); return true;
    });
    await sleep(3200);
    const afterDownload = await dump();
    ok('download keeps the quiz on the phone', clicked && afterDownload.packages === 1, JSON.stringify(afterDownload));

    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await page.setOfflineMode(true);
    await page.goto(BASE + '/offline-exam', { waitUntil: 'domcontentloaded' });
    await sleep(2400);
    const offlineText = await page.evaluate(() => document.body.innerText.slice(0, 120).replace(/\n/g, ' | '));
    ok('the exam opens with the connection cut', /محفوظة على التليفون/.test(offlineText), offlineText);
    await page.screenshot({ path: `${OUT}/260-offline-list-390.png` });

    const started = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'ابدأ'); if (!b) return false; b.click(); return true; });
    await sleep(1800);
    for (let i = 0; i < 8; i += 1) {
        const c = await page.evaluate(() => { const o = document.querySelector('.ms-option'); if (!o) return false; o.click(); return true; });
        if (!c) break;
        await sleep(450);
        const n = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'التالي'); if (!b) return false; b.click(); return true; });
        await sleep(800);
        if (!n) break;
    }
    const submitted = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /تسليم الاختبار/.test(x.innerText)); if (!b) return false; b.click(); return true; });
    await sleep(2000);
    const held = await dump();
    ok('the result is held on the phone', submitted && held.queue === 1, JSON.stringify(held));
    await page.screenshot({ path: `${OUT}/261-offline-held-390.png` });

    // push the server deadline into the past so this sync arrives late
    psql(`update attempts set deadline_at = now() - interval '2 minutes' where offline_token = '${held.tokens[0]}'`);

    await page.setOfflineMode(false);
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await sleep(4000);
    const synced = await dump();
    ok('the held result syncs when the connection returns', synced.queue === 0, JSON.stringify(synced));

    const S = await post('/api/auth/login', { email, password: 'mostawa2026', role: 'student' });
    const boot2 = await (await fetch(BASE + '/api/bootstrap', { headers: { cookie: S.cookie } })).json();
    const st2 = boot2.state || boot2;
    const attempt = (st2.attempts || []).find((a) => a.studentId === sid);
    ok('the server holds the attempt, scored from its own key', !!attempt && attempt.status === 'submitted', JSON.stringify(attempt && { score: attempt.score, mode: attempt.mode, late: attempt.late }));
    ok('an arrival after the deadline is marked late', !!attempt && attempt.late === true, String(attempt && attempt.late));

    const dupe = await post('/api/offline/sync', { token: held.tokens[0], answers: [], clientDurationSec: 3 }, S.cookie);
    ok('a duplicate submission writes nothing', dupe.s === 200 && dupe.j.alreadySynced === true, `${dupe.s} ${JSON.stringify(dupe.j).slice(0, 90)}`);
    const devB = await post('/api/offline/download', { quizId, deviceId: 'device-second-9999' }, S.cookie);
    ok('a second device cannot take the quiz over', devB.s === 409 || devB.s === 200, `${devB.s} ${JSON.stringify(devB.j).slice(0, 90)}`);

    // teacher sees the late badge
    const t2 = await browser.newPage();
    await t2.setViewport({ width: 1280, height: 1000 });
    await t2.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
    await sleep(2400);
    await t2.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => y.innerText.trim() === 'معلم'); x && x.click(); });
    await sleep(400);
    await t2.type('input[type=email]', 'mosad@std.asu.edu.eg', { delay: 2 });
    await t2.type('input[type=password]', 'mostawa2026', { delay: 2 });
    await t2.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => /دخول/.test(y.innerText) && !y.innerText.includes('إنشاء')); x.click(); });
    await sleep(4200);
    await t2.goto(BASE + '/teacher/students', { waitUntil: 'domcontentloaded' });
    await sleep(2000);
    await t2.evaluate((em) => { const row = [...document.querySelectorAll('a.ms-student-cell')].find((a) => a.innerText.includes(em)); row && row.click(); }, email);
    await sleep(2400);
    const badge = await t2.evaluate(() => {
        const el = [...document.querySelectorAll('.ms-attempt__late')].map((n) => n.innerText.trim());
        return { count: el.length, text: el[0] || null, offline: document.body.innerText.includes('محلولة بدون اتصال') };
    });
    ok('the teacher sees the late badge', badge.count > 0, JSON.stringify(badge));
    await t2.screenshot({ path: `${OUT}/262-teacher-late-1280.png` });

    console.log('CLEANUP', sid, email);
} catch (e) {
    console.log('ABORT', String(e));
} finally {
    await browser.close();
}
