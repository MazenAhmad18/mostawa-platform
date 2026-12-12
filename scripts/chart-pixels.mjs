import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://mostawa.vercel.app';const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
await p.setViewport({width:1280,height:1000,deviceScaleFactor:1});
await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1600);
await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='معلم');x&&x.click();});await sleep(400);
await p.type('input[type=email]','mosad@std.asu.edu.eg',{delay:2});
await p.type('input[type=password]','mostawa2026',{delay:2});
await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});await sleep(3200);
const out={};
for(const W of [1280,390]){
  await p.setViewport({width:W,height:W===390?844:1000,deviceScaleFactor:1});
  await p.goto(BASE+'/teacher',{waitUntil:'domcontentloaded'});await sleep(2200);
  const data=await p.evaluate(()=>{
    const cols=[...document.querySelectorAll('.ms-chart__col')].map(c=>{
      const bar=c.querySelector('.ms-chart__bar').getBoundingClientRect();
      const track=c.querySelector('.ms-chart__track').getBoundingClientRect();
      return {label:c.querySelector('.ms-chart__label')?.innerText.replace(/\n/g,' '),value:c.querySelector('.ms-chart__value')?.innerText,barH:Math.round(bar.height),trackH:Math.round(track.height),cx:Math.round(bar.left+bar.width/2),top:Math.round(bar.top),bottom:Math.round(bar.bottom)};
    });
    const chips=[...document.querySelectorAll('.ms-chips--filter .ms-filter')].map(f=>({t:f.innerText,top:Math.round(f.getBoundingClientRect().top)}));
    const box=document.querySelector('.ms-chips--filter');
    return {cols,chips,chipBox:{h:Math.round(box.getBoundingClientRect().height),sw:box.scrollWidth,cw:box.clientWidth,wrap:getComputedStyle(box).flexWrap},scrollY:window.scrollY};
  });
  const card=await p.evaluateHandle(()=>[...document.querySelectorAll('.ms-card')].find(c=>c.querySelector('.ms-chart')));
  await card.asElement().screenshot({path:`/downloads/mostawa-live/170-bars-${W}.png`});
  data.shot=`/downloads/mostawa-live/170-bars-${W}.png`;
  data.cardTop=await card.evaluate(el=>Math.round(el.getBoundingClientRect().top));
  out[W]=data;
  if(W===390){ await p.evaluate(()=>{const s=document.querySelector('.ms-card--students');s&&s.scrollIntoView({block:'center'});}); await sleep(500); await p.screenshot({path:'/downloads/mostawa-live/171-chips-390.png'}); }
}
fs.writeFileSync('/tmp/chart.json',JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1));
await b.close();
