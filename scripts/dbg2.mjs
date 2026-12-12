import puppeteer from 'puppeteer-core';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
await p.setViewport({width:360,height:800});
await p.goto('https://mostawa.vercel.app/login',{waitUntil:'networkidle2'});
await sleep(1200);
const out = await p.evaluate(() => {
  const q=(s)=>document.querySelector(s);
  const rect=(el)=>{if(!el)return null;const r=el.getBoundingClientRect();return {t:+r.top.toFixed(1),h:+r.height.toFixed(1),c:+(r.top+r.height/2).toFixed(1)};};
  const brand=q('.ms-brand'), mark=q('.ms-brand__mark'), svg=q('.ms-brand__mark svg'), text=q('.ms-brand__text'), strong=q('.ms-brand__text strong');
  const cs=getComputedStyle(brand), cm=getComputedStyle(mark), ct=getComputedStyle(text), cst=getComputedStyle(strong);
  return {brand:rect(brand),mark:rect(mark),svg:rect(svg),text:rect(text),strong:rect(strong),
    brandStyle:[cs.display,cs.alignItems,cs.height,cs.lineHeight].join('|'),
    markStyle:[cm.display,cm.alignItems,cm.height,cm.lineHeight].join('|'),
    textStyle:[ct.display,ct.justifyContent,ct.height,ct.lineHeight].join('|'),
    strongStyle:[cst.fontSize,cst.lineHeight,cst.paddingTop,cst.marginTop].join('|')};
});
console.log(JSON.stringify(out));
await b.close();
