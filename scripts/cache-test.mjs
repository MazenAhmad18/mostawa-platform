import puppeteer from 'puppeteer-core';
const BASE=process.env.BASE||'http://localhost:3000';const OUT='/downloads/mostawa-live';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
await p.setViewport({width:390,height:844});
const login=async(email,pass,kind)=>{
  await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(2400);
  if(kind==='teacher'){await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='معلم');x&&x.click();});await sleep(400);}
  await p.type('input[type=email]',email,{delay:2});
  await p.type('input[type=password]',pass,{delay:2});
  await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
  await sleep(4500);
};
try{
  await login('mazen.ahmad@std.asu.edu.eg','mostawa2026','student');
  const online=await p.evaluate(()=>document.body.innerText.slice(0,80).replace(/\n/g,' | '));
  console.log('online:',online);
  const snap=await p.evaluate(()=>{const r=localStorage.getItem('mostawa.snapshot.v1');if(!r)return null;const j=JSON.parse(r);return {at:j.at,users:j.state.users.length,quizzes:j.state.quizzes.length,attempts:j.state.attempts.length};});
  console.log('snapshot:',JSON.stringify(snap));
  // now cut the connection and reload the dashboard
  const cdp = await p.createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.setBlockedURLs', { urls: ['*/api/*'] });
  await p.goto(BASE+'/student',{waitUntil:'domcontentloaded'});
  await sleep(3000);
  const offline=await p.evaluate(()=>({text:document.body.innerText.replace(/\n+/g,' | ').slice(0,260), stale:!!document.querySelector('.ms-stale')}));
  console.log('offline-with-cache:',JSON.stringify(offline).slice(0,400));
  await p.screenshot({path:`${OUT}/280-cache-offline-390.png`});
  await p.setViewport({width:1280,height:900});await sleep(800);
  await p.screenshot({path:`${OUT}/281-cache-offline-1280.png`});
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
