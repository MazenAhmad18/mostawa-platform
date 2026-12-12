import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app';const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const W=Number(process.env.W||360);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();await p.setViewport({width:W,height:844});
try{
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(2200);
 await p.type('input[type=email]','mazen.ahmad@std.asu.edu.eg',{delay:2});
 await p.type('input[type=password]','mostawa2026',{delay:2});
 await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
 await sleep(4200);
 const before=await p.evaluate(()=>({logout:!!document.querySelector('.ms-logout'),label:document.querySelector('.ms-logout')?.getAttribute('aria-label'),url:location.pathname}));
 console.log('signed in:',JSON.stringify(before));
 await p.click('.ms-logout');
 await sleep(3000);
 const after=await p.evaluate(()=>({url:location.pathname,signedOut:document.body.innerText.includes('تسجيل الدخول')&&!document.querySelector('.ms-logout')}));
 console.log('after logout:',JSON.stringify(after));
 await p.screenshot({path:`/downloads/mostawa-live/303-after-logout-${W}.png`});
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
