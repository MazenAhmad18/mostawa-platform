import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app';const OUT='/downloads/mostawa-live';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const email='swp.1797106975202@std.asu.edu.eg';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
const diag=()=>p.evaluate(()=>{const w=document.documentElement.clientWidth;
 const clipped=(el)=>{let n=el.parentElement;while(n&&n!==document.documentElement){const s=getComputedStyle(n);if(/(auto|scroll|hidden)/.test(s.overflowX))return true;n=n.parentElement;}return false;};
 const unclipped=[];const trunc=[];
 document.querySelectorAll('body *').forEach(el=>{const r=el.getBoundingClientRect();
  if(r.width>0&&(r.right>w+1||r.left<-1)&&!clipped(el))unclipped.push(`${el.tagName}.${String(el.className||'').slice(0,40)} [${Math.round(r.left)}..${Math.round(r.right)}]`);
  const s=getComputedStyle(el); if(el.scrollWidth>el.clientWidth+1&&el.clientWidth>0&&(/hidden|nowrap/.test(s.overflowX)||s.whiteSpace==='nowrap'))trunc.push(`${el.tagName}.${String(el.className||'').slice(0,40)} sw${el.scrollWidth}/cw${el.clientWidth}`);});
 return {w,path:location.pathname,overflow:document.documentElement.scrollWidth-w,unclipped:unclipped.slice(0,6),trunc:trunc.slice(0,6)};});
const clickText=async(re)=>p.evaluate((r)=>{const rx=new RegExp(r);const el=[...document.querySelectorAll('button,a')].find(x=>rx.test(x.innerText.trim()));if(el){el.click();return el.innerText.trim();}return null;},re.source);
try{
 await p.setViewport({width:360,height:779});
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1500);
 const out=await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='خروج');if(x){x.click();return true;}return false;});
 if(out){await sleep(1500);await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1400);}
 await p.type('input[type=email]',email,{delay:2});
 await p.type('input[type=password]','mostawa2026',{delay:2});
 await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
 await sleep(3000);
 await p.goto(BASE+'/student/quizzes',{waitUntil:'domcontentloaded'});await sleep(1600);
 console.log('start',await clickText(/ابدأ|أكمل|استئناف/));
 await sleep(2600);
 for(let i=0;i<6;i++){
   const answered=await p.evaluate(()=>{const o=document.querySelectorAll('.ms-option');if(!o.length)return 'no-options';o[0].click();return o.length;});
   await sleep(500);
   const nxt=await clickText(/^التالي|السؤال التالي|^تالي/);
   await sleep(900);
   console.log('q',i,'opts',answered,'next',JSON.stringify(nxt));
   if(!nxt) break;
 }
 console.log('submit',await clickText(/تسليم الاختبار/));await sleep(900);
 console.log('confirm',await clickText(/تأكيد التسليم/));await sleep(2600);
 console.log('url',p.url());
 for(const W of [360,412,430]){
  await p.setViewport({width:W,height:Math.round(W*844/390)});
  await sleep(1200);
  const d=await diag();
  await p.screenshot({path:`${OUT}/233-result-${W}.png`});
  console.log(W,JSON.stringify(d));
  const head=await p.evaluate(()=>document.body.innerText.slice(0,90).replace(/\n/g,' | '));
  console.log('  text',JSON.stringify(head));
 }
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
