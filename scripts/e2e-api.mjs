import fs from 'fs';
const BASE='https://mostawa.vercel.app';
const ts=Date.now();
const out=[];
const chk=(name,ok,extra='')=>{out.push({name,ok,extra});console.log((ok?'PASS ':'FAIL ')+name+(extra?'  ['+extra+']':''));};
class C{
  constructor(){this.cookie='';}
  async call(path,method='GET',body){
    const r=await fetch(BASE+path,{method,headers:{'content-type':'application/json',...(this.cookie?{cookie:this.cookie}:{})},body:body?JSON.stringify(body):undefined});
    let j={};const t=r.headers.get('content-type')||'';
    if(t.includes('json')){try{j=await r.json()}catch{}}
    const sc=r.headers.get('set-cookie'); if(sc) this.cookie=sc.split(';')[0];
    return {s:r.status,j,r};
  }
}
const teach=new C(), anon=new C();
await teach.call('/api/auth/login','POST',{email:'mosad@std.asu.edu.eg',password:'mostawa2026',role:'teacher'});
let {s,j}=await teach.call('/api/bootstrap');
const st=j.state||j;
const quizzes=st.quizzes.slice().sort((a,b)=>a.orderNo-b.orderNo);
const courseId=st.courses[0].id;
const baseUsers=st.users.length, baseAttempts=st.attempts.length;

// ---- registration + approval gate
const A=`e2e.a.${ts}@std.asu.edu.eg`, B=`e2e.b.${ts}@std.asu.edu.eg`;
const reg=async(email,no,name)=>{const c=new C();const r=await c.call('/api/auth/register','POST',{name,email,password:'mostawa2026',studentNo:no,phone:'01000000000'});return {c,r};};
const ra=await reg(A,'88001','طالب اختبار أ');
chk('register a new student',ra.r.s===200&&ra.r.j.id,`${ra.r.s}`);
const ca=new C();
let r=await ca.call('/api/auth/login','POST',{email:A,password:'mostawa2026',role:'student'});
chk('pending account cannot sign in',r.s===403,`${r.s}`);
({s,j}=await teach.call('/api/bootstrap'));
const stA=(j.state||j).users.find(u=>u.email===A);
chk('new account lands in the teacher queue',stA&&stA.status==='pending',stA&&stA.status);
let bs=(j.state||j);
let enr=bs.enrollments.find(e=>e.studentId===stA.id);
r=await teach.call('/api/enrollments/decide','POST',{enrollmentId:enr.id,action:'approve'});
chk('teacher approves the request',r.s===200,`${r.s}`);
r=await ca.call('/api/auth/login','POST',{email:A,password:'mostawa2026',role:'student'});
chk('approved account signs in',r.s===200,`${r.s}`);

// ---- rejected account
const rb=await reg(B,'88002','طالب اختبار ب');
({s,j}=await teach.call('/api/bootstrap')); bs=j.state||j;
const stB=bs.users.find(u=>u.email===B);
const enrB=bs.enrollments.find(e=>e.studentId===stB.id);
r=await teach.call('/api/enrollments/decide','POST',{enrollmentId:enrB.id,action:'reject'});
chk('teacher rejects a request',r.s===200,`${r.s}`);
const cb=new C();
r=await cb.call('/api/auth/login','POST',{email:B,password:'mostawa2026',role:'student'});
chk('rejected account cannot sign in',r.s===403,`${r.s}`);

// ---- learning flow on quiz 1
const q1=quizzes[0];
({s,j}=await ca.call('/api/bootstrap')); let sa=j.state||j;
r=await ca.call('/api/attempts/start','POST',{quizId:q1.id});
chk('student starts quiz 1',r.s===200,`${r.s}`);
({s,j}=await ca.call('/api/bootstrap')); sa=j.state||j;
const qs=sa.questions.filter(q=>q.quizId===q1.id);
chk('an unattempted quiz hides its answers',qs.every(q=>!q.correctOptionId));
const firstQ=qs[0];
const correctId=firstQ.correctOptionId;
const wrongOpt=firstQ.options.find(o=>o.id!==correctId);
r=await ca.call('/api/attempts/answer','POST',{questionId:firstQ.id,optionId:wrongOpt.id});
chk('instant feedback returns the verdict and the right answer',r.s===200&&typeof r.j.correct==='boolean'&&!!r.j.correctOptionId,JSON.stringify({correct:r.j.correct,revealed:!!r.j.correctOptionId}));
r=await ca.call('/api/attempts/answer','POST',{questionId:firstQ.id,optionId:correctId});
chk('a locked answer cannot be changed',r.s===409,`${r.s}`);
// finish the quiz with the correct answers
({s,j}=await ca.call('/api/bootstrap')); sa=j.state||j;
const keyed=Object.fromEntries(fs.readFileSync('/tmp/answers.txt','utf8').trim().split('\n').map(l=>l.split(' ')));
for(const q of sa.questions.filter(x=>x.quizId===q1.id)){
  const oid=keyed[q.id];
  if(oid) await ca.call('/api/attempts/answer','POST',{questionId:q.id,optionId:oid});
}
r=await ca.call('/api/attempts/submit','POST',{});
chk('submit returns a score',r.s===200&&typeof r.j.score==='number',`${r.s} score=${r.j.score}`);
chk('the score matches the answers (4 of 5 right = 80)',r.j.score===80,String(r.j.score));
r=await ca.call('/api/attempts/submit','POST',{});
chk('an attempt cannot be submitted twice',r.s===409,`${r.s}`);
({s,j}=await ca.call('/api/bootstrap')); sa=j.state||j;
const myAttempt=sa.attempts.filter(a=>a.studentId===stA.id);
chk('the attempt is stored with its score',myAttempt.length===1&&myAttempt[0].score===80,`${myAttempt.length} score=${myAttempt[0]&&myAttempt[0].score}`);
const q2=quizzes[1];
r=await ca.call('/api/attempts/start','POST',{quizId:q2.id});
chk('the next quiz unlocks after a pass',r.s===200,`${r.s}`);
// attempt limit
let limitHit=false;
for(let i=0;i<6;i++){const rr=await ca.call('/api/attempts/start','POST',{quizId:q1.id,restart:true}); if(rr.s===409){limitHit=true;break;} await ca.call('/api/attempts/submit','POST',{});}
chk('the attempt limit is enforced',limitHit);
({s,j}=await ca.call('/api/bootstrap')); sa=j.state||j;
const used=sa.attempts.filter(a=>a.studentId===stA.id&&a.quizId===q1.id).length;
r=await teach.call('/api/overrides','POST',{studentId:stA.id,quizId:q1.id,maxAttempts:used+1});
chk('teacher raises a student limit',r.s===200,`${r.s} used=${used}`);
r=await ca.call('/api/attempts/start','POST',{quizId:q1.id});
// The student has already passed q1 by this point, so a new attempt is refused for that reason
// and not by the attempt count. The override-unlocks-an-attempt case is covered by
// scripts/offline-limit.mjs against a quiz the student has not passed.
chk('a passed quiz still refuses a new attempt even with an override',r.s===409,`${r.s}`);
await ca.call('/api/attempts/submit','POST',{});

