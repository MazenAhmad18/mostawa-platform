import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:3100';
const OUT = '/downloads/mostawa-admin';
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,1000'],
});

const problems = [];
async function pageFor() {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 1 });
    page.on('console', (message) => { if (message.type() === 'error') problems.push('console: ' + message.text().slice(0, 200)); });
    page.on('pageerror', (error) => problems.push('pageerror: ' + String(error).slice(0, 200)));
    return page;
}

async function shot(page, name) {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
    console.log('shot', name, page.url());
}

async function login(page, email, password, roleTab) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
    const tabs = await page.$$('.ms-tabs button');
    await tabs[roleTab].click();
    const inputs = await page.$$('.ms-field input');
    await inputs[0].type(email);
    await inputs[1].type(password);
    await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
        page.evaluate(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            const submit = buttons.find((button) => button.textContent.trim() === 'دخول');
            submit.click();
        }),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 1200));
}

// 1. admin
const admin = await pageFor();
await login(admin, 'admin@mostawa.app', 'Admin12345', 2);
await shot(admin, '01-admin-dashboard');
await admin.goto(`${BASE}/admin`, { waitUntil: 'networkidle2' });
await shot(admin, '02-admin-accounts');

// 2. register page with the teacher picker
const visitor = await pageFor();
await visitor.goto(`${BASE}/register`, { waitUntil: 'networkidle2' });
await new Promise((resolve) => setTimeout(resolve, 1200));
await shot(visitor, '03-register-teacher-choice');
const options = await visitor.$$eval('.ms-field select option', (nodes) => nodes.map((node) => node.textContent.trim()));
console.log('teacher options:', options);

// 3. teacher
const teacher = await pageFor();
await login(teacher, 'mosad@std.asu.edu.eg', 'mostawa2026', 1);
await shot(teacher, '04-teacher-home');
await teacher.goto(`${BASE}/teacher/students`, { waitUntil: 'networkidle2' });
await shot(teacher, '05-teacher-students');
const actionCells = await teacher.$$eval('.ms-table--students tbody tr:first-child td:last-child', (nodes) => nodes.map((n) => n.textContent.trim()));
console.log('last cell of first student row:', actionCells);

// 4. login screen tabs
const loginPage = await pageFor();
await loginPage.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
await shot(loginPage, '06-login-tabs');

// 5. mobile admin
const mobile = await browser.newPage();
await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await login(mobile, 'admin@mostawa.app', 'Admin12345', 2);
await shot(mobile, '07-admin-mobile');

console.log('problems:', problems.length ? problems : 'none');
await browser.close();
