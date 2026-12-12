import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app';const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
const scrollable=(el)=>{let n=el.parentElement;while(n&&n!==document.documentElement){const s=getComputedStyle(n);if(/(auto|scroll|hidden)/.test(s.overflowX))return n.className||n.tagName;n=n.parentElement;}return null;};
try{
await p.setViewport({width:390,height:844,deviceScaleFactor:2});
await p.goto(BASE+'/login',{waitUntil:'networkidle2'});await sleep(1200);
await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>y.innerText.trim()==='معلم');x&&x.click();});await sleep(600);
await p.type('input[type=email]','mosad@std.asu.edu.eg',{delay:3});
await p.type('input[type=password]','mostawa2026',{delay:3});
await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>/دخول/.test(y.innerText)&&!y.innerText.includes('إنشاء'));x.click();});await sleep(3200);
const r=await p.evaluate(()=>{const w=document.documentElement.clientWidth;const out=[];document.querySelectorAll('body *').forEach(el=>{const b=el.getBoundingClientRect();if(b.width>0&&(b.right>w+1||b.left<-1)){let n=el.parentElement,clipped=null;while(n&&n!==document.documentElement){const s=getComputedStyle(n);if(/(auto|scroll|hidden)/.test(s.overflowX)){clipped=String(n.className||n.tagName).slice(0,50);break;}n=n.parentElement;}if(!clipped)out.push({tag:el.tagName,cls:String(el.className||'').slice(0,50),left:Math.round(b.left),right:Math.round(b.right),w:Math.round(b.width),txt:(el.innerText||'').replace(/\n/g,'|').slice(0,50)});}});return {w,scroll:document.documentElement.scrollWidth,unclipped:out.slice(0,20)};});
console.log(JSON.stringify(r,null,1));
}catch(e){console.log('ERR',String(e));}finally{await b.close();}
