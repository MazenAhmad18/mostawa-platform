// Drives the running app in a real browser and fails on console errors.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:3100';
const OUT = process.env.OUT || '/downloads/mostawa-shots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,1000'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 1 });

const problems = [];
page.on('console', (message) => {
    if (message.type() === 'error') problems.push('console: ' + message.text().slice(0, 300));
});
page.on('pageerror', (error) => problems.push('pageerror: ' + String(error).slice(0, 300)));

const shot = async (name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
const text = async () => page.evaluate(() => document.body.innerText);
const clickText = async (needle) => {
    const clicked = await page.evaluate((value) => {
        const nodes = [...document.querySelectorAll('a,button')].filter((item) => (item.innerText || '').trim().length);
        const node = nodes.find((item) => item.innerText.trim() === value)
            || nodes.find((item) => item.innerText.trim().includes(value));
        if (!node) return false;
        node.click();
        return true;
    }, needle);
    if (!clicked) throw new Error('control not found: ' + needle);
    await new Promise((resolve) => setTimeout(resolve, 1200));
};
const fill = async (selector, value) => {
    await page.click(selector);
    await page.type(selector, value, { delay: 8 });
};

await page.goto(BASE + '/', { waitUntil: 'networkidle2' });
await shot('01-landing');
const landing = await text();
if (!landing.includes('مستوى')) throw new Error('landing did not render');

// Student: login and dashboard
await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await fill('input[type=email]', 'mazen.ahmad@std.asu.edu.eg');
await fill('input[type=password]', 'mostawa2026');
await clickText('دخول');
await page.waitForFunction(() => location.pathname.startsWith('/student') || document.body.innerText.includes('لوحة'), { timeout: 15000 }).catch(() => {});
await page.goto(BASE + '/student', { waitUntil: 'networkidle2' });
await new Promise((resolve) => setTimeout(resolve, 800));
await shot('02-student-home');
const home = await text();
if (!home.includes('مازن')) throw new Error('student dashboard missing the student name: ' + home.replace(/\n+/g, ' | ').slice(0, 400));

// Start a quiz through the UI (the third quiz is the failed one in the seed data)
await page.goto(BASE + '/student/quizzes', { waitUntil: 'networkidle2' });
await new Promise((resolve) => setTimeout(resolve, 800));
await shot('03-student-quizzes');
const opened = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.ms-path__row')];
    const row = rows.find((item) => item.innerText.includes('التطبيع'));
    const link = row?.querySelector('a');
    if (!link) return false;
    link.click();
    return true;
});
if (!opened) throw new Error('no start control on the normalization quiz row');
await new Promise((resolve) => setTimeout(resolve, 3500));
await shot('04-quiz-run');
const run = await text();
if (!run.includes('خريطة الأسئلة')) throw new Error('quiz did not open: ' + run.slice(0, 200));

// Answer the first question: pick the first option then confirm
await page.evaluate(() => document.querySelector('.ms-option')?.click());
await new Promise((resolve) => setTimeout(resolve, 300));
await page.evaluate(() => {
    const confirm = [...document.querySelectorAll('button')].find((item) => item.innerText.includes('تأكيد الإجابة'));
    confirm?.click();
});
await new Promise((resolve) => setTimeout(resolve, 1500));
await shot('05-quiz-feedback');
const feedback = await text();
if (!feedback.includes('الإجابة') && !feedback.includes('الموضوع')) throw new Error('no per-question feedback');

// Submit and read the result screen
await page.evaluate(() => {
    const submit = [...document.querySelectorAll('button')].find((item) => item.innerText.trim() === 'تسليم الاختبار');
    submit?.click();
});
await new Promise((resolve) => setTimeout(resolve, 500));
await page.evaluate(() => {
    const confirm = [...document.querySelectorAll('button')].find((item) => item.innerText.includes('تأكيد التسليم'));
    confirm?.click();
});
await new Promise((resolve) => setTimeout(resolve, 2500));
await shot('06-result');
const result = await text();
if (!result.includes('تغذية راجعة فورية')) throw new Error('result screen missing: ' + result.slice(0, 200));

// Teacher side
await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST' }));
await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await clickText('معلم');
await fill('input[type=email]', 'mosad@std.asu.edu.eg');
await fill('input[type=password]', 'mostawa2026');
await clickText('دخول');
await page.goto(BASE + '/teacher', { waitUntil: 'networkidle2' });
await new Promise((resolve) => setTimeout(resolve, 900));
await shot('07-teacher-home');
const teacherHome = await text();
if (!teacherHome.includes('نسبة الاجتياز')) throw new Error('teacher dashboard missing');

for (const [path, name, needle] of [
    ['/teacher/students', '08-teacher-students', 'طلابي'],
    ['/teacher/quizzes', '09-teacher-quizzes', 'الاختبارات'],
    ['/teacher/report', '10-class-report', 'التقارير'],
    ['/teacher/students/requests', '11-requests', 'الطلبات'],
    ['/profile', '12-profile', 'بياناتي'],
]) {
    await page.goto(BASE + path, { waitUntil: 'networkidle2' });
    await new Promise((resolve) => setTimeout(resolve, 900));
    await shot(name);
    const body = await text();
    if (!body.includes(needle)) problems.push(`page ${path} missing "${needle}"`);
}

// Mobile width check for the student dashboard
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto(BASE + '/student', { waitUntil: 'networkidle2' });
await new Promise((resolve) => setTimeout(resolve, 900));
await shot('13-mobile-student');
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
if (overflow > 2) problems.push(`horizontal overflow on mobile: ${overflow}px`);

await browser.close();
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'UI OK — no console errors, all pages rendered');
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify({ problems }, null, 2));
if (problems.length) process.exit(1);
