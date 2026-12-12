import puppeteer from 'puppeteer-core';
const BASE = 'https://mostawa.vercel.app';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const body = async (p) => (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');

// teacher dashboard numbers after cleanup
const c1 = await browser.createBrowserContext();
const t = await c1.newPage();
await t.setViewport({ width: 1280, height: 1000 });
await t.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await t.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'معلم'); b?.click(); });
await sleep(400);
await t.type('input[type=email]', 'mosad@std.asu.edu.eg');
await t.type('input[type=password]', 'mostawa2026');
await t.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(2000);
await t.goto(BASE + '/teacher', { waitUntil: 'networkidle2' });
await sleep(1500);
const dash = await body(t);
console.log('dashboard:', dash.match(/طلاب مُفعّلون[^|]*\|[^|]*/)?.[0], '|', dash.match(/نسبة الاجتياز[^|]*\|[^|]*/)?.[0], '|', dash.match(/متوسط أداء الفصل[^|]*\|[^|]*/)?.[0], '|', dash.match(/بانتظار الموافقة[^|]*\|[^|]*/)?.[0]);
await t.screenshot({ path: '/downloads/mostawa-live/12-teacher-dashboard-final.png', fullPage: true });

// student quiz list detail
const c2 = await browser.createBrowserContext();
const s = await c2.newPage();
await s.setViewport({ width: 1280, height: 1200 });
await s.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await sleep(600);
await s.type('input[type=email]', 'mazen.ahmad@std.asu.edu.eg');
await s.type('input[type=password]', 'mostawa2026');
await s.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(2000);
await s.goto(BASE + '/student/quizzes', { waitUntil: 'networkidle2' });
await sleep(1500);
const rows = await s.evaluate(() => [...document.querySelectorAll('.ms-path__row')].map((r) => r.innerText.replace(/\n+/g, ' · ').slice(0, 150)));
rows.forEach((r) => console.log('  quiz row:', r));
await s.screenshot({ path: '/downloads/mostawa-live/13-student-quizzes-final.png', fullPage: true });

// rejected account
const c3 = await browser.createBrowserContext();
const r = await c3.newPage();
await r.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await sleep(600);
await r.type('input[type=email]', 'live.check@std.asu.edu.eg');
await r.type('input[type=password]', 'Livecheck123');
await r.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(2000);
const msg = await body(r);
console.log('rejected login:', (msg.match(/تم رفض[^|]*/) || msg.match(/بانتظار[^|]*/) || ['(no message)'])[0]);
await browser.close();
