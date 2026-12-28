// A bar that leaves only once the page has gone down some way in one go, and comes back on the first step up
// (Acova's top bar, Webflow round f5, 2026-12-23: it hides after a few steps of the wheel, not after one of 100 px).
// The direction recorder's one step down did not send it away again, so nothing was kept and the copy's bar never
// left. With the longer step down it is kept; with the rule off it is not.
// Usage: node test-scroll-direction-far.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { scrollDirection } from './capture.mjs';
import { DIR_SCRIPT } from './build.mjs';

const page0 = `<!doctype html><style>body{margin:0}.tall{height:5000px;background:linear-gradient(#fff,#ccd)}
#bar{position:fixed;top:0;left:0;right:0;height:80px;background:#225;color:#fff;transition:transform .3s ease}#bar.away{transform:translateY(-100%)}</style>
<div id="bar">Site name</div><div class="tall"></div>
<script>var b=document.getElementById('bar'),y0=0,turn=0,dir=0;
addEventListener('scroll',function(){var y=scrollY;if(y===y0)return;var d=y>y0?1:-1;if(d!==dir){dir=d;turn=y0}y0=y;
if(d<0)b.classList.remove('away');else if(y>50&&y-turn>=250)b.classList.add('away')});</script>`;
let copy = '';
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/copy' ? copy : q.url === '/two' ? page0.replace('<div class="tall">', '<div style="position:fixed;right:0;bottom:0;width:80px;height:40px;background:#c33">Help</div><div class="tall">') : page0); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
for (const off of [true, false]) {
  if (off) process.env.PRESERVE_OFF = 'dirLongerDown'; else delete process.env.PRESERVE_OFF;
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
  const r = await scrollDirection(page);
  if (off) { assert.equal(r.kept, 0, 'with the rule off the bar is not kept: ' + JSON.stringify(r)); await page.close(); continue; }
  assert.equal(r.kept, 1, 'the bar is kept: ' + JSON.stringify(r));
  const c = await page.evaluate(() => JSON.parse(document.getElementById('bar').getAttribute('data-pv-dir')));
  assert.ok(c.dn.k.length >= 3 && c.up.k.length >= 3, 'both movements are read frame by frame: ' + JSON.stringify(c).slice(0, 300));
  assert.ok(/-80|-100%/.test(JSON.stringify(c.dn.k[c.dn.k.length - 1])), 'going down ends with the bar away: ' + JSON.stringify(c.dn.k[c.dn.k.length - 1]));
  assert.equal(await page.evaluate(() => scrollY), 0, 'left at the top');
  const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); document.getElementById('bar').className = ''; return document.documentElement.outerHTML; });
  copy = '<!doctype html>' + html.replace('#bar.away{transform:translateY(-100%)}', '').replace('</body>', DIR_SCRIPT + '</body>');
  const v = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await v.goto(base + '/copy', { waitUntil: 'load' }); await sleep(200);
  const top = () => v.evaluate(() => Math.round(document.getElementById('bar').getBoundingClientRect().top));
  assert.equal(await top(), 0, 'shown at the top');
  await v.mouse.move(600, 400); for (let i = 0; i < 5; i++) { await v.mouse.wheel(0, 120); await sleep(60); } await sleep(1200);
  assert.equal(await top(), -80, 'gone once the page has gone down');
  await v.mouse.wheel(0, -100); await sleep(1200);
  assert.equal(await top(), 0, 'back the moment the page goes up');
  await page.close(); await v.close();
}
// The same bar beside another part held by the window that never changes: the longer steps up and down made for that one
// send the bar away, and the longer way down after them saw nothing change (Glacier, Shopify, 2026-12-28).
process.env.PRESERVE_PLATFORM = 'shopify';
for (const [off, kept] of [['', 1], ['dirDownSeen', 0]]) {
  process.env.PRESERVE_OFF = off; const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(base + '/two', { waitUntil: 'load' }); await sleep(300);
  const r = await scrollDirection(page); assert.equal(r.kept, kept, 'beside a still part, ' + (off || 'on') + ': ' + JSON.stringify(r)); await page.close();
}
await browser.close(); srv.close();
console.log('ok: a bar that leaves only after a longer way down is kept');
process.exit(0);
