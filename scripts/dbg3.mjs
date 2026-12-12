import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app';const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();await p.setViewport({width:1280,height:900});
const email=process.env.STUDENT;
p.on('response',async(r)=>{if(r.url().includes('/api/students/update')){let t='';try{t=await r.text()}catch{};console.log('UPDATE',r.status(),t.slice(0,160));}});
try{
 // student: what happens on the quizzes page and after starting
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(2200);
 await p.type('input[type=email]',email,{delay:2});await p.type('input[type=password]','mostawa2026',{delay:2});
 await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
 await sleep(4200);
 await p.goto(BASE+'/student/quizzes',{waitUntil:'domcontentloaded'});await sleep(1800);
 console.log('quizzes text:',(await p.evaluate(()=>document.body.innerText.replace(/\n+/g,' | ').slice(0,300))));
 const links=await p.evaluate(()=>[...document.querySelectorAll('a')].map(a=>a.getAttribute('href')+' :: '+a.innerText.trim().slice(0,30)));
 console.log('links:',JSON.stringify(links.slice(0,8)));
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
