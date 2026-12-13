import puppeteer from 'puppeteer-core';
const BASE = 'https://mostawa.vercel.app';
const OUT = '/downloads/mostawa-live';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (n, p, x = '') => console.log(`${p ? 'PASS' : 'FAIL'} ${n}${x ? '  [' + x + ']' : ''}`);
const ck = (r) => { try { const a = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (a.length) return a.map((c) => c.split(';')[0]).join('; '); } catch { /* ignore */ } return (r.headers.get('set-cookie') || '').split(';')[0]; };
const post = async (p, b) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); let j = {}; try { j = await r.json(); } catch { /* ignore */ } return { s: r.status, j, cookie: ck(r) }; };

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
async function page(width, cookie) {
    const ctx = await browser.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({ width, height: width < 500 ? 780 : 900, deviceScaleFactor: 1 });
    if (cookie) { const i = cookie.indexOf('='); await p.setCookie({ name: cookie.slice(0, i), value: cookie.slice(i + 1), domain: 'mostawa.vercel.app', path: '/' }); }
    p.on('console', (m) => { if (m.type() === 'error') p.__errors.push(m.text().slice(0, 120)); });
    p.on('pageerror', (e) => p.__errors.push('PAGEERROR ' + String(e).slice(0, 120)));
    p.__errors = [];
    return p;
}
async function visit(path, width, cookie) {
    const p = await page(width, cookie);
    await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    await sleep(1500);
    const info = await p.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        empty: [...document.querySelectorAll('.ms-card,.ms-report')].filter((c) => !c.innerText.trim()).length,
        text: document.body.innerText,
    }));
    const junk = ['undefined', 'NaN', 'TODO', 'lorem', '[object Object]'].filter((w) => info.text.includes(w));
    const pass = info.overflow === 0 && info.empty === 0 && p.__errors.length === 0 && junk.length === 0;
    ok(`${path} @${width}`, pass, `ovf=${info.overflow} empty=${info.empty} err=${p.__errors.length} ${p.__errors[0] || ''}`);
    await p.screenshot({ path: `${OUT}/351-anon-${path.replace(/\//g, '_') || 'root'}-${width}.png` });
    return p;
}
for (const width of [1280, 360]) {
    for (const path of ['/', '/login', '/register']) {
        const p = await visit(path, width);
        await p.close();
    }
}

// registration through the page, then it is removed from the database afterwards
const ts = Date.now();
const email = `reg.${ts}@std.asu.edu.eg`;
const rp = await page(1280);
await rp.goto(BASE + '/register', { waitUntil: 'domcontentloaded' });
await sleep(1600);
const inputs = await rp.$$('input');
await inputs[0].type('طالب تسجيل الفحص');
await rp.type('input[placeholder="name@std.asu.edu.eg"]', email);
await rp.type('input[placeholder="٢٠٢٤٠١٢٣"]', String(81000 + (ts % 900)));
await rp.type('input[placeholder="01xxxxxxxxx"]', '01000000055');
const pws = await rp.$$('input[type=password]');
await pws[0].type('mostawa2026');
await pws[1].type('mostawa2026');
await rp.evaluate(() => { const c = document.querySelector('input[type=checkbox]'); if (c && !c.checked) c.click(); });
await rp.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /إنشاء|تسجيل/.test(x.innerText)); b && b.click(); });
await sleep(2600);
const regText = await rp.evaluate(() => document.body.innerText);
ok('registration from the page succeeds', /بانتظار|تم إنشاء|قيد المراجعة|طلبك/.test(regText), regText.slice(0, 80).replace(/\n/g, ' | '));
await rp.screenshot({ path: `${OUT}/352-register-done-1280.png` });

// login through the page as a student
const lp = await page(1280);
await lp.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
await sleep(1600);
await lp.type('input[type=email]', 'mazen.ahmad@std.asu.edu.eg');
await lp.type('input[type=password]', 'mostawa2026');
await lp.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /دخول/.test(x.innerText) && !x.innerText.includes('إنشاء')); b && b.click(); });
await sleep(2600);
ok('login from the page lands on the student home', lp.url().includes('/student'), lp.url().replace(BASE, ''));

// attempt review page
const S = await post('/api/auth/login', { email: 'mazen.ahmad@std.asu.edu.eg', password: 'mostawa2026', role: 'student' });
const rv = await page(1280, S.cookie);
await rv.goto(BASE + '/student/attempts', { waitUntil: 'domcontentloaded' });
await sleep(1600);
const opened = await rv.evaluate(() => { const a = document.querySelector('a[href^="/student/attempts/"]'); if (!a) return false; a.click(); return true; });
await sleep(1900);
const rvInfo = await rv.evaluate(() => ({ url: location.pathname, text: document.body.innerText.slice(0, 160), ovf: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
ok('attempt review opens', opened && /\/student\/attempts\/./.test(rvInfo.url), rvInfo.url);
ok('attempt review shows a score', /[٠-٩0-9]+\s*[%٪]/.test(rvInfo.text), rvInfo.text.replace(/\n/g, ' | ').slice(0, 70));
await rv.screenshot({ path: `${OUT}/353-attempt-review-1280.png` });
console.log('REG_EMAIL=' + email);
await browser.close();
