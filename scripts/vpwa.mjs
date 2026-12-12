import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app';const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
try{
 await p.setViewport({width:390,height:844});
 await p.goto(BASE+'/',{waitUntil:'networkidle2'});
 await sleep(2500);
 console.log('manifest link',await p.evaluate(()=>{const l=document.querySelector('link[rel=manifest]');return l?l.getAttribute('href'):null;}));
 console.log('apple icon',await p.evaluate(()=>{const l=document.querySelector('link[rel="apple-touch-icon"]');return l?l.getAttribute('href'):null;}));
 console.log('theme',await p.evaluate(()=>{const m=document.querySelector('meta[name=theme-color]');return m?m.content:null;}));
 console.log('sw registrations',await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistrations();return r.map(x=>x.active&&x.active.scriptURL||x.installing&&x.installing.scriptURL||'pending');}));
 const m=await p.evaluate(async()=>{const r=await fetch('/manifest.webmanifest');const j=await r.json();return {name:j.name,display:j.display,icons:j.icons.length};});
 console.log('manifest body',JSON.stringify(m));
 await p.screenshot({path:'/downloads/mostawa-live/220-landing-390.png'});
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
