import puppeteer from 'puppeteer-core';
const BASE = 'https://mostawa.vercel.app';
const OUT = '/downloads/mostawa-live';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const body = async (page) => (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');

const ctx = await browser.createBrowserContext();
const page = await ctx.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/register', { waitUntil: 'networkidle2' });
await sleep(1200);
const inputs = await page.$$('input');
await inputs[0].type('طلب اختبار اثنان');
await inputs[1].type('live.check2@std.asu.edu.eg');
await inputs[2].type('20247778');
await inputs[4].type('Livecheck123');
await inputs[5].type('Livecheck123');
await page.evaluate(() => { const c = [...document.querySelectorAll('input')].find((i) => i.type === 'checkbox'); if (c && !c.checked) c.click(); });
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'إنشاء الحساب'); b?.click(); });
for (const wait of [2000, 3000, 4000]) {
    await sleep(wait);
    const text = await body(page);
    console.log(`after ~${wait}ms:`, text.includes('بانتظار موافقة المعلم') ? 'PENDING SCREEN SHOWN' : 'still on the form');
    if (text.includes('بانتظار موافقة المعلم')) break;
}
await page.screenshot({ path: `${OUT}/09-register-after-wait.png` });

// pending account cannot sign in
const ctx2 = await browser.createBrowserContext();
const login = await ctx2.newPage();
await login.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await sleep(800);
await login.type('input[type=email]', 'live.check@std.asu.edu.eg');
await login.type('input[type=password]', 'Livecheck123');
await login.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(2000);
await login.screenshot({ path: `${OUT}/10-pending-login-blocked.png` });
const msg = await body(login);
console.log('pending login message:', (msg.match(/حسابك بانتظار[^|]*/) || msg.match(/غير صحيحة[^|]*/) || ['(none)'])[0]);

// teacher rejects both test requests so the queue is back to the seeded five
const ctx3 = await browser.createBrowserContext();
const t = await ctx3.newPage();
await t.setViewport({ width: 1280, height: 1000 });
await t.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await t.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'معلم'); b?.click(); });
await sleep(400);
await t.type('input[type=email]', 'mosad@std.asu.edu.eg');
await t.type('input[type=password]', 'mostawa2026');
await t.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(2000);
await t.goto(BASE + '/teacher/students/requests', { waitUntil: 'networkidle2' });
await sleep(1500);
const before = await body(t);
console.log('pending count before cleanup:', (before.match(/طلبات جديدة[^|]*\|[^|]*/) || ['n/a'])[0]);
for (const email of ['live.check@std.asu.edu.eg', 'live.check2@std.asu.edu.eg']) {
    const clicked = await t.evaluate((mail) => {
        const row = [...document.querySelectorAll('.ms-request, li, div')].find((el) => el.innerText && el.innerText.includes(mail) && el.querySelector('button'));
        const reject = row ? [...row.querySelectorAll('button')].find((b) => b.innerText.trim() === 'رفض') : null;
        if (!reject) return false;
        reject.click();
        return true;
    }, email);
    await sleep(800);
    if (clicked) {
        const confirmed = await t.evaluate(() => {
            const input = document.querySelector('.ms-reject input, textarea');
            if (input) { input.focus(); }
            const button = [...document.querySelectorAll('button')].find((b) => b.innerText.includes('تأكيد الرفض'));
            if (!button) return false;
            button.click();
            return true;
        });
        await sleep(1500);
        console.log(`reject ${email}:`, clicked ? (confirmed ? 'submitted' : 'confirm button not found') : 'reject button not found');
    } else {
        console.log(`reject ${email}: row not found`);
    }
}
await t.goto(BASE + '/teacher/students/requests', { waitUntil: 'networkidle2' });
await sleep(1500);
const after = await body(t);
console.log('pending count after cleanup:', (after.match(/طلبات جديدة[^|]*\|[^|]*/) || ['n/a'])[0]);
await t.screenshot({ path: `${OUT}/11-requests-after-cleanup.png` });
await browser.close();
