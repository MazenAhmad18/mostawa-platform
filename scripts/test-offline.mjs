import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://localhost:3000';
const OUT = '/downloads/mostawa-live';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ck = (r) => {
    try {
        const a = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
        if (a.length) return a.map((c) => c.split(';')[0]).join('; ');
    } catch { /* ignore */ }
    return (r.headers.get('set-cookie') || '').split(';')[0];
};
const post = async (p, b, c) => {
    const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(c ? { cookie: c } : {}) }, body: JSON.stringify(b) });
    let j = {}; try { j = await r.json(); } catch { /* ignore */ }
    return { s: r.status, j, cookie: ck(r) };
};
const ok = (name, pass, extra = '') => console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? '  [' + extra + ']' : ''}`);

const ts = Date.now();
const email = `off.${ts}@std.asu.edu.eg`;
const T = await post('/api/auth/login', { email: 'mosad@std.asu.edu.eg', password: 'mostawa2026', role: 'teacher' });
const reg = await post('/api/auth/register', { name: 'هالة منير', email, password: 'mostawa2026', studentNo: String(73000 + (ts % 999)), phone: '01000000003' });
const sid = reg.j.id;
const boot = await (await fetch(BASE + '/api/bootstrap', { headers: { cookie: T.cookie } })).json();
const st = boot.state || boot;
const en = (st.enrollments || []).find((e) => e.studentId === sid);
await post('/api/enrollments/decide', { enrollmentId: en.id, action: 'approve' }, T.cookie);
const quizId = (st.quizzes || []).find((q) => q.published)?.id;
console.log('student', sid, 'quiz', quizId);

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: Number(process.env.WIDTH||390), height: 844 });
const cdp = await page.createCDPSession();
const dbDump = () => page.evaluate(() => new Promise((resolve) => {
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
    // 1. sign in and download a quiz for offline use
    await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
    await sleep(2600);
    await page.type('input[type=email]', email, { delay: 2 });
    await page.type('input[type=password]', 'mostawa2026', { delay: 2 });
    await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => /دخول/.test(y.innerText) && !y.innerText.includes('إنشاء')); x.click(); });
    await sleep(5000);
    console.log('after login url', page.url());
    await page.goto(BASE + '/student/quizzes', { waitUntil: 'domcontentloaded' });
    await sleep(1800);
    await sleep(1200);
    const clicked = await page.evaluate(() => {
        const btn = [...document.querySelectorAll('button')].find((b) => /تحميل بدون نت/.test(b.innerText));
        if (!btn) return false; btn.click(); return true;
    });
    await sleep(2600);
    const afterDownload = await dbDump();
    ok('download stores the quiz on the phone', clicked && afterDownload.packages === 1, JSON.stringify(afterDownload));
    const swReady = await page.evaluate(async () => {
        const regs = await navigator.serviceWorker.getRegistrations();
        return regs.length ? regs[0].active?.scriptURL || 'pending' : 'none';
    });
    ok('service worker is active', String(swReady).includes('sw.js'), String(swReady));

    // 2. cut the connection and open the exam from the phone copy
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await page.setOfflineMode(true);
    await page.goto(BASE + '/offline-exam', { waitUntil: 'domcontentloaded' });
    await sleep(2200);
    const offlineState = await page.evaluate(() => ({
        title: document.title,
        text: document.body.innerText.slice(0, 160).replace(/\n/g, ' | '),
    }));
    ok('offline page opens with no connection', /محفوظة على التليفون|اختبار/.test(offlineState.text), offlineState.text);

    const started = await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'ابدأ');
        if (!b) return false; b.click(); return true;
    });
    await sleep(1600);
    let answered = 0;
    for (let i = 0; i < 8; i += 1) {
        const res = await page.evaluate(() => {
            const option = document.querySelector('.ms-option');
            if (!option) return 'no-option';
            option.click();
            return 'clicked';
        });
        if (res !== 'clicked') break;
        answered += 1;
        await sleep(400);
        const next = await page.evaluate(() => {
            const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'التالي');
            if (!b) return false; b.click(); return true;
        });
        await sleep(700);
        if (!next) break;
    }
    const submit = await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find((x) => /تسليم الاختبار/.test(x.innerText));
        if (!b) return false; b.click(); return true;
    });
    await sleep(1800);
    const held = await dbDump();
    const doneText = await page.evaluate(() => document.body.innerText.slice(0, 140).replace(/\n/g, ' | '));
    ok('offline answers are held on the phone', submit && held.queue === 1, JSON.stringify(held));
    ok('result is shown with no connection', /تم حفظ إجاباتك|%/.test(doneText), doneText);
    await page.screenshot({ path: `${OUT}/250-offline-done-390.png` });

    // 3. connection comes back: the held result syncs by itself
    await page.setOfflineMode(false);
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await sleep(3500);
    const synced = await dbDump();
    ok('held result leaves the queue when the connection returns', synced.queue === 0, JSON.stringify(synced));

    const token = held.tokens[0];
    const dupe = await post('/api/offline/sync', { token, answers: [], clientDurationSec: 5 }, (await post('/api/auth/login', { email, password: 'mostawa2026', role: 'student' })).cookie);
    ok('a duplicate submission is refused', dupe.s === 200 && dupe.j.alreadySynced === true, `${dupe.s} ${JSON.stringify(dupe.j).slice(0, 120)}`);

    const S = await post('/api/auth/login', { email, password: 'mostawa2026', role: 'student' });
    const boot2 = await (await fetch(BASE + '/api/bootstrap', { headers: { cookie: S.cookie } })).json();
    const st2 = boot2.state || boot2;
    const attempt = (st2.attempts || []).find((a) => a.studentId === sid);
    ok('the server has the attempt, scored from its own key', !!attempt && attempt.status === 'submitted', JSON.stringify(attempt && { score: attempt.score, late: attempt.late, mode: attempt.mode, duration: attempt.durationSec }));

    // 4. a second device cannot take over the open attempt
    const devA = await post('/api/offline/download', { quizId, deviceId: 'device-aaaa-1111' }, S.cookie);
    const devB = await post('/api/offline/download', { quizId, deviceId: 'device-bbbb-2222' }, S.cookie);
    ok('the same device gets its own attempt back', devA.s === 200, `${devA.s}`);
    ok('a second device is refused', devB.s === 409, `${devB.s} ${JSON.stringify(devB.j).slice(0, 100)}`);

    console.log('CLEANUP', sid, email);
} catch (e) {
    console.log('ABORT', String(e));
} finally {
    await browser.close();
}
