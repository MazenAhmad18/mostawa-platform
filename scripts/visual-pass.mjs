import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://mostawa.vercel.app';
const OUT='/downloads/mostawa-live';
const TXT='/tmp/vp';
fs.mkdirSync(TXT,{recursive:true});
const W=Number(process.env.W||1280);
const PART=process.env.PART||'a';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
const diag=()=>p.evaluate(()=>{
  const w=document.documentElement.clientWidth;
  const clipped=(el)=>{let n=el.parentElement;while(n&&n!==document.documentElement){const s=getComputedStyle(n);if(/(auto|scroll|hidden)/.test(s.overflowX))return true;n=n.parentElement;}return false;};
  const unclipped=[];const trunc=[];
  document.querySelectorAll('body *').forEach(el=>{
    const r=el.getBoundingClientRect();
    if(r.width>0&&(r.right>w+1||r.left<-1)&&!clipped(el))unclipped.push(`${el.tagName}.${String(el.className||'').slice(0,40)} [${Math.round(r.left)}..${Math.round(r.right)}] ${(el.innerText||'').replace(/\n/g,'|').slice(0,40)}`);
    const s=getComputedStyle(el);
    if(el.scrollWidth>el.clientWidth+1&&el.clientWidth>0&&(/hidden|nowrap/.test(s.overflowX)||s.whiteSpace==='nowrap'))trunc.push(`${el.tagName}.${String(el.className||'').slice(0,40)} sw${el.scrollWidth}/cw${el.clientWidth} ${(el.innerText||'').replace(/\n/g,'|').slice(0,40)}`);
  });
  const emptyCards=[...document.querySelectorAll('.ms-card,.ms-report')].filter(c=>!c.innerText.trim()).map(c=>String(c.className).slice(0,50));
  return {w,path:location.pathname,overflow:document.documentElement.scrollWidth-w,unclipped:unclipped.slice(0,8),trunc:trunc.slice(0,8),emptyCards,text:document.body.innerText};
});
const capture=async(name)=>{
  await sleep(450);
  const d=await diag();
  fs.writeFileSync(`${TXT}/${name}-${d.w}.txt`,d.text);
  fs.writeFileSync(`${TXT}/${name}-${d.w}.json`,JSON.stringify({...d,text:undefined},null,1));
  const f=`${OUT}/${process.env.PREFIX||'160'}-${name}-${d.w}.png`;
  await p.screenshot({path:f,fullPage:true});
  console.log(name, d.path, 'ovf', d.overflow, 'uncl', d.unclipped.length, 'trunc', d.trunc.length, 'empty', d.emptyCards.length);
};
const login=async(kind,email,pass)=>{
  await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1600);
  const out=await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='خروج');if(x){x.click();return true;}return false;});
  if(out){await sleep(1500);await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1400);}
  if(kind==='teacher'){await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='معلم');x&&x.click();});await sleep(400);}
  await p.type('input[type=email]',email,{delay:2});
  await p.type('input[type=password]',pass,{delay:2});
  await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
  await sleep(2800);
};
const go=async(u)=>{await p.goto(BASE+u,{waitUntil:'domcontentloaded'});await sleep(1600);};
const clickSel=async(sel)=>{const ok=await p.evaluate((s)=>{const el=document.querySelector(s);if(!el)return false;el.click();return true;},sel);await sleep(1800);return ok;};
try{
  await p.setViewport({width:W,height:W===390?844:1000,deviceScaleFactor:1});
  if(PART==='a'){
    await go('/'); await capture('landing');
    await go('/login'); await capture('login');
    await go('/register'); await capture('register');
    await login('teacher','mosad@std.asu.edu.eg','mostawa2026');
    await capture('teacher-home');
    await go('/teacher/students'); await capture('teacher-students');
    console.log('sd',await clickSel('a.ms-student-cell')); await capture('teacher-student-detail');
    await go('/teacher/quizzes'); await capture('teacher-quizzes');
    const ed=await p.evaluate(()=>{const a=[...document.querySelectorAll('a')].filter(x=>x.getAttribute('href')==='/teacher/quizzes/edit');if(a.length<2)return 'only'+a.length;a[1].click();return 'ok';});console.log('ed',ed);await sleep(1800);await capture('teacher-editor');
    await go('/teacher/report'); await capture('teacher-report');
    await go('/teacher/students/requests'); await capture('teacher-requests');
    await go('/profile'); await capture('teacher-profile');
  } else {
    await login('student','mazen.ahmad@std.asu.edu.eg','mostawa2026');
    await capture('student-home');
    await go('/student/quizzes'); await capture('student-quizzes');
    await go('/student/attempts'); await capture('student-attempts');
    console.log('rv',await clickSel('a[href^="/student/attempts/"]')); await capture('student-attempt-review');
    await go('/student/report'); await capture('student-report');
    await go('/profile'); await capture('student-profile');
  }
}catch(e){console.log('ABORT',String(e));}
finally{await b.close();}
