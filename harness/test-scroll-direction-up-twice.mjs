// A bar that leaves at once going down and comes back only on the second scroll going up (Petra Labs' Framer header,
// held-back custom sites, 2026-12-25). The direction recorder's one step up brought nothing back, and the jump to the
// top left the bar away too, so nothing seemed to change: nothing was kept and the copy's bar never left. Three steps
// up and down, and back to the top a step at a time, find it. With PRESERVE_OFF=dirLongerUp,dirFineSteps they do not (finer steps up find it as well).
// Usage: node test-scroll-direction-up-twice.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { scrollDirection } = await import('./capture.mjs');

const page0 = `<!doctype html><style>body{margin:0}.tall{height:5000px;background:linear-gradient(#fff,#ccd)}
#bar{position:fixed;top:0;left:0;right:0;height:80px;background:#225;color:#fff;transition:transform .3s ease}#bar.away{transform:translateY(-100%)}</style>
<div id="bar">Site name</div><div class="tall"></div>
<script>var b=document.getElementById('bar'),y0=0,ups=0;
addEventListener('scroll',function(){var y=scrollY;if(y===y0)return;if(y>y0){ups=0;if(y>50)b.classList.add('away')}else if(++ups>=2)b.classList.remove('away');y0=y});</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page0); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
try {
  for (const off of [true, false]) {
    if (off) process.env.PRESERVE_OFF = 'dirLongerUp,dirFineSteps'; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
    const r = await scrollDirection(page);
    if (off) { assert.equal(r.kept, 0, 'with the rule off the bar is not kept: ' + JSON.stringify(r)); await page.close(); continue; }
    assert.equal(r.kept, 1, 'the bar is kept: ' + JSON.stringify(r));
    const c = await page.evaluate(() => JSON.parse(document.getElementById('bar').getAttribute('data-pv-dir')));
    assert.ok(/-80|-100%/.test(JSON.stringify(c.dn.k[c.dn.k.length - 1])), 'going down ends with the bar away: ' + JSON.stringify(c.dn.k[c.dn.k.length - 1]));
    assert.ok(/matrix\(1, 0, 0, 1, 0, 0\)|none/.test(JSON.stringify(c.up.k[c.up.k.length - 1])), 'going up ends with it back: ' + JSON.stringify(c.up.k[c.up.k.length - 1]));
    await page.close();
  }
  console.log('ok: a bar that comes back only on the second scroll up is kept');
} finally { await browser.close(); srv.close(); }
