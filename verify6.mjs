import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:3100';
const J=(r)=>r.json().catch(()=>({}));
async function login(role,email,password){const r=await fetch(`${BASE}/api/auth/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,role})});return {status:r.status,body:await J(r),cookie:(r.headers.getSetCookie?.()||[]).map(c=>c.split(';')[0]).join('; ')};}
async function post(path,cookie,body){const r=await fetch(`${BASE}${path}`,{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify(body||{})});return {status:r.status,body:await J(r)};}
const R=(x)=>JSON.stringify(x).slice(0,110);

await post('/api/admin/setup','',{name:'مسؤول النظام',email:'admin@mostawa.app',password:'Mostawa2026'});
const admin=await login('admin','admin@mostawa.app','Mostawa2026');
console.log('admin',admin.status);

// two staff accounts at once
const a=await post('/api/admin/accounts',admin.cookie,{role:'staff',name:'إدارة عرض ألف',email:'staff.a@example.test',password:'Abcd1234'});
const b=await post('/api/admin/accounts',admin.cookie,{role:'staff',name:'إدارة عرض باء',email:'staff.b@example.test',password:'Abcd1234'});
console.log('create staff A/B ->',a.status,b.status);
const la=await login('staff','staff.a@example.test','Abcd1234');
const lb=await login('staff','staff.b@example.test','Abcd1234');
console.log('both staff logins ->',la.status,lb.status);
const bootA=await (await fetch(`${BASE}/api/bootstrap`,{headers:{cookie:la.cookie}})).json();
console.log('staff A snapshot users/courses ->',bootA.state.users.length, bootA.state.courses.length);

// reset a staff password (temp shown once), then log in with it
const reset=await post('/api/students/reset-password',admin.cookie,{studentId:a.body.account.id});
console.log('reset staff password ->',reset.status, 'hasTemp', Boolean(reset.body.password));
if(reset.body.password){
  const after=await login('staff','staff.a@example.test',reset.body.password);
  console.log('login with temp password ->',after.status, JSON.stringify(after.body).slice(0,90));
  const old=await login('staff','staff.a@example.test','Abcd1234');
  console.log('old password now ->',old.status);
}

// deactivate / reactivate a staff account
const off=await post('/api/admin/accounts/status',admin.cookie,{accountId:b.body.account.id, active:false});
console.log('deactivate staff ->',off.status,R(off.body));
const blocked=await login('staff','staff.b@example.test','Abcd1234');
console.log('login while inactive ->',blocked.status,R(blocked.body));
const on=await post('/api/admin/accounts/status',admin.cookie,{accountId:b.body.account.id, active:true});
console.log('reactivate staff ->',on.status,R(on.body));
const back=await login('staff','staff.b@example.test','Abcd1234');
console.log('login after reactivate ->',back.status);

// move a staff account to a teacher (should refuse)
const move=await post('/api/admin/students/move',admin.cookie,{studentId:b.body.account.id, teacherId:'u-teacher'});
console.log('move staff ->',move.status,R(move.body));

// staff still cannot touch accounts
const staffTry=await post('/api/admin/accounts/status',la.cookie,{accountId:b.body.account.id, active:false});
console.log('staff deactivate attempt ->',staffTry.status,R(staffTry.body));

// clean up
for (const id of [a.body.account.id,b.body.account.id]) {
  const d=await post('/api/students/delete',admin.cookie,{studentId:id});
  console.log('delete staff ->',d.status,R(d.body));
}
const left=await (await fetch(`${BASE}/api/bootstrap`,{headers:{cookie:admin.cookie}})).json();
console.log('staff remaining after cleanup ->',left.state.users.filter(u=>u.role==='staff').length);

// login screen copy + admin panel visuals
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const c1=await browser.createBrowserContext(); const p1=await c1.newPage(); await p1.setViewport({width:1440,height:1000});
await p1.goto(`${BASE}/login`,{waitUntil:'networkidle2'});
const tabs=await p1.evaluate(()=>Array.from(document.querySelectorAll('[role=tab]')).map(t=>t.textContent.trim()));
await p1.evaluate(()=>{const t=Array.from(document.querySelectorAll('[role=tab]')).find(x=>x.textContent.trim()==='الإدارة'); if(t) t.click();});
await new Promise(r=>setTimeout(r,400));
const note=await p1.evaluate(()=>document.body.innerText.includes('دخول الإدارة للمتابعة بس'));
console.log('login tabs ->',JSON.stringify(tabs),'staff note visible ->',note);
await p1.screenshot({path:'/downloads/perf4-login-staff.png'});

const c2=await browser.createBrowserContext(); const p2=await c2.newPage(); await p2.setViewport({width:1440,height:1100});
const raw=(await fetch(`${BASE}/api/auth/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@mostawa.app',password:'Mostawa2026',role:'admin'})})).headers.getSetCookie()[0];
await p2.setCookie({name:'mostawa_session',value:/mostawa_session=([^;]+)/.exec(raw)[1],domain:'127.0.0.1',path:'/'});
await p2.goto(`${BASE}/admin`,{waitUntil:'networkidle2'}); await new Promise(r=>setTimeout(r,900));
await p2.evaluate(()=>{const f=Array.from(document.querySelectorAll('.ms-filter')).find(x=>x.textContent.trim()==='الإدارة'); if(f) f.click();});
await new Promise(r=>setTimeout(r,500));
await p2.screenshot({path:'/downloads/perf4-admin-staff-filter.png'});
const filterText=await p2.evaluate(()=>document.body.innerText.split('كل الحسابات')[1]?.slice(0,180));
console.log('staff filter view ->',JSON.stringify(filterText));
await browser.close();
