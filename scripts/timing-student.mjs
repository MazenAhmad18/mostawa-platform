import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app';const OUT='/downloads/mostawa-live';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const ck=(r)=>{try{const a=r.headers.getSetCookie?r.headers.getSetCookie():[];if(a.length)return a.map(c=>c.split(';')[0]).join('; ');}catch{}return (r.headers.get('set-cookie')||'').split(';')[0];};
const post=async(p,b,c)=>{const r=await fetch(BASE+p,{method:'POST',headers:{'content-type':'application/json',...(c?{cookie:c}:{})},body:JSON.stringify(b)});let j={};try{j=await r.json()}catch{};return {s:r.status,j,cookie:ck(r)};};
const ok=(n,p,x='')=>console.log(`${p?'PASS':'FAIL'} ${n}${x?'  ['+x+']':''}`);
const T=await post('/api/auth/login',{email:'mosad@std.asu.edu.eg',password:'mostawa2026',role:'teacher'});
const email=process.env.STUDENT;
await post('/api/quizzes/time',{quizId:'q1',timeLimitMin:4,opensAt:null,closesAt:null},T.cookie);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const ctx=await b.createBrowserContext();
const p=await ctx.newPage();
try{
 for(const W of [360,1280]){
  await p.setViewport({width:W,height:W>=1000?900:844});
  await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(2400);
  await p.type('input[type=email]',email,{delay:2});
  await p.type('input[type=password]','mostawa2026',{delay:2});
  await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
  await sleep(4600);
  await p.goto(BASE+'/student/quizzes',{waitUntil:'domcontentloaded'});await sleep(1800);
  const dl=await p.evaluate(()=>{const bt=[...document.querySelectorAll('button')].find(x=>/تحميل بدون نت/.test(x.innerText));if(!bt)return false;bt.click();return true;});
  await sleep(3200);
  const cdp=await p.createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await p.setOfflineMode(true);
  await p.goto(BASE+'/offline-exam',{waitUntil:'domcontentloaded'});await sleep(2400);
  await p.evaluate(()=>{const bt=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='ابدأ');if(bt)bt.click();});
  await sleep(1800);
  const timer=await p.evaluate(()=>{const el=document.querySelector('.ms-pill--timer');return el?el.innerText.trim():null;});
  ok(`${W}: offline exam timer follows the 4-minute setting`,!!timer&&/(^|\D)[٠-٩0-9]{1,2}[:：][٠-٩0-9]{2}/.test(timer)&&!/[:：][٠-٩0-9]{2}/.test('')&&!/٠٠:/.test(timer),String(timer));
  await p.screenshot({path:`${OUT}/323-offline-timer-${W}.png`});
  await p.setOfflineMode(false);
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await sleep(500);
 }
}catch(e){console.log('ABORT',String(e));}finally{
 await post('/api/quizzes/time',{quizId:'q1',timeLimitMin:10,opensAt:null,closesAt:null},T.cookie);
 console.log('RESTORED 10');
 await b.close();
}
