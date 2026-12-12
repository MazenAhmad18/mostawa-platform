import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://mostawa.vercel.app';const OUT='/downloads/mostawa-live';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const ck=(r)=>{try{const a=r.headers.getSetCookie?r.headers.getSetCookie():[];if(a.length)return a.map(c=>c.split(';')[0]).join('; ');}catch{}return (r.headers.get('set-cookie')||'').split(';')[0];};
const post=async(p,b,c)=>{const r=await fetch(BASE+p,{method:'POST',headers:{'content-type':'application/json',...(c?{cookie:c}:{})},body:JSON.stringify(b)});let j={};try{j=await r.json()}catch{};return {s:r.status,j,cookie:ck(r)};};
const ts=Date.now();const email=`swp.${ts}@std.asu.edu.eg`;
const T=await post('/api/auth/login',{email:'mosad@std.asu.edu.eg',password:'mostawa2026',role:'teacher'});
const reg=await post('/api/auth/register',{name:'فاطمة السيد',email,password:'mostawa2026',studentNo:String(71000+ts%999),phone:'01000000002'});
const sid=reg.j.id;
const S0=(await (await fetch(BASE+'/api/bootstrap',{headers:{cookie:T.cookie}})).json());const st=S0.state||S0;
const en=(st.enrollments||[]).find(e=>e.studentId===sid);
await post('/api/enrollments/decide',{enrollmentId:en.id,action:'approve'},T.cookie);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
const diag=()=>p.evaluate(()=>{const w=document.documentElement.clientWidth;
 const clipped=(el)=>{let n=el.parentElement;while(n&&n!==document.documentElement){const s=getComputedStyle(n);if(/(auto|scroll|hidden)/.test(s.overflowX))return true;n=n.parentElement;}return false;};
 const unclipped=[];const trunc=[];
 document.querySelectorAll('body *').forEach(el=>{const r=el.getBoundingClientRect();
  if(r.width>0&&(r.right>w+1||r.left<-1)&&!clipped(el))unclipped.push(`${el.tagName}.${String(el.className||'').slice(0,40)} [${Math.round(r.left)}..${Math.round(r.right)}]`);
  const s=getComputedStyle(el); if(el.scrollWidth>el.clientWidth+1&&el.clientWidth>0&&(/hidden|nowrap/.test(s.overflowX)||s.whiteSpace==='nowrap'))trunc.push(`${el.tagName}.${String(el.className||'').slice(0,40)} sw${el.scrollWidth}/cw${el.clientWidth}`);});
 return {w,path:location.pathname,overflow:document.documentElement.scrollWidth-w,unclipped:unclipped.slice(0,6),trunc:trunc.slice(0,6)};});
try{
 for(const W of [360,412,430]){
  const H=Math.round(W*844/390);
  await p.setViewport({width:W,height:H});
  await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1500);
  const out=await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='خروج');if(x){x.click();return true;}return false;});
  if(out){await sleep(1500);await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1400);}
  await p.type('input[type=email]',email,{delay:2});
  await p.type('input[type=password]','mostawa2026',{delay:2});
  await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
  await sleep(3000);
  await p.goto(BASE+'/student/quizzes',{waitUntil:'domcontentloaded'});await sleep(1600);
  const started=await p.evaluate(()=>{const a=[...document.querySelectorAll('a,button')].find(x=>/ابدأ|ابدأ الاختبار|بدء/.test(x.innerText));if(a){a.click();return a.innerText.trim();}return null;});
  await sleep(2600);
  const d1=await diag();
  await p.screenshot({path:`${OUT}/231-exam-${W}.png`});
  console.log(W,'exam',JSON.stringify(d1),'btn',JSON.stringify(started));
  // answer first option and submit
  await p.evaluate(()=>{const o=[...document.querySelectorAll('button,.ms-option,label')].filter(x=>/^[أ-ي]\.|^\d\)|خيار/.test(x.innerText.trim()));if(o[0])o[0].click();});
  await sleep(600);
  await p.evaluate(()=>{const btn=[...document.querySelectorAll('button')].find(x=>/تسليم|أنهِ|إنهاء/.test(x.innerText));if(btn)btn.click();});
  await sleep(2600);
  const d2=await diag();
  await p.screenshot({path:`${OUT}/232-result-${W}.png`});
  console.log(W,'result',JSON.stringify(d2),'url',p.url());
 }
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
console.log('SID',sid,'EMAIL',email);
