import puppeteer from 'puppeteer-core';
const BASE = 'https://mostawa.vercel.app';
const OUT = '/downloads/mostawa-live';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
const clickText = async (v) => { const ok = await p.evaluate((x) => { const n = [...document.querySelectorAll('a,button')].find((y) => y.innerText.trim() === x); if (!n) return false; n.click(); return true; }, v); if (!ok) throw new Error('missing ' + v); await sleep(1000); };
try {
  await p.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 2 });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2' }); await sleep(1400);
  if (await p.evaluate(() => [...document.querySelectorAll('button')].some((x) => x.innerText.trim() === 'خروج'))) {
    await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => y.innerText.trim() === 'خروج'); x.click(); }); await sleep(1500);
    await p.goto(BASE + '/login', { waitUntil: 'networkidle2' }); await sleep(1200);
  }
  await clickText('معلم');
  await p.type('input[type=email]', 'mosad@std.asu.edu.eg', { delay: 4 });
  await p.type('input[type=password]', 'mostawa2026', { delay: 4 });
  await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => /دخول/.test(y.innerText) && !y.innerText.includes('إنشاء')); x.click(); });
  await sleep(3200);
  const dump = () => p.evaluate(() => ({
    title: [...document.querySelectorAll('.ms-card h2')].map((h) => h.innerText).find((t) => t.includes('متوسط')) || null,
    caption: document.querySelector('.ms-chart')?.previousElementSibling?.innerText || null,
    cols: [...document.querySelectorAll('.ms-chart__col')].map((c) => ({ label: c.querySelector('.ms-chart__label')?.innerText.replace(/\n/g, ' '), value: c.querySelector('.ms-chart__value')?.innerText })),
    axis: document.querySelector('.ms-chart__axis')?.innerText || null,
    metrics: [...document.querySelectorAll('.ms-metric')].map((m) => m.innerText.replace(/\n/g, ' ')),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  console.log('1280:', JSON.stringify(await dump(), null, 1));
  const card = await p.evaluateHandle(() => [...document.querySelectorAll('.ms-card')].find((c) => c.querySelector('.ms-chart')));
  await card.asElement().screenshot({ path: `${OUT}/150-chart-1280.png` });
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await p.reload({ waitUntil: 'networkidle2' }); await sleep(2600);
  console.log('390:', JSON.stringify(await dump(), null, 1));
  const card2 = await p.evaluateHandle(() => [...document.querySelectorAll('.ms-card')].find((c) => c.querySelector('.ms-chart')));
  await card2.asElement().screenshot({ path: `${OUT}/151-chart-390.png` });
  await p.screenshot({ path: `${OUT}/152-dashboard-390.png`, fullPage: true });
} catch (e) { console.log('ABORT', String(e)); }
finally { await b.close(); }
