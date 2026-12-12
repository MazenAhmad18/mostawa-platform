import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app';const OUT='/downloads/mostawa-live';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
const login=async(kind,email,pass)=>{
  await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1500);
  const out=await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='خروج');if(x){x.click();return true;}return false;});
  if(out){await sleep(1500);await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1400);}
  if(kind==='teacher'){await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='معلم');x&&x.click();});await sleep(400);}
  await p.type('input[type=email]',email,{delay:2});
  await p.type('input[type=password]',pass,{delay:2});
  await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
  await sleep(3200);
};
try{
 for(const [kind,email,pass] of [['teacher','mosad@std.asu.edu.eg','mostawa2026'],['student','mazen.ahmad@std.asu.edu.eg','mostawa2026']]){
  await p.setViewport({width:390,height:844});
  await login(kind,email,pass);
  for(const W of [360,390,412,430]){
   await p.setViewport({width:W,height:844});await sleep(900);
   const info=await p.evaluate(()=>{
     const u=document.querySelector('.ms-user span:last-child');
     const r=u?u.getBoundingClientRect():null;
     return {name:u?u.innerText:null, w:r?Math.round(r.width):0, truncated:u?u.scrollWidth>u.clientWidth+1:false, overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
   });
   console.log(kind,W,JSON.stringify(info));
   await p.screenshot({path:`${OUT}/240-header-${kind}-${W}.png`, clip:{x:0,y:0,width:W,height:Math.min(96,844)}});
  }
 }
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
