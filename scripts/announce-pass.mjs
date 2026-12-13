import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://localhost:3000';
const OUT = '/downloads/mostawa-live';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (n, pass, x = '') => console.log(`${pass ? 'PASS' : 'FAIL'} ${n}${x ? '  [' + x + ']' : ''}`);

const cookieOf = (r) => {
    try { const a = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (a.length) return a.map((c) => c.split(';')[0]).join('; '); } catch { /* ignore */ }
    return (r.headers.get('set-cookie') || '').split(';')[0];
};
const login = async (email, role) => {
    const r = await fetch(`${BASE}/api/auth/login`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password: 'mostawa2026', role }),
    });
    const cookie = cookieOf(r);
    const [name, value] = cookie.split('=');
    return { status: r.status, name, value };
};

const T = await login('mosad@std.asu.edu.eg', 'teacher');
const S = await login('mazen.ahmad@std.asu.edu.eg', 'student');
log('teacher login', T.status === 200, `${T.status}`);
log('student login', S.status === 200, `${S.status}`);

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const errors = [];
const host = new URL(BASE).hostname;

async function open(cookie, path, width) {
    // Each role gets its own browser context: cookies are shared across pages otherwise,
    // and the student's session would overwrite the teacher's.
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width, height: width < 500 ? 780 : 900, deviceScaleFactor: 2 });
    await page.setCookie({ name: cookie.name, value: cookie.value, domain: host, path: '/' });
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${path} :: ${m.text().slice(0, 120)}`); });
    page.on('pageerror', (e) => errors.push(`${path} :: PAGEERROR ${String(e).slice(0, 120)}`));
    page.on('dialog', (d) => d.accept());
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    await sleep(1900);
    return page;
}
const text = async (page) => page.evaluate(() => document.body.innerText);
const overflow = async (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const clickText = async (page, needle, index = 0) => page.evaluate((n, i) => {
    const buttons = [...document.querySelectorAll('button')].filter((b) => b.innerText.includes(n));
    if (!buttons[i]) return false;
    buttons[i].click();
    return true;
}, needle, index);

// Clear anything a previous run left behind, so the check starts from a known feed.
const boot = await (await fetch(`${BASE}/api/bootstrap`, { headers: { cookie: `${T.name}=${T.value}` } })).json();
for (const post of boot.state.announcements) {
    if (post.body.includes('إعلان الفحص')) {
        await fetch(`${BASE}/api/announcements`, {
            method: 'POST', headers: { 'content-type': 'application/json', cookie: `${T.name}=${T.value}` },
            body: JSON.stringify({ action: 'delete', id: post.id }),
        });
    }
}

const stamp = 'إعلان الفحص: تسليم المشروع يوم ٢٠ ديسمبر قبل الساعة ١٢.';
const edited = 'إعلان الفحص بعد التعديل: تسليم المشروع يوم ٢١ ديسمبر قبل الساعة ١٢.';

const tPage = await open(T, '/teacher', 1280);
log('teacher page has the composer', await tPage.evaluate(() => Boolean(document.querySelector('.ms-card--announce textarea'))));
await tPage.type('.ms-card--announce textarea', stamp);
await sleep(200);
log('publish button clicked', await clickText(tPage, 'نشر الإعلان'));
await sleep(1800);
log('teacher sees the new post', (await text(tPage)).includes(stamp));
await tPage.screenshot({ path: `${OUT}/330-teacher-announce-1280.png` });

let sPage = await open(S, '/student', 1280);
let body = await text(sPage);
log('student sees the post', body.includes(stamp));
log('student sees the new marker', body.includes('جديد'));
await sPage.screenshot({ path: `${OUT}/331-student-announce-1280.png` });

await sPage.reload({ waitUntil: 'domcontentloaded' });
await sleep(1900);
body = await text(sPage);
log('marker cleared after reopening', body.includes(stamp) && !body.includes('جديد'));

await tPage.bringToFront();
log('edit clicked', await clickText(tPage, 'تعديل'));
await sleep(700);
await tPage.evaluate(() => { const t = document.querySelector('.ms-card--announce textarea'); t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); });
await tPage.type('.ms-card--announce textarea', edited);
await sleep(200);
log('save clicked', await clickText(tPage, 'حفظ التعديل'));
await sleep(1800);
const tBody = await text(tPage);
log('teacher sees the edit', tBody.includes(edited) && !tBody.includes(stamp));
log('edit marked as edited', tBody.includes('عُدّل'));

await sPage.reload({ waitUntil: 'domcontentloaded' });
await sleep(1800);
body = await text(sPage);
log('student sees the edited text', body.includes(edited));

log('student has no composer', await sPage.evaluate(() => !document.querySelector('.ms-card--announce textarea')));
log('student has no publish button', await sPage.evaluate(() => ![...document.querySelectorAll('button')].some((b) => b.innerText.includes('نشر الإعلان'))));

await tPage.bringToFront();
log('delete clicked', await clickText(tPage, 'حذف'));
await sleep(1900);
log('teacher no longer sees it', !(await text(tPage)).includes(edited));
await sPage.reload({ waitUntil: 'domcontentloaded' });
await sleep(1800);
log('student no longer sees it', !(await text(sPage)).includes(edited));

await tPage.setViewport({ width: 360, height: 780, deviceScaleFactor: 2 });
await tPage.reload({ waitUntil: 'domcontentloaded' });
await sleep(1800);
log('teacher 360 no horizontal overflow', (await overflow(tPage)) === 0, `ovf=${await overflow(tPage)}`);
await tPage.screenshot({ path: `${OUT}/332-teacher-announce-360.png` });
const tCard = await tPage.$('.ms-card--announce');
if (tCard) await tCard.screenshot({ path: `${OUT}/334-teacher-announce-card-360.png` });
await sPage.setViewport({ width: 360, height: 780, deviceScaleFactor: 2 });
await sPage.reload({ waitUntil: 'domcontentloaded' });
await sleep(1800);
log('student 360 no horizontal overflow', (await overflow(sPage)) === 0, `ovf=${await overflow(sPage)}`);
await sPage.screenshot({ path: `${OUT}/333-student-announce-360.png` });
const sCard = await sPage.$('.ms-card--announce');
if (sCard) await sCard.screenshot({ path: `${OUT}/335-student-announce-card-360.png` });

log('no console errors', errors.length === 0, errors.slice(0, 3).join(' || '));
await browser.close();
