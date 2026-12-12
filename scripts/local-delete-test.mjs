import puppeteer from 'puppeteer-core';
const BASE = 'http://127.0.0.1:3900';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 1000 });
const body = async () => (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');
await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'معلم'); b?.click(); });
await sleep(400);
await page.type('input[type=email]', 'mosad@std.asu.edu.eg');
await page.type('input[type=password]', 'mostawa2026');
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(1800);
await page.goto(BASE + '/teacher/students', { waitUntil: 'networkidle2' });
await sleep(1200);
const before = await body();
console.log('students listed before:', (before.match(/([٠-٩]+) طالباً/) || [])[1]);

// first click only reveals the confirmation
const opened = await page.evaluate(() => {
    const row = [...document.querySelectorAll('tr')].find((tr) => tr.innerText.includes('سارة محمود'));
    const btn = row ? [...row.querySelectorAll('button')].find((b) => b.innerText.trim() === 'حذف') : null;
    if (!btn) return false;
    btn.click();
    return true;
});
await sleep(600);
const afterFirstClick = await body();
console.log('confirm step shown:', afterFirstClick.includes('تأكيد الحذف'), '| student still listed:', afterFirstClick.includes('سارة محمود'));
// cancel it
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'إلغاء'); b?.click(); });
await sleep(500);
console.log('after cancel, still listed:', (await body()).includes('سارة محمود'));

// now confirm for real
await page.evaluate(() => {
    const row = [...document.querySelectorAll('tr')].find((tr) => tr.innerText.includes('سارة محمود'));
    [...row.querySelectorAll('button')].find((b) => b.innerText.trim() === 'حذف')?.click();
});
await sleep(500);
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim().includes('تأكيد الحذف')); b?.click(); });
await sleep(2500);
const after = await body();
console.log('delete note:', after.match(/تم حذف[^|]*/)?.[0] || '(none)', '| student gone from list:', !after.includes('سارة محمود'));
console.log('students listed after:', (after.match(/([٠-٩]+) طالباً/) || [])[1]);
await page.goto(BASE + '/teacher', { waitUntil: 'networkidle2' });
await sleep(1200);
const dash = await body();
console.log('dashboard after delete:', dash.match(/طلاب مُفعّلون[^|]*\|[^|]*/)?.[0], '|', dash.match(/نسبة الاجتياز[^|]*\|[^|]*/)?.[0], '|', dash.match(/متوسط أداء الفصل[^|]*\|[^|]*/)?.[0]);
await browser.close();
