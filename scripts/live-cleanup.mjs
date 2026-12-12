import puppeteer from 'puppeteer-core';
const BASE = 'https://mostawa.vercel.app';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.createBrowserContext();
const t = await ctx.newPage();
await t.setViewport({ width: 1280, height: 1100 });
const body = async () => (await t.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');
await t.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await t.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'معلم'); b?.click(); });
await sleep(400);
await t.type('input[type=email]', 'mosad@std.asu.edu.eg');
await t.type('input[type=password]', 'mostawa2026');
await t.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(2000);
await t.goto(BASE + '/teacher/students/requests', { waitUntil: 'networkidle2' });
await sleep(1500);
console.log('before:', (await body()).match(/طلبات جديدة[^|]*/)?.[0], '| count pill:', (await body()).match(/([٠-٩]+) طلبات جديدة/)?.[0]);

const opened = await t.evaluate(() => {
    const row = [...document.querySelectorAll('div')].find((el) => el.innerText && el.innerText.includes('live.check@std.asu.edu.eg') && [...el.querySelectorAll('button')].some((b) => b.innerText.trim() === 'رفض'));
    const reject = row ? [...row.querySelectorAll('button')].find((b) => b.innerText.trim() === 'رفض') : null;
    if (!reject) return false;
    reject.click();
    return true;
});
await sleep(800);
console.log('reject panel opened:', opened);
if (opened) {
    const field = await t.$('textarea');
    if (field) await field.type('طلب اختبار من فريق التطوير — للتنظيف');
    const confirmed = await t.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find((x) => x.innerText.includes('تأكيد الرفض'));
        if (!b) return false;
        b.click();
        return true;
    });
    await sleep(2000);
    console.log('confirm clicked:', confirmed);
}
await t.goto(BASE + '/teacher/students/requests', { waitUntil: 'networkidle2' });
await sleep(1500);
const after = await body();
console.log('after:', after.match(/([٠-٩]+) طلبات جديدة/)?.[0] || 'no pending pill');
console.log('live.check still in the queue:', after.includes('live.check@std.asu.edu.eg'));
await t.screenshot({ path: '/downloads/mostawa-live/11-requests-after-cleanup.png', fullPage: true });
await browser.close();
