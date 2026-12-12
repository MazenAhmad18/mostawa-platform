import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const BASE = 'https://mostawa.vercel.app';
const OUT = '/downloads/mostawa-live';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const problems = [];

async function open(label) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 1000 });
    page.on('pageerror', (e) => problems.push(`${label} pageerror: ${String(e).slice(0, 160)}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`${label} console: ${m.text().slice(0, 160)}`); });
    page.on('response', (r) => { if (r.status() >= 500) problems.push(`${label} HTTP ${r.status()} ${r.url()}`); });
    return { context, page };
}
const body = async (page) => (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });

const teacher = await open('teacher');
await teacher.page.goto(BASE + '/', { waitUntil: 'networkidle2' });
await sleep(1200);
await shot(teacher.page, '01-landing');
const landing = await body(teacher.page);
console.log('landing ok:', landing.includes('مستوى'));

await teacher.page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await teacher.page.evaluate(() => { const t = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'معلم'); t?.click(); });
await sleep(500);
await teacher.page.type('input[type=email]', 'mosad@std.asu.edu.eg');
await teacher.page.type('input[type=password]', 'mostawa2026');
await teacher.page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(2000);
await teacher.page.goto(BASE + '/teacher', { waitUntil: 'networkidle2' });
await sleep(1500);
await shot(teacher.page, '02-teacher-dashboard');
const dash = await body(teacher.page);
console.log('teacher dashboard:', dash.match(/طلاب مُفعّلون[^|]*\|[^|]*/)?.[0], '|', dash.match(/نسبة الاجتياز[^|]*\|[^|]*/)?.[0], '|', dash.match(/متوسط أداء الفصل[^|]*\|[^|]*/)?.[0]);

await teacher.page.goto(BASE + '/teacher/quizzes', { waitUntil: 'networkidle2' });
await sleep(1200);
await shot(teacher.page, '03-teacher-quizzes');
const quizzes = await body(teacher.page);
console.log('quizzes page rows:', await teacher.page.evaluate(() => document.querySelectorAll('.ms-admin-row, .ms-path__row, tr').length), '| mentions SQL quiz:', quizzes.includes('SQL'));

// register a student from a clean context
const fresh = await open('register');
await fresh.page.goto(BASE + '/register', { waitUntil: 'networkidle2' });
await sleep(1000);
const inputs = await fresh.page.$$('input');
await inputs[0].type('طلب اختبار');
await inputs[1].type('live.check@std.asu.edu.eg');
await inputs[2].type('20247777');
await inputs[3].type('01000000000');
await inputs[4].type('Livecheck123');
await inputs[5].type('Livecheck123');
await fresh.page.evaluate(() => { const c = [...document.querySelectorAll('input')].find((i) => i.type === 'checkbox'); if (c && !c.checked) c.click(); });
console.log('register buttons:', await fresh.page.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.innerText.trim()).filter(Boolean).slice(-4)));
await fresh.page.evaluate(() => {
    const buttons = [...document.querySelectorAll('button')].filter((b) => !b.disabled);
    const target = buttons.find((b) => /إنشاء حساب جديد|إنشاء الحساب|تسجيل/.test(b.innerText)) || buttons[buttons.length - 1];
    target?.click();
});
await sleep(2000);
await shot(fresh.page, '04-register-pending');
console.log('registration screen:', (await body(fresh.page)).includes('بانتظار موافقة المعلم') ? 'pending screen shown' : (await body(fresh.page)).slice(0, 160));

// teacher sees it
await teacher.page.goto(BASE + '/teacher/students/requests', { waitUntil: 'networkidle2' });
await sleep(1500);
await shot(teacher.page, '05-teacher-requests');
console.log('teacher sees the request:', (await body(teacher.page)).includes('طلب اختبار'));

// student login end to end
const student = await open('student');
await student.page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await sleep(600);
await student.page.type('input[type=email]', 'mazen.ahmad@std.asu.edu.eg');
await student.page.type('input[type=password]', 'mostawa2026');
await student.page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'دخول'); b?.click(); });
await sleep(2000);
await student.page.goto(BASE + '/student', { waitUntil: 'networkidle2' });
await sleep(1500);
await shot(student.page, '06-student-dashboard');
const studentDash = await body(student.page);
console.log('student dashboard:', studentDash.match(/التقدم الكلي[^|]*\|[^|]*/)?.[0], '|', studentDash.match(/الاختبارات المكتملة[^|]*\|[^|]*/)?.[0]);
await student.page.goto(BASE + '/student/quizzes', { waitUntil: 'networkidle2' });
await sleep(1200);
await shot(student.page, '07-student-quizzes');
const studentQuizzes = await body(student.page);
console.log('student quiz states:', (studentQuizzes.match(/(مكتمل|متاح الآن|مقفول|استنفدت المحاولات)/g) || []).join(','));

await student.page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await student.page.goto(BASE + '/student', { waitUntil: 'networkidle2' });
await sleep(1200);
await shot(student.page, '08-mobile-student');
const overflow = await student.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
console.log('mobile horizontal overflow:', overflow + 'px');

await browser.close();
console.log('\nproblems:', problems.length ? [...new Set(problems)].slice(0, 8) : 'none');
