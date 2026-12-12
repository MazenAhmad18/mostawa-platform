import puppeteer from 'puppeteer-core';
import pg from 'pg';
const BASE = 'https://mostawa.vercel.app';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await db.connect();
const countAnswers = async () => (await db.query('select count(*)::int n from attempt_answers')).rows[0].n;
const countQuiz1 = async () => (await db.query("select count(*)::int n from attempt_answers aa join attempts a on a.id=aa.attempt_id where a.quiz_id='q1'")).rows[0].n;

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.createBrowserContext();
const page = await ctx.newPage();
await page.setViewport({ width: 1280, height: 1100 });
const body = async () => (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');

await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'معلم'); b?.click(); });
await sleep(500);
await page.type('input[type=email]', 'mosad@std.asu.edu.eg');
await page.type('input[type=password]', 'mostawa2026');
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(2500);

console.log('answers before any save:', await countAnswers(), '| quiz-1 answers:', await countQuiz1());

// open quiz 1 in the editor
await page.goto(BASE + '/teacher/quizzes', { waitUntil: 'networkidle2' });
await sleep(1500);
const opened = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('div')].filter((el) => el.innerText && el.innerText.includes('مقدمة قواعد البيانات') && [...el.querySelectorAll('a,button')].some((b) => /تعديل/.test(b.innerText)));
    const row = rows[rows.length - 1];
    const edit = row ? [...row.querySelectorAll('a,button')].find((b) => /تعديل/.test(b.innerText)) : null;
    if (!edit) return false;
    edit.click();
    return true;
});
await sleep(2000);
console.log('editor opened:', opened, '| on editor page:', (await body()).includes('تعديل الاختبار'));

const saveUnchanged = async () => {
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.includes('حفظ الاختبار')); b?.click(); });
    await sleep(3000);
};
await saveUnchanged();
console.log('after saving quiz 1 unchanged → answers:', await countAnswers(), '| quiz-1 answers:', await countQuiz1());

// edit the first question's text and save
const original = await page.evaluate(() => { const input = document.querySelector('textarea'); return input ? input.value : null; });
const edited = await page.evaluate(() => {
    const textarea = document.querySelector('textarea');
    if (!textarea) return false;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(textarea, textarea.value + ' — تعديل تجريبي');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
});
await sleep(500);
await saveUnchanged();
console.log('edited the first question text:', edited, '| after that save → answers:', await countAnswers(), '| quiz-1 answers:', await countQuiz1());

// put the original text back and save again
await page.evaluate((value) => {
    const textarea = document.querySelector('textarea');
    if (!textarea || value === null) return;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
}, original);
await sleep(500);
await saveUnchanged();
console.log('after restoring the text → answers:', await countAnswers(), '| quiz-1 answers:', await countQuiz1());
const questionTexts = await db.query("select left(text, 40) t from questions where quiz_id='q1' order by position limit 1");
console.log('first question text now:', questionTexts.rows[0].t);

// dashboard numbers
await page.goto(BASE + '/teacher', { waitUntil: 'networkidle2' });
await sleep(1500);
const dash = await body();
console.log('dashboard:', dash.match(/طلاب مُفعّلون[^|]*\|[^|]*/)?.[0], '|', dash.match(/نسبة الاجتياز[^|]*\|[^|]*/)?.[0], '|', dash.match(/متوسط أداء الفصل[^|]*\|[^|]*/)?.[0]);
await page.screenshot({ path: '/downloads/mostawa-live/16-dashboard-after-fix.png', fullPage: true });

// student review of a seeded quiz-1 attempt
const ctx2 = await browser.createBrowserContext();
const s = await ctx2.newPage();
await s.setViewport({ width: 1280, height: 1400 });
await s.evaluateOnNewDocument(() => { try { sessionStorage.setItem('mostawa.lastAttempt', 'a-u-mazen-q1-2'); } catch {} });
await s.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await sleep(700);
await s.type('input[type=email]', 'mazen.ahmad@std.asu.edu.eg');
await s.type('input[type=password]', 'mostawa2026');
await s.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(2500);
await s.goto(BASE + '/quiz', { waitUntil: 'networkidle2' });
await sleep(2000);
const review = (await s.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');
console.log('review screen:', review.includes('تغذية راجعة فورية') ? 'rendered' : 'NOT rendered: ' + review.slice(0, 120));
console.log('shows «لم تُجب» count:', (review.match(/لم تُجب/g) || []).length, '| shows «إجابتك» count:', (review.match(/إجابتك:/g) || []).length);
console.log('review excerpt:', review.match(/مراجعة سؤال بسؤال[^|]*\|[^|]*\|[^|]*\|[^|]*/)?.[0]?.slice(0, 220));
await s.screenshot({ path: '/downloads/mostawa-live/17-student-review.png', fullPage: true });

await browser.close();
await db.end();