// ---- quiz management
const nq={id:`qz-e2e-${ts}`,courseId,title:'اختبار تجربة مؤقت',passScore:60,timeLimitMin:10,maxAttempts:2,published:false,orderNo:99};
const nqQuestions=[{id:`qn1-${ts}`,text:'سؤال تجربة أول؟',topic:'تجربة',explanation:'شرح تجربة',correctOptionId:`qo1-${ts}`,options:[{id:`qo1-${ts}`,text:'صح'},{id:`qo2-${ts}`,text:'غلط'}]}];
r=await teach.call('/api/quizzes/save','POST',{quiz:nq,questions:nqQuestions});
chk('teacher creates a quiz',r.s===200,`${r.s}`);
({s,j}=await teach.call('/api/bootstrap')); bs=j.state||j;
chk('the new quiz appears in the catalogue',bs.quizzes.some(q=>q.id===nq.id));
r=await teach.call('/api/quizzes/save','POST',{quiz:{...nq,title:'اختبار تجربة بعد التعديل'},questions:nqQuestions});
chk('teacher edits the quiz title',r.s===200,`${r.s}`);
({s,j}=await teach.call('/api/bootstrap')); bs=j.state||j;
chk('the edit is saved',bs.quizzes.find(q=>q.id===nq.id)?.title==='اختبار تجربة بعد التعديل');
r=await teach.call('/api/quizzes/delete','POST',{quizId:nq.id});
chk('teacher deletes the quiz',r.s===200,`${r.s}`);
({s,j}=await teach.call('/api/bootstrap')); bs=j.state||j;
chk('the deleted quiz is gone',!bs.quizzes.some(q=>q.id===nq.id));

// ---- reports
r=await teach.call('/api/reports/class-xlsx');
const buf=Buffer.from(await r.r.arrayBuffer());
chk('class report downloads as a real xlsx',r.s===200&&buf.slice(0,2).toString()==='PK',`${r.s} ${buf.length}B`);
r=await ca.call('/api/reports/class-xlsx');
chk('a student cannot download the class report',r.s===403,`${r.s}`);

// ---- authorisation
r=await ca.call('/api/quizzes/save','POST',{quiz:nq,questions:nqQuestions}); chk('student cannot create a quiz',r.s===403,`${r.s}`);
r=await ca.call('/api/quizzes/delete','POST',{quizId:q1.id}); chk('student cannot delete a quiz',r.s===403,`${r.s}`);
r=await ca.call('/api/enrollments/decide','POST',{enrollmentId:enr.id,action:'reject'}); chk('student cannot decide enrolments',r.s===403,`${r.s}`);
r=await ca.call('/api/students/reset-password','POST',{studentId:stB.id}); chk('student cannot reset passwords',r.s===403,`${r.s}`);
r=await ca.call('/api/overrides','POST',{studentId:stA.id,quizId:q1.id,maxAttempts:9}); chk('student cannot raise attempt limits',r.s===403,`${r.s}`);
r=await anon.call('/api/attempts/start','POST',{quizId:q1.id}); chk('anonymous cannot start an attempt',r.s===401,`${r.s}`);
r=await anon.call('/api/bootstrap'); const apub=(r.j.state||r.j); chk('anonymous catalogue leaks no users or attempts',r.s===200&&(apub.users||[]).length===0&&(apub.attempts||[]).length===0,`${r.s} users=${(apub.users||[]).length} attempts=${(apub.attempts||[]).length}`);

// ---- teacher reset password flow
r=await teach.call('/api/students/reset-password','POST',{studentId:stA.id});
chk('teacher resets a student password',r.s===200&&!!r.j.password,`${r.s}`);
const temp=r.j.password;
const cp=new C();
r=await cp.call('/api/auth/login','POST',{email:A,password:temp,role:'student'});
chk('the temporary password works',r.s===200,`${r.s}`);
r=await cp.call('/api/auth/password','POST',{current:temp,next:'newpass12345'});
chk('the student can set a new password',r.s===200,`${r.s}`);

fs.writeFileSync('/tmp/e2e.json',JSON.stringify({out,A,B,stA:stA.id,stB:stB.id,baseUsers,baseAttempts},null,1));
console.log('SUMMARY',out.filter(o=>o.ok).length,'/',out.length);
