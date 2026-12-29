// A header that slides away as the page goes down and comes back the moment it goes up (Fondation Rilke, Jeremy's spot
// check 2026-12-12: the copy's header stayed put). No tag or class name marks it: one page moves a plain <div> by script
// frame by frame, the other switches a class with a transition. A fixed bar that never changes is left alone.
// Usage: node test-scroll-direction.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { scrollDirection } from './capture.mjs';
import { DIR_SCRIPT, dirScript } from './build.mjs';

const page0 = (how) => `<!doctype html><style>body{margin:0}.tall{height:5000px;background:linear-gradient(#fff,#ccd)}
#bar{position:fixed;top:0;left:0;right:0;height:80px;background:#225;color:#fff}${how === 'class' ? '#bar{transition:transform .4s ease}#bar.away{transform:translateY(-100%)}' : ''}
#still{position:fixed;bottom:0;left:0;width:200px;height:40px;background:#933}</style>
<div id="bar">Site name</div><div id="still">Chat</div><div class="tall"></div>
<script>var b=document.getElementById('bar'),y0=0,p=0,want=0,run=0;
function step(){p+=(want-p)*0.25;if(Math.abs(want-p)<0.005)p=want;b.style.transform='translate3d(0px, '+(-100*p)+'%, 0px)';if(p!==want)requestAnimationFrame(step);else run=0}
addEventListener('scroll',function(){var y=scrollY;if(y===y0)return;var down=y>y0;y0=y;${how === 'class' ? "b.classList.toggle('away',down&&y>50)" : 'want=down&&y>50?1:0;if(!run){run=1;requestAnimationFrame(step)}'}});</script>`;
let copy = '';
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/copy' ? copy : page0(q.url === '/class' ? 'class' : 'script')); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
for (const how of ['script', 'class']) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(base + '/' + how, { waitUntil: 'load' }); await sleep(300);
  await page.evaluate(() => { window.__pvDebug = 1; }); const r = await scrollDirection(page);
  const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-dir]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-dir'))]));
  assert.equal(r.kept, 1, `${how}: one part turns with the direction: ` + JSON.stringify(r));
  assert.equal(got[0][0], 'bar', `${how}: the bar, not the still one`);
  const c = got[0][1];
  assert.ok(c.dn.k.length >= 3 && c.up.k.length >= 3 && c.dn.d > 60 && c.dn.d < 1200, `${how}: both movements are read frame by frame: ` + JSON.stringify(c).slice(0, 400));
  assert.ok(c.y >= 30 && c.y <= 60, `${how}: going down counts from about 50 px (${c.y})`);
  assert.equal(await page.evaluate(() => scrollY), 0, 'left at the top');
  // The copy: the site's code gone (and, as our stylesheet would have it, the bar's switched look with it).
  const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); const b = document.getElementById('bar'); b.removeAttribute('style'); b.className = ''; return document.documentElement.outerHTML; });
  copy = '<!doctype html>' + html.replace('#bar.away{transform:translateY(-100%)}', '').replace('</body>', DIR_SCRIPT + '</body>');
  const v = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await v.goto(base + '/copy', { waitUntil: 'load' }); await sleep(200);
  const top = () => v.evaluate(() => Math.round(document.getElementById('bar').getBoundingClientRect().top));
  assert.equal(await top(), 0, `${how}: shown at the top`);
  await v.mouse.move(600, 400); await v.mouse.wheel(0, 300); await sleep(150);
  const mid = await top(); await sleep(1200);
  assert.equal(await top(), -80, `${how}: gone once the page has gone down`);
  assert.ok(mid < 0, `${how}: and it slides rather than jumps (${mid} on the way)`);
  await v.mouse.wheel(0, 300); await sleep(600);
  assert.equal(await top(), -80, `${how}: still gone further down`);
  await v.mouse.wheel(0, -100); await sleep(1200);
  assert.equal(await top(), 0, `${how}: back the moment the page goes up`);
  await page.close(); await v.close();
}
// A bar that fades away whole lets presses through to the page under it, it and the held box it fills, until it is back
// (Little Cup's unseen bar took the taps along the top; dirScript in build.mjs, other platforms, PRESERVE_OFF=dirGoneLets).
for (const mode of ['on', 'off', 'squarespace']) {
  if (mode === 'squarespace') delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = 'any';
  if (mode === 'off') process.env.PRESERVE_OFF = 'dirGoneLets'; else delete process.env.PRESERVE_OFF;
  const dir = JSON.stringify({ y: 50, dn: { d: 200, k: [{ offset: 0, opacity: '1' }, { offset: 1, opacity: '0' }] }, up: { d: 200, k: [{ offset: 0, opacity: '0' }, { offset: 1, opacity: '1' }] } });
  copy = `<!doctype html><style>body{margin:0}header{position:sticky;top:0;height:80px}header a{display:block;height:80px;background:#225}main{height:5000px}</style><header style="pointer-events:auto"><div data-pv-dir='${dir}'><a href="#x">Name</a></div></header><main>Text</main>${dirScript()}`;
  const v = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await v.goto(base + '/copy', { waitUntil: 'load' });
  const under = () => v.evaluate(() => document.elementFromPoint(600, 40).localName);
  assert.equal(await under(), 'a', mode + ': at the top the bar takes the press');
  await v.mouse.move(600, 400); await v.mouse.wheel(0, 400); await sleep(700);
  assert.equal(await under(), mode === 'on' ? 'main' : 'a', mode + ': away, what is under it does');
  await v.mouse.wheel(0, -100); await sleep(700);
  assert.deepEqual([await under(), await v.evaluate(() => document.querySelector('header').getAttribute('style').replace(/[\s;]/g, ''))], ['a', 'pointer-events:auto'], mode + ': back, it takes them again, as it was written');
  await v.close();
}
await browser.close(); srv.close();
console.log('scroll direction: ok');
