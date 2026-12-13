import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://mostawa.vercel.app';
const OUT = '/downloads/mostawa-live';
const ROLE = process.env.ROLE || 'teacher';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (n, p, x = '') => console.log(`${p ? 'PASS' : 'FAIL'} ${n}${x ? '  [' + x + ']' : ''}`);
const ck = (r) => { try { const a = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (a.length) return a.map((c) => c.split(';')[0]).join('; '); } catch { /* ignore */ } return (r.headers.get('set-cookie') || '').split(';')[0]; };
const login = async (email, role) => {
    const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'mostawa2026', role }) });
    const cookie = ck(r); const i = cookie.indexOf('=');
    return { status: r.status, name: cookie.slice(0, i), value: cookie.slice(i + 1) };
};
const who = ROLE === 'teacher'
    ? { email: 'mosad@std.asu.edu.eg', role: 'teacher', routes: ['/teacher', '/teacher/students', '/teacher/student', '/teacher/quizzes', '/teacher/quizzes/edit', '/teacher/report', '/teacher/students/requests', '/profile'] }
    : { email: 'mazen.ahmad@std.asu.edu.eg', role: 'student', routes: ['/student', '/student/quizzes', '/student/attempts', '/student/report', '/profile'] };
const S = await login(who.email, who.role);
ok(`${ROLE} login`, S.status === 200, String(S.status));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const bad = [];
async function visit(path, width, shot) {
    const ctx = await browser.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({ width, height: width < 500 ? 780 : 900, deviceScaleFactor: 1 });
    await p.setCookie({ name: S.name, value: S.value, domain: new URL(BASE).hostname, path: '/' });
    const errors = [];
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
    p.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 120)));
    await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    await sleep(1500);
    const info = await p.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        empty: [...document.querySelectorAll('.ms-card,.ms-report')].filter((c) => !c.innerText.trim()).length,
        text: document.body.innerText,
    }));
    const junk = ['undefined', 'NaN', 'TODO', 'lorem', '[object Object]'].filter((w) => info.text.includes(w));
    if (shot) await p.screenshot({ path: `${OUT}/350-${ROLE}-${path.replace(/\//g, '_') || 'root'}-${width}.png`, fullPage: false });
    await ctx.close();
    const pass = info.overflow === 0 && info.empty === 0 && errors.length === 0 && junk.length === 0;
    ok(`${ROLE} ${path} @${width}`, pass, `ovf=${info.overflow} empty=${info.empty} err=${errors.length} junk=${junk.join(',')} ${errors[0] || ''}`);
    if (!pass) bad.push(`${path}@${width}: ovf=${info.overflow} empty=${info.empty} err=${errors.join('|')} junk=${junk.join(',')}`);
    return info;
}
for (const path of who.routes) {
    await visit(path, 1280, true);
    await visit(path, 360, false);
}
await browser.close();
console.log(bad.length ? 'ISSUES ' + bad.length : 'ALL CLEAN');
