import puppeteer from 'puppeteer-core';
const BASE='https://mostawa.vercel.app';const OUT='/downloads/mostawa-live';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
try{
 for(const W of [360,390,1280]){
  await p.setViewport({width:W,height:W===1280?900:844});
  await p.goto(BASE+'/login',{waitUntil:'networkidle2'});await sleep(1500);
  const t=await p.evaluate(()=>({demo:!!document.querySelector('.ms-auth__demo'),demoBtns:document.querySelectorAll('.ms-demo-btn').length,
    text:document.body.innerText.replace(/\n+/g,' | ').slice(0,220)}));
  console.log(W,JSON.stringify(t));
  await p.screenshot({path:`${OUT}/243-login-clean-${W}.png`});
 }
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
