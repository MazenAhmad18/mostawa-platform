import puppeteer from 'puppeteer-core';
const BASE=process.env.BASE||'https://mostawa.vercel.app';const OUT='/downloads/mostawa-live';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
try{
 for(const W of [360,1280]){
  await p.setViewport({width:W,height:900});
  await p.goto(BASE+'/',{waitUntil:'domcontentloaded'});await sleep(1800);
  const m=await p.evaluate(()=>{
    const mark=document.querySelector('.ms-brand__mark svg')||document.querySelector('.ms-brand__mark');
    const text=document.querySelector('.ms-brand__text');
    const strong=document.querySelector('.ms-brand__text strong');
    const rm=mark.getBoundingClientRect(), rt=text.getBoundingClientRect();
    return {mark:{top:+rm.top.toFixed(1),h:+rm.height.toFixed(1),c:+(rm.top+rm.height/2).toFixed(1)},
            text:{top:+rt.top.toFixed(1),h:+rt.height.toFixed(1),c:+(rt.top+rt.height/2).toFixed(1)},
            strongC:+((strong.getBoundingClientRect().top)+(strong.getBoundingClientRect().height/2)).toFixed(1),
            delta:+((rm.top+rm.height/2)-(rt.top+rt.height/2)).toFixed(2)};
  });
  console.log(W,JSON.stringify(m));
  const box=await p.evaluate(()=>{const b=document.querySelector('.ms-brand').getBoundingClientRect();return {x:Math.max(0,b.x-4),y:Math.max(0,b.y-6),width:Math.min(300,b.width+12),height:b.height+12};});
  await p.screenshot({path:`${OUT}/242-brand-${W}.png`,clip:box});
 }
}catch(e){console.log('ABORT',String(e));}finally{await b.close();}
