import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app';const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
try{
await p.setViewport({width:390,height:844,deviceScaleFactor:2});
await p.goto(BASE+'/login',{waitUntil:'networkidle2'});await sleep(1200);
await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='معلم');x&&x.click();});await sleep(600);
await p.type('input[type=email]','mosad@std.asu.edu.eg',{delay:3});
await p.type('input[type=password]','mostawa2026',{delay:3});
await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});await sleep(3200);
const r=await p.evaluate(()=>{const w=document.documentElement.clientWidth;const out=[];document.querySelectorAll('*').forEach(el=>{const b=el.getBoundingClientRect();if(b.width>0&&(b.right>w+1||b.left<-1)){out.push({tag:el.tagName,cls:el.className&&String(el.className).slice(0,60),left:Math.round(b.left),right:Math.round(b.right),w:Math.round(b.width),txt:(el.innerText||'').slice(0,40)});}});return {w,scroll:document.documentElement.scrollWidth,out:out.slice(0,25)};});
console.log(JSON.stringify(r,null,1));
}catch(e){console.log('ERR',String(e));}finally{await b.close();}
