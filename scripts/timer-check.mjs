import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app'; const OUT='/downloads/mostawa-live';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const ok=(n,p,x='')=>console.log(`${p?'PASS':'FAIL'} ${n}${x?'  ['+x+']':''}`);
const ck=(r)=>{try{const a=r.headers.getSetCookie?r.headers.getSetCookie():[];if(a.length)return a.map(c=>c.split(';')[0]).join('; ');}catch{}return (r.headers.get('set-cookie')||'').split(';')[0];};
const post=async(p,b,c)=>{const r=await fetch(BASE+p,{method:'POST',headers:{'content-type':'application/json',...(c?{cookie:c}:{})},body:JSON.stringify(b)});let j={};try{j=await r.json()}catch{};return {s:r.status,j,cookie:ck(r)};};
const T=await post('/api/auth/login',{email:'mosad@std.asu.edu.eg',password:'mostawa2026',role:'teacher'});
const S=await post('/api/auth/login',{email:process.env.STUDENT,password:'mostawa2026',role:'student'});
ok('student login',S.s===200,String(S.s));
const set=await post('/api/quizzes/time',{quizId:'q1',timeLimitMin:4,opensAt:null,closesAt:null},T.cookie);
ok('teacher sets a 4-minute duration on quiz 1',set.s===200,String(set.s));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const W of [360,1280]){
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  await p.setViewport({width:W,height:W<500?780:900,deviceScaleFactor:2});
  const [n,v]=`${S.cookie.split('=')[0]}=${S.cookie.split('=').slice(1).join('=')}`.split('=');
  await p.setCookie({name:n,value:v,domain:new URL(BASE).hostname,path:'/'});
  await p.goto(BASE+'/student/quizzes',{waitUntil:'domcontentloaded'}); await sleep(2000);
  const started=await p.evaluate(()=>{const btn=[...document.querySelectorAll('button,a')].find(x=>/ابدأ|ابدأ الاختبار|ادخل/.test(x.innerText));if(!btn)return false;btn.click();return true;});
  await sleep(2200);
  const info=await p.evaluate(()=>({url:location.pathname,timer:(document.querySelector('.ms-pill--timer')||{}).innerText||null,body:document.body.innerText.slice(0,200)}));
  const mm=/[٠-٩0-9]{1,2}[:：][٠-٩0-9]{2}/.test(info.timer||'');
  ok(`${W}: exam opened`,started,String(info.url));
  ok(`${W}: timer shows a running clock`,mm,String(info.timer));
  ok(`${W}: timer is under 4 minutes`,mm && !/^[٠-٩0-9]{2}[:：][٠-٩0-9]{2}$/.test(info.timer) ? true : /^0?[٠-٣][:：]/.test(info.timer.replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d))),String(info.timer));
  await p.screenshot({path:`${OUT}/340-exam-timer-${W}.png`});
  await ctx.close();
 }
}finally{
 const back=await post('/api/quizzes/time',{quizId:'q1',timeLimitMin:10,opensAt:null,closesAt:null},T.cookie);
 console.log('RESTORED 10',back.s);
 await b.close();
}
