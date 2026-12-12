import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://mostawa.vercel.app';const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const ts=Date.now();const EMAIL=`tno.${ts}@std.asu.edu.eg`;
const post=async(p,b,cookie)=>{const r=await fetch(BASE+p,{method:'POST',headers:{'content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(b)});let j={};try{j=await r.json()}catch{};return {s:r.status,j,cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
// setup: throwaway student, approved
const t=await post('/api/auth/login',{email:'mosad@std.asu.edu.eg',password:'mostawa2026',role:'teacher'});
const reg=await post('/api/auth/register',{name:'طالب رقم تجربة',email:EMAIL,password:'mostawa2026',studentNo:'88010',phone:'01000000000'});
const sid=reg.j.id;
let bs=await (await fetch(BASE+'/api/bootstrap',{headers:{cookie:t.cookie}})).json(); let st=bs.state||bs;
const enr=st.enrollments.find(e=>e.studentId===sid);
await post('/api/enrollments/decide',{enrollmentId:enr.id,action:'approve'},t.cookie);
fs.writeFileSync('/tmp/tno.json',JSON.stringify({EMAIL,sid}));
console.log('setup',sid);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
try{
 await p.setViewport({width:1280,height:1000});
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1600);
 await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='معلم');x&&x.click();});await sleep(400);
 await p.type('input[type=email]','mosad@std.asu.edu.eg',{delay:2});
 await p.type('input[type=password]','mostawa2026',{delay:2});
 await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
 await sleep(3200);
 // open the throwaway student from the list
 await p.goto(BASE+'/teacher/students',{waitUntil:'domcontentloaded'});await sleep(1800);
 const opened=await p.evaluate((em)=>{const row=[...document.querySelectorAll('a.ms-student-cell')].find(a=>a.innerText.includes(em));if(!row)return false;row.click();return true;},EMAIL);
 await sleep(2000);console.log('opened',opened,await p.evaluate(()=>location.pathname));
 const setNo=async(v)=>{await p.evaluate((val)=>{const i=document.querySelector('.ms-noedit__input');const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;s.call(i,val);i.dispatchEvent(new Event('input',{bubbles:true}));},v);await sleep(300);
   await p.evaluate(()=>{const b=[...document.querySelectorAll('.ms-noedit button')][0];b.click();});await sleep(2200);};
 await setNo('1234');
 console.log('4-digit msg',JSON.stringify(await p.evaluate(()=>{const m=document.querySelector('.ms-noedit__msg');return m?m.innerText:null;})));
 await p.screenshot({path:'/downloads/mostawa-live/195-teacher-number-bad-1280.png'});
 await p.setViewport({width:390,height:844});await sleep(800);
 await p.screenshot({path:'/downloads/mostawa-live/196-teacher-number-bad-390.png'});
 await p.setViewport({width:1280,height:1000});await sleep(500);
 await setNo('54321');
 console.log('5-digit msg',JSON.stringify(await p.evaluate(()=>{const m=document.querySelector('.ms-noedit__msg');return m?m.innerText:null;})));
 await p.screenshot({path:'/downloads/mostawa-live/197-teacher-number-saved-1280.png'});
 // seeded student untouched: open اسراء, save without changing
 await p.goto(BASE+'/teacher/students',{waitUntil:'domcontentloaded'});await sleep(1600);
 await p.evaluate(()=>{const row=[...document.querySelectorAll('a.ms-student-cell')].find(a=>a.innerText.includes('esraa.mohamed'));row&&row.click();});
 await sleep(2000);
 await p.evaluate(()=>{const b=[...document.querySelectorAll('.ms-noedit button')][0];b.click();});
 await sleep(2200);
 console.log('seeded msg',JSON.stringify(await p.evaluate(()=>{const m=document.querySelector('.ms-noedit__msg');return m?m.innerText:null;})));
 await p.screenshot({path:'/downloads/mostawa-live/198-seeded-number-untouched-1280.png'});
 // the student's own profile shows the new number
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});await sleep(1500);
 await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='خروج');x&&x.click();});await sleep(1800);
 await p.type('input[type=email]',EMAIL,{delay:2});
 await p.type('input[type=password]','mostawa2026',{delay:2});
 await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});
 await sleep(3000);
 await p.goto(BASE+'/profile',{waitUntil:'domcontentloaded'});await sleep(1800);
 console.log('student profile number',JSON.stringify(await p.evaluate(()=>{const i=[...document.querySelectorAll('input')].find(x=>x.value==='54321');return i?i.value:'not-found';})));
 await p.screenshot({path:'/downloads/mostawa-live/199-student-sees-number-1280.png'});
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
