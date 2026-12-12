import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://mostawa.vercel.app';const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const ts=Date.now();
const post=async(p,b)=>{const r=await fetch(BASE+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});let j={};try{j=await r.json()}catch{};return {s:r.status,j};};
const cases=[['4 digits','1234'],['5 digits','54321'],['6 digits','654321'],['7 digits','7654321'],['letters','ab12cd']];
const made=[];
for(const [label,no] of cases){
  const email=`num.${label.replace(/\s/g,'')}.${ts}@std.asu.edu.eg`;
  const r=await post('/api/auth/register',{name:'اختبار رقم جامعي',email,password:'mostawa2026',studentNo:no,phone:'01000000000'});
  const msg=(r.j.errors&&r.j.errors.studentNo)||r.j.error||'';
  console.log(`${label.padEnd(9)} no=${no.padEnd(8)} -> ${r.s} ${msg}`);
  if(r.s===200) made.push({email,id:r.j.id,no});
}
fs.writeFileSync('/tmp/numtest.json',JSON.stringify(made));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
try{
 await p.setViewport({width:1280,height:1000});
 await p.goto(BASE+'/register',{waitUntil:'domcontentloaded'});await sleep(1800);
 const fill=async(sel,v)=>{await p.click(sel);await p.type(sel,v,{delay:3});};
 const inputs=await p.$$eval('input',els=>els.map((e,i)=>({i,type:e.type,ph:e.placeholder})));
 console.log('inputs',JSON.stringify(inputs));
 const byPh=async(ph)=>{const els=await p.$$('input');for(const e of els){const q=await e.evaluate(x=>x.placeholder);if(q&&q.includes(ph))return e;}return null;};
 const nameI=await byPh('الاسم'); const emailI=await byPh('name@'); const noI=await byPh('٢'); const phoneI=await byPh('01');
 console.log('found',!!nameI,!!emailI,!!noI,!!phoneI);
 if(nameI) await nameI.type('اختبار رقم',{delay:3});
 if(emailI) await emailI.type(`ui.num.${ts}@std.asu.edu.eg`,{delay:3});
 const allNo=await p.$$eval('input',els=>els.map(e=>e.placeholder));
 console.log('placeholders',JSON.stringify(allNo));
 if(noI) await noI.type('1234',{delay:3});
 const pwds=await p.$$('input[type=password]');
 if(pwds[0]) await pwds[0].type('mostawa2026',{delay:3});
 if(pwds[1]) await pwds[1].type('mostawa2026',{delay:3});
 const cb=await p.$('input[type=checkbox]'); if(cb) await cb.click();
 await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/إنشاء الحساب/.test(x.innerText));b&&b.click();});
 await sleep(2500);
 const err=await p.evaluate(()=>document.body.innerText.match(/الرقم الجامعي[^\n]*/g));
 console.log('ui error',JSON.stringify(err));
 await p.screenshot({path:'/downloads/mostawa-live/190-number-4-refused-1280.png'});
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
