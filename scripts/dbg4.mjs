import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app';const OUT='/downloads/mostawa-live';const W=Number(process.env.W||1280);
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();await p.setViewport({width:W,height:W>=1000?900:844});
const student=process.env.STUDENT;
try{
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(2200);
 await p.type('input[type=email]',student,{delay:2});await p.type('input[type=password]','mostawa2026',{delay:2});
 await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
 await sleep(4200);
 await p.goto(BASE+'/student/quizzes',{waitUntil:'domcontentloaded'});await sleep(1800);
 const clicked=await p.evaluate(()=>{const a=[...document.querySelectorAll('a')].find(x=>x.getAttribute('href')==='/quiz');if(!a)return false;a.click();return true;});
 await sleep(2800);
 console.log('after start url',p.url(),'clicked',clicked);
 console.log('exam text',(await p.evaluate(()=>document.body.innerText.replace(/\n+/g,' | ').slice(0,120))));
 await p.screenshot({path:`${OUT}/301-exam-${W}.png`});
 for(let i=0;i<8;i++){
  const c=await p.evaluate(()=>{const o=document.querySelector('.ms-option');if(!o)return false;o.click();return true;});
  if(!c)break; await sleep(450);
  const n=await p.evaluate(()=>{const bt=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='التالي');if(!bt)return false;bt.click();return true;});
  await sleep(700); if(!n)break;
 }
 await p.evaluate(()=>{const bt=[...document.querySelectorAll('button')].find(x=>/تسليم الاختبار/.test(x.innerText));if(bt)bt.click();});
 await sleep(900);
 await p.evaluate(()=>{const bt=[...document.querySelectorAll('button')].find(x=>/تأكيد التسليم/.test(x.innerText));if(bt)bt.click();});
 await sleep(3000);
 const res=await p.evaluate(()=>({url:location.pathname,text:document.body.innerText.replace(/\n+/g,' | ')}));
 const hasResult=/نتيجة|التغذية الراجعة|درجتك|٪/.test(res.text);
 console.log('RESULT',hasResult?'PASS':'FAIL',res.url,res.text.slice(0,160));
 await p.screenshot({path:`${OUT}/302-result-${W}.png`});
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
