import { chromium } from 'playwright';
const b = await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
for (const url of ['https://thegarretgroup.com','http://localhost:8894/desktop.html']) {
const p = await b.newPage({viewport:{width:1440,height:900}});
await p.goto(url,{waitUntil:'load',timeout:90000}); await p.waitForTimeout(5000);
console.log(url, await p.evaluate(()=>{const s=document.querySelector('section .section-background');return s.outerHTML.replace(/\s+/g,' ').slice(0,1800)}));
await p.close();}
await b.close();
