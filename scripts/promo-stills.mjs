import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const BASE = 'https://mostawa.vercel.app';
const OUT = '/downloads/promo';
const W = 1440;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ck = (r) => { try { const a = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (a.length) return a.map((c) => c.split(';')[0]).join('; '); } catch { /* ignore */ } return (r.headers.get('set-cookie') || '').split(';')[0]; };
const post = async (p, b, c) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(c ? { cookie: c } : {}) }, body: JSON.stringify(b) }); let j = {}; try { j = await r.json(); } catch { /* ignore */ } return { s: r.status, j, cookie: ck(r) }; };
const log = (n, x = '') => console.log(`SHOT ${n}${x ? '  [' + x + ']' : ''}`);

const T = await post('/api/auth/login', { email: 'mosad@std.asu.edu.eg', password: 'mostawa2026', role: 'teacher' });
const S = await post('/api/auth/login', { email: 'mazen.ahmad@std.asu.edu.eg', password: 'mostawa2026', role: 'student' });

// Two real class posts so the feed on the stills is not empty.
const boot = await (await fetch(BASE + '/api/bootstrap', { headers: { cookie: T.cookie } })).json();
if (!boot.state.announcements.length) {
    const a = await post('/api/announcements', { action: 'create', body: 'المراجعة النهائية للوحدة الخامسة يوم الخميس الساعة السادسة مساءً في المدرج، والحضور اختياري لكنه مفيد قبل الاختبار.' }, T.cookie);
    await sleep(1200);
    const b = await post('/api/announcements', { action: 'create', body: 'درجات اختبار الوحدة الرابعة ظهرت على المنصة. اللي حصل على أقل من ٦٨٪ يقدر يعيد المحاولة من صفحة الاختبارات.' }, T.cookie);
    log('posted announcements', `${a.s},${b.s}`);
}

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=2', '--hide-scrollbars'] });
const host = new URL(BASE).hostname;

async function open(cookie, path, width = W) {
    const ctx = await browser.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({ width, height: 900, deviceScaleFactor: 2 });
    if (cookie) { const i = cookie.indexOf('='); await p.setCookie({ name: cookie.slice(0, i), value: cookie.slice(i + 1), domain: host, path: '/' }); }
    await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    await sleep(2200);
    return p;
}
const shot = async (p, name) => {
    await sleep(400);
    const file = `${OUT}/${name}.png`;
    await p.screenshot({ path: file });
    log(name, `${Math.round(fs.statSync(file).size / 1024)}KB`);
};

// 1 + 2 landing
const anon = await open(null, '/');
await shot(anon, '01-landing-hero-1440');
await anon.evaluate(() => document.querySelector('#ms-team')?.scrollIntoView({ block: 'center' }));
await sleep(900);
await shot(anon, '02-landing-team-1440');

// 3 login
const login = await open(null, '/login');
await shot(login, '03-login-1440');

// 4 + 5 student home and its announcement card
const stu = await open(S.cookie, '/student');
await shot(stu, '04-student-home-1440');
await stu.evaluate(() => document.querySelector('.ms-card--announce')?.scrollIntoView({ block: 'center' }));
await sleep(900);
await shot(stu, '05-student-announcements-1440');

// 8 progress report
const rep = await open(S.cookie, '/student/report');
await shot(rep, '08-progress-report-1440');

// 9 + 10 + 11 teacher
const tea = await open(T.cookie, '/teacher');
await shot(tea, '09-teacher-dashboard-1440');
const teaAnn = await tea.$('.ms-card--announce');
if (teaAnn) { await teaAnn.screenshot({ path: `${OUT}/11-teacher-announcements-1440.png` }); log('11-teacher-announcements-1440', `${Math.round(fs.statSync(`${OUT}/11-teacher-announcements-1440.png`).size / 1024)}KB`); }
const cls = await open(T.cookie, '/teacher/report');
await cls.evaluate(() => { const b = [...document.querySelectorAll('a,button')].find((x) => x.innerText.includes('تصدير PDF')); b?.scrollIntoView({ block: 'center' }); });
await sleep(900);
await shot(cls, '10-class-report-1440');

// 6 + 7 a throwaway student takes quiz 1, so the stills show a real attempt in progress
const ts = Date.now();
const tempEmail = `promo.${ts}@std.asu.edu.eg`;
const reg = await post('/api/auth/register', { name: 'أحمد سامي محمود', email: tempEmail, password: 'mostawa2026', studentNo: String(83000 + (ts % 900)), phone: '01000000066' });
const st2 = (await (await fetch(BASE + '/api/bootstrap', { headers: { cookie: T.cookie } })).json()).state;
const en = st2.enrollments.find((e) => e.studentId === reg.j.id);
await post('/api/enrollments/decide', { enrollmentId: en.id, action: 'approve' }, T.cookie);
const temp = await post('/api/auth/login', { email: tempEmail, password: 'mostawa2026', role: 'student' });
const quiz = await open(temp.cookie, '/quiz?quiz=q1');
await sleep(1500);
// pick the second option and lock the answer so the still shows a chosen answer
const answered = await quiz.evaluate(() => {
    const opt = document.querySelectorAll('.ms-option')[1];
    if (opt) opt.click();
    return Boolean(opt);
});
await sleep(700);
await quiz.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /تأكيد|احفظ|تحقق/.test(x.innerText)); b?.click(); });
await sleep(1600);
await shot(quiz, '06-quiz-question-1440');
// finish the attempt and land on the feedback screen
for (let i = 0; i < 6; i += 1) {
    const next = await quiz.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /التالي|السؤال اللي بعده/.test(x.innerText)); if (b) { b.click(); return true; } return false; });
    if (!next) break;
    await sleep(600);
    await quiz.evaluate(() => { const o = document.querySelectorAll('.ms-option')[0]; if (o) o.click(); });
    await sleep(400);
    await quiz.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /تأكيد|احفظ|تحقق/.test(x.innerText)); b?.click(); });
    await sleep(1200);
}
await quiz.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /تسليم|سلّم/.test(x.innerText)); b?.click(); });
await sleep(2600);
const fb = await quiz.evaluate(() => ({ url: location.pathname + location.search, hasRing: Boolean(document.querySelector('.ms-result__score')) }));
if (!fb.hasRing) {
    await quiz.goto(BASE + '/quiz', { waitUntil: 'domcontentloaded' });
    await sleep(2000);
}
await shot(quiz, '07-quiz-feedback-1440');
console.log('FEEDBACK', JSON.stringify(fb));
console.log('TEMP_EMAIL=' + tempEmail);
await browser.close();
